import { useEffect, useState } from "react";
import type { ClipboardEvent } from "react";
import { toast } from "sonner";
import { Bell, Paperclip, Plus } from "lucide-react";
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
import { DateTimePicker } from "@/components/ui/DateTimePicker";
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { TagSuggestPopover } from "@/components/features/tasks/TagSuggestPopover";
import type { Project } from "@/types/project";
import type { Task, TaskInput } from "@/types/task";
import { toLocalDateTimeInputValue } from "@/lib/calendarGrid";
import { useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { useTaskStatuses } from "@/hooks/useTaskStatuses";
import { useTags, useCreateTag } from "@/hooks/useTags";
import { useReminder, useSetReminder, useRemoveReminder } from "@/hooks/useReminder";
import { useUploadAttachmentBytes } from "@/hooks/useAttachments";
import { clipboardImageFileName, collectClipboardImages } from "@/lib/clipboardImages";
import { errorMessage } from "@/lib/errors";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task: Task | null;
  projects: Project[];
  /**
   * v2.15.0 T-3060：返回创建/更新后的 Task（含 id），
   * 用于新建模式时回传 task_id 以便后续 setReminder。
   * 编辑模式可以返回 null（用 task prop 的 id 兜底）。
   */
  onSubmit: (input: TaskInput) => Promise<Task | null>;
}

/** v2.6.23 T-1078.3：新建标签时默认色（与 TaskInputBar / TagManageDialog 保持一致） */
const DEFAULT_TAG_COLOR = "#A7D8F0";

/** v2.36.0：粘贴图片大小上限（IPC 以 number[] 传字节，过大易卡顿） */
const MAX_PASTE_IMAGE_BYTES = 20 * 1024 * 1024;

export function TaskFormDialog({ open, onOpenChange, task, projects, onSubmit }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [priority, setPriority] = useState<number>(2);
  // v2.16.0 T-3062：3 个时间字段改为 string | null（DateTimePicker 清空时传 null）
  const [dueDate, setDueDate] = useState<string | null>("");
  // 开始时间：null 表示"用创建时间"（后端默认），用户可自定义
  const [startedAt, setStartedAt] = useState<string | null>("");
  // v2.15.0 T-3060：提醒时间字段（编辑模式从 useReminder 加载；新建模式默认空）
  // 设置后随 onSubmit 一起保存（先 saveTask 拿到 task.id，再 setReminder / removeReminder）
  const [remindAt, setRemindAt] = useState<string | null>("");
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

  // v2.15.0 T-3060：加载已有 reminder（仅编辑模式有效，task 有 id 才查）
  const { data: existingReminder } = useReminder(task?.id);
  const setReminder = useSetReminder();
  const removeReminder = useRemoveReminder();

  // v2.36.0：粘贴图片上传（后端按 image_<时间戳>.<ext> 命名，避免同名覆盖）
  const uploadBytes = useUploadAttachmentBytes();

  /**
   * 粘贴剪贴板图片 → 任务附件
   *
   * - 仅处理 `image/*` 条目；纯文本粘贴保持浏览器默认行为
   * - 新建模式下任务尚未落库（没有 task_id），提示用户先保存
   * - 多张图片按粘贴顺序逐张上传，全部成功后提示数量
   */
  const handlePaste = async (e: ClipboardEvent<HTMLDivElement>) => {
    const files = collectClipboardImages(e.clipboardData?.items ?? []);
    if (files.length === 0) return;
    e.preventDefault();
    if (!task) {
      toast.error("请先保存任务，再粘贴图片");
      return;
    }
    // IPC 以 number[] 传字节，超大图片会明显卡顿 → 20MB 上限保护
    const accepted = files.filter((f) => f.size <= MAX_PASTE_IMAGE_BYTES);
    if (accepted.length === 0) {
      toast.error("图片过大（上限 20MB）");
      return;
    }
    if (accepted.length < files.length) {
      toast.error(`${files.length - accepted.length} 张图片超过 20MB，已跳过`);
    }
    const targetProjectId = projectId || "_inbox_";
    try {
      for (const file of accepted) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await uploadBytes.mutateAsync({
          project_id: targetProjectId,
          task_id: task.id,
          category: "task",
          file_name: clipboardImageFileName(file),
          data: Array.from(bytes),
        });
      }
      toast.success(
        accepted.length > 1 ? `已添加 ${accepted.length} 张图片` : "图片已添加为任务附件",
      );
    } catch (err) {
      toast.error(`图片上传失败：${errorMessage(err)}`);
    }
  };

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

  // v2.15.0 T-3060：编辑模式打开 / 切换任务时，从 useReminder 加载 remind_at
  // 记录**原始本地时间字符串**（与 remindAt 状态同格式），用于提交时判定「用户是否修改」
  const [originalRemindAt, setOriginalRemindAt] = useState<string | null>("");
  useEffect(() => {
    if (!task) {
      setRemindAt("");
      setOriginalRemindAt("");
      return;
    }
    // useReminder 加载完成后填充
    if (existingReminder) {
      const localValue = toLocalDateTimeInputValue(existingReminder.remind_at);
      setRemindAt(localValue);
      setOriginalRemindAt(localValue);
    } else if (existingReminder === null) {
      // 查询完成但无 reminder → 留空（不自动建议 due_date，由用户决定）
      setRemindAt("");
      setOriginalRemindAt("");
    }
  }, [task, existingReminder]);

  // v2.16.0 T-3064：编辑模式下修改 started_at 时，若 remind_at 为空则自动建议 = started_at
  // 已有 reminder 时不覆盖（用户可能故意设了不同时间）
  // 仅对编辑模式生效（新建模式 remindAt 独立控制，不在 started_at 联动）

  const handleStartedAtChange = (value: string | null) => {
    setStartedAt(value);
    if (task && !existingReminder && !remindAt && value) {
      setRemindAt(value);
    }
  };

  const handleDueDateChange = (value: string | null) => {
    setDueDate(value);
  };

  const submit = async () => {
    if (!title.trim()) return;
    const saved = await onSubmit({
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

    // v2.15.0 T-3060：保存 reminder（先 saveTask 拿到 id，再 set/remove）
    // - 新建模式：saved 是后端返回的 Task
    // - 编辑模式：saved 是更新后的 Task（可能为 null，回退到 task.id）
    // - 失败静默：reminder 是次要数据，不应阻塞主流程
    const taskId = saved?.id ?? task?.id;
    if (!taskId) return;

    try {
      if (remindAt) {
        // 解析为 ISO-8601（UTC）传给后端
        const remindIso = new Date(remindAt).toISOString();
        // 仅当用户**修改过**提醒时间才提交（避免空操作）
        // originalRemindAt 与 remindAt 都是本地时间字符串，可直接比较
        if (remindAt !== originalRemindAt) {
          await setReminder.mutateAsync({
            task_id: taskId,
            remind_at: remindIso,
          });
        }
      } else if (existingReminder) {
        // 用户清空了 remind_at，且之前有 reminder → 移除
        await removeReminder.mutateAsync({ taskId });
      }
    } catch (e) {
      // 提醒保存失败不阻塞主流程
      console.warn("[TaskFormDialog] reminder save failed:", e);
    }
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

        <div
          className="max-h-[70vh] space-y-3 overflow-y-auto px-0.5"
          onPaste={handlePaste}
        >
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
              {/* v2.16.0 T-3062：点击日历图标弹窗选择（替代 datetime-local） */}
              {/* v2.16.0 T-3064：编辑模式下，开始时间变动会自动建议提醒时间 */}
              <DateTimePicker
                value={startedAt}
                onChange={handleStartedAtChange}
                placeholder="留空则用创建时间"
                testId="task-form-started-at"
              />
              <p className="mt-1 text-[10px] text-muted-foreground">
                留空则用创建时间；修改开始时间时若提醒为空会自动建议同步
              </p>
            </div>
            <div>
              <Label className="mb-1.5 block">截止时间</Label>
              {/* v2.16.0 T-3062：同上 */}
              <DateTimePicker
                value={dueDate}
                onChange={handleDueDateChange}
                placeholder="留空表示不设置"
                testId="task-form-due-date"
              />
              <p className="mt-1 text-[10px] text-muted-foreground">
                留空表示不设置
              </p>
            </div>
          </div>

          {/* v2.15.0 T-3060：提醒时间字段（编辑模式预填，新建模式空） */}
          <div>
            <Label className="mb-1.5 flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5" />
              提醒时间
            </Label>
            {/* v2.16.0 T-3062：DateTimePicker 替换 datetime-local */}
            <DateTimePicker
              value={remindAt}
              onChange={setRemindAt}
              placeholder="留空表示不提醒"
              testId="task-form-remind-at"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              留空表示不提醒；修改截止时间时若提醒为空会自动建议同步
            </p>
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
