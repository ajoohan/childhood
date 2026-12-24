// 빠르게 열리는가: 두 번째부터는 서버가 자거나 끊겨도 바로 열리고, 새 버전은 다음에 열 때 들어온다.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { startServer, launchBrowser, openApp, seed, BASE } from "./helpers.js";

let server, browser;
before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.kill(); });

async function newContext(state = seed()) {
  const ctx = await browser.newContext({ viewport: { width: 402, height: 874 } });
  await ctx.addInitScript((s) => { if (!localStorage.getItem("banjjaktalk_v2")) localStorage.setItem("banjjaktalk_v2", JSON.stringify(s)); }, state);
  return ctx;
}
const workerReady = (page) => page.evaluate(async () => {
  await navigator.serviceWorker.ready;
  for (let i = 0; i < 100 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 50));
  return !!navigator.serviceWorker.controller;
});

test("한 번 열어 둔 앱은 인터넷이 끊겨도 홈까지 열리고, 대화 요청은 저장하지 않는다", async () => {
  const ctx = await newContext();
  const page = await ctx.newPage();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  assert.equal(await workerReady(page), true, "서비스 워커가 화면을 맡는다");
  await page.reload({ waitUntil: "networkidle" }); // 워커가 맡은 뒤에도 목록을 서버에서 받는다
  await page.close();

  await ctx.setOffline(true);
  const again = await ctx.newPage();
  await again.goto(BASE + "/");
  await again.click(".splash-primary");
  await again.waitForSelector(".fx-tile", { timeout: 5000 }); // 지난번 활동 목록으로
  await again.waitForFunction(() => [...document.querySelectorAll(".fx-card-img")].slice(0, 3).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 5000 });
  // 아직 열어 본 적 없는 화면도 미리 받아 두었다
  await again.locator(".tab-bar .tab").nth(1).click();
  await again.waitForSelector(".missions", { timeout: 5000 });
  const cached = await again.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat());
  assert.ok(cached.includes("/"));
  assert.deepEqual(cached.filter((p) => p.startsWith("/api") || p.startsWith("/ops")), [], "대화와 운영 화면은 저장하지 않는다");
  await ctx.close();
});

test("새 버전이 배포되면: 시작 화면에서는 바로, 앱을 쓰는 중에는 다음에 열 때 바뀐다", async (t) => {
  const ctx = await newContext();
  let version = "v1";
  const real = readFileSync("dist/sw.js", "utf8");
  // 진짜 서버 앞에서 sw.js만 바꿔 준다(브라우저의 워커 갱신 요청은 page.route로 가로챌 수 없다)
  const front = http.createServer(async (req, res) => {
    if (req.url === "/sw.js") {
      res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-cache" });
      return res.end(real.replace(/const VERSION = "[^"]+"/, `const VERSION = "${version}"`));
    }
    const r = await fetch(BASE + req.url);
    res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "" });
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => front.listen(0, ok));
  t.after(() => { front.closeAllConnections(); front.close(); }); // 실패해도 닫아야 테스트가 끝난다
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${front.address().port}/`, { waitUntil: "networkidle" });
  await workerReady(page);
  await page.evaluate(() => (window.mark = 1));
  assert.equal(await page.evaluate(() => window.mark), 1, "처음 설치할 때는 새로고침하지 않는다");

  // 앱을 쓰는 중
  await page.reload({ waitUntil: "networkidle" });
  await page.click(".splash-primary");
  await page.waitForSelector(".kids-home");
  await page.evaluate(() => (window.mark = 2));
  const update = () => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const changed = new Promise((ok) => navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true }));
    await reg.update();
    await changed;
  });
  version = "v2";
  await update();
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.mark), 2, "홈을 쓰는 중에 새로고침됐다");
  const names = await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("childhood-app-")));
  assert.deepEqual(names, ["childhood-app-v1", "childhood-app-v2"], "열려 있는 화면을 위해 바로 앞 버전은 남긴다");

  // 시작 화면
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".splash-primary");
  await page.evaluate(() => (window.mark = 3));
  version = "v3";
  await update().catch(() => {}); // 새로고침되면 실행이 끊긴다
  await page.waitForFunction(() => window.mark === undefined, null, { timeout: 5000 });
  await page.waitForSelector(".splash-primary");
  assert.equal((await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("childhood-app-")))).length, 2, "오래된 버전은 지운다");
  await ctx.close();
});

test("서버가 깨는 중의 안내 화면을 앱으로 저장하지 않는다", async () => {
  const ctx = await newContext();
  await ctx.route((u) => u.pathname === "/", async (r) => {
    if (r.request().serviceWorker()) return r.fulfill({ contentType: "text/html", body: "<h1>Service waking up</h1>" });
    await r.continue();
  });
  const page = await ctx.newPage();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const hit = await page.evaluate(async () => { const r = await caches.match("/"); return r ? await r.text() : ""; });
  assert.doesNotMatch(hit, /waking up/);
  assert.equal(await page.evaluate(() => !!navigator.serviceWorker.controller), false);
  await ctx.close();
});

test("두 번째 방문: 서버가 늦어도 지난번 활동 목록으로 홈을 바로 보여 주고, 늦어지면 안내한다", async () => {
  const { page } = await openApp(browser);
  await page.waitForSelector(".fx-tile");
  await page.route("**/api/activities", () => {}); // 답하지 않는다
  await page.reload();
  await page.click(".splash-primary");
  await page.waitForSelector(".fx-tile", { timeout: 2000 });
  assert.equal(!!(await page.$(".fx-skel")), false);
  assert.doesNotMatch(await page.innerText(".kids-home"), /깨어나는 중/, "바로 안내부터 보이지는 않는다");
  await page.waitForFunction(() => document.body.innerText.includes("별이가 깨어나는 중"), null, { timeout: 6000 });
  // 서버 기능은 기억하지 않는다
  assert.deepEqual(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("childhood_activities"))).sort()), ["activities", "categories"]);
  await page.close();
});

test("기억해 둔 활동 목록이 망가져 있어도 앱이 열린다", async () => {
  for (const bad of ["{", "null", '{"categories":[],"activities":[{"id":1}]}']) {
    const { page, errors } = await openApp(browser, seed(), {
      beforeLoad: async (p) => {
        await p.addInitScript((v) => localStorage.setItem("childhood_activities", v), bad);
        await p.route("**/api/activities", (r) => r.fulfill({ status: 503, body: "" })); // 새 목록이 덮어 주지 않게
      },
    });
    await page.waitForSelector(".fx-skel", { timeout: 5000 });
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("배포로 화면 파일이 사라졌으면 한 번만 새로고침하고, 그래도 없으면 안내 화면을 보여 준다", async () => {
  let loads = 0;
  const { page } = await openApp(browser, seed(), {
    beforeLoad: async (p) => {
      p.on("request", (r) => { if (r.isNavigationRequest()) loads++; });
      await p.route("**/assets/MissionBoard-*.js", (r) => r.fulfill({ status: 404, body: "" }));
    },
  });
  await page.locator(".tab-bar .tab").nth(1).click();
  await page.waitForSelector(".splash-primary", { timeout: 8000 });
  assert.equal(loads, 2);
  await page.click(".splash-primary");
  await page.locator(".tab-bar .tab").nth(1).click();
  await page.waitForSelector(".eb", { timeout: 8000 });
  assert.equal(loads, 2, "끝없이 새로고침한다");
  await page.close();
});

test("앱(JS)을 받기 전에도 빈 화면이 아니고, 그림은 하루 동안 다시 묻지 않는다", async () => {
  const page = await browser.newPage({ serviceWorkers: "block" });
  await page.route("**/assets/*.js", () => {});
  await page.goto(BASE + "/", { waitUntil: "commit" });
  await page.waitForSelector(".boot b", { timeout: 5000 });
  assert.match(await page.innerText(".boot"), /Childhood/);
  await page.close();
  const img = await fetch(BASE + "/img/mascot.webp");
  assert.match(img.headers.get("cache-control"), /max-age=86400/);
  for (const p of ["/", "/sw.js"]) assert.match((await fetch(BASE + p)).headers.get("cache-control"), /max-age=0/, `${p} 는 늘 새것인지 확인한다`);
});

test("무게: 첫 화면 JS는 260KB, 그림은 모두 합쳐 300KB를 넘지 않는다 (압축 전)", () => {
  const entry = readFileSync("dist/index.html", "utf8").match(/assets\/index-[\w-]+\.js/)[0];
  assert.ok(statSync("dist/" + entry).size < 260_000, "화면을 나누지 않고 한꺼번에 싣고 있다");
  const imgs = readdirSync("public/img").filter((f) => /\.(webp|png|jpe?g)$/.test(f));
  assert.ok(imgs.reduce((n, f) => n + statSync("public/img/" + f).size, 0) < 300_000, "그림이 무거워졌다. WebP로 바꿔 넣는다");
});
