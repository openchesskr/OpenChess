#!/usr/bin/env node
/** (v0.9.2) 이미지 스캔(src/lib/boardScan)이 화면 캡처를 제대로 읽는지 실제로 돌려 본다.
 *   ① 스킨마다 한 장과 다른 사이트 모양: 보드 자리를 찾아 64칸을 모두 맞히고, 방향도 맞힌다. 새 스킨에 그림이 없으면 실패(모델도 다시 학습해야 한다).
 *   ② 보드가 없는 그림에서는 배치를 지어내지 않는다.
 *   ③ FEN 만들기: 캐슬링 권리, 뒤집기, 킹과 폰 검사.
 *  실행: node scripts/check-board-scan.mjs   그림과 모델 다시 만들기: scripts/board-scan/README.md */
import { readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
import { GENERAL, OPENCHESS, unpackWeights } from "../src/lib/boardScan/net.js";
import { flipSquares, looksFlipped, recognizeBoard, squaresProblem, squaresToFen } from "../src/lib/boardScan/recognize.js";
import { PIECE_IMG_SETS } from "../src/lib/theme.js";
const fails = [], ok = (c, m) => { if (!c) fails.push(m); }, bin = (f) => new Uint8Array(readFileSync(new URL("../src/lib/boardScan/" + f, import.meta.url))).buffer;
const nets = { general: unpackWeights(bin("general.bin"), GENERAL), openchess: unpackWeights(bin("openchess.bin"), OPENCHESS) };
const fixtures = JSON.parse(readFileSync(new URL("./board-scan/fixtures.json", import.meta.url))), cells = (f) => f.replace(/\d/g, (d) => "1".repeat(+d)).replace(/\//g, "");
for (const id of Object.keys(PIECE_IMG_SETS)) ok(fixtures.some((f) => f.name === "openchess-" + id), id + " 스킨의 검사용 그림이 없음. scripts/board-scan/README.md대로 모델을 다시 학습하고 그림을 만들 것");
ok(fixtures.some((f) => f.name.startsWith("wikipedia")) && fixtures.some((f) => f.name.startsWith("app-")), "다른 사이트 모양이나 실제 앱 화면의 그림이 없음");
for (const f of fixtures) {
  const r = recognizeBoard({ data: Float32Array.from(gunzipSync(Buffer.from(f.gz, "base64"))), width: f.w, height: f.h }, nets);
  if (!r) { fails.push(f.name + ": 보드를 찾지 못함"); continue; }
  const want = cells(f.fen), got = f.flip ? flipSquares(r.squares) : r.squares, bad = [...want].filter((c, i) => c !== got[i]).length;
  ok(bad === 0, f.name + ": 64칸 중 " + bad + "칸을 틀림"); ok(looksFlipped(r.squares) === f.flip, f.name + ": 보드 방향을 잘못 봄");
}
{ const w = 320, h = 480, data = new Float32Array(w * h); let s = 1; for (let i = 0; i < data.length; i++) { s = (s * 16807) % 2147483647; data[i] = 90 + (Math.floor((i / w) / 24) % 2) * 40 + (s % 30); }
  const r = recognizeBoard({ data, width: w, height: h }, nets); ok(!r || !r.reliable, "보드가 없는 그림을 확실하다고 읽음"); }
const start = cells("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR");
ok(squaresToFen(start, "w") === "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "FEN: " + squaresToFen(start, "w"));
ok(squaresToFen(cells("r3k3/8/8/8/8/8/8/4K2R"), "b") === "r3k3/8/8/8/8/8/8/4K2R b Kq - 0 1", "캐슬링 권리가 킹과 룩의 자리와 다름");
ok(flipSquares(flipSquares(start)) === start && looksFlipped(flipSquares(start)) && !looksFlipped(start), "뒤집기나 방향 판단이 틀림");
ok(squaresProblem(start) === null && squaresProblem("1".repeat(64)) === "king" && squaresProblem(cells("P3k3/8/8/8/8/8/8/4K3")) === "pawn", "둘 수 없는 배치를 걸러 내지 못함");
if (fails.length) { console.error("✖ check-board-scan:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-board-scan: 화면 " + fixtures.length + "장의 보드 자리, 64칸, 방향을 모두 맞힘");
