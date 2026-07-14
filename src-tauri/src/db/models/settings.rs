use serde::{Deserialize, Serialize};

/// AI 供应商配置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiProvider {
    pub name: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

fn default_true() -> bool {
    true
}

fn default_pomodoro_min() -> i32 {
    25
}

/// 报告调度配置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportSchedule {
    pub weekly_cron: String,
    pub monthly_cron: String,
}

/// 报告模板
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportTemplates {
    pub weekly: String,
    pub monthly: String,
    pub yearly: String,
}

/// 自动备份
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoBackup {
    pub enabled: bool,
    pub cron: String,
    pub keep_count: i32,
}

/// 提醒弹窗位置（v2.6.9 / 任务 41-23）
///
/// Some((x, y)) 表示用户拖动后的位置；None 表示使用默认右下角位置。
/// 单位：物理像素（与 main.outer_position() 返回值一致）。
pub type ReminderPopupPosition = (f64, f64);

/// 全局设置（单例）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    /// 数据目录（None 表示使用默认）
    pub data_dir: Option<String>,
    /// 备份目录（None 表示使用默认 `${data_dir}/backups`，v1.5.0）
    #[serde(default)]
    pub backup_dir: Option<String>,
    /// AI 供应商列表
    pub ai_providers: Vec<AiProvider>,
    /// 当前激活的 AI 供应商名称
    pub active_ai: Option<String>,
    /// AI 隐私模式（true：仅本地规则）
    pub ai_privacy_mode: bool,
    /// 报告调度
    pub report_schedule: ReportSchedule,
    /// 报告模板
    pub report_templates: ReportTemplates,
    /// 主题：light / dark / system
    pub theme: String,
    /// 主色 HEX
    pub accent_color: String,
    /// 通知启用
    pub notification_enabled: bool,
    /// 自动备份
    pub auto_backup: AutoBackup,
    /// 番茄钟默认时长（分钟）
    #[serde(default = "default_pomodoro_min")]
    pub pomodoro_default_minutes: i32,
    /// v2.6.9 / 任务 41-23：提醒弹窗用户拖动后的位置
    /// None = 使用默认右下角位置；Some((x, y)) = 使用用户上次拖动的位置
    #[serde(default)]
    pub reminder_popup_position: Option<ReminderPopupPosition>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            data_dir: None,
            backup_dir: None,
            ai_providers: vec![],
            active_ai: None,
            ai_privacy_mode: false,
            report_schedule: ReportSchedule {
                weekly_cron: "0 8 * * 1".to_string(),
                monthly_cron: "0 9 1 * *".to_string(),
            },
            report_templates: ReportTemplates {
                weekly: include_str!("../../../templates/weekly.md").to_string(),
                monthly: include_str!("../../../templates/monthly.md").to_string(),
                yearly: include_str!("../../../templates/yearly.md").to_string(),
            },
            theme: "dark".to_string(),
            accent_color: "#5B5BD6".to_string(),
            notification_enabled: true,
            auto_backup: AutoBackup {
                enabled: true,
                cron: "0 2 * * *".to_string(),
                keep_count: 7,
            },
            pomodoro_default_minutes: 25,
            reminder_popup_position: None,
        }
    }
}
