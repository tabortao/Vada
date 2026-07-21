//! v2.10.0：子命令模块集合
//!
//! 每个子模块对应一个资源（health / project / task / tag / sub_task / note / review / payment）。
//! T-2021 阶段：所有子命令已改为 async，接收 `Arc<DatabaseConnection>`。
//! T-2022 ~ T-2029 阶段：填充实际 sea-orm service 调用。

pub mod health;
pub mod note;
pub mod payment;
pub mod project;
pub mod review;
pub mod sub_task;
pub mod tag;
pub mod task;
