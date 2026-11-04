import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTasks, useTask, useCreateTask, useUpdateTask, useCompleteTask, useDeleteTask, useMoveTask, useSetTaskStatus, usePurgeTask, useRestoreTask, usePurgeAll } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useTaskStatusMap, useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { useTags, useTagTree } from "@/hooks/useTags";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TaskInputBar } from "@/components/features/tasks/TaskInputBar";
import { TaskItem } from "@/components/features/tasks/TaskItem";
import { TaskFormDialog } from "@/components/features/tasks/TaskFormDialog";
import { SortSelector } from "@/components/features/tasks/SortSelector";
import { FilterSelector } from "@/components/features/tasks/FilterSelector";
import { GroupSelector } from "@/components/features/tasks/GroupSelector";
import { KanbanView } from "@/components/features/tasks/KanbanView";
import { ProjectView } from "@/components/features/tasks/ProjectView";
import { TimelineView } from "@/components/features/tasks/TimelineView";
import { ViewSwitcher, type ViewMode } from "@/components/features/tasks/ViewSwitcher";
import { TaskDetailPanel } from "@/components/features/tasks/TaskDetailPanel";
import { CompletedTaskSection } from "@/components/features/tasks/CompletedTaskSection";
import { CompletedView } from "@/components/features/tasks/CompletedView";
import { TrashView } from "@/components/features/tasks/TrashView";
import { ListChecks, Timer } from "lucide-react";
import type { Task, TaskFilter } from "@/types/task";
import { sortTasks, type SortKey, type SortOrder } from "@/lib/sort";
import { filterByExtra, filterByView, type TaskExtraFilter } from "@/lib/filter";
import { groupByTasks, type TaskGroupKey } from "@/lib/groupBy";
// v2.19.0：buildFilter 需要 TagNode 层级结构以展开一级标签 → [primary, ...child_ids]
import type { TagNode } from "@/lib/tags";
import { Empty } from "@/components/features/common/Empty";
import { cn } from "@/lib/cn";
import type { TaskViewKey } from "@/stores/feature";
// v2.30.7：任务台默认视图（设置 → 通用）守卫
import { isViewMode } from "@/types/taskView";
import { useConfirm } from "@/components/ui/ConfirmDialog";
// v2.27.0：分组方式持久化到 settings.task_list_group_by
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
// v2.11.4 T-3011：AI 助理打开时，看板自动隐藏「已完成」列
import { useUIStore } from "@/stores/ui";
// v2.20.0：任务拖拽排序（@dnd-kit）
import { DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useTaskDnd } from "@/hooks/useTaskDnd";

/** v2.18.0：VALID_VIEWS 扩展为 7 个视图（加 completed / trash） */
const VALID_VIEWS: TaskViewKey[] = ["all", "inbox", "today", "week", "doing", "completed", "trash"];

export function Tasks() {
  const { data: projects = [] } = useProjects();
  const [searchParams, setSearchParams] = useSearchParams();
  const viewParam = searchParams.get("view") ?? "all";
  const view: TaskViewKey = VALID_VIEWS.includes(viewParam as TaskViewKey) ? (viewParam as TaskViewKey) : "all";
  // v2.6.23 T-1076：标签过滤（与 view 正交）
  const tagParam = searchParams.get("tag");
  // v2.19.0：标签树（一级 + 二级）— 用于点击一级标签时展开为 [primary, ...child_ids]
  // 调用 useTagTree 而非 useTags，因为 buildFilter 需要 children 层级结构
  const { data: tagTree = [] } = useTagTree();
  const setView = (v: TaskViewKey) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("view", v);
      return next;
    });
  };
  const clearTag = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("tag");
      return next;
    });
  };

  const [extra, setExtra] = useState<TaskExtraFilter>({});
  // v2.28.5：默认排序改为 manual + desc（新建任务 sort_order=max+1 排最前，置顶除外）
  const [sortKey, setSortKey] = useState<SortKey>("manual");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  // v2.20.0：任务拖拽排序（拖拽时自动切换到 manual 排序）
  const { sensors: taskDndSensors, handleDragEnd: handleTaskDragEnd } = useTaskDnd(
    () => setSortKey("manual"),
    () => sortOrder,
  );
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  // v2.27.0：任务台列表分组方式（持久化到 settings.task_list_group_by，默认 "none"）
  const [groupBy, setGroupBy] = useState<TaskGroupKey>("none");
  const { data: settings } = useSettings();
  const updateSettings = useUpdateSettings();
  // settings 加载后同步到本地状态（仅当值合法时覆盖，避免脏数据覆盖默认值）
  useEffect(() => {
    const v = settings?.task_list_group_by;
    if (v === "none" || v === "project" || v === "status" || v === "priority") {
      setGroupBy(v);
    }
  }, [settings?.task_list_group_by]);
  // v2.30.7：任务台默认视图（设置 → 通用），只在**首次**拿到 settings 时应用一次
  // - 用 ref 防止后续 settings 变化（如切换分组触发 patch）把用户手动切换的视图重置
  // - isViewMode 守卫：旧后端 / 脏数据 fallback 到默认列表视图
  const defaultViewApplied = useRef(false);
  useEffect(() => {
    if (defaultViewApplied.current) return;
    const v = settings?.task_default_view;
    if (isViewMode(v)) {
      setViewMode(v);
      defaultViewApplied.current = true;
    }
  }, [settings?.task_default_view]);
  /** 切换分组方式：本地立即更新 + 异步持久化到 settings */
  const handleGroupChange = (next: TaskGroupKey) => {
    setGroupBy(next);
    if (settings) {
      updateSettings.mutate({ ...settings, task_list_group_by: next });
    }
  };
  // v2.28.5：排序方式持久化到 settings.task_list_sort_key / task_list_sort_dir
  // settings 加载后同步到本地状态（仅当值合法时覆盖，避免脏数据覆盖默认值）
  useEffect(() => {
    const k = settings?.task_list_sort_key;
    if (k === "manual" || k === "due_date" || k === "priority" || k === "created_at") {
      setSortKey(k);
    }
    const d = settings?.task_list_sort_dir;
    if (d === "asc" || d === "desc") {
      setSortOrder(d);
    }
  }, [settings?.task_list_sort_key, settings?.task_list_sort_dir]);
  /** 切换排序方式：本地立即更新 + 异步持久化到 settings */
  const handleSortChange = (next: { key: SortKey; order: SortOrder }) => {
    setSortKey(next.key);
    setSortOrder(next.order);
    if (settings) {
      updateSettings.mutate({
        ...settings,
        task_list_sort_key: next.key,
        task_list_sort_dir: next.order,
      });
    }
  };
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  // v2.8.1：detailTaskId 优先用 useState 内部状态；URL ?task=:id 写入作为初始值（搜索跳转）
  const [detailTaskId, setDetailTaskId] = useState<string | null>(
    () => searchParams.get("task"),
  );
  // v2.8.1：监听 ?task= 参数变化（搜索跳转），同步到 detailTaskId 并清掉 URL 参数
  useEffect(() => {
    const taskParam = searchParams.get("task");
    if (taskParam && taskParam !== detailTaskId) {
      setDetailTaskId(taskParam);
      // 清掉 URL 参数，避免刷新重复触发
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("task");
          return next;
        },
        { replace: true },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filter = buildFilter(view, extra.status ?? null, tagParam, tagTree);
  const { data: tasks = [], isLoading } = useTasks(filter);
  // v2.8.1：搜索跳转时按 ID 单独加载目标任务，避免任务不在当前视图筛选范围内时取不到
  const { data: jumpedTask } = useTask(detailTaskId ?? undefined);
  // 把跳转任务合并进 tasks 列表，便于 detailTask 查找
  const mergedTasks = useMemo(
    () => (jumpedTask && !tasks.some((t) => t.id === jumpedTask.id) ? [...tasks, jumpedTask] : tasks),
    [tasks, jumpedTask],
  );
  // 视图过滤：today/week 在客户端按 due_date ?? started_at ?? created_at 兜底分类
  // （后端不再用 due_after/due_before，否则会排除无 due_date 的任务）
  const viewFiltered = filterByView(tasks, view);
  // 二次过滤：priority / overdueOnly / favoriteOnly 在后端 filter 之外
  const filteredTasks = filterByExtra(viewFiltered, extra);
  const sortedTasks = sortTasks(filteredTasks, sortKey, sortOrder);
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const completeTask = useCompleteTask();
  const deleteTask = useDeleteTask();
  const moveTask = useMoveTask();
  const setTaskStatus = useSetTaskStatus();
  // v2.18.0：垃圾桶视图所需的三个 mutation
  const purgeTask = usePurgeTask();
  const restoreTask = useRestoreTask();
  const purgeAll = usePurgeAll();
  // v2.18.0：CompletedView / TrashView 渲染标签徽章需要 tag 列表
  // （v2.6.27 T-1079 曾移除 useTags，但此处是新需求场景，不复用历史"标签筛选"逻辑）
  const { data: tags = [] } = useTags();
  const confirm = useConfirm();

  /** 删除任务：v2.18.0 起为软删除（进入垃圾桶，可恢复）
   *  语义变更：文案保留"删除"，但描述改为"移到垃圾桶"以引导用户认知新机制 */
  const handleDelete = async (t: Task) => {
    const ok = await confirm({
      title: "删除任务",
      description: `确定删除任务「${t.title}」？\n\n任务将移到垃圾桶，30 天内可在垃圾桶恢复。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (ok) deleteTask.mutate(t.id);
  };

  /** v2.18.0：永久删除单个任务（从垃圾桶物理删除，不可恢复） */
  const handlePurge = async (t: Task) => {
    const ok = await confirm({
      title: "永久删除任务",
      description: `确定永久删除任务「${t.title}」？\n\n此操作不可恢复，任务及其关联数据将被彻底清除。`,
      variant: "danger",
      confirmText: "永久删除",
    });
    if (ok) purgeTask.mutate(t.id);
  };

  /** v2.18.0：恢复单个任务（从垃圾桶还原到原视图） */
  const handleRestore = (t: Task) => {
    restoreTask.mutate(t.id);
  };

  /** v2.18.0：清空垃圾桶（永久删除所有软删除任务，不可恢复） */
  const handlePurgeAll = async () => {
    const ok = await confirm({
      title: "清空垃圾桶",
      description: `确定清空垃圾桶中的所有任务？\n\n此操作不可恢复，所有已删除任务将被彻底清除。`,
      variant: "danger",
      confirmText: "清空垃圾桶",
    });
    if (ok) purgeAll.mutate();
  };

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const projectName = (id: string | null) =>
    id ? projectMap.get(id)?.name : "收件箱";

  // 任务状态字典（v2.6.20：用 statusMap 查 kind，不再硬编码 status value）
  const statusMap = useTaskStatusMap();
  // v2.27.0：状态选项（按 sort_order 升序）— 供 groupByTasks(status) 分组用
  const statusOptions = useTaskStatusOptions();
  // v2.6.27 T-1079 第十一次迭代：移除 useTags / selectedTag（仅服务于"标签已筛选"提示条）
  // v2.11.4 T-3011：AI 助理打开时，看板自动隐藏「已完成」列
  const aiPanelOpen = useUIStore((s) => s.aiPanelOpen);

  // 分离活跃 / 已完成 / 已取消三组任务（v2.6.20：kind 由状态字典动态判定）
  const { active: activeSorted, done: completedSorted, cancelled: cancelledSorted } = splitTasks(sortedTasks, statusMap);
  // v2.27.0：按用户选择的维度分组活跃任务（none/project/status/priority）
  const groups = groupByTasks(activeSorted, groupBy, { projects, statusOptions });

  const handleEdit = (taskId: string) => {
    const t = tasks.find((x) => x.id === taskId);
    if (t) {
      setEditingTask(t);
      setDialogOpen(true);
    }
  };

  const handleOpenDetail = (taskId: string) => {
    setDetailTaskId(taskId);
  };

  // Esc 键关闭详情面板
  useEffect(() => {
    if (!detailTaskId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailTaskId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailTaskId]);

  // 详情任务对象（v2.8.1：用 mergedTasks 包含搜索跳转的单独加载任务）
  const detailTask = detailTaskId ? mergedTasks.find((x) => x.id === detailTaskId) ?? null : null;
  const detailProjectName = detailTask?.project_id
    ? projectMap.get(detailTask.project_id)?.name
    : "收件箱";

  // v2.27.0：渲染可拖拽任务列表（DndContext + SortableContext + TaskItem）
  // 抽出为内联函数避免「无分组扁平列表」与「分组列表」两处重复大段 TaskItem props。
  // 以函数形式调用（非组件）→ 不产生新组件实例，避免拖拽时重新挂载丢状态。
  const renderTaskList = (list: Task[]) => (
    <DndContext
      sensors={taskDndSensors}
      onDragEnd={(e) => handleTaskDragEnd(e, list)}
    >
      <SortableContext
        items={list.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-1">
          {list.map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              projectName={projectName(t.project_id) ?? undefined}
              onComplete={() =>
                completeTask.mutate({ id: t.id, complete: t.status !== "done" })
              }
              onEdit={() => {
                setEditingTask(t);
                setDialogOpen(true);
              }}
              onDelete={() => handleDelete(t)}
              onMove={(projectId) => moveTask.mutate({ id: t.id, projectId })}
              onOpenDetail={handleOpenDetail}
              projects={projects}
              draggable
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );

  // v2.30.7（用户反馈）：时间轴分页需要贴近窗口底部，因此时间轴不能放进 ScrollArea
  //（ScrollArea 的 viewport 内容被包在 display:table 的 div 里，h-full / flex-1 无法生效），
  // 改为与 ScrollArea 并列的 flex 容器，时间轴内部自行滚动，分页固定在底部。
  const timelineActive = viewMode === "timeline" && view !== "completed" && view !== "trash";
  const loadingNode = (
    <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
  );
  const emptyNode = (
    <Empty
      title="没有任务"
      desc="在上方输入框回车创建，或切换视图查看其它"
      icon={<ListChecks className="h-8 w-8" />}
    />
  );
  /** 时间轴视图节点（在 ScrollArea 之外渲染，便于内部滚动 + 分页贴底） */
  const timelineNode = (
    <TimelineView
      tasks={sortedTasks}
      tags={tags}
      projects={projects}
      statusMap={statusMap}
      sort={{ key: sortKey, order: sortOrder }}
      onSortChange={handleSortChange}
      onOpenDetail={handleOpenDetail}
      onComplete={(t) => completeTask.mutate({ id: t.id, complete: t.status !== "done" })}
      onEdit={(t) => {
        setEditingTask(t);
        setDialogOpen(true);
      }}
      onDelete={(t) => handleDelete(t)}
      onMove={(id, projectId) => moveTask.mutate({ id, projectId })}
    />
  );

  return (
    <>
      <TopBar
        title="任务台"
        subtitle={
          view === "today" ? "今天" :
          view === "week" ? "本周" :
          view === "inbox" ? "收件箱" :
          view === "doing" ? "进行中" :
          view === "completed" ? "已完成" :
          view === "trash" ? "垃圾桶" : "全部任务"
        }
        right={
          // v2.18.0：已完成 / 垃圾桶视图是只读浏览，隐藏排序/筛选/视图切换控件
          view === "completed" || view === "trash" ? null : (
            <div className="flex items-center gap-2">
              <ViewSwitcher value={viewMode} onChange={setViewMode} />
              {viewMode === "list" && (
                <GroupSelector value={groupBy} onChange={handleGroupChange} iconOnly />
              )}
              {/* 时间轴视图自带搜索 / 筛选 / 排序工具栏，隐藏顶栏重复控件 */}
              {viewMode !== "timeline" && (
                <SortSelector
                  value={{ key: sortKey, order: sortOrder }}
                  onChange={handleSortChange}
                  iconOnly
                />
              )}
              {viewMode !== "timeline" && (
                <FilterSelector value={extra} onChange={setExtra} iconOnly />
              )}
            </div>
          )
        }
      />

      {/* v2.18.0：已完成 / 垃圾桶视图不显示新建任务输入框（只读浏览） */}
      {view !== "completed" && view !== "trash" && (
        <div className="border-b border-border p-4">
          <TaskInputBar
            projects={projects}
            onCreate={async (input) => {
              await createTask.mutateAsync(input);
            }}
          />
        </div>
      )}

      {/* 时间轴：占满剩余高度，内部滚动，分页贴近窗口底部 */}
      {timelineActive && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 pt-6 pb-3">
          {isLoading ? loadingNode : tasks.length === 0 ? emptyNode : timelineNode}
        </div>
      )}

      {!timelineActive && (
        <ScrollArea className="flex-1">
        {/* v2.6.22 T-1074：Kanban 模式需要横向 5 列空间，去掉 max-w-6xl 限制；
            列表/项目视图保留 max-w-6xl 居中布局。KanbanView 内部用 ≥1500px 阈值
            决定是否显示"已取消"列，此修复让全屏窗口（1920×1080 - 60px 侧栏 ≈ 1860px）
            能真正达到该阈值。
            v2.6.27 T-1079 第十一次迭代：移除"标签已筛选"提示条（点击侧边栏标签
            → 直接筛选任务，不显示中间的提示 banner）*/}
        <div
          className={cn(
            "p-6",
            viewMode !== "kanban" && viewMode !== "timeline" && "mx-auto max-w-6xl",
          )}
        >
          {/* v2.18.0：completed / trash 视图直接渲染对应子组件，跳过原分组/看板/项目视图逻辑 */}
          {view === "completed" ? (
            isLoading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
            ) : (
              <CompletedView
                tasks={tasks}
                projects={projects}
                tags={tags}
                onReopen={(t) => completeTask.mutate({ id: t.id, complete: false })}
                onEdit={(t) => {
                  setEditingTask(t);
                  setDialogOpen(true);
                }}
                onDelete={handleDelete}
              />
            )
          ) : view === "trash" ? (
            isLoading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
            ) : (
              <TrashView
                tasks={tasks}
                projects={projects}
                tags={tags}
                onRestore={handleRestore}
                onPurge={handlePurge}
                onPurgeAll={handlePurgeAll}
              />
            )
          ) : (
            <>
              {/* 状态分布统计条 — 让当前视图 / 筛选结果一目了然
                  时间轴视图自带筛选工具栏，避免重复信息 */}
              {viewMode !== "timeline" && tasks.length > 0 && (
                <StatusDistribution tasks={sortedTasks} view={view} />
              )}
              {isLoading ? (
                loadingNode
              ) : tasks.length === 0 ? (
                emptyNode
              ) : viewMode === "kanban" ? (
                <KanbanView
                  tasks={sortedTasks}
                  projects={projects}
                  onComplete={(id) =>
                    completeTask.mutate({ id, complete: true })
                  }
                  onEdit={handleEdit}
                  onDelete={(id) => {
                    const t = tasks.find((x) => x.id === id);
                    if (t) handleDelete(t);
                  }}
                  onMove={(id, projectId) => moveTask.mutate({ id, projectId })}
                  onOpenDetail={handleOpenDetail}
                  onMoveStatus={(id, status) => setTaskStatus.mutate({ id, status })}
                  // v2.6.21 T-1072：筛选某状态时，看板只显示该状态列
                  filterStatus={extra.status ?? null}
                  // v2.11.4 T-3011：AI 助理打开时自动隐藏「已完成」列
                  hideCompleted={aiPanelOpen}
                />
              ) : viewMode === "project" ? (
                <ProjectView
                  tasks={sortedTasks}
                  projects={projects}
                  onComplete={(t) =>
                    completeTask.mutate({ id: t.id, complete: t.status !== "done" })
                  }
                  onEdit={(t) => {
                    setEditingTask(t);
                    setDialogOpen(true);
                  }}
                  onDelete={(t) => handleDelete(t)}
                  onMove={(t, projectId) => moveTask.mutate({ id: t.id, projectId })}
                  onOpenDetail={handleOpenDetail}
                />
              ) : (
                <div className="space-y-4">
                  {/* v2.27.0：groupBy=none → 扁平列表（无分组 header，单个 DndContext）；
                      否则按 groups 渲染（每组 sticky header + 独立 DndContext，同组内拖拽） */}
                  {groupBy === "none" ? (
                    renderTaskList(activeSorted)
                  ) : (
                    groups.map((g) => (
                      <div key={g.key}>
                        <div className="sticky top-0 z-10 mb-2 flex items-center gap-2 border-b border-border bg-background/95 py-1.5 backdrop-blur">
                          <span className="text-sm font-medium">{g.label}</span>
                          <span className="text-xs text-muted-foreground">{g.tasks.length}</span>
                        </div>
                        {renderTaskList(g.tasks)}
                      </div>
                    ))
                  )}

                  {/* 已完成任务折叠区：默认展开 */}
                  {completedSorted.length > 0 && (
                    <CompletedTaskSection
                      tasks={completedSorted}
                      onComplete={(t) =>
                        completeTask.mutate({ id: t.id, complete: t.status !== "done" })
                      }
                      onEdit={(t) => {
                        setEditingTask(t);
                        setDialogOpen(true);
                      }}
                      onDelete={(t) => handleDelete(t)}
                      onMove={(t, projectId) => moveTask.mutate({ id: t.id, projectId })}
                      onOpenDetail={handleOpenDetail}
                      projects={projects}
                    />
                  )}

                  {/* 已取消任务折叠区：默认折叠（v1.8.0） */}
                  {cancelledSorted.length > 0 && (
                    <CompletedTaskSection
                      variant="cancelled"
                      tasks={cancelledSorted}
                      onComplete={(t) =>
                        completeTask.mutate({ id: t.id, complete: t.status !== "done" })
                      }
                      onEdit={(t) => {
                        setEditingTask(t);
                        setDialogOpen(true);
                      }}
                      onDelete={(t) => handleDelete(t)}
                      onMove={(t, projectId) => moveTask.mutate({ id: t.id, projectId })}
                      onOpenDetail={handleOpenDetail}
                      projects={projects}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>
      )}

      <TaskFormDialog
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) setEditingTask(null);
        }}
        task={editingTask}
        projects={projects}
        onSubmit={async (input) => {
          if (editingTask) {
            const updated = await updateTask.mutateAsync({ id: editingTask.id, input });
            return updated ?? null;
          } else {
            const created = await createTask.mutateAsync(input);
            return created ?? null;
          }
        }}
      />

      {/* 任务详情侧栏：点击任务行触发，Esc 键 / 遮罩点击关闭 */}
      {/* 点击面板外部区域（遮罩）关闭面板 */}
      {detailTaskId && (
        <div
          className="fixed inset-0 z-30 bg-black/20"
          onClick={() => setDetailTaskId(null)}
          data-testid="task-detail-backdrop"
        />
      )}
      <TaskDetailPanel
        task={detailTask}
        projectName={detailProjectName}
        onClose={() => setDetailTaskId(null)}
        onEdit={(t) => {
          setDetailTaskId(null);
          setEditingTask(t);
          setDialogOpen(true);
        }}
      />
    </>
  );
}

/**
 * 分离活跃 / 已完成 / 已取消三组任务
 *
 * 列表视图下：
 * - active（kind=active）→ 项目分组展示
 * - completed（kind=completed） → 已完成折叠区（默认展开）
 * - cancelled（kind=cancelled） → 已取消折叠区（默认折叠）
 *
 * v2.6.20：kind 从 statusMap 动态解析，避免硬编码 status value。
 * statusMap 尚未加载（首屏）时按 fallback 启发：value 为 "done" / "cancelled"
 * 走老逻辑，保证老数据不丢。
 */
function splitTasks(
  tasks: Task[],
  statusMap: Map<string, { value: string; kind: "active" | "completed" | "cancelled" }>,
): { active: Task[]; done: Task[]; cancelled: Task[] } {
  const active: Task[] = [];
  const done: Task[] = [];
  const cancelled: Task[] = [];
  for (const t of tasks) {
    const kind = statusMap.get(t.status)?.kind;
    if (kind === "completed") done.push(t);
    else if (kind === "cancelled") cancelled.push(t);
    else if (kind === "active") active.push(t);
    else {
      // 兜底：statusMap 还没加载或脏数据 → 仍按历史约定分类
      if (t.status === "done") done.push(t);
      else if (t.status === "cancelled") cancelled.push(t);
      else active.push(t);
    }
  }
  return { active, done, cancelled };
}

/**
 * 构建后端 TaskFilter
 *
 * 视图过滤策略（v1.7.0 梳理）：
 * - inbox：后端 filter `inbox: true`（精确收件箱）
 * - doing：后端 filter `status: "doing"`（精确进行中）
 * - today / week / all：不加后端过滤，全部拉取，前端 filterByView 客户端过滤
 *   原因：today/week 视图需要支持无 due_date 的任务按 created_at 兜底归入，
 *         如果用 due_after/due_before 后端过滤会把它们排除掉，导致新建任务进不了视图。
 *
 * v2.18.0 扩展：
 * - completed：后端 filter `status: "done"`（精确已完成，垃圾桶之外）
 * - trash：后端 filter `deleted: true`（仅垃圾桶中的软删除任务）
 *   注意：trash 视图下后端会自动跳过 deleted_at IS NULL 过滤，仅返回 deleted_at IS NOT NULL。
 */
function buildFilter(
  view: TaskViewKey,
  status: string | null,
  tagId: string | null,
  tagTree: TagNode[],
): TaskFilter {
  const f: TaskFilter = {};
  if (status) f.status = status;
  if (view === "inbox") f.inbox = true;
  else if (view === "doing") f.status = "doing";
  // v2.18.0：已完成视图（status='done'）
  else if (view === "completed") f.status = "done";
  // v2.18.0：垃圾桶视图（deleted_at IS NOT NULL）
  else if (view === "trash") f.deleted = true;
  // v2.19.0：标签层级筛选
  // - 点击一级标签 → 展开为 [primary_id, ...child_ids] 一次性过滤
  // - 点击二级标签 / 一级无子 → 单值数组 [tagId]
  // - 后端 SQL：tag_id IN (...)，命中任一即纳入
  // - 不再设置 f.tag_id（保留字段供 CLI/MCP 向后兼容）
  if (tagId) {
    const node = tagTree.find((t) => t.id === tagId);
    if (node && node.children.length > 0) {
      f.tag_ids = [node.id, ...node.children.map((c) => c.id)];
    } else {
      f.tag_ids = [tagId];
    }
  }
  // today / week / all：不传后端 filter，前端 filterByView 处理
  return f;
}

/**
 * 状态分布统计条：水平展示当前视图/筛选下各状态任务数量。
 * 每个 Badge = 状态色点 + 中文 + 数量。
 *
 * v2.6.20：状态选项从 useTaskStatusOptions() 拉取，颜色用 TaskStatus.color
 * 而非硬编码 Tailwind class，保证用户改色后立即生效。
 */
function StatusDistribution({
  tasks,
  view,
}: {
  tasks: Task[];
  view: TaskViewKey;
}) {
  // v2.6.20：状态选项 + 颜色从字典动态取
  const statusOptions = useTaskStatusOptions();
  // 按 status value 累加（未在 statusOptions 里的归为"未分类"）
  const counts: Record<string, number> = {};
  for (const t of tasks) {
    counts[t.status] = (counts[t.status] ?? 0) + 1;
  }
  // 兜底：字典未加载时按 5 个标准状态建表（v2.6.22：淡淡浅色系）
  const fallback: { value: string; label: string; color: string; kind: string }[] = [
    { value: "doing", label: "进行中", color: "#D6EAF8", kind: "active" },
    { value: "short_term", label: "短期", color: "#EBE0F2", kind: "active" },
    { value: "long_term", label: "长期", color: "#FCE4EC", kind: "active" },
    { value: "done", label: "已完成", color: "#D6F0E5", kind: "completed" },
    { value: "cancelled", label: "已取消", color: "#FCE5D2", kind: "cancelled" },
  ];
  const options =
    statusOptions.length > 0
      ? statusOptions.map((o) => ({ value: o.value, label: o.label, color: o.color, kind: o.kind }))
      : fallback;
  const total = tasks.length;

  // 视图中文
  // v2.18.0：扩展为 7 视图（加 completed / trash）
  const viewLabel: Record<TaskViewKey, string> = {
    all: "全部",
    today: "今天",
    week: "本周",
    inbox: "收件箱",
    doing: "进行中",
    completed: "已完成",
    trash: "垃圾桶",
  } as Record<TaskViewKey, string>;

  return (
    <div
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs"
      data-testid="status-distribution"
    >
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <Timer className="h-3 w-3" />
        {viewLabel[view] ?? view}
        <span className="tabular-nums font-medium text-foreground">共 {total}</span>
      </span>
      <span className="flex items-center gap-2">
        {options.map((o) => {
          const n = counts[o.value] ?? 0;
          // 已完成 / 已取消数为 0 时不展示，保持简洁
          if (n === 0 && (o.kind === "completed" || o.kind === "cancelled")) return null;
          return (
            <span
              key={o.value}
              className="flex items-center gap-1 text-muted-foreground"
              data-testid={`status-distribution-${o.value}`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: o.color }}
              />
              <span>{o.label}</span>
              <span className="tabular-nums font-medium text-foreground">{n}</span>
            </span>
          );
        })}
      </span>
    </div>
  );
}
