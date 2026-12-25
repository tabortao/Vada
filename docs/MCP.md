# Vada MCP 工具手册

> 适用版本：**Vada v2.13.3+**（v2.13.4 文档完善）
> 适用范围：Windows / macOS / Linux 桌面端
> 协议：[Model Context Protocol (MCP) 2025-03-26](https://modelcontextprotocol.io/) over **Streamable HTTP**
> 传输层：HTTP/1.1，JSON-RPC 2.0
>
> **为什么只有 MCP 路径需要 `get_current_time` 工具**（v2.13.4 原则 12）：
> - **CLI / RESTful API** 调用方是人/程序，**没有 LLM 时间幻觉**，时间由调用方构造，**不需要**此工具
> - **MCP** 调用方是 LLM，**有**时间幻觉，必须通过工具主动拉取服务端时间
> - 详细设计见 [`CLAUDE.md` 原则 11-12](../CLAUDE.md) / 本文档 [§4.2 反 LLM 时间幻觉：三层防御](#42-反-llm-时间幻觉三层防御v2133)

---

## 1. 概述

Vada 内置一个 MCP（Model Context Protocol）服务，让你最常用的桌面 AI 工具
（Claude Desktop、Cursor、Windsurf、Cherry Studio 等）能像调用本地工具一样
**读写 Vada 的项目 / 任务 / 标签 / 备注**——无需复制粘贴，所有上下文都留在模型里。

### 1.1 与 RESTful API 的关系

| 维度 | RESTful API | MCP 工具（v2.13.0+） |
| --- | --- | --- |
| 协议 | HTTP + JSON | JSON-RPC 2.0 over Streamable HTTP |
| 端口 | 1421 | **1421（与 RESTful 共用）** |
| 路径 | `/api/v1/*` | `/mcp` |
| 鉴权 | Bearer Token | **同一份 Bearer Token（共享）** |
| 客户端 | 自定义 HTTP 客户端 | 任意 MCP 兼容客户端 |
| 主要场景 | 脚本 / 自动化 | AI 对话中的工具调用 |

设计目标：**MCP 与 RESTful 共享端口 + 共享 Token**，不额外占用端口。
未来如果 MCP 客户端有更多需求，可在同一 axum Router 上扩展更多端点。

### 1.2 启用方式

1. 打开 Vada → 设置 → **API 接入**
2. 打开「启用 API 服务」开关（端口默认 `1421`）
3. 在「API Token」卡片中**生成至少一个 Token**（MCP 鉴权复用）
4. 切到设置 → **MCP 工具**（v2.13.0 新增）
5. 打开「启用 MCP 端点」开关
6. 如果要在浏览器 / 手机远程连接，额外打开「允许跨域连接 (CORS)」
7. 点击「立即重启」应用新配置

重启后，控制台会输出：

```
MCP 端点已挂载到 /mcp（与 RESTful API 共端口 1421）
```

### 1.3 端点 URL

```
http://127.0.0.1:1421/mcp
```

> **注意**：路径是 `/mcp`，不是 `/api/v1/mcp`。
> 健康检查（不走 JSON-RPC）使用 `GET /mcp/health`，可被监控 / 探活脚本使用。

### 1.4 鉴权

所有 `POST/GET/DELETE /mcp` 都需要 Bearer Token，**与 RESTful API 完全共享**：

```http
POST /mcp HTTP/1.1
Host: 127.0.0.1:1421
Authorization: Bearer vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
Content-Type: application/json
Accept: application/json
```

Token 启用 / 禁用 / 删除的操作步骤见 [`docs/API.md §2`](./API.md)。
新增 / 删除 / 禁用 Token 后**无需重启 MCP 服务**，鉴权层每次请求都重新读取设置。

---

## 2. 协议说明

MCP 在 v2.13.0 实现为 **JSON-RPC 2.0 over Streamable HTTP**（规范版本 `2025-03-26`）。

### 2.1 支持的方法

| 方法 | 方向 | 说明 |
| --- | --- | --- |
| `initialize` | 客户端→服务端 | 握手，返回 serverInfo + capabilities |
| `notifications/initialized` | 客户端→服务端 | 客户端确认握手完成（无返回） |
| `ping` | 客户端→服务端 | 健康检查（返回 `{}`） |
| `tools/list` | 客户端→服务端 | 列出 Vada 全部 17 个 AI 工具 |
| `tools/call` | 客户端→服务端 | 执行指定工具，参数以 MCP 标准格式 |

### 2.2 请求 / 响应格式

**请求**：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "list_projects",
    "arguments": { "archived": false }
  }
}
```

**成功响应**（HTTP 200）：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      { "type": "text", "text": "[{\"id\":\"...\",\"name\":\"...\"}]" }
    ],
    "isError": false
  }
}
```

**失败响应**（HTTP 200，错误在响应体里；通知类请求返回 HTTP 204）：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32601,
    "message": "方法不存在: tools/foo",
    "data": { "code": "not_found" }
  }
}
```

> v2.30.8 起，`error.data.code` 提供与 IPC / HTTP / CLI 一致的**稳定枚举字符串**（`parse_error` / `invalid_request` / `not_found` / `invalid_argument` / `internal`），agent 可据此分支而无需解析中文 `message`。

**工具执行失败**（HTTP 200，结果走 MCP 标准的 `isError: true`）：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": {
    "content": [
      { "type": "text", "text": "{\n  \"code\": \"not_found\",\n  \"message\": \"资源不存在: 任务不存在: xxx\"\n}" }
    ],
    "isError": true
  }
}
```

（上例 `text` 为 JSON 字符串的实际转义形态；agent 解析 `content[0].text` 即可拿到 `{ code, message }`）

### 2.3 流式响应（SSE）

客户端在请求头加上 `Accept: text/event-stream` 时，服务端将单条 JSON-RPC 响应
包装为 SSE（`event: message\ndata: {...}\n\n`）返回。
当前实现**没有**实现 server→client 的长连接推送流（`GET /mcp` 返回 405）。

### 2.4 错误码

| code | 含义 |
| --- | --- |
| `-32700` | JSON 解析失败 |
| `-32600` | jsonrpc 字段不是 `"2.0"` |
| `-32601` | 方法不存在 |
| `-32602` | 参数缺失或类型错误（如 `tools/call` 缺 `name`） |
| `-32603` | 工具执行内部错误 |

---

## 3. 客户端配置

### 3.1 Claude Desktop

Claude Desktop 官方支持 MCP 协议。编辑配置文件：

| 平台 | 路径 |
| --- | --- |
| Windows | `%APPDATA%\Claude\claude_desktop_config.json` |
| macOS | `~/Library/Application Support/Claude/claude_desktop_config.json` |
| Linux | `~/.config/Claude/claude_desktop_config.json` |

在设置页（MCP 工具）的「客户端配置示例」卡片中点击「复制」即可获得下面的 JSON，
粘贴到 `mcpServers` 字段下：

```json
{
  "mcpServers": {
    "vada": {
      "url": "http://127.0.0.1:1421/mcp",
      "headers": {
        "Authorization": "Bearer vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
      }
    }
  }
}
```

> **注意**：示例中的 `Bearer ...` 是占位符（第一个启用的 Token）。
> 实际使用时请替换为你在 Vada 设置中**真实生成**的 Token。

保存配置文件后**重启 Claude Desktop**。在输入框右下角出现 🔧 扳手图标即表示
MCP 已连接。点击扳手应能看到 Vada 的 17 个工具。

### 3.2 Cursor

Cursor 支持在 `~/.cursor/mcp.json` 中配置：

```json
{
  "mcpServers": {
    "vada": {
      "url": "http://127.0.0.1:1421/mcp",
      "headers": {
        "Authorization": "Bearer vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
      }
    }
  }
}
```

重启 Cursor 后在「Settings → MCP」面板中可看到 `vada` 服务器。

### 3.3 Windsurf

Windsurf 配置位置为 `~/.codeium/windsurf/mcp_config.json`，
格式与 Claude Desktop 一致（同样使用 `mcpServers` 字段）。

### 3.4 Cherry Studio

Cherry Studio 在「设置 → MCP 服务器 → 添加服务器」中：
- 类型选择 **HTTP**（或 **Server-Sent Events**）
- URL 填 `http://127.0.0.1:1421/mcp`
- 请求头添加 `Authorization: Bearer <你的 Token>`

---

## 4. 工具列表（22 个）

MCP 服务直接复用 Vada 内部的 22 个 AI 工具（与 Vada 自带的 AI 助理、AI 报告等功能
**共享同一份实现**），由 [`ToolRegistry::default`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/mod.rs) 暴露：

| 分类 | 工具名 | 说明 |
| --- | --- | --- |
| 项目 | `list_projects` / `get_project` | 列出 / 获取项目 |
| 项目 | `create_project` / `update_project` | 创建 / 更新项目 |
| 项目 | `archive_project` / `delete_project` | 归档 / 删除项目 |
| 项目 | `reorder_projects` | **v2.25.0 新增** — 批量重排项目（侧边栏 + 项目页拖拽同步） |
| 任务 | `list_tasks` / `get_task` | 列出 / 获取任务 |
| 任务 | `create_task` / `update_task` | 创建 / 更新任务 |
| 任务 | `complete_task` / `delete_task` | 完成 / 删除任务（v2.18.0：delete 为软删除，可恢复） |
| 任务 | `purge_task` / `restore_task` | **v2.18.0 新增** — 永久删除 / 恢复软删除任务 |
| 任务 | `count_tasks` | **v2.16.0 新增** — 按视图统计任务数 |
| 备注 | `list_project_notes` / `get_project_note` | 列出 / 获取项目备注 |
| 备注 | `create_project_note` / `update_project_note` | 创建 / 更新备注 |
| 备注 | `delete_project_note` | 删除备注 |
| 时间 | `get_current_time` | **v2.13.3 新增** — 获取服务端当前时间（反 LLM 时间幻觉） |

> **数量说明**：工具数会随 Vada 版本演进。本表为 v2.25.0 快照（21 → 22，新增 `reorder_projects`）。
> 实际数量可通过 `GET /mcp/health` 返回的 `tools_count` 字段查看，
> 或调 `tools/list` 动态获取。

### 4.1 工具调用示例

```bash
# 列出所有未归档项目
curl -X POST http://127.0.0.1:1421/mcp \
  -H "Authorization: Bearer vada_xxx" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "list_projects",
      "arguments": { "archived": false }
    }
  }'
```

工具的 `inputSchema`（OpenAI JSON Schema）可通过 `tools/list` 动态查询。

### 4.2 反 LLM 时间幻觉：三层防御（v2.13.3）

LLM 经常**用自身训练数据的时间**做"今天"判断，导致用户说"中午12点吃肯德基"时被错误解析为 `2023-10-01T12:00:00+08:00`（3 年前）。Vada 提供**三层防御**：

| 层 | 工具 / 机制 | 适用 | 失效影响 |
|---|---|---|---|
| ① System Prompt 注入 | Vada 内部 `build_system_prompt_with_date` 每次请求拼当前日期 | Vada 自带 AI 助理 | 仅影响内部 AI 助理 |
| ② **`get_current_time` 工具** | 时间作为工具暴露在 tools/list | 第三方 MCP 客户端（Cherry Studio / Claude Desktop / Cursor） | 客户端必须用现代 MCP 实现 |
| ③ 服务端软自动修正 | `create_task` / `update_task` 收到异常时间会**自动修正**（保留时分秒+时区，替换日期） | 所有场景 | 任务永远不会按错误日期落库 |

**`get_current_time` 调用示例**：

```bash
curl -X POST http://127.0.0.1:1421/mcp \
  -H "Authorization: Bearer vada_xxx" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "get_current_time",
      "arguments": {}
    }
  }'
```

**返回示例**：
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [{
      "type": "text",
      "text": "{\"server_now\":\"2026-07-24T01:05:00.000Z\",\"current_date\":\"2026-07-24\",\"current_time\":\"09:05:00\",\"timezone\":\"Asia/Shanghai\",\"timezone_offset\":\"+08:00\",\"weekday\":\"Friday\",\"weekday_zh\":\"星期五\",\"timestamp\":1753321500}"
    }],
    "isError": false
  }
}
```

**LLM 推荐使用流程**（v2.13.3 最佳实践）：

```
用户：「明天中午12点吃肯德基」
1. LLM 调 get_current_time → current_date="2026-07-24"，weekday_zh="星期五"
2. LLM 算明天 = "2026-07-25"（+1 天）
3. LLM 拼 due_date = "2026-07-25T12:00:00+08:00"
4. LLM 调 create_task({ title: "中午12点吃肯德基", due_date: "2026-07-25T12:00:00+08:00" })
   → 任务按正确时间创建，无任何服务端修正
```

**即使 LLM 没用 `get_current_time`（仍用训练数据时间）**，第 ③ 层兜底：服务端收到 `due_date=2023-10-01T12:00:00+08:00` 会自动修正为 `2026-07-24T12:00:00+08:00`（保留时分秒+时区，替换日期），任务照常创建，响应里附 `_warning` 字段告知 AI 修正发生。

---

## 5. 远程 / 浏览器连接

v2.13.0 在 MCP 路由上**单独**支持 CORS（不影响 RESTful API 的 `/api/v1/*`）。
打开「允许跨域连接 (CORS)」开关后，可从浏览器 / 手机远程访问。

### 5.1 配置 Origin 白名单

在 MCP 工具设置页的「允许的 Origin 列表」中追加：

| 场景 | Origin |
| --- | --- |
| 局域网调试（任意来源） | `*`（默认，警告显示） |
| 本机浏览器 | `http://127.0.0.1:1421` / `http://localhost:1421` |
| 局域网手机 | `http://192.168.1.10:1421`（替换为电脑 IP） |
| 公网（**强烈不推荐**） | 关闭 MCP，改用 SSH / Tailscale 隧道 |

### 5.2 远程配置示例（手机）

在 Vada 设置 → API 接入：
- 绑定地址切到 `0.0.0.0`

在 Vada 设置 → MCP 工具：
- 启用 MCP
- 启用 CORS
- Origin 列表：`http://192.168.1.10:1421`（电脑的局域网 IP）

手机端 Claude Mobile / Cherry Mobile 添加 MCP 服务器：

```
URL: http://192.168.1.10:1421/mcp
Header: Authorization: Bearer vada_xxx
```

> **重要**：每次修改 MCP 配置后，必须点「立即重启」才能生效。
> 鉴权 Token 的增删改**无需重启**（动态读取）。

---

## 6. 安全建议

1. **Token 视为密码**：任何人持有 Token 都能完整读写你的 Vada 数据。
2. **优先用 `127.0.0.1` 绑定**：仅本机可访问，避免意外暴露。
3. **需要远程时用 `0.0.0.0` + Origin 白名单**：避免 `*` 通配长期开启。
4. **每个客户端用独立 Token**：通过名称（如 `Cursor on MBP`）区分，便于审计 / 撤销。
5. **不用就删 Token**：客户端不再使用时，删除对应 Token 而非禁用整个 API。
6. **公网禁用**：本服务**没有**鉴权之外的访问控制（无 OAuth / 限流）；
   暴露在公网等同于裸奔。远程连接请走 Tailscale / ZeroTier / SSH 隧道。

---

## 7. 常见问题

### Q1. 重启 Claude Desktop 后扳手图标没出现？

检查：
1. 配置文件 JSON 格式是否正确（逗号、引号）
2. URL 是否为 `http://127.0.0.1:1421/mcp`（注意是 `/mcp` 不是 `/api/v1/mcp`）
3. Vada 是否已启动并启用了 MCP 端点（看「设置 → MCP 工具 → 状态行」）
4. Token 是否被禁用 / 删除（`Authorization: Bearer ...` 是否还有效）

### Q2. `GET /mcp/health` 返回什么？

```bash
curl http://127.0.0.1:1421/mcp/health
# {"service":"vada-mcp","status":"ok","tools_count":18,"version":"2.13.3"}
```

不需要鉴权，适合监控 / 探活。

### Q3. MCP 和 CLI 有什么区别？

- **MCP**：供 AI 模型在对话中调用；实时双向，AI 决定何时调用
- **CLI**（[`docs/CLI.md`](./CLI.md)）：供人写脚本调用；一次性命令 / 批处理

二者底层都走同一份业务 service 层，结果一致。

### Q4. 能否让 Vada 在外网也能用 MCP？

技术上可行（`bind: 0.0.0.0` + 公网 IP），但**强烈不推荐**。
请使用 Tailscale / ZeroTier / Cloudflare Tunnel 等内网穿透方案。

### Q5. 工具数量以后会变吗？

会。AI 功能持续演进时，工具数可能增加（向后兼容）。
每次客户端启动时通过 `tools/list` 重新拉取最新 schema 即可。

---

## 8. 参考链接

- [MCP 规范（2025-03-26）](https://modelcontextprotocol.io/specification/2025-03-26)
- [JSON-RPC 2.0 规范](https://www.jsonrpc.org/specification)
- [Claude Desktop MCP 文档](https://docs.anthropic.com/en/docs/agents-and-tools/mcp)
- [Cursor MCP 文档](https://docs.cursor.com/welcome)
- [Vada RESTful API 手册](./API.md)
- [Vada CLI 手册](./CLI.md)
- [Vada 项目总计划](./PLAN.md)

---

**文件位置**：`docs/MCP.md`
**适用版本**：v2.13.0+
**维护人**：Vada 开发团队
