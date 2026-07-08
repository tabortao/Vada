import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { ReportPreview } from "../ReportPreview";

describe("ReportPreview", () => {
  it("renders content when provided", () => {
    render(<ReportPreview content="# Title\n\nBody" />);
    const content = screen.getByTestId("preview-content");
    expect(content).toHaveTextContent("# Title");
  });

  it("renders empty hint when content is empty", () => {
    render(<ReportPreview content="" />);
    expect(screen.getByTestId("preview-empty")).toBeInTheDocument();
  });

  it("renders empty hint when content is only whitespace", () => {
    // 用表达式传入，避免 JSX 字符串字面量把 \n 当作字面字符
    const ws = "   \n  ";
    render(<ReportPreview content={ws} />);
    expect(screen.getByTestId("preview-empty")).toBeInTheDocument();
  });

  it("renders header label", () => {
    render(<ReportPreview content="x" />);
    expect(screen.getByText("预览")).toBeInTheDocument();
  });
});
