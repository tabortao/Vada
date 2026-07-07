// 生成 Vada 默认占位图标（纯色蓝紫方形 + V 字）
// 用 Node 直接写 PNG，避免引入额外依赖
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, "..", "src-tauri", "icons");
mkdirSync(iconsDir, { recursive: true });

// 构造 PNG（无依赖）
function crc32(buf) {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makePng(size, drawPixel) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // raw data with filter byte
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = drawPixel(x, y, size);
      const off = y * (stride + 1) + 1 + x * 4;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = a;
    }
  }
  const idat = deflateSync(raw);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// 蓝紫色背景 + 白色 V 字
function vadaPixel(x, y, size) {
  // 背景渐变
  const t = y / size;
  const bgR = Math.round(0x5b + (0x4f - 0x5b) * t);
  const bgG = Math.round(0x5b + (0x4f - 0x5b) * t);
  const bgB = Math.round(0xd6 + (0xd6 - 0xd6) * t);

  // V 字：中心 (size/2, size/2)，向左右下方延展
  const cx = size / 2;
  const top = size * 0.25;
  const bottom = size * 0.75;
  const half = size * 0.22;

  // 左斜线
  const inV = (() => {
    if (y < top || y > bottom) return false;
    const t2 = (y - top) / (bottom - top); // 0..1
    const center = cx;
    const target = center - half + half * 2 * t2;
    return Math.abs(x - target) < size * 0.07;
  })();
  // 右斜线
  const inV2 = (() => {
    if (y < top || y > bottom) return false;
    const t2 = (y - top) / (bottom - top);
    const center = cx;
    const target = center + half - half * 2 * t2;
    return Math.abs(x - target) < size * 0.07;
  })();

  if (inV || inV2) return [0xff, 0xff, 0xff, 0xff];
  return [bgR, bgG, bgB, 0xff];
}

function makeIco(size) {
  // ICO with single PNG (Vista+)
  const png = makePng(size, vadaPixel);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);  // reserved
  header.writeUInt16LE(1, 2);  // type 1 = ICO
  header.writeUInt16LE(1, 4);  // image count
  const entry = Buffer.alloc(16);
  entry[0] = size === 256 ? 0 : size; // width
  entry[1] = size === 256 ? 0 : size; // height
  entry[2] = 0; // colors
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4);  // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(png.length, 8); // size
  entry.writeUInt32LE(6 + 16, 12); // offset
  return Buffer.concat([header, entry, png]);
}

const targets = [
  { name: "32x32.png", size: 32 },
  { name: "128x128.png", size: 128 },
  { name: "128x128@2x.png", size: 256 },
  { name: "icon.png", size: 512 },
];

for (const t of targets) {
  const buf = makePng(t.size, vadaPixel);
  writeFileSync(resolve(iconsDir, t.name), buf);
  console.log(`✓ ${t.name} (${t.size}x${t.size}, ${buf.length} bytes)`);
}

writeFileSync(resolve(iconsDir, "icon.ico"), makeIco(256));
console.log("✓ icon.ico (256x256 PNG-in-ICO)");

// macOS .icns：留占位（实际打包时由 tauri icon 命令生成）
writeFileSync(resolve(iconsDir, "icon.icns"), makeIco(256));
console.log("✓ icon.icns (placeholder)");
