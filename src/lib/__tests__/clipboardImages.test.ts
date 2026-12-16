/**
 * clipboardImages 纯函数单测（v2.36.0）
 *
 * 覆盖：
 * - 只挑 file 类型且 MIME 为 image/* 的条目
 * - 忽略文本条目 / 非图片文件 / getAsFile 返回 null 的条目
 * - 保持原始顺序（多图粘贴按粘贴顺序上传）
 * - 文件名兜底：位图截图无名 → image.<ext>
 */
import { describe, expect, it } from "vitest";
import { clipboardImageFileName, collectClipboardImages } from "../clipboardImages";

/** 伪造剪贴板条目（jsdom 的 DataTransferItem 不可直接 new） */
function item(kind: string, type: string, file: File | null) {
  return { kind, type, getAsFile: () => file };
}

function imageFile(name: string, type = "image/png"): File {
  return new File(["x"], name, { type });
}

describe("collectClipboardImages", () => {
  it("只返回图片文件，忽略文本与非图片文件", () => {
    const png = imageFile("a.png");
    const pdf = new File(["x"], "b.pdf", { type: "application/pdf" });
    const items = [
      item("string", "text/plain", null),
      item("file", "image/png", png),
      item("file", "application/pdf", pdf),
    ];
    expect(collectClipboardImages(items)).toEqual([png]);
  });

  it("getAsFile 返回 null 时安全跳过", () => {
    const items = [item("file", "image/png", null)];
    expect(collectClipboardImages(items)).toEqual([]);
  });

  it("null / undefined 输入返回空数组", () => {
    expect(collectClipboardImages(null)).toEqual([]);
    expect(collectClipboardImages(undefined)).toEqual([]);
  });

  it("保持多图的原始顺序", () => {
    const first = imageFile("1.png");
    const second = imageFile("2.jpg", "image/jpeg");
    const items = [item("file", "image/png", first), item("file", "image/jpeg", second)];
    expect(collectClipboardImages(items)).toEqual([first, second]);
  });
});

describe("clipboardImageFileName", () => {
  it("有文件名时原样返回", () => {
    expect(clipboardImageFileName(imageFile("shot.png"))).toBe("shot.png");
  });

  it("无文件名的位图截图按 MIME 兜底扩展名", () => {
    expect(clipboardImageFileName(imageFile("", "image/jpeg"))).toBe("image.jpg");
    expect(clipboardImageFileName(imageFile("", "image/png"))).toBe("image.png");
  });

  it("未知 MIME 回退 png", () => {
    expect(clipboardImageFileName(imageFile("", ""))).toBe("image.png");
  });
});
