import { useEffect, useRef, useState } from "react";
import { HomeSkeleton, WakeNote } from "../components/Skeleton.jsx";
import { recommendActivities } from "../lib/data.js";
import Confetti from "../components/Confetti.jsx";
import { iEge } from "../lib/josa.js";
import AssetImg from "../components/AssetImg.jsx";
import Dialog from "../components/Dialog.jsx";

// 시안 "새로운 유익한 놀이" 3카드 (Figma Home 62:78)
// 결제가 없어서 숨긴다. 결제를 붙일 때 true로 (가입 화면의 SHOW_PAYWALL과 짝).
const SHOW_PREMIUM_BANNER = false;

const NEW_IDS = ["learn_hangul", "learn_nature", "learn_science"];

// 시안 하단 리스트 3행 (Figma Home 62:96 / 62:101 / 62:106)
const QUICK_ROWS = [
  { id: "story_listen", label: "동화책 읽어줘", icon: "icon-book", emoji: "📖" },
  { id: "game_word", label: "낱말 게임 하자!", icon: "icon-word", emoji: "🔤" },
  { id: "game_fun", label: "재미있는 게임 한번 해 볼래?", icon: "icon-game", emoji: "🎲" },
];

// 큰 액션 타일 — 시안 라벨/부제 (62:37 / 62:48)
const TILE = {
  story: { title: "이야기하기", desc: "하고 싶은 얘기가 있어요~", icon: "tile-story", emoji: "💬" },
  heart: { title: "마음 나누기", desc: "오늘 기분이 어때?", icon: "tile-heart", emoji: "❤️" },
};

// 앱 실행 후 홈 첫 진입에서 환영 컨페티를 1회만
let welcomedThisSession = false;

// 이미지 카드 한 장 (라벨이 이미지 위에 얹히고 아래쪽에 어두운 그라데이션).
// 반드시 컴포넌트 바깥에 둔다: KidsHome 안에서 정의하면 렌더마다 새 타입이 되어
// 카드가 통째로 다시 만들어지고, 그 순간 누른 탭이 사라진다.
function Card({ a, wide, onPick }) {
  return (
    <button className={`fx-card ${wide ? "wide" : ""}`} onClick={() => onPick(a)}>
      <span className="fx-card-emoji">{a.emoji}</span>
      <AssetImg className="fx-card-img" src={`/img/act-${a.id}.webp`} />
      <span className="fx-card-veil" />
      <span className="fx-card-label">{a.title}</span>
    </button>
  );
}

// Kids Zone 홈 — Figma "Home"(62:27) 시안 반영
export default function KidsHome({
  categories,
  activities,
  ageMode,
  stars,
  name,
  avatar,
  interests,
  kidList,
  onSwitchKid,
  onAddKid,
  onPickCategory,
  onPickActivity,
  onParent,
  onEditProfile,
  onStars,
  onCollection,
  onVoice,
  onImageMaker,
  onBadges,
  imageEnabled,
  loading = false,
  waking = false, // 지난번 목록으로 먼저 그렸고, 서버는 아직 깨는 중
  failed = false,
  onRetry,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false); // 유저 변경 시트
  const [welcome, setWelcome] = useState(!welcomedThisSession);
  const homeRef = useRef(null);

  // 홈 첫 진입 환영 컨페티 (앱 실행당 1회)
  useEffect(() => {
    if (welcomedThisSession) return;
    welcomedThisSession = true;
    const t = setTimeout(() => setWelcome(false), 2600);
    return () => clearTimeout(t);
  }, []);

  // 프로필(아바타) 메뉴 — 아이가 자주 쓰는 것부터
  const MENU = [
    { icon: "🕘", label: "대화 기록", go: onCollection },
    { icon: "🏅", label: "내 배지", go: onBadges },
    { icon: "👥", label: "다른 아이로 바꾸기", go: () => setSwitcherOpen(true) },
    { icon: "✏️", label: "내 정보 고치기", go: onEditProfile, tag: "부모님과" },
    { icon: "🖼️", label: "그림 만들기", go: onImageMaker, tag: imageEnabled ? null : "준비 중" },
  ];

  const byId = (id) => activities.find((a) => a.id === id);
  const bigTiles = categories.filter((c) => c.id === "story" || c.id === "heart");
  const ask = byId("learn_ask");
  const recommended = recommendActivities(interests, activities, ageMode, 6);
  const fresh = NEW_IDS.map(byId).filter(Boolean).filter((a) => a.ages.includes(ageMode));
  const quick = QUICK_ROWS.map((r) => ({ ...r, act: byId(r.id) })).filter(
    (r) => r.act && r.act.ages.includes(ageMode)
  );

  return (
    <section className="kids-home fx" ref={homeRef}>
      {welcome && <Confetti count={70} />}

      {/* 헤더 — 아바타 80, 인사 2줄, 별 배지 */}
      <header className="fx-hd">
        <div className="hd-menu-wrap">
          <button
            className="fx-ava"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="프로필 메뉴"
          >
            <span className="fx-ava-emoji">{avatar || "🙂"}</span>
            <AssetImg className="fx-ava-img" src="/img/avatar-default.webp" />
          </button>
          {menuOpen && (
            <>
              <div className="hd-menu-scrim" onClick={() => setMenuOpen(false)} />
              <div className="hd-menu">
                {MENU.map((m) => (
                  <button
                    key={m.label}
                    className="hd-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      m.go && m.go();
                    }}
                  >
                    <span>{m.icon}</span>
                    <span className="hd-menu-label">{m.label}</span>
                    {m.tag && <span className="hd-menu-tag">{m.tag}</span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="fx-hi">
          <p className="fx-hi-1">
            안녕, <b>{name || "친구"}~</b>
          </p>
          <p className="fx-hi-2">오늘은 뭐하고 놀까?</p>
        </div>
        <button className="fx-star" onClick={onStars} aria-label="별 모으기">
          <span className="fx-star-pill">{stars}</span>
          <span className="fx-star-ic">
            <span className="fx-star-emoji">⭐</span>
            <AssetImg className="fx-star-img" src="/img/icon-star.webp" />
          </span>
        </button>
      </header>

      {/* 프리미엄 배너 — 누르면 부모 인증(PIN) 뒤 부모 존 구독. 아이 직접 결제 없음.
          결제가 구현돼 있지 않아 숨긴다(SHOW_PAYWALL과 같은 이유). 결제를 붙일 때 true로. */}
      {SHOW_PREMIUM_BANNER && (
      <button className="fx-premium" onClick={onParent}>
        <span className="fx-crown">
          <span className="fx-crown-emoji">👑</span>
          <AssetImg className="fx-crown-img" src="/img/crown.webp" />
        </span>
        <b>프리미엄으로 업그레이드!</b>
        <span className="fx-premium-go">
          <svg viewBox="0 0 24 24" fill="none" stroke="#7C59BA" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </span>
      </button>
      )}

      {/* 활동 목록을 받기 전: 빈 화면 대신 자리 모양(스켈레톤) */}
      {loading && <HomeSkeleton failed={failed} onRetry={onRetry} />}

      {waking && <WakeNote failed={failed} onRetry={onRetry} quiet />}

      {/* 큰 타일 2개 */}
      {!loading && (
      <div className="fx-tiles">
        {bigTiles.map((c) => {
          const t = TILE[c.id] || {};
          return (
            <button key={c.id} className="fx-tile" onClick={() => onPickCategory(c)}>
              <span className="fx-tile-ic">
                <span className="fx-tile-emoji">{t.emoji}</span>
                <AssetImg className="fx-tile-img" src={`/img/${t.icon}.webp`} />
              </span>
              <b>{t.title || c.title}</b>
              <small>{t.desc || c.desc}</small>
            </button>
          );
        })}
      </div>
      )}

      {/* 추천 — 마스코트가 헤딩 오른쪽에 살짝 걸침 */}
      {recommended.length > 0 && (
        <section className="fx-sec">
          <h2 className="fx-sec-hd">
            <b>{iEge(name || "친구")}</b> 추천!
          </h2>
          <span className="fx-mascot">
            <span className="fx-mascot-emoji">🤖</span>
            <AssetImg className="fx-mascot-img" src="/img/mascot.webp" />
            <AssetImg className="fx-mascot-spark" src="/img/mascot-sparkle.webp" hideFallback={false} />
          </span>
          <div className="fx-row">
            {recommended.map((a) => (
              <Card key={a.id} a={a} onPick={onPickActivity} />
            ))}
          </div>
        </section>
      )}

      {/* 새로운 유익한 놀이 */}
      {fresh.length > 0 && (
        <section className="fx-sec">
          <h2 className="fx-sec-hd">
            <b>새로운 유익한 놀이</b>가 있어요~
          </h2>
          <div className="fx-row">
            {fresh.map((a) => (
              <Card key={a.id} a={a} wide onPick={onPickActivity} />
            ))}
          </div>
        </section>
      )}

      {/* 바로가기 리스트 3행 */}
      {!loading && (
      <div className="fx-quick">
        {quick.map((r) => (
          <button key={r.id} className="fx-qrow" onClick={() => onPickActivity(r.act)}>
            <span className="fx-qic">
              <span className="fx-qic-emoji">{r.emoji}</span>
              <AssetImg className="fx-qic-img" src={`/img/${r.icon}.webp`} />
            </span>
            <span className="fx-qlabel">{r.label}</span>
            <svg className="fx-qgo" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ))}
      </div>
      )}

      {/* 하단 입력 바 — 탭바와 하나의 다크 그라데이션 패널을 이룬다 */}
      {ask && (
        <div className="fx-composer">
          {/* 그림 만들기가 꺼져 있으면 숨긴다. 눌러도 "준비 중"만 나오는 단추였다. */}
          {imageEnabled && (
            <button className="fx-cplus" onClick={onImageMaker} aria-label="그림 만들기">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          )}
          <span className="fx-ctext" role="button" tabIndex={0}
            onClick={() => onPickActivity(ask)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onPickActivity(ask); }}>
            뭐든지 물어봐요~!
          </span>
          <button className="fx-cmic" onClick={onVoice} aria-label="말로 하기">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
            </svg>
          </button>
          <button className="fx-cai" onClick={() => onPickActivity(ask)} aria-label="글로 물어보기">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
              <path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" />
            </svg>
          </button>
        </div>
      )}

      {/* 유저 변경 시트 — 한 기기에서 형제·자매 프로필 전환 */}
      {switcherOpen && (
        <Dialog onClose={() => setSwitcherOpen(false)} label="다른 아이로 바꾸기" backdropClass="sheet-backdrop" className="sheet">
            <div className="sheet-grip" />
            <div className="sparks-hd">
              <span className="sparks-star">👥</span>
              <div>
                <b>다른 아이로 바꾸기</b>
                <small>누가 이야기할까요?</small>
              </div>
            </div>
            <div className="kid-list">
              {(kidList || []).map((k) => (
                <button
                  key={k.id}
                  className={`kid-item ${k.active ? "on" : ""}`}
                  onClick={() => {
                    setSwitcherOpen(false);
                    if (!k.active) onSwitchKid(k.id);
                  }}
                >
                  <span className="kid-ava">{k.avatar}</span>
                  <span className="kid-body">
                    <b>{k.name || "이름 없음"}</b>
                    <small>{k.age != null ? `만 ${k.age}살` : ""}</small>
                  </span>
                  {k.active && <span className="kid-now">지금</span>}
                </button>
              ))}
              <button
                className="kid-item add"
                onClick={() => {
                  setSwitcherOpen(false);
                  onAddKid();
                }}
              >
                <span className="kid-ava">➕</span>
                <span className="kid-body">
                  <b>새 아이 추가</b>
                  <small>형제·자매 프로필을 만들어요</small>
                </span>
              </button>
            </div>
        </Dialog>
      )}
    </section>
  );
}
