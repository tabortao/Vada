/**
 * SortSelector 组件测试
 *
 * 覆盖：
 * - 默认渲染：触发器显示当前 key / order 文本
 * - 点击 key 选项 → 触发 onChange（key）
 * - 点击 order 选项 → 触发 onChange（order）
 * - 触发器按钮可访问（aria 角色 / 标签）
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SortSelector, type SortSelectorValue } from "../SortSelector";

describe("SortSelector", () => {
  const defaultValue: SortSelectorValue = { key: "due_date", order: "asc" };

  it("渲染触发器并显示当前 key / order 文本", () => {
    render(<SortSelector value={defaultValue} onChange={() => {}} />);
    // 触发器文本：显示 "按截止日期 · 升序"
    expect(screen.getByRole("button", { name: /排序/ })).toBeInTheDocument();
  });

  it("显示 '创建时间' 标签当 key 为 created_at", () => {
    render(
      <SortSelector
        value={{ key: "created_at", order: "desc" }}
        onChange={() => {}}
      />
    );
    // 触发器文本包含 "创建时间" 和 "降序"
    expect(screen.getByText(/创建时间/)).toBeInTheDocument();
    expect(screen.getByText(/降序/)).toBeInTheDocument();
  });

  it("显示 '优先级' 标签当 key 为 priority", () => {
    render(
      <SortSelector
        value={{ key: "priority", order: "asc" }}
        onChange={() => {}}
      />
    );
    expect(screen.getByText(/优先级/)).toBeInTheDocument();
  });

  it("点击 '按优先级' 菜单项触发 onChange（key 切换为 priority，order 保持）", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SortSelector value={defaultValue} onChange={onChange} />);

    // 打开下拉菜单
    await user.click(screen.getByRole("button", { name: /排序/ }));

    // 选中"按优先级"菜单项
    const priorityItem = await screen.findByText("按优先级");
    await user.click(priorityItem);

    expect(onChange).toHaveBeenCalledWith({ key: "priority", order: "asc" });
  });

  it("点击 '降序' 菜单项触发 onChange（order 切换为 desc，key 保持）", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SortSelector value={defaultValue} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /排序/ }));

    const descItem = await screen.findByText("降序");
    await user.click(descItem);

    expect(onChange).toHaveBeenCalledWith({ key: "due_date", order: "desc" });
  });

  it("自定义 className 透传到触发器", () => {
    render(
      <SortSelector
        value={defaultValue}
        onChange={() => {}}
        className="custom-sort"
      />
    );
    expect(screen.getByRole("button", { name: /排序/ })).toHaveClass("custom-sort");
  });
});
