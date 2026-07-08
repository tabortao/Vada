import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { PlaceholderPicker } from "../PlaceholderPicker";
import type { Placeholder } from "@/types/report";

const SAMPLE: Placeholder[] = [
  { key: "项目名称", label: "{{项目名称}}", category: "项目" },
  { key: "完成率", label: "{{完成率}}", category: "项目" },
  { key: "本周完成任务列表", label: "{{本周完成任务列表}}", category: "任务" },
  { key: "总任务数", label: "{{总任务数}}", category: "统计" },
];

describe("PlaceholderPicker", () => {
  it("renders header and groups by category", () => {
    render(<PlaceholderPicker placeholders={SAMPLE} onInsert={() => {}} />);
    expect(screen.getByTestId("placeholder-picker")).toBeInTheDocument();
    expect(screen.getByTestId("placeholder-group-项目")).toBeInTheDocument();
    expect(screen.getByTestId("placeholder-group-任务")).toBeInTheDocument();
    expect(screen.getByTestId("placeholder-group-统计")).toBeInTheDocument();
  });

  it("renders all placeholder buttons", () => {
    render(<PlaceholderPicker placeholders={SAMPLE} onInsert={() => {}} />);
    for (const p of SAMPLE) {
      expect(screen.getByTestId(`placeholder-${p.key}`)).toBeInTheDocument();
    }
  });

  it("calls onInsert with key when button clicked", () => {
    const onInsert = vi.fn();
    render(<PlaceholderPicker placeholders={SAMPLE} onInsert={onInsert} />);
    fireEvent.click(screen.getByTestId("placeholder-项目名称"));
    expect(onInsert).toHaveBeenCalledWith("项目名称");
  });

  it("filters placeholders by search keyword", () => {
    render(<PlaceholderPicker placeholders={SAMPLE} onInsert={() => {}} />);
    const input = screen.getByTestId("placeholder-search");
    fireEvent.change(input, { target: { value: "完成" } });
    // "完成率" 含「完成」→ 保留；"本周完成任务列表" 也含「完成」→ 保留
    expect(screen.getByTestId("placeholder-完成率")).toBeInTheDocument();
    expect(screen.getByTestId("placeholder-本周完成任务列表")).toBeInTheDocument();
    // "项目名称" 不含「完成」→ 不显示
    expect(screen.queryByTestId("placeholder-项目名称")).not.toBeInTheDocument();
  });

  it("shows empty hint when no matches", () => {
    render(<PlaceholderPicker placeholders={SAMPLE} onInsert={() => {}} />);
    const input = screen.getByTestId("placeholder-search");
    fireEvent.change(input, { target: { value: "不存在的key" } });
    expect(screen.getByText("无匹配占位符")).toBeInTheDocument();
  });

  it("shows count in header", () => {
    render(<PlaceholderPicker placeholders={SAMPLE} onInsert={() => {}} />);
    expect(screen.getByText(/占位符面板（4）/)).toBeInTheDocument();
  });
});
