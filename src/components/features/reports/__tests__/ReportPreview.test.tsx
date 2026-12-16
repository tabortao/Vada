// ReportPreview 组件测试（T-1032 / v2.5.1）
//
// 验证：
// 1. Markdown 内容被解析成 HTML 而非字面字符（`# Title` → `<h1>Title</h1>`）
// 2. 列表 / 加粗 / 引用等语法都正确渲染
// 3. XSS 防护：<script> / onerror 被清洗
// 4. 空内容 / 空白字符串 → 显示占位提示
// 5. 标题 "预览" 始终存在
//
// ⚠️ 教训：JSX 字符串字面量内的 `\n` 不会解析为换行字符
// （与 `src/lib/markdown.ts` 等早期踩坑一致——见 project memory）。
// 所有含 `\n` 的内容必须先定义为变量再用表达式传入。

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { ReportPreview } from "../ReportPreview";

describe("ReportPreview", () => {
  it("renders H1 / H2 instead of literal markdown", () => {
    // 表达式传入避免 JSX 字符串字面量吞掉 \n
    const content = "# 标题\n\n## 子标题";
    const { container } = render(<ReportPreview content={content} />);
    // 关键回归断言（v2.5.0 bug）：之前显示字面 "# 标题"
    expect(screen.queryByText("# 标题")).not.toBeInTheDocument();
    expect(container.querySelector("h1")?.textContent).toBe("标题");
    expect(container.querySelector("h2")?.textContent).toBe("子标题");
  });

  it("renders unordered list", () => {
    const content = "- 任务 A\n- 任务 B";
    const { container } = render(<ReportPreview content={content} />);
    expect(container.querySelectorAll("ul > li").length).toBe(2);
    expect(container.querySelector("ul > li")?.textContent).toBe("任务 A");
  });

  it("renders ordered list", () => {
    const content = "1. 第一步\n2. 第二步";
    const { container } = render(<ReportPreview content={content} />);
    expect(container.querySelectorAll("ol > li").length).toBe(2);
  });

  it("renders bold and blockquote", () => {
    const content = "**重要** 内容\n\n> 引用文本";
    const { container } = render(<ReportPreview content={content} />);
    expect(container.querySelector("strong")?.textContent).toBe("重要");
    expect(container.querySelector("blockquote")?.textContent).toContain("引用文本");
  });

  it("renders code blocks", () => {
    const content = "行内 `code` 文本";
    const { container } = render(<ReportPreview content={content} />);
    expect(container.querySelector("code")?.textContent).toBe("code");
  });

  it("strips <script> tags (XSS protection)", () => {
    const content = "# Title\n\n<script>alert('xss')</script>";
    const { container } = render(<ReportPreview content={content} />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).not.toContain("alert(");
  });

  it("strips onerror event handlers (XSS protection)", () => {
    const content = '<img src="x" onerror="alert(1)">';
    const { container } = render(<ReportPreview content={content} />);
    const imgs = container.querySelectorAll("img");
    imgs.forEach((img) => {
      expect(img.getAttribute("onerror")).toBeNull();
    });
    expect(container.textContent).not.toContain("alert(1)");
  });

  it("renders full weekly report template correctly", () => {
    const filled = `# 周报（2026-W28）

> 生成日期：2026-07-12T10:00:00Z

## 本周完成

1. ✅ 完成 A
2. ✅ 完成 B

- 完成任务：2 / 2（100.0%）
- 专注总时长：60 分钟
`;
    const { container } = render(<ReportPreview content={filled} />);
    expect(container.querySelector("h1")?.textContent).toBe("周报（2026-W28）");
    expect(container.querySelector("blockquote")).not.toBeNull();
    expect(container.querySelector("h2")?.textContent).toBe("本周完成");
    expect(container.querySelectorAll("ol > li").length).toBe(2);
    expect(container.textContent).toContain("60 分钟");
  });

  it("renders empty hint when content is empty", () => {
    render(<ReportPreview content="" />);
    expect(screen.getByTestId("preview-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("preview-content")).not.toBeInTheDocument();
  });

  it("renders empty hint when content is only whitespace", () => {
    // 用表达式传入,避免 JSX 字符串字面量把 \n 当作字面字符
    const ws = "   \n  ";
    render(<ReportPreview content={ws} />);
    expect(screen.getByTestId("preview-empty")).toBeInTheDocument();
  });

  it("renders header label", () => {
    render(<ReportPreview content="x" />);
    expect(screen.getByText("预览")).toBeInTheDocument();
  });

  it("formats raw ISO timestamps into readable time (v2.41.0)", () => {
    const content = "生成时间：2026-11-02T17:06:27.919331400+08:00";
    const { container } = render(<ReportPreview content={content} />);
    expect(container.textContent).toContain("2026-11-02 17:06");
    expect(container.textContent).not.toContain("2026-11-02T17:06");
  });

  it("highlights placeholder tokens when highlightPlaceholders enabled (v2.41.0)", () => {
    const content = "# 周报 {{报告周期}}";
    const { container } = render(
      <ReportPreview content={content} highlightPlaceholders />,
    );
    const chip = container.querySelector(".vada-placeholder-chip");
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toBe("{{报告周期}}");
  });

  it("does not wrap placeholder tokens by default", () => {
    const { container } = render(<ReportPreview content="普通 {{文字}}" />);
    expect(container.querySelector(".vada-placeholder-chip")).toBeNull();
  });
});
