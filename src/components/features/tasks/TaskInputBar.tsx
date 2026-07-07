import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import type { Project } from "@/types/project";
import type { TaskInput } from "@/types/task";

interface Props {
  projects: Project[];
  onCreate: (input: TaskInput) => Promise<void> | void;
}

export function TaskInputBar({ projects, onCreate }: Props) {
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim(),
        project_id: projectId || null,
        priority: 2,
        inbox: !projectId,
      });
      setTitle("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="添加任务，回车创建…"
        className="flex h-9 flex-1 rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring"
        disabled={submitting}
      />
      <Select value={projectId} onValueChange={setProjectId}>
        <SelectTrigger className="w-[160px]">
          <SelectValue placeholder="选择项目" />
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
      <Button onClick={submit} disabled={!title.trim() || submitting}>
        <Plus className="mr-1 h-4 w-4" />
        添加
      </Button>
    </div>
  );
}
