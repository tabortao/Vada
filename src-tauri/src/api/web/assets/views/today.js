/**
 * 今天页：日期 + 问候 + 今日进度 + 已逾期 / 今天到期 / 进行中
 */
import { el, emptyState } from "../ui.js";
import { renderTaskRow } from "../components/task-row.js";
import * as store from "../store.js";
import { greeting, todayLabel } from "../utils/date.js";
import {
  inView,
  isCompleted,
  isOverdueOpen,
  sortTasks,
  todayProgress,
} from "../utils/task.js";
import { navigate, path } from "../router.js";

function section(title, tasks, ctx, { danger = false, more = null } = {}) {
  if (!tasks.length) return null;
  const card = el("div", { class: "card" });
  tasks.forEach((task) => {
    card.appendChild(
      renderTaskRow(task, {
        onToggle: ctx.toggleTask,
        onOpen: ctx.openTask,
      }),
    );
  });
  const head = el("div", { class: "section-head" }, [
    el("span", { class: `section-title${danger ? " danger" : ""}`, text: title }),
    more
      ? el("button", {
          class: "section-more",
          type: "button",
          text: more.label,
          onclick: more.onClick,
        })
      : null,
  ]);
  return el("div", { class: "section" }, [head, card]);
}

export function renderToday(root, ctx) {
  const now = new Date();
  const statuses = store.state.statuses;
  const tasks = store.state.tasks;

  const progress = todayProgress(tasks, now, statuses);
  const overdue = sortTasks(
    tasks.filter((t) => isOverdueOpen(t, now, statuses)),
    "due",
  );
  const overdueIds = new Set(overdue.map((t) => t.id));

  const todayTasks = sortTasks(
    tasks.filter(
      (t) => inView(t, "today", now, statuses) && !overdueIds.has(t.id),
    ),
    "due",
  );
  const todayIds = new Set(todayTasks.map((t) => t.id));

  const doing = sortTasks(
    tasks.filter(
      (t) =>
        t.status === "doing" &&
        !isCompleted(t, statuses) &&
        !overdueIds.has(t.id) &&
        !todayIds.has(t.id),
    ),
    "due",
  );

  /* 顶部 */
  root.appendChild(
    el("div", { class: "page-head" }, [
      el("h1", { text: "今天" }),
      el("div", { class: "sub", text: `${todayLabel(now)} · ${greeting(now)}` }),
      el("div", { style: "margin-top:12px" }, [
        el("div", {
          class: "summary",
          text: progress.total
            ? `今日已完成 ${progress.done} / ${progress.total}`
            : "今天还没有安排",
        }),
        el("div", { class: "progress-line" }, [
          el("i", { style: `width:${progress.percent}%` }),
        ]),
      ]),
    ]),
  );

  /* 快捷新增入口 */
  const quick = el(
    "button",
    {
      class: "list-item",
      type: "button",
      style:
        "margin:10px 0 2px;border-radius:16px;background:var(--card);box-shadow:var(--shadow);border:1px dashed var(--line)",
      onclick: () => ctx.openQuickAdd(),
    },
    [el("span", { class: "li-title", text: "＋ 添加任务…" })],
  );
  root.appendChild(quick);

  const sections = [
    section("已逾期", overdue, ctx, { danger: true }),
    section("今天到期", todayTasks, ctx),
    section("进行中", doing.slice(0, 5), ctx, {
      more:
        doing.length > 5
          ? {
              label: `查看全部 ${doing.length}`,
              onClick: () => navigate(path("tasks", { view: "doing" })),
            }
          : null,
    }),
  ].filter(Boolean);

  if (!sections.length) {
    root.appendChild(
      emptyState({
        emoji: "🌤️",
        title: "今天没有待办",
        desc: "享受一下，或者添加一个新任务",
      }),
    );
  } else {
    sections.forEach((node) => root.appendChild(node));
  }
}
