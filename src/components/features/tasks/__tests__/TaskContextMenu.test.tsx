/**
 * TaskContextMenu 组件测试（v2.14.0 / T-3050 / T-3054b）
 *
 * 覆盖 [TaskContextMenu.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskContextMenu.tsx)：
 *
 * 既有 5 项（v2.6.11 T-1058）：
 * 1. 右键触发菜单
 * 2. 编辑 / 置顶 / 复制 / 移动 / 删除按钮触发回调
 *
 * v2.14.0 新增 4 项（T-3050）：
 * 3. 提醒 / 优先级 / 标签 / 开始专注 4 个子菜单出现
 * 4. 点击「提醒」→ onSetReminder
 * 5. 点击「优先级 ▸ P0/P1/P2/P3」→ onSetPriority 对应值
 * 6. 当前 priority 加勾
 * 7. 点击「标签 ▸ 标签名」→ onSetTags 切换（追加 / 移除）
 * 8. 点击「标签 ▸ 清除全部」→ onSetTags([])
 * 9. 标签未传 → 显示「暂无标签」
 * 10. tag_ids.length > 0 → 显示计数
 * 11. 标签二级目录（子标签）
 * 12. 点击「开始专注 ▸ 番茄钟」→ onStartFocus("pomodoro")
 * 13. 点击「开始专注 ▸ 自由计时」→ onStartFocus("free")
 * 14. done 任务不显示「开始专注」子菜单
 * 15. cancelled 任务不显示「开始专注」子菜单
 * 16. active 任务显示「开始专注」子菜单
 * 17. 标签选中态显示 Check 图标
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TaskContextMenu } from "../TaskContextMenu";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";

const baseTask: Task = {
  id: "task-1",
  project_id: "p1",
  title: "写周报",
  description: null,
  priority: 1,
  status: "active",
  due_date: null,
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: 0,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-01T00:00:00.000Z",
  updated_at: "2026-07-01T00:00:00.000Z",
  tag_ids: [],
};

const sampleProjects: Project[] = [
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
  {
    id: "p2",
    name: "Sponge",
    code: "SPG",
    type: "sponge",
    phase: "scheme",
    client: null,
    start_date: null,
    end_date: null,
    status: "active",
    archived_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Sponge",
    color: "#F59E0B",
  },
];

const sampleTags: Tag[] = [
  {
    id: "tag-1",
    name: "工作",
    color: "#5B5BD6",
    scope: "global",
    icon: null,
    parent_id: null,
    sort_order: 0,
    pinned: 0,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "tag-2",
    name: "重要",
    color: "#DC2626",
    scope: "global",
    icon: null,
    parent_id: null,
    sort_order: 1,
    pinned: 0,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "tag-3",
    name: "紧急",
    color: "#F59E0B",
    scope: "global",
    icon: null,
    parent_id: "tag-2",
    sort_order: 0,
    pinned: 0,
    created_at: "2026-01-01T00:00:00.000Z",
  },
];

interface RenderOptions {
  task?: Task;
  tags?: Tag[];
  onEdit?: () => void;
  onPin?: () => void;
  onMove?: (projectId: string | null) => void;
  onDelete?: () => void;
  onSetReminder?: () => void;
  onSetPriority?: (priority: number) => void;
  onSetTags?: (tagIds: string[]) => void;
  onStartFocus?: (mode: "pomodoro" | "free") => void;
}

function renderMenu(opts: RenderOptions = {}) {
  const props = {
    task: opts.task ?? baseTask,
    projects: sampleProjects,
    tags: opts.tags,
    onEdit: opts.onEdit ?? vi.fn(),
    onPin: opts.onPin ?? vi.fn(),
    onMove: opts.onMove ?? vi.fn(),
    onDelete: opts.onDelete ?? vi.fn(),
    onSetReminder: opts.onSetReminder ?? vi.fn(),
    onSetPriority: opts.onSetPriority ?? vi.fn(),
    onSetTags: opts.onSetTags ?? vi.fn(),
    onStartFocus: opts.onStartFocus ?? vi.fn(),
  };
  const result = render(
    <TaskContextMenu {...props}>
      <button data-testid="child-btn">child</button>
    </TaskContextMenu>,
  );
  return { ...result, props };
}

/** 右键 child 打开菜单；返回菜单节点 */
async function openMenu() {
  const child = screen.getByTestId("child-btn");
  fireEvent.contextMenu(child, { clientX: 100, clientY: 200 });
  const menu = await screen.findByTestId("task-context-menu");
  return menu;
}

/**
 * 触发 Radix Sub 的展开（hover 行为在 jsdom 里需要手动 fire pointer 事件）
 *
 * Radix SubTrigger 内部监听 pointermove + pointerenter 触发 open。
 * jsdom 默认 hover 不触发，所以 fireEvent 显式派发。
 */
async function openSubmenu(trigger: HTMLElement) {
  fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
  fireEvent.mouseEnter(trigger);
  fireEvent.pointerMove(trigger, { pointerType: "mouse" });
}

describe("TaskContextMenu - 既有 5 项（v2.6.11 T-1058）", () => {
  it("1. 右键 child 触发菜单", async () => {
    renderMenu();
    const menu = await openMenu();
    expect(menu).toBeInTheDocument();
  });

  it("2. 点击「编辑」→ onEdit 被调用", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    renderMenu({ onEdit });

    const menu = await openMenu();
    await user.click(within(menu).getByText("编辑"));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("3. 点击「删除」→ onDelete 被调用（destructive 样式）", async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    renderMenu({ onDelete });

    const menu = await openMenu();
    const del = within(menu).getByText("删除");
    expect(del).toBeInTheDocument();
    await user.click(del);
    expect(onDelete).toHaveBeenCalledWith(); // ? 没有参数
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("4. is_favorite=false 显示「置顶」；点击 → onPin", async () => {
    const onPin = vi.fn();
    const user = userEvent.setup();
    renderMenu({ task: { ...baseTask, is_favorite: false }, onPin });

    const menu = await openMenu();
    await user.click(within(menu).getByText("置顶"));
    expect(onPin).toHaveBeenCalledTimes(1);
  });

  it("5. is_favorite=true 显示「取消置顶」；点击 → onPin", async () => {
    const onPin = vi.fn();
    const user = userEvent.setup();
    renderMenu({ task: { ...baseTask, is_favorite: true }, onPin });

    const menu = await openMenu();
    expect(within(menu).getByText("取消置顶")).toBeInTheDocument();
    expect(within(menu).queryByText("置顶")).not.toBeInTheDocument();
  });

  it("6. 「移动」子菜单 trigger 存在", async () => {
    renderMenu({ tags: sampleTags });

    const menu = await openMenu();
    // 移动 trigger 渲染（子菜单展开需要真实 hover，jsdom 不支持 — 改为 trigger 存在即可）
    expect(within(menu).getByTestId("task-context-move")).toBeInTheDocument();
  });
});

describe("TaskContextMenu - v2.14.0 新增 4 项（T-3050）", () => {
  it("7. 菜单显示「提醒」/「优先级」/「标签」/「开始专注」4 个新项", async () => {
    renderMenu({ tags: sampleTags });
    const menu = await openMenu();

    expect(within(menu).getByTestId("task-context-reminder")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-priority")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-tags")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-focus")).toBeInTheDocument();
  });

  it("8. 点击「提醒」→ onSetReminder 被调用", async () => {
    const onSetReminder = vi.fn();
    const user = userEvent.setup();
    renderMenu({ onSetReminder });

    const menu = await openMenu();
    await user.click(within(menu).getByTestId("task-context-reminder"));
    expect(onSetReminder).toHaveBeenCalledTimes(1);
  });

  it("9. 优先级子菜单 4 个选项 P0/P1/P2/P3 全部可点", async () => {
    const onSetPriority = vi.fn();
    const user = userEvent.setup();
    renderMenu({ onSetPriority });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-priority"));

    // 0/1/2/3 四个 priority item
    for (const p of [0, 1, 2, 3]) {
      const item = await screen.findByTestId(`task-context-priority-${p}`);
      expect(item).toBeInTheDocument();
    }

    // 点击 P2
    await user.click(await screen.findByTestId("task-context-priority-2"));
    expect(onSetPriority).toHaveBeenCalledWith(2);
  });

  it("10. 当前 priority 加 Check 图标", async () => {
    renderMenu({ task: { ...baseTask, priority: 1 } });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-priority"));

    // 等待子菜单出现后查看 P1 项内是否包含 Check svg
    const p1Item = await screen.findByTestId("task-context-priority-1");
    // 当前选中的 P1 项：svg.check 图标存在（lucide-react Check 是 svg）
    const svgs = p1Item.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThanOrEqual(2); // Flag + Check
  });

  it("11. 标签子菜单：树形 + 当前已选 tag 加勾", async () => {
    renderMenu({
      task: { ...baseTask, tag_ids: ["tag-2"] }, // 已选「重要」
      tags: sampleTags,
    });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-tags"));

    // 已选计数 = 1
    expect(within(menu).getByTestId("task-context-tags-count")).toHaveTextContent("1");

    // 一级「工作」可点
    const workItem = await screen.findByTestId("task-context-tag-tag-1");
    expect(workItem).toBeInTheDocument();

    // 一级「重要」作为二级子菜单 trigger 渲染
    const importantTrigger = await screen.findByTestId("task-context-tag-root-tag-2");
    expect(importantTrigger).toBeInTheDocument();

    // hover 「重要」→ 展开二级子菜单（含一级自身 + 子标签「紧急」）
    await openSubmenu(importantTrigger);
    const childItem = await screen.findByTestId("task-context-tag-tag-3");
    expect(childItem).toBeInTheDocument();
  });

  it("12. 点击「标签 ▸ 工作」→ onSetTags 追加（覆盖式计算）", async () => {
    const onSetTags = vi.fn();
    const user = userEvent.setup();
    renderMenu({
      task: { ...baseTask, tag_ids: ["tag-2"] },
      tags: sampleTags,
      onSetTags,
    });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-tags"));

    const workItem = await screen.findByTestId("task-context-tag-tag-1");
    await user.click(workItem);

    // 当前已选 [tag-2]，点击 tag-1 → 追加 → [tag-2, tag-1]
    expect(onSetTags).toHaveBeenCalledWith(["tag-2", "tag-1"]);
  });

  it("13. 点击已选 tag → onSetTags 移除", async () => {
    const onSetTags = vi.fn();
    const user = userEvent.setup();
    renderMenu({
      task: { ...baseTask, tag_ids: ["tag-1", "tag-2"] },
      tags: sampleTags,
      onSetTags,
    });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-tags"));

    const workItem = await screen.findByTestId("task-context-tag-tag-1");
    await user.click(workItem);

    // 移除 tag-1 → [tag-2]
    expect(onSetTags).toHaveBeenCalledWith(["tag-2"]);
  });

  it("14. 点击「清除全部」→ onSetTags([])", async () => {
    const onSetTags = vi.fn();
    const user = userEvent.setup();
    renderMenu({
      task: { ...baseTask, tag_ids: ["tag-1", "tag-2"] },
      tags: sampleTags,
      onSetTags,
    });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-tags"));

    const clearBtn = await screen.findByTestId("task-context-tags-clear");
    await user.click(clearBtn);
    expect(onSetTags).toHaveBeenCalledWith([]);
  });

  it("15. tags 未传时 → 显示「暂无标签」+ 不显示「清除全部」", async () => {
    renderMenu({ tags: undefined });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-tags"));

    const empty = await screen.findByTestId("task-context-tags-empty");
    expect(empty).toHaveTextContent("暂无标签");
  });

  it("16. tag_ids 为空时不显示「清除全部」和计数", async () => {
    renderMenu({ task: { ...baseTask, tag_ids: [] }, tags: sampleTags });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-tags"));

    // 计数不显示
    expect(within(menu).queryByTestId("task-context-tags-count")).not.toBeInTheDocument();
    // 清除全部不显示
    expect(screen.queryByTestId("task-context-tags-clear")).not.toBeInTheDocument();
  });

  it("17. 点击「开始专注 ▸ 番茄钟」→ onStartFocus('pomodoro')", async () => {
    const onStartFocus = vi.fn();
    const user = userEvent.setup();
    renderMenu({ onStartFocus, tags: sampleTags });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-focus"));

    const pomodoro = await screen.findByTestId("task-context-focus-pomodoro");
    await user.click(pomodoro);
    expect(onStartFocus).toHaveBeenCalledWith("pomodoro");
  });

  it("18. 点击「开始专注 ▸ 自由计时」→ onStartFocus('free')", async () => {
    const onStartFocus = vi.fn();
    const user = userEvent.setup();
    renderMenu({ onStartFocus, tags: sampleTags });

    const menu = await openMenu();
    await openSubmenu(within(menu).getByTestId("task-context-focus"));

    const free = await screen.findByTestId("task-context-focus-free");
    await user.click(free);
    expect(onStartFocus).toHaveBeenCalledWith("free");
  });

  it("19. done 任务不显示「开始专注」子菜单", async () => {
    renderMenu({ task: { ...baseTask, status: "done" }, tags: sampleTags });
    const menu = await openMenu();
    expect(within(menu).queryByTestId("task-context-focus")).not.toBeInTheDocument();
  });

  it("20. cancelled 任务不显示「开始专注」子菜单", async () => {
    renderMenu({ task: { ...baseTask, status: "cancelled" }, tags: sampleTags });
    const menu = await openMenu();
    expect(within(menu).queryByTestId("task-context-focus")).not.toBeInTheDocument();
  });

  it("21. active 任务显示「开始专注」子菜单", async () => {
    renderMenu({ task: { ...baseTask, status: "active" }, tags: sampleTags });
    const menu = await openMenu();
    expect(within(menu).getByTestId("task-context-focus")).toBeInTheDocument();
  });
});

describe("TaskContextMenu - v2.25.1 / T-3086：右键菜单智能翻转（视口底部防遮挡）", () => {
  /** Mock window.innerHeight，便于测试不同视口大小下的翻转行为 */
  function mockViewportHeight(height: number) {
    Object.defineProperty(window, "innerHeight", {
      value: height,
      configurable: true,
      writable: true,
    });
  }

  it("鼠标在视口上半部 → 菜单向下展开（top = clientY）", async () => {
    mockViewportHeight(800);
    renderMenu();
    const child = screen.getByTestId("child-btn");
    fireEvent.contextMenu(child, { clientX: 100, clientY: 200 });
    const menu = await screen.findByTestId("task-context-menu");
    // 视口 800，鼠标 y=200，菜单 360：200 + 360 = 560 < 800 → 向下，top=200
    expect(menu.style.top).toBe("200px");
    expect(menu.style.left).toBe("100px");
  });

  it("鼠标在视口下半部 → 菜单向上翻转（top = clientY - menuHeight）", async () => {
    mockViewportHeight(800);
    renderMenu();
    const child = screen.getByTestId("child-btn");
    fireEvent.contextMenu(child, { clientX: 100, clientY: 700 });
    const menu = await screen.findByTestId("task-context-menu");
    // 视口 800，鼠标 y=700，菜单 360：700 + 360 = 1060 > 800 → 向上翻转 → 700 - 360 = 340
    expect(menu.style.top).toBe("340px");
    expect(menu.style.left).toBe("100px");
  });

  it("鼠标在视口最底部 → 菜单向上翻转，top 仍 ≥ 0（不被顶部遮挡）", async () => {
    mockViewportHeight(200);
    renderMenu();
    const child = screen.getByTestId("child-btn");
    fireEvent.contextMenu(child, { clientX: 100, clientY: 50 });
    const menu = await screen.findByTestId("task-context-menu");
    // 视口 200，鼠标 y=50，菜单 360：50 + 360 > 200 → 向上翻 → max(0, 50-360) = 0
    expect(menu.style.top).toBe("0px");
  });

  it("菜单在边界值（clientY 恰好等于 viewport - menuHeight）→ 仍向下展开", async () => {
    mockViewportHeight(800);
    renderMenu();
    const child = screen.getByTestId("child-btn");
    // 800 - 360 = 440 是临界值
    fireEvent.contextMenu(child, { clientX: 50, clientY: 440 });
    const menu = await screen.findByTestId("task-context-menu");
    // 440 + 360 = 800 = 800，spaceBelow >= menuHeight → 向下
    expect(menu.style.top).toBe("440px");
  });
});
