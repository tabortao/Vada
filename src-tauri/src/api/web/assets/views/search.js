/**
 * 搜索页：本地匹配标题 / 描述（输入即筛）
 */
import { el, emptyState } from "../ui.js";
import { renderTaskRow } from "../components/task-row.js";
import * as store from "../store.js";
import { searchTasks, sortTasks } from "../utils/task.js";
import { navigate } from "../router.js";

export function renderSearch(root, ctx) {
  const back = el("button", { class: "back-btn", type: "button", text: "‹ 任务" });
  back.addEventListener("click", () => navigate("tasks"));

  const input = el("input", {
    class: "input",
    type: "search",
    placeholder: "搜索标题或描述…",
    autocomplete: "off",
  });

  const results = el("div", { class: "section" });

  const paint = () => {
    results.textContent = "";
    const keyword = input.value;
    if (!keyword.trim()) {
      results.appendChild(
        el("p", { class: "hint", text: "输入关键词开始搜索", style: "padding:8px 4px" }),
      );
      return;
    }
    const rows = sortTasks(
      searchTasks(store.state.tasks, keyword).slice(0, 100),
      "due",
    );
    if (!rows.length) {
      results.appendChild(
        emptyState({ emoji: "🔍", title: "没有匹配的任务", desc: "换个关键词试试" }),
      );
      return;
    }
    const card = el("div", { class: "card" });
    rows.forEach((task) => {
      card.appendChild(
        renderTaskRow(task, { onToggle: ctx.toggleTask, onOpen: ctx.openTask }),
      );
    });
    results.appendChild(card);
  };

  input.addEventListener("input", paint);

  root.appendChild(
    el("div", { class: "page-head" }, [back, el("h1", { text: "搜索" })]),
  );
  root.appendChild(input);
  root.appendChild(results);
  paint();
  setTimeout(() => input.focus(), 80);
}
