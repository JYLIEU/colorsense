const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const outer = JSON.parse(raw.slice(raw.indexOf("[{")));
const inner = JSON.parse(outer[0].text);
const j = inner.json;
const k = Object.keys(j.tree).find((x) => (j.tree[x].hotAttr || {}).name === "01 首页");
console.log("key:", k);
console.log(JSON.stringify(j.tree[k], null, 1).slice(0, 3000));
