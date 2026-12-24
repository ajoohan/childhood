// 별 경제와 온보딩처럼 여러 화면에 걸친 흐름.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, launchBrowser, openApp, seed, BASE, pinKeys, finishMission } from "./helpers.js";

let server, browser;
before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.kill(); });

const stars = async (page) => Number((await page.innerText(".fx-star-pill")).trim());

test("미션을 완료하면 별이 늘고, 같은 미션은 하루 한 번만", async () => {
  const { page, errors } = await openApp(browser, seed({ rewards: { balance: 10 } }));
  assert.equal(await stars(page), 10);

  await (await page.$$(".tab-bar .tab"))[1].click();
  await page.waitForSelector(".missions", { timeout: 8000 });

  const done = await page.$$("text=완료하기");
  assert.ok(done.length > 0, "완료할 미션이 있어야 한다");
  await done[0].click();
  // 바로 지급되지 않고 "정말 다 했나요?" 확인을 거친다
  await page.waitForSelector(".mission-modal", { timeout: 8000 });
  await finishMission(page);
  await page.locator(".mission-modal.praise .mm-yes").click();

  // 홈으로 돌아가 별이 늘었는지 확인
  await (await page.$$(".tab-bar .tab"))[0].click();
  await page.waitForSelector(".kids-home", { timeout: 8000 });
  const after1 = await stars(page);
  assert.ok(after1 > 10, `별이 늘어야 한다 (10 -> ${after1})`);

  // 같은 미션은 다시 완료할 수 없다. 완료한 줄에는 버튼이 없고, 남은 버튼은 정확히 하나 줄었다.
  // (예전 검사는 두 번째로 누른 것이 '다른' 미션이라 가드를 지워도 통과했다.)
  assert.equal(after1, 12, "미션 보상 +2만큼만 늘어야 한다");
  await (await page.$$(".tab-bar .tab"))[1].click();
  await page.waitForSelector(".missions", { timeout: 8000 });
  assert.equal((await page.$$(".mb-item.done")).length, 1, "완료한 미션이 한 줄");
  assert.equal(!!(await page.$(".mb-item.done .mb-do")), false, "완료한 줄에는 '완료하기'가 없다");
  assert.equal((await page.$$(".mb-do")).length, done.length - 1, "남은 버튼이 하나 줄었다");

  // 새로고침 뒤에도 그대로여야 한다 (저장되어 같은 미션을 또 받을 수 없다)
  await page.reload({ waitUntil: "networkidle" });
  const start = await page.$(".splash-primary");
  if (start) await start.click();
  await page.waitForSelector(".kids-home", { timeout: 8000 });
  assert.equal(await stars(page), after1, "새로고침해도 별이 같다");
  await (await page.$$(".tab-bar .tab"))[1].click();
  await page.waitForSelector(".missions", { timeout: 8000 });
  assert.equal((await page.$$(".mb-item.done")).length, 1, "새로고침 뒤에도 완료 상태");
  assert.deepEqual(errors, []);
  await page.close();
});

test("별은 저장돼서 새로고침해도 남는다", async () => {
  const { page } = await openApp(browser, seed({ rewards: { balance: 42 } }));
  assert.equal(await stars(page), 42);
  await page.reload({ waitUntil: "networkidle" });
  const start = await page.$(".splash-primary");
  if (start) await start.click();
  await page.waitForSelector(".kids-home", { timeout: 8000 });
  assert.equal(await stars(page), 42, "새로고침 후에도 유지");
  await page.close();
});

test("온보딩: 저장값이 없으면 온보딩이 뜨고, 마치면 홈으로 간다", async () => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  const start = await page.$(".splash-primary");
  if (start) await start.click();
  await page.waitForTimeout(1200);

  // 신규 사용자는 홈이 아니라 온보딩을 본다
  assert.ok(!(await page.$(".kids-home")), "바로 홈으로 가면 안 된다");
  assert.ok(await page.$(".ob, .ob-body, .ob-copy"), "온보딩 화면");
  assert.deepEqual(errors, []);
  await page.close();
});

test("꾸미기 탭에서 꾸미기 장소 목록이 보인다", async () => {
  const { page, errors } = await openApp(browser);
  await (await page.$$(".tab-bar .tab"))[3].click();
  await page.waitForSelector(".colhub", { timeout: 8000 });
  const text = await page.innerText(".colhub");
  assert.match(text, /장소|나의 방/, "장소 목록");
  assert.deepEqual(errors, []);
  await page.close();
});

// 저장값 없이 처음 연 앱: 시작 화면에서 가입 첫 단계로
async function freshStart() {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForSelector(".splash-primary", { timeout: 10000 });
  return page;
}

test("시작·가입 화면: 홈과 같은 보라 포인트를 쓴다 (예전 초록·코랄 버튼이 아니다)", async () => {
  const page = await freshStart();
  const bg = (sel) => page.$eval(sel, (el) => getComputedStyle(el).backgroundColor);
  const PURPLE = "rgb(124, 89, 186)";
  assert.equal(await bg(".splash-primary"), PURPLE, "시작하기 버튼");
  await page.click(".splash-primary");
  await page.waitForSelector(".ob-step", { timeout: 8000 });
  await page.fill(".ob-field input", "지안");
  assert.equal(await bg(".ob-primary"), PURPLE, "다음 버튼");
  await page.close();
});

test("가입 화면: 이름 뒤 조사가 받침에 맞는다 (지안은 / 서아는)", async () => {
  for (const [name, expected] of [["지안", "지안은 언제 태어났어요?"], ["서아", "서아는 언제 태어났어요?"]]) {
    const page = await freshStart();
    await page.click(".splash-primary");
    await page.waitForSelector(".ob-step", { timeout: 8000 });
    await page.fill(".ob-field input", name);
    await page.click(".ob-primary");
    await page.waitForFunction((t) => document.querySelector(".ob-step h1")?.innerText.includes(t), expected, { timeout: 8000 });
    await page.close();
  }
});

test("홍보 문구: 시작·가입 화면에 근거 없는 문구가 없고, 가입이 끝나면 구독 안내 없이 무료로 홈에 간다", async () => {
  const page = await freshStart();
  const BANNED = /AI 안전 검증|안심 검증|4\.8|평점|어느 부모님|100분|50장|완전한 투명성|무제한 질문|음성 대화 기록|대화 기록·만든 그림/;
  assert.equal(!!(await page.$(".splash-badge")), false, "시작 화면의 배지");
  assert.doesNotMatch(await page.innerText("body"), BANNED, "시작 화면");

  await page.click(".splash-primary");
  for (let i = 0; i < 4; i++) {
    await page.waitForSelector(".ob-step", { timeout: 8000 });
    const name = await page.$(".ob-field input:not([type=number])");
    if (name && !(await name.inputValue())) await name.fill("지안");
    for (const s of await page.$$("select")) {
      const o = await s.$$eval("option", (x) => x.map((y) => y.value).filter(Boolean));
      if (o.length) await s.selectOption(o[Math.min(3, o.length - 1)]);
    }
    for (const c of (await page.$$(".ob-chip")).slice(0, 2)) await c.click().catch(() => {});
    assert.doesNotMatch(await page.innerText("body"), BANNED, `가입 ${i + 1}단계`);
    await page.click(".ob-primary:not([disabled])");
  }
  // 첫 가입이면 안전 안내 다음에 부모 PIN을 정한다 (건너뛸 수 없다)
  await page.waitForSelector(".pin-inline", { timeout: 8000 });
  assert.equal(!!(await page.$(".ob-cta")), false, "PIN 단계에는 '다음/건너뛰기' 버튼이 없다");
  await pinKeys(page, "1234");
  await pinKeys(page, "1234");
  // 결제가 없어서 구독 안내는 건너뛰고 홈으로 간다. 구독 안내 화면이 뜨면 안 된다.
  await page.waitForSelector(".kids-home", { timeout: 20000 });
  assert.equal(!!(await page.$(".ob-paywall")), false, "구독 안내 화면은 건너뛴다");
  assert.doesNotMatch(await page.innerText("body"), BANNED, "홈");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")));
  const profile = Object.values(saved.kids)[0].profile;
  assert.equal(profile.plan, "free", "결제 없이 구독 상태가 저장되면 안 된다");
  assert.equal(profile.onboarded, true);
  assert.equal(saved.settings.pin, "1234", "가입 때 정한 PIN이 저장된다");
  await page.close();
});

test("새 아이 추가를 취소하면 원래 아이와 기록으로 돌아가고, 빈 프로필은 남지 않는다", async () => {
  const { page } = await openApp(browser, seed({ rewards: { balance: 27 } }));
  await page.click(".fx-ava");
  await page.click("text=다른 아이로 바꾸기");
  await page.waitForSelector(".kid-item.add", { timeout: 8000 });
  await page.click(".kid-item.add");
  await page.waitForSelector(".ob", { timeout: 8000 });

  // 새로고침해도 빈 프로필에 갇히지 않는다 (취소할 길이 남아 있다)
  await page.reload({ waitUntil: "networkidle" });
  const start = await page.$(".splash-primary");
  if (start) await start.click();
  await page.waitForSelector(".ob", { timeout: 8000 });

  await page.click(".ob-back");
  await page.waitForSelector(".kids-home", { timeout: 8000 });
  assert.equal(await stars(page), 27, "원래 아이의 별");
  assert.match(await page.innerText(".fx-hi"), /지안/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")));
  assert.equal(Object.keys(saved.kids).length, 1, "빈 프로필이 남지 않았다");
  await page.close();
});

test("앱을 연 채로 날짜가 바뀌면 어제의 미션 완료 표시가 새로 열린다", async () => {
  const { page } = await openApp(browser, seed({ rewards: { balance: 10 } }), {
    beforeLoad: (p) => p.clock.install({ time: new Date() }),
  });
  await (await page.$$(".tab-bar .tab"))[1].click();
  await page.waitForSelector(".missions", { timeout: 8000 });
  await (await page.$$("text=완료하기"))[0].click();
  await page.waitForSelector(".mission-modal", { timeout: 8000 });
  await finishMission(page);
  await page.waitForTimeout(300);
  await page.clock.runFor(1500);
  assert.equal((await page.$$(".mb-item.done")).length, 1, "오늘 완료한 미션");

  await page.clock.fastForward("25:00:00"); // 하루가 지났다 (화면은 그대로 열려 있다)
  await page.clock.runFor(61_000);
  await page.waitForTimeout(200);
  assert.equal((await page.$$(".mb-item.done")).length, 0, "다음 날에는 완료 표시가 풀린다");
  await page.close();
});
