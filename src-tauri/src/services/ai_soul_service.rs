//! AI 灵魂服务（v2.11.0）
//!
//! 管理 3 份灵魂文件：SOUL.md / AGENTS.md / USER.md
//! - 存储位置：`${data_dir}/ai/`
//! - 默认值：`src-tauri/assets/ai_defaults/`（编译期 include_str!）
//! - bootstrap：3 文件不存在则从默认值复制

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::utils::error::{AppError, CmdResult};

/// 灵魂文件类型
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SoulKind {
    /// 人设（性格 / 语气 / 边界）
    Soul,
    /// 行为规则（工具调用 / 报告生成 / 复盘）
    Agents,
    /// 用户信息（基本信息 / 偏好 / 当前重点）
    User,
}

impl SoulKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            SoulKind::Soul => "soul",
            SoulKind::Agents => "agents",
            SoulKind::User => "user",
        }
    }

    /// 从字符串解析（前端传 "soul" / "agents" / "user"）
    pub fn parse(s: &str) -> Result<Self, AppError> {
        match s.to_lowercase().as_str() {
            "soul" => Ok(SoulKind::Soul),
            "agents" => Ok(SoulKind::Agents),
            "user" => Ok(SoulKind::User),
            _ => Err(AppError::Invalid(format!("未知灵魂类型: {s}"))),
        }
    }

    /// 文件名
    pub fn file_name(&self) -> &'static str {
        match self {
            SoulKind::Soul => "SOUL.md",
            SoulKind::Agents => "AGENTS.md",
            SoulKind::User => "USER.md",
        }
    }

    /// 默认内容（编译期嵌入）
    pub fn default_content(&self) -> &'static str {
        match self {
            SoulKind::Soul => include_str!("../../assets/ai_defaults/SOUL.md"),
            SoulKind::Agents => include_str!("../../assets/ai_defaults/AGENTS.md"),
            SoulKind::User => include_str!("../../assets/ai_defaults/USER.md"),
        }
    }
}

/// AI 灵魂服务
#[derive(Clone)]
pub struct AiSoulService {
    ai_dir: PathBuf, // ${data_dir}/ai/
}

impl AiSoulService {
    /// 构造
    ///
    /// `data_dir` 来自 `state.settings.data_dir()`，
    /// T-3017 / v2.11.10 后通常是 `%APPDATA%\Vada`（Roaming AppData）
    pub fn new(data_dir: &Path) -> Self {
        Self {
            ai_dir: data_dir.join("ai"),
        }
    }

    /// 启动时调用：3 文件不存在则从默认值复制
    pub async fn bootstrap(&self) -> anyhow::Result<()> {
        tokio::fs::create_dir_all(&self.ai_dir).await?;
        for kind in [SoulKind::Soul, SoulKind::Agents, SoulKind::User] {
            let path = self.path_for(kind);
            if !path.exists() {
                tokio::fs::write(&path, kind.default_content()).await?;
                tracing::info!("AI 灵魂 bootstrap: 创建默认文件 {:?}", path);
            }
        }
        Ok(())
    }

    /// 读取灵魂文件内容
    pub async fn read(&self, kind: SoulKind) -> CmdResult<String> {
        let path = self.path_for(kind);
        tokio::fs::read_to_string(&path)
            .await
            .map_err(|e| AppError::Other(format!("读取灵魂文件失败: {e}; path={:?}", path)))
    }

    /// 写回灵魂文件（原子写：tmp + rename）
    pub async fn write(&self, kind: SoulKind, content: &str) -> CmdResult<()> {
        let path = self.path_for(kind);
        let tmp = path.with_extension("md.tmp");
        tokio::fs::write(&tmp, content).await?;
        tokio::fs::rename(&tmp, &path).await?;
        tracing::info!("AI 灵魂已写入: {:?}", path);
        Ok(())
    }

    /// 重置为默认内容
    pub async fn reset(&self, kind: SoulKind) -> CmdResult<String> {
        self.write(kind, kind.default_content()).await?;
        Ok(kind.default_content().to_string())
    }

    /// 拼装灵魂三件套为 system prompt 片段
    ///
    /// 返回的字符串可直接拼到 system prompt 末尾。
    /// 任一文件不存在时用默认值（兜底）。
    pub async fn build_context(&self) -> String {
        let soul = self.read_safe(SoulKind::Soul).await;
        let agents = self.read_safe(SoulKind::Agents).await;
        let user = self.read_safe(SoulKind::User).await;

        format!(
            "# === 灵魂（SOUL）===\n{soul}\n\n# === 行为规则（AGENTS）===\n{agents}\n\n# === 关于用户（USER）===\n{user}",
            soul = soul,
            agents = agents,
            user = user,
        )
    }

    /// 安全读取（失败时回退默认值）
    async fn read_safe(&self, kind: SoulKind) -> String {
        match self.read(kind).await {
            Ok(s) if !s.trim().is_empty() => s,
            _ => kind.default_content().to_string(),
        }
    }

    /// 单个文件的绝对路径
    pub fn path_for(&self, kind: SoulKind) -> PathBuf {
        self.ai_dir.join(kind.file_name())
    }

    /// 灵魂目录路径（用于前端展示 / 打开文件夹）
    #[allow(dead_code)] // 公共 API：供前端展示 / 调试使用
    pub fn ai_dir(&self) -> &Path {
        &self.ai_dir
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn make_service() -> (TempDir, AiSoulService) {
        let tmp = TempDir::new().unwrap();
        let svc = AiSoulService::new(tmp.path());
        (tmp, svc)
    }

    #[tokio::test]
    async fn bootstrap_creates_three_files() {
        let (_tmp, svc) = make_service();
        svc.bootstrap().await.unwrap();
        assert!(svc.path_for(SoulKind::Soul).exists());
        assert!(svc.path_for(SoulKind::Agents).exists());
        assert!(svc.path_for(SoulKind::User).exists());
    }

    #[tokio::test]
    async fn read_returns_default_after_bootstrap() {
        let (_tmp, svc) = make_service();
        svc.bootstrap().await.unwrap();
        let soul = svc.read(SoulKind::Soul).await.unwrap();
        assert!(soul.contains("Vada"));
        assert!(soul.contains("我是"));
    }

    #[tokio::test]
    async fn write_persists_changes() {
        let (_tmp, svc) = make_service();
        svc.bootstrap().await.unwrap();
        svc.write(SoulKind::User, "# 自定义内容").await.unwrap();
        let content = svc.read(SoulKind::User).await.unwrap();
        assert_eq!(content, "# 自定义内容");
    }

    #[tokio::test]
    async fn reset_restores_default() {
        let (_tmp, svc) = make_service();
        svc.bootstrap().await.unwrap();
        svc.write(SoulKind::Soul, "# 修改后").await.unwrap();
        let restored = svc.reset(SoulKind::Soul).await.unwrap();
        assert!(restored.contains("Vada"));
    }

    #[tokio::test]
    async fn build_context_includes_all_three() {
        let (_tmp, svc) = make_service();
        svc.bootstrap().await.unwrap();
        let ctx = svc.build_context().await;
        assert!(ctx.contains("灵魂"));
        assert!(ctx.contains("行为规则"));
        assert!(ctx.contains("用户"));
    }

    #[tokio::test]
    async fn read_safe_falls_back_to_default_when_missing() {
        let (_tmp, svc) = make_service();
        // 不 bootstrap，直接读
        let content = svc.read_safe(SoulKind::Soul).await;
        assert!(content.contains("Vada"));
    }

    #[test]
    fn soul_kind_parse_and_as_str() {
        assert_eq!(SoulKind::parse("soul").unwrap(), SoulKind::Soul);
        assert_eq!(SoulKind::parse("agents").unwrap(), SoulKind::Agents);
        assert_eq!(SoulKind::parse("user").unwrap(), SoulKind::User);
        assert!(SoulKind::parse("invalid").is_err());

        assert_eq!(SoulKind::Soul.as_str(), "soul");
        assert_eq!(SoulKind::Soul.file_name(), "SOUL.md");
    }

    #[test]
    fn default_content_is_non_empty() {
        for kind in [SoulKind::Soul, SoulKind::Agents, SoulKind::User] {
            assert!(!kind.default_content().is_empty());
            assert!(kind.default_content().len() > 100);
        }
    }
}
