import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import "./styles/globals.css";
import { applyThemeClass, useUIStore } from "./stores/ui";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      // v2.10.0（T-2043）：改为 true，让窗口重新获得焦点时自动重新拉取数据
      // 解决 CLI 修改数据库后主程序页面"等好半天才能看到结果"的问题
      refetchOnWindowFocus: true,
      // v2.10.0（T-2043）：缩短到 5 秒，确保多窗口/多显示器场景下也能及时刷新
      // 配合各 hook 自身的 refetchInterval 主动轮询，做到近实时同步 CLI 改动
      staleTime: 5 * 1000,
      // T-3028 / v2.11.12：缩短 GC 时间，减少长会话内存占用
      // - TanStack Query 默认 5min 无活跃使用才 GC，长会话累计缓存
      // - 改为 2min：用户在路由间切换/开关搜索弹窗后，旧 query 及时释放
      // - 配合 v2.11.12 的 GlobalSearch 按需加载（enabled: open），非活跃 query
      //   在 2min 后从内存清空
      gcTime: 2 * 60 * 1000,
    },
  },
});

/** v2.42.0：React mount 后允许主动获取焦点的窗口标签（其余窗口静默显示） */
const FOCUS_ON_MOUNT_LABELS: Record<string, true> = { main: true, "quick-add": true };

function Root() {
  // 初始化主题
  useEffect(() => {
    applyThemeClass(useUIStore.getState().theme);
  }, []);

  // T-3023 / v2.11.12：React mount 后显式 show 窗口
  // - tauri.conf.json 中 main 窗口 visible:false，避免 Tauri 启动早期
  //   Rust 端 setup() 还在跑同步 block_on 时窗口就显示 → 用户看到一段黑屏
  // - 现在：窗口保持不可见 → WebView 准备 → React mount → 首屏 UI 渲染 → show()
  //   用户看到的是「直接出现内容」，没有中间黑屏阶段
  // - 用 requestAnimationFrame 推到下一帧，确保首屏 paint 后再 show，
  //   避免 show 与 React 首次渲染抢同一帧导致闪烁
  useEffect(() => {
    let cancelled = false;
    const showWindow = async () => {
      try {
        // 等两帧：让 React 完成 commit + 浏览器首次 paint 完毕
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        if (cancelled) return;
        await getCurrentWindow().show();
        // v2.42.0：仅主窗口与快捷录入窗口允许抢焦点；
        // 所有通知类弹窗（任务提醒 / 稍后提醒 / 作息提醒 / 喝水提醒）与悬浮球
        // 显示时不激活窗口，避免打断用户正在进行的输入。
        if (FOCUS_ON_MOUNT_LABELS[getCurrentWindow().label]) {
          await getCurrentWindow().setFocus();
        }
      } catch {
        // 非 Tauri 环境（vitest / 浏览器开发）静默忽略
      }
    };
    void showWindow();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
