/**
 * 快捷录入窗口（v2.7.7 / T-1100 第八次迭代）
 *
 * Tauri 子窗口（与主窗口分离的 webview），由全局快捷键 Alt+F 唤起。
 * 600 宽 × 高度自适应（120 ~ 600 物理像素）圆角透明窗口，参考滴答清单"快速录入"。
 *
 * **v2.7.7 关键变更**（用户反馈"上下/左右有拉动的条"）：
 * 1. **彻底禁用 webview 滚动条**（`html.quick-add-window *::-webkit-scrollbar { display: none }`）
 *    - 之前 v2.7.6 只设了 `overflow: hidden`，但 WebView2 在某些内容溢出场景仍会
 *      显示原生 webkit 滚动条（picker 列表、textarea 都可能）
 *    - 现在 picker 内部列表的滚动行为保留（鼠标滚轮可滚），但**视觉上看不到滚动条**
 * 2. **移除 textarea 的 `scrollbar-thin` 类**：WebView2 上 `scrollbar-width: thin` 不生效，
 *    改用 `overflow: hidden` 配合 autoResize 完全避免
 * 3. **card 内边距 p-3.5 → p-3**：减少 4px 上下间距，整体更紧凑
 * 4. **icon-row gap 1 → gap-0.5**：图标按钮间距更紧凑
 * 5. **picker 列表 max-h-48 → max-h-56**：让更多项目可见，减少滚动需求
 *
 * **v2.7.6 关键变更**（保留）：
 * 1. **picker 改为内联下拉**（不再使用独立 Tauri 子窗口）
 * 2. **picker 路由从 App.tsx 移除**
 * 3. **窗口初始高度 90 → 120**
 * 4. **CSS 禁用 WebView 滚动条**（v2.7.6 第一版，v2.7.7 增强）
 * 5. **匹配滴答清单参考设计**：加"添加"按钮、AI icon-only、shadow-sm
 *
 * **布局（v2.7.7）**：
 * ```
 * ┌────────────────────────────────────────────────────────┐
 * │  [textarea: 多行输入框（高度自适应）              ]  │
 * │  [                                            ]  │
 * │                                                        │
 * │  [📁] [🏷️] [🚨]                  [✨ AI] [添加]    │ ← 贴底
 * │  ┌──────────────────────────────┐                    │
 * │  │ 收件箱 / 海绵城市 / ...       │                    │ ← picker 展开
 * │  └──────────────────────────────┘                    │
 * └────────────────────────────────────────────────────────┘
 * ```
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Loader2,
  Sparkles,
  Folder,
  Tag as TagIcon,
  AlertTriangle,
  Inbox,
  Check,
  Search,
  X,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { call } from "@/lib/tauri";
import { toast } from "sonner";
import { useProjects } from "@/hooks/useProjects";
import { useTags } from "@/hooks/useTags";
import { PRIORITY_LABELS, PRIORITY_COLORS } from "@/lib/format";
import type { Task } from "@/types/task";

/** html 根元素 class（与 globals.css 中的 `quick-add-window` 对应） */
const HTML_CLASS = "quick-add-window";

/** textarea 单行高度（与 Tailwind text-sm 的 leading-6 ≈ 24px 近似） */
const TEXTAREA_LINE_HEIGHT = 22;
/** textarea 最小显示行数（v2.7.4：默认 2 行高度） */
const TEXTAREA_MIN_LINES = 2;
/** 父窗口最小高度（v2.7.6：从 90 提升到 120，避免初始内容溢出窗口） */
const WINDOW_MIN_HEIGHT = 120;
/** 父窗口最大高度（v2.7.5：让 textarea 始终撑起不被截断） */
const WINDOW_MAX_HEIGHT = 600;

/** Picker 类型（v2.7.6：内联下拉，无独立子窗口） */
type PickerType = "project" | "tag" | "priority";

/** AI 解析返回结构（与后端 `ExtractedTask` v2.7.4 对应：仅 title + description + due_date） */
interface ExtractedTask {
  title: string;
  description: string;
  due_date: string | null;
}

export function QuickAddWindow() {
  // 主输入框
  const [input, setInput] = useState("");
  // 选择状态
  const [projectId, setProjectId] = useState<string | null>(null); // null = 收件箱
  const [projectName, setProjectName] = useState<string>("收件箱");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [priority, setPriority] = useState<number | null>(null); // null = 未指定
  // 状态
  const [submitting, setSubmitting] = useState(false);
  const [parsing, setParsing] = useState(false);
  // v2.7.6：内联下拉状态（替代 picker 子窗口）
  const [activePicker, setActivePicker] = useState<PickerType | null>(null);

  // 加载项目 + 标签
  const { data: projects = [] } = useProjects(false);
  const { data: tags = [] } = useTags();

  // ref：textarea / 卡片容器 / picker 容器（用于自动调整高度 + 点击外部关闭）
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const pickerContainerRef = useRef<HTMLDivElement>(null);

  // 挂载时：加 class
  useEffect(() => {
    document.documentElement.classList.add(HTML_CLASS);
    document.body.classList.add(HTML_CLASS);
    return () => {
      document.documentElement.classList.remove(HTML_CLASS);
      document.body.classList.remove(HTML_CLASS);
    };
  }, []);

  /**
   * textarea 自动调整高度
   *
   * 逻辑：
   * 1. 先把 height 设为 'auto' 让 scrollHeight 重新计算
   * 2. 根据最少行数（MIN_LINES = 2）计算最小高度
   * 3. 应用新高度（始终撑高显示所有内容）
   * 4. 关闭 overflow-y（无滚动）
   *
   * 副作用：card 高度随之变化 → ResizeObserver 触发 → 调 `quick_add_set_height`
   */
  const autoResizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const lineCount = el.value.split("\n").length;
    const visibleLines = Math.max(lineCount, TEXTAREA_MIN_LINES);
    const padding = 16; // py-2 = 8+8
    const newHeight = visibleLines * TEXTAREA_LINE_HEIGHT + padding;
    el.style.height = `${newHeight}px`;
    el.style.overflowY = "hidden";
  }, []);

  /**
   * ResizeObserver：监听 `quick-add-card` 元素高度变化
   * → 调 `quick_add_set_height` 让父窗口自适应
   */
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const reportHeight = () => {
      const height = card.offsetHeight;
      if (height < WINDOW_MIN_HEIGHT || height > WINDOW_MAX_HEIGHT) return;
      void call("quick_add_set_height", { height: Math.round(height) }).catch(
        () => {
          // 静默失败（窗口可能已关闭）
        }
      );
    };

    // 首次 mount 时主动推一次（确保窗口初始高度与内容一致）
    reportHeight();

    const ro = new ResizeObserver(() => {
      reportHeight();
    });
    ro.observe(card);
    return () => ro.disconnect();
  }, []);

  /** 关闭快捷录入窗口 */
  const hideWindow = useCallback(async () => {
    try {
      await call("quick_add_hide");
    } catch {}
  }, []);

  /**
   * 创建任务（共用提交逻辑）
   * @param title 任务标题（已确定）
   * @param description 任务描述（保留用户原文）
   * @param extras 额外可选字段（来自 AI 解析）
   */
  const createTask = useCallback(
    async (
      title: string,
      description: string | null,
      extras?: {
        due_date?: string | null;
      }
    ): Promise<boolean> => {
      setSubmitting(true);
      try {
        await call<Task>("task_create", {
          input: {
            title,
            description,
            due_date: extras?.due_date ?? null,
            priority: priority ?? 2,
            project_id: projectId,
            tag_ids: tagIds,
            inbox: projectId === null,
          },
        });
        await hideWindow();
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        toast.error(`任务创建失败：${msg}`);
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [priority, projectId, tagIds, hideWindow]
  );

  /**
   * Enter / "添加" 提交：直接把输入框内容作为标题
   * description 始终用 input.trim()（保留用户原文）
   */
  const submitSimple = useCallback(async () => {
    const text = input.trim();
    if (!text) {
      toast.error("请先输入任务内容");
      return;
    }
    if (submitting || parsing) return;
    await createTask(text, text);
  }, [input, submitting, parsing, createTask]);

  /**
   * AI 解析按钮：调 AI 提取 title / due_date；description 保留用户原文
   */
  const submitWithAi = useCallback(async () => {
    const text = input.trim();
    if (!text) {
      toast.error("请先输入任务内容");
      return;
    }
    if (submitting || parsing) return;

    setParsing(true);
    let parsed: ExtractedTask;
    try {
      parsed = await call<ExtractedTask>("ai_extract_task", {
        input: { text },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(`AI 解析失败：${msg}，已用原文作为标题和描述`);
      parsed = {
        title: text,
        description: text,
        due_date: null,
      };
    } finally {
      setParsing(false);
    }

    if (!parsed.title || !parsed.title.trim()) {
      parsed.title = text;
    }
    const description =
      parsed.description && parsed.description.trim()
        ? parsed.description.trim()
        : text;

    await createTask(parsed.title.trim(), description, {
      due_date: parsed.due_date,
    });
  }, [input, submitting, parsing, createTask]);

  /**
   * v2.7.6 关键变更：picker 改为内联下拉
   * - 点击图标：打开/切换 picker（同一个按钮再点一次关闭）
   * - 点击外部：关闭 picker
   * - ESC 键：关闭 picker
   */
  const togglePicker = useCallback((type: PickerType) => {
    setActivePicker((prev) => (prev === type ? null : type));
  }, []);

  const closePicker = useCallback(() => {
    setActivePicker(null);
  }, []);

  // 点击 picker 外部关闭（document mousedown）
  useEffect(() => {
    if (!activePicker) return;
    const handler = (e: MouseEvent) => {
      const container = pickerContainerRef.current;
      if (container && !container.contains(e.target as Node)) {
        closePicker();
      }
    };
    // 用 mousedown 而非 click：与打开 picker 的 click 事件不冲突（picker 内的 click 不会触发 mousedown outside）
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [activePicker, closePicker]);

  /** 全局键盘监听：ESC 关闭（picker 优先，其次窗口） */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (activePicker) {
          closePicker();
        } else {
          void hideWindow();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hideWindow, activePicker, closePicker]);

  // 当前项目信息（用于图标显示 + 颜色）
  const currentProject = projectId
    ? projects.find((p) => p.id === projectId)
    : null;
  const currentProjectName =
    projectId === null ? "收件箱" : (currentProject?.name ?? projectName);
  const projectIconColor =
    projectId && currentProject?.color ? currentProject.color : undefined;

  // 第一个选中标签的颜色（用于图标显示）
  const firstSelectedTag =
    tagIds.length > 0 ? tags.find((t) => t.id === tagIds[0]) : null;
  const tagIconColor = firstSelectedTag?.color;

  // 优先级颜色（与 PRIORITY_COLORS 对应）
  const priorityIconColor =
    priority !== null ? PRIORITY_COLORS[priority] : undefined;
  // 优先级 title（hover 时显示）
  const priorityTitle =
    priority !== null
      ? PRIORITY_LABELS[priority] ?? `P${priority}`
      : "选择优先级";
  // 项目 title（hover 时显示）
  const projectTitle = currentProjectName;
  // 标签 title（hover 时显示）
  const tagTitle =
    tagNames.length === 0 ? "选择标签" : tagNames.join("、");

  // 是否显示 picker（决定 card 是否额外增加 picker 高度）
  const hasPicker = activePicker !== null;

  return (
    <div
      className="flex h-screen w-screen items-center justify-center bg-transparent p-0"
      data-testid="quick-add-root"
    >
      <div
        ref={cardRef}
        className="flex w-full flex-col gap-2 rounded-[14px] border border-border/60 bg-card p-3 shadow-sm"
        onMouseDown={(e) => e.stopPropagation()}
        data-testid="quick-add-card"
      >
        {/* 顶部：textarea 输入框 */}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            autoResizeTextarea();
          }}
          onKeyDown={(e) => {
            // Enter（不按 Shift）→ 提交；Shift+Enter → 换行
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void submitSimple();
            }
          }}
          placeholder="准备做什么"
          className={cn(
            "min-h-[60px] w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm",
            "outline-none focus:ring-1 focus:ring-ring",
            "overflow-hidden"
          )}
          disabled={submitting || parsing}
          autoFocus
          rows={2}
          data-testid="quick-add-input"
        />

        {/* 底部：3 个 icon-only 按钮（左下）+ AI 按钮（次要）+ 添加按钮（主要），mt-auto 贴底 + shrink-0 不可压缩 */}
        <div
          className="mt-auto flex shrink-0 items-center gap-0.5"
          data-testid="quick-add-icon-row"
        >
          {/* 项目选择图标 */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => togglePicker("project")}
            className="h-7 w-7"
            disabled={submitting || parsing}
            data-testid="quick-add-project-btn"
            data-selected={projectId !== null}
            data-picker-open={activePicker === "project"}
            title={projectTitle}
            aria-label={projectTitle}
          >
            {projectId === null ? (
              <Inbox className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <Folder
                className="h-3.5 w-3.5"
                style={
                  projectIconColor ? { color: projectIconColor } : undefined
                }
              />
            )}
          </Button>

          {/* 标签选择图标 */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => togglePicker("tag")}
            className="h-7 w-7"
            disabled={submitting || parsing}
            data-testid="quick-add-tag-btn"
            data-selected={tagIds.length > 0}
            data-picker-open={activePicker === "tag"}
            title={tagTitle}
            aria-label={tagTitle}
          >
            <TagIcon
              className={cn(
                "h-3.5 w-3.5",
                tagIds.length === 0 && "text-muted-foreground"
              )}
              style={tagIconColor ? { color: tagIconColor } : undefined}
            />
          </Button>

          {/* 优先级选择图标 */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => togglePicker("priority")}
            className="h-7 w-7"
            disabled={submitting || parsing}
            data-testid="quick-add-priority-btn"
            data-selected={priority !== null}
            data-picker-open={activePicker === "priority"}
            title={priorityTitle}
            aria-label={priorityTitle}
          >
            <AlertTriangle
              className={cn(
                "h-3.5 w-3.5",
                priority === null && "text-muted-foreground"
              )}
              style={
                priorityIconColor ? { color: priorityIconColor } : undefined
              }
            />
          </Button>

          {/* AI 按钮（次要）：小图标按钮 */}
          <div className="ml-auto flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={submitWithAi}
              disabled={submitting || parsing}
              className="h-7 w-7"
              data-testid="quick-add-ai-btn"
              title="AI 智能解析（仅提取标题和截止时间，保留原文作为描述）"
              aria-label="AI 智能解析"
            >
              {parsing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
            </Button>

            {/* 添加按钮（主要）：参考滴答清单 */}
            <Button
              size="sm"
              onClick={submitSimple}
              disabled={submitting || parsing}
              className={cn(
                "h-7 gap-1 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground",
                "hover:bg-primary/90"
              )}
              data-testid="quick-add-submit-btn"
              title="添加任务（Enter）"
              aria-label="添加任务"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加</span>
            </Button>
          </div>
        </div>

        {/* v2.7.6 关键变更：内联 picker 下拉（替代独立子窗口） */}
        {hasPicker && (
          <div
            ref={pickerContainerRef}
            data-testid="quick-add-picker-inline"
            data-picker-type={activePicker}
          >
            {activePicker === "project" && (
              <ProjectPickerInline
                projects={projects}
                selectedId={projectId}
                onSelect={(id, name) => {
                  setProjectId(id);
                  setProjectName(name);
                  closePicker();
                  // 选中后自动 focus 回 textarea（便于继续输入）
                  textareaRef.current?.focus();
                }}
              />
            )}
            {activePicker === "tag" && (
              <TagPickerInline
                tags={tags}
                selectedIds={tagIds}
                onConfirm={(ids, names) => {
                  setTagIds(ids);
                  setTagNames(names);
                  closePicker();
                  textareaRef.current?.focus();
                }}
              />
            )}
            {activePicker === "priority" && (
              <PriorityPickerInline
                selectedValue={priority}
                onSelect={(value) => {
                  setPriority(value);
                  closePicker();
                  textareaRef.current?.focus();
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// 内联 picker 组件（v2.7.6 新增，替代独立子窗口）
// =====================================================================

/**
 * 项目选择内联下拉
 *
 * 设计：搜索框 + 列表（高 192px 滚动），选中项右侧显示 Check 图标
 */
function ProjectPickerInline({
  projects,
  selectedId,
  onSelect,
}: {
  projects: { id: string; name: string; color: string | null }[];
  selectedId: string | null;
  onSelect: (id: string | null, name: string) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const filtered = useMemo(
    () =>
      projects.filter((p) =>
        p.name.toLowerCase().includes(keyword.toLowerCase())
      ),
    [projects, keyword]
  );

  return (
    <div
      className="flex flex-col gap-1 rounded-lg border border-border/60 bg-popover p-1 shadow-sm"
      data-testid="quick-add-picker-inline-card"
    >
      {/* 搜索框 */}
      <div className="flex items-center gap-1.5 border-b border-border/40 px-1.5 pb-1">
        <Search className="h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索项目…"
          className="h-6 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
          autoFocus
          data-testid="quick-add-picker-inline-search"
        />
      </div>

      {/* 列表：收件箱 + 项目 */}
      <div className="max-h-56 overflow-y-auto py-0.5">
        {/* 收件箱选项 */}
        <button
          type="button"
          onClick={() => onSelect(null, "收件箱")}
          className={cn(
            "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs hover:bg-secondary",
            selectedId === null && "bg-secondary"
          )}
          data-testid="quick-add-picker-inline-inbox"
        >
          <Inbox className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="flex-1">收件箱</span>
          {selectedId === null && (
            <Check className="h-3.5 w-3.5 text-primary" />
          )}
        </button>

        {filtered.length > 0 && (
          <div className="my-0.5 h-px bg-border/40" />
        )}

        {filtered.map((p) => {
          const isSelected = selectedId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p.id, p.name)}
              className={cn(
                "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-secondary",
                isSelected && "bg-secondary"
              )}
              data-testid={`quick-add-picker-inline-project-${p.id}`}
            >
              <Folder
                className="h-3.5 w-3.5"
                style={p.color ? { color: p.color } : undefined}
              />
              <span className="flex-1">{p.name}</span>
              {isSelected && (
                <Check className="h-3.5 w-3.5 text-primary" />
              )}
            </button>
          );
        })}

        {filtered.length === 0 && projects.length > 0 && (
          <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
            未找到匹配的项目
          </div>
        )}
        {projects.length === 0 && (
          <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
            暂无项目，先在「项目」中创建
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 标签选择内联下拉（多选）
 *
 * 设计：搜索框 + 列表（多选 checkbox），底部"清空/确定"操作栏
 */
function TagPickerInline({
  tags,
  selectedIds,
  onConfirm,
}: {
  tags: { id: string; name: string; color: string }[];
  selectedIds: string[];
  onConfirm: (ids: string[], names: string[]) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(selectedIds));
  const [keyword, setKeyword] = useState("");

  // 同步外部 selectedIds → 内部 selected
  useEffect(() => {
    setSelected(new Set(selectedIds));
  }, [selectedIds]);

  const filtered = useMemo(
    () =>
      tags.filter((t) =>
        t.name.toLowerCase().includes(keyword.toLowerCase())
      ),
    [tags, keyword]
  );

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleConfirm() {
    const ids = Array.from(selected);
    const names = tags.filter((t) => selected.has(t.id)).map((t) => t.name);
    onConfirm(ids, names);
  }

  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-popover p-1.5 shadow-sm"
      data-testid="quick-add-picker-inline-card"
    >
      {/* 搜索框 */}
      <div className="flex items-center gap-1.5 border-b border-border/40 px-1.5 pb-1.5">
        <Search className="h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索标签…（可多选）"
          className="h-6 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
          autoFocus
          data-testid="quick-add-picker-inline-search"
        />
      </div>

      {/* 列表 */}
      <div className="max-h-56 overflow-y-auto py-0.5">
        {tags.length === 0 ? (
          <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
            暂无标签，先在「标签」中创建
          </div>
        ) : (
          filtered.map((t) => {
            const checked = selected.has(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => toggle(t.id)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs hover:bg-secondary",
                  checked && "bg-secondary"
                )}
                data-testid={`quick-add-picker-inline-tag-${t.id}`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: t.color }}
                />
                <span className="flex-1">{t.name}</span>
                {checked && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            );
          })
        )}
        {filtered.length === 0 && tags.length > 0 && (
          <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
            未找到匹配的标签
          </div>
        )}
      </div>

      {/* 底部操作栏：清空 + 确定 */}
      <div className="flex items-center justify-between border-t border-border/40 px-1.5 pt-1">
        <span className="text-[11px] text-muted-foreground">
          {selected.size > 0 ? `已选 ${selected.size} 个` : "未选"}
        </span>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelected(new Set())}
            className="h-6 px-2 text-[11px] text-muted-foreground"
            data-testid="quick-add-picker-inline-tag-clear"
          >
            清空
          </Button>
          <Button
            size="sm"
            onClick={handleConfirm}
            className="h-6 gap-1 px-2 text-[11px]"
            data-testid="quick-add-picker-inline-tag-confirm"
          >
            <Check className="h-3 w-3" />
            确定
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * 优先级选择内联下拉
 *
 * 设计：4 个优先级 + "未指定"清除选项
 */
function PriorityPickerInline({
  selectedValue,
  onSelect,
}: {
  selectedValue: number | null;
  onSelect: (value: number | null) => void;
}) {
  const priorities = [0, 1, 2, 3];
  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-popover p-1.5 shadow-sm"
      data-testid="quick-add-picker-inline-card"
    >
      <div className="max-h-56 overflow-y-auto py-0.5">
        {priorities.map((p) => {
          const isSelected = selectedValue === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => onSelect(p)}
              className={cn(
                "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs hover:bg-secondary",
                isSelected && "bg-secondary"
              )}
              data-testid={`quick-add-picker-inline-priority-${p}`}
            >
              <AlertTriangle
                className="h-3.5 w-3.5"
                style={{ color: PRIORITY_COLORS[p] }}
              />
              <span className="flex-1">
                {PRIORITY_LABELS[p] ?? `P${p}`}
              </span>
              {isSelected && (
                <Check className="h-3.5 w-3.5 text-primary" />
              )}
            </button>
          );
        })}
        <div className="my-0.5 h-px bg-border/40" />
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={cn(
            "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs text-muted-foreground hover:bg-secondary",
            selectedValue === null && "bg-secondary"
          )}
          data-testid="quick-add-picker-inline-priority-clear"
        >
          <X className="h-3.5 w-3.5" />
          <span className="flex-1">未指定</span>
          {selectedValue === null && (
            <Check className="h-3.5 w-3.5 text-primary" />
          )}
        </button>
      </div>
    </div>
  );
}

export default QuickAddWindow;
