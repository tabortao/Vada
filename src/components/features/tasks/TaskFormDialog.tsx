import { useEffect, useState } from "react";
import { Paperclip } from "lucide-react";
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
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { Empty } from "@/components/features/common/Empty";
import type { Project } from "@/types/project";
import type { Task, TaskInput } from "@/types/task";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task: Task | null;
  projects: Project[];
  onSubmit: (input: TaskInput) => Promise<void>;
}

export function TaskFormDialog({ open, onOpenChange, task, projects, onSubmit }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [priority, setPriority] = useState<number>(2);
  const [dueDate, setDueDate] = useState<string>("");
  // 开始时间：空字符串表示"用创建时间"（后端默认），用户可自定义
  const [startedAt, setStartedAt] = useState<string>("");
  // 状态：仅编辑时可改；新建固定 todo
  const [status, setStatus] = useState<string>("todo");

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setProjectId(task.project_id ?? "");
      setPriority(task.priority);
      setDueDate(task.due_date ? task.due_date.slice(0, 16) : "");
      setStartedAt(task.started_at ? task.started_at.slice(0, 16) : "");
      setStatus(task.status);
    } else {
      setTitle("");
      setDescription("");
      setProjectId("");
      setPriority(2);
      setDueDate("");
      // 新建时开始时间留空 → 后端默认用创建时间
      setStartedAt("");
      setStatus("todo");
    }
  }, [task, open]);

  const submit = async () => {
    if (!title.trim()) return;
    await onSubmit({
      title: title.trim(),
      description: description || null,
      project_id: projectId || null,
      priority,
      due_date: dueDate ? new Date(dueDate).toISOString() : null,
      // 空字符串 → 传 null（后端 create 用默认创建时间；update 不改）
      started_at: startedAt ? new Date(startedAt).toISOString() : null,
      inbox: !projectId,
      // 仅编辑时传 status（新建固定 todo 由后端处理）
      ...(task ? { status } : {}),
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

          {/* 状态：仅编辑时可改（新建固定 todo） */}
          {isEditing && (
            <div>
              <Label className="mb-1.5 block">状态</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todo">待办</SelectItem>
                  <SelectItem value="doing">进行中</SelectItem>
                  <SelectItem value="done">已完成</SelectItem>
                  <SelectItem value="cancelled">已取消</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {/* 任务附件（v1.5.0：编辑模式下可上传 / 查看） */}
          {isEditing && task && (
            <div className="space-y-1.5">
              <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                <Paperclip className="h-3 w-3" />
                任务附件
              </p>
              {hasProject ? (
                <AttachmentPanel
                  projectId={projectId}
                  taskId={task.id}
                  title={`任务附件：${task.title}`}
                />
              ) : (
                <Empty
                  icon={<Paperclip className="h-6 w-6" />}
                  title="需先关联项目"
                  desc="将任务关联到项目后，可上传和管理附件"
                />
              )}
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
