// (v0.8.5) 일일 퍼즐 미리보기 보드(소셜 탭 캐러셀 카드·오늘의 퍼즐 알림) — 첫 화면 번들(shell.jsx)에서도 쓰므로
//  전용 풀이 화면(app/dailyPuzzle.jsx, 학습 탭 풀이기까지 끌어옴)과 따로 둔다.
//  PGN 퍼즐은 시작 국면 직전 수(상대의 마지막 수)를 움직여 보이고, FEN 퍼즐은 시작 국면을 그대로 보인다(정답 수는 보이지 않는다).
//  보드 방향은 풀이자(시작 국면에서 둘 차례) 쪽.
import { useMemo } from "react";
import { AnimatedMove, Board } from "../app/common.jsx";
import { boardOfRoot, parseFenFull } from "../lib/chessRules.js";

export function dailyPreviewFlip(puzzle) { return !!(puzzle && puzzle.startFen && String(puzzle.startFen).split(" ")[1] === "b"); }
export function DailyPreviewBoard({ puzzle, size, loopMs = 2400 }) {
  const flip = dailyPreviewFlip(puzzle);
  const fenBoard = useMemo(() => {
    if (!puzzle || puzzle.setupSans || !puzzle.startFen) return null;
    try { return boardOfRoot(parseFenFull(puzzle.startFen), []); } catch { return null; }
  }, [puzzle && puzzle.startFen, puzzle && puzzle.setupSans]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (puzzle && puzzle.setupSans && puzzle.mistakeSan) return <AnimatedMove sans={puzzle.setupSans} san={puzzle.mistakeSan} size={size} loopMs={loopMs} flip={flip} />;
  if (fenBoard) return <Board board={fenBoard} size={size} flip={flip} showEval={false} interactive={false} />;
  return null;
}
