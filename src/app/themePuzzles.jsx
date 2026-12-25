// (v0.7.8, 사용자 요청) 학습 탭 "추가 학습" — 레슨으로 보내는 대신, 가장 최근에 본 레슨들에서 배운 것으로 풀 수 있는 체스 퍼즐.
//  · 테마: lib/lessonPuzzles.js(레슨 → 테마). 최근 본 레슨은 레슨을 열 때 이 기기에 기록된다.
//  · (v0.9.0, 사용자 요청) 목록의 모든 퍼즐에 체스보드와 번호·테마·풀기 버튼이 보인다(StudyList — 예전엔 가운데 하나만 펼쳤다). 보드는 화면에 보이는 것만 움직인다.
//    "풀기"는 퍼즐 탭의 풀이 화면을 연다(App.jsx onOpenStudyPuzzle). 닫으면 학습 탭의 같은 화면·같은 자리로 돌아온다(learn.jsx, lib/learnPlace.js).
//    나오는 퍼즐(레슨 퍼즐 은행 + 서버가 준 실전 포지션)은 모두 openchesskr 명의의 6자리 고유번호 퍼즐로 그 자리에서 등록된다(lib/studyPuzzle.js, 서버 api/_lib/studyPuzzles.js).
//    번호는 서버가 등록을 확인해 준 것만 보인다. 다른 사용자가 만든 공개 퍼즐은 이 카드에 섞지 않는다(생성자가 달라서).
import { useState, useMemo, useEffect, useLayoutEffect, useRef, memo } from "react";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { Board, Mascot, AnimatedMove, puzzleThemeLabel, themeAccentColor } from "./common.jsx";
import { PieceIcon } from "../components/pieceIcons.jsx";
import { Puzzle, Check, ChevronRight } from "../components/ocIcons.jsx";
import { LICHESS_API } from "../lib/lichessApi.js";
import { SB_ON } from "../lib/supabaseClient.js";
import { apiUrl } from "../lib/siteConfig.js";
import { parseFenFull } from "../lib/chessRules.js";
import { studyItems, studyPuzzleData } from "../lib/studyPuzzle.js";
import { useNear } from "../lib/useNear.js";
import { useTabMemory, readTabMemory, writeTabMemory } from "../lib/tabMemory.js";
import { lessonById } from "../lib/lessons/curriculum.js";
import { boardOf } from "../lib/lessons/engine.js";
import { loadRecentLessons, onRecentLessonsChange, recentThemeGroups, angleLabel, themeOf } from "../lib/lessonPuzzles.js";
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
    if (data) out.push({ id: data.id, data, fen: it.fen, sol: data.solution, oks: it.oks, source: it.source, from: it.from, themes: data.themes, prevFen: data.mistakeSan ? data.fen : null, prevSan: data.mistakeSan || null });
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

const pill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 6, height: 34, padding: "0 13px", borderRadius: 10, border: on ? "none" : "1px solid " + LINE, background: on ? T.ebony2 : "rgba(255,255,255,.55)", color: on ? T.brassHi : INK, fontSize: 12.5, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT });

/* ── 퍼즐 목록 ── 모든 줄이 같은 높이라 스크롤 위치만 기억하면 같은 자리로 돌아올 수 있다.
   안쪽 스크롤은 목록이 화면에 거의 다 들어왔을 때만 켠다 — 바깥을 내리던 손가락·휠을 중간에 붙잡지 않게. */
const CARD_GAP = 8;
const SOLVED_KEY = "oc_study_solved_v1";
const loadSolved = () => { try { const a = JSON.parse(window.localStorage.getItem(SOLVED_KEY) || "[]"); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); } };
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
function StudyCard({ row, i, r, registering, done, wide, board, h, onOpen }) {
  const ref = useRef(null), near = useNear(ref, { margin: 160, once: true }), live = useNear(ref);
  const me = myColor(row), turn = me === "w" ? t("백 차례") : t("흑 차례"), moves = t("{0}수", Math.ceil(row.sol.length / 2));
  const no = r ? "#" + r.no : registering ? t("번호 등록 중") : t("{0}번 문제", i + 1);
  return (
    <div ref={ref} data-study-card={row.id} style={{ height: h, boxSizing: "border-box", marginBottom: CARD_GAP, scrollSnapAlign: "start", display: "flex", flexDirection: wide ? "row" : "column", alignItems: wide ? "stretch" : "center", gap: wide ? 14 : 8, padding: 12, borderRadius: 12, border: "1px solid " + LINE, background: "rgba(255,253,246,.75)" }}>
      <div onClick={() => onOpen(row)} style={{ width: board, height: board, flexShrink: 0, borderRadius: 6, overflow: "hidden", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,.06)" }}>{near && <Preview row={row} size={board} live={live} />}</div>
      <div style={{ minWidth: 0, flex: 1, width: wide ? undefined : "100%", display: "flex", flexDirection: "column", gap: wide ? 7 : 5 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 7, minWidth: 0 }}>
          <span style={{ fontSize: r ? 20 : 15, fontWeight: 900, color: INK, fontVariantNumeric: "tabular-nums", lineHeight: 1.15, whiteSpace: "nowrap" }}>{no}</span>
          {r && <span style={{ fontSize: 11.5, fontWeight: 700, color: SOFT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>openchesskr</span>}
          {done && <span title={t("완료")} style={{ marginLeft: "auto", alignSelf: "center", display: "inline-flex" }}><Check size={17} color={SAGE} /></span>}
        </div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}><ThemeChips themes={row.themes} /></div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: INK, whiteSpace: "nowrap" }}><SideMark c={me} size={20} /><span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{turn}, {moves}</span></div>
        {wide && <div style={{ fontSize: 11.5, color: SOFT, lineHeight: 1.45, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{sourceLabel(row)}</div>}
        <button type="button" onClick={() => onOpen(row)} className="press" style={{ ...pill(true), marginTop: "auto", justifyContent: "center", width: "100%" }}>{done ? t("다시 풀기") : t("풀기")}<ChevronRight size={14} /></button>
      </div>
    </div>
  );
}
function StudyList({ rows, reg, registering, isDone, title, memKey, onOpen, extra = 0 }) {   // extra: (v0.8.9) 목록 칸을 더 길게
  const boxRef = useRef(null), raf = useRef(0);
  const [w, setW] = useState(0), [free, setFree] = useState(false);
  useLayoutEffect(() => {
    const el = boxRef.current; if (!el) return undefined;
    const read = () => setW(el.clientWidth);
    read();
    const ro = new ResizeObserver(read); ro.observe(el);
    const io = new IntersectionObserver((es) => setFree(es[es.length - 1].intersectionRatio >= 0.95), { threshold: [0, 0.95, 1] }); io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf.current); };
  }, []);
  const wide = w >= 430, board = wide ? 208 : 200;
  const h = wide ? board + 26 : board + 160, H = Math.min(h + 116 + extra, rows.length * (h + CARD_GAP) + 8);
  // 보던 자리: 폭을 잰 뒤(줄 높이가 정해진 뒤) 한 번만 되돌린다. 화면 폭이 달라졌을 수 있어 px가 아니라 줄 번호로 기억한다.
  const ready = w > 0, step = h + CARD_GAP;
  useLayoutEffect(() => { const el = boxRef.current, at = readTabMemory("learn.studyPos", null); if (ready && el && at && at.key === memKey) el.scrollTop = at.pos * step; }, [ready, memKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => { const el = boxRef.current; if (el) writeTabMemory("learn.studyPos", { key: memKey, pos: el.scrollTop / step }); }); };
  return (
    <div ref={boxRef} role="group" aria-label={title} onScroll={onScroll} className="ab-noscroll"
      style={{ height: ready ? H : 300, overflowY: free ? "auto" : "hidden", overflowX: "hidden", scrollSnapType: "y proximity", scrollPaddingTop: 8, borderRadius: 12, border: "1px solid " + LINE, background: "rgba(0,0,0,.035)", padding: "8px 8px 0", boxSizing: "border-box" }}>
      {ready && rows.map((row, i) => <StudyCard key={row.id} row={row} i={i} r={reg && reg.get(row.id)} registering={registering} done={isDone(row)} wide={wide} board={board} h={h} onOpen={onOpen} />)}
    </div>
  );
}

/** lessonId가 있으면 그 레슨의 퍼즐만(레슨을 마친 화면) — 없으면 최근에 본 레슨 3개(학습 탭 오른쪽).
 *  onOpenPuzzle(퍼즐 본문, lessonId?): 퍼즐 탭에서 연다. solvedIds: 계정의 푼 퍼즐 id 집합(퍼즐 탭에서 풀면 여기에 들어온다). */
export function ThemePuzzles({ lessonId, onOpenPuzzle, solvedIds, extra = 0 } = {}) {
  const recent = useRecent();
  const groups = useMemo(() => {
    // (v0.8.1) 오프닝 서브 레슨은 부모 오프닝의 퍼즐 묶음을 쓴다(제외할 포지션은 서브 레슨 것까지)
    const main = (id) => { const l = lessonById(id); return l && l.branchOf ? lessonById(l.branchOf) : l; };
    if (lessonId) { const l = lessonById(lessonId), P = main(lessonId); const g = P ? themeOf(P) : null; return g ? [l && l.branchOf ? { ...g, viaSub: l.id } : g] : []; }
    return recentThemeGroups(recent, main, 3);
  }, [recent, lessonId]);
  const [gid, setGid] = useTabMemory("learn.studyGroup", null);
  const [oldSolved] = useState(loadSolved);   // 이 카드 안에서 풀던 때(v0.8.9까지)의 기기 기록
  const g = groups.find((x) => x.lessonId === gid) || groups[0] || null;
  const { loading, rows, reg, registering } = useStudyRows(g);
  const isDone = (row) => { const x = reg && reg.get(row.id); return oldSolved.has(row.id) || !!(solvedIds && (solvedIds.has(row.id) || (x && solvedIds.has(x.id)))); };
  const open = (row) => {
    const x = reg && reg.get(row.id), l = lessonById(g.lessonId);
    if (onOpenPuzzle) onOpenPuzzle({ ...row.data, ...(x ? { id: x.id } : {}), name: l ? l.title() : "" }, lessonId || null);
  };
  return (
    <div style={{ borderRadius: 16, border: "1px solid #DCCBA8", background: "linear-gradient(180deg," + T.ivoryHi + " 0%," + T.paper + " 40%)", boxShadow: "0 4px 0 #B59A6E, 0 9px 16px -9px rgba(0,0,0,.55)", padding: "12px 14px 14px", fontFamily: SITE_FONT }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span aria-hidden="true" style={{ flexShrink: 0, width: 28, height: 26, borderRadius: 7, display: "inline-flex", alignItems: "center", justifyContent: "center", background: STUDY_COLOR }}><Puzzle size={16} color="#FBF3E3" /></span>
        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: INK, lineHeight: 1.2 }}>{t("추가 학습")}</h3>
        {rows.length > 0 && <span style={{ fontSize: 12, fontWeight: 800, color: SOFT, whiteSpace: "nowrap" }}>{rows.filter(isDone).length}/{rows.length}</span>}
      </div>
      {!groups.length ? (
        <div style={{ textAlign: "center", padding: 16 + extra / 2 + "px 4px " + (4 + extra / 2) + "px" }}>
          <div style={{ display: "flex", justifyContent: "center" }}><Mascot name="kokoa" emotion="think" size={64} /></div>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: INK, fontWeight: 700, lineHeight: 1.55 }}>{t("기물을 움직이는 레슨부터 배운 내용에 맞는 퍼즐이 나타납니다.")}</p>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "10px 0" }}>
            {groups.map((x) => { const on = x === g; const l = lessonById(x.lessonId), name = groupLabel(x); return (
              <button key={x.lessonId} type="button" aria-pressed={on} onClick={() => { if (!on) setGid(x.lessonId); }} className="press"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 11px", borderRadius: 999, border: "1px solid " + (on ? STUDY_COLOR : LINE), background: on ? STUDY_COLOR : "transparent", color: on ? "#FBF3E3" : INK, fontSize: 11.5, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT, maxWidth: "100%" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                {l && l.title() !== name && <span style={{ fontSize: 10.5, fontWeight: 700, opacity: 0.75, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 120 }}>{l.title()}</span>}
              </button>
            ); })}
          </div>
          {rows.length ? <StudyList key={g.lessonId} memKey={g.lessonId} extra={extra} rows={rows} reg={reg} registering={registering} isDone={isDone} title={t("추가 학습")} onOpen={open} />
            : <p style={{ margin: 0, fontSize: 13, color: SOFT }}>{loading ? t("퍼즐을 불러오는 중") : t("이 테마의 퍼즐을 아직 불러오지 못했습니다. 잠시 후 다시 열어 보세요.")}</p>}
        </>
      )}
    </div>
  );
}
