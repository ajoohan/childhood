// 서버가 바로 그려 주는 두 화면: 서비스 소개(/about)와 운영 상태(/ops). 앱(JS)을 받지 않아 빠르고, 앱이 고장 나도 열린다.
import { createHash, timingSafeEqual } from "node:crypto";
import { KIND } from "./alerts.js";

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const page = ({ title, desc = "", body, noindex = false, refresh = 0 }) => `<!doctype html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>${desc ? `<meta name="description" content="${esc(desc)}">` : ""}${noindex ? '<meta name="robots" content="noindex">' : ""}
${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ""}<link rel="icon" type="image/svg+xml" href="/favicon.svg"><meta name="theme-color" content="#F7EFFF">
<style>
*{box-sizing:border-box;margin:0}body{font:16px/1.65 Pretendard,system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#3A2A5C;background:linear-gradient(#FFFDEF,#F7EFFF 420px) no-repeat #F7EFFF;word-break:keep-all;overflow-wrap:anywhere}
main{max-width:680px;margin:0 auto;padding:36px 20px 64px}h1{font-size:28px;line-height:1.35;letter-spacing:-.5px;text-wrap:balance}h2{font-size:20px;margin:36px 0 12px}
p+p{margin-top:8px}.lead{margin-top:12px;font-size:17px;color:#5E5080}a{color:#6A46AD}
.card{background:#fff;border:1px solid #EDE6F5;border-radius:16px;padding:18px 20px;margin-top:16px}.card h2{margin:0 0 8px}
.now{display:flex;gap:14px;align-items:flex-start}.dot{flex:none;width:14px;height:14px;margin-top:9px;border-radius:50%;background:#2E9E62}.dot.warn{background:#E39A12}.dot.bad{background:#D64560}
.now h1{font-size:24px}.do{margin-top:8px;font-weight:600}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 18px}dt{color:#6F6288}dt .small{display:block}dd{text-wrap:balance;text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
ul{padding-left:20px}li+li{margin-top:6px}.acts{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px}.acts li{margin:0;background:#fff;border:1px solid #EDE6F5;border-radius:999px;padding:7px 14px;font-size:15px}
.btn{display:inline-block;margin-top:22px;padding:13px 26px;border-radius:999px;background:#7C59BA;color:#fff;font-weight:700;text-decoration:none}.btn.alt{background:#fff;color:#6A46AD;border:1px solid #D9CFEA;margin-left:8px}
.small{font-size:14px;color:#6F6288}.bar{height:10px;border-radius:9px;background:#EDE6F5;overflow:hidden;margin:10px 0 4px}.bar i{display:block;height:100%;background:#7C59BA}
</style></head><body><main>${body}</main></body></html>`;

// ── 서비스 소개. 앱이 실제로 하는 일만 적는다(tests/claims.test.js가 이 파일도 검사한다).
export function aboutPage({ activities, contact }) {
  const mail = contact?.startsWith("mailto:");
  return page({
    title: "Childhood 서비스 소개",
    desc: "만 1~13세 아이를 위한 한국어 AI 학습 도우미 Childhood가 하는 일과 안전 장치를 소개합니다.",
    body: `
<h1>아이의 질문에 다정하게 답하는 AI 학습 도우미</h1>
<p class="lead">Childhood는 만 1~13세 아이를 위한 한국어 서비스예요. 도우미 ‘별이’가 아이 나이에 맞춰 이야기하고, 배우고, 마음을 나눠요. 지금은 테스트 기간이라 모든 기능이 무료예요.</p>
<a class="btn" href="/">직접 써 보기</a>${contact ? `<a class="btn alt" href="${esc(contact)}"${mail ? "" : ' target="_blank" rel="noopener noreferrer"'}>문의하기</a>` : ""}
<h2>아이가 하는 활동</h2>
<ul class="acts">${activities.map((a) => `<li>${esc(a.emoji)} ${esc(a.title)}</li>`).join("")}</ul>
<p class="small" style="margin-top:12px">나이에 따라 보이는 활동이 달라요. 미션을 하면 별을 받고, 별로 방과 숲 같은 장소를 꾸며요.</p>
<h2>안전을 위해 하는 일</h2>
<ul>
<li>아이가 보내는 말마다 안전을 먼저 확인하고, 그다음에 답을 보여 줘요.</li>
<li>마음이 힘들어 보이면 청소년 상담전화 1388을 알려 주고, 부모님 화면에 알림을 남겨요.</li>
<li>부모님 화면은 PIN으로 잠겨요. 하루 대화 횟수를 정할 수 있어요.</li>
<li>광고가 없고, 아이 화면에는 결제가 없어요.</li>
</ul>
<p class="small" style="margin-top:12px">AI는 틀릴 수 있고, 안전 확인도 모든 경우를 막지는 못해요. 어린아이는 어른이 곁에서 함께 써 주세요.</p>
<h2>기록과 개인정보</h2>
<ul>
<li>아이 정보와 대화 기록은 쓰는 기기의 브라우저에 저장해요.</li>
<li>답을 만들기 위해 대화 내용이 AI 서비스(Anthropic, 미국)로 전달돼요.</li>
</ul>`,
  });
}

// ── 운영 상태
const KST = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
const when = (at) => (at ? KST.format(new Date(at)) : "아직 없음");
const NAME = { chat: "별이의 답", safety: "안전 확인" };

// 지금 상태를 한 문장과 할 일로. 순서대로: 키 없음 → 풀리지 않은 문제 → 상한 → 아직 모름 → 정상
export function opsVerdict({ chat, lastError, okAt = {}, used = 0, cap = 0 }) {
  if (!chat) return { level: "bad", title: "채팅이 안 돼요", todo: "AI 키가 없어요. Render › childhood › Environment에 ANTHROPIC_API_KEY를 넣어 주세요." };
  const ok = lastError && okAt[lastError.where];
  if (lastError && !(ok && ok > lastError.at))
    return { level: lastError.where === "chat" ? "bad" : "warn", title: `${NAME[lastError.where] || "서비스"}에 문제가 있어요`, todo: KIND[lastError.kind] || KIND.other };
  if (cap > 0 && used >= cap) return { level: "bad", title: "오늘 전체 대화 횟수를 다 썼어요", todo: "한국 시간 자정에 다시 열려요. 늘리려면 Render의 RL_GLOBAL_PER_DAY를 올려 주세요." };
  if (!okAt.chat) return { level: "warn", title: "서버는 켜져 있고, 대화는 아직 확인 전이에요", todo: "앱에서 별이에게 한 번 말을 걸고 이 화면을 새로고침해 주세요." };
  return { level: "ok", title: "잘 되고 있어요", todo: "" };
}

export function opsPage(s) {
  const v = opsVerdict(s);
  const row = (name, on, how) => `<dt>${name}${on ? "" : `<span class="small">${how}</span>`}</dt><dd>${on ? "켜짐" : "꺼짐"}</dd>`;
  const mid = s.firstMs?.length ? [...s.firstMs].sort((a, b) => a - b)[s.firstMs.length >> 1] : null;
  const usage = s.detail
    ? `<div class="card"><h2>오늘 사용량</h2><p><b>${s.used}번</b> / 하루 상한 ${s.cap}번</p>
<div class="bar"><i style="width:${s.cap ? Math.min(100, (s.used / s.cap) * 100) : 0}%"></i></div>
<dl style="margin-top:12px"><dt>답이 시작되기까지</dt><dd>${mid == null ? "아직 없음" : `${(mid / 1000).toFixed(1)}초`}</dd><dt>답한 횟수</dt><dd>${s.answered}번</dd><dt>답하지 못한 횟수</dt><dd>${s.failed}번</dd></dl>
<p class="small" style="margin-top:10px">서버가 켜진 뒤로 센 숫자예요. 서버가 잠들었다 깨면 0부터 다시 세요. 정확한 비용은 Anthropic 콘솔의 Usage에서 보세요.</p></div>`
    : s.locked
      ? `<div class="card"><h2>오늘 사용량</h2><p><a href="/ops/usage">운영자 비밀번호로 보기</a></p><p class="small">이름 칸에는 아무거나 넣어도 돼요.</p></div>`
      : `<div class="card"><h2>오늘 사용량</h2><p class="small">Render › childhood › Environment에 OPS_KEY(12자 이상)를 넣으면 비밀번호를 물은 뒤 여기에서 보여 줘요.</p></div>`;
  return page({
    title: `${v.title} · Childhood 운영 상태`,
    noindex: true,
    refresh: 60,
    body: `
<div class="now"><span class="dot ${v.level === "ok" ? "" : v.level}"></span><div><h1>${esc(v.title)}</h1>${v.todo ? `<p class="do">${esc(v.todo)}</p>` : ""}</div></div>
<div class="card"><h2>최근 기록</h2><dl>
<dt>서버가 켜진 때</dt><dd>${when(s.startedAt)}</dd>
<dt>마지막으로 답한 때</dt><dd>${when(s.okAt?.chat)}</dd>
<dt>마지막 문제</dt><dd>${s.lastError ? `${when(s.lastError.at)} · ${esc(NAME[s.lastError.where] || "")}` : "없음"}</dd></dl></div>
${usage}
<div class="card"><h2>설정</h2><dl>
${row("Slack 알림", s.on.slack, "SLACK_WEBHOOK_URL")}
${row("의견 보내기", s.on.feedback, "FEEDBACK_URL")}
${row("부모 계정", s.on.accounts, "SUPABASE_URL")}
${row("그림 만들기", s.on.image, "IMAGE_API_KEY")}
${row("서버 음성 인식", s.on.stt, "STT_API_KEY")}</dl></div>
<h2>바로 가기</h2><ul>
<li><a href="https://dashboard.render.com" rel="noopener noreferrer">Render</a> — 서버 다시 켜기, 환경변수</li>
<li><a href="https://console.anthropic.com" rel="noopener noreferrer">Anthropic 콘솔</a> — AI 키, 사용량, 월 한도</li>
<li><a href="/">앱 열기</a> · <a href="/about">서비스 소개</a></li></ul>
<p class="small" style="margin-top:20px">1분마다 새로 고쳐요. 아이의 말과 이름은 이 화면에 나오지 않아요.</p>`,
  });
}

// OPS_KEY는 짧으면 쓰지 않는다(누구나 열 수 있는 주소라 맞혀 볼 수 있다).
export function normalizeOpsKey(raw) {
  const v = typeof raw === "string" ? raw.trim() : "";
  return v.length >= 12 ? v : null;
}
export function opsAllowed(header, key) {
  const m = /^Basic ([A-Za-z0-9+/=]+)$/.exec(header || "");
  if (!m || !key) return false;
  const text = Buffer.from(m[1], "base64").toString("utf8");
  const given = createHash("sha256").update(text.slice(text.indexOf(":") + 1)).digest();
  return timingSafeEqual(given, createHash("sha256").update(key).digest());
}
