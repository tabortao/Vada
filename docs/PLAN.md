# Vada 项目总计划（PLAN.md）

> 项目主计划。所有决策、里程碑进度、状态均记录于此。
> 本文件是单一信息源（SSOT），与 `docs/TASKS.md`（任务清单）、`docs/ChangeLog.md`（变更日志）配合使用。
>
> 制定日期：2026-07-07
> 上次更新：2026-12-25（v2.42.1：项目备忘录倒序展示修复，见 D-183；2026-12-23：通知弹窗不抢焦点 + 任务台项目选择支持搜索，见 D-182；2026-12-16：报告中心 UI 重构见 D-181、复盘中心 UI 重构见 D-180）

---

## 一、项目定位

- **名称**：Vada（瓦达），北欧/斯拉夫语"了解"
- **形态**：Tauri 2.x 桌面应用，Windows 优先，本地优先
- **用户**：所有独立工程师与知识工作者（咨询师、律师、自由职业者、个人开发者、独立设计师、独立顾问、学者等）
- **护城河**：项目档案 + 任务 + AI 助理三位一体，本地优先

详细需求：[需求文档.md](./需求文档.md)
参考 UI：[Reference/OneTask UI.png](./Reference/OneTask%20UI.png)、[Reference/项目工作台.png](./Reference/项目工作台.png)

---

## 二、里程碑（9 周）

| 里程碑  | 周期        | 主题                                | 进度  | 状态     |
| ---- | --------- | --------------------------------- | --- | ------ |
| M0   | W0        | 需求 / 计划 / 文档                       | 100% | ✅ 完成   |
| M1   | W1        | 基础设施 + 项目管理（CRUD + 工作台）             | 100% | ✅ 完成   |
| M1.5 | W2        | AI 接入骨架（OpenAI 兼容 + 助理面板）            | 100% | ✅ 完成   |
| M2   | W3-W4     | 任务台增强：视图 / 排序 / 筛选 / 专注 / 能量 / 附件    | 100% | ✅ 全部完成 |
| M3   | W5-W6     | 合同 / 收款 / 复盘 / 报告 / 资料库              | 100% | ✅ 全部完成（M3-A+B+C+D v1.1.0 / v1.2.0） |
| M4   | W7-W8     | AI 深度集成 / 备份 / 通知 / 调度               | 7%  | 🟡 M4-B 一键备份完成（T-1004 v1.3.0）；其余待启动 |
| M5   | W9        | 打包优化 / Bug 修复 / 文档收尾                | 0%  | 📅 待启动 |
| **M6** | **W10**  | **RESTful API 接入（Axum 0.7 + Bearer Token）** | **100%** | **✅ 全部完成（v2.9.0）** |
| **M-AI-Enhance** | **W11** | **AI 助理增强：工具调用 + 灵魂 + 记忆 + 技能 + 多对话** | **100%** | **✅ 全部完成（v2.11.0，T-3001~T-3006）** |
| M-Enhance | — | AI 上下文 / 任务详情面板 / 工作台去二级面板 / 窄导航主题  | 100% | ✅ 全部完成（v1.2.0 内吸收） |
| T-1008 | —      | 详情面板重构 + 专注启动器 + 桌面悬浮球 + 番茄钟设置 + 附件预览/系统打开 | 100% | ✅ 完成（v1.4.0） |
| T-1009 | —      | 详情面板悬浮球接管 + 暂停 / 恢复 + 附件重命名 + identifier 修复 | 100% | ✅ 完成（v1.5.0） |
| **M-ContextMenu** | **—** | **任务右键菜单 4 项增强（学习滴答清单桌面端设计）** | **100%** | **✅ 全部完成（v2.14.0，T-3050~T-3056）** |

**总体进度**：M0+M1+M1.5+M2+M3+M-Enhance+M4-B (T-1004)+T-1008+T-1009+M6 (RESTful API)+M-AI-Enhance+M-MCP+M-ContextMenu 完成（**60/60 任务**），**项目完成度约 100%**。

---

## 三、M2 详细计划（W3-W4）：任务台增强

### 3.1 范围

#### A. 任务视图扩展（M2-A）
- A1. 排序逻辑封装 ✅ **已完成**（v0.2.0，`lib/sort.ts`）
- A2. 筛选逻辑封装 ✅ **已完成**（v0.2.0，`lib/filter.ts`）
- A3. 看板视图：按状态分列（待办 / 进行中 / 已完成）✅ **已完成**（v0.4.0，T-103）
- A4. 日历视图：按截止日期在月历上分布 ✅ **已完成**（v0.4.0，T-104）
- A5. 视图切换器（列表 / 看板 / 日历）✅ **已完成**（v0.4.0，T-105）

#### B. 专注计时（M2-B）
- B1. 后端：focus_sessions 表 + SeaORM async + 4 IPC 命令 ✅ **已完成**（v0.7.0，T-201）
- B2. 前端：番茄钟组件（25 分钟倒计时）✅ **已完成**（v0.7.0，T-202）
- B3. 自由计时：开始 / 结束 ✅ **已完成**（v0.7.0，T-203）
- B4. 关联任务：完成时自动写入 focus_sessions ✅ **已完成**（v0.7.0，T-201）
- B5. 专注统计：本日本周总时长 ✅ **已完成**（v0.7.0，T-204）

#### C. 能量记录（M2-C）
- C1. 后端：energy_records 表 + SeaORM async + 4 IPC 命令 ✅ **已完成**（v0.7.0，T-303）
- C2. 前端：能量自评 1-10 滑块 ✅ **已完成**（v0.7.0，T-301）
- C3. 能量曲线图（14 天柱状条）✅ **已完成**（v0.7.0，T-302）

#### D. 附件管理（M2-D）
- D1. 后端：attachments 表 + SeaORM async + 3 IPC 命令 ✅ **已完成**（v0.8.0，T-401）
- D2. 物理复制到项目子目录 ✅ **已完成**（v0.8.0，T-401）
- D3. 拖拽上传 ✅ **已完成**（v0.8.0，T-402）
- D4. 附件列表 / 预览 ✅ **已完成**（v0.8.0，T-403）
- D5. 删除附件 ✅ **已完成**（v0.8.0，T-404）

### 3.2 M2 验收标准

- ✅ 任务可按多种维度排序、筛选
- ✅ 看板视图流畅切换
- ✅ 番茄钟可启动 / 暂停 / 结束
- ✅ 能量自评可保存、可视化
- ✅ 附件可拖拽上传、打开、删除
- ✅ 单元测试覆盖率 ≥ 60%
- ✅ `pnpm tauri build` 成功生成 NSIS
- ✅ 现有 M1 / M1.5 功能无回归

### 3.3 文件结构目标

```
src/lib/                          # 纯函数层（重点可测）
├── format.ts                     # ✅ 日期/金额格式化
├── filter.ts                     # ✅ 任务筛选
├── sort.ts                       # ✅ 任务排序
├── focus.ts                      # M2-B 专注时长计算
├── energy.ts                     # M2-C 能量统计
└── __tests__/
    ├── format.test.ts            # ✅
    ├── filter.test.ts            # ✅
    └── sort.test.ts              # ✅

src/components/features/
├── focus/                        # M2-B 新增
│   ├── PomodoroTimer.tsx
│   ├── TimerControls.tsx
│   └── useFocusSession.ts
├── kanban/                       # M2-A 新增
│   ├── KanbanView.tsx
│   ├── KanbanColumn.tsx
│   └── KanbanCard.tsx
├── calendar/                     # M2-A 新增
│   ├── CalendarView.tsx
│   └── MonthGrid.tsx
└── attachments/                  # M2-D 新增
    ├── AttachmentList.tsx
    ├── AttachmentUpload.tsx
    └── useAttachments.ts

src-tauri/src/commands/
├── focus.rs                      # M2-B
├── attachment.rs                 # M2-D
└── review.rs                     # M2-C
```

### 3.4 测试策略

- **纯函数**（filter / sort / format）：100% 覆盖
- **UI 组件**：用 @testing-library/react 测渲染与交互
- **Tauri 命令**：集成测试，使用 in-memory SQLite
- **E2E**（可选）：Playwright 测关键流程

---

## 四、M3 详细计划（W5-W6）：合同 / 收款 / 复盘 / 报告

### 4.1 范围

#### A. 合同与收款（M3-A）
- A1. 后端：payment_nodes 表已存在，添加 CRUD 命令
- A2. 项目详情 Tab「合同与收款」启用
  - 合同信息：编号、金额、签订日期、付款方式
  - 收款节点列表：节点名、应收金额、应收日期、实收金额、实收日期、状态
  - 自动计算：累计已收、剩余应收、收款率
  - 逾期未收：红色高亮
- A3. 收款提醒：到期未收的节点在工作台卡片 + 弹窗提示

#### B. 复盘中心（M3-B）
- B1. 日复盘：每日完成清单 + 专注总时长 + 能量值 + 心情标签
- B2. 周复盘：完成率 + 专注分类 + 能量曲线 + AI 周总结
- B3. 月复盘：项目对比 + 收款汇总 + AI 月报告
- B4. 年复盘：完成率排名 + 全年总览
- B5. 复盘对比：任意两周/两月/两年的对比

#### C. 报告生成（M3-C）
- C1. 周报 / 月报 / 年报模板编辑
- C2. 模板占位符自动补全提示
- C3. AI 润色（已有 ai_chat 命令，调用润色）
- C4. 保存为 Markdown + 导出 Word（可选 docx-rs 库）
- C5. 自动调度：每周一 08:00、每月 1 日 09:00 生成

#### D. 资料库（M3-D）
- D1. 全局搜索：跨项目、任务、附件
- D2. 项目内资料按子目录组织
- D3. 标签系统：跨项目标签筛选

### 4.2 M3 验收标准

- ✅ 合同与收款 Tab 完整可用
- ✅ 复盘日/周/月/年页面可查看、可编辑
- ✅ 周报自动生成并存入项目文件夹
- ✅ 全局搜索响应 < 500ms
- ✅ 测试覆盖率 ≥ 60%

### 4.3 文件结构目标

```
src/routes/
├── Review.tsx                    # M3-B 启用（替换占位）
└── Reports.tsx                   # M3-C 新增

src/components/features/
├── contracts/                    # M3-A 新增
│   ├── ContractSection.tsx
│   ├── PaymentNodeList.tsx
│   └── PaymentNodeDialog.tsx
├── review/                       # M3-B 新增
│   ├── DailyReview.tsx
│   ├── WeeklyReview.tsx
│   ├── MonthlyReview.tsx
│   └── YearlyReview.tsx
├── reports/                      # M3-C 新增
│   ├── ReportEditor.tsx
│   ├── ReportPreview.tsx
│   └── PlaceholderPicker.tsx
└── library/                      # M3-D 新增
    ├── GlobalSearch.tsx
    └── LibraryTree.tsx

src-tauri/src/commands/
├── payment.rs                    # M3-A
├── review.rs                     # M3-B
├── report.rs                     # M3-C
└── search.rs                     # M3-D
```

---

## 五、M4 详细计划（W7-W8）：AI 深度集成 / 备份 / 通知 / 调度

### 5.1 范围

#### A. AI 深度集成（M4-A）
- A1. 风险扫描：定时 + 手动触发，扫描逾期 / 即将到期 / 高优先级无进展
- A2. 任务监督：AI 根据优先级 + 能量值给出今日建议
- A3. 自然语言查询："海绵城市项目本周完成了哪些任务？"
- A4. AI 周报生成：基于已完成数据 + 模板 + AI 润色
- A5. AI 风险提醒弹窗

#### B. 自动备份（M4-B）
- B1. 一键备份：数据库 + 存档根目录打包 ZIP（zip-rs 库）
- B2. 自动备份：每日 / 每周定时
- B3. 恢复：选择 ZIP 包还原
- B4. 与 OneDrive / 坚果云同步盘协同

#### C. 通知与调度（M4-C）
- C1. 桌面通知：任务到期 / 逾期 / 复盘提醒
- C2. 定时任务：tokio interval + cron 表达式
- C3. 启动时调度 bootstrap

#### D. 本地模型支持（M4-D，可选）
- D1. Ollama 适配（OpenAI 兼容协议）
- D2. LM Studio 适配

### 5.2 M4 验收标准

- ✅ AI 风险扫描每日自动运行
- ✅ 一键备份生成带时间戳 ZIP
- ✅ 桌面通知在到期前 N 小时推送
- ✅ 周报 / 月报自动调度生成

### 5.3 文件结构目标

```
src/components/features/
├── ai/
│   ├── RiskScanPanel.tsx         # M4-A
│   ├── NaturalLanguageQuery.tsx  # M4-A
│   └── ReportGenerator.tsx       # M4-A
└── backup/                       # M4-B 新增
    ├── BackupPanel.tsx
    └── BackupSchedule.tsx

src-tauri/src/
├── ai/
│   ├── risk_scanner.rs           # M4-A
│   ├── nl_query.rs               # M4-A
│   └── ollama.rs                 # M4-D
├── backup/
│   ├── mod.rs
│   └── zipper.rs
├── scheduler/
│   ├── mod.rs
│   └── jobs.rs
└── commands/
    ├── backup.rs
    └── notification.rs
```

---

## 六、M5 详细计划（W9）：打包优化 / Bug 修复 / 文档收尾

### 6.1 范围

- 性能优化：LTO = fat、opt-level = 3、strip = true
- 体积优化：移除未使用依赖、tree-shaking
- Bug 修复：本轮累积的 issue
- 文档收尾：用户手册、API 文档
- 启动器 / 安装包图标优化
- 启动性能：数据库预热、字体预加载

### 6.2 M5 验收标准

- ✅ NSIS 安装包 < 30MB
- ✅ 冷启动 < 3s
- ✅ 主界面操作无明显卡顿
- ✅ 完整用户手册

---

## 七、决策记录

### D-001：使用手写 SQL（不引入 ORM）— **已废止，见 D-009**
- **日期**：2026-07-07
- **废止日期**：2026-07-08
- **原理由**：小型 Tauri 项目，ORM 反而增加双重定义负担
- **废止原因**：迁移到多表关联（合同收款、复盘、AI 风扫）后，手写 SQL 维护成本激增
- **替代方案**：D-009

### D-009：采用 SeaORM 替换手写 SQL
- **日期**：2026-07-08
- **选型**：SeaORM（Rust + SQLite 异步 ORM）
  - 内置迁移系统（`sea-orm-migration`），与现有 `migrations.rs` 兼容
  - 异步 API 兼容 Tauri 2.x 的 `tokio` 运行时
  - ActiveModel 模式 ergonomic
  - 与 `sea-orm-cli` 配合可自动生成 Entity
- **影响**：
  - 新增依赖：`sea-orm = "1"`，`sea-orm-migration = "1"`，`async-trait`
  - 重写 `db/mod.rs`：用 `DatabaseConnection` 替换 `DbPool`
  - 为每张表生成 Entity（projects / tasks / tags / task_tags / payment_nodes / attachments / focus_sessions / reports / reviews / settings）
  - 重写所有 `services/*.rs` 用 SeaORM API
  - 保留 `commands/*.rs` 入口（仅替换内部 service 调用）
  - 前端无影响（仍走 tauri::command 访问）
- **迁移策略**：T-009 拆分为 T-009a 骨架 → T-009b projects → T-009c tasks → T-009d 其它，每步 cargo test 验证
- **理由**：项目复杂度提升（合同收款 / 复盘 / AI 风扫 涉及多表 JOIN），ORM 收益 > 引入成本

### D-002：状态管理分层
- **UI 状态**：Zustand
- **服务端状态**：TanStack Query
- **理由**：单一职责，避免 Zustand 既管 UI 又管数据

### D-003：AI 客户端只用 reqwest
- **理由**：OpenAI 协议简单，引入 SDK 反而重
- **影响**：自维护 `openai_compat.rs`，后续如需多 provider 再重构

### D-004：测试框架选择
- **前端**：vitest + @testing-library/react
- **后端**：cargo test（内置）
- **理由**：vitest 与 Vite 集成最自然，速度快

### D-005：M2 起实施测试先行
- **日期**：2026-07-07
- **理由**：CLAUDE.md 原则 3
- **影响**：所有新增代码先写测试；M1 阶段为遗留代码补测试

### D-006：M2 拆分为 A/B/C/D 四个并行子阶段
- **理由**：四个领域（视图 / 专注 / 能量 / 附件）互相独立可并行
- **影响**：TASKS.md 按子阶段编号（T-1xx / T-2xx / T-3xx / T-4xx）

### D-071：本地文件/目录打开改用后端命令，绕开 plugin-shell scope 限制
- **日期**：2026-07-08
- **问题**：Tauri 2.x 的 `plugin-shell.open()` 默认 scope 仅允许 http/https/mailto 等 URL 协议，本地文件路径被静默拒绝（不抛错也不执行，仅"无反应"）
- **影响范围**：附件双击打开、设置「打开数据目录」、备份「打开备份目录」
- **方案**：新增后端 IPC 命令 `util_open(path)`，用原生进程打开（Windows `cmd /c start` / macOS `open` / Linux `xdg-open`）
- **理由**：本地文件/目录打开是桌面应用刚需，plugin-shell 的 URL 协议 scope 不适合此场景

### D-072：放开 asset protocol scope 到 `**`
- **日期**：2026-07-08
- **问题**：`convertFileSrc()` 走 asset protocol，默认 scope 限制在标准目录；项目附件路径由用户在设置中任意指定，无法穷举
- **方案**：`tauri.conf.json` 配置 `app.security.assetProtocol.{enable:true, scope:["**"]}` + `Cargo.toml` tauri feature 添加 `protocol-asset`
- **注意**：字段名是 `enable`（不是 `enabled`），否则报 "unknown field" 编译错误；同时必须启用 `protocol-asset` feature，否则报 "tauri 依赖 features 不匹配"
- **风险**：asset protocol 借此可访问任意文件 — 对本地优先桌面应用是合理取舍

### D-073：悬浮球 state 同步采用"推送为主 + 拉取兜底"双通道
- **日期**：2026-07-08
- **问题**：`FloatingBall` 只靠 emit/listen；emit 早于子窗口 listen 注册时事件丢失导致"等待中"卡住
- **方案**：推送（`sendFloatingBallState`）保持实时性；子窗口 `invoke("focus_stats")` on mount 主动拉取兜底；`useFocusStats.refetchInterval` 30s → 5s 第三兜底
- **最长同步延迟**：最差 5s 内必然同步

### D-077：任务状态图标化（标准 lucide 图标 + 状态配色）
- **日期**：2026-07-09
- **理由**：用户反映任务状态不清晰（待办/进行中/已取消 视觉上无差别）。每行 TaskItem 加彩色状态 Badge（中文 + lucide 图标），一行内与优先级色条 + 截止日期构成三位一体信息密度
- **影响**：`TASK_STATUS_LABELS` / `TASK_STATUS_COLORS` / `TASK_STATUS_ICONS` 三套视觉元数据新增到 `lib/format.ts`

### D-118：报告 Markdown 预览改用 marked + DOMPurify（v2.5.1 / T-1032）
- **日期**：2026-07-11
- **问题**：`ReportPreview` 之前只把 Markdown 文本原样展示在 `<pre>` 里，**所有 `#` / `##` / `-` / `**` 都以字面字符显示**，没有真正渲染
- **选型**：
  - `marked` (≈30KB minified)：成熟、社区维护良好、零依赖；输出 HTML 字符串
  - `dompurify` (≈20KB minified)：XSS 清洗必备；用户报告内容虽然是自产，但模板内的占位符 / 任务标题可能含特殊字符
- **不用 `react-markdown`**：依赖多、bundle 体积翻倍；本场景只需简单渲染 + 已有 Tailwind 的 `prose` 类可承担排版
- **影响**：`ReportPreview.tsx` 用 `marked.parse(content)` → `DOMPurify.sanitize(html)` → `dangerouslySetInnerHTML` 注入；包大小增长约 50KB（gzip 后 ≈20KB），可接受

### D-078：项目内已完成按 completed_at 月份折叠
- **日期**：2026-07-09
- **理由**：项目内任务的传统"全部已完成折叠为一个区"不便于复盘。月份分组让用户看到"什么时候集中完成了任务"
- **影响**：ProjectDetail 任务 Tab 新增 ProjectTaskList / DoneMonthGroup 子组件

### D-119：引入 tauri-plugin-global-shortcut + tauri-plugin-clipboard-manager（v2.7.0 / T-1100）
- **日期**：2026-07-17
- **理由**：快捷录入功能需系统级快捷键 + 读取剪贴板；Tauri 官方 plugin 是最直接方案，无需自实现 Win32 API
- **影响**：
  - 新增 2 个 Rust 依赖（`tauri-plugin-global-shortcut = "2"` + `tauri-plugin-clipboard-manager = "2"`）
  - 新增 2 个 JS 依赖（`@tauri-apps/plugin-global-shortcut` + `@tauri-apps/plugin-clipboard-manager`）
  - `lib.rs` 注册 plugin + 启动时根据 `settings.quick_add_hotkey` 调 `on_shortcut`
  - 与现有 Tauri 2 插件风格一致（dialog / fs / notification / store / shell）

### D-120：Settings.quick_add_hotkey 字段为 Option<String>，None = 禁用（v2.7.0 / T-1100）
- **日期**：2026-07-17
- **理由**：用 `None` 显式表示「用户主动禁用」，与「未配置」区分开；serde 默认值 `"Alt+F"` 保证老用户升级无破坏
- **影响**：
  - `db/models/settings.rs` 新增 `quick_add_hotkey: Option<String>` + `quick_add_popup_position: Option<(f64, f64)>`
  - `Settings` UI 提供「启用开关」（null ↔ "Alt+F"）+ 「录制」按钮（任意 keydown → 字符串）
  - 后端启动时检查 `is_none()` → 不注册快捷键

### D-121：AI 解析失败回退到「原文作为标题」（v2.7.0 / T-1100）

- **日期**：2026-07-17
- **理由**：快捷录入的核心场景是「快速记录」，AI 不可用（provider 未配置 / 网络问题 / JSON 解析失败）不应阻塞主流程
- **影响**：
  - `QuickAddWindow.tsx::parseWithAi` 异常分支 → `setTitle(text)` + toast 提示
  - `commands/ai_extract.rs` 失败时 `AppError::Ai` 携带原文，前端可决定降级
  - 用户体验：「快捷录入永远不会失败」—— 哪怕 AI 完全不可用，也能成功创建任务

### D-122：任务右键菜单 4 项增强的 handler 下沉策略（v2.14.0 / T-3050）

- **日期**：2026-07-24
- **场景**：右键菜单新增「提醒 / 优先级 / 标签 / 开始专注」4 个子菜单（学习滴答清单桌面端任务右键菜单）
- **策略**：4 个新 callback 全部下沉到叶子节点（TaskItem / KanbanCard），不放在 TaskContextMenu
- **理由**：
  1. TaskContextMenu 保持「纯 UI 组件」原则，便于单测（不依赖 useUpdateTask / useFocus / useTags）
  2. 避免 prop drilling 父组件（Tasks.tsx / ProjectDetail.tsx 传 30+ 行 handler）
  3. 叶子节点（TaskItem / KanbanCard）已经持有 task 引用，update 调用更直接
  4. 关注点分离：UI 渲染 vs 业务逻辑解耦
- **替代方案（否决）**：handler 在父组件统一管理 → prop 链路过长 + 单元测试复杂 + 父组件改动面扩大
- **影响**：
  - `TaskContextMenu.tsx` 新增 4 个可选 callback props（`onSetReminder` / `onSetPriority` / `onSetTags` / `onStartFocus`）
  - `TaskItem.tsx` / `KanbanCard.tsx` 内部实现 handler + 调用 `useUpdateTask` / `useTaskActions`
  - `KanbanCard` 从 `KanbanView.tsx` 拆出（617 行 → 575+263），符合 CLAUDE.md 原则 4「单文件 ≤ 500 行」
  - 列表 / 看板 / 项目 Tab / 项目详情 / 日程视图 5 个视图的右键菜单完全一致
- **未来扩展**：
  - 若新增"任务级"操作（如"分享"、"导出"），沿用本策略：handler 下沉 + TaskContextMenu props 扩展
  - `useTaskActions` hook 可继续抽取（本次只抽了 startFocus；后续可加 pin / archive / duplicate 等）

### D-123：任务提醒 + 准点提醒联动 + 项目/标签任务数量（v2.15.0 / T-3060~T-3063）

- **日期**：2026-07-25
- **场景**：用户提出 4 项新需求：
  1. 编辑任务中设置提醒时间
  2. 带有明确时间的任务 → 准点提醒（MCP / CLI / API 同步支持）
  3. 设置了提醒的任务显示闹钟图标，点击查看/修改
  4. 项目 / 标签显示任务数量
- **策略**：
  - **D-123.1 — 准点提醒联动**：`task.due_date` 存在 + 无现有 reminder → 自动创建 `remind_at = due_date` 的提醒（fail-soft）
  - **D-123.2 — 任务数量只统计 active 类**：避免被大量已完成任务淹没
  - **D-123.3 — list 接口单条 SQL**：批量查询避免 N+1
- **理由**：
  1. 准点提醒语义直观："下午 3 点的会" → "3 点提醒我"
  2. 不覆盖已有提醒：保留用户自定义灵活性
  3. fail-soft：reminder 失败不阻塞任务创建（解耦关注点）
  4. active 类任务数对用户更有意义（"还有多少事没做"）
  5. 单条 SQL 性能：100 个项目 → 1 次 GROUP BY（不是 100 次单查）
- **替代方案（否决）**：
  - 始终在 create 时强制覆盖 reminder → 用户失去自定义灵活性
  - 任务数统计包含 done → 列表被大量已完成任务淹没
  - 每个项目 / 标签 N 次单查 → 性能差
- **影响**：
  - [`task_service.rs`](../src-tauri/src/services/task_service.rs) 新增 `maybe_create_default_reminder` 私有方法
  - [`project_service.rs`](../src-tauri/src/services/project_service.rs) + [`tag_service.rs`](../src-tauri/src/services/tag_service.rs) 新增 `task_count` 批量查询
  - DTO `Project` / `Tag` 扩展 `task_count: Option<i64>` 字段
  - 前端 [`Projects.tsx`](../src/routes/Projects.tsx) / [`ProjectsSecondaryPanel.tsx`](../src/components/features/projects/ProjectsSecondaryPanel.tsx) / [`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 显示徽标
  - [`TaskItem.tsx`](../src/components/features/tasks/TaskItem.tsx) / [`KanbanCard.tsx`](../src/components/features/tasks/KanbanCard.tsx) 集成 `useReminder` + 显示闹钟图标
- **MCP / CLI / API 同步**：
  - MCP [`ai/tools/task.rs`](../src-tauri/src/ai/tools/task.rs) `create_task` 工具描述更新
  - CLI [`cli/commands/task.rs`](../src-tauri/src/cli/commands/task.rs) `--help` 文档更新
  - RESTful API：保持现有 `reminder_set` / `reminder_remove` 端点不变（v2.13.4 原则 12：CLI / API 不参与反幻觉）

### D-124：任务时间字段全面升级 + 准点提醒语义重定义 + 侧边栏任务数量（v2.16.0 / T-3066~T-3069）

- **日期**：2026-07-25
- **场景**：v2.15.0 完成 4 项需求后，用户对部分行为做了**调整与补充**：
  1. **准点提醒语义重定义**：从 `due_date` 联动改为 `started_at` 联动（"任务开始时间 = 任务中的时间"）
  2. **时间字段统一交互**：3 个时间字段（开始 / 截止 / 提醒）全部支持点击日历图标弹窗选择
  3. **提醒时间显示优化**：当天提醒仅显示时分，非当天显示日期
  4. **侧边栏任务数量**：全部任务 / 今天 / 本周 / 收件箱 / 进行中 5 个视图都显示数量
- **策略**：
  - **D-124.1 — 准点提醒源头从 due_date 改为 started_at**
    - 触发条件：`task.started_at` 存在 + 当前无 reminder → 自动创建 `remind_at = started_at`
    - 理由：用户原话"带有明确时间的任务，任务开始时间为任务中的时间"
  - **D-124.2 — DateTimePicker 组件替代 datetime-local**
    - 触发器：日历图标 + 当前值 + X 清除
    - Popover：日历网格 + 时分下拉 + 快捷按钮（现在 / 今天 9:00 / 明天 9:00）
    - 输出格式：`YYYY-MM-DDTHH:mm`（与 v2.6.13 datetime-local 行为一致）
  - **D-124.3 — 提醒时间显示**
    - 当天 → `HH:mm`（如 `08:00`）
    - 同年非今天 → `MM-DD HH:mm`（如 `07-25 08:00`）
    - 跨年 → `YYYY-MM-DD HH:mm`
  - **D-124.4 — 侧边栏 5 视图任务数量**
    - 后端 `count_by_view` 方法：5 条独立 SQL（`all` / `today` / `week` / `inbox` / `doing`）
    - 复用 v2.15.0 的 `status IN ('doing','short_term','long_term')` active 类过滤
    - 前端 5s 轮询（与项目/任务数据同频）
- **理由**：
  1. 准点提醒源头调整符合用户"任务有具体时间 = 何时开始"的心智模型
  2. 自定义 DateTimePicker 跨浏览器一致性 + 未来可扩展（时区选择）
  3. 提醒时间显示优化减少视觉噪音（当天无日期冗余）
  4. 侧边栏数量让用户对工作负载有更直观的全局感知
- **替代方案（否决）**：
  - 保持 due_date 联动 → 与用户新需求不符
  - 继续用 datetime-local → 浏览器差异大，UX 不一致
  - 1 条复杂 SQL 查 5 个视图 → 可读性差，难以单独优化
- **影响**：
  - **新增** [`src/components/ui/DateTimePicker.tsx`](../src/components/ui/DateTimePicker.tsx)（320+ 行）
  - [`TaskFormDialog.tsx`](../src/components/features/tasks/TaskFormDialog.tsx) 集成 DateTimePicker + `handleStartedAtChange` 联动逻辑
  - [`task_service.rs`](../src-tauri/src/services/task_service.rs) `maybe_create_default_reminder(due)` → `maybe_create_default_reminder(start)` + `count_by_view` 方法
  - [`lib/format.ts`](../src/lib/format.ts) `formatReminderTime` 函数
  - [`TasksSecondaryPanel.tsx`](../src/components/features/tasks/TasksSecondaryPanel.tsx) 5 视图徽标
  - [`useTasks.ts`](../src/hooks/useTasks.ts) `useTaskCounts` hook
  - 4 端同步：IPC `task_count_by_view` + REST `GET /tasks/counts` + CLI `task counts` + MCP `count_tasks`（任务工具 6→7）
- **MCP / CLI / API 同步**：
  - MCP [`ai/tools/task.rs`](../src-tauri/src/ai/tools/task.rs) `create_task` 描述：`started_at` 是准点提醒基准；新增 `count_tasks` 工具
  - CLI [`cli/commands/task.rs`](../src-tauri/src/cli/commands/task.rs) `--help`：`task create --start` 触发提醒；新增 `task counts` 子命令
  - RESTful API：新增 `GET /api/v1/tasks/counts` 端点

### D-125：侧边栏圆点精简 + 快捷录入桌面选中文本抓取 + DateTimePicker 滴答清单式快选（v2.17.0 / T-3070~T-3072）

- **日期**：2026-07-25
- **场景**：v2.16.0 任务时间/提醒改造完成后，用户提出 3 项体验优化：
  1. **侧边栏收件箱圆点冗余**：`INBOX_COLOR` 圆点与数量徽章并排显示视觉噪音 → 删除圆点
  2. **快捷录入需手动粘贴**：用户在桌面任意位置（浏览器/Word/记事本等）选中文字后按 Alt+F，需手动 Ctrl+C/V 才能填入 → 期望按下快捷键自动捕获选中文本
  3. **DateTimePicker 时间选择不够"快"**：现有仅 3 个快捷按钮 → 学习滴答清单，基于"现在时间"展示半点/整点快选；只选日期不选时间时统一默认当天 09:00
- **策略**：
  - **D-125.1 — Pull 模式抓取桌面选中文本**
    - 选择 Pull 模式（模拟 Ctrl+C + 剪贴板备份/恢复）而非 UIA，因为 Windows 没有跨应用的"获取当前选中文本"系统 API（UIA 对终端/PDF 等部分应用不生效）
    - Pull 模式兼容所有支持复制的应用，是最通用的方案
    - 关键顺序：`capture_selection` 必须在 `quick_add_show_sync` **之前**调用——一旦窗口显示会抢焦点，原应用失焦后 Ctrl+C 无法复制
    - 剪贴板备份/恢复：保护用户原剪贴板内容，恢复失败仅 log::warn，不阻塞
    - 80ms 等待：经验值，足够多数应用完成复制
    - 用 `windows = "0.62"` crate（仅 target.windows 启用）
  - **D-125.2 — DateTimePicker 滴答清单式快选**
    - 6 个半点/整点快选按钮（基于"现在时间"动态计算），grid-cols-3 紧凑布局
    - 规则：now 分钟 = 0 → 起点 = +30min；1-30 → 当前小时 :30；31-59 → 下一小时 :00
    - "快选即定"：点击快选 → 立即 onChange + 关闭弹窗（与滴答清单一致，无二次确认）
    - 保留原 3 个语义按钮（"现在" = 即时；"今天 9:00" / "明天 9:00" = 工作日开始）
  - **D-125.3 — 只选日期未选时间 → 默认 09:00**
    - 用 `hasTimeSet` state 标记用户是否显式设置时间
    - `handleConfirm` 时若 `!hasTimeSet && draft` → 统一改为当天 09:00
    - 开始/截止/提醒三个字段一致行为
    - 理由：用户没选时间 = 不在意具体时刻 = 用工作日开始（符合直觉）
- **影响文件**：
  - [`TasksSecondaryPanel.tsx`](../src/components/features/tasks/TasksSecondaryPanel.tsx) 删除 `INBOX_COLOR` 圆点 + 移除 import
  - **新增** [`utils/selection.rs`](../src-tauri/src/utils/selection.rs) — `capture_selection()` Pull 模式实现
  - [`utils/mod.rs`](../src-tauri/src/utils/mod.rs) 注册 selection 模块
  - [`Cargo.toml`](../src-tauri/Cargo.toml) 新增 `windows = "0.62"` 依赖
  - [`lib.rs`](../src-tauri/src/lib.rs) 全局快捷键 handler 改造：先抓取选中文本再 show 窗口 + 350ms 后 emit `quick-add:selection`
  - [`QuickAddWindow.tsx`](../src/routes/QuickAddWindow.tsx) listen `quick-add:selection` 事件填入 input
  - [`DateTimePicker.tsx`](../src/components/ui/DateTimePicker.tsx) 滴答清单式快选 + 只选日期默认 9:00
  - **新增** [`DateTimePicker.test.tsx`](../src/components/ui/__tests__/DateTimePicker.test.tsx) — 5 个用例
- **MCP / CLI / API 同步**：
  - 本版本无 MCP / CLI / API 改动（纯前端 + 全局快捷键 + Windows 系统调用）
  - 不涉及反幻觉原则（无时间字段相关工具变更）

### D-125.4（修订）：DateTimePicker 弹窗紧凑化（v2.17.1 / T-3073）

- **日期**：2026-07-26
- **场景**：v2.17.0 上线后用户反馈：DateTimePicker 弹窗因新增"滴答清单式快选时间"区块 + 原有"快捷按钮"区块 + 日历网格（`aspect-square` 每格 ~34px × 6 行 = 204px）导致内容总高度过大，**向下弹出时底部"清除/取消/确定"按钮被屏幕边缘遮挡**
- **策略**：纯样式紧凑化，不动逻辑（testid 全保留，测试不回归）
  - **PopoverContent 容器**：`p-3` → `p-2.5`；新增 `max-h-[85vh] overflow-y-auto` 兜底防截断
  - **日历网格（关键优化）**：日期格子 `aspect-square` → `h-6`（每格从 ~34px 降到 24px，6 行省 ~60px）；字号 `text-xs` → `text-[11px] leading-6`
  - **区块间距**：5 个 `mb-2` → `mb-1.5`（共省 10px）；星期表头/快选时间标签 `mb-1` → `mb-0.5`
  - **按钮高度收紧**：月份切换 `h-7` → `h-6`；时分下拉 `h-7` → `h-6`；快选按钮 `h-7` → `h-6`；快捷按钮 `h-6` → `h-5`；底部按钮 `h-7` → `h-6`
  - **累计省下 ~94px**（弹窗总高度从 ~480px 降到 ~386px）
- **影响文件**：
  - [`DateTimePicker.tsx`](../src/components/ui/DateTimePicker.tsx) PopoverContent 紧凑化
- **兼容性**：纯样式调整，无 API / IPC / CLI / 行为变更；所有 testid 保留

---

### D-127：MCP create_task 工具描述精简策略（v2.17.2 / T-3074）

- **日期**：2026-07-26
- **场景**：用户实测反馈在 MCP 客户端输入「创建任务：明天早上8点去跑步」时，LLM **不能正确创建任务时间**——把"明天8点"放到了 `due_date` 而非 `started_at`，导致：
  1. 任务开始时间不对（应该=明天8点，实际=创建时间）
  2. 截止时间被错误填充（应该=null，实际=明天8点）
  3. 准点提醒未建立（service 层联动 `started_at → remind_at`，因 `started_at` 为 None 不触发）
- **根因**：v2.16.0 在 [`TaskService::create`](../src-tauri/src/services/task_service.rs#L168-L170) 已实现联动，但 MCP `create_task` 工具 `description` 字段过长（~700 字），混入 v2.13.3 / v2.16.0 历史叙事 + 反幻觉兜底说明 + 联动机制说明，关键规则被淹没，LLM 读不懂或跳过
- **策略**：采用「3 条规则 + 2 个示例 + 1 段反幻觉」结构，总字数控制在 ~250 字（原 ~700 字）
  - **3 条规则**（编号列表突出，"必读"标签引起注意）：
    1. 用户说的「明确时间」→ 填 `started_at`，**不要**填 `due_date`
    2. 用户没说截止时间 → `due_date` 传 `null`（不要瞎猜）
    3. `started_at` 存在时，服务端**自动**以它作为提醒时间建准点提醒（无需 AI 设提醒）
  - **2 个示例**（覆盖"明确时间"和"相对日期"两种典型场景）：
    - 「明天早上 8 点去跑步」→ `started_at="明天T08:00:00+08:00"`, `due_date=null`
    - 「下周一开会」→ `started_at="下周一T09:00:00+08:00"`, `due_date=null`
  - **1 段反幻觉**（保留关键提示，去掉冗余叙事）：传 `started_at` 前先调 `get_current_time`，服务端会软修正异常日期
- **去掉**：
  - 所有 "v2.13.3 / v2.15.0 / v2.16.0" 历史叙事（LLM 不关心版本演进）
  - `v2.16.0 关键变更` / `v2.16.0 T-3061-fix` 这类对 LLM 无意义的标签
  - 冗长的反幻觉兜底机制叙事
- **影响文件**：
  - [`ai/tools/task.rs`](../src-tauri/src/ai/tools/task.rs#L260) — `create_task_tool()` 函数的 `description` 字段
- **CLI / API / IPC 路径**：无代码改动
  - v2.16.0 已在 [`TaskService::create`](../src-tauri/src/services/task_service.rs#L168-L170) 实现联动
  - 四个入口（MCP / CLI / API / IPC）都通过 `svc.create()` 自动获得联动行为
  - 用户原话"mcp、cli、api 对应调整"的实际含义 = 确认三者都通过 `TaskService::create` 自动联动（已确认）
- **不做**：
  - 响应中返回 `remind_at` 字段（用户未选；留作后续可选项，若未来 LLM 仍不信"服务端自动建提醒"可加）
  - CLI/API 增加显式 `--remind-at` / `remind_at` 参数（用户未选）
- **兼容性**：完全向后兼容（PATCH 版本）；仅修改 MCP 工具描述文本，无 API / IPC / CLI / 数据库 schema 变更

---

### D-128：任务软删除机制 — `deleted_at` 字段 + 垃圾桶视图（v2.18.0 / T-3075）

- **日期**：2026-07-26
- **场景**：用户原话"任务台左侧导航栏最下方增加'已完成'、'垃圾桶'……垃圾桶展示所有删除的任务，点击清除按钮可以一键清除垃圾桶中的任务"。这意味着删除操作应可恢复。
- **选项**：
  - A. 物理删除 + 新增 `trashed` 状态字段（task_statuses 字典污染）
  - B. 软删除 `deleted_at` 字段（推荐）
  - C. 单独 `trashed_tasks` 表（JOIN 复杂）
- **决策**：选 **B**（软删除 `deleted_at` 字段）
  - 改动最小：仅加 1 列 + 1 索引（[`migrations/0017_task_soft_delete.sql`](../src-tauri/migrations/0017_task_soft_delete.sql)）
  - 向后兼容：`task_delete` 改为 UPDATE，调用方代码无需修改
  - 支持恢复：`restore` 清空 `deleted_at`，任务回原视图
  - 支持永久删除：`purge` 物理 DELETE，`purge_all` 清空垃圾桶
  - 默认过滤：`list` 默认 `deleted_at IS NULL`，垃圾桶视图 `deleted=Some(true)`
- **影响范围**（多入口同步）：
  - IPC：`task_purge` / `task_restore` / `task_purge_all`
  - API：`DELETE /tasks/:id/purge` / `POST /tasks/:id/restore` / `DELETE /tasks/trash`；`GET /tasks?deleted=true`
  - CLI：`task purge <id>` / `task restore <id>` / `task empty-trash`；`task list --trash`
  - MCP：`purge_task` / `restore_task` 工具；`list_tasks` 新增 `trash` 参数；`delete_task` 描述明确"软删除可恢复"
- **`TaskViewCounts` 扩展**：新增 `completed`（status='done' 且未删除）+ `trashed`（已软删除）两个计数，原有 5 个字段保持不变
- **路由注册顺序**：API `/trash` 必须在 `/:id` 之前注册，否则会被 `:id` 路径参数捕获
- **兼容性**：MINOR 版本；向后兼容（旧调用方代码无需修改）

---

### D-129：悬浮球 hover 显示当前任务用 CSS `group-hover`（v2.18.0 / T-3075）

- **日期**：2026-07-26
- **场景**：用户原话"鼠标指到悬浮球上面，显示正在计时的是哪个任务"。
- **选项**：
  - A. JS hover state（`onMouseEnter` / `onMouseLeave` + `useState`）— 需新增 React state，有事件延迟
  - B. CSS `group-hover` 即时标签（推荐）— 无 JS state，CSS 即时切换
  - C. Tauri 原生 tooltip（`title` 属性）— 浏览器原生样式不美观，延迟 1s+
- **决策**：选 **B**（CSS `group-hover`）
  - 即时显示无延迟（CSS `:hover` 立即生效）
  - 无需新增 React state（KISS 原则）
  - 样式可控（`bg-popover` + `border` + `text-[11px]` + `whitespace-nowrap`）
  - `pointer-events-none` 避免遮挡悬浮球点击
  - `transition-opacity duration-150` 实现淡入
- **前置条件**：`state.task_title` 已由 v1.4.0 `useTaskActions.ts` focus start 时 `setTaskTitle` 推送，无需改动业务逻辑
- **影响文件**：[`FloatingBall.tsx`](../src/routes/FloatingBall.tsx) 仅新增 1 个 div（10 行 JSX）

---

### D-130：「已完成」视图仅含 `status='done'`（v2.18.0 / T-3075）

- **日期**：2026-07-26
- **场景**：用户原话"点击已完成按时间倒序、按日期分类展示已完成的任务"。"已完成"的定义需明确。
- **选项**：
  - A. 仅 `status='done'`（推荐）— 严格按"已完成"语义
  - B. `status IN ('done', 'cancelled')` — 含已取消（已取消也算"完成"了）
  - C. `completed_at IS NOT NULL` — 字段驱动（但 cancelled 不写 completed_at，会漏）
- **决策**：选 **A**（仅 `status='done'`）
  - 语义清晰：「已完成」= 用户主动标记完成
  - 「已取消」仍在原视图的折叠区显示（v1.8.0 `CompletedTaskSection variant="cancelled"`），不重复
  - `count_by_view.completed` 同样按 `status='done'` 统计，与视图一致
- **影响**：
  - `TaskFilter` 不传 `status` 时 `list` 默认返回所有未删除任务；`CompletedView` 前端再过滤一次（防御性）
  - 后端 `count_by_view.completed` 直接 `status='done' AND deleted_at IS NULL` 统计

---

### D-131：一级标签 task_count 后端聚合 + 任务 mutation 失效 `["tags"]`（v2.18.2 / T-3076）

- **日期**：2026-07-26
- **场景**：
  1. 用户原话"一级标签显示的任务数，需要包含该一级标签下所有二级标签的任务数和该一级标签的任务数总和"。当前 [`tag_service.rs::compute_active_task_counts`](../src-tauri/src/services/tag_service.rs) 注释明确"子标签独立统计自身任务数（不聚合到一级）"，与用户期望不符。
  2. 用户原话"任务设置好标签后，侧边栏分类及标签对应的任务数需要立即刷新修改"。根因：[`useTasks.ts::useUpdateTask`](../src/hooks/useTasks.ts) 的 `onSuccess` 未失效 `["tags"]` queryKey，而侧边栏标签树走的就是 `["tags"]`。
- **决策**：
  - **聚合实现位置选后端**（[`tag_service.rs`](../src-tauri/src/services/tag_service.rs)）：
    - 新增 `aggregate_root_task_counts` 方法：一级标签 `task_count` = 自身 + 所有子标签总和；二级标签保持独立值
    - 保证 IPC / RESTful API / CLI / MCP 所有调用方一致受益，避免前端单独聚合导致数据不一致
    - 性能 O(N) 一次遍历，无额外 SQL
  - **聚合范围保持 active 类语义**（doing / short_term / long_term）：
    - 不改 `compute_active_task_counts` 的 SQL，仅在其返回的 map 基础上聚合
    - 已完成/已取消任务不计入（与 v2.15.0 T-3063 语义一致）
  - **立即刷新策略**：在 8 个 task mutation 的 `onSuccess` 追加 `qc.invalidateQueries({ queryKey: ["tags"] })`
    - 涉及：`useCreateTask` / `useUpdateTask` / `useCompleteTask` / `useDeleteTask` / `useSetTaskStatus` / `useRestoreTask` / `usePurgeTask` / `usePurgeAll`
    - `useMoveTask` 不涉及标签/状态，不修改
- **备选方案（未选）**：
  - 前端聚合（在 `buildTagTree` 中累加）— 缺点：CLI/API/MCP 仍是独立计数，数据不一致
  - 改 SQL 一次 JOIN 出聚合 — 缺点：SQL 复杂度上升，调试困难
- **影响**：
  - 后端 `tag_service::list` 行为变更：一级标签 `task_count` 数字会变大（含子标签）
  - 前端无需改动逻辑，自动随 `["tags"]` 失效刷新
  - 测试库 `build_test_db` 补建 `projects` 表（解决 `tasks` 外键约束）

---

### D-132：标签层级筛选 — `TaskFilter.tag_ids` 多值字段 + 前端展开（v2.19.0 / T-3077）

- **日期**：2026-07-26
- **场景**：用户原话"点击一级标签，右侧任务需要筛选出一级标签和二级标签所有的任务"。当前 [`TaskFilter`](../src-tauri/src/db/models/task.rs) 仅支持单值 `tag_id`，无法表达"一级 + 所有二级"的 OR 关系。
- **决策**：
  - **后端新增 `tag_ids: Option<Vec<String>>`** 字段（优先于 `tag_id`）：
    - SQL：`id IN (SELECT task_id FROM task_tags WHERE tag_id IN (...))`
    - 空数组 `Some(vec![])` 视为不应用过滤（避免误伤）
    - 向后兼容：CLI `--tag-id` 与 MCP `list_tasks.tag_id` 仍走单值字段
  - **前端展开**（[`Tasks.tsx::buildFilter`](../src/routes/Tasks.tsx)）：
    - 引入 `useTagTree` 获取层级结构
    - 点击一级标签 → 展开为 `[primary_id, ...child_ids]` 一次性传 `tag_ids`
    - 点击二级标签 → 仍走单值 `[tagId]`
- **备选方案（未选）**：
  - 后端递归查询子标签 — 缺点：增加 SQL 复杂度，与"前端已知层级"重复
  - 前端发多次请求取并集 — 缺点：网络往返多，去重复杂
- **影响**：
  - RESTful API `GET /api/v1/tasks?tag_ids=t1,t2,t3` 支持逗号分隔
  - CLI / MCP 不变（继续走 `--tag-id` / `tag_id`）
  - 前端 Tasks 路由 `buildFilter` 签名新增 `tagTree: TagNode[]` 参数

### D-133：标签默认书签图标 — `node.icon` 为空时 fallback Bookmark（v2.19.0 / T-3077）

- **日期**：2026-07-26
- **场景**：用户原话"如用户未指定标签的图标，则默认使用一个书签的图标"。当前 [`TagTreeItem.tsx`](../src/components/features/tasks/TagTreeItem.tsx) 在 `node.icon` 为空时留空，视觉上标签项缺少左侧图标，与有 emoji 的标签视觉不统一。
- **决策**：
  - **`node.icon` 为空 → 渲染 `Bookmark` 图标**（lucide，`h-3 w-3 text-muted-foreground`）
  - **`node.icon` 设置 emoji → 仍走原 emoji 分支**（向后兼容）
  - 新增 `data-testid="tag-tree-default-icon-${id}"` 便于单测定位
- **备选方案（未选）**：
  - 默认色点替代图标 — 缺点：与右侧颜色圆点重复
  - 默认文件夹图标 — 缺点：与"项目"语义混淆
- **影响**：纯前端视觉变更，无后端 / API / 数据库改动

### D-134：任务右键菜单「状态 ▸」子菜单（v2.19.0 / T-3077）

- **日期**：2026-07-26
- **场景**：用户原话"右键任务，右键菜单可以设置任务的状态"。当前 [`TaskContextMenu.tsx`](../src/components/features/tasks/TaskContextMenu.tsx) 已有「优先级 ▸」「标签 ▸」「开始专注 ▸」子菜单，但缺「状态 ▸」。
- **决策**：
  - **位置**：在「优先级 ▸」与「标签 ▸」之间（参考滴答清单桌面端）
  - **选项**：来自 `useTaskStatusOptions()`（动态拉取 `task_statuses` 字典）
  - **纯 UI 原则**：`statusOptions` + `onSetStatus` props 由调用方下沉（与 v2.14.0 D-122 一致）
  - **TaskItem 接通**：引入 `useTaskStatusOptions` + `useSetTaskStatus` hooks
  - **已完成 / 已取消任务也可切换状态**（与"开始专注"的 `isFocusable` 不同，状态切换不限）
- **备选方案（未选）**：
  - 用 Radix Select 替代 DropdownMenu 子菜单 — 缺点：与现有 4 个子菜单视觉不一致
  - 顶层菜单项直接切换到下一个状态 — 缺点：不直观，用户看不到所有状态选项
- **影响**：
  - TaskContextMenu 新增可选 props `statusOptions` / `onSetStatus`，旧调用方不受影响
  - TaskItem 新增 `useTaskStatusOptions` / `useSetTaskStatus` 调用

### D-135：任务详情面板字段可编辑 — PrioritySelect / DateTimePicker / TagField（v2.19.0 / T-3077）

- **日期**：2026-07-26
- **场景**：用户原话"详情页面中，优先级需要可以点击下拉切换、开始时间、截止时间需要可以点击修改，状态的下拉框中文字看不清楚，标签需要可以点击设置"。当前 [`TaskDetailPanel.tsx`](../src/components/features/tasks/TaskDetailPanel.tsx) 详情 Tab 的 4 个字段均为静态展示，仅状态有下拉但文字被 inline color 染色导致看不清。
- **决策**：
  - **优先级**：新增 `PrioritySelect` 组件（Radix Select），4 色色点 + text-foreground 文字，切换即调 `updateTask.mutate({id, input:{priority}})`
  - **开始时间 / 截止时间**：`FieldRow` 内嵌 `DateTimePicker`（compact + h-7 w-[180px]），onChange 联动 `updateTask.mutate({id, input:{started_at / due_date}})`
  - **状态文字色修复**：`StatusSelect` 移除 `style.color = currentColor`（浅色在白底看不清），文字改用 `text-foreground`；色点保留 `style.background`
  - **标签可点击设置**：新增 `TagField` + `TagRootItem` 组件，复用 `buildTagTree` 渲染一级 + 二级子菜单；点击选项 toggle 选中并调 `updateTask.mutate({id, input:{tag_ids}})`；无标签时显示「添加标签」按钮
  - **FieldRow 重构**：右侧由 `<span>` 改为 `<div>`，允许内嵌 `TagField` 等 flex 容器
- **备选方案（未选）**：
  - 优先级 / 状态用 DropdownMenu 子菜单（与右键菜单一致） — 缺点：详情面板内联编辑更适合 Select
  - 标签用模态对话框 — 缺点：交互重，与右键菜单的轻量 Popover 体验不一致
- **影响**：
  - TaskDetailPanel 内部新增 3 个组件（PrioritySelect / TagField / TagRootItem），无 props 变化
  - FieldRow 右侧元素类型从 `<span>` 改为 `<div>`（DOM 结构变更，但不影响测试）
  - 状态下拉文字色修复对所有用户可见

### D-136：移除一级标签行尾「+」按钮 — 由菜单项承载「添加子标签」（v2.20.0 / T-3078）

- **日期**：2026-07-26
- **场景**：用户原话「一级标签任务数显示右侧还有个『+』来创建二级标签，取消『+』，因为菜单中已经包含」。独立「+」按钮与下拉菜单「添加子标签」项功能重复，且占据侧边栏横向空间。
- **决策**：删除 `TagTreeItem.tsx` 中独立的「+」按钮（`tag-tree-add-child-${id}` testid），仅保留菜单项（`tag-tree-menu-add-child-${id}` testid）
- **影响**：
  - UI 更简洁，一级标签行尾只保留任务数徽章
  - 「添加子标签」入口统一由右键菜单 / 三点菜单承载
  - 测试新增 2 项断言：「+」按钮不渲染 + 菜单项仍可触发

### D-137：标签拖拽排序 — @dnd-kit + 仅同层级内（v2.20.0 / T-3078）

- **日期**：2026-07-26
- **选型**：`@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/modifiers` + `@dnd-kit/utilities`
- **理由**：
  - `@dnd-kit` 是 React 生态最主流的拖拽库，零依赖、可访问性良好、支持 PointerSensor / KeyboardSensor
  - 替代方案 `react-dnd` 过度复杂（HTML5 backend + useDrag/useDrop），`react-beautiful-dnd` 已停止维护
- **约束**：仅同层级内排序（用户原话「仅同层级内排序（推荐）」），不涉及父子关系变更
- **架构**：
  - **后端**：`TagService::reorder(items)` 事务内逐条 UPDATE sort_order；新增 `TagReorderItem { id, sort_order }` DTO
  - **前端**：
    - `TasksSecondaryPanel.tsx` root 标签外层包 `DndContext + SortableContext`（一级标签之间排序）
    - `TagTreeItem.tsx` 二级标签列表外层包**独立** `DndContext + SortableContext`（同父下 children 之间排序，不涉及跨父）
    - 拖拽手柄（GripVertical）`opacity-0 group-hover:opacity-100` 实现 hover 显示
  - **纯函数**：`computeTagReorderItems(oldIndex, newIndex, items)` 整体重排为 0,1,2,... 避免浮点累积
- **API**：新增 `POST /api/v1/tags/reorder` RESTful 端点 + `tag_reorder` IPC 命令

### D-138：任务拖拽排序 — sort_order 列 + 学习滴答清单交互（v2.20.0 / T-3078）

- **日期**：2026-07-26
- **场景**：用户原话「学习滴答清单，任务需要支持拖拽排序」+「拖拽不需要切换模式，直接拖拽任务左侧就可以拖拽排序」
- **决策**：
  - **数据库**：`migrations/0018_task_sort_order.sql` 新增 `sort_order INTEGER NOT NULL DEFAULT 0` 列 + 复合索引 `idx_tasks_sort_order(project_id, inbox, deleted_at, sort_order)`
  - **后端**：
    - `TaskService::list` 默认排序改为 `sort_order ASC, created_at ASC`（替换原 `is_favorite DESC, created_at DESC`）
    - `TaskService::create` 自动 `sort_order = 同组 MAX + 1`（新建任务出现在分组底部）
    - `TaskService::move_to_project` 跨项目移动时重置 `sort_order = 目标组 MAX + 1`
    - `TaskService::reorder(items)` 事务内逐条 UPDATE，任一 id 不存在 → 回滚返回 `NotFound`
    - `next_sort_order_for_group(project_id)` 仅统计 `deleted_at IS NULL` 的任务（垃圾桶不计入 MAX）
  - **前端**：
    - `Tasks.tsx` 默认 `sortKey = "manual"`（替换原 `due_date`）
    - 每个 project group 外层包 `DndContext + SortableContext`（同分组内拖拽，不涉及跨组）
    - `useTaskDnd` 拖拽时自动 `setSortKey("manual")`
    - `TaskItem.tsx` 拖拽手柄（GripVertical）位于优先级色条左侧，`opacity-0 group-hover:opacity-100` 实现 hover 显示
    - `draggable` prop 控制是否启用拖拽（Tasks.tsx 列表视图传 true，其它视图默认 false 向后兼容）
  - **API**：新增 `POST /api/v1/tasks/reorder` RESTful 端点 + `task_reorder` IPC 命令
- **备选方案（未选）**：
  - 切换「排序模式」后再拖拽 — 缺点：交互重，违背用户原话「不需要切换模式」
  - 跨分组拖拽 — 缺点：与滴答清单交互不一致，且涉及 project_id 变更复杂
- **影响**：
  - `SortKey` 默认值由 `"due_date"` 改为 `"manual"`（学习滴答清单）
  - 置顶任务改由前端 `sortTasks` 在非 manual 模式下处理（后端不再 `is_favorite DESC`）
  - CLI `TaskUpdate` 同步新增 `sort_order: Option<i32>` 字段

### D-139：侧边栏标签颜色圆点 + 任务数分列竖向对齐（v2.21.0 / T-3079）

- **日期**：2026-07-26
- **场景**：用户原话「侧边栏标签任务数竖向靠最右侧对齐，标签颜色为紧挨着的一列对齐，从竖向看，标签任务数是一列，标签颜色是一列，这些更美观」
- **决策**：
  - 把原先紧贴在一起的「颜色圆点 + 任务数」拆分为两个**固定宽度的列**：
    - 颜色圆点列：`w-3 flex-shrink-0 items-center justify-center`（固定 12px 宽，居中显示 10px 圆点）
    - 任务数列：`w-7 flex-shrink-0 items-center justify-end`（固定 28px 宽，右对齐显示数字徽章）
  - 数字徽章添加 `tabular-nums`（等宽数字），位数不同也对齐
  - 布局保持 `ml-auto` 推到行尾 + hover 菜单在颜色/数量右侧
- **备选方案（未选）**：
  - 用 CSS Grid 对齐 — 缺点：与现有 flex 布局不一致，改动范围大
  - 用 `text-right` 自然对齐 — 缺点：数字位数不同时圆点位置会漂移
- **影响**：纯视觉调整，无行为变化；所有标签行的颜色圆点和任务数都形成竖向一列

### D-140：任务台列表拖拽手柄与复选框间距收紧（v2.21.0 / T-3079）

- **日期**：2026-07-26
- **场景**：用户原话「任务拖拽图标与复选框之间距离太远。任务复选框需要更靠近左侧一些」
- **决策**：
  - 任务行容器 `gap-3` → `gap-2`（间距从 12px 缩至 8px）
  - 拖拽手柄宽度 `w-4` → `w-3`（手柄列从 16px 缩至 12px）
- **影响**：复选框整体向左移动约 8px，更贴近窗口左侧，与滴答清单等竞品的紧凑度一致

### D-141：看板页面任务拖拽排序 — @dnd-kit 统一机制（v2.21.0 / T-3079）

- **日期**：2026-07-26
- **场景**：用户原话「看板页面，任务也需要支持拖拽排序」
- **决策**：
  - **KanbanCard**：移除 HTML5 原生拖拽（`draggable` / `onDragStart` / `onDragEnd` props），改用 `@dnd-kit/sortable` 的 `useSortable({ id, disabled: !draggable })` hook
  - **KanbanView**：整体看板外层包 `DndContext`（PointerSensor + `handleCardDragEnd`）；每个列内卡片列表外层包 `SortableContext`（`verticalListSortingStrategy`）
  - **拖拽逻辑分两种情况**：
    - **同列内拖拽**：调 `computeTaskReorderItems` + `useReorderTasks` 持久化 `sort_order`（复用列表视图已有的排序逻辑）
    - **跨列拖拽**：调 `onMoveStatus(taskId, newStatus)` 改变任务状态（保留 v2.6.21 起的跨列移动功能）
  - **`cursor-grab` class 改为条件性添加**：仅 `draggable=true` 时显示，避免 `onMoveStatus` 未传时仍显示拖拽光标的回归问题（v2.21.0 前的 bug）
- **备选方案（未选）**：
  - 保留 HTML5 拖拽 + 单独加同列排序逻辑 — 缺点：两套机制不统一，维护成本高
  - 用 react-beautiful-dnd — 缺点：库已停止维护，不推荐新项目使用
- **影响**：
  - 看板与列表视图现在使用同一套 `@dnd-kit` 拖拽机制，行为一致
  - `KanbanCard` 移除 `isDragging` / `onDragStart` / `onDragEnd` props 是 breaking change，但仅 KanbanView 内部使用，无外部调用方
  - 测试同步更新：HTML5 `dragStart` / `drop` 事件测试改为结构性断言（jsdom 无法模拟 @dnd-kit 的 PointerSensor 真实拖拽流程）

### D-142：侧边栏标签任务数与菜单重合 — relative + absolute 切换显示（v2.22.0 / T-3080）

- **日期**：2026-07-27
- **场景**：用户原话「任务数需要与标签菜单重合，默认显示任务数，鼠标指过去后显示三个点的菜单」
- **决策**：
  - 把原先「任务数列 + 菜单列」两个独立列改为**重合在同一位置**：
    - 任务数和 ⋯ 菜单放在同一个 `relative w-7` 容器内，两者都 `absolute right-0` 右对齐
    - **默认状态**：任务数 `opacity-100`，菜单 `opacity-0 + pointer-events-none`
    - **hover tag-tree-item**：任务数 `opacity-0 + pointer-events-none`，菜单 `opacity-100 + pointer-events-auto`
    - **菜单打开状态**：用 `menuOpen` useState 控制，即使鼠标离开 tag-tree-item 也保持菜单显示
  - `menuOpen` state：`DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}`，解决「鼠标移到菜单项时离开 group-hover 区域导致菜单消失」的常见问题
  - `pointer-events` 切换：隐藏的元素 `pointer-events-none` 避免误触（opacity-0 的元素默认仍可点击）
  - 颜色圆点列 `w-3` 保持不变（v2.21.0 对齐需求仍有效）
- **备选方案（未选）**：
  - 用 CSS Grid 把任务数和菜单放在同一 cell — 缺点：需要 z-index 管理，且 DropdownMenu 弹出位置可能不准
  - 用条件渲染（hover 时卸载任务数、挂载菜单）— 缺点：DOM 频繁挂载/卸载影响性能，且 DropdownMenu trigger focus 丢失
- **影响**：
  - 标签任务数显示行为改变：默认仍显示任务数，hover 时切换为菜单（之前是任务数和菜单并列显示）
  - 视觉上任务数和菜单共享同一位置，更紧凑

### D-143：任务台列表拖拽手柄与复选框间距进一步收紧 — gap-1 + ml-1 补偿（v2.22.0 / T-3080）

- **日期**：2026-07-27
- **场景**：用户原话「任务拖拽图标与复选框之间距离还是太大了，要非常接近」（v2.21.0 已从 gap-3 缩到 gap-2，用户仍觉得大）
- **决策**：
  - 任务行容器 `gap-2` → `gap-1`（间距从 8px 缩至 4px）
  - 标题容器添加 `ml-1`（4px 左 margin）补偿 gap 缩小，保持复选框到标题的间距不变
- **效果**：
  - 拖拽手柄到复选框距离从 20px（8+4+8）缩至 12px（4+4+4）
  - 复选框到标题距离保持 8px（4+4）不变
- **备选方案（未选）**：
  - 只缩小拖拽手柄到色条的间距（用 negative margin）— 缺点：negative margin 难维护，且影响 dnd-kit transform 计算
  - 去掉优先级色条 — 缺点：丢失优先级视觉标识
- **影响**：精确控制只缩小拖拽手柄到复选框的距离，不影响复选框到标题的视觉间距

### D-144：项目页面按 completed_at 分组 — 已完成任务按完成时间归入对应周（v2.23.0 / T-3081）

- **日期**：2026-07-27
- **场景**：用户原话「以任务最终完成时间来确定它属于哪一周分类，而不是任务的创建时间」
- **决策**：
  - 锚定日期从 `due_date ?? started_at ?? created_at` 改为 `completed_at ?? due_date ?? started_at ?? created_at`
  - 已完成任务按 `completed_at`（最终完成时间）归入对应周 — 回顾项目进展更直观
  - 未完成任务回退到 `due_date → started_at → created_at`（保持原行为）
- **备选方案（未选）**：
  - 所有任务都按 completed_at 分组 — 缺点：未完成任务没有 completed_at，会全部落入"无日期"组
  - 新增独立参数让调用方选择锚定字段 — 缺点：过度设计，当前只有 ProjectView 一个调用方
- **影响**：仅影响 ProjectView（项目页面）的按周分组，不影响其他视图（列表/看板/日历等）

### D-145：筛选下拉菜单图标 — 优先级彩色圆点 + 仅逾期/仅收藏 lucide 图标（v2.23.0 / T-3081）

- **日期**：2026-07-27
- **场景**：用户原话「优先级、仅逾期、仅收藏左侧都需要有对应图标」
- **决策**：
  - 优先级项（P0/P1/P2/P3）：用彩色圆点（`PRIORITY_COLORS`），与任务优先级颜色一致
  - 仅逾期：用 `AlertCircle` 图标（lucide-react）
  - 仅收藏：用 `Star` 图标（lucide-react）
- **备选方案（未选）**：
  - 优先级用 Flag 图标 — 缺点：Flag 没有颜色区分，不如彩色圆点直观
  - 仅逾期用 Clock 图标 — 缺点：Clock 更偏向"时间"，AlertCircle 更能表达"逾期警示"
- **影响**：纯视觉增强，与状态项（已有圆点/emoji）风格统一

### D-146：工作台今日待办复选框 — 自定义 button 替代圆点 + 颜色与优先级一致（v2.23.0 / T-3081）

- **日期**：2026-07-27
- **场景**：用户原话「左侧圆点取消，任务左侧增加复选框，点击可以完成该任务，复选框的颜色与圆点的颜色一致」
- **决策**：
  - 用自定义 button 复选框（`role="checkbox"`）替代原圆点 span
  - 边框颜色 = `PRIORITY_COLORS[t.priority]`（与原圆点颜色一致）
  - 点击调 `useCompleteTask` hook 完成任务
  - `stopPropagation` 阻止触发 Link 跳转（点击复选框不跳转，点击标题仍跳转）
  - hover 时显示淡色勾（`group-hover:opacity-50`）提示可点击
- **备选方案（未选）**：
  - 用 Radix Checkbox 组件 — 缺点：`data-[state=checked]:bg-primary` 优先级高于内联 style，难以动态设置优先级颜色
  - 用原生 input[type=checkbox] — 缺点：样式难以定制，跨浏览器不一致
- **影响**：
  - 今日待办从"只读展示"变为"可交互完成"
  - 圆点视觉标识改为复选框，颜色保持优先级语义

### D-147：AI 助理流式输出 — Tauri Channel + SSE + 协作式取消（v2.26.0 / T-3093）

- **日期**：2026-07-28
- **场景**：用户原话「AI 助理需要支持：流式输出，现在提问后等半天体验不好」
- **决策**：
  - **覆盖范围**：纯对话 + 工具调用 + reasoning 全部流式（按用户选择"全部流式"，不做部分流式）
  - **IPC 通道**：Tauri 2.x `Channel<AiStreamEvent>`（强类型、有序、单订阅者；比 `app.emit` 全局事件更适合此场景）
  - **SSE 解析**：自写 `parse_sse_chunk` + `StreamAccumulator`（~180 行，零额外依赖，CLAUDE.md「最小依赖」原则）
  - **取消机制**：`tokio_util::CancellationToken` + 独立 `ai_chat_cancel` IPC 命令（协作式取消，区分"用户主动取消"与"网络错误"）
  - **持久化策略**：仅完整 `Done` 才写入 assistant + tool 消息；`Aborted` 保留已累积内容但不入库；user 消息始终入库
  - **Markdown 降级**：流式时 `<pre>` 原样输出（避免 marked + DOMPurify 反复解析卡顿）
  - **工具调用可视化**：紧凑内嵌卡片（Wrench + 工具名 + 状态图标 + 耗时）
  - **Reasoning 展示**：`<details>` 折叠面板（Brain 图标，默认折叠避免视觉噪音）
  - **向后兼容**：旧 `ai_chat` 同步命令**完全保留**（仅作向后兼容壳），新 `ai_chat_stream` 是前端默认路径
  - **范围隔离**：CLI / REST / MCP 路径**不改造**（这些不直接调 `ai_chat`，改造 ROI 低）
- **备选方案（未选）**：
  - `app.emit` 全局事件 — 缺点：多面板重复消费；事件类型用字符串易错
  - `eventsource-stream` crate — 缺点：协议极简，自写更可控；零依赖更符合 KISS
  - `reqwest::Response::abort()` 强制中断 — 缺点：与网络错误混在一起，无法区分"用户主动取消"与"网络故障"
  - 取消时全量回滚 user + assistant 消息 — 缺点：用户输入丢失，体验差
  - Markdown 始终 marked 解析 — 缺点：流式时每 chunk 反复解析，长内容卡顿
  - 工具调用展开为内联 JSON — 缺点：抢 Assistant 文本视觉焦点
  - reasoning 永远展开 — 缺点：视觉噪音（多数用户不关心思考过程）
  - 改 CLI / REST / MCP 路径 — 缺点：ROI 低；这些路径调用方是人/程序，无 LLM 时间幻觉；D-147 决策明确不改造
- **关键设计权衡**：
  - 取消响应 vs 数据完整性：选取消响应（用户中途停生成是高频操作），代价是已生成的 tool 副作用不自动回滚
  - 流式粒度：每 chunk 一次 setState（用户能感知），但 Markdown 降级保证 UI 不卡
  - Channel 单订阅者：避免多面板重复消费；其他面板需要流式时再单独打开会话
- **影响**：
  - **依赖变更**：`reqwest` 新增 `stream` 特性；新增 `futures-util` / `tokio-util`（运行时）/ `wiremock`（dev）
  - **IPC 接口**：`ai_chat_stream`（新）/ `ai_chat_cancel`（新）/ `ai_chat`（保留）
  - **前端类型**：`AiStreamEvent` / `StreamMessageState` / `StreamToolBlock` / `ChatStreamSession` 新增
  - **Store 扩展**：`useAIStore` 加 8 个流式 actions
  - **UI 改造**：发送按钮条件渲染（流式时红色停止）；`MessageBubble` 渲染工具卡片 + reasoning 折叠面板
  - **测试**：后端 17 个新测试（含 wiremock 集成）+ 前端 29 个新测试 = 共 46 个新测试
  - **构建**：`pnpm tauri build` 正常，无 binary 体积显著增加（SSE 解析层 ~180 行 Rust）

### D-148：提醒弹窗改为「后端直出 + 前端主动拉取」双通道（v2.28.6 / T-3104）

- **日期**：2026-10-20
- **场景**：用户反馈任务提醒窗口有时不显示 / 停留在「加载中…」
- **决策**：
  - 到期提醒由后台轮询直接创建弹窗，不再经主窗口 `reminder:due` 事件转发（消除 Webview 未就绪 / 监听缺失导致的提醒丢失）
  - 弹窗数据采用「拉取为主 + 事件为辅」：`PopupPayloads` 托管状态保存最新 payload，新增 `reminder_popup_data` / `snooze_popup_data` 拉取命令；事件仅用于窗口已加载时的即时更新
  - 同 label 窗口复用而非 close+build；`PopupPayloads` 用 per-label `tokio::sync::Mutex` 串行化创建；关闭命令持锁并等待窗口真正销毁
  - 事件监听必须唯一注册（App.tsx 移除），子窗口只处理自己的数据
- **备选方案（未选）**：
  - 仅把固定延时加大到 2s/3s：治标不治本，慢机器 / 冷启动仍可能失败
  - 前端 show 后再通知后端 emit：需要额外 ready 握手与超时处理，链路更长
  - 用 URL query 传任务标题：需编码 + 长度限制，标题可能含特殊字符
- **影响**：新增 2 个 IPC 命令；`reminder:due` 事件不再发出；提醒 CRUD / 位置持久化 / 弹窗 UI 不变

### D-149：项目文档采用「层级 Markdown 页面 + 乐观锁版本快照 + 双向任务关联」（v2.29.0 / T-3105）

- **日期**：2026-10-20
- **场景**：用户需要把交付目标、验收条件等资料沉淀在项目内，按层级组织，并直接与会话中的执行任务互相跳转
- **决策**：
  - **存储**：正文以 Markdown 原文存入 SQLite；`project_docs.parent_id` 自引用构建层级，同级按 `sort_order` 排序，删除父页面级联删除子页面
  - **渲染**：前端 `marked`（GFM）+ `DOMPurify`；本地图片路径必须在清洗前替换为 Tauri asset URL（否则未知协议会被移除）；所有文档仅在本地渲染
  - **并发**：`version` 列做乐观锁，客户端提交 `base_version`；冲突时不允许静默覆盖，必须显式选择「重新加载」或 `force` 保留本地修改
  - **版本**：独立 `project_doc_versions` 表；手动保存 + 每 5 分钟自动检查点，每页最多 100 份；恢复前备份当前内容，恢复动作本身生成新版本
  - **草稿**：`localStorage` 按 docId 保存；自动保存 1.2s 防抖 + 串行队列；草稿只在用户主动恢复时覆盖服务端内容
  - **关联**：`project_doc_task_links` 复合主键；只允许同一项目内、未软删除的任务；文档侧与任务侧共用同一关联表
  - **范围**：v2.29.0 仅实现桌面 IPC（13 个命令），不扩展 REST / MCP / CLI；AI 工具暂不读写项目文档
- **备选方案（未选）**：
  - 文档直接落文件系统 Markdown：导入 / 导出方便，但路径管理、备份一致性与权限控制复杂，且与现有附件目录职责重叠
  - 引入 CRDT / 实时协同：当前为单机桌面应用，多窗口并发用乐观锁已足够，CRDT 复杂度与收益不匹配
  - 把文档作为任务的附件实现：无法表达层级、独立版本与页面级关联
- **影响**：新增迁移 `0021_project_docs`、`ProjectDocService`、13 个 IPC、附件分类 `doc`；前端新增项目文档 Tab 与任务关联区块

### D-150：任务评论采用「任务内多条纯文本评论 + 追加式时间线」（v2.30.0 / T-3107）

- **日期**：2026-10-21
- **场景**：用户需要在任务详情内记录多条评论，并集中显示在「工作区」专注启动器下方
- **决策**：
  - **存储**：独立 `task_comments` 表（`id` / `task_id` / `content` / `created_at`），任务与评论 1:N
  - **展示**：按 `created_at` 升序（旧 → 新）时间线，符合阅读 / 对话顺序；超过 3 条时默认折叠为最新 3 条，点击「显示更多」展开更早评论
  - **写入**：内容去除首尾空白后不得为空；任务须存在且未软删除
  - **删除**：支持删除单条评论；任务软删除（垃圾桶）保留评论，任务恢复后仍可见；物理删除 `task_purge` 由外键级联清理
  - **版本范围**：v2.30.0 不提供评论编辑；仅桌面 IPC（`task_comment_list` / `task_comment_create` / `task_comment_delete`），不扩展 REST / MCP / CLI
- **备选方案（未选）**：
  - 复用任务 `description`：只能保存单段文本，无法保留时间线
  - 评论存为附件：短文本的检索与展示成本高，且与附件目录职责重叠
- **影响**：新增迁移 `0022_task_comments`、`TaskCommentService`、3 个 IPC；任务详情「工作区」专注启动器下方新增评论区（含删除与折叠）

---

### D-151：任务台新增「时间轴」甘特视图 — 纯函数几何 + 状态色编码（v2.30.2 / T-3109）

- **日期**：2026-11-03
- **场景**：用户需要在任务台「列表」右侧增加时间轴视图，以甘特条展示任务的开始 / 结束区间，并按全部 / 逾期 / 进行中 / 已完成 / 今日到期筛选
- **决策**：
  - **入口**：`ViewSwitcher` 新增 `timeline` 模式，位于「列表」右侧（列表 / 时间轴 / 看板 / 项目）
  - **日期窗口**：v2.30.2 为「今天为中心 32 天」；**v2.30.3 由 D-152 修订为历史折叠 + 今天居中**，最多 366 天防止脏数据撑爆 DOM
  - **任务条**：开始 = `started_at ?? created_at`，结束 = `due_date ?? completed_at`（都为空则单日条，避免无截止任务被拉成"永久进行中"）；v2.30.2 颜色编码状态，**v2.30.3 由 D-152 改为优先级色**，填充宽度 = 时间进度；已完成固定 100%
  - **筛选语义**：逾期按**日期**比较（今天到期不算逾期，与「今日到期」分离）；进行中 = `status='doing'` 且未关闭；已完成 = 状态字典 `kind=completed`；今日到期 = `due_date` 为今天
  - **分层**：日期 / 进度 / 筛选全部放在 `lib/timeline.ts` 纯函数，组件只负责渲染与交互，便于单测与复用
  - **交互**：搜索（标题 / 描述 / 标签）、优先级筛选、排序选择器、分页（20/50/100）、点击状态圆点完成 / 取消完成、点击标题打开详情、网格按住拖动平移
- **备选方案（未选）**：
  - 直接在组件内计算日期 / 进度：逻辑与 DOM 耦合，难以覆盖边界（跨天、无截止、已完成）
  - 引入第三方甘特库：增加依赖且与本项目 Tailwind / 状态字典风格不一致
- **影响**：仅前端展示层；无 IPC / API / MCP / CLI 变更；任务台顶栏在时间轴模式下隐藏重复的排序 / 筛选控件

---

### D-152：时间轴体验优化 — 全部排除已完成 + 今天居中 + 历史折叠 + 优先级配色（v2.30.3 / T-3110）

- **日期**：2026-11-03
- **场景**：D-151 上线后用户反馈三个问题：①「全部」里堆满已完成任务，时间轴被稀释；②固定 32 天窗口在今天偏左时历史区大片空白；③任务条颜色只表达状态，看不出紧急程度
- **决策**：
  - **全部语义收窄**：`case "all"` 返回 `kind !== "completed"`（保留已取消任务，因其仍需在时间轴上占据历史区间）；已完成只能通过「已完成」胶囊查看
  - **历史折叠**：`buildTimelineDays` 起点 = 当前视图最早任务开始日期（无历史任务时 = 今天），终点 = `max(今天 +15 天, 最晚任务结束)`；仍受 366 天上限保护，超限时回退为「今天居中」的最大窗口
  - **今天居中**：新增 `getTodayCenteredScrollLeft(todayIndex, dayWidth, viewportWidth)`，视图挂载 / 筛选变化后设置 `scrollLeft`，滚动宽度按 `容器宽度 - 左侧固定列` 计算
  - **优先级配色**：复用 `PRIORITY_COLORS`（P0 `#F87171` / P1 `#F59E0B` / P2 `#5B5BD6` / P3 `#6B7280`），任务条描边 + 渐变底色 + 进度填充 + 百分比文字统一取色；状态改由左侧圆点表达，避免同一元素编码两种语义
- **备选方案（未选）**：
  - 「全部」保留已完成但默认折叠：折叠交互与筛选胶囊计数语义冲突，且任务条仍占行高
  - 固定居中 32 天窗口：历史任务超出窗口后需手动滚动查找，与"按现有任务折叠"矛盾
  - 任务条同时编码状态 + 优先级（双色）：视觉噪音大，且本项目优先级已有既定色板
- **影响**：仅前端时间轴视图；无 IPC / API / MCP / CLI 变更

---

### D-153：时间轴自适应窗口 — 视口规划日宽 + 今天居中保底 + 历史上限（v2.30.4 / T-3111）

- **日期**：2026-11-03
- **场景**：D-152 的今天居中仍依赖「历史任务够多」：无历史任务今天贴左；全屏时固定 36px 日期区不足一屏；老任务会把窗口无限向左拉宽，导致今天附近的可视区域被压缩
- **决策**：
  - **视口规划**：`computeTimelineViewportPlan(日期区宽度)` 输出自适应日宽（20–44px，目标可见约 34 天）与 `halfDays = 可视天数 / 2`
  - **今天居中保底**：`buildTimelineDays` 先在今天两侧补足 `halfDays` 天（空白也保留），再按任务扩展，从数学上保证今天列可滚到可视区中央
  - **历史上限**：今天之前最多保留 45 天（且不少于 `halfDays`），更早任务只作为左边缘的裁切条出现（`clippedStart`，左端直角），进度仍按真实起止日期计算
  - **尺寸监听**：`TimelineView` 用 `ResizeObserver` 监听滚动容器，窗口缩小 / 全屏 / 侧栏变化时重新规划并重新居中；筛选变化也重新居中
  - **今天标注**：表头今天列用「今天」替代星期缩写，保留主色高亮
- **备选方案（未选）**：
  - 历史区间使用独立压缩比例（双区日宽）：坐标映射与网格渲染复杂度高，且两区交界处视觉断裂
  - 只做 `scrollLeft` 修正、不补保底天数：`scrollLeft` 无法为负，无历史任务时今天必然贴左
  - 不裁剪老任务条：老任务会把总宽度拉到数千像素，今天附近列被挤到难以阅读
- **影响**：仅前端时间轴视图；无 IPC / API / MCP / CLI 变更

---

### D-154：时间轴窗口硬上限 — 远期 / 远期历史日期不得把今天挤出窗口（v2.30.5 / T-3112）

- **日期**：2026-11-03
- **场景**：用户截图显示时间轴刻度为 `05-04 ~ 06-03`，而当天是 `2026-11-03` —— 今天完全不在可视区。排查发现存在截止日期在 2027 年的任务，窗口跨度超过 366 天上限后触发旧兜底逻辑「以今天为中心生成 366 天」，窗口起点被拉到 `今天 - 183`，可视区只剩窗口最左侧的 30 列
- **决策**：
  - **未来扩展上限**：新增 `TIMELINE_MAX_FUTURE_DAYS = 90`，任务截止日期向未来最多扩展 90 天，超出部分不参与窗口计算
  - **不变量：今天必须在窗口内**：跨度超过 `MAX_WINDOW_DAYS` 时只截断尾部（`end = start + 365`），不再重新以今天为中心生成窗口；历史折叠与未来截断都不得越过去今天
  - **条形双端裁切**：`getTimelineBarGeometry` 接收 `windowDays`，起点早于窗口裁左端（`clippedStart`）、终点晚于窗口裁右端（`clippedEnd`），被裁端渲染为直角；完全落在窗口外的任务条宽度为 0（不渲染），避免滚动区被撑大
  - **居中兜底**：居中滚动后 `requestAnimationFrame` 再校正一次；工具栏提供「今天」按钮手动定位；`todayIndex` 做区间钳制
- **备选方案（未选）**：
  - 用双区压缩（历史区日宽极小）承载远期任务：坐标映射与进度条宽度计算复杂化，且远期任务占比极低
  - 过滤掉异常日期任务：会隐藏用户数据，且无法解释「任务去哪了」
  - 只调大 366 天上限：上限越大，今天越容易被推到可视区外，问题本质是同一条
- **影响**：仅前端时间轴视图；无 IPC / API / MCP / CLI 变更

---

### D-155：时间轴窗口「由构造保证今天居中」，并放弃滚动定位 / 任务撑开窗口（v2.30.6 / T-3113）

- **日期**：2026-11-03
- **背景**：v2.30.4 / v2.30.5 两版都在「补足今天两侧天数 + 用 `scrollLeft` 把今天滚到中间」，用户连续两轮反馈「中间还是看不到今天」。核心问题是**今天的位置依赖两个易失环节**：窗口起点（会被任务日期影响）与滚动赋值（WebView 首帧可能忽略）
- **决策**：
  1. **窗口按可视天数切分，今天位置变成常量**：`leftDays = floor((可视天数 - 1) / 2)`，窗口起点 = 今天 − `leftDays` 天，窗口长度 = `leftDays + 1 + rightDays`；今天恒为第 `leftDays` 列，`scrollLeft = 0` 即居中。任务日期**不再参与**窗口构造，远期 / 远古日期无法再改变可视范围
  2. **窗口外任务用边缘小填充段表示**：`mode = pastFiller / futureFiller`，在最近边缘画 `TIMELINE_FILLER_WIDTH = 44px` 的虚线 + 斜线 + 「…更早… / …更晚…」小段；`futureFiller` 贴在**首屏可视边缘**（`visibleDays`）而非网格最右端，保证不横向滚动也能看到「还有更晚的任务」；跨出窗口的长期任务在被裁端叠加斜线省略纹理。这替代了「让任务把窗口撑开」的做法（正是它导致今天被挤走）
  3. **保留可控的横向滚动**：右侧额外 30 天（`TIMELINE_SCROLL_FUTURE_DAYS`）作为可滚动余量；移除「按住拖动平移」的指针处理（它会与原生滚动条抢写 `scrollLeft`，导致滚轴无法拖动），改由滚动条 / 滚轮 / 触控板滚动，并为时间轴单独加 `.scrollbar-timeline`（12px 高对比度滑块）；工具栏「今天」按钮一键复位到居中初始位置
- **备选方案（未选）**：
  - 继续用 `scrollLeft` 数学居中：已连续两版失效，不可控
  - 双区压缩轴（历史压缩成几列）：坐标映射与进度计算复杂，收益不匹配
  - 隐藏横向滚动：用户明确要求滚轴可用
- **影响**：仅前端时间轴视图；窗口构造与条形几何接口变化（`buildTimelineDays` / `computeTimelineViewportPlan` / `getTodayCenteredScrollLeft` 被移除），无 IPC / API / MCP / CLI 变更

---

### D-156：时间轴窗口规划宽度封顶 + 容器宽度与内容解耦，修复「点击即卡死」（v2.30.7 / T-3114）

- **日期**：2026-11-03
- **背景**：v2.30.6 发布后用户反馈「点击时间轴视图直接卡死」。根因是自引用布局：窗口列数 = 测量到的容器宽度推导，而画布（含 30 天滚动余量）又比容器宽；任务台外层 `ScrollArea` 使用 Radix 的 `display: table; min-width: 100%` 包装层，其宽度会被内容撑大，于是「容器变宽 → 列数变多 → 画布更宽 → 容器再变宽」形成正反馈，`useLayoutEffect` 内的 `setState` 无限循环占满主线程（生产包无「最大更新深度」报错，直接表现为界面卡死）
- **决策**：
  1. **规划宽度封顶**：`computeTimelineWindowPlan` 用 `TIMELINE_MAX_PLAN_WIDTH = 4096` 限制参与规划的宽度；封顶后测量值继续增大，规划结果完全不变，画布宽度不再随测量结果增长（4096 覆盖 4K 视口，不影响真实窗口的今天居中）
  2. **容器宽度只由父级决定**：时间轴滚动容器使用 `w-0 min-w-full`（宽 0 + 最小宽 100%），宽度取父级而不取画布内容；根节点 / 卡片补 `w-full min-w-0`，即使外层是 `display: table` 或 shrink-to-fit 也不会被画布反向撑宽
  3. **移除自身渲染驱动的重测**：删除「按 `days.length` / `padLeft` / 行数再测量」的 effect（反馈链的一环），改为挂载后补测两帧（覆盖滚动条出现导致的 `clientWidth` 变化）+ `ResizeObserver` 兜底窗口缩放
- **备选方案（未选）**：
  - 只改 CSS（不加封顶）：WebView2 或其它包装层一旦仍能撑宽，仍可能复发；封顶是最后一道保险
  - 固定窗口为常数天数、完全不做响应式：窄屏会挤压 / 宽屏浪费空间，且仍需测量
  - 改用 `window.innerWidth` 直接计算：无法扣除侧栏与页面内边距，今天会偏移数十像素
- **影响**：前端时间轴视图 + `src/lib/timeline.ts` 窗口规划；新增 3 个回归用例；无 IPC / API / MCP / CLI 变更

---

### D-157：时间轴任务信息改为所属项目 + 复用列表视图右键菜单（v2.30.7 / T-3115）

- **日期**：2026-11-03
- **场景**：用户反馈时间轴左侧任务下方重复显示「开始 / 结束」文字时间，而任务条本身已经可视化起止区间，希望改为显示任务所属项目；同时列表视图已有的右键菜单在时间轴缺失，操作不一致
- **决策**：
  1. **时间信息去重**：时间轴不再显示起止时间文字，改为「项目色点 + 项目名」（无项目显示「收件箱」，与列表视图 `TaskItem` 完全一致），优先级 `P{priority}` 保留
  2. **复用 `TaskContextMenu`**：整行（任务信息 / 任务条 / 空白网格）右键弹出与列表 / 看板一致的 10 项菜单；不新增第二套菜单实现
  3. **handler 下沉**：提醒 / 优先级 / 状态 / 标签 / 开始专注 / 置顶在 `TimelineRow` 内用 hooks 完成（与 `TaskItem` / `KanbanCard` 同构）；编辑 / 删除 / 移动依赖上层弹窗与确认框，由 `Tasks.tsx` 经 `TimelineView` 透传 `projects` / `onEdit` / `onDelete` / `onMove`
  4. **`TaskContextMenu` 增加可选 `className`**：时间轴把整行边框（含 `last:border-b-0`）挂在包裹 children 的 span 上，因为该 span 是滚动画布的直接子元素，`:last-child` 才能正确命中最后一行；列表 / 看板不传时行为不变
- **备选方案（未选）**：
  - 只在左侧任务信息区挂右键菜单：任务条 / 网格空白处无法右键，体验与列表 / 看板不一致
  - 为时间轴另写一套右键菜单：与 `TaskContextMenu` 重复，后续新增菜单项需改两处
  - 保留起止时间文字并追加项目名：左侧列宽 248px 放不下，且用户明确要求移除
- **影响**：仅前端时间轴视图与右键菜单组件；新增 5 个 `TimelineView` 用例；无 IPC / API / MCP / CLI 变更

---

### D-158：任务台默认视图设置 + 任务进展（进度条 / 活动时间线）（v2.30.7 / T-3116）

- **日期**：2026-11-03
- **场景**：用户希望「设置 → 通用」可以指定任务台的默认视图（列表 / 时间轴 / 看板 / 项目），避免每次进入都手动切换；同时任务的「工作区」需要一个能记录每日进展、并直观体现完成度（进度条）的区域
- **决策**：
  1. **默认视图存进 `settings` JSON**（`task_default_view`，缺省 `"list"`），不新增独立表：它是单用户 UI 偏好，`serde(default)` 即可兼容旧设置 JSON，无需数据迁移
  2. **只应用一次**：`Tasks.tsx` 用 `useRef` 守卫，仅在首次拿到 `settings` 时把默认视图写入本地 `viewMode`。否则切换分组等操作触发的 `settings` 刷新会把用户手动切走的视图重置回默认值
  3. **`ViewMode` 单一来源**：类型与 `isViewMode` 守卫移到 `src/types/taskView.ts`，`ViewSwitcher` 保留同名 re-export；脏数据 / 旧后端缺字段时回落到 `list`（用类型守卫，不用 `as`）
  4. **进度存 `tasks.progress`（0–100）**：复用既有 `task_update`，service 侧统一 `clamp(0,100)`；新建任务固定 0（`TaskInput` 不暴露该字段，避免所有创建路径都要传）
  5. **进展文本独立成表 `task_progress_logs`**：不复用评论表（评论是讨论、进展是工作记录，语义与排序不同），也不写进 `tasks.description`（避免覆盖用户原文）
  6. **记录进展不自动改进度**：进度由用户显式拖动 / 输入决定；提交进展时若当前进度尚未落库，一并保存，保证「进度 + 进展」一致
  7. **4 个 `task_progress_log_*` IPC 仅前端使用**，与 v2.30.0 的评论一致，不暴露到 REST API / MCP / CLI；但 `Task` DTO 新增的 `progress` 字段会随既有 API / MCP 任务输出返回，`PUT /api/v1/tasks/:id` 可直接传（文档已同步）
  8. **进展条目快照进度**：`task_progress_logs.progress`（迁移 0024）保存写下这条进展时的 `tasks.progress`，活动时间线直接展示历史百分比；编辑内容不改写快照（快照语义 = 当时完成度，不是当前完成度）
  9. **进度取值单一来源**（`src/lib/taskProgress.ts`）：时间轴条形与工作区进度条都调用 `resolveTaskProgress` —— 已完成任务固定 100%，其余取 `tasks.progress`。禁止再按「今天在 [开始, 结束] 区间中的比例」推导（时间流逝率 ≠ 完成度），否则两处百分比不一致
  10. **进度 100% 即完成**：工作区进度条（拖动松手 / 数字失焦 / 记录进展提交）达到 100% 时，前端调用既有 `task_set_status` 把任务置为 `done`（由后端维护 `completed_at`）。已完成任务不重复触发，且其进度只读固定 100%，避免「已完成 30%」的矛盾状态
  11. **时间轴左列不再显示优先级文本**：任务条颜色已表达优先级（v2.30.3 起），左列只保留状态圆点 / 标题 / 项目 / 标签（v2.30.7 二次迭代，减少重复信息、把宽度留给标题）
- **备选方案（未选）**：
  - 默认视图做成独立 `task_view_settings` 表：单条 UI 偏好，收益不足以增加一张表与迁移
  - 每次 `settings` 变化都同步 `viewMode`：会把用户手动切换的视图覆盖回默认值
  - 进展写进评论表（加 `kind` 区分）：评论列表查询、折叠逻辑、删除语义都会被污染
  - 让 `TaskInput` 也带 `progress`：新建任务的所有调用点（快捷录入 / CLI / AI 工具 / 测试）都要改，且新建任务进度本就该是 0
- **影响**：设置 → 通用、任务台默认视图、任务详情工作区；新增迁移 `0023_task_progress`（`tasks.progress` + `task_progress_logs` 表 + 索引）与 4 个 IPC；无新增 REST API / MCP / CLI 端点

---

### D-159：时间轴视图支持拖拽排序 — 复用 `useTaskDnd` + 重排作用于筛选结果（v2.30.7 / T-3117）

- **日期**：2026-11-03
- **场景**：用户希望在时间轴视图里直接拖动任务行调整顺序（与列表视图 / 看板一致的交互），而不是只能回到列表视图拖拽
- **决策**：
  1. **复用既有拖拽链路**：`TimelineRow` 用 `@dnd-kit/sortable` 的 `useSortable` 注册可拖拽节点，`TimelineView` 用 `DndContext` + `SortableContext` 包裹**当前页**的行，拖拽结果交给既有 `useTaskDnd` → `computeTaskReorderItems` → `task_reorder` 写 `sort_order`。不新增 IPC / API / MCP / CLI 端点
  2. **`DndContext` 只包当前页**：时间轴的筛选结果可能远超一页（默认 20 条），只为可见行注册 sortable 节点，避免整表参与测量；但 `handleDragEnd` 收到的数组必须是**整个筛选结果**（`filtered`），因为 `computeTaskReorderItems` 会给数组内每个任务分配 `0..n-1` 的 `sort_order` —— 若只传当前页，其它页任务的 `sort_order` 会与之冲突
  3. **拖拽自动切手动排序**：拖拽后顺序由 `sort_order` 决定，若当前排序键不是 `manual`，`onSwitchToManual` 把排序切到手动（与列表视图行为一致），否则排序键会让拖拽结果"看起来没生效"
  4. **与点击 / 右键互不干扰**：`PointerSensor` 保持 5px 激活距离，整行包裹层不阻止内层点击（状态圆点 / 任务条打开详情）与右键菜单；拖拽中仅做半透明 + 提升层级提示
  5. **向后兼容**：`TimelineRow` 新增 `draggable?: boolean`（默认 `false`），只有 `TimelineView` 传 `true`；`useSortable` 始终在顶层调用（disabled 时不响应），避免条件调用 hook
- **备选方案（未选）**：
  - 整表（所有筛选结果）都注册 sortable：滚动长列表时测量 / 重排开销明显，且时间轴行高与网格对齐，收益不足
  - 单独实现一套时间轴拖拽 hook：与列表视图重复，新增路径容易与 `sort_order` 语义分叉
- **影响**：仅前端 `TimelineView.tsx` / `TimelineRow.tsx` / `useTaskDnd` 注释；无 IPC / API / MCP / CLI 变更

---

### D-160：时间轴视图支持「不分组 / 项目 / 优先级 / 状态 / 标签」分组（v2.30.7 / T-3118）

- **日期**：2026-11-03
- **场景**：用户在时间轴视图里需要按维度分组查看（项目 / 优先级 / 状态 / 标签），默认保持不分组，避免改变既有浏览习惯
- **决策**：
  1. **分组状态为时间轴视图本地状态**，默认 `"none"`（不分组），不写入 `settings`：与列表视图的 `task_list_group_by` 相互独立，用户明确要求「默认不分组」；避免为一个视图偏好再扩设置字段与 Rust 测试
  2. **分组维度 = 列表视图 4 种 + 标签**：`none / project / priority / status / tag`。前 4 种直接复用 `groupByTasks`（收件箱置顶、字典顺序、空桶过滤语义完全一致），`tag` 在新增的 [`src/lib/timelineGroup.ts`](src/lib/timelineGroup.ts) 内实现，避免改动列表视图的分组契约
  3. **标签分组支持多归属**：一个任务带多个标签时同时出现在各标签分组（与标签本质一致）；只带已删除标签 id 的任务归入「无标签」，避免任务"消失"
  4. **分组作用于当前页（`pageTasks`）**，不改分页语义：分页仍是「每页 N 条任务」，跨页的分组会在下一页重复标题；若改为按分组分页，`TimelinePager` 的「第 x-y 条 / 共 n 条」语义会被破坏
  5. **分组时禁用拖拽**：分组顺序由维度决定，`sort_order` 无法表达「组内 + 跨组」顺序；因此分组模式下 `TimelineRow` 不注册 `useSortable`（`draggable={groupBy === "none"}`），回到不分组后拖拽排序恢复（D-159）
  6. **分组标题行独立组件** `TimelineGroupHeader`：左侧列 sticky 显示组名 + 任务数，右侧铺满分隔底色，与日期网格宽度（`padLeft + 天数 × 日宽`）对齐
- **备选方案（未选）**：
  - 复用列表视图 `GroupSelector`：它只有 4 个维度且带「仅列表视图生效」提示，两个视图状态也会被迫共享
  - 按分组分页（每页 N 个分组）：与既有 `TimelinePager` 的条数语义冲突，且空分组 / 单任务分组会让每页显示量剧烈波动
  - 分组时仍允许拖拽并写 `sort_order`：拖动后顺序会被分组维度立即覆盖，用户会认为"拖拽失效"
- **影响**：仅前端时间轴视图（`TimelineView` / `TimelineToolbar` / 新增 `TimelineGroupSelector` / `TimelineGroupHeader` / `lib/timelineGroup.ts`）；无 IPC / API / MCP / CLI 变更

---

### D-161：时间轴工具栏精简 — 去掉统计文字，分组 / 排序仅图标（v2.30.7 / T-3119）

- **日期**：2026-11-03
- **场景**：时间轴工具栏元素过多，「筛选 N · 共 M」统计文字与筛选胶囊上的计数重复；分组 / 排序按钮的文字占用横向空间，用户希望只保留图标、点击图标再选择
- **决策**：
  1. **移除统计文字**：删除 `timeline-count`（筛选胶囊已显示各维度计数；`TimelinePager` 仍显示「第 x-y 条 / 共 n 条」，总数信息不丢失）
  2. **图标触发器 + title 表达当前值**：分组显示 `Group` 图标、排序显示 `ArrowUpDown` 图标；当前值写入 `title` 与 `aria-label`（「分组：按项目」「排序：按优先级 · 升序」），既保持可发现性（悬浮提示）又不占工具栏空间
  3. **`SortSelector` 加可选 `iconOnly`**：默认 `false`，列表视图 / 看板等既有调用方外观不变，只有时间轴传 `true`；避免为时间轴复制一份排序组件
  4. **清理无用 props**：`TimelineToolbar` 的 `tasksTotal` / `filteredTotal` 失去唯一消费者，连同 `TimelineView` 的传参一起删除（避免留死参数）
- **备选方案（未选）**：
  - 图标 + 悬浮弹出当前值（Popover）：额外交互成本，`title` 已足够
  - 只在图标上叠加小色点表示排序方向：语义不直观，仍需要文字说明
- **影响**：仅前端时间轴工具栏 + `SortSelector` 的可选 props；无 IPC / API / MCP / CLI 变更

---

### D-162：时间轴二次精简（优先级图标筛选 / 分页贴底）+ 列表视图图标化控件（v2.30.7 / T-3120）

- **日期**：2026-11-04
- **场景**：工具栏仍有可压缩空间（优先级下拉带文字、分组菜单有冗余提示）；时间轴底部分页悬在半空、下方留白浪费；任务台列表视图右上角的分组 / 排序 / 筛选文字占用空间
- **决策**：
  1. **优先级筛选改图标下拉**：`<select>` 换成 `Flag` 图标按钮，位置在分组图标左侧，当前值写入 `title` / `aria-label`（「优先级筛选：P0 紧急」），菜单项保留色点；与 D-161 的图标化策略一致
  2. **移除分组菜单提示**：删除「仅时间轴视图生效，默认不分组」（分组维度已由菜单项自解释，且挤占菜单高度）
  3. **分页贴底**：时间轴 `TimelineView` 改为占满父级高度的纵向 flex（工具栏 `shrink-0` / 表格 `flex-1 min-h-0` / 分页 `shrink-0`），滚动只发生在表格区域
  4. **时间轴脱离 `ScrollArea`**：`ScrollArea` 的 viewport 内容被包在 `display:table` 的 div 中，`h-full` / `flex-1` 无法生效；在 `Tasks.tsx` 中时间轴改与 `ScrollArea` 并列渲染（`flex-1 min-h-0`），非时间轴视图继续使用 `ScrollArea`
  5. **列表视图控件图标化**：`GroupSelector` / `FilterSelector` 增加 `iconOnly`（`SortSelector` 复用 D-161 的 `iconOnly`），任务台顶栏统一只显示图标；看板 / 项目视图共用同一顶栏，保持跨视图一致
- **备选方案（未选）**：
  - 在 `ScrollArea` 内用固定 `calc(100vh - Npx)` 给时间轴定高：头部（标题栏 / 顶栏 / 输入栏）高度可变，硬编码会随缩放 / 换肤错位
  - 只为列表视图传 `iconOnly`、看板 / 项目保留文字：同一顶栏在不同视图间外观跳变，体验不一致
- **影响**：前端时间轴 / 任务台顶栏 / 3 个选择器组件；无 IPC / API / MCP / CLI 变更

---

### D-163：全项目优化第一批 — 一致性备份 / 写事务 / 可观测性 / 安全加固（v2.30.8 / T-3121）

- **日期**：2026-11-04
- **场景**：对全仓做只读评估后确认 5 类高收益问题：备份在 WAL 下不一致、任务列表 N+1 + 全量轮询、release 无日志无 panic 记录、写路径无事务且吞错、Tauri 侧 CSP 缺失 / 权限过宽 / `util_open` 命令注入面
- **决策**：
  1. **备份改为 `VACUUM INTO` 快照**：`backup::zipper` 在打包前把 `vada.db` 导出为 `.vada_backup_snapshot.db`（`.` 开头，遍历时天然跳过），zip 内条目仍名 `vada.db`；导出失败若是 `NotADatabase`（测试夹具）则退化为字节拷贝，其余错误直接失败（拒绝产出不一致备份）。备份/恢复命令改 `spawn_blocking`
  2. **任务列表批量取标签**：新增 `tags_map_for(ids)` 一条 `IN` 查询替代逐任务 `tags_of`；创建/更新任务的“主表 + 标签关联”包进 `DatabaseConnection::begin()` 事务，重复关联用 `on_conflict_do_nothing()`（保持“静默忽略重复”语义），真实错误上抛
  3. **日志落盘 + panic hook**：`<data_dir>/logs/vada.log` 按天滚动，同时保留控制台层；启动链 5 处 `expect` 改为 `fatal_startup`（写日志 + 原生错误框 + 退出），保证 GUI 子系统下崩溃可见
  4. **CSP + 最小权限**：`tauri.conf.json` 补齐 `csp` / `devCsp`（生产 `script-src 'self'`，dev 额外放开 HMR 与 `unsafe-eval`）；`capabilities/default.json` 的 windows 收敛为 `["main"]`，提醒弹窗只保留 `reminder-popup.json` 的窗口/事件最小集
  5. **`util_open` 改 `explorer.exe`**：绕开 `cmd /c start`（`&` 会被 cmd 当命令分隔符）并省去 `CREATE_NO_WINDOW`
  6. **轮询降频**：任务 5s→15s、视图计数 5s→30s；应用内变更仍由 mutation / 事件即时失效，轮询只作为 CLI/API 外部写入兜底
  7. **CI 基线**：新增 `.github/workflows/ci.yml`（前端 `tsc` + `vitest`，Windows `cargo check` + `cargo test`）；`Cargo.lock` 不再忽略（锁依赖、可复现构建）；Calendar 用例固定系统时钟
- **备选方案（未选 / 待决策）**：
  - `assetProtocol.scope` 收敛：项目目录由用户任选（`convertFileSrc` 需读任意项目路径），收敛会破坏缩略图 / Markdown 图片预览，先保留 `**`，需产品侧定义“允许根目录”后再收
  - `api_key` 加密（DPAPI / keyring）：涉及密钥管理，列入待决策（结构化错误体已于 D-164 落地）
  - 双连接池（r2d2）清理、`report_service::aggregate`（约 534 行）拆分：属结构性重构，风险高，单独排期
- **影响**：备份/恢复、任务 CRUD、设置页与快捷录入拖拽、API 错误码（新增 409）、启动与打包配置；API 契约仅新增 `conflict`（409），`docs/API.md` 已同步

---

### D-164：结构化错误体 + 冲突判定去文案化（v2.30.8 / T-3122）

- **日期**：2026-11-04
- **场景**：错误在 IPC / HTTP / MCP / CLI 四层各成一套形态——IPC 只丢裸字符串、HTTP 用 `{error:{code,message}}`、MCP 走 JSON-RPC 错误码、CLI 打印 `❌` 文本；前端只能靠中文文案判定（`msg.includes("版本冲突")`），文案一改即断
- **决策**：
  1. **统一错误信封 `{ code, message, details? }`**：`code` 为稳定枚举字符串（`not_found` / `invalid_argument` / `conflict` / `unauthorized` / `internal` / `storage` / `pool` / `io` / `ai` 等），`message` 保留原中文文案不动（不影响日志与用户可读）；`details` 可选，无内容时省略
  2. **四层落地**：IPC 由 `AppError::code()` + 自定义 `Serialize` 产出 `{code,message}`（旧前端只读 `message` 不崩）；HTTP 沿用 `api/error.rs` 单一映射源，新增 `details`，`ApiError::Invalid` 的 code 由 `invalid` 收敛为 `invalid_argument`，状态码映射保持 Conflict→409 / NotFound→404 / Invalid→400 / Unauthorized→401 / 其余 500；MCP 同时提供 JSON-RPC `error.data.code` 与工具结果 `isError:true` + content 文本 JSON（含 `code`）；CLI 在 `--json` 模式输出 `{"error":{"code","message"},"ok":false}` 到 stderr，默认模式保持 `❌ 中文消息`
  3. **前端去文案判定**：新增 `src/lib/errors.ts`（`parseAppError` / `errorCode` / `errorMessage` / `classifyDocSaveError`），`useDocAutosave` 冲突判定改读 `code`，全仓 23 处错误提取统一走 `errorMessage(e)`，不再 `String(e)` / `instanceof Error` 逐个拼
  4. **CLI 稳定退出码**：新增 `CliError::Conflict`（exit 7），与既有 2/3/4/5/6 语义对齐并在 `docs/CLI.md` 说明；`--json` 模式不打印 `[vada]` 启动行，保证 stderr 为纯 JSON
- **备选方案（未选）**：
  - 顶层改成 `{ok:false,error:{...}}`（全响应包裹）：会破坏既有成功响应形状，向后兼容代价大
  - 前端继续用 `message` 正则匹配：文案属展示层，会随措辞调整失效，违反“机器可判定”原则
- **影响**：`utils/error.rs`、`api/error.rs`、`api/mcp/{error,handlers}.rs`、`cli/error.rs`、`bin/vada.rs`、`src/lib/errors.ts`（新增）与 23 个前端文件的错误提取；API 契约新增可选 `details`、400 code 更名 `invalid_argument`（已在 `docs/API.md` 标注向后兼容）；无版本号变更

### D-165：「今天」基准跨天自动刷新（v2.30.9 / T-3123）

- **日期**：2026-11-06
- **场景**：时间轴视图在组件挂载时用 `useMemo(() => new Date(), [])` 取一次时间快照并长期持有，应用长时间不关闭（跨天、休眠唤醒、系统时间 / 时区变化）后「今天」仍停留在打开当天，只能重启恢复
- **决策**：
  1. **新增 `src/hooks/useToday.ts`**：返回本地「今天」基准；本地日期键（`getFullYear/getMonth/getDate`，避免 `toISOString` 的 UTC 偏移）变化时更新 state
  2. **刷新触发**：60 秒轮询 + `visibilitychange`（可见时）/ `focus` / `pageshow` 立即校准；覆盖长时间运行、休眠唤醒、系统时间/时区变化，最迟 1 分钟内生效，切回前台时立即生效
  3. **同日不重渲染**：同日回调返回原 `Date` 引用（`Object.is` 相等），避免每分钟重算时间轴；接口与数据结构不变，仅替换时间基准的来源
  4. **后端不改**：今日统计均查询时求值（`dashboard_service` 用 `date('now','localtime')`，`payment/energy` 用 `today_iso()`），非启动快照；Dashboard 前端已有 5s 轮询
- **备选方案（未选）**：
  - 仅监听午夜 `setTimeout`：休眠期间定时器冻结，唤醒后可能错过触发，且不覆盖时区变化
  - 每秒轮询：收益为零、徒增渲染与 CPU 开销
- **影响**：`src/hooks/useToday.ts`（新增）、`src/components/features/tasks/TimelineView.tsx`（1 行基准来源替换 + import）、`src/hooks/__tests__/useToday.test.tsx`（新增 4 例）；无 API / MCP / CLI 契约变化；版本 `2.30.8` → `2.30.9`

### D-166：日历「今天」基准注入 + 今天视觉标记（v2.30.9 / T-3124）

- **日期**：2026-11-06
- **场景**：
  1. 日历的年 / 月 / 周视图在 `buildYearMonths` / `buildMonthGrid` / `buildWeekColumns` 内部各自 `new Date()` 判定 `isToday`，视图 `useMemo` 只依赖 `[year, tasks]` / `[cursor, tasks]` → 跨天后不重算，与 D-165 同类缺陷
  2. 年视图今天的 `bg-primary` 被任务热度类（`cal-year-heat-*`，同属 utilities 层且后定义）覆盖，有任务的日子反而看不出今天；月视图仅 `font-semibold text-primary` 过于含蓄
- **决策**：
  1. **构建器新增可选 `today` 参数**（默认 `new Date()`）：`buildMonthGrid` / `buildYearMonths` / `buildWeekColumns` / `groupAgendaByDay`；`buildYearMonths` 透传给 12 个小月历；现有调用方与单测无需改动（向后兼容）
  2. **视图统一接入 `useToday()`** 并把 `today` 加入 `useMemo` 依赖；同日返回同一 `Date` 引用，不产生额外重算
  3. **今天优先于热度**：年视图今天格不再套 `cal-year-heat-*`，避免 CSS 同层覆盖；改用 `ring-inset` 替代 `ring-offset`，避免被父级 `overflow-hidden` 裁切
  4. **视觉标记统一为「实心主色 + 反色文字 + 极淡主色底」**：年视图整格实心；月视图日期实心圆点 + 整格 `bg-primary/[0.04]`；周视图列头「今天」小标签 + 实心圆点 + 整列 `bg-primary/[0.03]`（列头与全天区略深）；today 底色始终比 hover（`bg-secondary/30`）更轻且不复用 ring/border 选中态，保证两类状态同时可辨
- **备选方案（未选）**：
  - 各视图内直接 `new Date()` 再按当前时间判断：会破坏 `useMemo` 稳定性（每次渲染新 `Date`），且无法覆盖「无交互时跨天」
  - 给今天加粗字体/仅改文字颜色：在密集格子里辨识度不足（用户已反馈「看不出是哪一格」）
- **影响**：`src/lib/calendarGrid.ts`（4 个构建器新增可选参数）、4 个日历视图组件（接入 `useToday` + 样式）、对应单测（新增 10 例、更新 2 例）；无 IPC / API / MCP / CLI 契约变化；仍归属当天 `2.30.9` 版本

### D-167：上下班作息提醒弹窗「作息搭子」（v2.31.0 / T-3125）

- **日期**：2026-11-26
- **场景**：用户希望在设置中配置上下班时间，工作日到点在主屏幕中上方弹出一张 420×189 的卡通卡片：早上结合今日任务给鼓励，晚间提醒尽早下班休息；需要可爱的宠物形象，交互轻量、不打断工作。
- **决策**：
  1. **入口并入「设置 → 通知」**：不新增侧边栏分类（避免导航膨胀），在 `NotificationSection` 下方新增 `WorkHoursSection`。
  2. **默认关闭**（`work_reminder_enabled = false`），开启后默认 `09:00 / 11:30 / 14:05 / 18:00`；避免未配置的用户被突然弹窗打扰。
  3. **仅周一至周五**触发；四个时段（上班 `09:00` / 午休 `11:30` / 下午上班 `14:05` / 下班 `18:00`），**宽限 30 分钟**（`[目标时间, +30min)`），既避免深夜开电脑弹「早安」，也让晚 20 分钟启动应用的用户仍能收到提醒；**每个时段每天只触发一次**（`work_reminder_last_fired = "YYYY-MM-DD#morning|lunch|afternoon|evening"` 持久化，重启不重复）。
  4. **配置异常保护**：`HH:mm` 解析失败仅跳过对应时段并 `tracing::warn!`；已解析的时段必须严格按「上班 → 午休 → 下午上班 → 下班」递增，顺序非法视为整体配置异常，全部不触发。
  5. **新增子窗口 `work-reminder`**：420×189 逻辑像素、无边框 + 透明背景 + 圆角 20px、置顶、不进任务栏；位置为主显示器「水平居中 + 垂直 12%」（多屏固定主屏）。复用现有「`Mutex` 存 payload + 前端 `*_popup_data` 主动拉取 + 事件兜底」双通道范式，不依赖事件时序。
  6. **文案前端纯函数生成**（`src/lib/workReminder.ts`）：后端只传 `kind` + 今日待办 / 已完成 / 进行中项目 / 逾期数，文案池按一年中的第几天轮换（同一天打开文案稳定）；便于单测与后续调整。
  7. **宠物为内联 SVG 云朵猫**（`Mascot.tsx`）：无外部图片资源、离线可用；上班 / 下午上班圆眼 + 挥爪，午休开心眯眼 + 小饭碗，下班困倦 + zZ；动画关键帧限定在 `html.work-reminder-window` 作用域。
  8. **主按钮仅关闭弹窗**（早安「开工啦」/ 晚间「收工」），不跳转页面、不标记任务，保持零副作用。
  9. **不新增 API / MCP / CLI 端点**：本功能是桌面 UI 行为 + settings 字段，`docs/API.md` / `MCP.md` / `CLI.md` 无需改动。
- **备选方案（未选）**：
  - 新增独立侧边栏分类「作息」：单个设置卡片不值得增加一个导航项
  - 用 Windows 计划任务在应用未运行时也提醒：安装复杂度高、需要提权写注册表，违背本地轻量原则
  - 生成 PNG 宠物图片：新增资源文件、需处理多倍图与主题适配，内联 SVG 更可控
  - 后端生成自然语言文案：把展示层耦合进 Rust，文案迭代与单测成本更高
- **影响**：`db/models/settings.rs`（6 字段 + serde 默认）、`services/work_reminder_service.rs`（新增，含 13 例单测）、`commands/work_reminder.rs`（新增）、`capabilities/work-reminder.json`（新增）、`lib.rs`（manage + 60s 轮询 + 3 命令）、前端 `types/settings.ts`、`types/workReminder.ts`、`lib/workReminder.ts`、`routes/WorkReminderPopup.tsx`、`components/features/work-reminder/Mascot.tsx`、`settings/WorkHoursSection.tsx`、`App.tsx`、`Settings.tsx`、`globals.css`；版本 `2.30.9` → `2.31.0`

### D-168：备份排除日志 + 日志降噪与 31 天保留（v2.31.0 / T-3126）

- **日期**：2026-11-26
- **场景**：用户反馈「设置 → 数据与备份」生成的备份包体积异常大，且每日日志文件达几十到上百 MB；希望日志超过一个月自动删除。
- **决策**：
  1. **备份跳过数据目录顶层 `logs/`**：日志无恢复价值且体积大；用户项目内同名的 `logs/` 目录仍正常备份（避免误伤项目资料）。
  2. **默认日志过滤压制噪音**：`info,sqlx=warn,hyper=warn,reqwest=warn,tao=warn,wry=warn`；`sqlx::query` 不再逐条打印完整 SQL。需要排查 SQL 时用 `RUST_LOG=info,sqlx=info` 显式开启。
  3. **轮询日志降级**：`reminder_service::check_due` 的每任务过程日志改为 DEBUG，仅「有到期提醒」时保留一条 INFO。
  4. **31 天保留**：文件日志按天滚动 + `max_log_files(31)`，并在启动时按 mtime 清理 31 天前的 `vada.log*`（长期不重启也生效），常量 `LOG_RETENTION_DAYS = 31`。
- **备选方案（未选）**：
  - 按文件大小滚动 / 压缩归档：对本项目收益低，增加实现与排障复杂度
  - 设置页暴露日志级别：增加用户认知成本，默认值已覆盖绝大多数场景
- **影响**：`utils/logger.rs`（默认过滤 + 保留策略，含 2 例单测）、`services/reminder_service.rs`（日志级别）、`backup/zipper.rs`（跳过 `logs/`，含 1 例单测）

### D-169：喝水 + 站立提醒「云朵猫补水站」（v2.32.0 / T-3126）

- **日期**：2026-11-26
- **场景**：用户希望按自定义作息定时提醒喝水（跳过午休），并增加「饮水后 20 分钟起身活动」的站立提醒；要求与作息提醒错开、右下角弹窗 5 秒自动关闭、吉祥物动画有区分、保留完整饮水历史。
- **决策**：
  1. **独立配置**：喝水提醒自带工作时段（默认 09:00–18:00）与午休跳过时段（默认 13:00–14:00），不复用作息搭子的 11:30/14:05，互不影响。
  2. **错峰**：当天首次提醒固定为 `start + 5min`（默认 09:05）；与 09:00/11:30/14:05/18:00 相差 ±3 分钟时跳过该 tick 自动顺延（如 14:05 → 14:08）。
  3. **间隔 / 水量**：间隔默认 30 分钟（UI 10–180）、单次默认 250ml（UI 50–1000），均为 settings 字段。
  4. **站立提醒**：锚定「今日最新一杯水」，默认延迟 20 分钟（5–60 可调）；每条记录只提醒一次（`water_stand_for_log_id`），落在午休 / 下班后不补弹；可单独关闭。
  5. **数据模型**：新建 `water_logs` 表（migration 0025），而非塞进 settings JSON；统计在 Rust 侧按本地日期分组，避免 SQL 时区问题。
  6. **弹窗**：复用作息卡片的 420×189 / 主题令牌 / 双通道范式，位置改为主屏右下角（16px + 48px 任务栏），窗口 `.focused(false)` 且 main.tsx 不主动 setFocus；5 秒自动关闭 + 进度条；`kind = drink | stand` 切换两套吉祥物动画。
  7. **不抢焦点**：右下角 toast 形态，避免打断用户输入。
- **备选方案（未选）**：
  - 与作息搭子共用午休时间：耦合太强，改作息会连带影响喝水。
  - 提醒时间自由列表 / Cron：配置成本高，固定间隔已满足需求。
  - 饮水记录存 settings JSON：无法按天查询历史，故建独立表。
- **影响**：`db/migrations.rs` + `migrations/0025_water_logs.sql`、`db/entities/water_log.rs`、`db/models/water_log.rs`、`db/models/settings.rs`（11 字段）、`services/water_reminder_service.rs`（新增，13 单测）、`commands/water_reminder.rs`（新增 6 命令 + 窗口）、`capabilities/water-reminder.json`、`lib.rs`（state + 60s 轮询 + 命令注册）、前端 `types/settings.ts`、`types/waterReminder.ts`、`lib/waterReminder.ts`、`routes/WaterReminderPopup.tsx`、`components/features/water-reminder/{WaterMascot,StretchMascot}.tsx`、`settings/WaterReminderSection.tsx`、`hooks/useWaterReminder.ts`、`App.tsx`、`main.tsx`、`Settings.tsx`、`globals.css`；版本 `2.31.0` → `2.32.0`

### D-170：提醒卡片停留时长可配置（v2.32.1 / T-3127）

- **日期**：2026-11-27
- **场景**：用户希望喝水 / 站立提醒默认 10 秒关闭、作息搭子默认 5 秒关闭，且三者都可设置。
- **决策**：
  1. 停留秒数放进 settings：`work_reminder_auto_close_seconds`（默认 5）、`water_reminder_auto_close_seconds`（默认 10）、`water_stand_auto_close_seconds`（默认 10）。
  2. 后端在构造 payload 时统一下发 `auto_close_seconds` 并 `clamp(3, 60)`，前端不重复计算规则。
  3. 作息弹窗由「仅手动关闭」改为「按时自动关闭 + 底部倒计时条」，与喝水 / 站立视觉一致。
  4. 倒计时条动画时长由内联 `animationDuration` 驱动（CSS 只负责关键帧），避免为每个秒数生成工具类。
- **备选方案（未选）**：前端全局读取 settings 决定时长（多一次 IPC，且弹窗首帧可能拿不到）；按提醒类型硬编码（不满足「可设置」）。
- **影响**：`db/models/settings.rs`、`services/work_reminder_service.rs`、`db/models/water_log.rs`、`commands/{work,water}_reminder.rs`、`lib.rs`、`types/{settings,workReminder,waterReminder}.ts`、`routes/{Work,Water}ReminderPopup.tsx`、`components/features/settings/{WorkHours,WaterReminder}Section.tsx`、`globals.css`；版本 `2.32.0` → `2.32.1`

### D-171：水提醒贴任务栏 + 日历隐藏周末（v2.32.2 / T-3128）

- **日期**：2026-11-27
- **场景**：① 用户反馈喝水 / 站立提醒弹窗应与作息提醒同尺寸，且底部紧邻 Windows 任务栏；② 希望在设置中关闭周六、周日在「日历-月视图」「日历-周视图」中的显示。
- **决策**：
  1. **尺寸统一**：`work-reminder`、`water-reminder` 三个弹窗（作息 / 喝水 / 站立）统一为 **350×180** 逻辑像素，卡片铺满窗口（无额外留白）；内部图形等比适配（吉祥物 104 → 88、标题 24 → 20、按钮 32 → 28）。
  2. **贴任务栏**：右下角定位改用 `Monitor::work_area()`（已扣除任务栏 / 停靠栏），`y = work_area 底边 - 窗口高度`，即卡片底边与任务栏上沿零间隙；右侧仍留 16px。相比硬编码 48px，可正确适配任务栏在上 / 下 / 左 / 右、自动隐藏与高 DPI。
  3. **日历开关**：settings 新增 `calendar_hide_weekends`（默认 false，serde 默认向后兼容，无需 migration）；前端在 `Calendar` 路由读取后下发给月 / 周视图。
  4. **渲染策略**：月视图过滤掉周六 / 周日格（42 → 30 格，列头 5 个）；周视图过滤周末列（7 → 5 列，`grid-cols-[80px_repeat(5,1fr)]`）；周范围副标题同步截止到周五。任务数据本身不变，仅影响展示。
- **备选方案（未选）**：仅在列上做 `hidden` 隐藏（网格仍占位，出现空白列）；后端过滤任务（会误删周末任务的展示能力，用户关闭开关后无法恢复）。
- **影响**：`commands/water_reminder.rs`、`db/models/settings.rs`、`types/settings.ts`、`routes/Calendar.tsx`、`components/features/calendar/{CalendarMonthView,CalendarWeekView}.tsx`、`components/features/settings/GeneralSection.tsx`、`routes/Settings.tsx` 及相关测试；版本 `2.32.1` → `2.32.2`

### D-172：AI 智能解析匹配项目 + 提前提醒（v2.33.0 / T-3129）

- **日期**：2026-12-02
- **场景**：用户希望快捷录入的 AI 解析能根据输入内容自动判断任务所属项目与提醒时间，例如「下午2:20开景观沟通会，上下横朗」应进入项目「P2303上下横朗」并在 14:10 提醒；任务台输入栏也需要一键 AI 解析；手动创建任务默认截止当天 18:00。
- **决策**：
  1. **项目匹配交给 AI**：解析 prompt 新增 `project_name` 字段，运行时注入当前项目名称列表；AI 只返回列表中的完整项目名，后端再做精确 / 编号 / 包含关系兜底匹配，避免 AI 编造项目。
  2. **手动选择优先**：快捷录入中用户已手动选择项目时不覆盖；仅在未选择（默认收件箱）时应用 AI 匹配结果。
  3. **提醒规则**：AI 识别到明确开始时间时，以 `started_at - 10 分钟` 创建提醒；时间字符串统一转为本地时区 RFC3339，避免 `check_due` 将本地时间误判为 UTC。
  4. **默认截止时间**：无明确截止时，有开始时间则沿用 `started_at + 1h`，否则默认当天 18:00；手动创建（快捷录入 / 任务输入栏）统一默认当天 18:00。
  5. **复用 IPC**：任务台 AI 按钮直接复用 `quick_add_ai_process`（立即创建 + 后台解析更新），不新增命令；前端通过 `task:updated` / mutation 失效刷新列表。
- **备选方案（未选）**：前端做项目模糊匹配（拿不到完整项目语义，跨项目关键词易误判）；AI 直接返回 project_id（模型容易编造 UUID）；新增独立 AI 命令（与快捷录入逻辑重复）。
- **影响**：`ai/prompts.rs`、`commands/ai_extract.rs`、`commands/quick_add.rs`、`hooks/useTasks.ts`、`types/task.ts`、`lib/format.ts`、`components/features/tasks/TaskInputBar.tsx`、`routes/QuickAddWindow.tsx`、`routes/ProjectDetail.tsx` 及相关测试；版本 `2.32.2` → `2.33.0`

### D-173：Web 端移动 PWA 任务台重构（v2.35.0 / T-3130）

- **日期**：2026-12-03
- **场景**：本机 Web 端（`127.0.0.1:1422`）当前只有单页平铺列表与「改状态 / 新增」，无法按「今天 / 收件箱 / 项目 / 已完成」分类，不能编辑任务字段、不能删除，也无法安装到手机主屏。用户希望它像微软 To Do / 滴答清单的手机 App：底部 4 Tab、分类清晰、功能简单。
- **决策**：
  1. **技术路线**：继续原生轻量 SPA（无框架、无构建），但拆分为多文件 ES Module + 独立 CSS，由 Rust `include_str! / include_bytes!` 内嵌并通过 `/assets/*`、`/icons/*` 暴露；CSP 同步收紧为 `script-src 'self'`（新增 `worker-src 'self'`），移除 `script-src 'unsafe-inline'`。
  2. **信息架构**：底部 4 Tab = **今天 / 任务 / 项目 / 我的**。今天页分「已逾期 / 今天到期 / 进行中」；任务页分「全部 / 收件箱 / 本周 / 进行中 / 已完成」并按时间桶分组；项目页按项目浏览；我的页含标签、已完成、垃圾桶、主题、安装、退出。路由使用 Hash，返回键可退回上级。
  3. **编辑能力**：任务详情做完整底部弹层（标题 / 描述 / 项目 / 优先级 / 截止时间 / 标签 / 状态 / 完成 / 删除），快速新增为独立底部弹层；所有写操作携带 `expected_updated_at`，冲突返回 409。
  4. **Web 白名单接口扩展**：新增 `PATCH /api/v1/tasks/:id`（显式字段白名单，不含 status）、`DELETE /api/v1/tasks/:id`（软删除）、`POST /api/v1/tasks/:id/restore`、`GET /api/v1/web/statuses`（状态字典）；`GET /api/v1/tasks` 支持 `deleted=true`；`POST /tasks` 修复 `inbox = project_id.is_none()` 并支持 `description` / `tag_ids`。不新增设置 / AI / 附件 / 备份等任何路由。
  5. **清空语义**：`TaskUpdate` 增加 `clear_description / clear_due_date / clear_project_id`，由 `TaskService::update` 处理（`clear_project_id` 同时置 `inbox = 1`）；同时修复桌面端编辑「清空字段无效」问题。
  6. **离线策略**：PWA 应用壳由 Service Worker 缓存；`/api/*` 不缓存；业务数据用 `localStorage` 快照做只读兜底，**不做离线写队列**。退出登录时清空本地快照。
  7. **图标**：由现有 `src-tauri/icons/icon.png`（512）缩放生成 192 / 180 / 32 并提交为静态资源，不引入图像处理依赖。
  8. **测试**：纯逻辑（日期 / 视图归类 / 时间桶 / 排序 / 分组 / 搜索 / 计数）放 `assets/utils/**/*.test.js` 由 Vitest 覆盖；后端补 `asset_for`、PATCH 校验、清空语义、`deleted` 查询单测。
- **备选方案（未选）**：引入 React/Vite 单独构建移动端（与 Tauri 前端构建耦合、包体与复杂度上升）；直接改现有单文件 `app.html`（550 行已到维护上限，无法承载 4 Tab + 弹层）；做离线写队列（冲突合并复杂、收益低）。
- **影响**：`src-tauri/src/api/web/{mod.rs,handlers.rs,assets.rs,app.html,manifest.webmanifest,sw.js}`、`src-tauri/src/api/web/{assets,icons}/**`、`src-tauri/src/db/models/task.rs`、`src-tauri/src/services/task_service.rs`、`vitest.config.ts` 及相关测试；`docs/{PLAN,TASKS,ChangeLog,API}.md`、`README.md`；版本 `2.33.0` → `2.35.0`

### D-174：Web 端局域网访问开关 + 设置页重置口令（v2.35.0 / T-3130-10）

- **日期**：2026-12-03
- **场景**：Web 端固定监听 `127.0.0.1:1422`，手机等局域网设备输入 `本机IP:1422` 无法访问；同时首次设置的口令在忘记后无法在桌面端重置，只能删库或改文件。
- **决策**：
  1. **监听地址配置化**：`Settings` 新增 `web.lan_enabled`（默认 `false`）。`false` → `127.0.0.1:1422`；`true` → `0.0.0.0:1422`。旧 DB 缺字段 serde 兜底 `false`，不破坏现有用户。
  2. **运行时重启而非要求重启应用**：把 Web 启动逻辑重构为 `WebServer { start / stop / addr }`（`oneshot` 优雅关闭），句柄存入 `AppState.web_server`；切换开关时停旧起新，SSE 广播通道（`AppState.web_events`）复用，不丢订阅。
  3. **新增 IPC 命令**（仅桌面端可用，不对外暴露）：
     - `web_config_get` → `{ lan_enabled, port, password_set, urls, lan_ip }`
     - `web_config_set(lan_enabled)` → 持久化 + 重启 Web 服务；绑定失败自动回滚配置
     - `web_password_set(password)` → 复用 Argon2id 写入 `web_auth`，成功后重启 Web 服务使旧会话全部失效
  4. **局域网 IP 探测**：`UdpSocket::connect("8.8.8.8:80")` 读取 `local_addr`（不发包、无新依赖），用于展示 `http://<IP>:1422`。
  5. **安全边界**：开关默认关闭；开启时设置页显示风险提示；认证仍为管理口令 + HttpOnly Cookie + 登录限流 + CSRF 校验，未新增任何匿名接口。
- **备选方案（未选）**：固定监听 `0.0.0.0`（默认暴露面过大）；要求重启应用才生效（体验差）；新增独立端口 / 反向代理（超出本机工具定位）。
- **影响**：`db/models/settings.rs`、`api/web/{mod.rs,auth.rs}`、`commands/{web.rs,mod.rs}`、`lib.rs`（AppState / 启动 / 命令注册）、`src/components/features/settings/{WebSection.tsx,SettingsSidebar.tsx,index.ts}`、`src/routes/Settings.tsx`、`src/types/settings.ts` 及相关测试；版本仍为 `2.35.0`（同日合并）

### D-175：任务编辑支持粘贴图片附件（v2.36.0 / T-3131）

- **日期**：2026-12-15
- **场景**：用户反馈任务编辑对话框里粘贴截图没有入口，只能先存成文件再「选择文件上传」；同时附件上传失败时界面无任何提示，表现为「点了没反应」。粘贴多张同名截图（如 `image.png`）还存在同名覆盖风险。
- **决策**：
  1. **新增二进制上传 IPC**：`attachment_upload_bytes(AttachmentBytesInput { project_id, task_id, category, file_name, data })`。前端把剪贴板图片读成 `Uint8Array` 后传字节数组，后端直接落盘，不再要求先有临时文件。
  2. **时间戳命名**：粘贴图片统一存为 `image_<YYYYMMDD_HH_MM_NNN>.<ext>`（复用 `attachment_stamp()`），扩展名从建议文件名推断、异常回退 `png`；同一毫秒撞名再走 `resolve_unique_dest` 兜底，绝不覆盖已有文件。
  3. **前端入口**：`TaskFormDialog` 的滚动容器挂 `onPaste`，仅拦截 `image/*` 条目；新建模式（任务无 id）提示「请先保存任务，再粘贴图片」；上传成功后靠 TanStack Query 失效自动刷新附件列表。
  4. **错误可见化**：`AttachmentPanel` 的上传 / 选文件异常统一 `toast.error`，不再静默吞错。
  5. **复用而非重复**：`upload` 与 `upload_bytes` 共用 `resolve_base_path`（收件箱 / 项目目录）与 `insert_row`（写库）两个私有方法，保持单函数 ≤ 50 行。
- **备选方案（未选）**：前端用 `plugin-fs` 写临时文件再走 `attachment_upload`（需扩大 fs scope，且多一步清理）；只写剪贴板文本到描述（图片无法预览）。
- **影响**：`db/models/attachment.rs`、`services/attachment_service.rs`、`commands/attachment.rs`、`lib.rs`（命令注册）、`types/attachment.ts`、`hooks/useAttachments.ts`、`lib/clipboardImages.ts`、`components/features/tasks/TaskFormDialog.tsx`、`components/features/attachments/AttachmentPanel.tsx` 及相关测试；版本 `2.35.0` → `2.36.0`

### D-176：悬浮球透明窗口点击穿透（v2.36.1 / T-3132）

- **日期**：2026-12-15
- **场景**：悬浮球窗口为 240x240（给右键菜单留空间），球体仅 64x64。透明 webview 的整窗都会拦截鼠标，导致球体周围一大片区域点不到桌面 / 其他应用，用户感知为「透明框」。
- **决策**：
  1. **轮询 + 动态忽略鼠标事件**：后端线程每 40ms 读取 `AppHandle::cursor_position()` 与窗口 `outer_position/outer_size`，鼠标在左上 64x64 球体区域时 `set_ignore_cursor_events(false)`，否则 `true`（点击穿透）。窗口尺寸保持 240x240，避免菜单裁剪。
  2. **菜单态同步**：新增 IPC `floating_ball_set_menu_open(open)`；菜单展开时整窗可交互（菜单需要点击），关闭后恢复「仅球体可点」。隐藏 / 重新弹出时后端强制复位，防止状态残留。
  3. **窗口失焦 / 指针移出兜底**：前端在 `blur` 与 `pointerleave` 时关闭菜单，避免穿透后「点击外部无法关菜单」导致菜单常驻。
  4. **不选缩小窗口方案**：把窗口缩到 64x64 再按需放大虽然简单，但菜单在屏幕右 / 下边缘会被裁剪，且拖动到屏幕边缘后菜单不可用，属于新回归。
- **备选方案（未选）**：缩小窗口 + 菜单时 resize（边缘裁剪回归）；独立菜单子窗口（新增窗口 / 路由 / IPC，复杂度高）；Windows 分层窗口逐像素命中（Tauri 无稳定 API）。
- **影响**：`src-tauri/src/commands/floating_ball.rs`（轮询线程 + 新命令 + 状态复位）、`lib.rs`（命令注册）、`src/routes/FloatingBall.tsx`（菜单态 IPC + 移出兜底）、`src/routes/__tests__/FloatingBall.test.tsx`；版本 `2.36.0` → `2.36.1`

### D-177：工作台页面 UI 美化与非对称 Bento 重构（v2.37.0 / T-3133）

- **日期**：2026-12-16
- **依据**：`docs/20261216 工作台UI美化.md`（V2 多主题适配方案）
- **场景**：工作台色彩硬编码分裂（emerald / destructive 纯红）、顶部栏右侧大片空白、KPI 卡片偏高右侧空洞、补水站通栏导致 7 天柱状图被拉扁、项目总览盒中盒且 100% 已完成项目占满视口、周报卡缺少转化入口、今日待办无快捷录入。
- **决策**：
  1. **四层非对称布局**：TopBar（问候 · 工作台 + 日期周次 + 搜索触发器 + 新建任务）→ 紧凑 KPI 条（左文右视/右控，高度收紧约 30%）→ 主体 7:5 双栏（左今日待办；右项目总览 + 云朵猫补水站上下堆叠）→ 窄屏自动降级 2×2 / 单栏。
  2. **严格主题 Token**：移除所有硬编码颜色（emerald-600、PRIORITY_COLORS 等），统一走 `primary / destructive / success / muted / border` CSS 变量；KPI 卡片 2 用 SVG 迷你环形进度、卡片 3 逾期 >0 时低透明度珊瑚红底、卡片 4 增加「去生成 / 查看」胶囊入口。
  3. **今日待办增强**：内联快捷录入（`useCreateTask`，默认当天 18:00）；任务按「已逾期 / 今日计划」分组；复选框改为主色边框；悬浮显示「打开任务 / 打开项目」微操作（Radix Tooltip）；底部「已完成 (N)」折叠区（不新增后端接口，链接到任务台已完成视图）。
  4. **项目总览去盒中盒**：移除行外框改 hover 高亮；按「有逾期 > 有待办 > 未达 100%」智能排序并限制 5 条；进度条 4px，100% 项目用 `success/70`。
  5. **补水站双区紧凑化**：上半区环形进度 + 累计/杯数 + 主色圆润按钮；下半区 7 天柱状图带 Radix Tooltip（日期 + ml）；颜色全部走 primary token。
  6. **新增通用组件**：`components/ui/tooltip.tsx`（基于已安装的 `@radix-ui/react-tooltip`）；`Progress` 增加可选 `indicatorClassName`。
- **备选方案（未选）**：修改后端 dashboard 返回已完成任务列表（违反「不改后端接口」约束）；引入图表库（体积过大，纯 CSS/SVG 已足够）。
- **影响**：`src/routes/Dashboard.tsx`、`src/components/features/dashboard/{DashboardKpiStrip,DashboardTodoCard,DashboardProjectsCard}.tsx`、`src/components/features/water-reminder/WaterStationCard.tsx`、`src/components/ui/{tooltip.tsx,progress.tsx}`、`src/routes/__tests__/Dashboard.test.tsx`；版本 `2.36.1` → `2.37.0`

### D-178：项目模块（总览 + 详情 6 Tab）UI 重构与体验优化（v2.38.0 / T-3134）

- **日期**：2026-12-16
- **依据**：`docs/20261216 项目UI美化.md`
- **决策**：
  1. **详情页瘦身**：移除顶部两张信息大卡，摘要并入 TopBar 副标题（状态徽章、类型 · 阶段、4px 进度条 + `completed/total · rate%`、待办 / 逾期）；Tab 改为一体化下划线样式（激活态 `border-primary`）。
  2. **内容宽度分层**：任务 / 文档 Tab 全宽；基本信息 / 合同与收款最大宽度 1040px；复盘 / 备忘录最大宽度 960px 居中，避免宽屏拉伸。
  3. **基本信息档案卡**：左 7 列两栏键值对（代号 / 类型 / 客户 / 阶段 / 起止日期 / 物理路径含打开与复制按钮 / 备注），右 3 列等高等视觉封面区（点击上传 / 更换 / 点击放大，复用 `attachment_upload` + `updateProject`）。
  4. **任务栏去冗余**：`TaskInputBar` 新增 `hideProjectSelect`，项目详情内改为当前项目微标签，不再出现「选择项目」下拉。
  5. **合同与收款统一**：`PaymentSection` 四张统计卡去掉绿色外圈 / 硬编码色，统一主题边框与表面，仅通过图标 / 数值语义轻微区分；`AttachmentPanel` 通栏按钮收敛到标题栏右侧紧凑按钮，空态为约 100px 虚线拖拽上传区（点击 / 拖入 / 多选），有附件后展示紧凑文件列表。
  6. **总览页工具条与卡片**：新增状态（进行中 / 已归档 / 全部）、分类胶囊、搜索、排序（默认 / 有待办优先 / 按编号）；卡片统一三段式结构（标题 + 类型/阶段低饱和标签；客户固定节奏行；底部统一进度区，无任务显示「暂无关联任务」）；侧栏项目分类标签弱化为色点 + 低饱和文字。
  7. **文档 / 复盘 / 备忘录**：文档面板去盒中盒边框堆叠并撑满可用高度；复盘与备忘录发布卡统一动态卡片质感，心情胶囊未选中低饱和、选中主色，录制时间线节点；移除 `emerald / amber / bg-black / text-white` 等硬编码颜色，全部主题化。
- **备选方案（未选）**：改后端接口返回已完成任务列表 / 增加筛选参数（约束明确保持接口不动，全部前端过滤排序）；拖拽上传依赖后端新增接口（复用现有 `attachment_upload`，拖入无本地 path 时提示点击上传）。
- **影响**：`src/routes/{Projects,ProjectDetail}.tsx`、`src/components/features/projects/{ProjectsSecondaryPanel,ProjectReviewsPanel,ProjectNotesPanel,DocEditor,DocVersionsDialog,ColorPicker}.tsx`、`src/components/features/payments/PaymentSection.tsx`、`src/components/features/attachments/AttachmentPanel.tsx`、`src/components/features/tasks/TaskInputBar.tsx` 及相关测试；版本 `2.37.0` → `2.38.0`

### D-179：任务台 UI 重构与视觉优化（v2.39.0 / T-3135）

- **日期**：2026-12-16
- **依据**：`docs/UI美化/20261216 任务台UI美化.md`
- **决策**：
  1. **项目视图 5 层去边框**：保留 `年 → 周 → 项目 → 状态 → 任务` 五层结构与每周已完成任务展示；年份改为无框加粗章节行（汇总任务/已完成数），周为唯一主卡片（圆角边框 + 阴影 + 进度条 + 复制本周完成清单按钮），项目用细分割线 + 色点/完成度，状态用左侧树形引导线，状态触发完成的小对勾图标。
  2. **已完成可读性**：`TaskItem` 新增 `highlightCompleted`，周复盘下已完成任务去掉 `opacity` 压暗与删除线，仅标题轻微弱化 + 主色勾选；已完成 / 已取消折叠区默认收起（`DEFAULT_COLLAPSED` 全 true），避免淹没活跃任务。
  3. **区分自定义 Emoji 与系统图标**：新增 `SystemStatusIcon`，5 个标准状态（含 doing / in_progress / todo 别名）统一 Lucide 图标；`html.theme-animal-island` 动森主题保留专属 Emoji；自定义状态保留用户 Emoji。任务列表、看板列头、周复盘状态分组统一接入。
  4. **列表 / 看板主题化**：TaskItem 改单行紧凑布局 + 右侧对齐信息行（状态 / 项目 / 优先级 / 时间 / 提醒 / 标签）+ 悬浮编辑/删除；优先级胶囊主题化且已完成降饱和；看板列头去大面积色块改 `bg-secondary/25` + 浅边框，提醒/优先级颜色改用 `primary / destructive / secondary`。
  5. **标签侧栏**：Emoji 使用固定 `h-5 w-5` 居中槽，名称 + Emoji 融入基于标签色的低透明微胶囊（`color-mix`），移除外侧孤立色点列。
  6. **测试兼容**：更新 CompletedTaskSection（默认收起语义）、Tasks route（默认仅活跃任务）、KanbanView（Lucide + 动森主题双断言）测试，并新增 ProjectView 5 项回归测试。
- **备选方案（未选）**：保留 `opacity-70 + line-through` 弱化已完成（用户明确要求清晰可读）；把用户自定义 Emoji 也替换为图标（违反约束 2）。
- **影响**：`src/components/features/tasks/{ProjectView,TaskItem,KanbanView,KanbanCard,CompletedTaskSection,TagTreeItem,SystemStatusIcon}.tsx` 及相关测试；版本 `2.38.0` → `2.39.0`

### D-180：复盘中心 UI 重构与体验优化（v2.40.0 / T-3136）

- **日期**：2026-12-16
- **依据**：`docs/UI美化/20261216 复盘UI美化.md`
- **决策**：
  1. **顶栏整合周期导航**：Radix Tabs 根节点上移至页面根，`TabsList` 与新建的 `< 当前周期 >` 步进器 + 「回到本期」放入 `TopBar` 右侧；切换周期类型重置为当期；历史项点击直接载入该周期。
  2. **纯函数周期工具**：`lib/review.ts` 新增 `shiftPeriodKey`（日 / ISO 周 / 月 / 年翻页）、`REVIEW_PLACEHOLDERS`、`formatFocusDuration`（>=60 分钟转 `117.5 小时`）与 `formatFocusMinutesExact`（Tooltip 精确千分位分钟）。
  3. **复盘编辑器重构**：三张浅底数据子卡 + 图标底衬；专注时长 Tooltip、平均能量来源说明；心情线性图标 + 主色选中胶囊微缩放；笔记占位按周期动态切换 + 结构模板；Textarea 默认柔和边框仅 focus-visible 显示主色环；AI 润色胶囊按钮（加载 / 无笔记禁用）、产品化占位文案、一键复制；保存栏左侧状态提示。
  4. **双栏等高**：容器最大宽度 1100px，`lg:grid-cols-[7fr_5fr] items-stretch`；左右卡片 `h-full flex flex-col`，右侧历史列表内部局部滚动。
  5. **历史卡片**：卡片质感展示周期 / 心情标签 / 两行摘要 / 完成数与 AI 总结标记；删除底部晦涩提示，空态引导用 `< >` 补写历史。
  6. **主题化**：移除 `text-orange/blue/purple` 等硬编码统计图标色，所有表面 / 边框 / 胶囊 / 按钮走语义变量与 `--primary`；不修改后端接口。
- **备选方案（未选）**：新增后端"当期完成任务明细"接口（约束明确边界不动，暂不引入新查询）。
- **影响**：`src/routes/Review.tsx`、`src/components/features/review/DailyReviewSection.tsx`、`src/lib/review.ts` 及相关测试；版本 `2.39.0` → `2.40.0`

### D-181：报告中心 UI 重构与体验优化（v2.41.0 / T-3137）

- **日期**：2026-12-16
- **依据**：`docs/UI美化/20261216 报告UI美化.md`
- **决策**：
  1. **顶部与工具栏去重**：报告数量收敛为 Tab 内角标、移除顶栏统计胶囊；模板管理 Tab 条件隐藏 `ProjectScopePicker`；删除生成栏重复日期区间胶囊；生成模式选择收敛为「模板 / AI」+ 动态主按钮（`生成周报` / `AI 生成周报`）。
  2. **目录列表元信息**：`ReportHistoryPanel` 第二行改为 `更新 time · 项目` 与 AI 标记，不再重复周期日期；数字统一 `tabular-nums`。
  3. **阅读区**：去掉预览内层边框，`ReportPreview` 将 ISO 长时间戳格式化为 `YYYY-MM-DD HH:mm`；`ReportViewer` 统一 `设为定稿 / 恢复草稿 / 导出 / 复制 / 删除` 按钮规范与图标。
  4. **模板管理**：移除重复次级编辑栏与占位符独立 Tab；预览态保留 `{{key}}` 并通过 `highlightPlaceholders` 渲染为主色浅底胶囊；源码态右侧新增可折叠 `PlaceholderPicker` 面板，支持光标位置插入。
  5. **多主题兼容**：`.vada-status-chip[data-status=final]` 改用 `success` 语义色，`.vada-ai-highlight` 改用 `--primary` 渐变，变量胶囊使用 `bg-primary/10 text-primary`，移除硬编码紫 / 琥珀色。
  6. **接口边界**：仅前端展示层调整，复用现有 TanStack Query Hooks 与 Zustand 状态，不修改 Rust/Tauri 后端接口。
- **备选方案（未选）**：新增后端报告时间格式化字段（约束禁止改接口，前端展示层处理即可）；保留占位符独立 Tab（与源码编辑割裂，已合并为侧栏）。
- **影响**：`src/routes/Reports.tsx`、`src/components/features/reports/{AutoGenerateButton,ReportHistoryPanel,ReportViewer,ReportPreview,TemplateManagerTab,PeriodRangePicker,PlaceholderPicker,ReportList}.tsx`、`src/styles/globals.css` 及相关测试；版本 `2.40.0` → `2.41.0`

---

### D-182：通知弹窗不抢焦点 + 任务台项目选择支持搜索（v2.42.0 / T-3138）

- **日期**：2026-12-23
- **决策**：
  1. **通知弹窗不激活窗口**：任务提醒 / 稍后提醒 / 作息提醒 / 喝水提醒统一在 Tauri 构造器设置 `.focused(false).focusable(false)`（Windows 映射 `WS_EX_NOACTIVATE`），移除复用路径 `set_focus()`；前端 `src/main.tsx` 仅 `main` / `quick-add` 在 mount 后调用 `setFocus()`，其余窗口（含悬浮球）只 `show()`。
  2. **任务台项目选择可搜索**：新增 `ProjectCombobox`（Radix Popover + 搜索框 + 过滤列表 + ↑/↓/Enter/Esc），按项目名 / 编号子串过滤，保留「收件箱」项；选中后焦点交还任务输入框。
  3. **接口边界**：仅复用现有 `projects` 列表与 `TaskInputBar` 状态，不新增 IPC / API / MCP 端点。
- **备选方案（未选）**：沿用 Radix Select（不支持输入搜索）；改用 `win.show()` 前临时 `set_focusable(false)`（时序脆弱，构造期一次设置更稳）。
- **影响**：`src-tauri/src/commands/{reminder,work_reminder,water_reminder}.rs`、`src/main.tsx`、`src/components/features/tasks/{ProjectCombobox,TaskInputBar}.tsx` 及相关测试；版本 `2.41.0` → `2.42.0`

---

### D-183：项目备忘录倒序展示修复（v2.42.1 / T-3139）

- **日期**：2026-12-25
- **决策**：
  1. **年月分组按数值倒序**：`ProjectNotesPanel` 的 `groupByYearMonth` 不再用 `label.localeCompare`（会把「2026 年 12 月」排在「2026 年 7 月」之后），改为解析 `YYYY-M` 键按年、月数值倒序。
  2. **组内按创建时间倒序**：每个分组内的备忘录按 `created_at` 时间戳倒序排列，不再依赖后端返回顺序。
  3. **接口边界**：仅前端展示层排序调整，后端 `ProjectNoteService::list` 仍按 `created_at` 倒序返回，不新增 IPC / API / MCP 端点。
- **备选方案（未选）**：改后端返回结构（接口契约变动成本高）；只在后端排序（分组与组内顺序仍受前端字符串排序影响）。
- **影响**：`src/components/features/projects/ProjectNotesPanel.tsx` 及相关测试；版本 `2.42.0` → `2.42.1`

---

## 八、风险与缓解

| 风险              | 影响  | 缓解                       |
| --------------- | --- | ------------------------ |
| M2 工作量超 W3-W4 | 中   | 先做排序 / 筛选 / 看板（M2-A），其他延后 |
| Tauri 附件上传 IO  | 中   | 使用 `tokio::fs` 异步 IO，避免阻塞    |
| 测试覆盖率过低      | 低   | 纯函数先 100%，UI 逐步补           |
| Tailwind 升级 v4 | 低   | 当前锁定 v3.4，v4 升级留 M5         |
| M3 报告生成复杂度   | 中   | 先做周报模板，月报 / 年报复用           |
| M4 备份与同步      | 中   | 简化版（仅 ZIP + 手动同步）         |
| M5 性能优化 ROI  | 低   | 优先修 Bug，性能次之              |

---

## 七、M6 详细计划（W10）：RESTful API 接入（v2.9.0）

### 7.1 范围

- **后端 Axum 0.7 服务**（T-2010）
  - 7 资源路由（projects / project_notes / project_reviews / tasks / sub_tasks / tags / payment_nodes / health）
  - Bearer Token 鉴权中间件（与 `settings.api.tokens` 列表比对）
  - 统一错误响应 `{ error: { code, message } }` + 4 类错误码
  - ApiServer 生命周期管理（start / stop / restart via `api_server_restart` IPC）
  - 与 Tauri IPC 复用相同 service 层（DTO 完全一致）
- **Token 管理 IPC**（T-2011）
  - `api_token_create` / `api_token_toggle` / `api_token_delete` / `api_server_restart`
  - Settings 模型 `ApiConfig` / `ApiToken`（serde default 向后兼容）
- **前端 ApiSection UI**（T-2012）
  - 总开关 + 端口（1024-65535）+ 绑定地址（127.0.0.1 / 0.0.0.0）
  - 0.0.0.0 安全警示
  - 服务状态指示（运行中 / 未启动 / 配置已修改待重启）+ 立即重启
  - Token 管理（生成 / 启用 / 禁用 / 删除）+ 一次性完整展示弹窗（复制 + "我已保存"勾选）
  - 9 分类设置侧边栏（新增 "API 接入" Plug 图标）
- **前端 vitest 测试**（T-2013）：ApiSection 21 用例 + useApiTokens maskToken 5 用例
- **API 文档**（[docs/API.md](file:///d:/Code/Rust/Vada/docs/API.md) 491 行）：启用方式 / 鉴权 / 错误 / 通用约定 / 8 类端点 / curl 示例

### 7.2 M6 验收标准

- ✅ API 服务可启动 / 停止 / 重启（端口冲突时返回明确错误）
- ✅ Bearer Token 鉴权生效（缺失 / 无效 / 禁用 Token 均返回 401）
- ✅ 7 资源 CRUD 端点全部可用（与 IPC 返回结构一致）
- ✅ 0.0.0.0 绑定时显示安全警示
- ✅ Token 创建时一次性完整展示 + 必须勾选 "我已保存" 才能关闭
- ✅ API 手册覆盖全部端点（含 curl 示例）
- ✅ `pnpm tsc -b` / `pnpm test:run`（1109 通过）/ `cargo check` / `pnpm build` 全部通过

### 7.3 风险

| 风险         | 等级 | 缓解                              |
| ---------- | -- | ------------------------------- |
| 端口冲突      | 中 | 启动失败返回明确错误 + 前端展示给用户；推荐用户改 1421/8080 等 |
| Token 泄露  | 高 | 默认绑定 127.0.0.1；0.0.0.0 时显示警示；Token 仅创建时显示一次 |
| 长期运行的 API 服务内存累积 | 中 | 复用 `db` / `sea` 连接池；不创建新连接 |
| Axum 引入增大包体积 | 低 | axum + tokio 增量约 1-2MB（Release LTO 后） |

---

## 九、下一步

- **当前已完成（v1.2.0）**：
  - ✅ M0：需求 / 计划 / 文档
  - ✅ M1：基础设施 + 项目管理
  - ✅ M1.5：AI 接入骨架
  - ✅ M2：任务台增强（视图 / 排序 / 筛选 / 专注 / 能量 / 附件）
  - ✅ M3-A：合同与收款
  - ✅ M3-B：复盘中心
  - ✅ M3-C：报告生成
  - ✅ T-901：AI 上下文注入（v1.2.0 内吸收）
  - ✅ T-902：任务详情面板（v1.2.0 内吸收）
  - ✅ T-904：窄导航栏主题适配（v1.2.0 内吸收）
  - ✅ 工作台去二级面板（v1.2.0 内吸收）
- **M3-D（资料库 / 全局搜索）**：可作为下一阶段启动点
  - T-801：全局搜索（跨项目 / 任务 / 附件）
  - T-802：项目内资料按子目录组织
  - T-803：跨项目标签筛选
- **M4（AI 深度集成 / 备份 / 通知 / 调度）**：
  - AI 风险扫描 / 自然语言查询 / AI 周报生成
  - 一键备份（zip-rs）+ 定时备份 + 恢复
  - 桌面通知（任务到期 / 复盘提醒）+ tokio 调度
- **M5（打包优化 / Bug 修复 / 文档收尾）**：
  - LTO = fat / opt-level = 3 / strip = true
  - NSIS 安装包 < 30MB / 冷启动 < 3s
  - 完整用户手册 + API 文档
- **M6（RESTful API 接入，W10）**：v2.9.0 完成
  - Axum 0.7 + Bearer Token + 7 资源路由 + 完整 API 文档
- **M-AI-Enhance（AI 助理增强，W11）**：v2.11.0 完成
  - 工具调用 12 个 CRUD（T-3001）
  - 灵魂三件套 SOUL/AGENTS/USER（T-3002）
  - 长期记忆持久化 + 自动注入（T-3003）
  - 技能系统 Markdown + / 触发（T-3004）
  - 多对话历史 DB + 上下文压缩（T-3005）
  - 「前往配置」跳转修复（T-3006）
- **M-CLI（命令行工具，W12）**：v2.10.1 完成
  - vada-cli 独立 sidecar 二进制 + 14 个子命令
  - 共享 SeaORM 业务 service 层（DB 直连，无 IPC 往返）
  - 通过 `--db-path` / `VADA_DB_PATH` 覆盖 DB 路径
- **M-UX（体验优化集，W13）**：v2.11.10 完成
  - 退出登录无二次确认
  - 数据目录统一到 `%AppData%\Vada`
  - 4 个路由副标题移除
- **M-Perf（启动 / 内存优化，W14）**：v2.11.12 完成
  - 窗口 `visible: false` + 双 RAF 后 show（避免黑屏）
  - 11 个路由 `React.lazy` + Suspense（首屏 274 KB / gzip 87 KB）
  - Rust `setup()` 异步化（API / 技能 / 提醒 / 快捷键后台 spawn）
  - TanStack Query `gcTime` 5min → 2min
- **M-Backup（备份恢复重做，W15）**：v2.12.0 → v2.12.2 完成
  - 3 Card 布局（数据目录 / 备份 / 恢复）
  - 整盘备份（覆盖 data_dir 全部子目录）+ 最近 20 条路径历史
  - 分阶段恢复（解压→标记→重启后替换，规避 SQLite 文件锁）
- **M-MCP（Model Context Protocol 接入，W16）**：v2.13.0 完成
  - Streamable HTTP + JSON-RPC 2.0 MCP 服务（共享 1421 端口 + Bearer Token）
  - 17 个 AI 工具（与 AI 助理共享 `ToolRegistry`）
  - 设置 → MCP 工具：启用 / 端点 URL / Claude Desktop 配置示例 / CORS / Origin 白名单
  - 完整 `docs/MCP.md` 设计与使用手册（4 客户端配置 / 远程连接 / 安全 / FAQ）
- **M-ContextMenu（任务右键菜单 4 项增强，W17）**：v2.14.0 完成
  - 任务右键菜单新增 4 个子菜单：提醒 / 优先级 ▸（4 色旗子 P0-P3） / 标签 ▸（树形分组 + 已选加勾 + 计数徽章） / 开始专注 ▸（番茄钟 / 自由计时）
  - 抽 `useTaskActions` hook 封装专注启动流程，TaskItem / KanbanCard 复用
  - `KanbanCard` 从 `KanbanView` 拆出（617 → 575+263），符合 CLAUDE.md「单文件 ≤ 500 行」
  - handler **下沉到叶子节点**（TaskItem / KanbanCard 内部实现，TaskContextMenu 保持纯 UI 组件），详见 D-122
  - 5 个视图（列表 / 看板 / 项目 Tab / 项目详情 / 日程）右键菜单完全一致
  - 47 个新测试（1224/1224 通过），`pnpm tsc -b` 0 错误
- **M-Reminder（任务提醒 + 准点提醒联动 + 项目/标签任务数量，W18）**：v2.15.0 完成
  - 需求 1：编辑任务中可设置提醒时间（`TaskFormDialog` 集成 `useReminder`，3 个视图 Tasks / Calendar / ProjectDetail 统一接口）
  - 需求 2：带 due_date 的任务自动创建准点提醒（`task_service::maybe_create_default_reminder`，fail-soft，不覆盖已有）
  - 需求 3：闹钟图标（`TaskItem` / `KanbanCard` 集成 `useReminder`，点击打开 `ReminderDialog`，`stopPropagation` 不触发 `onOpenDetail`）
  - 需求 4：项目 / 标签显示任务数量（`task_count` 字段，DTO 扩展 + 单条 SQL GROUP BY 避免 N+1）
  - MCP 工具描述 + CLI `--help` 同步更新
  - **D-123**：准点提醒联动策略 + active 类任务数 + list 单条 SQL
  - 20 个新测试（1244/1244 通过），`cargo test --lib` 438/438，`pnpm tsc -b` 0 错误
- **M-Reminder-v2（时间字段升级 + 准点提醒语义重定义 + 侧边栏任务数量，W18）**：v2.16.0 完成
  - 需求 1：**准点提醒源头从 due_date 改为 started_at**（`maybe_create_default_reminder(due)` → `maybe_create_default_reminder(start)`）
  - 需求 2：**DateTimePicker 组件**（`src/components/ui/DateTimePicker.tsx`，320+ 行，替代 `<input type="datetime-local">`，3 个时间字段统一交互）
  - 需求 3：**当天提醒仅显示时分**（`formatReminderTime` 函数，当天 → `HH:mm`，非当天 → `MM-DD HH:mm`）
  - 需求 4：**侧边栏 5 视图任务数量**（`count_by_view` 方法 + `TaskViewCounts` DTO，IPC/API/CLI/MCP 4 端同步；`TasksSecondaryPanel` 徽标）
  - **D-124**：准点提醒源头改为 started_at + DateTimePicker 替代 + 提醒显示优化 + 侧边栏 5 视图
  - TaskFormDialog 测试从 4 个旧用例（due_date 联动）重写为 4 个新用例（started_at 联动 + UI 交互）
  - 1 个新测试（1245/1245 通过），`cargo test --lib` 439/439，`pnpm tsc -b` 0 错误
- **M-UXPolish（侧边栏圆点精简 + 快捷录入桌面选中文本抓取 + DateTimePicker 滴答清单式快选，W18）**：v2.17.0 完成
  - 需求 1：**删除侧边栏收件箱圆点**（`TasksSecondaryPanel.tsx` 移除 `INBOX_COLOR` 圆点 JSX + import）
  - 需求 2：**Pull 模式抓取桌面选中文本**（`utils/selection.rs` 模拟 Ctrl+C + 剪贴板备份/恢复；`lib.rs` 全局快捷键 handler 先抓后 show；`QuickAddWindow.tsx` listen `quick-add:selection` 事件填入输入框）
  - 需求 3：**DateTimePicker 滴答清单式快选**（`computeQuickTimeOptions` 计算 6 个半点/整点 + `handleQuickPick` 快选即定 + `hasTimeSet` 只选日期默认 09:00）
  - **D-125**：Pull 模式选中文本抓取 + DateTimePicker 滴答清单式快选 + 只选日期默认 9:00
  - 新增 `windows = "0.62"` 依赖（仅 target.windows），5 个 DateTimePicker 新测试用例
  - `pnpm tsc -b` 0 错误，`cargo check` 0 警告，`pnpm test:run` + `cargo test --lib` 全绿
- **M-UXPolish-fix1（DateTimePicker 弹窗紧凑化，W18）**：v2.17.1 完成
  - 修复 v2.17.0 引入的问题：弹窗内容总高度过大，向下弹出时底部"清除/取消/确定"按钮被屏幕边缘遮挡
  - 日历网格 `aspect-square` → `h-6`（6 行省 ~60px，关键优化）
  - 内边距 `p-3` → `p-2.5`；新增 `max-h-[85vh] overflow-y-auto` 兜底
  - 区块间距 `mb-2` → `mb-1.5`；按钮高度普遍 `h-7` → `h-6` / `h-5`
  - **D-125.4**：纯样式紧凑化，累计省下 ~94px（弹窗总高度从 ~480px 降到 ~386px）
  - `pnpm test:run DateTimePicker` 5/5 + `TaskFormDialog` 15/15 不回归
- **M-MCPDescFix（MCP create_task 工具描述精简，W18）**：v2.17.2 完成
  - 修复 v2.16.0 引入的问题：MCP `create_task` 工具描述过长（~700 字），LLM 把"明确时间"错放到 `due_date` 而非 `started_at`，导致准点提醒未建立
  - 精简策略：3 条规则 + 2 个示例 + 1 段反幻觉（~250 字）
  - CLI / API / IPC 路径无代码改动（v2.16.0 已在 `TaskService::create` 实现联动）
  - **D-127**：MCP 工具描述精简策略
  - `cargo test ai::tools::task` 15/15 + `services::task_service` 20/20 不回归

---

**计划版本**：v2.30.0（T-3107 任务评论 + D-150 决策）
**编制**：皮皮战士 协助 T 先生
