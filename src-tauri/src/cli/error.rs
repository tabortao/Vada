//! v2.10.0：CLI 错误类型 + 退出码
//!
//! ## 退出码约定
//! | 退出码 | 含义 | 例子 |
//! | --- | --- | --- |
//! | 0 | 成功 | 正常完成 |
//! | 2 | 用法错误 / 数据库未找到 | clap 参数解析失败；路径无效 / 文件不存在 |
//! | 3 | 参数值非法 | 必填字段缺失；enum 值非法 |
//! | 4 | 资源不存在 | 项目 / 任务 ID 不存在 |
//! | 5 | 数据库 / 服务错误 | 连接失败 / 写失败 / 业务错误 |
//! | 6 | 解析错误 | JSON / ISO-8601 解析失败 |
//! | 7 | 版本冲突 | 乐观锁 `base_version` 不一致（v2.30.8 新增） |
//!
//! ## 结构化错误输出（v2.30.8）
//! - `--json` 模式：stderr 输出 `{"ok":false,"error":{"code":"...","message":"..."}}`
//! - 默认模式：stderr 输出人类可读 `❌ ...`（中文文案与旧版一致）
//! - 退出码由 [CliError::exit_code] 统一决定；非 CliError（如 anyhow 包装）退化为 1 / `internal`

use std::path::PathBuf;

use crate::utils::error::AppError;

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

    /// 乐观锁版本冲突（v2.30.8）
    #[error("版本冲突: {0}")]
    Conflict(String),

    /// 用户中断（Ctrl+C）
    #[error("操作被用户中断")]
    Interrupted,
}

impl From<AppError> for CliError {
    fn from(e: AppError) -> Self {
        match e {
            AppError::NotFound(msg) => CliError::NotFound(msg),
            AppError::Invalid(msg) => CliError::Arg(msg),
            AppError::Conflict(msg) => CliError::Conflict(msg),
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
            CliError::Conflict(_) => 7,
        }
    }

    /// 稳定错误码（写入结构化输出）
    pub fn code(&self) -> &'static str {
        match self {
            CliError::Db(_) => "storage",
            CliError::DbNotFound { .. } => "not_found",
            CliError::NotFound(_) => "not_found",
            CliError::Arg(_) => "invalid_argument",
            CliError::Parse(_) => "parse_error",
            CliError::Service(_) => "internal",
            CliError::Conflict(_) => "conflict",
            CliError::Interrupted => "interrupted",
        }
    }
}

/// 把 `main()` 捕获到的 anyhow 错误渲染为「一行输出 + 退出码」
///
/// - 能从 anyhow 链上 downcast 出 [CliError] 时，使用其 code / exit_code
/// - 否则退化为 `internal` / 退出码 1
pub fn render_error(e: &anyhow::Error, json_mode: bool) -> (String, i32) {
    let cli_err = e.downcast_ref::<CliError>();
    let code = cli_err.map(CliError::code).unwrap_or("internal");
    let exit = cli_err.map(CliError::exit_code).unwrap_or(1);
    let line = if json_mode {
        serde_json::json!({
            "ok": false,
            "error": { "code": code, "message": e.to_string() }
        })
        .to_string()
    } else {
        format!("❌ {e}")
    };
    (line, exit)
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

    #[test]
    fn exit_code_for_conflict_is_7() {
        let e = CliError::Conflict("文档已被其他端更新".to_string());
        assert_eq!(e.exit_code(), 7);
        assert_eq!(e.code(), "conflict");
    }

    #[test]
    fn app_error_conflict_maps_to_cli_conflict() {
        let e: CliError = AppError::Conflict("版本不一致".into()).into();
        assert!(matches!(e, CliError::Conflict(_)));
        assert_eq!(e.exit_code(), 7);
    }

    #[test]
    fn render_error_json_mode_is_structured() {
        let err = anyhow::Error::new(CliError::Conflict("版本不一致".into()));
        let (line, code) = render_error(&err, true);
        assert_eq!(code, 7);
        let v: serde_json::Value = serde_json::from_str(&line).expect("应为合法 JSON");
        assert_eq!(v["ok"], false);
        assert_eq!(v["error"]["code"], "conflict");
        assert!(v["error"]["message"].as_str().unwrap().contains("版本不一致"));
    }

    #[test]
    fn render_error_human_mode_is_readable() {
        let err = anyhow::Error::new(CliError::NotFound("任务不存在".into()));
        let (line, code) = render_error(&err, false);
        assert_eq!(code, 4);
        assert!(line.starts_with('❌'));
        assert!(line.contains("任务不存在"));
    }

    #[test]
    fn render_error_unknown_falls_back_to_internal() {
        let err = anyhow::anyhow!("裸错误");
        let (line, code) = render_error(&err, true);
        assert_eq!(code, 1);
        let v: serde_json::Value = serde_json::from_str(&line).expect("应为合法 JSON");
        assert_eq!(v["error"]["code"], "internal");
    }
}
