// 화면의 마감(그림·색·글꼴)이 한 톤인지 — 고친 것이 되돌아가지 않게
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { launchBrowser, openApp, seed, startServer } from "./helpers.js";

let server, browser;
before(async () => {
  server = await startServer();
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  server?.kill();
});

const size = (width, height) => ({ beforeLoad: (p) => p.setViewportSize({ width, height }) });

test("꾸미기: 배경 그림의 자리는 작은 화면에서도 누르기 쉽고, 겹치거나 밖으로 나가지 않는다", async () => {
  for (const theme of ["room", "spaceship", "castle"]) {
    const st = seed();
    st.kids.k.decor = { theme, placed: {}, completed: ["room", "spaceship"].filter((t) => t !== theme) };
    const { page, errors } = await openApp(browser, st, size(320, 568));
    await page.locator(".tab").nth(3).click();
    await page.locator(".place-scene-wrap").nth(["room", "spaceship", "castle"].indexOf(theme)).click();
    await page.waitForSelector(".decor-stage .scene-art svg");
    const { stage, slots } = await page.evaluate(() => {
      const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; };
      return { stage: r(document.querySelector(".decor-stage")), slots: [...document.querySelectorAll(".decor-slot")].map(r) };
    });
    assert.equal(slots.length, 5, theme);
    slots.forEach((s, i) => {
      assert.ok(s.w >= 44 && s.h >= 44, `${theme} ${i}번 자리가 작다`);
      assert.ok(s.l >= stage.l - 1 && s.r <= stage.r + 1 && s.t >= stage.t - 1 && s.b <= stage.b + 1, `${theme} ${i}번 자리가 그림 밖이다`);
      slots.slice(i + 1).forEach((o) => assert.ok(Math.hypot(s.x - o.x, s.y - o.y) >= (s.w + o.w) / 2 - 1, `${theme} 자리가 겹친다`));
    });
    // 고르면 그 자리에 물건이 놓인다
    await page.locator(".decor-slot").first().click();
    await page.locator(".decor-option").first().click();
    await page.waitForSelector(".decor-slot.filled .ds-obj");
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("팝업의 큰 단추도 보라색이고, 글꼴은 어디서나 같다", async () => {
  const { page } = await openApp(browser, seed(), size(390, 844));
  const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  const odd = () => page.evaluate((f) => [...document.querySelectorAll("button, input, select, textarea")].filter((e) => getComputedStyle(e).fontFamily !== f).map((e) => e.className), font);
  assert.deepEqual(await odd(), [], "홈");
  await page.click(".fx-star");
  assert.equal(await page.$eval(".sparks-note b", (e) => getComputedStyle(e).color), "rgb(124, 89, 186)", "공통 포인트 색");
  await page.keyboard.press("Escape");
  await page.locator(".tab").nth(1).click();
  await page.locator(".mb-do").first().click();
  await page.waitForSelector(".mission-modal .mm-yes");
  const st = await page.$eval(".mission-modal .mm-yes", (e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, shadow: s.boxShadow }; });
  assert.equal(st.bg, "rgb(124, 89, 186)");
  assert.doesNotMatch(st.shadow, /200, 67, 31/, "예전 주황 그림자");
  assert.deepEqual(await odd(), [], "미션 창");
  await page.close();
});

test("대화 기록의 사진은 활동 그림이다", async () => {
  const st = seed();
  st.kids.k.histories = { learn_ask: [{ role: "user", content: "안녕", t: new Date().toISOString() }] };
  const { page } = await openApp(browser, st, size(390, 844));
  await page.click(".fx-ava");
  await page.click("text=대화 기록");
  await page.waitForFunction(() => document.querySelector(".polaroid-img")?.naturalWidth > 0, null, { timeout: 8000 });
  await page.close();
});

test("움직임 줄이기: 별이와 누를 때 효과가 계속 움직이지 않는다", async () => {
  const { page } = await openApp(browser, seed(), { beforeLoad: (p) => p.emulateMedia({ reducedMotion: "reduce" }) });
  await page.click(".tab.speak");
  await page.waitForSelector(".voice-robot .rm-eyes");
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length), 0);
  await page.close();
});
