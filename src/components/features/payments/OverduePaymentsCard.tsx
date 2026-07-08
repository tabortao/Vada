import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useOverduePayments } from "@/hooks/usePayments";
import { formatCurrency, formatDate } from "@/lib/format";

/**
 * Dashboard 逾期收款提醒卡片
 *
 * - 逾期未收金额合计（大字）+ 节点数
 * - 最多展示 5 条逾期节点（按 expected_date 升序）
 * - 点击项目跳转 ProjectDetail
 */
export function OverduePaymentsCard() {
  const { data } = useOverduePayments(5);

  if (!data || data.overdue_count === 0) {
    return (
      <Card data-testid="overdue-payments-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <AlertCircle className="h-4 w-4" />
            逾期收款
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="py-3 text-xs text-muted-foreground" data-testid="overdue-payments-empty">
            暂无逾期收款
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="overdue-payments-card" className="border-destructive/30">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-destructive">
            <AlertCircle className="h-4 w-4" />
            逾期收款
          </CardTitle>
          <Badge variant="destructive" className="text-[10px]">
            {data.overdue_count} 个节点
          </Badge>
        </div>
        <CardDescription>
          合计逾期 <span className="font-semibold text-destructive">
            {formatCurrency(data.overdue_amount)}
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-1" data-testid="overdue-payments-list">
          {data.nodes.map((n: import("@/types/payment").PaymentNode) => (
            <Link
              key={n.id}
              to={`/projects/${n.project_id}`}
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5 text-sm transition-colors hover:border-destructive/50 hover:bg-destructive/5"
              data-testid="overdue-payment-item"
            >
              <div className="flex-1 min-w-0">
                <div className="truncate font-medium">{n.node_name}</div>
                <div className="text-[10px] text-muted-foreground">
                  到期 {n.expected_date ? formatDate(n.expected_date) : "—"}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold tabular-nums text-destructive">
                  {formatCurrency(n.amount)}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
            </Link>
          ))}
        </div>
        {data.overdue_count > data.nodes.length && (
          <div className="mt-2 text-center">
            <Button asChild variant="ghost" size="sm" className="text-xs">
              <Link to="/projects">查看全部项目</Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
