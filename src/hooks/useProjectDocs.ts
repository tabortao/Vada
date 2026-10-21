/**
 * 项目文档 React Query hooks（v2.29.0）
 *
 * 缓存键：
 * - ["project-docs", "list", projectId]
 * - ["project-docs", "get", docId]
 * - ["project-docs", "versions", docId]
 * - ["project-docs", "version", versionId]
 * - ["project-docs", "doc-tasks", docId]
 * - ["project-docs", "task-docs", taskId]
 */

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { call } from "@/lib/tauri";
import type {
  DocTaskLink,
  ProjectDoc,
  ProjectDocCreateInput,
  ProjectDocReorderInput,
  ProjectDocSummary,
  ProjectDocUpdateInput,
  ProjectDocVersion,
  ProjectDocVersionDetail,
  TaskDocLink,
} from "@/types/projectDoc";

const listKey = (projectId: string) => ["project-docs", "list", projectId] as const;
const docKey = (docId: string) => ["project-docs", "get", docId] as const;
const versionsKey = (docId: string) => ["project-docs", "versions", docId] as const;
const versionKey = (versionId: string) => ["project-docs", "version", versionId] as const;
const docTasksKey = (docId: string) => ["project-docs", "doc-tasks", docId] as const;
const taskDocsKey = (taskId: string) => ["project-docs", "task-docs", taskId] as const;

/** 保存成功后同步详情 + 列表中的标题 / 版本 / 更新时间 */
function syncDocCaches(qc: QueryClient, doc: ProjectDoc) {
  qc.setQueryData(docKey(doc.id), doc);
  qc.setQueryData<ProjectDocSummary[]>(listKey(doc.project_id), (old) =>
    old?.map((item) =>
      item.id === doc.id
        ? {
            ...item,
            title: doc.title,
            sort_order: doc.sort_order,
            version: doc.version,
            updated_at: doc.updated_at,
          }
        : item,
    ),
  );
}

/** 项目文档列表（不含正文，构建目录树用） */
export function useProjectDocs(projectId: string | undefined) {
  return useQuery({
    queryKey: listKey(projectId ?? ""),
    queryFn: () => call<ProjectDocSummary[]>("project_doc_list", { projectId: projectId! }),
    enabled: !!projectId,
  });
}

/** 文档详情（含 Markdown 正文） */
export function useProjectDoc(docId: string | null | undefined) {
  return useQuery({
    queryKey: docKey(docId ?? ""),
    queryFn: () => call<ProjectDoc>("project_doc_get", { id: docId! }),
    enabled: !!docId,
  });
}

/** 新建页面 */
export function useCreateProjectDoc() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectDocCreateInput) =>
      call<ProjectDoc>("project_doc_create", { input }),
    onSuccess: (doc) => {
      qc.setQueryData(docKey(doc.id), doc);
      qc.invalidateQueries({ queryKey: listKey(doc.project_id) });
    },
  });
}

/** 保存页面（自动保存 / 手动保存；snapshot=true 时额外写版本快照） */
export function useUpdateProjectDoc() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProjectDocUpdateInput }) =>
      call<ProjectDoc>("project_doc_update", { id, input }),
    onSuccess: (doc, variables) => {
      syncDocCaches(qc, doc);
      if (variables.input.snapshot) {
        qc.invalidateQueries({ queryKey: versionsKey(doc.id) });
      }
    },
  });
}

/** 删除页面（子页面级联删除） */
export function useDeleteProjectDoc() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("project_doc_delete", { id }),
    onSuccess: (_data, id) => {
      qc.removeQueries({ queryKey: docKey(id) });
      qc.invalidateQueries({ queryKey: ["project-docs", "list"] });
    },
  });
}

/** 同级重排 */
export function useReorderProjectDocs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectDocReorderInput) =>
      call<void>("project_doc_reorder", { input }),
    onSuccess: (_data, input) => {
      qc.setQueryData<ProjectDocSummary[]>(listKey(input.project_id), (old) =>
        old?.map((item) => {
          const index = input.ordered_ids.indexOf(item.id);
          return index >= 0 ? { ...item, sort_order: index } : item;
        }),
      );
      qc.invalidateQueries({ queryKey: listKey(input.project_id) });
    },
  });
}

/** 版本快照列表（对话框打开时才请求） */
export function useProjectDocVersions(docId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: versionsKey(docId ?? ""),
    queryFn: () => call<ProjectDocVersion[]>("project_doc_version_list", { docId: docId! }),
    enabled: !!docId && enabled,
  });
}

/** 版本快照详情（预览时请求） */
export function useProjectDocVersion(versionId: string | null | undefined) {
  return useQuery({
    queryKey: versionKey(versionId ?? ""),
    queryFn: () =>
      call<ProjectDocVersionDetail>("project_doc_version_get", { versionId: versionId! }),
    enabled: !!versionId,
  });
}

/** 恢复历史版本（当前内容会先写入快照） */
export function useRestoreProjectDocVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      version_id,
      base_version,
    }: {
      version_id: string;
      base_version: number;
    }) => call<ProjectDoc>("project_doc_version_restore", { versionId: version_id, baseVersion: base_version }),
    onSuccess: (doc) => {
      syncDocCaches(qc, doc);
      qc.invalidateQueries({ queryKey: versionsKey(doc.id) });
    },
  });
}

/** 文档关联的任务 */
export function useDocTasks(docId: string | null | undefined) {
  return useQuery({
    queryKey: docTasksKey(docId ?? ""),
    queryFn: () => call<DocTaskLink[]>("project_doc_tasks", { docId: docId! }),
    enabled: !!docId,
  });
}

/** 任务关联的文档 */
export function useTaskDocLinks(taskId: string | null | undefined) {
  return useQuery({
    queryKey: taskDocsKey(taskId ?? ""),
    queryFn: () => call<TaskDocLink[]>("task_doc_links", { taskId: taskId! }),
    enabled: !!taskId,
  });
}

/** 建立文档 ↔ 任务关联 */
export function useLinkDocTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ doc_id, task_id }: { doc_id: string; task_id: string }) =>
      call<void>("project_doc_link_task", { docId: doc_id, taskId: task_id }),
    onSuccess: (_data, { doc_id, task_id }) => {
      qc.invalidateQueries({ queryKey: docTasksKey(doc_id) });
      qc.invalidateQueries({ queryKey: taskDocsKey(task_id) });
    },
  });
}

/** 取消文档 ↔ 任务关联 */
export function useUnlinkDocTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ doc_id, task_id }: { doc_id: string; task_id: string }) =>
      call<void>("project_doc_unlink_task", { docId: doc_id, taskId: task_id }),
    onSuccess: (_data, { doc_id, task_id }) => {
      qc.invalidateQueries({ queryKey: docTasksKey(doc_id) });
      qc.invalidateQueries({ queryKey: taskDocsKey(task_id) });
    },
  });
}
