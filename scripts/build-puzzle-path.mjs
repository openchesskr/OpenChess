#!/usr/bin/env node
/** (v0.8.3, 사용자 요청) 플레이 탭 "퍼즐" — 레슨처럼 단계마다 난이도가 오르는 메인 퍼즐 트리 데이터를 만든다.
 *  재료: src/data/attackPositions.json(실제 마스터 대국의 체크메이트 수순, 무한 체크메이트 게임과 같은 풀).
 *  장: ① 메이트 1수 ② 메이트 2수 ③ 희생으로 끝내기(첫 수가 기물 희생인 2~3수 메이트) ④ 메이트 3수 ⑤ 메이트 4수.
 *  장마다 LEVELS단계 × PER문제. 난이도 점수(공격 측이 둘 수 있는 체크 수·합법 수·기물 수)로 정렬한 뒤 고르게 뽑아 단계가 오를수록 어려워진다.
 *  결과: src/data/puzzlePath.json — [장 id, [[fen, "uci ...", 테마, 출처], ...]] (같은 입력이면 항상 같은 결과).
 *  실행: node scripts/build-puzzle-path.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { parseFenFull } from "../src/lib/chessRules.js";
import { isSacrifice } from "../src/lib/moveQuality.js";

export const LEVELS = 6, PER = 5;
const rows = JSON.parse(readFileSync(new URL("../src/data/attackPositions.json", import.meta.url), "utf8"));
const mateIn = (r) => (String(r[1]).split(" ").filter(Boolean).length + 1) / 2;
function score(r) {
  const c = new Chess(r[0]);
  const ms = c.moves({ verbose: true });
  const checks = ms.filter((m) => /[+#]/.test(m.san)).length;
  const pieces = r[0].split(" ")[0].replace(/[^a-zA-Z]/g, "").length;
  return checks * 3 + ms.length * 0.3 + pieces * 0.5 + mateIn(r) * 4;
}
function firstSan(r) { const c = new Chess(r[0]); const u = r[1].split(" ")[0]; const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }); return m && m.san; }
function sacFirst(r) {
  try { const p = parseFenFull(r[0]); const san = firstSan(r); return !!san && !/#/.test(san) && isSacrifice(p.board, san, p.turn); } catch { return false; }
}
const used = new Set();
function pick(list) {
  const scored = list.filter((r) => !used.has(r[0])).map((r) => [score(r), r]).sort((a, b) => a[0] - b[0] || (a[1][0] < b[1][0] ? -1 : 1));
  const n = LEVELS * PER, out = [];
  for (let i = 0; i < n; i++) {
    // 앞 5%~뒤 95% 구간을 고르게 — 너무 쉬운(체크 하나뿐) 극단과 너무 어지러운 극단은 뺀다
    const q = 0.05 + 0.9 * (i / (n - 1));
    let k = Math.min(scored.length - 1, Math.floor(q * scored.length));
    while (k < scored.length && used.has(scored[k][1][0])) k++;
    if (k >= scored.length) break;
    const r = scored[k][1]; used.add(r[0]); out.push(r);
  }
  return out;
}
const sac = rows.filter((r) => mateIn(r) >= 2 && mateIn(r) <= 3 && sacFirst(r));
const chapters = [
  ["m1", pick(rows.filter((r) => mateIn(r) === 1))],
  ["m2", pick(rows.filter((r) => mateIn(r) === 2 && !sac.includes(r)))],
  ["sac", pick(sac)],
  ["m3", pick(rows.filter((r) => mateIn(r) === 3 && !sac.includes(r)))],
  ["m4", pick(rows.filter((r) => mateIn(r) === 4))],
];
for (const [id, list] of chapters) if (list.length !== LEVELS * PER) { console.error("✘ 장 " + id + " 문제 수 부족: " + list.length); process.exit(1); }
writeFileSync(new URL("../src/data/puzzlePath.json", import.meta.url), JSON.stringify(chapters));
console.log("✔ puzzlePath.json: " + chapters.map(([id, l]) => id + " " + l.length).join(", ") + " (희생 후보 " + sac.length + ")");
