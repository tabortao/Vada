# 任务标签功能（v2.6.23）— 收尾计划（T-1077.6 + T-1078）

> 制定日期：2026-07-16（续作）
> 上一份计划：[`.trae/documents/plan-tags-v2.6.23-finalize.md`](file:///d:/Code/Rust/Vada/.trae/documents/plan-tags-v2.6.23-finalize.md)（T-1077.2/3/4/5 子任务已落地，本计划只覆盖剩余 6 项）
> 当前版本：`2.6.22`（[`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)），本次升级到 `2.6.23`

---

## 〇、本次会话开始时的实施进度

| 编号 | 范围 | 状态 | 实际落地点 |
| --- | --- | --- | --- |
| T-1077.1 | TaskInputBar `#` 解析 + TagSuggestPopover | ✅ | [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) |
| T-1077.2 | TaskItem 渲染 TagBadgeList | ✅ | [`TaskItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx#L237-L244) |
| T-1077.3 | KanbanView 渲染 TagBadgeList | ✅ | [`KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx#L711-L720) |
| T-1077.4 | TaskDetailPanel 详情 Tab 标签行 + 移除 | ✅ | [`TaskDetailPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx#L369-L382) |
| T-1077.5 | 新增 3 个单测 | ✅ 已写 | [`TagBadge.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TagBadge.test.tsx) + [`TagBadgeList.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TagBadgeList.test.tsx) + [`TaskInputBar.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskInputBar.test.tsx) |
| **T-1077.6** | 跑测试 + 修复失败 + tsc | ⚪ | 本计划 |
| **T-1078.1** | 集成 emoji-mart-react + pnpm install | ⚪ | 本计划 |
| **T-1078.2** | EmojiPicker 升级为 emoji-mart Picker | ⚪ | 本计划 |
| **T-1078.3** | TaskFormDialog 增加 tag_ids 编辑 | ⚪ | 本计划 |
| **T-1078.4** | pnpm tauri build 全链路验证 | ⚪ | 本计划 |
| **T-1078.5** | 文档（ChangeLog / TASKS）+ 版本号同步 | ⚪ | 本计划 |

**本计划仅聚焦 6 个剩余子任务**（T-1077.6 + T-1078.1-5）。

---

## 一、Phase 1 探索结果

### 1.1 已交付代码确认（无需改动）
- 后端：[`migrations/0014_tags_v2.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0014_tags_v2.sql) + [`db/entities/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/tag.rs) + [`services/tag_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/tag_service.rs) + [`commands/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/tag.rs)
- 前端类型 + hook：[`types/tag.ts`](file:///d:/Code/Rust/Vada/src/types/tag.ts) + [`hooks/useTags.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTags.ts)
- 工具与单测：[`lib/tags.ts`](file:///d:/Code/Rust/Vada/src/lib/tags.ts) + [`lib/__tests__/tags.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/tags.test.ts)
- 标签管理对话框 + 树形导航 + 颜色面板：[`TagManageDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagManageDialog.tsx) + [`ColorPalettePicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/ColorPalettePicker.tsx) + [`TagTreeItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagTreeItem.tsx) + [`TasksSecondaryPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx)
- 4 处徽章渲染：TaskItem / KanbanCard / TaskDetailPanel（已落地） + ProjectView（通过 TaskItem 自动生效）
- 任务输入弹窗 + 解析：[`TagSuggestPopover.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagSuggestPopover.tsx) + [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)
- 路由层 `?tag=<id>` 过滤：[`routes/Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx)（行 37-96 已实现）

### 1.2 当前测试与组件状态
- 3 个新单测已写：TagBadge / TagBadgeList / TaskInputBar
- 现有测试套件包含 KanbanView / TaskDetailPanel / CompletedTaskSection 三处会因新增 `useTags` hook 而失败：
  - [`KanbanView.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/KanbanView.test.tsx) — KanbanCard 内部用 `useTags` + `useNavigate`（行 645-646）
  - [`TaskDetailPanel.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx) — Inner 用 `useTags`（行 21-22、112）
  - [`CompletedTaskSection.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx) — TaskItem 用 `useTags` + `useNavigate`

### 1.3 emoji-mart 集成现状
- 当前 [`EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx) 是 24 个常用 emoji 网格 + 输入框的占位版
- [`package.json`](file:///d:/Code/Rust/Vada/package.json) 尚未引入 `@emoji-mart/react` / `@emoji-mart/data`
- 全仓 grep 无 `import` emoji-mart（只在两份 plan 文档里出现）

### 1.4 TaskFormDialog 现状
- [`TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) 当前字段：标题 / 描述 / 项目 / 优先级 / 开始时间 / 截止时间 / 状态 / 附件
- 无标签行；提交入参 `TaskInput` 中也未传 `tag_ids`（虽然 `TaskInput` 类型已含此字段，v2.6.23 T-1075 后端就绪）
- 没有 `__tests__/TaskFormDialog.test.tsx` 单元测试文件

---

## 二、T-1077.6 实施步骤（跑测试 + 修复）

### 2.1 首次跑测试，发现失败

```bash
pnpm tsc -b          # 类型检查先跑
pnpm test:run        # 跑全部测试
```

预期结果：3 个新单测（TagBadge / TagBadgeList / TaskInputBar）应该大部分通过；KanbanView / TaskDetailPanel / CompletedTaskSection 三个旧测试套件因新增 `useTags` / `useNavigate` 而挂掉。

### 2.2 修复 KanbanView.test.tsx

**修改文件**：[`src/components/features/tasks/__tests__/KanbanView.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/KanbanView.test.tsx)

**改动**：
1. 在文件顶部新增 `vi.mock("@/hooks/useTags", ...)`：返回 `{ data: [] }`（默认空数组 + 全部 mutation stub）
2. `createWrapper` 改为同时包 `QueryClientProvider` + `BrowserRouter`（`MemoryRouter` 也可，但 `BrowserRouter` 与生产一致）
3. 新增 tag 渲染相关断言（不强求，但起码保证不挂）：
   - `getByTestId("kanban-card-t1")` 内部能查到 `tag-badge-list` 容器（空数组时是 null 也 OK）

### 2.3 修复 TaskDetailPanel.test.tsx

**修改文件**：[`src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx)

**改动**：
1. `createWrapper` 同时包 `BrowserRouter`
2. 新增 `vi.mock("@/hooks/useTags", ...)` mock
3. **注意**：TaskDetailPanel 的 `tag_ids` 行为已迁移到 `useUpdateTask.mutate`，需要确认现有 mock `useUpdateTask` 不影响（不调用 → 无副作用）
4. 新增 1 个测试断言：详情 Tab 的「标签」FieldRow 显示内容

### 2.4 修复 CompletedTaskSection.test.tsx

**修改文件**：[`src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx)

**改动**：
1. `createWrapper` 同时包 `BrowserRouter`
2. 新增 `vi.mock("@/hooks/useTags", ...)` mock
3. 不影响现有 8 个测试断言（TaskItem 渲染 TagBadgeList 在 `tag_ids=[]` 时不挂）

### 2.5 验证（T-1077.6 完成时）

```bash
pnpm tsc -b              # ✓ 无 TS 错误
pnpm test:run            # ✓ 3 新单测全通过 + 旧测试套件不挂
```

---

## 三、T-1078 实施步骤

### 3.1 emoji-mart-react 集成（T-1078.1）

**修改文件**：[`package.json`](file:///d:/Code/Rust/Vada/package.json)

**改动**：
- `dependencies` 新增：
  ```json
  "@emoji-mart/data": "^1.2.1",
  "@emoji-mart/react": "^1.1.1"
  ```

**执行**：
```bash
pnpm install
```

**风险**：emoji-mart 数据包约 200KB gzip，但 Vite 会按需打包（只在使用时加载）。测试中需 mock 整个 `EmojiPicker` 避免污染。

### 3.2 EmojiPicker 升级（T-1078.2）

**修改文件**：[`src/components/features/tags/EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx)

**改动**：
- 顶部新增 imports：
  ```tsx
  import data from '@emoji-mart/data';
  import { Picker } from '@emoji-mart/react';
  import '@emoji-mart/react/css.css';
  ```
- 用 `<Picker>` 替换占位 emoji 网格（保留 Esc 关闭 + 外侧点击关闭）
- Props 不变（`value?: string | null; onChange: (e: string) => void; onClose: () => void`）
- Picker 配置：
  ```tsx
  <Picker
    data={data}
    onEmojiSelect={(e: { native: string }) => onChange(e.native)}
    theme="auto"
    locale="zh"
    previewPosition="none"
    skinTonePosition="none"
    maxFrequentRows={2}
  />
  ```
- 容器宽度从 `w-72` 改为 `w-80`（emoji-mart 标准宽度）

**测试 mock**：
- 新增 `__mocks__/EmojiPicker.tsx`（或在测试里 inline mock），避免 emoji-mart 在 jsdom 中初始化失败

### 3.3 TaskFormDialog 增强（T-1078.3）

**修改文件**：[`src/components/features/tasks/TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx)

**改动**：
1. 状态新增 `tagIds: string[]`（编辑时初始化为 `task.tag_ids`；新建时为空）
2. 在「状态」下方加一行「标签」：
   - 用 `<TagBadgeList>`（`maxVisible={99}`）
   - `onTagRemove` 移除单个 tag
   - 右侧 `+` 按钮：弹出一个内嵌的 mini `TagSuggestPopover`（可复用现有组件）
3. `useEffect` 同步：`task` 变化时 `setTagIds(task.tag_ids ?? [])`
4. `submit` 中传入 `tag_ids: tagIds`（无论新建 / 编辑都传）
5. 引入 `useTags` + `useCreateTag` hook

**新建** [`src/components/features/tasks/__tests__/TaskFormDialog.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskFormDialog.test.tsx)：
- 渲染：标签行存在
- 编辑模式：初始 tag_ids 正确
- `+` 按钮：点击展开 `TagSuggestPopover`
- 选中已有 tag → tagIds 列表新增
- 移除 tag → tagIds 列表减少
- 提交时 `onSubmit` 接收 `tag_ids: [...]`

### 3.4 全链路验证清单（T-1078.4）

```bash
pnpm tsc -b              # ✓
pnpm test:run            # ✓ 新增 ≥ 4 个 TaskFormDialog 用例；总数 +4
cd src-tauri && cargo check   # ✓
cd src-tauri && cargo test tag_service   # ✓ 已有 10 个单测
pnpm build               # ✓ Vite 生产构建
pnpm tauri build         # ✓ → 生成 Vada_2.6.23_x64-setup.exe
```

**手工验证清单**（`pnpm tauri dev`）：
1. 左侧"标签"分组：`+` → emoji-mart Picker 打开 → 选 emoji → 颜色色板 → 名称 → 保存
2. 一级标签 `⋯`：编辑 / 置顶 / 添加子标签 / 删除（含子标签时报错）
3. 二级标签 `⋯`：编辑 / 置顶 / 删除（无添加子标签）
4. 任务输入框 `#Code 编程任务` + Enter → 任务创建、tag 自动创建 + 关联
5. 4 处徽章显示：列表 TaskItem / 看板 KanbanCard / 项目 Tab TaskItem / 详情面板「任务信息」行
6. 详情面板点击徽章 ✕ → 解除该任务标签
7. TaskFormDialog 编辑对话框：「标签」行可增删 + 同步到 `tag_ids`
8. emoji-mart 搜索中文：输入"爱" → 出现 ❤️ / 🤟 等
9. 颜色 5 色系下拉切换流畅
10. 老数据兼容：现有 tag 在升级后仍可见（无 parent_id = 一级）

### 3.5 文档 & 版本号（T-1078.5）

**修改文件**：
- [`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — 新增 `v2.6.23` 条目，结构沿用 v2.6.21 的「新增 / 修复 / 变更 / 测试 / 教训」
- [`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md) — 顶部"上次更新"时间 + T-1075/T-1076/T-1077/T-1078 全部勾选完成 + 汇总表新增行
- [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) — `version: 2.6.22 → 2.6.23`
- [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — `version = 2.6.22 → 2.6.23`

---

## 四、变更文件清单

**修改（6）**
- `package.json`（+2 deps）
- `src/components/features/tags/EmojiPicker.tsx`（emoji-mart 集成）
- `src/components/features/tasks/TaskFormDialog.tsx`（tag_ids 编辑字段）
- `src/components/features/tasks/__tests__/KanbanView.test.tsx`（+ useTags / BrowserRouter mock）
- `src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx`（+ useTags / BrowserRouter mock）
- `src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx`（+ useTags / BrowserRouter mock）

**新建（1）**
- `src/components/features/tasks/__tests__/TaskFormDialog.test.tsx`（≥ 4 个用例）

**文档 + 版本号（4）**
- `docs/ChangeLog.md` / `docs/TASKS.md` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml`

**不动**
- 后端：migration / entity / model / service / command / lib.rs（已就绪）
- 前端 hooks / TagManageDialog / TagTreeItem / TasksSecondaryPanel / routes/Tasks.tsx / lib/tags.ts / 类型定义
- TaskInputBar / TagSuggestPopover / TagBadge / TagBadgeList / TaskItem / KanbanView / TaskDetailPanel（T-1077.1-4 已落地）
- 3 个新单测（TagBadge / TagBadgeList / TaskInputBar）已写

---

## 五、风险与缓解

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| emoji-mart-react bundle 体积 | 安装包增大 | Vite 按需打包；测试中 mock 整个组件 |
| emoji-mart 在 jsdom 渲染 | 测试失败 | 测试里 vi.mock 整个 EmojiPicker |
| emoji-mart 缺中文 locale | 用户体验割裂 | `locale="zh"` 配置；fallback 到 "en" |
| 旧测试套件因 useTags/useNavigate 挂 | 整体测试红灯 | 2.2-2.4 加 mock + BrowserRouter |
| TaskFormDialog 标签弹窗被状态弹窗遮挡 | UI 错乱 | 内嵌 mini popover（绝对定位），不用 Radix Dialog |
| 标签数据量大时 buildTagTree 性能 | 列表卡顿 | 列表量 < 200，构建开销可忽略；超 200 用 useMemo 缓存（已实现） |

---

## 六、验证总览

```bash
# T-1077.6 完成后
pnpm tsc -b
pnpm test:run           # 期望所有 800+ 测试通过；允许 1 个 pre-existing 失败

# T-1078 完成后
pnpm tsc -b
pnpm test:run           # 期望总数 +4（TaskFormDialog 新增 ≥ 4 用例）
pnpm build
cd src-tauri && cargo check
cd src-tauri && cargo test tag_service
pnpm tauri build        # → 生成 Vada_2.6.23_x64-setup.exe
```

---

## 七、版本号

- v2.6.22 → **v2.6.23**（MINOR：新增功能模块）
- 同步更新 `docs/ChangeLog.md` / `docs/TASKS.md` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml`

---

## 八、验收对照（用户原始 5 条需求）

| # | 需求 | 实施位置 | 状态 |
| --- | --- | --- | --- |
| 1 | 任务台左侧导航栏增加标签功能，+图标添加二级标签 | `TasksSecondaryPanel.tsx` + `TagTreeItem.tsx` | ✅ T-1076 |
| 2 | emoji 图标 + 标签名校验（禁用 `\/"#:*?><\| `）+ 5 色系 + parent select | `TagManageDialog.tsx` + `ColorPalettePicker.tsx` + `lib/tags.ts` | ✅ T-1076 |
| 3 | 一级标签菜单：编辑 / 置顶 / 添加子标签 / 删除 | `TagTreeItem.tsx` | ✅ T-1076 |
| 4 | 二级标签菜单：编辑 / 置顶 / 删除 | `TagTreeItem.tsx` | ✅ T-1076 |
| 5 | `#` 弹窗 + `#Tag 任务` 创建带标签任务 + 4 处徽章 | `TaskInputBar.tsx` + `TagSuggestPopover.tsx` + TaskItem / KanbanCard / TaskDetailPanel | ✅ T-1077（待 T-1077.6 测试通过 + T-1078.3 TaskFormDialog 补完） |
