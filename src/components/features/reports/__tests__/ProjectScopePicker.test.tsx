import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ProjectScopePicker } from "../ProjectScopePicker";

// 模拟 useProjects 返回固定项目列表
vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({
    data: [
      { id: "p1", name: "海绵城市", folder_path: "D:\\Projects\\sponge" },
      { id: "p2", name: "智慧园区", folder_path: "D:\\Projects\\park" },
    ],
    isLoading: false,
  }),
}));

function renderWithQuery(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("ProjectScopePicker", () => {
  it("renders trigger and shows all + project options when opened", () => {
    renderWithQuery(
      <ProjectScopePicker value={{ kind: "all" }} onChange={vi.fn()} />,
    );
    expect(screen.getByTestId("project-scope-picker")).toBeInTheDocument();
    expect(screen.getByTestId("scope-trigger")).toHaveTextContent("全部项目");
    // 打开 dropdown 验证选项
    fireEvent.click(screen.getByTestId("scope-trigger"));
    expect(screen.getByTestId("scope-option-all")).toHaveTextContent("全部项目");
    expect(screen.getByTestId("scope-option-p1")).toHaveTextContent("海绵城市");
    expect(screen.getByTestId("scope-option-p2")).toHaveTextContent("智慧园区");
  });

  it("选择「全部项目」触发 onChange({ kind: 'all' })", () => {
    const onChange = vi.fn();
    renderWithQuery(
      <ProjectScopePicker
        value={{ kind: "project", project_id: "p1" }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByTestId("scope-trigger"));
    fireEvent.click(screen.getByTestId("scope-option-all"));
    expect(onChange).toHaveBeenCalledWith({ kind: "all" });
  });

  it("选择具体项目触发 onChange({ kind: 'project', project_id: ... })", () => {
    const onChange = vi.fn();
    renderWithQuery(
      <ProjectScopePicker value={{ kind: "all" }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByTestId("scope-trigger"));
    fireEvent.click(screen.getByTestId("scope-option-p1"));
    expect(onChange).toHaveBeenCalledWith({
      kind: "project",
      project_id: "p1",
    });
  });
});
