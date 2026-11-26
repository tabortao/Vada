/**
 * calendarGrid 工具函数测试（v2.6.12 / T-1061）
 *
 * 覆盖：
 * - taskDayKey：due_date / created_at 兜底 / null 安全
 * - taskTimeKey：含 T 部分返回 HH:mm，否则 null
 * - buildMonthGrid：6×7 = 42 格，首列周一
 * - buildYearMonths：12 个月正确
 * - buildWeekColumns：7 列正确
 * - groupAgendaByDay：按 dayKey 排序、空数组、相对标签
 * - 工具函数：dateKey / daysInMonth / firstDayOfMonthWeekday / startOfWeek / isoWeekNumber
 */
import { describe, it, expect } from "vitest";
import {
  taskDayKey,
  taskTimeKey,
  buildMonthGrid,
  buildYearMonths,
  buildWeekColumns,
  groupAgendaByDay,
  dateKey,
  daysInMonth,
  firstDayOfMonthWeekday,
  startOfWeek,
  isoWeekNumber,
  cnWeekday,
  cnMonth,
  cnMonthRange,
  layoutWeekTasks,
  WEEKDAY_LABELS,
  MONTH_LABELS,
} from "../calendarGrid";
import type { Task } from "@/types/task";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: null,
    title: "T1",
    description: null,
    priority: 2,
    status: "todo",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: true,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    tag_ids: [],
    ...overrides,
  };
}

describe("taskDayKey", () => {
  it("due_date 优先", () => {
    const t = makeTask({ due_date: "2026-07-15T08:00:00.000Z", created_at: "2026-07-01T00:00:00.000Z" });
    expect(taskDayKey(t)).toBe("2026-07-15");
  });

  it("无 due_date 兜底到 created_at", () => {
    const t = makeTask({ due_date: null, created_at: "2026-07-05T08:30:00.000Z" });
    expect(taskDayKey(t)).toBe("2026-07-05");
  });

  it("都为空返回 null", () => {
    const t = makeTask({ due_date: null, created_at: null as unknown as string });
    expect(taskDayKey(t)).toBeNull();
  });

  it("无效日期返回 null", () => {
    const t = makeTask({ due_date: "not-a-date" });
    expect(taskDayKey(t)).toBeNull();
  });
});

describe("taskTimeKey", () => {
  it("含 T 部分返回 HH:mm", () => {
    const t = makeTask({ due_date: "2026-07-15T08:30:00.000Z" });
    // 注意：本地时区转换（机器是 +08:00 / UTC 转换后 = 16:30）
    // 因此断言应该接受 16:30 或 08:30，取决于本地时区
    const r = taskTimeKey(t);
    expect(r).toMatch(/^\d{2}:\d{2}$/);
  });

  it("只有日期部分（无 T）返回 null", () => {
    const t = makeTask({ due_date: "2026-07-15" });
    expect(taskTimeKey(t)).toBeNull();
  });

  it("无 due_date 返回 null", () => {
    const t = makeTask({ due_date: null });
    expect(taskTimeKey(t)).toBeNull();
  });

  it("无效日期返回 null", () => {
    const t = makeTask({ due_date: "garbage" });
    expect(taskTimeKey(t)).toBeNull();
  });

  it("v2.6.14：datetime-local 短格式（YYYY-MM-DDTHH:mm）按本地时间解析", () => {
    // datetime-local 格式无时区信息，必须按本地时间解析
    // 在 +08:00 时区："2026-07-15T14:44" → 14:44
    // 在 0 时区："2026-07-15T14:44" → 14:44
    // 任何时区都应该是 14:44（因为没有时区偏移）
    const t = makeTask({ due_date: "2026-07-15T14:44" });
    const r = taskTimeKey(t);
    expect(r).toBe("14:44");
  });

  it("v2.6.14：datetime-local 长格式（YYYY-MM-DDTHH:mm:ss）按本地时间解析", () => {
    // 16+1 字符（含 :ss）
    const t = makeTask({ due_date: "2026-07-15T14:44:30" });
    const r = taskTimeKey(t);
    // 截到分钟，舍弃秒
    expect(r).toBe("14:44");
  });

  it("v2.6.14：无 Z 后缀视为本地时间（不转换为 UTC）", () => {
    // 关键修复：v2.6.13 之前 TaskFormDialog 调用 toISOString() 把本地时间转 UTC 字符串，
    // 导致 +08:00 用户在本地 14:44 创建任务，存成 "2026-07-15T06:44:00.000Z"，
    // 读出来时 getHours() 又转换回 14:44。这其实"恰好正确"，但依赖双重时区转换。
    // v2.6.14 健壮性测试：无 Z 后缀时按本地时间读取，不做时区转换。
    const t = makeTask({ due_date: "2026-07-15T14:44:00" }); // 无 Z
    const r = taskTimeKey(t);
    // 任何时区下都应是 14:44（无 Z → 视为本地时间）
    expect(r).toBe("14:44");
  });

  it("v2.6.16：due_date 是全天时兜底到 started_at（解决'只填开始时间'场景）", () => {
    // 用户场景：填了"开始时间 14:44"但没填"截止时间"
    // - 旧逻辑：due_date = "2026-07-15"（无 T）→ taskTimeKey 返回 null → 归到全天任务区
    // - 新逻辑：due_date 是全天 → 回退到 started_at = "2026-07-15T14:44:00" → 14:44
    const t = makeTask({
      due_date: "2026-07-15",
      started_at: "2026-07-15T14:44:00",
    });
    expect(taskTimeKey(t)).toBe("14:44");
  });

  it("v2.6.16：due_date 为 null 但 started_at 有时间时返回 started_at 时间", () => {
    const t = makeTask({
      due_date: null,
      started_at: "2026-07-15T09:30:00",
    });
    expect(taskTimeKey(t)).toBe("09:30");
  });

  it("v2.6.16：due_date 和 started_at 都无时间时返回 null", () => {
    const t = makeTask({
      due_date: "2026-07-15",
      started_at: "2026-07-15",
    });
    expect(taskTimeKey(t)).toBeNull();
  });

  it("v2.6.16：due_date 优先于 started_at（带时间时）", () => {
    // 即便 started_at 也有时间，due_date 含 T 时优先用它
    const t = makeTask({
      due_date: "2026-07-15T08:00:00",
      started_at: "2026-07-15T14:44:00",
    });
    expect(taskTimeKey(t)).toBe("08:00");
  });
});

describe("dateKey", () => {
  it("本地时区格式化为 YYYY-MM-DD", () => {
    const d = new Date(2026, 6, 15); // 2026-07-15
    expect(dateKey(d)).toBe("2026-07-15");
  });
});

describe("daysInMonth", () => {
  it("7 月有 31 天", () => {
    expect(daysInMonth(2026, 6)).toBe(31);
  });
  it("2 月非闰年 28 天", () => {
    expect(daysInMonth(2026, 1)).toBe(28);
  });
  it("2 月闰年 29 天", () => {
    expect(daysInMonth(2024, 1)).toBe(29);
  });
});

describe("firstDayOfMonthWeekday", () => {
  it("返回 0-6", () => {
    expect(firstDayOfMonthWeekday(2026, 6)).toBeGreaterThanOrEqual(0);
    expect(firstDayOfMonthWeekday(2026, 6)).toBeLessThanOrEqual(6);
  });
});

describe("startOfWeek", () => {
  it("返回周一（getDay=1）", () => {
    // 2026-07-15 是周三
    const d = new Date(2026, 6, 15);
    const monday = startOfWeek(d);
    expect(monday.getDay()).toBe(1);
    // 同一周（2026-07-13 周一）
    expect(dateKey(monday)).toBe("2026-07-13");
  });

  it("周日也回到本周周一", () => {
    // 2026-07-19 是周日
    const d = new Date(2026, 6, 19);
    const monday = startOfWeek(d);
    expect(monday.getDay()).toBe(1);
    expect(dateKey(monday)).toBe("2026-07-13");
  });
});

describe("isoWeekNumber", () => {
  it("返回 1-53", () => {
    const w = isoWeekNumber(new Date(2026, 6, 15));
    expect(w).toBeGreaterThanOrEqual(1);
    expect(w).toBeLessThanOrEqual(53);
  });
});

describe("buildMonthGrid", () => {
  it("返回 42 格（6×7）", () => {
    const cells = buildMonthGrid(2026, 6, []);
    expect(cells).toHaveLength(42);
  });

  it("首列是周一", () => {
    const cells = buildMonthGrid(2026, 6, []);
    expect(cells[0].date.getDay()).toBe(1);
  });

  it("本月日期 inMonth = true", () => {
    const cells = buildMonthGrid(2026, 6, []);
    const july15 = cells.find((c) => c.key === "2026-07-15");
    expect(july15?.inMonth).toBe(true);
  });

  it("上月日期 inMonth = false", () => {
    const cells = buildMonthGrid(2026, 6, []);
    const june30 = cells.find((c) => c.key === "2026-06-30");
    expect(june30?.inMonth).toBe(false);
  });

  it("周末 isWeekend = true", () => {
    const cells = buildMonthGrid(2026, 6, []);
    // 2026-07-05 是周日
    const sun = cells.find((c) => c.key === "2026-07-05");
    expect(sun?.isWeekend).toBe(true);
  });

  it("工作日 isWeekend = false", () => {
    const cells = buildMonthGrid(2026, 6, []);
    // 2026-07-15 是周三
    const wed = cells.find((c) => c.key === "2026-07-15");
    expect(wed?.isWeekend).toBe(false);
  });

  it("任务按 dayKey 桶到对应格", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", title: "A" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T12:00:00.000Z", title: "B" });
    const cells = buildMonthGrid(2026, 6, [t1, t2]);
    const july15 = cells.find((c) => c.key === "2026-07-15");
    expect(july15?.tasks).toHaveLength(2);
  });

  it("无 dayKey 的任务不出现在任何格", () => {
    const t = makeTask({ id: "t1", due_date: null, created_at: null as unknown as string });
    const cells = buildMonthGrid(2026, 6, [t]);
    expect(cells.every((c) => c.tasks.length === 0)).toBe(true);
  });
});

describe("buildYearMonths", () => {
  it("返回 12 个月", () => {
    const months = buildYearMonths(2026, []);
    expect(months).toHaveLength(12);
  });

  it("monthIdx 顺序 0-11", () => {
    const months = buildYearMonths(2026, []);
    expect(months.map((m) => m.monthIdx)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("label 对应中文月份", () => {
    const months = buildYearMonths(2026, []);
    expect(months[0].label).toBe("一月");
    expect(months[6].label).toBe("七月");
    expect(months[11].label).toBe("十二月");
  });

  it("每月含 42 格小月历", () => {
    const months = buildYearMonths(2026, []);
    for (const m of months) {
      expect(m.cells).toHaveLength(42);
    }
  });
});

describe("buildWeekColumns", () => {
  it("返回 7 列", () => {
    const monday = new Date(2026, 6, 13); // 2026-07-13 周一
    const cols = buildWeekColumns(monday, []);
    expect(cols).toHaveLength(7);
  });

  it("第一列是给定的周一", () => {
    const monday = new Date(2026, 6, 13);
    const cols = buildWeekColumns(monday, []);
    expect(cols[0].key).toBe("2026-07-13");
  });

  it("最后一列是周日", () => {
    const monday = new Date(2026, 6, 13);
    const cols = buildWeekColumns(monday, []);
    expect(cols[6].key).toBe("2026-07-19");
  });

  it("weekdayLabel 中文", () => {
    const monday = new Date(2026, 6, 13);
    const cols = buildWeekColumns(monday, []);
    expect(cols[0].weekdayLabel).toBe("周一");
    expect(cols[6].weekdayLabel).toBe("周日");
  });

  it("任务分桶到对应列", () => {
    const monday = new Date(2026, 6, 13);
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    const cols = buildWeekColumns(monday, [t1]);
    // 2026-07-15 是周三
    expect(cols[2].tasks).toHaveLength(1);
  });

  it("跨月/跨年日期处理", () => {
    // 2026-08-31 是周一，往后 6 天跨入 9 月
    const monday = new Date(2026, 7, 31);
    const cols = buildWeekColumns(monday, []);
    expect(cols[0].key).toBe("2026-08-31");
    expect(cols[6].key).toBe("2026-09-06");
  });
});

describe("groupAgendaByDay", () => {
  it("空任务返回空数组", () => {
    expect(groupAgendaByDay([])).toEqual([]);
  });

  it("按天分组", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T12:00:00.000Z" });
    const t3 = makeTask({ id: "t3", due_date: "2026-07-20T08:00:00.000Z" });
    const groups = groupAgendaByDay([t1, t2, t3]);
    expect(groups).toHaveLength(2);
    // v2.6.13：日期倒序，7-20 在前
    expect(groups[0].key).toBe("2026-07-20");
    expect(groups[0].tasks).toHaveLength(1);
    expect(groups[1].key).toBe("2026-07-15");
    expect(groups[1].tasks).toHaveLength(2);
  });

  it("按日期倒序（最新在前）", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-20T00:00:00.000Z" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T00:00:00.000Z" });
    const groups = groupAgendaByDay([t1, t2]);
    // v2.6.13：7-20 在前
    expect(groups[0].key).toBe("2026-07-20");
    expect(groups[1].key).toBe("2026-07-15");
  });

  it("同日任务按时间倒序（最晚在前）", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T12:00:00.000Z" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T08:00:00.000Z" });
    const groups = groupAgendaByDay([t1, t2]);
    // v2.6.13：12:00 应在 8:00 之前（倒序）
    expect(groups[0].tasks[0].id).toBe("t1");
  });

  it("有时间的任务排在无时间任务之前", () => {
    const t1 = makeTask({ id: "t1", due_date: null }); // 无时间
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T08:00:00.000Z" });
    // 两者都在 7-15
    t1.created_at = "2026-07-15T00:00:00.000Z";
    const groups = groupAgendaByDay([t1, t2]);
    expect(groups[0].tasks[0].id).toBe("t2");
  });

  it("跳过无 dayKey 的任务", () => {
    const t = makeTask({ id: "t1", due_date: null, created_at: null as unknown as string });
    expect(groupAgendaByDay([t])).toEqual([]);
  });

  it("relativeLabel 今天", () => {
    const today = new Date();
    const t = makeTask({ id: "t1", due_date: today.toISOString() });
    const groups = groupAgendaByDay([t]);
    expect(groups[0].relativeLabel).toBe("今天");
  });

  it("dayOfMonth 是纯数字字符串", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    const groups = groupAgendaByDay([t]);
    expect(groups[0].dayOfMonth).toBe("15");
  });
});

describe("v2.30.9：今天基准可注入（跨天 / 休眠唤醒刷新）", () => {
  it("buildMonthGrid 使用注入的 today 判定 isToday", () => {
    const cells = buildMonthGrid(2026, 10, [], new Date(2026, 10, 6, 9, 30));
    expect(cells.find((c) => c.key === "2026-11-06")?.isToday).toBe(true);
    // 同月其他日期不应被误判为今天（旧快照 11.4 场景）
    expect(cells.find((c) => c.key === "2026-11-04")?.isToday).toBe(false);
    expect(cells.filter((c) => c.isToday)).toHaveLength(1);
  });

  it("buildMonthGrid 不传 today 时默认取当前本地时间", () => {
    const now = new Date();
    const cells = buildMonthGrid(now.getFullYear(), now.getMonth(), []);
    expect(cells.find((c) => c.key === dateKey(now))?.isToday).toBe(true);
  });

  it("buildYearMonths 透传 today 到 12 个小月历", () => {
    const months = buildYearMonths(2026, [], new Date(2026, 10, 6, 9, 30));
    const nov = months[10].cells;
    expect(nov.find((c) => c.key === "2026-11-06")?.isToday).toBe(true);
    expect(nov.find((c) => c.key === "2026-11-04")?.isToday).toBe(false);
  });

  it("buildWeekColumns 使用注入的 today 判定 isToday", () => {
    const today = new Date(2026, 10, 6, 9, 30);
    const cols = buildWeekColumns(startOfWeek(today), [], today);
    expect(cols.find((c) => c.key === "2026-11-06")?.isToday).toBe(true);
    expect(cols.filter((c) => c.isToday)).toHaveLength(1);
  });

  it("groupAgendaByDay 使用注入的 today 生成相对标签", () => {
    const task = makeTask({ id: "t1", due_date: "2026-11-06T08:00:00" });
    expect(groupAgendaByDay([task], new Date(2026, 10, 6))[0].relativeLabel).toBe("今天");
    // 基准仍停在 11.4（旧快照）时，11.6 不该被标成今天
    expect(groupAgendaByDay([task], new Date(2026, 10, 4))[0].relativeLabel).toBeNull();
  });
});

describe("中文辅助函数", () => {
  it("cnWeekday", () => {
    expect(cnWeekday(new Date(2026, 6, 13))).toBe("周一");
    expect(cnWeekday(new Date(2026, 6, 19))).toBe("周日");
  });
  it("cnMonth", () => {
    expect(cnMonth(new Date(2026, 6, 15))).toBe("7月");
    expect(cnMonth(new Date(2026, 11, 1))).toBe("12月");
  });
  it("cnMonthRange 同月", () => {
    expect(cnMonthRange(new Date(2026, 8, 4), new Date(2026, 8, 10))).toBe("9月4日 - 10日");
  });
  it("cnMonthRange 跨月", () => {
    expect(cnMonthRange(new Date(2026, 7, 31), new Date(2026, 8, 6))).toBe("8月31日 - 9月6日");
  });
});

describe("常量", () => {
  it("WEEKDAY_LABELS 中文 7 天", () => {
    expect(WEEKDAY_LABELS).toEqual(["一", "二", "三", "四", "五", "六", "日"]);
  });
  it("MONTH_LABELS 中文 12 月", () => {
    expect(MONTH_LABELS).toHaveLength(12);
    expect(MONTH_LABELS[0]).toBe("一月");
    expect(MONTH_LABELS[11]).toBe("十二月");
  });
});

describe("layoutWeekTasks (v2.6.17 新增 / v2.6.18 重构)", () => {
  it("空任务列表 → 空布局", () => {
    expect(layoutWeekTasks([], 56)).toEqual([]);
  });

  it("单个任务 → rowInSlot=0, totalRows=3, hiddenCount=0", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    const layouts = layoutWeekTasks([t], 56);
    expect(layouts).toHaveLength(1);
    expect(layouts[0].task.id).toBe("t1");
    // v2.6.18：行优先字段
    expect(layouts[0].rowInSlot).toBe(0);
    expect(layouts[0].totalRows).toBe(3);
    expect(layouts[0].hiddenCount).toBe(0);
    expect(layouts[0].slotIdx).toBe(1); // 08:00 → 第 1 段
    expect(layouts[0].topOffset).toBe(56); // 1 * 56
    expect(layouts[0].taskHeight).toBeCloseTo(56 / 3 - 2, 5); // 18.666... - 2 = 16.666...
    expect(layouts[0].time).toBe("08:00");
  });

  it("同 slot 2 任务 → 垂直堆叠 rowInSlot=0/1, totalRows=3, hiddenCount=0", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T08:00:00" });
    const layouts = layoutWeekTasks([t1, t2], 56);
    expect(layouts).toHaveLength(2);
    // 同 slot，按 task.id 排序：t1 排前面
    expect(layouts[0].task.id).toBe("t1");
    expect(layouts[0].rowInSlot).toBe(0);
    expect(layouts[0].totalRows).toBe(3);
    expect(layouts[0].hiddenCount).toBe(0);
    expect(layouts[1].task.id).toBe("t2");
    expect(layouts[1].rowInSlot).toBe(1);
    expect(layouts[1].totalRows).toBe(3);
    expect(layouts[1].hiddenCount).toBe(0);
    // topOffset 严格按 rowHeight 递增
    const rowHeight = 56 / 3;
    expect(layouts[0].topOffset).toBe(56); // slotIdx 1 * 56 + 0
    expect(layouts[1].topOffset).toBeCloseTo(56 + rowHeight, 5);
    // 高度相同
    expect(layouts[0].taskHeight).toBe(layouts[1].taskHeight);
  });

  it("同 slot 3 任务 → 垂直堆叠 rowInSlot=0/1/2, totalRows=3, hiddenCount=0", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T14:00:00" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T14:00:00" });
    const t3 = makeTask({ id: "t3", due_date: "2026-07-15T14:00:00" });
    const layouts = layoutWeekTasks([t1, t2, t3], 56);
    expect(layouts).toHaveLength(3);
    expect(layouts.map((l) => l.rowInSlot)).toEqual([0, 1, 2]);
    expect(layouts.every((l) => l.totalRows === 3)).toBe(true);
    expect(layouts.every((l) => l.hiddenCount === 0)).toBe(true);
  });

  it("同 slot 4 任务 → 前 3 个显示 + hiddenCount=1, totalRows=4", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t2", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t3", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t4", due_date: "2026-07-15T14:00:00" }),
    ];
    const layouts = layoutWeekTasks(tasks, 56);
    // v2.6.18：只返回前 3 个，t4 被隐藏
    expect(layouts).toHaveLength(3);
    expect(layouts.map((l) => l.task.id)).toEqual(["t1", "t2", "t3"]);
    // 所有 visible 任务的 hiddenCount=1
    expect(layouts.every((l) => l.hiddenCount === 1)).toBe(true);
    // totalRows=4（有 +N）
    expect(layouts.every((l) => l.totalRows === 4)).toBe(true);
  });

  it("同 slot 7 任务 → 前 3 个显示 + hiddenCount=4, totalRows=4", () => {
    const tasks = Array.from({ length: 7 }, (_, i) =>
      makeTask({ id: `t${i + 1}`, due_date: "2026-07-15T14:00:00" })
    );
    const layouts = layoutWeekTasks(tasks, 56);
    expect(layouts).toHaveLength(3); // 只显示前 3
    expect(layouts.every((l) => l.hiddenCount === 4)).toBe(true);
    expect(layouts.every((l) => l.totalRows === 4)).toBe(true);
  });

  it("不同 slot 任务分别布局（不互相影响）", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T09:00:00" });
    const t3 = makeTask({ id: "t3", due_date: "2026-07-15T14:00:00" });
    const layouts = layoutWeekTasks([t1, t2, t3], 56);
    // 3 个不同 slot，每个 totalRows=3, hiddenCount=0
    expect(layouts).toHaveLength(3);
    expect(layouts.every((l) => l.totalRows === 3)).toBe(true);
    expect(layouts.every((l) => l.hiddenCount === 0)).toBe(true);
    expect(layouts.map((l) => l.slotIdx)).toEqual([1, 2, 7]);
  });

  it("同 slot 内按 startMinutes 升序排序（30 分钟在前）", () => {
    const t830 = makeTask({ id: "t-830", due_date: "2026-07-15T08:30:00" });
    const t800 = makeTask({ id: "t-800", due_date: "2026-07-15T08:00:00" });
    const t900 = makeTask({ id: "t-900", due_date: "2026-07-15T09:00:00" });
    const layouts = layoutWeekTasks([t830, t800, t900], 56);
    // 8:00 和 8:30 同 slot（08:00 段），9:00 在 09:00 段
    const slot1Layouts = layouts.filter((l) => l.slotIdx === 1);
    expect(slot1Layouts).toHaveLength(2);
    // 按 startMinutes 升序：8:00 在前（rowInSlot=0），8:30 在后（rowInSlot=1）
    expect(slot1Layouts[0].task.id).toBe("t-800");
    expect(slot1Layouts[0].rowInSlot).toBe(0);
    expect(slot1Layouts[1].task.id).toBe("t-830");
    expect(slot1Layouts[1].rowInSlot).toBe(1);
  });

  it("无时间的任务（taskTimeKey=null）被忽略", () => {
    const tWithTime = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    const tAllDay = makeTask({ id: "t-all-day", due_date: "2026-07-15" });
    const layouts = layoutWeekTasks([tWithTime, tAllDay], 56);
    expect(layouts).toHaveLength(1);
    expect(layouts[0].task.id).toBe("t1");
  });

  it("时间无效的任务（如 7:00 不在 15 段内）被忽略", () => {
    const t7 = makeTask({ id: "t7", due_date: "2026-07-15T07:00:00" });
    const t8 = makeTask({ id: "t8", due_date: "2026-07-15T08:00:00" });
    const layouts = layoutWeekTasks([t7, t8], 56);
    expect(layouts).toHaveLength(1);
    expect(layouts[0].task.id).toBe("t8");
  });

  it("topOffset 严格按 slotIdx * slotHeight + rowInSlot * rowHeight 计算", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T13:00:00" });
    const layouts = layoutWeekTasks([t], 56);
    // 13:00 → slotIdx 6, rowInSlot 0, totalRows 3
    expect(layouts[0].topOffset).toBe(6 * 56);
  });

  it("同 slot 4 任务 → 顶部 task rowInSlot=0, 第 2 个 rowInSlot=1, 第 3 个 rowInSlot=2", () => {
    const tasks = [
      makeTask({ id: "a", due_date: "2026-07-15T08:00:00" }),
      makeTask({ id: "b", due_date: "2026-07-15T08:00:00" }),
      makeTask({ id: "c", due_date: "2026-07-15T08:00:00" }),
      makeTask({ id: "d", due_date: "2026-07-15T08:00:00" }),
    ];
    const layouts = layoutWeekTasks(tasks, 56);
    expect(layouts.map((l) => l.rowInSlot)).toEqual([0, 1, 2]);
    expect(layouts.every((l) => l.totalRows === 4)).toBe(true);
    expect(layouts.every((l) => l.hiddenCount === 1)).toBe(true);
  });

  it("不同 slot 的 hiddenCount 互不影响", () => {
    // slot 1 有 4 个任务（hiddenCount=1），slot 2 有 1 个任务（hiddenCount=0）
    const t1 = makeTask({ id: "a", due_date: "2026-07-15T08:00:00" });
    const t2 = makeTask({ id: "b", due_date: "2026-07-15T08:00:00" });
    const t3 = makeTask({ id: "c", due_date: "2026-07-15T08:00:00" });
    const t4 = makeTask({ id: "d", due_date: "2026-07-15T08:00:00" });
    const t5 = makeTask({ id: "e", due_date: "2026-07-15T09:00:00" });
    const layouts = layoutWeekTasks([t1, t2, t3, t4, t5], 56);
    // slot 1: 3 visible (hiddenCount=1)
    const slot1Layouts = layouts.filter((l) => l.slotIdx === 1);
    expect(slot1Layouts.every((l) => l.hiddenCount === 1)).toBe(true);
    expect(slot1Layouts.every((l) => l.totalRows === 4)).toBe(true);
    // slot 2: 1 visible (hiddenCount=0)
    const slot2Layouts = layouts.filter((l) => l.slotIdx === 2);
    expect(slot2Layouts.every((l) => l.hiddenCount === 0)).toBe(true);
    expect(slot2Layouts.every((l) => l.totalRows === 3)).toBe(true);
  });
});
