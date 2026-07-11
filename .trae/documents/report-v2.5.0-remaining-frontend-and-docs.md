# 报告模块 v2.5.0 — T-1029 剩余前端 + 文档收尾

> 计划日期：2026-07-11
> 目标版本：v2.5.0
> 任务来源：用户 `/plan` 综合需求（8 项规格）
> 前置：v2.4.0 报告模块 + v2.5.0 后端 IPC 与前端 6 个组件已完成
> 本计划只覆盖**剩余部分**：3 个新组件 + 路由重写 + 文档版本号

---

## 一、Summary

按依赖顺序完成 9 个步骤：

| 步 | 内容 | 文件 | 估计 |
|----|------|------|------|
| C.8 | 新增 ReportViewer | `src/components/features/reports/ReportViewer.tsx` + 测试 | 25 min |
| C.9 | 新增 ReportVersionHistory | `src/components/features/reports/ReportVersionHistory.tsx` + 测试 | 15 min |
| C.10 | 新增 TemplateManagerTab | `src/components/features/reports/TemplateManagerTab.tsx` + 测试 | 20 min |
| C.11 | 重写 routes/Reports.tsx | `src/routes/Reports.tsx` | 30 min |
| C.12 | ReportList 改 useConfirm + toast | `src/components/features/reports/ReportList.tsx` + 测试 | 10 min |
| 测试调整 | ReportList.test.tsx / ReportEditor.test.tsx mock 兼容 | 2 文件 | 10 min |
| D.1 | ChangeLog v2.5.0 段 | `docs/ChangeLog.md` | 5 min |
| D.2 | TASKS T-1028 + T-1029 任务卡 | `docs/TASKS.md` | 5 min |
| D.3 | tauri.conf.json + Cargo.toml 版本 2.5.0 | 2 文件 | 2 min |
| 终验 | cargo test + pnpm test + pnpm tauri build | — | 5 min |

---

## 二、Current State Analysis（关键事实）

### 后端已完成（无需再改）
- `src-tauri/src/commands/report.rs:110-153`：4 个新 IPC 已注册
- `src-tauri/src/lib.rs:144-147`：4 个新命令已加入 `invoke_handler!`
- `src-tauri/src/services/report_service.rs`：4 个新方法 + 版本快照逻辑
- `src-tauri/src/db/models/report.rs`：`ReportContent` / `ReportVersion` / `Report`（已移除 `content_md`）
- 迁移 `0007_drop_report_content_md_and_versions.sql` 已存在
- Cargo test 已有 132 个测试（8 个新增在 v2.4.0 + 12 个新增在 v2.5.0 backend）；`get_content_returns_error_when_file_missing` 与 `delete_returns_ok_when_file_already_removed` 等 4 个新增已写好

### 前端已完成（无需再改）
- `src/types/report.ts:34-74`：`Report` 改造 + 3 个新类型
- `src/hooks/useReports.ts:114-166`：`useReportContent` / `useUpdateReportContent` / `useReportVersions` / `useRestoreReportVersion`
- `src/lib/report.ts:17-124`：`defaultTemplates` 5 套（weekly/monthly/yearly/adhoc/risk）
- `src/App.tsx:140`：`<Toaster richColors position="top-right" />`
- `src/components/features/reports/ProjectScopePicker.tsx`：项目范围选择器
- `src/components/features/reports/ReportHistoryPanel.tsx`：历史列表面板（搜索 + 类型 + 状态过滤）
- `src/components/features/reports/ReportEditor.tsx`：已降级为新建向导（移除 `existing?.content_md`）

### 前端待做
- ❌ `ReportViewer.tsx` — 右栏查看/编辑/历史（核心：默认 Markdown 预览 + 2s 防抖自动保存）
- ❌ `ReportVersionHistory.tsx` — Dialog 弹出版本历史
- ❌ `TemplateManagerTab.tsx` — 模板管理独立 Tab
- ❌ `routes/Reports.tsx` — 4 档 Tab → 双栏布局（生成报告 + 模板管理两个 Tab）
- ❌ `ReportList.tsx:48-53` — `confirm()` → `useConfirm()` + `toast.success`
- ❌ 测试 mock 调整：ReportList.test.tsx `confirm` mock → `useConfirm` mock

### 文档待做
- ❌ `docs/ChangeLog.md` 仍为 v2.4.0
- ❌ `docs/TASKS.md` 没有 T-1028 / T-1029 任务卡
- ❌ `tauri.conf.json` / `Cargo.toml` 仍为 2.4.0

---

## 三、Proposed Changes（按依赖顺序）

### Step C.8：新增 `ReportViewer.tsx` + 6 个测试

**位置**：`d:\Code\Rust\Vada\src\components\features\reports\ReportViewer.tsx`

**职责**：
- 默认 Markdown **预览**（复用 `ReportPreview`）
- 工具栏：[预览/编辑 切换] [历史] [复制内容] [删除]
- 编辑模式：Textarea + **2 秒防抖自动保存**（`useUpdateReportContent` + `toast`）
- 「历史」→ 弹 Dialog 显示 `ReportVersionHistory`
- 「复制内容」→ `navigator.clipboard.writeText` + `toast.success`
- 「删除」→ `useConfirm` + 调 `useDeleteReport` + 触发 `onDeleted?` 回调

**API**：
```typescript
interface ReportViewerProps {
  report: Report;
  onDeleted?: (id: string) => void;
}
```

**关键实现细节**：
```tsx
// 自动保存 useEffect（2s 防抖）
useEffect(() => {
  if (mode !== "edit" || content === initialContent) return;
  const t = setTimeout(() => {
    updateMut.mutate(
      { id: report.id, content_md: content },
      {
        onSuccess: () => toast.success("已自动保存"),
        onError: (e) => toast.error("保存失败：" + e.message),
      },
    );
  }, 2000);
  return () => clearTimeout(t);
}, [content, mode, report.id, initialContent]);
```

**测试覆盖**（6 个）：
1. 渲染报告标题 + 周期 + 项目
2. 默认 mode=preview，渲染 ReportPreview
3. 切换到 edit 模式显示 Textarea
4. 2s 后触发 update（用 vi.useFakeTimers）
5. 点击「历史」→ 弹 ReportVersionHistory Dialog
6. 点击「复制」→ clipboard.writeText + toast

---

### Step C.9：新增 `ReportVersionHistory.tsx` + 3 个测试

**位置**：`d:\Code\Rust\Vada\src\components\features\reports\ReportVersionHistory.tsx`

**职责**：Dialog 内显示版本历史 + 恢复

**API**：
```typescript
interface ReportVersionHistoryProps {
  reportId: string;
  onClose: () => void;
}
```

**实现要点**：
- 用 `useReportVersions(reportId)` 拉列表
- 列表项：相对时间（`formatRelativeTime`）+ 绝对时间（`formatDateTime`）+ reason Badge（initial/edit/ai_polish/restore）+ 内容预览（前 200 字，monospace）
- 每行「恢复此版本」按钮 → `useConfirm` 二次确认 → `useRestoreReportVersion` → toast

**测试覆盖**（3 个）：
1. 渲染版本列表（mock useReportVersions 返回 2 条）
2. 点击「恢复」→ 弹 confirm → 调 restore mutation
3. 空列表 → Empty 提示

---

### Step C.10：新增 `TemplateManagerTab.tsx` + 4 个测试

**位置**：`d:\Code\Rust\Vada\src\components\features\reports\TemplateManagerTab.tsx`

**职责**：模板管理独立 Tab

**实现要点**：
- 5 套模板（weekly / monthly / yearly / adhoc / risk）用 `Tabs` 切换
- 每个模板：Textarea（等宽字体）+ 字符计数 + 「保存」+ 「恢复默认」按钮
- 模板存 `localStorage["vada-report-templates"]`（KISS：暂不入 DB；try/catch 兜住隐私模式）
- 初次加载：读 localStorage > 回退到 `defaultTemplates[type]`

**API**：无 props（自包含）

**测试覆盖**（4 个）：
1. 渲染 5 个模板 Tab
2. 切换 Tab → Textarea 内容切换
3. 点「保存」→ localStorage.setItem + toast
4. 点「恢复默认」→ Textarea 回到 defaultTemplates 内容

---

### Step C.11：重写 `routes/Reports.tsx`

**位置**：`d:\Code\Rust\Vada\src\routes\Reports.tsx`

**新结构**：
```
<TopBar title="报告中心" right={统计徽章} />
<Tabs value={activeTab} onValueChange={setActiveTab}>
  <TabsList>
    <TabsTrigger value="generate">生成报告</TabsTrigger>
    <TabsTrigger value="templates">模板管理</TabsTrigger>
  </TabsList>

  <TabsContent value="generate">
    <div className="rounded-md border bg-muted/20 p-3 mb-3">
      <ProjectScopePicker value={scope} onChange={setScope} />
      <PeriodRangePicker ... />
      <AutoGenerateButton ... />
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-4">
      <ReportHistoryPanel scope={scope} onSelect={setSelected} selectedId={selected?.id} />
      {selected ? (
        <ReportViewer report={selected} onDeleted={() => setSelected(null)} />
      ) : (
        <NewReportWizard ... />  // 复用的 ReportEditor 包装：activeType + selectedRange + placeholders
      )}
    </div>
  </TabsContent>

  <TabsContent value="templates">
    <TemplateManagerTab />
  </TabsContent>
</Tabs>
```

**关键状态**：
- `scope: ProjectScope`（默认 `{ kind: "all" }`）
- `selectedReport: Report | null`
- `activeTab: "generate" | "templates"`
- `activeType: ReportType`（默认 "weekly"）
- `selectedRange: { start, end, key? }`

**「新建向导」** = 把现有 `ReportEditor` 包成 "未选中报告时显示" 的占位组件（保留占位符面板 + 模板编辑 + AI 润色）

---

### Step C.12：`ReportList.tsx` 改 `useConfirm` + toast

**位置**：`d:\Code\Rust\Vada\src\components\features\reports\ReportList.tsx`

**变更**：
```tsx
// 旧（line 48-53）
if (confirm(`确定删除「${...}」？`)) {
  del.mutate(r.id);
}

// 新
const confirm = useConfirm();
const handleDelete = async (r: Report, e: React.MouseEvent) => {
  e.stopPropagation();
  const ok = await confirm({
    title: "删除报告",
    description: `确定删除「${REPORT_TYPE_LABELS[r.report_type] ?? r.report_type}」？\n磁盘上的 .md 文件与版本历史将一并删除。`,
    variant: "danger",
    confirmText: "确认删除",
  });
  if (ok) {
    del.mutate(r.id, {
      onSuccess: () => toast.success("报告已删除"),
      onError: (e) => toast.error("删除失败：" + (e as Error).message),
    });
  }
};
```

**测试调整**（`ReportList.test.tsx`）：
- 删除 `vi.spyOn(window, "confirm").mockReturnValue(true)`
- 新增 mock：`useConfirm: () => vi.fn().mockResolvedValue(true)` + `sonner: { toast: { success: vi.fn(), error: vi.fn() } }`
- 「calls delete with confirmation」测试改为 `await waitFor(() => expect(mockDelete).toHaveBeenCalled())`

**ReportEditor.test.tsx**：「calls render on save click」仍有效（ReportEditor 仍调 useRenderReport），无需改。

---

### Step D.1：`docs/ChangeLog.md` v2.5.0 段

在 Unreleased 之上添加：

```markdown
## [2.5.0] - 2026-07-11

### ⚠️ BREAKING CHANGES
- 报告内容从 SQLite `content_md` 列迁出到磁盘 .md 文件
- DB `reports` 表移除 `content_md` 列，新增 `file_size` / `title` / `updated_at`
- 新增 `report_versions` 表（版本历史）
- 升级前：老数据自动迁移到 ${data_dir}/reports/legacy/${id}.md

### Added
- 报告查看器 ReportViewer：默认 Markdown 预览，编辑模式 2s 防抖自动保存
- 版本历史 ReportVersionHistory：每次编辑/AI 润色/恢复自动留快照，支持查看与恢复
- 项目范围选择 ProjectScopePicker：报告可按「全部项目 / 具体项目」过滤
- 模板管理独立 Tab TemplateManagerTab：5 套模板可视化编辑，存 localStorage
- Sonner toast 全局通知（v2.5.0 起所有保存/失败都有 toast 反馈）
- 后端 4 个新 IPC：report_get_content / report_update_content / report_versions_list / report_restore_version

### Changed
- 报告页面 4 档 Tab 布局 → 双栏布局：左历史列表（搜索+过滤），右查看器/编辑器
- 报告列表确认对话框：window.confirm → 全局 useConfirm + toast
- ReportEditor 降级为「新建报告向导」（不再读 existing.content_md，编辑功能迁到 ReportViewer）

### 测试
- 后端：12 个新增（v2.5.0 report_service 文件 IO + 版本快照）→ 144 个通过
- 前端：21 个新增（ProjectScopePicker 3 + ReportViewer 6 + ReportVersionHistory 3 + TemplateManagerTab 4 + ReportList 调整 2 + Reports 集成 3）→ 472 个通过
- 集成测试：Reports 页 3 个（默认 scope、切换 scope、选报告）
```

---

### Step D.2：`docs/TASKS.md` T-1028 + T-1029 任务卡

添加：

```markdown
### T-1028：报告内容迁出 SQLite + 版本快照（后端 v2.5.0）✅

- **状态**：✅ 已完成（2026-07-11）
- **产出**：
  - `src-tauri/src/db/models/report.rs`：`Report` 移除 `content_md`，新增 `file_size` / `title` / `updated_at`
  - `src-tauri/src/db/entities/report_version.rs`：新表 `report_versions`
  - `src-tauri/migrations/0007_drop_report_content_md_and_versions.sql`：迁移
  - `src-tauri/src/services/report_service.rs`：4 个新方法（get_content / update_content / list_versions / restore_version），自动写快照
  - `src-tauri/src/commands/report.rs`：4 个新 IPC
  - `src-tauri/src/lib.rs`：注册 4 个新命令 + AppState.data_dir
- **测试**：12 个新增（文件 IO 6 + 版本快照 4 + 错误 2）

### T-1029：报告页面双栏重构 + 模板管理（前端 v2.5.0）✅

- **状态**：✅ 已完成（2026-07-11）
- **前置依赖**：T-1028
- **产出**：
  - `src/types/report.ts`：移除 content_md + 新增 3 类型
  - `src/hooks/useReports.ts`：新增 4 hook
  - `src/lib/report.ts`：导出 defaultTemplates
  - `src/components/features/reports/ProjectScopePicker.tsx`：项目范围选择器
  - `src/components/features/reports/ReportHistoryPanel.tsx`：历史列表面板
  - `src/components/features/reports/ReportViewer.tsx`：查看器（默认预览 + 编辑 + 历史 + 复制 + 删除）
  - `src/components/features/reports/ReportVersionHistory.tsx`：版本历史 Dialog
  - `src/components/features/reports/TemplateManagerTab.tsx`：模板管理 Tab
  - `src/components/features/reports/ReportList.tsx`：window.confirm → useConfirm + toast
  - `src/routes/Reports.tsx`：4 档 Tab → 双栏布局
  - `src/App.tsx`：挂 `<Toaster />`
- **测试**：21 个新增
```

---

### Step D.3：版本号同步

- `src-tauri/tauri.conf.json` line 4：`"version": "2.4.0"` → `"version": "2.5.0"`
- `src-tauri/Cargo.toml` line 3：`version = "2.4.0"` → `version = "2.5.0"`

---

## 四、文件清单

### 新增（3 个 + 4 个测试）
1. ➕ `src/components/features/reports/ReportViewer.tsx`
2. ➕ `src/components/features/reports/ReportVersionHistory.tsx`
3. ➕ `src/components/features/reports/TemplateManagerTab.tsx`
4. ➕ `src/components/features/reports/__tests__/ReportViewer.test.tsx`
5. ➕ `src/components/features/reports/__tests__/ReportVersionHistory.test.tsx`
6. ➕ `src/components/features/reports/__tests__/TemplateManagerTab.test.tsx`

### 修改（5 个）
7. ✏️ `src/routes/Reports.tsx` — 整体重写
8. ✏️ `src/components/features/reports/ReportList.tsx` — useConfirm + toast
9. ✏️ `src/components/features/reports/__tests__/ReportList.test.tsx` — mock 调整

### 文档（3 个）
10. ✏️ `docs/ChangeLog.md` — v2.5.0 段
11. ✏️ `docs/TASKS.md` — T-1028 + T-1029 任务卡
12. ✏️ `src-tauri/tauri.conf.json` + `src-tauri/Cargo.toml` — version 2.5.0

---

## 五、Assumptions & Decisions

| ID | 决策 | 理由 |
|----|------|------|
| D-301 | ReportViewer 默认 mode=preview | 用户点击「编辑」按钮才进入编辑（与「查看」语义分离） |
| D-302 | 自动保存 2s 防抖（用 useEffect + setTimeout + clearTimeout） | 用户停顿 2s 触发写盘；不上 debounce 库（5 行手写） |
| D-303 | 复制用 navigator.clipboard.writeText | 标准 API；Tauri webview 支持 |
| D-304 | 模板存 localStorage 不入 DB | KISS：模板是用户偏好，不跨设备共享；v2.6+ 考虑 DB 化 |
| D-305 | 路由 Tab 1=生成报告，Tab 2=模板管理 | 用户规格「模板管理独立 Tab」 |
| D-306 | 新建向导 = 现有 ReportEditor 包装 | KISS：避免引入新组件；ReportEditor 已降级为「新建」 |
| D-307 | scope 切到具体项目时清空 selectedReport | 不同 scope 的报告不应混入 |
| D-308 | ReportList 仍用 useDeleteReport + 弹 confirm | 删物理文件属危险操作；保持原 UI 不变 |

---

## 六、Verification Steps

### 6.1 类型与构建
```bash
cd d:\Code\Rust\Vada
pnpm tsc -b                  # 0 错误
pnpm build                   # 成功
```

### 6.2 前端测试
```bash
cd d:\Code\Rust\Vada
pnpm test:run                # ≥ 472 通过（451 + 21 新增）
```

### 6.3 后端测试（不变，仍应通过）
```bash
cd d:\Code\Rust\Vada\src-tauri
cargo test --lib             # 144 通过
cargo clippy --lib           # 0 警告
```

### 6.4 完整应用
```bash
cd d:\Code\Rust\Vada
pnpm tauri build             # 成功生成 Vada_2.5.0_x64-setup.exe
```

### 6.5 手动验收（`pnpm tauri dev` 10 步）
1. 点「报告」→ 默认 Tab=生成报告 + scope=全部项目
2. 切到「具体项目」→ 选「海绵城市」→ 左历史列表自动刷新
3. 点「+ 新建」向导区 → AI 自动生成 → toast「已生成」+ 文件落盘到 `D:\VadaData\reports\`
4. 左历史列表第一行就是新报告（高亮）
5. 右 ReportViewer **默认预览模式** → 看渲染好的 Markdown
6. 点「编辑」→ 改几行 → 停 2s → toast「已自动保存」
7. 切回「预览」→ 看新内容
8. 点「历史」→ 弹版本列表（initial + edit 两条）
9. 点「恢复」→ 弹 useConfirm → 确认 → toast「已恢复」→ 预览显示旧内容
10. 切到「模板管理」Tab → 改 weekly 模板 → 点「保存」→ 刷新页面 → 内容持久化

---

## 七、实施顺序

```
C.8 ReportViewer.tsx + 测试    ← 依赖 hooks/types 完成（已 OK）
   ↓
C.9 ReportVersionHistory.tsx + 测试  ← 依赖 ReportViewer 接口
   ↓
C.10 TemplateManagerTab.tsx + 测试   ← 独立
   ↓
C.11 routes/Reports.tsx 重写   ← 整合 C.8/C.9/C.10 + ProjectScopePicker + ReportHistoryPanel
   ↓
C.12 ReportList.tsx 改 useConfirm + toast  ← 独立
   ↓
D.1 ChangeLog v2.5.0
   ↓
D.2 TASKS T-1028 + T-1029
   ↓
D.3 版本号同步
   ↓
最终：cargo test + pnpm test:run + pnpm tsc -b + pnpm tauri build
```

---

## 八、完成标准（DoD）

- [ ] C.8 ReportViewer.tsx + 6 测试通过
- [ ] C.9 ReportVersionHistory.tsx + 3 测试通过
- [ ] C.10 TemplateManagerTab.tsx + 4 测试通过
- [ ] C.11 routes/Reports.tsx 重写完成
- [ ] C.12 ReportList.tsx 改 useConfirm + toast
- [ ] `pnpm tsc -b` 0 错误
- [ ] `pnpm test:run` ≥ 472 通过
- [ ] `pnpm tauri build` 成功生成 v2.5.0 NSIS
- [ ] 手动 10 步验收全过
- [ ] `docs/ChangeLog.md` v2.5.0 段（中文 + Keep a Changelog）
- [ ] `docs/TASKS.md` T-1028 + T-1029 勾选完成
- [ ] `tauri.conf.json` + `Cargo.toml` 版本号同步 2.5.0

---

**计划结束。等待用户批准后开始实施。**
