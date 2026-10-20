//! AI 工具调用 — 核心抽象 + 注册表
//!
//! v2.11.0：OpenAI Function Calling 支持。AI 可调用 22 个工具（项目 7 + 任务 9 + 备注 5 + 时间 1）
//! 直接读写 Vada 数据。
//!
//! ## 设计
//! - `Tool` = name + description + parameters(JSON Schema) + handler
//! - `ToolContext` 注入 db / data_dir / event sink
//! - 22 个工具由 `project.rs` / `task.rs` / `project_note.rs` / `time.rs` 子模块提供
//! - `all_tools()` 聚合全部工具
//!
//! ## 调用方
//! - [`crate::ai::tool_runner`]：循环执行（5 轮上限）
//! - Tauri 壳 `vada_lib::commands::ai`：ai_chat IPC 入口
//! - vada-api `crate::api::mcp::handlers`（vada-api 侧）：MCP tools/list 与 tools/call
//!
//! ## 测试
//! - `tests::tool_schemas_valid` — 22 个工具 schema 必填字段验证
//! - `tests::all_tools_have_unique_names` — 名称不重复

use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;
use sea_orm::DatabaseConnection;
use serde_json::Value;

use crate::utils::error::CmdResult;
use crate::utils::event_sink::EventSink;

pub mod project;
pub mod project_note;
pub mod task;
pub mod time;

/// 工具执行上下文（注入到所有 ToolHandler）
///
/// - `db`：SeaORM 异步连接（用于读写项目/任务等业务表）
/// - `data_dir`：Vada 数据目录（创建项目时计算 folder_path）
/// - `sink`：UI 事件通知（写操作后通知 UI 层刷新；Tauri/GPUI 各有实现）
#[derive(Clone)]
pub struct ToolContext {
    pub db: Arc<DatabaseConnection>,
    pub data_dir: std::path::PathBuf,
    pub sink: Arc<dyn EventSink>,
}

impl ToolContext {
    pub fn new(db: Arc<DatabaseConnection>, data_dir: std::path::PathBuf, sink: Arc<dyn EventSink>) -> Self {
        Self { db, data_dir, sink }
    }
}

/// 工具执行结果（直接序列化为 JSON 返回给 LLM）
pub type ToolResult = Value;

/// 工具处理器 trait
///
/// 每个工具实现一个 Handler，AI 调用时由 `tool_runner` 调 `execute` 拿到结果。
#[async_trait]
pub trait ToolHandler: Send + Sync {
    /// 执行工具逻辑
    /// - `args`：LLM 传入的参数（已通过 schema 校验，结构符合约定）
    /// - 返回：JSON 值（序列化为字符串发给 LLM 作为 tool result）
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult>;
}

/// 工具定义（OpenAI function calling 标准格式）
///
/// 注册到全局工具表。`parameters` 必须严格符合 OpenAI JSON Schema：
/// ```json
/// { "type": "object", "properties": {...}, "required": [...] }
/// ```
#[derive(Clone)]
pub struct Tool {
    /// 工具名称（英文/下划线，AI 通过 name 选中工具）
    pub name: &'static str,
    /// 工具描述（中文，告诉 AI 何时使用）
    pub description: &'static str,
    /// OpenAI JSON Schema（参数定义）
    pub parameters: Value,
    /// 实际执行器
    pub handler: Arc<dyn ToolHandler>,
}

impl Tool {
    /// 序列化为 OpenAI function 格式（用于 ChatRequest.tools 字段）
    pub fn to_openai_function(&self) -> Value {
        serde_json::json!({
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.parameters,
            }
        })
    }
}

/// 全局工具注册表（懒加载，所有工具一次性构建）
///
/// 内部用 HashMap 加速 by-name 查询；`all_tools()` 给出稳定顺序（用于 OpenAI 发送）。
pub struct ToolRegistry {
    by_name: HashMap<&'static str, Tool>,
    ordered: Vec<Tool>,
}

impl ToolRegistry {
    /// 构建默认工具集（v2.25.0：22 个 = 7 项目 + 9 任务 + 5 备注 + 1 时间）
    pub fn default() -> Self {
        let tools = project::tools();
        let mut tools = tools;
        tools.extend(project_note::tools());
        tools.extend(task::tools());
        tools.extend(time::tools());

        let mut by_name = HashMap::new();
        let mut ordered = Vec::new();
        for t in tools {
            by_name.insert(t.name, t.clone());
            ordered.push(t);
        }
        Self { by_name, ordered }
    }

    /// v2.26.0 / T-3093-4：测试用构造（传入自定义工具列表，跳过默认 22 个）
    ///
    /// - 生产代码统一用 `default()`（含全部 22 个 Vada 业务工具）
    /// - 单元测试用此方法构造「纯 mock 工具」注册表，避免触发真实 DB / 写盘
    /// - 接受 `&[Tool]`（借用）避免测试代码重复 clone
    pub fn with_tools(tools: &[Tool]) -> Self {
        let mut by_name = HashMap::new();
        let mut ordered = Vec::new();
        for t in tools {
            by_name.insert(t.name, t.clone());
            ordered.push(t.clone());
        }
        Self { by_name, ordered }
    }

    /// 全部工具（OpenAI 发送顺序）
    pub fn all(&self) -> &[Tool] {
        &self.ordered
    }

    /// 按名称查找
    pub fn get(&self, name: &str) -> Option<&Tool> {
        self.by_name.get(name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_tools_have_unique_names() {
        let reg = ToolRegistry::default();
        let mut names: Vec<&str> = reg.all().iter().map(|t| t.name).collect();
        names.sort();
        let len_before = names.len();
        names.dedup();
        assert_eq!(names.len(), len_before, "工具名称必须唯一");
    }

    #[test]
    fn all_tools_have_valid_schemas() {
        let reg = ToolRegistry::default();
        for tool in reg.all() {
            assert!(!tool.name.is_empty(), "工具名不能为空");
            assert!(!tool.description.is_empty(), "工具描述不能为空");
            let p = &tool.parameters;
            assert_eq!(p["type"], "object", "工具 {} 的 parameters.type 必须为 object", tool.name);
            assert!(p.get("properties").is_some(), "工具 {} 缺少 properties 字段", tool.name);
        }
    }

    #[test]
    fn expected_tool_count_is_22() {
        // v2.13.3 / T-3033-fix3：新增 get_current_time 后总数 17 → 18
        // v2.16.0 / T-3064：新增 count_tasks 后总数 18 → 19
        // v2.18.0：新增 purge_task + restore_task 后总数 19 → 21
        // v2.25.0：新增 reorder_projects 后总数 21 → 22
        // （7 项目 + 9 任务 + 5 备注 + 1 时间）
        let reg = ToolRegistry::default();
        assert_eq!(reg.all().len(), 22, "应有 22 个工具");
    }

    #[test]
    fn expected_tool_names() {
        let reg = ToolRegistry::default();
        let names: Vec<&str> = reg.all().iter().map(|t| t.name).collect();
        for n in &["list_projects", "get_project", "create_project", "update_project", "archive_project", "delete_project"] {
            assert!(names.contains(n), "缺少项目工具: {n}");
        }
        // v2.25.0：新增 reorder_projects
        assert!(names.contains(&"reorder_projects"), "缺少 v2.25.0 项目工具: reorder_projects");
        for n in &["list_tasks", "get_task", "create_task", "update_task", "complete_task", "delete_task"] {
            assert!(names.contains(n), "缺少任务工具: {n}");
        }
        // v2.18.0：软删除 + 恢复（垃圾桶功能）
        for n in &["purge_task", "restore_task"] {
            assert!(names.contains(n), "缺少 v2.18.0 任务工具: {n}");
        }
        for n in &["list_project_notes", "get_project_note", "create_project_note", "update_project_note", "delete_project_note"] {
            assert!(names.contains(n), "缺少备注工具: {n}");
        }
        // v2.13.3 / T-3033-fix3
        assert!(names.contains(&"get_current_time"), "缺时间工具: get_current_time");
    }
}
