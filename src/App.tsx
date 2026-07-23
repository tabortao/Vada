import { useEffect } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { listen } from "@tauri-apps/api/event";
import { useQueryClient } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Dashboard } from "@/routes/Dashboard";
import { Tasks } from "@/routes/Tasks";
import { Projects } from "@/routes/Projects";
import { ProjectDetail } from "@/routes/ProjectDetail";
import { CalendarPage } from "@/routes/Calendar";
// v2.6.17：取消"资料库"路由（功能合并到项目文件夹 + 全局搜索）
import { Review } from "@/routes/Review";
import { Reports } from "@/routes/Reports";
import { Settings } from "@/routes/Settings";
import { FloatingBall } from "@/routes/FloatingBall";
import { ReminderPopup } from "@/routes/ReminderPopup";
import { SnoozePopup } from "@/routes/SnoozePopup";
// v2.7.0 / T-1100：快捷录入子窗口（Tauri WebviewUrl::App("quick-add") 加载该路由）
import { QuickAddWindow } from "@/routes/QuickAddWindow";
// v2.7.6 / T-1100 重构：picker 改为内联下拉（v2.7.2 ~ v2.7.5 的独立子窗口已废弃）
// 之前 picker 用 Tauri 独立子窗口实现，Tauri 2.x 上 Focused(false) 监听器会立即触发，
// 导致 picker "一闪就消失"。现在 picker 是 QuickAddWindow 内部的内联下拉。
import { AIAssistantPanelContent } from "@/components/features/ai/AIAssistantPanelContent";
import { TasksSecondaryPanel } from "@/components/features/tasks/TasksSecondaryPanel";
import { ProjectsSecondaryPanel } from "@/components/features/projects/ProjectsSecondaryPanel";
import { ConfirmHost } from "@/components/ui/ConfirmDialog";
import { call } from "@/lib/tauri";
import type { DueReminder } from "@/types/reminder";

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

  return (
    <>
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
    {/* v2.3.0：全局确认对话框 Host（任意 useConfirm() 触发时统一弹出） */}
    <ConfirmHost />
    {/* v2.5.0：Sonner 全局 toast 通知（异步操作反馈：保存成功 / 失败 / 自动保存提示） */}
    <Toaster richColors position="top-right" />
    </>
  );
}

export default App;
