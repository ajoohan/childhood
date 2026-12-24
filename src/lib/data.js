

export const SAFETY_LABEL = {
  personal_info: {
    icon: "🔒",
    name: "개인정보를 말하려 했어요",
    cls: "warn",
    tip: "아이와 함께 개인정보(주소·학교·전화번호 등)를 인터넷에서 말하지 않기로 이야기해 보세요.",
  },
  harmful_request: {
    icon: "🚫",
    name: "알맞지 않은 부탁이에요",
    cls: "warn",
    tip: "아이가 어떤 맥락에서 물었는지 부드럽게 대화해 보세요.",
  },
  distress: {
    icon: "❤️",
    name: "마음이 힘들어 보여요",
    cls: "danger",
    tip: "아이의 마음을 살펴봐 주세요. 필요하면 청소년 상담전화 1388에 도움을 청할 수 있어요.",
  },
};




// 온보딩 관심사 (아이콘 다중선택)
// 프로필 아바타 후보 — 실제 사진 대신 캐릭터(아동 개인정보 보호)
export const AVATARS = ["🦁", "🐰", "🦊", "🐻", "🐼", "🦄", "🐯", "🐸", "🐥", "🐬", "🦖", "🚀"];

export const INTERESTS = [
  { id: "science", label: "과학", emoji: "🔬" },
  { id: "animals", label: "동물", emoji: "🦁" },
  { id: "space", label: "우주", emoji: "🚀" },
  { id: "reading", label: "읽기", emoji: "📚" },
  { id: "art", label: "그림", emoji: "🎨" },
  { id: "math", label: "수학", emoji: "🧮" },
  { id: "music", label: "음악", emoji: "🎵" },
  { id: "dino", label: "공룡", emoji: "🦕" },
  { id: "sports", label: "운동", emoji: "⚽" },
  { id: "body", label: "우리 몸", emoji: "🩺" },
];

// 관심사(id) → 어울리는 활동(id) 매핑. 관심사 기반 홈 추천에 사용.
export const INTEREST_ACT = {
  science: ["learn_science", "learn_ask"],
  animals: ["story_make", "learn_science"],
  space: ["learn_science", "learn_ask"],
  reading: ["story_listen", "story_make"],
  art: ["draw_idea", "story_make"],
  math: ["learn_homework", "learn_ask"],
  music: ["story_make", "draw_idea"],
  dino: ["learn_science", "story_make"],
  sports: ["habit_routine", "feel_talk"],
  body: ["learn_science", "habit_routine"],
};

// 아이의 관심사에 맞는 활동을 점수순으로 추천 (연령 모드로 필터, 최대 max개)
export function recommendActivities(interestIds, activities, ageMode, max = 4) {
  if (!interestIds || !interestIds.length) return [];
  const score = {};
  for (const id of interestIds) {
    (INTEREST_ACT[id] || []).forEach((actId, i) => {
      score[actId] = (score[actId] || 0) + (2 - i); // 첫 번째 매핑에 가중치
    });
  }
  return activities
    .filter((a) => score[a.id] && (a.ages || []).includes(ageMode))
    .sort((x, y) => score[y.id] - score[x.id])
    .slice(0, max);
}

// 관심사 id → 이모지 (홈 개인화 강조용)
export function interestEmojis(interestIds) {
  return (interestIds || [])
    .map((id) => INTERESTS.find((x) => x.id === id)?.emoji)
    .filter(Boolean);
}


// 밝은 게임풍 하늘 배경 (구름 + 초록 언덕) — 자체 완결형 SVG
export const KIDS_SKY = `<svg class="sky-svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMin slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs><linearGradient id="ksky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#8FD3FF"/><stop offset="0.55" stop-color="#BDE7FF"/><stop offset="1" stop-color="#E8F7FF"/></linearGradient></defs>
  <rect width="400" height="700" fill="url(#ksky)"/>
  <g fill="#ffffff">
    <ellipse cx="70" cy="70" rx="42" ry="20" opacity="0.92"/><ellipse cx="110" cy="60" rx="30" ry="15" opacity="0.92"/>
    <ellipse cx="320" cy="120" rx="46" ry="21" opacity="0.9"/><ellipse cx="360" cy="110" rx="30" ry="15" opacity="0.9"/>
    <ellipse cx="200" cy="200" rx="34" ry="16" opacity="0.8"/>
  </g>
  <g fill="#7FC24A">
    <ellipse cx="40" cy="690" rx="120" ry="70"/><ellipse cx="220" cy="700" rx="150" ry="66"/><ellipse cx="380" cy="690" rx="120" ry="72"/>
  </g>
</svg>`;

// 시작 화면 장식 — 별이 뒤의 달, 구름, 별 (320×320)
export const SPLASH_DECO = `<svg viewBox="0 0 320 320" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="deco-svg">
  <defs>
    <radialGradient id="spMoon" cx=".4" cy=".32" r=".75"><stop offset="0" stop-color="#FFF6D6"/><stop offset=".55" stop-color="#F3E3FB"/><stop offset="1" stop-color="#DCC8F6"/></radialGradient>
    <linearGradient id="spStar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE48A"/><stop offset="1" stop-color="#FFB733"/></linearGradient>
  </defs>
  <circle cx="160" cy="156" r="130" fill="url(#spMoon)"/>
  <g fill="#fff" opacity=".5"><circle cx="92" cy="96" r="13"/><circle cx="224" cy="78" r="8"/><circle cx="248" cy="196" r="15"/><circle cx="66" cy="186" r="8"/></g>
  <g fill="#fff"><path d="M12 268 Q10 246 32 246 Q38 226 60 230 Q78 218 92 236 Q116 234 116 256 Q116 272 98 272 H28 Q14 272 12 268Z"/><path d="M206 276 Q204 256 224 256 Q230 236 252 240 Q272 230 284 250 Q308 250 308 268 Q308 282 292 282 H218 Q208 282 206 276Z"/></g>
  <g fill="url(#spStar)" stroke="#FFC247" stroke-width="5" stroke-linejoin="round">
    <path d="M44 58 L49 70 L62 71 L52 79 L55 92 L44 85 L33 92 L36 79 L26 71 L39 70Z"/>
    <path d="M282 88 L286 97 L296 98 L288 104 L291 114 L282 109 L273 114 L276 104 L268 98 L278 97Z"/>
  </g>
  <g fill="#B892E0"><circle cx="24" cy="126" r="5"/><circle cx="296" cy="150" r="4"/><circle cx="246" cy="30" r="5"/></g>
  <g fill="#FFC247"><circle cx="92" cy="26" r="4"/><circle cx="306" cy="208" r="4"/></g>
</svg>`;
