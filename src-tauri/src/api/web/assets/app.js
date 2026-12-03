/**
 * Web 端启动入口：主题 / 登录态 / 数据同步（SSE + 轮询）/ 路由渲染 / PWA 注册
 */
import * as api from "./api.js";
import * as store from "./store.js";
import * as router from "./router.js";
import { toast } from "./ui.js";
import { showAuth, hideAuth, bindAuth, bootstrapAuth } from "./views/auth.js";
import { renderToday } from "./views/today.js";
import { renderTasks } from "./views/tasks.js";
import { renderProjects } from "./views/projects.js";
import { renderMe } from "./views/me.js";
import { renderSearch } from "./views/search.js";
import { openTaskDetail } from "./components/task-detail.js";
import { openQuickAdd } from "./components/quick-add.js";

const THEME_KEY = "vada.web.theme";
const $ = (id) => document.getElementById(id);

let themePref = "system";
let installPrompt = null;
let eventSource = null;
let pollTimer = null;
let refreshTimer = null;
let renderQueued = false;
let version = "";
let lastDetailId = "";

/* ---------------- 主题 ---------------- */
const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function resolvedTheme(pref) {
  if (pref === "dark" || pref === "light") return pref;
  return media && media.matches ? "dark" : "light";
}

function applyTheme(pref) {
  themePref = pref || "system";
  try {
    localStorage.setItem(THEME_KEY, themePref);
  } catch (_) {
    /* ignore */
  }
  const resolved = resolvedTheme(themePref);
  document.documentElement.dataset.theme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", resolved === "dark" ? "#14151a" : "#5b5bd6");
}

function initTheme() {
  let saved = "system";
  try {
    saved = localStorage.getItem(THEME_KEY) || "system";
  } catch (_) {
    saved = "system";
  }
  applyTheme(saved);
  if (media && media.addEventListener) {
    media.addEventListener("change", () => {
      if (themePref === "system") applyTheme("system");
    });
  }
}

/* ---------------- 任务操作 ---------------- */
async function toggleTask(task, done) {
  const prev = {
    status: task.status,
    completed_at: task.completed_at,
    updated_at: task.updated_at,
  };
  const nextStatus = done ? "done" : "short_term";
  store.patchLocalTask(task.id, { status: nextStatus });
  try {
    const updated = await api.setTaskStatus(task.id, nextStatus, prev.updated_at);
    store.applyTask(updated);
  } catch (err) {
    store.patchLocalTask(task.id, prev);
    if (err.code === "conflict") {
      toast("任务已被其他端更新，已刷新");
      store.loadAll().catch(() => {});
    } else if (err.code === "offline") {
      toast("离线状态暂不能修改");
    } else {
      toast(err.message || "修改失败");
    }
  }
}

function openTask(task) {
  openTaskDetail(task);
}

function openQuickAddHere() {
  const route = router.current();
  openQuickAdd({
    projectId: route.page === "projects" ? route.id : "",
  });
}

/* ---------------- 渲染 ---------------- */
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    const y = window.scrollY;
    renderRoute();
    window.scrollTo(0, y);
  });
}

function renderRoute() {
  const route = router.parse();
  const view = $("view");
  view.textContent = "";

  document.querySelectorAll("#tabbar .tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.tab === route.tab);
  });

  const ctx = {
    route,
    rerender: renderRoute,
    toggleTask,
    openTask,
    openQuickAdd: openQuickAddHere,
    setTheme: applyTheme,
    get themePref() {
      return themePref;
    },
    installPrompt,
    clearInstallPrompt() {
      installPrompt = null;
    },
    version,
  };

  if (!store.state.loaded) {
    const wrap = document.createElement("div");
    for (let i = 0; i < 5; i += 1) {
      const sk = document.createElement("div");
      sk.className = "skeleton";
      wrap.appendChild(sk);
    }
    view.appendChild(wrap);
    $("fab").hidden = true;
    return;
  }

  switch (route.page) {
    case "tasks":
      renderTasks(view, ctx);
      break;
    case "projects":
      renderProjects(view, ctx);
      break;
    case "me":
    case "trash":
      renderMe(view, ctx);
      break;
    case "search":
      renderSearch(view, ctx);
      break;
    case "today":
    default:
      renderToday(view, ctx);
      break;
  }

  $("fab").hidden = route.page === "me" || route.page === "trash" || route.page === "search";

  /* 深链详情：?#task=<id> */
  const detailId = route.params.get("task");
  if (detailId && detailId !== lastDetailId) {
    lastDetailId = detailId;
    const task = store.taskById(detailId);
    if (task) openTaskDetail(task);
  } else if (!detailId) {
    lastDetailId = "";
  }
}

/* ---------------- 同步 ---------------- */
function scheduleRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    if (store.state.online) store.loadAll().catch(() => {});
  }, 300);
}

function stopEvents() {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    if (store.state.online) store.loadAll().catch(() => {});
  }, 15000);
}

function connectEvents() {
  stopEvents();
  eventSource = api.subscribeEvents(scheduleRefresh);
  if (eventSource) {
    eventSource.onError(() => {
      stopEvents();
      startPolling();
    });
  } else {
    startPolling();
  }
}

function updateBanner() {
  $("offline-banner").hidden = store.state.online;
}

function bindNetwork() {
  window.addEventListener("online", () => {
    store.setOnline(true);
    toast("已恢复连接");
    store.loadAll().catch(() => {});
    connectEvents();
  });
  window.addEventListener("offline", () => {
    store.setOnline(false);
    toast("已进入离线模式");
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && store.state.online) store.loadAll().catch(() => {});
  });
}

/* ---------------- 启动 ---------------- */
async function startApp() {
  hideAuth();
  updateBanner();
  store.loadSnapshot();
  renderRoute();

  try {
    await store.loadAll();
  } catch (err) {
    if (err.code !== "unauthorized") toast("同步失败，显示上次数据");
  }
  renderRoute();
  connectEvents();
  bindNetwork();

  api
    .health()
    .then((data) => {
      version = (data && data.version) || "";
      if (router.current().page === "me") renderRoute();
    })
    .catch(() => {});
}

function bindChrome() {
  document.querySelectorAll("#tabbar .tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      router.navigate(tab.dataset.tab, { replace: true });
    });
  });
  $("fab").addEventListener("click", openQuickAddHere);

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
  });

  window.addEventListener("vada:unauthorized", () => {
    // 登录页内的「口令错误 401」不触发全局登出提示（自动登录失败也走这里）
    if (!$("auth-view").hidden) return;
    stopEvents();
    showAuth("登录已失效，请重新登录");
  });

  store.subscribe((reason) => {
    if (reason === "online") {
      updateBanner();
      scheduleRender();
      return;
    }
    if (reason === "trash") return;
    scheduleRender();
  });

  router.onChange(() => {
    if (!$("shell").hidden) renderRoute();
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {
    /* 非安全上下文 / 注册失败：静默跳过，不影响在线使用 */
  });
}

initTheme();
bindChrome();
bindAuth(startApp);
registerServiceWorker();

bootstrapAuth().then((authenticated) => {
  if (authenticated) startApp();
});
