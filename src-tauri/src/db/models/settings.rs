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

/// v2.7.0 / T-1100：快捷录入全局快捷键
///
/// 字符串格式如 "Alt+F" / "CommandOrControl+Shift+A"。
/// `None` = 禁用快捷键（用户可在设置中关闭）。
/// 旧 settings JSON 缺该字段时由 `#[serde(default = "default_quick_add_hotkey")]` 兜底。
fn default_quick_add_hotkey() -> Option<String> {
    Some("Alt+F".to_string())
}

/// 快捷录入窗口位置（v2.7.0 / T-1100）
///
/// Some((x, y)) 表示用户拖动后的位置；None 表示使用默认居中位置。
/// 单位：物理像素（与 main.outer_position() 返回值一致）。
pub type QuickAddPopupPosition = (f64, f64);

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

/// v2.9.0：API 接入配置
///
/// 控制 Vada 内置 RESTful API 服务的启用、监听地址、端口和 Token 列表。
/// `enabled = false` 时服务不启动；启用时所有 handler 走现有 service 层。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiConfig {
    /// 是否启用 API 服务
    pub enabled: bool,
    /// 监听端口（默认 1421，避开 tauri dev 的 1420）
    pub port: u16,
    /// 绑定地址：默认 "127.0.0.1"；用户可显式切到 "0.0.0.0" 暴露局域网
    pub bind: String,
    /// Token 列表：明文存盘（本地工具可接受）
    #[serde(default)]
    pub tokens: Vec<ApiToken>,
}

/// v2.9.0：API 鉴权 Token
///
/// - `id` 为 UUID v4（前端主键）
/// - `token` 为完整 Token 字符串（仅创建时返回一次，列表中显示掩码）
/// - 软删除：`enabled = false` 即可禁用，不真正删除记录
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiToken {
    pub id: String,
    pub name: String,
    pub token: String,
    pub enabled: bool,
    pub created_at: String,
    pub last_used_at: Option<String>,
}

impl Default for ApiConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            port: 1421,
            bind: "127.0.0.1".to_string(),
            tokens: vec![],
        }
    }
}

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
    /// v2.7.0 / T-1100：快捷录入全局快捷键
    /// 字符串格式如 "Alt+F" / "CommandOrControl+Shift+A"
    /// None = 禁用快捷键（用户主动关闭）
    #[serde(default = "default_quick_add_hotkey")]
    pub quick_add_hotkey: Option<String>,
    /// v2.7.0 / T-1100：快捷录入窗口用户拖动后的位置
    /// None = 使用默认居中位置；Some((x, y)) = 使用用户上次拖动的位置
    #[serde(default)]
    pub quick_add_popup_position: Option<QuickAddPopupPosition>,
    /// v2.8.0 / 用户头像：用户在设置页上传的头像文件绝对路径
    /// None = 未设置头像，左下角显示默认 User 图标
    /// 物理文件存放在 `${data_dir}/avatars/avatar.png`（PNG 格式，最大 5MB）
    #[serde(default)]
    pub avatar_path: Option<String>,
    /// v2.9.0 / RESTful API 接入配置
    /// 默认 disabled；启用后会在 bind:port 上启动 axum HTTP 服务
    #[serde(default)]
    pub api: ApiConfig,
    /// T-3014 / v2.11.7：主窗口「关闭」按钮行为
    /// - `"tray"`：隐藏窗口到系统托盘（默认）
    /// - `"exit"`：直接退出整个应用
    /// 持久化到 settings 表；用户切换时由 `commands::settings::settings_update` 刷新 `AppState` 缓存
    #[serde(default = "default_close_action")]
    pub close_action: String,
    /// T-3031 / v2.12.1：最近备份历史
    ///
    /// 每条 = 用户「立即备份」选定的一个 ZIP 完整路径 + 时间 + 大小。
    /// 仅记录「用户主动选择的目标路径」的备份，不记录自动备份 / 旧版固定目录的备份。
    /// 持久化到 settings 表（最多保留 20 条；FIFO 截断）。
    /// 替代 v2.12.0 「打开 `${data_dir}/backups` 目录」按钮（该目录用户已不用）。
    #[serde(default)]
    pub last_backups: Vec<BackupHistoryEntry>,
    /// T-3033 / v2.13.0：MCP（Model Context Protocol）端点配置
    ///
    /// 与 RESTful API 共享同端口 1421 + 共享 ApiConfig.tokens。
    /// 启用后第三方 AI 工具（Claude Desktop / Cursor / Windsurf / Cherry Studio）
    /// 可通过 `POST/GET/DELETE /mcp`（JSON-RPC 2.0 over Streamable HTTP）
    /// 调用 Vada 全部 17 个 AI 工具。
    ///
    /// - `enabled`：是否注册 /mcp 路由（不影响 /api/v1/*）
    /// - `cors_enabled`：是否启用 CORS 层（手机 / 浏览器客户端需要）
    /// - `cors_origins`：允许的 Origin 列表；包含 `"*"` 时全放行
    #[serde(default)]
    pub mcp: McpConfig,
    /// v2.24.0：默认启动路由（应用启动后自动跳转到的页面）
    ///
    /// 取值："workbench" | "task" | "project" | "calendar" | "review" | "report"（前端用中文标签映射）
    /// 实际存路由 path（"/" / "/tasks" / "/projects" / "/calendar" / "/review" / "/reports"）
    /// 由前端 App.tsx 启动时 navigate（白名单校验后）。
    /// 旧 DB 缺字段 → `default_default_route` 兜底为 "/"
    #[serde(default = "default_default_route")]
    pub default_route: String,
    /// v2.24.0：是否开机自启
    ///
    /// 由前端 @tauri-apps/plugin-autostart 调 OS（Windows 注册表 / macOS LaunchAgent）；
    /// 后端仅在 setup 启动时按本字段做一次兜底同步。
    /// 旧 DB 缺字段 → 默认 false
    #[serde(default)]
    pub autostart_enabled: bool,
    /// v2.24.0：显示主窗口的全局快捷键
    ///
    /// 字符串格式同 quick_add_hotkey（"Alt+V" 等）。
    /// None = 禁用（用户主动关闭）。
    /// 由后端在 setup 启动时注册到 tauri-plugin-global-shortcut，
    /// 触发时调 `plugins::system_tray::show_main_window` 唤起主窗口。
    /// 旧 DB 缺字段 → `default_show_window_hotkey` 兜底为 Some("Alt+V")
    #[serde(default = "default_show_window_hotkey")]
    pub show_window_hotkey: Option<String>,
    /// v2.27.0：任务台列表视图的分组方式
    ///
    /// 取值："none" | "project" | "status" | "priority"
    /// - `none`     无分组（扁平列表，默认）
    /// - `project`  按项目分组（收件箱置顶，其余按名升序）
    /// - `status`   按任务状态分组（按状态字典顺序）
    /// - `priority` 按优先级分组（P0→P3）
    ///
    /// 由前端 Tasks 页面写入（用户切换 GroupSelector 时持久化）；
    /// 后端仅做存储，不校验取值（前端类型守卫已限定）。
    /// 旧 DB 缺字段 → `default_task_list_group_by` 兜底为 "none"
    #[serde(default = "default_task_list_group_by")]
    pub task_list_group_by: String,
    /// v2.28.5：任务台列表视图的排序键
    ///
    /// 取值与前端 `SortKey` 对齐："manual" | "due_date" | "priority" | "created_at"
    /// - `manual`     按 sort_order 字段排序（默认，配合拖拽）
    /// - `due_date`   按截止日期排序
    /// - `priority`   按优先级排序
    /// - `created_at` 按创建时间排序
    ///
    /// 由前端 Tasks 页面 SortSelector 切换后持久化；
    /// 后端仅做存储，不校验取值（前端类型守卫已限定）。
    /// 旧 DB 缺字段 → `default_task_list_sort_key` 兜底为 "manual"
    #[serde(default = "default_task_list_sort_key")]
    pub task_list_sort_key: String,
    /// v2.28.5：任务台列表视图的排序方向
    ///
    /// 取值与前端 `SortOrder` 对齐："asc" | "desc"
    /// - `asc`  升序
    /// - `desc` 降序（默认；配合 manual 时新建任务 sort_order=max+1 排最前）
    ///
    /// 设计：默认 desc 是为了让新建任务（sort_order=max+1）在 manual 排序下
    /// 出现在列表最上方（置顶任务除外），符合用户"新建任务在最上方"的期望。
    ///
    /// 旧 DB 缺字段 → `default_task_list_sort_dir` 兜底为 "desc"
    #[serde(default = "default_task_list_sort_dir")]
    pub task_list_sort_dir: String,
    /// v2.30.7：任务台默认视图（应用启动 / 首次进入任务台时展示）
    ///
    /// 取值与前端 `ViewMode` 对齐："list" | "kanban" | "timeline" | "project"
    /// - `list`     列表（默认）
    /// - `kanban`   看板
    /// - `timeline` 时间轴
    /// - `project`  项目（按项目分组的项目视图）
    ///
    /// 由「设置 → 通用 → 任务台」写入；后端仅做存储，不校验取值
    /// （前端 `ViewSwitcher` 类型守卫已限定）。
    /// 旧 DB 缺字段 → `default_task_default_view` 兜底为 "list"
    #[serde(default = "default_task_default_view")]
    pub task_default_view: String,
    /// v2.31.0 / T-3125：作息提醒 — 上班时间（"HH:mm"，24 小时制）
    ///
    /// 仅在周一至周五生效；到点后弹出一张 350×180 的鼓励卡片（v2.32.2 起）。
    /// 旧 DB 缺字段 → `default_work_start_time` 兜底为 "09:00"
    #[serde(default = "default_work_start_time")]
    pub work_start_time: String,
    /// v2.31.0 / T-3125：作息提醒 — 午休时间（"HH:mm"，24 小时制）
    ///
    /// 上午结束、去吃午饭的提醒；旧 DB 缺字段 → `default_work_lunch_time` 兜底为 "11:30"
    #[serde(default = "default_work_lunch_time")]
    pub work_lunch_time: String,
    /// v2.31.0 / T-3125：作息提醒 — 下午上班时间（"HH:mm"，24 小时制）
    ///
    /// 午休结束后回到工位的提醒；旧 DB 缺字段 → `default_work_afternoon_time` 兜底为 "14:05"
    #[serde(default = "default_work_afternoon_time")]
    pub work_afternoon_time: String,
    /// v2.31.0 / T-3125：作息提醒 — 下班时间（"HH:mm"，24 小时制）
    ///
    /// 到点后弹出"该下班啦"卡片；四个时间需按 上班 < 午休 < 下午上班 < 下班 递增，
    /// 顺序非法时整体不触发（见 `work_reminder_service::should_fire`）。
    /// 旧 DB 缺字段 → `default_work_end_time` 兜底为 "18:00"
    #[serde(default = "default_work_end_time")]
    pub work_end_time: String,
    /// v2.31.0 / T-3125：是否启用作息提醒（默认关闭，避免打扰未配置的用户）
    ///
    /// 旧 DB 缺字段 → serde 兜底 false
    #[serde(default)]
    pub work_reminder_enabled: bool,
    /// v2.31.0 / T-3125：最近一次触发标记，格式 `"YYYY-MM-DD#morning"` / `"YYYY-MM-DD#evening"`
    ///
    /// 用于同一天同一时段去重（重启应用 / 反复保存设置都不会重复弹窗）。
    /// 旧 DB 缺字段 → serde 兜底 None
    #[serde(default)]
    pub work_reminder_last_fired: Option<String>,
    /// 作息提醒卡片停留秒数（默认 5，UI 3–60）
    #[serde(default = "default_work_auto_close_seconds")]
    pub work_reminder_auto_close_seconds: u32,

    // =========================================================================
    // v2.32.0 / T-3126：喝水提醒「云朵猫补水站」
    // =========================================================================
    /// 是否启用喝水提醒（默认关闭）；仅工作日、作息时段内触发
    #[serde(default)]
    pub water_reminder_enabled: bool,
    /// 喝水提醒 — 作息开始时间（"HH:mm"），默认 "09:00"
    ///
    /// 当天首次喝水提醒固定为 `start + 5 分钟`（默认 09:05），与作息提醒错开。
    #[serde(default = "default_water_start_time")]
    pub water_start_time: String,
    /// 喝水提醒 — 作息结束时间（"HH:mm"），默认 "18:00"（不含）
    #[serde(default = "default_water_end_time")]
    pub water_end_time: String,
    /// 喝水提醒 — 午休开始时间（"HH:mm"），默认 "13:00"（该时段不提醒）
    #[serde(default = "default_water_lunch_start")]
    pub water_lunch_start: String,
    /// 喝水提醒 — 午休结束时间（"HH:mm"），默认 "14:00"
    #[serde(default = "default_water_lunch_end")]
    pub water_lunch_end: String,
    /// 喝水提醒间隔（分钟），默认 30；服务端最小按 1 处理，UI 限制 10–180
    #[serde(default = "default_water_interval_minutes")]
    pub water_interval_minutes: u32,
    /// 单次饮水记录水量（ml），默认 250；UI 限制 50–1000
    #[serde(default = "default_water_cup_ml")]
    pub water_cup_ml: i32,
    /// 上次喝水提醒时间（ISO-8601），防重启后重复弹
    #[serde(default)]
    pub water_reminder_last_fired: Option<String>,
    /// 喝水提醒卡片停留秒数（默认 10，UI 3–60）
    #[serde(default = "default_water_auto_close_seconds")]
    pub water_reminder_auto_close_seconds: u32,
    /// 站立提醒卡片停留秒数（默认 10，UI 3–60）
    #[serde(default = "default_water_auto_close_seconds")]
    pub water_stand_auto_close_seconds: u32,
    /// 是否启用「饮水后站立提醒」，默认开启
    #[serde(default = "default_true")]
    pub water_stand_reminder_enabled: bool,
    /// 饮水后多少分钟提醒站立，默认 20；UI 限制 5–60
    #[serde(default = "default_water_stand_delay_minutes")]
    pub water_stand_delay_minutes: u32,
    /// 已提醒过站立的最新饮水记录 id（每条记录只提醒一次）
    #[serde(default)]
    pub water_stand_for_log_id: Option<String>,

    /// v2.32.2：日历是否隐藏周末（周六 / 周日）
    ///
    /// true = 月视图 / 周视图只展示周一至周五；false = 展示完整 7 天（默认）。
    /// 仅影响前端渲染，不改动任务数据本身。
    /// 旧 DB 缺字段 → serde 兜底 false
    #[serde(default)]
    pub calendar_hide_weekends: bool,
    /// v2.35.1：Web 端访问配置（局域网开关）
    #[serde(default)]
    pub web: WebConfig,
}

/// v2.35.1：Web 端访问配置
///
/// - `lan_enabled = false`（默认）：仅监听 `127.0.0.1:1422`，只有本机可访问
/// - `lan_enabled = true`：监听 `0.0.0.0:1422`，同局域网设备可通过本机 IP 访问
///
/// 修改后由 `commands::web` 立即重启 Web 服务生效（无需重启应用）。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebConfig {
    #[serde(default)]
    pub lan_enabled: bool,
}

impl Default for WebConfig {
    fn default() -> Self {
        Self { lan_enabled: false }
    }
}

/// T-3033 / v2.13.0：MCP 端点配置
///
/// 与 RESTful API 共用端口 / Token，**不**单独维护 port / bind / tokens。
/// 仅控制 `/mcp` 路由是否挂载以及 CORS 行为。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpConfig {
    /// 是否启用 MCP 端点
    pub enabled: bool,
    /// 是否启用 CORS（手机远程 / 浏览器客户端场景需开启）
    pub cors_enabled: bool,
    /// 允许的 Origin 列表。
    /// 包含 `"*"` 表示全放行（`CorsLayer::allow_origin(Any)`）；
    /// 否则按列表逐项校验（每个 origin 需能被 [axum::http::HeaderValue] 接受）。
    #[serde(default = "default_cors_origins")]
    pub cors_origins: Vec<String>,
}

fn default_cors_origins() -> Vec<String> {
    vec!["*".to_string()]
}

impl Default for McpConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            // v2.13.1 / T-3033-fix：用户反馈默认开启 CORS 不安全，改为关闭
            // 本地 Claude Desktop / Cursor 等不需要 CORS；只有浏览器 / 手机远程客户端需要
            // 由用户在「允许跨域连接」开关中显式开启
            cors_enabled: false,
            cors_origins: vec!["*".to_string()],
        }
    }
}

/// T-3031 / v2.12.1：单条备份历史记录
///
/// 字段：
/// - `path`：完整 ZIP 路径（用户选定）
/// - `file_name`：仅文件名（展示用）
/// - `size_bytes`：ZIP 字节数
/// - `created_at`：ISO-8601 时间戳
/// - `total_files`：包含的文件数（仅展示用）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupHistoryEntry {
    pub path: String,
    pub file_name: String,
    pub size_bytes: u64,
    pub created_at: String,
    pub total_files: usize,
}

fn default_close_action() -> String {
    "tray".to_string()
}

/// v2.24.0：默认启动路由（"workbench" | "task" | "project" | "calendar" | "review" | "report"）
///
/// 旧 settings JSON 缺该字段时由 `#[serde(default = "default_default_route")]` 兜底为 "/"
/// （前端会按 ALLOWED 列表校验后再 navigate）。
fn default_default_route() -> String {
    "/".to_string()
}

/// v2.24.0：显示主窗口的全局快捷键（默认 Alt+V）
///
/// 字符串格式同 quick_add_hotkey（"Alt+V" / "Ctrl+Shift+A" 等）。
/// None = 禁用快捷键（用户主动关闭）。
/// 旧 settings JSON 缺该字段时由 `#[serde(default = "default_show_window_hotkey")]` 兜底。
fn default_show_window_hotkey() -> Option<String> {
    Some("Alt+V".to_string())
}

/// v2.27.0：任务台列表视图默认分组方式（"none" = 无分组，扁平列表）
///
/// 旧 settings JSON 缺该字段时由 `#[serde(default = "default_task_list_group_by")]` 兜底为 "none"。
/// 用户在前端 GroupSelector 切换后由 settings_update 持久化覆盖。
fn default_task_list_group_by() -> String {
    "none".to_string()
}

/// v2.28.5：任务台列表视图默认排序键（"manual" = 按 sort_order 字段排序）
///
/// 旧 settings JSON 缺该字段时由 `#[serde(default = "default_task_list_sort_key")]` 兜底为 "manual"。
/// 用户在前端 SortSelector 切换后由 settings_update 持久化覆盖。
fn default_task_list_sort_key() -> String {
    "manual".to_string()
}

/// v2.28.5：任务台列表视图默认排序方向（"desc" = 降序）
///
/// 默认 desc 的设计：新建任务 sort_order = max+1（最大），manual 降序下排最前
/// （置顶任务除外），符合"新建任务在最上方"的用户期望。
///
/// 旧 settings JSON 缺该字段时由 `#[serde(default = "default_task_list_sort_dir")]` 兜底为 "desc"。
fn default_task_list_sort_dir() -> String {
    "desc".to_string()
}

/// v2.30.7：任务台默认视图（"list" = 列表视图）
///
/// 旧 settings JSON 缺该字段时由 `#[serde(default = "default_task_default_view")]` 兜底为 "list"。
/// 用户在「设置 → 通用 → 任务台」切换后由 settings_update 持久化覆盖。
fn default_task_default_view() -> String {
    "list".to_string()
}

/// v2.31.0 / T-3125：作息提醒默认上班时间（09:00）
///
/// 旧 settings JSON 缺该字段时兜底为 "09:00"（仅在用户开启开关后才实际触发）。
fn default_work_start_time() -> String {
    "09:00".to_string()
}

/// v2.31.0 / T-3125：作息提醒默认下班时间（18:00）
///
/// 旧 settings JSON 缺该字段时兜底为 "18:00"（仅在用户开启开关后才实际触发）。
fn default_work_end_time() -> String {
    "18:00".to_string()
}

/// v2.31.0 / T-3125：作息提醒默认午休时间（11:30）
fn default_work_lunch_time() -> String {
    "11:30".to_string()
}

/// v2.31.0 / T-3125：作息提醒默认下午上班时间（14:05）
fn default_work_afternoon_time() -> String {
    "14:05".to_string()
}

/// v2.32.0 / T-3126：喝水提醒默认作息开始（09:00）
fn default_water_start_time() -> String {
    "09:00".to_string()
}

/// v2.32.0 / T-3126：喝水提醒默认作息结束（18:00）
fn default_water_end_time() -> String {
    "18:00".to_string()
}

/// v2.32.0 / T-3126：喝水提醒默认午休开始（13:00）
fn default_water_lunch_start() -> String {
    "13:00".to_string()
}

/// v2.32.0 / T-3126：喝水提醒默认午休结束（14:00）
fn default_water_lunch_end() -> String {
    "14:00".to_string()
}

/// v2.32.0 / T-3126：喝水提醒默认间隔（30 分钟）
fn default_water_interval_minutes() -> u32 {
    30
}

/// v2.32.0 / T-3126：默认单次饮水量（250ml）
fn default_water_cup_ml() -> i32 {
    250
}

/// v2.32.0 / T-3126：饮水后默认 20 分钟提醒站立
fn default_water_stand_delay_minutes() -> u32 {
    20
}

/// v2.32.1：作息提醒卡片默认停留 5 秒
fn default_work_auto_close_seconds() -> u32 {
    5
}

/// v2.32.1：喝水 / 站立提醒卡片默认停留 10 秒
fn default_water_auto_close_seconds() -> u32 {
    10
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
            quick_add_hotkey: Some("Alt+F".to_string()),
            quick_add_popup_position: None,
            avatar_path: None,
            api: ApiConfig {
                enabled: false,
                port: 1421,
                bind: "127.0.0.1".to_string(),
                tokens: vec![],
            },
            // T-3014 / v2.11.7：默认隐藏到托盘（用户可切换为"直接退出"）
            close_action: "tray".to_string(),
            // T-3031 / v2.12.1：最近备份历史（初始为空）
            last_backups: vec![],
            // T-3033 / v2.13.0：MCP 端点默认禁用，由用户在「设置 - MCP 工具」中启用
            mcp: McpConfig::default(),
            // v2.24.0：默认启动路由（"workbench" | ... | "report"），旧 DB 缺字段时由 serde_default 兜底
            default_route: "/".to_string(),
            // v2.24.0：是否开机自启
            autostart_enabled: false,
            // v2.24.0：显示主窗口的全局快捷键（默认 Alt+V，None = 禁用）
            show_window_hotkey: Some("Alt+V".to_string()),
            // v2.27.0：任务台列表视图分组方式（默认 "none" 无分组）
            task_list_group_by: "none".to_string(),
            // v2.28.5：任务台列表视图排序键（默认 "manual" 按 sort_order 排序）
            task_list_sort_key: "manual".to_string(),
            // v2.28.5：任务台列表视图排序方向（默认 "desc"，新建任务排最前）
            task_list_sort_dir: "desc".to_string(),
            // v2.30.7：任务台默认视图（默认 "list" 列表）
            task_default_view: "list".to_string(),
            // v2.31.0 / T-3125：作息提醒默认 09:00 / 11:30 / 14:05 / 18:00，默认关闭
            work_start_time: "09:00".to_string(),
            work_lunch_time: "11:30".to_string(),
            work_afternoon_time: "14:05".to_string(),
            work_end_time: "18:00".to_string(),
            work_reminder_enabled: false,
            work_reminder_last_fired: None,
            work_reminder_auto_close_seconds: 5,
            // v2.32.0 / T-3126：喝水提醒默认 09:00–18:00、午休 13:00–14:00、每 30 分钟、250ml、默认关闭
            water_reminder_enabled: false,
            water_start_time: "09:00".to_string(),
            water_end_time: "18:00".to_string(),
            water_lunch_start: "13:00".to_string(),
            water_lunch_end: "14:00".to_string(),
            water_interval_minutes: 30,
            water_cup_ml: 250,
            water_reminder_last_fired: None,
            water_reminder_auto_close_seconds: 10,
            water_stand_auto_close_seconds: 10,
            water_stand_reminder_enabled: true,
            water_stand_delay_minutes: 20,
            water_stand_for_log_id: None,
            // v2.32.2：日历默认显示完整 7 天（不隐藏周末）
            calendar_hide_weekends: false,
            // v2.35.1：默认仅本机访问 Web 端
            web: WebConfig::default(),
        }
    }
}
