/**
 * TimelinePager 时间轴分页条（v2.30.2）
 *
 * 显示「第 x-y 条 / 共 n 条」、上一页 / 下一页、页码与每页数量选择。
 *
 * v2.30.7：`shrink-0` 保证在时间轴的纵向 flex 布局里始终贴底、不被表格滚动区挤压。
 */
import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  from: number;
  to: number;
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

const PAGE_SIZE_OPTIONS = [20, 50, 100];

export function TimelinePager({
  from,
  to,
  total,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: Props) {
  return (
    <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
      <span data-testid="timeline-range">
        第 {from}-{to} 条 / 共 {total} 条
      </span>
      <button
        type="button"
        aria-label="上一页"
        data-testid="timeline-prev"
        disabled={page <= 1}
        onClick={() => onPageChange(Math.max(1, page - 1))}
        className="rounded border border-border p-1 hover:bg-secondary disabled:opacity-40"
      >
        <ChevronLeft className="h-3 w-3" />
      </button>
      <span data-testid="timeline-page">
        第 {page} / {totalPages} 页
      </span>
      <button
        type="button"
        aria-label="下一页"
        data-testid="timeline-next"
        disabled={page >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        className="rounded border border-border p-1 hover:bg-secondary disabled:opacity-40"
      >
        <ChevronRight className="h-3 w-3" />
      </button>
      <select
        value={pageSize}
        data-testid="timeline-page-size"
        aria-label="每页数量"
        onChange={(e) => onPageSizeChange(Number(e.target.value))}
        className="h-7 rounded border border-border bg-background px-1 text-xs"
      >
        {PAGE_SIZE_OPTIONS.map((n) => (
          <option key={n} value={n}>
            {n} 条/页
          </option>
        ))}
      </select>
    </div>
  );
}
