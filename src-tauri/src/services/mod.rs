//! 业务服务层

pub mod project_service;
pub mod task_service;
pub mod tag_service;
pub mod settings_service;
pub mod dashboard_service;
pub mod focus_service;
pub mod energy_service;
pub mod attachment_service;
pub mod payment_service;
pub mod review_service;
pub mod report_service;
pub mod project_note_service;
pub mod project_review_service;
pub mod reminder_service;
pub mod sub_task_service;
pub mod task_status_service;
// v2.11.0：AI 灵魂三件套（SOUL.md / AGENTS.md / USER.md）
pub mod ai_soul_service;
// v2.11.0 T-3003：AI 记忆系统
pub mod ai_memory_service;
// v2.11.0 T-3004：AI 技能系统
pub mod ai_skill_service;
// v2.11.0 T-3005：AI 多对话历史
pub mod ai_conversation_service;
// v2.29.0：项目文档（层级页面 + 版本 + 任务关联）
pub mod project_doc_service;
mod project_doc_support;
// v2.30.0：任务评论
pub mod task_comment_service;
// v2.30.7：任务进展记录（活动时间线）
pub mod task_progress_service;
// v2.31.0 / T-3125：上下班作息提醒（时间判定 + 今日统计）
pub mod work_reminder_service;
// v2.32.0 / T-3126：喝水 / 站立提醒
pub mod water_reminder_service;
