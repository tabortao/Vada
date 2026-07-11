import { useMemo } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProjects } from "@/hooks/useProjects";
import type { ProjectScope } from "@/types/report";

interface ProjectScopePickerProps {
  /** 当前选中的 scope */
  value: ProjectScope;
  /** 切换 scope 回调 */
  onChange: (v: ProjectScope) => void;
  /** 是否同时显示「全部项目」选项（默认 true） */
  allowAll?: boolean;
  /** 自定义类名 */
  className?: string;
}

/**
 * 项目范围选择器（v2.5.0 / T-1029）
 *
 * - 默认值 = 全部项目
 * - 切换项目 → 触发历史列表重新拉
 *
 * @example
 * <ProjectScopePicker value={scope} onChange={setScope} />
 */
export function ProjectScopePicker({
  value,
  onChange,
  allowAll = true,
  className,
}: ProjectScopePickerProps) {
  const { data: projects = [], isLoading } = useProjects();

  // 防止 invalid value：若当前 project_id 不在项目列表里，自动兜底为 "all"
  const safeValue = useMemo(() => {
    if (value.kind === "all") return "all";
    if (projects.find((p) => p.id === value.project_id)) {
      return value.project_id;
    }
    return "all";
  }, [value, projects]);

  return (
    <div
      className={className ?? "flex items-center gap-2"}
      data-testid="project-scope-picker"
    >
      <span className="text-[11px] text-muted-foreground">项目范围：</span>
      <Select
        value={safeValue}
        onValueChange={(v) => {
          if (v === "all") {
            onChange({ kind: "all" });
          } else {
            onChange({ kind: "project", project_id: v });
          }
        }}
      >
        <SelectTrigger className="h-7 w-[180px] text-[11px]" data-testid="scope-trigger">
          <SelectValue placeholder="选择范围" />
        </SelectTrigger>
        <SelectContent>
          {allowAll && (
            <SelectItem value="all" data-testid="scope-option-all">
              全部项目
            </SelectItem>
          )}
          {isLoading ? (
            <SelectItem value="__loading" disabled>
              加载中…
            </SelectItem>
          ) : (
            projects.map((p) => (
              <SelectItem
                key={p.id}
                value={p.id}
                data-testid={`scope-option-${p.id}`}
              >
                {p.name}
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  );
}
