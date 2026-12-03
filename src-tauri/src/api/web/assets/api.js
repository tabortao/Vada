/**
 * Web 端 API 封装：只映射白名单接口，统一 CSRF 头与错误结构
 *
 * 401 处理：dispatch `vada:unauthorized`，由 app.js 切回登录页。
 */
const BASE = "/api/v1";

function buildError(res, data) {
  const err = new Error((data && data.error && data.error.message) || `HTTP ${res.status}`);
  err.code = (data && data.error && data.error.code) || "http_error";
  err.status = res.status;
  return err;
}

export async function http(method, path, body) {
  const headers = { "X-Requested-With": "vada-web" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (_) {
    const err = new Error("网络不可用，请检查连接");
    err.code = "offline";
    throw err;
  }

  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent("vada:unauthorized"));
    const err = new Error("登录已失效，请重新登录");
    err.code = "unauthorized";
    err.status = 401;
    throw err;
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (_) {
    data = null;
  }
  if (!res.ok) throw buildError(res, data);
  return data;
}

function qs(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") search.set(k, v);
  });
  const s = search.toString();
  return s ? `?${s}` : "";
}

/* ---------- 登录 / 会话 ---------- */
export const authState = () => http("GET", `${BASE}/web/auth/state`);
export const authSetup = (password) => http("POST", `${BASE}/web/auth/setup`, { password });
export const authLogin = (password) => http("POST", `${BASE}/web/auth/login`, { password });
export const authLogout = () => http("POST", `${BASE}/web/auth/logout`, {});
export const health = () => http("GET", `${BASE}/health`);

/* ---------- 任务 ---------- */
export const listTasks = (params) => http("GET", `${BASE}/tasks${qs(params)}`);
export const getTask = (id) => http("GET", `${BASE}/tasks/${encodeURIComponent(id)}`);
export const createTask = (body) => http("POST", `${BASE}/tasks`, body);

/** 白名单字段更新（标题 / 描述 / 项目 / 优先级 / 截止 / 标签 / 清空标志） */
export const updateTask = (id, patch) =>
  http("PATCH", `${BASE}/tasks/${encodeURIComponent(id)}`, patch);

export const setTaskStatus = (id, status, expectedUpdatedAt) =>
  http("PATCH", `${BASE}/tasks/${encodeURIComponent(id)}/status`, {
    status,
    expected_updated_at: expectedUpdatedAt || null,
  });

export const deleteTask = (id) =>
  http("DELETE", `${BASE}/tasks/${encodeURIComponent(id)}`);

export const restoreTask = (id) =>
  http("POST", `${BASE}/tasks/${encodeURIComponent(id)}/restore`, {});

/* ---------- 只读字典 ---------- */
export const listProjects = () => http("GET", `${BASE}/projects`);
export const listTags = () => http("GET", `${BASE}/tags`);
export const listStatuses = () => http("GET", `${BASE}/web/statuses`);

/**
 * SSE 订阅：返回 close()；EventSource 不可用时返回 null（由调用方降级轮询）
 */
export function subscribeEvents(onEvent) {
  if (!("EventSource" in window)) return null;
  try {
    const es = new EventSource(`${BASE}/events`);
    es.onmessage = () => onEvent();
    return {
      close() {
        try {
          es.close();
        } catch (_) {
          /* ignore */
        }
      },
      onError(fn) {
        es.onerror = fn;
      },
    };
  } catch (_) {
    return null;
  }
}
