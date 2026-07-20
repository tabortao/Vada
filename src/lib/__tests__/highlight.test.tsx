/**
 * highlight 工具单元测试（v2.8.1）
 *
 * 覆盖：
 * 1. 空 query：返回原文本（不包 <mark>）
 * 2. 空 text：返回 [{ text: "" }]
 * 3. 单次命中：中间命中
 * 4. 多次命中：所有命中都被标记
 * 5. 大小写不敏感：query 大小写不影响匹配
 * 6. 无命中：全部作为 text 返回
 * 7. 命中在首部
 * 8. 命中在尾部
 * 9. 中文匹配（按字 substring）
 * 10. 完整文本命中（query === text）
 * 11. renderHighlight 把 match 包成 <mark>
 * 12. 一站式 highlight() 直接返回 ReactNode 数组
 * 13. 高亮样式类名（className 包含 bg-yellow）
 */

import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import {
  highlightParts,
  renderHighlight,
  highlight,
} from "../highlight";

describe("highlightParts - 字符串拆分（v2.8.1）", () => {
  it("1. 空 query：返回 [{ text }]", () => {
    const r = highlightParts("完成周报", "");
    expect(r).toEqual([{ kind: "text", value: "完成周报" }]);
  });

  it("2. 空 text：返回 [{ text: '' }]", () => {
    const r = highlightParts("", "周报");
    expect(r).toEqual([{ kind: "text", value: "" }]);
  });

  it("3. 单次命中：中间命中", () => {
    const r = highlightParts("完成周报并发送邮件", "周报");
    expect(r).toEqual([
      { kind: "text", value: "完成" },
      { kind: "match", value: "周报" },
      { kind: "text", value: "并发送邮件" },
    ]);
  });

  it("4. 多次命中：所有命中都被标记", () => {
    const r = highlightParts("周报和周报都要写", "周报");
    expect(r).toEqual([
      { kind: "match", value: "周报" },
      { kind: "text", value: "和" },
      { kind: "match", value: "周报" },
      { kind: "text", value: "都要写" },
    ]);
  });

  it("5. 大小写不敏感：query 大小写不影响匹配", () => {
    const r = highlightParts("Complete the Weekly Report", "WEEKLY");
    expect(r).toEqual([
      { kind: "text", value: "Complete the " },
      { kind: "match", value: "Weekly" },
      { kind: "text", value: " Report" },
    ]);
  });

  it("5.1 大小写不敏感：text 大小写不影响匹配（保持原大小写）", () => {
    const r = highlightParts("VADA project", "vada");
    expect(r).toEqual([
      { kind: "match", value: "VADA" },
      { kind: "text", value: " project" },
    ]);
  });

  it("6. 无命中：全部作为 text 返回", () => {
    const r = highlightParts("完成周报", "月报");
    expect(r).toEqual([{ kind: "text", value: "完成周报" }]);
  });

  it("7. 命中在首部", () => {
    const r = highlightParts("周报已完成", "周报");
    expect(r).toEqual([
      { kind: "match", value: "周报" },
      { kind: "text", value: "已完成" },
    ]);
  });

  it("8. 命中在尾部", () => {
    const r = highlightParts("写完了周报", "周报");
    expect(r).toEqual([
      { kind: "text", value: "写完了" },
      { kind: "match", value: "周报" },
    ]);
  });

  it("9. 中文匹配（按字 substring）", () => {
    const r = highlightParts("海绵城市投标", "海绵");
    expect(r).toEqual([
      { kind: "match", value: "海绵" },
      { kind: "text", value: "城市投标" },
    ]);
  });

  it("10. 完整文本命中（query === text）", () => {
    const r = highlightParts("周报", "周报");
    expect(r).toEqual([{ kind: "match", value: "周报" }]);
  });

  it("10.1 query 比 text 长：无命中", () => {
    const r = highlightParts("周报", "周报要写");
    expect(r).toEqual([{ kind: "text", value: "周报" }]);
  });

  it("11. 特殊字符：query 包含空白仍正常匹配", () => {
    const r = highlightParts("完成 周报 发送", "周报");
    expect(r).toEqual([
      { kind: "text", value: "完成 " },
      { kind: "match", value: "周报" },
      { kind: "text", value: " 发送" },
    ]);
  });
});

describe("renderHighlight - 渲染为 React 节点（v2.8.1）", () => {
  it("11. 把 match 包成 <mark data-testid=search-highlight>", () => {
    const parts = highlightParts("完成周报", "周报");
    const { container } = render(<>{renderHighlight(parts)}</>);
    const mark = container.querySelector("mark");
    expect(mark).toBeInTheDocument();
    expect(mark?.getAttribute("data-testid")).toBe("search-highlight");
    expect(mark?.textContent).toBe("周报");
  });

  it("12. 默认 mark 样式含黄色背景", () => {
    const parts = highlightParts("完成周报", "周报");
    const { container } = render(<>{renderHighlight(parts)}</>);
    const mark = container.querySelector("mark");
    expect(mark?.className).toContain("bg-yellow-200/70");
  });

  it("13. 自定义 matchClassName 覆盖默认样式", () => {
    const parts = highlightParts("完成周报", "周报");
    const { container } = render(
      <>{renderHighlight(parts, { matchClassName: "custom-mark" })}</>,
    );
    const mark = container.querySelector("mark");
    expect(mark?.className).toContain("custom-mark");
  });

  it("14. 空 parts → render 返回 null 集合", () => {
    const { container } = render(<>{renderHighlight([])}</>);
    expect(container.textContent).toBe("");
  });
});

describe("highlight - 一站式便捷函数（v2.8.1）", () => {
  it("12. 直接返回 React 节点数组（包含 <mark>）", () => {
    const { container } = render(<>{highlight("完成周报", "周报")}</>);
    expect(container.querySelector("mark")).toBeInTheDocument();
    expect(container.textContent).toBe("完成周报");
  });

  it("12.1 空 query → 渲染为纯文本", () => {
    const { container } = render(<>{highlight("完成周报", "")}</>);
    expect(container.querySelector("mark")).not.toBeInTheDocument();
    expect(container.textContent).toBe("完成周报");
  });

  it("12.2 多处命中：每个匹配都被高亮", () => {
    const { container } = render(<>{highlight("周报和周报", "周报")}</>);
    const marks = container.querySelectorAll("mark");
    expect(marks.length).toBe(2);
  });
});
