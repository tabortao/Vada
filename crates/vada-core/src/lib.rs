//! vada-core：Vada 业务核心库（GPUI 重写分支 / 2026-10-20 workspace 化）
//!
//! 从 src-tauri 拆出、**零 Tauri 依赖**的业务层：
//! - [db]       SQLite（rusqlite 双轨 + SeaORM）、迁移、entities / models
//! - [services] 21 个业务 Service（项目 / 任务 / 提醒 / 设置 / AI 对话等）
//! - [ai]       OpenAI 兼容协议、21 个 AI 工具、tool_runner 流式编排
//! - [backup]   数据备份 / 恢复（zip）
//! - [utils]    EventSink 事件抽象、VadaRuntime 运行时、路径 / 日志 / id 等工具
//!
//! 使用方：
//! - `src-tauri`（Tauri 壳：commands IPC 适配 + 托盘 / 快捷键 / 窗口）
//! - `crates/vada-api`（axum RESTful + MCP，依赖本 crate）
//! - `crates/vada-gpui`（GPUI 版 UI，直调 services，阶段 4 起步）
//!
//! 模块间引用保持原 `crate::services::X` 路径不变（crate 根即本 lib），
//! 外部 crate 以 `vada_core::services::X` 访问。

pub mod ai;
pub mod backup;
pub mod db;
pub mod services;
pub mod utils;
