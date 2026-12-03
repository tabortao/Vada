# Vada RESTful API 手册

> 适用版本：**Vada v2.9.0+**
> 适用范围：Windows / macOS / Linux 桌面端
> 协议：HTTP/1.1，JSON 请求与响应

---

## 1. 概述

Vada 内置一个本地 HTTP RESTful API 服务，让你能从外部（脚本、AI 助理、快捷指令等）以编程方式操作任务、项目、标签等核心资源。

### 1.1 启用方式

1. 打开 Vada → 设置 → **API 接入**
2. 打开「启用 API 服务」开关
3. 设置端口（默认 `1421`，避开 Tauri dev 的 1420）
4. 选择绑定地址：
   - **`127.0.0.1`**（默认）：仅本机可访问
   - **`0.0.0.0`**：同局域网内其他设备可访问（注意安全）
5. 点击「立即重启」应用新配置

### 1.2 基础 URL

```
http://127.0.0.1:1421/api/v1
```

### 1.3 与 Tauri IPC 的关系

- **Tauri IPC**：仅供 Vada 前端调用，依赖 webview 桥
- **RESTful API（本手册）**：供任何 HTTP 客户端调用，复用相同的业务 service 层
- 二者返回的 DTO 结构**完全一致**

### 1.4 RESTful API 不参与反 LLM 时间幻觉（v2.13.4 原则 12）

> **RESTful API 调用方是程序（HTTP 客户端 / CI / 监控），**没有 LLM 时间幻觉**，因此 API 不需要 `get_current_time` 类端点。**
>
> - **典型场景**：`POST /api/v1/tasks` 的 `due_date` 字段由调用方构造（按本地时区 ISO-8601），Vada 不帮你算时间
> - **服务端兜底**：即使调用方传错时间（如 `2023-10-01T12:00:00+08:00` 误传），`POST /tasks` / `PATCH /tasks/{id}` 也会**软自动修正**（保留时分秒+时区，替换日期），响应附 `_warning` 字段
> - **与 MCP 的区别**：MCP 调用方是 LLM（有训练数据时间幻觉），MCP 路径才需要 `get_current_time` 工具。详细设计见 [`docs/MCP.md` §4.2](./MCP.md)

---

## 2. 鉴权

所有 `/api/v1/*` 端点（除 `/api/v1/health`）都需要 Bearer Token 鉴权。

### 2.1 请求格式

```http
GET /api/v1/tasks HTTP/1.1
Host: 127.0.0.1:1421
Authorization: Bearer vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
Accept: application/json
```

### 2.2 如何获取 Token

1. 打开 Vada → 设置 → API 接入
2. 点击「生成新 Token」
3. 输入名称（如「我的脚本」）
4. **完整 Token 仅显示一次**，请立即复制并保存

### 2.3 Token 撤销

在 API 接入页面，对应 Token 右侧「删除」按钮即可撤销。被撤销的 Token 立即失效（约 1 秒内，所有正在进行的请求仍会完成）。

### 2.4 错误响应

```json
{
  "error": {
    "code": "unauthorized",
    "message": "Token 无效或已禁用"
  }
}
```

HTTP 状态码：`401`

---

## 3. 错误响应

### 3.1 错误格式

所有错误都返回统一结构：

```json
{
  "error": {
    "code": "not_found",
    "message": "任务不存在: xxx"
  }
}
```

### 3.2 错误码表

| code | HTTP 状态码 | 含义 |
| --- | --- | --- |
| `unauthorized` | 401 | Token 缺失 / 无效 / 已禁用 |
| `not_found` | 404 | 资源不存在 |
| `invalid` | 400 | 参数错误（如字段缺失、格式不对、JSON 解析失败） |
| `internal` | 500 | 数据库 / IO / 其它内部错误 |

### 3.3 常见 invalid 错误及排查

| 错误消息 | 原因 | 解决 |
| --- | --- | --- |
| `请求体不是有效的 UTF-8 编码` | 客户端用非 UTF-8 编码发送（如 Windows shell 经 cmd 把 UTF-8 重解释为 CP936） | 见下方「3.4 编码问题排查」 |
| `请求体为空` | 忘记传 `-d` 或 body 为空 | 检查 curl 的 `-d` 参数 |
| `请求体 JSON 解析失败: key must be a string` | body 实际不是合法 JSON（heredoc 多行 / 字符串拼接错位 / 引号没转义） | 用 [jsonlint.com](https://jsonlint.com) 验证，或改用方案 D（文件方式） |
| `请求体 JSON 解析失败: expected value` | body 含多余逗号 / 中英文标点混用 | 同上 |
| `字段 xxx 缺失` | 必填字段没传 | 参考对应端点的 Body 字段表 |

### 3.4 编码问题排查（Windows 重点）

服务端只接受 **UTF-8 编码** 的请求体。Windows 上 `curl.exe` 接收 `-d` 参数时，会经过 cmd 转换层（GBK/CP936），导致中文在传输过程中被重新编码。**推荐的稳定方案顺序如下**：

**方案 D（⭐ 最稳）：把 JSON 写入 UTF-8 文件 + `curl --data-binary @file`**

文件方式**完全绕开 shell 转码**，跨 PowerShell / CMD / Git Bash / WSL 行为一致。

```powershell
# PowerShell：写入 UTF-8 无 BOM 文件
$utf8 = New-Object System.Text.UTF8Encoding($False)
$body = @"
{"title":"完成节能评估报告","priority":1,"due_date":"2026-07-30T18:00:00+08:00"}
"@
[System.IO.File]::WriteAllText("$PWD\body.json", $body, $utf8)

curl.exe -X POST http://127.0.0.1:1421/api/v1/tasks `
  -H "Authorization: Bearer $TOKEN" `
  -H "Content-Type: application/json; charset=utf-8" `
  --data-binary "@body.json"
```

```bash
# Git Bash / WSL：写入 UTF-8 文件（编辑器确保 UTF-8 无 BOM）
cat > body.json <<'EOF'
{"title":"完成节能评估报告","priority":1,"due_date":"2026-07-30T18:00:00+08:00"}
EOF

curl -X POST http://127.0.0.1:1421/api/v1/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json; charset=utf-8" \
  --data-binary @body.json
```

**方案 E（⭐ 跨平台）：用 Python / Node 发送（完全程序控制 UTF-8 字节流）**

```python
# Python（Windows 自带或 WSL 都可）
import urllib.request, json, ssl

TOKEN = "vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
req = urllib.request.Request(
    "http://127.0.0.1:1421/api/v1/tasks",
    data=json.dumps({
        "title": "完成节能评估报告",
        "priority": 1,
        "due_date": "2026-07-30T18:00:00+08:00"
    }, ensure_ascii=False).encode("utf-8"),  # 显式 UTF-8 编码
    headers={
        "Authorization": f"Bearer {TOKEN}",
        "Content-Type": "application/json; charset=utf-8",
    },
    method="POST",
)
with urllib.request.urlopen(req) as r:
    print(r.status, r.read().decode("utf-8"))
```

```javascript
// Node.js（v18+ 自带 fetch）
const TOKEN = "vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
const resp = await fetch("http://127.0.0.1:1421/api/v1/tasks", {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${TOKEN}`,
    "Content-Type": "application/json; charset=utf-8",
  },
  body: JSON.stringify({
    title: "完成节能评估报告",
    priority: 1,
    due_date: "2026-07-30T18:00:00+08:00",
  }),
});
console.log(resp.status, await resp.text());
```

**方案 A：PowerShell `curl.exe` 单行 JSON（仅当 JSON 短且无换行时可用）**

> 风险：JSON 内若含换行 / 未转义引号 / 中文字符经 cmd 转码可能失败。**调试时务必先用方案 D/E 验证 API 本身能工作**，再怀疑 shell 转码。

```powershell
# 1) 切到 UTF-8 控制台
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$PSDefaultParameterValues['Out-File:Encoding'] = 'utf8'

# 2) 用 curl.exe（不是 curl）+ 单行 JSON + 显式 charset
$TOKEN = "vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
$body = '{"title":"完成节能评估报告","priority":1,"due_date":"2026-07-30T18:00:00+08:00"}'
curl.exe -X POST http://127.0.0.1:1421/api/v1/tasks `
  -H "Authorization: Bearer $TOKEN" `
  -H "Content-Type: application/json; charset=utf-8" `
  -d $body
```

**注意**：PowerShell 用 **反引号 `` ` ``**（不是 `\`）做行延续。

**方案 C：Git Bash / WSL + `cat` heredoc（中等稳定）**

```bash
TOKEN="vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
curl -X POST http://127.0.0.1:1421/api/v1/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json; charset=utf-8" \
  -d "$(cat <<'EOF'
{"title":"完成节能评估报告","priority":1,"due_date":"2026-07-30T18:00:00+08:00"}
EOF
)"
```

> 风险：Git Bash 调 `curl.exe` 时，mintty/cmd 仍可能用 CP936 重编码；用 `curl`（Git 自带）通常更稳。

---

## 4. 通用约定

### 4.1 时间格式

所有时间字段均为 **ISO-8601** 字符串，UTC 时区：

```
2026-07-20T12:34:56Z
```

或带时区：

```
2026-07-20T20:34:56+08:00
```

### 4.2 ID 格式

所有 ID 均为 **UUID v4** 字符串：

```
3fa85f64-5717-4562-b3fc-2c963f66afa6
```

### 4.3 字段命名

所有请求 / 响应字段使用 `snake_case`（下划线命名）。

### 4.4 分页

当前版本（v2.9.0）**不分页**，列表端点一次性返回所有数据。
如有需要，可在请求头加 `Range: items=0-49`（暂未实现）。

---

## 5. 端点

### 5.1 健康检查（公开）

#### `GET /api/v1/health`

无需鉴权，用于脚本/监控快速判断服务是否启动。

**响应 200**：

```json
{
  "status": "ok",
  "version": "2.9.0",
  "service": "vada"
}
```

**示例**：

```bash
curl http://127.0.0.1:1421/api/v1/health
```

---

### 5.2 项目

#### `GET /api/v1/projects`

列出项目。

**Query 参数**：

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `include_archived` | bool | 否 | 是否包含已归档项目（默认 `false`） |
| `search` | string | 否 | 模糊搜索（命中 name / code / notes / client / type） |

**响应 200**：

```json
[
  {
    "id": "3fa85f64-...",
    "name": "海绵城市示范园",
    "code": "HC-2026-001",
    "type": "sponge",
    "phase": "scheme",
    "client": "某市建设局",
    "start_date": "2026-01-15",
    "end_date": "2026-06-30",
    "status": "active",
    "archived_at": null,
    "created_at": "2026-01-15T08:00:00Z",
    "updated_at": "2026-07-01T10:23:00Z",
    "notes": "示范园区海绵改造",
    "folder_path": "D:/Projects/海绵城市示范园",
    "color": "#5B5BD6",
    "thumbnail_path": null
  }
]
```

#### `GET /api/v1/projects/:id`

按 ID 查询单个项目。

#### `POST /api/v1/projects`

创建项目。

**Body**：

```json
{
  "name": "新项目名",
  "code": "P-2026-099",
  "type": "green",
  "phase": "pre_consult",
  "client": "客户名",
  "start_date": "2026-08-01",
  "end_date": "2026-12-31",
  "notes": "项目备注",
  "color": "#10B981"
}
```

**字段说明**：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `name` | string | ✅ | 项目名称 |
| `code` | string | 否 | 项目编号 |
| `type` | string | ✅ | 类型：`green` / `sponge` / `energy` / `other` |
| `phase` | string | ✅ | 阶段：`pre_consult` / `scheme` / `construction` / `construction_support` / `closing` |
| `client` | string | 否 | 客户名 |
| `start_date` | string (date) | 否 | 起始日期 |
| `end_date` | string (date) | 否 | 结束日期 |
| `notes` | string | 否 | 备注 |
| `color` | string | 否 | HEX 颜色 |

**响应 201**：返回创建后的完整 Project。

#### `PUT /api/v1/projects/:id`

更新项目（整量覆盖）。Body 字段同 POST。

#### `DELETE /api/v1/projects/:id`

删除项目（**仅删除数据库记录**，不删除物理文件夹）。

**响应 204**

#### `POST /api/v1/projects/:id/archive`

归档项目。

#### `POST /api/v1/projects/:id/unarchive`

取消归档。

---

### 5.3 任务

#### `GET /api/v1/tasks`

**Query 参数**（全部可选）：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `project_id` | UUID | 限定到指定项目 |
| `status` | string | `short_term` / `long_term` / `in_progress` / `done` / `cancelled` 等 |
| `priority` | int | 0-3（0=紧急, 1=高, 2=中, 3=低） |
| `tag_id` | UUID | 限定到指定标签（单值，向后兼容 CLI / MCP） |
| `tag_ids` | UUID[]（逗号分隔） | v2.19.0：多标签筛选，**优先于 `tag_id`**。例：`?tag_ids=t1,t2,t3` 匹配任一标签的任务。空数组视为不应用过滤。用途：前端点击一级标签时展开为 `[primary_id, ...child_ids]` 一次性过滤 |
| `search` | string | 模糊搜索（命中 title / description） |
| `inbox` | bool | 是否仅查收件箱 |
| `due_before` | ISO-8601 | 截止日期早于该时间 |
| `due_after` | ISO-8601 | 截止日期晚于该时间 |
| `deleted` | bool | v2.18.0：`true`=仅垃圾桶中的软删除任务；默认 `false`（仅返回未删除任务，向后兼容） |

#### `GET /api/v1/tasks/:id`

#### `POST /api/v1/tasks`

**Body**：

```json
{
  "title": "完成节能评估报告",
  "project_id": "3fa85f64-...",
  "description": "准备报告所需数据 + 初稿",
  "priority": 1,
  "due_date": "2026-07-30T18:00:00+08:00",
  "estimated_minutes": 240,
  "tag_ids": ["tag-uuid-1", "tag-uuid-2"]
}
```

**字段说明**：

| 字段 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `title` | string | ✅ | — | 任务标题 |
| `project_id` | UUID | 否 | null | 关联项目；null = 收件箱 |
| `description` | string | 否 | null | 详细描述 |
| `priority` | int | 否 | 2 | 0=紧急 / 1=高 / 2=中 / 3=低 |
| `due_date` | ISO-8601 | 否 | null | 截止时间 |
| `started_at` | ISO-8601 | 否 | 创建时间 | 开始时间 |
| `estimated_minutes` | int | 否 | null | 预估耗时（分钟） |
| `is_favorite` | bool | 否 | false | 是否收藏 |
| `inbox` | bool | 否 | 自动 | 是否收件箱（project_id=null 时强制 true） |
| `tag_ids` | UUID[] | 否 | [] | 关联标签 |

**响应 201**：返回完整 Task（含 `status: "short_term"`、`created_at` 等自动生成字段）。

#### `PUT /api/v1/tasks/:id`

部分更新。所有字段可选，只更新传入的字段。

**Body**：

```json
{
  "title": "新标题",
  "description": "新描述",
  "priority": 0,
  "status": "in_progress",
  "tag_ids": ["tag-uuid-3"]
}
```

> v2.30.7：Body 还可传 `progress`（int，0–100，越界自动 clamp），用于任务详情「工作区」的进度条；任务响应 JSON 同样包含 `progress`（新建任务默认为 `0`）。进展记录（活动时间线）属于前端个人 UI 数据，未暴露到 REST API。

#### `PATCH /api/v1/tasks/:id/status`

仅修改状态（推荐，状态机会校验合法性）。

**Body**：

```json
{ "status": "done" }
```

#### `POST /api/v1/tasks/:id/complete`

标记完成（等价于 `PATCH /status { status: "done" }`）。

#### `POST /api/v1/tasks/:id/reopen`

重新打开（已完成 → 短期）。

#### `DELETE /api/v1/tasks/:id`

删除任务（v2.18.0 起为**软删除**，进入垃圾桶可恢复）。

**响应 204**

#### `DELETE /api/v1/tasks/:id/purge`（v2.18.0 新增）

永久删除任务（不可逆，从数据库物理删除）。区别于 `DELETE /tasks/:id`（软删除进垃圾桶）。

**响应 204**

#### `POST /api/v1/tasks/:id/restore`（v2.18.0 新增）

恢复软删除任务（从垃圾桶还原到正常视图，清空 `deleted_at`）。

**响应 200**：返回恢复后的 Task JSON。

若任务未被软删除，返回 400 `Invalid`。

#### `DELETE /api/v1/tasks/trash`（v2.18.0 新增）

清空垃圾桶（永久删除所有软删除任务）。用于垃圾桶视图的"清空垃圾桶"按钮。

**响应 200**：

```json
{ "deleted_count": 5 }
```

> 路由注册顺序：`/trash` 必须在 `/:id` 之前注册，否则会被 `:id` 路径参数捕获。

#### `POST /api/v1/tasks/reorder`（v2.20.0 新增）

批量重排任务（同组内 sort_order 整体重排）。用于任务台列表视图的拖拽排序。

**请求体**：

```json
{
  "items": [
    { "id": "task-uuid-1", "sort_order": 0 },
    { "id": "task-uuid-2", "sort_order": 1 },
    { "id": "task-uuid-3", "sort_order": 2 }
  ]
}
```

**响应 200**：空 body（无返回数据）。

**错误**：
- 任一 `id` 不存在 → 404 `NotFound`（事务回滚，所有 sort_order 保持原值）
- `items` 为空 → 200（无操作，幂等）

**说明**：
- 同组定义：`project_id` 相同（包括都为 `None` 的收件箱）；不区分 inbox
- 前端 `computeTaskReorderItems` 计算整体重排序列后一次性提交
- 服务端在事务内逐条 UPDATE，保证原子性
- 不校验同组约束（前端 DndContext 已限制仅同分组内拖拽）

---

### 5.4 标签

#### `GET /api/v1/tags`

返回所有标签（含一级 + 二级 + child_count）。

**响应**：

```json
[
  {
    "id": "tag-uuid-1",
    "name": "工作",
    "color": "#5B5BD6",
    "scope": "task",
    "created_at": "2026-01-15T08:00:00Z",
    "icon": "💼",
    "parent_id": null,
    "sort_order": 0,
    "pinned": 1,
    "child_count": 3
  }
]
```

#### `POST /api/v1/tags`

**Body**：

```json
{
  "name": "新标签",
  "color": "#F59E0B",
  "icon": "⭐",
  "parent_id": null
}
```

**字段说明**：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `name` | string | ✅ | 名称（禁用字符：`\ / " # : * ? > < \|` 和空格） |
| `color` | string | ✅ | HEX 颜色 |
| `scope` | string | 否 | `task`（默认） |
| `icon` | string | 否 | emoji |
| `parent_id` | UUID | 否 | 父标签 ID（null = 一级） |

#### `PUT /api/v1/tags/:id`

部分更新。

#### `DELETE /api/v1/tags/:id`

硬删除（级联清理子标签 + task_tag 关联）。

#### `POST /api/v1/tags/reorder`（v2.20.0 新增）

批量重排标签（同层级内 sort_order 整体重排）。用于侧边栏标签的拖拽排序。

**请求体**：

```json
{
  "items": [
    { "id": "tag-uuid-1", "sort_order": 0 },
    { "id": "tag-uuid-2", "sort_order": 1 },
    { "id": "tag-uuid-3", "sort_order": 2 }
  ]
}
```

**响应 200**：空 body（无返回数据）。

**说明**：
- 同层级定义：`parent_id` 相同（包括都为 `None` 的一级标签）
- 前端 `computeTagReorderItems` 计算整体重排序列后一次性提交
- 服务端在事务内逐条 UPDATE，保证原子性
- 不校验同层级约束（前端 DndContext 已限制仅同层级内拖拽）

---

### 5.5 子任务

#### `GET /api/v1/tasks/:task_id/sub-tasks`

列出某任务的所有子任务。

#### `POST /api/v1/tasks/:task_id/sub-tasks`

**Body**：

```json
{ "title": "完成 X" }
```

#### `PATCH /api/v1/sub-tasks/:id`

**Body**：

```json
{
  "title": "新标题",
  "is_completed": true,
  "sort_order": 1
}
```

#### `POST /api/v1/sub-tasks/:id/toggle`

切换完成状态。

#### `DELETE /api/v1/sub-tasks/:id`

删除子任务。

---

### 5.6 项目备注

#### `GET /api/v1/projects/:project_id/notes`

**Query**：`project_id`（可选，默认 = path 中的 project_id）。

#### `GET /api/v1/projects/:project_id/notes/:id`

#### `POST /api/v1/projects/:project_id/notes`

**Body**：

```json
{ "content": "今天的讨论要点..." }
```

#### `PUT /api/v1/projects/:project_id/notes/:id`

#### `DELETE /api/v1/projects/:project_id/notes/:id`

---

### 5.7 项目复盘

#### `GET /api/v1/projects/:project_id/reviews`

#### `GET /api/v1/projects/:project_id/reviews/:id`

#### `POST /api/v1/projects/:project_id/reviews`

**Body**：

```json
{
  "title": "阶段复盘：方案设计",
  "content": "本次复盘内容...",
  "mood": "great"
}
```

#### `PUT /api/v1/projects/:project_id/reviews/:id`

#### `DELETE /api/v1/projects/:project_id/reviews/:id`

---

### 5.8 合同与收款

#### `GET /api/v1/projects/:project_id/payments`

**Query**：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `project_id` | UUID | 限定到项目 |
| `status` | string | `pending` / `received` / `overdue` |

#### `GET /api/v1/projects/:project_id/payments/:id`

#### `POST /api/v1/projects/:project_id/payments`

**Body**：

```json
{
  "project_id": "3fa85f64-...",
  "node_name": "首付款",
  "amount": 50000.0,
  "expected_date": "2026-08-15",
  "notes": "合同签订后 7 天内"
}
```

#### `PUT /api/v1/projects/:project_id/payments/:id`

#### `POST /api/v1/projects/:project_id/payments/:id/received`

标记为已收款。

**Body**：

```json
{
  "actual_amount": 50000.0,
  "actual_date": "2026-08-14"
}
```

#### `DELETE /api/v1/projects/:project_id/payments/:id`

---

## 6. 完整示例

### 6.1 用 curl 创建任务

```bash
TOKEN="vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"

curl -X POST http://127.0.0.1:1421/api/v1/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "完成节能评估报告",
    "priority": 1,
    "due_date": "2026-07-30T18:00:00+08:00"
  }'
```

**响应 201**：

```json
{
  "id": "task-uuid-xxx",
  "project_id": null,
  "title": "完成节能评估报告",
  "description": null,
  "priority": 1,
  "status": "short_term",
  "due_date": "2026-07-30T18:00:00+08:00",
  "started_at": "2026-07-20T10:00:00Z",
  "completed_at": null,
  "estimated_minutes": null,
  "actual_minutes": 0,
  "is_favorite": false,
  "inbox": true,
  "created_at": "2026-07-20T10:00:00Z",
  "updated_at": "2026-07-20T10:00:00Z",
  "tag_ids": []
}
```

### 6.2 用 Python 创建项目

```python
import requests

TOKEN = "vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
BASE = "http://127.0.0.1:1421/api/v1"
HEADERS = {
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json",
}

# 创建项目
resp = requests.post(
    f"{BASE}/projects",
    headers=HEADERS,
    json={
        "name": "某海绵城市改造",
        "type": "sponge",
        "phase": "pre_consult",
        "client": "某市建设局",
    },
)
project = resp.json()
print(f"创建项目: {project['id']}")

# 在该项目下创建任务
task = requests.post(
    f"{BASE}/tasks",
    headers=HEADERS,
    json={
        "title": "现场踏勘",
        "project_id": project["id"],
        "priority": 1,
    },
).json()
print(f"创建任务: {task['id']}")
```

### 6.3 用 JavaScript (fetch) 查询

```javascript
const TOKEN = "vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";

const resp = await fetch("http://127.0.0.1:1421/api/v1/tasks?status=in_progress", {
  headers: { Authorization: `Bearer ${TOKEN}` },
});

if (!resp.ok) {
  const err = await resp.json();
  throw new Error(`${err.error.code}: ${err.error.message}`);
}

const tasks = await resp.json();
console.log(`进行中任务: ${tasks.length} 个`);
```

### 6.4 配合 AI 助理

让 AI 通过 API 帮你批量管理任务：

```python
import openai
import requests
import json

TOKEN = "vada_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
BASE = "http://127.0.0.1:1421/api/v1"

# 让 AI 帮我们规划今日任务
client = openai.OpenAI(
    base_url="https://api.openai.com/v1",  # 或自建 OpenAI 兼容服务
    api_key="sk-xxx",
)

resp = client.chat.completions.create(
    model="gpt-4o",
    messages=[{
        "role": "user",
        "content": "我今天主要想完成：写报告、整理资料、开会。请用 JSON 数组返回 3 个任务，"
                   "每个任务含 title / priority (0-3) / estimated_minutes 字段。"
    }]
)

plan = json.loads(resp.choices[0].message.content)

# 一键创建到 Vada
for t in plan:
    requests.post(
        f"{BASE}/tasks",
        headers={"Authorization": f"Bearer {TOKEN}"},
        json=t,
    )
    print(f"已创建: {t['title']}")
```

---

## 7. 注意事项

### 7.1 安全

1. **Token 切勿泄露**：Token 拥有完全读写权限，相当于 Vada 的"主密码"
2. **生产环境推荐 127.0.0.1**：如非必要，不要开 0.0.0.0
3. **定期轮换 Token**：建议每 3-6 个月重新生成并删除旧 Token
4. **HTTPS 暂不支持**：本地工具仅 HTTP；如需外网请配合 reverse proxy（Caddy / nginx）

### 7.2 性能

- 当前版本（v2.9.0）**无速率限制**；请勿高频轮询
- 列表端点**不分页**；若数据量巨大（如 > 1000 任务），考虑用 `search` / `project_id` 过滤

### 7.3 与 GUI 的同步

- 通过 API 写入的数据立即持久化到 SQLite
- Vada GUI 通过 Tauri 事件（`task:updated` 等）自动刷新
- 如发现 UI 未刷新，可手动 Ctrl+R 刷新（开发模式）或重启应用

### 7.4 不支持的端点

以下 IPC 命令在 v2.9.0 暂未通过 API 暴露：

- AI 聊天（`ai_chat`）
- 专注会话（`focus_*`）
- 能量记录（`energy_*`）
- 附件上传（`attachment_upload`）
- 报告生成（`report_*`）
- Dashboard 统计（`dashboard_stats`）
- 复盘中心（`review_*` 的日 / 周 / 月 / 年）

这些将在后续版本按需补齐。

---

## 8. 版本变更

- **v2.9.0**（2026-07-20）：首发版本，包含项目 / 任务 / 标签 / 子任务 / 项目备注 / 项目复盘 / 合同与收款 7 个资源的完整 CRUD

---

## 9. 本机 Web 端白名单接口（1422）

> 与 1421 RESTful API **完全隔离**：不接受 Bearer Token，使用登录口令 + HttpOnly 会话 Cookie；
> 所有写请求需携带 `X-Requested-With: vada-web`；仅挂载下列端点，其余 `/api/*` 一律 404。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/v1/health` | 健康检查（公开，含 `version`） |
| GET/POST | `/api/v1/web/auth/{state,setup,login,logout}` | 登录态 / 首次设置口令 / 登录 / 退出 |
| GET | `/api/v1/tasks` | 任务列表；`deleted=true` 查询垃圾桶 |
| GET | `/api/v1/tasks/:id` | 任务详情 |
| POST | `/api/v1/tasks` | 新增任务（客户端 UUID 幂等；`project_id` 为空自动进收件箱） |
| PATCH | `/api/v1/tasks/:id` | 白名单字段更新（标题 / 描述 / 项目 / 优先级 / 截止 / 标签 / 清空标志） |
| PATCH | `/api/v1/tasks/:id/status` | 改状态（带 `expected_updated_at` 乐观锁，冲突 409） |
| DELETE | `/api/v1/tasks/:id` | 软删除（进入垃圾桶） |
| POST | `/api/v1/tasks/:id/restore` | 从垃圾桶恢复 |
| GET | `/api/v1/web/statuses` | 任务状态字典（含自定义状态） |
| GET | `/api/v1/projects` | 项目（只读，含 `task_count` / `color`） |
| GET | `/api/v1/tags` | 标签（只读，含 `task_count`） |
| GET | `/api/v1/events` | SSE 事件流（`task:updated`） |

**PATCH `/api/v1/tasks/:id` 请求体**（`deny_unknown_fields`，显式白名单）：

```json
{
  "expected_updated_at": "2026-12-03T10:00:00Z",
  "title": "标题",
  "description": "描述",
  "project_id": "项目 ID",
  "priority": 1,
  "due_date": "2026-12-03T18:00",
  "tag_ids": ["tag-1"],
  "clear_description": true,
  "clear_due_date": true,
  "clear_project_id": true
}
```

- `clear_* = true` 优先于对应字段值；`clear_project_id` 同时把任务移回收件箱（`inbox = 1`）
- `priority` 必须在 `0..=3`；标题 1–200 字符；描述 ≤ 5000；标签 ≤ 50；`due_date` ≤ 32 字符
- 成功后广播 `task:updated`（Web SSE + 桌面 Tauri 事件）

