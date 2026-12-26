// Shows the event site on this computer: node events/dev.js, then open http://localhost:5600
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".bin": "application/octet-stream" };
http.createServer((req, res) => {
  const file = path.join(__dirname, path.normalize(decodeURIComponent(req.url.split("?")[0])));
  const found = file.startsWith(__dirname) && fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(__dirname, "index.html");
  res.writeHead(200, { "Content-Type": types[path.extname(found)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(found).pipe(res);
}).listen(Number(process.env.PORT || 5600), () => console.log("Event site on http://localhost:5600"));
