import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { listen } from "@tauri-apps/api/event";
import { useQueryClient } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Dashboard } from "@/routes/Dashboard";
import { Tasks } from "@/routes/Tasks";
import { Projects } from "@/routes/Projects";
import { ProjectDetail } from "@/routes/ProjectDetail";
import { CalendarPage } from "@/routes/Calendar";
import { Library } from "@/routes/Library";
import { Review } from "@/routes/Review";
import { Reports } from "@/routes/Reports";
import { Settings } from "@/routes/Settings";
import { FloatingBall } from "@/routes/FloatingBall";
import { ReminderPopup } from "@/routes/ReminderPopup";
import { SnoozePopup } from "@/routes/SnoozePopup";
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
      <Route
        path="/library"
        element={
          <AppShell ai={<AIAssistantPanelContent />}>
            <Library />
          </AppShell>
        }
      />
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
