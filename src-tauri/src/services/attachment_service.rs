//! 附件服务（SeaORM 异步版本）
//!
//! M2-D 附件管理功能：
//! - `upload`：从 source_path 复制文件到项目子目录（按 category 分类），写入 attachments 表
//! - `list`：按 project_id / task_id / category 过滤
//! - `delete`：从表中删除 + 物理删除文件
//! - `get`：按 ID 查询

use std::path::{Path, PathBuf};
use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, Set,
};

use crate::db::entities::attachment::{
    ActiveModel as AttActive, Column as AttCol, Entity as AttEntity, Model as AttModel,
};
use crate::db::entities::project::Entity as ProjEntity;
use crate::db::models::attachment::{
    Attachment, AttachmentBytesInput, AttachmentCategory, AttachmentFilter, AttachmentUploadInput,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{attachment_stamp, new_uuid, now_iso};

/// 附件服务
#[derive(Clone)]
pub struct AttachmentService {
    db: Arc<DatabaseConnection>,
    data_dir: PathBuf,
}

impl AttachmentService {
    pub fn new(db: Arc<DatabaseConnection>, data_dir: PathBuf) -> Self {
        Self { db, data_dir }
    }

    /// 上传附件：复制 source_path → 项目子目录，写入元数据
    ///
    /// v1.8.0：物理文件名使用原文件名（不再加时间戳前缀）。
    /// 若目标路径已存在同名文件，则附加 `_<YYYYMMDD_HH_MM_NNN>` 后缀避免冲突。
    pub async fn upload(&self, input: AttachmentUploadInput) -> CmdResult<Attachment> {
        // 1. 确定存储基础路径：收件箱用专属目录，其他按项目 folder_path
        let base_path = self.resolve_base_path(&input.project_id).await?;

        // 2. 解析分类
        let category = input
            .category
            .as_deref()
            .and_then(parse_category)
            .unwrap_or(AttachmentCategory::Reference);

        // 3. 校验源文件存在
        let source = PathBuf::from(&input.source_path);
        if !source.is_file() {
            return Err(AppError::Invalid(format!(
                "源文件不存在或不是文件: {}",
                input.source_path
            )));
        }

        // 4. 准备目标子目录（按 category）
        let subdir = base_path.join(category.subdir());
        std::fs::create_dir_all(&subdir)?;

        // 5. 目标文件名：v1.8.0 起使用原文件名；若已存在同名则附加时间戳后缀避免冲突
        let file_name = source
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| AppError::Invalid("无法解析源文件名".into()))?;
        let (stored_name, dest) = resolve_unique_dest(&subdir, file_name);

        // 6. 复制文件
        std::fs::copy(&source, &dest)?;

        // 7. 收集元数据并写库
        self.insert_row(UploadRowMeta {
            project_id: input.project_id,
            task_id: input.task_id,
            category,
            file_name: file_name.to_string(),
            stored_name,
            dest,
            mime_type: guess_mime(file_name),
        })
        .await
    }

    /// 粘贴图片上传（v2.36.0）：直接把内存字节写入项目子目录
    ///
    /// 与 `upload` 的差异：
    /// - 没有源文件，字节来自前端剪贴板（截图 / 复制的图片）
    /// - 物理文件名固定为 `image_<YYYYMMDD_HH_MM_NNN>.<ext>`，多次粘贴同名截图不会互相覆盖
    /// - 默认分类为 task（任务附件），可由调用方指定
    pub async fn upload_bytes(&self, input: AttachmentBytesInput) -> CmdResult<Attachment> {
        if input.data.is_empty() {
            return Err(AppError::Invalid("图片内容为空".into()));
        }
        let base_path = self.resolve_base_path(&input.project_id).await?;
        let category = input
            .category
            .as_deref()
            .and_then(parse_category)
            .unwrap_or(AttachmentCategory::Task);
        let subdir = base_path.join(category.subdir());
        std::fs::create_dir_all(&subdir)?;

        // 时间戳命名 + 去冲突兜底（同一毫秒内连续粘贴仍可能撞名）
        let suggested = pasted_image_name(&input.file_name);
        let (stored_name, dest) = resolve_unique_dest(&subdir, &suggested);
        std::fs::write(&dest, &input.data)?;

        self.insert_row(UploadRowMeta {
            project_id: input.project_id,
            task_id: input.task_id,
            category,
            // 粘贴图片的用户可见名 = 实际落盘名（时间戳命名）
            file_name: stored_name.clone(),
            mime_type: guess_mime(&stored_name),
            stored_name,
            dest,
        })
        .await
    }

    /// 解析附件存储根目录：收件箱使用专属目录，其它项目使用 folder_path
    async fn resolve_base_path(&self, project_id: &str) -> CmdResult<PathBuf> {
        if project_id == "_inbox_" {
            return Ok(self.data_dir.join("收件箱"));
        }
        let project = ProjEntity::find_by_id(project_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {project_id}")))?;
        Ok(PathBuf::from(&project.folder_path))
    }

    /// 文件落盘后统一写入 attachments 行（upload / upload_bytes 共用）
    async fn insert_row(&self, meta: UploadRowMeta) -> CmdResult<Attachment> {
        let file_size = std::fs::metadata(&meta.dest)
            .map(|m| m.len() as i64)
            .unwrap_or(0);
        let id = new_uuid();
        let active = AttActive {
            id: Set(id.clone()),
            task_id: Set(meta.task_id),
            project_id: Set(meta.project_id),
            file_name: Set(meta.file_name),
            relative_path: Set(format!("{}/{}", meta.category.subdir(), meta.stored_name)),
            absolute_path: Set(meta.dest.to_string_lossy().to_string()),
            file_size: Set(file_size as i32),
            mime_type: Set(meta.mime_type),
            category: Set(Some(meta.category.as_str().to_string())),
            added_at: Set(now_iso()),
            added_by: Set(None),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    /// 重命名附件：更新 DB.file_name + 物理文件名（保留扩展名规则由调用方决定）
    ///
    /// 行为：
    /// - 新名称若与原物理文件同名 → 直接返回（无操作）
    /// - 新名称在目标目录中已冲突 → 附加短随机后缀
    /// - 物理文件被移动到新名；DB 同步更新 file_name / relative_path / absolute_path
    /// - mime_type 不重新推断（按新扩展名重新猜测一次，保证一致性）
    pub async fn rename(&self, id: &str, new_name: &str) -> CmdResult<Attachment> {
        let m = AttEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("附件不存在: {id}")))?;

        // 校验新名称非空且不含路径分隔符
        let trimmed = new_name.trim();
        if trimmed.is_empty() {
            return Err(AppError::Invalid("新文件名不能为空".into()));
        }
        if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains("..") {
            return Err(AppError::Invalid("新文件名不能包含路径分隔符".into()));
        }

        // 原 DB.file_name 可能与物理文件名不同（v1.7.0 之前是 stamped 前缀），物理文件名取 absolute_path
        let old_path = PathBuf::from(&m.absolute_path);
        let parent = old_path
            .parent()
            .ok_or_else(|| AppError::Invalid("无法解析附件所在目录".into()))?;
        // 物理文件原名（带 stamp）
        let old_stored = old_path
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| AppError::Invalid("无法解析原物理文件名".into()))?;
        if old_stored == trimmed {
            // 物理文件名与新名相同：仅更新 DB.file_name（若与新名不同）
            if m.file_name == trimmed {
                return self.get(id).await;
            }
            let mut active: AttActive = m.into();
            active.file_name = Set(trimmed.to_string());
            let _ = active.update(self.db.as_ref()).await?;
            return self.get(id).await;
        }

        // 计算新物理文件名（去冲突）
        let (new_stored, new_path) = resolve_unique_dest(parent, trimmed);

        // 物理重命名
        std::fs::rename(&old_path, &new_path)?;

        // 重新推断 mime_type（按新扩展名）
        let new_mime = guess_mime(trimmed);

        // 更新 DB
        let mut active: AttActive = AttEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("附件不存在: {id}")))?
            .into();
        active.file_name = Set(trimmed.to_string());
        // relative_path = <category>/<stored_name>，从旧值替换最后一段
        let new_relative = match m.relative_path.rsplit_once('/') {
            Some((dir, _)) => format!("{dir}/{new_stored}"),
            None => new_stored.to_string(),
        };
        active.relative_path = Set(new_relative);
        active.absolute_path = Set(new_path.to_string_lossy().to_string());
        if new_mime.is_some() || m.mime_type.is_some() {
            active.mime_type = Set(new_mime);
        }
        let _ = active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<Attachment> {
        let m = AttEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("附件不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 列出附件
    pub async fn list(&self, filter: AttachmentFilter) -> CmdResult<Vec<Attachment>> {
        let mut q = AttEntity::find();
        if let Some(p) = &filter.project_id {
            q = q.filter(AttCol::ProjectId.eq(p.clone()));
        }
        if let Some(t) = &filter.task_id {
            q = q.filter(AttCol::TaskId.eq(t.clone()));
        }
        if let Some(c) = &filter.category {
            q = q.filter(AttCol::Category.eq(c.clone()));
        }
        let rows = q.all(self.db.as_ref()).await?;
        Ok(rows.into_iter().map(model_to_dto).collect())
    }

    /// 删除附件（DB + 物理文件）
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = AttEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("附件不存在: {id}")))?;
        // 尝试删除物理文件（不存在也不报错）
        let path = Path::new(&m.absolute_path);
        if path.is_file() {
            let _ = std::fs::remove_file(path);
        }
        // DB 删除
        let active: AttActive = m.into();
        active.delete(self.db.as_ref()).await?;
        Ok(())
    }

    /// 取附件的绝对路径（用于双击调用系统默认工具打开）
    ///
    /// 校验：
    /// 1. 附件 ID 存在
    /// 2. 物理文件存在
    ///
    /// 返回 `absolute_path` 字符串供前端 `open(path)` 使用。
    pub async fn open_path(&self, id: &str) -> CmdResult<String> {
        let m = AttEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("附件不存在: {id}")))?;
        let path = Path::new(&m.absolute_path);
        if !path.is_file() {
            return Err(AppError::NotFound(format!(
                "文件已被移动或删除: {}",
                m.absolute_path
            )));
        }
        Ok(m.absolute_path)
    }

    /// 在系统文件管理器中打开附件所在文件夹并选中文件（v2.2.8）。
    ///
    /// 跨平台实现：
    /// - Windows：`explorer /select,"<path>"`（打开父目录并高亮选中）
    /// - macOS：`open -R <path>`（Finder 中显示并选中）
    /// - Linux：`xdg-open <parent_dir>`（多数文件管理器不支持选中，退回打开父目录）
    pub async fn reveal(&self, id: &str) -> CmdResult<()> {
        let absolute_path = self.open_path(id).await?;
        let path = Path::new(&absolute_path);
        // 启动文件管理器是「尽力而为」操作：失败不阻塞主流程，但返回错误便于前端提示。
        let result = if cfg!(target_os = "windows") {
            std::process::Command::new("explorer")
                .args(["/select,", &absolute_path])
                .spawn()
        } else if cfg!(target_os = "macos") {
            std::process::Command::new("open")
                .args(["-R", &absolute_path])
                .spawn()
        } else {
            // Linux / 其他：退回打开父目录
            let parent = path.parent().map(|p| p.to_string_lossy().to_string());
            match parent {
                Some(dir) => std::process::Command::new("xdg-open").arg(&dir).spawn(),
                None => {
                    return Err(AppError::Invalid(format!(
                        "无法解析父目录: {absolute_path}"
                    )))
                }
            }
        };
        // spawn 失败（如命令不存在）返回 Err；静默忽略成功启动后的退出码，
        // 因为部分文件管理器进程会 detach 并立刻返回非 0。
        match result {
            Ok(_) => Ok(()),
            Err(e) => Err(AppError::Io(e)),
        }
    }
}

/// 文件落盘后待写入 DB 的附件元数据（`upload` / `upload_bytes` 共用）
struct UploadRowMeta {
    project_id: String,
    task_id: Option<String>,
    category: AttachmentCategory,
    /// 展示给用户的文件名
    file_name: String,
    /// 实际落盘文件名（同名冲突时可能带时间戳后缀）
    stored_name: String,
    dest: PathBuf,
    mime_type: Option<String>,
}

fn model_to_dto(m: AttModel) -> Attachment {
    Attachment {
        id: m.id,
        task_id: m.task_id,
        project_id: m.project_id,
        file_name: m.file_name,
        relative_path: m.relative_path,
        absolute_path: m.absolute_path,
        file_size: m.file_size as i64,
        mime_type: m.mime_type,
        category: m.category,
        added_at: m.added_at,
        added_by: m.added_by,
    }
}

fn parse_category(s: &str) -> Option<AttachmentCategory> {
    match s {
        "reference" => Some(AttachmentCategory::Reference),
        "task" => Some(AttachmentCategory::Task),
        "weekly" => Some(AttachmentCategory::Weekly),
        "monthly" => Some(AttachmentCategory::Monthly),
        "note" => Some(AttachmentCategory::Note),
        "memo" => Some(AttachmentCategory::Memo),
        // 合同附件（v2.2.8）：项目-合同与收款 Tab 上传的 PDF / 扫描件 / 补充协议
        // 之前缺此分支导致前端传 "contract" 时被解析为 None，回退到 Reference（"资料"），
        // 文件被存到"资料"目录而非"合同附件"目录，前端按 category=contract 过滤查不到 → 用户误以为"上传失败"
        "contract" => Some(AttachmentCategory::Contract),
        "review" => Some(AttachmentCategory::Review),
        "doc" => Some(AttachmentCategory::Doc),
        "other" => Some(AttachmentCategory::Other),
        _ => None,
    }
}

/// 解析目标文件名 → (实际存储名, 完整路径)
///
/// v1.8.0：默认使用原文件名。若目标路径已存在同名文件，则在文件名（去扩展名）后追加
/// `_<YYYYMMDD_HH_MM_NNN>` 时间戳后缀避免冲突。
///
/// 例：`photo.png` 已存在 → `photo_20260709_15_30_001.png`
fn resolve_unique_dest(dir: &Path, file_name: &str) -> (String, PathBuf) {
    let direct = dir.join(file_name);
    if !direct.exists() {
        return (file_name.to_string(), direct);
    }
    // 已存在同名 → 加时间戳后缀
    let path = Path::new(file_name);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or(file_name);
    let ext = path.extension().and_then(|s| s.to_str());
    let stamp = attachment_stamp();
    let new_name = match ext {
        Some(ext) => format!("{stem}_{stamp}.{ext}"),
        None => format!("{stem}_{stamp}"),
    };
    (new_name.clone(), dir.join(&new_name))
}

/// 粘贴图片的存储名：`image_<YYYYMMDD_HH_MM_NNN>.<ext>`
///
/// 时间戳命名保证多次粘贴同名截图（如都叫 `image.png`）不会相互覆盖；
/// 扩展名只接受常见图片格式，缺失或异常时回退 `png`。
fn pasted_image_name(file_name: &str) -> String {
    let ext = Path::new(file_name)
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .filter(|s| matches!(s.as_str(), "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "svg"))
        .unwrap_or_else(|| "png".to_string());
    format!("image_{}.{ext}", attachment_stamp())
}

/// 简易 MIME 推断（按扩展名）
fn guess_mime(name: &str) -> Option<String> {
    let ext = Path::new(name).extension()?.to_str()?.to_lowercase();
    Some(
        match ext.as_str() {
            "pdf" => "application/pdf",
            "doc" => "application/msword",
            "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "xls" => "application/vnd.ms-excel",
            "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "ppt" => "application/vnd.ms-powerpoint",
            "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "png" => "image/png",
            "jpg" | "jpeg" => "image/jpeg",
            "gif" => "image/gif",
            "svg" => "image/svg+xml",
            "webp" => "image/webp",
            "txt" => "text/plain",
            "md" => "text/markdown",
            "json" => "application/json",
            "zip" => "application/zip",
            "rar" => "application/x-rar-compressed",
            "7z" => "application/x-7z-compressed",
            "mp3" => "audio/mpeg",
            "wav" => "audio/wav",
            "mp4" => "video/mp4",
            "mov" => "video/quicktime",
            _ => return None,
        }
        .to_string(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    use crate::db::entities::{attachment, project};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(attachment::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    async fn seed_project(db: &DatabaseConnection) -> (String, PathBuf) {
        let data_dir = std::env::temp_dir().join(format!("vada-att-test-{}", new_uuid()));
        std::fs::create_dir_all(&data_dir).unwrap();
        let id = new_uuid();
        let now = now_iso();
        let folder_name = "test-project";
        let folder = data_dir.join(folder_name);
        std::fs::create_dir_all(&folder).unwrap();
        project::ActiveModel {
            id: Set(id.clone()),
            name: Set("测试项目".to_string()),
            code: Set(None),
            project_type: Set("other".to_string()),
            phase: Set("pre_consult".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set(folder.to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db)
        .await
        .unwrap();
        (id, data_dir)
    }

    #[tokio::test]
    async fn upload_copies_file_and_inserts_row() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        // 准备源文件
        let src = data_dir.join("source.txt");
        std::fs::write(&src, b"hello world").unwrap();

        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid.clone(),
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
        .unwrap();
        assert_eq!(att.project_id, pid);
        assert_eq!(att.file_name, "source.txt");
        assert_eq!(att.file_size, 11);
        // 文件被复制到 "资料" 子目录
        let copy = PathBuf::from(&att.absolute_path);
        assert!(copy.exists());
        // 物理清理
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn upload_rejects_missing_source() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let svc = AttachmentService::new(db, data_dir);
        let err = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: "/nonexistent/file.txt".to_string(),
                category: None,
            })
            .await
        .unwrap_err();
        assert!(err.to_string().contains("源文件不存在") || err.to_string().contains("不存在"));
    }

    #[tokio::test]
    async fn list_filters_by_project_and_category() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let svc = AttachmentService::new(db.clone(), data_dir.clone());
        // 准备 2 个源文件
        let src1 = data_dir.join("a.txt");
        let src2 = data_dir.join("b.txt");
        std::fs::write(&src1, b"a").unwrap();
        std::fs::write(&src2, b"b").unwrap();
        svc.upload(AttachmentUploadInput {
            project_id: pid.clone(),
            task_id: None,
            source_path: src1.to_string_lossy().to_string(),
            category: Some("reference".to_string()),
        })
        .await
        .unwrap();
        svc.upload(AttachmentUploadInput {
            project_id: pid.clone(),
            task_id: None,
            source_path: src2.to_string_lossy().to_string(),
            category: Some("task".to_string()),
        })
        .await
        .unwrap();

        // 全列出
        let all = svc.list(AttachmentFilter::default()).await.unwrap();
        assert_eq!(all.len(), 2);
        // 按 project
        let by_proj = svc
            .list(AttachmentFilter {
                project_id: Some(pid.clone()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(by_proj.len(), 2);
        // 按 category
        let by_cat = svc
            .list(AttachmentFilter {
                project_id: Some(pid),
                category: Some("task".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(by_cat.len(), 1);
        assert_eq!(by_cat[0].category.as_deref(), Some("task"));
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn delete_removes_row_and_file() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("del.txt");
        std::fs::write(&src, b"delete me").unwrap();
        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("other".to_string()),
            })
            .await
            .unwrap();
        let copy = PathBuf::from(&att.absolute_path);
        assert!(copy.exists());
        svc.delete(&att.id).await.unwrap();
        assert!(!copy.exists());
        // get 失败
        assert!(svc.get(&att.id).await.is_err());
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn open_path_returns_existing_absolute_path() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("openme.txt");
        std::fs::write(&src, b"open me").unwrap();
        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();
        let path = svc.open_path(&att.id).await.unwrap();
        assert_eq!(path, att.absolute_path);
        assert!(PathBuf::from(&path).is_file());
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[test]
    fn stamped_filename_uses_new_format() {
        use std::time::SystemTime;
        use time::Month;
        let now = time::OffsetDateTime::new_in_offset(
            time::Date::from_calendar_date(2026, Month::July, 8).unwrap(),
            time::Time::from_hms(16, 47, 23).unwrap(),
            time::UtcOffset::from_whole_seconds(8 * 3600).unwrap(),
        );
        let nanos = SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.subsec_nanos() % 1000)
            .unwrap_or(0);
        let stamped = crate::utils::id::attachment_stamp_from(now, nanos);
        assert_eq!(stamped, format!("20260708_16_47_{:03}", nanos));
    }

    #[test]
    fn attachment_stamp_format_matches_user_spec() {
        // 验证 stamp 至少含 4 段：YYYYMMDD_HH_MM_NNN
        let s = crate::utils::id::attachment_stamp();
        let parts: Vec<&str> = s.split('_').collect();
        assert_eq!(parts.len(), 4, "expected 4 parts, got: {s}");
        // 第一段：8 位日期
        assert_eq!(parts[0].len(), 8);
        // 第二段：2 位小时
        assert_eq!(parts[1].len(), 2);
        // 第三段：2 位分钟
        assert_eq!(parts[2].len(), 2);
        // 第四段：3 位随机数
        assert_eq!(parts[3].len(), 3);
    }

    #[tokio::test]
    async fn upload_uses_original_filename() {
        // v1.8.0：上传时使用原文件名（不再加时间戳前缀）
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("photo.png");
        std::fs::write(&src, b"fake png").unwrap();

        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();

        // 物理文件名应等于原文件名
        let abs = PathBuf::from(&att.absolute_path);
        let stored_name = abs.file_name().unwrap().to_string_lossy().to_string();
        assert_eq!(stored_name, "photo.png");
        assert_eq!(att.file_name, "photo.png");

        // 物理清理
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn upload_appends_stamp_when_duplicate() {
        // 同名文件已存在时附加时间戳后缀避免冲突
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("dup.png");
        std::fs::write(&src, b"first").unwrap();

        let svc = AttachmentService::new(db.clone(), data_dir.clone());
        let att1 = svc
            .upload(AttachmentUploadInput {
                project_id: pid.clone(),
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();
        assert_eq!(att1.file_name, "dup.png");

        // 第二次上传同名文件 → 应加时间戳后缀
        std::fs::write(&src, b"second").unwrap();
        let att2 = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();
        // DB.file_name 仍是原文件名（用户看到的是 dup.png）
        assert_eq!(att2.file_name, "dup.png");
        // 但物理文件名应有时间戳后缀
        let abs2 = PathBuf::from(&att2.absolute_path);
        let stored = abs2.file_name().unwrap().to_string_lossy().to_string();
        assert!(
            stored.starts_with("dup_") && stored.ends_with(".png"),
            "expected dup_<stamp>.png, got: {stored}"
        );

        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn rename_updates_filename_and_physical_file() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("old_name.txt");
        std::fs::write(&src, b"hello").unwrap();

        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();
        assert_eq!(att.file_name, "old_name.txt");

        // 重命名
        let renamed = svc.rename(&att.id, "new_name.txt").await.unwrap();
        assert_eq!(renamed.file_name, "new_name.txt");
        // 物理文件应该已被改名
        let new_abs = PathBuf::from(&renamed.absolute_path);
        let stored = new_abs.file_name().unwrap().to_string_lossy().to_string();
        assert_eq!(stored, "new_name.txt");
        assert!(new_abs.is_file(), "renamed file should exist");

        // 老文件路径应该不存在
        let old_abs = PathBuf::from(&att.absolute_path);
        assert!(!old_abs.exists(), "old file should be removed");

        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn rename_rejects_empty_and_path_separator() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("rename_me.txt");
        std::fs::write(&src, b"x").unwrap();
        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();

        // 空名
        let err = svc.rename(&att.id, "   ").await.unwrap_err();
        assert!(err.to_string().contains("不能为空"));

        // 含路径分隔符
        let err = svc.rename(&att.id, "a/b.txt").await.unwrap_err();
        assert!(err.to_string().contains("路径分隔符"));

        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn open_path_rejects_missing_id() {
        let db = build_test_db().await;
        let data_dir = std::env::temp_dir().join(format!("vada-att-test-{}", new_uuid()));
        let svc = AttachmentService::new(db, data_dir.clone());
        let err = svc.open_path("nonexistent-id").await.unwrap_err();
        assert!(err.to_string().contains("附件不存在"));
    }

    #[tokio::test]
    async fn open_path_reports_missing_file() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("gone.txt");
        std::fs::write(&src, b"temp").unwrap();
        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();
        // 物理删除文件（但 row 还在）
        std::fs::remove_file(&att.absolute_path).unwrap();
        let err = svc.open_path(&att.id).await.unwrap_err();
        assert!(
            err.to_string().contains("已被移动或删除"),
            "unexpected error: {err}"
        );
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// v2.2.9 回归测试：合同附件分类必须被正确解析。
    ///
    /// 之前 parse_category 缺 "contract" 分支，导致前端传 category="contract" 时被解析为 None
    /// → 回退到 AttachmentCategory::Reference → 文件被存到"资料"目录而非"合同附件"目录
    /// → 前端按 category=contract 过滤查不到 → 用户误以为"合同附件上传失败"。
    #[test]
    fn parse_category_supports_contract() {
        use crate::db::models::attachment::AttachmentCategory;
        assert_eq!(parse_category("contract"), Some(AttachmentCategory::Contract));
        // 兜底：未识别分类 → None（由调用方 unwrap_or 兜底）
        assert_eq!(parse_category("garbage_value"), None);
    }

    /// v2.2.9 端到端：合同附件上传后物理路径必须落在"合同附件"子目录。
    #[tokio::test]
    async fn upload_contract_attachment_uses_contract_subdir() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("contract.pdf");
        std::fs::write(&src, b"%PDF-1.4 fake").unwrap();

        let svc = AttachmentService::new(db, data_dir.clone());
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid.clone(),
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("contract".to_string()),
            })
            .await
            .unwrap();

        // DB.category 必须是 "contract"
        assert_eq!(att.category.as_deref(), Some("contract"));
        // 物理路径必须在"合同附件"子目录下
        let abs = PathBuf::from(&att.absolute_path);
        let parent = abs.parent().expect("parent dir");
        assert_eq!(
            parent.file_name().and_then(|s| s.to_str()),
            Some("合同附件"),
            "合同附件必须存到「合同附件」目录，实际: {parent:?}"
        );
        assert!(abs.is_file(), "文件应被实际写入磁盘");

        // 按 category=contract 过滤能查到
        let filtered = svc
            .list(AttachmentFilter {
                project_id: Some(pid),
                category: Some("contract".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].id, att.id);

        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// v2.36.0：粘贴图片按 `image_<时间戳>.<ext>` 落盘，并写入 attachments 行。
    #[tokio::test]
    async fn upload_bytes_writes_timestamped_image() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let svc = AttachmentService::new(db, data_dir.clone());

        let att = svc
            .upload_bytes(AttachmentBytesInput {
                project_id: pid.clone(),
                task_id: Some("task-1".into()),
                category: Some("task".into()),
                file_name: "screenshot.png".into(),
                data: b"png-bytes".to_vec(),
            })
            .await
            .unwrap();

        assert_eq!(att.project_id, pid);
        assert_eq!(att.task_id.as_deref(), Some("task-1"));
        assert_eq!(att.category.as_deref(), Some("task"));
        // 文件名必须是时间戳命名，不能保留原始名
        assert!(
            att.file_name.starts_with("image_") && att.file_name.ends_with(".png"),
            "unexpected file_name: {}",
            att.file_name
        );
        assert_ne!(att.file_name, "screenshot.png");
        // 物理文件存在且内容一致
        let abs = PathBuf::from(&att.absolute_path);
        assert!(abs.is_file());
        assert_eq!(std::fs::read(&abs).unwrap(), b"png-bytes");
        // 落在「任务附件」子目录
        assert_eq!(
            abs.parent().and_then(|p| p.file_name()).and_then(|s| s.to_str()),
            Some("任务附件")
        );

        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// v2.36.0：连续粘贴同名图片不会覆盖（每次名字都带时间戳）。
    #[tokio::test]
    async fn upload_bytes_never_overwrites_existing_image() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let svc = AttachmentService::new(db, data_dir.clone());

        let first = svc
            .upload_bytes(AttachmentBytesInput {
                project_id: pid.clone(),
                task_id: None,
                category: Some("task".into()),
                file_name: "image.png".into(),
                data: b"first".to_vec(),
            })
            .await
            .unwrap();
        let second = svc
            .upload_bytes(AttachmentBytesInput {
                project_id: pid,
                task_id: None,
                category: Some("task".into()),
                file_name: "image.png".into(),
                data: b"second".to_vec(),
            })
            .await
            .unwrap();

        assert_ne!(first.absolute_path, second.absolute_path);
        assert_eq!(std::fs::read(&first.absolute_path).unwrap(), b"first");
        assert_eq!(std::fs::read(&second.absolute_path).unwrap(), b"second");

        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// v2.36.0：空内容直接拒绝，避免产生 0 字节垃圾附件。
    #[tokio::test]
    async fn upload_bytes_rejects_empty_payload() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let svc = AttachmentService::new(db, data_dir.clone());
        let err = svc
            .upload_bytes(AttachmentBytesInput {
                project_id: pid,
                task_id: None,
                category: None,
                file_name: "empty.png".into(),
                data: Vec::new(),
            })
            .await
            .unwrap_err();
        assert!(err.to_string().contains("内容为空"), "unexpected: {err}");
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// v2.36.0：粘贴图片扩展名解析（异常后缀回退 png）。
    #[test]
    fn pasted_image_name_normalizes_extension() {
        let name = pasted_image_name("截图.JPEG");
        assert!(name.starts_with("image_"), "unexpected: {name}");
        assert!(name.ends_with(".jpeg"), "unexpected: {name}");
        let fallback = pasted_image_name("noext");
        assert!(fallback.ends_with(".png"), "unexpected: {fallback}");
    }
}
