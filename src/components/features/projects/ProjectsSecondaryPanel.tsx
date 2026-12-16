/**
 * 侧边栏：项目列表（v2.25.0）
 *
 * - 列出 `status='active'` 的项目（已归档项目在「项目」页按年份折叠展示）
 * - v2.15.0 T-3063：每个项目显示未完成任务数（>0 时显示徽标）
 * - v2.25.0：拖拽排序（@dnd-kit）
 *   - DndContext + SortableContext 包裹项目列表
 *   - 每个 ProjectItem 用 useSortable 注册可拖拽节点
 *   - 拖拽手柄（GripVertical）位于名称前，hover 时显示
 *   - 拖拽后用 `computeProjectReorderItems` 计算整体重排序列，调用 `project_reorder` IPC
 *   - 仅同列表内排序，已归档项目由 status 字段隔离不参与重排
 *
 * 选中态：`/projects/:id` URL 参数 或 `useProjectsUIStore.selectedId`
 */

import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useProjects, useReorderProjects } from "@/hooks/useProjects";
import { useProjectsUIStore } from "@/stores/feature";
import { Plus, Folder, GripVertical } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { useNavigate, useParams } from "react-router-dom";
import { computeProjectReorderItems } from "@/lib/projectReorder";
import { toast } from "sonner";

export function ProjectsSecondaryPanel() {
  const { data: projects = [] } = useProjects(false);
  // v2.2.8：侧边栏取消显示已归档项目，把更多空间留给进行中项目
  const selectedId = useProjectsUIStore((s) => s.selectedId);
  const setSelectedId = useProjectsUIStore((s) => s.setSelectedId);
  const navigate = useNavigate();
  const { id } = useParams();

  // v2.25.0：拖拽排序（@dnd-kit）
  const reorderProjects = useReorderProjects();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = projects.findIndex((p) => p.id === active.id);
    const newIndex = projects.findIndex((p) => p.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const items = computeProjectReorderItems(oldIndex, newIndex, projects);
    reorderProjects.mutate(items, {
      onError: (e) => toast.error(`重排失败：${e}`),
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          项目
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={() => navigate("/projects")}
          title="新建项目"
          data-testid="project-sidebar-new-btn"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        <SectionTitle>进行中</SectionTitle>
        {projects.length === 0 ? (
          <div className="px-2 py-3 text-xs text-muted-foreground" data-testid="project-sidebar-empty">
            暂无项目
          </div>
        ) : (
          // v2.25.0：DndContext + SortableContext 包裹可拖拽项目列表
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <SortableContext
              items={projects.map((p) => p.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-0.5" data-testid="project-sidebar-list">
                {projects.map((p) => (
                  <ProjectItem
                    key={p.id}
                    id={p.id}
                    name={p.name}
                    type={p.type}
                    taskCount={p.task_count ?? null}
                    active={id === p.id || selectedId === p.id}
                    onClick={() => {
                      setSelectedId(p.id);
                      navigate(`/projects/${p.id}`);
                    }}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "mt-2 mb-1 flex items-center px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground",
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * v2.25.0：可拖拽项目项
 * - 用 useSortable 注册可拖拽节点
 * - 拖拽手柄 GripVertical 位于最左侧，hover 时显示
 * - 整行可点击（onClick）跳转到项目详情
 */
function ProjectItem({
  id,
  name,
  type,
  taskCount,
  active,
  onClick,
}: {
  id: string;
  name: string;
  type: string;
  /**
   * v2.15.0 T-3063：项目下未完成任务数
   * - null：未提供（单 get / 旧数据）
   * - 0：明确为 0
   * - >0：有未完成任务
   */
  taskCount?: number | null;
  active: boolean;
  onClick: () => void;
}) {
  // v2.25.0：useSortable 注册可拖拽节点
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        ...(isDragging ? { opacity: 0.5 } : {}),
      }}
      className={cn(
        "group flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-sm transition-colors hover:bg-secondary",
        active && "bg-primary/15 text-primary",
      )}
      onClick={onClick}
      data-testid={`project-sidebar-item-${id}`}
    >
      {/* v2.25.0：拖拽手柄（hover 时显示；listeners 绑定到手柄，不影响整行点击） */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="flex h-4 w-3 flex-shrink-0 cursor-grab items-center justify-center text-muted-foreground/40 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 active:cursor-grabbing"
        data-testid={`project-sidebar-drag-handle-${id}`}
        aria-label="拖拽排序"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="h-3 w-3" />
      </button>

      <Folder className="h-3.5 w-3.5 flex-shrink-0" />
      <span className="flex-1 truncate">{name}</span>
      {/* v2.15.0 T-3063：未完成任务数徽标（仅 >0 时显示） */}
      {taskCount != null && taskCount > 0 && (
        <span
          className="ml-auto flex-shrink-0 rounded-full bg-primary/15 px-1.5 text-[10px] font-medium text-primary"
          data-testid={`project-sidebar-task-count-${id}`}
          title={`${taskCount} 个未完成任务`}
        >
          {taskCount}
        </span>
      )}
      {/* v2.37.1：分类标签弱化为「色点 + 低饱和文字」，减少侧栏拥挤感 */}
      <span className="flex flex-shrink-0 items-center gap-1 text-[9px] text-muted-foreground/70">
        <span className="h-1.5 w-1.5 rounded-full bg-primary/40" aria-hidden />
        {typeLabel(type)}
      </span>
    </div>
  );
}

function typeLabel(t: string) {
  return (
    { green: "绿建", sponge: "海绵", energy: "节能", other: "其他" }[t] ?? t
  );
}
