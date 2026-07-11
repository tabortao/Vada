# T-1028 实施计划：报告内容迁出 DB + 文件 IO + 版本历史（v2.5.0 后端部分）

> 计划日期：2026-07-11
> 任务来源：`.trae/documents/report-module-v2.5.0-t1028-t1029-plan.md`（已批准）
> 范围：**仅 T-1028**（后端），T-1029（前端）下次会话单独立项
> 目标：报告内容从 SQLite `content_md` 列迁出到磁盘 `.md` 文件，DB 仅保留元数据 + file_path；新增 `report_versions` 版本历史表
> 版本号：v2.5.0（数据格式不兼容 → MAJOR.MINOR bump）

---

## 一、Summary

按 v2.5.0 总体计划执行 T-1028（后端原子任务）：

1. **数据库迁移 0007**：从 `reports.content_md` 列迁出（重建表 + 新增 `file_size` / `title` / `updated_at`），新增 `report_versions` 表
2. **SeaORM Entity 更新**：`report.rs` 字段调整 + 新增 `report_version.rs`
3. **Service 重构**：`ReportService` 改写为「写 .md 文件 + 写元数据 DB」，新增 `get_content` / `list_versions` / `restore_version` 方法
4. **IPC 命令新增**：`report_get_content` / `report_versions_list` / `report_restore_version`
5. **Rust 测试**：~12 个新测试（文件 IO + 版本 + 错误处理）
6. **迁移工具**：自定义 Rust 迁移块，先把老 `content_md` 落盘到 `${data_dir}/reports/legacy_xxx.md`，再重建表

> **重要边界**：本次只改后端。**前端 Reports.tsx / types / hooks 暂不动**（T-1029 范围）。前端在过渡期会看到 `content_md` 字段为 undefined，UI 应已能容忍（`ReportPreview` 用 `content ?? ""`）。验证以 Rust 端 `cargo test` + `pnpm tauri build` 通过为准。

---

## 二、Current State Analysis

### 关键现状

| 文件 | 当前状态 | 关键问题 |
|------|---------|---------|
| [src-tauri/src/db/entities/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/report.rs) | 17 个字段 | 含 `content_md: Option<String>` + `file_path: Option<String>` |
| [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) | 1300+ 行 | `render` / `create` / `update` 全部只写 DB，**从不写 .md 文件** |
| [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) | 9 个 IPC | 缺 `report_get_content` / `report_versions_list` / `report_restore_version` |
| [src-tauri/src/db/migrations.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/migrations.rs) | 6 个迁移项（0001-0006） | 简单的 `execute_batch` 模式，无自定义逻辑钩子 |
| [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) | `invoke_handler!` 150 行 | 缺 3 个新 IPC 注册 |
| [src-tauri/src/services/project_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/project_service.rs#L72-L74) | 创建项目时建子目录 | 已建 `周报/月报/复盘`，**缺 `年报/临时`** |
| [src-tauri/src/utils/paths.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/paths.rs) | `resolve_data_dir` | 提供 `data_dir`，报告根目录 `${data_dir}/reports/` |

### 测试现状
- 后端 132 个测试通过（v2.4.0 = `cargo test` 全部 PASS）
- 报告 service 含 12 个单测（v2.4.0 含 aggregate 8 个 + CRUD 4 个）
- 本次目标：+12 个新测试 = 144 通过

### 关键约束
- v2.4.0 时 `content_md` 已用于 UI 渲染（`ReportPreview` 组件）
- **过渡期兼容**：T-1028 完成后，前端 UI 仍能读 `content_md`（虽然 DB 不再有此字段，DTO 中也移除）；**等 T-1029 完成后**前端切到 `report_get_content` 读文件
- 但 v2.5.0 已经是 v2.4.0 之后的新版本号，按 KISS：**不保留 `content_md` 字段**，前端先用 useReportGet 看 meta，UI 文案提示「请升级前端」或临时占位。**最低要求**：T-1028 不破坏 `pnpm tauri build`（tsc + cargo + tauri 都通过）

---

## 三、Proposed Changes（按依赖顺序，~13 步）

### Step 1：新建迁移文件 `src-tauri/migrations/0007_drop_report_content_md_and_versions.sql`

**目标**：定义 schema 变更（重建 reports 表 + 新增 report_versions 表）

```sql
-- 1. 重建 reports 表（移除 content_md，新增 file_size/title/updated_at）
--    SQLite 不支持 DROP COLUMN，标准做法：CREATE NEW → COPY → DROP → RENAME
CREATE TABLE reports_new (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT,                            -- NULL = 全局报告
    report_type TEXT NOT NULL,                  -- weekly/monthly/yearly/adhoc/risk
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    file_path TEXT NOT NULL DEFAULT '',         -- v2.5.0 强制；老数据若空则 migration step 后由 Rust 兜底
    file_size INTEGER,                          -- 缓存字节数，列表渲染用
    title TEXT,                                 -- 可读标题（默认 = report_period + project name）
    ai_polished INTEGER NOT NULL DEFAULT 0,
    generated_at TEXT NOT NULL,
    updated_at TEXT,                            -- 最近一次内容修改时间
    status TEXT                                 -- draft/final/archived
);

INSERT INTO reports_new (id, project_id, report_type, period_start, period_end,
                         file_path, file_size, title, ai_polished, generated_at, updated_at, status)
  SELECT id, project_id, report_type, period_start, period_end,
         COALESCE(file_path, ''),
         LENGTH(COALESCE(content_md, '')),
         NULL,
         ai_polished, generated_at, NULL, status
  FROM reports;

DROP TABLE reports;
ALTER TABLE reports_new RENAME TO reports;
CREATE INDEX IF NOT EXISTS idx_reports_project ON reports(project_id);
CREATE INDEX IF NOT EXISTS idx_reports_type ON reports(report_type);
CREATE INDEX IF NOT EXISTS idx_reports_generated_at ON reports(generated_at);

-- 2. 新表：report_versions（每次编辑/AI 润色/恢复 留快照）
CREATE TABLE report_versions (
    id TEXT PRIMARY KEY NOT NULL,
    report_id TEXT NOT NULL,
    content_md TEXT NOT NULL,                   -- 快照内容（仍存 DB，不存磁盘）
    reason TEXT NOT NULL,                       -- initial / edit / ai_polish / restore
    created_at TEXT NOT NULL,
    created_by TEXT,                            -- 'user' / 'ai' / 'system'
    FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_report_versions_report ON report_versions(report_id, created_at DESC);
```

**注意**：此 SQL 只做 schema；老 content_md 落盘逻辑由 Rust 迁移块（Step 2）处理。

---

### Step 2：扩展 `src-tauri/src/db/migrations.rs` — 自定义迁移块

**目标**：让 `MIGRATIONS` 数组支持 `(name, sql, custom_fn?)` 三元组，老 content_md 落盘

**变更**（最小破坏性）：

```rust
// 改造前：
const MIGRATIONS: &[(&str, &str)] = &[...];

// 改造后：
type MigrationFn = fn(&rusqlite::Connection, &Path) -> rusqlite::Result<()>;
const MIGRATIONS: &[(&str, &str, Option<MigrationFn>)] = &[
    ("0001_init", include_str!("..."), None),
    ...
    ("0007_drop_report_content_md_and_versions", include_str!("..."), Some(migration_0007_run)),
];
```

**`migration_0007_run` 函数**（新）：
- 步骤 1：连 `data_dir` 路径
- 步骤 2：建 `${data_dir}/reports/legacy/` 子目录
- 步骤 3：SELECT `id, content_md FROM reports WHERE content_md IS NOT NULL AND content_md != ''`
- 步骤 4：对每行 → `fs::write("${data_dir}/reports/legacy/${id}.md", content_md)`
- 步骤 5：再 `execute_batch` 跑 0007 SQL（重建表）

> **新依赖**：`migrations::run` 签名需改 `fn run(pool: &DbPool, data_dir: &Path)`；`lib.rs` 调用处同步更新。

**测试新增**（migrations.rs 末尾）：
- `migration_0007_writes_legacy_files`：模拟老数据 → 跑迁移 → 验证 `${dir}/reports/legacy/${id}.md` 存在且内容一致

---

### Step 3：新建 `src-tauri/src/db/entities/report_version.rs`

**目标**：SeaORM Entity，对应 `report_versions` 表

```rust
//! `report_versions` 表 SeaORM Entity（v2.5.0）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "report_versions")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub report_id: String,
    pub content_md: String,
    pub reason: String,
    pub created_at: String,
    pub created_by: Option<String>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::report::Entity",
        from = "Column::ReportId",
        to = "super::report::Column::Id"
    )]
    Report,
}

impl Related<super::report::Entity> for Entity {
    fn to() -> RelationDef { Relation::Report.def() }
}

impl ActiveModelBehavior for ActiveModel {}
```

---

### Step 4：修改 `src-tauri/src/db/entities/mod.rs`

```rust
pub mod report;
+ pub mod report_version;
```

---

### Step 5：修改 `src-tauri/src/db/entities/report.rs`

**变更**：
- 移除 `pub content_md: Option<String>`
- 新增 `pub file_size: Option<i32>` / `pub title: Option<String>` / `pub updated_at: Option<String>`
- `pub file_path: Option<String>` 改为 `pub file_path: String`（v2.5.0 强制非空，老数据兜底填空串）

```rust
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub project_id: Option<String>,
    pub report_type: String,
    pub period_start: String,
    pub period_end: String,
    pub file_path: String,                    // v2.5.0: 非空
    pub file_size: Option<i32>,                // v2.5.0: 新增
    pub title: Option<String>,                 // v2.5.0: 新增
    pub ai_polished: i32,
    pub generated_at: String,
    pub updated_at: Option<String>,            // v2.5.0: 新增
    pub status: Option<String>,
}
```

---

### Step 6：修改 `src-tauri/src/db/models/report.rs`

**变更**：
- `Report` DTO：移除 `content_md`、加 `file_size` / `title` / `updated_at`；`file_path` 改 `String`
- 新增 `ReportContent` DTO（`{ content_md, file_size }`）
- 新增 `ReportVersion` DTO（id / report_id / content_md / reason / created_at / created_by）

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Report {
    pub id: String,
    pub project_id: Option<String>,
    pub report_type: String,
    pub period_start: String,
    pub period_end: String,
    pub file_path: String,                          // v2.5.0
    pub file_size: Option<i32>,                     // v2.5.0
    pub title: Option<String>,                      // v2.5.0
    pub ai_polished: i32,
    pub generated_at: String,
    pub updated_at: Option<String>,                 // v2.5.0
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportContent {
    pub report_id: String,
    pub content_md: String,
    pub file_size: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportVersion {
    pub id: String,
    pub report_id: String,
    pub content_md: String,
    pub reason: String,
    pub created_at: String,
    pub created_by: Option<String>,
}
```

---

### Step 7：修改 `src-tauri/src/services/report_service.rs`（核心）

**变更**：
- `ReportService` 新增 `data_dir: PathBuf` 字段（构造时注入）
- `create_inner` 改写：
  - 调 `resolve_report_dir(project_id, data_dir)` 拿目录
  - 调 `build_file_name(...)` 拿文件名
  - `fs::write(file_path, content_md)` 写盘
  - INSERT report (file_path, file_size, updated_at, ...)
  - INSERT report_version (reason="initial", content_md)
  - **任一失败 → AppError::Io**
- `render` 改写（v2.5.0 关键）：
  - 渲染占位符 → 拿 `content_md`
  - 同 `create_inner` 写盘 + INSERT version
  - 已有记录时：snapshot 老 content（从磁盘读）→ INSERT version (reason="edit") → 覆盖写盘
- `update` 改写：
  - 读磁盘老 content → INSERT version (reason="edit", created_by="user")
  - 写新 content 到磁盘
  - UPDATE reports (file_size, updated_at)
- `delete` 改写：先删 DB → 再 `fs::remove_file(file_path)`（失败记 warning 不报错）
- 新增 `get_content(id)` → `fs::read_to_string(file_path)` → `ReportContent`
- 新增 `list_versions(id)` → `ReportVersion` DESC
- 新增 `restore_version(id, version_id)`：
  - 读 version.content_md
  - snapshot 当前磁盘内容 → INSERT version (reason="restore", created_by="user")
  - 覆盖写盘
  - UPDATE reports (file_size, updated_at)
- 新增工具函数：
  - `resolve_report_dir(project_id, data_dir) -> PathBuf`
  - `build_file_name(report_type, period_start, project_name) -> String`
  - `ensure_dir(p: &Path) -> CmdResult<()>`
  - `snapshot_version(db, report_id, content_md, reason, created_by) -> CmdResult<()>`

**ReportService 构造签名**：
```rust
pub fn new(db: Arc<DatabaseConnection>, data_dir: PathBuf) -> Self {
    Self { db, data_dir }
}
```

**所有调用处更新**（commands/report.rs + lib.rs + 其他 service 内引用）：
- 找 `ReportService::new(state.sea.clone())` → `ReportService::new(state.sea.clone(), state.data_dir.clone())`
- `AppState` 已含 `settings: Arc<SettingsService>`；`data_dir` 路径可在 `lib.rs` setup 阶段存到 AppState
- 新增 `AppState.data_dir: PathBuf`

---

### Step 8：修改 `src-tauri/src/commands/report.rs`

**变更**：
- 所有 `ReportService::new(state.sea.clone())` → `ReportService::new(state.sea.clone(), state.data_dir.clone())`
- 新增 3 个 IPC：
  - `report_get_content(id) -> ReportContent`
  - `report_versions_list(id) -> Vec<ReportVersion>`
  - `report_restore_version(id, version_id) -> Report`
- `report_update` 输入模型不再含 `content_md`（改用 `report_update_content` 走 `update` 内部分支）
- 新增 `report_update_content(id, content_md) -> Report`（写文件专用）

**最小破坏性方案**：保留 `report_update` 旧签名（status / file_path 修改），新增 `report_update_content` 处理 content。前端 T-1029 时改用 `report_update_content`。

---

### Step 9：修改 `src-tauri/src/lib.rs`

**变更**：
- `AppState` 新增字段 `pub data_dir: PathBuf`
- setup 阶段 `data_dir: PathBuf = utils::paths::resolve_data_dir(...)` → 存到 `AppState`
- `migrations::run(&pool)` → `migrations::run(&pool, &data_dir)`
- `invoke_handler!` 新增：
  - `commands::report::report_get_content`
  - `commands::report::report_versions_list`
  - `commands::report::report_restore_version`
  - `commands::report::report_update_content`

---

### Step 10：修改 `src-tauri/src/utils/paths.rs`（按需）

**视情况而定**：如已有 `resolve_data_dir` 函数，无需新增。确认 `PathBuf` 暴露。

---

### Step 11：Rust 测试（~12 个新增）

**文件**：
- `src-tauri/src/db/migrations.rs` 末尾 +1 测试（`migration_0007_writes_legacy_files`）
- `src-tauri/src/services/report_service.rs` 末尾 +11 测试

**测试清单**（按 v2.5.0 计划 §4.3）：
```rust
// 文件 IO (6)
#[tokio::test] async fn render_writes_markdown_file_to_disk() { ... }
#[tokio::test] async fn render_writes_project_reports_to_project_folder() { ... }
#[tokio::test] async fn render_writes_global_reports_to_data_dir() { ... }
#[tokio::test] async fn update_writes_new_content_to_existing_file() { ... }
#[tokio::test] async fn delete_removes_report_file_from_disk() { ... }
#[tokio::test] async fn get_content_reads_file_from_disk() { ... }

// 版本历史 (4)
#[tokio::test] async fn render_creates_initial_version_snapshot() { ... }
#[tokio::test] async fn update_creates_edit_version_snapshot() { ... }
#[tokio::test] async fn list_versions_returns_newest_first() { ... }
#[tokio::test] async fn restore_version_creates_new_version_with_restored_content() { ... }

// 错误处理 (2)
#[tokio::test] async fn get_content_returns_error_when_file_missing() { ... }
#[tokio::test] async fn delete_returns_error_when_file_already_removed() { ... }
```

**测试基础设施**：
- `ReportService::new(db, tempdir.path().to_path_buf())` 用 `tempfile::tempdir()`
- 验证文件路径用 `PathBuf` 字符串前缀匹配

---

### Step 12：Tauri capabilities 检查

**文件**：`src-tauri/capabilities/default.json`

**视情况而定**：`fs::read_to_string` / `fs::write` 是服务端 Rust crate，**不需要前端 fs 权限**。但若前端要通过 `report_get_content` 读文件，IPC 已封装，不需新权限。

---

### Step 13：文档更新

**文件**：`docs/ChangeLog.md` + `docs/TASKS.md` + `src-tauri/tauri.conf.json` + `src-tauri/Cargo.toml`

- ChangeLog 新增 `## [2.5.0] - 2026-07-11` 段（中文 Keep a Changelog 风格）
- TASKS 勾选 T-1028
- tauri.conf.json `version: "2.5.0"`
- Cargo.toml `version = "2.5.0"`

---

## 四、Critical Files Reference

| 路径 | 操作 | 关键改动 |
|------|------|---------|
| [src-tauri/migrations/0007_drop_report_content_md_and_versions.sql](file:///d:/Code/Rust/Vada/src-tauri/migrations/) | 新建 | schema 重建 + report_versions 表 |
| [src-tauri/src/db/migrations.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/migrations.rs) | 修改 | 数组签名 + migration_0007_run 函数 |
| [src-tauri/src/db/entities/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/report.rs) | 修改 | 字段调整 |
| [src-tauri/src/db/entities/report_version.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/report_version.rs) | 新建 | 新 Entity |
| [src-tauri/src/db/entities/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/mod.rs) | 修改 | 加 pub mod |
| [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) | 修改 | DTO 调整 + 新增 ReportContent / ReportVersion |
| [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) | 修改 | 核心重构 + 新方法 |
| [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) | 修改 | 新增 4 个 IPC + 调整所有调用 |
| [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) | 修改 | AppState.data_dir + 注册新 IPC + 调 migrations::run 第二参 |
| [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) | 修改 | v2.5.0 段 |
| [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) | 修改 | 勾选 T-1028 |
| [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | 修改 | version: "2.5.0" |
| [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | 修改 | version = "2.5.0" |

---

## 五、Assumptions & Decisions（本次 T-1028 子集）

| ID | 决策 | 理由 |
|----|------|------|
| D-T1028-01 | `ReportService` 构造改 `(db, data_dir)` | 文件 IO 必须知道根目录；放 AppState 比走 settings 简洁 |
| D-T1028-02 | 老 content_md 落盘路径 `${data_dir}/reports/legacy/${id}.md` | 扁平命名，id 是 UUID，全局不冲突；不进项目目录（不关联 project） |
| D-T1028-03 | `report_update` 保留旧签名 + 新增 `report_update_content` | 最小破坏前端（T-1029 时再切换） |
| D-T1028-04 | `file_path: String`（非 Option） | v2.5.0 强制；老数据用空串 + 后续手动清理 |
| D-T1028-05 | 版本快照存 DB（不存磁盘） | DB 简单，列存可读；版本上限 20 条（v2.5.0 D-112） |
| D-T1028-06 | 不实现版本上限裁剪（T-1028 内） | 留到 T-1029 配套 UI 时再补 `list_versions` LIMIT 20 + 后台裁剪 |
| D-T1028-07 | 不做前端文件预览回退 | T-1029 完整 UI 后再切 `report_get_content`；过渡期 `pnpm tauri build` 不会因 DTO 字段缺失崩（TS 用 `?? ""` 兜底） |

### Out of Scope（T-1028 不做）
- ❌ 前端 UI 改造（T-1029）
- ❌ Sonner toast 集成（T-1029）
- ❌ 自动保存 2s 防抖（T-1029）
- ❌ 版本上限 20 条裁剪（暂留）
- ❌ 报告重命名 / 软删归档（v2.6）

---

## 六、Verification Steps

### 6.1 后端单元测试
```bash
cd d:\Code\Rust\Vada\src-tauri
cargo check                              # 0 错误
cargo test --lib                         # 144 通过（132 + 12 新增）
cargo clippy --lib                       # 0 警告
```

### 6.2 前端构建（确认过渡期不破）
```bash
cd d:\Code\Rust\Vada
pnpm tsc -b                              # 0 错误
pnpm build                               # 成功
pnpm test:run                            # 451 通过（前端不动）
```

### 6.3 完整应用打包
```bash
cd d:\Code\Rust\Vada
pnpm tauri build                         # 成功生成 Vada_2.5.0_x64-setup.exe
```

### 6.4 迁移 + 文件落盘手动验证
```bash
# 准备：先把当前 v2.4.0 DB 复制一份到临时目录
# 跑 pnpm tauri dev，触发迁移
# 验证：
#   D:\VadaData\reports\legacy\<uuid>.md  ← 老 content_md 落盘
#   D:\VadaData\vada.db  reports 表 file_path 字段非空
# 点 UI 「AI 自动生成」→ 新报告 file_path = D:\VadaData\reports\2026-W28_周报_全局.md
```

---

## 七、Risk & Mitigation（T-1028 范围内）

| 风险 | 缓解 |
|------|------|
| 迁移老 content_md 失败 → 数据丢失 | 迁移函数在落盘失败时**先 INSERT 新表，再 fs::write**；或反过来 —— 选顺序：**先落盘 legacy，fs::write 成功才执行 SQL** |
| ReportService 构造签名改 → 其他 service 编译失败 | 编译期会暴露所有调用点，逐一修复（应只有 commands/report.rs + 任何 unit test 引用） |
| `file_path: String` 老数据为空串 → `fs::write` 路径失败 | 迁移时把空 file_path 写 `${data_dir}/reports/orphan_${id}.md` 占位文件，避免空指针路径 |
| AppState 新增字段 → 其他 setup 路径需同步 | 集中在 lib.rs 改一处，编译会暴露问题 |
| Tauri capabilities 拒绝 | 服务端 fs crate 不需新权限，**确认现有 default.json 足够** |

---

## 八、实施顺序与依赖图

```
Step 1 (SQL 0007)
   ↓
Step 2 (migrations.rs 自定义块)
   ↓
Step 3-6 (Entity + DTO 三件套)   ← 并行可做
   ↓
Step 7 (Service 重构)            ← 依赖 Step 5 + 6
   ↓
Step 8-9 (commands + lib.rs)     ← 依赖 Step 7
   ↓
Step 11 (测试)                    ← 依赖 Step 7-9
   ↓
Step 13 (文档)
```

**关键依赖**：
- Step 7 改了 ReportService 构造 → Step 8 同步改 + lib.rs setup 改
- 所有 Service 实例化点（grep "ReportService::new"）需改签名

---

## 九、完成标准（DoD）

- [ ] Step 1-13 全部完成
- [ ] `cargo test --lib` 通过 ≥ 144 个测试
- [ ] `cargo clippy --lib` 0 警告
- [ ] `pnpm tsc -b` 0 错误（前端暂不动）
- [ ] `pnpm build` 成功
- [ ] `pnpm tauri build` 成功生成 v2.5.0 NSIS
- [ ] 手动跑 1 次 `pnpm tauri dev` 验证：迁移成功 + 新报告 .md 落盘 + 老 content_md 进 legacy/
- [ ] docs/ChangeLog.md v2.5.0 段（中文）+ docs/TASKS.md 勾选 T-1028
- [ ] tauri.conf.json + Cargo.toml 版本号同步 2.5.0

---

## 十、Plan 完成后动作

T-1028 完成后：
- 提交代码（用户授权后）
- 记录新发现到 `c:\Users\yaole\.trae-cn\memory\projects\-d-Code-Rust-Vada\project_memory.md`（若有 lessons learned）
- 通知用户 T-1029 可以启动（前端 UI 集成）

---

**计划结束。等待用户批准后开始实施。**
