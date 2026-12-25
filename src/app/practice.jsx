// (v0.7.6, 사용자 요청) 학습 탭 "맞춤 학습" — 분석 탭으로 옮긴 성장 분석(최근 5판)의 약점 진단과 이어지는 두 가지 학습.
//  · 복습: 내가 실수·블런더를 둔 바로 그 포지션을 다시 풀기. 보드에 직접 두고, 엔진 최선수나 그에 버금가는 좋은 수면 정답(lib/practicePlan.js).
//    두 번 틀리면 정답 화살표 힌트. 맞힌 문제는 이 기기에 기억(oc_drill_done_v1)하고 뒤로 미룬다.
//    (v0.8.8, 사용자 요청) 카드를 분석 탭 성장 분석의 "실수 기록" 블록 그대로(같은 부품 — growth.jsx MistakeHead·MistakeWhy·mistakeBox·logPill·altPill) 다시 짜고,
//    복습에 필요한 것(직접 두는 보드, 안내 한 줄, 정답 보기·다음 문제, 진행 표시)만 끼워 넣었다. 답을 알려 주는 것(대신 둘 수 있는 수, 승률이 떨어진 이유)은 풀거나 정답을 본 뒤에만 보인다.
//  · 추가 학습: (v0.7.8) 최근에 본 레슨의 테마 퍼즐 — app/themePuzzles.jsx.
// 엔진을 돌리지 않는다 — 성장 분석이 이미 리뷰해 둔(캐시) 판만 쓴다(growth.jsx useCachedGrowth). 리뷰된 판이 없으면 분석 탭으로 안내한다.
import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { Board, Mascot, useBoardSize, useNarrow } from "./common.jsx";
import { History, Check, Eye, RotateCcw, ChevronRight } from "../components/ocIcons.jsx";
import { ThemePuzzles } from "./themePuzzles.jsx";
import { useCachedGrowth, GROWTH_CARD, MistakeHead, MistakeWhy, mistakeBox, logPill, altPill, brassBox } from "./growth.jsx";
import { phaseLabel, betterMoves } from "../lib/growthAnalysis.js";
import { drillQueue, isDrillAnswer } from "../lib/practicePlan.js";
import { boardOf, turnOf, legalTargets, playMove, sqToRc, rcToSq } from "../lib/lessons/engine.js";
import { sansToFen, moveNumber } from "../lib/chessRules.js";
import { playSfx } from "../lib/prefs.js";
import { t } from "../lib/i18n.js";

const DONE_KEY = "oc_drill_done_v1";
const loadDone = () => { try { const a = JSON.parse(window.localStorage.getItem(DONE_KEY) || "[]"); return new Set(Array.isArray(a) ? a.slice(-400) : []); } catch { return new Set(); } };
const saveDone = (set) => { try { window.localStorage.setItem(DONE_KEY, JSON.stringify([...set].slice(-400))); } catch { /* 저장 실패해도 문제 풀이는 계속 */ } };

const LINE = "#DCCBA8";
const pill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 12px", borderRadius: 10, border: on ? "none" : "1px solid " + LINE, background: on ? T.ebony2 : "rgba(255,255,255,.55)", color: on ? T.brassHi : T.ink, fontSize: 12.5, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT, whiteSpace: "nowrap" });

/* ── 복습 문제 한 개 ── */
function DrillBlock({ item, onSolved, onReview, footer }) {
  const m = item.m, g = m.game;
  const fen0 = useMemo(() => { try { return sansToFen(g.sans.slice(0, m.ply)); } catch { return null; } }, [g.sans, m.ply]);
  const [fen, setFen] = useState(fen0), [sel, setSel] = useState(null), [wrong, setWrong] = useState(0), [state, setState] = useState("idle"), [wrongAt, setWrongAt] = useState(null), [lastTo, setLastTo] = useState(null);
  useEffect(() => { setFen(fen0); setSel(null); setWrong(0); setState("idle"); setWrongAt(null); setLastTo(null); }, [item.key, fen0]);
  const boardMax = useNarrow(720) ? 280 : 232;
  const [size, setRef] = useBoardSize(boardMax, 0);
  const board = useMemo(() => (fen ? boardOf(fen) : null), [fen]);
  const best = useMemo(() => betterMoves(m), [m]);
  const bestSan = best[0] ? best[0].san : null;
  const showHint = !!bestSan && !!fen0 && state !== "ok" && (wrong >= 2 || state === "shown");
  const hintArrow = useMemo(() => {
    if (!showHint) return [];
    const want = bestSan.replace(/[+#]/g, "");
    for (const f of "abcdefgh") for (let r = 1; r <= 8; r++) {   // 정답 수의 출발·도착 칸: 합법 수를 두어 보고 SAN이 같은 것
      for (const to of legalTargets(fen0, f + r)) { const pm = playMove(fen0, f + r, to); if (pm && pm.san.replace(/[+#]/g, "") === want) return [{ from: sqToRc(f + r), to: sqToRc(to), kind: "tactic", color: state === "shown" ? "#6EBF4A" : T.brassHi, width: 0.13 }]; }
    }
    return [];
  }, [showHint, bestSan, fen0, state]);
  if (!fen0 || !board) return null;
  const me = turnOf(fen0), canMove = state !== "ok" && state !== "shown";
  const targets = canMove && sel ? legalTargets(fen, rcToSq(sel[0], sel[1])).map(sqToRc) : [];
  const attempt = (from, to) => {
    if (!canMove) return;
    const played = playMove(fen0, rcToSq(from[0], from[1]), rcToSq(to[0], to[1]));
    setSel(null);
    if (!played) return;
    if (isDrillAnswer(m, played.san)) {
      setFen(played.fen); setLastTo(to); setState("ok"); playSfx(played.mv.captured ? "capture" : "move"); onSolved(item.key);
    } else {
      setWrong((w) => w + 1); setState("bad"); setWrongAt(to); setTimeout(() => setWrongAt(null), 700);
    }
  };
  const onSquareClick = (rc) => {
    if (!canMove) return;
    const p = board[rc[0]][rc[1]];
    if (sel && targets.some(([r, c]) => r === rc[0] && c === rc[1])) { attempt(sel, rc); return; }
    setSel(p && p.c === me ? rc : null);
  };
  const reveal = () => setState("shown");
  const msg = state === "ok" ? t("정답. 실전보다 훨씬 좋은 수입니다.")
    : state === "shown" ? t("정답은 {0}입니다.", bestSan || "")
    : state === "bad" ? (wrong >= 2 ? t("화살표 힌트를 참고해 다시 두어 보세요.") : t("그 수도 아쉽습니다. 다시 찾아보세요."))
    : t("실전에서는 {0}{1:을/를} 두었습니다. 더 나은 수를 찾아보세요.", moveNumber(m.ply), m.san);
  const over = state === "ok" || state === "shown";
  return (
    <div style={mistakeBox(true)}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
        <div ref={setRef} style={{ flex: "0 1 " + boardMax + "px", minWidth: 0, display: "flex", justifyContent: "center", alignSelf: "flex-start" }}>
          <Board board={board} flip={me === "b"} size={size} showEval={false} showCoords={false} interactive={canMove}
            selected={sel} legalTargets={targets} onSquareClick={onSquareClick}
            onPieceDrag={(rc) => { if (canMove) { const p = board[rc[0]][rc[1]]; if (p && p.c === me) setSel(rc); } }}
            onDrop={(rc) => { if (sel) attempt(sel, rc); }} onMove={(from, to) => attempt(from, to)}
            haloSquares={lastTo ? [lastTo] : []} arrows={hintArrow} wrongAt={wrongAt} />
        </div>
        <div style={{ flex: "1 1 190px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <MistakeHead m={m} onReview={onReview} />
          <div style={{ ...brassBox, marginTop: 2, display: "flex", alignItems: "center", gap: 8 }}>
            <Mascot name={me === "w" ? "milku" : "kokoa"} emotion={state === "ok" ? "great" : state === "bad" ? "surprise" : "think"} size={34} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={state + ":" + wrong} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} aria-live="polite"
                style={{ margin: 0, flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 700, lineHeight: 1.5, color: state === "ok" ? T.best : state === "bad" ? T.blunder : T.ink }}>{msg}</motion.p>
            </AnimatePresence>
          </div>
          <div style={{ marginTop: "auto", paddingTop: 2 }}>
            {canMove ? <button type="button" onClick={reveal} className="press" style={pill(false)}><Eye size={14} />{t("정답 보기")}</button>
              : <button type="button" onClick={() => { setFen(fen0); setState("idle"); setWrong(0); setLastTo(null); }} className="press" style={pill(false)}><RotateCcw size={14} />{t("다시 풀기")}</button>}
          </div>
        </div>
      </div>
      {over && best.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontFamily: SITE_FONT, color: T.inkSoft, fontSize: 11, fontWeight: 800, marginBottom: 4 }}>{t("대신 둘 수 있는 수")}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {best.map((b) => <span key={b.san} style={{ ...altPill(false, b.best), cursor: "default" }}><span>{moveNumber(m.ply)}{b.san}</span>
              {b.win != null && <span style={{ fontSize: 11, fontWeight: 800, color: b.best ? T.best : T.inkSoft }}>{Math.round(b.win)}%</span>}</span>)}
          </div>
        </div>
      )}
      {over && <MistakeWhy m={m} />}
      {footer}
    </div>
  );
}

const PHASES = ["opening", "middle", "end"];
export function DrillSection({ g, onReview, onGoAnalysis, empty }) {
  const [done, setDone] = useState(loadDone);
  const [phase, setPhase] = useState("all");
  const all = useMemo(() => (g ? drillQueue(g, done) : []), [g, done]);
  const count = (k) => all.filter((x) => x.m.phase === k).length;
  const ph = phase !== "all" && count(phase) ? phase : "all";   // 고른 구간의 문제가 없어지면(대국이 바뀜) 전체로
  const queue = ph === "all" ? all : all.filter((x) => x.m.phase === ph);
  // 지금 푸는 문제는 키로 붙잡아 둔다 — 맞히면 목록 순서가 바뀌어도(맞힌 문제는 뒤로) 정답 화면이 그대로 남고, "다음 문제"로 넘어간다.
  const [curKey, setCurKey] = useState(null);
  const solvedN = all.filter((x) => x.done).length;
  const item = queue.find((x) => x.key === curKey) || queue[0];
  const idx = item ? queue.indexOf(item) : 0;
  const goNext = () => {
    if (!item) return;
    const rest = queue.filter((x) => x.key !== item.key);
    const nx = rest.find((x) => !x.done) || rest[0];
    if (nx) setCurKey(nx.key);
  };
  const onSolved = (key) => { setCurKey(key); markDone(key); };
  const markDone = (key) => setDone((prev) => { if (prev.has(key)) return prev; const n = new Set(prev); n.add(key); saveDone(n); return n; });
  const footer = queue.length > 1 ? (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, paddingTop: 10, borderTop: "1px solid " + LINE }}>
      <div style={{ display: "flex", gap: 5, flex: 1, flexWrap: "wrap" }}>
        {queue.map((x, i) => <button key={x.key} type="button" aria-label={t("{0}번 문제", i + 1)} aria-current={i === idx || undefined} onClick={() => setCurKey(x.key)} className="press"
          style={{ width: 20, height: 20, borderRadius: 6, border: i === idx ? "2px solid " + T.ink : "1px solid " + LINE, background: x.done ? "#A9C589" : "rgba(255,255,255,.6)", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{x.done && <Check size={11} color={T.best} />}</button>)}
      </div>
      <button type="button" onClick={goNext} className="press" style={pill(true)}>{t("다음 문제")}<ChevronRight size={14} /></button>
    </div>
  ) : null;
  return (
    <div style={{ ...GROWTH_CARD, marginBottom: 0, padding: "12px 14px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span aria-hidden="true" style={{ flexShrink: 0, width: 28, height: 26, borderRadius: 7, display: "inline-flex", alignItems: "center", justifyContent: "center", background: T.ebony2 }}><History size={16} color={T.brassHi} /></span>
        <h3 style={{ margin: 0, fontFamily: SITE_FONT, fontSize: 17, fontWeight: 900, color: T.ink, lineHeight: 1.2 }}>{t("실수 복습")}</h3>
        {all.length > 0 && <span style={{ fontSize: 12, fontWeight: 800, fontFamily: SITE_FONT, color: solvedN === all.length ? T.best : T.inkSoft, whiteSpace: "nowrap" }}>{solvedN}/{all.length}</span>}
        {item && onGoAnalysis && <button type="button" onClick={onGoAnalysis} className="press" style={{ marginLeft: "auto", minWidth: 0, display: "inline-flex", alignItems: "center", gap: 3, padding: "4px 0 4px 8px", border: "none", background: "transparent", cursor: "pointer", fontFamily: SITE_FONT, fontSize: 12, fontWeight: 800, color: "#8A6C2F", textAlign: "right" }}>{t("성장 분석 보기")}<ChevronRight size={13} /></button>}
      </div>
      {!g ? <div style={{ marginTop: 12 }}>{empty}</div> : !item ? <p style={{ margin: "10px 0 0", fontSize: 13, color: T.inkSoft, fontFamily: SITE_FONT }}>{t("최근 대국에 복습할 실수 없음")}</p> : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "10px 0" }}>
            {["all", ...PHASES.filter((k) => count(k))].map((k) => <button key={k} type="button" className="press" aria-pressed={ph === k} onClick={() => { setPhase(k); setCurKey(null); }} style={logPill(ph === k)}>
              {k === "all" ? t("전체") : phaseLabel(k)}<span style={{ opacity: 0.7 }}>{k === "all" ? all.length : count(k)}</span></button>)}
          </div>
          <DrillBlock item={item} onSolved={onSolved} onReview={onReview} footer={footer} />
        </>
      )}
    </div>
  );
}

/* recent: 성장 분석과 같은 최근 5판(growthHome.jsx useRecentSources). onGoAnalysis: 분석 탭으로(리뷰된 판이 없을 때).
   (v0.7.8, 사용자 요청) 우측 영역은 실수 복습·추가 학습 두 블록만 — 위의 "맞춤 학습" 머리말·요약 칩은 없앴다.
   추가 학습은 레슨 추천(LessonRecs) 대신 최근에 본 레슨의 테마 퍼즐(themePuzzles.jsx). */
export function PracticePanel({ recent, onReview, onGoAnalysis, loggedIn, onOpenStudyPuzzle, solvedIds, studyExtra = 0 }) {
  const { g } = useCachedGrowth(recent);
  const empty = (
    <div style={{ textAlign: "center", padding: "6px 2px" }}>
      <div style={{ display: "flex", justifyContent: "center" }}><Mascot name="milku" emotion="think" size={64} /></div>
      <p style={{ fontSize: 13, color: T.ink, fontWeight: 700, margin: "8px 0 12px", lineHeight: 1.55 }}>{loggedIn ? t("분석 탭의 성장 분석이 최근 대국을 리뷰하면 복습 문제가 생깁니다.") : t("로그인하면 내 대국의 실수로 복습 문제가 생깁니다.")}</p>
      {onGoAnalysis && <button type="button" onClick={onGoAnalysis} className="press" style={{ ...pill(true), margin: "0 auto" }}>{t("성장 분석 보기")}<ChevronRight size={14} /></button>}
    </div>
  );
  return (
    <section aria-label={t("실수 복습")} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <DrillSection g={g} onReview={onReview} onGoAnalysis={onGoAnalysis} empty={empty} />
      <ThemePuzzles onOpenPuzzle={onOpenStudyPuzzle} solvedIds={solvedIds} extra={studyExtra} />
    </section>
  );
}
