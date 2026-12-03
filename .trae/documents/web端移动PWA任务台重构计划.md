# Web 端移动 PWA 任务台重构计划

> 目标版本：`2.35.0`（MINOR）
> 制定日期：2026-12-03
> 关联现状：[`src-tauri/src/api/web/mod.rs`](../../src-tauri/src/api/web/mod.rs)、[`src-tauri/src/api/web/app.html`](../../src-tauri/src/api/web/app.html)、[`src-tauri/src/api/web/handlers.rs`](../../src-tauri/src/api/web/handlers.rs)

---

## 一、目标与范围

### 1.1 目标

把当前只能「看列表 / 加任务 / 改完成」的 `127.0.0.1:1422` Web 端，升级为**手机 App 形态的 PWA**：

1. **像手机 App**：底部 4 Tab（今天 / 任务 / 项目 / 我的）、全屏页面、底部弹层、触控友好、支持安全区与深色模式。
2. **分类清晰**：今天（逾期 + 今日 + 进行中）、任务（全部 / 收件箱 / 本周 / 进行中 / 已完成）、项目（按项目浏览）、我的（标签 / 已完成 / 垃圾桶 / 主题 / 安装 / 退出）。
3. **可完成日常闭环**：查看、搜索、筛选、排序、新增、完整编辑（标题 / 描述 / 项目 / 优先级 / 截止时间 / 标签 / 状态）、完成 / 重开 / 删除（软删除 + 撤销）。
4. **可安装、可离线打开**：`manifest.webmanifest` + Service Worker 应用壳缓存 + 桌面图标；断网可看上次数据并明确提示。
5. **与桌面任务台语义一致**：视图归类、日期兜底、状态字典、标签计数、项目计数沿用桌面端规则。

### 1.2 非目标（明确不做）

- 看板 / 时间轴 / 日历 / 统计报表 / 复盘。
- AI 解析、附件、评论、子任务、专注计时、提醒弹窗。
- 项目 / 标签的创建与编辑（Web 端只读）。
- 离线写操作队列（离线只读缓存，写操作直接提示需联网）。
- 多用户、邀请、共享。

---

## 二、现状分析

### 2.1 现有实现

| 位置 | 现状 |
|---|---|
| [`web/mod.rs`](../../src-tauri/src/api/web/mod.rs) | 独立端口 1422；白名单路由；会话中间件；CSRF；CSP（`script-src 'unsafe-inline'`，无 `'self'`、无 `worker-src`）；`app.html` 通过 `include_str!` 内嵌；SPA fallback |
| [`web/handlers.rs`](../../src-tauri/src/api/web/handlers.rs) | 仅 `tasks` 列表 / 详情 / 新增 / 改状态，`projects`、`tags` 只读，SSE |
| [`web/auth.rs`](../../src-tauri/src/api/web/auth.rs) | Argon2id 口令 + HttpOnly 会话 Cookie + 登录限流，无需改动 |
| [`web/app.html`](../../src-tauri/src/api/web/app.html) | 550 行单文件 vanilla JS/CSS；无路由、无导航、无详情、无筛选、无 PWA |
| [`lib.rs`](../../src-tauri/src/lib.rs#L689-L712) | 应用启动即启动 Web 端，监听 127.0.0.1:1422 |

### 2.2 关键缺口

1. **信息架构缺失**：只有一个平铺列表，没有「今天 / 收件箱 / 项目 / 已完成」分类。
2. **编辑能力缺失**：只有改状态；不能改标题、描述、项目、优先级、截止时间、标签，不能删除。
3. **列表体验缺失**：无分组、无排序、无筛选、无搜索、无数量徽章、无骨架屏与空状态。
4. **PWA 缺失**：无 manifest、无 Service Worker、无图标、无法添加到主屏。
5. **数据语义问题**：
   - 新增任务未设置 `inbox`（`project_id` 为空时应进入收件箱）；
   - `TaskUpdate` 无法把 `description / due_date / project_id` 清空（`Option` 无法区分“未传”与“传 null”）。
6. **静态资源能力缺失**：CSP 不允许加载 `'self'` 外部脚本，无法拆分为多文件模块。

### 2.3 可复用的后端能力

- `TaskService`（[`task_service.rs`](../../src-tauri/src/services/task_service.rs)）：`list / get / create / create_with_id / update / set_status / delete / restore / complete`。
- `TaskStatusService`（[`task_status_service.rs`](../../src-tauri/src/services/task_status_service.rs)）：状态字典（含自定义状态、颜色、emoji、`kind`）。
- 项目 DTO 带 `task_count`、`color`；标签 DTO 带 `task_count`、`parent_id`、`icon`，可直接用于徽章与层级展示。
- 现有 SS E 广播（`task:updated`）与 15s 轮询降级机制。

---

## 三、信息架构与交互设计

### 3.1 底部导航（4 Tab）

| Tab | 图标语义 | 页面内容 |
|---|---|---|
| 今天 | 太阳 / 日历 | 顶部日期 + 问候 + 三段式：**已逾期**、**今天到期**、**进行中**；每条任务可勾选完成；顶部「添加任务」快捷入口 |
| 任务 | 勾选清单 | 顶部分段：**全部 / 收件箱 / 本周 / 进行中 / 已完成**；右上搜索 + 筛选；默认按时间桶分组（逾期 / 今天 / 本周 / 以后 / 已完成折叠） |
| 项目 | 文件夹 | 活跃项目列表（颜色点 + 名称 + 未完成数）；点击进入项目任务列表（复用任务列表 UI，带返回头） |
| 我的 | 人像 | 标签列表（含任务数）→ 标签任务列表；已完成 / 垃圾桶；主题切换；安装到主屏；退出登录；版本与连接状态 |

- 底部导航固定，高度 `56px + env(safe-area-inset-bottom)`，当前 Tab 高亮强调色。
- 任务类页面右下角 **FAB（+）** 打开快速新增弹层；滚动时保持可见。
- 路由使用 Hash：`#/today`、`#/tasks?view=all|inbox|week|doing|completed`、`#/projects`、`#/projects/:id`、`#/me`、`#/search`、`#/trash`、`#/tasks?task=:id`（详情弹层深链）。
- 手机返回键 / 浏览器后退可正常返回上一级；Tab 切换不堆叠历史。

### 3.2 「今天」页规格

1. 顶部：`12月3日 周三` + 问候语（上午/下午/晚上）+ 完成进度（今日已完成 / 今日总数，细进度条）。
2. 「已逾期」区：`due_date < 现在` 且未完成；标题红色，显示逾期天数或日期。
3. 「今天到期」区：截止日期为今天，或无截止日期但锚定日期（`due_date ?? started_at ?? created_at`）为今天。
4. 「进行中」区：`status === "doing"` 的未完成任务（即使无今日日期也展示，最多 5 条 + 「查看全部」跳转任务页）。
5. 空状态：插画 + 文案「今天没有待办，享受一下」。
6. 下拉刷新：Phase 5 可选；先保证 SSE + 可见性刷新。

### 3.3 「任务」页规格

- 分段控件（可横向滚动）：全部 / 收件箱 / 本周 / 进行中 / 已完成，右侧搜索与筛选图标按钮。
- **全部**：
  - 时间桶分组：已逾期 / 今天 / 本周 / 以后；
  - 底部折叠「已完成 N」，展开后按 `completed_at` 倒序；
  - 无分组开关时可切换为「按项目 / 按优先级 / 按状态」。
- **收件箱**：`inbox === true` 且未完成（与桌面端 `filterByView("inbox")` 一致）。
- **本周**：周一至周日范围（锚定日期）或逾期未完成。
- **进行中**：`status === "doing"`。
- **已完成**：`status === "done"`，按完成时间倒序。
- 排序默认：截止时间升序（无截止最后）→ 优先级降序；筛选面板可切换「截止时间 / 优先级 / 创建时间」。
- 任务行规格：
  - 左侧 44px 圆形复选框（点击即完成 / 重开，乐观更新）；
  - 标题（最多 2 行省略）；已完成加删除线；
  - 元信息行：项目色点 + 项目名 · 截止时间（逾期红色）· 状态标签 · 标签 chip；
  - 优先级以左侧 3px 竖条或标题前圆点表示（P0 红 / P1 橙 / P2 蓝 / P3 灰）；
  - 点击行（复选框以外区域）打开详情底部弹层。
- 搜索：全屏搜索层，输入即筛（本地匹配标题 / 描述），展示结果分组；清空返回。
- 筛选面板（底部弹层）：状态（状态字典）、优先级、标签（多选）、项目、仅看逾期；「重置」与「应用」。

### 3.4 任务详情底部弹层

- 从底部滑出，最大高度 `88dvh`，顶部拖拽条 + 关闭按钮；背景遮罩点击关闭。
- 内容顺序：
  1. 标题（多行输入，失焦或回车保存；空标题回退）；
  2. 状态 chips（来自状态字典，含自定义状态）；
  3. 项目选择（「收件箱」= 清除项目）；
  4. 截止时间：`datetime-local` + 快捷 chips（今天 18:00 / 明天 / 本周日 / 清除）；
  5. 优先级：P0–P3 分段；
  6. 标签：多选 chips；
  7. 描述：多行输入 + 显式「保存」；
  8. 元信息：创建时间 / 更新时间；
  9. 底部操作：主按钮「完成 / 重新打开」、次按钮「删除」。
- 保存策略：
  - 标题 / 描述：失焦或按钮触发，避免每次按键请求；
  - 状态 / 项目 / 日期 / 优先级 / 标签：选择即保存，乐观更新；
  - 所有写操作携带 `expected_updated_at`，冲突（409）时提示「任务已被其他端更新」并刷新；
  - 删除为软删除，Toast 提供「撤销」（调用 restore）。

### 3.5 快速新增底部弹层

- 字段：标题（必填、自动聚焦）、截止时间快捷 chips（默认「今天 18:00」，与桌面一致；可选「无截止」）、项目、优先级、标签。
- 提交：客户端 `crypto.randomUUID()` 生成 id（幂等），乐观插入列表，成功后关闭并 Toast；失败回滚。
- 页面顶部「添加任务…」一键聚焦同一弹层。

### 3.6 视觉与交互规范

- 设计语言：浅色 `#f5f6fa` 背景 / 白色卡片；深色 `#14151a` / `#1e2028`；强调色 `#5b5bd6`（沿用现有变量）。
- 卡片圆角 16px，控件 10–12px；列表行最小高度 56px；所有可点区域 ≥ 44×44px。
- 字体栈沿用现有 `-apple-system / PingFang SC / Microsoft YaHei`；标题 17–20px，正文 15px，辅助 12–13px。
- 安全区：`padding-top: env(safe-area-inset-top)`、底部 Tab 与 FAB 使用 `env(safe-area-inset-bottom)`。
- 深色模式：`prefers-color-scheme` 默认跟随，可在「我的」切换「跟随系统 / 浅色 / 深色」，存 `localStorage`。
- 反馈：Toast（2.5s）、确认对话框（删除）、骨架屏（首屏加载）、空状态（每类视图独立文案）。
- 断网：顶部显示 `离线模式 · 显示上次同步数据` 横幅；写操作提示「离线状态暂不能修改」。

### 3.7 PWA 规格

- `manifest.webmanifest`：
  - `name: "Vada 任务台"`、`short_name: "Vada"`、`start_url: "/"`、`scope: "/"`；
  - `display: "standalone"`、`orientation: "portrait"`、`lang: "zh-CN"`；
  - `theme_color: "#5b5bd6"`、`background_color: "#f5f6fa"`；
  - 图标：192×192、512×512、512×512 maskable。
- Service Worker（`/sw.js`）：
  - 预缓存应用壳：`/`、全部 `/assets/*`、`manifest.webmanifest`、图标；
  - 导航请求：network-first，失败回退缓存的 `/`；
  - 静态资源：cache-first + 后台更新；
  - `/api/*`：**不缓存**（避免把登录态数据写入缓存）；离线读取由前端 `localStorage` 快照负责；
  - 激活时清理旧版本缓存；`skipWaiting` + `clients.claim`。
- 页面 `<head>` 增加：manifest、`theme-color`、`apple-mobile-web-app-capable`、`apple-mobile-web-app-status-bar-style`、`apple-touch-icon`。
- 「我的」页展示「添加到主屏幕」：捕获 `beforeinstallprompt` 时一键安装；iOS 显示操作指引。
- 仅在安全上下文注册 SW（https / localhost / 127.0.0.1），不满足时静默跳过。

---

## 四、后端改造

### 4.1 静态资源与路由

新增 [`src-tauri/src/api/web/assets.rs`](../../src-tauri/src/api/web/assets.rs)：

- 使用 `include_str! / include_bytes!` 内嵌：
  - `app.html`（重写为壳）；
  - `assets/*.css`、`assets/*.js`（ES Module）；
  - `manifest.webmanifest`、`sw.js`；
  - `icons/icon-192.png`、`icons/icon-512.png`、`icons/apple-touch-icon.png`、`icons/favicon.png`。
- 提供纯函数 `asset_for(path: &str) -> Option<(&'static [u8], &'static str)>`（返回字节 + MIME），便于单测。
- 路由：
  - `GET /assets/*path` → 命中返回静态内容，未命中 404 JSON；
  - `GET /icons/*path` → 同上；
  - `GET /manifest.webmanifest` → `application/manifest+json; charset=utf-8`；
  - `GET /sw.js` → `application/javascript; charset=utf-8` + `Service-Worker-Allowed: /`。
- 缓存策略：
  - `app.html`、`sw.js`、`manifest.webmanifest`：`Cache-Control: no-cache`；
  - `/assets/*`：`Cache-Control: no-cache`（保证升级后立即生效，体积小）；
  - `/icons/*`：`Cache-Control: public, max-age=604800`。
- `fallback` 保持：`/api/*` 返回 404，其余返回 SPA；新增静态前缀未命中同样返回 404，不落到 SPA。
- 重写 CSP（[`web/mod.rs`](../../src-tauri/src/api/web/mod.rs#L267-L280)）：

```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data:;
connect-src 'self';
font-src 'self';
manifest-src 'self';
worker-src 'self';
frame-ancestors 'none';
base-uri 'none';
form-action 'self'
```

> 说明：脚本全部外置后移除 `script-src 'unsafe-inline'`；`style-src 'unsafe-inline'` 保留给 JS 设置颜色等内联 `style` 属性。

### 4.2 Web API 白名单扩展

文件：[`web/handlers.rs`](../../src-tauri/src/api/web/handlers.rs)、[`web/mod.rs`](../../src-tauri/src/api/web/mod.rs)

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/v1/tasks` | 保留；新增可选 `deleted=true`（垃圾桶查询），默认 `false` |
| GET | `/api/v1/tasks/:id` | 保留 |
| POST | `/api/v1/tasks` | 保留；**修复** `inbox = project_id.is_none()`；请求体增加 `description`、`tag_ids`；校验 `priority 0..=3` |
| PATCH | `/api/v1/tasks/:id` | **新增**：白名单字段更新（不含 `status`，状态仍走 `/status`） |
| PATCH | `/api/v1/tasks/:id/status` | 保留（已有乐观锁） |
| DELETE | `/api/v1/tasks/:id` | **新增**：软删除（进垃圾桶） |
| POST | `/api/v1/tasks/:id/restore` | **新增**：垃圾桶恢复 |
| GET | `/api/v1/web/statuses` | **新增**：任务状态字典（`TaskStatusService::list`） |
| GET | `/api/v1/projects` | 保留（含 `task_count` / `color`） |
| GET | `/api/v1/tags` | 保留（含 `task_count` / `parent_id` / `icon`） |
| GET | `/api/v1/events` | 保留 SSE |

**`PATCH /api/v1/tasks/:id` 请求体**（`#[serde(deny_unknown_fields)]`，显式白名单）：

```json
{
  "expected_updated_at": "2026-12-03T10:00:00Z",
  "title": "标题",
  "description": "描述",
  "project_id": "项目 ID",
  "priority": 1,
  "due_date": "2026-12-03T18:00",
  "tag_ids": ["tag-1", "tag-2"],
  "clear_description": true,
  "clear_due_date": true,
  "clear_project_id": true
}
```

校验与行为：

- `expected_updated_at` 存在且与服务端 `updated_at` 不一致 → `409 Conflict`；
- `title` 若提供：trim 后 1–200 字符；
- `description` 长度 ≤ 5000；`tag_ids` 数量 ≤ 50；
- `priority` 必须在 `0..=3`；
- `due_date` 长度 ≤ 32、无控制字符；
- `clear_* = true` 优先于对应字段值；
- 成功后广播 `task:updated`（SSE + Tauri 事件），返回更新后的 `Task`。

**`GET /api/v1/tasks?deleted=true`**：`TaskListQuery` 增加 `deleted: Option<bool>`，透传 `TaskFilter.deleted`；其余查询逻辑不变。

### 4.3 `TaskUpdate` 清空语义

文件：[`db/models/task.rs`](../../src-tauri/src/db/models/task.rs#L89-L121)、[`services/task_service.rs`](../../src-tauri/src/services/task_service.rs#L256-L336)

新增三个可选字段（默认 `None`，向后兼容）：

```rust
pub clear_description: Option<bool>,
pub clear_due_date: Option<bool>,
pub clear_project_id: Option<bool>,
```

`TaskService::update` 在常规赋值之后处理：

- `clear_project_id == Some(true)` → `project_id = None`、`inbox = 1`；
- `clear_due_date == Some(true)` → `due_date = None`；
- `clear_description == Some(true)` → `description = None`。

> 该改动同时修复桌面端编辑对话框「清空描述 / 截止时间 / 项目」可能无效的问题（现有 `Option` 无法表达清空）。

### 4.4 安全边界

- 所有新增接口都挂在 `protected` 分支下，必须通过会话校验；CSRF 中间件全局生效。
- 新增写接口只接受显式字段，禁止直接把 `TaskUpdate` 整体反序列化后透传。
- 不新增任何文件路径、附件、设置、AI、备份相关路由。
- 静态资源只读；`/api/*` 未命中仍 404；SPA fallback 不覆盖 `/assets`、`/icons`。
- 退出登录时前端清空本地缓存（`localStorage` 快照），避免下次登录串数据。

---

## 五、前端文件结构

目录：`src-tauri/src/api/web/`

```
web/
├── mod.rs                      # 路由 / CSP / 会话 / CSRF（改动）
├── handlers.rs                 # 白名单接口（扩展）
├── auth.rs                     # 登录会话（不改）
├── assets.rs                   # 新增：静态资源内嵌与 Content-Type / 路由
├── app.html                    # 重写：仅壳（head / 登录页 / 主容器 / 底部导航 / 弹层挂载点）≈120 行
├── manifest.webmanifest        # 新增
├── sw.js                       # 新增：应用壳缓存
├── icons/                      # 新增：icon-192.png / icon-512.png / apple-touch-icon.png / favicon.png
└── assets/
    ├── app.js                  # 启动、路由注册、登录态、SSE、可见性刷新
    ├── api.js                  # fetch 封装、白名单命令映射、SSE 订阅
    ├── store.js                # 应用状态、乐观更新、localStorage 快照、订阅通知
    ├── router.js               # hash 路由解析与 Tab 激活
    ├── ui.js                   # DOM 助手、Toast、底部弹层、确认框、骨架屏
    ├── icons.js                # 内联 SVG 图标集合
    ├── styles/
    │   ├── tokens.css          # 颜色 / 间距 / 字体 / 深色变量
    │   ├── layout.css          # 页面骨架 / 顶栏 / 底部导航 / 安全区
    │   └── components.css      # 任务行 / 分段控件 / chips / 表单 / 弹层
    ├── utils/
    │   ├── date.js             # 本地日期、今天/本周、相对时间、datetime-local 互转
    │   └── task.js             # 视图归类、时间桶、排序、分组、搜索、计数
    ├── components/
    │   ├── task-row.js         # 任务行渲染
    │   ├── task-detail.js      # 详情底部弹层
    │   ├── quick-add.js        # 快速新增底部弹层
    │   └── filter-sheet.js     # 筛选 / 排序底部弹层
    └── views/
        ├── today.js
        ├── tasks.js
        ├── projects.js
        ├── me.js
        ├── search.js
        └── auth.js
```

行数约束：单文件 ≤ 500 行；`task.js` / `date.js` / `task-detail.js` 这类易膨胀文件按上述拆分。

---

## 六、纯逻辑规范（可直接写单测）

`assets/utils/task.js`：

1. `getAnchorDate(task)`：`due_date ?? started_at ?? created_at`（与桌面 [`filter.ts`](../../src/lib/filter.ts#L51-L53) 一致）。
2. `isOverdueOpen(task, now)`：`status !== done/cancelled` 且 `due_date < now`。
3. `inView(task, view, now)`：
   - `all`：全部；
   - `inbox`：`inbox === true` 且未完成；
   - `today`：锚定日期是今天，或 `isOverdueOpen`；
   - `week`：锚定日期在本周一至周日，或 `isOverdueOpen`；
   - `doing`：`status === "doing"`；
   - `completed`：`status === "done"`。
4. `bucketOf(task, now)`：`overdue | today | week | later | completed`，用于「全部」分组。
5. `sortTasks(tasks, key, order)`：默认 `due_date asc`（无截止置底）→ `priority desc`；可选 `priority` / `created_at`。
6. `groupTasks(tasks, groupKey, {projects, statuses})`：`none | project | priority | status`；收件箱置顶、空分组过滤。
7. `searchTasks(tasks, keyword)`：标题 + 描述，大小写不敏感。
8. `countsOf(tasks, now)`：`{ today, overdue, doing, inbox, week, completed }`，用于徽章与进度。

`assets/utils/date.js`：

- `startOfDay / endOfDay / startOfWeek(周一)`；
- `toDateTimeLocal(iso)` 与 `fromDateTimeLocal(value)`（不做 UTC 转换，保持 `YYYY-MM-DDTHH:mm` 本地格式，与桌面 `TaskFormDialog` 一致）；
- `formatDue(iso)`：今天 18:00 / 明天 / 12月5日 / 已逾期 2 天。

---

## 七、测试计划

### 7.1 前端（Vitest）

- 调整 [`vitest.config.ts`](../../vitest.config.ts)：
  - `include` 增加 `src-tauri/src/api/web/assets/**/*.test.js`；
  - `exclude` 由 `src-tauri` 改为 `src-tauri/target`，避免把整个后端目录排除。
- 新增：
  - `assets/utils/__tests__/date.test.js`：今天、本周、跨月、datetime-local 互转、逾期格式；
  - `assets/utils/__tests__/task.test.js`：视图归类（今天/本周/收件箱/进行中/已完成）、时间桶、排序、分组、搜索、计数、清空字段后的乐观合并；
  - `assets/components/__tests__/task-row.test.js`（可选）：渲染标题 / 逾期样式 / 勾选回调。
- 覆盖重点：跨天边界（23:59）、无 `due_date` 用 `created_at` 兜底、逾期未完成进入今天/本周。

### 7.2 后端（Cargo）

- `assets.rs`：
  - `asset_for` 命中 `/assets/app.js`、`/icons/icon-192.png`、`/manifest.webmanifest` 返回正确 MIME；
  - 未命中返回 `None`；
  - 安全响应头包含 `worker-src 'self'`、`script-src 'self'`。
- `handlers.rs`：
  - `PATCH /tasks/:id` 拒绝未知字段、超长标题、非法优先级、过期 `expected_updated_at`（409）；
  - `POST /tasks` 在 `project_id = null` 时写入 `inbox = true`；
  - `GET /tasks?deleted=true` 只返回软删除任务。
- `task_service.rs`：
  - `clear_description / clear_due_date / clear_project_id` 生效，且 `clear_project_id` 同时把 `inbox` 置为真；
  - 与普通赋值同时出现时 `clear_*` 优先。

### 7.3 手动验收（`pnpm tauri dev` 后打开 `http://127.0.0.1:1422`）

1. Chrome DevTools 手机模拟（iPhone 12 / Pixel 5）：四个 Tab 可切换，底部导航不遮挡内容，安全区正确。
2. 新增任务（默认今天 18:00）→ 桌面端 2 秒内出现；桌面新增 → 手机 SSE 刷新。
3. 详情弹层修改标题 / 描述 / 项目 / 优先级 / 截止 / 标签 / 状态，刷新后保持；清空截止 / 项目 / 描述生效。
4. 两端同时改同一任务：后提交方收到 409 提示并刷新。
5. 删除任务 → 垃圾桶出现；「撤销」恢复。
6. 搜索、筛选（标签 / 优先级 / 仅逾期）、排序、分组切换结果正确。
7. 断网：刷新后仍显示上次数据 + 离线横幅；写操作提示需联网。
8. PWA：Lighthouse 可安装；添加到主屏后 standalone 打开；断网冷启动可显示应用壳。
9. 安全：未登录访问 `/api/v1/tasks` 返回 401；`/api/v1/settings`、`/mcp` 返回 404；CSP 无控制台报错。
10. `cargo check` 0 警告，`cargo test`、`pnpm tsc -b`、`pnpm test:run`、`pnpm build` 全通过。

---

## 八、实施阶段（按顺序、每阶段可独立验证）

### Phase 0：文档与决策（先行）

- 在 [`docs/PLAN.md`](../../docs/PLAN.md) §七新增 **D-173**：
  - Web 端采用「原生轻量 SPA + 底部导航 + PWA」；
  - 新增 Web 白名单接口（PATCH / DELETE / restore / statuses / deleted 查询）；
  - `TaskUpdate` 增加清空标志；
  - 离线只读、不做离线写队列。
- 在 [`docs/TASKS.md`](../../docs/TASKS.md) 建立本次任务清单。
- 验证：文档评审通过，不改代码。

### Phase 1：静态资源基础设施

- 新增 `assets.rs`；拆分并重写 `app.html` 为壳；新增 `styles/*.css` 空壳与 `app.js` 占位；更新 `mod.rs` 路由与 CSP。
- 验证：`cargo check` 0 警告；浏览器打开 1422 能看到新壳；`/assets/app.css`、`/manifest.webmanifest` 返回 200 与正确 MIME；未登录仍走登录页。

### Phase 2：后端接口扩展

- 修改 `TaskUpdate` + `TaskService::update` 清空语义；
- `handlers.rs` 增加 `PATCH /tasks/:id`、`DELETE`、`restore`、`statuses`、`deleted` 查询；修复 create 的 `inbox`；
- 补充 Rust 单测。
- 验证：`cargo test` 通过；使用 CLI / curl（本机带 Cookie）验证各接口。

### Phase 3：前端骨架与基础模块

- 实现 `api.js / store.js / router.js / ui.js / icons.js / date.js`；
- 实现 `views/auth.js` 与登录态恢复、SSE、可见性刷新、离线快照读写；
- 实现底部导航与页面切换。
- 验证：登录 / 退出；四 Tab 可切换；刷新后保持当前 Tab；断网重开显示缓存与离线横幅。

### Phase 4：今天 + 任务列表

- 实现 `task.js` 纯逻辑与单测；
- 实现 `views/today.js`、`views/tasks.js`、`components/task-row.js`、`filter-sheet.js`、`search.js`；
- 接入完成 / 重开（乐观更新 + 409 回滚）。
- 验证：各视图归类正确；分组 / 排序 / 筛选 / 搜索可用；桌面与手机实时联动；单测通过。

### Phase 5：详情弹层 + 快速新增

- 实现 `components/task-detail.js`、`quick-add.js`；
- 接入 PATCH 更新、清空字段、软删除 + 撤销、状态切换；
- 处理标题 / 描述保存与冲突提示。
- 验证：完整编辑闭环；刷新后数据保持；两端并发冲突可解释。

### Phase 6：项目 / 我的 / PWA

- 实现 `views/projects.js`、`me.js`（标签、已完成、垃圾桶、主题、安装、退出、版本）；
- 新增 manifest、`sw.js`、图标生成（由 `src-tauri/icons/icon.png` 512 缩放生成 192 / 180 / 32，提交为静态资源）；
- 注册 Service Worker、安装引导、主题持久化。
- 验证：Lighthouse 可安装；standalone 启动；离线冷启动显示壳；深色模式正确。

### Phase 7：全量验证与文档收尾

- `pnpm tsc -b`、`pnpm test:run`、`pnpm build`、`cargo check`、`cargo test`；
- 更新 `docs/ChangeLog.md`（2.35.0，Added / Changed / Fixed）；
- 同步 `docs/PLAN.md`（D-173、进度）、`docs/TASKS.md`、`docs/API.md`（Web 白名单接口）、`README.md`（Web 端能力与 PWA 说明）；
- 版本号同步：`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`package.json` → `2.35.0`。

---

## 九、决策与取舍

| # | 决策 | 选择 | 理由 |
|---|---|---|---|
| 1 | 技术路线 | 原生轻量 SPA（无框架、无构建） | 用户已确认；包体小、启动快、与 Tauri 依赖解耦；拆文件后仍可维护 |
| 2 | 导航分类 | 今天 / 任务 / 项目 / 我的 | 用户已确认；覆盖高频场景，层级浅 |
| 3 | 编辑范围 | 完整详情底部弹层 | 用户已确认；需补 PATCH 白名单接口 |
| 4 | 路由 | Hash 路由 | 无需服务端 rewrite；PWA 深链与返回键稳定 |
| 5 | 数据加载 | 一次拉取全部未删除任务，客户端归类 / 筛选 / 搜索 | 单用户本地库数据量可控；减少接口与闪烁 |
| 6 | 垃圾桶 | 保留（软删除 + 恢复） | 防止误删；与桌面语义一致 |
| 7 | 离线写 | 不做 | 冲突合并复杂，收益低；只做只读快照 |
| 8 | 状态字典 | 读取后端 `task_statuses` | 支持桌面自定义状态，避免硬编码 |
| 9 | 图标 | 由现有 512 图标缩放生成并提交 | 无新依赖，构建稳定 |
| 10 | 测试目录 | 允许 `src-tauri/src/api/web/assets/**/*.test.js` 进 Vitest | 纯逻辑可测，满足测试先行 |

---

## 十、风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| 文件拆分后 SW 预缓存清单遗漏 | 离线壳缺文件 | 预缓存清单集中写在 `sw.js` 顶部常量，按目录核对；升级时改版本号 |
| CSP 收紧导致脚本不执行 | 页面空白 | Phase 1 即切换 `script-src 'self'` 并浏览器验证；保留回滚点 |
| 客户端全量加载任务变慢 | 首屏延迟 | 先渲染快照 + 骨架屏；后续若数据量大再加服务端分页（非本次） |
| 两端并发编辑 | 静默覆盖 | 所有写操作带 `expected_updated_at`，409 提示并刷新 |
| PWA 在 http 非 localhost 下不可用 | 无法安装 | 明确提示需 https（内网穿透）或 localhost；不报错阻塞 |
| Service Worker 缓存旧版本 | 更新后仍旧 UI | `sw.js` 版本号随版本升级；导航 network-first；激活清理旧缓存 |

---

## 十一、验收清单（Definition of Done）

- [ ] 手机模拟器下四个 Tab 完整可用，视觉接近主流 Todo App。
- [ ] 今天 / 任务 / 项目 / 我的 分类与数量徽章正确。
- [ ] 任务详情可完整编辑，清空字段生效，删除可撤销。
- [ ] 搜索、筛选、排序、分组均可用且状态保持。
- [ ] PWA 可安装、standalone 启动、离线可打开应用壳。
- [ ] 桌面与 Web 双向刷新 ≤ 2s（SSE 正常时）。
- [ ] 未授权 / 未挂载接口均被正确拒绝；CSP 无报错。
- [ ] Rust 与前端测试全绿，`cargo check` 0 警告。
- [ ] ChangeLog / PLAN / TASKS / API / README 与三处版本号同步完成。
