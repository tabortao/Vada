/**
 * 通知设置卡片（v2.7.10 拆分）
 *
 * - 启用桌面通知 Switch
 * - 关闭后改为应用内提示
 *
 * v2.7.10：从 src/routes/Settings.tsx 的内联 Card（"通知与提醒" L125-148）
 *          拆出独立文件，归入"通知"分类。
 */
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Power } from "lucide-react";

interface Props {
  enabled: boolean;
  onChange: (v: boolean) => void;
}

export function NotificationSection({ enabled, onChange }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Power className="h-4 w-4 text-primary" />
          通知与提醒
        </CardTitle>
        <CardDescription>任务到期、复盘提醒等桌面通知</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">启用桌面通知</div>
            <p className="text-xs text-muted-foreground">
              关闭后将通过应用内提示展示，不弹系统通知
            </p>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={onChange}
            data-testid="settings-notification-switch"
          />
        </div>
      </CardContent>
    </Card>
  );
}
