#!/usr/bin/env node
/** 플레이 탭 메인 퍼즐 경로 데이터(src/data/puzzlePath.json)를 만든다.
 *  (v0.9.0, 사용자 요청) 테마 24개 × 단계 8개 × 문제 12개 = 2304문제. 예전(v0.8.3)에는 5장 × 6단계 × 5문제.
 *  재료
 *   ① 예전 150문제(실제 마스터 대국의 체크메이트, m1·m2·sac·m3·m4): 풀이 기록이 문제 id(포지션 해시)로 남아 있어 그대로 두고, 원래 있던 단계의 앞자리에 넣는다.
 *   ② Lichess 공개 퍼즐 DB(database.lichess.org, CC0): 많이 풀렸고 평가가 좋은 문제만, 테마 태그가 그 장에 꼭 맞는 것만 고른다.
 *  단계가 오를수록 레이팅이 오른다(장마다 후보 레이팅의 낮은 쪽~높은 쪽을 고르게 나눈다). 같은 포지션은 한 번만 나온다.
 *  형식: [장 id, [[fen, "uci …", 레이팅|0, 마스터 대국 출처?], …]] — 수순이 짝수 개면 첫 수는 상대의 직전 수(풀기 전에 움직여 보여 준다), 홀수 개면 바로 푸는 쪽 차례.
 *  실행: zstd -dc lichess_db_puzzle.csv.zst | node scripts/build-puzzle-path.mjs   (DB는 id 순이라 앞부분만 받아도 고른 표본이다)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Chess } from "chess.js";
import { parseFenFull } from "../src/lib/chessRules.js";
import { isSacrifice } from "../src/lib/moveQuality.js";
import { PATH_CHAPTERS, PATH_LEVELS, PATH_PER } from "../src/lib/puzzlePathChapters.js";

const OUT = new URL("../src/data/puzzlePath.json", import.meta.url);
const NEED = PATH_LEVELS * PATH_PER, KEEP = 6000;
const MATE = { m1: ["mateIn1", 1], m2: ["mateIn2", 2], sac: ["sacrifice", 0], m3: ["mateIn3", 3], m4: ["mateIn4", 4] };
// 한 문제에 전술이 여럿 섞이면 어느 장의 문제인지 흐려진다 — 아래 전술 태그 중 그 장의 것 하나만 달린 문제를 먼저 쓴다.
const TACTICS = new Set(["hangingPiece", "fork", "pin", "skewer", "backRankMate", "discoveredAttack", "capturingDefender", "deflection", "attraction", "doubleCheck", "sacrifice", "trappedPiece", "intermezzo",
  "smotheredMate", "advancedPawn", "promotion", "xRayAttack", "clearance", "interference", "quietMove", "defensiveMove", "zugzwang", "exposedKing", "enPassant", "underPromotion"]);
const ALLOW = { advancedPawn: ["promotion"], pawnEndgame: ["advancedPawn", "promotion", "zugzwang", "quietMove"], doubleCheck: ["discoveredAttack", "discoveredCheck"], sac: [], smotheredMate: ["sacrifice", "attraction"], attraction: ["sacrifice"], clearance: ["sacrifice"], xRayAttack: ["sacrifice"] };

const pool = Object.fromEntries(PATH_CHAPTERS.map((c) => [c, { pure: [], mixed: [] }]));
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
const playAll = (fen, ucis) => { const c = new Chess(fen), sans = []; for (const u of ucis) { let m = null; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }); } catch { m = null; } if (!m) return null; sans.push({ san: m.san, before: m.before }); } return { c, sans }; };

let seen = 0;
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  const f = line.split(",");
  if (f.length < 8 || f[0] === "PuzzleId") continue;
  seen++;
  const rating = +f[3], dev = +f[4], pop = +f[5], plays = +f[6], th = f[7].split(" ");
  if (!(dev <= 90) || !(pop >= 90) || !(plays >= 800) || !(rating >= 400 && rating <= 2700)) continue;
  const moves = f[2].split(" "), mine = moves.length / 2, isMate = th.includes("mate");
  if (!Number.isInteger(mine) || mine > 6) continue;
  for (const ch of PATH_CHAPTERS) {
    const mate = MATE[ch], tag = mate ? mate[0] : ch, p = pool[ch];
    if (!th.includes(tag) || p.pure.length >= KEEP) continue;
    if (ch === "sac") { if (!isMate || mine < 2 || mine > 3) continue; }
    else if (mate) { if (mine !== mate[1] || th.includes("sacrifice")) continue; }
    else if (isMate && !/Mate$/.test(ch)) continue;   // 전술 장에 체크메이트 문제는 섞지 않는다
    const extra = th.filter((x) => TACTICS.has(x) && x !== tag && !(ALLOW[ch] || []).includes(x)).length;
    const row = [f[1], f[2], rating];
    if (!extra) p.pure.push(row); else if (p.mixed.length < 2500) p.mixed.push(row);
  }
}

const old = Object.fromEntries(JSON.parse(readFileSync(OUT, "utf8")).map(([id, rows]) => [id, rows]));
const legacy = (id) => { const rows = old[id] || []; return rows.length === 30 ? Array.from({ length: 6 }, (_, l) => rows.slice(l * 5, l * 5 + 5)) : rows.length === NEED ? Array.from({ length: PATH_LEVELS }, (_, l) => rows.slice(l * PATH_PER, (l + 1) * PATH_PER).filter((r) => String(r[1]).split(" ").length % 2 === 1)) : []; };
const used = new Set();
for (const id of Object.keys(MATE)) legacy(id).flat().forEach((r) => used.add(key(r[0])));
const good = (ch, r) => {
  const k = key(r[0]); if (used.has(k)) return false;
  const g = playAll(r[0], r[1].split(" ")); if (!g) return false;
  if ((MATE[ch] || /Mate$/.test(ch)) && !g.c.isCheckmate()) return false;
  if (ch === "sac") { const p = parseFenFull(g.sans[1].before); if (/#/.test(g.sans[1].san) || !isSacrifice(p.board, g.sans[1].san, p.turn)) return false; }
  used.add(k); return true;
};
const out = [], report = [];
// 드문 테마부터 고른다(흔한 장이 드문 장의 문제를 먼저 가져가지 않게)
const picked = {};
for (const ch of [...PATH_CHAPTERS].sort((a, b) => pool[a].pure.length - pool[b].pure.length)) {
  const { pure, mixed } = pool[ch], base = pure.length >= NEED * 4 ? pure : [...pure, ...mixed];
  const list = base.sort((a, b) => a[2] - b[2] || (a[0] < b[0] ? -1 : 1));
  const keepOld = MATE[ch] ? legacy(ch) : [];
  if (list.length < NEED) { console.error("✘ " + ch + ": 후보 부족 " + list.length); process.exit(1); }
  const lo = list[Math.floor(list.length * 0.02)][2], hi = list[Math.floor(list.length * 0.98)][2], taken = new Array(list.length).fill(false), rows = [];
  for (let l = 0; l < PATH_LEVELS; l++) {
    const lv = (keepOld[l] || []).map((r) => [r[0], r[1], typeof r[2] === "number" ? r[2] : 0, r[3] || ""]), n = PATH_PER - lv.length, fresh = [];
    for (let i = 0; i < n; i++) {
      const want = lo + (hi - lo) * ((l + (i + 0.5) / n) / PATH_LEVELS);
      let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m][2] < want) a = m + 1; else b = m; }
      let got = null;
      for (let d = 0; d < list.length && !got; d++) for (const k of d ? [a - d, a + d] : [a]) if (k >= 0 && k < list.length && !taken[k]) { taken[k] = true; if (good(ch, list[k])) { got = list[k]; break; } }
      if (!got) { console.error("✘ " + ch + ": 쓸 수 있는 문제 부족"); process.exit(1); }
      fresh.push(got);
    }
    rows.push(...lv, ...fresh.sort((x, y) => x[2] - y[2]));
  }
  picked[ch] = rows; report.push(ch + " " + lo + "~" + hi + " (순수 " + pure.length + ", 섞임 " + mixed.length + ")");
}
for (const ch of PATH_CHAPTERS) out.push([ch, picked[ch]]);
writeFileSync(OUT, JSON.stringify(out));
console.log("✔ puzzlePath.json: DB " + seen + "문제에서 " + out.reduce((a, [, r]) => a + r.length, 0) + "문제\n  " + report.join("\n  "));
