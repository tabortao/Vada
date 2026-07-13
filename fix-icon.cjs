// 修复 reminder.rs 中的 ICON_BASE64_PNG 常量
// v2.6.6 任务 41-20：v2.6.5 的 base64 长度 2714（丢失 98 字符 + 笔误）→ PNG 损坏 → 图标不显示
// 此脚本用真实 PNG 重新生成 base64 替换常量
const fs = require('fs');

const rsPath = 'src-tauri/src/commands/reminder.rs';
let rs = fs.readFileSync(rsPath, 'utf8');

// 读取 PNG 并生成 base64
const buf = fs.readFileSync('src-tauri/icons/32x32.png');
const newB64 = buf.toString('base64');
console.log('new base64 length:', newB64.length);

// 找到 const ICON_BASE64_PNG: &str = "..."; 整行（含分号）并替换
const pattern = /const ICON_BASE64_PNG: &str = "[^"]+";/;
const newLine = `const ICON_BASE64_PNG: &str = "${newB64}";`;

if (!pattern.test(rs)) {
  console.error('PATTERN NOT FOUND');
  process.exit(1);
}

const newRs = rs.replace(pattern, newLine);
fs.writeFileSync(rsPath, newRs);
console.log('OK, file updated, new size:', newRs.length);
