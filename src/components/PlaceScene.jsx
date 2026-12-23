import { SPOTS, sceneArt } from "../lib/scenes.js";

// 자리의 위치와 크기 — 배경 그림 위에 물건이나 단추를 놓을 때 쓴다
export function spotStyle(themeId, slotId) {
  const p = SPOTS[themeId]?.[slotId] || { x: 50, y: 50, s: 1 };
  return { left: `${p.x}%`, top: `${p.y}%`, "--s": p.s };
}

// 콜렉션의 한 장소. 놓은 물건(placed)을 제자리에 보여 준다. children은 그림 위에 얹는 것.
export default function PlaceScene({ theme, placed = {}, className = "", showObjs = true, children }) {
  return (
    <span className={`scene ${className}`}>
      <span className="scene-art" dangerouslySetInnerHTML={{ __html: sceneArt(theme.id) }} />
      {showObjs &&
        theme.slots
          .filter((s) => placed[s.id] != null)
          .map((s) => (
            <i key={s.id} className="scene-obj" style={spotStyle(theme.id, s.id)}>
              {s.options[placed[s.id]]}
            </i>
          ))}
      {children}
    </span>
  );
}
