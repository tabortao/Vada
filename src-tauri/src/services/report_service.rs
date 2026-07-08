//! 报告服务（SeaORM 异步版本）
//!
//! M3-C 报告生成功能：
//! - `create` / `get` / `list` / `update` / `delete`：报告 CRUD
//! - `render`：把模板 + 占位符值渲染成最终 Markdown，并入库（按 period 幂等 upsert）
//! - `mark_polished`：标记 AI 已润色
//! - `stats`：按类型聚合
//!
//! 报告不强制关联 project（None = 全局报告）。
//! 同一 (project_id, report_type, period_start, period_end) 视为唯一
//! （DB 无 UNIQUE 约束，service 层保证幂等）。

use std::collections::HashMap;
use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::ai::placeholders;
use crate::db::entities::report::{
    ActiveModel as ReportActive, Column as ReportCol, Entity as ReportEntity, Model as ReportModel,
};
use crate::db::models::report::{
    Report, ReportFilter, ReportInput, ReportRenderInput, ReportStats, ReportStatus, ReportType,
    ReportUpdateInput,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 报告服务
#[derive(Clone)]
pub struct ReportService {
    db: Arc<DatabaseConnection>,
}

impl ReportService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 创建报告（不做幂等）
    pub async fn create(&self, input: ReportInput) -> CmdResult<Report> {
        Self::validate_input(&input)?;
        self.create_inner(input, 0).await
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 列表（按 report_type / project_id / since / until / status / limit 过滤）
    pub async fn list(&self, filter: ReportFilter) -> CmdResult<Vec<Report>> {
        let mut q = ReportEntity::find();
        if let Some(t) = &filter.report_type {
            q = q.filter(ReportCol::ReportType.eq(t.clone()));
        }
        if let Some(pid) = &filter.project_id {
            q = q.filter(ReportCol::ProjectId.eq(pid.clone()));
        }
        if let Some(s) = &filter.since {
            q = q.filter(ReportCol::PeriodStart.gte(s.clone()));
        }
        if let Some(u) = &filter.until {
            q = q.filter(ReportCol::PeriodEnd.lte(u.clone()));
        }
        if let Some(st) = &filter.status {
            q = q.filter(ReportCol::Status.eq(st.clone()));
        }
        // 按 generated_at DESC 排序
        q = q.order_by_desc(ReportCol::GeneratedAt);
        let rows = q.all(self.db.as_ref()).await?;
        let mut out: Vec<Report> = rows.into_iter().map(model_to_dto).collect();
        if let Some(l) = filter.limit {
            let lim = l.max(0) as usize;
            out.truncate(lim);
        }
        Ok(out)
    }

    /// 更新（按 ID）
    pub async fn update(&self, id: &str, input: ReportUpdateInput) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let active = ReportActive {
            id: Set(m.id.clone()),
            project_id: Set(m.project_id),
            report_type: Set(m.report_type),
            period_start: Set(m.period_start),
            period_end: Set(m.period_end),
            file_path: Set(input.file_path.or(m.file_path)),
            content_md: Set(input.content_md.or(m.content_md)),
            ai_polished: Set(m.ai_polished),
            generated_at: Set(m.generated_at),
            status: Set(input.status.or(m.status)),
        };
        active.update(self.db.as_ref()).await?;
        self.get(&m.id).await
    }

    /// 删除
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let active: ReportActive = m.into();
        active.delete(self.db.as_ref()).await?;
        Ok(())
    }

    /// 渲染模板 + 入库（按 period 幂等 upsert）
    ///
    /// - 若已存在同 (project_id, report_type, period_start, period_end) 记录，更新其 content_md
    /// - 否则新建
    pub async fn render(&self, input: ReportRenderInput) -> CmdResult<Report> {
        if input.template.trim().is_empty() {
            return Err(AppError::Invalid("报告模板不能为空".into()));
        }
        if input.period_start.trim().is_empty() || input.period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if input.period_start > input.period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        let _ = ReportType::from_str(&input.report_type);

        // 占位符渲染
        let values_map: serde_json::Map<String, serde_json::Value> = input
            .values
            .iter()
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect();
        let rendered = placeholders::render(&input.template, &values_map);

        // 查找是否已存在同 (project, type, period)
        let mut q = ReportEntity::find()
            .filter(ReportCol::ReportType.eq(input.report_type.clone()))
            .filter(ReportCol::PeriodStart.eq(input.period_start.clone()))
            .filter(ReportCol::PeriodEnd.eq(input.period_end.clone()));
        if let Some(pid) = &input.project_id {
            q = q.filter(ReportCol::ProjectId.eq(pid.clone()));
        } else {
            q = q.filter(ReportCol::ProjectId.is_null());
        }
        let existing = q.one(self.db.as_ref()).await?;

        if let Some(m) = existing {
            let active = ReportActive {
                id: Set(m.id.clone()),
                project_id: Set(m.project_id),
                report_type: Set(m.report_type),
                period_start: Set(m.period_start),
                period_end: Set(m.period_end),
                file_path: Set(m.file_path),
                content_md: Set(Some(rendered)),
                ai_polished: Set(m.ai_polished),
                generated_at: Set(m.generated_at),
                status: Set(input.status.or(m.status)),
            };
            active.update(self.db.as_ref()).await?;
            self.get(&m.id).await
        } else {
            let create_input = ReportInput {
                project_id: input.project_id,
                report_type: input.report_type,
                period_start: input.period_start,
                period_end: input.period_end,
                file_path: None,
                content_md: Some(rendered),
                status: input.status,
            };
            self.create(create_input).await
        }
    }

    /// 标记 AI 润色完成（设置 ai_polished=1）
    pub async fn mark_polished(&self, id: &str) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let active = ReportActive {
            id: Set(m.id.clone()),
            project_id: Set(m.project_id),
            report_type: Set(m.report_type),
            period_start: Set(m.period_start),
            period_end: Set(m.period_end),
            file_path: Set(m.file_path),
            content_md: Set(m.content_md),
            ai_polished: Set(1),
            generated_at: Set(m.generated_at),
            status: Set(m.status),
        };
        active.update(self.db.as_ref()).await?;
        self.get(&m.id).await
    }

    /// 统计：总数 + 按类型聚合
    pub async fn stats(&self) -> CmdResult<ReportStats> {
        let rows = ReportEntity::find().all(self.db.as_ref()).await?;
        let total = rows.len() as i32;
        let mut by_type: HashMap<String, i32> = HashMap::new();
        for m in rows {
            *by_type.entry(m.report_type).or_insert(0) += 1;
        }
        Ok(ReportStats { total, by_type })
    }

    // --- 私有辅助 ---

    fn validate_input(input: &ReportInput) -> CmdResult<()> {
        if input.report_type.trim().is_empty() {
            return Err(AppError::Invalid("报告类型不能为空".into()));
        }
        if input.period_start.trim().is_empty() || input.period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if input.period_start > input.period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        let _ = ReportType::from_str(&input.report_type);
        if let Some(s) = &input.status {
            let _ = ReportStatus::from_str(s);
        }
        Ok(())
    }

    async fn create_inner(&self, input: ReportInput, ai_polished: i32) -> CmdResult<Report> {
        let id = new_uuid();
        let now = now_iso();
        let status = input.status.unwrap_or_else(|| ReportStatus::Draft.as_str().to_string());
        let active = ReportActive {
            id: Set(id.clone()),
            project_id: Set(input.project_id),
            report_type: Set(input.report_type),
            period_start: Set(input.period_start),
            period_end: Set(input.period_end),
            file_path: Set(input.file_path),
            content_md: Set(input.content_md),
            ai_polished: Set(ai_polished),
            generated_at: Set(now),
            status: Set(Some(status)),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }
}

fn model_to_dto(m: ReportModel) -> Report {
    Report {
        id: m.id,
        project_id: m.project_id,
        report_type: m.report_type,
        period_start: m.period_start,
        period_end: m.period_end,
        file_path: m.file_path,
        content_md: m.content_md,
        ai_polished: m.ai_polished,
        generated_at: m.generated_at,
        status: m.status,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    use crate::db::entities::{project, report};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(report::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    fn sample_input(report_type: &str) -> ReportInput {
        ReportInput {
            project_id: None,
            report_type: report_type.to_string(),
            period_start: "2026-07-01".to_string(),
            period_end: "2026-07-07".to_string(),
            file_path: None,
            content_md: Some("# 周报\n\n- 完成 5 个任务".to_string()),
            status: Some("draft".to_string()),
        }
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        assert_eq!(r.report_type, "weekly");
        assert_eq!(r.period_start, "2026-07-01");
        let fetched = svc.get(&r.id).await.unwrap();
        assert_eq!(fetched.id, r.id);
    }

    #[tokio::test]
    async fn create_rejects_empty_report_type() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let mut input = sample_input("");
        input.report_type = "   ".to_string();
        let err = svc.create(input).await.unwrap_err();
        assert!(err.to_string().contains("报告类型"));
    }

    #[tokio::test]
    async fn create_rejects_invalid_period_range() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let mut input = sample_input("weekly");
        input.period_start = "2026-07-10".to_string();
        let err = svc.create(input).await.unwrap_err();
        assert!(err.to_string().contains("周期"));
    }

    #[tokio::test]
    async fn list_filters_by_type() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        svc.create(sample_input("weekly")).await.unwrap();
        svc.create(sample_input("monthly")).await.unwrap();
        let only_weekly = svc
            .list(ReportFilter {
                report_type: Some("weekly".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(only_weekly.len(), 1);
        assert_eq!(only_weekly[0].report_type, "weekly");
    }

    #[tokio::test]
    async fn update_changes_content() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        let updated = svc
            .update(
                &r.id,
                ReportUpdateInput {
                    content_md: Some("# 更新后".to_string()),
                    status: Some("final".to_string()),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.content_md.as_deref(), Some("# 更新后"));
        assert_eq!(updated.status.as_deref(), Some("final"));
    }

    #[tokio::test]
    async fn delete_removes_report() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        svc.delete(&r.id).await.unwrap();
        assert!(svc.get(&r.id).await.is_err());
    }

    #[tokio::test]
    async fn render_creates_new_report() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let mut values = HashMap::new();
        values.insert("项目名称".to_string(), serde_json::json!("Vada 测试"));
        values.insert("完成率".to_string(), serde_json::json!(80));
        let input = ReportRenderInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-01".to_string(),
            period_end: "2026-07-07".to_string(),
            template: "# {{项目名称}} 周报\n完成率 {{完成率}}%".to_string(),
            values,
            status: Some("draft".to_string()),
        };
        let r = svc.render(input).await.unwrap();
        let content = r.content_md.unwrap();
        assert!(content.contains("Vada 测试"));
        assert!(content.contains("80"));
    }

    #[tokio::test]
    async fn render_is_idempotent_on_same_period() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let mut values = HashMap::new();
        values.insert("项目名称".to_string(), serde_json::json!("Vada"));
        let make = |content: &str| ReportRenderInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-01".to_string(),
            period_end: "2026-07-07".to_string(),
            template: content.to_string(),
            values: values.clone(),
            status: None,
        };
        let r1 = svc.render(make("# 第一次")).await.unwrap();
        let r2 = svc.render(make("# 第二次")).await.unwrap();
        assert_eq!(r1.id, r2.id, "应当复用同一条记录");
        let content = r2.content_md.unwrap();
        assert!(content.contains("第二次"));
    }

    #[tokio::test]
    async fn mark_polished_sets_flag() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        assert_eq!(r.ai_polished, 0);
        let polished = svc.mark_polished(&r.id).await.unwrap();
        assert_eq!(polished.ai_polished, 1);
    }

    #[tokio::test]
    async fn stats_aggregates_by_type() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        svc.create(sample_input("weekly")).await.unwrap();
        svc.create(sample_input("weekly")).await.unwrap();
        svc.create(sample_input("monthly")).await.unwrap();
        let stats = svc.stats().await.unwrap();
        assert_eq!(stats.total, 3);
        assert_eq!(stats.by_type.get("weekly"), Some(&2));
        assert_eq!(stats.by_type.get("monthly"), Some(&1));
    }

    #[tokio::test]
    async fn list_since_until_filters() {
        let db = build_test_db().await;
        let svc = ReportService::new(db);
        let mut a = sample_input("weekly");
        a.period_start = "2026-07-01".to_string();
        a.period_end = "2026-07-07".to_string();
        svc.create(a).await.unwrap();
        let mut b = sample_input("weekly");
        b.period_start = "2026-07-15".to_string();
        b.period_end = "2026-07-21".to_string();
        svc.create(b).await.unwrap();
        let filtered = svc
            .list(ReportFilter {
                since: Some("2026-07-10".to_string()),
                until: Some("2026-07-31".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].period_start, "2026-07-15");
    }
}
