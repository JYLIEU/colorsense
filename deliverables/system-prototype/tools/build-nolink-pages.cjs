const fs = require("fs");
const out = [];
const outPath = process.argv[2];
for (const file of process.argv.slice(3)) {
  const raw = fs.readFileSync(file, "utf8");
  const outer = JSON.parse(raw.slice(raw.indexOf("[{")));
  const inner = JSON.parse(outer[0].text);
  const tree = inner.json.tree;
  for (const node of Object.values(tree)) {
    const a = node.hotAttr || {};
    if (!a.extData || !a.name) continue;
    const html = a.extData.replace(/\shref="[^"]*"/g, "");
    out.push({ name: a.name, html });
  }
}
out.sort((x, y) => x.name.localeCompare(y.name, "zh-CN"));
fs.writeFileSync(outPath, JSON.stringify(out, null, 1), "utf8");
console.log("pages:", out.length, out.map((p) => p.name).join(" | "));
console.log("left href count:", out.reduce((n, p) => n + (p.html.match(/href=/g) || []).length, 0));
