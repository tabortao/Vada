//! 收款节点服务（SeaORM 异步版本）
//!
//! M3-A 合同与收款功能：
//! - `create`：创建收款节点（合同的一个付款节点）
//! - `list`：按 project_id / status 过滤
//! - `update`：更新节点
//! - `delete`：删除节点
//! - `mark_received`：标记已收（写入 actual_date + actual_amount + status=received）
//! - `summary`：项目收款汇总（应收 / 实收 / 剩余 / 收款率 / 逾期数）

use std::sync::Arc;

use chrono::Local;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, Set,
};

use crate::db::entities::payment_node::{
    ActiveModel as PayActive, Column as PayCol, Entity as PayEntity, Model as PayModel,
};
use crate::db::entities::project::{Column as ProjCol, Entity as ProjEntity};
use crate::db::models::payment_node::{
    OverduePayments, PaymentFilter, PaymentNode, PaymentNodeInput, PaymentReceiveInput,
    PaymentStatus, PaymentSummary,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 收款节点服务
#[derive(Clone)]
pub struct PaymentService {
    db: Arc<DatabaseConnection>,
}

impl PaymentService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 创建收款节点
    pub async fn create(&self, input: PaymentNodeInput) -> CmdResult<PaymentNode> {
        // 1. 校验项目存在
        ProjEntity::find_by_id(input.project_id.clone())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {}", input.project_id)))?;

        // 2. 校验 node_name 非空
        if input.node_name.trim().is_empty() {
            return Err(AppError::Invalid("节点名称不能为空".into()));
        }

        // 3. 校验金额 >= 0
        if input.amount < 0.0 {
            return Err(AppError::Invalid("应收金额不能为负".into()));
        }

        // 4. 计算初始状态：未到 expected_date 或 无 expected_date → pending；已过 → overdue
        let status = if input.actual_date.is_some() {
            PaymentStatus::Received
        } else {
            Self::derive_status(input.expected_date.as_deref(), false)
        };

        let id = new_uuid();
        let created_at = now_iso();
        let active = PayActive {
            id: Set(id.clone()),
            project_id: Set(input.project_id),
            node_name: Set(input.node_name),
            amount: Set(input.amount),
            expected_date: Set(input.expected_date),
            actual_date: Set(input.actual_date),
            actual_amount: Set(input.actual_amount),
            status: Set(status.as_str().to_string()),
            notes: Set(input.notes),
            created_at: Set(created_at),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<PaymentNode> {
        let m = PayEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("收款节点不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 列出节点
    pub async fn list(&self, filter: PaymentFilter) -> CmdResult<Vec<PaymentNode>> {
        let mut q = PayEntity::find();
        if let Some(p) = &filter.project_id {
            q = q.filter(PayCol::ProjectId.eq(p.clone()));
        }
        if let Some(s) = &filter.status {
            q = q.filter(PayCol::Status.eq(s.clone()));
        }
        let rows = q.all(self.db.as_ref()).await?;
        // 在内存里刷新一次 overdue 状态（基于今天）
        let today = today_iso();
        let result = rows
            .into_iter()
            .map(|m| {
                let actual_status = Self::derive_status(
                    m.expected_date.as_deref(),
                    m.status == PaymentStatus::Received.as_str(),
                );
                let mut dto = model_to_dto(m);
                // 仅当 DB 中非 received 且 derive 算出来是 overdue 时，覆盖为 overdue
                if dto.status != PaymentStatus::Received.as_str()
                    && actual_status == PaymentStatus::Overdue
                {
                    dto.status = PaymentStatus::Overdue.as_str().to_string();
                }
                // 顺带做日期比较
                let _ = today; // 抑制未使用
                dto
            })
            .collect();
        Ok(result)
    }

    /// 更新节点
    pub async fn update(&self, id: &str, input: PaymentNodeInput) -> CmdResult<PaymentNode> {
        let m = PayEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("收款节点不存在: {id}")))?;

        if input.node_name.trim().is_empty() {
            return Err(AppError::Invalid("节点名称不能为空".into()));
        }
        if input.amount < 0.0 {
            return Err(AppError::Invalid("应收金额不能为负".into()));
        }

        let new_status = if input.actual_date.is_some() {
            PaymentStatus::Received
        } else {
            Self::derive_status(input.expected_date.as_deref(), false)
        };

        let active: PayActive = PayActive {
            id: Set(m.id.clone()),
            project_id: Set(m.project_id.clone()),
            node_name: Set(input.node_name),
            amount: Set(input.amount),
            expected_date: Set(input.expected_date),
            actual_date: Set(input.actual_date),
            actual_amount: Set(input.actual_amount),
            status: Set(new_status.as_str().to_string()),
            notes: Set(input.notes),
            created_at: Set(m.created_at.clone()),
        };
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 删除节点
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = PayEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("收款节点不存在: {id}")))?;
        let active: PayActive = m.into();
        active.delete(self.db.as_ref()).await?;
        Ok(())
    }

    /// 标记已收
    pub async fn mark_received(&self, input: PaymentReceiveInput) -> CmdResult<PaymentNode> {
        let m = PayEntity::find_by_id(input.id.clone())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("收款节点不存在: {}", input.id)))?;
        if input.actual_amount < 0.0 {
            return Err(AppError::Invalid("实收金额不能为负".into()));
        }
        let active = PayActive {
            id: Set(m.id.clone()),
            project_id: Set(m.project_id.clone()),
            node_name: Set(m.node_name.clone()),
            amount: Set(m.amount),
            expected_date: Set(m.expected_date.clone()),
            actual_date: Set(Some(input.actual_date)),
            actual_amount: Set(Some(input.actual_amount)),
            status: Set(PaymentStatus::Received.as_str().to_string()),
            notes: Set(m.notes.clone()),
            created_at: Set(m.created_at.clone()),
        };
        active.update(self.db.as_ref()).await?;
        self.get(&input.id).await
    }

    /// 跨项目逾期收款提醒（用于 Dashboard）
    pub async fn overdue(&self, limit: i32) -> CmdResult<OverduePayments> {
        let today = today_iso();
        // 拉所有非 received 节点
        let rows = PayEntity::find()
            .filter(PayCol::Status.ne(PaymentStatus::Received.as_str().to_string()))
            .all(self.db.as_ref())
            .await?;
        // 内存中过滤 expected_date < today 并按 expected_date 升序
        let mut overdue_nodes: Vec<PaymentNode> = rows
            .into_iter()
            .filter(|m| {
                m.expected_date
                    .as_deref()
                    .map(|d| d < today.as_str())
                    .unwrap_or(false)
            })
            .map(model_to_dto)
            .collect();
        overdue_nodes.sort_by(|a, b| {
            a.expected_date
                .as_deref()
                .unwrap_or("")
                .cmp(b.expected_date.as_deref().unwrap_or(""))
        });
        let overdue_count = overdue_nodes.len() as i32;
        let overdue_amount = overdue_nodes.iter().map(|n| n.amount).sum();
        // 截断
        let limit = limit.max(0) as usize;
        let nodes = if overdue_nodes.len() > limit {
            overdue_nodes[..limit].to_vec()
        } else {
            overdue_nodes
        };
        Ok(OverduePayments {
            overdue_count,
            overdue_amount,
            nodes,
        })
    }

    /// 收款汇总
    pub async fn summary(&self, project_id: &str) -> CmdResult<PaymentSummary> {
        // 校验项目
        ProjEntity::find_by_id(project_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {project_id}")))?;

        let nodes = PayEntity::find()
            .filter(PayCol::ProjectId.eq(project_id.to_string()))
            .all(self.db.as_ref())
            .await?;

        let mut summary = PaymentSummary::default();
        for n in &nodes {
            summary.total_amount += n.amount;
            summary.node_count += 1;
            if n.status == PaymentStatus::Received.as_str() {
                summary.received_amount += n.actual_amount.unwrap_or(0.0);
                summary.received_count += 1;
            } else if Self::is_overdue(n.expected_date.as_deref()) {
                summary.overdue_count += 1;
            }
        }
        summary.remaining_amount = summary.total_amount - summary.received_amount;
        summary.received_rate = if summary.total_amount > 0.0 {
            (summary.received_amount / summary.total_amount) * 100.0
        } else {
            0.0
        };
        Ok(summary)
    }

    /// 根据 expected_date 派生初始状态
    fn derive_status(expected_date: Option<&str>, already_received: bool) -> PaymentStatus {
        if already_received {
            return PaymentStatus::Received;
        }
        if Self::is_overdue(expected_date) {
            PaymentStatus::Overdue
        } else {
            PaymentStatus::Pending
        }
    }

    /// 是否逾期（expected_date < 今天 且 不为空）
    fn is_overdue(expected_date: Option<&str>) -> bool {
        let Some(d) = expected_date else {
            return false;
        };
        let today = today_iso();
        // ISO-8601 字符串可字典序比较
        d < today.as_str()
    }
}

fn today_iso() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn model_to_dto(m: PayModel) -> PaymentNode {
    PaymentNode {
        id: m.id,
        project_id: m.project_id,
        node_name: m.node_name,
        amount: m.amount,
        expected_date: m.expected_date,
        actual_date: m.actual_date,
        actual_amount: m.actual_amount,
        status: m.status,
        notes: m.notes,
        created_at: m.created_at,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    use crate::db::entities::{payment_node, project};
    use crate::db::models::project::{ProjectInput, ProjectPhase, ProjectStatus, ProjectType};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(payment_node::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    async fn seed_project(db: &DatabaseConnection) -> String {
        let id = new_uuid();
        let now = now_iso();
        let folder = std::env::temp_dir().join(format!("vada-pay-test-{}", &id));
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
        id
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        let n = svc
            .create(PaymentNodeInput {
                project_id: pid.clone(),
                node_name: "首付款".to_string(),
                amount: 10000.0,
                expected_date: Some("2026-12-01".to_string()),
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap();
        assert_eq!(n.node_name, "首付款");
        assert_eq!(n.amount, 10000.0);
        assert_eq!(n.status, "pending");
        let fetched = svc.get(&n.id).await.unwrap();
        assert_eq!(fetched.id, n.id);
    }

    #[tokio::test]
    async fn create_rejects_empty_name() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        let err = svc
            .create(PaymentNodeInput {
                project_id: pid,
                node_name: "  ".to_string(),
                amount: 100.0,
                expected_date: None,
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap_err();
        assert!(err.to_string().contains("节点名称"));
    }

    #[tokio::test]
    async fn create_rejects_negative_amount() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        let err = svc
            .create(PaymentNodeInput {
                project_id: pid,
                node_name: "X".to_string(),
                amount: -1.0,
                expected_date: None,
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap_err();
        assert!(err.to_string().contains("金额"));
    }

    #[tokio::test]
    async fn create_with_actual_date_marks_received() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        let n = svc
            .create(PaymentNodeInput {
                project_id: pid,
                node_name: "已收款".to_string(),
                amount: 5000.0,
                expected_date: Some("2026-01-01".to_string()),
                actual_date: Some("2026-01-05".to_string()),
                actual_amount: Some(5000.0),
                notes: None,
            })
            .await
            .unwrap();
        assert_eq!(n.status, "received");
    }

    #[tokio::test]
    async fn list_filters_by_project() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db.clone());
        for i in 0..3 {
            svc.create(PaymentNodeInput {
                project_id: pid.clone(),
                node_name: format!("节点{}", i),
                amount: 100.0 * (i + 1) as f64,
                expected_date: None,
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap();
        }
        let all = svc.list(PaymentFilter::default()).await.unwrap();
        assert_eq!(all.len(), 3);
        let by_proj = svc
            .list(PaymentFilter {
                project_id: Some(pid),
                status: None,
            })
            .await
            .unwrap();
        assert_eq!(by_proj.len(), 3);
    }

    #[tokio::test]
    async fn mark_received_updates_status() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        let n = svc
            .create(PaymentNodeInput {
                project_id: pid,
                node_name: "尾款".to_string(),
                amount: 2000.0,
                expected_date: None,
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap();
        let received = svc
            .mark_received(PaymentReceiveInput {
                id: n.id.clone(),
                actual_amount: 2000.0,
                actual_date: "2026-07-08".to_string(),
            })
            .await
            .unwrap();
        assert_eq!(received.status, "received");
        assert_eq!(received.actual_amount, Some(2000.0));
    }

    #[tokio::test]
    async fn delete_removes_node() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        let n = svc
            .create(PaymentNodeInput {
                project_id: pid,
                node_name: "X".to_string(),
                amount: 100.0,
                expected_date: None,
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap();
        svc.delete(&n.id).await.unwrap();
        assert!(svc.get(&n.id).await.is_err());
    }

    #[tokio::test]
    async fn summary_aggregates_totals() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        // 节点1：已收 1000
        let n1 = svc
            .create(PaymentNodeInput {
                project_id: pid.clone(),
                node_name: "已收".to_string(),
                amount: 1000.0,
                expected_date: None,
                actual_date: Some("2026-06-01".to_string()),
                actual_amount: Some(1000.0),
                notes: None,
            })
            .await
            .unwrap();
        // 节点2：未收 2000
        svc.create(PaymentNodeInput {
            project_id: pid.clone(),
            node_name: "未收".to_string(),
            amount: 2000.0,
            expected_date: Some("2099-01-01".to_string()),
            actual_date: None,
            actual_amount: None,
            notes: None,
        })
        .await
        .unwrap();
        // 节点3：逾期 500
        svc.create(PaymentNodeInput {
            project_id: pid.clone(),
            node_name: "逾期".to_string(),
            amount: 500.0,
            expected_date: Some("2020-01-01".to_string()),
            actual_date: None,
            actual_amount: None,
            notes: None,
        })
        .await
        .unwrap();
        let s = svc.summary(&pid).await.unwrap();
        assert_eq!(s.total_amount, 3500.0);
        assert_eq!(s.received_amount, 1000.0);
        assert_eq!(s.remaining_amount, 2500.0);
        assert_eq!(s.node_count, 3);
        assert_eq!(s.received_count, 1);
        assert_eq!(s.overdue_count, 1);
        assert!((s.received_rate - (1000.0 / 3500.0 * 100.0)).abs() < 0.01);
    }

    #[tokio::test]
    async fn update_changes_fields() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        let n = svc
            .create(PaymentNodeInput {
                project_id: pid.clone(),
                node_name: "原名".to_string(),
                amount: 1000.0,
                expected_date: None,
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap();
        let updated = svc
            .update(
                &n.id,
                PaymentNodeInput {
                    project_id: pid,
                    node_name: "新名".to_string(),
                    amount: 2000.0,
                    expected_date: Some("2027-01-01".to_string()),
                    actual_date: None,
                    actual_amount: None,
                    notes: Some("备注".to_string()),
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.node_name, "新名");
        assert_eq!(updated.amount, 2000.0);
        assert_eq!(updated.notes.as_deref(), Some("备注"));
    }

    #[tokio::test]
    async fn overdue_aggregates_across_projects() {
        let db = build_test_db().await;
        let pid1 = seed_project(db.as_ref()).await;
        let pid2 = seed_project(db.as_ref()).await;
        let svc = PaymentService::new(db);
        // 项目1：1 个逾期 + 1 个未来 + 1 个已收
        svc.create(PaymentNodeInput {
            project_id: pid1.clone(),
            node_name: "逾期1".to_string(),
            amount: 1000.0,
            expected_date: Some("2020-01-01".to_string()),
            actual_date: None,
            actual_amount: None,
            notes: None,
        })
        .await
        .unwrap();
        svc.create(PaymentNodeInput {
            project_id: pid1.clone(),
            node_name: "未来1".to_string(),
            amount: 2000.0,
            expected_date: Some("2099-01-01".to_string()),
            actual_date: None,
            actual_amount: None,
            notes: None,
        })
        .await
        .unwrap();
        svc.create(PaymentNodeInput {
            project_id: pid1.clone(),
            node_name: "已收1".to_string(),
            amount: 3000.0,
            expected_date: Some("2020-01-01".to_string()),
            actual_date: Some("2020-02-01".to_string()),
            actual_amount: Some(3000.0),
            notes: None,
        })
        .await
        .unwrap();
        // 项目2：1 个逾期
        svc.create(PaymentNodeInput {
            project_id: pid2.clone(),
            node_name: "逾期2".to_string(),
            amount: 500.0,
            expected_date: Some("2020-06-01".to_string()),
            actual_date: None,
            actual_amount: None,
            notes: None,
        })
        .await
        .unwrap();
        // 跨项目查逾期
        let r = svc.overdue(10).await.unwrap();
        assert_eq!(r.overdue_count, 2);
        assert_eq!(r.overdue_amount, 1500.0);
        // 第一个应是更早的
        assert_eq!(r.nodes[0].node_name, "逾期1");
        // limit=1 截断
        let r1 = svc.overdue(1).await.unwrap();
        assert_eq!(r1.nodes.len(), 1);
        assert_eq!(r1.overdue_count, 2);
    }
}
