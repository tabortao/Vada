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
}
