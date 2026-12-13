const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const outer = JSON.parse(raw.slice(raw.indexOf("[{")));
const inner = JSON.parse(outer[0].text);
const j = inner.json;
for (const [k, n] of Object.entries(j.tree)) {
  const a = n.hotAttr || {};
  if (!a.extData) continue;
  const s = a.extData;
  console.log(
    (a.name || k).padEnd(14),
    "len=" + s.length,
    "endsHtml=" + s.trimEnd().endsWith("</html>"),
    "tail=" + JSON.stringify(s.slice(-40))
  );
}
