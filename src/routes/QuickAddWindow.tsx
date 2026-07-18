/**
 * 快捷录入窗口（v2.7.9 / T-1100 第十次迭代）
 *
 * Tauri 子窗口（与主窗口分离的 webview），由全局快捷键 Alt+F 唤起。
 * 600 宽 × 高度自适应（120 ~ 600 物理像素）圆角透明窗口，参考滴答清单"快速录入"。
 *
 * **v2.7.9 关键变更**（用户反馈"打开窗口焦点 + 优先级图标 + 美化"）：
 * 1. **自动聚焦输入框**
 *    - 挂载时强制调用 `textareaRef.current?.focus()`（不仅靠 `autoFocus` 属性，
 *      因 WebView2 在子窗口首次渲染时 `autoFocus` 偶发不生效）
 *    - 用户在主窗口复制文字后按 Alt+F 唤起 → 光标已在输入框中 → 直接键入 / 粘贴
 * 2. **优先级图标改用 `Flag`（与主窗口 TaskItem 一致）**
 *    - 之前：黄色 `AlertTriangle`，与主窗口 `Flag` 不统一
 *    - 现在：`Flag`（小红旗），颜色仍按 PRIORITY_COLORS 区分
 * 3. **默认优先级 = P2 中**（与 TaskFormDialog / TaskInputBar 一致）
 *    - 之前：`useState<number | null>(null)`（未指定）
 *    - 现在：`useState<number>(2)`，P2 紫色
 *    - 提交时直接用 `priority`（不再 `?? 2`）
 * 4. **输入框美化**
 *    - 取消底纹：`bg-transparent`（与窗口背景一致）
 *    - 取消范围线：`border-0 focus:ring-0 focus:outline-none`
 *    - 中文字体放大：`text-base` → `text-[15px]`，更易读
 *    - 内边距增加：`px-3 py-2` → `px-2 py-2.5`
 * 5. **底部按钮放大**
 *    - icon 按钮：`h-7 w-7` → `h-9 w-9`，图标 `h-3.5 w-3.5` → `h-5 w-5`
 *    - 添加按钮：`h-7 text-xs px-3` → `h-9 text-sm px-4`，图标同步放大
 *    - icon-row gap：`gap-0.5` → `gap-1`，更宽松不显拥挤
 *
 * **v2.7.8 关键变更**（保留）：标签 picker 树形 + AI 立即关闭后台处理
 *
 * **布局（v2.7.9）**：
 * ```
 * ┌────────────────────────────────────────────────────────┐
 * │  [textarea: 多行输入框（无边框/无底纹，中文字体放大）] │
 * │  [                                            ]  │
 * │                                                        │
 * │  [📁] [🏷️] [🚩]                       [✨ AI] [添加]  │ ← 贴底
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
  Flag, // v2.7.9：优先级图标改用 Flag（与主窗口 TaskItem 一致）
  Inbox,
  Check,
  Search,
  Plus,
  CornerDownRight,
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

/**
 * v2.7.8 quick_add_ai_process 返回结果
 *
 * 立即创建任务 → 后台 AI 解析 → 后台更新任务
 * 前端不再需要解析后的字段（直接关闭窗口，由主窗口的 `task:updated` 事件刷新）
 */
interface AiProcessResult {
  task_id: string;
  ai_dispatched: boolean;
}

export function QuickAddWindow() {
  // 主输入框
  const [input, setInput] = useState("");
  // 选择状态
  const [projectId, setProjectId] = useState<string | null>(null); // null = 收件箱
  const [projectName, setProjectName] = useState<string>("收件箱");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [tagNames, setTagNames] = useState<string[]>([]);
  // v2.7.9：默认优先级 = P2 中（紫色），与 TaskFormDialog / TaskInputBar 一致
  // 之前：null（未指定），提交时才用 ?? 2 兜底；现在：直接默认 2，UI 一目了然
  const [priority, setPriority] = useState<number>(2);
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

  // v2.7.9：挂载时强制 focus 输入框（用户需求：Alt+F 唤起后光标已在输入框中）
  // 不仅靠 autoFocus 属性，因为 WebView2 在子窗口首次渲染时 autoFocus 偶发不生效
  // - 使用 rAF 等待 textarea 真正挂载到 DOM 后再 focus
  // - 多次 focus 防御：50ms 后再 focus 一次（防止子窗口被拉起/动画过程焦点丢失）
  useEffect(() => {
    const focusInput = () => textareaRef.current?.focus();
    const raf = requestAnimationFrame(focusInput);
    const timer = window.setTimeout(focusInput, 50);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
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
            // v2.7.9：priority 已有默认值（2=P2 中），直接传
            priority,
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
   * v2.7.8 关键变更：AI 按钮点击后立即关闭窗口，后台异步处理
   *
   * 之前（v2.7.7）：调 `ai_extract_task` 同步等 2-5 秒，窗口卡住
   * 现在（v2.7.8）：
   *   1. 调 `quick_add_ai_process` → 后端立即创建任务（title/description = 原文）
   *   2. 后端 emit `task:updated` → 主窗口立即看到新任务（"等半天才出来"修复）
   *   3. 后端返回 task_id → 前端立即关闭窗口（无 2-5s 等待）
   *   4. 后端后台 spawn 异步任务：调 AI 解析 → 时间逻辑 → 更新任务 → 再次 emit `task:updated`
   *
   * 错误处理：若 quick_add_ai_process 失败 → toast 提示，窗口不关闭（用户可重试）
   */
  const submitWithAi = useCallback(async () => {
    const text = input.trim();
    if (!text) {
      toast.error("请先输入任务内容");
      return;
    }
    if (submitting || parsing) return;

    setParsing(true);
    try {
      await call<AiProcessResult>("quick_add_ai_process", {
        input: {
          text,
          project_id: projectId,
          // v2.7.9：priority 已有默认值（2=P2 中），直接传
          priority,
          tag_ids: tagIds,
        },
      });
      // 立即关闭窗口（不等待 AI 响应）
      await hideWindow();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(`AI 处理失败：${msg}`);
    } finally {
      setParsing(false);
    }
  }, [input, submitting, parsing, projectId, priority, tagIds, hideWindow]);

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

  // v2.7.9：priority 永远有值（默认 2），不再需要 null 兜底
  const priorityIconColor = PRIORITY_COLORS[priority];
  // 优先级 title（hover 时显示）
  const priorityTitle = PRIORITY_LABELS[priority] ?? `P${priority}`;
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
        {/* 顶部：textarea 输入框（v2.7.9 美化：取消底纹/范围线 + 中文字体放大） */}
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
            // v2.7.9 美化：透明底（与窗口同色）+ 无边框 + 中文字体 15px（略大于 text-base 14px）
            "min-h-[72px] w-full resize-none rounded-md border-0 bg-transparent px-2 py-2.5 text-[15px] leading-relaxed",
            "outline-none focus:ring-0 focus:outline-none focus-visible:ring-0",
            "placeholder:text-muted-foreground/70",
            "overflow-hidden"
          )}
          disabled={submitting || parsing}
          autoFocus
          rows={2}
          data-testid="quick-add-input"
        />

        {/* 底部：3 个 icon-only 按钮（左下）+ AI 按钮（次要）+ 添加按钮（主要），mt-auto 贴底 + shrink-0 不可压缩 */}
        {/* v2.7.9：gap 0.5 → gap-1，icon 按钮 h-7 → h-9，图标 h-3.5 → h-5，整体更宽松易点 */}
        <div
          className="mt-auto flex shrink-0 items-center gap-1"
          data-testid="quick-add-icon-row"
        >
          {/* 项目选择图标 */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => togglePicker("project")}
            // v2.7.9：h-7 w-7 → h-9 w-9（按钮放大）
            className="h-9 w-9"
            disabled={submitting || parsing}
            data-testid="quick-add-project-btn"
            data-selected={projectId !== null}
            data-picker-open={activePicker === "project"}
            title={projectTitle}
            aria-label={projectTitle}
          >
            {projectId === null ? (
              // v2.7.9：图标 h-3.5 w-3.5 → h-5 w-5
              <Inbox className="h-5 w-5 text-muted-foreground" />
            ) : (
              <Folder
                className="h-5 w-5"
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
            // v2.7.9：h-7 w-7 → h-9 w-9（按钮放大）
            className="h-9 w-9"
            disabled={submitting || parsing}
            data-testid="quick-add-tag-btn"
            data-selected={tagIds.length > 0}
            data-picker-open={activePicker === "tag"}
            title={tagTitle}
            aria-label={tagTitle}
          >
            <TagIcon
              // v2.7.9：图标 h-3.5 w-3.5 → h-5 w-5
              className={cn(
                "h-5 w-5",
                tagIds.length === 0 && "text-muted-foreground"
              )}
              style={tagIconColor ? { color: tagIconColor } : undefined}
            />
          </Button>

          {/* 优先级选择图标（v2.7.9：图标 AlertTriangle → Flag 与主窗口一致） */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => togglePicker("priority")}
            // v2.7.9：h-7 w-7 → h-9 w-9（按钮放大）
            className="h-9 w-9"
            disabled={submitting || parsing}
            data-testid="quick-add-priority-btn"
            // v2.7.9：priority 永远有值 → 永远 data-selected="true"
            data-selected={true}
            data-picker-open={activePicker === "priority"}
            title={priorityTitle}
            aria-label={priorityTitle}
          >
            {/* v2.7.9：AlertTriangle → Flag（小红旗），与主窗口 TaskItem 一致 */}
            <Flag
              // v2.7.9：图标 h-3.5 w-3.5 → h-5 w-5
              className="h-5 w-5"
              style={{ color: priorityIconColor }}
              fill={priorityIconColor}
            />
          </Button>

          {/* AI 按钮（次要）：小图标按钮（v2.7.9 同步放大） */}
          <div className="ml-auto flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={submitWithAi}
              disabled={submitting || parsing}
              // v2.7.9：h-7 w-7 → h-9 w-9（按钮放大）
              className="h-9 w-9"
              data-testid="quick-add-ai-btn"
              title="AI 智能解析"
              aria-label="AI 智能解析"
            >
              {parsing ? (
                // v2.7.9：图标 h-3.5 w-3.5 → h-5 w-5
                // v2.7.10：AI 操作中加 text-yellow-500（视觉醒目）
                <Loader2 className="h-5 w-5 animate-spin text-yellow-500" />
              ) : (
                // v2.7.10：AI 智能解析图标改黄色（text-yellow-500）
                <Sparkles className="h-5 w-5 text-yellow-500" />
              )}
            </Button>

            {/* 添加按钮（主要）：参考滴答清单（v2.7.9 同步放大） */}
            <Button
              size="sm"
              onClick={submitSimple}
              disabled={submitting || parsing}
              className={cn(
                // v2.7.9：h-7 text-xs px-3 → h-9 text-sm px-4（按钮放大 + 字号放大）
                "h-9 gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground",
                "hover:bg-primary/90"
              )}
              data-testid="quick-add-submit-btn"
              title="添加任务（Enter）"
              aria-label="添加任务"
            >
              {/* v2.7.9：图标 h-3.5 w-3.5 → h-5 w-5 */}
              <Plus className="h-5 w-5" />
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
                tags={tags as { id: string; name: string; color: string; parent_id?: string | null }[]}
                selectedId={tagIds[0] ?? null}
                onSelect={(id) => {
                  // v2.7.8：单选模式，tagIds 永远只有 0 或 1 个
                  setTagIds(id ? [id] : []);
                  setTagNames(
                    id
                      ? [
                          tags.find((t) => t.id === id)?.name ??
                            "",
                        ]
                      : []
                  );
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
 * 标签选择内联下拉（v2.7.8 / 单选 + 树形 + 点击即确定）
 *
 * 设计：
 * - 树形展示：一级标签 + 缩进的二级标签
 * - **点击任一标签即选中并关闭下拉**（v2.7.8 用户需求"用户点击标签后，就确定了"）
 * - 单选：每次只选一个标签（v2.7.8 简化：多选/清空/确定按钮全部移除）
 * - 选中态：当前已选标签在树中以 Check 图标 + bg-secondary 高亮
 *
 * 数据结构：
 * - `tags` 是扁平列表（来自 useTags()），含 parent_id 区分一级/二级
 * - 内部按 `buildTagTree` 构树（一级 → children = 二级）
 * - 搜索时同时匹配一级和二级
 */
function TagPickerInline({
  tags,
  selectedId,
  onSelect,
}: {
  tags: { id: string; name: string; color: string; parent_id?: string | null }[];
  /** v2.7.8：单选，仅 1 个 tagId（null = 未选） */
  selectedId: string | null;
  /** v2.7.8：点击即调用该回调，参数是新的 selectedId（再次点击同一项 = 取消） */
  onSelect: (id: string | null) => void;
}) {
  const [keyword, setKeyword] = useState("");

  // 构建树形结构（一级 + children）
  const tree = useMemo(() => {
    // 1. 一级标签
    const roots = tags.filter((t) => !t.parent_id);
    // 2. 每个 root 的 children
    return roots
      .map((root) => ({
        ...root,
        children: tags
          .filter((t) => t.parent_id === root.id)
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tags]);

  // 过滤：一级或任一二级匹配关键词
  const filtered = useMemo(() => {
    if (!keyword.trim()) return tree;
    const k = keyword.toLowerCase();
    return tree
      .map((node) => ({
        ...node,
        children: node.children.filter((c) =>
          c.name.toLowerCase().includes(k)
        ),
      }))
      .filter(
        (node) =>
          node.name.toLowerCase().includes(k) || node.children.length > 0
      );
  }, [tree, keyword]);

  /**
   * 点击标签：选中并关闭下拉
   * 再次点击同一项 = 取消选中（v2.7.8 简化）
   */
  function handleSelect(id: string) {
    onSelect(selectedId === id ? null : id);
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
          placeholder="搜索标签…"
          className="h-6 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
          autoFocus
          data-testid="quick-add-picker-inline-search"
        />
      </div>

      {/* 列表：树形（一级 + 缩进的二级） */}
      <div className="max-h-56 overflow-y-auto py-0.5">
        {tags.length === 0 ? (
          <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
            暂无标签，先在「标签」中创建
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
            未找到匹配的标签
          </div>
        ) : (
          filtered.map((root) => {
            const rootSelected = selectedId === root.id;
            return (
              <div key={root.id} className="flex flex-col">
                {/* 一级标签 */}
                <button
                  type="button"
                  onClick={() => handleSelect(root.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs hover:bg-secondary",
                    rootSelected && "bg-secondary"
                  )}
                  data-testid={`quick-add-picker-inline-tag-${root.id}`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: root.color }}
                  />
                  <span className="flex-1 font-medium">{root.name}</span>
                  {rootSelected && (
                    <Check className="h-3.5 w-3.5 text-primary" />
                  )}
                </button>

                {/* 二级标签（缩进 + 浅色前缀） */}
                {root.children.length > 0 && (
                  <div className="ml-3 flex flex-col border-l border-border/40 pl-2">
                    {root.children.map((child) => {
                      const childSelected = selectedId === child.id;
                      return (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => handleSelect(child.id)}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs hover:bg-secondary",
                            childSelected && "bg-secondary"
                          )}
                          data-testid={`quick-add-picker-inline-tag-${child.id}`}
                        >
                          <CornerDownRight className="h-3 w-3 text-muted-foreground/60" />
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ background: child.color }}
                          />
                          <span className="flex-1 text-muted-foreground">
                            {child.name}
                          </span>
                          {childSelected && (
                            <Check className="h-3.5 w-3.5 text-primary" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/**
 * 优先级选择内联下拉（v2.7.9 重构）
 *
 * 设计：
 * - 4 个优先级（P0 紧急 / P1 高 / P2 中 / P3 低）
 * - 顺序：与主窗口 TaskItem / TaskFormDialog / TaskInputBar 一致
 * - 默认选中：P2 中（与外部状态保持一致）
 * - 图标：每项用「小圆点 + 文字」展示（清晰区分 4 档优先级颜色）
 * - 移除「未指定」按钮：v2.7.9 起 priority 永远有默认值（2=P2 中）
 *   - 之前：picker 底部有「未指定」按钮可清空优先级 → 现不再需要
 *   - 移除后：picker 更简洁，4 项一目了然
 */
function PriorityPickerInline({
  selectedValue,
  onSelect,
}: {
  /** v2.7.9：必填（默认 P2 中），移除 null 兜底 */
  selectedValue: number;
  /** v2.7.9：必填（number），移除 null 选项 */
  onSelect: (value: number) => void;
}) {
  // 顺序：P0 → P1 → P2 → P3（与主窗口完全一致）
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
              {/* v2.7.9：圆点 + 文字，比 AlertTriangle 更易区分 4 档颜色 */}
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: PRIORITY_COLORS[p] }}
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
      </div>
    </div>
  );
}

export default QuickAddWindow;
