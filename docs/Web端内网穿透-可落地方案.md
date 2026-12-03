# 桌面内嵌 Web 服务 + 内网穿透：可落地方案

> 状态：**待用户批准**（仅规划，未改动任何代码）
> 制定日期：2026-12-02
> 适用目标：**Vada 桌面进程内启动一个本机 Web 服务，本机浏览器与"内网穿透后的手机浏览器"访问同一份数据，完成查看 / 新增 / 修改任务等日常操作。**
>
> 与 [`Web端与多客户端同步-调研与实施计划.md`](./Web端与多客户端同步-调研与实施计划.md) 的区别：
> - 本文：**单实例桌面 + 单库 + 浏览器远程访问**（无多端本地库、无离线最终一致、无独立服务器）。
> - 前文：多客户端离线同步 / 多用户协作的可行性评估，本文不适用。

---

## 0. 结论摘要

1. **架构可行**：axum 已在桌面进程内运行（`ApiServer`），共享同一 SeaORM/r2d2 连接池与 Service 层；在其上挂静态 SPA + 受控路由即可。
2. **不要与现有 API 共用暴露面**：现有 `/api/v1` 只适合本机/可信脚本。公网穿透必须使用**独立监听端口 + 白名单路由**（Web Router），只暴露任务/项目/标签的最小读写集合。
3. **必须补真正的登录态**：当前只有 settings 里的明文 Bearer Token 列表，无 scope、无会话、无防爆破。需要 **单管理员口令（Argon2）+ HttpOnly 会话 Cookie + 登录限流**，参考 NextTodo 的密码/令牌/会话做法。
4. **静态前端**：复用现有 React 代码库，增加 **web 构建入口**，产物用 `rust-embed`/`include_dir` **嵌入二进制**，由 axum 以同源方式提供；不要外置可篡改目录，也不要让手机端访问 Vite dev server。
5. **数据通路**：同进程直接读写同一 SQLite 是最简单且一致的路径；重点不是"多进程"，而是**写事务要短、并发写要限时、Web 写要做乐观锁与幂等**。
6. **最大风险来自公网**：未授权访问、路径遍历（现有项目名清洗未处理 `..`）、附件/文件系统接口误暴露、登录爆破。必须严格执行第 5 节硬性防护清单。
7. **推荐分期**：Phase 1 只做「登录 + 看任务 + 改状态 + 新增任务」；Phase 2 补编辑/筛选/实时刷新/PWA；附件与报告等放 Phase 3 或不做。
8. **推荐穿透工具**：优先 **Cloudflare Tunnel（可叠加 Cloudflare Access）** 或 **Tailscale Funnel**；不建议路由器端口映射 + HTTP，也不建议把现有 1421 API 直接暴露。

---

## 1. 架构判断

### 1.1 桌面进程内挂 axum 是否可行

**可行，且是当前最省事的路径。**

- `src-tauri/src/api/server.rs` 已在 Tauri setup 中以独立 tokio task 启动 axum，支持优雅关闭与 fail-soft；
- `ApiState` 持有同一 `DbPool`、`DatabaseConnection`、`SettingsService`、`data_dir`、`AppHandle`；
- 桌面 IPC 与 HTTP 共用同一 Service 层，返回 DTO 一致（`docs/API.md` 已声明）；
- 因此 Web 请求 = 同一进程内的另一条入口，不存在"第二个进程抢 SQLite 文件"的问题。

需要考虑的仅是**新增一个受控监听器**，而不是重写后端。

### 1.2 静态前端从哪来

| 方案 | 做法 | 优点 | 缺点 | 建议 |
|---|---|---|---|---|
| A. 嵌入二进制 | Vite 增加 `web` 构建目标，产物用 `rust-embed`/`include_dir` 编译进 exe，axum `ServeDir` 等价回退 | 单文件、不可篡改、版本一致、无路径问题 | exe 体积增加；需新增轻量依赖 | ✅ **推荐** |
| B. 安装目录资源 | 产物放安装目录，`app.path().resource_dir()` 读取 | 不增 exe 体积；可热更新 | 路径/权限/篡改/丢失风险 | 备选 |
| C. 独立 dev server | 开发时 Vite 1420，生产仍用 A/B | 调试方便 | 生产不可用；跨源 CORS | 仅开发 |

**推荐组合**：
- **生产**：方案 A（嵌入）。
- **开发**：Vite 起 `web` 模式 dev server，`/api` 代理到 axum，避免 CORS；或直接用 `ServeDir` 指向 `dist-web`。
- 不引入 NextTodo 的预压缩静态托管也可；若要体积优化，可后续加 br/gzip 预压缩。

### 1.3 单实例与端口冲突

- **单实例**：`tauri_plugin_single_instance` 已保证只有一个桌面进程，因此只有一个内嵌服务实例，天然避免"同机多开抢端口"。
- **端口冲突**：
  - 现状：API 默认 `1421`，而 `vite.config.ts` 的开发 HMR 也用 `1421` → **开发期已存在潜在冲突**；
  - 建议新增独立的 **Web 端口（默认 1422）**，与 API 1421、Vite 1420/1421 错开；
  - 绑定失败时**不要静默改用随机端口**（穿透配置依赖固定端口），应在设置页给出明确错误与"检测可用端口"按钮，由用户确认后写入配置；
  - 绑定地址固定 `127.0.0.1`，由穿透客户端从本机连入；**不要**为穿透而绑定 `0.0.0.0`。
- **防火墙**：绑定 `0.0.0.0` 才触发 Windows 防火墙提示；推荐 `127.0.0.1` 可避免误暴露。

### 1.4 双路由（关键设计）

不要让穿透端口复用完整 API。建议：

```
127.0.0.1:1421  →  现有完整 API（脚本/MCP/本机），保持现状，不对外
127.0.0.1:1422  →  Web SPA + Web Router（白名单），穿透指向这里
```

- 若坚持单端口，则必须在同一 Router 内按路径严格分流，并禁止以下路由：`/mcp`、备份/恢复、设置写入、AI、导出/导入、附件路径类、`util_open`、报告生成。
- 推荐**双端口**：实现简单、审计清晰、误暴露概率最低。

---

## 2. 数据通路

### 2.1 同进程直接读写同一 SQLite

**这是正确且最简单的选择**，但要注意：

| 关注点 | 现状 | 建议 |
|---|---|---|
| 连接池 | r2d2（8）+ SeaORM（8），均配置 WAL / busy_timeout 5s / foreign_keys / synchronous=NORMAL | 保持；Web 请求复用同一池，不新建池 |
| 并发写 | SQLite 单写者；WAL 允许读写并行 | 写事务尽量短；禁止跨 `await` 长期持有事务；批量操作放在单事务内 |
| 锁冲突 | 并发写超过 5s 会 `SQLITE_BUSY` | 对高频写（状态切换、排序）做前端串行/合并；冲突返回 409 由前端重试 |
| 长任务 | 备份/恢复/报告/导入可能长耗时 | 一律 `spawn_blocking` 或独立连接；恢复仍需重启流程（现有 `.restore_pending` 机制），Web 端只做提示 |
| 一致性 | 桌面与 Web 同库同 Service | 一致；桌面 UI 通过现有 `*:updated` 事件刷新，Web 需自己的刷新通道（见 2.4） |
| CLI/MCP 并发 | CLI 直连 SQLite 文件 | 保持 WAL；避免在 Web 高峰做大批量 CLI 写；长期可让 CLI 改走 API |

> 结论：**不需要为 Web 单独建库、也不需要引入 Postgres**。单用户场景下 SQLite 足够。

### 2.2 乐观锁与幂等（Web 写必备）

- **乐观锁**：给 `tasks`（后续 projects/tags）增加/复用 `updated_at` 或 `version`；`PATCH` 携带客户端读到的版本，不匹配返回 **409 `conflict`**，前端刷新后重试。避免手机与桌面同时编辑导致静默覆盖。
- **幂等**：移动网络重试很常见。`POST /tasks` 建议支持**客户端生成 UUID**（或 `Idempotency-Key` 头），服务端已存在则返回既有资源，避免重复任务。
- 现有 `project_docs` 已有 `version` 乐观锁，可作为范式复制到任务。

### 2.3 复用现有 React 还是单独轻量前端

| 方案 | 优点 | 缺点 | 建议 |
|---|---|---|---|
| 复用现有 React + web 入口 | 组件/样式/业务一致；维护一套 UI | 需处理 Tauri 依赖与桌面布局；包体较大 | ✅ **推荐（Phase 1-2）** |
| 单独轻量前端 | 手机体验可极致优化；包小 | 双份 UI/逻辑，长期分叉 | 仅当移动端成为主战场时 |

落地方式：
- 新增 `src/main.web.tsx`（或 `vite --mode web` 条件入口），不引入 Tauri 插件；
- 路由裁剪：只挂任务台/任务详情/登录；隐藏项目文档、报告、AI、备份、设置等入口；
- 用 `isTauri` 能力开关控制桌面专属功能。

### 2.4 Transport 抽象层（`invoke` → HTTP）

现状：`src/lib/tauri.ts` 的 `call<T>(cmd,args)` 直接 `invoke`；事件用 `@tauri-apps/api/event` 的 `listen`。

设计：

```
src/lib/transport.ts
  interface Transport {
    call<T>(op: string, args?: Record<string, unknown>): Promise<T>;
    subscribe(topic: string, cb: () => void): () => void;  // 变更通知
  }

src/lib/transport.tauri.ts   // invoke + listen
src/lib/transport.http.ts    // fetch + EventSource(SSE) / 轮询
src/lib/commandMap.ts        // op 名 → HTTP 映射表（集中维护）
```

要点：
- **集中映射**：`call("task_list", {filter}) → GET /api/v1/tasks?...`；`call("task_complete", {id}) → POST /api/v1/tasks/{id}/complete`。
- **未映射即拒绝**：映射表外的命令在 Web 端抛 `unsupported_on_web`，天然避免误调用桌面能力。
- **分阶段补齐**：Phase 1 只需 `task_list / task_get / task_create / task_complete / task_reopen / project_list / tag_list`。
- **变更通知**：
  - 推荐 **SSE**（`GET /api/v1/events`，服务端单向推送 `{type:"task"|"project"|"tag"}`），客户端收到即 `invalidateQueries`；
  - 穿透/代理需关闭缓冲（`X-Accel-Buffering: no`；Cloudflare 支持 SSE）；
  - 若 SSE 在所选隧道下不稳定，退化为 **15s 轮询 + 本地操作后立即刷新**。
- **上传/下载**：Phase 1 不做；后续用 `multipart/form-data` + 流式响应，见 5.3。

> 桌面端写操作已调用 `state.app.emit("*:updated")`；Web 写也会触发同一 emit，所以**桌面 UI 会自动刷新**。只需额外把事件同时发布到 SSE 总线，供浏览器订阅。

---

## 3. 认证与暴露面（内网穿透 = 公网，重点）

### 3.1 从 NextTodo 借什么

| NextTodo 能力 | 是否借 | 说明 |
|---|---|---|
| Argon2 密码哈希 + 并发信号量 | ✅ | 防 CPU 打满；登录失败用 dummy hash 保持耗时一致 |
| 随机令牌 + 数据库只存 SHA-256 | ✅ | 会话/设备令牌都不落明文 |
| `session` / `api` 两类令牌 | ✅ | 浏览器用 session；脚本继续用 api token |
| `read` / `write` scope | ✅ | Web 会话默认 `write`，可提供只读模式 |
| HttpOnly + SameSite Cookie | ✅ | 浏览器端不接触令牌 |
| 实时校验（支持即时吊销） | ✅ | 每次请求校验会话有效性 |
| 邀请码 / 多用户 | ❌ | 单用户场景不需要 |
| 共享文件夹 / deliveries | ❌ | 不适用 |
| 同源校验（WS） | ✅ 借鉴到 API 的 Origin 校验 | 防 CSRF |

### 3.2 推荐认证模型（单管理员）

- **账号**：单管理员。首次启用 Web 时**强制设置访问口令**（≥12 位），Argon2 哈希存 DB/settings。
- **登录**：`POST /api/v1/web/login { password, device? }`
  - 成功 → 生成 256-bit 随机会话令牌，DB 存 SHA-256 哈希 + 过期时间 + 设备名；
  - Set-Cookie：`__Host-vada_session=<token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=...`（http 本地调试时可临时去掉 `Secure`）；
  - `__Host-` 前缀要求：Secure + Path=/ + 无 Domain，适配自定义穿透域名。
- **会话**：
  - 默认 7 天；可"记住此设备"延长至 30 天；滑动续期需限频；
  - `POST /web/logout` 删除当前会话；`POST /web/sessions/revoke-all` 全部失效；
  - 改口令 → 吊销所有会话。
- **轮换**：登录即轮换；会话令牌定期轮换（可选）；访问口令可一键重置。
- **现有 Bearer Token**：保留给 CLI/脚本/MCP，**不用于浏览器**；如需只读分享，可另建只读 token 并限制路由。
- **登录体验**：手机浏览器输入一次口令即可；可选 TOTP（Phase 3）。

### 3.3 HTTPS / 反向代理要求

- **公网必须 HTTPS**：由穿透服务在边缘终止 TLS（Cloudflare Tunnel、Tailscale Funnel、ngrok 均自带域名证书）。
- 后端始终按 HTTP 处理，但需要：
  - 识别 `X-Forwarded-Proto: https` 决定是否加 `Secure`（或直接始终加，localhost 调试除外）；
  - 信任并转发 `Host`、`X-Forwarded-For`（用于限流分桶，注意伪造，取最左可信）；
  - 关闭响应缓存（`Cache-Control: no-store` 用于 API；静态资源可长缓存）。
- 不建议自建 frp 且不做 TLS；若自建，必须在 frp 层配置 TLS 与鉴权。

### 3.4 暴力破解与限流

- 登录：**每 IP + 全局**双维度令牌桶（如 5 次/分钟/IP，失败指数退避），连续失败锁定 10 分钟；
- Argon2 验证并发限制（信号量 2），防 CPU 耗尽；
- 所有请求：body 大小上限（如 JSON 256KB）、请求超时、连接数上限；
- 记录登录成功/失败审计日志（IP、时间、UA），**不记录口令/令牌**；
- 可选：Cloudflare Access / Tailscale 身份层作为第二道门。

### 3.5 CORS 与 CSRF

- **同源部署**（SPA 与 API 同端口同域）→ **不需要 CORS**；
- 若拆分源：
  - `Access-Control-Allow-Origin` 精确白名单（禁止 `*` 配合 credentials）；
  - `Access-Control-Allow-Credentials: true`；
  - 预检缓存。
- **CSRF**：
  - `SameSite=Lax` 已挡住大多数跨站表单 POST；
  - 仍对所有**写请求**校验 `Origin`/`Referer` 必须与请求 Host 同源；
  - 可加自定义头 `X-Requested-With: vada-web`（跨站无法自定义头而不触发预检）；
  - Bearer 请求（CLI）不受 CSRF 影响，无需 Origin。

### 3.6 穿透域名下的 Cookie 属性

| 属性 | 取值 | 说明 |
|---|---|---|
| Name | `__Host-vada_session` | 禁止 Domain、强制 Path=/、强制 Secure |
| HttpOnly | 是 | JS 不可读，降低 XSS 窃取 |
| Secure | 是（https） | 本地 http 调试可临时关闭 |
| SameSite | `Lax` | 同源 XHR 正常；跨站顶层导航也安全 |
| Path | `/` | 配合 `__Host-` |
| Max-Age | 7d / 30d | 可配置 |
| Domain | 不设置 | host-only，避免子域污染 |

> 若未来 API 与页面分属不同站点（非同一注册域），才需要 `SameSite=None; Secure`；本方案不采用。

### 3.7 最小权限划分（只暴露必要写接口）

**Web Router 允许（Phase 1）**：

```
GET  /api/v1/health                 # 公开
POST /api/v1/web/login              # 公开（限流）
POST /api/v1/web/logout
GET  /api/v1/me                     # 当前会话信息
GET  /api/v1/events                 # SSE（会话鉴权）
GET  /api/v1/tasks                  # 列表/筛选
GET  /api/v1/tasks/:id
POST /api/v1/tasks                  # 新增（支持客户端 id）
PATCH/api/v1/tasks/:id              # 基础字段 + 乐观锁
POST /api/v1/tasks/:id/complete
POST /api/v1/tasks/:id/reopen
POST /api/v1/tasks/:id/status
GET  /api/v1/projects               # 只读（下拉用）
GET  /api/v1/tags                   # 只读（下拉用）
```

**Web Router 明确禁止**（即使已存在）：

- `/mcp`、`/api/v1/settings*`、备份/恢复、导出/导入；
- `/api/v1/projects` 的 `POST/PATCH/DELETE`（Phase 1 只读；若需要，Phase 2 再评估）；
- 附件上传/打开/定位、`util_open`、报告生成/渲染、AI、能量、专注、文档、评论、进展；
- 任何接受"文件路径/文件名"的参数。

> 实现上建议新建 `build_web_router()`，与 `build_router()` 并存；**不要**通过"给完整 Router 加中间件"来限制，避免遗漏。

---

## 4. 穿透风险与硬性防护

### 4.1 具体威胁

| 威胁 | 说明 | 缓解 |
|---|---|---|
| 未授权访问 | 端口暴露且无登录/弱口令 | 强制登录 + 强口令 + 限流 + 可选第二层身份（Cloudflare Access/Tailscale） |
| 路径遍历 | 项目名清洗 `sanitize_folder_name` 未处理 `.`/`..`/保留名，`data_dir.join("../..")` 可越界建目录 | 校验并 canonicalize；拒绝 `.`/`..`/空名/Windows 保留名/控制字符；断言结果以 data_dir 开头 |
| 附件/文件读取 | 当前 REST 未暴露附件，但未来若加下载，`absolute_path` 可被构造读取 | 只允许按附件 ID 查库取路径；`canonicalize` 后校验前缀；禁止用户传路径 |
| 文件系统能力 | Web 页面不在 Tauri WebView 中，**无法调用 Tauri IPC/插件**（剪贴板、fs、shell、dialog 均无 `window.__TAURI__`） | 保持"浏览器只经 HTTP"；不要把 WebView 导航到穿透 URL；不要提供 `util_open` 类端点 |
| 静态资源穿越 | 自实现静态服务时可能 `..` 越界 | 用成熟 `ServeDir`/嵌入资源；拒绝点文件；不开启目录列表 |
| 暴力破解 | 公网登录接口可被撞库 | 限流 + 锁定 + Argon2 并发上限 + 审计 |
| CSRF | Cookie 会话被跨站利用 | SameSite=Lax + Origin 校验 + 自定义头 |
| XSS 窃取 | 会话在 HttpOnly，但仍可能借 XSS 发起请求 | CSP 严格（无 inline script）、输出转义、依赖审计 |
| 供应链/隧道 | 隧道商日志、域名劫持、免费域名随机 | 选可信服务商；固定自定义域名；开启 Access 策略 |
| DoS | 昂贵接口（AI/报告/备份）被刷 | 不暴露这些路由；全局限流与体积限制 |
| 信息泄露 | 错误堆栈泄露路径 | 对外统一 `{error:{code,message}}`，不返回堆栈 |

### 4.2 硬性防护清单（Must）

- [ ] **默认关闭** Web 服务；启用时强制设置访问口令，并在 UI 二次确认"将暴露到公网"。
- [ ] Web 端口 `127.0.0.1`，由穿透客户端连接；不绑定 `0.0.0.0`。
- [ ] 独立 `build_web_router()`，白名单路由；MCP/设置/备份/AI/附件/导出/报告**不挂载**。
- [ ] 全站（除 health/login）要求有效会话；会话每次请求校验。
- [ ] Cookie 使用 `__Host-` + HttpOnly + Secure + SameSite=Lax。
- [ ] 登录限流 + 失败锁定 + Argon2 并发限制 + 审计日志。
- [ ] 所有写请求校验 Origin；JSON body 上限；请求超时。
- [ ] 项目名/文件名输入清洗：拒绝 `..`、空、保留名、控制字符；路径 `canonicalize` 后必须位于 `data_dir` 内。
- [ ] 静态资源：禁止目录列表与点文件；SPA 回退仅对非 `/api` 路径。
- [ ] 安全响应头：`Content-Security-Policy`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`frame-ancestors 'none'`。
- [ ] 对外错误统一结构，不泄露内部路径/堆栈。
- [ ] 提供"一键停用 Web 服务"入口；停用后端口立即关闭。
- [ ] 启用前自动做一次数据库快照（复用现有备份能力），并提示如何恢复。
- [ ] 隧道侧：优先 Cloudflare Access / Tailscale；关闭缓存；必要时 IP/地区限制。

---

## 5. 手机端体验

### 5.1 响应式布局

- 断点：`<640px` 单列；隐藏桌面侧栏，改底部导航（任务 / 项目 / 新增 / 我的）。
- 触控目标 ≥ 44×44px；列表行高 ≥ 56px。
- **重要**：Vada 现有多处"悬停才显示操作按钮"，触屏无 hover → 用 `@media (hover: none)` 常显关键按钮，或长按弹出菜单。
- 安全区：`env(safe-area-inset-*)`；高度用 `100dvh` 适配 iOS 地址栏。
- 视图默认 **列表**；时间轴/看板在手机上默认折叠（拖拽在触屏体验差）。

### 5.2 触屏交互

- 任务列表：点击行进入详情；左侧圆形复选框点按切换完成；右滑可删除/改期（可选）。
- 快捷新增：底部固定输入条或 FAB；`title` 必填，项目/日期可选。
- 截止时间：优先原生 `<input type="datetime-local">` 或底部选择器（sheet），避免桌面 `DateTimePicker` 的 hover 交互。
- 键盘：输入框 `inputmode`/`enterkeyhint="done"`；提交后收起键盘。

### 5.3 离线降级

- **只读缓存**：TanStack Query `persistQueryClient` + IndexedDB/localStorage；断网时展示上次数据 + 顶部"离线"条。
- **写操作**：
  - 状态切换/完成：可乐观更新并加入重试队列（带幂等键）；
  - 新增任务：建议**要求在线**；若离线排队，必须携带客户端 UUID，联网后重放，服务端按 id 幂等。
- 不做"本地库 + 冲突合并"；离线能力仅限"缓存 + 简单重试"。

### 5.4 是否需要 PWA

- **建议做**（Phase 2）：可添加到主屏、全屏无地址栏、启动更快；穿透域名已提供 HTTPS，满足 PWA 前提。
- 组成：`manifest.webmanifest`（name/icons/display=standalone/theme_color）+ Service Worker（应用壳缓存，API 用 network-first）。
- 注意：iOS 对 PWA 存储有清理策略、无后台同步；不要依赖离线写。

---

## 6. 分期与验收

### Phase 0：决策与安全基线（1-2 天）

- 确认第 7 节决策项；
- 设计 `settings.web`（enabled/port/bind/allow_public/session_ttl/password_hash 等）；
- 设计 `build_web_router()` 与登录/会话；
- 先修复 `sanitize_folder_name` 的 `..`/保留名问题（即使暂不暴露项目写）；
- 输出威胁模型与防护清单。

**验证**：评审通过；无代码行为变化（或仅内部重构）。

### Phase 1：MVP（3-5 天）

**范围**：登录 + 任务列表/详情（只读）+ 切换完成状态 + 新增任务（标题/截止/项目）。

任务：
- [ ] Web 服务配置与独立端口；
- [ ] 登录 / 登出 / 会话 Cookie / 限流；
- [ ] `build_web_router()` 白名单；
- [ ] web 构建入口 + 嵌入静态资源 + SPA 回退；
- [ ] transport 抽象 + command 映射（任务子集）；
- [ ] 任务列表/详情/完成/新增页面（响应式）；
- [ ] 刷新：SSE 或 15s 轮询；
- [ ] 乐观锁（任务 `updated_at`）+ 409 处理；新增幂等。

**验收**：
- 手机经穿透打开，必须登录才能看到数据；
- 连续错误口令触发限流/锁定；
- 桌面与手机同时改同一任务，后写者收到 409 并刷新后成功；
- 手机新增任务在桌面 2s 内出现；
- `/mcp`、`/settings`、备份、附件路径均返回 404/403；
- 构造 `name = ".."` 的项目创建被拒绝（若暴露）或路径断言失败被拦截；
- 断网时展示缓存与离线提示。

### Phase 2：日常编辑（1-2 周）

- 任务字段编辑（标题/优先级/日期/标签/项目移动）、筛选、搜索、排序；
- 项目/标签下拉与轻量管理；
- SSE 稳定化、PWA、离线重试队列；
- 审计日志与"会话管理"页面；
- 可选：附件**只读下载**（按 ID，严格鉴权 + 路径校验）。

**验收**：移动端 Lighthouse 可用性 ≥ 90；常见编辑路径无 500；并发编辑可解释；附件越权/穿越测试通过。

### Phase 3：完整版（可选，2-4 周）

- 附件上传（安全存储、大小/类型限制、流式）；
- 报告只读查看；
- TOTP 两步验证、Cloudflare Access 集成；
- 多设备会话管理、只读分享链接（可选）。

**明确非目标**：MCP、AI 对话、备份/恢复、系统文件打开、悬浮球/托盘/全局快捷键、多用户共享。

---

## 7. 需要用户决策的取舍

| # | 决策项 | 选项 | 推荐 |
|---|---|---|---|
| Q1 | Web 端口 | 独立 1422 / 复用 1421 | **独立 1422**（1421 保留本机 API） |
| Q2 | 穿透工具 | Cloudflare Tunnel / Tailscale Funnel / ngrok / frp 自建 | **Cloudflare Tunnel（+Access）**；备选 Tailscale |
| Q3 | 认证方式 | 单管理员口令+会话 / 复用 Bearer / 隧道商 SSO | **口令+会话**（可选叠加 Access） |
| Q4 | 前端形态 | 复用现有 React + web 入口 / 单独轻量前端 | **复用现有 React** |
| Q5 | Web 写范围 | 仅任务 / +项目标签 / 更多 | Phase 1 **仅任务**；Phase 2 再加项目标签 |
| Q6 | 附件 | 禁止 / 只读下载 / 上传下载 | Phase 1-2 **禁止**；Phase 3 再评估只读下载 |
| Q7 | PWA | 是 / 否 | **Phase 2 做** |
| Q8 | 首次启用 | 强制设口令+二次确认 / 可选 | **强制** |
| Q9 | 两步验证 | 现在 / Phase 3 / 不做 | **Phase 3** |
| Q10 | 域名 | 隧道随机域名 / 自有域名 | **自有域名**（稳定、可加 Access） |

**建议默认组合**：独立 1422 + Cloudflare Tunnel（自有域名）+ 单管理员口令会话 + 复用 React + 仅任务写 + 禁附件 + Phase 2 上 PWA。

---

## 8. 风险与备选

| 风险 | 影响 | 缓解 |
|---|---|---|
| 桌面未运行/休眠 | 手机不可用 | UI 明确提示；可后续考虑常驻小服务（仍非独立服务器） |
| 隧道缓冲导致 SSE 不实时 | 数据延迟 | 关闭缓冲；退化为轮询 |
| 口令泄露 | 数据泄露 | 强口令 + 限流 + 会话吊销 + 可选 TOTP/Access |
| 端口被占用 | Web 起不来 | 明确报错 + 端口检测；不静默改端口 |
| 路径遍历 | 任意目录写入 | 严格清洗 + canonicalize + 前缀断言 + 单测 |
| 移动端交互与桌面冲突 | 体验差 | web 专用路由/样式；`hover: none` 适配 |
| 误暴露完整 API | 高危 | 双 Router + 白名单 + 启动自检（列出已挂载路由） |

**备选**：
- 若只想要"手机看任务"：Phase 1 只读 + PWA，不做写。
- 若不放心公网：只用 Tailscale（私有网络，不暴露公网）。

---

## 9. 参考文件

- `src-tauri/src/api/server.rs`（axum 生命周期）
- `src-tauri/src/api/routes/mod.rs`（现有路由）
- `src-tauri/src/api/auth.rs`（现有 Bearer 鉴权）
- `src-tauri/src/api/state.rs`（ApiState：db/sea/settings/data_dir/app）
- `src-tauri/src/api/error.rs`（统一错误）
- `src-tauri/src/db/mod.rs`（双连接池与 PRAGMA）
- `src-tauri/src/db/models/settings.rs`（`ApiConfig` / `ApiToken` / `McpConfig`）
- `src-tauri/src/services/project_service.rs`（`sanitize_folder_name`、项目目录创建）
- `src-tauri/src/services/attachment_service.rs`（附件绝对路径）
- `src-tauri/src/utils/paths.rs`（数据目录）
- `src-tauri/tauri.conf.json`（asset 协议、CSP、打包）
- `src-tauri/Cargo.toml`（axum 0.7、tower-http 0.6 features 仅 trace/cors）
- `vite.config.ts`（1420 dev / 1421 HMR，与 API 默认端口冲突）
- `src/lib/tauri.ts`、`src/App.tsx`（IPC 与事件刷新）
- NextTodo：`crates/server/src/auth.rs`、`ws.rs`、`sync.rs`；`apps/web/src/sync/*`（认证/推送/乐观更新参考）
