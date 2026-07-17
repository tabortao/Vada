# 任务标签功能（v2.6.23）— 收尾计划（T-1077 + T-1078）

> 制定日期：2026-07-16
> 关联需求：用户口头需求（5 个子需求）
> 关联文档：[`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)（待 T-1078 收尾后写入 v2.6.23 条目）
> 关联任务编号：T-1075 ✅ / T-1076 ✅ / **T-1077 进行中** / **T-1078 待办**
> 上一份计划：[`.trae/documents/plan-tags-v2.6.23.md`](file:///d:/Code/Rust/Vada/.trae/documents/plan-tags-v2.6.23.md)（已实施完成 T-1075 + T-1076）
> 当前版本：`2.6.22`（[`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)），本次升级到 `2.6.23`

---

## 〇、本次会话开始时的实施进度（2026-07-16 续作）

| 编号 | 范围 | 状态 | 备注 |
| --- | --- | --- | --- |
| T-1077.1 | TaskInputBar `#` 解析 + TagSuggestPopover 集成 | ✅ 已完成 | [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) 已实现 `#xxx` 触发弹窗 / 选标签 / 静默创建 / 提交带 tag |
| T-1077.2 | TaskItem 卡片显示 TagBadgeList | 🟡 进行中 | 组件已 import `useTags` + `TagBadgeList`，但 JSX 内未实际渲染（待插入到状态/项目/due_date 行下方） |
| T-1077.3 | KanbanCard 显示 TagBadgeList | ⚪ 未开始 | |
| T-1077.4 | TaskDetailPanel 详情 Tab 标签行 + 可移除 | ⚪ 未开始 | |
| T-1077.5 | 新增 3 个单测（TagBadge / TagBadgeList / TaskInputBar） | ⚪ 未开始 | |
| T-1077.6 | pnpm tsc -b + pnpm test:run 验证 | ⚪ 未开始 | |
| T-1078.1 | 集成 emoji-mart-react + pnpm install | ⚪ 未开始 | |
| T-1078.2 | EmojiPicker 升级为 emoji-mart Picker | ⚪ 未开始 | |
| T-1078.3 | TaskFormDialog 增加 tag_ids 编辑字段 | ⚪ 未开始 | |
| T-1078.4 | pnpm tauri build 全链路验证 | ⚪ 未开始 | |
| T-1078.5 | 文档（ChangeLog / TASKS）+ 版本号同步 | ⚪ 未开始 | |

**本计划仅聚焦 T-1077.2 ~ T-1078.5 的剩余 10 个子任务**。

---

## 一、本次范围（仅 T-1077 + T-1078）

T-1075（后端）和 T-1076（前端 hooks + 对话框 + 树形导航）已交付，本计划仅聚焦剩余两项：

- **T-1077**：TaskInputBar `#` 输入解析 + TagSuggestPopover 集成 + 4 处任务卡片显示 `TagBadgeList`
- **T-1078**：emoji-mart 集成 + TaskFormDialog 标签字段 + 全链路验证 + 文档 + 版本号

---

## 二、Phase 1 探索结果（已完成 T-1075/T-1076 现状）

### 后端（已就绪 / 无需改动）
- [`src-tauri/migrations/0014_tags_v2.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0014_tags_v2.sql) — 4 新字段 + 唯一索引重建 + 2 性能索引
- [`src-tauri/src/db/entities/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/tag.rs) — `Model` 含 `icon / parent_id / sort_order / pinned` + `Relation::SelfRef`
- [`src-tauri/src/db/models/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/tag.rs) — `Tag` DTO + `TagInput` + `TagUpdate` + `TagReorderItem`
- [`src-tauri/src/services/tag_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/tag_service.rs) — list/create/update/delete/reorder/set_pinned + 10 单测
- [`src-tauri/src/commands/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/tag.rs) — 6 个 IPC 命令
- [`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L116-L121) — 命令已在 `invoke_handler!` 注册
- `task_service` 已支持 `tag_ids`（`TaskInput.tag_ids` 写入 `task_tags`，`TaskUpdate.tag_ids: Some(vec)` 整表覆盖）

### 前端（部分就绪）
- [`src/types/tag.ts`](file:///d:/Code/Rust/Vada/src/types/tag.ts) — `Tag` 含新字段 + `TAG_NAME_FORBIDDEN_CHARS` 常量 + `TagUpdate` / `TagReorderItem`
- [`src/hooks/useTags.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTags.ts) — 6 个 hook
- [`src/lib/tags.ts`](file:///d:/Code/Rust/Vada/src/lib/tags.ts) — `buildTagTree` / `isValidTagName` / `tagNameError` / `lightenColor` / `parseHashInput` / `detectTagTrigger` / `COLOR_PALETTE_GROUPS`
- [`src/lib/__tests__/tags.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/tags.test.ts) — 7 个 describe 块覆盖所有纯函数
- [`src/components/features/tags/EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx) — **占位版**（24 个常用 emoji 网格 + 输入框 + Esc 关闭）
- [`src/components/features/tags/ColorPalettePicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/ColorPalettePicker.tsx) — 5 色系下拉 + 8 色网格
- [`src/components/features/tags/TagManageDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagManageDialog.tsx) — emoji 按钮 + 名称 + 颜色 + parent select
- [`src/components/features/tasks/TagTreeItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagTreeItem.tsx) — 一级 / 二级 菜单（编辑 / 置顶 / 添加子 / 删除） + 折叠 + 选中态
- [`src/components/features/tasks/TasksSecondaryPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx) — 5 视图 + 标签分组（全局 `+` + 树形渲染 + TagManageDialog）
- [`src/components/features/tasks/TagBadge.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagBadge.tsx) — 底纹 + emoji + name + 可选 remove（已实现）
- [`src/components/features/tasks/TagBadgeList.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagBadgeList.tsx) — 多 tag 渲染 + `+N` 折叠（已实现）
- [`src/components/features/tasks/TagSuggestPopover.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagSuggestPopover.tsx) — 搜索 + 已有标签 + 创建新标签（已实现，需在 TaskInputBar 挂载）
- [`src/routes/Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) — `?tag=<id>` 过滤 + 标签筛选提示条

### 待修改文件（按本计划执行顺序）
- [`src/components/features/tasks/TaskItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx) — **T-1077.2**：未渲染 TagBadgeList（import 已就绪）
- [`src/components/features/tasks/KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) — **T-1077.3**：`KanbanCard` 内不显示 tag
- [`src/components/features/tasks/ProjectView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ProjectView.tsx) — 通过 `TaskItem` 间接显示，**T-1077.2 落地后自动生效**（无需改）
- [`src/components/features/tasks/TaskDetailPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx) — **T-1077.4**：详情 Tab 无标签行
- [`src/components/features/tasks/TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) — **T-1078.3**：无 tag_ids 编辑字段
- [`src/components/features/tags/EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx) — **T-1078.2**：占位版 → emoji-mart 升级
- [`package.json`](file:///d:/Code/Rust/Vada/package.json) — **T-1078.1**：+2 emoji-mart 依赖

### 不动（T-1075 / T-1076 / T-1077.1 已交付）
- 后端：migration / entity / model / service / command / lib.rs 全部就绪
- 前端 hooks / TagManageDialog / TagTreeItem / TasksSecondaryPanel / routes/Tasks.tsx / lib/tags.ts / 类型定义
- `TaskInputBar.tsx` / `TagSuggestPopover.tsx` / `TagBadge.tsx` / `TagBadgeList.tsx` — 全部已落地（`#` 解析 + 选/建标签 + 徽章渲染）

---

## 三、T-1077 实施步骤（TaskInputBar `#` 解析 + 4 处显示标签徽章）

### 3.1 TaskInputBar 升级 ✅ 已完成（无需再改）

**目标**：用户输入 `#xxx` 触发 `TagSuggestPopover`；回车后自动创建任务并打标签。

**状态**：✅ 已在 [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) 完整实现（v2.6.23 T-1077.1）：
- 行尾 `#xxx` 检测（`detectTagTrigger`）
- 弹窗打开/关闭自动切换
- 选中已有 tag → 剥离 `#xxx` + 暂存 `pendingTag`
- 创建新 tag → 调 `useCreateTag` + 自动选中
- Enter 提交：解析 `raw` 中遗留 `#xxx`（兜底逻辑）→ 剥离 tag → 调用 `onCreate({ tag_ids: [useTagId] })`
- 错误路径：`#xxx` 后无 title → toast 提示"标签后需要任务标题"

**单测**：T-1077.5 中新增 [`TaskInputBar.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskInputBar.test.tsx) 覆盖（待补）。

**修改文件**：[`src/components/features/tasks/TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)

**改动要点**：
- 新增 state：`const [query, setQuery] = useState("")`（tag 弹窗的搜索词）
- 引入 `useTags / useCreateTag` hook
- 监听 `onChange`：
  - 用 `detectTagTrigger(value)` 提取行尾 `#xxx` 段
  - 若 `m !== null` → 弹窗打开，`setQuery(m)`
  - 若 `m === null` → 弹窗关闭
- 弹窗打开时挂载 `<TagSuggestPopover open query tags onSelect onCreate onClose />`
- 弹窗 `onSelect(tag)`：
  - 把 `value` 中的 `#xxx` 部分移除，保留后续 title 文本
  - 不立即提交，把 `tag.id` 暂存为 `pendingTagId`
  - 弹窗关闭
- 弹窗 `onCreate(name)`（新标签）：
  - 调用 `useCreateTag.mutateAsync({ name, color: macaron, scope: "task", parent_id: null })`
  - 返回的 tag 同样进入"暂存 tag id"流程
- 提交（Enter / 点击"添加"）：
  1. 解析 `value`：
     - 用 `parseHashInput(value)` 拆分 `{ tag, title }`
     - 若 `tag` 存在且 `title === null` → toast 提示"标签后需要任务标题"，不提交
     - 若 `tag` 存在且 `title` 存在 → 创建任务，传入 `tag_ids: [pendingTagId]`
     - 若 `tag === null` → 老行为（无 tag）
  2. 若弹窗开着 + 弹窗内 Enter → 阻止冒泡（已有 `e.preventDefault`）
- 测试：
  - 单元：纯函数 `parseHashInput` 已在 `lib/__tests__/tags.test.ts` 覆盖
  - 组件：新增 `__tests__/TaskInputBar.test.tsx`（mock useTags / useCreateTask / useCreateTag）
    - 渲染：默认 placeholder + 项目 select
    - 输入 `#` → 弹窗出现（`getByTestId("tag-suggest-popover")`）
    - 输入 `#Code 编程任务` + Enter → `useCreateTask.mutateAsync` 被调用，传入 `tag_ids: [codeTagId], title: "编程任务"`
    - 输入 `#Code` + Enter（无 title）→ toast 错误，未提交
    - 弹窗选择已有 tag → 该 tag 进 pending；继续输入 title + Enter → 提交
    - 弹窗创建新 tag → mock `useCreateTag.mutateAsync` 返回新 tag，进入提交流程

**Props 不变**（`projects: Project[]` + `onCreate: (input: TaskInput) => Promise<void> | void`）；通过内部 hook 拿 tags / mutations。

### 3.2 TagBadgeList 注入到 4 个任务卡片视图

**目标**：在 TaskItem / KanbanCard / ProjectView / TaskDetailPanel 4 处显示带色底纹的 tag 徽章。

**统一模式**：
```tsx
const { data: tags = [] } = useTags();
{!compact && (
  <TagBadgeList
    tagIds={task.tag_ids}
    tags={tags}
    maxVisible={2}
    onTagClick={(tag) => navigate(`/tasks?tag=${tag.id}`)}
  />
)}
```

#### 3.2.1 TaskItem
**修改文件**：[`src/components/features/tasks/TaskItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx)
- 引入 `useTags` + `TagBadgeList` + `useNavigate`
- 插入位置：状态 badge / 项目名 / due_date / 优先级 badge 这一行的下方（`mt-0.5` 容器内）
- 尺寸：`sm`
- 点击行为：跳转到 `/tasks?tag=<id>`（**注意**：当前 TaskItem 在 dashboard / project 等其他路由也会用到，navigate 要兼容）

#### 3.2.2 KanbanView
**修改文件**：[`src/components/features/tasks/KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx)
- `KanbanCard` 内：项目名行下方插入 `TagBadgeList`（`maxVisible={2}`，`size="sm"`）
- 引入 `useTags` + `useNavigate`
- 数据：与卡片其它信息（priority / due_date）放同一 flex 容器内

#### 3.2.3 ProjectView
**修改文件**：[`src/components/features/tasks/ProjectView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ProjectView.tsx)
- `StatusGroupSection` 内：通过 `TaskItem` 自动显示（无需在 ProjectView 改）
- 若 `TaskItem` 改动落地，ProjectView 自动生效

#### 3.2.4 TaskDetailPanel
**修改文件**：[`src/components/features/tasks/TaskDetailPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx)
- 详情 Tab 的「任务信息」下方新增一行「标签」：
  - 用 `TagBadgeList`，`onTagRemove` 调 `updateTask.mutate({ id: task.id, input: { tag_ids: task.tag_ids.filter(id !== removed.id) } })`
  - 引入 `useTags`
- 字段结构（与现有 FieldRow 保持一致）：
  ```tsx
  <FieldRow label="标签">
    <TagBadgeList
      tagIds={task.tag_ids}
      tags={tags}
      maxVisible={99}
      onTagRemove={(tag) => updateTask.mutate({...})}
    />
  </FieldRow>
  ```

### 3.3 单测
- **新增** [`src/components/features/tasks/__tests__/TagBadge.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TagBadge.test.tsx)：
  - 渲染：emoji + name + 底色
  - `onClick` 调用
  - `onRemove` 显示 ✕ 按钮 + 调用（不冒泡到 onClick）
- **新增** [`src/components/features/tasks/__tests__/TagBadgeList.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TagBadgeList.test.tsx)：
  - 渲染 N 个 tag
  - 超过 `maxVisible` 时显示 `+N` 折叠按钮
  - 点击 `+N` 展开
  - `tagIds` 为空 → 渲染 null
- **新增** [`src/components/features/tasks/__tests__/TaskInputBar.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskInputBar.test.tsx)：
  - 覆盖 3.1 列出的所有场景

### 3.4 验证（T-1077 完成时）
- `pnpm tsc -b` ✓
- `pnpm test:run` ✓（新增 ≥ 8 用例；现有 800+ 测试不挂）
- 手工：`pnpm tauri dev` 中验证
  - 任务输入框输入 `#` → 弹窗出现
  - 选已有 tag → tag 进入待提交区
  - 输 title + Enter → 任务创建 + 任务卡片显示 tag 徽章
  - 4 处显示位置（列表 / 看板 / 项目 Tab / 详情）均显示

---

## 四、T-1078 实施步骤（emoji-mart 集成 + TaskFormDialog 增强 + 文档）

### 4.1 emoji-mart-react 集成

**修改文件**：[`package.json`](file:///d:/Code/Rust/Vada/package.json)
- 新增依赖：
  ```json
  "@emoji-mart/data": "^1.2.1",
  "@emoji-mart/react": "^1.1.1"
  ```
- `pnpm install`

**修改文件**：[`src/components/features/tags/EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx)
- 引入 `import data from '@emoji-mart/data'; import { Picker } from '@emoji-mart/react'; import '@emoji-mart/react/css.css';`
- 用 `Picker` 替换占位 emoji 网格
- Props 不变（`value?: string | null; onChange: (e: string) => void; onClose: () => void`）
- 内部配置：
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
- 点击外侧 / Esc 关闭逻辑保留
- 容器宽度 `w-80`（替代 `w-72`）

**风险**：emoji-mart 数据包较大（~200KB gzip），但按需 import 后实际 bundle 仅在打开时加载；测试中可 mock 整个 `EmojiPicker` 避免污染。

### 4.2 TaskFormDialog 增强

**修改文件**：[`src/components/features/tasks/TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx)

**改动**：
- 状态新增 `tagIds: string[]`；编辑时初始化为 `task.tag_ids`
- 布局：「状态」下方加一行「标签」
  - 用 `TagBadgeList`，`maxVisible={99}`
  - `onTagRemove` 移除该 tag
  - 右侧 `+` 按钮：弹一个 inline mini `TagSuggestPopover`（可复用现有组件）
- 提交时 `onSubmit({ ..., tag_ids: tagIds })`
- 测试（mock useTags / useCreateTag）

### 4.3 全链路验证清单
- `pnpm tsc -b` ✓
- `pnpm test:run` ✓（新增 ≥ 12 用例；允许 1 个 pre-existing 失败）
- `pnpm build` ✓
- `cd src-tauri && cargo check` ✓
- `cd src-tauri && cargo test tag_service` ✓（已有 10 个单测）
- `pnpm tauri build` ✓ → 生成 `Vada_2.6.23_x64-setup.exe`

### 4.4 手工验证（`pnpm tauri dev`）
1. 左侧"标签"分组：`+` → emoji-mart Picker 打开 → 选 emoji → 颜色色板 → 名称 → 保存
2. 一级标签 `⋯`：编辑 / 置顶 / 添加子标签 / 删除（含子标签时报错）
3. 二级标签 `⋯`：编辑 / 置顶 / 删除（无添加子标签）
4. 任务输入框 `#Code 编程任务` + Enter → 任务创建、tag 自动创建 + 关联
5. 4 处徽章显示：列表 TaskItem / 看板 KanbanCard / 项目 Tab TaskItem / 详情面板「任务信息」行
6. 详情面板点击徽章 ✕ → 解除该任务标签
7. 左侧点击某标签 → 主区域只显示该标签任务（`?tag=<id>`）
8. 详情面板编辑对话框（TaskFormDialog）：「标签」行可增删 + 同步到 `tag_ids`
9. 老数据兼容：现有 tag 在升级后仍可见（无 parent_id = 一级）
10. 错误路径：标签名含 `\/` 等禁用字符 → 即时报错
11. emoji-mart 搜索中文：输入"爱" → 出现 ❤️ / 🤟 等
12. 颜色 5 色系下拉切换流畅

### 4.5 文档 & 版本号

**修改文件**：
- [`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — 新增 `v2.6.23` 条目，沿用现有「新增 / 修复 / 变更 / 测试 / 教训」结构
- [`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md) — 勾选 T-1075/T-1076/T-1077/T-1078 完成；记录测试通过数；填"上次更新"时间
- [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) — `version: 2.6.22 → 2.6.23`
- [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — `version = 2.6.22 → 2.6.23`

---

## 五、风险与缓解

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| emoji-mart-react bundle 体积 | 安装包增大 | 按需 import；测试中 mock 整个组件 |
| TaskInputBar 中 `#` 解析与项目 select 冲突 | 体验割裂 | `#` 触发时收起项目下拉（用 input 内嵌布局） |
| TagBadgeList 4 处重复代码 | 维护成本 | 通过统一 hook（`useTaskTagsDisplay(task)`）抽象，或在每个视图直接调 useTags |
| 详情面板移除 tag 后 UI 不刷新 | 误以为失败 | `useUpdateTask` 已 invalidate `["tasks"]`，详情面板 query 自动刷新 |
| emoji-mart 在 Tauri 中文字体渲染 | emoji 显示为方块 | 改用 native emoji（不切到 Png 模式） |

---

## 六、变更文件清单（T-1077 + T-1078）

**修改（8）**
- `src/components/features/tasks/TaskInputBar.tsx`（核心：# 解析 + TagSuggestPopover）
- `src/components/features/tasks/TaskItem.tsx`（TagBadgeList）
- `src/components/features/tasks/KanbanView.tsx`（KanbanCard 内 TagBadgeList）
- `src/components/features/tasks/TaskDetailPanel.tsx`（详情 Tab 标签行 + 可移除）
- `src/components/features/tasks/TaskFormDialog.tsx`（tag_ids 编辑）
- `src/components/features/tags/EmojiPicker.tsx`（emoji-mart 集成）
- `package.json`（+2 deps）
- `src-tauri/tauri.conf.json` + `src-tauri/Cargo.toml` + `docs/ChangeLog.md` + `docs/TASKS.md`（版本号）

**新建（3）**
- `src/components/features/tasks/__tests__/TagBadge.test.tsx`
- `src/components/features/tasks/__tests__/TagBadgeList.test.tsx`
- `src/components/features/tasks/__tests__/TaskInputBar.test.tsx`

**不动**（T-1075 / T-1076 已交付）
- 后端：migration / entity / model / service / command / lib.rs 全部就绪
- 前端 hooks / TagManageDialog / TagTreeItem / TasksSecondaryPanel / routes/Tasks.tsx / lib/tags.ts / 类型定义

---

## 七、验证总览

```bash
# T-1077 完成后
pnpm tsc -b
pnpm test:run           # 期望新增 ≥ 8 用例
pnpm build

# T-1078 完成后
cd src-tauri && cargo check && cargo test tag_service
pnpm tsc -b
pnpm test:run           # 期望新增 ≥ 12 用例
pnpm build
pnpm tauri build        # 生成 Vada_2.6.23_x64-setup.exe
```

---

## 八、版本号

- v2.6.22 → **v2.6.23**（MINOR：新增功能模块）
- 同步更新 `docs/ChangeLog.md` / `docs/TASKS.md` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml`
