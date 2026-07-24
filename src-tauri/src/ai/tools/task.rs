//! AI 工具 — 任务管理 6 个工具
//!
//! | 工具 | 用途 | 对应 service |
//! | --- | --- | --- |
//! | `list_tasks` | 列出任务（带过滤） | TaskService::list |
//! | `get_task` | 获取任务详情 | TaskService::get |
//! | `create_task` | 创建任务 | TaskService::create |
//! | `update_task` | 更新任务 | TaskService::update |
//! | `complete_task` | 完成任务 | TaskService::complete |
//! | `delete_task` | 删除任务 | TaskService::delete |
//!
//! 写操作（create/update/complete/delete）成功后 emit `task:updated` 事件。

use async_trait::async_trait;
use serde_json::{json, Value};
use tauri::Emitter;

use crate::db::models::task::{TaskFilter, TaskInput, TaskUpdate};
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

        let svc = TaskService::new(ctx.db.clone());
        let tasks = svc.list(filter).await?;
        serde_json::to_value(tasks).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn list_tasks_tool() -> Tool {
    Tool {
        name: "list_tasks",
        description: "列出任务（带可选过滤）。返回 JSON 数组，每项含 id/title/status/priority/due_date/project_id 等。",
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
                "tag_id": {"type": "string", "description": "按标签 ID 过滤"}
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
        let input: TaskInput = serde_json::from_value(args.clone())
            .map_err(|e| AppError::Invalid(format!("create_task 参数错误: {e}")))?;
        // v2.13.1 / T-3033-fix：服务端时间合理性校验
        // - 用户的实际报告：AI 把"中午12点"理解为 2023/10/01 12:00（LLM 幻觉）
        // - 这里仅打印 warn，让 AI/用户在响应里看到告警信息；不阻断创建
        // - 简单规则：due_date 距 now 超过 7 天即视为"异常久远"，记录 warn
        if let Some(due) = &input.due_date {
            validate_due_date_plausible(due);
        }
        let svc = TaskService::new(ctx.db.clone());
        let task = svc.create(input).await?;
        let _ = ctx.app.emit("task:updated", &task);
        serde_json::to_value(task).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

/// v2.13.1 / T-3033-fix：due_date 服务端时间合理性检查
///
/// 规则（仅 warn，不阻断）：
/// - 解析失败：warn（AI 传了非 ISO-8601，服务端仍按字符串原样落库）
/// - 距离服务端 `now` 超过 7 天（远在过去 / 远在未来）：warn
///
/// 设计原则：怀疑 LLM 时间幻觉，但不过度干预。
fn validate_due_date_plausible(due: &str) {
    // 1. 解析 ISO-8601
    let parsed = chrono::DateTime::parse_from_rfc3339(due)
        .map_err(|e| {
            tracing::warn!(
                "create_task.due_date 解析失败: '{due}' 不是合法 ISO-8601（{e}）。AI 幻觉？"
            );
        });
    let Ok(parsed) = parsed else { return };

    // 2. 计算与 now 的差距
    let now = chrono::Utc::now();
    let delta = parsed.with_timezone(&chrono::Utc) - now;
    let abs_delta = if delta.num_seconds() < 0 { -delta } else { delta };

    // 3. 远在过去 / 远在未来：> 7 天
    if abs_delta > chrono::Duration::days(7) {
        let direction = if delta.num_seconds() < 0 { "过去" } else { "未来" };
        tracing::warn!(
            "create_task.due_date 距 now {}（{}天）。AI 可能误判时间，请用户在 UI 中核对。due_date={}",
            direction,
            abs_delta.num_days(),
            due
        );
    }
}

fn create_task_tool() -> Tool {
    Tool {
        name: "create_task",
        description: "创建任务。必填：title。AI 应根据上下文自动推断 priority / project_id / due_date。\n\n**时间相关字段的约定**：\n- `started_at` 不传则默认为服务端当前时间（响应中会回传 `started_at`，请用此值确认）\n- `due_date` 必须是 ISO-8601（如 `2026-07-24T12:00:00+08:00`），AI 在生成时间前应**先调 `initialize` 拿到服务端当前时间 `server_now`**作为参考，不要自行假设今天的日期\n- 用户口语中的「今天/明天/中午/晚上」等表达，AI 应基于 `server_now` 换算为完整 ISO-8601 后再传\n- 如果用户没说截止时间，传 `null`（不要瞎猜一个 10 年后的日期）",
        parameters: json!({
            "type": "object",
            "properties": {
                "title": {"type": "string", "description": "任务标题（必填，≤ 100 字）"},
                "description": {"type": "string", "description": "任务详细描述（可选）"},
                "project_id": {"type": "string", "description": "所属项目 ID（可选，null=收件箱）"},
                "priority": {"type": "integer", "minimum": 0, "maximum": 3, "description": "优先级 0=低 1=中 2=高 3=紧急（默认 2）"},
                "due_date": {"type": "string", "format": "date-time", "description": "截止时间 ISO-8601（可选）。AI 必须基于 `server_now` 换算；不传=不设截止时间。"},
                "started_at": {"type": "string", "format": "date-time", "description": "开始时间 ISO-8601（可选，不传=服务端当前时间）"},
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
        let input: TaskUpdate = serde_json::from_value(input_obj)
            .map_err(|e| AppError::Invalid(format!("update_task 参数错误: {e}")))?;
        let svc = TaskService::new(ctx.db.clone());
        let task = svc.update(&id, input).await?;
        let _ = ctx.app.emit("task:updated", &task);
        serde_json::to_value(task).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn update_task_tool() -> Tool {
    Tool {
        name: "update_task",
        description: "更新任务（按 ID）。必填：id。其他字段至少传一个。",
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
        let _ = ctx.app.emit("task:updated", &task);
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
        let _ = ctx.app.emit("task:updated", &());
        Ok(json!({ "deleted": true, "id": id }))
    }
}

fn delete_task_tool() -> Tool {
    Tool {
        name: "delete_task",
        description: "删除任务（不可逆！）。AI 在调用前必须先与用户确认。",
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
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn task_tools_count_is_6() {
        assert_eq!(tools().len(), 6);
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
    }
}
