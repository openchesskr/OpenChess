// (v0.8.5, 사용자 요청) 일일 퍼즐 = 퍼즐 번호 하나 + 그 퍼즐의 라인 하나.
//  예전엔 날짜로 라인 하나를 고른다면서도 원래 퍼즐의 라인 전체(lines·tree)를 그대로 담아 일반 퍼즐 풀이 화면으로 열었다
//  (그날 고른 라인과 무관하게 모든 라인을 풀 수 있었고, 그 복사본이 공개 퍼즐 목록과 각자의 퍼즐 목록에 섞여 들어갔다).
//  이제 일일 퍼즐 객체는 고른 라인 하나(line)와 시작 국면(startFen)만 담고, 전용 화면(app/dailyPuzzle.jsx)에서만 푼다.
//  이 파일은 화면·네트워크와 무관한 순수 함수만 둔다(scripts/check-daily-line.mjs가 그대로 불러 검사한다).
import { Chess } from "chess.js";

export const DAILY_LINE_V = 2;   // 이 형식의 버전 — 옛 일일 퍼즐 객체(서버 캐시·저장된 화면 상태)는 이 값이 없어 버린다
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// 날짜 → 라인 번호(0부터). common.jsx seedRand("daily-line:" + 날짜)와 같은 수열이라 예전과 같은 날짜엔 같은 자리의 라인을 고른다.
export function dailyLineIndex(dateStr, n) {
  if (!(n > 0)) return -1;
  const s = "daily-line:" + dateStr;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h |= 0;
  return Math.floor((((h >>> 0) % 100000) / 100000) * n);
}

// 칸이 모자란 FEN(차례·캐슬링 등 생략)을 chess.js가 받는 6칸으로 채운다
function fullFen(fen) {
  const f = String(fen).trim().split(/\s+/);
  const def = ["", "w", "-", "-", "0", "1"];
  for (let i = f.length; i < 6; i++) f.push(def[i]);
  return f.slice(0, 6).join(" ");
}
const isSan = (s) => typeof s === "string" && s.length >= 2 && s.length <= 12;
const isText = (s, max = 300) => s == null || (typeof s === "string" && s.length <= max);
const isInt = (n) => Number.isSafeInteger(n) && n >= 0;
const clean = (san) => String(san || "").replace(/[!?]+$/g, "");

// 시작 국면에서 수순이 전부 합법이면 마지막 FEN, 아니면 null
function playAll(fen, sans) {
  let c;
  try { c = new Chess(fen); } catch { return null; }
  for (const s of sans) { let m = null; try { m = c.move(clean(s)); } catch { m = null; } if (!m) return null; }
  return c;
}

/** (v0.9.0) 고른 라인 각 수의 등급(k)·평가치(ev)·함께 정답으로 받는 수(a) — 원래 퍼즐 트리에 이미 계산돼 있던 값을 옮겨, 엔진 없이도 모든 수에 수 아이콘이 뜬다. */
export function dailyLineMeta(tree, sans) {
  let node = tree;
  return (sans || []).map((san) => {
    node = node && (node.children || []).find((n) => n && n.pass !== false && clean(n.san) === clean(san));
    if (!node) return null;
    return { ...(node.kind ? { k: node.kind } : {}), ...(node.ev != null ? { ev: node.ev } : {}), ...(Array.isArray(node.accept) && node.accept.length ? { a: node.accept.slice(0, 12) } : {}) };
  });
}
// (BUG-319) 서버 캐시의 내용은 로그인한 사람이면 누구나 먼저 올릴 수 있다 — 등급·평가치·동등 정답은 정해진 모양만 남기고 나머지는 버린다.
const KINDS = new Set(["brilliant", "only", "best", "excellent", "good", "book", "tricky", "inaccuracy", "miss", "mistake", "blunder"]);
const num = (v, max) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max;
function cleanEv(ev) {
  if (num(ev, 1e5)) return ev;
  if (!ev || typeof ev !== "object") return null;
  if (num(ev.mate, 500)) return { mate: ev.mate, ...(ev.win === "w" || ev.win === "b" ? { win: ev.win } : {}), ...(num(ev.plies, 1000) ? { plies: ev.plies } : {}) };
  return num(ev.cp, 1e5) ? { cp: ev.cp } : null;
}
/** 라인의 각 수에 맞춘 안전한 meta. 동등 정답(a)은 그 국면에서 실제로 둘 수 있는 수만 남긴다. */
export function cleanDailyMeta(p) {
  const meta = Array.isArray(p.meta) ? p.meta : [], c = new Chess(p.startFen);
  return p.line.map((san, i) => {
    const m = meta[i] && typeof meta[i] === "object" ? meta[i] : {}, ev = cleanEv(m.ev), a = [];
    for (const x of Array.isArray(m.a) ? m.a.slice(0, 12) : []) { if (!isSan(x)) continue; try { if (c.move(clean(x))) { c.undo(); a.push(x); } } catch { /* 둘 수 없는 수 */ } }
    c.move(clean(san));
    return { ...(typeof m.k === "string" && KINDS.has(m.k) ? { k: m.k } : {}), ...(ev != null ? { ev } : {}), ...(a.length ? { a } : {}) };
  });
}
/** 일반 퍼즐 풀이 화면(puzzle.jsx PuzzleSolver)이 받는 퍼즐 — 갈래 없는 라인 하나짜리 트리. 직전 수를 알면 그 수부터 보여 준다. */
export function dailySolverPuzzle(p) {
  const meta = cleanDailyMeta(p);
  let child = null;
  for (let i = p.line.length - 1; i >= 0; i--) {
    const m = meta[i];
    child = { san: clean(p.line[i]), pass: true, children: child ? [child] : [], ...(m.k ? { kind: m.k } : {}), ...(m.ev != null ? { ev: m.ev } : {}), ...(Array.isArray(m.a) ? { accept: m.a } : {}), ...(i === p.line.length - 1 ? { tag: "daily" } : {}) };
  }
  const start = Array.isArray(p.setupSans) && p.mistakeSan ? playAll(START_FEN, [...p.setupSans, p.mistakeSan]) : null;
  const known = !!start && start.fen().split(" ").slice(0, 2).join(" ") === p.startFen.split(" ").slice(0, 2).join(" ");
  return { id: p.id, date: p.date, name: p.name, opening: p.opening, themes: p.themes, tree: { san: "", children: [child] },
    ...(known && p.setupSans.length ? { setupSans: p.setupSans, mistakeSan: p.mistakeSan } : { fen: p.startFen }) };
}

/** 일일 퍼즐 객체를 만든다. 고를 수 있는 라인이 없거나 수순이 합법이 아니면 null.
 *  lines: [{ tag, sans }] — 풀이자 수로 시작하고 풀이자 수로 끝나는(홀수 길이) 라인들(common.jsx treeLinesOf와 같은 형식)
 *  srcId는 퍼즐 id(시작 수순을 이어 붙인 긴 글자)라 길이 상한이 다른 글자보다 크다.
 *  fen: FEN 퍼즐의 시작 FEN(없으면 표준 시작 위치), startSans: 그 위치에서 풀이 시작 국면까지 둔 수순. */
export function buildDailyLine({ dateStr, lines, startSans = null, fen = null, srcNo = null, srcId = null, name = "", opening = "", themes = [], setupSans = null, mistakeSan = null, tree = null, preferLine = null }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ""))) return null;
  const ok = (lines || []).filter((l) => l && Array.isArray(l.sans) && l.sans.length % 2 === 1);
  if (!ok.length) return null;
  // FEN 퍼즐은 그 FEN에서, PGN 퍼즐은 표준 시작 위치에서 startSans를 둔 국면이 풀이 시작 국면이다.
  const c0 = playAll(fen ? fullFen(fen) : START_FEN, startSans || []);
  const startFen = c0 ? c0.fen() : null;
  if (!startFen) return null;
  // preferLine: 캐시에 있던 라인. 원래 퍼즐에 실제로 있는 라인일 때만 이어서 쓴다(하루 중에 퍼즐이 편집돼도 같은 문제가 유지된다).
  const key = (sans) => sans.map(clean).join(" "), kept = Array.isArray(preferLine) ? ok.findIndex((l) => key(l.sans) === key(preferLine)) : -1;
  const idx = kept >= 0 ? kept : dailyLineIndex(dateStr, ok.length);
  const pick = ok[idx];
  if (!playAll(startFen, pick.sans)) return null;
  const text = (s) => (typeof s === "string" ? s.slice(0, 200) : "");
  const out = {
    v: DAILY_LINE_V, id: "daily:" + dateStr, isDaily: true, date: dateStr,
    srcNo: srcNo == null ? null : Number(srcNo), srcId: srcId || null, srcTag: pick.tag || null,
    lineNo: idx + 1, startFen, line: pick.sans.slice(),
    name: text(name), opening: text(opening), themes: Array.isArray(themes) ? themes.slice() : [],
    setupSans: Array.isArray(setupSans) ? setupSans.slice() : null, mistakeSan: mistakeSan || null,
    meta: dailyLineMeta(tree, pick.sans),
  };
  return isDailyLine(out) ? out : null;   // 만든 것은 언제나 확인을 통과한다(만드는 쪽과 확인하는 쪽이 어긋나지 않게)
}

/** 지금 형식의 일일 퍼즐인가 — 서버 캐시·저장된 화면 상태처럼 밖에서 들어온 값은 이걸 통과해야 쓴다. */
export function isDailyLine(p) {
  if (!p || p.v !== DAILY_LINE_V || !p.isDaily || typeof p.date !== "string" || p.id !== "daily:" + p.date) return false;
  // (BUG-319) 화면이 그대로 그리는 칸의 형식까지 본다. 객체가 섞이면 그리다가 화면 전체가 멈춘다. 걸리면 버리고 각자 다시 만든다.
  if (!isText(p.name) || !isText(p.opening) || !isText(p.srcId, 8000) || !isText(p.srcTag) || !(p.srcNo == null || isInt(p.srcNo)) || !(p.lineNo == null || isInt(p.lineNo))) return false;
  if (p.themes != null && !(Array.isArray(p.themes) && p.themes.length <= 20 && p.themes.every((x) => typeof x === "string" && x.length <= 60))) return false;
  if (p.setupSans != null && !(Array.isArray(p.setupSans) && p.setupSans.length <= 600 && p.setupSans.every(isSan))) return false;
  if (!(p.mistakeSan == null || isSan(p.mistakeSan))) return false;
  if (!Array.isArray(p.line) || p.line.length > 199 || !p.line.every(isSan)) return false;
  if (typeof p.startFen !== "string" || p.startFen.length > 100 || !Array.isArray(p.line) || !p.line.length || p.line.length % 2 !== 1) return false;
  return !!playAll(p.startFen, p.line);
}

/** 일일 퍼즐 연속 해결 기록 — (v0.8.5, 사용자 요청) 일일 퍼즐 데이터를 한 번 초기화했다. 버전 표시(v)가 없는 옛 기록은 비운다. */
export const DAILY_STREAK_EMPTY = Object.freeze({ count: 0, best: 0, lastDate: null, v: DAILY_LINE_V });
export function normalizeDailyStreak(s) {
  if (!s || typeof s !== "object" || s.v !== DAILY_LINE_V) return { ...DAILY_STREAK_EMPTY };
  return { count: Math.max(0, s.count | 0), best: Math.max(0, s.best | 0), lastDate: typeof s.lastDate === "string" ? s.lastDate : null, v: DAILY_LINE_V };
}
