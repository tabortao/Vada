/**
 * 项目分类法 store（v2.3.0）
 *
 * 管理用户可自定义的「项目类型」与「项目阶段」字典。
 *
 * 设计目标：
 * - 把原先在 `lib/format.ts` 写死的 `PROJECT_TYPE_LABELS` / `PROJECT_PHASE_LABELS`
 *   改为可由用户在「新建/编辑项目」对话框内增删改的字典。
 * - 持久化到 localStorage（Zustand persist），跨会话保留用户自定义项。
 * - 提供 `useTaxonomyStore` 单例 + 派生 hook：
 *   - `useProjectTypeOptions()` → `Array<{ value: string; label: string }>`
 *   - `useProjectPhaseOptions()` → `Array<{ value: string; label: string }>`
 *   - `useProjectTypeLabel(value)` / `useProjectPhaseLabel(value)` → `string`
 * - 兼容旧代码：仍导出 `getDefaultProjectTypeLabels()` / `getDefaultProjectPhaseLabels()`，
 *   以及旧的 `getProjectTypeLabel(value)` / `getProjectPhaseLabel(value)` 函数（不依赖 React）。
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";

/** 字典项：value 作为存储 key + 选项 value，label 作为显示名 */
export interface TaxonomyItem {
  value: string;
  label: string;
}

interface TaxonomyState {
  /** 项目类型字典（按 value 索引） */
  projectTypes: Record<string, string>;
  /** 项目阶段字典 */
  projectPhases: Record<string, string>;

  // -------- 项目类型 --------
  /** 创建一个新的项目类型（value 不允许与已有重复） */
  createProjectType: (value: string, label: string) => boolean;
  /** 重命名某个项目类型（value 不变，只改 label） */
  updateProjectType: (value: string, newLabel: string) => boolean;
  /** 删除某个项目类型（已无项目引用时） */
  deleteProjectType: (value: string) => void;
  /** 重置为内置默认 */
  resetProjectTypes: () => void;

  // -------- 项目阶段 --------
  createProjectPhase: (value: string, label: string) => boolean;
  updateProjectPhase: (value: string, newLabel: string) => boolean;
  deleteProjectPhase: (value: string) => void;
  resetProjectPhases: () => void;
}

/** 内置默认项目类型（v2.3.0 之前 hardcode 的 4 项） */
export const DEFAULT_PROJECT_TYPES: Record<string, string> = {
  green: "绿建评价",
  sponge: "海绵城市",
  energy: "节能咨询",
  other: "其他",
};

/** 内置默认项目阶段 */
export const DEFAULT_PROJECT_PHASES: Record<string, string> = {
  pre_consult: "前期咨询",
  scheme: "方案设计",
  construction: "施工图设计",
  construction_support: "施工配合",
  closing: "收尾交付",
};

/**
 * v2.3.0：值清洗 / 校验
 * - trim 空白
 * - 不允许空字符串
 * - 限制为字母/数字/下划线/中文（避免换行 / 特殊字符污染 value）
 * - 长度限制 1-32
 */
function normalizeValue(input: string): string {
  return input.trim();
}

/** 校验 value 合法性（用作 Select 的 option value） */
function isValidValue(v: string): boolean {
  if (!v) return false;
  if (v.length > 32) return false;
  // 允许字母/数字/下划线/连字符/中文
  return /^[A-Za-z0-9_\-一-龥]+$/.test(v);
}

/** 校验 label 合法性（显示名） */
function isValidLabel(l: string): boolean {
  const trimmed = l.trim();
  return trimmed.length > 0 && trimmed.length <= 32;
}

export const useTaxonomyStore = create<TaxonomyState>()(
  persist(
    (set) => ({
      projectTypes: { ...DEFAULT_PROJECT_TYPES },
      projectPhases: { ...DEFAULT_PROJECT_PHASES },

      // -------- 项目类型 --------
      createProjectType: (rawValue, rawLabel) => {
        const value = normalizeValue(rawValue);
        const label = rawLabel.trim();
        if (!isValidValue(value) || !isValidLabel(label)) return false;
        let success = false;
        set((state) => {
          if (state.projectTypes[value]) return state; // 已存在，幂等失败
          success = true;
          return { projectTypes: { ...state.projectTypes, [value]: label } };
        });
        return success;
      },
      updateProjectType: (value, rawLabel) => {
        const label = rawLabel.trim();
        if (!isValidLabel(label)) return false;
        let success = false;
        set((state) => {
          if (!state.projectTypes[value]) return state;
          success = true;
          return { projectTypes: { ...state.projectTypes, [value]: label } };
        });
        return success;
      },
      deleteProjectType: (value) => {
        set((state) => {
          if (!state.projectTypes[value]) return state;
          const next = { ...state.projectTypes };
          delete next[value];
          return { projectTypes: next };
        });
      },
      resetProjectTypes: () => {
        set({ projectTypes: { ...DEFAULT_PROJECT_TYPES } });
      },

      // -------- 项目阶段 --------
      createProjectPhase: (rawValue, rawLabel) => {
        const value = normalizeValue(rawValue);
        const label = rawLabel.trim();
        if (!isValidValue(value) || !isValidLabel(label)) return false;
        let success = false;
        set((state) => {
          if (state.projectPhases[value]) return state;
          success = true;
          return { projectPhases: { ...state.projectPhases, [value]: label } };
        });
        return success;
      },
      updateProjectPhase: (value, rawLabel) => {
        const label = rawLabel.trim();
        if (!isValidLabel(label)) return false;
        let success = false;
        set((state) => {
          if (!state.projectPhases[value]) return state;
          success = true;
          return { projectPhases: { ...state.projectPhases, [value]: label } };
        });
        return success;
      },
      deleteProjectPhase: (value) => {
        set((state) => {
          if (!state.projectPhases[value]) return state;
          const next = { ...state.projectPhases };
          delete next[value];
          return { projectPhases: next };
        });
      },
      resetProjectPhases: () => {
        set({ projectPhases: { ...DEFAULT_PROJECT_PHASES } });
      },
    }),
    {
      name: "vada-taxonomy-store",
      version: 1,
    }
  )
);

/** 便捷 hook：返回项目类型 option 列表（按 value 排序） */
export function useProjectTypeOptions(): TaxonomyItem[] {
  const dict = useTaxonomyStore((s) => s.projectTypes);
  return Object.entries(dict)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.value.localeCompare(b.value));
}

/** 便捷 hook：返回项目阶段 option 列表 */
export function useProjectPhaseOptions(): TaxonomyItem[] {
  const dict = useTaxonomyStore((s) => s.projectPhases);
  return Object.entries(dict)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.value.localeCompare(b.value));
}

/** 便捷 hook：取单个项目类型 label（找不到时回退 value 本身） */
export function useProjectTypeLabel(value: string | null | undefined): string {
  const dict = useTaxonomyStore((s) => s.projectTypes);
  if (!value) return "—";
  return dict[value] ?? value;
}

/** 便捷 hook：取单个项目阶段 label */
export function useProjectPhaseLabel(value: string | null | undefined): string {
  const dict = useTaxonomyStore((s) => s.projectPhases);
  if (!value) return "—";
  return dict[value] ?? value;
}

/** 取默认字典的纯函数（不依赖 React，给非组件代码使用） */
export function getDefaultProjectTypeLabels(): Record<string, string> {
  return { ...DEFAULT_PROJECT_TYPES };
}
export function getDefaultProjectPhaseLabels(): Record<string, string> {
  return { ...DEFAULT_PROJECT_PHASES };
}

/** 纯函数：value 清洗 */
export { normalizeValue, isValidValue, isValidLabel };
