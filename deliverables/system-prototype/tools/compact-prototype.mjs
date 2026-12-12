import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve("deliverables/system-prototype/03-html-prototype/pages");
const DST = path.resolve("deliverables/system-prototype/03-html-prototype/pages-compact");
fs.mkdirSync(DST, { recursive: true });

const files = fs.readdirSync(SRC).filter((f) => f.endsWith(".html"));
let total = 0;
const map = [];

for (const f of files) {
  let html = fs.readFileSync(path.join(SRC, f), "utf8");
  // 压缩标签之间的缩进与空行
  html = html.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").replace(/\n/g, "");
  // 压缩 style 块内空白
  html = html.replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => {
    const min = css.replace(/\s+/g, " ").replace(/\s*([{};:,>])\s*/g, "$1").replace(/;}/g, "}");
    return `<style>${min}</style>`;
  });
  // 压缩内联 style 属性
  html = html.replace(/style="([^"]*)"/g, (m, s) => `style="${s.replace(/\s+/g, " ").replace(/\s*([:;])\s*/g, "$1").trim()}"`);
  fs.writeFileSync(path.join(DST, f), html, "utf8");
  const size = Buffer.byteLength(html);
  total += size;
  map.push({ f, size });
}
fs.writeFileSync(path.join(DST, "_sizes.json"), JSON.stringify(map, null, 2), "utf8");
console.log("TOTAL_KB", (total / 1024).toFixed(1), "FILES", files.length);
console.log(map.map((m) => `${m.f} ${(m.size / 1024).toFixed(1)}KB`).join("\n"));
