/**
 * 任务状态管理卡片（T-1071，v2.6.20 / v2.7.10 拆分）
 *
 * - 列出所有 task_statuses
 * - 点「管理」按钮 → 打开 StatusManageDialog
 * - 每行预览：色点 + emoji/lucide + label + kind 标签
 *
 * v2.7.10：从 src/routes/Settings.tsx 拆出独立文件，行为完全保留。
 *          入口：src/components/features/settings/index.ts 统一导出。
 */
import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ListChecks, Settings2 } from "lucide-react";
import { useTaskStatuses } from "@/hooks/useTaskStatuses";
import { StatusManageDialog } from "@/components/features/tasks/StatusManageDialog";

export function TaskStatusSection() {
  const [open, setOpen] = useState(false);
  const { data: statuses = [] } = useTaskStatuses();
  const sorted = useMemo(
    () => statuses.slice().sort((a, b) => a.sort_order - b.sort_order),
    [statuses],
  );

  return (
    <Card data-testid="settings-task-status-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-primary" />
          任务状态
        </CardTitle>
        <CardDescription>
          自定义任务的状态名称、图标、颜色与类型（进行中 / 已完成 / 已取消）
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-2">
          {sorted.length === 0 ? (
            <span className="text-xs text-muted-foreground">加载中…</span>
          ) : (
            sorted.map((s) => {
              const emoji = s.icon && !s.icon.startsWith("lucide:") ? s.icon : null;
              return (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs"
                  data-testid={`settings-status-preview-${s.value}`}
                >
                  {emoji ? (
                    <span className="text-sm leading-none">{emoji}</span>
                  ) : (
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: s.color }}
                    />
                  )}
                  <span className="font-medium">{s.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">({s.value})</span>
                </span>
              );
            })
          )}
          <div className="ml-auto">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpen(true)}
              data-testid="settings-task-status-manage"
            >
              <Settings2 className="mr-1 h-3.5 w-3.5" />
              管理
            </Button>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          系统内置 5 个默认状态（进行中 / 短期 / 长期 / 已完成 / 已取消），可改显示名 / 颜色 / 图标，不可删除。
          可添加自定义状态作为子类（例如「阻塞」「等待中」等）。
        </p>
      </CardContent>
      <StatusManageDialog open={open} onOpenChange={setOpen} />
    </Card>
  );
}
