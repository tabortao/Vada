﻿﻿/**
 * TaskContextMenu 组件
 *
 * 任务右键菜单。
 *
 * 历史：
 * - v2.6.11：用 Radix `DropdownMenu` + `DropdownMenuSub` 替代 v2.6.10 及之前 `TaskItem`
 *   自绘的 hover 子菜单。Radix Sub 内部用 floating-ui 处理 hover 进入 / 离开 / 定位，
 *   彻底解决「鼠标还未移到子菜单，子菜单就消失」的 race condition（T-1058）。
 * - v2.14.0（T-3050）：新增 4 个常用功能子菜单（学习滴答清单桌面端任务右键菜单）：
 *   1. **提醒** — 单击触发 `onSetReminder` → TaskItem 内部打开 ReminderDialog
 *   2. **优先级 ▸** — 4 色旗子 P0 紧急 / P1 高 / P2 中 / P3 低 + 当前 priority 加勾
 *   3. **标签 ▸** — 按 `buildTagTree` 一级+二级分组 + 已选 tag 加勾 + "清除全部"
 *   4. **开始专注 ▸** — 番茄钟 / 自由计时；`task.status=done/cancelled` 时整组不渲染
 * - v2.19.0：新增 **状态 ▸** 子菜单（位于「优先级」与「标签」之间），列出 task_statuses
 *   字典所有状态，当前状态加勾；调用方下沉 `onSetStatus` + `statusOptions` props。
 *
 * 设计要点（v2.14.0）：
 * - **4 个新 callback 全部下沉到叶子节点**（TaskItem / KanbanCard）：
 *   TaskContextMenu 保持"纯 UI 组件"原则（连 `useUpdateTask` 都不调用），
 *   便于单测。
 * - **菜单顺序**：「高频 4 项（编辑/复制/置顶/移动）→ 分割线 → 4 个新功能 → 分割线 → 删除」
 *   鼠标移动距离短 + 视觉分组 + 危险操作（删除）远离其他操作。
 * - **`isFocusable` 条件渲染**：「开始专注」子菜单对 done/cancelled 任务无意义，
 *   整组隐藏而非 disabled（参考 滴答清单 桌面端设计）。
 *
 * 复用场景：
 * - 任务台-列表（`TaskItem`）— props 与 `task` 行绑定
 * - 任务台-看板（`KanbanCard`）— props 与 `task` 卡片绑定
 * - 任务台-项目 Tab（`ProjectView`）— 内部仍用 `TaskItem` 间接复用
 * - 项目-任务（`ProjectDetail`）— 内部用 `TaskItem` 间接复用
 */
import { useState, useCallback, useMemo } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Pencil,
  Copy,
  Pin,
  ArrowRightLeft,
  Trash2,
  Inbox as InboxIcon,
  Bell,
  Flag,
  Tag as TagIcon,
  Timer,
  Hourglass,
  Check,
  CircleDot,
} from "lucide-react";
import { toast } from "sonner";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";
import { PRIORITY_LABELS, PRIORITY_COLORS } from "@/lib/format";
import { buildTagTree, type TagNode } from "@/lib/tags";
// v2.19.0：状态子菜单选项类型（由调用方 useTaskStatusOptions 传入，保持纯 UI 原则）
import type { TaskStatusOption } from "@/hooks/useTaskStatuses";
// v2.25.1 / T-3086：智能翻转（视口底部防遮挡）— 抽出到纯函数 lib 便于单测
import { computeMenuTop } from "@/lib/contextMenuPosition";
import { cn } from "@/lib/cn";

interface Props {
  task: Task;
  projects: Project[];
  /**
   * 标签全量列表（用于「标签」子菜单按 buildTagTree 分组）
   * v2.14.0：改为可选（不传时「标签」子菜单显示"暂无标签"）
   */
  tags?: Tag[];
  /** 触发右键菜单的子节点（一般是任务行 / 卡片） */
  children: React.ReactNode;
  /**
   * 触发区域（包裹 children 的 span）额外 class。
   * v2.30.7：时间轴行用它把「整行边框 / last:border-b-0」挂到包裹层上
   * （包裹层是滚动画布的直接子元素，:last-child 才能正确命中最后一行）。
   */
  className?: string;
  // === 既有回调（v2.6.11） ===
  /** 编辑回调：点击「编辑」触发 */
  onEdit: () => void;
  /** 置顶回调：点击「置顶 / 取消置顶」触发（切换 is_favorite） */
  onPin: () => void;
  /** 移动回调：点击「移动 → 项目」触发，projectId=null 表示收件箱 */
  onMove: (projectId: string | null) => void;
  /** 删除回调：点击「删除」触发 */
  onDelete: () => void;
  // === v2.14.0 新增 4 个回调（T-3050） ===
  /** 提醒回调：点击「提醒」触发 → 由 TaskItem/KanbanCard 打开 ReminderDialog */
  onSetReminder: () => void;
  /**
   * 优先级回调：点击「优先级 ▸ Px」触发
   * @param priority 0=P0 紧急 / 1=P1 高 / 2=P2 中 / 3=P3 低
   */
  onSetPriority: (priority: number) => void;
  /**
   * 标签回调：点击「标签 ▸ X」或「清除全部」触发
   * @param tagIds 覆盖式更新（不是 toggle）；调用方负责计算新数组
   */
  onSetTags: (tagIds: string[]) => void;
  /**
   * 启动专注回调：点击「开始专注 ▸ 番茄钟/自由计时」触发
   * @param mode "pomodoro" 25min 倒计时 / "free" 正计时
   */
  onStartFocus: (mode: "pomodoro" | "free") => void;
  // === v2.19.0 新增：状态子菜单（T-3050 系列延续） ===
  /**
   * 状态选项（由调用方 useTaskStatusOptions() 传入）。
   * 不传或空数组 → 「状态 ▸」子菜单不渲染。
   */
  statusOptions?: TaskStatusOption[];
  /**
   * 状态切换回调：点击「状态 ▸ X」触发
   * @param status 状态 value（如 "todo" / "doing" / "done" / "cancelled"）
   */
  onSetStatus?: (status: string) => void;
}

/**
 * 任务右键菜单。
 *
 * - 鼠标右键 `children` 时弹出（Radix DropdownMenu 在自定义 onContextMenu 触发）
 * - 关闭策略：点击菜单项 / Esc / 点击菜单外
 */
export function TaskContextMenu({
  task,
  projects,
  tags,
  children,
  className,
  onEdit,
  onPin,
  onMove,
  onDelete,
  onSetReminder,
  onSetPriority,
  onSetTags,
  onStartFocus,
  statusOptions,
  onSetStatus,
}: Props) {
  // 右键位置 + open 状态
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  // children 上的右键 → 计算位置 + 打开菜单
  // v2.25.1 / T-3086：使用 computeMenuTop 智能翻转，避免视口底部遮挡
  // - 鼠标下方空间 ≥ 菜单高度 → 向下展开（top = clientY）
  // - 鼠标下方空间 < 菜单高度 → 向上翻转（top = clientY - menuHeight）
  // - 翻转后 top < 0 → 截断到 0（避免顶部遮挡）
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPos({
      x: e.clientX,
      y: computeMenuTop(e.clientY),
    });
    setOpen(true);
  }, []);

  /** 复制任务名 + 描述到剪贴板 */
  const handleCopy = useCallback(async () => {
    const text = [task.title, task.description].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制到剪贴板");
    } catch {
      // 降级：fallback 到 execCommand（SSR / 旧浏览器兜底）
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      toast.success("已复制到剪贴板");
    }
    setOpen(false);
  }, [task.title, task.description]);

  /** 移动目标点击：执行回调 + 关闭菜单 */
  const handleMoveTo = useCallback(
    (projectId: string | null) => {
      onMove(projectId);
      setOpen(false);
    },
    [onMove],
  );

  // v2.14.0：标签树（一级 + 二级分组）+ 当前选中集合
  const tagTree = useMemo<TagNode[]>(() => buildTagTree(tags ?? []), [tags]);
  const selectedTagIds = useMemo(
    () => new Set(task.tag_ids),
    [task.tag_ids],
  );

  /**
   * 点击标签：切换选中（已选则移除，未选则追加）
   * 注意：菜单不自动关闭 —— 用户可能想连续选多个 tag。
   * 与"优先级" / "开始专注" 的"点击即关"行为不同。
   */
  const handleToggleTag = useCallback(
    (tagId: string) => {
      const next = selectedTagIds.has(tagId)
        ? task.tag_ids.filter((id) => id !== tagId)
        : [...task.tag_ids, tagId];
      onSetTags(next);
    },
    [task.tag_ids, selectedTagIds, onSetTags],
  );

  /** 清除全部标签 */
  const handleClearTags = useCallback(() => {
    onSetTags([]);
    setOpen(false);
  }, [onSetTags]);

  // v2.14.0：已完成/已取消任务不显示「开始专注」子菜单
  // 不用 statusMap 字典（依赖外部），task.status 字符串即可
  // 与 TaskDetailPanel.FocusLauncher 当前策略不同：右键菜单倾向"业务正确性"
  const isFocusable = task.status !== "done" && task.status !== "cancelled";

  // 优先级项数组：0..3
  const priorityOptions = [0, 1, 2, 3] as const;

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setPos(null);
      }}
    >
      {/* 用一个无渲染的 span 接管 onContextMenu；不阻止 children 自有事件 */}
      <span
        onContextMenu={handleContextMenu}
        className={cn("block", className)}
        data-testid="task-context-trigger"
      >
        {children}
      </span>
      <DropdownMenuContent
        // 右键位置：把 Radix Content 钉在鼠标位置
        // sideOffset=0：菜单左上角就是鼠标坐标
        sideOffset={0}
        align="start"
        style={pos ? { left: pos.x, top: pos.y, position: "fixed" } : undefined}
        data-testid="task-context-menu"
        className="min-w-[200px]"
      >
        {/* === 既有 4 项（v2.6.11） === */}
        <DropdownMenuItem
          onSelect={() => {
            onEdit();
            setOpen(false);
          }}
        >
          <Pencil className="h-4 w-4" />
          编辑
        </DropdownMenuItem>

        <DropdownMenuItem onSelect={handleCopy}>
          <Copy className="h-4 w-4" />
          复制
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() => {
            onPin();
            setOpen(false);
          }}
        >
          <Pin className="h-4 w-4" />
          {task.is_favorite ? "取消置顶" : "置顶"}
        </DropdownMenuItem>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger data-testid="task-context-move">
            <ArrowRightLeft className="h-4 w-4" />
            移动
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent sideOffset={2}>
            <DropdownMenuItem onSelect={() => handleMoveTo(null)}>
              <InboxIcon className="h-4 w-4" />
              收件箱
            </DropdownMenuItem>
            {projects.length > 0 && <DropdownMenuSeparator />}
            {projects.map((p) => (
              <DropdownMenuItem
                key={p.id}
                onSelect={() => handleMoveTo(p.id)}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: p.color ?? "#5B5BD6" }}
                />
                {p.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {/* === v2.14.0 新增 4 项（T-3050） === */}
        <DropdownMenuSeparator />

        {/* 提醒 */}
        <DropdownMenuItem
          onSelect={() => {
            onSetReminder();
            setOpen(false);
          }}
          data-testid="task-context-reminder"
        >
          <Bell className="h-4 w-4" />
          提醒
        </DropdownMenuItem>

        {/* 优先级 ▸ */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger data-testid="task-context-priority">
            <Flag className="h-4 w-4" />
            优先级
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent sideOffset={2}>
            {priorityOptions.map((p) => {
              const selected = task.priority === p;
              return (
                <DropdownMenuItem
                  key={p}
                  onSelect={() => {
                    onSetPriority(p);
                    setOpen(false);
                  }}
                  data-testid={`task-context-priority-${p}`}
                >
                  <Flag
                    className="h-4 w-4"
                    fill={selected ? PRIORITY_COLORS[p] : "transparent"}
                    color={PRIORITY_COLORS[p]}
                  />
                  <span className="flex-1">{PRIORITY_LABELS[p]}</span>
                  {selected && <Check className="h-4 w-4 text-primary" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {/* 状态 ▸（v2.19.0）— 仅在传入 statusOptions + onSetStatus 时渲染 */}
        {onSetStatus && statusOptions && statusOptions.length > 0 && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger data-testid="task-context-status">
              <CircleDot className="h-4 w-4" />
              状态
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent sideOffset={2}>
              {statusOptions.map((s) => {
                const selected = task.status === s.value;
                return (
                  <DropdownMenuItem
                    key={s.value}
                    onSelect={() => {
                      onSetStatus(s.value);
                      setOpen(false);
                    }}
                    data-testid={`task-context-status-${s.value}`}
                  >
                    {s.icon && !s.icon.startsWith("lucide:") ? (
                      <span className="text-sm leading-none">{s.icon}</span>
                    ) : (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: s.color }}
                      />
                    )}
                    <span className="flex-1">{s.label}</span>
                    {selected && <Check className="h-4 w-4 text-primary" />}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}

        {/* 标签 ▸ */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger data-testid="task-context-tags">
            <TagIcon className="h-4 w-4" />
            标签
            {task.tag_ids.length > 0 && (
              <span
                className="ml-auto rounded bg-secondary px-1.5 text-[10px] tabular-nums text-muted-foreground"
                data-testid="task-context-tags-count"
              >
                {task.tag_ids.length}
              </span>
            )}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent sideOffset={2} className="min-w-[180px]">
            {tagTree.length === 0 ? (
              <div
                className="px-2 py-1.5 text-xs text-muted-foreground"
                data-testid="task-context-tags-empty"
              >
                暂无标签
              </div>
            ) : (
              <>
                {/* 清除全部（顶部） */}
                {task.tag_ids.length > 0 && (
                  <>
                    <DropdownMenuItem
                      onSelect={handleClearTags}
                      className="text-muted-foreground"
                      data-testid="task-context-tags-clear"
                    >
                      清除全部
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                {tagTree.map((root) => (
                  <TagRootSub
                    key={root.id}
                    root={root}
                    selectedTagIds={selectedTagIds}
                    onToggleTag={handleToggleTag}
                  />
                ))}
              </>
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {/* 开始专注 ▸（仅 active 状态任务可见） */}
        {isFocusable && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger data-testid="task-context-focus">
              <Timer className="h-4 w-4" />
              开始专注
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent sideOffset={2}>
              <DropdownMenuItem
                onSelect={() => {
                  onStartFocus("pomodoro");
                  setOpen(false);
                }}
                data-testid="task-context-focus-pomodoro"
              >
                <Timer className="h-4 w-4" />
                <span className="flex-1">番茄钟</span>
                <span className="text-[10px] text-muted-foreground">25 分钟</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  onStartFocus("free");
                  setOpen(false);
                }}
                data-testid="task-context-focus-free"
              >
                <Hourglass className="h-4 w-4" />
                <span className="flex-1">自由计时</span>
                <span className="text-[10px] text-muted-foreground">正计时</span>
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}

        <DropdownMenuSeparator />

        {/* 删除（destructive 样式） */}
        <DropdownMenuItem
          onSelect={() => {
            onDelete();
            setOpen(false);
          }}
          className={cn("text-destructive focus:text-destructive")}
        >
          <Trash2 className="h-4 w-4" />
          删除
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * 标签一级菜单项（v2.14.0 / T-3050）
 *
 * - 一级标签自身也作为可选项（不需要进二级菜单也能勾选）
 * - 鼠标 hover 展开二级子菜单（如果有 children）
 *
 * 设计选择：用 `DropdownMenuItem` + 手动 Check 图标，不用
 * `DropdownMenuCheckboxItem` —— 与现有"移动"项目子菜单的"当前选中高亮"
 * 视觉一致，便于主题色统一控制。
 */
function TagRootSub({
  root,
  selectedTagIds,
  onToggleTag,
}: {
  root: TagNode;
  selectedTagIds: Set<string>;
  onToggleTag: (tagId: string) => void;
}) {
  const rootSelected = selectedTagIds.has(root.id);
  // 无 children：一级标签作为普通可点击项
  if (root.children.length === 0) {
    return (
      <DropdownMenuItem
        onSelect={() => onToggleTag(root.id)}
        data-testid={`task-context-tag-${root.id}`}
      >
        <span
          className="h-2 w-2 flex-shrink-0 rounded-sm"
          style={{ backgroundColor: root.color }}
        />
        {root.icon && <span aria-hidden>{root.icon}</span>}
        <span className="flex-1 truncate">{root.name}</span>
        {rootSelected && <Check className="h-3.5 w-3.5 text-primary" />}
      </DropdownMenuItem>
    );
  }
  // 有 children：渲染为子菜单
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        data-testid={`task-context-tag-root-${root.id}`}
      >
        <span
          className="h-2 w-2 flex-shrink-0 rounded-sm"
          style={{ backgroundColor: root.color }}
        />
        {root.icon && <span aria-hidden>{root.icon}</span>}
        <span className="flex-1 truncate">{root.name}</span>
        {rootSelected && <Check className="h-3.5 w-3.5 text-primary" />}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent sideOffset={2} className="min-w-[160px]">
        {/* 一级标签自身也作为可选项 */}
        <DropdownMenuItem
          onSelect={() => onToggleTag(root.id)}
          data-testid={`task-context-tag-${root.id}`}
        >
          <span
            className="h-2 w-2 flex-shrink-0 rounded-sm"
            style={{ backgroundColor: root.color }}
          />
          <span className="flex-1 truncate">{root.name}（一级）</span>
          {rootSelected && <Check className="h-3.5 w-3.5 text-primary" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {root.children.map((child) => {
          const childSelected = selectedTagIds.has(child.id);
          return (
            <DropdownMenuItem
              key={child.id}
              onSelect={() => onToggleTag(child.id)}
              data-testid={`task-context-tag-${child.id}`}
            >
              <span
                className="h-1.5 w-1.5 flex-shrink-0 rounded-sm"
                style={{ backgroundColor: child.color }}
              />
              {child.icon && <span aria-hidden>{child.icon}</span>}
              <span className="flex-1 truncate text-xs">{child.name}</span>
              {childSelected && <Check className="h-3.5 w-3.5 text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
