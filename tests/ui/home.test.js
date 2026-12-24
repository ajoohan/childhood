import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, launchBrowser, openApp, seed, BASE } from "./helpers.js";

let server, browser;
before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.kill(); });

test("홈: 시안의 주요 요소가 모두 그려진다", async () => {
  const { page, errors } = await openApp(browser);
  const has = async (sel) => (await page.$(sel)) !== null;

  assert.ok(await has(".fx-hd"), "헤더");
  assert.ok(!(await has(".fx-premium")), "결제가 없으니 프리미엄 배너도 없다");
  assert.equal((await page.$$(".fx-tile")).length, 2, "큰 타일 2개");
  assert.ok(await has(".fx-composer"), "하단 입력 바");
  assert.ok((await page.$$(".fx-card")).length > 0, "활동 카드");
  assert.ok((await page.$$(".fx-qrow")).length > 0, "바로가기 리스트");

  assert.match(await page.innerText(".fx-hi"), /지안/, "아이 이름이 인사말에 나온다");
  assert.equal((await page.innerText(".fx-star-pill")).trim(), "27", "별 잔액");
  assert.deepEqual(errors, [], "콘솔 오류 없음");
  await page.close();
});

test("탭: 다섯 개가 순서대로 있고 각 화면이 열린다", async () => {
  const { page, errors } = await openApp(browser);
  const labels = await page.$$eval(".tab-bar .tab", (ts) =>
    ts.map((t) => t.textContent.trim()));
  assert.deepEqual(labels, ["홈", "미션", "말하기", "꾸미기", "부모님"]);

  const screens = [null, ".missions", ".voice-mode", ".colhub"];
  for (let i = 1; i < screens.length; i++) {
    const { page: p } = await openApp(browser);
    await (await p.$$(".tab-bar .tab"))[i].click();
    await p.waitForSelector(screens[i], { timeout: 8000 });
    assert.ok(await p.$(screens[i]), `${labels[i]} 화면`);
    await p.close();
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test("활동 카드를 누르면 채팅 화면이 열린다", async () => {
  const { page, errors } = await openApp(browser);
  await (await page.$$(".fx-card"))[0].click();
  await page.waitForSelector(".chat-screen", { timeout: 8000 });
  assert.ok(await page.$(".cx-hd"), "채팅 헤더");
  assert.ok(await page.$(".cx-composer"), "채팅 입력 바");
  assert.match(await page.innerText(".cx-title"), /별이와 대화/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("홈이 다시 그려져도 카드가 새로 만들어지지 않는다 (탭이 사라지지 않는다)", async () => {
  // 홈 진입 2.6초 뒤 환영 컨페티가 꺼지며 재렌더가 일어난다. 카드가 컴포넌트 안에서
  // 정의돼 있으면 그때 전부 새로 만들어져, 그 순간의 탭이 허공으로 사라진다.
  const { page } = await openApp(browser);
  const card = (await page.$$(".fx-card"))[0];
  await page.waitForSelector(".confetti", { state: "detached", timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(3200); // 컨페티 종료(2.6s) 이후까지
  assert.ok(await card.evaluate((n) => n.isConnected), "재렌더 뒤에도 같은 카드 요소여야 한다");
  await page.close();
});

test("에셋: 홈의 이미지가 실제로 로드된다 (깨진 링크 없음)", async () => {
  const { page } = await openApp(browser);
  const broken = await page.$$eval("img", (imgs) =>
    imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute("src")));
  assert.deepEqual(broken, [], "naturalWidth=0 인 이미지가 없어야 한다");
  await page.close();
});

test("OG 이미지와 메타 태그가 제공된다", async () => {
  const r = await fetch(BASE + "/og.png");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /image\/png/);
  const html = await (await fetch(BASE + "/")).text();
  for (const tag of ["og:title", "og:image", "og:url", "twitter:card"]) {
    assert.ok(html.includes(tag), `${tag} 누락`);
  }
});

// 이야기 타일을 눌러 나오는 활동 제목들
async function storyActivities(profile) {
  const { page } = await openApp(browser, seed({ profile }));
  await (await page.$$(".fx-tile"))[0].click();
  await page.waitForSelector(".act-card", { timeout: 8000 });
  const titles = await page.$$eval(".act-card", (els) => els.map((e) => e.innerText));
  await page.close();
  return titles.join("|");
}

test("연령: 7~9세는 아동용 활동(이야기 만들기)을 볼 수 있고, 6세 이하는 못 본다", async () => {
  const Y = new Date().getFullYear();
  const at = (age) => ({ age, birthYear: Y - age, birthMonth: 1 });
  assert.match(await storyActivities(at(8)), /이야기 만들기/, "8세에게 열려 있어야 한다");
  assert.doesNotMatch(await storyActivities(at(5)), /이야기 만들기/, "5세에게는 닫혀 있어야 한다");
});

test("프로필 메뉴의 모든 항목이 눌린다 (아래의 배너·타일에 가려지지 않는다)", async () => {
  const { page } = await openApp(browser);
  await page.click(".fx-ava");
  await page.waitForSelector(".hd-menu-item", { timeout: 8000 });
  // 각 항목의 한가운데를 실제로 누르게 될 요소가 그 항목 자신이어야 한다
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll(".hd-menu-item")]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return el.contains(top) ? null : `${el.innerText.trim().split("\n")[0]} → ${top?.className}`;
      })
      .filter(Boolean)
  );
  assert.deepEqual(covered, [], "가려진 메뉴 항목이 있다");
  await page.close();
});

test("활동 목록: 카드마다 활동 이미지가 실제로 로드된다 (이모지로 떨어지지 않는다)", async () => {
  const { page } = await openApp(browser);
  await (await page.$$(".fx-tile"))[0].click();
  await page.waitForSelector(".act-card", { timeout: 8000 });
  await page.waitForFunction(
    () => [...document.querySelectorAll(".act-card .act-img")].length > 0 &&
          [...document.querySelectorAll(".act-card .act-img")].every((i) => i.complete && i.naturalWidth > 0),
    null, { timeout: 8000 }
  );
  const cards = await page.$$eval(".act-card", (els) => els.length);
  const imgs = await page.$$eval(".act-card .act-img", (els) => els.length);
  assert.equal(imgs, cards, "모든 카드에 이미지가 있어야 한다");
  await page.close();
});

test("상태 확인: /api/health 는 키가 설정됐는지만 알려 주고 값은 노출하지 않는다", async () => {
  const r = await fetch(BASE + "/api/health");
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.equal(typeof j.chat, "boolean");
  assert.deepEqual(Object.keys(j).sort(), ["alerts", "chat", "lastError", "ok", "startedAt"], "다른 정보를 내보내면 안 된다");
  assert.ok(!Number.isNaN(Date.parse(j.startedAt)), "시작 시각은 날짜여야 한다");
  assert.ok(j.lastError === null || (typeof j.lastError.kind === "string" && !("message" in j.lastError)), "오류 메시지 본문은 내보내지 않는다");
});
