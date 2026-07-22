/**
 * SkillCommandPalette 组件（v2.11.5 T-3012）
 *
 * **目的**：在 AI 助理输入框中输入 `/` 时弹出命令面板（类似 Trae IDE），
 * 让用户快速选择已安装的技能（trigger），点击或回车后插入到输入框。
 *
 * **触发条件**：
 * - 输入框中最后一个 `/` 之前是空白或开头（避免匹配 URL 中的 `/`）
 * - `/` 之后到光标之间无空白（query 状态）
 *
 * **UI 行为**：
 * - 位置：绝对定位，固定在输入栏上方
 * - 列表：仅显示 enabled 的 skill + 按 trigger/name/description 模糊匹配 query
 * - 键盘：↑↓ 选择 / Enter 插入 / Esc 关闭
 * - 点击：插入
 *
 * **与 Popover 的差异**：
 * - Popover 需要 anchor + 复杂的 position 计算
 * - 这里直接用 absolute 定位，固定在输入栏上方 8px，更符合 IDE 风格
 */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Zap, ChevronUp, ChevronDown } from "lucide-react";
import { call } from "@/lib/tauri";
import { cn } from "@/lib/cn";
import type { SkillMeta } from "@/types/ai";

interface SkillCommandPaletteProps {
  /** 当前输入框文本 */
  input: string;
  /** 选中后用 trigger 替换 `/xxx` 段 */
  onSelect: (trigger: string) => void;
  /** 关闭回调（Esc / 点击外部） */
  onClose: () => void;
}

/**
 * 解析输入框文本，提取当前 `/query` 状态
 *
 * 返回 null 表示当前不处于「命令模式」（不显示面板）
 * 返回 { start, query, replaceEnd } 表示 `/` 在 text[start]，query 为其后的字符串（直到光标）
 */
function parseSlashState(text: string): { start: number; query: string } | null {
  // 找最后一个 `/`
  const lastSlash = text.lastIndexOf("/");
  if (lastSlash < 0) return null;

  // `/` 之前必须是空白或开头（避免匹配 URL / 路径）
  if (lastSlash > 0) {
    const prev = text[lastSlash - 1];
    if (/\S/.test(prev)) return null;
  }

  // `/` 之后到末尾的子串不能有空白（否则 query 已结束）
  const after = text.slice(lastSlash + 1);
  if (/\s/.test(after)) return null;

  return { start: lastSlash, query: after };
}

export function SkillCommandPalette({ input, onSelect, onClose }: SkillCommandPaletteProps) {
  const slash = parseSlashState(input);
  const query = slash?.query ?? "";

  // 拉取 skill 列表（每 30s 刷新一次即可，技能是文件系统的，操作不频繁）
  const { data: skills = [], isLoading } = useQuery({
    queryKey: ["ai-skill-list"],
    queryFn: () => call<SkillMeta[]>("ai_skill_list"),
    staleTime: 30_000,
  });

  // 仅显示 enabled + 触发词匹配
  const filtered = skills.filter((s) => {
    if (!s.enabled) return false;
    if (!query) return true; // 刚输入 `/`，显示所有
    const q = query.toLowerCase();
    return (
      s.trigger.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
    );
  });

  const [activeIdx, setActiveIdx] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  // query 变化时重置 activeIdx
  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  // 滚动到 active 项
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-skill-idx="${activeIdx}"]`);
    if (el && "scrollIntoView" in el) {
      (el as HTMLElement).scrollIntoView({ block: "nearest" });
    }
  }, [activeIdx]);

  // 键盘事件：↑↓ / Enter / Esc
  useEffect(() => {
    if (!slash) return;
    const onKey = (e: KeyboardEvent) => {
      if (filtered.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % filtered.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
      } else if (e.key === "Enter") {
        // Enter 由 handleKeyDown 拦截（用于发送），所以这里不处理
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [slash, filtered, activeIdx, onClose]);

  // 关闭条件
  if (!slash) return null;
  if (filtered.length === 0) {
    return (
      <div
        data-testid="ai-skill-palette-empty"
        className="absolute bottom-full left-0 right-0 mb-1 mx-2 rounded-md border border-border bg-popover p-3 text-center text-xs text-muted-foreground shadow-lg"
      >
        {isLoading ? "加载技能中…" : "没有匹配的技能"}
      </div>
    );
  }

  return (
    <div
      data-testid="ai-skill-palette"
      className="absolute bottom-full left-0 right-0 mb-1 mx-2 z-50 max-h-[280px] overflow-y-auto rounded-md border border-border bg-popover shadow-lg"
      ref={listRef}
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-[10px] text-muted-foreground">
        <div className="flex items-center gap-1">
          <Zap className="h-3 w-3 text-accent" />
          <span>技能命令面板</span>
        </div>
        <div className="flex items-center gap-2">
          <span>↑↓ 选择</span>
          <span>·</span>
          <span>Enter 插入</span>
          <span>·</span>
          <span>Esc 关闭</span>
        </div>
      </div>
      <div className="p-1">
        {filtered.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            data-skill-idx={idx}
            data-testid={`ai-skill-item-${s.id}`}
            onClick={() => onSelect(s.trigger)}
            className={cn(
              "flex w-full items-start gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors",
              idx === activeIdx ? "bg-secondary text-secondary-foreground" : "hover:bg-muted",
            )}
          >
            <Zap
              className={cn(
                "mt-0.5 h-3.5 w-3.5 flex-shrink-0",
                idx === activeIdx ? "text-primary" : "text-accent",
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-semibold text-primary">{s.trigger}</span>
                <span className="font-medium text-foreground">{s.name}</span>
                {s.is_system && (
                  <span className="rounded bg-muted px-1 text-[9px] text-muted-foreground">系统</span>
                )}
              </div>
              {s.description && (
                <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">
                  {s.description}
                </p>
              )}
            </div>
            {idx === activeIdx && (
              <ChevronDown className="mt-1 h-3 w-3 flex-shrink-0 text-muted-foreground" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
