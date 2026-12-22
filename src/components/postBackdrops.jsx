// 채팅 공유 카드의 금색 바탕(chatShareCard.jsx) — 흑단 + 왼쪽 위 금빛 빛무리 + 아주 옅은 사선 금사 + 천천히 지나가는 광택.
//  (v0.8.8, 사용자 요청) 소셜 게시물은 배경 장식을 모두 없애 더는 쓰지 않는다. 게시물 전용이던 금색 띠·별 장식도 지웠다.
//  저사양 기기 모드(isLite)에서는 멈춘 그림만(BUG-010: 기기의 '애니메이션 줄이기'는 쓰지 않는다).
import { isLite } from "../lib/perfMode.js";

export const POST_BG_GOLD = "radial-gradient(120% 85% at 22% 12%, #3B2A14 0%, #1F160B 52%, #110C06 100%)";
const CSS = "@keyframes pbSweep{0%{transform:translateX(-120%) skewX(-18deg)}55%,100%{transform:translateX(280%) skewX(-18deg)}}";
const layer = { position: "absolute", inset: 0, pointerEvents: "none" };

export function GoldPostBackdrop() {
  const lite = isLite();
  return (
    <div aria-hidden="true" className="pb-anim" style={{ ...layer, overflow: "hidden" }}>
      <style>{CSS}</style>
      {/* 아주 옅은 사선 금사 — 보드 쪽(가운데)으로 갈수록 사라진다 */}
      <div style={{ ...layer, opacity: 0.16, backgroundImage: "repeating-linear-gradient(135deg, rgba(235,198,99,.55) 0 1px, transparent 1px 9px)",
        WebkitMaskImage: "radial-gradient(80% 70% at 50% 50%, transparent 50%, #000 100%)", maskImage: "radial-gradient(80% 70% at 50% 50%, transparent 50%, #000 100%)" }} />
      {/* 왼쪽 위 금빛 빛무리 + 오른쪽 아래 은은한 반사 */}
      <div style={{ ...layer, background: "radial-gradient(55% 40% at 14% 6%, rgba(248,226,160,.20), transparent 70%), radial-gradient(50% 36% at 90% 104%, rgba(216,169,65,.14), transparent 70%)" }} />
      {/* 금빛 광택이 왼쪽 위에서 오른쪽으로 천천히 지나간다 */}
      {!lite && <div style={{ position: "absolute", top: "-10%", bottom: "-10%", left: 0, width: "34%", background: "linear-gradient(90deg, transparent, rgba(255,226,160,.13), transparent)", animation: "pbSweep 8s ease-in-out infinite" }} />}
      <div style={{ ...layer, boxShadow: "inset 0 0 0 1px rgba(216,169,65,.28), inset 0 0 42px rgba(0,0,0,.55)" }} />
    </div>
  );
}
