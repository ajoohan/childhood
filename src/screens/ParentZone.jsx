import { useState } from "react";
import Icon from "../components/Icon.jsx";
import Star from "../components/Star.jsx";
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

const TABS = [
  { id: "today", label: "오늘" },
  { id: "missions", label: "미션" },
  { id: "kid", label: "아이 정보" },
  { id: "settings", label: "설정" },
];

// 부모님 화면 — PIN 뒤. 가장 궁금한 것(오늘 사용·안전 알림)이 첫 탭이고, 하는 일마다 탭을 나눈다.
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
  tab,
  onTab,
  kidList = [],
  onSwitchKid,
  onAddKid,
  settingsPanel = null,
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
    setProfSaved("저장했어요.");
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

  const limit = settings.limitPerDay;
  const news = notices || [];

  return (
    <section className="guard-screen px">
      <header className="top-bar">
        <button className="back-btn" onClick={onBack} aria-label="닫기">
          <Icon name="back" />
        </button>
        <div className="logo">부모님 화면</div>
      </header>

      <div className="kid-chips" role="group" aria-label="아이 고르기">
        {kidList.map((k) => (
          <button key={k.id} className={`kid-chip ${k.active ? "on" : ""}`} aria-pressed={k.active} onClick={() => !k.active && onSwitchKid(k.id)}>
            <span>{k.avatar}</span> {k.name || "이름 없음"}
          </button>
        ))}
        <button className="kid-chip add" onClick={onAddKid}>
          + 아이 추가
        </button>
      </div>

      <div className="guard-tabs" role="tablist" aria-label="부모님 화면 메뉴">
        {TABS.map((t) => (
          <button key={t.id} role="tab" data-tab={t.id} aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => onTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="guard-scroll" role="tabpanel" key={tab}>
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
              이 브라우저의 저장 공간이 가득 차서, 별·꾸민 곳·프로필은 지키고 아이들의 대화 기록은 빼고 저장했어요. 앱을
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

        {tab === "today" && (
          <>
        <div className="guard-card today-card">
          <h3>{prof.name ? `${prof.name}의 오늘` : "오늘"}</h3>
          <div className="today-stats">
            <div>
              <b>
                {usedToday}
                <small>번</small>
              </b>
              <span>별이와 대화</span>
            </div>
            <div>
              <b>
                {(rewards?.doneToday || []).length}
                <small>개</small>
              </b>
              <span>끝낸 미션</span>
            </div>
            <div>
              <b>
                {rewards?.earnedToday || 0}
                <Star />
              </b>
              <span>받은 별</span>
            </div>
          </div>
          {limit ? (
            <div className="limit-bar" role="img" aria-label={`하루 ${limit}번 중 ${usedToday}번 썼어요`}>
              <i style={{ width: `${Math.min(100, (usedToday / limit) * 100)}%` }} />
            </div>
          ) : null}
          <button className="text-link" onClick={() => onTab("settings")}>
            {limit
              ? usedToday >= limit
                ? `오늘 ${limit}번을 다 썼어요 · 횟수 바꾸기`
                : `하루 ${limit}번 중 ${limit - usedToday}번 남았어요 · 바꾸기`
              : "하루 대화 횟수 정하기"}
          </button>
        </div>

        <div className={`guard-card ${safety.length ? "alert-card" : ""}`}>
          <h3>안전 알림</h3>
          {safety.length === 0 ? (
            <p className="guard-empty">살펴볼 알림이 없어요. 👍</p>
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
          <p className="guard-hint">
            개인정보를 말하려 하거나, 알맞지 않은 부탁을 하거나, 마음이 힘들어 보이면 여기에 남아요.
          </p>
        </div>

        {news.length > 0 && (
          <div className="guard-card">
            <h3>미션 소식</h3>
            {news.slice(0, 20).map((n, i) => (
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
              모두 지우기
            </button>
          </div>
        )}

        <div className="guard-card">
          <h3>무엇을 했나요</h3>
          <p className="usage-summary">
            지금까지 별이와 <b>{total}</b>번 대화했어요.
          </p>
          {rows.length === 0 ? (
            <p className="guard-hint">활동을 하면 여기에 하나씩 쌓여요.</p>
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
          {rows.length > 0 && <p className="guard-hint">활동별 횟수는 이 기기에 남아 있는 최근 대화만 세요.</p>}
        </div>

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
          </>
        )}

        {tab === "missions" && (
          <div className="guard-card">
            <h3>부모님이 주는 미션</h3>
            <p className="guard-hint">
              “장난감 정리하기”처럼 부탁할 일을 미션으로 주세요. 다 하면 별이가 확인하고 별을 줘요.
            </p>
            {rewards && (
              <p className="usage-summary">
                지금 모은 별 <b>{rewards.balance}</b>개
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
                다 하면 알려 주기 🔔
                <small>‘오늘’ 탭의 미션 소식에 남아요</small>
              </span>
            </label>
            <button className="guard-btn" onClick={addMission}>
              미션 추가
            </button>
          </div>
        </div>
        )}

        {tab === "kid" && (
        <div className="guard-card">
          <h3>아이 정보</h3>
          <p className="guard-hint">별이가 이름·나이·관심사에 맞춰 이야기해요.</p>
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
                만 {curAge}살 · {MODE_LABEL[curMode].name} 화면({MODE_LABEL[curMode].range})
              </b>
              <span>
                {curMode === "young"
                  ? `만 ${CHILD_MIN}살이 되면 아동 화면으로 저절로 바뀌어요.`
                  : "글로 묻고 스스로 탐구하는 활동이 더 많아요."}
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
            저장
          </button>
          {profSaved && <p className="guard-hint" role="status">{profSaved}</p>}
        </div>
        )}

        {tab === "settings" && (
          <>
            {accountPanel}
            {settingsPanel}
          </>
        )}
      </div>
    </section>
  );
}
