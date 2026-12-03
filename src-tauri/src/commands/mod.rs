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
// v2.29.0：项目文档（层级页面 + 版本 + 任务关联）
pub mod project_doc;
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
// v2.30.0：任务评论
pub mod task_comment;
// v2.30.7：任务进展记录（活动时间线）
pub mod task_progress;
pub mod task_status;
pub mod util;
// v2.31.0 / T-3125：上下班作息提醒弹窗
pub mod work_reminder;
// v2.32.0 / T-3126：喝水 / 站立提醒弹窗
pub mod water_reminder;
pub mod web;
