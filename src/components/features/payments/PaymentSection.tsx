import { useState } from "react";
import { Plus, Pencil, Trash2, CheckCircle2, Receipt, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  useCreatePayment,
  useDeletePayment,
  useMarkReceived,
  usePaymentList,
  usePaymentSummary,
  useUpdatePayment,
} from "@/hooks/usePayments";
import {
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_VARIANTS,
  type PaymentNode,
} from "@/types/payment";
import { PaymentNodeDialog } from "./PaymentNodeDialog";
import { useDialogState } from "@/hooks/useDialogState";

interface Props {
  projectId: string;
  className?: string;
}

/**
 * 合同与收款 Section
 *
 * - 顶部汇总（应收 / 实收 / 剩余 + 进度条）
 * - 节点列表（每行：名称 / 应收 / 实收 / 状态 / 操作）
 * - 操作：新建 / 编辑 / 删除 / 标记已收
 */
export function PaymentSection({ projectId, className }: Props) {
  const { data: summary } = usePaymentSummary(projectId);
  const { data: nodes = [], isLoading } = usePaymentList({ project_id: projectId });
  const createMut = useCreatePayment();
  const updateMut = useUpdatePayment();
  const deleteMut = useDeletePayment();
  const markReceivedMut = useMarkReceived();

  const [editingNode, setEditingNode] = useState<PaymentNode | null>(null);
  const dialog = useDialogState();

  const handleCreate = async (input: import("@/types/payment").PaymentNodeInput) => {
    await createMut.mutateAsync(input);
  };

  const handleUpdate = async (input: import("@/types/payment").PaymentNodeInput) => {
    if (!editingNode) return;
    await updateMut.mutateAsync({ id: editingNode.id, input });
    setEditingNode(null);
  };

  const handleMarkReceived = async (n: PaymentNode) => {
    const date = new Date().toISOString().slice(0, 10);
    await markReceivedMut.mutateAsync({
      id: n.id,
      actual_amount: n.amount,
      actual_date: date,
    });
  };

  return (
    <>
      <Card className={className} data-testid="payment-section">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Receipt className="h-4 w-4" />
              合同与收款
            </CardTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingNode(null);
                dialog.open();
              }}
              data-testid="payment-add"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              新增节点
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 汇总 */}
          {summary && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="payment-summary">
              <SummaryItem
                label="应收合计"
                value={formatCurrency(summary.total_amount)}
                icon={<Receipt className="h-3.5 w-3.5" />}
              />
              <SummaryItem
                label="实收合计"
                value={formatCurrency(summary.received_amount)}
                icon={<CheckCircle2 className="h-3.5 w-3.5 text-green-600" />}
                highlight
              />
              <SummaryItem
                label="剩余应收"
                value={formatCurrency(summary.remaining_amount)}
                icon={
                  summary.overdue_count > 0 ? (
                    <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                  ) : undefined
                }
                warning={summary.overdue_count > 0}
              />
              <div className="rounded-md border border-border bg-card p-3">
                <div className="mb-1 text-[10px] text-muted-foreground">收款率</div>
                <div className="mb-1 flex items-baseline justify-between">
                  <span className="text-base font-semibold tabular-nums">
                    {summary.received_rate.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {summary.received_count}/{summary.node_count} 节点
                  </span>
                </div>
                <Progress value={summary.received_rate} className="h-1" />
                {summary.overdue_count > 0 && (
                  <div className="mt-1 text-[10px] text-destructive">
                    {summary.overdue_count} 个节点逾期
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 节点列表 */}
          {isLoading ? (
            <div className="py-4 text-center text-xs text-muted-foreground">加载中…</div>
          ) : nodes.length === 0 ? (
            <div
              className="rounded-md border border-dashed border-border py-8 text-center text-xs text-muted-foreground"
              data-testid="payment-empty"
            >
              暂无收款节点，点击「新增节点」开始记录
            </div>
          ) : (
            <div className="space-y-1" data-testid="payment-list">
              {nodes.map((n) => {
                const variant =
                  PAYMENT_STATUS_VARIANTS[n.status] ?? "outline";
                return (
                  <div
                    key={n.id}
                    className="group flex items-center gap-3 rounded-md border border-transparent px-2 py-2 hover:border-border hover:bg-secondary/30"
                    data-testid="payment-item"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {n.node_name}
                        </span>
                        <Badge variant={variant} className="text-[10px]">
                          {PAYMENT_STATUS_LABELS[n.status] ?? n.status}
                        </Badge>
                      </div>
                      <div className="mt-0.5 flex items-center gap-3 text-[10px] text-muted-foreground">
                        <span>应收 {formatCurrency(n.amount)}</span>
                        {n.expected_date && (
                          <span>· 到期 {formatDate(n.expected_date)}</span>
                        )}
                        {n.actual_date && n.actual_amount != null && (
                          <span className="text-green-600">
                            已收 {formatCurrency(n.actual_amount)} ·{" "}
                            {formatDate(n.actual_date)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      {n.status !== "received" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleMarkReceived(n)}
                          disabled={markReceivedMut.isPending}
                          data-testid="payment-mark-received"
                          title="标记已收"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => {
                          setEditingNode(n);
                          dialog.open();
                        }}
                        data-testid="payment-edit"
                        title="编辑"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => {
                          if (confirm(`确定删除「${n.node_name}」？`)) {
                            deleteMut.mutate(n.id);
                          }
                        }}
                        disabled={deleteMut.isPending}
                        data-testid="payment-delete"
                        title="删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <PaymentNodeDialog
        open={dialog.isOpen}
        onOpenChange={(v) => {
          if (!v) setEditingNode(null);
          dialog.setOpen(v);
        }}
        node={editingNode}
        projectId={projectId}
        onSubmit={editingNode ? handleUpdate : handleCreate}
      />
    </>
  );
}

function SummaryItem({
  label,
  value,
  icon,
  highlight,
  warning,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
  highlight?: boolean;
  warning?: boolean;
}) {
  return (
    <div
      className={
        "rounded-md border border-border bg-card p-3" +
        (highlight ? " ring-1 ring-green-600/30" : "") +
        (warning ? " ring-1 ring-destructive/30" : "")
      }
    >
      <div className="mb-1 flex items-center gap-1 text-[10px] text-muted-foreground">
        {icon}
        {label}
      </div>
      <div
        className={
          "text-base font-semibold tabular-nums " +
          (warning ? "text-destructive" : "")
        }
      >
        {value}
      </div>
    </div>
  );
}
