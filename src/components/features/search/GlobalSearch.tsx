/**
 * 全局搜索模态（Cmd+K / Ctrl+K 触发）
 *
 * - 在内存中搜索 projects / tasks / attachments（不命中数据库）
 * - 结果按类型分组，每组限 5-8 条
 * - 点击结果：项目 / 任务 → navigate；附件 → 调用 onOpenAttachment 回调（外部决定动作）
 * - 上下方向键切换选中项，Enter 触发
 * - ESC 关闭
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, Folder, ListChecks, Paperclip, CornerDownLeft } from "lucide-react";
import { globalSearch, type SearchResult } from "@/lib/search";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { useAttachmentList } from "@/hooks/useAttachments";

interface Props {
  open: boolean;
  onClose: () => void;
  projects: { id: string; name: string }[];
  tasks: { id: string; title: string; project_id: string | null; description: string | null }[];
}

/** 扁平化的搜索结果（带键盘导航索引），用于 ↑↓ / Enter 选中 */
type FlatResult = SearchResult & { flatIndex: number };

export function GlobalSearch({ open, onClose, projects, tasks }: Props) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  // v2.2.9：按需加载附件数据（仅搜索弹窗打开时拉取），避免 AppShell 整树重渲染
  const { data: attachments = [] } = useAttachmentList();

  // 重新打开时重置
  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      // 下一个 tick 聚焦
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const results = useMemo(() => {
    return globalSearch({
      query,
      projects: projects as any,
      tasks: tasks as any,
      attachments: attachments as any,
    });
  }, [query, projects, tasks, attachments]);

  // 扁平化结果，用于键盘导航
  const flat: FlatResult[] = useMemo(() => {
    const arr: FlatResult[] = [];
    let i = 0;
    for (const p of results.projects) arr.push({ ...p, flatIndex: i++ });
    for (const t of results.tasks) arr.push({ ...t, flatIndex: i++ });
    for (const a of results.attachments) arr.push({ ...a, flatIndex: i++ });
    return arr;
  }, [results]);

  // 防止 activeIdx 越界
  useEffect(() => {
    if (activeIdx >= flat.length) setActiveIdx(0);
  }, [flat.length, activeIdx]);

  // 选中项：处理跳转
  function handleSelect(r: SearchResult) {
    if (r.kind === "project") {
      navigate(`/projects/${r.id}`);
    } else if (r.kind === "task") {
      // 跳转到任务台（点击会通过 onOpenDetail 展开详情面板）
      // 但 modal 关闭后无法直接传 id，简化：跳转到任务台 view=all，依赖下次点击展开
      navigate("/tasks?view=all");
    } else {
      // 附件：当前阶段不直接预览（需要 viewer），仅关闭
    }
    onClose();
  }

  // 键盘事件
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, Math.max(0, flat.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const r = flat[activeIdx];
      if (r) handleSelect(r);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  if (!open) return null;

  const hasResults = flat.length > 0;
  const hasQuery = query.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-background/60 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
      data-testid="global-search-overlay"
    >
      <div
        className="flex w-[min(640px,92vw)] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        data-testid="global-search-modal"
        role="dialog"
        aria-label="全局搜索"
      >
        {/* 输入区 */}
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="搜索项目 / 任务 / 附件…"
            className="h-11 flex-1 border-0 bg-transparent text-sm focus-visible:ring-0"
            data-testid="global-search-input"
          />
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            ESC
          </kbd>
          <button
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-secondary/60"
            title="关闭"
            data-testid="global-search-close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 结果区 */}
        <div className="max-h-[60vh] overflow-y-auto p-2" data-testid="global-search-results">
          {!hasQuery ? (
            <div className="px-2 py-8 text-center text-xs text-muted-foreground" data-testid="global-search-empty-tip">
              输入关键词搜索项目、任务或附件
            </div>
          ) : !hasResults ? (
            <div className="px-2 py-8 text-center text-xs text-muted-foreground" data-testid="global-search-no-results">
              没有匹配「{query}」的结果
            </div>
          ) : (
            <>
              {results.projects.length > 0 && (
                <ResultGroup
                  icon={<Folder className="h-3 w-3" />}
                  label="项目"
                  flat={flat}
                  items={results.projects}
                  activeIdx={activeIdx}
                  onSelect={handleSelect}
                />
              )}
              {results.tasks.length > 0 && (
                <ResultGroup
                  icon={<ListChecks className="h-3 w-3" />}
                  label="任务"
                  flat={flat}
                  items={results.tasks}
                  activeIdx={activeIdx}
                  onSelect={handleSelect}
                />
              )}
              {results.attachments.length > 0 && (
                <ResultGroup
                  icon={<Paperclip className="h-3 w-3" />}
                  label="附件"
                  flat={flat}
                  items={results.attachments}
                  activeIdx={activeIdx}
                  onSelect={handleSelect}
                />
              )}
            </>
          )}
        </div>

        {/* 底部提示 */}
        {hasResults && (
          <div className="flex items-center gap-3 border-t border-border bg-muted/30 px-3 py-1.5 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-2.5 w-2.5" /> 打开
            </span>
            <span>↑↓ 切换</span>
            <span className="ml-auto">共 {flat.length} 条</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ResultGroup({
  icon,
  label,
  items,
  flat,
  activeIdx,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  items: SearchResult[];
  flat: FlatResult[];
  activeIdx: number;
  onSelect: (r: SearchResult) => void;
}) {
  return (
    <div className="mb-1">
      <div className="flex items-center gap-1 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
        <span className="ml-1 text-[9px]">{items.length}</span>
      </div>
      <div className="space-y-0.5">
        {items.map((item) => {
          const flatIdx = flat.findIndex((f) => f.id === item.id && f.kind === item.kind);
          const isActive = flatIdx === activeIdx;
          return (
            <button
              key={`${item.kind}-${item.id}`}
              onClick={() => onSelect(item)}
              onMouseEnter={() => {
                // 同步 active，便于 hover 即切换
                // 不修改 activeIdx 会导致方向键起点不准；只读视觉提示
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                isActive ? "bg-primary/10 text-foreground" : "text-foreground/80 hover:bg-secondary/40",
              )}
              data-testid={`global-search-result-${item.kind}-${item.id}`}
              data-active={isActive}
            >
              <span className="flex-1 truncate">
                {item.kind === "project"
                  ? (item as any).project.name
                  : item.kind === "task"
                  ? (item as any).task.title
                  : (item as any).attachment.file_name}
              </span>
              <span className="truncate text-[10px] text-muted-foreground">{item.subtitle}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
