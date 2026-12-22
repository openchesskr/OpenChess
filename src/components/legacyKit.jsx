// (v0.8.8, 사용자 요청) 유산 전용 부품 한 벌 — 재생 화면·공유 링크 페이지·새 게시물 미리보기가 함께 쓴다. 처음부터 다시 디자인했다.
//  콘셉트: "금 액자에 넣어 걸어 둔 한 수". 소셜 게시물과 같은 상아색 카드 위에 어두운 바탕, 파셋 금색 액자, 수 이름을 새긴 금 명판.
//  규칙(CLAUDE.md "아이콘·디자인 요소 규칙"): 윤곽선 없이 채운 면만, 빛은 왼쪽 위(위·왼쪽 면이 밝고 오른쪽·아래 면이 어둡다), 색은 GOLD와 facetRamp(등급 색)만.
import React from "react";
import { motion } from "framer-motion";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "./engineLines.jsx";
import { GOLD, facetRamp, FacetDiamond, FacetLeaf, taperedStem } from "./facetIcons.jsx";
import { QCOLOR } from "../lib/moveKinds.js";

export const LEGACY_INK = "#2A1B0E", LEGACY_SOFT = "#7A6648", LEGACY_LINE = "#D6C29A", LEGACY_MEDIA_BG = "#241509";
export const EASE = [0.22, 0.9, 0.32, 1];
/** 등급 색의 6단계 톤. 대국 게시물(game)은 금색. */
export const legacyRamp = (kind) => (QCOLOR[kind] ? facetRamp(QCOLOR[kind]) : GOLD);
const pts = (a) => a.map((p) => p.join(",")).join(" ");

/* ── 액자 ── 100×100 좌표. 바깥 빗면 네 개 → 어두운 홈 → 안쪽 빗면 네 개(명암 반대: 안으로 꺾인 면) + 네 귀 보석 + 위 가운데 등급 보석. */
export const FRAME = 5;   // 액자 두께(%) — 보드는 이만큼 안쪽에 놓인다
const O = 0, A = 3.3, B = 4, C = FRAME;
const side = (a, b) => [
  [[a, a], [100 - a, a], [100 - b, b], [b, b]], [[a, a], [b, b], [b, 100 - b], [a, 100 - a]],
  [[100 - a, a], [100 - a, 100 - a], [100 - b, 100 - b], [100 - b, b]], [[a, 100 - a], [b, 100 - b], [100 - b, 100 - b], [100 - a, 100 - a]],
];
const FROM = [{ y: -7 }, { x: -7 }, { x: 7 }, { y: 7 }];   // 열릴 때 네 변이 바깥에서 들어와 맞물린다
export function LegacyFrame({ kind, draw = false }) {
  const R = legacyRamp(kind), G = GOLD;
  const outer = side(O, A), inner = side(B, C), oc = [G.l1, G.l2, G.l4, G.base], ic = [G.base, G.l4, G.l2, G.l1];
  const gem = (x, y, r, ramp, i) => (
    <motion.g key={i} initial={draw ? { scale: 0, rotate: -90 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ duration: 0.45, delay: draw ? 0.5 + i * 0.06 : 0, ease: EASE }} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
      <FacetDiamond cx={x} cy={y} r={r} R={ramp} />
    </motion.g>
  );
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible" }}>
      {[0, 1, 2, 3].map((i) => (
        <motion.g key={i} initial={draw ? { x: 0, y: 0, ...FROM[i], opacity: 0 } : false} animate={{ x: 0, y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: EASE }}>
          <polygon points={pts(outer[i])} fill={oc[i]} />
          <polygon points={pts(side(A, B)[i])} fill="#3A2414" />
          <polygon points={pts(inner[i])} fill={ic[i]} />
        </motion.g>
      ))}
      <polygon points={pts([[8, 0.5], [30, 0.5], [27, 1.3], [9, 1.3]])} fill={G.hi} opacity=".85" />
      {[[2, 2], [98, 2], [2, 98], [98, 98]].map(([x, y], i) => gem(x, y, 3, G, i))}
      {gem(50, 2, 3.6, R, 4)}
    </svg>
  );
}

/* ── 보드 위 연출(모두 채운 면) ── 보드 전체를 덮는 0~8 좌표 svg 한 장에 그린다. */
export function BoardLayer({ z, children }) {
  return <svg aria-hidden="true" viewBox="0 0 8 8" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: z, pointerEvents: "none", overflow: "hidden" }}>{children}</svg>;
}
/* 주목: 칸 네 귀에 맞물리는 삼각 쐐기(한 귀마다 밝은 면·어두운 면) */
export function CornerWedges({ x, y, R = GOLD, delay = 0 }) {
  const s = 0.3, m = s * 0.34;
  const corner = (cx, cy, dx, dy) => (
    <g key={dx + "," + dy}>
      <polygon points={pts([[cx, cy], [cx + dx * s, cy], [cx + dx * m, cy + dy * m]])} fill={dy > 0 ? R.l1 : R.base} />
      <polygon points={pts([[cx, cy], [cx, cy + dy * s], [cx + dx * m, cy + dy * m]])} fill={dx > 0 ? R.l2 : R.l4} />
    </g>
  );
  return (
    <motion.g initial={{ opacity: 0, scale: 1.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, delay, ease: EASE }} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
      {corner(x, y, 1, 1)}{corner(x + 1, y, -1, 1)}{corner(x, y + 1, 1, -1)}{corner(x + 1, y + 1, -1, -1)}
    </motion.g>
  );
}
/* 이동 자취: 출발 칸에서 도착 칸으로 점점 굵어지는 띠. 축을 기준으로 밝은 반·어두운 반. */
export function MoveTrail({ from, to, R = GOLD }) {
  const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, w = 0.2;
  const a = [to[0] + nx * w, to[1] + ny * w], b = [to[0] - nx * w, to[1] - ny * w], litA = -nx - ny > 0;
  return (
    <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 0.9, 0.9, 0] }} transition={{ duration: 1.5, times: [0, 0.2, 0.55, 1], ease: "easeOut" }}>
      <polygon points={pts([from, a, to])} fill={litA ? R.l1 : R.l4} /><polygon points={pts([from, to, b])} fill={litA ? R.l4 : R.l1} />
    </motion.g>
  );
}
/* 도착: 팔각 고리(면 여덟 개)가 퍼지고, 두 면짜리 조각이 여덟 방향으로 흩어진다. */
const OCT = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2 - Math.PI / 8; return [Math.cos(a), Math.sin(a)]; });
export function LandingBurst({ x, y, R, small = false }) {
  const n = small ? 6 : 8, far = small ? 0.95 : 1.9;
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      {!small && (
        <motion.g initial={{ scale: 0.35, opacity: 1 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 0.9, ease: "easeOut" }} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
          {OCT.map((p, i) => { const q = OCT[(i + 1) % 8], k = 0.78, lit = -(p[0] + q[0]) - (p[1] + q[1]); return <polygon key={i} points={pts([p, q, [q[0] * k, q[1] * k], [p[0] * k, p[1] * k]])} fill={lit > 1 ? R.l1 : lit > 0 ? R.l2 : lit > -1 ? R.l3 : R.base} />; })}
        </motion.g>
      )}
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (small ? 0.4 : 0), c = Math.cos(a), s = Math.sin(a), l = small ? 0.16 : i % 2 ? 0.26 : 0.4, w = l * 0.32, ramp = i % 2 ? GOLD : R, litL = s - c > 0;
        return (
          <motion.g key={i} initial={{ x: c * 0.3, y: s * 0.3, opacity: 1 }} animate={{ x: c * far * (i % 2 ? 0.8 : 1), y: s * far * (i % 2 ? 0.8 : 1), opacity: 0 }} transition={{ duration: small ? 0.6 : 0.95, ease: "easeOut" }}>
            <polygon points={pts([[-c * l, -s * l], [-s * w, c * w], [c * l, s * l]])} fill={litL ? ramp.l1 : ramp.l4} />
            <polygon points={pts([[-c * l, -s * l], [s * w, -c * w], [c * l, s * l]])} fill={litL ? ramp.l4 : ramp.l1} />
          </motion.g>
        );
      })}
    </g>
  );
}

/* ── 월계수 ── 명판 양옆. on이면 잎이 아래에서 위로 차례로 돋는다. */
const LEAVES = [[9.5, 17, 20], [5, 14.5, -25], [8.5, 12.5, 15], [4, 9.5, -30], [8, 7.5, 10], [4.5, 4.5, -25]];
export function LegacyLaurel({ flip, size = 22, R = GOLD, on = true }) {
  return (
    <svg aria-hidden="true" width={size} height={size * 1.3} viewBox="0 0 16 21" style={{ transform: flip ? "scaleX(-1)" : "none", flexShrink: 0, overflow: "visible" }}>
      <path d={taperedStem(12, 20, 2.6, 12.5, 4, 2, 1.5, 0.5)} fill={R.l4} />
      {LEAVES.map(([x, y, a], i) => {
        const d = Math.sin((a * Math.PI) / 180) < 0 ? a : a + 180, r = (d * Math.PI) / 180, L = 5.4;
        return (
          <motion.g key={i} initial={false} animate={{ scale: on ? 1 : 0.55, opacity: on ? 1 : 0.45 }} transition={{ duration: 0.35, delay: on ? 0.25 + i * 0.06 : 0, ease: EASE }} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
            <FacetLeaf x={x - Math.cos(r) * L / 2} y={y - Math.sin(r) * L / 2} rot={d} sz={L / 1.35} R={R} mirror={!!flip} />
          </motion.g>
        );
      })}
    </svg>
  );
}

/* ── 명판 ── 도감 머리판과 같은 금색 판 + 어두운 바탕. 글이 바뀌면(turnKey) 판이 한 번 뒤집히며 새 글이 새겨진다. */
export function LegacyPlaque({ turnKey, lit, kind, icon, title, sub }) {
  const R = legacyRamp(kind);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 52, perspective: 600 }} aria-live="polite">
      <LegacyLaurel R={lit ? R : GOLD} on={lit} />
      <motion.div key={turnKey} initial={{ rotateX: -80, opacity: 0.2 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 0.4, ease: EASE }}
        style={{ minWidth: 168, maxWidth: "calc(100% - 68px)", height: 48, boxSizing: "border-box", padding: 3, borderRadius: 8, background: "linear-gradient(135deg," + GOLD.l1 + " 0%," + GOLD.l2 + " 28%," + GOLD.l4 + " 52%," + GOLD.l2 + " 74%," + GOLD.base + " 100%)", boxShadow: "0 3px 0 #14090380" }}>
        <div style={{ height: "100%", boxSizing: "border-box", padding: "0 14px", borderRadius: 5, background: "linear-gradient(180deg,#3A2414,#1D1108)", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minWidth: 0 }}>
          {icon}
          <div style={{ minWidth: 0, textAlign: "center", fontFamily: SITE_FONT }}>
            <div style={{ fontSize: 16, fontWeight: 900, lineHeight: 1.15, color: "#FFF3D3", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
            {sub && <div style={{ fontSize: 10.5, fontWeight: 800, lineHeight: 1.3, color: lit ? R.l1 : GOLD.l2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</div>}
          </div>
        </div>
      </motion.div>
      <LegacyLaurel R={lit ? R : GOLD} on={lit} flip />
    </div>
  );
}

/* ── 카드 ── 소셜 게시물(PostShell)과 같은 상아색 카드. head: 머리줄, media: 어두운 바탕 위 액자, children: 재생 막대·버튼 */
export function LegacyCard({ head, children, style }) {
  return (
    <div style={{ width: "100%", boxSizing: "border-box", background: T.ivoryHi, borderRadius: 16, border: "1px solid " + LEGACY_LINE, boxShadow: "0 3px 0 #B59A6E, 0 24px 50px -20px rgba(0,0,0,.7)", overflow: "hidden", color: LEGACY_INK, fontFamily: SITE_FONT, ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px" }}>{head}</div>
      {children}
    </div>
  );
}
/** 카드 머리줄의 제목 두 줄 — 수 이름(또는 대국 제목)과 그 아래 설명. */
export function LegacyHeading({ icon, title, sub }) {
  return (
    <>
      <span aria-hidden="true" style={{ display: "inline-flex", flexShrink: 0 }}>{icon}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 900, lineHeight: 1.25, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
        {sub && <div style={{ fontSize: 11.5, fontWeight: 700, color: LEGACY_SOFT, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>}
      </div>
    </>
  );
}

/* ── 진행 표시 ── 한 수에 보석 하나, 금실로 꿰인 듯 이어진다. 유산 수는 등급 색의 큰 보석. */
const PALE = { hi: "#FFFDF6", l1: "#EFE3C8", l2: "#E2D2AE", l3: "#D3BF95", l4: "#C5AF82", base: "#B49C6D", gem: "#FFFDF6" };
export function LegacyTrack({ steps, step, hero, kind, onGo, labelOf }) {
  const R = legacyRamp(kind), n = steps.length, at = steps.indexOf(step);
  const edge = 50 / n;   // 첫·끝 보석의 가운데까지(%)
  return (
    <div role="group" style={{ position: "relative", display: "flex", height: 34 }}>
      <span aria-hidden="true" style={{ position: "absolute", left: edge + "%", right: edge + "%", top: 15, height: 4, borderRadius: 2, background: "linear-gradient(180deg," + PALE.l3 + " 50%," + PALE.base + " 50%)" }} />
      <motion.span aria-hidden="true" initial={false} animate={{ width: (at > 0 ? (at / n) * 100 : 0) + "%" }} transition={{ duration: 0.35, ease: EASE }} style={{ position: "absolute", left: edge + "%", top: 15, height: 4, borderRadius: 2, background: "linear-gradient(180deg," + GOLD.l2 + " 50%," + GOLD.l4 + " 50%)" }} />
      {steps.map((s) => {
        const h = s === hero, on = s <= step, cur = s === step, size = h ? 26 : 16;
        return (
          <button key={s} type="button" onClick={() => onGo(s)} aria-label={labelOf(s)} title={labelOf(s)} aria-current={cur ? "step" : undefined} style={{ position: "relative", flex: 1, minWidth: 0, padding: 0, border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <motion.svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" initial={false} animate={{ scale: cur ? 1.3 : 1 }} transition={{ duration: 0.25, ease: EASE }} style={{ overflow: "visible", opacity: h && !on ? 0.55 : 1 }}>
              <FacetDiamond cx={10} cy={10} r={9.5} R={h ? R : on ? GOLD : PALE} gem={on || h} />
            </motion.svg>
          </button>
        );
      })}
    </div>
  );
}

/* ── 버튼 ── 사이트 공용 버튼과 같은 금색(주)·흰 바탕(보조) */
export const legacyBtn = (primary, disabled) => ({ height: 38, width: primary ? undefined : 44, minWidth: primary ? 128 : undefined, padding: primary ? "0 16px" : 0, boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 10, fontFamily: SITE_FONT, fontSize: 13, fontWeight: 800,
  border: primary ? "none" : "1px solid #C9B58C", background: primary ? "linear-gradient(180deg," + T.brass + ",#A8842F)" : "#fff", color: primary ? "#241509" : T.ink, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1 });
