import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useReportList } from "@/hooks/useReports";
import { useProjects } from "@/hooks/useProjects";
import {
  REPORT_STATUS_LABELS,
  REPORT_TYPE_LABELS,
  type ProjectScope,
  type Report,
  type ReportStatus,
  type ReportType,
} from "@/types/report";
import { Clock, History, Search } from "lucide-react";
import { formatDateTime } from "@/lib/format";

interface ReportHistoryPanelProps {
  /** 当前选中的项目范围（决定拉哪个 scope 的历史） */
  scope: ProjectScope;
  /** 选中报告回调 */
  onSelect: (r: Report) => void;
  /** 当前选中的报告 ID（用于高亮） */
  selectedId?: string | null;
  /**
   * v2.5.3 / T-1036：报告类型强制过滤（外层 Tab 传入）
   *
   * - 传值时：filter 强制带 `report_type`，类型过滤下拉隐藏（外层 Tab 已控制）
   * - 不传：维持原有行为，向后兼容（如项目详情页等场景可能用）
   */
  reportType?: ReportType;
}

/**
 * 历史报告列表面板（v2.5.0 / T-1029 → v2.5.7 / T-1044 编辑风重写）
 *
 * **高度适配**：
 * - 旧版用 `max-h-[calc(100vh-360px)]` 魔数（窗口宽度变化 / TopBar 高度变化时
 *   全错位）
 * - 新版：Card 用 `flex flex-col h-full`，内层 ScrollArea 用 `flex-1` 接管
 *   滚动 —— 父容器多高就多高
 *
 * **视觉设计**：编辑杂志「目录」感
 * - CardHeader 固定（搜索 + 类型 + 状态过滤）
 * - 历史项用 `.vada-history-item` 自定义类（hover 边框高亮 + 选中态左侧细条）
 * - 状态徽章用 `.vada-status-chip` 编辑感徽章
 *
 * **保留行为**（向后兼容）：
 * - 所有 data-testid 保持原样
 * - 报告类型过滤由外层 Tab 控制（`reportType` prop 传入时隐藏类型下拉）
 * - 搜索匹配 title / type / project_name
 *
 * @example
 * <ReportHistoryPanel scope={scope} onSelect={setSelected} selectedId={sel} />
 */
export function ReportHistoryPanel({
  scope,
  onSelect,
  selectedId,
  reportType,
}: ReportHistoryPanelProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<ReportType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<ReportStatus | "all">("all");

  // 拉历史列表（按 scope 过滤）
  // v2.5.3 / T-1036：reportType 强制覆盖（外层 Tab 控制）
  const filter = useMemo(() => {
    const f: Record<string, unknown> = { limit: 100 };
    if (scope.kind === "project") f.project_id = scope.project_id;
    // v2.5.3 / T-1036：外层 Tab 传入时强制覆盖 typeFilter
    if (reportType) {
      f.report_type = reportType;
    } else if (typeFilter !== "all") {
      f.report_type = typeFilter;
    }
    if (statusFilter !== "all") f.status = statusFilter;
    return f;
  }, [scope, typeFilter, statusFilter, reportType]);

  const { data: list = [], isLoading } = useReportList(filter);
  const { data: projects = [] } = useProjects();

  // 客户端搜索过滤（按 title / 项目名模糊匹配）
  const filtered = useMemo(() => {
    if (!query.trim()) return list;
    const q = query.toLowerCase();
    return list.filter((r) => {
      if ((r.title ?? "").toLowerCase().includes(q)) return true;
      if ((r.report_type ?? "").toLowerCase().includes(q)) return true;
      const proj = projects.find((p) => p.id === r.project_id);
      if (proj && proj.name.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [list, query, projects]);

  return (
    <Card
      className="vada-report-spine flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="report-history-panel"
    >
      {/* 固定头部：搜索 + 类型 + 状态过滤 */}
      <CardContent className="space-y-2.5 p-3 pb-2">
        {/* 编辑感小标题 */}
        <div className="flex items-center justify-between">
          <span className="vada-report-subtitle">目录 · Index</span>
          <span
            className="text-[10px] tabular-nums text-muted-foreground/70"
            data-testid="history-count"
          >
            {filtered.length} 份
          </span>
        </div>
        {/* 搜索框 */}
        <div className="relative">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索标题 / 类型 / 项目…"
            className="h-7 pl-7 text-[11px]"
            data-testid="history-search"
          />
        </div>

        {/* 类型 + 状态过滤 */}
        <div className="flex items-center gap-2">
          {/* v2.5.3 / T-1036：外层 Tab 传入 reportType 时隐藏类型下拉（外层 Tab 已控制） */}
          {reportType ? null : (
            <Select
              value={typeFilter}
              onValueChange={(v) => setTypeFilter(v as ReportType | "all")}
            >
              <SelectTrigger
                className="h-7 flex-1 text-[11px]"
                data-testid="history-type-filter"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                {(["weekly", "monthly", "yearly", "adhoc", "risk"] as const).map(
                  (t) => (
                    <SelectItem key={t} value={t}>
                      {REPORT_TYPE_LABELS[t] ?? t}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          )}
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as ReportStatus | "all")}
          >
            <SelectTrigger
              className="h-7 flex-1 text-[11px]"
              data-testid="history-status-filter"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="draft">草稿</SelectItem>
              <SelectItem value="final">已定稿</SelectItem>
              <SelectItem value="archived">已归档</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>

      {/* 可滚动列表 — 接管剩余高度 */}
      <ScrollArea className="min-h-0 flex-1 px-1.5">
        <div className="space-y-1 px-1.5 pb-3">
          {isLoading ? (
            <p className="py-8 text-center text-[11px] text-muted-foreground">
              加载中…
            </p>
          ) : filtered.length === 0 ? (
            <div
              className="flex flex-col items-center gap-1 py-8 text-[11px] text-muted-foreground"
              data-testid="history-empty"
            >
              <History className="h-6 w-6 opacity-40" />
              <span>暂无报告</span>
            </div>
          ) : (
            filtered.map((r) => {
              const isSel = r.id === selectedId;
              const proj = projects.find((p) => p.id === r.project_id);
              const status = r.status ?? "draft";
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelect(r)}
                  data-testid={`history-item-${r.id}`}
                  data-selected={isSel ? "true" : "false"}
                  className="vada-history-item"
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className="truncate font-medium text-foreground tabular-nums"
                      style={{ fontFamily: "var(--font-serif)" }}
                    >
                      {r.title ??
                        `${REPORT_TYPE_LABELS[r.report_type] ?? r.report_type}（${r.period_start} ~ ${r.period_end}）`}
                    </span>
                    {r.status ? (
                      <span
                        className="vada-status-chip shrink-0"
                        data-status={status}
                        data-testid={`history-status-${r.id}`}
                      >
                        {REPORT_STATUS_LABELS[status] ?? status}
                      </span>
                    ) : null}
                  </div>
                  {/* v2.41.0：去掉第二行重复日期区间，改为更新时间 + 元信息 */}
                  <div className="flex w-full items-center gap-1.5 text-[10px] text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="h-2.5 w-2.5" />
                      更新 {formatDateTime(r.updated_at ?? r.generated_at)}
                    </span>
                    {proj ? <span className="truncate">· {proj.name}</span> : null}
                    {r.ai_polished ? (
                      <Badge
                        variant="outline"
                        className="ml-auto h-4 border-primary/30 px-1 py-0 text-[9px] font-normal text-primary"
                      >
                        AI
                      </Badge>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </ScrollArea>
    </Card>
  );
}
