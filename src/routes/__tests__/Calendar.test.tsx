/**
 * Calendar 路由集成测试（v2.6.12 / T-1061）
 *
 * 重点验证 4 视图切换器真的切换内容区（v2.1.0 bug 防御：组件 + 单测通过 ≠ 实际生效）。
 *
 * 覆盖：
 * - 默认渲染月视图（CalendarViewSwitcher 高亮月视图）
 * - 切换到年/周/日程视图：CalendarXxxView 真的渲染
 * - + 新建按钮 → TaskFormDialog 打开
 * - 上一期间 / 今天 / 下一期间按钮工作
 * - 任务点击触发编辑对话框
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarPage } from "../Calendar";

// ---- mock 数据 ----
const sampleProjects = [
  {
    id: "p1",
    name: "Vada",
    code: "VADA",
    type: "dev",
    phase: "doing",
    client: null,
    start_date: null,
    end_date: null,
    status: "active",
    archived_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Vada",
    color: "#5B5BD6",
  },
];

const sampleTasks = [
  {
    id: "t1",
    project_id: "p1",
    title: "完成 M3-C 报告",
    description: null,
    priority: 1,
    status: "todo",
    due_date: "2026-07-15T08:00:00.000Z",
    started_at: null,
    completed_at: null,
    estimated_minutes: 60,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    tag_ids: [],
  },
];

// ---- mock hooks ----
const mockList = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({ data: mockList(), isLoading: false }),
  useCreateTask: () => ({ mutateAsync: mockCreate, mutate: mockCreate }),
  useUpdateTask: () => ({ mutateAsync: mockUpdate, mutate: mockUpdate }),
  useCompleteTask: () => ({ mutate: vi.fn() }),
  useDeleteTask: () => ({ mutate: vi.fn() }),
  useMoveTask: () => ({ mutate: vi.fn() }),
  useSetTaskStatus: () => ({ mutate: vi.fn() }),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: sampleProjects }),
  useProject: () => ({ data: sampleProjects[0] }),
}));

// v2.32.2：Calendar 读取 settings.calendar_hide_weekends（默认显示完整 7 天）
vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: undefined }),
  useUpdateSettings: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
}));

// 简化 TaskFormDialog 子组件（避免 Radix Dialog 在 jsdom 的复杂性）
vi.mock("@/components/features/tasks/TaskFormDialog", () => ({
  TaskFormDialog: ({ open, onSubmit }: { open: boolean; onSubmit: (input: unknown) => Promise<void> }) => {
    if (!open) return null;
    return (
      <div data-testid="task-form-dialog-stub">
        <button
          data-testid="task-form-dialog-submit"
          onClick={() => onSubmit({ title: "stub" })}
        >
          提交
        </button>
      </div>
    );
  },
}));

function wrap(initialPath = "/calendar") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter initialEntries={[initialPath]}>
      <QueryClientProvider client={qc}>
        <Routes>
          <Route path="/calendar" element={<CalendarPage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  // v2.30.8：固定系统时间为 2026-07-15（夹具 due_date 所在月份），
  // 否则日历默认 cursor 跟随真实"今天"，跨月后 cal-month-task-t1 不再渲染 → 用例必红。
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 6, 15, 10, 0, 0));
  mockList.mockReturnValue(sampleTasks);
  mockCreate.mockResolvedValue({});
  mockUpdate.mockResolvedValue({});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Calendar route - 4 视图切换 (v2.6.12)", () => {
  it("默认渲染月视图（CalendarViewSwitcher 高亮月视图）", () => {
    render(wrap());
    expect(screen.getByTestId("cal-view-month")).toHaveAttribute("aria-pressed", "true");
    // 月视图渲染了 42 格
    const cells = screen.getAllByTestId(/^cal-month-day-2026-/);
    expect(cells.length).toBe(42);
  });

  it("切换到年视图 → CalendarYearView 真的渲染（v2.1.0 bug 防御）", async () => {
    const user = userEvent.setup();
    render(wrap());
    await user.click(screen.getByTestId("cal-view-year"));
    // CalendarViewSwitcher 高亮年视图
    expect(screen.getByTestId("cal-view-year")).toHaveAttribute("aria-pressed", "true");
    // CalendarYearView 真的渲染（12 个月份卡片）
    expect(screen.getByTestId("calendar-year-view")).toBeInTheDocument();
    expect(screen.getByTestId("cal-year-month-0")).toBeInTheDocument();
  });

  it("切换到周视图 → CalendarWeekView 真的渲染", async () => {
    const user = userEvent.setup();
    render(wrap());
    await user.click(screen.getByTestId("cal-view-week"));
    expect(screen.getByTestId("cal-view-week")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("calendar-week-view")).toBeInTheDocument();
  });

  it("切换到日程视图 → CalendarAgendaView 真的渲染", async () => {
    const user = userEvent.setup();
    render(wrap());
    await user.click(screen.getByTestId("cal-view-agenda"));
    expect(screen.getByTestId("cal-view-agenda")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("calendar-agenda-view")).toBeInTheDocument();
  });

  it("+ 新建按钮 → TaskFormDialog 打开", async () => {
    const user = userEvent.setup();
    render(wrap());
    expect(screen.queryByTestId("task-form-dialog-stub")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("cal-create-btn"));
    expect(screen.getByTestId("task-form-dialog-stub")).toBeInTheDocument();
  });

  it("'今天'按钮不报错", async () => {
    const user = userEvent.setup();
    render(wrap());
    await user.click(screen.getByTestId("cal-today-btn"));
    // 切换后月视图仍正常渲染
    expect(screen.getAllByTestId(/^cal-month-day-2026-/).length).toBe(42);
  });

  it("上一期间 / 下一期间按钮工作（v2.6.12：cursor 变化）", async () => {
    const user = userEvent.setup();
    render(wrap());
    // 默认 cursor 是今天
    const beforeLabel = screen.getByTestId("cal-cursor-label").textContent;
    await user.click(screen.getByTestId("cal-prev-btn"));
    const afterPrevLabel = screen.getByTestId("cal-cursor-label").textContent;
    expect(afterPrevLabel).not.toBe(beforeLabel);

    await user.click(screen.getByTestId("cal-next-btn"));
    await user.click(screen.getByTestId("cal-next-btn"));
    const afterNextLabel = screen.getByTestId("cal-cursor-label").textContent;
    expect(afterNextLabel).not.toBe(beforeLabel);
  });

  it("cursor 标签根据视图模式显示正确内容", async () => {
    const user = userEvent.setup();
    render(wrap());
    // 默认月视图：显示 "X月"
    expect(screen.getByTestId("cal-cursor-label").textContent).toMatch(/月$/);

    // 切到年视图
    await user.click(screen.getByTestId("cal-view-year"));
    expect(screen.getByTestId("cal-cursor-label").textContent).toMatch(/年$/);
  });

  it("点击月视图中的任务 → 编辑对话框打开", async () => {
    const user = userEvent.setup();
    render(wrap());
    // t1 due_date = 2026-07-15T08:00:00，应在 7-15 月格
    const taskBtn = screen.getByTestId("cal-month-task-t1");
    await user.click(taskBtn);
    expect(screen.getByTestId("task-form-dialog-stub")).toBeInTheDocument();
  });
});
