export interface AiProvider {
  name: string;
  base_url: string;
  api_key: string;
  model: string;
  enabled: boolean;
}

export interface ReportSchedule {
  weekly_cron: string;
  monthly_cron: string;
}

export interface ReportTemplates {
  weekly: string;
  monthly: string;
  yearly: string;
}

export interface AutoBackup {
  enabled: boolean;
  cron: string;
  keep_count: number;
}

export interface Settings {
  data_dir: string | null;
  /** 备份目录（null = 默认 `${data_dir}/backups`，v1.5.0） */
  backup_dir: string | null;
  ai_providers: AiProvider[];
  active_ai: string | null;
  ai_privacy_mode: boolean;
  report_schedule: ReportSchedule;
  report_templates: ReportTemplates;
  theme: string;
  accent_color: string;
  notification_enabled: boolean;
  auto_backup: AutoBackup;
  /** 番茄钟默认时长（分钟） */
  pomodoro_default_minutes: number;
  /** v2.7.0 / T-1100：快捷录入全局快捷键（如 "Alt+F"），null = 禁用 */
  quick_add_hotkey: string | null;
  /** v2.7.0 / T-1100：快捷录入窗口位置（拖动后保存），null = 默认居中 */
  quick_add_popup_position: [number, number] | null;
  /** v2.8.0：用户头像文件绝对路径（设置页上传后写入） */
  avatar_path: string | null;
  /** v2.9.0：RESTful API 接入配置 */
  api: ApiConfig;
  /** T-3014 / v2.11.7：主窗口「关闭」按钮行为
   * - "tray"：隐藏到系统托盘（默认）
   * - "exit"：直接退出应用
   */
  close_action: "tray" | "exit";
}

export interface ApiToken {
  id: string;
  name: string;
  /** 完整 Token 字符串（仅创建时返回一次；列表中显示掩码） */
  token: string;
  enabled: boolean;
  /** ISO-8601 创建时间 */
  created_at: string;
  /** ISO-8601 最后使用时间，未使用过为 null */
  last_used_at: string | null;
}

export interface ApiConfig {
  enabled: boolean;
  port: number;
  bind: string;
  tokens: ApiToken[];
}
