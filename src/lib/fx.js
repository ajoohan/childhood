// 탭 반짝임 효과 — 누른 지점에서 별이 튀어오른다 (아이용 즐거움)
// 이모지는 기기마다 달라 보이고 네모난 바탕이 있는 것도 있어(🌠), 별 모양을 CSS로 그린다(.fx-sparkle).
const COLORS = ["#FFC93C", "#FFB02E", "#B892E0", "#FF9CC2", "#86D8F2"];

export function sparkleBurst(x, y, layer, n = 7) {
  if (!layer) return;
  const turn = Math.random() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = i % 3 ? "fx-sparkle" : "fx-sparkle dot";
    const ang = turn + (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const dist = 26 + Math.random() * 30;
    s.style.left = x + "px";
    s.style.top = y + "px";
    s.style.setProperty("--dx", Math.cos(ang) * dist + "px");
    s.style.setProperty("--dy", Math.sin(ang) * dist - 8 + "px");
    s.style.setProperty("--sz", (i % 3 ? 12 + Math.random() * 9 : 6) + "px");
    s.style.background = COLORS[i % COLORS.length];
    layer.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }
}
