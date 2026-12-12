const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const start = raw.indexOf("[{");
const outer = JSON.parse(raw.slice(start));
const inner = JSON.parse(outer[0].text);
const j = inner.json;
console.log("top keys:", Object.keys(j).join(","));
console.log("loaded:", j.coverage && j.coverage.loadedCount, "truncated:", j.coverage && j.coverage.truncated);

function collect(node, depth, out) {
  if (!node || typeof node !== "object" || depth > 4) return;
  if (Array.isArray(node)) {
    node.forEach((n) => collect(n, depth + 1, out));
    return;
  }
  const label = node.name || node.label || node.title || node.key || "";
  const type = node.type || node.nodeType || "";
  const geo = node.bounds || node.geometry || node.size || null;
  if (label || type) out.push({ indent: depth, label, type, geo });
  const kids = node.children;
  if (Array.isArray(kids)) kids.slice(0, 30).forEach((k) => collect(k, depth + 1, out));
}

const out = [];
for (const k of Object.keys(j)) {
  if (["tree", "pages", "nodes", "root"].includes(k)) collect(j[k], 0, out);
}
out.slice(0, 80).forEach((r) => {
  console.log("  ".repeat(r.indent) + `${r.label} [${r.type}] ${r.geo ? JSON.stringify(r.geo) : ""}`);
});
if (!out.length) {
  console.log("no tree found; sample:", JSON.stringify(j).slice(0, 1500));
}
