/**
 * ConfirmDialog 自定义确认对话框测试
 *
 * 覆盖：标题 / 描述 / 确认 / 取消 / ESC / variant / Promise resolve
 */
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ConfirmHost, useConfirm, useConfirmStore } from "../ConfirmDialog";

function wrap(ui: React.ReactNode) {
  return render(<>{ui}<ConfirmHost /></>);
}

/**
 * 每个测试前重置全局 store，避免跨测试状态污染。
 * useConfirmStore 是模块级 Zustand store，测试间共享，必须手动重置。
 */
beforeEach(() => {
  useConfirmStore.setState({ open: false, options: null, resolver: null });
});

describe("ConfirmDialog", () => {
  it("初始状态不渲染对话框", () => {
    const { container } = wrap(<></>);
    expect(container.querySelector('[data-testid="confirm-dialog"]')).toBeNull();
  });

  it("confirm() 后渲染对话框 + 标题/描述", async () => {
    function Demo() {
      const confirm = useConfirm();
      return (
        <button
          onClick={() => {
            void confirm({
              title: "删除附件？",
              description: "附件 photo.jpg 将被永久删除",
              variant: "danger",
            });
          }}
        >
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    expect(screen.getByText("删除附件？")).toBeInTheDocument();
    expect(screen.getByText(/photo\.jpg/)).toBeInTheDocument();
  });

  it("点击「确定」按钮 resolve true", async () => {
    let resolved: boolean | null = null;
    function Demo() {
      const confirm = useConfirm();
      return (
        <button
          onClick={() => {
            void confirm({ title: "确定？" }).then((v) => {
              resolved = v;
            });
          }}
        >
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    // 默认 confirmText="确定"
    fireEvent.click(screen.getByTestId("confirm-dialog-confirm"));
    await waitFor(() => {
      expect(resolved).toBe(true);
    });
  });

  it("点击「取消」按钮 resolve false", async () => {
    let resolved: boolean | null = null;
    function Demo() {
      const confirm = useConfirm();
      return (
        <button
          onClick={() => {
            void confirm({ title: "确定？" }).then((v) => {
              resolved = v;
            });
          }}
        >
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("confirm-dialog-cancel"));
    await waitFor(() => {
      expect(resolved).toBe(false);
    });
  });

  it("ESC 关闭 resolve false", async () => {
    let resolved: boolean | null = null;
    function Demo() {
      const confirm = useConfirm();
      return (
        <button
          onClick={() => {
            void confirm({ title: "确定？" }).then((v) => {
              resolved = v;
            });
          }}
        >
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => {
      expect(resolved).toBe(false);
    });
  });

  it("variant=danger 渲染红色确认按钮", async () => {
    function Demo() {
      const confirm = useConfirm();
      return (
        <button onClick={() => void confirm({ title: "删除", variant: "danger" })}>
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    const btn = screen.getByTestId("confirm-dialog-confirm");
    expect(btn.className).toMatch(/destructive/);
  });

  it("variant=default 渲染主色确认按钮", async () => {
    function Demo() {
      const confirm = useConfirm();
      return (
        <button onClick={() => void confirm({ title: "提交", variant: "default" })}>
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    const btn = screen.getByTestId("confirm-dialog-confirm");
    expect(btn.className).not.toMatch(/destructive/);
  });

  it("自定义 confirmText / cancelText", async () => {
    function Demo() {
      const confirm = useConfirm();
      return (
        <button
          onClick={() =>
            void confirm({
              title: "确认？",
              confirmText: "好的",
              cancelText: "算了",
            })
          }
        >
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByText("好的")).toBeInTheDocument();
    });
    expect(screen.getByText("算了")).toBeInTheDocument();
  });

  it("对话框关闭后 store 重置（再次触发正常）", async () => {
    function Demo() {
      const confirm = useConfirm();
      return (
        <>
          <button onClick={() => void confirm({ title: "第 1 次" })}>1</button>
          <button onClick={() => void confirm({ title: "第 2 次" })}>2</button>
        </>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("1"));
    await waitFor(() => {
      expect(screen.getByText("第 1 次")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("confirm-dialog-cancel"));
    await waitFor(() => {
      // 确认对话框真实关闭（Radix Dialog role="dialog" 而非 "alertdialog"）
      expect(screen.queryByTestId("confirm-dialog")).toBeNull();
    });
    fireEvent.click(screen.getByText("2"));
    await waitFor(() => {
      expect(screen.getByText("第 2 次")).toBeInTheDocument();
    });
  });

  it("支持 description 中含多行换行", async () => {
    function Demo() {
      const confirm = useConfirm();
      return (
        <button
          onClick={() =>
            void confirm({
              title: "删除",
              description: "第一行\n第二行",
            })
          }
        >
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog-description")).toBeInTheDocument();
    });
    // 验证 description 容器是 pre-wrap 渲染（多行展示）
    const desc = screen.getByTestId("confirm-dialog-description");
    expect(desc.className).toMatch(/whitespace-pre-wrap/);
  });

  it("点遮罩关闭 resolve false", async () => {
    let resolved: boolean | null = null;
    function Demo() {
      const confirm = useConfirm();
      return (
        <button
          onClick={() => {
            void confirm({ title: "确定？" }).then((v) => {
              resolved = v;
            });
          }}
        >
          触发
        </button>
      );
    }
    wrap(<Demo />);
    fireEvent.click(screen.getByText("触发"));
    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });
    // Radix Dialog 的 overlay 拦截 pointerdown 关闭弹窗
    // 模拟点击外部 overlay：需要完整 pointerdown + click
    const overlay = document.querySelector(".fixed.inset-0") as HTMLElement;
    fireEvent.pointerDown(overlay, { target: overlay });
    fireEvent.click(overlay, { target: overlay });
    await waitFor(() => {
      expect(resolved).toBe(false);
    });
  });
});
