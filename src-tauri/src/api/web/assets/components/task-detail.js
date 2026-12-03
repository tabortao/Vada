/**
 * 任务详情底部弹层：标题 / 状态 / 项目 / 截止 / 优先级 / 标签 / 描述 + 完成 / 删除
 *
 * 保存策略：
 * - 选择类（状态 / 项目 / 日期 / 优先级 / 标签）：选择即保存（乐观更新 + 409 回滚）
 * - 文本类（标题 / 描述）：失焦或显式保存按钮
 * - 删除为软删除，Toast 提供「撤销」
 */
import * as api from "../api.js";
import * as store from "../store.js";
import { el, openSheet, toast, confirmDialog } from "../ui.js";
import { fromDateTimeLocal, toDateTimeLocal, formatDue } from "../utils/date.js";
import { isCompleted } from "../utils/task.js";

function nextDue(hour, dayOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return toDateTimeLocal(d);
}

function endOfWeekDue() {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? 0 : 7 - day; // 本周日（周日当天则今天）
  d.setDate(d.getDate() + diff);
  d.setHours(18, 0, 0, 0);
  return toDateTimeLocal(d);
}

export function openTaskDetail(taskOrId) {
  let task = typeof taskOrId === "string" ? store.taskById(taskOrId) : { ...taskOrId };
  if (!task) {
    toast("任务不存在或已删除");
    return null;
  }

  let closeSheet = () => {};
  let statusChips = [];
  let primaryBtn = null;

  const handleError = (err) => {
    if (err.code === "offline") {
      toast("离线状态暂不能修改");
      return;
    }
    if (err.code === "conflict") {
      toast("任务已被其他端更新，已刷新");
      closeSheet();
      store.loadAll().catch(() => {});
      return;
    }
    toast(err.message || "保存失败");
  };

  /** 乐观更新：先改本地，失败回滚；成功后用服务端版本覆盖 */
  async function save(optimistic, request) {
    const prev = { ...task };
    Object.assign(task, optimistic);
    store.notify("task");
    try {
      const updated = await request(prev);
      if (updated && updated.id) {
        task = updated;
        store.applyTask(updated);
      }
      return updated;
    } catch (err) {
      Object.assign(task, prev);
      store.applyTask(task);
      handleError(err);
      return null;
    }
  }

  const patch = (patchBody, optimistic) =>
    save(optimistic || {}, (prev) =>
      api.updateTask(task.id, { ...patchBody, expected_updated_at: prev.updated_at }),
    );

  const changeStatus = async (value) => {
    const updated = await save({ status: value }, (prev) =>
      api.setTaskStatus(task.id, value, prev.updated_at),
    );
    if (updated) {
      statusChips.forEach((chip) => {
        chip.classList.toggle("active", chip.dataset.value === updated.status);
      });
      syncPrimaryLabel();
    }
  };

  const syncPrimaryLabel = () => {
    if (!primaryBtn) return;
    primaryBtn.textContent = isCompleted(task, store.state.statuses) ? "重新打开" : "完成";
  };

  openSheet({
    title: "任务详情",
    onClose: () => {
      closeSheet = () => {};
    },
    render: (body, close) => {
      closeSheet = close;

      /* ---------- 标题 ---------- */
      const titleInput = el("textarea", {
        class: "textarea",
        rows: "2",
        maxlength: "200",
        placeholder: "任务标题",
      });
      titleInput.value = task.title || "";
      titleInput.addEventListener("blur", () => {
        const value = titleInput.value.trim();
        if (!value || value === task.title) {
          titleInput.value = task.title || "";
          return;
        }
        patch({ title: value }, { title: value });
      });
      body.appendChild(
        el("div", { class: "field" }, [el("label", { text: "标题" }), titleInput]),
      );

      /* ---------- 状态 ---------- */
      const statusWrap = el("div", { class: "chips" });
      statusChips = (store.state.statuses || []).map((s) => {
        const chip = el("button", {
          class: `chip${s.value === task.status ? " active" : ""}`,
          type: "button",
          text: s.label,
          dataset: { value: s.value },
        });
        chip.addEventListener("click", () => changeStatus(s.value));
        statusWrap.appendChild(chip);
        return chip;
      });
      body.appendChild(
        el("div", { class: "sheet-section" }, [
          el("h3", { text: "状态" }),
          statusWrap,
        ]),
      );

      /* ---------- 项目 ---------- */
      const projectSelect = el("select", { class: "select" });
      projectSelect.appendChild(el("option", { value: "", text: "收件箱（无项目）" }));
      (store.state.projects || []).forEach((p) => {
        const opt = el("option", { value: p.id, text: p.name });
        if (p.id === task.project_id) opt.selected = true;
        projectSelect.appendChild(opt);
      });
      projectSelect.addEventListener("change", () => {
        const value = projectSelect.value;
        if (!value) {
          patch(
            { clear_project_id: true },
            { project_id: null, inbox: true },
          );
        } else {
          patch({ project_id: value }, { project_id: value, inbox: false });
        }
      });
      body.appendChild(
        el("div", { class: "field" }, [el("label", { text: "项目" }), projectSelect]),
      );

      /* ---------- 截止时间 ---------- */
      const dueInput = el("input", { class: "input", type: "datetime-local" });
      dueInput.value = toDateTimeLocal(task.due_date);
      dueInput.addEventListener("change", () => {
        const value = fromDateTimeLocal(dueInput.value);
        if (!value) return;
        patch({ due_date: value }, { due_date: value });
      });
      const dueChips = el("div", { class: "chips" }, [
        el("button", {
          class: "chip",
          type: "button",
          text: "今天 18:00",
          onclick: () => {
            const v = nextDue(18);
            dueInput.value = v;
            patch({ due_date: v }, { due_date: v });
          },
        }),
        el("button", {
          class: "chip",
          type: "button",
          text: "明天 18:00",
          onclick: () => {
            const v = nextDue(18, 1);
            dueInput.value = v;
            patch({ due_date: v }, { due_date: v });
          },
        }),
        el("button", {
          class: "chip",
          type: "button",
          text: "本周日",
          onclick: () => {
            const v = endOfWeekDue();
            dueInput.value = v;
            patch({ due_date: v }, { due_date: v });
          },
        }),
        el("button", {
          class: "chip danger",
          type: "button",
          text: "清除",
          onclick: () => {
            dueInput.value = "";
            patch({ clear_due_date: true }, { due_date: null });
          },
        }),
      ]);
      body.appendChild(
        el("div", { class: "sheet-section" }, [
          el("h3", { text: "截止时间" }),
          dueInput,
          el("div", { style: "height:8px" }),
          dueChips,
        ]),
      );

      /* ---------- 优先级 ---------- */
      const priorityLabels = ["P0 紧急", "P1 高", "P2 普通", "P3 低"];
      const priorityWrap = el("div", { class: "chips" });
      priorityLabels.forEach((label, value) => {
        const chip = el("button", {
          class: `chip${(task.priority ?? 2) === value ? " active" : ""}`,
          type: "button",
          text: label,
          dataset: { value: String(value) },
        });
        chip.addEventListener("click", () => {
          patch({ priority: value }, { priority: value });
          priorityWrap.querySelectorAll(".chip").forEach((c) => {
            c.classList.toggle("active", c.dataset.value === String(value));
          });
        });
        priorityWrap.appendChild(chip);
      });
      body.appendChild(
        el("div", { class: "sheet-section" }, [
          el("h3", { text: "优先级" }),
          priorityWrap,
        ]),
      );

      /* ---------- 标签 ---------- */
      if ((store.state.tags || []).length) {
        let selected = new Set(task.tag_ids || []);
        const tagWrap = el("div", { class: "chips" });
        store.state.tags.forEach((tag) => {
          const chip = el("button", {
            class: `chip${selected.has(tag.id) ? " active" : ""}`,
            type: "button",
            text: `#${tag.name}`,
            dataset: { id: tag.id },
          });
          chip.addEventListener("click", () => {
            if (selected.has(tag.id)) selected.delete(tag.id);
            else selected.add(tag.id);
            chip.classList.toggle("active", selected.has(tag.id));
            const ids = [...selected];
            patch({ tag_ids: ids }, { tag_ids: ids });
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

      /* ---------- 描述 ---------- */
      const descInput = el("textarea", {
        class: "textarea",
        rows: "4",
        maxlength: "5000",
        placeholder: "补充说明（可选）",
      });
      descInput.value = task.description || "";
      const descBtn = el("button", {
        class: "btn ghost",
        type: "button",
        text: "保存描述",
        onclick: () => {
          const value = descInput.value.trim();
          if (value === (task.description || "")) {
            toast("描述未变化");
            return;
          }
          if (!value) {
            patch({ clear_description: true }, { description: null });
            toast("描述已清空");
          } else {
            patch({ description: value }, { description: value });
            toast("描述已保存");
          }
        },
      });
      body.appendChild(
        el("div", { class: "field" }, [
          el("label", { text: "描述" }),
          descInput,
          el("div", { style: "height:8px" }),
          descBtn,
        ]),
      );

      /* ---------- 元信息 ---------- */
      body.appendChild(
        el("div", { class: "field" }, [
          el("label", { text: "元信息" }),
          el("div", {
            class: "hint",
            text: `创建 ${formatDue(task.created_at) || "-"} · 更新 ${formatDue(task.updated_at) || "-"}`,
          }),
        ]),
      );

      /* ---------- 底部操作 ---------- */
      primaryBtn = el("button", {
        class: "btn",
        type: "button",
        text: isCompleted(task, store.state.statuses) ? "重新打开" : "完成",
        onclick: () => {
          const done = isCompleted(task, store.state.statuses);
          changeStatus(done ? "short_term" : "done");
        },
      });
      const deleteBtn = el("button", {
        class: "btn danger",
        type: "button",
        text: "删除",
        onclick: async () => {
          const ok = await confirmDialog({
            title: "删除任务",
            message: `「${task.title}」将移入垃圾桶，可随时恢复。`,
            confirmText: "删除",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.deleteTask(task.id);
            store.dropTask(task.id);
            close();
            toast("已移入垃圾桶", {
              label: "撤销",
              onClick: async () => {
                try {
                  const restored = await api.restoreTask(task.id);
                  store.applyTask(restored);
                  toast("已恢复");
                } catch (err) {
                  handleError(err);
                }
              },
            });
          } catch (err) {
            handleError(err);
          }
        },
      });
      body.appendChild(el("div", { class: "btn-row" }, [deleteBtn, primaryBtn]));

      syncPrimaryLabel();
    },
  });
  return { close: () => closeSheet() };
}
