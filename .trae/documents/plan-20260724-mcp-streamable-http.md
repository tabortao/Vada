# Vada MCP 服务实现计划（T-3033 / v2.13.0）

> 制定日期：2026-07-24
> 目标：在 Vada 内置 MCP（Model Context Protocol）服务，类型为 **Streamable HTTP**，供 Claude Desktop / Cursor / Windsurf / Cherry Studio 等第三方 AI 工具远程调用。
> 方案：**MCP 端点直接挂载在 RESTful API 同端口 `1421` 的 `/mcp` 路径下**；手写 axum + JSON-RPC 2.0；零新依赖（仅启用 `tower-http::cors` feature）；复用现有 17 个 AI 工具 + 现有 API Bearer Token 鉴权。

---

## 一、背景与目标

### 1.1 现状

Vada 已具备：
- **RESTful API**（v2.9.0）：axum 0.7 + Bearer Token + 9 个资源端点，端口 1421
- **CLI**（v2.10.0）：sidecar 二进制，sea-orm 直连 DB，独立运行
- **AI 工具**（v2.11.0）：17 个 OpenAI function calling 工具（项目 6 + 任务 6 + 备注 5），注册到 `ToolRegistry`
- **设置项**：`Settings.api: ApiConfig { enabled, port, bind, tokens }` 持久化到 DB

### 1.2 目标

让第三方 AI 工具（MCP 客户端）能通过 Streamable HTTP 协议调用 Vada 的 AI 工具，操作本地数据。

### 1.3 MCP 协议要点

参考 [MCP 2025-03-26 Streamable HTTP 规范](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports)：

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `POST /mcp` | 客户端→服务端 | 发 JSON-RPC 请求；服务端可返回 JSON 或 SSE 流 |
| `GET /mcp` | 客户端→服务端 | 打开 server→client SSE 流（用于服务端主动推送通知，可选） |
| `DELETE /mcp` | 客户端→服务端 | 终止会话 |

关键协议方法：
- `initialize` / `notifications/initialized`：握手
- `ping`：健康检查
- `tools/list`：列出可用工具
- `tools/call`：执行工具，返回结果

### 1.4 设计决策

| 决策 | 选择 | 理由 |
| --- | --- | --- |
| 协议实现 | 手写 axum + JSON-RPC 2.0 | 复用现有 axum 0.7 + 零新依赖 |
| 部署形态 | **MCP 挂载在 API 同一端口 1421 的 `/mcp` 路径** | 减少端口占用；统一鉴权；统一 CORS |
| 传输 | Streamable HTTP（POST /mcp + GET /mcp + DELETE /mcp） | 用户明确要求；2025 新规范主流 |
| 鉴权 | 复用 `ApiConfig.tokens`（Bearer） | 用户确认；零额外管理 |
| 工具 | 复用 `ToolRegistry::default()`（17 个） | 用户确认；零额外开发 |
| CORS | 启用 + 默认 `*`（仅 `/mcp` 子路由） | 用户明确要求（手机远程） |
| 服务启动 | 复用 `api_server_restart` | 减少 IPC 命令数；改 MCP 配置 = 改 API 配置 = 重启 API |

---

## 二、架构

### 2.1 模块结构

```
src-tauri/src/
├── api/                              # 扩展（添加 mcp 子模块）
│   ├── mod.rs                        # 导出 mcp
│   ├── server.rs                     # ApiServer 启动时同时挂载 /mcp
│   ├── state.rs                      # ApiState（不变）
│   ├── auth.rs                       # Bearer Token 中间件（MCP 复用）
│   ├── error.rs                      # 统一错误（不变）
│   ├── extractor.rs                  # JSON 提取器（不变）
│   ├── routes/
│   │   ├── mod.rs                    # 把 mcp router 合并进来
│   │   └── ...                       # 已有 9 个资源路由（不变）
│   └── mcp/                          # 新增子模块
│       ├── mod.rs                    # MCP 子模块导出
│       ├── protocol.rs               # JSON-RPC 2.0 Request/Response + 错误码
│       ├── error.rs                  # McpError + 错误码常量
│       ├── handlers.rs               # initialize/tools_list/tools_call/ping/路由分发
│       └── router.rs                 # build_mcp_router(state) + CORS 层
└── ...
```

### 2.2 数据流

```
Claude Desktop / Cursor / Windsurf / Cherry Studio
        │  (HTTP, JSON-RPC 2.0)
        │  Authorization: Bearer vada_xxx
        ↓
┌──────────────────────────────────────┐
│ ApiServer (axum 0.7, port 1421)      │
│ ┌────────────────────────────────┐   │
│ │ 公共: /api/v1/health           │   │
│ │ 鉴权: /api/v1/projects ...     │   │
│ │        /api/v1/tasks ...       │   │
│ ├────────────────────────────────┤   │
│ │ MCP: /mcp (POST/GET/DELETE)    │   │
│ │      + CORS layer (独立)       │   │
│ │      + Bearer Token (复用)     │   │
│ └────────────────────────────────┘   │
└─────────────┬────────────────────────┘
              │
              ↓
┌─────────────────────────────────────┐
│ McpState (复用 ApiState)            │
│ - db / sea / settings / data_dir    │
│   / app / tool_registry             │
└─────────────┬───────────────────────┘
              │ 调用
              ↓
┌─────────────────────────────────────┐
│ ToolRegistry::default() (17 工具)   │
│ - project.rs (6)                    │
│ - task.rs (6)                       │
│ - project_note.rs (5)               │
└─────────────────────────────────────┘
```

### 2.3 与现有 API 的关系

| 维度 | RESTful API | MCP 服务 |
| --- | --- | --- |
| 协议 | HTTP REST | JSON-RPC 2.0 over Streamable HTTP |
| 入口 | `/api/v1/*` | `/mcp` |
| 鉴权 | Bearer Token（独立管理） | Bearer Token（**共享 ApiConfig.tokens**） |
| 端口 | 1421 | 1421（同一服务器） |
| 操作 | 9 个资源端点 | 17 个 AI 工具 |
| 响应 | JSON | JSON 或 SSE 流（按 Accept 头） |
| CORS | 不启用 | 可独立启用（默认开启） |

两者**完全独立**：
- 可只启 API 不启 MCP（`mcp.enabled = false`）
- API 关闭时 MCP 也自动不可用
- 共享同一端口、同一 Token 列表、同一 auth_middleware

---

## 三、详细设计

### 3.1 Settings 模型扩展

**文件**：`src-tauri/src/db/models/settings.rs`

```rust
/// v2.13.0：MCP 服务配置（与 RESTful API 共享同端口 1421 + 共享 Token）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpConfig {
    /// 是否启用 MCP 端点（POST/GET/DELETE /mcp）
    pub enabled: bool,
    /// 是否允许跨域（CORS），默认 true（手机远程场景需要）
    pub cors_enabled: bool,
    /// 允许的 Origin 列表（默认 ["*"]）
    #[serde(default = "default_cors_origins")]
    pub cors_origins: Vec<String>,
}

fn default_cors_origins() -> Vec<String> {
    vec!["*".to_string()]
}

impl Default for McpConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            cors_enabled: true,
            cors_origins: vec!["*".to_string()],
        }
    }
}

// Settings 加字段：
pub struct Settings {
    // ... 已有字段 ...
    /// v2.13.0：MCP 端点配置
    #[serde(default)]
    pub mcp: McpConfig,
}
```

**说明**：
- **不维护 port/bind** — 复用 API 服务的 1421 端口和绑定地址
- **不维护 tokens** — 复用 `Settings.api.tokens`（同一个 Token 列表同时鉴权 RESTful + MCP）
- `cors_origins` 用 `Vec<String>` 而非 `String`（多个 origin 灵活配）
- 全部用 `#[serde(default)]` 兜底，向后兼容旧 settings JSON

### 3.2 JSON-RPC 2.0 协议

**文件**：`src-tauri/src/api/mcp/protocol.rs`

```rust
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// JSON-RPC 2.0 请求（POST /mcp body）
#[derive(Debug, Deserialize)]
pub struct JsonRpcRequest {
    pub jsonrpc: String,           // 必须 "2.0"
    #[serde(default)]
    pub id: Option<Value>,         // 通知时为 None
    pub method: String,
    #[serde(default)]
    pub params: Value,
}

/// JSON-RPC 2.0 响应
#[derive(Debug, Serialize)]
pub struct JsonRpcResponse {
    pub jsonrpc: &'static str,
    pub id: Value,                  // 必须回传
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<JsonRpcError>,
}

#[derive(Debug, Serialize)]
pub struct JsonRpcError {
    pub code: i32,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<Value>,
}

// 标准 JSON-RPC 错误码
pub const PARSE_ERROR: i32 = -32700;
pub const INVALID_REQUEST: i32 = -32600;
pub const METHOD_NOT_FOUND: i32 = -32601;
pub const INVALID_PARAMS: i32 = -32602;
pub const INTERNAL_ERROR: i32 = -32603;
```

### 3.3 MCP 处理器

**文件**：`src-tauri/src/mcp/handlers.rs`

```rust
pub async fn initialize(_state: &McpState, _params: Value) -> Result<Value, McpError> {
    Ok(json!({
        "protocolVersion": "2025-03-26",
        "serverInfo": {
            "name": "vada-mcp",
            "version": env!("CARGO_PKG_VERSION"),
        },
        "capabilities": {
            "tools": { "listChanged": false }
        }
    }))
}

pub async fn tools_list(state: &McpState) -> Result<Value, McpError> {
    let registry = &state.tool_registry;
    let tools: Vec<Value> = registry.all().iter()
        .map(|t| json!({
            "name": t.name,
            "description": t.description,
            "inputSchema": t.parameters,
        }))
        .collect();
    Ok(json!({ "tools": tools }))
}

pub async fn tools_call(
    state: &McpState,
    params: Value,
) -> Result<Value, McpError> {
    let name = params.get("name").and_then(|v| v.as_str())
        .ok_or_else(|| McpError::InvalidParams("缺少 name".into()))?;
    let args = params.get("arguments").cloned().unwrap_or(json!({}));

    let tool = state.tool_registry.get(name)
        .ok_or_else(|| McpError::InvalidParams(format!("未知工具: {name}")))?;

    let ctx = ToolContext::new(state.sea.clone(), state.data_dir.clone(), state.app.clone());
    let result = tool.handler.execute(&ctx, args).await
        .map_err(|e| McpError::Internal(e.to_string()))?;

    Ok(json!({
        "content": [{
            "type": "text",
            "text": serde_json::to_string(&result).unwrap_or_default(),
        }],
        "isError": false,
    }))
}

pub async fn ping() -> Result<Value, McpError> {
    Ok(json!({}))
}
```

### 3.4 CORS 层 + 路由器

**文件**：`src-tauri/src/api/mcp/router.rs`

```rust
use tower_http::cors::{Any, CorsLayer};

/// 构造 /mcp 子路由（含 CORS 与鉴权）
pub fn build_mcp_router(state: ApiState) -> Router {
    let mcp_cfg = state.mcp_config.clone();  // 从 ApiState 读取 mcp 配置

    let mut router = Router::new()
        .route("/mcp", post(handle_post).get(handle_get).delete(handle_delete))
        .route("/mcp/health", get(handle_health))  // 简单健康检查（非 JSON-RPC）
        .with_state(state)
        .layer(middleware::from_fn(auth_middleware));  // 复用 api/auth.rs

    // CORS 层（仅 /mcp 子路由生效）
    if mcp_cfg.cors_enabled {
        let mut layer = CorsLayer::new()
            .allow_methods([Method::GET, Method::POST, Method::DELETE, Method::OPTIONS])
            .allow_headers(Any);
        if mcp_cfg.cors_origins.contains(&"*".to_string()) {
            layer = layer.allow_origin(Any);
        } else {
            let origins: Vec<HeaderValue> = mcp_cfg.cors_origins.iter()
                .filter_map(|s| HeaderValue::from_str(s).ok())
                .collect();
            layer = layer.allow_origin(origins);
        }
        router = router.layer(layer);
    }

    router
}
```

**说明**：
- `/mcp` 路由直接挂在现有 `api::build_router` 上，**新增独立 McpServer 概念**
- CORS 层只作用于 `/mcp` 子路由，**不影响** `/api/v1/*` RESTful 端点
- 鉴权复用 `api::auth_middleware`，同一个 Bearer Token 同时通过

### 3.5 Streamable HTTP 响应

**文件**：`src-tauri/src/api/mcp/handlers.rs`

```rust
/// POST /mcp 入口
/// - Content-Type: application/json → 返回 JSON
/// - Accept: text/event-stream → 返回 SSE 流（按需）
pub async fn handle_post(
    State(state): State<McpState>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    // 1. 解析 JSON-RPC
    let req: JsonRpcRequest = match serde_json::from_slice(&body) {
        Ok(r) => r,
        Err(e) => return error_response(None, PARSE_ERROR, format!("JSON 解析失败: {e}")),
    };

    // 2. 路由到方法
    let response = dispatch(&state, &req).await;
    let resp = JsonRpcResponse {
        jsonrpc: "2.0",
        id: req.id.clone().unwrap_or(Value::Null),
        result: Some(response),
        error: None,
    };

    // 3. 按 Accept 决定返回格式
    if headers.get("accept").and_then(|v| v.to_str().ok())
        .map(|s| s.contains("text/event-stream"))
        .unwrap_or(false) {
        // SSE 流式响应
        sse_response(&resp)
    } else {
        // JSON 响应
        Json(resp).into_response()
    }
}

async fn dispatch(state: &McpState, req: &JsonRpcRequest) -> Value {
    match req.method.as_str() {
        "initialize" => handlers::initialize(state, req.params.clone()).await,
        "notifications/initialized" => json!({}),  // 通知，无响应
        "ping" => handlers::ping().await,
        "tools/list" => handlers::tools_list(state).await,
        "tools/call" => handlers::tools_call(state, req.params.clone()).await,
        _ => return error_result(METHOD_NOT_FOUND, format!("未知方法: {}", req.method)),
    }
    .unwrap_or_else(|e| error_result(e.code(), e.to_string()))
}
```

### 3.6 与 ApiServer 集成

**结论**：**不新增 `McpServer` 结构**，**不新增 `mcp_server` 字段**，**不新增 `mcp_server_restart` 命令**。

**实现方式**：

1. `ApiState` 新增字段：
   ```rust
   // src-tauri/src/api/state.rs
   pub struct ApiState {
       // ... 已有字段 ...
       /// v2.13.0：MCP 子配置（仅控制 /mcp 路由是否注册 + CORS）
       pub mcp_config: Arc<RwLock<McpConfig>>,
       /// v2.13.0：MCP 工具注册表（共享 AI 工具）
       pub tool_registry: Arc<ToolRegistry>,
   }
   ```

2. `api::build_router` 按 `mcp.enabled` 决定是否 merge `/mcp` 路由：
   ```rust
   // src-tauri/src/api/server.rs
   pub fn build_router(state: ApiState) -> Router {
       let mut router = Router::new()
           .route("/api/v1/health", get(health::health))
           // ... 已有 9 个资源路由 ...
           .with_state(state.clone());

       // v2.13.0：MCP 路由（按 mcp.enabled 决定）
       let mcp_cfg = state.mcp_config.read().await.clone();
       if mcp_cfg.enabled {
           router = router.merge(mcp::build_mcp_router(state.clone()));
       }
       router
   }
   ```

3. `api_server_restart` 已经读取 `Settings.api`，**同时新增读取 `Settings.mcp`** 写入 `ApiState.mcp_config`：
   ```rust
   // src-tauri/src/commands/util.rs (api_server_restart)
   let s = state.settings.get().await?;
   let api_cfg = s.api.clone();
   let mcp_cfg = s.mcp.clone();
   // ... 重新构造 ApiState 写入 mcp_config / tool_registry ...
   ```

4. lib.rs 启动 API 后无需额外动作：`/mcp` 是 API 路由的一部分。

### 3.7 前端类型

**文件**：`src/types/settings.ts`

```typescript
export interface McpConfig {
  /** 是否启用 /mcp 端点（与 API 同端口 1421） */
  enabled: boolean;
  /** 是否允许跨域 */
  cors_enabled: boolean;
  /** 允许的 Origin 列表（默认 ["*"]） */
  cors_origins: string[];
}

export interface Settings {
  // ... 已有字段 ...
  /** v2.13.0：MCP 端点配置（与 API 共享端口 + Token） */
  mcp: McpConfig;
}
```

### 3.8 前端 Hook

**新文件**：`src/hooks/useMcpServer.ts`

```typescript
import { useMutation } from "@tanstack/react-query";
import { call } from "@/lib/tauri";

/** 触发 API + MCP 服务重启（修改 MCP 配置后调用） */
export function useRestartApiServer() {
  return useMutation({
    mutationFn: () => call<void>("api_server_restart"),
  });
}
```

**说明**：复用现有 `api_server_restart` IPC；MCP 配置变更会一并被重启加载。

### 3.9 前端 McpSection

**新文件**：`src/components/features/settings/McpSection.tsx`

布局（参照 ApiSection 风格）：

1. **总开关**：是否启用 MCP 端点（提示「与 API 服务共用端口 1421 + 鉴权 Token」）
2. **CORS 设置子卡**：
   - 启用 CORS 总开关（默认开）
   - 允许的 Origin 列表（chip 形式 + 输入框新增 + 删除；含「*」通配警告）
3. **服务状态指示**（运行中 / 待重启 / 未启动 / 启动失败）
4. **工具列表预览**（折叠面板：显示当前 17 个工具名 + 描述，方便用户确认）
5. **客户端接入指南**：
   - 一键复制 JSON 配置片段（Cursor / Cherry Studio / Claude Desktop / Windsurf 各一个示例）
   - 客户端连接 URL（`http://<api_bind>:<api_port>/mcp`）
   - 鉴权使用 API 接入页面生成的 Token
6. **重启按钮**：「保存并重启 API 服务」

### 3.10 侧边栏 + 路由

**修改**：
- `src/components/features/settings/SettingsSidebar.tsx`：
  - 加 `mcp: "mcp"` 到 `SettingsCategory` 联合类型
  - 加 `{ value: "mcp", label: "MCP 工具", icon: Server }`
- `src/components/features/settings/index.ts`：导出 `McpSection`
- `src/routes/Settings.tsx`：
  - 导入 `McpSection`
  - `CATEGORY_FROM_URL` 加 `"mcp": "mcp"`
  - `category === "mcp" && <McpSection ... />`

---

## 四、文件清单

### 4.1 新增文件

#### Rust 后端（MCP 子模块）

| 文件 | 行数估算 | 职责 |
| --- | --- | --- |
| `src-tauri/src/api/mcp/mod.rs` | ~30 | MCP 子模块导出 |
| `src-tauri/src/api/mcp/protocol.rs` | ~120 | JsonRpcRequest / Response / 错误码常量 |
| `src-tauri/src/api/mcp/error.rs` | ~120 | McpError + 错误码映射 |
| `src-tauri/src/api/mcp/handlers.rs` | ~280 | initialize / tools_list / tools_call / ping / 路由分发 + SSE 响应 |
| `src-tauri/src/api/mcp/router.rs` | ~80 | build_mcp_router + CORS 层 |

#### 前端

| 文件 | 行数估算 | 职责 |
| --- | --- | --- |
| `src/components/features/settings/McpSection.tsx` | ~450 | MCP 设置 UI |
| `src/components/features/settings/__tests__/McpSection.test.tsx` | ~250 | McpSection 测试 |
| `src/hooks/useMcpServer.ts` | ~20 | useRestartApiServer hook（复用 api_server_restart） |

#### 文档

| 文件 | 行数估算 | 职责 |
| --- | --- | --- |
| `docs/MCP.md` | ~400 | MCP 设计 + 使用手册（参考 API.md / CLI.md 风格） |

### 4.2 修改文件

| 文件 | 变更 |
| --- | --- |
| `src-tauri/Cargo.toml` | 加 `tower-http` 的 `cors` feature（已有 `trace` feature） |
| `src-tauri/src/api/mod.rs` | 加 `pub mod mcp;` |
| `src-tauri/src/api/state.rs` | 加 `mcp_config: Arc<RwLock<McpConfig>>` + `tool_registry: Arc<ToolRegistry>` |
| `src-tauri/src/api/server.rs` | build_router 按 mcp.enabled 决定 merge /mcp |
| `src-tauri/src/commands/util.rs` | `api_server_restart` 同步写 mcp_config |
| `src-tauri/src/db/models/settings.rs` | 加 `McpConfig` 结构 + `Settings.mcp` 字段 + `Default` |
| `src-tauri/src/services/settings_service.rs` | 加 1 个测试（mcp 字段 serde 默认值） |
| `src/types/settings.ts` | 加 `McpConfig` interface + `Settings.mcp` |
| `src/components/features/settings/SettingsSidebar.tsx` | 加 `mcp` 分类（`Server` 图标） |
| `src/components/features/settings/index.ts` | 导出 `McpSection` |
| `src/routes/Settings.tsx` | 挂载 `McpSection` + URL 映射 |
| `src-tauri/tauri.conf.json` | 版本号 `2.12.2` → `2.13.0` |
| `src-tauri/Cargo.toml` | 版本号同步 |
| `docs/ChangeLog.md` | 新增 `[2.13.0]` 段落 |
| `docs/TASKS.md` | 新增 T-3033 任务卡 |
| `docs/PLAN.md` | 新增 M7 里程碑（MCP 接入） |

---

## 五、关键设计原则遵守

| 原则 | 落实 |
| --- | --- |
| 文件驱动 | 决策全部写入 PLAN.md / ChangeLog.md / TASKS.md |
| 单任务聚焦 | 本任务仅 T-3033，不动其它功能 |
| 测试先行 | McpSection 写完前先有测试；MCP 后端每个 handler 至少 1 单元测试 |
| 功能解耦 | 每个文件 ≤ 500 行（最大 handlers.rs ~250 行）；每个函数 ≤ 50 行 |
| 逐步验证 | 写一段跑一段：`cargo check` + `pnpm tsc -b` + 测试 |
| 注释完善 | Rust 三斜杠 + 中文；TS JSDoc + 中文 |
| 文档同步 | TASKS.md 勾选、ChangeLog.md 版本号、PLAN.md 进度 |
| 最小改动 | 不重构无关代码，不引入额外特性 |
| 类型安全 | 严格 `serde` derive；TS 端用 `interface` 不用 `any` |
| 版本号 | 同步 tauri.conf.json / Cargo.toml / ChangeLog.md / TASKS.md → `2.13.0` |

---

## 六、测试计划

### 6.1 Rust 单元测试

| 模块 | 测试用例 |
| --- | --- |
| `api/mcp/protocol.rs` | JSON-RPC 请求解析（合法/缺 jsonrpc/缺 method/通知 id=null）<br>JSON-RPC 响应序列化（result / error 互斥） |
| `api/mcp/error.rs` | 错误码映射（Parse/InvalidRequest/MethodNotFound/InvalidParams/Internal） |
| `api/mcp/handlers.rs` | `initialize` 返回正确 serverInfo<br>`tools_list` 返回 17 个工具（断言数量）<br>`tools_call` 缺 name → InvalidParams<br>`tools_call` 未知 name → InvalidParams<br>`tools_call` 合法 name（list_projects）→ 成功 |
| `api/mcp/router.rs` | `build_mcp_router` 包含 `/mcp` 路由<br>disabled=false 时 `build_router` 不挂载 /mcp<br>cors_enabled=false 时无 CORS 层 |
| `settings_service.rs` | mcp 字段 serde 默认值（向后兼容旧 settings JSON） |
| `api/server.rs` | `api_server_restart` 后 mcp_config 正确同步 |

### 6.2 前端单元测试

| 文件 | 测试用例 |
| --- | --- |
| `McpSection.test.tsx` | enabled=false 显示「未启动」<br>enabled=true 显示「运行中 @ ...」<br>切换 enabled switch → onChange<br>修改 port（合法 / 非法）→ onChange 触发或不触发<br>修改 bind select → onChange<br>CORS 默认勾选 + 默认 `["*"]`<br>CORS 关闭时 origin 输入框 disabled<br>点击「立即重启」→ mutateAsync 调用 + 状态切换<br>重启失败显示错误信息 |

### 6.3 集成验证（手动）

- `cargo test --lib` 全过
- `pnpm test:run` 全过
- `pnpm tsc -b` 无错
- `pnpm build` 成功
- `pnpm tauri build` 成功（NSIS 产物含 MCP）
- 启动 Vada → 启用 MCP → 用 `curl` POST `/mcp` 验证 `initialize` 响应
- 用 `curl` POST `/mcp` 验证 `tools/list` 返回 17 工具
- 用 `curl` POST `/mcp` 验证 `tools/call` 调用 `list_projects` 返回项目列表
- 检查 CORS 响应头（OPTIONS 预检 + 实际响应带 `Access-Control-Allow-Origin`）

---

## 七、验证步骤

1. **Rust 后端**
   - `cd src-tauri && cargo check` → 编译通过
   - `cargo test --lib` → 所有测试通过（含新增 ~15 个）
   - `cargo clippy` → 无新警告
2. **前端**
   - `pnpm tsc -b` → 无类型错误
   - `pnpm test:run` → 所有测试通过（含新增 ~10 个）
   - `pnpm build` → 打包成功
3. **完整应用**
   - `pnpm tauri build` → NSIS 打包成功
4. **手动 E2E**
   - 启动 Vada → 设置 → 启用 MCP
   - 用 `curl` 调用 `/mcp`，验证 `initialize` / `tools/list` / `tools/call` 三个核心方法
   - 用 `curl -H "Origin: http://example.com" -X OPTIONS` 验证 CORS
5. **文档**
   - 确认 `docs/ChangeLog.md` / `docs/TASKS.md` / `docs/PLAN.md` 同步更新
   - 写 `docs/MCP.md`（含 Claude Desktop / Cursor / Windsurf / Cherry Studio 接入示例）
6. **版本号**
   - `src-tauri/tauri.conf.json` → `2.13.0`
   - `src-tauri/Cargo.toml` → `2.13.0`

---

## 八、风险与缓解

| 风险 | 概率 | 影响 | 缓解 |
| --- | --- | --- | --- |
| Streamable HTTP 协议细节错误导致主流客户端连不上 | 中 | 高 | 严格按 2025-03-26 规范；测试覆盖 initialize / tools/list / tools/call；用官方 mcp-inspector 验证 |
| CORS 配置过宽导致安全风险 | 中 | 中 | 默认 `*` 但显眼提示；用户可改白名单；README 提示仅在可信网络用 |
| Bearer Token 与 RESTful API 冲突 | 低 | 中 | 用同一个 token 列（用户预期）；启动日志明确提示 |
| 启动失败时主程序卡顿 | 低 | 中 | 仿照 API 走 fail-soft：warn 不 panic |
| 编译时间增加 | 低 | 低 | 0 新依赖（仅启用 tower-http::cors feature） |

---

## 九、不在范围内（YAGNI）

- ❌ MCP Resources（文件访问）— 用户未要求
- ❌ MCP Prompts（提示模板）— 用户未要求
- ❌ OAuth 2.0 / Dynamic Client Registration — Bearer Token 已满足
- ❌ WebSocket 传输 — 用户明确要 Streamable HTTP
- ❌ 独立 MCP Token 管理 — 用户确认复用 API Token
- ❌ 工具集扩展到 30+ — 用户确认复用 17 个 AI 工具
- ❌ MCP 服务独立的备份 / 日志 / 监控 — 复用现有 tracing 体系

---

**计划完成。下一步：实现 + 验证 + 文档同步。**
