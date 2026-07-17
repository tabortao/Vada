import { useEffect, useState } from "react";
import { Paperclip, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { TagSuggestPopover } from "@/components/features/tasks/TagSuggestPopover";
import type { Project } from "@/types/project";
import type { Task, TaskInput } from "@/types/task";
import { toLocalDateTimeInputValue } from "@/lib/calendarGrid";
import { useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { useTaskStatuses } from "@/hooks/useTaskStatuses";
import { useTags, useCreateTag } from "@/hooks/useTags";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task: Task | null;
  projects: Project[];
  onSubmit: (input: TaskInput) => Promise<void>;
}

/** v2.6.23 T-1078.3：新建标签时默认色（与 TaskInputBar / TagManageDialog 保持一致） */
const DEFAULT_TAG_COLOR = "#A7D8F0";

export function TaskFormDialog({ open, onOpenChange, task, projects, onSubmit }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [priority, setPriority] = useState<number>(2);
  const [dueDate, setDueDate] = useState<string>("");
  // 开始时间：空字符串表示"用创建时间"（后端默认），用户可自定义
  const [startedAt, setStartedAt] = useState<string>("");
  // v2.6.20：状态下拉改为动态字典；新建时 fallback 到 short_term（后端默认）
  const statusOptions = useTaskStatusOptions();
  const { data: statuses = [] } = useTaskStatuses();
  const defaultStatus = statuses[0]?.value ?? "short_term";
  const [status, setStatus] = useState<string>(defaultStatus);

  // v2.6.23 T-1078.3：标签编辑
  const { data: tags = [] } = useTags();
  const createTag = useCreateTag();
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setProjectId(task.project_id ?? "");
      setPriority(task.priority);
      // v2.6.15 关键修复：编辑模式时**先转本地时区**再填入 datetime-local，
      // 避免脏数据（v2.6.13 之前 toISOString() 写入的 UTC 字符串）被当作
      // 本地时间显示成"凌晨 06:44"。toLocalDateTimeInputValue 把任意 ISO
      // 字符串转成"YYYY-MM-DDTHH:mm"（本地时区，datetime-local 接受的格式）。
      setDueDate(toLocalDateTimeInputValue(task.due_date));
      setStartedAt(toLocalDateTimeInputValue(task.started_at));
      setStatus(task.status);
      // v2.6.23 T-1078.3：初始化标签列表
      setTagIds(task.tag_ids ?? []);
    } else {
      setTitle("");
      setDescription("");
      setProjectId("");
      setPriority(2);
      setDueDate("");
      // 新建时开始时间留空 → 后端默认用创建时间
      setStartedAt("");
      // v2.6.20：动态 defaultStatus（task_statuses 表第一个 active 状态）
      setStatus(defaultStatus);
      // v2.6.23 T-1078.3：新建时无标签
      setTagIds([]);
    }
  }, [task, open, defaultStatus]);

  const submit = async () => {
    if (!title.trim()) return;
    await onSubmit({
      title: title.trim(),
      description: description || null,
      project_id: projectId || null,
      priority,
      // v2.6.13：datetime-local 是本地时间（如 "2026-07-15T14:44"）。
      // 不要 toISOString() —— 那会把本地时间转 UTC 字符串，时区差会导致
      // 周视图把任务时间显示成"凌晨"而非实际选择的时间。
      // 直接传 "YYYY-MM-DDTHH:mm" 格式（无 Z 后缀），前端 calendarGrid 按本地时区解析。
      // v2.6.15：useEffect 已经把脏数据转成本地时间字符串，submit 时不需要再 slice。
      // 直接传 dueDate 即可（datetime-local 输出本身就是 "YYYY-MM-DDTHH:mm" 格式）。
      due_date: dueDate || null,
      // 同上：started_at 也不做 UTC 转换
      started_at: startedAt || null,
      inbox: !projectId,
      // 仅编辑时传 status（新建固定 short_term 由后端处理）
      ...(task ? { status } : {}),
      // v2.6.23 T-1078.3：标签编辑（编辑 / 新建都传）
      tag_ids: tagIds,
    });
    onOpenChange(false);
  };

  const isEditing = !!task;
  const hasProject = !!projectId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-xl"
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{isEditing ? "编辑任务" : "新建任务"}</DialogTitle>
        </DialogHeader>

        <div className="max-h-[70vh] space-y-3 overflow-y-auto px-0.5">
          <div>
            <Label className="mb-1.5 block">标题</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="任务标题"
              autoFocus
            />
          </div>

          <div>
            <Label className="mb-1.5 block">描述</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="（可选）"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">所属项目</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger>
                  <SelectValue placeholder="收件箱" />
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
            </div>
            <div>
              <Label className="mb-1.5 block">优先级</Label>
              <Select
                value={String(priority)}
                onValueChange={(v) => setPriority(parseInt(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">P0 紧急</SelectItem>
                  <SelectItem value="1">P1 高</SelectItem>
                  <SelectItem value="2">P2 中</SelectItem>
                  <SelectItem value="3">P3 低</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">开始时间</Label>
              <Input
                type="datetime-local"
                value={startedAt}
                onChange={(e) => setStartedAt(e.target.value)}
              />
              <p className="mt-1 text-[10px] text-muted-foreground">
                留空则用创建时间
              </p>
            </div>
            <div>
              <Label className="mb-1.5 block">截止时间</Label>
              <Input
                type="datetime-local"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <p className="mt-1 text-[10px] text-muted-foreground">
                留空表示不设置
              </p>
            </div>
          </div>

          {/* 状态：仅编辑时可改（新建固定 short_term 由后端处理） */}
          {isEditing && (
            <div>
              <Label className="mb-1.5 block">状态</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.length === 0 ? (
                    <SelectItem value={task.status} disabled>
                      加载中…
                    </SelectItem>
                  ) : (
                    statusOptions.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.icon && !s.icon.startsWith("lucide:") ? (
                          <span className="mr-1 inline-block w-4 text-center text-sm">
                            {s.icon}
                          </span>
                        ) : (
                          <span
                            className="mr-1 inline-block h-2 w-2 rounded-full"
                            style={{ background: s.color }}
                          />
                        )}
                        {s.label}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* v2.6.23 T-1078.3：标签编辑（编辑 / 新建都可见） */}
          <div>
            <Label className="mb-1.5 block">标签</Label>
            <div className="flex flex-wrap items-center gap-1.5">
              <TagBadgeList
                tagIds={tagIds}
                tags={tags}
                maxVisible={99}
                onTagRemove={(tag) =>
                  setTagIds((prev) => prev.filter((id) => id !== tag.id))
                }
                size="sm"
              />
              <Popover open={tagPickerOpen} onOpenChange={setTagPickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    data-testid="task-form-add-tag"
                  >
                    <Plus className="mr-1 h-3 w-3" /> 添加标签
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-72 p-0"
                  align="start"
                  data-testid="task-form-tag-popover"
                >
                  <TagSuggestPopover
                    open={tagPickerOpen}
                    query=""
                    tags={tags}
                    onSelect={(tag) => {
                      setTagIds((prev) =>
                        prev.includes(tag.id) ? prev : [...prev, tag.id],
                      );
                      setTagPickerOpen(false);
                    }}
                    onCreate={async (name) => {
                      const newTag = await createTag.mutateAsync({
                        name,
                        color: DEFAULT_TAG_COLOR,
                        scope: "task",
                        parent_id: null,
                      });
                      return newTag;
                    }}
                    onClose={() => setTagPickerOpen(false)}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              任务输入框输入 # 也可快速选择 / 创建
            </p>
          </div>

          {/* 任务附件（v1.5.0：编辑模式下可上传 / 查看；v2.6.1 收件箱任务也支持） */}
          {isEditing && task && (
            <div className="space-y-1.5">
              <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                <Paperclip className="h-3 w-3" />
                任务附件
              </p>
              <AttachmentPanel
                projectId={hasProject ? projectId : "_inbox_"}
                taskId={task.id}
                category="task"
                title={`任务附件：${task.title}`}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={submit} disabled={!title.trim()}>
            {isEditing ? "保存" : "创建"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
