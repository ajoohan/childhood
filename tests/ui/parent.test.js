// 부모님 화면: 오늘 요약이 먼저 보이고, 설정이 한 번에 바뀌며, 아이를 바꿔도 다시 잠기지 않는다. 메뉴 이름도 지킨다.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, launchBrowser, openApp, seed, pinKeys } from "./helpers.js";

let server, browser;
before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.kill(); });

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")));
async function parent(state) {
  const { page, errors } = await openApp(browser, state);
  await page.click(".tab >> text=부모님");
  await pinKeys(page, "1234");
  await page.waitForSelector(".guard-screen", { timeout: 8000 });
  return { page, errors };
}

test("열면 '오늘'이 먼저: 대화·미션·별, 남은 횟수, 안전 알림이 스크롤 없이 보인다", async () => {
  const state = seed({ settings: { pin: "1234", limitPerDay: 10 }, rewards: { msgsToday: 4, doneToday: ["a", "b"], earnedToday: 5 } });
  state.kids.k.safety = [{ t: new Date().toISOString(), category: "distress", activityTitle: "기분 이야기", text: "속상해" }];
  const { page, errors } = await parent(state);
  const card = (await page.innerText(".today-card")).replace(/\s+/g, " ");
  assert.match(card, /지안의 오늘 4 번 별이와 대화 2 개 끝낸 미션 5 받은 별/);
  assert.match(card, /하루 10번 중 6번 남았어요/);
  const alert = await page.locator(".alert-item").boundingBox();
  assert.ok(alert.y + alert.height < 874, "안전 알림이 첫 화면에 들어온다");
  await page.click(".today-card .text-link");
  assert.equal(await page.getAttribute('[data-tab="settings"]', "aria-selected"), "true", "횟수 바꾸기는 설정으로 간다");
  assert.deepEqual(errors, []);
  await page.close();
});

test("하루 대화 횟수: 누르면 바로 저장되고, 직접 정하기는 지우는 중에 제한이 풀리지 않는다", async () => {
  const { page } = await parent(seed({ settings: { pin: "1234" } }));
  await page.click('[data-tab="settings"]');
  await page.click(".limit-chips >> text=30번");
  assert.equal((await saved(page)).settings.limitPerDay, 30);
  await page.click("text=직접 정하기");
  await page.fill(".limit-row input", "15");
  assert.equal((await saved(page)).settings.limitPerDay, 15);
  await page.fill(".limit-row input", "");
  assert.equal((await saved(page)).settings.limitPerDay, 15, "빈칸이 되는 순간 제한이 사라졌다");
  await page.click("text=제한 없음");
  assert.equal((await saved(page)).settings.limitPerDay, null);
  await page.close();
});

test("아이 바꾸기: 부모님 화면에 머물고, 고친 내용은 그 아이에게만 저장된다", async () => {
  const state = seed({ settings: { pin: "1234" } });
  state.kids.k2 = JSON.parse(JSON.stringify(state.kids.k));
  state.kids.k2.profile.name = "서아";
  const { page } = await parent(state);
  await page.click('[data-tab="kid"]');
  await page.click(".kid-chip >> text=서아");
  await page.waitForFunction(() => document.querySelector(".kid-chip.on")?.innerText.includes("서아"));
  assert.equal(!!(await page.$(".pin-card")), false, "이미 PIN을 넣었는데 다시 묻는다");
  assert.equal(await page.inputValue(".prof-row input"), "서아", "앞 아이의 이름이 남아 있다");
  await page.fill(".prof-row input", "서아야");
  await page.click(".guard-btn >> text=저장");
  const s = await saved(page);
  assert.equal(s.activeKid, "k2");
  assert.equal(s.kids.k2.profile.name, "서아야");
  assert.equal(s.kids.k.profile.name, "지안");
  // 나가면 다시 잠긴다
  await page.click(".guard-screen .back-btn");
  await page.click(".tab >> text=부모님");
  await page.waitForSelector(".pin-card");
  await page.close();
});

test("홈: '내 정보 고치기'는 PIN 뒤의 아이 정보로 가고, 마이크는 말하기로 간다", async () => {
  const { page } = await openApp(browser, seed({ settings: { pin: "1234" } }));
  assert.equal(!!(await page.$(".fx-cplus")), false, "꺼진 기능(그림 만들기)의 단추는 없다");
  await page.click(".fx-cmic");
  await page.waitForSelector(".voice-mode", { timeout: 8000 });
  await page.reload({ waitUntil: "networkidle" });
  await page.click(".splash-primary");
  await page.click(".fx-ava");
  // 꼬리표가 메뉴 밖으로 나가지 않는다
  assert.equal(await page.evaluate(() => { const m = document.querySelector(".hd-menu").getBoundingClientRect(); return [...document.querySelectorAll(".hd-menu-tag")].every((t) => t.getBoundingClientRect().right <= m.right - 4); }), true);
  await page.click("text=내 정보 고치기");
  await pinKeys(page, "1234");
  await page.waitForSelector(".guard-screen .prof-row", { timeout: 8000 });
  await page.close();
});

test("이름: 같은 곳은 어디서나 같은 이름으로 부른다", async () => {
  const { page } = await openApp(browser, seed({ settings: { pin: "1234" } }));
  await page.click(".fx-ava");
  await page.click("text=대화 기록");
  await page.waitForSelector(".journal");
  assert.match(await page.innerText(".jhd-title"), /지안의 대화 기록/);
  await page.click(".jhd-back");
  await page.click(".tab >> text=꾸미기");
  await page.waitForSelector(".space-title");
  assert.equal(await page.innerText(".space-title"), "꾸미기");
  await page.click(".tab >> text=부모님");
  await pinKeys(page, "1234");
  await page.waitForSelector(".guard-screen");
  let all = "";
  for (const t of ["today", "missions", "kid", "settings"]) {
    await page.click(`[data-tab="${t}"]`);
    all += await page.innerText(".guard-screen");
  }
  assert.doesNotMatch(all, /콜렉션|저널|부모 존|온보딩|커스텀|게이트|푸시|비밀번호/);
  await page.close();
});
