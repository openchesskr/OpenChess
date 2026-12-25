#!/usr/bin/env node
/** (v0.8.9, 사용자 요청) 리뷰 코치(MEC) 문구는 한국어에서 존댓말로만 쓴다 — 문장이 "-다"로 끝나면 "-니다"여야 한다(반말·평어체 "~이다, ~한다, ~남았다" 금지).
 *   명사로 끝나는 짧은 문구(개조식)는 괜찮다. 실행: node scripts/check-coach-tone.mjs (prebuild로 자동 실행)
 */
import { readFileSync, readdirSync } from "node:fs";
const root = new URL("../", import.meta.url), rd = (p) => readFileSync(new URL(p, root), "utf8");
const files = ["src/app/common.jsx", "src/app/review.jsx", "src/app/reviewCoachCopy.js", "src/components/legacyCommentary.jsx",
  ...readdirSync(new URL("src/lib/", root)).filter((f) => /^(mec\w*|mistakeWhy|moveKeywords|growthAnalysis|moveQuality)\.js$/.test(f)).map((f) => "src/lib/" + f)];
export const plainEnding = (text) => text.split(/(?<=[.!?])\s+/).find((s) => { const z = s.trim().replace(/[.!?]+$/, "").replace(/\s*\([^)]*\)$/, ""); return /[가-힣]다$/.test(z) && !/니다$/.test(z); }) || null;
const fails = []; let n = 0;
for (const f of files) for (const m of rd(f).matchAll(/\btx?\("((?:[^"\\]|\\.)*)"/g)) {
  n++; const bad = plainEnding(m[1]);
  if (bad) fails.push(f + ":" + (rd(f).slice(0, m.index).split("\n").length) + " " + bad);
}
if (!plainEnding("메이트까지 3수 남았다.") || !plainEnding("강제 수순이다. 끝") || plainEnding("좋은 수입니다. 이어집니다.")) fails.push("검사 자체가 반말을 가려내지 못함");
if (files.length < 8 || n < 500) fails.push("검사 대상이 너무 적음(" + files.length + "개 파일, " + n + "개 문구)");
if (fails.length) { console.error("✗ 코치 문구 존댓말 검사 실패:"); fails.forEach((x) => console.error("  · " + x)); process.exit(1); }
console.log("✓ coach tone check: " + files.length + "개 파일 " + n + "개 문구 모두 존댓말 또는 명사형");
