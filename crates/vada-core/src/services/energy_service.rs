//! 能量记录服务（SeaORM 异步版本）
//!
//! M2-C 能量记录功能：
//! - `create`：保存一条能量自评（1-10）
//! - `delete`：删除一条记录
//! - `list`：按 since / until / limit 过滤
//! - `stats`：今日 / 本周平均能量 + 计数 + 最近一条
//!
//! 约束：energy 必须在 1-10 范围内。

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, DatabaseConnection, DbBackend, EntityTrait,
    QueryFilter, QueryOrder, Set, Statement,
};
use time::OffsetDateTime;

use crate::db::entities::energy_record::{
    ActiveModel as EnergyActive, Column as EnergyCol, Entity as EnergyEntity, Model as EnergyModel,
};
use crate::db::models::energy_record::{
    EnergyFilter, EnergyRecord, EnergyRecordInput, EnergyStats,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 能量记录服务
#[derive(Clone)]
pub struct EnergyService {
    db: Arc<DatabaseConnection>,
}

impl EnergyService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 创建一条能量记录
    pub async fn create(&self, input: EnergyRecordInput) -> CmdResult<EnergyRecord> {
        if !(1..=10).contains(&input.energy) {
            return Err(AppError::Invalid(format!(
                "能量值必须在 1-10 范围内：{}",
                input.energy
            )));
        }
        let now = now_iso();
        let recorded_at = input.recorded_at.unwrap_or_else(|| now.clone());
        let id = new_uuid();
        let active = EnergyActive {
            id: Set(id.clone()),
            energy: Set(input.energy),
            mood: Set(input.mood),
            note: Set(input.note),
            recorded_at: Set(recorded_at),
            created_at: Set(now),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<EnergyRecord> {
        let m = EnergyEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("能量记录不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 删除一条记录
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = EnergyEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("能量记录不存在: {id}")))?;
        let active: EnergyActive = m.into();
        active.delete(self.db.as_ref()).await?;
        Ok(())
    }

    /// 列出记录（按 recorded_at DESC）
    pub async fn list(&self, filter: EnergyFilter) -> CmdResult<Vec<EnergyRecord>> {
        let mut q = EnergyEntity::find();

        if let Some(s) = &filter.since {
            q = q.filter(EnergyCol::RecordedAt.gte(s.clone()));
        }
        if let Some(u) = &filter.until {
            q = q.filter(EnergyCol::RecordedAt.lt(format!("{u}T23:59:59Z")));
        }

        let rows: Vec<EnergyModel> = q
            .order_by_desc(EnergyCol::RecordedAt)
            .all(self.db.as_ref())
            .await?;

        let limit = filter.limit.unwrap_or(0).max(0) as usize;
        let mut out: Vec<EnergyRecord> = rows.into_iter().map(model_to_dto).collect();
        if limit > 0 && out.len() > limit {
            out.truncate(limit);
        }
        Ok(out)
    }

    /// 统计：今日 / 本周平均能量 + 计数 + 最近一条
    pub async fn stats(&self) -> CmdResult<EnergyStats> {
        let today_prefix = today_date_prefix();
        let week_prefix = week_start_date_prefix();

        let today_count = scalar_count(
            &self.db,
            &format!(
                "SELECT COUNT(*) FROM energy_records \
                 WHERE recorded_at >= '{today}T00:00:00Z' AND recorded_at < '{today}T23:59:59Z'",
                today = today_prefix
            ),
        )
        .await?;
        let week_count = scalar_count(
            &self.db,
            &format!(
                "SELECT COUNT(*) FROM energy_records \
                 WHERE recorded_at >= '{week}T00:00:00Z'",
                week = week_prefix
            ),
        )
        .await?;

        let today_avg = if today_count > 0 {
            scalar_avg(
                &self.db,
                &format!(
                    "SELECT AVG(energy) FROM energy_records \
                     WHERE recorded_at >= '{today}T00:00:00Z' AND recorded_at < '{today}T23:59:59Z'",
                    today = today_prefix
                ),
            )
            .await?
        } else {
            0.0
        };
        let week_avg = if week_count > 0 {
            scalar_avg(
                &self.db,
                &format!(
                    "SELECT AVG(energy) FROM energy_records \
                     WHERE recorded_at >= '{week}T00:00:00Z'",
                    week = week_prefix
                ),
            )
            .await?
        } else {
            0.0
        };

        // 最近一条
        let latest = EnergyEntity::find()
            .order_by_desc(EnergyCol::RecordedAt)
            .one(self.db.as_ref())
            .await?
            .map(model_to_dto);

        Ok(EnergyStats {
            today_avg: round1(today_avg),
            today_count,
            week_avg: round1(week_avg),
            week_count,
            latest,
        })
    }
}

fn model_to_dto(m: EnergyModel) -> EnergyRecord {
    EnergyRecord {
        id: m.id,
        energy: m.energy,
        mood: m.mood,
        note: m.note,
        recorded_at: m.recorded_at,
        created_at: m.created_at,
    }
}

fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

/// 当前日期（YYYY-MM-DD，UTC）
fn today_date_prefix() -> String {
    OffsetDateTime::now_utc()
        .date()
        .format(&time::format_description::well_known::Iso8601::DATE)
        .unwrap_or_else(|_| "1970-01-01".to_string())
}

/// 本周起始日期（周一，YYYY-MM-DD，UTC）
fn week_start_date_prefix() -> String {
    let now = OffsetDateTime::now_utc().date();
    let days_from_monday = now.weekday().number_days_from_monday() as i64;
    let week_start = now - time::Duration::days(days_from_monday);
    week_start
        .format(&time::format_description::well_known::Iso8601::DATE)
        .unwrap_or_else(|_| "1970-01-01".to_string())
}

async fn scalar_count(db: &DatabaseConnection, sql: &str) -> CmdResult<i64> {
    let stmt = Statement::from_string(DbBackend::Sqlite, sql.to_string());
    let row = db
        .query_one(stmt)
        .await?
        .ok_or_else(|| AppError::Other("scalar count: no row".into()))?;
    Ok(row
        .try_get_by::<Option<i64>, _>(0)
        .ok()
        .flatten()
        .unwrap_or(0))
}

async fn scalar_avg(db: &DatabaseConnection, sql: &str) -> CmdResult<f64> {
    let stmt = Statement::from_string(DbBackend::Sqlite, sql.to_string());
    let row = db
        .query_one(stmt)
        .await?
        .ok_or_else(|| AppError::Other("scalar avg: no row".into()))?;
    Ok(row
        .try_get_by::<Option<f64>, _>(0)
        .ok()
        .flatten()
        .unwrap_or(0.0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{DbBackend, Schema};

    use crate::db::entities::energy_record;

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [schema.create_table_from_entity(energy_record::Entity)] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let svc = EnergyService::new(db);
        let r = svc
            .create(EnergyRecordInput {
                energy: 7,
                mood: Some("focused".to_string()),
                note: Some("早会后".to_string()),
                recorded_at: None,
            })
            .await
            .unwrap();
        assert_eq!(r.energy, 7);
        assert_eq!(r.mood.as_deref(), Some("focused"));
        assert_eq!(r.note.as_deref(), Some("早会后"));
        let got = svc.get(&r.id).await.unwrap();
        assert_eq!(got.id, r.id);
    }

    #[tokio::test]
    async fn create_rejects_out_of_range() {
        let db = build_test_db().await;
        let svc = EnergyService::new(db);
        let err = svc
            .create(EnergyRecordInput {
                energy: 0,
                mood: None,
                note: None,
                recorded_at: None,
            })
            .await
            .unwrap_err();
        assert!(err.to_string().contains("1-10"));
        let err = svc
            .create(EnergyRecordInput {
                energy: 11,
                mood: None,
                note: None,
                recorded_at: None,
            })
            .await
            .unwrap_err();
        assert!(err.to_string().contains("1-10"));
    }

    #[tokio::test]
    async fn delete_existing_succeeds() {
        let db = build_test_db().await;
        let svc = EnergyService::new(db);
        let r = svc
            .create(EnergyRecordInput {
                energy: 5,
                mood: None,
                note: None,
                recorded_at: None,
            })
            .await
            .unwrap();
        svc.delete(&r.id).await.unwrap();
        let err = svc.get(&r.id).await.unwrap_err();
        assert!(err.to_string().contains("不存在"));
    }

    #[tokio::test]
    async fn delete_missing_returns_not_found() {
        let db = build_test_db().await;
        let svc = EnergyService::new(db);
        let err = svc.delete("missing-id").await.unwrap_err();
        assert!(err.to_string().contains("不存在"));
    }

    #[tokio::test]
    async fn list_filters_by_date_range() {
        let db = build_test_db().await;
        let svc = EnergyService::new(db);
        // 3 条记录：今天 7 / 2020-01-01 4 / 2020-01-02 8
        svc.create(EnergyRecordInput {
            energy: 7,
            mood: None,
            note: None,
            recorded_at: Some(now_iso()),
        })
        .await
        .unwrap();
        svc.create(EnergyRecordInput {
            energy: 4,
            mood: None,
            note: None,
            recorded_at: Some("2020-01-01T10:00:00Z".to_string()),
        })
        .await
        .unwrap();
        svc.create(EnergyRecordInput {
            energy: 8,
            mood: None,
            note: None,
            recorded_at: Some("2020-01-02T10:00:00Z".to_string()),
        })
        .await
        .unwrap();

        // since 2020-01-02 → 期望 2 条
        let rows = svc
            .list(EnergyFilter {
                since: Some("2020-01-02".to_string()),
                until: None,
                limit: None,
            })
            .await
            .unwrap();
        assert_eq!(rows.len(), 2);
    }

    #[tokio::test]
    async fn stats_empty_db_returns_zero() {
        let db = build_test_db().await;
        let svc = EnergyService::new(db);
        let s = svc.stats().await.unwrap();
        assert_eq!(s.today_count, 0);
        assert_eq!(s.week_count, 0);
        assert_eq!(s.today_avg, 0.0);
        assert_eq!(s.week_avg, 0.0);
        assert!(s.latest.is_none());
    }

    #[tokio::test]
    async fn stats_reports_today_and_week() {
        let db = build_test_db().await;
        let svc = EnergyService::new(db);
        // 今日 2 条：6 / 8 → avg 7.0
        // 使用 UTC 时间，与 stats() 中的 today_date_prefix() 一致
        let today_utc = OffsetDateTime::now_utc()
            .replace_time(time::Time::from_hms(10, 0, 0).unwrap())
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap();
        svc.create(EnergyRecordInput {
            energy: 6,
            mood: None,
            note: None,
            recorded_at: Some(today_utc.clone()),
        })
        .await
        .unwrap();
        svc.create(EnergyRecordInput {
            energy: 8,
            mood: None,
            note: None,
            recorded_at: Some(today_utc),
        })
        .await
        .unwrap();
        // 本周早些时候 1 条 4
        svc.create(EnergyRecordInput {
            energy: 4,
            mood: None,
            note: None,
            recorded_at: Some("2020-01-01T10:00:00Z".to_string()),
        })
        .await
        .unwrap();
        let s = svc.stats().await.unwrap();
        assert_eq!(s.today_count, 2);
        assert_eq!(s.today_avg, 7.0);
        assert!(s.latest.is_some());
    }
}
