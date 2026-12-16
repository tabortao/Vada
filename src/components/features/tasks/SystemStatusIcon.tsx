/**
 * 系统状态图标（v2.38.1 任务台 UI 美化）
 *
 * 区分「系统固定状态图标」与「用户自定义 Emoji（如标签 Emoji）」：
 * - 非动森主题：5 个标准状态（doing / short_term / long_term / done / cancelled）
 *   统一使用 Lucide 线性图标，单色跟随 currentColor（主题 token）
 * - 动森主题（html.theme-animal-island）：保留该主题专属 Emoji 图标
 * - 自定义状态（不在 5 个标准 value 内）：保留用户自定义 Emoji，不强制替换
 */
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Hourglass,
  ListTodo,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";

const STANDARD_LUCIDE: Record<string, LucideIcon> = {
  // 兼容两套标准 value（doing / todo / in_progress 均为「进行中/待办」）
  doing: Hourglass,
  in_progress: Hourglass,
  todo: ListTodo,
  short_term: ListTodo,
  long_term: CalendarClock,
  done: CheckCircle2,
  cancelled: Ban,
};

/** 当前是否为动森主题（主题类挂在 html.theme-animal-island 上） */
export function isAnimalIslandTheme(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("theme-animal-island")
  );
}

interface Props {
  /** 状态 value（doing / short_term / long_term / done / cancelled / 自定义） */
  value: string;
  /** 数据库里保存的图标（emoji 或 lucide:xxx），用于动森主题 / 自定义状态 */
  icon?: string | null;
  /** 图标尺寸类，默认 h-3.5 w-3.5 */
  className?: string;
  /** 是否为 completed 类型状态（自定义完成状态也可用对勾图标） */
  completed?: boolean;
}

/** 渲染系统状态图标：标准状态走 Lucide（动森主题除外），自定义状态保留 Emoji */
export function SystemStatusIcon({ value, icon, className, completed }: Props) {
  const Lucide = STANDARD_LUCIDE[value] ?? (completed ? CheckCircle2 : undefined);
  const animal = isAnimalIslandTheme();
  if (Lucide && !animal) {
    return (
      <Lucide
        className={cn("h-3.5 w-3.5 flex-shrink-0", className)}
        aria-hidden
      />
    );
  }
  if (icon && !icon.startsWith("lucide:")) {
    return (
      <span className={cn("text-sm leading-none", className)} aria-hidden>
        {icon}
      </span>
    );
  }
  if (Lucide) {
    return (
      <Lucide
        className={cn("h-3.5 w-3.5 flex-shrink-0", className)}
        aria-hidden
      />
    );
  }
  return null;
}
