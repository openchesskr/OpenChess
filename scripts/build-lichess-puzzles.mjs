#!/usr/bin/env node
// (v0.8.7 퍼즐 개편 7단계) Lichess 전술 퍼즐 반입 — PUZZLE_PLAN_v087.md 18절.
//  원본: https://database.lichess.org/lichess_db_puzzle.csv.zst (CC0). 받아 둔 파일(.csv 또는 .csv.zst)을 읽어
//  레이팅 구간(100)·테마가 고르게, 많이 풀리고 평이 좋은 문제만 골라 public/lichess-puzzles/에 조각 파일로 쓴다.
//    r{구간}.json   [[id, fen, movesUci, rating, themes, openingTags], ...]
//    openings.json  { 오프닝태그: [[id, 구간], ...] }   — "이 오프닝의 전술 퍼즐"
//    meta.json      출처·개수·구간별 개수
//  서버 레이팅용 표(lichess_puzzles)는 scripts/upload-lichess-puzzles.mjs가 이 조각 파일에서 올린다.
//
//  사용: node scripts/build-lichess-puzzles.mjs <lichess_db_puzzle.csv[.zst]> [--target 30000] [--out 폴더]
import { createReadStream, mkdirSync, writeFileSync, readdirSync, rmSync, openSync, readSync, closeSync } from "node:fs";
import { createInterface } from "node:readline";
import { createZstdDecompress } from "node:zlib";
import { spawn, execFileSync } from "node:child_process";
import { join } from "node:path";
import { lichessRowToPuzzle, LC_BAND, LC_MIN, LC_MAX, bandOf } from "../src/lib/lichessPuzzle.js";

const args = process.argv.slice(2);
const src = args.find((a, i) => !a.startsWith("--") && !["--target", "--out"].includes(args[i - 1]));
const TARGET = Number(args.includes("--target") ? args[args.indexOf("--target") + 1] : 30000);
if (!src) { console.error("사용: node scripts/build-lichess-puzzles.mjs <lichess_db_puzzle.csv[.zst]> [--target 30000]"); process.exit(2); }
const OUT = args.includes("--out") ? args[args.indexOf("--out") + 1] : join(new URL("..", import.meta.url).pathname, "public/lichess-puzzles");

// 품질 기준: 많이 풀리고(NbPlays), 평이 좋고(Popularity), 레이팅이 안정된(RatingDeviation) 문제. 너무 긴 수순은 뺀다.
const MIN_PLAYS = 300, MIN_POP = 80, MAX_RD = 85, MAX_PLIES = 12;
// 구간 안에서 테마가 고르게 — 문제마다 대표 테마 하나(앞에 있을수록 우선)
const PRIMARY = ["mateIn1", "mateIn2", "mateIn3", "mateIn4", "mateIn5", "smotheredMate", "backRankMate", "fork", "pin", "skewer", "discoveredAttack", "doubleCheck",
  "deflection", "attraction", "clearance", "interference", "intermezzo", "xRayAttack", "sacrifice", "capturingDefender", "trappedPiece", "hangingPiece",
  "quietMove", "defensiveMove", "zugzwang", "promotion", "underPromotion", "advancedPawn", "exposedKing", "attackingF2F7", "kingsideAttack", "queensideAttack"];
const primaryOf = (themes) => PRIMARY.find((p) => themes.includes(p)) || "other";
const KEEP = 400;   // (구간, 테마)마다 후보 상한

const buckets = new Map();   // band → Map(theme → rows[])
let seen = 0, passed = 0;
// Lichess 파일은 앞에 zstd "건너뛰는 프레임"(마법수 0x184D2A50~5F)을 둔다 — Node의 zstd 해제기는 이를 모르므로 그만큼 건너뛰고 읽는다.
let start = 0;
if (src.endsWith(".zst")) {
  const fd = openSync(src, "r"), h = Buffer.alloc(8);
  for (;;) { if (readSync(fd, h, 0, 8, start) < 8) break; const magic = h.readUInt32LE(0); if ((magic & 0xFFFFFFF0) !== 0x184D2A50) break; start += 8 + h.readUInt32LE(4); }
  closeSync(fd);
}
const input = createReadStream(src, { start });
// zstd 명령이 있으면 그것으로 푼다(파일 중간의 건너뛰는 프레임까지 처리). 없으면 Node 해제기(앞쪽 건너뛰는 프레임만 처리 가능).
let zproc = null;
if (src.endsWith(".zst")) { try { execFileSync("zstd", ["--version"], { stdio: "ignore" }); zproc = spawn("zstd", ["-dc", src], { stdio: ["ignore", "pipe", "inherit"] }); } catch { zproc = null; } }
const stream = zproc ? zproc.stdout : src.endsWith(".zst") ? input.pipe(createZstdDecompress()) : input;
const rl = createInterface({ input: stream, crlfDelay: Infinity });
let header = null;
for await (const line of rl) {
  if (!header) { header = line.split(","); if (header[0] !== "PuzzleId") { console.error("CSV 머리글이 예상과 다름: " + line.slice(0, 120)); process.exit(1); } continue; }
  seen++;
  const c = line.split(",");   // 쉼표가 들어가는 칸이 없다(GameUrl·태그는 공백 구분)
  const [id, fen, moves, rating, rd, pop, plays, themes, , opening] = c;
  const r = Number(rating), nb = Number(plays);
  if (!(r >= LC_MIN && r < LC_MAX) || Number(rd) > MAX_RD || Number(pop) < MIN_POP || nb < MIN_PLAYS) continue;
  if (moves.split(" ").length > MAX_PLIES) continue;
  passed++;
  const th = themes.split(" ");
  const b = bandOf(r), p = primaryOf(th);
  if (!buckets.has(b)) buckets.set(b, new Map());
  const m = buckets.get(b);
  if (!m.has(p)) m.set(p, []);
  const arr = m.get(p);
  arr.push({ row: [id, fen, moves, r, themes, opening || ""], nb });
  if (arr.length > KEEP * 2) { arr.sort((a, b2) => b2.nb - a.nb); arr.length = KEEP; }
  if (seen % 500000 === 0) console.log(`· ${seen.toLocaleString()}행 읽음, 기준 통과 ${passed.toLocaleString()}`);
}
console.log(`· 전체 ${seen.toLocaleString()}행, 기준 통과 ${passed.toLocaleString()}`);

// 구간마다 같은 몫, 구간 안에서는 테마를 돌아가며 많이 풀린 순서로 뽑는다. 수가 불법인 행은 버린다.
const bands = [...buckets.keys()].sort((a, b) => a - b);
const perBand = Math.ceil(TARGET / Math.max(1, bands.length));
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const openings = {}, meta = { source: "Lichess puzzle database (CC0) https://database.lichess.org/#puzzles", license: "CC0 1.0", builtBy: "scripts/build-lichess-puzzles.mjs", builtAt: new Date().toISOString().slice(0, 10), count: 0, bands: {}, themes: {} };
let bad = 0;
for (const b of bands) {
  const m = buckets.get(b);
  const lists = [...m.entries()].map(([th, arr]) => [th, arr.sort((x, y) => y.nb - x.nb)]);
  const picked = []; let i = 0;
  while (picked.length < perBand && lists.some(([, a]) => a.length > i)) {
    for (const [th, a] of lists) {
      if (picked.length >= perBand) break;
      const it = a[i]; if (!it) continue;
      if (!lichessRowToPuzzle(it.row)) { bad++; continue; }
      picked.push(it.row); meta.themes[th] = (meta.themes[th] || 0) + 1;
    }
    i++;
  }
  writeFileSync(join(OUT, `r${b}.json`), JSON.stringify(picked));
  meta.bands[b] = picked.length; meta.count += picked.length;
  for (const row of picked) {
    const tags = String(row[5] || "").split(" ").filter(Boolean).slice(0, 2);
    for (const tg of tags) { (openings[tg] ||= []); if (openings[tg].length < 80) openings[tg].push([row[0], b]); }
  }
}
writeFileSync(join(OUT, "openings.json"), JSON.stringify(openings));
writeFileSync(join(OUT, "meta.json"), JSON.stringify(meta, null, 1));
console.log(`✔ ${meta.count.toLocaleString()}문제(구간 ${bands.length}개, 구간당 ≤${perBand}), 오프닝 태그 ${Object.keys(openings).length}개, 불법 수로 버림 ${bad} → ${OUT}`);
console.log(`  파일: ${readdirSync(OUT).length}개`);
