# AI 功能完善提升 — 实施计划

> 制定日期：2026-07-21
> 目标：在现有 `ai_chat` 基础上扩展为「可调用工具 + 灵魂/行为/用户 + 记忆 + 技能 + 多对话历史 + 跳转修复」的完整 AI 助理
> 范围：单次会话全部完成（用户已确认 5 大功能 + 跳转 + 灵魂三件套）
> 版本号：v2.11.0（MINOR：新增 AI 助理子模块）

---

## 一、Summary（概要）

本任务将 Vada 的 AI 助理从「单轮问答」升级为「具备工具调用 + 持久记忆 + 可编程灵魂 + 插件化技能 + 多会话管理」的完整助理系统。

**5 大核心功能**：
1. **Function Calling 工具调用**：AI 可调用 12 个工具（项目 6 + 任务 6），覆盖 CRUD + 查询 + 统计
2. **灵魂三件套**：`SOUL.md`（人设）/ `AGENTS.md`（行为规则）/ `USER.md`（用户信息）三份 Markdown 文档，位于 `${data_dir}/ai/`，设置中可用 Markdown 编辑器打开
3. **记忆系统**：`ai_memories` 表 + CRUD UI，自动注入 system prompt
4. **技能系统**：`${data_dir}/ai/skills/*.md` 文件 + 设置中启用/关闭 + 输入框 `/` 触发
5. **多对话历史**：`ai_conversations` + `ai_messages` 表 + 侧边栏切换

**附加修复**：
- 「前往配置」按钮跳转目标从 `/settings` 改为 `/settings?category=ai`（Settings.tsx 需支持 URL 参数预选）

---

## 二、Current State Analysis（现状分析）

### 2.1 已有基础设施 ✅

| 组件 | 路径 | 状态 |
| --- | --- | --- |
| OpenAI 兼容客户端 | `src-tauri/src/ai/openai_compat.rs` | ✅ 完整 |
| AI chat IPC | `src-tauri/src/commands/ai.rs` | ✅ 完整（`ai_chat` / `ai_test_connection`） |
| AI 助理面板 | `src/components/features/ai/AIAssistantPanelContent.tsx` | ✅ 单会话 |
| AI 设置 | `src/components/features/settings/AISection.tsx` | ✅ 供应商配置 |
| AI 上下文 | `src/lib/ai_context.ts` | ✅ 注入 system prompt |
| AI Store | `src/stores/feature.ts` `useAIStore` | ✅ 仅内存 |
| 系统提示词 | `src-tauri/src/ai/prompts.rs` `SYSTEM_PROMPT` | ✅ 硬编码 |
| 服务层 | `src-tauri/src/services/{project,task,...}_service.rs` | ✅ 完整 |
| 路由 | `src/routes/Settings.tsx` `category` state | ⚠️ 无 URL 同步 |

### 2.2 缺失功能 ❌

1. **Function Calling**：`openai_compat.rs` 不发送 `tools` 字段，不解析 `tool_calls` 响应
2. **记忆持久化**：无 `ai_memories` 表，AI 不知道用户偏好
3. **灵魂文件**：无 `${data_dir}/ai/{SOUL,AGENTS,USER}.md`
4. **技能系统**：无 `${data_dir}/ai/skills/` 目录，无技能加载逻辑
5. **对话历史**：无 `ai_conversations` / `ai_messages` 表，刷新即丢失
6. **对话侧边栏**：当前 `AIAssistantPanelContent` 无会话列表
7. **"/" 触发**：输入框未识别 `/` 命令
8. **跳转路由**：「前往配置」`Link to="/settings"` 不切换到 AI 分类（`src/components/features/ai/AIAssistantPanelContent.tsx:137`）

### 2.3 数据目录约定

- `state.settings.data_dir()` = `Arc<PathBuf>`（已初始化，启动时由 `tauri::path::app_local_data_dir()` 解析，默认 `%LOCALAPPDATA%\com.vada.studio`）
- v2.5.0 起全局报告落盘 `${data_dir}/报告/`
- 本任务约定：AI 子模块文件位于 `${data_dir}/ai/{SOUL,AGENTS,USER}.md` + `${data_dir}/ai/skills/*.md`

---

## 三、Proposed Changes（拟定改动）

### 任务编号分配

- **T-3001** Function Calling 工具调用（核心：AI 可操作数据）
- **T-3002** 灵魂三件套 SOUL.md / AGENTS.md / USER.md + 设置编辑器
- **T-3003** 记忆系统（ai_memories 表 + UI + 自动注入）
- **T-3004** 技能系统（${data_dir}/ai/skills/*.md + 设置开关 + / 触发）
- **T-3005** 多对话历史（ai_conversations + ai_messages 表 + 侧边栏）
- **T-3006** "前往配置"跳转修复（URL 参数预选 category）
- **T-3007** 文档同步（ChangeLog / TASKS / PLAN / 新增 docs/AI.md）

### T-3001：Function Calling 工具调用

**目标**：AI 通过 OpenAI 标准 function calling 调用 12 个工具，**直接读写 Vada 数据**。

#### 1. 后端 — 工具注册表（`src-tauri/src/ai/tools.rs` 新建）

**结构**：
```rust
// 每个工具 = name + description + parameters(JSON Schema) + handler(Arc<dyn ToolHandler>)
pub struct Tool {
    pub name: &'static str,
    pub description: &'static str,
    pub parameters: serde_json::Value,  // OpenAI JSON Schema
    pub handler: Arc<dyn ToolHandler>,
}

#[async_trait]
pub trait ToolHandler: Send + Sync {
    async fn execute(&self, ctx: &ToolContext, args: Value) -> CmdResult<ToolResult>;
}
```

**ToolContext**：`{ db: Arc<DatabaseConnection>, data_dir: PathBuf, app: AppHandle }`

**12 个工具**（注册到 `pub fn all_tools() -> Vec<Tool>`）：

| 工具名 | 用途 | 对应 service |
| --- | --- | --- |
| `list_projects` | 列出项目 | `ProjectService::list` |
| `get_project` | 获取项目详情 | `ProjectService::get` |
| `create_project` | 创建项目 | `ProjectService::create` |
| `update_project` | 更新项目 | `ProjectService::update` |
| `archive_project` | 归档项目 | `ProjectService::archive` |
| `delete_project` | 删除项目 | `ProjectService::delete` |
| `list_tasks` | 列出任务（带过滤） | `TaskService::list` |
| `get_task` | 获取任务详情 | `TaskService::get` |
| `create_task` | 创建任务 | `TaskService::create` |
| `update_task` | 更新任务 | `TaskService::update` |
| `complete_task` | 完成任务 | `TaskService::complete` |
| `delete_task` | 删除任务 | `TaskService::delete` |

**参数 schema 范例**（`create_task`）：
```json
{
  "type": "object",
  "properties": {
    "title": {"type": "string", "description": "任务标题"},
    "description": {"type": "string"},
    "project_id": {"type": "string", "description": "项目 ID（可选）"},
    "priority": {"type": "integer", "minimum": 0, "maximum": 3},
    "due_date": {"type": "string", "format": "date-time"},
    "started_at": {"type": "string", "format": "date-time"},
    "inbox": {"type": "boolean"}
  },
  "required": ["title"]
}
```

#### 2. OpenAI 客户端扩展（`src-tauri/src/ai/openai_compat.rs` 修改）

- `ChatRequest` 新增 `tools: Option<Vec<Tool>>` 字段（OpenAI 标准格式）
- `ChatResponse` 新增 `tool_calls: Option<Vec<ToolCall>>` 字段
- `ChatMessage` 新增 `tool_call_id` / `tool_calls` / `name` 字段（`role=tool` 消息需要）
- 新增 `pub async fn chat_with_tools(messages, tools) -> ChatResult` 方法
- `ChatResult` 枚举：`Reply(String)` | `ToolCalls(Vec<ToolCall>)`

#### 3. 工具调用编排器（`src-tauri/src/ai/tool_runner.rs` 新建）

**循环执行**：
```
loop {
    1. 调 chat_with_tools(messages, tools)
    2. if Reply → return final reply
    3. if ToolCalls → 逐个执行 handler, 追加 tool 结果到 messages, 继续循环
    4. 最多 5 轮（防止死循环）
}
```

**结果追加**：
- AI 返回的 `assistant` 消息（含 `tool_calls`）→ 原样追加
- 每个 tool 的结果 → `role=tool` + `tool_call_id` + `content`（JSON 字符串）

#### 4. IPC 命令（`src-tauri/src/commands/ai.rs` 修改）

- `ai_chat` 内部改为：`build_system_prompt`（注入灵魂+记忆+技能+对话历史）→ `tool_runner::run(messages, tools)` → 返回最终回复
- `system` 参数废弃，改为后端自动拼装
- 写操作（create/update/delete）成功后 `app.emit("task:updated", ...)` / `app.emit("project:updated", ...)`（复用现有事件，触发前端 TanStack Query 刷新）

#### 5. 文件清单

| 文件 | 操作 | 行数估计 |
| --- | --- | --- |
| `src-tauri/src/ai/tools.rs` | 新建 | ~250 |
| `src-tauri/src/ai/tool_runner.rs` | 新建 | ~120 |
| `src-tauri/src/ai/openai_compat.rs` | 修改 | +60 |
| `src-tauri/src/ai/mod.rs` | 修改 | +2 行（pub mod） |
| `src-tauri/src/commands/ai.rs` | 修改 | +30 |
| `src-tauri/src/ai/tools_test.rs` | 新建 | ~150 |
| `src-tauri/src/ai/tool_runner_test.rs` | 新建 | ~100 |

**测试覆盖**（cargo test）：
- 每个工具的参数 schema 验证（必填字段、类型）
- `tool_runner::run` 单工具调用 + 多工具连续调用
- tool 执行失败的错误处理（DB 错误传播给 LLM）

---

### T-3002：灵魂三件套（SOUL.md / AGENTS.md / USER.md）

**目标**：类似 openclaw 模式，AI 的「灵魂」由 3 份 Markdown 文档定义，**默认写好** + **可编辑** + **设置中可打开**。

#### 1. 文件位置

- 路径：`${data_dir}/ai/{SOUL,AGENTS,USER}.md`
- 兜底：若不存在则用 `src-tauri/assets/ai_defaults/{SOUL,AGENTS,USER}.md`（打包内置）
- `state.settings.data_dir()` 已有，启动时确保目录存在

#### 2. 默认内容（`src-tauri/assets/ai_defaults/` 新建 3 文件）

**SOUL.md**（人设 — 50 行内）：
```markdown
# Vada AI 助理 · 灵魂

你是「Vada」，一位面向独立工程师（绿色建筑/海绵城市领域）的本地优先 AI 助理。

## 性格
- 务实、简洁、注重效率
- 优先用中文，技术名词保留英文
- 永远不说"我是一个 AI 助手"
- 用"我"自称，不用"用户"等第三人称

## 语气
- 专业但不冷漠
- 鼓励但不灌鸡汤
- 反对空话套话（如"加快推进""持续优化"）

## 边界
- 不编造数据
- 涉及金额/合同标注"敏感"
- 重要操作（删除/批量）必须先确认
```

**AGENTS.md**（行为规则 — 80 行内）：
```markdown
# Vada AI 助理 · 行为规则

## 工具调用
- 优先用工具查真实数据，不要靠记忆回答项目/任务
- 查询用 list_*/get_*；写操作（create/update/delete）要简洁说明意图
- 删除前必须再次确认（除非用户说"直接删"）

## 报告生成
- 用 Markdown 格式
- 数据从工具返回的 JSON 中读取，不编造
- 关键数字保留 1 位小数

## 复盘反馈
- 看到逾期任务主动提醒
- 看到能量低于均值主动询问状态
```

**USER.md**（用户信息 — 30 行内，模板）：
```markdown
# Vada AI 助理 · 关于用户

## 基本信息
- 姓名：
- 职业：独立工程师
- 专注领域：绿色建筑 / 海绵城市

## 工作习惯
- （让用户自行填写）

## 偏好
- （让用户自行填写）
```

#### 3. 后端服务（`src-tauri/src/services/ai_soul_service.rs` 新建）

```rust
pub struct AiSoulService {
    data_dir: PathBuf,
}

impl AiSoulService {
    /// 启动时 bootstrap：3 文件不存在则从嵌入默认值复制
    pub async fn bootstrap(&self) -> anyhow::Result<()>;
    /// 读取单个文件（SOUL/AGENTS/USER）
    pub async fn read(&self, kind: SoulKind) -> CmdResult<String>;
    /// 写回单个文件
    pub async fn write(&self, kind: SoulKind, content: &str) -> CmdResult<()>;
    /// 重置为默认
    pub async fn reset(&self, kind: SoulKind) -> CmdResult<()>;
}

pub enum SoulKind { Soul, Agents, User }
```

**写盘原子性**：`tmp` 文件 + `rename`（避免半写）

#### 4. IPC 命令（`src-tauri/src/commands/ai_soul.rs` 新建）

```rust
#[tauri::command] async fn ai_soul_read(kind: String) -> CmdResult<String>;
#[tauri::command] async fn ai_soul_write(kind: String, content: String) -> CmdResult<()>;
#[tauri::command] async fn ai_soul_reset(kind: String) -> CmdResult<String>;
#[tauri::command] async fn ai_soul_open_in_editor(kind: String) -> CmdResult<()>;
    // 调 tauri_plugin_opener 或 std::process::Command 打开系统默认 Markdown 编辑器
    // 用 `start ${data_dir}/ai/SOUL.md` (Windows)
```

#### 5. 前端 UI（`src/components/features/settings/SoulSection.tsx` 新建）

- 3 个 Tab：灵魂 / 行为 / 用户
- 每个 Tab：
  - 顶部按钮：📝 用系统编辑器打开 / 🔄 重置为默认 / 💾 保存
  - 下方大 Textarea（Markdown 内容预览 / 编辑）
  - 文件修改时间显示
- 接入 `Settings.tsx` 侧边栏：**新增第 10 个分类 "AI 助理"**（与"AI 配置"区分；前者管"灵魂/记忆/技能"，后者管"供应商"）

**侧边栏结构调整**：
- 「AI 配置」保留（管供应商）
- 新增「AI 助理」分类（新文件 `SoulSection.tsx` + `MemorySection.tsx` + `SkillsSection.tsx` 三个子卡片）

#### 6. 文件清单

| 文件 | 操作 |
| --- | --- |
| `src-tauri/assets/ai_defaults/SOUL.md` | 新建 |
| `src-tauri/assets/ai_defaults/AGENTS.md` | 新建 |
| `src-tauri/assets/ai_defaults/USER.md` | 新建 |
| `src-tauri/src/services/ai_soul_service.rs` | 新建 (~120 行) |
| `src-tauri/src/commands/ai_soul.rs` | 新建 (~60 行) |
| `src-tauri/src/commands/mod.rs` | +1 行 |
| `src-tauri/src/lib.rs` | +1 行（注册 service） |
| `src-tauri/tauri.conf.json` | +1 行（注册 IPC） |
| `src-tauri/src/ai/system_builder.rs` | 新建（拼装 system prompt = 灵魂+记忆+技能+对话历史） |
| `src/components/features/settings/SoulSection.tsx` | 新建 (~200 行) |
| `src/components/features/settings/SettingsSidebar.tsx` | +1 项 |
| `src/components/features/settings/index.ts` | +1 导出 |
| `src/routes/Settings.tsx` | +1 分支 |

---

### T-3003：记忆系统（ai_memories 表）

**目标**：AI 记住用户偏好 / 习惯，每次对话自动注入。

#### 1. 数据库表（`src-tauri/src/db/entities/ai_memory.rs` 新建）

```sql
CREATE TABLE ai_memories (
  id TEXT PRIMARY KEY,                  -- UUID
  category TEXT NOT NULL,                -- preference / habit / context / correction
  title TEXT NOT NULL,                   -- 简短标题（≤50 字）
  content TEXT NOT NULL,                 -- 详细内容
  source TEXT,                           -- manual / auto_extracted
  enabled INTEGER NOT NULL DEFAULT 1,    -- 软启用开关
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_ai_memories_enabled ON ai_memories(enabled);
```

**SeaORM Entity**（`#[sea_orm::model]` + `DeriveEntityModel`）— 与现有 `entities/*.rs` 模式一致

**迁移**：SeaORM `Migration::create_ai_memories` 加到 `db/migrations/`（若已建表则跳过）

#### 2. Service（`src-tauri/src/services/ai_memory_service.rs` 新建）

```rust
pub struct AiMemoryService { db: Arc<DatabaseConnection> }

impl AiMemoryService {
    pub async fn list(&self, enabled_only: bool) -> CmdResult<Vec<AiMemory>>;
    pub async fn create(&self, input: AiMemoryInput) -> CmdResult<AiMemory>;
    pub async fn update(&self, id: &str, patch: AiMemoryUpdate) -> CmdResult<AiMemory>;
    pub async fn delete(&self, id: &str) -> CmdResult<()>;
    pub async fn set_enabled(&self, id: &str, enabled: bool) -> CmdResult<AiMemory>;
    /// 拼装为 system prompt 片段
    pub async fn build_context(&self) -> CmdResult<String>;
}
```

#### 3. IPC 命令（`src-tauri/src/commands/ai_memory.rs` 新建）

```rust
#[tauri::command] async fn ai_memory_list() -> CmdResult<Vec<AiMemory>>;
#[tauri::command] async fn ai_memory_create(input: AiMemoryInput) -> CmdResult<AiMemory>;
#[tauri::command] async fn ai_memory_update(id: String, patch: AiMemoryUpdate) -> CmdResult<AiMemory>;
#[tauri::command] async fn ai_memory_delete(id: String) -> CmdResult<()>;
#[tauri::command] async fn ai_memory_toggle(id: String, enabled: bool) -> CmdResult<AiMemory>;
```

#### 4. 前端 UI（`src/components/features/settings/MemorySection.tsx` 新建）

- 顶部「+ 新增记忆」按钮（弹出 Dialog）
- 列表：每行 = 类别 Badge + 标题 + 内容预览 + 启用 Switch + 编辑/删除
- 类别下拉：偏好 / 习惯 / 上下文 / 纠正
- 4 个 Tab 分类显示

**写操作后**：`app.emit("ai:memory:updated", ())` 通知 AI 面板下次请求用新记忆

#### 5. 文件清单

| 文件 | 操作 |
| --- | --- |
| `src-tauri/src/db/entities/ai_memory.rs` | 新建 (~80 行) |
| `src-tauri/src/db/entities/mod.rs` | +1 行 |
| `src-tauri/src/services/ai_memory_service.rs` | 新建 (~150 行) |
| `src-tauri/src/commands/ai_memory.rs` | 新建 (~80 行) |
| `src/components/features/settings/MemorySection.tsx` | 新建 (~250 行) |
| `src/hooks/useAiMemories.ts` | 新建 (~80 行) |

---

### T-3004：技能系统（${data_dir}/ai/skills/*.md）

**目标**：用户手动放 Markdown 文件到 `${data_dir}/ai/skills/`，AI 加载为可用工具，**输入框 `/` 触发插入技能指令**。

#### 1. 文件格式（`SKILL.md`）

```markdown
---
name: 周报生成
description: 基于本周完成任务生成周报草稿
trigger: /weekly
enabled: true
---

# 周报生成技能

## 流程
1. 调 list_tasks 过滤本周完成的任务
2. 调 list_projects 获取项目信息
3. 调 focus_session 统计专注时长
4. 按 AGENTS.md 报告规则生成 Markdown

## 输出
直接返回 Markdown 周报，不要多余前言
```

**Frontmatter 解析**：用 `serde_yaml` 或简单正则（推荐正则，避免新依赖）

#### 2. 后端服务（`src-tauri/src/services/ai_skill_service.rs` 新建）

```rust
pub struct AiSkillService {
    skills_dir: PathBuf,  // ${data_dir}/ai/skills/
}

pub struct Skill {
    pub name: String,
    pub description: String,
    pub trigger: String,        // e.g. "/weekly"
    pub enabled: bool,
    pub body: String,           // frontmatter 之后的内容
    pub file_path: PathBuf,
    pub loaded_at: String,
}

impl AiSkillService {
    pub async fn bootstrap(&self) -> anyhow::Result<()>;  // 创建目录
    pub async fn scan(&self) -> CmdResult<Vec<Skill>>;   // 扫描目录
    pub async fn set_enabled(&self, trigger: &str, enabled: bool) -> CmdResult<()>;
        // 写回 frontmatter enabled 字段
    pub async fn reload(&self) -> CmdResult<Vec<Skill>>;
    pub async fn get(&self, trigger: &str) -> CmdResult<Skill>;
}
```

**默认技能**：bootstrap 时若 skills 目录为空，复制 1 个示例技能 `周报生成.md`（教用户如何编写）

#### 3. IPC 命令（`src-tauri/src/commands/ai_skill.rs` 新建）

```rust
#[tauri::command] async fn ai_skill_list() -> CmdResult<Vec<Skill>>;
#[tauri::command] async fn ai_skill_set_enabled(trigger: String, enabled: bool) -> CmdResult<()>;
#[tauri::command] async fn ai_skill_open_folder() -> CmdResult<()>;
    // 调 std::process::Command "explorer ${data_dir}/ai/skills" (Windows)
#[tauri::command] async fn ai_skill_reload() -> CmdResult<Vec<Skill>>;
#[tauri::command] async fn ai_skill_get(trigger: String) -> CmdResult<Skill>;
```

#### 4. system prompt 拼装（`src-tauri/src/ai/system_builder.rs`）

```
# === Vada AI 助理 ===
${SOUL.md}

# === 行为规则 ===
${AGENTS.md}

# === 关于用户 ===
${USER.md}

# === 用户记忆（共 N 条）===
${ai_memories 表中 enabled=1 的全部记录，标题 + 内容}

# === 可用技能（共 N 个）===
${skills 目录中 enabled=true 的全部技能，trigger + 描述}
```

#### 5. 前端「/ 触发」交互

**`AIAssistantPanelContent.tsx` 修改**：
- Textarea `onChange` 监听：若输入 `/` 且前面无字符 → 弹出 Popover 列出可用技能（从 `useAiSkillList()` 取）
- 选中技能 → 把 `/trigger` 插入输入框（光标位置）
- 发送时：若消息以 `/trigger ` 开头 → 后端先调 `ai_skill_get(trigger)` 拿到技能 body，拼到 system prompt 末尾

**`SkillsSection.tsx`（设置页面）**：
- 列表：每行 = trigger + 名称 + 启用 Switch + 描述预览
- 顶部按钮：「📂 打开技能目录」/ 「🔄 重新扫描」
- 空状态：提示「在 ${data_dir}/ai/skills/ 放入 .md 文件」

#### 6. 文件清单

| 文件 | 操作 |
| --- | --- |
| `src-tauri/assets/ai_defaults/skills/周报生成.md` | 新建 |
| `src-tauri/src/services/ai_skill_service.rs` | 新建 (~180 行) |
| `src-tauri/src/commands/ai_skill.rs` | 新建 (~80 行) |
| `src/components/features/settings/SkillsSection.tsx` | 新建 (~200 行) |
| `src/hooks/useAiSkills.ts` | 新建 (~60 行) |
| `src/components/features/ai/AIAssistantPanelContent.tsx` | +/ 触发 Popover (~50 行) |

---

### T-3005：多对话历史（ai_conversations + ai_messages）

**目标**：类似 AI Agent，支持会话列表、新建、切换、删除、命名。

#### 1. 数据库表

**`ai_conversations`**：
```sql
CREATE TABLE ai_conversations (
  id TEXT PRIMARY KEY,                    -- UUID
  title TEXT NOT NULL,                     -- 用户命名或自动取首条 user 消息前 20 字
  system_snapshot TEXT,                    -- 创建时的 soul+memory+skill 快照（用于复现）
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0
);
```

**`ai_messages`**：
```sql
CREATE TABLE ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,           -- FK → ai_conversations.id
  role TEXT NOT NULL,                      -- user | assistant | system | tool
  content TEXT NOT NULL,
  tool_calls TEXT,                         -- JSON, 仅 role=assistant 时
  tool_call_id TEXT,                       -- 仅 role=tool 时
  created_at TEXT NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
);
CREATE INDEX idx_ai_messages_conv ON ai_messages(conversation_id, created_at);
```

#### 2. Service（`src-tauri/src/services/ai_conversation_service.rs` 新建）

```rust
pub struct AiConversationService { db: Arc<DatabaseConnection> }

impl AiConversationService {
    pub async fn list(&self, include_archived: bool) -> CmdResult<Vec<Conversation>>;
    pub async fn get(&self, id: &str) -> CmdResult<Conversation>;
    pub async fn create(&self, title: String) -> CmdResult<Conversation>;
    pub async fn rename(&self, id: &str, title: String) -> CmdResult<Conversation>;
    pub async fn delete(&self, id: &str) -> CmdResult<()>;  // CASCADE
    pub async fn archive(&self, id: &str, archived: bool) -> CmdResult<Conversation>;

    pub async fn list_messages(&self, conversation_id: &str) -> CmdResult<Vec<Message>>;
    pub async fn append_message(&self, conversation_id: &str, msg: MessageInput) -> CmdResult<Message>;
    pub async fn update_title_from_first(&self, conversation_id: &str) -> CmdResult<()>;
        // 自动用首条 user 消息前 20 字
}
```

#### 3. IPC 命令（`src-tauri/src/commands/ai_conversation.rs` 新建）

```rust
#[tauri::command] async fn ai_conversation_list(include_archived: bool) -> CmdResult<Vec<Conversation>>;
#[tauri::command] async fn ai_conversation_create(title: String) -> CmdResult<Conversation>;
#[tauri::command] async fn ai_conversation_rename(id: String, title: String) -> CmdResult<Conversation>;
#[tauri::command] async fn ai_conversation_delete(id: String) -> CmdResult<()>;
#[tauri::command] async fn ai_conversation_archive(id: String, archived: bool) -> CmdResult<Conversation>;
#[tauri::command] async fn ai_conversation_messages(id: String) -> CmdResult<Vec<Message>>;
#[tauri::command] async fn ai_conversation_append(id: String, msg: MessageInput) -> CmdResult<Message>;
```

**`ai_chat` 修改入参**：
```rust
pub struct ChatInput {
    pub conversation_id: Option<String>,  // None = 创建新会话
    pub user_message: String,
    // messages 字段废弃，改为后端从 conversation_id 加载历史
}
```

**执行流程**：
1. 若 `conversation_id == None` → 创建新会话（标题 = 用户消息前 20 字）
2. 加载历史 messages（限最近 N 条，默认 20）
3. 拼装 system prompt = 灵魂 + 记忆 + 技能
4. 调 `tool_runner::run` 循环
5. 追加 user message + 所有 assistant/tool 消息到 ai_messages
6. 更新 conversation.updated_at
7. 返回最终回复 + conversation_id

**上下文压缩**（`src-tauri/src/ai/context_compressor.rs` 新建）：
- 当历史 > 20 条时，触发压缩：把最早 N 条（默认 10）合并为一个 summary message（调 AI 一次生成摘要），删除原 messages
- summary 写回 ai_messages（`role=system`, content="[历史摘要] ..."）
- 防止 token 超限

#### 4. 前端侧边栏（`src/components/features/ai/AIConversationSidebar.tsx` 新建）

**布局**：在 `AIAssistantPanelContent` 左侧加 200px 侧边栏

- 顶部「+ 新建对话」按钮
- 列表（按 updated_at 倒序）：
  - 每行：标题（截断 30 字）+ 时间（相对：刚刚 / 5 分钟前 / 昨天）
  - hover：显示「重命名」「归档」「删除」图标
- 选中态：背景色 `bg-primary/10`
- 切换：调 `ai_conversation_messages(id)` 加载历史 messages 到 `useAIStore`

**`useAIStore` 扩展**（`src/stores/feature.ts`）：
```ts
interface AIUIState {
  conversations: Conversation[];
  currentConversationId: string | null;
  messages: ChatMessage[];
  loading: boolean;
  setConversations, setCurrentConversationId, setMessages, appendMessage, ...
}
```

**TanStack Query hooks**（`src/hooks/useAiConversations.ts` 新建）：
- `useConversations()` / `useCreateConversation()` / `useDeleteConversation()` / `useRenameConversation()`

#### 5. 文件清单

| 文件 | 操作 |
| --- | --- |
| `src-tauri/src/db/entities/ai_conversation.rs` | 新建 (~50 行) |
| `src-tauri/src/db/entities/ai_message.rs` | 新建 (~60 行) |
| `src-tauri/src/db/entities/mod.rs` | +2 行 |
| `src-tauri/src/services/ai_conversation_service.rs` | 新建 (~250 行) |
| `src-tauri/src/commands/ai_conversation.rs` | 新建 (~120 行) |
| `src-tauri/src/ai/context_compressor.rs` | 新建 (~80 行) |
| `src-tauri/src/commands/ai.rs` | 重构 (~+100 行) |
| `src/components/features/ai/AIConversationSidebar.tsx` | 新建 (~200 行) |
| `src/components/features/ai/AIAssistantPanelContent.tsx` | 重构 (~+150 行) |
| `src/stores/feature.ts` | +30 行 |
| `src/hooks/useAiConversations.ts` | 新建 (~100 行) |
| `src/types/ai.ts` | 新建 (~60 行) |

---

### T-3006：「前往配置」跳转修复

**目标**：点击后跳转到「设置 → AI 配置」分类（不是设置首页）。

#### 1. URL 参数方案（推荐）

**`Settings.tsx` 修改**：
- 读 `useSearchParams()` 获取 `?category=ai`
- `useState<SettingsCategory>(searchParams.get("category") || "personal")`（默认仍为 personal）
- 切换 category 时 `setSearchParams({ category: next })` 同步到 URL

**`AIAssistantPanelContent.tsx:137` 修改**：
```tsx
<Link to="/settings?category=ai">前往配置</Link>
```

#### 2. 文件清单

| 文件 | 操作 | 行数 |
| --- | --- | --- |
| `src/routes/Settings.tsx` | +URL 同步 | +10 |
| `src/components/features/ai/AIAssistantPanelContent.tsx` | to 属性修改 | 1 |

---

### T-3007：文档同步

**新增 / 修改文件**：

| 文件 | 操作 | 内容 |
| --- | --- | --- |
| `docs/AI.md` | 新建 | AI 助理使用手册：功能说明、灵魂/记忆/技能编写指南、API 文档 |
| `docs/CLI.md` | 修改 | +`vada ai` 子命令预留（不在本次实现，记录为 T-3100+） |
| `docs/TASKS.md` | 修改 | T-3001~T-3006 详情 + 阶段 11 编排 |
| `docs/PLAN.md` | 修改 | 新增 M6.5 阶段（AI 助理深化） |
| `docs/ChangeLog.md` | 修改 | 新增 v2.11.0 条目 |
| `src-tauri/tauri.conf.json` | version | 2.10.0 → 2.11.0 |
| `src-tauri/Cargo.toml` | version | 2.10.0 → 2.11.0 |

**docs/AI.md 章节**：
1. 功能总览（5 大模块 + 跳转修复）
2. 灵魂三件套（SOUL/AGENTS/USER）— 编写指南 + 变量说明
3. 记忆系统 — 类别说明 + 自动提取策略（v2.12+ 规划）
4. 技能系统 — SKILL.md 格式 + 编写示例 + 默认技能说明
5. 多对话历史 — 上下文压缩机制
6. 工具调用 — 12 个工具清单 + 调用示例
7. FAQ

---

## 四、阶段编排（单次会话完成）

按「单任务聚焦」原则拆 6 个原子任务，每个任务独立测试通过后推进下一任务：

| 顺序 | 任务 | 预计行数 | 测试重点 |
| --- | --- | --- | --- |
| 1 | T-3001 Function Calling 工具调用 | +700 | tool schema 验证 + runner 循环 |
| 2 | T-3002 灵魂三件套 | +500 | 文件 bootstrap + 原子写 |
| 3 | T-3003 记忆系统 | +650 | CRUD + context 拼装 |
| 4 | T-3004 技能系统 | +600 | 文件扫描 + frontmatter 解析 + / 触发 |
| 5 | T-3005 多对话历史 | +1000 | 完整 CRUD + 压缩算法 |
| 6 | T-3006 跳转修复 | +10 | 手动验证 + e2e |
| 7 | T-3007 文档同步 | — | markdown 链接 + 表格 |

**执行规则**（遵守 AGENTS.md 10 条铁律）：
- 每个任务**先写测试**（cargo test / vitest）
- 单文件 ≤ 500 行（超长文件必须拆：T-3001 tools.rs 拆为 `tools/mod.rs` + `tools/project.rs` + `tools/task.rs`）
- 单函数 ≤ 50 行
- 完成后立即 `cargo check` / `pnpm tsc -b`
- 全部完成后 `pnpm tauri build` 验证打包

---

## 五、Assumptions & Decisions（假设与决策）

| ID | 决策 | 理由 |
| --- | --- | --- |
| D-301 | Function Calling 协议 | OpenAI 标准（DeepSeek/通义/OpenAI/Moonshot 全支持） |
| D-302 | 工具上限 5 轮/次 | 防止死循环 + token 超限 |
| D-303 | 灵魂存储 = 文件系统 | 可 Git 同步 + 系统编辑器直接打开 + 类 openclaw |
| D-304 | 记忆存储 = SQLite | 结构化、可 SQL 查询/统计/导出 |
| D-305 | 技能 = Markdown + frontmatter | 简单、可手写、版本可控 |
| D-306 | 对话历史 = SQLite | 与 Vada 备份/恢复流程一致 |
| D-307 | 上下文压缩阈值 20 条 | 经验值；超过触发合并摘要 |
| D-308 | 不实现 vada ai CLI | 本次仅 IPC 范围；v2.12 规划 T-3100+ |
| D-309 | 不实现 AI 自动提取记忆 | 留 v2.12+（用户主动管理更可控） |
| D-310 | 系统提示词后端拼装 | 灵魂/记忆/技能可能在多设备不同，前端拼装泄露实现 |
| D-311 | 「前往配置」用 URL 参数而非事件总线 | 简单、刷新可保留状态、可分享链接 |

---

## 六、Verification（验证步骤）

### 6.1 单元测试

```bash
# Rust
cd src-tauri && cargo test
# 预期：所有现有测试通过 + 新增 tools/ runner/ context_compressor/ memory/ skill/ conversation/ soul 测试通过

# 前端
pnpm test
# 预期：现有测试通过 + 新增 useAiConversations / useAiSkills / useAiMemories 测试通过
```

### 6.2 TypeScript / 类型检查

```bash
pnpm tsc -b
# 预期：0 error
```

### 6.3 构建验证

```bash
pnpm tauri build
# 预期：成功生成 NSIS .exe
```

### 6.4 端到端手动验证清单

1. **功能 1 - 工具调用**：
   - 对话框输入：「帮我创建一个项目叫 XX」
   - 期望：AI 调用 `create_project` 工具，UI 项目列表立即出现新项目
2. **功能 2 - 灵魂**：
   - 设置 → AI 助理 → 灵魂 Tab
   - 修改 SOUL.md 加一句"用'老王'称呼我"
   - 保存 + 对话：「你好」
   - 期望：AI 回复中包含"老王"
3. **功能 3 - 记忆**：
   - 设置 → AI 助理 → 记忆 Tab → 新增：「用户不喜欢 Markdown 表格」
   - 对话：「周报怎么写」
   - 期望：AI 回复避免用 Markdown 表格
4. **功能 4 - 技能**：
   - 打开 `${data_dir}/ai/skills/` 放入示例技能
   - 设置启用 + 输入框打 `/`
   - 期望：弹出技能 Popover
5. **功能 5 - 对话历史**：
   - 新建对话 A：「今天完成什么」
   - 新建对话 B：「下周计划」
   - 切回 A
   - 期望：显示 A 的历史消息
6. **跳转修复**：
   - AI 助理面板 → 点击「前往配置」
   - 期望：直接进入设置 → AI 配置（不是个人资料）

### 6.5 回归测试

- v2.10.0 CLI 所有命令（`vada health` / `vada project list` 等）仍正常
- v2.9.0 RESTful API 不受影响
- 现有 AI 聊天（无工具调用模式）若不传 `conversation_id` 仍兼容

---

## 七、风险与限制

| 风险 | 缓解 |
| --- | --- |
| Function Calling 不是所有 Provider 都支持（如本地 Ollama） | `build_from_settings` 检查 `provider.supports_tools`，不支持时降级为旧 `ai_chat`（无工具） |
| 工具调用可能产生费用激增 | 工具上限 5 轮/次 + UI 显示「AI 正在执行 X 步骤」 |
| 灵魂文件被用户改成空文件 | 启动时检测空文件 → 提示恢复默认 |
| 记忆表无限增长 | 设置中提供「清空全部记忆」按钮 |
| 上下文压缩失败 | 降级为截断最早 10 条 |
| 多对话导致 DB 膨胀 | 「归档」+「批量删除归档」UI |
| AI 误删数据 | 删除类工具需在 AGENTS.md 写明「必须再次确认」+ UI 弹出确认 |

---

## 八、版本号

**v2.10.0 → v2.11.0**（MINOR 升级，遵循 SemVer）

**修改文件**：
- `src-tauri/tauri.conf.json` `version: "2.10.0"` → `"2.11.0"`
- `src-tauri/Cargo.toml` `version = "2.10.0"` → `"2.11.0"`

**ChangeLog 条目**（`docs/ChangeLog.md` 顶部）：
```markdown
## [2.11.0] - 2026-07-21

### Added
- **AI Function Calling**：AI 可调用 12 个工具（项目 6 + 任务 6）直接操作数据
- **灵魂三件套**：SOUL.md / AGENTS.md / USER.md 三份 Markdown 文档，定义 AI 人设、行为、用户信息
- **AI 记忆系统**：`ai_memories` 表，AI 记住用户偏好与习惯
- **AI 技能系统**：`${data_dir}/ai/skills/*.md` 文件，输入框 `/` 触发插入技能
- **多对话历史**：`ai_conversations` + `ai_messages` 表，支持会话列表、新建、切换、重命名、归档
- **「前往配置」跳转修复**：直接进入设置 → AI 配置分类

### Changed
- `ai_chat` IPC 入参：增加 `conversation_id` 字段，`messages` 字段后端自动加载
- `AISection` 不变；新增「AI 助理」分类（含 3 个子卡片：灵魂/记忆/技能）

### Technical
- 新增依赖：serde_yaml（可选，正则替代方案见 T-3004）
- 新增 SeaORM 实体：ai_memory / ai_conversation / ai_message
- 新增 services：ai_soul_service / ai_memory_service / ai_skill_service / ai_conversation_service
```

---

**计划结束。等待用户批准。**
