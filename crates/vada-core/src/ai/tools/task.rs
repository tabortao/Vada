//! AI 工具 — 任务管理 9 个工具（v2.18.0：新增 purge_task / restore_task，list_tasks 加 trash 参数）
//!
//! | 工具 | 用途 | 对应 service |
//! | --- | --- | --- |
//! | `list_tasks` | 列出任务（带过滤） | TaskService::list |
//! | `get_task` | 获取任务详情 | TaskService::get |
//! | `create_task` | 创建任务 | TaskService::create |
//! | `update_task` | 更新任务 | TaskService::update |
//! | `complete_task` | 完成任务 | TaskService::complete |
//! | `delete_task` | 软删除任务（v2.18.0：进入垃圾桶，可恢复） | TaskService::delete |
//! | `purge_task` | v2.18.0：永久删除任务（不可逆） | TaskService::purge |
//! | `restore_task` | v2.18.0：恢复软删除任务 | TaskService::restore |
//! | `count_tasks` | v2.16.0：5+2 视图任务数量 | TaskService::count_by_view |
//!
//! 写操作（create/update/complete/delete/purge/restore）成功后 emit `task:updated` 事件。

use async_trait::async_trait;
use serde_json::{json, Value};

use crate::db::models::task::{TaskFilter, TaskInput, TaskUpdate};
use crate::services::project_service::ProjectService;
use crate::services::task_service::TaskService;
use crate::utils::error::{AppError, CmdResult};

use super::{Tool, ToolContext, ToolHandler, ToolResult};

// =============================================================================
// list_tasks
// =============================================================================

pub struct ListTasks;

#[async_trait]
impl ToolHandler for ListTasks {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let mut filter: TaskFilter = serde_json::from_value(args.clone())
            .map_err(|e| AppError::Invalid(format!("list_tasks 参数错误: {e}")))?;

        // v2.13.1 / T-3033-fix：聚合别名状态映射
        // - AI 容易按"自然语言"传 `todo` / `in_progress` / `active` / `未完成`，
        //   但 Vada 字典（v2.6.20）实际只有 doing/short_term/long_term/done/cancelled
        // - 在工具层统一映射到 status_in，service 层用 IN 查询
        // - `all` / 空 / None 透传 → status_in 留空 → 不过滤状态
        if let Some(s) = filter.status.as_deref() {
            let normalized = match s.trim().to_ascii_lowercase().as_str() {
                "active" | "未完成" | "unfinished" | "pending" | "open" => Some(vec![
                    "doing".to_string(),
                    "short_term".to_string(),
                    "long_term".to_string(),
                ]),
                "todo" | "in_progress" | "in-progress" | "inprogress" => {
                    // AI 误以为是"待办" → 实际映射为 active 全集
                    Some(vec![
                        "doing".to_string(),
                        "short_term".to_string(),
                        "long_term".to_string(),
                    ])
                }
                "all" | "" => None,
                // 已知系统状态：doing / short_term / long_term / done / cancelled → 透传
                // 未知值：透传，让 service 层报错提示（在 status filter 处）
                other => {
                    // 把原始值塞进 status_in（单元素），与下方"未知值"统一走 IN 查询
                    Some(vec![other.to_string()])
                }
            };
            if let Some(list) = normalized {
                filter.status_in = Some(list);
                filter.status = None; // 让 service 走 status_in 分支
            } else {
                // "all" / "" → 不按状态过滤
                filter.status = None;
            }
        }

        // v2.18.0：trash 参数已通过 serde 自动反序列化到 filter.deleted
        // - args.trash == true → filter.deleted = Some(true) → 仅返回垃圾桶任务
        // - 不传 / false → filter.deleted = None → 默认仅返回正常任务（向后兼容）

        let svc = TaskService::new(ctx.db.clone());
        let tasks = svc.list(filter).await?;
        serde_json::to_value(tasks).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn list_tasks_tool() -> Tool {
    Tool {
        name: "list_tasks",
        description: "列出任务（带可选过滤）。返回 JSON 数组，每项含 id/title/status/priority/due_date/project_id/deleted_at 等。\n\nv2.18.0：新增 `trash` 参数（true=仅垃圾桶中的软删除任务）。",
        parameters: json!({
            "type": "object",
            "properties": {
                "project_id": {"type": "string", "description": "按项目 ID 过滤"},
                "status": {
                    "type": "string",
                    "description": "按状态过滤。可选值：active（未完成，含 doing/short_term/long_term 三种 active 类）/ doing / short_term / long_term / done / cancelled。不传或传 null/空 = 返回全部。",
                    "enum": ["active", "doing", "short_term", "long_term", "done", "cancelled", "todo", "in_progress", "all"]
                },
                "priority": {"type": "integer", "minimum": 0, "maximum": 3, "description": "按优先级过滤 0=低 1=中 2=高 3=紧急"},
                "inbox": {"type": "boolean", "description": "true=仅收件箱任务"},
                "search": {"type": "string", "description": "按标题/描述模糊搜索"},
                "due_before": {"type": "string", "format": "date", "description": "截止日期早于 YYYY-MM-DD"},
                "due_after": {"type": "string", "format": "date", "description": "截止日期晚于 YYYY-MM-DD"},
                "tag_id": {"type": "string", "description": "按标签 ID 过滤"},
                "trash": {"type": "boolean", "description": "v2.18.0：true=仅垃圾桶中的软删除任务（用户问「最近删了什么」时使用）", "default": false}
            },
            "required": []
        }),
        handler: std::sync::Arc::new(ListTasks),
    }
}

// =============================================================================
// get_task
// =============================================================================

pub struct GetTask;

#[async_trait]
impl ToolHandler for GetTask {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("get_task 缺少 id".to_string()))?;
        let svc = TaskService::new(ctx.db.clone());
        let task = svc.get(id).await?;
        serde_json::to_value(task).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn get_task_tool() -> Tool {
    Tool {
        name: "get_task",
        description: "按 ID 获取任务详情。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "任务 ID（UUID，从 list_tasks 获取）"}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(GetTask),
    }
}

// =============================================================================
// create_task
// =============================================================================

pub struct CreateTask;

#[async_trait]
impl ToolHandler for CreateTask {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let mut input: TaskInput = serde_json::from_value(args.clone())
            .map_err(|e| AppError::Invalid(format!("create_task 参数错误: {e}")))?;

        // v2.13.3 / T-3033-fix3：服务端时间合理性校验（**软自动修正**，替代 v2.13.2 硬拒绝）
        // - v2.13.1：仅 warn，AI 不改 → 脏数据落库
        // - v2.13.2：硬拒绝，体验差 → 任务直接创建失败
        // - v2.13.3：自动修正 + warning，**任务照常创建**（保留 AI 推断的时分秒与时区，
        //   替换为服务端当前日期），同时在响应里附 `warning` 字段让 AI 看到
        //   → 任务创建成功（用户开心）+ AI 学习（下次会自己改对）
        let correction_warning = if let Some(due) = &input.due_date {
            match validate_due_date_plausible(due) {
                Ok(Some(c)) => {
                    tracing::warn!(
                        "create_task due_date 自动修正: '{}' → '{}' (LLM 幻觉)",
                        due, c.corrected
                    );
                    input.due_date = Some(c.corrected);
                    Some(c.warning)
                }
                Ok(None) => None,
                Err(e) => return Err(AppError::Invalid(format!("create_task due_date 无效: {e}"))),
            }
        } else {
            None
        };

        // v2.26.1 / T-3094-1：项目 ID 存在性软校验
        // - LLM 幻觉传了不存在的 project_id → 降级为收件箱（inbox=true, project_id=None）
        // - 在响应附 _warning 字段，让 AI 下次先调 list_projects
        // - 沿用 v2.13.3 due_date 软修正策略：不阻断 AI、给 AI 学习机会
        let project_warning = validate_project_id_exists(&ctx.db, &mut input).await;

        let svc = TaskService::new(ctx.db.clone());
        let task = svc.create(input).await?;
        let _ = ctx.sink.emit_json("task:updated", &task);

        // v2.26.1 / T-3094-1：合并 due_date 修正 + project_id 降级两个 warning
        let mut result = serde_json::to_value(&task)
            .map_err(|e| AppError::Other(format!("序列化失败: {e}")))?;
        let combined_warning = match (correction_warning, project_warning) {
            (Some(a), Some(b)) => Some(format!("{a}\n{b}")),
            (Some(a), None) => Some(a),
            (None, Some(b)) => Some(b),
            (None, None) => None,
        };
        if let Some(warning) = combined_warning {
            if let Some(obj) = result.as_object_mut() {
                obj.insert("_warning".to_string(), serde_json::Value::String(warning));
            }
        }
        Ok(result)
    }
}

/// v2.26.1 / T-3094-1：项目 ID 存在性软校验
///
/// 抽成 `pub(crate)` 纯函数便于单测（不依赖 `ToolContext.app` 的 `MockRuntime`）。
/// 行为：
/// - `input.project_id` 为 `None` → 直接返回 `None`（不校验）
/// - DB 中找到该项目 → 返回 `None`（不警告）
/// - DB 中**找不到**该项目 → 清空 `project_id` + 设 `inbox=true` + 返回警告文案
pub(crate) async fn validate_project_id_exists(
    db: &std::sync::Arc<sea_orm::DatabaseConnection>,
    input: &mut TaskInput,
) -> Option<String> {
    // 先 clone 一份避免借用冲突（之后还要修改 input.project_id）
    let pid = input.project_id.clone()?;
    let svc = ProjectService::new(db.clone());
    match svc.get(&pid).await {
        Ok(_) => None,
        Err(_) => {
            tracing::warn!(
                "create_task project_id '{}' 不存在，自动降级为收件箱（LLM 幻觉）",
                pid
            );
            input.project_id = None;
            input.inbox = true;
            Some(format!(
                "⚠️ 项目 ID \"{pid}\" 在数据库中不存在，已自动转为收件箱。请下次调用 create_task 前先调 list_projects 获取有效项目 ID。"
            ))
        }
    }
}

/// v2.13.3 / T-3033-fix3：due_date 自动修正结果
///
/// LLM 传了一个"明显异常"的日期（典型时间幻觉：过去 > 30 天 或 未来 > 365 天）
/// 时，服务端不阻断，而是：
/// 1. 保留 AI 推断的**时分秒**（往往是对的，例如"中午12点"的 12:00:00）
/// 2. 保留 AI 提供的**时区**（用户本地时区）
/// 3. 替换**日期部分**为服务端当前日期
/// 4. 在响应里返回 `warning`，让 AI 知道发生了修正
#[derive(Debug, Clone, PartialEq)]
pub struct DueDateCorrection {
    /// 修正后的完整 ISO-8601 字符串（保留时分秒 + 时区，使用服务端当前日期）
    pub corrected: String,
    /// 警告信息（中文 + server_now + 修正说明）
    pub warning: String,
}

/// v2.13.3 / T-3033-fix3：due_date 服务端时间合理性检查（**软自动修正**）
///
/// 规则：
/// - 解析失败（不是合法 ISO-8601）→ 返回 `Err`（阻断，因为没法修正）
/// - 距服务端 `now` 在过去 > 30 天 → 返回 `Ok(Some(correction))`（自动修正）
/// - 距服务端 `now` 在未来 > 365 天 → 返回 `Ok(Some(correction))`（自动修正）
/// - 其它情况 → 返回 `Ok(None)`（按原样使用）
///
/// 设计哲学（参考 Omi #4841 / Squad #960 / Ansvisor #136）：
/// - **绝不硬拒绝**：用户最痛恨"任务创建失败"；服务端应尽力帮用户完成意图
/// - **保留 AI 推断的时分秒**：LLM 经常把"中午12点"正确解析为 12:00:00，
///   错的只是日期。这种情况下保留时分秒 + 替换日期 = 用户本意
/// - **保留时区**：用户口语里的"中午"指的是本地时区，不应该被服务端强制改 UTC
/// - **始终返回 warning**：让 LLM 看到，下次自己改对
fn validate_due_date_plausible(due: &str) -> Result<Option<DueDateCorrection>, String> {
    // 1. 解析 ISO-8601
    let parsed = chrono::DateTime::parse_from_rfc3339(due)
        .map_err(|e| format!("'{due}' 不是合法 ISO-8601（{e}）。请使用 'YYYY-MM-DDTHH:MM:SS+08:00' 格式"))?;

    // 2. 计算与 now 的差距
    let now = chrono::Utc::now();
    let server_now = now.to_rfc3339();
    let parsed_utc = parsed.with_timezone(&chrono::Utc);
    let delta_secs = (parsed_utc - now).num_seconds();
    let abs_secs = delta_secs.unsigned_abs();

    // 3. 异常检测：过去 > 30 天 或 未来 > 365 天
    let too_far_past = delta_secs < 0 && abs_secs > 30 * 86_400;
    let too_far_future = delta_secs > 0 && abs_secs > 365 * 86_400;
    if !too_far_past && !too_far_future {
        return Ok(None);
    }

    // 4. 自动修正：保留时分秒 + 时区，替换日期为服务端当前
    let time_of_day = parsed.format("%H:%M:%S").to_string();
    let tz = parsed.format("%:z").to_string(); // "+08:00" 或 "Z"
    let now_date = now.format("%Y-%m-%d").to_string();
    let corrected = format!("{now_date}T{time_of_day}{tz}");

    let days = abs_secs / 86_400;
    let direction_zh = if too_far_past { "过去" } else { "未来" };
    let warning = format!(
        "⚠️ 时间自动修正：原始 due_date '{due}' 距服务端当前时间 {server_now} 已在{direction_zh} {days} 天（典型 LLM 训练数据时间幻觉）。\
         已保留 AI 推断的时分秒 {time_of_day} 与时区 {tz}，仅将日期替换为服务端当前日期。\
         修正后 = '{corrected}'。如需其他时间请用户用具体日期说明。",
    );

    Ok(Some(DueDateCorrection { corrected, warning }))
}

fn create_task_tool() -> Tool {
    Tool {
        name: "create_task",
        description: "创建任务。必填：title。\n\n**铁律（v2.26.2 / T-3095-3 — 反口头承诺）**：当用户表达任何创建任务的意图（「任务」「创建任务」「记一下」「提醒我…」「明天要 X」等）→ **必须**实际调用本工具写入数据库；**严禁**只在文字中说「已创建」而不调工具。\n\n**时间字段 3 条规则（必读）**：\n1. 用户说的「明确时间」→ 填 `started_at`（任务开始时间），**不要**填 `due_date`\n2. 用户没说截止时间 → `due_date` 传 `null`（不要瞎猜）\n3. `started_at` 存在时，服务端**自动**以它作为提醒时间建准点提醒（无需 AI 设提醒）\n\n**示例**：\n- 「明天早上 8 点去跑步」→ 先调 get_current_time 拿 current_date → 算出明天日期 → `started_at=\"明天T08:00:00+08:00\"`, `due_date=null` → 服务端自动建 8:00 提醒\n- 「下周一开会」→ `started_at=\"下周一T09:00:00+08:00\"`, `due_date=null`（未说具体几点则用 09:00）\n\n**反幻觉**：传 `started_at` 前先调 `get_current_time` 拿 `current_date` 算相对日期。若仍传了异常日期（过去>30天 / 未来>365天），服务端会软修正（保留时分秒+时区，替换日期为今天），响应 `_warning` 字段会告知。\n\n**项目 ID 规则（v2.26.1 / T-3094-1）**：`project_id` 必须先调用 `list_projects` 获取有效 ID。若提供的 ID 不存在，服务端会自动转为收件箱（`project_id=null`, `inbox=true`）并在响应附 `_warning`。",
        parameters: json!({
            "type": "object",
            "properties": {
                "title": {"type": "string", "description": "任务标题（必填，≤ 100 字）"},
                "description": {"type": "string", "description": "任务详细描述（可选）"},
                "project_id": {"type": "string", "description": "所属项目 ID（可选，null=收件箱）"},
                "priority": {"type": "integer", "minimum": 0, "maximum": 3, "description": "优先级 0=低 1=中 2=高 3=紧急（默认 2）"},
                "started_at": {"type": "string", "format": "date-time", "description": "开始时间 ISO-8601（可选，v2.16.0：用户的「明确时间」应填这里）。AI 必须基于 `server_now` 换算；不传=不设开始时间（后端默认=创建时间）。**v2.16.0**：传了 started_at 时会自动建准点提醒。"},
                "due_date": {"type": "string", "format": "date-time", "description": "截止时间 ISO-8601（可选，**v2.16.0：用户未说明截止时间时必须传 null**）。"},
                "estimated_minutes": {"type": "integer", "description": "预估耗时（分钟）"},
                "inbox": {"type": "boolean", "description": "true=收件箱（无项目）", "default": false},
                "tag_ids": {"type": "array", "items": {"type": "string"}, "description": "标签 ID 列表（可选）"}
            },
            "required": ["title"]
        }),
        handler: std::sync::Arc::new(CreateTask),
    }
}

// =============================================================================
// update_task
// =============================================================================

pub struct UpdateTask;

#[async_trait]
impl ToolHandler for UpdateTask {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("update_task 缺少 id".to_string()))?
            .to_string();
        let mut input_obj = args.clone();
        if let Some(obj) = input_obj.as_object_mut() {
            obj.remove("id");
        }
        // v2.13.3 / T-3033-fix3：update_task 也走相同时间校验（软自动修正）
        let correction_warning = if let Some(due) = input_obj.get("due_date").and_then(|v| v.as_str()).map(String::from) {
            match validate_due_date_plausible(&due) {
                Ok(Some(c)) => {
                    tracing::warn!(
                        "update_task due_date 自动修正: '{}' → '{}' (LLM 幻觉)",
                        due, c.corrected
                    );
                    input_obj.as_object_mut().unwrap().insert(
                        "due_date".to_string(),
                        serde_json::Value::String(c.corrected.clone()),
                    );
                    Some(c.warning)
                }
                Ok(None) => None,
                Err(e) => return Err(AppError::Invalid(format!("update_task due_date 无效: {e}"))),
            }
        } else {
            None
        };
        let input: TaskUpdate = serde_json::from_value(input_obj)
            .map_err(|e| AppError::Invalid(format!("update_task 参数错误: {e}")))?;
        let svc = TaskService::new(ctx.db.clone());
        let task = svc.update(&id, input).await?;
        let _ = ctx.sink.emit_json("task:updated", &task);

        // v2.13.3：响应里附 `warning` 字段
        let mut result = serde_json::to_value(&task)
            .map_err(|e| AppError::Other(format!("序列化失败: {e}")))?;
        if let Some(warning) = correction_warning {
            if let Some(obj) = result.as_object_mut() {
                obj.insert("_warning".to_string(), serde_json::Value::String(warning));
            }
        }
        Ok(result)
    }
}

fn update_task_tool() -> Tool {
    Tool {
        name: "update_task",
        description: "更新任务（按 ID）。必填：id。其他字段至少传一个。\n\n**v2.13.3 提示**：\n- `due_date` 同样建议先调 `get_current_time` 拿到 `current_date` 再拼，避免日期幻觉\n- 服务端也会做软自动修正（保留时分秒 + 时区，替换日期为服务端当前；过去 > 30 天 / 未来 > 365 天会触发），与 create_task 行为一致",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "任务 ID（必填）"},
                "title": {"type": "string"},
                "description": {"type": "string"},
                "project_id": {"type": "string"},
                "priority": {"type": "integer", "minimum": 0, "maximum": 3},
                "status": {"type": "string", "description": "short_term/long_term/todo/doing/done/cancelled"},
                "due_date": {"type": "string", "format": "date-time"},
                "started_at": {"type": "string", "format": "date-time"},
                "estimated_minutes": {"type": "integer"},
                "is_favorite": {"type": "boolean"},
                "inbox": {"type": "boolean"},
                "tag_ids": {"type": "array", "items": {"type": "string"}}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(UpdateTask),
    }
}

// =============================================================================
// complete_task
// =============================================================================

pub struct CompleteTask;

#[async_trait]
impl ToolHandler for CompleteTask {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("complete_task 缺少 id".to_string()))?
            .to_string();
        let completed = args
            .get("completed")
            .and_then(|v| v.as_bool())
            .unwrap_or(true);
        let svc = TaskService::new(ctx.db.clone());
        let task = svc.complete(&id, completed).await?;
        let _ = ctx.sink.emit_json("task:updated", &task);
        serde_json::to_value(task).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn complete_task_tool() -> Tool {
    Tool {
        name: "complete_task",
        description: "标记任务完成（completed=true）或重开（completed=false）。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "任务 ID（必填）"},
                "completed": {"type": "boolean", "description": "true=完成 / false=重开", "default": true}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(CompleteTask),
    }
}

// =============================================================================
// delete_task
// =============================================================================

pub struct DeleteTask;

#[async_trait]
impl ToolHandler for DeleteTask {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("delete_task 缺少 id".to_string()))?
            .to_string();
        let svc = TaskService::new(ctx.db.clone());
        svc.delete(&id).await?;
        let _ = ctx.sink.emit_json("task:updated", &());
        Ok(json!({ "deleted": true, "id": id, "soft_delete": true, "note": "任务已进入垃圾桶，可用 restore_task 恢复，或 purge_task 永久删除" }))
    }
}

fn delete_task_tool() -> Tool {
    Tool {
        name: "delete_task",
        description: "删除任务（v2.18.0：软删除，进入垃圾桶，可恢复）。\n\n- 调用后任务从所有正常视图中消失，但仍保留在数据库中\n- 如需恢复 → 用 `restore_task`\n- 如需永久删除（不可逆）→ 用 `purge_task`\n- AI 调用前建议与用户确认（虽可恢复，但避免误删）",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "任务 ID（必填）"}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(DeleteTask),
    }
}

// =============================================================================
// purge_task (v2.18.0：永久删除)
// =============================================================================

pub struct PurgeTask;

#[async_trait]
impl ToolHandler for PurgeTask {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("purge_task 缺少 id".to_string()))?
            .to_string();
        let svc = TaskService::new(ctx.db.clone());
        svc.purge(&id).await?;
        let _ = ctx.sink.emit_json("task:updated", &());
        Ok(json!({ "purged": true, "id": id, "permanent": true, "note": "任务已永久删除，不可恢复" }))
    }
}

fn purge_task_tool() -> Tool {
    Tool {
        name: "purge_task",
        description: "v2.18.0：永久删除任务（不可逆！）。AI 调用前**必须**与用户确认。\n\n- 区别于 `delete_task`（软删除，可恢复）：purge 是物理 DELETE\n- 通常用于：用户明确说「彻底删除」「永久删除」「不要这个任务了」\n- 若用户只是说「删除」 → 优先用 `delete_task`（软删除，可恢复更安全）",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "任务 ID（必填）"}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(PurgeTask),
    }
}

// =============================================================================
// restore_task (v2.18.0：恢复软删除任务)
// =============================================================================

pub struct RestoreTask;

#[async_trait]
impl ToolHandler for RestoreTask {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("restore_task 缺少 id".to_string()))?
            .to_string();
        let svc = TaskService::new(ctx.db.clone());
        let task = svc.restore(&id).await?;
        let _ = ctx.sink.emit_json("task:updated", &task);
        serde_json::to_value(task).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn restore_task_tool() -> Tool {
    Tool {
        name: "restore_task",
        description: "v2.18.0：恢复软删除任务（从垃圾桶还原到正常视图）。\n\n- 仅当任务 `deleted_at` 非空（在垃圾桶中）时有效\n- 任务未被删除时返回 400 错误\n- 用户说「恢复任务」「我误删了」「还原任务」时使用\n- 可先用 `list_tasks` + `trash=true` 查看垃圾桶中的任务 ID",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "任务 ID（必填，可通过 list_tasks + trash=true 查询）"}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(RestoreTask),
    }
}

// =============================================================================
// count_tasks (v2.16.0 T-3064)
// =============================================================================

pub struct CountTasks;

#[async_trait]
impl ToolHandler for CountTasks {
    async fn execute(&self, ctx: &ToolContext, _args: Value) -> CmdResult<ToolResult> {
        let svc = TaskService::new(ctx.db.clone());
        let counts = svc.count_by_view().await?;
        serde_json::to_value(counts).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn count_tasks_tool() -> Tool {
    Tool {
        name: "count_tasks",
        description: "v2.16.0 T-3064：返回侧边栏 7 视图任务数量（v2.18.0 扩展为 7 个）。\n\n返回 JSON：\n```\n{\n  \"all\": N,        // 全部未完成任务数\n  \"today\": N,      // 今天到期的未完成任务数（本地时区）\n  \"week\": N,       // 本周（周一到周日）到期的未完成任务数（本地时区）\n  \"inbox\": N,      // 收件箱中未完成任务数\n  \"doing\": N,      // 状态为「进行中」的任务数\n  \"completed\": N,  // v2.18.0：已完成任务数（status='done' 且未删除）\n  \"trashed\": N     // v2.18.0：垃圾桶中的任务数（deleted_at IS NOT NULL）\n}\n```\n\n状态语义：\n- all / today / week / inbox：仅统计**未完成**任务（active 类：doing/short_term/long_term）\n- doing：仅统计 status = \"doing\"（与「进行中」视图语义对齐）\n- completed：仅统计 status = \"done\"（不含 cancelled）\n- trashed：仅统计 deleted_at IS NOT NULL（垃圾桶）\n\n用途：用户在问「今天有几件事要做」「本周有什么安排」「最近完成了多少」「垃圾桶里有什么」时，先调本工具拿到数量摘要。",
        parameters: json!({
            "type": "object",
            "properties": {},
            "required": []
        }),
        handler: std::sync::Arc::new(CountTasks),
    }
}

// =============================================================================
// 聚合导出
// =============================================================================

pub fn tools() -> Vec<Tool> {
    vec![
        list_tasks_tool(),
        get_task_tool(),
        create_task_tool(),
        update_task_tool(),
        complete_task_tool(),
        delete_task_tool(),
        // v2.18.0：新增 purge / restore（软删除 + 恢复机制）
        purge_task_tool(),
        restore_task_tool(),
        // v2.16.0 T-3064
        count_tasks_tool(),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;

    #[test]
    fn task_tools_count_is_9() {
        // v2.18.0：新增 purge_task / restore_task → 9 个
        assert_eq!(tools().len(), 9);
    }

    #[test]
    fn create_task_requires_title() {
        let tool = tools().into_iter().find(|t| t.name == "create_task").unwrap();
        let req = tool.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert_eq!(reqs, vec!["title"]);
    }

    #[test]
    fn list_tasks_schema_has_filters() {
        let tool = tools().into_iter().find(|t| t.name == "list_tasks").unwrap();
        let props = tool.parameters["properties"].as_object().unwrap();
        assert!(props.contains_key("project_id"));
        assert!(props.contains_key("status"));
        assert!(props.contains_key("search"));
        // v2.18.0：新增 trash 参数
        assert!(props.contains_key("trash"), "list_tasks 应支持 trash 参数");
    }

    /// v2.18.0：purge_task 和 restore_task 必须存在且必填 id
    #[test]
    fn purge_and_restore_tools_exist_with_id_required() {
        let purge = tools().into_iter().find(|t| t.name == "purge_task");
        assert!(purge.is_some(), "purge_task 工具必须存在");
        let purge = purge.unwrap();
        let req = purge.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert_eq!(reqs, vec!["id"]);

        let restore = tools().into_iter().find(|t| t.name == "restore_task");
        assert!(restore.is_some(), "restore_task 工具必须存在");
        let restore = restore.unwrap();
        let req = restore.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert_eq!(reqs, vec!["id"]);
    }

    /// v2.18.0：delete_task 描述必须说明软删除（可恢复）
    #[test]
    fn delete_task_description_mentions_soft_delete() {
        let tool = tools().into_iter().find(|t| t.name == "delete_task").unwrap();
        let desc: &str = &tool.description;
        assert!(desc.contains("软删除") || desc.contains("可恢复"),
                "delete_task 描述必须说明是软删除可恢复，实际 = {desc}");
    }

    // =================================================================
    // v2.13.3 / T-3033-fix3：validate_due_date_plausible 自动修正测试
    // （v2.13.2 硬拒绝已废弃，改为软自动修正）
    // =================================================================

    /// 用户报告场景：3 年前的 due_date → 软自动修正
    /// 修正后 = 服务端当前日期 + 原时分秒 + 原时区
    #[test]
    fn validate_due_date_auto_corrects_three_years_ago() {
        // 用户原话"中午12点吃肯德基"被 LLM 解析为 3 年前 12:00:00+08:00
        let bad = "2023-10-01T12:00:00+08:00";
        let r = validate_due_date_plausible(bad);
        assert!(r.is_ok(), "v2.13.3 改为软修正，不应返回 Err");
        let correction = r.unwrap();
        assert!(correction.is_some(), "3 年前必须被识别为异常");
        let c = correction.unwrap();

        // 修正后 = 服务端当前日期 + 12:00:00 + +08:00
        let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
        assert_eq!(c.corrected, format!("{today}T12:00:00+08:00"),
                   "必须保留时分秒 12:00:00 和时区 +08:00，替换为服务端当前日期");

        // 警告信息要点
        assert!(c.warning.contains("自动修正"), "warning 必须说明是自动修正");
        assert!(c.warning.contains("2023-10-01T12:00:00+08:00"), "warning 必须回带原始值");
        assert!(c.warning.contains("12:00:00"), "warning 必须说明保留的时分秒");
    }

    /// 2 年后的 due_date → 软自动修正
    #[test]
    fn validate_due_date_auto_corrects_two_years_ahead() {
        let bad = (chrono::Utc::now() + Duration::days(365 * 2)).to_rfc3339();
        let r = validate_due_date_plausible(&bad);
        let c = r.unwrap().expect("2 年后必须被识别为异常");
        let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
        assert!(c.corrected.starts_with(&today), "修正后日期必须是服务端当前日期");
        assert!(c.warning.contains("未来"), "警告信息要说明是未来方向");
    }

    /// 31 天前 → 自动修正
    #[test]
    fn validate_due_date_auto_corrects_31_days_ago() {
        let bad = (chrono::Utc::now() - Duration::days(31)).to_rfc3339();
        assert!(validate_due_date_plausible(&bad).unwrap().is_some());
    }

    /// 366 天后 → 自动修正
    #[test]
    fn validate_due_date_auto_corrects_366_days_ahead() {
        let bad = (chrono::Utc::now() + Duration::days(366)).to_rfc3339();
        assert!(validate_due_date_plausible(&bad).unwrap().is_some());
    }

    /// 30 天前（临界）→ 不修正（按原样使用）
    #[test]
    fn validate_due_date_passes_30_days_ago_boundary() {
        // 30 天刚好不触发"过去 > 30 天"分支
        let ok = (chrono::Utc::now() - Duration::days(30)).to_rfc3339();
        let r = validate_due_date_plausible(&ok);
        assert!(matches!(r, Ok(None)), "30 天前应在临界内，不应修正");
    }

    /// 365 天后（临界）→ 不修正
    #[test]
    fn validate_due_date_passes_365_days_ahead_boundary() {
        let ok = (chrono::Utc::now() + Duration::days(365)).to_rfc3339();
        let r = validate_due_date_plausible(&ok);
        assert!(matches!(r, Ok(None)), "365 天后应在临界内，不应修正");
    }

    /// 非法 ISO-8601 字符串 → 仍然阻断（没法修正）
    #[test]
    fn validate_due_date_rejects_invalid_format() {
        let r = validate_due_date_plausible("2023-10-01 12:00:00");
        assert!(r.is_err(), "非 ISO-8601 必须被阻断（无法自动修正）");
        let msg = r.unwrap_err();
        assert!(msg.contains("ISO-8601"), "错误信息必须明确要求 ISO-8601");
    }

    /// 1 小时后的 due_date → 通过
    #[test]
    fn validate_due_date_passes_one_hour_ahead() {
        let ok = (chrono::Utc::now() + Duration::hours(1)).to_rfc3339();
        assert!(matches!(validate_due_date_plausible(&ok), Ok(None)));
    }

    /// 1 天前的 due_date → 通过（用户可能补录）
    #[test]
    fn validate_due_date_passes_one_day_ago() {
        let ok = (chrono::Utc::now() - Duration::days(1)).to_rfc3339();
        assert!(matches!(validate_due_date_plausible(&ok), Ok(None)));
    }

    /// 1 年后的 due_date → 通过
    #[test]
    fn validate_due_date_passes_one_year_ahead() {
        let ok = (chrono::Utc::now() + Duration::days(365)).to_rfc3339();
        assert!(matches!(validate_due_date_plausible(&ok), Ok(None)));
    }

    /// 自动修正必须保留 UTC 时区（不是 +08:00）
    #[test]
    fn validate_due_date_auto_correction_preserves_utc() {
        // 5 年前 + UTC 时区
        let bad = (chrono::Utc::now() - Duration::days(365 * 5))
            .to_rfc3339();
        let c = validate_due_date_plausible(&bad).unwrap().unwrap();
        assert!(c.corrected.ends_with("+00:00") || c.corrected.ends_with("Z"),
                "修正后必须保留 UTC 时区标记，实际 = {}", c.corrected);
    }

    /// 警告信息要包含 server_now 字段
    #[test]
    fn validate_due_date_correction_warning_contains_server_now() {
        let bad = "2023-10-01T12:00:00+08:00";
        let c = validate_due_date_plausible(bad).unwrap().unwrap();
        // 警告里要带服务端当前时间的痕迹（ISO-8601 时间戳）
        assert!(c.warning.contains("T"), "警告必须含 ISO-8601 时间戳");
        assert!(c.warning.contains("Z") || c.warning.contains("+") || c.warning.contains("-"),
                "警告必须含时区标记");
    }

    // =================================================================
    // v2.26.1 / T-3094-1：项目 ID 软校验（不存在的 project_id → 自动转收件箱）
    // =================================================================

    /// 辅助：构建一个最小 in-memory DB（含 projects + tasks 两张表）
    async fn build_task_tool_test_db() -> std::sync::Arc<sea_orm::DatabaseConnection> {
        use sea_orm::{ConnectionTrait, DbBackend, Schema};
        use crate::db::entities::{project, task};
        let db = sea_orm::Database::connect("sqlite::memory:")
            .await
            .expect("connect in-memory sqlite");
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        db.execute(
            backend.build(&schema.create_table_from_entity(project::Entity)),
        )
        .await
        .expect("create projects table");
        db.execute(backend.build(&schema.create_table_from_entity(task::Entity)))
            .await
            .expect("create tasks table");
        std::sync::Arc::new(db)
    }

    /// 1) 不存在的 project_id 必须自动降级为收件箱 + 警告
    #[tokio::test]
    async fn validate_project_id_nonexistent_falls_back_to_inbox() {
        let db = build_task_tool_test_db().await;
        let mut input = TaskInput {
            title: "测试".to_string(),
            project_id: Some("non-existent-id".to_string()),
            description: None,
            priority: 2,
            due_date: None,
            started_at: None,
            estimated_minutes: None,
            is_favorite: false,
            inbox: false,
            tag_ids: Vec::new(),
        };
        let warn = validate_project_id_exists(&db, &mut input).await;
        assert!(warn.is_some(), "不存在的 project_id 必须触发警告");
        let warn_msg = warn.unwrap();
        assert!(warn_msg.contains("non-existent-id"), "警告应包含原始 ID");
        assert!(warn_msg.contains("不存在"), "警告应说明 ID 不存在");
        assert!(warn_msg.contains("list_projects"), "警告应引导调用 list_projects");
        assert!(input.project_id.is_none(), "project_id 必须被清空");
        assert!(input.inbox, "inbox 必须被设为 true");
    }

    /// 2) 现有 project_id 不应被改写
    #[tokio::test]
    async fn validate_project_id_existing_passes_through() {
        use crate::db::entities::project::ActiveModel;
        use chrono::Utc;
        use sea_orm::{ActiveModelTrait, Set};
        let db = build_task_tool_test_db().await;

        // 直接用 ActiveModel 插入项目（绕开 ProjectService::create 必传的 data_dir）
        let now = Utc::now().to_rfc3339();
        let proj_id = "test-project-id-001".to_string();
        let proj = ActiveModel {
            id: Set(proj_id.clone()),
            name: Set("测试项目".to_string()),
            code: Set(None),
            project_type: Set("general".to_string()),
            phase: Set("planning".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set(String::new()),
            color: Set(None),
            thumbnail_path: Set(None),
            sort_order: Set(0),
        };
        proj.insert(db.as_ref()).await.expect("insert project");

        let mut input = TaskInput {
            title: "测试".to_string(),
            project_id: Some(proj_id.clone()),
            description: None,
            priority: 2,
            due_date: None,
            started_at: None,
            estimated_minutes: None,
            is_favorite: false,
            inbox: false,
            tag_ids: Vec::new(),
        };
        let warn = validate_project_id_exists(&db, &mut input).await;
        assert!(warn.is_none(), "存在的 project_id 不应触发警告");
        assert_eq!(input.project_id.as_deref(), Some(proj_id.as_str()), "project_id 不应被改写");
        assert!(!input.inbox, "inbox 不应被设为 true");
    }

    /// 3) project_id=None 时直接跳过校验
    #[tokio::test]
    async fn validate_project_id_none_skips_check() {
        let db = build_task_tool_test_db().await;
        let mut input = TaskInput {
            title: "测试".to_string(),
            project_id: None,
            description: None,
            priority: 2,
            due_date: None,
            started_at: None,
            estimated_minutes: None,
            is_favorite: false,
            inbox: false,
            tag_ids: Vec::new(),
        };
        let warn = validate_project_id_exists(&db, &mut input).await;
        assert!(warn.is_none(), "project_id=None 时不应触发警告");
        assert!(input.project_id.is_none());
        assert!(!input.inbox);
    }
}
