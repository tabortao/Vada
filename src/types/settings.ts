import type { ViewMode } from "@/types/taskView";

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
  /** T-3031 / v2.12.1：最近备份历史（仅用户主动备份的 ZIP） */
  last_backups: BackupHistoryEntry[];
  /** T-3033 / v2.13.0：MCP（Model Context Protocol）端点配置
   * - 与 RESTful API 共享同端口 1421 + 共享 ApiConfig.tokens
   * - 启用后第三方 AI 工具可调用 Vada 全部 17 个 AI 工具
   */
  mcp: McpConfig;
  /** v2.24.0：默认启动页（6 个选项之一） */
  default_route: "/" | "/tasks" | "/projects" | "/calendar" | "/review" | "/reports";
  /** v2.24.0：是否开机自启 */
  autostart_enabled: boolean;
  /** v2.24.0：显示主窗口的全局快捷键，null = 禁用 */
  show_window_hotkey: string | null;
  /** v2.27.0：任务台列表视图分组方式
   *
   * 取值："none" | "project" | "status" | "priority"
   * - `none`     无分组（扁平列表，默认）
   * - `project`  按项目分组（收件箱置顶）
   * - `status`   按状态分组（按状态字典顺序）
   * - `priority` 按优先级分组（P0→P3）
   *
   * 由用户在任务台 GroupSelector 切换后持久化；旧 DB 缺字段时后端 serde 默认 "none"。
   */
  task_list_group_by: string;
  /** v2.28.5：任务台列表视图排序键
   *
   * 取值与前端 `SortKey` 对齐："manual" | "due_date" | "priority" | "created_at"
   * - `manual`     按 sort_order 字段排序（默认，配合拖拽）
   * - `due_date`   按截止日期排序
   * - `priority`   按优先级排序
   * - `created_at` 按创建时间排序
   *
   * 由用户在任务台 SortSelector 切换后持久化；旧 DB 缺字段时后端 serde 默认 "manual"。
   */
  task_list_sort_key: string;
  /** v2.28.5：任务台列表视图排序方向
   *
   * 取值与前端 `SortOrder` 对齐："asc" | "desc"
   * - `asc`  升序
   * - `desc` 降序（默认；配合 manual 时新建任务 sort_order=max+1 排最前）
   *
   * 默认 desc 设计：新建任务出现在列表最上方（置顶任务除外）。
   * 旧 DB 缺字段时后端 serde 默认 "desc"。
   */
  task_list_sort_dir: string;
  /** v2.30.7：任务台默认视图（设置 → 通用 → 任务台）
   *
   * 取值与 `ViewMode` 对齐："list" | "timeline" | "kanban" | "project"
   * - 应用进入任务台时按此值初始化视图
   * - 旧 DB 缺字段时后端 serde 默认 "list"
   */
  task_default_view: ViewMode;
  /** v2.31.0 / T-3125：作息提醒上班时间（"HH:mm"，24 小时制），默认 "09:00"
   *
   * 到点后（工作日）在主屏幕中上方弹出鼓励卡片，30 分钟宽限内只触发一次。
   */
  work_start_time: string;
  /** v2.31.0 / T-3125：作息提醒午休时间（"HH:mm"），默认 "11:30"
   *
   * 上午结束提醒：去吃午饭。
   */
  work_lunch_time: string;
  /** v2.31.0 / T-3125：作息提醒下午上班时间（"HH:mm"），默认 "14:05"
   *
   * 午休结束提醒：回到工位继续推进。
   */
  work_afternoon_time: string;
  /** v2.31.0 / T-3125：作息提醒下班时间（"HH:mm"，24 小时制），默认 "18:00"
   *
   * 到点后弹出"该下班啦"卡片；四个时间需按 上班 < 午休 < 下午上班 < 下班 递增。
   */
  work_end_time: string;
  /** v2.31.0 / T-3125：是否启用作息提醒（仅周一至周五；默认关闭） */
  work_reminder_enabled: boolean;
  /** v2.31.0 / T-3125：最近一次触发标记 "YYYY-MM-DD#morning|evening"（同日去重用）
   *
   * 由后端写入，前端只读（设置页不需要展示 / 修改）。
   */
  work_reminder_last_fired: string | null;
  /** v2.32.1：作息提醒卡片停留秒数（默认 5，3–60） */
  work_reminder_auto_close_seconds: number;
  /** v2.32.0 / T-3126：是否启用喝水提醒（仅工作日 / 作息时段内；默认关闭） */
  water_reminder_enabled: boolean;
  /** v2.32.0 / T-3126：喝水提醒作息开始时间（"HH:mm"），默认 "09:00" */
  water_start_time: string;
  /** v2.32.0 / T-3126：喝水提醒作息结束时间（"HH:mm"），默认 "18:00"（不含） */
  water_end_time: string;
  /** v2.32.0 / T-3126：午休开始时间（"HH:mm"），默认 "13:00"（该时段不提醒） */
  water_lunch_start: string;
  /** v2.32.0 / T-3126：午休结束时间（"HH:mm"），默认 "14:00" */
  water_lunch_end: string;
  /** v2.32.0 / T-3126：提醒间隔（分钟），默认 30；UI 限制 10–180 */
  water_interval_minutes: number;
  /** v2.32.0 / T-3126：单次饮水记录水量（ml），默认 250；UI 限制 50–1000 */
  water_cup_ml: number;
  /** v2.32.0 / T-3126：上次喝水提醒时间（ISO，后端写入，前端只读） */
  water_reminder_last_fired: string | null;
  /** v2.32.1：喝水提醒卡片停留秒数（默认 10，3–60） */
  water_reminder_auto_close_seconds: number;
  /** v2.32.1：站立提醒卡片停留秒数（默认 10，3–60） */
  water_stand_auto_close_seconds: number;
  /** v2.32.0 / T-3126：是否启用「饮水后站立提醒」，默认开启 */
  water_stand_reminder_enabled: boolean;
  /** v2.32.0 / T-3126：饮水后多少分钟提醒站立，默认 20；UI 限制 5–60 */
  water_stand_delay_minutes: number;
  /** v2.32.0 / T-3126：已提醒过站立的最新饮水记录 id（后端写入，前端只读） */
  water_stand_for_log_id: string | null;
  /** v2.32.2：日历是否隐藏周末（周六 / 周日）
   *
   * true = 「日历-月视图」「日历-周视图」只展示周一至周五；false = 展示完整 7 天（默认）。
   * 由设置 → 通用 → 日历显示 切换后持久化；旧 DB 缺字段时后端 serde 默认 false。
   */
  calendar_hide_weekends: boolean;
  /** v2.35.1：Web 端访问配置（局域网开关） */
  web: WebConfig;
}

/** v2.35.1：Web 端访问配置
 *
 * - lan_enabled = false（默认）：仅监听 127.0.0.1:1422，本机访问
 * - lan_enabled = true：监听 0.0.0.0:1422，同局域网设备可通过本机 IP 访问
 */
export interface WebConfig {
  lan_enabled: boolean;
}

/** v2.35.1：Web 端访问信息（web_config_get / web_config_set 返回值） */
export interface WebConfigInfo {
  lan_enabled: boolean;
  port: number;
  password_set: boolean;
  urls: string[];
  lan_ip: string | null;
}

export interface BackupHistoryEntry {
  path: string;
  file_name: string;
  size_bytes: number;
  created_at: string;
  total_files: number;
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

/** T-3033 / v2.13.0：MCP 端点配置
 *
 * 与 RESTful API 共享端口和 Token；
 * 仅控制 `/mcp` 路由是否挂载以及 CORS 行为。
 */
export interface McpConfig {
  /** 是否启用 /mcp 端点（不影响 /api/v1/*） */
  enabled: boolean;
  /** 是否启用 CORS（手机远程 / 浏览器客户端需开启） */
  cors_enabled: boolean;
  /** 允许的 Origin 列表；包含 `"*"` 时全放行 */
  cors_origins: string[];
}
