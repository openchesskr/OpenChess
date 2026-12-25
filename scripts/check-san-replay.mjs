#!/usr/bin/env node
/** (v0.8.9 BUG-303) 기보 재생이 체스 규칙과 맞는지 — 마스터 대국을 우리 재생기(chessRules.js)와 chess.js로 함께 두며 매 수 뒤의 배치를 비교한다.
 *   핀에 걸린 기물이 있으면 PGN은 구분 표시 없이 적는다(Nc3가 핀이면 g1 나이트의 수를 Ne2로). 예전엔 핀에 걸린 기물을 옮겨 그 뒤 보드가 전부 어긋났다.
 *   실행: node scripts/check-san-replay.mjs (prebuild로 자동 실행)
 */
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { sansToFen, sanSrc, startBoard, applySan, pinResolvedPly } from "../src/lib/chessRules.js";
import { usableReviewResult } from "../src/lib/moveQuality.js";
const fails = [];
const games = JSON.parse(readFileSync(new URL("../src/data/masterShowcase.json", import.meta.url), "utf8")).map((g) => [g.w + " - " + g.b, g.m.split(" ")]);
const PIN = "d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 c5 Ne2".split(" ");
games.push(["핀 예시(Nc3가 핀, Ne2는 g1 나이트)", PIN]);
let plies = 0, pinned = 0;
for (const [name, sans] of games) {
  const c = new Chess();
  if (pinResolvedPly(sans) >= 0) pinned++;
  for (let i = 0; i < sans.length; i++) {
    try { c.move(sans[i]); } catch { break; }   // chess.js도 못 읽는 기보는 거기까지만
    plies++;
    const got = sansToFen(sans.slice(0, i + 1)).split(" "), want = c.fen().split(" ");
    if (got[0] !== want[0] || got[1] !== want[1] || got[2] !== want[2]) { fails.push(name + ": " + (i + 1) + "번째 수 " + sans[i] + " 뒤 배치가 다름"); break; }
  }
}
if (pinned < 3) fails.push("핀으로 기물을 가리는 대국이 표본에 없음(" + pinned + "판) — 검사가 헛돌고 있음");
if (pinResolvedPly("e4 e5 Nf3 Nc6 Bb5 a6".split(" ")) !== -1) fails.push("pinResolvedPly: 핀과 상관없는 대국을 골라냄");
// 앱이 적는 표기(구분 표시 포함)도 그대로 읽힌다
let b = startBoard(); PIN.slice(0, -1).forEach((s, i) => { b = applySan(b, s, i % 2 ? "b" : "w"); });
if (JSON.stringify(sanSrc(b, "Nge2", "w").from) !== "[7,6]") fails.push("구분 표시가 있는 표기(Nge2)를 잘못 읽음");
// 고치기 전에 저장된 틀린 리뷰는 버리고, 새 결과(sr)와 상관없는 대국은 그대로 쓴다
const mk = (sans, sr) => ({ ...(sr ? { sr } : null), moves: sans.map((san) => ({ san, kind: "good" })) });
if (usableReviewResult(mk(PIN)) !== null) fails.push("usableReviewResult: 틀린 보드로 분석된 예전 결과를 버리지 않음");
if (!usableReviewResult(mk(PIN, 1)) || !usableReviewResult(mk(["e4", "e5"]))) fails.push("usableReviewResult: 정상 결과까지 버림");
if (fails.length) { console.error("✗ 기보 재생 검사 실패:"); fails.slice(0, 12).forEach((x) => console.error("  · " + x)); process.exit(1); }
console.log("✓ san replay check: " + games.length + "판 " + plies + "수를 chess.js와 대조해 모두 일치(핀으로 기물을 가리는 대국 " + pinned + "판 포함)");
