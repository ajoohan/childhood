// 자동 저장: 부모가 로그인한 기기의 진행 상황을 계정에 알아서 올린다.
//
// 이 기기에서 부모가 한 번 "저장"하거나 "불러오기"한 뒤에만 켜진다. 로그인하자마자 올리면, 새 기기의 빈 기록이
// 계정의 기록을 덮어쓸 수 있다. 기기는 마지막으로 계정과 같았던 때의 번호(rev)를 기억하고, 다른 기기가 그 사이
// 저장했으면(ConflictError) 덮어쓰지 않고 멈춘다. 무엇을 남길지는 부모가 부모 화면에서 고른다.
import { ConflictError, accountsEnabled, getSession, hasConsented, hasStoredLogin, loadAccountState, saveAccountState } from "./account.js";
import { buildSnapshot, canonical } from "./snapshot.js";

const SYNC_KEY = "childhood_sync"; // { user, rev, hash, conflict }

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
export function writeSync(user, rev, snap) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ user, rev, hash: snapshotHash(snap) }));
  } catch {}
}
export function clearSync() {
  try {
    localStorage.removeItem(SYNC_KEY);
  } catch {}
}

export const autoSaveOn = () => accountsEnabled() && hasStoredLogin() && !!readSync() && !readSync().conflict;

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
    if (consented !== user) {
      if (!(await hasConsented())) return "off"; // 약관이 바뀌었다 — 부모 화면에서 다시 동의받는다
      consented = user;
    }
    try {
      writeSync(user, await saveAccountState(sync.rev, snap), snap);
      return "saved";
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      // 저장은 됐는데 응답을 못 받았던 경우라면 계정의 기록이 우리 것과 같다. 충돌이 아니다.
      const latest = await loadAccountState();
      if (latest && snapshotHash(latest.data) === snapshotHash(snap)) {
        writeSync(user, latest.rev, snap);
        return "saved";
      }
      localStorage.setItem(SYNC_KEY, JSON.stringify({ ...sync, conflict: true }));
      return "conflict";
    }
  } catch {
    return "failed";
  } finally {
    running = false;
  }
}
