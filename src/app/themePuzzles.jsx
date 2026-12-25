// (v0.7.8, 사용자 요청) 학습 탭 "추가 학습" — 레슨으로 보내는 대신, 가장 최근에 본 레슨들의 테마에 맞는 체스 퍼즐을 그 자리에서 푼다.
//  · 테마: lib/lessonPuzzles.js(레슨 → 테마). 최근 본 레슨은 레슨을 열 때 이 기기에 기록된다.
//  · (v0.8.8, 사용자 요청) 카드를 퍼즐 목록으로 다시 짰다 — 목록을 굴리면 가운데에 온 퍼즐 하나만 펼쳐져 체스보드 미리보기(직전 수 애니메이션)가 나온다(PuzzleReel).
//    나오는 퍼즐(레슨 퍼즐 은행 + 서버가 준 실전 포지션)은 모두 openchesskr 명의의 6자리 고유번호 퍼즐로 그 자리에서 등록된다(lib/studyPuzzle.js, 서버 api/_lib/studyPuzzles.js).
//    번호는 서버가 등록을 확인해 준 것만 보인다. 다른 사용자가 만든 공개 퍼즐은 이 카드에 섞지 않는다(생성자가 달라서).
import { useState, useMemo, useEffect, useLayoutEffect, useRef, memo } from "react";
import { Chess } from "chess.js";
import { motion, AnimatePresence } from "framer-motion";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { Board, Mascot, useBoardSize, AnimatedMove, puzzleThemeLabel, themeAccentColor } from "./common.jsx";
import { PieceIcon } from "../components/pieceIcons.jsx";
import { Puzzle, Check, Eye, RotateCcw, ChevronRight, ArrowLeft } from "../components/ocIcons.jsx";
import { LICHESS_API } from "../lib/lichessApi.js";
import { SB_ON } from "../lib/supabaseClient.js";
import { apiUrl } from "../lib/siteConfig.js";
import { parseFenFull } from "../lib/chessRules.js";
import { studyItems, studyPuzzleData } from "../lib/studyPuzzle.js";
import { isLite } from "../lib/perfMode.js";
import { lessonById } from "../lib/lessons/curriculum.js";
import { boardOf, turnOf, legalTargets, playMove, sqToRc, rcToSq } from "../lib/lessons/engine.js";
import { loadRecentLessons, onRecentLessonsChange, recentThemeGroups, angleLabel, puzzleMoveOk, themeOf } from "../lib/lessonPuzzles.js";
import { playSfx } from "../lib/prefs.js";
import { t } from "../lib/i18n.js";

const CREAM = "#F1E6D0", LINE = "#D6C29A", INK = "#2A1B0E", SOFT = "#7A6648", SAGE = "#3F7A3A";
export const STUDY_COLOR = T.boardDark;   // (v0.7.8, 사용자 요청) 추가 학습의 상징색 = 사이트 보드의 호두나무 갈색(파란색 대신)

/* ── 불러오기 ── */
const liCache = new Map();
async function loadLichess(angles) {
  const key = angles.join(",");
  if (liCache.has(key)) return liCache.get(key);
  const r = await fetch(LICHESS_API + "?puzzles=1&n=6&angles=" + encodeURIComponent(key));
  if (!r.ok) throw new Error("tpz " + r.status);
  const j = await r.json(); const out = (j && j.puzzles) || {};
  // (BUG-199) 빈 결과는 기억하지 않는다 — 예전엔 처음 한 번 비어 오면(저장소가 비었거나 Lichess 한도) 새로고침 전까지 그 테마가 계속 비었다.
  if (Object.values(out).some((v) => Array.isArray(v) && v.length)) liCache.set(key, out);
  return out;
}
// (v0.7.9, BUG-199) OpenChess 테마 퍼즐 은행 — 모든 레슨의 고유 퍼즐(앱에 들어 있어 네트워크 없이도 나온다). 처음 쓸 때 한 번 받는다.
let bankPromise = null;
const loadBank = () => (bankPromise ||= import("../data/lessonPuzzleBank.json").then((m) => m.default || m).catch(() => { bankPromise = null; return {}; }));

function useRecent() {
  const [ids, setIds] = useState(loadRecentLessons);
  useEffect(() => onRecentLessonsChange(setIds), []);
  return ids;
}

// 등록: 레슨 id와 Lichess 퍼즐 id만 보낸다 — 본문은 서버가 만든다. 응답 { ref, id, no }의 ref는 이 화면이 만든 퍼즐 id와 같다(번호가 부딪혀 id가 바뀌어도 짝을 찾는다).
const regCache = new Map();
function registerStudy(lesson, li) {
  if (!SB_ON) return Promise.resolve(null);
  const key = lesson + "|" + li.join(",");
  if (!regCache.has(key)) regCache.set(key, fetch(apiUrl("/api/puzzle-share"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "study", items: [{ lesson, li }] }) })
    .then((r) => { if (!r.ok) throw new Error("study " + r.status); return r.json(); })
    .then((j) => new Map(((j && j.puzzles) || []).map((x) => [x.ref, x])))
    .catch(() => { regCache.delete(key); return null; }));   // 실패는 기억하지 않는다 — 다음에 열면 다시 등록한다
  return regCache.get(key);
}
// 퍼즐 본문(직전 수·테마 계산)은 하나에 수 ms — 한 번에 하지 않고 하나씩 쉬어 가며 만든다(휴대폰에서 화면이 멈추지 않게)
const dataCache = new Map();
async function buildRows(items, lessonId, alive) {
  const out = [];
  for (const it of items) {
    const k = it.fen + "|" + it.sol.join(" ");
    if (!dataCache.has(k)) { await new Promise((r) => { setTimeout(r, 0); }); if (!alive()) return null; dataCache.set(k, studyPuzzleData(it, { lessonId, name: "" })); }
    const data = dataCache.get(k);
    if (data) out.push({ id: data.id, fen: it.fen, sol: data.solution, oks: it.oks, source: it.source, from: it.from, themes: data.themes, prevFen: data.mistakeSan ? data.fen : null, prevSan: data.mistakeSan || null });
  }
  return out;
}
/** 묶음 하나의 퍼즐 목록 → { loading, rows, reg: Map(ref → { id, no }) | null, registering } — 은행 퍼즐로 먼저 채우고 Lichess 퍼즐이 오면 뒤에 붙인다. */
function useStudyRows(g) {
  const [state, setState] = useState({ loading: true, rows: [], reg: null, registering: false });
  const key = g ? g.lessonId + ":" + (g.viaSub || "") + ":" + g.angle : "";
  useEffect(() => {
    if (!g) return undefined;
    let on = true; const alive = () => on;
    setState({ loading: true, rows: [], reg: null, registering: SB_ON });
    // (v0.8.1, 사용자 요청) 그 레슨(서브 레슨이면 서브 레슨과 부모)에 나온 포지션을 지나는 퍼즐은 뺀다
    const lessons = [g.lessonId, ...(g.viaSub ? [g.viaSub] : [])].map(lessonById).filter(Boolean);
    (async () => {
      const bank = await loadBank();
      const own = await buildRows(studyItems(bank, g.lessonId, [], lessons), g.lessonId, alive);
      if (!own) return;
      setState((s) => ({ ...s, rows: own }));
      const li = await loadLichess([g.angle]).then((r) => r[g.angle] || [], () => []);
      const rows = li.length ? await buildRows(studyItems(bank, g.lessonId, li, lessons), g.lessonId, alive) : own;
      if (!rows) return;
      setState((s) => ({ ...s, rows, loading: false }));
      const reg = await registerStudy(g.lessonId, li.map((p) => p.id).slice(0, 10));
      if (on) setState((s) => ({ ...s, reg, registering: false }));
    })();
    return () => { on = false; };
  }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
// 묶음 이름: 정확히 맞는 테마가 있으면 그 이름, 없으면 레슨 이름(OpenChess 고유 테마).
const groupLabel = (g) => { const l = lessonById(g.lessonId); return g.own ? (l ? l.title() : g.lessonId) : angleLabel(g.angle); };
const sourceLabel = (p) => (p.source === "game" ? t("실전 대국 포지션")   // (v0.8.9, 사용자 요청) 가져온 곳의 이름·고유번호·레이팅은 보이지 않는다
  : p.source === "theme" ? (p.from && p.from.startsWith("g:") ? t("마스터 대국") + ", " + p.from.slice(2) : t("OpenChess 테마 퍼즐"))
    : "OpenChess #" + p.no);

/* ── 퍼즐 하나 풀기 ── (v0.8.3) 플레이 탭 메인 퍼즐 트리(puzzlePath.jsx)도 같은 풀이 화면을 쓴다 */
//  (v0.8.5) 일일 퍼즐 전용 화면(dailyPuzzle.jsx)도 쓴다 — label: 아래 출처 표기 대신 쓸 글, onStep(찾은 내 수 개수, 상태): 진행 표시용,
//  onNext가 없으면 "다음 퍼즐" 버튼을 숨긴다.
export function PuzzleSolver({ p, onSolved, onNext, label, onStep }) {
  const [fen, setFen] = useState(p.fen), [i, setI] = useState(0), [sel, setSel] = useState(null), [state, setState] = useState("idle"), [wrongAt, setWrongAt] = useState(null), [lastTo, setLastTo] = useState(null);
  const timer = useRef(null);
  useEffect(() => { setFen(p.fen); setI(0); setSel(null); setState("idle"); setWrongAt(null); setLastTo(null); return () => clearTimeout(timer.current); }, [p.id, p.fen]);
  useEffect(() => { if (onStep) onStep(Math.ceil(i / 2), state); }, [i, state]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [size, setRef] = useBoardSize(560, 0);
  const board = useMemo(() => { try { return boardOf(fen); } catch { return null; } }, [fen]);
  const me = useMemo(() => { try { return turnOf(p.fen); } catch { return "w"; } }, [p.fen]);
  const expected = useMemo(() => { try { const c = new Chess(fen); const m = c.move(p.sol[i]); return m ? { from: m.from, to: m.to, promotion: m.promotion } : null; } catch { return null; } }, [fen, p.sol, i]);
  if (!board) return null;
  const canMove = state !== "ok" && state !== "shown" && turnOf(fen) === me;
  const targets = canMove && sel ? legalTargets(fen, rcToSq(sel[0], sel[1])).map(sqToRc) : [];
  const hint = state === "shown" && expected ? [{ from: sqToRc(expected.from), to: sqToRc(expected.to), kind: "tactic", color: "#6EBF4A", width: 0.13 }] : [];
  const attempt = (from, to) => {
    if (!canMove) return;
    const fs = rcToSq(from[0], from[1]), ts = rcToSq(to[0], to[1]);
    const played = playMove(fen, fs, ts, expected && expected.from === fs && expected.to === ts ? expected.promotion : undefined);
    setSel(null);
    if (!played) return;
    if (!puzzleMoveOk(fen, played.san, p.sol, i, p.oks)) { setState("bad"); setWrongAt(to); setTimeout(() => setWrongAt(null), 700); return; }
    playSfx(played.mv.captured ? "capture" : "move");
    setFen(played.fen); setLastTo(to);
    const ni = i + 1;
    if (ni >= p.sol.length || played.chess.isCheckmate()) { setI(ni); setState("ok"); onSolved(p.id); return; }
    setState("good"); setI(ni);
    timer.current = setTimeout(() => {   // 상대 응수
      const c = new Chess(played.fen); const r = c.move(p.sol[ni]);
      if (!r) { setState("ok"); onSolved(p.id); return; }
      playSfx(r.captured ? "capture" : "move");
      setFen(c.fen()); setLastTo(sqToRc(r.to)); setI(ni + 1);
      if (ni + 1 >= p.sol.length) { setState("ok"); onSolved(p.id); }
    }, 420);
  };
  const onSquareClick = (rc) => {
    if (!canMove) return;
    const pc = board[rc[0]][rc[1]];
    if (sel && targets.some(([r, c]) => r === rc[0] && c === rc[1])) { attempt(sel, rc); return; }
    setSel(pc && pc.c === me ? rc : null);
  };
  const msg = state === "ok" ? t("정답. 퍼즐을 풀었습니다.")
    : state === "shown" ? t("정답은 {0}입니다.", p.sol[i] || "")
    : state === "bad" ? t("그 수가 아닙니다. 다시 찾아보세요.")
    : state === "good" ? t("좋습니다. 계속 두세요.")
    : (me === "w" ? t("백 차례. 가장 좋은 수를 찾으세요.") : t("흑 차례. 가장 좋은 수를 찾으세요."));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div ref={setRef} style={{ width: "100%", minWidth: 0, display: "flex", justifyContent: "center" }}>
        <Board board={board} flip={me === "b"} size={size} showEval={false} interactive={canMove}
          selected={sel} legalTargets={targets} onSquareClick={onSquareClick}
          onPieceDrag={(rc) => { if (canMove) { const pc = board[rc[0]][rc[1]]; if (pc && pc.c === me) setSel(rc); } }}
          onDrop={(rc) => { if (sel) attempt(sel, rc); }} onMove={(from, to) => attempt(from, to)}
          haloSquares={lastTo ? [lastTo] : []} arrows={hint} wrongAt={wrongAt} />
      </div>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <Mascot name={me === "w" ? "milku" : "kokoa"} emotion={state === "ok" ? "great" : state === "bad" ? "surprise" : "think"} size={44} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={state + ":" + i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} aria-live="polite"
            style={{ margin: 0, flex: 1, fontSize: 13.5, fontWeight: 700, lineHeight: 1.55, color: state === "ok" ? SAGE : state === "bad" ? T.blunder : INK }}>{msg}</motion.p>
        </AnimatePresence>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {state !== "ok" && state !== "shown" && <button type="button" onClick={() => setState("shown")} className="press" style={pill(false)}><Eye size={14} />{t("정답 보기")}</button>}
        {(state === "ok" || state === "shown" || state === "bad") && <button type="button" onClick={() => { clearTimeout(timer.current); setFen(p.fen); setI(0); setState("idle"); setLastTo(null); }} className="press" style={pill(false)}><RotateCcw size={14} />{t("다시 풀기")}</button>}
        {onNext && <button type="button" onClick={onNext} className="press" style={pill(true)}>{t("다음 퍼즐")}<ChevronRight size={14} /></button>}
        <span style={{ marginLeft: "auto", fontSize: 11, color: SOFT, fontWeight: 700 }}>
          {label != null ? label : <>{sourceLabel(p)}{p.rating ? ", " + p.rating : ""}</>}
        </span>
      </div>
    </div>
  );
}

const pill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 6, height: 34, padding: "0 13px", borderRadius: 10, border: on ? "none" : "1px solid " + LINE, background: on ? T.ebony2 : "rgba(255,255,255,.55)", color: on ? T.brassHi : INK, fontSize: 12.5, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT });

/* ── 퍼즐 목록(굴림판) ── (v0.8.8, 사용자 요청)
   가운데에 온 퍼즐 하나만 펼쳐진다: 스크롤 위치 pos(= scrollTop / STEP)에서 i번째 줄의 높이 = ROW + (펼친 높이 − ROW)·max(0, 1 − |i − pos|).
   스크롤 자체는 브라우저 기본(한 칸씩 딱 맞음, scroll-snap)이고, 보이는 줄은 그 위에 고정된(sticky) 층이 pos로 그린다.
   안쪽 스크롤은 목록이 화면에 거의 다 들어왔을 때만 켠다 — 바깥을 내리던 손가락·휠을 중간에 붙잡지 않게. */
const STEP = 90, ROW = 58;
const SOLVED_KEY = "oc_study_solved_v1";
const loadSolved = () => { try { const a = JSON.parse(window.localStorage.getItem(SOLVED_KEY) || "[]"); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); } };
const saveSolved = (s) => { try { window.localStorage.setItem(SOLVED_KEY, JSON.stringify([...s].slice(-600))); } catch { /* 저장 실패해도 풀이는 계속 */ } };
const fenRoots = (row) => { try { return parseFenFull(row.prevFen || row.fen); } catch { return null; } };
const myColor = (row) => (row.fen.split(" ")[1] === "b" ? "b" : "w");
const NO_SANS = [];

const Preview = memo(function Preview({ row, size, live }) {
  const root = useMemo(() => fenRoots(row), [row]);
  if (!root) return null;
  const flip = myColor(row) === "b";
  return live && row.prevSan ? <AnimatedMove sans={NO_SANS} san={row.prevSan} fenRoot={root} size={size} loopMs={2400} flip={flip} />
    : <Board board={boardOf(row.fen)} flip={flip} size={size} showEval={false} showCoords={false} interactive={false} />;
});
// 둘 차례 표시 — 백 폰은 어두운 칸, 흑 폰은 밝은 칸 위에(크림색 바탕에서도 또렷하게)
const SideMark = ({ c, size }) => <span aria-hidden="true" style={{ width: size, height: size, flexShrink: 0, borderRadius: 6, display: "inline-flex", alignItems: "center", justifyContent: "center", background: c === "w" ? T.boardDark : T.boardLight }}><PieceIcon type="P" color={c} size={Math.round(size * 0.8)} /></span>;
function ThemeChips({ themes, small }) {
  return themes.map((k) => { const c = themeAccentColor([k]); return (
    <span key={k} style={{ fontSize: small ? 10.5 : 11, fontWeight: 800, color: c, background: c + "1C", border: "1px solid " + c + "55", borderRadius: 999, padding: small ? "1px 7px" : "2px 9px", whiteSpace: "nowrap" }}>{puzzleThemeLabel(k)}</span>
  ); });
}
function PuzzleReel({ rows, reg, registering, solved, title, index, onIndex, onOpen, extra = 0 }) {   // extra: (v0.8.9) 목록 칸을 더 길게(위아래로 보이는 다른 퍼즐이 늘어난다)
  const boxRef = useRef(null), raf = useRef(0);
  const [w, setW] = useState(0), [pos, setPos] = useState(index), [free, setFree] = useState(false);
  useLayoutEffect(() => {
    const el = boxRef.current; if (!el) return undefined;
    const read = () => setW(el.clientWidth);
    read(); el.scrollTop = index * STEP;
    const ro = new ResizeObserver(read); ro.observe(el);
    const io = new IntersectionObserver((es) => setFree(es[es.length - 1].intersectionRatio >= 0.95), { threshold: [0, 0.95, 1] }); io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf.current); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const wide = w >= 430, board = wide ? 208 : 200;
  const big = wide ? board + 24 : board + 158, H = big + ROW * 2 + extra;
  const near = Math.max(0, Math.min(rows.length - 1, Math.round(pos)));
  const onScroll = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => { const el = boxRef.current; if (el) setPos(el.scrollTop / STEP); }); };
  useEffect(() => { onIndex(near); }, [near]);   // eslint-disable-line react-hooks/exhaustive-deps
  const goTo = (i) => { const el = boxRef.current; if (el) el.scrollTo({ top: i * STEP, behavior: isLite() ? "auto" : "smooth" }); };
  let y = H / 2 - pos * ROW - big / 2;
  return (
    <div ref={boxRef} role="group" aria-label={title} onScroll={onScroll} className="ab-noscroll"
      style={{ position: "relative", height: H, overflowY: free ? "auto" : "hidden", overflowX: "hidden", scrollSnapType: "y mandatory", borderRadius: 12, border: "1px solid " + LINE, background: "rgba(0,0,0,.035)" }}>
      <div style={{ position: "sticky", top: 0, height: 0, zIndex: 1 }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: H, overflow: "hidden" }}>
          {w > 0 && rows.map((row, i) => {
            const k = Math.max(0, 1 - Math.abs(i - pos)), h = ROW + (big - ROW) * k, top = y; y += h;
            if (top > H || top + h < 0) return null;
            const r = reg && reg.get(row.id), me = myColor(row), done = solved.has(row.id), open = i === near;
            const turn = me === "w" ? t("백 차례") : t("흑 차례"), moves = t("{0}수", Math.ceil(row.sol.length / 2));
            const no = r ? "#" + r.no : registering ? t("번호 등록 중") : t("{0}번 문제", i + 1);
            return (
              <div key={row.id} style={{ position: "absolute", left: 0, right: 0, top: 0, height: h, transform: "translateY(" + top + "px)", overflow: "hidden", borderTop: i ? "1px solid " + LINE : "none", background: "rgba(255,253,246," + (0.75 * k).toFixed(3) + ")" }}>
                {k < 1 && <button type="button" onClick={() => goTo(i)} onFocus={() => goTo(i)} tabIndex={open ? -1 : 0} aria-label={no + ", " + turn + ", " + moves + (done ? ", " + t("완료") : "")}
                  style={{ position: "absolute", left: 0, right: 0, top: "50%", height: ROW, marginTop: -ROW / 2, opacity: 1 - Math.min(1, k * 2), pointerEvents: k > 0.4 ? "none" : "auto", display: "flex", alignItems: "center", gap: 10, padding: "0 14px", border: "none", background: "transparent", cursor: "pointer", fontFamily: SITE_FONT, textAlign: "left" }}>
                  <SideMark c={me} size={24} />
                  <span style={{ fontSize: 14, fontWeight: 900, color: INK, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{no}</span>
                  <span style={{ display: "flex", gap: 5, minWidth: 0, flex: 1, overflow: "hidden" }}><ThemeChips themes={row.themes} small /></span>
                  {done ? <Check size={16} color={SAGE} /> : <span style={{ fontSize: 11.5, fontWeight: 700, color: SOFT, whiteSpace: "nowrap" }}>{moves}</span>}
                </button>}
                {k > 0.3 && <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: big, marginTop: -big / 2, opacity: Math.min(1, (k - 0.3) / 0.5), display: "flex", flexDirection: wide ? "row" : "column", alignItems: wide ? "stretch" : "center", gap: wide ? 14 : 8, padding: 12, boxSizing: "border-box" }}>
                  <div onClick={() => onOpen(i)} style={{ width: board, height: board, flexShrink: 0, borderRadius: 6, overflow: "hidden", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Preview row={row} size={board} live={open} /></div>
                  <div style={{ minWidth: 0, flex: 1, width: wide ? undefined : "100%", display: "flex", flexDirection: "column", gap: wide ? 7 : 5 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 7, minWidth: 0 }}>
                      <span style={{ fontSize: r ? 20 : 15, fontWeight: 900, color: INK, fontVariantNumeric: "tabular-nums", lineHeight: 1.15, whiteSpace: "nowrap" }}>{no}</span>
                      {r && <span style={{ fontSize: 11.5, fontWeight: 700, color: SOFT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>openchesskr</span>}
                      {done && <span title={t("완료")} style={{ marginLeft: "auto", alignSelf: "center", display: "inline-flex" }}><Check size={17} color={SAGE} /></span>}
                    </div>
                    <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}><ThemeChips themes={row.themes} /></div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: INK, whiteSpace: "nowrap" }}><SideMark c={me} size={20} /><span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{turn}, {moves}</span></div>
                    {wide && <div style={{ fontSize: 11.5, color: SOFT, lineHeight: 1.45, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{sourceLabel(row)}</div>}
                    <button type="button" onClick={() => onOpen(i)} tabIndex={open ? 0 : -1} className="press" style={{ ...pill(true), marginTop: "auto", justifyContent: "center", width: "100%" }}>{done ? t("다시 풀기") : t("풀기")}<ChevronRight size={14} /></button>
                  </div>
                </div>}
              </div>
            );
          })}
        </div>
      </div>
      {rows.map((row, i) => <div key={row.id} aria-hidden="true" style={{ height: i === rows.length - 1 ? H : STEP, scrollSnapAlign: "start" }} />)}
    </div>
  );
}

/** lessonId가 있으면 그 레슨의 테마만(레슨을 마친 화면) — 없으면 최근에 본 레슨 3개(학습 탭 오른쪽). onPuzzleSolved(id): 등록된 퍼즐을 풀면 퍼즐 탭의 풀이 기록에도 남긴다(App.jsx onSolved). */
export function ThemePuzzles({ lessonId, onPuzzleSolved, extra = 0 } = {}) {
  const recent = useRecent();
  const groups = useMemo(() => {
    // (v0.8.1) 오프닝 서브 레슨은 부모 오프닝의 퍼즐 묶음을 쓴다(제외할 포지션은 서브 레슨 것까지)
    const main = (id) => { const l = lessonById(id); return l && l.branchOf ? lessonById(l.branchOf) : l; };
    if (lessonId) { const l = lessonById(lessonId), P = main(lessonId); const g = P ? themeOf(P) : null; return g ? [l && l.branchOf ? { ...g, viaSub: l.id } : g] : []; }
    return recentThemeGroups(recent, main, 3);
  }, [recent, lessonId]);
  const [gi, setGi] = useState(0), [pi, setPi] = useState(1), [solving, setSolving] = useState(false), [solved, setSolved] = useState(loadSolved);
  const gkey = groups.map((g) => g.lessonId).join();
  useEffect(() => { setGi(0); setPi(1); setSolving(false); }, [gkey]);
  const g = groups[Math.min(gi, groups.length - 1)] || null;
  const { loading, rows, reg, registering } = useStudyRows(g);
  const p = rows[Math.min(pi, rows.length - 1)] || null, r = p && reg && reg.get(p.id);
  // 처음엔 두 번째 퍼즐을 가운데에 둔다 — 위아래로 다른 퍼즐이 보여 굴리는 목록임을 알 수 있다
  const topRef = useRef(null);
  const toTop = () => { requestAnimationFrame(() => { const el = topRef.current; if (el) el.scrollIntoView({ block: "nearest", behavior: isLite() ? "auto" : "smooth" }); }); };
  const markSolved = (id) => {
    setSolved((s) => { if (s.has(id)) return s; const n = new Set([...s, id]); saveSolved(n); return n; });
    const x = reg && reg.get(id); if (x && onPuzzleSolved) onPuzzleSolved(x.id);
  };
  return (
    <div ref={topRef} style={{ borderRadius: 16, border: "1px solid #DCCBA8", background: "linear-gradient(180deg," + T.ivoryHi + " 0%," + T.paper + " 40%)", boxShadow: "0 4px 0 #B59A6E, 0 9px 16px -9px rgba(0,0,0,.55)", padding: "12px 14px 14px", fontFamily: SITE_FONT }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span aria-hidden="true" style={{ flexShrink: 0, width: 28, height: 26, borderRadius: 7, display: "inline-flex", alignItems: "center", justifyContent: "center", background: STUDY_COLOR }}><Puzzle size={16} color="#FBF3E3" /></span>
        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: INK, lineHeight: 1.2 }}>{t("추가 학습")}</h3>
        {rows.length > 0 && <span style={{ fontSize: 12, fontWeight: 800, color: SOFT, whiteSpace: "nowrap" }}>{rows.filter((x) => solved.has(x.id)).length}/{rows.length}</span>}
        {solving && p && <button type="button" onClick={() => setSolving(false)} className="press" style={{ ...pill(false), marginLeft: "auto", height: 30 }}><ArrowLeft size={14} />{t("목록으로")}</button>}
      </div>
      {!groups.length ? (
        <div style={{ textAlign: "center", padding: 16 + extra / 2 + "px 4px " + (4 + extra / 2) + "px" }}>
          <div style={{ display: "flex", justifyContent: "center" }}><Mascot name="kokoa" emotion="think" size={64} /></div>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: INK, fontWeight: 700, lineHeight: 1.55 }}>{t("레슨을 보면 그 레슨의 테마에 맞는 퍼즐이 여기에 나타납니다.")}</p>
        </div>
      ) : solving && p ? (
        <div style={{ marginTop: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            <span style={{ fontSize: 15, fontWeight: 900, color: INK, fontVariantNumeric: "tabular-nums" }}>{r ? "#" + r.no : t("{0}번 문제", rows.indexOf(p) + 1)}</span><ThemeChips themes={p.themes} />
          </div>
          <PuzzleSolver key={p.id} p={p} onSolved={markSolved} onNext={rows.length > 1 ? () => { setPi((rows.indexOf(p) + 1) % rows.length); toTop(); } : null} />
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "10px 0" }}>
            {groups.map((x, k) => { const on = x === g; const l = lessonById(x.lessonId), name = groupLabel(x); return (
              <button key={x.lessonId} type="button" aria-pressed={on} onClick={() => { if (!on) { setGi(k); setPi(1); } }} className="press"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 11px", borderRadius: 999, border: "1px solid " + (on ? STUDY_COLOR : LINE), background: on ? STUDY_COLOR : "transparent", color: on ? "#FBF3E3" : INK, fontSize: 11.5, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT, maxWidth: "100%" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                {l && l.title() !== name && <span style={{ fontSize: 10.5, fontWeight: 700, opacity: 0.75, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 120 }}>{l.title()}</span>}
              </button>
            ); })}
          </div>
          {rows.length ? <PuzzleReel key={g.lessonId} extra={extra} rows={rows} reg={reg} registering={registering} solved={solved} title={t("추가 학습")} index={Math.min(pi, rows.length - 1)} onIndex={setPi} onOpen={(i) => { setPi(i); setSolving(true); toTop(); }} />
            : <p style={{ margin: 0, fontSize: 13, color: SOFT }}>{loading ? t("퍼즐을 불러오는 중") : t("이 테마의 퍼즐을 아직 불러오지 못했습니다. 잠시 후 다시 열어 보세요.")}</p>}
        </>
      )}
    </div>
  );
}
