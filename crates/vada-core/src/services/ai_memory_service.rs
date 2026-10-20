//! AI 记忆服务（v2.11.0 T-3003）
//!
//! 提供方法：
//! - `list`           按过滤条件列出记忆
//! - `list_enabled`   列出所有启用的记忆（自动注入用）
//! - `get`            按 ID 查询
//! - `create`         创建（kind + key 唯一）
//! - `update`         部分更新
//! - `delete`         按 ID 删除
//! - `set_enabled`    快捷启用/禁用
//! - `bump_used`      注入成功后 +1 use_count
//! - `build_context`  拼装为 system prompt 片段（按 importance 排序）
//! - `kind_stats`     各类别记忆数量（用于 UI 侧边栏）
//!
//! 自动注入流程：
//! 1. 调 `list_enabled()` 拉所有 enabled=1 的记忆
//! 2. 按 importance DESC 排序
//! 3. 取前 N 条（默认 20），超过字符上限则截断
//! 4. 拼成 system prompt 片段
//! 5. 对取出的记忆调 `bump_used()` 增加 use_count
//!
//! 与 `ai_soul_service` 的区别：
//! - 灵魂：3 份固定文件，写死的角色设定
//! - 记忆：N 条用户偏好 / 习惯 / 项目背景，结构化存储，可 CRUD

use std::sync::Arc;

use sea_orm::{
    sea_query::Expr, ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait,
    IntoActiveModel, QueryFilter, QueryOrder, Set,
};

use crate::db::entities::ai_memory::{ActiveModel, Column, Entity, Model};
use crate::db::models::ai_memory::{
    AiMemory, AiMemoryFilter, AiMemoryInput, AiMemoryKindStats, AiMemoryPromptItem,
    AiMemoryUpdate, MEMORY_KINDS, MEMORY_SOURCES,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 自动注入的最大条数（防止 system prompt 过长）
pub const MAX_INJECT_COUNT: usize = 20;

/// 自动注入的字符上限（约 4K 字符 / 1K token）
pub const MAX_INJECT_CHARS: usize = 4000;

#[derive(Clone)]
pub struct AiMemoryService {
    db: Arc<DatabaseConnection>,
}

impl AiMemoryService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列表（支持 kind / enabled / 关键字过滤）
    pub async fn list(&self, filter: AiMemoryFilter) -> CmdResult<Vec<AiMemory>> {
        let mut q = Entity::find();
        if let Some(k) = &filter.kind {
            q = q.filter(Column::Kind.eq(k.clone()));
        }
        if let Some(e) = filter.enabled {
            q = q.filter(Column::Enabled.eq(e));
        }
        if let Some(kw) = &filter.keyword {
            let kw = kw.trim();
            if !kw.is_empty() {
                // 简单 LIKE 匹配 key / content
                let pattern = format!("%{kw}%");
                q = q.filter(
                    Expr::cust(format!(
                        "(key LIKE '{}' OR content LIKE '{}')",
                        pattern.replace('\'', "''"),
                        pattern.replace('\'', "''")
                    )),
                );
            }
        }
        // 按 importance DESC, use_count DESC, created_at DESC
        q = q
            .order_by_desc(Column::Importance)
            .order_by_desc(Column::UseCount)
            .order_by_desc(Column::CreatedAt);
        let rows = q.all(self.db.as_ref()).await?;
        Ok(rows.into_iter().map(model_to_dto).collect())
    }

    /// 列出所有启用的记忆（自动注入用，不分页）
    pub async fn list_enabled(&self) -> CmdResult<Vec<AiMemory>> {
        let rows = Entity::find()
            .filter(Column::Enabled.eq(1))
            .order_by_desc(Column::Importance)
            .order_by_desc(Column::UseCount)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.into_iter().map(model_to_dto).collect())
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<AiMemory> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("AI 记忆不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 创建（kind + key 唯一）
    pub async fn create(&self, input: AiMemoryInput) -> CmdResult<AiMemory> {
        validate_kind(&input.kind)?;
        validate_source(&input.source)?;
        validate_importance(input.importance)?;
        validate_text(&input.key, "key")?;
        validate_text(&input.content, "content")?;

        let now = now_iso();
        let id = new_uuid();
        let tags_json = input
            .tags
            .as_ref()
            .and_then(|arr| serde_json::to_string(arr).ok());

        let active = ActiveModel {
            id: Set(id.clone()),
            kind: Set(input.kind.clone()),
            key: Set(input.key.clone()),
            content: Set(input.content.clone()),
            source: Set(input.source.clone()),
            importance: Set(input.importance),
            enabled: Set(input.enabled),
            tags: Set(tags_json),
            use_count: Set(0),
            last_used_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
        };
        // 唯一约束冲突时返回错误
        active.insert(self.db.as_ref()).await.map_err(|e| {
            AppError::Invalid(format!(
                "记忆创建失败（可能 {kind}+{key} 已存在）: {e}",
                kind = input.kind,
                key = input.key
            ))
        })?;
        self.get(&id).await
    }

    /// 部分更新
    pub async fn update(&self, id: &str, input: AiMemoryUpdate) -> CmdResult<AiMemory> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("AI 记忆不存在: {id}")))?;
        let mut active: ActiveModel = m.into_active_model();

        if let Some(c) = input.content {
            validate_text(&c, "content")?;
            active.content = Set(c);
        }
        if let Some(s) = input.source {
            validate_source(&s)?;
            active.source = Set(s);
        }
        if let Some(imp) = input.importance {
            validate_importance(imp)?;
            active.importance = Set(imp);
        }
        if let Some(e) = input.enabled {
            if e != 0 && e != 1 {
                return Err(AppError::Invalid("enabled 必须是 0 或 1".into()));
            }
            active.enabled = Set(e);
        }
        if let Some(t) = input.tags {
            // 双 Option：Some(None)=清空，Some(Some(arr))=设置
            let json = t.and_then(|arr| serde_json::to_string(&arr).ok());
            active.tags = Set(json);
        }
        active.updated_at = Set(now_iso());
        let updated = active.update(self.db.as_ref()).await?;
        Ok(model_to_dto(updated))
    }

    /// 按 ID 删除
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let res = Entity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("AI 记忆不存在: {id}")));
        }
        Ok(())
    }

    /// 快捷启用/禁用
    pub async fn set_enabled(&self, id: &str, enabled: bool) -> CmdResult<AiMemory> {
        let m = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("AI 记忆不存在: {id}")))?;
        let mut active: ActiveModel = m.into_active_model();
        active.enabled = Set(if enabled { 1 } else { 0 });
        active.updated_at = Set(now_iso());
        let updated = active.update(self.db.as_ref()).await?;
        Ok(model_to_dto(updated))
    }

    /// 注入成功后调用：use_count +1，更新 last_used_at
    pub async fn bump_used(&self, ids: &[String]) -> CmdResult<()> {
        if ids.is_empty() {
            return Ok(());
        }
        let now = now_iso();
        // 单条更新循环（数据量小，N 通常 ≤ 20）
        for id in ids {
            let m = Entity::find_by_id(id.clone())
                .one(self.db.as_ref())
                .await?;
            if let Some(m) = m {
                let mut active: ActiveModel = m.into_active_model();
                active.use_count = Set(active.use_count.unwrap() + 1);
                active.last_used_at = Set(Some(now.clone()));
                active.update(self.db.as_ref()).await?;
            }
        }
        Ok(())
    }

    /// 拼装 system prompt 片段（按 importance 排序，取前 N 条 + 字符截断）
    ///
    /// 返回的字符串可直接拼到 system prompt 末尾。
    /// 同时返回本次注入的 id 列表，调用方后续可调 `bump_used` 累计使用次数。
    pub async fn build_context(&self) -> (String, Vec<String>) {
        let items = match self.list_enabled().await {
            Ok(v) => v,
            Err(e) => {
                tracing::warn!("AI 记忆: 拉取启用记忆失败: {e}");
                return (String::new(), Vec::new());
            }
        };
        if items.is_empty() {
            return (String::new(), Vec::new());
        }

        let mut ids: Vec<String> = Vec::new();
        let mut lines: Vec<String> = Vec::new();
        let mut total_chars = 0usize;
        for (idx, m) in items.iter().take(MAX_INJECT_COUNT).enumerate() {
            let line = format!("- [{}] {}（{}）", m.kind, m.content, m.key);
            if total_chars + line.len() > MAX_INJECT_CHARS {
                break;
            }
            ids.push(m.id.clone());
            lines.push(format!("{}. {}", idx + 1, line));
            total_chars += line.len();
        }
        let body = format!(
            "# === 长期记忆（{} 条 / 共 {} 条启用）===\n{}",
            lines.len(),
            items.len(),
            lines.join("\n")
        );
        (body, ids)
    }

    /// 按 kind 聚合（用于 UI 侧边栏展示）
    pub async fn kind_stats(&self) -> CmdResult<Vec<AiMemoryKindStats>> {
        use sea_orm::{ConnectionTrait, DbBackend, Statement};
        let stmt = Statement::from_string(
            DbBackend::Sqlite,
            "SELECT kind, COUNT(*) AS total, \
             SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabled_cnt \
             FROM ai_memories GROUP BY kind ORDER BY kind"
                .to_string(),
        );
        let rows = self
            .db
            .as_ref()
            .query_all(stmt)
            .await
            .map_err(|e| AppError::Other(format!("AI 记忆聚合查询失败: {e}")))?;
        let mut out = Vec::new();
        for row in rows {
            let kind: String = row.try_get("", "kind").unwrap_or_default();
            let count: i64 = row.try_get("", "total").unwrap_or(0);
            let enabled_count: i64 = row.try_get("", "enabled_cnt").unwrap_or(0);
            if !kind.is_empty() {
                out.push(AiMemoryKindStats {
                    kind,
                    count,
                    enabled_count,
                });
            }
        }
        Ok(out)
    }

    /// 列出注入项（供调试 / AI 工具调用查看实际注入内容）
    pub async fn list_prompt_items(&self) -> CmdResult<Vec<AiMemoryPromptItem>> {
        let memories = self.list_enabled().await?;
        Ok(memories
            .into_iter()
            .take(MAX_INJECT_COUNT)
            .map(|m| AiMemoryPromptItem {
                id: m.id,
                kind: m.kind,
                key: m.key,
                content: m.content,
                importance: m.importance,
                tags: m.tags,
            })
            .collect())
    }
}

// ============================================================
// 校验
// ============================================================

fn validate_kind(kind: &str) -> CmdResult<()> {
    if !MEMORY_KINDS.contains(&kind) {
        return Err(AppError::Invalid(format!(
            "未知记忆类别: {kind}，可选: {MEMORY_KINDS:?}"
        )));
    }
    Ok(())
}

fn validate_source(source: &str) -> CmdResult<()> {
    if !MEMORY_SOURCES.contains(&source) {
        return Err(AppError::Invalid(format!(
            "未知记忆来源: {source}，可选: {MEMORY_SOURCES:?}"
        )));
    }
    Ok(())
}

fn validate_importance(imp: f32) -> CmdResult<()> {
    if !(0.0..=1.0).contains(&imp) {
        return Err(AppError::Invalid(format!(
            "importance 必须在 0.0~1.0 之间，实际: {imp}"
        )));
    }
    Ok(())
}

fn validate_text(s: &str, field: &str) -> CmdResult<()> {
    if s.trim().is_empty() {
        return Err(AppError::Invalid(format!("{field} 不能为空")));
    }
    if s.len() > 4096 {
        return Err(AppError::Invalid(format!("{field} 长度不能超过 4096")));
    }
    Ok(())
}

// ============================================================
// DTO 转换
// ============================================================

fn model_to_dto(m: Model) -> AiMemory {
    let tags: Option<Vec<String>> = m
        .tags
        .as_deref()
        .and_then(|s| serde_json::from_str(s).ok());
    AiMemory {
        id: m.id,
        kind: m.kind,
        key: m.key,
        content: m.content,
        source: m.source,
        importance: m.importance,
        enabled: m.enabled,
        tags,
        use_count: m.use_count,
        last_used_at: m.last_used_at,
        created_at: m.created_at,
        updated_at: m.updated_at,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmt = schema.create_table_from_entity(Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        // 手动建 unique index（Schema::create_table_from_entity 不生成 unique index）
        let raw_sql = "CREATE UNIQUE INDEX idx_ai_memories_kind_key ON ai_memories(kind, key)";
        let stmt = sea_orm::Statement::from_string(backend, raw_sql.to_string());
        db.execute(stmt).await.unwrap();
        Arc::new(db)
    }

    fn sample_input(key: &str, content: &str) -> AiMemoryInput {
        AiMemoryInput {
            kind: "preference".to_string(),
            key: key.to_string(),
            content: content.to_string(),
            source: "user".to_string(),
            importance: 0.5,
            enabled: 1,
            tags: None,
        }
    }

    #[tokio::test]
    async fn create_and_get() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let m = svc.create(sample_input("pref.coffee", "用户喜欢美式咖啡")).await.unwrap();
        assert_eq!(m.kind, "preference");
        assert_eq!(m.key, "pref.coffee");
        let got = svc.get(&m.id).await.unwrap();
        assert_eq!(got.id, m.id);
    }

    #[tokio::test]
    async fn duplicate_kind_key_rejected() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        svc.create(sample_input("pref.x", "第一次")).await.unwrap();
        let r = svc.create(sample_input("pref.x", "第二次")).await;
        assert!(r.is_err(), "重复 key 应被拒绝");
    }

    #[tokio::test]
    async fn invalid_kind_rejected() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let mut inp = sample_input("k", "c");
        inp.kind = "invalid_kind".to_string();
        let r = svc.create(inp).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn invalid_importance_rejected() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let mut inp = sample_input("k", "c");
        inp.importance = 1.5;
        let r = svc.create(inp).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn list_filters_enabled() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let a = svc.create(sample_input("a", "AAA")).await.unwrap();
        let b = svc.create(sample_input("b", "BBB")).await.unwrap();
        svc.set_enabled(&a.id, false).await.unwrap();

        let enabled = svc.list_enabled().await.unwrap();
        assert_eq!(enabled.len(), 1);
        assert_eq!(enabled[0].id, b.id);

        let all = svc.list(AiMemoryFilter::default()).await.unwrap();
        assert_eq!(all.len(), 2);
    }

    #[tokio::test]
    async fn list_sorts_by_importance_desc() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let mut i1 = sample_input("a", "A");
        i1.importance = 0.3;
        let mut i2 = sample_input("b", "B");
        i2.importance = 0.9;
        let mut i3 = sample_input("c", "C");
        i3.importance = 0.6;
        svc.create(i1).await.unwrap();
        svc.create(i2).await.unwrap();
        svc.create(i3).await.unwrap();
        let list = svc.list(AiMemoryFilter::default()).await.unwrap();
        assert_eq!(list[0].key, "b");
        assert_eq!(list[1].key, "c");
        assert_eq!(list[2].key, "a");
    }

    #[tokio::test]
    async fn list_filters_by_keyword() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        svc.create(sample_input("pref.coffee", "用户爱美式")).await.unwrap();
        svc.create(sample_input("pref.tea", "用户爱红茶")).await.unwrap();
        let list = svc
            .list(AiMemoryFilter {
                keyword: Some("coffee".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].key, "pref.coffee");
    }

    #[tokio::test]
    async fn update_changes_fields() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let m = svc.create(sample_input("k", "old")).await.unwrap();
        let up = AiMemoryUpdate {
            content: Some("new content".to_string()),
            importance: Some(0.9),
            enabled: Some(0),
            ..Default::default()
        };
        let updated = svc.update(&m.id, up).await.unwrap();
        assert_eq!(updated.content, "new content");
        assert!((updated.importance - 0.9).abs() < 1e-6);
        assert_eq!(updated.enabled, 0);
    }

    #[tokio::test]
    async fn set_enabled_round_trip() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let m = svc.create(sample_input("k", "c")).await.unwrap();
        assert_eq!(m.enabled, 1);
        let t = svc.set_enabled(&m.id, false).await.unwrap();
        assert_eq!(t.enabled, 0);
        let t2 = svc.set_enabled(&m.id, true).await.unwrap();
        assert_eq!(t2.enabled, 1);
    }

    #[tokio::test]
    async fn delete_works() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let m = svc.create(sample_input("k", "c")).await.unwrap();
        svc.delete(&m.id).await.unwrap();
        let r = svc.get(&m.id).await;
        assert!(matches!(r, Err(AppError::NotFound(_))));
    }

    #[tokio::test]
    async fn bump_used_increments_count() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let m = svc.create(sample_input("k", "c")).await.unwrap();
        svc.bump_used(&[m.id.clone()]).await.unwrap();
        svc.bump_used(&[m.id.clone()]).await.unwrap();
        let got = svc.get(&m.id).await.unwrap();
        assert_eq!(got.use_count, 2);
        assert!(got.last_used_at.is_some());
    }

    #[tokio::test]
    async fn build_context_includes_enabled_only() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let a = svc.create(sample_input("a", "AAA")).await.unwrap();
        let b = svc.create(sample_input("b", "BBB")).await.unwrap();
        svc.set_enabled(&a.id, false).await.unwrap();
        let (ctx, ids) = svc.build_context().await;
        assert!(ctx.contains("BBB"));
        assert!(!ctx.contains("AAA"));
        assert_eq!(ids, vec![b.id]);
    }

    #[tokio::test]
    async fn build_context_empty_when_no_memories() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let (ctx, ids) = svc.build_context().await;
        assert!(ctx.is_empty());
        assert!(ids.is_empty());
    }

    #[tokio::test]
    async fn kind_stats_aggregates() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        let mut p1 = sample_input("p1", "c1");
        p1.kind = "preference".to_string();
        let mut p2 = sample_input("p2", "c2");
        p2.kind = "preference".to_string();
        let mut h1 = sample_input("h1", "c3");
        h1.kind = "habit".to_string();
        svc.create(p1).await.unwrap();
        svc.create(p2).await.unwrap();
        svc.create(h1).await.unwrap();
        let stats = svc.kind_stats().await.unwrap();
        let pref = stats.iter().find(|s| s.kind == "preference").unwrap();
        assert_eq!(pref.count, 2);
        assert_eq!(pref.enabled_count, 2);
        let hab = stats.iter().find(|s| s.kind == "habit").unwrap();
        assert_eq!(hab.count, 1);
    }

    #[tokio::test]
    async fn list_prompt_items_caps_at_max() {
        let db = build_test_db().await;
        let svc = AiMemoryService::new(db);
        for i in 0..30 {
            svc.create(sample_input(
                &format!("k{i}"),
                &format!("memory {i}"),
            ))
            .await
            .unwrap();
        }
        let items = svc.list_prompt_items().await.unwrap();
        assert_eq!(items.len(), MAX_INJECT_COUNT);
    }
}

