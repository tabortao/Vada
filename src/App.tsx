import { Routes, Route, Navigate } from "react-router-dom";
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
import { AIAssistantPanelContent } from "@/components/features/ai/AIAssistantPanelContent";
import { TasksSecondaryPanel } from "@/components/features/tasks/TasksSecondaryPanel";
import { ProjectsSecondaryPanel } from "@/components/features/projects/ProjectsSecondaryPanel";

function App() {
  return (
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
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
