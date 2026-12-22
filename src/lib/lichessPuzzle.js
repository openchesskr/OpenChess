// (v0.8.7 퍼즐 개편 7단계) Lichess 전술 퍼즐(CC0, database.lichess.org) → OpenChess 퍼즐 — PUZZLE_PLAN_v087.md 8절·18절.
//  Lichess 퍼즐은 정의상 "유일한 수 + 전술 테마"라, 내 수는 모두 문제 수(q)이고 "왜 이 수인가"는 테마에서 만든다.
//  · FEN은 상대가 실수하기 직전 포지션, Moves의 첫 수가 상대의 실수(mistakeSan), 그다음부터 내 수·상대 수가 번갈아 온다.
//  · 메이트 퍼즐의 마지막 수는 메이트를 거는 다른 수도 정답(Lichess와 같음, rule "anyMate").
//  · 조각 파일 한 행: [id, fen, movesUci, rating, themes, openingTags] (scripts/build-lichess-puzzles.mjs가 만든다)
//  화면(puzzle.jsx)·빌드 스크립트·검사(check-lichess-puzzles.mjs)가 같은 함수를 쓴다.
import { Chess } from "chess.js";

export const LC_PREFIX = "lc:";
export const LC_BAND = 100;                      // 조각 파일 하나 = 레이팅 100 구간
export const LC_MIN = 600, LC_MAX = 2700;        // 반입 레이팅 범위(빌드 스크립트와 같음)
export const isLichessPuzzle = (p) => !!(p && typeof p.id === "string" && p.id.startsWith(LC_PREFIX));
export const lichessIdOf = (p) => (isLichessPuzzle(p) ? p.id.slice(LC_PREFIX.length) : null);
export const LC_ID_RE = /^[A-Za-z0-9]{5,8}$/;    // Lichess 퍼즐 id(지금은 5자) — 서버 lichess_puzzle_result도 같은 규칙
export const bandOf = (rating) => Math.max(Math.floor(LC_MIN / LC_BAND), Math.min(Math.floor((LC_MAX - 1) / LC_BAND), Math.floor(Number(rating) / LC_BAND)));

// Lichess 테마 → "왜 이 수인가" 키(src/lib/puzzleQuiz.js whyText). 기존 키가 있으면 그것을, 없으면 lt:<테마>.
const THEME_WHY = {
  fork: "tactic:fork", skewer: "tactic:skewer", pin: "tactic:pinAbs", discoveredAttack: "tactic:discoveredAttack",
  doubleCheck: "tactic:doubleCheck", backRankMate: "tactic:backRank", promotion: "tactic:promotion", sacrifice: "sacrifice",
  capturingDefender: "removeDefender",
};
export const LC_THEME_KEYS = ["deflection", "attraction", "clearance", "interference", "intermezzo", "xRayAttack", "hangingPiece", "trappedPiece",
  "quietMove", "defensiveMove", "zugzwang", "exposedKing", "smotheredMate", "advancedPawn", "underPromotion", "attackingF2F7", "kingsideAttack", "queensideAttack"];
const MATE_N = /^mateIn([1-5])$/;

/** 테마 목록 → 첫 문제 수의 why 키(최대 3개, 구체적인 전술 먼저) */
export function themeWhy(themes) {
  const out = [];
  for (const th of themes || []) {
    const k = THEME_WHY[th] || (LC_THEME_KEYS.includes(th) ? "lt:" + th : null);
    if (k && !out.includes(k)) out.push(k);
  }
  return out.slice(0, 3);
}

/** Lichess OpeningTags 규칙으로 오프닝 이름 → 태그(계열, 계열_갈래). "Italian Game: Two Knights Defense, Fried Liver Attack" → ["Italian_Game", "Italian_Game_Two_Knights_Defense"] */
export function openingTagsOf(name) {
  if (!name) return [];
  const norm = (s) => String(s).replace(/[^A-Za-z0-9 ]+/g, "").trim().replace(/\s+/g, "_");
  const [fam, rest] = String(name).split(":");
  const out = [norm(fam)];
  if (rest) { const v = rest.split(",")[0]; if (norm(v)) out.push(norm(fam) + "_" + norm(v)); }
  return out.filter(Boolean);
}
/** 태그 → 사람이 읽는 이름("Italian_Game" → "Italian Game") */
export const tagLabel = (tag) => String(tag || "").replace(/_/g, " ");

const uciMove = (ch, uci) => ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined });

/** 조각 파일 한 행 → OpenChess 퍼즐 객체. 수가 불법이거나 형식이 틀리면 null. */
export function lichessRowToPuzzle(row) {
  if (!Array.isArray(row) || row.length < 5) return null;
  const [id, fen, movesStr, rating, themesStr, openingStr] = row;
  if (!LC_ID_RE.test(String(id || "")) || typeof fen !== "string") return null;
  const uci = String(movesStr || "").trim().split(/\s+/).filter(Boolean);
  if (uci.length < 2 || uci.length > 16 || !uci.every((u) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u))) return null;
  const themes = String(themesStr || "").split(/\s+/).filter(Boolean);
  const openings = String(openingStr || "").split(/\s+/).filter(Boolean);
  let ch;
  try { ch = new Chess(fen); } catch { return null; }
  const sans = [];
  const mateKinds = themes.some((th) => th === "mate" || MATE_N.test(th));
  const nodes = [];
  for (let i = 0; i < uci.length; i++) {
    let mv;
    const before = i > 0 && i % 2 === 1 ? ch.fen() : null;   // 내 수 직전 포지션(메이트 대안 계산용)
    try { mv = uciMove(ch, uci[i]); } catch { return null; }
    if (!mv) return null;
    sans.push(mv.san);
    if (i === 0) continue;   // 첫 수는 상대의 실수(mistakeSan)
    const mine = i % 2 === 1;
    const node = { san: mv.san, children: [] };
    // 상대 응수는 Lichess가 고른 최선의 방어 — 등급을 미리 달아 둔다(없으면 풀이 화면이 응수마다 엔진 판정을 기다려 멈춘 듯 보인다)
    if (!mine) node.kind = "best";
    if (mine) {
      node.q = 1; node.rule = "unique"; node.why = [];
      const last = i === uci.length - 1;
      if (last && ch.isCheckmate()) {
        node.why.push("mate");
        // 메이트를 거는 다른 수도 정답(Lichess와 같음)
        const alt = new Chess(before);
        const acc = alt.moves({ verbose: true }).filter((m) => { const c = new Chess(before); c.move(m.san); return c.isCheckmate() && m.san !== mv.san; }).map((m) => m.san);
        if (acc.length) { node.rule = "anyMate"; node.accept = acc; }
      } else if (i === 1) {
        if (mateKinds) node.why.push("forcedMate");
        for (const k of themeWhy(themes)) if (!node.why.includes(k)) node.why.push(k);
        node.why = node.why.slice(0, 3);
      }
    }
    nodes.push(node);
  }
  // 한 줄 트리로 잇는다. 마지막(내 수) 노드에 라인 태그.
  let root = { children: [] }, cur = root;
  for (const n of nodes) { cur.children.push(n); cur = n; }
  cur.tag = "L1";
  const fam = openings[0] || null;
  return {
    id: LC_PREFIX + id,
    fen,
    mistakeSan: sans[0],
    tree: root,
    themes: ["tactic"],
    name: fam ? tagLabel(fam) : null,
    opening: fam ? tagLabel(fam) : null,
    lichess: { id, rating: Number(rating) || 1500, themes, openings },
  };
}

/** 이 퍼즐 목록에서 레이팅에 맞는 아직 안 푼 퍼즐 하나(가까운 것부터, 같은 거리는 무작위) */
export function pickLichess(rows, rating, solvedIds, rnd = Math.random) {
  const solved = solvedIds instanceof Set ? solvedIds : new Set(solvedIds || []);
  const pool = (rows || []).filter((r) => Array.isArray(r) && !solved.has(r[0]));
  if (!pool.length) return null;
  const near = pool.filter((r) => Math.abs(Number(r[3]) - rating) <= 150);
  const use = near.length ? near : pool.slice().sort((a, b) => Math.abs(a[3] - rating) - Math.abs(b[3] - rating)).slice(0, 20);
  return use[Math.floor(rnd() * use.length)] || null;
}

/** 오프닝 태그로 찾기 — 퍼즐 이름(오프닝 이름)의 태그 중 가장 구체적인 것부터 색인에 있는 것. */
export function openingIndexKey(index, name) {
  const tags = openingTagsOf(name);
  for (let i = tags.length - 1; i >= 0; i--) if (index && Array.isArray(index[tags[i]]) && index[tags[i]].length) return tags[i];
  return null;
}

// ── 푼 Lichess 퍼즐 기록(브라우저 저장소, 최근 3000개) — 같은 퍼즐을 다시 내주지 않기 위한 것. 레이팅 반영은 서버가 퍼즐마다 첫 결과만 센다.
const SOLVED_KEY = "oc_lc_solved_v1";
export function lcSolvedLoad() {
  try { const a = JSON.parse(localStorage.getItem(SOLVED_KEY) || "[]"); return new Set(Array.isArray(a) ? a.filter((x) => LC_ID_RE.test(String(x))) : []); } catch { return new Set(); }
}
export function lcSolvedAdd(id) {
  if (!LC_ID_RE.test(String(id || ""))) return lcSolvedLoad();
  const s = lcSolvedLoad(); s.delete(id); s.add(id);
  const arr = [...s].slice(-3000);
  try { localStorage.setItem(SOLVED_KEY, JSON.stringify(arr)); } catch { }
  return new Set(arr);
}

// ── 조각 파일 불러오기(public/lichess-puzzles/, 빌드 스크립트가 만든다)
const cache = new Map();
const base = () => (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.BASE_URL) || "/";
async function getJson(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(base() + "lichess-puzzles/" + path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  cache.set(path, p);
  const v = await p; if (v == null) cache.delete(path);
  return v;
}
export const lcMeta = () => getJson("meta.json");
export const lcBand = (band) => getJson("r" + band + ".json");
export const lcOpenings = () => getJson("openings.json");
/** 레이팅에 맞는 퍼즐 한 행 — 그 구간이 비었거나 다 풀었으면 이웃 구간으로 넓힌다. */
export async function lcNextRow(rating, solved) {
  const b0 = bandOf(rating);
  for (const d of [0, -1, 1, -2, 2, -3, 3]) {
    const rows = await lcBand(b0 + d);
    const r = rows && pickLichess(rows, rating, solved);
    if (r) return r;
  }
  return null;
}
/** 오프닝 태그의 퍼즐 한 행 — 색인 값은 [id, band] 목록 */
export async function lcOpeningRow(tag, rating, solved) {
  const idx = await lcOpenings();
  const list = (idx && idx[tag]) || [];
  const s = solved instanceof Set ? solved : new Set(solved || []);
  const cand = list.filter(([id]) => !s.has(id)).sort((a, b) => Math.abs(a[1] * LC_BAND + 50 - rating) - Math.abs(b[1] * LC_BAND + 50 - rating)).slice(0, 12);
  if (!cand.length) return null;
  const [id, band] = cand[Math.floor(Math.random() * cand.length)];
  const rows = await lcBand(band);
  return (rows || []).find((r) => r[0] === id) || null;
}
