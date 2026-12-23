import { useState } from "react";
import Icon from "../components/Icon.jsx";
import { SAFETY_LABEL, INTERESTS, AVATARS } from "../lib/data.js";
import { MISSION_EMOJIS } from "../lib/missions.js";
import { iGa } from "../lib/josa.js";
import { userMsgCount, lastTime, fmtTime } from "../lib/store.js";
import { computeAge, ageModeForProfile, MODE_LABEL, CHILD_MIN } from "../lib/age.js";

const NOW = new Date();
const CUR_YEAR = NOW.getFullYear();
// 만 1~13세가 될 수 있는 출생연도(최신순): 작년 ~ 14년 전. 올해 태어난 아이(0세)는 빼고,
// 생일이 아직 안 지난 13세(예: 2026년 11월에 2012년 12월생)가 태어난 해는 넣는다.
const BIRTH_YEARS = Array.from({ length: 14 }, (_, i) => CUR_YEAR - 1 - i);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

// Parent Zone — 성인 인증 게이트 뒤. 대시보드·하루 대화 횟수·활동 로그·구독·연령·미션.
export default function ParentZone({
  feedbackUrl = null, // 의견 보내기 주소 (서버 환경변수 FEEDBACK_URL). 없으면 링크를 보이지 않는다.
  usedToday = 0,
  activities,
  histories,
  safety,
  notices,
  onClearNotices,
  settings,
  storageIssue = null,
  accountPanel = null,
  profile,
  rewards,
  parentMissions,
  onAddMission,
  onRemoveMission,
  onBack,
  onSettings,
  onSaveProfile,
}) {
  const [mTitle, setMTitle] = useState("");
  const [mEmoji, setMEmoji] = useState(MISSION_EMOJIS[0]);
  const [mReward, setMReward] = useState(2);
  const [mNotify, setMNotify] = useState(true); // 완료 시 부모 알림 (기획서: 부모 폰 앱 푸시)

  function addMission() {
    const title = mTitle.trim().slice(0, 30);
    if (!title) return;
    onAddMission({
      id: "p_" + Math.random().toString(36).slice(2, 9),
      emoji: mEmoji,
      title,
      reward: Math.max(1, Math.min(10, parseInt(mReward, 10) || 2)),
      notify: mNotify,
    });
    setMTitle("");
    setMEmoji(MISSION_EMOJIS[0]);
    setMReward(2);
    setMNotify(true);
  }
  const prof = profile || { name: "", birthYear: null, birthMonth: null, interests: [] };
  const [avatarInput, setAvatarInput] = useState(prof.avatar || AVATARS[0]);
  const [nameInput, setNameInput] = useState(prof.name || "");
  const [yearInput, setYearInput] = useState(prof.birthYear ? String(prof.birthYear) : "");
  const [monthInput, setMonthInput] = useState(prof.birthMonth ? String(prof.birthMonth) : "");
  const [picked, setPicked] = useState(prof.interests || []);
  const [profSaved, setProfSaved] = useState("");

  // 현재 프로필로 계산한 만 나이와 연령 모드 (미리보기용)
  const previewProfile = {
    birthYear: yearInput ? parseInt(yearInput, 10) : null,
    birthMonth: monthInput ? parseInt(monthInput, 10) : null,
    age: prof.age,
  };
  const curAge = computeAge(previewProfile, NOW);
  const curMode = ageModeForProfile(previewProfile, NOW);

  function toggleInterest(id) {
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setProfSaved("");
  }
  function saveProfile() {
    const name = nameInput.trim().slice(0, 20);
    if (!name) {
      // 가입 때처럼 이름은 꼭 있어야 한다(아이 목록과 별이의 호칭이 비었다)
      setProfSaved("이름을 입력해 주세요.");
      return;
    }
    const birthYear = yearInput ? parseInt(yearInput, 10) : null;
    const birthMonth = monthInput ? parseInt(monthInput, 10) : null;
    const age = birthYear ? computeAge({ birthYear, birthMonth }, NOW) : null;
    onSaveProfile({
      name,
      birthYear,
      birthMonth,
      age,
      avatar: avatarInput,
      interests: picked,
    });
    setProfSaved("프로필을 저장했어요.");
  }

  // 대화 기록은 활동마다 최근 것만 남으므로 전체 수는 따로 세어 둔 값을 쓴다(없던 때의 기록은 남은 것으로 센다).
  const stored = Object.values(histories).reduce((n, h) => n + userMsgCount(h), 0);
  const total = Math.max(rewards?.msgsTotal || 0, stored, usedToday);
  const rows = activities
    .map((a) => ({
      a,
      n: userMsgCount(histories[a.id]),
      last: lastTime(histories[a.id]),
    }))
    .filter((r) => r.n > 0)
    .sort((x, y) => y.n - x.n);

  return (
    <section className="guard-screen px">
      <header className="top-bar">
        <button className="back-btn" onClick={onBack} aria-label="닫기">
          <Icon name="back" />
        </button>
        <div className="logo">부모 존</div>
        <button className="settings-btn" onClick={onSettings} aria-label="설정">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </header>

      <div className="guard-scroll">
        {settings.pinResetAt && (
          <div className="guard-card pin-alert" role="alert">
            <h3>⚠️ PIN이 다시 정해졌어요</h3>
            <p className="guard-hint">
              {fmtTime(settings.pinResetAt)}에 "PIN을 잊으셨나요?"로 PIN이 바뀌었어요. 직접 하신 게 아니라면 아이가
              바꿨을 수 있어요. 설정 › 부모 잠금에서 PIN을 다시 정하면 이 안내가 사라져요.
            </p>
          </div>
        )}
        {storageIssue === "lean" && (
          <div className="guard-card pin-alert" role="alert">
            <h3>⚠️ 저장 공간이 부족해요</h3>
            <p className="guard-hint">
              이 브라우저의 저장 공간이 가득 차서, 별·콜렉션·프로필은 지키고 아이들의 대화 기록은 빼고 저장했어요. 앱을
              다시 열면 대화 기록이 비어 있어요. 브라우저의 다른 사이트 데이터를 정리하면 다시 저장돼요.
            </p>
          </div>
        )}
        {storageIssue === "failed" && (
          <div className="guard-card pin-alert" role="alert">
            <h3>⚠️ 기록을 저장할 수 없어요</h3>
            <p className="guard-hint">
              이 브라우저에서는 기록이 저장되지 않아요(시크릿 모드이거나 저장 공간이 부족할 수 있어요). 앱을 닫으면
              별·대화 기록이 사라져요.
            </p>
          </div>
        )}
        <div className="guard-card">
          <h3>🧒 아이 프로필</h3>
          <p className="guard-hint">
            온보딩에서 입력한 이름·나이·관심사예요. AI가 활동 안에서 이 정보를
            참고해 아이에게 맞춰 줍니다. 언제든 수정할 수 있어요.
          </p>
          <div className="prof-interests-label">프로필 아바타</div>
          <div className="ava-grid">
            {AVATARS.map((a) => (
              <button
                key={a}
                className={`ava-pick ${avatarInput === a ? "on" : ""}`}
                onClick={() => {
                  setAvatarInput(a);
                  setProfSaved("");
                }}
              >
                {a}
              </button>
            ))}
          </div>
          <label className="prof-row">
            <span>이름</span>
            <input
              type="text"
              maxLength={20}
              placeholder="아이 이름"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                setProfSaved("");
              }}
            />
          </label>
          <label className="prof-row">
            <span>태어난 해</span>
            <select
              value={yearInput}
              onChange={(e) => {
                setYearInput(e.target.value);
                setProfSaved("");
              }}
            >
              <option value="">선택</option>
              {(prof.birthYear && !BIRTH_YEARS.includes(prof.birthYear)
                ? [...BIRTH_YEARS, prof.birthYear].sort((x, z) => z - x)
                : BIRTH_YEARS
              ).map((y) => (
                <option key={y} value={y}>
                  {y}년 (만 {CUR_YEAR - y}살 무렵)
                </option>
              ))}
            </select>
          </label>
          <label className="prof-row">
            <span>태어난 달</span>
            <select
              value={monthInput}
              onChange={(e) => {
                setMonthInput(e.target.value);
                setProfSaved("");
              }}
            >
              <option value="">모름</option>
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}월
                </option>
              ))}
            </select>
          </label>
          {curAge != null && (
            <div className={`mode-preview ${curMode}`}>
              <b>
                만 {curAge}살 · {MODE_LABEL[curMode].name} 모드(
                {MODE_LABEL[curMode].range})
              </b>
              <span>
                {curMode === "young"
                  ? `만 ${CHILD_MIN}세가 되면 아동 모드로 자동 전환돼요.`
                  : "아이 스스로 탐구하는 아동 모드예요."}
              </span>
            </div>
          )}
          <div className="prof-interests-label">관심사</div>
          <div className="prof-chips">
            {INTERESTS.map((it) => (
              <button
                key={it.id}
                className={`prof-chip ${picked.includes(it.id) ? "on" : ""}`}
                onClick={() => toggleInterest(it.id)}
              >
                <span>{it.emoji}</span> {it.label}
              </button>
            ))}
          </div>
          <button className="guard-btn" onClick={saveProfile}>
            프로필 저장
          </button>
          {profSaved && <p className="guard-hint">{profSaved}</p>}
        </div>

        <div className="guard-card">
          <h3>🎯 미션 관리</h3>
          <p className="guard-hint">
            아이에게 줄 미션을 직접 추가해요. "장난감 정리하기"처럼 잔소리 대신
            AI와의 즐거운 미션으로 바꿔 주세요. 완료하면 아이가 별을 받아요.
          </p>

          {rewards && (
            <p className="usage-summary">
              오늘 획득 <b>{rewards.earnedToday}</b>⭐ · 현재 잔액{" "}
              <b>{rewards.balance}</b>⭐
            </p>
          )}

          {(parentMissions || []).length > 0 &&
            parentMissions.map((m) => (
              <div key={m.id} className="mission-row">
                <span className="mr-emoji">{m.emoji}</span>
                <span className="mr-title">
                  {m.title}
                  {m.notify && <span className="mr-bell" title="완료 시 부모 알림">🔔</span>}
                </span>
                <span className="mr-reward">+{m.reward}⭐</span>
                <button
                  className="mr-del"
                  onClick={() => onRemoveMission(m.id)}
                  aria-label="삭제"
                >
                  ✕
                </button>
              </div>
            ))}

          <div className="mission-add">
            <div className="ma-emojis">
              {MISSION_EMOJIS.map((e) => (
                <button
                  key={e}
                  className={`ma-emoji ${mEmoji === e ? "on" : ""}`}
                  onClick={() => setMEmoji(e)}
                >
                  {e}
                </button>
              ))}
            </div>
            <div className="ma-row">
              <input
                type="text"
                maxLength={30}
                placeholder="예: 장난감 정리하기"
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
              />
              <select value={mReward} onChange={(e) => setMReward(e.target.value)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    +{n}⭐
                  </option>
                ))}
              </select>
            </div>
            <label className="ma-notify">
              <input
                type="checkbox"
                checked={mNotify}
                onChange={(e) => setMNotify(e.target.checked)}
              />
              <span>
                완료하면 부모에게 알림 🔔
                <small>앱 푸시 발송은 준비 중 — 지금은 아래 알림함에 쌓여요</small>
              </span>
            </label>
            <button className="guard-btn" onClick={addMission}>
              미션 추가
            </button>
          </div>
        </div>

        {/* 알림함 — 푸시로 발송될 알림이 쌓이는 곳 (발송 인프라 연결 전 단계) */}
        <div className="guard-card">
          <h3>
            🔔 알림함{" "}
            <span className="push-pending-tag">푸시 발송 준비 중</span>
          </h3>
          <p className="guard-hint">
            아이가 알림이 켜진 미션을 완료하면 여기에 기록돼요. 앱 푸시 발송은
            서버 연결 후 제공되며, 그때 이 알림이 부모님 폰으로도 전송됩니다.
          </p>
          {(notices || []).length === 0 ? (
            <p className="guard-empty">아직 알림이 없어요.</p>
          ) : (
            <>
              {notices.slice(0, 20).map((n, i) => (
                <div key={i} className="notice-item">
                  <span className="notice-emoji">{n.emoji || "🎯"}</span>
                  <div className="notice-body">
                    <b>
                      {iGa(n.kidName || "아이")} '{n.title}' 미션을 완료했어요!
                    </b>
                    <small>
                      +{n.reward}⭐ · {fmtTime(n.t)}
                    </small>
                  </div>
                </div>
              ))}
              <button className="guard-btn ghost" onClick={onClearNotices}>
                알림함 비우기
              </button>
            </>
          )}
        </div>

        <div className="guard-card alert-card">
          <h3>🔔 안전 알림</h3>
          <p className="guard-hint">
            아이가 개인정보를 말하려 하거나, 부적절한 요청·마음의 어려움 신호가
            감지되면 여기에 기록돼요.
          </p>
          {safety.length === 0 ? (
            <p className="guard-empty">아직 특별한 알림이 없어요. 👍</p>
          ) : (
            safety.slice(0, 30).map((ev, i) => {
              const label = SAFETY_LABEL[ev.category] || {
                icon: "⚠️",
                name: "알림",
                cls: "warn",
                tip: "",
              };
              return (
                <div key={i} className={`alert-item ${label.cls}`}>
                  <span className="alert-icon">{label.icon}</span>
                  <div className="alert-body">
                    <div className="alert-top">
                      <b>{label.name}</b>
                      <span className="alert-time">{fmtTime(ev.t)}</span>
                    </div>
                    <div className="alert-meta">
                      {ev.activityTitle || ev.characterName || "활동"} 중
                    </div>
                    <div className="alert-text">"{ev.text || ""}"</div>
                    {label.tip && <div className="alert-tip">{label.tip}</div>}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="guard-card">
          <h3>📊 사용 현황</h3>
          <p className="usage-summary">
            오늘 <b>{usedToday}</b>번 · 전체 <b>{total}</b>번 대화했어요.
          </p>
          {rows.length > 0 && <p className="guard-hint">활동별 횟수는 이 기기에 남아 있는 최근 대화만 세요.</p>}
          {rows.length === 0 ? (
            <p className="guard-hint">아직 활동 기록이 없어요.</p>
          ) : (
            rows.map(({ a, n, last }) => (
              <div key={a.id} className="usage-item">
                <span className="usage-emoji">{a.emoji}</span>
                <span className="usage-name">{a.title}</span>
                <span className="usage-count">
                  {n}번{last ? ` · ${fmtTime(last)}` : ""}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="guard-card">
          <h3>🧒 자녀 연령 모드</h3>
          <p className="guard-hint">
            연령 모드는 아이 생일에 따라 <b>자동으로</b> 정해져요. 만{" "}
            {CHILD_MIN}세가 되면 영유아 버전에서 아동 버전으로 자연스럽게
            전환됩니다.
          </p>
          <div className="age-switch">
            {["young", "kid"].map((v) => {
              const m = MODE_LABEL[v];
              return (
                <div
                  key={v}
                  className={`age-opt readonly ${settings.ageMode === v ? "on" : ""}`}
                >
                  <b>{m.name}</b>
                  <span>
                    {m.range} · {m.sub}
                  </span>
                  {settings.ageMode === v && <span className="age-now">지금 여기</span>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="guard-card sub-card">
          <h3>💳 구독</h3>
          <p className="sub-lead">광고 없는 부모 구독</p>
          <p className="guard-hint">
            지금은 모든 기능이 무료예요. 나중에 유료 구독을 도입하게 되면 결제는
            항상 부모가, 이 부모 존에서만 이뤄지고 아이 화면에는 결제와 광고가 없어요.
          </p>
          <button className="guard-btn" disabled>
            준비 중 (무료 체험 예정)
          </button>
        </div>

        {accountPanel}

        <button className="guard-settings-link" onClick={onSettings}>
          <span className="gsl-ic">⚙️</span>
          <span className="gsl-body">
            <b>설정</b>
            <small>효과음 · AI 목소리 · 하루 대화 횟수 · 부모 잠금 · 기록 관리</small>
          </span>
          <span className="gsl-arw">›</span>
        </button>

        {feedbackUrl && (
          // 새 탭으로 열고 referrer를 보내지 않는다. 외부 양식에 앱 주소·기록이 딸려 가지 않게 한다.
          <a
            className="guard-settings-link"
            href={feedbackUrl}
            target={feedbackUrl.startsWith("mailto:") ? undefined : "_blank"}
            rel="noopener noreferrer"
          >
            <span className="gsl-ic">💬</span>
            <span className="gsl-body">
              <b>의견 보내기</b>
              <small>불편한 점이나 바라는 점을 알려 주세요</small>
            </span>
            <span className="gsl-arw">›</span>
          </a>
        )}
      </div>
    </section>
  );
}
