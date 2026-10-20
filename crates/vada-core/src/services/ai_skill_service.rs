//! AI 技能服务（v2.11.0 T-3004）
//!
//! 技能（Skill）是一种结构化提示：每个技能是一个 `.md` 文件，包含 YAML frontmatter
//! （name / description / trigger / enabled）和正文（执行流程 / 输出格式 / 示例）。
//!
//! ## 文件位置
//! - 默认技能（只读）：`src-tauri/assets/ai_defaults/skills/`
//! - 用户技能（可增删改）：`${data_dir}/ai/skills/`
//!
//! ## bootstrap 逻辑
//! - 用户目录不存在 → 创建
//! - 默认技能中有的、用户目录里没有的 → 复制（一次性的"安装"行为）
//! - 用户目录里已有同名文件 → 跳过（不覆盖用户修改）
//!
//! ## enable / disable
//! 通过修改文件 YAML frontmatter 中的 `enabled: true/false` 实现，不引入新表。
//!
//! ## 自动注入
//! - 用户输入 `/weekly` 时，AI chat 命令自动查找匹配 trigger 的技能
//! - 把技能正文追加到 system prompt（与灵魂 / 记忆并列）
//! - 拼装顺序：SYSTEM_PROMPT → SOUL → AGENTS → USER → 记忆 → 技能

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::utils::error::{AppError, CmdResult};

/// 技能元数据（解析自 .md 文件的 YAML frontmatter）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SkillMeta {
    /// 技能唯一标识（同目录内 = 文件名去掉 .md）
    pub id: String,
    /// 文件名（如 "weekly.md"）
    pub file_name: String,
    /// 技能名（来自 frontmatter `name`）
    pub name: String,
    /// 技能描述（来自 frontmatter `description`）
    pub description: String,
    /// 触发词（来自 frontmatter `trigger`，如 "/weekly"）
    pub trigger: String,
    /// 是否启用（来自 frontmatter `enabled`）
    pub enabled: bool,
    /// 文件绝对路径
    pub path: String,
    /// 文件字节数
    pub size: i64,
    /// 是否为系统预设（默认 skills 目录里复制来的）
    pub is_system: bool,
    /// 修改时间（ISO-8601）
    pub modified_at: Option<String>,
}

/// 技能内容（meta + 正文）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SkillContent {
    pub meta: SkillMeta,
    pub body: String,
}

/// 技能触发匹配（用户在聊天框输入 "/xxx" 时返回）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SkillTrigger {
    pub id: String,
    pub name: String,
    pub trigger: String,
    pub description: String,
}

#[derive(Clone)]
pub struct AiSkillService {
    /// 用户技能目录
    skills_dir: PathBuf,
}

impl AiSkillService {
    /// 构造
    ///
    /// `data_dir` 来自 `state.data_dir`
    pub fn new(data_dir: &Path) -> Self {
        Self {
            skills_dir: data_dir.join("ai").join("skills"),
        }
    }

    /// 默认技能（编译期嵌入，避免依赖运行时相对路径）
    ///
    /// id → content
    /// - 通过 `include_str!` 把 .md 文件原样嵌入二进制
    /// - dev / production 行为一致
    fn default_skills() -> &'static [(&'static str, &'static str)] {
        &[
            (
                "周报生成",
                include_str!("../../assets/ai_defaults/skills/周报生成.md"),
            ),
        ]
    }

    /// 启动时调用：建目录 + 复制默认技能
    pub async fn bootstrap(&self) -> anyhow::Result<()> {
        tokio::fs::create_dir_all(&self.skills_dir).await?;

        // 复制默认技能（用户目录没有才复制）
        for (id, content) in Self::default_skills() {
            let path = self.skills_dir.join(format!("{id}.md"));
            if !path.exists() {
                if tokio::fs::write(&path, content).await.is_ok() {
                    tracing::info!("AI 技能 bootstrap: 复制默认技能 {:?}", path);
                }
            }
        }
        Ok(())
    }

    /// 列出所有技能（含启用 / 禁用）
    pub async fn list(&self) -> CmdResult<Vec<SkillMeta>> {
        self.list_in_dir(&self.skills_dir, false).await
    }

    /// 只列出启用的技能
    pub async fn list_enabled(&self) -> CmdResult<Vec<SkillMeta>> {
        let all = self.list().await?;
        Ok(all.into_iter().filter(|s| s.enabled).collect())
    }

    /// 按 trigger 精确匹配（输入 "/weekly" 找到 "weekly" 技能）
    pub async fn find_by_trigger(&self, trigger: &str) -> CmdResult<Option<SkillContent>> {
        let normalized = trigger.trim().trim_start_matches('/').trim();
        if normalized.is_empty() {
            return Ok(None);
        }
        let all = self.list_enabled().await?;
        for meta in all {
            let m_trigger = meta.trigger.trim().trim_start_matches('/').to_lowercase();
            if m_trigger == normalized.to_lowercase() {
                let body = self.read_body(&meta)?;
                return Ok(Some(SkillContent { meta, body }));
            }
        }
        Ok(None)
    }

    /// 列出所有启用的技能 trigger（用于前端 "/" 触发下拉）
    pub async fn list_triggers(&self) -> CmdResult<Vec<SkillTrigger>> {
        let enabled = self.list_enabled().await?;
        Ok(enabled
            .into_iter()
            .map(|m| SkillTrigger {
                id: m.id,
                name: m.name,
                trigger: m.trigger,
                description: m.description,
            })
            .collect())
    }

    /// 按 ID 读取技能（meta + body）
    pub async fn read(&self, id: &str) -> CmdResult<SkillContent> {
        let path = self.path_for_id(id);
        if !path.exists() {
            return Err(AppError::NotFound(format!("技能不存在: {id}")));
        }
        let raw = tokio::fs::read_to_string(&path)
            .await
            .map_err(|e| AppError::Other(format!("读取技能失败: {e}; path={:?}", path)))?;
        let meta = self.parse_meta(id, &path, &raw).await?;
        let body = strip_frontmatter(&raw);
        Ok(SkillContent { meta, body })
    }

    /// 创建 / 覆盖技能（id = 文件名去掉 .md）
    pub async fn write(&self, id: &str, content: &str) -> CmdResult<()> {
        validate_id(id)?;
        // 确保目录存在
        tokio::fs::create_dir_all(&self.skills_dir).await?;
        let path = self.path_for_id(id);
        let tmp = path.with_extension("md.tmp");
        tokio::fs::write(&tmp, content).await?;
        tokio::fs::rename(&tmp, &path).await?;
        tracing::info!("AI 技能已写入: {:?}", path);
        Ok(())
    }

    /// 切换启用 / 禁用（修改 frontmatter `enabled` 字段）
    pub async fn set_enabled(&self, id: &str, enabled: bool) -> CmdResult<SkillMeta> {
        let content = self.read(id).await?;
        let raw = tokio::fs::read_to_string(&self.path_for_id(id))
            .await
            .map_err(|e| AppError::Other(format!("读取技能失败: {e}")))?;
        let new_raw = update_frontmatter_field(&raw, "enabled", if enabled { "true" } else { "false" });
        self.write(id, &new_raw).await?;
        let _ = content; // suppress unused
        // 返回新 meta
        let list = self.list().await?;
        list.into_iter()
            .find(|m| m.id == id)
            .ok_or_else(|| AppError::NotFound(format!("技能不存在: {id}")))
    }

    /// 删除技能
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let path = self.path_for_id(id);
        if !path.exists() {
            return Err(AppError::NotFound(format!("技能不存在: {id}")));
        }
        tokio::fs::remove_file(&path)
            .await
            .map_err(|e| AppError::Other(format!("删除技能失败: {e}")))?;
        Ok(())
    }

    /// 技能目录路径（用于前端「打开文件夹」）
    pub fn skills_dir(&self) -> &Path {
        &self.skills_dir
    }

    // ============================================================
    // 内部辅助
    // ============================================================

    /// 列出指定目录中的所有 .md 技能
    async fn list_in_dir(&self, dir: &Path, is_system: bool) -> CmdResult<Vec<SkillMeta>> {
        if !dir.is_dir() {
            return Ok(Vec::new());
        }
        let mut entries = tokio::fs::read_dir(dir).await?;
        let mut out = Vec::new();
        while let Some(entry) = entries.next_entry().await? {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) != Some("md") {
                continue;
            }
            let file_name = match path.file_name().and_then(|s| s.to_str()) {
                Some(s) => s.to_string(),
                None => continue,
            };
            let id = file_name.trim_end_matches(".md").to_string();
            let raw = match tokio::fs::read_to_string(&path).await {
                Ok(s) => s,
                Err(_) => continue,
            };
            let meta = match self.parse_meta(&id, &path, &raw).await {
                Ok(m) => m,
                Err(_) => continue,
            };
            out.push(SkillMeta {
                is_system,
                ..meta
            });
        }
        // 按 name 排序
        out.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(out)
    }

    /// 解析 frontmatter → SkillMeta
    async fn parse_meta(&self, id: &str, path: &Path, raw: &str) -> CmdResult<SkillMeta> {
        let fm = parse_frontmatter(raw);
        let name = fm
            .get("name")
            .cloned()
            .unwrap_or_else(|| id.to_string());
        let description = fm.get("description").cloned().unwrap_or_default();
        let trigger = fm.get("trigger").cloned().unwrap_or_default();
        let enabled = fm
            .get("enabled")
            .map(|v| v.to_lowercase() == "true")
            .unwrap_or(true);

        let meta_fs = tokio::fs::metadata(path).await.ok();
        let (size, modified_at) = match meta_fs {
            Some(m) => {
                let modified = m.modified().ok().map(|t| {
                    let dt: chrono::DateTime<chrono::Local> = t.into();
                    dt.format("%Y-%m-%d %H:%M:%S").to_string()
                });
                (m.len() as i64, modified)
            }
            None => (0, None),
        };

        Ok(SkillMeta {
            id: id.to_string(),
            file_name: path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string(),
            name,
            description,
            trigger,
            enabled,
            path: path.to_string_lossy().to_string(),
            size,
            is_system: false, // 由 caller 覆盖
            modified_at,
        })
    }

    /// 读取 body（去掉 frontmatter）
    fn read_body(&self, meta: &SkillMeta) -> CmdResult<String> {
        let raw = std::fs::read_to_string(&meta.path)
            .map_err(|e| AppError::Other(format!("读取技能失败: {e}; path={}", meta.path)))?;
        Ok(strip_frontmatter(&raw))
    }

    /// ID → 文件绝对路径
    fn path_for_id(&self, id: &str) -> PathBuf {
        self.skills_dir.join(format!("{id}.md"))
    }
}

// ============================================================
// 校验
// ============================================================

fn validate_id(id: &str) -> CmdResult<()> {
    if id.is_empty() {
        return Err(AppError::Invalid("技能 id 不能为空".into()));
    }
    if id.contains('/') || id.contains('\\') || id.contains("..") {
        return Err(AppError::Invalid(format!("非法技能 id: {id}")));
    }
    Ok(())
}

// ============================================================
// 极简 YAML frontmatter 解析（仅支持 `key: value` 形式，不支持嵌套 / 多行）
// ============================================================

/// 解析 frontmatter → (frontmatter map, body)
///
/// 仅支持简单的 `key: value` 形式（YAML 子集），够用且无依赖。
pub fn parse_frontmatter(raw: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    let trimmed = raw.trim_start_matches('\u{feff}'); // 去 BOM
    if !trimmed.starts_with("---") {
        return map;
    }
    // 找第二个 ---
    let after_first = &trimmed[3..];
    let after_first = after_first.trim_start_matches('\r').trim_start_matches('\n');
    if let Some(end_idx) = after_first.find("\n---") {
        let block = &after_first[..end_idx];
        for line in block.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if let Some(colon) = line.find(':') {
                let key = line[..colon].trim().to_string();
                let value = line[colon + 1..].trim().trim_matches('"').to_string();
                if !key.is_empty() {
                    map.insert(key, value);
                }
            }
        }
    }
    map
}

/// 去掉 frontmatter，返回 body
pub fn strip_frontmatter(raw: &str) -> String {
    let trimmed = raw.trim_start_matches('\u{feff}');
    if !trimmed.starts_with("---") {
        return raw.to_string();
    }
    let after_first = &trimmed[3..];
    let after_first = after_first.trim_start_matches('\r').trim_start_matches('\n');
    if let Some(end_idx) = after_first.find("\n---") {
        let rest = &after_first[end_idx + 4..];
        return rest
            .trim_start_matches('\r')
            .trim_start_matches('\n')
            .to_string();
    }
    raw.to_string()
}

/// 更新 frontmatter 中的某个字段（不存在则追加）
pub fn update_frontmatter_field(raw: &str, key: &str, value: &str) -> String {
    let trimmed = raw.trim_start_matches('\u{feff}');
    if !trimmed.starts_with("---") {
        // 没有 frontmatter，加一个
        return format!("---\n{key}: {value}\n---\n\n{raw}");
    }
    let after_first = &trimmed[3..];
    let after_first = after_first.trim_start_matches('\r').trim_start_matches('\n');
    if let Some(end_idx) = after_first.find("\n---") {
        let block = &after_first[..end_idx];
        let rest = &after_first[end_idx + 4..];
        let mut new_block = String::new();
        let mut found = false;
        for line in block.lines() {
            if line.trim_start().starts_with(&format!("{key}:")) {
                new_block.push_str(&format!("{key}: {value}\n"));
                found = true;
            } else {
                new_block.push_str(line);
                new_block.push('\n');
            }
        }
        if !found {
            new_block.push_str(&format!("{key}: {value}\n"));
        }
        format!(
            "---\n{}\n---{}",
            new_block.trim_end(),
            rest
        )
    } else {
        raw.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_service() -> (tempfile::TempDir, AiSkillService) {
        let tmp = tempfile::TempDir::new().unwrap();
        let svc = AiSkillService::new(tmp.path());
        (tmp, svc)
    }

    #[tokio::test]
    async fn list_empty_when_dir_missing() {
        let (_tmp, svc) = make_service();
        let list = svc.list().await.unwrap();
        assert!(list.is_empty());
    }

    #[tokio::test]
    async fn bootstrap_creates_dir() {
        let (_tmp, svc) = make_service();
        svc.bootstrap().await.unwrap();
        assert!(svc.skills_dir.exists());
    }

    #[tokio::test]
    async fn write_and_read_round_trip() {
        let (_tmp, svc) = make_service();
        let content = "---\nname: 测试\ndescription: 描述\ntrigger: /test\nenabled: true\n---\n\n# body\n\n内容";
        svc.write("test", content).await.unwrap();
        let got = svc.read("test").await.unwrap();
        assert_eq!(got.meta.name, "测试");
        assert_eq!(got.meta.trigger, "/test");
        assert!(got.meta.enabled);
        assert!(got.body.contains("body"));
    }

    #[tokio::test]
    async fn list_returns_all_skills() {
        let (_tmp, svc) = make_service();
        svc.write("a", "---\nname: A\ntrigger: /a\nenabled: true\n---\nbody a").await.unwrap();
        svc.write("b", "---\nname: B\ntrigger: /b\nenabled: false\n---\nbody b").await.unwrap();
        let list = svc.list().await.unwrap();
        assert_eq!(list.len(), 2);
        let a = list.iter().find(|m| m.id == "a").unwrap();
        let b = list.iter().find(|m| m.id == "b").unwrap();
        assert!(a.enabled);
        assert!(!b.enabled);
    }

    #[tokio::test]
    async fn list_enabled_filters_disabled() {
        let (_tmp, svc) = make_service();
        svc.write("a", "---\nname: A\ntrigger: /a\nenabled: true\n---\nbody").await.unwrap();
        svc.write("b", "---\nname: B\ntrigger: /b\nenabled: false\n---\nbody").await.unwrap();
        let enabled = svc.list_enabled().await.unwrap();
        assert_eq!(enabled.len(), 1);
        assert_eq!(enabled[0].id, "a");
    }

    #[tokio::test]
    async fn find_by_trigger_matches_case_insensitive() {
        let (_tmp, svc) = make_service();
        svc.write("weekly", "---\nname: 周报\ntrigger: /weekly\nenabled: true\n---\n周报内容").await.unwrap();
        let found = svc.find_by_trigger("/Weekly").await.unwrap();
        assert!(found.is_some());
        let found = found.unwrap();
        assert_eq!(found.meta.id, "weekly");
        assert!(found.body.contains("周报"));
    }

    #[tokio::test]
    async fn find_by_trigger_returns_none_when_not_found() {
        let (_tmp, svc) = make_service();
        svc.write("weekly", "---\nname: 周报\ntrigger: /weekly\nenabled: true\n---\n周报").await.unwrap();
        let found = svc.find_by_trigger("/unknown").await.unwrap();
        assert!(found.is_none());
    }

    #[tokio::test]
    async fn find_by_trigger_skips_disabled() {
        let (_tmp, svc) = make_service();
        svc.write("weekly", "---\nname: 周报\ntrigger: /weekly\nenabled: false\n---\n周报").await.unwrap();
        let found = svc.find_by_trigger("/weekly").await.unwrap();
        assert!(found.is_none());
    }

    #[tokio::test]
    async fn set_enabled_toggles() {
        let (_tmp, svc) = make_service();
        svc.write("x", "---\nname: X\ntrigger: /x\nenabled: true\n---\nbody").await.unwrap();
        let m1 = svc.set_enabled("x", false).await.unwrap();
        assert!(!m1.enabled);
        let m2 = svc.set_enabled("x", true).await.unwrap();
        assert!(m2.enabled);
    }

    #[tokio::test]
    async fn delete_removes_file() {
        let (_tmp, svc) = make_service();
        svc.write("x", "---\nname: X\ntrigger: /x\n---\nbody").await.unwrap();
        svc.delete("x").await.unwrap();
        let r = svc.read("x").await;
        assert!(matches!(r, Err(AppError::NotFound(_))));
    }

    #[test]
    fn frontmatter_parse_basic() {
        let raw = "---\nname: 测试\ndescription: 描述\ntrigger: /x\nenabled: true\n---\n\nbody";
        let fm = parse_frontmatter(raw);
        assert_eq!(fm.get("name").unwrap(), "测试");
        assert_eq!(fm.get("description").unwrap(), "描述");
        assert_eq!(fm.get("trigger").unwrap(), "/x");
        assert_eq!(fm.get("enabled").unwrap(), "true");
    }

    #[test]
    fn frontmatter_parse_no_frontmatter() {
        let raw = "# 直接是 body";
        let fm = parse_frontmatter(raw);
        assert!(fm.is_empty());
    }

    #[test]
    fn frontmatter_strip_works() {
        let raw = "---\nname: X\n---\n\n# body";
        let body = strip_frontmatter(raw);
        assert_eq!(body.trim(), "# body");
    }

    #[test]
    fn frontmatter_update_existing_field() {
        let raw = "---\nname: X\nenabled: true\n---\nbody";
        let updated = update_frontmatter_field(raw, "enabled", "false");
        assert!(updated.contains("enabled: false"));
        assert!(!updated.contains("enabled: true"));
    }

    #[test]
    fn frontmatter_update_appends_new_field() {
        let raw = "---\nname: X\n---\nbody";
        let updated = update_frontmatter_field(raw, "enabled", "true");
        assert!(updated.contains("enabled: true"));
    }

    #[test]
    fn validate_id_rejects_path_traversal() {
        assert!(validate_id("../etc/passwd").is_err());
        assert!(validate_id("a/b").is_err());
        assert!(validate_id("a\\b").is_err());
        assert!(validate_id("ok-name").is_ok());
        assert!(validate_id("周报").is_ok());
    }
}
