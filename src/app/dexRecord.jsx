// (v0.9.0, 사용자 요청) 오프닝 도감의 전적 칩("7승 2무 3패 58%")을 누르면 뜨는 카드 — 그 수순까지 둔 내 chess.com 대국을 최근순으로 나열한다.
//  모식도 "안"에서 그 블록 옆에 말풍선으로 붙는다 — 자리·꼬리·배율·최대 높이는 수 카드(DexMoveBlock)와 똑같이 dex.jsx가 계산해 넘긴다(schematicCard.js placeCard).
//  카드·대국 줄·쪽 넘김은 집중 분석 "유저 통계"의 대국 목록과 같은 부품(analysis.jsx UserGameRow, ListPager)을 그대로 쓴다. 칩이 세는 대국(양쪽 색 모두)과 목록이 항상 같다.
import React, { useEffect, useMemo, useState } from "react";
import { T } from "../lib/theme.js";
import { t, tx } from "../lib/i18n.js";
import { stripSuffix, moveNumber } from "../lib/chessRules.js";
import { computeRatingChanges } from "../lib/chesscom.js";
import { X } from "../components/ocIcons.jsx";
import { ListPager } from "../components/uiPrimitives.jsx";
import { SITE_FONT, SEQ_FONT } from "../components/engineLines.jsx";
import { SCHEM_CARD } from "../lib/schematicCard.js";
import { UserGameRow, adaptMyGame } from "./analysis.jsx";

const PAGE_ROWS = 5;

/** 카드의 말풍선 꼬리 — 카드가 놓인 쪽(side: 블록의 오른쪽·왼쪽·아래·위)에서 블록을 향한다. pos(px)는 카드 가장자리에서 블록 중심이 있는 지점. 수 카드와 최근 대국 카드가 함께 쓴다. */
export function CardTail({ side, pos, dark }) {
  if (pos == null) return null;
  const v = side === "below" || side === "above", at = { below: "top", above: "bottom", right: "left", left: "right" }[side];
  const fill = dark ? { below: "#33261A", above: "#221610" }[side] || "#2C1E13" : { below: "#FBF5E8", above: "#E2D2B2" }[side] || "#F1E4CB", clear = "9px solid transparent";
  const tip = { below: "Bottom", above: "Top", right: "Right", left: "Left" }[side];
  return <div aria-hidden="true" style={{ position: "absolute", [at]: -9, [v ? "left" : "top"]: pos, transform: v ? "translateX(-50%)" : "translateY(-50%)", width: 0, height: 0, ...(v ? { borderLeft: clear, borderRight: clear } : { borderTop: clear, borderBottom: clear }), ["border" + tip]: "9px solid " + fill }} />;
}

export function DexRecordCard({ path, name, games, onClose, onOpenGame, onOpenGameAnalyze, side = "right", tailPos = null, scale = 1, maxH, boxRef, style }) {
  const key = path.map(stripSuffix).join(" ");
  const list = useMemo(() => {
    const p = key.split(" ");
    return (games || []).filter((g) => g.moves.length >= p.length && p.every((s, i) => stripSuffix(g.moves[i]) === s)).map(adaptMyGame).sort((a, b) => (b.endTime || 0) - (a.endTime || 0));
  }, [games, key]);
  const changes = useMemo(() => computeRatingChanges(games || []), [games]);
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [key]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };   // 모식도 전체 화면의 Esc보다 먼저 받아 카드만 닫는다
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_ROWS)), cur = Math.min(page, pageCount - 1);
  const w = list.filter((g) => g.result === "win").length, l = list.filter((g) => g.result === "loss").length, d = list.length - w - l;
  const seq = path.map((s, i) => (i % 2 === 0 ? moveNumber(i) : "") + s).join(" ");
  return (
    <div ref={boxRef} className="no-pan" {...SCHEM_CARD} data-dex-record="" role="dialog" aria-label={t("최근 대국")} onPointerDown={(e) => e.stopPropagation()}
      style={{ borderRadius: 16, background: "linear-gradient(180deg,#FBF5E8,#E2D2B2)", boxShadow: "0 10px 30px -8px rgba(0,0,0,.65)", border: "1px solid #CDB98E", position: "absolute", boxSizing: "border-box", cursor: "default", transform: scale !== 1 ? "scale(" + scale + ")" : undefined, transformOrigin: "0 0", ...style }}>
      <CardTail side={side} pos={tailPos} />
      <button type="button" onClick={onClose} aria-label={t("닫기")} className="press" style={{ position: "absolute", top: 8, right: 8, width: 24, height: 24, borderRadius: 7, border: "none", background: "rgba(0,0,0,.15)", color: T.ink, cursor: "pointer", zIndex: 5, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={14} /></button>
      {/* 자리보다 길면 카드 안에서 스크롤 — 마지막 자식이 스크롤 칸이어야 한다(dex.jsx가 이 칸의 높이로 자리를 정한다) */}
      <div style={{ maxHeight: maxH, overflowY: "auto", overscrollBehavior: "contain", touchAction: "pan-y", padding: 12, boxSizing: "border-box", borderRadius: 15 }}>
        <div style={{ paddingRight: 30, marginBottom: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: T.ink }}>{t("최근 대국")}</div>
          {name && <div style={{ fontSize: 12.5, fontWeight: 700, color: T.book, marginTop: 3 }}>{name}</div>}
          <div style={{ fontSize: 12, fontWeight: 700, color: T.inkSoft, fontFamily: SEQ_FONT, marginTop: 2, overflowWrap: "anywhere" }}>{seq}</div>
          {list.length > 0 && <div style={{ fontSize: 12, fontWeight: 800, color: T.ink, fontFamily: SITE_FONT, marginTop: 5 }}>{tx("{0}승 {1}무 {2}패", w, d, l)} <span style={{ color: T.inkSoft }}>{Math.round((100 * w) / list.length)}%</span></div>}
        </div>
        <div>
          {list.length === 0 ? <p style={{ fontSize: 12, color: T.inkSoft, margin: 0 }}>{t("최근 대국 없음")}</p>
            : list.slice(cur * PAGE_ROWS, cur * PAGE_ROWS + PAGE_ROWS).map((g) => (
              <UserGameRow key={g.id || g.endTime + "-" + g.moves.length} g={g} ratingChange={changes.get(g._orig)} onOpenMyGame={(moves) => onOpenGame && onOpenGame(moves, path.length)} onOpenMyGameAnalyze={onOpenGameAnalyze} />
            ))}
        </div>
        <ListPager page={cur} setPage={setPage} pageCount={pageCount} />
      </div>
    </div>
  );
}
