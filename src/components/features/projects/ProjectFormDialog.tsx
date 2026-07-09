import { useEffect, useState } from "react";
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
import type { Project, ProjectInput } from "@/types/project";
import { PROJECT_TYPE_LABELS, PROJECT_PHASE_LABELS } from "@/lib/format";
import { PROJECT_COLOR_PALETTE, resolveProjectColor } from "@/lib/projectColors";
import { cn } from "@/lib/cn";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project: Project | null;
  onSubmit: (input: ProjectInput) => Promise<void>;
}

export function ProjectFormDialog({ open, onOpenChange, project, onSubmit }: Props) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState("other");
  const [phase, setPhase] = useState("pre_consult");
  const [client, setClient] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [notes, setNotes] = useState("");
  const [color, setColor] = useState<string | null>(null);

  useEffect(() => {
    if (project) {
      setName(project.name);
      setCode(project.code ?? "");
      setType(project.type);
      setPhase(project.phase);
      setClient(project.client ?? "");
      setStartDate(project.start_date ?? "");
      setEndDate(project.end_date ?? "");
      setNotes(project.notes ?? "");
      setColor(project.color ?? null);
    } else {
      setName("");
      setCode("");
      setType("other");
      setPhase("pre_consult");
      setClient("");
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate("");
      setNotes("");
      setColor(PROJECT_COLOR_PALETTE[0]);
    }
  }, [project, open]);

  const submit = async () => {
    if (!name.trim()) return;
    await onSubmit({
      name: name.trim(),
      code: code || null,
      type,
      phase,
      client: client || null,
      start_date: startDate || null,
      end_date: endDate || null,
      notes: notes || null,
      color: color || null,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{project ? "编辑项目" : "新建项目"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="mb-1.5 block">项目名 *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">项目代号</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="可选" />
            </div>
            <div>
              <Label className="mb-1.5 block">客户</Label>
              <Input value={client} onChange={(e) => setClient(e.target.value)} placeholder="可选" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">项目类型</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PROJECT_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">项目阶段</Label>
              <Select value={phase} onValueChange={setPhase}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PROJECT_PHASE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">起始日期</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">截止日期</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <div>
            <Label className="mb-1.5 block">项目颜色（用于日历区分）</Label>
            <div className="flex flex-wrap items-center gap-2" data-testid="project-color-picker">
              {PROJECT_COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  title={c}
                  aria-label={`选择颜色 ${c}`}
                  data-testid={`project-color-swatch-${c.replace("#", "")}`}
                  className={cn(
                    "h-7 w-7 rounded-full border-2 transition-all hover:scale-110",
                    resolveProjectColor(color) === c
                      ? "border-foreground ring-2 ring-primary ring-offset-1"
                      : "border-transparent"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
              {/* 自定义颜色输入 */}
              <input
                type="color"
                value={resolveProjectColor(color)}
                onChange={(e) => setColor(e.target.value)}
                title="自定义颜色"
                aria-label="自定义颜色"
                data-testid="project-color-custom"
                className="h-7 w-7 cursor-pointer rounded-full border-2 border-border bg-transparent p-0"
              />
              {/* 清除颜色 */}
              <button
                type="button"
                onClick={() => setColor(null)}
                title="不设置颜色"
                aria-label="不设置颜色"
                data-testid="project-color-clear"
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] text-muted-foreground hover:scale-110",
                  color === null ? "border-foreground" : "border-border"
                )}
              >
                ×
              </button>
            </div>
          </div>

          <div>
            <Label className="mb-1.5 block">备注</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="（可选）"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={submit} disabled={!name.trim()}>
            {project ? "保存" : "创建"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
