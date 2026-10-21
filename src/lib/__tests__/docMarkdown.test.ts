/** 项目文档 Markdown 渲染测试（v2.29.0） */

import { describe, it, expect, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (path: string) => `asset://localhost/${encodeURIComponent(path)}`,
}));

import { isLocalImagePath, renderDocMarkdown } from "../docMarkdown";

describe("isLocalImagePath", () => {
  it("识别 Windows / UNC / POSIX 绝对路径", () => {
    expect(isLocalImagePath("C:\\docs\\a.png")).toBe(true);
    expect(isLocalImagePath("D:/docs/a.png")).toBe(true);
    expect(isLocalImagePath("\\\\server\\share\\a.png")).toBe(true);
    expect(isLocalImagePath("/home/user/a.png")).toBe(true);
  });

  it("不误判网络 URL / data URL / 相对路径", () => {
    expect(isLocalImagePath("https://example.com/a.png")).toBe(false);
    expect(isLocalImagePath("data:image/png;base64,xx")).toBe(false);
    expect(isLocalImagePath("a.png")).toBe(false);
  });
});

describe("renderDocMarkdown", () => {
  it("渲染标题、列表与表格", () => {
    const html = renderDocMarkdown("# 交付目标\n\n- 范围\n- 时间\n\n| 项 | 值 |\n| --- | --- |\n| A | 1 |");
    expect(html).toContain("<h1>交付目标</h1>");
    expect(html).toContain("<li>范围</li>");
    expect(html).toContain("<table>");
    expect(html).toContain("<td>1</td>");
  });

  it("本地图片转换为 asset URL", () => {
    const html = renderDocMarkdown("![图](C:\\docs\\a.png)");
    expect(html).toContain("asset://localhost/");
    expect(html).not.toContain("src=\"C:");
  });

  it("带空格的本地图片路径也能转换", () => {
    const html = renderDocMarkdown("![图](C:\\My Images\\a.png)");
    expect(html).toContain("asset://localhost/");
    expect(html).toContain(encodeURIComponent("C:/My Images/a.png"));
  });

  it("网络图片保持原样并附加新窗口属性", () => {
    const html = renderDocMarkdown("[示例](https://example.com)\n\n![图](https://example.com/a.png)");
    expect(html).toContain('src="https://example.com/a.png"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("清洗脚本与事件属性", () => {
    const html = renderDocMarkdown("<script>alert(1)</script>\n\n<img src=\"x\" onerror=\"alert(1)\">");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("onerror");
  });

  it("空内容返回空串", () => {
    expect(renderDocMarkdown("   ")).toBe("");
  });
});
