/**
 * 全局搜索纯函数库
 *
 * 在内存中按 query 过滤以下集合：
 * - project        ：name / code
 * - task           ：title / description
 * - attachment     ：file_name / category
 * - project_note   ：content（项目备注）
 * - project_review ：title / content（项目内复盘）
 * - review         ：notes / ai_summary / mood（日/周/月/年复盘）
 * - report         ：title（报告标题）
 *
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
import type { ProjectNote } from "@/types/projectNote";
import type { ProjectReview } from "@/types/projectReview";
import type { Review } from "@/types/review";
import type { Report } from "@/types/report";

export type SearchResultKind =
  | "project"
  | "task"
  | "attachment"
  | "project_note"
  | "project_review"
  | "review"
  | "report";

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

export interface ProjectNoteSearchResult extends SearchResultBase {
  kind: "project_note";
  note: ProjectNote;
  projectName: string;
}

export interface ProjectReviewSearchResult extends SearchResultBase {
  kind: "project_review";
  review: ProjectReview;
  projectName: string;
}

export interface ReviewSearchResult extends SearchResultBase {
  kind: "review";
  review: Review;
}

export interface ReportSearchResult extends SearchResultBase {
  kind: "report";
  report: Report;
  projectName: string;
}

export type SearchResult =
  | ProjectSearchResult
  | TaskSearchResult
  | AttachmentSearchResult
  | ProjectNoteSearchResult
  | ProjectReviewSearchResult
  | ReviewSearchResult
  | ReportSearchResult;

export interface SearchInput {
  query: string;
  projects: Project[];
  tasks: Task[];
  /** attachments 数组（用 Attachment[] 直接传入，避免引入 attachment 关联的项目名） */
  attachments: Attachment[];
  /** 项目备注（v2.8.0） */
  projectNotes?: ProjectNote[];
  /** 项目内复盘（v2.8.0） */
  projectReviews?: ProjectReview[];
  /** 日/周/月/年复盘（v2.8.0） */
  reviews?: Review[];
  /** 报告（v2.8.0） */
  reports?: Report[];
  /** 每类结果上限（默认：project=5 / task=8 / attachment=8 / 其它=5） */
  limits?: {
    project?: number;
    task?: number;
    attachment?: number;
    projectNote?: number;
    projectReview?: number;
    review?: number;
    report?: number;
  };
}

const DEFAULT_LIMITS = {
  project: 5,
  task: 8,
  attachment: 8,
  projectNote: 5,
  projectReview: 5,
  review: 5,
  report: 5,
};

/**
 * 执行全局搜索，返回分组排序后的结果
 *
 * 空 query 时返回 7 个空数组
 */
export function globalSearch(input: SearchInput): {
  projects: ProjectSearchResult[];
  tasks: TaskSearchResult[];
  attachments: AttachmentSearchResult[];
  projectNotes: ProjectNoteSearchResult[];
  projectReviews: ProjectReviewSearchResult[];
  reviews: ReviewSearchResult[];
  reports: ReportSearchResult[];
} {
  const q = input.query.trim().toLowerCase();
  const limits = { ...DEFAULT_LIMITS, ...input.limits };
  if (!q) {
    return {
      projects: [],
      tasks: [],
      attachments: [],
      projectNotes: [],
      projectReviews: [],
      reviews: [],
      reports: [],
    };
  }

  // 项目按 id 索引，方便 task / attachment / note / review / report 反查 project name
  const projectById = new Map<string, Project>();
  for (const p of input.projects) projectById.set(p.id, p);
  // v2.8.0 兼容：null project_id 在不同场景有不同含义
  // - task / attachment   → 收件箱（未归入项目）
  // - note / review / report → 全局（与具体项目无关的复盘/报告）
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

  // 项目备注：content 命中（v2.8.0）
  const projectNotes = (input.projectNotes ?? [])
    .map<ProjectNoteSearchResult | null>((n) => {
      const idx = n.content.toLowerCase().indexOf(q);
      if (idx < 0) return null;
      // 摘取命中点附近 32 字符作为 subtitle
      const snippetStart = Math.max(0, idx - 12);
      const snippet = n.content.slice(snippetStart, snippetStart + 32);
      return {
        kind: "project_note" as const,
        id: n.id,
        subtitle: `${projectNameOf(n.project_id)} · ${snippet}`,
        matchIndex: idx,
        note: n,
        projectName: projectNameOf(n.project_id),
      };
    })
    .filter((x): x is ProjectNoteSearchResult => x != null)
    .sort((a, b) => a.matchIndex - b.matchIndex)
    .slice(0, limits.projectNote);

  // 项目复盘：title / content 命中（v2.8.0）
  const projectReviews = (input.projectReviews ?? [])
    .map<ProjectReviewSearchResult | null>((r) => {
      const titleIdx = r.title.toLowerCase().indexOf(q);
      const contentIdx = r.content.toLowerCase().indexOf(q);
      if (titleIdx < 0 && contentIdx < 0) return null;
      const matchIndex = titleIdx >= 0 ? titleIdx : contentIdx;
      const subtitleField =
        titleIdx >= 0 ? r.title : r.content.slice(0, 32);
      return {
        kind: "project_review" as const,
        id: r.id,
        subtitle: `${projectNameOf(r.project_id)} · ${subtitleField}`,
        matchIndex,
        review: r,
        projectName: projectNameOf(r.project_id),
      };
    })
    .filter((x): x is ProjectReviewSearchResult => x != null)
    .sort((a, b) => {
      const aTitle = a.review.title.toLowerCase().indexOf(q);
      const bTitle = b.review.title.toLowerCase().indexOf(q);
      if (aTitle >= 0 && bTitle < 0) return -1;
      if (aTitle < 0 && bTitle >= 0) return 1;
      if (aTitle >= 0 && bTitle >= 0) return aTitle - bTitle;
      return a.matchIndex - b.matchIndex;
    })
    .slice(0, limits.projectReview);

  // 复盘（日/周/月/年）：notes / ai_summary / mood 命中（v2.8.0）
  const reviews = (input.reviews ?? [])
    .map<ReviewSearchResult | null>((r) => {
      const notesIdx = r.notes?.toLowerCase().indexOf(q) ?? -1;
      const aiIdx = r.ai_summary?.toLowerCase().indexOf(q) ?? -1;
      const moodIdx = r.mood?.toLowerCase().indexOf(q) ?? -1;
      if (notesIdx < 0 && aiIdx < 0 && moodIdx < 0) return null;
      // 优先 notes → ai_summary → mood
      const matchIndex = [notesIdx, aiIdx, moodIdx].find((i) => i >= 0) ?? -1;
      const label = `${r.review_type}复盘 · ${r.period_key}`;
      return {
        kind: "review" as const,
        id: r.id,
        subtitle: label,
        matchIndex,
        review: r,
      };
    })
    .filter((x): x is ReviewSearchResult => x != null)
    .sort((a, b) => a.matchIndex - b.matchIndex)
    .slice(0, limits.review);

  // 报告：title 命中（v2.8.0；content 在 .md 文件中暂不加载）
  const reports = (input.reports ?? [])
    .map<ReportSearchResult | null>((r) => {
      const titleIdx = (r.title ?? "").toLowerCase().indexOf(q);
      if (titleIdx < 0) return null;
      return {
        kind: "report" as const,
        id: r.id,
        subtitle: `${projectNameOf(r.project_id)} · ${r.report_type}`,
        matchIndex: titleIdx,
        report: r,
        projectName: projectNameOf(r.project_id ?? null),
      };
    })
    .filter((x): x is ReportSearchResult => x != null)
    .sort((a, b) => a.matchIndex - b.matchIndex)
    .slice(0, limits.report);

  return {
    projects,
    tasks,
    attachments,
    projectNotes,
    projectReviews,
    reviews,
    reports,
  };
}
