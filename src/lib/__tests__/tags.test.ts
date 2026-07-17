/**
 * 标签工具函数单测（v2.6.23 T-1076）
 *
 * 覆盖：
 * - `buildTagTree`：扁平 → 树形；children 排序；空 children
 * - `isValidTagName` / `tagNameError`：禁用字符 + 长度
 * - `lightenColor`：hex → rgba；rgb 透传
 * - `parseHashInput`：#xxx / #xxx title / plain title
 * - `detectTagTrigger`：行尾 # 触发检测
 */

import { describe, it, expect } from "vitest";
import {
  buildTagTree,
  isValidTagName,
  tagNameError,
  lightenColor,
  parseHashInput,
  detectTagTrigger,
  COLOR_PALETTE_GROUPS,
} from "../tags";
import type { Tag } from "@/types/tag";

const sample = (over: Partial<Tag> = {}): Tag => ({
  id: "id",
  name: "name",
  color: "#5B5BD6",
  scope: "task",
  created_at: "2026-07-16T00:00:00.000Z",
  sort_order: 0,
  pinned: 0,
  ...over,
});

describe("buildTagTree", () => {
  it("扁平 → 树形：一级 + 二级", () => {
    const list: Tag[] = [
      sample({ id: "r1", name: "Work" }),
      sample({ id: "c1", name: "编程", parent_id: "r1", sort_order: 2 }),
      sample({ id: "c2", name: "设计", parent_id: "r1", sort_order: 1 }),
      sample({ id: "r2", name: "Life" }),
    ];
    const tree = buildTagTree(list);
    expect(tree).toHaveLength(2);
    expect(tree[0].name).toBe("Work");
    expect(tree[0].children).toHaveLength(2);
    // children 按 sort_order 升序：设计在前
    expect(tree[0].children[0].name).toBe("设计");
    expect(tree[0].children[1].name).toBe("编程");
    expect(tree[1].children).toHaveLength(0);
  });

  it("空列表 → 空树", () => {
    expect(buildTagTree([])).toEqual([]);
  });

  it("仅二级 → 没有 root", () => {
    const list: Tag[] = [
      sample({ id: "r1", name: "Root" }),
      sample({ id: "c1", parent_id: "r1" }),
    ];
    const tree = buildTagTree(list.filter((t) => t.parent_id));
    expect(tree).toHaveLength(0);
  });
});

describe("isValidTagName / tagNameError", () => {
  it("正常名字通过", () => {
    expect(isValidTagName("Work")).toBe(true);
    expect(isValidTagName("编程任务")).toBe(true);
    expect(isValidTagName("a-b_c.1")).toBe(true);
  });

  it("空字符串不通过", () => {
    expect(isValidTagName("")).toBe(false);
    expect(tagNameError("")).toBe("标签名不能为空");
  });

  it("超长不通过", () => {
    expect(isValidTagName("a".repeat(33))).toBe(false);
    expect(tagNameError("a".repeat(33))).toMatch(/长度/);
  });

  it.each([
    ["\\"],
    ["/"],
    ['"'],
    ["#"],
    [":"],
    ["*"],
    ["?"],
    [">"],
    ["<"],
    ["|"],
    [" "],
  ])("禁用字符 %s 不通过", (ch) => {
    expect(isValidTagName(`bad${ch}name`)).toBe(false);
    expect(tagNameError(`bad${ch}name`)).toContain(`'${ch}'`);
  });
});

describe("lightenColor", () => {
  it("hex 颜色按 alpha 透明化", () => {
    expect(lightenColor("#FF0000", 0.5)).toBe("rgba(255, 0, 0, 0.5)");
    expect(lightenColor("#00FF00", 0.18)).toBe("rgba(0, 255, 0, 0.18)");
  });
  it("rgb 透传", () => {
    expect(lightenColor("rgb(244, 238, 225)", 0.5)).toBe("rgb(244, 238, 225)");
  });
  it("alpha 默认 0.18", () => {
    expect(lightenColor("#5B5BD6")).toBe("rgba(91, 91, 214, 0.18)");
  });
});

describe("parseHashInput", () => {
  it("#xxx + 空格 + title", () => {
    expect(parseHashInput("#Code 编程任务")).toEqual({
      tag: "Code",
      parentTag: null,
      title: "编程任务",
    });
  });

  it("仅 #xxx（无 title）→ tag + null title", () => {
    expect(parseHashInput("#编程")).toEqual({
      tag: "编程",
      parentTag: null,
      title: null,
    });
  });

  it("无 # → 普通 title", () => {
    expect(parseHashInput("写周报")).toEqual({
      tag: null,
      parentTag: null,
      title: "写周报",
    });
  });

  it("空字符串 → null", () => {
    expect(parseHashInput("")).toEqual({ tag: null, parentTag: null, title: null });
  });

  it("带前导空格", () => {
    expect(parseHashInput("  #Work design doc")).toEqual({
      tag: "Work",
      parentTag: null,
      title: "design doc",
    });
  });

  // v2.6.24 T-1079：弹窗选标签后 input 末尾带空格，光标停在空格后
  it("#xxx + 尾随空格（无 title）→ 弹 toast 提示需 title", () => {
    expect(parseHashInput("#标签a ")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: null,
    });
  });

  it("#xxx + 尾随空格 + title → tag + title（normalize 掉前导空格）", () => {
    expect(parseHashInput("#标签a  测试标签正常")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: "测试标签正常",
    });
  });

  it("A/a + 尾随空格 → 识别为普通文本（v2.6.26 第十次迭代取消 A/a 形式）", () => {
    // v2.6.24 第五次迭代：A/a + 尾随空格 → 父子标签 + null title
    // v2.6.26 第十次迭代：A/a 形式被取消，/ 是禁用字符，走普通文本分支
    expect(parseHashInput("标签A/子标签a ")).toEqual({
      tag: null,
      parentTag: null,
      title: "标签A/子标签a",
    });
  });

  // v2.6.23 T-1078 第三次升级：A/a 一级/二级标签格式
  // v2.6.26 T-1079 第十次迭代：A/a 形式被取消
  it("A/a + 空格 + title → 识别为普通文本（v2.6.26 取消 A/a 形式）", () => {
    // v2.6.24 行为：A/a + 空格 + title → 父子标签 + title
    // v2.6.26 行为：不再解析为父子标签，识别为普通文本（无标签）
    expect(parseHashInput("标签A/子标签a 任务测试")).toEqual({
      tag: null,
      parentTag: null,
      title: "标签A/子标签a 任务测试",
    });
  });

  it("仅 A/a → 识别为普通文本（v2.6.26 取消 A/a 形式）", () => {
    // v2.6.24 行为：仅 A/a → 父子标签 + null title
    // v2.6.26 行为：识别为普通文本
    expect(parseHashInput("标签A/子标签a")).toEqual({
      tag: null,
      parentTag: null,
      title: "标签A/子标签a",
    });
  });

  it("含 / 的输入：识别为普通文本（/ 是禁用字符）", () => {
    // 搜索/A/B → "搜索" 后面有空格，含 / 字符，被识别为普通 title
    // v2.6.24 行为：也被识别为普通文本（"搜索" 后有空格不匹配 A/a 形式）
    // v2.6.26 行为：所有含 / 的输入都走普通文本分支（不再有 A/a 形式可匹配）
    expect(parseHashInput("搜索/A/B")).toEqual({
      tag: null,
      parentTag: null,
      title: "搜索/A/B",
    });
  });

  it("A/a 形式含 # → 识别为普通文本（v2.6.26 取消 A/a 形式）", () => {
    // v2.6.24 行为：识别为普通文本（# 开头才是标签）
    // v2.6.26 行为：仍然识别为普通文本（A/a 形式被取消后更明确）
    expect(parseHashInput("标签A/#子标签a 任务")).toEqual({
      tag: null,
      parentTag: null,
      title: "标签A/#子标签a 任务",
    });
  });

  // v2.6.26 第十次迭代新增：含 / 的输入不再解析为父子标签
  it("A/a 形式带 #xxx → 识别为普通文本（v2.6.26 新增）", () => {
    // 输入 "标签A/#子标签a 任务"：
    // - hashMatch ^# → 失败（不以 # 开头）
    // - inlineHashMatch ^(.{1,}?)\s+#(\S+)\s+(.+)$ → 失败
    //   （`#` 前面是 `/` 不是 `\s+`，所以 inlineHashMatch 不匹配）
    // - trailingHashMatch → 失败（最后是 "任务" 不是 #xxx）
    // - 走普通文本分支
    // 关键：parentTag=null（不再解析为父子标签）
    expect(parseHashInput("标签A/#子标签a 任务")).toEqual({
      tag: null,
      parentTag: null,
      title: "标签A/#子标签a 任务",
    });
  });

  it("A/B + 末尾 #xxx → 末尾 # 形式优先（v2.6.26 新增）", () => {
    // 输入 "A/B #c" → 末尾 # 形式命中：tag="c", title="A/B"
    // 验证：v2.6.26 取消 A/a 形式后，# 触发的标签解析能正常工作
    expect(parseHashInput("A/B #c")).toEqual({
      tag: "c",
      parentTag: null,
      title: "A/B",
    });
  });

  // v2.6.24 T-1079 第六次升级：标签在末尾 <text> #<tag>
  it("末尾 #xxx 形式（用户原话）：'我是来测试标签的 #标签a'", () => {
    expect(parseHashInput("我是来测试标签的 #标签a")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: "我是来测试标签的",
    });
  });

  it("末尾 #xxx + 多个空格", () => {
    expect(parseHashInput("hello world  #urgent")).toEqual({
      tag: "urgent",
      parentTag: null,
      title: "hello world",
    });
  });

  it("末尾 #xxx（无前导 text）→ 不匹配末尾形式（被 #xxx 开头形式截胡）", () => {
    // 仅 #标签a（无前导 text）由第一个 #xxx 形式处理
    expect(parseHashInput("#标签a")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: null,
    });
  });

  // v2.6.24 T-1079 第七次升级：标签在文内 <text1> #<tag> <text2>
  it("文内 #xxx 形式（用户原话）：'我是来测试标签的 #标签a 文内标签'", () => {
    expect(parseHashInput("我是来测试标签的 #标签a 文内标签")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: "我是来测试标签的 文内标签",
    });
  });

  it("文内 #xxx 形式：英文 + 空格 + #tag + 空格 + 英文", () => {
    expect(parseHashInput("hello #urgent world")).toEqual({
      tag: "urgent",
      parentTag: null,
      title: "hello world",
    });
  });

  it("文内 #xxx 形式：短前文 + #tag + 短后文（升级前会被降级为普通 title）", () => {
    // v2.6.24 第七次升级前：`我 #标签a 又回来了` 被识别为普通 title（无标签）
    // v2.6.24 第七次升级后：识别为文内 #xxx，tag="标签a", title="我 又回来了"
    expect(parseHashInput("我 #标签a 又回来了")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: "我 又回来了",
    });
  });

  it("文内 #xxx 形式：多个 # 时仅取第一个", () => {
    // `a #x b #y` → text1="a", tag="x", text2="b #y"（第一个 #x 满足前后都有内容）
    expect(parseHashInput("a #x b #y")).toEqual({
      tag: "x",
      parentTag: null,
      title: "a b #y",
    });
  });

  it("文内 #xxx 形式：多个空格被 trim 为单个", () => {
    expect(parseHashInput("前文   #标签a    后文")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: "前文 后文",
    });
  });

  it("文内 #xxx 形式：去掉行首行尾空白后仍正确", () => {
    expect(parseHashInput("  前文 #标签a 后文  ")).toEqual({
      tag: "标签a",
      parentTag: null,
      title: "前文 后文",
    });
  });

  it("文内 #xxx 形式：# 紧贴前文（无空格）→ 降级为普通 title", () => {
    // `#` 前后必须有空格，否则不识别为标签
    expect(parseHashInput("前文#标签a 后文")).toEqual({
      tag: null,
      parentTag: null,
      title: "前文#标签a 后文",
    });
  });
});

describe("detectTagTrigger", () => {
  it("行尾 # → 空字符串", () => {
    expect(detectTagTrigger("#")).toBe("");
  });

  it("行尾 #xxx", () => {
    expect(detectTagTrigger("hello #Code")).toBe("Code");
  });

  it("中段 #xxx → null", () => {
    expect(detectTagTrigger("hello #Code 写文档")).toBeNull();
  });

  it("无 # → null", () => {
    expect(detectTagTrigger("普通任务")).toBeNull();
  });
});

describe("COLOR_PALETTE_GROUPS", () => {
  it("5 个色系", () => {
    expect(Object.keys(COLOR_PALETTE_GROUPS)).toHaveLength(5);
  });
  it("每个色系 8 色", () => {
    for (const key of Object.keys(COLOR_PALETTE_GROUPS)) {
      expect(COLOR_PALETTE_GROUPS[key]).toHaveLength(8);
    }
  });
});
