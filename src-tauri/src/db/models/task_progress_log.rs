//! 任务进展记录 DTO（v2.30.7，与前端 `src/types/taskProgressLog.ts` 对齐）

use serde::{Deserialize, Serialize};

/// 一条任务进展（「活动时间线」条目）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskProgressLog {
    pub id: String,
    pub task_id: String,
    pub content: String,
    /// 记录这条进展时的任务进度（0-100）
    pub progress: i32,
    pub created_at: String,
    pub updated_at: String,
}

/// 新建进展输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskProgressLogInput {
    pub task_id: String,
    pub content: String,
    /// 记录时的任务进度（0-100；service 侧 clamp 越界值）
    #[serde(default)]
    pub progress: i32,
}

/// 编辑进展输入（仅内容可改；时间不改写）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskProgressLogUpdate {
    pub content: String,
}
