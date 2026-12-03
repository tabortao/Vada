//! 项目服务（SeaORM 异步版本）
//!
//! 替换原 `rusqlite` 实现，使用 `sea_orm::DatabaseConnection`。
//! 所有方法为 `async fn`，由 Tauri 命令直接 `await` 调用。
//!
//! 旧 service 已删除；新 service 在 `db/entities/project.rs` 的 Entity 之上
//! 使用 `ActiveModel` / `Column` / `Entity` API。

use std::path::Path;
use std::sync::Arc;

use sea_orm::{
    sea_query::Expr, ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait,
    IntoActiveModel, ModelTrait, QueryFilter, QueryOrder, Set, TransactionTrait,
};

use crate::db::entities::project::{ActiveModel, Column, Entity, Model};
use crate::db::models::project::{Project, ProjectInput, ProjectProgress, ProjectReorderItem};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 项目服务（持有 SeaORM 异步连接）
#[derive(Clone)]
pub struct ProjectService {
    db: Arc<DatabaseConnection>,
}

impl ProjectService {
    /// 构造
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出项目
    ///
    /// - `include_archived = false` 时仅返回 `status = 'active'` 的项目；
    /// - `search` 若提供，则按 name / code / notes / client / project_type 模糊匹配（v2.8.0）
    /// - **v2.15.0 T-3063**：附带每个项目的 `task_count`（**未完成任务数**，active 类）
    pub async fn list(
        &self,
        include_archived: bool,
        search: Option<&str>,
    ) -> CmdResult<Vec<Project>> {
        let mut q = Entity::find();
        if !include_archived {
            q = q.filter(Column::Status.eq("active"));
        }
        if let Some(s) = search {
            // v2.8.0：搜索同时匹配 name / code / notes / client / project_type
            // 之前只匹配 name，无法命中项目备注/复盘内容
            // 转义单引号（SQL 注入防护）
            let safe = s.replace('\'', "''");
            let pattern = format!("%{safe}%");
            q = q.filter(Expr::cust(format!(
                "(name LIKE '{pat}' OR IFNULL(code, '') LIKE '{pat}' OR IFNULL(notes, '') LIKE '{pat}' OR IFNULL(client, '') LIKE '{pat}' OR IFNULL(type, '') LIKE '{pat}')",
                pat = pattern
            )));
        }
        let rows: Vec<Model> = q
            // v2.25.0：list 排序改为 status ASC, sort_order ASC, updated_at DESC
            //   - status ASC：active 优先于 archived（"active" < "archived"）
            //   - sort_order ASC：用户手动排序（拖拽后由 computeProjectReorderItems 写入）
            //   - updated_at DESC：sort_order 相同时按最近更新（兜底，兼容老数据 sort_order=0）
            .order_by_asc(Column::Status)
            .order_by_asc(Column::SortOrder)
            .order_by_desc(Column::UpdatedAt)
            .all(self.db.as_ref())
            .await?;

        // v2.15.0 T-3063：批量计算每个项目的未完成任务数（一次 SQL）
        // - 仅统计 status 在 active 类（doing/short_term/long_term）
        // - 性能：N 个项目只需 1 次 SQL（GROUP BY），不必 N 次
        let task_counts = self.batch_active_task_counts_by_project().await?;

        Ok(rows
            .into_iter()
            .map(|m| {
                let count = task_counts.get(&m.id).copied().unwrap_or(0);
                let mut dto = model_to_dto(m);
                dto.task_count = Some(count);
                dto
            })
            .collect())
    }

    /// v2.15.0 T-3063：批量查询所有项目的未完成任务数（active 类）
    ///
    /// 返回 `HashMap<project_id, count>`，缺省视为 0。
    /// 性能：单次 SQL，避免 N+1。
    async fn batch_active_task_counts_by_project(
        &self,
    ) -> CmdResult<std::collections::HashMap<String, i64>> {
        use sea_orm::{ConnectionTrait, Statement, DbBackend};
        use std::collections::HashMap;
        // status IN 子查询：active 类 = doing / short_term / long_term（与 task_statuses.kind=active 一致）
        // 为简化直接列举，与 task_service::list 的 status_in 映射一致
        let sql = "SELECT project_id, COUNT(*) AS cnt \
                   FROM tasks \
                   WHERE project_id IS NOT NULL \
                     AND status IN ('doing','short_term','long_term') \
                     AND deleted_at IS NULL \
                   GROUP BY project_id";
        let stmt = Statement {
            sql: sql.to_string(),
            values: None,
            db_backend: DbBackend::Sqlite,
        };
        let rows = self.db.as_ref().query_all(stmt).await?;
        let mut out: HashMap<String, i64> = HashMap::new();
        for row in rows {
            // SeaORM 1.1: row.try_get_by::<String, _>("project_id")? 与 row.try_get_by::<i64, _>("cnt")?
            let pid: String = row.try_get_by("project_id").unwrap_or_default();
            let cnt: i64 = row.try_get_by("cnt").unwrap_or(0);
            if !pid.is_empty() {
                out.insert(pid, cnt);
            }
        }
        Ok(out)
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<Project> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 创建项目
    ///
    /// 1. 生成 UUID + 计算项目文件夹路径
    /// 2. 在 `data_dir/<sanitized_name>` 下创建标准子目录
    /// 3. INSERT 默认状态 active + 计算的 folder_path
    /// 4. v2.25.0：`sort_order = 同状态组 max(sort_order) + 1`（新建项目排在最后）
    pub async fn create(&self, input: ProjectInput, data_dir: &Path) -> CmdResult<Project> {
        let now = now_iso();
        let id = new_uuid();
        let folder_name = sanitize_folder_name(&input.name)?;
        let folder_path = data_dir.join(&folder_name);

        // 路径越界断言：先创建目录，再用 canonicalize 校验它确实位于 data_dir 之内。
        // 即使 sanitize 出现回归，也不会把文件写到数据目录之外。
        // 错误消息不包含绝对路径，避免通过 API/IPC 泄露本机目录结构。
        let canonical_root = data_dir
            .canonicalize()
            .map_err(|_| AppError::Invalid("项目数据目录不可用".into()))?;
        std::fs::create_dir_all(&folder_path)
            .map_err(|_| AppError::Invalid("无法创建项目目录".into()))?;
        let canonical_child = folder_path
            .canonicalize()
            .map_err(|_| AppError::Invalid("无法创建项目目录".into()))?;
        if !canonical_child.starts_with(&canonical_root) {
            return Err(AppError::Invalid("项目名称导致目录越界，已拒绝".into()));
        }

        for sub in ["资料", "任务附件", "周报", "月报", "备注", "复盘"] {
            let _ = std::fs::create_dir_all(folder_path.join(sub));
        }

        // v2.25.0：新建项目 sort_order = 同状态组 max(sort_order) + 1
        // - 仅在 active 组内追加（默认创建都是 active）
        // - 兜底 max=-1 → 0（空表时）
        let next_sort_order = self.next_sort_order_for("active").await?;

        let active = ActiveModel {
            id: Set(id.clone()),
            name: Set(input.name),
            code: Set(input.code),
            project_type: Set(input.project_type),
            phase: Set(input.phase),
            client: Set(input.client),
            start_date: Set(input.start_date),
            end_date: Set(input.end_date),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(input.notes),
            folder_path: Set(folder_path.to_string_lossy().to_string()),
            color: Set(input.color),
            // v2.2.8：支持项目缩略图
            thumbnail_path: Set(input.thumbnail_path),
            // v2.25.0：手动排序值
            sort_order: Set(next_sort_order),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    /// 更新项目
    pub async fn update(&self, id: &str, input: ProjectInput) -> CmdResult<Project> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {id}")))?;
        let now = now_iso();
        let mut active: ActiveModel = m.into_active_model();
        active.name = Set(input.name);
        active.code = Set(input.code);
        active.project_type = Set(input.project_type);
        active.phase = Set(input.phase);
        active.client = Set(input.client);
        active.start_date = Set(input.start_date);
        active.end_date = Set(input.end_date);
        active.notes = Set(input.notes);
        active.color = Set(input.color);
        // v2.2.8：支持项目缩略图更新
        active.thumbnail_path = Set(input.thumbnail_path);
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 归档 / 取消归档
    pub async fn archive(&self, id: &str, archived: bool) -> CmdResult<Project> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {id}")))?;
        let now = now_iso();
        let mut active: ActiveModel = m.into_active_model();
        active.status = Set(if archived { "archived" } else { "active" }.to_string());
        active.archived_at = Set(if archived { Some(now.clone()) } else { None });
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 删除项目（可选删除文件夹）
    pub async fn delete(&self, id: &str, delete_folder: bool) -> CmdResult<()> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {id}")))?;
        let folder_path = m.folder_path.clone();
        m.delete(self.db.as_ref()).await?;
        if delete_folder {
            let _ = std::fs::remove_dir_all(&folder_path);
        }
        Ok(())
    }

    /// v2.25.0：批量重排项目（拖拽排序）
    ///
    /// - 前端拖拽后用 `computeProjectReorderItems` 计算整体重排序列
    /// - 在事务内逐条 UPDATE sort_order（任一 id 不存在 → 回滚返回 `NotFound`）
    /// - 不修改 status（仅重排 active 状态的展示顺序，archived 项目由 status 隔离不参与重排）
    /// - list 时 `status ASC, sort_order ASC, updated_at DESC` 反映新顺序
    pub async fn reorder(&self, items: Vec<ProjectReorderItem>) -> CmdResult<()> {
        let txn = self.db.begin().await?;
        for it in items {
            let m = Entity::find_by_id(it.id.clone())
                .one(&txn)
                .await?
                .ok_or_else(|| AppError::NotFound(format!("项目不存在: {}", it.id)))?;
            let mut active: ActiveModel = m.into_active_model();
            active.sort_order = Set(it.sort_order);
            active.update(&txn).await?;
        }
        txn.commit().await?;
        Ok(())
    }

    /// v2.25.0：查询指定状态组的下一个 sort_order（max + 1）
    ///
    /// - 给新创建的项目用，追加在分组尾部
    /// - 空表 / 空组：返回 0（兜底 max=-1 + 1 = 0）
    async fn next_sort_order_for(&self, status: &str) -> CmdResult<i32> {
        use sea_orm::{ConnectionTrait, DbBackend, Statement};
        let safe_status = status.replace('\'', "''");
        let sql = format!(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM projects WHERE status = '{safe_status}'"
        );
        let stmt = Statement::from_string(DbBackend::Sqlite, sql);
        let row = self
            .db
            .as_ref()
            .query_one(stmt)
            .await?
            .ok_or_else(|| AppError::Other("next_sort_order_for query returned no row".into()))?;
        let next: i32 = row
            .try_get_by::<i64, _>("next")
            .ok()
            .map(|v| v as i32)
            .unwrap_or(0);
        Ok(next)
    }

    /// 计算项目内任务进度
    ///
    /// 返回 `ProjectProgress { total, completed, overdue, in_progress, completion_rate }`。
    /// 使用 `Expr::cust` + `SUM(CASE WHEN ...)` 聚合。
    pub async fn progress(&self, project_id: &str) -> CmdResult<ProjectProgress> {
        use sea_orm::{ConnectionTrait, DbBackend, Statement};

        // 单条 SQL 聚合查询，复用迁移表的字段命名。
        let stmt = Statement::from_string(
            DbBackend::Sqlite,
            format!(
                "SELECT \
                    COUNT(*) AS total, \
                    SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) AS completed, \
                    SUM(CASE WHEN status IN ('todo','doing') AND due_date IS NOT NULL AND due_date < '{now}' THEN 1 ELSE 0 END) AS overdue, \
                    SUM(CASE WHEN status='doing' THEN 1 ELSE 0 END) AS in_progress \
                 FROM tasks WHERE project_id = '{pid}' AND deleted_at IS NULL",
                now = now_iso(),
                pid = project_id.replace('\'', "''"),
            ),
        );

        let row = self
            .db
            .as_ref()
            .query_one(stmt)
            .await?
            .ok_or_else(|| AppError::Other("progress query returned no row".into()))?;

        // SUM() 在无匹配行时返回 NULL；try_get_by 拿到 Option<i64>，
        // None → 0 视作空项目（0 任务）。
        let total: i64 = row
            .try_get_by::<Option<i64>, _>("total")
            .ok()
            .flatten()
            .unwrap_or(0);
        let completed: i64 = row
            .try_get_by::<Option<i64>, _>("completed")
            .ok()
            .flatten()
            .unwrap_or(0);
        let overdue: i64 = row
            .try_get_by::<Option<i64>, _>("overdue")
            .ok()
            .flatten()
            .unwrap_or(0);
        let in_progress: i64 = row
            .try_get_by::<Option<i64>, _>("in_progress")
            .ok()
            .flatten()
            .unwrap_or(0);
        let rate = if total == 0 {
            0.0
        } else {
            (completed as f64) * 100.0 / (total as f64)
        };
        let completion_rate = (rate * 10.0).round() / 10.0;

        Ok(ProjectProgress {
            project_id: project_id.to_string(),
            total,
            completed,
            overdue,
            in_progress,
            completion_rate,
        })
    }
}

/// 把 SeaORM `Model` 转换为前端 DTO
fn model_to_dto(m: Model) -> Project {
    Project {
        id: m.id,
        name: m.name,
        code: m.code,
        project_type: m.project_type,
        phase: m.phase,
        client: m.client,
        start_date: m.start_date,
        end_date: m.end_date,
        status: m.status,
        archived_at: m.archived_at,
        created_at: m.created_at,
        updated_at: m.updated_at,
        notes: m.notes,
        folder_path: m.folder_path,
        color: m.color,
        // v2.2.8：项目缩略图
        thumbnail_path: m.thumbnail_path,
        // v2.15.0 T-3063：list 时由 service 填充，单 get 为 None
        task_count: None,
        // v2.25.0：手动排序值（同状态组内按升序排列）
        sort_order: m.sort_order,
    }
}

/// 把用户输入的项目名转换为**单个安全目录名**
///
/// v2.33.1 安全修复：原实现只替换 Windows 非法字符，不处理 `..`。
/// 用户输入 `".."` / `"../x"` 时 `data_dir.join(name)` 可越界到数据目录之外。
///
/// 现在的规则：
/// 1. 路径分隔符与 Windows 非法字符替换为 `_`（`..` 因此失去目录语义）
/// 2. 去掉控制字符（NUL / 换行等）
/// 3. 去掉首尾空白与尾部点号/空格（Windows 不允许目录名以 `.` 或空格结尾）
/// 4. 拒绝空名、纯点号、Windows 保留设备名（CON / NUL / COM1 ...）
///
/// 调用方仍需在 `create_dir_all` 后用 `canonicalize` 断言目录位于 data_dir 内。
fn sanitize_folder_name(name: &str) -> Result<String, AppError> {
    let replaced: String = name
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            _ => c,
        })
        .collect();

    let cleaned: String = replaced.chars().filter(|c| !c.is_control()).collect();
    let trimmed = cleaned
        .trim()
        .trim_end_matches(|c: char| c == ' ' || c == '.');

    if trimmed.is_empty() || trimmed.chars().all(|c| c == '.') {
        return Err(AppError::Invalid(
            "项目名称不能为空或仅由点号组成".into(),
        ));
    }

    // Windows 保留设备名（大小写不敏感；`con.txt` 同样非法）
    let stem = trimmed
        .split('.')
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();
    const RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
        "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    if RESERVED.contains(&stem.as_str()) {
        return Err(AppError::Invalid(format!(
            "项目名称不能使用系统保留名: {trimmed}"
        )));
    }

    // 双保险：结果必须是单个路径段
    if trimmed.contains('/') || trimmed.contains('\\') {
        return Err(AppError::Invalid("项目名称包含非法路径片段".into()));
    }

    Ok(trimmed.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::project;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};
    use std::path::PathBuf;
    use tempfile::tempdir;

    #[test]
    fn sanitize_replaces_illegal_chars() {
        let n = sanitize_folder_name("a/b\\c:d*e?f\"g<h>i|j").unwrap();
        assert!(!n.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|']));
        assert_eq!(n, "a_b_c_d_e_f_g_h_i_j");
    }

    #[test]
    fn sanitize_trims_whitespace() {
        let n = sanitize_folder_name("  hello  ").unwrap();
        assert_eq!(n, "hello");
    }

    #[test]
    fn sanitize_keeps_chinese() {
        let n = sanitize_folder_name("海绵城市项目").unwrap();
        assert_eq!(n, "海绵城市项目");
    }

    /// v2.33.1 安全回归：`..` 必须被拒绝，而不是变成可越界的目录名
    #[test]
    fn sanitize_rejects_dotdot() {
        assert!(sanitize_folder_name("..").is_err());
        assert!(sanitize_folder_name("...").is_err());
        assert!(sanitize_folder_name(" . ").is_err());
    }

    /// 分隔符被替换后，`../x` 只能是单个安全目录名
    #[test]
    fn sanitize_neutralizes_parent_segments() {
        let n = sanitize_folder_name("../escape").unwrap();
        assert_eq!(n, ".._escape");
        assert!(!n.contains('/') && !n.contains('\\'));
    }

    #[test]
    fn sanitize_rejects_empty_and_controls() {
        assert!(sanitize_folder_name("   ").is_err());
        assert!(sanitize_folder_name("\0\n\t").is_err());
    }

    /// Windows 保留设备名不能作为目录名（`con` / `CON.txt` 等）
    #[test]
    fn sanitize_rejects_windows_reserved_names() {
        assert!(sanitize_folder_name("con").is_err());
        assert!(sanitize_folder_name("NUL.txt").is_err());
        assert!(sanitize_folder_name("com1").is_err());
        assert!(sanitize_folder_name("lpt9").is_err());
        assert!(sanitize_folder_name("console").is_ok());
    }

    /// Windows 目录名不能以点号/空格结尾
    #[test]
    fn sanitize_strips_trailing_dots_and_spaces() {
        assert_eq!(sanitize_folder_name("项目.").unwrap(), "项目");
        assert_eq!(sanitize_folder_name("项目 . ").unwrap(), "项目");
    }

    /// 构造内存 SQLite + 应用 schema 的 SeaORM 连接
    async fn build_test_db() -> Arc<DatabaseConnection> {
        use crate::db::entities::task;
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        // projects（被测主体）
        let stmt = schema.create_table_from_entity(project::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        // tasks（progress 聚合查询需要的副表）
        let stmt = schema.create_table_from_entity(task::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        Arc::new(db)
    }

    fn sample_input(name: &str) -> ProjectInput {
        ProjectInput {
            name: name.to_string(),
            code: Some("C-001".to_string()),
            project_type: "sponge".to_string(),
            phase: "scheme".to_string(),
            client: Some("T 先生".to_string()),
            start_date: Some("2026-01-01".to_string()),
            end_date: Some("2026-12-31".to_string()),
            notes: Some("test notes".to_string()),
            color: Some("#5B5BD6".to_string()),
            thumbnail_path: None,
        }
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();
        let p = svc
            .create(sample_input("海绵项目"), dir.path())
            .await
            .unwrap();
        assert_eq!(p.name, "海绵项目");
        assert_eq!(p.status, "active");
        assert!(p.folder_path.contains("海绵项目"));
        // 文件夹已创建
        assert!(PathBuf::from(&p.folder_path).exists());
        // 子目录已创建
        assert!(PathBuf::from(&p.folder_path).join("资料").exists());
        // get 回来
        let got = svc.get(&p.id).await.unwrap();
        assert_eq!(got.id, p.id);
    }

    /// v2.33.1 安全回归：恶意项目名不能把目录写到 data_dir 之外
    #[tokio::test]
    async fn create_rejects_path_traversal_name() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();

        // `..` 直接拒绝
        assert!(svc.create(sample_input(".."), dir.path()).await.is_err());

        // `../escape` 被中和为单段目录，最终仍位于 data_dir 内
        let p = svc
            .create(sample_input("../escape"), dir.path())
            .await
            .unwrap();
        let folder = PathBuf::from(&p.folder_path);
        let root = dir.path().canonicalize().unwrap();
        let child = folder.canonicalize().unwrap();
        assert!(child.starts_with(&root));
        assert_eq!(child.parent(), Some(root.as_path()));
    }

    #[tokio::test]
    async fn list_filters_archived() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();

        let p1 = svc.create(sample_input("A"), dir.path()).await.unwrap();
        let p2 = svc.create(sample_input("B"), dir.path()).await.unwrap();
        // 仅 active
        let active = svc.list(false, None).await.unwrap();
        assert_eq!(active.len(), 2);
        // 归档 p1
        svc.archive(&p1.id, true).await.unwrap();
        let active = svc.list(false, None).await.unwrap();
        assert_eq!(active.len(), 1);
        assert_eq!(active[0].id, p2.id);
        // 包含归档
        let all = svc.list(true, None).await.unwrap();
        assert_eq!(all.len(), 2);
        // 取消归档
        svc.archive(&p1.id, false).await.unwrap();
        let active = svc.list(false, None).await.unwrap();
        assert_eq!(active.len(), 2);
    }

    /// v2.8.0：项目搜索同时匹配 name / code / notes / client / project_type
    #[tokio::test]
    async fn list_search_matches_notes() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();

        // 项目1：name 不含"海绵"，notes 含
        let mut input1 = sample_input("A 项目");
        input1.notes = Some("这是一个海绵城市相关的咨询项目".to_string());
        svc.create(input1, dir.path()).await.unwrap();
        // 项目2：name 含"海绵"
        let mut input2 = sample_input("B 海绵城市");
        input2.notes = Some("无关".to_string());
        svc.create(input2, dir.path()).await.unwrap();
        // 项目3：都不含
        svc.create(sample_input("C 无关"), dir.path()).await.unwrap();

        // 搜"海绵" → 应命中 项目1（notes）和 项目2（name）
        let found = svc.list(false, Some("海绵")).await.unwrap();
        assert_eq!(found.len(), 2);
        let names: Vec<String> = found.iter().map(|p| p.name.clone()).collect();
        assert!(names.contains(&"A 项目".to_string()));
        assert!(names.contains(&"B 海绵城市".to_string()));
    }

    /// v2.8.0：项目搜索匹配 client
    #[tokio::test]
    async fn list_search_matches_client() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();
        let mut input1 = sample_input("X 咨询");
        input1.client = Some("某知名建设集团".to_string());
        svc.create(input1, dir.path()).await.unwrap();
        svc.create(sample_input("Y 其他"), dir.path()).await.unwrap();

        let found = svc.list(false, Some("建设集团")).await.unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "X 咨询");
    }

    #[tokio::test]
    async fn update_changes_fields() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();
        let p = svc.create(sample_input("原名"), dir.path()).await.unwrap();
        let mut input = sample_input("新名");
        input.notes = Some("已更新".to_string());
        let updated = svc.update(&p.id, input).await.unwrap();
        assert_eq!(updated.name, "新名");
        assert_eq!(updated.notes.as_deref(), Some("已更新"));
    }

    #[tokio::test]
    async fn delete_keeps_folder_by_default() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();
        let p = svc.create(sample_input("ToDelete"), dir.path()).await.unwrap();
        let folder = PathBuf::from(&p.folder_path);
        assert!(folder.exists());
        // delete_folder = false：文件夹保留
        svc.delete(&p.id, false).await.unwrap();
        assert!(folder.exists());
        // get 失败
        assert!(svc.get(&p.id).await.is_err());
    }

    #[tokio::test]
    async fn delete_with_folder_removes_files() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db.clone());
        let dir = tempdir().unwrap();
        let p = svc.create(sample_input("ToDel2"), dir.path()).await.unwrap();
        let folder = PathBuf::from(&p.folder_path);
        assert!(folder.exists());
        // delete_folder = true：物理删除
        svc.delete(&p.id, true).await.unwrap();
        assert!(!folder.exists());
    }

    #[tokio::test]
    async fn get_missing_returns_not_found() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db);
        let r = svc.get("non-existent-id").await;
        assert!(matches!(r, Err(AppError::NotFound(_))));
    }

    #[tokio::test]
    async fn progress_empty_project_returns_zero() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db);
        let p = svc
            .create(sample_input("Empty"), std::env::temp_dir().as_path())
            .await
            .unwrap();
        let prog = svc.progress(&p.id).await.unwrap();
        assert_eq!(prog.total, 0);
        assert_eq!(prog.completed, 0);
        assert_eq!(prog.overdue, 0);
        assert_eq!(prog.in_progress, 0);
        assert!((prog.completion_rate - 0.0).abs() < 1e-9);
    }
}
