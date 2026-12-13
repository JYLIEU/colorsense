const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const outer = JSON.parse(raw.slice(raw.indexOf("[{")));
const inner = JSON.parse(outer[0].text);
const j = inner.json;
const tree = j.tree;
console.log("tree keys:", Object.keys(tree).length);
for (const [k, n] of Object.entries(tree)) {
  const flat = {};
  for (const f of ["type", "name", "label", "x", "y", "width", "height", "w", "h", "bounds", "layout", "frame", "size"]) {
    if (n[f] !== undefined) flat[f] = n[f];
  }
  console.log(k, JSON.stringify(flat));
  if (Object.keys(flat).length === 0) console.log("  node keys:", Object.keys(n).join(","));
}
if (j.derived) console.log("derived:", JSON.stringify(j.derived));
