//! v2.10.0：CLI 错误类型 + 退出码
//!
//! ## 退出码约定
//! | 退出码 | 含义 | 例子 |
//! | --- | --- | --- |
//! | 0 | 成功 | 正常完成 |
//! | 2 | 数据库未找到 | 路径无效 / 文件不存在 |
//! | 3 | 参数错误 | 必填字段缺失；enum 值非法 |
//! | 4 | 资源不存在 | 项目 / 任务 ID 不存在 |
//! | 5 | 数据库 / 服务错误 | 连接失败 / 写失败 / 业务错误 |
//! | 6 | 解析错误 | JSON / ISO-8601 解析失败 |

use std::path::PathBuf;

use vada_core::utils::error::AppError;

#[derive(Debug, thiserror::Error)]
pub enum CliError {
    /// 数据库读写失败（sea-orm DbErr）
    #[error("数据库读写失败: {0}")]
    Db(#[from] sea_orm::DbErr),

    /// 数据库文件不存在或无读权限
    #[error(
        "无法打开数据库 {path:?}：文件不存在或无读权限。\n  \
         提示：\n  \
         1. 确认 Vada 已运行过（首次运行会自动建库）\n  \
         2. 或用 --db-path 指定有效路径\n  \
         3. 或设环境变量 VADA_DB_PATH=<vada.db 完整路径>"
    )]
    DbNotFound { path: PathBuf },

    /// 资源不存在
    #[error("资源不存在: {0}")]
    NotFound(String),

    /// 参数错误
    #[error("参数错误: {0}")]
    Arg(String),

    /// 数据解析失败（JSON / ISO-8601 等）
    #[error("数据解析失败: {0}")]
    Parse(String),

    /// 业务服务错误
    #[error("服务错误: {0}")]
    Service(String),

    /// 用户中断（Ctrl+C）
    #[error("操作被用户中断")]
    Interrupted,
}

/// AppError → CliError 转换
///
/// CLI 调 service 层时，service 返回 `CmdResult<T> = Result<T, AppError>`。
/// 直接 `?` 会报 trait bound 错误，统一走这个转换。
impl From<AppError> for CliError {
    fn from(e: AppError) -> Self {
        match e {
            AppError::NotFound(msg) => CliError::NotFound(msg),
            AppError::Invalid(msg) => CliError::Arg(msg),
            AppError::Sqlite(_) | AppError::Pool(_) => {
                CliError::Service(format!("DB 底层错误: {e}"))
            }
            AppError::Json(_) => CliError::Parse(format!("JSON 解析失败: {e}")),
            AppError::Io(_) => CliError::Service(format!("IO 错误: {e}")),
            other => CliError::Service(other.to_string()),
        }
    }
}

impl CliError {
    /// 退出码
    pub fn exit_code(&self) -> i32 {
        match self {
            CliError::DbNotFound { .. } => 2,
            CliError::Arg(_) => 3,
            CliError::NotFound(_) => 4,
            CliError::Db(_) | CliError::Service(_) | CliError::Interrupted => 5,
            CliError::Parse(_) => 6,
        }
    }
}

pub type CliResult<T> = Result<T, CliError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exit_code_for_db_not_found_is_2() {
        let e = CliError::DbNotFound {
            path: PathBuf::from("/nonexistent"),
        };
        assert_eq!(e.exit_code(), 2);
    }

    #[test]
    fn exit_code_for_arg_error_is_3() {
        let e = CliError::Arg("缺少 --title".to_string());
        assert_eq!(e.exit_code(), 3);
    }

    #[test]
    fn exit_code_for_not_found_is_4() {
        let e = CliError::NotFound("task xxx 不存在".to_string());
        assert_eq!(e.exit_code(), 4);
    }

    #[test]
    fn exit_code_for_db_error_is_5() {
        let e = CliError::Db(sea_orm::DbErr::Conn(sea_orm::RuntimeErr::Internal(
            "test".to_string(),
        )));
        assert_eq!(e.exit_code(), 5);
    }

    #[test]
    fn exit_code_for_parse_error_is_6() {
        let e = CliError::Parse("JSON 错误".to_string());
        assert_eq!(e.exit_code(), 6);
    }
}
