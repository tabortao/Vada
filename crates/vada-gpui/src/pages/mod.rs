//! GPUI 版页面模块（阶段 5 / 2026-10-20）
//!
//! 页面清单（对照 React 版 routes/）：
//! - [`dashboard`]       仪表盘（Dashboard.tsx）
//! - [`projects`]        项目列表（Projects.tsx）
//! - [`project_detail`]  项目详情（ProjectDetail.tsx）
//! - [`tasks`]           任务台（Tasks.tsx）
//! - [`calendar`]        日历（Calendar.tsx）
//! - [`reports`]         报告（Reports.tsx）
//! - [`review`]         复盘（Review.tsx）
//! - [`settings`]       设置（Settings.tsx）
//!
//! 数据访问：页面直调 vada-core services（决策 D-E，无 IPC），
//! 异步经 [`crate::app_state::spawn_db`]（VadaRuntime 派发 + 主线程回调）。

pub mod calendar;
pub mod common;
pub mod dashboard;
pub mod project_detail;
pub mod projects;
pub mod reports;
pub mod review;

pub mod settings;
pub mod task_form;
pub mod tasks;
