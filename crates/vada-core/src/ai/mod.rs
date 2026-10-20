//! AI 模块
//!
//! v2.11.0 扩展：
//! - OpenAI 兼容协议客户端（含 function calling 支持）
//! - 12 个工具注册表（项目 6 + 任务 6）
//! - 工具调用编排器（tool_runner）
//! - 报告占位符替换引擎
//! - 4 套报告 AI 提示词
//!
//! v2.26.0 扩展：
//! - `stream` SSE 解析层（OpenAI 兼容协议流式响应 → StreamDelta）

pub mod openai_compat;
pub mod placeholders;
pub mod prompts;
/// v2.11.0：AI 工具调用（function calling）
pub mod tool_runner;
/// v2.26.0：SSE 流式解析层 + 跨 chunk 累积器
pub mod stream;
/// v2.11.0：工具注册表（项目 6 + 任务 6 = 12 个）
pub mod tools;
