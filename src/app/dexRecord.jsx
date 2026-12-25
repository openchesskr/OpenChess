// (v0.9.0, 사용자 요청) 오프닝 도감의 전적 칩("7승 2무 3패 58%")을 누르면 뜨는 카드 — 그 수순까지 둔 내 chess.com 대국을 최근순으로 나열한다.
//  카드·대국 줄·쪽 넘김은 집중 분석 "유저 통계"의 대국 목록과 같은 부품(analysis.jsx UserGameRow, ListPager)을 그대로 쓴다. 칩이 세는 대국(양쪽 색 모두)과 목록이 항상 같다.
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { T } from "../lib/theme.js";
import { t, tx } from "../lib/i18n.js";
import { stripSuffix, moveNumber } from "../lib/chessRules.js";
import { computeRatingChanges } from "../lib/chesscom.js";
import { X } from "../components/ocIcons.jsx";
import { ListPager } from "../components/uiPrimitives.jsx";
import { SITE_FONT, SEQ_FONT } from "../components/engineLines.jsx";
import CustomScroll from "../components/CustomScroll.jsx";
import { UserGameRow, adaptMyGame } from "./analysis.jsx";

const PAGE_ROWS = 6;

export function DexRecordCard({ path, name, games, onClose, onOpenGame, onOpenGameAnalyze }) {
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
  // 도감 화면(끌기·확대 제스처)과 층(isolation)에서 벗어나도록 body에 그린다. 리뷰 창(z-index 300)보다는 아래라, 리뷰를 닫으면 이 목록으로 돌아온다.
  return createPortal(
    <div className="oc-modal-bg" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 95, background: "rgba(10,6,3,.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={t("최근 대국")} data-dex-record="" onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 460, maxHeight: "min(86dvh, 640px)", display: "flex", flexDirection: "column", boxSizing: "border-box", background: T.paper, border: "1px solid " + T.brass, borderRadius: 12, padding: 13 }}>
        <div className="flex items-start justify-between" style={{ gap: 8, marginBottom: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: T.ink }}>{t("최근 대국")}</div>
            {name && <div style={{ fontSize: 12.5, fontWeight: 700, color: T.book, marginTop: 3 }}>{name}</div>}
            <div style={{ fontSize: 12, fontWeight: 700, color: T.inkSoft, fontFamily: SEQ_FONT, marginTop: 2, overflowWrap: "anywhere" }}>{seq}</div>
          </div>
          <button type="button" onClick={onClose} aria-label={t("닫기")} className="press" style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 8, border: "1px solid " + T.brass, background: "transparent", color: T.brass, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={15} /></button>
        </div>
        {list.length > 0 && (
          <div style={{ fontSize: 12, fontWeight: 800, color: T.ink, fontFamily: SITE_FONT, marginBottom: 8 }}>{tx("{0}승 {1}무 {2}패", w, d, l)} <span style={{ color: T.inkSoft }}>{Math.round((100 * w) / list.length)}%</span></div>
        )}
        <CustomScroll style={{ flex: "0 1 auto", minHeight: 0, display: "flex", flexDirection: "column" }} contentStyle={{ height: "auto", minHeight: 0, paddingRight: 6 }}>
          <div>
            {list.length === 0 ? <p style={{ fontSize: 12, color: T.inkSoft }}>{t("최근 대국 없음")}</p>
              : list.slice(cur * PAGE_ROWS, cur * PAGE_ROWS + PAGE_ROWS).map((g) => (
                <UserGameRow key={g.id || g.endTime + "-" + g.moves.length} g={g} ratingChange={changes.get(g._orig)} onOpenMyGame={(moves) => onOpenGame && onOpenGame(moves, path.length)} onOpenMyGameAnalyze={onOpenGameAnalyze} />
              ))}
          </div>
        </CustomScroll>
        <ListPager page={cur} setPage={setPage} pageCount={pageCount} />
      </div>
    </div>, document.body);
}
