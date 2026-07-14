/**
 * TaskContextMenu 组件（v2.6.11）
 *
 * 任务右键菜单：编辑 / 复制 / 置顶 / 移动 / 删除。
 *
 * 设计要点：
 * - 用 Radix `DropdownMenu` + `DropdownMenuSub` 替代 v2.6.10 及之前 `TaskItem` 自绘的
 *   hover 子菜单。Radix Sub 内部用 floating-ui 处理 hover 进入 / 离开 / 定位，
 *   彻底解决「鼠标还未移到子菜单，子菜单就消失」的 race condition（T-1058）。
 * - 组件内部封装 open 状态 + 右键坐标；外部只需提供 task + 回调 + projects 列表。
 * - 「置顶」调用方需用 `useUpdateTask({ input: { is_favorite: !task.is_favorite } })`，
 *   排序已在后端 `task_service::list` 加 `is_favorite DESC` 保证真生效（T-1058）。
 *
 * 复用场景：
 * - 任务台-列表（`TaskItem`）— props 与 `task` 行绑定
 * - 任务台-看板（`KanbanCard`）— props 与 `task` 卡片绑定
 * - 任务台-项目 Tab（`ProjectView`）— 内部仍用 `TaskItem` 间接复用
 */
import { useState, useCallback } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";

interface Props {
  task: Task;
  projects: Project[];
  /** 触发右键菜单的子节点（一般是任务行 / 卡片） */
  children: React.ReactNode;
  /** 编辑回调：点击「编辑」触发 */
  onEdit: () => void;
  /** 置顶回调：点击「置顶 / 取消置顶」触发（切换 is_favorite） */
  onPin: () => void;
  /** 移动回调：点击「移动 → 项目」触发，projectId=null 表示收件箱 */
  onMove: (projectId: string | null) => void;
  /** 删除回调：点击「删除」触发 */
  onDelete: () => void;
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
  children,
  onEdit,
  onPin,
  onMove,
  onDelete,
}: Props) {
  // 右键位置 + open 状态
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  // children 上的右键 → 计算位置 + 打开菜单
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPos({ x: e.clientX, y: e.clientY });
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
        className="block"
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
      >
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

        <DropdownMenuSeparator />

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
