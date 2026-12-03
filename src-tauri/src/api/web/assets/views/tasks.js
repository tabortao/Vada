/**
 * 任务页：全部 / 收件箱 / 本周 / 进行中 / 已完成
 * 支持时间桶分组、项目 / 优先级 / 状态分组、筛选、排序、已完成折叠。
 */
import { el, emptyState } from "../ui.js";
import { renderTaskRow } from "../components/task-row.js";
import { openFilterSheet } from "../components/filter-sheet.js";
import * as store from "../store.js";
import {
  bucketOf,
  groupTasks,
  inView,
  isCompleted,
  isOverdueOpen,
  sortTasks,
} from "../utils/task.js";
import { navigate, path } from "../router.js";

const VIEWS = [
  { key: "all", label: "全部" },
  { key: "inbox", label: "收件箱" },
  { key: "week", label: "本周" },
  { key: "doing", label: "进行中" },
  { key: "completed", label: "已完成" },
];

const BUCKETS = [
  { key: "overdue", label: "已逾期", danger: true },
  { key: "today", label: "今天" },
  { key: "week", label: "本周" },
  { key: "later", label: "以后" },
];

let showCompleted = false;

function applyFilters(tasks, now) {
  const f = store.filters;
  const statuses = store.state.statuses;
  return tasks.filter((task) => {
    if (f.statuses.length && !f.statuses.includes(task.status)) return false;
    if (f.priorities.length && !f.priorities.includes(task.priority ?? 2)) return false;
    if (
      f.tagIds.length &&
      !(task.tag_ids || []).some((id) => f.tagIds.includes(id))
    ) {
      return false;
    }
    if (f.projectId && task.project_id !== f.projectId) return false;
    if (f.overdueOnly && !isOverdueOpen(task, now, statuses)) return false;
    return true;
  });
}

function groupCard(rows, ctx) {
  const card = el("div", { class: "card" });
  rows.forEach((task) => {
    card.appendChild(
      renderTaskRow(task, { onToggle: ctx.toggleTask, onOpen: ctx.openTask }),
    );
  });
  return card;
}

function groupSection(label, rows, ctx, { danger = false, count = null } = {}) {
  if (!rows.length) return null;
  const title = count === null ? label : `${label} ${count}`;
  return el("div", { class: "section" }, [
    title
      ? el("div", { class: "section-head" }, [
          el("span", {
            class: `section-title${danger ? " danger" : ""}`,
            text: title,
          }),
        ])
      : null,
    groupCard(rows, ctx),
  ]);
}

function renderBuckets(root, rows, ctx, now) {
  const buckets = {};
  BUCKETS.forEach((b) => {
    buckets[b.key] = [];
  });
  rows.forEach((task) => {
    const key = bucketOf(task, now, store.state.statuses);
    if (key === "completed") return;
    (buckets[key] || buckets.later).push(task);
  });

  let rendered = 0;
  BUCKETS.forEach((b) => {
    const list = sortTasks(buckets[b.key] || [], store.filters.sort);
    const node = groupSection(b.label, list, ctx, { danger: b.danger });
    if (node) {
      rendered += 1;
      root.appendChild(node);
    }
  });

  const completed = rows.filter((t) => isCompleted(t, store.state.statuses));
  if (completed.length) {
    const head = el("div", { class: "section-head" }, [
      el("span", { class: "section-title", text: `已完成 ${completed.length}` }),
      el("button", {
        class: "section-more",
        type: "button",
        text: showCompleted ? "收起" : "展开",
        onclick: () => {
          showCompleted = !showCompleted;
          ctx.rerender();
        },
      }),
    ]);
    root.appendChild(el("div", { class: "section" }, [head]));
    if (showCompleted) {
      const sorted = [...completed].sort((a, b) =>
        String(b.completed_at || "").localeCompare(String(a.completed_at || "")),
      );
      root.appendChild(groupCard(sorted, ctx));
    }
  }
  return rendered;
}

export function renderTasks(root, ctx) {
  const now = new Date();
  const statuses = store.state.statuses;
  const view = ctx.route.params.get("view") || "all";

  /* 顶部标题 + 搜索 / 筛选 */
  const filterBtn = el("button", {
    class: "icon-btn",
    type: "button",
    "aria-label": "筛选",
  });
  filterBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 5h18M6 12h12M10 19h4"/></svg>';
  if (store.filterActive()) {
    filterBtn.style.color = "var(--accent)";
    filterBtn.style.background = "var(--accent-soft)";
  }
  filterBtn.addEventListener("click", () => openFilterSheet(ctx.rerender));

  const searchBtn = el("button", {
    class: "icon-btn",
    type: "button",
    "aria-label": "搜索",
    onclick: () => navigate("search"),
  });
  searchBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

  root.appendChild(
    el("div", { class: "page-head" }, [
      el("div", { class: "page-head-row" }, [
        el("h1", { text: "任务" }),
        el("div", { style: "display:flex;gap:4px" }, [searchBtn, filterBtn]),
      ]),
    ]),
  );

  /* 分段控件 */
  const segments = el("div", { class: "segments" });
  VIEWS.forEach((v) => {
    segments.appendChild(
      el("button", {
        class: `segment${view === v.key ? " active" : ""}`,
        type: "button",
        text: v.label,
        onclick: () => navigate(path("tasks", { view: v.key })),
      }),
    );
  });
  root.appendChild(segments);

  /* 数据 */
  let rows = store.state.tasks.filter((t) => inView(t, view, now, statuses));
  rows = applyFilters(rows, now);

  if (!rows.length) {
    const messages = {
      all: { emoji: "🗒️", title: "还没有任务", desc: "点击右下角 + 添加第一个任务" },
      inbox: { emoji: "📥", title: "收件箱是空的", desc: "没有归属项目的任务会出现在这里" },
      week: { emoji: "📅", title: "本周没有安排", desc: "给任务设置截止时间后会出现在这里" },
      doing: { emoji: "🚀", title: "没有进行中的任务", desc: "把任务状态改为「进行中」即可" },
      completed: { emoji: "✅", title: "还没有完成的任务", desc: "完成的任务会归档在这里" },
    };
    root.appendChild(emptyState(messages[view] || messages.all));
    return;
  }

  if (view === "all" && store.filters.group === "bucket") {
    renderBuckets(root, rows, ctx, now);
    return;
  }

  if (view === "completed") {
    rows.sort((a, b) =>
      String(b.completed_at || "").localeCompare(String(a.completed_at || "")),
    );
  } else {
    rows = sortTasks(rows, store.filters.sort);
  }

  /* 分组渲染 */
  const groupKey = store.filters.group === "bucket" ? "none" : store.filters.group;
  const groups = groupTasks(rows, groupKey, {
    projects: store.state.projects,
    statuses,
  });
  groups.forEach((group) => {
    const list = sortTasks(group.tasks, store.filters.sort);
    const node = groupSection(group.label || "", list, ctx);
    if (node) root.appendChild(node);
  });
}
