#!/usr/bin/env node
// site/index.html 을 아티팩트 게시 때와 같은 뼈대로 감싸고 가짜 런타임을 주입해 dev/preview.html 을 만든다.
//   node library/tools/build-batches.js && node library/dev/build-preview.js
//   cd library/dev && python3 -m http.server 8765   →  http://localhost:8765/preview.html
const fs = require("fs");
const path = require("path");
const page = fs.readFileSync(path.join(__dirname, "..", "site", "index.html"), "utf8");
const reset = ":root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}";
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${reset}</style><script src="mock-claude.js"></script></head><body>${page}</body></html>`;
fs.writeFileSync(path.join(__dirname, "preview.html"), html);
console.log("preview.html", (html.length / 1024).toFixed(0) + "KB");
