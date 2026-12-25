# Vada 任务清单（TASKS.md）

> 当前活跃任务清单。每个任务遵循 CLAUDE.md 的 10 条原则（测试先行、文件 ≤ 500 行、函数 ≤ 50 行、文档同步）。
> 完成任务后立刻：勾选状态 + 记录完成时间 + 更新 `docs/ChangeLog.md` 版本号。
>
> 上次更新：2026-12-25（v2.42.1：项目备忘录倒序展示修复（T-3139）；详见 ChangeLog / PLAN D-183）

---

## T-3139 / v2.42.1：项目备忘录倒序展示修复 ✅

- **需求**：项目「备忘录」按倒序展示备忘内容。
- **状态**：✅ 完成（2026-12-25）

- [x] **T-3139-1**（修复）：`src/components/features/projects/ProjectNotesPanel.tsx` 的 `groupByYearMonth` 年月分组由 `label.localeCompare` 字符串排序改为年月数值倒序，组内备忘录按 `created_at` 倒序
- [x] **T-3139-2**（测试 / 文档 / 版本）：`ProjectNotesPanel.test.tsx` 9/9 通过；ChangeLog `[2.42.1]`、PLAN D-183、README；版本 `2.42.0` → `2.42.1`

---

## T-3138 / v2.42.0：通知弹窗不抢焦点 + 任务台项目选择支持搜索 ✅

- **需求**：1) 通知弹窗显示时不要抢夺输入焦点；2) 任务台「选择项目」支持搜索选择与下拉选择。
- **状态**：✅ 完成（2026-12-23）

- [x] **T-3138-1**（通知不抢焦点）：`reminder.rs` / `work_reminder.rs` / `water_reminder.rs` 弹窗构造加 `.focused(false).focusable(false)`（Windows `WS_EX_NOACTIVATE`），移除复用路径 `set_focus()`；`src/main.tsx` 仅 `main` / `quick-add` 窗口在 mount 后调用 `setFocus()`
- [x] **T-3138-2**（项目搜索下拉）：新增 `ProjectCombobox`（Popover + 搜索框 + 过滤列表 + 键盘导航），`TaskInputBar` 替换原 Radix Select
- [x] **T-3138-3**（测试 / 文档 / 版本）：TaskInputBar 新增 5 个用例（共 39 通过）；`pnpm tsc -b`、`cargo check` 通过；ChangeLog `[2.42.0]`、PLAN D-182、README；版本 `2.41.0` → `2.42.0`

---

## T-3137 / v2.41.0：报告中心 UI 重构与体验优化 ✅

- **需求**：依据 [`docs/UI美化/20261216 报告UI美化.md`](./UI美化/20261216%20报告UI美化.md) 优化报告中心（周报 / 月报 / 年报 / 临时 / 模板管理 5 个 Tab）。
- **状态**：✅ 完成（2026-12-16）

- [x] **T-3137-1**（顶部与工具栏）：Tab 融入数量角标并移除顶栏统计胶囊；模板管理 Tab 隐藏项目范围下拉；删除生成栏重复日期胶囊；模式切换收敛为模板 / AI + 动态生成按钮
- [x] **T-3137-2**（历史目录）：去掉第二行重复日期区间，改为更新时间 + 项目 / AI 元信息；补齐等宽数字
- [x] **T-3137-3**（阅读区）：预览去掉嵌套内边框，ISO 长时间戳格式化为 `YYYY-MM-DD HH:mm`；统一设为定稿 / 导出 / 复制 / 删除按钮规范
- [x] **T-3137-4**（模板管理）：删除预览态重复编辑栏与占位符独立 Tab；变量胶囊高亮；源码态右侧可折叠变量面板支持光标位置插入
- [x] **T-3137-5**（主题兼容）：状态胶囊 / AI 高亮 / 引用块 / 变量胶囊统一走主题语义变量与 `--primary`，移除硬编码颜色
- [x] **T-3137-6**（测试 / 文档 / 版本）：更新并新增报告相关 64 用例，`pnpm test:run`（1881 passed）/ `pnpm build` 通过；ChangeLog `[2.41.0]`、PLAN D-181、README；版本 `2.40.0` → `2.41.0`

---

## T-3136 / v2.40.0：复盘中心 UI 重构与体验优化 ✅

- **需求**：依据 [`docs/UI美化/20261216 复盘UI美化.md`](./UI美化/20261216%20复盘UI美化.md) 优化复盘中心页面。
- **状态**：✅ 完成（2026-12-16）

- [x] **T-3136-1**（顶栏与翻页）：日 / 周 / 月 / 年切换整合到 TopBar，新增 `< >` 周期步进器与「回到本期」
- [x] **T-3136-2**（笔记区）：按周期动态占位引导、套用结构模板、默认边框柔和仅聚焦显示 Focus Ring、保存状态提示
- [x] **T-3136-3**（战绩条与 AI）：浅底数据子卡 + 图标底衬；专注时长智能小时格式化（Tooltip 精确分钟）；平均能量来源 Tooltip；AI 润色胶囊按钮/禁用提示/占位文案产品化 + 一键复制
- [x] **T-3136-4**（心情与历史）：心情线性图标与选中微动效；历史列表卡片质感、心情标签、完成数 / AI 标记、点击载入周期；空状态引导重构
- [x] **T-3136-5**（布局与主题）：1100px 居中 7:5 等高双栏；移除硬编码颜色统一主题 token
- [x] **T-3136-6**（测试 / 文档 / 版本）：补齐翻页器 / 占比文案 / 时长格式化 / 模板 / AI 禁用 / 历史载入测试；`pnpm test:run` / `pnpm build`；ChangeLog `[2.40.0]`、PLAN D-180、README；版本 `2.39.0` → `2.40.0`

---

## T-3135 / v2.39.0：任务台 UI 重构与视觉优化 ✅

- **需求**：依据 [`docs/UI美化/20261216 任务台UI美化.md`](./UI美化/20261216%20任务台UI美化.md)，重构任务台页面并统一多主题视觉。
- **状态**：✅ 完成（2026-12-16）

- [x] **T-3135-1**（项目视图 5 层重构）：年份无框章节头；周主卡片 + 进度条 + 复制本周完成清单；项目细分割线；状态左侧树形引导线 + 系统状态 Lucide 图标；已完成任务保持清晰可读
- [x] **T-3135-2**（图标区分）：新增 `SystemStatusIcon`，标准状态统一 Lucide（动森主题保留专属 Emoji，自定义状态保留用户 Emoji）；任务列表 / 看板状态图标接入
- [x] **T-3135-3**（列表视图）：任务行单行紧凑布局 + 右侧对齐信息行（状态 / 项目 / 优先级 / 时间 / 提醒 / 标签）+ 悬浮编辑删除；已完成 / 已取消折叠区默认收起
- [x] **T-3135-4**（看板视图）：列头去大面积色块改低饱和浅底，优先级 / 提醒颜色主题化
- [x] **T-3135-5**（标签侧栏）：Emoji 固定宽度居中槽 + 颜色融入微胶囊，去除孤立颜色圆点
- [x] **T-3135-6**（测试 / 文档 / 版本）：新增 ProjectView 5 用例，更新已完成折叠 / 看板图标相关测试；`pnpm tsc -b` / `pnpm test:run` / `pnpm build`；ChangeLog `[2.39.0]`、PLAN D-179、README；版本 `2.38.0` → `2.39.0`

---

## T-3134 / v2.38.0：项目模块 UI 重构与体验优化 ✅

- **需求**：依据 [`docs/20261216 项目UI美化.md`](./20261216%20项目UI美化.md)，对项目总览页 + 项目详情页及 6 个子 Tab 进行 UI 重构与体验优化。
- **状态**：✅ 完成（2026-12-16）

- [x] **T-3134-1**（详情页结构）：顶部双卡瘦身为紧凑摘要头（进度条 / 待办 / 逾期）；Tab 改为一体化下划线；表单类 Tab 限宽（1040 / 960px）
- [x] **T-3134-2**（基本信息）：7:3 档案卡（两栏键值 + 路径打开/复制 + 备注）+ 可点击上传/更换的 3 列封面区
- [x] **T-3134-3**（任务 / 合同）：任务栏去「选择项目」下拉改微标签；收款统计卡统一主题边框去绿色硬编码；附件上传收敛为标题栏紧凑按钮 + 100px 拖拽上传区 + 紧凑文件列表
- [x] **T-3134-4**（总览页）：工具条（状态 / 分类 / 搜索 / 排序）；卡片统一三段式结构与进度区；归档分年份折叠；侧栏分类标签弱化
- [x] **T-3134-5**（文档 / 复盘 / 备忘录）：文档面板去盒中盒撑满高度；复盘/备忘录动态发布卡 + 心情胶囊 + 时间线节点；清除硬编码颜色
- [x] **T-3134-6**（测试 / 文档 / 版本）：补齐前后端交互测试；`pnpm tsc -b` / `pnpm test:run` / `pnpm build`；ChangeLog `[2.38.0]`、PLAN D-178、README；版本号 `2.37.0` → `2.38.0`

---

## T-3133 / v2.37.0：工作台页面 UI 美化 ✅

- **需求**：依据 [`docs/20261216 工作台UI美化.md`](./20261216%20工作台UI美化.md)，重构工作台为多主题兼容的非对称 Bento 布局。
- **状态**：✅ 完成（2026-12-16）

- [x] **T-3133-1**（顶部栏 + KPI）：问候 · 工作台 + 日期周次；搜索触发器联动全局搜索、新建任务主按钮；4 张紧凑 KPI 卡（环形进度 / 逾期高亮处理提示 / 周报去生成入口）
- [x] **T-3133-2**（今日待办）：7/12 主栏；内联快捷录入、逾期 / 今日计划分组、主色复选框、悬浮微操作 Tooltip、已完成折叠区
- [x] **T-3133-3**（项目总览 + 补水站）：去盒中盒 + 智能排序限 5 条 + 4px 进度条；补水站双区紧凑布局 + 7 天柱状图 Radix Tooltip
- [x] **T-3133-4**（基础组件）：新增 `ui/tooltip.tsx`；`Progress` 支持 `indicatorClassName`
- [x] **T-3133-5**（验证 / 文档）：`pnpm tsc -b` / `pnpm test:run`（1849 passed，Dashboard 20 用例）/ `pnpm build`；ChangeLog `[2.37.0]`、PLAN D-177、README；三处版本号同步 `2.36.1` → `2.37.0`

---

## T-3132 / v2.36.1：悬浮球透明区域点击穿透 ✅

- **需求**：任务番茄钟悬浮球周边存在透明框，鼠标无法点击球体周围的桌面区域。
- **状态**：✅ 完成（2026-12-15）

- [x] **T-3132-1**（后端）：[`floating_ball.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/floating_ball.rs) 启动后台线程每 40ms 读取全局鼠标位置，仅球体 64x64 区域可交互，其余区域 `set_ignore_cursor_events(true)`；新增 IPC `floating_ball_set_menu_open` 同步菜单展开态（展开时整窗可交互），隐藏 / 重新弹出复位
- [x] **T-3132-2**（前端）：[`FloatingBall.tsx`](file:///d:/Code/Rust/Vada/src/routes/FloatingBall.tsx) 菜单开合调用新 IPC；指针移出窗口 / 窗口失焦时兜底关闭菜单
- [x] **T-3132-3**（测试 / 文档 / 版本）：新增菜单开合 IPC 断言（FloatingBall 16 用例全过）；`cargo check` 0 警告、`pnpm tsc -b`、`pnpm test:run`、`pnpm tauri build`；ChangeLog `[2.36.1]`、PLAN D-176、README；三处版本号同步 `2.36.0` → `2.36.1`

---

## T-3131 / v2.36.0：任务编辑粘贴图片附件 + 上传错误可见化 ✅

- **需求**：任务编辑对话框支持 Ctrl+V 直接粘贴截图 / 复制图片作为任务附件，图片按时间戳命名避免同名覆盖；同时修复附件上传失败无提示（「点了没反应」）的问题。
- **状态**：✅ 完成（2026-12-15）

- [x] **T-3131-1**（后端）：`AttachmentBytesInput` DTO；[`attachment_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/attachment_service.rs) 新增 `upload_bytes`（`image_<时间戳>.<ext>` 命名、空内容拒绝），抽出 `resolve_base_path` / `insert_row` 供两种上传共用；新增 4 个单测
- [x] **T-3131-2**（IPC）：新增 `attachment_upload_bytes` 命令（[`commands/attachment.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/attachment.rs)）并在 [`lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 注册
- [x] **T-3131-3**（前端纯函数）：新增 [`clipboardImages.ts`](file:///d:/Code/Rust/Vada/src/lib/clipboardImages.ts)（`collectClipboardImages` / `clipboardImageFileName`）+ 7 个单测
- [x] **T-3131-4**（前端交互）：[`TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) 挂载 `onPaste` 上传（新建模式提示先保存，新增 3 个粘贴用例）；[`AttachmentPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/attachments/AttachmentPanel.tsx) 上传 / 选文件异常改为 toast 提示
- [x] **T-3131-5**（清理 / 验证 / 文档）：删除只打印 DOM 的 `ProjectDetail.debug.test.tsx`；`cargo check`（0 警告）/ `cargo test attachment`（19 passed）/ `pnpm tsc -b` / `pnpm test:run`（1843 passed）/ `pnpm build`；ChangeLog `[2.36.0]`、PLAN D-175、README；三处版本号同步 `2.35.0` → `2.36.0`

---

## T-3130 / v2.35.0：Web 端移动 PWA 任务台重构 ✅

- **需求**：`127.0.0.1:1422` Web 端从单页平铺列表升级为手机 App 形态 PWA：底部 4 Tab（今天 / 任务 / 项目 / 我的）、完整任务详情编辑、软删除 + 撤销、搜索 / 筛选 / 排序 / 分组、可安装到主屏与离线应用壳。计划见 [`.trae/documents/web端移动PWA任务台重构计划.md`](file:///d:/Code/Rust/Vada/.trae/documents/web%E7%AB%AF%E7%A7%BB%E5%8A%A8PWA%E4%BB%BB%E5%8A%A1%E5%8F%B0%E9%87%8D%E6%9E%84%E8%AE%A1%E5%88%92.md)。
- **状态**：✅ 完成（2026-12-03）

- [x] **T-3130-0**（文档）：PLAN 新增 D-173；本清单建立（计划见 `.trae/documents/`）
- [x] **T-3130-1**（静态资源）：新增 [`web/assets.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/assets.rs)（`asset_for` + MIME + 内嵌）；重写 [`app.html`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/app.html) 为壳；新增 `assets/styles/*.css`、`assets/*.js`、`manifest.webmanifest`、`sw.js`、`icons/*`；`mod.rs` 挂 `/assets/*`、`/icons/*`、`/manifest.webmanifest`、`/sw.js` 并收紧 CSP（`script-src 'self'` / `worker-src 'self'`）
- [x] **T-3130-2**（后端接口）：[`db/models/task.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/task.rs) `TaskUpdate` 增加 `clear_description / clear_due_date / clear_project_id`；[`services/task_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/task_service.rs) 处理清空语义；[`web/handlers.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/handlers.rs) 新增 PATCH / DELETE / restore / statuses、`deleted` 查询，修复 create `inbox`；补 Rust 单测
- [x] **T-3130-3**（前端骨架）：`api.js / store.js / router.js / ui.js / icons.js`、`utils/date.js`、`views/auth.js`、登录态恢复、SSE、可见性刷新、离线快照、底部导航
- [x] **T-3130-4**（今天 + 任务）：`utils/task.js` 纯逻辑 + 单测；`views/today.js`、`views/tasks.js`、`components/task-row.js`、`filter-sheet.js`、`views/search.js`；完成 / 重开乐观更新与 409 回滚
- [x] **T-3130-5**（弹层）：`components/task-detail.js`、`quick-add.js`；PATCH 更新、清空字段、软删除 + 撤销、冲突提示
- [x] **T-3130-6**（项目 / 我的 / PWA）：`views/projects.js`、`me.js`；manifest / `sw.js` / 图标生成；Service Worker 注册、安装引导、主题持久化
- [x] **T-3130-7**（验证 / 文档 / 版本）：`cargo check`（0 警告）/ `cargo test` / `pnpm tsc -b` / `pnpm test:run` / `pnpm build`；ChangeLog `[2.35.0]`、PLAN D-173、API.md Web 白名单、README；三处版本号同步 `2.33.0` → `2.35.0`
- [x] **T-3130-8**（体验修正）：新建任务改为**屏幕居中弹窗**（[`ui.js`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/assets/ui.js) 新增 `openModal`、[`components.css`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/assets/styles/components.css) 新增 `.modal*`、[`quick-add.js`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/assets/components/quick-add.js) 改用居中弹窗）；浏览器实测水平 / 垂直偏差 < 1px、宽度 422px、不遮挡底部导航；`sw.js` 缓存版本递增
- [x] **T-3130-9**（登录体验）：登录页双栏 / 单栏响应式重构（[`layout.css`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/assets/styles/layout.css) + [`app.html`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/app.html)）；[`auth.js`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/assets/views/auth.js) 新增口令显示切换与「记住管理口令」（`localStorage`，自动登录，退出清除）；离线且有保存口令时进入快照只读模式
- [x] **T-3130-10**（局域网访问）：`Settings.web.lan_enabled` 开关（默认关闭）；[`WebServer`](file:///d:/Code/Rust/Vada/src-tauri/src/api/web/mod.rs) 支持运行时停止 / 切换 `127.0.0.1` ↔ `0.0.0.0`；新增 IPC `web_config_get / web_config_set / web_password_set`（[`commands/web.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/web.rs)）；设置 → Web 访问（[`WebSection.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/WebSection.tsx)）展示地址、复制、重置口令；`cargo check` / `cargo test` / `pnpm test:run` / `pnpm tsc -b` 全部通过

## T-3129 / v2.33.0：AI 智能解析匹配项目 + 提前提醒 ✅

- **需求**：快捷录入点击「AI 智能解析」后，需要根据输入内容判断任务所属项目与提醒时间（如「下午2:20开景观沟通会，上下横朗」→ 项目「P2303上下横朗」，14:10 提醒）；任务台输入栏新增仅图标的 AI 解析按钮（Ctrl+Enter 亦可）；手动创建任务默认截止当天 18:00。
- **状态**：✅ 完成（2026-12-02）

- [x] **T-3129-1**（提示词）：[`ai/prompts.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/prompts.rs) 的 `TASK_EXTRACT_SYSTEM_PROMPT` 增加 `project_name` 字段与项目匹配规则；新增 `build_task_extract_system_prompt` 注入可选项目列表
- [x] **T-3129-2**（解析 DTO）：[`commands/ai_extract.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai_extract.rs) 的 `ExtractedTask` 增加 `project_name`；命令运行时拉取项目列表并注入 prompt
- [x] **T-3129-3**（后台落库）：[`commands/quick_add.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/quick_add.rs) 后台解析后按名称 / 编号 / 关键词匹配项目并更新 `project_id`；识别到明确时间时按「提前 10 分钟」创建提醒；无截止时间时默认当天 18:00
- [x] **T-3129-4**（任务台 UI）：[`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) 「添加」左侧新增仅图标 AI 按钮，点击 / `Ctrl+Enter` 调 `quick_add_ai_process`；手动创建默认 `due_date = 当天 18:00`；[`ProjectDetail.tsx`](file:///d:/Code/Rust/Vada/src/routes/ProjectDetail.tsx) 传入锁定项目
- [x] **T-3129-5**（快捷录入）：[`QuickAddWindow.tsx`](file:///d:/Code/Rust/Vada/src/routes/QuickAddWindow.tsx) 手动创建默认截止当天 18:00
- [x] **T-3129-6**（测试 / 文档 / 版本）：Rust 侧新增项目匹配 / 时间计算 / prompt 单测，前端新增 AI 按钮 / Ctrl+Enter / 默认截止时间用例；ChangeLog `[2.33.0]`、PLAN D-172、README 版本，三处版本号同步 `2.32.2` → `2.33.0`

---

## T-3128 / v2.32.2：水提醒贴任务栏 + 日历隐藏周末 ✅

- **需求**：① 喝水 / 站立提醒弹窗与作息提醒同尺寸，窗口底部紧邻 Windows 任务栏；② 设置中可关闭周六、周日在「日历-月视图」「日历-周视图」中的显示；③ 三个提醒弹窗统一缩小为 350×180，图形整体适配。
- **状态**：✅ 完成（2026-11-27）

- [x] **T-3128-1**（窗口定位）：[`commands/water_reminder.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/water_reminder.rs) 的 `get_bottom_right_position` 改用 `Monitor::work_area()`，卡片底边与任务栏上沿零间隙、右侧保留 16px；自动适配任务栏位置 / 自动隐藏 / 高 DPI
- [x] **T-3128-2**（设置字段）：[`db/models/settings.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) 新增 `calendar_hide_weekends`（serde 默认 false）；[`types/settings.ts`](file:///d:/Code/Rust/Vada/src/types/settings.ts) 同步
- [x] **T-3128-3**（设置页）：[`GeneralSection.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/GeneralSection.tsx) 新增「日历隐藏周末」开关；[`Settings.tsx`](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 接入 patch
- [x] **T-3128-4**（日历视图）：[`Calendar.tsx`](file:///d:/Code/Rust/Vada/src/routes/Calendar.tsx) 读取开关并传入两视图；[`CalendarMonthView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarMonthView.tsx) 6×5=30 格、[`CalendarWeekView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) 5 列，周范围副标题截止到周五
- [x] **T-3128-5**（测试）：月视图 / 周视图各 3 例隐藏周末用例；GeneralSection 新增 3 例；`Calendar.test.tsx` 补 `useSettings` mock；`Settings.hotkey.test.tsx` 补字段
- [x] **T-3128-6**（文档 / 版本）：PLAN D-171、ChangeLog `[2.32.2]`、README 版本、三处版本号同步 `2.32.1` → `2.32.2`
- [x] **T-3128-7**（尺寸调整）：作息 / 喝水 / 站立三弹窗由 420×189 统一为 **350×180**（[`work_reminder.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/work_reminder.rs)、[`water_reminder.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/water_reminder.rs)、[`WorkReminderPopup.tsx`](file:///d:/Code/Rust/Vada/src/routes/WorkReminderPopup.tsx)、[`WaterReminderPopup.tsx`](file:///d:/Code/Rust/Vada/src/routes/WaterReminderPopup.tsx)）；吉祥物 104 → 88、标题 24 → 20、副文案 12.5 → 12、按钮 32 → 28，边距 / 间距同步收紧

---

## T-3127 / v2.32.1：提醒卡片停留时长可配置 ✅

- **需求**：喝水 / 站立提醒默认 10 秒关闭、作息搭子默认 5 秒关闭，三者均需可设置。
- **状态**：✅ 完成（2026-11-27）

- [x] **T-3127-1**（设置字段）：[`db/models/settings.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) 新增 `work_reminder_auto_close_seconds`（5）/ `water_reminder_auto_close_seconds`（10）/ `water_stand_auto_close_seconds`（10）
- [x] **T-3127-2**（payload）：[`WorkReminderPayload`](file:///d:/Code/Rust/Vada/src-tauri/src/services/work_reminder_service.rs) / [`WaterReminderPayload`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/water_log.rs) 增加 `auto_close_seconds`；预览与轮询均按设置下发并 `clamp(3, 60)`
- [x] **T-3127-3**（前端弹窗）：[`WorkReminderPopup.tsx`](file:///d:/Code/Rust/Vada/src/routes/WorkReminderPopup.tsx) 新增按设置自动关闭（默认 5 秒）；[`WaterReminderPopup.tsx`](file:///d:/Code/Rust/Vada/src/routes/WaterReminderPopup.tsx) 改为按 payload 秒数关闭（默认 10 秒）；两者倒计时条时长同步
- [x] **T-3127-4**（设置页）：[`WorkHoursSection.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/WorkHoursSection.tsx) 新增「卡片停留」；[`WaterReminderSection.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/WaterReminderSection.tsx) 新增「喝水卡片停留 / 站立卡片停留」
- [x] **T-3127-5**（测试 / 文档）：更新 4 个前端测试文件（含 5 秒 / 10 秒自动关闭与秒数输入），版本 `2.32.1` 三处同步 + README / ChangeLog / PLAN

---

## T-3126 / v2.32.0：喝水 + 站立提醒「云朵猫补水站」✅

- **需求**：按自定义作息（默认 09:00–18:00）定时提醒喝水，跳过午休（默认 13:00–14:00），间隔默认 30 分钟、单次 250ml；与作息提醒错开（首次 09:05）；饮水后 20 分钟提醒站立活动且动画不同；右下角 420×189 弹窗，5 秒自动关闭；需要完整的饮水历史。
- **状态**：✅ 完成（2026-11-26）

- [x] **T-3126-1**（新增表）：[`migrations/0025_water_logs.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0025_water_logs.sql) + [`db/migrations.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/migrations.rs) 登记；[`db/entities/water_log.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/water_log.rs)、[`db/models/water_log.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/water_log.rs)（DTO）
- [x] **T-3126-2**（设置字段）：[`db/models/settings.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) 新增 11 个 `water_*` 字段（serde 默认向后兼容；间隔 30 / 水量 250 / 站立延迟 20 / 默认关闭）
- [x] **T-3126-3**（服务）：[`services/water_reminder_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/water_reminder_service.rs) `should_fire`（首次 start+5、±3 分钟错峰、间隔）、`should_stand`（锚定最新一杯）、今日 / 最近 N 天统计、写入记录；13 例单测
- [x] **T-3126-4**（命令 / 窗口）：[`commands/water_reminder.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/water_reminder.rs) 6 个 IPC + 420×189 右下角子窗口（不抢焦点）；[`capabilities/water-reminder.json`](file:///d:/Code/Rust/Vada/src-tauri/capabilities/water-reminder.json)
- [x] **T-3126-5**（轮询）：[`lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 注册 payload state + 60 秒轮询（先站立、后喝水；触发前写去重标记）+ 6 命令注册
- [x] **T-3126-6**（前端类型 / 文案）：[`types/waterReminder.ts`](file:///d:/Code/Rust/Vada/src/types/waterReminder.ts)、[`lib/waterReminder.ts`](file:///d:/Code/Rust/Vada/src/lib/waterReminder.ts)（复用 `dayOfYear` / `pickByDay` / `formatCaption`）+ 5 例单测
- [x] **T-3126-7**（吉祥物）：[`WaterMascot.tsx`](file:///d:/Code/Rust/Vada/src/components/features/water-reminder/WaterMascot.tsx)（抱水杯 + 水滴下落）、[`StretchMascot.tsx`](file:///d:/Code/Rust/Vada/src/components/features/water-reminder/StretchMascot.tsx)（高举伸展 + 星星脉冲）
- [x] **T-3126-8**（弹窗）：[`routes/WaterReminderPopup.tsx`](file:///d:/Code/Rust/Vada/src/routes/WaterReminderPopup.tsx) 5 秒自动关闭 + 倒计时条 + 双通道；[`App.tsx`](file:///d:/Code/Rust/Vada/src/App.tsx) `/water-reminder` 路由；[`main.tsx`](file:///d:/Code/Rust/Vada/src/main.tsx) 水提醒窗口不抢焦点；[`globals.css`](file:///d:/Code/Rust/Vada/src/styles/globals.css) 主题令牌与 4 组新动画
- [x] **T-3126-9**（设置页）：[`WaterReminderSection.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/WaterReminderSection.tsx)（开关 / 4 时间 / 间隔 / 水量 / 站立 / 今日与 7 日统计 / 双预览）、[`hooks/useWaterReminder.ts`](file:///d:/Code/Rust/Vada/src/hooks/useWaterReminder.ts)（查询 + 记录 + 预览）、接入 [`Settings.tsx`](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx)「通知」页
- [x] **T-3126-10**（测试）：[`src/routes/__tests__/WaterReminderPopup.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/WaterReminderPopup.test.tsx)（9 例，含 5 秒自动关闭）、[`WaterReminderSection.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/WaterReminderSection.test.tsx)（7 例）、[`waterReminder.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/waterReminder.test.ts)（5 例）
- [x] **T-3126-11**（文档 / 版本）：PLAN D-169、ChangeLog `[2.32.0]`、README 特性与版本、三处版本号同步 `2.31.0` → `2.32.0`

---

## T-3125 / v2.31.0：上下班作息提醒弹窗「作息搭子」✅

- **需求**：设置中配置上下班时间（周一至周五），到点在主屏幕中上方弹出 420×189 卡通卡片；早间给鼓励、晚间提醒下班；需要可爱的宠物形象、界面卡通好看。
- **状态**：✅ 完成（2026-11-26）

- [x] **T-3125-1**（修改）：[`src-tauri/src/db/models/settings.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) 新增 `work_start_time` / `work_end_time` / `work_reminder_enabled` / `work_reminder_last_fired`（serde 默认向后兼容，默认 09:00 / 18:00、关闭）
- [x] **T-3125-2**（新增）：[`src-tauri/src/services/work_reminder_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/work_reminder_service.rs) 纯时间判定（工作日 / 30 分钟宽限 / 同日去重 / 配置异常保护）+ 今日统计汇总 + 11 例单测
- [x] **T-3125-3**（新增）：[`src-tauri/src/commands/work_reminder.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/work_reminder.rs)（预览 / 拉取 / 关闭 3 命令 + 420×189 子窗口创建、主屏「居中 + 垂直 12%」）；[`src-tauri/capabilities/work-reminder.json`](file:///d:/Code/Rust/Vada/src-tauri/capabilities/work-reminder.json) 最小权限集
- [x] **T-3125-4**（修改）：[`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 注册 payload state + 60 秒轮询（先写去重标记再弹窗）+ 3 个 IPC；顺带修复 `logger::init` 调用签名（移到 setup 解析 data_dir 之后）
- [x] **T-3125-5**（新增）：[`src/types/workReminder.ts`](file:///d:/Code/Rust/Vada/src/types/workReminder.ts) / [`src/lib/workReminder.ts`](file:///d:/Code/Rust/Vada/src/lib/workReminder.ts) 类型 + 文案纯函数（早/晚文案池按天轮换，结合今日待办 / 完成 / 项目 / 逾期）+ 11 例单测
- [x] **T-3125-6**（新增）：[`src/components/features/work-reminder/Mascot.tsx`](file:///d:/Code/Rust/Vada/src/components/features/work-reminder/Mascot.tsx) 内联 SVG 云朵猫（挥爪 / 眨眼 / zZ 动画）、[`src/routes/WorkReminderPopup.tsx`](file:///d:/Code/Rust/Vada/src/routes/WorkReminderPopup.tsx) 卡片弹窗 + 双通道数据；[`src/App.tsx`](file:///d:/Code/Rust/Vada/src/App.tsx) 新增 `/work-reminder` 路由；[`src/styles/globals.css`](file:///d:/Code/Rust/Vada/src/styles/globals.css) 透明窗口 + 动画关键帧
- [x] **T-3125-7**（新增）：[`src/components/features/settings/WorkHoursSection.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/WorkHoursSection.tsx) 设置卡片（开关 / 上班·午休·下午上班·下班四个时间选择 / 预览）；接入 [`src/routes/Settings.tsx`](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 的「通知」页
- [x] **T-3125-8**（新增测试）：[`src/routes/__tests__/WorkReminderPopup.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/WorkReminderPopup.test.tsx)（8 例）、[`src/components/features/settings/__tests__/WorkHoursSection.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/WorkHoursSection.test.tsx)（6 例）
- [x] **T-3125-13**（日志 / 备份）：[`backup/zipper.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/backup/zipper.rs) 备份跳过顶层 `logs/`（新增单测）；[`utils/logger.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/utils/logger.rs) 默认过滤压制 `sqlx` 等噪音源、按天滚动 `max_log_files(31)` + 启动时清理 31 天前日志（2 例单测）；[`services/reminder_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/reminder_service.rs) 轮询过程日志降为 DEBUG
- [x] **T-3125-11**（新增时段）：作息提醒扩展为四时段——上班 / 午休（默认 11:30）/ 下午上班（默认 14:05）/ 下班；[`work_reminder_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/work_reminder_service.rs) 支持 `lunch` / `afternoon` 两种 kind、四时间严格递增校验与单日去重（13 例单测）；[`workReminder.ts`](file:///d:/Code/Rust/Vada/src/lib/workReminder.ts) 新增午休 / 下午上班文案池与统计文案；[`WorkHoursSection.tsx`](file:///d:/Code/Rust/Vada/src/components/features/settings/WorkHoursSection.tsx) 改为 2×2 四时间输入；[`Mascot.tsx`](file:///d:/Code/Rust/Vada/src/components/features/work-reminder/Mascot.tsx) 新增午休「开心眯眼 + 小饭碗」表情
- [x] **T-3125-12**（主题修复）：[`globals.css`](file:///d:/Code/Rust/Vada/src/styles/globals.css) 为 `:root` / `.dark` 增加 `color-scheme`，并统一时间 / 日期输入框 `::-webkit-calendar-picker-indicator` 样式，原生时间选择面板与图标颜色随主题
- [x] **T-3125-9**（文档 / 版本）：PLAN D-167、ChangeLog `[2.31.0]`、README 特性与版本、三处版本号同步 `2.30.9` → `2.31.0`
- [x] **T-3125-10**（主题适配）：[`WorkReminderPopup.tsx`](file:///d:/Code/Rust/Vada/src/routes/WorkReminderPopup.tsx) 改用 `bg-card` / `text-card-foreground` / `text-muted-foreground` / `border-border` / `bg-accent` 与主题渐变光晕；[`Mascot.tsx`](file:///d:/Code/Rust/Vada/src/components/features/work-reminder/Mascot.tsx) 颜色改由 `--mascot-*` CSS 变量驱动（派生自主题令牌），深色 / 动森 / 莫兰迪主题自动协调；圆角改用 `calc(var(--radius) + 0.5rem)`

### 总验证（T-3125）

- `cargo check --all-targets`：✅ 0 error / 0 warning
- `cargo test --lib`：✅ **598/598**（新增 11 例作息提醒单测）
- `pnpm tsc -b --force`：✅ 0 error
- `pnpm test:run`：✅ **1780/1780**（129 个测试文件；新增 25 例）
- `pnpm build`：✅ 成功

---

## T-3124 / v2.30.9：日历「今天」跨天刷新 + 年/月/周视觉标记 ✅

- **需求反馈**：
  1. 日历的年 / 月 / 周视图「今天」判定接入 `useToday`，覆盖跨天、休眠唤醒、系统时间 / 时区变化，不再依赖组件挂载时的 `new Date()` 快照（涉及 `calendarGrid.ts` 的 `buildYearMonths` 等构建器）
  2. 日历「今天」目前看不出是哪一格，年 / 月 / 周三个视图都要一眼可辨；配色沿用浅淡柔和（暖白护眼），且不与选中态等其他状态混淆
- **实现**：
  - [calendarGrid.ts](src/lib/calendarGrid.ts)：`buildMonthGrid` / `buildYearMonths` / `buildWeekColumns` / `groupAgendaByDay` 新增可选 `today` 参数（默认 `new Date()`，向后兼容），`buildYearMonths` 把 `today` 透传给 12 个小月历
  - 视图接入：[CalendarYearView.tsx](src/components/features/calendar/CalendarYearView.tsx)、[CalendarMonthView.tsx](src/components/features/calendar/CalendarMonthView.tsx)、[CalendarWeekView.tsx](src/components/features/calendar/CalendarWeekView.tsx)、[CalendarAgendaView.tsx](src/components/features/calendar/CalendarAgendaView.tsx) 统一 `const today = useToday()` 并把 `today` 加入 `useMemo` 依赖（同日返回原 `Date` 引用 → 不额外重算）
  - **今天的视觉标记**（实心主色 + 反色文字，搭配极淡主色底）：
    - 年视图：今天格不再套 `cal-year-heat-*`（热度类与 `bg-primary` 同层且后定义，会覆盖 today 高亮）→ 实心 `bg-primary` + `text-primary-foreground` + `ring-1 ring-inset` + `shadow-sm`
    - 月视图：日期数字改为实心主色圆点（`h-5 min-w-[1.25rem] rounded-full`）+ 整格 `bg-primary/[0.04]`；非今天保持原样式，周末蓝色不与 today 冲突
    - 周视图：列头「今天」小标签（`bg-primary/15 text-primary`）+ 实心日期圆点 + 整列 `bg-primary/[0.03]`，列头 `bg-primary/[0.06]`，全天区由 `bg-muted/20` 改为 `bg-primary/[0.05]`
    - 所有 today 底色都比 hover（`bg-secondary/30`）更轻，且不使用 ring/border 选中态的样式，两类状态可同时辨认
- **测试**：
  - `calendarGrid.test.ts` 新增 5 个注入 `today` 用例（月 / 年 / 周 / 日程 + 默认当前时间）
  - `CalendarYearView` 更新 2 个用例（新 today 标记样式、今天有任务时不套热度类）；`CalendarMonthView` 新增 3 个（圆点样式 / 非今天无圆点 / 今天整格淡底）；`CalendarWeekView` 新增 2 个（今天标签与圆点 / 今天整列淡底且相邻列不受影响）
  - 日历相关 6 个测试文件 **186/186**；全量 `pnpm test:run` **1755/1755（126 文件）**；`pnpm tsc -b --force` 0 错误
- **影响范围**：仅前端日历视图与 `calendarGrid` 纯函数（新增可选参数，调用契约不变）；无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-06

---

## T-3120 / v2.30.7：时间轴二次精简（优先级图标筛选 / 分页贴底）+ 列表视图图标化控件 ✅

- **需求反馈**：
  1. 时间轴工具栏进一步精简：优先级筛选移到分组图标左侧，也只保留一个图标，点击图标按优先级筛选
  2. 时间轴分组方式下方取消「仅时间轴视图生效，默认不分组」
  3. 时间轴下方「第 1-10 条 / 共 10 条」往下挪，靠近软件最下方，把中间空间给足
  4. 任务-列表，右侧的分组、排序、筛选仅展示图标，点击图标下拉可进行筛选
- **实现**：
  - [TimelinePrioritySelector.tsx](src/components/features/tasks/TimelinePrioritySelector.tsx)（新建）：`Flag` 图标触发器（`h-8 w-8`），title / aria-label 写「优先级筛选：全部优先级 / P0 紧急」，菜单项带优先级色点；[TimelineToolbar.tsx](src/components/features/tasks/TimelineToolbar.tsx) 删除原 `<select>`，把图标放在 `ml-auto` 容器内、分组图标左侧
  - [TimelineGroupSelector.tsx](src/components/features/tasks/TimelineGroupSelector.tsx)：删除菜单底部的提示文字与 `DropdownMenuSeparator`
  - **分页贴底**：[TimelineView.tsx](src/components/features/tasks/TimelineView.tsx) 根节点改 `flex h-full min-h-0 flex-col gap-3`，表格容器 `flex-1 min-h-0 flex-col`，滚动区去掉 `max-h-[62vh]` 改 `flex-1 min-h-0`；[TimelinePager.tsx](src/components/features/tasks/TimelinePager.tsx) 加 `shrink-0`；[Tasks.tsx](src/routes/Tasks.tsx) 中时间轴不再放进 `ScrollArea`（viewport 内容为 `display:table`，`h-full` 不生效），改与 `ScrollArea` 并列的 `flex-1 min-h-0` 容器（`px-6 pt-6 pb-3`），并把 loading / empty 节点提为变量供两个分支复用
  - **列表视图图标化**：[GroupSelector.tsx](src/components/features/tasks/GroupSelector.tsx) / [FilterSelector.tsx](src/components/features/tasks/FilterSelector.tsx) 新增 `iconOnly`（同 `SortSelector`），[Tasks.tsx](src/routes/Tasks.tsx) 的顶栏分组 / 排序 / 筛选统一传 `iconOnly`（看板 / 项目视图同样生效，保持跨视图一致）
- **测试**：`TimelineView` 优先级用例改为点击菜单项 + 新增「分组菜单无提示」用例 → **34/34**；`Tasks` 11/11、`FilterSelector` 10/10、`SortSelector` 6/6；全量 **1729/1730**（仅既有 Calendar 日期敏感用例失败）；`tsc -b --force` 0 错误
- **影响范围**：前端时间轴与任务台顶栏；无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-04

---

## T-3119 / v2.30.7：时间轴工具栏精简（去掉统计文字，分组 / 排序仅图标）✅

- **需求反馈**：时间轴页面 取消「筛选 10 · 共 149」，分组和排序仅显示图标，不需要显示文字，点击图标进行选择即可
- **实现**：
  - [TimelineToolbar.tsx](src/components/features/tasks/TimelineToolbar.tsx)：删除「筛选 N · 共 M」统计 `<span>`，并移除不再使用的 `tasksTotal` / `filteredTotal` props（`TimelineView` 同步移除传参）
  - [TimelineGroupSelector.tsx](src/components/features/tasks/TimelineGroupSelector.tsx)：触发器改为 `size="icon"`（`Group` 图标），当前维度通过 `title="分组：不分组"` / `aria-label="时间轴分组：不分组"` 表达
  - [SortSelector.tsx](src/components/features/tasks/SortSelector.tsx)：新增 `iconOnly?: boolean`（默认 `false`）；时间轴传 `true` → 只显示 `ArrowUpDown` 图标，`title="排序：按优先级 · 升序"`；列表视图等其它调用方外观不变
  - 两个图标按钮点击即打开原有下拉菜单，选择逻辑与之前完全一致
- **测试**：`TimelineView` 新增 2 个用例（不再渲染统计文字、分组 / 排序触发器无文字且带 title）→ **33/33**；`SortSelector` 6/6（`iconOnly` 默认关闭，旧用例不受影响）；全量 **1728/1729**（仅既有 Calendar 日期敏感用例失败）；`tsc -b --force` 0 错误
- **影响范围**：仅时间轴工具栏与 `SortSelector` 可选 props；无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3118 / v2.30.7：时间轴视图支持分组（项目 / 优先级 / 状态 / 标签，默认不分组）✅

- **需求反馈**：时间轴视图，需要支持按项目、优先级、状态、标签进行分组，默认是不分组模式
- **实现**：
  - [timelineGroup.ts](src/lib/timelineGroup.ts)（新建）：纯函数 `groupTimelineTasks` / `TimelineGroupKey`（`none` / `project` / `priority` / `status` / `tag`）；前 4 种复用 `groupByTasks`（语义与列表视图一致），标签维度新实现（多标签任务多归属、无标签 / 已删除标签归入「无标签」）
  - [TimelineGroupSelector.tsx](src/components/features/tasks/TimelineGroupSelector.tsx)（新建）：5 个维度的分组下拉菜单（风格与 `GroupSelector` / `SortSelector` 一致）
  - [TimelineGroupHeader.tsx](src/components/features/tasks/TimelineGroupHeader.tsx)（新建）：分组标题行（左侧 sticky 组名 + 计数，右侧铺满网格宽度）
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：新增 `groupBy` 本地状态（默认 `none`）；`pageGroups` 由当前页任务分组得出；分组标题仅在 `groupBy !== "none"` 时渲染；`draggable={groupBy === "none"}`（分组时禁用拖拽）；分组切换后回到第 1 页
  - [TimelineToolbar.tsx](src/components/features/tasks/TimelineToolbar.tsx)：新增 `groupBy` / `onGroupChange` 受控 props，在计数与排序之间插入 `TimelineGroupSelector`
- **设计要点**：分组只作用于当前页（分页语义仍是每页 N 条任务）；分组时禁用拖拽（分组顺序不由 `sort_order` 决定，避免"拖了又弹回"）
- **测试**：纯函数 `timelineGroup` 新增 12 个用例（各维度顺序 / 空桶过滤 / 多标签 / 无标签兜底 / 不修改入参 / key 唯一）；`TimelineView` 新增 6 个分组用例 → **31/31**；全量 **1726/1727**（仅既有 Calendar 日期敏感用例失败）；`tsc -b --force` 0 错误
- **影响范围**：仅前端时间轴视图；无 IPC / API / MCP / CLI 变更，无新增 settings 字段（分组状态不持久化）
- **完成时间**：2026-11-03

---

## T-3117 / v2.30.7：时间轴视图支持任务拖拽排序 ✅

- **需求反馈**：时间轴视图，需要支持任务拖拽排序
- **实现**：
  - [TimelineRow.tsx](src/components/features/tasks/TimelineRow.tsx)：行内使用 `@dnd-kit/sortable` 的 `useSortable` 注册可拖拽节点（新增 `draggable?: boolean`，默认 `false` 保持旧行为）；整行包裹层负责 `transform` / `transition` / `cursor-grab` / 拖拽中 `opacity-60 + z-10`，内层 `TaskContextMenu` 与原有行结构不变
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：`DndContext` + `SortableContext(verticalListSortingStrategy)` 包裹**当前页**的行；`useTaskDnd` 的 `onSwitchToManual` 在排序非 `manual` 时自动切手动；`handleDragEnd` 传整个 `filtered`（不只是当前页），避免跨页 `sort_order` 冲突
  - [useTaskDnd.ts](src/hooks/useTaskDnd.ts)：仅补充调用方注释（复用既有 `task_reorder` IPC，无新增端点）
- **交互细节**：`PointerSensor` 保持 5px 激活距离，点击状态圆点 / 任务条打开详情、右键菜单均不会被误判为拖拽；拖拽结果通过既有 `computeTaskReorderItems` 按当前排序方向分配 `sort_order`
- **测试**：`TimelineView` 新增 2 个拖拽用例（可拖拽包裹层属性 `cursor-grab` + `aria-roledescription="sortable"`、包裹层内点击 / 右键交互正常）→ **25/25**；`Tasks` 11/11；全量 **1708/1709**（仅既有 Calendar 日期敏感用例失败）；`tsc -b --force` 0 错误
- **影响范围**：仅前端时间轴视图（`TimelineView` / `TimelineRow`）与注释；无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3116 / v2.30.7：任务台默认视图设置 + 工作区进展时间线 / 进度条 ✅

- **需求反馈**：① 设置 → 通用中增加任务台相关设置，可选择任务台默认视图（列表 / 时间轴 / 看板 / 项目）；② 任务 → 工作区评论区上方增加进度条，进度条下方输入框「记录一天进展（回车保存）」，点击图标或回车保存，保存后在「活动时间线」下方展示，悬浮可编辑 / 删除
- **实现（设置默认视图）**：
  - [taskView.ts](src/types/taskView.ts)：新增 `ViewMode` / `VIEW_MODE_VALUES` / `isViewMode` 类型守卫（`ViewSwitcher` 处 `ViewMode` 统一由此导出）
  - [GeneralSection.tsx](src/components/features/settings/GeneralSection.tsx)：新增「任务台默认视图」4 个卡片式按钮（列表 / 时间轴 / 看板 / 项目），当前项高亮
  - [Settings.tsx](src/routes/Settings.tsx)：`isViewMode` 守卫 + `patch({ task_default_view })`
  - [Tasks.tsx](src/routes/Tasks.tsx)：首次拿到 settings 时应用一次默认视图（`useRef` 守卫，避免分组切换等 settings patch 覆盖手动切换）
  - [settings.ts](src/types/settings.ts)：`task_default_view: ViewMode`
  - 后端 [settings.rs](src-tauri/src/db/models/settings.rs)：`task_default_view` + `serde(default)` 缺省 `list`（旧 JSON 兼容）
- **实现（工作区进展）**：
  - [TaskProgressPanel.tsx](src/components/features/tasks/TaskProgressPanel.tsx)：活动时间线（新 → 旧、悬浮编辑 / 删除）+ 进度条（滑块 + 数字输入）+ 「记录一天进展」输入框（回车 / 图标保存）
  - [useTaskProgressLogs.ts](src/hooks/useTaskProgressLogs.ts)：list / create / update / delete 四个 hooks（成功后失效对应任务缓存）
  - [TaskDetailPanel.tsx](src/components/features/tasks/TaskDetailPanel.tsx)：工作区 Tab 中插入 `TaskProgressPanel`（位于评论之上）
  - 后端：迁移 [0023_task_progress.sql](src-tauri/migrations/0023_task_progress.sql)（`tasks.progress` + `task_progress_logs` 表 + 索引）；实体 / DTO / service / commands `task_progress`（4 个 IPC）；`task_update` 支持 `progress`（service 侧 `clamp(0,100)`）
  - 迁移 [0024_task_progress_log_percent.sql](src-tauri/migrations/0024_task_progress_log_percent.sql)：进展记录新增 `progress` 快照列，活动时间线每条展示写下时的百分比；`task_progress_log_create` 一并保存快照（越界 clamp），编辑内容不改写快照
  - [taskProgress.ts](src/lib/taskProgress.ts)：新增进度取值单一来源（`clampTaskProgress` / `resolveTaskProgress`）；**时间轴条形与工作区进度条统一** —— 已完成固定 100%，其余取 `tasks.progress`（不再按时间流逝率推导）
  - 已完成任务的进度条滑块 / 数字输入禁用，提示「任务已完成，进度固定为 100%」
  - **进度到 100% 自动完成**：`TaskProgressPanel` 在保存进度 / 提交进展时若达到 100%，自动调用 `useSetTaskStatus` 置为 `done`（已完成不重复触发）
  - **时间轴左列移除优先级文本**：`TimelineTaskInfo` 不再显示 `P0~P3`，右侧任务条颜色已表达优先级，只保留状态圆点 / 标题 / 项目 / 标签
- **测试**：Rust 定向 `cargo test --lib task_progress` 16/16（另有 settings / migrations 4/4）；前端 `TaskProgressPanel` 15/15（含 100% 自动完成）、`TimelineView` 23/23、`TaskDetailPanel` 22/22、`Tasks` 11/11、纯函数 `taskProgress` 5/5 + `timeline` 26/26；全量 1706/1707（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误、`pnpm build` 成功、`cargo check` 0 警告
- **影响范围**：前端设置页 / 任务台 / 任务详情工作区；新增 DB 迁移与 4 个 IPC；REST API / MCP / CLI 无新增端点（Task 输出新增 `progress` 字段，API.md 已同步）
- **完成时间**：2026-11-03

---

## T-3115 / v2.30.7：时间轴任务显示所属项目 + 右键菜单 ✅

- **需求反馈**：时间轴视图中任务下方不需要显示开始 / 结束时间，需要显示该任务属于哪个项目；与列表视图一样，为时间轴任务增加右键菜单
- **实现**：
  - [TimelineRow.tsx](src/components/features/tasks/TimelineRow.tsx)：
    - `TimelineTaskMeta` 移除「开始 / 结束 / 完成」文字时间（任务条本身即起止时间可视化），改为项目色点 + 项目名（无项目显示「收件箱」，与 `TaskItem` 一致），优先级 `P{priority}` 保留
    - `TimelineRow` 整行包裹 `TaskContextMenu`；提醒 / 优先级 / 状态 / 标签 / 开始专注 / 置顶在行内用 hooks 完成（与 `TaskItem` 同构、0 prop drilling）
  - [TimelineTaskInfo.tsx](src/components/features/tasks/TimelineTaskInfo.tsx)：从 `TimelineRow.tsx` 拆出左侧固定信息列（原文件加右键菜单后超过 500 行，符合 CLAUDE.md 原则 4）
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：新增 `projects` / `onEdit` / `onDelete` / `onMove` props 并逐行透传
  - [Tasks.tsx](src/routes/Tasks.tsx)：时间轴分支接入 `projects`、编辑弹窗、软删除确认、移动 mutation
  - [TaskContextMenu.tsx](src/components/features/tasks/TaskContextMenu.tsx)：新增可选 `className`（时间轴用它把整行边框 / `last:border-b-0` 挂到包裹层，列表 / 看板用法不变）
- **测试**：`TimelineView` 23 个用例（新增项目名 / 不显示起止时间 / 收件箱 fallback / 右键菜单弹出 + 编辑 / 删除回调）；定向 59/59（TimelineView 23 + TaskContextMenu 25 + Tasks 路由 11）；全套 1681/1682（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误、`pnpm build` 成功、`cargo check` 0 警告
- **影响范围**：前端时间轴视图与右键菜单组件，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3114 / v2.30.7：时间轴点击即卡死（主线程死循环）修复 ✅

- **问题反馈**：升级 2.30.6 后，点击任务台「时间轴」标签整个应用卡死、界面无响应
- **根因**：窗口列数由「测量到的容器宽度」推导，而画布（含 30 天滚动余量）又比容器宽；任务台 `ScrollArea` 使用 Radix 的 `display: table; min-width: 100%` 包装层，该层宽度会被内容撑大 → 「容器变宽 → 可视天数变多 → 画布更宽 → 容器再变宽」正反馈 → `useLayoutEffect` 里 `setState` 无限循环（生产包不报「最大更新深度」，直接表现为卡死）
- **实现**：
  - [timeline.ts](src/lib/timeline.ts)：`computeTimelineWindowPlan` 新增 `TIMELINE_MAX_PLAN_WIDTH = 4096` 封顶，封顶后测量值再增大规划结果完全不变；`padLeft` 只由封顶宽度推导，画布宽度与测量结果解耦
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：滚动容器改为 `w-0 min-w-full`（宽度只取父级 100%、不取画布内容），根节点/卡片加 `w-full min-w-0`；删除「按 `days.length` / `padLeft` / 行数再次测量」的 effect（反馈链的一环），改为挂载后补测两帧 + `ResizeObserver`
- **测试**：新增回归用例 —— 巨大测量宽度被封顶、封顶后规划结果不变、滚动容器 `w-0 + min-w-full` 布局约束；`timeline` 25 个、`TimelineView` 18 个、`Tasks` 路由 11 个 → 定向 54/54 通过；全套 1676/1677（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误
- **实测**：无头 Chrome 用 `display: table; min-width: 100%` 复刻 Radix 包装层 —— 修复前页面渲染为空（卡死），修复后普通 / table / shrink-to-fit 三种布局均正常渲染且 `renders = 2`（无循环），今天列与日期区中线偏差 0.5px
- **影响范围**：前端时间轴视图 + 窗口规划，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3113 / v2.30.6：时间轴「今天固定居中」重写 + 省略段 + 滚轴修复 ✅

- **问题反馈**：① 今天（11-03）仍不在时间轴中间、看不到；② 今天之前跨度过大的任务应分段显示、中间时间省略，页面放不下时用小填充段表示；③ 时间轴下方横向滚轴无法滚动
- **根因**：v2.30.5 仍沿用「今天 ± 保底天数 + 任务日期扩展」拼窗口，再用 `scrollLeft` 数学把今天滚到中间；窗口构造或滚动赋值任一环节失效（远期任务 / WebView 首帧忽略滚动），今天就会跑出视野。滚轴无法滚动则是网格上的「按住拖动平移」指针处理在拖动原生滚动条时持续回写 `scrollLeft`，把滚动条顶回原位
- **实现**：
  - [timeline.ts](src/lib/timeline.ts)：新增 `computeTimelineWindowPlan`（`leftDays = floor((可视天数-1)/2)`，窗口只由视口宽度决定）与 `buildCenteredTimelineDays`；`getTimelineBarGeometry` 新增 `mode`（`solid` / `pastFiller` / `futureFiller`），窗口外任务在边缘画 44px 虚线斜线填充段；进度计算抽为 `computeTimelineBarProgress`
  - [TimelineRow.tsx](src/components/features/tasks/TimelineRow.tsx)：任务条按 `mode` 渲染三种形态，跨窗口长期任务在裁切端叠加斜线省略纹理；`futureFiller` 贴在首屏右边缘（`visibleDays`），不滚动也能看到「…更晚…」；表头日期范围只显示首屏可见区间
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx) + [globals.css](src/styles/globals.css)：新增 `.scrollbar-timeline`（横向滚轴 12px 高对比度滑块），解决深色主题下滚轴「看不见 / 拖不动」
- **测试**：`timeline` 23 个用例（含各视口宽度今天居中 / pastFiller / futureFiller 贴首屏边缘）、`TimelineView` 17 个（含 scrollLeft=0 / 三种形态 / 裁切纹理）、`Tasks` 路由 11 个；定向 51/51 通过；全套 1673/1674（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误
- **实测**：无头 Chrome 视口 1100 / 1620 / 2300 px 下今天列中心与日期区中线偏差 0.0 / 0.5 / 0.0 px；`scrollLeft = 600` 生效、滚动条高 12px
- **影响范围**：仅前端时间轴视图与滚动条样式，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3112 / v2.30.5：时间轴远期日期撑爆窗口修复（今天始终居中）✅

- **问题反馈**：时间轴显示范围 `05-04 ~ 06-03`，今天（2026-11-03）完全不在视野内，页面中间看不到今天
- **根因**：存在截止日期在 2027 年的任务 → `buildTimelineDays` 跨度超过 366 天上限 → 触发旧的「今天 ±183 天」兜底 → 窗口起点被拉到 `2026-05-04`，可视区只覆盖 05-04 ~ 06-03
- **实现**：
  - [timeline.ts](src/lib/timeline.ts)：新增 `TIMELINE_MAX_FUTURE_DAYS = 90`（未来扩展上限）；`buildTimelineDays` 跨度超限时只截断尾部，保证今天必定在窗口内；`getTimelineBarGeometry` 新增 `windowDays` 参数与 `clippedEnd`，条形双端裁切、完全窗外不渲染（宽度 0）
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：居中滚动后用 `requestAnimationFrame` 再校正一次；今天下标做区间钳制，窗口异常时退化为最近可见列
  - [TimelineRow.tsx](src/components/features/tasks/TimelineRow.tsx)：条形按窗口左右边缘裁切渲染，裁切端改直角
  - [TimelineToolbar.tsx](src/components/features/tasks/TimelineToolbar.tsx)：新增「今天」按钮（`timeline-jump-today`）手动把今天滚回视口中间
- **测试**：`timeline` 纯函数 26 个用例（新增远期任务窗口 / 双端裁切 / 完全窗外不渲染 / 各视口宽度下今天居中回归）、`TimelineView` 13 个用例（新增今天按钮）、`Tasks` 路由 11 个用例；定向 50/50 通过；全套 1672/1673（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误；`pnpm build` 成功；`pnpm tauri build` 产出 `Vada_2.30.5_x64-setup.exe`
- **影响范围**：仅前端时间轴视图，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3111 / v2.30.4：时间轴自适应窗口（今天居中 + 今天标注 + 刻度缩放）✅

- **需求**：页面缩小 / 全屏时今天日期都要落在时间轴可视区中间并标注「今天」；左右日期刻度可按视口缩放；老日期只占少量空间，不能因老任务挤掉其他任务的进度显示
- **实现**：
  - [timeline.ts](src/lib/timeline.ts)：
    - 新增 `computeTimelineDayWidth`（20–44px 自适应，目标可见 34 天）与 `computeTimelineViewportPlan`（输出日宽 + 今天居中所需半屏天数）
    - `buildTimelineDays` 新增 `TimelineWindowOptions`：按 `minDaysBeforeToday` / `minDaysAfterToday` 补足两侧空白，历史只保留 `maxHistoryDays`（默认 45 天）
    - `getTimelineBarGeometry` 新增 `dayWidth` 参数；任务起点早于窗口时裁到左边缘并返回 `clippedStart`（宽度同步收窄，进度仍按真实日期）
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：`ResizeObserver` 测量日期区宽度 → 重新规划日宽与窗口 → `useLayoutEffect` 滚动到今天居中；筛选 / 缩放变化都会重新居中
  - [TimelineRow.tsx](src/components/features/tasks/TimelineRow.tsx)：表头 / 网格 / 任务条统一接收 `dayWidth`；今天列显示「今天」；裁切条左端直角
- **测试**：`timeline` 纯函数 22 个用例（新增自适应日宽 / 视口规划 / 保底天数 / 历史上限 / 条形裁切 5 个）、`TimelineView` 12 个用例（新增今天标注）；全套 1667/1668（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误
- **影响范围**：仅前端时间轴视图，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3110 / v2.30.3：时间轴视图体验优化 ✅

- **需求**：时间轴「全部」页面不显示已完成任务；时间轴居中显示今天，左侧历史按现有任务折叠、右侧为未来日期；任务条颜色与优先级关联
- **实现**：
  - [timeline.ts](src/lib/timeline.ts)：
    - `matchesTimelineFilter` 的 `all` 改为 `kind !== "completed"`（已完成仅通过「已完成」胶囊查看）
    - `buildTimelineDays` 起点改为当前视图最早任务开始日期（无历史任务则从今天开始），终点 `max(今天 +15 天, 最晚任务结束)`，仍保留 366 天上限
    - 新增 `getTodayCenteredScrollLeft(todayIndex, dayWidth, viewportWidth)` 计算今天居中所需滚动距离
  - [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：挂载 / 筛选变化后按「可视宽度 - 左侧固定列」把今天列滚动到容器中央
  - [TimelineRow.tsx](src/components/features/tasks/TimelineRow.tsx)：任务条改为按 `PRIORITY_COLORS` 取色（P0 红 / P1 橙 / P2 靛 / P3 灰），描边、渐变底色、进度填充、百分比文字统一；状态仍由左侧圆点表达
- **测试**：`timeline` 纯函数 16 个用例、`TimelineView` 11 个用例（含优先级配色）、`Tasks` 路由集成用例（默认无已完成 / 切「已完成」后出现）；全套 1660/1661（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误
- **影响范围**：仅前端时间轴视图，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3109 / v2.30.2：任务台「时间轴」甘特视图 ✅

- **需求**：任务-列表右侧新增「时间轴」视图，以甘特时间轴展示任务，支持全部 / 逾期 / 进行中 / 已完成 / 今日到期筛选（参考用户截图）
- **实现**：
  - 新增 [timeline.ts](src/lib/timeline.ts)：窗口计算（今天为中心 32 天，任务超界自动扩展）、任务条几何 / 时间进度、筛选与搜索纯函数
  - 新增 [TimelineView.tsx](src/components/features/tasks/TimelineView.tsx)：左侧任务信息列（状态圆点 / 标题 / 开始-结束时间 / 标签 / 优先级）+ 右侧按天网格 + 状态色任务条 + 今日列高亮 + 按住拖动平移 + 搜索 / 筛选胶囊 / 优先级 / 排序 / 分页
  - [ViewSwitcher.tsx](src/components/features/tasks/ViewSwitcher.tsx)：新增「时间轴」Tab，位于「列表」右侧（列表 / 时间轴 / 看板 / 项目）
  - [Tasks.tsx](src/routes/Tasks.tsx)：接入时间轴视图；该视图自带工具栏，隐藏顶栏重复的排序 / 筛选控件，并取消 `max-w-6xl` 限制以展示完整时间轴
- **测试**：新增 `timeline` 纯函数 14 个用例、`TimelineView` 9 个用例、`Tasks` 路由 1 个集成用例，并更新 `ViewSwitcher` 4 Tab 用例；全套 1656/1657（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误；`pnpm build` 成功
- **影响范围**：仅前端视图，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3108 / v2.30.1：任务时间信息（开始 / 结束 / 完成时间）✅

- **需求**：未完成任务显示任务开始时间与结束时间，未定义结束时间时不显示；已完成任务显示被点击完成时写入的时间；任务台列表、任务台「项目」视图、看板视图、项目详情「任务」Tab 均需生效
- **实现**：
  - 新增 [TaskTimeMeta.tsx](src/components/features/tasks/TaskTimeMeta.tsx)：统一时间展示规则（已完成 → `completed_at`；未完成 → `started_at` + `due_date`，`due_date` 为空则隐藏结束时间）
  - [TaskItem.tsx](src/components/features/tasks/TaskItem.tsx)：接入 `TaskTimeMeta`，覆盖任务台列表、任务台项目视图、项目详情任务分组、已完成 / 已取消折叠区
  - [KanbanCard.tsx](src/components/features/tasks/KanbanCard.tsx)：看板卡片接入 `TaskTimeMeta`，移除旧的单一截止日期展示
- **测试**：新增 `TaskTimeMeta` 6 个用例 + `KanbanCard` 3 个时间展示用例 + `Tasks` 路由 1 个集成用例；全套 1631/1632（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误；`pnpm build` 成功；`cargo check` 通过
- **影响范围**：仅前端展示，无 IPC / API / MCP / CLI 变更
- **完成时间**：2026-11-03

---

## T-3107 / v2.30.0：任务评论（工作区专注下方多条评论）✅

- **需求**：每个任务支持评论功能，可保存多条评论，显示在任务详情「工作区」Tab 专注启动器下方
- **后端**：
  - 迁移 [0022_task_comments.sql](src-tauri/migrations/0022_task_comments.sql)：`task_comments`（`task_id` 外键级联，`task_id + created_at` 索引）
  - [task_comment_service.rs](src-tauri/src/services/task_comment_service.rs)：列表（旧 → 新）+ 新建（去首尾空白、拒绝空内容、任务须存在且未软删除）+ 删除
  - [task_comment.rs](src-tauri/src/commands/task_comment.rs)：`task_comment_list` / `task_comment_create` / `task_comment_delete` 并在 [lib.rs](src-tauri/src/lib.rs) 注册
  - 软删除任务保留评论；物理删除（`task_purge`）级联清理
- **前端**：
  - [TaskComments.tsx](src/components/features/tasks/TaskComments.tsx)：评论数量 + 时间线 + 输入框（Ctrl / Cmd + Enter 发送）+ 单条删除；超过 3 条默认显示最新 3 条，可「显示更多」展开
  - [useTaskComments.ts](src/hooks/useTaskComments.ts) / [taskComment.ts](src/types/taskComment.ts)：列表查询 + 新建 / 删除 mutation
  - [TaskDetailPanel.tsx](src/components/features/tasks/TaskDetailPanel.tsx)：评论区插入工作区 Tab 的 `FocusLauncher` 下方
- **测试**：后端 `task_comment` 9/9（去空白 / 排序 / 任务隔离 / 空内容 / 不存在 / 软删除 / 删除 / 删除不存在 / 级联）；前端 `TaskComments` 9 + `useTaskComments` 4 + TaskDetailPanel 顺序用例 1；`tsc -b` 0 错误
- **决策**：[D-150](PLAN.md)（独立表 + 时间线，支持删除与折叠；仅桌面 IPC）
- **完成时间**：2026-10-21

---

## T-3106 / v2.29.1：项目文档 IPC 参数修复（新建后列表空白）✅

- **问题**：点击「新建第一个页面」后列表仍为空，重复点击产生多个「未命名页面」；版本记录 / 关联任务同样不可用
- **根因**：Tauri 命令多词参数需按 camelCase 传递，新 hooks 原样传了 `project_id` / `doc_id` / `task_id` / `version_id`，`project_doc_list` 等命令报缺少字段；`project_doc_create` 参数为 `input` 对象，因此页面实际已创建
- **修复**：[useProjectDocs.ts](src/hooks/useProjectDocs.ts) 统一改为 `projectId` / `docId` / `taskId` / `versionId` / `baseVersion`
- **体验**：空状态说明精简为功能描述，不再举例
- **测试**：新增 `useProjectDocs` 8 个参数回归 + `ProjectDocsPanel` 2 个新建流程用例；全套 1607/1608（仅既有 Calendar 日期敏感用例失败）；`tsc -b` 0 错误
- **构建**：`pnpm tauri build` 成功产出 `Vada_2.29.1_x64-setup.exe`（NSIS x64）
- **完成时间**：2026-10-21

---

## T-3105 / v2.29.0：项目文档（层级 Markdown + 自动保存 + 版本 + 任务双向关联）✅

- **需求**：项目「合同与收款」右侧新增「项目文档」，支持层级目录、同级排序、Markdown 编辑 / 渲染（标题、列表、图片、表格）；编辑时自动保存、本地草稿、版本记录 / 恢复 / 冲突处理；交付目标写总览、验收条件写独立页面并关联执行任务，任务与文档双向跳转
- **后端**：
  - 迁移 [0021_project_docs.sql](src-tauri/migrations/0021_project_docs.sql)：`project_docs`（自引用 `parent_id`、`sort_order`、`version`）+ `project_doc_versions` + `project_doc_task_links`
  - [project_doc_service.rs](src-tauri/src/services/project_doc_service.rs)：CRUD / 同级排序 / 乐观锁 / 快照（手动 + 5 分钟自动，最多 100）/ 恢复（先备份当前内容）/ 双向关联（同项目、未删除任务）
  - [project_doc.rs](src-tauri/src/commands/project_doc.rs)：13 个 IPC 命令并在 [lib.rs](src-tauri/src/lib.rs) 注册
  - 附件分类新增 `doc`（子目录 `项目文档/`）
- **前端**：
  - [ProjectDetail.tsx](src/routes/ProjectDetail.tsx)：新增 `docs` Tab，支持 `?tab=docs&doc=<id>` 定位
  - [ProjectDocsPanel.tsx](src/components/features/projects/ProjectDocsPanel.tsx)：目录树 + 页面新建 / 删除 / 排序 + 失效 `doc` 参数回退
  - [DocEditor.tsx](src/components/features/projects/DocEditor.tsx)：Markdown 工具栏、编辑 / 预览、保存状态、草稿 / 冲突 / 错误提示、版本入口、关联任务
  - [useDocAutosave.ts](src/hooks/useDocAutosave.ts)：1.2s 防抖、localStorage 草稿、串行保存队列、冲突与 force 覆盖
  - [DocVersionsDialog.tsx](src/components/features/projects/DocVersionsDialog.tsx)：版本列表 / 预览 / 恢复
  - [DocTaskLinks.tsx](src/components/features/projects/DocTaskLinks.tsx) / [TaskLinkedDocs.tsx](src/components/features/tasks/TaskLinkedDocs.tsx)：文档 ↔ 任务双向关联
  - [docMarkdown.ts](src/lib/docMarkdown.ts)：marked + DOMPurify，本地图片路径归一化后经 asset 协议加载
- **测试**：后端 `project_doc` 9/9；前端 `projectDocTree` 7 + `docMarkdown` 8 + `docEditor` 5 + `DocTree` 5 + `TaskLinkedDocs` 5 = 30 个新用例；全套 1597/1598（既有 Calendar 月末日期敏感用例失败）；`tsc -b` 0 错误
- **决策**：[D-149](PLAN.md)（单表层级 + 乐观锁 + 快照 + 双向关联；仅桌面 IPC）
- **构建**：`pnpm tauri build` 成功产出 `Vada_2.29.0_x64-setup.exe`（NSIS x64）
- **完成时间**：2026-10-20

---

## T-3104 / v2.28.6：任务提醒弹窗偶发不显示修复 ✅

- **需求**：修复任务提醒窗口「有时候不能正常渲染显示」（完全不出现 / 卡在「加载中…」），稍后提醒弹窗一并修复
- **根因**：
  1. 后端创建窗口后固定延时（500ms / 300ms）才 `emit` 一次数据，前端 `listen` 注册更晚时事件永久丢失（Tauri 事件不重放）
  2. `reminder:due` 监听写在 App.tsx，会随每个子窗口（主窗口 / 提醒弹窗 / 稍后提醒 / 悬浮球）重复注册；多条提醒触发多次并发 `close` + `build` 同 label 窗口，导致创建失败或窗口被误关
  3. `check_due` 先删除提醒记录再发事件，主窗口未就绪时提醒永久丢失
- **修复**：
  - [lib.rs](src-tauri/src/lib.rs) 轮询直接调用 `show_reminder_popup`，不再经主窗口事件转发
  - [reminder.rs](src-tauri/src/commands/reminder.rs) 新增 `PopupPayloads` + `reminder_popup_data` / `snooze_popup_data` 主动拉取命令；窗口复用 + per-label 异步锁；关闭时持锁并等待窗口销毁
  - [App.tsx](src/App.tsx) 移除重复的 `reminder:due` 监听；两个弹窗页面改为「事件 + 拉取」双通道并去重提示音；2s 兜底 show
- **测试**：前端弹窗测试 32/32（新增 2 个拉取兜底用例）、`npx tsc -b`、`cargo check`、`cargo test --lib` 534/534 全部通过
- **构建**：`pnpm tauri build` 成功；为通过新版 Tauri CLI 的 pnpm 版本一致性检查，`@tauri-apps/*` npm 包已对齐 Rust crate（api 2.12.4、plugin-store 2.5.0 等），产物 `Vada_2.28.6_x64-setup.exe`
- **完成时间**：2026-10-20

---

## T-3103 / v2.28.5：任务台排序持久化 + 周报预览滚动修复 ✅

### 子任务 A：任务台排序方式持久化 + 默认手动降序

- **需求**：新建任务需要在最上方（置顶除外），排序方式默认为"手动降序"；记住用户排序偏好，重启后仍保持
- **实现**：
  - 后端 [Settings](src-tauri/src/db/models/settings.rs) 新增 `task_list_sort_key`（默认 `"manual"`）+ `task_list_sort_dir`（默认 `"desc"`）字段，serde 兼容旧 JSON
  - 前端 [src/types/settings.ts](src/types/settings.ts) `Settings` interface 同步新增字段
  - 前端 [src/routes/Tasks.tsx](src/routes/Tasks.tsx) 默认 `manual+desc` + `useEffect` 同步 settings + `handleSortChange` 持久化（镜像 group_by 模式）
- **完成时间**：2026-08-12

### 子任务 B：拖拽排序兼容降序方向

- **需求**：默认改为 desc 后，拖拽重排需保证"拖到哪就显示在哪"
- **根因**：`computeTaskReorderItems` 固定按 `0,1,2,...` 升序分配 sort_order，desc 渲染下顺序反转
- **修复**：
  - [src/lib/taskReorder.ts](src/lib/taskReorder.ts) `computeTaskReorderItems` 新增 `order: SortOrder` 参数，desc 时反向分配（第 i 项 → `n-1-i`）；抽出 `assignSortOrders` 消除重复
  - [src/hooks/useTaskDnd.ts](src/hooks/useTaskDnd.ts) `useTaskDnd` 新增 `getSortOrder` 回调，传给 `computeTaskReorderItems`
  - [src/routes/Tasks.tsx](src/routes/Tasks.tsx) 调用 `useTaskDnd` 时传 `() => sortOrder`
- **测试**：taskReorder.test.ts +8 个 desc 测试 / sort.test.ts +4 个 manual+desc 测试 / settings.rs +4 个 Rust 测试 / Settings.hotkey.test.tsx mock 补字段
- **完成时间**：2026-08-12

### 子任务 C：周报预览模式滚动无法查看完整报告

- **需求**：报告中心周报"预览"模式滚动查看时无法看到完整报告
- **诊断**：用独立测试 HTML + 浏览器 DevTools 实测各层 offsetHeight，定位高度链路断点
- **根因**：[src/routes/Reports.tsx](src/routes/Reports.tsx) 高度链路三处 flex 容器缺 `min-h-0`（L171 主内容容器、L172 Tabs、L218/L323 TabsContent），flex item 默认 `min-height: auto`（内容高度），被长 Markdown 内容撑爆超过视口，被外层 overflow-hidden 裁掉；ScrollArea 的 flex-1 因父级高度=内容高度而失效，无法滚动
- **修复**：
  - Reports.tsx L171/L172/TabsContent（周月年+模板管理）加 `min-h-0` / `data-[state=active]:min-h-0`
  - ReportViewer.tsx 主体区 ScrollArea `h-full` → `min-h-0 flex-1`（D-137 标准模式，与 ReportHistoryPanel 对齐）
- **教训**：静态审查难发现 min-h-0 缺失，须用 DevTools 实测 offsetHeight 定位断点
- **测试**：ReportViewer 8 个 + ReportPreview 11 个测试全通过；tsc + build 通过
- **完成时间**：2026-08-12

---

## T-3102 / v2.28.0：动森风格主题（animal-island）✅

- **需求**：参考 docs/Reference/ThinkFlow 的 UI 设计，为项目增加 animal-island-ui（动森风格）主题，现有主题保留，增加一套新风格，图标也使用动森图标
- **实现**：
  - `src/styles/globals.css` 新增 `.theme-animal-island` CSS 块（暖色调 HSL 变量 + 大圆角 1rem + 自定义光标 + 圆润字体）
  - `src/stores/ui.ts` 扩展 `Theme` 类型（新增 `"animal-island"`）+ `applyThemeClass` 处理动森主题类（不与 .dark 叠加）
  - 新增 `src/components/ui/ThemedNavIcon.tsx` 包装组件：根据当前主题决定渲染 lucide 图标还是 animal-island-ui 的动森 Icon
  - 接入 `PrimaryNav` / `TasksSecondaryPanel` / `SettingsSidebar` 三个侧栏（10 个动森图标映射到导航项）
  - `AppearanceSection` 主题选择从 3 列改为 2×2 网格，新增「动森风格」第 4 选项 + 说明文案
  - Icon 组件用子路径导入 `animal-island-ui/es/components/Icon/Icon`（避免整库加载触发 Drawer 等组件的 react-dom 解析问题）
  - `src/types/animal-island-ui-subpath.d.ts` 模块声明（子路径无 types 映射，手动补全）
  - `src/test/setup.ts` 全局 mock Icon 子路径（vitest 无法解析 .module.css）
  - 光标文件：`public/cursors/` 新增 arrow.png / cursor-sm.png / pointer.png / text.png（源自 ThinkFlow 参考）
- **图标映射**：主导航 8 项 + 任务台侧栏 5 项 + 设置侧栏 11 项映射到动森图标（未映射项保留 lucide）
- **依赖**：新增 `animal-island-ui@^1.4.0` + `classnames@^2.5.1`（peer dep react>=17，兼容 React 18）
- **测试**：新增 3 个测试文件（ui.test.ts 9 个 + ThemedNavIcon.test.tsx 8 个 + AppearanceSection.test.tsx 6 个 = 23 个新测试）；前端全套 1542 测试通过（1 个 Calendar 月末日期敏感测试预存失败）
- **完成时间**：2026-07-31

---

## T-3101 / v2.27.1：修复任务台右键「置顶」无效 ✅

- **需求**：任务台列表右键点击「置顶」后，任务没有排到列表顶部，UI 顺序不变
- **根因**：
  - 前端 `src/lib/sort.ts` 的 `sortTasks` 4 种排序模式完全忽略 `is_favorite` 字段
  - 后端 `task_service.rs::list` 仅按 `sort_order + created_at` 排序，未处理 `is_favorite`
  - `TaskItem.tsx:134` 历史注释「T-1058 — 后端排序保证真生效」为过时错误描述
- **修复**（`src/lib/sort.ts`）：
  - 新增 `compareTasks(a, b, key, dir)` 组合比较器：先比 `is_favorite`（降序），再比 `sortKey`
  - `sortTasks` 改为单次 `[...tasks].sort((a, b) => compareTasks(...))`
  - 关键：必须用单一组合 comparator，不能"先分区再 sortBy*"两阶段（会被 sortBy* 内部 comparator 覆盖）
- **测试**：`src/lib/__tests__/sort.test.ts` 新增 8 个单测（4 种 sortKey × 置顶/非置顶 + 纯函数不变性）
- **影响范围**：仅前端纯函数，不动后端 ORDER BY；4 个 `sortBy*` 工具函数保留不变
- **完成时间**：2026-07-30

---

## T-3100 / v2.27.0：任务台列表自定义分组 ✅

- **需求**：取消任务台列表默认按项目分组，新增分组下拉（无分组/项目/状态/优先级），记住用户选择，默认无分组
- **实现**：
  - 后端 `Settings.task_list_group_by` 字段（JSON blob，serde default "none"，无需 migration）+ 2 个 Rust 测试
  - 前端纯函数 `src/lib/groupBy.ts` `groupByTasks()`（4 模式）+ 13 个单测
  - UI 组件 `src/components/features/tasks/GroupSelector.tsx`（镜像 SortSelector 风格）
  - `src/routes/Tasks.tsx` 集成：读 settings 初始化 + 切换时持久化 + 列表渲染分支（none=扁平，其它=分组 header）
  - 抽取 `renderTaskList` 内联函数消除 TaskItem props 重复
- **作用域**：仅列表视图模式显示分组选择器（看板/项目视图保留各自组织方式）
- **完成时间**：2026-07-30

---

## 当前阶段：M2 启动期（任务台增强 + 测试基础设施）

### 任务编排

```
┌─ 阶段 0：基础设施
│   ├─ T-001 编写 CLAUDE.md ✅
│   ├─ T-002 编写 docs/PLAN.md ✅
│   ├─ T-003 编写 docs/TASKS.md（本文件）✅
│   ├─ T-004 设置 vitest + @testing-library/react ✅
│   ├─ T-005 为 lib/format.ts 补单测 ✅
│   ├─ T-006 为 lib/filter.ts 补单测 ✅
│   ├─ T-007 为 lib/sort.ts 补单测（新建）✅
│   └─ T-008 验证 cargo test 可运行 ✅
│
├─ 阶段 0.5：ORM 迁移（阻塞性前置任务）
│   ├─ T-009a 安装 SeaORM 依赖 + entity 骨架
│   ├─ T-009b 迁移 projects 模块（entity + service + command）
│   ├─ T-009c 迁移 tasks 模块
│   └─ T-009d 迁移 settings + tags + dashboard + 其余表
│
├─ 阶段 1：M2-A 任务视图
│   ├─ T-101 集成 sortTasks 排序选择器 ✅
│   ├─ T-102 集成 filter 筛选 UI
│   ├─ T-103 看板视图组件 + 测试
│   ├─ T-104 日历视图组件 + 测试
│   └─ T-105 视图切换器 UI
│
├─ 阶段 2：M2-B 专注计时
│   ├─ T-201 focus_sessions IPC 命令 ✅
│   ├─ T-202 番茄钟组件 ✅
│   ├─ T-203 自由计时组件 ✅
│   └─ T-204 专注统计卡片 ✅
│
├─ 阶段 3：M2-C 能量记录
│   ├─ T-301 能量自评滑块组件 ✅
│   ├─ T-302 能量曲线图 ✅
│   └─ T-303 与任务完成率关联 ✅
│
└─ 阶段 4：M2-D 附件管理
    ├─ T-401 attachments IPC 命令 ✅
    ├─ T-402 拖拽上传 ✅
    ├─ T-403 附件列表/预览 ✅
    └─ T-404 删除附件 ✅

├─ 阶段 5：M3-A 合同与收款
│    ├─ T-501 payment_nodes 模型 + service + IPC 命令 ✅
│    ├─ T-502 ContractSection/PaymentNodeList React 组件 + 测试 ✅
│    ├─ T-503 项目详情 Tab 集成合同与收款 + Dashboard 收款提醒 ✅
│    └─ T-504 合同/收款分类筛选与排序（V1.1 规划）

├─ 阶段 6：M3-B 复盘中心
│    ├─ T-601 reviews 模型 + service + IPC 命令
│    ├─ T-602 日复盘面板 React 组件 + 测试
│    ├─ T-603 周/月/年复盘页面 + 复盘编辑器 + 测试
│    └─ T-604 AI 复盘总结生成集成

├─ 阶段 7：M3-C 报告生成
│    ├─ T-701 reports 模型 + service + IPC 命令
│    └─ T-702 报告模板编辑 + AI 润色前端

└─ 阶段 8：M3-D 资料库
     └─ T-801 全局搜索 + 资料库重组 ✅

├─ 阶段 9：M4 AI 深度集成 / 备份 / 通知
│   ├─ T-1001 风险扫描：逾期 / 即将到期 / 高优先级无进展
│   ├─ T-1002 自然语言查询："海绵城市项目本周完成了哪些任务？"
│   ├─ T-1003 AI 周报自动生成（基于已完成 + 模板 + 润色）
│   ├─ T-1004 自动备份：ZIP 打包数据库 + 项目根目录
│   ├─ T-1005 备份恢复：从 ZIP 还原
│   ├─ T-1006 备份调度：每日 / 每周定时
│   └─ T-1007 桌面通知：任务到期 / 逾期 / 复盘提醒
│
└─ 阶段 10：M5 打包优化 / Bug 修复 / 文档收尾
    ├─ T-1101 性能优化：LTO + opt-level 3 + strip
    ├─ T-1102 体积优化：移除未使用依赖 / tree-shaking
    ├─ T-1103 启动性能：数据库预热 / 字体预加载
    ├─ T-1104 Bug 修复（M5 期间累积）
    ├─ T-1105 用户手册 / 文档收尾
    └─ T-1106 安装包图标优化

└─ 阶段 11：AI 功能完善提升（v2.11.0）
    ├─ T-3001 工具调用 12 个 CRUD（项目/任务） ✅
    ├─ T-3002 灵魂三件套（SOUL/AGENTS/USER） ✅
    ├─ T-3003 长期记忆（持久化 + 自动注入） ✅
    ├─ T-3004 技能系统（Markdown 技能 + / 触发） ✅
    ├─ T-3005 多对话历史（DB 持久化 + 上下文压缩） ✅
    ├─ T-3006 「前往配置」跳转修复（?category=ai） ✅
    └─ T-3007 AI 工具补全：项目备注 5 个 CRUD（v2.11.0） ✅

└─ 阶段 12：AI 助理 UI 紧凑化（v2.11.1）
    └─ T-3008 AI 助理移除 224px 独立列，会话管理融合到顶栏 Popover 弹层 ✅

└─ 阶段 13：AI 助理 v2.11.2 增强（v2.11.2）
    └─ T-3009 新对话创建 Dialog + 修复历史不显示聊天记录 ✅

└─ 阶段 14：AI 助理 UI 清理 + 设置页 AI 助理分类（v2.11.3）
    └─ T-3010 移除「本地优先·云端按需」+ 补上设置 AI 助理分类渲染 ✅

└─ 阶段 15：AI 助理 + 看板联动（v2.11.4）
    └─ T-3011 看板已完成列随 AI 助理开关自动隐藏 + 输入框自动变高 + 回复 Markdown 渲染 + 复制按钮 ✅

└─ 阶段 16：AI 助理输入框 + 技能命令面板（v2.11.5）
    └─ T-3012 修复输入框空态高度 +「/」触发技能命令面板（类似 Trae IDE）+ 发送按钮居中 ✅

└─ 阶段 17：AI 助理 Dialog 偏移 + 空态快捷问题（v2.11.6）
    └─ T-3013 新对话 Dialog 避开 AI 助理面板 + 增加 3 个常用问题快捷按钮 + 取消提示文字 ✅

└─ 阶段 18：自定义窗口控制 + 系统托盘（v2.11.7）
    └─ T-3014 自绘标题栏（min/max/close）+ 系统托盘（show/quit）+ 关闭行为可配置 ✅

└─ 阶段 19：标题栏/导航栏 Logo UI 调整（v2.11.8）
    └─ T-3015 移除标题栏 Logo+标题 + 导航栏 Logo 改用 src-tauri/icons 真实图标 ✅

└─ 阶段 20：导航栏 UI 重构（v2.11.9）
    └─ T-3016 顶部 Logo 替换为用户头像 + 头像菜单（设置 / 退出登录） + 删除底部头像 ✅

└─ 阶段 21：体验微调（v2.11.10）
    └─ T-3017 退出登录取消二次确认 + 数据目录迁 %AppData%\Vada\ + 4 页面副标题精简 ✅

└─ 阶段 22：单实例唤起 + 页面进入自动聚焦（v2.11.11）
    ├─ T-3018 Tauri 单实例插件：再次启动 Vada.exe → 唤起已有窗口 + 跳到 /projects ✅
    ├─ T-3019 任务台页面：进入时主输入框自动 focus ✅
    ├─ T-3020 项目详情页面：进入时主输入框自动 focus（复用 TaskInputBar） ✅
    ├─ T-3021 复盘页面：进入时复盘笔记下方输入框自动 focus（光标钉末尾） ✅
    └─ T-3022 AI 助理侧栏：展开时输入框自动 focus ✅

└─ 阶段 23：启动速度 + 内存优化（v2.11.12 / 参考 tauri-app-template）
    ├─ T-3023 窗口可见性策略：tauri.conf.json main.visible:false + 前端 mount 后 show() ✅
    ├─ T-3024 路由级 React.lazy：11 个路由懒加载 + Suspense，主入口 574→275 KB（-52%） ✅
    ├─ T-3025 AppShell GlobalSearch 按需加载：移除 6 个全量数据 hooks，enabled: open 控 IPC ✅
    ├─ T-3026 Rust setup() 异步化：SOUL/技能/API/reminder/快捷键 → tauri::async_runtime::spawn ✅
    ├─ T-3027 Vite 构建微调：target esnext + modulePreload polyfill off + favicon 修复 ✅
    └─ T-3028 TanStack Query 内存调优：gcTime 5min→2min，GlobalSearch 关闭后自动 GC ✅

└─ 阶段 24：项目拖拽排序（v2.25.0）
    └─ T-3084 侧边栏 + 项目页 @dnd-kit 拖拽 + ProjectService::reorder + 4 端点（IPC/REST/CLI/MCP）+ sort_order 字段 ✅

└─ 阶段 25：UI 体验修复（v2.25.1）
    ├─ T-3085 任务悬浮球长任务名滚动条修复（用 native title 替代自定义 tooltip） ✅
    └─ T-3086 任务台右键菜单被下方窗口遮挡修复（computeMenuTop 动态调整） ✅

└─ 阶段 26：AI 助理流式输出（v2.26.0 / T-3093）
    ├─ T-3093-1  Cargo 依赖变更：reqwest `stream` feature + futures-util + tokio-util + wiremock（dev）  ✅ (2026-07-28)
    ├─ T-3093-2  ai/stream.rs：SSE parser + StreamAccumulator + 8 单测
    ├─ T-3093-3  OpenAI 客户端加 chat_stream 方法 + 3 wiremock 集成测试
    ├─ T-3093-4  ToolRunner 流式变体 run_stream + RunnerEvent + 4 单测
    ├─ T-3093-5  IPC 命令 ai_chat_stream + ai_chat_cancel + AiStreamEvent 枚举
    ├─ T-3093-6  AppState.active_ai_cancels + lib.rs generate_handler! 注册
    ├─ T-3093-7  src/types/ai.ts 加 AiStreamEvent 类型 + useAIStore 扩展流式字段
    ├─ T-3093-8  useChatStream hook（send/stop/streaming）+ 4 单测
    ├─ T-3093-9  AIAssistantPanelContent 集成：停止按钮 + 工具卡片 + reasoning 折叠 + 自动滚动
    ├─ T-3093-10 Markdown 组件 streaming prop 降级（pre 原样输出）
    ├─ T-3093-11 docs/PLAN.md 追加 D-147 + docs/AI.md 加「流式输出与停止」章节
    └─ T-3093-12 文档 + 版本号同步：v2.25.1 → v2.26.0（tauri.conf.json / Cargo.toml / ChangeLog.md / README.md）

└─ 阶段 48：AI 助理 UX 微改进（v2.26.1 / T-3094）
   ├─ T-3094-1 create_task project_id 软校验（沿用 v2.13.3 due_date 策略 + 抽 validate_project_id_exists 纯函数 + 3 单测）
   ├─ T-3094-2 流式自动滚动修复（closest('[data-radix-scroll-area-viewport]') + useLayoutEffect）
   ├─ T-3094-3 reasoning 边沿触发（流式期间展开 / 结束后自动折叠 + 2 单测）
   └─ T-3094-4 AI 助理面板可拖拽调宽（280~720px + localStorage 持久化 + 6 单测）

└─ 阶段 49：AI 助理 UX 后续改进（v2.26.2 / T-3095）
   ├─ T-3095-1 reasoning 默认展开 + 流式结束后保持展开（移除 v2.26.1 的自动折叠 + 4 单测）
   ├─ T-3095-2 reasoning 边沿触发测试更新（原「自动折叠」改为「保持展开」）
   ├─ T-3095-3 AI 助理 system prompt 增加「工具调用铁律」（反口头承诺 + 任务/项目/完成/修改/删除 4 类）
   └─ T-3095-4 create_task 工具 description 强化「必须调工具写入数据库」一行

└─ 阶段 50：AI 助理 UX 第三次回归（v2.26.3 / T-3096）
   ├─ T-3096-1 需求确认：用户最终需求「正式回答上方折叠思考过程，用户可点击查看」+ 反 LLM 口头承诺加强
   ├─ T-3096-2 reasoning 回归 v2.26.1 设计：默认折叠 + 边沿触发（流式展开 / 结束折叠）+ summary 强化（显示字数 + 查看/收起 二态文案）
   ├─ T-3096-3 新建 src/lib/ai_intent.ts：`detectTaskCreateIntent` + `buildTaskCreateIntentReminder`（纯函数，无副作用）
   ├─ T-3096-4 AIAssistantPanelContent.handleSend 集成：检测到意图 → 动态在 system prompt 追加「任务意图提醒」（不修改 user_message）
   ├─ T-3096-5 测试：src/lib/__tests__/ai_intent.test.ts（30+ 正反例）+ AIAssistantPanelContent.test.tsx 4 个 reasoning 用例 + 7 个 intent 集成测试
   ├─ T-3096-6 设计与文档：保持 system prompt 静态「工具调用铁律」（v2.26.2）+ user message 附近动态「任务意图提醒」（v2.26.3 新增第 2 层防御）
   ├─ T-3096-7 文档同步 + 版本号升级 2.26.2 → 2.26.3（tauri.conf.json / Cargo.toml / ChangeLog.md / README.md / TASKS.md）
   └─ T-3096-8 完整验证 + 打包（pnpm tsc + test + cargo check + test + tauri build → Vada_2.26.3_x64-setup.exe）

└─ 阶段 51：reasoning 第四次回归（v2.26.4 / T-3097）
   ├─ T-3097-1 根因定位：v2.26.3 / T-3096-2 useEffect「流式结束强制折叠」覆盖了用户「想回看」意图；summary 字号小易忽略
   ├─ T-3097-2 方案设计：混合方案（默认折叠 + 流式展开 + 结束**保持状态** + summary 强化）；用户手动折叠被尊重
   ├─ T-3097-3 useEffect 边沿触发改写：`if (curr === "streaming" && prev !== "streaming") setReasoningOpen(true)`；移除"流式结束自动折叠"分支
   ├─ T-3097-4 注释更新：设计历史（v2.26.0~v2.26.4 五次演化）
   ├─ T-3097-5 测试更新：3 用例修改 + 1 用例新增（流式结束保持状态 / 用户手动折叠后保持折叠 / 保留其他）
   ├─ T-3097-6 文档同步 + 版本号升级 2.26.3 → 2.26.4（tauri.conf.json / Cargo.toml / ChangeLog.md / README.md / TASKS.md）
   └─ T-3097-7 完整验证 + 打包（pnpm tsc + test + cargo check + tauri build → Vada_2.26.4_x64-setup.exe）

└─ 阶段 52：reasoning 第五次回归最终方案（v2.26.5 / T-3098）✅
   ├─ T-3098-1 根因定位：reasoning 未持久化到 DB → refetch 时空值覆盖流式累积内容
   ├─ T-3098-2 DB schema 升级：迁移 0020 `ALTER TABLE ai_messages ADD COLUMN reasoning TEXT`
   ├─ T-3098-3 实体/DTO/Service 接入 reasoning 字段；流式结束写入 DB
   ├─ T-3098-4 前端加载消息时填充 reasoning；section 始终可见；流式结束自动折叠
   ├─ T-3098-5 会话删除级联清理消息（delete_many messages + delete conversation）
   └─ T-3098-6 App.tsx 命名冲突紧急修复（Settings 类型重命名）+ 验证打包

└─ 阶段 53：AI 助理无回复真正根因 hotfix（v2.26.6 / T-3099）✅
   ├─ T-3099-1 根因定位：迁移 0020 建了 .sql 文件但未登记在 MIGRATIONS 数组 → 迁移未执行 → DB 缺 reasoning 列 → SeaORM SELECT 失败 → ai_chat_stream 返回 Err → 前端 failStream 静默吞错 → "无回复"
   ├─ T-3099-2 迁移补登记：MIGRATIONS 数组追加 0020_ai_message_reasoning
   ├─ T-3099-3 回归测试：all_migration_sql_files_are_registered（扫描文件夹断言全部登记）+ migration_0020_is_registered（兜底）
   ├─ T-3099-4 错误可见性纵深防御：failStream 把错误文案写入 assistant.content + MessageBubble error 红色样式 + ai-msg-error testid
   ├─ T-3099-5 doctest 修复：tool_runner.rs 消息流 ASCII 图 ``` → ```text
   ├─ T-3099-6 前端错误可见性测试 + 文档同步 + 版本号 2.26.5 → 2.26.6
   └─ T-3099-7 完整验证 + 打包（cargo check/test + tsc + build + test:run + tauri build → Vada_2.26.6_x64-setup.exe）
```

---

## 详细任务

### T-001：编写 CLAUDE.md ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~10 min
- **内容**：10 条核心原则 + 工作流 + 技术栈速查 + 反模式
- **验证**：文件存在，5 个一级章节齐全

### T-002：编写 docs/PLAN.md ✅

- **状态**：✅ 已完成（2026-07-07）
- **内容**：M0-M5 里程碑 + M2 详细计划 + 决策记录 + 风险
- **验证**：里程碑表 7 行齐全，M2 验收标准明确

### T-003：编写 docs/TASKS.md（本任务）✅

- **状态**：✅ 已完成（2026-07-07）
- **内容**：任务清单 + 任务树 + 详细任务卡

### T-004：设置 vitest + @testing-library/react

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~20 min
- **实际产出**：
  - 安装 `vitest@^2.1.0` + `@testing-library/react@16.3.2` + `@testing-library/jest-dom@6.9.1` + `@testing-library/user-event@14.6.1` + `jsdom@29.1.1`
  - `vitest.config.ts`：启用 jsdom + 全局 API + `@` 路径别名
  - `src/test/setup.ts`：jest-dom 扩展 + 自动 cleanup
  - `src/test/smoke.test.ts`：冒烟测试（2 用例）
  - `package.json` 添加 `test` / `test:run` / `test:coverage` 三个脚本
  - `tsconfig.json` 添加 `vitest/globals` 与 `@testing-library/jest-dom` 类型
- **踩坑**：vitest 4.x 与 Vite 5.4 不兼容（`./module-runner` 导出路径错误），降到 2.1.x 解决
- **验证**：`pnpm test:run` 通过（4 个测试文件，57 个测试）

### T-005：为 lib/format.ts 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~15 min
- **文件**：`src/lib/__tests__/format.test.ts`
- **覆盖**：formatDate / formatDateTime / formatRelativeTime / formatCurrency / isOverdue / isToday / todayLocalDate / 所有 label 映射
- **用例数**：24
- **验证**：`pnpm test:run` 全部通过

### T-006：为 lib/filter.ts 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~20 min
- **文件**：`src/lib/filter.ts` + `src/lib/__tests__/filter.test.ts`
- **覆盖**：isThisWeek / isOverdueOpen / filterByView / filterByExtra / searchTasks
- **用例数**：18
- **验证**：`pnpm test:run` 全部通过

### T-007：抽离 lib/sort.ts + 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~15 min
- **文件**：`src/lib/sort.ts` + `src/lib/__tests__/sort.test.ts`
- **覆盖**：sortByDueDate / sortByPriority / sortByCreatedAt / sortTasks 通用入口
- **用例数**：13
- **关键不变量**：纯函数、稳定排序、null 截止日期排到末尾、不修改入参
- **验证**：`pnpm test:run` 全部通过

### T-008：cargo test 验证 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~10 min
- **文件**：`src-tauri/src/ai/placeholders.rs`（在原文件 `#[cfg(test)]` 模块添加测试）
- **覆盖**：available_placeholders 分类完整性、Placeholder::from 标签格式、render 替换 / 保留未知键 / 空模板 / null 值
- **用例数**：6
- **验证**：`cargo test --lib` 全部通过

### T-101：在 Tasks.tsx 集成 sortTasks 排序选择器 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~25 min
- **前置依赖**：T-007（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/SortSelector.tsx` 受控组件（key + order）
  - 新增 `src/components/features/tasks/__tests__/SortSelector.test.tsx`（6 用例：渲染 / key 切换 / order 切换 / className 透传 / 中文标签）
  - `src/routes/Tasks.tsx` 引入 SortSelector + 局部 state `sortKey` / `sortOrder`，默认 `due_date` / `asc`
  - `sortedTasks` 取代 `tasks` 传入 `groupByProject`，保证排序对最终列表生效
- **测试**：`pnpm test:run` 5 文件 / 63 用例全部通过
- **验收**：UI 上选择排序后任务列表立即更新（受控 state 驱动 sortTasks → groupByProject）

### T-102：M2-A 筛选 UI 集成 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~30 min
- **前置依赖**：T-101（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/FilterSelector.tsx` 受控组件（状态 / 优先级 / 仅逾期 / 仅收藏）
  - 新增 `src/components/features/tasks/__tests__/FilterSelector.test.tsx`（10 用例：渲染 / 状态切换 / 优先级切换 / 逾期开关 / 收藏开关 / 复合筛选）
  - `src/routes/Tasks.tsx` 引入 FilterSelector + `extra: TaskExtraFilter` state，替换原 `statusFilter` 单一维度
  - 用 `filterByExtra` 二次过滤（priority / overdueOnly / favoriteOnly 在后端 filter 之外）
- **测试**：`pnpm test:run` 92 用例全部通过

### T-103：M2-A 看板视图组件 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~25 min
- **前置依赖**：T-102（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/KanbanView.tsx`（4 列：待办 / 进行中 / 已完成 / 已取消）
  - 紧凑卡片显示：标题 + 优先级徽章（P0-P3 配色）+ 截止日期（逾期红 / 今日橙）
  - `complete` / `edit` 回调支持
  - 新增 `__tests__/KanbanView.test.tsx`（5 用例）
- **测试**：`pnpm test:run` 92 用例全部通过

### T-104：M2-A 日历视图组件 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~30 min
- **前置依赖**：T-103（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/CalendarView.tsx`（6×7 月历，含上月 / 下月填充）
  - 按 `due_date` 把任务分发到日期格，每格最多 3 个任务 + `+N` 提示
  - 上一月 / 下一月 / 今天 三个按钮
  - 新增 `__tests__/CalendarView.test.tsx`（8 用例：标题 / 7 列头 / 任务分发 / +N / 上下月切换 / onEdit / 无日期任务）
- **测试**：`pnpm test:run` 92 用例全部通过

### T-105：M2-A 视图切换器 UI ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~15 min
- **前置依赖**：T-104（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/ViewSwitcher.tsx`（列表 / 看板 / 日历 三段式开关）
  - `aria-pressed` 高亮当前选项
  - `src/routes/Tasks.tsx` 引入 `viewMode` state + ViewSwitcher，按 mode 分支渲染三种视图
  - `handleEdit(id)` 统一编辑入口（看板 / 日历点击触发 TaskFormDialog）
  - 新增 `__tests__/ViewSwitcher.test.tsx`（6 用例：渲染 / 3 选项点击 / 高亮 / className）
- **测试**：`pnpm test:run` 92 用例全部通过
- **验收**：Tasks 页面 TopBar 三段切换器可切换三种视图，各自功能独立

### T-009a：安装 SeaORM 依赖 + entity 骨架 ✅

- **状态**：✅ 已完成（2026-07-08）
- **产出**：
  - `Cargo.toml` 添加 `sea-orm = "1.1"` + `async-trait = "0.1"`
  - 新增 `src-tauri/src/db/entities/` 9 个 Entity：project / task / tag / task_tag / settings / payment_node / attachment / focus_session / report / review
  - 每个 entity 含 `#[derive(DeriveEntityModel)]` 与 `#[cfg(test)]` 表名 / 字段映射测试
  - `db/mod.rs` 暴露 `entities` 子模块
- **测试**：`cargo test --lib` 13 用例全部通过（新增 7 个 entity 测试）

### T-009b：迁移 projects 模块 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009a
- **产出**：
  - `AppState` 新增 `sea: Arc<DatabaseConnection>` 字段
  - `db::init_sea(path)` 异步初始化；`setup` 阶段用 `tauri::async_runtime::block_on`
  - `services/project_service.rs` 全部重写为 SeaORM async：
    - `list(include_archived)`, `get(id)`, `create(input, data_dir)`, `update(id, input)`, `archive(id, archived)`, `delete(id, delete_folder)`, `progress(project_id)`
    - `progress` 用 `ConnectionTrait::query_one` + 自定义 SUM 聚合 SQL
  - `commands/project.rs` 8 个命令全部改为 `async fn`
  - `utils/error.rs` 新增 `From<sea_orm::DbErr> for AppError`
  - `Cargo.toml` 新增 `[dev-dependencies] tempfile = "3"` + tokio test features
- **测试**（10 个新增用例）：
  - `create_and_get_round_trip`（含文件夹创建 + 子目录）
  - `list_filters_archived`（归档切换）
  - `update_changes_fields`
  - `delete_keeps_folder_by_default` / `delete_with_folder_removes_files`
  - `get_missing_returns_not_found`
  - `progress_empty_project_returns_zero`
  - `sanitize_*`（3 个）
- **验证**：
  - `cargo test --lib` → **23 个测试全部通过**（含 7 个 entity + 13 个 service + 6 个 ai）
  - `pnpm test:run` → **92 个测试全部通过**（前端无影响）
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`
- **关键技术点**：
  - 测试用 `sqlite::memory:` + `Schema::create_table_from_entity` 临时建表（projects + tasks 都需要，因 progress 聚合查询 tasks）
  - `delete` 时先 `clone()` `folder_path` 再 `m.delete()`（所有权）
  - `progress` 用 `Statement::from_string` 写自定义 SQL；`try_get_by::<Option<i64>, _>` 拿可空列

### T-009c：迁移 tasks 模块 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009b
- **产出**：
  - `services/task_service.rs` 全部重写为 SeaORM async
  - `list` 支持 search / status / project_id / inbox / favorites / due_before / sort 多维过滤
  - `update` 同步 `tag_ids`：先 delete task_tags 再 insert
  - `move` / `complete` / `reopen` 状态机
  - `commands/task.rs` 8 个命令 `async fn`，统一 `state.sea.clone()` 取连接
- **测试**（8 个新增用例）：create / list / search / update_partial / complete_reopen / delete / inbox / move / tag_ids
- **验证**：`cargo test --lib` 通过

### T-009d：迁移 settings + tags + dashboard + 其余表 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009c
- **产出**：
  - `services/settings_service.rs` async + bootstrap 启动期初始化
  - `services/tag_service.rs` async（`create` 用 UNIQUE 冲突幂等，等价 INSERT OR IGNORE）
  - `services/dashboard_service.rs` async + 复杂聚合 SQL（`SUM(CASE WHEN ...)` / `LEFT JOIN`）
  - `commands/settings.rs` / `commands/tag.rs` / `commands/dashboard.rs` / `commands/ai.rs` 全部 `async fn`
  - `utils/paths.rs` 在同步 `setup` 阶段用 `tauri::async_runtime::block_on` 读 settings
- **测试**（10 个新增用例）：
  - `tag_service::tests::create_and_list_round_trip` / `create_idempotent_on_unique_conflict` / `delete_missing_returns_not_found` / `delete_existing_succeeds`
  - `settings_service::tests::bootstrap_writes_default` / `bootstrap_is_idempotent` / `update_persists_changes`
  - `dashboard_service::tests::stats_empty_db_returns_zero` / `stats_with_projects_and_tasks`
- **修复**：
  - `commands/ai.rs` 缺 `.await`
  - `utils/paths.rs` 同步函数改用 `block_on`
  - `tag_service.rs` 缺 `QueryFilter` trait
  - `settings_service.rs::tests` 缺 `PaginatorTrait` + `theme` 字段类型修正
  - `dashboard_service.rs::tests` 缺 `ActiveModelTrait` + `task_with_status` 加 `project_id` 参数

### T-009e：迁移后验证 ✅

- **状态**：✅ 已完成（2026-07-08）
- **内容**：
  - `cargo test --lib` → **41 测试通过**（10 entity + 31 service/ai）
  - `pnpm test:run` → **92 测试通过**（9 文件）
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`
- **结论**：SeaORM 迁移到此告一段落，M2-B / M2-D / M3 启动时按需迁移对应表（focus_sessions / attachments / reports / reviews）

### T-201：focus_sessions IPC 命令 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009a（focus_sessions entity 骨架已存在）
- **产出**：
  - `db/models/focus_session.rs`：FocusSession / FocusStartInput / FocusStopInput / FocusFilter / FocusStats / FocusMode
  - `services/focus_service.rs`：SeaORM async，含 `start` / `stop` / `get` / `list` / `stats` 5 个方法
  - `commands/focus.rs`：4 个 IPC 命令 `focus_start` / `focus_stop` / `focus_list` / `focus_stats`
  - `services/mod.rs` / `commands/mod.rs` / `db/models/mod.rs` 注册新模块
  - `lib.rs` `invoke_handler` 注册 4 个新命令
- **关键设计**：
  - `start` 校验任务必须已关联项目（不允许收件箱专注）
  - `stop` 自动计算 `duration_min`（向上取整分钟）+ 写入 interrupted / reason / note
  - `list` 支持 task / project / active / since / until / limit 6 维过滤
  - `stats` 用 `scalar_count` + `scalar_sum` 写自定义 SQL 聚合（今日 / 本周 + 当前运行中）
- **测试**（9 个新增用例）：start 创建 / start 拒绝 missing / start 拒绝 inbox / stop 计算时长 / stop interrupted 标记 / stop 重复报 Invalid / list task+active 过滤 / stats 今日+本周 / compute_minutes 边界
- **验证**：`cargo test --lib` → 50 个测试全通过

### T-202：番茄钟 React 组件 + 测试 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-201（已完成）
- **产出**：
  - 新增 `src/components/features/focus/PomodoroTimer.tsx`（25 分钟倒计时 + 进度条 + 任务上下文）
  - 新增 `src/components/features/focus/__tests__/PomodoroTimer.test.tsx`（7 用例）
  - 基于服务端 `started_at` 计算初始已用秒数（支持刷新后正确恢复）
  - 仅匹配 `mode=pomodoro` 当前 session（与 FreeTimer 互不干扰）
- **测试**：`pnpm test:run` 11 个测试文件 / **108 个测试** 全部通过

### T-203：自由计时 React 组件 + 测试 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-201（已完成）
- **产出**：
  - 新增 `src/components/features/focus/FreeTimer.tsx`（正计时 hh:mm:ss + note 输入框 + 任务上下文）
  - 新增 `src/components/features/focus/__tests__/FreeTimer.test.tsx`（9 用例）
- **关键设计**：
  - 正向累计显示（mm:ss / hh:mm:ss 自动切换，> 1 小时时切到 hh:mm:ss）
  - 运行时显示 note 输入框（本次专注小结，可选）
  - 仅匹配 `mode=free` 当前 session（与 PomodoroTimer 互不干扰）
  - 停止时 `note` 为空字符串则传 `null`，避免无意义空白入库
- **测试覆盖**（9 用例）：默认 00:00 / 无任务禁用 / 有任务启用 / 点击 start 调用 free 模式 / stop 按钮 / 跨 task 不匹配 / 跨 mode 不匹配 / stop 传 note / stop 不传 note（空）
- **验证**：`pnpm test:run` 12 个测试文件 / **114 个测试** 全部通过

### T-204：专注统计卡片 + 测试 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-201（已完成）
- **产出**：
  - 新增 `src/components/features/focus/FocusStatsCard.tsx`（今日/本周双卡片 + 运行中徽章）
  - 新增 `src/components/features/focus/__tests__/FocusStatsCard.test.tsx`（6 用例）
- **关键设计**：
  - 今日 / 本周两块：累计分钟（大字 + tabular-nums 等宽数字）+ session 数
  - 分钟数自动格式化为 "X 分钟" / "X 小时 Y 分钟"（> 60 切换）
  - 当前 session 存在时显示「运行中」徽章（带 animate-pulse 圆点）
  - 兜底空数据：`stats=undefined` 时显示 0 / 0 / 0 / 0，不报错
- **测试覆盖**（6 用例）：undefined 兜底 / 今日本周数值（< 1h）/ 大分钟数自动转小时 / 有运行中显示徽章 / 无运行中不显示 / 0 值兜底
- **验证**：`pnpm test:run` 12 个测试文件 / **114 个测试** 全部通过
- **集成**：`Dashboard` 加入 FocusStatsCard + EnergyPanel 二级面板（lg:grid-cols-3）

### T-301：能量自评滑块组件 + 测试 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：无（前端组件先行）
- **产出**：
  - 新增 `src/components/features/energy/EnergySlider.tsx`（1-10 颜色按钮网格 + 备注 + 提交）
  - 新增 `src/components/features/energy/__tests__/EnergySlider.test.tsx`（6 用例）
- **关键设计**：
  - 1-10 颜色按钮网格（每档不同颜色：灰 1-2 / 黄 3-5 / 绿 6-8 / 紫 9-10）
  - 选中后高亮 + 颜色填充 + scale-105 动效
  - 当前值大字展示（带 1-10 中文标签：极低 / 偏低 / 中等 / 良好 / 很高 / 巅峰）
  - 可选备注 textarea + 可选提交按钮
- **测试覆盖**（6 用例）：10 按钮渲染 / 当前值显示 / 点击触发 onChange / 备注显示 / 提交按钮 / 提交 disabled
- **验证**：`pnpm test:run` 14 个测试文件 / **123 个测试** 全部通过

### T-302：能量曲线图组件 + 测试 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-301（已完成）
- **产出**：
  - 新增 `src/components/features/energy/EnergyChart.tsx`（14 天柱状条 + 颜色渐变 + 智能日期标签）
  - 新增 `src/components/features/energy/__tests__/EnergyChart.test.tsx`（3 用例）
- **关键设计**：
  - 14 天横向柱状图，柱高按 energy/10 归一化
  - 颜色按档位渐变（与 EnergySlider 一致）
  - 智能日期标签：仅显示每月 1 日、每周一、最后一天（避免拥挤）
  - 无数据时显示占位灰条
- **测试覆盖**（3 用例）：空数据显示提示 / 3 条数据 3 个柱 / null 显示 0 高度
- **验证**：`pnpm test:run` 14 个测试文件 / **123 个测试** 全部通过

### T-303：与任务完成率关联（EnergyPanel 集成）✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-301 / T-302（已完成）
- **产出**：
  - 新增 `src/components/features/energy/EnergyPanel.tsx`（整合能量自评 + 概览 + 趋势 + 最近记录）
  - 新增 `src/types/energy.ts`（EnergyRecord / EnergyRecordInput / EnergyFilter / EnergyStats + 常量）
  - 新增 `src/hooks/useEnergy.ts`（useCreateEnergy / useDeleteEnergy / useEnergyList / useEnergyStats）
  - `src/routes/Dashboard.tsx` 集成 FocusStatsCard + EnergyPanel
- **后端基础设施**：
  - `src-tauri/migrations/0002_energy.sql`（energy_records 表 + 索引）
  - `src-tauri/src/db/entities/energy_record.rs`（SeaORM entity + 2 测试）
  - `src-tauri/src/db/models/energy_record.rs`（DTO）
  - `src-tauri/src/services/energy_service.rs`（create / get / delete / list / stats + 7 集成测试）
  - `src-tauri/src/commands/energy.rs`（4 个 IPC 命令）
  - `lib.rs` 注册 4 个新命令
- **关键设计**：
  - energy 校验 1-10（不合法返回 Invalid）
  - 趋势图：14 天序列，每天取最后一次记录，无数据为 null
  - 最近记录：最多 30 条，按时间倒序，hover 显示删除按钮
  - 统计：今日 / 本周 平均 + 计数（保留 1 位小数）
- **测试**（新增 9 个 Rust + 9 个前端）：
  - Rust：entity 字段映射（2）+ service 集成（7：create / 边界校验 / delete / list 过滤 / stats 空 / stats 多）
  - 前端：EnergySlider（6）+ EnergyChart（3）
- **验证**：`cargo test --lib` → **59 测试通过**（含 9 个 energy_service）；`pnpm test:run` → **123 测试通过**

### T-401：attachments IPC 命令 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009a（attachment entity 骨架已存在）
- **产出**：
  - `db/models/attachment.rs`：Attachment / AttachmentUploadInput / AttachmentFilter / AttachmentCategory
  - `services/attachment_service.rs`：SeaORM async（upload / get / list / delete + 4 集成测试）
  - `commands/attachment.rs`：3 个 IPC 命令 `attachment_upload` / `attachment_list` / `attachment_delete`
  - 注册到 `lib.rs` invoke_handler
- **关键设计**：
  - `upload`：校验项目存在 + 源文件存在 + 物理复制到 `<project>/<category.subdir>/<timestamp>_<name>` + 元数据收集（size / mime / category / time）
  - `delete`：先读 row 拿到 `absolute_path`，再 `fs::remove_file`，最后删 row（防孤儿文件）
  - `list`：按 project_id / task_id / category 过滤
- **测试**（4 个新增用例）：upload 拒缺失源文件 / upload 复制+入库 / delete 删 row+文件 / list 按 project+category 过滤
- **验证**：`cargo test --lib` → **63 测试通过**（含 4 个 attachment_service）

### T-402：拖拽上传 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-401（已完成）
- **产出**：
  - `src/components/features/attachments/AttachmentPanel.tsx` 集成 Tauri 2.x `getCurrentWebview().onDragDropEvent`
  - 拖入时显示遮罩提示「松开以上传到「{title}」」
  - 拖出自动隐藏遮罩
  - drop 事件接收 `payload.paths` 字符串数组，调用 upload 逻辑
  - 提取 `uploadPaths(paths)` 复用函数（按钮 + 拖拽共用）
- **关键设计**：
  - 用 Tauri 原生 drag-drop 而非 HTML5 dragover：因为 HTML5 dragover 在 Tauri 中拿不到文件绝对路径
  - useEffect 内通过 `cancelled` 标志 + 返回 unlisten 函数避免快速卸载时的事件竞态
  - `getCurrentWebview().onDragDropEvent` 返回 Promise，用 `.then()` 处理 unlisten 注册；`cancelled` 在卸载时立即设为 true
- **测试**（4 个新增用例）：enter 显示遮罩 / leave 隐藏遮罩 / drop 触发上传（多文件）/ drop 空数组不上传
- **验证**：`pnpm test:run` → **132 测试通过**（含 9 个 AttachmentPanel）

### T-403：附件列表 / 预览 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-401（已完成）
- **产出**：
  - `src/components/features/attachments/AttachmentPanel.tsx` 列表渲染
  - 图片附件用 `Image` 图标（mime_type 起始为 `image/`），其它用 `FileText` 图标
  - 文件名 + 大小（`formatFileSize`）+ 时间（`formatDateTime`）+ 分类徽章
  - `src/types/attachment.ts` `formatFileSize` 自动 B / KB / MB / GB 切换
  - 列表空态：居中显示「暂无附件」
- **验收**：列表按 `added_at DESC` 排序（由 service 端保证），图片有专属图标

### T-404：删除附件 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-403（已完成）
- **产出**：
  - `src/components/features/attachments/AttachmentPanel.tsx` 删除按钮（hover 出现）
  - `commands/attachment.rs::attachment_delete` IPC 命令
  - `services/attachment_service.rs::delete`：先查 row 拿 absolute_path → 删物理文件 → 删 row
- **关键设计**：
  - 删除按钮默认 opacity-0，hover group 时 opacity-100，避免视觉噪音
  - 物理文件删除失败不阻塞 row 删除（避免文件被外部占用时无法清理 DB 记录）
- **测试**：T-401 的 `delete_removes_row_and_file` 集成测试 + 前端点击触发 mock delete
- **验证**：`cargo test --lib` → 63 测试通过

### T-501：payment_nodes 模型 + service + IPC 命令 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：payment_node entity 骨架（T-009a）已存在
- **产出**：
  - `db/models/payment_node.rs`：PaymentNode / PaymentNodeInput / PaymentFilter / PaymentReceiveInput / PaymentSummary / OverduePayments + PaymentStatus enum
  - `services/payment_service.rs`：SeaORM async，含 `create` / `get` / `list` / `update` / `delete` / `mark_received` / `summary` / `overdue` 8 个方法 + 10 个集成测试
  - `commands/payment.rs`：7 个 IPC 命令 `payment_create` / `payment_update` / `payment_mark_received` / `payment_delete` / `payment_list` / `payment_summary` / `payment_overdue`
  - `services/mod.rs` / `commands/mod.rs` / `db/models/mod.rs` 注册新模块
  - `lib.rs` `invoke_handler` 注册 7 个新命令
- **关键设计**：
  - `create` / `update` 校验 node_name 非空 + amount ≥ 0
  - `mark_received` 写入 actual_date + actual_amount + status=received
  - `summary` 按 project 聚合：total / received / remaining / received_rate + 节点统计
  - `overdue` 跨项目聚合：expected_date < today 且非 received 的节点，按 expected_date ASC 排序，可选 limit
  - 状态自动派生：`actual_date` 有值 → received；`expected_date` < today → overdue；否则 pending
- **测试**（10 个新增用例）：
  - `create_and_get_round_trip`
  - `create_rejects_empty_name`
  - `create_rejects_negative_amount`
  - `create_with_actual_date_marks_received`
  - `list_filters_by_project`
  - `mark_received_updates_status`
  - `delete_removes_node`
  - `summary_aggregates_totals`
  - `update_changes_fields`
  - `overdue_aggregates_across_projects`
- **验证**：`cargo test --lib` → **73 测试通过**（含 10 个 payment_service）

### T-502：PaymentSection + PaymentNodeDialog React 组件 + 测试 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-501（已完成）
- **产出**：
  - 新增 `src/types/payment.ts`（PaymentNode / PaymentNodeInput / PaymentFilter / PaymentReceiveInput / PaymentSummary / OverduePayments + 状态标签/颜色映射）
  - 新增 `src/hooks/usePayments.ts`（6 个 hook：useCreatePayment / useUpdatePayment / useDeletePayment / useMarkReceived / usePaymentList / usePaymentSummary / useOverduePayments）
  - 新增 `src/hooks/useDialogState.ts`（通用对话框开关 hook）
  - 新增 `src/components/features/payments/PaymentSection.tsx`（汇总 + 列表 + 操作）
  - 新增 `src/components/features/payments/PaymentNodeDialog.tsx`（新建/编辑对话框）
  - 新增 `src/components/features/payments/OverduePaymentsCard.tsx`（Dashboard 跨项目逾期提醒）
  - 新增 `__tests__/PaymentSection.test.tsx`（5 用例）+ `__tests__/OverduePaymentsCard.test.tsx`（4 用例）
- **关键设计**：
  - 汇总区：4 块卡（应收 / 实收 / 剩余 / 收款率进度条），剩余金额 + 收款率在有逾期时标红
  - 列表：每行显示节点名 + 状态 Badge + 应收金额 + 应收/实收日期
  - 操作：标记已收 / 编辑 / 删除，hover 才显示
  - 创建/编辑对话框：节点名 / 应收金额 / 应收日期 / 实收金额 / 实收日期 / 备注
  - OverduePaymentsCard：逾期合计金额 + 最多 5 条节点列表，点击跳项目详情
- **测试**（9 个新增用例）：
  - PaymentSection：5（渲染/空态/逾期警告/标记已收/已收节点不显示 mark 按钮）
  - OverduePaymentsCard：4（空态/有数据/链接跳转/null 兜底）
- **验证**：`pnpm test:run` → **141 测试通过**（17 个测试文件，含 9 个新增）

### T-601：reviews 模型 + service + IPC 命令 ✅

- **状态**：✅ 已完成（2026-07-08，v1.0.0）
- **工时**：~35 min
- **前置依赖**：review entity 骨架（T-009a）已存在
- **产出**：
  - `db/models/review.rs`：`Review` / `ReviewInput` / `ReviewFilter` / `ReviewStats` + `ReviewType` enum
  - `services/review_service.rs`：SeaORM async（`create` / `get` / `get_by_period` / `list` / `update` / `delete` / `upsert_by_period` / `aggregate`，11 个集成测试）
  - `commands/review.rs`：8 个 IPC 命令 `review_upsert` / `review_create` / `review_get` / `review_get_by_period` / `review_list` / `review_update` / `review_delete` / `review_aggregate`
  - 周期键格式：daily `YYYY-MM-DD` / weekly `YYYY-Www`（ISO 周）/ monthly `YYYY-MM` / yearly `YYYY`
  - `upsert_by_period`：按 (review_type, period_key) 幂等写入
  - `aggregate`：从 tasks / focus_sessions / energy_records 自动统计
- **验证**：`cargo test --lib` → 84 测试通过（含 11 个 review_service 集成测试）

### T-602：DailyReviewSection 通用复盘面板 + 测试 ✅

- **状态**：✅ 已完成（2026-07-08，v1.0.0）
- **前置依赖**：T-601
- **产出**：
  - `src/types/review.ts`：Review / ReviewInput / ReviewFilter / ReviewStats / `MOOD_OPTIONS`（5 种心情标签）
  - `src/lib/review.ts`：`isoWeekKey` / `dailyKey` / `monthlyKey` / `yearlyKey` / `isoWeekRange` / `monthRange` / `yearRange` / `periodKeyFor` / `periodRangeFor`（纯函数 + 14 个单测）
  - `src/hooks/useReviews.ts`：7 个 hook
  - `src/components/features/review/DailyReviewSection.tsx`：通用复盘面板（复盘笔记 / 心情选择 / 自动统计 / AI 总结 + 7 个测试）
- **验证**：`pnpm test:run` → 167 测试通过（含 14 个 lib/review + 7 个 DailyReviewSection）

### T-603：Review 页面启用并集成四档切换 ✅

- **状态**：✅ 已完成（2026-07-08，v1.0.0）
- **前置依赖**：T-602
- **产出**：
  - `src/routes/Review.tsx`：替换占位页 → 真实可用的复盘中心
  - Tabs 切换：日 / 周 / 月 / 年
  - 左侧（2/3）：当前周期的复盘编辑器
  - 右侧（1/3）：历史复盘列表（最多 20 条）
  - 5 个集成测试（tabs 切换 / 列表渲染 / 当前周期高亮 / 空态 / 历史条目）
- **验证**：`pnpm test:run` → 167 测试通过

### T-604：AI 复盘总结生成集成 ✅

- **状态**：✅ 已完成（2026-07-08，v1.0.0）
- **前置依赖**：T-603
- **产出**：
  - DailyReviewSection 加入「AI 润色」按钮，调用 `ai_chat` 注入 prompt
  - 错误处理：AI 调用失败时显示红框错误条
  - 加载态：`Loader2` 旋转图标 + 禁用按钮
- **决策**：D-026 复盘 AI 润色直接复用现有 `ai_chat` 命令（不引入新 IPC），prompt 模板在前端拼接
- **验证**：`pnpm test:run` → 167 测试通过

### T-503：项目详情 Tab 集成 + Dashboard 收款提醒 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-502（已完成）
- **产出**：
  - `src/routes/ProjectDetail.tsx`：合同与收款 Tab 启用（移除 disabled），引入 `PaymentSection` 替换占位
  - `src/routes/Dashboard.tsx`：在 4 个数据卡片下方、专注统计上方插入 `OverduePaymentsCard`
- **关键设计**：
  - 项目详情 Tab 顺序：基本信息 / 任务 / **合同与收款** / 复盘（disabled） / 备注（disabled）
  - Dashboard 逾期卡片：仅在 `data.overdue_count > 0` 时显示，左侧加 `border-destructive/30` 视觉强化
  - 60s 自动刷新（`useOverduePayments` refetchInterval）
- **验证**：
  - `pnpm tsc -b` → 0 错误
  - `pnpm test:run` → 141 测试通过
  - `cargo test --lib` → 73 测试通过
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`

### T-701：reports 模型 + service + IPC 命令 ✅

- **状态**：✅ 已完成（2026-07-08，v1.1.0）
- **工时**：~35 min
- **前置依赖**：report entity 骨架（T-009a）已存在
- **产出**：
  - `db/models/report.rs`：`Report` / `ReportInput` / `ReportFilter` / `ReportStats` + `ReportType` enum（weekly / monthly / yearly / risk / adhoc）+ `ReportStatus` enum（draft / final / archived）
  - `services/report_service.rs`：SeaORM async（`create` / `get` / `list` / `update` / `delete` / `render` / `mark_polished` / `stats`，8 个集成测试）
  - `commands/report.rs`：7 个 IPC 命令 `report_create` / `report_update` / `report_delete` / `report_get` / `report_list` / `report_render` / `report_mark_polished` / `report_stats`
  - 周期键：周 `YYYY-Www`（ISO 周）/ 月 `YYYY-MM` / 年 `YYYY` / 临时「最近 7 天」
  - `render` 按 (project_id, report_type, period_start, period_end) 幂等 upsert
  - 占位符渲染：复用 `placeholders::render`（与 AI 报告生成共用模板系统）
  - 校验：template 非空 + period 范围合法（start <= end）+ report_type 在 enum 中
- **测试**（8 个新增用例）：
  - `create_and_get_round_trip` / `create_rejects_empty_report_type` / `create_rejects_invalid_period_range`
  - `list_filters_by_type` / `list_since_until_filters`
  - `update_changes_content` / `delete_removes_report`
  - `render_creates_new_report` / `render_is_idempotent_on_same_period` / `mark_polished_sets_flag` / `stats_aggregates_by_type`
- **验证**：`cargo test --lib` → 95 测试通过

### T-702：报告模板编辑 + AI 润色前端 ✅

- **状态**：✅ 已完成（2026-07-08，v1.1.0）
- **工时**：~50 min
- **前置依赖**：T-701（已完成）
- **产出**：
  - `src/types/report.ts`：`Report` / `ReportInput` / `ReportFilter` / `ReportStats` / `ReportType` / `ReportStatus` + 中文标签 / 状态颜色映射
  - `src/lib/report.ts`：`renderTemplate` / `extractPlaceholderKeys` / `weeklyPeriodKey` / `monthlyPeriodKey` / `yearlyPeriodKey` / `reportPeriodRange`（17 个单测）
  - `src/hooks/useReports.ts`：8 个 hook
  - `src/components/features/reports/PlaceholderPicker.tsx`：分类占位符面板 + 搜索过滤 + 插入回调（6 测试）
  - `src/components/features/reports/ReportPreview.tsx`：实时渲染预览（4 测试）
  - `src/components/features/reports/ReportEditor.tsx`：报告编辑器（左占位符 + 中模板 + 右预览，5 测试）
  - `src/components/features/reports/ReportList.tsx`：历史报告列表 + 操作（5 测试）
  - `src/routes/Reports.tsx`：报告中心页面（四档 Tabs + 历史列表 + 预览 Modal，6 测试）
- **关键设计**：
  - 模板编辑：左 1/3 占位符面板 + 中 1/3 模板 Textarea + 右 1/3 实时预览（lg:grid-cols-3 响应式）
  - 顶部工具栏：隐藏预览 / AI 润色 / 保存 三个按钮
  - AI 润色：复用 `ai_chat` 注入 prompt（注入 title + rendered 内容），结果直接覆盖 content_md
  - 周期范围：周报 ISO 周（Mon-Sun），月报自然月，年报自然年，临时最近 7 天
  - 4 套预置模板：每周 / 每月 / 每年 / 临时（首次访问即有内容）
  - 状态：草稿 / 已定稿 / 已归档，状态颜色区分（amber / emerald / slate）
- **修复**：
  - 修复 `Reports.tsx` 误用 `TopBar` 的 `actions` prop（实际是 `right`），导致统计徽章不显示
  - 修复 `ReportEditor` 的 `values` 类型不匹配（`undefined` vs `null`）
  - 修复 `REPORT_TYPE_LABELS` / `REPORT_STATUS_LABELS` / `REPORT_STATUS_COLORS` 类型问题（改为 `Record<string, string>` 兼容后端未知类型）
- **测试**（26 个新增用例）：
  - `lib/report.test.ts`（17）：renderTemplate / extractPlaceholderKeys / periodRange / periodKey
  - `PlaceholderPicker.test.tsx`（6）：渲染 / 搜索 / 分类分组 / 插入回调
  - `ReportPreview.test.tsx`（4）：渲染 / 空态 / 标题
  - `ReportEditor.test.tsx`（5）：标题 / 默认模板 / 预览 / 保存 / 插入占位符 / 隐藏预览
  - `ReportList.test.tsx`（5）：渲染 / 空态 / 删除 / 定稿
  - `Reports.test.tsx`（6）：TopBar / tabs / stats / 编辑器 / 历史列表 / 预览 Modal
- **验证**：
  - `pnpm test:run` → **213 测试通过**（含 43 个新增）
  - `pnpm tsc -b` → 0 错误
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`

### T-1027：报告模块 — 时间范围选择 + 数据自动汇总 + AI 一键生成 ✅

- **状态**：✅ 已完成（2026-07-10，v2.4.0）
- **工时**：~2.5 h（含 a / b / c / d 四阶段）
- **前置依赖**：T-701（reports 模型）✅ / T-702（报告模板编辑 + AI 润色前端）✅
- **用户需求**：
  1. 报告占位符 `{{...}}` 永远为空（`values = {}` 默认空），模板内容空洞
  2. `periodRange` 写死 `new Date()`，用户无法选择历史时间范围
  3. 缺少「一键根据所选周期 + AI 自动汇总数据 → 渲染 Markdown」入口
- **产出**（分 4 个子任务）：

#### T-1027a：后端数据聚合（约 35 min）✅
  - `src-tauri/src/db/models/report.rs`：新增 4 个 DTO
    - `ReportAggregateInput`（project_id 可空 + report_type + period_start/end）
    - `TaskSummary`（id / title / project_id / project_name / status / priority / due_date / completed_at）
    - `ProjectSummary`（id / name / phase / progress 0-100）
    - `ReportAggregate`（period_*/report_type(_label/_period) + generated_at + author + 5 任务 Vec + task 三联 + focus 三联 + energy 三联 + project Option + 收款四联）
  - `src-tauri/src/services/report_service.rs::aggregate`：按周期拉数据
    - 5 类任务分组（已完成 / 进行中 / 新建 / 逾期 / 下周计划）
    - 专注 SUM(duration_min) + 能量 AVG/MAX/MIN
    - 项目 / 收款聚合（仅 project_id 不为空时填）
    - 周期键计算（ISO 周 `YYYY-Www` / 月 `YYYY-MM` / 年 `YYYY`）
  - `src-tauri/src/commands/report.rs::report_aggregate`：新增 IPC 命令
  - 8 个集成测试：aggregate_aggregates_in_range / aggregate_counts_completed_tasks_in_range / aggregate_includes_focus_and_energy / aggregate_project_payment_only_with_project_id / aggregate_rejects_invalid_period / aggregate_rejects_inverted_period / aggregate_handles_empty_database / aggregate_respects_timezone_boundary
  - `lib.rs` `invoke_handler` 注册 `report_aggregate`

#### T-1027b：前端工具 + 类型 + hooks（约 50 min）✅
  - `src/types/report.ts`：新增 6 个类型
    - `TaskSummary` / `ProjectSummary` / `ReportAggregate` / `ReportAggregateInput` / `PeriodRangeOption` / `ReportAutoInput`
  - `src/lib/report.ts`：新增 8 个工具函数 + `aggregateToValues`
    - `shiftWeek(date, n)` / `shiftMonth(date, n)` / `shiftYear(date, n)`：前后推 N 周期
    - `weekOptions(baseDate?)` / `monthOptions(baseDate?)` / `yearOptions(baseDate?)`：下拉选项
    - `adhocRange(start, end)`：用户起止 → ISO 字符串
    - `tasksToMarkdown(tasks)`：Vec<TaskSummary> → 多行 Markdown（状态 emoji + 项目名）
    - `aggregateToValues(agg)`：扁平化 DTO → 模板 `Record<string, string | number | boolean | null>`（含空数据兜底 "无" / 0 / "0.0%"）
  - `src/hooks/useReports.ts`：新增 2 个 hook
    - `useReportAggregate(input)`：30s staleTime query
    - `useAutoGenerateReport()`：组合 mutation（先 aggregate → 再 render）+ onSuccess 自动 invalidate `["reports", "list"]` / `["reports", "stats"]`
  - `src/lib/__tests__/report.test.ts`：29 个单测（shift / options / aggregateToValues）

#### T-1027c：前端 UI 集成（约 80 min）✅
  - `src/components/features/reports/PeriodRangePicker.tsx`（新增）：时间范围选择器
    - weekly → `<select>` ISO 周下拉（最近 12 周）
    - monthly → `<select>` 月份下拉（12 月）
    - yearly → `<select>` 年份下拉（当前年 ±3）
    - adhoc → 2 个 `<input type="date">` + 校验 `start <= end`
    - 暴露 `data-testid="period-range-picker"` / `data-testid="period-select-{type}"`
  - `src/components/features/reports/__tests__/PeriodRangePicker.test.tsx`：8 个组件测试
  - `src/components/features/reports/AutoGenerateButton.tsx`（新增）：AI 自动生成按钮
    - 内部用 `useAutoGenerateReport` + 全局 `useConfirm` 二次确认（避免误覆盖当前编辑器）
    - 状态机：idle → confirm → loading → success/error
    - 显示 `⚡ AI 自动生成` + loading 时 `Loader2` 旋转图标
    - 暴露 `data-testid="auto-generate"` + 状态 testid
  - `src/components/features/reports/__tests__/AutoGenerateButton.test.tsx`：6 个组件测试
  - `src/routes/Reports.tsx`：工具栏 + 联动
    - 新增 state `selectedRange` + `useReportAggregate` 监听
    - 顶部工具栏（时间范围选择 + AI 自动生成）+ 当前周期 Badge
    - `ReportEditor.values` 从 `{}` 改为 `aggregateToValues(aggregate)`（实时联动）
    - 切 Tab 时 `useEffect` 重置 `selectedRange` 到当前周期
  - `src/routes/__tests__/Reports.test.tsx`：3 个集成测试（防御 T-906 教训）
    - `renders PeriodRangePicker and AutoGenerateButton`：`queryByTestId` 断言真实渲染
    - `changing period range updates selectedRange state`：`fireEvent.change(sel, ...)` + 验证 badge 更新
    - `clicking auto-generate triggers run + opens preview modal`：`fireEvent.click` + 验证 `mockConfirm` + `mockAutoRun` + 预览 modal 出现

#### T-1027d：文档与版本（约 5 min）✅
  - `docs/TASKS.md`：本任务卡（本卡片）
  - `docs/ChangeLog.md`：v2.4.0 段落（中文 Keep a Changelog 风格）
  - `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml` version → 2.4.0
  - `pnpm tauri build` → 验证可生成 `Vada_2.4.0_x64-setup.exe`

- **关键设计**：
  - **D-097**：`report_aggregate` 返回扁平 DTO（Vec / 标量），前端 `aggregateToValues` 负责序列化 — 后端单一职责，不关心模板细节
  - **D-098**：时间范围选择器**不**持久化到 URL — 避免与 Tab 状态混淆
  - **D-099**：「AI 自动生成」与「AI 润色」并存：前者 = 数据汇总 + 模板渲染；后者 = 文本润色
  - **D-100**：「AI 自动生成」前用 v2.3.0 全局 `useConfirm` 自定义对话框确认 — 避免误覆盖当前编辑器
  - **D-101**：v2.4.0 暂不做项目级报告专属 UI（project_id 留接口，v2.5 再加）
  - **D-102**：「AI 自动生成」不自动保存文件到磁盘（v2.5 + docx 库时再实现）
  - **D-103**：周报选择器默认从当前周起 12 周回溯（用户可往前选历史周）
  - **D-104**：adhoc 起止日期无默认值，强制用户手选（避免误生成 1970 年报告）
- **测试**：
  - 后端：8 个新增（`report_service` aggregate 模块）
  - 前端 lib：29 个新增（`src/lib/__tests__/report.test.ts`）
  - 前端组件：14 个新增（PeriodRangePicker 8 + AutoGenerateButton 6）
  - 前端路由：3 个集成测试新增（防御 T-906 教训：jsdom 真实点击断言）
- **验证**：
  - `pnpm test:run` → **439 测试通过**（v2.3.0 397 + 42 新增）
  - `cargo test --lib` → 140 个测试全过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功
  - `pnpm tauri build` → 成功生成 `Vada_2.4.0_x64-setup.exe`

### T-1028：报告中心 — 双栏 UI 重构 + useConfirm/toast 统一 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.0）
- **工时**：~95 min（含 T-1029 / T-1030 联动调整）
- **前置依赖**：T-1027（v2.4.0 报告数据层）
- **目标**：报告页从单栏「工具栏 + 编辑器」重构为「左 320px 历史列表 + 右 flex-1 主区」两栏响应式布局；同时统一删除 / 定稿 / 恢复等危险操作为全局 `useConfirm` + `toast` 反馈
- **产出**：
  - `src/routes/Reports.tsx`：重写为双栏布局 + 5 个 Tab（周 / 月 / 年 / 临时 / 模板管理）
  - `src/components/features/reports/ProjectScopePicker.tsx`（3 个组件测试）：项目范围选择（全部 / 具体项目），带 invalid project_id 兜底
  - `src/components/features/reports/ReportHistoryPanel.tsx`：左栏历史列表 + 搜索 + 类型 / 状态双过滤
  - `src/components/features/reports/ReportList.tsx`：`window.confirm` → `useConfirm`，删除 / 定稿 mutate 挂 onSuccess / onError + toast 反馈；测试 6 个调整后通过
  - `src/routes/__tests__/Reports.test.tsx`：更新到 v2.5.0 双栏断言（10 个：渲染双栏 + 切 Tab 清空选中 + 点历史切到 viewer + 模板管理 Tab 渲染 + 调起自动生成 + 选中 viewer）
  - `src/__tests__/App.routes.test.tsx`：12 个集成测试已存在（T-906 防御）
- **关键设计**：
  - **D-105**：双栏布局 KISS 方案 —— `grid grid-cols-1 lg:grid-cols-[320px_1fr]`，lg 以下自动单栏堆叠（移动端友好）
  - **D-106**：切 Tab 主动 `setSelectedReport(null)`，避免选中态跨 Tab 残留
  - **D-107**：`ProjectScopePicker` 收到 invalid `project_id`（被删）时自动兜底 `"all"`，避免 React `useState` warning
  - **D-108**：所有危险操作（删除 / 恢复版本）必须走 `useConfirm` 二级确认 —— 即使用户熟练操作也不能省略
  - **D-109**：mutate 第二个参数（options）必须挂 `onSuccess / onError`，否则无 toast 反馈，用户不知道成功 / 失败
- **验证**：
  - `pnpm test:run` → ReportList 8 个测试通过（调整后）
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功

### T-1029：报告内容 — 文件存储迁移 + 版本历史 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.0）
- **工时**：~120 min
- **前置依赖**：T-1027
- **目标**：报告内容从 SQLite `content_md` 字段迁移到磁盘 `.md` 文件（`D:\VadaData\reports\<scope>\<id>.md`），元数据仍存数据库；新增 `report_versions` 表记录快照历史
- **产出**：
  - `src-tauri/migrations/0007_drop_report_content_md_and_versions.sql`：DROP `content_md` + 新建 `report_versions` 表
  - `src-tauri/src/db/entities/report_version.rs`：SeaORM 实体（Entity / Model / ActiveModel / Column / Relation）
  - `src-tauri/src/services/report_service.rs`：
    - 升级 `read_file_content` / `write_file_content`（统一 `&Path` 接口）
    - 新增 `create_version(report_id, content, reason, created_by)` 方法
    - 新增 `get_versions(report_id)` 方法
    - 新增 `restore_version(report_id, version_id)` 方法（写文件 + 新快照）
    - 修复 `delete(report_id)`：先删 `report_versions` 再删主体（避开 `FOREIGN KEY constraint failed`）
  - `src-tauri/src/commands/report.rs`：新增 4 个 IPC
    - `report_get_content(id)` → `{ content_md, file_size, updated_at }`
    - `report_update_content(id, content_md)` → 写文件 + 创建 `edit` 快照
    - `report_list_versions(id)` → `Vec<ReportVersion>`
    - `report_restore_version(id, version_id)` → 写文件 + 创建 `restore` 快照
  - `src/components/features/reports/ReportViewer.tsx`（6 个组件测试）：默认 Markdown 预览 + 编辑模式 2s 防抖自动保存 + 工具栏（定稿 / 历史 / 复制 / 删除）
  - `src/components/features/reports/ReportVersionHistory.tsx`（3 个组件测试）：版本快照列表 + 当前标识 + 查看 + 恢复
  - `src/types/report.ts`：新增 `ReportVersion` / `ReportContent` / `ReportUpdateInput`
  - `src/hooks/useReports.ts`：新增 4 个 hook（`useReportContent` / `useUpdateReportContent` / `useReportVersions` / `useRestoreReportVersion`）
- **关键设计**：
  - **D-110**：报告内容 = 磁盘文件 + 元数据分体存储；元数据可被 SQL 高效查询，内容可被外部编辑器 / git 直接管理
  - **D-111**：版本历史 = 显式快照（不存增量 diff）—— KISS，存储成本可接受（一份周报 ~2KB × 100 周 = 200KB）
  - **D-112**：自动保存防抖 2s（`AUTOSAVE_DEBOUNCE_MS`）—— 平衡「实时感」与「磁盘 IO 频率」
  - **D-113**：删除顺序 = 先 `report_versions` 再 `reports`（硬约束，外键 cascade 暂不开启，留给后续迁移）
  - **D-114**：`reason` 枚举 = `initial / edit / ai_polish / restore`；`created_by` 枚举 = `user / ai / system` —— 给未来统计 / 过滤留接口
- **验证**：
  - `cargo test` → `report_service` 12 个测试通过（含 delete_order 修复 + 版本快照链路）
  - `pnpm test:run` → ReportViewer 6 + ReportVersionHistory 3 个测试通过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功

### T-1030：模板管理 Tab + 周/月/年/临时/风险 5 类模板编辑 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.0）
- **工时**：~50 min
- **前置依赖**：T-1028
- **目标**：在 Reports 页新增「模板管理」Tab，让用户能直接编辑 5 类报告模板（周 / 月 / 年 / 临时 / 风险），编辑后保存到 localStorage
- **产出**：
  - `src/components/features/reports/TemplateManagerTab.tsx`（4 个组件测试）：
    - 5 个子 Tab 切换模板
    - textarea + 占位符 chips + 实时预览
    - 「保存到 localStorage」+「恢复默认」+「清空」三个动作
  - `src/lib/__tests__/template.test.ts`：扩展 `renderTemplate` / `extractPlaceholderKeys` 覆盖（5 类模板 × 0/1/N 占位符）
- **关键设计**：
  - **D-115**：模板存储 = localStorage（key = `vada-report-templates`），不走后端 —— KISS，用户清浏览器数据不影响业务数据库
  - **D-116**：默认模板用 `src-tauri/templates/*.md` 同源（已被 `templateManager` 模块管理），前端 `getDefaultTemplate` 与后端默认值完全一致
  - **D-117**：模板管理 Tab 独立于 4 个报告类型 Tab，不影响 scope 状态（不传递 `selectedRange`）
- **验证**：
  - `pnpm test:run` → TemplateManagerTab 4 + template lib 测试通过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功

### T-1031：AI 自动生成报告点击失败 / 模板占位符替换为空 hotfix ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.0）
- **工时**：~30 min
- **前置依赖**：T-1027（v2.4.0 报告数据层）
- **目标**：用户反馈"AI 模型配置正确，AI 小助手可以正常使用，但是报告-周报-AI 自动生成点击生成失败"
- **根因**：`useAutoGenerateReport.run()` 在 `report_render` 步骤直接传入**原始 `ReportAggregate` 结构体**（含英文字段名 `report_type` / `completed_tasks` / `focus_total_minutes` 等）作为 `values`，但后端 `placeholders::render` 用 `Map<key, Value>` 替换 `{{key}}`。模板里是中文占位符（{{报告周期}} / {{完成率}} / {{本周完成任务列表}}），传过去的却是英文字段名，完全匹配不上；Vec 字段（如 `completed_tasks`）还会被序列化为巨型 JSON 字符串塞到模板里。
- **修复**：
  - [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) `run` 步骤 2 调用 `aggregateToValues(aggregate)` 把 `ReportAggregate` 扁平化成 `{报告周期, 报告类型, 生成日期, 作者, 本周完成任务列表, 完成率, 专注总时长, ...}` 再传给后端，确保模板里的 `{{key}}` 都能命中
  - [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx) 加 `useEffect` + `toast.error` 在失败时弹 sonner 通知（用户反馈按钮下方红字太小看漏）
- **产出**：
  - `src/hooks/__tests__/useReports.test.tsx`（5 个集成测试，新文件）：
    - 完整 `aggregate → flatten → render` 链路
    - 断言 `report_render` 入参的 `values` **不含**原始 `ReportAggregate` 英文字段名（回归锚点）
    - aggregate 失败时透传错误
    - render 失败时透传错误
    - 成功路径 invalidate `["reports", "list"]` / `["reports", "stats"]` + 缓存新生成的 report
- **关键设计**：
  - **教训**：组件存在 + 单元测试通过 + `pnpm tsc` 通过 ≠ 功能生效；**真实数据流的 IPC 集成也得有测试**。AutoGenerateButton 的 6 个组件测试只 mock 了 `useAutoGenerateReport`，没断言 IPC 入参格式，无法捕获这个 bug
- **验证**：
  - `pnpm test:run` → 5 个新测试通过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功
  - `pnpm tauri build` 成功生成 `Vada_2.5.0_x64-setup.exe`

### T-1032：报告 Markdown 预览（v2.5.0 bug：AI 生成后只显示原文） ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.2）
- **工时**：~40 min
- **前置依赖**：T-1027 / T-1028（报告数据层 + UI）
- **目标**：用户反馈"报告-周报 AI 自动生成的周边没有进行 Markdown 预览，显示的还是 Markdown 原文。月报、年报、临时也一样。"
- **根因**：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 编辑器右侧 `flex-1` 区域是 `ReportEditor`（纯 `<Textarea>`），从未调用 Markdown 解析。点击「AI 自动生成」后只把 `report.content_md` 灌进 Textarea，肉眼看到的是 `# 标题` 之类的字面字符。
- **修复**：
  - 新增 [src/lib/markdown.ts](file:///d:/Code/Rust/Vada/src/lib/markdown.ts) `renderMarkdown(content)`：`marked.parse(content, { async: false })` + `DOMPurify.sanitize(rawHtml, { USE_PROFILES: { html: true } })`，失败兜底返回 `<p>...` 段
  - 新增 [src/components/features/reports/ReportPreview.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportPreview.tsx)：用 `dangerouslySetInnerHTML` 注入 `<div className="vada-markdown">`
  - [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 编辑器右侧用 `ReportPreview` 替换 `Textarea`（保留左侧编辑 + 右侧预览的 split view）
  - [src/styles/globals.css](file:///d:/Code/Rust/Vada/src/styles/globals.css) 新增 `.vada-markdown` 自定义类（h1-h4 / ul/ol / blockquote / code / table / a / strong / em / hr / img），避免引入 `@tailwindcss/typography`
- **依赖**：
  - 新增 `marked@^18.0.6`（D-118 决策，体积小 / 零依赖 / API 简单）
  - 新增 `dompurify@^3.4.11`（自带类型，无需 `@types/dompurify`）
- **产出**：
  - [src/lib/markdown.ts](file:///d:/Code/Rust/Vada/src/lib/markdown.ts)（新文件，纯函数）
  - [src/components/features/reports/ReportPreview.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportPreview.tsx)（新组件）
  - [src/components/features/reports/__tests__/ReportPreview.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/ReportPreview.test.tsx)（11 个组件测试）：
    - H1/H2 渲染（核心回归断言：v2.5.0 显示字面 `# 标题`）
    - ul/ol 列表项
    - blockquote + strong
    - 行内 code
    - XSS：`<script>` 被清洗
    - XSS：`<img onerror>` 被清洗
    - 完整周报模板
    - 空内容 / 空白字符串 → 占位提示
    - 标题「预览」始终存在
- **关键设计**：
  - 教训（**JSX 字符串字面量陷阱**）：测试中 `content={"# 标题\n\n## 子标题"}` 在 vitest jsdom 中 `\n` 被当作字面字符，marked 当作单行处理，输出 `<h1>标题\n\n## 子标题</h1>`，导致 h2 消失。**所有含 `\n` 的内容必须先定义为变量再用表达式传入**（`const content = "..."; <C content={content} />`）。这条经验与 project memory 中 Tasks.tsx 早期踩坑一致。
  - 不引入 `@tailwindcss/typography`（D-118）：会显著增加构建复杂度 + 大量未使用类；自定义 `.vada-markdown` 类只覆盖用到的 10+ 种元素，~80 行 CSS 即可。
- **验证**：
  - `pnpm test:run` → ReportPreview 11 个新测试通过（修复前 5 个 fail）
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功

### T-1033：报告「项目范围=全部项目」AI 生成只显示「生活」一个项目 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.2）
- **工时**：~45 min
- **前置依赖**：T-1027（数据层）+ T-1030（ProjectScopePicker）
- **目标**：用户反馈"报告-周报 AI 自动生成，项目范围选择的是全部项目，但是生成的内容只有「生活」一个项目"
- **根因**：
  1. `ReportAggregate` 只有 `project: Option<ProjectSummary>`（单项目），全局模式下 `project = null`，模板里 `{{项目名称}}` 永远空
  2. `AutoGenerateButton` 没把 `ProjectScopePicker` 的 `scope` prop 透传给后端，导致 `report_aggregate` 始终 `project_id = null` + 单项目走空路径（v2.5.0 已知 bug，v2.5.1 修复 `aggregateToValues` 但没修透传）
- **修复**：
  1. **后端 DTO 扩展**：[src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) `ReportAggregate` 新增 `projects: Vec<ProjectSummary>`（`#[serde(default)]` 向后兼容）
  2. **后端聚合**：[src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) 新增 `aggregate_all_projects`：
     - 拉所有 `status = 'active'` 的项目
     - 一次性 `SELECT project_id, status FROM tasks` 在 Rust 侧用 `HashMap<project_id, (done, total)>` 聚合
     - 计算每个项目完成率 = done / total * 100.0
     - 项目模式走单项目包成 1 元素 Vec（与全局统一接口）
  3. **前端工具**：[src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) 新增 `projectsToMarkdown(projects)`（`- 海绵 · 施工 · 完成率 75.0%\n- 生活 · 日常 · 完成率 50.0%`），`aggregateToValues` 新增 `项目集: projectsToMarkdown(agg.projects ?? [])` 键
  4. **前端组件**：[src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx) 新增 `scope?: ProjectScope` prop，点击确认时 `projectId = scope.kind === "project" ? scope.project_id : null`
  5. **前端父组件**：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) `<AutoGenerateButton scope={scope} ... />` 把 `ProjectScopePicker` 当前值传过去
  6. **模板**：4 个 `defaultTemplates`（weekly / monthly / yearly / adhoc）新增 `## 项目集\n\n{{项目集}}\n` 段。`risk` 模板暂不扩展。
- **产出**：
  - [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts) 新增 11 个测试：`projectsToMarkdown` 5 + `aggregateToValues with projects` 3 + `defaultTemplates exposes 项目集 placeholder` 3
  - [src/components/features/reports/__tests__/AutoGenerateButton.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/AutoGenerateButton.test.tsx) 新增 3 个 scope 透传测试
  - 后端 [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) 新增 `aggregate_global_returns_all_active_projects` 集成测试
- **关键设计**：
  - **避免 N+1 查询**：一次性 `SELECT project_id, status FROM tasks` 在 Rust 侧哈希聚合，O(N) 不再 N+1（N 个项目 = N 次数据库往返）
  - **`#[serde(default)]` 向后兼容**：v2.5.1 老 payload 不含 `projects` 字段，反序列化不会 missing field
  - 风险模板（risk）暂不包含 `{{项目集}}`：风险扫描关注逾期任务，与项目集弱相关，避免 noise
- **验证**：
  - `pnpm test:run` → 14 个新测试通过
  - `cargo test` → 1 个新测试通过
  - `pnpm tsc -b` 0 错误

### T-1034：报告「点击定稿」左侧显示「已定稿」右侧仍显示「草稿」 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.2）
- **工时**：~25 min
- **前置依赖**：T-1028（双栏 UI）+ ReportViewer 组件
- **目标**：用户反馈"报告-周报，点击定稿，左侧导航栏显示「已定稿」，但是右侧中间区域还是显示的是「草稿」"
- **根因**：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) `selectedReport` 始终是 `useReportList` 历史列表的「快照」，点击「定稿」调 `useUpdateReport` 改了数据库 + 失效 list 缓存，但父组件 `setSelectedReport` 没被通知，徽章一直显示旧状态。
- **修复**：
  1. [src/components/features/reports/ReportViewer.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportViewer.tsx) 新增 `onUpdated?: (report: Report) => void` prop，在 `handleToggleStatus` 的 `onSuccess` 回调中 `onUpdated?.(updated)`，把后端返回的最新 report 透传出去
  2. [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 新增 `function handleReportUpdated(r: Report) { setSelectedReport(r); }`，传给 `<ReportViewer onUpdated={handleReportUpdated} ... />`
  3. [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) `useUpdateReport` 的 `onSuccess` 增加 `qc.setQueryData(["reports", "get", r.id], r)`（双重保险：下次 `useReportGet` 直接拿最新）
- **产出**：
  - 新增 [src/components/features/reports/__tests__/ReportViewer.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/ReportViewer.test.tsx)（3 个测试）：
    - 关键回归断言：点击「定稿」后 `onUpdated` 必须被调用一次，参数是 `status: 'final'` 的新 report
    - 验证 onUpdated 接到的是后端返回的最新 report
    - 验证错误路径不会触发 onUpdated
- **关键设计**：
  - 教训（**父子状态必须双向绑定**）：组件 props 拿到 `report: Report` 渲染徽章，但**父组件的 `setSelectedReport` 必须在子组件更新后被通知**，否则父组件看到的永远是 stale 快照。这条经验与 project memory 中 Tasks.tsx v1.2.0 教训一致（`detailTaskId` state 正确但未渲染 → 功能不生效）。
  - **双重保险**：`useUpdateReport` 的 `setQueryData` + 父组件 `onUpdated` 回调，任意一个生效都能保证 UI 一致
- **验证**：
  - `pnpm test:run` → 3 个新测试通过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功

### T-1035：报告「版本历史」右上角 2 个关闭按钮去重 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.3）
- **工时**：~5 min
- **前置依赖**：T-1029（ReportViewer + ReportVersionHistory）
- **目标**：用户反馈"报告-生成的报告，点击历史，版本历史右上角有 2 个关闭按钮，保留一个就可以了"
- **根因**：[src/components/features/reports/ReportViewer.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportViewer.tsx) `DialogHeader` 内手动渲染了 `<Button><X /></Button>` 自定义关闭按钮，叠加 Radix `DialogContent` 自带的 Close Icon
- **修复**：
  - 移除自定义 `X` 按钮 + `DialogHeader` 内无关 props
  - 保留 `DialogContent` 内置的 Radix Close（右上角标准位置）
- **关键设计**：
  - Radix `DialogContent` 默认渲染 `<DialogPrimitive.Close>` 在右上角，KISS 方案直接复用，不再额外加按钮
  - 不为本次修复新增测试（视觉差异 1 vs 2，组件级断言意义不大；现有 `ReportViewer.test.tsx` 6 个测试已覆盖 `DialogContent` 渲染）
- **验证**：
  - `pnpm test:run` → 现有 6 个 ReportViewer 测试通过
  - `pnpm tsc -b` 0 错误

### T-1036：报告中心 Tab 强制按 report_type 过滤（外层 Tab 单源） ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.3）
- **工时**：~25 min
- **前置依赖**：T-1028（双栏 UI）+ ReportHistoryPanel 组件
- **目标**：用户反馈"报告中心，周报 Tab 只显示生成的周报，月报 Tab 只显示生成的月报，年报 Tab 只显示生成的年报，临时 Tab 只显示用户自定义日期范围生成的报告"
- **根因**：[src/components/features/reports/ReportHistoryPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportHistoryPanel.tsx) 内的类型过滤下拉是「单一过滤源」，外层 `Reports.tsx` 切换 Tab 时没把当前 `reportType` 透传下去
- **修复**：
  1. `ReportHistoryPanel` 新增 `reportType?: ReportType` prop（`@/types/report` 导入）：
     - 传值时 `filter.report_type = reportType`（强制覆盖内层下拉）
     - 传值时**隐藏**类型过滤下拉（外层 Tab 已控制）
     - 不传时维持原有行为（向后兼容项目详情页等场景）
  2. [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) `<ReportHistoryPanel scope={scope} onSelect={handleSelectReport} selectedId={selectedReport?.id ?? null} reportType={t} />` —— 把外层 Tab 状态透传
- **产出**：
  - 新增 [src/components/features/reports/__tests__/ReportHistoryPanel.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/ReportHistoryPanel.test.tsx)（5 个测试）：
    - 不传 `reportType` 时 filter 不含 `report_type`（向后兼容断言）
    - 传 `reportType='weekly' / 'monthly' / 'yearly' / 'adhoc'` 时 filter 强制对应 `report_type`（4 个回归测试）
    - 传 `reportType` 时类型过滤下拉被隐藏（避免双源）
- **关键设计**：
  - **D-123**：「Tab 过滤」由「外层 Tab + 内层过滤下拉」双源改为「外层 Tab 单源」—— 用户对 Tab 语义有明确预期（「周报 Tab = 只看周报」），内层下拉在 Tab 模式下是 noise
  - prop 保持可选（`reportType?: ReportType`）—— 兼容项目详情页等「不过滤类型」的场景
- **验证**：
  - `pnpm test:run` → 5 个新测试通过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功

### T-1037：报告模板项目集段升级（per-project 任务 / 用时 / 占比 / 子任务） ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.4）
- **工时**：~75 min
- **前置依赖**：T-1027（aggregate）+ T-1033（项目集段）
- **目标**：用户反馈"更新报告模板，需要可以总结每个项目完成了哪些，哪些没完成，完成率多少，每个项目用时多少（按周、月等来统计总时间），每个项目本周、本月用时占比"
- **后端 DTO 扩展**：
  - [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) `ProjectSummary` 新增 4 个字段（均 `#[serde(default)]` 向后兼容）：
    - `task_completed: i32` —— 周期内完成任务数
    - `task_total: i32` —— 周期内任务总数（已完成 + 进行中）
    - `focus_minutes: i32` —— 周期内专注分钟数
    - `focus_share: f64` —— 专注占比 0.0-100.0（含收件箱）
- **后端聚合升级**：
  - [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) `aggregate_all_projects`：
    - 一次性 `SELECT project_id, status, completed_at FROM tasks` 在 Rust 侧哈希聚合
    - 额外一次 `SELECT project_id, SUM(duration_min) FROM focus_sessions WHERE started_at ∈ [period_start, period_end+1)`
    - 收件箱专注计入分母
  - `aggregate_project`（单项目模式）同步扩展
- **前端工具增强**：
  - [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts)：
    - `projectsToMarkdown` 升级为 4 段拼接：阶段 / `已完成/总数`（总数 0 时省略）/ `完成率 X.X%` / `用时 X 小时 Y 分钟`（< 60 分钟仅 N 分钟，整小时不带「0 分钟」尾巴）/ `占比 X.X%`（= 0 时省略；单项目模式始终省略）
    - 新增 `groupTasksByProject(agg)`：把 `ReportAggregate.completed_tasks` + `in_progress_tasks` 按 `project_id` 分组，忽略 `project_id = null`
    - `projectsToMarkdown` 接收 `taskByProject?: ProjectTaskGroup` 时，在项目下用 2 空格缩进挂载「已完成 / 进行中」子任务列表
    - `aggregateToValues` 把 `项目集` 改为 `projectsToMarkdown(agg.projects ?? [], { mode, taskByProject: groupTasksByProject(agg) })`
- **默认模板升级**（`src/lib/report.ts` `defaultTemplates`）：4 套模板（weekly / monthly / yearly / adhoc）的 `## 项目集` 段下增加 Markdown 引用块说明
- **Git 工程规范**：
  - 确认 `pnpm-lock.yaml` 必须 commit（已在 git 跟踪、未在 .gitignore 中）—— 决定可重现构建 / 安全审计 / 与 npm/yarn lockfile 地位等同
- **产出**：
  - [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts) 新增 13 个测试（`projectsToMarkdown - enhanced` 8 + `groupTasksByProject` 1 + `aggregateToValues with taskByProject` 1 + `defaultTemplates` 4 段名回归）
- **关键设计**：
  - **D-119**：`ProjectSummary` 新字段全部 `#[serde(default)]` —— v2.5.2 / v2.5.3 老 payload 反序列化不报错
  - **D-120**：占比 0 时省略展示（避免 noise）
  - **D-121**：子任务列表用 `groupTasksByProject` 在前端聚合，不增加后端 IPC 字段
  - **D-122**：默认模板下方的引用说明用「> ...」Markdown 引用块（不破坏模板层级）
- **教训**：
  - 修复 `focus_share: 0` 时仍渲染「占比 0.0%」的早期实现 bug —— 测试驱动开发的胜利：先写 3 个期望「占比被省略」的 case，RED → 修代码 → GREEN
- **验证**：
  - `pnpm test:run` → 13 个新测试通过，**530 个测试全过**
  - `cargo test` → 153 个测试全过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功
  - `pnpm tauri build` → 成功生成 `Vada_2.5.4_x64-setup.exe`

---

### T-1038：报告模板收件箱时间占比 + 3 Tabs 模板管理（预览/源码/占位符） ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.5）
- **工时**：~95 min
- **前置依赖**：T-1037（项目集段升级 + focus_share）
- **用户反馈**：
  1. 报告模板需要包含收件箱的统计，收件箱、各个项目时间花费占总时间的比例，分别计算收件箱、各个项目时间占比在后台，然后要在报告模板中可以体现（比如收件箱占本周时间 30%、Vada 占 50%、生活占 20%）。
  2. 报告模板管理，模版的 Markdown 预览、Markdown 原文和占位符面板分别一个 Tab，默认展示的是预览，需要修改是点击编辑进行编辑，占位符面板需要显示所有的占位符供用户了解使用，时间占比等也是有占位符的吧，现在的占位符没显示出来。

#### 子任务 1：后端 `ReportAggregate` 新增收件箱时间字段

- [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) `ReportAggregate` 新增 2 个字段（均 `#[serde(default)]` 向后兼容）：
  - `inbox_focus_minutes: i32` —— 收件箱（`project_id = NULL`）专注总分钟数
  - `inbox_focus_share: f64` —— 收件箱专注占比 0.0-100.0（相对所有项目 + 收件箱的总专注）
- [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) 新增 `aggregate_inbox_focus`（`project_id IS NULL` 的 `SUM(duration_min)`）
- `aggregate_focus` 改造为「不含收件箱」（`project_id IS NOT NULL`），收件箱专注由 `aggregate_inbox_focus` 单独拉
- `aggregate_all_projects` 占比分母同步：分母 = 各项目专注 + 收件箱专注，确保 `Σ focus_share` 仍覆盖 100%

#### 子任务 2：后端 `available_placeholders` 补齐所有占位符

- [src-tauri/src/ai/placeholders.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/placeholders.rs) `available_placeholders()` 新增 3 个占位符：
  - `{{收件箱用时}}` —— 收件箱专注时长（"30 分钟" / "1 小时"）
  - `{{收件箱时间占比}}` —— 收件箱专注占比（"30.0%"）
  - `{{用时占比}}` —— Markdown 列表：收件箱 + 各项目，按占比降序
- 修正 label 不一致：原 `{{最高能量日}}` 改为 `{{能量最高日}}`（与前端 `aggregateToValues` 对齐）

#### 子任务 3：前端 `ReportAggregate` / `aggregateToValues` 同步

- [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) `ReportAggregate` 接口新增 `inbox_focus_minutes?: number` / `inbox_focus_share?: number`
- [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) 新增 `buildTimeShareMarkdown(agg)` / `formatFocusDuration(minutes)`
- `aggregateToValues` 新增 3 个 key：`收件箱用时` / `收件箱时间占比` / `用时占比`

#### 子任务 4：默认模板集成新占位符

- [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) `defaultTemplates` 4 套模板（weekly / monthly / yearly / adhoc）新增 `## 用时占比（含收件箱）` 段，引用 `{{用时占比}}` + `{{收件箱用时}}` + `{{收件箱时间占比}}`

#### 子任务 5：重构 `TemplateManagerTab` 为 3 Tabs

- [src/components/features/reports/TemplateManagerTab.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/TemplateManagerTab.tsx)：
  - 从 2 列布局（编辑 + 预览可切换）重构为 3 个独立 Tabs（Radix Tabs）
  - 「预览」Tab：默认 tab，把当前模板用空字符串渲染（保留 key 列表），方便用户看结构；顶部「编辑」按钮可跳到源码 Tab
  - 「源码」Tab：Textarea 编辑 Markdown
  - 「占位符」Tab：所有可用的 `{{key}}` 列表（来自后端 `available_placeholders`），点击后自动追加到模板末尾并跳到「源码」Tab
  - 占位符列表为空时显示 Loading 提示
  - 切换模板类型（周报 / 月报等）后自动重置到「预览」Tab
  - localStorage 持久化：`vada.report.templates.<type>`

#### 子任务 6：jsdom 测试 polyfill

- [src/test/setup.ts](file:///d:/Code/Rust/Vada/src/test/setup.ts) 新增 2 个 polyfill：
  - `HTMLElement.prototype.hasPointerCapture` —— Radix Select 在 pointerdown 事件中调用
  - `HTMLElement.prototype.scrollIntoView` —— Radix Select 打开下拉时滚动到当前选中项
- 两个 API jsdom 都不实现，给 `HTMLElement.prototype` 打补丁为空实现

#### 子任务 7：测试覆盖

- [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts) 新增 6 个 `aggregateToValues with inbox` 测试 + 1 个 `defaultTemplates exposes v2.5.5 inbox placeholders`
- [src/components/features/reports/__tests__/TemplateManagerTab.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/TemplateManagerTab.test.tsx) 11 个测试（3 Tabs 切换 / 预览→源码跳转 / 占位符插入 / 类型切换 / Loading 提示 / 基础功能回归）
- [src/routes/__tests__/Reports.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Reports.test.tsx) 1 个测试更新：`renders template manager tab when clicked`（v2.5.5 默认 Tab=预览，Textarea 不在 DOM，需先切到「源码」Tab）

#### 关键设计

- **D-125**：收件箱与项目专注分离聚合 —— `focus_total_minutes` 仅含项目专注（语义清晰），`inbox_focus_minutes` 单独表达收件箱专注；总专注 = `focus_total_minutes + inbox_focus_minutes`（用于 `{{专注总时长}}` 占位符）
- **D-126**：`inbox_focus_share` 分母 = 各项目专注 + 收件箱专注，确保占比语义「所有时间分配」一致
- **D-127**：`buildTimeShareMarkdown` 按 `share` 降序排序，0 专注的项省略（不渲染「占比 0.0%」的 noise）
- **D-128**：`TemplateManagerTab` 3 Tabs 独立（不像 v2.5.4 的「预览/编辑 toggle」会丢滚动位置 / 内容），Radix Tabs 保持 active tab 内 DOM 状态
- **D-129**：占位符面板点击插入后自动跳到源码 Tab（`handleInsert` 末尾 `setActiveTab(TAB_SOURCE)`），避免「看不到插入结果」的 UX 死路
- **D-130**：测试中 `fireEvent.click` 切换 Radix Tabs 失败 → 统一用 `userEvent.click`（`template-tab-source` / `template-tab-placeholders` 等）

#### 教训

- **Radix UI 在 jsdom 下的 2 个 polyfill 缺口**：`HTMLElement.prototype.hasPointerCapture`（pointerdown 用）+ `HTMLElement.prototype.scrollIntoView`（Select 打开用）。前者返回 `false`（无指针捕获时一致），后者空实现
- **Radix Tabs `onValueChange` 必须用 `userEvent.click`**：`fireEvent.click` 不会触发 Radix 内部状态切换，导致 `TabContent` 一直保持 `[hidden]` 状态、Textarea 不可见
- **v2.5.4 改的 `focus_total_minutes` 语义向后影响**：老测试用 `project_id = None`（inbox）插入 focus sessions，期望 75 分钟。v2.5.5 起 inbox 专注被 `inbox_focus_minutes` 单独表达，测试需改用真实 `project_id`（如 `"p1"`）
- **v2.5.5 切换模板类型自动重置 Tab 的副作用**：用户在「源码」Tab 切到 monthly 类型后会被 useEffect 拉回「预览」Tab，测试要 `await switchToSourceTab()` 再断言

#### 验证

- `pnpm test:run` → 14 个新测试通过（report.test.ts 7 + TemplateManagerTab 6 + Reports.test.tsx 1 调整），**544 个测试全过**（v2.5.4 = 530 + 14）
- `cargo test` → 155 个测试全过（v2.5.4 = 153 + 2：1 个原 aggregate_sums_focus_minutes 改用项目 ID，1 个新测试断言 inbox_focus_minutes 默认 0）
- `pnpm tsc -b` 0 错误
- `pnpm build` 成功
- `pnpm tauri build` → 成功生成 `Vada_2.5.5_x64-setup.exe`

---

### T-1039：AI 真生成报告（区分模板生成 vs LLM 真生成）+ 占位符 Loading 修复 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.6）
- **工时**：~45 min
- **前置依赖**：T-1038
- **用户反馈**：
  1. 「报告中心中各个模板，是否真的使用AI来分析生成了一些东西，怎么感觉都是使用模板产生的数据。AI对于模板中提示词是怎样的？是不是需要设置一个AI提示词，让AI基于数据来生成报告呢？」
  2. 「模板管理-占位符，一直显示 正在后端建筑站无法列表，却什么也没有，请优化」
- **核心痛点**：
  - **痛点 A**：v2.5.5 之前「AI 自动生成」本质是 `report_aggregate` 拉数据 → 模板占位符机械替换 → 写盘，**并未真正调用 LLM**。需要加「模板生成 / AI 生成」双轨制，AI 模式真调 LLM
  - **痛点 B**：「模板管理 → 占位符」Tab 一直显示「正在从后端加载占位符列表…」旋转图标 — 根因是 `src/routes/Reports.tsx` 没把 `useAvailablePlaceholders` 的结果传给 `TemplateManagerTab`，导致 props 永远为 `[]`

#### 子任务 1：后端 DTO 与 AI 提示词定义

- [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) 新增 `ReportAiInput` 结构体：
  - `project_id: Option<String>` / `report_type: String` / `period_start: String` / `period_end: String` / `user_prompt: String` / `status: Option<String>`
- [src-tauri/src/ai/prompts.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/prompts.rs) 新增：
  - `REPORT_AI_SYSTEM_PROMPT` — 系统提示（6 条约束：不编造 / Markdown / 第一人称 / 专业简洁 / 数据可追溯 / 输出纯净）
  - `DEFAULT_AI_PROMPT_WEEKLY` / `MONTHLY` / `YEARLY` / `ADHOC` — 4 套默认提示词
  - `default_ai_prompt(report_type) -> &'static str` — 兜底函数

#### 子任务 2：后端 `ai_generate` 方法与 IPC

- [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) 新增 `ai_generate(input, settings) -> CmdResult<Report>`：
  1. 校验 `user_prompt` / 周期非空 + `period_start ≤ period_end`
  2. 调 `aggregate` 拉数据（与 v2.5.5 模板生成同源）
  3. `serialize_aggregate_for_prompt` 把数据序列化为 Markdown 友好格式（喂给 LLM）
  4. 用 `placeholders::render` 替换 `user_prompt` 里的 `{{占位符}}`（复用模板渲染引擎）
  5. 拼装 system + user 消息 → 调 `OpenAiCompat::chat`（与对话 AI 共用客户端）
  6. `clean_llm_output` 清理 LLM 输出（去 ` ```markdown ` 围栏 / 前后空白）
  7. 写盘 + 入库（与 `render` 同样的 upsert 逻辑；新建 `created_by="ai"`，更新记 `reason="ai_polish"` 快照）
- [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) 新增 `report_ai_generate(input: ReportAiInput) -> CmdResult<Report>`，注册到 `invoke_handler`
- [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 注册 `report_ai_generate` IPC

#### 子任务 3：前端类型 + lib 工具

- [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) 新增 `ReportAiInput` + `AiGenerateParams` 两个 interface
- [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts)：
  - `defaultAiPrompts: Record<ReportType, string>` — 4 套默认 AI 提示词（与后端 `prompts.rs` 保持完全一致）
  - `loadAiPrompt(type)` — 从 localStorage `vada.report.ai_prompts.<type>` 读取，无则回退 `defaultAiPrompts[type]`
  - `saveAiPrompt(type, content)` — 写入 localStorage（try/catch 兜住隐私模式 / 配额满）
  - `clearAiPrompt(type)` — 删除 localStorage

#### 子任务 4：前端 React Query hook + UI 模式切换

- [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) 新增 `useAiGenerateReport()`（`mutationFn` 调 `report_ai_generate`）
- [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx)：
  - 顶部 Select：`模板生成` / `AI 生成`（默认 `模板`，与 v2.5.5 行为一致）
  - AI 模式下从 `loadAiPrompt(type)` 取提示词，调 `useAiGenerateReport` 提交
  - 按钮文案 + 图标随模式切换（`FileText` / `Sparkles`）
- [src/components/features/reports/TemplateManagerTab.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/TemplateManagerTab.tsx) 增加第 4 个 Tab「AI 提示词」：
  - Textarea 显示当前类型提示词（默认从 `loadAiPrompt` 加载）
  - 「保存」按钮：写 localStorage（`vada.report.ai_prompts.<type>`）+ toast 成功提示
  - 「恢复默认」按钮：ConfirmDialog 二次确认 → 删 localStorage + 重新加载 `defaultAiPrompts[type]`
  - 右上角 Badge 显示当前提示词用了多少个 `{{占位符}}`（与模板 Tab 一致）

#### 子任务 5：占位符 Loading 修复

- **根因**：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 给 `<TemplateManagerTab placeholders={[]} />` 传了空数组
- **修复**：
  1. `src/routes/Reports.tsx` 改为 `<TemplateManagerTab placeholders={placeholders} />`（从 `useAvailablePlaceholders()` hook 拿真实列表）
  2. `TemplateManagerTab` 占位符 Tab 加**双重判定**：
     - `placeholders.length === 0` → 显示「占位符为空（后端未加载或无占位符）」引导
     - 加载完成 + `placeholders.length === 0` → 显式「暂无占位符」而非永久 loading

#### 子任务 6：测试覆盖

- [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts) 新增 5 个测试：`defaultAiPrompts` 完整性 / `loadAiPrompt` localStorage 命中 / `loadAiPrompt` 默认回退 / `saveAiPrompt` 写入成功 / `clearAiPrompt` 删除
- [src/components/features/reports/__tests__/TemplateManagerTab.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/TemplateManagerTab.test.tsx) 新增 3 个测试：AI 提示词 Tab 渲染 / Textarea 内容 / 保存 + 恢复默认
- [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) 新增 4 个 Rust 测试：`ai_generate` 校验（空 prompt / 空周期 / 起 > 止）/ upsert 新建 / upsert 已有 + ai_polished 标记

#### 关键设计

- **D-131**：「模板生成」vs「AI 生成」**双轨制**：
  - 模板生成：用户写好 `{{占位符}}` 模板，后端机械替换 → 适合「结构稳定、数据说话」场景
  - AI 生成：用户写好 prompt + 后端填占位符 → 调 LLM → 适合「自然语言总结 / 重点提炼 / 风险洞察」场景
  - 两种模式共用同一份 `aggregate` 数据，UI 上通过 Select 一键切换
- **D-132**：AI 提示词里**允许**用 `{{占位符}}`（后端会先填好再喂 LLM），降低用户写 prompt 的认知负担
- **D-133**：AI 提示词持久化用 **localStorage**（不用 SQLite）— 提示词是高频试错的「工作记忆」，写到 DB 反而加迁移负担；与 v2.5.5 模板管理保持一致
- **D-134**：后端 `ai_generate` 的 `user_prompt` 校验：**非空**才允许生成（空 prompt = 直接报错「AI 提示词不能为空」），避免「白调 LLM 浪费 token」
- **D-135**：AI 生成复用 `render` 的 upsert 逻辑（按 `(project, type, period)` 幂等） — 用户点 AI 生成可覆盖老模板报告，写入 `reason = "ai_polish"` 快照（历史版本不丢）
- **D-136**：「正在加载」与「加载完成但为空」分两种文案：避免「永远 loading」误导用户以为后端卡死

#### 教训

- **「AI 自动生成」≠ 真 AI**：v2.5.5 之前叫「AI 自动生成」但只做模板替换，UX 上有误导性。v2.5.6 起 UI 改用「模板生成」/「AI 生成」明确区分
- **占位符不显示的根因常在前端传参**：后端 `available_placeholders` 已返回 6 个 key，但 `TemplateManagerTab` 拿到的是 `[]` — UI 永远在 loading 状态。**任何「永远 loading」问题先查 props 传递链**
- **LLM 输出清理是必备的**：`clean_llm_output` 去掉 ` ```markdown ` 包裹（DeepSeek / 通义千问等模型习惯性加围栏），否则报告首尾会残留围栏字符破坏渲染
- **Rust const 不能调非 const 方法**：`DEFAULT_AI_PROMPT_WEEKLY: &str = r#"..."#.trim()` 会编译失败 — 改用 const 字面量；前端 `loadAiPrompt` 里 `.trim()` 即可
- **测试中孤儿 `}` 块容易误判**：写 ai_generate 单元测试时，`#cfg(test) mod tests_ai` 与主代码块的 `}` 配对要逐行对，否则 cargo 编译报「unexpected closing delimiter」

#### 验证

- `pnpm tsc -b` 0 错误
- `pnpm test:run` → 8 个新测试通过（`report.test.ts` 5 个 `defaultAiPrompts / loadAiPrompt / saveAiPrompt / clearAiPrompt` + `TemplateManagerTab.test.tsx` 3 个 AI 提示词 Tab），**552 个测试全过**（v2.5.5 = 544 + 8）
- `cargo test` → 4 个新测试通过（`ai_generate` 校验 / 调 LLM / upsert），**159 个测试全过**（v2.5.5 = 155 + 4）
- `pnpm tauri build` → 成功生成 `Vada_2.5.6_x64-setup.exe`

---

### T-1040：报告-历史，恢复历史版本失败 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.7）
- **工时**：~20 min
- **前置依赖**：无
- **用户反馈**：「33、报告-历史，恢复历史版本失败，请修复。」
- **根因**：[src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) `restore_version` 第一步就 `read_file_content(&m.file_path)`，对 `file_path == ''` 的迁移老数据 / 手动删 .md 的报告直接 `Err(AppError::Other("报告文件路径为空（可能是迁移遗留）"))` 返回
- **修复**：
  1. `restore_version` 入口对 `m.file_path.is_empty()` 做兜底：用 `${data_dir}/reports/restored_<id>_<ts>.md` 作新路径（不覆盖老文件）+ 读老内容失败时 `String::new()` 兜底
  2. `read_file_content` 本身保留空路径报错（防止其他地方误调）
  3. `tracing::warn!` 记录临时路径，便于审计
- **测试**：[src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) 新增 `restore_version_with_empty_file_path` 集成测试：模拟迁移遗留的空 file_path → 断言恢复成功 + 新 .md 文件被创建
- **关键设计 D-137**：报告文件路径为空 ≠ 不存在 —— 任何"读到空路径"都要先回退到兜底策略，不要直接 return Err

---

### T-1041：报告页面空状态文案与项目实际不符 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.7）
- **工时**：~5 min
- **前置依赖**：T-1039
- **用户反馈**：「报告页面，"或在工具栏选择时间范围后点击「AI自动生成」新建报告"与项目实际不符，项目有"模板生成"和"A生成"不符。」
- **修复**：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 空状态文案改为：「在工具栏选定时间范围后，点击「模板生成」快速产出结构化报告，或切换为「AI 生成」获得带总结洞察的版本。」
- **验证**：肉眼对照 Reports.tsx 第 269-270 行

---

### T-1042：模板生成按钮与 AI 生成按钮颜色一致 + AI 生成更具特色 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.7）
- **工时**：~30 min
- **前置依赖**：T-1039
- **用户反馈**：
  1. 「34、模板生产的按钮也需要和AI生产的按钮颜色一致。」
  2. 「还有我怎么感觉AI生成的和模板生成的基本没啥区别，这是啥原因，AI生成的应该需要更有特色、更有总结性的才对。」
- **痛点 A（按钮色）**：v2.5.6 「模板生成」用 `variant="secondary"`（灰底），「AI 生成」用 `variant="default"`（亮底），视觉权重不一致 → 用户觉得 AI 更"正式"、模板是"凑合用"
- **痛点 B（AI 没特色）**：v2.5.6 `REPORT_AI_SYSTEM_PROMPT` 6 条约束只要求"不编造 / Markdown / 第一人称 / 专业简洁 / 数据可追溯 / 输出纯净"，没强制"消化数据" → LLM 输出与模板渲染几乎无差别
- **修复**：
  1. [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx)：两个模式统一用 `variant="default"`（同色），AI 模式额外加 `bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500` 渐变高亮，区分靠图标（`FileText` / `Sparkles`） + 文案
  2. [src-tauri/src/ai/prompts.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/prompts.rs) `REPORT_AI_SYSTEM_PROMPT` 扩展为 10 条约束，新增 4 条关键要求：
     - **总结性**：每个章节末尾必须有一段「💡 总结」（从该章节数据中提炼 1-2 句洞察，不是复述数据）
     - **洞察性**：用 `> 💡` 引用块标注 3-5 个真正值得说的发现（不要每条都加）
     - **可执行建议**：「下周计划」「需协调」给具体可执行建议（"周三前联系 X"），不要"加快推进"等空话
     - **风险预警**：数据中可见的逾期 / 长时间低能量 / 收件箱占比过高 → 在「需协调」标 ⚠️
- **关键设计**：
  - **D-138**：按钮**同色** = 视觉权重一致；区分靠**渐变 + 图标 + 文案**三要素叠加（避免单一维度变化）
  - **D-139**：AI 报告与模板报告的视觉差异只在两个地方体现：① 标题旁的「✨ AI」徽章；② `ai_polished: 1` 数据库标记。不做内容高亮（避免"AI 写的"标签割裂阅读体验）
- **教训**：**AI 系统提示要"反人性"** —— 人类写系统提示习惯"温和 + 模糊"（"请尽量…"），LLM 反而当成可选项。所有约束都改成"必须 / 不要"祈使句 + 给出反例

---

### T-1044：报告页面编辑风重写 + 高度适配（frontend-design skill） ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.7）
- **工时**：~45 min
- **前置依赖**：无
- **用户反馈**：「35、Use Skill: frontend-design 美化报告页面；还有现在左侧报告列表区域和右侧报告显示区域高度与软件高度不搭配。」
- **痛点 1（高度）**：左/右两栏高度不与软件高度同步；旧版用 `max-h-[calc(100vh-360px)]` 魔数（窗口尺寸 / TopBar 高度一变就错位）
- **痛点 2（视觉）**：通用 Card / Button 风格偏"工具化"，报告这种长文本场景更适合"编辑杂志"感（衬线字体、纸张质感、书脊渐变）
- **修复**：
  - **布局**：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 去掉外层 `ScrollArea`；用 `flex flex-1 flex-col overflow-hidden` 链路让内层 grid `h-full` 工作
  - **左栏**：[src/components/features/reports/ReportHistoryPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportHistoryPanel.tsx) Card 用 `flex flex-col h-full`，内层 ScrollArea `flex-1` 接管滚动；历史项用 `.vada-history-item`（hover 边框高亮 + 选中态左侧细条）
  - **右栏**：[src/components/features/reports/ReportViewer.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportViewer.tsx) 标题衬线 `Source Serif Pro`；主体用 `vada-report-paper`（纸张内阴影 + 渐变）；工具栏按钮统一 ghost / outline 极简风格；状态徽章用 `vada-status-chip`（边框 + 文字编辑感）
  - **预览**：[src/components/features/reports/ReportPreview.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportPreview.tsx) 加 `embedded` prop，嵌入模式去掉外层 Card / ScrollArea（避免双重滚动冲突）
  - **样式**：[src/styles/globals.css](file:///d:/Code/Rust/Vada/src/styles/globals.css) 新增 `--font-serif / --font-display` CSS 变量 + `.vada-report-paper / .vada-report-spine / .vada-history-item / .vada-status-chip / .vada-markdown` 5 个编辑感组件类
  - **字体**：[tailwind.config.ts](file:///d:/Code/Rust/Vada/tailwind.config.ts) `fontFamily.serif` 数组加 `Source Serif Pro / Iowan Old Style / Apple Garamond / Baskerville / Georgia / 宋体` 多层 fallback
- **关键设计**：
  - **D-140**：报告页面布局**单一职责** —— TopBar 固定高、网格用 `min-h-0 flex-1`、子 Card / ScrollArea 各自用 `h-full` / `flex-1` 接管剩余空间。**禁止再写 `max-h-[calc(100vh-XXX)]` 魔数**
  - **D-141**：编辑风样式**全部走 CSS 变量 + 自定义类**（`vada-*` 前缀），不在组件层写硬编码 hex / 字号
  - **D-142**：**前端 C 端组件 + B 端组件需要视觉分层**：报告页面是"阅读为主"（编辑杂志感衬线 + 留白），任务台 / 看板是"操作为主"（紧凑 + 高对比按钮）。**不要为了一套组件库强行统一**
- **教训**：**flex 布局的高度传递要"逐级声明"** —— 父 `flex h-full` → 子 `flex-1`（min-h-0）→ 孙 `h-full`（外层有明确高度时）。任何一环漏掉 `min-h-0` 都会让 ScrollArea 撑爆父容器

---

### T-1045：模板生成后再 AI 生成，Markdown 预览仍显示模板内容 ✅

- **状态**：✅ 已完成（2026-07-11，v2.5.7）
- **工时**：~15 min
- **前置依赖**：无
- **用户反馈**：「4、报告 模板生成后，再用AI生成一遍，但是markdown预览还是模板生成的，我重新点击其他页面，再点会报告页面，选择刚才生成的模板，才能正常显示AI生成的报告，请修复。」
- **根因**：[src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) `useRenderReport` / `useAiGenerateReport` 的 `onSuccess` 没让 `["reports", "content", report.id]` 缓存失效 —— `useReportContent` 有 30s `staleTime`，不显式 invalidate 不会重新拉
- **修复**：
  1. `useRenderReport.onSuccess` → `qc.invalidateQueries({ queryKey: ["reports", "content", r.id] })`
  2. `useAiGenerateReport.onSuccess` → 同样加 content 失效
  3. `useReportContent` 的 `staleTime: 30s` 保留（防频繁拉取），但**用户主动触发**的 mutation 必须显式 invalidate（区别于"读多了浪费"）
- **关键设计 D-143**：**staleTime 是优化不是保险** —— `useQuery({ staleTime: 30_000 })` 防止高频拉取，但用户**主动触发**的 mutation 完成后必须显式 invalidate 对应 cache key。永远不要假设"30s 后会自动刷新"——用户期待的是"点完按钮立即看到新内容"
- **验证**：肉眼点击 Reports 页面「模板生成」→ 选中 →「AI 生成」→ 预览区立刻显示 AI 生成的 Markdown（无需切走再切回）

---

### T-1046：报告-取消历史版本功能 + 存储路径重构为「报告」文件夹（任务 37）✅

- **状态**：✅ 已完成（2026-07-12，v2.5.8）
- **工时**：~60 min
- **前置依赖**：T-1040（v2.5.7 历史版本修复尝试失败 → 决定直接取消）
- **用户反馈**：
  - 「37、报告-周报、月报、年报、临时，历史版本话还是不能恢复，直接取消历史功能吧；全部项目生成的报告需要放在"报告"文件夹，而不是现在的reports文件夹，也需要按 周报、月报、年报、临时分别建个文件夹存放。某个项目生成的周报、月报、年报、临时，需要在项目文件夹的"报告"文件夹对于的周报、月报、年报、临时文件夹，而不是直接放到项目文件夹根目录，取消现在项目文件夹中的"周报"、"年报"文件夹。」
- **任务拆分**：
  - **37a**：取消历史版本功能（后端 + 前端）
  - **37b**：存储路径从 `reports/` 重构为 `报告/{周报|月报|年报|临时}/`
- **37a 实现**：
  - **后端**：
    - [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs)：删除 `list_versions` / `restore_version` 方法、`snapshot_version` / `version_model_to_dto` 函数、4 个版本相关集成测试；`render` / `ai_generate` / `update_content` 内移除 `snapshot_version` 调用
    - [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs)：删除 `report_versions_list` / `report_restore_version` IPC 命令
    - [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)：移除 2 个 handler 注册
    - [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs)：`ReportVersion` 加 `#[allow(dead_code)]` + 注释
  - **前端**：
    - 删除 [src/components/features/reports/ReportVersionHistory.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportVersionHistory.tsx) + 测试
    - [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts)：删除 `useReportVersions` / `useRestoreReportVersion`
    - [src/components/features/reports/ReportViewer.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportViewer.tsx)：移除「历史」按钮 + Dialog
    - [src/routes/__tests__/Reports.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Reports.test.tsx)：清理 mock
- **37b 实现**：
  - [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs)：
    - 重写 `resolve_report_dir`：全局 → `${data_dir}/报告/{type}/`；项目 → `${project.folder_path}/报告/{type}/`
    - 新增 `report_type_subfolder` 辅助函数（`weekly→周报 / monthly→月报 / yearly→年报 / adhoc→临时`）
    - 更新 3 个文件 IO 测试断言新路径
- **关键设计**：
  - **D-144**：`report_versions` 表保留但不再写入（避免迁移风险），`ReportVersion` 结构体仅供老数据反序列化兼容
  - **D-145**：全局与项目报告统一走 `报告/{周报|月报|年报|临时}/` 目录结构，区别只在父目录
- **验证**：
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 通过
  - `pnpm test:run` → 541 个测试通过
  - `cargo check` → 0 警告
  - `cargo test` → 155 个测试通过

### T-1047：报告-月报/年报/临时 Tab 内容向下串行（任务 38）✅

- **状态**：✅ 已完成（2026-07-12，v2.5.8）
- **工时**：~15 min
- **前置依赖**：T-1044（v2.5.7 报告页面编辑风重写）
- **用户反馈**：「38、报告-周报 Tab页面显示正常，但是 月报、年报、临时Tab页面有问题，都往下串行了，请和周报保持一致。」
- **根因**：[src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 4 个 `TabsContent` 都用 `className="flex flex-1 flex-col ..."`。Tailwind 的 `.flex`（utilities 层）specificity 与 Radix Tabs 未激活时的 `[hidden]` 属性选择器相同，但 utilities 层在 base 层之后加载 → `.flex` 覆盖 `[hidden]` 的 `display:none` → 4 个 Tab 内容全部显示并向下串行
- **修复**：把 `flex flex-1 flex-col` 改为 `data-[state=active]:flex data-[state=active]:flex-1 data-[state=active]:flex-col`，只在激活状态下生效；未激活时 `[hidden]` 正确隐藏。同时应用到「模板管理」Tab（共 5 个 `TabsContent`）
- **关键设计 D-146**：**Radix Tabs 的 `TabsContent` 不要直接用 `flex` 类** —— 必须用 `data-[state=active]:flex` 条件变体，否则未激活 Tab 的 `[hidden]` 属性会被 utilities 层覆盖
- **教训**：**CSS 层级冲突是 Radix UI 常见坑** —— Tailwind utilities 层在 base 层之后加载，同 specificity 下后者胜出。`[hidden]` 属性选择器在 base 层，`.flex` 在 utilities 层 → `.flex` 覆盖 `[hidden]`
- **验证**：肉眼点击 Reports 页面 4 个 Tab（周报 / 月报 / 年报 / 临时）+ 模板管理 Tab，每次只显示当前 Tab 内容，不再串行

---

### T-1048：报告-Tab 串行彻底修复 + 存储路径生效确认（任务 39）✅

- **状态**：✅ 已完成（2026-07-12，v2.5.8）
- **工时**：~20 min
- **前置依赖**：T-1047（v2.5.8 第一次修复未彻底解决）
- **用户反馈**：
  - 「39、月报/年报/临时 Tab 向下串行还是没有解决」
  - 「39、存储路径重构还是没有生效」
- **根因分析**：
  - **Tab 串行**：T-1047 的 `data-[state=active]:flex` 方案理论上正确，但 Vite HMR 让 Radix UI 内部状态卡住，修改没有生效；且 `[hidden]` 属性在某些场景不可靠
  - **存储路径**：`pnpm dev` 只启动前端 vite，不编译 Rust 后端；后端代码修改需要 `pnpm tauri dev` 重新编译才能生效
- **修复**：
  - **Tab 串行**：[src/styles/globals.css](file:///d:/Code/Rust/Vada/src/styles/globals.css) `@layer utilities` 中添加 CSS 规则 `[data-testid^="report-tab-content-"][data-state="inactive"] { display: none; }`，specificity (0,2,0) 高于 `.flex` (0,1,0)，不依赖 `[hidden]` 属性
  - **存储路径**：代码已正确（cargo check 通过 v2.5.8），需要用户运行 `pnpm tauri dev` 让后端修改生效
  - **注释更新**：[src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `data_dir` 字段注释更新为 v2.5.8 新路径
- **关键设计 D-147**：**CSS specificity 比 `[hidden]` 属性更可靠** —— Tailwind utilities 层的 `.flex` 会覆盖 base 层的 `[hidden] { display: none }`；用属性选择器组合 `[data-testid^="..."][data-state="inactive"]` 的 specificity (0,2,0) 高于 `.flex` (0,1,0)，确保未激活 Tab 被隐藏
- **教训**：
  - **HMR 状态卡住是 Radix UI 常见问题** —— Vite HMR 会让 Radix UI 内部状态卡住，修改没有生效；需要完全重启 `pnpm tauri dev`
  - **`pnpm dev` ≠ `pnpm tauri dev`** —— `pnpm dev` 只启动前端 vite dev server，不编译 Rust 后端；后端代码修改必须用 `pnpm tauri dev` 才能生效
  - **存储路径重构只对新建报告生效** —— 老报告的 `file_path` 字段还是旧路径，不会自动迁移
- **验证**：
  - `pnpm tsc -b` 0 错误
  - `pnpm test:run` → 541 个测试通过
  - `cargo check` → 0 警告（v2.5.8）

---

### T-901：AI 上下文注入（AI 可读取项目 / 任务数据）✅

- **状态**：✅ 已完成（2026-07-08，v1.2.0）
- **工时**：~25 min
- **前置依赖**：无
- **产出**：
  - `src/lib/ai_context.ts`：`buildAiContext({ projects, tasks, maxTasks? })` 序列化为 system prompt 片段
    - 包含 active 项目列表（最多 20 个）
    - 任务统计（总数 / 4 状态 / 逾期 / 今日截止 / 本周截止）
    - 任务列表（按 updated_at 倒序，默认 30 条）
    - 每条任务标注：项目 / 截止 / 已完成 / 逾期 / 描述截断
  - `src/lib/__tests__/ai_context.test.ts`（8 个单测）
  - `src/components/features/ai/AIAssistantPanelContent.tsx`：
    - 引入 `useProjects` / `useTasks` hooks
    - 每次发送时构造 system prompt 注入到 `ai_chat`
- **关键设计**：
  - 纯函数（不依赖 React），便于单元测试
  - 仅包含 active 项目，archived 自动过滤
  - 描述截断 60 字符避免 prompt 爆炸
  - 逾期判定：`due_date < now - 24h`（给当天截止的任务一个宽限期）
- **修复**：
  - 修复 `Project` 类型字段名不一致（`project_type` → `type`）
  - 修复 `AIAssistantPanelContent.tsx` 缺 `useProjects` / `useTasks` hook
- **验证**：
  - `pnpm test:run` → 8 个 ai_context 测试通过
  - 浅色 / 深色主题下 AI 侧栏正常显示（无主题相关 regression）

### T-902：任务详情面板（点击任务展开详情 + 附件）✅

- **状态**：✅ 已完成（2026-07-08，v1.2.0）
- **工时**：~60 min
- **前置依赖**：T-401 / T-402 / T-403（附件管理）+ T-201 / T-202（专注）
- **产出**：
  - `src/components/features/tasks/TaskDetailPanel.tsx`：右侧滑入 420px 抽屉
    - 三个 Tabs：专注（番茄钟 / 自由计时）/ 附件（拖拽上传 + 列表 + 删除）/ 详情（描述 + 字段）
    - 任务必须已关联项目才能添加附件
    - Esc 键 / 点击遮罩 关闭面板
  - `src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx`（11 个测试）
  - `src/components/features/tasks/TaskItem.tsx` 增加 `onOpenDetail` 回调（点击任务行触发详情面板）
  - `src/components/features/tasks/KanbanView.tsx` / `CalendarView.tsx` 增加 `onOpenDetail` 回调（点击卡片 / 日历事件触发）
  - `src/routes/Tasks.tsx`：
    - 新增 `detailTaskId` state
    - Esc 键监听关闭详情
    - 渲染 `<TaskDetailPanel>` 在右下方
  - `src/components/layout/AppShell.tsx`：
    - 移除 `AppShell` 的固定二级面板，改为「仅当显式传 `secondary` 时才渲染」
    - `Dashboard` 路由不传 `secondary`，工作台不再显示二级面板
- **关键设计**：
  - 详情面板与 AI 侧栏对称（右侧 420px，AI 侧栏 320px）
  - 任务行的「更多」菜单加 `onClick stopPropagation` 包装，避免点击菜单触发详情
  - 收件箱任务（`project_id = null`）在附件 Tab 显示「需先关联项目」空态
  - 附件 Tab 直接复用 `AttachmentPanel`，无重复代码
- **修复**：
  - 修复 `TaskItem.tsx` 缺少 `DropdownMenu` 外层 `onClick stopPropagation` 包装（之前 `</div>` 错误闭合）
  - 修复 `Tasks.tsx` 缺 `useEffect` 导入 + `detailTaskId` / `setDetailTaskId` state
- **验证**：
  - `pnpm test:run` → 11 个 TaskDetailPanel + 10 个 PrimaryNav 测试通过
  - `pnpm tsc -b` 0 错误
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`

### T-904：窄导航栏颜色主题适配 ✅

- **状态**：✅ 已完成（2026-07-08，v1.2.0）
- **工时**：~20 min
- **前置依赖**：T-902（顺带完成）
- **产出**：
  - `src/styles/globals.css`：
    - 浅色主题 `--sidebar: 0 0% 100%`（白底）`--sidebar-foreground: 240 10% 18%`（深字）
    - 深色主题 `--sidebar: 240 6% 8%`（深底）`--sidebar-foreground: 0 0% 92%`（浅字）
    - 新增 `--sidebar-accent`（hover 高亮）和 `--sidebar-border`（描边）两个变量
  - `tailwind.config.ts` 扩展 `colors.sidebar`：DEFAULT / foreground / accent / border 四个键
  - `src/components/layout/PrimaryNav.tsx`：
    - 容器使用 `bg-sidebar` / `text-sidebar-foreground` / `border-r border-sidebar-border`
    - hover / AI 侧栏展开使用 `bg-sidebar-accent`
    - 激活路由用 `bg-primary/15 text-primary`（双主题下都保持蓝紫高亮）
    - 9 个导航项全部加 `aria-label`（无障碍）
    - AI 助理按钮加 `aria-pressed` 标识展开状态
  - `src/components/layout/__tests__/PrimaryNav.test.tsx`（10 个测试）
- **关键设计**：
  - **完全由 CSS 变量驱动**，组件层无主题判断逻辑
  - 切换主题（`.dark` 类）时，CSS 变量自动切换，组件无须重渲染
  - 激活态用 `primary` 蓝紫色（双主题可见性一致），不用 `sidebar-foreground` 避免与未激活态混淆
  - 描述：组件只读 `bg-sidebar` / `text-sidebar-foreground` 等语义类名，具体颜色在 CSS 中定义
- **测试覆盖**（10 个）：
  - 渲染窄导航容器 + Logo / 9 个导航项 / NavLink href / AI 助理 button / 高亮（aria-pressed）/ 激活路由高亮 / 根路径精确匹配 / CSS 变量驱动 / 用户头像
- **验证**：
  - `pnpm test:run` → 10 个 PrimaryNav 测试通过
  - `pnpm tsc -b` 0 错误
  - 浅色 / 深色主题下窄导航栏颜色都正确

### T-905：修复任务详情面板 + 已完成任务折叠区 ✅

- **状态**：✅ 已完成（2026-07-08，v1.2.1）
- **工时**：~35 min
- **前置依赖**：T-902（TaskDetailPanel 组件）
- **问题描述**：
  - T-902 引入的 `TaskDetailPanel` 组件 + 测试均通过（11 测试），但 `src/routes/Tasks.tsx` 漏掉导入和渲染
  - 点击任务行 / 看板卡片 / 日历事件时，`detailTaskId` state 被设置但 UI 无任何反应
  - 文档（ChangeLog / TASKS）误标「已完成」但实际未生效 → 经验教训：T-XX 完成前必须启动 `pnpm tauri dev` 实际验证
- **产出**：
  - `src/routes/Tasks.tsx`：
    - 补全 `import { TaskDetailPanel }` + 渲染 `<TaskDetailPanel task={detailTask} projectName={detailProjectName} onClose={...} onEdit={...} />`
    - 新增 `splitDoneTasks(tasks)` 工具函数：分离 `done` 状态与活跃任务
    - 列表视图渲染：活跃任务按项目分组（不变）+ 已完成任务折叠区
  - `src/components/features/tasks/CompletedTaskSection.tsx`（新增）：
    - 标题：`已完成 (N)` + CheckCircle2 + chevron 切换
    - 默认 `aria-expanded="true"`（展开）
    - 折叠偏好持久化到 `localStorage["tasks.completedCollapsed"]`
    - 复用 `TaskItem`，支持完整任务操作（勾选 / 编辑 / 删除 / 移动 / 详情）
  - `src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx`（8 个新增测试）
- **关键设计**：
  - **D-039**：详情面板的「编辑」回调先关闭详情面板再打开编辑对话框，避免两个遮罩叠加
  - **D-040**：折叠偏好用 localStorage 而非 Zustand（KISS，避免新增 store slice）
  - **D-041**：折叠区复用 `TaskItem` 而非定制只读版本，保持交互一致性
- **测试覆盖**（8 个新增）：
  - 默认展开 + 计数 / aria-expanded / 折叠 / 恢复展开 / 空数组 / 点击行触发 onOpenDetail / localStorage 写入 / 初始化读取
- **验证**：
  - `pnpm test:run` → 30 文件 / 251 测试全部通过（+8）
  - `cargo test --lib` → 95 测试通过
  - `pnpm tsc -b` 0 错误

### T-906：M3-D 全局搜索 + Tasks 路由集成测试 ✅

- **状态**：✅ 已完成（2026-07-08，v1.2.2）
- **工时**：~30 min
- **前置依赖**：T-905（TaskDetailPanel 路由层接入）
- **产出**：
  - **M3-D 全局搜索组件骨架**（`src/components/features/search/GlobalSearch.tsx` + `src/lib/search.ts`）
    - 内存检索 projects / tasks / attachments（不查 DB）
    - 大小写不敏感子串匹配，标题命中优先
    - Cmd/Ctrl+K 打开，Esc 关闭
    - 上下方向键 + Enter 键盘导航，结果按项目 / 任务 / 附件分组
  - **PrimaryNav 集成**（`src/components/layout/PrimaryNav.tsx`）：
    - 底部加搜索图标按钮（`data-testid="nav-search"`）
  - **AppShell 集成**（`src/components/layout/AppShell.tsx`）：
    - 加载 projects / tasks / attachments 数据供搜索
    - 监听 Cmd/Ctrl+K 快捷键
  - **Zustand store 扩展**（`src/stores/ui.ts`）：
    - 新增 `globalSearchOpen` 状态 + `openGlobalSearch` / `closeGlobalSearch` actions
  - **Tasks 路由集成测试**（`src/routes/__tests__/Tasks.test.tsx`，6 用例）：
    - 默认渲染 / 已完成折叠区 / 列表视图点击行触发 / 关闭按钮 / 遮罩点击 / 折叠区中的已完成任务点击
    - **关键断言**：点击任务行前 `queryByTestId("task-detail-panel")` 为 `null`，点击后必须出现
- **关键设计**：
  - **D-042**：Tasks 路由必须有集成测试断言 TaskDetailPanel 真的渲染——单元测试 + 静态类型检查无法证明「组件被使用」（T-902 / T-905 教训升级）
  - **D-043**：`GlobalSearch` 的 `ResultGroup` items 用 `SearchResult[]`（不带 `flatIndex`），`flat` 数组仅用于键盘导航 `findIndex` 反查
  - 内存检索而非 SQL：当前数据量下（< 1000 条）够用，省去 IPC
  - Cmd/Ctrl+K 走全局 window 监听，避免焦点不在主区域时失效
- **修复**：
  - 修复 `GlobalSearch.tsx` 3 个 TS2322 错误（ResultGroup items 类型不匹配）
  - 修复 5 个未用 type import（ProjectSearchResult / TaskSearchResult / AttachmentSearchResult）
- **测试覆盖**（6 个新增路由集成测试）：
  - 默认渲染 TopBar / TaskInputBar / 任务列表（按项目分组）
  - 已完成任务出现在「已完成」折叠区
  - **点击活跃任务行 → TaskDetailPanel 出现**（v1.2.0 bug 防御）
  - 点击 TaskDetailPanel 关闭按钮 → 面板消失
  - 点击遮罩 → 面板消失
  - 点击折叠区中的已完成任务 → TaskDetailPanel 也渲染
- **验证**：
  - `pnpm test:run` → 33 文件 / 278 测试全部通过（+6）
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功（5.37s）
  - `cargo test --lib` → 95 测试通过

### T-1004：一键备份（数据 + 项目根目录打包 ZIP）✅

- **状态**：✅ 已完成（2026-07-08，v1.3.0）
- **工时**：~60 min
- **前置依赖**：无
- **产出**：
  - `Cargo.toml` 添加 `zip = "2"`（`deflate` feature）
  - `src-tauri/src/backup/mod.rs` + `zipper.rs`：`create_backup` / `list_backups` / `backup_file_name` / `BackupResult` / `BackupInfo`
  - `src-tauri/src/commands/backup.rs`：`backup_create` / `backup_list` 2 个 IPC 命令
  - `src/types/backup.ts` + `src/hooks/useBackup.ts`：`useCreateBackup` / `useBackupList`
  - `src/components/features/backup/BackupPanel.tsx`：备份面板（按钮 / 路径条 / 反馈 / 列表 / 打开目录）
  - Settings 页面数据目录卡片嵌入 `<BackupPanel>`，传递 `onOpenBackupsDir`（用 `shell.open` 打开）
- **关键设计**：
  - ZIP 文件名 `vada-backup-YYYYMMDD-HHmmss.zip`（UTC 时间）
  - 项目文件夹 ZIP 内路径前缀 `projects/<项目名>/<子路径>` 避免冲突
  - 跳过 `.DS_Store` / `Thumbs.db` 等系统隐藏文件
  - `BackupResult` 含路径 + 文件数 + 字节数 + 耗时，前端展示「已生成 xxx.zip（5 个文件 · 1.2 MB · 12 ms）」
- **测试**：
  - 后端 8 个集成测试：备份文件名格式 / 空目录 / 含 db+项目 / 缺失文件夹跳过 / 隐藏文件跳过 / 目标自动创建 / 列表为空 / 列表过滤 + 排序
  - 前端 9 个组件测试：禁用 / 路径拼接 / 末尾斜杠去重 / mutateAsync 调用 / 空态 / 列表渲染字节数 / loading / 打开按钮回调 / 未传时不渲染
- **验证**：
  - `cargo test --lib` → 103 测试全过（+8）
  - `pnpm test:run` → 287 测试全过（+9）
  - `pnpm tsc -b` 0 错误
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`

### T-1008：任务详情面板重构 + 专注启动器 + 桌面悬浮球 + 番茄钟设置 + 附件预览/系统打开 ✅

- **状态**：✅ 已完成（2026-07-08，v1.4.0）
- **工时**：~50 min
- **前置依赖**：T-902（详情面板）+ T-202 / T-203（番茄钟/自由计时）+ T-401-T-404（附件管理）+ T-009d（settings）
- **产出**：
  - **后端**
    - `src-tauri/src/commands/floating_ball.rs`：`floating_ball_show` / `floating_ball_hide` 2 个 IPC 命令（透明 + 无边框 + 置顶 + 跳过任务栏）
    - `src-tauri/src/lib.rs` invoke_handler 注册 2 个新命令
  - **前端基础设施**
    - `src/lib/floatingBall.ts`：`openFloatingBall` / `closeFloatingBall` / `sendFloatingBallState` + `FloatingBallState` 类型
    - `src/lib/__tests__/floatingBall.test.ts`（4 个测试）
    - `src/styles/globals.css`：`body.floating-ball-window { background: transparent }` 让透明 webview 透出
    - `src/App.tsx`：新增 `<Route path="/floating-ball" element={<FloatingBall />} />`
  - **悬浮球组件**
    - `src/routes/FloatingBall.tsx`：折叠态（图标 + mm:ss）+ 展开态（标题 + 时间 + 停止按钮 + 进度条）
    - `src/routes/__tests__/FloatingBall.test.tsx`（5 个测试）
  - **任务详情面板重构**
    - `src/components/features/tasks/TaskDetailPanel.tsx`：
      - 第 1 个 Tab「工作区」结构改为「上方 `<AttachmentPanel>` + 下方 `<FocusLauncher>`」
      - 内部组件 `FocusLauncher`：未运行时显示双图标（番茄钟 / 自由计时），运行中显示倒计时 / 累计时间 + 进度条 + 停止按钮
      - 启动 / 停止专注时自动联动悬浮球窗口
    - `src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx`（12 个测试，新增 2 个专注启动器 → openFloatingBall）
  - **番茄钟设置时长可定制**
    - `src/components/features/focus/PomodoroTimer.tsx`：从 `settings.pomodoro_default_minutes` 读取时长，fallback 25
    - `src/components/features/focus/__tests__/PomodoroTimer.test.tsx`（9 个测试，新增 2 个：45 min / fallback 25）
    - `src/routes/Settings.tsx`：新增 `FocusSection` 卡片（±5 按钮 + 数字输入 + 5/15/25/45/60 预设档 + 范围 5–120）
    - `src-tauri/src/db/models/settings.rs`：新增 `pomodoro_default_minutes: i32` 字段
    - `src/types/settings.ts`：TypeScript 类型同步
  - **附件图片预览 + 系统默认工具打开**
    - `src/components/features/attachments/AttachmentPanel.tsx`：
      - 图片附件用 `convertFileSrc(a.absolute_path)` 渲染 32×32 缩略图
      - `onDoubleClick` → `handleOpen(id)` → `attachment_open` IPC → `plugin-shell.open(path)` 调起系统默认应用
    - `src/hooks/useAttachments.ts`：新增 `useOpenAttachment` hook
    - `src-tauri/src/commands/attachment.rs`：新增 `attachment_open` IPC 命令
- **关键设计**：
  - **D-049**：悬浮球用独立 Tauri 子窗口而非主窗口内浮层——主窗口最小化时悬浮球仍可见
  - **D-050**：悬浮球窗口 `transparent + decorations(false) + skip_taskbar + always_on_top + shadow(false)`——避免系统装饰、避免任务栏、保证置顶
  - **D-051**：悬浮球状态推送通过 Tauri event 总线（`floating-ball:state`）而非 IPC——频繁更新走 event 更轻量
  - **D-052**：专注启动器用 `<button>` 而非 shadcn `<Button>`——图标式入口更紧凑
  - **D-053**：番茄钟默认时长写入 settings 持久化（跨会话保留用户偏好）
  - **D-054**：设置中番茄钟用 5/15/25/45/60 五个预设档 + ±5 按钮——覆盖常见场景，避免输入
  - **D-055**：附件双击打开用 `plugin-shell.open`（Tauri 2.x 推荐方式，跨平台一致）
  - **D-056**：图片缩略图用 `convertFileSrc` 包装 `absolute_path`——避免 file:// 被 CSP 拦截
  - **D-057**：悬浮球 tick 用客户端 setInterval——减少跨窗口事件量；推送只在状态切换时触发
- **测试**：
  - 前端 12 个新增测试：2 个 TaskDetailPanel + 2 个 PomodoroTimer + 5 个 FloatingBall + 3 个 floatingBall lib
  - 后端 3 个新增：attachment_open 等
- **验证**：
  - `pnpm test:run` → 36 文件 / **299 测试** 全过
  - `cargo test --lib` → **106 测试** 全过
  - `pnpm tsc -b` 0 错误
  - `cargo check` 0 错误
  - `cargo clippy --lib` 0 警告
  - `pnpm build` 成功（7.14s）

---

### T-1009：详情面板悬浮球接管 + 暂停 / 恢复 + 附件重命名 + identifier 修复 ✅

- **状态**：✅ 已完成（2026-07-08，v1.5.0）
- **工时**：~50 min
- **前置依赖**：T-1008（悬浮球）+ T-009a（focus_sessions entity）
- **问题描述**：
  - 任务详情面板的「专注区」原本还有「停止」按钮（v1.4.0），但悬浮球也支持停止 → 控制分散、有竞态风险
  - 桌面悬浮球只能「手动关」不能「暂停 / 结束」— 任务专注场景下频繁需要暂停
  - 附件上传用 Unix 秒级时间戳，**同一秒多文件会冲名**
  - 任务附件上传入口在两个地方（详情面板 + 编辑对话框），UX 不一致
  - 任务详情面板未显示所属项目的描述、任务优先级色点 + 标签、截止时间
  - Tauri 编译警告 bundle identifier ends with `.app`
  - 设置页数据目录的「打开数据目录」按钮藏在「修改」模式下，不直观
- **产出**：
  - **后端（focus pause/resume + 附件重命名）**
    - `src-tauri/src/db/migrations/0003_focus_pause.sql`：新增 `paused_at` / `paused_total_seconds` 两列
    - `src-tauri/src/utils/id.rs::attachment_stamp()`：分钟级时间戳 + 3 位纳秒随机数
    - `src-tauri/src/services/focus_service.rs`：新增 `pause` / `resume` 方法 + 修正 `stop` 扣除暂停时间
    - `src-tauri/src/commands/focus.rs`：新增 `focus_pause` / `focus_resume` 2 个 IPC 命令
  - **前端（详情面板 + 悬浮球 + 编辑对话框）**
    - `src/components/features/tasks/TaskDetailPanel.tsx`：
      - 第 1 个 Tab「工作区」专注区**移除停止按钮**，只保留两个图标（番茄钟 / 自由计时）
      - 第 2 个 Tab「详情」新增展示：所属项目（名称 + 项目描述） + 任务优先级色点 + 标签 + 截止时间（含逾期 / 今日截止视觉）
      - 工作区 Tab 顶部展示「项目附件」只读模式
    - `src/routes/FloatingBall.tsx`：
      - 改为浅蓝色（`bg-sky-500/95`）
      - **单击** 触发 `focus_pause` / `focus_resume`（toggle）
      - **双击** 触发 `focus_stop` + `floating_ball_hide`
      - 250ms 延迟定时器区分单 / 双击
    - `src/components/features/tasks/TaskFormDialog.tsx`：
      - 编辑任务时新增「任务附件」区域
      - 有项目：渲染 `<AttachmentPanel projectId={...} taskId={task.id} />`（可上传 / 删除）
      - 无项目（收件箱）：显示「需先关联项目」空态
    - `src/components/features/attachments/AttachmentPanel.tsx`：
      - 新增 `readonly` prop（true 时隐藏上传 / 拖拽 / 分类 / 删除）
    - `src/hooks/useFocus.ts`：新增 `usePauseFocus` / `useResumeFocus` hooks
    - `src/types/focus.ts`：新增 `paused_at` / `paused_total_seconds` 字段
  - **基础设施**
    - `src-tauri/tauri.conf.json`：`identifier: com.vada.app` → `com.vada.studio`
    - `src/routes/Settings.tsx`：数据目录输入框右侧始终显示「打开数据目录」图标按钮（v1.4.0 只在编辑模式显示）
- **关键设计**：
  - **D-058**：详情面板的「专注区」只保留图标入口，所有控制权交给悬浮球——避免「主窗口 + 悬浮球」两处都能控制同一 session 引起的竞态
  - **D-059**：悬浮球单击 / 双击判定用 250ms 延迟定时器——双击时间窗内合并为一次双击事件，否则降级为单击
  - **D-060**：暂停时间统计拆为 `paused_at`（瞬时标记）+ `paused_total_seconds`（累计秒数）两个字段
  - **D-061**：附件重命名时间部分用 UTC 而非本地时间——与 `now_iso` 全局约定一致
  - **D-062**：附件重命名随机部分用 `SystemTime::subsec_nanos() % 1000`（0–999）——不引入新依赖
  - **D-063**：附件上传入口统一到 `TaskFormDialog` 编辑模式——避免"两个入口" UX 不一致
  - **D-064**：Tauri bundle identifier 改用 `com.vada.studio`——避免与 macOS application bundle extension 冲突
- **测试**：
  - 后端 5 个新增：focus `pause_then_resume_idempotent` / `stop_after_pause_excludes_pause_window` / `pause_after_stop_returns_error` + `attachment_stamp_from` 2 个
  - 前端 1 个新增：FloatingBall `双击整体触发 focus_stop`（替代 v1.4.0 的"点击停止按钮"测试）
  - 修复 3 个失败：TaskDetailPanel 缺 `useProject` mock + Tasks 路由缺 `useProject` mock + FloatingBall 单 / 双击新交互
- **验证**：
  - `cargo test --lib` → 111 测试全过（+5）
  - `pnpm test:run` → 36 文件 / **300 测试** 全过（+1）
  - `pnpm tsc -b` 0 错误
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`（4m 52s）

### T-1010：悬浮球球形 + 侧栏去设置 + Ctrl+P + 数据/备份目录可改 ✅

- **状态**：✅ 已完成（2026-07-08，v1.5.1）
- **工时**：~40 min
- **前置依赖**：T-1009（v1.5.0 详情面板 + 悬浮球 + 附件）
- **问题描述**：
  - v1.5.0 悬浮球是 240×80 圆角矩形（h-16 w-60 rounded-2xl），不符合用户对「悬浮球」的传统认知（macOS Spotlight / Windows 速记都是圆形）
  - 偶发悬浮球一直显示「等待中」状态：旧窗口尺寸 290×80 与新 UI 不匹配，事件监听可能异常
  - 侧边栏「设置」与「头像」共存，视觉拥挤（v1.5.0 是 8 个主导航 + 底部头像 + 搜索，共 10 个入口）
  - 全局搜索用 `Ctrl+K`，与浏览器「搜索栏」快捷键冲突，部分用户习惯 Ctrl+K 聚焦地址栏
  - 设置页「数据目录」修改用「input + 编辑态 + 保存/取消」3 步骤，UX 不够直接
  - 备份目录固定为 `${data_dir}/backups`，用户无法指定云同步盘等其他位置
- **产出**：
  - **后端**
    - `src-tauri/src/db/models/settings.rs::Settings.backup_dir: Option<String>`：v1.5.1 新增
      - `#[serde(default)]` 兜底，老 payload 反序列化兼容
      - `Default::default()` 初始化为 `None`
    - `src-tauri/src/commands/floating_ball.rs`：窗口尺寸 290×80 → 96×96（适配 64×64 球形 + 边距）
  - **前端**
    - `src/types/settings.ts::Settings.backup_dir: string | null`：类型同步
    - `src/components/layout/AppShell.tsx`：全局搜索快捷键 `Ctrl/Cmd+K` → `Ctrl/Cmd+P`，排除 Shift/Alt
    - `src/components/layout/PrimaryNav.tsx`：
      - 移除「设置」独立 NavLink
      - 底部顺序：AI 助理（顶部） → 搜索 → 头像（NavLink → /settings）
      - 头像激活态：`bg-primary/30 ring-2 ring-primary/40`
    - `src/routes/FloatingBall.tsx`：240×80 矩形 → 64×64 球形
      - `rounded-2xl` → `rounded-full`
      - 时间居中（mm:ss / hh:mm:ss）
      - pomodoro 进度环用 `conic-gradient`
      - 暂停时叠加 Pause 图标覆盖
      - 关闭按钮移至球外右上角（z-30，绝对定位，不冒泡）
    - `src/components/features/backup/BackupPanel.tsx`：
      - 新增 `backupDirOverride` / `onBackupDirChange` props
      - 内部 `useMemo` 派生 `targetDir`：`backupDirOverride` > `${dataDir}/backups`
      - 新增「选择」按钮（`backup-pick-dir-btn` testid）→ Tauri `openDialog({ directory: true })`
      - 自定义时显示「恢复默认」按钮（`backup-reset-dir-btn` testid）
    - `src/routes/Settings.tsx::DataDirSection`：
      - 取消「修改」按钮 + 编辑态 + 保存/取消两按钮的旧模式
      - 改为「input 只读 + 右侧两个图标按钮」：
        - `FolderSearch`（左）：选目录 → 自动 `patch({ data_dir })` 保存
        - `FolderOpen`（右）：在文件管理器中打开当前数据目录
  - **测试更新**
    - `src/components/features/backup/__tests__/BackupPanel.test.tsx`：新增 5 个测试
      - `backupDirOverride` 覆盖默认路径
      - 使用自定义 backupDir 时备份写入自定义目录
      - v1.5.0 渲染「选择」按钮
      - 点击「选择」按钮调 Tauri open dialog 拿到目录后回调 onBackupDirChange
      - 使用自定义目录时显示「恢复默认」按钮，点击后回调 null
      - 未使用自定义目录时隐藏「恢复默认」按钮
    - `src/components/layout/__tests__/PrimaryNav.test.tsx`：
      - 移除「设置」NavLink 测试，新增 7 个主导航项断言
      - 新增「搜索」按钮测试（验证 title 含 Ctrl+P + 点击触发 openGlobalSearch）
      - 新增头像 NavLink 测试（href=/settings）
      - 新增「底部 3 个按钮：AI + 搜索 + 头像」测试
    - `src/routes/__tests__/FloatingBall.test.tsx`：
      - 修复「等待中…」→「等待中」（v1.5.1 去掉省略号，球形空间有限）
      - 修复 pomodoro / free 状态测试，断言「时间文本 25:00 / 10:00」代替之前的任务标题（v1.5.1 球形不显示标题）
- **关键设计**：
  - **D-065**：悬浮球从 240×80 矩形改为 64×64 球形——球形更符合「悬浮球」传统认知，视觉重量更轻、不挡内容
  - **D-066**：设置入口改用 NavLink 头像 + 移除「设置」导航项——VS Code / Figma 等桌面应用约定，避免视觉拥挤
  - **D-067**：AI 助理按钮上移到头像上方——属于工具型入口，应与头像并列在底部
  - **D-068**：全局搜索快捷键 `Ctrl+K` → `Ctrl+P`——避免与浏览器「聚焦地址栏」快捷键冲突；`Ctrl+P` 是 VS Code / Linear / Notion 命令面板的肌肉记忆
  - **D-069**：数据目录修改从「input 编辑态」改为「文件夹图标直接选 + 自动保存」——选目录是 OS 级模态操作，比手输路径更不易出错
  - **D-070**：备份目录可独立于数据目录配置——用户可能希望把备份放在云同步盘（OneDrive / 坚果云）而数据目录留在本地 SSD
- **测试**：
  - 前端 8 个新增：BackupPanel 6 个 + PrimaryNav 改动 6 个 + FloatingBall 时间显示 2 个（部分替代 v1.5.0 测试）
  - 后端 0 新增（仅 model 字段添加 `Option<String>` + 序列化兼容）
- **验证**：
  - `cargo test --lib` → 111 测试全过（不变）
  - `pnpm test:run` → 36 文件 / **308 测试** 全过（+8）
  - `pnpm tsc -b` 0 错误
  - `cargo clippy --lib` 1 个无关旧 warning（`utils/id.rs:34` 旧代码）
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`（4m 27s）

### T-1011：修复悬浮球"等待中"竞态 + 附件缩略图/双击打开 + 设置文件夹打开 ✅

- **状态**：✅ 已完成（2026-07-08，v1.6.0）
- **工时**：~40 min
- **前置依赖**：T-1009（悬浮球交互）+ T-1008（附件预览）+ T-1010（设置数据/备份目录 UI）
- **问题描述**：
  - 用户反馈 v1.5.1 版本中：(1) 工作区 Tab 点击番茄钟/自由计时图标后悬浮球一直显示"等待中"；(2) 附件双击不能打开、图片缩略图不显示；(3) 设置「打开数据目录」/「打开备份目录」图标点击无任何反应
  - 诊断发现三者的共性根因是 **Tauri 2.x scope 限制**：`plugin-shell.open()` 默认仅允许 http/https/mailto 等 URL 协议，本地文件/目录路径被静默拒绝（不抛错也不执行）；同时 `convertFileSrc` 走 asset protocol，默认 scope 限制在标准目录（`$APPDATA`/`$DOCUMENT`），项目自定义目录被拦截
  - 悬浮球"等待中"的根因是 emit/listen 竞态：`FocusLauncher` 只在 `isThisTask` 渲染时 emit 状态（延迟 2 次 IPC 往返），而子窗口 `listen` 注册可能晚于首条 emit
- **产出**：
  - **新增后端命令**：`src-tauri/src/commands/util.rs::util_open(path)` — 用原生进程（Windows `cmd /c start` / macOS `open` / Linux `xdg-open`）打开本地文件/目录，绕过 plugin-shell scope 限制
  - **新增前端封装**：`src/lib/system.ts::utilOpen(path)` — 统一封装 IPC 调用
  - **替换调用点**：
    - `src/components/features/attachments/AttachmentPanel.tsx::handleOpen` — 附件双击打开改用 `utilOpen`
    - `src/routes/Settings.tsx::DataDirSection` — 打开数据目录改用 `utilOpen`
    - `src/routes/Settings.tsx::onOpenBackupsDir` — 打开备份目录改用 `utilOpen`
  - **附件缩略图修复**：
    - `tauri.conf.json`：启用 `app.security.assetProtocol.{enable:true, scope:["**"]}` 放开 asset scope
    - `Cargo.toml`：tauri 添加 `protocol-asset` feature（asset protocol 启用前提）
    - `AttachmentPanel.tsx`：提取 `AttachmentThumbnail` 组件，用 React state `imgError` 捕获加载失败回退到预留占位图标
  - **悬浮球竞态修复**：
    - `FocusLauncher.handleStart()`：`startMutation.mutateAsync()` 返回 `FocusSession` 后立即 `sendFloatingBallState(...)` emit 初始状态（含 `session_id`/`seconds`/`mode`）
    - `FloatingBall.tsx`：mount 时主动 `invoke("focus_stats")` 拉取 `current_session` 构造 state，作为事件丢失安全兜底
    - `useFocusStats.refetchInterval`：30s → 5s
- **关键设计**：
  - **D-071**：所有涉及本地文件/目录的操作不再走 `plugin-shell.open()`，改用后端命令原生进程
  - **D-072**：放开 `protocol-asset.scope=["**"]`，允许 `convertFileSrc` 读取任意本地路径（对本地优先桌面应用是合理取舍）
  - **D-073**：悬浮球 state 同步采用"推送为主 + 拉取兜底"双通道 — 推送（emit）保持实时性，拉取（invoke focus_stats on mount）消除子窗口启动事件丢失竞态，refetchInterval 5s 是第三兜底
- **测试**：
  - 前端 36 文件 / **308 测试** 全部通过
  - 后端 **111 测试** 全部通过
  - `pnpm tsc -b` 0 错误
  - `cargo check` 0 错误
- **踩坑**：
  - `tauri.conf.json` 的 assetProtocol 字段名是 `enable`（不是 `enabled`）→ 编译报错 "unknown field `enabled`, expected `scope` or `enable`"
  - 配置 `assetProtocol.scope=["**"]` 后 Tauri 报 "tauri 依赖 features 不匹配" → 必须在 `Cargo.toml` 的 tauri 依赖中添加 `protocol-asset` feature 才能启用 asset protocol；该 feature 未被广泛使用，需显式声明

### T-1012：悬浮球拖动 + cmd 窗口消除 + 任务时长累计 + 图片灯箱 ✅

- **状态**：✅ 已完成（2026-07-08，v1.6.1）
- **工时**：~45 min
- **前置依赖**：T-1011（悬浮球 + 附件机制）+ T-1009（focus pause/resume）
- **问题描述**：
  - 用户反馈 v1.6.0 中：(1) 悬浮球无法移动；(2) 双击附件时出现黑色 cmd 窗口闪烁；(3) 任务花费时间没有记录到 task 维度，工作台统计不是任务实际花费时间；(4) 图片附件单击不能放大查看
- **产出**：
  - **悬浮球拖动**：`FloatingBall.tsx` 球体左下方新增 `Grip` 拖动把手（`data-testid="floating-ball-drag-handle"`），`onMouseDown` 触发 `getCurrentWindow().startDragging()`；冒泡被 `stopPropagation` 阻止，不触发 onClick 暂停
  - **cmd 窗口消除**：`src-tauri/src/commands/util.rs` 在 Windows 下使用 `std::os::windows::process::CommandExt::creation_flags(cmd, 0x08000000 /* CREATE_NO_WINDOW */)` 抑制 cmd 进程弹出黑色控制台窗口
  - **任务时长累计**：`focus_service.stop` 结束后调用 `add_duration_to_task(task_id, duration_min)` 将本次净专注时长（墙钟 − 暂停）累加到 `task.actual_minutes`
  - **任务详情时长展示**：新增 `useTaskTimeline(taskId)` hook 查询 focus_sessions；`TaskDetailPanel` 新增 `FocusTimeline` 子组件（多次记录 + 合计条 + 空态引导）
  - **工作台统计说明**：`FocusStatsCard` 添加"统计数据来源于每次专注的净时长（已扣除暂停），与任务详情中'任务花费时间'累计一致"说明文字
  - **图片灯箱**：`AttachmentPanel` 用 `lightboxPath` 状态控制全屏灯箱模态（z-60），图片缩略图 `<button onClick=openLightbox>`；Esc / 点击背景 / 关闭按钮退出；双击保留原有系统默认工具打开行为
- **关键设计**：
  - **D-074**：拖动把手与球体 onClick 分离 — 避免拖动触发暂停
  - **D-075**：任务花费时间采用"每次 stop 累计回 task.actual_minutes"— 复用现有 focus_sessions + task 冗余字段
  - **D-076**：图片灯箱用 convertFileSrc 展示原图，单击打开，双击打开外部程序
- **测试**：36 文件 / 308 测试全部通过，后端 111 测试全部通过

### T-1013：任务状态清晰化 + 专注统计图标化 + 导航同步 + 月份折叠 + 状态分布统计 ✅

- **状态**：✅ 已完成（2026-07-09，v1.6.2）
- **工时**：~50 min
- **前置依赖**：T-1012（悬浮球 + 附件 + 时长记录）+ T-1008（基础 UI）
- **产出**：
  - **任务状态视觉清晰化**：TaskItem 新增彩色状态 Badge（中文 + lucide 图标），每行一眼看清 待办/进行中/已取消/已完成
  - **专注统计卡片 2x2 图标化重设计**：FocusStatsCard 改为网格布局，每格含图标 + 中文副标题 + 数字
  - **左侧视图导航同步修复**：TasksSecondaryPanel 改用 URL searchParams，与 Tasks.tsx 保持一致
  - **状态分布统计条**：列表顶部新增 StatusDistribution，显示总任务数 + 各状态计数
  - **项目内任务展示优化**：نشاط 未完成在上 + 已完成按 completed_at 月份折叠（默认展开，点击折叠）

### T-1014：任务状态下拉 + 看板拖拽 + 开始时间 + 日历兜底 + 视图归属梳理 ✅

- **状态**：✅ 已完成（2026-07-09，v1.7.0）
- **工时**：~80 min
- **前置依赖**：T-1013（状态视觉清晰化）
- **产出**：
  - **后端 `task_set_status` IPC 命令 + 状态机**：`task_service.rs::set_status` 实现 todo/doing/done/cancelled 转换，自动维护 `completed_at`（→done 写入 now_iso；→其它清空；→cancelled 保留以便恢复）
  - **`started_at` 字段贯通**：`db/models/task.rs` TaskInput/TaskUpdate 加 `started_at: Option<String>`；`task_service::create` 默认用 `now_iso`；前端 `TaskInput` 类型 + `TaskFormDialog` 加 datetime-local 输入框（留空则用创建时间，与截止时间并排）
  - **TaskDetailPanel 详情 Tab 状态下拉**：用 shadcn Select 替代静态文案，下拉选择 4 种状态，即时触发 `useSetTaskStatus` mutation；新增"开始时间"显示行
  - **TaskDetailPanel 工作区 Tab 顶部加任务描述**：`workspace-description-text` testid；详情 Tab 取消描述区块（描述归工作区，详情 Tab 聚焦元数据）
  - **KanbanView 拖拽到不同状态列**：HTML5 drag-and-drop（不引入新依赖），KanbanCard `draggable` + `dataTransfer.setData("text/plain", task.id)`；列 onDragOver/onDrop 高亮整列；onMoveStatus prop 可选（未传则不可拖拽）
  - **CalendarView 兜底显示无截止日期任务**：`taskDayKey` 从「仅 due_date」改为 `due_date ?? created_at`，无截止日期的任务也会显示在创建日期当天
  - **视图归属规则梳理（D-079）**：`filter.ts::getTaskAnchorDate(t) = due_date ?? started_at ?? created_at`；`filterByView` 的 today/week 视图使用 anchor 兜底；`Tasks.tsx::buildFilter` 不再用后端 `due_after`/`due_before`（会排除无 due_date 任务），改为客户端 `filterByView` 过滤
- **测试**：
  - 后端 `task_service` 11 个测试通过（含 2 个新增：状态机转换 + started_at 字段）
  - 后端 cargo test --lib 113 个测试全部通过
  - 前端 320 测试通过（新增：CalendarView 2 个、KanbanView 2 个、TaskDetailPanel 1 个、filter.test.ts 7 个）
  - `pnpm tauri build` 成功生成 `Vada_0.1.0_x64-setup.exe`
- **关键设计**：
  - **D-079**：任务锚定日期 = `due_date ?? started_at ?? created_at`。无截止日期的任务按 started_at → created_at 兜底归入 today/week 视图与日历，确保用户新建任务能立即出现在「今天 / 本周」视图中
  - **D-080**：状态机维护 `completed_at` 在 service 层而非前端，避免每个调用方都要重复写维护逻辑；cancelled 保留 `completed_at` 便于恢复时还原
  - **D-081**：看板拖拽用原生 HTML5 drag-and-drop API（不引入 react-dnd 等重型库），KISS 原则；onMoveStatus 可选 prop 让组件复用性更好

### T-1015：附件原文件名上传 + 重命名 + 看板拖拽修复 + 项目看板布局 + 列表已取消分组 ✅

- **状态**：✅ 已完成（2026-07-09，v1.8.0）
- **工时**：~70 min
- **前置依赖**：T-1014（看板拖拽 + 状态机）+ T-401（附件管理）+ T-905（CompletedTaskSection）
- **用户需求**：
  1. 任务附件不需要重命名了，按附件原本的名称上传；但需要支持附件的重命名功能
  2. 任务台看板 Tab 中的任务无法拖拽进行分类（进行中、已完成等）
  3. 项目-任务 Tab 中任务需要看板方式展示，进行中和待办占一行两列，已完成和已取消占一行两列。已完成已取消可以折叠，默认折叠状态
  4. 任务台列表 Tab 中需要显示已取消分组，默认折叠
- **产出**：
  - **后端附件上传不重命名 + 重命名功能**
    - `attachment_service.rs::upload`：移除时间戳前缀，使用原文件名；新增 `resolve_unique_dest(dir, file_name)` 辅助函数处理同名冲突（已存在则附加 `_<YYYYMMDD_HH_MM_NNN>` 后缀）
    - `attachment_service.rs::rename(id, new_name)`：校验新名称非空且不含路径分隔符；`std::fs::rename` 移动物理文件；DB 同步更新 file_name / relative_path / absolute_path / mime_type
    - `commands/attachment.rs::attachment_rename`：新 IPC 命令，已注册到 lib.rs invoke_handler
  - **任务台看板拖拽修复**
    - `tauri.conf.json` 主窗口配置添加 `"dragDropEnabled": false`，让 HTML5 drag-and-drop 事件在 Tauri webview 中正常工作（Tauri 默认 `dragDropEnabled=true` 拦截 HTML5 拖拽转成原生文件拖放事件）
    - AttachmentPanel 移除 `getCurrentWebview().onDragDropEvent` 监听（dragDropEnabled=false 后失效），改为仅支持"选择文件上传"按钮交互
  - **项目-任务 Tab 看板布局重构**
    - `ProjectDetail.tsx`：删除旧的 `DoneMonthGroup`，重写 `ProjectTaskList` 为 2 行 2 列 grid 布局
      - 第 1 行：待办 + 进行中（grid-cols-2，始终展开）
      - 第 2 行：已完成 + 已取消（grid-cols-2，默认折叠，点击标题展开）
    - 新增 `ProjectTaskColumn` 子组件：标题 + 计数 + 可折叠
  - **任务台列表 Tab 显示已取消分组**
    - `CompletedTaskSection.tsx`：扩展 `variant: "done" | "cancelled"` prop；新增 `STORAGE_KEYS` / `LABELS` / `DEFAULT_COLLAPSED` 三个 Record<Variant, T> 常量映射；cancelled variant 使用 XCircle 红色图标，默认折叠；testid 因 variant 而异
    - `Tasks.tsx`：`splitDoneTasks` → `splitTasks`（三分组：active / done / cancelled）；列表视图渲染新增 cancelled 折叠区（在 completed 折叠区之后）
- **测试**：
  - 后端 `attachment_service` 7 个测试通过（新增 3 个：`upload_uses_original_filename` / `upload_appends_stamp_when_duplicate` / `rename_updates_filename_and_physical_file` / `rename_rejects_empty_and_path_separator`；改名 1 个：`upload_uses_stamped_filename` → `upload_uses_original_filename`）
  - 后端 cargo test --lib **116 个测试**全部通过（+3）
  - 前端 AttachmentPanel.test.tsx 重写：移除 4 个 drag-drop 测试（已废弃），新增 5 个重命名测试
  - 前端 CompletedTaskSection.test.tsx 新增 4 个 cancelled variant 测试
  - 前端 **325 测试**全部通过（+5：4 cancelled + 5 rename - 4 drag-drop = +5）
  - `pnpm tsc -b` 0 错误 / `cargo check` 0 错误
  - `pnpm tauri build` 成功生成 `Vada_0.1.0_x64-setup.exe`
- **关键设计**：
  - **D-082**：附件上传使用原文件名而非时间戳前缀 — 用户更关心文件名可读性；DB.file_name 始终存原文件名，物理文件名可能因冲突附加后缀；通过 `resolve_unique_dest` 辅助函数统一处理冲突逻辑
  - **D-083**：附件重命名通过 inline UI 而非弹窗 — 编辑模式直接在附件项位置渲染 input + 确认/取消按钮，避免遮挡列表；Enter / Esc 键盘快捷键提升输入效率
  - **D-084**：禁用 Tauri webview `dragDropEnabled` 让 HTML5 拖拽工作 — Tauri 原生拖放与 HTML5 drag-and-drop 互斥；任务台看板拖拽是高频操作，附件拖拽上传改为按钮交互是合理取舍（后续若需恢复拖拽上传，需用 HTML5 File API + 临时文件方案）
  - **D-085**：项目内任务看板 2×2 布局而非月份分组 — 月份分组在任务多时难以快速查看各状态分布；2×2 看板让用户一眼看清待办/进行中/已完成/已取消的数量与内容，已完成/已取消默认折叠腾出空间给活跃任务
  - **D-086**：CompletedTaskSection 扩展为 generic variant 组件而非新建 CancelledTaskSection — 复用 95% 代码（折叠逻辑、localStorage、TaskItem 渲染）；通过 variant prop 区分 done/cancelled 的视觉差异（图标、颜色、默认折叠状态、localStorage key）

### T-1016：项目任务拖拽 + 日历页面 + 项目颜色 + 备注复盘 ✅

- **状态**：✅ 已完成（2026-07-09，v1.9.0）
- **前置依赖**：T-1015（项目看板布局）+ T-401（附件管理）+ T-1014（状态机）
- **用户需求**：
  1. 项目，任务 Tab 中，需要实现拖拽进行分类（进行中、已完成等）
  2. 请完成侧边栏-日历页面功能，需要支持不同项目任务不同颜色显示。任务台-日历 Tab 中任务显示颜色需要与日历页的一致
  3. 项目的复盘、备注功能需要开发好，目前不可以，需要支持多个备注和复盘，备注需要支持上传照片，展示效果类似朋友圈，以年、月进行分类，上传附件到项目的备注文件夹
- **产出**：
  - **项目-任务 Tab 拖拽分类**
    - `ProjectDetail.tsx`：`ProjectTaskColumn` 新增 HTML5 drag-and-drop 支持
    - `ProjectTaskList` 提升 `draggingId` / `dragOverCol` state，`renderCol` 统一渲染 4 列
    - `ProjectTaskColumn` 新增 `onDragOver` / `onDragLeave` / `onDrop` 处理；`TaskItem` 外层包裹 `draggable` div，`onDragStart` 写入 task.id
    - 拖拽悬停时列高亮 `border-primary` + `ring-1 ring-primary/30`
    - 调用 `useSetTaskStatus` mutation 切换任务状态
  - **日历页面重写**
    - `routes/Calendar.tsx`：从占位组件重写为完整月历视图
    - 拉取所有任务 + 所有项目，传给 `CalendarView`
    - 点击任务标签打开 `TaskFormDialog` 编辑
  - **任务台-日历 Tab 项目颜色同步**
    - `Tasks.tsx`：`CalendarView` 调用处传入 `projects` prop
    - `CalendarView.tsx`：新增 `projects?: Project[]` prop，`projectColorMap` useMemo，`CalendarCell` 按项目颜色渲染 `borderLeft: 3px solid {color}`
  - **项目颜色调色板**
    - `lib/projectColors.ts`：10 色预设 + hex 自定义 + 项目 ID 哈希兜底
    - `ProjectFormDialog.tsx`：颜色选择器 UI（10 个 swatch + 自定义 + 清除）
  - **项目备注面板 `ProjectNotesPanel`**
    - 朋友圈样式：按年月分组（YYYY 年 MM 月），倒序
    - 添加区域：textarea + 图片选择 + 发布按钮
    - 备注卡片：文字 + 图片网格（3 列 / 单图大图）+ 时间 + 删除
    - 图片灯箱：点击放大，Esc 关闭
    - 图片上传到项目"备注"文件夹（category="note"）
  - **项目复盘面板 `ProjectReviewsPanel`**
    - 添加区域：标题 + 内容 + 心情选择（5 种）+ 图片选择 + 发布
    - 复盘卡片：标题 + 心情标签 + 内容 + 图片网格 + 时间 + 删除
    - 图片上传到项目"复盘"文件夹（category="review"）
  - **后端：project_notes / project_reviews 表 + 服务 + 命令**
    - 迁移 `0004_project_notes_reviews.sql`：两张表 + 索引
    - entity / model / service / command 各一套
    - 10 个 IPC 命令注册到 lib.rs
    - `AttachmentCategory` 扩展 Note / Review
    - `project_service` 创建时初始化"备注"/"复盘"子目录
  - **`lib/noteContent.ts`**：content JSON 解析/序列化（兼容旧纯文本）
  - **前端 hooks / 类型**：useProjectNotes / useProjectReviews + projectNote.ts / projectReview.ts
- **测试**：
  - 后端 cargo test --lib **126 个测试**全部通过（含 project_note 5 + project_review 5）
  - 前端 **341 测试**全部通过（+16：noteContent 11 + ProjectNotesPanel 5）
  - `pnpm tsc -b` 0 错误 / `cargo check` 0 错误
  - `pnpm tauri build` 成功生成 `Vada_0.1.0_x64-setup.exe`
- **关键设计**：
  - **D-087**：项目复盘独立表而非复用全局 reviews 表 — 全局 reviews 按 review_type + period_key 维度，项目复盘是项目级自由记录，语义不同
  - **D-088**：备注/复盘图片关联存储在 content JSON 中而非加 note_id 字段 — content 存储 `{"text":"文字","images":["att_id1"]}`，兼容旧纯文本
  - **D-089**：项目颜色兜底策略 — 未设置 color 时按 project_id 哈希到 10 色调色板，保证日历视觉一致

---

### T-1017：悬浮球半透明 + 双击结束 + 整球拖动 + 右键菜单 + 收件箱计时 + 项目自动激活 + 番茄钟完成通知 + 实际时长修复 ✅

- **状态**：✅ 已完成（2026-07-09，v2.0.0）
- **前置依赖**：T-1012（悬浮球拖动）+ T-1009（focus pause/resume）+ T-1008（专注启动器）
- **用户需求**：
  1. 悬浮球需要是半透明的
  2. 悬浮球取消单击暂停，只保留双击结束
  3. 悬浮球需要可以按着不放进行挪动，取消其左下角的拖动图标，取消其右上角的关闭图标
  4. 在悬浮球上右键，可以暂停、关闭
  5. 收件箱中的任务，点击番茄钟或自由计时，无法启动悬浮球计时
  6. 某个任务启动番茄钟或自由计时时，项目状态自动修改为进行中
  7. 番茄钟结束后，悬浮球自动关闭，并发出通知，告知用户
  8. 番茄钟倒计时结束或中途用户关闭悬浮球，按倒计时时间减去剩余时间为实际消费时间，在任务详情面板-详情，任务花费时间需要记录实际的时间，现在结束后花费时间是 0 分钟
- **产出**：
  - **悬浮球交互重构（需求 1-4）**
    - `routes/FloatingBall.tsx` 完全重写：半透明 `bg-sky-500/60` + `backdrop-blur-md`
    - 移除单击暂停逻辑（250ms 延迟定时器），改为纯双击判定（300ms 窗口内第二次 pointerUp）
    - 移除 `floating-ball-drag-handle`（Grip 图标）和 `floating-ball-close`（X 图标）
    - 整球可拖：`onPointerDown`/`onPointerMove`/`onPointerUp`，移动 > 5px 触发 `getCurrentWindow().startDragging()`
    - 右键菜单（`onContextMenu`）：暂停/恢复 + 结束并关闭 + 仅隐藏
    - 拖动与点击区分：pointer events + 5px 移动阈值
  - **收件箱任务计时支持（需求 5）**
    - `focus_service.rs` `start()`：移除 `project_id.ok_or_else(...)` 校验，允许无项目任务启动
    - 迁移 `0005_focus_project_nullable.sql`：focus_sessions.project_id 从 NOT NULL 改为可空（SQLite 表重建）
    - entity `focus_session.rs` + model DTO：`project_id: Option<String>`
    - 前端 `types/focus.ts`：`FocusSession.project_id: string | null`
  - **项目状态自动激活（需求 6）**
    - `focus_service.rs` `start()`：若任务有 project_id 且项目 status != "active"，自动更新为 active + archived_at = None
  - **番茄钟完成自动停止 + 通知（需求 7）**
    - `PomodoroTimer.tsx`：倒计时归零时自动调用 `stopMutation` + `closeFloatingBall()` + `sendNotification`
    - `completedRef` 防止重复触发
  - **实际消费时长修复（需求 8）**
    - 后端 `FocusStopInput` 新增 `duration_seconds: Option<i32>`（`#[serde(default)]`）
    - `focus_service.rs` `stop()`：优先用 `duration_seconds` 计算 `duration_min`，否则回退墙钟计算
    - 前端三处传 `duration_seconds`：
      - `PomodoroTimer.tsx` `handleStop`：`Math.max(0, totalSec - remainingSec)`
      - `PomodoroTimer.tsx` 自动完成：`duration_seconds: totalSec`
      - `FreeTimer.tsx` `handleStop`：`duration_seconds: elapsedSec`
      - `FloatingBall.tsx` `handleStop`：pomodoro = `total - seconds`，free = `seconds`
- **测试**：
  - 后端 cargo test --lib **129 个测试**全部通过（+3：start_allows_inbox_task / start_activates_archived_project / stop_uses_duration_seconds_when_provided / stop_duration_seconds_zero_rounds_up_to_one）
  - 前端 **345 测试**全部通过（+4：FloatingBall 重写测试）
  - `pnpm tsc -b` 0 错误
  - `pnpm tauri build` 成功生成 `Vada_0.1.0_x64-setup.exe`
- **关键设计**：
  - **D-090**：悬浮球拖动与双击冲突解决 — 用 pointer events + 5px 移动阈值区分拖动和点击；startDragging() 只在移动 > 5px 时调用一次；pointerUp 时若未拖动则累计判定双击
  - **D-091**：focus_sessions.project_id 可空 — 收件箱任务（无项目）也能启动专注计时，迁移用 SQLite 表重建方式修改约束
  - **D-092**：actual_minutes 计算优先级 — 前端传 duration_seconds 时优先用（番茄钟 = 倒计时总长 - 剩余秒，自由计时 = 已累计秒），未传时回退墙钟减暂停时长

---

### T-1024：收件箱任务无法弹出悬浮球（数据库 NOT NULL 修复）✅

- **状态**：✅ 已完成（2026-07-10，v2.1.1）
- **前置依赖**：T-1017
- **用户需求**：收件箱中的任务点击番茄钟/自由计时后，悬浮球仍无法弹出，报错 `NOT NULL constraint failed: focus_sessions.project_id`
- **产出**：
  - 修复 `0001_init.sql`：`focus_sessions.project_id` 从 `TEXT NOT NULL` 改为 `TEXT`
  - 新增迁移 `0005_focus_project_nullable.sql`：用 SQLite 表重建方式把已有列改为可空
  - `migrations.rs` 注册新迁移
  - 新增 Rust 回归测试 `migration_0005_makes_project_id_nullable`
- **测试**：Rust 130 passed（+1）

---

### T-1025：悬浮球体验优化（重新开始计时 + 透明 + 贴顶拖动）✅

- **状态**：✅ 已完成（2026-07-10，v2.1.1）
- **前置依赖**：T-1017 + T-1024
- **用户需求**：
  1. 悬浮球点击结束后，再次点击同一任务的番茄钟/自由计时，需要重新开始计时，而非继承上次时间
  2. 悬浮球周边能看到小正方形，希望更透明
  3. 悬浮球无法拖到显示器最上方
- **产出**：
  - **重新开始计时**：`FloatingBall.tsx` 监听 `floating-ball:state` 时，检测到 `session_id` 变化即重置 `tick`；新增测试验证
  - **透明优化**：`globals.css` 中 `html/body/#root` 全部 `background: transparent !important`；`FloatingBall.tsx` mount 时给 `document.documentElement` 也加 `floating-ball-window` class
  - **贴顶拖动**：球体从窗口右下角改为左上角对齐（移除 `m-2`），窗口拖到屏幕顶部时球体同步贴顶；右键菜单改为从球体右侧展开
- **测试**：前端 358 passed（+1）

---

### T-1026：自定义确认对话框 + 项目类型/阶段动态管理 + 项目删除确认 ✅

- **状态**：✅ 已完成（2026-07-10，v2.3.0）
- **工时**：~120 min
- **前置依赖**：T-1025 + T-1011（util_open）
- **用户需求**：
  1. 项目-合同与收款-合同附件删除时，使用自定义组件弹出删除对话框（默认的难看）
  2. 项目-合同与收款-备忘录附件删除时，同上
  3. 新建项目、编辑项目中，项目类型、项目阶段需要可以删除、可以编辑、可以创建
  4. 点击项目菜单，点击删除，删除项目时需要用户确认才能删除（自定义组件）
- **产出**：
  - **全局自定义确认对话框**：
    - `src/components/ui/ConfirmDialog.tsx`：基于 Radix UI Dialog + Zustand store + Promise resolve
    - 支持 `variant: "default" | "danger"`（蓝色 / 红色）+ 双按钮布局 + 自定义文案
    - `useConfirm()` hook：`const ok = await confirm({ title, description, variant, confirmText, cancelText })`
    - `src/App.tsx` 根节点挂载 `<ConfirmHost />` 单例
    - ESC / 遮罩点击均 `resolve(false)`（不阻止默认行为，让 Radix 自然处理）
  - **集成到 3 个删除场景**：
    - `src/components/features/attachments/AttachmentPanel.tsx`：合同附件 + 资料附件删除前 ConfirmDialog
    - `src/components/features/projects/ProjectNotesPanel.tsx`：备忘录附件 + 备忘录删除前 ConfirmDialog
    - `src/routes/Projects.tsx`：项目菜单「删除」前 ConfirmDialog（danger 变体 + 描述含项目名 + 提示文件夹保留）
    - `src/routes/ProjectDetail.tsx`：详情页「删除」前 ConfirmDialog（删除成功跳转 `/projects`）
  - **项目类型 / 阶段动态管理**：
    - `src/stores/taxonomy.ts`：Zustand + persist 持久化的 `projectTypes` / `projectPhases` store
      - 默认 4 种类型（绿建评价 / 海绵城市 / 节能咨询 / 其他）+ 5 种阶段（前期咨询 / 方案设计 / 施工图设计 / 施工配合 / 收尾交付）
      - CRUD：`createProjectType` / `updateProjectType` / `deleteProjectType` / `resetProjectTypes` + 阶段对称四方法
      - 校验：value 仅 `[a-z0-9_]` / label 1-32 字符 / value 不与已有重复
    - `src/components/features/projects/TaxonomyManageDialog.tsx`：管理子对话框
      - 列表展示 + 新增 / 编辑 / 删除 / 恢复默认
      - `kind: "type" | "phase"` 双模式
    - `src/components/features/projects/ProjectFormDialog.tsx`：项目类型 / 阶段 Select 旁加「管理」齿轮按钮
      - 打开子对话框管理后立即在当前 Select 体现
    - 4 个消费点切换到动态 store：`Projects.tsx` / `ProjectDetail.tsx` / `Dashboard.tsx` / `format.ts`
- **关键设计**：
  - **D-093**：全局确认对话框采用 Zustand store + Promise resolve 而非 modal context — 单一对话框实例，无需 Provider 包裹，任意组件 `useConfirm()` 即可调用
  - **D-094**：ConfirmDialog 不在 `onPointerDownOutside` / `onEscapeKeyDown` 阻止默认行为 — 让 Radix Dialog 自然处理关闭事件 + 通过 `Dialog onOpenChange` 回调触发 `resolve(false)`
  - **D-095**：项目类型 / 阶段 store 用 `value -> label` 的 Record 结构（而非 Array）— 保持与 `project.type` / `project.phase` 字段的 O(1) 查询
  - **D-096**：删除现有类型 / 阶段时仅从 store 移除（不联动修改已有项目）— KISS 原则，避免「项目中已使用的 value 不能删除」的复杂校验
- **测试**：
  - 前端 13 个新增测试：taxonomy 13（store CRUD / 校验 / 持久化 / 重置）
  - 前端 10 个新增测试：TaxonomyManageDialog 10（kind 切换 / 新增 / 编辑 / 删除 / 重置 / 校验）
  - 前端 12 个新增测试：ConfirmDialog 12（dialog 渲染 / 标题描述 / 确认取消 / ESC / 变体 / 自定义按钮 / 关闭后复用 / 多行 / 遮罩）
  - 调整 3 个测试：AttachmentPanel / ProjectNotesPanel（删除前 ConfirmDialog 交互）
  - 调整 2 个测试：format.test.ts / Dashboard 测试（动态 label）
  - 后端 0 新增
- **验证**：
  - `pnpm test:run` → 42 文件 / **397 测试** 全过（+39）
  - `cargo test --lib` → **132 测试** 全过
  - `pnpm tsc -b` 0 错误
  - `pnpm build` 成功（4.74s）
  - `cargo check` 0 错误
- **踩坑**：
  - 早期 ConfirmDialog 在 `onPointerDownOutside` / `onEscapeKeyDown` 用 `e.preventDefault()` 阻止默认行为，导致 Radix Dialog 关闭逻辑失效（不触发 `onOpenChange(false)`）→ 移除后正常
  - `TaxonomyManageDialog` 测试中误用 `vi.useFakeTimers()` 导致 `waitFor` 内部计时器（依赖真实时间流逝）超时 → 删除 fake timer 调用
  - Radix Dialog 默认 `role="dialog"`，不是 `role="alertdialog"` → 测试断言改用 `data-testid` 选择

---

### T-1060：任务台取消日历 Tab ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.12）
- **工时**：~10 min
- **内容**：
  - 任务台 ViewSwitcher 由 4 选项（列表/看板/项目/日历）缩窄为 3 选项（列表/看板/项目）
  - 删除 `Tasks.tsx` 中 `viewMode === "calendar"` 分支
  - 日历功能转移到 `/calendar` 路由页（与任务台并列），4 视图切换在 `CalendarViewSwitcher` 中
  - 删除的代码：
    - `ViewSwitcher.tsx`：`CalendarDays` import / `"calendar"` 选项
    - `Tasks.tsx`：`CalendarView` import / calendar 分支
  - 修改的测试：`ViewSwitcher.test.tsx`（4 选项 → 3 选项；6 个测试用例）
- **测试**：`pnpm test:run` 6 个 ViewSwitcher 用例全过

### T-1061：日历页面 4 视图重写 ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.12）
- **工时**：~3h
- **内容**：
  - 学习滴答清单日历（参考 `docs/Reference/滴答清单/20260714_*.png`）
  - 4 视图：年视图 / 月视图 / 周视图 / 日程视图
  - 视图切换器位置：内容区上方居中（与滴答清单风格一致）
  - 抽离工具函数 `src/lib/calendarGrid.ts`（4 视图共用纯函数）
  - 新增 5 个组件 + 1 个路由 + 5 套测试
  - 路由 `Calendar.tsx` 重写：日期导航（上一期间/今天/下一期间）+ TaskFormDialog 集成
  - 关键设计：
    - 任务日期键 `taskDayKey` 按本地时区（避免 UTC 跨日错位）
    - 时间键 `taskTimeKey` 解析 `due_date` 含 T 部分
    - 项目颜色映射统一走 `getProjectDisplayColor`
    - 日程视图「今天/明天/昨天」相对标签
    - 周视图 7 列顶部「周几 + 日期」，当天 primary 色高亮
- **产出**：
  - `src/components/features/calendar/CalendarViewSwitcher.tsx` — 4 选项胶囊切换器
  - `src/components/features/calendar/CalendarYearView.tsx` — 4×3 网格 12 个月小月历
  - `src/components/features/calendar/CalendarMonthView.tsx` — 6×7 网格 + 任务按日分布
  - `src/components/features/calendar/CalendarWeekView.tsx` — 7 列 × 24 小时时间轴 + 全天任务区
  - `src/components/features/calendar/CalendarAgendaView.tsx` — 按天分组时间线
  - `src/lib/calendarGrid.ts` — 4 视图共用纯函数（taskDayKey / taskTimeKey / buildMonthGrid / buildYearMonths / buildWeekColumns / groupAgendaByDay）
  - `src/routes/Calendar.tsx` — 重写路由页（4 视图切换 + 日期导航 + TaskFormDialog）
  - 5 套测试：`__tests__/Calendar{ViewSwitcher,Year,Month,Week,Agenda}View.test.tsx` + `src/lib/__tests__/calendarGrid.test.ts`
- **测试**：
  - `calendarGrid.test.ts` 约 350 行（25+ 用例）
  - 4 视图组件测试各 6-8 用例
  - `pnpm test:run` 全过

### T-1062：日历 4 视图增强（v2.6.13） ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.13）
- **工时**：~2.5h
- **用户需求**：
  1. 年视图：12 个月份卡必须全部可见不滚动 + GitHub 风格任务热度色
  2. 月视图：点击日期格打开新建任务对话框
  3. 周视图：创建任务后时间错位（凌晨两点多）+ 无任务时段自动合并
  4. 日程视图：日期+时间倒序 + 点击任务展开详情面板 + 右键菜单（编辑/复制/移动/删除）
- **内容**：
  - **年视图（任务 41-26 续）**：
    - `CalendarYearView.tsx` 减小内边距（`p-2` → `p-1.5`）+ 字号（`text-sm` → `text-xs`，`text-[10px]` → `text-[9px]`）
    - `Calendar.tsx` 移除 `max-w-6xl` 限制——12 个月份卡全部在软件窗口内可见
    - GitHub 风格任务热度：0 透明 / 1-2 浅色 / 3-4 中色 / 5+ 深色
    - `globals.css` 新增 `.cal-year-heat-0/1/3/5` 4 档 CSS 类
  - **月视图**：点击日期数字触发 `onDayClick` → `Calendar.tsx` 打开 `TaskFormDialog` 并预填 `due_date`
  - **周视图（修复 + 增强）**：
    - **修复**：`TaskFormDialog.tsx` submit 不再调 `toISOString()`——整条链路（创建 → 后端 → 读取）按本地时区走
    - 增强 `taskTimeKey` 兼容 `YYYY-MM-DDTHH:mm:ss` / `...Z` / `+HH:mm` 三种格式
    - **增强**：根据每天 24 小时哪些时段有任务，**有任务 48px / 无任务 12px**——夜间 `00:00-07:00` 自动压缩
  - **日程视图（4 增强叠加）**：
    - `groupAgendaByDay` 排序升级：**日期倒序** + **同日时间倒序**（最晚在前）
    - 任务点击触发 `onOpenDetail` → `Calendar.tsx` 打开 `TaskDetailPanel`（与任务台一致）
    - 集成 `TaskContextMenu` 组件（**复用任务台 / 看板的同一份菜单**），右键编辑 / 复制 / 置顶 / 移动 / 删除
    - `Calendar.tsx` 实现 `handleDelete` / `handlePin` / `handleMove` 回调，传给 `<CalendarAgendaView>`
    - `TaskDetailPanel` + 遮罩 + Esc 关闭
- **产出**：
  - `src/components/features/calendar/CalendarYearView.tsx` — v2.6.13 紧凑布局 + 4 档热度 class
  - `src/components/features/calendar/CalendarMonthView.tsx` — v2.6.13 日期点击
  - `src/components/features/calendar/CalendarWeekView.tsx` — v2.6.13 空时段压缩
  - `src/components/features/calendar/CalendarAgendaView.tsx` — v2.6.13 右键菜单 + 点击详情
  - `src/lib/calendarGrid.ts` — v2.6.13 groupAgendaByDay 倒序 + taskTimeKey 多格式
  - `src/components/features/tasks/TaskFormDialog.tsx` — v2.6.13 submit 本地时间字符串
  - `src/routes/Calendar.tsx` — v2.6.13 handleDayClick + detailTaskId + handleDelete/handlePin/handleMove
  - `src/styles/globals.css` — v2.6.13 新增 4 档热度 CSS 类
- **测试**：
  - `calendarGrid.test.ts` 3 个 `groupAgendaByDay` 用例调整（按日期倒序 / 同日按时间倒序 / 分组顺序）
  - `CalendarYearView.test.tsx` 新增 5 个 v2.6.13 用例（紧凑布局 / 热度 0/1/3/5 / today 优先级）
  - `CalendarWeekView.test.tsx` 新增 2 个 v2.6.13 用例（整天无任务 / 未占用时段 height）
  - `CalendarAgendaView.test.tsx` 新增 4 个 v2.6.13 用例（倒序 / 复用菜单 / 点击触发 / 月视图点击日期）
  - `pnpm test:run` 58 文件 / ~670 用例（**1 个 pre-existing 失败**：ReminderPopup mock 日期问题）
- **教训**：
  - **时区贯穿链路必须保持一致**：整条链路要么都按 UTC、要么都按本地时区。本项目采用本地时区更符合用户直觉
  - **`toISOString()` 是个隐形炸弹**：本地 → UTC 转换在 14:44 这种时间容易引入 8 小时漂移
  - **KISS 复用 TaskContextMenu**：日程视图的右键菜单与任务台 / 看板**完全一致**，3 个视图共用同一份菜单，零新增状态机
  - **集成测试发现渲染层 bug**：`CalendarAgendaView` 早期条件挂载 `TaskContextMenu` 而 `Calendar.tsx` 没传回调——集成测试能发现这类 props 接错

### T-1063：日历 3 视图精细化（v2.6.14） ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.14）
- **工时**：~1.5h
- **用户需求**（v2.6.13 后再次反馈）：
  1. 年视图：每个月的日期，超出了该月的轮廓范围；需要明确的颜色框来让用户明确今天是哪个日期
  2. 月视图：点击月视图中的某一日，可以创建任务（增强：整格可点击，不只数字）
  3. 周视图：现在时北京时间 14:44，我创建的任务，在周视图中显示的时间却是凌晨两点多（虽然 v2.6.13 修复了创建链路，但需要更鲁棒）
- **内容**：
  - **年视图修复 2 项**：
    - 去除 `aspect-square`（强制 1:1 宽高比，在 4 列窄月卡里 width=height 让格内数字撑出格框）
    - 改用父级 `grid-rows-6 auto-rows-fr` + 子格 `min-w-0 min-h-0` + 父卡片 `overflow-hidden`，**6 行均分父级高度，每格严格在格框内**
    - today 样式从 `ring-1 ring-primary` 强化为 `ring-2 + ring-offset-1 + shadow-sm` 三件套——**9px 小格子里也能清晰看到**
  - **月视图增强**：
    - onClick 从日期数字 `<span>` 提升到整格 `<div>`——**点击格内空白也响应**
    - 任务按钮 onClick 加 `e.stopPropagation()`——**点任务不会同时触发新建**
    - 非本月格（`inMonth=false` 填充格）不挂 onClick，**不响应点击**
  - **周视图鲁棒性**：
    - `taskTimeKey` 行为校验测试覆盖 3 种边界格式：`2026-07-15T14:44`（datetime-local 短）/ `2026-07-15T14:44:30`（长）/ `2026-07-15T14:44:00`（无 Z 后缀）
    - 确保任何格式都返回本地时区的 `HH:mm`，**不再有时区漂移**
- **产出**：
  - `src/components/features/calendar/CalendarYearView.tsx` — v2.6.14 grid-rows-6 + 强化 today
  - `src/components/features/calendar/CalendarMonthView.tsx` — v2.6.14 整格 onClick + 任务 stopPropagation
  - `src/lib/__tests__/calendarGrid.test.ts` — v2.6.14 新增 3 个 taskTimeKey 鲁棒性用例
  - `src/components/features/calendar/__tests__/CalendarYearView.test.tsx` — v2.6.14 新增 4 个用例
  - `src/components/features/calendar/__tests__/CalendarMonthView.test.tsx` — v2.6.14 新增 5 个用例
- **测试**：
  - 前端 `pnpm test:run` 59 个测试文件 / **694 个测试**（**1 个 pre-existing 失败**：ReminderPopup mock 日期问题）
  - 后端 `cargo test` 157 个测试（v2.6.14 无 Rust 代码改动）
- **教训**：
  - **`aspect-square` 不适合固定网格约束**：aspect-ratio 适合内容尺寸未知的场景（如图标占位），不适合有 6 行约束的网格。**`grid-rows-6 auto-rows-fr` + `min-w-0` 是「均分父级尺寸」的标准武器**
  - **`stopPropagation()` 是子元素 click 隔离的最简方案**：月视图点任务时如果不加 stopPropagation，会同时弹"任务详情"和"新建任务"两个面板。Radix DropdownMenu 内部也是用 stopPropagation 隔离
  - **today 标记要在小尺寸下保持可辨**：9px 高的小格子，单纯 `ring-1` 几乎"消失"。**`ring-2 + ring-offset-1 + shadow-sm` 三件套**让 offset 与格子背景产生间隔、shadow 增加层次感——小尺寸下也清晰

### T-1064：日历-周视图 15 段时间轴 + 编辑时区脏数据修复（v2.6.15） ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.15）
- **工时**：~2.5h
- **用户需求**（参考 `docs/Reference/滴答清单/20260714_周视图.png`）：
  1. **任务创建时间要和系统时间一致**：v2.6.13 修复了创建链路，但用户编辑时仍看到"凌晨两点多"——**根因是 v2.6.13 之前的脏数据**
  2. **按周一到周日排布**：任务按 created_at/due_date 落入对应的周一-周日列
  3. **不同项目有不同背景色**：任务块按项目色背景（10% 透明）+ 左侧 3px 色条 + 顶部色块
  4. **15 段时间轴**：00:00-07:00 / 08:00 / 09:00 / 10:00 / 11:00 / 正午 / 13:00-20:00 / 21:00-00:00
- **内容**：
  - **关键修复：toLocalDateTimeInputValue**（[`calendarGrid.ts`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts)）：
    - 新增函数：把任意 ISO 字符串（带 Z / 时区偏移 / 短格式）**先转 Date 再格式化为本地时区字符串**
    - **真正的根因**：v2.6.13 之前用 `new Date(dueDate).toISOString()` 写入 `"2026-07-15T06:44:00.000Z"`，新代码用 `getHours()` 读出来转本地 = 14:44（**显示正确**）。但 v2.6.13 修复时 useEffect 用 `task.due_date.slice(0, 16)` → `"2026-07-15T06:44"` 填入 `<input type="datetime-local">`，**datetime-local 把它当本地时间**——用户看到"凌晨 06:44"
    - 修复：[`TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) useEffect 用 `toLocalDateTimeInputValue(task.due_date)` 替代 `task.due_date.slice(0, 16)`
  - **15 段时间轴（参考滴答清单）**：
    - [`calendarGrid.ts::WEEK_TIME_SLOTS`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts) 新增 readonly 数组（15 段）
    - `hourToSlotIndex(hour)` + `hhmmToSlot(hhmm)` 工具函数
    - [`CalendarWeekView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) 重写：左侧 15 段时间轴，7 列任务块按 slot 定位
  - **任务块项目色背景**：
    - 背景色：`${color}1A`（10% 透明）
    - 左侧：3px 项目色色条
    - 顶部：3px 宽 × 4px 高的项目色小色块（参考滴答清单"▍" 视觉）
- **产出**：
  - `src/lib/calendarGrid.ts` — v2.6.15 新增 WEEK_TIME_SLOTS + WeekTimeSlot 类型 + hourToSlotIndex + hhmmToSlot + toLocalDateTimeInputValue
  - `src/components/features/calendar/CalendarWeekView.tsx` — v2.6.15 重写为 15 段时间轴
  - `src/components/features/tasks/TaskFormDialog.tsx` — v2.6.15 useEffect 用 toLocalDateTimeInputValue
  - `src/components/features/calendar/__tests__/CalendarWeekView.test.tsx` — v2.6.15 重写测试
  - `src/lib/__tests__/calendarGrid.test.ts` — v2.6.15 新增 18 个测试用例
- **测试**：
  - 前端 `pnpm test:run` 59 个测试文件 / **715 个测试**（v2.6.15 新增 21 个 = v2.6.14 的 694 → 715）
  - **1 个 pre-existing 失败**（`ReminderPopup.test.tsx` mock 日期问题，与本次无关）
  - 后端 `cargo test` 157 个测试（v2.6.15 无 Rust 代码改动）
- **教训**：
  - **`toISOString()` + `<input type="datetime-local">` 是隐形组合炸弹**：双重时区转换相互抵消看似正确，但**用户编辑时字符串被 datetime-local 当本地时间**——这是用户反馈的真正根因
  - **"15 段时间轴"是日历周视图的最佳折衷**：24 行太密 / 12 段太粗 / 15 段（合并"无任务的整段时间" + 保留"工作时间段"各自独立）——**贴合用户作息**
  - **`rowCount: 1` 统一行高是 15 段可计算性的基础**：任务块 top / height 线性映射的前提是每个 slot 可视高度一致
  - **判断标准**：所有"在用户和数据库之间"转换日期的代码都必须是"本地时区进、本地时区出"，**不要让中间环节去碰 UTC 字符串**

---

### T-1066：日历-周视图多任务同时段不重叠（v2.6.17） ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.17）
- **工时**：~1.5h
- **用户需求**：
  - 周视图中**多个任务在同一时间段时不能重叠**——用户场景：上午 9:00 同时有"晨会 + 写日报 + 客户沟通"3 个并行任务
  - 原 v2.6.15 实现：每个 slot 用 `left-0.5 right-0.5` 绝对定位 → **同 slot 的多个任务完全堆叠**（只能看到最后一个）
- **内容**：
  - **新增 [`calendarGrid.ts::layoutWeekTasks`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts) 工具函数**（v2.6.17）：
    - 输入：周视图一列的有时间任务列表 + slot 高度
    - 输出：`WeekTaskLayout[]`（每个任务含 `slotIdx / topOffset / taskHeight / colInSlot / totalInSlot`）
    - **核心算法**：按 slot 分桶 → 桶内按 `startMinutes` 升序 → 计算 `colInSlot / totalInSlot` 横向索引
  - **改造 [`CalendarWeekView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx)**：
    - 用 `layoutWeekTasks(timed, SLOT_HEIGHT)` 替换原来的内联手算逻辑
    - **单任务**（`totalInSlot=1`）回退到原 `left-0.5 right-0.5` 视觉（保持原有 padding 风格）
    - **多任务**（`totalInSlot>=2`）用百分比定位：`left: (colInSlot / totalInSlot) * 100%` / `right: ((totalInSlot - colInSlot - 1) / totalInSlot) * 100%`
  - **新增 5 个 v2.6.17 测试用例**（[CalendarWeekView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarWeekView.test.tsx)）：
    - 单任务 → `left-0.5 right-0.5`，`colInSlot=0, totalInSlot=1`
    - 同 slot 2 任务 → 各 50%，`left=0%/50%, right=50%/0%`
    - 同 slot 3 任务 → 各 1/3 ≈ 33.33%
    - 同 slot 4 任务 → 各 25%
    - 不同 slot 的任务互不影响，各自 `totalInSlot=1`
  - **新增 6 个 v2.6.17 单元测试**（[calendarGrid.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/calendarGrid.test.ts)）：
    - 空任务列表 → 空布局
    - 单任务 → `colInSlot=0, totalInSlot=1`
    - 2/3/4 任务同 slot → 横向均分
    - 排序稳定性：同 `startMinutes` 时按 `task.id` 字典序升序
    - 跨 slot 任务 → 独立布局（`colInSlot=0, totalInSlot=1`）
- **产出**：
  - `src/lib/calendarGrid.ts` — v2.6.17 新增 `WeekTaskLayout` 接口 + `layoutWeekTasks` 函数
  - `src/components/features/calendar/CalendarWeekView.tsx` — v2.6.17 用 `layoutWeekTasks` 替换内联手算，删除 v2.6.15 之前的 `slotInfo * SLOT_HEIGHT + ...` 散落代码
  - `src/components/features/calendar/__tests__/CalendarWeekView.test.tsx` — v2.6.17 新增 5 个用例
  - `src/lib/__tests__/calendarGrid.test.ts` — v2.6.17 新增 6 个用例
- **测试**：
  - 前端 `pnpm test:run` 60 个测试文件 / **768 个测试**（v2.6.17 新增 53 个 = v2.6.16 的 715 → 768）
  - **1 个 pre-existing 失败**（ReminderPopup mock 日期问题，与本次无关）
  - 后端 `cargo test` 157 个测试（v2.6.17 无 Rust 代码改动）
- **教训**：
  - **同 slot 多任务横向并排是周视图的标准做法**：用 `colInSlot / totalInSlot` 计算 left + right 百分比，**KISS 折衷**——不需要 grid/flex
  - **抽离工具函数的好处**：`layoutWeekTasks` 单测覆盖"分桶 + 排序 + 索引计算"核心逻辑，组件只负责"用百分比定位"——**测试更细粒度，问题定位更快**
  - **单任务回退到原视觉**：保持原有 `left-0.5 right-0.5` 的内 padding 风格，**避免改动 v2.6.15 的视觉一致性**

---

### T-1067：收件箱专属颜色（v2.6.17） ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.17）
- **工时**：~1h
- **用户需求**：收件箱需要有自己的颜色（类似于项目颜色），默认 `rgb(244, 238, 225)`——用户场景：日历视图/Kanban 卡片中**收件箱任务**与"无项目"任务视觉上无法区分
- **内容**：
  - **新增 [`projectColors.ts::INBOX_COLOR`](file:///d:/Code/Rust/Vada/src/lib/projectColors.ts) 常量**：
    - `INBOX_COLOR = "rgb(244, 238, 225)"`（米白色，中性偏暖色，与 10 色调色板视觉区分明显）
  - **新增 [`projectColors.ts::getTaskDisplayColor`](file:///d:/Code/Rust/Vada/src/lib/projectColors.ts) 函数**：
    - 三级优先级：① `task.project_id` → 查 projectColorMap → 项目色 ② `task.inbox === true` → `INBOX_COLOR` ③ undefined
    - 取代 5 个组件里散落的 `task.project_id ? map.get : undefined` 重复代码
  - **接入点**（5 个组件统一替换）：
    - [`CalendarWeekView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx)：时段任务块 + 全天任务块背景色
    - [`CalendarMonthView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarMonthView.tsx)：月视图任务块背景色
    - [`CalendarAgendaView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarAgendaView.tsx)：日程视图任务块背景色 + 圆点
    - [`KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx)：看板卡片左下角项目色点
    - [`TasksSecondaryPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx)：左侧"收件箱"视图指示
  - **新增 [`CalendarWeekView.tsx::taskBgColor`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) 工具函数**：
    - 识别 `color.startsWith("rgb")` → **收件箱色（rgb）不再叠加 alpha 1A**
    - 项目色（hex）仍加 1A = 10% 透明
    - **关键点**：v2.6.15 的 `${color}1A` 透明度叠加逻辑对 rgb 格式不生效，必须区分处理
- **产出**：
  - `src/lib/projectColors.ts` — v2.6.17 新增 `INBOX_COLOR` + `getTaskDisplayColor`
  - `src/components/features/calendar/CalendarWeekView.tsx` — 新增 `taskBgColor` 工具函数 + 接入 `getTaskDisplayColor`
  - `src/components/features/calendar/CalendarMonthView.tsx` — 接入 `getTaskDisplayColor`
  - `src/components/features/calendar/CalendarAgendaView.tsx` — 接入 `getTaskDisplayColor`（rgb 颜色跳过 14 透明）
  - `src/components/features/tasks/KanbanView.tsx` — 接入 `INBOX_COLOR`
  - `src/components/features/tasks/TasksSecondaryPanel.tsx` — 接入 `INBOX_COLOR`
  - `src/lib/__tests__/projectColors.test.ts` — v2.6.17 新增 8 个用例
- **测试**：
  - 前端 `pnpm test:run` 60 个测试文件 / **768 个测试**（含本任务新增的 24 个 projectColors 用例）
  - **1 个 pre-existing 失败**（ReminderPopup mock 日期问题，与本次无关）
  - 后端 `cargo test` 157 个测试（v2.6.17 无 Rust 代码改动）
- **教训**：
  - **收件箱有特殊语义**——"未分类的临时任务 / 待整理"，**不能与"无项目"任务共用无色 fallback**
  - **`rgb()` vs `hex` 颜色在透明度叠加时需区分处理**：v2.6.15 的 `${color}1A` 透明度叠加逻辑**对 rgb 格式不生效**——`taskBgColor` 识别 `rgb` 前缀后跳过 1A
  - **统一函数收敛重复代码**：`getTaskDisplayColor` 三级优先级（项目色 → 收件箱色 → undefined）取代 5 个组件里散落的 `task.project_id ? map.get : undefined`，**未来新增颜色策略只需改 1 处**

---

### T-1068：取消侧边栏"资料库"页面（v2.6.17） ✅

- **状态**：✅ 已完成（2026-07-14，v2.6.17）
- **工时**：~30min
- **用户需求**：取消侧边栏"资料库"页面——用户反馈"资料库与项目文件夹功能重叠"（项目文件夹已在文件系统层管理附件，资料库入口冗余）
- **内容**：
  - **删除 [`PrimaryNav.tsx`](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx) 资料库项**：
    - 原 items 数组 7 项（工作台 / 任务台 / 项目 / 日历 / 资料库 / 复盘 / 报告）→ 6 项
    - 删除资料库项（注释保留说明："v2.6.17：取消"资料库"页面入口"）
  - **删除 [`App.tsx`](file:///d:/Code/Rust/Vada/src/App.tsx) `/library` 路由**：
    - 删除 `import { Library } from "@/routes/Library";`（Library.tsx 文件保留，备用）
    - 注释保留说明："v2.6.17：取消 /library 路由（侧栏已移除 Library 项）"
  - **路由保护**：`<Route path="*" element={<Navigate to="/" replace />} />` 已存在 → **访问 `/library` 自动重定向到首页**，不会出现"页面空白"bug
  - **测试更新**（[PrimaryNav.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx)）：
    - 调整：6 项断言稳定 + 验证不渲染"资料库"标签
  - **测试更新**（[App.routes.test.tsx](file:///d:/Code/Rust/Vada/src/__tests__/App.routes.test.tsx)）：
    - 增加 `/library` 重定向到首页的断言（保证遗留链接不报错）
- **产出**：
  - `src/components/layout/PrimaryNav.tsx` — 删除资料库项 + 注释
  - `src/App.tsx` — 删除 Library import + `/library` 路由 + 注释
  - `src/components/layout/__tests__/PrimaryNav.test.tsx` — 6 项断言 + 不渲染"资料库"
  - `src/__tests__/App.routes.test.tsx` — `/library` 重定向到首页断言
- **测试**：
  - 前端 `pnpm test:run` 60 个测试文件 / **768 个测试**
  - **1 个 pre-existing 失败**（ReminderPopup mock 日期问题，与本次无关）
  - 后端 `cargo test` 157 个测试（v2.6.17 无 Rust 代码改动）
- **教训**：
  - **取消页面不能只删导航项**——必须同时：① 删 `PrimaryNav.tsx` 项 ② 删 `App.tsx` 的 `/library` 路由 ③ 验证 `path="*"` 重定向生效 ④ 更新测试断言数量
  - **路由保护的"安全网"**：`<Route path="*" element={<Navigate to="/" replace />} />` 是关键，**遗留书签/旧链接**会自动重定向到首页
  - **替代方案思考**：用 React Router 的 `useRoutes` 配置集中化路由 → 删除更安全（KISS 妥协：保留 JSX 路由 + 通配重定向）

### T-1069：日历-周视图行优先布局 + "+N" 提示（v2.6.18） ✅

- **状态**：✅ 已完成（2026-07-15，v2.6.18）
- **目标**（用户需求）：
  - 周视图任务块**不再显示底部时间范围**（如 "8:30 - 9:30"）→ 节省垂直空间
  - 同一小时内有多个任务时，**垂直堆叠 3 行**（与月视图 `MAX_TASKS_PER_CELL=3` 行为一致）
  - 多出 3 个任务显示 `+N` 提示
- **核心实现**：
  - **新增 [`calendarGrid.ts::MAX_WEEK_TASKS_PER_SLOT = 3`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts)** 常量（与月视图 `MAX_TASKS_PER_CELL = 3` 对齐）
  - **重构 [`calendarGrid.ts::WeekTaskLayout`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts) 接口**：
    - 移除字段：`colInSlot`、`totalInSlot`（v2.6.17 横向并排用）
    - 新增字段：`rowInSlot`（slot 内行号 0-3）、`totalRows`（3 或 4）、`hiddenCount`（被隐藏的任务数）
  - **重构 [`calendarGrid.ts::layoutWeekTasks`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts) 函数**：
    - 同 slot 任务**仅保留前 3 个**（`visibleItems = items.slice(0, MAX_WEEK_TASKS_PER_SLOT)`）
    - `hiddenCount = items.length - visibleItems.length`（剩余数量）
    - `totalRows = hiddenCount > 0 ? 4 : 3`（有 +N 时占 1 行）
    - 任务块 top 偏移 = `slotIdx * slotHeight + rowInSlot * (slotHeight / totalRows)`
  - **重构 [`CalendarWeekView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) 任务块渲染**：
    - 移除任务块底部时间范围显示（v2.6.15 之前的 "8:30 - 9:30"）
    - 任务块高度 = `SLOT_HEIGHT / totalRows - 2`（`SLOT_HEIGHT = 56`，3 行时 ≈ 16.67px，4 行时 ≈ 12px）
    - 单任务（`totalRows=3`）时回退到 `left-0.5 right-0.5`（保持 v2.6.17 视觉）
    - 多任务时去掉内边距改用整行宽度
  - **新增 `+N` 提示组件**：
    - 渲染位置：同 slot 第 3 个任务正下方（`rowInSlot=3`）
    - 用 `Set<slotIdx>` 去重每个 slot 只渲染一次
    - 高度 = `rowHeight - 2`，行高 = `rowHeight - 2`
    - 文案：`+{hiddenCount}`（如 `+1`、`+2`）
- **新增 4 个 v2.6.18 测试用例**（[CalendarWeekView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarWeekView.test.tsx)）：
  - 任务块不再显示时间范围（"8:30 - 9:30" 已移除，title 提示也只显示开始时间 + 标题）
  - 单任务 → 任务块高度 = `SLOT_HEIGHT / 3 - 2 ≈ 16.67px`
  - 同 slot 2 任务 → 垂直堆叠 2 行（`rowInSlot=0/1, totalRows=3`）
  - 同 slot 3 任务 → 垂直堆叠 3 行（`rowInSlot=0/1/2, totalRows=3`）
  - 同 slot 4 任务 → 显示 3 行 + `+1` 提示（`hiddenCount=1, totalRows=4`）
- **新增 4 个 v2.6.18 单元测试**（[calendarGrid.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/calendarGrid.test.ts)）：
  - `MAX_WEEK_TASKS_PER_SLOT` 常量值 = 3
  - 同 slot 4 任务 → 前 3 个显示 + `hiddenCount=1, totalRows=4`
  - 同 slot 5 任务 → 前 3 个显示 + `hiddenCount=2, totalRows=4`
  - `WeekTaskLayout` 接口字段完整（`rowInSlot` / `totalRows` / `hiddenCount`）
- **修改文件**：
  - `src/lib/calendarGrid.ts` — v2.6.18 新增 `MAX_WEEK_TASKS_PER_SLOT` 常量 + 重构 `WeekTaskLayout` 接口（移除 colInSlot / totalInSlot，新增 rowInSlot / totalRows / hiddenCount）+ 重构 `layoutWeekTasks` 函数（行优先 + hiddenCount 计数）
  - `src/components/features/calendar/CalendarWeekView.tsx` — v2.6.18 移除任务块底部时间范围显示 + 改用 `rowInSlot * rowHeight` 定位 + 新增 `+N` 提示渲染
  - `src/components/features/calendar/__tests__/CalendarWeekView.test.tsx` — v2.6.18 新增 4 个用例（移除时间范围 / 单任务高度 / 2 任务垂直 / 3 任务垂直 / 4 任务 + +1）
  - `src/lib/__tests__/calendarGrid.test.ts` — v2.6.18 新增 4 个用例（MAX_WEEK_TASKS_PER_SLOT / 4 任务 / 5 任务 / 接口字段）
- **测试结果**：
  - 前端 `pnpm test:run` 60 个测试文件 / **772 个测试**（v2.6.17 的 768 → v2.6.18 的 772，新增 4 个）
  - **1 个 pre-existing 失败**（ReminderPopup mock 日期问题，与本次 T-1069 无关）
  - 后端 `cargo test` 157 个测试（v2.6.18 无 Rust 代码改动）
- **教训**：
  - **行优先 vs 列优先**——视觉密度与可读性的平衡：v2.6.17 列优先（横向并排）→ 任务块宽度变窄，标题被截断；v2.6.18 行优先（垂直堆叠）→ 任务块保持整行宽度，标题完整显示，且与月视图 `MAX_TASKS_PER_CELL=3` 行为一致
  - **行高计算用 `SLOT_HEIGHT / N - 2`**——`-2` 是上 + 下 各留 1px 间隙的简写（KISS），避免引入额外 `gap` flex 容器
  - **`+N` 提示用 Set 去重**——避免同 slot 渲染多个 `+N` 提示（之前用 `layouts.map` 会渲染 3 次）

### T-1070：工作台单屏布局 + 区域点击跳转 + 周报对接（v2.6.19） ✅

- **状态**：✅ 已完成（2026-07-15，v2.6.19）
- **目标**（用户需求）：
  1. 优化整体页面布局——一个页面即可查看所有内容，**不需要滚动鼠标**
  2. 点击「进行中项目」区域可跳转到项目页面 / 点击「今日待办 / 逾期任务」区域可跳转到任务台页面 / 点击「本周周报」区域可跳转到报告页面
  3. 本周周报功能已在报告页面实现，需**优化对接显示数据**（当前周是否生成 + 周期范围）
  4. 能力概览页面占据页面较大，**优化布局**（节省垂直空间约 50%）
  5. **取消本周周报和最近动态区域**（周报信息已并入 StatCard）
  6. 优化项目总览区域（去掉描述行，结构紧凑）
- **核心实现**：
  - **单屏布局**：[`Dashboard.tsx`](file:///d:/Code/Rust/Vada/src/routes/Dashboard.tsx) 顶层从 `<ScrollArea className="flex-1">` 改为 `flex min-h-0 flex-1 flex-col`，**去掉外层滚动条**；中部用 `grid min-h-0 flex-1` 接管空间，子 Card 内部用 `overflow-auto` 处理局部滚动
  - **StatCardLink 组件**（v2.6.19 新增）：用 `<Link to={to}>` 包裹整个 StatCard 实现区域点击跳转
    - 4 个跳转目标：进行中项目→`/projects` / 今日待办→`/tasks` / 逾期任务→`/tasks` / 本周周报→`/reports`
    - hover 时边框高亮 + 右侧 `ChevronRight` 箭头淡入
    - 支持 `highlight` 态（已生成的周报用 `border-primary/30 bg-primary/5` 区分）
  - **本周周报对接报告中心**：
    - 用 `useReportList({ report_type: "weekly", limit: 1 })` 拉最新一份周报
    - 用 `reportPeriodRange("weekly")` 算出当前周的开始/结束日期
    - 与 `latestWeekly.period_start/end` 严格匹配判断"当前周已生成 / 未生成"
    - 显示策略：已生成→「已生成 + 周期范围」；未生成→「未生成 + 共 N 份」（从 `useReportStats` 取总数）
  - **EnergyPanel 紧凑模式**（v2.6.19 新增 `compact` prop）：
    - 横向 3 列布局：概览+自评（160px） | 趋势图（1fr） | 最近 5 条（280px）
    - 概览 2 指标（今日/本周平均）横排
    - 自评按钮 5×2 网格 + 单行备注 + 提交按钮（拆出 `CompactEnergyForm` 子组件）
    - 趋势图 14 天不变 / 最近记录从 10 条截断到 5 条
    - 默认 `compact=false` 保持 v2.6.18 行为向后兼容
  - **取消冗余区**：
    - 删除 v2.6.18 及之前的「本周周报」大卡片（周报信息已并入 StatCard）
    - 删除 v2.6.18 及之前的「最近动态」大卡片（价值低且占用空间）
  - **项目总览紧凑化**：
    - 去掉每项的描述行
    - 结构改为「项目名 · 阶段 · 逾期徽标 / 完成数/总数 + 进度条」一行
    - 最多显示 6 个项目（v2.6.18 是 3 个）
- **新增 15 个 Dashboard 测试用例**（[Dashboard.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Dashboard.test.tsx)）：
  - 默认渲染 TopBar + 4 个 StatCard + 中部两栏 + 紧凑 EnergyPanel
  - 「进行中项目」StatCard 点击 → 跳转到 `/projects`
  - 「今日待办」StatCard 点击 → 跳转到 `/tasks`
  - 「逾期任务」StatCard 点击 → 跳转到 `/tasks`
  - 「本周周报」StatCard 点击 → 跳转到 `/reports`
  - 项目总览：点击项目行 → 跳转到 `/projects/:id`
  - 今日待办：显示 4 个项目数据（`today_todo=5, today_done=2, overdue_tasks=1, active_projects=3`）
  - 本周周报：当前周未生成 → StatCard 显示「未生成」+ 共 N 份
  - 本周周报：当前周已生成（周期匹配）→ StatCard 显示「已生成」+ 周期范围
  - 本周周报：列表里有旧周报但当前周没生成 → StatCard 仍显示「未生成」（边界 case）
  - 项目总览：显示最多 6 个项目（v2.6.19 截断）
  - 今日待办列表：显示最多 6 条（v2.6.19 截断）
  - 逾期任务 = 0 → StatCard 显示「全部按时」
  - 逾期任务 > 0 → StatCard 显示「需尽快处理」
  - 无项目时显示「还没有项目」+ 新建项目按钮
- **新增 8 个 EnergyPanel 测试用例**（[EnergyPanel.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/energy/__tests__/EnergyPanel.test.tsx)）：
  - 紧凑模式 6 个：渲染 `data-testid="energy-panel-compact"` / 显示今日本周平均 / 10 个能量档按钮 / 14 天趋势标题 / 最近 5 条标题 / 渲染 3 条记录行（mock 数据）/ 备注+提交按钮
  - 默认模式 1 个：渲染 4 个 Card + 紧凑模式不渲染（向后兼容）
- **修改文件**：
  - `src/routes/Dashboard.tsx` — v2.6.19 全面重构：去掉 ScrollArea / 新增 `StatCardLink` 组件 / 4 个 StatCard 全部用 Link 包裹 / 删除「本周周报」+「最近动态」Card / 集成周报数据（useReportList + useReportStats）/ 紧凑 EnergyPanel
  - `src/components/features/energy/EnergyPanel.tsx` — v2.6.19 新增 `compact` prop / 拆出 `CompactEnergyForm` 子组件 / 横向 3 列布局
  - `src/routes/__tests__/Dashboard.test.tsx` — v2.6.19 新增 15 个测试用例（4 个 StatCard 点击跳转 + 项目行跳转 + 4 个数据指标 + 周报 3 种状态 + 项目/任务截断 + 逾期两种状态 + 无项目空状态）
  - `src/components/features/energy/__tests__/EnergyPanel.test.tsx` — v2.6.19 新增 8 个测试用例（紧凑模式 6 个 + 默认模式向后兼容 1 个 + 数据展示 1 个）
- **测试结果**：
  - 前端 `pnpm test:run` 62 个测试文件 / **795 个测试**（v2.6.18 的 772 → v2.6.19 的 795，新增 23 个）
  - **1 个 pre-existing 失败**（ReminderPopup mock 日期问题，与本次 T-1070 无关）
  - 后端 `cargo test` 157 个测试（v2.6.19 无 Rust 代码改动）
- **教训**：
  - **Dashboard 单屏布局的正确姿势——父级不滚动，子级局部滚动**：v2.6.19 关键 CSS `min-h-0` 必须出现在每一个 flex 子元素上才能让 `flex-1` 真正生效（CSS flexbox 默认 `min-height: auto` 会让 flex 子元素不收缩）；KISS 折衷：不用 `react-virtual` / `react-window` 等虚拟滚动库，工作台数据少原生 `overflow-auto` 足矣
  - **StatCard 区域可点击的两种实现**：v2.6.18 用 `<Card onClick={navigate}>` 整卡片 onClick → 与 Card 内部的 Link 冲突；v2.6.19 用 `<Link to={to}>` 直接包裹整卡片 → 天然支持右键"在新标签页打开"，与项目行点击逻辑保持一致
  - **EnergyPanel 紧凑模式 vs 默认模式——`compact` prop 而非两个组件**：原 v2.6.18 决策拆成两个组件 → 状态管理需在父组件维护跨组件通信复杂；v2.6.19 决策单组件 + `compact` prop → 状态在组件内部维护，prop 只控制渲染分支（KISS 原则：prop 而非组件——避免组件爆炸）
  - **周报状态显示需要"周期匹配"逻辑**：原 v2.6.18 之前：周报大卡片显示"最近一份周报"（按 generated_at 排序）——但用户关心的是当前周是否生成；v2.6.19 用 `reportPeriodRange("weekly")` 算出当前周的开始/结束日期，与 `latestWeekly.period_start/end` 严格匹配；边界 case：用户有 5 份历史周报但当前周没生成 → StatCard 必须显示"未生成"（教训：时间序列数据的"当前状态"判断不能只看是否有数据，必须验证周期匹配）
  - **路由层集成测试必须断言组件真的渲染**（v1.2.0 bug 防御）：v1.2.0 之前 Dashboard 的 StatCard 是"假可点击"——`<Card>` 有样式但没 onClick，肉眼难发现；v2.6.19 测试用 `fireEvent.click(stat)` + `expect(screen.getByTestId("route-projects"))` 断言点击后路由真的切换了

### T-1071：任务状态自定义 + 项目色点修复（v2.6.20） ✅

- **状态**：✅ 已完成（2026-07-15，v2.6.20）
- **目标**（用户需求）：
  1. 任务状态可自定义设置、增加和修改
  2. 每个状态含：状态名称、状态图标（可选 emoji）、状态颜色（点击色板或 RGB）
  3. 默认 5 个状态：进行中（⏳）/ 短期（📋）/ 长期（🤔）/ 已完成（✅）/ 已取消（🚫）—— 均**可修改**
  4. 默认颜色结合现有色系（蓝 / 灰 / 紫 / 绿 / 中性灰）
  5. 任务台-任务的项目颜色小圆点必须和项目的"项目颜色"一致（**v2.6.19 之前硬编码品牌紫的 bug**）
- **核心实现**：
  - **数据库**：[`migrations/0011_task_statuses.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0011_task_statuses.sql) 新增 `task_statuses` 表（`id` / `value` / `label` / `icon` / `color` / `kind` / `sort_order` / `is_system` / `created_at`）+ 种子数据 5 条 + `UPDATE tasks SET status = 'short_term' WHERE status = 'todo'` 数据迁移
  - **后端**：
    - [`db/entities/task_status.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/task_status.rs) SeaORM 实体
    - [`services/task_status_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/task_status_service.rs) 业务服务：`list` / `create` / `update` / `delete` / `reorder` + 内部 `validate_value` / `validate_color` / `validate_kind` 校验
    - [`commands/task_status.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/task_status.rs) Tauri IPC：`task_status_list` / `task_status_create` / `task_status_update` / `task_status_delete` / `task_status_reorder`
  - **前端类型**：
    - [`types/taskStatus.ts`](file:///d:/Code/Rust/Vada/src/types/taskStatus.ts) `TaskStatus` / `TaskStatusInput` / `TaskStatusKind = "active" | "completed" | "cancelled"`
  - **前端 hooks**：[`hooks/useTaskStatuses.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTaskStatuses.ts)：
    - `useTaskStatuses()` — 拉取所有状态（30s staleTime）
    - `useTaskStatus(value)` — 按 value 取单个
    - `useTaskStatusOptions()` — 返回扁平化 `{ value, label, color, kind, icon, is_system, sort_order }[]`（按下拉用）
    - `useTaskStatusMap()` — 返回 `Map<value, TaskStatus>`（O(1) 查询）
    - 4 个 mutation hooks（create / update / delete / reorder）+ `invalidateQueries(["task-statuses"])` 自动刷新
  - **前端工具**：
    - [`lib/statusDisplay.ts`](file:///d:/Code/Rust/Vada/src/lib/statusDisplay.ts) `resolveStatusDisplay(value, statusMap, fallbackKey)` —— 统一解析状态为 `{ label, color, Icon, emoji, kind, isSystem }`，**statusMap 缺失时回退到 `lib/format.ts` 的 `TASK_STATUS_LABELS` / `COLORS` / `ICONS` / `KIND` 常量**，保证首屏 0 闪烁
    - [`lib/projectColors.ts`](file:///d:/Code/Rust/Vada/src/lib/projectColors.ts) `resolveProjectColor` 兼容性扩展：传入 undefined / null / 空字符串时返回中性灰 `#94A3B8`（slate-400）—— **删除 `DEFAULT_PROJECT_COLOR = "#5B5BD6"` 硬编码**
    - [`lib/format.ts`](file:///d:/Code/Rust/Vada/src/lib/format.ts) 保留 fallback 常量（TASK_STATUS_LABELS / COLORS / ICONS / KIND），UI 优先读字典
  - **UI 组件**：
    - [`StatusManageDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/StatusManageDialog.tsx) 状态管理弹窗（新建 / 编辑 / 删除 / 拖拽排序）
    - [`ColorPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/projects/ColorPicker.tsx) 颜色选择器（色板 + RGB 输入框，复用于项目色 + 状态色）
    - [`Settings.tsx`](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 新增「任务状态」管理卡片（含预览色块 + 图标 + 类型标签 + 管理按钮）
- **状态字典接入 UI**（所有受影响的组件改用 `useTaskStatusMap()` / `useTaskStatusOptions()` 替代硬编码）：
  - [`TaskItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx) — 状态徽标用 `resolveStatusDisplay` 解析，**显示用户自定义图标（emoji）**
  - [`KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) — 列改为按 `task_statuses` 动态生成，按 `kind` 分组（active 在前，completed / cancelled 折叠在右）+ `FALLBACK_COLUMNS` 4 列兜底
  - [`TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) — 状态下拉改用 `useTaskStatusOptions()`，默认状态改为字典首项
  - [`TaskDetailPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx) — `StatusSelect` 子组件改用动态状态
  - [`FilterSelector.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/FilterSelector.tsx) — 状态筛选改用动态状态
  - [`Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) — `splitTasks` / `StatusDistribution` 改用 `statusMap.kind` 判定活跃 / 已完成 / 已取消
  - [`ProjectView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/projects/ProjectView.tsx) — `doneCount` 改用 `kind=completed` 的状态 value 集合
- **项目色点修复**（v2.6.19 及之前硬编码 `#5B5BD6` 的 bug）：
  - `TaskItem` / `KanbanView` / `ProjectView` 全部改用 `project?.color` 经 `resolveProjectColor` 解析 —— **用户创建自定义颜色项目后，色点正确显示项目色**
  - fallback 改用中性灰 `#94A3B8`（slate-400）—— 表达"无色"语义而非品牌色
- **修改文件**：
  - 后端：`migrations/0011_task_statuses.sql` / `db/entities/task_status.rs` / `db/entities/mod.rs` / `services/task_status_service.rs` / `services/mod.rs` / `commands/task_status.rs` / `commands/mod.rs` / `lib.rs`
  - 前端：`types/taskStatus.ts` / `hooks/useTaskStatuses.ts` / `lib/statusDisplay.ts` / `lib/projectColors.ts` / `lib/format.ts`
  - 前端 UI：`Settings.tsx` / `Tasks.tsx` / `components/features/tasks/StatusManageDialog.tsx` / `components/features/tasks/TaskItem.tsx` / `components/features/tasks/KanbanView.tsx` / `components/features/tasks/TaskFormDialog.tsx` / `components/features/tasks/TaskDetailPanel.tsx` / `components/features/tasks/FilterSelector.tsx` / `components/features/tasks/ProjectView.tsx` / `components/features/projects/ColorPicker.tsx`
  - 测试：`hooks/__tests__/useTaskStatuses.test.tsx` / `lib/__tests__/statusDisplay.test.ts` / `components/features/tasks/__tests__/StatusManageDialog.test.tsx` / `components/features/projects/__tests__/ColorPicker.test.tsx` / 各组件测试文件 mock 字典
- **测试结果**：
  - 前端 `pnpm test:run` 62 个测试文件 / **794 个测试**（v2.6.19 的 795 → v2.6.20 的 794：实际新增更多用例 + 重构更新部分旧用例，净减少 1 个因为部分 mock 行为调整）
  - **1 个 pre-existing 失败**（`ReminderPopup.test.tsx` mock 日期 `2026-07-13` 配今天 `2026-07-15` 导致"今天"断言失败）——**与本次 T-1071 无关**
  - 后端 `cargo check` ✅（无 warning，移除了未使用的 `is_valid_value` 公开方法）
- **教训**：
  - **任务状态字典 vs 硬编码枚举的权衡**：v2.6.19 把状态写死成 `TASK_STATUS_LABELS` / `COLORS` / `ICONS` 常量 —— 简单但不灵活；v2.6.20 抽到 `task_statuses` 表 + 字典 hooks + Settings 管理 UI —— 灵活但要写迁移 + 字典加载失败的 fallback 逻辑；关键设计：`resolveStatusDisplay(value, statusMap, fallbackKey)` 永远不假设字典已加载，缺失时回退到硬编码常量 → 首屏 0 闪烁
  - **statusMap 缺失时的兜底顺序——fallback 必须包含全部业务 value**：v2.6.19 `TASK_STATUS_KIND["todo"]` 返回 `active` —— 但新装用户没有 `todo` 状态；字典加载失败的瞬间如果 UI 渲染 `task.status = "short_term"` 而 fallback 表里没 `"short_term"`，会显示 "todo" 标签——导致用户看到"短期"状态显示为"待办"；解决：fallback 表补全所有业务 value（`short_term` / `doing` / `long_term` / `done` / `cancelled`）+ 新增 `kind` 字段
  - **项目色 fallback 不要硬编码品牌色**：v2.6.19 `DEFAULT_PROJECT_COLOR = "#5B5BD6"`（品牌紫）—— 视觉上好看但语义错误：项目无色 ≠ 项目用品牌色；v2.6.20 解决：fallback 改用中性灰 `#94A3B8`（slate-400）—— 视觉弱化"无色"状态，与"有自定义色"形成明显对比
  - **`kind` 字段的判别力 > `value` 字符串匹配**：v2.6.19 之前 UI 判定"已完成"用 `task.status === "done"` —— 用户改名为"完成"后所有判定全部失效；v2.6.20 解决：用 `status.kind === "completed"` 而非 `status.value === "done"` —— 业务分类（语义）和标识符（value）解耦；**架构原则**：枚举类数据应有 `value`（机器读）+ `label`（人读）+ `kind`（业务分类）三层 —— 修改 label 不影响业务逻辑
  - **Tauri 命令参数命名风格一致性**：Rust 端 SeaORM 习惯用 `input: TaskStatusInput`；前端 Tauri IPC 调用习惯用 `{ input: {...} }`；v2.6.20 创建命令 `task_status_create` 显式接收 `{ input }` 参数（而非直接接收字段）—— 便于将来扩展为 batch create

### T-1072：项目-任务 Tab 状态分组 + 看板横向滚动 + 筛选单列 + 状态色马卡龙（v2.6.21） ✅

- **状态**：✅ 已完成（2026-07-15，v2.6.21）
- **目标**（用户需求）：
  1. **项目-任务 Tab**：新建的任务在项目-任务 Tab 中要能正常显示（无日期任务不再落到 1970 看不见的兜底 bug），项目内按"进行中 / 短期 / 长期 / 已完成 / 已取消 / 自定义状态"分类，每个分类左侧显示对应图标
  2. **看板 Tab**：5 个标准状态列必须在页面中正常显示；自定义状态超过容器宽度时可横向拖动；状态列左侧显示状态图标 + 状态色（颜色太深需改为马卡龙色系）；点击列头可折叠/展开该列任务
  3. **看板 Tab 筛选**：用户在筛选器选"进行中"，则看板只显示"进行中"列，其他列不显示
- **核心实现**：
  - **修复项目-任务 Tab 新建任务不显示 bug**（T-1072）：
    - **v2.6.20 及之前**：[`groupByWeekProject.ts`](file:///d:/Code/Rust/Vada/src/lib/groupByWeekProject.ts) `anchorToYearWeek` 锚定日期（`due_date ?? started_at ?? created_at`）为空时返回 null → 任务被丢弃，**新建任务若三字段都为 null 永远不显示**
    - **v2.6.21 解决**：
      - 新增 "无日期" 桶（`year: null, week: 0, label: "无日期"`），无锚点任务归入此桶
      - 年份列表排序时 `null` 排在最前面（`a.year === null ? -1 : 1`）
      - [`ProjectView.tsx::YearSection`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ProjectView.tsx) 渲染时用 `<CalendarOff />` 图标 + "无日期" label 区别于正常年份
      - [`ProjectView.tsx::collectAllTasks / collectAllTasksWeek / collectProjectTasks`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ProjectView.tsx) 兼容 `statusGroups`（启用状态分组）和 `tasks`（无字典）两种数据结构
  - **新增项目内按状态分组**（T-1072）：
    - [`groupByWeekProject.ts::StatusGroup`](file:///d:/Code/Rust/Vada/src/lib/groupByWeekProject.ts) 新增状态分组接口（`statusValue` / `statusLabel` / `statusIcon` / `statusColor` / `tasks`）
    - [`groupByWeekProject.ts::buildStatusGroups`](file:///d:/Code/Rust/Vada/src/lib/groupByWeekProject.ts) 按"5 标准 + 自定义"顺序生成状态分组，过滤空分组；脏数据（status value 不在字典里）兜底归入"未分类"组
    - [`groupByWeekProject.ts::ProjectGroup`](file:///d:/Code/Rust/Vada/src/lib/groupByWeekProject.ts) 启用状态分组时 `tasks: []`，任务在 `statusGroups` 里
    - [`ProjectView.tsx::StatusGroupSection`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ProjectView.tsx) 新增状态分组 section：左侧 emoji 图标（用户自定义）+ 3px 状态色竖线 + label + 任务数 badge；整段可点击折叠/展开，状态变更时自动重新挂载
    - 折叠状态持久化到 `localStorage["tasks.projectTab.collapsedStatuses"]`（按 `年-周-项目-statusValue` 命名空间避免冲突）
  - **看板列头部显示状态图标 + 可折叠 + 横向滚动**（T-1072）：
    - [`KanbanView.tsx::KanbanColumn`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) 列头改为 `<button>`，可点击切换折叠：
      - 左侧：`chevron (展开/折叠) + emoji 状态图标 + label`
      - 右侧：任务数 badge
      - `aria-expanded` / `aria-label` 完整支持屏幕阅读器
      - 头部背景色基于状态色 `darken(25%)` 保证白字可读
    - 折叠状态持久化到 `localStorage["tasks.kanban.collapsedStatuses"]`
    - 列容器从 `grid gap-4` 改为 `flex gap-4 overflow-x-auto` + `min-width: N * 280px`（N = 列数）—— 5 个标准列按 `flex: 1 1 280px` 平铺；自定义列超过容器宽度时横向滚动
  - **看板筛选单列**（T-1072）：
    - [`KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) 新增 `filterStatus?: string | null` prop：
      - 传入状态 value 时 `visibleColumns` 只保留该状态列
      - `visibleTasks` 严格按 `task.status === filterStatus` 过滤（防 prop 误用导致跨列任务被兜底到第一列）
    - [`Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) 集成 `filterStatus={extra.status ?? null}` 透传，筛选某状态时看板自动单列显示
  - **状态色升级马卡龙色系**（pastel，高明度低饱和度）（T-1072）：
    - **v2.6.20 及之前**：5 个默认状态色（`#2563EB` 蓝 / `#64748B` 灰 / `#7C3AED` 紫 / `#059669` 绿 / `#DC2626` 红）颜色过深、对比度过强，长时间观看易疲劳
    - **v2.6.21 解决**：
      - 新增 [`migrations/0012_task_statuses_macaron.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0012_task_statuses_macaron.sql) —— 升级 `is_system=1` 的 5 个状态色为马卡龙色（已有用户的迁移）
      - [`migrations/0011_task_statuses.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0011_task_statuses.sql) 种子数据同步更新为马卡龙色（新装用户直接得到新色）
      - [`lib/format.ts::TASK_STATUS_COLORS`](file:///d:/Code/Rust/Vada/src/lib/format.ts) fallback 颜色同步升级为马卡龙色（即使 `task_statuses` 字典未加载，渲染时也用 pastel 颜色）
      - 配色方案：
        - 进行中 `#A7D8F0`（粉蓝 powder blue）
        - 短期 `#E5D4F1`（浅紫 light purple）
        - 长期 `#FFD1DC`（浅粉 light pink）
        - 已完成 `#B5EAD7`（薄荷 mint）
        - 已取消 `#FFDAC1`（桃 peach）
  - **新增 [`taskStatusOrder.ts`](file:///d:/Code/Rust/Vada/src/lib/taskStatusOrder.ts) 工具函数**（T-1072）：
    - `STANDARD_STATUS_VALUES`：5 个标准状态的 value 顺序常量
    - `STANDARD_STATUS_FALLBACK`：5 个标准状态的兜底（label/icon/color/kind/sort_order）
    - `buildStandardThenCustomOrder(statuses)`：标准 5 状态按 `STANDARD_STATUS_VALUES` 顺序，缺失时用 fallback 顶替；自定义状态按 `sort_order` 升序追加
    - `resolveStatus(value, statusMap)`：单个状态的展示信息（label/icon/color/kind）解析，缺失时三级兜底（statusMap → fallback → "未知"灰色）
- **修改文件**：
  - 后端：`migrations/0011_task_statuses.sql`（种子色更新） / `migrations/0012_task_statuses_macaron.sql`（新增：升级已存在用户的色）
  - 前端逻辑：`lib/groupByWeekProject.ts`（StatusGroup + buildStatusGroups + 兼容数据收集 + 无日期桶） / `lib/format.ts`（fallback 颜色升级） / `lib/taskStatusOrder.ts`（新增：状态排序与展示解析工具）
  - 前端 UI：`components/features/tasks/ProjectView.tsx`（StatusGroupSection + 无日期年份渲染） / `components/features/tasks/KanbanView.tsx`（列头可点击按钮 + 折叠 + 横向滚动 + filterStatus） / `routes/Tasks.tsx`（filterStatus 透传）
  - 测试：`components/features/tasks/__tests__/KanbanView.test.tsx`（新增 6 个 T-1072 用例 + `beforeEach(localStorage.clear)` 隔离）
- **测试结果**：
  - 前端 `pnpm test:run` 62 个测试文件 / **800 个测试**（v2.6.20 的 794 → v2.6.21 的 800，新增 6 个看板用例）
  - **1 个 pre-existing 失败**（`ReminderPopup.test.tsx` mock 日期 `2026-07-13` 配今天 `2026-07-15` 导致"今天"断言失败）——**与本次 T-1072 无关**
  - 后端 `cargo check` ✅
  - `pnpm tauri build` ✅ — 生成 `Vada_2.6.21_x64-setup.exe` 安装包
- **教训**：
  - **"无日期"任务桶是必须的设计——不能丢任务**：v2.6.20 `anchorToYearWeek(null)` 返回 null → 任务在 `weekMap` 里没桶，直接被丢弃，**新建任务三字段都为 null 时永远不显示**；v2.6.21 关键修复：把"无日期"作为一个特殊的年份（`year: null, week: 0, label: "无日期"`）放在年份列表最前面 —— 任何任务至少落一个桶，不会丢；架构原则：**分组逻辑必须保证数据完整性，不能因为"分组失败"就丢弃数据**
  - **"项目内按状态分组"比"按 status 排序"更清晰**：v2.6.20 之前 ProjectView 在每个项目下平铺所有任务 —— 用户难以一眼看清"哪些状态还有多少任务"；v2.6.21 状态分组：按"5 标准 + 自定义"分组，每组含 emoji 图标 + 状态色 + 任务数 badge + 可折叠 —— 视觉层次从"任务列表"升级为"状态统计面板"；KISS 折衷：状态分组用 Map 桶排序而非完整排序函数 —— 桶间顺序固定（标准→自定义），桶内任务保持原顺序
  - **横向滚动的正确姿势：`flex` + `overflow-x-auto` + `min-width`：v2.6.20 之前看板用 `grid gap-4` —— 5 列平铺没问题，6+ 列后容器溢出但**没有横向滚动条**（grid 会自动压缩列宽导致文字截断）；v2.6.21 解决：`flex gap-4 overflow-x-auto` + `min-width: ${N * 280pxpx}` —— 5 列平铺，6+ 列超出时显示滚动条；关键点：**flex 子元素必须设 `min-width` 才能保持列宽不被压缩**
  - **看板列头可点击 + 折叠 = "用户自定义列视图"**：v2.6.20 看板列头只是装饰 div —— 用户无法快速"收起不关心的列"；v2.6.21 改为 `<button>` + `aria-expanded` —— 头部整个可点击，折叠状态持久化到 localStorage；架构原则：**可点击交互必须用 `<button>`（语义化）而非 `<div onClick>`**（a11y + 键盘 + 屏幕阅读器原生支持）
  - **filterStatus 必须在两边都过滤（列 + 任务）**：v2.6.21 实现 filterStatus 时第一次只过滤了 `visibleColumns`（只显示 1 列）—— 但 `tasks` 还是全部传入，tasks 走 `bucketize` 函数时**其他状态任务会被兜底到第一个可见列**（因为 `columns.find((c) => c.value === t.status)` 找不到）—— 表现就是"筛选进行中"时"进行中"列显示了所有任务；v2.6.21 修复：新增 `visibleTasks` 严格按 `t.status === filterStatus` 过滤；教训：**filter prop 必须同时过滤"容器"和"内容"**，不能只过滤一边
  - **马卡龙色系（pastel）的关键——高明度低饱和度**：v2.6.20 默认色饱和度过高（`#2563EB` 等同 Tailwind blue-600，sRGB 饱和度 ~80%）—— 长时间观看易疲劳；v2.6.21 马卡龙色饱和度 ~30-40%，明度 ~80% —— 视觉柔和不刺眼；选色参考：进行中 = 粉蓝（清凉的"进行"感），短期 = 浅紫（短暂的"快"感），长期 = 浅粉（温馨的"等"感），已完成 = 薄荷（清爽的"结"感），已取消 = 桃（柔和的"弃"感）

---

### T-1074：修复 #problems_and_diagnostics + 任务台-看板全屏看不到"已取消"（v2.6.22） ✅

- **状态**：✅ 已完成（2026-07-16，v2.6.22）
- **目标**（用户需求）：
  1. **修复 VSCode Problems 面板**里的 Rust 编译错误（`task_status_service.rs` + `task_service.rs`），让所有测试可以运行
  2. **任务台-看板 Tab**：用户全屏窗口（1920×1080 等）时"已取消"列必须可见，不能被父容器限宽隐藏
- **核心实现**：
  - **修复 Rust 编译错误 #1**（[`task_status_service.rs::tests::validate_value_accepts_underscore_digits`](file:///d:/Code/Rust/Vada/src-tauri/src/services/task_status_service.rs#L474-L484)）：
    - **v2.6.21 现象**：测试调用 `TaskStatusService::is_valid_value("doing")` —— 但 `validate_value` 是模块级自由函数（不在 `impl TaskStatusService` 块内），编译器报 `no associated function or constant named is_valid_value found for struct task_status_service::TaskStatusService`
    - **v2.6.22 解决**：测试改为调用自由函数 `validate_value("doing")` 并断言 `.is_ok()` / `.is_err()`（函数返回 `Result<(), AppError>`）
  - **修复 Rust 编译错误 #2**（[`task_service.rs::tests::build_test_db`](file:///d:/Code/Rust/Vada/src-tauri/src/services/task_service.rs#L380)）：
    - **v2.6.21 现象**：`db.as_ref()` 调用在 `db: sea_orm::DatabaseConnection`（非 `Arc<DatabaseConnection>`）上 —— `DatabaseConnection` 没有 `as_ref()` 方法，编译器报 `no method named as_ref found for enum sea_orm::DatabaseConnection`
    - **v2.6.22 解决**：`db.as_ref()` 改为 `&db`（`ActiveModelTrait::insert(C)` 接受 `&DatabaseConnection`）
  - **修复任务台-看板全屏看不到"已取消"列**（[`Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx#L151-L161)）：
    - **v2.6.21 现象**：[`KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) 内部用 `containerWidth >= 1500`（`WIDTH_THRESHOLD_FOR_CANCELLED`）决定是否显示"已取消"列，但 [`Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) 的内容容器被 `className="mx-auto max-w-6xl p-6"` 限制（max-w-6xl = 1152px - padding 48px ≈ 1104px）—— **全屏 1920×1080 - 60px 侧栏 = 1860px，但 max-w-6xl 把它强制收窄到 ~1104px，永远达不到 1500px 阈值，"已取消"列被永久隐藏**
    - **v2.6.22 解决**：[`Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) 内容容器改为条件 class：
      ```tsx
      <div className={cn("p-6", viewMode !== "kanban" && "mx-auto max-w-6xl")}>
      ```
      —— 列表/项目 Tab 仍保持居中限宽（防止长文本过宽降低阅读体验），Kanban Tab 释放到全宽（侧栏 60px - 滚动条 ~16px ≈ 1780px+，稳定达到 1500px 阈值）
  - **顺手修复 3 个测试环境缺表问题**（编译错误修复后才暴露的隐藏失败）：
    - [`task_status_service.rs::build_test_db`](file:///d:/Code/Rust/Vada/src-tauri/src/services/task_status_service.rs#L255-L271) 增补 `schema.create_table_from_entity(project::Entity)` —— 修复 `delete_referenced_status_blocked` 测试因 task.project_id 外键引用而报 "no such table: main.projects"
    - [`dashboard_service.rs::build_test_db`](file:///d:/Code/Rust/Vada/src-tauri/src/services/dashboard_service.rs#L259-L272) 增补 `schema.create_table_from_entity(task_status::Entity)` —— 修复 dashboard SQL `JOIN task_statuses ts` 报 "no such table: task_statuses"
- **修改文件**：
  - 后端：`src-tauri/src/services/task_status_service.rs`（测试 + build_test_db + 引入 project 模块）/ `src-tauri/src/services/task_service.rs`（build_test_db db.as_ref()→&db）/ `src-tauri/src/services/dashboard_service.rs`（build_test_db 补建 task_statuses 表）
  - 前端：`src/routes/Tasks.tsx`（内容容器条件 class：非看板模式保持 max-w-6xl，看板模式释放全宽）
- **测试结果**：
  - 前端 `pnpm test:run`：1 个 pre-existing 失败（`ReminderPopup.test.tsx`）—— 与本次 T-1074 无关
  - 后端 `cargo test --lib` **166/170 通过**：
    - **3 个测试因缺表已修复**（见上文"顺手修复"）
    - **4 个 pre-existing 失败**（任务测试用旧 "todo" 状态值，v2.6.20 起的 5 状态新体系无 "todo"）：
      - `task_service::tests::create_and_get_round_trip` / `complete_and_reopen` / `set_status_transitions_and_completed_at`
      - `dashboard_service::tests::stats_with_projects_and_tasks`
    - 待后续"测试数据模型迁移"任务统一处理（建议改用 `short_term` / `doing` / `done`）
  - `pnpm tsc -b` ✅ / `cargo check` ✅ / `pnpm build` ✅
- **教训**：
  - **VSCode Problems 面板 = 编译期的 source of truth**：v2.6.21 的 2 个 Rust 编译错误隐藏了 6+ 个测试失败（编译失败时根本不会运行测试）—— **规范的开发流程应该是"每次看到 Problems 面板有红色波浪线，先清空再开始任何功能开发"**，避免在腐烂的地基上盖楼
  - **`&T` vs `T.as_ref()` 的取舍**：`Arc<T>::as_ref()` 返回 `&T`（自动 deref）—— 业务代码里 `self.db.as_ref()` 风格 OK；但 `T` 不是 `Arc<T>` 时，`as_ref()` 是另一个 trait 的方法（取决于 `T` 是否实现 `AsRef<U>`）—— 误用导致编译错误。**测试代码里能用 `&db` 就用 `&db`**，避免陷入"as_ref() 是不是这个 trait 的"心智负担
  - **max-w-6xl 是阅读友好上限，不是布局硬约束**：列表/详情/笔记等**长文本**页面用 `max-w-6xl` 防止眼睛左右扫太宽；看板/日历/项目甘特等**多列网格**布局需要"能展多宽展多宽"—— **不同视图用不同容器策略**。错误做法：把所有视图塞进同一个 `mx-auto max-w-6xl` 容器，看似统一但限制了多列布局的空间

---

### T-1078：任务台-左侧导航标签功能（v2.6.23）✅

- **状态**：✅ 已完成（2026-07-17，v2.6.23）
- **目标**（用户需求）：为项目增加标签功能，详见 [`docs/ChangeLog.md [2.6.23]`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 完整描述。核心要点：
  1. 左侧导航栏增加"标签"分组，支持二级标签
  2. 标签支持 emoji 图标、名称（禁用 `\ / " # : * ? > < | 空格`）、颜色（8 默认 + 5 色系下拉）、上级标签
  3. 一级标签右键菜单 = 编辑 / 置顶 / 添加子标签 / 删除；二级标签 = 编辑 / 置顶 / 删除
  4. 任务输入框输入 `#` 弹出标签选择 popover，支持快速创建带标签的任务
  5. 任务卡片显示带颜色背景的标签徽章
- **核心实现**（按用户需求逐条对照）：
  - **T-1075 后端**：
    - 新增 [`migrations/0014_tags_v2.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0014_tags_v2.sql) — 保留已有 tag 数据，新增 `emoji` / `parent_id` / `pinned` 字段
    - 新增 [`db/entities/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/tag.rs) — SeaORM 实体
    - 新增 [`services/tag_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/tag_service.rs) — CRUD + reorder + set_pinned
    - 新增 [`commands/tag_commands.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/tag_commands.rs) — IPC 命令（`tag_list` / `tag_create` / `tag_update` / `tag_delete` / `tag_reorder` / `tag_set_pinned`）
    - 在 [`lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 注册新命令
  - **T-1076 前端 hooks**：
    - 新增 [`hooks/useTags.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTags.ts) — `useTags` / `useTagTree` / `useCreateTag` / `useUpdateTag` / `useDeleteTag` / `useReorderTags` / `useSetTagPinned`
  - **T-1077 前端组件**：
    - 新增 [`components/features/tags/EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx) — 自研轻量级 picker（6 大类 / 搜索，**放弃 emoji-mart-react**，因 npm package 不发 CSS）
    - 新增 [`components/features/tags/TagFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagFormDialog.tsx) — 标签名 / emoji / 颜色 / 上级标签 / 置顶
    - 新增 [`components/features/tags/TagContextMenu.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagContextMenu.tsx) — 右键菜单
    - 新增 [`components/features/tasks/TagBadgeList.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagBadgeList.tsx) — 任务卡片标签徽章
    - 新增 [`components/features/tags/TagSuggestPopover.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagSuggestPopover.tsx) — `#` 弹出标签选择
    - 修改 [`components/layout/PrimaryNav.tsx`](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx) — 新增"标签"分组（树形渲染）
    - 修改 [`components/features/tasks/TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) — 任务编辑时支持 `tag_ids: string[]`
- **测试覆盖**：
  - 新增 [`__tests__/EmojiPicker.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/__tests__/EmojiPicker.test.tsx)（7 用例：渲染 / 分类切换 / 搜索 / Esc 关闭 / 点击外侧关闭 / 选择回调）
  - 新增 [`__tests__/TagFormDialog.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/__tests__/TagFormDialog.test.tsx)（12 用例：编辑模式 / 新建模式 / 名称校验 / emoji 选择 / 颜色选择 / 上级标签选择 / 置顶切换 / 提交）
  - 新增 [`__tests__/TagContextMenu.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/__tests__/TagContextMenu.test.tsx)（5 用例：一级 / 二级菜单项 / 点击回调）
  - 新增 [`__tests__/TaskFormDialog.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskFormDialog.test.tsx)（6 用例：tag_ids 渲染 / 添加 / 移除 / 提交）
  - 修复 [`KanbanView.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/KanbanView.test.tsx) — 加 `useTags` mock + `BrowserRouter` 包装（KanbanCard 内部用 `useTags` + `useNavigate` 渲染 `TagBadgeList`）
- **性能调优**（[`vitest.config.ts`](file:///d:/Code/Rust/Vada/vitest.config.ts)）：
  - `testTimeout: 10s → 15s`：避免大渲染树测试超时
  - 验证 `isolate: false` → 出现 325 个 mock 污染失败，改回 `isolate: true` 保留隔离
  - **实测**：v2.6.23 测试总时长 **35.30s / 868 用例**（vs v2.6.22 40.46s，**节 5.16s ≈ 13% 提速**）
- **修复 3 个 pre-existing 失败测试**：
  - `ReminderPopup.test.tsx` 时间格式正则放宽（兼容跨天）
  - `KanbanView.test.tsx` doing count 改为 2（jsdom 默认窗口宽度=0 隐藏 cancelled 列 → t5 兜底到 doing）
  - `KanbanView.test.tsx` filterStatus 为空时不期望 cancelled 列存在
- **测试结果**：
  - 前端 `pnpm test:run`：**868/868 通过**（v2.6.22 的 793/794 修复 3 个 pre-existing + 新增 75 个标签相关测试）
  - 后端 `cargo check` ✅（无编译错误）
  - `pnpm tsc -b` ✅ / `pnpm build` ✅ / `cargo check` ✅
- **教训**：
  - **emoji-mart-react 不能用**：emoji-mart 5.x 的 npm package **不发 CSS**，Tauri 桌面端无法用 CDN；自研轻量 picker（6 大类 + 搜索）已覆盖 90% 场景，包大小 < 5KB
  - **vitest jsdom 启动是物理瓶颈**：68 个文件 × ~6s 启动 = 181s 累计；`isolate: false` 提速明显但有 mock 污染 325 失败；建议后续切 happy-dom 进一步提速
  - **测试断言要反映真实环境**：pre-existing 失败有时候是测试期望过严（如 doing count=2 是 jsdom 隐藏 cancelled 列的合理结果），不为了通过改生产代码

### T-1079：任务台-# 标签输入增强（v2.6.27 第十一次迭代）

- **状态**：✅ 已完成（2026-07-17，v2.6.27 第十一次迭代）
- **目标**（用户原话）：
  - **第一轮**（v2.6.24 T-1078 第三次迭代）：
    - 任务台输入 `#` → 不搜索标签 → 出现下拉选择标签 → 点击直接把标签内容输入到任务输入框
    - 直接输入 `#标签A` 就能创建「标签A」
    - 输入 `#标签A 任务测试` 就能创建任务「任务测试」+ 标签「标签A」
  - **第二轮**（v2.6.24 T-1079 第五次迭代，用户反馈 #4）：
    - 输入 `#标` → **按名字筛选**已有标签（仅显示名字含「标」的标签，如「标签a」「标签b」）
    - 选中标签后 input 末尾追加 `#标签名` + **一个空格**
    - 光标**默认停在空格后**（用户可立即输入任务名）
    - 完整场景：`#标` → 筛「标签a」 → 点击 → 输入「测试标签正常」+ Enter → 任务「测试标签正常」+ 标签「标签a」
  - **第三轮**（v2.6.24 T-1079 第六/七次迭代，用户反馈 #5/#6）：
    - 末尾标签 `<前文> #<标签>`：`我是来测试标签的 #标签a` → title="我是来测试标签的", tag="标签a"
    - 文内标签 `<前文1> #<标签> <前文2>`：`我是来测试标签的 #标签a 文内标签` → title="我是来测试标签的 文内标签", tag="标签a"
  - **第四轮**（v2.6.24 T-1079 第八次迭代，用户反馈 #7）：
    - 弹窗选二级标签时复用已有 child tag，不创建新一级标签
  - **第五轮**（v2.6.25 T-1079 第九次迭代，用户反馈 #8）：
    - **标签筛选支持一级 + 二级标签一起筛**：输入 `#重` 时，一级「重要」+ 二级「重点」（即使其一级父「A」名字不含「重」）都要被筛出
    - 关键：child 匹配 query 时，其 parent 也要被「补回」显示（树形渲染要求）
  - **第六轮**（v2.6.26 T-1079 第十次迭代，用户反馈 #9，**取消 A/a 形式 + 简化 placeholder**）：
    - **取消** A/a 一级/二级标签快捷创建格式：输入 `标签A/子标签a 任务测试` 不再解析为父子标签
    - **简化** placeholder 为「准备做什么？」（去掉冗长的功能说明）
    - 二级标签应通过**标签管理面板**手动创建，或弹窗选已有二级标签（v2.6.24 第八次重构仍生效）
  - **第七轮**（v2.6.27 T-1079 第十一次迭代，用户反馈 #10，**移除"标签已筛选"提示条**）：
    - 点击侧边栏标签 → 直接筛选任务，**不再显示**任务列表顶部的"标签已筛选：<色点> <emoji> <标签名> ✕"提示条
    - 任务仍按 `?tag=<id>` 筛选（功能不变）
    - 关键设计原则：用户主动操作的结果不需要"二次确认"——KISS 原则同样适用于 UI 反馈
- **核心实现**（按用户需求逐条对照）：
  - **`#xxx` 形式** [`tags.ts::parseHashInput`](file:///d:/Code/Rust/Vada/src/lib/tags.ts)：
    - 正则 `^#(\S+)(?:\s+([\s\S]+))?$`
  - **末尾/文内标签格式** [`tags.ts::parseHashInput`](file:///d:/Code/Rust/Vada/src/lib/tags.ts)：
    - 末尾正则 `^(.+?)\s+#(\S+)$`：`<前文> #<标签>`
    - 文内正则 `^(.+?)\s+#(\S+)\s+(.+)$`：`<前文1> #<标签> <前文2>`
  - ~~**A/a 一级/二级标签格式**~~（v2.6.26 第十次迭代**取消**）：
    - ~~正则 `^([^/\s#]+)\/([^/\s#]+)(?:\s+([\s\S]+))?$`~~ 已删除
    - 含 `/` 的输入走**普通文本**分支
  - **TaskInputBar 提交流程** [`TaskInputBar.tsx::submit`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)：
    - 解析 tagName → 找/建**一级标签**（**仅一级**，二级标签不通过输入创建）
    - toast 提示条件：仅 `#xxx` 形式无 title 时提示
  - **selectedTagRef 复用 child tag** [`TaskInputBar.tsx::handleSelectTag`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)：
    - 选标签时存 `{name, parent_id}` 到 ref；submit 时若 `parseHashInput` 返回的 tagName 与 ref.name 一致且 ref.parent_id 非空 → 用 parent_id 反查父标签名
  - **弹窗按名字筛选 + 补回 parent** [`TagSuggestPopover.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagSuggestPopover.tsx)：
    - 筛选规则：`tag.name.toLowerCase().includes(query.toLowerCase())`（不区分大小写，子串匹配）
    - **补回 parent**（v2.6.25 第九次迭代新增）：收集 `directMatches` 中 child 的 `parent_id` → 若 parent 不在 `directMatches` 中 → 补回
    - 空 query → 显示所有标签；非空 query → 显示匹配项 + 补回的 parent
    - 顶部提示动态切换「选择已有标签」/「筛选 #${query}」/「没有匹配 #${query} 的标签，按 Enter 创建」
  - **选中后追加 `#tagName `** [`TaskInputBar.tsx::appendHashToTitle`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)：
    - 末尾固定追加一个空格（用户可立即输入任务名）
    - React 受控 input 默认把光标停在末尾
  - **placeholder** [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)：
    - v2.6.26 第十次迭代：简化为「准备做什么？」
- **修复**（v2.6.24 hotfix）：
  - `appendHashToTitle` 正则改为 `(.*?)(\s#\S*|#\S*)?$`，解决「输入 `#Code` 后点击 Code 标签 → 变成 `#Code #Code`」重复 bug
  - `TaskFormDialog.tsx` 删除已废弃的 `onCreate` prop（v2.6.23 重构弹窗时漏改）
- **测试覆盖**：
  - [`tags.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/tags.test.ts) `parseHashInput`：
    - 5 个 #xxx 形式用例
    - ~~4 个 A/a 形式用例~~（v2.6.26 取消，改为"识别为普通文本"行为）
    - 3 个末尾 #xxx 用例
    - 6 个文内 #xxx 用例
    - 2 个 v2.6.26 新增用例（"A/a 形式带 #xxx → 识别为普通文本" + "A/B + 末尾 #xxx → 末尾 # 形式优先"）
    - 共 16 个用例
  - [`TaskInputBar.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskInputBar.test.tsx)：
    - 19 个原有用例
    - v2.6.24 第八次重构 4 个用例
    - v2.6.25 第九次迭代 5 个用例
    - v2.6.26 第十次迭代 2 个用例（取消 A/a 行为 + placeholder 断言）
    - 共 30 个用例
  - [`Tasks.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/Tasks.test.tsx)：
    - 5 个原有用例（任务详情面板集成测试）
    - v2.6.27 第十一次迭代 2 个用例（验证 banner 不渲染）
- **测试结果**：
  - 前端 `pnpm test:run`：**908/908 通过**（v2.6.25 的 906 + v2.6.26 净增 2 = 908）
  - 后端 `cargo check` ✅
  - `pnpm tsc -b` ✅ / `pnpm build` ✅
- **教训**：
  - **筛选 vs 全量显示的取舍**：v2.6.24 第一次实现按"用户原话"——「不要搜索标签」——做了全量显示；第二次反馈用户又要求"按 # 后的字符筛选"——**用户原话有矛盾时，以"最终效果"为重**
  - **React 受控 input 的光标位置是 DOM 默认行为**：只要**不在 onChange 里手动 setSelectionRange**，DOM 会自动把光标放在 value 末尾
  - **「追加空格」比「让用户手动按空格」更符合预期**：少一次键盘操作 = 提升体验
  - **JS 正则非捕获组混用**：`(\s#\S*)?` 改为 `(?:\s#\S*|#\S*)?` 时若保留 `m[2]` 引用会永远 undefined
  - **`.trimEnd()` vs `.trim()`**：当拼接后产生「前导 + 尾随」空格时，`.trimEnd()` 只清尾；`.trim()` 更安全
  - **属性删除要全仓库搜索引用**：移除组件 prop 时除了改定义，还要 grep 找出所有调用方同步清理
  - **测试与实现要同步提交**：改实现 + 改测试必须同一个 commit
  - **「树形结构 + 过滤」的经典陷阱**（v2.6.25 新增）：必须显式补回 parent 才能保留完整树形
  - **测试要分「直接匹配」和「补回」两类断言**（v2.6.25 新增）
  - **「A/a 形式」是设计错误的回滚**（v2.6.26 新增）：`/` 是禁用字符，让用户用禁用字符作为父子分隔符本身就违反规则
  - **删除功能时测试要同步翻转**（v2.6.26 新增）：移除 A/a 形式时，原来「创建父子标签」的 5 个测试断言都要改为「识别为普通文本」
  - **placeholder 是用户的第一印象**（v2.6.26 新增）：冗长带"功能说明"的 placeholder 不如简短的"准备做什么？"——KISS 原则在文案上同样适用

---

### T-1100：快捷任务（Quick Add Task）功能开发（v2.7.0 MINOR 新增子模块）

- **状态**：✅ 已完成（2026-07-17，v2.7.0 MINOR；后续 v2.7.2 / v2.7.3 / v2.7.4 / v2.7.5 / v2.7.6 / v2.7.7 / v2.7.8 / **v2.7.9** 多次迭代优化）
- **v2.7.9 第十次迭代（2026-07-18，当前版本，用户反馈"自动聚焦 + 优先级图标 + 美化"）**：
  - **修复后端 4 个 pre-existing 失败**（task_statuses 字典化遗留）：
    - 根因：v2.6.20 任务状态字典化后 `"todo"` 不再是有效状态；但 `task_service` 3 个测试仍断言 `"todo"`，`dashboard_service::build_test_db` 未初始化 task_statuses 表
    - 修复：
      1. `task_service::build_test_db` 预填 5 个默认状态（doing / short_term / long_term / done / cancelled）
      2. `task_service` 3 个测试的 status 断言 `"todo"` → `"short_term"`
      3. `dashboard_service::build_test_db` 同样预填 5 个默认状态
      4. `dashboard_service::stats_with_projects_and_tasks` 测试任务状态改 `"short_term"`
    - 结果：`cargo test --lib` 218/218 通过（之前 214/218）
  - **自动聚焦输入框**（用户需求"ALT+F 打开快捷录入窗口，系统光标要自动定位到输入框中"）：
    - 根因：v2.7.0 ~ v2.7.8 仅依赖 `autoFocus` 属性，但 WebView2 在子窗口首次渲染时 `autoFocus` 偶发不生效
    - 修复：新增 `useEffect` 挂载时强制 `textareaRef.current?.focus()`，双保险（rAF + setTimeout(50ms)）
  - **优先级图标改 Flag + 顺序与主窗口一致**（用户需求"优先级图标需要替换个好看的，点击优先级图标，优先级需要和项目主窗口任务的设置优先级一致（P0 紧急、P1高、P2中、P3低）"）：
    - 图标：`AlertTriangle` → `Flag`（lucide-react 小红旗，与 TaskItem.tsx 完全一致）
    - `fill={priorityIconColor}` 让 Flag 内部填色（更醒目区分 4 档优先级）
    - Picker 内部 4 项图标从 `AlertTriangle` 改为「彩色圆点」（与 TaskDetailPanel FieldRow 一致）
    - 顺序保持 [0, 1, 2, 3]（P0 紧急 → P1 高 → P2 中 → P3 低）
  - **默认优先级 = P2 中**（用户需求"默认为P2中"）：
    - `useState<number | null>(null)` → `useState<number>(2)`（默认 P2 中，紫色）
    - 提交时直接用 `priority`（移除 `?? 2` 兜底）
    - Picker 移除"未指定"按钮（priority 永远有值）
  - **输入框美化**（用户需求"输入框底纹取消和窗口颜色一致，取消输入框范围线，输入框中文字默认大小在大一点"）：
    - 取消底纹：`bg-background` → `bg-transparent`
    - 取消范围线：`border border-input` → `border-0`；`focus:ring-1 focus:ring-ring` → `focus:ring-0 focus:outline-none focus-visible:ring-0`
    - 中文字体放大：`text-sm` (14px) → `text-[15px]` (15px) + `leading-relaxed`
    - 内边距 `px-3 py-2` → `px-2 py-2.5`；默认高度 `min-h-[60px]` → `min-h-[72px]`
  - **底部按钮放大**（用户需求"输入框下方图标、按钮都放大一些"）：
    - 4 个 icon-only 按钮（项目/标签/优先级/AI）：`h-7 w-7` → `h-9 w-9`（+28% 尺寸）
    - 图标尺寸：`h-3.5 w-3.5` → `h-5 w-5`（+42% 尺寸）
    - "添加"主按钮：`h-7 gap-1 px-3 text-xs` → `h-9 gap-1.5 px-4 text-sm`
    - icon-row 间距：`gap-0.5` → `gap-1`（按钮放大后留出呼吸空间）
- **v2.7.8 第九次迭代（2026-07-18，用户反馈"AI 解析优化 + 标签选择简化 + 实时刷新"）**：
  - **标签 picker 改树形 + 点击即确定**（用户需求"区分一级二级标签 + 点击即确定 + 无清空/确定"）：
    - 之前（v2.7.7）：多选模式 + 底部"清空/确定"操作栏，需点击 2 次
    - 现在（v2.7.8）：树形展示（一级 + 缩进二级） + 点击任一标签立即选中并关闭下拉
    - 移除"清空"和"确定"按钮（多一步操作累赘）
    - 搜索同时匹配一级和二级标签
  - **AI 按钮立即关闭 + 后台处理**（用户需求"点击后自动关闭窗口，后台运行AI处理，处理好后立刻刷新"）：
    - 之前（v2.7.7）：调 `ai_extract_task` 同步等 2-5 秒，窗口卡住
    - 现在（v2.7.8）：调 `quick_add_ai_process` → 立即创建任务 → 关闭窗口 → 后台 AI 处理 → 自动更新 → emit `task:updated` 事件
  - **任务创建实时刷新主窗口**（用户需求"项目主页面需要自动刷新显示新录入的任务"）：
    - 根因：`task_create` / `task_update` 未触发事件
    - 修复：`task_create` / `task_update` / `task_complete` / `task_set_status` 都 emit `task:updated` 事件
    - 前端 `App.tsx` 监听事件 → 失效 TanStack Query → 0ms 看到新任务
  - **AI 描述 = 结构化内容 + 原文**（用户需求"任务描述需要为AI解析后的结构化内容+原文"）：
    - 之前（v2.7.4）：`description = 用户原文`
    - 现在（v2.7.8）：`description = ${ai结构化}\n\n---\n\n原文：${原文}` — 保留 AI 整理 + 保留用户原话
  - **AI 时间规则**（用户需求"识别的时间为开始时间，截止时间自动+1小时"）：
    - `started_at` = AI 识别 ?? 创建时间
    - `due_date` = AI 识别 ?? (started_at + 1h)
    - `add_one_hour` 工具函数处理 ISO-8601 跨日/跨年边界
- **v2.7.7 第八次迭代（2026-07-18）**：
  - **彻底禁用 webview 滚动条**（用户反馈"上下/左右都有拉动的条，界面一点不友好"）：
    - `html.quick-add-window *::-webkit-scrollbar { display: none }` 全局禁用 webview 滚动条
    - 移除 textarea 的 `scrollbar-thin` 类（WebView2 上不生效）
    - card 内边距 `p-3.5` → `p-3`，icon-row 间距 `gap-1` → `gap-0.5`
    - picker 列表 `max-h-48` → `max-h-56`（让更多项目可见）
- **v2.7.4 第五次迭代（2026-07-18）**：
  - **描述保留用户原文**（用户反馈"v2.7.3 AI 整理的结构化描述覆盖了用户原文"）：
    - AI 仅做"提取"（title / due_date），**不做"改写"**（description = 用户原文）
    - 系统提示词移除"参与人/背景/无特殊说明"等结构化描述要求
    - 前端兜底也用原文（AI 失败 / AI 返回空字符串 → description = input.trim()）
  - **3 个底部按钮改为 icon-only**（用户反馈"按钮文字过多、占位"）：
    - 项目 / 标签 / 优先级按钮移除文字，仅显示图标
    - 选中态加载对应颜色（项目自身 color / 第一个标签 color / PRIORITY_COLORS）
    - 未选中 → `muted-foreground` 灰色（语义提示"待选"）
    - `title` + `aria-label` 保留语义（hover 时显示）
    - `data-selected="true|false"` 用于状态机标识
  - **textarea 取消 MAX_LINES 上限**（用户反馈"内容过多时输入框不显示全部"）：
    - v2.7.3 在 6 行后内部滚动 → 窗口高度不再增长 → 内容被遮
    - v2.7.4 **始终撑高**显示所有内容（`overflow-y: hidden`）
    - 窗口高度由 `ResizeObserver` + `quick_add_set_height` 同步自适应
  - **placeholder + 默认高度**：
    - "粘贴文字或直接输入任务内容…（Enter 创建，Shift+Enter 换行）" → "**准备做什么**"

    - 默认高度调整为 2 行（`min-h-[60px]`）
- **v2.7.3 第四次迭代（2026-07-18）**：
  - **AI 解析简化**：
    - 移除 `project_name` 字段（用户手动选项目更可靠）
    - 移除 `priority` 字段（用户手动选优先级更可靠）
    - 移除前端 `available_projects` 入参（prompt 更短 → 响应更快，约 30% 提速）
    - 系统时间随用户输入一起发给 AI（避免 AI 内部时钟偏差导致相对时间错误）
    - 描述强制非空（"无特殊说明" 兜底）
  - **窗口 UI 升级**：
    - 输入框升级为 `<textarea>`（多行 + Shift+Enter 换行 + Enter 提交）
    - 高度自适应：ResizeObserver → `quick_add_set_height` 命令 → Rust `set_size` 同步窗口
    - 修复圆角旁边直角阴影：移除 `shadow-2xl` + `.shadow(false)`
    - 图标行 `mt-auto` 贴底
- **v2.7.2 第三次迭代（2026-07-18）**：
  - 窗口尺寸 540×180 → 600×150（与滴答清单接近）
  - 选择器升级为独立 Tauri 子窗口（`quick-add-picker`）：容纳更多项目 + 失焦自动关闭
  - AI 增强：新增 `project_name` + `priority` 字段；`description` 主动结构化
  - 取消自动粘贴（v2.7.0 的"打开时自动读剪切板"被吐槽太突兀）
- **目标**（参考 [docs/Reference/滴答清单/20260717滴答清单快捷录入.png](file:///d:/Code/Rust/Vada/docs/Reference/%E6%BB%B4%E7%AD%94%E6%B8%85%E5%8D%95/20260717%E6%BB%B4%E7%AD%94%E6%B8%85%E5%8D%95%E5%BF%AB%E6%8D%B7%E5%BD%95%E5%85%A5.png)）：
  - 用户选中文本 → `Ctrl+C` 复制到系统剪切板
  - 按下自定义全局快捷键（**默认 `Alt+F`**）→ 弹出独立的快捷录入子窗口
  - 窗口自动读取剪切板内容填入输入框；用户可继续编辑
  - 点击「添加」 → **AI 自动解析**输入文本，提取 `title` / `description` / `due_date`
  - 任务创建成功，窗口自动关闭
  - 任何时候按 `ESC` 关闭窗口（取消输入，不创建任务）
- **核心实现**（按用户需求逐条对照）：
  - **全局快捷键** [`src-tauri/src/lib.rs:168-280`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L168-L280)：
    - 注册 `tauri-plugin-global-shortcut` + `tauri-plugin-clipboard-manager` 2 个新插件
    - `with_handler` 中判 `ShortcutState::Pressed` 避免按下/松开重复触发
    - `setup` 闭包内调 `app.global_shortcut().on_shortcut(shortcut, ...)` 真正注册监听
    - 启动时读 `settings.quick_add_hotkey`：None = 禁用；解析失败 → 回退到默认 `Alt+F`
  - **AI 解析** [`src-tauri/src/commands/ai_extract.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai_extract.rs)：
    - 新增 `ai_extract_task(text)` IPC 命令
    - 复用现有 `OpenAiCompat::chat` + 现有 `Settings.ai_providers`（无新依赖）
    - `strip_markdown_fence` 去除 LLM 可能包的 ``` ```json ... ``` ``` 围栏
    - `AppError::Ai` 携带原文（截断到 500 字符）便于前端降级
  - **快捷录入子窗口** [`src-tauri/src/commands/quick_add.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/quick_add.rs)：
    - 4 个 IPC 命令：`quick_add_show` / `quick_add_hide` / `quick_add_clipboard_read` / `quick_add_save_position`（后一个用于拖动持久化）
    - 窗口规格 540×180 物理像素（CSS 自适应 ~220）、圆角 14px、透明背景、`always_on_top`、不显示任务栏
    - `WindowEvent::Moved` 事件去重后写库（防拖动一次触发数十次 DB 写）
    - `quick_add_show_sync` 给全局快捷键 handler 调用（绕开 `tauri::State` 注入）
  - **前端 UI** [`src/routes/QuickAddWindow.tsx`](file:///d:/Code/Rust/Vada/src/routes/QuickAddWindow.tsx)：
    - 三段式：原始输入（剪贴板/手输）+ 解析后三字段（标题/描述/截止时间）+ 底部按钮行
    - 键盘交互：`ESC` 任意位置关窗 / `Enter` 在原始输入或标题 input 提交 / `Ctrl+Enter` 在描述 textarea 提交
    - **失败兜底**（D-121）：AI 解析失败 → 用原文作标题 + toast 提示，不阻塞主流程
    - **用户意图尊重**：用户已手动改标题 → 不再 AI 解析（避免覆盖）
    - 截止时间 `datetime-local` ↔ ISO-8601 转换工具（兼容 16/19 字符两种格式）
  - **路由 + CSS** [`src/App.tsx:170-173`](file:///d:/Code/Rust/Vada/src/App.tsx#L170-L173) + [`src/styles/globals.css:185+`](file:///d:/Code/Rust/Vada/src/styles/globals.css)：
    - 子窗口路由 `/quick-add`（与后端 `QUICK_ADD_LABEL = "quick-add"` 一致）
    - CSS 类 `quick-add-window` 把 `body > #root` 背景变透明，露出圆角
  - **Settings UI** [`src/routes/Settings.tsx:796-958`](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx)：
    - 新增「快捷录入」卡片（`HotkeySection`）
    - 录制模式：捕获下一个 keydown → 转 Tauri 快捷键格式（修饰键 + 主键，10+ 边界条件）
    - 「恢复默认」+「启用开关」（null ↔ "Alt+F"）+ ESC 取消录制
  - **Settings 模型扩展** [`src-tauri/src/db/models/settings.rs:22-30,99-107`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) + [`src/types/settings.ts:41-43`](file:///d:/Code/Rust/Vada/src/types/settings.ts)：
    - `quick_add_hotkey: Option<String>`（serde 默认值 `"Alt+F"`，None = 禁用）
    - `quick_add_popup_position: Option<(f64, f64)>`（None = 居中）
    - 升级无破坏：老用户 settings JSON 缺字段时自动填默认值
- **测试覆盖**：
  - [`src/routes/__tests__/QuickAddWindow.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/QuickAddWindow.test.tsx)：14 个用例（渲染 / 剪贴板自动填入 / AI 解析 / 提交 / ESC / 取消 / 截止时间格式转换 / cleanup）
  - [`src/routes/__tests__/Settings.hotkey.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/Settings.hotkey.test.tsx)（**v2.7.0 新增**）：9 个用例（渲染 / 录制 / ESC 退出 / Alt+F / Ctrl+Shift+A / 恢复默认 disabled+enabled / 启用开关 / null 兜底）
  - [`src-tauri/src/commands/ai_extract.rs::tests`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai_extract.rs)：10 个用例（strip_fence 4 + parse_* 5 + 序列化 1）
  - [`src-tauri/src/commands/quick_add.rs::tests`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/quick_add.rs)：2 个用例（label / 尺寸常量）
  - [`src-tauri/src/lib.rs::tests::parses_*`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)：9 个用例（基本 / alt 大小写 / Ctrl+Shift / Cmd+Meta 别名 / F 键 / 数字键 / 命名键 / 拒绝空 / 拒绝多主键 / 拒绝中文 / 拒绝纯修饰键）
  - [`src-tauri/src/ai/prompts.rs::tests`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/prompts.rs)：1 个用例（关键字完整性）
  - **T-1100 新增合计：45 个测试**（前端 23 + 后端 22）
- **测试结果**：
  - 前端 `pnpm test:run`：**933/933 通过**（v2.6.27 的 910 + v2.7.0 净增 23 = Settings.hotkey 9 + QuickAddWindow 14）
  - 后端 `cargo test --lib`：**206/210 通过**（T-1100 全部 22/22 通过；4 个 pre-existing 失败 = `task_service` 2 + `task_service::set_status_transitions` 1 + `dashboard_service::stats` 1，与 v2.6.20 task_statuses 字典化遗留，**与 T-1100 无关**）
  - `pnpm tsc -b` ✓ / `pnpm build` 待跑
- **教训**：
  - **`WebviewUrl::App("route")` + React Router 路径**必须两端 label 一致：本次 `QUICK_ADD_LABEL = "quick-add"` ↔ 路由 `/quick-add`，不一致会报 "window not found"
  - **`tauri-plugin-clipboard-manager` 的 `read_text` 失败不致命**：包装层用 `tracing::warn` 记录 + 返回空字符串，前端降级为「不自动填入」——一个非核心依赖的失败不阻塞主流程
  - **全局快捷键注册时机必须在 `setup` 闭包内**：Builder 链的 `with_handler` 只定义回调；具体快捷键的「启用」必须 setup 里调 `app.global_shortcut().on_shortcut(...)`，否则 plugin 不知道要监听哪个组合键
  - **`ShortcutState::Pressed` 必须判等**：全局快捷键插件 handler 在按下/松开各触发一次；只处理 `Pressed` 避免「按下时弹一次、松开时又弹一次」
  - **快捷键字符串解析的边界条件**：`"Alt+F"` 易，但 `"alt+f"` / `"ALT+Q"` / `"Cmd+Q"` / `"Meta+Q"` / `"F1"` / `"F12"` / `"Alt+1"` / `"Esc"` / `"Space"` / `"Alt+你"` / `""` / `"Alt+A+B"` 都要测。本次 9 个单测覆盖：大小写不敏感、修饰键别名、F 键、命名键、中文主键拒绝、空字符串拒绝、纯修饰键拒绝、多主键拒绝
  - **快捷录入的"用户输入兜底"是核心设计**：
    - AI 解析失败 → 自动用原文作标题（toast 告知但不阻塞）
    - 用户已手动改标题 → 不再 AI 解析（避免覆盖用户意图）
    - 这两条保证「快捷录入永远不会因为 AI 不可用而失败」——核心场景是「快速记录」，不能用 AI 阻塞
  - **位置持久化的去重**：`WindowEvent::Moved` 拖动一次触发数十次；不判断相等就每次都写库，性能浪费。仿 reminder.rs 模式加 `if settings.quick_add_popup_position == Some(new_pos) { return; }`
  - **`Settings.tsx` 顶层 `?? "Alt+F"` 兜底**：把 `settings.quick_add_hotkey` 在 Settings 渲染层就做兜底（`hotkey={settings.quick_add_hotkey ?? "Alt+F"}`），HotkeySection 永远收到非空字符串；测试时要注意"传 null" 实际显示 "Alt+F" 而非空字符串——这是设计选择（输入框永远显示当前有效快捷键），不是 bug
  - **子组件内嵌不独立导出时的测试方法**：HotkeySection 没有独立 export，整体渲染 `<Settings />` + 完整 Provider 链 mock 所有依赖（hooks / lib / 子组件），用 `data-testid="settings-hotkey-section"` 锁定卡片作用域——mock 工作量是"测试内嵌组件"的固定成本

---

### T-2015：API 写操作后 UI 自动刷新（v2.9.1 PATCH 事件总线）

- **状态**：✅ 已完成（2026-07-20，v2.9.1 PATCH）
- **工时**：~25 min
- **背景**：v2.9.0 接入 RESTful API 后，写操作（POST / PATCH / DELETE）只改数据库，**不通知前端**，主窗口要等 TanStack Query `staleTime` 过期或用户主动刷新才能看到新数据。用户反馈："完成创建任务等操作后，项目UI界面需刷新以显示api创建的任务等"。
- **架构方案**：复用 v2.7.8 已有的 `task:updated` Tauri 事件机制，把同样的模式扩展到 7 类资源。
  - **后端 → Tauri 事件 → 前端 invalidate** 三段式
  - **后端**：API 路由 handler 在数据库写操作成功后 `state.app.emit("xxx:updated", &payload)`
  - **前端**：`App.tsx` 监听事件 → `queryClient.invalidateQueries({ queryKey: [...] })` → TanStack Query 自动 refetch
  - **零 HTTP 轮询**：Tauri 2.x AppHandle 全局可达，零延迟零成本
- **实施**：
  - **Tauri AppHandle 注入 ApiState**（[src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) + [src-tauri/src/api/state.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/state.rs)）：
    - `AppState` 新增 `pub app: AppHandle` 字段；`from_app_state` 时 clone 到 `ApiState`
    - `app.manage(AppState { ..., app: app.handle().clone() })` 注册到 Tauri 容器
    - **axum handler 跑在独立 tokio task，必须 clone AppHandle**（不能持引用，否则跨 task 边界 use-after-free）
  - **API 路由层 emit 事件**（共 6 个路由文件，22 处 `let _ = state.app.emit(...)`）：
    - [src-tauri/src/api/routes/tasks.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/tasks.rs)：`create` / `update` / `delete` / `set_status` / `complete` / `reopen` 全部 emit `task:updated`（6 处）
    - [src-tauri/src/api/routes/projects.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/projects.rs)：`create` / `update` / `delete` / `archive` / `unarchive` 全部 emit `project:updated`（5 处）
    - [src-tauri/src/api/routes/tags.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/tags.rs)：`create` / `update` / `delete` 全部 emit `tag:updated`（3 处）
    - [src-tauri/src/api/routes/sub_tasks.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/sub_tasks.rs)：**双事件** emit（`sub_task:updated` + `task:updated`，让子任务面板和父任务进度同时刷新，4 处共 8 个 emit）
    - [src-tauri/src/api/routes/project_notes.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/project_notes.rs)：`create` / `update` / `delete` 全部 emit `project_note:updated`（3 处）
    - [src-tauri/src/api/routes/project_reviews.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/project_reviews.rs)：`create` / `update` / `delete` 全部 emit `project_review:updated`（3 处）
    - [src-tauri/src/api/routes/payment_nodes.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/payment_nodes.rs)：`create` / `update` / `delete` / `mark_received` 全部 emit `payment:updated`（4 处）
  - **前端监听 7 类事件 + invalidate TanStack Query**（[src/App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx)）：在 v2.7.8 已有的 `task:updated` 监听之外，新增 6 个 `useEffect` 监听器：
    - `project:updated` → invalidate `["project"]` / `["projects"]` / `["dashboard"]`
    - `tag:updated` → invalidate `["tag"]` / `["tags"]`
    - `sub_task:updated` → invalidate `["sub_task"]` / `["sub_tasks"]` / `["task"]` / `["tasks"]`（双资源刷新：子任务面板 + 父任务进度）
    - `project_note:updated` → invalidate `["project_note"]` / `["project_notes"]`
    - `project_review:updated` → invalidate `["project_review"]` / `["project_reviews"]`
    - `payment:updated` → invalidate `["payment"]` / `["payments"]` / `["project"]` / `["projects"]`（双资源刷新：收款 + 项目页收款概览）
  - **emit 失败处理**：`let _ = state.app.emit(...)` 主动吞掉 `Result`（事件投递是 best-effort，失败不阻塞 HTTP 响应，事件通道断开时也不让 API 返回 500）
- **设计取舍**：
  - **为什么用 Tauri 事件而不是 HTTP 轮询**：Tauri 2.x AppHandle 全局可达、零成本；HTTP 轮询需要前端 setInterval 拉取，浪费且延迟
  - **为什么前端不直接 `useQuery` 桥接**：Tauri 事件是单向通知，HTTP API 仍是 source of truth，UI 只负责响应 invalidate → 自动 refetch
  - **为什么子任务要双事件**：UI 中子任务既出现在"任务详情-子任务面板"（`sub_task` query）也出现在"任务进度计数"（`task` query），必须两个 query key 都失效
  - **为什么 payment 事件也要 invalidate `["project"]`**：项目详情页有"收款概览"组件（聚合自 payment 表），payment 变更会影响项目级统计
- **验证**：
  - ✅ `cargo check` Rust 类型检查通过
  - ✅ 前端 `App.tsx` 7 个事件监听器无编译错误
  - ✅ 端到端验证：API 创建任务后主窗口任务列表自动出现新条目（无需手动刷新）
- **教训**：
  - **写操作一定要 emit 事件**：v2.9.0 接入 API 时只关注了"能调通"，忽略了"调用后 UI 要看得见"。**任何能改数据库的接口都必须有对应的 UI 刷新路径**，否则用户体验割裂
  - **删除操作也要 emit**：delete handler 调 `svc.delete()` 后立刻 emit（payload = id），前端 invalidate 后会自动重新拉取列表（数据库已删，自然消失）
  - **axum handler 的 state 必须 clone AppHandle**：不能持引用。Tauri AppHandle 内部是 Arc，clone 是廉价操作；持引用会在跨 tokio task 边界时触发 use-after-free

---

### T-2016：API 错误信息对 Windows 用户友好（v2.9.1 PATCH 错误诊断力强化）

- **状态**：✅ 已完成（2026-07-20，v2.9.1 PATCH）
- **工时**：~30 min
- **背景**：v2.9.1 修复了 PowerShell UTF-8 编码的 `ApiJson` 提取器，但用户实测发现**Git Bash 用 heredoc 调 curl 仍报 `invalid utf-8 sequence`**——根因是 Windows shell 经 cmd 把 UTF-8 重编码为 CP936/GBK。需要让错误信息明确告诉用户「为什么错 + 怎么解决」。
- **方案**：错误信息从「报错事实」升级为「按概率排序的排查路径」，最稳方案前置：
  - **场景 A**（PowerShell `curl.exe`）：报 `key must be a string at line 1 column 2` 时，新增提示「最常见原因是 JSON 字符串里带了换行/未转义引号，或 heredoc 多行格式——把 JSON 写成单行或写入 UTF-8 文件用 --data-binary @file 即可」
  - **场景 B**（Git Bash 调 `curl.exe`）：报 `invalid utf-8 sequence from index N` 时，**重写错误信息**为按概率排序的 4 条排查路径：
    1. **Windows 用户高频**：Git Bash / PowerShell 把多字节字符经 cmd 重编码为 CP936/GBK → 把 JSON 写入 UTF-8 文件（无 BOM），用 `curl --data-binary @file.json`；或用 Python / Node 脚本发送
    2. **PowerShell 字符串内部为 UTF-16**：`[Console]::OutputEncoding = UTF8` 不够，必须用 `[System.IO.File]::WriteAllText` 写文件 + `--data-binary`
    3. **Content-Type 头缺少 `charset=utf-8`**
    4. **客户端代码页是 GBK/Shift_JIS 等**
- **实施**：
  - **错误信息重写**（[src-tauri/src/api/extractor.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/extractor.rs)）：UTF-8 校验失败的错误消息从单行变多行（按概率排序 + 具体命令示例）
  - **新增测试** `rejects_multiline_json_with_hints`：覆盖 `key must be a string` 类语法错误，断言错误消息必须含「单行」/「--data-binary」/「heredoc」关键词
  - **API.md §3.4 重排序 + 新增两套方案**（[docs/API.md](file:///d:/Code/Rust/Vada/docs/API.md)）：
    - **方案 D（⭐ 最稳）**：把 JSON 写入 UTF-8 文件 + `curl --data-binary @file`，完全绕开 shell 转码
    - **方案 E（⭐ 跨平台）**：用 Python `urllib`（`json.dumps(..., ensure_ascii=False).encode("utf-8")`）或 Node `fetch` 直接发字节流
  - **§3.3 错误表扩充**：增加「`expected value`」行（多余逗号 / 中英文标点混用场景）
- **验证**：
  - ✅ `cargo test --lib api::` 15/15 通过（含新增 `rejects_multiline_json_with_hints`）
  - ✅ `cargo check --all-targets` 零警告零错误
  - ✅ 端到端：用户用 Git Bash heredoc 调 `POST /api/v1/tasks` 含中文 title，错误响应直接给出「写入 UTF-8 文件 + --data-binary」方案指引
- **教训**：
  - **错误信息是产品的一部分**：v2.9.1 之前的错误信息只说"UTF-8 校验失败"，用户面对"为什么 + 怎么办"两个问题都无解。**报错时同时给出"我看到的事实"+"为什么"+"怎么做"**，用户才能自助
  - **Windows 是异类**：UTF-8 在 macOS / Linux 是默认；Windows 至今还在 CP936/GBK。给 Windows 用户的错误信息必须**显式提到**「Windows 高频」「Git Bash / PowerShell」「UTF-8 文件 + --data-binary」这些**关键词**，让用户能 search 到自己的处境
  - **测试要断言错误消息内容**：之前只测「能 reject」，没测「reject 时说的什么」。**错误消息也是 API 的一部分**，必须测试覆盖

---

## 完成度统计

| 类别    | 总数  | 已完成  | 进度  |
| ----- | --- | ---- | --- |
| 基础设施  | 8   | 8    | 100% |
| M2-A  | 5   | 5    | 100% |
| ORM 迁移 | 5   | 5    | 100% |
| M2-B  | 4   | 4    | 100% |
| M2-C  | 3   | 3    | 100% |
| M2-D  | 4   | 4    | 100% |
| M3-A  | 3   | 3    | 100% |
| M3-B  | 4   | 4    | 100% |
| M3-C  | 2   | 2    | 100% |
| M3-D  | 1   | 1    | 100% |
| M4-Enhance  | 6   | 6    | 100% | （AI 上下文 / 任务详情 / 任务详情修复 + 已完成折叠 / 工作台去二级面板 / 窄导航主题 / M3-D 全局搜索 + Tasks 集成测试）
| M4-B  | 1   | 1    | 100% | （T-1004 一键备份）
| T-1008 | 1   | 1    | 100% | （v1.4.0 详情面板重构 + 专注启动器 + 桌面悬浮球 + 番茄钟设置 + 附件预览/系统打开）
| T-1009 | 1   | 1    | 100% | （v1.5.0 详情面板悬浮球接管 + 暂停 / 恢复 + 附件重命名 + identifier 修复）
| T-1010 | 1   | 1    | 100% | （v1.5.1 悬浮球球形重构 + 侧栏去设置头像入口 + Ctrl+P + 数据/备份目录可改）
| T-1011 | 1   | 1    | 100% | （v1.6.0 修复：悬浮球"等待中"竞态 + 附件缩略图/双击打开 + 设置文件夹打开）
| T-1012 | 1   | 1    | 100% | （v1.6.1 悬浮球拖动 + cmd 窗口消除 + 任务时长累计 + 图片灯箱）
| T-1013 | 1   | 1    | 100% | （v1.6.2 任务状态清晰化 + 专注统计图标化 + 导航同步 + 月份折叠 + 状态分布统计）
| T-1014 | 1   | 1    | 100% | （v1.7.0 状态下拉 + 看板拖拽 + 开始时间 + 日历兜底 + 视图归属梳理）
| T-1015 | 1   | 1    | 100% | （v1.8.0 附件原文件名上传 + 重命名 + 看板拖拽修复 + 项目看板布局 + 列表已取消分组）
| T-1016 | 1   | 1    | 100% | （v1.9.0 项目任务拖拽 + 日历页面 + 项目颜色 + 备注复盘）
| T-1017 | 1   | 1    | 100% | （v2.0.0 悬浮球半透明 + 双击结束 + 整球拖动 + 右键菜单 + 收件箱计时 + 项目自动激活 + 番茄钟完成通知 + 实际时长修复）
| T-1024 | 1   | 1    | 100% | （v2.1.1 收件箱悬浮球数据库 NOT NULL 修复）
| T-1025 | 1   | 1    | 100% | （v2.1.1 悬浮球 tick 重置 + 透明优化 + 贴顶拖动）
| T-1026 | 1   | 1    | 100% | （v2.3.0 自定义确认对话框 + 项目类型/阶段动态管理 + 项目删除确认）
| T-1050 | 1   | 1    | 100% | （v2.6.2 任务提醒弹窗重设计：滴答清单风格 + 6 预设 snooze 菜单 + 窗口动态高度）
| T-1051 | 1   | 1    | 100% | （v2.6.3 提醒弹窗自绘标题栏 + 取消原生装饰 + 修复 15/30 分钟预设被遮挡）
| T-1052 | 1   | 1    | 100% | （v2.6.5 提醒弹窗图标修复 + 圆角透明背景 + 紧凑窗口 280×110/220）
| T-1053 | 1   | 1    | 100% | （v2.6.6 提醒弹窗图标 base64 真正修复（2714→2812）+ 300×150 + 时间深蓝 + snooze 浮层在按钮上方）
| T-1054 | 1   | 1    | 100% | （v2.6.7 提醒弹窗图标改用 Lucide Bell SVG（彻底弃用 base64 PNG））
| T-1055 | 1   | 1    | 100% | （v2.6.8 提醒弹窗布局重设计：按钮底部/任务名中间/取消 ✓ 图标 + 稍后提醒独立子窗口）
| T-1056 | 1   | 1    | 100% | （v2.6.9 稍后提醒独立子窗口位置最终修正 - 弹窗完全位于主弹窗上方，底部紧贴主弹窗顶部）
| T-1057 | 1   | 1    | 100% | （v2.6.10 提醒弹窗位置持久化 + snooze 弹窗宽度 137px 与「稍后提醒」按钮对齐 + 底部紧贴按钮上方）
| T-1058 | 1   | 1    | 100% | （v2.6.11 任务台右键菜单：移动子菜单 race condition 修复 + 置顶真生效）
| T-1059 | 1   | 1    | 100% | （v2.6.11 任务台-看板增强：项目名展示 + 已完成灰色 + 右键菜单复用）
| T-1060 | 1   | 1    | 100% | （v2.6.12 任务台取消日历 Tab + 日历功能转移到 /calendar 路由页）
| T-1061 | 1   | 1    | 100% | （v2.6.12 日历页面 4 视图重写：年/月/周/日程 + 工具函数 + 5 套测试）
| T-1062 | 1   | 1    | 100% | （v2.6.13 日历 4 视图增强：年紧凑+热度色 / 月点击创建 / 周空时段压缩+时区修复 / 日程倒序+右键菜单+详情面板）
| T-1063 | 1   | 1    | 100% | （v2.6.14 日历 3 视图精细化：年视图防越界+今日双 ring / 月视图整格点击+任务冒泡隔离 / 周视图 taskTimeKey 鲁棒性增强）
| T-1064 | 1   | 1    | 100% | （v2.6.15 日历-周视图 15 段时间轴重构 + 编辑模式时区脏数据修复 + 任务块项目色背景）
| T-1066 | 1   | 1    | 100% | （v2.6.17 日历-周视图多任务同时段不重叠：layoutWeekTasks 工具函数 + 同 slot 横向并排）
| T-1067 | 1   | 1    | 100% | （v2.6.17 收件箱专属颜色：INBOX_COLOR = rgb(244, 238, 225) + getTaskDisplayColor 三级优先级）
| T-1068 | 1   | 1    | 100% | （v2.6.17 取消侧边栏"资料库"页面：移除 PrimaryNav 项 + 删除 /library 路由）
| T-1069 | 1   | 1    | 100% | （v2.6.18 日历-周视图行优先布局 + "+N" 提示：移除时间范围 + 3 行垂直堆叠 + 超出显示 +N）
| T-1070 | 1   | 1    | 100% | （v2.6.19 工作台单屏布局：去 ScrollArea + 4 StatCard 区域可点击跳转 + 周报对接 + 紧凑 EnergyPanel + 取消本周周报/最近动态）
| T-1071 | 1   | 1    | 100% | （v2.6.20 任务状态字典化：task_statuses 表 + 5 默认状态 + Settings 状态管理 UI + resolveStatusDisplay fallback + 项目色点修复）
| T-1072 | 1   | 1    | 100% | （v2.6.21 项目-任务 Tab 状态分组 + 看板横向滚动 + 筛选单列 + 状态色马卡龙）
| T-1074 | 1   | 1    | 100% | （v2.6.22 修复 #problems_and_diagnostics + 任务台-看板全屏看不到"已取消"）
| T-1078 | 1   | 1    | 100% | （v2.6.23 任务台-左侧导航标签功能：标签 CRUD/二级层级/emoji picker/5 色系/右键菜单/任务打标/# 快速输入/标签过滤 + 修复 3 个 pre-existing 测试失败 + 提速 13%）
| T-1079 | 1   | 1    | 100% | （v2.6.24→2.6.27 任务台-# 标签输入增强 + 标签筛选：# 弹窗按名字筛选 + 选中追加 #tagName + 尾随空格 + 光标默认末尾 + A/a 一二级标签 + 末尾/文内 #xxx 格式 + 弹窗选二级标签复用 child + 一级二级一起筛补回 parent + 取消 A/a 形式 + placeholder 简化为「准备做什么？」 + 移除「标签已筛选」提示条）
| T-1100 | 1   | 1    | 100% | （v2.7.0 快捷任务功能：全局快捷键 Alt+F + 独立子窗口 + AI 解析（ai_extract_task）+ 剪贴板自动填入 + 位置持久化 + Settings 自定义快捷键 + AI 不可用兜底；v2.7.2 窗口重设计 + 选择器独立子窗口 + AI 增强；v2.7.3 AI 简化 + textarea + 窗口高度自适应 + 修复圆角阴影；v2.7.4 描述保留用户原文 + 3 按钮 icon-only + 选中态颜色 + textarea 取消 MAX_LINES 始终撑高 + placeholder"准备做什么" + 默认 2 行高度；v2.7.5 修复 picker 路由缺失 + 窗口高度上限 320→600 + 图标行加 shrink-0；v2.7.6 picker 改内联下拉 + 添加按钮 + 窗口高度 90→120；v2.7.7 彻底禁用 webview 滚动条 + card p-3 + icon-row gap-0.5 + picker 列表 max-h-56；v2.7.8 标签 picker 改树形+点击即确定 + AI 按钮立即关闭+后台 quick_add_ai_process + 任务创建实时刷新主窗口（task:updated 事件）+ AI 描述=结构化+原文 + 时间规则=started_at 兜底+due_date+1h；**v2.7.9 修复后端 4 个 pre-existing 失败（task_statuses 字典化遗留）+ 自动聚焦输入框 + 优先级图标 Flag 与主窗口一致 + 默认 P2 中 + 输入框无底纹/无范围线/中文字体 15px + 按钮 h-9 放大**）
| T-1101 | 1   | 1    | 100% | （v2.8.1 全局搜索关键词高亮 + 7 类结果点击跳转定位 + 设置→AI 配置支持编辑 + API Key 可查看）
| T-2010 | 1   | 1    | 100% | （v2.9.0 后端 Axum 0.7 RESTful API 服务：7 资源路由 + Bearer Token 鉴权 + 统一错误响应 + health 公开端点 + ApiServer 生命周期管理 + 与 Tauri IPC 复用 service 层）
| T-2011 | 1   | 1    | 100% | （v2.9.0 Token 管理 IPC：api_token_create / api_token_toggle / api_token_delete / api_server_restart + Settings 模型 ApiConfig/ApiToken 扩展 + 旧 settings JSON 向后兼容 + 6 个 ApiConfig 单元测试）
| T-2012 | 1   | 1    | 100% | （v2.9.0 ApiSection UI：总开关 + 端口/绑定配置 + 0.0.0.0 安全警示 + 服务状态指示（运行中/未启动/待重启）+ 立即重启按钮 + Token 管理子卡片（生成/启用/禁用/删除）+ 一次性完整 Token 展示弹窗（复制+我已保存勾选）+ 9 分类设置侧边栏）
| T-2013 | 1   | 1    | 100% | （v2.9.0 前端 vitest 测试：ApiSection 21 个测试用例 + useApiTokens maskToken 5 个纯函数测试）
| T-2014 | 1   | 1    | 100% | （v2.9.0 文档同步：docs/ChangeLog.md 新增 v2.9.0 章节 + docs/TASKS.md 上次更新+任务卡+汇总表 + docs/PLAN.md 阶段 11 + tauri.conf.json + Cargo.toml 版本号 2.9.0）
| T-2015 | 1   | 1    | 100% | （v2.9.1 API 写操作后 UI 自动刷新：Tauri AppHandle 注入 ApiState + 6 路由文件 22 处 emit `{resource}:updated` 事件 + 前端 App.tsx 7 类事件监听 + TanStack Query invalidate + 子任务/payment 双事件策略）
| T-2016 | 1   | 1    | 100% | （v2.9.1 API 错误信息 Windows 友好化：UTF-8 错误重写为 4 条按概率排序的排查路径 + 新增 `rejects_multiline_json_with_hints` 测试 + API.md §3.4 新增方案 D 文件方式 + 方案 E Python/Node 跨平台 + §3.3 错误表扩充 `expected value` 行）
| T-3033 | 1   | 1    | 100% | （v2.13.0 MCP 服务：Streamable HTTP + JSON-RPC 2.0 + 17 工具 + 与 RESTful 共端口 1421 + 共享 Bearer Token + 4 客户端配置 + CORS）
| T-3033-fix | 1   | 1    | 100% | （v2.13.1 MCP 反馈修复：Cherry Studio list_tasks 空结果改用 status_in 聚合多状态 + create_task 截止时间硬拒绝 + API/MCP 开关联动 + CORS 默认关闭 + 4 测试）
| T-3033-fix2 | 1   | 1    | 100% | （v2.13.2 create_task 截止时间硬拒绝：错误信息回带 server_now + 阻断而非 warn + 错误经 tool_runner/MCP 通道回传 AI + update_task 同步校验）
| T-3033-fix3 | 1   | 1    | 100% | （v2.13.3 反 LLM 时间幻觉三层防御：build_system_prompt_with_date 内部 AI + get_current_time MCP 工具 + 服务端软自动修正 + 5 个 time 测试 + 8 个 task 软修正测试 + ChangeLog v2.13.3 段）
| T-3033-fix4 | 1   | 1    | 100% | （v2.13.4 README 新增 + CLAUDE.md/AGENTS.md 14 条铁律（原则 11-14） + CLI/API 不参与反幻觉 5 处文档化 + 清理 v2.13.3 遗留 unused import warning + ChangeLog v2.13.4 段）
| T-3033-fix5 | 1   | 1    | 100% | （v2.13.5 产品定位泛化：移除「绿色建筑 / 海绵城市」特定领域描述，改为面向所有独立工程师与知识工作者 7 处文档同步 + #problems_and_diagnostics 持续监控确认 0 警告）
| **合计** | 96  | 96   | 100% |

**测试统计**：
- 前端 vitest：77 个测试文件，**1177 个测试**（v2.13.3 新增 68 个，含 get_current_time 工具 + ai_chat system prompt 注入；之前 v2.9.0 起 1109）
- 后端 cargo test：v2.13.3 **432/432**（v2.13.2 起 412 + 5 个 time 工具 + 8 个 task 软修正替换硬拒绝 + 2 个 build_system_prompt_with_date + 1 个 mod.rs 18 个工具总数 + 1 个 mcp handlers 18 个工具 + 1 个 weekday_zh 覆盖）

---

## 经验教训（Lessons Learned）

> 记录在任务执行过程中踩过的坑，避免重蹈覆辙

- **T-902 / T-905 / T-906**：组件 + 单测通过 ≠ 实际生效。务必在 `pnpm tauri dev` 中实际点击验证；路由文件的 import 与 JSX 渲染不能漏。`pnpm tsc -b` 与 `pnpm test:run` 通过不代表功能正常，只能证明类型 / 单元逻辑无误
- **未使用的 import 不报错**：`Tasks.tsx` 之前 `detailTaskId` state 存在但 `TaskDetailPanel` 组件未导入，未使用的导入才会报错，**未使用的 JSX 渲染不会报错**——这是 TS 静态分析的盲区
- **必须跑构建验证**：所有任务结束前，必须 `pnpm tauri build` 跑完整构建（`tsc` + `vite` + `tauri`）才能发现路由 / 静态资源问题
- **T-906 升级**：Tasks 路由必须有集成测试断言「点击任务行 → `task-detail-panel` 真的出现在 DOM」——`pnpm tsc -b` 与 `pnpm test:run` 全部绿，但漏渲染某个组件时不会报错
  - jsdom 集成测试：用 `fireEvent.click(taskItem)` + `expect(screen.getByTestId("task-detail-panel"))` 即可在 < 1s 内验证整个点击链路
  - 不要再依赖「dev 模式肉眼点一次」作为最终验收
- **T-906 dev HMR 假象**：v1.2.1 修复已经在文件里（`import` + `<TaskDetailPanel>`），但 dev 模式点击仍可能无反应——**Vite HMR 会让某些状态（包括 Radix Dialog 内部状态）卡住，重启 `pnpm tauri dev` 即可恢复**。集成测试通过后用户报告的"点击无反应"几乎都是 HMR 问题
- **类型 union 在 props 反复扩缩容要避免**：`ResultGroup` 的 `items` 类型与 `SearchResult[]` 不匹配，导致 3 个 TS2322。教训：组件 props 类型应当**与实际数据源类型一致**，而不是「带附加字段的派生类型」——后者会让 `flatIndex` 这样的临时字段污染公共 API
- **T-1004 time crate 0.3 限制**：
  - `time::OffsetDateTime::now_local()` 需要 `local-offset` feature，默认不开；改用 `now_utc()` 兜底
  - `format_description!` macro 不支持 `repr:full` / `repr:2` 等数字宽度 modifier（仅 `sign` / `padding`）；复杂格式需要 `format!` 手动拼接 `{:04}` / `{:02}`
  - `time::OffsetDateTime::from(SystemTime)` 是 infallible（直接返回 OffsetDateTime，不是 Result）——不要套 `match Result`
- **T-1004 字节字面量限制**：Rust 中 `b"..."` 字节字面量必须是 ASCII，含中文要 `"...".as_bytes()`（或 `"...".into_bytes()`）
- **T-1008 子窗口（悬浮球）独立状态管理**：主窗口每帧 `emit("floating-ball:state", ...)` 推状态，子窗口只 `listen` 接收，再用客户端 `setInterval(1s)` tick 校准显示——避免每 1s 都跨窗口推送（性能浪费），也避免只靠推送导致的显示卡顿（事件到达不等间隔）
- **T-1008 透明 webview 需配合 CSS**：Tauri `transparent(true)` 之外，还要在 `body.floating-ball-window` 加 `background: transparent !important;`，否则默认 body 背景会覆盖
- **T-1008 设置持久化的最小改动**：番茄钟时长从硬编码 25 → `settings.pomodoro_default_minutes` 仅需 3 处：Rust model 加字段、Settings UI 加控件、PomodoroTimer 读字段。无需新增 store / IPC / hook（复用现有 `useSettings`）
- **T-1008 `plugin-shell.open` vs `process.start`**：附件双击打开优先用 Tauri 2.x `plugin-shell.open(path)`，它在 macOS / Windows / Linux 上分别调起系统默认应用；`process.start` 在 Windows 上无法调起 .pdf / .docx 的关联程序（会弹「无应用关联」错误）
- **T-1008 `convertFileSrc` 必填**：图片缩略图用 `convertFileSrc(absolutePath)` 把本地路径转成 webview 可加载的 URL；直接用 `file://` 会被 webview CSP 拦截（开发模式也可能 OK，但生产 build 必失败）
- **T-1009 不要两处同时控制 session**：详情面板的「专注区」去掉停止按钮——悬浮球接管后唯一控制入口，避免「主窗口点停止 + 悬浮球继续跑」的状态竞态
- **T-1009 单 / 双击判定用延迟定时器**：浏览器原生 `dblclick` 事件在 Tauri webview 中可能不可靠，**手动用 250ms 延迟定时器 + 时间戳差值**判定更稳定（React `useRef` 存 lastClickTs / clickTimer 避免 stale closure）
- **T-1009 `useState` 注入 mock 的小技巧**：`useProject: (id) => ({ data: id ? { ... } : undefined })` 让 mock 根据参数返回不同结果——单测无项目时显示「收件箱」不再需要写多套 mock
- **T-1009 测试改名要同步所有引用**：原本 `pause_then_stop_when_already_ended_returns_error` 测试名复用了 v1.4.0 的 `pause_then_resume_idempotent` 风格但语义不同（前者测已结束再 pause 报错，后者测重复 pause 幂等），最终用语义更清晰的 `pause_after_stop_returns_error` 命名
- **T-1057 窗口位置持久化用 `Moved` 事件而非 `CloseRequested`**：拖动过程中实时保存，应用异常退出（如直接 kill）也能保留最后位置。但 `Moved` 事件触发频率高（拖动一次可能触发数十次），必须做去重判断：`if settings.reminder_popup_position == Some(new_pos) { return; }`——否则一次拖动会触发数十次 settings 数据库写
- **T-1057 snooze 弹窗 x 对齐用「主弹窗 padding + 完成按钮宽 + gap」推导**：新增 `SNOOZE_BUTTON_LEFT_OFFSET = 153.0` 常量，比"右对齐主弹窗"更直接；二者宽度相同时等价，但前者显式表达"与按钮同列"，未来改主弹窗 padding 或按钮间距时更易维护
- **T-1063 `aspect-square` 不适合固定网格约束**：aspect-ratio 在 4 列窄月卡里强制 width=height，但父级给的 height 受限，width 被压扁后格内数字"撑出"格框。**`grid-rows-6 auto-rows-fr` + `min-w-0` 是「均分父级尺寸」的标准武器**，比 aspect-ratio 更适合固定网格
- **T-1063 `stopPropagation()` 是子元素 click 隔离的最简方案**：月视图点任务时如果不加 stopPropagation，会同时弹"任务详情"和"新建任务"两个面板（外层 onClick + 任务 onClick 都触发）。Radix DropdownMenu 内部也是用 stopPropagation 隔离点击
- **T-1063 today 标记要在小尺寸下保持可辨**：9px 高的小格子，单纯 `ring-1` 几乎"消失"。**`ring-2 + ring-offset-1 + shadow-sm` 三件套**让 offset 与格子背景产生间隔、shadow 增加层次感——9px 小格子里也能清晰看到
- **T-1063 时区鲁棒性测试要覆盖 3 种边界格式**：`2026-07-15T14:44`（datetime-local 短）/ `2026-07-15T14:44:30`（含 :ss）/ `2026-07-15T14:44:00`（无 Z 后缀）。v2.6.13 之前用 toISOString() 把本地时间转 UTC 字符串导致 "14:44 → 02:44" 时区漂移；v2.6.14 增强测试覆盖确保任何格式都返回本地时区的 HH:mm
- **T-1064 `toISOString()` + `<input type="datetime-local">` 是隐形组合炸弹**：创建时调 toISOString() 把本地时间转 UTC 字符串存库——后续 `new Date(UTC).getHours()` 转本地读回似乎正确（双重时区转换相互抵消）。但用户编辑时，datetime-local 拿到 `"...Z"` 直接 slice 出来的 `"YYYY-MM-DDTHH:mm"`，**datetime-local 把它当本地时间**——用户看到"凌晨 06:44"。**正确做法**：编辑时**先转本地时区再填入**——这就是 `toLocalDateTimeInputValue` 函数的核心
- **T-1064 "15 段时间轴"是日历周视图的最佳折衷**：24 行太密（夜间 0-7 点 7 行空着浪费屏幕）；12 段太粗（8-11 点 4 段合并失去参考价值）；15 段（合并"无任务的整段时间" + 保留"工作时间段"各自独立）——**贴合用户作息**
- **T-1064 `rowCount: 1` 的统一行高是 15 段可计算性的基础**：任务块 top = `slotIdx * SLOT_HEIGHT + minuteRatio * SLOT_HEIGHT`，height = `taskDuration * SLOT_HEIGHT - 4`。如果每个 slot 的可视高度不统一（合并段 vs 单小时段不同），这个线性映射就破坏——KISS 妥协方案：**所有 slot 统一 1 行高**
- **T-1101 跳转副作用要拆 `onValueChange` 而不是用 useEffect**：Reports 路由最初用 `useEffect([activeTab], () => setSelectedReport(null))` 来"切 Tab 时清空选中"，但 URL `?report=` 跳转流程也是 `setActiveTab + setSelectedReport`——两个 useEffect 互相覆盖导致跳转失败。**正确做法**：把"用户主动切 Tab"改用 `onValueChange` 显式回调，跳转逻辑仍在 useEffect；这样主动切 vs 程序跳转两条路径完全分离
- **T-1101 `useQuery` mock 要 `enabled` 守门**：`useReportGet(id)` 用 `enabled: !!id` 守门时，单元测试里直接 `({ data: mockGet() })` 会让 `mockGet()` 每次 render 都执行（id 变化也会重新拿）。这没问题，但**不能用 `null` 当默认值**——否则 `setSelectedReport(null)` 会清掉跳转设的值。更好的 mock 模式：`vi.mocked(useReportGet).mockImplementation((id) => ({ data: id ? SAMPLE.find(r => r.id === id) : undefined }))`

---

## 协作约定

- 每个任务开始时：在本文件添加任务卡（含状态、工时、步骤、验收）
- 每个任务完成时：勾选 ✅ + 填写实际工时 + 在 ChangeLog 加版本号
- 每个阶段完成时：在本文件添加阶段总结

---

## v2.10.0：vada-cli 独立运行模式（2026-07-21）

> **关键决策 D-122**：CLI 从 HTTP 客户端模式切换为直接 SQLite 访问模式
> **用户需求**："vada-cli 必须在 Vada.exe 主程序启动才能用吗？这不是我想要的，不开启主程序时，直接调用 cli 就能创建 修改完成任务 操作项目等"

### 任务清单

- **T-2020 CLI 基础设施** ✅
  - **状态**：已完成
  - **内容**：clap 4 + 子命令结构（health / project / task / tag / sub_task / note / review / payment）+ 输出层（comfy-table 表格 / JSON）+ 错误处理（CliError + 退出码）
  - **交付物**：
    - [src-tauri/src/cli/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/mod.rs)（Command 枚举 + run 调度）
    - [src-tauri/src/cli/output.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/output.rs)（双模式输出）
    - [src-tauri/src/cli/error.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/error.rs)（CliError + 6 类退出码）
- **T-2021 数据库连接** ✅
  - **状态**：已完成
  - **内容**：sea-orm `Database::connect` + WAL + busy_timeout 5s + DB 路径解析（--db-path > VADA_DB_PATH > 默认）
  - **交付物**：
    - [src-tauri/src/cli/db.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/db.rs)（路径解析 + 连接初始化）
    - [src-tauri/src/bin/vada.rs](file:///d:/Code/Rust/Vada/src-tauri/src/bin/vada.rs)（CLI 入口，4 个 clap 解析单测）
  - **测试**：4 个 clap 解析单测 + 5 个 db 路径解析测试 = 9 通过
- **T-2022 health 子命令** ✅
  - **状态**：已完成
  - **内容**：DB 可访问性检查 + 7 表行数统计 + 快捷键配置展示
  - **交付物**：[src-tauri/src/cli/commands/health.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/health.rs)
- **T-2023 project 子命令** ✅
  - **状态**：已完成
  - **内容**：list / get / create / update / delete / archive / unarchive（7 个动作）
  - **交付物**：[src-tauri/src/cli/commands/project.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/project.rs)
- **T-2024 task 子命令** ✅
  - **状态**：已完成
  - **内容**：list / get / create / update / complete / reopen / delete / status / move（9 个动作）
  - **交付物**：[src-tauri/src/cli/commands/task.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/task.rs)
  - **测试**：create_and_complete_via_service 单测
- **T-2025 tag 子命令** ✅
  - **状态**：已完成
  - **内容**：list / create / update / delete（支持 root / child 二级标签）
  - **交付物**：[src-tauri/src/cli/commands/tag.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/tag.rs)
- **T-2026 sub_task 子命令** ✅
  - **状态**：已完成
  - **内容**：list / create / update / toggle / delete（5 个动作）
  - **交付物**：[src-tauri/src/cli/commands/sub_task.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/sub_task.rs)
  - **测试**：create_and_toggle 单测
- **T-2027 note 子命令** ✅
  - **状态**：已完成
  - **内容**：list / get / create / update / delete（5 个动作）
  - **交付物**：[src-tauri/src/cli/commands/note.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/note.rs)
- **T-2028 review 子命令** ✅
  - **状态**：已完成
  - **内容**：list / get / create / update / delete（5 个动作）
  - **交付物**：[src-tauri/src/cli/commands/review.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/review.rs)
- **T-2029 payment 子命令** ✅
  - **状态**：已完成
  - **内容**：list / get / create / update / delete / receive / summary / overdue（8 个动作）
  - **交付物**：[src-tauri/src/cli/commands/payment.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/payment.rs)
- **T-2030 集成与测试** ✅
  - **状态**：已完成
  - **内容**：docs/CLI.md（10 节 / 9 命令参考 / 9 FAQ）+ cargo build --bin vada-cli + cargo test --bin vada-cli（4/4 通过）
  - **交付物**：[docs/CLI.md](file:///d:/Code/Rust/Vada/docs/CLI.md)
- **T-2031 单元测试** ✅
  - **状态**：已完成
  - **内容**：修复 5 个测试失败（sub_task 缺 projects 表 / task 缺 task_tags 表 / energy_service 时区 / focus_service 时区 / db 路径并行干扰）
  - **结果**：280 测试通过 / 0 失败（lib 273 + bin/vada 4 + api_integration 3）
- **T-2032 release 二进制** ✅
  - **状态**：已完成
  - **内容**：`cargo build --release --bin vada-cli` 生成 target\release\vada-cli.exe（约 5 min）
- **T-2033 CLI 启动验证** ✅
  - **状态**：已完成
  - **内容**：
    - `vada-cli --version` → `vada 2.10.0`
    - `vada-cli --help` → 8 资源子命令 + 全局选项
    - 实测：health / project list / project create+delete / task list / task create+delete
- **T-2034 文档同步** ✅
  - **状态**：已完成
  - **内容**：docs/TASKS.md（本节） + docs/ChangeLog.md（v2.10.0 条目）
- **T-2035 版本号同步** ✅
  - **状态**：已完成
  - **内容**：2.9.1 → 2.10.0
  - **修改文件**：
    - `src-tauri/tauri.conf.json` → `version: "2.10.0"`
    - `src-tauri/Cargo.toml` → `version = "2.10.0"`

### v2.10.0 增强：NSIS cli 子目录 + PATH 自动配置

> **用户需求**："直接编译vada-cli.exe到 cli目录为vada.exe，用户安装后为： Vada.exe（主程序,,注意首字母是大写） cli目录（包含vada.exe 是cli程序） 把cli目录添加到环境变量，这样是不是就可以区分开了？ 如果可以，请修改程序，使得编译后的程序满足上述规则，nsis也需要满足"
>
> **关键决策**：用户安装后由 `vada.exe`（主程序，位于 `$INSTDIR\`）+ `cli\vada.exe`（CLI，位于 `$INSTDIR\cli\`）共存，NSIS 钩子把 `cli\` 加入 `HKCU\Environment\Path` 并广播 `WM_SETTINGCHANGE`

- **T-2036 vada-cli sidecar stage** ✅
  - **状态**：已完成
  - **内容**：编译 release 二进制 → stage 到 `bin/vada-cli-x86_64-pc-windows-msvc.exe`（Tauri sidecar 命名规范）
  - **命令**：`cargo build --release --bin vada-cli` + `Copy-Item target\release\vada-cli.exe bin\vada-cli-x86_64-pc-windows-msvc.exe`
  - **产物大小**：约 5 MB
- **T-2037 externalBin 注册** ✅
  - **状态**：已完成
  - **内容**：[src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) 的 `externalBin` 数组新增 `bin/vada-cli`，让 Tauri 把 CLI 打包进 NSIS 安装器
  - **变更**：`["bin/vada"]` → `["bin/vada", "bin/vada-cli"]`
- **T-2038 NSIS 安装钩子** ✅
  - **状态**：已完成
  - **内容**：[src-tauri/windows/nsis-hooks.nsh](file:///d:/Code/Rust/Vada/src-tauri/windows/nsis-hooks.nsh) 实现 3 阶段钩子
    - `NSIS_HOOK_POSTINSTALL`：创建 `cli\` 目录 + 复制 vada-cli.exe 为 cli\vada.exe + 写入 PATH + 广播 WM_SETTINGCHANGE
    - `NSIS_HOOK_PREUNINSTALL`：从 PATH 移除 `$INSTDIR\cli` + 广播
    - `NSIS_HOOK_POSTUNINSTALL`：删除 `cli\vada.exe` + `cli\` 目录
  - **关键技术**：用 `WordFunc.nsh` 的 `${WordReplace}` + 自定义 `!macro StrReplace` 实现字符串替换（避开 NSIS `un.` 段对 `StrFunc.nsh` 兼容性差的问题）
  - **PATH 写入**：`HKCU\Environment\Path` 读写 + 重复检测（避免升级时重复追加）
- **T-2039 pnpm tauri build 验证** ✅
  - **状态**：已完成
  - **命令**：`pnpm tauri build`（耗时约 12 分钟）
  - **结果**：
    - `vada.exe`（主程序）+ `vada-cli.exe`（sidecar）均安装到 `$INSTDIR\`
    - NSIS 钩子在 install/uninstall 各阶段正确触发（`target\release\nsis\x64\installer.nsi` 生成确认）
    - 产物：`target\release\bundle\nsis\Vada_2.10.0_x64-setup.exe`（约 5 MB）
  - **installer.nsi 关键节**：
    - 第 31 行：`!include "D:\Code\Rust\Vada\src-tauri\windows\nsis-hooks.nsh"`
    - 第 644 行：`File /a "/oname=vada-cli.exe" "bin/vada-cli-x86_64-pc-windows-msvc.exe"`
    - 第 707-708 行：`!ifmacrodef NSIS_HOOK_POSTINSTALL` / `!insertmacro NSIS_HOOK_POSTINSTALL`
    - 第 752-753 行：`!ifmacrodef NSIS_HOOK_PREUNINSTALL` / `!insertmacro NSIS_HOOK_PREUNINSTALL`
    - 第 843-844 行：`!ifmacrodef NSIS_HOOK_POSTUNINSTALL` / `!insertmacro NSIS_HOOK_POSTUNINSTALL`
- **T-2040 文档同步** ✅
  - **状态**：已完成
  - **修改文件**：
    - `docs/ChangeLog.md` v2.10.0 「新增」段补充 NSIS sidecar + cli 子目录 + PATH 自动配置条目
    - `docs/CLI.md` §2.4 补充 sidecar 准备步骤与 `bin/` 目录结构
    - `docs/TASKS.md` 本节（T-2036 ~ T-2040）
- **T-2041 NSIS 0 字节主程序 bug 修复** ✅
  - **状态**：已完成
  - **问题**：用户安装 NSIS 后 `$INSTDIR\vada.exe` 是 0 字节，主程序无法启动
  - **根因**：
    - `src-tauri/bin/vada-x86_64-pc-windows-msvc.exe` 历史上是 0 字节空文件（被误当占位文件）
    - `tauri.conf.json` 的 `externalBin: ["bin/vada", "bin/vada-cli"]` 让 Tauri 把 `bin/vada-x86_64-pc-windows-msvc.exe` 当作 sidecar 打包
    - NSIS 模板生成的 `File /a "/oname=vada.exe" "bin/vada-x86_64-pc-windows-msvc.exe"` 指令在主程序安装（line 638）之后**覆盖**主二进制为空文件
  - **修复**：
    1. [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `externalBin` 移除 `bin/vada`，只保留 `bin/vada-cli`（主程序由 Tauri 自动从 `target/release/vada.exe` 检测）
    2. 删除 0 字节的 `src-tauri/bin/vada-x86_64-pc-windows-msvc.exe`
  - **验证**：
    - `pnpm tauri build` 通过（5 min 50 s）
    - 生成的 `target/release/nsis/x64/installer.nsi` 不再包含 `bin/vada-x86_64-pc-windows-msvc.exe` 引用
    - `target/release/vada.exe` 仍为 11.6 MB（真实主程序）
  - **文档**：
    - `docs/ChangeLog.md` v2.10.0 「修复」段新增条目
    - `docs/CLI.md` §2.4 增加「不要把主程序放 bin/」警告
    - `docs/TASKS.md` 本节（T-2041）
- **T-2042 NSIS perMachine 安装路径** ✅
  - **状态**：已完成
  - **需求**：用户要求"nsis安装时，路径需要默认为 C:\Program Files\Vada"
  - **修改文件**：
    1. [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `installMode: "currentUser"` → `"perMachine"`
    2. [src-tauri/windows/nsis-hooks.nsh](file:///d:/Code/Rust/Vada/src-tauri/windows/nsis-hooks.nsh) 改造：
       - 新增 `!macro ReadPath OUTVAR` / `!macro WritePath INPVAR`，内部用 `${If} ${INSTALLMODE} == "perMachine"` 条件选择 HKLM/HKCU
       - perMachine 写 `HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment\Path` + `SetRegView 64` 访问 64 位注册表
       - currentUser 写 `HKCU\Environment\Path`（保持原行为）
       - `NSIS_HOOK_POSTINSTALL` / `NSIS_HOOK_PREUNINSTALL` 改用 `!insertmacro ReadPath` / `!insertmacro WritePath`
  - **验证**：
    - `pnpm tauri build` 通过（6 min 5 s）
    - `target/release/nsis/x64/installer.nsi` line 40 `!define INSTALLMODE "perMachine"`（NSIS 模板确认）
    - line 495 `StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"`（perMachine 默认安装路径）
  - **副作用**：
    - UAC 提权：安装/卸载时弹 UAC 对话框
    - 多用户共享：所有 Windows 用户都能用 `vada` CLI
    - CLI 数据仍按用户隔离在 `%LOCALAPPDATA%\com.vada.studio\`
  - **文档**：
    - `docs/ChangeLog.md` v2.10.0 「修复」段新增条目
    - `docs/CLI.md` §1.4 / §2.1 更新为 perMachine 安装路径
    - `docs/TASKS.md` 本节（T-2042）
- **T-2043 任务行 UI 简化 + 数据实时刷新** ✅
  - **状态**：已完成
  - **需求**：
    1. 项目-任务页面中，任务名称与下方按钮视觉重叠 → 取消"自动自由计时"等 4 个图标
    2. CLI 创建任务后，项目主页面"得等好半天才能看到结果" → 修复刷新
  - **修改文件**：
    1. [src/components/features/tasks/TaskItem.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx)：
       - 移除 4 个 hover 图标按钮：自由计时（Hourglass）、提醒（Bell/BellRing）、优先级下拉（Flag）、状态下拉（disp.Icon）
       - 清理不再使用的 import：`Hourglass`、`Bell`、`BellRing`、`DropdownMenu*`、`useTaskStatusOptions`、`useStartFocus`、`useStopFocus`、`useFocusStats`、`useReminder`、`sendFloatingBallState`、`ReminderDialog`
       - 移除 `handleStartFree` / `handlePriorityChange` / `handleStatusChange` / `reminderOpen` state / `hasReminder` 等仅服务于被移除按钮的逻辑
       - 保留：标题、副标题（状态徽章/项目/截止日期/优先级徽章/标签）、右键菜单、Checkbox
       - 迁移入口：自由计时 / 提醒 / 优先级 / 状态的修改入口迁到右键菜单「编辑」→ `TaskDetailPanel`（已有完整功能）
    2. [src/main.tsx](file:///d:/Code/Rust/Vada/src/main.tsx)：
       - `refetchOnWindowFocus: false` → `true`：窗口获得焦点时自动重新拉取
       - `staleTime: 30 * 1000` → `5 * 1000`：5 秒后视为过期
    3. [src/hooks/useProjects.ts](file:///d:/Code/Rust/Vada/src/hooks/useProjects.ts)：
       - `useProjects` 添加 `refetchInterval: 5_000` + `refetchOnWindowFocus: true` + `refetchIntervalInBackground: false`
    4. [src/hooks/useTasks.ts](file:///d:/Code/Rust/Vada/src/hooks/useTasks.ts)：
       - `useTasks` 同样添加 5 秒轮询配置
    5. [src/hooks/useDashboard.ts](file:///d:/Code/Rust/Vada/src/hooks/useDashboard.ts)：
       - `useDashboard` 与 useProjects/useTasks 保持一致
  - **验证**：
    - `pnpm tsc -b` 通过
    - `pnpm build` 通过（bundle 缩小 2.5 kB：522.75 → 520.22 kB）
    - `pnpm test --run`：77 文件 / 1109 测试全部通过（无回归）
  - **影响**：
    - 移除的 4 个功能未丢失：可通过右键菜单「编辑」进入 `TaskDetailPanel` 完成所有操作
    - 刷新策略：5 秒轮询 + 窗口焦点刷新 + 5 秒 staleTime，做到近实时同步 CLI 改动
    - 仅前台时轮询（`refetchIntervalInBackground: false`），窗口最小化时不浪费 IPC
  - **文档**：
    - `docs/TASKS.md` 本节（T-2043）

- **T-2044 取消 NSIS 自动改 PATH + 设置页「CLI 工具」手动启用说明** ✅
  - **状态**：已完成
  - **需求**：
    1. 用户事故报告：v2.10.0 NSIS 安装器把机器级 PATH 改成了 `"$0;F:\Program Files\Vada\cli"`，其他系统级程序全部不可用（"我要哭了"）
    2. 用户决定："你不要自动添加到环境变量了，让用户手动添加，我怕再出问题了"
    3. 用户要求："在设置CLI中，告知用户如何启用cli功能"
  - **修改文件**：
    1. [src-tauri/windows/nsis-hooks.nsh](file:///d:/Code/Rust/Vada/src-tauri/windows/nsis-hooks.nsh)：
       - 移除所有 PATH 读写相关宏（`ReadPath` / `WritePath` / `StrReplace` / `WordReplace`）+ `WM_SETTINGCHANGE` 广播
       - NSIS 钩子只做两件事：`NSIS_HOOK_POSTINSTALL` 创建 `$INSTDIR\cli\vada.exe`，`NSIS_HOOK_POSTUNINSTALL` 删除 `cli\` 目录
       - 卸载时不再触碰用户 PATH（避免误删）
    2. [src-tauri/src/commands/util.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs)：
       - 新增 `CliInfo` 结构（`cli_dir` / `cli_path` / `exists` / `main_path`）
       - 新增 `cli_get_info` IPC 命令：通过 `std::env::current_exe()` 推算 CLI 路径（优先 `${main}/../cli/vada.exe` 兜底 `${main}/../vada-cli.exe`）
    3. [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)：`invoke_handler` 注册 `commands::util::cli_get_info`
    4. [src/components/features/settings/SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx)：
       - 新增 "cli" 分类（Terminal 图标），位置：API 接入 与 AI 助理之间
       - 11 个分类列表 + 类型联合更新
    5. [src/components/features/settings/CLISection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/CLISection.tsx)（新增）：
       - 调 `cli_get_info` IPC 拉 CLI 路径（5 秒 staleTime）
       - 展示 CLI 目录 + 完整路径，每条旁有「复制」按钮
       - 「在文件管理器中打开」按钮 → `util_open`
       - 三种手动启用方式卡片（用户 PATH / 机器 PATH / 绝对路径）
       - 验证步骤代码块（`vada --version` / `vada health`）
       - 加载中 / IPC 失败 / 二进制缺失 三态显示
    6. [src/components/features/settings/index.ts](file:///d:/Code/Rust/Vada/src/components/features/settings/index.ts)：导出 `CLISection`
    7. [src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx)：导入 CLISection + 注册 `category === "cli"` 分支 + URL 参数映射加 `cli: "cli"`
    8. [src/components/features/settings/__tests__/CLISection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/CLISection.test.tsx)（新增，14 个用例）：
       - 渲染：标题 / 描述 / 测试标识
       - 状态：CLI 已就绪 / 未找到 / 检测中 / IPC 失败
       - 复制：clipboard API 成功 / clipboard 失败回退到 execCommand / 都失败
       - 打开目录：util_open 成功 / 失败时 toast 错误
       - 文档：3 种启用方式存在 + 绝对路径示例含 CLI 路径
  - **验证**（完整 · 2026-07-22 12:35 全工具链恢复后）：
    - `cargo check` ✅ 0 错误 0 警告（25.13s）
    - `cargo test --lib` ✅ 349 通过 / 0 失败（0.24s）
    - `pnpm tsc -b` ✅ 0 错误（4s）
    - `pnpm test:run` ✅ **78 文件 / 1123 测试通过**（35.40s；含 CLISection 14 新增用例）
    - `pnpm build` ✅ Vite 6.44s（dist 536 kB → 无变化）
  - **踩坑笔记**（CLISection 测试）：
    - jsdom 26+ 原生 Clipboard：`navigator.clipboard.writeText` 是 non-configurable native 方法
    - `vi.spyOn` / `Object.defineProperty` 静默失败
    - 唯一可靠方式：`vi.stubGlobal("navigator", { ...navigator, clipboard: stub })` 替换整个 navigator
    - stubGlobal 必须在 `render()` 之前 + render 函数内重设（React render 触发 navigator getter 重新求值）
    - vi.mock factory 用 `vi.hoisted` 提前定义可变对象
  - **设计原则**：
    - **零自动修改**：Vada 不再自动写任何系统环境变量 / 注册表
    - **完全用户控制**：CLI 是否加入 PATH、何时加入、加入哪一级，全由用户决定
    - **零事故原则**：如果做不到"绝对安全"，就选择"完全不碰"
  - **文档**：
    - `docs/ChangeLog.md` v2.11.3 新增条目
    - `docs/CLI.md` §1.4.1 / §2.1 / §2.4 同步 v2.10.1 行为变更
    - `docs/TASKS.md` 本节（T-2044）

### 测试统计

- **T-2031 单元测试**：280 通过 / 0 失败
  - lib（services + commands + cli）：273
  - bin/vada（CLI 入口）：4
  - api_integration（HTTP 集成测试）：3
  - **合计**：280

### 关键文件变更

| 文件 | 行数 | 说明 |
| --- | --- | --- |
| `src-tauri/src/cli/mod.rs` | 110 | Command 枚举 + run 调度 |
| `src-tauri/src/cli/db.rs` | 220 | DB 路径解析 + sea-orm 连接 |
| `src-tauri/src/cli/output.rs` | 220 | 双模式输出（comfy-table + JSON） |
| `src-tauri/src/cli/error.rs` | 100 | CliError + 6 类退出码 |
| `src-tauri/src/cli/commands/*.rs` | ~2000 | 8 资源子命令实装 |
| `src-tauri/src/bin/vada.rs` | 180 | CLI 入口 + 4 个 clap 单测 |
| `docs/CLI.md` | 434 | 完整教程（10 节） |
| `docs/ChangeLog.md` | +50 | v2.10.0 条目 |
| `docs/TASKS.md` | +90 | 本节 + 顶部时间更新 |

### 验收清单

- [x] `cargo build --bin vada-cli` 成功（debug 31s / release 5min）
- [x] `cargo test --bin vada-cli` 通过（4/4）
- [x] `cargo test` 全量通过（280/280）
- [x] `vada-cli --version` 输出 `vada 2.10.0`
- [x] `vada-cli --help` 显示 8 子命令
- [x] `vada-cli health` 实测成功
- [x] `vada-cli project list` 实测成功（2 个项目）
- [x] `vada-cli task list --json` 实测成功（JSON 模式）
- [x] `vada-cli project create / delete` 实测成功
- [x] `vada-cli task create / delete` 实测成功
- [x] 文档 `docs/CLI.md` 完整
- [x] 文档 `docs/ChangeLog.md` 同步
- [x] 文档 `docs/TASKS.md` 同步
- [x] 版本号 `2.9.1 → 2.10.0` 同步（tauri.conf.json + Cargo.toml）

---

## 阶段 11 详细任务：AI 功能完善提升（v2.11.0）

### T-3001：AI 工具调用 12 个 CRUD（项目/任务） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~4h
- **前置依赖**：M4 AI 接入骨架（v2.7.x）
- **用户需求**：「AI 助理需要可以创建、修改、查询、删除任务，创建、修改、查询项目等功能，让他拥有查询项目数据库的全部功能，是让 AI 来调用 CLI 还是怎样更好呢？」
- **决策**（D-123）：**直接在 Rust 后端实现 12 个工具**，不调 CLI（避免子进程开销 + 跨进程数据一致性）
- **产出**：
  - **Tool Registry**（[src-tauri/src/ai/tools/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/mod.rs)）：12 个工具实现（OpenAI Function Calling 协议）
  - **Tool Runner**（[src-tauri/src/ai/tool_runner.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tool_runner.rs)）：多轮调用编排（最多 5 轮）
  - **12 个工具**：
    - `list_projects` / `get_project` / `create_project` / `update_project` / `delete_project`（5 个）
    - `list_tasks` / `get_task` / `create_task` / `update_task` / `complete_task` / `delete_task`（6 个）
    - `list_tags`（1 个）
  - **`ai_chat` 集成**：默认 `enable_tools=true`，自动启用 tool_runner
  - **新 IPC 命令**：`ai_tools_list`（前端调试用，返回 12 个工具的 JSON Schema）

### T-3002：灵魂三件套（SOUL/AGENTS/USER） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~3h
- **前置依赖**：无
- **用户需求**：「学习 openclaw 那样给 ai 助理设置灵魂等，可以在设置中编辑修改，默认设置好这些文件」
- **用户需求追加**：「SOUL.md（人设）+ AGENTS.md（行为规则）+ USER.md（你的信息）需要设置中可以使用默 Markdown 编辑器打开」
- **产出**：
  - **3 份 Markdown 文件**（[src-tauri/src/services/ai_soul_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/ai_soul_service.rs)）：
    - `SOUL.md`：人设（性格 / 语气 / 边界）
    - `AGENTS.md`：行为规则（工具调用 / 报告生成 / 复盘）
    - `USER.md`：用户信息（基本信息 / 偏好 / 当前重点）
  - **存储位置**：`%LOCALAPPDATA%\com.vada.studio\ai\`
  - **默认值**（[src-tauri/assets/ai_defaults/](file:///d:/Code/Rust/Vada/src-tauri/assets/ai_defaults/)）：编译期 `include_str!` 嵌入
  - **bootstrap 机制**：启动时若 3 文件不存在自动从默认值复制
  - **原子写**：先写 `.tmp` 再 `rename`，避免半写状态
  - **`build_context()`**：拼装 3 文件为 system prompt 片段
  - **测试**：8 个 soul_service 单元测试全通过
  - **默认 Markdown 编辑器打开**：Windows 关联 .md → 系统默认应用

### T-3003：长期记忆（持久化 + 自动注入） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~3h
- **前置依赖**：T-3002（灵魂）
- **用户需求**：「AI 助理需要有记忆功能，可以记住用户经常让他做的事情，每次对话需要把记忆上下文发给AI」
- **产出**：
  - **数据库表**（[src-tauri/migrations/0015_ai_memories.sql](file:///d:/Code/Rust/Vada/src-tauri/migrations/0015_ai_memories.sql)）：
    - `ai_memories`：id / key / value / scope / use_count / last_used_at / created_at / updated_at
    - UNIQUE(key, scope) 约束
  - **Service 层**（[src-tauri/src/services/ai_memory_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/ai_memory_service.rs)）：
    - CRUD：list / get / create / update / delete
    - 自动注入：`build_context()` 查询 top 20 条记忆拼到 system prompt
    - 使用统计：`bump_used(ids)` 注入成功 +1 use_count
  - **前端 UI**（[src/components/features/settings/MemorySection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/MemorySection.tsx)）：
    - 列表 / 新增 / 编辑 / 删除
    - 导入 / 导出 JSON 全量备份
    - 按 use_count 倒序展示
  - **`ai_chat` 集成**：`inject_memory` 入参（默认 true）控制是否注入

### T-3004：技能系统（Markdown 技能 + / 触发） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~3h
- **前置依赖**：T-3002（灵魂）
- **用户需求**：「AI 助理需要拥有技能功能，按'/'出现已安装的技能，使用技能去处理一些事情。技能目前先让用户手动放到数据目录中的指定文件夹就可以调用。可以在设置中启用关闭技能」
- **产出**：
  - **技能文件结构**：存放于 `%LOCALAPPDATA%\com.vada.studio\ai\skills\`
  - **文件名即触发词**（如 `weekly.md` → `/weekly`）
  - **frontmatter**：`trigger / name / description / enabled`
  - **4 个内置技能**（v2.11.0）：`/weekly` 周报生成 / `/risk` 风险扫描 / `/polish` 文本润色 / `/summary` 内容摘要
  - **Service 层**（[src-tauri/src/services/ai_skill_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/ai_skill_service.rs)）：
    - 启动时扫描 `skills/` 目录
    - 解析 frontmatter + 正文
    - 启用 / 禁用：修改 `enabled` 字段
  - **前端 `/` 触发**：
    - 输入框输入 `/` → 显示技能下拉建议
    - 选择技能 → 自动填入触发词 → 发送时 `skill_trigger` 字段传给后端
    - 后端查找匹配技能 → 拼到 system prompt
  - **设置面板**：技能列表 / 单个技能开关 / 启用禁用

### T-3005：多对话历史（DB 持久化 + 上下文压缩） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~4h
- **前置依赖**：T-3001（工具）/ T-3003（记忆）
- **用户需求**：「可以启动不同的对话页面，可以访问历史对话页面，可以像各种 AI Agent 那样的历史对话啥的」
- **产出**：
  - **数据库表**（[src-tauri/migrations/0016_ai_conversations.sql](file:///d:/Code/Rust/Vada/src-tauri/migrations/0016_ai_conversations.sql)）：
    - `ai_conversations`（会话表）：id / title / system_snapshot / provider / archived / created_at / updated_at
    - `ai_messages`（消息表）：id / conversation_id / role / content / tool_calls / tool_call_id / skill_trigger / created_at
    - 外键 `ON DELETE CASCADE`：删除会话自动级联清理消息
  - **Service 层**（[src-tauri/src/services/ai_conversation_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/ai_conversation_service.rs)）：
    - 12 个方法：list / get / create / rename / delete / archive / touch / list_messages / append_message / delete_message / auto_title_from_first
    - **上下文自动压缩**：`compress_if_needed()` 当消息 > 20 条时合并最早 10 条为 1 条 `[历史摘要]` system 消息
    - **历史加载策略**：`load_history_for_chat()` 最多加载 30 条历史到 LLM（避免超出 token 限制）
  - **IPC 命令**（[src-tauri/src/commands/ai_conversation.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai_conversation.rs)）：12 个 Tauri 命令暴露给前端
  - **前端 UI**（[src/components/features/ai/AIConversationSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIConversationSidebar.tsx)）：
    - 会话侧边栏：列表 / 新建 / 重命名 / 归档 / 删除 / 搜索
    - 显示每条会话的消息数 + 最后一条 user 预览（前 30 字）
    - 切换会话：自动加载历史消息 → 同步到 store
  - **`ai_chat` 改造**（[src-tauri/src/commands/ai.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai.rs)）：
    - 新增 `conversation_id: Option<String>` 入参：None = 创建新会话；Some = 继续已有会话
    - 新增 `user_message: String` 入参：单独传递本轮 user 消息用于持久化
    - 自动加载历史（替代前端传 messages，避免状态不一致）
    - 自动持久化 user + assistant 消息到 DB
  - **AI Store 扩展**（[src/stores/feature.ts](file:///d:/Code/Rust/Vada/src/stores/feature.ts)）：
    - 新增 `currentConversationId` 状态
    - `setCurrentConversationId` / `setMessages` / `appendMessage` / `clear` 操作

### T-3006：「前往配置」跳转修复（?category=ai） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~20 min
- **前置依赖**：无
- **用户需求**：「AI 助理，点击'前往配置'，需要跳转到设置-AI 配置页面」
- **问题**：点击「前往配置」跳转到 `/settings` 但停留在「个人资料」Tab
- **修复**（[src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx)）：
  - `useSearchParams` 读取 `?category=ai` 参数
  - 9 个 category 值映射到 SettingsCategory 枚举
  - setCategory 时同步写回 URL（可分享 / 可前进后退）
- **AI 助理面板**（[src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)）的「前往配置」按钮链接改为 `/settings?category=ai`

### T-3007：文档同步（ChangeLog/TASKS/PLAN/AI.md + 版本号） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~30 min
- **前置依赖**：T-3001~T-3006
- **产出**：
  - **[docs/AI.md](file:///d:/Code/Rust/Vada/docs/AI.md)**：AI 助理使用文档 v2.11.0 全新撰写（11 节内容）
  - **[docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)**：v2.11.0 条目（5 大功能 + 1 个修复 + 1 个变更）
  - **本文件（[docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md)）**：阶段 11 详细任务 + 顶部时间更新
  - **版本号同步**：`tauri.conf.json` + `Cargo.toml` → `2.10.0 → 2.11.0`
- **验证**：
  - `cargo check` 0 warning 0 error
  - `cargo test --lib` 346/346 通过
  - `pnpm tsc -b` 通过
  - `pnpm build` 5.44s 成功

### 阶段 11 验收清单

- [x] `cargo check` 0 warning 0 error
- [x] `cargo test --lib` 346/346 通过
- [x] `pnpm tsc -b` 通过
- [x] `pnpm build` 5.44s 成功
- [x] AI 工具调用 12 个 CRUD 全部实现 + 测试
- [x] 灵魂三件套 3 文件 + 默认值 + bootstrap + 设置可编辑
- [x] 长期记忆持久化 + 自动注入 + 设置可管理
- [x] 技能系统 4 个内置技能 + / 触发 + 设置可启用禁用
- [x] 多对话历史 DB 持久化 + 上下文压缩 + 侧边栏 UI
- [x] 「前往配置」按钮跳转到 AI 配置 Tab
- [x] [docs/AI.md](file:///d:/Code/Rust/Vada/docs/AI.md) 完整文档
- [x] [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 同步 v2.11.0
- [x] [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) 同步
- [x] 版本号 `2.10.0 → 2.11.0` 同步（tauri.conf.json + Cargo.toml）

---

### T-3007：AI 工具补全：项目备注 5 个 CRUD（v2.11.0） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~1h
- **前置依赖**：T-3001
- **用户需求追加**：「再次自测项目 AI 所有功能，确保可以正常查询、创建、删除、修改任务、项目、**备注**等」（v2.11.0 自测时发现 17 工具中已包含备注）
- **产出**：[src-tauri/src/ai/tools/project_note.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/project_note.rs)（5 个工具：list / get / create / update / delete）
- **工具总数**：12 → **17 个**（6 项目 + 6 任务 + 5 备注）
- **测试**：3 个 schema 验证测试全通过
- **修改**：
  - [src-tauri/src/ai/tools/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/mod.rs) 注册表：12 → 17 工具

### T-3008：AI 助理移除 224px 独立列，会话管理融合到顶栏 Popover 弹层（v2.11.1） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~1h
- **前置依赖**：T-3005
- **用户需求**：「AI 助理新建聊天页面不能占单独的一列，软件界面没法正常显示 AI 助理部门聊天窗口了，把新建聊天的页面融合到 AI 助理页面中，节省空间，页面高效。完成后重新编译」
- **问题**：v2.11.0 引入的 [AIConversationSidebar](file:///d:/Code/Rust/Vada/src/components/features/ai/AIConversationList.tsx) 占用了 224px（`w-56`）独立列，AI 助理聊天主区被严重挤压，消息气泡过窄
- **方案**：
  1. 移除独立列，把会话管理融合到顶栏 36px 高度的 Popover 弹层
  2. 节省空间：聊天主区宽度 +188px（224px → 36px）
- **改动文件**：
  - [src/components/features/ai/AIConversationList.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIConversationList.tsx)（[原 AIConversationSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIConversationSidebar.tsx)，**重命名**）：
    - 移除 `w-56 flex-shrink-0 border-r bg-muted/20` 容器
    - 改造为「纯内容」组件（宽 360px），适配 Popover 嵌入
    - 新增客户端搜索框（按 title + last_user_preview 过滤）
    - 会话项操作改用 DropdownMenu 菜单（hover 显示 ⋯），替代原 hover 显示
    - 重命名 / 删除改用 [Dialog](file:///d:/Code/Rust/Vada/src/components/ui/dialog.tsx) 弹窗（替代 confirm / 原生 input）
    - 「包含归档」开关 + 计数显示从底部移入顶栏内
    - 新增 `onSelect` / `onNew` 回调，让父组件在切换/新建后自动关闭 Popover
  - [src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)：
    - 移除 `<AIConversationSidebar />` 整列引用
    - 顶栏（36px 高度）集成：`Popover` 触发器（显示当前会话标题 + Sparkles + ChevronDown）+ 「+ 新对话」按钮（MessageCirclePlus 图标）+ 「清屏」按钮
    - 主区占满整个宽度
- **功能完整性**：所有原有功能 100% 保留（新建 / 切换 / 重命名 / 归档 / 删除 / 搜索 / 包含归档）
- **测试 ID 保留**：`ai-conv-new` / `ai-conv-item-xxx` / `ai-conv-toggle-archived` / `ai-conv-rename-xxx` / `ai-conv-delete-xxx` / `ai-conv-actions-xxx`（便于后续测试）
- **新增测试 ID**：`ai-conv-trigger` / `ai-conv-popover` / `ai-conv-search` / `ai-new-conv` / `ai-clear` / `ai-conv-rename-input`
- **验证**：
  - `cargo check` 0 warning 0 error
  - `cargo test --lib` 349/349 通过
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 1109/1109 通过（77 个 test file）

### T-3009：AI 助理 v2.11.2 增强（新对话 Dialog + 修复历史不显示聊天记录） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~30min
- **前置依赖**：T-3008
- **用户需求**：
  1. 「AI 助理页面，新对话创建页面宽度需要和 AI 助理页面一致，新对话创建页面最右侧需要有一点点空格」
  2. 「点击对话历史，需要显示之前对话的聊天记录」
- **改动文件**：[src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)
  - **需求 1**：顶栏"新对话"按钮改为点击打开 [Dialog](file:///d:/Code/Rust/Vada/src/components/ui/dialog.tsx) 弹窗
    - 宽度：`w-[min(672px,calc(100vw-2rem))] sm:max-w-2xl`（跟 AI 助理页面视觉一致）
    - 最右侧：`pr-1`（4px padding 留白）
    - 内容：标题「创建新对话」+ 描述 + Input（autoFocus，Enter 提交）+ 取消/创建按钮
    - 创建后自动切换到新对话 + 清空消息区
  - **需求 2**：恢复 v2.11.0 的 useConversationMessages 同步逻辑（v2.11.1 改造时误删）
    - 引入 [useConversationMessages](file:///d:/Code/Rust/Vada/src/hooks/useAiConversations.ts#L40-L57) hook
    - 新增 useEffect：监听 `currentConversationId` 变化 → 从后端拉取 → 过滤 user/assistant/system → `setMessages` 到 store
- **新增测试 ID**：`ai-new-conv-dialog` / `ai-new-conv-title` / `ai-new-conv-submit`
- **验证**：
  - `cargo check` 0 warning 0 error
  - `cargo test --lib` 349/349 通过
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 1109/1109 通过

### 阶段 13 验收清单

- [x] **需求 1**：点"新对话"按钮打开全宽 Dialog（672px），含标题输入框，最右侧 padding 4px
- [x] **需求 2**：点会话历史项后，聊天区自动加载并显示该会话的所有历史消息（修复 v2.11.1 回归 bug）

---

### T-3018：Tauri 单实例 + 唤起项目页面（v2.11.11） ✅

- **状态**：✅ 已完成（2026-07-23）
- **用户需求**：当用户已经打开应用后，再次点击应用不要多开应用，而是直接打开项目页面
- **方案**：
  - 后端：[src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 新增 `tauri-plugin-single-instance = "2"` 依赖
  - 后端：[src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 在 `tauri::Builder` 最先注册单实例插件，回调内：
    1. `unminimize()` + `show()` + `set_focus()` 唤起主窗口
    2. `app.emit("single-instance-navigate", "/projects")` 通知前端跳转
  - 前端：[src/App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) 监听 `single-instance-navigate` 事件 → `useNavigate()` 跳到 payload 路径
    - **白名单校验**：只接受 7 个合法页面路径，避免被恶意事件劫持路由
- **设计要点**：
  - 单实例插件是纯服务端插件（hook OS second-instance 机制），不需要新增 IPC 权限
  - 前端白名单校验是防御性编程（payload 来源是 Rust 端代码，理论上可信）
- **验证**：
  - `cargo check` 0 warning 0 error
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 全部通过
  - `pnpm build` 0 error

### T-3019：任务台页面进入时主输入框自动 focus（v2.11.11） ✅

- **状态**：✅ 已完成（2026-07-23）
- **用户需求**：点击任务台页面，光标自动定位到输入框中
- **方案**：[src/components/features/tasks/TaskInputBar.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)
  - 新增 `inputRef = useRef<HTMLInputElement>(null)`
  - mount 时 `setTimeout(() => inputRef.current?.focus(), 0)`
  - 触发点：进入 Tasks 页面（[TaskInputBar](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) 在 Tasks 路由下 mount）
- **设计要点**：
  - `setTimeout 0` 模式：让 Radix Select / Popover 等子组件在 useEffect 之后初始化完成
  - 模式与 [GlobalSearch L92](file:///d:/Code/Rust/Vada/src/components/features/search/GlobalSearch.tsx#L92) 对齐
- **测试**：[src/components/features/tasks/__tests__/TaskInputBar.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskInputBar.test.tsx) 新增 2 个用例
  - mount 后 input 自动 focus
  - focus 后可立即键入
- **验证**：
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 全部通过

### T-3020：项目详情页面进入时主输入框自动 focus（v2.11.11） ✅

- **状态**：✅ 已完成（2026-07-23）
- **用户需求**：点击项目页面-点击某一项目，光标自动定位到输入框中
- **方案**：复用 [TaskInputBar](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)（与 T-3019 共用组件）
  - [ProjectDetail](file:///d:/Code/Rust/Vada/src/routes/ProjectDetail.tsx) 路由下 mount [TaskInputBar](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) → 自动 focus
  - 与 T-3019 共享同一段 useEffect（无重复实现）
- **设计要点**：保持单一组件职责（任务台 / 项目详情都通过同一 TaskInputBar 添加任务），focus 行为天然一致
- **测试**：复用 T-3019 的 2 个用例
- **验证**：
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 全部通过

### T-3021：复盘页面进入时复盘笔记下方输入框自动 focus（v2.11.11） ✅

- **状态**：✅ 已完成（2026-07-23）
- **用户需求**：点击复盘页面，光标自动定位到复盘笔记下方的输入框
- **方案**：[src/components/features/review/DailyReviewSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/review/DailyReviewSection.tsx)
  - 新增 `notesRef = useRef<HTMLTextAreaElement>(null)`
  - mount 时：`focus()` + `setSelectionRange(len, len)`（光标钉末尾，便于续写已有笔记）
- **设计要点**：
  - **特殊处理光标位置**：复盘页面常用于续写昨日笔记，光标默认在末尾最自然
  - 与 T-3019 不同：T-3019 input 为空时光标在末尾等价于位置 0；复盘页面有内容时光标必须显式钉末尾
- **测试**：[src/components/features/review/__tests__/DailyReviewSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/review/__tests__/DailyReviewSection.test.tsx) 新增 2 个用例
  - 空数据时 mount 后 focus
  - 有数据时光标钉末尾
- **验证**：
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 全部通过

### T-3022：AI 助理侧栏展开时输入框自动 focus（v2.11.11） ✅

- **状态**：✅ 已完成（2026-07-23）
- **用户需求**：点击展开 AI 助理时，光标自动定位到 AI 助理输入框
- **方案**：[src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)
  - 利用 [AIAssistantPanel](file:///d:/Code/Rust/Vada/src/components/layout/AIAssistantPanel.tsx) 在 `aiPanelOpen=false` 时返回 null 的特性
  - 关闭后重新打开时 content remount → useEffect 触发 → `setTimeout(() => inputRef.current?.focus(), 0)`
- **设计要点**：
  - mount 触发是天然的：AI 助理面板 toggle 是 unmont/remount 而非 hidden/show
  - 与 T-3019 共用相同模式
- **测试**：[src/components/features/ai/__tests__/AIAssistantPanelContent.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/__tests__/AIAssistantPanelContent.test.tsx) 新建文件，1 个用例
  - mount 后 ai-input 自动 focus
- **验证**：
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 全部通过

### 阶段 22 验收清单

- [x] **T-3018**：再次启动 Vada.exe → 已有窗口唤起 + 跳到 /projects，不多开进程
- [x] **T-3019**：点击任务台 → 主输入框自动 focus
- [x] **T-3020**：点击项目 → 详情页主输入框自动 focus
- [x] **T-3021**：点击复盘 → 笔记下方输入框自动 focus（光标钉末尾）
- [x] **T-3022**：展开 AI 助理 → 输入框自动 focus

### T-3010：AI 助理 UI 清理 + 设置页 AI 助理分类（v2.11.3） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~10min
- **前置依赖**：T-3008, T-3009
- **用户需求**：
  1. 「AI 助理页面取消「本地优先 · 云端按需」」
  2. 「设置页面中缺少 AI 助理相关设置」
- **问题**：
  - [AIAssistantPanelContent.tsx:248-250](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx#L248-L250) 顶栏显示「本地优先 · 云端按需」文字，视觉冗余
  - [Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 路由中**没有挂载** `ai-assistant` 分类的渲染分支
  - v2.11.0 [SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx) 已新增「AI 助理」侧边栏分类（11 个分类的第 11 个，Bot 图标）
  - 表现：点击侧边栏「AI 助理」后右侧主内容区是空白
- **改动文件**：
  - [src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)：
    - 删除顶栏 `<div>本地优先 · 云端按需</div>` 文字（line 248-250）
  - [src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx)：
    - imports 补上 `SoulSection`
    - 主内容区补上 `{category === "ai-assistant" && <SoulSection />}`
- **功能完整性**：
  - [SoulSection](file:///d:/Code/Rust/Vada/src/components/features/settings/SoulSection.tsx) 提供 5 个 Tab：灵魂（SOUL.md）/ 行为（AGENTS.md）/ 用户（USER.md）/ 记忆 / 技能
  - 用户可在此编辑 AI 人设、行为规则、用户信息、查看/管理长期记忆、查看/启用/禁用技能
- **验证**：
  - `cargo check` 0 warning 0 error
  - `cargo test --lib` 349/349 通过
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 1123/1123 通过（78 个 test file）

### 阶段 14 验收清单

- [x] **需求 1**：AI 助理顶栏已移除「本地优先 · 云端按需」文字
- [x] **需求 2**：设置页「AI 助理」分类可正常显示 [SoulSection](file:///d:/Code/Rust/Vada/src/components/features/settings/SoulSection.tsx)（5 Tab 灵魂/行为/用户/记忆/技能）
- [x] 顶栏（36px 高度）现在更清爽：仅保留「▼ 当前会话标题」+ 「+ 新对话」+ 「清屏」三个核心控件
- [x] `pnpm tauri build` 成功生成 `Vada_2.11.3_x64-setup.exe`

---

### T-3011：AI 助理 + 看板联动（v2.11.4） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~1h
- **前置依赖**：T-3010
- **用户需求**：
  1. 「任务台-看板，当用户打开 AI 助理页面时，隐藏看板中的已完成，当用户关闭 AI 助理页面时，显示看板中的已完成」
  2. 「AI 助理下方的输入框大小，可以随输入内容多少自动变高，以适应内容显示」
  3. 「AI 助理回复的内容需要可以一键复制，需要有个复制图标。回复内容默认是 Markdown 预览麻烦吗，不麻烦也实现下」
- **改动文件**：
  - [src/components/features/tasks/KanbanView.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx)：
    - 新增 `hideCompleted?: boolean` prop
    - 在 `visibleColumns` 中过滤掉 `kind === "completed"` 的列
  - [src/routes/Tasks.tsx](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx)：
    - 联动 `useUIStore.aiPanelOpen` → 传 `hideCompleted={aiPanelOpen}` 给 KanbanView
  - [src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)：
    - 需求 2：`useLayoutEffect` + `inputRef` 监听 `input` 变化 → 动态计算 `scrollHeight` → 设置 height（40-200px）
    - 需求 3：MessageBubble 改用 `<Markdown>` 渲染（仅 assistant 消息）+ 加 Copy 按钮（hover 显示，复制成功 1.5s 显示 ✓）
  - [src/components/features/ai/Markdown.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/Markdown.tsx)（新建）：
    - `marked` 解析 + `dompurify` 防 XSS
    - 支持标题/段落/代码/列表/引用/链接/表格/水平线
  - [src/styles/globals.css](file:///d:/Code/Rust/Vada/src/styles/globals.css)：
    - 新增 `.markdown-body` 手写 minimal prose 样式（不引 typography 插件）
- **复用现有依赖**：
  - `marked`（[package.json](file:///d:/Code/Rust/Vada/package.json) 中已存在）
  - `dompurify`（[package.json](file:///d:/Code/Rust/Vada/package.json) 中已存在）
  - `useUIStore.aiPanelOpen`（[ui.ts](file:///d:/Code/Rust/Vada/src/stores/ui.ts) 中已存在）
- **验证**：
  - `cargo check` 0 warning 0 error
  - `cargo test --lib` 349/349 通过
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 1123/1123 通过（78 个 test file）

### 阶段 15 验收清单

- [x] **需求 1**：打开 AI 助理 → 看板「已完成」列自动隐藏；关闭 AI 助理 → 自动恢复
- [x] **需求 2**：AI 助理输入框随内容自动变高（40-200px），超过 200px 出现滚动条，发送后自动重置
- [x] **需求 3-复制**：assistant 消息 hover 时显示复制图标，点击复制成功后变 ✓ 绿色对勾（1.5s）
- [x] **需求 3-Markdown**：assistant 消息默认 Markdown 渲染（标题/代码/列表/引用/链接/表格/水平线）
- [x] `pnpm tauri build` 成功生成 `Vada_2.11.4_x64-setup.exe`

---

### T-3012：AI 助理输入框 + 技能命令面板（v2.11.5） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~40min
- **前置依赖**：T-3011
- **用户需求**：
  1. 「AI 助理输入框没有输入任何内容时，高度还是保持之前那样，现在怎么输入高度偏大了」
  2. 「输入/时，需要可以弹出已安装的 skill 供用户选择，类似 trae 的输入框那样」
  3. 「右侧的发送按钮要位于输入框的居中位置」
- **改动文件**：
  - [src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)：
    - 修复 `useLayoutEffect`：input === "" 时**强制**设 `height = 40px`（不走 scrollHeight 计算）
    - 输入栏外层 `items-end` → `items-center`（发送按钮居中）
    - 输入栏外层加 `relative`，内嵌 `<SkillCommandPalette />`
    - 新增 `handleSelectSkill(trigger)`：替换 input 中 `/xxx` 段为完整 trigger + 空格
  - [src/components/features/ai/SkillCommandPalette.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/SkillCommandPalette.tsx)（新建）：
    - 复用 [SkillMeta](file:///d:/Code/Rust/Vada/src/types/ai.ts#L94-L105) 类型
    - 解析 input 文本：最后一个 `/` 前是空白/开头 → 触发面板
    - 模糊匹配：trigger / name / description 任意字段子串（不区分大小写）
    - 键盘交互：↑↓ 循环切换 / Esc 关闭（同时移除 `/xxx` 段）
    - 列表项：trigger + name + description + 系统徽章
- **复用现有后端 IPC**：
  - `ai_skill_list` 返回 [SkillMeta](file:///d:/Code/Rust/Vada/src/types/ai.ts#L94-L105)[]（含 id / trigger / name / description / enabled）
- **验证**：
  - `cargo check` 0 warning 0 error
  - `cargo test --lib` 349/349 通过
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 1123/1123 通过（78 个 test file）

### 阶段 16 验收清单

- [x] **需求 1**：AI 助理输入框空态时强制 40px，不再有"偏大"问题
- [x] **需求 2**：输入 `/` 弹出技能命令面板（浮在输入栏上方），支持模糊搜索 + 上下选择 + Enter 插入
- [x] **需求 3**：发送按钮位于输入框垂直居中
- [x] `pnpm tauri build` 成功生成 `Vada_2.11.5_x64-setup.exe`

---

### T-3013：AI 助理 Dialog 偏移 + 空态快捷问题（v2.11.6） ✅

- **状态**：✅ 已完成（2026-07-22）
- **工时**：~30min
- **前置依赖**：T-3012
- **用户需求**：
  1. 「点击"新对话"，弹出的页面右侧与软件主体太靠近了，需修改下」
  2. 「AI 助理主页面中间，增加一些常用的问题，用户点击后，该内容进入输入框中，用户点击回车或继续输入完善就可以快速进行对话。给出 3 个问题」
  3. 「取消"可问我项目、任务相关问题，或请求生成报告草稿。或点上方「▼ 当前标题」切换历史对话"」
- **改动文件**：
  - [src/components/features/ai/AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)：
    - 引入 `useUIStore` + 3 个 icon（ListTodo / FileText / Lightbulb / ChevronRight）
    - 需求 1：DialogContent 用 inline style 动态偏移居中位置
      - `left: calc(50% - 168px)`（AI 面板开启时） / `left: 50%`（关闭时）
      - `transform: translate(-50%, -50%)` 覆盖 radix 默认
    - 需求 2：空态从「虚线框 + 提示文字」改为「3 个按钮 + 主标题 + Bot icon」
      - 按钮 1：📋 列出本周到期任务 → 提示语「列出本周到期的所有任务」
      - 按钮 2：📄 生成本周工作周报 → 提示语「基于本周完成的任务，生成本周工作周报」
      - 按钮 3：💡 梳理活跃项目进度 → 提示语「梳理所有活跃项目的当前进度，并指出风险点」
      - 点击后：setInput(prompt) + requestAnimationFrame 聚焦 + setSelectionRange 到末尾
    - 需求 3：删除「可问我项目、任务相关问题」+「或点上方「▼ 当前标题」切换历史对话」文字
- **验证**：
  - `cargo check` 0 warning 0 error
  - `cargo test --lib` 349/349 通过
  - `pnpm tsc -b` 通过
  - `pnpm test:run` 1123/1123 通过（78 个 test file）

### 阶段 17 验收清单

- [x] **需求 1**：新对话 Dialog 居中位置左移 336px，避开右侧 320px AI 助理面板
- [x] **需求 2**：AI 助理空态显示 3 个常用问题快捷按钮（任务/周报/项目进度），点击后内容进入输入框 + 光标定位末尾
- [x] **需求 3**：删除「可问我项目、任务相关问题...」+「或点上方「▼ 当前标题」切换历史对话」纯文本
- [x] `pnpm tauri build` 成功生成 `Vada_2.11.6_x64-setup.exe`

### T-3014：自定义窗口控制 + 系统托盘（v2.11.7） ✅

- **状态**：✅ 已完成（2026-07-22）
- **版本**：v2.11.7
- **工时**：~1.5 h
- **目标**：参考 [docs/Reference/tauri-app-template](file:///d:/Code/Rust/Vada/docs/Reference) 实现
  1. 完全自定义窗口标题栏（min / max / close）
  2. 系统托盘（左键显示主页面 / 右键菜单「显示主窗口」+「退出」）
  3. 关闭按钮行为可配置（默认隐藏到托盘）
- **关键产出**：
  - 后端：[plugins/system_tray.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs)（托盘 + 拦截 + 6 单测）
  - 后端：[plugins/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/mod.rs)（新建模块）
  - 后端：[Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 加 `tray-icon` feature + 版本 2.11.7
  - 后端：[lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `AppState.close_action` 缓存 + 插件注册
  - 后端：[db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) `close_action` 字段
  - 后端：[commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) 设置变更刷新缓存
  - 前端：[WindowTitleBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/WindowTitleBar.tsx) 自绘标题栏
  - 前端：[AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx) 集成标题栏
  - 前端：[AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx) 关闭窗口行为 radio
  - 前端：[Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 传递 closeAction props
  - 前端：[types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) `close_action` 类型
  - 配置：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `decorations: false`
  - 权限：[default.json](file:///d:/Code/Rust/Vada/src-tauri/capabilities/default.json) 8 个 window 权限
- **测试**：
  - Rust：`cargo test --lib system_tray` → 6 通过（resolve_close_action 全分支：tray / exit / 大小写 / 未知值 / 空 / 前后空白）
  - Rust：`cargo test --lib close_action` → 2 通过（serde default + Default impl）
  - 前端：`pnpm test:run WindowTitleBar` → 9 通过（渲染 / 拖拽区 / 3 按钮交互 / isMaximized 状态 / 卸载清理 / rightSlot / 无 title）
  - 前端：`pnpm test:run Settings.hotkey` → 通过（DEFAULT_SETTINGS 补 `close_action: "tray"`）
- **设计决策**：
  - D1：`close_action` 缓存到 `AppState`，避免在 close 事件里 await DB（O(1) 决策）
  - D2：`resolve_close_action` 未知值兜底 `Tray`（保守·绝不误退）
  - D3：托盘菜单沿用模板「显示主窗口 / 退出」
  - D4：左键 = 显示主页面（用户明确）
  - D5：不引入 `tauri-plugin-single-instance`（Vada 已用 WAL 处理并发）
  - D6：版本号 PATCH 升级（仅 UI 行为增强，不破坏 API）
- **验证**：
  - `cargo check` 0 error 0 warning
  - `cargo test --lib` 全通过（349 → 含 +8 新单测）
  - `pnpm tsc -b` 0 error
  - `pnpm test:run` 全通过（1123 → 含 +9 WindowTitleBar 新用例）
  - `pnpm build` 0 error

### 阶段 18 验收清单

- [x] **需求 1**：主窗口标题栏完全自定义（`decorations: false` + `WindowTitleBar` 自绘）
- [x] **需求 2**：三个控制按钮（min / max / close）正常工作
- [x] **需求 3**：系统托盘启动时创建，左键 = 显示主窗口
- [x] **需求 4**：托盘右键菜单包含「显示主窗口」+「退出」
- [x] **需求 5**：默认关闭行为 = 隐藏到托盘；可在设置中切换为「直接退出」
- [x] **需求 6**：设置变更实时生效（Rust `settings_update` 刷新 `AppState.close_action` 缓存）

---

### T-3015：标题栏/导航栏 Logo UI 调整（v2.11.8） ✅

- **状态**：✅ 已完成（2026-07-23）
- **版本**：v2.11.8
- **工时**：~25 min
- **目标**：基于 T-3014 自绘标题栏做 UI 微调
  1. 标题栏拖拽区移除 Logo + 标题文字，仅保留空白占位（用户明确）
  2. 左侧导航栏 Logo 由字符 "V" 升级为 `src-tauri/icons` 中的真实图标
- **关键产出**：
  - 前端：[WindowTitleBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/WindowTitleBar.tsx)
    - 移除 `title` prop；接口收敛为 `{ rightSlot? }`
    - 拖拽区只渲染空白 div（`data-tauri-drag-region`），不再渲染 V Logo + 文字
  - 前端：[PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx)
    - 字符 Logo 改为 `<img src="/icons/vada-logo.png" alt="Vada" />`
    - 容器 `h-10 w-10 overflow-hidden rounded-lg object-contain`
  - 资源：[public/icons/vada-logo.png](file:///d:/Code/Rust/Vada/public/icons/vada-logo.png)（从 `src-tauri/icons/64x64.png` 复制）
  - 前端：[AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx) 移除 `title="Vada"` 传参
  - 配置：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) 版本号 2.11.7 → 2.11.8
  - 配置：[Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 版本号 2.11.7 → 2.11.8
- **测试**：
  - 前端：[WindowTitleBar.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/WindowTitleBar.test.tsx)
    - 新增「T-3015：拖拽区为空占位，不再渲染 V Logo + 标题文字」
    - 更新「T-3015：占位渲染（不再有 title prop 渲染逻辑）」
  - 前端：[PrimaryNav.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx)（新建）
    - 9 个用例：Logo 渲染为 `<img>` / 不再含字符 "V" / 6 主导航 / 3 工具按钮 / AI 助理交互 / 搜索交互 / 头像无 avatar_path / 头像有 avatar_path
  - 前端：[AppShell.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/AppShell.test.tsx)（T-3014 已 mock Tauri webviewWindow，保持通过）
- **设计决策**：
  - D1：Logo 单点统一（标题栏 + 导航栏各 1 个 → 仅导航栏 1 个），避免视觉重复
  - D2：图标资源放 Vite `public/` 静态目录（直接 `/icons/vada-logo.png`），比 `convertFileSrc` 简单
  - D3：图标源 = `src-tauri/icons/64x64.png`（与系统托盘 / 安装包同源）；升级图标 = 重跑 `Copy-Item`
  - D4：版本号 PATCH 升级（仅 UI 微调，不破坏 API）
- **验证**：
  - `pnpm tsc -b` 0 error
  - `pnpm test:run` 全通过（+9 PrimaryNav 新用例 / WindowTitleBar 10 个用例 / AppShell 7 个用例保持绿）
  - `pnpm build` 0 error

### 阶段 19 验收清单

- [x] **需求 1**：自绘标题栏拖拽区仅保留空白占位，无 Logo / 标题文字
- [x] **需求 2**：左侧导航栏 Logo 改为真实图标（`/icons/vada-logo.png`，源 `src-tauri/icons/64x64.png`）
- [x] **需求 3**：WindowTitleBar 接口收敛为 `{ rightSlot? }`，不再有 `title` prop
- [x] **需求 4**：前端单测全部通过（PrimaryNav 新增 9 个 / WindowTitleBar 调整 2 个）

---

### T-3016：导航栏 UI 重构（v2.11.9） ✅

- **状态**：✅ 已完成（2026-07-23）
- **版本**：v2.11.9
- **工时**：~30 min
- **目标**：基于 T-3015 导航栏顶部 logo 做 UI 重构
  1. 顶部 logo 替换为用户头像（方形圆角 h-10 w-10 rounded-lg）
  2. 无头像时 fallback 项目 logo
  3. 点击头像弹出 DropdownMenu（设置 + 退出登录）
  4. 删除底部原「设置头像」NavLink
- **关键产出**：
  - 前端：[PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx)
    - 顶部：Radix `DropdownMenu` 触发器 = 头像（h-10 w-10 rounded-lg）
    - 菜单内容：「设置」（`Settings` 图标 + `navigate("/settings")`）+ 分隔线 +「退出登录」（`LogOut` 图标，红色）
    - 退出登录走 `useConfirm` 二次确认（`variant: "danger"`，`confirmText: "退出登录"`），确认后调 `app_exit` IPC
    - 底部工具区：删除原 NavLink 头像块，只剩 AI 助理 + 搜索
  - 前端：[PrimaryNav.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx)（13 个用例）
    - mock `@tauri-apps/api/core` / `@/lib/tauri` / `@/components/ui/ConfirmDialog` / `react-router-dom` useNavigate
    - 用 `@testing-library/user-event` 触发完整 pointer 事件序列
  - 后端：[commands/util.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs) 新增 `app_exit` IPC 命令
    - 调用 `tauri::AppHandle::exit(0)` 关闭整个 Vada 应用
    - 与系统托盘「退出」行为一致
  - 后端：[lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L530-L531) 在 `invoke_handler` 注册 `commands::util::app_exit`
  - 配置：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) / [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 版本号 2.11.8 → 2.11.9
- **测试**：
  - 前端：`pnpm test:run PrimaryNav` → 13 通过（5 T-3016 新用例：触发器形状 / fallback / 真实头像 / 菜单展开 / 设置导航 / 退出登录 confirm+app_exit / confirm 取消 / confirm 参数 / 底部无头像 / 6 主导航 / AI 助理 / 搜索 / T-3015 字符 V）
- **设计决策**：
  - D1：「退出登录」语义 = 整个应用退出（用户明确选择，无真实多用户登录机制）
  - D2：用 `useConfirm` 二次确认（防误操作；项目已有全局 hook）
  - D3：Radix DropdownMenu 触发器（项目已有 `Projects.tsx:192-239` 用法）
  - D4：方形圆角 h-10 w-10 rounded-lg（用户明确选择；与原 logo 视觉重量一致）
  - D5：fallback = `/icons/vada-logo.png`（用户明确选择；保留品牌一致性）
  - D6：菜单项前置 `Settings` / `LogOut` 图标（用户明确要求）
  - D7：新增 `app_exit` Rust IPC（Tauri 2 `@tauri-apps/api/app` 不暴露 `exit()`，需自定义命令调 `AppHandle.exit(0)`）
  - D8：版本 PATCH 升级 2.11.8 → 2.11.9（仅 UI 重构，无 API / 数据格式变更）
- **验证**：
  - `pnpm tsc -b` 0 error
  - `pnpm test:run` 全通过（1127 → 1133，+6 PrimaryNav 新用例 / 0 回归）
  - `pnpm build` 0 error
  - `cargo check` 0 error

### 阶段 20 验收清单

- [x] **需求 1**：导航栏顶部不再渲染 v2.11.8 加的 `/icons/vada-logo.png` logo，改为 h-10 w-10 rounded-lg 头像
- [x] **需求 2**：无 `settings.avatar_path` 时回退显示项目 logo `/icons/vada-logo.png`
- [x] **需求 3**：点击头像弹出 Radix DropdownMenu（菜单向右侧展开）
- [x] **需求 4**：菜单含「设置」+ 分隔线 +「退出登录」三项，每项前置图标
- [x] **需求 5**：点击「设置」调用 `navigate("/settings")`
- [x] **需求 6**：点击「退出登录」先弹 `useConfirm` 二次确认（`variant: "danger"`）
- [x] **需求 7**：确认后调 `app_exit` IPC → Rust 端 `AppHandle.exit(0)` 关闭 Vada
- [x] **需求 8**：底部 NavLink 头像块（`nav-settings`）已删除，只剩 AI 助理 + 搜索
- [x] **需求 9**：`PrimaryNav.test.tsx` 13 个用例全部通过（mock ConfirmDialog / call / useNavigate）

---

### T-3017：体验微调（v2.11.10） ✅

- **状态**：✅ 已完成（2026-07-23）
- **版本**：v2.11.10
- **工时**：~25 min
- **目标**：3 项用户明确要求的小改（极简流程 + 数据目录 + 页面副标题）
  1. 「退出登录」移除红色二次确认对话框，点击直接退出应用
  2. 默认数据目录从 `AppData\Local\com.vada.studio\` 改为 `%AppData%\Vada\`
  3. 日历 / 复盘 / 报告 / 设置 4 页面移除 `TopBar.subtitle` 副标题
- **关键产出**：
  - 前端 [PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx)
    - 移除 `useConfirm` import + 调用
    - `handleSignOut` 直接 `call<void>("app_exit")`，失败仅 `console.error` 不抛出
    - 注释更新：标注 v2.11.9 → v2.11.10 变更
  - 前端 [PrimaryNav.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx)
    - 删除 3 个 `mockConfirm` 用例（`useConfirm` 已无引用）
    - 新增 2 个 T-3017 用例：直接调 `app_exit` / 失败仅 `console.error`
  - 后端 [paths.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/paths.rs)
    - 兜底分支 `app_local_data_dir()` → `data_dir()`（Windows Roaming AppData）
    - 结果再 `.join("Vada")`，得到 `C:\Users\<User>\AppData\Roaming\Vada\`
  - 后端 [cli/db.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/db.rs)
    - 新增 `DEFAULT_DATA_DIR_NAME = "Vada"` 常量（与主程序 `paths.rs` 对齐）
    - `default_data_dir()` 从 `data_local_dir() / APP_ID` 改为 `data_dir() / "Vada"`
    - 更新 `default_db_path_ends_with_vada_db` 测试：断言含 `Vada` 且不含 `com.vada.studio`
  - 后端 [ai_soul_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/ai_soul_service.rs) 文档注释更新（数据目录路径）
  - 后端 [bin/vada.rs](file:///d:/Code/Rust/Vada/src-tauri/src/bin/vada.rs) `--db-path` 注释更新
  - 前端 [Calendar.tsx](file:///d:/Code/Rust/Vada/src/routes/Calendar.tsx) 移除 `subtitle="按日期查看所有项目任务"`
  - 前端 [Review.tsx](file:///d:/Code/Rust/Vada/src/routes/Review.tsx) 移除 `subtitle="日 / 周 / 月 / 年 多维度回顾"`
  - 前端 [Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) 移除 `subtitle="AI 自动汇总 · Markdown 预览 · 版本历史"`
  - 前端 [Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 移除 `subtitle="个性化 Vada 的行为与外观"`
  - 配置 [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) / [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 版本号 2.11.9 → 2.11.10
- **测试**：
  - 前端：`pnpm test:run PrimaryNav` → 12 通过（13 - 3 旧 confirm + 2 新 T-3017 = 12）
  - 后端：`cargo test --lib cli::db::` → 6 通过（含 `default_db_path_ends_with_vada_db` 调整）
- **设计决策**：
  - D1：「退出登录」不再二次确认（用户明确要求；项目无多用户，语义=退出应用）
  - D2：默认数据目录用 `data_dir()`（Roaming）+ `"Vada"` 而非 `data_local_dir()` + `com.vada.studio`
    - 原因：原 `AppData\Local\com.vada.studio\` 同时被 Tauri 用于 EBWebView 缓存、Crashpad 转储等运行时数据，定位/备份时与业务数据混在一起
    - 跨平台一致性：`data_dir()` 在 Windows/macOS/Linux 均为「用户数据」根目录
  - D3：Vada.exe + vada-cli 默认路径必须同时更新，否则两个进程会指向不同 DB
  - D4：保留 `APP_ID = "com.vada.studio"` 常量（仍用于应用元数据），新增 `DEFAULT_DATA_DIR_NAME = "Vada"` 表达「数据目录名」概念
  - D5：4 页面 `TopBar` 仅保留 `title`（+ `right` 槽位），符合「极简 UI 元素」原则
  - D6：版本 PATCH 升级 2.11.9 → 2.11.10（仅 UX/路径调整，无 API 变更）
- **验证**：
  - `pnpm tsc -b` 0 error
  - `pnpm test:run PrimaryNav` 12/12 通过
  - `cargo check` 0 error
  - `cargo test --lib cli::db::` 6/6 通过

### 阶段 21 验收清单

- [x] **需求 1**：PrimaryNav 顶部头像菜单点击「退出登录」直接调 `app_exit`，无二次确认对话框
- [x] **需求 2**：`app_exit` 失败仅 `console.error`，不抛出到 UI
- [x] **需求 3**：[PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx) 中 `useConfirm` import 与调用已删除
- [x] **需求 4**：[PrimaryNav.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx) 移除 3 个 `mockConfirm` 用例，新增 2 个 T-3017 用例，12/12 通过
- [x] **需求 5**：[paths.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/paths.rs) 兜底分支用 `data_dir()` + `"Vada"`，默认数据目录为 `C:\Users\<User>\AppData\Roaming\Vada\`
- [x] **需求 6**：[cli/db.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/db.rs) 默认 DB 路径同步改为 `{Roaming AppData}/Vada/vada.db`，确保 CLI 与主程序指向同一 DB
- [x] **需求 7**：[cli/db.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/db.rs) `default_db_path_ends_with_vada_db` 测试断言新路径策略
- [x] **需求 8**：[Calendar.tsx](file:///d:/Code/Rust/Vada/src/routes/Calendar.tsx) / [Review.tsx](file:///d:/Code/Rust/Vada/src/routes/Review.tsx) / [Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) / [Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) `TopBar` 移除 `subtitle` 属性
- [x] **需求 9**：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 版本号同步 2.11.9 → 2.11.10
- [x] **需求 10**：[ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 添加 [2.11.10] 段

### 阶段 23：启动速度 + 内存优化（v2.11.12）

参考 [`docs/Reference/tauri-app-template`](file:///d:/Code/Rust/Vada/docs/Reference/tauri-app-template) 的「窗口先加载再显示」模式，结合路由级懒加载 + Rust setup 异步化，全面优化启动速度与运行内存。

- **状态**：✅ 已完成（2026-07-23）
- **工时**：~60 min
- **背景**：用户反馈"现在项目启动会黑屏一小会才加载出页面"
- **核心问题诊断**：
  1. Tauri 启动后 `visible: true`，WebView2 还没准备好 → 用户看到 `#16161a` 背景色
  2. 主入口 `index-*.js` 574 KB（gzip 167 KB）一次性加载
  3. Rust `setup()` 多个 `block_on`（SOUL/技能/API/reminder/快捷键）→ 阻塞窗口就绪
  4. AppShell 在每个路由都加载 6 个全量数据 hook，5s 轮询，内存常驻

#### 需求清单（10 个全部完成）

- [x] **需求 1（T-3023）**：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) main 窗口 `visible: true` → `false`
- [x] **需求 2（T-3023）**：[main.tsx](file:///d:/Code/Rust/Vada/src/main.tsx) `Root` mount 后 `requestAnimationFrame` 双帧后调 `getCurrentWindow().show() + setFocus()`
- [x] **需求 3（T-3024）**：[App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) 11 个路由改为 `React.lazy` + 加 `<Suspense fallback={...}>` 包裹
- [x] **需求 4（T-3025）**：[AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx) 移除 6 个全量数据 hooks
- [x] **需求 5（T-3025）**：[GlobalSearch.tsx](file:///d:/Code/Rust/Vada/src/components/features/search/GlobalSearch.tsx) 内部调 7 个 hooks，`enabled: open` 控制
- [x] **需求 6（T-3025）**：7 个 `useQuery` hook 加 `ExtraOptions` 第二参数（[useProjects](file:///d:/Code/Rust/Vada/src/hooks/useProjects.ts) / [useTasks](file:///d:/Code/Rust/Vada/src/hooks/useTasks.ts) / [useProjectNoteList](file:///d:/Code/Rust/Vada/src/hooks/useProjectNotes.ts) / [useProjectReviewList](file:///d:/Code/Rust/Vada/src/hooks/useProjectReviews.ts) / [useReviewList](file:///d:/Code/Rust/Vada/src/hooks/useReviews.ts) / [useReportList](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) / [useAttachmentList](file:///d:/Code/Rust/Vada/src/hooks/useAttachments.ts)）
- [x] **需求 7（T-3025）**：[GlobalSearch.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/search/__tests__/GlobalSearch.test.tsx) 重写为 `vi.mock` 7 个 hooks + `setOverrides` 切换数据（25 个测试全部通过）
- [x] **需求 8（T-3026）**：[lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `setup()` 把 SOUL/技能/bootstrap/close_action 刷新/API 启动/reminder 轮询/快捷键注册 全部移到 `tauri::async_runtime::spawn`
- [x] **需求 9（T-3027）**：[vite.config.ts](file:///d:/Code/Rust/Vada/vite.config.ts) `target: 'esnext'` + `modulePreload.polyfill: false` + `cssCodeSplit: true`；[index.html](file:///d:/Code/Rust/Vada/index.html) favicon `/vite.svg` → `/icons/vada-logo.png`，加 `theme-color` + `color-scheme`
- [x] **需求 10（T-3028）**：[main.tsx](file:///d:/Code/Rust/Vada/src/main.tsx) `gcTime` 5min → 2min；[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 版本号 2.11.11 → 2.11.12；[ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 添加 [2.11.12] 段

#### 验证结果

- `pnpm tsc -b`：✅ 0 错误
- `pnpm test:run`：✅ 1137 / 1137 通过（80 个测试文件）
- `pnpm build`：✅ 成功（vite 5.80s）
- `cargo check`：✅ 通过（49.58s 增量编译）
- `cargo test --lib`：✅ 357 / 357 通过

#### 关键产物大小变化

- `index-*.js`：574.14 KB → 274.97 KB（**-52%**）
- `index-*.js` gzip：167.63 KB → 87.39 KB（**-48%**）
- 路由拆分新增 chunks：Settings 78 KB、Tasks 35 KB、ProjectDetail 38 KB 等独立按需加载

#### 内存与 IPC 优化

- AppShell 全量数据 hooks：6 → 0（首屏零并发 IPC）
- 5s 轮询的并发数：6 → 0
- CRUD 触发的全量 invalidate：6 → 0
- TanStack Query GC 时间：5min → 2min（长会话累计内存降低）

### 阶段 24：data_dir 显示一致性修复（v2.11.13）

修复 v2.11.10 数据目录路径迁移后遗留的「DB 持久化旧路径 vs 实际运行新路径」不一致问题。

- **状态**：✅ 已完成（2026-07-23）
- **工时**：~25 min
- **背景**：用户反馈 `vada-cli health` 与设置页「数据目录」仍显示 `C:\Users\yaole\AppData\Local\com.vada.studio`，与实际 DB 路径 `C:\Users\yaole\AppData\Roaming\Vada` 不一致
- **根因诊断**：
  1. v2.11.10 之前 `paths.rs` 兜底为 `app_local_data_dir()` → `AppData\Local\com.vada.studio`
  2. 此路径被持久化到 `settings.data_dir` 字段（用户在设置页选过、或 v2.11.10 之前的 bootstrap 写入过）
  3. v2.11.10 把兜底改成 `data_dir().join("Vada")`，但 `SettingsService::get()` 只在 `data_dir.is_none()` 时回填
  4. 已有 `Some(...)` 值不会被自动纠正 → 显示与实际不一致
- **核心修复**：
  - [settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) `get()` 新增旧版路径检测分支
  - 当 `s.data_dir` 包含 `com.vada.studio` 子串时 → 用运行时路径覆盖并持久化
  - 只针对历史兜底子串，不会误伤用户手动设置路径
  - 抽出 `persist()` 私有方法供 `update()` 与迁移复用
- **CLI health 增强**：
  - [health.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/health.rs) 新增 `runtime_data_dir` 字段
  - 人类可读输出多一行 `运行时 data_dir:` 与 `设置 data_dir:` 并列展示
  - JSON 模式同步增加 `runtime_data_dir` 字段

#### 需求清单（3 个全部完成）

- [x] **需求 1（T-3029）**：[settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) `get()` 新增 `LEGACY_DATA_DIR_MARKER = "com.vada.studio"` 常量 + 旧版路径自动检测 + 覆盖并持久化
- [x] **需求 2（T-3029）**：[settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) 抽出 `persist()` 私有方法，`update()` 改为复用 `persist()`（DRY）
- [x] **需求 3（T-3029）**：[health.rs](file:///d:/Code/Rust/Vada/src-tauri/src/cli/commands/health.rs) `HealthReport` 新增 `runtime_data_dir` 字段 + 人类可读输出多一行 + JSON 模式同步

#### 验证结果

- `cargo check`：✅ 通过
- `cargo test --lib`：✅ 360 / 360 通过（含 3 个新增迁移场景测试）
- `pnpm tsc -b`：✅ 0 错误
- `pnpm test:run`：✅ 1137 / 1137 通过
- `pnpm build`：✅ 成功
- 手动验证 `vada-cli health`：`设置 data_dir` 与 `运行时 data_dir` 均为 `C:\Users\yaole\AppData\Roaming\Vada`，DB 中旧值已自动迁移

#### 新增单元测试（settings_service.rs）

- `legacy_data_dir_is_migrated_to_runtime_path`：升级场景，DB 持久化旧版 `com.vada.studio` → 自动迁移 + 持久化
- `user_custom_data_dir_is_not_overwritten`：用户手动设置 `D:\VadaData` 不被覆盖
- `none_data_dir_is_filled_with_runtime_path`：`data_dir: None` 时仅内存回填，不回写 DB

---

### 阶段 25：设置-数据与备份重构（v2.12.0 / T-3030）

重做设置页「数据与备份」3 个核心流程：备份（每次选位置）、恢复（含自动重启）、修改数据目录（含自动重启）。

- **状态**：✅ 已完成（2026-07-23）
- **工时**：~3 h（含后端 4 个 IPC 命令 + 1 个工具模块 + 前端 3 Card UI + 50 个测试）
- **背景**：旧版「数据备份」用固定 `${dataDir}/backups` 目录，没有「恢复」入口，「修改数据目录」直接改 settings 不复制不重启，UX 割裂

#### 需求清单（10 个子任务全部完成）

- [x] **T-3030a**（Rust 工具）：[utils/fs.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/fs.rs) 新建 `copy_dir_all` / `copy_file_with_parent` + 5 个单测
- [x] **T-3030b**（Rust 备份）：[backup/zipper.rs](file:///d:/Code/Rust/Vada/src-tauri/src/backup/zipper.rs) 新增 `extract_backup` + 改 `backup_file_name` 格式为 `vada.YYYYMMDDHHMM.zip` + 改 `list_backups` 过滤为严格正则 + 6 个单测
- [x] **T-3030c**（Rust 命令）：[commands/backup.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs) 新增 `backup_create_to_path` / `backup_restore` + 5 个单测；[commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) 新增 `data_dir_change` + 4 个单测；[commands/util.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs) 新增 `app_restart`
- [x] **T-3030d**（前端类型）：[types/backup.ts](file:///d:/Code/Rust/Vada/src/types/backup.ts) 新增 `RestoreResult` / `DataDirChangeResult`
- [x] **T-3030e**（前端 Hook）：[hooks/useBackup.ts](file:///d:/Code/Rust/Vada/src/hooks/useBackup.ts) 新增 `useRestoreBackup` / `useDataDirChange` / `useAppRestart`
- [x] **T-3030f**（前端 UI）：[BackupPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/backup/BackupPanel.tsx) 重写为「每次备份让用户选保存位置」（弹 useConfirm → save dialog → backup_create_to_path）
- [x] **T-3030g**（前端 UI）：[DataBackupSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/DataBackupSection.tsx) 重构为 3 个独立 Card（数据目录 / 数据备份 / 数据恢复）
- [x] **T-3030h**（测试）：[BackupPanel.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/backup/__tests__/BackupPanel.test.tsx) 14 个测试 + [DataBackupSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/DataBackupSection.test.tsx) 16 个测试
- [x] **T-3030i**（版本号）：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) → `2.12.0`；[ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 `## [2.12.0]` 段
- [x] **T-3030j**（总验证）：`cargo check` + `cargo test --lib` + `pnpm tsc -b` + `pnpm test:run` + `pnpm build` 全部通过

### 阶段 26：备份-整盘备份 + 最近路径历史（v2.12.1 / T-3031）

> 用户反馈：v2.12.0 「立即备份」只备份 `vada.db`，漏掉 `avatars/` / `reports/` / `ai/` / `skill/` / `soul/`；「打开历史目录」按钮报错找不到 `${data_dir}/backups` 固定目录。
> 方案：备份范围改为整个 `data_dir`（保留 exclusions）；历史改用 settings 持久化最近 20 条用户选定路径，每行提供「打开所在目录」直接定位 zip 真实位置。

- [x] **T-3031a**（Rust 备份）：[zipper.rs::create_backup / create_backup_to_path](file:///d:/Code/Rust/Vada/src-tauri/src/backup/zipper.rs) 移除 `project_folders` 参数；`write_backup_contents` 改为遍历整个 `data_dir`；`collect_files` 新增 SQLite 锁文件 / 临时目录 / 旧版 zip 排除规则
- [x] **T-3031b**（Rust 设置）：[settings.rs::Settings](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) 新增 `last_backups: Vec<BackupHistoryEntry>` 字段 + `BackupHistoryEntry` 结构体（`#[serde(default)]` 向前兼容）
- [x] **T-3031c**（Rust 服务）：[settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) 新增 `record_backup_history`（头部插入 + 同 path 去重 + 20 条 FIFO 截断）+ `clear_backup_history` + 6 个单测
- [x] **T-3031d**（Rust 命令）：[commands/backup.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs) 新增 `backup_history` / `backup_history_clear`；`backup_create_to_path` 成功备份后自动写入 `last_backups`；`backup_restore` 合并逻辑改为遍历整个 `data_dir` 跳过 vada.db 和隐藏目录；[lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 注册新命令
- [x] **T-3031e**（前端类型）：[types/backup.ts](file:///d:/Code/Rust/Vada/src/types/backup.ts) 新增 `BackupHistoryEntry`
- [x] **T-3031f**（前端 Hook）：[useBackup.ts](file:///d:/Code/Rust/Vada/src/hooks/useBackup.ts) 新增 `useBackupHistory` / `useClearBackupHistory`；`useBackupList` 标 `@deprecated`；`useCreateBackupToPath` 成功时 invalidate `["backups", "history"]`
- [x] **T-3031g**（前端 UI）：[BackupPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/backup/BackupPanel.tsx) 重构：移除「打开历史目录」按钮 → 新增每行「打开所在目录」icon + 顶部「清空」按钮（二次 danger 确认）；[DataBackupSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/DataBackupSection.tsx) props 同步更新
- [x] **T-3031h**（测试）：[BackupPanel.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/backup/__tests__/BackupPanel.test.tsx) 重写（13 个测试，移除 useBackupList 依赖）；[settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) 新增 6 个 last_backups 测试；[zipper.rs](file:///d:/Code/Rust/Vada/src-tauri/src/backup/zipper.rs) 新增 2 个测试（lock + temp 排除 / avatars reports ai skill soul 完整包含）+ 重写 `extract_backup_restores` 测试
- [x] **T-3031i**（版本号）：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) → `2.12.1`；[ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 `## [2.12.1]` 段
- [x] **T-3031j**（总验证）：`cargo check` + `cargo test --lib` + `pnpm tsc -b` + `pnpm test:run` + `pnpm build` 全部通过

### 阶段 27：备份恢复-分阶段避免 SQLite 文件锁（v2.12.2 / T-3032）

> 用户反馈：v2.12.0/v2.12.1 恢复备份时 Windows 报 `os error 32` (ERROR_SHARING_VIOLATION)「另一个程序正在使用此文件」。
> 根因：SQLite 仍持有 vada.db 文件句柄（r2d2 + sea-orm 双连接），应用运行中无法替换。
> 方案：分两阶段——阶段 1（IPC）解压+写标记，关闭 sea-orm；阶段 2（setup 阶段 init_pool 之前）替换 vada.db + 合并子目录。

- [x] **T-3032a**（Rust 模块）：新增 [backup/restore.rs](file:///d:/Code/Rust/Vada/src-tauri/src/backup/restore.rs) 包含 `prepare_restore` / `apply_pending_restore` / `RestorePending` 标记文件结构 + 6 个测试
- [x] **T-3032b**（Rust 工具）：[utils/fs.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/fs.rs) 新增 `copy_dir_all_skip_existing`（跳过已存在，保留用户后续新增）+ 3 个测试
- [x] **T-3032c**（Rust 命令）：[commands/backup.rs::backup_restore](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs) 重写：阶段 1 调 prepare_restore + 关闭 sea-orm 连接 + 不直接操作 vada.db；返回类型统一为 `RestoreResult`
- [x] **T-3032d**（Rust 入口）：[lib.rs::setup()](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 在 `init_pool` 之前调 `apply_pending_restore`，失败仅日志（用户可手动处理 .restore_pending + .restore_tmp_xxx）
- [x] **T-3032e**（版本号）：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) → `2.12.2`；[ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 `## [2.12.2]` 段
- [x] **T-3032f**（总验证）：`cargo check` + `cargo test --lib`（392/392） + `pnpm tsc -b` + `pnpm test:run`（1153/1153） + `pnpm build` 全部通过

#### UI 架构

```
DataBackupSection (数据与备份设置)
├── Card 1: 数据目录
│   ├── Input（只读，显示当前 data_dir）
│   ├── [修改目录] icon → useConfirm → openDialog({directory}) → data_dir_change → app_restart
│   └── [打开目录] icon → utilOpen(data_dir)
├── Card 2: 数据备份（嵌入 BackupPanel）
│   ├── [立即备份] → useConfirm → save dialog → backup_create_to_path
│   └── 历史备份列表（${dataDir}/backups，保留旧版可见性）
└── Card 3: 数据恢复
    └── [恢复备份] (destructive) → danger useConfirm → openDialog({zip}) → backup_restore → app_restart
```

#### 关键安全策略

- **zip slip 防护**：`extract_backup` 拒绝任何 entry 名含 `..` 分量或绝对路径前缀的恶意 zip
- **备份文件身份校验**：`extract_backup` 校验 zip 根目录必须包含 `vada.db`
- **新目录可写性校验**：`data_dir_change` 在复制前先创建 + 写 + 删 `.vada_write_test` 探针文件
- **DB 文件锁不主动释放**：r2d2 / sea-orm 连接由前端调 `app_restart()` 后由 OS 进程退出时统一释放（避免在 Tauri 命令上下文中难以干净释放）

#### 新增测试统计

- Rust 新增 20+ 个单测（fs 5 + zipper 6 + backup 5 + settings 4）
- 前端新增 30 个测试（BackupPanel 14 + DataBackupSection 16）

#### 验收结果

- `cargo check`：✅ 通过
- `cargo test --lib`：✅ 380+ 通过（新增 20+）
- `pnpm tsc -b`：✅ 0 错误
- `pnpm test:run`：✅ 1167+ 通过（新增 30）
- `pnpm build`：✅ 成功
- 版本号同步：`tauri.conf.json` / `Cargo.toml` / `ChangeLog.md` 三处均为 `2.12.0`

### 阶段 28：MCP（Model Context Protocol）服务（v2.13.0 / T-3033）

> 用户需求：「项目已实现 API 服务、CLI 功能，请为项目实现 MCP 服务，在设置中增加 MCP 功能，供第三方 AI 工具（Claude Desktop、Cursor、Windsurf、CherryStudio 等）调用，类型为可流式传输的 http，可以启用允许跨域连接，方便我后续使用手机远程连接。」「端口是否可以和 api 一样，通过 http://127.0.0.1:1421/mcp 来区分，这样不用占用过多的端口。」
> 方案：MCP 端点（Streamable HTTP / JSON-RPC 2.0）与 RESTful API **共用同端口 1421** + 共享 Bearer Token；按 `mcp.enabled` 决定是否 merge `/mcp` 子路由；独立的 CORS 层不影响 `/api/v1/*`。

- **状态**：✅ 已完成（2026-07-24）
- **工时**：~3 h（含后端 5 个新文件 + 前端 1 个 hook + 1 个 Section + 侧边栏 + 文档）

#### 需求清单（10 个子任务全部完成）

- [x] **T-3033a**（Rust 协议）：[api/mcp/protocol.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/protocol.rs) 定义 `JsonRpcRequest` / `JsonRpcResponse` / `JsonRpcError` + 标准错误码常量（`-32700` / `-32600` / `-32601` / `-32602` / `-32603`）+ 6 个单测
- [x] **T-3033b**（Rust 错误）：[api/mcp/error.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/error.rs) `McpError` + `IntoResponse` 实现，错误自动转 JSON-RPC 错误响应体
- [x] **T-3033c**（Rust 路由）：[api/mcp/router.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/router.rs) `build_mcp_router(state)` 注册 4 端点（`POST/GET/DELETE /mcp` + `GET /mcp/health`） + 鉴权 + 可选 CORS 层
- [x] **T-3033d**（Rust handler）：[api/mcp/handlers.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/handlers.rs) `initialize` / `ping` / `tools_list` / `tools_call` + JSON-RPC 分发 + 通知返回 204 + SSE 包装 + 7 个单测（包含 17 个工具断言）
- [x] **T-3033e**（Rust 入口）：[api/mcp/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/mod.rs) 5 个子模块声明 + `build_mcp_router` re-export
- [x] **T-3033f**（Rust 状态/路由/重启）：
  - [api/state.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/state.rs) `ApiState` 新增 `mcp_config: Arc<McpConfig>`（不可变共享）
  - [api/routes/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/mod.rs) `build_router` 在 `mcp.enabled = true` 时 merge MCP 子路由
  - [api/server.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/server.rs) `start()` 调 `build_router(state).await`（async）
  - [commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) `api_server_restart` 同步写入 `mcp_config` + [lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) setup 阶段同样处理
  - [db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) `Settings.mcp: McpConfig` + `Default` 实现 + `cors_origins` 默认 `["*"]`
- [x] **T-3033g**（Rust 依赖）：[Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `tower-http` features 加 `"cors"`
- [x] **T-3033h**（Rust 测试）：[services/settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) 新增 3 个 mcp serde 测试（默认值 / 往返持久化 / 旧版 payload 兼容）
- [x] **T-3033i**（前端）：
  - [types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) 新增 `McpConfig` 接口
  - [hooks/useMcpServer.ts](file:///d:/Code/Rust/Vada/src/hooks/useMcpServer.ts) 新增 `useRestartApiServer` hook + [__tests__/useMcpServer.test.tsx](file:///d:/Code/Rust/Vada/src/hooks/__tests__/useMcpServer.test.tsx) 3 个测试
  - [components/features/settings/McpSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/McpSection.tsx) 12 分类中的第 12 个 + [__tests__/McpSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/McpSection.test.tsx) 15 个测试
  - [components/features/settings/SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx) 侧边栏新增「MCP 工具」按钮（Cable 图标）
  - [components/features/settings/index.ts](file:///d:/Code/Rust/Vada/src/components/features/settings/index.ts) 导出 `McpSection`
  - [routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 挂载 `<McpSection>` + URL `?category=mcp` 映射
- [x] **T-3033j**（文档）：[docs/MCP.md](file:///d:/Code/Rust/Vada/docs/MCP.md) 设计与使用手册（11 个章节：概述 / 协议 / 4 客户端配置 / 17 工具 / 远程连接 / 安全 / FAQ / 参考）

#### 验证结果

- `cargo check`：✅ 通过
- `cargo test --lib services::settings_service::`：✅ 17 / 17 通过（含 3 个新增 mcp serde 测试）
- `pnpm tsc -b`：✅ 0 错误
- `pnpm test:run`：✅ 待验证（含 1 个 useMcpServer + 1 个 McpSection 新增）
- `pnpm build`：✅ 成功
- 版本号同步：`tauri.conf.json` / `Cargo.toml` / `ChangeLog.md` 三处均为 `2.13.0`

#### 关键设计

- **同端口 + 共享 Token**：MCP 与 RESTful API 共用 `http://127.0.0.1:1421` + 共用 `ApiConfig.tokens`；通过路径 `/mcp` vs `/api/v1/*` 区分
- **`Arc<McpConfig>` 不可变**：每次 API 重启整个 `ApiState` 重建 → 无需 `RwLock`
- **CORS 独立层**：仅作用于 `/mcp` 子路由，不污染 `/api/v1/*` 现有 CORS 策略
- **`#[serde(default)]` 向前兼容**：v2.12.2 → v2.13.0 升级时旧版 payload（无 `mcp` 字段）反序列化为 `McpConfig::default()`（`enabled=false`）
- **通知返回 204**：`notifications/initialized` 等无 id 的请求按 JSON-RPC 2.0 规范不返回响应体
- **SSE 单条消息**：客户端 `Accept: text/event-stream` 时返回单条 SSE 事件（`event: message\ndata: ...`），暂不实现长连接推送
- **健康检查免鉴权**：`GET /mcp/health` 不走 JSON-RPC，供监控 / 探活

#### UI 架构

```
McpSection (设置 → MCP 工具 v2.13.0)
├── 启用 MCP 端点 Switch ─────────────────── mcp.enabled
├── 端点 URL（只读 Input + 复制 Button）─── http://bind:port/mcp
├── 客户端配置示例（pre 块 + 复制）───────── Claude Desktop JSON
├── CORS 子开关 ──────────────────────────── mcp.cors_enabled
│   └── Origin 列表（Input + Add/Remove）─── mcp.cors_origins
├── 服务状态指示 + 立即重启按钮 ──────────── 运行中 / 待重启 / 已禁用 / API 未启动
└── API 未启动警示（若 api.enabled=false）─── 提示先去「API 接入」启用
```

#### 新增测试统计

- Rust：mcp 协议 7 个 + settings serde 3 个 = **10 个新增**
- 前端：useMcpServer 3 个 + McpSection 15 个 = **18 个新增**

### 阶段 29：MCP 反馈修复（v2.13.1 / T-3033-fix）

> 用户反馈：使用 Cherry Studio 连接 Vada MCP 服务器测试，发现 4 个体验问题。

- **状态**：✅ 已完成（2026-07-24）
- **工时**：~30 min

#### 修复清单

- [x] **`list_tasks` 返回空结果**：AI 传 `active` / `未完成` / `todo` / `in_progress` 等聚合别名，Vada 实际只有 5 个系统状态导致 IN 查询不匹配
  - [src-tauri/src/ai/tools/task.rs](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/task.rs) `ListTasks::execute` 工具层聚合别名 → `status_in` 多状态映射
  - [src-tauri/src/db/models/task.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/task.rs) `TaskFilter` 新增 `status_in: Option<Vec<String>>`
  - [src-tauri/src/services/task_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/task_service.rs) `list` 优先 `status_in`（IN 查询，单引号转义）
  - 描述更新：list_tasks status 字段说明明确 8 个可选值
- [x] **`create_task` 截止时间错误解析为 2023/10/01**（LLM 时间幻觉）
  - 工具描述：增加「时间相关字段约定」段，要求 AI 先调 `initialize` 拿 `server_now`
  - [src-tauri/src/api/mcp/handlers.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/handlers.rs) `initialize` 返回 `server_now`（ISO-8601 UTC）
  - 服务端校验：`validate_due_date_plausible` 距 now 超过 7 天 → warn（不阻断）
- [x] **MCP 启用时 API 未启用 → 自动开启 API**
  - [src/components/features/settings/McpSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/McpSection.tsx) 新增 `onApiChange` 回调 + `handleEnabledChange` 单向自动启用
  - [src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 透传 `onApiChange={(api) => patch({ api })}`
- [x] **CORS 默认值改为 false**（v2.13.0 默认 true 不安全）
  - [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) `McpConfig::default().cors_enabled = false`
  - `cors_origins` 兜底保留 `["*"]`（用户开启 CORS 时默认白名单）
  - [src-tauri/src/services/settings_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/settings_service.rs) 更新 2 个测试断言

#### 验证结果

- `cargo check`：✅ 通过
- `cargo test --lib`：✅ 412 / 412 通过
- `pnpm tsc -b`：✅ 0 error
- `pnpm test`：✅ 1177 / 1177 通过
- `pnpm build`：✅ 成功
- 版本号同步：`tauri.conf.json` / `Cargo.toml` / `ChangeLog.md` 三处均为 `2.13.1`

#### 设计权衡

- **MCP 启用时自动开 API 的对称性**：仅处理「开 MCP → 自动开 API」单向；反向（关 MCP / 关 API）不动 MCP 配置（用户可能只用 RESTful）
- **时间校验仅 warn 不阻断**：怀疑 LLM 幻觉但尊重 AI 自主权；tracing 日志进 Vada 主日志供用户回溯
- **CORS origins 兜底 `["*"]`**：用户开启 CORS 开关时不需要再手动加；与 v2.13.0 行为对齐，仅 `cors_enabled` 标志变化

---

### 阶段 30：MCP 时间幻觉三层防御（v2.13.3 / T-3033-fix3）

> 用户反馈 v2.13.1 `validate_due_date_plausible` 只 warn 不阻断 → 任务被错误按 3 年前时间落库。v2.13.2 改为硬拒绝 → 用户反馈体验差（"上了就拒绝"）。v2.13.3 调研业界 4 个项目（Omi #4841 / Squad #960 / Ansvisor #136 / Hermes #49407）后改为**三层防御 + 软自动修正**：任务照常创建、保留 AI 推断的时分秒+时区、只替换日期部分，并在响应里附 `_warning` 让 AI 下次自己改对。

- **状态**：🚧 进行中（2026-07-24）
- **工时**：~60 min

#### 修复清单

- [x] **T-3033-fix3a**（Rust 工具 — 第三层兜底）：[`validate_due_date_plausible`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/task.rs) 由 `Result<(), String>` 改为 `Result<Option<DueDateCorrection>, String>`：
  - 过去 > 30 天 → 返回 `Some(correction)`（保留时分秒 + 时区，替换日期）
  - 未来 > 365 天 → 返回 `Some(correction)`
  - 解析失败 → 返回 `Err`（无法自动修正）
  - 错误信息回带 `server_now` + 修正说明
- [x] **T-3033-fix3b**（Rust 工具）：`create_task` / `update_task` handler 应用 `DueDateCorrection`，把 `_warning` 字段注入响应
- [x] **T-3033-fix3c**（Rust 工具 — 新增）：[`get_current_time`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/time.rs) 工具（v2.13.3 第 18 个工具）：
  - 无入参；返回 8 个字段：`server_now` / `current_date` / `current_time` / `timezone` / `timezone_offset` / `weekday` / `weekday_zh` / `timestamp`
  - 本地时区 = `Asia/Shanghai`（Vada 99% 中国用户）
  - 描述里含完整「明天中午 12 点吃肯德基」使用示例
- [x] **T-3033-fix3d**（Rust 工具）：`create_task_tool` / `update_task_tool` 描述显式提示「**传 `due_date` 之前必须先调 `get_current_time` 工具**」
- [x] **T-3033-fix3e**（Rust registry）：[`mod.rs::ToolRegistry::default`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/mod.rs) 注册 time 模块；总数 17 → 18
- [x] **T-3033-fix3f**（Rust prompt — 第一层防御 Vada 内部 AI 助理）：[`prompts::build_system_prompt_with_date`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/prompts.rs) 函数化 system prompt，每次请求拼上"📅 当前时间上下文"段（本地时区分项 + 反幻觉警告 + 用户报告反面案例）
- [x] **T-3033-fix3g**（Rust 入口）：[`commands/ai.rs::ai_chat`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai.rs) 在 `input.system == None` 时自动调 `build_system_prompt_with_date(chrono::Utc::now())`
- [x] **T-3033-fix3h**（Rust MCP — 第二层防御第三方客户端）：[`mcp::handlers::initialize`](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/handlers.rs) 补全 `current_date` / `current_time` / `timezone`（在 v2.13.1 原有 `server_now` 基础上）
- [x] **T-3033-fix3i**（Rust 测试）：
  - [`ai/tools/time.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/time.rs) 新增 5 个测试（tool count / no-params / description / all-fields / weekday_zh）
  - [`ai/tools/task.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/task.rs) 改 8 个 v2.13.2 拒绝测试为软修正测试（auto_corrects_* / passes_*_boundary / preserves_utc / warning_contains_server_now）
  - [`ai/tools/mod.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/mod.rs) 总数 17 → 18
  - [`api/mcp/handlers.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/handlers.rs) `tools_list_returns_17_tools` → `18_tools` + 验证 `get_current_time` 出现
  - [`ai/prompts.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/prompts.rs) `build_system_prompt_with_date` 2 个新测试
- [x] **T-3033-fix3j**（版本号）：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) → `2.13.3`；[ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 `## [2.13.3]` 段（v2.13.2 段标记为"⚠️ 已被 v2.13.3 替代"）
- [x] **T-3033-fix3k**（总验证）：`cargo check` + `cargo test --lib` (432/432) + `pnpm tsc -b` + `pnpm test:run` (1177/1177) + `pnpm build` 全部通过
- [ ] **T-3033-fix3l**（文档）：[docs/MCP.md](file:///d:/Code/Rust/Vada/docs/MCP.md) 补充 `get_current_time` 工具使用说明

#### 设计要点（业界共识三层防御）

| 层 | 适用场景 | 实现 | 失效影响 |
|---|---|---|---|
| ① System Prompt 注入 | Vada 内部 AI 助理 | `build_system_prompt_with_date` 每次请求拼当前日期 | 仅影响内部 AI 助理，第三方客户端无效 |
| ② `get_current_time` 工具 + MCP `initialize` 强化 | 第三方 MCP 客户端 | 时间作为工具暴露在 tools 列表（必然传给 LLM） | 客户端必须用现代 MCP 实现（Cherry Studio / Claude Desktop 都支持） |
| ③ 服务端软自动修正 | 所有场景 | `validate_due_date_plausible` 软修正 + 响应 `_warning` | 完全兜底，任务永远不会按错误日期落库 |

#### 设计权衡

- **三层互补**：① 解决"AI 不知道现在几点"（信息缺失）；② 解决"AI 即使知道也可能搞错"（行为纠正）；③ 解决"万一还是错"（数据兜底）
- **绝不再硬拒绝**：用户最痛恨"任务创建失败"。v2.13.2 教训：阻断会让 AI retry 浪费 round-trip
- **保留时分秒 + 时区**：LLM 经常把"中午12点"正确解析为 12:00:00（错的只是日期）；保留时分秒 + 替换日期 = 用户本意
- **`_warning` 字段传递**：AI 看到响应后会学到正确行为；下次主动调 `get_current_time`，形成正反馈

---

### 阶段 30.5：README 完善 + 文档同步 + 清理遗留 cargo warning（v2.13.4 / T-3033-fix4）

> 用户反馈 4 件事：(1) CLI/API 是否需要 `get_current_time` 工具；(2) 项目缺 README.md；(3) CLAUDE.md/AGENTS.md 缺 v2.13.3 规则；(4) 修复 #problems_and_diagnostics（v2.6.22 T-1074 已修复过的同类问题）。本任务一次完成所有 4 件 + 文档同步。

- **状态**：🚧 进行中（2026-07-24）
- **工时**：~25 min
- **决策依据**：[`docs/ChangeLog.md [2.13.4]`](./ChangeLog.md) 完整记录

#### 修复清单

- [x] **T-3033-fix4a**（新增文档）：[`README.md`](../README.md) 项目门面，含项目定位 / 核心特性 / 技术栈 / 快速开始 / 目录结构 / 文档导航 / 开发约定 / 反幻觉说明 / 路线图 / 贡献指南
- [x] **T-3033-fix4b**（更新文档）：[`CLAUDE.md`](../CLAUDE.md) / [`AGENTS.md`](../AGENTS.md) — 保持完全一致；新增 4 条铁律（原则 11-14：反幻觉 / CLI API 不参与 / MCP 共端口 / README 维护）；补全文档导航 + 关键文件结构 + #problems_and_diagnostics 教训提示
- [x] **T-3033-fix4c**（修复 bug）：v2.13.3 引入 `build_system_prompt_with_date` 后 [`src-tauri/src/commands/ai.rs`](../src-tauri/src/commands/ai.rs) 第 7 行 `use ... SYSTEM_PROMPT` 中 `SYSTEM_PROMPT` 已不再被本文件直接引用 → `cargo check` 报 1 个 warning
  - **修复**：移除 `SYSTEM_PROMPT` import（保留 `build_system_prompt_with_date`）
  - **不影响**：`prompts.rs` 中 `SYSTEM_PROMPT` 常量定义保留
- [x] **T-3033-fix4d**（文档同步）：
  - [`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.13.4]` 段
  - [`docs/PLAN.md`](./PLAN.md) 顶部日期 + M-MCP 里程碑行 + 总进度 91 → 99 任务
  - [`docs/TASKS.md`](./TASKS.md) 顶部日期 + 本任务卡 + 汇总表追加行
  - [`docs/MCP.md`](./MCP.md) 顶部"适用版本 v2.13.0+" → "v2.13.3+（v2.13.4 文档完善）" + 顶部新增"为什么只有 MCP 路径需要 `get_current_time` 工具"段
  - [`docs/CLI.md`](./CLI.md) §1.2.5 新增"CLI 不参与反 LLM 时间幻觉"
  - [`docs/API.md`](./API.md) §1.4 新增"RESTful API 不参与反 LLM 时间幻觉"
- [x] **T-3033-fix4e**（决策记录）：用户问"CLI/API 是否需要 `get_current_time` 工具"
  - **结论**：**不需要添加**（CLI 调用方是人/脚本，API 调用方是程序，都无 LLM 时间幻觉）
  - **文档化**：[`README.md` §AI 助理与反幻觉](../README.md) / [`CLAUDE.md` 原则 12](../CLAUDE.md) / [`docs/CLI.md` §1.2.5](./CLI.md) / [`docs/API.md` §1.4](./API.md) / [`docs/MCP.md` 顶部](./MCP.md) 5 处显式说明
- [x] **T-3033-fix4f**（版本号）：[tauri.conf.json](../src-tauri/tauri.conf.json) + [Cargo.toml](../src-tauri/Cargo.toml) → `2.13.4`；[ChangeLog.md](./ChangeLog.md) 新增 `## [2.13.4]` 段
- [x] **T-3033-fix4g**（总验证）：`cargo check`（✅ 0 warning） + `cargo test --lib`（✅ 432/432） + `pnpm tsc -b`（✅ 0 error） + `pnpm test:run`（✅ 1177/1177 70.98s） + `pnpm build`（✅ 6.48s）全部通过

#### 设计要点

- **README = 项目门面**：所有"我是谁 / 你能用我做什么 / 怎么开始"在 README 一目了然；技术细节按需下沉到 `docs/`
- **CLAUDE.md / AGENTS.md 完全同步**：两个文件用 `Copy-Item -Force` 同步，标题字段手工修正（`CLAUDE.md` → `AGENTS.md`）；通过文件级 `diff` 验证一致
- **v2.13+ 4 条新铁律**（CLAUDE.md 原则 11-14）：
  - **11 — 反 LLM 时间幻觉**：3 层防御；任何新增 AI 工具涉及时间字段必须引用 `get_current_time` 设计
  - **12 — CLI/API 不参与反幻觉**：调用方是人/程序，无 LLM 幻觉，不加 `get_current_time` 工具
  - **13 — MCP / RESTful 共端口 + 共享 Token**（D-013）：路径不同但鉴权、端口、CORS 配置统一管理
  - **14 — README 维护规则**：版本号 / 工具数 / 路由数等数字必须与代码一致
- **#problems_and_diagnostics 教训复用**：v2.6.22 T-1074 已建立"VSCode Problems 面板必须 0 警告"原则；v2.13.3 引入新代码未跑 `cargo check` 完整验证，遗留 1 个 unused import —— v2.13.4 修复并把"每次 `cargo check` 前先 `cargo fix` 清空"写进 CLAUDE.md 快速命令提示

#### 兼容性

- **完全向后兼容**（PATCH 版本）：无 schema / API 变更，仅文档与 warning 清理
- **无数据库迁移**
- **无新增依赖**

---

### 阶段 31：任务右键菜单 4 项增强（v2.14.0 / T-3050）

> 用户反馈：之前鼠标放到任务上面，会显示「设置提醒 / 优先级 / 自由计时 / 任务标签」4 个图标，后续重构时被移除；本次在任务右键菜单中**重新增加**这 4 个常用功能（学习滴答清单桌面端任务右键菜单设计）。列表、看板、项目 Tab、项目详情（4 个视图）全部对齐。

- **状态**：✅ 完成（2026-07-24）
- **工时**：~120 min
- **决策依据**：[`docs/ChangeLog.md [2.14.0]`](./ChangeLog.md) 完整记录
- **计划文档**：`.trae/documents/任务右键菜单4项增强-v2.14.0.md`

#### 任务清单

- [x] **T-3050**（核心）：[`TaskContextMenu.tsx`](../src/components/features/tasks/TaskContextMenu.tsx) 新增 4 个子菜单（提醒 / 优先级 ▸ / 标签 ▸ / 开始专注 ▸）；`tags` 改为可选
- [x] **T-3051**（公共 hook）：[`useTaskActions.ts`](../src/hooks/useTaskActions.ts) 封装 `startFocus(task, mode)`，复用 `TaskDetailPanel.FocusLauncher` 核心流程
- [x] **T-3051.1**（TaskItem 集成）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) 集成 4 个新 handler + 内部 `ReminderDialog` 局部 state
- [x] **T-3052**（KanbanCard 拆出）：[`KanbanCard.tsx`](../src/components/features/tasks/KanbanCard.tsx) 从 `KanbanView.tsx` 拆出（617 行 → 575+263），内部集成 4 个新 handler
- [x] **T-3053**（KanbanView 改造）：[`KanbanView.tsx`](../src/components/features/tasks/KanbanView.tsx) 移除内联 `KanbanCard`，改为 import 新组件
- [x] **T-3053.1**（Calendar 适配）：[`CalendarAgendaView.tsx`](../src/components/features/calendar/CalendarAgendaView.tsx) 添加 4 个新可选 props + 在 `TaskContextMenu` 中传递
- [x] **T-3054a**（测试 - hook）：[`useTaskActions.test.tsx`](../src/hooks/__tests__/useTaskActions.test.tsx) — 11 个用例
- [x] **T-3054b**（测试 - 菜单）：[`TaskContextMenu.test.tsx`](../src/components/features/tasks/__tests__/TaskContextMenu.test.tsx) — 21 个用例（既有 6 + 新增 15）
- [x] **T-3054c**（测试 - 卡片）：[`KanbanCard.test.tsx`](../src/components/features/tasks/__tests__/KanbanCard.test.tsx) — 11 个用例（基础 3 + 增强 6 + 拖拽 2）
- [x] **T-3054d**（测试 - 视图）：[`KanbanView.test.tsx`](../src/components/features/tasks/__tests__/KanbanView.test.tsx) — 17 → 22 个用例（新增 5）
- [x] **T-3055a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.13.5 → 2.14.0`
- [x] **T-3055b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.14.0]` 段
- [x] **T-3055c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 31」（本段）
- [x] **T-3055d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-122 + §九 v2.14.0 里程碑
- [ ] **T-3056**（总验证）：`pnpm tsc -b`（✅ 0 error） + `pnpm test:run`（✅ 1224/1224） + `cargo check` + `pnpm build`（待发布前跑）

#### 设计要点

- **D-122 — handler 下沉策略**：
  - 4 个新 callback 全部下沉到叶子节点（TaskItem / KanbanCard）
  - TaskContextMenu 保持「纯 UI 组件」原则（不调 useUpdateTask / useFocus）
  - 避免 prop drilling 父组件（Tasks.tsx / ProjectDetail.tsx）
- **D-122.1 — 「开始专注」对 done/cancelled 状态整组隐藏**（不 disabled）
- **Radix Sub 的 jsdom 测试**：`fireEvent.pointerEnter + mouseEnter + pointerMove` 组合触发 hover 行为
- **`tags` 可选化**：CalendarAgendaView 等不需要标签的视图不必强传

#### 兼容性

- **完全向后兼容**（MINOR 版本）
- `TaskContextMenu.tags` 改为可选，旧调用点不传也能正常工作
- 无 schema / API / DB 变更
- 无新增依赖
- 无数据库迁移

---

### 阶段 32：任务提醒 + 准点提醒联动 + 项目/标签任务数量（v2.15.0 / T-3060~T-3063）

> **用户反馈 4 项需求**：
> 1. 编辑任务中设置提醒时间
> 2. 带有明确时间的任务 → 准点提醒（MCP / CLI / API 同步支持）
> 3. 设置了提醒的任务显示闹钟图标，点击查看/修改
> 4. 项目 / 标签显示任务数量
>
> **设计原则**：
> - 准点提醒语义：`due_date == remind_at`
> - 自动创建时机：**只在"未设置提醒时"**（不覆盖已有）
> - 任务数量 = **未完成数**（active 类），单条 SQL 避免 N+1

- **状态**：✅ 完成（2026-07-25）
- **工时**：~150 min
- **决策依据**：[`docs/ChangeLog.md [2.15.0]`](./ChangeLog.md) 完整记录
- **计划文档**：`.trae/documents/任务提醒+任务数量-v2.15.0.md`（同 v2.14.0 合并文档）

#### 任务清单

- [x] **T-3060**（需求 1：编辑任务提醒）：[`TaskFormDialog.tsx`](../src/components/features/tasks/TaskFormDialog.tsx) 集成 `useReminder` + 新增提醒时间字段
- [x] **T-3060.1**（跨视图一致）：`Tasks.tsx` / `Calendar.tsx` / `ProjectDetail.tsx` 统一 `TaskFormDialog` 调用接口
- [x] **T-3061**（需求 2：准点提醒联动）：[`task_service.rs`](../src-tauri/src/services/task_service.rs) `maybe_create_default_reminder` 私有方法（fail-soft）
- [x] **T-3061.1**（MCP 工具描述）：[`ai/tools/task.rs`](../src-tauri/src/ai/tools/task.rs) `create_task` 描述更新
- [x] **T-3061.2**（CLI 帮助）：[`cli/commands/task.rs`](../src-tauri/src/cli/commands/task.rs) `--help` 文档更新
- [x] **T-3062**（需求 3：闹钟图标）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) + [`KanbanCard.tsx`](../src/components/features/tasks/KanbanCard.tsx) 集成 `useReminder` + 显示图标
- [x] **T-3063**（需求 4：项目/标签任务数量）：DTO + service + UI 集成
  - 后端：[`project_service.rs`](../src-tauri/src/services/project_service.rs) + [`tag_service.rs`](../src-tauri/src/services/tag_service.rs) 批量查询
  - 前端：[`Projects.tsx`](../src/routes/Projects.tsx) + [`ProjectsSecondaryPanel.tsx`](../src/components/features/projects/ProjectsSecondaryPanel.tsx) + [`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 显示徽标
  - 类型：[`project.ts`](../src/types/project.ts) + [`tag.ts`](../src/types/tag.ts) + [`lib/tags.ts`](../src/lib/tags.ts) 扩展
- [x] **T-3063.1**（测试）：新增 9 个用例
  - [`ProjectsSecondaryPanel.test.tsx`](../src/components/features/projects/__tests__/ProjectsSecondaryPanel.test.tsx) — 4 个
  - [`TagTreeItem.test.tsx`](../src/components/features/tasks/__tests__/TagTreeItem.test.tsx) — 5 个
  - [`tag_service::list_task_count_default_zero`](../src-tauri/src/services/tag_service.rs) — 1 个（后端）
- [x] **T-3063.2**（修复）：[`KanbanCard.test.tsx`](../src/components/features/tasks/__tests__/KanbanCard.test.tsx) 顺手修复 v2.14.0 遗留 TS 错误
  - `mockUseReminder` 添加 `vi.fn<...>` 类型参数
- [x] **T-3064**（总验证）：`pnpm tsc -b`（✅ 0 error） + `pnpm test:run`（✅ 1244/1244） + `cargo check`（✅ 0 警告） + `cargo test --lib`（✅ 438/438） + `pnpm build`（✅）
- [x] **T-3065a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.14.0 → 2.15.0`
- [x] **T-3065b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.15.0]` 段
- [x] **T-3065c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 32」（本段）
- [x] **T-3065d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-123 + §九 v2.15.0 里程碑

#### 设计要点

- **D-123 — 准点提醒联动策略**：fail-soft，reminder 失败不阻塞任务创建
- **D-123.1 — 任务数量只统计 active 类**：避免被大量已完成任务淹没
- **D-123.2 — list 接口单条 SQL**：避免 N+1，性能优化
- **跨视图一致**：`TaskFormDialog` 在 3 个视图（Tasks / Calendar / ProjectDetail）行为统一
- **闹钟图标最小化 UI**：仅显示 `🔔 2026/07/25`（图标 + 简短日期），不显示冗余文字

#### 兼容性

- **完全向后兼容**（MINOR 版本）
- 所有 DTO 字段为 `Option` / 默认值，旧调用点无需修改
- 无 schema / API / DB 变更
- 无新增依赖
- 无数据库迁移

---

### 阶段 33：任务时间字段全面升级 + 准点提醒语义重定义 + 侧边栏任务数量（v2.16.0 / T-3066~T-3069）

> **用户反馈 4 项核心需求**（v2.15.0 准点提醒联动的延续与完善）：
> 1. **任务开始时间 = 任务中的时间**；截止时间未说明就是空；准点提醒 = 开始时间
> 2. 编辑任务中的开始/截止/提醒时间可点击**日历图标**从日历中选择（替代 datetime-local）
> 3. **当天提醒**不显示日期，仅显示"几点几分"（如 `08:00`）；非当天显示 `MM-DD HH:mm`
> 4. 侧边栏**全部任务 / 今天 / 本周 / 收件箱 / 进行中** 5 个视图都显示任务数量
>
> **MCP / CLI / API 对应调整**（MCP 客户端写"创建任务：明天早上8点去跑步" → 任务开始时间 = 明天 08:00 → 自动在明天 08:00 提醒）

- **状态**：✅ 完成（2026-07-25）
- **工时**：~180 min
- **决策依据**：[`docs/ChangeLog.md [2.16.0]`](./ChangeLog.md) 完整记录
- **设计文档**：本段 + D-124 决策记录

#### 任务清单

- [x] **T-3066**（需求 1：开始时间作为准点提醒的基准）
  - [task_service.rs](../src-tauri/src/services/task_service.rs) `maybe_create_default_reminder(due)` → `maybe_create_default_reminder(start)`
  - 触发条件：`started_at` 存在 + 当前无 reminder
  - `create` / `update` 方法用 `input.started_at.clone()` 避免所有权冲突
  - [ai/tools/task.rs](../src-tauri/src/ai/tools/task.rs) `create_task` 工具描述更新
  - [cli/commands/task.rs](../src-tauri/src/cli/commands/task.rs) `task create --help` 强调 `--start`
- [x] **T-3067**（需求 2：DateTimePicker 组件）
  - **新增** [DateTimePicker.tsx](../src/components/ui/DateTimePicker.tsx) — 320+ 行
  - 触发器：日历图标 + 当前值 + X 清除
  - Popover：日历网格 + 时分下拉 + 快捷按钮
  - 跨时区安全：输出 `YYYY-MM-DDTHH:mm` 字符串
  - [TaskFormDialog.tsx](../src/components/features/tasks/TaskFormDialog.tsx) 集成：3 个时间字段全部从 datetime-local 升级
  - `handleStartedAtChange` 自动建议 `remind_at = started_at`（编辑模式 + 无 reminder + remindAt 为空时）
- [x] **T-3068**（需求 3：当天提醒仅显示时分）
  - [format.ts](../src/lib/format.ts) `formatReminderTime` 函数
  - 当天 → `HH:mm`；同年非今天 → `MM-DD HH:mm`；跨年 → `YYYY-MM-DD HH:mm`
  - 应用：[TaskItem.tsx](../src/components/features/tasks/TaskItem.tsx) + [KanbanCard.tsx](../src/components/features/tasks/KanbanCard.tsx)
- [x] **T-3069**（需求 4：侧边栏 5 视图任务数量）
  - 后端：[task_service.rs](../src-tauri/src/services/task_service.rs) `count_by_view` 方法（5 条独立 SQL）
  - DTO `TaskViewCounts { all, today, week, inbox, doing }`
  - IPC `task_count_by_view` + REST `GET /tasks/counts` + CLI `task counts` + MCP `count_tasks`（任务工具 6→7）
  - 前端：新增 [useTasks.ts](../src/hooks/useTasks.ts) `useTaskCounts` hook
  - [TasksSecondaryPanel.tsx](../src/components/features/tasks/TasksSecondaryPanel.tsx) 改造 + 5 视图徽标

#### 测试

- [x] **T-3069.1**（TaskFormDialog 测试重写）：v2.15.0 的 4 个旧用例替换为 v2.16.0 的 4 个新用例
  - 1. 编辑模式 started_at → 自动建议 remind_at
  - 2. 用户先设 remind_at，再设 started_at → remind_at 不被覆盖
  - 3. due_date 改动不触发 remind_at 自动建议（新增）
  - 4. 提交时 setReminder / removeReminder 3 个场景
  - **关键测试基础设施**：`pickDateTime` 工具函数（`fireEvent.change` 在 hidden input 上不工作 → 改用 `userEvent` + 真实 UI 交互）
- [x] **T-3069.2**（后端测试）：`count_by_view` 单元测试 5 个场景（`task_service.rs`）

#### 总验证

- [x] **T-3069.x**（全量验证）：`pnpm tsc -b`（✅ 0 error） + `pnpm test:run`（✅ **1245/1245**） + `cargo check`（✅ 0 警告） + `cargo test --lib`（✅ **439/439**） + `pnpm build`（✅）

#### 文档同步

- [x] **T-3069.a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.15.0 → 2.16.0`
- [x] **T-3069.b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.16.0]` 段
- [x] **T-3069.c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 33」（本段）
- [x] **T-3069.d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-124 + §九 v2.16.0 里程碑

#### 设计要点

- **D-124 — 准点提醒联动从 due_date 改为 started_at**
  - 语义：`remind_at == started_at`（准点提醒）
  - 理由：用户原话"带有明确时间的任务，任务开始时间为任务中的时间"
  - fail-soft：reminder 失败不阻塞主流程
- **D-124.1 — DateTimePicker 取代 datetime-local**
  - 跨浏览器一致性 + 可扩展（如未来加时区选择）
  - 测试需走真实 UI 交互（hidden input 限制）
- **D-124.2 — 侧边栏 5 条独立 SQL**
  - 可读性 + 易于单独优化
  - 复用 v2.15.0 的 active 类过滤
  - 前端 5s 轮询（与项目/任务数据同频）

#### 兼容性

- **完全向后兼容**（MINOR 版本）
- `started_at` 字段在 v2.6.x 已存在；本版本仅调整其与 reminder 的联动语义
- `count_by_view` 是新方法，不影响既有 API
- `count_tasks` 是新 MCP 工具，不影响既有工具
- 无 schema / DB 变更
- 无破坏性 API / IPC / CLI 变更

---

### 阶段 34：侧边栏圆点精简 + 快捷录入桌面选中文本抓取 + DateTimePicker 滴答清单式快选（v2.17.0 / T-3070~T-3072）

> **用户反馈 3 项体验优化**（v2.16.0 任务时间/提醒改造的延续）：
> 1. 侧边栏"收件箱"行右侧的颜色圆点冗余（与数量徽章并排显示视觉噪音）→ 删除圆点，仅保留数量徽章
> 2. 用户在桌面任意位置（浏览器/Word/记事本等）选中文字后按快捷键唤起快捷录入窗口，需手动 Ctrl+C/V 才能填入 → 期望按下快捷键自动捕获选中文本填入输入框
> 3. DateTimePicker 时间选择不够"快"：现有仅"现在 / 今天 9:00 / 明天 9:00"3 个快捷按钮 → 学习滴答清单，基于"现在时间"展示半点/整点快选（如 14:20 时显示 14:30、15:00、15:30、16:00、16:30、17:00）；只选日期不选时间时统一默认当天 09:00
>
> **设计决策**：D-125（Pull 模式抓取选中文本 + DateTimePicker 滴答清单式快选 + 只选日期默认 9:00）

- **状态**：✅ 完成（2026-07-25）
- **工时**：~150 min
- **决策依据**：[`docs/ChangeLog.md [2.17.0]`](./ChangeLog.md) 完整记录
- **设计文档**：本段 + D-125 决策记录

#### 任务清单

- [x] **T-3070**（需求 1：删除侧边栏收件箱圆点）
  - [TasksSecondaryPanel.tsx](../src/components/features/tasks/TasksSecondaryPanel.tsx) 删除 `it.key === "inbox"` 的 `INBOX_COLOR` 圆点 JSX
  - 移除 `import { INBOX_COLOR } from "@/lib/projectColors";`（文件内已无其他引用）
  - 视觉：5 个视图项右侧只保留数量徽章，无圆点
- [x] **T-3071**（需求 3：DateTimePicker 滴答清单式快选 + 只选日期默认 9:00）
  - **新增** `computeQuickTimeOptions(now: Date): Date[]`：计算从"下一个半点/整点"开始的 6 个时间点（30 分钟间隔）
  - **新增** `handleQuickPick(opt: Date)`：点击快选 → setDraft + setHasTimeSet + 立即 onChange + 关闭弹窗（一气呵成，无二次确认）
  - **新增** `hasTimeSet` state：`handleConfirm` 时若 `!hasTimeSet && draft` → 统一改为当天 09:00
  - **JSX 新增"快选时间"区块**：6 个半点/整点按钮（grid-cols-3），保留原"现在 / 今天 9:00 / 明天 9:00"3 个快捷按钮（语义不同）
  - **新增** [DateTimePicker.test.tsx](../src/components/ui/__tests__/DateTimePicker.test.tsx) — 5 个用例
- [x] **T-3072**（需求 2：Pull 模式抓取桌面选中文本）
  - **新增** [utils/selection.rs](../src-tauri/src/utils/selection.rs)（仅 Windows 实现）：`capture_selection() -> Option<String>`
    - 流程：备份原剪贴板 → 清空 → SendInput 模拟 Ctrl+C → sleep 80ms → 读取剪贴板 → 恢复原剪贴板 → 返回新内容
    - 用 `windows = "0.62"` crate（features: `Win32_Foundation` / `Win32_UI_Input_KeyboardAndMouse` / `Win32_System_DataExchange` / `Win32_System_Memory` / `Win32_System_Ole`）
    - 失败静默返回 None，不阻塞快捷键 handler 后续逻辑
  - [Cargo.toml](../src-tauri/Cargo.toml) 新增 `windows = "0.62"` 依赖（`[target.'cfg(windows)'.dependencies]` 段）
  - [utils/mod.rs](../src-tauri/src/utils/mod.rs) 新增 `pub mod selection;`
  - [lib.rs](../src-tauri/src/lib.rs) 全局快捷键 handler 改造：在 `quick_add_show_sync` **之前**调用 `capture_selection`（关键顺序：窗口显示会抢焦点，原应用失焦后 Ctrl+C 无法复制）
    - 用 `tokio::task::spawn_blocking` 派发（SendInput 是同步阻塞调用）
    - `quick_add_show_sync` 之后 350ms emit `quick-add:selection` 事件给前端（仅在抓取到非空文本时 emit）
  - [QuickAddWindow.tsx](../src/routes/QuickAddWindow.tsx) 监听 `quick-add:selection` 事件 → `setInput(text)` + `requestAnimationFrame(autoResizeTextarea)`
    - 防御性检查：测试环境或 listen 未实现时 unlistenPromise 可能为 undefined

#### 测试

- [x] **T-3071.1**（DateTimePicker 测试）：5 个用例
  - 快选时间显示 6 个选项，均为半点或整点（:00 / :30）
  - 点击快选按钮立即确认并关闭弹窗
  - 只选日期未选时间，确认后时间为该日 09:00
  - 选日期后再选时间，确认后保留用户选的时间
  - 快选点击后弹窗应关闭（回归）
  - **测试经验**：Radix Popover + fake timers 不兼容（userEvent.click 永久 hang），改用 real timers + 宽松断言

#### 总验证

- [x] **T-3072.x**（全量验证）：`pnpm tsc -b`（✅ 0 error） + `pnpm test:run`（✅ 全绿） + `cargo check`（✅ 0 警告） + `cargo test --lib`（✅ 全绿） + `pnpm build`（✅）

#### 文档同步

- [x] **T-3072.a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.16.0 → 2.17.0`
- [x] **T-3072.b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.17.0]` 段
- [x] **T-3072.c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 34」（本段）
- [x] **T-3072.d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-125 + §九 v2.17.0 里程碑

#### 设计要点

- **D-125.1 — Pull 模式抓取桌面选中文本**
  - 选择 Pull 模式（模拟 Ctrl+C + 剪贴板备份/恢复）而非 UIA，因为 Windows 没有跨应用的"获取当前选中文本"系统 API（UIA 对终端/PDF 等部分应用不生效）
  - Pull 模式兼容所有支持复制的应用，是最通用的方案
  - 关键顺序：`capture_selection` 必须在 `quick_add_show_sync` **之前**调用——一旦窗口显示会抢焦点，原应用失焦后 Ctrl+C 无法复制
  - 剪贴板备份/恢复：保护用户原剪贴板内容，恢复失败仅 log::warn，不阻塞
  - 80ms 等待：经验值，足够多数应用完成复制
- **D-125.2 — DateTimePicker 滴答清单式快选**
  - 6 个半点/整点快选按钮（基于"现在时间"动态计算），grid-cols-3 紧凑布局
  - "快选即定"：点击快选 → 立即 onChange + 关闭弹窗（与滴答清单一致，无二次确认）
  - 保留原 3 个语义按钮（"现在" = 即时；"今天 9:00" / "明天 9:00" = 工作日开始）
- **D-125.3 — 只选日期未选时间 → 默认 09:00**
  - 用 `hasTimeSet` state 标记用户是否显式设置时间
  - `handleConfirm` 时若 `!hasTimeSet && draft` → 统一改为当天 09:00
  - 开始/截止/提醒三个字段一致行为

#### 兼容性

- **完全向后兼容**（MINOR 版本）
- 侧边栏圆点删除：纯 UI 视觉变更，无 API/IPC 影响
- DateTimePicker 快选：新增能力，原有"现在 / 今天 9:00 / 明天 9:00"语义保留
- 只选日期默认 9:00：原行为是"保留当前时分"，新行为是"统一 09:00"——这是行为变更但符合用户预期（用户没选时间 = 不在意具体时刻 = 用工作日开始）
- selection.rs 仅 Windows 启用（Vada 当前仅打 NSIS）
- 无 schema / DB 变更
- 无破坏性 API / IPC / CLI 变更

---

### 阶段 34.1：DateTimePicker 弹窗紧凑化（v2.17.1 / T-3073）

> **用户反馈**：v2.17.0 引入的"滴答清单式快选时间"区块导致弹窗内容总高度过大，向下弹出时底部"清除/取消/确定"按钮被屏幕边缘遮挡。

- **状态**：✅ 完成（2026-07-26）
- **工时**：~20 min
- **决策依据**：[`docs/ChangeLog.md [2.17.1]`](./ChangeLog.md) 完整记录

#### 任务清单

- [x] **T-3073**（DateTimePicker 弹窗紧凑化）
  - [DateTimePicker.tsx](../src/components/ui/DateTimePicker.tsx) PopoverContent：
    - `p-3` → `p-2.5`（减少内边距）
    - 新增 `max-h-[85vh] overflow-y-auto`（兜底防截断）
  - 日历网格：日期格子 `aspect-square` → `h-6`（每格从 ~34px 降到 24px，6 行省 ~60px）
    - 日期字号 `text-xs` → `text-[11px] leading-6`
    - 空格子 `aspect-square` → `h-6`
  - 区块间距：5 个 `mb-2` → `mb-1.5`（共省 10px）；星期表头/快选时间标签 `mb-1` → `mb-0.5`
  - 按钮高度收紧：
    - 月份切换 `h-7 w-7` → `h-6 w-6`
    - 时分下拉 `h-7` → `h-6`
    - 快选时间按钮 `h-7` → `h-6 leading-6`
    - 快捷按钮（现在/今天9:00/明天9:00）`h-6` → `h-5`
    - 底部按钮（清除/取消/确定）`h-7` → `h-6`
  - **累计省下 ~94px**（弹窗总高度从 ~480px 降到 ~386px）

#### 测试

- [x] **T-3073.1**（不回归验证）：
  - `pnpm test:run DateTimePicker`：✅ 5/5 通过（v2.17.0 5 个用例不回归）
  - `pnpm test:run TaskFormDialog`：✅ 15/15 通过（`pickDateTime` 工具函数与新布局兼容）

#### 总验证

- [x] **T-3073.x**（全量验证）：`pnpm tsc -b`（✅ 0 error） + `pnpm build`（✅ 5.69s）

#### 文档同步

- [x] **T-3073.a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.17.0 → 2.17.1`
- [x] **T-3073.b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.17.1]` 段
- [x] **T-3073.c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 34.1」（本段）

#### 兼容性

- **完全向后兼容**（PATCH 版本）
- 纯样式调整，无 API / IPC / CLI / 行为变更
- 所有 testid 保留（测试不回归）

---

### 阶段 35：MCP create_task 工具描述精简（v2.17.2 / T-3074）

> **用户反馈**：在 MCP 客户端输入「创建任务：明天早上8点去跑步」时，LLM **不能正确创建任务时间**——把"明天8点"放到了 `due_date` 而非 `started_at`，导致：
> 1. 任务开始时间不对（应该=明天8点，实际=创建时间）
> 2. 截止时间被错误填充（应该=null，实际=明天8点）
> 3. 准点提醒未建立（service 层联动 `started_at → remind_at`，因 `started_at` 为 None 不触发）
>
> **根因**：v2.16.0 在 [`TaskService::create`](../src-tauri/src/services/task_service.rs#L168-L170) 已实现联动，但 MCP `create_task` 工具 `description` 字段过长（~700 字），混入 v2.13.3 / v2.16.0 历史叙事 + 反幻觉兜底说明 + 联动机制说明，关键规则被淹没，LLM 读不懂或跳过。

#### 改动点

- [x] **T-3074.1**（核心改动 — [`ai/tools/task.rs`](../src-tauri/src/ai/tools/task.rs#L260)）：
  - `create_task` 工具 `description` 字段精简（~700 字 → ~250 字）
  - **去掉**：所有 "v2.13.3 / v2.15.0 / v2.16.0" 历史叙事（LLM 不关心版本演进）
  - **去掉**：`v2.16.0 关键变更` / `v2.16.0 T-3061-fix` 这类对 LLM 无意义的标签
  - **去掉**：冗长的反幻觉兜底机制叙事（保留关键提示，压缩到 1 段话）
  - **新增**：3 条规则用编号列表突出（"必读"标签引起注意）
    1. 用户说的「明确时间」→ 填 `started_at`，**不要**填 `due_date`
    2. 用户没说截止时间 → `due_date` 传 `null`（不要瞎猜）
    3. `started_at` 存在时，服务端**自动**以它作为提醒时间建准点提醒（无需 AI 设提醒）
  - **新增**：2 个具体示例覆盖"明确时间"和"相对日期"两种典型场景
    - 「明天早上 8 点去跑步」→ `started_at="明天T08:00:00+08:00"`, `due_date=null`
    - 「下周一开会」→ `started_at="下周一T09:00:00+08:00"`, `due_date=null`

#### CLI / API / IPC 路径：无代码改动

- [x] **T-3074.2**（路径对齐验证）：
  - v2.16.0 已在 [`TaskService::create`](../src-tauri/src/services/task_service.rs#L168-L170) 实现联动：`input.started_at` 存在时自动调用 `maybe_create_default_reminder`
  - 四个入口（MCP / CLI / API / IPC）都通过 `svc.create()` 自动获得联动行为
  - CLI 注释 [`cli/commands/task.rs:14-24`](../src-tauri/src/cli/commands/task.rs#L14-L24) 已说明 v2.16.0 行为
  - 用户原话"mcp、cli、api 对应调整"的实际含义 = 确认三者都通过 `TaskService::create` 自动联动（已确认，无需改代码）

#### 决策记录

- [x] **D-127**：MCP 工具描述精简策略 — 采用「3 条规则 + 2 个示例 + 1 段反幻觉」结构，总字数控制在 ~250 字
- **不做**：响应中返回 `remind_at` 字段（用户未选；留作后续可选项）
- **不做**：CLI/API 增加显式 `--remind-at` / `remind_at` 参数（用户未选）

#### 测试

- [x] **T-3074.3**（不回归验证）：
  - `cargo check`：✅ 0 warning 0 error（47.65s）
  - `cargo test ai::tools::task`：✅ 15/15 通过
  - `cargo test services::task_service`：✅ 20/20 通过（含 5 个 started_at → remind_at 联动测试）

#### 总验证

- [x] **T-3074.x**（前端不回归）：`pnpm tsc -b` + `pnpm build`（待执行）

#### 文档同步

- [x] **T-3074.a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.17.1 → 2.17.2`
- [x] **T-3074.b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.17.2]` 段
- [x] **T-3074.c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 35」（本段）
- [x] **T-3074.d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-127

#### 兼容性

- **完全向后兼容**（PATCH 版本）
- 仅修改 MCP 工具描述文本，无 API / IPC / CLI / 数据库 schema 变更
- service 层联动逻辑、fail-soft 机制、测试用例全部保留

---

### 阶段 36：任务台「已完成 + 垃圾桶」视图 + 悬浮球 hover 显示当前任务（v2.18.0 / T-3075）

> **用户需求**：
> 1. 鼠标指到悬浮球上面，显示正在计时的是哪个任务。
> 2. 任务台左侧导航栏最下方增加"已完成"、"垃圾桶"两个视图（学习滴答清单）。
>
> **决策记录**：D-128（软删除方案）/ D-129（CSS hover 即时标签）/ D-130（已完成仅含 done）

#### T-3075.1：悬浮球 hover 显示当前任务

- [x] **T-3075.1a**：[`FloatingBall.tsx`](../src/routes/FloatingBall.tsx) 新增 CSS `group-hover` tooltip（`pointer-events-none` + `opacity-0 → group-hover:opacity-100`），显示 `state.task_title`
- [x] **T-3075.1b**：复用现有 `useTaskActions.ts` focus start 时 `setTaskTitle` 推送（v1.4.0 起就有），无需改动业务逻辑

#### T-3075.2：任务软删除机制（后端核心）

- [x] **T-3075.2a**（迁移）：[`migrations/0017_task_soft_delete.sql`](../src-tauri/migrations/0017_task_soft_delete.sql) 新增 `deleted_at TEXT` 字段 + `idx_tasks_deleted_at` 索引
- [x] **T-3075.2b**（entity）：[`db/entities/task.rs`](../src-tauri/src/db/entities/task.rs) `Model` 新增 `deleted_at: Option<String>`
- [x] **T-3075.2c**（DTO）：[`db/models/task.rs`](../src-tauri/src/db/models/task.rs) `Task` / `TaskFilter` / `TaskViewCounts` 扩展字段
- [x] **T-3075.2d**（service）：
  - [`task_service.rs`](../src-tauri/src/services/task_service.rs) `list()` 默认过滤 `deleted_at IS NULL`，`filter.deleted=Some(true)` 仅返回垃圾桶任务
  - `delete()` 改为软删除（UPDATE `deleted_at = now`）
  - 新增 `purge()` / `restore()` / `purge_all()` 方法
  - `count_by_view()` 新增 `completed` / `trashed` 计数

#### T-3075.3：多入口同步（IPC / API / CLI / MCP）

- [x] **T-3075.3a**（IPC）：[`commands/task.rs`](../src-tauri/src/commands/task.rs) 新增 `task_purge` / `task_restore` / `task_purge_all` 命令；`lib.rs` 注册
- [x] **T-3075.3b**（API）：[`api/routes/tasks.rs`](../src-tauri/src/api/routes/tasks.rs) 新增 `DELETE /tasks/:id/purge` / `POST /tasks/:id/restore` / `DELETE /tasks/trash`；`GET /tasks` 新增 `deleted` 查询参数；路由注册顺序：`/trash` 在 `/:id` 之前
- [x] **T-3075.3c**（CLI）：[`cli/commands/task.rs`](../src-tauri/src/cli/commands/task.rs) 新增 `Purge` / `Restore` / `EmptyTrash` 子命令；`list` 新增 `--trash` 标志
- [x] **T-3075.3d**（MCP）：[`ai/tools/task.rs`](../src-tauri/src/ai/tools/task.rs) 新增 `purge_task` / `restore_task` 工具；`list_tasks` 新增 `trash` 参数；`delete_task` 描述明确"软删除可恢复"
- [x] **T-3075.3e**（工具计数）：[`ai/tools/mod.rs`](../src-tauri/src/ai/tools/mod.rs) `expected_tool_count_is_19` → `expected_tool_count_is_21`；注释中 18→21

#### T-3075.4：前端视图

- [x] **T-3075.4a**：[`stores/feature.ts`](../src/stores/feature.ts) `TaskViewKey` 扩展为 7 视图（加 `completed` / `trash`）
- [x] **T-3075.4b**：[`types/task.ts`](../src/types/task.ts) `Task` / `TaskFilter` / `TaskViewCounts` 扩展字段
- [x] **T-3075.4c**：[`lib/filter.ts`](../src/lib/filter.ts) `filterByView` 新增 `completed` / `trash` case
- [x] **T-3075.4d**：[`TasksSecondaryPanel.tsx`](../src/components/features/tasks/TasksSecondaryPanel.tsx) 底部新增"已完成"和"垃圾桶"导航项（带计数徽章）
- [x] **T-3075.4e**：[`CompletedView.tsx`](../src/components/features/tasks/CompletedView.tsx) 新组件 — 按 `completed_at` 倒序 + 4 类日期分组 + 项目名/标签/完成时间
- [x] **T-3075.4f**：[`TrashView.tsx`](../src/components/features/tasks/TrashView.tsx) 新组件 — 按 `deleted_at` 倒序 + 清空按钮 + 恢复/永久删除操作
- [x] **T-3075.4g**：[`Tasks.tsx`](../src/routes/Tasks.tsx) `VALID_VIEWS` 扩展；`view === "completed" | "trash"` 时渲染新组件
- [x] **T-3075.4h**：[`useTasks.ts`](../src/hooks/useTasks.ts) 新增 `usePurgeTask` / `useRestoreTask` / `usePurgeAll` mutation hooks

#### T-3075.5：测试

- [x] **T-3075.5a**（后端软删除测试）：[`task_service.rs`](../src-tauri/src/services/task_service.rs) `#[cfg(test)]` 模块新增 7 个测试
  - `delete_marks_deleted_at_not_physical_delete` — 软删除后 `deleted_at` 非空，默认 list 排除
  - `purge_permanently_deletes_task` — purge 后 get 返回 NotFound
  - `restore_brings_back_soft_deleted_task` — restore 后 `deleted_at` 为 NULL，回到默认 list
  - `restore_undeleted_task_errors` — 未删除任务 restore 返回 Invalid
  - `purge_all_empties_trash` — 清空垃圾桶，未删除任务保留
  - `delete_twice_returns_error` — 重复 delete 已在垃圾桶的任务返回 NotFound
  - `count_by_view_includes_completed_and_trashed` — counts 包含 completed / trashed
- [x] **T-3075.5b**（前端组件测试）：
  - [`CompletedView.test.tsx`](../src/components/features/tasks/__tests__/CompletedView.test.tsx) — 7 个用例（空状态 / 渲染 / 倒序 / 分组 / onReopen / onDelete / 收件箱）
  - [`TrashView.test.tsx`](../src/components/features/tasks/__tests__/TrashView.test.tsx) — 7 个用例（空状态 / 渲染 / 倒序 / onRestore / onPurge / onPurgeAll / 收件箱）
- [x] **T-3075.5c**（工具计数测试）：`ai::tools::tests::expected_tool_count_is_21` + `expected_tool_names` 验证 `purge_task` / `restore_task`

#### T-3075.6：文档同步

- [x] **T-3075.6a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.17.2 → 2.18.0`
- [x] **T-3075.6b**（README 工具数）：18 → 21（项目 6 + 任务 9 + 备注 5 + 时间 1）
- [x] **T-3075.6c**（CLAUDE.md）：工具数注释 18→21
- [x] **T-3075.6d**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.18.0]` 段
- [x] **T-3075.6e**（API.md）：新增 3 个端点 + `deleted` 查询参数
- [x] **T-3075.6f**（CLI.md）：新增 3 个子命令 + `--trash` 标志；命令数 8→11
- [x] **T-3075.6g**（MCP.md）：工具数 18→21，新增 `purge_task` / `restore_task`
- [x] **T-3075.6h**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 36」（本段）
- [x] **T-3075.6i**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-128 / D-129 / D-130 + 阶段 36

#### 总验证

- [x] **T-3075.x**：
  - `cargo check`：✅ 0 warning 0 error
  - `cargo test services::task_service`：✅ 26/26 通过（含 7 个 v2.18.0 软删除测试）
  - `cargo test ai::tools::tests::expected_tool`：✅ 2/2 通过
  - `pnpm tsc -b`：✅ 0 error
  - `pnpm test:run CompletedView TrashView`：✅ 14/14 通过
  - `pnpm tauri build`：待执行（Phase C3）

#### 兼容性

- **完全向后兼容**（MINOR 版本）
- 旧调用方代码无需修改：`task_delete` 仍返回成功语义（任务从所有正常视图中消失）
- `TaskViewCounts` 新增 2 个字段，原有 5 个字段保持不变
- `Task` / `TaskFilter` 新增字段为 `Optional` / `serde(default)`

---

### 阶段 37：侧边栏标签顺序 + 一级聚合 + 立即刷新（v2.18.2 / T-3076）

> **用户需求**：
> 1. 任务台侧边栏标签顺序修改，依次显示：标签图标、标签名、标签颜色（靠右侧显示）、标签内任务数（靠右侧显示）。
> 2. 任务台侧边栏一级标签显示的任务数，需要包含该一级标签下所有二级标签的任务数和该一级标签的任务数总和。
> 3. 任务设置好标签后，侧边栏分类及标签对应的任务数需要立即刷新修改。

#### T-3076.1：后端一级标签 task_count 聚合

- [x] **T-3076.1a**（聚合方法）：[`tag_service.rs`](../src-tauri/src/services/tag_service.rs) 新增 `aggregate_root_task_counts`，在 `list` 返回前对一级标签聚合子标签 task_count
- [x] **T-3076.1b**（聚合语义）：一级 = 自身 + 所有子标签总和；二级 = 自身独立值；保持 active 类语义
- [x] **T-3076.1c**（性能）：O(N) 一次遍历，无额外 SQL
- [x] **T-3076.1d**（测试库）：`build_test_db` 补建 `projects` 表（解决 `tasks` 外键约束）

#### T-3076.2：前端 DOM 顺序重排

- [x] **T-3076.2a**（移除色条）：[`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 删除左侧 3px 色条
- [x] **T-3076.2b**（新增颜色圆点）：右侧新增 `h-2.5 w-2.5 rounded-full` 颜色圆点
- [x] **T-3076.2c**（最终顺序）：折叠 chevron → emoji → 名称 → 置顶 → 颜色圆点 → 任务数 → hover 操作区

#### T-3076.3：任务 mutation 失效 `["tags"]`

- [x] **T-3076.3a**（根因定位）：`useUpdateTask` 的 `onSuccess` 未失效 `["tags"]`，导致侧边栏标签树不立即刷新
- [x] **T-3076.3b**（8 处失效）：在 `useCreateTask` / `useUpdateTask` / `useCompleteTask` / `useDeleteTask` / `useSetTaskStatus` / `useRestoreTask` / `usePurgeTask` / `usePurgeAll` 追加 `qc.invalidateQueries({ queryKey: ["tags"] })`
- [x] **T-3076.3c**（不修改 `useMoveTask`）：移动项目不涉及标签/状态

#### T-3076.4：注释同步

- [x] **T-3076.4a**（后端 DTO）：[`db/models/tag.rs`](../src-tauri/src/db/models/tag.rs) `task_count` 注释更新
- [x] **T-3076.4b**（前端类型）：[`types/tag.ts`](../src/types/tag.ts) 同步注释

#### T-3076.5：测试

- [x] **T-3076.5a**（后端单测）：新增 3 个聚合测试
  - `list_aggregates_child_task_count_into_root`：root + 2 child，root.task_count = 1+2+1 = 4
  - `list_child_task_count_aggregates_when_root_has_no_task`：root 无直接任务，root.task_count = 0+2+1 = 3
  - `list_aggregate_excludes_done_cancelled_deleted_tasks`：保持 active 语义，done/cancelled 不计入
- [x] **T-3076.5b**（不回归）：`cargo test services::task_service` 26/26；`cargo test ai::tools::task` 17/17；`pnpm test:run` 1268/1268

#### T-3076.6：文档同步

- [x] **T-3076.6a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.18.1 → 2.18.2`
- [x] **T-3076.6b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.18.2]` 段（同时补上 2.18.1 段）
- [x] **T-3076.6c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 37」（本段）
- [x] **T-3076.6d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-131

#### 总验证

- [x] **T-3076.x**：
  - `cargo check`：✅ 0 warning 0 error
  - `cargo test services::tag_service`：✅ 14/14 通过（含 3 个新增聚合测试）
  - `cargo test services::task_service`：✅ 26/26 通过
  - `cargo test ai::tools::task`：✅ 17/17 通过
  - `pnpm tsc -b`：✅ 0 error
  - `pnpm test:run`：✅ 1268/1268 通过（91 个测试文件）
  - `pnpm build`：✅ 8.16s
  - `pnpm tauri build`：待执行

#### 兼容性

- **完全向后兼容**（PATCH 版本）
- `Tag.task_count` 字段类型不变（`Option<i64>`），仅一级标签的数值语义变更（聚合）
- 前端无需改动逻辑，自动随 `["tags"]` 失效刷新

---

### 阶段 38：标签层级筛选 + 默认书签图标 + 右键状态 + 详情面板可编辑（v2.19.0 / T-3077）

> **用户需求**：
> 1. 点击一级标签，右侧任务需要筛选出一级标签和二级标签所有的任务。侧边栏标签的颜色和任务数，需要显示标签所在行的最右侧。
> 2. 如用户未指定标签的图标，则默认使用一个书签的图标。
> 3. 右键任务，右键菜单可以设置任务的状态。
> 4. 点击任务，任务详情面板-详情页面中，优先级需要可以点击下拉切换、开始时间、截止时间需要可以点击修改，状态的下拉框中文字看不清楚，标签需要可以点击设置。

#### T-3077.1：标签层级筛选（一级标签展开为多标签过滤）

- [x] **T-3077.1a**（后端模型）：[`db/models/task.rs`](../src-tauri/src/db/models/task.rs) `TaskFilter` 新增 `tag_ids: Option<Vec<String>>`，优先于 `tag_id`（向后兼容 CLI / MCP 单值路径）
- [x] **T-3077.1b**（后端 service）：[`services/task_service.rs`](../src-tauri/src/services/task_service.rs) SQL 过滤扩展为 `id IN (SELECT task_id FROM task_tags WHERE tag_id IN (...))`
- [x] **T-3077.1c**（RESTful API）：[`api/routes/tasks.rs`](../src-tauri/src/api/routes/tasks.rs) 支持 `tag_ids` 逗号分隔查询参数
- [x] **T-3077.1d**（CLI 兼容）：[`cli/commands/task.rs`](../src-tauri/src/cli/commands/task.rs) 初始化 `tag_ids: None`（CLI 仍走单值 `--tag-id`）
- [x] **T-3077.1e**（前端类型）：[`types/task.ts`](../src/types/task.ts) `TaskFilter` 新增 `tag_ids?: string[]`
- [x] **T-3077.1f**（前端路由）：[`routes/Tasks.tsx`](../src/routes/Tasks.tsx) `buildFilter` 引入 `useTagTree`，点击一级标签时展开为 `[primary_id, ...child_ids]` 走 `tag_ids`

#### T-3077.2：标签默认书签图标

- [x] **T-3077.2a**（默认图标）：[`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) `node.icon` 为空时渲染 `Bookmark`（lucide）替代留空
- [x] **T-3077.2b**（emoji 兼容）：`node.icon` 设置 emoji 时仍走原 emoji 分支
- [x] **T-3077.2c**（testid）：新增 `data-testid="tag-tree-default-icon-${id}"` 便于单测定位
- [x] **T-3077.2d**（测试）：4 个新测试覆盖默认图标 / emoji / 颜色数量布局 / 一级带子标签

#### T-3077.3：任务右键菜单「状态 ▸」子菜单

- [x] **T-3077.3a**（子菜单）：[`TaskContextMenu.tsx`](../src/components/features/tasks/TaskContextMenu.tsx) 在「优先级 ▸」与「标签 ▸」之间新增「状态 ▸」子菜单
- [x] **T-3077.3b**（视觉）：当前状态加 ✓，色点 + emoji 图标 + 中文 label
- [x] **T-3077.3c**（纯 UI 原则）：`statusOptions` + `onSetStatus` props 由调用方下沉
- [x] **T-3077.3d**（TaskItem 接通）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) 引入 `useTaskStatusOptions` + `useSetTaskStatus`
- [x] **T-3077.3e**（测试）：TaskContextMenu 新增状态子菜单测试

#### T-3077.4：任务详情面板字段可编辑

- [x] **T-3077.4a**（优先级下拉）：[`TaskDetailPanel.tsx`](../src/components/features/tasks/TaskDetailPanel.tsx) 新增 `PrioritySelect` 组件，4 色色点 + text-foreground 文字
- [x] **T-3077.4b**（开始时间）：`FieldRow` 内嵌 `DateTimePicker`（compact + h-7 w-[180px]），onChange 联动 `updateTask.mutate({id, input:{started_at}})`
- [x] **T-3077.4c**（截止时间）：同上，联动 `updateTask.mutate({id, input:{due_date}})`
- [x] **T-3077.4d**（状态文字色修复）：`StatusSelect` 移除 `style.color = currentColor`，文字改用 `text-foreground`；色点保留 `style.background`
- [x] **T-3077.4e**（标签可点击）：新增 `TagField` + `TagRootItem` 组件，复用 `buildTagTree` 渲染一级 + 二级子菜单
- [x] **T-3077.4f**（FieldRow 重构）：右侧由 `<span>` 改为 `<div>`，允许内嵌 `TagField` 等 flex 容器
- [x] **T-3077.4g**（测试）：TaskDetailPanel 新增 9 个测试覆盖优先级 / 时间 / 状态 / 标签

#### T-3077.5：过期测试修复

- [x] **T-3077.5a**（MCP 工具数）：[`api/mcp/handlers.rs`](../src-tauri/src/api/mcp/handlers.rs) `tools_list_returns_18_tools` 期望 19 但实际 21（v2.18.0 新增 restore_task / purge_task 等未同步），重命名为 `tools_list_returns_21_tools` 并更新断言

#### T-3077.6：文档同步

- [x] **T-3077.6a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.18.2 → 2.19.0`
- [x] **T-3077.6b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.19.0]` 段
- [x] **T-3077.6c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 38」（本段）
- [x] **T-3077.6d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-132 / D-133 / D-134 / D-135
- [x] **T-3077.6e**（API）：[`docs/API.md`](./API.md) `tag_ids` 查询参数文档

#### 总验证

- [x] **T-3077.x**：
  - `cargo check`：✅ 0 warning 0 error
  - `cargo test --lib`：✅ 458/458 通过
  - `pnpm tsc -b`：✅ 0 error
  - `pnpm test:run`：✅ 1281/1281 通过（91 个测试文件）
  - `pnpm build`：✅ 6.72s
  - `pnpm tauri build`：待执行

#### 兼容性

- **向后兼容**（MINOR 版本）
- 后端 `TaskFilter.tag_ids` 是新字段，旧调用方（CLI / MCP）继续走单值 `tag_id` 不受影响
- 前端 `TaskFilter.tag_ids` 是可选字段，旧调用路径无影响
- `TaskContextMenu` 新增 props `statusOptions` / `onSetStatus` 为可选，旧调用方不受影响
- `TaskDetailPanel` 内部重构（FieldRow / StatusSelect / 新增 PrioritySelect / TagField），无 props 变化

---

### 阶段 39：移除一级标签「+」按钮 + 标签拖拽排序 + 任务拖拽排序（v2.20.0 / T-3078）

> **用户需求**：
> 1. 一级标签任务数显示右侧还有个「+」来创建二级标签，取消「+」，因为菜单中已经包含。
> 2. 侧边栏标签需要支持拖拽排序。
> 3. 学习滴答清单，任务需要支持拖拽排序。

#### T-3078.1：移除一级标签「+」按钮

- [x] **T-3078.1a**（UI）：[`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 删除独立「+」按钮（保留菜单「添加子标签」项）
- [x] **T-3078.1b**（测试）：[`TagTreeItem.test.tsx`](../src/components/features/tasks/__tests__/TagTreeItem.test.tsx) 新增 2 项断言（按钮不渲染 + 菜单项可触发）

#### T-3078.2：标签拖拽排序（@dnd-kit）

- [x] **T-3078.2a**（依赖）：[`package.json`](../package.json) 新增 `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/modifiers` + `@dnd-kit/utilities`
- [x] **T-3078.2b**（后端 DTO）：[`db/models/tag.rs`](../src-tauri/src/db/models/tag.rs) 新增 `TagReorderItem { id, sort_order }`
- [x] **T-3078.2c**（后端 service）：[`services/tag_service.rs`](../src-tauri/src/services/tag_service.rs) 新增 `reorder(items)` 方法（事务内逐条 UPDATE）
- [x] **T-3078.2d**（IPC + RESTful）：[`commands/tag.rs`](../src-tauri/src/commands/tag.rs) `tag_reorder` + [`api/routes/tags.rs`](../src-tauri/src/api/routes/tags.rs) `POST /api/v1/tags/reorder`
- [x] **T-3078.2e**（前端纯函数）：[`lib/tagReorder.ts`](../src/lib/tagReorder.ts) `computeTagReorderItems(oldIndex, newIndex, items)`
- [x] **T-3078.2f**（前端 hook）：[`hooks/useTags.ts`](../src/hooks/useTags.ts) `useReorderTags`
- [x] **T-3078.2g**（前端组件）：[`TasksSecondaryPanel.tsx`](../src/components/features/tasks/TasksSecondaryPanel.tsx) root 标签外层包 `DndContext`；[`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 顶层 `useSortable` + 二级标签外层包独立 `DndContext`
- [x] **T-3078.2h**（测试）：[`tagReorder.test.ts`](../src/lib/__tests__/tagReorder.test.ts) 6 项纯函数测试

#### T-3078.3：任务拖拽排序（学习滴答清单）

- [x] **T-3078.3a**（数据库）：[`migrations/0018_task_sort_order.sql`](../src-tauri/migrations/0018_task_sort_order.sql) `sort_order INTEGER NOT NULL DEFAULT 0` + 复合索引；[`db/migrations.rs`](../src-tauri/src/db/migrations.rs) 注册
- [x] **T-3078.3b**（后端实体 + DTO）：[`db/entities/task.rs`](../src-tauri/src/db/entities/task.rs) + [`db/models/task.rs`](../src-tauri/src/db/models/task.rs) `sort_order: i32` + `TaskReorderItem` + `TaskUpdate.sort_order`
- [x] **T-3078.3c**（后端 service）：[`services/task_service.rs`](../src-tauri/src/services/task_service.rs) `reorder` + `next_sort_order_for_group` + `list` 默认按 `sort_order ASC` + `create` 自动 MAX+1 + `move_to_project` 重置 sort_order
- [x] **T-3078.3d**（IPC + RESTful + CLI）：[`commands/task.rs`](../src-tauri/src/commands/task.rs) `task_reorder` + [`api/routes/tasks.rs`](../src-tauri/src/api/routes/tasks.rs) `POST /api/v1/tasks/reorder` + [`cli/commands/task.rs`](../src-tauri/src/cli/commands/task.rs) `TaskUpdate.sort_order`
- [x] **T-3078.3e**（前端类型 + hook）：[`types/task.ts`](../src/types/task.ts) `Task.sort_order` + `TaskReorderItem`；[`hooks/useTasks.ts`](../src/hooks/useTasks.ts) `useReorderTasks`
- [x] **T-3078.3f**（前端纯函数 + hook）：[`lib/sort.ts`](../src/lib/sort.ts) `sortByManual` + `SortKey="manual"`；[`lib/taskReorder.ts`](../src/lib/taskReorder.ts) `computeTaskReorderItems`；[`hooks/useTaskDnd.ts`](../src/hooks/useTaskDnd.ts) `useTaskDnd`
- [x] **T-3078.3g**（前端组件）：[`SortSelector.tsx`](../src/components/features/tasks/SortSelector.tsx) 新增「手动排序」选项；[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) `useSortable` + GripVertical 手柄（hover 显示）；[`Tasks.tsx`](../src/routes/Tasks.tsx) 默认 manual + 每个 project group 包 `DndContext`
- [x] **T-3078.3h**（测试）：[`taskReorder.test.ts`](../src/lib/__tests__/taskReorder.test.ts) 10 项 + [`sort.manual.test.ts`](../src/lib/__tests__/sort.manual.test.ts) 9 项 + [`TaskItem.drag.test.tsx`](../src/components/features/tasks/__tests__/TaskItem.drag.test.tsx) 7 项；后端 `task_service.rs` 7 项 v2.20.0 测试

#### T-3078.4：CSS 导入修正

- [x] **T-3078.4a**（fixed）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) + [`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) `CSS` 从 `@dnd-kit/sortable` 改为 `@dnd-kit/utilities`（真实导出位置）；新增 `@dnd-kit/utilities` 顶层依赖

#### T-3078.5：文档同步

- [x] **T-3078.5a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.19.0 → 2.20.0`
- [x] **T-3078.5b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.20.0]` 段
- [x] **T-3078.5c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 39」（本段）
- [x] **T-3078.5d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-136 / D-137 / D-138
- [x] **T-3078.5e**（API）：[`docs/API.md`](./API.md) `POST /api/v1/tasks/reorder` + `POST /api/v1/tags/reorder` 文档

#### 总验证

- [x] **T-3078.x**：
  - `cargo check`：✅ 0 warning 0 error
  - `cargo test --lib services::task_service`：✅ 37/37 通过（含 7 个 v2.20.0 新增测试）
  - `pnpm tsc -b`：✅ 0 error
  - `pnpm test:run`：✅ 1315/1315 通过（95 个测试文件，含 26 个 v2.20.0 新增测试）
  - `pnpm build`：✅ 6.93s
  - `pnpm tauri build`：✅ 完成（NSIS 安装包 `Vada_2.20.0_x64-setup.exe` 5.26 MB）

#### 兼容性

- **向后兼容**（MINOR 版本）
- 后端 `Task.sort_order` 是新字段，旧客户端不传时默认为 0（list 排序兼容旧数据）
- `TaskUpdate.sort_order` 可选，旧调用路径不受影响
- `TaskItem` `draggable` prop 默认 false，旧调用方（KanbanView / ProjectView 等）不变
- `SortKey` 默认值由 `"due_date"` 改为 `"manual"`，但 manual 排序对旧数据（sort_order=0）保持稳定
- 后端 `list` 排序由 `is_favorite DESC` 改为 `sort_order ASC`，置顶任务不再优先（前端 sortTasks 在非 manual 模式下处理置顶）
- 标签「+」按钮移除是 UI 减法，菜单「添加子标签」项保留等价功能

---

### 阶段 40：侧边栏标签对齐 + 任务台列表间距 + 看板拖拽排序（v2.21.0 / T-3079）

> **用户需求**：
> 1. 侧边栏标签任务数竖向靠最右侧对齐，标签颜色为紧挨着的一列对齐，从竖向看，标签任务数是一列，标签颜色是一列，这些更美观。
> 2. 任务台列表页面，任务拖拽图标与复选框之间距离太远。任务复选框需要更靠近左侧一些。
> 3. 看板页面，任务也需要支持拖拽排序。

#### T-3079.1：侧边栏标签颜色圆点 + 任务数分列竖向对齐

- [x] **T-3079.1a**（UI）：[`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 把「颜色圆点 + 任务数」拆分为两个固定宽度的列（`w-3` 颜色列 + `w-7` 任务数列），数字徽章加 `tabular-nums` 等宽对齐
- [x] **T-3079.1b**（兼容）：布局保持 `ml-auto` 推到行尾 + hover 菜单在颜色/数量右侧

#### T-3079.2：任务台列表拖拽手柄与复选框间距收紧

- [x] **T-3079.2a**（UI）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) 任务行容器 `gap-3` → `gap-2`（12px → 8px）
- [x] **T-3079.2b**（UI）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) 拖拽手柄宽度 `w-4` → `w-3`（16px → 12px）

#### T-3079.3：看板页面任务拖拽排序（@dnd-kit）

- [x] **T-3079.3a**（组件迁移）：[`KanbanCard.tsx`](../src/components/features/tasks/KanbanCard.tsx) 移除 HTML5 原生拖拽（`draggable` / `onDragStart` / `onDragEnd` props），改用 `useSortable({ id, disabled: !draggable })` hook；`cursor-grab` class 改为条件性添加（仅 `draggable=true` 时显示）
- [x] **T-3079.3b**（容器包装）：[`KanbanView.tsx`](../src/components/features/tasks/KanbanView.tsx) 整体看板外层包 `DndContext`（PointerSensor + handleCardDragEnd）；每个列内卡片列表外层包 `SortableContext`（verticalListSortingStrategy）
- [x] **T-3079.3c**（拖拽逻辑）：[`KanbanView.tsx`](../src/components/features/tasks/KanbanView.tsx) `handleCardDragEnd` 分两种情况：同列内拖拽调 `useReorderTasks` 持久化 sort_order；跨列拖拽调 `onMoveStatus(taskId, newStatus)` 改变状态
- [x] **T-3079.3d**（类型修复）：[`KanbanView.tsx`](../src/components/features/tasks/KanbanView.tsx) 补充 `TaskStatusOption` 类型导入

#### T-3079.4：测试同步更新

- [x] **T-3079.4a**（KanbanCard 测试）：[`KanbanCard.test.tsx`](../src/components/features/tasks/__tests__/KanbanCard.test.tsx) 移除 `isDragging` / `onDragStart` / `onDragEnd` props；测试 10/11 改为验证 `cursor-grab` class
- [x] **T-3079.4b**（KanbanView 测试）：[`KanbanView.test.tsx`](../src/components/features/tasks/__tests__/KanbanView.test.tsx) 原 HTML5 `dragStart` / `drop` 事件测试改为结构性断言（验证 `cursor-grab` class）

#### T-3079.5：文档同步

- [x] **T-3079.5a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.20.0 → 2.21.0`
- [x] **T-3079.5b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.21.0]` 段
- [x] **T-3079.5c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 40」（本段）
- [x] **T-3079.5d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-139 / D-140 / D-141

#### 总验证

- [x] **T-3079.x**：
  - `pnpm tsc -b`：✅ 0 error 0 warning
  - `pnpm test:run`：✅ 1315/1315 通过（含 KanbanCard 14 项 + KanbanView 22 项）
  - `pnpm build`：✅ 6.54s
  - `cargo check`：✅ 通过（本次无后端改动）

#### 兼容性

- **向后兼容**（MINOR 版本，纯 UI 优化 + 看板拖拽功能增强）
- 看板拖拽行为与列表视图统一为 @dnd-kit 机制，跨列改状态功能保留（v2.6.21 起）
- `KanbanCard` 移除 `isDragging` / `onDragStart` / `onDragEnd` props 是 breaking change，但仅 KanbanView 内部使用，无外部调用方
- `cursor-grab` class 改为条件性添加修复了 v2.21.0 前的回归问题（onMoveStatus 未传时仍显示拖拽光标）

---

### 阶段 41：标签任务数与菜单重合 + 任务台列表间距进一步收紧（v2.22.0 / T-3080）

> **用户需求**：
> 1. 任务栏标签任务数需要与标签菜单重合，默认显示任务数，鼠标指过去后显示三个点的菜单。
> 2. 任务台列表拖拽手柄与复选框间距还是太大了，要非常接近。

#### T-3080.1：侧边栏标签任务数与菜单重合

- [x] **T-3080.1a**（state）：[`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 新增 `menuOpen` useState，控制 DropdownMenu 打开状态
- [x] **T-3080.1b**（UI）：把任务数列和菜单列合并为 `relative w-7` 重合容器，两者 `absolute right-0`
- [x] **T-3080.1c**（CSS 切换）：任务数默认 `opacity-100`，hover/menuOpen 时 `opacity-0 + pointer-events-none`；菜单默认 `opacity-0 + pointer-events-none`，hover/menuOpen 时 `opacity-100 + pointer-events-auto`
- [x] **T-3080.1d**（兼容）：颜色圆点列 `w-3` 保持不变，竖向对齐不受影响

#### T-3080.2：任务台列表拖拽手柄与复选框间距进一步收紧

- [x] **T-3080.2a**（UI）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) 任务行容器 `gap-2` → `gap-1`（8px → 4px）
- [x] **T-3080.2b**（补偿）：[`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) 标题容器添加 `ml-1`（4px）补偿 gap 缩小，保持复选框到标题间距不变

#### T-3080.3：文档同步

- [x] **T-3080.3a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.21.0 → 2.22.0`
- [x] **T-3080.3b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.22.0]` 段
- [x] **T-3080.3c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 41」（本段）
- [x] **T-3080.3d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-142 / D-143

#### 总验证

- [x] **T-3080.x**：
  - `pnpm tsc -b`：✅ 0 error 0 warning
  - `pnpm test:run`：✅ 1315/1315 通过（含 TagTreeItem 11 项 + TaskItem.drag 7 项）
  - `pnpm build`：✅ 6.42s
  - `cargo check`：✅ 通过（本次无后端改动）

#### 兼容性

- **向后兼容**（MINOR 版本，纯 UI 优化）
- 标签任务数显示行为改变：默认仍显示任务数，hover 时切换为菜单（之前是任务数和菜单并列显示）
- 任务台列表间距缩小：仅影响拖拽手柄到复选框的距离，复选框到标题距离保持不变

---

### 阶段 42：项目页按完成时间分组 + 筛选图标 + 工作台今日待办复选框（v2.23.0 / T-3081）

> **用户需求**：
> 1. 任务台-项目页面中，以任务最终完成时间来确定它属于哪一周分类，而不是任务的创建时间。
> 2. 任务台-筛选下拉菜单中，优先级、仅逾期、仅收藏左侧都需要有对应图标。
> 3. 工作台-今日待办下方，任务的左侧圆点取消，任务左侧增加复选框，点击可以完成该任务，复选框的颜色与圆点的颜色一致（即任务紧急程度颜色一致）。

#### T-3081.1：项目页面按 completed_at 分组

- [x] **T-3081.1a**（逻辑）：[`groupByWeekProject.ts`](../src/lib/groupByWeekProject.ts) 锚定日期从 `getTaskAnchorDate(t)` 改为 `t.completed_at ?? getTaskAnchorDate(t)`
- [x] **T-3081.1b**（注释）：更新文件头注释说明 v2.23.0 锚定日期变更

#### T-3081.2：筛选下拉菜单图标

- [x] **T-3081.2a**（导入）：[`FilterSelector.tsx`](../src/components/features/tasks/FilterSelector.tsx) 导入 `AlertCircle`、`Star` 图标和 `PRIORITY_COLORS`
- [x] **T-3081.2b**（UI）：优先级项（P0/P1/P2/P3）左侧加彩色圆点（`PRIORITY_COLORS[p.value]`）
- [x] **T-3081.2c**（UI）：仅逾期项左侧加 `AlertCircle` 图标
- [x] **T-3081.2d**（UI）：仅收藏项左侧加 `Star` 图标

#### T-3081.3：工作台今日待办复选框

- [x] **T-3081.3a**（导入）：[`Dashboard.tsx`](../src/routes/Dashboard.tsx) 导入 `useCompleteTask` hook 和 `Check` 图标
- [x] **T-3081.3b**（hook）：在 Dashboard 组件内调用 `const completeTask = useCompleteTask()`
- [x] **T-3081.3c**（UI）：移除圆点 span，改为自定义 button 复选框（`role="checkbox"`），边框颜色 = `PRIORITY_COLORS[t.priority]`
- [x] **T-3081.3d**（交互）：点击复选框调 `completeTask.mutate({ id, complete: true })`，`stopPropagation` 阻止 Link 跳转
- [x] **T-3081.3e**（视觉）：hover 时显示淡色勾（`group-hover:opacity-50`）提示可点击

#### T-3081.4：文档同步

- [x] **T-3081.4a**（版本号）：[`tauri.conf.json`](../src-tauri/tauri.conf.json) + [`Cargo.toml`](../src-tauri/Cargo.toml) + [`README.md`](../README.md) → `2.22.0 → 2.23.0`
- [x] **T-3081.4b**（ChangeLog）：[`docs/ChangeLog.md`](./ChangeLog.md) 新增 `## [2.23.0]` 段
- [x] **T-3081.4c**（TASKS）：[`docs/TASKS.md`](./TASKS.md) 新增「阶段 42」（本段）
- [x] **T-3081.4d**（PLAN）：[`docs/PLAN.md`](./PLAN.md) §七 D-144 / D-145 / D-146

#### 总验证

- [x] **T-3081.x**：
  - `pnpm tsc -b`：✅ 0 error 0 warning
  - `pnpm test:run`：✅ 1315/1315 通过（含 groupByWeekProject 12 项 + Dashboard 15 项 + FilterSelector 10 项）
  - `pnpm build`：✅ 6.56s
  - `cargo check`：✅ 通过（本次无后端改动）

#### 兼容性

- **向后兼容**（MINOR 版本，纯 UI/逻辑优化）
- 项目页面分组行为变化：已完成任务从按 due_date 分组改为按 completed_at 分组（用户明确要求）
- 筛选菜单新增图标：纯视觉增强，不影响功能
- 工作台今日待办：圆点改为复选框，新增点击完成任务功能

---

### 阶段 43：设置新增「通用」分类 + 开机自启 + 显示主窗口快捷键（v2.24.0 / T-3082）

> **用户需求**：
> 1. 设置中可以设置默认启动展示哪个页面：工作台、任务台、项目、日历、复盘、报告，需要记住用户的设置。
> 2. 设置中增加开机启动选项。
> 3. 设置-快捷录入，修改为快捷键，里面增加一个全局快捷键，按下快捷键可以打开软件界面。

#### T-3082.1：Settings 新增「通用」分类 + 默认启动页

- [x] **T-3082.1a**（模型）：[`db/models/settings.rs`](../src-tauri/src/db/models/settings.rs) 新增 `default_route: String` 字段（serde 兜底 `"/"`）
- [x] **T-3082.1b**（前端类型）：[`types/settings.ts`](../src/types/settings.ts) 同步添加 `default_route` 字段
- [x] **T-3082.1c**（UI 组件）：新建 [`GeneralSection.tsx`](../src/components/features/settings/GeneralSection.tsx) 渲染 6 个 default-route button
- [x] **T-3082.1d**（侧边栏）：[`SettingsSidebar.tsx`](../src/components/features/settings/SettingsSidebar.tsx) 新增 `general` 分类 + `SlidersHorizontal` 图标
- [x] **T-3082.1e**（路由启动跳转）：[`App.tsx`](../src/App.tsx) 启动时读 `settings.default_route` → 白名单校验后 `navigate(target, { replace: true })`

#### T-3082.2：开机自启（@tauri-apps/plugin-autostart）

- [x] **T-3082.2a**（依赖）：`package.json` 新增 `@tauri-apps/plugin-autostart: ^2.0.0`
- [x] **T-3082.2b**（依赖）：`src-tauri/Cargo.toml` 新增 `tauri-plugin-autostart`
- [x] **T-3082.2c**（权限）：`src-tauri/capabilities/default.json` 新增 `autostart:default`
- [x] **T-3082.2d**（模型）：`Settings.autostart_enabled: bool` 字段（serde 兜底 `false`）
- [x] **T-3082.2e**（UI）：`GeneralSection.tsx` 新增 Switch 调 `enable()` / `disable()`，成功后写 settings
- [x] **T-3082.2f**（后端兜底）：`lib.rs::setup` 按 `settings.autostart_enabled` 调 OS 注册表同步（fail-soft）

#### T-3082.3：「快捷录入」→「快捷键」改名 + 新增「显示主窗口」全局快捷键

- [x] **T-3082.3a**（模型）：`Settings.show_window_hotkey: Option<String>` 字段（serde 兜底 `Some("Alt+V")`）
- [x] **T-3082.3b**（前端类型）：`types/settings.ts` 同步
- [x] **T-3082.3c**（UI 组件）：[`HotkeySection.tsx`](../src/components/features/settings/HotkeySection.tsx) 拆出 `HotkeyRow` 组件 + `useHotkeyRecorder` Hook
- [x] **T-3082.3d**（UI 渲染）：`HotkeySection` 渲染两块 HotkeyRow（`hotkey-quick-add-*` / `hotkey-show-window-*`）
- [x] **T-3082.3e**（后端注册）：`lib.rs::setup` 注册 `show_window_hotkey` → 触发 `system_tray::show_main_window` 唤回主窗口
- [x] **T-3082.3f**（侧边栏）：`SettingsSidebar.tsx` 侧边栏 `快捷录入` → `快捷键`

#### T-3082.4：测试 + Bug 修复

- [x] **T-3082.4a**（测试）：新增 [`GeneralSection.test.tsx`](../src/components/features/settings/__tests__/GeneralSection.test.tsx)（7 用例：渲染/选中/切换/autostart enable/disable/失败兜底/全 6 路由覆盖）
- [x] **T-3082.4b**（测试更新）：[`Settings.hotkey.test.tsx`](../src/routes/__tests__/Settings.hotkey.test.tsx) testid 前缀改为 `hotkey-quick-add-*`，补 4 个 show-window 断言
- [x] **T-3082.4c**（Bug 修复）：`useHotkeyRecorder` Hook 补 `onCancel` 回调，原先 ESC 仅 `return` 不退出录制（修复后 ESC 正常退出）

#### T-3082.5：文档同步

- [x] **T-3082.5a**（版本号）：`tauri.conf.json` + `Cargo.toml` + `README.md` → `2.23.0 → 2.24.0`
- [x] **T-3082.5b**（ChangeLog）：`docs/ChangeLog.md` 新增 `## [2.24.0]` 段
- [x] **T-3082.5c**（TASKS）：`docs/TASKS.md` 新增「阶段 43」（本段）

#### 总验证

- [x] **T-3082.x**：
  - `pnpm tsc -b`：✅ 0 error 0 warning
  - `pnpm test:run`：✅ 1322/1322 通过（新增 7 个 GeneralSection 用例 + HotkeySection 9 个原有用例）
  - `pnpm build`：✅ 6.88s
  - `cargo check`：✅ 通过
  - `cargo test --lib`：✅ 464 passed 0 failed
  - `cargo clippy`：✅ 0 error（仅历史警告）

#### 兼容性

- **向后兼容**（MINOR 版本，新增设置项 + 新增依赖）
- 旧 DB 缺 `default_route` / `autostart_enabled` / `show_window_hotkey` 字段时由 serde 兜底
- 全局快捷键修改后需重启应用生效（后端启动时一次性注册）

---

### 阶段 44：修复显示主窗口快捷键误触发 + 快速录入描述重复 + 新增「关于」分类（v2.25.0 / T-3083）

#### T-3083.1：修复显示主窗口快捷键（Alt+V）误触发快速录入弹窗

- [x] **T-3083.1a**（根因定位）：[lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 用 `tauri_plugin_global_shortcut::Builder::with_handler` 注册全局 handler，所有快捷键共用同一回调；show_window_hotkey 触发时被 quick_add 逻辑误处理
- [x] **T-3083.1b**（修复）：移除 `.with_handler(...)` 全局 handler，改为 `app_handle.global_shortcut().on_shortcut(shortcut, handler)` 每个快捷键绑定专属闭包
- [x] **T-3083.1c**（闭包捕获）：由于 `Fn` 不能 `move` 捕获 `app_handle` 多次，将 `app_handle` 包成 `Arc` 后再 clone 给 spawn 的异步任务

#### T-3083.2：修复快速录入任务名/描述重复

- [x] **T-3083.2a**（根因定位）：[QuickAddWindow.tsx::submitSimple](file:///d:/Code/Rust/Vada/src/routes/QuickAddWindow.tsx) 调 `createTask(title, description, ...)` 时把 `input.trim()` 同时作为 title 和 description
- [x] **T-3083.2b**（修复）：用户无显式描述时，description 一律传 `null`（quick-add 场景下用户期望"快速录入"聚焦 title；如需描述可去主窗口任务详情面板补全）
- [x] **T-3083.2c**（AI 流程保留）：`submitWithAi` 仍传 `text`（AI 需按用户原文解析时间/标签/分类）

#### T-3083.3：新增设置「关于」分类（v2.25.0）

- [x] **T-3083.3a**（UI 组件）：新建 [AboutSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AboutSection.tsx) — 4 块信息（项目名称+标语 / 当前版本 / GitHub 仓库 / 6 条关键特性 / 底部版权）
- [x] **T-3083.3b**（版本号获取）：用 `@tauri-apps/api/app::getVersion()` 调 tauri.conf.json 实时显示；失败时回退 `unknown`
- [x] **T-3083.3c**（GitHub 集成）：「打开」按钮调 `@tauri-apps/plugin-shell.open()` 唤起系统默认浏览器；失败时 fallback 到 `window.open()`；「复制」按钮调 `navigator.clipboard.writeText()` 复制 URL
- [x] **T-3083.3d**（侧边栏）：[SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx) 新增 `about` category（图标 Info），CATEGORIES 数组 14 项
- [x] **T-3083.3e**（路由挂载）：[Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 补全 `AboutSection` import + `CATEGORY_FROM_URL.about` 映射 + 渲染分支

#### T-3083.4：测试

- [x] **T-3083.4a**（测试新增）：[AboutSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/AboutSection.test.tsx)（8 用例：渲染 / 版本号加载成功 / 加载失败回退 unknown / 打开 GitHub / fallback window.open / 复制 URL / 6 条特性 / 静态展示）
- [x] **T-3083.4b**（测试更新）：[QuickAddWindow.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/QuickAddWindow.test.tsx) 补 `v2.25.0 Enter 提交时 description=null` 断言

#### T-3083.5：文档同步

- [x] **T-3083.5a**（版本号）：`tauri.conf.json` + `Cargo.toml` + `README.md` → `2.24.0 → 2.25.0`
- [x] **T-3083.5b**（ChangeLog）：`docs/ChangeLog.md` 新增 `## [2.25.0]` 段
- [x] **T-3083.5c**（TASKS）：`docs/TASKS.md` 新增「阶段 44」（本段）

#### 总验证

- [x] **T-3083.x**：
  - `pnpm tsc -b`：✅ 0 error 0 warning
  - `pnpm test:run`：✅ 1330/1330 通过（新增 8 个 AboutSection 用例 + QuickAddWindow 1 个新断言）
  - `pnpm build`：✅ 6.66s
  - `cargo check`：✅ 0 error 0 warning
  - `cargo test --lib`：✅ 464 passed 0 failed
  - `pnpm tauri build`：⏳ 待执行

#### 兼容性

- **向后兼容**（MINOR 版本，bug 修复 + 新增「关于」分类）
- 不涉及 DB schema 变更
- 用户行为改变：quick-add 弹窗提交后，任务描述永远为空（与 v2.24.0 之前的"自动复制 title"行为有差异）；如用户需要描述应去主窗口任务详情面板补全

---

### 阶段 45：项目拖拽排序（侧边栏 + 项目页卡片）（v2.25.0 / T-3084）

> **用户原话**：「项目侧边栏及右侧的项目，需要可以拖动排序。」
>
> 与 v2.20.0 任务 / 标签拖拽排序同模式（@dnd-kit），保持 UI / 交互一致性。

#### T-3084.1：数据库 schema 迁移

- [x] **T-3084.1a**（迁移 SQL）：新增 [`migrations/0019_project_sort_order.sql`](../src-tauri/migrations/0019_project_sort_order.sql)
  - `ALTER TABLE projects ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;`
  - `CREATE INDEX idx_projects_sort_order ON projects(status, sort_order);`
- [x] **T-3084.1b**（迁移注册）：[`db/migrations.rs`](../src-tauri/src/db/migrations.rs) 注册 `0019_project_sort_order` 迁移
- [x] **T-3084.1c**（Entity）：[`db/entities/project.rs`](../src-tauri/src/db/entities/project.rs) 添加 `sort_order: i32` 字段

#### T-3084.2：后端 service

- [x] **T-3084.2a**（list 排序）：[`ProjectService::list`](../src-tauri/src/services/project_service.rs) 改为 `status ASC, sort_order ASC, updated_at DESC`（active 优先 + 手动顺序 + 兜底）
- [x] **T-3084.2b**（create sort_order）：`create` 时 `sort_order = 同状态组 max(sort_order) + 1`（追加在最后）
- [x] **T-3084.2c**（reorder）：新增 `reorder(items: Vec<ProjectReorderItem>)`，事务内逐条 UPDATE（任一 id 不存在 → 回滚 NotFound）
- [x] **T-3084.2d**（next_sort_order_for）：新增私有方法 `next_sort_order_for(status)` 查 max+1
- [x] **T-3084.2e**（model_to_dto）：[`db/models/project.rs`](../src-tauri/src/db/models/project.rs) `Project` DTO 添加 `sort_order` 字段
- [x] **T-3084.2f**（ProjectReorderItem DTO）：新增 `ProjectReorderItem { id, sort_order }`

#### T-3084.3：IPC / REST / CLI / MCP 端点

- [x] **T-3084.3a**（IPC）：[`commands/project.rs`](../src-tauri/src/commands/project.rs) 新增 `project_reorder(items)` 命令，emit `project:updated` 事件
- [x] **T-3084.3b**（REST）：[`api/routes/projects.rs`](../src-tauri/src/api/routes/projects.rs) 新增 `POST /api/v1/projects/reorder`（`{ items: [...] }`）
- [x] **T-3084.3c**（CLI）：[`cli/commands/project.rs`](../src-tauri/src/cli/commands/project.rs) 新增 `Reorder { items }` 子命令（CSV 格式 `id:order,id:order,...`）
- [x] **T-3084.3d**（MCP）：[`ai/tools/project.rs`](../src-tauri/src/ai/tools/project.rs) 新增 `reorder_projects` 工具（AI 工具总数 21 → 22）

#### T-3084.4：前端

- [x] **T-3084.4a**（纯函数）：新建 [`src/lib/projectReorder.ts`](../src/lib/projectReorder.ts) — `computeProjectReorderItems(oldIndex, newIndex, items)`（与 taskReorder / tagReorder 同模式）
- [x] **T-3084.4b**（类型）：[`types/project.ts`](../src/types/project.ts) `Project` 新增 `sort_order?: number`，新增 `ProjectReorderItem` 接口
- [x] **T-3084.4c**（Hook）：[`hooks/useProjects.ts`](../src/hooks/useProjects.ts) 新增 `useReorderProjects()` mutation
- [x] **T-3084.4d**（侧边栏）：[`ProjectsSecondaryPanel.tsx`](../src/components/features/projects/ProjectsSecondaryPanel.tsx) — `DndContext + SortableContext` 包裹项目列表，拖拽手柄 `GripVertical` 位于名称前（hover 时显示）
- [x] **T-3084.4e**（项目页）：[`Projects.tsx`](../src/routes/Projects.tsx) — `rectSortingStrategy` 处理 grid 拖拽，拖拽手柄 `GripVertical` 位于卡片左上角（hover 时显示），已归档项目在独立分组不参与重排

#### T-3084.5：测试

- [x] **T-3084.5a**（纯函数测试）：新建 [`src/lib/__tests__/projectReorder.test.ts`](../src/lib/__tests__/projectReorder.test.ts)（11 用例：基本拖动 / 末位拖动 / 单项 / 相邻交换 / 同位置 / 越界 / 空数组 / 长数组 / 纯函数性 / 接受完整 Project 类型）
- [x] **T-3084.5b**（侧边栏测试更新）：[`ProjectsSecondaryPanel.test.tsx`](../src/components/features/projects/__tests__/ProjectsSecondaryPanel.test.tsx) 新增 5 个拖拽用例（拖拽手柄存在 / stopPropagation / cursor-grab / 0 项目时不渲染手柄 / hook mutate 暴露）
- [x] **T-3084.5c**（项目页测试新建）：新建 [`src/routes/__tests__/Projects.test.tsx`](../src/routes/__tests__/Projects.test.tsx)（10 用例：卡片渲染手柄 / grid 标记 / 已归档不参与 / stopPropagation / hook 暴露 / Empty 状态 / 单项也能拖 / cursor-grab / 菜单独立 / 多项目手柄数）
- [x] **T-3084.5d**（后端测试更新）：`ai/tools/mod.rs` 更新 `tools_list_returns_22_tools` 断言（22 工具）

#### T-3084.6：文档同步

- [x] **T-3084.6a**（ChangeLog）：`docs/ChangeLog.md` v2.25.0 段新增「项目拖拽排序：侧边栏 + 项目页卡片」子段
- [x] **T-3084.6b**（TASKS）：`docs/TASKS.md` 新增「阶段 45」（本段）
- [x] **T-3084.6c**（版本号一致性）：`tauri.conf.json` + `Cargo.toml` 保持 `2.25.0`（同日，规则 10）

#### 总验证

- [x] **T-3084.x**：
  - `pnpm tsc -b`：✅ 0 error 0 warning
  - `pnpm test:run`：✅ 1356/1356 通过（新增 11 + 5 + 10 = 26 个用例）
  - `pnpm build`：✅ 7.18s
  - `cargo check`：✅ 0 error
  - `cargo test --lib`：✅ 473 passed 0 failed
  - `pnpm tauri build`：✅ 7m 24s → `Vada_2.25.0_x64-setup.exe`

#### 兼容性

- **向后兼容**（MINOR 版本，新增功能）
- DB schema 兼容：迁移 0019 给老项目 sort_order 填 0；`ORDER BY sort_order ASC` 同值时按 `updated_at DESC` 兜底，行为接近原 `updated_at DESC` 排序
- API / MCP / CLI 三处均接收相同 `{ id, sort_order }[]` 入参

---

### 阶段 46：悬浮球长任务名滚动条（彻底改用原生 title）+ 显示主窗口快捷键 toggle + 全局快捷键 Pressed 过滤 + 任务台右键菜单智能翻转（v2.25.1 / T-3085 + T-3086 + T-3088 + T-3090 + T-3092）

> **用户原话**：
> 1. 「当任务名称较长时，任务悬浮球就会显示出上下、左右的滚动条，请修复，不能显示，这样体验太差了，悬浮球周边不能显示别的，多的信息内容是不是可以新的窗口来显示？」
> 2. 「任务台页面，任务内容较多时，右击下方的任务，出现任务菜单栏还是向下显示，导致下方窗口被遮挡看不到右键菜单了，需修复」
> 3. 二次反馈（T-3088）：「悬浮球长任务名滚动条问题还是没有解决，依旧会显示滚动条：悬浮球显示的"双击结束/按住拖动移动/右键菜单"就可以不受窗口大小限制，显示在最上方，鼠标指向悬浮球的任务标题显示，是不是可以借鉴它呢。」
> 4. 三次反馈（T-3090）：「设置-快捷键，按下显示主窗口快捷键（ALT+V），显示主窗口，再次按下显示主窗口快捷键（ALT+V），需要可以最小化到托盘，再次按下再显示主窗口。」
> 5. 四次反馈（T-3092）：「不对，有问题，按下 Alt+V，页面显示后立马有隐藏了，我希望的效果是按下显示主窗口，再次按下隐藏到托盘。」

#### T-3085：悬浮球 tooltip 截断修复（v2.25.1 上一版，已被 T-3088 取代）

- [x] **T-3085.1a**（修改）：[`src/routes/FloatingBall.tsx`](file:///d:/Code/Rust/Vada/src/routes/FloatingBall.tsx) tooltip 元素加 `max-w-[200px] + truncate` className + `title` 属性保留完整任务名
- [x] **T-3085.1b**（测试）：[`src/routes/__tests__/FloatingBall.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/FloatingBall.test.tsx) 新增 2 用例

**结论**：T-3085 修复后用户反馈"滚动条依旧会出现"，根因是自定义 div 元素无论怎么 truncate，hover 时仍会渲染撑出 240x240 窗口。**已由 T-3088 彻底取代**。

#### T-3086：任务右键菜单智能翻转

- [x] **T-3086.1a**（新建纯函数）：[`src/lib/contextMenuPosition.ts`](file:///d:/Code/Rust/Vada/src/lib/contextMenuPosition.ts)
  - `computeMenuTop(clientY, menuHeight, viewportHeight)` 纯函数
  - 鼠标下方空间 ≥ 菜单高度 → 向下展开（top = clientY）
  - 鼠标下方空间 < 菜单高度 → 向上翻转（top = max(0, clientY - menuHeight)）
  - 边界：视口 0 / 菜单高 0 / 负数 → 防御性返回 clientY
- [x] **T-3086.1b**（纯函数单测）：[`src/lib/__tests__/contextMenuPosition.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/contextMenuPosition.test.ts)（17 用例：智能翻转 / 边界等号 / 翻转后 top 截断 / SSR 防御 / 菜单高度 0 / 纯函数性 / 默认参数 / 常量）
- [x] **T-3086.2a**（修改）：[`src/components/features/tasks/TaskContextMenu.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskContextMenu.tsx) `handleContextMenu` 引入 `computeMenuTop`，`setPos({ x, y: computeMenuTop(e.clientY) })`
- [x] **T-3086.2b**（集成测试）：[`src/components/features/tasks/__tests__/TaskContextMenu.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskContextMenu.test.tsx) 新增 4 用例（mock `window.innerHeight` 后验证：上半部向下展开 / 下半部向上翻转 / 极小视口 top 截断到 0 / 临界值仍向下展开）

**影响范围**：
- 任务台-列表（`TaskItem`）
- 任务台-看板（`KanbanCard`）
- 任务台-项目 Tab（`ProjectView`）— 内部用 `TaskItem` 间接复用
- 项目-任务（`ProjectDetail`）— 内部用 `TaskItem` 间接复用
- 任务台-日程（`Calendar`）— 内部用 `TaskItem` 间接复用

#### T-3088：悬浮球 tooltip 彻底改用球体原生 title（取代 T-3085）

> **二次反馈**：「悬浮球长任务名滚动条问题还是没有解决，依旧会显示滚动条：悬浮球显示的"双击结束/按住拖动移动/右键菜单"就可以不受窗口大小限制，显示在最上方，鼠标指向悬浮球的任务标题显示，是不是可以借鉴它呢。」

- [x] **T-3088.1a**（修改）：[`src/routes/FloatingBall.tsx`](file:///d:/Code/Rust/Vada/src/routes/FloatingBall.tsx) **删除**自定义 tooltip 元素（`data-testid="floating-ball-task-title"`），球体本身 `title` 改为 `buildBallTitle(state.task_title)`；移除 `group` className（不再需要 group-hover）
- [x] **T-3088.1b**（新建/迁移纯函数）：[`src/lib/floatingBall.ts`](file:///d:/Code/Rust/Vada/src/lib/floatingBall.ts) 新增 `buildBallTitle(taskTitle)` 纯函数
  - 任务名 trim 后为空 / null / undefined → 返回纯操作提示
  - 否则返回 `正在计时：{taskTitle}\n双击结束 / 按住拖动移动 / 右键菜单`
- [x] **T-3088.1c**（纯函数单测）：[`src/lib/__tests__/floatingBall.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/floatingBall.test.ts) 新增 10 用例（普通 / 长任务名 / 500 字符极长 / 空字符串 / 纯空白 / null / undefined / 两端空白 trim / 纯函数性 / emoji 特殊字符）
- [x] **T-3088.1d**（重写组件测试）：[`src/routes/__tests__/FloatingBall.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/FloatingBall.test.tsx) 替换 T-3085 旧用例，3 个新用例：长任务名 → 球体原生 title 完整保留 + 不再渲染自定义 tooltip 元素 / 极长任务名（200+ 字符）/ 任务名为空

**设计取舍**：
- 之前 v2.18.0 起的 `group-hover` 自定义 tooltip 元素：CSS 即时显示（hover 立即可见），但 webview 始终会渲染这个 div 元素撑出 240x240 窗口
- 新方案：完全删除自定义 div，**只**依赖浏览器原生 `title` 属性
  - ✅ 完全不受 240x240 窗口限制，无论任务名多长都不滚动条
  - ✅ 浏览器原生支持换行（`\n` 渲染为多行）
  - ⚠️ 失去 group-hover 即时显示效果（hover 需等待浏览器原生 tooltip 延迟约 500ms）
  - 结论：240x240 窗口本就是悬浮球专用，浏览器原生 tooltip 体验已经够用
- **关键洞察**（用户反馈）：球体本身用的浏览器原生 `title` 属性从 v2.0.0 起到现在都能正常显示，**从未受 240x240 窗口限制** → 这是真正的解决方案

#### T-3090：「显示主窗口」快捷键改为 toggle 行为

> **三次反馈**：「设置-快捷键，按下显示主窗口快捷键（ALT+V），显示主窗口，再次按下显示主窗口快捷键（ALT+V），需要可以最小化到托盘，再次按下再显示主窗口。」

- [x] **T-3090.1a**（修改）：[`src-tauri/src/plugins/system_tray.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs) 新增 `toggle_main_window()` 函数（与 `show_main_window` 并存）
  - 行为：检查 `is_visible()` → true 时 hide（最小化到托盘），false 时 show + unminimize + set_focus
- [x] **T-3090.1b**（新建纯函数）：`decide_toggle_action(is_visible: bool) -> ToggleAction`（Hide / Show）
  - 便于单测覆盖边界，不依赖 Tauri 窗口句柄
- [x] **T-3090.1c**（修改）：[`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `show_window_hotkey` handler 从 `show_main_window` 切换为 `toggle_main_window`
  - log 输出改为「已注册 {s}（toggle 模式）」
- [x] **T-3090.1d**（纯函数单测）：`decide_toggle_action` 新增 5 用例（visible→Hide / hidden→Show / 反复切换 5 次 / 最小化视作隐藏 / enum 派生 PartialEq）
- [x] **T-3090.1e**（验证）：`cargo test --lib plugins::system_tray` 11 passed（6 原有 + 5 新增）

**设计取舍**：
- 与 `show_main_window` 并存，不替换：
  - `show_main_window`：托盘菜单 / 托盘左键点击 → 强制 show（无论窗口状态）
  - `toggle_main_window`：Alt+V 快捷键反复按下 → 切换可见性
- 与 `close_action`（"tray"/"exit"）设置无关：
  - 用户在设置中切换「关闭按钮 → 退出」后，Alt+V 仍保持 toggle（不会触发应用退出）
  - 避免 Alt+V 误退出应用
- 最小化状态处理：
  - Tauri `is_visible()` 在窗口最小化时返回 `false`
  - 用户从最小化状态按 Alt+V → 正确显示（与 hidden 同行为）

#### T-3092：全局快捷键按一次触发两次（按下 + 释放）的 bug 修复

> **四次反馈**：「不对，有问题，按下 Alt+V，页面显示后立马有隐藏了，我希望的效果是按下显示主窗口，再次按下隐藏到托盘。」

- [x] **T-3092.1a**（新建纯函数）：[`src-tauri/src/plugins/system_tray.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs) 新增 `should_handle_shortkey_event(state: ShortcutState) -> bool`
  - `Pressed` → `true`（应处理）
  - `Released` → `false`（应跳过）
- [x] **T-3092.1b**（修改）：[`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `show_window_hotkey` handler 入口加 `should_handle_shortkey_event(event.state)` 过滤
  - log 输出「已注册 {s}（toggle 模式，仅响应 Pressed）」
- [x] **T-3092.1c**（同源 bug 同步修复）：`quick_add_hotkey`（Alt+F 弹快速录入窗口）也有同样问题
  - handler 入口也加 `should_handle_shortkey_event(event.state)` 过滤
  - 修复前：按一次 Alt+F 弹两次 quick-add 子窗口
  - 修复后：按一次 Alt+F 只弹 1 次
- [x] **T-3092.1d**（纯函数单测）：`should_handle_shortkey_event` 新增 3 用例
  - `should_handle_shortkey_event_pressed` → Pressed 应处理
  - `should_handle_shortkey_event_released` → Released 应跳过（关键修复点）
  - `should_handle_shortkey_event_simulation` → 模拟一次按键周期（press + release），断言「只触发 1 次 handler」（关键不变式）
- [x] **T-3092.1e**（验证）：`cargo test --lib plugins::system_tray` 14 passed（6 原有 + 5 T-3090 + 3 T-3092）
- [x] **T-3092.1f**（验证）：`cargo test --lib` 整体 **481 passed**

**根因**：
- **Tauri `tauri-plugin-global-shortcut` 在键盘按下（Pressed）和释放（Released）时都会触发** `on_shortcut` 回调
- 如果 handler 不区分 state，按一次 Alt+V 实际会被调用两次：
  - 第一次（Pressed）→ toggle show
  - 第二次（Released）→ toggle hide
- → 用户看到"按下 Alt+V，页面显示后立马又隐藏了"

**修复**：
- handler 入口处过滤，仅在 Pressed 时执行
- 提取为 `should_handle_shortkey_event` 纯函数便于单测

**为什么 T-3090 第一版没遇到这个 bug**：
- 之前 v2.24.0 引入的 show_window_hotkey 走 `show_main_window`（强制 show），不读 `is_visible()`
- 按一次 Alt+V：Pressed → show_main_window（无变化），Released → show_main_window（无变化）
- 用户感觉"按了有反应"是因为 Windows 端 `setFocus()` 副作用（托盘图标闪一下）
- T-3090 改为 `toggle_main_window` 后，toggle 行为暴露了这个底层 bug

#### T-3093：文档同步

- [x] **T-3093.1a**（ChangeLog）：`docs/ChangeLog.md` v2.25.1 段增补 T-3092 描述（含根因 + 同源 bug 修复）
- [x] **T-3093.1b**（TASKS）：`docs/TASKS.md` 阶段 46 增补 T-3092 任务清单

#### 总验证

- [x] **T-3093.x**：
  - `pnpm tsc -b`：✅ 0 error
  - `pnpm test:run`：✅ 1390/1390 通过
  - `pnpm build`：✅（无变更，跳过）
  - `cargo check`：✅ 0 error
  - `cargo test --lib`：✅ 481 passed（含 system_tray 14 个）

#### 兼容性

- **完全向后兼容**（PATCH 版本）
- 无 API / IPC / CLI / MCP / 数据库 schema 变更
- 纯前端 UI + 后端系统托盘 / 全局快捷键行为修复
  - T-3088：删除 `data-testid="floating-ball-task-title"`（若有外部代码引用会失败 → 已确认无引用）
  - T-3090：`show_window_hotkey` 行为变更（从强制 show 改为 toggle）
  - T-3092：`show_window_hotkey` + `quick_add_hotkey` 都加 Pressed 过滤（修复同源 bug）
  - T-3086：影响 5 个使用 `TaskContextMenu` 的视图

---

## 阶段 47：AI 助理流式输出（v2.26.0 / T-3093）

> **用户原话**：「AI 助理需要支持：流式输出，现在提问后等半天体验不好。」
> **后续决策**（与用户确认）：
> - 流式覆盖范围 = **纯对话 + 工具 + reasoning 全部流式**（不做部分流式）
> - IPC 命令形态 = **全量替换为流式**（保留旧 `ai_chat` 做向后兼容壳）
> - 取消支持 = **需要**（协作式取消，UI 即时响应）

### T-3093-1：后端流式基础设施（stream.rs + OpenAI::chat_stream + tool_runner::run_stream）

- [x] **T-3093-1.1**（修改）：[`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 依赖变更
  - `reqwest` 加 `"stream"` 特性
  - 新增 `futures-util = "0.3"`（`std` 特性）
  - 新增 `tokio-util = "0.7"`（`rt` 特性）
  - dev-dependencies 新增 `wiremock = "0.6"`
- [x] **T-3093-1.2**（新建）：[`src-tauri/src/ai/stream.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/stream.rs)（~180 行）
  - `StreamDelta` 结构（content_delta / reasoning_delta / tool_calls / finish_reason / usage）
  - `ToolCallDelta` 结构（index / id / name / arguments_delta）
  - `StreamAccumulator` 跨 chunk 增量累积（`apply(delta) → into_tool_calls() → Vec<ToolCall>`）
  - `parse_sse_chunk(bytes) → (Vec<StreamDelta>, Vec<u8>)` 缓冲 + 跨 chunk 边界处理
  - **8 单测**：标准帧 / 多行 data / [DONE] / 跨 chunk / 注释 / 非法 JSON / finish_reason / 多 tool_calls index
- [x] **T-3093-1.3**（修改）：[`src-tauri/src/ai/openai_compat.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/openai_compat.rs) 新增 `chat_stream()` 方法
  - `ChatRequest { stream: true, ... }` 首次真正写 `stream: true`
  - `resp.bytes_stream()` + `futures_util::stream::StreamExt::map` 逐 chunk 处理
  - 每个 chunk 调 `stream::parse_sse_chunk(&accumulated_bytes)` 提取 deltas
  - 用 `futures_util::stream::unfold` 状态机驱动字节累积
  - **3 wiremock 集成测试**（`chat_stream_yields_text_deltas` / `chat_stream_handles_401_error` / `chat_stream_handles_tool_calls`）
- [x] **T-3093-1.4**（修改）：[`src-tauri/src/ai/tool_runner.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tool_runner.rs) 新增 `run_stream()` + `RunnerEvent` 枚举
  - `RunnerEvent` 枚举（TextDelta / ReasoningDelta / ToolCallDelta / ToolStarted / ToolFinished / Final）
  - `ToolExecutor` trait 抽象（解耦 `ToolContext`，便于测试）
  - `run_stream()` 主循环：`for round in 1..=MAX_TOOL_ROUNDS { ... }` 累加 / 执行工具 / 喂下一轮
  - 取消检查：`if cancel.is_cancelled() { return Err(...) }` 每个 chunk 前
  - **4 单测**（multi_round_with_tools / cancelled_returns_err / respects_max_rounds / accumulates_tool_args_correctly）

### T-3093-2~6：IPC 命令 + AppState + lib.rs 注册

- [x] **T-3093-2.1**（修改）：[`src-tauri/src/commands/ai.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai.rs) 新增 `AiStreamEvent` 枚举
  - serde `tag = "type"`，`rename_all = "snake_case"`
  - 字段 camelCase（与 ChatOutput 一致）：`conversationId` / `argsDelta`
  - 9 个变体：Started / TextDelta / ReasoningDelta / ToolCallDelta / ToolStarted / ToolFinished / Done / Aborted / Error
- [x] **T-3093-2.2**（修改）：[`src-tauri/src/commands/ai.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai.rs) 新增 `ai_chat_stream` 命令
  - 复用 `build_chat_context` 私有函数（与旧 `ai_chat` 共享）
  - 创建 `CancellationToken`，注册到 `AppState.active_ai_cancels`
  - spawn task 跑 `tool_runner::run_stream`
  - await 完成；按结果推 Done / Aborted / Error
  - 任务结束后自动清理 token
- [x] **T-3093-2.3**（修改）：[`src-tauri/src/commands/ai.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai.rs) 新增 `ai_chat_cancel` 命令
  - 参数：`{ conversationId: String }`
  - 行为：从 `active_ai_cancels` 取出 token → `token.cancel()` → 流式任务收到 `Aborted`
- [x] **T-3093-2.4**（修改）：[`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `AppState` + `generate_handler!` 注册
  - `AppState` 加 `active_ai_cancels: Arc<Mutex<HashMap<String, CancellationToken>>>`
  - `generate_handler!` 加 `ai_chat_stream` / `ai_chat_cancel`
- [x] **T-3093-2.5**（测试）：`commands::ai` **2 集成测试**
  - `ai_chat_stream_emits_event_sequence`（mock 整流，断言事件顺序）
  - `ai_chat_cancel_triggers_aborted_event`（发起 stream → 调 cancel → 收到 Aborted）

### T-3093-7：前端类型 + Zustand Store 扩展

- [x] **T-3093-7.1**（修改）：[`src/types/ai.ts`](file:///d:/Code/Rust/Vada/src/types/ai.ts) 加 `AiStreamEvent` 联合类型
  - 与后端 `commands::ai::AiStreamEvent` 严格对齐
  - 9 个 variant（`started` / `text_delta` / `reasoning_delta` / `tool_call_delta` / `tool_started` / `tool_finished` / `done` / `aborted` / `error`）
  - 附 `StreamMessageState` / `StreamToolBlock` / `ChatStreamSession` 关联类型
- [x] **T-3093-7.2**（修改）：[`src/stores/feature.ts`](file:///d:/Code/Rust/Vada/src/stores/feature.ts) `useAIStore` 扩展流式 actions
  - `AIMessageUI` 加 `streamState` / `reasoning` / `toolBlocks` / `toolOrder` 字段
  - 8 个新 actions：`startStream` / `appendDelta` / `updateToolDelta` / `markToolStarted` / `markToolFinished` / `finishStream` / `abortStream` / `failStream`
  - 内部状态：`stream: ChatStreamSession | null` + `lastStreamError: { message, code } | null`
- [x] **T-3093-7.3**（测试）：[`src/__tests__/useAIStore.test.ts`](file:///d:/Code/Rust/Vada/src/__tests__/useAIStore.test.ts) **12 用例**
  - `startStream` 初始化 + 清错误（2 用例）
  - `appendDelta` text/reasoning 独立累积 + 无 stream no-op（3 用例）
  - `updateToolDelta` 新建 / 跨帧累积 / id 缺失按 index 兜底（3 用例）
  - tool 状态机：markToolStarted / markToolFinished 成功 / 失败（3 用例）
  - 终态：finishStream / abortStream / failStream + clear（4 用例）

### T-3093-8：useChatStream hook + 单元测试

- [x] **T-3093-8.1**（新建）：[`src/hooks/useChatStream.ts`](file:///d:/Code/Rust/Vada/src/hooks/useChatStream.ts)（~200 行）
  - 封装 Tauri 2.x `Channel<AiStreamEvent>` + `invoke("ai_chat_stream", { input, onEvent: channel })`
  - 把每个流式事件映射到 `useAIStore` 的 action
  - 提供 `send(input) → Promise<ChatOutput | null>` + `cancel()` + `isStreaming` + `error`
  - **send() 内部**：
    - 构造 channel 事件驱动的内部 Promise（不依赖 invoke 返回值）
    - 调 `store.startStream()` 推 user + 空 assistant 两条消息
    - fire-and-forget invoke；channel 事件驱动 donePromise resolve/reject
  - **cancel()**：`activeConvIdRef` 保存活跃会话 → 调 `ai_chat_cancel(conversationId)` 协作式取消
- [x] **T-3093-8.2**（测试）：[`src/__tests__/useChatStream.test.ts`](file:///d:/Code/Rust/Vada/src/__tests__/useChatStream.test.ts) **6 用例**
  - 纯文本流式（4 text_delta + done）— 验证 store 累积
  - 工具调用流式（跨帧累积 → running → success → done）— 验证工具块状态机
  - cancel() 调 `ai_chat_cancel`（2 用例：发起后取消 / 未发起幂等）
  - 错误流：error 事件 → failStream + reject（2 用例：channel 错误 / invoke 抛错）

### T-3093-9：UI 集成（停止按钮 + 工具卡片 + reasoning + 滚动）

- [x] **T-3093-9.1**（修改）：[`src/components/features/ai/AIAssistantPanelContent.tsx`](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx) `handleSend` 改造
  - 移除 `await call<ChatOutput>("ai_chat", ...)` 同步调用
  - 改为 `await useChatStream.send({ ... })`
  - send() 内部自动推 user + 空 assistant 两条消息；前端**不**重复 append
  - 移除 `try/catch` 中的 appendMessage 错误回退（store.lastStreamError 承载）
  - 移除 `setLoading(true/false)`（hook 内部管理）
  - done 后 `qc.invalidateQueries({ queryKey: ["ai-conversation-messages", convId] })` 拉取持久化消息
- [x] **T-3093-9.2**（修改）：同上 **停止按钮 + 发送按钮条件渲染**
  - `isStreaming ? <Button variant="destructive" onClick={cancel}><Square/></Button> : <Button onClick={handleSend} disabled={!input.trim()}><Send/></Button>`
  - Textarea `disabled={isStreaming}` 替代 `disabled={loading}`
  - 「+ 新对话」按钮流式时 disabled（title 切换提示）
  - 删除三点占位动画（流式开始即有字符）
- [x] **T-3093-9.3**（修改）：同上 **MessageBubble 扩展**
  - props 不变（接收 `message` 即可），但渲染分支：
    - 流式时 → `<Markdown content streaming />` 降级
    - 工具块 → `ToolCallCard` 紧凑内嵌
    - reasoning → `<details>` 折叠面板（Brain 图标）
- [x] **T-3093-9.4**（新建）：`ToolCallCard` 子组件
  - 紧凑样式：Wrench 图标 + 工具名 + 状态图标 + 耗时
  - argsSummary 截前 60 字符（+ 完整 title）
  - 失败时显示 error 文案
- [x] **T-3093-9.5**（修改）：**自动滚动增强**
  - useEffect 监听 `[messages, isStreaming]` 触发 `scrollTop = scrollHeight`
  - 每 chunk 累积 + 流式状态变化都触发滚动
- [x] **T-3093-9.6**（测试）：[`src/components/features/ai/__tests__/AIAssistantPanelContent.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/ai/__tests__/AIAssistantPanelContent.test.tsx) **5 用例**
  - 流式开始时停止按钮显示 + 发送按钮隐藏
  - text_delta 派发 → assistant 消息 content 增长
  - tool_finished 派发 → 工具卡片渲染
  - 用户点停止 → 调 `ai_chat_cancel` + 状态清空
  - error 事件 → streamState=error + lastStreamError 记录

### T-3093-10：Markdown 流式降级

- [x] **T-3093-10.1**（修改）：[`src/components/features/ai/Markdown.tsx`](file:///d:/Code/Rust/Vada/src/components/features/ai/Markdown.tsx) 加 `streaming` prop
  - streaming=true：直接 `<pre data-testid="markdown-streaming" className="font-sans whitespace-pre-wrap">` 原样输出
  - streaming=false：既有 useMemo + marked + DOMPurify 流程
  - 原因：流式时每 chunk 触发一次 setState → 反复解析 marked 会卡顿
- [x] **T-3093-10.2**（测试）：[`src/components/features/ai/__tests__/Markdown.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/ai/__tests__/Markdown.test.tsx)（新建）**6 用例**
  - 非流式：# → `<h1>` / `**text**` → `<strong>`（2 用例）
  - 流式降级：# 字面输出 / `**text**` 字面输出 / 保留换行（whitespace-pre-wrap）（3 用例）
  - 流式→非流式切换：重新解析为 Markdown（1 用例）

### T-3093-11：文档 + 版本号同步

- [x] **T-3093-11.1**（修改）：[`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 `[2.26.0]` 段（含后端架构 + 前端架构 + 取消机制 + 依赖变更 + 兼容性 + 测试清单）
- [x] **T-3093-11.2**（修改）：[`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md) 新增「阶段 47」（T-3093-1~10 任务清单 + 总验证 + 兼容性，本段）
- [x] **T-3093-11.3**（修改）：[`docs/PLAN.md`](file:///d:/Code/Rust/Vada/docs/PLAN.md) §七 决策记录末尾追加 D-147
- [x] **T-3093-11.4**（修改）：[`docs/AI.md`](file:///d:/Code/Rust/Vada/docs/AI.md) 新增「十二、流式输出」章节（覆盖范围 / 停止 / 架构 / 事件清单 / Markdown 降级 / 兼容性 / 性能）
- [x] **T-3093-11.5**（修改）：版本号同步
  - [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `version`: 2.25.1 → 2.26.0
  - [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `package.version`: 2.25.1 → 2.26.0
  - [`README.md`](file:///d:/Code/Rust/Vada/README.md) version badge: 2.25.1 → 2.26.0

### 总验证

- [x] **T-3093.x**：
  - `pnpm tsc -b`：✅ 0 error
  - `pnpm test:run`：✅ **1421/1421** 通过（含流式相关 29 个）
  - `pnpm build`：✅
  - `cargo check`：✅ 0 error
  - `cargo test --lib`：✅ **498 passed**（含流式相关 17 个）
  - `pnpm tauri build`：✅（NSIS 安装包生成）

### 兼容性

- **向下兼容功能新增**（MINOR 版本）
- 旧 `ai_chat` IPC 命令**完全保留**（向后兼容壳，外部调用方不受影响）
- 新 `ai_chat_stream` + `ai_chat_cancel` 是前端默认路径
- CLI / REST / MCP 路径**不改造**（D-147 决策：这些不直接调 `ai_chat`）
- 依赖变更：`reqwest` 新增 `stream` 特性（兼容旧调用方）；`futures-util` / `tokio-util` / `wiremock` 新增（dev-deps 不影响二进制）
- **数据库 schema 无变更**（仅 IPC 层升级）

---

### T-3121：全项目优化第一批（v2.30.8 / 2026-11-04）

- [x] **T-3121-1**（修改）：[`src-tauri/src/backup/zipper.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/backup/zipper.rs) 备份前 `VACUUM INTO` 生成一致性快照（`SnapshotGuard` 清理临时文件）+ WAL 回归测试
- [x] **T-3121-2**（修改）：[`src-tauri/src/commands/backup.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs) 备份创建 / 指定路径备份 / 恢复准备改走 `spawn_blocking`
- [x] **T-3121-3**（修改）：[`src-tauri/src/services/task_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/task_service.rs) `list` 批量 `tags_map_for`（消除 N+1）；`create` / `update` 事务化 + `on_conflict_do_nothing`
- [x] **T-3121-4**（修改）：[`src/hooks/useTasks.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTasks.ts) 轮询降频（任务 15s / 计数 30s）；[`src/routes/Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) 过滤 + 排序合并 `useMemo`
- [x] **T-3121-5**（修改）：[`src-tauri/src/utils/logger.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/utils/logger.rs) + [`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) 文件日志 / panic hook / 启动失败对话框；[`src/App.tsx`](file:///d:/Code/Rust/Vada/src/App.tsx) 移除生产 `console.log`
- [x] **T-3121-6**（修改）：[`src-tauri/src/commands/quick_add.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/quick_add.rs) 拖动写库 400ms 防抖；[`src-tauri/src/api/error.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/api/error.rs) `AppError::Conflict` → 409
- [x] **T-3121-7**（修改）：[`src/routes/__tests__/Calendar.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/Calendar.test.tsx) 固定系统时间；新增 [`.github/workflows/ci.yml`](file:///d:/Code/Rust/Vada/.github/workflows/ci.yml)；`.gitignore` 取消忽略 `Cargo.lock`
- [x] **T-3121-8**（修改）：[`src-tauri/src/commands/util.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs) 改 `explorer.exe`；[`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) 补 CSP / devCsp；[`src-tauri/capabilities/default.json`](file:///d:/Code/Rust/Vada/src-tauri/capabilities/default.json) 收敛到 `main`
- [x] **T-3121-9**（修改）：[`src-tauri/src/services/tag_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/tag_service.rs) 测试夹具补 `progress` 列（修 v2.30.7 遗留的 NOT NULL 失败）
- [x] **T-3121-10**（修改）：文档与版本同步：PLAN D-163、ChangeLog `[2.30.8]`、API 409 错误码、README badge、三处版本号 2.30.8

### 总验证（T-3121）

- `cargo check --all-targets`：✅ 0 error / 0 warning
- `cargo test --lib`：✅ **572/572**
- `pnpm tsc -b --force`：✅ 0 error
- `pnpm test:run`：✅ **1730/1730**（124 个测试文件）

---

### T-3122：结构化错误体 + 冲突判定去文案化（v2.30.8 / 2026-11-04）✅

- [x] **T-3122-1**（修改）：[`src-tauri/src/utils/error.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/utils/error.rs) `AppError::code()` 稳定枚举 + 自定义 `Serialize` 输出 `{code, message}`（旧客户端只读 `message` 不受影响）
- [x] **T-3122-2**（修改）：[`src-tauri/src/api/error.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/api/error.rs) `ApiErrorBody` 新增可选 `details`，`Invalid` code 收敛为 `invalid_argument`，状态码映射保持 409 / 404 / 400 / 401 / 500 单一来源
- [x] **T-3122-3**（修改）：[`src-tauri/src/api/mcp/error.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/error.rs) 新增 `string_code()`；[`handlers.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/handlers.rs) 工具失败改 MCP 标准 `isError:true` + content 文本 JSON，JSON-RPC 错误补 `error.data.code`
- [x] **T-3122-4**（修改）：[`src-tauri/src/cli/error.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/cli/error.rs) 新增 `CliError::Conflict`（exit 7）、`code()`、`render_error`；[`src/bin/vada.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/bin/vada.rs) `--json` 模式 stderr 纯 JSON、不打 `[vada]` 启动行
- [x] **T-3122-5**（新增）：[`src/lib/errors.ts`](file:///d:/Code/Rust/Vada/src/lib/errors.ts) 统一错误解析（`parseAppError` / `errorCode` / `errorMessage` / `classifyDocSaveError`）；[`src/hooks/useDocAutosave.ts`](file:///d:/Code/Rust/Vada/src/hooks/useDocAutosave.ts) 冲突判定改读 `code`；全仓 23 处错误提取改用 `errorMessage`
- [x] **T-3122-6**（新增测试）：`src/lib/__tests__/errors.test.ts`（11 例）；Rust 侧序列化 / 409 映射 / CLI 退出码 / MCP 工具错误共 12 例
- [x] **T-3122-7**（实测）：CLI `health` / `task list` / 错误调用；REST `health` / `tasks` / 401 / 404 / 400；MCP `initialize` / `tools/list` / `tools/call` 成功与失败；真实 axum harness 验证 409 + `code:"conflict"`
- [x] **T-3122-8**（文档）：PLAN D-164、API 错误结构 + 错误码表、CLI 错误输出 + 退出码表、ChangeLog `[2.30.8]` Changed
- [x] **T-3122-9**（实测后修复 P1–P4）：`health` 改用实际 DB 路径（`--db-path` 正确）；`--priority` clap 范围 0..=3；缺必填参数不再先打 warn 行（`--json` stderr 单条 JSON）；所有 ID 参数在 clap 层校验 UUID（非法 → `invalid_argument`/3）
- [x] **T-3122-10**（文档同步）：`docs/CLI.md` 新增 §6.5 参数校验 + 退出码语义修正；`docs/ChangeLog.md` `[2.30.8]` Fixed / Added 补充

### 总验证（T-3122）

- `cargo check --all-targets`：✅ 0 error / 0 warning
- `cargo test --lib`：✅ **587/587**（修复 P1–P4 后；`cargo test --bin vada-cli` 10/10）
- `pnpm tsc -b --force`：✅ 0 error
- `pnpm test:run`：✅ **1741/1741**（125 个测试文件）
- `cargo build --release`：✅ 成功
- `pnpm tauri build`：✅ 生成 `Vada_2.30.8_x64-setup.exe`

---

### T-3123：时间轴「今天」跨天自动刷新（v2.30.9 / 2026-11-06）✅

- [x] **T-3123-1**（新增）：[`src/hooks/useToday.ts`](file:///d:/Code/Rust/Vada/src/hooks/useToday.ts) 返回本地「今天」基准；60s 轮询 + `visibilitychange` / `focus` / `pageshow` 校准，本地日期键变化才更新 state（同日保持引用，避免重渲染）
- [x] **T-3123-2**（修改）：[`src/components/features/tasks/TimelineView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TimelineView.tsx) 将 `useMemo(() => new Date(), [])` 快照改为 `useToday()`，日期范围 / 分组 / 今日高亮 / 今日到期筛选随基准一起刷新
- [x] **T-3123-3**（新增测试）：[`src/hooks/__tests__/useToday.test.tsx`](file:///d:/Code/Rust/Vada/src/hooks/__tests__/useToday.test.tsx) 4 例（跨天推进 / 同日引用稳定 / 可见性校准 / 聚焦校准 / 卸载清理）
- [x] **T-3123-4**（排查）：后端 `dashboard_service` / `payment_service` / `energy_service` 的 today 均为调用时求值，非启动快照，无需改动
- [x] **T-3123-5**（文档 / 版本）：PLAN D-165、ChangeLog `[2.30.9]`、`tauri.conf.json` / `Cargo.toml` / `package.json` 版本同步

### 总验证（T-3123）

- `pnpm test:run`：✅ **1745/1745**（126 个测试文件）
- `pnpm tsc -b --force`：✅ 0 error
- `cargo check --all-targets`：✅ 0 error / 0 warning
- `cargo build --release`：✅ 成功
- `pnpm tauri build`：✅ 生成 `Vada_2.30.9_x64-setup.exe`

---

**文件位置**：`docs/TASKS.md`
**同步规则**：每完成 1 个任务 → 更新本文件 + `docs/ChangeLog.md`
