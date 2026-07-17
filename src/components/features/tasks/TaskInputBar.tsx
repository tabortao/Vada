/**
 * 任务输入框（v2.6.23 T-1077）
 *
 * 功能：
 * - 输入 `#xxx` 触发 TagSuggestPopover（行尾匹配）
 * - 弹窗选择 / 创建标签后，把 `#xxx` 从输入框中剥离，保留 title
 * - 回车提交时，若有 pending tag，则 `tag_ids: [pendingId]`
 *
 * 行为细节：
 * - `#` 必须在行尾（前面是空格或行首）；中段 `#xxx` 不会触发弹窗
 * - 仅 `#xxx` 无 title 时，提交会提示"标签后需要任务标题"
 * - 弹窗打开时回车由 popover 内部处理（↑/↓ + Enter）；不被外层 input 拦截
 */

import { useState, useRef, useCallback } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useTags, useCreateTag } from "@/hooks/useTags";
import { TagSuggestPopover } from "@/components/features/tasks/TagSuggestPopover";
import { detectTagTrigger, isValidTagName } from "@/lib/tags";
import { toast } from "sonner";
import type { Project } from "@/types/project";
import type { TaskInput } from "@/types/task";
import type { Tag } from "@/types/tag";

interface Props {
  projects: Project[];
  onCreate: (input: TaskInput) => Promise<void> | void;
}

const DEFAULT_TAG_COLOR = "#A7D8F0"; // macaron 首位

export function TaskInputBar({ projects, onCreate }: Props) {
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // 标签选择 popover 状态
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const [pendingTag, setPendingTag] = useState<Tag | null>(null);
  // input 元素的引用，用于在外层点击触发 popover 聚焦
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: tags = [] } = useTags();
  const createTag = useCreateTag();

  /** 当输入框文字变化时，检测是否进入 `#` 模式 */
  const handleChange = useCallback((value: string) => {
    setTitle(value);
    const m = detectTagTrigger(value);
    if (m !== null) {
      setTagQuery(m);
      setPopoverOpen(true);
    } else if (popoverOpen) {
      // 已经离开了 `#` 模式（例如用户删掉了 #）→ 关闭弹窗
      setPopoverOpen(false);
      setTagQuery("");
    }
  }, [popoverOpen]);

  /**
   * 从输入框 value 中移除行尾的 `#xxx` 段，剩余文本作为 title
   *
   * `#Code 编程任务` → 移除 `#Code ` → `编程任务`
   * `#Code`         → 移除 `#Code` → ``
   */
  const stripTagFromValue = (value: string): { stripped: string; tagName: string | null } => {
    const m = value.match(/(?:\s|^)#(\S+)\s*$/);
    if (!m) return { stripped: value, tagName: null };
    const tagName = m[1];
    // m[0] 是匹配到的整段（含前面的空格或行首），从 value 中删掉
    const start = m.index ?? 0;
    const stripped = (value.slice(0, start) + value.slice(start + m[0].length)).trimEnd();
    return { stripped, tagName };
  };

  /** TagSuggestPopover 选中已有 tag：把 `#xxx` 从 input 中剥离，记录 pendingTagId */
  const handleSelectTag = useCallback(
    (tag: Tag) => {
      const { stripped } = stripTagFromValue(title);
      setTitle(stripped);
      setPendingTag(tag);
      setPopoverOpen(false);
      setTagQuery("");
      // 重新聚焦到 input
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [title],
  );

  /** TagSuggestPopover 创建新 tag：调接口，剥离 `#xxx` 文本 */
  const handleCreateTag = useCallback(
    async (name: string): Promise<Tag> => {
      if (!isValidTagName(name)) {
        throw new Error("标签名包含禁用字符或为空");
      }
      const newTag = await createTag.mutateAsync({
        name,
        color: DEFAULT_TAG_COLOR,
        scope: "task",
        parent_id: null,
      });
      const { stripped } = stripTagFromValue(title);
      setTitle(stripped);
      setPendingTag(newTag);
      setPopoverOpen(false);
      setTagQuery("");
      requestAnimationFrame(() => inputRef.current?.focus());
      return newTag;
    },
    [createTag, title],
  );

  const submit = async () => {
    const raw = title.trim();
    if (!raw) return;

    // 若 input 还包含 #xxx（用户没选弹窗直接 Enter），走 split 逻辑
    let finalTitle = raw;
    let useTagId: string | null = null;

    if (pendingTag) {
      // 已经选了 tag，raw 就是纯 title
      finalTitle = raw;
      useTagId = pendingTag.id;
    } else {
      // 兜底：解析 raw 中的 #xxx
      const hashMatch = raw.match(/(?:\s|^)#(\S+)(\s+[\s\S]+)?$/);
      if (hashMatch) {
        const tagName = hashMatch[1];
        const titleAfter = (hashMatch[2] ?? "").trim();
        if (!titleAfter) {
          toast.error("标签后需要任务标题");
          return;
        }
        // 命中已有 tag / 否则静默创建
        let tag = tags.find((t) => t.name === tagName);
        if (!tag) {
          if (!isValidTagName(tagName)) {
            toast.error(`标签名包含禁用字符: ${tagName}`);
            return;
          }
          try {
            tag = await createTag.mutateAsync({
              name: tagName,
              color: DEFAULT_TAG_COLOR,
              scope: "task",
              parent_id: null,
            });
          } catch (e) {
            toast.error(`标签创建失败：${e}`);
            return;
          }
        }
        // 移除行尾 #xxx 段
        const hashStart = hashMatch.index ?? 0;
        const hashLen = hashMatch[0].length;
        finalTitle = (raw.slice(0, hashStart) + raw.slice(hashStart + hashLen)).trimEnd();
        // titleAfter 已经在 finalTitle 里了；上面 regex 已经把 #xxx + 后面的空格保留
        // 实际上 hashMatch[0] = "#xxx 编程任务"（包括后面的空格 + title），
        // 所以 finalTitle 会包含 titleAfter，但会去掉前导空格部分。修正：
        finalTitle = (raw.slice(0, hashStart) + titleAfter).trim();
        useTagId = tag.id;
      } else {
        // 没有 #，老行为
        finalTitle = raw;
        useTagId = null;
      }
    }

    if (!finalTitle) {
      toast.error("任务标题不能为空");
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        title: finalTitle,
        project_id: projectId || null,
        priority: 2,
        inbox: !projectId,
        tag_ids: useTagId ? [useTagId] : undefined,
      });
      setTitle("");
      setPendingTag(null);
    } finally {
      setSubmitting(false);
    }
  };

  /** 弹窗关闭：用户点取消 / Esc 关闭；保留 input 中的 # 文本不动（让用户继续编辑） */
  const handlePopoverClose = useCallback(() => {
    setPopoverOpen(false);
    setTagQuery("");
  }, []);

  // 暂存 tag 时，在 input 后面显示一个小 chip
  const pendingBadge = pendingTag ? (
    <span
      className="ml-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
      style={{
        backgroundColor: `rgba(167, 216, 240, 0.18)`,
        color: pendingTag.color,
      }}
      data-testid="task-input-pending-tag"
    >
      {pendingTag.icon && <span aria-hidden>{pendingTag.icon}</span>}
      <span>#{pendingTag.name}</span>
      <button
        type="button"
        onClick={() => setPendingTag(null)}
        className="ml-0.5 text-muted-foreground hover:text-foreground"
        title="移除暂存标签"
        data-testid="task-input-pending-tag-remove"
        aria-label="移除暂存标签"
      >
        ✕
      </button>
    </span>
  ) : null;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={title}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              } else if (e.key === "Escape" && popoverOpen) {
                e.preventDefault();
                setPopoverOpen(false);
                setTagQuery("");
              }
            }}
            placeholder="添加任务，回车创建（# 选标签）…"
            className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring"
            disabled={submitting}
            data-testid="task-input"
          />
          <TagSuggestPopover
            open={popoverOpen}
            query={tagQuery}
            tags={tags}
            onSelect={handleSelectTag}
            onCreate={handleCreateTag}
            onClose={handlePopoverClose}
          />
        </div>
        {pendingBadge}
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger className="w-[160px]" data-testid="task-input-project-select">
            <SelectValue placeholder="选择项目" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">📥 收件箱</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          onClick={submit}
          disabled={!title.trim() || submitting}
          data-testid="task-input-submit"
        >
          <Plus className="mr-1 h-4 w-4" />
          添加
        </Button>
      </div>
      {pendingTag && (
        <p className="text-[10px] text-muted-foreground" data-testid="task-input-pending-hint">
          已暂存标签 <span className="font-medium">#{pendingTag.name}</span>，回车即可创建带此标签的任务
        </p>
      )}
    </div>
  );
}
