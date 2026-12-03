/**
 * 应用状态：任务 / 项目 / 标签 / 状态字典 + 本地快照 + 订阅通知
 *
 * 快照只用于「断网时仍能看上次数据」，不做离线写队列。
 * 退出登录时必须 clearSnapshot()，避免下次登录串数据。
 */
import * as api from "./api.js";

const SNAPSHOT_KEY = "vada.web.snapshot.v1";

export const state = {
  tasks: [],
  trash: [],
  projects: [],
  tags: [],
  statuses: [],
  loaded: false,
  online: typeof navigator === "undefined" ? true : navigator.onLine !== false,
  lastSync: 0,
};

const listeners = new Set();

/** 任务页筛选 / 排序（会话内保持；切换 Tab 不重置） */
export const filters = {
  statuses: [],
  priorities: [],
  tagIds: [],
  projectId: "",
  overdueOnly: false,
  sort: "due",
  group: "bucket",
};

export function resetFilters() {
  filters.statuses = [];
  filters.priorities = [];
  filters.tagIds = [];
  filters.projectId = "";
  filters.overdueOnly = false;
  filters.sort = "due";
  filters.group = "bucket";
}

export function filterActive() {
  return (
    filters.statuses.length > 0 ||
    filters.priorities.length > 0 ||
    filters.tagIds.length > 0 ||
    !!filters.projectId ||
    filters.overdueOnly ||
    filters.sort !== "due" ||
    filters.group !== "bucket"
  );
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(reason = "change") {
  listeners.forEach((fn) => {
    try {
      fn(reason);
    } catch (err) {
      console.error("[vada] store listener failed", err);
    }
  });
}

export function setOnline(value) {
  state.online = !!value;
  notify("online");
}

/** 一次拉全量（单用户本地库规模可控，客户端做归类 / 筛选 / 搜索） */
export async function loadAll() {
  const [tasks, projects, tags, statuses] = await Promise.all([
    api.listTasks(),
    api.listProjects(),
    api.listTags(),
    api.listStatuses(),
  ]);
  state.tasks = tasks || [];
  state.projects = projects || [];
  state.tags = tags || [];
  state.statuses = statuses || [];
  state.loaded = true;
  state.lastSync = Date.now();
  saveSnapshot();
  notify("data");
}

export async function loadTrash() {
  state.trash = (await api.listTasks({ deleted: true })) || [];
  saveSnapshot();
  notify("trash");
}

export function projectById(id) {
  return state.projects.find((p) => p.id === id) || null;
}

export function tagById(id) {
  return state.tags.find((t) => t.id === id) || null;
}

export function taskById(id) {
  return state.tasks.find((t) => t.id === id) || state.trash.find((t) => t.id === id) || null;
}

/** 用服务端返回的最新任务替换本地（不存在则插入） */
export function applyTask(task) {
  if (!task || !task.id) return;
  if (task.deleted_at) {
    state.tasks = state.tasks.filter((t) => t.id !== task.id);
    const i = state.trash.findIndex((t) => t.id === task.id);
    if (i >= 0) state.trash[i] = task;
    else state.trash.unshift(task);
  } else {
    const i = state.tasks.findIndex((t) => t.id === task.id);
    if (i >= 0) state.tasks[i] = task;
    else state.tasks.unshift(task);
    state.trash = state.trash.filter((t) => t.id !== task.id);
  }
  saveSnapshot();
  notify("task");
}

/** 乐观更新：先改本地，失败时调用方回滚 */
export function patchLocalTask(id, patch) {
  const t = state.tasks.find((x) => x.id === id) || state.trash.find((x) => x.id === id);
  if (!t) return null;
  Object.assign(t, patch);
  notify("task");
  return t;
}

export function dropTask(id) {
  state.tasks = state.tasks.filter((t) => t.id !== id);
  saveSnapshot();
  notify("task");
}

export function removeFromTrash(id) {
  state.trash = state.trash.filter((t) => t.id !== id);
  saveSnapshot();
  notify("trash");
}

export function saveSnapshot() {
  try {
    localStorage.setItem(
      SNAPSHOT_KEY,
      JSON.stringify({
        tasks: state.tasks,
        trash: state.trash,
        projects: state.projects,
        tags: state.tags,
        statuses: state.statuses,
        savedAt: state.lastSync || Date.now(),
      }),
    );
  } catch (_) {
    /* 存储已满 / 隐私模式：忽略，不影响在线使用 */
  }
}

/** 启动时先用快照渲染，再请求网络（断网时也能看到上次数据） */
export function loadSnapshot() {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    state.tasks = data.tasks || [];
    state.trash = data.trash || [];
    state.projects = data.projects || [];
    state.tags = data.tags || [];
    state.statuses = data.statuses || [];
    state.lastSync = data.savedAt || 0;
    state.loaded = true;
    return true;
  } catch (_) {
    return false;
  }
}

export function clearSnapshot() {
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
  } catch (_) {
    /* ignore */
  }
  state.tasks = [];
  state.trash = [];
  state.projects = [];
  state.tags = [];
  state.statuses = [];
  state.loaded = false;
  state.lastSync = 0;
}
