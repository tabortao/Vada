# Vada RESTful API 接入计划

> 目标：在 Vada 桌面应用内置一个本地 HTTP RESTful API 服务，支持通过 `Authorization: Bearer <token>` 鉴权，让用户（或其他工具 / AI 助理）能从外部以编程方式操作任务、项目、标签等核心资源。开启方式在设置中提供，配套完整 API 手册写到 `docs/`。
>
> 版本号规划：**v2.9.0**（新增模块，MINOR 递增）
>
> 上次更新：2026-07-20

---

## 一、用户原始需求

> 项目需要支持 restful api，设置中提供 api 开启功能，开启后可以通过 api 来创建任务、创建项目等，需要写好详细的 api手册到docs文件夹。

需求拆解：
1. **后端**：在 Rust 后端启动一个本地 HTTP 服务（axum），监听本地端口；
2. **鉴权**：Bearer Token，支持多 Token（每个 Token 可独立启用/撤销）；
3. **设置开关**：在设置 → 新增「API 接入」分类，提供启用开关、端口、绑定地址（127.0.0.1 / 0.0.0.0）、Token 增删改查；
4. **API 范围**：项目 / 任务 / 标签 / 子任务 / 项目备注 / 项目复盘 / 合同与收款 7 个模块的 CRUD（用户确认范围）；
5. **文档**：`docs/API.md` 完整 API 手册（含鉴权、错误码、所有端点、curl / Python / JS 示例）。

---

## 二、当前状态分析（Phase 1 探索结果）

### 2.1 已有基础设施（可复用）

| 模块 | 路径 | 现状 |
| --- | --- | --- |
| Tauri IPC 命令 | [src-tauri/src/commands/](file:///d:/Code/Rust/Vada/src-tauri/src/commands/) | 100+ 命令，已全部 `async`，DTO 模型在 `db/models/*` |
| 业务服务层 | [src-tauri/src/services/](file:///d:/Code/Rust/Vada/src-tauri/src/services/) | SeaORM 异步，全部 `CmdResult<T>` 返回 |
| 统一错误类型 | [src-tauri/src/utils/error.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/error.rs) | `AppError`，已实现 `Serialize` |
| 设置存储 | [src-tauri/src/services/settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) | `Settings` 单例（sea_orm `id=1`），`bootstrap/get/update` |
| 设置模型 | [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) | 已有 `ai_providers` / `quick_add_hotkey` / `avatar_path` 等字段 |
| 前端 settings hook | [src/hooks/useSettings.ts](file:///d:/Code/Rust/Vada/src/hooks/useSettings.ts) | `useSettings` / `useUpdateSettings` |
| 前端 settings 模型 | [src/types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) | TypeScript 镜像 Settings |
| 设置侧边栏 | [src/components/features/settings/SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx) | 已 8 个分类，新增 1 个即可（9 个） |
| 现有依赖 | [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | 已有 `tokio` / `reqwest` / `serde` / `serde_json` / `anyhow` / `tracing` |

### 2.2 关键约束

- **本地优先**：HTTP 服务只允许 `127.0.0.1`（默认）或 `0.0.0.0`（用户显式开启）；
- **不引入重型 ORM / Web 框架**到新依赖：选 `axum 0.7`（轻量 + tokio 兼容 + 已与项目同 runtime）；
- **不破坏现有 IPC**：HTTP handler 内部直接调用已有的 `Service`（`TaskService::create` 等），不绕过业务层；
- **设置 JSON 兼容**：新增字段必须 `#[serde(default)]`，旧用户升级不报错；
- **不阻塞启动**：API 服务启动失败只能 warning，不能让应用打不开。

### 2.3 设计关键决策（已与用户确认）

| 维度 | 决策 |
| --- | --- |
| 鉴权方式 | Bearer Token + 多 Token（设置中维护） |
| HTTP 框架 | axum 0.7（与项目 tokio runtime 匹配） |
| API 范围 | 项目 / 任务 / 标签 / 子任务 / 项目备注 / 项目复盘 / 合同与收款 |
| 监听地址 | 127.0.0.1（默认） / 0.0.0.0（用户在设置中切换） |
| 端口 | 默认 `1421`（避开 tauri dev 的 1420） |
| API 文档 | `docs/API.md`（中文） |

---

## 三、Proposed Changes（实施步骤）

### 3.1 任务拆分（按 T-XXXX 编号）

```
T-2001  Settings 扩展：api_enabled / api_port / api_bind / api_tokens 字段
T-2002  Cargo.toml 添加 axum / tower / tower-http 依赖
T-2003  后端：ApiServer 模块（启动 / 停止 / 配置变更重启）
T-2004  后端：Auth 中间件（Bearer Token 校验）
T-2005  后端：路由模块（7 个资源 × 4-5 个端点）
T-2006  后端：错误统一序列化（ApiError → JSON）
T-2007  Tauri lib.rs 集成（setup 阶段启动 ApiServer）
T-2008  前端：ApiSection 设置卡片（开关/端口/绑定/Token 管理）
T-2009  前端：SettingsSidebar 新增「API 接入」分类
T-2010  前端：Token 管理 UI（生成 / 复制 / 撤销 / 启用）
T-2011  文档：docs/API.md（完整 API 手册）
T-2012  测试：Rust 单元 / 集成测试
T-2013  测试：前端 vitest 测试（ApiSection / Token 管理）
T-2014  文档同步：ChangeLog / TASKS / PLAN
```

### 3.2 详细变更

#### T-2001 · Settings 扩展

**文件**：
- [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs)
- [src/types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts)

**新增字段**（Settings 结构体）：

```rust
/// v2.9.0：API 接入配置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiConfig {
    /// 是否启用 API 服务
    pub enabled: bool,
    /// 监听端口（默认 1421）
    pub port: u16,
    /// 绑定地址：默认 "127.0.0.1"，可选 "0.0.0.0"
    pub bind: String,
    /// 启用的 Token 列表（明文存盘；本地工具可接受）
    pub tokens: Vec<ApiToken>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiToken {
    /// 唯一 ID（UUID v4）
    pub id: String,
    /// 用户自定义名称（如"我的脚本"）
    pub name: String,
    /// 完整 Token（仅在创建时返回一次，前端列表显示掩码）
    pub token: String,
    /// 启用状态
    pub enabled: bool,
    /// 创建时间（ISO-8601）
    pub created_at: String,
    /// 最后使用时间（可选）
    pub last_used_at: Option<String>,
}
```

`Settings` 末尾追加：
```rust
#[serde(default)]
pub api: ApiConfig,
```

`Default for Settings`：补上
```rust
api: ApiConfig {
    enabled: false,
    port: 1421,
    bind: "127.0.0.1".to_string(),
    tokens: vec![],
},
```

**前端镜像**（`src/types/settings.ts`）：

```ts
export interface ApiToken {
  id: string;
  name: string;
  token: string;
  enabled: boolean;
  created_at: string;
  last_used_at: string | null;
}

export interface ApiConfig {
  enabled: boolean;
  port: number;
  bind: string;
  tokens: ApiToken[];
}

export interface Settings {
  // ... 既有字段 ...
  api: ApiConfig;
}
```

#### T-2002 · Cargo.toml 依赖

**文件**：[src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)

在 `[dependencies]` 中新增：

```toml
# v2.9.0：RESTful API（axum + tower）
axum = { version = "0.7", default-features = false, features = ["http1", "json", "tokio", "query"] }
tower = "0.5"
tower-http = { version = "0.6", features = ["trace"] }
```

**理由**：
- `axum 0.7` 与 `tokio 1` 完美匹配；不启用 `http2` 减小编译体积；
- `tower-http` 的 `trace` feature 复用项目 `tracing` 体系；
- 不引入 `hyper` 单独 feature（axum 已传递依赖）。

#### T-2003 · ApiServer 模块

**新增文件**：[src-tauri/src/api/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mod.rs)

```rust
//! v2.9.0：RESTful API 服务
//!
//! 架构：
//! - ApiServer 持有 axum Router + tokio::task::JoinHandle
//! - 启动/停止/重启由 AppHandle 调用
//! - 内部直接调用已有的 service（TaskService::create 等），复用业务逻辑
//!
//! 模块拆分：
//! - mod auth   ：Bearer Token 中间件
//! - mod error  ：统一 ApiError → JSON
//! - mod routes ：按资源拆分的 handler
//! - mod state  ：AppState 适配（给 axum 用）
//! - mod server ：启动 / 停止 / 重启

pub mod auth;
pub mod error;
pub mod routes;
pub mod server;
pub mod state;
```

**新增文件**：[src-tauri/src/api/server.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/server.rs)

- `pub struct ApiServer { handle: Option<JoinHandle<()>>, shutdown_tx: Option<oneshot::Sender<()>> }`
- `pub async fn start(state: AppState, cfg: ApiConfig) -> Result<Self, AppError>`
- `pub async fn stop(&mut self)`
- `pub async fn restart(&mut self, state: AppState, cfg: ApiConfig)`
- **关键**：启动失败必须 `tracing::warn!` 而非 panic；返回 `Ok` 让应用继续运行。

#### T-2004 · Auth 中间件

**新增文件**：[src-tauri/src/api/auth.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/auth.rs)

```rust
//! v2.9.0：Bearer Token 鉴权中间件
//!
//! 流程：
//! 1. 提取 Authorization header
//! 2. 解析 "Bearer <token>"
//! 3. 与 settings.api.tokens 中 enabled=true 的逐个比较
//! 4. 命中则放行，更新 last_used_at（异步，不阻塞响应）
//! 5. 不命中返回 401

pub async fn auth_middleware(
    State(state): State<ApiState>,
    req: Request,
    next: Next,
) -> Result<Response, ApiError> {
    let header = req.headers().get("Authorization")
        .and_then(|v| v.to_str().ok());
    let token = header
        .and_then(|h| h.strip_prefix("Bearer "))
        .ok_or_else(|| ApiError::Unauthorized("缺少 Bearer Token".into()))?;
    // ... 查 ApiConfig.tokens ...
}
```

**Token 存储**：
- 完整 token 仅在创建时返回一次；
- 前端列表只显示 `token` 字段的前 4 字符 + `••••••••` 掩码（如 `sk_••••••••`）；
- 撤销 = 软删除（`enabled=false`），保留记录便于审计。

#### T-2005 · 路由模块

**新增文件**：[src-tauri/src/api/routes/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/mod.rs)

按资源拆子文件（每个 ≤ 200 行，符合 AGENTS.md 规范）：

```
routes/
├── mod.rs                    # 汇总 + build_router()
├── health.rs                 # GET /api/v1/health
├── projects.rs               # GET/POST/PUT/DELETE /api/v1/projects[/:id]
├── tasks.rs                  # GET/POST/PUT/PATCH/DELETE /api/v1/tasks[/:id]
├── tags.rs                   # GET/POST/PUT/DELETE /api/v1/tags[/:id]
├── sub_tasks.rs              # GET/POST/PUT/PATCH/DELETE /api/v1/tasks/:id/sub-tasks[/:id]
├── project_notes.rs          # GET/POST/PUT/DELETE /api/v1/projects/:id/notes[/:id]
├── project_reviews.rs        # GET/POST/PUT/DELETE /api/v1/projects/:id/reviews[/:id]
└── payment_nodes.rs          # GET/POST/PUT/PATCH/DELETE /api/v1/projects/:id/payments[/:id]
```

**路由前缀**：`/api/v1/`

**关键端点示例**（[src-tauri/src/api/routes/tasks.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/tasks.rs)）：

```rust
// GET /api/v1/tasks?project_id=...&status=...&search=...
pub async fn list_tasks(
    State(state): State<ApiState>,
    Query(q): Query<TaskListQuery>,
) -> Result<Json<Vec<Task>>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let filter = q.into_filter();
    let tasks = svc.list(filter).await?;
    Ok(Json(tasks))
}

// POST /api/v1/tasks
#[derive(Deserialize)]
pub struct CreateTaskBody {
    pub title: String,
    pub project_id: Option<String>,
    pub description: Option<String>,
    pub priority: Option<i32>,
    pub due_date: Option<String>,
    pub tag_ids: Option<Vec<String>>,
}
pub async fn create_task(
    State(state): State<ApiState>,
    Json(body): Json<CreateTaskBody>,
) -> Result<(StatusCode, Json<Task>), ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let input = body.into_task_input();
    let task = svc.create(input).await?;
    Ok((StatusCode::CREATED, Json(task)))
}
```

**Handler 复用策略**：
- 全部 handler 内部构造对应 `*Service`（与 IPC 命令的 `service()` 工厂函数一致）；
- 不重新写业务逻辑，避免双实现 drift。

#### T-2006 · 错误统一序列化

**新增文件**：[src-tauri/src/api/error.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/error.rs)

```rust
//! v2.9.0：API 错误统一 JSON 响应
//!
//! 格式：{ "error": { "code": "...", "message": "..." } }
//! 状态码映射：
//! - AppError::NotFound       → 404
//! - AppError::Invalid        → 400
//! - AppError::Sqlite/Sea     → 500
//! - AppError::Unauthorized   → 401
//! - 其它                    → 500

#[derive(Debug, Serialize)]
pub struct ApiErrorBody {
    pub code: String,
    pub message: String,
}

#[derive(Debug, Serialize)]
pub struct ApiErrorEnvelope {
    pub error: ApiErrorBody,
}

impl IntoResponse for ApiError { ... }
```

#### T-2007 · Tauri lib.rs 集成

**文件**：[src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)

1. `mod api;`
2. `AppState` 追加 `pub api_server: Arc<tokio::sync::Mutex<ApiServer>>`
3. `setup` 阶段：
   ```rust
   if settings.api.enabled {
       let api_server = ApiServer::start(state.clone(), settings.api.clone()).await?;
       app.manage(Mutex::new(api_server));
   }
   ```
4. **重启支持**：监听 settings.api 字段变化 → 调 `api_server.restart()`。方案：在 `settings_update` IPC 命令里加一段（参考 `reminder_popup_position` 处理逻辑）。

#### T-2008 · 前端 ApiSection

**新增文件**：[src/components/features/settings/ApiSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/ApiSection.tsx)

布局（参考 HotkeySection / NotificationSection 风格）：

1. **总开关**：启用 RESTful API 服务（Switch）
2. **监听配置**：端口（Input，1024-65535）+ 绑定地址（Select：127.0.0.1 / 0.0.0.0）
3. **服务状态指示**：实时显示「运行中 @ http://127.0.0.1:1421/」或「未启动」
4. **Token 管理子卡片**：
   - 「生成新 Token」按钮 → 弹出输入名称 → 调 `api_token_create` 命令 → 弹窗一次性显示完整 Token（带「复制」按钮 + 「我已保存」勾选确认）
   - Token 列表：name / 创建时间 / 最后使用 / 状态 / 操作（启用/禁用/删除）
   - Token 字符串前端只显示掩码 `sk_••••••••`

**Props**：
```ts
interface Props {
  api: ApiConfig;
  onChange: (api: ApiConfig) => void;
}
```

#### T-2009 · SettingsSidebar 新分类

**文件**：[src/components/features/settings/SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx)

- `SettingsCategory` 联合类型追加 `"api"`
- `CATEGORIES` 数组追加 `{ value: "api", label: "API 接入", icon: Plug }`（`lucide-react` 的 `Plug` 图标）
- 9 个分类

**文件**：[src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx)

- 引入 `ApiSection`
- 在 `category === "api"` 时渲染
- 传 props：`api={settings.api}` / `onChange={(api) => patch({ api })}`

#### T-2010 · Token 管理

**新增 IPC 命令**（追加到 [src-tauri/src/commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs)）：

```rust
/// 生成新 Token（返回完整 token，调用方需立即保存）
#[tauri::command]
pub async fn api_token_create(state, name: String) -> CmdResult<ApiToken> { ... }

/// 启用 / 禁用 Token
#[tauri::command]
pub async fn api_token_toggle(state, id: String, enabled: bool) -> CmdResult<()> { ... }

/// 删除 Token（软删除：enabled=false，保留记录）
#[tauri::command]
pub async fn api_token_delete(state, id: String) -> CmdResult<()> { ... }

/// 重启 API 服务（用户改配置后触发）
#[tauri::command]
pub async fn api_server_restart(state) -> CmdResult<()> { ... }
```

**新增 hook**（[src/hooks/useApiTokens.ts](file:///d:/Code/Rust/Vada/src/hooks/useApiTokens.ts)）：

```ts
export function useCreateToken() { ... }
export function useToggleToken() { ... }
export function useDeleteToken() { ... }
export function useRestartApi() { ... }
```

#### T-2011 · API 文档

**新增文件**：[docs/API.md](file:///d:/Code/Rust/Vada/docs/API.md)

结构（参考 GitHub REST API 文档风格）：

```
# Vada RESTful API 手册

## 1. 概述
   1.1 适用版本
   1.2 启用方式
   1.3 基础 URL

## 2. 鉴权
   2.1 Bearer Token
   2.2 如何获取 Token
   2.3 Token 撤销

## 3. 错误响应
   3.1 错误格式
   3.2 错误码表

## 4. 通用约定
   4.1 时间格式（ISO-8601）
   4.2 ID 格式（UUID v4）
   4.3 分页
   4.4 字段命名（snake_case）

## 5. 端点
   5.1  健康检查
        - GET /api/v1/health
   5.2  项目
        - GET    /api/v1/projects
        - GET    /api/v1/projects/:id
        - POST   /api/v1/projects
        - PUT    /api/v1/projects/:id
        - DELETE /api/v1/projects/:id
   5.3  任务
        - GET    /api/v1/tasks
        - GET    /api/v1/tasks/:id
        - POST   /api/v1/tasks
        - PUT    /api/v1/tasks/:id
        - PATCH  /api/v1/tasks/:id/status
        - DELETE /api/v1/tasks/:id
   5.4  标签
        - GET /api/v1/tags
        - POST /api/v1/tags
        - PUT /api/v1/tags/:id
        - DELETE /api/v1/tags/:id
   5.5  子任务
        - GET    /api/v1/tasks/:task_id/sub-tasks
        - POST   /api/v1/tasks/:task_id/sub-tasks
        - PATCH  /api/v1/sub-tasks/:id
        - DELETE /api/v1/sub-tasks/:id
   5.6  项目备注
        - GET/POST/PUT/DELETE
   5.7  项目复盘
        - GET/POST/PUT/DELETE
   5.8  合同与收款
        - GET/POST/PUT/PATCH/DELETE

## 6. 完整示例
   6.1 curl 创建任务
   6.2 Python 脚本
   6.3 JavaScript (fetch) 脚本
   6.4 配合 AI 助理

## 7. 注意事项
   - 默认仅 127.0.0.1 监听
   - 0.0.0.0 暴露局域网的安全建议
   - 与 Tauri IPC 的关系
```

每个端点列：
- **方法 + 路径**
- **Query / Path / Body 参数表**（含类型、必填、说明）
- **响应示例**（200/201/400/404/401）
- **Python / curl 片段**

#### T-2012 · Rust 测试

**测试文件**：

- [src-tauri/src/api/auth.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/auth.rs) `tests` 模块
  - token 命中 / 不命中 / 缺失 header / 错误前缀
- [src-tauri/src/api/error.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/error.rs) `tests` 模块
  - AppError → ApiError 状态码映射
- [src-tauri/src/api/server.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/server.rs) `tests` 模块
  - 启动 / 停止 / 配置变更重启
- 集成测试 `src-tauri/tests/api_integration.rs`
  - 用 `axum::Router` + `tower::ServiceExt::oneshot` 模拟请求
  - 端到端：建 token → 启服务 → POST /tasks → 验证返回

#### T-2013 · 前端测试

**新增文件**：

- [src/components/features/settings/__tests__/ApiSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/ApiSection.test.tsx)
  - 开关切换触发 onChange
  - 端口输入校验（1024-65535）
  - 绑定地址 Select 切换
  - Token 列表渲染
  - 生成 Token 弹窗一次性显示完整 token + 复制按钮
  - 启用/禁用/删除按钮
- [src/hooks/__tests__/useApiTokens.test.ts](file:///d:/Code/Rust/Vada/src/hooks/__tests__/useApiTokens.test.ts)
  - useCreateToken / useToggleToken / useDeleteToken / useRestartApi 4 个 hook 的 mock 调用

#### T-2014 · 文档同步

- [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)：新增 `## [2.9.0] - 2026-07-20` 段落
- [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md)：追加 T-2001 ~ T-2014 任务列表 + 上次更新时间
- [docs/PLAN.md](file:///d:/Code/Rust/Vada/docs/PLAN.md)：追加「M-Enhance / v2.9.0 / API 接入」进度行
- [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `version`: `2.8.1` → `2.9.0`
- [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `package.version`: `2.8.1` → `2.9.0`

---

## 四、关键文件清单（实施时直接改）

**后端（Rust）**：
1. [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — 新增依赖
2. [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) — 新增 ApiConfig / ApiToken
3. [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) — mod api + setup 启动
4. [src-tauri/src/commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) — Token IPC 命令
5. **新增** [src-tauri/src/api/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mod.rs)
6. **新增** [src-tauri/src/api/server.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/server.rs)
7. **新增** [src-tauri/src/api/auth.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/auth.rs)
8. **新增** [src-tauri/src/api/error.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/error.rs)
9. **新增** [src-tauri/src/api/state.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/state.rs)
10. **新增** [src-tauri/src/api/routes/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/mod.rs)
11. **新增** [src-tauri/src/api/routes/health.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/health.rs)
12. **新增** [src-tauri/src/api/routes/projects.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/projects.rs)
13. **新增** [src-tauri/src/api/routes/tasks.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/tasks.rs)
14. **新增** [src-tauri/src/api/routes/tags.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/tags.rs)
15. **新增** [src-tauri/src/api/routes/sub_tasks.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/sub_tasks.rs)
16. **新增** [src-tauri/src/api/routes/project_notes.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/project_notes.rs)
17. **新增** [src-tauri/src/api/routes/project_reviews.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/project_reviews.rs)
18. **新增** [src-tauri/src/api/routes/payment_nodes.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/payment_nodes.rs)
19. **新增** [src-tauri/tests/api_integration.rs](file:///d:/Code/Rust/Vada/src-tauri/tests/api_integration.rs)

**前端（TypeScript）**：
20. [src/types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) — 新增 ApiConfig / ApiToken
21. [src/hooks/useSettings.ts](file:///d:/Code/Rust/Vada/src/hooks/useSettings.ts) — 新增 useApiToken* hooks
22. [src/components/features/settings/SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx) — 新增"API 接入"分类
23. [src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) — 挂载 ApiSection
24. [src/components/features/settings/index.ts](file:///d:/Code/Rust/Vada/src/components/features/settings/index.ts) — export ApiSection
25. **新增** [src/components/features/settings/ApiSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/ApiSection.tsx)
26. **新增** [src/components/features/settings/__tests__/ApiSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/ApiSection.test.tsx)
27. **新增** [src/hooks/__tests__/useApiTokens.test.ts](file:///d:/Code/Rust/Vada/src/hooks/__tests__/useApiTokens.test.ts)

**文档**：
28. **新增** [docs/API.md](file:///d:/Code/Rust/Vada/docs/API.md)
29. [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — 新增 v2.9.0
30. [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — 追加 T-2001~T-2014
31. [docs/PLAN.md](file:///d:/Code/Rust/Vada/docs/PLAN.md) — 追加 v2.9.0 进度行
32. [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) — version: 2.9.0
33. [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — version: 2.9.0

---

## 五、Assumptions & Decisions

1. **Token 安全性**：本地工具，Token 明文存盘。文档中提示用户「切勿将 Token 提交到 Git 等公开场合」。
2. **API 与 IPC 共存**：HTTP 服务的 handler 全部调用既有 `*Service`，不复写业务逻辑。两者返回结构完全一致。
3. **不实现速率限制 / 配额**：v1.0 不引入；后续可加 `tower-governor`（不在本次范围）。
4. **事件不通过 HTTP 推送**：保持 v1.0 简单；只暴露 REST，事件流走 Tauri emit。
5. **错误响应格式**：`{ "error": { "code": "...", "message": "..." } }`，符合多数 REST API 约定。
6. **CORS**：默认禁用（仅本地 / 鉴权后调用）；如用户测试需要可在 v1.1 加 `tower-http::cors`（不在本次范围）。
7. **API 启动失败策略**：fail-soft（tracing::warn），不让应用崩溃。
8. **Task 端点拆分**：保留 `PUT` 整量更新 + `PATCH /:id/status` 增量更新状态（与 IPC `task_set_status` 对齐）。
9. **Payment 节点**：用 `PATCH /:id` 表示「标记为已收款」（与 IPC `payment_mark_received` 对齐）。
10. **Tag 删除**：硬删除（与 IPC 行为一致；项目复盘 / 报告里被引用时建议用户改用禁用）。

---

## 六、Verification（验证步骤）

按 AGENTS.md 第 8 步要求，每个原子任务完成后做：

1. **后端单测**：`cargo test --lib` → 全绿
2. **后端集成测**：`cargo test --test api_integration` → 端到端跑通
3. **Rust 类型检查**：`cargo check` → 0 warning（除允许的 unused）
4. **前端类型检查**：`pnpm tsc -b` → 0 error
5. **前端单测**：`pnpm test:run` → 全绿（含新增 ApiSection / useApiTokens 测试）
6. **手动验证清单**（按用户要求，需在 `pnpm tauri dev` 中点击验证）：
   - [ ] 设置 → API 接入 → 打开开关 → 显示「运行中 @ 127.0.0.1:1421」
   - [ ] 生成新 Token → 弹窗一次性显示完整 token → 复制成功
   - [ ] 用 `curl -H "Authorization: Bearer <token>" http://127.0.0.1:1421/api/v1/health` 验证 200
   - [ ] 用 curl 创建任务 → 主窗口立即出现（通过 `task:updated` 事件）
   - [ ] 改端口为 1422 → 服务自动重启
   - [ ] 禁用 Token → 再次调用返回 401
   - [ ] 删除 Token → 列表移除
   - [ ] 切到 0.0.0.0 → 同局域网手机能访问（用户自测）
   - [ ] 关闭主窗口时 API 服务是否仍运行？ → 应停止（与生命周期一致）
7. **生产构建**：`pnpm tauri build` → 成功生成 NSIS

---

## 七、风险与缓解

| 风险 | 缓解 |
| --- | --- |
| axum 0.7 编译时间长 | 已限制 features（`http1`, `json`, `tokio`, `query`）；首次 build +30s 可接受 |
| Token 泄露 | 文档明确"勿提交 / 定期撤销"；前端列表只显掩码 |
| 0.0.0.0 暴露被同网段扫描 | 用户主动开启；文档强调安全责任；未来可加防火墙白名单（v1.1） |
| API 服务卡死拖垮主程序 | axum 在独立 tokio task；不阻塞 Tauri 事件循环；启用超时（30s） |
| Service 改动导致 API handler 不同步 | handler 100% 复用 service，drift 概率 = 0 |
| 设置升级兼容 | `#[serde(default)]` + 旧 settings JSON 缺 `api` 字段时自动 fallback 到默认 |

---

## 八、范围边界（明确不做）

- ❌ API 文档自动生成（OpenAPI / Swagger UI）—— 仅 docs/API.md
- ❌ 速率限制 / 配额
- ❌ WebSocket / SSE 实时推送
- ❌ API Key 加密存储（依赖 OS 级保护 + 用户主动管理）
- ❌ 跨平台（macOS / Linux）单独测试 —— 跟随项目当前「Windows 优先」原则
- ❌ 与 AI 助理的内置集成（用户可自行用 API + OpenAI 协议组合）

---

## 九、Estimated Effort

| T 编号 | 模块 | 估算 |
| --- | --- | --- |
| T-2001 | Settings 字段 | 0.5h |
| T-2002 | Cargo 依赖 | 0.1h |
| T-2003 | ApiServer 模块 | 1.5h |
| T-2004 | Auth 中间件 | 1h |
| T-2005 | 路由 7 个资源 | 4h（每个 ~0.5h） |
| T-2006 | 错误序列化 | 0.5h |
| T-2007 | lib.rs 集成 | 0.5h |
| T-2008 | ApiSection | 1.5h |
| T-2009 | Sidebar / Settings | 0.3h |
| T-2010 | Token IPC + hooks | 1h |
| T-2011 | API.md 文档 | 2h |
| T-2012 | Rust 测试 | 1.5h |
| T-2013 | 前端测试 | 1h |
| T-2014 | 文档同步 + 版本号 | 0.5h |
| **合计** | | **~16h** |

> 建议拆成 3-4 个原子会话完成（每个会话 1 个 T-XXXX），每次验证通过后再进入下一个。
