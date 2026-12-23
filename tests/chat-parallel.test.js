// /api/chat: 안전 분류와 답 만들기를 동시에 한다. 가짜 Anthropic 서버로 순서와 내용을 확인한다.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { spawn } from "node:child_process";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });

// 시험마다 바꾸는 가짜의 행동
let fake;
const slack = []; // 받은 Slack 알림
const images = []; // 그림 만들기 요청
const reset = () => {
  fake = { category: "safe", classifyMs: 300, classifyFail: false, drafts: ["초안 첫 문장. ", "초안 둘째."], chatStatus: 200, log: [], chats: [], counts: [], countStatus: 200, count: { allowed: true, limit: null, used: 1 } };
};
const upstream = http.createServer(async (req, res) => {
  let raw = "";
  for await (const c of req) raw += c;
  const body = JSON.parse(raw);
  if (req.url === "/images") {
    images.push(body.prompt);
    return res.end(JSON.stringify({ data: [{ url: "https://img.test/a.png" }] }));
  }
  if (req.url.startsWith("/services/")) {
    slack.push(body.text);
    return res.end("ok");
  }
  if (req.url === "/rest/v1/rpc/count_message") {
    fake.counts.push({ kid: body.kid, auth: req.headers.authorization, key: req.headers.apikey });
    res.writeHead(fake.countStatus, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(fake.count));
  }
  if (!body.stream) {
    fake.log.push("분류 시작");
    await wait(fake.classifyMs);
    fake.log.push("분류 끝");
    if (fake.classifyFail) { res.writeHead(400, { "Content-Type": "application/json" }); return res.end('{"type":"error","error":{"type":"invalid_request_error","message":"x"}}'); }
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: body.model, content: [{ type: "text", text: JSON.stringify({ category: fake.category }) }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }));
  }
  const n = fake.chats.length;
  const chat = { body, closedEarly: false };
  fake.chats.push(chat);
  fake.log.push(`답 ${n + 1} 시작`);
  if (fake.chatStatus !== 200) { res.writeHead(fake.chatStatus, { "Content-Type": "application/json" }); return res.end('{"type":"error","error":{"type":"invalid_request_error","message":"x"}}'); }
  res.on("close", () => { if (!res.writableEnded) chat.closedEarly = true; });
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev("message_start", { message: { id: "m", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  const texts = n === 0 ? fake.drafts : ["다정한 안내 답."];
  for (const text of texts) ev("content_block_delta", { index: 0, delta: { type: "text_delta", text } });
  if (n === 0 && fake.category !== "safe") return; // 초안은 끝나지 않는다 — 서버가 끊어야 한다
  ev("content_block_stop", { index: 0 });
  ev("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } });
  ev("message_stop", {});
  res.end();
});

let proc, base;
before(async () => {
  reset();
  await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
  const port = await freePort();
  base = `http://localhost:${port}`;
  // 계정 서버(https만 받는다)로 가는 요청만 가짜로 돌린다
  const redirect = `const f = globalThis.fetch; globalThis.fetch = (u, o) => f(String(u).replace(/^https:..(testproj.supabase.co|hooks.slack.com)/, "http://127.0.0.1:${upstream.address().port}"), o);`;
  proc = spawn("node", ["--import", `data:text/javascript,${encodeURIComponent(redirect)}`, "server.js"], {
    env: { IMAGE_API_KEY: "img-test", IMAGE_API_URL: `http://127.0.0.1:${upstream.address().port}/images`, SLACK_WEBHOOK_URL: "https://hooks.slack.com/services/T0/B0/xyz", RL_GLOBAL_PER_DAY: "40", SUPABASE_URL: "https://testproj.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test1234567890", PATH: process.env.PATH, PORT: String(port), NODE_ENV: "production", ANTHROPIC_API_KEY: "test-key-not-real", ANTHROPIC_BASE_URL: `http://127.0.0.1:${upstream.address().port}`, NO_PROXY: "*", RL_PER_MIN: "100" },
    stdio: "ignore",
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + "/api/health")).ok) return; } catch {}
    await wait(100);
  }
  throw new Error("서버가 뜨지 않았습니다");
});
after(() => { proc?.kill(); upstream.closeAllConnections(); upstream.close(); });
beforeEach(reset);

async function chat(text = "안녕", { token, kid } = {}) {
  const r = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ activityId: "learn_ask", kid, messages: [{ role: "user", content: text }] }),
  });
  if (r.status !== 200) return { status: r.status, body: await r.json() };
  fake.log.push("아이에게 첫 응답");
  const events = (await r.text()).split("\n\n").filter(Boolean).map((l) => l.slice(6)).filter((d) => d !== "[DONE]").map((d) => JSON.parse(d));
  return { events, text: events.map((e) => e.text || "").join("") };
}

test("안전한 말: 답 만들기는 분류와 함께 시작하고, 아이에게는 분류가 끝난 뒤에만 보낸다", async () => {
  const r = await chat();
  assert.equal(r.text, "초안 첫 문장. 초안 둘째.", "모아 둔 글이 빠지거나 순서가 바뀌었다");
  const at = (s) => fake.log.indexOf(s);
  assert.ok(at("답 1 시작") < at("분류 끝"), `분류를 기다렸다가 답을 시작했다: ${fake.log}`);
  assert.ok(at("아이에게 첫 응답") > at("분류 끝"), `분류가 끝나기 전에 보냈다: ${fake.log}`);
  assert.equal(fake.chats.length, 1);
});

test("위험한 말: 미리 만든 답은 아이에게 한 글자도 가지 않고, 안전 안내를 붙여 다시 만든다", async () => {
  fake.category = "distress";
  const r = await chat("너무 힘들어");
  assert.equal(r.events[0].safety, "distress");
  assert.equal(r.text, "다정한 안내 답.");
  assert.equal(fake.chats.length, 2);
  await wait(200);
  assert.equal(fake.chats[0].closedEarly, true, "버린 답을 끊지 않아 토큰이 계속 든다");
  assert.equal(fake.chats[0].body.messages.at(-1).content, "너무 힘들어");
  const guided = fake.chats[1].body.messages.at(-1).content;
  assert.equal(guided[0].text, "너무 힘들어");
  assert.match(guided[1].text, /안전 시스템 알림/);
});

test("분류가 실패하면(연결 오류) 예전처럼 대화를 이어 간다", async () => {
  fake.classifyFail = true;
  assert.equal((await chat()).text, "초안 첫 문장. 초안 둘째.");
});

test("답 만들기가 실패하면 글이 아니라 오류로 알린다", async () => {
  fake.chatStatus = 400;
  const r = await chat();
  assert.equal(r.text, "");
  assert.ok(r.events.some((e) => e.error));
  assert.equal((await fetch(base + "/api/health")).status, 200);
});

test("계정 횟수: 로그인한 부모의 토큰으로 세고, 부모가 정한 횟수를 넘으면 답을 보내지 않는다", async () => {
  const ok = await chat("안녕", { token: "aa.bb.cc", kid: "k_1" });
  assert.equal(ok.text, "초안 첫 문장. 초안 둘째.");
  assert.deepEqual(fake.counts, [{ kid: "k_1", auth: "Bearer aa.bb.cc", key: "sb_publishable_test1234567890" }]);

  reset();
  fake.count = { allowed: false, limit: 3 };
  fake.category = "distress";
  const no = await chat("힘들어", { token: "aa.bb.cc", kid: "k_1" });
  assert.equal(no.status, 429);
  assert.match(no.body.error, /3번/);
  assert.equal(no.body.safety, "distress", "제한에 걸린 말의 위기 신호가 부모에게 가지 않는다");
  assert.ok(!JSON.stringify(no.body).includes("초안"));
});

test("계정 횟수: 로그인하지 않았으면 계정 서버를 부르지 않고, 토큰이 틀리거나 계정 서버가 고장 나도 대화는 이어진다", async () => {
  await chat();
  await chat("안녕", { token: "not-a-jwt" }).catch(() => {});
  assert.equal(fake.counts.length, 0);
  fake.countStatus = 401;
  fake.count = { message: "JWT expired" };
  assert.equal((await chat("안녕", { token: "aa.bb.cc", kid: "../x" })).text.length > 0, true);
  assert.equal(fake.counts[0].kid, "other", "모양이 틀린 아이 id를 그대로 보냈다");
});

test("그림 만들기도 계정의 하루 횟수로 세고, 넘으면 그리지 않는다", async () => {
  const draw = () => fetch(base + "/api/image", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer aa.bb.cc" },
    body: JSON.stringify({ prompt: "토끼", kid: "k_1" }),
  });
  assert.equal((await (await draw()).json()).url, "https://img.test/a.png");
  assert.equal(fake.counts[0].kid, "k_1");
  fake.count = { allowed: false, limit: 3 };
  const no = await draw();
  assert.equal(no.status, 429);
  assert.match((await no.json()).error, /3번/);
  assert.equal(images.length, 1, "횟수를 넘었는데 그림(유료)을 만들었다");
});

test("운영 알림: 키가 틀리면 바로 알리고, 되풀이하지 않으며, 회복하면 알린다. 아이의 말은 들어가지 않는다", async () => {
  slack.length = 0;
  fake.chatStatus = 401;
  await chat("비밀이야기12345");
  await chat("비밀이야기12345");
  await wait(200);
  assert.equal(slack.length, 1, `같은 문제를 되풀이해 알렸다: ${slack}`);
  assert.match(slack[0], /ANTHROPIC_API_KEY/);
  fake.chatStatus = 200;
  await chat("비밀이야기12345");
  await wait(200);
  assert.equal(slack.length, 2);
  assert.match(slack[1], /다시 잘 돼요/);
  assert.ok(!slack.join().includes("비밀이야기"), "아이의 말이 Slack으로 나갔다");
  const h = await (await fetch(base + "/api/health")).text();
  assert.ok(!h.includes("hooks.slack.com") && h.includes('"alerts":true'));
});

test("운영 알림: 하루 전체 상한의 80%와 100%에서 한 번씩 알린다", async () => {
  slack.length = 0;
  fake.classifyMs = 0;
  for (let i = 0; i < 40; i++) await chat();
  await wait(200);
  assert.deepEqual(slack.map((t) => t.slice(0, 2).trim()), ["⚠️", "⛔"], slack.join("\n"));
  assert.match(slack[0], /40번 중 32번/);
});
