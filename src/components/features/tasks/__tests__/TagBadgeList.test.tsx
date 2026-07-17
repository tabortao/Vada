/**
 * TagBadgeList 组件测试（v2.6.23 T-1077.5）
 *
 * 覆盖：
 * - 渲染 N 个 tag
 * - 超过 maxVisible 时显示 +N 折叠按钮
 * - 点击 +N 展开
 * - tagIds 为空 → 渲染 null
 * - tagIds 中的 id 在 tags 找不到 → 跳过
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TagBadgeList } from "../TagBadgeList";
import type { Tag } from "@/types/tag";

const makeTag = (id: string, name: string): Tag => ({
  id,
  name,
  color: "#5B5BD6",
  scope: "task",
  created_at: "2026-07-16T00:00:00.000Z",
  sort_order: 0,
  pinned: 0,
});

const tags: Tag[] = [
  makeTag("t1", "工作"),
  makeTag("t2", "学习"),
  makeTag("t3", "生活"),
  makeTag("t4", "副业"),
];

describe("TagBadgeList", () => {
  it("tagIds 为空时渲染 null", () => {
    const { container } = render(<TagBadgeList tagIds={[]} tags={tags} />);
    expect(container.firstChild).toBeNull();
  });

  it("tagIds 全部在 tags 找不到时渲染 null", () => {
    const { container } = render(
      <TagBadgeList tagIds={["missing1", "missing2"]} tags={tags} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("渲染 N 个 tag（不超过 maxVisible）", () => {
    render(<TagBadgeList tagIds={["t1", "t2"]} tags={tags} maxVisible={2} />);
    expect(screen.getByTestId("tag-badge-t1")).toBeInTheDocument();
    expect(screen.getByTestId("tag-badge-t2")).toBeInTheDocument();
    expect(screen.queryByTestId("tag-badge-list-more")).not.toBeInTheDocument();
  });

  it("超过 maxVisible 时显示 +N 折叠按钮", () => {
    render(
      <TagBadgeList tagIds={["t1", "t2", "t3", "t4"]} tags={tags} maxVisible={2} />,
    );
    expect(screen.getByTestId("tag-badge-t1")).toBeInTheDocument();
    expect(screen.getByTestId("tag-badge-t2")).toBeInTheDocument();
    expect(screen.queryByTestId("tag-badge-t3")).not.toBeInTheDocument();
    const moreBtn = screen.getByTestId("tag-badge-list-more");
    expect(moreBtn).toBeInTheDocument();
    expect(moreBtn).toHaveTextContent("+2");
  });

  it("点击 +N 展开剩余 tag", () => {
    render(
      <TagBadgeList tagIds={["t1", "t2", "t3", "t4"]} tags={tags} maxVisible={2} />,
    );
    fireEvent.click(screen.getByTestId("tag-badge-list-more"));
    expect(screen.getByTestId("tag-badge-t1")).toBeInTheDocument();
    expect(screen.getByTestId("tag-badge-t2")).toBeInTheDocument();
    expect(screen.getByTestId("tag-badge-t3")).toBeInTheDocument();
    expect(screen.getByTestId("tag-badge-t4")).toBeInTheDocument();
    // 展开后 more 按钮消失
    expect(screen.queryByTestId("tag-badge-list-more")).not.toBeInTheDocument();
  });

  it("onTagClick 透传到每个 TagBadge", () => {
    const onClick = vi.fn();
    render(
      <TagBadgeList
        tagIds={["t1", "t2"]}
        tags={tags}
        onTagClick={onClick}
      />,
    );
    fireEvent.click(screen.getByTestId("tag-badge-t1"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.calls[0][0].id).toBe("t1");
  });
});
