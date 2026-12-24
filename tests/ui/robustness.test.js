// 2026-11-25 전수 점검에서 고친 것들: 채팅 화면 멈춤, 말하기 화면(소리·마이크·깨어나는 중), 꾸미기 축하,
// 두 번째 창의 하루 제한 우회, PIN 재설정 경고, 새 아이 추가 취소, 기록 지우기, 그림 만들기 안전 알림.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, launchBrowser, openApp, seed, pinKeys, BASE } from "./helpers.js";

let server, browser;
before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.kill(); });

const sseBody = (text) => `data: ${JSON.stringify({ text })}\n\ndata: [DONE]\n\n`;
const replyWith = (page, text) =>
  page.route("**/api/chat", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: sseBody(text) }));

test("채팅: 별이 그림이 안 불러와져도, 기록이 40개를 넘어 밀릴 때 앱이 멈추지 않는다", async () => {
  const hist = [];
  for (let i = 0; i < 40; i++)
    hist.push(i % 2 === 0 ? { role: "user", content: "질문 " + i, t: new Date().toISOString() } : { role: "assistant", content: "답 " + i });
  const state = seed();
  state.kids.k.histories = { learn_ask: hist };
  const { page, errors } = await openApp(browser, state, {
    beforeLoad: async (p) => {
      await p.route("**/img/chat-ai.webp", (r) => r.fulfill({ status: 404, body: "" }));
      await replyWith(p, "새 답");
    },
  });
  await page.click(".fx-cai");
  await page.waitForSelector(".chat-screen", { timeout: 8000 });
  await page.waitForTimeout(500);
  for (const t of ["또 질문", "하나 더"]) {
    await page.fill(".cx-composer input", t);
    await page.press(".cx-composer input", "Enter");
    await page.waitForFunction(() => !document.querySelector(".bubble.typing"), null, { timeout: 8000 });
    await page.waitForTimeout(300);
  }
  assert.ok(await page.$(".chat-screen"), "채팅 화면이 오류 화면으로 바뀌었다");
  assert.equal(errors.filter((e) => /removeChild|NotFoundError/.test(e)).length, 0, errors.join("\n"));
  await page.close();
});

test("꾸미기: 완성 연출 중 다른 테마 탭을 눌러도 축하 화면은 방금 완성한 테마를 보여 준다", async () => {
  const state = seed();
  state.kids.k.decor = { theme: "room", placed: { room: { bed: 0, lamp: 0, plant: 0, toy: 0, window: 0 } }, completed: [] };
  const { page } = await openApp(browser, state);
  await page.click(".tab:nth-child(4)");
  await page.waitForSelector(".place-scene-wrap", { timeout: 8000 });
  await (await page.$$(".place-scene-wrap"))[0].click();
  await page.waitForSelector(".decor-finish", { timeout: 8000 });
  await page.click(".decor-finish");
  await page.waitForTimeout(200);
  await (await page.$$(".decor-tab"))[1].click(); // 연출(1.1초) 사이에 열린 다음 테마
  await page.waitForSelector(".celebrate", { timeout: 4000 });
  const text = await page.innerText(".celebrate");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).kids.k);
  assert.deepEqual(saved.decor.completed, ["room"]);
  assert.match(text, /방/, text);
  assert.doesNotMatch(text, /우주선/, "다른 테마로 축하했다");
  assert.match(text, new RegExp(`별 ${27 - saved.rewards.balance}개`), "실제로 쓴 별 수와 다르다");
  const objs = await page.$$eval(".celebrate-scene .scene-obj", (els) => els.map((e) => e.textContent.trim()));
  assert.ok(objs.length > 0 && objs.every(Boolean), `완성한 방의 물건이 비어 있다: ${JSON.stringify(objs)}`);
  await page.close();
});

// 말하기 화면: 브라우저 음성 인식·읽어 주기를 가짜로 바꾼다
async function fakeSpeech(p) {
  await p.addInitScript(() => {
    class FakeSR { start() { window.__sr = this; } stop() { this.onend && this.onend(); } abort() {} }
    window.webkitSpeechRecognition = FakeSR;
    window.SpeechRecognition = FakeSR;
    window.__spoken = [];
    const synth = { speak: (u) => u.text.trim() && window.__spoken.push(u.text), cancel: () => {}, speaking: false, getVoices: () => [] };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    window.__say = (t) => window.__sr.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] });
  });
}

test("말하기: 답을 기다리는 사이 소리를 끄면 답을 읽어 주지 않는다", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const { page } = await openApp(browser, seed(), {
    beforeLoad: async (p) => {
      await fakeSpeech(p);
      await p.route("**/api/chat", async (r) => {
        await gate;
        await r.fulfill({ status: 200, contentType: "text/event-stream", body: sseBody("답이에요") }).catch(() => {});
      });
    },
  });
  await page.click(".tab.speak");
  await page.waitForSelector(".call-btn.mic", { timeout: 8000 });
  await page.click(".call-btn.mic");
  await page.evaluate(() => window.__say("공룡 얘기 해줘"));
  await page.waitForTimeout(300);
  await page.click('[aria-label="소리 끄기"]');
  release();
  await page.waitForFunction(() => document.body.innerText.includes("답이에요"), null, { timeout: 8000 });
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => window.__spoken), [], "소리를 껐는데 읽었다");
  await page.close();
});

test("말하기: 서버가 깨어나는 중(활동 목록 없음)에는 그렇다고 보여 주고 마이크를 막으며, 글로 보내도 알려 준다", async () => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  await page.addInitScript((s) => localStorage.setItem("banjjaktalk_v2", JSON.stringify(s)), seed());
  await fakeSpeech(page);
  await page.route("**/api/activities", () => {}); // 대답하지 않는다(깨어나는 중)
  await page.goto(BASE + "/");
  const start = await page.waitForSelector(".splash-primary", { timeout: 8000 }).catch(() => null);
  if (start) await start.click();
  await page.waitForSelector(".kids-home", { timeout: 10000 });
  await page.click(".tab.speak");
  await page.waitForSelector(".call-btn.mic", { timeout: 8000 });
  assert.match(await page.innerText(".voice-status"), /깨어나는 중/, "준비되지 않았는데 '준비됐어요'라고 했다");
  assert.equal(await page.isDisabled(".call-btn.mic"), true, "깨어나는 중에는 마이크를 막는다");
  // 글자 모드로 보내도 조용히 버리지 않는다
  await page.click('[aria-label="글자로 이야기하기"]');
  await page.fill(".composer input", "안녕 별이야");
  await page.click('[aria-label="보내기"]');
  await page.waitForFunction(() => document.body.innerText.includes("아직 깨어나는 중"), null, { timeout: 4000 });
  assert.equal(await page.inputValue(".composer input"), "안녕 별이야", "보내지 못한 글은 지우지 않는다");
  await page.close();
});

test("말하기: 녹음 중에 글자 모드로 바꾸면 마이크가 꺼진다", async () => {
  const ctx = await browser.newContext({ viewport: { width: 402, height: 874 } });
  const page = await ctx.newPage();
  await page.addInitScript((s) => {
    if (!localStorage.getItem("banjjaktalk_v2")) localStorage.setItem("banjjaktalk_v2", JSON.stringify(s));
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    // 가짜 마이크: 트랙 상태만 흉내 낸다
    window.__tracks = [];
    navigator.mediaDevices.getUserMedia = async () => {
      const t = { readyState: "live", stop() { this.readyState = "ended"; } };
      window.__tracks.push(t);
      return { getTracks: () => [t] };
    };
    window.MediaRecorder = class {
      constructor() { this.state = "inactive"; this.mimeType = "audio/webm"; }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; setTimeout(() => this.onstop && this.onstop(), 0); }
    };
  }, seed());
  // 서버 받아쓰기가 켜진 경우(꺼져 있으면 녹음을 시작하지 않는다)
  await page.route("**/api/activities", async (r) => {
    const res = await r.fetch();
    const j = await res.json();
    await r.fulfill({ response: res, json: { ...j, features: { ...j.features, stt: true } } });
  });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  const start = await page.$(".splash-primary");
  if (start) await start.click();
  await page.waitForSelector(".kids-home", { timeout: 10000 });
  let transcribes = 0;
  await page.route("**/api/transcribe", (r) => { transcribes++; r.fulfill({ status: 200, contentType: "application/json", body: '{"text":"버린 녹음"}' }); });
  await page.click(".tab.speak");
  await page.waitForSelector('[aria-label="녹음해서 말하기"]', { timeout: 8000 });
  await page.click('[aria-label="녹음해서 말하기"]');
  await page.waitForFunction(() => window.__tracks.length === 1 && window.__tracks[0].readyState === "live", null, { timeout: 4000 });
  await page.click('[aria-label="글자로 이야기하기"]');
  await page.waitForFunction(() => window.__tracks[0].readyState === "ended", null, { timeout: 4000 });
  await page.waitForTimeout(300);
  assert.equal(transcribes, 0, "모드를 바꿔 버린 녹음을 받아쓰기로 보냈다");
  await ctx.close();
});

test("두 번째 창: 다른 창에서 하루 제한을 다 쓰면 이 창도 새로 읽어 더 보내지 못한다", async () => {
  const ctx = await browser.newContext({ viewport: { width: 402, height: 874 } });
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem("banjjaktalk_v2")) localStorage.setItem("banjjaktalk_v2", JSON.stringify(s));
  }, seed({ settings: { limitPerDay: 2 } }));
  await ctx.route("**/api/chat", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: sseBody("응!") }));
  const open = async (p) => {
    const st = await p.$(".splash-primary");
    if (st) await st.click();
    await p.waitForSelector(".kids-home", { timeout: 10000 });
    await p.click(".fx-cai");
    await p.waitForSelector(".chat-screen", { timeout: 8000 });
  };
  const a = await ctx.newPage();
  await a.goto(BASE + "/", { waitUntil: "networkidle" });
  await open(a);
  const b = await ctx.newPage();
  let bLoads = 0;
  b.on("load", () => bLoads++);
  await b.goto(BASE + "/", { waitUntil: "networkidle" });
  await open(b);

  const send = async (p, t) => {
    await p.fill(".cx-composer input", t);
    await p.press(".cx-composer input", "Enter");
    await p.waitForTimeout(700);
  };
  let aLoads = 0;
  a.on("load", () => aLoads++);
  await send(a, "하나");
  await send(a, "둘");
  await a.waitForFunction(() => !document.querySelector(".bubble.typing"), null, { timeout: 8000 });
  // A가 저장할 때마다 B는 새로 읽는다(아이 말·답이 따로 저장되면 여러 번). 더 이상 새로 읽지 않을 때까지 기다린다.
  let last = -1;
  for (let i = 0; i < 40 && bLoads !== last; i++) {
    last = bLoads;
    await b.waitForTimeout(800);
  }
  assert.ok(bLoads >= 2, `B가 새로 읽지 않았다 (load ${bLoads}번)`);
  assert.equal(aLoads, 0, "새로 읽은 B가 무언가를 저장해서, 채팅 중인 A가 새로고침됐다");
  await b.waitForLoadState("networkidle");
  await open(b);
  await send(b, "셋");
  assert.match(await b.innerText(".chat"), /오늘은 이야기를 2번/, "다른 창에서 제한을 다 썼는데 더 보낼 수 있다");
  const saved = await b.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).kids.k.rewards.msgsToday);
  assert.equal(saved, 2);
  await ctx.close();
});

// 화면에 나온 "a×b+c" 문제의 답
async function solveChallenge(page) {
  const [, a, b, c] = (await page.innerText(".gate-q")).match(/(\d+)\s*[×x*]\s*(\d+)\s*\+\s*(\d+)/);
  return String(Number(a) * Number(b) + Number(c));
}

test("PIN 재설정 경고: 계산 문제로 연 그 자리에서는 설정으로 PIN을 바꾸거나 풀어도 경고가 남는다", async () => {
  const { page } = await openApp(browser, seed({ settings: { pin: "1234" } }));
  await page.click(".tab >> text=부모");
  await page.waitForSelector(".pin-card", { timeout: 8000 });
  await page.click("text=PIN을 잊으셨나요?");
  await page.waitForSelector(".gate-q", { timeout: 8000 });
  await page.fill(".pin-forgot-input", await solveChallenge(page));
  await page.click("#gateOk");
  await pinKeys(page, "7777");
  await pinKeys(page, "7777");
  await page.waitForSelector(".pin-alert", { timeout: 8000 });

  await page.click('[data-tab="settings"]');
  await page.click("text=PIN 바꾸기");
  const boxes = await page.$$(".set-pin-edit input");
  await boxes[0].fill("2468");
  await boxes[1].fill("2468");
  await page.click(".set-pin-edit >> text=저장");
  // 잠금 해제도 막는다: 풀고 나서 PIN 없는 상태에서 다시 정하는 식으로 경고를 지울 수 있었다
  await page.click("text=잠금 해제");
  await page.waitForFunction(() => document.body.innerText.includes("잠금을 해제할 수 없어요"), null, { timeout: 4000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).settings);
  assert.ok(saved.pinResetAt, "계산 문제로 연 사람이 경고를 지웠다");
  assert.equal(saved.pin, "2468", "계산 문제로 연 자리에서 잠금이 풀렸다");
  await page.click('[data-tab="today"]');
  await page.waitForSelector(".pin-alert", { timeout: 8000 });
  await page.close();
});

test("새 아이 추가를 취소하면 추가를 시작한 아이(먼저 만든 아이가 아니어도)로 돌아간다", async () => {
  const state = seed({ settings: { pin: "1234" } });
  state.kids.k2 = JSON.parse(JSON.stringify(state.kids.k));
  state.kids.k2.profile.name = "서아";
  state.activeKid = "k2"; // 두 번째로 만든 아이가 지금 아이
  const { page } = await openApp(browser, state);
  await page.click(".fx-ava");
  await page.click("text=다른 아이로 바꾸기");
  await page.waitForSelector(".kid-item.add", { timeout: 8000 });
  await page.click(".kid-item.add");
  await pinKeys(page, "1234");
  await page.waitForSelector(".ob", { timeout: 8000 });
  // 새로고침해도 돌아갈 아이를 기억한다
  await page.reload({ waitUntil: "networkidle" });
  const start = await page.$(".splash-primary");
  if (start) await start.click();
  await page.waitForSelector(".ob", { timeout: 8000 });
  await page.click(".ob-back");
  await page.waitForSelector(".kids-home", { timeout: 10000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")));
  assert.equal(saved.activeKid, "k2", "추가를 시작한 아이가 아닌 다른 아이로 돌아갔다");
  assert.deepEqual(Object.keys(saved.kids).sort(), ["k", "k2"], "빈 프로필이 남았다");
  await page.close();
});

test("이 아이의 기록 지우기는 하루 대화 횟수 제한(모든 아이 공통)을 풀지 않는다", async () => {
  const { page } = await openApp(browser, seed({ settings: { pin: "1234", limitPerDay: 10 } }));
  await page.click(".tab >> text=부모");
  await pinKeys(page, "1234");
  await page.waitForSelector(".guard-screen", { timeout: 8000 });
  await page.click('[data-tab="settings"]');
  let asked = "";
  page.once("dialog", (d) => { asked = d.message(); d.accept(); });
  await page.click("text=이 아이의 기록 지우기");
  await page.waitForTimeout(300);
  assert.doesNotMatch(asked, /제한을 지울까요/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).settings);
  assert.equal(saved.limitPerDay, 10);
  await page.close();
});

test("그림 만들기: 서버가 안전 신호를 주면 부모 화면 안전 알림에 남는다", async () => {
  const { page } = await openApp(browser, seed(), {
    beforeLoad: async (p) => {
      await p.route("**/api/activities", async (route) => {
        const res = await route.fetch();
        const json = await res.json();
        json.features = { ...(json.features || {}), image: true };
        await route.fulfill({ response: res, json });
      });
      await p.route("**/api/image", (r) =>
        r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ safety: "distress", error: "그건 그릴 수 없어." }) })
      );
    },
  });
  await page.click('[aria-label="프로필 메뉴"]');
  await page.click(".hd-menu-label >> text=그림 만들기");
  await page.waitForSelector(".imgmaker input", { timeout: 8000 });
  await page.fill(".imgmaker input", "슬픈 그림");
  await page.press(".imgmaker input", "Enter");
  await page.waitForFunction(() => document.body.innerText.includes("그릴 수 없어"), null, { timeout: 8000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).kids.k.safety);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].category, "distress");
  await page.close();
});

test("PIN 재설정 경고: PIN이 없는 상태에서 새로 정해도 남아 있던 경고는 지워지지 않는다", async () => {
  const { page } = await openApp(browser, seed({ settings: { pin: null, pinResetAt: "2026-11-20T00:00:00Z" } }));
  await page.click(".tab >> text=부모");
  await page.waitForSelector(".pin-card", { timeout: 8000 });
  await pinKeys(page, "5555");
  await pinKeys(page, "5555");
  await page.waitForSelector(".guard-screen", { timeout: 8000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).settings);
  assert.equal(saved.pin, "5555");
  assert.equal(saved.pinResetAt, "2026-11-20T00:00:00Z");
  await page.close();
});

test("부모 화면: 아이 이름을 비우고 저장할 수 없다", async () => {
  const { page } = await openApp(browser, seed({ settings: { pin: "1234" } }));
  await page.click(".tab >> text=부모");
  await pinKeys(page, "1234");
  await page.waitForSelector(".guard-screen", { timeout: 8000 });
  await page.click('[data-tab="kid"]');
  await page.fill('.prof-row input[placeholder="아이 이름"]', "   ");
  await page.click(".guard-btn >> text=저장");
  await page.waitForFunction(() => document.body.innerText.includes("이름을 입력해 주세요"), null, { timeout: 4000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).kids.k.profile.name);
  assert.equal(saved, "지안");
  await page.close();
});

test("말하기: 깨우기를 끝내 실패하면 '깨어나는 중'에 멈추지 않고 다시 시도를 보여 준다", async () => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  await page.clock.install();
  await page.addInitScript((s) => localStorage.setItem("banjjaktalk_v2", JSON.stringify(s)), seed());
  let fail = true;
  await page.route("**/api/activities", (route) => (fail ? route.fulfill({ status: 503, body: "" }) : route.continue()));
  await page.goto(BASE + "/");
  const st = await page.waitForSelector(".splash-primary", { timeout: 8000 }).catch(() => null);
  if (st) await st.click();
  await page.waitForSelector(".kids-home", { timeout: 10000 });
  await page.click(".tab.speak");
  await page.waitForSelector(".voice-status", { timeout: 8000 });
  for (let i = 0; i < 8 && !(await page.$(".voice-retry")); i++) {
    await page.clock.runFor(16_000);
    await page.waitForTimeout(150);
  }
  assert.match(await page.innerText(".voice-status"), /연결이 잘 안 돼요/);
  fail = false;
  await page.click(".voice-retry");
  await page.waitForFunction(() => !document.querySelector(".voice-retry") && !/깨어나는|연결이/.test(document.querySelector(".voice-status").innerText), null, { timeout: 8000 });
  await page.close();
});

// /api/chat 답을 조각씩 흘려보내는 가짜 (page.route로는 나눠 보낼 수 없다)
const streamingChat = (p) =>
  p.addInitScript(() => {
    const real = window.fetch;
    window.__chats = 0;
    window.fetch = (url, init) => {
      if (!String(url).includes("/api/chat")) return real(url, init);
      window.__chats += 1;
      const enc = new TextEncoder();
      const body = new ReadableStream({
        start(c) {
          window.__push = (text) => c.enqueue(enc.encode(`data: ${JSON.stringify({ text })}\n\n`));
          window.__end = () => { c.enqueue(enc.encode("data: [DONE]\n\n")); c.close(); };
        },
      });
      return Promise.resolve(new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
    };
  });

test("말하기: 답을 다 받기 전에 첫 문장부터 읽고, 소리를 끄면 나머지는 읽지 않지만 답은 끝까지 받는다", async () => {
  const { page } = await openApp(browser, seed(), {
    beforeLoad: async (p) => { await fakeSpeech(p); await streamingChat(p); },
  });
  await page.click(".tab.speak");
  await page.waitForSelector(".call-btn.mic", { timeout: 8000 });
  await page.click(".call-btn.mic");
  await page.evaluate(() => { window.__say("공룡 얘기 해줘"); window.__sr.onend(); });
  await page.waitForFunction(() => window.__chats === 1, null, { timeout: 4000 });
  await page.evaluate(() => window.__push("공룡은 아주 컸어! 그리고"));
  await page.waitForFunction(() => window.__spoken.length === 1, null, { timeout: 4000 });
  assert.equal((await page.evaluate(() => window.__spoken[0])).trim(), "공룡은 아주 컸어!", "답을 다 기다렸다가 읽는다");
  assert.match(await page.innerText(".voice-status"), /이야기하는 중/);

  await page.click('[aria-label="소리 끄기"]');
  assert.equal(await page.isDisabled(".call-btn.mic"), true, "답을 받는 중에 또 말하면 요청이 겹친다");
  await page.evaluate(() => { window.__push(" 풀도 먹었어. 끝!"); window.__end(); });
  await page.waitForFunction(() => /준비됐어요/.test(document.querySelector(".voice-status").innerText), null, { timeout: 4000 });
  assert.equal(await page.evaluate(() => window.__spoken.length), 1, "소리를 껐는데 더 읽었다");
  const h = await page.evaluate(() => JSON.parse(localStorage.getItem("banjjaktalk_v2")).kids.k.histories.learn_ask);
  assert.equal(h.at(-1).content, "공룡은 아주 컸어! 그리고 풀도 먹었어. 끝!");

  // 다음 말을 할 수 있다
  await page.click(".call-btn.mic");
  await page.evaluate(() => window.__say("또 해줘"));
  await page.waitForFunction(() => window.__chats === 2, null, { timeout: 4000 });
  await page.close();
});

test("첫 말로 얻은 배지는 그 말과 같은 저장에 담긴다 (따로 저장하면 다른 창이 먼저 계산해 저장하고, 채팅 중인 창이 새로고침된다)", async () => {
  const { page } = await openApp(browser, seed(), {
    beforeLoad: async (p) => {
      await replyWith(p, "응!");
      await p.addInitScript(() => {
        window.__writes = [];
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === "banjjaktalk_v2") window.__writes.push(v);
          return set.call(this, k, v);
        };
      });
    },
  });
  await page.click(".fx-cai");
  await page.fill(".cx-composer input", "안녕");
  await page.press(".cx-composer input", "Enter");
  await page.waitForSelector("text=응!", { timeout: 8000 });
  const first = await page.evaluate(() => window.__writes.map((w) => JSON.parse(w).kids.k).find((k) => k.histories.learn_ask?.length));
  assert.ok(first.badges.includes("talk"), `첫 말을 저장할 때 배지가 빠졌다: ${first.badges}`);
  await page.close();
});
