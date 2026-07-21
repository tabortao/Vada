import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { Project, ProjectInput, ProjectProgress } from "@/types/project";

export function useProjects(includeArchived = false) {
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
