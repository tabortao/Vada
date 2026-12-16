/**
 * 任务输入框（v2.6.26 T-1079 第十次迭代）
 *
 * 用户需求（v2.6.26 第十次迭代）：
 * 1. 输入 `#` → 弹窗弹出，**按输入字符筛选**标签（如「#标」筛出「标签a / 标签b」）
 * 2. 点击标签 → input 末尾**追加** `#标签名` + **一个空格**（光标停在空格后）
 * 3. 直接输入 `#标签A` + Enter → 自动创建标签"标签A"（无 title 时弹 toast）
 * 4. 直接输入 `#标签A 任务测试` + Enter → 创建任务"任务测试"，标签"标签A"
 * 5. 输入 `<前文> #标签A <后文>` + Enter → 创建任务"<前文> <后文>"，标签"标签A"（文内标签）
 * 6. 输入 `<前文> #标签A` + Enter → 创建任务"<前文>"，标签"标签A"（末尾标签）
 * 7. 输入普通文字 + Enter → 创建任务（无标签）
 * 8. **弹窗选中二级标签时复用已有 child tag，不创建新一级标签**（v2.6.24 第八次重构核心）
 *    - 场景：用户有一级"A" + 二级"a"（A 的子），弹窗选 "a" → input = "#a 测试"
 *    - 旧行为：创建任务"测试" + 新的**一级**标签"a"（BUG）
 *    - 新行为：创建任务"测试" + 复用的**二级**标签"a"（A 的子）
 *    - 关键：通过 `selectedTagRef` 记住选中标签的 `parent_id`，submit 时用 parent_id 反查父标签名
 *
 * **v2.6.26 第十次迭代变更**：
 * - 取消 A/a 一级/二级标签快捷创建格式（输入 `标签A/子标签a` 会被识别为普通文本）
 *   - 原因：用户反馈二级标签不应该用 `/` 方式快捷创建（与手动管理二级标签冲突）
 *   - 二级标签应通过**标签管理面板**手动创建，或在弹窗中**选中已有二级标签**（复用 child）
 * - placeholder 由"添加任务，回车创建（# 选标签，A/a 创建一二级标签）…"改为"准备做什么？"
 *
 * 关键逻辑：
 * - `detectTagTrigger(text)` 检测行尾 `(?:\s|^)#\S*` 模式 → 弹窗
 * - 选标签 → `appendHashToTitle(title, tagName)` 把 `#tagName ` 拼到末尾（带一个空格）
 * - 提交 → `parseHashInput(text)` 解析（支持 4 种格式：#xxx / 文内 #xxx / 末尾 #xxx / 普通 title）
 *   - **不再支持 A/a 形式**（v2.6.26 第十次迭代取消）
 * - 标签不存在 → 静默创建一级标签（**不再创建二级标签**）
 * - **二级标签识别**：选标签时把 `{name, parent_id}` 存到 `selectedTagRef`，submit 时若 `parseHashInput`
 *   返回的 `tagName` 匹配 `ref.name` 且 `ref.parent_id` 非空 → 用 `parent_id` 反查父标签名补 `parentTag`
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useTags, useCreateTag } from "@/hooks/useTags";
import { useAiProcessTask } from "@/hooks/useTasks";
import { TagSuggestPopover } from "@/components/features/tasks/TagSuggestPopover";
import { detectTagTrigger, parseHashInput, isValidTagName } from "@/lib/tags";
import { todayDefaultDueDate } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { toast } from "sonner";
import type { Project } from "@/types/project";
import type { TaskInput } from "@/types/task";
import type { Tag } from "@/types/tag";

interface Props {
  projects: Project[];
  onCreate: (input: TaskInput) => Promise<void> | void;
  /**
   * v2.33.0：锁定项目 ID（项目详情页使用）
   *
   * 未选择项目时作为默认项目；AI 解析也使用该值，避免被跨项目匹配覆盖。
   */
  defaultProjectId?: string;
  /**
   * v2.37.1：隐藏项目下拉框（项目详情页内冗余），改为当前项目微标签
   */
  hideProjectSelect?: boolean;
}

const DEFAULT_TAG_COLOR = "#A7D8F0"; // macaron 首位

export function TaskInputBar({ projects, onCreate, defaultProjectId, hideProjectSelect }: Props) {
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  // v2.33.0：AI 智能解析（立即创建 + 后台解析）
  const [parsing, setParsing] = useState(false);
  const aiProcessTask = useAiProcessTask();

  // 标签选择 popover 状态
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  /**
   * T-3019 / v2.11.11：进入 Tasks / ProjectDetail 页面时自动聚焦主输入框
   * - 行为：mount 时调 `inputRef.current?.focus()`（不带选中态）
   * - 触发点：从其他页面（工作台、设置、复盘、报告）跳到 Tasks / ProjectDetail 时
   * - 用 setTimeout 0 让 Radix Select / TagSuggestPopover 初始化完成后再 focus
   *   （与 GlobalSearch L92 行为对齐）
   */
  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 0);
  }, []);
  /**
   * 标记"刚刚由弹窗选中了标签"——用于在 useEffect 中显式把光标设到末尾
   * 背景：单纯 `focus()` 在 Tauri webview / Radix Popover 关闭时偶发会让光标回到位置 0
   * 解决：`setSelectionRange(value.length, value.length)` 强制钉在末尾
   */
  const justSelectedTagRef = useRef(false);
  /**
   * v2.6.24 T-1079 第八次重构：记住"刚刚由弹窗选中的标签"完整信息（name + parent_id）
   * - **背景**：选中二级标签时 input 仅显示 `#a`（不带父级前缀），
   *   `parseHashInput` 看到 `#a` 会误判为一级标签；`findOrCreateTag("a", null)`
   *   会创建新的一级 "a"，而不是复用已有的二级 "a"
   * - **解决**：选标签时把 `{name, parent_id}` 存到 ref；submit 时若
   *   `parseHashInput` 返回的 `tagName` 与 `ref.name` 一致且 `ref.parent_id` 非空，
   *   用 `parent_id` 反查父标签名并补到 `parentTag`，让 `findOrCreateTag` 能正确定位
   * - **清除时机**：
   *   1. `handleChange` 检测到 input 中 `#xxx` 段不再匹配 `ref.name`（用户改了/删了标签段）
   *   2. `submit` 完成后清空（避免影响下一个任务）
   */
  const selectedTagRef = useRef<{ name: string; parent_id: string | null } | null>(null);

  const { data: tags = [] } = useTags();
  const createTag = useCreateTag();

  /**
   * 选中标签后（title 因 setState 变化时）把光标显式设到 value 末尾
   * - 仅当 `justSelectedTagRef.current === true` 时触发，避免误伤用户正常输入
   * - 必须在 useEffect 内（DOM 已提交），不能放在 handleSelectTag 同步代码里
   */
  useEffect(() => {
    if (!justSelectedTagRef.current) return;
    justSelectedTagRef.current = false;
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }, [title]);

  /** 输入框文字变化时，检测是否进入 `#` 触发模式（行尾 `(?:\s|^)#\S*`） */
  const handleChange = useCallback((value: string) => {
    setTitle(value);
    // v2.6.24 第八次重构：清除 selectedTagRef 当 input 中 `#xxx` 段不再匹配
    // 场景：用户先选了二级标签"a" → 继续打字 / 删除 / 改其他标签段 → ref 应失效
    // 仅当 input 中还含 `(^|\s)#<ref.name>(?=\s|$)` 段时保留 ref
    if (selectedTagRef.current) {
      const remembered = selectedTagRef.current;
      const escaped = remembered.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const hasMatchingHash = new RegExp(`(^|\\s)#${escaped}(?=\\s|$)`).test(value);
      if (!hasMatchingHash) {
        selectedTagRef.current = null;
      }
    }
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
   * 选完标签后把 `#标签名 `（带一个空格）拼接到 input 末尾
   * - 如果末尾已经有 `#xxx` 段（含独立 `#xxx` 起始）→ 替换为新标签
   * - 否则 → 追加 ` #标签名 `
   * - **末尾固定追加一个空格**（用户可立即继续输入任务名，光标停在空格后）
   *
   * 设计要点：
   * - 正则同时匹配 `xx #yyy`（行中带空格的尾部 hash 段）与 `xx#yyy` / `#yyy`（行尾直接 # 起始）
   * - 避免用户输入 `#Code` 后点击 Code 标签导致 `#Code #Code` 重复
   */
  const appendHashToTitle = useCallback((currentTitle: string, tagName: string): string => {
    // 检查末尾是否已有 `#xxx` 段（允许前导空格或行首直接 # 起始）
    // 捕获组 1：前导文本；捕获组 2：末尾的 `#xxx` 段（可能为空）
    const m = currentTitle.match(/(.*?)(\s#\S*|#\S*)?$/);
    const base = m && m[2]
      // 替换末尾的 `#xxx` 段：trim 处理 m[1] 为空时多出的前导空格
      ? (m[1] + ` #${tagName}`).trim()
      // 末尾无 `#xxx` → 追加
      : (currentTitle + ` #${tagName}`).trimEnd();
    // 末尾固定追加一个空格：用户可立即输入任务名，光标默认停在末尾（空格后）
    return base + " ";
  }, []);

  const handleSelectTag = useCallback(
    (tag: Tag) => {
      setTitle((t) => appendHashToTitle(t, tag.name));
      setPopoverOpen(false);
      setTagQuery("");
      // v2.6.24 第八次重构：记住选中标签的完整信息（含 parent_id）
      // submit 时若 tagName 匹配 ref.name 且 ref.parent_id 非空 → 复用为二级标签
      selectedTagRef.current = {
        name: tag.name,
        parent_id: tag.parent_id ?? null,
      };
      // 标记"刚选了标签"——useEffect 监听到 title 变化时把光标设到末尾
      justSelectedTagRef.current = true;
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
   * - 支持 #xxx / A/a / 文内 #xxx / 末尾 #xxx / 普通 title 5 种格式
   * - v2.6.24 第八次重构：弹窗选二级标签时，用 `selectedTagRef` 补回 parentTag
   */
  /** v2.33.0：有效项目（手动选择优先，其次页面锁定项目） */
  const effectiveProjectId = projectId || defaultProjectId || "";

  /**
   * v2.33.0：解析 `#标签` 段并找到/创建标签，返回 tag_id（无标签时返回 null）
   * 手动提交与 AI 提交共用。
   */
  const resolveTagId = async (raw: string): Promise<{ title: string; tagId: string | null } | null> => {
    const parsed = parseHashInput(raw);
    let { tag: tagName, parentTag, title: titleFromHash } = parsed;

    // v2.6.24 第八次重构：弹窗选二级标签时，input 仅显示 `#a`（不带父级前缀），
    // 用 selectedTagRef 里的 parent_id 反查父标签名并补到 parentTag
    if (tagName && selectedTagRef.current) {
      const remembered = selectedTagRef.current;
      if (remembered.name === tagName && remembered.parent_id) {
        const parent = tags.find((t) => t.id === remembered.parent_id);
        if (parent) {
          parentTag = parent.name;
        }
      }
    }
    selectedTagRef.current = null;

    if (tagName && !titleFromHash) {
      toast.error("标签后需要任务标题（例：#标签A 任务名）");
      return null;
    }

    if (!tagName) {
      return { title: titleFromHash ?? raw, tagId: null };
    }

    let parentTagId: string | null = null;
    if (parentTag) {
      const parent = await findOrCreateTag(parentTag, null);
      if (!parent) return null;
      parentTagId = parent.id;
    }
    const tag = await findOrCreateTag(tagName, parentTagId);
    if (!tag) return null;
    return { title: titleFromHash!, tagId: tag.id };
  };

  const submit = async () => {
    const raw = title.trim();
    if (!raw) return;

    const resolved = await resolveTagId(raw);
    if (!resolved) return;
    const { title: finalTitle, tagId: useTagId } = resolved;

    if (!finalTitle) {
      toast.error("任务标题不能为空");
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        title: finalTitle,
        project_id: effectiveProjectId || null,
        priority: 2,
        // v2.33.0：默认截止时间 = 当天 18:00
        due_date: todayDefaultDueDate(),
        inbox: !effectiveProjectId,
        tag_ids: useTagId ? [useTagId] : undefined,
      });
      setTitle("");
    } finally {
      setSubmitting(false);
    }
  };

  /**
   * v2.33.0：AI 智能解析创建任务
   *
   * 点击 AI 图标或 Ctrl+Enter 触发：
   * 1. 解析 `#标签` 段（保持与手动提交一致）
   * 2. 调 `quick_add_ai_process`：后端立即创建任务，后台 AI 判断项目 / 时间并建提前提醒
   * 3. 成功后清空输入框（任务列表通过 `task:updated` / mutation 失效刷新）
   */
  const submitWithAi = async () => {
    const raw = title.trim();
    if (!raw) return;
    if (submitting || parsing) return;

    const resolved = await resolveTagId(raw);
    if (!resolved) return;
    const { tagId: useTagId } = resolved;

    setParsing(true);
    try {
      await aiProcessTask.mutateAsync({
        text: raw,
        project_id: effectiveProjectId || null,
        priority: 2,
        tag_ids: useTagId ? [useTagId] : [],
      });
      setTitle("");
      toast.success("AI 正在解析任务…");
    } catch (e) {
      toast.error(`AI 处理失败：${errorMessage(e)}`);
    } finally {
      setParsing(false);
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
                // v2.33.0：Ctrl+Enter / Cmd+Enter → AI 智能解析创建
                if (e.ctrlKey || e.metaKey) {
                  void submitWithAi();
                } else {
                  void submit();
                }
              } else if (e.key === "Escape" && popoverOpen) {
                e.preventDefault();
                setPopoverOpen(false);
                setTagQuery("");
              }
            }}
            placeholder="准备做什么？"
            className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring"
            disabled={submitting || parsing}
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
        {hideProjectSelect ? (
          // v2.37.1：项目详情内不再显示「选择项目」下拉，避免冗余操作
          <span
            className="flex h-9 max-w-[160px] items-center gap-1 rounded-md border border-primary/20 bg-primary/5 px-2 text-[11px] text-primary"
            data-testid="task-input-project-chip"
          >
            <span className="truncate">{projects[0]?.name ?? "当前项目"}</span>
          </span>
        ) : (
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
        )}
        {/* v2.33.0：AI 智能解析按钮（仅图标，位于「添加」左侧） */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void submitWithAi()}
          disabled={!title.trim() || submitting || parsing}
          title="AI 智能解析（Ctrl+Enter）"
          aria-label="AI 智能解析"
          data-testid="task-input-ai"
        >
          {parsing ? (
            <Loader2 className="h-4 w-4 animate-spin text-yellow-500" />
          ) : (
            <Sparkles className="h-4 w-4 text-yellow-500" />
          )}
        </Button>
        <Button
          onClick={submit}
          disabled={!title.trim() || submitting || parsing}
          data-testid="task-input-submit"
        >
          <Plus className="mr-1 h-4 w-4" />
          添加
        </Button>
      </div>
    </div>
  );
}

