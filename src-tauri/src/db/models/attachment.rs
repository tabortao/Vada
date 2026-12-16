//! `attachments` 表 DTO
//!
//! 与 `entities/attachment.rs` 字段保持一致；用于 IPC 边界。

use serde::{Deserialize, Serialize};

/// 附件分类
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AttachmentCategory {
    /// 资料（项目资料）
    Reference,
    /// 任务附件
    Task,
    /// 周报
    Weekly,
    /// 月报
    Monthly,
    /// 项目备注图片（v1.9.0，v2.2.8 起归类到 Memo，保留以兼容旧数据）
    Note,
    /// 项目备忘录附件（v2.2.8：项目级文字备忘录 + 任意文件）
    Memo,
    /// 项目合同附件（v2.2.8：合同 PDF / 扫描件 / 补充协议等）
    Contract,
    /// 项目复盘图片（v1.9.0）
    Review,
    /// 项目文档内嵌图片（v2.29.0）
    Doc,
    /// 其他
    Other,
}

impl AttachmentCategory {
    pub fn as_str(&self) -> &'static str {
        match self {
            AttachmentCategory::Reference => "reference",
            AttachmentCategory::Task => "task",
            AttachmentCategory::Weekly => "weekly",
            AttachmentCategory::Monthly => "monthly",
            AttachmentCategory::Note => "note",
            AttachmentCategory::Memo => "memo",
            AttachmentCategory::Contract => "contract",
            AttachmentCategory::Review => "review",
            AttachmentCategory::Doc => "doc",
            AttachmentCategory::Other => "other",
        }
    }

    /// 分类 → 项目子目录名（中文）
    pub fn subdir(&self) -> &'static str {
        match self {
            AttachmentCategory::Reference => "资料",
            AttachmentCategory::Task => "任务附件",
            AttachmentCategory::Weekly => "周报",
            AttachmentCategory::Monthly => "月报",
            AttachmentCategory::Note => "备注",
            AttachmentCategory::Memo => "备忘录",
            AttachmentCategory::Contract => "合同附件",
            AttachmentCategory::Review => "复盘",
            AttachmentCategory::Doc => "项目文档",
            AttachmentCategory::Other => "其他",
        }
    }
}

/// 附件 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: String,
    pub task_id: Option<String>,
    pub project_id: String,
    pub file_name: String,
    pub relative_path: String,
    pub absolute_path: String,
    pub file_size: i64,
    pub mime_type: Option<String>,
    pub category: Option<String>,
    pub added_at: String,
    pub added_by: Option<String>,
}

/// 附件上传输入（前端用）
///
/// `source_path` 是用户选择的源文件绝对路径，服务端会读取并复制到
/// 项目子目录（按 category 分类）。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttachmentUploadInput {
    pub project_id: String,
    pub task_id: Option<String>,
    pub source_path: String,
    /// 分类（reference / task / weekly / monthly / other）
    #[serde(default)]
    pub category: Option<String>,
}

/// 二进制附件上传输入（v2.36.0：剪贴板粘贴图片）
///
/// 前端把剪贴板图片读成字节数组后直接传给后端，后端按
/// `image_<YYYYMMDD_HH_MM_NNN>.<ext>` 命名落盘，避免同名覆盖。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttachmentBytesInput {
    pub project_id: String,
    pub task_id: Option<String>,
    /// 分类（reference / task / weekly / monthly / other）
    #[serde(default)]
    pub category: Option<String>,
    /// 建议文件名（仅用于推断扩展名，实际存储名由后端加时间戳生成）
    pub file_name: String,
    /// 文件二进制内容
    pub data: Vec<u8>,
}

/// 附件过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AttachmentFilter {
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub task_id: Option<String>,
    #[serde(default)]
    pub category: Option<String>,
}
