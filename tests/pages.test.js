// 서비스 소개(/about)와 운영 상태(/ops): 지금 상태와 할 일이 맞게 나오고, 사용량은 비밀번호 없이 보이지 않는다.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { aboutPage, normalizeOpsKey, opsAllowed, opsPage, opsVerdict } from "../pages.js";

const T = (n) => new Date(Date.UTC(2026, 11, 24, 0, n)).toISOString();
const err = (where, kind, n) => ({ where, kind, status: null, at: T(n) });

test("운영 상태: 문제마다 한 문장과 할 일을 알려 준다", () => {
  assert.equal(opsVerdict({ chat: false }).level, "bad");
  assert.match(opsVerdict({ chat: false }).todo, /ANTHROPIC_API_KEY/);
  const down = opsVerdict({ chat: true, lastError: err("chat", "bad_request", 5), okAt: { chat: T(1) } });
  assert.equal(down.level, "bad");
  assert.match(down.todo, /Billing/);
  const safety = opsVerdict({ chat: true, lastError: err("safety", "overloaded", 5), okAt: { chat: T(9) } });
  assert.equal(safety.level, "warn", "안전 확인의 문제는 채팅이 된다고 풀린 것이 아니다");
  assert.match(safety.title, /안전 확인/);
  assert.equal(opsVerdict({ chat: true, lastError: err("chat", "other", 5), okAt: { chat: T(9) } }).level, "ok", "뒤에 성공했으면 풀린 문제다");
  assert.equal(opsVerdict({ chat: true, okAt: {} }).level, "warn", "한 번도 답하지 않았으면 된다고 말하지 않는다");
  assert.match(opsVerdict({ chat: true, okAt: { chat: T(1) }, used: 300, cap: 300 }).title, /다 썼어요/);
});

test("운영 상태: 비밀번호 없이는 사용량이 화면에 없다", () => {
  const base = { chat: true, startedAt: T(0), lastError: null, okAt: { chat: T(1) }, on: {}, locked: true };
  assert.doesNotMatch(opsPage({ ...base, used: 123, cap: 300, answered: 77 }), /123|77번/);
  const open = opsPage({ ...base, detail: true, used: 123, cap: 300, answered: 77, failed: 2, firstMs: [900, 1500, 4000] });
  assert.match(open, /123번/);
  assert.match(open, /1\.5초/, "가운데 값");
});

test("운영자 비밀번호: 12자 이상만 받고, 맞을 때만 연다", () => {
  assert.equal(normalizeOpsKey("short"), null);
  assert.equal(normalizeOpsKey(undefined), null);
  const key = normalizeOpsKey(" long-enough-key ");
  const h = (v) => "Basic " + Buffer.from(v).toString("base64");
  assert.equal(opsAllowed(h("any:long-enough-key"), key), true);
  assert.equal(opsAllowed(h("any:long-enough-kez"), key), false);
  assert.equal(opsAllowed(undefined, key), false);
  assert.equal(opsAllowed(h("any:"), null), false, "비밀번호를 정하지 않았으면 아무도 못 연다");
});

test("서비스 소개: 문의 주소는 그대로 넣지 않고 이스케이프한다", () => {
  const html = aboutPage({ activities: [{ emoji: "🎨", title: "<b>그림</b>" }], contact: 'https://a.test/?q="><script>' });
  assert.doesNotMatch(html, /<script>|<b>그림/);
  assert.doesNotMatch(aboutPage({ activities: [], contact: null }), /문의하기/);
});

// 실제 서버
const KEY = "pages-test-key-1";
let proc, BASE;
before(async () => {
  const port = await new Promise((ok) => { const s = net.createServer(); s.listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });
  BASE = `http://localhost:${port}`;
  proc = spawn("node", ["server.js"], { env: { ...process.env, PORT: String(port), NODE_ENV: "production", OPS_KEY: KEY, TRUST_PROXY_HOPS: "0" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    if (await fetch(BASE + "/api/health").then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("서버가 뜨지 않았습니다");
});
after(() => proc?.kill());

test("주소: /about 과 /ops 는 열리고, /ops/usage 는 비밀번호를 묻고 여러 번 틀리면 막는다", async () => {
  const about = await fetch(BASE + "/about");
  assert.equal(about.status, 200);
  assert.match(await about.text(), /만 1~13세/);
  const ops = await fetch(BASE + "/ops");
  assert.equal(ops.headers.get("cache-control"), "no-store");
  const text = await ops.text();
  assert.match(text, /noindex/);
  assert.ok(!text.includes(KEY));

  const open = (pw) => fetch(BASE + "/ops/usage", pw ? { headers: { Authorization: "Basic " + Buffer.from("x:" + pw).toString("base64") } } : {});
  for (let i = 0; i < 15; i++) assert.equal((await open()).status, 401, "비밀번호를 넣기 전에 연 것은 틀린 횟수가 아니다");
  assert.equal((await open(KEY)).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await open("wrong-wrong-wrong")).status, 401);
  assert.equal((await open("wrong-wrong-wrong")).status, 429);
  assert.equal((await open(KEY)).status, 429, "막힌 동안에는 맞는 비밀번호도 기다린다");
});
