# 报告模块 v2.5.0 — 报告内容迁出 DB + 全面 UI 重构（T-1028 / T-1029）

> 计划日期：2026-07-10
> 目标版本：v2.5.0（不兼容的数据格式变更 → MAJOR.MINOR=2.5）
> 前置：v2.4.0 报告模块 T-1027a/b/c 全部完成
> 用户已确认：sonner toast + 同时写 .md 文件到磁盘 + 新建 `report_versions` 表

---

## 一、Summary

**重大架构变更**：报告内容从 SQLite `reports.content_md` 列**迁出到磁盘 .md 文件**，DB 仅保留元数据 + `file_path`。这是一次 MAJOR 数据格式变更（向下不兼容），按 semver 规则升 v2.5.0。

**核心特性**：
1. **项目范围选择** — 顶部 Select 切换「全部项目 / 具体项目 / 收件箱」，默认「全部项目」
2. **文件存储** — 全局报告 → `${data_dir}/reports/`；项目报告 → `${project.folder_path}/周报|月报|年报|临时/`
3. **UI 重构** — 双栏布局（左 = 历史列表 + 搜索 / 过滤；右 = 配置 + 生成 / 编辑器）；新建「模板管理」独立 Tab
4. **Markdown 默认预览** — 查看器默认渲染模式（不再是编辑模式）
5. **实时编辑 + 自动保存** — Textarea 改动 2s 防抖后写 .md 文件
6. **版本历史** — 新表 `report_versions`，编辑/AI 润色前自动 snapshot，UI 提供查看/恢复
7. **Sonner toast** — 全局成功/错误反馈（`import { toast } from "sonner"`）
8. **搜索/过滤** — 历史列表支持按类型/状态/项目/关键字搜索

---

## 二、Current State Analysis

### 现状摘要

| 项目 | 位置 | 状态 |
|------|------|------|
| 后端 `ReportService::render` | [services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) | ✅ 写入 `reports.content_md` + `file_path`（当前始终为 None） |
| 后端 `Report` DTO | [db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) | `content_md: Option<String>` 字段 |
| 后端 `report_render` IPC | [commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) | ✅ 写 DB，**不写文件** |
| 前端 `Reports.tsx` | [routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) | 4 档 Tab + 顶部 PeriodRangePicker + AutoGenerateButton + 左右两栏（编辑器 + 历史）|
| 前端 `ReportEditor.tsx` | [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) | 占位符面板 + Textarea + 实时预览侧栏 + 保存/AI 润色按钮 |
| 前端 `defaultTemplateFor` | [Reports.tsx:189-289](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx#L189-L289) | 4 套硬编码模板（与后端 templates/*.md 重复） |
| 项目文件夹 | [services/project_service.rs:72-74](file:///d:/Code/Rust/Vada/src-tauri/src/services/project_service.rs#L72-L74) | 创建项目时已建 `周报/` `月报/` `复盘/` 等子目录（缺 `年报/` `临时/`）|
| 全局 toast | `package.json` 搜索 | ❌ **无 sonner / react-hot-toast / notistack** |
| 版本历史 | DB schema 搜索 | ❌ **无 report_versions 表** |

### 用户回答（Phase 2 关键决策）

1. **通知** → ✅ 新增 **sonner** 库
2. **文件存储** → ✅ **同时写 .md 到磁盘**（不再是 file_path 为空）
3. **版本历史** → ✅ 新建 **report_versions** 表
4. **补充说明** → "**数据库仅保存报告路径，用户修改直接修改 Markdown，默认预览 Markdown**"
   - **DB 移除 `content_md` 列**（或改为 `cached_size` 缓存）；仅保留 `file_path`
   - 编辑器改动 → 直接写 .md 文件
   - 查看报告 → **默认 Markdown 预览**（不是编辑模式）

---

## 三、Proposed Changes

### 3.1 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│                       报告数据流（v2.5.0）                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  报告生成                                                         │
│  ┌──────────────┐  placeholders::render  ┌──────────────────┐    │
│  │ ReportAgg.   │ ─────────────────────► │ Markdown string  │    │
│  │ (Rust)       │                        │ (in memory)      │    │
│  └──────────────┘                        └────────┬─────────┘    │
│                                                    │              │
│                       ┌────────────────────────────┘              │
│                       ▼                                           │
│       ┌─────────────────────────────┐    ┌────────────────────┐  │
│       │ write .md to disk           │    │ snapshot old       │  │
│       │ - all: ${data_dir}/reports/ │    │ content to         │  │
│       │ - project: ${proj.path}/    │    │ report_versions    │  │
│       │   周报|月报|年报|临时/       │    │ (before overwrite) │  │
│       └────────────┬────────────────┘    └─────────┬──────────┘  │
│                    │                                │              │
│                    ▼                                ▼              │
│       ┌─────────────────────────────┐    ┌────────────────────┐  │
│       │ reports.file_path = ...     │    │ report_versions    │  │
│       │ (DB 仅存元数据)              │    │ (历史快照)          │  │
│       └─────────────────────────────┘    └────────────────────┘  │
│                                                                  │
│  报告查看                                                         │
│       ┌─────────────┐                                            │
│       │ get report  │ → reports.file_path                       │
│       └──────┬──────┘                                            │
│              ▼                                                    │
│       ┌──────────────────┐                                       │
│       │ report_get_content│ → fs::read_to_string(file_path)      │
│       │ (新 IPC)         │                                        │
│       └──────┬───────────┘                                       │
│              ▼                                                    │
│       Markdown 渲染（react-markdown 或 pre）                     │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 拆分：2 个原子任务

| 任务 | 工时 | 范围 | 验证 |
|------|------|------|------|
| **T-1028** 后端：DB 迁移 + .md 文件 IO + 版本表 | ~2.5 h | 迁移 / service 重构 / 新 IPC / Rust 测试 | `cargo test --lib` |
| **T-1029** 前端：sonner 集成 + UI 重构 + 自动保存 | ~3 h | 安装 / 路由 / hooks / 新组件 / 集成测试 | `pnpm test:run` + `pnpm tauri build` |

---

## 四、T-1028：后端（数据层 + 文件 IO）

### 4.1 数据库迁移 `0007_drop_report_content_md_and_versions.sql`

```sql
-- 1. 移除 reports.content_md（改用磁盘文件）
-- SQLite 不支持 DROP COLUMN，标准做法：重建表
CREATE TABLE reports_new (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT,                      -- NULL = 全局报告
    report_type TEXT NOT NULL,             -- weekly/monthly/yearly/adhoc
    period_start TEXT NOT NULL,            -- YYYY-MM-DD
    period_end TEXT NOT NULL,              -- YYYY-MM-DD
    file_path TEXT NOT NULL,               -- .md 文件绝对路径（v2.5.0 强制）
    file_size INTEGER,                     -- 文件字节数（缓存，列表渲染用）
    title TEXT,                            -- 报告标题（可读名）
    ai_polished INTEGER NOT NULL DEFAULT 0,
    generated_at TEXT NOT NULL,
    updated_at TEXT,                       -- 最近一次内容修改时间
    status TEXT                            -- draft/final/archived
);

INSERT INTO reports_new
  SELECT id, project_id, report_type, period_start, period_end,
         COALESCE(file_path, ''),          -- 老数据若 file_path 为空，填空串（需要脚本迁移）
         LENGTH(COALESCE(content_md, '')), -- 老数据用 content_md 长度当 file_size
         NULL,                              -- title
         ai_polished, generated_at, NULL, status
  FROM reports
  WHERE file_path IS NOT NULL;            -- 只迁移有 file_path 的记录

DROP TABLE reports;
ALTER TABLE reports_new RENAME TO reports;
CREATE INDEX IF NOT EXISTS idx_reports_project ON reports(project_id);
CREATE INDEX IF NOT EXISTS idx_reports_type ON reports(report_type);
CREATE INDEX IF NOT EXISTS idx_reports_generated_at ON reports(generated_at);

-- 2. 新表：report_versions
CREATE TABLE report_versions (
    id TEXT PRIMARY KEY NOT NULL,
    report_id TEXT NOT NULL,
    content_md TEXT NOT NULL,              -- 快照内容
    reason TEXT NOT NULL,                  -- edit/ai_polish/restore/initial
    created_at TEXT NOT NULL,
    created_by TEXT,                       -- 'user' / 'ai' / 'system'
    FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_report_versions_report ON report_versions(report_id, created_at DESC);
```

**重要**：迁移逻辑需要先**把老 content_md 写一份 .md 到磁盘**，再重建表。`migrations::run` 需新增自定义 Rust 迁移块处理这步。

### 4.2 新增/修改文件

#### 修改 1：[src-tauri/src/db/entities/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/report.rs)
- 移除 `content_md: Option<String>`
- 新增 `file_size: Option<i32>` / `title: Option<String>` / `updated_at: Option<String>`
- `file_path` 改为 `String`（不再可空）

#### 修改 2：[src-tauri/src/db/entities/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/mod.rs)
- 新增 `pub mod report_version;` + `report_version::Entity`

#### 新增 3：`src-tauri/src/db/entities/report_version.rs`
- 新 SeaORM Entity（id / report_id / content_md / reason / created_at / created_by）

#### 修改 4：[src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs)
- `Report` DTO：移除 `content_md`，新增 `file_size / title / updated_at`
- 新增 `ReportVersion` DTO
- 新增 `ReportContent` DTO（`{ content_md: string, file_size: number }`）

#### 修改 5：[src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs)
- `render` 改为：渲染 → **写 .md 文件** → INSERT report (file_path) → INSERT report_version (initial snapshot)
- `update` 改为：读 .md 现有内容 → 写入 report_versions（reason=edit）→ 写 .md 新内容 → UPDATE reports (file_size, updated_at)
- `delete` 改为：DELETE row → **fs::remove_file(file_path)**
- `get` 不再返回 content_md（仅元数据 + file_path）
- 新增 `get_content(id)` → 读 .md
- 新增 `list_versions(id)` → 取 report_versions DESC
- 新增 `restore_version(id, version_id)` → 读 version.content_md → 写 .md → 新增 version (reason=restore)
- 工具函数：`resolve_report_dir(project_id)` → 全局 = `${data_dir}/reports`，项目 = `${project.folder_path}/周报|月报|年报|临时/`
- 工具函数：`build_file_name(report_type, period_start, period_end, project_name?)` → `2026-W28_周报_全局.md`

#### 修改 6：[src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs)
- 移除 `report_create`（改用 `report_render`）
- 移除 `report_update` 中的 `content_md` 字段（只改 status）
- 新增 `report_get_content` → 返回 `ReportContent`
- 新增 `report_versions_list` → 返回 `Vec<ReportVersion>`
- 新增 `report_restore_version` → 恢复指定版本

#### 修改 7：[src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)
- 注册新 IPC 命令：`report_get_content` / `report_versions_list` / `report_restore_version`

#### 修改 8：[src-tauri/src/db/migrations.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/migrations.rs)
- 新增 `0007_drop_report_content_md_and_versions` 迁移块（含老数据 .md 落盘逻辑）

### 4.3 T-1028 测试（Rust，~12 个新测试）

```rust
// 文件 IO
#[tokio::test]
async fn render_writes_markdown_file_to_disk() { ... }
#[tokio::test]
async fn render_writes_project_reports_to_project_folder() { ... }
#[tokio::test]
async fn render_writes_global_reports_to_data_dir() { ... }
#[tokio::test]
async fn update_writes_new_content_to_existing_file() { ... }
#[tokio::test]
async fn delete_removes_report_file_from_disk() { ... }
#[tokio::test]
async fn get_content_reads_file_from_disk() { ... }

// 版本历史
#[tokio::test]
async fn render_creates_initial_version_snapshot() { ... }
#[tokio::test]
async fn update_creates_edit_version_snapshot() { ... }
#[tokio::test]
async fn list_versions_returns_newest_first() { ... }
#[tokio::test]
async fn restore_version_creates_new_version_with_restored_content() { ... }

// 错误处理
#[tokio::test]
async fn get_content_returns_error_when_file_missing() { ... }
#[tokio::test]
async fn delete_returns_error_when_file_already_removed() { ... }
```

### 4.4 T-1028 验证

- `cd src-tauri && cargo check` → 0 错误
- `cargo test --lib` → 152 通过（140 + 12 新增）
- `cargo clippy --lib` → 0 警告
- 手动验证：用 `tauri dev` 跑一次，生成一份报告 → 在 `D:\VadaData\reports\` 看 .md 文件

---

## 五、T-1029：前端（UI 重构 + 集成）

### 5.1 安装 sonner

```bash
cd d:\Code\Rust\Vada
pnpm add sonner
```

### 5.2 文件清单

#### 修改 1：[src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts)
- `Report` 移除 `content_md`，新增 `file_size` / `title` / `updated_at`
- 新增 `ReportVersion` / `ReportContent` / `ProjectScope` 类型

#### 修改 2：[src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts)
- 新增 `useReportContent(id)` → 调 `report_get_content`
- 新增 `useReportVersions(id)` → 调 `report_versions_list`
- 新增 `useRestoreReportVersion()` → 调 `report_restore_version`
- 修改 `useRenderReport` / `useUpdateReport` 适配新 schema
- 改 `useUpdateReport` 为「状态修改」专用（content 修改走 auto-save）

#### 修改 3：[src/App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx)
- 挂载 `<Toaster richColors position="top-right" />`

#### 修改 4：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — **整体重写**
- 顶部新增 **项目范围 Select**（默认「全部项目」）
- 移除 4 档 Tab（用 Select 代替）
- 移除 `defaultTemplateFor`（改用 settings.report_templates）
- 移除硬编码模板（保留 src/lib/report.ts 中的工具函数）
- **双栏布局**：
  - 左栏（30%）：历史报告列表（搜索框 + 状态过滤 + 类型过滤 + 按 generated_at DESC 排序）
  - 右栏（70%）：报告查看器 / 编辑器（默认 Markdown 预览，切换到编辑时启用 auto-save）

#### 新增 5：`src/components/features/reports/ProjectScopePicker.tsx`
- Select：「全部项目」/ 「具体项目」(二级 select 列项目) / 「收件箱」
- `data-testid="project-scope-picker"`

#### 新增 6：`src/components/features/reports/ReportHistoryPanel.tsx`
- 搜索框 + 类型/状态过滤器 + 报告列表
- 列表项：标题 + 周期 + 项目名 + 状态 Badge + 更新时间
- 点击 → 通知父组件选中（传给查看器）
- `data-testid="report-history-panel"`

#### 新增 7：`src/components/features/reports/ReportViewer.tsx`
- 接收 `report: Report` + `content: string`
- 顶部工具栏：状态徽章 + 周期 + 项目 + [预览] [编辑] [历史] [复制内容] 按钮
- 默认 **Markdown 预览**（用 `<ReactMarkdown remarkPlugins={[remarkGfm]}>` 或简洁 `<pre>` 渲染）
- 切换编辑 → Textarea + 2s 防抖自动保存（写 .md → 调 `useUpdateReport`）
- `data-testid="report-viewer"`

#### 新增 8：`src/components/features/reports/ReportVersionHistory.tsx`
- Dialog 组件：列出 report_versions DESC
- 每行：时间 + reason + 内容预览（前 200 字）
- 「恢复此版本」按钮 → 调 `useRestoreReportVersion` → 弹 toast
- `data-testid="report-version-history"`

#### 新增 9：`src/components/features/reports/TemplateManagerTab.tsx`
- 「模板管理」独立 Tab
- 三种模板（weekly / monthly / yearly）+ adhoc
- 每个模板：Textarea + 「保存到 settings」+ 「恢复默认」
- 模板来源：默认用 `src-tauri/templates/*.md` 嵌入的字符串；用户改 → 写 `settings.report_templates`
- `data-testid="template-manager"`

#### 修改 10：[src/components/features/reports/ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx)
- **降级为「新建报告向导」**：仅用于创建（不用于编辑已存在报告）
- 不再显示占位符面板（移到 TemplateManagerTab 内）
- 移入 Reports.tsx 顶部「+ 新建报告」弹窗

#### 修改 11：[src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts)
- 新增 `defaultTemplates: { weekly, monthly, yearly, adhoc }` 导出（从 settings 读取或 fallback 硬编码）
- 保留 renderTemplate / extractPlaceholderKeys / shift* / options / aggregateToValues

### 5.3 T-1029 测试（~18 个新测试）

```typescript
// ProjectScopePicker (3)
- 渲染「全部项目」/「具体项目」/「收件箱」
- onChange 回调 project_id = null
- onChange 回调具体项目 id

// ReportHistoryPanel (6)
- 渲染搜索框 + 报告列表
- 搜索按 title 过滤
- 类型过滤
- 状态过滤
- 点击 → onSelect
- 空数据显示 Empty 组件

// ReportViewer (5)
- 默认显示预览模式
- 切换到编辑模式 → Textarea 出现
- 编辑后 2s 自动保存
- 切换回预览模式 → 显示最新内容
- 「历史」按钮打开 ReportVersionHistory

// ReportVersionHistory (3)
- 列出版本 DESC
- 点击「恢复」→ 调 mutation
- 恢复后 toast 成功

// Reports.tsx 集成 (1)
- 完整路径：ProjectScopePicker 改 → ReportHistoryPanel 列 → 点击 → ReportViewer 渲染
```

### 5.4 T-1029 验证

- `pnpm tsc -b` → 0 错误
- `pnpm test:run` → **469 通过**（451 + 18 新增）
- `pnpm build` → 成功
- `pnpm tauri build` → 成功生成 `Vada_2.5.0_x64-setup.exe`
- 手动验证 `pnpm tauri dev`：生成报告 → 看 .md 落盘 → 编辑 → auto-save 触发 → 刷新页面 → 内容持久化

---

## 六、Assumptions & Decisions

### 假设
- **A-1**：报告根目录 `data_dir` 取自 settings.data_dir（无则 `app_local_data_dir`），与项目子目录一致
- **A-2**：项目文件夹结构已有 `周报/月报/复盘/`，缺 `年报/临时/`，**T-1028 不强制创建**，按需创建
- **A-3**：T-1028 迁移逻辑用「先写 .md 到磁盘，再重建 DB」两步式
- **A-4**：N=20 版本上限（超出裁剪最旧）。可在 settings 后续扩展

### 决策
- **D-108**：`content_md` 字段**完全移除**（不留 cache 副本），列表性能靠 `file_size` 缓存
- **D-109**：项目范围**默认「全部项目」**（`project_id = null`）；UI 用 Select 不是 4 档 Tab
- **D-110**：报告**默认 Markdown 预览**模式（不是编辑）；用户主动切到编辑
- **D-111**：自动保存用 **2s 防抖**（编辑停顿 2s 触发写盘）
- **D-112**：版本历史**最大 20 条**（FIFO 裁剪）；UI 显示「查看历史」按钮
- **D-113**：sonner toast 用 `richColors` + `position="top-right"`
- **D-114**：文件命名：`${period_start}_${报告类型}_${项目名 or 全局}.md`（例：`2026-07-06_周报_海绵城市.md`）
- **D-115**：删除报告 → 同步删除 .md 文件（不可恢复，但有软删归档备选）
- **D-116**：模板存储走 `settings.report_templates`（已有字段，不增列）

### 不做（Out of Scope）
- ❌ 远程同步 / 云端备份
- ❌ 多用户协作 / 评论
- ❌ PDF / Word 导出（v2.6 再做）
- ❌ 报告定时自动生成（v2.6 + scheduler）
- ❌ 全文搜索（FTS 索引跨 .md 文件）
- ❌ 报告合并（多周合并为月度）
- ❌ 模板版本控制

---

## 七、Verification Steps

### 7.1 T-1028 后端
```bash
cd d:\Code\Rust\Vada\src-tauri
cargo check                              # 0 错误
cargo test --lib                         # 152 通过
cargo clippy --lib                       # 0 警告
```

### 7.2 T-1029 前端
```bash
cd d:\Code\Rust\Vada
pnpm tsc -b                              # 0 错误
pnpm test:run                            # 469 通过
pnpm build                               # 成功
```

### 7.3 完整应用
```bash
cd d:\Code\Rust\Vada
pnpm tauri build                         # 成功生成 Vada_2.5.0_x64-setup.exe
```

### 7.4 手动验收（`pnpm tauri dev` 跑 10 步）
1. 点「报告」→ 进入新 UI（顶部 ProjectScopePicker = 全部项目）
2. 切到「具体项目」→ 下拉列项目
3. 选「海绵城市」→ 顶部「+ 新建报告」→ 周报 → AI 自动生成 → toast「已生成」
4. 看 `D:\海绵城市\周报\` → .md 文件存在
5. 刷新页面 → 历史列表第一行就是刚才的报告
6. 点报告 → ReportViewer **默认预览模式** → 看渲染好的 Markdown
7. 点「编辑」→ 改几行 → 停 2s → toast「已自动保存」
8. 切回「预览」→ 看新内容
9. 点「历史」→ 弹版本列表（至少 2 条：initial + edit）
10. 点「恢复」最早版本 → toast「已恢复」→ 预览显示旧内容

---

## 八、Risk & Mitigation

| 风险 | 影响 | 缓解 |
|------|------|------|
| 迁移丢失老 content_md | 不可逆数据丢失 | 迁移前先用脚本把所有 content_md 写 .md 到 `${data_dir}/reports/legacy_xxx.md`，DB 同步记录 file_path |
| 写 .md 失败（权限/磁盘满） | 报告不完整 | `report_render` 在 `fs::write` 失败时立即返回 `AppError::Io`，DB 不插入（事务回滚） |
| 删 .md 失败 | DB 与文件不同步 | 软删：DB DELETE 先成功，fs::remove_file 失败时记 warning（让用户后续清理） |
| sonner 与现有 dialog 冲突 | 重复弹窗 | 明确分工：dialog = 阻塞确认；toast = 异步通知 |
| 2s 防抖性能问题 | 编辑卡顿 | 用 lodash-es.debounce 或自实现（5 行代码） |
| 报告视图被 .md 注入 XSS | 安全 | 用 `<pre>` 原样显示（v1 简版）或 react-markdown 转义（v2 推荐） |

---

## 九、文件清单

### 后端 T-1028（8 个文件）
**修改 7**：
1. [src-tauri/src/db/entities/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/report.rs)
2. [src-tauri/src/db/entities/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/mod.rs)
3. [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs)
4. [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs)
5. [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs)
6. [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)
7. [src-tauri/src/db/migrations.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/migrations.rs)

**新增 1**：
1. `src-tauri/src/db/entities/report_version.rs`

### 前端 T-1029（12 个文件）
**修改 6**：
1. [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts)
2. [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts)
3. [src/App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx)
4. [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 整体重写
5. [src/components/features/reports/ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx)
6. [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts)

**新增 5**：
1. `src/components/features/reports/ProjectScopePicker.tsx`
2. `src/components/features/reports/ReportHistoryPanel.tsx`
3. `src/components/features/reports/ReportViewer.tsx`
4. `src/components/features/reports/ReportVersionHistory.tsx`
5. `src/components/features/reports/TemplateManagerTab.tsx`

**新增 1（依赖）**：
- `package.json` + `sonner`

**新增 6+（测试）**：
- 各组件 `__tests__/*.test.tsx` + 集成测试

---

## 十、Verification Summary

| 类别 | 目标 | 实际 | 状态 |
|------|------|------|------|
| 后端测试 | 152 | 待跑 | 待 |
| 前端测试 | 469 | 待跑 | 待 |
| 前端 tsc | 0 错误 | 待跑 | 待 |
| 前端 build | 成功 | 待跑 | 待 |
| tauri build | NSIS 安装包 | 待跑 | 待 |
| 迁移脚本 | 0007 升级成功 | 待跑 | 待 |
| 文档一致 | ChangeLog / TASKS / tauri.conf / Cargo 全 2.5.0 | 待补 | 待 |

---

**计划结束**。等待用户批准后进入 T-1028 实施。
