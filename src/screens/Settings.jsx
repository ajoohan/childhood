import { useState } from "react";
import { VOICES, VoiceFace } from "./Speak.jsx";

// 부모님 화면의 '설정' 탭. 자주 바꾸는 것부터 놓는다.
const LIMITS = [10, 20, 30, 50];

export default function Settings({
  settings,
  version,
  kidName,
  onSetSound,
  onSetNotifyMissions,
  onSaveLimit,
  onSetVoice,
  onSetPin,
  onClear,
  canRemovePin = true,
}) {
  const limit = settings.limitPerDay || null;
  const [custom, setCustom] = useState(!!limit && !LIMITS.includes(limit));
  const [limitInput, setLimitInput] = useState(limit ? String(limit) : "");

  // PIN 관리 상태
  const [pinEdit, setPinEdit] = useState(false);
  const [pin1, setPin1] = useState("");
  const [pin2, setPin2] = useState("");
  const [pinMsg, setPinMsg] = useState("");

  function saveCustom(v) {
    const text = v.replace(/\D/g, "").slice(0, 3);
    setLimitInput(text);
    const n = parseInt(text, 10);
    if (n > 0) onSaveLimit(n); // 지우는 중(빈칸)에는 원래 값을 둔다. 제한을 없애려면 "제한 없음"을 누른다.
  }

  function savePin() {
    const a = pin1.replace(/\D/g, "");
    const b = pin2.replace(/\D/g, "");
    if (a.length !== 4) {
      setPinMsg("숫자 4자리로 정해 주세요.");
      return;
    }
    if (a !== b) {
      setPinMsg("두 번 넣은 PIN이 달라요.");
      return;
    }
    onSetPin(a);
    setPinEdit(false);
    setPin1("");
    setPin2("");
    setPinMsg("새 PIN을 저장했어요.");
  }

  function removePin() {
    if (!canRemovePin) {
      setPinMsg("PIN을 잊어 다시 정한 지금은 잠금을 해제할 수 없어요. PIN으로 다시 열어 주세요.");
      return;
    }
    if (!window.confirm("부모 잠금(PIN)을 해제할까요?")) return;
    onSetPin(null);
    setPinEdit(false);
    setPin1("");
    setPin2("");
    setPinMsg("잠금을 해제했어요.");
  }

  function clearAll() {
    if (!window.confirm(`${kidName || "지금 선택한 아이"}의 대화 기록과 알림을 지울까요?\n(다른 아이의 기록, 하루 대화 횟수 제한, PIN·목소리·소리 설정은 그대로 남아요.) 되돌릴 수 없어요.`)) return;
    onClear();
  }

  return (
    <>
        <div className="guard-card">
          <h3>하루 대화 횟수</h3>
          <div className="limit-chips" role="group" aria-label="하루 대화 횟수">
            {[null, ...LIMITS].map((n) => {
              const on = !custom && limit === n;
              return (
                <button
                  key={n ?? "none"}
                  className={`prof-chip ${on ? "on" : ""}`}
                  aria-pressed={on}
                  onClick={() => {
                    setCustom(false);
                    onSaveLimit(n);
                  }}
                >
                  {n ? `${n}번` : "제한 없음"}
                </button>
              );
            })}
            <button className={`prof-chip ${custom ? "on" : ""}`} aria-pressed={custom} onClick={() => setCustom(true)}>
              직접 정하기
            </button>
          </div>
          {custom && (
            <label className="limit-row">
              <span>하루에</span>
              <input type="text" inputMode="numeric" placeholder="예: 15" aria-label="하루 대화 횟수(번)" value={limitInput} onChange={(e) => saveCustom(e.target.value)} />
              <span>번</span>
            </label>
          )}
          <p className="guard-hint" role="status">
            {limit ? `아이마다 하루 ${limit}번까지 별이와 대화할 수 있어요.` : "횟수를 정하지 않았어요."} 누르면 바로 바뀌어요.
          </p>
        </div>

        <div className="guard-card">
          <h3>부모님 PIN</h3>
          <p className="guard-hint">이 화면을 여는 숫자 4자리예요. 아이가 혼자 들어올 수 없게 지켜요.</p>
          {!pinEdit ? (
            <>
              <div className="set-pin-state">
                <span className={`set-pin-dot ${settings.pin ? "on" : ""}`} />
                <b>{settings.pin ? "PIN으로 잠겨 있어요" : "잠겨 있지 않아요"}</b>
              </div>
              <div className="set-pin-actions">
                <button
                  className="guard-btn"
                  onClick={() => {
                    setPinEdit(true);
                    setPin1("");
                    setPin2("");
                    setPinMsg("");
                  }}
                >
                  {settings.pin ? "PIN 바꾸기" : "PIN 정하기"}
                </button>
                {settings.pin && (
                  <button className="guard-btn ghost" onClick={removePin}>
                    잠금 해제
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="set-pin-edit">
              <label className="prof-row">
                <span>새 PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="숫자 4자리"
                  value={pin1}
                  onChange={(e) => setPin1(e.target.value.replace(/\D/g, "").slice(0, 4))}
                />
              </label>
              <label className="prof-row">
                <span>다시 입력</span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="한 번 더"
                  value={pin2}
                  onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 4))}
                />
              </label>
              <div className="set-pin-actions">
                <button className="guard-btn" onClick={savePin}>
                  저장
                </button>
                <button
                  className="guard-btn ghost"
                  onClick={() => {
                    setPinEdit(false);
                    setPinMsg("");
                  }}
                >
                  취소
                </button>
              </div>
            </div>
          )}
          {pinMsg && <p className="guard-hint">{pinMsg}</p>}
        </div>

        <div className="guard-card">
          <h3>별이 목소리</h3>
          <div className="set-voices">
            {VOICES.map((v) => (
              <button
                key={v.id}
                className={`voice-opt ${settings.voice === v.id ? "on" : ""}`}
                onClick={() => onSetVoice(v.id)}
              >
                <VoiceFace voice={v} />
                <span className="vo-body">
                  <b>{v.name}</b>
                  <small>{v.desc}</small>
                </span>
                <span className={`vo-radio ${settings.voice === v.id ? "on" : ""}`} />
              </button>
            ))}
          </div>
        </div>

        <div className="guard-card">
          <h3>소리와 소식</h3>
          <div className="sound-row">
            <span>
              효과음
              <small>누를 때 나는 소리</small>
            </span>
            <button
              className={`toggle ${settings.sound ? "on" : ""}`}
              role="switch"
              aria-checked={!!settings.sound}
              onClick={() => onSetSound(!settings.sound)}
              aria-label="효과음"
            >
              <span className="toggle-knob" />
            </button>
          </div>
          <div className="sound-row">
            <span>
              미션 소식
              <small>부모님이 준 미션을 다 하면 ‘오늘’ 탭에 남겨요</small>
            </span>
            <button
              className={`toggle ${settings.notifyMissions ? "on" : ""}`}
              role="switch"
              aria-checked={!!settings.notifyMissions}
              onClick={() => onSetNotifyMissions(!settings.notifyMissions)}
              aria-label="미션 소식"
            >
              <span className="toggle-knob" />
            </button>
          </div>
        </div>

        <div className="guard-card">
          <h3>서비스 안내</h3>
          <ul className="guard-info">
            <li>지금은 모든 기능이 무료예요. 나중에 유료 구독이 생기면 결제는 부모님만 할 수 있어요.</li>
            <li>별이는 사람이 아니라 AI예요. 정해진 활동 안에서만 이야기해요.</li>
            <li>광고가 없고, 아이 화면에는 결제가 없어요.</li>
            <li>대화마다 안전을 확인하고, 마음이 힘들어 보이면 청소년 상담전화 1388을 알려 줘요.</li>
            <li>대화 기록은 서버에 저장하지 않고 이 기기(브라우저)에만 저장돼요. 다만 답변을 만들기 위해 대화 내용이 AI 서비스(Anthropic, 미국)로 전달돼요.</li>
          </ul>
          <a className="text-link" href="/about" target="_blank" rel="noopener">
            서비스 소개 보기
          </a>
          <p className="guard-hint">Childhood v{version}</p>
        </div>

        <div className="guard-card">
          <h3>기록 지우기</h3>
          <p className="guard-hint">{kidName || "지금 아이"}의 대화와 알림을 지워요. 되돌릴 수 없어요.</p>
          <button className="guard-btn danger" onClick={clearAll}>
            이 아이의 기록 지우기
          </button>
        </div>
    </>
  );
}
