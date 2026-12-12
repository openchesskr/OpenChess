// (v0.8.3, 사용자 요청) 플레이 탭 "퍼즐" — 레슨처럼 단계마다 난이도가 오르는 메인 퍼즐 트리 + 사용자가 만든 퍼즐.
//  · 메인 퍼즐: src/data/puzzlePath.json(scripts/build-puzzle-path.mjs) — 실제 마스터 대국의 체크메이트 수순 150문제.
//    장 5개(1수·2수·희생으로 끝내기·3수·4수 메이트) × 단계 6개 × 문제 5개. 단계의 문제를 모두 풀면 다음 단계가 열린다.
//  · 진행은 이 기기에 저장한다(PATH_KEY). 풀이 화면은 학습 탭 추가 학습과 같은 PuzzleSolver(themePuzzles.jsx)를 쓴다.
//  · 사용자 퍼즐: 앱이 들고 있는 퍼즐 목록(App puzzles)을 소셜 탭과 같은 PuzzleCard로 — 누르면 퍼즐 풀이 화면(onOpenPuzzle)으로 간다.
//  · 아이콘·장식은 파셋 부품(FacetCrown·FacetDiamond)과 OpenChess 아이콘 세트만(scripts/check-facet-icons.mjs ZONES 등록).
import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { motion, AnimatePresence } from "framer-motion";
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { Lock, Check, ChevronLeft, ChevronRight, Play } from "../components/ocIcons.jsx";
import { FacetCrown, FacetDiamond, GOLD, facetRamp, mixHex } from "../components/facetIcons.jsx";
import { PuzzleCard } from "./common.jsx";
import { PuzzleSolver } from "./themePuzzles.jsx";
import { attackHash } from "../lib/attackPool.js";
import PATH_DATA from "../data/puzzlePath.json";

export const PATH_KEY = "oc_puzzle_path_v1";
export const PATH_LEVELS = 6, PATH_PER = 5;
const PAPER = "#F1E6D0", INK = "#2A1B0E";
const alpha = (h, a) => { const n = parseInt(h.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; };

/* 장 — 색·제목·설명(언어가 바뀌어도 맞게 함수로) */
const CHAPTERS = {
  m1: { color: "#8FB55E", glyph: "crown", title: () => t("{0}수 메이트", 1), desc: () => t("한 수로 끝내는 체크메이트") },
  m2: { color: "#3E9FC4", glyph: "crown", title: () => t("{0}수 메이트", 2), desc: () => t("상대 응수까지 내다보는 체크메이트") },
  sac: { color: "#16B5A6", glyph: "gem", title: () => t("희생으로 끝내기"), desc: () => t("기물을 내주고 킹을 잡는 체크메이트") },
  m3: { color: "#C49A50", glyph: "crown", title: () => t("{0}수 메이트", 3), desc: () => t("긴 수순을 끝까지 계산하는 체크메이트") },
  m4: { color: "#C8453B", glyph: "crown", title: () => t("{0}수 메이트", 4), desc: () => t("마스터 대국의 긴 마무리") },
};
const themeOf = (c) => ({ c, hi: mixHex(c, "#FFFFFF", 0.42), lo: mixHex(c, "#000000", 0.32), edge: mixHex(c, "#000000", 0.58), bg: mixHex(c, "#0B0704", 0.86) });

/* 데이터 → 장·단계·문제. 문제 = PuzzleSolver 형식 { id, fen, sol(SAN 배열), source, from } */
function toPuzzle(row) {
  const c = new Chess(row[0]); const sol = [];
  for (const u of String(row[1]).split(" ").filter(Boolean)) { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }); if (!m) break; sol.push(m.san); }
  return { id: "pp" + attackHash(row[0]), fen: row[0], sol, source: "theme", from: row[3] ? "g:" + row[3] : "" };
}
let builtPath = null;
export function puzzlePath() {
  if (builtPath) return builtPath;
  const levels = [];
  PATH_DATA.forEach(([chId, rows], ci) => {
    for (let l = 0; l < PATH_LEVELS; l++) levels.push({ idx: levels.length, ch: chId, ci, li: l, puzzles: rows.slice(l * PATH_PER, (l + 1) * PATH_PER).map(toPuzzle) });
  });
  builtPath = { levels, chapters: PATH_DATA.map(([id]) => id) };
  return builtPath;
}

/* 진행(이 기기) — 푼 문제 id 집합 */
function loadSolved() { try { return new Set(JSON.parse(window.localStorage.getItem(PATH_KEY) || "{}").s || []); } catch { return new Set(); } }
function saveSolved(set) { try { window.localStorage.setItem(PATH_KEY, JSON.stringify({ s: [...set] })); } catch { /* 저장소 접근 불가 */ } }
export const levelDone = (lv, solved) => lv.puzzles.every((p) => solved.has(p.id));
// 단계 상태: 앞 단계를 다 풀어야 열린다(첫 단계는 처음부터 열림)
export function levelStatus(levels, i, solved) {
  if (levelDone(levels[i], solved)) return "done";
  return i === 0 || levelDone(levels[i - 1], solved) ? "current" : "locked";
}

/* 장 표지 — 둥근 배지(왼쪽 위 밝은 면) 안에 파셋 왕관(메이트) 또는 보석(희생) */
function ChapterBadge({ chId, size = 44 }) {
  const ch = CHAPTERS[chId], th = themeOf(ch.color);
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      background: "radial-gradient(circle at 35% 30%, " + th.hi + ", " + th.c + " 62%, " + th.lo + ")", boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 3px 0 " + th.edge + ", 0 0 " + size * 0.55 + "px " + alpha(th.c, 0.45) }}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24">
        {ch.glyph === "gem" ? <FacetDiamond cx={12} cy={12} r={10} R={GOLD} /> : <FacetCrown x={12} y={13} s={20} R={GOLD} />}
      </svg>
    </span>
  );
}

/* 단계 칸 — 레슨 칸과 같은 마름모(두께 + 윗면) */
function LevelTile({ lv, status, size, onOpen, shake }) {
  const th = themeOf(CHAPTERS[lv.ch].color);
  const cur = status === "current", done = status === "done", locked = status === "locked";
  const side = size / Math.SQRT2;
  const face = locked ? "rgba(255,255,255,.05)" : "linear-gradient(155deg, " + th.hi + " 0%, " + th.c + " 48%, " + th.lo + " 100%)";
  const sq = { position: "absolute", left: "50%", top: "50%", width: side, height: side, marginLeft: -side / 2, marginTop: -side / 2, borderRadius: "24%", transform: "rotate(45deg)" };
  return (
    <motion.button type="button" onClick={() => onOpen(lv)} aria-label={t("{0}단계", lv.idx + 1) + (locked ? ", " + t("잠김") : done ? ", " + t("완료") : "")}
      animate={shake ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }} transition={{ duration: 0.36 }}
      style={{ position: "relative", width: size, height: size, padding: 0, border: "none", background: "transparent", cursor: "pointer" }}>
      {cur && <span aria-hidden="true" className="pp-halo" style={{ ...sq, "--c": alpha(th.hi, 0.55) }} />}
      {!locked && <span aria-hidden="true" style={{ ...sq, marginTop: -side / 2 + 6, background: th.edge, boxShadow: "0 10px 18px -6px rgba(0,0,0,.6)" }} />}
      <span aria-hidden="true" style={{ ...sq, background: face, boxShadow: locked ? "inset 0 0 0 1.5px rgba(255,255,255,.12)" : "inset 0 2px 0 rgba(255,255,255,.45), inset 0 -2px 0 rgba(0,0,0,.18)" }} />
      <span style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", fontFamily: SITE_FONT, fontWeight: 900, fontSize: size * 0.28, color: "#FFF6E2", textShadow: "0 1px 0 " + th.edge }}>
        {locked ? <Lock size={size * 0.22} color="rgba(255,255,255,.42)" /> : lv.idx + 1}
      </span>
      {done && <span aria-hidden="true" style={{ position: "absolute", zIndex: 2, left: "50%", marginLeft: -10, top: size * 0.02, width: 20, height: 20, borderRadius: "50%", background: PAPER, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 4px rgba(0,0,0,.4)" }}><Check size={12} color={th.lo} /></span>}
      {cur && (
        <span aria-hidden="true" style={{ position: "absolute", zIndex: 3, left: "100%", top: "50%", transform: "translate(6px,-50%)", display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 11px 6px 9px", borderRadius: 10, background: PAPER, color: INK, fontFamily: SITE_FONT, whiteSpace: "nowrap", boxShadow: "0 6px 14px rgba(0,0,0,.45)", pointerEvents: "none" }}>
          <Play size={11} color={th.lo} /><span style={{ fontSize: 12.5, fontWeight: 900 }}>{t("{0}단계", lv.idx + 1)}</span>
        </span>
      )}
    </motion.button>
  );
}

/* 메인 퍼즐 경로 — 장 표지 + 지그재그로 이어진 단계 칸(위에서 아래로) */
const PAT = [0, 1, 0, -1], ROW_H = 96, TILE = 66, DX = 58;
function PathView({ solved, onOpen }) {
  const { levels, chapters } = puzzlePath();
  const [shakeIdx, setShakeIdx] = useState(-1);
  const curRef = useRef(null);
  const curIdx = levels.findIndex((lv, i) => levelStatus(levels, i, solved) === "current");
  useEffect(() => { const el = curRef.current; if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); }, []);   // 처음 열 때 지금 할 단계로
  const open = (lv) => {
    if (levelStatus(levels, lv.idx, solved) === "locked") { setShakeIdx(lv.idx); setTimeout(() => setShakeIdx(-1), 400); return; }
    onOpen(lv);
  };
  const total = levels.length * PATH_PER, doneN = levels.reduce((a, lv) => a + lv.puzzles.filter((p) => solved.has(p.id)).length, 0);
  return (
    <div style={{ position: "relative", borderRadius: 18, border: "1px solid #000", background: "linear-gradient(180deg,#22150C,#170E08)", overflow: "hidden", fontFamily: SITE_FONT }}>
      <style>{"@keyframes ppHalo{0%{transform:rotate(45deg) scale(1);opacity:.9}100%{transform:rotate(45deg) scale(1.55);opacity:0}}.pp-halo{border:2px solid var(--c);animation:ppHalo 1.8s ease-out infinite}"}</style>
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, backgroundImage: "repeating-conic-gradient(rgba(255,255,255,.035) 0 25%, transparent 0 50%)", backgroundSize: "64px 64px", pointerEvents: "none" }} />
      {/* 머리 — 전체 진행 */}
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, padding: "16px 18px 6px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 900, color: "#FFF6E2" }}>{t("메인 퍼즐")}</div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,246,226,.6)", marginTop: 2 }}>{t("단계를 모두 풀면 다음 단계가 열림")}</div>
        </div>
        <span style={{ padding: "4px 10px", borderRadius: 999, background: T.ebony, border: "1px solid rgba(236,203,134,.25)", color: T.brassHi, fontSize: 12.5, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{doneN}/{total}</span>
      </div>
      {chapters.map((chId, ci) => {
        const ch = CHAPTERS[chId], th = themeOf(ch.color);
        const lvs = levels.filter((lv) => lv.ci === ci);
        const chDone = lvs.reduce((a, lv) => a + lv.puzzles.filter((p) => solved.has(p.id)).length, 0);
        const H = lvs.length * ROW_H;
        const pts = lvs.map((lv, i) => [150 + PAT[i % 4] * DX, i * ROW_H + ROW_H / 2]);
        const dots = [];
        for (let i = 0; i + 1 < pts.length; i++) {
          const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(len / 13);
          for (let k = 3; k < n - 2; k++) dots.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, levelDone(lvs[i], solved)]);
        }
        return (
          <section key={chId} aria-label={ch.title()} style={{ position: "relative", padding: "22px 0 10px" }}>
            {/* 장 표지 */}
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "0 18px" }}>
              <span aria-hidden="true" style={{ flex: 1, height: 2, borderRadius: 1, background: "linear-gradient(90deg, transparent, " + alpha(th.hi, 0.5) + ")" }} />
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, minWidth: 0 }}>
                <ChapterBadge chId={chId} />
                <span style={{ fontSize: 11, fontWeight: 800, color: alpha(th.hi, 0.85) }}>{t("{0}장", ci + 1)}</span>
                <span style={{ fontSize: 18, fontWeight: 900, letterSpacing: "-.02em", color: "#FFF6E2", lineHeight: 1.1, textAlign: "center" }}>{ch.title()}</span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "rgba(255,246,226,.6)", textAlign: "center" }}>{ch.desc()} <b style={{ color: th.hi, fontVariantNumeric: "tabular-nums" }}>{chDone}/{lvs.length * PATH_PER}</b></span>
              </div>
              <span aria-hidden="true" style={{ flex: 1, height: 2, borderRadius: 1, background: "linear-gradient(90deg, " + alpha(th.hi, 0.5) + ", transparent)" }} />
            </div>
            {/* 단계 칸 */}
            <div style={{ position: "relative", width: 300, maxWidth: "100%", height: H, margin: "14px auto 0" }}>
              <svg aria-hidden="true" width="300" height={H} viewBox={"0 0 300 " + H} style={{ position: "absolute", inset: 0 }}>
                {dots.map(([x, y, on], i) => <circle key={i} cx={x} cy={y} r="2.4" fill={on ? alpha(th.hi, 0.75) : "rgba(255,255,255,.16)"} />)}
              </svg>
              {lvs.map((lv, i) => (
                <div key={lv.idx} ref={lv.idx === curIdx ? curRef : undefined} style={{ position: "absolute", left: pts[i][0] - TILE / 2, top: pts[i][1] - TILE / 2 }}>
                  <LevelTile lv={lv} size={TILE} status={levelStatus(levels, lv.idx, solved)} onOpen={open} shake={shakeIdx === lv.idx} />
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* 단계 풀기 — 문제 5개를 차례로. 다 풀면 단계 완료 카드 */
function LevelPlayer({ lv, solved, onSolved, onBack, onNextLevel, hasNext }) {
  const firstOpen = Math.max(0, lv.puzzles.findIndex((p) => !solved.has(p.id)));
  const [k, setK] = useState(firstOpen);
  const [cleared, setCleared] = useState(false);
  const ch = CHAPTERS[lv.ch], th = themeOf(ch.color);
  const p = lv.puzzles[k];
  const next = () => {
    const after = lv.puzzles.findIndex((q, i) => i > k && !solved.has(q.id));
    const any = after >= 0 ? after : lv.puzzles.findIndex((q) => !solved.has(q.id));
    if (any < 0) { setCleared(true); return; }
    setK(any);
  };
  return (
    <div style={{ fontFamily: SITE_FONT }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <button type="button" onClick={onBack} className="press" aria-label={t("뒤로")} style={{ width: 36, height: 36, borderRadius: 10, border: "1px solid #000", background: T.ebony2, color: T.ivoryHi, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}><ChevronLeft size={18} /></button>
        <ChapterBadge chId={lv.ch} size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* 퍼즐 화면(MinigameScreen) 바탕이 크림색이라 글자는 잉크색 */}
          <div style={{ fontSize: 11.5, fontWeight: 800, color: th.lo }}>{t("{0}단계", lv.idx + 1)}</div>
          <div style={{ fontSize: 16, fontWeight: 900, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ch.title()}</div>
        </div>
        {/* 문제 5개 진행 — 푼 문제는 금빛 보석, 지금 문제는 장 색 */}
        <div role="list" aria-label={t("{0}/{1} 완료", lv.puzzles.filter((q) => solved.has(q.id)).length, PATH_PER)} style={{ display: "flex", gap: 2, flexShrink: 0 }}>
          {lv.puzzles.map((q, i) => (
            <button key={q.id} type="button" role="listitem" onClick={() => { setCleared(false); setK(i); }} aria-label={String(i + 1)} style={{ padding: 0, border: "none", background: "transparent", cursor: "pointer", display: "inline-flex" }}>
              <svg width="18" height="18" viewBox="0 0 24 24"><FacetDiamond cx={12} cy={12} r={solved.has(q.id) || i === k ? 10 : 7.5} R={solved.has(q.id) ? GOLD : i === k ? facetRamp(ch.color) : facetRamp("#6B5A45")} gem={solved.has(q.id) || i === k} /></svg>
            </button>
          ))}
        </div>
      </div>
      <div style={{ borderRadius: 16, background: PAPER, border: "1px solid #DCCBA8", boxShadow: "0 4px 0 #B59A6E, 0 9px 16px -9px rgba(0,0,0,.55)", padding: 14 }}>
        <AnimatePresence mode="wait" initial={false}>
          {cleared ? (
            <motion.div key="clear" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "26px 10px", textAlign: "center" }}>
              <ChapterBadge chId={lv.ch} size={64} />
              <div style={{ fontSize: 20, fontWeight: 900, color: INK }}>{t("{0}단계 완료", lv.idx + 1)}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 4 }}>
                <button type="button" onClick={onBack} className="press" style={pill(false)}>{t("목록으로")}</button>
                {hasNext && <button type="button" onClick={onNextLevel} className="press" style={pill(true)}>{t("다음 단계")}<ChevronRight size={14} /></button>}
              </div>
            </motion.div>
          ) : (
            <motion.div key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              <PuzzleSolver p={p} onSolved={onSolved} onNext={next} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
const pill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 15px", borderRadius: 10, border: on ? "none" : "1px solid #D6C29A", background: on ? T.ebony2 : "rgba(255,255,255,.55)", color: on ? T.brassHi : INK, fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT });

/* 사용자 퍼즐 — 소셜 탭과 같은 카드 */
const USER_PAGE = 12;
function UserPuzzles({ puzzles, solved, onOpenPuzzle }) {
  const [n, setN] = useState(USER_PAGE);
  const list = useMemo(() => [...(puzzles || [])].filter((p) => p && p.id).sort((a, b) => String(b.id).localeCompare(String(a.id), undefined, { numeric: true })), [puzzles]);
  if (!list.length) return <div style={{ borderRadius: 14, border: "1px solid #3E2F21", background: "#2A1F16", padding: "26px 16px", textAlign: "center", color: "#F1E6D0", fontSize: 14, fontWeight: 700, fontFamily: SITE_FONT }}>{t("아직 사용자가 만든 퍼즐이 없음")}</div>;
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12 }}>
        {list.slice(0, n).map((p) => <PuzzleCard key={p.id} p={p} isSolved={!!(solved && solved.has(p.id))} onClick={() => onOpenPuzzle && onOpenPuzzle(p.id)} />)}
      </div>
      {n < list.length && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
          <button type="button" onClick={() => setN((v) => v + USER_PAGE)} className="press" style={{ ...pill(true), height: 38 }}>{t("더 보기")}</button>
        </div>
      )}
    </div>
  );
}

/** 퍼즐 허브 — 위쪽 전환(메인 퍼즐 | 사용자 퍼즐), 메인 퍼즐은 경로 ↔ 단계 풀기 */
export default function PuzzleHub({ puzzles, solved, onOpenPuzzle }) {
  const [view, setView] = useState("main");
  const [pathSolved, setPathSolved] = useState(loadSolved);
  const [openIdx, setOpenIdx] = useState(null);
  const { levels } = puzzlePath();
  const onSolved = (id) => setPathSolved((prev) => { if (prev.has(id)) return prev; const n = new Set(prev); n.add(id); saveSolved(n); return n; });
  const lv = openIdx != null ? levels[openIdx] : null;
  return (
    <div style={{ width: "100%", maxWidth: view === "user" ? 920 : 560, margin: "0 auto", fontFamily: SITE_FONT }}>
      {!lv && (
        <div role="tablist" style={{ display: "inline-flex", gap: 3, padding: 3, borderRadius: 11, background: "#EADBBB", marginBottom: 14 }}>
          {[["main", t("메인 퍼즐")], ["user", t("사용자 퍼즐")]].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className="press"
              style={{ padding: "7px 14px", borderRadius: 9, border: "none", cursor: "pointer", fontFamily: SITE_FONT, fontSize: 13, fontWeight: 900, color: view === k ? INK : "rgba(42,27,14,.55)", background: view === k ? "#FFF8EA" : "transparent", boxShadow: view === k ? "0 1px 3px rgba(0,0,0,.25)" : "none" }}>{label}</button>
          ))}
        </div>
      )}
      {view === "user" && !lv ? <UserPuzzles puzzles={puzzles} solved={solved} onOpenPuzzle={onOpenPuzzle} />
        : lv ? <LevelPlayer key={lv.idx} lv={lv} solved={pathSolved} onSolved={onSolved} onBack={() => setOpenIdx(null)} hasNext={lv.idx + 1 < levels.length} onNextLevel={() => setOpenIdx(lv.idx + 1)} />
          : <PathView solved={pathSolved} onOpen={(x) => setOpenIdx(x.idx)} />}
    </div>
  );
}
