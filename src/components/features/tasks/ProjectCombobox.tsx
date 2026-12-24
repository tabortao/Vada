/**
 * 项目搜索下拉（v2.42.0 / T-3138）
 *
 * 需求：任务台「选择项目」支持输入关键字搜索，也支持直接下拉点选。
 *
 * 行为：
 * - 触发器按钮展示当前项目名（空值显示 placeholder）
 * - 点击触发器打开 Popover：顶部搜索框（自动聚焦）+ 选项列表
 * - 选项列表固定包含「收件箱」（空值），其后为按名称 / 编号子串过滤的项目
 * - 键盘：↑/↓ 移动高亮、Enter 选中、Esc 关闭
 * - 选中后关闭弹层并把焦点交还 `onAfterSelect`（用于回到任务输入框继续打字）
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Folder, Inbox, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import type { Project } from "@/types/project";

interface Props {
  projects: Project[];
  /** "" = 收件箱 */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** 触发器宽度等样式 */
  className?: string;
  /** 触发器 testid */
  testId?: string;
  /** 选中后的回调（弹层关闭后触发） */
  onAfterSelect?: () => void;
  disabled?: boolean;
}

interface Option {
  id: string;
  name: string;
  color?: string | null;
  inbox?: boolean;
}

export function ProjectCombobox({
  projects,
  value,
  onChange,
  placeholder = "选择项目",
  className,
  testId = "project-combobox-trigger",
  onAfterSelect,
  disabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const selectedRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = projects.find((p) => p.id === value) ?? null;

  // 过滤选项：收件箱 + 名称 / 编号匹配的项目
  const options = useMemo<Option[]>(() => {
    const q = query.trim().toLowerCase();
    const list: Option[] = [];
    if (!q || "收件箱".includes(q)) {
      list.push({ id: "", name: "收件箱", inbox: true });
    }
    for (const p of projects) {
      const nameHit = p.name.toLowerCase().includes(q);
      const codeHit = (p.code ?? "").toLowerCase().includes(q);
      if (!q || nameHit || codeHit) {
        list.push({ id: p.id, name: p.name, color: p.color });
      }
    }
    return list;
  }, [projects, query]);

  // 打开时重置搜索词与高亮
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHighlight(0);
  }, [open]);

  // 高亮项超出列表长度时回到首项
  useEffect(() => {
    if (highlight >= options.length) setHighlight(0);
  }, [options.length, highlight]);

  // 自动滚动高亮项到可见区域
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-option-hl="${highlight}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  const choose = (id: string) => {
    selectedRef.current = true;
    onChange(id);
    setOpen(false);
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, Math.max(options.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opt = options[highlight];
      if (opt) choose(opt.id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          data-testid={testId}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            "flex h-9 w-[160px] items-center justify-between gap-1 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-soft ring-offset-background focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {selected ? (
              <>
                <Folder
                  className="h-3.5 w-3.5 flex-shrink-0"
                  style={selected.color ? { color: selected.color } : undefined}
                />
                <span className="truncate">{selected.name}</span>
              </>
            ) : value === "" ? (
              <>
                <Inbox className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
                <span className="truncate">收件箱</span>
              </>
            ) : (
              <span className="truncate text-muted-foreground">{placeholder}</span>
            )}
          </span>
          <ChevronDown className="h-4 w-4 flex-shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-64 p-0"
        data-testid="project-combobox-content"
        onCloseAutoFocus={(e) => {
          // 选中项目后把焦点交还任务输入框（而不是触发器）
          if (selectedRef.current) {
            e.preventDefault();
            selectedRef.current = false;
            onAfterSelect?.();
          }
        }}
      >
        <div className="flex items-center gap-1.5 border-b border-border px-2 py-1.5">
          <Search className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="搜索项目…"
            className="h-6 w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            autoFocus
            data-testid="project-combobox-search"
          />
        </div>
        <div
          ref={listRef}
          role="listbox"
          className="max-h-56 overflow-y-auto p-1"
          data-testid="project-combobox-list"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.id === value;
            return (
              <button
                key={opt.id || "__inbox__"}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => choose(opt.id)}
                data-testid={`project-combobox-option-${opt.id || "inbox"}`}
                data-option-hl={idx}
                className={cn(
                  "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors",
                  idx === highlight ? "bg-secondary" : "hover:bg-secondary/50",
                )}
              >
                {opt.inbox ? (
                  <Inbox className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
                ) : (
                  <Folder
                    className="h-3.5 w-3.5 flex-shrink-0"
                    style={opt.color ? { color: opt.color } : undefined}
                  />
                )}
                <span className="flex-1 truncate">{opt.name}</span>
                {isSelected && <Check className="h-3.5 w-3.5 flex-shrink-0 text-primary" />}
              </button>
            );
          })}
          {options.length === 0 && (
            <div
              className="px-2 py-3 text-center text-[11px] text-muted-foreground"
              data-testid="project-combobox-empty"
            >
              {query.trim() ? "未找到匹配的项目" : "暂无项目，先在「项目」中创建"}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
