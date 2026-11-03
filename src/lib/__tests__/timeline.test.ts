/**
 * 时间轴纯函数测试（v2.30.6）
 *
 * 覆盖：
 * - 窗口规划：今天固定为第 `leftDays` 列，`scrollLeft = 0` 即居中；窗口不随任务日期膨胀
 * - 日期窗口构造：以今天为中心、连续升序、今天下标 = leftDays
 * - 任务条几何：左偏移 / 宽度 / 完成进度（与 `task.progress` 一致）/ 窗口外填充段
 * - 窗口外的任务：左侧 / 右侧小填充段（pastFiller / futureFiller）
 * - 筛选：全部 / 逾期 / 进行中 / 已完成 / 今日到期
 * - 搜索：标题 / 标签名
 */
import { describe, it, expect } from "vitest";
import {
  addLocalDays,
  buildCenteredTimelineDays,
  computeTimelineDayWidth,
  computeTimelineWindowPlan,
  countTimelineFilters,
  diffLocalDays,
  filterTimelineTasks,
  getTaskEndDate,
  getTaskKind,
  getTaskStartDate,
  getTimelineBarGeometry,
  matchesTimelineSearch,
  startOfLocalDay,
  TIMELINE_DAY_WIDTH,
  TIMELINE_FILLER_WIDTH,
  TIMELINE_LEFT_WIDTH,
  TIMELINE_MAX_DAY_WIDTH,
  TIMELINE_MIN_DAY_WIDTH,
  TIMELINE_SCROLL_FUTURE_DAYS,
  TIMELINE_TARGET_VISIBLE_DAYS,
} from "@/lib/timeline";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";

/** 固定"今天"：2026-11-03 12:00（本地时区），与需求截图日期一致 */
const NOW = new Date(2026, 10, 3, 12, 0, 0);

/** 用本地时间构造 ISO，避免测试机器时区影响 */
function localIso(y: number, m: number, d: number, h = 9): string {
  return new Date(y, m - 1, d, h, 0, 0).toISOString();
}

const baseTask: Task = {
  id: "t1",
  project_id: null,
  title: "时间轴任务",
  description: null,
  priority: 2,
  status: "todo",
  due_date: null,
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: 0,
  is_favorite: false,
  inbox: false,
  created_at: localIso(2026, 10, 20),
  updated_at: localIso(2026, 10, 20),
  tag_ids: [],
};

const tagList: Tag[] = [
  { id: "tag-life", name: "生活", color: "#F59E0B", scope: "task", created_at: localIso(2026, 1, 1), sort_order: 0, pinned: 0 },
  { id: "tag-work", name: "工作", color: "#3B82F6", scope: "task", created_at: localIso(2026, 1, 1), sort_order: 0, pinned: 0 },
];

describe("computeTimelineWindowPlan（v2.30.6：今天由窗口构造保证居中）", () => {
  it("未测量宽度时退化为默认可视天数，今天左右大致对称", () => {
    const plan = computeTimelineWindowPlan(0);
    expect(plan.dayWidth).toBe(TIMELINE_DAY_WIDTH);
    // 可视 34 天 → 今天前 16 天 + 今天 + 后 17 天，再加 30 天横向滚动余量
    expect(plan.leftDays).toBe(16);
    expect(plan.rightDays).toBe(17 + TIMELINE_SCROLL_FUTURE_DAYS);
    expect(plan.padLeft).toBe(0);
    expect(plan.visibleDays).toBe(34);
  });

  it("各种视口宽度下今天列像素级居中（偏差 ≤ 0.5px）", () => {
    for (const width of [600, 800, 1050, 1600, 2300, 1611, 1340]) {
      const plan = computeTimelineWindowPlan(width);
      // scrollLeft = 0 时今天列中心相对日期区左边缘的位置
      const todayCenter = plan.padLeft + plan.leftDays * plan.dayWidth + plan.dayWidth / 2;
      expect(Math.abs(todayCenter - width / 2)).toBeLessThanOrEqual(0.5);
      // 补齐量不超过可视区一半，且今天列完整落在可视区内
      // （宽屏下日宽封顶 44px，34 天不足满屏，padLeft 可能大于一个日宽）
      expect(plan.padLeft).toBeLessThanOrEqual(width / 2);
      expect(plan.padLeft + (plan.leftDays + 1) * plan.dayWidth).toBeLessThanOrEqual(width + 0.5);
      // 右侧保留滚动余量，保证底部横向滚轴可用
      expect(plan.rightDays).toBeGreaterThan(TIMELINE_SCROLL_FUTURE_DAYS);
    }
  });

  it("窄屏压缩日宽、宽屏放大日宽", () => {
    expect(computeTimelineDayWidth(0)).toBe(TIMELINE_DAY_WIDTH);
    expect(computeTimelineDayWidth(612)).toBe(TIMELINE_MIN_DAY_WIDTH);
    expect(computeTimelineDayWidth(1190)).toBe(35);
    expect(computeTimelineDayWidth(3000)).toBe(TIMELINE_MAX_DAY_WIDTH);
  });

  it("窗口长度与任务日期无关：2027 年截止的任务不会把窗口撑大", () => {
    const plan = computeTimelineWindowPlan(1050);
    const days = buildCenteredTimelineDays(NOW, plan.leftDays, plan.rightDays);
    expect(days).toHaveLength(plan.leftDays + plan.rightDays + 1);
    expect(days[plan.leftDays]).toEqual(startOfLocalDay(NOW));
    expect(days[0]).toEqual(startOfLocalDay(addLocalDays(NOW, -plan.leftDays)));
  });

  it("v2.30.7：异常巨大的测量宽度被封顶，画布不会无限增长（修复时间轴卡死）", () => {
    for (const width of [5000, 12000, 20000]) {
      const plan = computeTimelineWindowPlan(width);
      expect(plan.dayWidth).toBe(TIMELINE_MAX_DAY_WIDTH);
      expect(plan.visibleDays).toBe(TIMELINE_TARGET_VISIBLE_DAYS);
      expect(plan.leftDays).toBe(16);
      const canvas =
        TIMELINE_LEFT_WIDTH + plan.padLeft + (plan.leftDays + plan.rightDays + 1) * plan.dayWidth;
      expect(canvas).toBeLessThanOrEqual(
        TIMELINE_LEFT_WIDTH + 4096 + 65 * TIMELINE_MAX_DAY_WIDTH,
      );
    }
  });

  it("v2.30.7：封顶之后测量值再增大，规划结果完全不变（切断宽度正反馈）", () => {
    expect(computeTimelineWindowPlan(20000)).toEqual(computeTimelineWindowPlan(4096));
  });
});

describe("buildCenteredTimelineDays", () => {
  it("以今天为中心：下标 leftDays 是今天，左右连续升序", () => {
    const days = buildCenteredTimelineDays(NOW, 3, 4);
    expect(days).toHaveLength(8);
    expect(days[3]).toEqual(startOfLocalDay(NOW));
    expect(days[0]).toEqual(startOfLocalDay(addLocalDays(NOW, -3)));
    expect(days[7]).toEqual(startOfLocalDay(addLocalDays(NOW, 4)));
    expect(diffLocalDays(days[4], days[3])).toBe(1);
  });

  it("leftDays / rightDays 为负时按 0 处理，窗口至少包含今天", () => {
    const days = buildCenteredTimelineDays(NOW, -5, -3);
    expect(days).toHaveLength(1);
    expect(days[0]).toEqual(startOfLocalDay(NOW));
  });
});

describe("任务日期与几何", () => {
  it("开始日期优先 started_at，其次 created_at", () => {
    expect(getTaskStartDate({ ...baseTask, started_at: localIso(2026, 10, 1) }, NOW)).toEqual(
      new Date(localIso(2026, 10, 1)),
    );
    expect(getTaskStartDate(baseTask, NOW)).toEqual(new Date(localIso(2026, 10, 20)));
  });

  it("结束日期优先 due_date，其次 completed_at，都没有则等于开始日期", () => {
    expect(getTaskEndDate({ ...baseTask, due_date: localIso(2026, 11, 10) }, NOW)).toEqual(
      new Date(localIso(2026, 11, 10)),
    );
    expect(
      getTaskEndDate({ ...baseTask, completed_at: localIso(2026, 10, 25) }, NOW),
    ).toEqual(new Date(localIso(2026, 10, 25)));
    expect(getTaskEndDate(baseTask, NOW)).toEqual(getTaskStartDate(baseTask, NOW));
  });

  it("左偏移按天数 × 日宽，宽度跨天至少 1 天", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -16));
    const task = {
      ...baseTask,
      started_at: localIso(2026, 10, 25),
      due_date: localIso(2026, 10, 26),
    };
    const geo = getTimelineBarGeometry(task, windowStart, undefined, NOW);
    expect(geo.left).toBe(diffLocalDays(new Date(localIso(2026, 10, 25)), windowStart) * TIMELINE_DAY_WIDTH);
    expect(geo.width).toBe(2 * TIMELINE_DAY_WIDTH - 4);
  });

  it("任务条进度与工作区进度条一致（task.progress）", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -16));
    const task = {
      ...baseTask,
      status: "doing",
      started_at: localIso(2026, 10, 25),
      due_date: localIso(2026, 11, 20),
      // 与进度条相同的数值：即使今天落在区间 30% 的位置，也展示 62%
      progress: 62,
    };
    expect(getTimelineBarGeometry(task, windowStart, undefined, NOW).progress).toBe(62);
  });

  it("未设置进度（含无截止日期的任务）时进度为 0%", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -16));
    const geo = getTimelineBarGeometry({ ...baseTask, status: "todo" }, windowStart, undefined, NOW);
    expect(geo.progress).toBe(0);
  });

  it("已完成任务固定 100%（与工作区进度条一致）", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -16));
    const done = {
      ...baseTask,
      status: "done",
      started_at: localIso(2026, 10, 20),
      due_date: localIso(2026, 11, 20),
      completed_at: localIso(2026, 10, 25),
      // 手动进度为 30，但已完成 → 进度条与时间轴都按 100% 展示
      progress: 30,
    };
    expect(getTimelineBarGeometry(done, windowStart, undefined, NOW).progress).toBe(100);
  });

  it("越界进度 clamp 到 0-100", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -16));
    const high = { ...baseTask, progress: 150 };
    const low = { ...baseTask, progress: -10 };
    expect(getTimelineBarGeometry(high, windowStart, undefined, NOW).progress).toBe(100);
    expect(getTimelineBarGeometry(low, windowStart, undefined, NOW).progress).toBe(0);
  });

  it("v2.30.4：任务起点早于窗口时裁到左边缘，宽度同步收窄", () => {
    // 窗口起点 11-01，任务 10-27 开始（早 5 天）
    const windowStart = startOfLocalDay(addLocalDays(NOW, -2));
    const task = {
      ...baseTask,
      started_at: localIso(2026, 10, 27),
      due_date: localIso(2026, 11, 3),
    };
    const geo = getTimelineBarGeometry(task, windowStart, undefined, NOW, 30);
    expect(geo.clippedStart).toBe(true);
    expect(geo.left).toBe(0);
    // 跨 8 天 → 原始宽 8*30-4=236；裁掉 5 天 × 30 = 150 → 86
    expect(geo.width).toBe(86);
  });

  it("v2.30.4：日宽可注入（窄屏 20px 与默认 36px 不同）", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -16));
    const task = {
      ...baseTask,
      started_at: localIso(2026, 10, 25),
      due_date: localIso(2026, 10, 26),
    };
    const narrow = getTimelineBarGeometry(task, windowStart, undefined, NOW, 20);
    expect(narrow.width).toBe(2 * 20 - 4);
    expect(narrow.clippedStart).toBe(false);
  });

  it("v2.30.5：条形超出窗口右侧时按窗口裁切", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -2));
    const task = {
      ...baseTask,
      started_at: localIso(2026, 5, 4),
      due_date: localIso(2027, 5, 4),
    };
    const geo = getTimelineBarGeometry(task, windowStart, undefined, NOW, 20, 10);
    expect(geo.clippedStart).toBe(true);
    expect(geo.clippedEnd).toBe(true);
    expect(geo.mode).toBe("solid");
    expect(geo.left).toBe(0);
    // 整条横跨窗口：宽度 = 窗口宽度
    expect(geo.width).toBe(10 * 20);
  });

  it("v2.30.6：整段早于窗口时用左侧小填充段表示（不再返回 0 宽度）", () => {
    // 窗口 10-24 ~ 10-28，任务在 7 月（完全早于窗口）
    const windowStart = startOfLocalDay(addLocalDays(NOW, -10));
    const task = {
      ...baseTask,
      started_at: localIso(2026, 7, 7),
      due_date: localIso(2026, 7, 8),
      status: "done",
      completed_at: localIso(2026, 7, 8),
      progress: 100,
    };
    const geo = getTimelineBarGeometry(task, windowStart, undefined, NOW, 20, 5);
    expect(geo.mode).toBe("pastFiller");
    expect(geo.left).toBe(0);
    expect(geo.width).toBe(TIMELINE_FILLER_WIDTH);
    expect(geo.progress).toBe(100);
  });

  it("v2.30.6：整段晚于窗口时用右侧小填充段表示", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -10));
    const task = {
      ...baseTask,
      started_at: localIso(2026, 12, 1),
      due_date: localIso(2026, 12, 2),
    };
    const geo = getTimelineBarGeometry(task, windowStart, undefined, NOW, 20, 5);
    expect(geo.mode).toBe("futureFiller");
    expect(geo.clippedEnd).toBe(true);
    expect(geo.width).toBe(TIMELINE_FILLER_WIDTH);
    // 贴右边缘：左偏移 = 窗口宽 - 填充段宽 - 4
    expect(geo.left).toBe(5 * 20 - TIMELINE_FILLER_WIDTH - 4);
  });

  it("v2.30.6：传入可见天数时，右侧省略段贴在初始视口右边缘（不滚动也能看到）", () => {
    const windowStart = startOfLocalDay(addLocalDays(NOW, -10));
    // 2027-03-01 距今天约 118 天，远超 64 天窗口（+ 前 10 天），属于窗口外任务
    const task = {
      ...baseTask,
      started_at: localIso(2027, 3, 1),
      due_date: localIso(2027, 3, 2),
    };
    // 窗口 64 天，但初始只可见 34 天：填充段应落在可视区内，而不是网格最右端
    const geo = getTimelineBarGeometry(task, windowStart, undefined, NOW, 20, 64, 34);
    expect(geo.mode).toBe("futureFiller");
    expect(geo.left).toBe(34 * 20 - TIMELINE_FILLER_WIDTH - 4);
    expect(geo.left + geo.width).toBeLessThanOrEqual(34 * 20);
  });
});

describe("状态 kind 兜底", () => {
  it("字典缺失时 done / cancelled / 其它分别解析", () => {
    expect(getTaskKind({ ...baseTask, status: "done" })).toBe("completed");
    expect(getTaskKind({ ...baseTask, status: "cancelled" })).toBe("cancelled");
    expect(getTaskKind({ ...baseTask, status: "todo" })).toBe("active");
  });

  it("字典命中时以字典 kind 为准", () => {
    const map = new Map([["custom-done", { kind: "completed" }]]);
    expect(getTaskKind({ ...baseTask, status: "custom-done" }, map)).toBe("completed");
  });
});

describe("时间轴筛选", () => {
  const tasks: Task[] = [
    { ...baseTask, id: "overdue", title: "逾期任务", status: "todo", due_date: localIso(2026, 11, 1), tag_ids: ["tag-work"] },
    { ...baseTask, id: "doing", title: "进行中任务", status: "doing", due_date: localIso(2026, 11, 10), tag_ids: ["tag-life"] },
    { ...baseTask, id: "done", title: "已完成任务", status: "done", due_date: localIso(2026, 11, 2), completed_at: localIso(2026, 11, 2) },
    { ...baseTask, id: "today", title: "今日到期任务", status: "todo", due_date: localIso(2026, 11, 3) },
  ];

  it("筛选全部 / 逾期 / 进行中 / 已完成 / 今日到期", () => {
    // v2.30.3：「全部」不含已完成任务
    expect(filterTimelineTasks(tasks, "all", undefined, "", [], NOW)).toHaveLength(3);
    expect(filterTimelineTasks(tasks, "overdue", undefined, "", [], NOW).map((t) => t.id)).toEqual([
      "overdue",
    ]);
    expect(filterTimelineTasks(tasks, "doing", undefined, "", [], NOW).map((t) => t.id)).toEqual([
      "doing",
    ]);
    expect(filterTimelineTasks(tasks, "completed", undefined, "", [], NOW).map((t) => t.id)).toEqual(
      ["done"],
    );
    expect(filterTimelineTasks(tasks, "dueToday", undefined, "", [], NOW).map((t) => t.id)).toEqual([
      "today",
    ]);
  });

  it("countTimelineFilters 返回各胶囊数量（全部不含已完成）", () => {
    expect(countTimelineFilters(tasks, undefined, "", [], NOW)).toEqual({
      all: 3,
      overdue: 1,
      doing: 1,
      completed: 1,
      dueToday: 1,
    });
  });

  it("搜索标题 / 标签名，并与筛选叠加", () => {
    expect(matchesTimelineSearch(tasks[0], "逾期", tagList)).toBe(true);
    expect(matchesTimelineSearch(tasks[1], "生活", tagList)).toBe(true);
    expect(matchesTimelineSearch(tasks[0], "生活", tagList)).toBe(false);
    expect(filterTimelineTasks(tasks, "all", undefined, "工作", tagList, NOW).map((t) => t.id)).toEqual([
      "overdue",
    ]);
    expect(countTimelineFilters(tasks, undefined, "生活", tagList, NOW).all).toBe(1);
  });
});
