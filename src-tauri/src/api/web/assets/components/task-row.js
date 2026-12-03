/**
 * 任务行：复选框 + 标题 + 元信息（项目 / 截止 / 状态 / 标签）
 * 行为：点击复选框完成 / 重开；点击行打开详情弹层。
 */
import { el, iconEl } from "../ui.js";
import { formatDue } from "../utils/date.js";
import { isCompleted, isOverdueOpen, statusMeta } from "../utils/task.js";
import { projectById, tagById, state } from "../store.js";

export function renderTaskRow(task, options = {}) {
  const { onOpen, onToggle, showProject = true } = options;
  const done = isCompleted(task, state.statuses);
  const overdue = isOverdueOpen(task, new Date(), state.statuses);
  const status = statusMeta(state.statuses, task.status);
  const priority = Math.min(3, Math.max(0, task.priority ?? 2));

  const check = el(
    "button",
    {
      class: `check${done ? " checked" : ""}`,
      type: "button",
      "aria-label": done ? "重新打开任务" : "标记任务完成",
      "aria-pressed": done ? "true" : "false",
    },
    [iconEl("check")],
  );
  check.addEventListener("click", (event) => {
    event.stopPropagation();
    onToggle && onToggle(task, !done);
  });

  const meta = [];
  if (showProject) {
    const project = task.project_id ? projectById(task.project_id) : null;
    if (project) {
      meta.push(
        el("span", {}, [
          el("i", {
            class: "dot",
            style: `background:${project.color || "#9ca3af"}`,
          }),
          document.createTextNode(project.name),
        ]),
      );
    } else if (!task.project_id) {
      meta.push(el("span", {}, [el("i", { class: "dot", style: "background:#9ca3af" }), document.createTextNode("收件箱")]));
    }
  }
  if (task.due_date) {
    meta.push(
      el("span", { class: `due${overdue ? " overdue" : ""}` }, [
        iconEl("clock"),
        document.createTextNode(formatDue(task.due_date)),
      ]),
    );
  }
  if (task.status !== "short_term") {
    meta.push(
      el("span", {
        class: "meta-chip",
        text: status.label,
        style: `color:${status.color || "var(--muted)"};border-color:${status.color || "var(--line)"}33`,
      }),
    );
  }
  (task.tag_ids || []).slice(0, 2).forEach((tagId) => {
    const tag = tagById(tagId);
    if (tag) meta.push(el("span", { class: "meta-chip", text: `#${tag.name}` }));
  });

  const row = el(
    "div",
    {
      class: `task-row${done ? " done" : ""}`,
      role: "button",
      tabindex: "0",
    },
    [
      el("i", { class: `prio-bar prio-${priority}` }),
      check,
      el("div", { class: "task-main" }, [
        el("div", { class: "task-title", text: task.title }),
        meta.length ? el("div", { class: "task-meta" }, meta) : null,
      ]),
    ],
  );

  const open = () => onOpen && onOpen(task);
  row.addEventListener("click", open);
  row.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  });
  return row;
}
