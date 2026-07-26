//! 工具模块

pub mod error;
// T-3030 / v2.12.0：目录/文件复制工具（用于数据目录迁移）
pub mod fs;
pub mod id;
pub mod logger;
pub mod paths;
// v2.17.0 / 阶段 35：Pull 模式抓取桌面选中文本（仅 Windows 实现）
pub mod selection;
