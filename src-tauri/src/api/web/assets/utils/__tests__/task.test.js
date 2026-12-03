import { describe, expect, it } from "vitest";
import {
  bucketOf,
  countsOf,
  getAnchorDate,
  groupTasks,
  inView,
  isOverdueOpen,
  searchTasks,
  sortTasks,
  todayProgress,
} from "../task.js";

const NOW = new Date(2026, 11, 3, 10, 0, 0); // 2026-12-03 周四

const STATUSES = [
  { value: "short_term", label: "短期", kind: "active", color: "#3b82f6" },
  { value: "doing", label: "进行中", kind: "active", color: "#5b5bd6" },
  { value: "done", label: "已完成", kind: "completed", color: "#16a34a" },
  { value: "cancelled", label: "已取消", kind: "cancelled", color: "#9ca3af" },
];

let seq = 0;
function task(overrides = {}) {
  seq += 1;
  return {
    id: `t${seq}`,
    title: `任务 ${seq}`,
    description: "",
    status: "short_term",
    priority: 2,
    project_id: null,
    inbox: false,
    due_date: null,
    started_at: "2026-12-01T09:00",
    created_at: "2026-12-01T09:00",
    completed_at: null,
    tag_ids: [],
    ...overrides,
  };
}

describe("getAnchorDate", () => {
  it("优先 due_date，其次 started_at，最后 created_at", () => {
    expect(getAnchorDate(task({ due_date: "2026-12-03T18:00" })).getDate()).toBe(3);
    expect(getAnchorDate(task({ started_at: "2026-12-02T09:00" })).getDate()).toBe(2);
    const t = task();
    delete t.started_at;
    expect(getAnchorDate(t).getDate()).toBe(1);
  });
});

describe("isOverdueOpen", () => {
  it("截止早于现在且未完成才算逾期", () => {
    expect(isOverdueOpen(task({ due_date: "2026-12-02T18:00" }), NOW, STATUSES)).toBe(true);
    expect(isOverdueOpen(task({ due_date: "2026-12-04T18:00" }), NOW, STATUSES)).toBe(false);
    expect(
      isOverdueOpen(
        task({ due_date: "2026-12-02T18:00", status: "done" }),
        NOW,
        STATUSES,
      ),
    ).toBe(false);
  });
});

describe("inView", () => {
  it("today：逾期未完成 + 今天锚定日期", () => {
    expect(inView(task({ due_date: "2026-12-03T18:00" }), "today", NOW, STATUSES)).toBe(true);
    expect(inView(task({ due_date: "2026-12-02T18:00" }), "today", NOW, STATUSES)).toBe(true);
    expect(
      inView(
        task({ started_at: null, created_at: "2026-12-03T01:00" }),
        "today",
        NOW,
        STATUSES,
      ),
    ).toBe(true);
    expect(inView(task({ due_date: "2026-12-05T18:00" }), "today", NOW, STATUSES)).toBe(false);
  });

  it("today / week 均排除已完成", () => {
    const done = task({ due_date: "2026-12-03T18:00", status: "done" });
    expect(inView(done, "today", NOW, STATUSES)).toBe(false);
    expect(inView(done, "week", NOW, STATUSES)).toBe(false);
  });

  it("inbox：仅收件箱未完成", () => {
    expect(inView(task({ inbox: true }), "inbox", NOW, STATUSES)).toBe(true);
    expect(inView(task({ inbox: true, status: "done" }), "inbox", NOW, STATUSES)).toBe(false);
    expect(inView(task({ inbox: false }), "inbox", NOW, STATUSES)).toBe(false);
  });

  it("week：本周一至周日或逾期", () => {
    expect(inView(task({ due_date: "2026-12-05T18:00" }), "week", NOW, STATUSES)).toBe(true);
    expect(inView(task({ due_date: "2026-12-08T18:00" }), "week", NOW, STATUSES)).toBe(false);
    expect(inView(task({ due_date: "2026-11-29T18:00" }), "week", NOW, STATUSES)).toBe(true);
  });

  it("doing / completed", () => {
    expect(inView(task({ status: "doing" }), "doing", NOW, STATUSES)).toBe(true);
    expect(inView(task({ status: "done" }), "completed", NOW, STATUSES)).toBe(true);
  });
});

describe("bucketOf", () => {
  it("按逾期 / 今天 / 本周 / 以后 / 已完成归类", () => {
    expect(bucketOf(task({ due_date: "2026-12-02T18:00" }), NOW, STATUSES)).toBe("overdue");
    expect(bucketOf(task({ due_date: "2026-12-03T18:00" }), NOW, STATUSES)).toBe("today");
    expect(bucketOf(task({ due_date: "2026-12-05T18:00" }), NOW, STATUSES)).toBe("week");
    expect(bucketOf(task({ due_date: "2026-12-20T18:00" }), NOW, STATUSES)).toBe("later");
    expect(bucketOf(task({ status: "done" }), NOW, STATUSES)).toBe("completed");
  });
});

describe("sortTasks", () => {
  it("默认按截止时间升序，无截止置底，优先级做次级排序", () => {
    const rows = [
      task({ title: "无截止", due_date: null }),
      task({ title: "晚", due_date: "2026-12-05T18:00" }),
      task({ title: "早-P2", due_date: "2026-12-03T09:00", priority: 2 }),
      task({ title: "早-P0", due_date: "2026-12-03T09:00", priority: 0 }),
    ];
    expect(sortTasks(rows, "due").map((t) => t.title)).toEqual([
      "早-P0",
      "早-P2",
      "晚",
      "无截止",
    ]);
  });

  it("priority 模式 P0 在前", () => {
    const rows = [task({ priority: 3 }), task({ priority: 0 }), task({ priority: 1 })];
    expect(sortTasks(rows, "priority").map((t) => t.priority)).toEqual([0, 1, 3]);
  });
});

describe("groupTasks", () => {
  it("按项目分组时收件箱置顶", () => {
    const projects = [{ id: "p1", name: "项目一", color: "#f00" }];
    const rows = [
      task({ project_id: "p1" }),
      task({ project_id: null }),
      task({ project_id: "p1" }),
    ];
    const groups = groupTasks(rows, "project", { projects });
    expect(groups[0].label).toBe("收件箱");
    expect(groups[0].tasks).toHaveLength(1);
    expect(groups[1].label).toBe("项目一");
    expect(groups[1].tasks).toHaveLength(2);
  });

  it("按优先级分组过滤空组", () => {
    const groups = groupTasks([task({ priority: 0 })], "priority", {});
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("0");
  });

  it("按状态分组按字典顺序", () => {
    const groups = groupTasks(
      [task({ status: "doing" }), task({ status: "short_term" })],
      "status",
      { statuses: STATUSES },
    );
    expect(groups.map((g) => g.key)).toEqual(["short_term", "doing"]);
  });
});

describe("searchTasks", () => {
  it("大小写不敏感匹配标题与描述", () => {
    const rows = [
      task({ title: "Design Review" }),
      task({ title: "写周报", description: "包含 DESIGN 关键词" }),
      task({ title: "无关" }),
    ];
    expect(searchTasks(rows, "design")).toHaveLength(2);
    expect(searchTasks(rows, "周报")).toHaveLength(1);
    expect(searchTasks(rows, "  ")).toHaveLength(0);
  });
});

describe("countsOf", () => {
  it("统计今天 / 逾期 / 进行中 / 收件箱 / 本周 / 已完成", () => {
    const rows = [
      task({ due_date: "2026-12-03T18:00" }),
      task({ due_date: "2026-12-02T18:00" }),
      task({ status: "doing" }),
      task({ inbox: true }),
      task({ status: "done" }),
    ];
    const counts = countsOf(rows, NOW, STATUSES);
    expect(counts.overdue).toBe(1);
    expect(counts.doing).toBe(1);
    expect(counts.inbox).toBe(1);
    expect(counts.completed).toBe(1);
    expect(counts.today).toBeGreaterThanOrEqual(1);
    expect(counts.week).toBeGreaterThanOrEqual(1);
  });
});

describe("todayProgress", () => {
  it("今日已完成按 completed_at 统计", () => {
    const rows = [
      task({ due_date: "2026-12-03T18:00" }),
      task({ status: "done", completed_at: "2026-12-03T09:30" }),
      task({ status: "done", completed_at: "2026-12-01T09:30" }),
    ];
    const progress = todayProgress(rows, NOW, STATUSES);
    expect(progress.done).toBe(1);
    expect(progress.total).toBe(2);
    expect(progress.percent).toBe(50);
  });
});
