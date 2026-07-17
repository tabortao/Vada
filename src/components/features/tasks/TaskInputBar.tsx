/**
 * 任务输入框（v2.6.23 T-1077 → T-1078 重构）
 *
 * 功能：
 * - 输入 `#xxx` 触发 TagSuggestPopover（行尾匹配）
 * - 弹窗选择 / 创建标签后，**保留**输入框中的 `#xxx` 文本（不让用户觉得"标签被吃了"）
 * - 回车提交时，**统一**用 `parseHashInput` 解析行尾 `#xxx` → 提取 title + tag_id
 *
 * v2.6.23 T-1078 行为变更（用户反馈 #1）：
 * - **之前**：选完标签后，`#xxx` 文本从 input 中被剥离，input 右侧显示 `#xxx` chip（pendingBadge）
 *   → 用户感觉"标签出现在了输入框的右侧，输入框中还有一个#"
 * - **现在**：选完标签后，input 中的 `#xxx` 文本**保留不动**，回车时再统一解析
 *   → 符合用户原话："输入 `#收藏 测试标签功能`，任务框中应正常显示 `#收藏 测试标签功能`"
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
import { detectTagTrigger, parseHashInput, isValidTagName } from "@/lib/tags";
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
   * v2.6.23 T-1078：选完标签后**不再剥离** input 文本
   * - 之前：stripTagFromValue + setTitle(stripped) + setPendingTag → 用户看到 "右侧多出一个 chip"
   * - 现在：仅关闭弹窗，input 文字保持原样 `#收藏 测试标签功能`
   * - 回车时由 `parseHashInput` 统一解析
   */
  const handleSelectTag = useCallback(
    (_tag: Tag) => {
      setPopoverOpen(false);
      setTagQuery("");
      // 重新聚焦到 input
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [],
  );

  /** v2.6.23 T-1078：创建新标签后同样不剥离文本（仅记录到缓存，submit 时用） */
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
      setPopoverOpen(false);
      setTagQuery("");
      requestAnimationFrame(() => inputRef.current?.focus());
      return newTag;
    },
    [createTag],
  );

  /**
   * 提交任务：统一用 `parseHashInput` 解析行尾 `#xxx`
   *
   * 输入：可能是 `测试标签功能` 或 `#收藏 测试标签功能` 或 `#编程`
   * 输出：{ finalTitle, useTagId }
   */
  const submit = async () => {
    const raw = title.trim();
    if (!raw) return;

    const { tag: tagName, title: titleFromHash } = parseHashInput(raw);

    // 仅有 #xxx 无 title：提示用户补充
    if (tagName && !titleFromHash) {
      toast.error("标签后需要任务标题（例：#收藏 测试任务）");
      return;
    }

    let finalTitle: string;
    let useTagId: string | null = null;

    if (tagName) {
      // 解析出有标签，title 来自 titleFromHash（已 trim）
      finalTitle = titleFromHash!;
      // 查找或创建标签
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
      useTagId = tag.id;
    } else {
      // 无 # 段：原样作为 title
      finalTitle = raw;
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
    } finally {
      setSubmitting(false);
    }
  };

  /** 弹窗关闭：用户点取消 / Esc 关闭；保留 input 中的 # 文本不动（让用户继续编辑） */
  const handlePopoverClose = useCallback(() => {
    setPopoverOpen(false);
    setTagQuery("");
  }, []);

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
    </div>
  );
}

