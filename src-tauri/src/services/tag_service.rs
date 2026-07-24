//! 标签服务（SeaORM 异步版本）
//!
//! v2.6.23 T-1075：扩展为支持二级标签 / emoji / 置顶 / 拖拽排序。
//!
//! 提供方法：
//! - `list` — 全量列表（含 child_count），按 `pinned DESC, sort_order ASC, name ASC` 排序
//! - `create` — 创建一级或二级标签（含禁用字符 / 父级合法性校验）
//! - `update` — 部分更新
//! - `delete` — 删除（级联：子标签 + task_tags 自动清理）
//! - `reorder` — 批量改 sort_order
//! - `set_pinned` — 快捷置顶切换

use std::sync::Arc;

use sea_orm::{
    sea_query::Expr, ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel,
    PaginatorTrait, QueryFilter, QueryOrder, Set, TransactionTrait,
};

use crate::db::entities::tag::{ActiveModel, Column, Entity, Model};
use crate::db::models::tag::{Tag, TagInput, TagReorderItem, TagUpdate};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 标签名禁用字符（v2.6.23 T-1075：用户原话）
///
/// 禁止字符：`\ / " # : * ? > < |` 和空格
pub const TAG_NAME_FORBIDDEN_CHARS: &[char] =
    &['\\', '/', '"', '#', ':', '*', '?', '>', '<', '|', ' '];

/// 标签服务
#[derive(Clone)]
pub struct TagService {
    db: Arc<DatabaseConnection>,
}

impl TagService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出所有标签（含一级 + 二级 + child_count）
    ///
    /// 排序：`pinned DESC, sort_order ASC, name ASC`
    ///
    /// v2.15.0 T-3063：附带每个标签的 `task_count`（**未完成任务数**，active 类）
    pub async fn list(&self) -> CmdResult<Vec<Tag>> {
        let rows: Vec<Model> = Entity::find()
            .order_by_desc(Column::Pinned)
            .order_by_asc(Column::SortOrder)
            .order_by_asc(Column::Name)
            .all(self.db.as_ref())
            .await?;

        // 计算 child_count：一次性 GROUP BY 查询，避免 N+1
        let counts = self.compute_child_counts().await?;
        // v2.15.0 T-3063：计算 task_count：一次 JOIN + GROUP BY 拿到每个标签的未完成任务数
        let task_counts = self.compute_active_task_counts().await?;

        Ok(rows
            .into_iter()
            .map(|m| {
                let count = counts.get(&m.id).copied().unwrap_or(0);
                let task_count = task_counts.get(&m.id).copied().unwrap_or(0);
                model_to_dto(m, count, task_count)
            })
            .collect())
    }

    /// 一次性查询所有 parent_id 的子标签计数
    async fn compute_child_counts(&self) -> CmdResult<std::collections::HashMap<String, i64>> {
        use sea_orm::{ConnectionTrait, DbBackend, Statement};
        let stmt = Statement::from_string(
            DbBackend::Sqlite,
            "SELECT parent_id, COUNT(*) AS cnt FROM tags \
             WHERE parent_id IS NOT NULL GROUP BY parent_id"
                .to_string(),
        );
        let rows = self
            .db
            .as_ref()
            .query_all(stmt)
            .await
            .map_err(|e| AppError::Other(format!("查询子标签计数失败: {e}")))?;

        let mut map = std::collections::HashMap::new();
        for row in rows {
            // QueryResult::try_get(pre, col)：pre = 表别名（无别名时空串），col = 列名
            if let Ok(parent) = row.try_get::<Option<String>>("", "parent_id") {
                if let Some(p) = parent {
                    if let Ok(cnt) = row.try_get::<i64>("", "cnt") {
                        map.insert(p, cnt);
                    }
                }
            }
        }
        Ok(map)
    }

    /// v2.15.0 T-3063：批量查询每个标签的**未完成任务数**（active 类）
    ///
    /// 一次 SQL：JOIN tasks + task_tags，按 status IN (active 类) 过滤后 GROUP BY
    /// 性能：避免 N+1。
    async fn compute_active_task_counts(&self) -> CmdResult<std::collections::HashMap<String, i64>> {
        use sea_orm::{ConnectionTrait, DbBackend, Statement};
        // status IN 子查询：active 类 = doing / short_term / long_term（与 task_statuses.kind=active 一致）
        let stmt = Statement::from_string(
            DbBackend::Sqlite,
            "SELECT tt.tag_id, COUNT(*) AS cnt \
             FROM task_tags tt \
             INNER JOIN tasks t ON t.id = tt.task_id \
             WHERE t.status IN ('doing','short_term','long_term') \
             GROUP BY tt.tag_id"
                .to_string(),
        );
        let rows = self
            .db
            .as_ref()
            .query_all(stmt)
            .await
            .map_err(|e| AppError::Other(format!("查询标签任务数失败: {e}")))?;

        let mut map = std::collections::HashMap::new();
        for row in rows {
            // QueryResult::try_get(pre, col)：pre = 表别名（无别名时空串），col = 列名
            if let Ok(tag_id) = row.try_get::<String>("", "tag_id") {
                if let Ok(cnt) = row.try_get::<i64>("", "cnt") {
                    if !tag_id.is_empty() {
                        map.insert(tag_id, cnt);
                    }
                }
            }
        }
        Ok(map)
    }

    /// 创建或返回已存在的标签
    ///
    /// 校验：
    /// - name 不可为空且不含禁用字符
    /// - parent_id 若 Some，必须指向一级标签（parent_id IS NULL）
    pub async fn create(&self, input: TagInput) -> CmdResult<Tag> {
        validate_name(&input.name)?;
        if let Some(ref pid) = input.parent_id {
            self.assert_is_root_tag(pid).await?;
        }

        let now = now_iso();
        let id = new_uuid();
        let sort_order = input.sort_order.unwrap_or(0);
        let pinned = input.pinned.unwrap_or(0);

        let active = ActiveModel {
            id: Set(id.clone()),
            name: Set(input.name.clone()),
            color: Set(input.color.clone()),
            scope: Set(input.scope.clone()),
            created_at: Set(now),
            icon: Set(input.icon.clone()),
            parent_id: Set(input.parent_id.clone()),
            sort_order: Set(sort_order),
            pinned: Set(pinned),
        };
        // INSERT OR IGNORE 等价：先 insert，被 UNIQUE 冲突时忽略错误，再回查
        let _ = active.insert(self.db.as_ref()).await;

        let m = Entity::find()
            .filter(Column::Name.eq(input.name))
            .filter(Column::Scope.eq(input.scope.clone()))
            .filter(Expr::cust(match input.parent_id.clone() {
                Some(pid) => format!("COALESCE(parent_id, '') = '{}'", pid.replace('\'', "''")),
                None => "COALESCE(parent_id, '') = ''".to_string(),
            }))
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::Other("标签创建/查询失败".into()))?;

        Ok(model_to_dto(m, 0, 0))
    }

    /// 部分更新
    pub async fn update(&self, id: &str, input: TagUpdate) -> CmdResult<Tag> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("标签不存在: {id}")))?;
        let mut active: ActiveModel = m.clone().into_active_model();

        if let Some(name) = input.name {
            validate_name(&name)?;
            active.name = Set(name);
        }
        if let Some(color) = input.color {
            active.color = Set(color);
        }
        if let Some(icon) = input.icon {
            // 双 Option：Some(None) = 清空
            active.icon = Set(icon);
        }
        if let Some(parent_id) = input.parent_id {
            // 校验：parent 必须是 root（一级），且不能将 root 改成 child of 自己
            if let Some(ref pid) = parent_id {
                if pid == id {
                    return Err(AppError::Invalid("标签不能将自己设为父级".into()));
                }
                self.assert_is_root_tag(pid).await?;
            }
            active.parent_id = Set(parent_id);
        }
        if let Some(so) = input.sort_order {
            active.sort_order = Set(so);
        }
        if let Some(p) = input.pinned {
            active.pinned = Set(if p { 1 } else { 0 });
        }

        let updated = active.update(self.db.as_ref()).await?;
        let counts = self.compute_child_counts().await?;
        let count = counts.get(&updated.id).copied().unwrap_or(0);
        Ok(model_to_dto(updated, count, 0))
    }

    /// 按 ID 删除
    ///
    /// - 一级标签：若有子标签 → 拒绝（避免误删）
    /// - 二级标签：直接删（task_tags 通过外键 CASCADE 自动清）
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        // 先查出来判断层级
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("标签不存在: {id}")))?;

        if m.parent_id.is_none() {
            // 一级：检查子标签
            let child_cnt = Entity::find()
                .filter(Column::ParentId.eq(id.to_string()))
                .count(self.db.as_ref())
                .await?;
            if child_cnt > 0 {
                return Err(AppError::Invalid(format!(
                    "该一级标签下仍有 {child_cnt} 个子标签，请先删除子标签"
                )));
            }
        }

        let res = Entity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("标签不存在: {id}")));
        }
        Ok(())
    }

    /// 批量重排（仅同父下生效）
    pub async fn reorder(&self, items: Vec<TagReorderItem>) -> CmdResult<()> {
        let txn = self.db.begin().await?;
        for it in items {
            let m = Entity::find_by_id(it.id.clone())
                .one(&txn)
                .await?
                .ok_or_else(|| AppError::NotFound(format!("标签不存在: {}", it.id)))?;
            let mut active: ActiveModel = m.into_active_model();
            active.sort_order = Set(it.sort_order);
            active.update(&txn).await?;
        }
        txn.commit().await?;
        Ok(())
    }

    /// 切换置顶
    pub async fn set_pinned(&self, id: &str, pinned: bool) -> CmdResult<Tag> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("标签不存在: {id}")))?;
        let mut active: ActiveModel = m.into_active_model();
        active.pinned = Set(if pinned { 1 } else { 0 });
        let updated = active.update(self.db.as_ref()).await?;
        let counts = self.compute_child_counts().await?;
        let count = counts.get(&updated.id).copied().unwrap_or(0);
        Ok(model_to_dto(updated, count, 0))
    }

    /// 校验：parent_id 必须指向一级标签（parent_id IS NULL）
    async fn assert_is_root_tag(&self, id: &str) -> CmdResult<()> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("父级标签不存在: {id}")))?;
        if m.parent_id.is_some() {
            return Err(AppError::Invalid("二级标签不能作为父级（仅支持二级）".into()));
        }
        Ok(())
    }
}

/// 校验标签名（v2.6.23 T-1075：用户原话）
pub fn validate_name(name: &str) -> CmdResult<()> {
    if name.is_empty() {
        return Err(AppError::Invalid("标签名不能为空".into()));
    }
    if name.len() > 32 {
        return Err(AppError::Invalid("标签名长度不能超过 32".into()));
    }
    if let Some(c) = name.chars().find(|c| TAG_NAME_FORBIDDEN_CHARS.contains(c)) {
        return Err(AppError::Invalid(format!(
            "标签名包含禁用字符 '{c}'"
        )));
    }
    Ok(())
}

fn model_to_dto(m: Model, child_count: i64, task_count: i64) -> Tag {
    Tag {
        id: m.id,
        name: m.name,
        color: m.color,
        scope: m.scope,
        created_at: m.created_at,
        icon: m.icon,
        parent_id: m.parent_id,
        sort_order: m.sort_order,
        pinned: m.pinned,
        child_count,
        // v2.15.0 T-3063：list 时由 service 填充
        task_count: Some(task_count),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{tag, task, task_tag};
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmt = schema.create_table_from_entity(tag::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        // v2.15.0 T-3063：list 会 JOIN task_tags + tasks 计算未完成任务数，测试库必须建表
        let stmt = schema.create_table_from_entity(task_tag::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        let stmt = schema.create_table_from_entity(task::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        Arc::new(db)
    }

    fn sample(name: &str) -> TagInput {
        TagInput {
            name: name.to_string(),
            color: "#5B5BD6".to_string(),
            scope: "task".to_string(),
            icon: None,
            parent_id: None,
            sort_order: None,
            pinned: None,
        }
    }

    #[tokio::test]
    async fn create_root_and_child() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let root = svc.create(sample("Work")).await.unwrap();
        let root_id = root.id.clone();
        let child_input = TagInput {
            name: "编程".to_string(),
            parent_id: Some(root_id.clone()),
            ..sample("编程")
        };
        let child = svc.create(child_input).await.unwrap();
        assert_eq!(child.parent_id, Some(root_id.clone()));
        let list = svc.list().await.unwrap();
        let root_dto = list.iter().find(|t| t.id == root_id).unwrap();
        assert_eq!(root_dto.child_count, 1);
    }

    #[tokio::test]
    async fn child_cannot_become_root_via_update() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let root = svc.create(sample("Work")).await.unwrap();
        let child_input = TagInput {
            name: "编程".to_string(),
            parent_id: Some(root.id.clone()),
            ..sample("编程")
        };
        let child = svc.create(child_input).await.unwrap();
        // 把 child 改成 root（parent_id = None）应允许
        let up = TagUpdate {
            parent_id: Some(None),
            ..Default::default()
        };
        let r = svc.update(&child.id, up).await;
        assert!(r.is_ok());
        // 把 child 改到不存在的标签应报错
        let up2 = TagUpdate {
            parent_id: Some(Some("nonexistent".to_string())),
            ..Default::default()
        };
        let r2 = svc.update(&child.id, up2).await;
        assert!(matches!(r2, Err(AppError::NotFound(_))));
        let _ = root; // suppress unused
    }

    #[tokio::test]
    async fn name_disallowed_chars_rejected() {
        for ch in ['\\', '/', '"', '#', ':', '*', '?', '>', '<', '|', ' '] {
            let bad = format!("bad{ch}name");
            assert!(validate_name(&bad).is_err(), "字符 {ch} 应被拒绝");
        }
        assert!(validate_name("GoodName_中文").is_ok());
    }

    #[tokio::test]
    async fn list_orders_pinned_first() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let a = svc.create(sample("Alpha")).await.unwrap();
        let b = svc.create(sample("Beta")).await.unwrap();
        // 置顶 a
        svc.set_pinned(&a.id, true).await.unwrap();
        let list = svc.list().await.unwrap();
        // 置顶的 a 应在 b 之前
        assert_eq!(list[0].name, "Alpha");
        assert_eq!(list[0].pinned, 1);
        assert_eq!(list[1].name, "Beta");
        let _ = b; // suppress unused
    }

    #[tokio::test]
    async fn update_changes_label_color_icon() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let t = svc.create(sample("Old")).await.unwrap();
        let up = TagUpdate {
            name: Some("New".to_string()),
            color: Some("#FF0000".to_string()),
            icon: Some(Some("🏷️".to_string())),
            ..Default::default()
        };
        let updated = svc.update(&t.id, up).await.unwrap();
        assert_eq!(updated.name, "New");
        assert_eq!(updated.color, "#FF0000");
        assert_eq!(updated.icon, Some("🏷️".to_string()));
    }

    #[tokio::test]
    async fn delete_root_with_child_errors() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let root = svc.create(sample("Root")).await.unwrap();
        let child = TagInput {
            name: "子".to_string(),
            parent_id: Some(root.id.clone()),
            ..sample("子")
        };
        svc.create(child).await.unwrap();
        let r = svc.delete(&root.id).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
        // 删子标签 OK
        let child_id = svc
            .list()
            .await
            .unwrap()
            .into_iter()
            .find(|t| t.name == "子")
            .unwrap()
            .id;
        svc.delete(&child_id).await.unwrap();
        // 删 root OK
        svc.delete(&root.id).await.unwrap();
    }

    #[tokio::test]
    async fn reorder_preserves_pinned() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let a = svc.create(sample("A")).await.unwrap();
        let b = svc.create(sample("B")).await.unwrap();
        svc.set_pinned(&a.id, true).await.unwrap();
        svc.reorder(vec![
            TagReorderItem { id: a.id.clone(), sort_order: 10 },
            TagReorderItem { id: b.id.clone(), sort_order: 5 },
        ])
        .await
        .unwrap();
        // 置顶的 a 仍然在 b 之前
        let list = svc.list().await.unwrap();
        assert_eq!(list[0].name, "A");
        assert_eq!(list[1].name, "B");
    }

    #[tokio::test]
    async fn set_pinned_round_trip() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let t = svc.create(sample("X")).await.unwrap();
        assert_eq!(t.pinned, 0);
        let t2 = svc.set_pinned(&t.id, true).await.unwrap();
        assert_eq!(t2.pinned, 1);
        let t3 = svc.set_pinned(&t.id, false).await.unwrap();
        assert_eq!(t3.pinned, 0);
    }

    /// v2.15.0 T-3063：list 时 task_count 字段
    /// - 没有任何 task_tags 记录时，task_count 应为 0
    /// - 当前测试只覆盖 "无关联" 场景；有关联的场景由 SQL 集成测试覆盖
    #[tokio::test]
    async fn list_task_count_default_zero() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        svc.create(sample("编程")).await.unwrap();
        svc.create(sample("Work")).await.unwrap();
        let list = svc.list().await.unwrap();
        assert_eq!(list.len(), 2);
        for t in &list {
            assert_eq!(
                t.task_count,
                Some(0),
                "无 task_tags 关联时，task_count 应为 0（标签: {}）",
                t.name
            );
        }
    }

    #[tokio::test]
    async fn create_idempotent_on_unique_conflict() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let t1 = svc.create(sample("Same")).await.unwrap();
        let t2 = svc.create(sample("Same")).await.unwrap();
        assert_eq!(t1.id, t2.id);
    }

    #[tokio::test]
    async fn delete_missing_returns_not_found() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let r = svc.delete("nope").await;
        assert!(matches!(r, Err(AppError::NotFound(_))));
    }
}
