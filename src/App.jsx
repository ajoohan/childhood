import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Splash from "./screens/Splash.jsx";
import KidsHome from "./screens/KidsHome.jsx";
import PinGate from "./components/PinGate.jsx";
import SparksSheet from "./components/SparksSheet.jsx";
import { lazyScreen } from "./lib/lazyScreen.jsx";
import { INTERESTS, AVATARS } from "./lib/data.js";
import { sparkleBurst } from "./lib/fx.js";
import { sfx, setSfxEnabled } from "./lib/sfx.js";
import { withEarnedBadges, drawSticker } from "./lib/collectibles.js";
import { REWARD, isAllClear, openTreasure } from "./lib/missions.js";
import {
  loadStore,
  persistChecked,
  changedElsewhere,
  STORE_KEY_NAME,
  replaceStore,
  rollDay,
  todayKey,
  emptyKid,
  newKidId,
  MAX_STORED_MESSAGES,
} from "./lib/store.js";
import { adaptActivities, ageModeForProfile, computeAge } from "./lib/age.js";
import {
  accountsEnabled,
  configureAccounts,
  explainAccountError,
  getSession,
  hasPendingLogin,
  hasStoredLogin,
  resetEmail,
  scrubAuthHash,
  sendLoginCode,
  verifyLoginCode,
} from "./lib/account.js";
import { autoSave, autoSaveOn, writeSync } from "./lib/accountSync.js";
import { applySnapshot, buildSnapshot } from "./lib/snapshot.js";
import { setChatIdentity } from "./lib/streamChat.js";
import { readActivities, saveActivities } from "./lib/activityCache.js";

// 첫 화면(시작·홈)만 바로 받고, 나머지 화면은 첫 화면이 뜬 뒤 한가할 때 미리 받아 둔다.
const Onboarding = lazyScreen(() => import("./screens/Onboarding.jsx"));
const ActivityList = lazyScreen(() => import("./screens/ActivityList.jsx"));
const Session = lazyScreen(() => import("./screens/Session.jsx"));
const Collection = lazyScreen(() => import("./screens/Collection.jsx"));
const CollectionHub = lazyScreen(() => import("./screens/CollectionHub.jsx"));
const Speak = lazyScreen(() => import("./screens/Speak.jsx"));
const MissionBoard = lazyScreen(() => import("./screens/MissionBoard.jsx"));
const DecorRoom = lazyScreen(() => import("./screens/DecorRoom.jsx"));
const ImageMaker = lazyScreen(() => import("./screens/ImageMaker.jsx"));
const BadgeBook = lazyScreen(() => import("./screens/BadgeBook.jsx"));
const StickerBook = lazyScreen(() => import("./screens/StickerBook.jsx"));
const ParentZone = lazyScreen(() => import("./screens/ParentZone.jsx"));
const Settings = lazyScreen(() => import("./screens/Settings.jsx"));
const AccountPanel = lazyScreen(() => import("./screens/AccountPanel.jsx"));
// 자주 여는 순서대로. 계정 화면은 켜져 있을 때만 필요하므로 미리 받지 않는다.
const PRELOAD = [Session, Speak, MissionBoard, ActivityList, CollectionHub, ParentZone, DecorRoom, Settings, Collection, ImageMaker, BadgeBook, StickerBook];

// 메일의 링크로 들어온 경우 주소에 실린 로그인 정보를 쓰지 않고 지운다(로그인은 6자리 코드로만 한다).
try {
  scrubAuthHash();
} catch {}

const initial = loadStore();
const initKid = initial.kids[initial.activeKid];
const APP_VERSION = "0.2.0";

// 스플래시는 "앱 구동 시 1회"만 노출. 모듈 스코프라 리마운트/HMR에는 유지되고,
// 페이지(앱)를 완전히 재시작하면 모듈이 새로 로드되어 다시 false → 스플래시 재노출.
let splashSeen = false;

// 대화 한 번을 센다: 오늘(하루 제한)과 전체(부모 화면). 전체를 세지 않던 때의 기록은 남아 있는 대화 수에서 이어 센다.
const userCount = (histories) => Object.values(histories || {}).reduce((n, h) => n + h.filter((m) => m.role === "user").length, 0);

const AUTO_SAVE_MS = 15_000; // 마지막 변경 뒤 이만큼 조용하면 계정에 올린다

// PIN을 잊었을 때: 이 기기에 부모 계정이 로그인돼 있으면 부모 메일로만 다시 정한다.
const emailReset = {
  email: resetEmail,
  send: sendLoginCode,
  verify: verifyLoginCode,
  explain: explainAccountError,
};

export default function App() {
  // 지난번에 받은 활동 목록으로 바로 시작한다. 서버가 잠에서 깨는 동안(10초 이상)에도 홈이 먼저 보인다.
  const [data, setData] = useState(readActivities);
  // 활동 목록을 받는 중인가: loading(스켈레톤) | ready | failed(다시 시도). 다시 시도하면 loadTry가 올라간다.
  const [dataStatus, setDataStatus] = useState("loading");
  const [loadTry, setLoadTry] = useState(0);
  const [zone, setZone] = useState("kids"); // kids | parent
  const [view, setView] = useState({ name: "home" }); // home | list | session | collection

  // 멀티 프로필: 활성 아이의 데이터만 개별 state로 풀어 두고,
  // 나머지 아이들은 kids 맵에 스냅샷으로 보관한다.
  const [activeKid, setActiveKid] = useState(initial.activeKid);
  const [kids, setKids] = useState(initial.kids);
  const [histories, setHistories] = useState(initKid.histories);
  const [safety, setSafety] = useState(initKid.safety);
  const [notices, setNotices] = useState(initKid.notices || []);
  const [settings, setSettings] = useState({
    limitPerDay: initial.settings.limitPerDay ?? null,
    // 연령 모드는 아이 생년월에서 자동 계산 (10세부터 아동 모드)
    ageMode: ageModeForProfile(initKid.profile),
    pin: initial.settings.pin || null,
    pinResetAt: initial.settings.pinResetAt || null, // "PIN을 잊으셨나요?"로 PIN이 다시 정해진 시각(부모 화면에 알린다)
    voice: initial.settings.voice || "shimmer",
    sound: initial.settings.sound !== false,
    notifyMissions: initial.settings.notifyMissions !== false, // 커스텀 미션 완료 부모 알림
  });
  const [profile, setProfile] = useState(initKid.profile);
  const [rewards, setRewards] = useState(initKid.rewards);
  const [parentMissions, setParentMissions] = useState(initKid.parentMissions);
  const [decor, setDecor] = useState(initKid.decor);
  const [badges, setBadges] = useState(initKid.badges);
  const [stickers, setStickers] = useState(initKid.stickers);

  const [splash, setSplash] = useState(!splashSeen);
  const [parentTab, setParentTab] = useState("today"); // today | missions | kid | settings
  const [pinOpen, setPinOpen] = useState(false);
  const [pinThen, setPinThen] = useState(null); // PIN을 통과한 뒤 할 일 ("addKid") — 없으면 부모 존으로
  const [sparksOpen, setSparksOpen] = useState(false);
  const [guardUnlocked, setGuardUnlocked] = useState(false);
  // 이번 부모 존 잠금 해제가 "PIN을 잊으셨나요?"(계산 문제)로 연 것인가. 그렇게 연 사람은 설정에서 PIN을 다시
  // 정하거나 잠금을 풀어도 재설정 경고(pinResetAt)를 지울 수 없다 — 경고는 바로 그 사람을 부모에게 알리려는 것이다.
  const [forgotSession, setForgotSession] = useState(false);
  const viaForgotRef = useRef(false);
  const [storageIssue, setStorageIssue] = useState(null); // null | "conflict" | "failed" | "lean"

  const dismissSplash = () => {
    splashSeen = true;
    setSplash(false);
  };

  // 다른 창이 기록을 바꾸면 이 창은 옛 상태(하루 대화 횟수 0, 옛 PIN·제한)로 계속 쓸 수 있었다. 저장만 막고
  // 채팅은 열려 있어 두 번째 창으로 하루 제한을 넘길 수 있었다. 바뀐 것을 알면 바로 새로 읽는다(새로고침).
  // 모바일의 뒤에 있는 창은 멈춰 있어 알림(storage)을 못 받으므로, 다시 보일 때도 확인한다.
  useEffect(() => {
    const reloadIfStale = () => {
      if (changedElsewhere()) window.location.reload();
    };
    const onStorage = (e) => {
      if (e.key === STORE_KEY_NAME || e.key === null) reloadIfStale();
    };
    const onVisible = () => document.visibilityState === "visible" && reloadIfStale();
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!guardUnlocked) setForgotSession(false);
  }, [guardUnlocked]);

  // 현재 화면의 활성 아이 슬라이스를 한 덩어리로
  const kidSnapshot = () => ({
    profile,
    histories,
    safety,
    notices,
    rewards,
    parentMissions,
    decor,
    // 방금 달성한 배지까지 같은 저장에 담는다. 나중에 따로 저장하면, 그 사이 새로 읽은 다른 창이 배지를 먼저 계산해
    // 저장하고, 그 저장 때문에 아이가 채팅 중인 이 창이 새로고침돼 답이 사라졌다.
    badges: withEarnedBadges(badges, { profile, histories, rewards, decor, stickers }),
    stickers,
  });

  const buildStore = () => ({ settings, activeKid, kids: { ...kids, [activeKid]: kidSnapshot() } });

  useEffect(() => {
    const r = persistChecked(buildStore());
    setStorageIssue(r === "ok" ? null : r);
  }, [histories, safety, notices, settings, profile, rewards, parentMissions, decor, badges, stickers, activeKid, kids]);

  // 계정 자동 저장(부모가 이 기기에서 한 번 저장하거나 불러온 뒤부터). 바뀌고 잠시 조용하면 올리고, 앱이 가려지면 바로 올린다.
  // 부모 화면이 열린 동안에는 쉰다 — 부모가 직접 저장·불러오기 하는 것과 겹치지 않게.
  const storeRef = useRef(null);
  storeRef.current = buildStore;
  const leftParent = useRef(false);
  if (zone === "parent") leftParent.current = true;
  const autoSaveReady = dataStatus === "ready" && zone !== "parent" && profile.onboarded && storageIssue !== "conflict";
  useEffect(() => {
    if (!autoSaveReady || !autoSaveOn()) return;
    // 부모 화면에서 나온 직후에는 바로 올린다. 방금 늘린 하루 횟수를 서버가 옛 값으로 막지 않게.
    const wait = leftParent.current ? 0 : AUTO_SAVE_MS;
    leftParent.current = false;
    const t = setTimeout(() => autoSave(storeRef.current()), wait);
    return () => clearTimeout(t);
  }, [autoSaveReady, settings, profile, rewards, parentMissions, decor, badges, stickers, activeKid, kids]);
  useEffect(() => {
    if (!autoSaveReady) return;
    const onHide = () => {
      if (document.visibilityState === "hidden" && autoSaveOn()) autoSave(storeRef.current());
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [autoSaveReady]);

  // 로그인한 부모의 아이면 대화 요청에 누구인지 붙인다(서버가 하루 횟수를 모든 기기에서 함께 센다).
  const kidRef = useRef(activeKid);
  kidRef.current = activeKid;
  useEffect(() => {
    setChatIdentity(async () => {
      if (!accountsEnabled() || !hasStoredLogin()) return null;
      const s = await getSession();
      return s ? { token: s.access_token, kid: kidRef.current } : null;
    });
    return () => setChatIdentity(null);
  }, []);

  // 앱을 연 채로(홈 화면 앱을 밤새 두는 등) 날짜가 바뀌면 미션·출석을 새로 연다. 지금까지는 기록을
  // 쓰는 동작이 있어야만 날짜가 넘어가서, 아침에도 어제의 "완료 ✓"가 그대로 보였다.
  useEffect(() => {
    const roll = () => setRewards((r) => (r.day === todayKey() ? r : rollDay(r)));
    const onVisible = () => document.visibilityState === "visible" && roll();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(roll, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, []);

  // 아이 슬라이스 일괄 로드 (전환/추가 시)
  function loadKidSlices(k) {
    setProfile(k.profile);
    setHistories(k.histories);
    setSafety(k.safety);
    setNotices(k.notices || []);
    setRewards(rollDay(k.rewards));
    setParentMissions(k.parentMissions);
    setDecor(k.decor);
    setBadges(k.badges);
    setStickers(k.stickers);
  }

  // 유저 변경 — 현재 아이를 스냅샷으로 저장하고 다른 아이 데이터를 불러온다.
  // stay: 부모님 화면 안에서 바꾸는 것이면 그대로 머문다(이미 PIN을 통과했다).
  function switchKid(id, { stay = false } = {}) {
    if (id === activeKid || !kids[id]) return;
    setKids((m) => ({ ...m, [activeKid]: kidSnapshot() }));
    setActiveKid(id);
    loadKidSlices(kids[id]);
    if (stay) return;
    setGuardUnlocked(false);
    setZone("kids");
    setView({ name: "home" });
  }

  // 새 아이 추가 — 빈 프로필로 시작하면 온보딩 흐름이 자동으로 뜬다.
  function addKid() {
    const id = newKidId();
    // 취소하면 추가를 시작한 아이로 돌아간다(새로고침해도 남도록 빈 프로필에 적어 둔다).
    const k = { ...emptyKid() };
    k.profile = { ...k.profile, returnTo: activeKid };
    setKids((m) => ({ ...m, [activeKid]: kidSnapshot(), [id]: k }));
    setActiveKid(id);
    loadKidSlices(k);
    setGuardUnlocked(false);
    setZone("kids");
    setView({ name: "home" });
  }

  // 프로필 전환도 PIN을 정해 둔 경우엔 PIN 뒤에 둔다. 막지 않으면 하루 제한에 걸린 아이가
  // 형제 프로필로 바꿔 계속 쓰거나, 형제의 대화 기록을 볼 수 있다.
  function requestSwitchKid(id) {
    if (id === activeKid || !kids[id]) return;
    if (settings.pin && !guardUnlocked) {
      setPinThen({ switchTo: id });
      setPinOpen(true);
      return;
    }
    switchKid(id);
  }

  // 새 아이 추가를 취소 — 비어 있는 프로필을 지우고 원래 아이로 돌아간다.
  function cancelAddKid(returnTo) {
    const empty = activeKid;
    setKids((m) => {
      const { [empty]: _drop, ...rest } = m;
      return rest;
    });
    setActiveKid(returnTo);
    loadKidSlices(kids[returnTo]);
    setGuardUnlocked(false);
    setZone("kids");
    setView({ name: "home" });
  }

  // 새 아이 추가는 부모가 PIN을 정해 둔 경우 PIN 뒤에 둔다. 막지 않으면 하루 제한에 걸린 아이가
  // 새 프로필을 만들어 사용량 0에서 다시 시작할 수 있다. PIN이 없으면 예전처럼 바로 추가된다.
  function requestAddKid() {
    if (settings.pin && !guardUnlocked) {
      setPinThen("addKid");
      setPinOpen(true);
      return;
    }
    addKid();
  }

  // 홈 아바타 팝업·유저 변경 시트에서 쓰는 아이 목록
  const kidList = Object.entries({ ...kids, [activeKid]: kidSnapshot() })
    .filter(([, k]) => k.profile.onboarded)
    .map(([id, k]) => ({
      id,
      name: k.profile.name,
      avatar: k.profile.avatar || AVATARS[0],
      age: computeAge(k.profile),
      active: id === activeKid,
    }));

  // 연령 모드 자동 전환 — 아이 생년월로 현재 나이를 계산해 모드를 맞춘다.
  // 앱을 열 때마다(그리고 프로필이 바뀔 때) 다시 계산되므로, 아이가 10세가 되면
  // 다음 실행부터 영유아(1–9세)에서 아동(10–13세) 모드로 자연스럽게 넘어간다.
  useEffect(() => {
    const mode = ageModeForProfile(profile);
    setSettings((s) => (s.ageMode === mode ? s : { ...s, ageMode: mode }));
  }, [profile.birthYear, profile.birthMonth, profile.age]);

  // 홈·목록에 보여 줄 활동: 아동용 활동 중 minAge(7세)를 넘긴 아이에게는 영유아 모드에서도 연다.
  const visibleActivities = useMemo(
    () => adaptActivities(data.activities, settings.ageMode, computeAge(profile)),
    [data.activities, settings.ageMode, profile.birthYear, profile.birthMonth, profile.age]
  );

  // 아바타 없는 기존(v1 마이그레이션) 프로필에 자동 배정
  useEffect(() => {
    if (profile.onboarded && !profile.avatar) {
      const seed = (profile.name || "").split("").reduce((n, c) => n + c.charCodeAt(0), 0);
      setProfile((p) => ({ ...p, avatar: AVATARS[seed % AVATARS.length] }));
    }
  }, [profile.onboarded, profile.avatar]);

  // 효과음 on/off 반영
  useEffect(() => {
    setSfxEnabled(settings.sound);
  }, [settings.sound]);

  // 새로 달성한 배지 자동 잠금 해제
  useEffect(() => {
    setBadges((prev) => withEarnedBadges(prev, { profile, histories, rewards, decor, stickers }));
  }, [profile, histories, rewards, decor, stickers]);

  // 미션 완료 → 별 지급 + 올클리어 보너스 (기획서 3장 밸런싱)
  function completeMission(mission) {
    // 이미 오늘 끝낸 미션이면 아무것도 지급하지 않는다. 별만 막고 스티커·알림을 막지 않으면
    // 같은 미션을 다시 눌렀을 때 스티커가 계속 나온다.
    // 반환: 실제로 별을 줬는지(화면이 "+2 별!"을 보여 줄지 정한다)
    if (rollDay(rewards).doneToday.includes(mission.id)) return false;
    setRewards((r0) => {
      const r = rollDay(r0);
      if (r.doneToday.includes(mission.id)) return r; // 하루 1회
      const doneToday = [...r.doneToday, mission.id];
      const gain = mission.reward || REWARD.mission;
      let balance = r.balance + gain;
      let earnedToday = r.earnedToday + gain;
      let allClear = r.allClear;
      // 오늘의 모든 미션(기본+부모)을 다 했으면 올클리어 보너스
      if (!allClear && isAllClear(doneToday, parentMissions)) {
        balance += REWARD.allClear;
        earnedToday += REWARD.allClear;
        allClear = true;
      }
      return { ...r, doneToday, balance, earnedToday, allClear };
    });
    // 미션 완료 보상: 랜덤 스티커 + 효과음
    setStickers((s) => {
      const id = drawSticker(s);
      return { ...s, [id]: (s[id] || 0) + 1 };
    });
    // 부모 알림 — 알림 켜진 커스텀 미션이면 부모 알림함에 적재
    // (앱 푸시 발송은 서버 연결 후 이 지점에서 함께 전송)
    if (mission.notify && settings.notifyMissions) {
      setNotices((n) =>
        [
          {
            t: new Date().toISOString(),
            type: "mission",
            kidName: profile.name,
            emoji: mission.emoji,
            title: mission.title,
            reward: mission.reward || REWARD.mission,
          },
          ...n,
        ].slice(0, 50)
      );
    }
    sfx.success();
    return true;
  }

  // 보물상자 개봉 — 하루 미션 올클리어 시 1회. 랜덤 보상(별 또는 스티커).
  // 결제 없음·하루 1회·미션 완료로만. 반환값을 화면이 받아 연출한다.
  function openChest() {
    const today = rollDay(rewards); // 어제 열지 않은 상자를 오늘 여는 일을 막는다
    if (!today.allClear || today.chestOpened) return null;
    const reward = openTreasure(stickers);
    setRewards((r0) => {
      const r = rollDay(r0);
      if (r.chestOpened) return r;
      const extra = reward.type === "star" ? reward.amount : 0;
      return {
        ...r,
        chestOpened: true,
        balance: r.balance + extra,
        earnedToday: r.earnedToday + extra,
      };
    });
    if (reward.type === "sticker") {
      setStickers((s) => ({ ...s, [reward.id]: (s[reward.id] || 0) + 1 }));
    }
    sfx.success();
    return reward;
  }

  // 출석 + AI 첫인사 (하루 1회)
  function claimAttendance() {
    if (rollDay(rewards).attendance) return false; // 반환: 실제로 별을 줬는지
    setRewards((r0) => {
      const r = rollDay(r0);
      if (r.attendance) return r;
      return {
        ...r,
        attendance: true,
        balance: r.balance + REWARD.attendance,
        earnedToday: r.earnedToday + REWARD.attendance,
      };
    });
    sfx.star();
    return true;
  }

  const addParentMission = (m) => setParentMissions((p) => [...p, m]);
  const removeParentMission = (id) =>
    setParentMissions((p) => p.filter((x) => x.id !== id));

  // 꾸미기: 오브젝트 배치는 무료(자유롭게 꾸미기). 별은 여기서 차감하지 않는다.
  function placeDecor(themeId, slot, optIndex) {
    setDecor((d) => ({
      ...d,
      placed: {
        ...d.placed,
        [themeId]: { ...(d.placed[themeId] || {}), [slot.id]: optIndex },
      },
    }));
    return true;
  }
  const setDecorTheme = (themeId) => setDecor((d) => ({ ...d, theme: themeId }));

  // 콜렉션 완성 → 이때만 별이 소진된다(별이 날아가며 줄어드는 순간). 하루 언제든 1회.
  // 별 잔액이 부족하면 완성 불가(false 반환).
  function completeCollection(theme) {
    if (decor.completed.includes(theme.id)) return false;
    if (rewards.balance < theme.cost) return false;
    setRewards((r0) => {
      const r = rollDay(r0);
      if (r.balance < theme.cost) return r;
      return { ...r, balance: r.balance - theme.cost };
    });
    setDecor((d) =>
      d.completed.includes(theme.id)
        ? d
        : { ...d, completed: [...d.completed, theme.id] }
    );
    return true;
  }

  function completeOnboarding(p, pin) {
    // 아바타 미선택 시 이름 기반으로 하나 배정 (부모존에서 언제든 변경 가능)
    const seed = (p.name || "").split("").reduce((n, c) => n + c.charCodeAt(0), 0);
    const withAvatar = { ...p, avatar: p.avatar || AVATARS[seed % AVATARS.length] };
    // 연령 모드는 생년월 기반으로 useEffect에서 자동 계산된다.
    const { returnTo: _done, ...clean } = withAvatar;
    setProfile(clean);
    // 처음 화면에서 "부모 존 열기"로 들어와 가입했어도, 가입이 끝나면 부모 화면을 잠그고 홈으로 간다
    // (둘째 아이가 자기 프로필을 만들고 나면 부모 화면이 열려 있었다).
    setZone("kids");
    setGuardUnlocked(false);
    setSettings((s) => ({ ...s, ageMode: ageModeForProfile(withAvatar), ...(pin ? { pin, pinResetAt: null } : {}) }));
  }

  // 탭 반짝임 효과 — 누르는 곳마다 별이 튄다 (아이용 즐거움)
  useEffect(() => {
    const layer = document.createElement("div");
    layer.className = "fx-layer";
    document.body.appendChild(layer);
    const SEL =
      "button,.big-tile,.learn-card,.rec-card,.act-card,.parent-banner,.coll-item,.hd-ava,.polaroid,.decor-slot,.sparks-way";
    function onDown(e) {
      const t = e.target.closest && e.target.closest(SEL);
      if (!t || t.disabled) return;
      sparkleBurst(e.clientX, e.clientY, layer);
      sfx.tap();
    }
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      layer.remove();
    };
  }, []);

  useEffect(() => {
    // 무료 서버가 잠에서 깨는 동안 첫 요청이 실패할 수 있다. 실패하면 홈이 비어 있는 채로 남던 것을
    // 몇 번 다시 시도한다(1·2·4·8·15초 간격).
    let alive = true;
    let timer;
    const delays = [1000, 2000, 4000, 8000, 15000];
    const load = (i) =>
      fetch("/api/activities")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d) => {
          if (!alive) return;
          configureAccounts(d?.features?.accounts || null); // 서버에 SUPABASE_* 설정이 없으면 null → 계정 기능 꺼짐
          setData(d);
          saveActivities(d);
          setDataStatus("ready");
        })
        .catch(() => {
          if (!alive) return;
          if (i < delays.length) timer = setTimeout(() => load(i + 1), delays[i]);
          else setDataStatus("failed"); // 30초 넘게 못 받았다 — 스켈레톤을 계속 돌리지 않고 다시 시도를 보여 준다
        });
    setDataStatus("loading");
    load(0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [loadTry]);
  // 첫 화면이 뜬 뒤 한가할 때 나머지 화면을 하나씩 받아 둔다. 눌렀을 때 기다리지 않게.
  const onboarded = !!profile.onboarded;
  useEffect(() => {
    let alive = true;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    const t = setTimeout(() => {
      const queue = onboarded ? [...PRELOAD] : [Onboarding, ...PRELOAD];
      const next = () => {
        const screen = alive && queue.shift();
        if (screen) screen.preload().catch(() => {}).then(() => idle(next));
      };
      idle(next);
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [onboarded]);
  const retryLoad = () => setLoadTry((n) => n + 1);

  // 앱이 가려지면(다른 앱으로 전환·화면 끔) 부모 존을 다시 잠근다. 부모가 연 채로 폰을 내려놓으면
  // 아이가 PIN 없이 부모 화면을 쓸 수 있었다.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      setGuardUnlocked(false);
      setZone((z) => (z === "parent" ? "kids" : z));
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  function openParent(tab = "today") {
    // 메일로 받은 로그인 코드를 넣던 중이었으면 그 자리로 돌아간다
    setParentTab(hasPendingLogin() ? "settings" : tab);
    if (guardUnlocked) {
      setZone("parent");
      return;
    }
    setPinOpen(true);
  }

  const pinGate = pinOpen ? (
    <PinGate
      savedPin={settings.pin}
      // 활동 목록을 아직 못 받았어도 로그인 기록이 있으면 메일 확인을 요구한다(연결을 끊어 계산 문제로 돌아가지 못하게).
      emailReset={(dataStatus !== "ready" || data.features?.accounts) && hasStoredLogin() ? emailReset : null}
      onSetPin={(pin, meta) => {
        viaForgotRef.current = !!meta?.viaForgot;
        // PIN이 없는 상태에서 새로 정할 때는 남아 있던 재설정 경고를 지우지 않는다(계산 문제로 연 사람이 잠금을 풀고
        // 다시 정하는 식으로 경고를 지울 수 있었다). 경고는 PIN으로 연 설정 화면에서만 지워진다.
        // 부모 메일로 확인하고 정한 것은 부모이므로 경고를 지운다.
        const at = meta?.viaForgot ? new Date().toISOString() : null;
        setSettings((s) => ({ ...s, pin, pinResetAt: meta?.viaEmail ? null : at || s.pinResetAt || null }));
      }}
      onUnlock={() => {
        setPinOpen(false);
        setForgotSession(viaForgotRef.current);
        viaForgotRef.current = false;
        if (pinThen && pinThen.switchTo) {
          // 부모 존은 열지 않고 프로필 전환만 한다
          const id = pinThen.switchTo;
          setPinThen(null);
          switchKid(id);
          return;
        }
        if (pinThen === "addKid") {
          // 부모 존은 열지 않고 아이 추가만 한다
          setPinThen(null);
          addKid();
          return;
        }
        setGuardUnlocked(true);
        setSplash(false);
        setZone("parent");
      }}
      onClose={() => {
        setPinOpen(false);
        setPinThen(null);
      }}
    />
  ) : null;

  // 보관하는 대화는 활동당 40개로 잘리므로, 하루 사용량은 기록에서 세지 않고
  // 별도 카운터로 누적한다. (기록에서 세면 부모의 하루 제한이 무력해진다)
  const addUser = (id, msg) => {
    setHistories((h) => ({
      ...h,
      [id]: [...(h[id] || []), msg].slice(-MAX_STORED_MESSAGES),
    }));
    setRewards((r0) => {
      const r = rollDay(r0);
      return countOne(r);
    });
  };
  const addBot = (id, msg) =>
    setHistories((h) => ({
      ...h,
      [id]: [...(h[id] || []), msg].slice(-MAX_STORED_MESSAGES),
    }));
  const addSafety = (ev) => setSafety((s) => [ev, ...s].slice(0, 100));
  // 대화 기록에 남지 않는 AI 사용(미션 확인, 그림 만들기)도 하루 대화 횟수에 1번으로 센다.
  const countOne = (r) => ({
    ...r,
    msgsToday: (r.msgsToday || 0) + 1,
    msgsTotal: Math.max(r.msgsTotal || 0, userCount(histories), r.msgsToday || 0) + 1,
  });
  const countMessage = () =>
    setRewards((r0) => {
      const r = rollDay(r0);
      return countOne(r);
    });

  const listKnown = data.activities.length > 0; // 지난번 목록이라도 있으면 홈을 바로 보여 준다
  const openActivity = (a) => setView({ name: "session", activity: a });
  const stars = rewards.balance; // 별 잔액 (미션으로 획득, 꾸미기로 소모)
  const usedToday = rollDay(rewards).msgsToday || 0; // 오늘 보낸 메시지 수
  const limitReached = !!settings.limitPerDay && usedToday >= settings.limitPerDay;
  const history =
    view.name === "session" && view.activity
      ? histories[view.activity.id] || []
      : [];
  // 온보딩 프로필을 AI 개인화용으로 변환 (관심사 id → 한글 라벨)
  const persona = {
    name: profile.name,
    age: computeAge(profile) ?? profile.age,
    interests: (profile.interests || [])
      .map((id) => INTERESTS.find((x) => x.id === id)?.label)
      .filter(Boolean),
  };
  const showTab =
    zone === "kids" &&
    (view.name === "home" ||
      view.name === "collection" ||
      view.name === "missions");

  if (splash) {
    return (
      <div className="app">
        <Splash onStart={dismissSplash} onParent={() => openParent()} />
        {pinGate}
      </div>
    );
  }

  if (!profile.onboarded) {
    // 이미 등록된 아이가 있으면 "새 아이 추가"를 취소하고 돌아갈 수 있다. 취소할 길이 없으면
    // 실수로 누른 아이가 빈 프로필에 갇히고, 새로고침해도 그대로였다.
    const back = profile.returnTo;
    const returnTo =
      back && back !== activeKid && kids[back]?.profile?.onboarded
        ? back
        : Object.keys(kids).find((id) => id !== activeKid && kids[id]?.profile?.onboarded);
    return (
      <div className="app">
        <Suspense fallback={<div className="screen-wait" aria-busy="true" />}>
        <Onboarding
          needPin={!settings.pin}
          onDone={completeOnboarding}
          onCancel={returnTo ? () => cancelAddKid(returnTo) : undefined}
          accountEntry={
            // 아이가 아직 없는 새 기기에서만(형제를 추가하는 중에는 이미 부모 화면에서 할 수 있다)
            data.features?.accounts && !returnTo
              ? (onStart) => <AccountPanel buildStore={buildStore} onStart={onStart} />
              : null
          }
          onRestore={({ user, rev, data: saved }, pin) => {
            const next = applySnapshot(buildStore(), saved);
            next.settings = { ...next.settings, pin, pinResetAt: null };
            replaceStore(next);
            writeSync(user, rev, buildSnapshot(next));
            window.location.reload();
          }}
        />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="app">
      {storageIssue === "conflict" && (
        <div className="storage-banner" role="alert">
          다른 창에서 기록이 바뀌었어요. 새로고침하면 최신 기록으로 이어져요.
          <button onClick={() => window.location.reload()}>새로고침</button>
        </div>
      )}
      <div className="screens">
        <Suspense fallback={<div className="screen-wait" aria-busy="true" />}>
        {zone === "kids" && view.name === "home" && (
          <KidsHome
            categories={data.categories}
            activities={visibleActivities}
            ageMode={settings.ageMode}
            stars={stars}
            name={profile.name}
            avatar={profile.avatar}
            interests={profile.interests}
            kidList={kidList}
            onSwitchKid={requestSwitchKid}
            onAddKid={requestAddKid}
            onPickCategory={(c) => setView({ name: "list", category: c })}
            onPickActivity={openActivity}
            onParent={() => openParent()}
            onEditProfile={() => openParent("kid")}
            onVoice={() => setView({ name: "voice" })}
            onStars={() => setSparksOpen(true)}
            onCollection={() => setView({ name: "history" })}
            onImageMaker={() => setView({ name: "image" })}
            onBadges={() => setView({ name: "badges" })}
            imageEnabled={!!data.features?.image}
            loading={!listKnown && dataStatus !== "ready"}
            waking={listKnown && dataStatus !== "ready"}
            failed={dataStatus === "failed"}
            onRetry={retryLoad}
          />
        )}

        {zone === "kids" && view.name === "list" && (
          <ActivityList
            category={view.category}
            activities={visibleActivities}
            ageMode={settings.ageMode}
            onBack={() => setView({ name: "home" })}
            onPick={openActivity}
          />
        )}

        {zone === "kids" && view.name === "collection" && (
          <CollectionHub
            decor={decor}
            stickers={stickers}
            stars={stars}
            onOpenTheme={(id) => {
              setDecorTheme(id);
              setView({ name: "decor" });
            }}
            onStickers={() => setView({ name: "stickers" })}
          />
        )}

        {zone === "kids" && view.name === "history" && (
          <Collection
            activities={data.activities}
            loading={!listKnown && dataStatus !== "ready"}
            failed={dataStatus === "failed"}
            onRetry={retryLoad}
            histories={histories}
            usedToday={usedToday}
            name={profile.name}
            stars={stars}
            onPick={openActivity}
            onBack={() => setView({ name: "home" })}
          />
        )}

        {zone === "kids" && view.name === "voice" && (
          <Speak
            activity={data.activities.find((a) => a.id === "learn_ask")}
            serverStt={!!data.features?.stt}
            waking={dataStatus !== "ready"}
            loadFailed={dataStatus === "failed"}
            onRetryLoad={retryLoad}
            history={histories["learn_ask"] || []}
            histories={histories}
            usedToday={usedToday}
            settings={settings}
            persona={persona}
            voice={settings.voice}
            // 10세 미만은 음성 통화, 10세 이상은 텍스트 챗이 기본 (기획서 3장)
            defaultMode={settings.ageMode === "kid" ? "text" : "voice"}
            onSetVoice={(v) => setSettings((s) => ({ ...s, voice: v }))}
            onUserMessage={addUser}
            onBotMessage={addBot}
            onSafety={addSafety}
            onBack={() => setView({ name: "home" })}
          />
        )}

        {zone === "kids" && view.name === "session" && view.activity && (
          <Session
            activity={view.activity}
            history={history}
            histories={histories}
            usedToday={usedToday}
            settings={settings}
            persona={persona}
            onBack={() =>
              setView({
                name: "list",
                category: data.categories.find(
                  (c) => c.id === view.activity.category
                ),
              })
            }
            onUserMessage={addUser}
            onBotMessage={addBot}
            onSafety={addSafety}
          />
        )}

        {zone === "kids" && view.name === "missions" && (
          <MissionBoard
            name={profile.name}
            rewards={rewards}
            parentMissions={parentMissions}
            persona={persona}
            limitReached={limitReached}
            onCountMessage={countMessage}
            onSafety={addSafety}
            onComplete={completeMission}
            onClaimAttendance={claimAttendance}
            onOpenChest={openChest}
            onCollection={() => setView({ name: "collection" })}
          />
        )}

        {zone === "kids" && view.name === "image" && (
          <ImageMaker
            enabled={!!data.features?.image}
            limitPerDay={limitReached ? settings.limitPerDay : null}
            onCountMessage={countMessage}
            onSafety={addSafety}
            onBack={() => setView({ name: "home" })}
          />
        )}

        {zone === "kids" && view.name === "badges" && (
          <BadgeBook badges={badges} onBack={() => setView({ name: "home" })} />
        )}

        {zone === "kids" && view.name === "stickers" && (
          <StickerBook
            stickers={stickers}
            onBack={() => setView({ name: "collection" })}
          />
        )}

        {zone === "kids" && view.name === "decor" && (
          <DecorRoom
            decor={decor}
            balance={rewards.balance}
            onPlace={placeDecor}
            onSetTheme={setDecorTheme}
            onComplete={completeCollection}
            onBack={() => setView({ name: "collection" })}
          />
        )}

        {zone === "parent" && (
          <ParentZone
            key={activeKid}
            tab={parentTab}
            onTab={setParentTab}
            kidList={kidList}
            onSwitchKid={(id) => switchKid(id, { stay: true })}
            onAddKid={requestAddKid}
            feedbackUrl={data.features?.feedbackUrl || null}
            activities={data.activities}
            histories={histories}
            usedToday={usedToday}
            safety={safety}
            notices={notices}
            onClearNotices={() => setNotices([])}
            settings={settings}
            storageIssue={storageIssue}
            settingsPanel={
              <Settings
                settings={settings}
                version={APP_VERSION}
                kidName={profile.name}
                onSetSound={(v) => setSettings((s) => ({ ...s, sound: v }))}
                onSetNotifyMissions={(v) => setSettings((s) => ({ ...s, notifyMissions: v }))}
                onSaveLimit={(val) => setSettings((s) => ({ ...s, limitPerDay: val }))}
                onSetVoice={(v) => setSettings((s) => ({ ...s, voice: v }))}
                onSetPin={(pin) =>
                  setSettings((s) => ({ ...s, pin, pinResetAt: forgotSession ? s.pinResetAt : null }))
                }
                canRemovePin={!forgotSession}
                onClear={() => {
                  // 이 아이의 것만 지운다. 하루 대화 횟수 제한은 기기 전체(모든 아이) 설정이라 건드리지 않는다
                  // (예전에는 한 아이의 기록을 지우면 모든 아이의 제한이 풀렸다).
                  setHistories({});
                  setRewards((r) => ({ ...r, msgsTotal: 0 }));
                  setSafety([]);
                  setNotices([]); // 확인 문구가 약속한 '알림'도 실제로 지운다
                }}
              />
            }
            accountPanel={
              data.features?.accounts ? (
                <AccountPanel buildStore={buildStore} />
              ) : null
            }
            profile={profile}
            rewards={rollDay(rewards)}
            parentMissions={parentMissions}
            onAddMission={addParentMission}
            onRemoveMission={removeParentMission}
            onBack={() => {
              // 부모 존을 나가면 다시 잠근다. 안 그러면 아이가 부모 탭을 눌러
              // PIN 없이 재진입해 기록 열람·설정 변경·PIN 삭제까지 할 수 있다.
              setGuardUnlocked(false);
              setZone("kids");
            }}
            onSaveProfile={(patch) =>
              // 생년월이 바뀌면 연령 모드는 useEffect가 자동으로 다시 계산한다.
              setProfile((p) => ({ ...p, ...patch }))
            }
          />
        )}

        </Suspense>
      </div>

      {showTab && (
        <nav className="tab-bar">
          <button
            className={`tab ${view.name === "home" ? "active" : ""}`}
            onClick={() => setView({ name: "home" })}
          >
            <svg className="tab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 11l8-7 8 7" />
              <path d="M6 10v9h12v-9" />
            </svg>
            <span>홈</span>
          </button>
          <button
            className={`tab ${view.name === "missions" ? "active" : ""}`}
            onClick={() => setView({ name: "missions" })}
          >
            <svg className="tab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="9" r="5" />
              <path d="M9 13.5L7.5 21 12 18.5 16.5 21 15 13.5" />
            </svg>
            <span>미션</span>
          </button>
          <button
            className={`tab speak ${view.name === "voice" ? "active" : ""}`}
            onClick={() => setView({ name: "voice" })}
          >
            <span className="tab-speak-ring">
              <svg className="tab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
              </svg>
            </span>
            <span>말하기</span>
          </button>
          <button
            className={`tab ${view.name === "collection" ? "active" : ""}`}
            onClick={() => setView({ name: "collection" })}
          >
            <svg className="tab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="6" width="16" height="14" rx="2" />
              <path d="M4 10h16M9 6V4h6v2" />
            </svg>
            <span>꾸미기</span>
          </button>
          <button className="tab" onClick={() => openParent()}>
            <svg className="tab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="8" r="3" />
              <circle cx="17" cy="9" r="2.4" />
              <path d="M3.5 19a5.5 5.5 0 0 1 11 0M14.5 19a4 4 0 0 1 6 0" />
            </svg>
            <span>부모님</span>
          </button>
        </nav>
      )}

      {pinGate}

      {sparksOpen && (
        <SparksSheet
          stars={stars}
          onGo={() => {
            setSparksOpen(false);
            setView({ name: "missions" });
          }}
          onClose={() => setSparksOpen(false)}
        />
      )}
    </div>
  );
}
