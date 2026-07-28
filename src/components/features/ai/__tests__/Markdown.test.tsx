/**
 * Markdown 组件测试（v2.26.0 / T-3093-10）
 *
 * ## 覆盖
 * 1. streaming=false：正常 Markdown 渲染（# → <h1>）
 * 2. streaming=true：原样输出（# 字面字符，不解析）
 * 3. streaming 由 true 切 false：重新解析为 Markdown
 *
 * 验证流式降级逻辑 + 切换兼容性。
 */
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Markdown } from "../Markdown";

describe("Markdown / 非流式", () => {
  it("streaming=false：正常解析 Markdown（# → <h1>）", () => {
    const { container } = render(<Markdown content="# Hello" />);
    // marked 解析 # Hello → <h1>Hello</h1>
    const h1 = container.querySelector("h1");
    expect(h1).not.toBeNull();
    expect(h1?.textContent).toBe("Hello");
  });

  it("streaming=false：解析粗体 **text** → <strong>", () => {
    const { container } = render(<Markdown content="**bold**" />);
    const strong = container.querySelector("strong");
    expect(strong).not.toBeNull();
    expect(strong?.textContent).toBe("bold");
  });
});

describe("Markdown / 流式降级", () => {
  it("streaming=true：原样输出 # 字面字符（不解析）", () => {
    const { container } = render(<Markdown content="# Hello" streaming />);
    // 流式时不应有 h1，而是 <pre>
    expect(container.querySelector("h1")).toBeNull();
    const pre = screen.getByTestId("markdown-streaming");
    expect(pre).not.toBeNull();
    // 文本保持原样
    expect(pre.textContent).toBe("# Hello");
  });

  it("streaming=true：原样输出 ** 加粗字符", () => {
    const { container } = render(<Markdown content="**bold**" streaming />);
    expect(container.querySelector("strong")).toBeNull();
    const pre = screen.getByTestId("markdown-streaming");
    expect(pre.textContent).toBe("**bold**");
  });

  it("streaming=true：保留换行（whitespace-pre-wrap）", () => {
    const { container } = render(<Markdown content={"line1\nline2"} streaming />);
    const pre = container.querySelector("pre");
    expect(pre).not.toBeNull();
    // whitespace-pre-wrap 类应存在
    expect(pre?.className).toContain("whitespace-pre-wrap");
    expect(pre?.textContent).toBe("line1\nline2");
  });
});

describe("Markdown / 流式 → 非流式切换", () => {
  it("streaming 由 true 切 false：重新解析为 Markdown", () => {
    const { container, rerender } = render(<Markdown content="# Hello" streaming />);
    // 流式态：原样输出
    expect(container.querySelector("h1")).toBeNull();
    const pre = screen.getByTestId("markdown-streaming");
    expect(pre.textContent).toBe("# Hello");

    // 切到非流式：重新解析
    rerender(<Markdown content="# Hello" streaming={false} />);
    // 旧的 pre 应消失
    expect(container.querySelector("pre[data-testid='markdown-streaming']")).toBeNull();
    // 新的 h1 应出现
    const h1 = container.querySelector("h1");
    expect(h1).not.toBeNull();
    expect(h1?.textContent).toBe("Hello");
  });
});
