/**
 * TimelineView 组件测试（v2.30.3）
 *
 * 覆盖：
 * - 工具栏筛选胶囊（全部 / 逾期 / 进行中 / 已完成 / 今日到期）与计数
 * - 点击筛选胶囊只保留对应任务行
 * - 任务行左侧信息（开始 / 结束 / 完成时间、标签）与右侧任务条
 * - 搜索（标题 / 标签）
 * - 分页（下一页只渲染剩余任务）
 * - 空状态
 *
 * 日期使用相对"今天"生成，避免测试随系统日期失效。
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TimelineView } from "../TimelineView";
import { PRIORITY_COLORS } from "@/lib/format";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";
import type { TaskStatus } from "@/types/taskStatus";

/** 相对今天偏移 n 天的 ISO 字符串（本地 09:00） */
function isoOffset(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    project_id: null,
    description: null,
    priority: 2,
    status: "todo",
    due_date: null,
    started_at: isoOffset(-3),
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: isoOffset(-5),
    updated_at: isoOffset(-5),
    tag_ids: [],
    ...overrides,
  };
}

const tags: Tag[] = [
  {
    id: "tag-work",
    name: "工作",
    color: "#3B82F6",
    scope: "task",
    created_at: isoOffset(-30),
    sort_order: 0,
    pinned: 0,
  },
  {
    id: "tag-life",
    name: "生活",
    color: "#F59E0B",
    scope: "task",
    created_at: isoOffset(-30),
    sort_order: 0,
    pinned: 0,
  },
];

const baseTasks: Task[] = [
  makeTask({
    id: "overdue",
    title: "逾期任务",
    due_date: isoOffset(-1),
    tag_ids: ["tag-work"],
  }),
  makeTask({
    id: "doing",
    title: "进行中任务",
    status: "doing",
    due_date: isoOffset(3),
    tag_ids: ["tag-life"],
  }),
  makeTask({
    id: "done",
    title: "已完成任务",
    status: "done",
    due_date: isoOffset(-2),
    completed_at: isoOffset(-2),
  }),
  makeTask({ id: "today", title: "今日到期任务", due_date: isoOffset(0) }),
];

const emptyStatusMap = new Map<string, TaskStatus>();

function renderView(tasks: Task[] = baseTasks, overrides: Partial<Parameters<typeof TimelineView>[0]> = {}) {
  const onOpenDetail = vi.fn();
  const onComplete = vi.fn();
  render(
    <TimelineView
      tasks={tasks}
      tags={tags}
      statusMap={emptyStatusMap}
      sort={{ key: "priority", order: "asc" }}
      onSortChange={() => {}}
      onOpenDetail={onOpenDetail}
      onComplete={onComplete}
      {...overrides}
    />,
  );
  return { onOpenDetail, onComplete };
}

describe("TimelineView - 筛选", () => {
  it("渲染 5 个筛选胶囊与正确计数（全部不含已完成）", () => {
    renderView();

    expect(screen.getByTestId("timeline-filter-all")).toHaveTextContent("全部3");
    expect(screen.getByTestId("timeline-filter-overdue")).toHaveTextContent("逾期1");
    expect(screen.getByTestId("timeline-filter-doing")).toHaveTextContent("进行中1");
    expect(screen.getByTestId("timeline-filter-completed")).toHaveTextContent("已完成1");
    expect(screen.getByTestId("timeline-filter-dueToday")).toHaveTextContent("今日到期1");
  });

  it("全部页面不显示已完成任务，已完成需单独筛选", () => {
    renderView();
    expect(screen.getByTestId("timeline-row-overdue")).toBeInTheDocument();
    expect(screen.queryByTestId("timeline-row-done")).not.toBeInTheDocument();
  });

  it("点击「逾期」只保留逾期任务行", () => {
    renderView();
    fireEvent.click(screen.getByTestId("timeline-filter-overdue"));

    expect(screen.getByTestId("timeline-row-overdue")).toBeInTheDocument();
    expect(screen.queryByTestId("timeline-row-doing")).not.toBeInTheDocument();
    expect(screen.queryByTestId("timeline-row-done")).not.toBeInTheDocument();
    expect(screen.queryByTestId("timeline-row-today")).not.toBeInTheDocument();
  });

  it("点击「已完成」只保留已完成任务，并显示完成时间", () => {
    renderView();
    fireEvent.click(screen.getByTestId("timeline-filter-completed"));

    const row = screen.getByTestId("timeline-row-done");
    expect(row).toHaveTextContent("已完成任务");
    expect(row).toHaveTextContent("完成");
    expect(screen.getByTestId("timeline-bar-done")).toHaveTextContent("100%");
  });

  it("优先级筛选仅保留对应优先级任务", () => {
    const tasks = [
      makeTask({ id: "p0", title: "P0 任务", priority: 0 }),
      makeTask({ id: "p2", title: "P2 任务", priority: 2 }),
    ];
    renderView(tasks);

    fireEvent.change(screen.getByTestId("timeline-priority"), { target: { value: "0" } });
    expect(screen.getByTestId("timeline-row-p0")).toBeInTheDocument();
    expect(screen.queryByTestId("timeline-row-p2")).not.toBeInTheDocument();
  });
});

describe("TimelineView - 搜索 / 分页 / 空状态", () => {
  it("按标签名搜索并叠加筛选", () => {
    renderView();

    fireEvent.change(screen.getByTestId("timeline-search"), { target: { value: "生活" } });
    expect(screen.getByTestId("timeline-row-doing")).toBeInTheDocument();
    expect(screen.queryByTestId("timeline-row-overdue")).not.toBeInTheDocument();
    expect(screen.getByTestId("timeline-filter-all")).toHaveTextContent("全部1");
  });

  it("分页：默认 20 条，下一页渲染剩余任务", () => {
    const tasks = Array.from({ length: 25 }, (_, i) =>
      makeTask({
        id: `t${i + 1}`,
        title: `任务 ${i + 1}`,
        due_date: isoOffset(i - 5),
      }),
    );
    renderView(tasks);

    expect(screen.getAllByTestId(/timeline-row-/)).toHaveLength(20);
    expect(screen.getByTestId("timeline-range")).toHaveTextContent("第 1-20 条 / 共 25 条");

    fireEvent.click(screen.getByTestId("timeline-next"));
    expect(screen.getAllByTestId(/timeline-row-/)).toHaveLength(5);
    expect(screen.getByTestId("timeline-page")).toHaveTextContent("第 2 / 2 页");
  });

  it("无任务时显示空状态", () => {
    renderView([]);
    expect(screen.getByTestId("timeline-empty")).toHaveTextContent("没有符合条件的任务");
  });
});

describe("TimelineView - 今天标注（v2.30.4）", () => {
  it("表头在今天列标注「今天」，且只出现一次", () => {
    renderView();
    const today = screen.getByTestId("timeline-today");
    expect(today).toHaveTextContent("今天");
    expect(screen.getAllByTestId("timeline-today")).toHaveLength(1);
  });

  it("点击「今天」按钮不会报错，今天列仍存在（v2.30.5）", () => {
    renderView();
    fireEvent.click(screen.getByTestId("timeline-jump-today"));
    expect(screen.getAllByTestId("timeline-today")).toHaveLength(1);
  });
});

describe("TimelineView - 今天居中 / 省略段（v2.30.6）", () => {
  it("挂载后横向滚动位置为 0（今天列由窗口构造保证居中）", () => {
    renderView();
    expect(screen.getByTestId("timeline-scroll")).toHaveProperty("scrollLeft", 0);
  });

  it("整段早于窗口的历史任务用左侧省略段表示，不再凭空消失", () => {
    const tasks = [
      makeTask({
        id: "old",
        title: "老任务",
        started_at: isoOffset(-90),
        due_date: isoOffset(-89),
      }),
    ];
    renderView(tasks);
    expect(screen.getByTestId("timeline-bar-old")).toHaveAttribute("data-mode", "pastFiller");
  });

  it("整段晚于窗口的未来任务用右侧省略段表示", () => {
    const tasks = [
      makeTask({ id: "future", title: "未来任务", started_at: isoOffset(120), due_date: isoOffset(121) }),
    ];
    renderView(tasks);
    expect(screen.getByTestId("timeline-bar-future")).toHaveAttribute("data-mode", "futureFiller");
  });

  it("跨出窗口两端的长期任务：两端显示省略纹理", () => {
    const tasks = [
      makeTask({ id: "long", title: "长期任务", started_at: isoOffset(-200), due_date: isoOffset(200) }),
    ];
    renderView(tasks);
    const bar = screen.getByTestId("timeline-bar-long");
    expect(bar).toHaveAttribute("data-mode", "solid");
    expect(screen.getByTestId("timeline-bar-elided-start-long")).toBeInTheDocument();
    expect(screen.getByTestId("timeline-bar-elided-end-long")).toBeInTheDocument();
  });
});

describe("TimelineView - 卡死修复（v2.30.7）", () => {
  it("滚动容器宽度由父级决定（w-0 + min-w-full），不会被画布内容反向撑宽", () => {
    renderView();
    const scroll = screen.getByTestId("timeline-scroll");
    // 画布含 30 天横向滚动余量，必然比视口宽；若容器宽度被内容撑开，
    // 会形成「测量 → 画布更宽 → 再测量」的正反馈并锁死主线程
    expect(scroll.className).toContain("w-0");
    expect(scroll.className).toContain("min-w-full");
    expect(screen.getByTestId("timeline-view").className).toContain("min-w-0");
  });
});

describe("TimelineView - 任务条颜色", () => {
  /** jsdom 会把内联 hex 转成 rgba，这里只比较 RGB 部分 */
  function rgbOf(hex: string): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}`;
  }

  it("任务条颜色按优先级编码（P0 与 P2 不同）", () => {
    const tasks = [
      makeTask({ id: "p0", title: "P0 任务", priority: 0 }),
      makeTask({ id: "p2", title: "P2 任务", priority: 2 }),
    ];
    renderView(tasks);

    const p0Bar = screen.getByTestId("timeline-bar-p0");
    const p2Bar = screen.getByTestId("timeline-bar-p2");
    expect(p0Bar.getAttribute("style")).toContain(rgbOf(PRIORITY_COLORS[0]));
    expect(p2Bar.getAttribute("style")).toContain(rgbOf(PRIORITY_COLORS[2]));
    expect(PRIORITY_COLORS[0]).not.toBe(PRIORITY_COLORS[2]);
  });
});

describe("TimelineView - 交互", () => {
  it("点击任务信息打开详情", () => {
    const { onOpenDetail } = renderView();
    fireEvent.click(screen.getByTestId("timeline-info-overdue"));
    expect(onOpenDetail).toHaveBeenCalledWith("overdue");
  });

  it("点击状态圆点触发完成 / 取消完成", () => {
    const { onComplete } = renderView();
    fireEvent.click(screen.getByTestId("timeline-toggle-overdue"));
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ id: "overdue" }));
  });
});
