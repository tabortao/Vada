import { lazy, Suspense, useEffect, useRef } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { listen } from "@tauri-apps/api/event";
import { useQueryClient } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
// T-3024 / v2.11.12：路由级 React.lazy 拆分
// - 首屏路由 /（Dashboard）保持静态 import（避免 Suspense 闪烁）
// - 其他路由（Tasks / Projects / ProjectDetail / Calendar / Review / Reports / Settings）
//   改为动态 import，首屏不再加载这些大组件
// - 预期：主入口 index-*.js 从 574 KB → ~280 KB，首屏 JS 减少约 290 KB
// - 子窗口（QuickAddWindow / ReminderPopup / SnoozePopup / FloatingBall）也走 lazy
//   （它们的主程序首屏不需要）
import { Dashboard } from "@/routes/Dashboard";
const Tasks = lazy(() => import("@/routes/Tasks").then((m) => ({ default: m.Tasks })));
const Projects = lazy(() => import("@/routes/Projects").then((m) => ({ default: m.Projects })));
const ProjectDetail = lazy(() =>
  import("@/routes/ProjectDetail").then((m) => ({ default: m.ProjectDetail })),
);
const CalendarPage = lazy(() =>
  import("@/routes/Calendar").then((m) => ({ default: m.CalendarPage })),
);
const Review = lazy(() => import("@/routes/Review").then((m) => ({ default: m.Review })));
const Reports = lazy(() => import("@/routes/Reports").then((m) => ({ default: m.Reports })));
const Settings = lazy(() => import("@/routes/Settings").then((m) => ({ default: m.Settings })));
const FloatingBall = lazy(() =>
  import("@/routes/FloatingBall").then((m) => ({ default: m.FloatingBall })),
);
const ReminderPopup = lazy(() =>
  import("@/routes/ReminderPopup").then((m) => ({ default: m.ReminderPopup })),
);
const SnoozePopup = lazy(() =>
  import("@/routes/SnoozePopup").then((m) => ({ default: m.SnoozePopup })),
);
const QuickAddWindow = lazy(() =>
  import("@/routes/QuickAddWindow").then((m) => ({ default: m.QuickAddWindow })),
);
// v2.6.17：取消"资料库"路由（功能合并到项目文件夹 + 全局搜索）
// v2.7.6 / T-1100 重构：picker 改为内联下拉（v2.7.2 ~ v2.7.5 的独立子窗口已废弃）
// 之前 picker 用 Tauri 独立子窗口实现，Tauri 2.x 上 Focused(false) 监听器会立即触发，
// 导致 picker "一闪就消失"。现在 picker 是 QuickAddWindow 内部的内联下拉。
import { AIAssistantPanelContent } from "@/components/features/ai/AIAssistantPanelContent";
import { TasksSecondaryPanel } from "@/components/features/tasks/TasksSecondaryPanel";
import { ProjectsSecondaryPanel } from "@/components/features/projects/ProjectsSecondaryPanel";
import { ConfirmHost } from "@/components/ui/ConfirmDialog";
import { call } from "@/lib/tauri";
import type { DueReminder } from "@/types/reminder";
// v2.24.0：默认启动页（读 settings.default_route 后 navigate）
// 注意：不能直接 import type { Settings }，因为上面第 25 行已用 `const Settings = lazy(...)`
// 占据了这个名字（Babel 旧版类型/值作用域合并时会报 Duplicate declaration）。
// 这里用别名 `SettingsPayload` 规避冲突，仅作类型用途。
import type { Settings as SettingsPayload } from "@/types/settings";

/** v2.24.0：默认启动页白名单（与 Settings.default_route 类型一致） */
const DEFAULT_ROUTE_ALLOWED = new Set<SettingsPayload["default_route"]>([
  "/",
  "/tasks",
  "/projects",
  "/calendar",
  "/review",
  "/reports",
]);

function App() {
  // v2.2.8：监听后端 Rust focus_stop 事件，失效任务缓存。
  // 悬浮球子窗口走的直接 IPC 路径不走 useStopFocus.onSuccess，需靠此事件刷新详情面板。
  const qc = useQueryClient();
  useEffect(() => {
    const unlisten = listen<void>("focus:stopped", () => {
      qc.invalidateQueries({ queryKey: ["focus"] });
      qc.invalidateQueries({ queryKey: ["task"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  // 监听任务更新事件（提醒弹窗完成/状态变更后刷新主窗口任务列表）
  useEffect(() => {
    const unlisten = listen<void>("task:updated", () => {
      qc.invalidateQueries({ queryKey: ["task"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  // v2.9.1：监听项目更新事件（API 写操作后触发 UI 刷新）
  useEffect(() => {
    const unlisten = listen<void>("project:updated", () => {
      qc.invalidateQueries({ queryKey: ["project"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  // v2.9.1：监听标签更新事件
  useEffect(() => {
    const unlisten = listen<void>("tag:updated", () => {
      qc.invalidateQueries({ queryKey: ["tag"] });
      qc.invalidateQueries({ queryKey: ["tags"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  // v2.9.1：监听子任务更新事件（同时刷新任务列表 — 父任务进度需更新）
  useEffect(() => {
    const unlisten = listen<void>("sub_task:updated", () => {
      qc.invalidateQueries({ queryKey: ["sub_task"] });
      qc.invalidateQueries({ queryKey: ["sub_tasks"] });
      qc.invalidateQueries({ queryKey: ["task"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  // v2.9.1：监听项目备注 / 复盘 / 合同更新事件
  useEffect(() => {
    const unlisten = listen<void>("project_note:updated", () => {
      qc.invalidateQueries({ queryKey: ["project_note"] });
      qc.invalidateQueries({ queryKey: ["project_notes"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  useEffect(() => {
    const unlisten = listen<void>("project_review:updated", () => {
      qc.invalidateQueries({ queryKey: ["project_review"] });
      qc.invalidateQueries({ queryKey: ["project_reviews"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  useEffect(() => {
    const unlisten = listen<void>("payment:updated", () => {
      qc.invalidateQueries({ queryKey: ["payment"] });
      qc.invalidateQueries({ queryKey: ["payments"] });
      qc.invalidateQueries({ queryKey: ["project"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [qc]);

  // 监听任务提醒到期事件，打开提醒弹窗
  useEffect(() => {
    console.log("[reminder] 开始监听 reminder:due 事件");
    const unlisten = listen<DueReminder>("reminder:due", (e) => {
      console.log("[reminder] 收到到期提醒事件:", JSON.stringify(e.payload));
      call("reminder_show", {
        taskId: e.payload.task_id,
        taskTitle: e.payload.task_title,
        subTaskId: e.payload.sub_task_id ?? null,
        subTaskTitle: e.payload.sub_task_title ?? null,
      }).then(() => {
        console.log("[reminder] reminder_show 调用成功");
      }).catch((err) => {
        console.error("[reminder] 打开提醒弹窗失败:", err);
      });
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, []);

  // T-3018 / v2.11.11：监听后端单实例插件的 "single-instance-navigate" 事件
  // - 行为：用户再次启动 Vada.exe → 新进程被插件拦截立即退出 →
  //   旧进程在 single_instance 回调中：unminimize + show + set_focus + 发该事件
  // - 前端收到事件后 navigate 到 payload（默认 "/projects"）
  // - 只允许跳到白名单路径，避免被恶意事件劫持路由
  const navigate = useNavigate();
  useEffect(() => {
    const ALLOWED = new Set<string>(["/projects", "/tasks", "/", "/calendar", "/review", "/reports", "/settings"]);
    const unlisten = listen<string>("single-instance-navigate", (e) => {
      const path = e.payload || "/projects";
      if (ALLOWED.has(path)) {
        // eslint-disable-next-line no-console
        console.log("[single-instance] 收到 navigate 事件 →", path);
        navigate(path);
      } else {
        // eslint-disable-next-line no-console
        console.warn("[single-instance] 收到非白名单路径，已忽略:", path);
      }
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, [navigate]);

  // v2.24.0：默认启动页（settings.default_route）
  // - 仅在主窗口首次加载时（pathname === "/"）生效，避免子窗口被强制 navigate
  // - 子窗口（/quick-add /floating-ball /reminder-popup /snooze-popup）由 Tauri 独立 WebviewUrl 加载，
  //   加载时 pathname 是子窗口的 URL（如 "/quick-add"），守卫不触发
  // - `replace: true` 避免在历史栈里塞一个 "/"（影响前进后退）
  // - v2.26.8 修复：用 ref 保证只执行一次，避免用户点击「工作台」导航到 "/" 后被强制跳回 default_route
  const defaultRouteApplied = useRef(false);
  useEffect(() => {
    if (defaultRouteApplied.current) return;
    if (window.location.pathname !== "/") return;
    defaultRouteApplied.current = true;
    (async () => {
      try {
        const s = await call<SettingsPayload>("settings_get");
        const target = s.default_route ?? "/";
        if (DEFAULT_ROUTE_ALLOWED.has(target) && target !== "/") {
          // eslint-disable-next-line no-console
          console.log("[default_route] 启动后跳转 →", target);
          navigate(target, { replace: true });
        }
      } catch (e) {
        // 读取失败保持默认 /
        // eslint-disable-next-line no-console
        console.warn("[default_route] 读取设置失败，保持 /:", e);
      }
    })();
  }, [navigate]);

  return (
    <>
    {/* T-3024 / v2.11.12：路由级懒加载的 Suspense fallback
     * - 路由切换时显示占位骨架屏（深色背景 + 居中加载指示），避免白屏闪烁
     * - 与 AppShell 顶部 WindowTitleBar 高度（36px）保持视觉一致 */}
    <Suspense
      fallback={
        <div
          data-testid="route-loading"
          className="flex h-screen w-screen items-center justify-center bg-background text-muted-foreground"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <div className="text-xs">加载中…</div>
          </div>
        </div>
      }
    >
    <Routes>
      <Route
        path="/"
        element={
          <AppShell ai={<AIAssistantPanelContent />}>
            <Dashboard />
          </AppShell>
        }
      />
      <Route
        path="/tasks"
        element={
          <AppShell
            secondary={<TasksSecondaryPanel />}
            ai={<AIAssistantPanelContent />}
          >
            <Tasks />
          </AppShell>
        }
      />
      <Route
        path="/projects"
        element={
          <AppShell
            secondary={<ProjectsSecondaryPanel />}
            ai={<AIAssistantPanelContent />}
          >
            <Projects />
          </AppShell>
        }
      />
      <Route
        path="/projects/:id"
        element={
          <AppShell
            secondary={<ProjectsSecondaryPanel />}
            ai={<AIAssistantPanelContent />}
          >
            <ProjectDetail />
          </AppShell>
        }
      />
      <Route
        path="/calendar"
        element={
          <AppShell ai={<AIAssistantPanelContent />}>
            <CalendarPage />
          </AppShell>
        }
      />
      {/* v2.6.17：取消 /library 路由（侧栏已移除 Library 项） */}
      <Route
        path="/review"
        element={
          <AppShell ai={<AIAssistantPanelContent />}>
            <Review />
          </AppShell>
        }
      />
      <Route
        path="/reports"
        element={
          <AppShell ai={<AIAssistantPanelContent />}>
            <Reports />
          </AppShell>
        }
      />
      <Route
        path="/ai"
        element={
          <AppShell ai={<AIAssistantPanelContent />}>
            <Navigate to="/" replace />
          </AppShell>
        }
      />
      <Route
        path="/settings"
        element={
          <AppShell ai={<AIAssistantPanelContent />}>
            <Settings />
          </AppShell>
        }
      />
      {/*
        悬浮球子窗口入口：Tauri WebviewUrl::App("floating-ball") 加载该路由
        极简布局：无 AppShell / 无侧栏，仅悬浮卡片
      */}
      <Route path="/floating-ball" element={<FloatingBall />} />
      <Route path="/reminder-popup" element={<ReminderPopup />} />
      {/* v2.6.8 / 任务 41-22：稍后提醒独立子窗口（Tauri WebviewUrl::App("snooze-popup")） */}
      <Route path="/snooze-popup" element={<SnoozePopup />} />
      {/* v2.7.0 / T-1100：快捷录入子窗口（Tauri WebviewUrl::App("quick-add")）
       * 极简布局：无 AppShell / 无侧栏，仅圆角卡片 + 透明背景
       *
       * v2.7.6 / T-1100 移除：picker 独立子窗口路由（v2.7.2 引入，v2.7.5 修复路由缺失，
       * v2.7.6 整体移除 — picker 改为内联下拉，不再需要独立子窗口）
       */}
      <Route path="/quick-add" element={<QuickAddWindow />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    {/* v2.3.0：全局确认对话框 Host（任意 useConfirm() 触发时统一弹出） */}
    <ConfirmHost />
    {/* v2.5.0：Sonner 全局 toast 通知（异步操作反馈：保存成功 / 失败 / 自动保存提示） */}
    <Toaster richColors position="top-right" />
    </>
  );
}

export default App;
