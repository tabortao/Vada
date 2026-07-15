/**
 * FilterSelector 组件测试
 *
 * 覆盖：
 * - 默认渲染：触发器显示"筛选"
 * - 点击状态选项触发 onChange
 * - 点击优先级选项触发 onChange
 * - 点击"仅逾期"切换
 * - 点击"仅收藏"切换
 * - className 透传
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterSelector } from "../FilterSelector";
import type { TaskExtraFilter } from "@/lib/filter";

// v2.6.20：mock 任务状态字典
vi.mock("@/hooks/useTaskStatuses", () => {
  const sampleStatuses = [
    { id: "s1", value: "todo", label: "待办", icon: "⏳", color: "#64748B", kind: "active", sort_order: 0, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s2", value: "doing", label: "进行中", icon: "📋", color: "#3B82F6", kind: "active", sort_order: 1, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s3", value: "short_term", label: "短期", icon: "📋", color: "#06B6D4", kind: "active", sort_order: 2, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s4", value: "long_term", label: "长期", icon: "🤔", color: "#8B5CF6", kind: "active", sort_order: 3, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s5", value: "done", label: "已完成", icon: "✅", color: "#10B981", kind: "completed", sort_order: 4, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s6", value: "cancelled", label: "已取消", icon: "🚫", color: "#EF4444", kind: "cancelled", sort_order: 5, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  ];
  return {
    useTaskStatuses: () => ({ data: sampleStatuses }),
    useTaskStatus: () => null,
    useTaskStatusOptions: () => sampleStatuses.map((s) => ({
      value: s.value, label: s.label, color: s.color, kind: s.kind, icon: s.icon, is_system: s.is_system, sort_order: s.sort_order,
    })),
    useTaskStatusMap: () => new Map(sampleStatuses.map((s) => [s.value, s])),
    useCreateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useUpdateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useDeleteTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useReorderTaskStatuses: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  };
});

describe("FilterSelector", () => {
  it("渲染触发器", () => {
    render(<FilterSelector value={{}} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /筛选/ })).toBeInTheDocument();
  });

  it("无筛选时触发器仅显示'筛选'文字", () => {
    render(<FilterSelector value={{}} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /筛选/ })).toBeInTheDocument();
  });

  it("有 status 时触发器文本包含'状态'字样", () => {
    render(
      <FilterSelector value={{ status: "doing" }} onChange={() => {}} />
    );
    expect(screen.getByText(/进行中/)).toBeInTheDocument();
  });

  it("点击'待办'状态选项触发 onChange（status=todo）", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<FilterSelector value={{}} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /筛选/ }));
    const todoItem = await screen.findByText("待办");
    await user.click(todoItem);

    expect(onChange).toHaveBeenCalledWith({ status: "todo" });
  });

  it("再次点击同一状态项应取消筛选（变回空 status）", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<FilterSelector value={{ status: "todo" }} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /筛选/ }));
    const todoItem = await screen.findByText("待办");
    await user.click(todoItem);

    expect(onChange).toHaveBeenCalledWith({});
  });

  it("点击优先级 P0 触发 onChange（priority=0）", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<FilterSelector value={{}} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /筛选/ }));
    const p0Item = await screen.findByText("P0");
    await user.click(p0Item);

    expect(onChange).toHaveBeenCalledWith({ priority: 0 });
  });

  it("点击'仅逾期'切换 overdueOnly", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<FilterSelector value={{}} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /筛选/ }));
    const overdueItem = await screen.findByText("仅逾期");
    await user.click(overdueItem);

    expect(onChange).toHaveBeenCalledWith({ overdueOnly: true });
  });

  it("点击'仅收藏'切换 favoriteOnly", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<FilterSelector value={{}} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /筛选/ }));
    const favItem = await screen.findByText("仅收藏");
    await user.click(favItem);

    expect(onChange).toHaveBeenCalledWith({ favoriteOnly: true });
  });

  it("className 透传到触发器", () => {
    render(
      <FilterSelector
        value={{}}
        onChange={() => {}}
        className="custom-filter"
      />
    );
    expect(screen.getByRole("button", { name: /筛选/ })).toHaveClass(
      "custom-filter"
    );
  });

  it("复合筛选：status + priority 同时存在时 onChange 保留两者", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const initial: TaskExtraFilter = { status: "doing" };
    render(<FilterSelector value={initial} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /筛选/ }));
    const p1Item = await screen.findByText("P1");
    await user.click(p1Item);

    expect(onChange).toHaveBeenCalledWith({ status: "doing", priority: 1 });
  });
});
