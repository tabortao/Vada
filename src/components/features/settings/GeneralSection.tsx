/**
 * 通用设置卡片（v2.24.0 新增）
 *
 * 包含三项：
 * 1. **默认启动页**：6 个选项 button 组（工作台 / 任务台 / 项目 / 日历 / 复盘 / 报告）
 *    - 选择后通过 `onDefaultRouteChange` 触发父组件 patch({ default_route })
 *    - 实际跳转由 App.tsx 启动时读 settings.default_route 后 navigate 完成
 * 2. **任务台默认视图**（v2.30.7）：列表 / 时间轴 / 看板 / 项目 4 个选项
 *    - 选择后通过 `onTaskDefaultViewChange` patch({ task_default_view })
 *    - 任务台进入时用 `isViewMode` 守卫读取该值作为初始视图
 * 3. **日历隐藏周末**（v2.32.2）：Switch → patch({ calendar_hide_weekends })
 *    - 开启后「日历-月视图」「日历-周视图」不再渲染周六 / 周日列
 * 4. **开机自启**：Switch + 调 @tauri-apps/plugin-autostart 的 enable/disable
 *    - 切状态时同时调 `onAutostartChange` 触发父组件 patch({ autostart_enabled })
 *    - 失败时 toast.error 反馈（plugin 异常 / OS 拒绝）
 *
 * v2.24.0：从无到新增（设置侧边栏新增「通用」分类）。
 */
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Home,
  CheckSquare,
  Folder,
  Calendar as CalendarIcon,
  Brain,
  FileText,
  SlidersHorizontal,
  Power,
  List,
  ChartGantt,
  KanbanSquare,
  FolderTree,
} from "lucide-react";
import { isEnabled, enable, disable } from "@tauri-apps/plugin-autostart";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import type { Settings } from "@/types/settings";
import { DEFAULT_TASK_VIEW, type ViewMode } from "@/types/taskView";

/** 默认启动页 6 个选项（路由 path + 中文标签 + lucide 图标） */
const DEFAULT_ROUTE_OPTIONS: Array<{
  value: Settings["default_route"];
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "/", label: "工作台", Icon: Home },
  { value: "/tasks", label: "任务台", Icon: CheckSquare },
  { value: "/projects", label: "项目", Icon: Folder },
  { value: "/calendar", label: "日历", Icon: CalendarIcon },
  { value: "/review", label: "复盘", Icon: Brain },
  { value: "/reports", label: "报告", Icon: FileText },
];

interface Props {
  defaultRoute: Settings["default_route"];
  onDefaultRouteChange: (v: Settings["default_route"]) => void;
  /** 任务台默认视图（v2.30.7）；缺省按 `DEFAULT_TASK_VIEW` 兜底 */
  taskDefaultView?: ViewMode;
  onTaskDefaultViewChange: (v: ViewMode) => void;
  /** v2.32.2：日历月/周视图是否隐藏周六、周日 */
  hideWeekends: boolean;
  onHideWeekendsChange: (v: boolean) => void;
  autostartEnabled: boolean;
  onAutostartChange: (v: boolean) => void;
}

/** 任务台默认视图 4 个选项（与 ViewSwitcher 顺序一致） */
const TASK_VIEW_OPTIONS: Array<{
  value: ViewMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "list", label: "列表", Icon: List },
  { value: "timeline", label: "时间轴", Icon: ChartGantt },
  { value: "kanban", label: "看板", Icon: KanbanSquare },
  { value: "project", label: "项目", Icon: FolderTree },
];

export function GeneralSection({
  defaultRoute,
  onDefaultRouteChange,
  taskDefaultView = DEFAULT_TASK_VIEW,
  onTaskDefaultViewChange,
  hideWeekends,
  onHideWeekendsChange,
  autostartEnabled,
  onAutostartChange,
}: Props) {
  // autostart 切换 loading 态（避免快速连点 + 提示用户正在生效）
  const [autostartLoading, setAutostartLoading] = useState(false);

  /**
   * 开机自启开关切换
   * - 先调 plugin 调 OS（Windows 注册表 / macOS LaunchAgent）
   * - 成功后再 patch settings（保持 DB 与 OS 一致；失败回滚本地态）
   * - fail-soft：plugin 异常 → toast 提示但不抛错
   */
  async function handleAutostartChange(next: boolean) {
    if (autostartLoading) return;
    setAutostartLoading(true);
    try {
      if (next) {
        await enable();
      } else {
        await disable();
      }
      onAutostartChange(next);
      toast.success(next ? "已启用开机自启" : "已关闭开机自启");
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("[GeneralSection] autostart 切换失败:", e);
      toast.error(
        next ? "启用开机自启失败" : "关闭开机自启失败",
      );
    } finally {
      setAutostartLoading(false);
    }
  }

  // 启动时拉一次真实 OS 状态（首次安装应用时 settings.autostart_enabled 是 false，
  // 但用户可能通过其他方式已经开启；这里用于 UI 兜底显示，但**不会**回写 settings）
  useEffect(() => {
    let cancelled = false;
    isEnabled()
      .then((enabled) => {
        if (cancelled) return;
        if (enabled !== autostartEnabled) {
          // eslint-disable-next-line no-console
          console.info(
            `[GeneralSection] 检测到 OS autostart=${enabled}，与 settings=${autostartEnabled} 不一致，以 OS 为准`,
          );
        }
      })
      .catch(() => {
        // plugin 失败静默吞掉
      });
    return () => {
      cancelled = true;
    };
    // 仅挂载时跑一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card data-testid="settings-general-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          通用
        </CardTitle>
        <CardDescription>应用启动行为与系统级开关</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 默认启动页 */}
        <div>
          <Label className="text-xs">默认启动页</Label>
          <p className="mt-1 text-[11px] text-muted-foreground">
            应用启动后自动展示的页面（修改后下次启动生效）
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {DEFAULT_ROUTE_OPTIONS.map(({ value, label, Icon }) => (
              <button
                key={value}
                onClick={() => onDefaultRouteChange(value)}
                data-testid={`general-default-route-${value}`}
                data-selected={defaultRoute === value}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs transition-colors",
                  defaultRoute === value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card hover:bg-secondary"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <Separator />

        {/* v2.30.7：任务台默认视图 */}
        <div data-testid="general-task-default-view-section">
          <Label className="text-xs">任务台默认视图</Label>
          <p className="mt-1 text-[11px] text-muted-foreground">
            进入任务台时默认展示的视图（列表 / 时间轴 / 看板 / 项目）
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TASK_VIEW_OPTIONS.map(({ value, label, Icon }) => (
              <button
                key={value}
                onClick={() => onTaskDefaultViewChange(value)}
                data-testid={`general-task-default-view-${value}`}
                data-selected={taskDefaultView === value}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs transition-colors",
                  taskDefaultView === value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card hover:bg-secondary"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <Separator />

        {/* v2.32.2：日历隐藏周末 */}
        <div
          className="flex items-center justify-between"
          data-testid="general-hide-weekends-section"
        >
          <div>
            <Label className="flex items-center gap-1.5 text-xs">
              <CalendarIcon className="h-3.5 w-3.5" />
              日历隐藏周末
            </Label>
            <p className="mt-1 text-[11px] text-muted-foreground">
              开启后「日历-月视图」「日历-周视图」只显示周一至周五，不渲染周六、周日
            </p>
          </div>
          <Switch
            checked={hideWeekends}
            onCheckedChange={onHideWeekendsChange}
            data-testid="settings-general-hide-weekends-switch"
          />
        </div>

        <Separator />

        {/* 开机自启 */}
        <div className="flex items-center justify-between" data-testid="general-autostart-section">
          <div>
            <Label className="flex items-center gap-1.5 text-xs">
              <Power className="h-3.5 w-3.5" />
              开机自启
            </Label>
            <p className="mt-1 text-[11px] text-muted-foreground">
              操作系统启动时自动运行 Vada（Windows 注册表 / macOS LaunchAgent）
            </p>
          </div>
          <Switch
            checked={autostartEnabled}
            onCheckedChange={handleAutostartChange}
            disabled={autostartLoading}
            data-testid="settings-general-autostart-switch"
          />
        </div>
      </CardContent>
    </Card>
  );
}
