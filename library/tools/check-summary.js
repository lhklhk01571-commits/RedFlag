#!/usr/bin/env node
// 요약 형식 검사기: node library/tools/check-summary.js <파일|디렉터리> [...]
// 요청서 2번 규칙(분량·섹션·형식)을 기계적으로 확인한다.
const fs = require("fs");
const path = require("path");

const SECTIONS = [
  "한 줄로 말하면",
  "왜 지금 이 책인가",
  "핵심 개념 한눈에",
  "책의 흐름",
  "내 일에 적용하기",
  "비판적으로 읽기",
  "함께 읽으면 좋은 책",
];
const MIN = 4500, MAX = 5500;
const len = (s) => [...s].length;

function check(text) {
  const errors = [];
  const total = len(text);
  if (total < MIN || total > MAX) errors.push(`글자 수 ${total} (허용 ${MIN}~${MAX})`);

  const lines = text.split("\n");
  const heads = [];
  lines.forEach((l, i) => {
    if (/^#\s/.test(l) || /^#{4,}/.test(l)) errors.push(`${i + 1}행: 허용되지 않는 제목 수준 "${l.slice(0, 20)}"`);
    const m = l.match(/^##\s+(.+?)\s*$/);
    if (m && !l.startsWith("###")) heads.push({ title: m[1], line: i });
  });
  const titles = heads.map((h) => h.title);
  if (JSON.stringify(titles) !== JSON.stringify(SECTIONS))
    errors.push(`섹션 제목·순서 불일치: [${titles.join(" / ")}]`);

  // 섹션 본문 분리
  const body = {};
  heads.forEach((h, k) => {
    const end = k + 1 < heads.length ? heads[k + 1].line : lines.length;
    body[h.title] = lines.slice(h.line + 1, end);
  });
  const bullets = (name) => (body[name] || []).filter((l) => /^- /.test(l));
  const range = (name, n, lo, hi) => {
    if (n < lo || n > hi) errors.push(`「${name}」 항목 ${n}개 (허용 ${lo}~${hi})`);
  };

  if (body[SECTIONS[2]]) {
    const b = bullets(SECTIONS[2]);
    range(SECTIONS[2], b.length, 4, 6);
    b.forEach((l) => { if (!/^- [^:：]+[:：] \S/.test(l)) errors.push(`핵심 개념 형식 오류: "${l.slice(0, 30)}"`); });
  }
  if (body[SECTIONS[4]]) range(SECTIONS[4], bullets(SECTIONS[4]).length, 3, 5);
  if (body[SECTIONS[5]]) range(SECTIONS[5], bullets(SECTIONS[5]).length, 2, 3);
  if (body[SECTIONS[6]]) {
    const b = bullets(SECTIONS[6]);
    range(SECTIONS[6], b.length, 2, 3);
    b.forEach((l) => { if (!/^- 『[^』]+』\([^)]+\): \S/.test(l)) errors.push(`함께 읽을 책 형식 오류: "${l.slice(0, 40)}"`); });
  }

  // 책의 흐름: 분량 절반 내외 + ### 소제목
  let flowRatio = 0;
  if (body[SECTIONS[3]]) {
    const flow = body[SECTIONS[3]].join("\n");
    flowRatio = len(flow) / total;
    if (flowRatio < 0.4 || flowRatio > 0.6) errors.push(`「책의 흐름」 비중 ${(flowRatio * 100).toFixed(0)}% (허용 40~60%)`);
    const subs = body[SECTIONS[3]].filter((l) => /^###\s/.test(l)).length;
    if (subs < 2) errors.push(`「책의 흐름」 ### 소제목 ${subs}개 (2개 이상 필요)`);
  }
  // ### 는 책의 흐름에서만
  for (const [name, ls] of Object.entries(body))
    if (name !== SECTIONS[3] && ls.some((l) => /^###/.test(l))) errors.push(`「${name}」에 ### 사용`);

  // 금지 형식
  lines.forEach((l, i) => {
    const n = i + 1;
    if (/^\s*\|/.test(l) || /\|\s*-{3,}/.test(l)) errors.push(`${n}행: 표 사용`);
    if (/^\s*\d+[.)]\s/.test(l)) errors.push(`${n}행: 번호 목록 사용`);
    if (/^\s*[*+]\s/.test(l)) errors.push(`${n}행: '- ' 이외의 불릿 기호`);
    if (/^\s{2,}-\s/.test(l)) errors.push(`${n}행: 중첩 불릿`);
    if (/`/.test(l)) errors.push(`${n}행: 코드 표기 사용`);
    if (/\[[^\]]+\]\([^)]+\)/.test(l)) errors.push(`${n}행: 링크 사용`);
    if (/\p{Extended_Pictographic}/u.test(l)) errors.push(`${n}행: 이모지 사용`);
    const noBold = l.replace(/\*\*[^*]+\*\*/g, "");
    if (/\*|(^|\s)_[^_]+_(\s|$)/.test(noBold.replace(/^- /, ""))) errors.push(`${n}행: 굵게 이외의 강조`);
    if (/(요|니다|세요|죠)[.?!]\s*$|(요|니다|세요|죠)[.?!]\s/.test(l.replace(/^[-> ]+/, "")))
      errors.push(`${n}행: 평서체("~다")가 아닌 문장`);
  });

  return { total, flowRatio, errors };
}

function files(args) {
  const out = [];
  for (const a of args) {
    if (fs.statSync(a).isDirectory())
      fs.readdirSync(a).filter((f) => f.endsWith(".md")).sort().forEach((f) => out.push(path.join(a, f)));
    else out.push(a);
  }
  return out;
}

if (require.main === module) {
  const list = files(process.argv.slice(2));
  if (!list.length) { console.error("사용법: node check-summary.js <파일|디렉터리>..."); process.exit(2); }
  let bad = 0;
  for (const f of list) {
    const r = check(fs.readFileSync(f, "utf8"));
    const tag = r.errors.length ? "FAIL" : "PASS";
    console.log(`${tag} ${path.basename(f)}  ${r.total}자  흐름 ${(r.flowRatio * 100).toFixed(0)}%`);
    r.errors.forEach((e) => console.log("   - " + e));
    if (r.errors.length) bad++;
  }
  console.log(`\n${list.length - bad}/${list.length} 통과`);
  process.exit(bad ? 1 : 0);
}
module.exports = { check, SECTIONS };
