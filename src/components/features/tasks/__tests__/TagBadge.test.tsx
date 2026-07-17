/**
 * TagBadge 组件测试（v2.6.23 T-1077.5）
 *
 * 覆盖：
 * - 渲染 emoji + name + 底色
 * - onClick 调用
 * - onRemove 显示 ✕ 按钮 + 调用（不冒泡到 onClick）
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TagBadge } from "../TagBadge";
import type { Tag } from "@/types/tag";

const sampleTag: Tag = {
  id: "t1",
  name: "编程",
  color: "#5B5BD6",
  scope: "task",
  created_at: "2026-07-16T00:00:00.000Z",
  sort_order: 0,
  pinned: 0,
  icon: "💻",
};

describe("TagBadge", () => {
  it("渲染 emoji + name + 底色", () => {
    render(<TagBadge tag={sampleTag} />);
    expect(screen.getByText("💻")).toBeInTheDocument();
    expect(screen.getByText("编程")).toBeInTheDocument();
    const badge = screen.getByTestId("tag-badge-t1");
    // 底纹 = color + 18% alpha（lightenColor）
    // 文字色 = #111827（v2.6.23 T-1078：深色，浅底纹上保证可读性；之前是 color: tag.color 同色看不清）
    expect(badge).toHaveStyle({
      backgroundColor: "rgba(91, 91, 214, 0.18)",
      color: "rgb(17, 24, 39)",
    });
  });

  it("无 icon 时不渲染 emoji 节点（仅 name）", () => {
    const noIconTag = { ...sampleTag, icon: null };
    render(<TagBadge tag={noIconTag} />);
    expect(screen.queryByText("💻")).not.toBeInTheDocument();
    expect(screen.getByText("编程")).toBeInTheDocument();
  });

  it("onClick 被调用", () => {
    const onClick = vi.fn();
    render(<TagBadge tag={sampleTag} onClick={onClick} />);
    fireEvent.click(screen.getByTestId("tag-badge-t1"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("onRemove 时显示 ✕ 按钮并触发，但不冒泡到 onClick", () => {
    const onClick = vi.fn();
    const onRemove = vi.fn();
    render(<TagBadge tag={sampleTag} onClick={onClick} onRemove={onRemove} />);
    const removeBtn = screen.getByTestId("tag-badge-remove-t1");
    expect(removeBtn).toBeInTheDocument();
    fireEvent.click(removeBtn);
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("无 onClick 时不应用 cursor-pointer 样式", () => {
    render(<TagBadge tag={sampleTag} />);
    const badge = screen.getByTestId("tag-badge-t1");
    expect(badge.className).not.toContain("cursor-pointer");
  });
});
