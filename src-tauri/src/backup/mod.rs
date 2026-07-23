//! 数据备份模块
//!
//! 负责把 `vada.db` + 所有项目文件夹打包成 ZIP 备份。
//! 一键备份（T-1004）+ 恢复（T-1005）+ 调度（T-1006）共用此模块。
//!
//! T-3032 / v2.12.2：分阶段恢复（`restore` 模块）解决 SQLite 文件锁冲突。

pub mod restore;
pub mod zipper;
