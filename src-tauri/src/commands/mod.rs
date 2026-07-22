//! Tauri IPC 命令

pub mod ai;
pub mod ai_extract;
pub mod ai_soul;
// v2.11.0 T-3003：AI 记忆 IPC 命令
pub mod ai_memory;
// v2.11.0 T-3004：AI 技能 IPC 命令
pub mod ai_skill;
// v2.11.0 T-3005：AI 多对话历史 IPC 命令
pub mod ai_conversation;
pub mod attachment;
pub mod backup;
pub mod dashboard;
pub mod energy;
pub mod floating_ball;
pub mod focus;
pub mod payment;
pub mod project;
pub mod project_note;
pub mod project_review;
pub mod quick_add;
pub mod reminder;
pub mod sub_task;
pub mod report;
pub mod review;
pub mod settings;
pub mod tag;
pub mod task;
pub mod task_status;
pub mod util;
