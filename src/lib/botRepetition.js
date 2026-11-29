// (v0.8.1, 사용자 제보) 상위 봇이 이기던 대국을 3회 동형 반복으로 비기지 않게 — 봇 후보 수 점수를 지나온 수순으로 다시 매기는 순수 함수(app/play.jsx pickBotMove가 쓴다).
// 엔진은 FEN 하나만 보고 평가해 반복 횟수를 모른다. 그래서 반복으로 비기는 수도 "여전히 이기는 수"로 점수가 나왔다.
import { parseFenFull, uciToSan, repetitionCountAfter } from "./chessRules.js";

export const REP_AWARE_MIN_ELO = 2000;
export const REP_STEP_PENALTY_CP = 60;
export function repetitionAwareScores(scored, history, fen) {
  if (!history || !Array.isArray(history.sans)) return scored;
  let pf = null; try { pf = parseFenFull(fen); } catch { pf = null; }
  if (!pf) return scored;
  const winning = Math.max(...scored.map((s) => s.cp)) >= 100;
  return scored.map((s) => {
    let san = null; try { san = uciToSan(pf.board, s.uci, pf.turn); } catch { san = null; }
    if (!san) return s;
    const n = repetitionCountAfter(history.sans, san, history.fenRoot || null);
    if (n >= 3) return { ...s, cp: 0, repDraw: true };
    if (n === 2 && winning) return { ...s, cp: s.cp - REP_STEP_PENALTY_CP };
    return s;
  });
}
