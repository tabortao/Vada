// 收款节点类型定义
//
// 与后端 `db/models/payment_node.rs` 字段保持一致。

/** 收款状态：待收 / 已收 / 逾期 */
export type PaymentStatus = "pending" | "received" | "overdue";

/** 收款节点 */
export interface PaymentNode {
  id: string;
  project_id: string;
  node_name: string;
  amount: number;
  expected_date: string | null;
  actual_date: string | null;
  actual_amount: number | null;
  status: PaymentStatus | string;
  notes: string | null;
  created_at: string;
}

/** 创建 / 更新输入 */
export interface PaymentNodeInput {
  project_id: string;
  node_name: string;
  amount: number;
  expected_date?: string | null;
  actual_date?: string | null;
  actual_amount?: number | null;
  notes?: string | null;
}

/** 标记已收输入 */
export interface PaymentReceiveInput {
  id: string;
  actual_amount: number;
  actual_date: string;
}

/** 收款过滤 */
export interface PaymentFilter {
  project_id?: string | null;
  status?: string | null;
}

/** 收款汇总 */
export interface PaymentSummary {
  total_amount: number;
  received_amount: number;
  remaining_amount: number;
  received_rate: number;
  node_count: number;
  received_count: number;
  overdue_count: number;
}

/** 跨项目逾期收款提醒（Dashboard 用） */
export interface OverduePayments {
  overdue_count: number;
  overdue_amount: number;
  nodes: PaymentNode[];
}

/** 状态标签映射 */
export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "待收",
  received: "已收",
  overdue: "逾期",
};

/** 状态色调（用于 Badge） */
export const PAYMENT_STATUS_VARIANTS: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline",
  received: "default",
  overdue: "destructive",
};
