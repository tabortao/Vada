/**
 * 任务输入框（v2.6.23 T-1078 第三次重构）
 *
 * 用户需求（v2.6.23 第三次重构）：
 * 1. 输入 `#` → 弹窗弹出，**下拉选择标签**（不搜索）—— 显示所有标签
 * 2. 点击标签 → input 末尾**追加** `#标签名`
 * 3. 直接输入 `#标签A` + Enter → 自动创建标签"标签A"（无 title 时弹 toast）
 * 4. 直接输入 `标签A/子标签a` + Enter → 创建任务 + 一级标签"标签A" + 二级标签"子标签a"
 * 5. 直接输入 `#标签A 任务测试` + Enter → 创建任务"任务测试"，标签"标签A"
 * 6. 输入普通文字 + Enter → 创建任务（无标签）
 *
 * 关键逻辑：
 * - `detectTagTrigger(text)` 检测行尾 `(?:\s|^)#\S*` 模式 → 弹窗
 * - 选标签 → `appendHashToTitle(title, tagName)` 把 `#tagName` 拼到末尾
 * - 提交 → `parseHashInput(text)` 解析（支持 #xxx / A/a / 普通 title）
 * - 标签不存在 → 静默创建（一级或二级，根据 parent）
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
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: tags = [] } = useTags();
  const createTag = useCreateTag();

  /** 输入框文字变化时，检测是否进入 `#` 触发模式（行尾 `(?:\s|^)#\S*`） */
  const handleChange = useCallback((value: string) => {
    setTitle(value);
    const m = detectTagTrigger(value);
    if (m !== null) {
      // `#` 后面的字符（可能为空）
      setTagQuery(m);
      setPopoverOpen(true);
    } else if (popoverOpen) {
      // 离开 `#` 模式 → 关闭弹窗
      setPopoverOpen(false);
      setTagQuery("");
    }
  }, [popoverOpen]);

  /**
   * 选完标签后把 `#标签名` 拼接到 input 末尾
   * - 如果末尾已经有 `#xxx` 段（含独立 `#xxx` 起始）→ 替换为新标签
   * - 否则 → 追加 ` #标签名`（前面带空格）
   *
   * 设计要点：
   * - 正则同时匹配 `xx #yyy`（行中带空格的尾部 hash 段）与 `xx#yyy` / `#yyy`（行尾直接 # 起始）
   * - 避免用户输入 `#Code` 后点击 Code 标签导致 `#Code #Code` 重复
   */
  const appendHashToTitle = useCallback((currentTitle: string, tagName: string): string => {
    // 检查末尾是否已有 `#xxx` 段（允许前导空格或行首直接 # 起始）
    // 捕获组 1：前导文本；捕获组 2：末尾的 `#xxx` 段（可能为空）
    const m = currentTitle.match(/(.*?)(\s#\S*|#\S*)?$/);
    if (m && m[2]) {
      // 替换末尾的 `#xxx` 段：trim 处理 m[1] 为空时多出的前导空格
      return (m[1] + ` #${tagName}`).trim();
    }
    // 末尾无 `#xxx` → 追加
    return (currentTitle + ` #${tagName}`).trimEnd();
  }, []);

  const handleSelectTag = useCallback(
    (tag: Tag) => {
      setTitle((t) => appendHashToTitle(t, tag.name));
      setPopoverOpen(false);
      setTagQuery("");
      // 重新聚焦到 input
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [appendHashToTitle],
  );

  /**
   * 根据 parentId 找到/创建标签
   * - 如果已存在同名同 parent 的标签，返回现有
   * - 否则创建
   */
  const findOrCreateTag = useCallback(
    async (name: string, parentId: string | null = null): Promise<Tag | null> => {
      if (!isValidTagName(name)) {
        toast.error(`标签名包含禁用字符: ${name}`);
        return null;
      }
      const existing = tags.find((t) => t.name === name && (t.parent_id ?? null) === parentId);
      if (existing) return existing;
      try {
        return await createTag.mutateAsync({
          name,
          color: DEFAULT_TAG_COLOR,
          scope: "task",
          parent_id: parentId,
        });
      } catch (e) {
        toast.error(`标签创建失败：${e}`);
        return null;
      }
    },
    [tags, createTag],
  );

  /**
   * 提交任务：统一用 `parseHashInput` 解析
   * - 支持 #xxx / A/a / 普通 title 3 种格式
   */
  const submit = async () => {
    const raw = title.trim();
    if (!raw) return;

    const { tag: tagName, parentTag, title: titleFromHash } = parseHashInput(raw);

    // 仅有 #xxx / A/a 无 title：提示用户补充
    if ((tagName || parentTag) && !titleFromHash) {
      toast.error("标签后需要任务标题（例：#标签A 任务名）");
      return;
    }

    let finalTitle: string;
    let useTagId: string | null = null;

    if (tagName) {
      finalTitle = titleFromHash!;
      // 处理 parentTag：先创建/找到一级标签
      let parentTagId: string | null = null;
      if (parentTag) {
        const parent = await findOrCreateTag(parentTag, null);
        if (!parent) return;
        parentTagId = parent.id;
      }
      // 找到/创建子标签
      const tag = await findOrCreateTag(tagName, parentTagId);
      if (!tag) return;
      useTagId = tag.id;
    } else {
      // 普通 title，无标签
      finalTitle = titleFromHash!;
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
            placeholder="添加任务，回车创建（# 选标签，A/a 创建一二级标签）…"
            className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring"
            disabled={submitting}
            data-testid="task-input"
          />
          <TagSuggestPopover
            open={popoverOpen}
            query={tagQuery}
            tags={tags}
            onSelect={handleSelectTag}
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

