// 유산·대국 재생 부품 한 벌 — 재생 화면·공유 링크 페이지·새 게시물 미리보기가 함께 쓴다.
//  (v0.8.9, 사용자 요청) 단순하게 다시 디자인: 소셜 게시물과 같은 상아색 카드 + 사이트의 다른 보드와 같은 나무 테두리 보드. 금색 액자·보석·월계수·명판·자취·조각 같은 장식은 없앴다.
import React from "react";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "./engineLines.jsx";
import { QCOLOR } from "../lib/moveKinds.js";

export const LEGACY_INK = "#2A1B0E", LEGACY_SOFT = "#7A6648", LEGACY_LINE = "#D6C29A";
/** 등급 색. 대국 게시물(game)은 브라스. */
export const legacyColor = (kind) => QCOLOR[kind] || T.brass;

/* ── 카드 ── 소셜 게시물(PostShell)과 같은 상아색 카드. head: 머리줄, children: 보드·재생 막대·버튼 */
export function LegacyCard({ head, children, style }) {
  return (
    <div style={{ width: "100%", boxSizing: "border-box", background: T.ivoryHi, borderRadius: 16, border: "1px solid " + LEGACY_LINE, boxShadow: "0 3px 0 #B59A6E", overflow: "hidden", color: LEGACY_INK, fontFamily: SITE_FONT, ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px" }}>{head}</div>
      {children}
    </div>
  );
}
/** 카드 머리줄의 제목 두 줄 — 수 이름(또는 대국 제목)과 그 아래 설명. */
export function LegacyHeading({ icon, title, sub }) {
  return (
    <>
      {icon && <span aria-hidden="true" style={{ display: "inline-flex", flexShrink: 0 }}>{icon}</span>}
      <div style={{ flex: 1, minWidth: 0, paddingLeft: icon ? 0 : 4 }}>
        <div style={{ fontSize: 15, fontWeight: 900, lineHeight: 1.25, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
        {sub && <div style={{ fontSize: 11.5, fontWeight: 700, color: LEGACY_SOFT, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>}
      </div>
    </>
  );
}

/* ── 진행 표시 ── 한 수에 막대 하나. 지나온 수는 브라스, 유산 수는 등급 색(조금 더 두껍게). 눌러서 이동. */
export function LegacyTrack({ steps, step, hero, kind, onGo, labelOf }) {
  return (
    <div role="group" style={{ display: "flex", gap: 3, height: 26 }}>
      {steps.map((s) => {
        const h = s === hero, on = s <= step;
        return (
          <button key={s} type="button" onClick={() => onGo(s)} aria-label={labelOf(s)} title={labelOf(s)} aria-current={s === step ? "step" : undefined} style={{ flex: 1, minWidth: 0, padding: 0, border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center" }}>
            <span style={{ width: "100%", height: h ? 10 : 6, borderRadius: 5, background: h ? legacyColor(kind) : on ? T.brass : "#E2D2AE", opacity: h && !on ? 0.45 : 1, transition: "background .2s ease, opacity .2s ease" }} />
          </button>
        );
      })}
    </div>
  );
}

/* ── 버튼 ── 사이트 공용 버튼과 같은 금색(주)·흰 바탕(보조) */
export const legacyBtn = (primary, disabled) => ({ height: 38, width: primary ? undefined : 44, minWidth: primary ? 128 : undefined, padding: primary ? "0 16px" : 0, boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 10, fontFamily: SITE_FONT, fontSize: 13, fontWeight: 800,
  border: primary ? "none" : "1px solid #C9B58C", background: primary ? "linear-gradient(180deg," + T.brass + ",#A8842F)" : "#fff", color: primary ? "#241509" : T.ink, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1 });
