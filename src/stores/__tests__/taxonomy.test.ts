/**
 * taxonomy store 单元测试
 *
 * 覆盖：增删改 / 重置 / 校验 / 持久化钩
 */
import { describe, it, expect, beforeEach } from "vitest";
import { useTaxonomyStore, DEFAULT_PROJECT_TYPES, DEFAULT_PROJECT_PHASES } from "../taxonomy";

describe("taxonomy store", () => {
  beforeEach(() => {
    // 每个测试重置为默认（保证测试独立）
    useTaxonomyStore.getState().resetProjectTypes();
    useTaxonomyStore.getState().resetProjectPhases();
  });

  describe("createProjectType", () => {
    it("可以创建新的项目类型", () => {
      const ok = useTaxonomyStore.getState().createProjectType("audit", "绿建审计");
      expect(ok).toBe(true);
      expect(useTaxonomyStore.getState().projectTypes.audit).toBe("绿建审计");
    });

    it("value 已存在时返回 false（幂等失败）", () => {
      const ok = useTaxonomyStore.getState().createProjectType("green", "重复");
      expect(ok).toBe(false);
      expect(useTaxonomyStore.getState().projectTypes.green).toBe("绿建评价");
    });

    it("value 为空时返回 false", () => {
      expect(useTaxonomyStore.getState().createProjectType("", "X")).toBe(false);
      expect(useTaxonomyStore.getState().createProjectType("   ", "X")).toBe(false);
    });

    it("value 含非法字符时返回 false", () => {
      expect(useTaxonomyStore.getState().createProjectType("a b", "X")).toBe(false);
      expect(useTaxonomyStore.getState().createProjectType("a/b", "X")).toBe(false);
    });

    it("label 为空时返回 false", () => {
      expect(useTaxonomyStore.getState().createProjectType("audit", "")).toBe(false);
      expect(useTaxonomyStore.getState().createProjectType("audit", "   ")).toBe(false);
    });

    it("label 超过 32 字符时返回 false", () => {
      expect(useTaxonomyStore.getState().createProjectType("audit", "a".repeat(33))).toBe(false);
    });
  });

  describe("updateProjectType", () => {
    it("可以重命名已有项目类型", () => {
      const ok = useTaxonomyStore.getState().updateProjectType("green", "绿色建筑");
      expect(ok).toBe(true);
      expect(useTaxonomyStore.getState().projectTypes.green).toBe("绿色建筑");
    });

    it("不存在的 value 返回 false", () => {
      const ok = useTaxonomyStore.getState().updateProjectType("nonexistent", "X");
      expect(ok).toBe(false);
    });

    it("label 为空时返回 false", () => {
      const ok = useTaxonomyStore.getState().updateProjectType("green", "");
      expect(ok).toBe(false);
      // 原值不被破坏
      expect(useTaxonomyStore.getState().projectTypes.green).toBe("绿建评价");
    });
  });

  describe("deleteProjectType", () => {
    it("可以删除已有项目类型", () => {
      useTaxonomyStore.getState().deleteProjectType("green");
      expect(useTaxonomyStore.getState().projectTypes.green).toBeUndefined();
    });

    it("删除不存在的 value 静默成功", () => {
      useTaxonomyStore.getState().deleteProjectType("nonexistent");
      expect(useTaxonomyStore.getState().projectTypes.green).toBe("绿建评价");
    });
  });

  describe("resetProjectTypes", () => {
    it("重置后恢复为默认", () => {
      useTaxonomyStore.getState().createProjectType("audit", "X");
      useTaxonomyStore.getState().updateProjectType("green", "Y");
      useTaxonomyStore.getState().resetProjectTypes();
      expect(useTaxonomyStore.getState().projectTypes).toEqual(DEFAULT_PROJECT_TYPES);
    });
  });

  describe("projectPhases", () => {
    it("可以创建、重命名、删除、重置", () => {
      expect(useTaxonomyStore.getState().createProjectPhase("review", "专家评审")).toBe(true);
      expect(useTaxonomyStore.getState().projectPhases.review).toBe("专家评审");
      expect(useTaxonomyStore.getState().updateProjectPhase("review", "专家审查")).toBe(true);
      expect(useTaxonomyStore.getState().projectPhases.review).toBe("专家审查");
      useTaxonomyStore.getState().deleteProjectPhase("review");
      expect(useTaxonomyStore.getState().projectPhases.review).toBeUndefined();
      useTaxonomyStore.getState().resetProjectPhases();
      expect(useTaxonomyStore.getState().projectPhases).toEqual(DEFAULT_PROJECT_PHASES);
    });
  });
});
