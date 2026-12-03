// 책장 관리 시나리오 점검: node library/dev/shelves-test.js [출력폴더]
// 새 칸 추가 → 이름 변경 → 색 변경 → 위로 이동 → 책 이동 → 책 빼기 → 다시 꽂기 → 새로고침 뒤 유지 확인
const { chromium, devices } = require("playwright");
const path = require("path");
const fs = require("fs");
const OUT = process.argv[2] || path.join(__dirname, "shots");
const URL = "http://localhost:8765/preview.html";
fs.mkdirSync(OUT, { recursive: true });

async function run(name, ctxOpts) {
  const browser = await chromium.launch();
  const page = await (await browser.newContext(ctxOpts)).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push("console: " + m.text()); });
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("mockdb-v1")));
  const wait = (ms = 250) => page.waitForTimeout(ms);
  const r = {};

  await page.goto(URL + "?reset=1#shelf");
  await page.waitForSelector(".spine");
  await page.click("#shelfManage"); await wait();
  await page.screenshot({ path: path.join(OUT, `${name}-m1-manager.png`) });

  // 새 칸
  await page.fill("#nsName", "부동산 실전");
  await page.click('#newShelf button[type="submit"]'); await wait(400);
  let d = await db();
  const newCode = Object.values(d.shelves).find((x) => x.name === "부동산 실전")?.code;
  r.newShelf = newCode || "실패";
  // 이름 변경
  await page.fill(`#sn-${newCode}`, "부동산 실전투자");
  await page.locator(`#sn-${newCode}`).dispatchEvent("change"); await wait(400);
  // 색 변경
  await page.click(`[data-pick="${newCode}"]`); await wait(200);
  await page.click(`li[data-code="${newCode}"] .pal button:nth-child(3)`); await wait(300);
  // 위로
  await page.click(`[data-sup="${newCode}"]`); await wait(400);
  d = await db();
  r.renamed = d.shelves[newCode]?.name;
  r.color = d.shelves[newCode]?.color;
  r.orderAfterUp = d.shelves[newCode]?.order;
  await page.screenshot({ path: path.join(OUT, `${name}-m2-manager-after.png`) });
  await page.click("#sheet .x"); await wait();

  // 책 이동: C05 → 새 칸
  await page.click('.spine[data-detail="C05"]'); await wait(400);
  await page.click("#manage summary"); await wait();
  await page.selectOption("#eArea", newCode);
  await page.click('#bookEdit button[type="submit"]'); await wait(500);
  await page.screenshot({ path: path.join(OUT, `${name}-m3-book-edit.png`) });
  await page.click("#sheet .x"); await wait();
  // 책 빼기: C06
  await page.click('.spine[data-detail="C06"]'); await wait(400);
  await page.click("#manage summary"); await wait();
  await page.click('[data-remove="C06"]'); await wait(150);
  await page.click('[data-remove="C06"]'); await wait(500);
  d = await db();
  r.movedArea = d.books.C05.areaCode;
  r.removedFlag = !!d.books.C06.removed;
  r.c06OnShelf = await page.locator('.spine[data-detail="C06"]').count();
  // 다시 꽂기
  await page.click("#shelfManage"); await wait();
  await page.click('[data-restore="C06"]'); await wait(500);
  await page.click("#sheet .x"); await wait();

  // 새로고침 뒤 유지 확인
  await page.goto(URL + "#shelf"); await page.reload();
  await page.waitForSelector(".spine"); await wait(500);
  d = await db();
  r.afterReload = {
    shelves: Object.keys(d.shelves).length,
    name: d.shelves[newCode]?.name,
    newCaseVisible: await page.locator(`#case-${newCode} .spine[data-detail="C05"]`).count(),
    c06Back: !d.books.C06.removed && (await page.locator('.spine[data-detail="C06"]').count()) === 1,
  };
  await page.locator(`#case-${newCode}`).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, `${name}-m4-shelf-after.png`) });
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  r.overflow = o.sw <= o.iw ? "ok" : `${o.sw}>${o.iw}`;
  r.errors = errors;
  await browser.close();
  return r;
}

(async () => {
  const desktop = await run("desktop", { viewport: { width: 1440, height: 900 } });
  const phone = await run("phone", { ...devices["iPhone 13"] });
  console.log(JSON.stringify({ desktop, phone }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
