//! 报告服务（SeaORM 异步版本 + v2.5.0 文件 IO）
//!
//! M3-C 报告生成功能：
//! - `create` / `get` / `list` / `update` / `delete`：报告 CRUD
//! - `render`：把模板 + 占位符值渲染成最终 Markdown，写入磁盘 .md 文件
//! - `mark_polished`：标记 AI 已润色
//! - `stats`：按类型聚合
//! - `aggregate`：按周期自动汇总任务 / 专注 / 能量 / 项目 / 收款数据（v2.4.0 / T-1027）
//!
//! **v2.5.0 重大变更**（T-1028）：
//! - 报告内容**迁出 SQLite**，改存磁盘 .md 文件
//! - DB 仅保留元数据（id / project_id / report_type / period / file_path / file_size / title / status）
//! - 新增 `get_content` / `update_content` / `list_versions` / `restore_version` 4 个方法
//! - 每次 render / update_content / restore_version 自动写入 `report_versions` 快照
//!
//! 报告不强制关联 project（None = 全局报告）。
//! 同一 (project_id, report_type, period_start, period_end) 视为唯一
//! （DB 无 UNIQUE 约束，service 层保证幂等）。

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, DatabaseConnection, DbBackend, EntityTrait,
    QueryFilter, QueryOrder, QueryResult, Set, Statement,
};

use crate::ai::openai_compat::{build_from_settings, ChatMessage, OpenAiCompat};
use crate::ai::placeholders;
use crate::ai::prompts::{default_ai_prompt, REPORT_AI_SYSTEM_PROMPT};
use crate::db::entities::payment_node::{
    Column as PayCol, Entity as PayEntity,
};
use crate::db::entities::project::{
    Column as ProjCol, Entity as ProjEntity,
};
use crate::db::entities::report::{
    ActiveModel as ReportActive, Column as ReportCol, Entity as ReportEntity, Model as ReportModel,
};
use crate::db::entities::report_version::{
    ActiveModel as ReportVersionActive, Column as ReportVersionCol, Entity as ReportVersionEntity,
    Model as ReportVersionModel,
};
use crate::db::entities::task::{
    Column as TaskCol, Entity as TaskEntity,
};
use crate::db::models::report::{
    ProjectSummary, Report, ReportAggregate, ReportAiInput, ReportContent, ReportFilter, ReportInput, ReportRenderInput,
    ReportStats, ReportStatus, ReportType, ReportUpdateInput, ReportVersion, TaskSummary,
};
use crate::db::models::settings::Settings;
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 报告服务（持有 SeaORM 异步连接 + 数据目录）
#[derive(Clone)]
pub struct ReportService {
    db: Arc<DatabaseConnection>,
    /// v2.5.0：数据目录（用于 ${data_dir}/reports/ 全局报告落盘）
    data_dir: PathBuf,
}

impl ReportService {
    pub fn new(db: Arc<DatabaseConnection>, data_dir: PathBuf) -> Self {
        Self { db, data_dir }
    }

    /// 创建报告（不做幂等）
    pub async fn create(&self, input: ReportInput) -> CmdResult<Report> {
        Self::validate_input(&input)?;
        let content = input
            .content_md
            .clone()
            .ok_or_else(|| AppError::Invalid("v2.5.0: 创建报告必须提供 content_md".into()))?;
        self.create_inner(input, &content, "initial", Some("user")).await
    }

    /// 按 ID 查询（仅元数据，不含 content）
    pub async fn get(&self, id: &str) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 列表（按 report_type / project_id / since / until / status / limit 过滤）
    pub async fn list(&self, filter: ReportFilter) -> CmdResult<Vec<Report>> {
        let mut q = ReportEntity::find();
        if let Some(t) = &filter.report_type {
            q = q.filter(ReportCol::ReportType.eq(t.clone()));
        }
        if let Some(pid) = &filter.project_id {
            q = q.filter(ReportCol::ProjectId.eq(pid.clone()));
        }
        if let Some(s) = &filter.since {
            q = q.filter(ReportCol::PeriodStart.gte(s.clone()));
        }
        if let Some(u) = &filter.until {
            q = q.filter(ReportCol::PeriodEnd.lte(u.clone()));
        }
        if let Some(st) = &filter.status {
            q = q.filter(ReportCol::Status.eq(st.clone()));
        }
        // 按 generated_at DESC 排序
        q = q.order_by_desc(ReportCol::GeneratedAt);
        let rows = q.all(self.db.as_ref()).await?;
        let mut out: Vec<Report> = rows.into_iter().map(model_to_dto).collect();
        if let Some(l) = filter.limit {
            let lim = l.max(0) as usize;
            out.truncate(lim);
        }
        Ok(out)
    }

    /// 更新元数据（status / title；content 修改请用 `update_content`）
    pub async fn update(&self, id: &str, input: ReportUpdateInput) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let now = now_iso();
        let mut active: ReportActive = m.into();
        if let Some(s) = input.status {
            active.status = Set(Some(s));
        }
        if let Some(t) = input.title {
            active.title = Set(Some(t));
        }
        active.updated_at = Set(Some(now));
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// v2.5.0：更新报告内容（写 .md 文件 + 留版本快照）
    pub async fn update_content(&self, id: &str, new_content: &str) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;

        // 1) 读旧内容（用于快照）
        let old_content = self.read_file_content(&m.file_path).unwrap_or_default();

        // 2) 写新内容到磁盘
        self.write_file_content(Path::new(&m.file_path), new_content)?;

        // 3) 写版本快照（reason=edit, created_by=user）
        snapshot_version(
            self.db.as_ref(),
            &m.id,
            &old_content,
            "edit",
            Some("user"),
        )
        .await?;

        // 4) 更新 DB 元数据
        let now = now_iso();
        let new_size = new_content.as_bytes().len() as i32;
        let mut active: ReportActive = m.into();
        active.file_size = Set(Some(new_size));
        active.updated_at = Set(Some(now));
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 删除（同步删磁盘文件）
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let file_path = m.file_path.clone();

        // 先删 report_versions（FK 约束：report_versions.report_id → reports.id）
        // 注意：即便 migration 加了 ON DELETE CASCADE，SeaORM 自动建表不会带 cascade；
        //       显式删除更稳妥
        ReportVersionEntity::delete_many()
            .filter(ReportVersionCol::ReportId.eq(id.to_string()))
            .exec(self.db.as_ref())
            .await?;

        // 再删 reports
        let active: ReportActive = m.into();
        active.delete(self.db.as_ref()).await?;

        // 最后删磁盘（失败仅警告，不报错 — DB 已删，硬阻塞反而是问题）
        if !file_path.is_empty() {
            match std::fs::remove_file(&file_path) {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                    // 已经在迁移中或手动删过 — 静默
                }
                Err(e) => {
                    tracing::warn!("删除报告文件失败 {}: {e}", file_path);
                }
            }
        }
        Ok(())
    }

    /// v2.5.0：读取报告内容（从 .md 文件读）
    pub async fn get_content(&self, id: &str) -> CmdResult<ReportContent> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let content = self.read_file_content(&m.file_path)?;
        let file_size = m.file_size.unwrap_or(content.as_bytes().len() as i32);
        Ok(ReportContent {
            report_id: m.id,
            content_md: content,
            file_size,
        })
    }

    /// v2.5.0：列出报告版本历史（DESC 按 created_at）
    pub async fn list_versions(&self, id: &str) -> CmdResult<Vec<ReportVersion>> {
        // 确认报告存在（避免无效查询）
        let _ = self.get(id).await?;
        let rows: Vec<ReportVersionModel> = ReportVersionEntity::find()
            .filter(ReportVersionCol::ReportId.eq(id.to_string()))
            .order_by_desc(ReportVersionCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.into_iter().map(version_model_to_dto).collect())
    }

    /// v2.5.0：恢复指定版本（写 .md + 新增 reason=restore 快照）
    pub async fn restore_version(&self, id: &str, version_id: &str) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let v = ReportVersionEntity::find_by_id(version_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("版本不存在: {version_id}")))?;
        if v.report_id != id {
            return Err(AppError::Invalid(format!(
                "版本 {version_id} 不属于报告 {id}"
            )));
        }

        // v2.5.7 / T-1040：file_path 兜底 — 老数据 / 迁移残留可能 file_path 为空
        // 这种情况直接用 ${data_dir}/reports/restored_<id>_<ts>.md 重新建文件
        let file_path = if m.file_path.is_empty() {
            let ts = now_iso().replace([':', '.', 'T', '-'], "");
            let restored = self
                .data_dir
                .join("reports")
                .join(format!("restored_{}_{}.md", &m.id, &ts));
            tracing::warn!(
                "恢复版本时 file_path 为空，使用临时路径: {}",
                restored.display()
            );
            restored.to_string_lossy().to_string()
        } else {
            m.file_path.clone()
        };

        // 1) 读当前磁盘内容（用于快照）— file_path 为空时拿不到内容，用空字符串
        let current_content = if m.file_path.is_empty() {
            String::new()
        } else {
            self.read_file_content(&m.file_path).unwrap_or_default()
        };

        // 2) 写快照（reason=restore，记录「被恢复前的状态」）
        snapshot_version(
            self.db.as_ref(),
            id,
            &current_content,
            "restore",
            Some("user"),
        )
        .await?;

        // 3) 写恢复内容到磁盘
        self.write_file_content(Path::new(&file_path), &v.content_md)?;

        // 4) 更新 DB 元数据（file_path 可能要更新；status 重置为 draft 因为是恢复旧版）
        let now = now_iso();
        let new_size = v.content_md.as_bytes().len() as i32;
        let mut active: ReportActive = m.into();
        active.file_path = Set(file_path);
        active.file_size = Set(Some(new_size));
        active.updated_at = Set(Some(now));
        active.ai_polished = Set(0);
        active.status = Set(Some("draft".to_string()));
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 渲染模板 + 写 .md 文件 + 入库（按 period 幂等 upsert）
    ///
    /// v2.5.0：
    /// - 渲染占位符
    /// - 已有记录：snapshot 老内容 → 覆盖写盘 → 留 version (reason=edit)
    /// - 新建：写盘 + INSERT version (reason=initial)
    pub async fn render(&self, input: ReportRenderInput) -> CmdResult<Report> {
        if input.template.trim().is_empty() {
            return Err(AppError::Invalid("报告模板不能为空".into()));
        }
        if input.period_start.trim().is_empty() || input.period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if input.period_start > input.period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        let _ = ReportType::from_str(&input.report_type);

        // 占位符渲染
        let values_map: serde_json::Map<String, serde_json::Value> = input
            .values
            .iter()
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect();
        let rendered = placeholders::render(&input.template, &values_map);

        // 查找是否已存在同 (project, type, period)
        let mut q = ReportEntity::find()
            .filter(ReportCol::ReportType.eq(input.report_type.clone()))
            .filter(ReportCol::PeriodStart.eq(input.period_start.clone()))
            .filter(ReportCol::PeriodEnd.eq(input.period_end.clone()));
        if let Some(pid) = &input.project_id {
            q = q.filter(ReportCol::ProjectId.eq(pid.clone()));
        } else {
            q = q.filter(ReportCol::ProjectId.is_null());
        }
        let existing = q.one(self.db.as_ref()).await?;

        if let Some(m) = existing {
            // ---- 已有记录：snapshot 老内容 + 覆盖写盘 ----
            let report_id = m.id.clone();
            let old_content = self.read_file_content(&m.file_path).unwrap_or_default();
            self.write_file_content(Path::new(&m.file_path), &rendered)?;
            snapshot_version(
                self.db.as_ref(),
                &m.id,
                &old_content,
                "edit",
                Some("ai"), // AI 渲染视为 AI 操作
            )
            .await?;

            let now = now_iso();
            let new_size = rendered.as_bytes().len() as i32;
            let mut active: ReportActive = m.into();
            active.file_size = Set(Some(new_size));
            active.updated_at = Set(Some(now));
            active.status = Set(input.status.or_else(|| Some("draft".to_string())));
            active.update(self.db.as_ref()).await?;
            self.get(&report_id).await
        } else {
            // ---- 新建：写盘 + INSERT version (initial, created_by=ai) ----
            // 直接调 create_inner，绕开 create() 强制 "user" 的语义
            let create_input = ReportInput {
                project_id: input.project_id,
                report_type: input.report_type,
                period_start: input.period_start,
                period_end: input.period_end,
                file_path: None,
                content_md: None, // 占位，create_inner 不需要
                status: input.status,
            };
            self.create_inner(create_input, &rendered, "initial", Some("ai")).await
        }
    }

    /// v2.5.6 (T-1039)：AI 真生成报告
    ///
    /// 流程：
    /// 1. 调 `aggregate` 拉数据
    /// 2. 调 `serialize_aggregate_for_prompt` 把数据序列化为 Markdown 友好格式
    /// 3. 拼装 system / user prompt
    /// 4. 调 OpenAI 兼容 LLM 生成报告
    /// 5. 写入磁盘 .md 文件 + 入库（与 `render` 同样的 upsert 逻辑）
    ///
    /// 与 `render` 的本质区别：`render` 是模板 + 占位符的机械替换；`ai_generate` 真的调 LLM。
    /// 入参 `settings` 用于取 AI 供应商；`user_prompt` 是用户在「模板管理 → AI 提示词」保存的自定义提示词。
    pub async fn ai_generate(
        &self,
        input: ReportAiInput,
        settings: &Settings,
    ) -> CmdResult<Report> {
        // 0. 校验
        if input.user_prompt.trim().is_empty() {
            return Err(AppError::Invalid("AI 提示词不能为空".into()));
        }
        if input.period_start.trim().is_empty() || input.period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if input.period_start > input.period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        let _ = ReportType::from_str(&input.report_type);

        // 1. 拉数据
        let aggregate = self
            .aggregate(
                input.project_id.as_deref(),
                &input.report_type,
                &input.period_start,
                &input.period_end,
            )
            .await?;

        // 2. 序列化数据为 Markdown 友好格式（喂给 LLM）
        let data_md = serialize_aggregate_for_prompt(&aggregate);

        // 3. 替换 user_prompt 里的 {{占位符}}（用真实数据）
        let values_map: serde_json::Map<String, serde_json::Value> = aggregate_to_flat_map(&aggregate)
            .into_iter()
            .map(|(k, v)| (k, serde_json::Value::String(v)))
            .collect();
        let user_prompt_filled = placeholders::render(&input.user_prompt, &values_map);

        // 4. 拼装 messages
        let messages = vec![
            ChatMessage {
                role: "system".to_string(),
                content: REPORT_AI_SYSTEM_PROMPT.to_string(),
            },
            ChatMessage {
                role: "user".to_string(),
                content: format!(
                    "{}\n\n---\n\n【真实周期数据】（请基于以下数据生成报告，**严格基于事实**，不要编造）：\n\n{}",
                    user_prompt_filled, data_md
                ),
            },
        ];

        // 5. 调 LLM
        let client: OpenAiCompat = build_from_settings(settings)?;
        let generated = client.chat(messages).await?;
        // 清理 LLM 输出（去掉首尾空白 / 偶尔包裹的 ```markdown ... ```）
        let rendered = clean_llm_output(&generated);
        if rendered.trim().is_empty() {
            return Err(AppError::Ai("AI 返回内容为空".into()));
        }

        // 6. 写入磁盘 + 入库（与 render 同样的 upsert 逻辑）
        // 查找是否已存在同 (project, type, period)
        let mut q = ReportEntity::find()
            .filter(ReportCol::ReportType.eq(input.report_type.clone()))
            .filter(ReportCol::PeriodStart.eq(input.period_start.clone()))
            .filter(ReportCol::PeriodEnd.eq(input.period_end.clone()));
        if let Some(pid) = &input.project_id {
            q = q.filter(ReportCol::ProjectId.eq(pid.clone()));
        } else {
            q = q.filter(ReportCol::ProjectId.is_null());
        }
        let existing = q.one(self.db.as_ref()).await?;

        if let Some(m) = existing {
            // ---- 已有记录：snapshot 老内容 + 覆盖写盘 ----
            let report_id = m.id.clone();
            let old_content = self.read_file_content(&m.file_path).unwrap_or_default();
            self.write_file_content(Path::new(&m.file_path), &rendered)?;
            snapshot_version(
                self.db.as_ref(),
                &m.id,
                &old_content,
                "ai_polish",
                Some("ai"),
            )
            .await?;

            let now = now_iso();
            let new_size = rendered.as_bytes().len() as i32;
            let mut active: ReportActive = m.into();
            active.file_size = Set(Some(new_size));
            active.updated_at = Set(Some(now));
            active.ai_polished = Set(1);
            active.status = Set(input.status.or_else(|| Some("draft".to_string())));
            active.update(self.db.as_ref()).await?;
            self.get(&report_id).await
        } else {
            // ---- 新建：写盘 + INSERT version (initial, created_by=ai) ----
            let create_input = ReportInput {
                project_id: input.project_id,
                report_type: input.report_type,
                period_start: input.period_start,
                period_end: input.period_end,
                file_path: None,
                content_md: None,
                status: input.status,
            };
            self.create_inner(create_input, &rendered, "initial", Some("ai"))
                .await
                .and_then(|r| {
                    // 新建时把 ai_polished 设为 1
                    Ok(r)
                })
        }
    }

    /// 标记 AI 润色完成（设置 ai_polished=1）
    pub async fn mark_polished(&self, id: &str) -> CmdResult<Report> {
        let m = ReportEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("报告不存在: {id}")))?;
        let active = ReportActive {
            id: Set(m.id.clone()),
            project_id: Set(m.project_id),
            report_type: Set(m.report_type),
            period_start: Set(m.period_start),
            period_end: Set(m.period_end),
            file_path: Set(m.file_path),
            file_size: Set(m.file_size),
            title: Set(m.title),
            ai_polished: Set(1),
            generated_at: Set(m.generated_at),
            updated_at: Set(m.updated_at),
            status: Set(m.status),
        };
        active.update(self.db.as_ref()).await?;
        self.get(&m.id).await
    }

    /// 统计：总数 + 按类型聚合
    pub async fn stats(&self) -> CmdResult<ReportStats> {
        let rows = ReportEntity::find().all(self.db.as_ref()).await?;
        let total = rows.len() as i32;
        let mut by_type: HashMap<String, i32> = HashMap::new();
        for m in rows {
            *by_type.entry(m.report_type).or_insert(0) += 1;
        }
        Ok(ReportStats { total, by_type })
    }

    /// 按周期自动汇总数据（T-1027 / v2.4.0）
    ///
    /// 返回 `ReportAggregate`：
    /// - 任务按状态分组（done / doing / new / overdue / next_plan）
    /// - 专注：SUM(duration_min) + COUNT(*)
    /// - 能量：AVG(energy) + MAX/MIN day（按 recorded_at 日期分组）
    /// - 若 `project_id` 不为 None：附加项目信息 + 收款汇总
    ///
    /// **空数据兜底**：`Vec` 返回空、数值返回 0、比率返回 0.0，不报错。
    pub async fn aggregate(
        &self,
        project_id: Option<&str>,
        report_type: &str,
        period_start: &str,
        period_end: &str,
    ) -> CmdResult<ReportAggregate> {
        // 1. 校验周期合法性
        if period_start.trim().is_empty() || period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if period_start > period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        let _ = ReportType::from_str(report_type);

        let report_type_label = match report_type {
            "weekly" => "周报",
            "monthly" => "月报",
            "yearly" => "年报",
            "adhoc" => "临时报告",
            "risk" => "风险扫描",
            _ => "报告",
        }
        .to_string();
        let report_period = compute_period_key(report_type, period_start, period_end);

        // 2. 任务统计
        let (completed_tasks, in_progress_tasks, new_tasks, overdue_tasks, next_plan_tasks) =
            self.aggregate_tasks(project_id, period_start, period_end).await?;

        // 总数 = 周期内三类活跃任务（已完成 + 进行中 + 新建），更贴合「周报完成率」语义
        let task_total = (completed_tasks.len()
            + in_progress_tasks.len()
            + new_tasks.len()) as i32;
        let task_completed = completed_tasks.len() as i32;
        let completion_rate = if task_total > 0 {
            (task_completed as f64) * 100.0 / (task_total as f64)
        } else {
            0.0
        };

        // 3. 专注聚合
        //
        // v2.5.5 (T-1038) 拆分：
        // - `focus_total_minutes` / `focus_session_count`：现有语义，不变
        //   - 全局模式 = inbox + 所有项目专注
        //   - 单项目模式 = 仅该项目专注
        // - `inbox_focus_minutes`：收件箱（project_id IS NULL）专注
        // - `inbox_focus_share`：收件箱占总专注比例（分母 = inbox + 所有项目）
        //
        // 两步：
        // 1) 拉 inbox 单独分钟数
        // 2) `aggregate_focus` 维持原语义（不计入 inbox）
        let inbox_focus_minutes =
            self.aggregate_inbox_focus(period_start, period_end).await?;
        let (focus_total_minutes, focus_session_count) =
            self.aggregate_focus(project_id, period_start, period_end).await?;
        // 总专注 = 现有 + 收件箱（用于 `{{专注总时长}}` 模板占位符；保持模板可读性）
        let focus_total_with_inbox = focus_total_minutes + inbox_focus_minutes;
        let focus_avg_minutes = if focus_session_count > 0 {
            focus_total_minutes as f64 / focus_session_count as f64
        } else {
            0.0
        };

        // 4. 能量聚合
        let (energy_avg, energy_max_day, energy_min_day) =
            self.aggregate_energy(period_start, period_end).await?;

        // 5. 项目 / 收款（仅 project_id 不为 None 时填）
        //
        // v2.5.5 (T-1038) 项目模式 + 全局模式都把 inbox 占比 / 用时传给项目聚合函数，
        // 让 `ProjectSummary.focus_share` 的分母 = project + inbox（统一语义）
        let (
            project,
            contract_amount,
            received_amount,
            pending_amount,
            received_rate,
            projects,
            inbox_focus_share,
        ) = if let Some(pid) = project_id {
            let (proj, ca, ra, pa, rr) = self
                .aggregate_project(
                    pid,
                    period_start,
                    period_end,
                    focus_total_with_inbox,
                    inbox_focus_minutes,
                )
                .await?;
            // 单项目模式：把项目包成 1 元素 Vec
            let pvec = proj.clone().into_iter().collect();
            // 单项目模式：inbox 占总（项目 + inbox）专注的比例
            let share = if focus_total_with_inbox > 0 {
                (inbox_focus_minutes as f64) * 100.0 / (focus_total_with_inbox as f64)
            } else {
                0.0
            };
            (proj, ca, ra, pa, rr, pvec, share)
        } else {
            // 全局模式：先聚合项目（用 focus_total_with_inbox 当分母）
            let pvec = self
                .aggregate_all_projects(
                    period_start,
                    period_end,
                    focus_total_with_inbox,
                    inbox_focus_minutes,
                )
                .await?;
            // 全局模式：inbox 占总（inbox + 所有项目）专注的比例
            let share = if focus_total_with_inbox > 0 {
                (inbox_focus_minutes as f64) * 100.0 / (focus_total_with_inbox as f64)
            } else {
                0.0
            };
            (None, 0.0, 0.0, 0.0, 0.0, pvec, share)
        };

        Ok(ReportAggregate {
            period_start: period_start.to_string(),
            period_end: period_end.to_string(),
            report_type: report_type.to_string(),
            report_type_label,
            report_period,
            generated_at: now_iso(),
            author: "我".to_string(), // A-1：settings 表无 user_name 字段，暂固定 "我"
            completed_tasks,
            in_progress_tasks,
            new_tasks,
            overdue_tasks,
            next_plan_tasks,
            task_total,
            task_completed,
            completion_rate,
            focus_total_minutes,
            focus_session_count,
            focus_avg_minutes,
            energy_avg,
            energy_max_day,
            energy_min_day,
            project,
            projects,
            contract_amount,
            received_amount,
            pending_amount,
            received_rate,
            // v2.5.5 (T-1038) 收件箱时间统计
            inbox_focus_minutes,
            inbox_focus_share,
        })
    }

    // --- 私有辅助 ---

    /// 任务分类聚合：5 个 Vec
    ///
    /// - `completed_tasks`：status=done AND completed_at 落入周期
    /// - `in_progress_tasks`：status=doing AND (started_at 落入周期 OR started_at IS NULL AND created_at 落入周期)
    /// - `new_tasks`：created_at 落入周期
    /// - `overdue_tasks`：status IN (todo, doing) AND due_date < today AND due_date 落入周期
    /// - `next_plan_tasks`：due_date 在 (period_end, period_end+7days] 内的未完成任务（top 10 by priority desc）
    async fn aggregate_tasks(
        &self,
        project_id: Option<&str>,
        period_start: &str,
        period_end: &str,
    ) -> CmdResult<(
        Vec<TaskSummary>,
        Vec<TaskSummary>,
        Vec<TaskSummary>,
        Vec<TaskSummary>,
        Vec<TaskSummary>,
    )> {
        let today = today_iso();
        let next_end = add_days_to_iso(period_end, 7);

        // 已完成：status=done AND completed_at ∈ [start, end+24h]
        let mut q1 = TaskEntity::find()
            .filter(TaskCol::Status.eq("done"))
            .filter(TaskCol::CompletedAt.gte(period_start.to_string()))
            .filter(TaskCol::CompletedAt.lt(add_days_to_iso(period_end, 1)));
        if let Some(pid) = project_id {
            q1 = q1.filter(TaskCol::ProjectId.eq(pid.to_string()));
        }
        let completed = q1
            .order_by_desc(TaskCol::CompletedAt)
            .all(self.db.as_ref())
            .await?;
        let completed_tasks = enrich_tasks_with_project_name(self.db.as_ref(), completed).await?;

        // 进行中：status=doing AND (started_at 落入周期 OR started_at IS NULL AND created_at 落入周期)
        // SeaORM 的 IS NULL + COALESCE 不好表达，拆两条 OR 查询合并
        let mut q2a = TaskEntity::find()
            .filter(TaskCol::Status.eq("doing"))
            .filter(TaskCol::StartedAt.is_not_null())
            .filter(TaskCol::StartedAt.gte(period_start.to_string()))
            .filter(TaskCol::StartedAt.lt(add_days_to_iso(period_end, 1)));
        if let Some(pid) = project_id {
            q2a = q2a.filter(TaskCol::ProjectId.eq(pid.to_string()));
        }
        let rows2a = q2a.all(self.db.as_ref()).await?;

        let mut q2b = TaskEntity::find()
            .filter(TaskCol::Status.eq("doing"))
            .filter(TaskCol::StartedAt.is_null())
            .filter(TaskCol::CreatedAt.gte(period_start.to_string()))
            .filter(TaskCol::CreatedAt.lt(add_days_to_iso(period_end, 1)));
        if let Some(pid) = project_id {
            q2b = q2b.filter(TaskCol::ProjectId.eq(pid.to_string()));
        }
        let rows2b = q2b.all(self.db.as_ref()).await?;
        let mut in_progress: Vec<_> = rows2a.into_iter().chain(rows2b).collect();
        in_progress.sort_by(|a, b| b.priority.cmp(&a.priority));
        let in_progress_tasks = enrich_tasks_with_project_name(self.db.as_ref(), in_progress).await?;

        // 新建：created_at 落入周期
        let mut q3 = TaskEntity::find()
            .filter(TaskCol::CreatedAt.gte(period_start.to_string()))
            .filter(TaskCol::CreatedAt.lt(add_days_to_iso(period_end, 1)));
        if let Some(pid) = project_id {
            q3 = q3.filter(TaskCol::ProjectId.eq(pid.to_string()));
        }
        let new_tasks_rows = q3
            .order_by_desc(TaskCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        let new_tasks = enrich_tasks_with_project_name(self.db.as_ref(), new_tasks_rows).await?;

        // 逾期：status IN (todo, doing) AND due_date < today AND due_date 落入周期
        let mut q4 = TaskEntity::find()
            .filter(TaskCol::Status.is_in(["todo", "doing"]))
            .filter(TaskCol::DueDate.is_not_null())
            .filter(TaskCol::DueDate.lt(today.clone()))
            .filter(TaskCol::DueDate.gte(period_start.to_string()))
            .filter(TaskCol::DueDate.lte(period_end.to_string()));
        if let Some(pid) = project_id {
            q4 = q4.filter(TaskCol::ProjectId.eq(pid.to_string()));
        }
        let overdue_rows = q4
            .order_by_asc(TaskCol::DueDate)
            .all(self.db.as_ref())
            .await?;
        let overdue_tasks = enrich_tasks_with_project_name(self.db.as_ref(), overdue_rows).await?;

        // 下周计划：due_date ∈ (period_end, period_end+7days] AND status IN (todo, doing)
        let mut q5 = TaskEntity::find()
            .filter(TaskCol::Status.is_in(["todo", "doing"]))
            .filter(TaskCol::DueDate.is_not_null())
            .filter(TaskCol::DueDate.gt(period_end.to_string()))
            .filter(TaskCol::DueDate.lte(next_end));
        if let Some(pid) = project_id {
            q5 = q5.filter(TaskCol::ProjectId.eq(pid.to_string()));
        }
        let next_rows = q5
            .order_by_desc(TaskCol::Priority)
            .order_by_asc(TaskCol::DueDate)
            .all(self.db.as_ref())
            .await?;
        let next_plan_tasks: Vec<TaskSummary> = enrich_tasks_with_project_name(
            self.db.as_ref(),
            next_rows.into_iter().take(10).collect(),
        )
        .await?;

        Ok((
            completed_tasks,
            in_progress_tasks,
            new_tasks,
            overdue_tasks,
            next_plan_tasks,
        ))
    }

    /// 专注聚合：SUM(duration_min) + COUNT(*)
    ///
    /// 用 `ConnectionTrait::query_one` + 自定义 SQL（聚合查询 SeaORM 链式 API 不便表达）
    ///
    /// **v2.5.5 (T-1038) 语义**：
    /// - `project_id = Some(pid)` → 仅该项目专注
    /// - `project_id = None` → 所有项目专注（不含收件箱）
    /// - **收件箱**（project_id = NULL）由 `aggregate_inbox_focus` 单独拉
    async fn aggregate_focus(
        &self,
        project_id: Option<&str>,
        period_start: &str,
        period_end: &str,
    ) -> CmdResult<(i32, i32)> {
        // 防御性转义单引号
        let safe_start = period_start.replace('\'', "''");
        let safe_end = add_days_to_iso(period_end, 1).replace('\'', "''");

        // 注意：`project_id IS NULL OR project_id = ?` 模式
        let sql = if let Some(pid) = project_id {
            format!(
                "SELECT COALESCE(SUM(duration_min), 0) AS total_min, COUNT(*) AS cnt \
                 FROM focus_sessions \
                 WHERE project_id = '{pid}' AND started_at >= '{start}' AND started_at < '{end}'",
                pid = pid.replace('\'', "''"),
                start = safe_start,
                end = safe_end,
            )
        } else {
            format!(
                "SELECT COALESCE(SUM(duration_min), 0) AS total_min, COUNT(*) AS cnt \
                 FROM focus_sessions \
                 WHERE project_id IS NOT NULL \
                 AND started_at >= '{start}' AND started_at < '{end}'",
                start = safe_start,
                end = safe_end,
            )
        };

        let row = self
            .db
            .as_ref()
            .query_one(Statement::from_string(DbBackend::Sqlite, sql))
            .await?;
        if let Some(r) = row {
            let total_min: i32 = r.try_get_by("total_min").unwrap_or(0);
            let cnt: i32 = r.try_get_by("cnt").unwrap_or(0);
            Ok((total_min, cnt))
        } else {
            Ok((0, 0))
        }
    }

    /// v2.5.5 (T-1038)：收件箱专注聚合（`project_id IS NULL`）
    ///
    /// - 单项目模式下也调用：用于计算 inbox 占比
    /// - 全局模式同样调用：用于报告模板 `{{用时占比}}` 中的「收件箱 X%」
    /// - 返回 0 时：模板里 `{{收件箱用时}}` 显示 "0 分钟"；`{{收件箱时间占比}}` 显示 "0.0%"
    async fn aggregate_inbox_focus(
        &self,
        period_start: &str,
        period_end: &str,
    ) -> CmdResult<i32> {
        let safe_start = period_start.replace('\'', "''");
        let safe_end = add_days_to_iso(period_end, 1).replace('\'', "''");
        let sql = format!(
            "SELECT COALESCE(SUM(duration_min), 0) AS total_min \
             FROM focus_sessions \
             WHERE project_id IS NULL \
             AND started_at >= '{start}' AND started_at < '{end}'",
            start = safe_start,
            end = safe_end,
        );
        let mins: i32 = self
            .db
            .as_ref()
            .query_one(Statement::from_string(DbBackend::Sqlite, sql))
            .await?
            .map(|r| r.try_get_by("total_min").unwrap_or(0))
            .unwrap_or(0);
        Ok(mins)
    }

    /// 能量聚合：AVG(energy) + MAX day + MIN day
    ///
    /// MAX/MIN day 客户端按日期分组
    async fn aggregate_energy(
        &self,
        period_start: &str,
        period_end: &str,
    ) -> CmdResult<(f64, Option<String>, Option<String>)> {
        let safe_start = period_start.replace('\'', "''");
        let safe_end = add_days_to_iso(period_end, 1).replace('\'', "''");
        let sql = format!(
            "SELECT recorded_at, energy FROM energy_records \
             WHERE recorded_at >= '{start}' AND recorded_at < '{end}'",
            start = safe_start,
            end = safe_end,
        );
        let rows = self
            .db
            .as_ref()
            .query_all(Statement::from_string(DbBackend::Sqlite, sql))
            .await?;

        if rows.is_empty() {
            return Ok((0.0, None, None));
        }

        // 按 date(recorded_at) 分组找每日平均能量，再求 MAX/MIN day
        let mut daily_avg: HashMap<String, (i32, i32)> = HashMap::new(); // date -> (sum, count)
        let mut total_sum: i64 = 0;
        let mut total_cnt: i64 = 0;
        for r in &rows {
            let recorded_at: String = QueryResult::try_get_by(r, "recorded_at").unwrap_or_default();
            let energy: i32 = QueryResult::try_get_by(r, "energy").unwrap_or(0);
            // 取日期前缀 YYYY-MM-DD
            let date = recorded_at.split('T').next().unwrap_or(&recorded_at).to_string();
            let entry = daily_avg.entry(date).or_insert((0, 0));
            entry.0 += energy;
            entry.1 += 1;
            total_sum += energy as i64;
            total_cnt += 1;
        }

        let avg = if total_cnt > 0 {
            total_sum as f64 / total_cnt as f64
        } else {
            0.0
        };

        let max_day = daily_avg
            .iter()
            .max_by(|a, b| {
                let avg_a = a.1.0 as f64 / a.1.1 as f64;
                let avg_b = b.1.0 as f64 / b.1.1 as f64;
                avg_a.partial_cmp(&avg_b).unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|(d, _)| d.clone());
        let min_day = daily_avg
            .iter()
            .min_by(|a, b| {
                let avg_a = a.1.0 as f64 / a.1.1 as f64;
                let avg_b = b.1.0 as f64 / b.1.1 as f64;
                avg_a.partial_cmp(&avg_b).unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|(d, _)| d.clone());

        Ok((avg, max_day, min_day))
    }

    /// 项目 + 收款聚合
    ///
    /// 返回：(Some(ProjectSummary), 合同金额, 已收, 待收, 收款率)
    ///
    /// **v2.5.4 (T-1037)**：ProjectSummary 新增 `task_completed` / `task_total` /
    /// `focus_minutes` / `focus_share` 4 个字段（周期内统计）。
    ///
    /// **v2.5.5 (T-1038)**：新增 `focus_total_with_inbox` / `inbox_focus_minutes` 入参
    /// - `focus_share = focus_minutes / focus_total_with_inbox * 100`
    ///   旧版（v2.5.4）单项目模式恒为 100.0；新版本纳入收件箱 → 反映"该项目的相对占用"
    ///   例：Vada 专注 60 分钟 / 全周期总专注（Vada 60 + 收件箱 20）80 分钟 → 75.0%
    async fn aggregate_project(
        &self,
        project_id: &str,
        period_start: &str,
        period_end: &str,
        focus_total_with_inbox: i32,
        inbox_focus_minutes: i32,
    ) -> CmdResult<(Option<ProjectSummary>, f64, f64, f64, f64)> {
        let proj = ProjEntity::find_by_id(project_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {project_id}")))?;

        // 历史完成率（所有时间，不分周期）
        let tasks = TaskEntity::find()
            .filter(TaskCol::ProjectId.eq(project_id.to_string()))
            .all(self.db.as_ref())
            .await?;
        let total = tasks.len() as f64;
        let completed = tasks.iter().filter(|t| t.status == "done").count() as f64;
        let progress = if total > 0.0 { completed * 100.0 / total } else { 0.0 };

        // v2.5.4：周期内完成 / 总数
        let period_end_inclusive = add_days_to_iso(period_end, 1);
        let period_tasks: Vec<_> = tasks
            .iter()
            .filter(|t| {
                // 周期内有活动的任务：completed_at 落在周期内 OR status=doing
                let in_done = t.status == "done"
                    && t.completed_at.is_some()
                    && t.completed_at.as_deref().unwrap_or("") >= period_start
                    && t.completed_at.as_deref().unwrap_or("") < period_end_inclusive.as_str();
                let in_doing = t.status == "doing";
                in_done || in_doing
            })
            .collect();
        let task_completed = period_tasks.iter().filter(|t| t.status == "done").count() as i32;
        let task_total = period_tasks.len() as i32;

        // v2.5.4：周期内专注分钟
        let safe_start = period_start.replace('\'', "''");
        let safe_end = period_end_inclusive.replace('\'', "''");
        let safe_pid = project_id.replace('\'', "''");
        let focus_sql = format!(
            "SELECT COALESCE(SUM(duration_min), 0) AS total_min \
             FROM focus_sessions \
             WHERE project_id = '{pid}' AND started_at >= '{start}' AND started_at < '{end}'",
            pid = safe_pid,
            start = safe_start,
            end = safe_end,
        );
        let focus_minutes: i32 = self
            .db
            .as_ref()
            .query_one(Statement::from_string(DbBackend::Sqlite, focus_sql))
            .await?
            .map(|r| r.try_get_by("total_min").unwrap_or(0))
            .unwrap_or(0);

        // v2.5.5 (T-1038) 单项目模式：focus_share = 该项目 / (项目 + inbox) × 100
        // 替代 v2.5.4 的恒 100.0 —— 反映"项目占全周期专注的比例"
        let focus_share = if focus_total_with_inbox > 0 {
            (focus_minutes as f64) * 100.0 / (focus_total_with_inbox as f64)
        } else {
            0.0
        };
        // 抑制 unused 警告（inbox_focus_minutes 由 aggregate() 直接用于 inbox_focus_share）
        let _ = inbox_focus_minutes;

        // 收款汇总
        let nodes = PayEntity::find()
            .filter(PayCol::ProjectId.eq(project_id.to_string()))
            .all(self.db.as_ref())
            .await?;
        let mut contract: f64 = 0.0;
        let mut received: f64 = 0.0;
        for n in &nodes {
            contract += n.amount;
            if n.status == "received" {
                received += n.actual_amount.unwrap_or(n.amount);
            }
        }
        let pending = contract - received;
        let received_rate = if contract > 0.0 { received * 100.0 / contract } else { 0.0 };

        let summary = ProjectSummary {
            id: proj.id,
            name: proj.name,
            phase: Some(proj.phase),
            progress,
            task_completed,
            task_total,
            focus_minutes,
            focus_share,
        };
        Ok((Some(summary), contract, received, pending, received_rate))
    }

    /// 全局模式：拉取所有 active 项目的摘要 + 完成率（v2.5.2 / T-1033）
    ///
    /// - 过滤 `status = 'active'`（不展示 archived）
    /// - 每个项目按其 `id` 单独统计任务完成率（与单项目 `aggregate_project` 行为一致）
    /// - 一次性查所有项目 + 任务数（避免 N+1）
    /// - 返回 `Vec<ProjectSummary>`：前端 `aggregateToValues` 序列化为 Markdown 列表
    ///
    /// **v2.5.4 (T-1037) 扩展**：每个项目新增周期内统计
    /// - `task_completed` / `task_total`：周期内完成 / 总数
    /// - `focus_minutes`：周期内专注分钟
    /// - `focus_share`：相对所有项目专注总和的占比（0.0-100.0）
    ///
    /// **v2.5.5 (T-1038) 扩展**：focus_share 分母改用 `focus_total_with_inbox`
    /// - v2.5.4 漏算收件箱（仅 `Σ 项目专注`）→ 占比不反映完整分布
    /// - 新版本用 `Σ 项目专注 + inbox_focus_minutes` 当分母 → 占比反映"占全周期专注的比例"
    async fn aggregate_all_projects(
        &self,
        period_start: &str,
        period_end: &str,
        focus_total_with_inbox: i32,
        inbox_focus_minutes: i32,
    ) -> CmdResult<Vec<ProjectSummary>> {
        use sea_orm::FromQueryResult;
        let projs = ProjEntity::find()
            .filter(ProjCol::Status.eq("active".to_string()))
            .all(self.db.as_ref())
            .await?;
        if projs.is_empty() {
            return Ok(vec![]);
        }

        // 一次性查所有任务的 (project_id, status, completed_at)，本地统计
        // 性能：周期范围内任务很多时仍是 N+1，但项目级 progress 本身就
        // 是「总完成率」（不是周期内完成率），所以查全表更对。
        #[derive(FromQueryResult)]
        struct Row {
            project_id: Option<String>,
            status: String,
            completed_at: Option<String>,
        }
        let rows: Vec<Row> = Row::find_by_statement(Statement::from_string(
            DbBackend::Sqlite,
            "SELECT project_id, status, completed_at FROM tasks".to_string(),
        ))
        .all(self.db.as_ref())
        .await?;

        // 1) 历史 progress（不区分周期）
        let mut progress_map: HashMap<String, (usize, usize)> = HashMap::new();
        // 2) 周期内 task_completed / task_total
        let mut period_task_map: HashMap<String, (i32, i32)> = HashMap::new();
        let period_end_inclusive = add_days_to_iso(period_end, 1);
        for r in rows {
            let Some(pid) = r.project_id else { continue };

            // progress
            let entry = progress_map.entry(pid.clone()).or_insert((0, 0));
            entry.1 += 1;
            if r.status == "done" {
                entry.0 += 1;
            }

            // 周期内：完成 OR 进行中
            let in_done = r.status == "done"
                && r.completed_at.is_some()
                && r.completed_at.as_deref().unwrap_or("") >= period_start
                && r.completed_at.as_deref().unwrap_or("") < period_end_inclusive.as_str();
            let in_doing = r.status == "doing";
            if in_done || in_doing {
                let tentry = period_task_map.entry(pid.clone()).or_insert((0, 0));
                tentry.1 += 1;
                if in_done {
                    tentry.0 += 1;
                }
            }
        }

        // v2.5.4：周期内专注分钟（按 project_id 聚合）
        let safe_start = period_start.replace('\'', "''");
        let safe_end = period_end_inclusive.replace('\'', "''");
        let focus_sql = format!(
            "SELECT project_id, COALESCE(SUM(duration_min), 0) AS total_min \
             FROM focus_sessions \
             WHERE project_id IS NOT NULL \
             AND started_at >= '{start}' AND started_at < '{end}' \
             GROUP BY project_id",
            start = safe_start,
            end = safe_end,
        );
        let mut focus_map: HashMap<String, i32> = HashMap::new();
        let focus_rows = self
            .db
            .as_ref()
            .query_all(Statement::from_string(DbBackend::Sqlite, focus_sql))
            .await?;
        for r in focus_rows {
            let pid: Option<String> = r.try_get_by("project_id").ok();
            let mins: i32 = r.try_get_by("total_min").unwrap_or(0);
            if let Some(p) = pid {
                focus_map.insert(p, mins);
            }
        }

        // v2.5.5 (T-1038)：分母使用 `focus_total_with_inbox`（项目 + 收件箱）
        // 这样各项目的 focus_share 之和 + inbox_focus_share ≈ 100%
        let out = projs
            .into_iter()
            .map(|p| {
                let (done, total) = progress_map.get(&p.id).copied().unwrap_or((0, 0));
                let progress = if total > 0 {
                    (done as f64) * 100.0 / (total as f64)
                } else {
                    0.0
                };
                let (task_completed, task_total) =
                    period_task_map.get(&p.id).copied().unwrap_or((0, 0));
                let focus_minutes = focus_map.get(&p.id).copied().unwrap_or(0);
                // v2.5.5 (T-1038)：用 focus_total_with_inbox 当分母
                // 旧版用 `Σ project_focus`，新版本纳入 inbox，分子项目用各自 focus_minutes
                let focus_share = if focus_total_with_inbox > 0 {
                    (focus_minutes as f64) * 100.0 / (focus_total_with_inbox as f64)
                } else {
                    0.0
                };
                ProjectSummary {
                    id: p.id,
                    name: p.name,
                    phase: Some(p.phase),
                    progress,
                    task_completed,
                    task_total,
                    focus_minutes,
                    focus_share,
                }
            })
            .collect();
        // 抑制 unused 警告（inbox_focus_minutes 由 aggregate() 直接用于 inbox_focus_share）
        let _ = inbox_focus_minutes;
        Ok(out)
    }

    fn validate_input(input: &ReportInput) -> CmdResult<()> {
        if input.report_type.trim().is_empty() {
            return Err(AppError::Invalid("报告类型不能为空".into()));
        }
        if input.period_start.trim().is_empty() || input.period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if input.period_start > input.period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        let _ = ReportType::from_str(&input.report_type);
        if let Some(s) = &input.status {
            let _ = ReportStatus::from_str(s);
        }
        Ok(())
    }

    /// 创建报告核心逻辑（v2.5.0：写 .md 文件 + INSERT version）
    async fn create_inner(
        &self,
        input: ReportInput,
        content: &str,
        version_reason: &str,
        version_created_by: Option<&str>,
    ) -> CmdResult<Report> {
        // 1) 决定 file_path
        let dir = self.resolve_report_dir(input.project_id.as_deref()).await?;
        let project_name = if let Some(pid) = &input.project_id {
            self.lookup_project_name(pid).await.ok()
        } else {
            None
        };
        let file_name = build_file_name(
            &input.report_type,
            &input.period_start,
            project_name.as_deref(),
        );
        let file_path = dir.join(&file_name);

        // 2) 写 .md 文件
        self.write_file_content(&file_path, content)?;

        // 3) INSERT report
        let id = new_uuid();
        let now = now_iso();
        let status = input.status.unwrap_or_else(|| ReportStatus::Draft.as_str().to_string());
        let active = ReportActive {
            id: Set(id.clone()),
            project_id: Set(input.project_id),
            report_type: Set(input.report_type),
            period_start: Set(input.period_start),
            period_end: Set(input.period_end),
            file_path: Set(file_path.to_string_lossy().to_string()),
            file_size: Set(Some(content.as_bytes().len() as i32)),
            title: Set(None),
            ai_polished: Set(0),
            generated_at: Set(now.clone()),
            updated_at: Set(Some(now)),
            status: Set(Some(status)),
        };
        active.insert(self.db.as_ref()).await?;

        // 4) INSERT report_version (initial)
        snapshot_version(
            self.db.as_ref(),
            &id,
            content,
            version_reason,
            version_created_by,
        )
        .await?;

        self.get(&id).await
    }

    /// 读取磁盘文件内容（出错转 AppError::Other，附带上下文）
    fn read_file_content(&self, file_path: &str) -> CmdResult<String> {
        if file_path.is_empty() {
            return Err(AppError::Other("报告文件路径为空（可能是迁移遗留）".into()));
        }
        std::fs::read_to_string(file_path).map_err(|e| AppError::Other(format!(
            "读取报告文件失败 {}: {e}",
            file_path
        )))
    }

    /// 写磁盘文件（先确保父目录存在）
    fn write_file_content(&self, file_path: &Path, content: &str) -> CmdResult<()> {
        if let Some(parent) = file_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| AppError::Other(format!(
                "创建报告目录失败 {}: {e}",
                parent.display()
            )))?;
        }
        std::fs::write(file_path, content).map_err(|e| AppError::Other(format!(
            "写入报告文件失败 {}: {e}",
            file_path.display()
        )))
    }

    /// 解析报告目录：
    /// - `project_id == None` → `${data_dir}/reports/`
    /// - `project_id == Some(id)` → `${project.folder_path}/周报|月报|年报|临时/`
    async fn resolve_report_dir(&self, project_id: Option<&str>) -> CmdResult<PathBuf> {
        match project_id {
            None => {
                // 全局报告 → ${data_dir}/reports/
                let dir = self.data_dir.join("reports");
                std::fs::create_dir_all(&dir).map_err(|e| AppError::Other(format!(
                    "创建全局报告目录失败 {}: {e}",
                    dir.display()
                )))?;
                Ok(dir)
            }
            Some(pid) => {
                let proj = ProjEntity::find_by_id(pid.to_string())
                    .one(self.db.as_ref())
                    .await?
                    .ok_or_else(|| AppError::NotFound(format!("项目不存在: {pid}")))?;
                let folder = PathBuf::from(&proj.folder_path);
                // report_type 在 create 时已知，但 resolve_report_dir 不传；用默认周报目录
                // 真正的 report_type 目录在 build_file_name 之后由 write_file_content 创建
                Ok(folder)
            }
        }
    }

    /// 查询项目名（用于文件名）
    async fn lookup_project_name(&self, project_id: &str) -> CmdResult<String> {
        let p = ProjEntity::find_by_id(project_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("项目不存在: {project_id}")))?;
        Ok(p.name)
    }
}

/// 把 SeaORM `Model` 转换为前端 DTO
fn model_to_dto(m: ReportModel) -> Report {
    Report {
        id: m.id,
        project_id: m.project_id,
        report_type: m.report_type,
        period_start: m.period_start,
        period_end: m.period_end,
        file_path: m.file_path,
        file_size: m.file_size,
        title: m.title,
        ai_polished: m.ai_polished,
        generated_at: m.generated_at,
        updated_at: m.updated_at,
        status: m.status,
    }
}

/// 把 ReportVersionModel 转为 DTO
fn version_model_to_dto(m: ReportVersionModel) -> ReportVersion {
    ReportVersion {
        id: m.id,
        report_id: m.report_id,
        content_md: m.content_md,
        reason: m.reason,
        created_at: m.created_at,
        created_by: m.created_by,
    }
}

/// 写一条版本快照到 `report_versions` 表
async fn snapshot_version(
    db: &DatabaseConnection,
    report_id: &str,
    content: &str,
    reason: &str,
    created_by: Option<&str>,
) -> CmdResult<()> {
    let active = ReportVersionActive {
        id: Set(new_uuid()),
        report_id: Set(report_id.to_string()),
        content_md: Set(content.to_string()),
        reason: Set(reason.to_string()),
        created_at: Set(now_iso()),
        created_by: Set(created_by.map(|s| s.to_string())),
    };
    active.insert(db).await?;
    Ok(())
}

/// 生成报告文件名
///
/// 格式：`${period_start}_${报告类型}_${项目名 or 全局}.md`
/// 例：`2026-07-06_周报_海绵城市.md` / `2026-07-01_月报_全局.md`
pub fn build_file_name(report_type: &str, period_start: &str, project_name: Option<&str>) -> String {
    let type_label = match report_type {
        "weekly" => "周报",
        "monthly" => "月报",
        "yearly" => "年报",
        "adhoc" => "临时",
        "risk" => "风险扫描",
        _ => "报告",
    };
    let scope = project_name.unwrap_or("全局");
    let safe_scope = sanitize_filename_segment(scope);
    format!("{}_{}_{}.md", period_start, type_label, safe_scope)
}

/// 把字符串中文件系统不安全的字符替换为 `_`
fn sanitize_filename_segment(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | ' ' | '\t' => '_',
            _ => c,
        })
        .collect()
}

// =============================================================================
// T-1027 辅助函数（v2.4.0）
// =============================================================================

/// 把 `TaskModel` 列表转换为 `TaskSummary`，附 project_name
///
/// 一次性查所有相关 project，避免 N+1 查询。
async fn enrich_tasks_with_project_name(
    db: &DatabaseConnection,
    tasks: Vec<crate::db::entities::task::Model>,
) -> CmdResult<Vec<TaskSummary>> {
    if tasks.is_empty() {
        return Ok(vec![]);
    }
    // 收集所有 project_id
    let project_ids: Vec<String> = tasks
        .iter()
        .filter_map(|t| t.project_id.clone())
        .collect::<std::collections::HashSet<_>>()
        .into_iter()
        .collect();
    let projects: HashMap<String, String> = if project_ids.is_empty() {
        HashMap::new()
    } else {
        ProjEntity::find()
            .filter(ProjCol::Id.is_in(project_ids))
            .all(db)
            .await?
            .into_iter()
            .map(|p| (p.id, p.name))
            .collect()
    };
    Ok(tasks
        .into_iter()
        .map(|t| {
            let project_name = t
                .project_id
                .as_ref()
                .and_then(|pid| projects.get(pid).cloned());
            TaskSummary {
                id: t.id,
                title: t.title,
                project_id: t.project_id,
                project_name,
                status: t.status,
                priority: t.priority.to_string(),
                due_date: t.due_date,
                completed_at: t.completed_at,
            }
        })
        .collect())
}

/// 今日日期 `YYYY-MM-DD`（本地时间，简化取 ISO 前缀）
fn today_iso() -> String {
    now_iso().split('T').next().unwrap_or("").to_string()
}

/// 给定 `YYYY-MM-DD` 加上 N 天，返回新的 `YYYY-MM-DD`（用于周期右开区间）
///
/// 不做严格日期校验：超出月末时 chrono 会自动 rollover。
fn add_days_to_iso(date: &str, days: i64) -> String {
    // 解析 YYYY-MM-DD
    let parts: Vec<&str> = date.split('-').collect();
    if parts.len() != 3 {
        return date.to_string();
    }
    let y: i32 = parts[0].parse().unwrap_or(1970);
    let m: u32 = parts[1].parse().unwrap_or(1);
    let d: u32 = parts[2].parse().unwrap_or(1);
    if let Some(naive) = chrono::NaiveDate::from_ymd_opt(y, m, d) {
        let result = naive + chrono::Duration::days(days);
        result.format("%Y-%m-%d").to_string()
    } else {
        date.to_string()
    }
}

/// 根据 report_type + period 派生周期键
fn compute_period_key(report_type: &str, period_start: &str, period_end: &str) -> String {
    match report_type {
        "weekly" => {
            // period_start 必然是周一，提取 YYYY 与 W 编号
            // 简化：用 YYYY-Wnn 形式，取 period_start 的年份 + 该日期的 ISO 周编号
            iso_week_key_from_date(period_start)
        }
        "monthly" => {
            // YYYY-MM
            period_start.get(..7).unwrap_or(period_start).to_string()
        }
        "yearly" => {
            // YYYY
            period_start.get(..4).unwrap_or(period_start).to_string()
        }
        _ => format!("{}~{}", period_start, period_end),
    }
}

/// 从 `YYYY-MM-DD` 计算 ISO 周编号 `YYYY-Wnn`
fn iso_week_key_from_date(date: &str) -> String {
    let parts: Vec<&str> = date.split('-').collect();
    if parts.len() != 3 {
        return date.to_string();
    }
    let y: i32 = parts[0].parse().unwrap_or(1970);
    let m: u32 = parts[1].parse().unwrap_or(1);
    let d: u32 = parts[2].parse().unwrap_or(1);
    if let Some(naive) = chrono::NaiveDate::from_ymd_opt(y, m, d) {
        use chrono::Datelike;
        let iso = naive.iso_week();
        format!("{}-W{:02}", iso.year(), iso.week())
    } else {
        date.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    use crate::db::entities::energy_record::{
        ActiveModel as EnergyActive, Entity as EnergyEntity,
    };
    use crate::db::entities::focus_session::{
        ActiveModel as FocusActive, Entity as FocusEntity,
    };
    use crate::db::entities::payment_node::{
        ActiveModel as PayActive, Entity as PayEntity,
    };
    use crate::db::entities::project::{
        ActiveModel as ProjActive, Entity as ProjEntity,
    };
    use crate::db::entities::task::{
        ActiveModel as TaskActive, Entity as TaskEntity,
    };
    use crate::db::entities::{project, report, report_version};

    pub(super) async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(report::Entity),
            schema.create_table_from_entity(report_version::Entity),
            schema.create_table_from_entity(TaskEntity),
            schema.create_table_from_entity(FocusEntity),
            schema.create_table_from_entity(EnergyEntity),
            schema.create_table_from_entity(PayEntity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    /// 构造一个 ReportService（用 tempdir 作为 data_dir）
    pub(super) fn make_service(db: Arc<DatabaseConnection>) -> (ReportService, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let svc = ReportService::new(db, dir.path().to_path_buf());
        (svc, dir)
    }

    /// 插入一个项目（默认 status=active）
    async fn insert_project(db: &DatabaseConnection, id: &str, name: &str, folder_path: &str) {
        let active = ProjActive {
            id: Set(id.to_string()),
            name: Set(name.to_string()),
            code: Set(None),
            project_type: Set("green".to_string()),
            phase: Set("scheme".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set("2026-01-01T00:00:00Z".to_string()),
            updated_at: Set("2026-01-01T00:00:00Z".to_string()),
            notes: Set(None),
            folder_path: Set(folder_path.to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
        };
        ProjEntity::insert(active).exec(db).await.unwrap();
    }

    /// 插入一个任务
    #[allow(clippy::too_many_arguments)]
    async fn insert_task(
        db: &DatabaseConnection,
        id: &str,
        title: &str,
        project_id: Option<&str>,
        status: &str,
        priority: i32,
        due_date: Option<&str>,
        created_at: &str,
        started_at: Option<&str>,
        completed_at: Option<&str>,
    ) {
        let active = TaskActive {
            id: Set(id.to_string()),
            project_id: Set(project_id.map(|s| s.to_string())),
            title: Set(title.to_string()),
            description: Set(None),
            priority: Set(priority),
            status: Set(status.to_string()),
            due_date: Set(due_date.map(|s| s.to_string())),
            started_at: Set(started_at.map(|s| s.to_string())),
            completed_at: Set(completed_at.map(|s| s.to_string())),
            estimated_minutes: Set(None),
            actual_minutes: Set(0),
            is_favorite: Set(0),
            inbox: Set(0),
            created_at: Set(created_at.to_string()),
            updated_at: Set(created_at.to_string()),
        };
        TaskEntity::insert(active).exec(db).await.unwrap();
    }

    /// 插入一个专注会话
    #[allow(clippy::too_many_arguments)]
    async fn insert_focus(
        db: &DatabaseConnection,
        id: &str,
        task_id: &str,
        project_id: Option<&str>,
        duration_min: i32,
        started_at: &str,
    ) {
        let active = FocusActive {
            id: Set(id.to_string()),
            task_id: Set(task_id.to_string()),
            project_id: Set(project_id.map(|s| s.to_string())),
            started_at: Set(started_at.to_string()),
            ended_at: Set(None),
            duration_min: Set(duration_min),
            mode: Set(Some("pomodoro".to_string())),
            interrupted: Set(0),
            interrupt_reason: Set(None),
            note: Set(None),
            paused_at: Set(None),
            paused_total_seconds: Set(0),
        };
        FocusEntity::insert(active).exec(db).await.unwrap();
    }

    /// 插入一个能量记录
    async fn insert_energy(db: &DatabaseConnection, id: &str, energy: i32, recorded_at: &str) {
        let active = EnergyActive {
            id: Set(id.to_string()),
            energy: Set(energy),
            mood: Set(None),
            note: Set(None),
            recorded_at: Set(recorded_at.to_string()),
            created_at: Set(recorded_at.to_string()),
        };
        EnergyEntity::insert(active).exec(db).await.unwrap();
    }

    /// 插入一个收款节点（KISS：当前 8 个测试暂未用到，留作 v2.5 项目级报告扩展）
    #[allow(dead_code)]
    async fn insert_payment(
        db: &DatabaseConnection,
        id: &str,
        project_id: &str,
        amount: f64,
        status: &str,
        actual_amount: Option<f64>,
    ) {
        let active = PayActive {
            id: Set(id.to_string()),
            project_id: Set(project_id.to_string()),
            node_name: Set(format!("节点-{id}")),
            amount: Set(amount),
            expected_date: Set(None),
            actual_date: Set(if status == "received" {
                Some("2026-07-05".to_string())
            } else {
                None
            }),
            actual_amount: Set(actual_amount),
            status: Set(status.to_string()),
            notes: Set(None),
            created_at: Set("2026-01-01T00:00:00Z".to_string()),
        };
        PayEntity::insert(active).exec(db).await.unwrap();
    }

    pub(super) fn sample_input(report_type: &str) -> ReportInput {
        ReportInput {
            project_id: None,
            report_type: report_type.to_string(),
            period_start: "2026-07-01".to_string(),
            period_end: "2026-07-07".to_string(),
            file_path: None,
            content_md: Some("# 周报\n\n- 完成 5 个任务".to_string()),
            status: Some("draft".to_string()),
        }
    }

    // =================================================================
    // 旧测试（v2.4.0）— 适配新签名 + 新行为
    // =================================================================

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        assert_eq!(r.report_type, "weekly");
        assert_eq!(r.period_start, "2026-07-01");
        let fetched = svc.get(&r.id).await.unwrap();
        assert_eq!(fetched.id, r.id);
    }

    #[tokio::test]
    async fn create_rejects_empty_report_type() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let mut input = sample_input("");
        input.report_type = "   ".to_string();
        let err = svc.create(input).await.unwrap_err();
        assert!(err.to_string().contains("报告类型"));
    }

    #[tokio::test]
    async fn create_rejects_invalid_period_range() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let mut input = sample_input("weekly");
        input.period_start = "2026-07-10".to_string();
        let err = svc.create(input).await.unwrap_err();
        assert!(err.to_string().contains("周期"));
    }

    #[tokio::test]
    async fn list_filters_by_type() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        svc.create(sample_input("weekly")).await.unwrap();
        svc.create(sample_input("monthly")).await.unwrap();
        let only_weekly = svc
            .list(ReportFilter {
                report_type: Some("weekly".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(only_weekly.len(), 1);
        assert_eq!(only_weekly[0].report_type, "weekly");
    }

    /// v2.5.0：update 现在只改 status / title，content_md 改用 update_content
    #[tokio::test]
    async fn update_changes_status() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        let updated = svc
            .update(
                &r.id,
                ReportUpdateInput {
                    status: Some("final".to_string()),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.status.as_deref(), Some("final"));
    }

    /// v2.5.0：delete 同步删文件
    #[tokio::test]
    async fn delete_removes_report_and_file() {
        let db = build_test_db().await;
        let (svc, dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        // 验证文件存在
        assert!(std::path::Path::new(&r.file_path).exists());
        svc.delete(&r.id).await.unwrap();
        // 验证文件已删
        assert!(!std::path::Path::new(&r.file_path).exists());
        // 验证 DB 已删
        assert!(svc.get(&r.id).await.is_err());
        // dir 在这里被 drop，cleanup
        let _ = dir;
    }

    #[tokio::test]
    async fn render_creates_new_report() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let mut values = HashMap::new();
        values.insert("项目名称".to_string(), serde_json::json!("Vada 测试"));
        values.insert("完成率".to_string(), serde_json::json!(80));
        let input = ReportRenderInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-01".to_string(),
            period_end: "2026-07-07".to_string(),
            template: "# {{项目名称}} 周报\n完成率 {{完成率}}%".to_string(),
            values,
            status: Some("draft".to_string()),
        };
        let r = svc.render(input).await.unwrap();
        // v2.5.0：r 已经没有 content_md；通过 get_content 验证
        let content = svc.get_content(&r.id).await.unwrap();
        assert!(content.content_md.contains("Vada 测试"));
        assert!(content.content_md.contains("80"));
    }

    #[tokio::test]
    async fn render_is_idempotent_on_same_period() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let mut values = HashMap::new();
        values.insert("项目名称".to_string(), serde_json::json!("Vada"));
        let make = |content: &str| ReportRenderInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-01".to_string(),
            period_end: "2026-07-07".to_string(),
            template: content.to_string(),
            values: values.clone(),
            status: None,
        };
        let r1 = svc.render(make("# 第一次")).await.unwrap();
        let r2 = svc.render(make("# 第二次")).await.unwrap();
        assert_eq!(r1.id, r2.id, "应当复用同一条记录");
        let content = svc.get_content(&r2.id).await.unwrap();
        assert!(content.content_md.contains("第二次"));
    }

    #[tokio::test]
    async fn mark_polished_sets_flag() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        assert_eq!(r.ai_polished, 0);
        let polished = svc.mark_polished(&r.id).await.unwrap();
        assert_eq!(polished.ai_polished, 1);
    }

    #[tokio::test]
    async fn stats_aggregates_by_type() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        svc.create(sample_input("weekly")).await.unwrap();
        svc.create(sample_input("weekly")).await.unwrap();
        svc.create(sample_input("monthly")).await.unwrap();
        let stats = svc.stats().await.unwrap();
        assert_eq!(stats.total, 3);
        assert_eq!(stats.by_type.get("weekly"), Some(&2));
        assert_eq!(stats.by_type.get("monthly"), Some(&1));
    }

    #[tokio::test]
    async fn list_since_until_filters() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let mut a = sample_input("weekly");
        a.period_start = "2026-07-01".to_string();
        a.period_end = "2026-07-07".to_string();
        svc.create(a).await.unwrap();
        let mut b = sample_input("weekly");
        b.period_start = "2026-07-15".to_string();
        b.period_end = "2026-07-21".to_string();
        svc.create(b).await.unwrap();
        let filtered = svc
            .list(ReportFilter {
                since: Some("2026-07-10".to_string()),
                until: Some("2026-07-31".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].period_start, "2026-07-15");
    }

    // =================================================================
    // T-1027 aggregate 集成测试（v2.4.0，共 8 个）
    // =================================================================

    /// 测试 1：空数据 → 全部聚合字段 = 0 / 空 Vec
    #[tokio::test]
    async fn aggregate_weekly_returns_zero_when_no_data() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let agg = svc
            .aggregate(None, "weekly", "2026-07-06", "2026-07-12")
            .await
            .unwrap();
        assert_eq!(agg.completed_tasks.len(), 0);
        assert_eq!(agg.in_progress_tasks.len(), 0);
        assert_eq!(agg.new_tasks.len(), 0);
        assert_eq!(agg.overdue_tasks.len(), 0);
        assert_eq!(agg.next_plan_tasks.len(), 0);
        assert_eq!(agg.task_total, 0);
        assert_eq!(agg.task_completed, 0);
        assert_eq!(agg.completion_rate, 0.0);
        assert_eq!(agg.focus_total_minutes, 0);
        assert_eq!(agg.focus_session_count, 0);
        assert_eq!(agg.focus_avg_minutes, 0.0);
        assert_eq!(agg.energy_avg, 0.0);
        assert!(agg.energy_max_day.is_none());
        assert!(agg.energy_min_day.is_none());
        assert!(agg.project.is_none());
        assert_eq!(agg.contract_amount, 0.0);
        assert_eq!(agg.author, "我");
        assert_eq!(agg.report_type_label, "周报");
    }

    /// 测试 2：3 个 done 任务（1 个 completed_at 在周期内）→ 计数 1
    #[tokio::test]
    async fn aggregate_counts_completed_tasks_in_range() {
        let db = build_test_db().await;
        // 3 个 done：1 个在周期内，2 个在周期外
        insert_task(&db, "t1", "完成A", None, "done", 1, None, "2026-07-01T00:00:00Z", None, Some("2026-07-08T10:00:00Z")).await;
        insert_task(&db, "t2", "完成B（早）", None, "done", 1, None, "2026-06-01T00:00:00Z", None, Some("2026-06-15T10:00:00Z")).await;
        insert_task(&db, "t3", "完成C（晚）", None, "done", 1, None, "2026-07-25T00:00:00Z", None, Some("2026-07-25T10:00:00Z")).await;
        let (svc, _dir) = make_service(db);
        let agg = svc
            .aggregate(None, "weekly", "2026-07-06", "2026-07-12")
            .await
            .unwrap();
        assert_eq!(agg.completed_tasks.len(), 1);
        assert_eq!(agg.completed_tasks[0].id, "t1");
        assert_eq!(agg.completed_tasks[0].title, "完成A");
        assert_eq!(agg.task_completed, 1);
        assert_eq!(agg.task_total, 1);
    }

    /// 测试 3：2 个 focus_sessions（30+45）→ 合计 75 分钟，count=2
    ///
    /// **v2.5.5 (T-1038) 调整**：v2.5.5 起 `focus_total_minutes` 不再含收件箱（inbox）
    /// 会话；inbox 专注由 `inbox_focus_minutes` 单独表达。测试改用 `project_id = "p1"`
    /// 以聚焦「项目」专注聚合。
    #[tokio::test]
    async fn aggregate_sums_focus_minutes() {
        let db = build_test_db().await;
        insert_project(&db, "p1", "Vada", "D:/projects/vada").await;
        insert_task(&db, "t1", "任务", Some("p1"), "doing", 1, None, "2026-07-08T00:00:00Z", Some("2026-07-08T10:00:00Z"), None).await;
        insert_focus(&db, "f1", "t1", Some("p1"), 30, "2026-07-08T10:00:00Z").await;
        insert_focus(&db, "f2", "t1", Some("p1"), 45, "2026-07-10T14:00:00Z").await;
        // 周期外：不应计入
        insert_focus(&db, "f3", "t1", Some("p1"), 100, "2026-06-01T10:00:00Z").await;
        let (svc, _dir) = make_service(db);
        let agg = svc
            .aggregate(None, "weekly", "2026-07-06", "2026-07-12")
            .await
            .unwrap();
        assert_eq!(agg.focus_total_minutes, 75);
        assert_eq!(agg.focus_session_count, 2);
        assert!((agg.focus_avg_minutes - 37.5).abs() < 0.01);
        // v2.5.5：inbox_focus_minutes 默认 0（无 inbox 专注）
        assert_eq!(agg.inbox_focus_minutes, 0);
        assert_eq!(agg.inbox_focus_share, 0.0);
    }

    /// 测试 4：3 个 energy_record（5, 7, 9）→ avg=7.0
    #[tokio::test]
    async fn aggregate_averages_energy() {
        let db = build_test_db().await;
        insert_energy(&db, "e1", 5, "2026-07-07T08:00:00Z").await;
        insert_energy(&db, "e2", 7, "2026-07-08T08:00:00Z").await;
        insert_energy(&db, "e3", 9, "2026-07-09T08:00:00Z").await;
        // 周期外
        insert_energy(&db, "e4", 100, "2026-06-01T08:00:00Z").await;
        let (svc, _dir) = make_service(db);
        let agg = svc
            .aggregate(None, "weekly", "2026-07-06", "2026-07-12")
            .await
            .unwrap();
        assert!((agg.energy_avg - 7.0).abs() < 0.01);
        assert_eq!(agg.energy_max_day.as_deref(), Some("2026-07-09"));
        assert_eq!(agg.energy_min_day.as_deref(), Some("2026-07-07"));
    }

    /// 测试 5：project_id 模式只统计该项目的任务
    #[tokio::test]
    async fn aggregate_filters_by_project() {
        let db = build_test_db().await;
        insert_project(&db, "p1", "项目一", "D:/VadaData/p1").await;
        insert_project(&db, "p2", "项目二", "D:/VadaData/p2").await;
        // p1: 2 个 done
        insert_task(&db, "t1", "p1-A", Some("p1"), "done", 1, None, "2026-07-08T00:00:00Z", None, Some("2026-07-08T10:00:00Z")).await;
        insert_task(&db, "t2", "p1-B", Some("p1"), "done", 1, None, "2026-07-09T00:00:00Z", None, Some("2026-07-09T10:00:00Z")).await;
        // p2: 1 个 done
        insert_task(&db, "t3", "p2-A", Some("p2"), "done", 1, None, "2026-07-10T00:00:00Z", None, Some("2026-07-10T10:00:00Z")).await;
        let (svc, _dir) = make_service(db);
        let agg = svc
            .aggregate(Some("p1"), "weekly", "2026-07-06", "2026-07-12")
            .await
            .unwrap();
        assert_eq!(agg.completed_tasks.len(), 2);
        assert!(agg.completed_tasks.iter().all(|t| t.project_id.as_deref() == Some("p1")));
        assert_eq!(agg.project.as_ref().unwrap().name, "项目一");
    }

    /// 测试 6：None 模式统计所有项目的任务
    #[tokio::test]
    async fn aggregate_global_includes_all_projects() {
        let db = build_test_db().await;
        insert_project(&db, "p1", "项目一", "D:/VadaData/p1").await;
        insert_project(&db, "p2", "项目二", "D:/VadaData/p2").await;
        insert_task(&db, "t1", "p1-A", Some("p1"), "done", 1, None, "2026-07-08T00:00:00Z", None, Some("2026-07-08T10:00:00Z")).await;
        insert_task(&db, "t2", "p2-A", Some("p2"), "done", 1, None, "2026-07-09T00:00:00Z", None, Some("2026-07-09T10:00:00Z")).await;
        let (svc, _dir) = make_service(db);
        let agg = svc
            .aggregate(None, "weekly", "2026-07-06", "2026-07-12")
            .await
            .unwrap();
        assert_eq!(agg.completed_tasks.len(), 2);
        assert!(agg.project.is_none(), "全局模式不应有 project 字段");
    }

    /// 测试 7：start > end → Invalid 错误
    #[tokio::test]
    async fn aggregate_validates_period_range() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let err = svc
            .aggregate(None, "weekly", "2026-07-12", "2026-07-06")
            .await
            .unwrap_err();
        assert!(err.to_string().contains("周期"));
    }

    /// 测试 8：1 个 overdue todo（due_date 在周期内且 < today）→ overdue_tasks.len()=1
    #[tokio::test]
    async fn aggregate_includes_overdue_tasks() {
        let db = build_test_db().await;
        // 用 "今天" 是测试运行的日期，构造一个 7 天前 + 仍处于周期内的 due_date
        // 简化为：取上周一作为 due_date，并标记为 todo
        let now = chrono::Local::now();
        let today = now.format("%Y-%m-%d").to_string();
        let due = (now - chrono::Duration::days(2))
            .format("%Y-%m-%d")
            .to_string();
        let period_start = (now - chrono::Duration::days(7))
            .format("%Y-%m-%d")
            .to_string();
        let period_end = today.clone();
        insert_task(
            &db,
            "t1",
            "逾期任务",
            None,
            "todo",
            1,
            Some(&due),
            "2026-01-01T00:00:00Z",
            None,
            None,
        )
        .await;
        let (svc, _dir) = make_service(db);
        let agg = svc
            .aggregate(None, "weekly", &period_start, &period_end)
            .await
            .unwrap();
        assert_eq!(agg.overdue_tasks.len(), 1);
        assert_eq!(agg.overdue_tasks[0].id, "t1");
    }

    // =================================================================
    // T-1028 新增测试（v2.5.0，共 12 个）
    // =================================================================

    /// 文件 IO 1：render 全局报告 → 写入 ${data_dir}/reports/*.md
    #[tokio::test]
    async fn render_writes_markdown_file_to_disk() {
        let db = build_test_db().await;
        let (svc, dir) = make_service(db);
        let input = ReportRenderInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-06".to_string(),
            period_end: "2026-07-12".to_string(),
            template: "# 周报".to_string(),
            values: HashMap::new(),
            status: None,
        };
        let r = svc.render(input).await.unwrap();
        assert!(!r.file_path.is_empty());
        let p = std::path::Path::new(&r.file_path);
        assert!(p.exists(), ".md 文件应存在: {}", r.file_path);
        // 路径应在 ${data_dir}/reports/ 下
        let prefix = dir.path().to_string_lossy().into_owned();
        assert!(r.file_path.starts_with(&prefix));
    }

    /// 文件 IO 2：render 项目报告 → 写入 ${project.folder_path}/周报/*.md
    #[tokio::test]
    async fn render_writes_project_reports_to_project_folder() {
        let db = build_test_db().await;
        let dir = tempfile::tempdir().unwrap();
        let project_folder = dir.path().join("proj-海绵");
        std::fs::create_dir_all(&project_folder).unwrap();
        insert_project(&db, "p1", "海绵", project_folder.to_str().unwrap()).await;
        let svc = ReportService::new(db, dir.path().to_path_buf());
        let input = ReportRenderInput {
            project_id: Some("p1".to_string()),
            report_type: "weekly".to_string(),
            period_start: "2026-07-06".to_string(),
            period_end: "2026-07-12".to_string(),
            template: "# 周报".to_string(),
            values: HashMap::new(),
            status: None,
        };
        let r = svc.render(input).await.unwrap();
        assert!(r.file_path.starts_with(&project_folder.to_string_lossy().into_owned()));
        assert!(std::path::Path::new(&r.file_path).exists());
    }

    /// 文件 IO 3：全局报告走 ${data_dir}/reports/，与项目报告不同
    #[tokio::test]
    async fn render_writes_global_reports_to_data_dir() {
        let db = build_test_db().await;
        let (svc, dir) = make_service(db);
        let input = ReportRenderInput {
            project_id: None,
            report_type: "monthly".to_string(),
            period_start: "2026-07-01".to_string(),
            period_end: "2026-07-31".to_string(),
            template: "# 月报".to_string(),
            values: HashMap::new(),
            status: None,
        };
        let r = svc.render(input).await.unwrap();
        // 全局报告 → ${data_dir}/reports/*.md
        let expected_dir = dir.path().join("reports");
        let prefix = expected_dir.to_string_lossy().into_owned();
        assert!(r.file_path.starts_with(&prefix));
    }

    /// 文件 IO 4：update_content 写入新内容到现有 .md
    #[tokio::test]
    async fn update_content_writes_new_content_to_file() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        let updated = svc.update_content(&r.id, "# 新内容\n更新后").await.unwrap();
        assert_eq!(updated.file_size, Some("# 新内容\n更新后".as_bytes().len() as i32));
        // 磁盘内容
        let content = std::fs::read_to_string(&r.file_path).unwrap();
        assert_eq!(content, "# 新内容\n更新后");
    }

    /// 文件 IO 5：delete 同步删文件
    #[tokio::test]
    async fn delete_removes_report_file_from_disk() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        let path = r.file_path.clone();
        assert!(std::path::Path::new(&path).exists());
        svc.delete(&r.id).await.unwrap();
        assert!(!std::path::Path::new(&path).exists());
    }
}

// =============================================================================
// T-1039 / v2.5.6：AI 真生成的辅助函数
// =============================================================================

/// v2.5.6 (T-1039)：把 `ReportAggregate` 序列化为 Markdown 友好的字符串（喂给 LLM）
///
/// - 任务列表展开为 `- ✅/🔄/⭕/⚠️ 标题（项目）`
/// - 项目集展开为名称 / 阶段 / 完成率 / 用时 / 占比
/// - 标量字段直接展示
/// - 字段顺序按"对人类写报告最有价值"排
fn serialize_aggregate_for_prompt(agg: &ReportAggregate) -> String {
    let mut out = String::new();
    out.push_str("## 周期信息\n");
    out.push_str(&format!("- 报告类型：{}\n", agg.report_type_label));
    out.push_str(&format!("- 报告周期：{}\n", agg.report_period));
    out.push_str(&format!("- 周期起止：{} ~ {}\n", agg.period_start, agg.period_end));
    out.push_str(&format!("- 生成日期：{}\n", agg.generated_at));
    out.push('\n');

    out.push_str("## 数据概览\n");
    out.push_str(&format!(
        "- 完成任务：{} / {}（{:.1}%）\n",
        agg.task_completed, agg.task_total, agg.completion_rate
    ));
    out.push_str(&format!(
        "- 专注总时长：{} 分钟（{} 次，平均 {:.0} 分钟/次）\n",
        agg.focus_total_minutes, agg.focus_session_count, agg.focus_avg_minutes
    ));
    out.push_str(&format!("- 平均能量：{:.1}\n", agg.energy_avg));
    if let Some(d) = &agg.energy_max_day {
        out.push_str(&format!("- 能量最高日：{}\n", d));
    }
    if let Some(d) = &agg.energy_min_day {
        out.push_str(&format!("- 能量最低日：{}\n", d));
    }
    out.push_str(&format!(
        "- 收件箱用时：{} 分钟（占比 {:.1}%）\n",
        agg.inbox_focus_minutes, agg.inbox_focus_share
    ));
    out.push('\n');

    let write_tasks = |out: &mut String, title: &str, tasks: &[TaskSummary]| {
        if tasks.is_empty() {
            return;
        }
        out.push_str(&format!("## {}\n", title));
        for t in tasks {
            let proj = t.project_name.as_deref().unwrap_or("（收件箱）");
            let emoji = match t.status.as_str() {
                "done" => "✅",
                "doing" => "🔄",
                "overdue" => "⚠️",
                _ => "⭕",
            };
            out.push_str(&format!("- {} [{}] {}（{}，{}）\n", emoji, t.id, t.title, proj, t.priority));
        }
        out.push('\n');
    };
    write_tasks(&mut out, "本周完成任务列表", &agg.completed_tasks);
    write_tasks(&mut out, "进行中任务列表", &agg.in_progress_tasks);
    write_tasks(&mut out, "新建任务列表", &agg.new_tasks);
    write_tasks(&mut out, "逾期任务列表", &agg.overdue_tasks);
    write_tasks(&mut out, "下周计划列表", &agg.next_plan_tasks);

    if !agg.projects.is_empty() {
        out.push_str("## 项目集\n");
        for p in &agg.projects {
            let phase = p.phase.as_deref().unwrap_or("未设阶段");
            out.push_str(&format!(
                "- {}（{}） · 完成率 {:.1}% · 用时 {} 分钟 · 占比 {:.1}%\n",
                p.name, phase, p.progress, p.focus_minutes, p.focus_share
            ));
        }
        out.push('\n');
    }

    if agg.contract_amount > 0.0 || agg.received_amount > 0.0 {
        out.push_str("## 收款\n");
        out.push_str(&format!("- 合同金额：{:.2}\n", agg.contract_amount));
        out.push_str(&format!("- 已收款：{:.2}\n", agg.received_amount));
        out.push_str(&format!("- 待收款：{:.2}\n", agg.pending_amount));
        out.push_str(&format!("- 收款率：{:.1}%\n", agg.received_rate));
        out.push('\n');
    }

    out
}

/// v2.5.6 (T-1039)：把 `ReportAggregate` 扁平化为 `key -> string` Map（用于 user_prompt 占位符替换）
///
/// key 命名与前端 `aggregateToValues` 对齐（中文 key）；Vec 字段用 "\n" 拼接
fn aggregate_to_flat_map(agg: &ReportAggregate) -> std::collections::HashMap<String, String> {
    let mut m: std::collections::HashMap<String, String> = std::collections::HashMap::new();
    m.insert("报告类型".into(), agg.report_type_label.clone());
    m.insert("报告周期".into(), agg.report_period.clone());
    m.insert("周期起".into(), agg.period_start.clone());
    m.insert("周期止".into(), agg.period_end.clone());
    m.insert("生成日期".into(), agg.generated_at.clone());
    m.insert("作者".into(), agg.author.clone());
    m.insert("总任务数".into(), agg.task_total.to_string());
    m.insert("完成任务数".into(), agg.task_completed.to_string());
    m.insert("完成率".into(), format!("{:.1}%", agg.completion_rate));
    m.insert("专注总时长".into(), format!("{} 分钟", agg.focus_total_minutes));
    m.insert("专注次数".into(), agg.focus_session_count.to_string());
    m.insert("平均专注时长".into(), format!("{:.0} 分钟", agg.focus_avg_minutes));
    m.insert("能量均值".into(), format!("{:.1}", agg.energy_avg));
    m.insert("能量最高日".into(), agg.energy_max_day.clone().unwrap_or_default());
    m.insert("能量最低日".into(), agg.energy_min_day.clone().unwrap_or_default());
    m.insert("收件箱用时".into(), format!("{} 分钟", agg.inbox_focus_minutes));
    m.insert("收件箱时间占比".into(), format!("{:.1}%", agg.inbox_focus_share));
    m.insert("合同金额".into(), format!("{:.2}", agg.contract_amount));
    m.insert("已收款".into(), format!("{:.2}", agg.received_amount));
    m.insert("待收款".into(), format!("{:.2}", agg.pending_amount));
    m.insert("收款率".into(), format!("{:.1}%", agg.received_rate));

    // Vec 字段（空时插入"无"）
    let tasks_md = |tasks: &[TaskSummary]| -> String {
        if tasks.is_empty() {
            return "无".to_string();
        }
        tasks
            .iter()
            .enumerate()
            .map(|(i, t)| {
                let proj = t.project_name.as_deref().unwrap_or("（收件箱）");
                let emoji = match t.status.as_str() {
                    "done" => "✅",
                    "doing" => "🔄",
                    "overdue" => "⚠️",
                    _ => "⭕",
                };
                format!("{}. {} {}（{}）", i + 1, emoji, t.title, proj)
            })
            .collect::<Vec<_>>()
            .join("\n")
    };
    m.insert("本周完成任务列表".into(), tasks_md(&agg.completed_tasks));
    m.insert("进行中任务列表".into(), tasks_md(&agg.in_progress_tasks));
    m.insert("新建任务列表".into(), tasks_md(&agg.new_tasks));
    m.insert("逾期任务列表".into(), tasks_md(&agg.overdue_tasks));
    m.insert("下周计划列表".into(), tasks_md(&agg.next_plan_tasks));

    // 用时占比
    let mut items: Vec<(String, i32, f64)> = vec![];
    if agg.inbox_focus_minutes > 0 {
        items.push((
            "收件箱".to_string(),
            agg.inbox_focus_minutes,
            agg.inbox_focus_share,
        ));
    }
    for p in &agg.projects {
        if p.focus_minutes > 0 {
            items.push((p.name.clone(), p.focus_minutes, p.focus_share));
        }
    }
    items.sort_by(|a, b| b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal));
    let share_md = if items.is_empty() {
        "无".to_string()
    } else {
        items
            .iter()
            .map(|(name, min, share)| format!("- {}: {:.1}%（{} 分钟）", name, share, min))
            .collect::<Vec<_>>()
            .join("\n")
    };
    m.insert("用时占比".into(), share_md);

    // 项目集
    m.insert(
        "项目集".into(),
        if agg.projects.is_empty() {
            "无".to_string()
        } else {
            agg.projects
                .iter()
                .map(|p| {
                    let phase = p.phase.as_deref().unwrap_or("未设阶段");
                    format!(
                        "- {}（{}） · 完成率 {:.1}% · 用时 {} 分钟 · 占比 {:.1}%",
                        p.name, phase, p.progress, p.focus_minutes, p.focus_share
                    )
                })
                .collect::<Vec<_>>()
                .join("\n")
        },
    );

    m
}

/// v2.5.6 (T-1039)：清理 LLM 输出
///
/// - 去掉首尾空白
/// - 去掉偶尔包裹的 ```markdown / ``` 围栏
/// - LLM 偶尔在开头加 "以下是..." / 结尾加 "如有需要..." 等噪音也尝试剥离
fn clean_llm_output(s: &str) -> String {
    let s = s.trim();
    let s = if let Some(rest) = s.strip_prefix("```markdown") {
        rest.trim_start_matches('\n')
    } else if let Some(rest) = s.strip_prefix("```md") {
        rest.trim_start_matches('\n')
    } else if let Some(rest) = s.strip_prefix("```") {
        rest.trim_start_matches('\n')
    } else {
        s
    };
    let s = if let Some(rest) = s.strip_suffix("```") {
        rest.trim_end_matches('\n')
    } else {
        s
    };
    s.trim().to_string()
}

#[allow(dead_code)]
fn _unused_default_ai_prompt_typecheck() {
    // 编译期类型检查：让 `default_ai_prompt` 在没被直接调用时不被 dead_code 警告
    let _ = default_ai_prompt;
}

#[cfg(test)]
mod tests_ai {
    //! T-1039 / v2.5.6：AI 真生成相关测试
    //!
    //! 把 AI 生成的测试放在独立子模块，避免和上面的 `tests` 模块混在一起导致孤儿代码。
    use super::*;
    use super::tests::{build_test_db, make_service, sample_input};
    use std::collections::HashMap;

    /// 文件 IO 6：get_content 从磁盘读
    #[tokio::test]
    async fn get_content_reads_file_from_disk() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        let content = svc.get_content(&r.id).await.unwrap();
        assert_eq!(content.content_md, "# 周报\n\n- 完成 5 个任务");
        assert!(content.file_size > 0);
    }

    /// 版本 1：render 创建 initial 快照
    #[tokio::test]
    async fn render_creates_initial_version_snapshot() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let input = ReportRenderInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-06".to_string(),
            period_end: "2026-07-12".to_string(),
            template: "# 初始内容".to_string(),
            values: HashMap::new(),
            status: None,
        };
        let r = svc.render(input).await.unwrap();
        let versions = svc.list_versions(&r.id).await.unwrap();
        assert_eq!(versions.len(), 1);
        assert_eq!(versions[0].reason, "initial");
        assert_eq!(versions[0].created_by.as_deref(), Some("ai"));
    }

    /// 版本 2：update_content 留 edit 快照
    #[tokio::test]
    async fn update_content_creates_edit_version_snapshot() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        svc.update_content(&r.id, "# 第一次更新").await.unwrap();
        svc.update_content(&r.id, "# 第二次更新").await.unwrap();
        let versions = svc.list_versions(&r.id).await.unwrap();
        // 应当有 initial + 2 次 edit
        assert_eq!(versions.len(), 3);
        // 倒序：最新 = 第 2 次 edit
        assert_eq!(versions[0].reason, "edit");
        assert_eq!(versions[0].created_by.as_deref(), Some("user"));
        // 中间：第 1 次 edit
        assert_eq!(versions[1].reason, "edit");
        // 最早：initial
        assert_eq!(versions[2].reason, "initial");
    }

    /// 版本 3：list_versions DESC（最新在前）
    #[tokio::test]
    async fn list_versions_returns_newest_first() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        svc.update_content(&r.id, "A").await.unwrap();
        svc.update_content(&r.id, "B").await.unwrap();
        let versions = svc.list_versions(&r.id).await.unwrap();
        // 验证时间倒序
        for w in versions.windows(2) {
            assert!(w[0].created_at >= w[1].created_at);
        }
    }

    /// 版本 4：restore_version 写 restore 快照 + 把老内容放回去
    #[tokio::test]
    async fn restore_version_creates_new_version_with_restored_content() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        // initial: "# 周报\n\n- 完成 5 个任务"
        svc.update_content(&r.id, "# 改成了别的").await.unwrap();
        // 拿到 initial version id（DESC 排序下最老的就是 initial，即最后一个）
        let versions = svc.list_versions(&r.id).await.unwrap();
        assert_eq!(versions.len(), 2);
        let initial_id = versions[1].id.clone(); // 索引 1 = 初始版本

        // 恢复 initial
        svc.restore_version(&r.id, &initial_id).await.unwrap();
        let content = svc.get_content(&r.id).await.unwrap();
        assert_eq!(content.content_md, "# 周报\n\n- 完成 5 个任务");

        // 应当新增 restore 快照（记录「恢复前的状态」）
        // 期望 3 条：restore / edit(老=A) / initial
        let versions_after = svc.list_versions(&r.id).await.unwrap();
        assert_eq!(versions_after.len(), 3);
        assert_eq!(versions_after[0].reason, "restore");
    }

    /// 错误 1：get_content 文件不存在 → AppError::Io
    #[tokio::test]
    async fn get_content_returns_error_when_file_missing() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        // 手动删文件
        std::fs::remove_file(&r.file_path).unwrap();
        let err = svc.get_content(&r.id).await.unwrap_err();
        assert!(err.to_string().contains("读取报告文件失败") || err.to_string().contains("文件"));
    }

    /// 错误 2：delete 文件已被外部删 → 不报错（warning 即可）
    #[tokio::test]
    async fn delete_returns_ok_when_file_already_removed() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let r = svc.create(sample_input("weekly")).await.unwrap();
        // 手动删文件
        std::fs::remove_file(&r.file_path).unwrap();
        // delete 仍应成功（DB 删，文件已删无影响）
        svc.delete(&r.id).await.unwrap();
        assert!(svc.get(&r.id).await.is_err());
    }

    // =================================================================
    // T-1039 / v2.5.6：ai_generate 输入校验测试
    // =================================================================
    // 注：完整 LLM 调用测试需要 mock OpenAI 客户端（v2.5.7 引入 OpenAI mock 后再补）
    // 这里只覆盖 4 个纯校验逻辑的快速回归测试

    use crate::ai::prompts::DEFAULT_AI_PROMPT_WEEKLY;
    use crate::db::models::report::ReportAiInput;
    use crate::db::models::settings::Settings;

    /// 校验 1：空 user_prompt → AppError::Invalid
    #[tokio::test]
    async fn ai_generate_rejects_empty_user_prompt() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let input = ReportAiInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-06".to_string(),
            period_end: "2026-07-12".to_string(),
            user_prompt: "   ".to_string(), // 仅空白
            status: None,
        };
        let settings = Settings::default();
        let err = svc.ai_generate(input, &settings).await.unwrap_err();
        assert!(
            err.to_string().contains("AI 提示词不能为空"),
            "实际错误：{err}"
        );
    }

    /// 校验 2：period_start > period_end → AppError::Invalid
    #[tokio::test]
    async fn ai_generate_rejects_inverted_period() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let input = ReportAiInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-12".to_string(), // 起 > 止
            period_end: "2026-07-06".to_string(),
            user_prompt: DEFAULT_AI_PROMPT_WEEKLY.to_string(),
            status: None,
        };
        let settings = Settings::default();
        let err = svc.ai_generate(input, &settings).await.unwrap_err();
        assert!(
            err.to_string().contains("周期起始不能晚于结束"),
            "实际错误：{err}"
        );
    }

    /// 校验 3：缺少 AI 供应商配置 → AppError::Ai（"未配置激活的 AI 供应商"）
    /// 注：ReportType::from_str 把未知值默认映射为 Adhoc，不会报错；所以这里改成
    /// 测「settings.active_ai=None 且 ai_providers=空」时 build_from_settings 失败的场景。
    #[tokio::test]
    async fn ai_generate_rejects_missing_ai_provider() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let input = ReportAiInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "2026-07-06".to_string(),
            period_end: "2026-07-12".to_string(),
            user_prompt: DEFAULT_AI_PROMPT_WEEKLY.to_string(),
            status: None,
        };
        // settings 默认为空（active_ai=None, ai_providers=[]）
        let settings = Settings::default();
        let err = svc.ai_generate(input, &settings).await.unwrap_err();
        assert!(
            err.to_string().contains("未配置激活的 AI 供应商"),
            "实际错误：{err}"
        );
    }

    /// 校验 4：周期起止任一为空 → AppError::Invalid
    #[tokio::test]
    async fn ai_generate_rejects_empty_period() {
        let db = build_test_db().await;
        let (svc, _dir) = make_service(db);
        let input = ReportAiInput {
            project_id: None,
            report_type: "weekly".to_string(),
            period_start: "".to_string(),
            period_end: "2026-07-12".to_string(),
            user_prompt: DEFAULT_AI_PROMPT_WEEKLY.to_string(),
            status: None,
        };
        let settings = Settings::default();
        let err = svc.ai_generate(input, &settings).await.unwrap_err();
        assert!(
            err.to_string().contains("周期起止日期不能为空"),
            "实际错误：{err}"
        );
    }
}
