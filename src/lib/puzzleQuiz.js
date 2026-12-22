// (v0.8.7 퍼즐 개편 3단계) 풀이 화면의 "문제 수 / 진행 수" 규칙 — PUZZLE_PLAN_v087.md 6절.
//  트리의 내 수 노드에 q가 있으면 문제 수(사용자가 직접 찾음), 없으면 진행 수(자동으로 두어짐).
//  q가 하나도 없는 옛 퍼즐은 지금까지처럼 내 수 전부가 문제다(5단계에서 다시 분류할 때까지).
//  화면(puzzle.jsx)과 검사(check-puzzle-solve.mjs)가 같은 함수를 쓴다.
import { t } from "./i18n.js";

const key = (san) => String(san || "").replace(/[+#!?]+$/g, "");
const live = (ns) => (ns || []).filter((n) => n && n.pass !== false);

/** 트리에 문제 수 표시(q)가 하나라도 있는가 — 없으면 옛 퍼즐(모든 내 수가 문제) */
export function treeHasQuiz(tree) {
  let found = false;
  (function w(ns) { for (const n of live(ns)) { if (found) return; if (n.q) { found = true; return; } w(n.children); } })(tree && tree.children);
  return found;
}

/** 이 내 수 노드가 진행 수인가(문제 표시가 있는 트리에서 q가 없는 노드) */
export function isAutoNode(node, quizMode) { return !!(quizMode && node && !node.q); }

/** 지금 내 차례에 자동으로 둘 진행 수 — 내 수 갈래(userKids) 중 목표 수(wantSan)를 우선, 모두 진행 수일 때만.
 *  문제 수가 하나라도 섞여 있으면 사용자가 골라야 하므로 null. */
export function autoMoveAt(userKids, quizMode, wantSan) {
  const kids = live(userKids);
  if (!quizMode || !kids.length || kids.some((k) => k.q)) return null;
  return (wantSan && kids.find((k) => key(k.san) === key(wantSan))) || kids[0];
}

/** 사용자가 둔 수(san)를 내 수 갈래에서 찾는다.
 *  → { node, how: "exact" | "accept" | "alt" } | null
 *  exact: 트리의 수 그대로 / accept: 메이트를 잇는 다른 수(정답 인정, 라인은 트리 수로 이어 감) / alt: 희생 테마 첫 수의 비슷한 대안(오답 아님, 다시 시도) */
export function matchUserMove(userKids, san) {
  const kids = live(userKids);
  const k = key(san);
  const exact = kids.find((n) => key(n.san) === k);
  if (exact) return { node: exact, how: "exact" };
  const acc = kids.find((n) => (n.accept || []).some((a) => key(a) === k));
  if (acc) return { node: acc, how: "accept" };
  const alt = kids.find((n) => (n.alts || []).some((a) => key(a) === k));
  if (alt) return { node: alt, how: "alt" };
  return null;
}

/** 목표 라인(sans)에서 문제 수 위치 — { idx: 지금 몇 번째 문제(1부터), total } (pathLen = 지금까지 둔 수 개수) */
export function quizProgress(tree, lineSans, pathLen, quizMode) {
  let ns = tree && tree.children, total = 0, before = 0;
  for (let i = 0; i < (lineSans || []).length; i++) {
    const n = live(ns).find((x) => key(x.san) === key(lineSans[i]));
    if (!n) break;
    if (i % 2 === 0 && (!quizMode || n.q)) { total++; if (i < pathLen) before++; }
    ns = n.children;
  }
  return { idx: Math.min(total, before + 1), solved: before, total };
}

const PIECE = () => ({ K: t("킹"), Q: t("퀸"), R: t("룩"), B: t("비숍"), N: t("나이트"), P: t("폰") });
const TACTIC = () => ({
  fork: t("포크로 두 기물을 동시에 공격"), skewer: t("스큐어로 뒤의 기물까지 노림"), pinAbs: t("킹 앞의 기물을 핀으로 묶음"),
  discoveredAttack: t("길을 열어 숨은 공격을 드러냄"), discoveredCheck: t("길을 열어 디스커버드 체크"), doubleCheck: t("더블 체크로 킹만 움직이게 함"),
  backRank: t("백 랭크 약점을 찌름"), mateThreat: t("체크메이트를 위협"), promotion: t("폰을 승진시킴"),
});
// (v0.8.7 7단계) Lichess 전술 테마 → 문장(src/lib/lichessPuzzle.js LC_THEME_KEYS와 같은 키)
const LC_THEME = () => ({
  deflection: t("수비 기물을 제자리에서 끌어냄"), attraction: t("상대 기물을 불리한 칸으로 끌어들임"), clearance: t("길이나 칸을 비워 다음 수를 준비"),
  interference: t("상대 기물 사이를 끊어 수비를 막음"), intermezzo: t("바로 받지 않고 중간에 더 강한 수"), xRayAttack: t("기물 너머까지 꿰뚫는 공격"),
  hangingPiece: t("지켜지지 않은 기물을 잡음"), trappedPiece: t("도망칠 곳 없는 기물을 노림"), quietMove: t("체크도 잡기도 아닌 조용한 결정타"),
  defensiveMove: t("위협을 막는 정확한 수비"), zugzwang: t("상대가 둘 수 있는 수가 모두 나빠짐"), exposedKing: t("드러난 킹을 공격"),
  smotheredMate: t("자기 기물에 갇힌 킹을 나이트로 체크메이트"), advancedPawn: t("깊이 들어간 폰을 살림"), underPromotion: t("퀸이 아닌 기물로 승진"),
  attackingF2F7: t("약한 f2, f7 칸을 공격"), kingsideAttack: t("킹사이드 공격"), queensideAttack: t("퀸사이드 공격"),
});
/** 강한 사실 키 하나 → 짧은 문장(개조식) */
export function whyText(k) {
  const [kind, arg] = String(k).split(":");
  const pc = (PIECE()[arg] || arg || "");
  switch (kind) {
    case "mate": return t("체크메이트");
    case "forcedMate": return t("강제 체크메이트 수순의 시작");
    case "removeDefender": return t("핵심 수비 기물을 없앰");
    case "sacrifice": return t("기물을 내주고 더 큰 것을 노림");
    case "tactic": return TACTIC()[arg] || null;
    case "captureWin": return t("{0} 잡기로 기물 이득", pc);
    case "evasion": return t("공격받는 기물을 피하면서 반격");
    case "threat": return t("상대 {0} 공격", pc);
    case "defend": return t("위태로운 {0} 보호", pc);
    case "lt": return LC_THEME()[arg] || null;   // (7단계) Lichess 전술 테마
    default: return null;
  }
}
/** 노드의 "왜 이 수인가" 문장들 — 제작자 설명(note)이 있으면 맨 앞. 최대 3줄. */
export function whyLines(node) {
  if (!node) return [];
  const out = [];
  if (node.note && String(node.note).trim()) out.push(String(node.note).trim());
  for (const k of node.why || []) { const s = whyText(k); if (s && !out.includes(s)) out.push(s); }
  return out.slice(0, 3);
}
/** 두 번째 실패부터 보여 줄 의도 힌트(정답 수를 직접 말하지 않는 종류만) */
export function whyHint(node) {
  const ks = (node && node.why) || [];
  const order = ["mate", "forcedMate", "tactic", "lt", "sacrifice", "removeDefender", "captureWin", "threat", "evasion", "defend"];
  for (const o of order) {
    const k = ks.find((x) => x.split(":")[0] === o);
    if (!k) continue;
    const kind = k.split(":")[0];
    if (kind === "mate" || kind === "forcedMate") return t("체크메이트로 가는 수를 찾기");
    if (kind === "sacrifice") return t("기물을 내주는 수도 생각해 보기");
    if (kind === "captureWin") return t("이득을 보며 잡을 수 있는 기물 찾기");
    if (kind === "threat") return t("상대 기물을 노리는 수");
    if (kind === "evasion" || kind === "defend") return t("위태로운 내 기물부터 살피기");
    return whyText(k);
  }
  return null;
}

// ═══════════ (v0.8.7 퍼즐 개편 4단계) 만들기 화면: 제작자가 문제/진행을 고치기 ═══════════
export const NOTE_MAX = 140;   // api/puzzle-share.js NOTE_MAX와 같아야 한다(check-puzzle-solve가 확인)
const cloneT = (tree) => JSON.parse(JSON.stringify(tree || { children: [] }));
function nodeAt(tree, path) {
  let n = tree;
  for (const san of path) { n = (n.children || []).find((k) => key(k.san) === key(san)); if (!n) return null; }
  return n === tree ? null : n;
}
/** 이 내 수를 제작자가 문제 수로 올릴 수 있는가 — 유일성은 판정기가 이미 통과시킨 수(uq)만. 이유가 없어 진행 수가 된 수는 설명을 달면 문제 수가 된다. */
export function canPromote(node) { return !!(node && !node.q && (node.uq || node.qOff)); }
/** 제작자 설명을 달거나 지운다. 설명이 있고 유일성을 통과한 진행 수면 문제 수로 올리고(rule "note"), 설명을 지우면 그렇게 올린 수는 다시 진행 수. */
export function setQuizNote(tree, path, note) {
  const out = cloneT(tree);
  const n = nodeAt(out, path);
  if (!n) return null;
  const text = String(note || "").replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
  if (text) {
    n.note = text;
    if (!n.q && (n.uq || n.qOff)) { n.q = 1; n.rule = n.rule || "note"; delete n.qOff; if (!n.why) n.why = []; }
  } else {
    delete n.note;
    if (n.rule === "note") { delete n.q; delete n.rule; }
  }
  return out;
}
/** 문제 수를 진행 수로 내리거나(on=false, qOff) 다시 문제 수로(on=true). 올릴 때는 유일성을 통과했거나 원래 문제였던 수만. */
export function setQuizOn(tree, path, on) {
  const out = cloneT(tree);
  const n = nodeAt(out, path);
  if (!n) return null;
  if (!on) { if (!n.q) return out; delete n.q; n.qOff = 1; return out; }
  if (n.q) return out;
  if (n.qOff) { delete n.qOff; n.q = 1; if (!n.rule) n.rule = "unique"; return out; }
  return null;   // 유일성을 통과하지 못한 수는 버튼으로 올릴 수 없다(설명을 달아도 마찬가지)
}
/** 저장 전 경고용 트리 통계 — 문제 수·라인·문제 수 없는 라인·상대 응수 최대 갈래·갈라지는 지점·판정 안 된 내 수 */
export function quizTreeStats(tree) {
  let quiz = 0, lines = 0, noQuizLines = 0, maxReplies = 0, points = 0, unjudged = 0;
  (function w(ns, depth, qSeen) {
    for (const n of live(ns)) {
      const kids = live(n.children);
      const qs = qSeen || !!n.q;
      if (depth % 2 === 0) { if (n.q) quiz++; if (!n.qv) unjudged++; if (kids.length) { maxReplies = Math.max(maxReplies, kids.length); if (kids.length > 1) points++; } }
      if (!kids.length) { if (depth % 2 === 0) { lines++; if (!qs) noQuizLines++; } }
      w(kids, depth + 1, qs);
    }
  })(tree && tree.children, 0, false);
  return { quiz, lines, noQuizLines, maxReplies, points, unjudged };
}
/** 공개 조건(PUZZLE_PLAN 4절): 문제 수 2개 이상. 반환: 막는 이유 문장 또는 null */
export function quizPublishBlock(stats) {
  if (!stats) return null;
  if (stats.unjudged > 0) return t("수 판정 중");
  if (stats.quiz < 2) return t("문제 수가 2개 이상이어야 만들 수 있음 (지금 {0}개)", stats.quiz);
  return null;
}
/** 문제 설정 패널의 상태 설명 — 왜 문제 수/진행 수인지 */
export function quizStatusText(node) {
  if (!node) return "";
  if (!node.qv && !node.q) return t("엔진이 이 수를 판정하는 중");
  if (node.q) {
    if (node.rule === "note") return t("내 설명으로 문제 수가 된 수. 설명을 지우면 진행 수로 돌아감");
    if (node.rule === "anyMate") return t("문제 수. 체크메이트로 이어지는 다른 수도 정답");
    if (node.rule === "themeFirst") return t("문제 수. 테마의 첫 수라 다른 좋은 수를 두면 이 퍼즐의 답은 아니라고 안내");
    return t("문제 수. 풀이자가 직접 찾아야 함");
  }
  if (node.qOff) return t("내가 진행 수로 바꾼 수. 자동으로 두어짐");
  if (node.uq) return t("이 수 하나만 정답이지만 이유 문장이 없어 진행 수. 설명을 쓰면 문제 수가 됨");
  return t("비슷하게 좋은 수가 여럿이라 문제로 낼 수 없음. 자동으로 두어짐");
}
