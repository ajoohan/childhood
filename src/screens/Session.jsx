import { useEffect, useRef, useState } from "react";
import { robotHead } from "../lib/mascot.js";
import { useSpeech } from "../lib/useSpeech.js";
import { streamChat } from "../lib/streamChat.js";

function Bubble({ role, children, typing, expr = "happy" }) {
  return (
    <div className={`message ${role}`}>
      <div className="avatar">
        {role === "bot" ? (
          <>
            <span
              className="ava-svg"
              dangerouslySetInnerHTML={{ __html: robotHead(expr) }}
            />
            <img
              className="ava-img3d"
              src="/img/chat-ai.webp"
              alt=""
              // 지우지(remove) 않고 숨긴다. React가 관리하는 노드를 지우면, 기록이 40개를 넘어 칸이 밀릴 때
              // React가 그 노드를 다시 지우려다 removeChild 오류로 앱 전체가 멈췄다.
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              onLoad={(e) => {
                const prev = e.currentTarget.previousElementSibling;
                if (prev) prev.style.display = "none";
              }}
            />
          </>
        ) : null}
      </div>
      <div className={`bubble ${typing ? "typing" : ""}`}>{children}</div>
    </div>
  );
}

// 활동 스코프 안에서의 AI 도우미 세션 (개방형 대화가 아님)
export default function Session({
  usedToday = 0,
  activity,
  history,
  histories,
  settings,
  persona,
  onBack,
  onUserMessage,
  onBotMessage,
  onSafety,
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState(null);
  const [notice, setNotice] = useState(null);
  const [fail, setFail] = useState(null); // 요청 실패 안내 — 대화 기록에는 남기지 않는다
  const [mood, setMood] = useState(null); // 'sad' 등 안전 감지 시
  const chatRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const aliveRef = useRef(true);
  const speech = useSpeech({
    onResult: (t) => setInput((prev) => (prev ? prev + " " + t : t)),
  });

  // 화면을 나가면 진행 중인 요청을 끊는다. 끊지 않으면 늦게 온 답변과 안전 신호가 그 사이 바뀐
  // 다른 아이(형제 프로필)의 기록에 저장되고, 요청도 계속 돌아 비용이 나간다.
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      abortRef.current && abortRef.current.abort();
    };
  }, []);

  useEffect(() => {
    setNotice(null);
    setFail(null);
    setStreaming(null);
    setMood(null);
  }, [activity.id]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [history, streaming, notice]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;

    const limit = settings.limitPerDay;
    if (limit && usedToday >= limit) {
      setInput("");
      setNotice(
        `오늘은 이야기를 ${limit}번이나 나눴대! 오늘은 여기까지 하고 내일 또 만나자 😊`
      );
      return;
    }

    setInput("");
    setNotice(null);
    setFail(null);
    setMood(null);
    setBusy(true);
    setStreaming("");

    const userMsg = { role: "user", content: text, t: new Date().toISOString() };
    onUserMessage(activity.id, userMsg);
    const outgoing = [...history, userMsg];

    let reply = "";
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await streamChat({
        body: { activityId: activity.id, messages: outgoing, profile: persona },
        signal: ctrl.signal,
        onText: (t) => {
          reply = t;
          setStreaming(t);
        },
        onSafety: (category) => {
          if (!aliveRef.current) return;
          setMood("sad"); // 안전 신호 감지 → 걱정하는 표정
          onSafety({
            t: new Date().toISOString(),
            activityId: activity.id,
            activityTitle: activity.title,
            category,
            text,
          });
        },
      });
    } catch (err) {
      if (ctrl.signal.aborted) return; // 화면을 나가서 우리가 끊었다. 아무것도 저장하지 않는다.
      console.error(err);
      // 실패 문구는 화면에만 보인다. 기록에 넣으면 다음 요청에서 모델이 "내가 한 말"로
      // 읽고, 보관된 대화에도 남는다. 일부라도 받은 답은 그대로 남긴다.
      if (!reply) setFail(err.friendly || "앗, 잠깐 연결이 끊겼어. 다시 말해 줄래?");
    } finally {
      if (aliveRef.current) {
        setStreaming(null);
        if (reply) onBotMessage(activity.id, { role: "assistant", content: reply });
        setBusy(false);
        if (inputRef.current) inputRef.current.focus();
      }
    }
  }

  // 상황별 헤더 표정: 시간제한=sleepy, 안전감지=sad, 답변 중=talking/생각중=thinking
  const headExpr = notice
    ? "sleepy"
    : mood === "sad"
      ? "sad"
      : streaming === ""
        ? "thinking"
        : streaming
          ? "talking"
          : "happy";

  return (
    <section className="chat-screen session cx">
      <header className="cx-hd">
        <button className="cx-btn back" onClick={onBack} aria-label="뒤로">
          <img src="/img/btn-back.svg" alt="" />
        </button>
        <h1 className="cx-title">별이와 대화</h1>
        <span className="cx-btn more" aria-hidden="true">
          <img src="/img/btn-more.svg" alt="" />
        </span>
      </header>

      <main className="chat" ref={chatRef}>
        <div className="ai-note">🤖 나는 AI 도우미예요. 진짜 사람은 아니에요!</div>
        <Bubble role="bot" expr="love">{activity.greeting}</Bubble>
        {history.map((m, i) => (
          <Bubble key={i} role={m.role === "user" ? "user" : "bot"}>
            {m.content}
          </Bubble>
        ))}
        {streaming !== null && (
          <Bubble
            role="bot"
            typing={streaming === ""}
            expr={streaming === "" ? "thinking" : "talking"}
          >
            {streaming || "생각 중이에요"}
          </Bubble>
        )}
        {notice && (
          <Bubble role="bot" expr="sleepy">
            {notice}
          </Bubble>
        )}
        {fail && (
          <Bubble role="bot" expr="thinking">
            {fail}
          </Bubble>
        )}
      </main>

      {speech.listening && (
        <div className="live-stt">
          🎤 <span>{speech.interim || "듣고 있어요…"}</span>
        </div>
      )}

      <footer className="cx-composer">
        <span className="cx-plus" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="text"
          aria-label="별이에게 보낼 말"
          maxLength={1000}
          placeholder={speech.listening ? "듣고 있어요…" : "뭐든지 물어봐요~!"}
          autoComplete="off"
          value={input}
          disabled={busy}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) send();
          }}
        />
        {speech.supported && (
          <button
            className={`cx-mic ${speech.listening ? "on" : ""}`}
            onClick={speech.toggle}
            disabled={busy}
            aria-label="음성으로 말하기"
            title="음성으로 말하기"
          >
            <img src="/img/icon-mic-s.svg" alt="" />
          </button>
        )}
        <button className="cx-send" onClick={send} disabled={busy} aria-label="보내기">
          <img src="/img/icon-aisearch.svg" alt="" />
        </button>
      </footer>
    </section>
  );
}
