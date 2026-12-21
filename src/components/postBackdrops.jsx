// 소셜 탭 게시물 배경.
// (v0.8.6, 사용자 요청) 퍼즐·유산·대국마다 달랐던 배경(호두나무 체크, 별자리·전류, 와인색 대국장)을 모두 없애고, 금색을 쓴 세련된 배경 하나로 통일한다.
//  · 바탕: 칠흑에 가까운 따뜻한 흑단 + 왼쪽 위에서 비치는 금빛 빛무리 + 아주 옅은 사선 금사(핀스트라이프).
//  · 장식: 보드 위·아래 여백 띠에 끝이 가는 금색 수평 띠 두 줄(아르데코 선)과 가운데 4면 파셋 별 하나(유일한 하이라이트).
//  · 움직임: 금빛 광택이 천천히 한 번씩 지나간다. 저사양 기기 모드(isLite)에서는 멈춘 그림만(BUG-010: 기기의 '애니메이션 줄이기'는 쓰지 않는다).
// CLAUDE.md 장식 규칙: 선(stroke) 없이 끝이 가는 채운 면, 톤은 GOLD ramp, 빛은 왼쪽 위. 보드는 PostMedia가 가운데에 두고, 배경은 칸 전체(viewBox 100×112)를 채운다.
import { isLite } from "../lib/perfMode.js";
import { GOLD } from "./facetIcons.jsx";

export const POST_BG_GOLD = "radial-gradient(120% 85% at 22% 12%, #3B2A14 0%, #1F160B 52%, #110C06 100%)";
const CSS = "@keyframes pbSweep{0%{transform:translateX(-120%) skewX(-18deg)}55%,100%{transform:translateX(280%) skewX(-18deg)}}"
  + "@keyframes pbGlint{0%,100%{opacity:.75;transform:scale(.86)}50%{opacity:1;transform:scale(1)}}";
const layer = { position: "absolute", inset: 0, pointerEvents: "none" };

// 4면 파셋 별(빛은 왼쪽 위) — 가운데 장식이자 유일한 하이라이트
function FacetStar({ x, y, r, lite }) {
  const k = r * 0.26;
  return (
    <g style={{ transformOrigin: x + "px " + y + "px", transformBox: "view-box", animation: lite ? undefined : "pbGlint 4.6s ease-in-out infinite" }}>
      <path d={`M${x} ${y - r} L${x - k} ${y - k} L${x} ${y}Z`} fill={GOLD.hi} />
      <path d={`M${x} ${y - r} L${x + k} ${y - k} L${x} ${y}Z`} fill={GOLD.l1} />
      <path d={`M${x - r} ${y} L${x - k} ${y - k} L${x} ${y}Z`} fill={GOLD.l1} />
      <path d={`M${x - r} ${y} L${x - k} ${y + k} L${x} ${y}Z`} fill={GOLD.l3} />
      <path d={`M${x + r} ${y} L${x + k} ${y - k} L${x} ${y}Z`} fill={GOLD.l2} />
      <path d={`M${x + r} ${y} L${x + k} ${y + k} L${x} ${y}Z`} fill={GOLD.l4} />
      <path d={`M${x} ${y + r} L${x - k} ${y + k} L${x} ${y}Z`} fill={GOLD.l4} />
      <path d={`M${x} ${y + r} L${x + k} ${y + k} L${x} ${y}Z`} fill={GOLD.base} />
    </g>
  );
}
// 끝이 가는 수평 금색 띠(위 절반은 밝은 면, 아래 절반은 어두운 면) — x0에서 x1까지, 가장 두꺼운 곳은 at(0~1)
function GoldRule({ x0, x1, y, w, at = 0.5, op = 1 }) {
  const m = x0 + (x1 - x0) * at;
  return (
    <g opacity={op}>
      <path d={`M${x0} ${y} L${m} ${y - w} L${x1} ${y}Z`} fill={GOLD.l2} />
      <path d={`M${x0} ${y} L${m} ${y + w} L${x1} ${y}Z`} fill={GOLD.l4} />
    </g>
  );
}
// 위·아래 장식 한 벌 — 가운데 별 양옆으로 두 줄의 금색 띠가 바깥으로 가늘어진다(cy: 띠 가운데 y)
function Ornament({ cy, lite }) {
  return (
    <g>
      <GoldRule x0={8} x1={44} y={cy - 0.9} w={0.34} at={0.92} />
      <GoldRule x0={56} x1={92} y={cy - 0.9} w={0.34} at={0.08} />
      <GoldRule x0={20} x1={45} y={cy + 0.9} w={0.2} at={0.9} op={0.6} />
      <GoldRule x0={55} x1={80} y={cy + 0.9} w={0.2} at={0.1} op={0.6} />
      <FacetStar x={50} y={cy} r={3} lite={lite} />
    </g>
  );
}

// ornament=false: 위·아래 장식(금색 띠·별) 없이 바탕·금사·광택만 — 여백이 좁은 채팅 카드용
export function GoldPostBackdrop({ ornament = true }) {
  const lite = isLite();
  return (
    <div aria-hidden="true" className="pb-anim" style={{ ...layer, overflow: "hidden" }}>
      <style>{CSS}</style>
      {/* 아주 옅은 사선 금사 — 보드 쪽(가운데)으로 갈수록 사라진다 */}
      <div style={{ ...layer, opacity: 0.16, backgroundImage: "repeating-linear-gradient(135deg, rgba(235,198,99,.55) 0 1px, transparent 1px 9px)",
        WebkitMaskImage: "radial-gradient(80% 70% at 50% 50%, transparent 50%, #000 100%)", maskImage: "radial-gradient(80% 70% at 50% 50%, transparent 50%, #000 100%)" }} />
      {/* 왼쪽 위 금빛 빛무리 + 오른쪽 아래 은은한 반사 */}
      <div style={{ ...layer, background: "radial-gradient(55% 40% at 14% 6%, rgba(248,226,160,.20), transparent 70%), radial-gradient(50% 36% at 90% 104%, rgba(216,169,65,.14), transparent 70%)" }} />
      {ornament && <svg viewBox="0 0 100 112" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        <Ornament cy={4.3} lite={lite} />
        <Ornament cy={107.7} lite={lite} />
      </svg>}
      {/* 금빛 광택이 왼쪽 위에서 오른쪽으로 천천히 지나간다 */}
      {!lite && <div style={{ position: "absolute", top: "-10%", bottom: "-10%", left: 0, width: "34%", background: "linear-gradient(90deg, transparent, rgba(255,226,160,.13), transparent)", animation: "pbSweep 8s ease-in-out infinite" }} />}
      <div style={{ ...layer, boxShadow: "inset 0 0 0 1px rgba(216,169,65,.28), inset 0 0 42px rgba(0,0,0,.55)" }} />
    </div>
  );
}
