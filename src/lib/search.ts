/**
 * 全局搜索纯函数库
 *
 * 在内存中按 query 过滤 project / task / attachment 三个集合，
 * 不命中数据库，便于快速实现与单元测试。
 *
 * 搜索规则：
 * - 大小写不敏感
 * - 命中：包含 query 子串（中文按字包含，英文按 substring）
 * - 任务额外支持 description 命中
 * - 排序：标题命中优先 > 描述命中 > 其它字段
 */
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import type { Attachment } from "@/types/attachment";

export type SearchResultKind = "project" | "task" | "attachment";

export interface SearchResultBase {
  kind: SearchResultKind;
  id: string;
  /** 命中的副标题 / 上下文（用于结果列表展示） */
  subtitle: string;
  /** 高亮匹配位置（字符 index，无高亮时 -1） */
  matchIndex: number;
}

export interface ProjectSearchResult extends SearchResultBase {
  kind: "project";
  project: Project;
}

export interface TaskSearchResult extends SearchResultBase {
  kind: "task";
  task: Task;
  projectName: string;
}

export interface AttachmentSearchResult extends SearchResultBase {
  kind: "attachment";
  attachment: Attachment;
  projectName: string;
}

export type SearchResult =
  | ProjectSearchResult
  | TaskSearchResult
  | AttachmentSearchResult;

export interface SearchInput {
  query: string;
  projects: Project[];
  tasks: Task[];
  /** attachments 数组（用 Attachment[] 直接传入，避免引入 attachment 关联的项目名） */
  attachments: Attachment[];
  /** 每类结果上限（默认：project=5 / task=8 / attachment=8） */
  limits?: {
    project?: number;
    task?: number;
    attachment?: number;
  };
}

const DEFAULT_LIMITS = { project: 5, task: 8, attachment: 8 };

/**
 * 执行全局搜索，返回分组排序后的结果
 *
 * 空 query 时返回 { projects: [], tasks: [], attachments: [] }
 */
export function globalSearch(input: SearchInput): {
  projects: ProjectSearchResult[];
  tasks: TaskSearchResult[];
  attachments: AttachmentSearchResult[];
} {
  const q = input.query.trim().toLowerCase();
  const limits = { ...DEFAULT_LIMITS, ...input.limits };
  if (!q) {
    return { projects: [], tasks: [], attachments: [] };
  }

  // 项目按 id 索引，方便 task / attachment 反查 project name
  const projectById = new Map<string, Project>();
  for (const p of input.projects) projectById.set(p.id, p);
  const projectNameOf = (id: string | null | undefined) =>
    id ? projectById.get(id)?.name ?? "已删除项目" : "收件箱";

  // 项目：name / code 命中
  const projects = input.projects
    .map<ProjectSearchResult | null>((p) => {
      const nameIdx = p.name.toLowerCase().indexOf(q);
      const codeIdx = p.code?.toLowerCase().indexOf(q) ?? -1;
      if (nameIdx < 0 && codeIdx < 0) return null;
      // 优先返回标题命中
      const matchIndex = nameIdx >= 0 ? nameIdx : codeIdx;
      return {
        kind: "project" as const,
        id: p.id,
        subtitle: p.type,
        matchIndex,
        project: p,
      };
    })
    .filter((x): x is ProjectSearchResult => x != null)
    .sort((a, b) => a.matchIndex - b.matchIndex)
    .slice(0, limits.project);

  // 任务：title / description 命中，按 (title 命中优先, 标题 index 升序) 排序
  const tasks = input.tasks
    .map<TaskSearchResult | null>((t) => {
      const titleIdx = t.title.toLowerCase().indexOf(q);
      const descIdx = t.description?.toLowerCase().indexOf(q) ?? -1;
      if (titleIdx < 0 && descIdx < 0) return null;
      const matchIndex = titleIdx >= 0 ? titleIdx : descIdx;
      return {
        kind: "task" as const,
        id: t.id,
        subtitle: `${projectNameOf(t.project_id)} · ${t.status}`,
        matchIndex,
        task: t,
        projectName: projectNameOf(t.project_id),
      };
    })
    .filter((x): x is TaskSearchResult => x != null)
    .sort((a, b) => {
      const aTitle = a.task.title.toLowerCase().indexOf(q);
      const bTitle = b.task.title.toLowerCase().indexOf(q);
      // 标题命中优先，再按 index
      if (aTitle >= 0 && bTitle < 0) return -1;
      if (aTitle < 0 && bTitle >= 0) return 1;
      if (aTitle >= 0 && bTitle >= 0) return aTitle - bTitle;
      return a.matchIndex - b.matchIndex;
    })
    .slice(0, limits.task);

  // 附件：file_name / category 命中
  const attachments = input.attachments
    .map<AttachmentSearchResult | null>((a) => {
      const nameIdx = a.file_name.toLowerCase().indexOf(q);
      const catIdx = a.category?.toLowerCase().indexOf(q) ?? -1;
      if (nameIdx < 0 && catIdx < 0) return null;
      const matchIndex = nameIdx >= 0 ? nameIdx : catIdx;
      return {
        kind: "attachment" as const,
        id: a.id,
        subtitle: `${projectNameOf(a.project_id)} · ${a.category ?? "其他"}`,
        matchIndex,
        attachment: a,
        projectName: projectNameOf(a.project_id),
      };
    })
    .filter((x): x is AttachmentSearchResult => x != null)
    .sort((a, b) => a.matchIndex - b.matchIndex)
    .slice(0, limits.attachment);

  return { projects, tasks, attachments };
}
