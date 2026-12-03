/**
 * 筛选 / 排序 / 分组底部弹层（任务页使用）
 */
import * as store from "../store.js";
import { el, openSheet } from "../ui.js";

export function openFilterSheet(onApply) {
  const draft = {
    statuses: [...store.filters.statuses],
    priorities: [...store.filters.priorities],
    tagIds: [...store.filters.tagIds],
    projectId: store.filters.projectId,
    overdueOnly: store.filters.overdueOnly,
    sort: store.filters.sort,
    group: store.filters.group,
  };

  openSheet({
    title: "筛选与排序",
    render: (body, close) => {
      const chipGroup = (title, options, isActive, onToggle) => {
        const wrap = el("div", { class: "chips" });
        options.forEach((opt) => {
          const chip = el("button", {
            class: `chip${isActive(opt.value) ? " active" : ""}`,
            type: "button",
            text: opt.label,
          });
          chip.addEventListener("click", () => {
            onToggle(opt.value);
            chip.classList.toggle("active", isActive(opt.value));
          });
          wrap.appendChild(chip);
        });
        body.appendChild(
          el("div", { class: "sheet-section" }, [el("h3", { text: title }), wrap]),
        );
      };

      /* 排序 */
      chipGroup(
        "排序",
        [
          { label: "截止时间", value: "due" },
          { label: "优先级", value: "priority" },
          { label: "创建时间", value: "created" },
        ],
        (v) => draft.sort === v,
        (v) => {
          draft.sort = v;
        },
      );

      /* 分组 */
      chipGroup(
        "分组",
        [
          { label: "时间桶", value: "bucket" },
          { label: "不分组", value: "none" },
          { label: "按项目", value: "project" },
          { label: "按优先级", value: "priority" },
          { label: "按状态", value: "status" },
        ],
        (v) => draft.group === v,
        (v) => {
          draft.group = v;
        },
      );

      /* 状态 */
      chipGroup(
        "状态",
        (store.state.statuses || []).map((s) => ({ label: s.label, value: s.value })),
        (v) => draft.statuses.includes(v),
        (v) => {
          const i = draft.statuses.indexOf(v);
          if (i >= 0) draft.statuses.splice(i, 1);
          else draft.statuses.push(v);
        },
      );

      /* 优先级 */
      chipGroup(
        "优先级",
        ["P0", "P1", "P2", "P3"].map((label, i) => ({ label, value: i })),
        (v) => draft.priorities.includes(v),
        (v) => {
          const i = draft.priorities.indexOf(v);
          if (i >= 0) draft.priorities.splice(i, 1);
          else draft.priorities.push(v);
        },
      );

      /* 标签 */
      if ((store.state.tags || []).length) {
        chipGroup(
          "标签",
          store.state.tags.map((t) => ({ label: `#${t.name}`, value: t.id })),
          (v) => draft.tagIds.includes(v),
          (v) => {
            const i = draft.tagIds.indexOf(v);
            if (i >= 0) draft.tagIds.splice(i, 1);
            else draft.tagIds.push(v);
          },
        );
      }

      /* 项目 */
      const projectSelect = el("select", { class: "select" });
      projectSelect.appendChild(el("option", { value: "", text: "全部项目" }));
      (store.state.projects || []).forEach((p) => {
        const opt = el("option", { value: p.id, text: p.name });
        if (p.id === draft.projectId) opt.selected = true;
        projectSelect.appendChild(opt);
      });
      projectSelect.addEventListener("change", () => {
        draft.projectId = projectSelect.value;
      });
      body.appendChild(
        el("div", { class: "field" }, [el("label", { text: "项目" }), projectSelect]),
      );

      /* 仅看逾期 */
      const overdueChip = el("button", {
        class: `chip${draft.overdueOnly ? " active" : ""}`,
        type: "button",
        text: "仅看逾期",
      });
      overdueChip.addEventListener("click", () => {
        draft.overdueOnly = !draft.overdueOnly;
        overdueChip.classList.toggle("active", draft.overdueOnly);
      });
      body.appendChild(
        el("div", { class: "sheet-section" }, [
          el("h3", { text: "其他" }),
          el("div", { class: "chips" }, [overdueChip]),
        ]),
      );

      /* 底部按钮 */
      body.appendChild(
        el("div", { class: "btn-row" }, [
          el("button", {
            class: "btn ghost",
            type: "button",
            text: "重置",
            onclick: () => {
              store.resetFilters();
              onApply && onApply();
              close();
            },
          }),
          el("button", {
            class: "btn",
            type: "button",
            text: "应用",
            onclick: () => {
              store.filters.statuses = [...draft.statuses];
              store.filters.priorities = [...draft.priorities];
              store.filters.tagIds = [...draft.tagIds];
              store.filters.projectId = draft.projectId;
              store.filters.overdueOnly = draft.overdueOnly;
              store.filters.sort = draft.sort;
              store.filters.group = draft.group;
              onApply && onApply();
              close();
            },
          }),
        ]),
      );
    },
  });
}
