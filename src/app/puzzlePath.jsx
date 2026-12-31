// (v0.8.3, 사용자 요청) 플레이 탭 "퍼즐" — 레슨처럼 단계마다 난이도가 오르는 메인 퍼즐 트리 + 사용자가 만든 퍼즐.
//  · 메인 퍼즐: src/data/puzzlePath.json(scripts/build-puzzle-path.mjs) — (v0.9.0, 사용자 요청) 테마(장) 24개 × 단계 8개 × 문제 12개 = 2304문제.
//    마스터 대국 체크메이트(예전 150문제, 풀이 기록 유지) + Lichess 공개 퍼즐 DB(CC0). 단계의 문제를 모두 풀면 다음 단계가 열린다.
//  · 진행은 이 기기에 저장한다(PATH_KEY). 풀이 화면은 사용자 퍼즐과 같은 두 페이지 화면(puzzle.jsx PuzzleSolver)을 쓴다.
//  · 사용자 퍼즐: 앱이 들고 있는 퍼즐 목록(App puzzles)을 소셜 탭과 같은 PuzzleCard로 — 누르면 퍼즐 풀이 화면(onOpenPuzzle)으로 간다.
//  · 아이콘·장식은 파셋 부품(레슨과 같은 LessonIcon·FacetDiamond)과 OpenChess 아이콘 세트만(scripts/check-facet-icons.mjs ZONES 등록).
// (v0.8.5, 사용자 요청) 메인 퍼즐 경로는 레슨 경로(lessons.jsx LessonPath)와 같은 디자인 — 고정 높이 판 안에서 아래(1단계)에서 위로 스크롤,
//  위에 코치·진행 고리, 아래에 유리 막대(장 목록·장 정보·지금 할 단계로·다음 단계). 메인/사용자 퍼즐 전환 토글은 없애고
//  데스크톱은 좌우 두 판(가운데 기준 대칭), 휴대폰은 넘김 페이지 1(메인)·2(사용자). 사용자 퍼즐은 소셜 탭과 같은 검색·필터(puzzle.jsx 공용 부품).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { motion, AnimatePresence } from "framer-motion";
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { Lock, Check, ChevronUp, ChevronDown, Play, List } from "../components/ocIcons.jsx";
import { FacetDiamond, GOLD, facetRamp, mixHex } from "../components/facetIcons.jsx";
import { PuzzleCard, Mascot, useNarrow, PUZZLE_THEME_KEYS, puzzleThemeLabel, puzzleNo, themesOf, isPuzzlePlayable, isSupportedPuzzle, friendEdges } from "./common.jsx";
import { CHECKER, ProgressRing, CtaButton, LessonIcon, listToHere } from "./lessons.jsx";
import { PuzzleSolver, usePuzzleFilters, PuzzleFilterMenu, PuzzleSearchSuggest, PuzzleFilterChips, puzzleMatchers, sortPuzzleFeed, puzzleSearchSuggestions, allOpeningEntries, openingNamesAlong, themeSolveRates, puzzleRatingOf } from "./puzzle.jsx";
import { SwipePager } from "../components/swipePager.jsx";
import { attackHash } from "../lib/attackPool.js";
import PATH_DATA from "../data/puzzlePath.json";
import { PATH_LEVELS, PATH_PER } from "../lib/puzzlePathChapters.js";
import { angleLabel } from "../lib/lessonPuzzles.js";
import { PATH_KEY, readPathProgress, writePathProgress } from "../lib/puzzlePathProgress.js";
import { FriendPill, useFriendProgressPref } from "../components/friendPill.jsx";
import { SB_ON, sbSelect } from "../lib/supabaseClient.js";

export { PATH_KEY };
const PAPER = "#F1E6D0", INK = "#2A1B0E";
const alpha = (h, a) => { const n = parseInt(h.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; };

/* 장 — 색·제목·설명(언어가 바뀌어도 맞게 함수로) */
const CHAPTERS = {
  m1: { color: "#8FB55E", glyph: ["K", "Crown"], title: () => t("{0}수 메이트", 1), desc: () => t("한 수로 끝내는 체크메이트") },
  m2: { color: "#3E9FC4", glyph: ["Q", "Eye"], title: () => t("{0}수 메이트", 2), desc: () => t("상대 응수까지 내다보는 체크메이트") },
  sac: { color: "#16B5A6", glyph: ["R", "Gem"], title: () => t("희생으로 끝내기"), desc: () => t("기물을 내주고 킹을 잡는 체크메이트") },
  m3: { color: "#C49A50", glyph: ["N", "Route"], title: () => t("{0}수 메이트", 3), desc: () => t("긴 수순을 끝까지 계산하는 체크메이트") },
  m4: { color: "#C8453B", glyph: ["K", "Trophy"], title: () => t("{0}수 메이트", 4), desc: () => t("네 수 앞까지 계산하는 체크메이트") },
  hangingPiece: { color: "#5FA98A", glyph: ["P", "Coins"], title: () => angleLabel("hangingPiece"), desc: () => t("지켜지지 않은 기물 잡기") },
  fork: { color: "#D08A3C", glyph: ["N", "GitFork"], title: () => angleLabel("fork"), desc: () => t("한 수로 두 기물 동시에 공격") },
  pin: { color: "#7C86C9", glyph: ["B", "Pin"], title: () => angleLabel("pin"), desc: () => t("뒤 기물 때문에 움직일 수 없는 기물 노리기") },
  skewer: { color: "#B46A8E", glyph: ["R", "ArrowRight"], title: () => angleLabel("skewer"), desc: () => t("앞 기물을 비키게 하고 뒤 기물 잡기") },
  backRankMate: { color: "#6C93B8", glyph: ["R", "PanelBottom"], title: () => angleLabel("backRankMate"), desc: () => t("맨 뒷줄에 갇힌 킹 잡기") },
  discoveredAttack: { color: "#A9A03F", glyph: ["B", "Eye"], title: () => angleLabel("discoveredAttack"), desc: () => t("앞 기물을 옮겨 뒤 기물의 공격 열기") },
  capturingDefender: { color: "#C2674A", glyph: ["R", "ShieldAlert"], title: () => angleLabel("capturingDefender"), desc: () => t("지키는 기물부터 없애기") },
  deflection: { color: "#4FA3A8", glyph: ["Q", "Undo2"], title: () => angleLabel("deflection"), desc: () => t("지키는 기물을 다른 곳으로 끌어내기") },
  attraction: { color: "#B07AC0", glyph: ["K", "Target"], title: () => angleLabel("attraction"), desc: () => t("상대 기물을 나쁜 칸으로 불러들이기") },
  doubleCheck: { color: "#D2694F", glyph: ["N", "Swords"], title: () => angleLabel("doubleCheck"), desc: () => t("두 기물로 동시에 체크하기") },
  trappedPiece: { color: "#7FA05A", glyph: ["Q", "Lock"], title: () => angleLabel("trappedPiece"), desc: () => t("도망갈 칸이 없는 기물 잡기") },
  intermezzo: { color: "#C98F5A", glyph: ["B", "Timer"], title: () => angleLabel("intermezzo"), desc: () => t("되잡기 전에 끼워 넣는 강한 수") },
  smotheredMate: { color: "#5E7FC0", glyph: ["N", "Shell"], title: () => angleLabel("smotheredMate"), desc: () => t("자기 기물에 갇힌 킹을 나이트로 잡기") },
  advancedPawn: { color: "#9BB04A", glyph: ["P", "ChevronsUp"], title: () => angleLabel("advancedPawn"), desc: () => t("승격을 앞둔 폰의 힘 쓰기") },
  xRayAttack: { color: "#4C9BC0", glyph: ["R", "ScanLine"], title: () => angleLabel("xRayAttack"), desc: () => t("다른 기물 너머로 이어지는 공격과 수비") },
  clearance: { color: "#C57A9B", glyph: ["B", "Maximize2"], title: () => angleLabel("clearance"), desc: () => t("내 기물을 비켜 길과 칸 열기") },
  quietMove: { color: "#8B8FB0", glyph: ["Q", "Pause"], title: () => angleLabel("quietMove"), desc: () => t("체크도 잡기도 아닌 결정적인 수") },
  pawnEndgame: { color: "#B59A4A", glyph: ["P", "Flag"], title: () => angleLabel("pawnEndgame"), desc: () => t("킹과 폰만 남은 승부") },
  rookEndgame: { color: "#A8705A", glyph: ["R", "Hourglass"], title: () => angleLabel("rookEndgame"), desc: () => t("룩이 남은 엔드게임의 정확한 수") },
};
/* (v0.8.8, 사용자 요청) 단계 아이콘 — 레슨과 같은 형식(파셋 기물 + 오른쪽 아래 개념 배지, lessons.jsx LessonIcon). 아이콘은 단계를 구분하는 표시일 뿐, 그 단계 문제의 정답 기물을 뜻하지 않는다. */
const G_PIECES = ["R", "B", "Q", "K", "N", "P", "Q", "R"];
const G_BADGES = ["Crosshair", "Zap", "Target", "Repeat2", "Route", "Gem", "Flame", "Brain", "Compass", "Shuffle", "Medal", "Swords", "Star", "Sparkles", "Rocket", "ListChecks", "Trophy", "MoveDiagonal", "Sword"];
export const levelGlyph = (ci, li) => [G_PIECES[(ci * 3 + li) % 8], G_BADGES[(ci * 5 + li) % G_BADGES.length]];
const themeOf = (c) => ({ c, hi: mixHex(c, "#FFFFFF", 0.42), lo: mixHex(c, "#000000", 0.32), edge: mixHex(c, "#000000", 0.58), bg: mixHex(c, "#0B0704", 0.88), bg2: mixHex(c, "#0B0704", 0.76) });   // 레슨 stageTheme과 같은 비율

/* 데이터 → 장·단계·문제. 문제 = { id(포지션 해시 — 풀이 기록 열쇠), row }. 수순은 그 문제를 열 때만 푼다(2천 문제를 한꺼번에 두지 않게). */
const toPuzzle = (row) => ({ id: "pp" + attackHash(row[0]), row });
/* 풀이 화면(puzzle.jsx PuzzleSolver) 형식 — 수순이 짝수 개면 첫 수는 상대의 직전 수. 마지막에 메이트가 되는 다른 수도 정답(accept). */
function solverPuzzle({ id, row }, theme) {
  const c = new Chess(row[0]), ms = [];
  for (const u of row[1].split(" ")) {
    const sans = c.moves(), m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    ms.push({ san: m.san.replace(/[+#]+$/, ""), mates: sans.filter((x) => x.endsWith("#") && x !== m.san).map((x) => x.replace(/#$/, "")) });
  }
  const lead = ms.length % 2 === 0 ? ms.shift().san : null;
  let child = null;
  for (let i = ms.length - 1; i >= 0; i--) {
    const mine = i % 2 === 0, last = i === ms.length - 1;
    child = { san: ms[i].san, pass: true, children: child ? [child] : [], ...(mine ? { kind: theme === "sac" && i === 0 ? "brilliant" : "best" } : {}), ...(mine && last && ms[i].mates.length ? { accept: ms[i].mates } : {}), ...(last ? { tag: "main" } : {}) };
  }
  return { id, main: true, name: "", themes: [], fen: row[0], ...(lead ? { mistakeSan: lead } : {}), tree: { san: "", rating: row[2], children: [child] } };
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
function loadSolved() { const s = readPathProgress().s; return new Set(Array.isArray(s) ? s : []); }
// (v0.8.5) 지금 할 단계 번호(at)도 같이 저장한다 — App이 공개 프로필(puzzlePathAt)로 올려 친구 화면의 경로에 내 프로필이 뜬다.
function pathAtOf(set) { const { levels } = puzzlePath(); const i = levels.findIndex((lv) => !levelDone(lv, set)); return i < 0 ? levels.length : i; }
function saveSolved(set) { writePathProgress(set, pathAtOf(set)); }

/* (v0.8.5, 사용자 요청) 친구들의 메인 퍼즐 진척 — 친구 공개 프로필의 puzzlePathAt(지금 할 단계)별로 묶는다. { [단계 번호]: [{ id, username, photo }] } */
function useFriendPath(myUid) {
  const [byLevel, setByLevel] = useState({});
  useEffect(() => {
    if (!SB_ON || !myUid) { setByLevel({}); return undefined; }
    let off = false;
    (async () => {
      const edges = await friendEdges();
      const ids = [...new Set(edges.filter((e) => e.status === "accepted").map((e) => (e.from_uid === myUid ? e.to_uid : e.from_uid)))].filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 60);
      if (!ids.length) { if (!off) setByLevel({}); return; }
      const rows = await sbSelect("profiles?select=id,username,photo:pub->>photo,at:pub->puzzlePathAt&id=in.(" + ids.join(",") + ")").catch(() => []);
      if (off || !Array.isArray(rows)) return;
      const n = puzzlePath().levels.length, m = {};
      for (const r of rows) { const at = Number(r && r.at); if (!r || !r.id || !Number.isInteger(at) || at < 0) continue; const k = Math.min(at, n - 1); (m[k] = m[k] || []).push({ id: r.id, username: r.username || "", photo: r.photo || "" }); }
      setByLevel(m);
    })();
    return () => { off = true; };
  }, [myUid]);
  return byLevel;
}
export const levelDone = (lv, solved) => lv.puzzles.every((p) => solved.has(p.id));
/* 단계 상태: 처음으로 덜 푼 단계가 current, 그 뒤는 잠김. 예전(v0.8.x) 경로에서 이미 풀던 단계는 앞 단계가 늘어났어도 다시 잠그지 않는다(open). */
export function levelStatus(levels, solved) {
  const cur = levels.findIndex((lv) => !levelDone(lv, solved));
  return levels.map((lv, i) => (levelDone(lv, solved) ? "done" : i === cur ? "current" : lv.puzzles.some((p) => solved.has(p.id)) ? "open" : "locked"));
}

/* 장 표지 — 둥근 배지(왼쪽 위 밝은 면) 안에 단계 칸과 같은 형식의 기물 + 개념 배지 */
function ChapterBadge({ chId, size = 44, glow = false }) {
  const ch = CHAPTERS[chId], th = themeOf(ch.color);
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      background: "radial-gradient(circle at 35% 30%, " + th.hi + ", " + th.c + " 62%, " + th.lo + ")", boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 " + Math.max(2, size / 14) + "px 0 " + th.edge + (glow ? ", 0 0 " + size * 0.6 + "px " + alpha(th.c, 0.55) : "") }}>
      <LessonIcon glyph={ch.glyph} size={size * 0.66} th={th} />
    </span>
  );
}

/* 단계 칸 — 레슨 칸(LessonTile)과 같은 마름모: 두께 + 윗면, 지금 할 칸은 물결 테두리·빛무리·위 이름표, 끝낸 칸은 위 꼭짓점에 체크 */
function LevelTile({ lv, status, size, onOpen, shake }) {
  const th = themeOf(CHAPTERS[lv.ch].color);
  const cur = status === "current", done = status === "done", locked = status === "locked";
  const side = size / Math.SQRT2;
  const face = locked ? "rgba(255,255,255,.05)" : "linear-gradient(155deg, " + th.hi + " 0%, " + th.c + " 48%, " + th.lo + " 100%)";
  const sq = { position: "absolute", left: "50%", top: "50%", width: side, height: side, marginLeft: -side / 2, marginTop: -side / 2, borderRadius: "24%", transform: "rotate(45deg)" };
  return (
    <motion.button type="button" onClick={() => onOpen(lv)} title={t("{0}단계", lv.idx + 1)} aria-label={t("{0}단계", lv.idx + 1) + (locked ? ", " + t("잠김") : done ? ", " + t("완료") : "")} className={"pp-tile" + (locked ? " is-locked" : "")}
      animate={shake ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }} transition={{ duration: 0.36 }}
      style={{ position: "relative", width: size, height: size, padding: 0, border: "none", background: "transparent", cursor: "pointer" }}>
      {cur && <>
        <span aria-hidden="true" className="pp-halo" style={{ ...sq, "--c": alpha(th.hi, 0.55) }} />
        <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: side * 1.9, height: side * 1.9, marginLeft: -side * 0.95, marginTop: -side * 0.95, borderRadius: "50%", background: "radial-gradient(circle, " + alpha(th.c, 0.45) + ", transparent 65%)", pointerEvents: "none" }} />
      </>}
      {!locked && <span aria-hidden="true" style={{ ...sq, marginTop: -side / 2 + 7, background: th.edge, boxShadow: "0 10px 18px -6px rgba(0,0,0,.6)" }} />}
      <span className="pp-face" aria-hidden="true" style={{ ...sq, background: face, boxShadow: locked ? "inset 0 0 0 1.5px rgba(255,255,255,.12)" : "inset 0 2px 0 rgba(255,255,255,.45), inset 0 -2px 0 rgba(0,0,0,.18)" }} />
      <span style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%" }}>
        {locked ? <Lock size={size * 0.2} color="rgba(255,255,255,.42)" /> : <LessonIcon glyph={levelGlyph(lv.ci, lv.li)} size={size * 0.52} th={th} />}
      </span>
      {done && <span aria-hidden="true" style={{ position: "absolute", zIndex: 2, left: size * 0.22 - 10, top: size * 0.22 - 10, width: 20, height: 20, borderRadius: "50%", background: PAPER, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 4px rgba(0,0,0,.4)" }}><Check size={12} color={th.lo} /></span>}
      {cur && (
        <span aria-hidden="true" style={{ position: "absolute", zIndex: 3, left: "50%", bottom: "100%", transform: "translate(-50%, 2px)", display: "flex", flexDirection: "column", alignItems: "center", pointerEvents: "none" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 11px 6px 9px", borderRadius: 10, background: PAPER, color: INK, fontFamily: SITE_FONT, whiteSpace: "nowrap", boxShadow: "0 6px 14px rgba(0,0,0,.45)" }}>
            <Play size={11} color={th.lo} />
            <span style={{ fontSize: 12.5, fontWeight: 900 }}>{t("{0}단계", lv.idx + 1)}</span>
          </span>
          <span style={{ width: 10, height: 10, marginTop: -5, background: PAPER, transform: "rotate(45deg)" }} />
        </span>
      )}
    </motion.button>
  );
}

/* 장 제목 — 레슨 경로의 ChapterMark와 같은 짜임(양옆 빛줄, 배지, "n장", 제목, 설명 + 진행) */
function ChapterMark({ chId, ci, done, total }) {
  const ch = CHAPTERS[chId], th = themeOf(ch.color);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, width: "100%", padding: "0 18px", boxSizing: "border-box" }}>
      <span aria-hidden="true" style={{ flex: 1, height: 1, background: "linear-gradient(90deg, transparent, " + alpha(th.hi, 0.5) + ")" }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minWidth: 0 }}>
        <ChapterBadge chId={chId} size={44} glow />
        <span style={{ fontFamily: SITE_FONT, fontSize: 11, fontWeight: 800, color: alpha(th.hi, 0.85), letterSpacing: ".04em" }}>{t("{0}장", ci + 1)}</span>
        <span style={{ fontFamily: SITE_FONT, fontSize: 18, fontWeight: 900, letterSpacing: "-.02em", color: "#FFF6E2", lineHeight: 1.1, textAlign: "center" }}>{ch.title()}</span>
        <span style={{ fontFamily: SITE_FONT, fontSize: 11.5, fontWeight: 600, color: "rgba(255,246,226,.6)", textAlign: "center" }}>{ch.desc()} <b style={{ color: th.hi, fontVariantNumeric: "tabular-nums" }}>{done}/{total}</b></span>
      </div>
      <span aria-hidden="true" style={{ flex: 1, height: 1, background: "linear-gradient(90deg, " + alpha(th.hi, 0.5) + ", transparent)" }} />
    </div>
  );
}

/* 메인 퍼즐 경로 — 레슨 경로와 같은 판: 고정 높이(height) 안에서 아래(1장 1단계)에서 위로 스크롤 */
const PAT = [0, 1, 0, -1];
const solvedIn = (lv, solved) => lv.puzzles.filter((p) => solved.has(p.id)).length;
function PathView({ solved, onOpen, height, friendsAt = {} }) {
  const { levels, chapters } = puzzlePath();
  const narrow = useNarrow(640);
  const D = narrow ? 80 : 88;
  const DX = D * 0.62, ROW = D * 0.9, CH = 170;
  const TOP = narrow ? 128 : 132, BOTTOM = narrow ? 168 : 120;
  // 위에서 아래로의 배치(맨 아래가 첫 단계): 장마다 [그 장의 단계(마지막→처음)], 그 아래 장 제목
  const layout = useMemo(() => {
    const items = []; let y = TOP;
    for (let ci = chapters.length - 1; ci >= 0; ci--) {
      const lvs = levels.filter((lv) => lv.ci === ci).reverse();
      for (const lv of lvs) { items.push({ kind: "level", lv, x: PAT[lv.idx % PAT.length] * DX, y: y + ROW / 2 }); y += ROW; }
      items.push({ kind: "chapter", ci, chId: chapters[ci], y: y + 14 }); y += CH;
    }
    return { items, height: y + BOTTOM };
  }, [levels, chapters, DX, ROW, TOP, BOTTOM]);
  const scRef = useRef(null);
  // 단계가 192개라 화면 근처(위아래 VIEW)만 그린다. 스크롤 400px마다만 다시 그린다.
  const [near, setNear] = useState(0), VIEW = 1500;
  const shown = (y) => Math.abs(y - near) < VIEW;
  const showFriends = useFriendProgressPref();   // (v0.8.5) 설정 탭 소셜 카드의 "친구 프로필 표시"
  const sts = useMemo(() => levelStatus(levels, solved), [levels, solved]), status = (i) => sts[i];
  const curIdx = sts.indexOf("current");
  const cur = curIdx >= 0 ? levels[curIdx] : null;
  const [shakeIdx, setShakeIdx] = useState(-1);
  const [viewCi, setViewCi] = useState(cur ? cur.ci : chapters.length - 1);
  const [listOpen, setListOpen] = useState(false);
  const [curDir, setCurDir] = useState(0);
  const [coachOpen, setCoachOpen] = useState(false);   // 레슨처럼 코치를 눌러야만 말풍선이 열린다
  useEffect(() => { if (!coachOpen) return undefined; const id = setTimeout(() => setCoachOpen(false), 6000); return () => clearTimeout(id); }, [coachOpen]);
  const vth = themeOf(CHAPTERS[chapters[viewCi]].color);

  const scrollToLevel = useCallback((idx, smooth = true) => {
    const sc = scRef.current, it = layout.items.find((x) => x.lv && x.lv.idx === idx); if (!sc || !it) return;
    if (!smooth || Math.abs(it.y - sc.scrollTop) > 6000) setNear(it.y);
    sc.scrollTo({ top: it.y - sc.clientHeight / 2 + 10, behavior: smooth ? "smooth" : "auto" });
  }, [layout]);
  // 처음 열 때(그리고 단계를 끝내 지금 할 단계가 바뀌면) 그 칸으로
  useLayoutEffect(() => { if (curIdx >= 0) scrollToLevel(curIdx, false); }, [curIdx, scrollToLevel]);
  const onScroll = () => {
    const sc = scRef.current; if (!sc) return;
    const mid = sc.scrollTop + sc.clientHeight * 0.55;
    setNear(Math.round(mid / 400) * 400);
    let best = null, bd = Infinity;
    for (const it of layout.items) if (it.kind === "level") { const d = Math.abs(it.y - mid); if (d < bd) { bd = d; best = it.lv.ci; } }
    if (best != null && best !== viewCi) setViewCi(best);
    if (cur) { const it = layout.items.find((x) => x.lv && x.lv.idx === cur.idx); if (it) { const y = it.y - sc.scrollTop; setCurDir(y < TOP - 20 ? -1 : y > sc.clientHeight - BOTTOM + 10 ? 1 : 0); } }
  };
  useEffect(() => { onScroll(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [layout]);

  const open = (lv) => {
    if (status(lv.idx) === "locked") { setShakeIdx(lv.idx); setTimeout(() => setShakeIdx(-1), 420); return; }
    setCoachOpen(false); onOpen(lv);
  };
  const total = levels.length * PATH_PER, doneN = levels.reduce((a, lv) => a + solvedIn(lv, solved), 0);
  const coach = cur ? t("{0}단계, {1}에 도전해 보세요!", cur.idx + 1, CHAPTERS[cur.ch].title()) : t("모든 단계를 끝냈습니다. 원하는 단계를 다시 풀어 보세요.");
  const vLvs = levels.filter((lv) => lv.ci === viewCi), vDone = vLvs.reduce((a, lv) => a + solvedIn(lv, solved), 0);
  // 경로 선: 같은 장 안에서 이웃한 두 칸을 잇는다(끝낸 단계까지는 장 색 실선, 그 뒤는 옅은 점선). 장이 바뀌는 구간은 장 제목을 가리지 않게 잇지 않는다.
  const pts = layout.items.filter((x) => x.kind === "level").sort((a, b) => a.lv.idx - b.lv.idx);
  const SW = DX * 2 + D * 2;
  const segs = pts.slice(1).map((b, i) => ({ a: pts[i], b, lit: levelDone(pts[i].lv, solved) })).filter((sg) => sg.a.lv.ci === sg.b.lv.ci);

  return (
    <div className="pp-path" style={{ position: "relative", height, minHeight: 360, borderRadius: 18, overflow: "hidden", isolation: "isolate", fontFamily: SITE_FONT, border: "1px solid " + alpha(vth.hi, 0.18), transition: "border-color .6s", background: "#0B0704" }}>
      <style>{`
        @keyframes ppHalo{0%{opacity:.85;transform:rotate(45deg) scale(1)}100%{opacity:0;transform:rotate(45deg) scale(1.55)}}
        .pp-halo{border:2px solid var(--c);animation:ppHalo 1.8s ease-out infinite}
        .pp-tile .pp-face{transition:filter .18s}
        .pp-tile:not(.is-locked):hover .pp-face{filter:brightness(1.08)}
        .pp-tile:focus-visible{outline:2px solid #FFF6E2;outline-offset:4px;border-radius:14px}
        .pp-scroll{scrollbar-width:none}.pp-scroll::-webkit-scrollbar{display:none}
        .pp-glass{backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
      `}</style>
      {/* 배경: 장마다 한 장씩 겹쳐 두고 보이는 장만 드러낸다(부드럽게 바뀜) */}
      {chapters.map((chId, ci) => { const th = themeOf(CHAPTERS[chId].color); return <div key={chId} aria-hidden="true" style={{ position: "absolute", inset: 0, opacity: ci === viewCi ? 1 : 0, transition: "opacity .7s", background: "radial-gradient(120% 70% at 50% 40%, " + th.bg2 + " 0%, " + th.bg + " 62%, #0B0704 100%)" }} />; })}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, ...CHECKER }} />
      {/* 경로 */}
      <div ref={scRef} onScroll={onScroll} className="pp-scroll" style={{ position: "absolute", inset: 0, overflowY: "auto", overflowX: "hidden" }}>
        <div style={{ position: "relative", height: layout.height }}>
          <svg aria-hidden="true" width={SW} height={layout.height} style={{ position: "absolute", left: "50%", top: 0, marginLeft: -SW / 2, pointerEvents: "none" }}>
            {segs.map((sg, i) => {
              if (!shown(sg.a.y)) return null;
              const th = themeOf(CHAPTERS[sg.b.lv.ch].color);
              return <line key={i} x1={SW / 2 + sg.a.x} y1={sg.a.y} x2={SW / 2 + sg.b.x} y2={sg.b.y} stroke={sg.lit ? th.hi : "rgba(255,255,255,.16)"} strokeWidth={sg.lit ? 5 : 3} strokeLinecap="round" strokeDasharray={sg.lit ? undefined : "1 10"} opacity={sg.lit ? 0.8 : 1} />;
            })}
          </svg>
          {layout.items.map((it) => {
            if (!shown(it.y)) return null;
            if (it.kind === "chapter") {
              const lvs = levels.filter((lv) => lv.ci === it.ci);
              return <div key={"ch" + it.chId} style={{ position: "absolute", left: 0, right: 0, top: it.y }}><ChapterMark chId={it.chId} ci={it.ci} done={lvs.reduce((a, lv) => a + solvedIn(lv, solved), 0)} total={lvs.length * PATH_PER} /></div>;
            }
            return (
              <div key={it.lv.idx} style={{ position: "absolute", left: "50%", top: it.y - D / 2, marginLeft: it.x - D / 2, width: D, height: D, zIndex: it.lv.idx === curIdx ? 2 : 1 }}>
                <LevelTile lv={it.lv} size={D} status={status(it.lv.idx)} onOpen={open} shake={shakeIdx === it.lv.idx} />
                {showFriends && friendsAt[it.lv.idx] && (() => { const A = narrow ? 24 : 28, sd = it.x > 0 ? -1 : 1;   // 경로 안쪽(가운데) 빈자리에 친구 알약
                  return <div style={{ position: "absolute", top: D / 2 - (A + 8) / 2, [sd > 0 ? "left" : "right"]: D * 0.9, zIndex: 3 }}><FriendPill list={friendsAt[it.lv.idx]} size={A} title={(n) => t("{0}님이 푸는 중", n)} /></div>; })()}
              </div>
            );
          })}
        </div>
      </div>
      {/* 위: 코치(눌러야 말풍선) + 전체 진행 고리 */}
      <div style={{ position: "absolute", left: 10, right: 10, top: 10, zIndex: 3, display: "flex", alignItems: "flex-start", gap: 10, pointerEvents: "none" }}>
        <button type="button" onClick={() => setCoachOpen((v) => !v)} aria-label={t("코치")} aria-expanded={coachOpen} className="press pp-glass"
          style={{ pointerEvents: "auto", flexShrink: 0, padding: 4, borderRadius: 14, cursor: "pointer", background: alpha(vth.bg, 0.62), border: "1px solid rgba(255,255,255,.1)", boxShadow: "0 10px 24px -12px rgba(0,0,0,.7)" }}>
          <Mascot name="milku" emotion={coachOpen ? "great" : "think"} size={narrow ? 42 : 48} />
        </button>
        <AnimatePresence>
          {coachOpen && (
            <motion.div key="bubble" initial={{ opacity: 0, x: -8, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -8, scale: 0.96 }} transition={{ duration: 0.18 }} aria-live="polite" onClick={() => setCoachOpen(false)}
              style={{ pointerEvents: "auto", position: "relative", alignSelf: "center", maxWidth: 520, minWidth: 0, padding: "10px 13px", borderRadius: 12, background: PAPER, color: INK, fontSize: narrow ? 13 : 14, fontWeight: 800, lineHeight: 1.4, boxShadow: "0 10px 22px -10px rgba(0,0,0,.7)", cursor: "pointer" }}>
              <span aria-hidden="true" style={{ position: "absolute", left: -5, top: "50%", marginTop: -5, width: 10, height: 10, background: PAPER, transform: "rotate(45deg)" }} />
              <span style={{ position: "relative" }}>{coach}</span>
            </motion.div>
          )}
        </AnimatePresence>
        <span style={{ flex: 1 }} />
        <span className="pp-glass" style={{ pointerEvents: "auto", padding: 4, borderRadius: 999, background: alpha(vth.bg, 0.62), border: "1px solid rgba(255,255,255,.08)" }}><ProgressRing done={doneN} total={total} color={vth.hi} size={narrow ? 42 : 48} label={t("퍼즐 {0}/{1} 완료", doneN, total)} /></span>
      </div>
      {/* 아래: 장 정보 + 다음 단계 */}
      <div className="pp-glass" style={{ position: "absolute", left: 10, right: 10, bottom: 10, zIndex: 3, padding: 10, borderRadius: 16, background: alpha(vth.bg, 0.7), border: "1px solid rgba(255,255,255,.08)", boxShadow: "0 -6px 24px -12px rgba(0,0,0,.7)",
        display: "flex", flexDirection: narrow ? "column" : "row", alignItems: narrow ? "stretch" : "center", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
          <button type="button" onClick={() => setListOpen(true)} aria-label={t("장 목록")} className="press"
            style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 12, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "#FFF6E2", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><List size={19} /></button>
          <ChapterBadge chId={chapters[viewCi]} size={34} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={viewCi} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: vth.hi }}>{t("{0}장", viewCi + 1)}</div>
                <div style={{ fontSize: narrow ? 16 : 17, fontWeight: 900, color: "#FFF6E2", letterSpacing: "-.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{CHAPTERS[chapters[viewCi]].title()}</div>
              </motion.div>
            </AnimatePresence>
            <div aria-hidden="true" style={{ marginTop: 5, height: 4, borderRadius: 2, background: "rgba(255,255,255,.1)", overflow: "hidden" }}>
              <div style={{ width: (100 * vDone) / Math.max(1, vLvs.length * PATH_PER) + "%", height: "100%", background: vth.hi, transition: "width .5s, background .6s" }} />
            </div>
          </div>
          {cur && curDir !== 0 && (
            <button type="button" onClick={() => scrollToLevel(cur.idx)} aria-label={t("지금 할 단계로 이동")} className="press"
              style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 12, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "#FFF6E2", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
              {curDir < 0 ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
            </button>
          )}
        </div>
        <CtaButton theme={cur ? themeOf(CHAPTERS[cur.ch].color) : vth} onClick={() => open(cur || levels[0])} wide={narrow} minWidth={150}>{cur ? t("다음 단계") : t("처음부터 복습")}</CtaButton>
      </div>
      {/* 장 목록 */}
      <AnimatePresence>
        {listOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setListOpen(false)}
            style={{ position: "absolute", inset: 0, zIndex: 5, background: "rgba(8,5,3,.6)", display: "flex", alignItems: "flex-end", padding: 10 }}>
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ duration: 0.22 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("장 목록")} className="pp-glass"
              ref={listToHere} style={{ width: "100%", maxHeight: "86%", overflowY: "auto", padding: 8, borderRadius: 18, background: "rgba(22,15,10,.88)", border: "1px solid rgba(255,255,255,.08)", display: "flex", flexDirection: "column", gap: 6 }}>
              {/* (v0.8.8, 사용자 요청) 경로와 같은 방향 — 1장이 맨 아래 */}
              {chapters.map((chId, ci) => [chId, ci]).reverse().map(([chId, ci]) => {
                const ch = CHAPTERS[chId], th = themeOf(ch.color), lvs = levels.filter((lv) => lv.ci === ci), sd = lvs.reduce((a, lv) => a + solvedIn(lv, solved), 0);
                return (
                  <button key={chId} type="button" data-here={ci === viewCi || undefined} className="press" onClick={() => { setListOpen(false); scrollToLevel((lvs.find((lv) => !levelDone(lv, solved)) || lvs[0]).idx); }}
                    style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 14, border: "1px solid " + alpha(th.hi, 0.18), cursor: "pointer", textAlign: "left", background: "linear-gradient(100deg, " + th.bg2 + ", " + th.bg + ")" }}>
                    <ChapterBadge chId={chId} size={36} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 11, fontWeight: 800, color: th.hi }}>{t("{0}장", ci + 1)}</span>
                      <span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 15, fontWeight: 900, color: "#FFF6E2" }}>{ch.title()}</span>
                      <span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 11.5, fontWeight: 600, color: "rgba(255,246,226,.6)" }}>{ch.desc()}</span>
                    </span>
                    <ProgressRing done={sd} total={lvs.length * PATH_PER} color={th.hi} size={40} label={t("퍼즐 {0}/{1} 완료", sd, lvs.length * PATH_PER)} />
                  </button>
                );
              })}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* 단계 풀기 — 사용자 퍼즐과 같은 두 페이지 화면(보드 | 모식도)으로 문제를 차례로. 머리에는 장·단계와 문제 진행 보석 */
function LevelPlayer({ lv, solved, onSolved, onBack, onNextLevel, hasNext, ctx }) {
  const [k, setK] = useState(() => Math.max(0, lv.puzzles.findIndex((p) => !solved.has(p.id))));
  const c = ctx || {}, ch = CHAPTERS[lv.ch], p = lv.puzzles[k], rating = p.row[2];
  const puzzle = useMemo(() => solverPuzzle(p, lv.ch), [p, lv.ch]);
  const doneN = solvedIn(lv, solved);
  const after = lv.puzzles.findIndex((q, i) => i > k && !solved.has(q.id)), any = after >= 0 ? after : lv.puzzles.findIndex((q) => !solved.has(q.id));
  // 남은 문제가 있으면 그 문제로, 단계를 다 풀었으면 다음 단계로(마지막 단계면 목록으로). 다 푼 단계를 복습할 때는 순서대로 넘긴다.
  const [review] = useState(() => levelDone(lv, solved));
  const next = any >= 0 && any !== k ? { label: t("다음 퍼즐"), onClick: () => setK(any) } : any >= 0 ? null
    : review && k + 1 < lv.puzzles.length ? { label: t("다음 퍼즐"), onClick: () => setK(k + 1) }
      : hasNext ? { label: t("다음 단계"), onClick: onNextLevel } : { label: t("목록으로"), onClick: onBack };
  const head = (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, paddingRight: 40 }}>
        <ChapterBadge chId={lv.ch} size={40} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: T.brass }}>{ch.title()}</div>
          <div style={{ fontSize: 19, fontWeight: 900, color: T.ink, lineHeight: 1.25 }}>{t("{0}단계", lv.idx + 1)}</div>
        </div>
      </div>
      {/* 문제 진행 — 푼 문제는 금빛 보석, 지금 문제는 장 색 */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
        <div role="list" aria-label={t("{0}/{1} 완료", doneN, PATH_PER)} style={{ display: "flex", gap: 2, flex: "0 1 auto", minWidth: 0, marginLeft: -2 }}>
          {lv.puzzles.map((q, i) => (
            <button key={q.id} type="button" role="listitem" onClick={() => setK(i)} aria-label={String(i + 1)} aria-current={i === k || undefined} style={{ padding: "3px 0", minWidth: 0, flex: "0 1 19px", border: "none", background: "transparent", cursor: "pointer", display: "inline-flex" }}>
              <svg width="100%" viewBox="0 0 24 24"><FacetDiamond cx={12} cy={12} r={i === k ? 11 : solved.has(q.id) ? 9 : 7} R={solved.has(q.id) ? GOLD : i === k ? facetRamp(ch.color) : facetRamp("#6B5A45")} gem={solved.has(q.id) || i === k} /></svg>
            </button>
          ))}
        </div>
        <span style={{ fontSize: 11, fontWeight: 800, color: T.inkSoft, fontVariantNumeric: "tabular-nums" }}>{doneN}/{PATH_PER}</span>
        <span style={{ flex: 1 }} />
        {rating > 0 && <span title={t("퍼즐 레이팅")} style={{ padding: "3px 8px", borderRadius: 8, background: "rgba(196,154,80,.15)", border: "1px solid " + T.brass, color: T.brass, fontSize: 11, fontWeight: 800 }}>{rating}</span>}
      </div>
    </>
  );
  return (
    <PuzzleSolver key={p.id} puzzle={puzzle} head={head} next={next} solvedTags={solved.has(p.id) ? MAIN_TAG : null} onClose={onBack} onLineSolved={() => onSolved(p.id)}
      engine={c.engine} liveOn={c.liveOn} coachBubbleOn={c.coachBubbleOn} lineClearOn={c.lineClearOn} />
  );
}
const MAIN_TAG = ["main"];
const pill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 15px", borderRadius: 10, border: on ? "none" : "1px solid #D6C29A", background: on ? T.ebony2 : "rgba(255,255,255,.55)", color: on ? T.brassHi : INK, fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT });

/* 사용자 퍼즐 — 소셜 탭과 같은 검색창·정렬/필터 드롭다운·고른 필터 칩(puzzle.jsx 공용 부품)과 같은 카드. 고정 높이 판 안에서 목록만 스크롤 */
const USER_PAGE = 12, EMPTY_SET = new Set();
/* (v0.8.8, 사용자 요청) 로그인하지 않아도 사용자 퍼즐이 보이게 — 서버의 공개 퍼즐(누구나 읽기 허용)을 받아 이 기기 목록 뒤에 잇는다. 한 번만 받는다.
   추가 학습 퍼즐(data.study, openchesskr 명의 수백 개)은 사용자가 만든 퍼즐이 아니라 뺀다 — 넣으면 최근 300개를 다 차지한다. */
let publicPromise = null;
const loadPublic = () => (publicPromise ||= sbSelect("puzzles?select=data&is_public=eq.true&data->>study=is.null&order=created_at.desc&limit=300")
  .then((rows) => (Array.isArray(rows) ? rows : []).map((r) => r && r.data).filter((p) => p && p.id && !p.isDaily && isSupportedPuzzle(p)))
  .catch(() => { publicPromise = null; return []; }));
function useWithPublic(puzzles, deleted) {
  const [pub, setPub] = useState([]);
  useEffect(() => { if (!SB_ON) return undefined; let off = false; loadPublic().then((l) => { if (!off) setPub(l); }); return () => { off = true; }; }, []);
  return useMemo(() => { const own = puzzles || [], ids = new Set(own.map((p) => p && p.id)); return [...own, ...pub.filter((p) => !ids.has(p.id) && !(deleted && deleted.has(p.id)))]; }, [puzzles, pub, deleted]);
}
function UserPuzzles({ puzzles: ownPuzzles, solved: solvedIn0, ctx, onOpenPuzzle, height, narrow }) {
  const solved = solvedIn0 || EMPTY_SET;
  const c = ctx || {};
  const puzzles = useWithPublic(ownPuzzles, c.deleted);   // 내가 지운 퍼즐은 다시 넣지 않는다
  const pf = usePuzzleFilters("playPuzzle");
  const [n, setN] = useState(USER_PAGE);
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(false);
  // 소셜 탭과 같은 기준: 풀 수 있는 퍼즐(라인 1개 이상)만, 이미 푼 퍼즐은 그대로
  const list = useMemo(() => (puzzles || []).filter((p) => p && p.id && (solved.has(p.id) || isPuzzlePlayable(p))), [puzzles, solved]);
  const namesMap = useMemo(() => { const m = new Map(); for (const p of list) m.set(p.id, p.setupSans ? openingNamesAlong(p.setupSans) : new Set()); return m; }, [list]);
  const orderIndex = useMemo(() => { const m = new Map(); list.forEach((p, i) => m.set(p.id, i)); return m; }, [list]);
  const ratingMap = useMemo(() => { const m = new Map(); for (const p of list) m.set(p.id, puzzleRatingOf(p)); return m; }, [list]);
  const themeRates = useMemo(() => themeSolveRates(list, solved), [list, solved]);
  const openingOptions = useMemo(() => allOpeningEntries(c.contentVer || 0).map((e) => e.name).sort((a, b) => a.localeCompare(b)), [c.contentVer]);
  const creatorOptions = useMemo(() => [...new Set(list.map((p) => (c.creatorUsernames || {})[puzzleNo(p.id)]).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [list, c.creatorUsernames]);
  const suggestions = useMemo(() => puzzleSearchSuggestions(query, openingOptions, creatorOptions, pf), [query, openingOptions, creatorOptions, pf]);
  const feedCtx = { solved, lineSolves: c.lineSolves, likedPuzzles: c.likedPuzzles, repostedPuzzles: c.repostedPuzzles, creatorUsernames: c.creatorUsernames, myUsername: c.myUsername, popularityScores: c.popularityScores,
    namesMap, orderIndex, ratingMap, themeRates, myRating: c.puzzleRating || 800, momentum: c.puzzleMomentum };
  const mt = puzzleMatchers(pf, feedCtx);
  const feed = sortPuzzleFeed(list.filter(mt.all), pf.sortBy, pf.themes, feedCtx);
  const chips = [["all", t("전체")], ...PUZZLE_THEME_KEYS.map((k) => [k, puzzleThemeLabel(k)])];
  const forCount = list.filter((p) => mt.opening(p) && mt.creator(p));
  const count = (k) => (k === "all" ? forCount.length : forCount.filter((p) => themesOf(p).includes(k)).length);
  const pick = (it) => { if (it.type === "opening") pf.setOpenings((s) => [...s, it.value]); else pf.setCreators((s) => [...s, it.value]); setQuery(""); };
  return (
    <div style={{ position: "relative", height, minHeight: 360, display: "flex", flexDirection: "column", borderRadius: 18, border: "1px solid rgba(236,203,134,.18)", background: "radial-gradient(120% 70% at 50% 30%, #2A1C10 0%, #160E08 62%, #0B0704 100%)", fontFamily: SITE_FONT }}>
      {/* 머리: 제목 + 소셜 탭과 같은 검색창·필터 버튼 */}
      <div style={{ flexShrink: 0, padding: "14px 14px 0", position: "relative", zIndex: 4 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 17, fontWeight: 900, color: "#FFF6E2", letterSpacing: "-.02em" }}>{t("사용자 퍼즐")}</span>
          <span style={{ fontSize: 12, fontWeight: 800, color: T.brassHi, fontVariantNumeric: "tabular-nums" }}>{feed.length}</span>
        </div>
        <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
          <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
              aria-label={t("오프닝, 생성자 검색")} placeholder={t("오프닝, 생성자 검색")}
              style={{ width: "100%", height: 36, boxSizing: "border-box", padding: "0 9px", borderRadius: 9, border: "1px solid #5A4630", background: "rgba(0,0,0,.25)", color: T.ivoryHi, fontSize: 12 }} />
            {focus && suggestions.length > 0 && <PuzzleSearchSuggest items={suggestions} onPick={pick} />}
          </div>
          <PuzzleFilterMenu f={pf} chips={chips} count={count} />
        </div>
        <div style={{ marginTop: 8 }}>
          <PuzzleFilterChips openings={pf.openings} creators={pf.creators} setOpenings={pf.setOpenings} setCreators={pf.setCreators} />
        </div>
      </div>
      {/* 목록 — 휴대폰은 한 줄에 1개 */}
      <div className="pp-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "4px 14px 14px" }}>
        {!list.length ? <div style={{ padding: "26px 8px", textAlign: "center", color: "rgba(255,246,226,.7)", fontSize: 14, fontWeight: 700 }}>{t("아직 사용자가 만든 퍼즐이 없음")}</div>
          : !feed.length ? <div style={{ padding: "26px 8px", textAlign: "center", color: "rgba(255,246,226,.7)", fontSize: 14, fontWeight: 700 }}>{t("조건에 맞는 퍼즐 없음")}</div>
            : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: narrow ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: narrow ? 10 : 12 }}>
                  {feed.slice(0, n).map((p) => <PuzzleCard key={p.id} p={p} compact isSolved={!!(solved && solved.has(p.id))} solvedTags={c.lineSolves ? c.lineSolves[p.id] : null} myPuzzleRating={c.puzzleRating != null ? c.puzzleRating : null} onClick={() => onOpenPuzzle && onOpenPuzzle(p.id)} />)}
                </div>
                {n < feed.length && (
                  <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
                    <button type="button" onClick={() => setN((v) => v + USER_PAGE)} className="press" style={{ ...pill(true), height: 38, border: "1px solid " + T.brass }}>{t("더 보기")}</button>
                  </div>
                )}
              </>
            )}
      </div>
    </div>
  );
}

/** 퍼즐 허브 — 데스크톱은 메인 퍼즐 경로 | 사용자 퍼즐 두 판(가운데 기준 대칭), 휴대폰은 넘김 페이지 1·2. 단계를 열면 단계 풀기 화면 */
// 판 높이 = 화면 높이 − 퍼즐 화면(MinigameScreen) 머리 막대·위아래 여백(휴대폰은 넘김 페이지 여백까지)
const HUB_H_WIDE = "calc(100dvh - 86px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))";
const HUB_H_NARROW = "calc(100dvh - 94px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))";
export default function PuzzleHub({ puzzles, solved, ctx, onOpenPuzzle, myUid }) {
  const wide = !useNarrow(899);
  const [pathSolved, setPathSolved] = useState(loadSolved);
  const friendsAt = useFriendPath(myUid);
  // 저장된 단계 번호가 없거나 지금 경로와 다르면(문제가 늘어난 v0.9.0 전 기록) 다시 계산해 둔다 — 공개 프로필에 지금 단계가 올라간다
  useEffect(() => { if (readPathProgress().at !== pathAtOf(pathSolved)) saveSolved(pathSolved); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const [openIdx, setOpenIdx] = useState(null);
  const { levels } = puzzlePath();
  const onSolved = (id) => setPathSolved((prev) => { if (prev.has(id)) return prev; const n = new Set(prev); n.add(id); saveSolved(n); return n; });
  const lv = openIdx != null ? levels[openIdx] : null;
  if (lv) return (
    <div style={{ width: "100%", fontFamily: SITE_FONT }}>
      <LevelPlayer key={lv.idx} ctx={ctx} lv={lv} solved={pathSolved} onSolved={onSolved} onBack={() => setOpenIdx(null)} hasNext={lv.idx + 1 < levels.length} onNextLevel={() => setOpenIdx(lv.idx + 1)} />
    </div>
  );
  const H = wide ? HUB_H_WIDE : HUB_H_NARROW;
  const path = <PathView solved={pathSolved} onOpen={(x) => setOpenIdx(x.idx)} height={H} friendsAt={friendsAt} />;
  const user = <UserPuzzles puzzles={puzzles} solved={solved} ctx={ctx} onOpenPuzzle={onOpenPuzzle} height={H} narrow={!wide} />;
  if (wide) return <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 16, width: "100%", fontFamily: SITE_FONT }}>{path}{user}</div>;
  return <SwipePager pages={[{ key: "main", node: path }, { key: "user", node: user }]} label={false} />;
}
