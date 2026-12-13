import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve("deliverables/system-prototype/03-html-prototype/pages-compact");
const PICK = [
  "P00-信息架构与导航",
  "P01-首页",
  "P02-登录注册",
  "P03-诊断上传",
  "P05-诊断结果",
  "P07-数字衣橱",
  "P08-穿搭灵感",
  "P10-创作工作台",
  "P11-创作AI形象图卡",
  "P12-美学社区",
  "P14-图文发布",
  "P15-个人中心",
  "P19-后台登录",
  "P20-后台概览",
  "P23-审核工作台",
];

function pruneCss(css, body) {
  const rules = [];
  let depth = 0;
  let current = "";
  for (const ch of css) {
    if (ch === "{") depth += 1;
    if (ch === "}") depth -= 1;
    current += ch;
    if (depth === 0 && ch === "}") { rules.push(current); current = ""; }
  }
  const kept = rules.filter((rule) => {
    const sel = rule.slice(0, rule.indexOf("{"));
    const classes = [...sel.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
    if (classes.length === 0) return true;
    return classes.some((c) => body.includes(`class="${c}`) || body.includes(` ${c}"`) || body.includes(` ${c} `) || body.includes(`class="${c} `) || new RegExp(`class="[^"]*\\b${c}\\b`).test(body));
  });
  return kept.join("");
}

const out = [];
let total = 0;
for (const name of PICK) {
  const file = path.join(SRC, `${name}.html`);
  let html = fs.readFileSync(file, "utf8");
  html = html.replace(/<style>([\s\S]*?)<\/style>/, (_, css) => `<style>${pruneCss(css, html.replace(/<style>[\s\S]*?<\/style>/, ""))}</style>`);
  const size = Buffer.byteLength(html);
  total += size;
  out.push({ name, size });
  fs.writeFileSync(path.join(SRC, `${name}.pruned.html`), html, "utf8");
}
console.log("PICKED", PICK.length, "TOTAL_KB", (total / 1024).toFixed(1));
console.log(out.map((o) => `${o.name} ${(o.size / 1024).toFixed(1)}KB`).join("\n"));
