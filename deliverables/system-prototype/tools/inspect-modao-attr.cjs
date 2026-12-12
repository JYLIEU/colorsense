const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const outer = JSON.parse(raw.slice(raw.indexOf("[{")));
const inner = JSON.parse(outer[0].text);
const j = inner.json;
const tree = j.tree;
const summarize = (o, depth = 0) => {
  if (o === null || typeof o !== "object") return o;
  if (Array.isArray(o)) return o.slice(0, 6).map((x) => summarize(x, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (depth < 2) out[k] = summarize(v, depth + 1);
  }
  return out;
};
for (const k of ["B@main", "wcVdP8A7gEkFqaPY", "B@ext"]) {
  console.log("=== " + k);
  console.log(JSON.stringify(tree[k] && tree[k].hotAttr, null, 1).slice(0, 1800));
}
