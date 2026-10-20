//! 工具模块

pub mod error;
// GPUI 重写分支 / 2026-10-20：UI 事件通知抽象（解耦业务层与 UI 框架）
pub mod event_sink;
// T-3030 / v2.12.0：目录/文件复制工具（用于数据目录迁移）
pub mod fs;
pub mod id;
pub mod logger;
pub mod paths;
// GPUI 重写分支 / 2026-10-20：业务统一异步运行时（替代 tauri::async_runtime）
pub mod runtime;
// v2.17.0 / 阶段 35：Pull 模式抓取桌面选中文本（仅 Windows 实现）
pub mod selection;
