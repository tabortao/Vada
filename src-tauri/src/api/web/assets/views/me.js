/**
 * 我的：标签 / 已完成 / 垃圾桶 / 主题 / 安装 / 退出 / 连接状态
 */
import * as api from "../api.js";
import * as store from "../store.js";
import { el, emptyState, toast } from "../ui.js";
import { navigate } from "../router.js";
import { formatDue } from "../utils/date.js";
import { showAuth, clearSavedPassword } from "./auth.js";

function section(title, children) {
  return el("div", { class: "section" }, [
    el("div", { class: "section-head" }, [
      el("span", { class: "section-title", text: title }),
    ]),
    children,
  ]);
}

function listButton(label, sub, onClick) {
  return el(
    "button",
    { class: "list-item", type: "button", onclick: onClick },
    [
      el("div", { class: "li-main" }, [
        el("div", { class: "li-title", text: label }),
        sub ? el("div", { class: "li-sub", text: sub }) : null,
      ]),
      el("span", {
        class: "chev",
        html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
      }),
    ],
  );
}

function renderTrash(root, ctx) {
  const back = el("button", { class: "back-btn", type: "button", text: "‹ 我的" });
  back.addEventListener("click", () => navigate("me"));
  root.appendChild(el("div", { class: "page-head" }, [back, el("h1", { text: "垃圾桶" })]));

  const rowsWrap = el("div", {});
  root.appendChild(rowsWrap);

  const paint = () => {
    rowsWrap.textContent = "";
    if (!store.state.trash.length) {
      rowsWrap.appendChild(
        emptyState({ emoji: "🗑️", title: "垃圾桶是空的", desc: "删除的任务会保留在这里" }),
      );
      return;
    }
    const card = el("div", { class: "card list-card" });
    store.state.trash.forEach((task) => {
      const item = el("div", { class: "list-item" }, [
        el("div", { class: "li-main" }, [
          el("div", { class: "li-title", text: task.title }),
          el("div", {
            class: "li-sub",
            text: `删除于 ${formatDue(task.deleted_at) || "-"}`,
          }),
        ]),
        el("button", {
          class: "chip",
          type: "button",
          text: "恢复",
          onclick: async (event) => {
            const btn = event.currentTarget;
            btn.disabled = true;
            try {
              const restored = await api.restoreTask(task.id);
              store.applyTask(restored);
              store.removeFromTrash(task.id);
              toast("已恢复");
              paint();
            } catch (err) {
              btn.disabled = false;
              toast(err.message || "恢复失败");
            }
          },
        }),
      ]);
      card.appendChild(item);
    });
    rowsWrap.appendChild(card);
  };

  rowsWrap.appendChild(el("p", { class: "hint", text: "加载中…" }));
  store
    .loadTrash()
    .then(paint)
    .catch((err) => {
      rowsWrap.textContent = "";
      rowsWrap.appendChild(
        emptyState({ emoji: "📡", title: "加载失败", desc: err.message || "请检查连接" }),
      );
    });
  void ctx;
}

export function renderMe(root, ctx) {
  if (ctx.route.page === "trash") {
    renderTrash(root, ctx);
    return;
  }

  const tags = store.state.tags || [];

  root.appendChild(
    el("div", { class: "page-head" }, [
      el("h1", { text: "我的" }),
      el("div", { class: "sub", text: "标签 · 归档 · 设置" }),
    ]),
  );

  /* 标签 */
  if (tags.length) {
    const card = el("div", { class: "card list-card" });
    tags
      .filter((t) => !t.parent_id)
      .forEach((tag) => {
        const item = el("button", { class: "list-item", type: "button" }, [
          el("i", { class: "li-dot", style: `background:${tag.color || "#9ca3af"}` }),
          el("div", { class: "li-main" }, [
            el("div", { class: "li-title", text: `${tag.icon || ""} ${tag.name}`.trim() }),
          ]),
          el("span", { class: "li-count", text: String(tag.task_count ?? 0) }),
        ]);
        item.addEventListener("click", () => {
          store.filters.tagIds = [tag.id];
          navigate("tasks");
        });
        card.appendChild(item);
      });
    root.appendChild(section("标签", card));
  }

  /* 归档 */
  const archive = el("div", { class: "card list-card" }, [
    listButton("已完成", "查看全部完成任务", () => navigate("tasks?view=completed")),
    listButton("垃圾桶", "恢复误删的任务", () => navigate("trash")),
  ]);
  root.appendChild(section("归档", archive));

  /* 主题 */
  const themeWrap = el("div", { class: "chips" });
  [
    { key: "system", label: "跟随系统" },
    { key: "light", label: "浅色" },
    { key: "dark", label: "深色" },
  ].forEach((opt) => {
    const chip = el("button", {
      class: `chip${ctx.themePref === opt.key ? " active" : ""}`,
      type: "button",
      text: opt.label,
    });
    chip.addEventListener("click", () => {
      ctx.setTheme(opt.key);
      themeWrap.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
    });
    themeWrap.appendChild(chip);
  });
  const themeCard = el("div", { class: "card", style: "padding:14px" }, [themeWrap]);
  root.appendChild(section("主题", themeCard));

  /* 安装 */
  const installCard = el("div", { class: "card", style: "padding:14px" });
  if (ctx.installPrompt) {
    installCard.appendChild(
      el("button", {
        class: "btn",
        type: "button",
        text: "添加到主屏幕",
        onclick: async () => {
          const prompt = ctx.installPrompt;
          ctx.clearInstallPrompt();
          prompt.prompt();
          try {
            await prompt.userChoice;
          } catch (_) {
            /* ignore */
          }
        },
      }),
    );
  } else {
    installCard.appendChild(
      el("p", {
        class: "hint",
        text: "在浏览器菜单中选择「添加到主屏幕 / 安装应用」即可离线打开。",
      }),
    );
  }
  root.appendChild(section("安装", installCard));

  /* 连接与版本 */
  const status = el("div", { class: "card list-card" }, [
    el("div", { class: "list-item" }, [
      el("div", { class: "li-main" }, [
        el("div", { class: "li-title" }, [
          el("i", { class: `online-dot${store.state.online ? "" : " off"}` }),
          document.createTextNode(store.state.online ? "已连接本机服务" : "离线模式"),
        ]),
        el("div", {
          class: "li-sub",
          text: store.state.lastSync
            ? `上次同步 ${formatDue(new Date(store.state.lastSync).toISOString())}`
            : "尚未同步",
        }),
      ]),
    ]),
    el("div", { class: "list-item" }, [
      el("div", { class: "li-main" }, [
        el("div", { class: "li-title", text: "版本" }),
        el("div", { class: "li-sub", text: `Vada Web ${ctx.version || ""}` }),
      ]),
    ]),
  ]);
  root.appendChild(section("连接与版本", status));

  /* 退出 */
  const logoutCard = el("div", { class: "card", style: "padding:14px" }, [
    el("button", {
      class: "btn danger",
      type: "button",
      text: "退出登录",
      onclick: async () => {
        try {
          await api.authLogout();
        } catch (_) {
          /* 即使失败也清本地 */
        }
        clearSavedPassword();
        store.clearSnapshot();
        showAuth("已退出登录");
        location.hash = "";
        location.reload();
      },
    }),
  ]);
  root.appendChild(section("账号", logoutCard));
}
