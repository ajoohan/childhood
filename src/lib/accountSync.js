// 자동 저장: 부모가 로그인한 기기의 진행 상황을 계정에 알아서 올린다.
//
// 이 기기에서 부모가 한 번 "저장"하거나 "불러오기"한 뒤에만 켜진다. 로그인하자마자 올리면, 새 기기의 빈 기록이
// 계정의 기록을 덮어쓸 수 있다. 기기는 마지막으로 계정과 같았던 때의 번호(rev)를 기억하고, 다른 기기가 그 사이
// 저장했으면(ConflictError) 덮어쓰지 않고 멈춘다. 무엇을 남길지는 부모가 부모 화면에서 고른다.
import { ConflictError, accountsEnabled, getSession, hasConsented, hasStoredLogin, loadAccountState, saveAccountState } from "./account.js";
import { buildSnapshot, canonical } from "./snapshot.js";

// { user, rev, hash, kids: 계정에 있는 아이 id, pending: 보냈지만 결과를 모르는 저장들의 지문, conflict }
const SYNC_KEY = "childhood_sync";

// 같은 내용인지 견주기 위한 짧은 지문(FNV-1a). 보안용이 아니다.
export function snapshotHash(snap) {
  const text = JSON.stringify(canonical(snap));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}-${(h >>> 0).toString(36)}`;
}

export function readSync(userId) {
  try {
    const s = JSON.parse(localStorage.getItem(SYNC_KEY));
    if (s && typeof s.user === "string" && Number.isInteger(s.rev) && (userId === undefined || s.user === userId)) return s;
  } catch {}
  return null;
}
function put(sync) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(sync));
  } catch {}
}
export function writeSync(user, rev, snap) {
  put({ user, rev, hash: snapshotHash(snap), kids: Object.keys(snap.kids) });
}
export function clearSync() {
  try {
    localStorage.removeItem(SYNC_KEY);
  } catch {}
}

export const autoSaveOn = () => accountsEnabled() && hasStoredLogin() && !!readSync() && !readSync().conflict;

// 저장하고 이 기기의 기록을 맞춘다. 반환: 새 rev. 다른 기기가 먼저 저장했으면 ConflictError.
// 휴대폰은 앱이 가려지는 순간에 저장하므로 "저장은 됐는데 응답을 못 받는" 일이 흔하다. 보낸 것의 지문을 먼저 남겨 두고,
// 계정에 있는 기록이 그중 하나면 다른 기기가 아니라 우리가 저장한 것이다 — 그 번호에서 이어서 저장한다.
export async function saveTracked(user, rev, snap) {
  const hash = snapshotHash(snap);
  const sync = readSync(user);
  const pending = [...(sync?.pending || []), hash].slice(-5);
  if (sync) put({ ...sync, pending });
  let next;
  try {
    next = await saveAccountState(rev, snap);
  } catch (e) {
    if (!(e instanceof ConflictError)) throw e;
    const latest = await loadAccountState();
    const theirs = latest && snapshotHash(latest.data);
    if (!latest || !pending.includes(theirs)) throw e;
    next = theirs === hash ? latest.rev : await saveAccountState(latest.rev, snap);
  }
  writeSync(user, next, snap);
  return next;
}

let running = false;
let consented = null; // 이번 실행에서 동의를 확인한 부모

// 바뀐 것이 있으면 저장한다. 반환: "saved" | "same" | "conflict" | "off" | "failed"(다음 변경 때 다시 한다)
export async function autoSave(store) {
  if (running || !autoSaveOn()) return "off";
  running = true;
  try {
    const session = await getSession();
    const user = session?.user?.id;
    const sync = user ? readSync(user) : null;
    if (!sync || sync.conflict) return "off";
    const snap = buildSnapshot(store);
    if (snapshotHash(snap) === sync.hash) return "same";
    // 앱에는 아이를 지우는 기능이 없다. 계정에 있던 아이가 이 기기에 없으면 기기의 기록이 지워졌거나 깨진 것이다.
    // 올리면 하나 남은 백업까지 사라지므로 자동 저장을 끈다(부모가 불러오거나, 확인하고 저장하면 다시 켜진다).
    if ((sync.kids || []).some((id) => !snap.kids[id])) {
      clearSync();
      return "off";
    }
    if (consented !== user) {
      if (!(await hasConsented())) return "off"; // 약관이 바뀌었다 — 부모 화면에서 다시 동의받는다
      consented = user;
    }
    try {
      await saveTracked(user, sync.rev, snap);
      return "saved";
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      put({ ...sync, conflict: true });
      return "conflict";
    }
  } catch {
    return "failed";
  } finally {
    running = false;
  }
}
