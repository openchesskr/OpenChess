// (v0.8.5, 사용자 요청) 일일 퍼즐 전용 화면 — 퍼즐 번호 하나에서 날짜로 고른 라인 하나(lib/dailyLine.js)만 푼다.
//  예전엔 일일 퍼즐을 누르면 그 번호의 퍼즐 전체(모든 라인·모식도)가 일반 풀이 화면으로 열렸다.
//  · 왼쪽(휴대폰은 위): 크림색 판 위의 풀이 보드 — 학습 탭 추가 학습·플레이 탭 메인 퍼즐과 같은 PuzzleSolver(themePuzzles.jsx)
//  · 오른쪽(휴대폰은 아래): 날짜·퍼즐 번호·라인 번호, 찾을 내 수 진행(보석), 완료 표시
//  · 풀면: 일일 퍼즐 완료(onSolved, id "daily:날짜") + 원래 퍼즐의 그 라인 풀이로도 인정(onLineSolved — 별·XP는 서버가 그 퍼즐의 실제 라인으로 확인)
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { T } from "../lib/theme.js";
import { t, WORD_BREAK } from "../lib/i18n.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { ChevronLeft } from "../components/ocIcons.jsx";
import { FacetCrown, FacetDiamond, GOLD, facetRamp } from "../components/facetIcons.jsx";
import { useNarrow, puzzleThemeLabel } from "./common.jsx";
import { PuzzleSolver } from "./themePuzzles.jsx";
import { isDailyLine } from "../lib/dailyLine.js";

const PAPER = "#F1E6D0", INK = "#2A1B0E", SOFT = "#7A6648";
const ACCENT = "#C49A50";   // 사이트 금빛 갈색(T.brass)

/* 찾을 내 수 진행 — 찾은 수는 금빛 보석, 지금 찾을 수는 갈색 보석, 남은 수는 작은 어두운 보석 */
function DailyGems({ total, found, solved, size = 20 }) {
  return (
    <div role="list" aria-label={t("{0}/{1} 완료", solved ? total : found, total)} style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
      {Array.from({ length: total }, (_, i) => {
        const done = solved || i < found, cur = !solved && i === found;
        return (
          <svg key={i} role="listitem" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <FacetDiamond cx={12} cy={12} r={done || cur ? 10 : 7.5} R={done ? GOLD : cur ? facetRamp(ACCENT) : facetRamp("#6B5A45")} gem={done || cur} />
          </svg>
        );
      })}
    </div>
  );
}

/* 완료 표지 — 파셋 왕관 */
function DailyDoneMark({ size = 46 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <FacetCrown x={24} y={26} s={38} R={GOLD} />
    </svg>
  );
}

const fmtDate = (d) => String(d || "").replace(/-/g, "/");

export function DailyPuzzleScreen({ puzzle, solved, streak, onClose, onSolved, onLineSolved }) {
  const narrow = useNarrow(860);
  const [found, setFound] = useState(0);
  const [state, setState] = useState("idle");
  const reportedRef = useRef(false);
  useEffect(() => { setFound(0); setState("idle"); reportedRef.current = false; window.scrollTo({ top: 0, behavior: "auto" }); }, [puzzle && puzzle.id]);
  if (!isDailyLine(puzzle)) return null;   // 옛 형식 객체는 호출부(PuzzleTab)가 걸러 낸다 — 여기선 방어만
  const total = (puzzle.line.length + 1) / 2;
  const isSolved = !!(solved && solved.has(puzzle.id));
  const done = isSolved || state === "ok";
  const theme = (puzzle.themes || [])[0];
  const p = { id: puzzle.id, fen: puzzle.startFen, sol: puzzle.line };
  const handleSolved = () => {
    if (reportedRef.current) return;   // 다시 풀기로 또 풀어도 한 번만 알린다
    reportedRef.current = true;
    if (onSolved) onSolved(puzzle.id);
    if (onLineSolved && puzzle.srcId && puzzle.srcTag) onLineSolved(puzzle.srcId, puzzle.srcTag, null);
  };
  const chip = (txt, gold) => (
    <span style={{ display: "inline-flex", alignItems: "center", height: 26, padding: "0 10px", borderRadius: 999, fontSize: 12, fontWeight: 800, whiteSpace: "nowrap",
      background: gold ? "linear-gradient(180deg,#3A2516,#24150B)" : "rgba(255,255,255,.06)", border: "1px solid " + (gold ? "#6B4F22" : "rgba(235,221,196,.16)"), color: gold ? T.brassHi : T.ivory }}>{txt}</span>
  );
  const info = (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
      <div style={{ borderRadius: 16, background: "linear-gradient(180deg," + T.ebony3 + "," + T.ebony2 + ")", border: "1px solid #000", boxShadow: "inset 0 1px 0 rgba(255,255,255,.06), 0 8px 18px -10px rgba(0,0,0,.7)", padding: 16 }}>
        <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".22em", color: ACCENT }}>DAILY LINE</div>
        <div style={{ marginTop: 4, fontSize: 17, fontWeight: 900, color: T.ivoryHi, lineHeight: 1.3, wordBreak: WORD_BREAK }}>{puzzle.name || puzzle.opening || t("일일 퍼즐")}</div>
        {puzzle.opening && puzzle.name && puzzle.opening !== puzzle.name && <div style={{ marginTop: 3, fontSize: 12.5, fontWeight: 700, color: "rgba(235,221,196,.62)" }}>{puzzle.opening}</div>}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
          {puzzle.srcNo != null && chip(t("퍼즐 #{0}", puzzle.srcNo), true)}
          {chip(t("라인 {0}", puzzle.lineNo), true)}
          {theme && chip(puzzleThemeLabel(theme), false)}
        </div>
        <div style={{ height: 1, background: "rgba(235,221,196,.10)", margin: "14px 0 12px" }} />
        <div style={{ fontSize: 12.5, fontWeight: 800, color: T.ivory, marginBottom: 8 }}>{t("내 수 {0}개를 찾으세요", total)}</div>
        <DailyGems total={total} found={Math.min(found, total)} solved={done} />
        <p style={{ margin: "12px 0 0", fontSize: 12, lineHeight: 1.6, color: "rgba(235,221,196,.62)", fontWeight: 600 }}>{t("이 라인 하나만 풀면 오늘의 퍼즐이 끝납니다.")}</p>
      </div>
      <AnimatePresence initial={false}>
        {done && (
          <motion.div key="done" initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.28 }}
            style={{ display: "flex", alignItems: "center", gap: 12, borderRadius: 16, padding: "12px 14px", background: "linear-gradient(180deg,#3A2516,#24150B)", border: "1px solid #6B4F22", boxShadow: "0 0 0 1px rgba(236,203,134,.12) inset" }}>
            <DailyDoneMark />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 900, color: T.brassHi }}>{t("일일 퍼즐 완료")}</div>
              {streak > 0 && <div style={{ marginTop: 2, fontSize: 12, fontWeight: 700, color: "rgba(236,203,134,.72)" }}>{t("{0}일 연속", streak)}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
  return (
    <div style={{ fontFamily: SITE_FONT, maxWidth: 1040, margin: "0 auto", padding: narrow ? "4px 0 24px" : "8px 0 32px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <button type="button" onClick={onClose} className="press" aria-label={t("뒤로")} style={{ width: 38, height: 38, borderRadius: 11, border: "1px solid #000", background: T.ebony2, color: T.ivoryHi, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
          <ChevronLeft size={18} />
        </button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: ACCENT }}>{t("일일 퍼즐")}</div>
          <div style={{ fontSize: narrow ? 19 : 22, fontWeight: 900, color: T.ivoryHi, lineHeight: 1.15 }}>{fmtDate(puzzle.date)}</div>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: narrow ? "minmax(0, 1fr)" : "minmax(0, 1fr) 300px", gap: 16, alignItems: "start" }}>
        <div style={{ borderRadius: 16, background: PAPER, border: "1px solid #DCCBA8", boxShadow: "0 4px 0 #B59A6E, 0 9px 16px -9px rgba(0,0,0,.55)", padding: 14, minWidth: 0 }}>
          <PuzzleSolver p={p} onSolved={handleSolved} label={<span style={{ color: SOFT }}>{t("{0} 일일 퍼즐", fmtDate(puzzle.date))}</span>}
            onStep={(n, st) => { setFound(n); setState(st); }} />
        </div>
        {info}
      </div>
    </div>
  );
}
