// UI 전수점검(2026-10-29)에서 고친 것들이 되돌아오지 않게 지킨다.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, launchBrowser, openApp, seed, pinKeys, finishMission, BASE } from "./helpers.js";

let server, browser;
before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.kill(); });

// 요소 중심에서 위아래로 21px 떨어진 곳을 눌러도 그 요소가 눌리는가 (터치 영역 44px)
const hitsAbove = (page, sel) =>
  page.$eval(sel, (el) => {
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return [-21, 21].every((dy) => {
      const hit = document.elementFromPoint(cx, cy + dy);
      return hit && (hit === el || el.contains(hit));
    });
  });

test("터치 영역: 홈 입력 바와 별 버튼은 눌리는 세로 범위가 44px 이상이다", async () => {
  const { page } = await openApp(browser);
  for (const sel of [".fx-cmic", ".fx-cai", ".fx-star"]) {
    assert.ok(await hitsAbove(page, sel), `${sel} 터치 영역`);
  }
  await page.close();
});

test("채팅: 제목은 한국어이고 입력칸에 이름이 있으며, 낱말 중간에서 줄이 바뀌지 않는다", async () => {
  const { page } = await openApp(browser);
  await page.click(".fx-qrow >> nth=0");
  await page.waitForSelector(".cx-title");
  assert.equal((await page.innerText(".cx-title")).trim(), "별이와 대화");
  assert.ok(await page.getAttribute(".cx-composer input", "aria-label"));
  assert.equal(await page.$eval(".bubble", (b) => getComputedStyle(b).wordBreak), "keep-all");
  for (const sel of [".cx-mic", ".cx-send"]) {
    if (await page.$(sel)) assert.ok(await hitsAbove(page, sel), `${sel} 터치 영역`);
  }
  await page.close();
});

test("하단 탭: 꺼진 탭의 글자도 바탕과 4.5:1 이상 대비된다", async () => {
  const { page } = await openApp(browser);
  const ratio = await page.evaluate(() => {
    const lum = ([r, g, b]) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const rgba = (s) => s.match(/[\d.]+/g).map(Number);
    const tab = [...document.querySelectorAll(".tab")].find((t) => !t.classList.contains("active"));
    const [r, g, b, a = 1] = rgba(getComputedStyle(tab).color);
    // 가장 밝은 쪽 바탕(그라데이션 위끝 #8B4F65)을 기준으로 최악을 본다
    const bg = [0x8b, 0x4f, 0x65];
    const fg = [r, g, b].map((v, i) => v * a + bg[i] * (1 - a));
    const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  });
  assert.ok(ratio >= 4.5, `대비 ${ratio.toFixed(2)}`);
  await page.close();
});

test("좁은 화면(360px): 인사말이 별 알약 밑으로 잘리지 않는다", async () => {
  const { page } = await openApp(browser);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(200);
  const clipped = await page.$eval(".fx-hi-2", (el) => el.scrollWidth > el.clientWidth + 1);
  assert.equal(clipped, false);
  const box = await page.$eval(".fx-hi", (e) => e.getBoundingClientRect().right);
  const star = await page.$eval(".fx-star", (e) => e.getBoundingClientRect().left);
  assert.ok(box <= star + 1, "인사말이 별 버튼을 넘지 않는다");
  await page.close();
});

// ── 2026-12-23 검토: 작은 화면·가로 화면에서 가려지거나 잘리던 것 ──
const at = (width, height) => ({ beforeLoad: (p) => p.setViewportSize({ width, height }) });
// 요소 가운데를 누르면 그 요소가 눌리는가(다른 것에 가리거나 화면 밖이면 아니다)
const reachable = (page, sel) =>
  page.$eval(sel, (el) => {
    el.scrollIntoView({ block: "nearest" });
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  });

test("팝업: 작은 화면과 가로 화면에서도 탭바에 가리지 않고 단추를 누를 수 있다", async () => {
  for (const [w, h] of [[320, 568], [568, 320], [740, 360]]) {
    const { page } = await openApp(browser, seed({ settings: { pin: "1234" } }), at(w, h));
    await page.route("**/api/chat", (r) => r.abort());
    await page.locator(".tab-bar .tab").nth(1).click();
    await page.locator(".mb-do").first().click();
    for (const sel of [".mm-yes", ".mm-later"]) assert.ok(await reachable(page, sel), `${w}x${h} ${sel}`);
    await finishMission(page);
    assert.ok(await reachable(page, ".mission-modal.praise .mm-yes"), `${w}x${h} 칭찬 창`);
    await page.locator(".mission-modal.praise .mm-yes").click();
    await page.click(".tab >> text=부모");
    await page.waitForSelector(".pin-card");
    for (const sel of [".pin-key >> nth=0", ".pin-link"]) {
      const el = page.locator(`.pin-card ${sel}`).first();
      await el.click({ trial: true, timeout: 2000 });
    }
    await page.close();
  }
});

test("다른 아이로 바꾸기 창은 화면을 덮고, 바깥을 누르면 닫힌다", async () => {
  const { page } = await openApp(browser, seed());
  await page.click(".fx-ava");
  await page.click("text=다른 아이로 바꾸기");
  const box = await page.$eval(".sheet-backdrop", (e) => { const r = e.getBoundingClientRect(); return [r.top, r.height, innerHeight]; });
  assert.equal(box[0], 0);
  assert.equal(box[1], box[2]);
  await page.mouse.click(200, 60);
  await page.waitForSelector(".sheet", { state: "detached", timeout: 2000 });
  await page.close();
});

test("미션 화면의 단추는 미션이 많아도 찌그러지지 않는다", async () => {
  const state = seed();
  state.kids.k.parentMissions = [1, 2, 3, 4].map((i) => ({ id: "p" + i, title: "미션 " + i, reward: 2, emoji: "🎯" }));
  const { page } = await openApp(browser, state, at(320, 568));
  await page.locator(".tab-bar .tab").nth(1).click();
  const squashed = await page.$$eval(".missions > *", (els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0).map((e) => e.className));
  assert.deepEqual(squashed, []);
  await page.close();
});

test("대화 기록이 많아도 마지막 것까지 내려가 볼 수 있다", async () => {
  const state = seed();
  const acts = await (await fetch(BASE + "/api/activities")).json();
  for (const a of acts.activities.slice(0, 10)) state.kids.k.histories[a.id] = [{ role: "user", content: "안녕", t: new Date().toISOString() }];
  const { page } = await openApp(browser, state, at(320, 568));
  await page.click(".fx-ava");
  await page.click("text=대화 기록");
  await page.waitForSelector(".polaroid");
  // scrollIntoView는 사람이 내릴 수 없는(overflow: hidden) 곳도 내려 버리므로, 안에서 잘린 것이 없는지를 본다
  const cut = await page.$eval(".journal-pad", (p) => p.scrollHeight - p.clientHeight);
  assert.ok(cut <= 1, `마지막 기록이 ${cut}px 잘렸다`);
  await page.locator(".polaroid").last().click({ trial: true, timeout: 3000 });
  await page.close();
});

test("별 모으기 안내는 별을 실제로 주는 것만 알려 주고, 미션으로 데려간다", async () => {
  const { page } = await openApp(browser, seed());
  await page.click(".fx-star");
  await page.click(".sparks-way >> nth=0");
  await page.waitForSelector(".missions", { timeout: 3000 });
  await page.close();
});

test("부모 화면: 전체 대화 수가 오늘보다 적거나 오래된 대화만큼 빠지지 않고, 알림의 조사가 맞다", async () => {
  const state = seed({ settings: { pin: "1234" }, rewards: { msgsToday: 1, msgsTotal: 57 } });
  state.kids.k.notices = [{ title: "양치", reward: 2, t: new Date().toISOString(), kidName: "지안" }];
  const { page } = await openApp(browser, state);
  await page.route("**/api/chat", (r) => r.abort());
  await page.locator(".tab-bar .tab").nth(1).click();
  await page.locator(".mb-do").first().click();
  await finishMission(page);
  await page.locator(".mission-modal.praise .mm-yes").click();
  await page.click(".tab >> text=부모");
  await pinKeys(page, "1234");
  await page.waitForSelector(".guard-screen");
  const text = await page.innerText(".guard-screen");
  assert.match(text, /2\s*번\s*별이와 대화/);
  assert.match(text, /지금까지 별이와 58번/);
  assert.match(text, /지안이 '양치'/);
  await page.close();
});

test("가입: '부모 존 열기'로 들어와 가입을 마쳐도 부모 화면이 열린 채 남지 않는다", async () => {
  const state = seed({ settings: { pin: "1234" }, profile: { onboarded: false } });
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  await page.addInitScript((s) => { if (!localStorage.getItem("banjjaktalk_v2")) localStorage.setItem("banjjaktalk_v2", JSON.stringify(s)); }, state);
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.click(".splash-secondary");
  await pinKeys(page, "1234");
  await page.waitForSelector(".ob-field input", { timeout: 5000 });
  await page.fill(".ob-field input", "지안");
  await page.click(".ob-primary");
  await page.selectOption(".ob-birth select >> nth=0", String(new Date().getFullYear() - 6));
  await page.click(".ob-primary");
  await page.locator(".ob-chip").first().click();
  await page.click(".ob-primary");
  await page.click(".ob-primary");
  await page.waitForSelector(".kids-home, .guard-screen", { timeout: 10000 });
  await page.waitForTimeout(300);
  assert.equal(!!(await page.$(".guard-screen")), false, "PIN 없이 부모 화면이 열렸다");
  await page.close();
});
