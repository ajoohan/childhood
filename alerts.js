// 운영 알림(Slack). 별이가 답을 못 하거나 하루 상한에 가까워지면 운영자에게 알린다.
//
// - 보내는 글은 이 파일의 정해진 문구와 숫자뿐이다. 아이의 말·이름·IP는 받지도 보내지도 않는다.
// - 웹훅 주소는 비밀번호와 같다. 환경변수 SLACK_WEBHOOK_URL로만 받고, 로그에도 찍지 않는다.
// - 알림이 실패해도 서비스에는 영향이 없다(기다리지 않고, 던지지 않는다).
// - 상태는 메모리에만 있다. 서버가 새로 켜지면 같은 문제를 다시 한 번 알릴 수 있다.

const SLACK_URL = /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9]+\/[A-Za-z0-9]+\/[A-Za-z0-9]+$/;

export function normalizeSlackUrl(raw) {
  const url = typeof raw === "string" ? raw.trim() : "";
  return SLACK_URL.test(url) ? url : null;
}

const WHERE = { chat: "별이의 답", safety: "안전 확인" };
export const KIND = {
  auth: "AI 키가 잘못됐어요. Render의 ANTHROPIC_API_KEY를 확인해 주세요.",
  permission: "AI 키에 권한이 없어요. Anthropic 콘솔에서 키를 확인해 주세요.",
  model_not_found: "이 키로 쓸 수 없는 모델이에요. Anthropic 콘솔에서 모델 사용 권한을 확인해 주세요.",
  bad_request: "AI가 요청을 거절해요. 크레딧이나 월 사용 한도를 다 썼을 수 있어요. Anthropic 콘솔의 Billing을 확인해 주세요.",
  rate_limit: "AI 요청이 너무 많아 거절되고 있어요. 월 사용 한도나 요청 한도에 걸렸을 수 있어요.",
  overloaded: "AI 서버가 붐벼요. 보통 저절로 풀려요.",
  server: "AI 서버에 문제가 있어요. 보통 저절로 풀려요.",
  other: "AI 서버에 연결되지 않아요.",
};
// 한 번만 나도 고쳐야 하는 설정 문제. 나머지는 요청 하나의 문제일 수 있어 연달아 나야 알린다.
const AT_ONCE = new Set(["auth", "permission", "model_not_found"]);
const IN_A_ROW = 3;
const COOLDOWN_MS = 6 * 60 * 60 * 1000; // 같은 문제는 6시간에 한 번만

export function createAlerts({ url, fetchImpl = (...a) => fetch(...a), now = Date.now } = {}) {
  const failing = { chat: 0, safety: 0 }; // 마지막 성공 뒤 연달아 난 실패 수
  const alerted = { chat: false, safety: false }; // 장애를 알렸고 아직 회복을 알리지 않았다
  const sentAt = new Map();

  function send(text) {
    if (!url) return;
    fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(5000),
    }).then(
      (r) => {
        if (!r.ok) console.error("slack alert: HTTP", r.status);
      },
      (e) => console.error("slack alert:", e.name)
    );
  }

  function once(key, text, every = COOLDOWN_MS) {
    const last = sentAt.get(key);
    if (last !== undefined && now() - last < every) return false;
    sentAt.set(key, now());
    send(text);
    return true;
  }

  return {
    enabled: !!url,
    // AI 호출이 실패했다. where: "chat" | "safety", kind: server.js의 upstreamErrorKind
    failed(where, kind) {
      failing[where] += 1;
      if (!AT_ONCE.has(kind) && failing[where] < IN_A_ROW) return;
      const note = where === "safety" ? " 그동안 대화는 이어지지만 위기 신호가 부모 알림에 남지 않아요." : "";
      if (once(`${where}:${kind}`, `🚨 Childhood: ${WHERE[where]}이(가) 안 돼요. ${KIND[kind] || KIND.other}${note}`)) alerted[where] = true;
    },
    // AI 호출이 성공했다. 알린 장애가 풀렸으면 한 번 알리고, 다시 나면 바로 알릴 수 있게 한다.
    ok(where) {
      failing[where] = 0;
      if (!alerted[where]) return;
      alerted[where] = false;
      for (const k of sentAt.keys()) if (k.startsWith(`${where}:`)) sentAt.delete(k);
      send(`✅ Childhood: ${WHERE[where]}이(가) 다시 잘 돼요.`);
    },
    // 하루 전체 사용량. 80%와 100%에서 하루 한 번씩.
    usage(day, used, cap) {
      if (!(cap > 0)) return;
      if (used >= cap) once(`cap:${day}`, `⛔ Childhood: 오늘 전체 대화 ${cap}번을 다 썼어요. 내일(한국 시간 자정)까지 모든 아이가 대화할 수 없어요. 늘리려면 Render의 RL_GLOBAL_PER_DAY를 올려 주세요.`, Infinity);
      else if (used >= cap * 0.8) once(`near:${day}`, `⚠️ Childhood: 오늘 전체 대화 ${cap}번 중 ${used}번을 썼어요.`, Infinity);
    },
    hello() {
      send("👋 Childhood: 알림이 연결됐어요. 확인했으면 Render에서 SLACK_ALERT_TEST를 지워 주세요.");
    },
  };
}
