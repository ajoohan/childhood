// 부모 계정(Supabase) 얇은 래퍼. 계정 기능이 꺼져 있으면(서버에 SUPABASE_* 설정 없음) 이 파일은 불러오지도 않는다.
// supabase-js는 무거워서 계정 화면을 열 때 처음 불러온다(동적 import).
//
// 로그인은 비밀번호 없이 이메일로 받은 6자리 코드로만 한다. 메일 속 링크 로그인은 쓰지 않는다:
//  - 메일 앱 안의 브라우저에서 링크가 열리면 요청한 브라우저와 달라 로그인이 이어지지 않는다.
//  - 링크로 들어온 로그인은 동의를 기록하는 단계를 거치지 않는다(동의는 코드 확인 직후에 기록한다).
//  - 링크는 주소에 로그인 정보를 싣고 온다. 아이가 쓰는 화면의 주소창·방문 기록에 남기지 않는다(scrubAuthHash).
// 그래서 Supabase 메일 템플릿에는 링크를 빼고 코드({{ .Token }})만 넣는다(docs/parent-accounts.md).

// 동의 문서의 버전. 문구를 바꾸면 버전도 올려서, 이전에 동의한 사람에게 다시 받게 한다.
// "draft": 법률 검토 전의 초안이다. 정식 서비스 전에 전문가 검토를 거친 문구와 버전으로 바꾼다.
export const CONSENT_VERSION = "2026-12-draft";
export const CONSENT_DOCS = ["terms", "privacy", "overseas_transfer"];

export class ConflictError extends Error {
  constructor() {
    super("conflict");
    this.name = "ConflictError";
  }
}

// 로그인 코드를 요청해 둔 상태인가(AccountPanel이 이 탭에 적어 둔다)
export const PENDING_KEY = "childhood_acct_pending";
export function hasPendingLogin() {
  try {
    return !!sessionStorage.getItem(PENDING_KEY);
  } catch {
    return false;
  }
}

const AUTH_KEY = "childhood_auth";
let cfg = null;
let clientPromise = null;

export function configureAccounts(config) {
  if (cfg && config && cfg.url === config.url && cfg.key === config.key) return;
  cfg = config && config.url && config.key ? config : null;
  clientPromise = null;
}

export const accountsEnabled = () => !!cfg;

// 이 기기에 로그인 기록이 있는가. supabase-js를 불러오지 않고 안다(로그인하지 않은 대부분의 기기는 받을 필요가 없다).
export function hasStoredLogin() {
  try {
    return localStorage.getItem(AUTH_KEY) != null;
  } catch {
    return false;
  }
}

// PIN을 메일 코드로 다시 정할 수 있는 부모의 이메일. 이 기기에 로그인이 없으면 null.
// 로그인 기록은 있는데 지금 확인할 수 없으면(연결 끊김) 던진다 — 비행기 모드로 계산 문제 쪽으로 돌아가지 못하게.
export async function resetEmail() {
  if (!hasStoredLogin()) return null;
  if (!cfg) throw new Error("network"); // 서버 설정을 아직 못 받았다(깨어나는 중이거나 연결 끊김)
  const s = await getSession();
  if (s?.user?.email) return s.user.email;
  if (hasStoredLogin()) throw new Error("network");
  return null;
}

function client() {
  if (!cfg) return Promise.reject(new Error("accounts disabled"));
  if (!clientPromise) {
    clientPromise = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(cfg.url, cfg.key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false, // 링크 로그인은 쓰지 않는다(위 설명)
          storageKey: AUTH_KEY, // 아이 기록(banjjaktalk_v2)과 섞이지 않는 별도 키
        },
      })
    );
  }
  return clientPromise;
}

// 메일의 링크로 들어왔을 때 주소에 실려 온 로그인 정보(#access_token=…)나 오류 표시를 지운다. 쓰지 않는 값이다.
export function scrubAuthHash(loc = window.location, hist = window.history) {
  if (!/(^|[#&])(access_token|refresh_token|error_code|error_description)=/.test(loc.hash || "")) return false;
  hist.replaceState(null, "", loc.pathname + loc.search);
  return true;
}

// 이 계정 기능이 던지는 오류를 화면용 분류로 바꾼다. Supabase가 주는 오류 코드를 먼저 보고, 없으면 문구로 가린다.
const CODE_KINDS = {
  otp_expired: "bad_code",
  email_address_invalid: "bad_email",
  email_address_not_authorized: "not_allowed", // 기본 메일 발송은 프로젝트 구성원 주소로만 보낸다
  signup_disabled: "not_allowed",
  email_provider_disabled: "not_allowed",
  otp_disabled: "not_allowed",
  user_banned: "not_allowed",
};
export function errorKind(e) {
  if (e?.name === "ConflictError") return "conflict";
  const msg = String(e?.message || e || "").toLowerCase();
  const code = String(e?.code || "");
  if (msg === "snapshot too large") return "too_large";
  if (e?.status === 429 || code.startsWith("over_") || msg.includes("rate limit") || msg.includes("too many") || msg.includes("security purposes"))
    return "rate_limit";
  if (CODE_KINDS[code]) return CODE_KINDS[code];
  if (msg.includes("failed to fetch") || msg.includes("network") || msg.includes("load failed")) return "network";
  if (msg.includes("token") && (msg.includes("expired") || msg.includes("invalid"))) return "bad_code";
  if (msg.includes("not allowed") || msg.includes("not authorized")) return "not_allowed";
  return "unknown";
}

export async function getSession() {
  const c = await client();
  const { data } = await c.auth.getSession();
  return data?.session || null;
}

// 로그인 상태가 바뀔 때마다 콜백. 해제 함수를 돌려준다.
export async function onAuthChange(cb) {
  const c = await client();
  const { data } = c.auth.onAuthStateChange((_event, session) => cb(session || null));
  return () => data.subscription.unsubscribe();
}

export async function sendLoginCode(email) {
  const c = await client();
  const { error } = await c.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyLoginCode(email, token) {
  const c = await client();
  const { data, error } = await c.auth.verifyOtp({ email, token, type: "email" });
  if (error) throw error;
  return data.session;
}

// 로그아웃. supabase-js는 연결 오류를 던지지 않고 {error}만 돌려주며 이 기기의 로그인을 그대로 둔다.
// 그러면 화면은 "로그아웃했어요"인데 다시 열면 로그인돼 있었다. 서버 쪽이 실패하면 이 기기에서만이라도 지운다.
export async function signOut() {
  const c = await client();
  const { error } = await c.auth.signOut();
  if (error) {
    const local = await c.auth.signOut({ scope: "local" });
    if (local?.error) throw local.error;
  }
}

// 이미 이 버전에 동의한 기록이 있으면 다시 쓰지 않는다. 없는 문서만 추가한다.
export async function recordConsents() {
  const c = await client();
  const { data, error } = await c.from("consents").select("document, version");
  if (error) throw error;
  const have = new Set((data || []).filter((r) => r.version === CONSENT_VERSION).map((r) => r.document));
  const rows = CONSENT_DOCS.filter((d) => !have.has(d)).map((document) => ({ document, version: CONSENT_VERSION }));
  if (!rows.length) return;
  const { error: e2 } = await c.from("consents").insert(rows);
  if (e2) throw e2;
}

export async function hasConsented() {
  const c = await client();
  const { data, error } = await c.from("consents").select("document, version");
  if (error) throw error;
  const have = new Set((data || []).filter((r) => r.version === CONSENT_VERSION).map((r) => r.document));
  return CONSENT_DOCS.every((d) => have.has(d));
}

// 계정에 저장된 스냅샷: { rev, data, updatedAt } 또는 null(아직 저장한 적 없음)
export async function loadAccountState() {
  const c = await client();
  const { data, error } = await c.from("account_state").select("rev, data, updated_at").maybeSingle();
  if (error) throw error;
  return data ? { rev: data.rev, data: data.data, updatedAt: data.updated_at } : null;
}

// 내가 마지막으로 본 rev(처음이면 0)를 함께 보낸다. 다른 기기가 먼저 저장했으면 ConflictError.
export async function saveAccountState(expectedRev, snapshot) {
  const c = await client();
  const { data, error } = await c.rpc("save_account_state", { expected_rev: expectedRev, new_data: snapshot });
  if (error) {
    if (error.code === "PT409" || /conflict/i.test(error.message || "")) throw new ConflictError();
    throw error;
  }
  return data; // 새 rev
}

export async function deleteMyAccount() {
  const c = await client();
  const { error } = await c.rpc("delete_my_account");
  if (error) throw error;
  await c.auth.signOut({ scope: "local" }).catch(() => {});
}

// 부모에게 보여 줄 오류 문구. 계정 화면(AccountPanel)과 PIN 화면이 함께 쓴다.
export const MESSAGES = {
  rate_limit: "메일을 너무 자주 요청했어요. 잠시 뒤에 다시 해 주세요.",
  bad_code: "코드가 맞지 않거나 만료됐어요. 다시 확인하거나 새 코드를 받아 주세요.",
  bad_email: "이메일 주소를 다시 확인해 주세요.",
  too_large: "기록이 너무 커서 계정에 저장할 수 없어요.",
  network: "연결이 불안정해요. 인터넷을 확인하고 다시 해 주세요.",
  not_allowed: "지금은 이 이메일로 가입할 수 없어요.",
  conflict: "다른 기기에서 더 최근에 저장했어요. 계정에서 불러오거나, 이 기기의 기록으로 덮어쓸 수 있어요.",
  unknown: "잘 안 됐어요. 잠시 뒤에 다시 해 주세요.",
};
export const explainAccountError = (e) => MESSAGES[errorKind(e)] || MESSAGES.unknown;
