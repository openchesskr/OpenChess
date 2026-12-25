// (v0.7.8, 사용자 요청) 학습 탭 "추가 학습" — 가장 최근에 본 레슨들의 테마에 맞는 체스 퍼즐.
//  · 레슨 → 테마: lessonTheme(id) — Lichess 퍼즐 테마(angle, api/_lib/themePuzzles.js LICHESS_ANGLES 안의 것만).
//    (v0.8.8) 카드에 openchesskr 명의 퍼즐만 나오게 되어(lib/studyPuzzle.js), 사용자 공개 퍼즐을 골라 섞던 OpenChess 태그·분석은 없앴다.
//  · 최근 본 레슨: 레슨을 열 때 noteLessonViewed(id) — 이 기기(localStorage)에 최근 순서로 8개까지.
//  순수 함수(브라우저·네트워크 없이 돈다)는 scripts/check-theme-puzzles.mjs가 검사한다. 불러오기·화면은 app/themePuzzles.jsx.
import { Chess } from "chess.js";
import { t } from "./i18n.js";

/* ── 레슨 → 테마 ── */
// 레슨별로 정한 것. 없는 레슨은 단계 기본값(STAGE_THEME), 오프닝 레파토리 레슨은 Lichess opening.
const T = (angles) => ({ angles });
const BY_LESSON = {
  // 규칙과 기초 이론
  r_check: T(["mateIn1"]), r_mate: T(["mateIn1"]), r_stalemate: T(["defensiveMove"]), r_draws: T(["defensiveMove"]),
  r_castle: T(["castling"]), r_enpassant: T(["enPassant"]), r_promotion: T(["promotion"]), r_values: T(["hangingPiece"]),
  o_center: T(["opening"]), o_develop: T(["opening"]), o_safety: T(["opening", "exposedKing"]), o_tempo: T(["opening"]),
  // 좋은 습관
  g_protect: T(["hangingPiece"]), g_candidate: T(["advantage"]), g_threat: T(["defensiveMove"]), t_counting: T(["hangingPiece"]),
  g_trade: T(["advantage"]), g_activity: T(["middlegame"]), g_rooks: T(["rookEndgame"]),
  // 작은 부정확
  i_twice: T(["opening"]), i_earlyqueen: T(["opening"]), i_kingpawns: T(["exposedKing"]), i_passive: T(["middlegame"]),
  st_badbishop: T(["bishopEndgame"]), st_doubled: T(["pawnEndgame"]), st_isolated: T(["middlegame"]),
  // 흔한 실수
  t_hanging: T(["hangingPiece"]), x_ignore: T(["defensiveMove"]), x_scholar: T(["attackingF2F7"]), x_f7: T(["attackingF2F7"]),
  x_greedy: T(["hangingPiece", "trappedPiece"]), x_recapture: T(["intermezzo"]), o_trap: T(["opening", "trappedPiece"]),
  // 치명적인 실수
  z_foolsmate: T(["mateIn1", "attackingF2F7"]), m_backrank: T(["backRankMate"]), t_trapped: T(["trappedPiece"]),
  z_queenhang: T(["hangingPiece"]), z_forksq: T(["fork"]), z_stalemate: T(["defensiveMove"]), z_holes: T(["exposedKing", "kingsideAttack"]),
  // 놓치면 안 되는 기회
  n_free: T(["hangingPiece"]), n_mate1: T(["mateIn1"]), n_checks: T(["mateIn2"]), n_punish: T(["advantage", "crushing"]), n_promo: T(["promotion", "advancedPawn"]),
  // 기본 전술
  t_fork: T(["fork"]), t_pin: T(["pin"]), t_skewer: T(["skewer"]), t_discovered: T(["discoveredAttack"]),
  t_double: T(["fork"]), t_removal: T(["capturingDefender"]), t_doublecheck: T(["doubleCheck"]), t_decoy: T(["attraction"]),
  t_deflection: T(["deflection"]), t_overload: T(["deflection", "capturingDefender"]), t_intermezzo: T(["intermezzo"]),
  t_xray: T(["xRayAttack"]), t_interference: T(["interference"]),
  // (v0.7.9) 계산과 조합
  c_mate2: T(["mateIn2"]), c_quiet: T(["quietMove", "mateIn2"]), c_mate3: T(["mateIn3"]), c_sac: T(["sacrifice", "mateIn2"]), c_defense: T(["defensiveMove"]),
  // 전략과 계획
  st_openfile: T(["rookEndgame", "middlegame"]), st_seventh: T(["rookEndgame"]), st_outpost: T(["middlegame"]), st_passed: T(["advancedPawn"]),
  st_space: T(["middlegame", "quietMove"]), st_goodtrade: T(["advantage"]), st_prophylaxis: T(["quietMove", "defensiveMove"]), st_kingattack: T(["kingsideAttack"]),
  // 정확한 엔드게임
  m_queen: T(["queenEndgame", "mateIn2"]), m_ladder: T(["mateIn2"]), e_rookmate: T(["rookEndgame", "mateIn2"]),
  e_square: T(["pawnEndgame"]), e_opposition: T(["pawnEndgame", "zugzwang"]), e_keysquare: T(["pawnEndgame"]), e_activeking: T(["pawnEndgame"]),
  e_rookbehind: T(["rookEndgame"]), e_cutoff: T(["rookEndgame"]), e_promote: T(["promotion", "pawnEndgame"]),
  e_lucena: T(["rookEndgame"]), e_philidor: T(["rookEndgame", "defensiveMove"]), e_perpetual: T(["equality"]),
  // 희생과 메이트 패턴
  m_smothered: T(["smotheredMate"]), m_arabian: T(["arabianMate"]), m_h7: T(["kingsideAttack", "sacrifice"]),
  m_corridor: T(["backRankMate", "mateIn2"]), m_boden: T(["bodenMate"]), m_epaulette: T(["dovetailMate", "mateIn2"]),
  m_anastasia: T(["anastasiaMate"]), t_breakthrough: T(["advancedPawn", "pawnEndgame"]), b_greek: T(["kingsideAttack", "sacrifice"]),
  b_legal: T(["attackingF2F7", "opening"]), b_queensac: T(["sacrifice", "mateIn2"]), b_exchsac: T(["sacrifice"]),
};
const STAGE_THEME = {
  s_rules: T(["mateIn1"]), s_good: T(["hangingPiece"]), s_inacc: T(["middlegame"]), s_mistake: T(["hangingPiece"]),
  s_blunder: T(["hangingPiece"]), s_miss: T(["advantage"]), s_tactic: T(["fork"]), s_calc: T(["mateIn2"]), s_plan: T(["advantage"]),
  s_endgame: T(["endgame"]), s_brill: T(["sacrifice"]), s_rep: T(["opening"]),
};
export const LESSON_THEME_IDS = Object.keys(BY_LESSON);

/** 레슨 → { angles }. lesson: allLessons()의 항목(id·stage·motif). */
export function lessonTheme(lesson) {
  if (!lesson) return null;
  if (lesson.motif) return T(["opening"]);
  return BY_LESSON[lesson.id] || STAGE_THEME[lesson.stage] || T(["advantage"]);
}

/* ── 테마 이름(화면) ── */
const ANGLE_LABEL = {
  fork: () => t("포크"), pin: () => t("핀"), skewer: () => t("스큐어"), discoveredAttack: () => t("디스커버드 공격"), doubleCheck: () => t("이중 체크"), hangingPiece: () => t("행잉 피스"),
  trappedPiece: () => t("갇힌 기물"), capturingDefender: () => t("수비수 제거"), deflection: () => t("디플렉션"), attraction: () => t("유인"), clearance: () => t("길 비우기"), interference: () => t("차단"),
  intermezzo: () => t("사잇수"), xRayAttack: () => t("투시"), sacrifice: () => t("희생"), quietMove: () => t("조용한 수"), defensiveMove: () => t("디펜시브 무브"), zugzwang: () => t("수 강제"),
  exposedKing: () => t("노출된 킹"), kingsideAttack: () => t("킹사이드 공격"), attackingF2F7: () => t("f2, f7 공격"), advancedPawn: () => t("전진한 폰"), promotion: () => t("프로모션"),
  underPromotion: () => t("하위 프로모션"), enPassant: () => t("앙파상"), castling: () => t("캐슬링"), backRankMate: () => t("백랭크 메이트"), smotheredMate: () => t("스모더드 메이트"),
  arabianMate: () => t("아라비안 메이트"), bodenMate: () => t("보덴 메이트"), anastasiaMate: () => t("아나스타샤 메이트"), hookMate: () => t("훅 메이트"), doubleBishopMate: () => t("더블 비숍 메이트"),
  dovetailMate: () => t("도브테일 메이트"), mateIn1: () => t("1수 메이트"), mateIn2: () => t("2수 메이트"), mateIn3: () => t("3수 메이트"), mate: () => t("체크메이트"),
  endgame: () => t("엔드게임"), pawnEndgame: () => t("폰 엔드게임"), rookEndgame: () => t("룩 엔드게임"), queenEndgame: () => t("퀸 엔드게임"), bishopEndgame: () => t("비숍 엔드게임"),
  knightEndgame: () => t("나이트 엔드게임"), opening: () => t("오프닝"), middlegame: () => t("미들게임"), advantage: () => t("우위"), crushing: () => t("압도적 우세"), equality: () => t("균형"),
  short: () => t("짧은 퍼즐"), long: () => t("긴 퍼즐"),
};
export const angleLabel = (a) => (ANGLE_LABEL[a] ? ANGLE_LABEL[a]() : a);
export const ANGLE_LABEL_KEYS = Object.keys(ANGLE_LABEL);

/* ── 최근 본 레슨(이 기기) ── */
const RECENT_KEY = "oc_recent_lessons_v1";
export const RECENT_MAX = 8;
/** 순수: 최근 목록에 id를 맨 앞으로(중복 제거, 최대 RECENT_MAX개). */
export function pushRecent(list, id) {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return Array.isArray(list) ? list.slice(0, RECENT_MAX) : [];
  return [id, ...(Array.isArray(list) ? list : []).filter((x) => x !== id && typeof x === "string")].slice(0, RECENT_MAX);
}
export function loadRecentLessons() { try { const a = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(a) ? a.filter((x) => typeof x === "string").slice(0, RECENT_MAX) : []; } catch { return []; } }
const listeners = new Set();
export function onRecentLessonsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function noteLessonViewed(id) {
  try { const next = pushRecent(loadRecentLessons(), id); window.localStorage.setItem(RECENT_KEY, JSON.stringify(next)); listeners.forEach((fn) => { try { fn(next); } catch { /* 화면 쪽 오류는 무시 */ } }); } catch { /* 저장 실패해도 레슨은 계속 */ }
}

// 테마 중 레슨 개념과 꼭 맞지 않는 넓은 테마 — 이런 레슨은 "OpenChess 고유 테마"(레슨 이름)로 보여 준다.
const BROAD = new Set(["advantage", "crushing", "equality", "middlegame", "opening", "endgame", "defensiveMove", "short", "long", "mateIn1", "mateIn2", "mateIn3", "mate"]);
/** (v0.7.9) 레슨의 추가 학습 테마 — { lessonId, angle(테마 이름), own(고유 테마 여부) }. 정확히 맞는 테마가 없으면 own. */
export function themeOf(lesson) {
  const th = lessonTheme(lesson); if (!th) return null;
  const angle = th.angles[0];
  const own = !!lesson.motif || !BY_LESSON[lesson.id] || BROAD.has(angle) && !/mate/i.test(lesson.id);
  return { lessonId: lesson.id, angle, own };
}
// (v0.9.0, 사용자 요청) 풀 퍼즐이 없는 레슨 — 기물을 움직이는 법을 배우기 전이라 어떤 퍼즐도 풀 수 없다. 추가 학습 목록·완료 화면 버튼에서 뺀다.
export const NO_PUZZLE_LESSONS = new Set(["b_board"]);
export const lessonHasPuzzles = (lesson) => !!lesson && !NO_PUZZLE_LESSONS.has(lesson.id);
/** 최근 레슨들 → 퍼즐 묶음 목록 [{ lessonId, angle, own }] — (v0.7.9) 레슨마다 하나(모든 레슨이 고유 퍼즐 은행을 가진다), 최대 max개. */
export function recentThemeGroups(recentIds, lessonOf, max = 3) {
  const out = [], seen = new Set();
  for (const id of recentIds || []) {
    if (seen.has(id)) continue;
    const l = lessonOf(id); const g = lessonHasPuzzles(l) && !seen.has(l.id) ? themeOf(l) : null; if (!g) continue;
    seen.add(l.id); out.push(g);
    if (out.length >= max) break;
  }
  return out;
}

/* ── (v0.8.1, 사용자 요청) 레슨에 나온 포지션은 추가 학습 퍼즐로 다시 내지 않는다 ── */
// 포지션 키: 기물 배치 + 둘 차례(캐슬링·앙파상·수 번호는 무시 — 같은 판이면 같은 문제로 본다).
export const positionKey = (fen) => String(fen || "").split(" ").slice(0, 2).join(" ");
const playOn = (c, u) => { try { return !!c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; } };
/** 레슨(steps())에 나온 모든 포지션의 키 — 스텝의 시작 판 + 수 두기 수순(정답·응수)을 따라간 판. 레슨 객체가 없으면 빈 집합. */
export function lessonPositionKeys(lesson) {
  const keys = new Set();
  let steps = [];
  try { steps = lesson ? lesson.steps() : []; } catch { return keys; }
  for (const s of steps) {
    if (!s || !s.fen) continue;
    keys.add(positionKey(s.fen));
    if (s.kind !== "move" || !Array.isArray(s.line)) continue;
    let c; try { c = new Chess(s.fen); } catch { continue; }
    for (let j = 0; j < s.line.length; j++) {
      const g = s.line[j] || {}, u = g.hint || (g.goal && Array.isArray(g.goal.uci) ? g.goal.uci[0] : null) || (j === 0 ? s.hint : null);
      if (!u || !playOn(c, u)) break;
      keys.add(positionKey(c.fen()));
      if (!g.reply) continue;
      if (!playOn(c, g.reply)) break;
      keys.add(positionKey(c.fen()));
    }
  }
  return keys;
}
/** 퍼즐({ fen, sol: SAN[] })이 지나가는 판 중 하나라도 레슨에 나왔으면 true. */
export function puzzleHitsLesson(p, keys) {
  if (!p || !keys || !keys.size) return false;
  if (keys.has(positionKey(p.fen))) return true;
  let c; try { c = new Chess(p.fen); } catch { return false; }
  for (const san of p.sol || []) { try { if (!c.move(san)) break; } catch { break; } if (keys.has(positionKey(c.fen()))) return true; }
  return false;
}

/** 레슨 퍼즐 은행(src/data/lessonPuzzleBank.json)의 한 레슨 → 퍼즐 목록.
 *  행: [fen, "SAN SAN …", 출처, 정답 목록?, 직전 수 [두기 전 fen, san]?, 난이도?]. 출처 "r" = 실전 대국에서 나온 포지션, "b" = 기물 움직임·기본 메이트를 연습하려고 만든 포지션.
 *  (v0.9.0, 사용자 요청) 레슨까지 배운 것만으로 풀 수 있는 문제만 담는다 — 고르는 기준은 scripts/lessonPuzzleTools/README.md, 검사는 check-theme-puzzles. */
export function bankPuzzles(bank, lessonId) {
  const rows = (bank && bank[lessonId]) || [];
  return rows.map((r, k) => ({ id: "ob:" + lessonId + ":" + k, fen: r[0], sol: String(r[1]).split(" "), oks: Array.isArray(r[3]) ? r[3] : null, source: r[2] === "r" ? "game" : "theme", from: r[2] || "", prev: Array.isArray(r[4]) ? { fen: r[4][0], san: r[4][1] } : null, rating: null }));
}

/** 풀이 판정: 학습자 수(SAN)가 정답 sol[i]와 같으면 정답. 마지막 수가 메이트면 다른 메이트 수도 정답.
 *  (v0.7.9) oks: 학습자 수마다 받아 주는 SAN 목록(은행 퍼즐 — 목표가 "체크하기"처럼 정답이 여럿인 문제). 학습자 수는 sol의 짝수 번째. */
export function puzzleMoveOk(fen, played, sol, i, oks) {
  const strip = (s) => String(s || "").replace(/[+#!?]/g, "");
  if (strip(played) === strip(sol[i])) return true;
  const alt = oks && oks[Math.floor(i / 2)];
  if (Array.isArray(alt) && alt.some((x) => strip(x) === strip(played))) return true;
  // (v0.8.3) 체크메이트는 몇 번째 수든 언제나 정답 — 예전엔 마지막 수에서만 다른 메이트를 받아, 2수 메이트 퍼즐에서 곧바로 메이트를 둬도 오답이었다.
  if (i % 2 === 0) { try { const c = new Chess(fen); return !!c.move(played) && c.isCheckmate(); } catch { return false; } }
  return false;
}
