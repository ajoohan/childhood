import Star from "./Star.jsx";
import { robotHead } from "../lib/mascot.js";
import Dialog from "./Dialog.jsx";

// 별(Sparks) 모으기 시트 — 소비/상점 없이 '격려'만. 미션을 하면 별이 쌓여요.
// 별을 실제로 주는 것만 적는다. 대화만으로는 별이 쌓이지 않는다(예전에는 쌓인다고 적혀 있었다).
const WAYS = [
  { id: "attend", emoji: "🌞", label: "별이와 아침 인사하기", tip: "출석하고 별을 받아요" },
  { id: "mission", emoji: "🎯", label: "오늘의 미션 하기", tip: "하고 나서 별이에게 알려 줘요" },
];

export default function SparksSheet({ stars, onGo, onClose }) {
  return (
    <Dialog onClose={onClose} label="별 모으기" backdropClass="sheet-backdrop" className="sheet">
        <div className="sheet-grip" />
        <div className="sparks-hd">
          <span
            className="sparks-robot"
            dangerouslySetInnerHTML={{ __html: robotHead("proud") }}
          />
          <div>
            <b>별 모으기</b>
            <small>미션을 하면 별이 쌓여요</small>
          </div>
          <span className="sparks-count">
            <b>{stars}</b> <Star />
          </span>
        </div>

        <div className="sparks-ways">
          {WAYS.map((w) => {
            return (
              <button key={w.id} className="sparks-way" onClick={onGo}>
                <span className="sw-emoji">{w.emoji}</span>
                <span className="sw-body">
                  <b>{w.label}</b>
                  <small>{w.tip}</small>
                </span>
                <span className="sw-go">해보기</span>
              </button>
            );
          })}
        </div>

        <p className="sparks-note">
          ⭐ 별은 <b>모으는 재미</b>예요. 따로 사고파는 곳은 없어요. 😊
        </p>
    </Dialog>
  );
}
