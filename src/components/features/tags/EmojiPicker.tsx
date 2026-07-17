/**
 * Emoji 选择器（v2.6.23 T-1078 — 回退到轻量版）
 *
 * 为什么不引入 emoji-mart-react？
 * - emoji-mart@5.6.0 的 npm package `files: ["/dist", "LICENSE"]` **不发 CSS**，
 *   而 emoji-mart-react 强依赖底层 emoji-mart 包的 CSS，npm 安装后无法工作。
 * - emoji-mart 文档要求从 CDN 引用 CSS，但 Tauri 桌面端不适用 CDN。
 * - emoji-mart 完整数据 + 渲染 ≈ 200KB gzip，Vite 按需加载也偏重。
 *
 * 当前实现（T-1076 → T-1078 增强）：
 * - 6 大类（常用 / 表情 / 人物 / 自然 / 食物 / 符号），共 ~80 个 emoji
 * - 搜索框：中文/英文关键字匹配（emoji-tags）
 * - 网格 + 滚动容器：自适应高度
 * - Esc 关闭 + 点击外侧关闭
 * - props 不变：value / onChange(emoji: string) / onClose
 *
 * 后续如果需要完整 emoji 库，可考虑：
 * - 抽离为 lazy import，运行时从 emoji-mart-data 拉取
 * - 或自实现 unicode emoji 索引（轻量、可控）
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { X, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  value?: string | null;
  onChange: (emoji: string) => void;
  onClose: () => void;
}

interface EmojiEntry {
  char: string;
  /** 搜索关键字（中文/英文/短码） */
  keywords: string[];
}

/** 常用 emoji 分类（按使用频率 + 标签场景） */
const EMOJI_CATEGORIES: { id: string; label: string; items: EmojiEntry[] }[] = [
  {
    id: "common",
    label: "常用",
    items: [
      { char: "🏷️", keywords: ["标签", "tag", "label"] },
      { char: "📌", keywords: ["图钉", "pin", "置顶"] },
      { char: "⭐", keywords: ["星", "star", "重要"] },
      { char: "🔥", keywords: ["火", "fire", "hot", "紧急"] },
      { char: "✅", keywords: ["对", "check", "done", "完成"] },
      { char: "❌", keywords: ["错", "x", "wrong", "no"] },
      { char: "⚠️", keywords: ["警告", "warning", "warn"] },
      { char: "💡", keywords: ["灯泡", "idea", "灵感"] },
    ],
  },
  {
    id: "smileys",
    label: "表情",
    items: [
      { char: "😀", keywords: ["笑", "grin", "哈哈"] },
      { char: "😂", keywords: ["哭笑", "joy", "笑哭"] },
      { char: "😊", keywords: ["微笑", "smile"] },
      { char: "😍", keywords: ["心心眼", "love", "love"] },
      { char: "🤔", keywords: ["思考", "think", "考虑"] },
      { char: "😎", keywords: ["墨镜", "cool"] },
      { char: "😭", keywords: ["哭", "cry"] },
      { char: "🥳", keywords: ["庆祝", "party"] },
    ],
  },
  {
    id: "people",
    label: "人物",
    items: [
      { char: "👤", keywords: ["人", "person", "用户"] },
      { char: "👥", keywords: ["组", "group", "团队"] },
      { char: "👨", keywords: ["男", "man"] },
      { char: "👩", keywords: ["女", "woman"] },
      { char: "🧑‍💻", keywords: ["程序员", "coder", "dev"] },
      { char: "🧑‍🎨", keywords: ["设计", "designer"] },
      { char: "🧑‍🔧", keywords: ["维修", "fix"] },
      { char: "👶", keywords: ["宝宝", "baby"] },
    ],
  },
  {
    id: "nature",
    label: "自然",
    items: [
      { char: "🌲", keywords: ["树", "tree"] },
      { char: "🌸", keywords: ["花", "flower", "樱花"] },
      { char: "🌞", keywords: ["太阳", "sun"] },
      { char: "🌙", keywords: ["月亮", "moon"] },
      { char: "⭐", keywords: ["星", "star"] },
      { char: "🌈", keywords: ["彩虹", "rainbow"] },
      { char: "❄️", keywords: ["雪", "snow", "cold"] },
      { char: "🌊", keywords: ["海", "wave", "ocean"] },
    ],
  },
  {
    id: "food",
    label: "食物",
    items: [
      { char: "🍎", keywords: ["苹果", "apple"] },
      { char: "🍕", keywords: ["披萨", "pizza"] },
      { char: "🍔", keywords: ["汉堡", "burger"] },
      { char: "🍰", keywords: ["蛋糕", "cake"] },
      { char: "☕", keywords: ["咖啡", "coffee"] },
      { char: "🍵", keywords: ["茶", "tea"] },
      { char: "🍺", keywords: ["啤酒", "beer"] },
      { char: "🍷", keywords: ["红酒", "wine"] },
    ],
  },
  {
    id: "symbols",
    label: "符号",
    items: [
      { char: "❤️", keywords: ["红心", "heart", "love"] },
      { char: "💯", keywords: ["100", "百", "满分"] },
      { char: "🎉", keywords: ["庆祝", "tada", "party"] },
      { char: "🚀", keywords: ["火箭", "rocket", "launch"] },
      { char: "⚡", keywords: ["闪电", "lightning", "快"] },
      { char: "🔑", keywords: ["钥匙", "key"] },
      { char: "🔒", keywords: ["锁", "lock", "安全"] },
      { char: "📁", keywords: ["文件夹", "folder"] },
    ],
  },
];

/** 扁平化所有 emoji 供搜索 */
const ALL_EMOJIS: EmojiEntry[] = EMOJI_CATEGORIES.flatMap((c) => c.items);

export function EmojiPicker({ value, onChange, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>(EMOJI_CATEGORIES[0].id);

  // Esc 关闭
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 点击外侧关闭
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    setTimeout(() => window.addEventListener("mousedown", onDown), 0);
    return () => window.removeEventListener("mousedown", onDown);
  }, [onClose]);

  // 搜索时：合并所有分类，命中关键字的优先；空 query 时按当前分类
  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
      return cat?.items ?? [];
    }
    return ALL_EMOJIS.filter(
      (e) =>
        e.char.includes(q) ||
        e.keywords.some((k) => k.toLowerCase().includes(q)),
    );
  }, [query, activeCategory]);

  return (
    <div
      ref={ref}
      className="absolute z-50 flex w-80 flex-col rounded-md border border-border bg-popover p-2 shadow-md"
      data-testid="emoji-picker"
    >
      {/* 顶部：当前选择 + 关闭 */}
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] text-muted-foreground">
          {value ? `当前：${value}` : "未选择"}
        </span>
        <Button
          size="icon"
          variant="ghost"
          onClick={onClose}
          className="h-6 w-6"
          data-testid="emoji-picker-close"
          aria-label="关闭"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* 搜索框 */}
      <div className="relative mb-1">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索 emoji 或中文..."
          className="h-7 w-full rounded border border-input bg-background pl-7 pr-2 text-xs outline-none focus:ring-1 focus:ring-ring"
          data-testid="emoji-picker-search"
        />
      </div>

      {/* 分类 tab（仅非搜索时显示） */}
      {!query.trim() && (
        <div className="mb-1 flex flex-wrap gap-1 border-b border-border pb-1">
          {EMOJI_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCategory(c.id)}
              className={
                "rounded px-2 py-0.5 text-[10px] " +
                (activeCategory === c.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent")
              }
              data-testid={`emoji-tab-${c.id}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {/* emoji 网格 */}
      <div
        className="grid max-h-56 grid-cols-8 gap-1 overflow-y-auto p-1"
        data-testid="emoji-picker-grid"
      >
        {visibleItems.length === 0 ? (
          <div className="col-span-8 py-4 text-center text-[10px] text-muted-foreground">
            没找到匹配的 emoji
          </div>
        ) : (
          visibleItems.map((e) => (
            <button
              key={e.char}
              type="button"
              onClick={() => {
                onChange(e.char);
                onClose();
              }}
              className="flex h-7 w-7 items-center justify-center rounded text-base hover:bg-accent"
              data-testid={`emoji-option-${e.char}`}
              title={e.keywords.join(", ")}
            >
              {e.char}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
