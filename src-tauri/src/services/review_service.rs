//! 复盘服务（SeaORM 异步版本）
//!
//! M3-B 复盘中心功能：
//! - `create` / `update` / `delete` / `get` / `list`：复盘 CRUD
//! - `aggregate`：从 tasks / focus_sessions / energy_records 自动统计周期内数据
//! - `upsert_by_period`：按 (review_type, period_key) 幂等写入（避免重复创建同一周期）
//!
//! 复盘以「周期键」（period_key）唯一标识，日 / 周 / 月 / 年复盘
//! 分别用不同 period_key 格式。

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::db::entities::energy_record::Entity as EnergyEntity;
use crate::db::entities::focus_session::Entity as FocusEntity;
use crate::db::entities::review::{
    ActiveModel as ReviewActive, Column as ReviewCol, Entity as ReviewEntity, Model as ReviewModel,
};
use crate::db::entities::task::{Column as TaskCol, Entity as TaskEntity};
use crate::db::models::review::{Review, ReviewFilter, ReviewInput, ReviewStats, ReviewType};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 复盘服务
#[derive(Clone)]
pub struct ReviewService {
    db: Arc<DatabaseConnection>,
}

impl ReviewService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 创建或更新复盘（按 period_key 幂等）
    ///
    /// - 如果已存在同 `(review_type, period_key)` 记录，更新之
    /// - 否则新建
    pub async fn upsert_by_period(&self, input: ReviewInput) -> CmdResult<Review> {
        Self::validate_input(&input)?;

        let existing = ReviewEntity::find()
            .filter(ReviewCol::ReviewType.eq(input.review_type.clone()))
            .filter(ReviewCol::PeriodKey.eq(input.period_key.clone()))
            .one(self.db.as_ref())
            .await?;

        if let Some(m) = existing {
            self.update_inner(&m, input).await
        } else {
            self.create_inner(input).await
        }
    }

    /// 显式创建（不做幂等）
    pub async fn create(&self, input: ReviewInput) -> CmdResult<Review> {
        Self::validate_input(&input)?;
        self.create_inner(input).await
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<Review> {
        let m = ReviewEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("复盘不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 按 (review_type, period_key) 查询
    pub async fn get_by_period(
        &self,
        review_type: &str,
        period_key: &str,
    ) -> CmdResult<Option<Review>> {
        let m = ReviewEntity::find()
            .filter(ReviewCol::ReviewType.eq(review_type.to_string()))
            .filter(ReviewCol::PeriodKey.eq(period_key.to_string()))
            .one(self.db.as_ref())
            .await?;
        Ok(m.map(model_to_dto))
    }

    /// 列表（按 review_type / since / until / limit 过滤）
    pub async fn list(&self, filter: ReviewFilter) -> CmdResult<Vec<Review>> {
        let mut q = ReviewEntity::find();
        if let Some(t) = &filter.review_type {
            q = q.filter(ReviewCol::ReviewType.eq(t.clone()));
        }
        if let Some(s) = &filter.since {
            q = q.filter(ReviewCol::PeriodKey.gte(s.clone()));
        }
        if let Some(u) = &filter.until {
            q = q.filter(ReviewCol::PeriodKey.lte(u.clone()));
        }
        // SeaORM 默认按主键排序；手动按 period_key DESC 排序
        q = q.order_by_desc(ReviewCol::PeriodKey);
        if let Some(l) = filter.limit {
            let limit = l.max(0) as u64;
            // 不使用 paginator，limit 直接用
            let rows = q.all(self.db.as_ref()).await?;
            Ok(rows.into_iter().take(limit as usize).map(model_to_dto).collect())
        } else {
            let rows = q.all(self.db.as_ref()).await?;
            Ok(rows.into_iter().map(model_to_dto).collect())
        }
    }

    /// 更新（按 ID）
    pub async fn update(&self, id: &str, input: ReviewInput) -> CmdResult<Review> {
        Self::validate_input(&input)?;
        let m = ReviewEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("复盘不存在: {id}")))?;
        self.update_inner(&m, input).await
    }

    /// 删除
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = ReviewEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("复盘不存在: {id}")))?;
        let active: ReviewActive = m.into();
        active.delete(self.db.as_ref()).await?;
        Ok(())
    }

    /// 自动统计：返回周期内的「完成任务数 / 专注总时长 / 平均能量」
    ///
    /// - `period_start` / `period_end` 为 `YYYY-MM-DD` 短日期
    /// - 任务：按 `completed_at` 落在区间内聚合
    /// - 专注：按 `started_at` 前 10 字符（日期）落在区间内聚合 SUM(duration_min)
    /// - 能量：按 `recorded_at` 前 10 字符（日期）落在区间内聚合 AVG(energy)
    pub async fn aggregate(
        &self,
        period_start: &str,
        period_end: &str,
    ) -> CmdResult<ReviewStats> {
        // 完成任务数：completed_at IS NOT NULL AND date(completed_at) BETWEEN s AND e
        let completed = TaskEntity::find()
            .filter(TaskCol::Status.eq("done"))
            .filter(TaskCol::CompletedAt.is_not_null())
            .all(self.db.as_ref())
            .await?
            .into_iter()
            .filter(|m| {
                m.completed_at
                    .as_deref()
                    .and_then(|s| s.get(..10))
                    .map(|d| d >= period_start && d <= period_end)
                    .unwrap_or(false)
            })
            .count() as i32;

        // 专注总时长：started_at 前 10 字符
        let sessions = FocusEntity::find()
            .all(self.db.as_ref())
            .await?
            .into_iter()
            .filter(|m| {
                m.started_at
                    .get(..10)
                    .map(|d| d >= period_start && d <= period_end)
                    .unwrap_or(false)
            })
            .collect::<Vec<_>>();
        let total_minutes: i32 = sessions.iter().map(|s| s.duration_min).sum();

        // 能量均值：recorded_at 前 10 字符
        let records: Vec<f64> = EnergyEntity::find()
            .all(self.db.as_ref())
            .await?
            .into_iter()
            .filter(|m| {
                m.recorded_at
                    .get(..10)
                    .map(|d| d >= period_start && d <= period_end)
                    .unwrap_or(false)
            })
            .map(|m| m.energy as f64)
            .collect();
        let energy_avg = if records.is_empty() {
            0.0
        } else {
            let sum: f64 = records.iter().sum();
            (sum / records.len() as f64 * 10.0).round() / 10.0
        };

        Ok(ReviewStats {
            completed_tasks: completed,
            total_minutes,
            energy_avg,
        })
    }

    // --- 私有辅助 ---

    fn validate_input(input: &ReviewInput) -> CmdResult<()> {
        if input.period_key.trim().is_empty() {
            return Err(AppError::Invalid("周期键不能为空".into()));
        }
        if input.period_start.trim().is_empty() || input.period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if input.period_start > input.period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        // 复盘类型合法
        let _ = ReviewType::from_str(&input.review_type);
        Ok(())
    }

    async fn create_inner(&self, input: ReviewInput) -> CmdResult<Review> {
        let id = new_uuid();
        let now = now_iso();
        let active = ReviewActive {
            id: Set(id.clone()),
            review_type: Set(input.review_type),
            period_key: Set(input.period_key),
            completed_tasks: Set(input.completed_tasks),
            total_minutes: Set(input.total_minutes),
            energy_avg: Set(input.energy_avg),
            mood: Set(input.mood),
            notes: Set(input.notes),
            ai_summary: Set(input.ai_summary),
            created_at: Set(now.clone()),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    async fn update_inner(
        &self,
        m: &ReviewModel,
        input: ReviewInput,
    ) -> CmdResult<Review> {
        let now = now_iso();
        let active = ReviewActive {
            id: Set(m.id.clone()),
            review_type: Set(input.review_type),
            period_key: Set(input.period_key),
            completed_tasks: Set(input.completed_tasks),
            total_minutes: Set(input.total_minutes),
            energy_avg: Set(input.energy_avg),
            mood: Set(input.mood),
            notes: Set(input.notes),
            ai_summary: Set(input.ai_summary),
            created_at: Set(m.created_at.clone()),
        };
        let _ = now; // 暂不写 updated_at（schema 无此列）
        active.update(self.db.as_ref()).await?;
        self.get(&m.id).await
    }
}

fn model_to_dto(m: ReviewModel) -> Review {
    Review {
        id: m.id,
        review_type: m.review_type,
        period_key: m.period_key.clone(),
        period_start: m.period_key.clone(),
        period_end: m.period_key,
        completed_tasks: m.completed_tasks,
        total_minutes: m.total_minutes,
        energy_avg: m.energy_avg,
        mood: m.mood,
        notes: m.notes,
        ai_summary: m.ai_summary,
        created_at: m.created_at,
        updated_at: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    use crate::db::entities::{energy_record, focus_session, project, review, task};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(task::Entity),
            schema.create_table_from_entity(focus_session::Entity),
            schema.create_table_from_entity(energy_record::Entity),
            schema.create_table_from_entity(review::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    fn sample_input(period_key: &str) -> ReviewInput {
        ReviewInput {
            review_type: "daily".to_string(),
            period_key: period_key.to_string(),
            period_start: "2026-07-08".to_string(),
            period_end: "2026-07-08".to_string(),
            completed_tasks: Some(3),
            total_minutes: Some(120),
            energy_avg: Some(7.0),
            mood: Some("充实".to_string()),
            notes: Some("完成 3 个核心任务".to_string()),
            ai_summary: None,
        }
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let r = svc.create(sample_input("2026-07-08")).await.unwrap();
        assert_eq!(r.period_key, "2026-07-08");
        assert_eq!(r.review_type, "daily");
        assert_eq!(r.completed_tasks, Some(3));
        let fetched = svc.get(&r.id).await.unwrap();
        assert_eq!(fetched.id, r.id);
    }

    #[tokio::test]
    async fn create_rejects_empty_period_key() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let mut input = sample_input("");
        input.period_key = "   ".to_string();
        let err = svc.create(input).await.unwrap_err();
        assert!(err.to_string().contains("周期键"));
    }

    #[tokio::test]
    async fn create_rejects_invalid_period_range() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let mut input = sample_input("2026-07-08");
        input.period_start = "2026-07-09".to_string();
        let err = svc.create(input).await.unwrap_err();
        assert!(err.to_string().contains("周期"));
    }

    #[tokio::test]
    async fn upsert_replaces_existing_period() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let r1 = svc.upsert_by_period(sample_input("2026-07-08")).await.unwrap();
        // 第二次 upsert 同一周期
        let mut input2 = sample_input("2026-07-08");
        input2.notes = Some("更新后的笔记".to_string());
        let r2 = svc.upsert_by_period(input2).await.unwrap();
        assert_eq!(r1.id, r2.id, "upsert 应当复用同一条记录");
        assert_eq!(r2.notes.as_deref(), Some("更新后的笔记"));
    }

    #[tokio::test]
    async fn get_by_period_returns_some() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        svc.create(sample_input("2026-07-08")).await.unwrap();
        let r = svc
            .get_by_period("daily", "2026-07-08")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(r.period_key, "2026-07-08");
    }

    #[tokio::test]
    async fn get_by_period_returns_none_when_missing() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let r = svc.get_by_period("daily", "2099-01-01").await.unwrap();
        assert!(r.is_none());
    }

    #[tokio::test]
    async fn list_filters_by_type() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        svc.create(sample_input("2026-07-08")).await.unwrap();
        // 改 review_type 为 weekly
        let mut weekly = sample_input("2026-W28");
        weekly.review_type = "weekly".to_string();
        svc.create(weekly).await.unwrap();
        let daily_only = svc
            .list(ReviewFilter {
                review_type: Some("daily".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(daily_only.len(), 1);
    }

    #[tokio::test]
    async fn update_changes_fields() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let r = svc.create(sample_input("2026-07-08")).await.unwrap();
        let mut input = sample_input("2026-07-08");
        input.notes = Some("新笔记".to_string());
        input.ai_summary = Some("AI 总结".to_string());
        let updated = svc.update(&r.id, input).await.unwrap();
        assert_eq!(updated.notes.as_deref(), Some("新笔记"));
        assert_eq!(updated.ai_summary.as_deref(), Some("AI 总结"));
    }

    #[tokio::test]
    async fn delete_removes_review() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let r = svc.create(sample_input("2026-07-08")).await.unwrap();
        svc.delete(&r.id).await.unwrap();
        assert!(svc.get(&r.id).await.is_err());
    }

    #[tokio::test]
    async fn aggregate_empty_db_returns_zero() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        let s = svc.aggregate("2026-07-01", "2026-07-31").await.unwrap();
        assert_eq!(s.completed_tasks, 0);
        assert_eq!(s.total_minutes, 0);
        assert_eq!(s.energy_avg, 0.0);
    }

    #[tokio::test]
    async fn list_since_until_filters() {
        let db = build_test_db().await;
        let svc = ReviewService::new(db);
        for k in ["2026-07-01", "2026-07-08", "2026-07-15"] {
            svc.create(sample_input(k)).await.unwrap();
        }
        let filtered = svc
            .list(ReviewFilter {
                since: Some("2026-07-08".to_string()),
                until: Some("2026-07-15".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        // DESC 排序 → [07-15, 07-08]
        assert_eq!(filtered.len(), 2);
        assert_eq!(filtered[0].period_key, "2026-07-15");
    }
}
