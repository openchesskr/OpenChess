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
  const order = ["mate", "forcedMate", "tactic", "sacrifice", "removeDefender", "captureWin", "threat", "evasion", "defend"];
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
