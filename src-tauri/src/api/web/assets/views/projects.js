/**
 * 项目页：活跃项目列表 + 单项目任务列表
 */
import { el, emptyState } from "../ui.js";
import { renderTaskRow } from "../components/task-row.js";
import * as store from "../store.js";
import { navigate } from "../router.js";
import { isCompleted, sortTasks } from "../utils/task.js";

function renderProject(root, ctx, id) {
  const project = store.projectById(id);
  if (!project) {
    root.appendChild(
      emptyState({ emoji: "📁", title: "项目不存在", desc: "可能已归档或被删除" }),
    );
    return;
  }

  const back = el("button", { class: "back-btn", type: "button" });
  back.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  back.appendChild(document.createTextNode("项目"));
  back.addEventListener("click", () => navigate("projects"));

  const rows = sortTasks(
    store.state.tasks.filter((t) => t.project_id === id),
    "due",
  );
  const open = rows.filter((t) => !isCompleted(t, store.state.statuses));
  const done = rows.filter((t) => isCompleted(t, store.state.statuses));

  root.appendChild(
    el("div", { class: "page-head" }, [
      back,
      el("h1", { text: project.name }),
      el("div", {
        class: "sub",
        text: project.code ? `编号 ${project.code}` : "项目任务",
      }),
    ]),
  );

  if (!rows.length) {
    root.appendChild(
      emptyState({
        emoji: "📥",
        title: "项目里还没有任务",
        desc: "点击右下角 + 添加任务到该项目",
      }),
    );
    return;
  }

  if (open.length) {
    const card = el("div", { class: "card" });
    open.forEach((task) => {
      card.appendChild(
        renderTaskRow(task, {
          onToggle: ctx.toggleTask,
          onOpen: ctx.openTask,
          showProject: false,
        }),
      );
    });
    root.appendChild(
      el("div", { class: "section" }, [
        el("div", { class: "section-head" }, [
          el("span", { class: "section-title", text: `未完成 ${open.length}` }),
        ]),
        card,
      ]),
    );
  }

  if (done.length) {
    const card = el("div", { class: "card" });
    done.forEach((task) => {
      card.appendChild(
        renderTaskRow(task, {
          onToggle: ctx.toggleTask,
          onOpen: ctx.openTask,
          showProject: false,
        }),
      );
    });
    root.appendChild(
      el("div", { class: "section" }, [
        el("div", { class: "section-head" }, [
          el("span", { class: "section-title", text: `已完成 ${done.length}` }),
        ]),
        card,
      ]),
    );
  }
}

export function renderProjects(root, ctx) {
  if (ctx.route.id) {
    renderProject(root, ctx, ctx.route.id);
    return;
  }

  const projects = store.state.projects || [];
  root.appendChild(
    el("div", { class: "page-head" }, [
      el("h1", { text: "项目" }),
      el("div", {
        class: "sub",
        text: projects.length ? `${projects.length} 个活跃项目` : "还没有项目",
      }),
    ]),
  );

  if (!projects.length) {
    root.appendChild(
      emptyState({
        emoji: "📁",
        title: "还没有项目",
        desc: "项目请在桌面端创建；Web 端可浏览与添加任务",
      }),
    );
    return;
  }

  const card = el("div", { class: "card list-card" });
  projects.forEach((project) => {
    const item = el(
      "button",
      { class: "list-item", type: "button" },
      [
        el("i", {
          class: "li-dot",
          style: `background:${project.color || "var(--accent)"}`,
        }),
        el("div", { class: "li-main" }, [
          el("div", { class: "li-title", text: project.name }),
          el("div", {
            class: "li-sub",
            text: project.code ? project.code : "项目",
          }),
        ]),
        el("span", {
          class: "li-count",
          text: String(project.task_count ?? 0),
        }),
        el("span", { class: "chev", html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>' }),
      ],
    );
    item.addEventListener("click", () => navigate(`projects/${project.id}`));
    card.appendChild(item);
  });
  root.appendChild(el("div", { class: "section" }, [card]));
}
