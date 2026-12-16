import { useMemo, useState } from "react";

import { Search, Hash, Plus } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Placeholder } from "@/types/report";

interface PlaceholderPickerProps {
  /** 可用占位符列表 */
  placeholders: Placeholder[];
  /** 点击占位符回调：把 `{{key}}` 插入到当前光标位置或追加到末尾 */
  onInsert: (key: string) => void;
}

/**
 * 占位符面板（报告编辑器侧栏）
 *
 * - 按 category 分组
 * - 顶部可搜索（按 key 模糊匹配）
 * - 点击占位符 → 调用 onInsert 插入 `{{key}}`
 */
export function PlaceholderPicker({ placeholders, onInsert }: PlaceholderPickerProps) {
  const [keyword, setKeyword] = useState("");

  const grouped = useMemo(() => {
    const filtered = keyword.trim()
      ? placeholders.filter((p) => p.key.includes(keyword.trim()))
      : placeholders;
    const map = new Map<string, Placeholder[]>();
    for (const p of filtered) {
      const arr = map.get(p.category) ?? [];
      arr.push(p);
      map.set(p.category, arr);
    }
    return Array.from(map.entries());
  }, [placeholders, keyword]);

  return (
    <div className="flex h-full flex-col gap-2" data-testid="placeholder-picker">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
        <Hash className="h-3.5 w-3.5" />
        占位符面板（{placeholders.length}）
      </div>
      <div className="relative">
        <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索占位符 key"
          className="h-7 pl-7 text-xs"
          data-testid="placeholder-search"
        />
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto pr-1" data-testid="placeholder-groups">
        {grouped.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-muted-foreground">无匹配占位符</p>
        ) : (
          grouped.map(([cat, items]) => (
            <div key={cat} className="space-y-1" data-testid={`placeholder-group-${cat}`}>
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {cat}
              </p>
              <div className="flex flex-wrap gap-1">
                {items.map((p) => (
                  <Button
                    key={p.key}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 px-1.5 font-mono text-[10px]"
                    onClick={() => onInsert(p.key)}
                    data-testid={`placeholder-${p.key}`}
                    title={p.label}
                  >
                    <Plus className="mr-0.5 h-2.5 w-2.5" />
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
