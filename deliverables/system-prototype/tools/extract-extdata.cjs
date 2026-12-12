const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const outer = JSON.parse(raw.slice(raw.indexOf("[{")));
const j = JSON.parse(outer[0].text).json;
for (const node of Object.values(j.tree)) {
  const d = node.hotAttr && node.hotAttr.extData;
  if (d) {
    fs.writeFileSync(process.argv[3], d, "utf8");
    console.log("written", process.argv[3], "len", d.length);
    break;
  }
}
