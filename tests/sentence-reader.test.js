// 답을 문장마다 읽어 주는 도구 (src/lib/sentenceReader.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cutSentences, createSentenceReader } from "../src/lib/sentenceReader.js";

const parts = (text, from, final) => cutSentences(text, from, final).chunks.map((c) => text.slice(c.start, c.end).trim());

test("문장 나누기: 끝난 문장만 자르고, 덜 온 글·소수점·이모지만 있는 조각은 자르지 않는다", () => {
  assert.deepEqual(parts("안녕! 나는 별이야. 오늘은"), ["안녕!", "나는 별이야."]);
  assert.deepEqual(parts("안녕!"), [], "뒤에 더 올 수 있다");
  assert.deepEqual(parts("안녕!", 0, true), ["안녕!"]);
  assert.deepEqual(parts("키가 3.5미터야. "), ["키가 3.5미터야."]);
  assert.deepEqual(parts("좋아!! 🌟 가자! "), ["좋아!!", "🌟 가자!"]);
  assert.deepEqual(parts("첫 줄\n둘째 줄\n"), ["첫 줄", "둘째 줄"]);
  assert.deepEqual(parts("끝! 🌟", 0, true), ["끝!"], "이모지만 남으면 읽을 것이 없다");
});

function fakeSynth() {
  const log = { said: [], cancels: 0, queue: [] };
  return {
    log,
    synth: {
      speak: (u) => { log.said.push(u.text); log.queue.push(u); },
      cancel: () => { log.cancels += 1; const q = log.queue.splice(0); q.forEach((u) => u.onerror?.()); },
    },
    makeUtterance: (text) => ({ text: text.trim() }),
    next: () => log.queue.shift()?.onend(),
  };
}

test("읽기: 답을 다 받기 전에 첫 문장부터 읽고, 다 받고 다 읽은 뒤에만 끝났다고 알린다", () => {
  const f = fakeSynth();
  const seen = [];
  let started = 0, done = 0;
  const r = createSentenceReader({ ...f, onStart: () => started++, onPosition: (p) => seen.push(p), onDone: () => done++ });
  r.push("안녕! 나는");
  assert.deepEqual(f.log.said, ["안녕!"], "첫 문장은 바로 읽는다");
  assert.equal(started, 1);
  f.next();
  assert.equal(done, 0, "아직 답을 받는 중이다");
  r.push("안녕! 나는 별이야. 놀");
  r.finish("안녕! 나는 별이야. 놀자");
  assert.deepEqual(f.log.said, ["안녕!", "나는 별이야.", "놀자"], "빠짐도 되풀이도 없다");
  f.log.queue[0].onboundary({ charIndex: 2 });
  assert.equal(seen.at(-1), 5, "자막 위치는 전체 답 기준");
  f.next();
  assert.equal(done, 0);
  f.next();
  assert.equal(done, 1);
});

test("읽기: 서버가 답을 통째로 바꾸면(거절) 읽던 것을 멈추고 새 답을 읽는다", () => {
  const f = fakeSynth();
  let done = 0;
  const r = createSentenceReader({ ...f, onDone: () => done++ });
  r.push("이건 이렇게 해. 그다음");
  r.push("미안해, 그건 도와줄 수 없어.");
  r.finish("미안해, 그건 도와줄 수 없어.");
  assert.equal(f.log.cancels, 1);
  assert.deepEqual(f.log.said, ["이건 이렇게 해.", "미안해, 그건 도와줄 수 없어."]);
  f.next();
  assert.equal(done, 1);
});

test("읽기: 멈추면 더 읽지 않고 끝났다고도 알리지 않는다", () => {
  const f = fakeSynth();
  let done = 0;
  const r = createSentenceReader({ ...f, onDone: () => done++ });
  r.push("안녕! 나는 ");
  r.cancel();
  r.push("안녕! 나는 별이야. ");
  r.finish("안녕! 나는 별이야. ");
  assert.deepEqual(f.log.said, ["안녕!"]);
  assert.equal(done, 0);
});
