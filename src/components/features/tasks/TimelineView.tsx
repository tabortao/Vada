﻿﻿﻿/**
 * TimelineView 任务甘特时间轴视图（v2.30.6）
 *
 * 布局参考（用户提供截图）：
 * - 左侧任务信息列（状态圆点 / 标题 / 所属项目 / 标签）— 不再显示起止时间与优先级（v2.30.7）
 * - 右侧按天刻度网格，条形 = 创建（或开始）→ 截止；颜色编码优先级，内部填充 = 任务进度（与工作区进度条一致）
 * - 工具栏：搜索、全部 / 逾期 / 进行中 / 已完成 / 今日到期筛选胶囊、优先级、「今天」定位、分组、排序
 * - 底部：分页；网格可纵向滚动，横向可滚动查看今天之后扩展的未来任务
 * - 分页贴底（v2.30.7 用户反馈）：视图占满父级高度（flex 纵向布局），中间表格区域 flex-1 自行滚动，
 *   分页固定在容器底部，靠近窗口底边
 * - 每行支持右键菜单（与列表视图一致，v2.30.7）
 * - 每行支持拖拽排序（v2.30.7）：DndContext + SortableContext 包住当前页的行，
 *   拖拽结果由 `useTaskDnd` 写入 `sort_order`；非 manual 排序时拖拽会自动切到 manual
 * - 分组（v2.30.7）：可按 项目 / 优先级 / 状态 / 标签 分组，默认**不分组**；
 *   分组只作用于当前页的行（分页仍按任务条数），分组模式下禁用拖拽（分组顺序不由 sort_order 决定）
 *
 * v2.30.6 关键：日期窗口由「可视天数」严格切分，今天固定是第 `leftDays` 列，
 * 因此 `scrollLeft = 0` 时今天天然位于日期区正中间（不再依赖任何滚动计算）。
 * 早于窗口的历史任务 / 晚于窗口的未来任务不拉伸时间轴，而是在边缘显示小填充段。
 *
 * 调用入口：[Tasks.tsx](../../../routes/Tasks.tsx) 的「时间轴」视图模式。
 * 纯日期计算 / 筛选逻辑在 [lib/timeline.ts](../../../lib/timeline.ts)；
 * 工具栏 / 行 / 分页分别拆到 TimelineToolbar / TimelineRow / TimelinePager。
 */
import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ChartGantt } from "lucide-react";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";
import type { Project } from "@/types/project";
import type { TaskStatus } from "@/types/taskStatus";
import { TimelineToolbar } from "@/components/features/tasks/TimelineToolbar";
import { TimelinePager } from "@/components/features/tasks/TimelinePager";
import { TimelineHeader, TimelineRow } from "@/components/features/tasks/TimelineRow";
import { TimelineGroupHeader } from "@/components/features/tasks/TimelineGroupHeader";
import { useTaskDnd } from "@/hooks/useTaskDnd";
import { useToday } from "@/hooks/useToday";
import type { SortKey, SortOrder } from "@/lib/sort";
import { groupTimelineTasks, type TimelineGroupKey } from "@/lib/timelineGroup";
import {
  TIMELINE_LEFT_WIDTH,
  buildCenteredTimelineDays,
  computeTimelineWindowPlan,
  countTimelineFilters,
  filterTimelineTasks,
  type TimelineFilterKey,
} from "@/lib/timeline";

interface Props {
  tasks: Task[];
  tags: Tag[];
  /** 全部项目：行内展示所属项目 + 右键菜单「移动」子菜单 */
  projects: Project[];
  statusMap: Map<string, TaskStatus>;
  sort: { key: SortKey; order: SortOrder };
  onSortChange: (next: { key: SortKey; order: SortOrder }) => void;
  onOpenDetail: (taskId: string) => void;
  /** 点击状态圆点：完成 / 取消完成 */
  onComplete?: (task: Task) => void;
  /** 右键菜单「编辑」（上层打开 TaskFormDialog） */
  onEdit: (task: Task) => void;
  /** 右键菜单「删除」（上层弹确认框后软删除） */
  onDelete: (task: Task) => void;
  /** 右键菜单「移动」（projectId=null 表示收件箱） */
  onMove: (taskId: string, projectId: string | null) => void;
}

export function TimelineView({
  tasks,
  tags,
  projects,
  statusMap,
  sort,
  onSortChange,
  onOpenDetail,
  onComplete,
  onEdit,
  onDelete,
  onMove,
}: Props) {
  // v2.30.9：跨天 / 休眠唤醒后自动刷新「今天」基准（旧实现挂载时取一次快照，长期不更新）
  const now = useToday();
  const [filter, setFilter] = useState<TimelineFilterKey>("all");
  const [priority, setPriority] = useState<number | "all">("all");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  // 「今天」按钮的触发计数：变化时把滚动位置重置到最左端（今天列居中）
  const [jumpTick, setJumpTick] = useState(0);

  const priorityFiltered = useMemo(
    () => tasks.filter((t) => priority === "all" || t.priority === priority),
    [tasks, priority],
  );
  const counts = useMemo(
    () => countTimelineFilters(priorityFiltered, statusMap, keyword, tags, now),
    [priorityFiltered, statusMap, keyword, tags, now],
  );
  const filtered = useMemo(
    () => filterTimelineTasks(priorityFiltered, filter, statusMap, keyword, tags, now),
    [priorityFiltered, filter, statusMap, keyword, tags, now],
  );

  // 日期区可用宽度（视口 - 左侧固定列）；未测量时按 0 处理，退化为默认可视天数
  const [dateAreaWidth, setDateAreaWidth] = useState(0);
  const plan = useMemo(() => computeTimelineWindowPlan(dateAreaWidth), [dateAreaWidth]);
  const hasRows = filtered.length > 0;

  // 窗口严格按可视天数切分：今天固定为第 leftDays 列（不再由任务日期撑开）
  const days = useMemo(
    () => buildCenteredTimelineDays(now, plan.leftDays, plan.rightDays),
    [now, plan.leftDays, plan.rightDays],
  );
  const windowStart = days[0] ?? now;
  const todayIndex = plan.leftDays;
  const dayWidth = plan.dayWidth;
  const padLeft = plan.padLeft;
  const visibleDays = plan.visibleDays;

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageTasks = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize],
  );
  const from = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, total);

  // v2.30.7：分组（默认不分组）
  const [groupBy, setGroupBy] = useState<TimelineGroupKey>("none");
  // 状态分组顺序来自状态字典（statusMap 只给了 Map，这里按 sort_order 升序还原选项）
  const statusGroupOptions = useMemo(
    () =>
      Array.from(statusMap.values())
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((s) => ({ value: s.value, label: s.label })),
    [statusMap],
  );
  // 只对当前页的行分组：分页语义仍是「每页 N 条任务」，分组标题可在跨页的分组上重复出现
  const pageGroups = useMemo(
    () =>
      groupTimelineTasks(pageTasks, groupBy, {
        projects,
        statusOptions: statusGroupOptions,
        tags,
      }),
    [pageTasks, groupBy, projects, statusGroupOptions, tags],
  );

  const scrollRef = useRef<HTMLDivElement>(null);

  // v2.30.7：拖拽排序
  // - 拖拽后顺序由 sort_order 决定 → 非 manual 排序时自动切换为 manual（与列表视图一致）
  // - 传 `filtered`（而不是 pageTasks）给 handleDragEnd：重排作用于整个筛选结果，
  //   避免只给当前页 0..n-1 赋值时与其它页任务的 sort_order 冲突
  const { sensors, handleDragEnd } = useTaskDnd(
    () => {
      if (sort.key !== "manual") onSortChange({ key: "manual", order: sort.order });
    },
    () => sort.order,
  );

  // 监听滚动容器宽度：窗口缩小 / 全屏 / 侧栏折叠时重新规划日宽与窗口
  //
  // v2.30.7：这里刻意**不再依赖自身渲染结果**重测（旧实现按 days.length / padLeft 重测，
  // 与外层容器宽度形成「测量 → 列数变多 → 画布更宽 → 再测量」正反馈，直接卡死主线程）。
  // 现在只在挂载后补测两帧（覆盖滚动条出现导致 clientWidth 变化），之后全靠 ResizeObserver。
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(0, el.clientWidth - TIMELINE_LEFT_WIDTH);
      setDateAreaWidth((prev) => (Math.abs(prev - next) > 1 ? next : prev));
    };
    measure();
    let raf1 = 0;
    let raf2 = 0;
    if (typeof requestAnimationFrame === "function") {
      raf1 = requestAnimationFrame(() => {
        measure();
        raf2 = requestAnimationFrame(measure);
      });
    }
    const cancelAll = () => {
      if (typeof cancelAnimationFrame !== "function") return;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    if (typeof ResizeObserver === "undefined") return cancelAll;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAll();
    };
  }, [hasRows]);

  // 窗口起点 = 今天 - leftDays 天 → scrollLeft = 0 时今天天然居中（不依赖滚动计算）
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    if (typeof requestAnimationFrame !== "function") return;
    const raf = requestAnimationFrame(() => {
      el.scrollLeft = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, [plan.leftDays, days.length, dateAreaWidth, filter, jumpTick]);

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col gap-3" data-testid="timeline-view">
      <TimelineToolbar
        counts={counts}
        filter={filter}
        keyword={keyword}
        priority={priority}
        sort={sort}
        groupBy={groupBy}
        onFilterChange={(key) => {
          setFilter(key);
          setPage(1);
        }}
        onKeywordChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        onPriorityChange={(value) => {
          setPriority(value);
          setPage(1);
        }}
        onGroupChange={(value) => {
          setGroupBy(value);
          setPage(1);
        }}
        onSortChange={onSortChange}
        onJumpToday={() => setJumpTick((t) => t + 1)}
      />

      <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-border bg-background">
        {filtered.length === 0 ? (
          <div
            className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-sm text-muted-foreground"
            data-testid="timeline-empty"
          >
            <ChartGantt className="h-8 w-8" />
            没有符合条件的任务
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              /* v2.30.7：w-0 + min-w-full 让容器宽度只由父级决定、不被画布内容撑开
                 （画布含 30 天滚动余量必然比视口宽，否则会反向撑宽外层表格导致卡死） */
              className="scrollbar-timeline relative w-0 min-w-full flex-1 min-h-0 overflow-auto"
              data-testid="timeline-scroll"
            >
              <div style={{ width: TIMELINE_LEFT_WIDTH + padLeft + days.length * dayWidth }}>
                <TimelineHeader
                  days={days}
                  todayIndex={todayIndex}
                  dayWidth={dayWidth}
                  padLeft={padLeft}
                  visibleDays={visibleDays}
                />
                <DndContext sensors={sensors} onDragEnd={(e) => handleDragEnd(e, filtered)}>
                  <SortableContext
                    items={pageTasks.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {pageGroups.map((group) => (
                      <Fragment key={group.key}>
                        {groupBy !== "none" && (
                          <TimelineGroupHeader
                            groupKey={group.key}
                            label={group.label}
                            count={group.tasks.length}
                            padLeft={padLeft}
                            daysWidth={days.length * dayWidth}
                          />
                        )}
                        {group.tasks.map((task) => (
                          <TimelineRow
                            key={task.id}
                            task={task}
                            tags={tags}
                            projects={projects}
                            statusMap={statusMap}
                            days={days}
                            windowStart={windowStart}
                            todayIndex={todayIndex}
                            now={now}
                            dayWidth={dayWidth}
                            padLeft={padLeft}
                            visibleDays={visibleDays}
                            /* 分组时禁用拖拽：分组顺序由分组维度决定，sort_order 无法表达组内跨组顺序 */
                            draggable={groupBy === "none"}
                            onOpenDetail={onOpenDetail}
                            onComplete={onComplete}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            onMove={onMove}
                          />
                        ))}
                      </Fragment>
                    ))}
                  </SortableContext>
                </DndContext>
              </div>
            </div>

            <TimelinePager
              from={from}
              to={to}
              total={total}
              page={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
