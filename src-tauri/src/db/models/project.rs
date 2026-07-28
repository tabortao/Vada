use serde::{Deserialize, Serialize};

/// 项目类型（M1 预留字段）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ProjectType {
    Green,
    Sponge,
    Energy,
    Other,
}

#[allow(dead_code)]
impl ProjectType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ProjectType::Green => "green",
            ProjectType::Sponge => "sponge",
            ProjectType::Energy => "energy",
            ProjectType::Other => "other",
        }
    }
    pub fn label(&self) -> &'static str {
        match self {
            ProjectType::Green => "绿建评价",
            ProjectType::Sponge => "海绵城市",
            ProjectType::Energy => "节能咨询",
            ProjectType::Other => "其他",
        }
    }
}

/// 项目阶段（M1 预留字段）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ProjectPhase {
    PreConsult,
    Scheme,
    Construction,
    ConstructionSupport,
    Closing,
}

#[allow(dead_code)]
impl ProjectPhase {
    pub fn as_str(&self) -> &'static str {
        match self {
            ProjectPhase::PreConsult => "pre_consult",
            ProjectPhase::Scheme => "scheme",
            ProjectPhase::Construction => "construction",
            ProjectPhase::ConstructionSupport => "construction_support",
            ProjectPhase::Closing => "closing",
        }
    }
    pub fn label(&self) -> &'static str {
        match self {
            ProjectPhase::PreConsult => "前期咨询",
            ProjectPhase::Scheme => "方案设计",
            ProjectPhase::Construction => "施工图设计",
            ProjectPhase::ConstructionSupport => "施工配合",
            ProjectPhase::Closing => "收尾交付",
        }
    }
}

/// 项目状态（M1 预留字段）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ProjectStatus {
    Active,
    Archived,
}

#[allow(dead_code)]
impl ProjectStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            ProjectStatus::Active => "active",
            ProjectStatus::Archived => "archived",
        }
    }
}

/// 项目 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub code: Option<String>,
    #[serde(rename = "type")]
    pub project_type: String,
    pub phase: String,
    pub client: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub status: String,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub notes: Option<String>,
    pub folder_path: String,
    pub color: Option<String>,
    /// 项目缩略图绝对路径（v2.2.8，可选）
    #[serde(default)]
    pub thumbnail_path: Option<String>,
    /// v2.15.0 T-3063：项目下任务数（**未完成数** = active 类任务数）
    /// - 仅在 list 时计算，单个 get 不附带
    /// - 设计上仅显示"未完成"数，避免列表被大量已完成任务淹没
    #[serde(default)]
    pub task_count: Option<i64>,
    /// v2.25.0：手动排序值（同状态组内按升序排列）
    ///
    /// 拖拽后由前端 `computeProjectReorderItems` 整体重排为 0,1,2,...
    /// 默认 list 排序：`status ASC, sort_order ASC, updated_at DESC`
    #[serde(default)]
    pub sort_order: i32,
}

/// 创建/更新项目输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectInput {
    pub name: String,
    #[serde(default)]
    pub code: Option<String>,
    #[serde(rename = "type")]
    pub project_type: String,
    pub phase: String,
    #[serde(default)]
    pub client: Option<String>,
    #[serde(default)]
    pub start_date: Option<String>,
    #[serde(default)]
    pub end_date: Option<String>,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    /// 项目缩略图绝对路径（v2.2.8，可选）
    #[serde(default)]
    pub thumbnail_path: Option<String>,
}

/// 阶段进度（项目内任务完成率）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectProgress {
    pub project_id: String,
    pub total: i64,
    pub completed: i64,
    pub overdue: i64,
    pub in_progress: i64,
    pub completion_rate: f64,
}

/// v2.25.0：项目批量重排入参
///
/// - 前端拖拽后用 `computeProjectReorderItems` 计算整体重排序列
/// - IPC `project_reorder` / RESTful `POST /api/v1/projects/reorder` 接收
/// - service 在事务内逐条 UPDATE sort_order
/// - 仅对 active 项目重排（已归档项目由 status 字段隔离，不在本次重排范围）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectReorderItem {
    pub id: String,
    pub sort_order: i32,
}
