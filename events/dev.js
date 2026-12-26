// Shows the event site on this computer: node events/dev.js, then open http://localhost:5600
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json", ".bin": "application/octet-stream" };
// The same safety rules as online, so a blocked file shows up here first.
const safe = JSON.parse(fs.readFileSync(path.join(__dirname, "vercel.json"))).headers[0].headers.find((h) => h.key === "Content-Security-Policy").value.replace("https://api.setbget.in", "http://localhost:3000");
http.createServer((req, res) => {
  const file = path.join(__dirname, path.normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^\/$/, "/index").replace(/^\/(index|how|prizes|rules|points)\/?$/, "/$1.html"));
  const found = file.startsWith(__dirname) && fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(__dirname, "app.html");
  res.writeHead(200, { "Content-Type": types[path.extname(found)] || "application/octet-stream", "Cache-Control": "no-store", "Content-Security-Policy": safe });
  fs.createReadStream(found).pipe(res);
}).listen(Number(process.env.PORT || 5600), () => console.log("Event site on http://localhost:5600"));
