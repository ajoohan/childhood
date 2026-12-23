// 운영 알림(alerts.js): 언제 보내고 언제 참는지
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAlerts, normalizeSlackUrl } from "../alerts.js";

function setup() {
  const sent = [];
  let t = 0;
  const a = createAlerts({ url: "https://hooks.slack.com/services/T/B/x", now: () => t, fetchImpl: async (u, o) => { sent.push(JSON.parse(o.body).text); return { ok: true }; } });
  return { a, sent, later: (ms) => (t += ms) };
}

test("웹훅 주소: Slack 웹훅 모양만 받는다 (다른 곳으로 보내지 않는다)", () => {
  assert.equal(normalizeSlackUrl(" https://hooks.slack.com/services/T0/B0/abc "), "https://hooks.slack.com/services/T0/B0/abc");
  for (const bad of [undefined, "", "http://hooks.slack.com/services/T/B/x", "https://hooks.slack.com.evil.com/services/T/B/x", "https://example.com/services/T/B/x", "https://hooks.slack.com/services/T/B"])
    assert.equal(normalizeSlackUrl(bad), null, String(bad));
});

test("한 번뿐인 실패는 참고, 연달아 세 번이면 알리며, 6시간 안에는 되풀이하지 않는다", () => {
  const { a, sent, later } = setup();
  a.failed("chat", "bad_request");
  a.failed("chat", "bad_request");
  a.ok("chat");
  a.failed("chat", "bad_request");
  a.failed("chat", "bad_request");
  assert.equal(sent.length, 0, "중간에 성공했으면 연달아가 아니다");
  a.failed("chat", "bad_request");
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Billing/);
  a.failed("chat", "bad_request");
  assert.equal(sent.length, 1);
  later(6 * 3600_000 + 1);
  a.failed("chat", "bad_request");
  assert.equal(sent.length, 2, "6시간이 지나도 안 풀렸으면 다시 알린다");
});

test("안전 확인이 멈추면 따로 알리고, 답이 잘 된다고 회복으로 보지 않는다", () => {
  const { a, sent } = setup();
  a.failed("safety", "auth");
  assert.match(sent[0], /안전 확인/);
  a.ok("chat");
  assert.equal(sent.length, 1);
  a.ok("safety");
  assert.match(sent[1], /다시 잘 돼요/);
  a.failed("safety", "auth");
  assert.equal(sent.length, 3, "회복한 뒤 또 나면 바로 알린다");
});

test("설정하지 않으면 보내지 않고, Slack이 고장 나도 던지지 않는다", async () => {
  let calls = 0;
  const off = createAlerts({ url: null, fetchImpl: async () => { calls++; } });
  off.failed("chat", "auth");
  off.usage("2026-12-23", 300, 300);
  assert.equal(calls, 0);
  const broken = createAlerts({ url: "https://hooks.slack.com/services/T/B/x", fetchImpl: () => Promise.reject(new Error("down")) });
  broken.failed("chat", "auth");
  await new Promise((r) => setTimeout(r, 10));
});
