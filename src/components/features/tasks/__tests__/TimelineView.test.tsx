﻿﻿/**
 * TimelineView 组件测试（v2.30.3）
 *
 * 覆盖：
 * - 工具栏筛选胶囊（全部 / 逾期 / 进行中 / 已完成 / 今日到期）与计数
 * - 点击筛选胶囊只保留对应任务行
 * - 任务行左侧信息（所属项目 / 优先级 / 标签）与右侧任务条
 * - 搜索（标题 / 标签）
 * - 分页（下一页只渲染剩余任务）
 * - 空状态
 * - v2.30.7：任务下方不再显示开始 / 结束时间，改为显示所属项目；每行支持右键菜单
 * - v2.30.7：每行支持拖拽排序（可拖拽包裹层属性 + 包裹层内点击 / 右键不受影响）
 *
 * 日期使用相对"今天"生成，避免测试随系统日期失效。
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { TimelineView } from "../TimelineView";
import { PRIORITY_COLORS } from "@/lib/format";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";
import type { TaskStatus } from "@/types/taskStatus";
import type { TimelineGroupKey } from "@/lib/timelineGroup";

/**
 * v2.30.7：时间轴行右键菜单内部调用 `useTaskStatusOptions()` 渲染「状态 ▸」子菜单。
 * 真实环境该 hook 从 task_statuses 字典返回选项；测试里给出最小字典即可（避免拉起 IPC）。
 */
vi.mock("@/hooks/useTaskStatuses", () => ({
  useTaskStatusOptions: () => [
    { value: "todo", label: "待办", color: "#E5E7EB", kind: "active", icon: null, is_system: true, sort_order: 0 },
    { value: "done", label: "已完成", color: "#D6F0E5", kind: "completed", icon: null, is_system: true, sort_order: 1 },
  ],
}));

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
    project_id: "p1",
    due_date: isoOffset(-1),
    tag_ids: ["tag-work"],
  }),
  makeTask({
    id: "doing",
    title: "进行中任务",
    status: "doing",
    project_id: "p1",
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
  // 无项目 → 左侧应显示「收件箱」
  makeTask({ id: "today", title: "今日到期任务", due_date: isoOffset(0) }),
];

/** 项目列表（行内项目名 / 右键菜单「移动」子菜单需要） */
const baseProjects: Project[] = [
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
    created_at: isoOffset(-30),
    updated_at: isoOffset(-1),
    notes: null,
    folder_path: "D:/VadaData/Vada",
    color: "#5B5BD6",
  },
];

const emptyStatusMap = new Map<string, TaskStatus>();

/** 测试用 QueryClient：右键菜单内部 hooks（更新 / 状态）需要 provider；关闭重试避免噪音 */
function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

function renderView(tasks: Task[] = baseTasks, overrides: Partial<Parameters<typeof TimelineView>[0]> = {}) {
  const onOpenDetail = vi.fn();
  const onComplete = vi.fn();
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  const onMove = vi.fn();
  render(
    <TimelineView
      tasks={tasks}
      tags={tags}
      projects={baseProjects}
      statusMap={emptyStatusMap}
      sort={{ key: "priority", order: "asc" }}
      onSortChange={() => {}}
      onOpenDetail={onOpenDetail}
      onComplete={onComplete}
      onEdit={onEdit}
      onDelete={onDelete}
      onMove={onMove}
      {...overrides}
    />,
    { wrapper },
  );
  return { onOpenDetail, onComplete, onEdit, onDelete, onMove };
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

  it("点击「已完成」只保留已完成任务，且不再显示完成 / 开始 / 结束时间", () => {
    renderView();
    fireEvent.click(screen.getByTestId("timeline-filter-completed"));

    const row = screen.getByTestId("timeline-row-done");
    expect(row).toHaveTextContent("已完成任务");
    // v2.30.7：时间轴不再重复显示文字时间（任务条本身即起止时间可视化）
    expect(within(row).queryByText(/开始 .*/)).not.toBeInTheDocument();
    expect(within(row).queryByText(/结束 .*/)).not.toBeInTheDocument();
    expect(within(row).queryByText(/完成 .*/)).not.toBeInTheDocument();
    expect(screen.getByTestId("timeline-bar-done")).toHaveTextContent("100%");
  });

  it("优先级筛选（图标下拉）仅保留对应优先级任务", async () => {
    const tasks = [
      makeTask({ id: "p0", title: "P0 任务", priority: 0 }),
      makeTask({ id: "p2", title: "P2 任务", priority: 2 }),
    ];
    renderView(tasks);

    const user = userEvent.setup();
    await user.click(screen.getByTestId("timeline-priority"));
    await user.click(await screen.findByTestId("timeline-priority-option-0"));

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

describe("TimelineView - 任务所属项目（v2.30.7）", () => {
  it("任务下方显示所属项目名 + 色点，不再显示开始 / 结束时间", () => {
    renderView();
    const row = screen.getByTestId("timeline-row-overdue");

    expect(screen.getByTestId("timeline-project-overdue")).toHaveTextContent("Vada");
    expect(within(row).getByTestId("timeline-project-dot")).toBeInTheDocument();
    // 用户要求：任务下方不显示开始 / 结束时间
    expect(within(row).queryByText(/开始 .*/)).not.toBeInTheDocument();
    expect(within(row).queryByText(/结束 .*/)).not.toBeInTheDocument();
  });

  it("无所属项目的任务显示「收件箱」", () => {
    renderView();
    expect(screen.getByTestId("timeline-project-today")).toHaveTextContent("收件箱");
  });
});

describe("TimelineView - 右键菜单（v2.30.7）", () => {
  it("右键任务行弹出与列表视图一致的任务菜单", async () => {
    renderView();

    fireEvent.contextMenu(screen.getByTestId("timeline-row-overdue"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");

    expect(within(menu).getByText("编辑")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-move")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-reminder")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-priority")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-status")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-tags")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-focus")).toBeInTheDocument();
  });

  it("点击「编辑」回调携带当前任务", async () => {
    const user = userEvent.setup();
    const { onEdit } = renderView();

    fireEvent.contextMenu(screen.getByTestId("timeline-row-overdue"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    await user.click(within(menu).getByText("编辑"));

    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "overdue" }));
  });

  it("点击「删除」回调携带当前任务", async () => {
    const user = userEvent.setup();
    const { onDelete } = renderView();

    fireEvent.contextMenu(screen.getByTestId("timeline-row-overdue"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    await user.click(within(menu).getByText("删除"));

    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "overdue" }));
  });
});

describe("TimelineView - 拖拽排序（v2.30.7）", () => {
  it("每一行都渲染可拖拽包裹层（cursor-grab + sortable 属性）", () => {
    renderView();

    // 默认「全部」筛选不含已完成任务，因此只校验可见的三行
    for (const id of ["overdue", "doing", "today"]) {
      const wrap = screen.getByTestId(`timeline-sortable-row-${id}`);
      expect(wrap.className).toContain("cursor-grab");
      // dnd-kit useSortable 的 attributes 会标注该元素为可排序项
      expect(wrap).toHaveAttribute("aria-roledescription", "sortable");
    }
  });

  it("拖拽包裹层内部仍是原来的任务行（点击 / 右键交互不受影响）", () => {
    renderView();

    const wrap = screen.getByTestId("timeline-sortable-row-overdue");
    expect(within(wrap).getByTestId("timeline-row-overdue")).toBeInTheDocument();
    // 右键菜单依旧可用
    fireEvent.contextMenu(within(wrap).getByTestId("timeline-row-overdue"), {
      clientX: 100,
      clientY: 200,
    });
    expect(screen.getByTestId("task-context-menu")).toBeInTheDocument();
  });
});

describe("TimelineView - 分组（v2.30.7）", () => {
  /** 带标签的状态字典（按 sort_order 升序），用于验证状态分组顺序 */
  const statusMapWithDict: Map<string, TaskStatus> = new Map([
    [
      "todo",
      {
        id: "s1",
        value: "todo",
        label: "待办",
        icon: null,
        color: "#E5E7EB",
        kind: "active",
        sort_order: 0,
        is_system: true,
        created_at: isoOffset(-30),
      },
    ],
    [
      "doing",
      {
        id: "s2",
        value: "doing",
        label: "进行中",
        icon: null,
        color: "#D6EAF8",
        kind: "active",
        sort_order: 1,
        is_system: true,
        created_at: isoOffset(-30),
      },
    ],
  ]);

  /** 打开分组菜单并选择指定维度 */
  async function chooseGroup(key: TimelineGroupKey) {
    const user = userEvent.setup();
    await user.click(screen.getByTestId("timeline-group-select"));
    await user.click(await screen.findByTestId(`timeline-group-option-${key}`));
  }

  it("默认不分组：分组触发器以 title 表达「不分组」，且没有分组标题行", () => {
    renderView();

    const trigger = screen.getByTestId("timeline-group-select");
    expect(trigger).toHaveAttribute("title", "分组：不分组");
    expect(trigger).toHaveAttribute("aria-label", "时间轴分组：不分组");
    expect(screen.queryByTestId("timeline-group-_inbox")).not.toBeInTheDocument();
    expect(screen.queryByTestId("timeline-group-p1")).not.toBeInTheDocument();
    // 不分组时仍可拖拽排序
    expect(screen.getByTestId("timeline-sortable-row-overdue")).toBeInTheDocument();
  });

  it("工具栏不再显示「筛选 N · 共 M」统计文字", () => {
    renderView();

    expect(screen.queryByTestId("timeline-count")).not.toBeInTheDocument();
    expect(screen.queryByText(/筛选 \d+ · 共 \d+/)).not.toBeInTheDocument();
  });

  it("分组 / 排序 / 优先级触发器只显示图标（当前值通过 title 表达）", () => {
    renderView();

    const priority = screen.getByTestId("timeline-priority");
    const group = screen.getByTestId("timeline-group-select");
    const sort = screen.getByTestId("timeline-sort-select");
    // 文本内容为空（只有 svg 图标）
    expect(priority.textContent?.trim()).toBe("");
    expect(group.textContent?.trim()).toBe("");
    expect(sort.textContent?.trim()).toBe("");
    expect(priority.querySelector("svg")).toBeTruthy();
    expect(priority).toHaveAttribute("title", "优先级筛选：全部优先级");
    expect(group.querySelector("svg")).toBeTruthy();
    expect(sort.querySelector("svg")).toBeTruthy();
    expect(sort).toHaveAttribute("title", "排序：按优先级 · 升序");
  });

  it("分组菜单底部不再显示「仅时间轴视图生效，默认不分组」提示", async () => {
    renderView();

    const user = userEvent.setup();
    await user.click(screen.getByTestId("timeline-group-select"));
    const menuText = (await screen.findByTestId("timeline-group-option-none")).parentElement
      ?.textContent ?? "";
    expect(menuText).not.toContain("仅时间轴视图生效");
  });

  it("按项目分组：收件箱置顶 + 项目名分组，任务行不丢失", async () => {
    renderView();
    await chooseGroup("project");

    const inbox = screen.getByTestId("timeline-group-_inbox");
    const project = screen.getByTestId("timeline-group-p1");
    expect(inbox).toHaveTextContent("收件箱");
    expect(project).toHaveTextContent("Vada");
    // 收件箱在前
    expect(inbox.compareDocumentPosition(project) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("timeline-group-count-p1")).toHaveTextContent("2");
    expect(screen.getAllByTestId(/timeline-row-/)).toHaveLength(3);
  });

  it("按标签分组：每个标签一个分组，无标签任务归入「无标签」", async () => {
    renderView();
    await chooseGroup("tag");

    expect(screen.getByTestId("timeline-group-tag:tag-work")).toHaveTextContent("工作");
    expect(screen.getByTestId("timeline-group-tag:tag-life")).toHaveTextContent("生活");
    expect(screen.getByTestId("timeline-group-tag:_none")).toHaveTextContent("无标签");
    expect(screen.getAllByTestId(/timeline-row-/)).toHaveLength(3);
  });

  it("按优先级分组：只显示有任务的分组（P2 中）", async () => {
    renderView();
    await chooseGroup("priority");

    expect(screen.getByTestId("timeline-group-priority:2")).toHaveTextContent("P2 中");
    expect(screen.getByTestId("timeline-group-count-priority:2")).toHaveTextContent("3");
  });

  it("按状态分组：使用状态字典的中文名与顺序", async () => {
    renderView(baseTasks, { statusMap: statusMapWithDict });
    await chooseGroup("status");

    const todo = screen.getByTestId("timeline-group-status:todo");
    const doing = screen.getByTestId("timeline-group-status:doing");
    expect(todo).toHaveTextContent("待办");
    expect(doing).toHaveTextContent("进行中");
    expect(todo.compareDocumentPosition(doing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("分组模式下禁用拖拽（不渲染可拖拽包裹层）", async () => {
    renderView();
    await chooseGroup("project");

    expect(screen.queryByTestId("timeline-sortable-row-overdue")).not.toBeInTheDocument();
  });
});
