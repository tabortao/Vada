//! `payment_nodes` 表 DTO
//!
//! 收款节点：合同约定的每笔应付款项。
//! 与 `entities/payment_node.rs` 字段保持一致；用于 IPC 边界。

use serde::{Deserialize, Serialize};

/// 收款节点状态（M1 预留）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PaymentStatus {
    /// 待收（未到期）
    Pending,
    /// 已收
    Received,
    /// 逾期
    Overdue,
}

#[allow(dead_code)]
impl PaymentStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            PaymentStatus::Pending => "pending",
            PaymentStatus::Received => "received",
            PaymentStatus::Overdue => "overdue",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "received" => PaymentStatus::Received,
            "overdue" => PaymentStatus::Overdue,
            _ => PaymentStatus::Pending,
        }
    }
}

/// 收款节点 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentNode {
    pub id: String,
    pub project_id: String,
    pub node_name: String,
    pub amount: f64,
    pub expected_date: Option<String>,
    pub actual_date: Option<String>,
    pub actual_amount: Option<f64>,
    pub status: String,
    pub notes: Option<String>,
    pub created_at: String,
}

/// 创建 / 更新输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentNodeInput {
    pub project_id: String,
    pub node_name: String,
    /// 应收金额（合同金额）
    pub amount: f64,
    /// 应收日期（可选）
    #[serde(default)]
    pub expected_date: Option<String>,
    /// 实收日期（可选，创建时可空）
    #[serde(default)]
    pub actual_date: Option<String>,
    /// 实收金额（可选，创建时可空）
    #[serde(default)]
    pub actual_amount: Option<f64>,
    /// 备注
    #[serde(default)]
    pub notes: Option<String>,
}

/// 标记已收输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentReceiveInput {
    pub id: String,
    pub actual_amount: f64,
    pub actual_date: String,
}

/// 收款过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PaymentFilter {
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
}

/// 收款汇总统计
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PaymentSummary {
    /// 应收金额合计
    pub total_amount: f64,
    /// 实收金额合计
    pub received_amount: f64,
    /// 剩余应收
    pub remaining_amount: f64,
    /// 收款率（0-100）
    pub received_rate: f64,
    /// 节点总数
    pub node_count: i32,
    /// 已收节点数
    pub received_count: i32,
    /// 逾期未收节点数
    pub overdue_count: i32,
}

/// 逾期收款提醒（跨项目）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct OverduePayments {
    /// 逾期未收节点数
    pub overdue_count: i32,
    /// 逾期未收金额合计
    pub overdue_amount: f64,
    /// 逾期节点列表（最多 N 条，按 expected_date 升序）
    pub nodes: Vec<PaymentNode>,
}
