// 활동 목록(제목·이모지·인사말)을 기기에 기억해 다음에 열 때 홈을 바로 보여 준다. 아이의 기록은 담지 않는다.
// 서버 기능(features: 계정·그림·음성)은 기억하지 않는다 — 꺼진 기능을 켜진 것처럼 보이면 안 된다.
export const ACTIVITY_KEY = "childhood_activities";
const EMPTY = { categories: [], activities: [] };

const isText = (v) => typeof v === "string";
const okActivity = (a) => a && isText(a.id) && isText(a.category) && isText(a.title) && isText(a.emoji) && Array.isArray(a.ages);
const okCategory = (c) => c && isText(c.id) && isText(c.title);

export function readActivities() {
  try {
    const d = JSON.parse(localStorage.getItem(ACTIVITY_KEY));
    if (!Array.isArray(d.categories) || !Array.isArray(d.activities)) return EMPTY;
    if (!d.activities.length || !d.categories.every(okCategory) || !d.activities.every(okActivity)) return EMPTY;
    return { categories: d.categories, activities: d.activities };
  } catch {
    return EMPTY;
  }
}

export function saveActivities({ categories, activities }) {
  try {
    const next = JSON.stringify({ categories, activities });
    if (localStorage.getItem(ACTIVITY_KEY) !== next) localStorage.setItem(ACTIVITY_KEY, next);
  } catch {}
}
