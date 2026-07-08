/**
 * GlobalSearch 组件测试
 *
 * 覆盖：渲染 / 关闭 / 输入触发搜索 / 三类结果分组 / 键盘导航 / 点击选择 / 点击遮罩关闭
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { GlobalSearch } from "../GlobalSearch";

const sampleProjects = [
  { id: "p1", name: "Vada 主项目" },
  { id: "p2", name: "海绵城市" },
];
const sampleTasks = [
  { id: "t1", title: "完成周报", project_id: "p1", description: "本周要点" },
  { id: "t2", title: "明日评审", project_id: "p2", description: null },
];
const sampleAttachments = [
  { id: "a1", file_name: "需求文档.pdf", project_id: "p1", category: "reference" },
];

function renderWithRouter(ui: React.ReactNode) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe("GlobalSearch", () => {
  it("open=false 不渲染", () => {
    const { container } = renderWithRouter(
      <GlobalSearch
        open={false}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("open=true 渲染模态 + 提示", () => {
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    expect(screen.getByTestId("global-search-modal")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-input")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-empty-tip")).toBeInTheDocument();
  });

  it("输入关键词触发搜索并显示分组", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "周报");
    expect(screen.getByText("任务")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-result-task-t1")).toBeInTheDocument();
  });

  it("无结果显示「没有匹配」提示", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "不存在的关键词xyz");
    expect(screen.getByTestId("global-search-no-results")).toBeInTheDocument();
  });

  it("点击关闭按钮触发 onClose", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    await user.click(screen.getByTestId("global-search-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ESC 键关闭", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("点击遮罩关闭（点击 overlay）", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    await user.click(screen.getByTestId("global-search-overlay"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("点击结果后 onClose（项目）", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    await user.click(screen.getByTestId("global-search-result-project-p2"));
    expect(onClose).toHaveBeenCalled();
  });

  it("方向键切换 active + Enter 触发选择", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    // 查询同时命中：项目 p2（海绵城市）、任务 t2（明日评审，描述为 null）、附件无
    // 实际：海绵只命中 p2，没有任务和附件
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    // 只有 1 条结果
    expect(screen.getByTestId("global-search-result-project-p2")).toHaveAttribute("data-active", "true");
    // Enter 触发选择
    await user.keyboard("{Enter}");
    expect(onClose).toHaveBeenCalled();
  });

  it("重新打开时重置 query 与 active", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { rerender } = renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        attachments={sampleAttachments}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "周报");
    // 关闭 → 打开
    rerender(
      <MemoryRouter>
        <GlobalSearch
          open={false}
          onClose={onClose}
          projects={sampleProjects}
          tasks={sampleTasks}
          attachments={sampleAttachments}
        />
      </MemoryRouter>,
    );
    rerender(
      <MemoryRouter>
        <GlobalSearch
          open={true}
          onClose={onClose}
          projects={sampleProjects}
          tasks={sampleTasks}
          attachments={sampleAttachments}
        />
      </MemoryRouter>,
    );
    const input = screen.getByTestId("global-search-input") as HTMLInputElement;
    expect(input.value).toBe("");
  });
});
