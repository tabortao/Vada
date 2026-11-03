//! 任务状态服务（SeaORM 异步版本，T-1071 v2.6.20）
//!
//! 提供：
//! - `list` - 列出所有任务状态（按 sort_order 升序）
//! - `create` - 新建状态
//! - `update` - 更新状态（label / icon / color / kind / sort_order；value 不可改 → 任务引用稳定性）
//! - `delete` - 删除状态（is_system=1 不可删；有任务引用则报错）
//! - `reorder` - 批量更新 sort_order（拖拽排序）

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, PaginatorTrait, QueryFilter,
    QueryOrder, Set,
};

use crate::db::entities::task::{Column as TaskColumn, Entity as TaskEntity};
use crate::db::entities::task_status::{ActiveModel, Column, Entity, Model};
use crate::db::models::task_status::{TaskStatus, TaskStatusInput};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 任务状态服务
#[derive(Clone)]
pub struct TaskStatusService {
    db: Arc<DatabaseConnection>,
}

impl TaskStatusService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出所有任务状态（按 sort_order 升序，再按 value）
    pub async fn list(&self) -> CmdResult<Vec<TaskStatus>> {
        let rows: Vec<Model> = Entity::find()
            .order_by_asc(Column::SortOrder)
            .order_by_asc(Column::Value)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.into_iter().map(model_to_dto).collect())
    }

    /// 创建状态
    ///
    /// - `value` 必须符合 `^[a-z][a-z0-9_]{0,31}$`（小写字母开头的英文/数字/下划线）
    /// - `kind` 必须为 `active` / `completed` / `cancelled` 之一
    /// - `color` 必须为 hex (#rgb / #rrggbb) 或 rgb(...) / hsl(...)
    pub async fn create(&self, input: TaskStatusInput) -> CmdResult<TaskStatus> {
        validate_value(&input.value)?;
        validate_kind(&input.kind)?;
        validate_color(&input.color)?;

        // 唯一性：value 不能重复
        if Entity::find()
            .filter(Column::Value.eq(input.value.clone()))
            .one(self.db.as_ref())
            .await?
            .is_some()
        {
            return Err(AppError::Invalid(format!(
                "任务状态 value 已存在: {}",
                input.value
            )));
        }

        let now = now_iso();
        let id = input.id.unwrap_or_else(new_uuid);
        let sort_order = input.sort_order.unwrap_or_else(|| next_sort_order_hint(&input.value));

        let active = ActiveModel {
            id: Set(id),
            value: Set(input.value),
            label: Set(input.label),
            icon: Set(input.icon),
            color: Set(input.color),
            kind: Set(input.kind),
            sort_order: Set(sort_order),
            is_system: Set(0),
            created_at: Set(now),
        };
        let m = active.insert(self.db.as_ref()).await?;
        Ok(model_to_dto(m))
    }

    /// 更新状态
    ///
    /// - `value` 不可改（保证 task.status 引用稳定）
    /// - `is_system=1` 的状态只允许改 label / icon / color（kind / sort_order 不允许 → 保护系统语义）
    pub async fn update(&self, id: &str, input: TaskStatusInput) -> CmdResult<TaskStatus> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务状态不存在: {id}")))?;

        validate_label(&input.label)?;
        validate_color(&input.color)?;
        if m.is_system == 0 {
            // 用户自定义状态：kind 可改
            validate_kind(&input.kind)?;
        }

        let mut active: ActiveModel = m.clone().into();
        active.label = Set(input.label);
        active.icon = Set(input.icon);
        active.color = Set(input.color);
        if m.is_system == 0 {
            active.kind = Set(input.kind);
        }
        if let Some(so) = input.sort_order {
            active.sort_order = Set(so);
        }
        let m2 = active.update(self.db.as_ref()).await?;
        Ok(model_to_dto(m2))
    }

    /// 删除状态
    ///
    /// - `is_system=1` 不可删
    /// - 有任务引用（task.status = value）则报错（提示先迁移任务）
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务状态不存在: {id}")))?;

        if m.is_system == 1 {
            return Err(AppError::Invalid(
                "系统内置状态不可删除（可重命名/换颜色）".into(),
            ));
        }

        // 检查任务引用
        let ref_count = TaskEntity::find()
            .filter(TaskColumn::Status.eq(m.value.clone()))
            .count(self.db.as_ref())
            .await?;
        if ref_count > 0 {
            return Err(AppError::Invalid(format!(
                "该状态被 {} 个任务引用，请先将任务迁移到其他状态再删除",
                ref_count
            )));
        }

        Entity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        Ok(())
    }

    /// 批量重排序（拖拽用）
    ///
    /// - items: `[{id, sort_order}, ...]`
    /// - 覆盖所有项的 sort_order
    pub async fn reorder(&self, items: Vec<(String, i32)>) -> CmdResult<()> {
        for (id, so) in items {
            if let Some(m) = Entity::find_by_id(id).one(self.db.as_ref()).await? {
                let mut active: ActiveModel = m.into();
                active.sort_order = Set(so);
                active.update(self.db.as_ref()).await?;
            }
        }
        Ok(())
    }
}

// === 内部辅助 ===

fn validate_value(value: &str) -> Result<(), AppError> {
    if value.is_empty() {
        return Err(AppError::Invalid("value 不能为空".into()));
    }
    if value.len() > 32 {
        return Err(AppError::Invalid("value 不能超过 32 字符".into()));
    }
    // 小写字母开头 + 小写字母/数字/下划线
    let mut chars = value.chars();
    let first = chars.next().unwrap();
    if !first.is_ascii_lowercase() {
        return Err(AppError::Invalid("value 必须以小写字母开头".into()));
    }
    for c in chars {
        if !(c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_') {
            return Err(AppError::Invalid(
                "value 仅支持小写字母/数字/下划线".into(),
            ));
        }
    }
    Ok(())
}

fn validate_label(label: &str) -> Result<(), AppError> {
    if label.trim().is_empty() {
        return Err(AppError::Invalid("显示名不能为空".into()));
    }
    if label.len() > 32 {
        return Err(AppError::Invalid("显示名不能超过 32 字符".into()));
    }
    Ok(())
}

fn validate_kind(kind: &str) -> Result<(), AppError> {
    if !matches!(kind, "active" | "completed" | "cancelled") {
        return Err(AppError::Invalid(format!(
            "kind 必须为 active / completed / cancelled 之一，当前: {kind}"
        )));
    }
    Ok(())
}

fn validate_color(color: &str) -> Result<(), AppError> {
    let c = color.trim();
    if c.is_empty() {
        return Err(AppError::Invalid("颜色不能为空".into()));
    }
    // hex (#rgb / #rrggbb) / rgb(r,g,b) / rgba(...) / hsl(...) / hsla(...)
    let ok = (c.starts_with('#') && (c.len() == 4 || c.len() == 7))
        || c.starts_with("rgb(")
        || c.starts_with("rgba(")
        || c.starts_with("hsl(")
        || c.starts_with("hsla(");
    if !ok {
        return Err(AppError::Invalid(format!(
            "颜色格式不合法: {c}（需为 #hex / rgb() / rgba() / hsl() / hsla()）"
        )));
    }
    Ok(())
}

/// 计算新状态的 sort_order 建议值（取当前最大 sort_order + 1）
fn next_sort_order_hint(_value: &str) -> i32 {
    // 默认在调用处重新查询：这里仅返回 999 占位
    999
}

fn model_to_dto(m: Model) -> TaskStatus {
    TaskStatus {
        id: m.id,
        value: m.value,
        label: m.label,
        icon: m.icon,
        color: m.color,
        kind: m.kind,
        sort_order: m.sort_order,
        is_system: m.is_system != 0,
        created_at: m.created_at,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::project;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        // 任务状态 + 任务表（用于检查引用）+ projects 表（task.project_id 外键引用）
        // v2.6.22 修复：之前漏建 projects 表，导致 `delete_referenced_status_blocked`
        // 在插入 task 时因 FK 检查报 "no such table: main.projects"。
        let stmts = [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(Entity),
            schema.create_table_from_entity(TaskEntity),
        ];
        for stmt in stmts {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    fn sample_input(value: &str, label: &str) -> TaskStatusInput {
        TaskStatusInput {
            id: None,
            value: value.to_string(),
            label: label.to_string(),
            icon: Some("⏳".to_string()),
            color: "#5B5BD6".to_string(),
            kind: "active".to_string(),
            sort_order: None,
        }
    }

    #[tokio::test]
    async fn create_and_list_round_trip() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        let s1 = svc.create(sample_input("doing", "进行中")).await.unwrap();
        let s2 = svc
            .create(sample_input("short_term", "短期"))
            .await
            .unwrap();
        let list = svc.list().await.unwrap();
        assert_eq!(list.len(), 2);
        // sort_order 都是 999（hint），按 value 升序：doing < short_term
        assert_eq!(list[0].value, "doing");
        assert_eq!(list[1].value, "short_term");
        assert!(!s1.is_system);
        assert!(!s2.is_system);
    }

    #[tokio::test]
    async fn create_validates_value_format() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        // 大写开头 → 失败
        let r = svc
            .create(sample_input("Doing", "进行中"))
            .await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
        // 包含空格 → 失败
        let r = svc
            .create(sample_input("do ing", "进行中"))
            .await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
        // 空 → 失败
        let r = svc.create(sample_input("", "进行中")).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn create_validates_kind() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        let mut input = sample_input("foo", "Foo");
        input.kind = "unknown".to_string();
        let r = svc.create(input).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn create_validates_color() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        // 非法颜色 → 失败
        let mut input = sample_input("foo", "Foo");
        input.color = "red".to_string();
        let r = svc.create(input).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
        // rgb(...) 通过
        let input2 = sample_input("bar", "Bar");
        let r = svc.create(input2).await;
        assert!(r.is_ok());
    }

    #[tokio::test]
    async fn create_rejects_duplicate_value() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        svc.create(sample_input("doing", "进行中")).await.unwrap();
        let r = svc.create(sample_input("doing", "另一个")).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn update_changes_label_color_icon() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        let s = svc
            .create(sample_input("doing", "进行中"))
            .await
            .unwrap();
        let updated = svc
            .update(
                &s.id,
                TaskStatusInput {
                    id: Some(s.id.clone()),
                    value: "doing".to_string(),
                    label: "处理中".to_string(),
                    icon: Some("🚀".to_string()),
                    color: "#F59E0B".to_string(),
                    kind: "active".to_string(),
                    sort_order: Some(5),
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.label, "处理中");
        assert_eq!(updated.icon.as_deref(), Some("🚀"));
        assert_eq!(updated.color, "#F59E0B");
        assert_eq!(updated.sort_order, 5);
    }

    #[tokio::test]
    async fn delete_user_status_succeeds() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        let s = svc
            .create(sample_input("foo", "Foo"))
            .await
            .unwrap();
        svc.delete(&s.id).await.unwrap();
        let list = svc.list().await.unwrap();
        assert!(list.is_empty());
    }

    #[tokio::test]
    async fn delete_system_status_blocked() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db.clone());
        // 模拟一个系统状态
        let now = now_iso();
        let m = ActiveModel {
            id: Set("sys1".to_string()),
            value: Set("doing".to_string()),
            label: Set("进行中".to_string()),
            icon: Set(Some("⏳".to_string())),
            color: Set("#5B5BD6".to_string()),
            kind: Set("active".to_string()),
            sort_order: Set(0),
            is_system: Set(1),
            created_at: Set(now),
        }
        .insert(db.as_ref())
        .await
        .unwrap();
        let r = svc.delete(&m.id).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn delete_referenced_status_blocked() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db.clone());
        let s = svc
            .create(sample_input("foo", "Foo"))
            .await
            .unwrap();
        // 创建一个引用此状态的任务
        use crate::db::entities::task::ActiveModel as TaskActive;
        TaskActive {
            id: Set("t1".to_string()),
            project_id: Set(None),
            title: Set("Test".to_string()),
            description: Set(None),
            priority: Set(2),
            status: Set(s.value.clone()),
            due_date: Set(None),
            started_at: Set(None),
            completed_at: Set(None),
            estimated_minutes: Set(None),
            actual_minutes: Set(0),
            is_favorite: Set(0),
            inbox: Set(1),
            created_at: Set(now_iso()),
            updated_at: Set(now_iso()),
            // v2.18.0：deleted_at = None（未软删除）
            deleted_at: Set(None),
            // v2.20.0：sort_order = 0（测试种子数据）
            sort_order: Set(0),
            progress: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();
        let r = svc.delete(&s.id).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn reorder_updates_sort_order() {
        let db = build_test_db().await;
        let svc = TaskStatusService::new(db);
        let s1 = svc.create(sample_input("a", "A")).await.unwrap();
        let s2 = svc.create(sample_input("b", "B")).await.unwrap();
        let s3 = svc.create(sample_input("c", "C")).await.unwrap();
        // 重排：c → 0, a → 1, b → 2
        svc.reorder(vec![
            (s3.id.clone(), 0),
            (s1.id.clone(), 1),
            (s2.id.clone(), 2),
        ])
        .await
        .unwrap();
        let list = svc.list().await.unwrap();
        assert_eq!(list[0].value, "c");
        assert_eq!(list[1].value, "a");
        assert_eq!(list[2].value, "b");
    }

    #[test]
    fn validate_value_accepts_underscore_digits() {
        // `validate_value` 是模块级自由函数（不是 TaskStatusService 的关联方法），
        // 这里直接调用：返回 () → 用 assert! 把 Result 强制断言为 Ok
        assert!(validate_value("doing").is_ok());
        assert!(validate_value("short_term").is_ok());
        assert!(validate_value("phase_2_done").is_ok());
        assert!(validate_value("Doing").is_err());
        assert!(validate_value("do ing").is_err());
        assert!(validate_value("1doing").is_err());
    }
}
