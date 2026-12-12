const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const outer = JSON.parse(raw.slice(raw.indexOf("[{")));
const inner = JSON.parse(outer[0].text);
const j = inner.json;
const tree = j.tree;
for (const k of Object.keys(tree)) {
  if (!k.startsWith("el")) continue;
  const a = tree[k].hotAttr || {};
  console.log(k, "name=", a.name, "w=", a.w, "h=", a.h, "x=", a.x, "y=", a.y, "type=", a.type || a.bunch || "");
}
