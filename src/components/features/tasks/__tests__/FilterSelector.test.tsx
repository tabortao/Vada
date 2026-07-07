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
