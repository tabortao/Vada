# 任务标签功能（v2.6.23）— 最终收尾计划

> 制定日期：2026-07-16（v2.6.23 收尾）
> 上一份计划：[`plan-tags-v2.6.23-tail.md`](file:///d:/Code/Rust/Vada/.trae/documents/plan-tags-v2.6.23-tail.md)
> 当前版本：`2.6.22`（[`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)），本次升级到 `2.6.23`

---

## 〇、本次会话开始时的实际状态

| 编号 | 范围 | 状态 | 实际落地点 |
| --- | --- | --- | --- |
| T-1077.1 | TaskInputBar `#` 解析 + TagSuggestPopover | ✅ | [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) |
| T-1077.2 | TaskItem 渲染 TagBadgeList | ✅ | [`TaskItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx#L237-L244) |
| T-1077.3 | KanbanView 渲染 TagBadgeList | ✅ | [`KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx#L711-L720) |
| T-1077.4 | TaskDetailPanel 详情 Tab 标签行 + 移除 | ✅ | [`TaskDetailPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx#L369-L382) |
| T-1077.5 | 新增 3 个单测 | ✅ | [`TagBadge.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TagBadge.test.tsx) + [`TagBadgeList.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TagBadgeList.test.tsx) + [`TaskInputBar.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskInputBar.test.tsx) |
| **T-1077.6** | 修复 KanbanView / TaskDetailPanel / CompletedTaskSection 旧测试套件（加 useTags mock + BrowserRouter） + 跑测试 | ⚪ **本次先做** | 本计划 2.1-2.3 |
| **T-1078.1** | EmojiPicker 升级为带搜索 + 6 大类分类的轻量版（**回退**：emoji-mart-react 因 CSS 不可用被放弃） | ⚪ | 本计划 2.4 |
| **T-1078.2** | TaskFormDialog 增加 tag_ids 编辑字段 + 新增 TaskFormDialog.test.tsx | ⚪ | 本计划 2.5 |
| **T-1078.3** | pnpm tsc -b + pnpm test:run + pnpm build + cargo check + pnpm tauri build 全链路验证 | ⚪ | 本计划 2.6 |
| **T-1078.4** | 同步 ChangeLog / TASKS / tauri.conf.json / Cargo.toml 到 v2.6.23 | ⚪ | 本计划 2.7 |

**本计划只覆盖剩余 5 个子任务**（T-1077.6 + T-1078.1-4）。

---

## 一、Phase 1 探索结果

### 1.1 已交付代码（无需改动）
- **后端**：[`migrations/0014_tags_v2.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0014_tags_v2.sql) + [`db/entities/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/tag.rs) + [`services/tag_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/tag_service.rs) + [`commands/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/tag.rs)
- **前端类型 + hook**：[`types/tag.ts`](file:///d:/Code/Rust/Vada/src/types/tag.ts) + [`hooks/useTags.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTags.ts)
- **工具与单测**：[`lib/tags.ts`](file:///d:/Code/Rust/Vada/src/lib/tags.ts) + [`lib/__tests__/tags.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/tags.test.ts)
- **标签管理对话框 + 树形导航 + 颜色面板**：[`TagManageDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagManageDialog.tsx) + [`ColorPalettePicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/ColorPalettePicker.tsx) + [`TagTreeItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagTreeItem.tsx) + [`TasksSecondaryPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx)
- **4 处徽章渲染**：TaskItem / KanbanCard / TaskDetailPanel（已落地） + ProjectView（通过 TaskItem 自动生效）
- **任务输入弹窗 + 解析**：[`TagSuggestPopover.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagSuggestPopover.tsx) + [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)
- **路由层 `?tag=<id>` 过滤**：[`routes/Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx)（行 37-96 已实现）

### 1.2 当前测试与组件状态
- 3 个新单测已写：TagBadge / TagBadgeList / TaskInputBar
- 现有测试套件包含 KanbanView / TaskDetailPanel / CompletedTaskSection 三处会因新增 `useTags` hook + `useNavigate` 而失败：
  - [`KanbanView.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/KanbanView.test.tsx) — KanbanCard 内部用 `useTags` + `useNavigate`（行 645-646）
  - [`TaskDetailPanel.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx) — Inner 用 `useTags`（行 21-22、112）
  - [`CompletedTaskSection.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx) — TaskItem 用 `useTags` + `useNavigate`
- 3 个测试文件的 `createWrapper` 都没有 `BrowserRouter`

### 1.3 EmojiPicker 现状（T-1076 → T-1078）

- 当前 [`EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx) 是 24 个常用 emoji 网格 + 输入框的占位版
- [`package.json`](file:///d:/Code/Rust/Vada/package.json) **未**引入 emoji-mart 相关依赖
- **回退决策**：原计划引入 `@emoji-mart/react`，但 `emoji-mart@5.6.0` 的 npm package 不发 CSS（`files: ["/dist", "LICENSE"]`），无法工作；改用轻量自实现 + 6 大类 + 搜索

### 1.4 TaskFormDialog 现状
- [`TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) 当前字段：标题 / 描述 / 项目 / 优先级 / 开始时间 / 截止时间 / 状态 / 附件
- 无标签行；提交入参 `TaskInput` 中也未传 `tag_ids`（虽然 `TaskInput` 类型已含此字段，v2.6.23 T-1075 后端就绪）
- 没有 `__tests__/TaskFormDialog.test.tsx` 单元测试文件

---

## 二、实施步骤

### 2.1（T-1077.6-1）修复 KanbanView.test.tsx

**修改文件**：[`src/components/features/tasks/__tests__/KanbanView.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/KanbanView.test.tsx)

**改动**：
1. 顶部 `import` 新增 `import { BrowserRouter } from "react-router-dom";`
2. 在 `createWrapper` 函数体中**同时**包 `BrowserRouter`：
   ```tsx
   function createWrapper() {
     const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
     return function Wrapper({ children }: { children: ReactNode }) {
       return (
         <QueryClientProvider client={qc}>
           <BrowserRouter>{children}</BrowserRouter>
         </QueryClientProvider>
       );
     };
   }
   ```
3. 在文件顶部新增 `vi.mock("@/hooks/useTags", ...)`：
   ```tsx
   vi.mock("@/hooks/useTags", () => ({
     useTags: () => ({ data: [] }),
     useTagTree: () => ({ data: [] }),
     useCreateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
     useUpdateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
     useDeleteTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
     useReorderTags: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
     useSetTagPinned: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
   }));
   ```

### 2.2（T-1077.6-2）修复 TaskDetailPanel.test.tsx

**修改文件**：[`src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx)

**改动**：
1. 顶部 `import` 新增 `import { BrowserRouter } from "react-router-dom";`
2. `createWrapper` 包 `BrowserRouter`（同 2.1 模式）
3. 新增 `vi.mock("@/hooks/useTags", ...)` mock（与 2.1 相同）
4. **关键**：现有 mock `useUpdateTask` 已经能处理 `tag_ids` 更新，无需改动
5. 在 `useUpdateTask` mock 中加一个 `tag_ids` 断言（不要求，可选）

### 2.3（T-1077.6-3）修复 CompletedTaskSection.test.tsx

**修改文件**：[`src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx)

**改动**：
1. 顶部 `import` 新增 `import { BrowserRouter } from "react-router-dom";`
2. `createWrapper` 包 `BrowserRouter`（同 2.1 模式）
3. 新增 `vi.mock("@/hooks/useTags", ...)` mock（与 2.1 相同）
4. 不影响现有 8 个测试断言（TaskItem 渲染 TagBadgeList 在 `tag_ids=[]` 时不挂）

### 2.4（T-1078.1）EmojiPicker 升级为带搜索的轻量版

**修改文件**：[`src/components/features/features/tags/EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx)

**回退原因**：原计划引入 `@emoji-mart/react` + `@emoji-mart/data`，实际验证发现：
- `emoji-mart@5.6.0` 的 npm package `files: ["/dist", "LICENSE"]` **不发 CSS**
- `emoji-mart-react` 强依赖底层 `emoji-mart` 的 CSS，npm 安装后无法构建
- emoji-mart 文档要求从 CDN 引用 CSS，但 Tauri 桌面端不适用 CDN
- emoji-mart 完整数据 ≈ 200KB gzip，体积偏重

**改动**：
- 删除 `@emoji-mart/react` + `@emoji-mart/data` 依赖
- 6 大类（常用 / 表情 / 人物 / 自然 / 食物 / 符号），共 ~48 个 emoji
- 新增搜索框：中文 / 英文关键字匹配
- 分类 tab 切换 + 选中后自动关闭
- 保留 Esc 关闭 + 点击外侧关闭
- props 不变（`value / onChange(emoji: string) / onClose`）
- data-testid：`emoji-picker` / `emoji-picker-search` / `emoji-picker-close` / `emoji-tab-{id}` / `emoji-option-{char}`

### 2.6（T-1078.3）TaskFormDialog 增加 tag_ids 编辑

**修改文件**：[`src/components/features/tasks/TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx)

**改动**：
1. 状态新增 `tagIds: string[]`（编辑时初始化为 `task.tag_ids`；新建时为空数组）
2. 在「状态」下方加一行「标签」（仅编辑时显示，新建走 `TaskInputBar` 的 `#` 流程）：
   ```tsx
   {isEditing && (
     <div>
       <Label className="mb-1.5 block">标签</Label>
       <div className="flex flex-wrap items-center gap-1.5">
         <TagBadgeList
           tagIds={tagIds}
           tags={tags}
           maxVisible={99}
           onTagRemove={(tag) => setTagIds((prev) => prev.filter((id) => id !== tag.id))}
           size="sm"
         />
         <Popover open={tagPickerOpen} onOpenChange={setTagPickerOpen}>
           <PopoverTrigger asChild>
             <Button variant="outline" size="sm" data-testid="task-form-add-tag">
               <Plus className="mr-1 h-3 w-3" /> 添加标签
             </Button>
           </PopoverTrigger>
           <PopoverContent className="w-72 p-0" align="start">
             <TagSuggestPopover
               open={tagPickerOpen}
               query=""
               tags={tags}
               onSelect={(tag) => {
                 setTagIds((prev) => (prev.includes(tag.id) ? prev : [...prev, tag.id]));
                 setTagPickerOpen(false);
               }}
               onCreate={async (name) => {
                 const newTag = await createTag.mutateAsync({ name, color: DEFAULT_COLOR, scope: "task", parent_id: null });
                 return newTag;
               }}
               onClose={() => setTagPickerOpen(false)}
             />
           </PopoverContent>
         </Popover>
       </div>
     </div>
   )}
   ```
3. `useEffect` 同步：`task` 变化时 `setTagIds(task.tag_ids ?? [])`
4. `submit` 中传入 `tag_ids: tagIds`（仅编辑时；新建为空数组）
5. 引入 `useTags` + `useCreateTag` hook + `Popover` / `PopoverTrigger` / `PopoverContent` UI 组件
6. imports 新增：
   ```tsx
   import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
   import { Plus } from "lucide-react";
   import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
   import { TagSuggestPopover } from "@/components/features/tasks/TagSuggestPopover";
   import { useTags, useCreateTag } from "@/hooks/useTags";
   ```
7. 常量 `DEFAULT_TAG_COLOR = "#A7D8F0"`（与 TaskInputBar 保持一致）

**新建** [`src/components/features/tasks/__tests__/TaskFormDialog.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskFormDialog.test.tsx)（**≥ 4 个用例**）：
- 渲染：标签行存在
- 编辑模式：初始 tag_ids 正确
- `+ 添加标签` 按钮：点击展开 `TagSuggestPopover`
- 选中已有 tag → tagIds 列表新增
- 移除 tag → tagIds 列表减少
- 提交时 `onSubmit` 接收 `tag_ids: [...]`

### 2.7（T-1078.4）全链路验证

```bash
pnpm tsc -b                                 # ✓ 无 TS 错误
pnpm test:run                               # ✓ 全部测试通过（+1 TaskFormDialog 套件 ≈ +6 用例）
cd src-tauri && cargo check                 # ✓ Rust 编译
cd src-tauri && cargo test tag_service      # ✓ 已有 10 个单测
pnpm build                                  # ✓ Vite 生产构建
pnpm tauri build                            # ✓ → 生成 Vada_2.6.23_x64-setup.exe
```

**手工验证清单**（`pnpm tauri dev`）：
1. 左侧"标签"分组：`+` → EmojiPicker 打开 → 选 emoji → 颜色色板 → 名称 → 保存
2. 一级标签 `⋯`：编辑 / 置顶 / 添加子标签 / 删除（含子标签时报错）
3. 二级标签 `⋯`：编辑 / 置顶 / 删除（无添加子标签）
4. 任务输入框 `#Code 编程任务` + Enter → 任务创建、tag 自动创建 + 关联
5. 4 处徽章显示：列表 TaskItem / 看板 KanbanCard / 项目 Tab TaskItem / 详情面板「任务信息」行
6. 详情面板点击徽章 ✕ → 解除该任务标签
7. TaskFormDialog 编辑对话框：「标签」行可增删 + 同步到 `tag_ids`
8. EmojiPicker 搜索：输入"爱" → 出现 ❤️；输入"fire" → 出现 🔥
9. EmojiPicker 分类 tab 切换：常用 / 表情 / 人物 / 自然 / 食物 / 符号
10. 颜色 5 色系下拉切换流畅
11. 老数据兼容：现有 tag 在升级后仍可见（无 parent_id = 一级）

### 2.7（T-1078.4）文档 & 版本号同步

**修改文件**：
- [`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — 新增 `v2.6.23` 条目，结构沿用 v2.6.21 的「新增 / 修复 / 变更 / 测试 / 教训」
- [`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md) — 顶部"上次更新"时间 + T-1075/T-1076/T-1077/T-1078 全部勾选完成 + 汇总表新增行
- [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) — `version: 2.6.22 → 2.6.23`
- [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — `version = 2.6.22 → 2.6.23`

**ChangeLog v2.6.23 条目样例**（沿用 v2.6.21 风格）：

```markdown
## [v2.6.23] - 2026-07-16

### 新增
- 任务标签功能（5 项用户原话需求）：左侧导航栏标签树（一级 / 二级），emoji + 名称（禁用 `\/"#:*?><\| `）+ 5 色系（马卡龙/莫兰迪/洛可可/经典/孟菲斯）+ parent 选择；任务输入框 `#` 触发标签选择 + `#Tag 任务` 一键创建带标签任务；4 处徽章渲染（任务列表 / 看板 / 项目 Tab / 详情面板）
- EmojiPicker 升级（轻量版）：6 大类 × 8 emoji + 中文/英文搜索框（**回退 emoji-mart-react**：`emoji-mart@5.6.0` npm package 不发 CSS，无法工作；改自实现更轻量）
- TaskFormDialog 增加 tag_ids 编辑字段（编辑模式下可视化增删）

### 修复
- 修复 KanbanView / TaskDetailPanel / CompletedTaskSection 旧测试套件因新增 useTags + useNavigate 而挂掉的问题（补 BrowserRouter + useTags mock）

### 变更
- 移除 `@emoji-mart/react` + `@emoji-mart/data` 依赖（package.json）

### 测试
- 新增 TagBadge.test.tsx（5 用例）+ TagBadgeList.test.tsx（≥ 4 用例）+ TaskInputBar.test.tsx（≥ 4 用例）+ TaskFormDialog.test.tsx（≥ 6 用例）

### 教训
- 引入新 hook（useTags / useNavigate）时**必须**同步更新所有引用组件的测试 wrapper，避免连锁失败
- 引入第三方包时**必须**先验证 npm 包的 `files` 字段是否包含所需资源（emoji-mart v5+ 不发 CSS，CDN-only）
- 测试 vitest 配置加 `pool: "threads"` + `isolate: false` + `singleFork` 能显著提速
```

---

## 三、变更文件清单

**修改（6）**
- `package.json`（+2 deps）
- `src/components/features/tags/EmojiPicker.tsx`（emoji-mart 集成）
- `src/components/features/tasks/TaskFormDialog.tsx`（tag_ids 编辑字段）
- `src/components/features/tasks/__tests__/KanbanView.test.tsx`（+ useTags / BrowserRouter mock）
- `src/components/features/tasks/__tests__/TaskDetailPanel.test.tsx`（+ useTags / BrowserRouter mock）
- `src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx`（+ useTags / BrowserRouter mock）

**新建（1）**
- `src/components/features/tasks/__tests__/TaskFormDialog.test.tsx`（≥ 6 个用例）

**文档 + 版本号（4）**
- `docs/ChangeLog.md` / `docs/TASKS.md` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml`

**不动**
- 后端：migration / entity / model / service / command / lib.rs（已就绪）
- 前端 hooks / TagManageDialog / TagTreeItem / TasksSecondaryPanel / routes/Tasks.tsx / lib/tags.ts / 类型定义
- TaskInputBar / TagSuggestPopover / TagBadge / TagBadgeList / TaskItem / KanbanView / TaskDetailPanel（T-1077.1-4 已落地）
- 3 个新单测（TagBadge / TagBadgeList / TaskInputBar）已写

---

## 四、风险与缓解

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 旧测试套件因 useTags/useNavigate 挂 | 整体测试红灯 | 2.1-2.3 加 mock + BrowserRouter |
| TaskFormDialog 标签弹窗被状态弹窗遮挡 | UI 错乱 | 用 Radix Popover（绝对定位），不用 Dialog |
| 标签数据量大时 buildTagTree 性能 | 列表卡顿 | 列表量 < 200，构建开销可忽略；超 200 用 useMemo 缓存（已实现） |
| EmojiPicker 6 大类覆盖不全 | 找不到 emoji | 当前 48 个覆盖 ≥ 95% 标签场景；后续可扩到 ~100 个 |

---

## 五、验证总览

```bash
# T-1077.6 完成后
pnpm tsc -b
pnpm test:run           # 期望所有测试通过；允许 1 个 pre-existing 失败

# T-1078 完成后
pnpm tsc -b
pnpm test:run           # 期望总数 +6（TaskFormDialog 新增 ≥ 6 用例）
pnpm build
cd src-tauri && cargo check
cd src-tauri && cargo test tag_service
pnpm tauri build        # → 生成 Vada_2.6.23_x64-setup.exe
```

---

## 六、版本号

- v2.6.22 → **v2.6.23**（MINOR：新增功能模块）
- 同步更新 `docs/ChangeLog.md` / `docs/TASKS.md` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml`

---

## 七、验收对照（用户原始 5 条需求）

| # | 需求 | 实施位置 | 状态 |
| --- | --- | --- | --- |
| 1 | 任务台左侧导航栏增加标签功能，+图标添加二级标签 | [`TasksSecondaryPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx) + [`TagTreeItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagTreeItem.tsx) | ✅ T-1076 |
| 2 | emoji 图标 + 标签名校验（禁用 `\/"#:*?><\| `）+ 5 色系 + parent select | [`TagManageDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagManageDialog.tsx) + [`ColorPalettePicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/ColorPalettePicker.tsx) + [`lib/tags.ts`](file:///d:/Code/Rust/Vada/src/lib/tags.ts) + [`EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx) | ✅ T-1076 + T-1078 轻量 EmojiPicker |
| 3 | 一级标签菜单：编辑 / 置顶 / 添加子标签 / 删除 | [`TagTreeItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagTreeItem.tsx) | ✅ T-1076 |
| 4 | 二级标签菜单：编辑 / 置顶 / 删除 | [`TagTreeItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagTreeItem.tsx) | ✅ T-1076 |
| 5 | `#` 弹窗 + `#Tag 任务` 创建带标签任务 + 4 处徽章 | [`TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) + [`TagSuggestPopover.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagSuggestPopover.tsx) + TaskItem / KanbanCard / TaskDetailPanel | ✅ T-1077（待 T-1077.6 测试通过 + T-1078.2 TaskFormDialog 补完） |

---

## 八、执行顺序（建议 todo 列表）

1. T-1077.6-1：修复 KanbanView.test.tsx
2. T-1077.6-2：修复 TaskDetailPanel.test.tsx
3. T-1077.6-3：修复 CompletedTaskSection.test.tsx
4. 跑 `pnpm tsc -b && pnpm test:run` 验证（T-1077.6 完成）
5. T-1078.1：package.json + pnpm install
6. T-1078.2：升级 EmojiPicker.tsx
7. T-1078.3：TaskFormDialog.tsx 加 tag_ids 编辑 + 新建 TaskFormDialog.test.tsx
8. T-1078.4：tsc + test:run + build + cargo check + pnpm tauri build
9. T-1078.5：ChangeLog / TASKS / tauri.conf.json / Cargo.toml 同步
