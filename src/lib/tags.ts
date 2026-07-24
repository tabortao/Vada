/**
 * 标签工具函数（v2.6.23 T-1076）
 *
 * 纯函数集合，便于单测：
 * - `buildTagTree(list)`：扁平 Tag 列表 → 树形结构
 * - `isValidTagName(name)`：校验标签名（禁用字符 + 长度）
 * - `colorPaletteGroups`：5 色系 × 8 色（共 40 预设色）
 * - `lightenColor(color, alpha)`：标签底纹色（color + alpha 透明）
 * - `parseHashInput(text)`：解析 `#Tag 任务名` 格式（用于 TaskInputBar # 输入）
 */

import type { Tag } from "@/types/tag";
import { TAG_NAME_FORBIDDEN_CHARS } from "@/types/tag";

/** 树形标签节点：一级 + 子标签
 *
 * v2.15.0 T-3063：保留 `task_count`（继承自 `Tag`），树形视图也展示任务数
 */
export interface TagNode extends Tag {
  children: TagNode[];
}

/** 把扁平列表构建成 {root, children} 树 */
export function buildTagTree(list: Tag[]): TagNode[] {
  // 1. 找出所有一级标签
  const roots = list.filter((t) => !t.parent_id);
  // 2. 找每个 root 的 children
  return roots.map<TagNode>((root) => ({
    ...root,
    children: list
      .filter((t) => t.parent_id === root.id)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map<TagNode>((child) => ({ ...child, children: [] })),
  }));
}

/** 校验标签名：1-32 字符，不含禁用字符 */
export function isValidTagName(name: string): boolean {
  if (!name || name.length === 0 || name.length > 32) return false;
  return !name.split("").some((c) => TAG_NAME_FORBIDDEN_CHARS.includes(c));
}

/** 校验失败时返回错误消息；成功返回 null */
export function tagNameError(name: string): string | null {
  if (!name || name.length === 0) return "标签名不能为空";
  if (name.length > 32) return "标签名长度不能超过 32";
  const bad = name.split("").find((c) => TAG_NAME_FORBIDDEN_CHARS.includes(c));
  if (bad) return `标签名包含禁用字符 '${bad}'`;
  return null;
}

/**
 * 5 色系 × 8 色（v2.6.23 T-1076：用户原话）
 *
 * - 马卡龙 macaron：粉蓝 / 浅紫 / 浅粉 / 薄荷 / 桃 / 奶黄 / 天蓝 / 玫瑰
 * - 莫兰迪 morandi：灰蓝 / 灰紫 / 灰粉 / 灰绿 / 灰橙 / 灰黄 / 灰青 / 灰咖
 * - 洛可可 rococo：粉调色（樱花粉 / 玫瑰 / 蜜桃 / 浅紫 / 浅金 / 浅杏 / 浅珊瑚 / 浅薄荷）
 * - 经典 classic：项目色板 PROJECT_COLOR_PALETTE 10 色取 8（蓝紫 / 蓝 / 翠绿 / 橙黄 / 红 / 青 / 粉 / 黄棕）
 * - 孟菲斯 memphis：饱和度更高的鲜亮色（橙 / 黄 / 红 / 蓝 / 紫 / 绿 / 粉 / 青）
 */
export const COLOR_PALETTE_GROUPS: Record<string, string[]> = {
  macaron: [
    "#A7D8F0", // 粉蓝
    "#E5D4F1", // 浅紫
    "#FFD1DC", // 浅粉
    "#B5EAD7", // 薄荷
    "#FFDAC1", // 桃
    "#FFF1A8", // 奶黄
    "#C9E4FF", // 天蓝
    "#F8C8DC", // 玫瑰
  ],
  morandi: [
    "#A8B4C0", // 灰蓝
    "#B5A8B5", // 灰紫
    "#C9B0A8", // 灰咖
    "#A0B5A0", // 灰绿
    "#C9B0A0", // 灰橙
    "#C5BFA0", // 灰黄
    "#A0BAB8", // 灰青
    "#C9A0A0", // 灰粉
  ],
  rococo: [
    "#FFD1DC", // 樱花粉
    "#F8C8DC", // 玫瑰
    "#FFDAC1", // 蜜桃
    "#E5D4F1", // 浅紫
    "#FFE5B4", // 浅金
    "#FFDFBA", // 浅杏
    "#FFA8A8", // 浅珊瑚
    "#B5EAD7", // 浅薄荷
  ],
  classic: [
    "#5B5BD6", // 蓝紫（主色）
    "#2563EB", // 蓝
    "#059669", // 翠绿
    "#F59E0B", // 橙黄
    "#DC2626", // 红
    "#0891B2", // 青
    "#DB2777", // 粉
    "#CA8A04", // 黄棕
  ],
  memphis: [
    "#FF6B35", // 鲜橙
    "#FFD23F", // 鲜黄
    "#EE4266", // 鲜红
    "#3D85F6", // 鲜蓝
    "#8A2BE2", // 鲜紫
    "#06D6A0", // 鲜绿
    "#FF1493", // 鲜粉
    "#00CED1", // 鲜青
  ],
};

/** 顺序：用于下拉 */
export const COLOR_PALETTE_GROUP_ORDER: Array<{ key: string; label: string }> = [
  { key: "macaron", label: "马卡龙色系" },
  { key: "morandi", label: "莫兰迪色系" },
  { key: "rococo", label: "洛可可色系" },
  { key: "classic", label: "经典色系" },
  { key: "memphis", label: "孟菲斯色系" },
];

/** 把 hex 颜色按 alpha 透明化（用于标签底纹） */
export function lightenColor(color: string, alpha = 0.18): string {
  // hex: #RRGGBB
  if (color.startsWith("#") && color.length === 7) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  // rgb()/rgba() 透传
  if (color.startsWith("rgb")) return color;
  return color;
}

/**
 * 解析任务输入框内容（v2.6.26 T-1079 第十次迭代：取消 A/a 形式）
 *
 * **支持的格式**（v2.6.26 取消 A/a 形式后的最终列表）：
 * 1. `#标签A 任务名`       → tag="标签A", title="任务名"
 * 2. `#标签A`             → tag="标签A", title=null（弹 toast 提示需要 title）
 * 3. `<前文> #标签A <后文>` → tag="标签A", title="<前文> <后文>"（v2.6.24 用户反馈：标签在文内）
 * 4. `普通任务名 #标签A`     → tag="标签A", title="普通任务名"（v2.6.24 用户反馈：标签在末尾）
 * 5. `普通任务名`          → tag=null, title="普通任务名"
 *
 * **v2.6.26 第十次迭代取消**：
 * - ~~`标签A/子标签a 任务名`~~ → 不再解析为父子标签，识别为**普通文本**（无标签）
 * - ~~`标签A/子标签a`~~       → 不再解析为父子标签，识别为**普通文本**
 * - 原因：用户反馈"二级标签用 `/` 方式快捷创建会有问题，不允许 `/`"
 * - 二级标签应通过**标签管理面板**手动创建，或在弹窗中**选中已有二级标签**（复用 child）
 *
 * **规则**：
 * - `#xxx` 形式：标签名是 # 后到第一个空格之间的内容
 * - 文内 `#xxx` 形式：`<text1> #xxx <text2>`，text1/text2 都至少 1 个字符，前后必须有空格
 *   - 仅取**第一个**同时满足前后有内容的 #xxx 作为标签
 *   - 例如 `我是来测试标签的 #标签a 文内标签` → title="我是来测试标签的 文内标签", tag="标签a"
 *   - 多个 # 时：text2 包含后续 # 不影响（如 `a #x b #y` 仍按第一个 #x 处理，text2="b #y"）
 * - 末尾 `#xxx` 形式：`<text> #xxx`，text 至少 1 个字符，前面必须有空格
 *   - 仅取最后一个 `#xxx` 作为标签（多标签暂不支持）
 *   - 例如 `我是来测试标签的 #标签a` → title="我是来测试标签的", tag="标签a"
 * - 缺 title：返回 title=null，由调用方决定（toast 提示）
 * - `/` 是禁用字符，input 含 `/` 的输入会**直接走普通文本分支**（不会解析为父子标签）
 *
 * **匹配顺序**（关键）：
 * 1. 行首 `#xxx`：最严格，优先
 * 2. 文内 `<text1> #xxx <text2>`：中段
 * 3. 末尾 `<text> #xxx`：收尾
 * 4. 普通文本：兜底（**含 `/` 的输入都走这里**）
 */
export function parseHashInput(
  text: string,
): { tag: string | null; parentTag: string | null; title: string | null } {
  const trimmed = text.trim();
  if (!trimmed) return { tag: null, parentTag: null, title: null };

  // #xxx [title] 形式（标签在开头）
  const hashMatch = trimmed.match(/^#(\S+)(?:\s+([\s\S]+))?$/);
  if (hashMatch) {
    return {
      tag: hashMatch[1],
      parentTag: null,
      title: hashMatch[2] ? hashMatch[2].trim() : null,
    };
  }

  // [text1] #xxx [text2] 形式（v2.6.24 用户反馈：标签在文内）
  // 匹配 "前文(>=1字符) + 空白 + #xxx + 空白 + 后文(>=1字符)"
  // 非贪婪：取第一个满足前后都有内容的 #xxx
  // 例如 `我是来测试标签的 #标签a 文内标签` → text1="我是来测试标签的", tag="标签a", text2="文内标签"
  // 又如 `a #x b #y` → text1="a", tag="x", text2="b #y"（仅取第一个 #）
  const inlineHashMatch = trimmed.match(/^(.+?)\s+#(\S+)\s+(.+)$/);
  if (inlineHashMatch) {
    const text1 = inlineHashMatch[1].trim();
    const tag = inlineHashMatch[2];
    const text2 = inlineHashMatch[3].trim();
    // 防御：text1/text2 必须非空（理论上前面的 \s+#\S+\s+ 已保证，但 trim 后可能空）
    if (text1 && text2) {
      return {
        tag,
        parentTag: null,
        title: `${text1} ${text2}`,
      };
    }
  }

  // [title] #xxx 形式（v2.6.24 用户反馈：标签在末尾）
  // 匹配 "任意文字(>=1字符) + 至少一个空白 + #xxx" 出现在行尾
  // 仅取最后一个 #xxx（避免与 A/a 形式或普通文本混淆）
  const trailingHashMatch = trimmed.match(/^(.+?)\s+#(\S+)$/);
  if (trailingHashMatch) {
    return {
      tag: trailingHashMatch[2],
      parentTag: null,
      title: trailingHashMatch[1].trim(),
    };
  }

  // 普通任务名（无标签）—— 含 `/` 的输入也走这里（v2.6.26 取消 A/a 形式）
  return { tag: null, parentTag: null, title: trimmed };
}

/** 在输入过程中检测是否处于"# 输入模式"（用于 TaskInputBar 弹窗） */
export function detectTagTrigger(text: string): string | null {
  // 行尾匹配 `(?:\s|^)#(\S*)$`：捕获正在输入的 tag 名（可能为空）
  const m = text.match(/(?:\s|^)#(\S*)$/);
  return m ? m[1] : null;
}
