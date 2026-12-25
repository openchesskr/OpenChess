#!/usr/bin/env node
/**
 * (v0.8.7 퍼즐 개편 7단계) Lichess 전술 퍼즐 레이팅 표(lichess_puzzles) 채우기 — 서버 레이팅 계산(lichess_puzzle_result)에 필요한 id·레이팅만 올린다.
 *  public/lichess-puzzles/r*.json(scripts/build-lichess-puzzles.mjs가 만든 조각 파일)을 읽어 1000개씩 upsert한다. 기본은 미리보기(아무것도 쓰지 않음).
 *    SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/upload-lichess-puzzles.mjs [--apply]
 *  버전 종료 때 supabase-setup.sql을 실행한 뒤 한 번 돌린다(다시 돌려도 같은 값으로 덮어쓴다).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { lichessRowToPuzzle } from "../src/lib/lichessPuzzle.js";

const APPLY = process.argv.includes("--apply");
const DIR = fileURLToPath(new URL("../public/lichess-puzzles/", import.meta.url))   // (BUG-298) Windows 경로에서도 동작;
const rows = [];
for (const f of readdirSync(DIR).filter((x) => /^r\d+\.json$/.test(x))) for (const r of JSON.parse(readFileSync(join(DIR, f), "utf8"))) rows.push(r);
const bad = rows.filter((r, i) => i % 50 === 0 && !lichessRowToPuzzle(r));
if (bad.length) { console.error("✘ 변환되지 않는 행이 있어 중단:", bad.slice(0, 5).map((r) => r[0]).join(", ")); process.exit(1); }
const recs = rows.map((r) => ({ id: r[0], rating: Math.round(Number(r[3])), themes: String(r[4] || "").slice(0, 400), opening: String(r[5] || "").slice(0, 200) }));
console.log(`· ${recs.length.toLocaleString()}문제 (레이팅 ${Math.min(...recs.map((x) => x.rating))}~${Math.max(...recs.map((x) => x.rating))})`);
if (!APPLY) { console.log("미리보기만 했습니다. 실제로 올리려면 --apply"); process.exit(0); }
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) { console.error("SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 필요합니다"); process.exit(2); }
for (let i = 0; i < recs.length; i += 1000) {
  const res = await fetch(`${URL_}/rest/v1/lichess_puzzles?on_conflict=id`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(recs.slice(i, i + 1000)),
  });
  if (!res.ok) { console.error(`✘ ${i}번째 묶음 실패: ${res.status} ${(await res.text()).slice(0, 200)}`); process.exit(1); }
  process.stdout.write(`\r· ${Math.min(i + 1000, recs.length).toLocaleString()} / ${recs.length.toLocaleString()}`);
}
console.log("\n✔ lichess_puzzles 채움");
