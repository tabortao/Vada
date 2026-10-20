//! AI 工具 — 项目管理 7 个工具
//!
//! | 工具 | 用途 | 对应 service |
//! | --- | --- | --- |
//! | `list_projects` | 列出项目 | ProjectService::list |
//! | `get_project` | 获取项目详情 | ProjectService::get |
//! | `create_project` | 创建项目 | ProjectService::create |
//! | `update_project` | 更新项目 | ProjectService::update |
//! | `archive_project` | 归档项目 | ProjectService::archive |
//! | `delete_project` | 删除项目 | ProjectService::delete |
//! | `reorder_projects` | v2.25.0：批量重排（拖拽排序） | ProjectService::reorder |
//!
//! 写操作（create/update/delete/reorder）成功后 emit `project:updated` 事件，
//! 触发前端 TanStack Query 刷新。

use async_trait::async_trait;
use serde_json::{json, Value};

use crate::db::models::project::{ProjectInput, ProjectReorderItem};
use crate::services::project_service::ProjectService;
use crate::utils::error::{AppError, CmdResult};

use super::{Tool, ToolContext, ToolHandler, ToolResult};

// =============================================================================
// list_projects
// =============================================================================

/// 列出项目（带可选过滤）
pub struct ListProjects;

#[async_trait]
impl ToolHandler for ListProjects {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let include_archived = args
            .get("include_archived")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let search = args.get("search").and_then(|v| v.as_str());

        let svc = ProjectService::new(ctx.db.clone());
        let projects = svc.list(include_archived, search).await?;
        // 序列化为 JSON 数组返回
        serde_json::to_value(projects).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn list_projects_tool() -> Tool {
    Tool {
        name: "list_projects",
        description: "列出项目。返回 JSON 数组，每项含 id/name/phase/client/end_date/status 等字段。",
        parameters: json!({
            "type": "object",
            "properties": {
                "include_archived": {
                    "type": "boolean",
                    "description": "是否包含已归档项目，默认 false",
                    "default": false
                },
                "search": {
                    "type": "string",
                    "description": "按名称/编号/客户/备注模糊搜索（可选）"
                }
            },
            "required": []
        }),
        handler: std::sync::Arc::new(ListProjects),
    }
}

// =============================================================================
// get_project
// =============================================================================

/// 获取项目详情
pub struct GetProject;

#[async_trait]
impl ToolHandler for GetProject {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("get_project 缺少 id 参数".to_string()))?;
        let svc = ProjectService::new(ctx.db.clone());
        let project = svc.get(id).await?;
        serde_json::to_value(project).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn get_project_tool() -> Tool {
    Tool {
        name: "get_project",
        description: "按 ID 获取项目详情。返回单个项目对象。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {
                    "type": "string",
                    "description": "项目 ID（UUID，从 list_projects 获取）"
                }
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(GetProject),
    }
}

// =============================================================================
// create_project
// =============================================================================

/// 创建项目
pub struct CreateProject;

#[async_trait]
impl ToolHandler for CreateProject {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        // ProjectInput 必须有 name + type + phase；其他可选
        let input: ProjectInput = serde_json::from_value(args.clone())
            .map_err(|e| AppError::Invalid(format!("create_project 参数错误: {e}")))?;
        let svc = ProjectService::new(ctx.db.clone());
        let project = svc.create(input, &ctx.data_dir).await?;
        // 通知前端刷新
        let _ = ctx.sink.emit_json("project:updated", &project);
        serde_json::to_value(project).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn create_project_tool() -> Tool {
    Tool {
        name: "create_project",
        description: "创建新项目。必填：name、type（green/sponge/energy/other）、phase（pre_consult/scheme/construction/construction_support/closing）。",
        parameters: json!({
            "type": "object",
            "properties": {
                "name": {
                    "type": "string",
                    "description": "项目名称（必填）"
                },
                "type": {
                    "type": "string",
                    "enum": ["green", "sponge", "energy", "other"],
                    "description": "项目类型（必填）：green=绿建评价 / sponge=海绵城市 / energy=节能咨询 / other=其他"
                },
                "phase": {
                    "type": "string",
                    "enum": ["pre_consult", "scheme", "construction", "construction_support", "closing"],
                    "description": "项目阶段（必填）：pre_consult=前期咨询 / scheme=方案设计 / construction=施工图设计 / construction_support=施工配合 / closing=收尾交付"
                },
                "code": {"type": "string", "description": "项目编号（可选）"},
                "client": {"type": "string", "description": "客户名称（可选）"},
                "start_date": {"type": "string", "format": "date", "description": "开始日期 YYYY-MM-DD（可选）"},
                "end_date": {"type": "string", "format": "date", "description": "截止日期 YYYY-MM-DD（可选）"},
                "notes": {"type": "string", "description": "项目备注（可选）"},
                "color": {"type": "string", "description": "颜色 HEX 如 #5B5BD6（可选）"}
            },
            "required": ["name", "type", "phase"]
        }),
        handler: std::sync::Arc::new(CreateProject),
    }
}

// =============================================================================
// update_project
// =============================================================================

/// 更新项目（按 ID）
pub struct UpdateProject;

#[async_trait]
impl ToolHandler for UpdateProject {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("update_project 缺少 id 参数".to_string()))?
            .to_string();
        // 提取 id 后的字段作为 ProjectInput
        let mut input_obj = args.clone();
        if let Some(obj) = input_obj.as_object_mut() {
            obj.remove("id");
        }
        let input: ProjectInput = serde_json::from_value(input_obj)
            .map_err(|e| AppError::Invalid(format!("update_project 参数错误: {e}")))?;
        let svc = ProjectService::new(ctx.db.clone());
        let project = svc.update(&id, input).await?;
        let _ = ctx.sink.emit_json("project:updated", &project);
        serde_json::to_value(project).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn update_project_tool() -> Tool {
    Tool {
        name: "update_project",
        description: "更新项目（按 ID）。必填：id；其他字段至少传一个。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {
                    "type": "string",
                    "description": "项目 ID（必填）"
                },
                "name": {"type": "string"},
                "type": {"type": "string", "enum": ["green", "sponge", "energy", "other"]},
                "phase": {"type": "string", "enum": ["pre_consult", "scheme", "construction", "construction_support", "closing"]},
                "code": {"type": "string"},
                "client": {"type": "string"},
                "start_date": {"type": "string", "format": "date"},
                "end_date": {"type": "string", "format": "date"},
                "notes": {"type": "string"},
                "color": {"type": "string"}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(UpdateProject),
    }
}

// =============================================================================
// archive_project
// =============================================================================

/// 归档项目（取消归档也用此工具，传 archived=false）
pub struct ArchiveProject;

#[async_trait]
impl ToolHandler for ArchiveProject {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("archive_project 缺少 id".to_string()))?
            .to_string();
        let archived = args
            .get("archived")
            .and_then(|v| v.as_bool())
            .unwrap_or(true);
        let svc = ProjectService::new(ctx.db.clone());
        let project = svc.archive(&id, archived).await?;
        let _ = ctx.sink.emit_json("project:updated", &project);
        serde_json::to_value(project).map_err(|e| AppError::Other(format!("序列化失败: {e}")))
    }
}

fn archive_project_tool() -> Tool {
    Tool {
        name: "archive_project",
        description: "归档或取消归档项目。默认归档（archived=true）。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "项目 ID（必填）"},
                "archived": {"type": "boolean", "description": "true=归档 / false=取消归档", "default": true}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(ArchiveProject),
    }
}

// =============================================================================
// delete_project
// =============================================================================

/// 删除项目（不可逆 — AI 调用前必须先与用户确认）
pub struct DeleteProject;

#[async_trait]
impl ToolHandler for DeleteProject {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let id = args
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::Invalid("delete_project 缺少 id".to_string()))?
            .to_string();
        let delete_folder = args
            .get("delete_folder")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let svc = ProjectService::new(ctx.db.clone());
        svc.delete(&id, delete_folder).await?;
        let _ = ctx.sink.emit_json("project:updated", &());
        Ok(json!({ "deleted": true, "id": id }))
    }
}

fn delete_project_tool() -> Tool {
    Tool {
        name: "delete_project",
        description: "删除项目（不可逆！）。AI 在调用前必须先与用户确认。delete_folder=true 会同时删除项目文件夹。",
        parameters: json!({
            "type": "object",
            "properties": {
                "id": {"type": "string", "description": "项目 ID（必填）"},
                "delete_folder": {"type": "boolean", "description": "是否同时删除项目文件夹（含资料/附件/报告）", "default": false}
            },
            "required": ["id"]
        }),
        handler: std::sync::Arc::new(DeleteProject),
    }
}

// =============================================================================
// reorder_projects (v2.25.0：拖拽排序)
// =============================================================================

/// v2.25.0：批量重排项目（拖拽同步到 AI 调用方）
///
/// - 接收 `items: [{ id, sort_order }, ...]` 整体重排
/// - 在事务内逐条 UPDATE sort_order
/// - 仅对 active 项目重排（已归档项目由 status 字段隔离不参与重排）
/// - 完成后 emit `project:updated` 事件触发前端 invalidate
pub struct ReorderProjects;

#[async_trait]
impl ToolHandler for ReorderProjects {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult> {
        let items: Vec<ProjectReorderItem> = serde_json::from_value(args.clone())
            .map_err(|e| AppError::Invalid(format!("reorder_projects 参数错误: {e}")))?;
        if items.is_empty() {
            return Err(AppError::Invalid("reorder_projects items 不能为空".into()));
        }
        let n = items.len();
        let svc = ProjectService::new(ctx.db.clone());
        svc.reorder(items).await?;
        let _ = ctx.sink.emit_json("project:updated", &());
        Ok(json!({ "ok": true, "count": n }))
    }
}

fn reorder_projects_tool() -> Tool {
    Tool {
        name: "reorder_projects",
        description: "v2.25.0：批量重排项目（拖拽排序）。接收 `items: [{ id, sort_order }, ...]`，整体重排为 0,1,2,...。\n\n**使用场景**：\n- 用户说「把 X 项目拖到第一个」「调整项目顺序」时调用\n- 必传全部 active 项目的完整顺序（不能只传变动项）\n- 已归档项目由 status 字段隔离，不参与本次重排\n\n**反幻觉**：sort_order 必须从 0 开始连续整数（如 0,1,2,3），不要传 10,20,30 这种留空隙的值（service 不会修正）。",
        parameters: json!({
            "type": "object",
            "properties": {
                "items": {
                    "type": "array",
                    "description": "重排项列表，每项含 id + sort_order",
                    "items": {
                        "type": "object",
                        "properties": {
                            "id": {"type": "string", "description": "项目 ID（UUID）"},
                            "sort_order": {"type": "integer", "description": "目标顺序（从 0 开始的连续整数）"}
                        },
                        "required": ["id", "sort_order"]
                    }
                }
            },
            "required": ["items"]
        }),
        handler: std::sync::Arc::new(ReorderProjects),
    }
}

// =============================================================================
// 聚合导出
// =============================================================================

/// 全部 7 个项目工具（v2.25.0：+1 reorder_projects）
pub fn tools() -> Vec<Tool> {
    vec![
        list_projects_tool(),
        get_project_tool(),
        create_project_tool(),
        update_project_tool(),
        archive_project_tool(),
        delete_project_tool(),
        reorder_projects_tool(),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_tools_count_is_7() {
        // v2.25.0：+reorder_projects，6 → 7
        assert_eq!(tools().len(), 7);
    }

    #[test]
    fn create_project_required_fields() {
        let tool = tools().into_iter().find(|t| t.name == "create_project").unwrap();
        let req = tool.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert!(reqs.contains(&"name"));
        assert!(reqs.contains(&"type"));
        assert!(reqs.contains(&"phase"));
    }

    #[test]
    fn delete_project_requires_id() {
        let tool = tools().into_iter().find(|t| t.name == "delete_project").unwrap();
        let req = tool.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert_eq!(reqs, vec!["id"]);
    }

    /// v2.25.0：reorder_projects 工具必须存在且必填 items
    #[test]
    fn reorder_projects_tool_exists_with_items_required() {
        let tool = tools().into_iter().find(|t| t.name == "reorder_projects");
        assert!(tool.is_some(), "reorder_projects 工具必须存在");
        let tool = tool.unwrap();
        let req = tool.parameters["required"].as_array().unwrap();
        let reqs: Vec<&str> = req.iter().filter_map(|v| v.as_str()).collect();
        assert_eq!(reqs, vec!["items"], "reorder_projects 必填 items");
    }
}
