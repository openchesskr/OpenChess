#!/usr/bin/env node
/** (v0.9.5, BUG-376) 화면의 대국 종료 판정(src/lib/chessRules.js gameEndState)이 서버(chess.js)와 같은지 한 수씩 비교한다.
 *  둘이 다르면 서버는 무승부로 보는 대국이 화면에서 계속되거나, 화면만 끝나고 서버에는 진행 중으로 남는다.
 *   ① 이름난 포지션: 기물 부족의 모든 꼴과 메이트가 가능한 꼴, 50수, 캐슬링 권리와 앙파상이 다른 반복, 앙파상으로만 피하는 체크.
 *   ② 무작위 대국: 시작 위치와 기물이 적은 끝내기에서 끝까지 두며 모든 수마다 비교한다. */
import { Chess } from "chess.js";
import { flagEndState, gameEndState, parseFenFull, pvpStatusFromEnd, trackGame } from "../src/lib/chessRules.js";
const fails = [], seenKinds = {};
const server = (c) => c.isCheckmate() ? "checkmate" : c.isStalemate() ? "stalemate" : c.isInsufficientMaterial() ? "material" : c.isThreefoldRepetition() ? "threefold" : c.isDraw() ? "fifty" : null;
const root = (fen) => (fen ? parseFenFull(fen) : null);
function compare(sans, fen, c, tag, got = gameEndState(sans, root(fen)).end) {
  const want = server(c);
  if (want) seenKinds[want] = (seenKinds[want] || 0) + 1;
  if (want !== got && fails.length < 12) fails.push(tag + ": 서버 " + want + ", 화면 " + got + " / " + (fen ? fen + " " : "") + sans.slice(-12).join(" ") + " → " + c.fen());
  return want;
}
const play = (fen, line, want, tag) => { const c = fen ? new Chess(fen) : new Chess(); for (const s of line) c.move(s); const got = compare(line, fen, c, tag); if (got !== want) fails.push(tag + ": 기대 " + want + ", 서버 " + got); };
// ① 이름난 포지션
for (const [fen, want] of [["8/8/4k3/8/8/3K4/8/8 w - - 0 1", "material"], ["8/8/4k3/8/8/3KN3/8/8 w - - 0 1", "material"], ["8/8/4k3/8/8/3KB3/8/8 b - - 0 1", "material"], ["8/8/4kn2/8/8/3K4/8/8 w - - 0 1", "material"],
  ["8/8/4kb2/8/8/3KB3/8/8 w - - 0 1", "material"], ["8/8/4kb2/8/8/3K1B2/8/8 w - - 0 1", null], ["8/8/4k3/8/8/3KNN2/8/8 w - - 0 1", null], ["8/8/4k3/8/8/3KNB2/8/8 w - - 0 1", null], ["8/8/4kn2/8/8/3KN3/8/8 w - - 0 1", null],
  ["8/8/4k3/8/8/3KP3/8/8 w - - 0 1", null], ["8/8/4k3/8/8/3KR3/8/8 w - - 0 1", null]]) play(fen, [], want, "기물 부족");
play("7k/8/6Q1/8/8/8/8/K7 b - - 0 1", [], "stalemate", "스테일메이트");
play("7k/8/5KQ1/8/8/8/8/8 w - - 0 1", ["Qg7#"], "checkmate", "체크메이트");
play("8/8/8/4k3/4P3/8/8/4K1N1 b - - 0 1", ["Kxe4"], "material", "마지막 폰을 잡은 순간");
play(null, ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"], "threefold", "나이트 왕복");
play("r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1", ["Rb1", "Rb8", "Ra1", "Ra8", "Rb1", "Rb8", "Ra1", "Ra8"], null, "캐슬링 권리가 달라 아직 두 번");
play("4k3/2p5/8/8/3P4/8/8/4K2R b K - 98 80", ["Kd7", "Rh2"], "fifty", "50수 규칙");
play("8/8/8/1kp5/1p6/1P6/2P5/1K6 w - - 0 1", ["c4+"], null, "진행 중");
// ② 무작위 대국(고정 난수)
let s = 20261231; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, pick = (a) => a[Math.floor(rnd() * a.length)];
const STARTS = [[null, 25, 160], ["r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", 40, 90], ["4k3/pppp4/8/8/8/8/4PPPP/4K3 w - - 0 1", 60, 120], ["8/8/3k1b2/8/8/2B1K3/4p3/8 w - - 0 1", 30, 40], ["8/4k3/8/3n4/8/2P1K3/8/8 w - - 0 1", 30, 40], ["7k/8/8/8/8/8/R7/K7 w - - 60 90", 10, 60]];
let plies = 0;
for (const [fen, games, max] of STARTS) for (let g = 0; g < games; g++) {
  const c = fen ? new Chess(fen) : new Chess(), line = [], done = [], g2 = trackGame(root(fen));
  for (let i = 0; i < max; i++) {
    const ms = c.moves(); if (!ms.length) break;
    const h = done.at(-2), back = h && rnd() < 0.35 ? c.moves({ square: h.to, verbose: true }).find((m) => m.to === h.from) : null;   // 되돌아가기를 섞어 반복을 만든다
    const mv = c.move(back ? back.san : pick(ms)); done.push(mv); line.push(mv.san); g2.push(mv.san); plies++;
    if (compare(line, fen, c, "무작위", g2.end().end)) break;
  }
}
for (const k of ["checkmate", "stalemate", "material", "threefold", "fifty"]) if (!seenKinds[k]) fails.push(k + " 종료를 한 번도 시험하지 못함");
for (const k of ["stalemate", "threefold", "material", "fifty"]) if (pvpStatusFromEnd({ end: k }) !== "draw") fails.push(k + "가 서버에 무승부로 보고되지 않음");
// ③ 시간 초과: 상대에게 킹만 남았으면 이길 수 없으므로 무승부(서버 _pvp_resolve_timeout과 같은 규칙)
for (const [fen, loser, want] of [["8/8/4k3/8/8/3KQ3/8/8 w - - 0 1", "w", "material"], ["8/8/4k3/8/8/3KQ3/8/8 b - - 0 1", "b", "flag"], ["8/8/4kp2/8/8/3KQ3/8/8 w - - 0 1", "w", "flag"]]) { const r = flagEndState(parseFenFull(fen).board, loser); if (r.end !== want) fails.push("시간 초과 " + fen + ": " + r.end + " ≠ " + want); }
if (fails.length) { console.error("✖ check-game-end:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-game-end: 화면과 서버(chess.js)의 종료 판정이 무작위 " + plies + "수와 이름난 포지션에서 모두 같음 " + JSON.stringify(seenKinds));
