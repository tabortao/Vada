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
    Attachment, AttachmentCategory, AttachmentFilter, AttachmentUploadInput,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{attachment_stamp, new_uuid, now_iso};

/// 附件服务
#[derive(Clone)]
pub struct AttachmentService {
    db: Arc<DatabaseConnection>,
}

impl AttachmentService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 上传附件：复制 source_path → 项目子目录，写入元数据
    pub async fn upload(&self, input: AttachmentUploadInput) -> CmdResult<Attachment> {
        // 1. 校验项目存在 + 取 folder_path
        let project = ProjEntity::find_by_id(input.project_id.clone())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {}", input.project_id)))?;
        let folder_path = PathBuf::from(&project.folder_path);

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
        let subdir = folder_path.join(category.subdir());
        std::fs::create_dir_all(&subdir)?;

        // 5. 目标文件名：<YYYYMMDD_HH_MM_NNN>_<original_name>（v1.5.0：时间戳+3位随机数）
        let file_name = source
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| AppError::Invalid("无法解析源文件名".into()))?;
        let stamped = format!("{}_{}", attachment_stamp(), file_name);
        let dest = subdir.join(&stamped);

        // 6. 复制文件
        std::fs::copy(&source, &dest)?;

        // 7. 收集元数据
        let file_size = std::fs::metadata(&dest).map(|m| m.len() as i64).unwrap_or(0);
        let mime_type = guess_mime(file_name);
        let added_at = now_iso();
        let id = new_uuid();
        let relative_path = format!("{}/{}", category.subdir(), stamped);

        // 8. 写入 DB
        let active = AttActive {
            id: Set(id.clone()),
            task_id: Set(input.task_id),
            project_id: Set(input.project_id),
            file_name: Set(file_name.to_string()),
            relative_path: Set(relative_path.clone()),
            absolute_path: Set(dest.to_string_lossy().to_string()),
            file_size: Set(file_size as i32),
            mime_type: Set(mime_type),
            category: Set(Some(category.as_str().to_string())),
            added_at: Set(added_at),
            added_by: Set(None),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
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
        "other" => Some(AttachmentCategory::Other),
        _ => None,
    }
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

        let svc = AttachmentService::new(db);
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
        let (pid, _data_dir) = seed_project(db.as_ref()).await;
        let svc = AttachmentService::new(db);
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
        let svc = AttachmentService::new(db.clone());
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
        let svc = AttachmentService::new(db);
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
        let svc = AttachmentService::new(db);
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
    async fn upload_uses_stamped_filename() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("photo.png");
        std::fs::write(&src, b"fake png").unwrap();

        let svc = AttachmentService::new(db);
        let att = svc
            .upload(AttachmentUploadInput {
                project_id: pid,
                task_id: None,
                source_path: src.to_string_lossy().to_string(),
                category: Some("reference".to_string()),
            })
            .await
            .unwrap();

        // 物理文件名应该以 <stamp>_photo.png 形式
        let abs = PathBuf::from(&att.absolute_path);
        let stamped_name = abs.file_name().unwrap().to_string_lossy().to_string();
        assert!(
            stamped_name.ends_with("_photo.png"),
            "expected _photo.png suffix, got: {stamped_name}"
        );
        assert!(stamped_name.starts_with("2026") || stamped_name.starts_with("2025"));

        // 物理清理
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    #[tokio::test]
    async fn open_path_rejects_missing_id() {
        let db = build_test_db().await;
        let svc = AttachmentService::new(db);
        let err = svc.open_path("nonexistent-id").await.unwrap_err();
        assert!(err.to_string().contains("附件不存在"));
    }

    #[tokio::test]
    async fn open_path_reports_missing_file() {
        let db = build_test_db().await;
        let (pid, data_dir) = seed_project(db.as_ref()).await;
        let src = data_dir.join("gone.txt");
        std::fs::write(&src, b"temp").unwrap();
        let svc = AttachmentService::new(db);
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
}
