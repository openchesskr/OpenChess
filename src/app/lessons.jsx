// (v0.7.5, 사용자 요청) 새 레슨 화면 — 도감 탭에 들어가는 "레슨 경로"(LessonPath)와 전체 화면 학습 화면(LessonPlayer).
//  단계 색·상징 = 수 등급(좋음 → 우수 → 최선 → 유일 → 탁월)의 색과 아이콘(lib/moveKinds.js QCOLOR, /move-fx/*.png). 등급이 오를수록 단계도 오른다.
//  경로: 입체 마름모 타일이 점선 길로 이어지며 아래에서 위로 올라간다(끝낸 구간은 등급 색으로 채워진다). 단계가 바뀌는 곳에는 등급 배지가 있는 장 제목.
//        배경은 보이는 단계의 색으로 부드럽게 바뀌고, 은은한 체스판 결·기물 실루엣이 깔린다. 위는 코치 말풍선·진행 링, 아래는 단계 정보·다음 레슨(반투명 유리 막대).
//  학습 화면: 보드 + 코치 + 진행 막대 + 하단 피드백 시트(정답은 등급 배지, 오답은 붉은 시트). 판정은 lib/lessons/engine.js(검사 스크립트와 같은 코드).
import { FriendPill, useFriendProgressPref } from "../components/friendPill.jsx";
import { useState, useEffect, useMemo, useRef, useCallback, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Puzzle, Lock, Check, List, X, ChevronDown, ChevronUp, Lightbulb, RotateCcw, Circle, Play, Grid3x3, Zap, Crown, Scale, Castle, MoveDiagonal, Coins, HandCoins, GitFork, Pin, ArrowRightLeft, Eye, PanelBottom, Rows3, Shell, Target, Rocket, Shield, ShieldAlert, Square, ArrowUpDown, Flag, BookOpen, Handshake, FileText, Clock, ListChecks, Brain, TrendingUp, Route, Repeat2, Flame, Undo2, EyeOff, Timer, Crosshair, Gem, Shuffle, Ban, Swords, Hourglass, ScanLine, Star, Trophy, Sparkles, Sword, ChevronsUp, Compass, ArrowRight, Medal, Pause, Sun, Scissors, Maximize2, RefreshCw, ShieldCheck, Bookmark, BookMarked, RotateCw, Heart } from "../components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
// 레슨 아이콘(curriculum.js의 icon 이름) — 아이콘 전체를 번들에 싣지 않도록 쓰는 것만 가져온다(check-lessons가 빠진 이름을 막는다)
export const LESSON_ICONS = { Grid3x3, Zap, Crown, Scale, Castle, MoveDiagonal, Coins, HandCoins, GitFork, Pin, ArrowRightLeft, Eye, PanelBottom, Rows3, Shell, Target, Rocket, Shield, ShieldAlert, Square, ArrowUpDown, Flag, BookOpen, Lock, Lightbulb,
  Handshake, FileText, Clock, ListChecks, Brain, TrendingUp, Route, Repeat2, Flame, Undo2, EyeOff, Timer, Crosshair, Gem, Shuffle, Ban, Swords, Hourglass, ScanLine, Star, Trophy, Sparkles, Sword, ChevronsUp, Compass, ArrowRight, Medal, Pause, Sun, Scissors, Maximize2, RefreshCw, ShieldCheck, Bookmark, BookMarked, RotateCw, Heart };
import { PIECE_IMG_SETS } from "../lib/theme.js";
import { QCOLOR } from "../lib/moveKinds.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { t } from "../lib/i18n.js";
import { useActivity } from "../lib/myActivity.js";
import { playSfx } from "../lib/prefs.js";
import { Board, CoinIcon, Mascot, useBoardSize, useNarrow } from "./common.jsx";
import { FacetDiamond, GOLD as GOLD_FACET, facetRamp } from "../components/facetIcons.jsx";
import { PieceIcon, BoardIcon } from "../components/pieceIcons.jsx";   // (v0.7.9) 새 파셋 기물·보드 아이콘
import { noteLessonViewed, lessonHasPuzzles } from "../lib/lessonPuzzles.js";
import { ThemePuzzles } from "./themePuzzles.jsx";   // (v0.7.9) 레슨 완료 화면의 추가 학습
import { STAGES, allLessons, allSubLessons, stageOf, lessonById, lessonsOfStage, LESSON_REWARD } from "../lib/lessons/curriculum.js";
import { lessonStatus, nextLesson, isLessonDone, wasLessonDoneBefore } from "../lib/lessons/progress.js";
import { boardOf, turnOf, legalTargets, playMove, playUci, goalMet, tapAnswer, readMarks, sqToRc, rcToSq } from "../lib/lessons/engine.js";

/* ── 색: 등급 색 하나에서 단계 팔레트를 만든다(사이트 흑단 바탕 #0B0704 쪽으로 섞어 어둡게) ── */
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, k) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * k)); };
const alpha = (h, a) => "rgba(" + rgb(h).join(",") + "," + a + ")";
const PAPER = "#F1E6D0", INK = "#2A1B0E";
const themeCache = {};
export function stageTheme(stage) {
  if (themeCache[stage.id]) return themeCache[stage.id];
  const c = stage.color || QCOLOR[stage.grade] || "#8FB55E";   // (v0.7.8) 오프닝 레파토리는 이론 색을 금빛 쪽으로 살짝 옮긴 색
  return (themeCache[stage.id] = { c, hi: mix(c, "#FFFFFF", 0.42), lo: mix(c, "#000000", 0.32), edge: mix(c, "#000000", 0.58), bg: mix(c, "#0B0704", 0.88), bg2: mix(c, "#0B0704", 0.76), icon: stage.icon || "/move-fx/" + stage.grade + ".png" });
}
const stageNo = (id) => STAGES.findIndex((s) => s.id === id) + 1;
export const CHECKER = { backgroundImage: "repeating-conic-gradient(rgba(255,255,255,.035) 0 25%, transparent 0 50%)", backgroundSize: "64px 64px",
  WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 45%, #000 20%, transparent 80%)", maskImage: "radial-gradient(ellipse 70% 60% at 50% 45%, #000 20%, transparent 80%)" };

const pieceImg = (set, p, color = "w") => { const s = (PIECE_IMG_SETS[set] || PIECE_IMG_SETS.classic).images[p]; return s && s[color] ? s[color].src : ""; };   // 오프닝 띠·단계 배경의 실제 보드 기물 그림
// (v0.7.9, 사용자 요청) 레슨 아이콘 = 새 파셋 기물(또는 8×8 보드) + 오른쪽 아래 개념 배지(OpenChess 파셋 아이콘 세트). [기물, 배지]
//  기물은 그 레슨의 주인공(전술을 거는 기물·지켜야 할 킹 등), 배지는 개념(체크=번개, 핀=핀, 포크=갈래 …). 배지가 없으면 기물만.
export const LESSON_GLYPH = {
  b_board: ["board"], b_rook: ["R"], b_bishop: ["B"], b_queen: ["Q"], b_knight: ["N"], b_pawn: ["P"], b_king: ["K"],
  r_check: ["K", "Zap"], r_mate: ["K", "Crown"], r_stalemate: ["K", "Scale"], r_castle: ["K", "ArrowRightLeft"], r_enpassant: ["P", "MoveDiagonal"], r_promotion: ["P", "ChevronsUp"],
  r_draws: ["K", "Handshake"], r_notation: ["board", "FileText"], r_values: ["Q", "Coins"], o_center: ["board", "Target"], o_develop: ["N", "Rocket"], o_safety: ["K", "Shield"], o_tempo: ["N", "Clock"],
  g_protect: ["B", "Shield"], g_candidate: ["N", "ListChecks"], g_threat: ["Q", "Brain"], t_counting: ["R", "Coins"], g_trade: ["B", "RefreshCw"], g_activity: ["N", "TrendingUp"], g_rooks: ["R", "Route"],
  i_twice: ["N", "Repeat2"], i_earlyqueen: ["Q", "Flame"], i_kingpawns: ["P", "Lock"], i_passive: ["B", "Undo2"], st_badbishop: ["B", "Scale"], st_doubled: ["P", "ArrowUpDown"], st_isolated: ["P", "Target"],
  t_hanging: ["N", "HandCoins"], x_ignore: ["K", "EyeOff"], x_scholar: ["Q", "Timer"], x_f7: ["P", "Crosshair"], x_greedy: ["Q", "Gem"], x_recapture: ["P", "Shuffle"], o_trap: ["K", "ShieldAlert"],
  z_foolsmate: ["K", "Ban"], m_backrank: ["R", "PanelBottom"], t_trapped: ["B", "Square"], z_queenhang: ["Q", "ShieldAlert"], z_forksq: ["N", "Swords"], z_stalemate: ["K", "Hourglass"], z_holes: ["P", "ScanLine"],
  n_free: ["R", "Star"], n_mate1: ["Q", "Trophy"], n_checks: ["K", "Sparkles"], n_punish: ["N", "Sword"], n_promo: ["P", "ChevronsUp"],
  t_fork: ["N", "GitFork"], t_pin: ["B", "Pin"], t_skewer: ["R", "ArrowRightLeft"], t_discovered: ["B", "Eye"], t_double: ["Q", "Zap"], t_removal: ["N", "Target"], t_doublecheck: ["R", "Zap"],
  t_decoy: ["Q", "Compass"], t_deflection: ["R", "ArrowRight"], t_overload: ["Q", "Medal"], t_intermezzo: ["N", "Pause"], t_xray: ["R", "Sun"], t_interference: ["B", "Scissors"],
  st_openfile: ["R", "Rows3"], st_seventh: ["R", "ChevronsUp"], st_outpost: ["N", "Shield"], st_passed: ["P", "Rocket"], st_space: ["P", "Maximize2"], st_goodtrade: ["B", "RefreshCw"], st_prophylaxis: ["K", "ShieldCheck"], st_kingattack: ["P", "Flag"],
  m_queen: ["Q", "Crown"], m_ladder: ["R", "Rows3"], e_rookmate: ["R", "Flag"], e_square: ["P", "Square"], e_opposition: ["K", "ArrowUpDown"], e_keysquare: ["K", "Target"], e_activeking: ["K", "TrendingUp"],
  e_rookbehind: ["R", "Route"], e_cutoff: ["R", "PanelBottom"], e_promote: ["P", "Crown"], e_lucena: ["R", "Bookmark"], e_philidor: ["R", "BookMarked"], e_perpetual: ["Q", "RotateCw"],
  m_smothered: ["N", "Crown"], m_arabian: ["R", "Crown"], m_h7: ["Q", "Target"], m_corridor: ["R", "ArrowRightLeft"], m_boden: ["B", "MoveDiagonal"], m_epaulette: ["Q", "Shield"], m_anastasia: ["N", "Flag"],
  t_breakthrough: ["P", "Rocket"], b_greek: ["B", "Gem"], b_legal: ["N", "Lightbulb"], b_queensac: ["Q", "Heart"], b_exchsac: ["R", "Trophy"],
  // (v0.7.9) 계산과 조합
  c_mate2: ["Q", "Target"], c_quiet: ["K", "Pause"], c_mate3: ["Q", "Route"], c_sac: ["R", "Gem"], c_defense: ["K", "ShieldAlert"],
};
// 배지 바탕: 원을 대각선으로 두 면(왼쪽 위 밝게) — 단계 색
function GlyphChip({ size, th }) {
  const R = facetRamp(th.c);   // 단계 색의 6단계 ramp에서만
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
      <path d="M12 1 A11 11 0 0 0 4.22 19.78 L19.78 4.22 A11 11 0 0 0 12 1Z" fill={R.l2} />
      <path d="M4.22 19.78 A11 11 0 0 0 19.78 4.22Z" fill={R.base} />
      <path d="M6.4 5.6 L9.2 3.9 L8.2 6.6Z" fill={R.hi} />
    </svg>
  );
}
// (v0.8.8, 사용자 요청) 메인 퍼즐 경로(puzzlePath.jsx)도 같은 형식(파셋 기물 + 개념 배지)을 쓴다 — glyph로 [기물, 배지]를 바로 준다.
export function LessonIcon({ lesson, icon, size, th, glyph }) {
  const g = glyph || (lesson && LESSON_GLYPH[lesson.id]);
  if (!g) {   // 새 레슨에 그림을 아직 안 정했으면 예전처럼 아이콘 하나
    const I = LESSON_ICONS[icon] || Circle;
    return <I size={size * 0.62} color="#FFFFFF" />;
  }
  const [base, badge] = g, B = badge ? LESSON_ICONS[badge] : null, chip = size * 0.54;
  return (
    <span aria-hidden="true" style={{ position: "relative", width: size, height: size, display: "inline-block", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.35))" }}>
      {base === "board" ? <BoardIcon size={size} /> : <PieceIcon type={base} size={size} color="w" />}
      {B && th && (
        <span style={{ position: "absolute", right: -chip * 0.28, bottom: -chip * 0.08, width: chip, height: chip, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <GlyphChip size={chip} th={th} />
          <span style={{ position: "relative", display: "flex" }}><B size={chip * 0.58} color="#FFFFFF" /></span>
        </span>
      )}
    </span>
  );
}
/** 수 등급 배지(원 + 흰 글리프) — 단계의 상징. */
// (v0.8.1, 사용자 요청) 8단계 "계산과 조합" 아이콘 — 숫자로: 1·2·3을 계단처럼 점점 크게(한 수씩 더 깊이 읽는다).
//  숫자는 7분할 숫자판 모양을 끝이 깎인 채운 면으로 그렸다(윤곽선 없음) — 왼쪽·위 마디는 밝게, 오른쪽·아래 마디는 어둡게, "3" 위 마디에 하이라이트 하나.
// (v0.8.1, 사용자 요청) 8단계 "계산과 조합" 배지 — 숫자 1·2·3이 계단처럼 커지며 오른다(수를 이어 읽는다).
//  굵은 숫자를 채운 면으로만 쓰고, 왼쪽 위에서 오는 빛에 맞춰 대각선으로 밝은 면·어두운 면을 나눈다. 가장 큰 3의 머리에 하이라이트 하나.
const CALC_DIGITS = [{ d: "1", x: 3.4, y: 18.4, fs: 10 }, { d: "2", x: 10.4, y: 17.2, fs: 12.5 }, { d: "3", x: 18.6, y: 15.8, fs: 15.5 }];
let calcUid = 0;
export function CalcDigitsGlyph({ size }) {
  const id = useMemo(() => "cdg" + (++calcUid), []);
  const digits = (fill) => CALC_DIGITS.map((g) => <text key={g.d} x={g.x} y={g.y} textAnchor="middle" fontFamily="'Arial Black','Segoe UI Black',Impact,sans-serif" fontWeight="900" fontSize={g.fs} fill={fill}>{g.d}</text>);
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ overflow: "visible", filter: "drop-shadow(0 1px 1px rgba(0,0,0,.6))" }}>
    <defs>
      <clipPath id={id + "l"}><path d="M-2 -2H20L-2 20Z" /></clipPath>
      <clipPath id={id + "m"}><path d="M20 -2H26V4L4 26H-2V20Z" /></clipPath>
      <clipPath id={id + "d"}><path d="M26 4V26H4Z" /></clipPath>
    </defs>
    <g clipPath={"url(#" + id + "l)"}>{digits(GOLD_FACET.l1)}</g>
    <g clipPath={"url(#" + id + "m)"}>{digits(GOLD_FACET.l2)}</g>
    <g clipPath={"url(#" + id + "d)"}>{digits(GOLD_FACET.l4)}</g>
    <path d="M17.2 4.4L19.6 4.4L17.6 5.8Z" fill={GOLD_FACET.hi} />
  </svg>;
}
export function GradeBadge({ stage, size = 36, glow = false }) {
  const th = stageTheme(stage);
  return (
    <span aria-hidden="true" style={{ position: "relative", width: size, height: size, flexShrink: 0, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center",
      background: "radial-gradient(circle at 35% 30%, " + th.hi + ", " + th.c + " 62%, " + th.lo + ")", boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 " + Math.max(2, size / 14) + "px 0 " + th.edge + (glow ? ", 0 0 " + size * 0.6 + "px " + alpha(th.c, 0.55) : "") }}>
      {/* (v0.8.1, 사용자 요청) 8단계 계산과 조합 = 숫자 1·2·3 계단(CalcDigitsGlyph, 예전 우수한 수 아이콘 + 조준경) · 12단계 오프닝 레파토리 = 이론 수 아이콘만(예전 금빛 왕관 삭제)
          · 1단계 규칙과 기초 이론 = 오픈체스 흰 나이트(stage.icon, 바탕은 헤더 갈색) */}
      {stage.variant === "calc"
        ? <CalcDigitsGlyph size={size * 0.7} />
        : <img src={th.icon} alt="" draggable={false} style={{ width: size * 0.58, height: size * 0.58, objectFit: "contain" }} />}
    </span>
  );
}
// (v0.8.5) 플레이 탭 퍼즐 허브(puzzlePath.jsx)의 메인 퍼즐 경로도 같은 진행 고리를 쓴다(label: 읽어 줄 문구).
export function ProgressRing({ done, total, color, size = 46, label }) {
  const r = size / 2 - 4, C = 2 * Math.PI * r, f = total ? done / total : 0;
  return (
    <span style={{ position: "relative", width: size, height: size, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }} aria-label={label || t("레슨 {0}/{1} 완료", done, total)}>
      <svg width={size} height={size} style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="4" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - f)} style={{ transition: "stroke-dashoffset .6s, stroke .6s" }} />
      </svg>
      <span style={{ fontFamily: SITE_FONT, fontSize: (String(done) + total).length > 7 ? size * 0.15 : (String(done) + total).length > 5 ? size * 0.185 : 11.5, fontWeight: 900, color: "#FFF6E2", fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{done}<span style={{ opacity: 0.55 }}>/{total}</span></span>
    </span>
  );
}

/* ============================================================ 레슨 경로 ============================================================ */
const PAT = [0, 1, 0, -1];      // 레슨 칸의 가로 위치(가운데 기준, dx 배수) — 지그재그로 이어진다
const topIn = (sc, el) => el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;

// (v0.7.5, 사용자 요청) 오프닝 레슨 블록에는 아이콘 대신 오프닝 이름을 쓴다. 마름모는 가운데가 가장 넓고 위아래로 좁아지므로,
//  단어를 1~3줄로 나누는 모든 경우 중 각 줄이 그 높이의 마름모 폭 안에 들어가면서 글자가 가장 커지는 배치를 고른다(언어마다 이름 길이가 달라도 맞는다).
const emWidth = (str) => [...str].reduce((w, ch) => w + (/[\u1100-\u11FF\u3040-\u30FF\u3130-\u318F\u3400-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(ch) ? 1 : ch === " " ? 0.3 : /[\u0900-\u097F]/.test(ch) ? 0.62 : 0.56), 0);
function fitTileName(name, size) {
  const words = name.split(/\s+/).filter(Boolean), LH = 1.12, maxFs = size * 0.155;
  const splits = [];
  const rec = (i, cur) => { if (i === words.length) { splits.push(cur); return; } if (cur.length) rec(i + 1, [...cur.slice(0, -1), cur[cur.length - 1] + " " + words[i]]); if (cur.length < 3) rec(i + 1, [...cur, words[i]]); };
  rec(1, [words[0] || ""]);
  let best = { lines: [name], fs: 7 };
  for (const lines of splits) {
    let lo = 6, hi = maxFs;
    const fits = (fs) => lines.every((ln, k) => { const yc = (k - (lines.length - 1) / 2) * fs * LH, yEdge = Math.abs(yc) + fs * 0.55; return emWidth(ln) * fs <= (size - 2 * yEdge) * 0.88; });
    if (!fits(lo)) continue;
    for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
    if (lo > best.fs + 0.3 || (Math.abs(lo - best.fs) <= 0.3 && lines.length < best.lines.length)) best = { lines, fs: lo };
  }
  return best;
}
// (v0.7.5, 사용자 요청) 오프닝 레파토리 구간의 레슨 경로 배경 — 두 겹으로 그 오프닝을 상징한다.
//  ① 기보: 레슨 줄 뒤로 그 오프닝의 주요 수순(1.e4 e5 2.Nf3 …)이 큰 세리프 글씨로 은은하게 흐르고, 그 오프닝을 정하는 대표 수만 금색으로 빛난다.
//  ② 대표 기물: 블록 옆에 그 오프닝의 주인공 기물을 크게 흐린 실루엣으로 두고, 그 기물이 노리는 칸을 금색 점선과 칸 이름으로 표시한다.
//  수순은 레슨 데이터(line)에서 바로 만들므로 수순을 고치면 배경도 따라 바뀐다. 새 오프닝을 추가하면 OPENING_HERO에 넣을 것(check-lessons가 검사).
export const OPENING_HERO = {
  italian: { piece: "B", color: "w", sig: "Bc4", aim: "f7" },
  ruy: { piece: "B", color: "w", sig: "Bb5", aim: "c6" },
  scotch: { piece: "P", color: "w", sig: "d4", aim: "e5" },
  qgd: { piece: "P", color: "b", sig: "e6", aim: "d5" },
  london: { piece: "B", color: "w", sig: "Bf4", aim: "c7" },
  najdorf: { piece: "P", color: "b", sig: "a6", aim: "b5" },
  french: { piece: "P", color: "b", sig: "e6", aim: "d5" },
  caro: { piece: "P", color: "b", sig: "c6", aim: "d5" },
  scandi: { piece: "P", color: "b", sig: "d5", aim: "e4" },
  slav: { piece: "P", color: "b", sig: "c6", aim: "d5" },
  kid: { piece: "B", color: "b", sig: "Bg7", aim: "a1" },
  nimzo: { piece: "B", color: "b", sig: "Bb4", aim: "c3" },
  grunfeld: { piece: "P", color: "b", sig: "d5", aim: "d4" },
  // (v0.7.7) 새 오프닝 레슨
  berlin: { piece: "N", color: "b", sig: "Nf6", aim: "e4" },
  twoKnights: { piece: "N", color: "b", sig: "Nf6", aim: "e4" },
  petrov: { piece: "N", color: "b", sig: "Nf6", aim: "e4" },
  philidor: { piece: "P", color: "b", sig: "d6", aim: "e5" },
  kingsGambit: { piece: "P", color: "w", sig: "f4", aim: "e5" },
  vienna: { piece: "N", color: "w", sig: "Nc3", aim: "d5" },
  dragon: { piece: "P", color: "b", sig: "g6", aim: "g7" },
  scheveningen: { piece: "P", color: "b", sig: "e6", aim: "d5" },
  sveshnikov: { piece: "P", color: "b", sig: "e5", aim: "d4" },
  alapin: { piece: "P", color: "w", sig: "c3", aim: "d4" },
  closedSicilian: { piece: "B", color: "w", sig: "Bg2", aim: "b7" },
  pirc: { piece: "B", color: "b", sig: "Bg7", aim: "d4" },
  alekhine: { piece: "N", color: "b", sig: "Nf6", aim: "e4" },
  qga: { piece: "P", color: "b", sig: "dxc4", aim: "c4" },
  semiSlav: { piece: "P", color: "b", sig: "e6", aim: "d5" },
  qid: { piece: "P", color: "b", sig: "b6", aim: "b7" },
  catalan: { piece: "B", color: "w", sig: "Bg2", aim: "b7" },
  benko: { piece: "P", color: "b", sig: "b5", aim: "c4" },
  dutch: { piece: "P", color: "b", sig: "f5", aim: "e4" },
  english: { piece: "P", color: "w", sig: "c4", aim: "d5" },
  reti: { piece: "N", color: "w", sig: "Nf3", aim: "d4" },
};
const GOLD = "#E2B45A";
const BAND_FADE_X = "linear-gradient(90deg, transparent 0%, #000 12%, rgba(0,0,0,.45) 36%, rgba(0,0,0,.45) 64%, #000 88%, transparent 100%)";
const BAND_FADE_Y = "linear-gradient(180deg, transparent 0%, #000 30%, #000 70%, transparent 100%)";
/** 수순 → [{ text: "1.e4", sig }] (흑 수 앞에는 번호를 쓰지 않는 기보 표기). 대표 수는 그 진영의 첫 sig 수. */
function pgnTokens(line, hero) {
  const sans = String(line || "").split(" ").filter(Boolean); let hit = false;
  return sans.map((san, i) => {
    const mine = hero && !hit && san.replace(/[+#]/g, "") === hero.sig && (i % 2 === 0 ? "w" : "b") === hero.color;
    if (mine) hit = true;
    return { text: (i % 2 === 0 ? (i / 2 + 1) + "." : "") + san, sig: mine };
  });
}
function OpeningBand({ lesson, top, height, side, reach, narrow, dim }) {
  const hero = OPENING_HERO[lesson.motif];
  const toks = useMemo(() => pgnTokens(lesson.line, hero), [lesson.line, hero]);
  if (!hero) return null;
  const fs = Math.round(height * (narrow ? 0.3 : 0.34)), pieceH = Math.round(height * (narrow ? 1.25 : 1.6));
  const shift = (lesson.index % 3) * -fs * 2.2;   // 줄마다 기보 시작 위치를 엇갈려 흐르는 느낌
  const run = (k) => toks.map((tk, i) => <span key={k + i} style={{ marginRight: fs * 0.55, color: tk.sig ? GOLD : "rgba(234,216,182,.16)", textShadow: tk.sig ? "0 0 " + fs * 0.6 + "px rgba(226,180,90,.55)" : "none", fontWeight: tk.sig ? 700 : 400 }}>{tk.text}</span>);
  const out = side === "left" ? -1 : 1;   // 기물이 놓이는 쪽(경로 바깥 방향)
  const px = reach + pieceH * 0.28;       // 경로 중심에서 기물 중심까지
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top, height, pointerEvents: "none" }}>
      {/* ① 흐르는 기보 */}
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", WebkitMaskImage: BAND_FADE_Y, maskImage: BAND_FADE_Y, opacity: dim ? 0.45 : 1 }}>
        <div style={{ position: "absolute", inset: 0, WebkitMaskImage: BAND_FADE_X, maskImage: BAND_FADE_X, display: "flex", alignItems: "center", whiteSpace: "nowrap",
          fontFamily: "Georgia,'Noto Serif KR',serif", fontStyle: "italic", fontSize: fs, letterSpacing: ".01em", transform: "translateX(" + shift + "px)" }}>
          <span>{run("a")}{run("b")}{run("c")}{run("d")}</span>
        </div>
      </div>
      {/* ② 대표 기물 실루엣 + 노리는 칸 */}
      <div style={{ position: "absolute", top: "50%", left: "50%", width: 0, height: 0, marginLeft: out * px, opacity: dim ? 0.35 : 1 }}>
        <span style={{ position: "absolute", left: -pieceH * 0.75, top: -pieceH * 0.75, width: pieceH * 1.5, height: pieceH * 1.5, borderRadius: "50%", background: "radial-gradient(circle, rgba(226,180,90,.16), transparent 62%)" }} />
        <img src={pieceImg("classic", hero.piece, "w")} alt="" draggable={false} style={{ position: "absolute", left: -pieceH * 0.5, top: -pieceH * 0.56, width: pieceH, height: pieceH, objectFit: "contain",
          filter: "brightness(0) invert(.9) sepia(.5) drop-shadow(0 0 10px rgba(226,180,90,.35))", opacity: 0.16 }} />
        {/* 노리는 칸: 기물 머리 위에서 경로 바깥쪽으로 짧게 뻗는 금색 보석 점선 + 마름모 + 칸 이름(좁은 화면에서도 판 밖으로 나가지 않게 짧게) */}
        <svg width="1" height="1" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          {(() => { const y0 = -pieceH * 0.36, x1 = out * pieceH * (narrow ? 0.16 : 0.34), y1 = -pieceH * (narrow ? 0.66 : 0.62);
            return <g>{[0.22, 0.44, 0.66].map((k) => <FacetDiamond key={k} cx={x1 * k} cy={y0 + (y1 - y0) * k} r={1.7} gem={false} />)}
              <FacetDiamond cx={x1} cy={y1} r={5} />
              <text x={x1 - out * 8} y={y1 + 4.5} textAnchor={out > 0 ? "end" : "start"} fill={GOLD} fontFamily="Georgia,serif" fontStyle="italic" fontWeight="700" fontSize={narrow ? 12 : 14} opacity=".95">{hero.aim}</text></g>; })()}
        </svg>
      </div>
    </div>
  );
}

function TileName({ name, size, locked, edge }) {
  const { lines, fs } = useMemo(() => fitTileName(name, size), [name, size]);
  return (
    <span style={{ display: "flex", flexDirection: "column", alignItems: "center", fontFamily: SITE_FONT, fontWeight: 900, fontSize: fs, lineHeight: 1.12, letterSpacing: "-.03em", textAlign: "center", whiteSpace: "nowrap",
      color: locked ? "rgba(255,255,255,.4)" : "#FFFFFF", textShadow: locked ? "none" : "0 1px 0 " + edge + ", 0 2px 5px rgba(0,0,0,.35)" }}>
      {locked && <Lock size={Math.max(9, fs * 0.9)} color="rgba(255,255,255,.38)" style={{ marginBottom: 2 }} />}
      {lines.map((ln, i) => <span key={i}>{ln}</span>)}
    </span>
  );
}

function LessonTile({ lesson, status, stage, size, onOpen, flashLock }) {
  const th = stageTheme(stage);
  const cur = status === "current", done = status === "done", locked = status === "locked";
  const side = size / Math.SQRT2;
  const face = locked ? "rgba(255,255,255,.05)" : "linear-gradient(155deg, " + th.hi + " 0%, " + th.c + " 48%, " + th.lo + " 100%)";
  return (
    <motion.button type="button" onClick={() => onOpen(lesson)} title={lesson.title()} aria-label={lesson.title() + (locked ? ", " + t("잠김") : done ? ", " + t("완료") : "")} className={"lesson-tile" + (locked ? " is-locked" : "")}
      animate={flashLock ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }} transition={{ duration: 0.36 }}
      style={{ position: "relative", width: size, height: size, padding: 0, border: "none", background: "transparent", cursor: "pointer" }}>
      {cur && <>
        <span aria-hidden="true" className="lesson-halo" style={{ "--c": alpha(th.hi, 0.55), position: "absolute", left: "50%", top: "50%", width: side, height: side, marginLeft: -side / 2, marginTop: -side / 2, borderRadius: "24%", transform: "rotate(45deg)" }} />
        <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: side * 1.9, height: side * 1.9, marginLeft: -side * 0.95, marginTop: -side * 0.95, borderRadius: "50%", background: "radial-gradient(circle, " + alpha(th.c, 0.45) + ", transparent 65%)", pointerEvents: "none" }} />
      </>}
      {/* 두께(아래 모서리) */}
      {!locked && <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: side, height: side, marginLeft: -side / 2, marginTop: -side / 2 + 7, borderRadius: "24%", transform: "rotate(45deg)", background: th.edge, boxShadow: "0 10px 18px -6px rgba(0,0,0,.6)" }} />}
      {/* 윗면 */}
      <span className="lesson-face" aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: side, height: side, marginLeft: -side / 2, marginTop: -side / 2, borderRadius: "24%", transform: "rotate(45deg)", background: face,
        boxShadow: locked ? "inset 0 0 0 1.5px rgba(255,255,255,.12)" : "inset 0 2px 0 rgba(255,255,255,.45), inset 0 -2px 0 rgba(0,0,0,.18)" }} />
      <span style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%" }}>
        {lesson.motif ? <TileName name={lesson.title()} size={size} locked={locked} edge={th.edge} />
          : locked ? <Lock size={size * 0.2} color="rgba(255,255,255,.42)" /> : <LessonIcon lesson={lesson} icon={lesson.icon} size={size * 0.52} th={th} />}
      </span>
      {/* (v0.7.8, 사용자 요청) 완료 체크는 마름모 위쪽 꼭짓점에 — 높이는 그대로 두고 가로만 가운데로 */}
      {done && <span aria-hidden="true" style={{ position: "absolute", zIndex: 2, left: "50%", marginLeft: -10, top: size * 0.06, width: 20, height: 20, borderRadius: "50%", background: PAPER, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 4px rgba(0,0,0,.4)" }}><Check size={12} strokeWidth={3.4} color={th.lo} /></span>}
      {cur && (
        <span aria-hidden="true" style={{ position: "absolute", zIndex: 3, left: "50%", bottom: "100%", transform: "translate(-50%, 2px)", display: "flex", flexDirection: "column", alignItems: "center", pointerEvents: "none" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 11px 6px 9px", borderRadius: 10, background: PAPER, color: INK, fontFamily: SITE_FONT, whiteSpace: "nowrap", boxShadow: "0 6px 14px rgba(0,0,0,.45)" }}>
            <Play size={11} fill={th.lo} color={th.lo} />
            <span style={{ fontSize: 12.5, fontWeight: 900 }}>{lesson.title()}</span>
          </span>
          <span style={{ width: 10, height: 10, marginTop: -5, background: PAPER, transform: "rotate(45deg)" }} />
        </span>
      )}
    </motion.button>
  );
}

/** (v0.8.1, 사용자 요청) 오프닝 서브 트리의 갈래 칩 — 하위 오프닝 레슨. side: 부모에서 뻗는 방향(1 오른쪽, -1 왼쪽). */
function SubChip({ lesson, status, stage, side, width, height, onOpen, flashLock }) {
  const th = stageTheme(stage), locked = status === "locked", done = status === "done";
  const name = lesson.title();
  return (
    <motion.button type="button" onClick={() => onOpen(lesson)} title={locked ? t("주요 레슨을 끝내면 열립니다") : name} aria-label={name + (locked ? ", " + t("잠김") : done ? ", " + t("완료") : "")}
      className="press lesson-sub" animate={flashLock ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }} transition={{ duration: 0.34 }}
      style={{ position: "absolute", top: 0, [side > 0 ? "left" : "right"]: 0, maxWidth: width, height, display: "inline-flex", alignItems: "center", gap: 6, padding: "0 10px 0 8px", boxSizing: "border-box", borderRadius: 9, cursor: "pointer",
        flexDirection: side > 0 ? "row" : "row-reverse", fontFamily: SITE_FONT, fontSize: height <= 26 ? 11 : 12, fontWeight: 800, letterSpacing: "-.01em", whiteSpace: "nowrap",
        color: locked ? "rgba(255,246,226,.42)" : "#FFF6E2", background: locked ? alpha(th.bg, 0.94) : done ? "linear-gradient(160deg, " + alpha(th.c, 0.55) + ", " + alpha(th.lo, 0.7) + ")" : alpha(th.bg2, 0.88),
        border: "1px solid " + (locked ? "rgba(255,255,255,.1)" : alpha(th.hi, done ? 0.6 : 0.38)), boxShadow: locked ? "none" : "0 4px 10px -4px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.12)" }}>
      <span aria-hidden="true" style={{ flexShrink: 0, display: "inline-flex" }}>
        {locked ? <Lock size={11} color="rgba(255,255,255,.4)" />
          : done ? <Check size={12} strokeWidth={3.4} color={th.hi} />
            : <svg width="12" height="12" viewBox="0 0 12 12"><FacetDiamond cx={6} cy={6} r={5} /></svg>}
      </span>
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
    </motion.button>
  );
}

function ChapterMark({ stage, done, total }) {
  const th = stageTheme(stage);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, width: "100%", padding: "0 18px", boxSizing: "border-box" }}>
      <span aria-hidden="true" style={{ flex: 1, height: 1, background: "linear-gradient(90deg, transparent, " + alpha(th.hi, 0.5) + ")" }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minWidth: 0 }}>
        <GradeBadge stage={stage} size={44} glow />
        <span style={{ fontFamily: SITE_FONT, fontSize: 11, fontWeight: 800, color: alpha(th.hi, 0.85), letterSpacing: ".04em" }}>{t("{0}단계", stageNo(stage.id))}</span>
        <span style={{ fontFamily: SITE_FONT, fontSize: 18, fontWeight: 900, letterSpacing: "-.02em", color: "#FFF6E2", lineHeight: 1.1, textAlign: "center" }}>{stage.title()}</span>
        <span style={{ fontFamily: SITE_FONT, fontSize: 11.5, fontWeight: 600, color: "rgba(255,246,226,.6)", textAlign: "center" }}>{stage.desc()} <b style={{ color: th.hi, fontVariantNumeric: "tabular-nums" }}>{done}/{total}</b></span>
      </div>
      <span aria-hidden="true" style={{ flex: 1, height: 1, background: "linear-gradient(90deg, " + alpha(th.hi, 0.5) + ", transparent)" }} />
    </div>
  );
}

/** 도감 탭의 레슨 경로. height: 이 판의 높이(CSS 값). coins: 로그인해 코인을 받을 수 있는지. */
/** (v0.7.8, 사용자 요청) 친구 진척도 — 친구들의 프로필 사진을 그 친구가 지금 할 레슨 칸 옆에 띄운다.
 *  (v0.8.5, 사용자 요청) 알약 하나에 사진 최대 3개 + 오른쪽 +N(components/friendPill.jsx, 메인 퍼즐 경로와 같은 부품). 설정 탭 소셜 카드에서 끌 수 있다.
 *  friends: [{ id, username, photo, nextId }] (learn.jsx useFriendLessons — 친구 공개 프로필의 lessonsDone으로 계산). */

/** (v0.8.8) 단계·장 목록을 열면 지금 보고 있는 단계가 가운데 오게 — 1단계가 맨 아래라 그냥 열면 마지막 단계부터 보인다. 메인 퍼즐(puzzlePath.jsx)도 쓴다. */
export const listToHere = (el) => { const h = el && el.querySelector("[data-here]"); if (h) el.scrollTop = h.offsetTop - el.offsetTop - (el.clientHeight - h.offsetHeight) / 2; };
// unlockAll: 개발자 모드 — 순서와 상관없이 모든 레슨을 연다(v0.8.8, 사용자 요청)
export function LessonPath({ lessonState, onComplete, height, coins, friends = [], unlockAll = false, onOpenStudyPuzzle, solvedIds, place = null }) {
  const statusOf = (id) => lessonStatus(lessonState, id, unlockAll);
  const lessons = allLessons();
  const narrow = useNarrow(640);
  const D = narrow ? 84 : 96;                    // 타일 크기
  const DX = D * 0.62, ROW = D * 0.9, CH = 170;   // (v0.7.8, 사용자 요청) 레슨 줄 간격을 넓혀 블록 영역을 세로로 길게  // 지그재그 가로 폭 · 레슨 줄 높이 · 장 제목 높이
  const TOP = narrow ? 128 : 132, BOTTOM = narrow ? 168 : 120;
  // 위에서 아래로의 배치(맨 아래가 첫 레슨): 단계마다 [그 단계의 레슨(마지막→처음)], 그 아래 장 제목
  const layout = useMemo(() => {
    const items = []; let y = TOP;
    for (const st of [...STAGES].reverse()) {
      const ls = lessons.filter((l) => l.stage === st.id).reverse();
      for (const l of ls) {
        const x = PAT[l.index % PAT.length] * DX;
        // (v0.8.1, 사용자 요청) 오프닝 서브 트리: 갈래 칩은 경로 안쪽으로 뻗고, 문양 띠의 기물 실루엣은 그 반대쪽에 둔다
        const subSide = l.motif ? (x > 0 ? -1 : x < 0 ? 1 : (l.index % 8 < 4 ? 1 : -1)) : 0;
        items.push({ kind: "lesson", lesson: l, stage: st, x, y: y + ROW / 2, subSide }); y += ROW;
      }
      items.push({ kind: "stage", stage: st, y: y + 14 }); y += CH;
    }
    return { items, height: y + BOTTOM };
  }, [lessons, DX, ROW, TOP, BOTTOM]);
  const scRef = useRef(null), tileRefs = useRef({});
  const subsBy = useMemo(() => { const m = {}; for (const s of allSubLessons()) (m[s.branchOf] = m[s.branchOf] || []).push(s); return m; }, []);
  const [pw, setPw] = useState(360);   // 경로 폭 — 갈래 칩이 판 밖으로 나가지 않게
  useLayoutEffect(() => {
    const el = scRef.current; if (!el) return undefined;
    const up = () => setPw(el.clientWidth || 360); up();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(up); ro.observe(el); return () => ro.disconnect();
  }, []);
  const CHIP_H = narrow ? 26 : 28, CHIP_GAP = narrow ? 4 : 6;
  const chipX0 = (it) => it.x + it.subSide * (D * 0.5 + (narrow ? 8 : 14));   // 칩의 안쪽 끝(부모 타일 쪽)
  const chipW = (it) => Math.max(72, Math.min(narrow ? 150 : 176, (it.subSide > 0 ? pw / 2 - chipX0(it) : pw / 2 + chipX0(it)) - 10));
  const nxt = nextLesson(lessonState);
  // (v0.9.0) place: 추가 학습 퍼즐을 풀고 돌아온 때의 자리(lib/learnPlace.js) — 레슨 완료 화면에서 떠났으면 그 완료 화면을 다시 연다
  const [open, setOpen] = useState(() => (place && place.lesson ? lessonById(place.lesson) : null)), [backAt, setBackAt] = useState(() => (place && place.lesson) || null);
  const [lockFlash, setLockFlash] = useState(null);
  const [viewStage, setViewStage] = useState(nxt ? nxt.stage : STAGES[STAGES.length - 1].id);
  const [listOpen, setListOpen] = useState(false);
  const [curDir, setCurDir] = useState(0);
  const [coachOpen, setCoachOpen] = useState(false);   // (v0.7.8, 사용자 요청) 코치를 눌러야만 말풍선이 열린다
  useEffect(() => { if (!coachOpen) return undefined; const id = setTimeout(() => setCoachOpen(false), 6000); return () => clearTimeout(id); }, [coachOpen]);
  const vStage = stageOf(viewStage), vth = stageTheme(vStage);

  const scrollToLesson = useCallback((id, smooth = true) => {
    const sc = scRef.current, el = tileRefs.current[id]; if (!sc || !el) return;
    sc.scrollTo({ top: topIn(sc, el) - sc.clientHeight / 2 + D / 2 + 10, behavior: smooth ? "smooth" : "auto" });
  }, [D]);
  // 지금 할 레슨이 바뀌면(처음 열 때 · 진행 기록을 늦게 불러왔을 때 · 레슨을 끝냈을 때) 그 칸으로 스크롤한다
  const nxtId = nxt ? nxt.id : null;
  useLayoutEffect(() => { if (nxtId) scrollToLesson(nxtId, false); }, [nxtId, scrollToLesson]);
  useLayoutEffect(() => { const sc = scRef.current; if (place && place.path != null && sc) sc.scrollTop = place.path; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const sc = scRef.current; if (!sc) return;
    const mid = sc.scrollTop + sc.clientHeight * 0.55;
    let best = null, bd = Infinity;
    for (const it of layout.items) if (it.kind === "lesson") { const d = Math.abs(it.y - mid); if (d < bd) { bd = d; best = it.stage.id; } }
    if (best && best !== viewStage) setViewStage(best);
    if (nxt) { const it = layout.items.find((x) => x.lesson && x.lesson.id === nxt.id); if (it) { const y = it.y - sc.scrollTop; setCurDir(y < TOP - 20 ? -1 : y > sc.clientHeight - BOTTOM + 10 ? 1 : 0); } }
  };
  useEffect(() => { onScroll(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [layout]);

  const openLesson = (l) => {
    if (statusOf(l.id) === "locked") { setLockFlash(l.id); setTimeout(() => setLockFlash(null), 420); return; }
    setCoachOpen(false); setOpen(l);
  };
  const doneN = lessons.filter((l) => isLessonDone(lessonState, l.id)).length;
  // (v0.7.8, 사용자 요청) 말풍선 문구는 "<다음 레슨명>에 대해 배워보세요!" 하나로 통일
  const coach = nxt ? t("{0}에 대해 배워보세요!", nxt.title()) : t("모든 레슨을 끝냈습니다. 원하는 레슨을 다시 복습해 보세요.");
  // 친구들: 지금 할 레슨 id별로 묶는다(다 끝낸 친구는 마지막 레슨에)
  const showFriends = useFriendProgressPref();   // (v0.8.5) 설정 탭 소셜 카드의 "친구 프로필 표시"
  const friendsAt = useMemo(() => {
    const m = {}; const last = lessons[lessons.length - 1];
    for (const f of friends || []) { const k = f.nextId || (last && last.id); if (!k) continue; (m[k] = m[k] || []).push(f); }
    return m;
  }, [friends, lessons]);
  const vLs = lessonsOfStage(viewStage), vDone = vLs.filter((l) => isLessonDone(lessonState, l.id)).length;
  // 경로 선: 레슨 순서대로 이웃한 두 칸을 잇는다(끝낸 레슨까지는 등급 색 실선, 그 뒤는 옅은 점선)
  const pts = layout.items.filter((x) => x.kind === "lesson").sort((a, b) => a.lesson.index - b.lesson.index);
  const SW = DX * 2 + D * 2;
  // 단계가 바뀌는 구간은 잇지 않는다 — 그 사이의 장 제목(배지·이름·설명)을 선이 가로질러 글자를 가리기 때문(BUG-155). 장 배지가 두 단계를 잇는 역할을 한다.
  const segs = pts.slice(1).map((p, i) => { const a = pts[i]; return { a, b: p, lit: isLessonDone(lessonState, a.lesson.id) }; }).filter((s) => s.a.stage.id === s.b.stage.id);
  // 기물 실루엣: 단계마다 두 개, 그 단계 구간 양옆에
  const ghosts = [];
  for (const st of STAGES) {
    const ys = layout.items.filter((x) => x.kind === "lesson" && x.stage.id === st.id).map((x) => x.y);
    if (!ys.length || lessonsOfStage(st.id).some((l) => l.motif)) continue;   // 오프닝 문양 띠가 있는 단계는 기물 실루엣을 두지 않는다(이름표·문양과 겹침)
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    ghosts.push({ key: st.id + "a", src: pieceImg("classic", st.deco[0]), y: y0 + (y1 - y0) * 0.25, side: -1 }, { key: st.id + "b", src: pieceImg("classic", st.deco[1]), y: y0 + (y1 - y0) * 0.78, side: 1 });
  }

  return (
    <div className="lesson-path" style={{ position: "relative", height, minHeight: 360, borderRadius: 18, overflow: "hidden", isolation: "isolate", fontFamily: SITE_FONT, border: "1px solid " + alpha(vth.hi, 0.18), transition: "border-color .6s", background: "#0B0704" }}>
      <style>{`
        @keyframes lessonHalo{0%{opacity:.85;transform:rotate(45deg) scale(1)}100%{opacity:0;transform:rotate(45deg) scale(1.55)}}
        .lesson-halo{border:2px solid var(--c);animation:lessonHalo 1.8s ease-out infinite}
        .lesson-tile .lesson-face{transition:transform .18s, filter .18s}
        .lesson-tile:not(.is-locked):hover .lesson-face{filter:brightness(1.08)}
        .lesson-tile:focus-visible{outline:2px solid #FFF6E2;outline-offset:4px;border-radius:14px}
        .lesson-scroll{scrollbar-width:none}.lesson-scroll::-webkit-scrollbar{display:none}
        .lesson-glass{backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
      `}</style>
      {/* 배경: 단계마다 한 장씩 겹쳐 두고 보이는 단계만 드러낸다(부드럽게 바뀜) */}
      {STAGES.map((s) => { const th = stageTheme(s); return <div key={s.id} aria-hidden="true" style={{ position: "absolute", inset: 0, opacity: s.id === viewStage ? 1 : 0, transition: "opacity .7s", background: "radial-gradient(120% 70% at 50% 40%, " + th.bg2 + " 0%, " + th.bg + " 62%, #0B0704 100%)" }} />; })}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, ...CHECKER }} />
      {/* 경로 */}
      <div ref={scRef} onScroll={onScroll} className="lesson-scroll" data-lesson-scroll="" style={{ position: "absolute", inset: 0, overflowY: "auto", overflowX: "hidden" }}>
        <div style={{ position: "relative", height: layout.height }}>
          {/* (v0.7.5, 사용자 요청) 오프닝 레파토리 구간 배경: 레슨 줄마다 그 오프닝을 상징하는 문양 띠와 이름 */}
          {layout.items.filter((it) => it.kind === "lesson" && it.lesson.motif).map((it) => (
            <OpeningBand key={"band" + it.lesson.id} lesson={it.lesson} top={it.y - ROW / 2} height={ROW} side={it.subSide > 0 ? "left" : "right"} reach={DX + D * 0.5 + (narrow ? 4 : 18)} narrow={narrow}
              dim={statusOf(it.lesson.id) === "locked"} />
          ))}
          {ghosts.map((g) => <img key={g.key} src={g.src} alt="" aria-hidden="true" draggable={false} loading="lazy" style={{ position: "absolute", left: "50%", top: g.y - D * 0.9, marginLeft: g.side * (DX + D * (narrow ? 0.95 : 1.6)) - D * 0.6, width: D * 1.2, height: D * 1.8, objectFit: "contain", filter: "brightness(0) invert(1)", opacity: 0.06, pointerEvents: "none" }} />)}
          <svg aria-hidden="true" width={SW} height={layout.height} style={{ position: "absolute", left: "50%", top: 0, marginLeft: -SW / 2, pointerEvents: "none" }}>
            {segs.map((s, i) => {
              const th = stageTheme(s.b.stage);
              return <line key={i} x1={SW / 2 + s.a.x} y1={s.a.y} x2={SW / 2 + s.b.x} y2={s.b.y} stroke={s.lit ? th.hi : "rgba(255,255,255,.16)"} strokeWidth={s.lit ? 5 : 3} strokeLinecap="round" strokeDasharray={s.lit ? undefined : "1 10"} opacity={s.lit ? 0.8 : 1} />;
            })}
            {/* (v0.8.1) 서브 트리 가지: 부모 타일 옆 꼭짓점에서 갈래 칩 두 개로 갈라지는 곡선 */}
            {layout.items.filter((it) => it.kind === "lesson" && subsBy[it.lesson.id]).map((it) => {
              const th = stageTheme(it.stage), lit = isLessonDone(lessonState, it.lesson.id), x1 = SW / 2 + it.x + it.subSide * D * 0.4, x2 = SW / 2 + chipX0(it);
              return subsBy[it.lesson.id].map((sl, j, arr) => { const y2 = it.y + (j - (arr.length - 1) / 2) * (CHIP_H + CHIP_GAP), xm = (x1 + x2) / 2;
                return <path key={sl.id} d={"M" + x1 + " " + it.y + " C" + xm + " " + it.y + " " + xm + " " + y2 + " " + x2 + " " + y2} fill="none" stroke={lit ? alpha(th.hi, 0.75) : "rgba(255,255,255,.16)"} strokeWidth={lit ? 2.4 : 1.6} strokeLinecap="round" strokeDasharray={lit ? undefined : "3 5"} />; });
            })}
          </svg>
          {/* (v0.8.1, 사용자 요청) 오프닝 서브 트리 — 하위 오프닝 레슨 칩. 부모 레슨을 끝내면 열리고, 하지 않아도 다음 레슨은 열린다. */}
          {layout.items.filter((it) => it.kind === "lesson" && subsBy[it.lesson.id]).map((it) => subsBy[it.lesson.id].map((sl, j, arr) => (
            <div key={sl.id} style={{ position: "absolute", left: "50%", marginLeft: chipX0(it), top: it.y + (j - (arr.length - 1) / 2) * (CHIP_H + CHIP_GAP) - CHIP_H / 2, width: 0, height: CHIP_H, zIndex: 1 }}>
              <SubChip lesson={sl} status={statusOf(sl.id)} stage={it.stage} side={it.subSide} width={chipW(it)} height={CHIP_H} onOpen={openLesson} flashLock={lockFlash === sl.id} />
            </div>
          )))}
          {layout.items.map((it) => {
            if (it.kind === "stage") {
              const sl = lessonsOfStage(it.stage.id);
              return <div key={"st" + it.stage.id} style={{ position: "absolute", left: 0, right: 0, top: it.y }}><ChapterMark stage={it.stage} done={sl.filter((l) => isLessonDone(lessonState, l.id)).length} total={sl.length} /></div>;
            }
            return (
              <div key={it.lesson.id} ref={(el) => { tileRefs.current[it.lesson.id] = el; }} style={{ position: "absolute", left: "50%", top: it.y - D / 2, marginLeft: it.x - D / 2, width: D, height: D, zIndex: statusOf(it.lesson.id) === "current" ? 2 : 1 }}>
                <LessonTile lesson={it.lesson} status={statusOf(it.lesson.id)} stage={it.stage} size={D} onOpen={openLesson} flashLock={lockFlash === it.lesson.id} />
                {showFriends && friendsAt[it.lesson.id] && (() => { const sd = it.subSide ? -it.subSide : it.x > 0 ? -1 : 1, A = narrow ? 24 : 28;   // 경로 바깥이 아니라 안쪽(가운데) 쪽 빈자리에
                  return <div style={{ position: "absolute", top: D / 2 - (A + 8) / 2, [sd > 0 ? "left" : "right"]: D * 0.9, zIndex: 3 }}><FriendPill list={friendsAt[it.lesson.id]} size={A} title={(n) => t("{0}님이 학습 중", n)} /></div>; })()}
              </div>
            );
          })}
        </div>
      </div>
      {/* 위: 코치 — (v0.7.8, 사용자 요청) 코치를 눌러야 말풍선이 열린다 */}
      <div style={{ position: "absolute", left: 10, right: 10, top: 10, zIndex: 3, display: "flex", alignItems: "flex-start", gap: 10, pointerEvents: "none" }}>
        <button type="button" onClick={() => setCoachOpen((v) => !v)} aria-label={t("코치")} aria-expanded={coachOpen} className="press lesson-glass"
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
        <span className="lesson-glass" style={{ pointerEvents: "auto", padding: 4, borderRadius: 999, background: alpha(vth.bg, 0.62), border: "1px solid rgba(255,255,255,.08)" }}><ProgressRing done={doneN} total={lessons.length} color={vth.hi} size={narrow ? 42 : 48} /></span>
      </div>
      {/* 아래: 단계 정보 + 다음 레슨 */}
      <div className="lesson-glass" style={{ position: "absolute", left: 10, right: 10, bottom: 10, zIndex: 3, padding: 10, borderRadius: 16, background: alpha(vth.bg, 0.7), border: "1px solid rgba(255,255,255,.08)", boxShadow: "0 -6px 24px -12px rgba(0,0,0,.7)",
        display: "flex", flexDirection: narrow ? "column" : "row", alignItems: narrow ? "stretch" : "center", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
          <button type="button" onClick={() => setListOpen(true)} aria-label={t("단계 목록")} className="press"
            style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 12, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "#FFF6E2", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><List size={19} /></button>
          <GradeBadge stage={vStage} size={34} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={viewStage} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: vth.hi }}>{t("{0}단계", stageNo(viewStage))}</div>
                <div style={{ fontSize: narrow ? 16 : 17, fontWeight: 900, color: "#FFF6E2", letterSpacing: "-.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{vStage.title()}</div>
              </motion.div>
            </AnimatePresence>
            <div aria-hidden="true" style={{ marginTop: 5, height: 4, borderRadius: 2, background: "rgba(255,255,255,.1)", overflow: "hidden" }}>
              <div style={{ width: (100 * vDone) / Math.max(1, vLs.length) + "%", height: "100%", background: vth.hi, transition: "width .5s, background .6s" }} />
            </div>
          </div>
          {nxt && curDir !== 0 && (
            <button type="button" onClick={() => scrollToLesson(nxt.id)} aria-label={t("지금 할 레슨으로 이동")} className="press"
              style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 12, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "#FFF6E2", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
              {curDir < 0 ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
            </button>
          )}
        </div>
        <CtaButton theme={nxt ? stageTheme(stageOf(nxt.stage)) : vth} onClick={() => openLesson(nxt || lessons[0])} wide={narrow}>{nxt ? t("다음 레슨") : t("처음부터 복습")}</CtaButton>
      </div>
      {/* 단계 목록 */}
      <AnimatePresence>
        {listOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setListOpen(false)}
            style={{ position: "absolute", inset: 0, zIndex: 5, background: "rgba(8,5,3,.6)", display: "flex", alignItems: "flex-end", padding: 10 }}>
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ duration: 0.22 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("단계 목록")} className="lesson-glass"
              ref={listToHere} style={{ width: "100%", maxHeight: "86%", overflowY: "auto", padding: 8, borderRadius: 18, background: "rgba(22,15,10,.88)", border: "1px solid rgba(255,255,255,.08)", display: "flex", flexDirection: "column", gap: 6 }}>
              {/* (v0.8.8, 사용자 요청) 경로와 같은 방향 — 1단계가 맨 아래 */}
              {[...STAGES].reverse().map((s) => {
                const th = stageTheme(s), sl = lessonsOfStage(s.id), sd = sl.filter((l) => isLessonDone(lessonState, l.id)).length;
                return (
                  <button key={s.id} type="button" data-here={s.id === viewStage || undefined} className="press" onClick={() => { setListOpen(false); scrollToLesson((sl.find((l) => !isLessonDone(lessonState, l.id)) || sl[0]).id); }}
                    style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 14, border: "1px solid " + alpha(th.hi, 0.18), cursor: "pointer", textAlign: "left", background: "linear-gradient(100deg, " + th.bg2 + ", " + th.bg + ")" }}>
                    <GradeBadge stage={s} size={36} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 11, fontWeight: 800, color: th.hi }}>{t("{0}단계", stageNo(s.id))}</span>
                      <span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 15, fontWeight: 900, color: "#FFF6E2" }}>{s.title()}</span>
                      <span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 11.5, fontWeight: 600, color: "rgba(255,246,226,.6)" }}>{s.desc()}</span>
                    </span>
                    <ProgressRing done={sd} total={sl.length} color={th.hi} size={40} />
                  </button>
                );
              })}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {open && <LessonPlayer key={open.id} onOpenStudyPuzzle={onOpenStudyPuzzle} solvedIds={solvedIds} startDone={backAt === open.id} lesson={open} lessonState={lessonState} coins={coins} onClose={() => { setBackAt(null); setOpen(null); }} onComplete={onComplete}
        onNext={(l) => { setBackAt(null); setOpen(null); setTimeout(() => { setOpen(l); scrollToLesson(l.id, false); }, 60); }} />}
    </div>
  );
}

/** 등급 색 입체 버튼(아래 모서리 두께). (v0.8.5) 퍼즐 허브 메인 퍼즐 경로도 같이 쓴다. */
export function CtaButton({ theme, onClick, disabled, children, wide, minWidth = 168 }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="press"
      style={{ flexShrink: 0, width: wide ? "100%" : undefined, minWidth: wide ? undefined : minWidth, height: 46, padding: "0 22px", borderRadius: 13, border: "none", cursor: disabled ? "default" : "pointer",
        fontFamily: SITE_FONT, fontSize: 15, fontWeight: 900, letterSpacing: "-.01em", transition: "background .25s, box-shadow .25s, color .25s",
        color: disabled ? "rgba(255,246,226,.38)" : "#FFFFFF", textShadow: disabled ? "none" : "0 1px 1px rgba(0,0,0,.35)",
        background: disabled ? "rgba(255,255,255,.08)" : "linear-gradient(180deg, " + theme.hi + " -40%, " + theme.c + " 70%)",
        boxShadow: disabled ? "none" : "inset 0 1px 0 rgba(255,255,255,.35), 0 4px 0 " + theme.edge + ", 0 10px 18px -8px " + alpha(theme.c, 0.7) }}>{children}</button>
  );
}

/* ── (v0.7.9) 두 코치의 대화 ── */
// 말하는 코치: 스텝에 who가 있으면 그대로, 없으면 보드 없는 설명 구간 안에서 MILKU → KOKOA 번갈아(구간 첫 말은 MILKU).
export function speakerOf(steps, k) {
  let a = k; while (a > 0 && steps[a - 1].kind === "read" && !steps[a - 1].fen) a--;
  let who = "milku";
  for (let i = a; i <= k; i++) who = steps[i].who || (i === a ? "milku" : who === "milku" ? "kokoa" : "milku");
  return who;
}
// 표정: 질문은 생각, 주의·실수 이야기는 놀람, 칭찬·성공은 기쁨, 나머지는 기본(MILKU 윙크·KOKOA 웃음). 스텝의 mood가 있으면 그것.
export function moodOf(text, who, cheer) {
  const s = String(text || "");
  if (cheer) return who === "kokoa" ? "celebrate" : "great";
  if (/[?？]\s*$/.test(s)) return "think";
  if (/주의|조심|실수|위험|함정|놓치|잃|블런더/.test(s)) return "surprise";
  if (/좋|훌륭|잘했|축하|완성|멋지|!/.test(s)) return who === "kokoa" ? "celebrate" : "great";
  return who === "kokoa" ? "happy" : "wink";
}
function DialogueBubble({ who, mood, text, latest, narrow, question }) {
  const kokoa = who === "kokoa", av = narrow ? 46 : 60;
  const bg = kokoa ? "#3B2417" : PAPER, fg = kokoa ? "#FFE9CF" : INK, edge = kokoa ? "rgba(255,214,170,.22)" : "transparent";
  return (
    <motion.div initial={latest ? { opacity: 0, y: 10, scale: 0.98 } : false} animate={{ opacity: latest ? 1 : 0.78, y: 0, scale: 1 }} transition={{ duration: 0.28, ease: [0.22, 0.9, 0.32, 1] }}
      style={{ display: "flex", flexDirection: kokoa ? "row-reverse" : "row", alignItems: "flex-end", gap: narrow ? 8 : 12 }}>
      <Mascot name={who} emotion={mood} size={av} />
      <div style={{ maxWidth: "min(100%, 520px)", minWidth: 0, display: "flex", flexDirection: "column", alignItems: kokoa ? "flex-end" : "flex-start" }}>
        <span style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: ".14em", color: kokoa ? "#F2B98A" : "#E8D3A6", margin: kokoa ? "0 6px 4px 0" : "0 0 4px 6px" }}>{kokoa ? "KOKOA" : "MILKU"}</span>
        <div style={{ position: "relative", padding: narrow ? "11px 14px" : "14px 18px", borderRadius: kokoa ? "18px 18px 6px 18px" : "18px 18px 18px 6px", background: bg, color: fg, border: "1px solid " + edge,
          fontSize: narrow ? 14.5 : 15.5, fontWeight: question ? 900 : 700, lineHeight: 1.55, boxShadow: latest ? "0 12px 26px -12px rgba(0,0,0,.6)" : "none" }}>
          {text}
        </div>
      </div>
    </motion.div>
  );
}

/* ============================================================ 학습 화면 ============================================================ */
const sqList = (arr) => (arr || []).map(sqToRc);
export function LessonPlayer({ lesson, lessonState, onClose, onComplete, onNext, coins, onOpenStudyPuzzle, solvedIds, startDone = false }) {
  useActivity("lesson");
  const stage = stageOf(lesson.stage), th = stageTheme(stage);
  const steps = useMemo(() => lesson.steps(), [lesson]);
  // 열었을 때 이미 끝낸 레슨이었는지 — 완료 순간 진행 기록이 바뀌어도 "복습"으로 잘못 바뀌지 않게 처음 값을 고정한다(BUG-154)
  const [wasDone] = useState(() => isLessonDone(lessonState, lesson.id));
  useEffect(() => { noteLessonViewed(lesson.id); }, [lesson.id]);   // (v0.7.8) 추가 학습(최근 본 레슨의 테마 퍼즐)용 기록
  const narrow = useNarrow(860);
  const [si, setSi] = useState(startDone ? steps.length : 0);
  const step = steps[si] || null;
  const finished = si >= steps.length;
  const [fen, setFen] = useState(null);
  const [goalIdx, setGoalIdx] = useState(0);
  const [solved, setSolved] = useState(false);
  const [wrong, setWrong] = useState(0);
  const [wrongAt, setWrongAt] = useState(null);
  const [badFlash, setBadFlash] = useState(false);   // 오답 시트(잠깐)
  const [sel, setSel] = useState(null);
  const [tapped, setTapped] = useState([]);
  const [picked, setPicked] = useState(null);
  const [lastTo, setLastTo] = useState(null);
  const [say, setSay] = useState("");
  const busy = useRef(false), badTimer = useRef(0);
  useEffect(() => {
    if (!step) return;
    setFen(step.fen || null); setGoalIdx(0); setSolved(step.kind === "read"); setWrong(0); setWrongAt(null); setBadFlash(false); setSel(null); setTapped([]); setPicked(null); setLastTo(null); setSay(step.say); busy.current = false;
  }, [si, step]);
  useEffect(() => { if (finished && onComplete) onComplete(lesson.id); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [finished]);
  useEffect(() => { const k = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  useEffect(() => () => clearTimeout(badTimer.current), []);
  const markWrong = (rc) => {
    if (rc) { setWrongAt(rc); setTimeout(() => setWrongAt(null), 650); }
    setWrong((w) => w + 1); setBadFlash(true); clearTimeout(badTimer.current); badTimer.current = setTimeout(() => setBadFlash(false), 1400);
  };
  const markRight = () => { setSolved(true); setBadFlash(false); playSfx("click"); };

  const board = useMemo(() => (fen ? boardOf(fen) : null), [fen]);
  const flip = fen ? (step && step.kind === "move" ? turnOf(step.fen) === "b" : turnOf(fen) === "b" && step && step.kind !== "tap") : false;
  const myColor = step && step.fen ? turnOf(step.fen) : "w";
  const canMove = step && step.kind === "move" && !solved && fen && turnOf(fen) === myColor;
  const targets = canMove && sel ? legalTargets(fen, rcToSq(sel[0], sel[1])).map(sqToRc) : [];

  const attempt = (from, to) => {
    if (!canMove || busy.current) return;
    const g = step.line[goalIdx];
    const played = playMove(fen, rcToSq(from[0], from[1]), rcToSq(to[0], to[1]));
    setSel(null);
    if (!played) return;
    if (!goalMet(g.goal, played)) { markWrong(to); return; }
    playSfx(played.mv.captured ? "capture" : "move");
    setFen(played.fen); setLastTo(to);
    if (goalIdx >= step.line.length - 1) { markRight(); return; }
    busy.current = true;
    setTimeout(() => {
      const r = playUci(played.fen, g.reply);
      if (r) { setFen(r.fen); setLastTo(sqToRc(g.reply.slice(2, 4))); playSfx(r.mv.captured ? "capture" : "move"); }
      setGoalIdx((i) => i + 1); setSay(step.line[goalIdx + 1].say || step.say); setWrong(0); busy.current = false;
    }, 550);
  };
  const onSquareClick = (rc) => {
    if (!step || solved) return;
    if (step.kind === "tap") {
      const sq = rcToSq(rc[0], rc[1]), ans = tapAnswer(step);
      if (tapped.includes(sq)) return;
      if (!ans.has(sq)) { markWrong(rc); return; }
      const nt = [...tapped, sq]; setTapped(nt); playSfx("move");
      if (nt.length >= ans.size) markRight();
      else setSay(step.say + " " + t("{0}칸 남았습니다.", ans.size - nt.length));
      return;
    }
    if (!canMove) return;
    const p = board[rc[0]][rc[1]];
    if (sel && targets.some(([r, c]) => r === rc[0] && c === rc[1])) { attempt(sel, rc); return; }
    if (p && p.c === myColor) setSel(rc); else setSel(null);
  };
  const choose = (i) => { if (solved) return; setPicked(i); if (i === step.answer) markRight(); else markWrong(null); };
  // 힌트 화살표: 목표마다 hint가 있으면 그것을, 없으면 첫 목표에 한해 스텝의 hint를 쓴다(오프닝 레슨은 수마다 힌트가 있다)
  const hintUci = step && step.kind === "move" ? ((step.line[goalIdx] || {}).hint || (goalIdx === 0 ? step.hint : null)) : null;
  const hintArrow = hintUci && !solved && wrong >= 2 ? [{ from: sqToRc(hintUci.slice(0, 2)), to: sqToRc(hintUci.slice(2, 4)), kind: "tactic", color: th.hi, width: 0.13 }] : [];
  const marks = step && step.kind === "read" ? sqList(readMarks(step)) : step && step.kind === "tap" ? sqList(tapped) : [];
  const readArrows = step && step.kind === "read" && step.arrows ? step.arrows.map(([a, b]) => ({ from: sqToRc(a), to: sqToRc(b), kind: "tactic", color: th.hi })) : [];
  const resetStep = () => { setFen(step.fen || null); setGoalIdx(0); setSel(null); setLastTo(null); setSay(step.say); busy.current = false; };

  const [boardSize, setBoardRef] = useBoardSize(narrow ? 460 : 600, 24);
  const emotion = finished || (solved && step && step.kind !== "read") ? "great" : badFlash ? "surprise" : "think";
  const nextL = useMemo(() => { const all = allLessons(); const i = lesson.branchOf ? lesson.index : all.findIndex((l) => l.id === lesson.id); return all[i + 1] || null; }, [lesson]);   // (v0.8.1) 서브 레슨 다음은 부모 다음 주요 레슨
  const progress = finished ? 1 : (si + (solved && step && step.kind !== "read" ? 1 : 0)) / steps.length;
  const sheet = finished ? null : solved && step && step.kind !== "read" ? "ok" : badFlash ? "bad" : "idle";

  const coachPanel = (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      <Mascot name="milku" emotion={emotion} size={narrow ? 50 : 68} />
      <div aria-live="polite" style={{ position: "relative", flex: 1, minWidth: 0, padding: narrow ? "12px 14px" : "16px 18px", borderRadius: 16, background: PAPER, color: INK, fontSize: narrow ? 14.5 : 16, fontWeight: 700, lineHeight: 1.55, boxShadow: "0 12px 28px -14px rgba(0,0,0,.8)" }}>
        <span aria-hidden="true" style={{ position: "absolute", left: -6, top: narrow ? 18 : 24, width: 12, height: 12, background: PAPER, transform: "rotate(45deg)" }} />
        <span style={{ position: "relative" }}>{say}</span>
      </div>
    </div>
  );
  // (v0.7.9, 사용자 요청) 보드 없는 설명은 한 화면에 말풍선을 아래로 쌓아 MILKU·KOKOA 두 코치가 대화하듯 이어 간다.
  //  보드 없는 read 스텝이 이어지는 구간(+ 그 뒤의 보드 없는 객관식 질문)이 한 장면이다. "다음"을 누를 때마다 말풍선이 하나씩 아래에 붙는다.
  const scene = useMemo(() => {
    if (!step || finished || step.fen || (step.kind !== "read" && step.kind !== "choice")) return null;
    let a = si; while (a > 0 && steps[a - 1].kind === "read" && !steps[a - 1].fen) a--;
    return steps.slice(a, si + 1).map((s, k) => ({ s, k: a + k }));
  }, [steps, si, step, finished]);
  const sceneEnd = useRef(null);
  const choiceRef = useRef(null);
  // 새 말풍선이 보이도록 아래로 — 질문이면 보기까지 보이도록 보기 목록 끝으로(휴대폰에서 보기가 화면 아래로 밀려나지 않게)
  useEffect(() => { const el = step && step.kind === "choice" && choiceRef.current ? choiceRef.current : scene ? sceneEnd.current : null; if (el) el.scrollIntoView({ block: "end", behavior: "smooth" }); }, [si, scene]);   // eslint-disable-line react-hooks/exhaustive-deps
  const dialoguePanel = scene ? (
    <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: narrow ? 10 : 14 }}>
      {scene.map(({ s, k }, i) => {
        const who = speakerOf(steps, k), last = i === scene.length - 1;
        const text = s.say;
        return <DialogueBubble key={k} who={who} mood={s.mood || moodOf(text, who, last && solved && s.kind !== "read")} text={text} latest={last} narrow={narrow} question={s.kind === "choice"} />;
      })}
      <span ref={sceneEnd} />
    </div>
  ) : null;
  const choicePanel = step && step.kind === "choice" && !finished ? (
    <div ref={choiceRef} role="radiogroup" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16, scrollMarginBottom: 12 }}>
      {step.options.map((o, i) => {
        const right = solved && i === step.answer, bad = picked === i && !solved;
        const bc = right ? th.hi : bad ? "#E0675C" : "rgba(255,255,255,.14)";
        return (
          <button key={i} type="button" role="radio" aria-checked={picked === i} onClick={() => choose(i)} className="press" disabled={solved}
            style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", padding: "13px 14px", borderRadius: 14, cursor: solved ? "default" : "pointer", fontFamily: SITE_FONT, fontSize: 14.5, fontWeight: 800,
              border: "1.5px solid " + bc, background: right ? alpha(th.c, 0.28) : bad ? "rgba(224,103,92,.16)" : "rgba(255,255,255,.05)", color: "#FFF6E2", boxShadow: right ? "0 0 0 3px " + alpha(th.c, 0.25) : "none", transition: "background .2s, border-color .2s" }}>
            <span aria-hidden="true" style={{ width: 22, height: 22, flexShrink: 0, borderRadius: "50%", border: "2px solid " + (right ? th.hi : bad ? "#E0675C" : "rgba(255,255,255,.35)"), display: "flex", alignItems: "center", justifyContent: "center", background: right ? th.hi : "transparent" }}>
              {right && <Check size={13} strokeWidth={3.4} color={th.edge} />}{bad && <X size={13} strokeWidth={3.4} color="#E0675C" />}
            </span>
            <span style={{ flex: 1 }}>{o}</span>
          </button>
        );
      })}
    </div>
  ) : null;
  const [studyOpen, setStudyOpen] = useState(startDone);
  const hasStudy = lessonHasPuzzles(lesson);   // 풀 문제가 없는 레슨(체스판과 좌표)에는 버튼을 두지 않는다
  const doneView = (
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: studyOpen ? "flex-start" : "center", padding: "20px 14px" }}>
      <div style={{ textAlign: "center", maxWidth: 420 }}>
        <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 240, damping: 16 }} style={{ position: "relative", display: "inline-block", marginBottom: 22 }}>
          <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: 260, height: 260, marginLeft: -130, marginTop: -130, borderRadius: "50%", background: "radial-gradient(circle, " + alpha(th.c, 0.45) + ", transparent 62%)" }} />
          <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: 200, height: 200, marginLeft: -100, marginTop: -100, borderRadius: "50%", background: "repeating-conic-gradient(" + alpha(th.hi, 0.22) + " 0 6deg, transparent 6deg 30deg)", WebkitMaskImage: "radial-gradient(circle, transparent 36%, #000 37%, transparent 70%)", maskImage: "radial-gradient(circle, transparent 36%, #000 37%, transparent 70%)" }} />
          <GradeBadge stage={stage} size={112} glow />
        </motion.div>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: th.hi }}>{t("{0}단계", stageNo(stage.id))}, {stage.title()}</div>
        <div style={{ marginTop: 4, fontSize: 28, fontWeight: 900, letterSpacing: "-.03em", color: "#FFF6E2" }}>{lesson.title()}</div>
        <div style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 7, padding: "7px 14px", borderRadius: 999, background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.1)", fontSize: 14, fontWeight: 800, color: "#FFF6E2" }}>
          {wasDone ? t("복습 완료") : coins && !lesson.branchOf && !wasLessonDoneBefore(lessonState, lesson.id) ? <><CoinIcon size={17} />{t("레슨 완료, 코인 {0}개", LESSON_REWARD)}</> : t("레슨 완료")}
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 26, flexWrap: "wrap" }}>
          <button type="button" onClick={onClose} className="press" style={{ height: 46, padding: "0 20px", borderRadius: 13, border: "1px solid rgba(255,255,255,.14)", background: "rgba(255,255,255,.06)", color: "#FFF6E2", fontFamily: SITE_FONT, fontSize: 14.5, fontWeight: 800, cursor: "pointer" }}>{t("레슨 목록")}</button>
          {nextL && <CtaButton theme={stageTheme(stageOf(nextL.stage))} onClick={() => onNext(nextL)}>{t("다음 레슨: {0}", nextL.title())}</CtaButton>}
        </div>
        {/* (v0.7.9, 사용자 요청·BUG-199) 레슨을 마치면 바로 그 레슨 테마의 추가 학습 퍼즐을 풀 수 있다 */}
        {hasStudy && !studyOpen && <button type="button" onClick={() => setStudyOpen(true)} className="press" style={{ marginTop: 14, height: 42, padding: "0 18px", borderRadius: 12, border: "1px solid " + alpha(th.hi, 0.45), background: alpha(th.c, 0.16), color: th.hi, fontFamily: SITE_FONT, fontSize: 13.5, fontWeight: 900, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7 }}><Puzzle size={16} />{t("추가 학습: 이 레슨의 테마 퍼즐 풀기")}</button>}
      </div>
      {hasStudy && studyOpen && <div style={{ width: "100%", maxWidth: 560, marginTop: 22, textAlign: "left", color: "#2A1B0E" }}><ThemePuzzles lessonId={lesson.id} onOpenPuzzle={onOpenStudyPuzzle} solvedIds={solvedIds} /></div>}
    </div>
  );
  const boardBox = board ? (
    <div ref={setBoardRef} style={{ width: "100%", maxWidth: narrow ? 460 : "min(600px, calc(100dvh - 210px))", margin: "0 auto", filter: "drop-shadow(0 24px 40px rgba(0,0,0,.55))" }}>
      <Board board={board} flip={flip} size={boardSize} showEval={false} interactive={!!(canMove || (step && step.kind === "tap" && !solved))}
        selected={sel} legalTargets={targets} onSquareClick={onSquareClick}
        onPieceDrag={(rc) => { if (canMove) { const p = board[rc[0]][rc[1]]; if (p && p.c === myColor) setSel(rc); } }}
        onDrop={(rc) => { if (sel) attempt(sel, rc); }} onMove={(from, to) => attempt(from, to)}
        haloSquares={lastTo && step && step.kind === "move" ? [...marks, lastTo] : marks} arrows={[...readArrows, ...hintArrow]} wrongAt={wrongAt} />
    </div>
  ) : null;
  // 하단 피드백 시트: 대기(유리) / 정답(등급 배지 + 등급 색) / 오답(붉은색, 잠깐)
  const sheetBg = sheet === "ok" ? "linear-gradient(180deg, " + alpha(th.c, 0.32) + ", " + alpha(th.c, 0.18) + ")" : sheet === "bad" ? "linear-gradient(180deg, rgba(200,69,59,.3), rgba(200,69,59,.16))" : "rgba(255,255,255,.035)";
  const sheetBar = !finished && (
    <div className="lesson-glass" style={{ flexShrink: 0, borderTop: "1px solid " + (sheet === "ok" ? alpha(th.hi, 0.35) : sheet === "bad" ? "rgba(224,103,92,.4)" : "rgba(255,255,255,.07)"), background: sheetBg, transition: "background .25s, border-color .25s",
      padding: "12px max(16px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))" }}>
      <div style={{ maxWidth: 1080, margin: "0 auto", display: "flex", alignItems: "center", gap: 12, flexWrap: narrow ? "wrap" : "nowrap" }}>
        <div aria-live="polite" style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, minHeight: 46 }}>
          <AnimatePresence mode="wait" initial={false}>
            {sheet === "ok" ? (
              <motion.div key="ok" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <GradeBadge stage={stage} size={38} glow />
                <span style={{ fontSize: 17, fontWeight: 900, color: th.hi }}>{t("정답입니다.")}</span>
              </motion.div>
            ) : sheet === "bad" ? (
              <motion.div key="bad" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: [0, -5, 5, 0] }} exit={{ opacity: 0 }} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: "50%", background: "#C8453B", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 3px 0 #7E2A23" }}><X size={20} strokeWidth={3} color="#fff" /></span>
                <span style={{ fontSize: 16, fontWeight: 900, color: "#F2A39B" }}>{step && step.kind === "choice" ? t("다시 생각해 보세요.") : t("다시 해 보세요.")}</span>
              </motion.div>
            ) : (
              <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {step && step.kind === "move" && goalIdx === 0 && (
                  <button type="button" onClick={resetStep} aria-label={t("처음 포지션으로")} title={t("처음 포지션으로")} className="press" style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 12, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "#FFF6E2", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><RotateCcw size={18} /></button>
                )}
                {hintArrow.length > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 800, color: th.hi }}><Lightbulb size={16} />{t("화살표를 참고하세요")}</span>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <CtaButton theme={th} disabled={!solved} onClick={() => setSi((i) => i + 1)} wide={narrow}>{step && step.kind === "read" ? t("다음") : t("계속")}</CtaButton>
      </div>
    </div>
  );

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={lesson.title()} style={{ position: "fixed", inset: 0, zIndex: 9000, display: "flex", flexDirection: "column", fontFamily: SITE_FONT, color: "#FFF6E2", isolation: "isolate",
      background: "radial-gradient(110% 80% at 50% 0%, " + th.bg2 + " 0%, " + th.bg + " 55%, #0B0704 100%)" }}>
      <style>{".lesson-glass{backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}"}</style>
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, zIndex: -1, ...CHECKER }} />
      {/* 머리: 닫기 · 단계 배지·이름 · 레슨 이름 · 진행 막대 */}
      <div style={{ flexShrink: 0, padding: "max(12px, env(safe-area-inset-top)) 16px 10px" }}>
        <div style={{ maxWidth: 1080, margin: "0 auto", display: "flex", alignItems: "center", gap: 12 }}>
          <button type="button" onClick={onClose} aria-label={t("닫기")} className="press" style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 12, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "#FFF6E2", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><X size={20} /></button>
          <GradeBadge stage={stage} size={32} />
          <div style={{ minWidth: 0, flexShrink: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: th.hi, whiteSpace: "nowrap" }}>{t("{0}단계", stageNo(stage.id))}, {stage.title()}</div>
            <div style={{ fontSize: 16, fontWeight: 900, letterSpacing: "-.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{lesson.title()}</div>
          </div>
          <div aria-hidden="true" style={{ flex: 1, minWidth: 60, height: 10, marginLeft: 8, borderRadius: 6, background: "rgba(255,255,255,.1)", overflow: "hidden", boxShadow: "inset 0 1px 2px rgba(0,0,0,.4)" }}>
            <motion.div initial={false} animate={{ width: progress * 100 + "%" }} transition={{ duration: 0.45, ease: [0.22, 0.9, 0.32, 1] }}
              style={{ height: "100%", borderRadius: 6, background: "linear-gradient(90deg, " + th.c + ", " + th.hi + ")", boxShadow: "0 0 12px " + alpha(th.c, 0.6) }} />
          </div>
        </div>
      </div>
      {finished ? doneView : (
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
          <div style={{ maxWidth: 1080, margin: "0 auto", minHeight: "100%", boxSizing: "border-box", display: "flex", flexDirection: narrow ? "column" : "row", gap: narrow ? 14 : 36, padding: narrow ? "4px 16px 16px" : "16px 24px 24px", alignItems: narrow ? "stretch" : "center" }}>
            {narrow ? <>{dialoguePanel || coachPanel}{boardBox}{choicePanel}</> : <>
              {boardBox && <div style={{ flex: "0 1 600px", minWidth: 0 }}>{boardBox}</div>}
              <div style={{ flex: "1 1 360px", maxWidth: boardBox ? 420 : 640, minWidth: 0, margin: boardBox ? 0 : "0 auto" }}>{dialoguePanel || coachPanel}{choicePanel}</div>
            </>}
          </div>
        </div>
      )}
      {sheetBar}
    </div>,
    document.body
  );
}
