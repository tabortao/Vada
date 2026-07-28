# Vada AI 助理使用文档（v2.11.0）

> 本文档介绍 Vada AI 助理的全部功能：工具调用、记忆、灵魂、技能、多对话历史。
> 适用版本：v2.11.0（2026-07-22）

---

## 一、概述

Vada AI 助理是本地优先的智能助手，遵循 4 条核心设计原则：

| 原则 | 含义 |
|------|------|
| **本地优先** | 默认关闭云端，记忆/灵魂/技能文件存于本地数据目录 |
| **可配置** | 灵魂、记忆、技能、工具调用全部可在设置中开关 |
| **可扩展** | 通过 Markdown 文件自定义灵魂与技能，无需重新编译 |
| **可审计** | 每次对话持久化到 SQLite，方便回看与导出 |

AI 助理由 4 大子系统组成：

1. **多对话历史**（T-3005）：每个会话独立存储，附上下文压缩
2. **长期记忆**（T-3003）：跨会话的偏好与习惯，自动注入 system prompt
3. **灵魂三件套**（T-3002）：SOUL.md / AGENTS.md / USER.md 3 份 Markdown 配置
4. **技能系统**（T-3004）：按 `/` 触发，技能为带 frontmatter 的 Markdown 文件
5. **工具调用**（T-3001）：12 个项目/任务 CRUD 工具，OpenAI Function Calling 协议

---

## 二、快速开始

### 2.1 启用 AI 助理

1. 打开「**设置 → AI 配置**」
2. 点击「**新增供应商**」，选择 OpenAI 兼容协议
3. 填入 API Base / API Key / 模型名（如 `gpt-4o-mini` / `deepseek-chat` / `ollama` 本地模型）
4. 点击「**设为激活**」
5. 打开「**AI 助理**」面板（侧边栏机器人图标）即可开始对话

### 2.2 第一次对话

- 输入消息回车发送，Shift+Enter 换行
- 左侧会话侧边栏：新建对话 / 查看历史 / 归档 / 删除
- 没有激活的供应商时会显示「前往配置」按钮，点击直达 AI 设置页

---

## 三、多对话历史（T-3005）

### 3.1 核心概念

| 术语 | 含义 |
|------|------|
| **会话（Conversation）** | 一次完整的对话，包含 N 条消息 |
| **消息（Message）** | 单条 user / assistant / system / tool 消息 |
| **系统快照** | 会话创建时的 system prompt 副本（首次 LLM 调用时回填） |

### 3.2 数据存储

数据库表：

- `ai_conversations`（会话表）：id / title / system_snapshot / provider / archived / created_at / updated_at
- `ai_messages`（消息表）：id / conversation_id / role / content / tool_calls / tool_call_id / skill_trigger / created_at
  - 外键 ON DELETE CASCADE：删除会话自动级联清理消息

存储路径：与主数据库同库（`%LOCALAPPDATA%\com.vada.studio\vada.db`），无需额外文件。

### 3.3 上下文自动压缩

**触发条件**：单会话消息数 > 20 条时，自动合并最早 10 条为 1 条 `[历史摘要]` system 消息。

**策略**（v2.11.0 实现本地摘要）：
- 抽取首条 user + 关键 assistant 回复
- 拼接为「[历史摘要] 之前讨论了：...」格式
- 摘要消息 role=system，AI 会自动识别为背景上下文

**调优参数**（[src-tauri/src/services/ai_conversation_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/ai_conversation_service.rs)）：

```rust
pub const COMPRESS_THRESHOLD: usize = 20;  // 触发阈值
pub const COMPRESS_BATCH: usize = 10;      // 合并的早期消息数
pub const MAX_HISTORY_MESSAGES: usize = 30; // 加载到 LLM 的最大历史数
```

**v2.12+ 规划**：摘要可改为调 LLM 生成更智能的总结（当前为本地拼接）。

### 3.4 IPC 命令清单

12 个 Tauri IPC 命令（[src-tauri/src/commands/ai_conversation.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai_conversation.rs)）：

```rust
ai_conversation_list          // 列出所有会话（含元信息）
ai_conversation_get           // 按 ID 查询
ai_conversation_create        // 新建会话
ai_conversation_rename        // 重命名
ai_conversation_archive       // 归档 / 取消归档
ai_conversation_delete        // 删除（级联）
ai_conversation_touch         // 刷新 updated_at
ai_conversation_messages      // 列出某会话消息
ai_conversation_append_message// 追加消息
ai_conversation_delete_message// 删除单条消息
ai_conversation_search        // 按 title 模糊搜索
ai_conversation_auto_title    // 自动从首条 user 消息生成标题
```

---

## 四、长期记忆（T-3003）

### 4.1 核心概念

| 概念 | 含义 |
|------|------|
| **记忆条目** | 一条 user 偏好 / 习惯 / 事实（key-value 结构） |
| **scope** | 作用域：`global`（全局） / `project:<id>`（项目级） / `tag:<id>`（标签级） |
| **use_count** | 命中次数（注入成功 +1），用于热门记忆排序 |

### 4.2 存储位置

数据库表 `ai_memories`（v2.11.0 T-3003 迁移）：

```sql
CREATE TABLE ai_memories (
    id TEXT PRIMARY KEY,
    key TEXT NOT NULL,        -- 唯一键（如 "user_color_scheme"）
    value TEXT NOT NULL,      -- 记忆内容
    scope TEXT NOT NULL DEFAULT 'global',
    use_count INTEGER NOT NULL DEFAULT 0,
    last_used_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(key, scope)
);
```

### 4.3 自动注入

每次 `ai_chat` 调用时，后端自动：

1. 查询 top 20 条记忆（按 `use_count` DESC + `last_used_at` DESC）
2. 拼装为 system prompt 片段：

   ```
   ## 关于用户（来自长期记忆）
   - 用户偏好浅色界面（use_count=15）
   - 用户每周一做周复盘（use_count=8）
   ...
   ```

3. 注入成功后调用 `bump_used(ids)` 累计 use_count

### 4.4 管理入口

设置 → AI 配置 → 记忆管理面板（[src/components/features/settings/MemorySection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/MemorySection.tsx)）：

- 列表：所有记忆条目（按 use_count 排序）
- 新增：手动添加 key/value
- 编辑：修改 value（保留 use_count）
- 删除：单条删除
- 导出：JSON 格式全量备份
- 导入：JSON 格式恢复

---

## 五、灵魂三件套（T-3002）

### 5.1 三份 Markdown 文件

| 文件 | 作用 | 默认内容 |
|------|------|----------|
| `SOUL.md` | 人设（性格 / 语气 / 边界） | 中文版「友好、简洁、不卑不亢」 |
| `AGENTS.md` | 行为规则（工具调用 / 报告生成 / 复盘） | 工具调用顺序、错误处理规范 |
| `USER.md` | 用户信息（基本信息 / 偏好 / 当前重点） | 模板：姓名、职业、当前重点 |

### 5.2 存储位置

`%LOCALAPPDATA%\com.vada.studio\ai\`（Windows）
`~/Library/Application Support/com.vada.studio/ai/`（macOS）
`~/.local/share/com.vada.studio/ai/`（Linux）

启动时若文件不存在，自动从 `src-tauri/assets/ai_defaults/` 复制默认值（`bootstrap` 机制）。

### 5.3 编辑方式

**方式 A：UI 编辑**（推荐）
- 设置 → AI 配置 → 灵魂管理 → 选择文件 → Markdown 编辑器
- 保存时原子写：先写 `.tmp` 再 `rename`，避免半写状态

**方式 B：手动编辑**
- 打开文件所在目录直接编辑
- 下次 AI 对话时自动加载（无需重启）

**方式 C：VS Code / 其他编辑器**
- 在外部编辑器修改保存后，AI 下次对话自动读取最新内容

### 5.4 拼装规则

`build_context()` 返回字符串格式：

```
# === 灵魂（SOUL）===
{soUL.md 内容}

# === 行为规则（AGENTS）===
{AGENTS.md 内容}

# === 关于用户（USER）===
{USER.md 内容}
```

任一文件读取失败时回退到默认值（保证 AI 始终有可用配置）。

---

## 六、技能系统（T-3004）

### 6.1 核心概念

| 概念 | 含义 |
|------|------|
| **技能** | 一段可被触发的提示词（带 frontmatter 的 Markdown） |
| **触发词** | `/` 开头的快捷命令（如 `/weekly` / `/risk`） |
| **frontmatter** | YAML 元信息（trigger / name / description / enabled） |

### 6.2 技能文件结构

技能存放目录：`%LOCALAPPDATA%\com.vada.studio\ai\skills\`

文件名即触发词（不带 `.md` 后缀），如 `weekly.md` 对应触发词 `/weekly`。

文件格式：

```markdown
---
trigger: /weekly
name: 周报生成
description: 生成本周周报草稿
enabled: true
---

你是一位专业的周报撰写助理。请根据用户当前的项目和任务数据...

## 输入数据

以下是用户本周的已完成任务 / 项目进度...

## 输出要求

1. 标题：YYYY年第WW周 工作周报
2. 章节：本周完成 / 下周计划 / 风险事项
3. 字数：800-1500 字
4. 风格：客观、专业、简洁
```

### 6.3 内置技能（v2.11.0 默认）

- `/weekly` 周报生成
- `/risk` 风险扫描
- `/polish` 文本润色
- `/summary` 内容摘要

### 6.4 自定义技能

1. 打开数据目录：`%LOCALAPPDATA%\com.vada.studio\ai\skills\`
2. 创建 `<trigger>.md` 文件（如 `custom.md`）
3. 编写 frontmatter + 正文
4. 重启 Vada 或点击设置中的「刷新技能列表」

### 6.5 启用 / 禁用

设置 → AI 配置 → 技能管理：

- 单个技能开关（修改 frontmatter 的 `enabled` 字段）
- 全局开关（v2.12+ 规划）
- 列表显示：触发词 / 名称 / 描述 / 状态

### 6.6 触发流程

用户在 AI 输入框输入 `/weekly`，按回车：

1. 前端识别 `/` 开头 → 显示技能下拉建议
2. 用户选择技能 → 自动填入触发词
3. 发送消息时，`skill_trigger: "/weekly"` 传给 `ai_chat`
4. 后端查找匹配技能 → 读取正文 → 拼到 system prompt
5. AI 收到增强后的 system prompt → 按技能要求生成内容

---

## 七、工具调用（T-3001）

### 7.1 12 个工具

| 工具名 | 作用 | 关键参数 |
|--------|------|----------|
| `list_projects` | 列出项目 | `include_archived` |
| `get_project` | 查询单个项目 | `project_id` |
| `create_project` | 创建项目 | `name`, `description` |
| `update_project` | 更新项目 | `project_id`, 字段 |
| `delete_project` | 删除项目 | `project_id` |
| `list_tasks` | 列出任务 | `project_id`, `status` |
| `get_task` | 查询单个任务 | `task_id` |
| `create_task` | 创建任务 | `title`, `project_id`, `status` |
| `update_task` | 更新任务 | `task_id`, 字段 |
| `complete_task` | 完成任务 | `task_id` |
| `delete_task` | 删除任务 | `task_id` |
| `list_tags` | 列出标签 | `root_only` |

### 7.2 调用协议

OpenAI Function Calling（[src-tauri/src/ai/openai_compat.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/openai_compat.rs)）：

```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "create_task",
        "description": "创建新任务",
        "parameters": {
          "type": "object",
          "properties": {
            "title": { "type": "string" },
            "project_id": { "type": "string" },
            "status": { "type": "string", "enum": ["todo", "in_progress", "done"] }
          },
          "required": ["title"]
        }
      }
    }
  ]
}
```

### 7.3 多轮调用机制

`tool_runner`（[src-tauri/src/ai/tool_runner.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tool_runner.rs)）支持多轮：

1. 第 1 轮：AI 决定调用 `create_task` → 后端执行 → 返回结果
2. 第 2 轮：AI 拿到结果后继续推理 → 可能再调用其他工具
3. …（最多 N 轮，默认 5）
4. 终止：AI 返回纯文本响应（无 tool_calls）

每次调用 AI 收到的 tool 响应都是结构化 JSON，AI 据此判断下一步。

---

## 八、隐私模式

设置 → AI 配置 → 隐私模式开关（v2.7.10 起 UI 已移除，DB 字段保留）：

- `ai_privacy_mode = true`：
  - 不调用 LLM
  - 直接返回提示「当前处于 AI 隐私模式」
  - 适用：不想让任何数据上云时
- `ai_privacy_mode = false`（默认）：正常调用

---

## 九、设置入口

设置 → AI 配置 包含 5 个 Tab：

1. **供应商管理**：新增 / 编辑 / 删除 / 激活
2. **记忆管理**：长期记忆 CRUD
3. **灵魂管理**：3 份 Markdown 文件编辑
4. **技能管理**：技能启用 / 禁用 / 浏览
5. **工具调试**：查看 12 个工具的 JSON Schema（[ai_tools_list](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai.rs)）

---

## 十、常见问题

**Q1：AI 没有响应？**

- 检查设置 → AI 配置是否已激活供应商
- 检查网络（若使用云端 API）
- 查看 `tracing` 日志：`RUST_LOG=info pnpm tauri dev`

**Q2：技能不生效？**

- 确认文件位于 `%LOCALAPPDATA%\com.vada.studio\ai\skills\`
- 确认 frontmatter `enabled: true`
- 确认触发词以 `/` 开头且唯一

**Q3：多对话历史如何删除？**

- 在 AI 助理面板左侧会话侧边栏，点击会话右侧的删除图标
- 或调用 `ai_conversation_delete` IPC 命令

**Q4：记忆条目可以导入导出吗？**

- 可以。设置 → AI 配置 → 记忆管理 → 导出 / 导入按钮
- 格式：JSON 数组，每项含 key / value / scope

**Q5：灵魂文件修改后多久生效？**

- 立即生效。下次 AI 对话时自动读取最新内容

**Q6：上下文压缩会不会丢失重要信息？**

- 压缩采用保守策略（合并最早 10 条），不删除关键 user/assistant 内容
- 详细任务数据可由 LLM 通过工具调用重新获取（list_tasks 等）

---

## 十一、版本演进

| 版本 | 变更 |
|------|------|
| v2.7.x | AI 接入骨架（OpenAI 兼容 + 助理面板） |
| v2.8.0 | AI 工具调用 12 个 + tool_runner |
| v2.9.0 | 风险扫描 / 周报自动生成 |
| v2.10.0 | vada-cli 独立运行 |
| **v2.11.0** | **多对话历史 + 长期记忆 + 灵魂三件套 + 技能系统** |
| **v2.26.0** | **流式输出（纯对话 + 工具 + reasoning 全流式 + 停止按钮）** |

---

## 十二、流式输出（v2.26.0 / T-3093）

> 适用版本：v2.26.0（2026-07-28）
> 关联决策：D-147

### 12.1 是什么

LLM 的每个 token（字符）一边生成一边显示给用户，而不是等 LLM 完整返回后一次性出现。类 ChatGPT / 豆包 / Claude.ai 的逐字输出体验。

### 12.2 覆盖范围

- **纯对话文本**：`text_delta` 事件 → 逐字符累加到 assistant 消息
- **工具调用**：
  - 参数累积：`tool_call_delta`（按 index 拼接 JSON 字符串）
  - 执行中：紧凑工具卡片显示 `Loader2` 旋转图标
  - 成功 / 失败：绿色 ✓ / 红色 ✗ 图标 + 耗时（ms）
- **推理内容（reasoning）**：DeepSeek R1 / o1 等支持 `reasoning_content` 的模型 → 默认折叠面板，点击展开

### 12.3 停止生成

流式过程中，发送按钮自动替换为红色「停止」按钮（`Square` 图标）。点击后：

1. 前端调 `ai_chat_cancel(conversationId)` IPC
2. 后端 `CancellationToken.cancel()` 触发协作式取消
3. 下一个 `is_cancelled()` 检查点返回 `Aborted` 事件
4. 前端 `abortStream()` action：保留已累积内容 + 状态置 `aborted`
5. 停止按钮恢复为发送按钮

**关键设计**：
- 不调 `reqwest::abort` 等强制中断（避免误判网络错误）
- 区分"用户主动取消"与"网络错误"两个语义
- 取消时 DB 不会写入半截消息（仅完整 `Done` 才持久化）

### 12.4 技术架构

```
[前端发送]
  └─ useChatStream.send(input)
       ├─ new Channel<AiStreamEvent>() + onmessage
       ├─ invoke("ai_chat_stream", { input, onEvent: channel })
       └─ fire-and-forget；Promise 由 channel 事件驱动

[后端处理]
  └─ commands::ai::ai_chat_stream
       ├─ 拼 system / 加载 history / 注入 soul+memory+skill
       ├─ 创建 CancellationToken, 注册到 AppState.active_ai_cancels
       ├─ on_event.send(Started{...})
       └─ tool_runner::run_stream(...)
             └─ for round in 1..=5:
                  ├─ client.chat_stream() → Stream<StreamDelta>
                  │    └─ 逐 chunk: reqwest::bytes_stream + parse_sse_chunk
                  ├─ 每 delta 调 on_event(RunnerEvent) → channel.send(AiStreamEvent)
                  ├─ finish_reason=tool_calls → 累积完整 args → execute_one_tool
                  └─ finish_reason=stop → 跳出循环
```

### 12.5 取消命令

- 命令名：`ai_chat_cancel`
- 参数：`{ conversationId: string }`
- 行为：从 `AppState.active_ai_cancels` 取出 `CancellationToken` → `token.cancel()` → 已注册的流式任务收到 `Aborted` 事件

### 12.6 流式事件清单

| 事件 | 含义 | UI 表现 |
|------|------|---------|
| `started` | 流式开始（含 conversationId / model / provider） | 启动 loading 状态 |
| `text_delta` | 主回复文本增量 | assistant 消息 content 累加 |
| `reasoning_delta` | 推理增量 | 折叠面板 content 累加 |
| `tool_call_delta` | 工具参数增量（按 index） | toolBlock 创建 / args 累加 |
| `tool_started` | 工具开始执行 | toolBlock status=running |
| `tool_finished` | 工具完成 | toolBlock status=success/failed + durationMs |
| `done` | 正常完成（含完整 ChatOutput） | 消息 streamState=idle + 自动 invalidate 查询 |
| `aborted` | 用户取消 | 消息 streamState=aborted（保留内容） |
| `error` | 错误（含 code） | 消息 streamState=error + lastStreamError 记录 |

### 12.7 Markdown 流式降级

为避免 marked + DOMPurify 在每 chunk 反复解析时卡顿：

- **流式时**：`Markdown` 组件用 `streaming=true` 走 `<pre>` 原样输出（0 解析开销）
- **流式结束**：自动切回 `streaming=false`，下个渲染周期按 content 重新 useMemo 解析为 HTML

### 12.8 兼容性

- **旧 `ai_chat` 同步命令保留**：任何外部调用方（自定义脚本 / 集成）不受影响
- **新 `ai_chat_stream` 是前端默认路径**：所有 AIAssistantPanelContent 内部调用
- **CLI / REST / MCP 路径不改造**：这些不直接调 `ai_chat`（D-147 决策）

### 12.9 性能特征

- 字符延迟：单 chunk 端到端 < 100ms（本地模型）/ < 500ms（云端 API）
- Markdown 解析：流式期间 0 解析 → CPU 占用接近 0
- 工具卡片状态：实时刷新（每 tool_started / tool_finished 触发一次 store update）
- 取消响应：从点击到 UI 静止 < 200ms

---

**最后更新**：2026-07-28（v2.26.0 · AI 助理流式输出 + 停止按钮）
