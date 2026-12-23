import { useEffect, useRef, useState } from "react";
import { robotMascot, robotHead } from "../lib/mascot.js";
import { useSpeech } from "../lib/useSpeech.js";
import { streamChat } from "../lib/streamChat.js";
import { createSentenceReader } from "../lib/sentenceReader.js";
import Icon from "../components/Icon.jsx";
import Dialog from "../components/Dialog.jsx";

// 음성 목소리 프리셋 (브라우저 TTS의 pitch/rate로 개성 부여)
export const VOICES = [
  { id: "shimmer", name: "별이", emoji: "🤖", desc: "밝고 또랑또랑한 목소리", pitch: 1.15, rate: 1.02 },
  { id: "echo", name: "부엉이", emoji: "🦉", desc: "차분하고 다정한 목소리", pitch: 0.9, rate: 0.95 },
  { id: "coral", name: "코랄", emoji: "🧭", desc: "명랑하고 활기찬 목소리", pitch: 1.3, rate: 1.06 },
];

// 목소리 목록의 얼굴. "별이"는 화면의 별이와 같은 얼굴이어야 한다.
export function VoiceFace({ voice }) {
  return voice.name === "별이" ? (
    <span className="vo-emoji" dangerouslySetInnerHTML={{ __html: robotHead("happy") }} />
  ) : (
    <span className="vo-emoji">{voice.emoji}</span>
  );
}

// 목소리 설정을 입힌 읽기 한 덩어리
function utterance(text, voiceId) {
  const v = VOICES.find((x) => x.id === voiceId) || VOICES[0];
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ko-KR";
  u.pitch = v.pitch;
  u.rate = v.rate;
  return u;
}

const MIC_BLOCKED = "마이크를 쓸 수 없어요. 어른에게 마이크를 켜 달라고 하거나, 아래 💬 버튼을 눌러 글자로 이야기해 보자!";

// 짧은 말 한 번(목소리 미리 듣기)
function sayOnce(text, voiceId) {
  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance(text, voiceId));
  } catch {}
}

// 아이폰·아이패드는 화면을 누른 순간에 한 번 말해야 그 뒤의 읽기를 허락한다. 답은 몇 초 뒤에 오므로, 누를 때
// 들리지 않는 말을 한 번 해 둔다.
let voiceUnlocked = false;
function unlockVoice() {
  if (voiceUnlocked || !window.speechSynthesis) return;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
    voiceUnlocked = true;
  } catch {}
}

function Bubble({ role, children, typing, expr = "happy" }) {
  return (
    <div className={`message ${role}`}>
      <div className="avatar">
        {role === "bot" ? (
          <span
            className="ava-svg"
            dangerouslySetInnerHTML={{ __html: robotHead(expr) }}
          />
        ) : (
          "🙂"
        )}
      </div>
      <div className={`bubble ${typing ? "typing" : ""}`}>{children}</div>
    </div>
  );
}

// 스피크 — 음성 위주(통화식)와 텍스트 챗을 하나로 합친 화면.
// 10세 미만 디폴트=음성, 10세 이상 디폴트=텍스트 (기획서 3장).
// 두 모드는 동일한 대화 스코프(learn_ask)·기록을 공유해 동선이 헷갈리지 않는다.
export default function Speak({
  usedToday = 0,
  activity,
  history,
  histories,
  settings,
  persona,
  voice,
  defaultMode = "voice",
  onSetVoice,
  onUserMessage,
  onBotMessage,
  onSafety,
  onBack,
  waking = false, // 서버가 깨어나는 중(활동 목록을 아직 못 받음)
  loadFailed = false, // 깨우기를 끝내 실패함 — "다시 시도"를 보여 준다
  onRetryLoad,
  serverStt = false, // 서버 받아쓰기를 쓸 수 있는가(브라우저 음성 인식이 없는 기기용)
}) {
  const [mode, setMode] = useState(defaultMode); // voice | text
  const [status, setStatus] = useState("idle"); // idle|thinking|speaking
  const [lastSaid, setLastSaid] = useState("");
  const [reply, setReply] = useState("");
  const [capIdx, setCapIdx] = useState(0); // 자막에서 지금까지 읽은 글자 수
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true); // 통화 바 스피커(응답 소리) on/off
  const [notice, setNotice] = useState(null); // 시간제한 등 안내
  const [failNote, setFailNote] = useState(null); // 요청 실패 안내 — 대화 기록에는 남기지 않는다
  // 텍스트 모드 상태
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(null);
  const busyRef = useRef(false);
  const recRef = useRef(null);
  const micRef = useRef(null); // 서버 받아쓰기용 녹음 스트림 (나갈 때 반드시 끈다)
  const abortRef = useRef(null); // 진행 중인 /api/chat 요청
  const inFlightRef = useRef(false); // 답을 아직 받는 중인가
  const readerRef = useRef(null); // 답을 문장마다 읽어 주는 중이면 그 읽기 도구
  const aliveRef = useRef(true);
  const chatRef = useRef(null);
  const inputRef = useRef(null);
  const stageRef = useRef(null); // 음성 화면의 가운데(길면 스크롤)
  const restRef = useRef(null); // 자막에서 아직 읽지 않은 부분
  const replyRef = useRef(null); // 다 읽은 뒤의 답
  // 답을 기다리는(await) 사이에 아이가 소리를 끄거나 모드·목소리를 바꿀 수 있다. 기다린 뒤에는 그 시점의
  // 값을 읽는다(예전에는 시작할 때의 값을 써서, 소리를 꺼도 답을 읽어 줬다).
  const modeRef = useRef(mode);
  const speakerRef = useRef(speakerOn);
  const voiceRef = useRef(voice);
  modeRef.current = mode;
  speakerRef.current = speakerOn;
  voiceRef.current = voice;

  const curVoice = VOICES.find((v) => v.id === voice) || VOICES[0];

  // 화면을 나갈 때(뒤로 버튼 포함) 진행 중인 것을 모두 정리한다:
  // 읽어 주던 소리, 늦게 도착할 답변, 켜진 마이크. 정리하지 않으면 홈에서 소리가 나거나
  // 아이 기기의 마이크가 켜진 채로 남는다.
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      try {
        abortRef.current && abortRef.current.abort();
      } catch {}
      readerRef.current?.cancel();
      try {
        window.speechSynthesis && window.speechSynthesis.cancel();
      } catch {}
      try {
        const r = recRef.current;
        if (r && r.state !== "inactive") r.stop();
      } catch {}
      try {
        micRef.current && micRef.current.getTracks().forEach((t) => t.stop());
      } catch {}
    };
  }, []);

  // 텍스트 모드: 새 메시지에 맞춰 스크롤
  useEffect(() => {
    if (mode === "text" && chatRef.current)
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [history, streaming, notice, mode]);

  // 음성 모드: 자막이 길면 읽는 곳을 따라 내려가고, 다 읽으면 답의 처음부터 다시 볼 수 있게 한다.
  useEffect(() => {
    const stage = stageRef.current;
    const at = (restRef.current || replyRef.current)?.getClientRects()[0];
    if (!stage || !at) return;
    const box = stage.getBoundingClientRect();
    if (at.bottom > box.bottom - 24 || at.top < box.top) stage.scrollTop += at.top - box.top - box.height * 0.35;
  }, [capIdx, status, mode]);

  // 읽어 주던 것을 멈춘다. 답을 다 받은 뒤였다면 다음 말을 할 수 있게 풀고, 아직 받는 중이면 converse가 끝날 때 풀린다
  // (받는 중에 풀면 아이가 또 말해 두 요청이 겹친다).
  function stopReading() {
    const reading = !!readerRef.current;
    readerRef.current?.cancel();
    readerRef.current = null;
    try {
      window.speechSynthesis && window.speechSynthesis.cancel();
    } catch {}
    if (reading && !inFlightRef.current) busyRef.current = false;
  }

  // 읽기를 멈추고 상태도 맞춘다. 답을 아직 받는 중이면 "생각 중"이다.
  function hush() {
    stopReading();
    if (status === "speaking") setStatus(inFlightRef.current ? "thinking" : "idle");
  }

  // 모드 전환 시 진행 중인 음성 출력 정리
  function switchMode(next) {
    stopReading();
    if (next === "voice") unlockVoice();
    speech.cancel(); // 말하다 만 것을 보내지 않는다(하루 횟수도 쓰지 않는다)
    // 녹음(서버 받아쓰기) 중이면 마이크를 끄고 녹음은 버린다. 글자 모드에는 끌 버튼이 없어 마이크가 계속 켜져 있었다.
    try {
      const r = recRef.current;
      if (r && r.state !== "inactive") {
        r.discard = true;
        r.stop();
      }
    } catch {}
    // 답을 받는 중에 바꿔도 "준비됐어요"로 보이지 않게 한다(그때 한 말은 조용히 버려졌다).
    setStatus(inFlightRef.current ? "thinking" : "idle");
    setStreaming(next === "text" && inFlightRef.current ? reply : null);
    setMode(next);
  }

  function endCall() {
    try {
      window.speechSynthesis && window.speechSynthesis.cancel();
    } catch {}
    onBack();
  }

  // 하루 대화 제한 (부모 설정) — 두 모드 공통
  function limitReached() {
    const limit = settings?.limitPerDay;
    if (limit && usedToday >= limit) {
      setNotice(
        `오늘은 이야기를 ${limit}번이나 나눴대! 오늘은 여기까지 하고 내일 또 만나자 😊`
      );
      return true;
    }
    return false;
  }

  // 브라우저 음성인식 미지원 기기 → 녹음 후 서버 STT로 받아쓰기 (폴백)
  async function toggleRecord() {
    if (recording) {
      try {
        recRef.current && recRef.current.stop();
      } catch {}
      return;
    }
    if (!serverStt || !navigator.mediaDevices || !window.MediaRecorder) {
      // 녹음해도 글로 바꿀 방법이 없다. 말하게 한 뒤에 안 된다고 하지 않는다.
      setFailNote("이 기기에서는 말로 이야기할 수 없어요. 아래 💬 버튼을 눌러 글자로 이야기해 보자!");
      return;
    }
    setFailNote(null);
    if (micRef.current) return; // 권한 창을 기다리는 중에 또 눌러도 마이크를 두 번 열지 않는다
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micRef.current = stream;
      if (!aliveRef.current) {
        // 권한 창을 기다리는 사이 화면을 나갔다 — 바로 끈다
        stream.getTracks().forEach((t) => t.stop());
        micRef.current = null;
        return;
      }
      const mr = new MediaRecorder(stream);
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        micRef.current = null;
        if (!aliveRef.current) return; // 나간 뒤에는 받아쓰기·대화를 이어 가지 않는다
        setRecording(false);
        if (mr.discard) return; // 모드를 바꿔 버린 녹음
        setStatus("thinking");
        try {
          const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
          const buf = await blob.arrayBuffer();
          let bin = "";
          const bytes = new Uint8Array(buf);
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          const b64 = btoa(bin);
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audio: b64, mime: blob.type }),
          });
          const j = await res.json().catch(() => ({}));
          if (!aliveRef.current) return; // 받아쓰는 사이에 화면을 나갔다 — 대화를 이어 가지 않는다
          if (j.text) converse(j.text);
          else {
            setStatus("idle");
            setFailNote(j.error || "받아쓰기가 아직 준비 중이에요.");
          }
        } catch {
          setStatus("idle");
          setFailNote("받아쓰기에 실패했어요. 다시 말해 줄래?");
        }
      };
      recRef.current = mr;
      mr.start();
      setRecording(true);
      setStatus("idle");
    } catch {
      // MediaRecorder 생성에 실패해도 이미 열린 마이크는 꺼야 한다.
      try {
        micRef.current && micRef.current.getTracks().forEach((t) => t.stop());
      } catch {}
      micRef.current = null;
      setFailNote(MIC_BLOCKED);
    }
  }

  const speech = useSpeech({
    onResult: (t) => converse(t),
    onError: (kind) => setFailNote(kind === "blocked" ? MIC_BLOCKED : "목소리를 알아듣는 곳에 연결되지 않았어요. 조금 뒤에 다시 해 볼까?"),
  });

  // 공용 대화 함수 — 음성/텍스트 모드가 같은 스코프·기록을 공유한다.
  async function converse(text) {
    const trimmed = (text || "").trim();
    if (!trimmed || busyRef.current) return;
    if (!activity) {
      // 서버가 깨어나는 중이라 활동 목록이 아직 없다. 들은 말을 조용히 버리지 않고 알려 준다.
      setLastSaid(trimmed);
      setFailNote("별이가 아직 깨어나는 중이에요. 조금 뒤에 다시 말해 줄래?");
      return;
    }
    if (limitReached()) return;
    busyRef.current = true;
    setNotice(null);
    setFailNote(null);
    setLastSaid(trimmed);
    setReply("");
    setStatus("thinking");
    if (mode === "text") setStreaming("");

    const userMsg = {
      role: "user",
      content: trimmed,
      t: new Date().toISOString(),
      ...(mode === "voice" ? { via: "voice" } : {}),
    };
    onUserMessage(activity.id, userMsg);
    const outgoing = [...(history || []), userMsg];

    let acc = "";
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    inFlightRef.current = true;

    // 음성 모드 + 스피커 켜짐이면 문장이 끝날 때마다 바로 읽기 시작한다(자막 동기화). 답을 다 기다리지 않는다.
    // 소리를 끄거나 글자 모드로 바꾸면 stopReading이 readerRef를 비우고, 그 답은 더 읽지 않는다.
    // 기다리는 사이에 소리를 켜면 그때부터 읽는다.
    const synth = window.speechSynthesis;
    let reader = null;
    const openReader = () => {
      if (reader || !synth || modeRef.current !== "voice" || !speakerRef.current) return;
      try {
        synth.cancel();
      } catch {}
      setCapIdx(0);
      reader = createSentenceReader({
        synth,
        makeUtterance: (t) => utterance(t, voiceRef.current),
        onStart: () => setStatus("speaking"),
        onPosition: setCapIdx,
        onDone: () => {
          readerRef.current = null;
          setCapIdx(acc.length);
          setStatus("idle");
          busyRef.current = false;
        },
      });
      readerRef.current = reader;
    };
    // 소리를 내지 못하는 브라우저(생성 오류 등)에서도 글은 끝까지 보여 준다.
    const read = (fn) => {
      if (!reader || readerRef.current !== reader) return false;
      try {
        fn(reader);
        return true;
      } catch {
        stopReading();
        return false;
      }
    };
    try {
      await streamChat({
        body: { activityId: activity.id, messages: outgoing, profile: persona },
        signal: ctrl.signal,
        onText: (t) => {
          acc = t;
          setReply(t);
          if (modeRef.current === "text") setStreaming(t);
          openReader();
          read((r) => r.push(t));
        },
        onSafety: (category) =>
          onSafety({
            t: new Date().toISOString(),
            activityId: activity.id,
            activityTitle: activity.title,
            category,
            text: trimmed,
          }),
      });
    } catch (err) {
      // 화면을 나가서 우리가 끊은 요청이면 아무것도 하지 않는다 (홈에서 소리가 나지 않게).
      if (ctrl.signal.aborted) return;
      console.error(err);
      // 요청 제한(429)·하루 상한 같은 서버의 아이용 문구가 있으면 그것을 보여 준다.
      // 실패 문구는 화면에만 보인다 — 기록에 넣으면 다음 요청에서 모델이 "내가 한 말"로 읽는다.
      if (!acc) setFailNote(err.friendly || "앗, 잠깐 연결이 끊겼어. 다시 말해 줄래?");
    }
    inFlightRef.current = false;
    if (!aliveRef.current) return;

    if (!acc) {
      readerRef.current = null;
      setStreaming(null);
      setStatus("idle");
      busyRef.current = false;
      if (modeRef.current === "text" && inputRef.current) inputRef.current.focus();
      return;
    }

    onBotMessage(activity.id, { role: "assistant", content: acc });
    setStreaming(null);

    // 읽는 중이면 남은 글까지 읽고 나서(onDone) 다음 말을 받는다.
    if (!read((r) => r.finish(acc))) {
      setStatus("idle");
      busyRef.current = false;
      if (modeRef.current === "text" && inputRef.current) inputRef.current.focus();
    }
  }

  function sendText() {
    const t = input.trim();
    if (!t) return;
    // 이전 답이 아직 진행 중이거나 활동이 준비되지 않았으면 converse가 조용히 돌아간다.
    // 그때 입력을 지우면 아이가 쓴 글이 사라지므로, 지우지 않고 남겨 둔다.
    if (busyRef.current) return;
    if (!activity) {
      setFailNote("별이가 아직 깨어나는 중이에요. 조금 뒤에 다시 보내 줄래?");
      return;
    }
    setInput("");
    converse(t);
  }

  const statusText = notice
    ? "오늘은 여기까지!"
    : waking && !activity && loadFailed
      ? "별이와 연결이 잘 안 돼요"
      : waking && !activity
      ? "별이가 깨어나는 중…"
      : speech.listening
      ? "듣고 있어요…"
      : status === "thinking"
        ? "생각 중이에요…"
        : status === "speaking"
          ? "이야기하는 중…"
          : "준비됐어요!";
  const statusSub = notice
    ? "내일 또 만나요"
    : waking && !activity && loadFailed
      ? "인터넷을 확인하고 다시 해 볼까?"
      : waking && !activity
      ? "잠깐만 기다려 줘. 곧 이야기할 수 있어요"
    : `별이와 이야기하는 중 · ${curVoice.name} 목소리`;

  const mascotExpr = notice
    ? "sleepy"
    : status === "thinking"
      ? "thinking"
      : status === "speaking"
        ? "talking"
        : speech.listening
          ? "wow"
          : "happy";

  // ── 텍스트 챗 모드 ──
  if (mode === "text") {
    return (
      <section className="chat-screen session speak-text px">
        <header className="header">
          <button className="back-btn" onClick={onBack} aria-label="뒤로">
            <Icon name="back" />
          </button>
          <div className="header-star">
            <span
              className="ava-svg"
              dangerouslySetInnerHTML={{
                __html: robotHead(
                  notice
                    ? "sleepy"
                    : streaming === ""
                      ? "thinking"
                      : streaming
                        ? "talking"
                        : "happy"
                ),
              }}
            />
          </div>
          <div className="header-text">
            <h1>💬 말하기</h1>
            <p>별이가 도와줄게 · AI 도우미</p>
          </div>
          <button
            className="speak-mode-btn"
            onClick={() => switchMode("voice")}
            aria-label="음성으로 전환"
            title="음성으로 전환"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
            </svg>
          </button>
        </header>

        <main className="chat" ref={chatRef}>
          {/* 첫 대화 안내 카드 (DM 스타일) — AI 도우미 고지 포함 */}
          <div className="dm-intro">
            <span
              className="dm-intro-ava"
              dangerouslySetInnerHTML={{ __html: robotHead("happy") }}
            />
            <b className="dm-intro-name">별이</b>
            <small className="dm-intro-id">@childhood · AI 도우미</small>
            <h2 className="dm-intro-title">별이와의 대화</h2>
            <p className="dm-intro-note">
              별이는 AI 도우미예요. 진짜 사람이 아니에요! 불편한 이야기가
              나오면 언제든 부모님과 함께 확인할 수 있어요.
            </p>
          </div>
          {activity && <Bubble role="bot" expr="love">{activity.greeting}</Bubble>}
          {(history || []).map((m, i) => (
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
          {failNote && (
            <Bubble role="bot" expr="thinking">
              {failNote}
            </Bubble>
          )}
        </main>

        <footer className="composer">
          <button
            className="mic-btn"
            onClick={() => switchMode("voice")}
            aria-label="음성 대화로 전환"
            title="음성 대화로 전환"
          >
            <Icon name="mic" size={24} />
          </button>
          <input
            ref={inputRef}
            type="text"
            maxLength={1000}
            placeholder="하고 싶은 말을 써 봐!"
            autoComplete="off"
            value={input}
            disabled={streaming !== null}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) sendText();
            }}
          />
          <button
            className="send-plane"
            onClick={sendText}
            disabled={streaming !== null}
            aria-label="보내기"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 2L11 13" />
              <path d="M22 2l-7 20-4-9-9-4z" />
            </svg>
          </button>
        </footer>
      </section>
    );
  }

  // ── 음성 통화 모드 ──
  return (
    <section className="voice-mode px">
      <header className="voice-top">
        <button className="voice-back" onClick={onBack}>
          ‹ 뒤로
        </button>
        <button className="voice-pick" onClick={() => setPickerOpen(true)}>
          목소리 고르기
        </button>
      </header>

      <div className={`voice-stage ${reply || failNote || notice || speech.listening ? "has-text" : ""}`} ref={stageRef}>
        <span
          className={`voice-robot ${status === "speaking" ? "talking" : ""}`}
          dangerouslySetInnerHTML={{ __html: robotMascot(mascotExpr) }}
        />
        <h1 className="voice-status">{statusText}</h1>
        <p className="voice-sub">{statusSub}</p>
        {waking && !activity && loadFailed && onRetryLoad && (
          <button className="voice-retry" onClick={onRetryLoad}>
            다시 시도
          </button>
        )}
        <div className="voice-note">🤖 나는 AI 도우미예요. 진짜 사람은 아니에요!</div>

        {/* 자막(캡션) — 아이가 읽기 쉽게 */}
        {(speech.listening || recording) && (
          <div className="caption caption-in">
            <span className="cap-label">🎤 내가 한 말</span>
            <p className="cap-text">
              {speech.interim || (recording ? "듣고 있어요…" : "…")}
              <span className="voice-caret" />
            </p>
          </div>
        )}

        {status === "speaking" && reply && (
          <div className="caption caption-out">
            <span className="cap-label">🔊 별이가 하는 말</span>
            <p className="cap-text">
              <span className="cap-spoken">{reply.slice(0, capIdx)}</span>
              <span className="cap-rest" ref={restRef}>{reply.slice(capIdx)}</span>
            </p>
          </div>
        )}

        {status !== "speaking" && !speech.listening && !recording && lastSaid && (
          <p className="voice-said">“{lastSaid}”</p>
        )}
        {status === "idle" && reply && <p className="voice-reply" ref={replyRef}>{reply}</p>}
        {notice && <p className="voice-reply">{notice}</p>}
        {failNote && <p className="voice-reply">{failNote}</p>}
      </div>

      {/* 통화식 컨트롤 바 — 스피커 · 마이크 · 텍스트 전환 · 종료 */}
      <div className="call-bar">
        <button
          className={`call-btn ${speakerOn ? "" : "off"}`}
          onClick={() => {
            if (speakerOn) hush();
            else unlockVoice();
            setSpeakerOn(!speakerOn);
          }}
          aria-label={speakerOn ? "소리 끄기" : "소리 켜기"}
          title={speakerOn ? "소리 끄기" : "소리 켜기"}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5L6 9H3v6h3l5 4z" />
            {speakerOn ? (
              <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12" />
            ) : (
              <path d="M16 9l5 6M21 9l-5 6" />
            )}
          </svg>
        </button>

        {speech.supported ? (
          <button
            className={`call-btn mic ${speech.listening ? "on" : ""}`}
            onClick={() => {
              unlockVoice();
              setFailNote(null);
              speech.toggle();
            }}
            disabled={status === "thinking" || status === "speaking" || (waking && !activity)}
            aria-label="말하기"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
            </svg>
          </button>
        ) : (
          <button
            className={`call-btn mic ${recording ? "on" : ""}`}
            onClick={() => {
              unlockVoice();
              toggleRecord();
            }}
            disabled={status === "thinking" || status === "speaking" || (waking && !activity)}
            aria-label="녹음해서 말하기"
          >
            {recording ? (
              <svg viewBox="0 0 24 24" fill="currentColor">
                <rect x="7" y="7" width="10" height="10" rx="2" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
              </svg>
            )}
          </button>
        )}

        <button
          className="call-btn"
          onClick={() => switchMode("text")}
          aria-label="글자로 이야기하기"
          title="글자로 이야기하기"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" />
            <path d="M8 11h8M8 15h5" />
          </svg>
        </button>

        <button className="call-btn end" onClick={endCall} aria-label="대화 끝내기">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 14c5-4.5 11-4.5 16 0l-2.5 3c-1-.7-2-1.3-3-1.6l-.5-2.9a12 12 0 0 0-4 0l-.5 2.9c-1 .3-2 .9-3 1.6z" />
          </svg>
        </button>
      </div>

      {pickerOpen && (
        <Dialog onClose={() => setPickerOpen(false)} label="목소리 고르기" backdropClass="sheet-backdrop" className="sheet">
            <div className="sheet-grip" />
            <div className="sparks-hd">
              <span className="sparks-star">🎙️</span>
              <div>
                <b>목소리 고르기</b>
                <small>누구와 이야기할지 골라요</small>
              </div>
            </div>
            <div className="voice-list">
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  className={`voice-opt ${voice === v.id ? "on" : ""}`}
                  onClick={() => {
                    onSetVoice(v.id);
                    hush(); // 별이가 말하는 중이면 멈춘다. 그냥 끊으면 끝났다는 신호가 오지 않아 마이크가 잠긴 채 남는다
                    sayOnce("안녕! 나랑 이야기하자.", v.id);
                  }}
                >
                  <VoiceFace voice={v} />
                  <span className="vo-body">
                    <b>{v.name}</b>
                    <small>{v.desc}</small>
                  </span>
                  <span className={`vo-radio ${voice === v.id ? "on" : ""}`} />
                </button>
              ))}
            </div>
            <button className="ob-primary" onClick={() => setPickerOpen(false)}>
              완료
            </button>
        </Dialog>
      )}
    </section>
  );
}
