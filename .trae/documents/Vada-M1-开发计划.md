# Vada 项目开发计划（V1.0）

> 本计划基于 `docs/需求文档.md` 与 `docs/Reference/OneTask UI.png` 整理
> 当前轮次：M1（基础设施 + 项目管理） + M1.5（AI 接入骨架）
> 总周期：9 周（M1~M4），本轮实现 M1 + M1.5

---

## 〇、状态快照（本轮开始前 · 2026-07-07）

> 上一会话已落地大量脚手架与 M1 主线，本会话继续完成**收尾 + M1.5 入口**。

### ✅ 已完成

**后端（Rust / Tauri 2.x）**
- [x] Tauri 2.x + rusqlite + r2d2 + reqwest 等依赖
- [x] 9 张核心表 schema + 迁移系统（`src-tauri/migrations/0001_init.sql`）
- [x] DTO 模型（project / task / tag / settings / common）
- [x] 业务服务：project / task / tag / settings / dashboard
- [x] IPC 命令：project_* / task_* / tag_* / settings_* / dashboard_stats / ai_*
- [x] AI 模块：openai_compat + placeholders + prompts + 系统提示
- [x] 路径解析 + 设置 bootstrap

**前端（React 18 + TS + Vite）**
- [x] Tailwind v3 + CSS 变量主题（深色默认 + 浅色备用）
- [x] shadcn 风格基础组件（Button / Card / Dialog / Tabs / Progress / Badge / Input / Textarea / Select / Switch / Checkbox / Popover / Dropdown / ScrollArea / Separator / Label）
- [x] 三栏布局：AppShell / PrimaryNav / SecondaryPanel / AIAssistantPanel / TopBar
- [x] Zustand：ui（主题/侧栏折叠）+ feature（任务视图/项目选中/AI 消息）
- [x] TanStack Query 数据层：useProjects / useTasks / useTags / useSettings / useDashboard
- [x] 路由：/、/tasks、/projects、/projects/:id
- [x] 页面：Dashboard（4 卡片 + 项目总览 + 今日待办 + 最近动态）、Tasks、Projects、ProjectDetail（基本信息+任务 Tab）
- [x] 组件：ProjectFormDialog、TaskFormDialog、TaskItem、TaskInputBar、TasksSecondaryPanel、ProjectsSecondaryPanel、Empty

### ⏳ 本会话待完成（M1 收尾 + M1.5 入口）

1. **缺失页面**：Calendar / Library / Review 占位页（App.tsx 已引用，文件不存在，需补齐避免构建失败）
2. **AI 助理侧栏内容**：`AIAssistantPanelContent` 组件（消息列表 + 输入栏 + 发送）
3. **设置页**：`Settings.tsx`（数据目录、AI 配置、主题、主色、通知）
4. **构建验证**：`pnpm tauri build` 验证 + 修复编译错误
5. **更新文档**：`docs/ChangeLog.md`（中文，Keep a Changelog 风格）

### 📦 范围之外（留给后续 M2~M4）

- 任务台：看板 / 日历 / 表格视图、子任务、依赖、重复
- 专注计时、能量记录、附件上传
- 合同与收款管理、复盘（日/周/月/年）、报告生成
- AI 风险扫描、自然语言查询、模板编辑器
- 自动备份、定时调度、桌面通知

---

## 〇·A、本会话执行计划（详细步骤）

### 任务 1：补齐占位路由（避免构建失败）

**目标**：让 `pnpm tauri build` / `pnpm tsc -b` 通过，添加 `App.tsx` 已引用的 3 个文件。

**文件**：
- 新建 [Calendar.tsx](file:///d:/Code/Rust/Vada/src/routes/Calendar.tsx)
- 新建 [Library.tsx](file:///d:/Code/Rust/Vada/src/routes/Library.tsx)
- 新建 [Review.tsx](file:///d:/Code/Rust/Vada/src/routes/Review.tsx)

**内容**：每个页面 = `TopBar(title="…")` + 一个空状态卡片（图标 + "即将上线 · 计划于 M2/M3 实现"）。复用 `Empty` 组件（[Empty.tsx](file:///d:/Code/Rust/Vada/src/components/features/common/Empty.tsx)）保证视觉一致。

### 任务 2：实现 AI 助理侧栏内容

**目标**：[App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx#L11) 已 import `AIAssistantPanelContent`，需要补齐该组件。

**新建文件**：
- [AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)

**依赖状态**：使用 [feature.ts](file:///d:/Code/Rust/Vada/src/stores/feature.ts) 中已有的 `useAIStore`（messages / loading / appendMessage / setLoading / clear）。

**内容**：
- 顶部：欢迎条 + 「清空对话」按钮
- 中部：消息列表（user 右对齐主色气泡，assistant 左对齐卡片气泡，含加载态三圆点）
- 底部：输入栏（Textarea + 发送按钮），`Enter` 发送、`Shift+Enter` 换行
- 调用 `ai_chat` 命令（[commands/ai.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/ai.rs)）
- 隐私模式 / 未配置 AI 时：显示「请前往设置页配置 AI」提示
- 错误处理：try/catch，将后端错误 `toString()` 显示

### 任务 3：实现设置页

**目标**：[App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx#L10) 引用 `Settings.tsx`，需新建。

**新建文件**：
- [Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx)

**节区**（从上到下）：
1. **数据目录**：当前路径（只读）、「打开文件夹」按钮（调 `settings_open_data_dir`）、「修改路径」输入 + 保存
2. **AI 配置**：
   - 供应商列表（cards）：名称 / base_url / model / 启用 / 「设为激活」 / 「删除」
   - 新增供应商表单（折叠）：name / base_url / api_key / model
   - 「测试连接」按钮（调 `ai_test_connection`）
   - 「AI 隐私模式」开关（启用时所有云端调用返回错误提示）
3. **主题与外观**：
   - 主题：浅色 / 深色 / 跟随系统（Switch Group）
   - 主色：4 个预设色块（蓝紫 #5B5BD6 / 橙黄 #F59E0B / 薄荷绿 #10B981 / 珊瑚红 #F87171）+ 自定义 hex
4. **通知与提醒**：桌面通知开关
5. **占位符说明卡片**：折叠面板，列出 M4 周报支持的占位符（调 `ai_placeholders_list`）

**依赖**：[useSettings](file:///d:/Code/Rust/Vada/src/hooks/useSettings.ts) + [types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) + [ui store](file:///d:/Code/Rust/Vada/src/stores/ui.ts) 的 `setTheme`。

### 任务 4：构建验证

1. 运行 `pnpm install` 确保依赖
2. `pnpm tsc -b` 检查 TS 错误
3. `cd src-tauri && cargo check` 检查 Rust 编译
4. `pnpm tauri build`（Release），目标产物 NSIS `.exe`
5. 修复发现的任何编译错误

### 任务 5：编写 ChangeLog

**新建**：[docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)

**风格**：中文 + Keep a Changelog 1.0.0 结构
**版本**：v0.1.0（首版）
**内容**：本会话完成的 5 个任务 + 前一会话已落地的内容（统一汇总）

---

## 一、项目背景与定位

- **名称**：Vada（瓦达），取自北欧/斯拉夫语"了解"
- **形态**：Tauri 2.x 桌面应用（Windows 优先），本地优先
- **目标用户**：绿色建筑 / 海绵城市领域独立工程师
- **护城河**：项目档案 + 任务 + AI 助理三位一体，本地优先

参考软件风格：
- **OneTask**：三栏布局（窄导航 + 二级面板 + 主内容 + AI 侧栏）、深色主题、浅色主题可切换、蓝紫 `#5B5BD6` + 橙黄点缀
- **项目工作台**：本地模式仪表盘、聚合卡片、周报/进度看板

---

## 二、总体里程碑（9 周）

| 里程碑 | 周次 | 内容                                                              | 状态      |
| --- | -- | --------------------------------------------------------------- | ------- |
| M0  | W0 | 需求文档、UI 参考、计划（已完成）                                            | ✅ 今日   |
| M1  | W1 | Tauri 骨架 + SQLite + 三栏 UI + 项目与任务 CRUD + 工作台基础              | ⏳ 本轮   |
| M1.5 | W2 | AI 客户端（OpenAI 兼容）、设置页 AI 配置、提示词模板、AI 入口按钮                 | ⏳ 本轮   |
| M2  | W3-W4 | 任务台：列表/看板/日历视图、专注计时、能量记录、附件管理                          | 待后续     |
| M3  | W5-W6 | 合同与收款管理、复盘（日/周/月/年）、报告生成                                  | 待后续     |
| M4  | W7-W8 | AI 监督/查询/周报生成、自动备份、通知、定时调度、Polish                        | 待后续     |
| M5  | W9 | 打包、安装器、性能优化、Bug 修复、文档收尾                                   | 待后续     |

---

## 三、本轮实施（M1 + M1.5）

### 3.1 范围

#### M1 基础设施
1. 初始化 Tauri 2.x + React 18 + TypeScript + Vite 项目
2. 引入 Tailwind CSS v4 + shadcn/ui + Radix UI 基础组件
3. 搭建三栏布局（窄导航 60px / 二级面板 240px / 主内容 flex-1 / AI 侧栏 320px 可折叠）
4. 深色主题、浅色主题可切换 + 蓝紫主色 `#5B5BD6` + 橙黄 `#F59E0B` 点缀
5. React Router v6 配置（/、/tasks、/projects、/projects/:id、/calendar、/library、/review、/ai、/settings）
6. Zustand 全局状态 + TanStack Query 数据层
7. SQLite 数据库（rusqlite + tauri-plugin-sql）+ 迁移系统
8. 实现核心表 schema：projects、tasks、tags、settings、attachments、payment_nodes、focus_sessions、reports、reviews
9. 业务命令（IPC）：
   - 项目：create / update / archive / delete / list / get
   - 任务：create / update / complete / delete / list / move（项目间）
   - 标签：create / list / attach
   - 设置：get / update（含 data_dir、AI 配置、主题）
10. 工作台（首页）四个数据卡片 + 项目总览 + 今日待办 + 最近动态
11. 任务台基础：列表视图、按项目分组、收件箱、添加任务输入框
12. 项目列表 + 项目详情（基本信息 tab）
13. 跨平台窗口能力（最小化/最大化/关闭/拖拽）
14. 打包配置：`tauri build` → NSIS

#### M1.5 AI 接入骨架
1. Rust `reqwest` + tokio 实现 OpenAI 兼容 HTTP 客户端
2. AI 命令：`ai_chat`（流式/非流式）、`ai_test_connection`
3. 设置页 AI 配置（base_url / api_key / model / 隐私模式开关）
4. 提示词模板占位符替换引擎
5. AI 助理侧栏 UI：消息列表、输入框、发送按钮
6. 占位符说明卡片（用于后续 M4 周报生成）

### 3.2 目录结构

```
vada/
├── src-tauri/                     # Rust 后端
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   ├── db/
│   │   │   ├── mod.rs
│   │   │   ├── pool.rs
│   │   │   ├── migrations/
│   │   │   │   ├── 0001_init.sql
│   │   │   │   └── mod.rs
│   │   │   └── models/
│   │   │       ├── project.rs
│   │   │       ├── task.rs
│   │   │       ├── tag.rs
│   │   │       ├── settings.rs
│   │   │       └── common.rs
│   │   ├── commands/
│   │   │   ├── mod.rs
│   │   │   ├── project.rs
│   │   │   ├── task.rs
│   │   │   ├── tag.rs
│   │   │   ├── settings.rs
│   │   │   ├── dashboard.rs
│   │   │   └── ai.rs
│   │   ├── services/
│   │   │   ├── mod.rs
│   │   │   ├── project_service.rs
│   │   │   ├── task_service.rs
│   │   │   ├── tag_service.rs
│   │   │   ├── settings_service.rs
│   │   │   └── dashboard_service.rs
│   │   ├── ai/
│   │   │   ├── mod.rs
│   │   │   ├── openai_compat.rs
│   │   │   ├── prompts.rs
│   │   │   └── placeholders.rs
│   │   ├── scheduler/
│   │   │   └── mod.rs
│   │   └── utils/
│   │       ├── error.rs
│   │       └── id.rs
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── build.rs
│   ├── capabilities/
│   │   └── default.json
│   └── icons/
├── src/                           # React 前端
│   ├── main.tsx
│   ├── App.tsx
│   ├── routes/
│   │   ├── Dashboard.tsx
│   │   ├── Tasks.tsx
│   │   ├── Projects.tsx
│   │   ├── ProjectDetail.tsx
│   │   ├── Calendar.tsx          # 占位
│   │   ├── Library.tsx           # 占位
│   │   ├── Review.tsx            # 占位
│   │   ├── AIAssistant.tsx
│   │   └── Settings.tsx
│   ├── components/
│   │   ├── ui/                   # shadcn/ui
│   │   │   ├── button.tsx
│   │   │   ├── input.tsx
│   │   │   ├── dialog.tsx
│   │   │   ├── card.tsx
│   │   │   ├── select.tsx
│   │   │   ├── tabs.tsx
│   │   │   ├── progress.tsx
│   │   │   ├── badge.tsx
│   │   │   ├── switch.tsx
│   │   │   ├── textarea.tsx
│   │   │   ├── label.tsx
│   │   │   └── scroll-area.tsx
│   │   ├── layout/
│   │   │   ├── AppShell.tsx
│   │   │   ├── PrimaryNav.tsx     # 60px
│   │   │   ├── SecondaryPanel.tsx # 240px
│   │   │   ├── AIAssistantPanel.tsx # 320px
│   │   │   └── TopBar.tsx
│   │   └── features/
│   │       ├── projects/
│   │       │   ├── ProjectCard.tsx
│   │       │   ├── ProjectList.tsx
│   │       │   ├── ProjectFormDialog.tsx
│   │       │   └── ProjectOverview.tsx
│   │       ├── tasks/
│   │       │   ├── TaskInput.tsx
│   │       │   ├── TaskItem.tsx
│   │       │   ├── TaskList.tsx
│   │       │   └── TaskFormDialog.tsx
│   │       ├── dashboard/
│   │       │   ├── DashboardCards.tsx
│   │       │   ├── TodayTodo.tsx
│   │       │   ├── ProjectSummary.tsx
│   │       │   └── RecentActivity.tsx
│   │       ├── ai/
│   │       │   ├── AIChat.tsx
│   │       │   ├── AIMessage.tsx
│   │       │   └── AIInputBar.tsx
│   │       └── settings/
│   │           ├── DataDirSection.tsx
│   │           ├── AISection.tsx
│   │           ├── ThemeSection.tsx
│   │           └── GeneralSection.tsx
│   ├── stores/
│   │   ├── ui.ts                 # 主题、面板折叠、AI 侧栏
│   │   └── settings.ts
│   ├── hooks/
│   │   ├── useProjects.ts
│   │   ├── useTasks.ts
│   │   ├── useTags.ts
│   │   ├── useSettings.ts
│   │   └── useDashboard.ts
│   ├── lib/
│   │   ├── tauri.ts              # invoke 包装
│   │   ├── format.ts             # 日期、金额格式化
│   │   └── cn.ts                 # className 合并
│   ├── types/
│   │   ├── project.ts
│   │   ├── task.ts
│   │   ├── tag.ts
│   │   └── settings.ts
│   └── styles/
│       └── globals.css           # Tailwind + 主题变量
├── docs/                          # 已有
├── .trae/                         # 已有
├── README.md
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.ts
├── postcss.config.js
├── components.json                # shadcn 配置
└── .gitignore
```

### 3.3 数据模型（本轮落库）

> 完整 schema 见 `docs/需求文档.md` 第 8 章，本轮创建核心 9 张表。
> ORM 选择：因 rusqlite + 手写 SQL + serde 反射在小型 Tauri 项目中更可控，**不引入 Drizzle**，避免 Node 端 ORM 与 Rust 端重复定义。
> ID 策略：TEXT UUID（v4）
> 时间策略：ISO-8601 字符串（Tauri IPC 友好）

需要创建：
1. `projects` — 项目主表（含 folder_path、phase、type 等）
2. `tasks` — 任务表（强绑 project_id，inbox 标志）
3. `tags` — 标签表（scope: task/project，color hex）
4. `task_tags` — 任务-标签多对多
5. `payment_nodes` — 收款节点
6. `attachments` — 附件元数据
7. `focus_sessions` — 专注记录
8. `reports` — 报告元数据
9. `reviews` — 复盘记录
10. `settings` — 单例 JSON

### 3.4 关键 UI 规范

- **三栏**：参考 OneTask，深色背景 `#1f1f23` 主区域、`#16161a` 侧栏、卡片 `#2a2a30`
- **主色**：`#5B5BD6`（蓝紫）；强调 `#F59E0B`（橙黄）
- **优先级色**：P0 红 `#F87171`、P1 橙 `#F59E0B`、P2 蓝 `#5B5BD6`、P3 灰
- **状态色**：进行中绿 `#10B981`、逾期红 `#F87171`、已完成灰
- **任务卡片左侧色条**：用 4px 宽色条标识优先级
- **字体**：Inter（系统无衬线）；数据用等宽 `JetBrains Mono`
- **圆角**：8px（卡片）/ 6px（按钮）
- **阴影**：`0 1px 3px rgba(0,0,0,0.4)`

### 3.5 实现步骤（顺序执行）

#### 步骤 1：项目脚手架
- 在 `d:\Code\Rust\Vada` 下初始化：
  - `pnpm create tauri-app@latest`（Vada，React + TypeScript）
  - 调整 `package.json`、安装依赖
- 安装核心依赖：
  - 前端：react-router-dom、zustand、@tanstack/react-query、tailwindcss、@tailwindcss/vite、class-variance-authority、clsx、tailwind-merge、lucide-react、@radix-ui/*（dialog/select/tabs/popover/dropdown-menu/switch/slot/scroll-area/separator/tooltip）
  - 后端：rusqlite、r2d2、r2d2_sqlite、serde、serde_json、uuid、time、chrono、reqwest、tokio、anyhow、thiserror、tracing、tracing-subscriber、tauri-plugin-sql、tauri-plugin-dialog、tauri-plugin-fs、tauri-plugin-notification、tauri-plugin-store
- 配置 `tauri.conf.json`：productName、identifier `com.vada.app`、bundle targets `["nsis"]`
- 配置 Vite：`chunkSizeWarningLimit: 700`、手动 chunk 拆分

#### 步骤 2：主题与基础组件
- `tailwind.config.ts` + `globals.css`：定义 CSS 变量（`--background`、`--foreground`、`--primary`、`--accent` 等），深色优先
- 安装 shadcn 基础组件（手动 copy shadcn 源文件到 `src/components/ui/`）
- `lib/utils.ts` `cn` 函数
- `TopBar` 组件

#### 步骤 3：布局骨架
- `AppShell` 布局容器（CSS Grid 三栏）
- `PrimaryNav`（60px 宽，logo + 8 个图标 + 头像）
- `SecondaryPanel`（240px 宽，根据路由切换内容：工作台无 / 任务台视图列表 / 项目分组列表 / AI 无）
- `AIAssistantPanel`（320px，可折叠，按钮存于 TopBar）
- `react-router-dom` 配置所有路由
- Zustand `useUIStore` 管理：theme、aiPanelOpen、secondaryPanelOpen

#### 步骤 4：数据库与迁移
- `src-tauri/src/db/pool.rs`：r2d2 连接池 + 启动时初始化
- `migrations/0001_init.sql`：9 张表 DDL（含索引：tasks.project_id、tasks.due_date、tasks.status）
- `migrations/mod.rs`：迁移版本表 + 执行器
- `db/models/`：DTO（用 serde Deserialize/Serialize）
- `utils/id.rs`：UUID 生成
- `utils/error.rs`：AppError 统一类型，转 Tauri 命令 Result

#### 步骤 5：业务命令（IPC）
- 每个模块：
  - `services/`：业务逻辑，接收 DTO，调用 SQL，返回 DTO
  - `commands/`：薄包装 `#[tauri::command]`，参数校验、错误转换
- 列表：projects / tasks / tags / dashboard / settings / ai
- 全部在 `lib.rs` 中 `.invoke_handler` 注册

#### 步骤 6：前端数据层
- `lib/tauri.ts`：封装 `invoke` + 类型化
- `hooks/`：基于 `@tanstack/react-query` 的查询/变更 hooks
- `stores/settings.ts`：当前 AI 配置、主题等本地状态

#### 步骤 7：工作台
- 4 个数据卡片（进行中项目、今日待办、逾期任务、本周周报）—— 周报卡显示"尚未生成"
- 项目总览卡片列表
- 今日待办列表（最多 8 条）
- 最近动态（task_events 或从 tasks.updated_at 取最近 10 条）
- 顶部 QuickStatsBar

#### 步骤 8：任务台
- 顶部 `TaskInput`：回车创建，必填项目
- 二级面板视图：今天 / 收件箱 / 本周 / 全部 + 标签区
- 主区：按项目分组的任务列表
- 任务项：复选框 + 标题 + 截止时间 + 优先级色条 + 标签
- 任务操作：完成、编辑（双击）、删除、移动项目
- 任务详情 Dialog：编辑全部字段

#### 步骤 9：项目管理
- 项目列表：卡片网格 / 列表
- 新建/编辑项目 Dialog：基本信息字段
- 项目详情：顶部信息 + Tab（基本信息 / 任务 / 合同 / 复盘 / 备注）
  - 本轮实现：基本信息 + 任务
  - 合同、复盘 tab 留占位（"即将上线"）
- 归档 / 取消归档 / 删除

#### 步骤 10：AI 接入
- Rust 端：
  - `ai/openai_compat.rs`：构造 `chat/completions` 请求，支持 stream=false
  - `ai/prompts.rs`：提示词常量（系统提示 + 占位符说明）
  - `ai/placeholders.rs`：占位符替换引擎
  - `commands/ai.rs`：`ai_chat(messages) -> String`、`ai_test_connection() -> Result`
  - 请求超时 60s，错误日志用 `tracing`
- 前端：
  - 设置页 AI 配置表单：provider name / base_url / api_key / model / 隐私模式
  - 测试连接按钮
  - AI 助理侧栏：消息列表、输入框、发送
  - 系统提示：作为 Vada 助理自我介绍

#### 步骤 11：设置页
- 数据目录：显示当前路径，修改 + 打开文件夹按钮
- AI 配置（步骤 10）
- 主题：浅色 / 深色 / 跟随系统
- 主色：颜色选择器（默认 `#5B5BD6`）
- 通知开关

#### 步骤 12：构建验证
- `pnpm tauri build`（Release 模式）
- 修复编译错误
- 检查 NSIS 安装包生成
- 启动应用，手动冒烟测试：新建项目 → 新建任务 → 完成任务 → 切换主题 → AI 测试连接

### 3.6 关键技术决策

| 议题        | 决策                       | 理由                          |
| --------- | ------------------------ | --------------------------- |
| ORM       | 手写 SQL + rusqlite        | 避免 Drizzle 重复定义，迁移可控         |
| UUID      | uuid crate v4            | 标准化、与前端一致                   |
| 时间        | ISO-8601 字符串             | IPC 友好、无时区问题                |
| 状态管理      | Zustand + TanStack Query | UI 状态用 Zustand，服务器状态用 Query |
| 路由        | React Router v6          | 生态成熟                        |
| 样式        | Tailwind v4 + shadcn/ui  | 与 OneTask 视觉风格契合            |
| 状态        | Tauri Command（invoke）   | 简单直接，避免 Event 总线复杂度         |
| AI 客户端    | reqwest + serde_json     | 兼容 OpenAI 协议的云端模型           |
| AI 流式     | 本轮先实现非流式                 | 简化首版，后续升级                  |
| 拖拽        | HTML5 原生（应用窗口级）          | 与 OneTask 风格一致              |

### 3.7 文件与目录约定

- **Rust 命名**：snake_case，模块扁平
- **TS 命名**：camelCase 变量、PascalCase 组件
- **IPC 命令命名**：`{module}_{action}`，如 `project_create`
- **错误处理**：业务错误用 `AppError` enum，前端 toString 展示
- **日志**：`tracing` info/warn/error，文件落盘（首轮仅 stderr）
- **Git**：`.gitignore` 包含 `node_modules/`、`src-tauri/target/`、`dist/`、`.env*`

### 3.8 验证步骤（本轮结束前必做）

1. `pnpm tauri dev` 启动开发模式，UI 渲染正确
2. 工作台显示空状态四卡片
3. 创建项目"测试项目A" → 出现在工作台与项目页
4. 创建任务"测试任务1" → 出现在项目任务列表与今日待办
5. 勾选任务为已完成 → 计数变化
6. 编辑项目 → 持久化
7. 切换主题 → 立即生效
8. AI 配置中填入 base_url + api_key + model → 测试连接返回成功
9. 在 AI 侧栏发送"你好" → 收到非空回复
10. `pnpm tauri build` 成功生成 NSIS 安装包
11. 启动安装后的应用 → 数据库在 `D:\VadaData\vada.db` 自动创建
12. 编写 `docs/ChangeLog.md` 记录本轮完成项

### 3.9 假设与限制

- **假设**：开发机已安装 Rust ≥ 1.78、Node ≥ 20、pnpm ≥ 9、Visual Studio Build Tools 2022 (C++ workload)
- **假设**：默认数据目录 `D:\VadaData` 可写
- **假设**：AI Provider 由用户自配（首版不内置）
- **限制**：本轮不实现附件复制、专注计时、复盘、报告生成（留给 M2-M4）
- **限制**：日历、资料库、复盘三个页面只占位
- **限制**：AI 仅做对话 + 占位符引擎；风险扫描/周报生成留 M4

### 3.10 风险与回退

| 风险                  | 应对                            |
| ------------------- | ----------------------------- |
| pnpm install 网络失败   | 重试 / 换 npm / 改用国内镜像           |
| Tauri 编译 OOM       | 关闭并行 `CARGO_BUILD_JOBS=2`     |
| rusqlite 迁移跨平台     | 仅用 ANSI SQL，跨 Windows 测试     |
| shadcn 组件版本不兼容     | 锁定具体版本（Radix UI ^1.0.0）     |
| AI 私有部署 base_url 错误 | 提供测试连接命令 + 详细错误返回           |

---

## 四、本轮交付清单

完成后将获得：

- [x] 可运行的 Vada 桌面应用（开发模式 + Release 安装包）
- [x] 三栏布局（深色 + 蓝紫主色）
- [x] 工作台（4 卡片 + 项目总览 + 今日待办 + 最近动态）
- [x] 任务台（添加 / 列表 / 完成 / 编辑 / 删除 / 移动项目）
- [x] 项目管理（CRUD + 归档 + 项目详情 + 项目任务列表）
- [x] 设置页（数据目录、AI 配置、主题、主色）
- [x] AI 助理（云端 OpenAI 兼容，对话 + 测试连接）
- [x] 9 张数据表 + 迁移系统
- [x] `docs/ChangeLog.md` 本轮记录（中文）

---

## 五、下一步（M2 预告，待 M1 验收后启动）

- 任务台：看板视图、日历视图、子任务、依赖
- 专注计时：番茄钟、自由计时、能量自评
- 附件管理：拖拽上传、物理复制到项目目录
- 资料库：跨项目搜索

---

**计划版本**：v1.0（M1+M1.5）
**编制日期**：2026-07-07
**预计工时**：M1 约 2-3 个会话 + M1.5 约 1-2 个会话
