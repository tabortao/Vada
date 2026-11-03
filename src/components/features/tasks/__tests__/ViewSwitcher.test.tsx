/**
 * ViewSwitcher 组件测试
 *
 * v2.6.12（T-1060）：移除「日历」Tab 后，ViewSwitcher 仅剩 3 个 Tab（列表/看板/项目）。
 * v2.30.2：在「列表」右侧新增「时间轴」Tab（共 4 个）。
 *
 * 覆盖：
 * - 渲染 4 个按钮：列表 / 时间轴 / 看板 / 项目
 * - 点击切换触发 onChange
 * - 当前选项高亮
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ViewSwitcher, type ViewMode } from "../ViewSwitcher";

describe("ViewSwitcher (v2.30.2 4 tabs)", () => {
  it("渲染 4 个视图按钮", () => {
    render(<ViewSwitcher value="list" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /列表/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /时间轴/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /看板/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /项目/ })).toBeInTheDocument();
    // v2.6.12：日历 Tab 已移除
    expect(screen.queryByRole("button", { name: /日历/ })).not.toBeInTheDocument();
  });

  it("点击'看板'触发 onChange('kanban')", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ViewSwitcher value="list" onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /看板/ }));
    expect(onChange).toHaveBeenCalledWith("kanban");
  });

  it("点击'时间轴'触发 onChange('timeline')", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ViewSwitcher value="list" onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /时间轴/ }));
    expect(onChange).toHaveBeenCalledWith("timeline");
  });

  it("点击'列表'触发 onChange('list')", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ViewSwitcher value="kanban" onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /列表/ }));
    expect(onChange).toHaveBeenCalledWith("list");
  });

  it("点击'项目'触发 onChange('project')", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ViewSwitcher value="list" onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /项目/ }));
    expect(onChange).toHaveBeenCalledWith("project");
  });

  it("className 透传到容器", () => {
    const { container } = render(
      <ViewSwitcher value="list" onChange={() => {}} className="custom-switch" />
    );
    expect(container.firstChild).toHaveClass("custom-switch");
  });

  it("所有 ViewMode 枚举值都受支持（v2.30.2 共 4 个）", () => {
    const modes: ViewMode[] = ["list", "timeline", "kanban", "project"];
    for (const m of modes) {
      const { unmount } = render(<ViewSwitcher value={m} onChange={() => {}} />);
      // 当前值按钮应该有高亮（aria-pressed="true" 或类似）
      const label = m === "list"
        ? /列表/
        : m === "timeline"
        ? /时间轴/
        : m === "kanban"
        ? /看板/
        : /项目/;
      const btn = screen.getByRole("button", { name: label });
      expect(btn).toHaveAttribute("aria-pressed", "true");
      unmount();
    }
  });
});
