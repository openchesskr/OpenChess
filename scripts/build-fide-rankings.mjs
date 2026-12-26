#!/usr/bin/env node
/** (v0.6.3) FIDE 상위 100명(오픈) 스탠다드·래피드·블리츠 순위 → src/data/fideRankings.json
 *  출처: https://ratings.fide.com/a_top.php (list=open · men_rapid · men_blitz — FIDE 사이트의 "Top 100 Players" 표).
 *  FIDE는 불렛 레이팅을 발표하지 않는다. 도감 "마스터" 모식도 남쪽 세 갈래(스탠다드·래피드·블리츠)가 이 파일을 쓴다.
 *  실행: node scripts/build-fide-rankings.mjs  (매달 FIDE 목록이 갱신된 뒤 다시 실행 · 네트워크 필요 — prebuild에는 넣지 않는다). (v0.9.1) 사이트에는 update-live-data.mjs가 매일 받은 더 최근 목록이 우선 보인다
 *  항목: [순위, FIDE ID, "성, 이름", 국가 코드, 레이팅, 출생 연도] */
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";   // curl — 프록시 환경 변수·인증서를 그대로 따른다(Node fetch는 따르지 않는다)
import { fetchFide } from "./lib/fideTop.mjs";

const out = await fetchFide((url) => execFileSync("curl", ["-sSf", "-m", "40", url], { encoding: "utf8", maxBuffer: 20e6 }));
for (const [key, rows] of Object.entries(out.lists)) console.log(key.padEnd(9), out.month, "1위", rows[0][2], rows[0][4], "· 100위", rows[99][2], rows[99][4]);
writeFileSync(new URL("../src/data/fideRankings.json", import.meta.url), JSON.stringify(out) + "\n");
console.log("→ src/data/fideRankings.json");
