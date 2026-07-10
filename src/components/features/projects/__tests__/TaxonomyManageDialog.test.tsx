/**
 * TaxonomyManageDialog 单元测试
 *
 * 覆盖：列表渲染、添加、编辑、删除、恢复默认。
 * 走 ConfirmHost + useConfirm，所以需要在 QueryClient 外 + ConfirmHost 挂载。
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TaxonomyManageDialog } from "../TaxonomyManageDialog";
import { ConfirmHost, useConfirm } from "@/components/ui/ConfirmDialog";
import { useTaxonomyStore } from "@/stores/taxonomy";

function wrap(ui: React.ReactNode) {
  return render(<>{ui}<ConfirmHost /></>);
}

function Demo({ kind }: { kind: "type" | "phase" }) {
  // 提供 useConfirm 给内部 delete/reset 用
  useConfirm();
  return <TaxonomyManageDialog kind={kind} open onOpenChange={() => {}} />;
}

beforeEach(() => {
  useTaxonomyStore.getState().resetProjectTypes();
  useTaxonomyStore.getState().resetProjectPhases();
});

describe("TaxonomyManageDialog", () => {
  it("渲染默认项目类型列表（4 项）", () => {
    wrap(<Demo kind="type" />);
    const list = screen.getByTestId("taxonomy-list-type");
    expect(list.children).toHaveLength(4);
    expect(screen.getByText("绿建评价")).toBeInTheDocument();
    expect(screen.getByText("海绵城市")).toBeInTheDocument();
  });

  it("渲染默认项目阶段列表（5 项）", () => {
    wrap(<Demo kind="phase" />);
    const list = screen.getByTestId("taxonomy-list-phase");
    expect(list.children).toHaveLength(5);
    expect(screen.getByText("前期咨询")).toBeInTheDocument();
    expect(screen.getByText("方案设计")).toBeInTheDocument();
  });

  it("可以添加新项目类型", async () => {
    wrap(<Demo kind="type" />);
    fireEvent.change(screen.getByTestId("taxonomy-new-value-type"), {
      target: { value: "audit" },
    });
    fireEvent.change(screen.getByTestId("taxonomy-new-label-type"), {
      target: { value: "绿建审计" },
    });
    fireEvent.click(screen.getByTestId("taxonomy-add-type"));
    await waitFor(() => {
      expect(useTaxonomyStore.getState().projectTypes.audit).toBe("绿建审计");
    });
  });

  it("添加按钮在 value 重复时禁用", () => {
    wrap(<Demo kind="type" />);
    fireEvent.change(screen.getByTestId("taxonomy-new-value-type"), {
      target: { value: "green" },
    });
    fireEvent.change(screen.getByTestId("taxonomy-new-label-type"), {
      target: { value: "重复测试" },
    });
    const addBtn = screen.getByTestId("taxonomy-add-type") as HTMLButtonElement;
    expect(addBtn.disabled).toBe(true);
  });

  it("添加按钮在 value 为空时禁用", () => {
    wrap(<Demo kind="type" />);
    fireEvent.change(screen.getByTestId("taxonomy-new-label-type"), {
      target: { value: "有 label" },
    });
    const addBtn = screen.getByTestId("taxonomy-add-type") as HTMLButtonElement;
    expect(addBtn.disabled).toBe(true);
  });

  it("可以重命名已有项", async () => {
    wrap(<Demo kind="type" />);
    fireEvent.click(screen.getByTestId("taxonomy-edit-green"));
    const input = screen.getByTestId("taxonomy-edit-input-green") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "绿色建筑" } });
    fireEvent.click(screen.getByTestId("taxonomy-edit-confirm-green"));
    await waitFor(() => {
      expect(useTaxonomyStore.getState().projectTypes.green).toBe("绿色建筑");
    });
  });

  it("删除项需要 confirm 确认", async () => {
    wrap(<Demo kind="type" />);
    fireEvent.click(screen.getByTestId("taxonomy-delete-green"));
    // 确认对话框弹出
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    // 点取消：不应删除
    fireEvent.click(screen.getByTestId("confirm-dialog-cancel"));
    await waitFor(() => {
      expect(useTaxonomyStore.getState().projectTypes.green).toBe("绿建评价");
    });
  });

  it("删除项点确定后真正删除", async () => {
    wrap(<Demo kind="type" />);
    fireEvent.click(screen.getByTestId("taxonomy-delete-green"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() => {
      expect(useTaxonomyStore.getState().projectTypes.green).toBeUndefined();
    });
  });

  it("恢复默认需要确认", async () => {
    wrap(<Demo kind="type" />);
    useTaxonomyStore.getState().createProjectType("audit", "绿建审计");
    fireEvent.click(screen.getByTestId("taxonomy-reset-type"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() => {
      expect(useTaxonomyStore.getState().projectTypes.audit).toBeUndefined();
    });
  });

  it("管理对话框对项目阶段 kind 同样有效", async () => {
    wrap(<Demo kind="phase" />);
    fireEvent.change(screen.getByTestId("taxonomy-new-value-phase"), {
      target: { value: "review" },
    });
    fireEvent.change(screen.getByTestId("taxonomy-new-label-phase"), {
      target: { value: "专家评审" },
    });
    fireEvent.click(screen.getByTestId("taxonomy-add-phase"));
    await waitFor(() => {
      expect(useTaxonomyStore.getState().projectPhases.review).toBe("专家评审");
    });
  });
});
