/**
 * Emoji 选择器（v2.6.23 T-1078 — 第四次迭代）
 *
 * 为什么不引入 emoji-mart-react？
 * - emoji-mart@5.6.0 的 npm package `files: ["/dist", "LICENSE"]` **不发 CSS**，
 *   而 emoji-mart-react 强依赖底层 emoji-mart 包的 CSS，npm 安装后无法工作。
 * - emoji-mart 文档要求从 CDN 引用 CSS，但 Tauri 桌面端不适用 CDN。
 * - emoji-mart 完整数据 + 渲染 ≈ 200KB gzip，Vite 按需加载也偏重。
 *
 * v2.6.23 T-1078 用户反馈修复：
 * - **#3a 修复"点击出现两个图标"**：根本原因是 **ZWJ 复合 emoji**（如 `🧑‍🍳` =
 *   `🧑` + U+200D + `🍳`）在 Windows webview 字体不支持 ZWJ 序列，会被渲染为
 *   两个独立 emoji（`🧑🍳`）。
 *   → 移除所有 ZWJ 复合 emoji，统一改为**单 codepoint emoji**（如 `🧑‍🍳` → `🍳`）
 * - **#3b 扩充数量**：分类 6 → 9，每个分类 18 → 24，共 ~216 个
 *
 * v2.6.23 T-1078 之前的迭代（用户反馈 #3）：
 * - **emoji 数量**：每个分类 8 → 18 个（共 ~108 个），覆盖更多使用场景
 * - **key 冲突修复**：之前 ⭐ 在 common + nature 同时存在，key 重复导致双触发
 *   → 现在用 `catId-char` 形式作 key，同时在 ALL_EMOJIS 去重
 * - **搜索结果去重**：用 `Set<char>` 保证每个 emoji 只出现一次
 *
 * 当前实现（T-1076 → T-1078 第四次迭代）：
 * - 9 大类（常用 / 表情 / 人物 / 自然 / 食物 / 符号 / 活动 / 物体 / 旅行），共 ~216 个
 * - 搜索框：中文/英文关键字匹配
 * - 网格 + 滚动容器：自适应高度
 * - Esc 关闭 + 点击外侧关闭
 * - props 不变：value / onChange(emoji: string) / onClose
 *
 * ⚠️ emoji 兼容性注意事项（Windows Tauri 字体）：
 * - ✅ 单 codepoint emoji：🏷️ ⭐ 🔥 ✅ ❌ ⚠️ 💡（用 VS16 形式如 U+FE0F，已稳定支持）
 * - ❌ ZWJ 复合 emoji：🧑‍💻 🧑‍🎨 🧑‍🍳 🧑‍🚀 🧑‍🔧 🧑‍🎤 👨‍💼 👩‍🏫 👨‍🍳 🏳️‍🌈
 *   → 改用单 codepoint：💻 🎨 🍳 🚀 🔧 🎤 💼 📚 🧭 🌈
 * - 后续如果想支持 ZWJ 复合 emoji，需要在 Tauri 端打包 Noto Color Emoji 字体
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

/**
 * 9 大类 emoji 分类（v2.6.23 T-1078 第四次迭代，扩充到 9 类 × ~24 个）
 *
 * ⚠️ 所有 emoji 必须为**单 codepoint**（或带 VS16 `\uFE0F` 的稳定形式），
 *    避免 ZWJ (U+200D) 复合序列在 Windows webview 渲染成多个独立 emoji。
 */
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
      { char: "🎯", keywords: ["目标", "target", "靶"] },
      { char: "📅", keywords: ["日历", "date", "日程"] },
      { char: "⏰", keywords: ["闹钟", "alarm", "提醒"] },
      { char: "🚀", keywords: ["火箭", "rocket", "launch"] },
      { char: "🎉", keywords: ["庆祝", "tada", "party"] },
      { char: "💎", keywords: ["钻石", "diamond", "宝石"] },
      { char: "🏆", keywords: ["奖杯", "trophy", "冠军"] },
      { char: "🎁", keywords: ["礼物", "gift", "奖励"] },
      { char: "📢", keywords: ["喇叭", "megaphone", "公告"] },
      { char: "🔔", keywords: ["铃", "bell", "通知"] },
      { char: "💬", keywords: ["对话", "speech", "留言"] },
      { char: "👍", keywords: ["赞", "thumbs", "good"] },
      { char: "👎", keywords: ["踩", "thumbs-down", "bad"] },
      { char: "🆕", keywords: ["新", "new", "最新"] },
      { char: "🆗", keywords: ["好", "ok", "确认"] },
      { char: "🈲", keywords: ["禁", "no", "禁止"] },
    ],
  },
  {
    id: "smileys",
    label: "表情",
    items: [
      { char: "😀", keywords: ["笑", "grin", "哈哈"] },
      { char: "😃", keywords: ["开心", "smile", "高兴"] },
      { char: "😄", keywords: ["笑眼", "laugh"] },
      { char: "😂", keywords: ["哭笑", "joy", "笑哭"] },
      { char: "😊", keywords: ["微笑", "smile"] },
      { char: "🥰", keywords: ["爱心", "love", "喜欢"] },
      { char: "😍", keywords: ["心心眼", "love"] },
      { char: "🤔", keywords: ["思考", "think", "考虑"] },
      { char: "😎", keywords: ["墨镜", "cool"] },
      { char: "😭", keywords: ["哭", "cry"] },
      { char: "🥳", keywords: ["庆祝", "party"] },
      { char: "😴", keywords: ["睡", "sleep", "累"] },
      { char: "🤯", keywords: ["炸", "mind-blown", "震惊"] },
      { char: "🥺", keywords: ["可怜", "pleading", "求"] },
      { char: "😡", keywords: ["怒", "angry"] },
      { char: "😱", keywords: ["尖叫", "scream"] },
      { char: "🤩", keywords: ["星星眼", "star-struck"] },
      { char: "🙃", keywords: ["反转", "upside-down"] },
      { char: "😇", keywords: ["天使", "angel"] },
      { char: "🤗", keywords: ["拥抱", "hug"] },
      { char: "😏", keywords: ["得意", "smirk"] },
      { char: "😪", keywords: ["困", "sleepy"] },
      { char: "🥲", keywords: ["含泪笑", "smile-tear"] },
      { char: "🤤", keywords: ["馋", "drool"] },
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
      { char: "👶", keywords: ["宝宝", "baby"] },
      { char: "👴", keywords: ["老", "old"] },
      { char: "👮", keywords: ["警察", "police"] },
      { char: "🕵️", keywords: ["侦探", "detective"] },
      { char: "💂", keywords: ["卫兵", "guard"] },
      { char: "👷", keywords: ["工人", "worker"] },
      { char: "🤴", keywords: ["王子", "prince"] },
      { char: "👸", keywords: ["公主", "princess"] },
      { char: "👳", keywords: ["头巾", "turban"] },
      { char: "👲", keywords: ["瓜皮帽", "cap"] },
      { char: "🧕", keywords: ["头巾", "hijab"] },
      { char: "🤝", keywords: ["握手", "handshake", "合作"] },
      { char: "👋", keywords: ["挥手", "wave", "hi"] },
      { char: "👏", keywords: ["鼓掌", "clap", "棒"] },
      { char: "💪", keywords: ["肌肉", "muscle", "加油"] },
      { char: "✌️", keywords: ["胜利", "peace", "v"] },
      { char: "👌", keywords: ["好", "ok-hand"] },
      { char: "✊", keywords: ["拳", "fist", "加油"] },
      { char: "👀", keywords: ["眼睛", "eyes", "看"] },
      { char: "👂", keywords: ["耳朵", "ear"] },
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
      { char: "🌈", keywords: ["彩虹", "rainbow"] },
      { char: "❄️", keywords: ["雪", "snow", "cold"] },
      { char: "🌊", keywords: ["海", "wave", "ocean"] },
      { char: "🍀", keywords: ["幸运草", "clover", "luck"] },
      { char: "🌹", keywords: ["玫瑰", "rose"] },
      { char: "🌻", keywords: ["向日葵", "sunflower"] },
      { char: "🌷", keywords: ["郁金香", "tulip"] },
      { char: "🌱", keywords: ["苗", "seedling", "成长"] },
      { char: "🍃", keywords: ["叶", "leaf", "风"] },
      { char: "🌍", keywords: ["地球", "earth", "世界"] },
      { char: "☁️", keywords: ["云", "cloud"] },
      { char: "⚡", keywords: ["闪电", "lightning", "快"] },
      { char: "💧", keywords: ["水滴", "drop", "water"] },
      { char: "🌟", keywords: ["闪星", "sparkle"] },
      { char: "✨", keywords: ["闪光", "sparkles"] },
      { char: "🌕", keywords: ["满月", "full-moon"] },
      { char: "🌑", keywords: ["新月", "new-moon"] },
      { char: "🌤️", keywords: ["晴", "sun-cloud"] },
      { char: "⛈️", keywords: ["雷暴", "thunder"] },
      { char: "🌫️", keywords: ["雾", "fog"] },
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
      { char: "🍓", keywords: ["草莓", "strawberry"] },
      { char: "🍌", keywords: ["香蕉", "banana"] },
      { char: "🍇", keywords: ["葡萄", "grape"] },
      { char: "🍉", keywords: ["西瓜", "watermelon"] },
      { char: "🍩", keywords: ["甜甜圈", "donut"] },
      { char: "🍪", keywords: ["饼干", "cookie"] },
      { char: "🍫", keywords: ["巧克力", "chocolate"] },
      { char: "🍱", keywords: ["便当", "bento"] },
      { char: "🍜", keywords: ["拉面", "ramen", "面"] },
      { char: "🥗", keywords: ["沙拉", "salad", "健康"] },
      { char: "🍳", keywords: ["煎蛋", "cooking", "厨"] },
      { char: "🥐", keywords: ["可颂", "croissant"] },
      { char: "🍯", keywords: ["蜂蜜", "honey"] },
      { char: "🥛", keywords: ["牛奶", "milk"] },
      { char: "🍿", keywords: ["爆米花", "popcorn"] },
      { char: "🥟", keywords: ["饺子", "dumpling"] },
    ],
  },
  {
    id: "symbols",
    label: "符号",
    items: [
      { char: "❤️", keywords: ["红心", "heart", "love"] },
      { char: "💯", keywords: ["100", "百", "满分"] },
      { char: "🔑", keywords: ["钥匙", "key"] },
      { char: "🔒", keywords: ["锁", "lock", "安全"] },
      { char: "📁", keywords: ["文件夹", "folder"] },
      { char: "📂", keywords: ["打开文件夹", "open-folder"] },
      { char: "📝", keywords: ["笔记", "memo", "note"] },
      { char: "📊", keywords: ["图表", "chart", "统计"] },
      { char: "📈", keywords: ["上升", "up", "增长"] },
      { char: "📉", keywords: ["下降", "down", "下滑"] },
      { char: "🔍", keywords: ["搜索", "search", "放大镜"] },
      { char: "⚙️", keywords: ["齿轮", "gear", "设置"] },
      { char: "🛠️", keywords: ["工具", "tools", "扳手"] },
      { char: "🧪", keywords: ["实验", "test", "化学"] },
      { char: "🧩", keywords: ["拼图", "puzzle", "插件"] },
      { char: "🎨", keywords: ["调色板", "art", "设计"] },
      { char: "🎵", keywords: ["音符", "music"] },
      { char: "🎬", keywords: ["电影", "movie", "场记板"] },
      { char: "💎", keywords: ["钻石", "diamond", "宝石"] },
      { char: "🏆", keywords: ["奖杯", "trophy"] },
      { char: "🎖️", keywords: ["勋章", "medal"] },
      { char: "🛡️", keywords: ["盾牌", "shield"] },
      { char: "♻️", keywords: ["回收", "recycle"] },
      { char: "⚜️", keywords: ["纹章", "fleur-de-lis"] },
    ],
  },
  // v2.6.23 T-1078 新增分类
  {
    id: "activity",
    label: "活动",
    items: [
      { char: "⚽", keywords: ["足球", "soccer"] },
      { char: "🏀", keywords: ["篮球", "basketball"] },
      { char: "🏈", keywords: ["橄榄球", "football"] },
      { char: "⚾", keywords: ["棒球", "baseball"] },
      { char: "🎾", keywords: ["网球", "tennis"] },
      { char: "🏐", keywords: ["排球", "volleyball"] },
      { char: "🏉", keywords: ["橄榄球", "rugby"] },
      { char: "🎱", keywords: ["台球", "billiards"] },
      { char: "🏓", keywords: ["乒乓球", "pingpong"] },
      { char: "🏸", keywords: ["羽毛球", "badminton"] },
      { char: "🥊", keywords: ["拳套", "boxing"] },
      { char: "🏋️", keywords: ["举重", "weight-lift"] },
      { char: "🏃", keywords: ["跑步", "run"] },
      { char: "🚴", keywords: ["骑车", "bike"] },
      { char: "🏊", keywords: ["游泳", "swim"] },
      { char: "🧗", keywords: ["攀岩", "climb"] },
      { char: "🏌️", keywords: ["高尔夫", "golf"] },
      { char: "🎯", keywords: ["飞镖", "dart", "靶"] },
      { char: "🎮", keywords: ["游戏", "game", "电玩"] },
      { char: "🎲", keywords: ["骰子", "dice"] },
      { char: "♟️", keywords: ["国际象棋", "chess"] },
      { char: "🎼", keywords: ["乐谱", "score"] },
      { char: "🎤", keywords: ["麦克风", "mic", "话筒"] },
      { char: "🎧", keywords: ["耳机", "headphone"] },
    ],
  },
  {
    id: "objects",
    label: "物体",
    items: [
      { char: "💻", keywords: ["笔记本", "laptop", "电脑"] },
      { char: "🖥️", keywords: ["台式机", "desktop"] },
      { char: "⌨️", keywords: ["键盘", "keyboard"] },
      { char: "🖱️", keywords: ["鼠标", "mouse"] },
      { char: "🖨️", keywords: ["打印机", "printer"] },
      { char: "💾", keywords: ["软盘", "floppy"] },
      { char: "💿", keywords: ["光盘", "cd"] },
      { char: "📱", keywords: ["手机", "phone"] },
      { char: "☎️", keywords: ["电话", "telephone"] },
      { char: "📞", keywords: ["电话听筒", "receiver"] },
      { char: "📟", keywords: ["寻呼机", "pager"] },
      { char: "📠", keywords: ["传真", "fax"] },
      { char: "📺", keywords: ["电视", "tv"] },
      { char: "📷", keywords: ["相机", "camera"] },
      { char: "🎥", keywords: ["摄像机", "movie-cam"] },
      { char: "📹", keywords: ["录像机", "video-cam"] },
      { char: "💡", keywords: ["灯泡", "bulb"] },
      { char: "🔦", keywords: ["手电", "flashlight"] },
      { char: "🕯️", keywords: ["蜡烛", "candle"] },
      { char: "🛢️", keywords: ["油桶", "oil"] },
      { char: "🪑", keywords: ["椅子", "chair"] },
      { char: "🛏️", keywords: ["床", "bed"] },
      { char: "🚪", keywords: ["门", "door"] },
      { char: "🪟", keywords: ["窗", "window"] },
    ],
  },
  {
    id: "travel",
    label: "旅行",
    items: [
      { char: "🚗", keywords: ["汽车", "car"] },
      { char: "🚕", keywords: ["出租车", "taxi"] },
      { char: "🚙", keywords: ["SUV", "suv"] },
      { char: "🚌", keywords: ["公交", "bus"] },
      { char: "🚎", keywords: ["无轨电车", "trolley"] },
      { char: "🏎️", keywords: ["赛车", "race-car"] },
      { char: "🚓", keywords: ["警车", "police-car"] },
      { char: "🚑", keywords: ["救护车", "ambulance"] },
      { char: "🚒", keywords: ["消防车", "fire-engine"] },
      { char: "🚐", keywords: ["小货车", "van"] },
      { char: "🚚", keywords: ["卡车", "truck"] },
      { char: "🚛", keywords: ["大卡车", "semi"] },
      { char: "🛴", keywords: ["滑板车", "scooter"] },
      { char: "🚲", keywords: ["自行车", "bike"] },
      { char: "🏍️", keywords: ["摩托车", "motorcycle"] },
      { char: "🚂", keywords: ["火车头", "locomotive"] },
      { char: "🚆", keywords: ["火车", "train"] },
      { char: "🚇", keywords: ["地铁", "subway"] },
      { char: "🚊", keywords: ["有轨电车", "tram"] },
      { char: "🚉", keywords: ["车站", "station"] },
      { char: "✈️", keywords: ["飞机", "airplane"] },
      { char: "🚀", keywords: ["火箭", "rocket"] },
      { char: "🛸", keywords: ["飞碟", "ufo"] },
      { char: "🧭", keywords: ["指南针", "compass", "导航"] },
    ],
  },
];

/**
 * 扁平化所有 emoji 供搜索 + **按 char 去重**
 * v2.6.23 T-1078：之前 ⭐ 在 common + nature 同时出现 → key 冲突 → 双触发
 * 现在用 Map<char, entry> 去重，每个 char 只保留第一个出现的 entry
 */
const ALL_EMOJIS: EmojiEntry[] = (() => {
  const seen = new Map<string, EmojiEntry>();
  for (const cat of EMOJI_CATEGORIES) {
    for (const e of cat.items) {
      if (!seen.has(e.char)) seen.set(e.char, e);
    }
  }
  return Array.from(seen.values());
})();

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
        className="grid max-h-64 grid-cols-8 gap-1 overflow-y-auto p-1"
        data-testid="emoji-picker-grid"
      >
        {visibleItems.length === 0 ? (
          <div className="col-span-8 py-4 text-center text-[10px] text-muted-foreground">
            没找到匹配的 emoji
          </div>
        ) : (
          visibleItems.map((e) => (
            <button
              /**
               * v2.6.23 T-1078：key 用 `catId-char` 形式
               * - 同一 char 在不同分类下允许渲染为不同 button（用户可以分别选）
               * - 但在同一分类下用 char 作唯一 key 避免重复
               * - 搜索时 catId = "search" 前缀
               */
              key={query.trim() ? `search-${e.char}` : `${activeCategory}-${e.char}`}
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
