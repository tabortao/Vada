# Web 端与多客户端数据同步：调研与实施计划

> 状态：**待用户批准**（本文件仅调研与规划，未改动任何代码）
> 调研日期：2026-12-02
> 参考项目：`d:\Code\Rust\Template\NextTodo`
> 目标项目：`d:\Code\Rust\Vada`（Tauri 2 + axum + SeaORM/SQLite）

---

## 0. 结论摘要（先看这里）

1. **"加一个 Web 端"与"多客户端数据同步"是两个不同量级的问题**，必须拆开决策：
   - 前者可以在现有 axum + Service 层上渐进实现，成本可控；
   - 后者若指"多台设备各自保留本地库并最终一致"，属于**数据层重构级**工程，不建议在当前架构上直接做。
2. **Vada 现有的 axum REST API 可复用度较高**（路由组织、统一错误、Service 层），但**覆盖率不足**：大量前端能力只走 Tauri IPC（专注、报告、文档、评论、进展、提醒、喝水、设置、AI、备份、附件等），Web 端若要有完整能力必须补齐或裁剪。
3. **当前最大的架构障碍不是 axum，而是"三个桌面端假设"**：
   - 数据在单机 SQLite 文件 + 绝对路径（附件/项目目录）；
   - 前端全部依赖 `invoke` IPC 与 Tauri 事件；
   - 无用户体系、无多租户隔离，鉴权只是 settings 里的 Bearer Token 列表。
4. **推荐路线**：
   - **不做**一步到位的"本地优先多端同步"或"多用户协作"；
   - **建议做**分阶段路线：**Phase 1 只读 Web 端 → Phase 2 单主机读写 Web 端（局域网/桌面实例常开作服务）**；
   - Phase 3（独立服务器 + 操作日志同步）仅在"确有多设备离线/多人协作"硬需求时单独立项，参考 NextTodo 的 mutation log + seq + WebSocket 设计。
5. **不要**用 OneDrive/坚果云/Syncthing 直接同步 `vada.db`：WAL、并发写、绝对路径、附件目录都会导致数据损坏或丢失。

**一句话结论**：轻量 Web 可视化/远程编辑**推荐做**且可分期落地；真正的多端离线同步与多用户协作**当前不建议做**。

---

## 1. 调研范围与方法

- 阅读 NextTodo 服务端（`crates/server`）、核心领域层（`crates/core`）、Web 客户端（`apps/web`）的关键实现；
- 阅读 Vada 的 API 层、数据库层、应用启动、附件服务、前端数据层与 Tauri 配置；
- 只做只读分析，不修改任何代码、不执行构建。

---

## 2. 参考项目 NextTodo 架构解剖

### 2.1 技术栈与工程结构

| 维度 | NextTodo 实现 |
|---|---|
| 后端 | Rust + **axum 0.8**（启用 `ws`），单 SQLite 连接（`Arc<Mutex<Connection>>`）+ `spawn_blocking` |
| 前端 | React 19 + Vite + **wouter** 路由 + Capacitor（Android/iOS）+ PWA（workbox），**未使用 TanStack Query**，自研同步 Store |
| 共享层 | `crates/core`：领域模型、Mutation/Op 定义、看板/日历/重复规则等纯逻辑，前后端共享（ts-rs 导出 TS 类型） |
| 数据库 | SQLite（WAL、`user_version` 版本号 + `include_str!` 迁移数组） |
| 部署 | 单二进制服务端同时提供 `/api/v1`、`/mcp`，并可按 `with_web` 托管前端静态资源（预压缩 br/gzip） |

参考：`crates/server/Cargo.toml`、`crates/server/src/lib.rs`、`crates/server/src/db.rs`、`apps/web/package.json`。

### 2.2 路由与 API 设计

`crates/server/src/lib.rs` 中 `/api/v1` 聚合：

- 账号：`/auth/register|login|logout|password|verify`、`/me`、`/tokens`、`/invites`
- 同步：`/snapshot`、`/changes?since=`、`/mutations`、`/sync`（WebSocket）
- 文件：`/files/{id}`（GET/PUT）、`/export`、`/import`
- 设置与工具：`/settings`、`/tools`、`/ai/*`、`/local/sync*`
- MCP：独立 `route_service("/mcp")` + 独立鉴权中间件

统一错误体（`error.rs`）+ 统一 JSON 包裹（`Json<T>`）。静态资源托管在 `with_web` 中：页面路由回退 `index.html`，`/assets/*` 长缓存。

### 2.3 鉴权模型（值得借鉴）

参考 `crates/server/src/auth.rs`：

- `users` 表 + `tokens` 表；密码 **Argon2**，令牌 `nt_<43 base62>`，数据库只存 **SHA-256 哈希**；
- 令牌分 `kind = session | api`、`scope = read | write`；
- Web 端用 **HttpOnly + SameSite=Lax Cookie**（`nt_session`），App/脚本用 `Authorization: Bearer`；
- 注册需 **邀请码**；有 `is_admin`；改密码会踢掉其他 session，API token 保留；
- 登录失败用 dummy hash 保证耗时一致；Argon2 用信号量限制并发（2）；
- 每个请求实时查库校验令牌（支持即时吊销），`last_used_at` 有 60s 写回节流。

### 2.4 数据同步核心（最关键的参考）

参考 `crates/server/src/sync.rs`、`ws.rs`、`mutate/mod.rs`、`crates/core/src/ops.rs`：

- **写路径统一为 Mutation（操作日志）**：客户端提交 `{ id, ops[], today?, time? }`，服务端在一个事务里校验并应用所有 `Op`；
- **单调递增 `seq`**：每次改动记录到 `mutations` 表，`seq` 自增；
- **按用户分发 `deliveries`**：一条改动对每个可见用户生成"该用户视角的 effects"，共享文件夹成员变更触发 `resync`；
- **拉取接口**：
  - `GET /snapshot` 返回完整快照 + 当前 `seq`；
  - `GET /changes?since=` 返回增量；`since < pruned_seq` 返回 `resync`（日志已清理）；
- **推送**：WebSocket `/sync`，首帧 `hello { token|cookie, since, user }`，之后服务端推 `changes`，客户端发 `mutate` 收 `ack/reject`；
  - `Hub` 用 `tokio::broadcast` 按用户广播"有新变更"，连接再从库里读增量，保证不漏不乱序；
  - 心跳 ping/pong，75s 静默断开；每条推送前重新校验令牌；
- **幂等**：Mutation `id`（UUIDv7）重复提交返回首次结果，不重复应用；
- **冲突策略**：**服务端权威 + 操作语义**，不是通用 CRDT。客户端乐观更新 `base + outbox`，被 `reject` 则撤回该改动；列表类字段用显式 `assign/unassign` 这类操作避免覆盖。
- **客户端 Store**（`apps/web/src/sync/store.ts`）：`base`（服务端确认）+ `outbox`（本地未确认）+ `view`（两者合并），持久化到 IndexedDB；`socket.ts` 负责重连退避、`visibilitychange`/`online` 唤醒、`resync`。

> 这套设计的本质：**中心权威库 + 操作日志 + 增量序列 + 广播通知 + 客户端乐观重放**。它支撑了多设备、多用户、共享文件夹，但要求**所有写操作都改造成 Op**。

---

## 3. Vada 现状盘点

### 3.1 已有可复用资产

| 资产 | 位置 | 复用评估 |
|---|---|---|
| axum 服务生命周期 | `src-tauri/src/api/server.rs` | 可直接复用（独立 tokio task、优雅关闭、fail-soft） |
| 路由组织 | `src-tauri/src/api/routes/mod.rs` | 资源拆分清晰，可扩展 |
| 鉴权中间件骨架 | `src-tauri/src/api/auth.rs` | 可复用"解析 Bearer + 实时校验"，需扩展用户/scope |
| 统一错误与状态码 | `src-tauri/src/api/error.rs` | 直接复用（`{error:{code,message,details}}`） |
| 业务 Service 层 | `src-tauri/src/services/*` | 复用度高（Task/Project/Tag/…，依赖 SeaORM + data_dir） |
| SeaORM 实体与迁移 | `src-tauri/src/db/entities/*`、`migrations.rs` | 直接复用 |
| 现有 GET 路由 | `/projects`、`/tasks`、`/tags` 等 | 可作为 Phase 1 只读 Web 的数据源 |
| 前端 Query Key 设计 | `src/hooks/use*.ts` | 可平移为 HTTP 数据源 |

### 3.2 现有 API 能力边界

- REST 覆盖：projects、tasks（含 trash/reorder/complete）、tags、sub-tasks、project notes、project reviews、payment nodes、health；
- **仅 IPC、未暴露 REST**：focus（专注）、energy、reports（报告/版本/渲染）、project docs（文档/版本/关联）、task comments、task progress logs、reminders、water logs、settings、AI（对话/技能/记忆）、backup、attachments（上传/打开/定位）、floating ball、quick add 等；
- API 服务**只在桌面 App 运行时存在**（`lib.rs` setup 中按 `settings.api.enabled` 启动），不是独立服务器；
- REST 无 CORS 层（仅 MCP 子路由有 CORS），Web 跨源需新增；
- 鉴权：settings 中的 Bearer Token 列表，**无用户表、无 scope、无隔离**，所有 Token 等价。

### 3.3 桌面端假设清单（障碍）

| # | 假设 | 证据 | 对 Web/多端的阻碍 |
|---|---|---|---|
| D1 | 单机 SQLite 文件 + WAL + 双连接池 | `db/mod.rs`、`lib.rs` | 不能多主机共享；网盘同步不安全 |
| D2 | 单实例锁 | `lib.rs` 中 `tauri_plugin_single_instance` | 仅桌面；中心化后要保证"同一库只有一个写者进程" |
| D3 | 附件/项目文件存本地绝对路径 | `services/attachment_service.rs`、`projects.folder_path` | Web 无法访问宿主文件；路径不可移植 |
| D4 | `asset:` 协议 + CSP | `tauri.conf.json`（assetProtocol、`img-src asset:`） | Web 端无法使用，需 HTTP 文件路由 |
| D5 | 提醒弹窗/托盘/悬浮球/快捷录入/全局快捷键/开机启动 | `lib.rs`、`commands/*` | 纯桌面能力，Web 无对应（浏览器通知需 HTTPS + 授权） |
| D6 | 前端全量 `invoke` IPC + Tauri 事件 | `src/lib/tauri.ts`、`src/App.tsx` | Web 需 transport 抽象 + SSE/WS 重新实现刷新 |
| D7 | 无用户体系，Token 存在 settings | `api/auth.rs`、`db/models/settings.rs` | 无多租户隔离，不适合多用户 |
| D8 | 无全局变更日志/seq，只有文档级乐观锁 | `migrations.rs`、`project_doc.version` | 无法增量同步；并发写会互相覆盖 |
| D9 | 数据目录用户可迁移，DB 存绝对路径 | `utils/paths.rs`、`attachment_service.rs` | 多端路径不一致，备份/迁移脆弱 |
| D10 | AI/报告/导出依赖宿主进程与本地文件 | `services/report_service.rs`、`ai/*` | Web 端需在宿主执行或改造 |
| D11 | MCP/CLI 直连 SQLite 文件 | `cli/db.rs`、`api/mcp/*` | 多写者并发风险；中心化后需改走 API |
| D12 | 无部署运维设施 | 全仓库无 Docker/CI/TLS | 公网部署需补齐反向代理、TLS、备份、监控 |

---

## 4. 同步方案候选对比

| 方案 | 形态 | 数据一致性 | 成本 | 风险 | 适用场景 |
|---|---|---|---|---|---|
| **A. 桌面实例作服务器（局域网 Web 端）** | 桌面 App 常开，axum 对局域网提供 REST/静态页；浏览器直连 | 单一中心库，实时一致 | 中 | 宿主必须在线；鉴权弱；附件/事件需补齐 | 同一人、自家局域网、桌面常开 |
| **B. 独立中心服务器 + 单库** | 把后端从 Tauri 剥离为可部署服务；桌面/Web 都是客户端 | 单一中心库，强一致 | 高 | 架构重构、部署运维、多租户 | 多用户/长期产品化 |
| **C. 每端本地库 + 同步协议（操作日志/CRDT）** | 各端 SQLite，经服务器/网关同步 | 最终一致 | 很高 | 写路径全改、冲突语义、附件、tombstone | 多设备离线优先 |
| **D. 只读 Web 端** | 只读 SPA/报表页，复用 GET 接口或导出数据 | 只读快照 | 低 | 功能受限 | 手机查看、汇报展示 |
| **E. 文件级同步（网盘同步 vada.db）** | 同步 `%AppData%\Vada` | 不可控 | 低 | **数据损坏/丢失** | ❌ 不推荐 |

### 4.1 各方案要点

**A. 桌面实例作服务器**
- 复用：现有 axum Router、Service、GET 路由、Bearer 鉴权。
- 新增：静态 SPA 托管或 CORS、REST 覆盖写入子集、SSE/WS 刷新、附件下载/上传、按 Token 的读写 scope。
- 关键约束：**同一时刻只有一个宿主进程写这个 SQLite**；客户端不保留本地库，刷新即从宿主拉取。
- 结论：**性价比最高的"远程可用"方案**，但不是真正的多端离线。

**B. 独立中心服务器 + 单库**
- 需解除对 `AppHandle`、`data_dir`、OS 集成、settings-in-DB 的依赖；引入用户/租户、对象存储、部署流水线。
- 可选 SQLite（单写者）或 Postgres（多用户并发）。
- 结论：产品化方向，工程量大，需单独立项。

**C. 本地库 + 同步协议**
- 必须把当前"直接 CRUD"全部改造为"操作日志"（参考 NextTodo 的 `Op`），补 `seq/deliveries/mutation_id/tombstone`，重写所有前端写路径与乐观更新。
- CRDT 只适合富文本/文档内容（如 `project_docs`），不适合整个关系模型；且会牺牲 SQL 查询能力。
- 结论：**当前不建议**；若做，直接借鉴 NextTodo 架构而非自研。

**D. 只读 Web 端**
- 最小实现：复用 GET 路由 + 一个只读 Token；甚至可静态导出数据。
- 结论：最佳**第一步**，风险最低，可快速验证需求。

**E. 网盘同步数据库**
- SQLite 主库 + `-wal`/`-shm` 在同步盘上并发写必坏；附件绝对路径在多机不一致。
- 结论：**明确禁止**，仅可同步"备份 zip"，不可同步活动库。

---

## 5. 专项分析

### 5.1 冲突处理

| 阶段 | 策略 |
|---|---|
| Phase 1（只读） | 无写冲突 |
| Phase 2（单主机读写） | 行级 `updated_at`（或 `version`）乐观锁：更新时校验版本，不匹配返回 **409 `conflict`**，前端自动刷新后重试；列表字段（标签/子任务排序）用整体提交 + 版本号 |
| Phase 3（多端同步） | 操作日志 + 幂等 `mutation_id` + 服务端权威 + 显式 `add/remove` 操作；必要时对文档内容引入 CRDT |

> 现有 `project_docs` 已有 `version` 乐观锁，可作为 Phase 2 的范式推广到 tasks/projects。

### 5.2 数据迁移

- Phase 1/2：**不改变表结构**，直接复用同一 `vada.db`，风险最低。
- Phase 3/独立服务器：
  - 保留 UUID 主键与 ISO-8601 时间；
  - `schema_version` 作为握手依据，客户端/服务端版本不匹配时拒绝写入；
  - 附件从"绝对路径"迁移为"存储键（storage key）+ 元数据"，重写 `attachments.absolute_path` / `projects.folder_path`；
  - 提供一次性迁移工具 + 校验（行数、外键、附件校验和）。

### 5.3 附件与大文件

- 引入存储抽象：`LocalStorage`（桌面）与 `ObjectStorage`（S3/MinIO，服务端）；
- DB 存 `storage_key`、`size`、`content_type`、`checksum`，不再存绝对路径；
- HTTP 支持流式上传/下载、Range、大小上限、类型校验；Web 端用 multipart；
- 大文件后台传输 + 失败重试；避免一次性读入内存。

### 5.4 安全

- **传输**：公网必须 HTTPS（反向代理 + HSTS）；局域网也应 TLS。
- **鉴权**：引入用户表 + Argon2 密码 + 设备/API Token + `read/write` scope；登录限流。
- **多租户隔离**：所有查询强制带 `owner_id/tenant_id`，并写跨租户访问的单测；文件下载同样鉴权。
- **CSRF/CORS**：Cookie 方案需 `SameSite` + 校验 `Origin`；CORS 白名单；WS 校验同源（参考 NextTodo `same_origin`）。
- **密钥**：AI Key 只留服务端，绝不下发浏览器；日志脱敏。

### 5.5 部署与运维

- 形态：单二进制 axum + 静态 SPA；或 Docker；
- 数据库：单用户/小团队 SQLite 可接受（单写者）；多用户并发建议 Postgres；
- 反向代理（Caddy/Nginx）负责 TLS、压缩、限流；
- 备份：SQLite 用 `VACUUM INTO` 快照（项目已有经验）或 litestream；Postgres 用 `pg_dump`；
- 健康检查 `/api/v1/health`、结构化日志、启动时执行迁移、失败回滚；
- 桌面更新与服务端更新解耦。

---

## 6. 可行性结论

| 目标 | 结论 | 理由 |
|---|---|---|
| 浏览器/手机**只读**查看项目、任务、报表 | ✅ **推荐做**（Phase 1） | 复用 GET 路由，风险最低，价值明确 |
| 单用户、桌面常开、**局域网内读写** | ✅ **推荐做**（Phase 2） | 中心单库 + 乐观锁 + SSE 足够；成本可控 |
| 多台设备**各自离线**、最终一致 | ⚠️ **暂不做**（Phase 3 单独立项） | 需操作日志重构，工程量≈重写数据层 |
| 多用户协作 / 公网 SaaS | ⚠️ **暂不做** | 需账号体系、租户隔离、部署运维，属产品化项目 |
| 网盘直接同步 `vada.db` | ❌ **禁止** | 必然损坏数据 |

---

## 7. 推荐最小可行路径与分期

### Phase 0：需求定标与验证（0.5～1 天）

**任务**
- [ ] 与用户确认第 8 节的 8 个决策项；
- [ ] 记录决策到 `docs/PLAN.md` §七（决策记录）；
- [ ] 明确"宿主"是桌面实例还是独立服务器。

**交付物**：决策记录、范围说明（只读/读写、单用户/多用户、局域网/公网）。

**验证**：决策项全部有明确答案，无"待定"。

**退出条件**：用户批准本计划。

---

### Phase 1：只读 Web 端（最小可用，建议先做）

**范围**：项目列表/详情、任务列表/看板、报表查看；只读 Token；不涉及写与附件上传。

**任务**
- [ ] 新增只读 Token scope（或独立"只读 Token"开关）；
- [ ] axum 托管 Web 静态资源（`ServeDir` + SPA 回退），或独立静态站点 + CORS 白名单（二选一）；
- [ ] 提取前端 transport 抽象：`invoke` 与 `http` 双实现（仅覆盖只读查询）；
- [ ] 新增 Web 只读页面（复用现有组件与 Query Key，去掉 Tauri 插件依赖）；
- [ ] 图片/缩略图改走 HTTP 文件路由（替代 `asset:`）；
- [ ] 文档补充 `docs/API.md` 只读说明。

**验证**
- 桌面端与浏览器同时打开同一任务列表，数据一致；
- 断网/宿主离线时 Web 显示明确错误；
- `cargo test`、`pnpm test:run` 通过；
- 只读 Token 无法调用任何写接口（401/403）。

**规模估计**：2～4 天。

---

### Phase 2：单主机读写 Web 端（局域网，单用户）

**范围**：任务/项目/标签的增删改；附件下载；实时刷新；不做离线本地库。

**任务**
- [ ] 补齐 REST 写入覆盖（tasks/projects/tags/subtasks，复用 Service）；
- [ ] 行级乐观锁：`updated_at`/`version` 校验，冲突返回 409；
- [ ] 事件刷新：把 `app.emit("task:updated")` 抽象为广播（SSE 或 WebSocket），桌面与 Web 共用；
- [ ] CORS 白名单 + 预检；
- [ ] 附件只读下载路由（流式、鉴权、Range）；
- [ ] 审计/日志：区分来源（桌面 IPC / Web / API Token）。

**验证**
- 桌面与两个浏览器同时编辑同一任务：后写者收到 409 并自动刷新，最终一致；
- 任一写操作在 1～2 秒内反映到其他客户端（SSE/WS）；
- 跨源请求按白名单放行，非白名单被拒；
- 并发压测（同一任务 10 次更新）无脏写、无 500。

**规模估计**：1～2 周。

---

### Phase 3（可选，单独立项）：独立服务器 + 操作日志同步

**触发条件**：确有多设备离线/多用户协作硬需求，且 Phase 2 无法满足。

**任务（概览）**
- [ ] 拆分 `vada-server` crate，解除 Tauri/AppHandle/data_dir 依赖；
- [ ] 引入用户/租户/scope；
- [ ] 写路径改造为 Mutation/Op + `seq` + `deliveries`；
- [ ] WebSocket 同步协议（参考 NextTodo `sync.rs`/`ws.rs`）；
- [ ] 附件对象存储与迁移工具；
- [ ] 部署（Docker/反代/TLS/备份/监控）。

**验证**：离线编辑→上线收敛；冲突可解释；跨租户不可见；备份可恢复。

**规模估计**：数周～数月，建议单独立项。

---

## 8. 需要用户决策的取舍

| # | 决策项 | 选项 | 影响 |
|---|---|---|---|
| Q1 | 目标形态 | 只读查看 / 单用户读写 / 多用户协作 | 决定做不做 Phase 2/3 |
| Q2 | 宿主 | 桌面实例常开 / 独立服务器 | 决定部署与运维成本 |
| Q3 | 网络范围 | 局域网 / 公网 | 决定 TLS、鉴权强度、合规 |
| Q4 | 是否需要离线 | 不需要 / 多端离线最终一致 | 决定是否 Phase 3 |
| Q5 | 附件 | 仅桌面 / Web 可下载 / Web 可上传 | 决定存储抽象与文件路由 |
| Q6 | 产品重心 | 桌面优先（Web 附属）/ B/S 为主 | 决定是否剥离 Tauri |
| Q7 | 鉴权 | 继续单 Token / 引入账号+scope | 决定安全改造量 |
| Q8 | 部署环境 | 自有服务器 / 云 / 内网 / 无 | 决定运维方案与预算 |

**建议默认答案（若用户无特别偏好）**：Q1=单用户读写、Q2=桌面实例常开、Q3=局域网、Q4=不需要离线、Q5=Web 可下载、Q6=桌面优先、Q7=先加只读/读写 scope 再考虑账号、Q8=内网。

---

## 9. 风险与备选

| 风险 | 影响 | 缓解 |
|---|---|---|
| 桌面宿主未开机 | Web 不可用 | 明确提示；后续可迁移到常驻服务器 |
| 绝对路径迁移失败 | 附件丢失 | 迁移前全量备份；迁移工具带校验与回滚 |
| 乐观锁覆盖不全 | 并发脏写 | 统一封装 `version` 校验；集成测试覆盖 |
| SSE/WS 刷新遗漏 | UI 不一致 | 事件 + 定期兜底轮询（如 30s） |
| 鉴权过弱 | 数据泄露 | 局域网也启用 Token + TLS；读写 scope 分离 |
| 直接改造成多端同步 | 项目失控 | 严格分期；Phase 3 单独立项评审 |

**备选方案**
- 若只想要"手机看数据"：Phase 1 只读 + PWA 即可，不做 Phase 2。
- 若想要"多设备离线"：不在此架构上硬做，直接以 NextTodo 架构为蓝本另起服务端项目。

---

## 10. 参考文件索引

### NextTodo
- `crates/server/src/lib.rs`（路由聚合、静态托管、Hub）
- `crates/server/src/auth.rs`（账号/令牌/密码）
- `crates/server/src/sync.rs`（snapshot/changes/mutations）
- `crates/server/src/ws.rs`（WebSocket 同步协议）
- `crates/server/src/mutate/mod.rs`（Mutation 应用与记录）
- `crates/server/src/db.rs`（连接、迁移、快照）
- `crates/core/src/ops.rs`（Op/Mutation 定义）
- `apps/web/src/sync/store.ts`（base+outbox 乐观同步）
- `apps/web/src/sync/socket.ts`（重连/唤醒/resync）

### Vada
- `src-tauri/src/api/server.rs`（axum 生命周期）
- `src-tauri/src/api/routes/mod.rs`（路由）
- `src-tauri/src/api/auth.rs`（Bearer 鉴权）
- `src-tauri/src/api/error.rs`（统一错误）
- `src-tauri/src/api/state.rs`（ApiState）
- `src-tauri/src/db/mod.rs`、`db/migrations.rs`（数据库与迁移）
- `src-tauri/src/lib.rs`（启动、单实例、提醒、API 启动）
- `src-tauri/src/utils/paths.rs`（数据目录）
- `src-tauri/src/services/attachment_service.rs`（附件绝对路径）
- `src-tauri/tauri.conf.json`（asset 协议、CSP）
- `src/lib/tauri.ts`、`src/App.tsx`（IPC 与事件刷新）
