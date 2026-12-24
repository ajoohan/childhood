// 표정을 바꿀 수 있는 마스코트 "별이". 홈·채팅 시안의 보라색 고글 로봇(public/img/mascot.webp)과 같은 캐릭터를
// 벡터로 그린 것이다. 감정은 고글 속 불빛 눈과 입으로 보여 준다.
// expr: happy | excited | wow | thinking | talking | love | wink | sleepy | sad | proud | cool
export const EXPRESSIONS = [
  "happy",
  "excited",
  "wow",
  "thinking",
  "talking",
  "love",
  "wink",
  "sleepy",
  "sad",
  "proud",
  "cool",
];

const L = 103; // 왼쪽 눈의 가운데
const R = 157; // 오른쪽 눈의 가운데
const EY = 100;

const LIGHT = "#86F0FF";
// 불빛 눈: 뒤에 번지는 빛 한 겹 + 밝은 모양 한 겹
const lit = (shape, color = LIGHT) =>
  `<g color="${color}"><g opacity=".3" stroke="currentColor" stroke-width="7" stroke-linejoin="round">${shape}</g>${shape}</g>`;

const oval = (cx, cy = EY, rx = 6.6, ry = 9.6) => lit(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="currentColor"/>`);
const line = (d) =>
  `<path d="${d}" fill="none" stroke="${LIGHT}" stroke-width="13" stroke-linecap="round" opacity=".28"/>
   <path d="${d}" fill="none" stroke="${LIGHT}" stroke-width="5.6" stroke-linecap="round"/>`;
const arcUp = (cx) => line(`M${cx - 9} ${EY + 4} Q${cx} ${EY - 10} ${cx + 9} ${EY + 4}`);
const arcDown = (cx) => line(`M${cx - 9} ${EY} Q${cx} ${EY + 9} ${cx + 9} ${EY}`);

const starPath = (cx, cy, r) => {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const q = i % 2 ? r * 0.5 : r;
    p.push(`${(cx + Math.cos(a) * q).toFixed(1)} ${(cy + Math.sin(a) * q).toFixed(1)}`);
  }
  return `M${p.join("L")}Z`;
};
const star = (cx) => lit(`<path d="${starPath(cx, EY + 1, 12)}" fill="currentColor" stroke-linejoin="round"/>`, "#FFE27A");
const heart = (cx) =>
  lit(`<path d="M${cx} ${EY + 11} C${cx - 16} ${EY} ${cx - 11} ${EY - 11} ${cx - 5} ${EY - 9.5} Q${cx - 1} ${EY - 8.5} ${cx} ${EY - 4.5} Q${cx + 1} ${EY - 8.5} ${cx + 5} ${EY - 9.5} C${cx + 11} ${EY - 11} ${cx + 16} ${EY} ${cx} ${EY + 11}Z" fill="currentColor"/>`, "#FF9CC2");

const droop = (cx, d) =>
  lit(`<path d="M${cx - 8 * d} ${EY + 3} L${cx + 7 * d} ${EY - 4} Q${cx + 9 * d} ${EY + 11} ${cx} ${EY + 12} Q${cx - 8 * d} ${EY + 11} ${cx - 8 * d} ${EY + 3}Z" fill="currentColor" stroke-linejoin="round"/>`);

const INK = "#3B3566";
const cheeks = `<ellipse cx="82" cy="133" rx="8" ry="5" fill="#FF9DB8" opacity=".55"/><ellipse cx="178" cy="133" rx="8" ry="5" fill="#FF9DB8" opacity=".55"/>`;
const smile = `<path class="rm-mouth" d="M121 134 Q130 143 139 134" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>`;
const grin = `<g class="rm-mouth"><path d="M117 132 H143 Q142 148 130 148 Q118 148 117 132Z" fill="${INK}"/><path d="M122 143.5 Q130 138 138 143.5 Q135 148 130 148 Q125 148 122 143.5Z" fill="#FF8FA8"/></g>`;
const eyes = (l, r) => `<g class="rm-eyes">${l}${r}</g>`;

function face(expr) {
  switch (expr) {
    case "excited":
      return eyes(star(L), star(R)) + cheeks + grin;
    case "wow":
      return (
        eyes(oval(L, EY, 10, 12), oval(R, EY, 10, 12)) +
        cheeks +
        `<ellipse class="rm-mouth" cx="130" cy="139" rx="6.5" ry="8" fill="${INK}"/>`
      );
    case "thinking":
      return (
        eyes(oval(L + 5, EY - 6, 5.6, 7.6), oval(R + 5, EY - 6, 5.6, 7.6)) +
        `<path d="M123 138 Q131 134 139 137" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`
      );
    case "talking":
      return eyes(oval(L), oval(R)) + cheeks + grin;
    case "love":
      return eyes(heart(L), heart(R)) + cheeks + grin;
    case "wink":
      return eyes(arcUp(L), oval(R)) + cheeks + smile;
    case "sleepy":
      return (
        eyes(arcDown(L), arcDown(R)) +
        `<ellipse class="rm-mouth" cx="130" cy="138" rx="4.5" ry="5" fill="${INK}"/>`
      );
    case "sad":
      // 눈꺼풀이 바깥쪽으로 처진 눈
      return (
        eyes(droop(L, 1), droop(R, -1)) +
        `<path d="M121 141 Q130 133 139 141" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>`
      );
    case "proud":
      return eyes(arcUp(L), arcUp(R)) + cheeks + smile;
    case "cool":
      return (
        `<g class="rm-eyes">${line(`M${L - 9} ${EY + 1} H${L + 9}`)}${line(`M${R - 9} ${EY + 1} H${R + 9}`)}</g>` +
        `<path class="rm-mouth" d="M121 136 Q133 144 141 132" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>`
      );
    default: // happy
      return eyes(oval(L), oval(R)) + cheeks + smile;
  }
}

// 색 이름은 화면에 별이가 여럿 있어도 모두 같은 정의라 겹쳐도 된다.
const DEFS = `<defs>
  <linearGradient id="bySkin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFC1F6"/><stop offset=".55" stop-color="#CDD0F6"/><stop offset="1" stop-color="#DFE6FA"/></linearGradient>
  <linearGradient id="byPlate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3F1FF"/><stop offset="1" stop-color="#D3D7F3"/></linearGradient>
  <linearGradient id="byRing" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9BDF2"/><stop offset=".5" stop-color="#B892E0"/><stop offset="1" stop-color="#9A73CB"/></linearGradient>
  <radialGradient id="byLens" cx=".5" cy=".62" r=".62"><stop offset="0" stop-color="#4C4790"/><stop offset=".7" stop-color="#2F2B62"/><stop offset="1" stop-color="#231F4C"/></radialGradient>
  <linearGradient id="byEar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9AAF0"/><stop offset="1" stop-color="#7E80D2"/></linearGradient>
  <radialGradient id="byBall" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#D3E5FF"/><stop offset=".5" stop-color="#8FB4F4"/><stop offset="1" stop-color="#648BDD"/></radialGradient>
  <linearGradient id="bySuit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B48FE0"/><stop offset="1" stop-color="#8F69C6"/></linearGradient>
  <linearGradient id="byStar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE88A"/><stop offset="1" stop-color="#FFB52E"/></linearGradient>
</defs>`;

const goggle = (cx) => `
  <circle cx="${cx}" cy="${EY}" r="27" fill="url(#byRing)"/>
  <circle cx="${cx}" cy="${EY}" r="21.5" fill="#7A55AE"/>
  <circle cx="${cx}" cy="${EY + 0.8}" r="20.5" fill="url(#byLens)"/>`;
// 유리에 비친 빛은 눈보다 위에 얹는다
const shine = (cx) => `
  <path d="M${cx - 14.5} ${EY - 6} A16 16 0 0 1 ${cx - 3} ${EY - 15.5}" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".55"/>
  <path d="M${cx - 23} ${EY - 6} A24 24 0 0 1 ${cx + 2} ${EY - 24}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>`;

// 머리 — 두 그림이 함께 쓴다
function HEAD(expr) {
  return `
  <path d="M158 54 Q160 42 168 36" fill="none" stroke="#C9CBEA" stroke-width="5.5" stroke-linecap="round"/>
  <path d="M148 58 Q149 48 158 48 Q167 48 168 58Z" fill="url(#byEar)"/>
  <circle class="rm-antenna" cx="170" cy="33" r="8.5" fill="url(#byBall)"/>
  <rect x="58" y="82" width="22" height="40" rx="10" fill="url(#byEar)"/>
  <rect x="180" y="82" width="22" height="40" rx="10" fill="url(#byEar)"/>
  <path d="M130 52 C176 52 194 72 194 104 C194 138 172 154 130 154 C88 154 66 138 66 104 C66 72 84 52 130 52Z" fill="url(#byPlate)"/>
  <path d="M100 55.6 Q130 49 160 55.6 L162 151 Q130 157 98 151Z" fill="url(#bySkin)"/>
  <path d="M100 55.6 L98 151 M160 55.6 L162 151" stroke="#A3A5DB" stroke-width="1.6" opacity=".7"/>
  <path d="M84 66 Q104 56 124 56" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".65"/>
  <rect x="122" y="93" width="16" height="9" rx="4" fill="url(#byRing)"/>
  ${goggle(L)}${goggle(R)}
  ${face(expr)}
  ${shine(L)}${shine(R)}`;
}

// 전신 — 멜빵바지를 입고 별을 든 채 손을 흔든다
export function robotMascot(expr = "happy") {
  return `<svg viewBox="30 14 200 272" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="별이" class="rm-svg rm-full rm-${expr}">
  ${DEFS}
  <ellipse class="rm-shadow" cx="130" cy="275" rx="62" ry="8" fill="#7C59BA" opacity=".16"/>
  <rect x="80" y="160" width="100" height="62" rx="24" fill="#A98BD6"/>
  <rect x="103" y="232" width="21" height="32" rx="9" fill="url(#bySkin)"/>
  <rect x="136" y="232" width="21" height="32" rx="9" fill="url(#bySkin)"/>
  <path d="M94 272 Q94 256 110 256 H118 Q126 256 126 264 V272 Q126 275 122 275 H98 Q94 275 94 272Z" fill="url(#byEar)"/>
  <path d="M166 272 Q166 256 150 256 H142 Q134 256 134 264 V272 Q134 275 138 275 H162 Q166 275 166 272Z" fill="url(#byEar)"/>
  <path d="M96 156 H164 Q174 170 174 200 Q174 242 160 246 H100 Q86 242 86 200 Q86 170 96 156Z" fill="url(#byPlate)"/>
  <path d="M106 178 Q106 172 112 172 H148 Q154 172 154 178 V198 H173.6 Q173 240 160 246 H136 L130 238 L124 246 H100 Q87 240 86.4 198 H106Z" fill="url(#bySuit)"/>
  <path d="M110 174 L102 154 M150 174 L158 154" stroke="#9A73CB" stroke-width="8" stroke-linecap="round"/>
  <circle cx="111" cy="178" r="3.2" fill="#FFE27A"/><circle cx="149" cy="178" r="3.2" fill="#FFE27A"/>
  <rect x="115" y="190" width="30" height="24" rx="8" fill="#fff" opacity=".22"/>
  <path d="M94 178 Q72 190 74 214" fill="none" stroke="url(#byEar)" stroke-width="15" stroke-linecap="round"/>
  <g transform="rotate(-10 74 228)">
    <path d="${starPath(72, 230, 25)}" fill="url(#byStar)" stroke="#FFC247" stroke-width="7" stroke-linejoin="round"/>
    <path d="M62 224 Q66 217 71 215" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>
  </g>
  <circle cx="80" cy="218" r="9.5" fill="url(#byBall)"/>
  <g class="rm-wave">
    <path d="M167 180 Q194 180 203 158" fill="none" stroke="#8E90DC" stroke-width="15" stroke-linecap="round"/>
    <g stroke="#7FA5EC" stroke-width="7.5" stroke-linecap="round"><path d="M199 148 L193 137"/><path d="M206 146 L206 133"/><path d="M212 150 L219 140"/></g>
    <circle cx="205" cy="152" r="11" fill="url(#byBall)"/>
  </g>
  ${HEAD(expr)}
</svg>`;
}

// 머리만 (머리글·작은 아바타)
export function robotHead(expr = "happy") {
  return `<svg viewBox="54 20 152 140" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="별이" class="rm-svg rm-head rm-${expr}">
  ${DEFS}
  ${HEAD(expr)}
</svg>`;
}
