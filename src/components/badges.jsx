import React from "react";
import { BADGE_ICON_SRC, PENDING_BADGE_SRC } from "../lib/moveKinds.js";
import { Swords } from "./ocIcons.jsx";

import { t } from "../lib/i18n.js";
// (v0.2.1 기능) 수 체계 아이콘을 누르면 그 등급의 조건·설명을 말풍선으로 보여준다(나무위키 "체스닷컴" 수 등급 참고).
// QLABEL은 App.jsx 안의 CircleBadge/ClickInfoBadge 등 다른 수 체계 UI에서도 함께 쓰여 여기서 export하고
// App.jsx가 다시 import해서 쓴다(SITE_FONT/SEQ_FONT와 같은 패턴).
export const QLABEL = { brilliant: t("탁월한 수"), best: t("최선의 수"), only: t("유일한 수"), excellent: t("우수한 수"), good: t("좋은 수"), tricky: t("까다로운 수"), inaccuracy: t("부정확한 수"), miss: t("놓친 수"), mistake: t("실수"), blunder: t("블런더"), book: t("이론적인 수"), pending: t("분석 중") };
// (v0.7.7, 사용자 요청 "새 게시물") 게시물 종류 아이콘 — 유산은 그 수의 등급 아이콘, 대국 게시물(game)은 금색 교차한 검(파셋 아이콘).
export function postBadge(kind, size = 14) {
  if (kind === "game") return <Swords size={size} color="#D4AF5F" aria-label="game" />;
  return badgeIcon(kind, size);
}
export function badgeIcon(kind, size = 14) {
  if (kind === "pending") return <PendingBadge size={size} />;
  const src = BADGE_ICON_SRC[kind];
  if (!src) return null;
  return <img src={src} alt={QLABEL[kind] || kind} width={size} height={size} style={{ display: "inline-block", objectFit: "contain", flexShrink: 0 }} />;
}
// (v0.9.6, 사용자 요청) 등급이 정해지기 전(엔진 계산 중): 다른 배지와 같은 크기의 회색 십각형 안에서 흰 점 셋이 튄다.
function PendingBadge({ size }) {   // 점은 SVG 원: 작은 크기에서 HTML 점은 픽셀에 맞춰지며 찌그러진다
  return (
    <svg role="img" aria-label={QLABEL.pending} width={size} height={size} viewBox="0 0 100 100" style={{ display: "inline-block", flexShrink: 0, background: "url(" + PENDING_BADGE_SRC + ") center / contain no-repeat" }}>
      {[0, 1, 2].map((i) => <circle key={i} cx={29 + i * 21} cy="50" r="7" fill="#FFFFFF" style={{ transformBox: "fill-box", animation: "dotbounceBadge 1.1s ease-in-out " + (i * 0.18) + "s infinite" }} />)}
    </svg>
  );
}
export function PendingDots({ size = 14 }) {
  const d = Math.max(2, size * 0.17);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: Math.max(1.5, size * 0.12) }}>
      {[0, 1, 2].map((i) => <span key={i} style={{ width: d, height: d, borderRadius: "50%", background: "currentColor", display: "inline-block", animation: "dotbounceSm 1.1s ease-in-out " + (i * 0.18) + "s infinite" }} />)}
    </span>
  );
}
