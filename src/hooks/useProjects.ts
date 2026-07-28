import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { Project, ProjectInput, ProjectProgress, ProjectReorderItem } from "@/types/project";

/** T-3025 / v2.11.12：hook 二次参数允许外部控制 enabled（如 GlobalSearch 按需加载） */
type ExtraOptions = { enabled?: boolean };

export function useProjects(
  includeArchived = false,
  extra: ExtraOptions = {},
) {
  return useQuery({
    queryKey: ["projects", includeArchived],
    queryFn: () => call<Project[]>("project_list", { includeArchived }),
    // v2.10.0（T-2043）：CLI 修改数据库后主程序需要近实时刷新
    // - refetchInterval: 5 秒主动轮询，捕捉 CLI 等外部进程的数据库变更
    // - refetchOnWindowFocus: 窗口获得焦点时刷新（兜底，处理后台切前台）
    // - refetchIntervalInBackground: false，仅在前台时轮询，省资源
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    ...extra,
  });
}

export function useProject(id: string | undefined) {
  return useQuery({
    queryKey: ["project", id],
    queryFn: () => call<Project>("project_get", { id: id! }),
    enabled: !!id,
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectInput) => call<Project>("project_create", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useUpdateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProjectInput }) =>
      call<Project>("project_update", { id, input }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["project", vars.id] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useArchiveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      archived
        ? call<Project>("project_archive", { id })
        : call<Project>("project_unarchive", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useDeleteProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, deleteFolder }: { id: string; deleteFolder: boolean }) =>
      call<void>("project_delete", { id, deleteFolder }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useProjectProgress(projectId: string | undefined) {
  return useQuery({
    queryKey: ["project-progress", projectId],
    queryFn: () => call<ProjectProgress>("project_progress", { projectId: projectId! }),
    enabled: !!projectId,
  });
}

/**
 * v2.25.0：批量重排项目（侧边栏 + 项目页拖拽排序）
 *
 * - 前端拖拽后用 `computeProjectReorderItems` 计算整体重排序列
 * - 调用 IPC `project_reorder`（事务内逐条 UPDATE sort_order）
 * - onSuccess 失效 `["projects"]` 让列表重新拉取（按新 sort_order 排序）
 * - 不需要失效 `["project"]` / `["dashboard"]`（sort_order 不影响详情/仪表盘）
 */
export function useReorderProjects() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: ProjectReorderItem[]) =>
      call<void>("project_reorder", { items }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}
