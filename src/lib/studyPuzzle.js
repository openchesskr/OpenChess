// (v0.8.8, 사용자 요청) 학습 탭 "추가 학습"의 퍼즐 본문 — 카드에 나오는 퍼즐은 모두 openchesskr 명의의 6자리 고유번호를 가진 OpenChess 퍼즐로 등록된다.
//  · 브라우저와 서버(api/_lib/studyPuzzles.js)가 같은 함수로 본문을 만든다. 등록은 서버만 한다 — 브라우저는 레슨 id와 Lichess 퍼즐 id만 보내고,
//    서버가 자기 자료(퍼즐 은행, theme_puzzles 저장소)에서 본문을 만들어 넣으므로 누구도 openchesskr 이름으로 임의 퍼즐을 올릴 수 없다.
//  · id는 내용(시작 포지션 + 정답 수순)으로만 정한다: 같은 문제는 어느 레슨에서 나와도 같은 번호다. 번호가 다른 퍼즐과 부딪히면 서버가 salt를 붙인다.
//  · 테마: "study"(학습하기) + 그 포지션이 해당하는 테마(정답이 체크메이트로 끝나면 checkmate, 정답 수가 기물 희생이면 sacrifice).
//  · 직전 수: 은행 퍼즐은 포지션만 있어 직전 수가 없다. 미리보기가 다른 퍼즐 카드처럼 움직이도록, 그 포지션으로 이어지는 합법적인 상대 수 하나를 거꾸로 찾아 붙인다.
//  순수 함수 — scripts/check-study-puzzles.mjs가 검사한다.
import { Chess } from "chess.js";
import { boardOfRoot, parseFenFull } from "./chessRules.js";
import { isSacrifice } from "./moveQuality.js";
import { bankPuzzles, lessonPositionKeys, puzzleHitsLesson } from "./lessonPuzzles.js";

export const STUDY_THEME = "study", STUDY_ID_PREFIX = "study:", STUDY_SALT_MAX = 3;
const strip = (s) => String(s || "").replace(/[+#!?]+$/g, "");

/** 퍼즐 id — 은행의 FEN 수 번호(반수 시계·몇 번째 수)는 문제와 무관해 뺀다. */
export function studyId(fen, sol, salt = 0) {
  return STUDY_ID_PREFIX + String(fen).split(" ").slice(0, 4).join(" ") + "|" + sol.map(strip).join(" ") + (salt ? "~" + salt : "");
}

/* ── 직전 수(상대) 찾기 ── */
const FILES = "abcdefgh";
const DIRS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
DIRS.q = [...DIRS.b, ...DIRS.r];
const JUMPS = { n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], k: DIRS.q };
const HOME = { p: null, n: "bg", b: "cf", r: "ah", q: "d", k: "e" };
const TYPE_SCORE = { n: 5, b: 5, p: 4, q: 3, r: 3, k: 0 };
/** 포지션 fen(학습자 차례)에 이르는 상대의 마지막 수 하나 → { fen: 그 수를 두기 전, san } | null. 같은 입력이면 늘 같은 결과. */
export function lastMoveInto(fen) {
  const parts = String(fen).split(" ");
  let c; try { c = new Chess(fen); } catch { return null; }
  const me = c.turn(), op = me === "w" ? "b" : "w", up = op === "w" ? 1 : -1;
  const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? c.get(FILES[f] + (r + 1)) : undefined);
  const empty = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8 && !at(f, r);
  let myKing = null;
  const cands = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = at(f, r); if (!p) continue;
    if (p.type === "k" && p.color === me) myKing = FILES[f] + (r + 1);
    if (p.color !== op) continue;
    const from = [];
    if (p.type === "p") {
      if (empty(f, r - up)) { from.push([f, r - up]); if (r === (op === "w" ? 3 : 4) && empty(f, r - 2 * up)) from.push([f, r - 2 * up]); }
    } else if (JUMPS[p.type]) { for (const [df, dr] of JUMPS[p.type]) if (empty(f + df, r + dr)) from.push([f + df, r + dr]); }
    else for (const [df, dr] of DIRS[p.type]) for (let k = 1; empty(f + df * k, r + dr * k); k++) from.push([f + df * k, r + dr * k]);
    for (const [f0, r0] of from) {
      const homeRank = p.type === "p" ? (op === "w" ? 1 : 6) : (op === "w" ? 0 : 7);
      const home = r0 === homeRank && (p.type === "p" || HOME[p.type].includes(FILES[f0]));
      cands.push({ to: FILES[f] + (r + 1), from: FILES[f0] + (r0 + 1), p, score: TYPE_SCORE[p.type] + (home ? 10 : 0) });
    }
  }
  const ep = parts[3] && parts[3] !== "-" ? parts[3] : null;   // 앙파상 칸이 있으면 직전 수는 그 폰의 두 칸 전진뿐
  cands.sort((a, b) => b.score - a.score || (a.to + a.from < b.to + b.from ? -1 : 1));
  const want = parts.slice(0, 4).join(" "), full = Math.max(1, (parseInt(parts[5], 10) || 1) - (op === "b" ? 1 : 0));
  for (const m of cands) {
    if (ep && !(m.p.type === "p" && m.to[0] === ep[0] && Math.abs(+m.to[1] - +m.from[1]) === 2)) continue;
    try {
      const b = new Chess(fen);
      b.remove(m.to); b.put(m.p, m.from);
      const prev = [b.fen().split(" ")[0], op, parts[2], "-", 0, full].join(" ");
      const q = new Chess(prev);
      if (!myKing || q.isAttacked(myKing, op) || q.isCheck()) continue;   // 학습자가 체크를 방치한 채 둔 셈이 되거나, 상대가 이미 체크였던 포지션은 쓰지 않는다
      const mv = q.move({ from: m.from, to: m.to });
      if (!mv || mv.captured || q.fen().split(" ").slice(0, 4).join(" ") !== want) continue;
      return { fen: prev, san: mv.san };
    } catch { /* 이 후보는 불가능한 포지션 */ }
  }
  return null;
}

/* ── 테마 ── */
export function studyThemes(fen, sol, lichessThemes) {
  const out = [STUDY_THEME], c = new Chess(fen);
  let sac = Array.isArray(lichessThemes) && lichessThemes.includes("sacrifice");
  for (let i = 0; i < sol.length; i++) {
    const before = c.fen(), color = c.turn(), mv = c.move(sol[i]);
    if (sac || i % 2 === 1 || c.isCheckmate()) continue;   // 메이트를 준 수는 되잡힐 수 없으니 희생이 아니다
    if (sol.length > 1 && mv.piece !== "p" && mv.piece !== "k") {   // 내놓은 기물을 상대가 정답 수순에서 실제로 잡고, 손해가 나는 교환일 때만
      try { const reply = new Chess(c.fen()).move(sol[i + 1]); if (reply && reply.to === mv.to && reply.captured) sac = isSacrifice(boardOfRoot(parseFenFull(before), []), mv.san, color); } catch { /* 판정 못 하면 붙이지 않는다 */ }
    }
  }
  if (c.isCheckmate()) out.push("checkmate");
  if (sac) out.push("sacrifice");
  return out;
}

/** 퍼즐 본문(puzzles.data). item: { fen, sol, oks?, rating?, themes?(Lichess), source: "theme"|"lichess", from? }. 정답이 불법이면 null. */
export function studyPuzzleData(item, { lessonId, name }, salt = 0) {
  try {
    const c = new Chess(item.fen), sol = [], accepts = [];
    for (let i = 0; i < item.sol.length; i++) {
      if (i % 2 === 0) {
        const mates = c.moves().filter((s) => s.endsWith("#")), extra = (item.oks && item.oks[i / 2]) || [];
        accepts.push([...new Set([...extra, ...mates])].filter((s) => strip(s) !== strip(item.sol[i])).slice(0, 15));
      }
      sol.push(c.move(item.sol[i]).san);
    }
    if (!sol.length || sol.length % 2 === 0) { if (sol.length < 2) return null; sol.pop(); }   // 라인은 항상 학습자 수로 끝난다
    let node = null;
    for (let i = sol.length - 1; i >= 0; i--) {
      const mine = i % 2 === 0;
      node = { san: sol[i], ...(mine ? { q: 1, ...(accepts[i / 2].length ? { accept: [sol[i], ...accepts[i / 2]] } : {}) } : {}), ...(i === sol.length - 1 ? { tag: "best" } : {}), children: node ? [node] : [] };
    }
    const prev = lastMoveInto(item.fen);
    const from = item.source === "lichess" ? "lichess" : String(item.from || "").startsWith("g:") ? "master" : "openchess";
    return {
      id: studyId(item.fen, sol, salt), study: lessonId, themes: studyThemes(item.fen, sol, item.themes), name: String(name || "").slice(0, 80),
      fen: prev ? prev.fen : item.fen, setupSans: [], ...(prev ? { mistakeSan: prev.san } : {}),
      tree: { children: [node] }, lines: [{ tag: "best", solution: sol }], solution: sol, source: from,
      ...(from === "master" ? { game: String(item.from).slice(2) } : {}), ...(Number.isFinite(item.rating) ? { lichessRating: item.rating } : {}),
    };
  } catch { return null; }
}

/** 한 레슨의 추가 학습 퍼즐 목록(은행 → Lichess, 같은 포지션과 레슨에 나온 포지션은 뺀다). lessons: 제외할 포지션을 가진 레슨 객체들. */
export function studyItems(bank, lessonId, lichessRows, lessons) {
  const keys = new Set(); for (const l of lessons || []) for (const k of lessonPositionKeys(l)) keys.add(k);
  const lis = (lichessRows || []).map((p) => ({ fen: p.fen, sol: p.sol, rating: Number.isFinite(p.rating) ? p.rating : null, themes: p.themes, source: "lichess" }));
  const seen = new Set(), out = [];
  for (const p of [...bankPuzzles(bank, lessonId), ...lis]) { if (seen.has(p.fen) || puzzleHitsLesson(p, keys)) continue; seen.add(p.fen); out.push(p); }
  return out;
}
