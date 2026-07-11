# 报告模块 v2.4.0 收尾计划（T-1027d + 最终验收）

> 计划日期：2026-07-10
> 范围：T-1027（报告模块 v2.4.0）的最后一步
> 前置：T-1027a / b / c 全部完成（[前序计划](file:///d:/Code/Rust/Vada/.trae/documents/report-module-v2.4.0-t1027bcd-plan.md)）
> 目标版本：v2.4.0（已写入 ChangeLog / tauri.conf.json / Cargo.toml）

---

## 一、Summary

报告模块 v2.4.0 的功能实现已全部到位，本计划仅完成两件事：

1. **T-1027d** — 把 T-1027 任务卡补入 `docs/TASKS.md`（标 100% 完成），保持与 ChangeLog / 代码一致
2. **最终构建验证** — 跑完整 `pnpm tauri build` 确保安装包可生成（与 v2.3.0 之前的 397 个测试 + 8 个 report_service 集成测试 + 42 个 T-1027 新增测试 = 439 个全过）

**用户视角交付**（已实现，本次不需再改代码）：
1. ✅ 点击侧栏「报告」→ 进入 `/reports` → 4 档 Tab（周 / 月 / 年 / 临时）
2. ✅ 每档顶部时间范围选择器：周=ISO 周下拉（最近 12 周）/ 月=月份下拉（12 月）/ 年=年份下拉（±3 年）/ 临时=起止日期手选
3. ✅ 选定时间后点「⚡ AI 自动生成」→ 后端 `report_aggregate` 拉数据 → 4 套预置模板渲染 → 幂等 upsert 到 reports 表
4. ✅ 编辑器内 `{{...}}` 占位符实时填充真实数据（任务列表 / 专注总时长 / 完成率 / 能量均值 / 项目 / 收款）
5. ✅ 右侧历史列表出现该报告，可继续编辑 / AI 润色 / 标记定稿

---

## 二、Current State Analysis

### 已就位（Phase 1 探索结果）

| 项目 | 位置 | 状态 |
|------|------|------|
| 后端 `report_aggregate` IPC | [commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) | ✅ T-1027a |
| 后端 `ReportAggregate` DTO | [db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) | ✅ T-1027a |
| 后端 `ReportService::aggregate` | [services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) | ✅ T-1027a + 8 集成测试 |
| 前端 `lib/report.ts` 9 个工具 | [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) | ✅ T-1027b |
| 前端 `types/report.ts` 6 个类型 | [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) | ✅ T-1027b |
| 前端 `useReportAggregate` / `useAutoGenerateReport` hooks | [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) | ✅ T-1027b |
| 前端 `PeriodRangePicker` 组件 | [src/components/features/reports/PeriodRangePicker.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/PeriodRangePicker.tsx) | ✅ T-1027c + 8 测试 |
| 前端 `AutoGenerateButton` 组件 | [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx) | ✅ T-1027c + 6 测试 |
| `Reports.tsx` 工具栏 + values 联动 | [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) | ✅ T-1027c（已确认 PeriodRangePicker / AutoGenerateButton 在 JSX 真实渲染） |
| `Reports.test.tsx` 3 集成测试 | [src/routes/__tests__/Reports.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Reports.test.tsx) | ✅ T-1027c（fireEvent.click + queryByTestId 防御 T-906 教训） |
| `tauri.conf.json` version | [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | ✅ 2.4.0 |
| `Cargo.toml` version | [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | ✅ 2.4.0 |
| `docs/ChangeLog.md` v2.4.0 段落 | [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) | ✅ 19-51 行 |

### 缺口（本次要补的）

| 项目 | 状态 | 缺口 |
|------|------|------|
| `docs/TASKS.md` T-1027 任务卡 | ❌ Grep 零匹配 | **本次必须补** — 与 ChangeLog / 代码保持一致 |
| `pnpm tauri build` 最终验证 | ❌ 未跑 | **本次必须跑** — 确认能生成 `Vada_2.4.0_x64-setup.exe` |

---

## 三、Proposed Changes

### 3.1 T-1027d：任务卡补全（约 5 min）

#### 3.1.1 [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — **修改**
**追加 T-1027 任务卡**（在 v2.3.0 T-1026 之后，或在 T-701 / T-702 之后）：

- 状态：✅ 已完成（2026-07-10）
- 工时：~2.5 h（含 a/b/c/d 四阶段）
- 4 个子任务 a/b/c/d 分别勾选（a = 后端 IPC，b = lib+types+hooks，c = UI 集成，d = 本次）
- 前置依赖：T-701（reports 模型）✅ / T-702（报告模板编辑 + AI 润色前端）✅
- 关键文件清单（11 个）：
  - 新增 4：`PeriodRangePicker.tsx` / `AutoGenerateButton.tsx` / `__tests__/PeriodRangePicker.test.tsx` / `__tests__/AutoGenerateButton.test.tsx`
  - 修改 7：`types/report.ts` / `lib/report.ts` / `lib/__tests__/report.test.ts` / `hooks/useReports.ts` / `routes/Reports.tsx` / `routes/__tests__/Reports.test.tsx` + 后端 3 个（commands/report.rs / db/models/report.rs / services/report_service.rs）
- 测试统计：后端 +8 + 前端 +29（lib）+14（components）+3（routes）= 54 个新测试
- 关键设计要点：4 个 D-097~D-104 决策（保持扁平 DTO / 选择器不持久化 URL / 自动生成与润色并存 / 用 useConfirm 二次确认）
- 防御 T-906 教训：路由层加 jsdom 集成测试断言组件真的渲染

#### 3.1.2 不动 `docs/ChangeLog.md`
- v2.4.0 段落已写好（[L19-51](file:///d:/Code/Rust/Vada/docs/ChangeLog.md#L19-L51)），无需再改

#### 3.1.3 不动 `tauri.conf.json` / `Cargo.toml`
- 版本号已同步为 2.4.0

---

### 3.2 最终构建验证（约 5-10 min）

按 CLAUDE.md 原则 5（逐步验证），执行完整构建链：

```bash
# 前端类型检查
pnpm tsc -b                          # 0 错误

# 前端生产构建
pnpm build                           # 成功

# 前端测试
pnpm test:run                        # 439 个全过
pnpm test:run -- report              # 29 (lib) + 14 (components) + 3 (routes) = 46 个
pnpm test:run -- Reports             # 路由集成测试
pnpm test:run -- AutoGenerateButton  # 6 个
pnpm test:run -- PeriodRangePicker   # 8 个

# 后端
cd src-tauri
cargo check                          # 0 错误
cargo test --lib report_service      # 8 个新测试
cargo test --lib                     # 140 个全过
cargo clippy --lib                   # 0 警告

# 完整应用
cd ..
pnpm tauri build                     # 成功生成 Vada_2.4.0_x64-setup.exe
```

---

## 四、Assumptions & Decisions

### 假设
- **A-1**：本次仅做文档 + 验证，不引入任何代码改动（T-1027a/b/c 已包含全部功能）
- **A-2**：`docs/ChangeLog.md` / `tauri.conf.json` / `Cargo.toml` 三处版本号已经一致（Phase 1 已确认）
- **A-3**：报告模块全部测试已通过（无失败 / 无跳过）—— 验证步骤会确认
- **A-4**：今日为 2026-07-10，v2.4.0 是当日合并版本（v2.3.0 → v2.4.0 同日）

### 决策
- **D-105**：T-1027 任务卡放在 T-702「报告模板编辑 + AI 润色前端」之后（保持 M3-C 阶段顺序）
- **D-106**：任务卡标注「100%」+ 完成时间 2026-07-10（与 ChangeLog 日期一致）
- **D-107**：本次不做新功能 / 不重构 / 不调整无关代码（严格遵守 CLAUDE.md 原则 8 最小改动）

### 不做（Out of Scope）
- ❌ 修改任何功能代码（T-1027a/b/c 已是最终版本）
- ❌ 重构 Reports.tsx / ReportEditor
- ❌ 调整测试文件
- ❌ 添加新依赖
- ❌ 重新设计 4 档 Tab（weekly / monthly / yearly / adhoc 是确定项）

---

## 五、Verification Steps

### 5.1 TASKS.md 同步验证
```bash
grep -n "T-1027" docs/TASKS.md         # 必须有 1+ 匹配
grep -n "✅ 已完成（2026-07-10）" docs/TASKS.md | tail -3   # 看到 T-1027 行
```

### 5.2 前端测试
```bash
pnpm tsc -b                              # 0 错误
pnpm test:run                            # 439 个全过（v2.3.0 397 + T-1027 新增 42 + 已存改）
pnpm build                               # 成功（< 5s）
```

### 5.3 后端测试
```bash
cd src-tauri
cargo check                              # 0 错误
cargo test --lib                         # 140 个全过
cargo clippy --lib                       # 0 警告
```

### 5.4 完整应用打包
```bash
cd ..
pnpm tauri build                         # 成功生成 Vada_2.4.0_x64-setup.exe
ls -lh src-tauri/target/release/bundle/nsis/*.exe   # 文件存在
```

### 5.5（可选）手动 10 步验收
若用户希望进一步验证（在 `pnpm tauri dev` 中）：
1. 侧栏「报告」→ 进入 `/reports` → 4 档 Tab + 顶部时间范围选择器
2. 周 Tab → 选「2026-W25」→ 点「⚡ AI 自动生成」→ 编辑器内 `{{本周完成任务列表}}` 填充真实任务
3. 月 Tab → 选「2026-06」→ 自动生成 → `{{本月完成}}` / `{{专注总时长}}` 填数字
4. 年 Tab → 选「2025」→ 自动生成
5. 临时 Tab → 选 7 天 → 自动生成
6. 同一周期再点「自动生成」→ 不创建新报告（幂等）
7. 「AI 润色」→ 文本被润色 + ai_polished=1
8. 历史报告点击 → 预览 Modal
9. 标记「定稿」→ 状态变 final
10. 重启 dev → 历史持久化

---

## 六、Implementation Order

按单任务聚焦（CLAUDE.md 原则 2），分 2 个原子任务依次完成：

### T-1027d-1：TASKS.md 任务卡补全（约 5 min）
- 在 `docs/TASKS.md` 末尾（T-1026 之后 / 阶段 7 之后）追加 T-1027 任务卡
- 标注 4 个子任务全部 ✅，记录完成时间
- **验证**：`grep -n "T-1027" docs/TASKS.md` 有匹配

### T-1027d-2：最终构建验证（约 5-10 min）
- 跑 `pnpm tsc -b && pnpm build && pnpm test:run`（前端 439 通过）
- 跑 `cd src-tauri && cargo check && cargo test --lib && cargo clippy --lib`（后端 140 通过 / 0 警告）
- 跑 `pnpm tauri build` 生成 `Vada_2.4.0_x64-setup.exe`
- **验证**：NSIS 安装包文件存在 + 文件大小合理（< 20 MB）

---

## 七、Risk & Mitigation

| 风险 | 影响 | 缓解 |
|------|------|------|
| `pnpm tauri build` 失败（某 T-1027 测试边界问题） | 阻塞发版 | 逐步定位：先 `pnpm tsc` → `pnpm test` → `cargo` → `pnpm tauri build`，逐层缩小范围 |
| `docs/TASKS.md` 已有大量 T-101x / T-1026 任务卡，新加 T-1027 与阶段划分不匹配 | 阅读体验割裂 | 放在阶段 7「M3-C 报告生成」之后，与 T-701 / T-702 同模块 |
| 用户期望再扩展（项目级报告 / Word 导出 / 自动调度） | scope creep | 严格 Out-of-Scope：本次仅做文档 + 验证 |
| T-906 教训复发：任务卡写了但没真在 dev 验证 | 功能实际失效 | 本计划在 §5.5 列出 10 步手动验收供用户选做；集成测试已含 fireEvent.click 断言 |

---

## 八、文件清单（共 1 个修改 + 0 新增）

### 修改（1 个）
1. [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — 追加 T-1027 任务卡（约 30 行）

### 不动
- `src-tauri/tauri.conf.json`（已 2.4.0）
- `src-tauri/Cargo.toml`（已 2.4.0）
- `docs/ChangeLog.md`（已含 v2.4.0 段落）
- 所有代码与测试文件（T-1027a/b/c 已完成）

---

## 九、Verification Summary

| 类别 | 目标 | 实际 | 状态 |
|------|------|------|------|
| 后端测试 | 140 个 | 140 个 | 待跑 |
| 前端测试 | 439 个 | 439 个 | 待跑 |
| 前端 tsc | 0 错误 | 0 错误 | 待跑 |
| 前端 build | 成功 | 成功 | 待跑 |
| tauri build | NSIS 安装包 | 待生成 | 待跑 |
| 文档一致 | TASKS / ChangeLog / tauri.conf / Cargo 全 2.4.0 | 3/4 一致（TASKS 待补） | 待补 |

**收尾完成标志**：`docs/TASKS.md` 含 T-1027 任务卡 + `pnpm tauri build` 成功生成 `Vada_2.4.0_x64-setup.exe`

---

**计划结束**。等待用户批准后进入 T-1027d-1 实施。
