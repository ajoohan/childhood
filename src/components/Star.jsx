// 모은 별 — 홈 시안의 별 그림. 이모지 별은 기기마다 색과 모양이 다르다.
export default function Star({ size = 20, className = "" }) {
  return <img className={`star-ic ${className}`} src="/img/icon-star.webp" width={size} height={size} alt="별" />;
}
