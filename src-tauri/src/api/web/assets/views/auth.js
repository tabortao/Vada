/**
 * 登录 / 首次设置口令视图
 *
 * 「记住管理口令」：口令保存在本机 localStorage（同源、仅此设备），
 * 下次打开自动登录；退出登录会清除。公用设备请取消勾选。
 */
import * as api from "../api.js";

export const authState = { initialized: false };

const SAVED_KEY = "vada.web.savedPassword";
const $ = (id) => document.getElementById(id);

/* ---------- 记住口令 ---------- */
export function getSavedPassword() {
  try {
    return localStorage.getItem(SAVED_KEY) || "";
  } catch (_) {
    return "";
  }
}

export function savePassword(password) {
  try {
    localStorage.setItem(SAVED_KEY, password);
  } catch (_) {
    /* 隐私模式 / 存储已满：忽略 */
  }
}

export function clearSavedPassword() {
  try {
    localStorage.removeItem(SAVED_KEY);
  } catch (_) {
    /* ignore */
  }
}

/* ---------- 视图 ---------- */
export function configureForm(message) {
  const initialized = authState.initialized;
  $("auth-title").textContent = initialized ? "欢迎回来" : "首次使用";
  $("password-label").textContent = initialized
    ? "管理口令"
    : "设置管理口令（至少 8 位）";
  $("password").setAttribute(
    "autocomplete",
    initialized ? "current-password" : "new-password",
  );
  $("password").placeholder = initialized ? "请输入管理口令" : "至少 8 位，请妥善保管";
  $("auth-submit").textContent = initialized ? "登录" : "设置并进入";
  $("auth-hint").textContent =
    message || (initialized ? "输入管理口令以登录" : "首次使用，请先设置管理口令");

  const saved = getSavedPassword();
  const input = $("password");
  if (saved && !input.value) input.value = saved;
  $("remember").checked = saved ? true : $("remember").checked;
}

export function showAuth(message) {
  $("auth-view").hidden = false;
  $("shell").hidden = true;
  $("tabbar").hidden = true;
  $("fab").hidden = true;
  $("offline-banner").hidden = true;
  $("auth-error").textContent = "";
  const input = $("password");
  input.type = "password";
  $("toggle-password").textContent = "显示";
  $("toggle-password").setAttribute("aria-label", "显示口令");
  configureForm(message);
}

export function hideAuth() {
  $("auth-view").hidden = true;
  $("shell").hidden = false;
  $("tabbar").hidden = false;
  $("fab").hidden = false;
}

/* ---------- 事件绑定 ---------- */
function bindPasswordToggle() {
  $("toggle-password").addEventListener("click", () => {
    const input = $("password");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("toggle-password").textContent = show ? "隐藏" : "显示";
    $("toggle-password").setAttribute("aria-label", show ? "隐藏口令" : "显示口令");
    input.focus();
  });
}

/** 绑定表单；onSuccess 在登录 / 首次设置成功后调用 */
export function bindAuth(onSuccess) {
  bindPasswordToggle();
  $("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("password").value;
    const errorEl = $("auth-error");
    const submit = $("auth-submit");
    const remember = $("remember").checked;

    errorEl.textContent = "";
    if (!password) {
      errorEl.textContent = "请输入管理口令";
      return;
    }
    submit.disabled = true;
    try {
      if (authState.initialized) await api.authLogin(password);
      else await api.authSetup(password);

      if (remember) savePassword(password);
      else clearSavedPassword();

      authState.initialized = true;
      $("password").value = "";
      await onSuccess();
    } catch (err) {
      errorEl.textContent = err.message || "操作失败";
      if (err.code === "conflict" && !authState.initialized) {
        authState.initialized = true;
        configureForm("口令已由其他窗口设置，请直接登录");
      }
    } finally {
      submit.disabled = false;
    }
  });
}

/**
 * 启动检查：
 * 1. 已有会话 → 直接进入
 * 2. 未登录但有已保存口令 → 静默自动登录（失败则清除并提示）
 * 3. 离线且有已保存口令 / 本地快照 → 允许进入离线模式（只读快照）
 */
export async function bootstrapAuth() {
  const saved = getSavedPassword();
  try {
    const state = await api.authState();
    authState.initialized = !!(state && state.initialized);
    if (state && state.authenticated) return true;

    if (saved && authState.initialized) {
      try {
        await api.authLogin(saved);
        return true;
      } catch (err) {
        if (err.code === "offline") return true; // 离线：进入快照只读模式
        clearSavedPassword();
        showAuth("已保存的口令失效，请重新输入");
        return false;
      }
    }
    showAuth("");
    return false;
  } catch (err) {
    if (err.code === "offline" && saved) return true; // 离线：进入快照只读模式
    showAuth(`无法连接本机服务：${err.message || err}`);
    return false;
  }
}
