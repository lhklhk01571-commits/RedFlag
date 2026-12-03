#!/usr/bin/env node
// 아티팩트 db 업로드용 시드 생성기.
//   node library/tools/build-batches.js
// 결과:
//   library/dev/seed/books/<id>.json, library/dev/seed/summaries/<id>.json  (문서 하나당 파일 하나)
//   library/dev/seed/batches.json  (ArtifactData batch 묶음: 묶음당 50건 이하, 본문 900KB 이하)
//   library/dev/seed/seed.json     (미리보기용 가짜 db 초기 데이터)
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "dev", "seed");
const MAX_DOCS = 50, MAX_BYTES = 900 * 1024;
const SHELF_COLOR = { A: "#7b2e2b", B: "#2f5b46", C: "#23395b", D: "#a8792a", E: "#2f6670", F: "#8c4a52", G: "#4f5a3a", H: "#9a5434", I: "#3f4a6b", J: "#6b7a3a" };
const AREA_CODE = { "리더십": "A", "경영": "B", "투자·부동산·절세": "C", "에너지·기후테크": "D", "AI와 사회": "E", "심리": "F", "인문·철학": "G", "자녀교육": "H", "인생 2막": "I", "자기계발": "J" };

const books = JSON.parse(fs.readFileSync(path.join(ROOT, "books.json"), "utf8")).books;
const now = new Date().toISOString();
fs.rmSync(OUT, { recursive: true, force: true });
for (const d of ["books", "summaries", "shelves"]) fs.mkdirSync(path.join(OUT, d), { recursive: true });

const docs = { books: [], summaries: [], shelves: Object.entries(AREA_CODE).map(([name, code], i) => ({ id: code, code, name, color: SHELF_COLOR[code], order: i })) };
for (const b of books) {
  const mdPath = path.join(ROOT, "summaries", b.id + ".md");
  const md = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, "utf8") : null;
  const chars = md ? [...md].length : 0;
  const book = {
    id: b.id, area: b.area, areaCode: AREA_CODE[b.area], rank: b.rank,
    title: b.title, author: b.author, translator: b.translator, publisher: b.publisher,
    year: b.year, originalTitle: b.original_title, why: b.why || b.why_now,
    verification: b.verification, note: b.note,
    hasSummary: !!md, requested: false, chars, source: "seed", addedAt: now,
  };
  docs.books.push(book);
  if (md) docs.summaries.push({ id: b.id, md, chars, updatedAt: now });
}

const batches = [];
for (const col of ["shelves", "books", "summaries"]) {
  let cur = [], size = 0;
  for (const d of docs[col]) {
    const { id, ...body } = col === "summaries" ? d : { ...d };
    const data = col === "summaries" ? { md: d.md, chars: d.chars, updatedAt: d.updatedAt } : col === "shelves" ? { code: d.code, name: d.name, color: d.color, order: d.order } : d;
    const file = path.join(OUT, col, id + ".json");
    const json = JSON.stringify(data);
    fs.writeFileSync(file, json);
    const bytes = Buffer.byteLength(json) + 200;
    if (cur.length && (cur.length >= MAX_DOCS || size + bytes > MAX_BYTES)) { batches.push(cur); cur = []; size = 0; }
    cur.push({ op: "set", collection: col, doc_id: id, file_path: file });
    size += bytes;
  }
  if (cur.length) batches.push(cur);
}
fs.writeFileSync(path.join(OUT, "batches.json"), JSON.stringify(batches, null, 1));
fs.writeFileSync(path.join(OUT, "seed.json"), JSON.stringify({
  shelves: Object.fromEntries(docs.shelves.map((x) => [x.code, { code: x.code, name: x.name, color: x.color, order: x.order }])),
  books: Object.fromEntries(docs.books.map((b) => [b.id, b])),
  summaries: Object.fromEntries(docs.summaries.map((s) => [s.id, { md: s.md, chars: s.chars, updatedAt: s.updatedAt }])),
}));
console.log(`books ${docs.books.length}, summaries ${docs.summaries.length}, batches ${batches.length}`);
batches.forEach((b, i) => {
  const bytes = b.reduce((n, w) => n + fs.statSync(w.file_path).size, 0);
  console.log(`  batch ${i + 1}: ${b[0].collection} ${b.length}건, ${(bytes / 1024).toFixed(0)}KB`);
});
