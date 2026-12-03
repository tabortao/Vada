/**
 * DOM 助手：元素构造 / Toast / 底部弹层 / 确认框 / 防抖
 */
import { icon } from "./icons.js";

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "html") node.innerHTML = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) node.setAttribute(key, "");
    else node.setAttribute(key, String(value));
  });
  const list = Array.isArray(children) ? children : [children];
  list.forEach((child) => {
    if (child === undefined || child === null || child === false) return;
    node.appendChild(
      typeof child === "string" ? document.createTextNode(child) : child,
    );
  });
  return node;
}

export function iconEl(name, cls = "") {
  const span = el("span", { class: cls });
  span.innerHTML = icon(name);
  return span;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function debounce(fn, wait = 400) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, wait);
  };
}

/** Toast：message 为文本；action = { label, onClick } */
export function toast(message, action) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const node = el("div", { class: "toast", role: "status" }, [
    el("span", { text: message }),
  ]);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    node.remove();
  };
  if (action && action.label) {
    node.appendChild(
      el("button", {
        type: "button",
        text: action.label,
        onclick: () => {
          close();
          action.onClick && action.onClick();
        },
      }),
    );
  }
  root.appendChild(node);
  setTimeout(close, action ? 4000 : 2500);
}

/**
 * 通用浮层：render(body, close) 中填充内容
 * - sheet：底部弹层（任务详情 / 筛选 / 确认）
 * - modal：屏幕居中弹窗（新建任务）
 */
function openOverlay({ variant = "sheet", title, render, onClose }) {
  const root = document.getElementById("sheet-root");
  const isModal = variant === "modal";
  const backdrop = el("div", {
    class: isModal ? "modal-backdrop" : "sheet-backdrop",
  });
  const body = el("div", { class: isModal ? "modal-body" : "sheet-body" });
  const closeBtn = el("button", {
    class: "icon-btn",
    type: "button",
    "aria-label": "关闭",
  });
  closeBtn.appendChild(iconEl("close"));

  const panel = el(
    "div",
    {
      class: isModal ? "modal" : "sheet",
      role: "dialog",
      "aria-modal": "true",
    },
    [
      isModal ? null : el("div", { class: "sheet-grip" }),
      el("div", { class: isModal ? "modal-head" : "sheet-head" }, [
        el("h2", { text: title || "" }),
        closeBtn,
      ]),
      body,
    ],
  );
  backdrop.appendChild(panel);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    backdrop.remove();
    document.body.style.overflow = "";
    onClose && onClose();
  };
  const onKey = (event) => {
    if (event.key === "Escape") close();
  };

  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener("keydown", onKey);
  document.body.style.overflow = "hidden";
  root.appendChild(backdrop);
  render(body, close);
  return { close, body, panel };
}

/** 底部弹层（任务详情 / 筛选 / 确认框） */
export function openSheet(options) {
  return openOverlay({ ...options, variant: "sheet" });
}

/** 屏幕居中弹窗（新建任务） */
export function openModal(options) {
  return openOverlay({ ...options, variant: "modal" });
}

/** 确认框：返回 Promise<boolean> */
export function confirmDialog({
  title = "确认操作",
  message = "",
  confirmText = "确定",
  danger = false,
}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const sheet = openSheet({
      title,
      onClose: () => done(false),
      render: (body, close) => {
        body.appendChild(el("p", { class: "hint", text: message }));
        body.appendChild(
          el("div", { class: "btn-row" }, [
            el("button", {
              class: "btn ghost",
              type: "button",
              text: "取消",
              onclick: () => {
                done(false);
                close();
              },
            }),
            el("button", {
              class: `btn${danger ? " danger" : ""}`,
              type: "button",
              text: confirmText,
              onclick: () => {
                done(true);
                close();
              },
            }),
          ]),
        );
      },
    });
    void sheet;
  });
}

export function emptyState({ emoji = "🗒️", title, desc }) {
  return el("div", { class: "empty" }, [
    el("span", { class: "emoji", text: emoji }),
    el("div", { class: "title", text: title || "暂无任务" }),
    desc ? el("div", { class: "desc", text: desc }) : null,
  ]);
}

export function skeletonList(count = 4) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) frag.appendChild(el("div", { class: "skeleton" }));
  return frag;
}
