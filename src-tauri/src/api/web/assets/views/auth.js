/**
 * 登录 / 首次设置口令视图
 */
import * as api from "../api.js";

export const authState = { initialized: false };

const $ = (id) => document.getElementById(id);

export function configureForm(message) {
  const initialized = authState.initialized;
  $("password-label").textContent = initialized
    ? "管理口令"
    : "设置管理口令（至少 8 位）";
  $("password").setAttribute(
    "autocomplete",
    initialized ? "current-password" : "new-password",
  );
  $("auth-submit").textContent = initialized ? "登录" : "设置并进入";
  $("auth-hint").textContent =
    message || (initialized ? "输入管理口令以登录" : "首次使用，请先设置管理口令");
}

export function showAuth(message) {
  $("auth-view").hidden = false;
  $("shell").hidden = true;
  $("tabbar").hidden = true;
  $("fab").hidden = true;
  $("offline-banner").hidden = true;
  $("auth-error").textContent = "";
  configureForm(message);
}

export function hideAuth() {
  $("auth-view").hidden = true;
  $("shell").hidden = false;
  $("tabbar").hidden = false;
  $("fab").hidden = false;
}

/** 绑定表单；onSuccess 在登录 / 首次设置成功后调用 */
export function bindAuth(onSuccess) {
  $("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("password").value;
    const errorEl = $("auth-error");
    const submit = $("auth-submit");
    errorEl.textContent = "";
    submit.disabled = true;
    try {
      if (authState.initialized) await api.authLogin(password);
      else await api.authSetup(password);
      $("password").value = "";
      authState.initialized = true;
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
 * 启动检查：已登录返回 true，否则展示登录页并返回 false
 */
export async function bootstrapAuth() {
  try {
    const state = await api.authState();
    authState.initialized = !!(state && state.initialized);
    if (state && state.authenticated) return true;
    showAuth("");
    return false;
  } catch (err) {
    showAuth(`无法连接本机服务：${err.message || err}`);
    return false;
  }
}
