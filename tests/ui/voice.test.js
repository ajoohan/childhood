// 음성 모드: 실제 브라우저처럼 움직이는 가짜 읽기 도구로, 어떤 순서로 눌러도 마이크가 잠긴 채 남지 않는지 본다.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, launchBrowser, openApp } from "./helpers.js";

let server, browser;
before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.kill(); });

// 크롬처럼: 순서대로 읽고, cancel()하면 지금 것만 onerror가 오고 기다리던 것은 신호 없이 사라진다.
// iphone: 화면을 누른 순간에 한 번 말하기 전에는 speak()를 신호 없이 버린다. silent: 언제나 버린다.
const fakeSpeech = (page, { iphone = false, silent = false } = {}) =>
  page.addInitScript(({ iphone, silent }) => {
    class SR {
      start() { window.__sr = this; }
      stop() {
        // stop()은 말하다 만 것까지 결과로 보낸다
        if (window.__half) this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: window.__half }], { isFinal: true })] });
        this.onend?.();
      }
      abort() { this.onend?.(); }
    }
    window.SpeechRecognition = window.webkitSpeechRecognition = SR;
    let queue = [], cur = null, timer, unlocked = !iphone, tapping = false;
    window.__read = [];
    addEventListener("click", () => { tapping = true; setTimeout(() => (tapping = false), 0); }, true);
    const next = () => {
      if (cur || !queue.length) return;
      cur = queue.shift();
      if (cur.text.trim()) window.__read.push(cur.text.trim());
      cur.onstart?.({});
      timer = setTimeout(() => { const u = cur; cur = null; u.onend?.({}); next(); }, 500);
    };
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speak(u) {
          if (silent) return;
          if (!unlocked) { if (!tapping) return; unlocked = true; }
          queue.push(u);
          setTimeout(next, 0);
        },
        cancel() {
          queue = [];
          clearTimeout(timer);
          const u = cur;
          cur = null;
          if (u) setTimeout(() => u.onerror?.({ error: "interrupted" }), 0);
        },
        get speaking() { return !!cur; },
        getVoices: () => [],
      },
    });
    window.__say = (t) => {
      window.__sr.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] });
      window.__sr.onend();
    };
  }, { iphone, silent });

const REPLY = "안녕! 공룡은 아주 컸어. 이빨도 컸지. 정말 신기하지? 너는 어때?";
const sse = (t) => `data: ${JSON.stringify({ text: t })}\n\ndata: [DONE]\n\n`;
async function openVoice(opts = {}, reply = REPLY, viewport) {
  const calls = [];
  let release;
  const gate = new Promise((r) => (release = r));
  const { page } = await openApp(browser, undefined, {
    beforeLoad: async (p) => {
      if (viewport) await p.setViewportSize(viewport);
      await fakeSpeech(p, opts);
      await p.route("**/api/chat", async (r) => {
        calls.push(r.request().postDataJSON().messages.at(-1).content);
        if (opts.hold) await gate;
        await r.fulfill({ status: 200, contentType: "text/event-stream", body: sse(reply) }).catch(() => {});
      });
    },
  });
  await page.click(".tab.speak");
  return { page, calls, release };
}
const say = async (page, t) => {
  await page.click(".call-btn.mic");
  await page.evaluate((x) => window.__say(x), t);
};
const micReady = (page, timeout = 8000) => page.waitForSelector(".call-btn.mic:not([disabled])", { timeout });

test("음성: 아이폰처럼 화면을 누른 뒤에만 읽기를 허락해도 답을 읽어 주고, 다시 말할 수 있다", async () => {
  const { page } = await openVoice({ iphone: true });
  await say(page, "공룡");
  await page.waitForFunction(() => window.__read.length >= 5, null, { timeout: 8000 });
  await micReady(page);
  await page.close();
});

test("음성: 읽기 소리가 아예 나지 않는 기기에서도 마이크가 잠긴 채 남지 않고 글은 보인다", async () => {
  const { page } = await openVoice({ silent: true });
  await say(page, "공룡");
  await page.waitForSelector(".call-btn.mic[disabled]", { timeout: 4000 });
  await micReady(page, 9000);
  assert.match(await page.innerText(".voice-reply"), /너는 어때/);
  await page.close();
});

test("음성: 별이가 말하는 중에 목소리를 바꿔도 다시 말할 수 있다", async () => {
  const { page } = await openVoice();
  await say(page, "공룡");
  await page.waitForSelector(".caption-out", { timeout: 4000 });
  await page.click(".voice-pick");
  await page.click(".voice-opt >> nth=1");
  await page.click("text=완료");
  await micReady(page, 2000);
  await page.close();
});

test("음성: 답을 기다리는 중에 글자 모드로 갔다 와도 '준비됐어요'라고 하지 않고, 한 말을 버리지 않는다", async () => {
  const { page, calls, release } = await openVoice({ hold: true });
  await say(page, "공룡");
  await page.click('[aria-label="글자로 이야기하기"]');
  await page.waitForSelector(".bubble.typing", { timeout: 2000 });
  await page.click('[aria-label="음성으로 전환"]');
  assert.ok(await page.isDisabled(".call-btn.mic"), "답을 받는 중인데 말할 수 있다고 한다");
  release();
  await micReady(page);
  assert.deepEqual(calls, ["공룡"]);
  await page.close();
});

test("음성: 듣는 중에 글자 모드로 바꾸면 말하다 만 것을 보내지 않는다", async () => {
  const { page, calls } = await openVoice();
  await page.evaluate(() => (window.__half = "음 그게"));
  await page.click(".call-btn.mic");
  await page.click('[aria-label="글자로 이야기하기"]');
  await page.waitForTimeout(500);
  assert.deepEqual(calls, []);
  await page.close();
});

test("음성: 마이크가 막혔거나 음성 인식이 없는 기기면 이유와 글자 모드를 알려 준다", async () => {
  const { page } = await openVoice();
  await page.click(".call-btn.mic");
  await page.evaluate(() => { window.__sr.onerror({ error: "not-allowed" }); window.__sr.onend(); });
  assert.match(await page.innerText(".voice-reply"), /마이크를 쓸 수 없어요/);
  await page.close();

  const { page: b } = await openApp(browser, undefined, {
    beforeLoad: (p) => p.addInitScript(() => {
      delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
      window.SpeechRecognition = window.webkitSpeechRecognition = undefined;
    }),
  });
  await b.click(".tab.speak");
  await b.click(".call-btn.mic");
  assert.match(await b.innerText(".voice-reply"), /말로 이야기할 수 없어요/);
  assert.equal(!!(await b.$(".voice-said")), false, "안내를 아이가 한 말처럼 보여 준다");
  await b.close();
});

test("음성: 긴 답도 작은 휴대폰에서 잘리지 않고, 읽는 곳이 보이며, 단추를 가리지 않는다", async () => {
  const long = "공룡은 아주아주 오래전에 살았던 커다란 동물이야. ".repeat(12);
  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 740 }]) {
    const { page } = await openVoice({}, long, viewport);
    await say(page, "공룡");
    await page.waitForFunction(() => window.__read.length >= 9, null, { timeout: 10000 });
    await page.waitForTimeout(100);
    const m = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const stage = box(".voice-stage"), at = document.querySelector(".cap-rest").getClientRects()[0];
      return { overBar: stage.bottom - box(".call-bar").top, underTop: box(".voice-top").bottom - stage.top, at: at.top - stage.top, room: stage.bottom - at.bottom };
    });
    const where = `${viewport.width}x${viewport.height} ${JSON.stringify(m)}`;
    assert.ok(m.overBar <= 1 && m.underTop <= 1, `글이 단추를 가린다 ${where}`);
    assert.ok(m.at >= 0 && m.room >= 0, `읽는 곳이 화면 밖이다 ${where}`);
    await page.close();
  }
});
