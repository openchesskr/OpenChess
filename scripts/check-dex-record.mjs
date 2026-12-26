/* (v0.9.0, 사용자 요청) 오프닝 도감 전적 칩 → 최근 대국 카드.
 *  · 칩은 버튼이고, 카드의 대국 줄은 집중 분석 유저 통계와 같은 부품(UserGameRow·adaptMyGame·ListPager)이어야 한다(복사본 금지)
 *  · 카드가 고르는 대국은 칩이 세는 방식(기호 뗀 수순 앞부분 일치, 양쪽 색 모두)과 같아야 한다
 *  실행: node scripts/check-dex-record.mjs (prebuild로 자동 실행) */
import { readFileSync } from "node:fs";
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const dex = rd("src/app/dex.jsx"), rec = rd("src/app/dexRecord.jsx"), an = rd("src/app/analysis.jsx");
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
ok(/<button type="button" data-rec-chip=\{it\.key\} onClick=\{\(\) => onRecord\(it\.key\)\}/.test(dex), "전적 칩이 버튼이 아님");
ok(/<DexNodesLayer [^\n]*onRecord=\{onRecord\}/.test(dex) && /<DexRecordCard [^\n]*games=\{chesscom\.games\}/.test(dex), "칩과 최근 대국 카드가 이어져 있지 않음");
ok(/import \{ UserGameRow, adaptMyGame \} from "\.\/analysis\.jsx"/.test(rec) && /<UserGameRow /.test(rec) && /<ListPager /.test(rec) && /export function UserGameRow\(/.test(an), "대국 줄이 집중 분석 유저 통계와 같은 부품이 아님");
ok(/stripSuffix\(g\.moves\[i\]\) === s/.test(rec) && !/g\.color ===/.test(rec), "카드의 대국 고르기가 칩이 세는 방식(prefixStats)과 다름");
ok(/const cardOpen = openKey \|\| recKey;/.test(dex) && /setOpenKey\(null\); setRecKey\(null\);/.test(dex), "최근 대국 카드가 뒤로가기로 닫히지 않음");
// (사용자 요청) 별도 창이 아니라 모식도 안, 블록 옆 말풍선 카드 — 수 카드와 같은 자리 계산(frozenCard·placeCard)·꼬리·닫힘 규칙
ok(!/createPortal|position: "fixed"/.test(rec) && /\{\.\.\.SCHEM_CARD\}/.test(rec) && /<CardTail /.test(rec) && /<CardTail /.test(dex), "최근 대국 카드가 모식도 안 말풍선 카드가 아님(별도 창 금지)");
ok(/\{frozenCard && frozenCard\.rec && \(\s*<DexRecordCard [\s\S]{0,700}?boxRef=\{cardElRef\}/.test(dex) && /if \(frozenCard\.rec\) onCloseRecord\(\)/.test(dex), "최근 대국 카드가 수 카드와 같은 자리 계산·닫힘 규칙을 쓰지 않음");
if (fails.length) { console.error("✗ check-dex-record 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✓ check-dex-record: 도감 전적 칩 → 최근 대국 카드(집중 분석과 같은 대국 줄)");
