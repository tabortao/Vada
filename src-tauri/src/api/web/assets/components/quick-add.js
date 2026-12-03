/**
 * 快速新增底部弹层：标题（必填）+ 截止快捷 chips + 项目 + 优先级 + 标签
 * 提交使用客户端 UUID（幂等），乐观插入，失败回滚。
 */
import * as api from "../api.js";
import * as store from "../store.js";
import { el, openModal, toast } from "../ui.js";
import { toDateTimeLocal, fromDateTimeLocal } from "../utils/date.js";

function uuid() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function todayAt(hour, dayOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return toDateTimeLocal(d);
}

export function openQuickAdd(options = {}) {
  let due = options.due !== undefined ? options.due : todayAt(18);
  let priority = 2;
  let projectId = options.projectId || "";
  let tagIds = new Set();

  openModal({
    title: "新增任务",
    render: (body, close) => {
      /* ---------- 标题 ---------- */
      const titleInput = el("input", {
        class: "input",
        type: "text",
        maxlength: "200",
        placeholder: "要做什么？",
        autocomplete: "off",
      });
      body.appendChild(el("div", { class: "field" }, [titleInput]));

      /* ---------- 截止时间 ---------- */
      const dueInput = el("input", { class: "input", type: "datetime-local" });
      dueInput.value = due || "";
      dueInput.addEventListener("change", () => {
        due = fromDateTimeLocal(dueInput.value);
      });

      const chipDefs = [
        { label: "今天 18:00", value: todayAt(18) },
        { label: "明天 18:00", value: todayAt(18, 1) },
        { label: "无截止", value: "" },
      ];
      const dueWrap = el("div", { class: "chips" });
      const dueChips = chipDefs.map((def) => {
        const chip = el("button", {
          class: `chip${due === def.value ? " active" : ""}`,
          type: "button",
          text: def.label,
        });
        chip.addEventListener("click", () => {
          due = def.value;
          dueInput.value = def.value;
          dueChips.forEach((c) => c.classList.toggle("active", c === chip));
        });
        dueWrap.appendChild(chip);
        return chip;
      });
      body.appendChild(
        el("div", { class: "sheet-section" }, [
          el("h3", { text: "截止时间" }),
          dueChips.length ? dueWrap : null,
          el("div", { style: "height:8px" }),
          dueInput,
        ]),
      );

      /* ---------- 项目 ---------- */
      const projectSelect = el("select", { class: "select" });
      projectSelect.appendChild(el("option", { value: "", text: "收件箱" }));
      (store.state.projects || []).forEach((p) => {
        const opt = el("option", { value: p.id, text: p.name });
        if (p.id === projectId) opt.selected = true;
        projectSelect.appendChild(opt);
      });
      projectSelect.addEventListener("change", () => {
        projectId = projectSelect.value;
      });
      body.appendChild(
        el("div", { class: "field" }, [
          el("label", { text: "项目" }),
          projectSelect,
        ]),
      );

      /* ---------- 优先级 ---------- */
      const priorityLabels = ["P0", "P1", "P2", "P3"];
      const priorityWrap = el("div", { class: "chips" });
      const prioChips = priorityLabels.map((label, value) => {
        const chip = el("button", {
          class: `chip${priority === value ? " active" : ""}`,
          type: "button",
          text: label,
        });
        chip.addEventListener("click", () => {
          priority = value;
          prioChips.forEach((c) => c.classList.toggle("active", c === chip));
        });
        priorityWrap.appendChild(chip);
        return chip;
      });
      body.appendChild(
        el("div", { class: "sheet-section" }, [
          el("h3", { text: "优先级" }),
          priorityWrap,
        ]),
      );

      /* ---------- 标签 ---------- */
      if ((store.state.tags || []).length) {
        const tagWrap = el("div", { class: "chips" });
        store.state.tags.forEach((tag) => {
          const chip = el("button", {
            class: "chip",
            type: "button",
            text: `#${tag.name}`,
          });
          chip.addEventListener("click", () => {
            if (tagIds.has(tag.id)) tagIds.delete(tag.id);
            else tagIds.add(tag.id);
            chip.classList.toggle("active", tagIds.has(tag.id));
          });
          tagWrap.appendChild(chip);
        });
        body.appendChild(
          el("div", { class: "sheet-section" }, [
            el("h3", { text: "标签" }),
            tagWrap,
          ]),
        );
      }

      /* ---------- 提交 ---------- */
      const errorEl = el("p", { class: "inline-error" });
      const submit = el("button", { class: "btn", type: "button", text: "添加任务" });
      submit.addEventListener("click", async () => {
        const title = titleInput.value.trim();
        errorEl.textContent = "";
        if (!title) {
          errorEl.textContent = "请输入任务标题";
          titleInput.focus();
          return;
        }
        submit.disabled = true;
        const id = uuid();
        const payload = {
          id,
          title,
          project_id: projectId || null,
          due_date: due || null,
          priority,
          tag_ids: [...tagIds],
        };
        const now = new Date().toISOString();
        store.applyTask({
          id,
          title,
          project_id: projectId || null,
          description: null,
          priority,
          status: "short_term",
          due_date: due || null,
          started_at: null,
          completed_at: null,
          estimated_minutes: null,
          actual_minutes: null,
          is_favorite: false,
          inbox: !projectId,
          created_at: now,
          updated_at: now,
          tag_ids: [...tagIds],
          deleted_at: null,
          sort_order: 0,
          progress: 0,
        });
        try {
          const created = await api.createTask(payload);
          store.applyTask(created);
          close();
          toast("已添加任务");
        } catch (err) {
          store.dropTask(id);
          submit.disabled = false;
          if (err.code === "offline") {
            errorEl.textContent = "离线状态暂不能新增任务";
          } else {
            errorEl.textContent = err.message || "新增失败";
          }
        }
      });
      body.appendChild(errorEl);
      body.appendChild(el("div", { class: "btn-row" }, [submit]));
      setTimeout(() => titleInput.focus(), 120);
    },
  });
}
