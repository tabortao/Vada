//! AI 工具 — 项目备注管理 5 个工具
//!
//! | 工具 | 用途 | 对应 service |
//! | --- | --- | --- |
//! | `list_project_notes` | 列出项目备注 | ProjectNoteService::list |
//! | `get_project_note` | 获取备注详情 | ProjectNoteService::get |
//! | `create_project_note` | 创建备注 | ProjectNoteService::create |
//! | `update_project_note` | 更新备注 | ProjectNoteService::update |
//! | `delete_project_note` | 删除备注 | ProjectNoteService::delete |
//!
//! 写操作（create/update/delete）成功后 emit `project_note:updated` 事件。

use async_trait::async_trait;
use serde_json::{json, Value};
use tauri::Emitter;

use crate::db::models::project_note::{ProjectNoteFilter, ProjectNoteInput};
use crate::services::project_note_service::ProjectNoteService;
use crate::utils::error::{AppError, CmdResult};

use super::{Tool, ToolContext, ToolHandler, ToolResult};

// =============================================================================
// list_project_notes
// =============================================================================

pub struct ListProjectNotes;

#[async_trait]
impl ToolHandler for ListProjectNotes {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let project_id = args
            .get("project_id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let filter = ProjectNoteFilter { project_id };
        let svc = ProjectNoteService::new(ctx.db.clone());
        let notes = svc.list(filter).await?;
        serde_json::to_value(notes).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn list_project_notes_tool() -> Tool {
    Tool {
        name: "list_project_notes",
        description: "列出项目备注（可选按项目过滤）。返回 JSON 数组，每项含 id/project_id/content/created_at/updated_at。",
        parameters: json!({
            "type": "object",
            "properties": {
                "project_id": {
                    "type": "string",
                    "description": "按项目 ID 过滤（可选）"
                }
            },
            "required": []
        }),
        handler: std::sync::Arc::new(ListProjectNotes),
    }
}

// =============================================================================
// get_project_note
// =============================================================================

pub struct GetProjectNote;

#[async_trait]
impl ToolHandler for GetProjectNote {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("get_project_note 缺少 id".to_string()))?;
        let svc = ProjectNoteService::new(ctx.db.clone());
        let note = svc.get(id).await?;
        serde_json::to_value(note).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn get_project_note_tool() -> Tool {
    Tool {
        name: "get_project_note",
        description: "按 ID 获取项目备注详情。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {
                    "type": "string",
                    "description": "备注 ID（UUID，从 list_project_notes 获取）"
                }
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(GetProjectNote),
    }
}

// =============================================================================
// create_project_note
// =============================================================================

pub struct CreateProjectNote;

#[async_trait]
impl ToolHandler for CreateProjectNote {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let input: ProjectNoteInput = serde_json::from_value(args.clone())
            .map_err(|e| AppError::Invalid(format!("create_project_note 参数错误: {e}")))?;
        let svc = ProjectNoteService::new(ctx.db.clone());
        let note = svc.create(input).await?;
        let _ = ctx.app.emit("project_note:updated", &note);
        serde_json::to_value(note).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn create_project_note_tool() -> Tool {
    Tool {
        name: "create_project_note",
        description: "为指定项目创建一条备注。必填：project_id、content。",
        parameters: json!({
            "type": "object",
            "properties": {
                "project_id": {
                    "type": "string",
                    "description": "所属项目 ID（必填）"
                },
                "content": {
                    "type": "string",
                    "description": "备注内容（必填，支持纯文本）"
                }
            },
            "required": ["project_id", "content"]
        }),
        handler: std::sync::Arc::new(CreateProjectNote),
    }
}

// =============================================================================
// update_project_note
// =============================================================================

pub struct UpdateProjectNote;

#[async_trait]
impl ToolHandler for UpdateProjectNote {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("update_project_note 缺少 id".to_string()))?
            .to_string();
        let content = args
            .get("content")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("update_project_note 缺少 content".to_string()))?
            .to_string();
        // 读出原 note 拿 project_id（update 接口需要完整 ProjectNoteInput）
        let svc = ProjectNoteService::new(ctx.db.clone());
        let existing = svc.get(&id).await?;
        let input = ProjectNoteInput {
            project_id: existing.project_id,
            content,
        };
        let note = svc.update(&id, input).await?;
        let _ = ctx.app.emit("project_note:updated", &note);
        serde_json::to_value(note).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn update_project_note_tool() -> Tool {
    Tool {
        name: "update_project_note",
        description: "更新项目备注（按 ID）。必填：id、content。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {
                    "type": "string",
                    "description": "备注 ID（必填）"
                },
                "content": {
                    "type": "string",
                    "description": "新的备注内容（必填）"
                }
            },
            "required": ["id", "content"]
        }),
        handler: std::sync::Arc::new(UpdateProjectNote),
    }
}

// =============================================================================
// delete_project_note
// =============================================================================

pub struct DeleteProjectNote;

#[async_trait]
impl ToolHandler for DeleteProjectNote {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("delete_project_note 缺少 id".to_string()))?
            .to_string();
        let svc = ProjectNoteService::new(ctx.db.clone());
        svc.delete(&id).await?;
        let _ = ctx.app.emit("project_note:updated", &());
        Ok(json!({ "deleted": true, "id": id }))
    }
}

fn delete_project_note_tool() -> Tool {
    Tool {
        name: "delete_project_note",
        description: "删除项目备注（不可逆！）。AI 在调用前必须先与用户确认。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {
                    "type": "string",
                    "description": "备注 ID（必填）"
                }
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(DeleteProjectNote),
    }
}

// =============================================================================
// 聚合导出
// =============================================================================

/// 全部 5 个项目备注工具
pub fn tools() -> Vec<Tool> {
    vec![
        list_project_notes_tool(),
        get_project_note_tool(),
        create_project_note_tool(),
        update_project_note_tool(),
        delete_project_note_tool(),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn note_tools_count_is_5() {
        assert_eq!(tools().len(), 5);
    }

    #[test]
    fn create_project_note_required_fields() {
        let tool = tools()
            .into_iter()
            .find(|t| t.name == "create_project_note")
            .unwrap();
        let req = tool.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert!(reqs.contains(&"project_id"));
        assert!(reqs.contains(&"content"));
    }

    #[test]
    fn delete_project_note_requires_id() {
        let tool = tools()
            .into_iter()
            .find(|t| t.name == "delete_project_note")
            .unwrap();
        let req = tool.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert_eq!(reqs, vec!["id"]);
    }
}
