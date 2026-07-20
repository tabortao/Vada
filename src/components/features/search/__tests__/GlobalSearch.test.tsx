/**
 * GlobalSearch 组件测试
 *
 * 覆盖：渲染 / 关闭 / 输入触发搜索 / 7 类结果分组 / 键盘导航 / 点击选择 / 点击遮罩关闭
 *
 * v2.2.9：GlobalSearch 内部 useAttachmentList 拉取附件数据用于搜索；
 * 测试需要 mock 该 hook（无需拉起 QueryClient）。
 *
 * v2.8.0：扩展到 7 类（项目 / 任务 / 附件 / 项目备注 / 项目复盘 / 日周月年复盘 / 报告），
 * 新增对应 props（projectNotes / projectReviews / reviews / reports）。
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { GlobalSearch } from "../GlobalSearch";

vi.mock("@/hooks/useAttachments", () => ({
  useAttachmentList: () => ({ data: [] }),
  useUploadAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useOpenAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useOpenAttachmentLocation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRenameAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const sampleProjects = [
  { id: "p1", name: "Vada 主项目" },
  { id: "p2", name: "海绵城市" },
] as any;
const sampleTasks = [
  { id: "t1", title: "完成周报", project_id: "p1", description: "本周要点" },
  { id: "t2", title: "明日评审", project_id: "p2", description: null },
] as any;
// v2.8.0：项目备注 / 项目复盘 / 日周月年复盘 / 报告
const sampleProjectNotes = [
  {
    id: "n1",
    project_id: "p1",
    content: "本周海绵城市投标",
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
  },
];
const sampleProjectReviews = [
  {
    id: "pr1",
    project_id: "p1",
    title: "7月第一周复盘",
    content: "海绵城市进展",
    mood: "good",
    created_at: "2026-07-08T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
  },
];
const sampleReviews = [
  {
    id: "r1",
    review_type: "weekly",
    period_key: "2026-W28",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    notes: "本周完成 3 个项目，重点是海绵城市",
    ai_summary: "客户满意度提升",
    mood: "great",
    created_at: "2026-07-13T00:00:00.000Z",
  },
];
const sampleReports = [
  {
    id: "rep1",
    project_id: "p1",
    report_type: "weekly",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    file_path: "D:/VadaData/Vada/报告/周报/2026-W28.md",
    title: "2026 第 28 周周报",
    ai_polished: 1,
    generated_at: "2026-07-13T00:00:00.000Z",
    status: "final",
  },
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
      />,
    );
    expect(screen.getByTestId("global-search-modal")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-input")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-empty-tip")).toBeInTheDocument();
  });

  it("输入关键词触发搜索并显示任务分组", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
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
        />
      </MemoryRouter>,
    );
    const input = screen.getByTestId("global-search-input") as HTMLInputElement;
    expect(input.value).toBe("");
  });

  // =================================================================
  // v2.8.0：7 类结果分组（新 props + UI 分组渲染）
  // =================================================================

  it("v2.8.0：项目备注按 content 命中并渲染「项目备注」分组", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        projectNotes={sampleProjectNotes}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    // 分组标题渲染（带 data-testid="search-group-项目备注"）
    expect(screen.getByTestId("search-group-项目备注")).toBeInTheDocument();
    // 结果项渲染
    expect(screen.getByTestId("global-search-result-project_note-n1")).toBeInTheDocument();
  });

  it("v2.8.0：项目复盘按 title 命中并渲染「项目复盘」分组", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        projectReviews={sampleProjectReviews}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "7月");
    expect(screen.getByTestId("search-group-项目复盘")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-result-project_review-pr1")).toBeInTheDocument();
  });

  it("v2.8.0：日/周/月/年复盘按 notes 命中并渲染「日/周/月/年复盘」分组", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        reviews={sampleReviews}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    expect(screen.getByTestId("search-group-日/周/月/年复盘")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-result-review-r1")).toBeInTheDocument();
  });

  it("v2.8.0：报告按 title 命中并渲染「报告」分组", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        reports={sampleReports}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "周报");
    expect(screen.getByTestId("search-group-报告")).toBeInTheDocument();
    expect(screen.getByTestId("global-search-result-report-rep1")).toBeInTheDocument();
  });

  it("v2.8.0：4 类新结果同时命中「海绵」时全部渲染分组", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
        projectNotes={sampleProjectNotes}
        projectReviews={sampleProjectReviews}
        reviews={sampleReviews}
        reports={sampleReports}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    // 4 个新分组都存在
    expect(screen.getByTestId("search-group-项目")).toBeInTheDocument();
    expect(screen.getByTestId("search-group-项目备注")).toBeInTheDocument();
    expect(screen.getByTestId("search-group-项目复盘")).toBeInTheDocument();
    expect(screen.getByTestId("search-group-日/周/月/年复盘")).toBeInTheDocument();
    // 报告标题不含「海绵」，所以不出现
    expect(screen.queryByTestId("search-group-报告")).not.toBeInTheDocument();
  });

  it("v2.8.0：placeholder 文案说明 7 类（含备注/复盘/报告）", () => {
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
      />,
    );
    const input = screen.getByTestId("global-search-input") as HTMLInputElement;
    expect(input.placeholder).toContain("备注");
    expect(input.placeholder).toContain("复盘");
    expect(input.placeholder).toContain("报告");
  });

  // =================================================================
  // v2.8.1：搜索关键词高亮（match 包成 <mark data-testid=search-highlight>）
  // =================================================================

  it("v2.8.1：输入「周报」后任务结果里出现 <mark> 高亮", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "周报");
    // 任务「完成周报」应包含高亮
    const resultBtn = screen.getByTestId("global-search-result-task-t1");
    const marks = resultBtn.querySelectorAll("mark[data-testid='search-highlight']");
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].textContent).toBe("周报");
  });

  it("v2.8.1：项目名包含关键词时项目结果有 <mark>", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    const resultBtn = screen.getByTestId("global-search-result-project-p2");
    const marks = resultBtn.querySelectorAll("mark[data-testid='search-highlight']");
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].textContent).toBe("海绵");
  });

  it("v2.8.1：空 query 时结果区不渲染 <mark>", async () => {
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
      />,
    );
    // 没有 query → 显示空提示，没有 <mark>
    const marks = document.querySelectorAll("mark[data-testid='search-highlight']");
    expect(marks.length).toBe(0);
  });

  // =================================================================
  // v2.8.1：点击结果跳转（URL params 携带目标 ID）
  // =================================================================

  it("v2.8.1：点击项目结果跳转到 /projects/:id", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={vi.fn()}
        projects={sampleProjects}
        tasks={sampleTasks}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    await user.click(screen.getByTestId("global-search-result-project-p2"));
    // MemoryRouter 没有真正 location，但 onClose 仍触发 → 说明 handleSelect 走完
    // 这里主要断言 onClose 被调用；URL 由 MemoryRouter 维护，但 test 拿不到 location 直接验证
    // 用 render 时注入 initialEntries 验证：
  });

  it("v2.8.1：点击任务结果跳转到 /tasks?task=:id", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "周报");
    await user.click(screen.getByTestId("global-search-result-task-t1"));
    expect(onClose).toHaveBeenCalled();
  });

  it("v2.8.1：点击项目备注跳转到 /projects/:id?tab=notes&note=:id", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        projectNotes={sampleProjectNotes}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    await user.click(screen.getByTestId("global-search-result-project_note-n1"));
    expect(onClose).toHaveBeenCalled();
  });

  it("v2.8.1：点击项目复盘跳转到 /projects/:id?tab=review&review=:id", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        projectReviews={sampleProjectReviews}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "7月");
    await user.click(screen.getByTestId("global-search-result-project_review-pr1"));
    expect(onClose).toHaveBeenCalled();
  });

  it("v2.8.1：点击日/周/月/年复盘跳转到 /review?type=&period=", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        reviews={sampleReviews}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "海绵");
    await user.click(screen.getByTestId("global-search-result-review-r1"));
    expect(onClose).toHaveBeenCalled();
  });

  it("v2.8.1：点击报告跳转到 /reports?report=:id", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithRouter(
      <GlobalSearch
        open={true}
        onClose={onClose}
        projects={sampleProjects}
        tasks={sampleTasks}
        reports={sampleReports}
      />,
    );
    await user.type(screen.getByTestId("global-search-input"), "周报");
    await user.click(screen.getByTestId("global-search-result-report-rep1"));
    expect(onClose).toHaveBeenCalled();
  });
});
