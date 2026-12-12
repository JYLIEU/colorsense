const http = require("http");
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
http
  .createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(buf);
    });
  })
  .listen(4173, "127.0.0.1", () => console.log("listening 4173"));
