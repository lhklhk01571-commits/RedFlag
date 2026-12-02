// 미리보기 점검: node library/dev/shots.js [출력폴더]
// 데스크톱(1440)과 iPhone 13에서 주요 화면을 찍고, 표시 저장·진도 복원·가로 스크롤·콘솔 에러를 확인한다.
const { chromium, devices } = require("playwright");
const path = require("path");
const fs = require("fs");
const OUT = process.argv[2] || path.join(__dirname, "shots");
const URL = "http://localhost:8765/preview.html";
fs.mkdirSync(OUT, { recursive: true });

async function run(name, ctxOpts) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push("console: " + m.text()); });
  const results = {};
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${name}-${n}.png`), fullPage: false });
  const overflow = async (label) => {
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
    results["overflow-" + label] = o.sw <= o.iw ? "ok" : `가로 넘침 ${o.sw}>${o.iw}`;
  };

  await page.goto(URL + "?reset=1#desk");
  await page.waitForSelector("#v-desk:not([hidden])", { timeout: 15000 });
  await page.waitForTimeout(400);
  await shot("1-desk"); await overflow("desk");

  await page.click('.tabs a[data-view="shelf"]');
  await page.waitForSelector(".spine");
  await page.waitForTimeout(300);
  await shot("2-shelf"); await overflow("shelf");

  await page.click('.spine[data-detail="A01"]');
  await page.waitForSelector("#scrim:not([hidden]) .concepts li", { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  await shot("3-detail");
  results.detailConcepts = await page.locator(".concepts li").count();

  await page.click('#sheet [data-read="A01"]');
  await page.waitForSelector("#article [data-para]");
  await page.waitForTimeout(400);
  await shot("4-reader-top");

  // 문장 표시: 세 번째 p 의 앞부분 20자를 선택해 '핵심', 다음 p 는 '적용할 것'
  async function highlight(nth, kind) {
    await page.evaluate((nth) => {
      const p = document.querySelectorAll("#article p.b .tx")[nth];
      p.scrollIntoView({ block: "center" });
      const node = p.firstChild.nodeType === 3 ? p.firstChild : p.firstChild.firstChild;
      const r = document.createRange(); r.setStart(node, 0); r.setEnd(node, Math.min(20, node.textContent.length));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      document.dispatchEvent(new Event("selectionchange"));
    }, nth);
    await page.waitForSelector("#selbar:not([hidden])", { timeout: 3000 });
    if (kind === "key") await shot("5-selbar");
    await page.click(`#selbar button[data-kind="${kind}"]`);
    await page.waitForTimeout(300);
  }
  await highlight(2, "key");
  await highlight(4, "apply");
  results.marksAfterHighlight = await page.locator("#article mark.hl").count();

  // 진도: 중간까지 스크롤 후 저장 대기
  await page.evaluate(() => { const r = document.getElementById("reader"); r.scrollTop = (r.scrollHeight - r.clientHeight) * 0.5; r.dispatchEvent(new Event("scroll")); });
  await page.waitForTimeout(1800);
  await shot("6-reader-mid"); await overflow("reader");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("mockdb-v1")).marks.A01);
  results.savedProgress = saved && saved.progress;
  results.savedHighlights = saved && saved.highlights.length;

  // 새로고침 후 복원
  await page.goto(URL + "#read-A01");
  await page.reload();
  await page.waitForSelector("#article [data-para]");
  await page.waitForTimeout(800);
  results.restoredMarks = await page.locator("#article mark.hl").count();
  results.restoredScrollTop = await page.evaluate(() => document.getElementById("reader").scrollTop);

  // Aa 메뉴
  await page.click("#rAa"); await page.waitForTimeout(200); await shot("7-aa"); await page.click("#rAa");
  await page.click("#rToc"); await page.waitForTimeout(200); await shot("8-toc"); await page.click("#drawerClose");

  await page.click("#rBack");
  await page.waitForTimeout(300);
  await page.click('.tabs a[data-view="desk"]'); await page.waitForTimeout(300);
  await shot("9-desk-after"); results.todoItems = await page.locator("#todo li input").count();

  await page.click('.tabs a[data-view="vault"]'); await page.waitForTimeout(300);
  await shot("10-vault"); await overflow("vault"); results.vaultCards = await page.locator("#cards .card").count();

  await page.click('.tabs a[data-view="recommend"]'); await page.waitForTimeout(200);
  await page.click("#recBtn"); await page.waitForTimeout(500);
  await shot("11-recommend"); await overflow("recommend"); results.recCards = await page.locator("#recList .rec").count();

  results.errors = errors;
  await browser.close();
  return results;
}

(async () => {
  const desk = await run("desktop", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const phone = await run("phone", { ...devices["iPhone 13"] });
  console.log(JSON.stringify({ desktop: desk, phone }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
