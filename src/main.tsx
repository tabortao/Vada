import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
    },
  },
});

function Root() {
  // 初始化主题
  React.useEffect(() => {
    applyThemeClass(useUIStore.getState().theme);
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
