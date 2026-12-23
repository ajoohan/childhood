// 답을 다 받기 전에 문장 단위로 읽어 주는 읽기 도구 (음성 모드).
// 예전에는 답이 끝까지 와야 읽기 시작해서, 화면에는 글이 나오는데 소리는 한참 뒤에 났다.
//
//   const r = createSentenceReader({ synth, makeUtterance, onStart, onPosition, onDone })
//   r.push("지금까지의 답")   // 받을 때마다. 새로 끝난 문장만 읽기 목록에 넣는다
//   r.finish("전체 답")       // 다 받았을 때. 남은 글까지 읽고, 다 읽으면 onDone
//   r.cancel()                // 읽기를 멈춘다(onDone을 부르지 않는다)

// 문장 끝: 마침표·물음표 등 뒤에 공백이 올 때, 또는 줄바꿈. 뒤의 공백을 확인해야 "3.5"나 아직 덜 온 "…"를 자르지 않는다.
const SENTENCE_END = /[.!?…。！？~]+["'”’)\]]*(?=\s)|\n+/g;
const SPEAKABLE = /[\p{L}\p{N}]/u;

// text의 from부터 끝난 문장들을 {start, end}로 돌려준다. final이면 끝나지 않은 나머지도 포함한다.
// 읽을 글자가 없는 조각(이모지뿐)은 따로 떼지 않고 다음 문장에 붙인다.
export function cutSentences(text, from = 0, final = false) {
  const chunks = [];
  let start = from;
  SENTENCE_END.lastIndex = from;
  let m;
  while ((m = SENTENCE_END.exec(text))) {
    const end = m.index + m[0].length;
    if (!SPEAKABLE.test(text.slice(start, end))) continue;
    chunks.push({ start, end });
    start = end;
  }
  if (final && SPEAKABLE.test(text.slice(start))) {
    chunks.push({ start, end: text.length });
    start = text.length;
  }
  return { chunks, next: start };
}

export function createSentenceReader({ synth, makeUtterance, onStart, onPosition, onDone }) {
  let run = 0; // cancel하거나 답이 바뀌면 올라간다. 옛 문장의 늦은 콜백을 무시한다
  let read = ""; // 읽기 목록에 넣은 데까지의 글
  let waiting = 0; // 아직 다 읽지 않은 문장 수
  let ended = false;
  let stopped = false;
  let started = false;

  const stopSound = () => {
    run += 1;
    waiting = 0;
    try {
      synth.cancel();
    } catch {}
  };

  const settle = () => {
    if (!ended || stopped || waiting > 0) return;
    stopped = true;
    onDone?.();
  };

  function enqueue(text, final) {
    // 서버가 답을 통째로 바꾼 경우(모델이 도중에 거절): 읽던 것을 멈추고 새 답을 처음부터 읽는다.
    if (!text.startsWith(read)) {
      stopSound();
      read = "";
    }
    const { chunks, next } = cutSentences(text, read.length, final);
    read = text.slice(0, next);
    for (const c of chunks) {
      const mine = run;
      const u = makeUtterance(text.slice(c.start, c.end));
      u.onboundary = (e) => {
        if (mine === run) onPosition?.(c.start + (typeof e.charIndex === "number" ? e.charIndex : 0));
      };
      let over = false;
      // onend만 걸면 합성 실패에서 콜백이 오지 않아 화면이 "이야기하는 중"에 갇힌다. onerror도 같은 끝으로 본다.
      u.onend = u.onerror = () => {
        if (over || mine !== run) return;
        over = true;
        waiting -= 1;
        onPosition?.(c.end);
        settle();
      };
      waiting += 1;
      if (!started) {
        started = true;
        onStart?.();
      }
      synth.speak(u);
    }
  }

  return {
    push(text) {
      if (!stopped && !ended) enqueue(text, false);
    },
    finish(text) {
      if (stopped || ended) return;
      enqueue(text, true);
      ended = true;
      settle();
    },
    cancel() {
      if (stopped) return;
      stopped = true;
      stopSound();
    },
  };
}
