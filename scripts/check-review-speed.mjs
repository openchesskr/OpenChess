#!/usr/bin/env node
/** (v0.7.1) 리뷰 속도 3단계·빠른 리뷰 검사(src/lib/prefs.js, App.jsx, review.jsx).
 *   · 더 빠르게 15 / 평균 20 / 더 정확하게 25, 빠른 리뷰는 속도와 상관없이 15
 *   · 평균의 depth가 common.jsx REVIEW_DEPTH와 같다(공유 캐시·퍼포먼스 레이팅이 이 깊이를 기준으로 한다)
 *   · 옛 저장값 이전: 옛 "fast"(=depth 20)는 "평균"으로, 옛 "accurate"는 그대로 — 업데이트만으로 리뷰가 얕아지지 않게
 *   · 빠른 리뷰면 App이 Lite 엔진으로 부팅하고, 리뷰는 표준 깊이 미만 결과를 공유 캐시에 올리지 않는다
 *  npm run build 전에 prebuild로 자동 실행된다. 실행: node scripts/check-review-speed.mjs
 */
import { readFileSync } from "node:fs";
const common0 = readFileSync(new URL("../src/app/common.jsx", import.meta.url), "utf8");
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
const P = await import("../src/lib/prefs.js");
const fails = [];
const eq = (label, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(label + ": " + JSON.stringify(got) + " ≠ " + JSON.stringify(want)); };

eq("속도별 depth", P.REVIEW_SPEED_DEPTH, { fast: 15, normal: 20, accurate: 25 });
eq("빠른 리뷰는 15 고정", P.REVIEW_SPEEDS.map((s) => P.reviewDepthFor(s, true)), [15, 15, 15]);
eq("빠른 리뷰 끄면 선택한 속도", P.REVIEW_SPEEDS.map((s) => P.reviewDepthFor(s, false)), [15, 20, 25]);
eq("모르는 값은 평균", P.reviewDepthFor("weird", false), 20);
eq("빠른 리뷰 엔진", P.QUICK_REVIEW_ENGINE, "lite");   // (v0.8.0, 사용자 요청) Stockfish 18 Lite
// (v0.7.2) 빠른 리뷰는 포지션당 시간 상한도 표준(REVIEW_MOVETIME_MS)보다 짧아야 하고, 너무 짧아 depth 15를 못 채우지 않도록 하한을 둔다
const mt = /export const REVIEW_MOVETIME_MS = (\d+);/.exec(common0);
eq("빠른 리뷰 시간 상한 < 표준", P.QUICK_REVIEW_MOVETIME_MS < (mt ? Number(mt[1]) : 0) && P.QUICK_REVIEW_MOVETIME_MS >= 400, true);
const common = readFileSync(new URL("../src/app/common.jsx", import.meta.url), "utf8");
const m = /export const REVIEW_DEPTH = (\d+);/.exec(common);
eq("평균 depth = REVIEW_DEPTH", P.REVIEW_SPEED_DEPTH.normal, m ? Number(m[1]) : null);

// 저장값 이전
store.clear(); eq("처음이면 평균", P.loadReviewSpeedPref(), "normal");
store.clear(); store.set("occ_review_speed_pref", "fast"); eq("옛 fast(=20) → 평균", P.loadReviewSpeedPref(), "normal");
store.clear(); store.set("occ_review_speed_pref", "accurate"); eq("옛 accurate 유지", P.loadReviewSpeedPref(), "accurate");
store.clear(); P.saveReviewSpeedPref("fast"); eq("새 fast 저장·복원", P.loadReviewSpeedPref(), "fast");
store.clear(); store.set("occ_review_speed_pref", "accurate"); P.saveReviewSpeedPref("fast"); eq("새 값이 옛 값보다 우선", P.loadReviewSpeedPref(), "fast");
store.clear(); eq("빠른 리뷰 기본 꺼짐", P.loadQuickReviewPref(), false);
P.saveQuickReviewPref(true); eq("빠른 리뷰 저장", P.loadQuickReviewPref(), true);

// 연결(정적 검사)
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
if (!/const activeEnginePref = quickReview \? QUICK_REVIEW_ENGINE : enginePref;/.test(app) || !/useEngine\(activeEnginePref\)/.test(app)) fails.push("App.jsx: 빠른 리뷰일 때 Lite 엔진으로 부팅하는 연결이 없음");
if (!/quick=\{quickReview\}/.test(app)) fails.push("App.jsx: ReviewPage에 quick이 전달되지 않음");
const rv = readFileSync(new URL("../src/app/review.jsx", import.meta.url), "utf8");
if (!/const reviewDepth = reviewDepthFor\(reviewSpeed, quick\);/.test(rv)) fails.push("review.jsx: 리뷰 depth를 reviewDepthFor로 정하지 않음");
if ((rv.match(/reviewDepth >= REVIEW_DEPTH/g) || []).length < 2) fails.push("review.jsx: 표준 깊이 미만 결과를 공유 캐시에 올리지 않는 조건이 빠짐");
// (v0.8.1, 사용자 요청 "빠른 리뷰를 더 빠르게, 특히 모바일") 빠른 리뷰 최적화가 연결돼 있는지
const cm = readFileSync(new URL("../src/app/common.jsx", import.meta.url), "utf8");
if (!/export async function analyzeGame\(fullSans, engine, depth, onProgress, movetime = 250, onMove, fenRoot, opts = null\)/.test(cm)) fails.push("common.jsx: analyzeGame이 opts(quick)를 받지 않음");
if (!/const mt = light \? /.test(cm) || !/lightCount \* QUICK_BOOK_MT_MULT/.test(cm)) fails.push("common.jsx: 빠른 리뷰의 이론 수 구간 단축·예산 차감이 빠짐");
if (!/Math\.min\(quick \? QUICK_MULTIPV : 3, legalCounts\[i\]\)/.test(cm)) fails.push("common.jsx: 빠른 리뷰 MultiPV 2가 빠짐(일반 리뷰는 3)");
if (!/fenRoot, \{ quick: !!quick, foreground: true, cancelled: closed/.test(rv) || !/setTimeout\(push, 150\)/.test(rv)) fails.push("review.jsx: 빠른 리뷰 옵션 전달·부분 결과 다시 그리기 묶음이 빠짐");
const ar = readFileSync(new URL("../src/app/autoReview.js", import.meta.url), "utf8");
if (!/\{ quick: !!quick, background: true \}\)/.test(ar)) fails.push("autoReview.js: 성장 분석 자동 리뷰에 빠른 리뷰 옵션이 전달되지 않음");

// (v0.8.9, 사용자 요청 "정확도 손실 없이 더 빨리") 깊이·후보 수·시간 상한은 그대로, 낭비만 없앤 최적화가 연결돼 있는지
if (!/const useMain = !!\(dedicated\.length && quick && opts\.foreground/.test(cm)) fails.push("common.jsx: 빠른 리뷰에서 쉬고 있는 메인 엔진을 함께 쓰지 않음");
if (!/if \(background\) await foregroundIdle\(\)/.test(cm)) fails.push("common.jsx: 백그라운드 자동 리뷰가 사용자가 기다리는 리뷰에 자리를 내주지 않음");
if (!/if \(p0 && \(p0\.depth >= depth \|\| p0\.settled\)\)/.test(cm)) fails.push("common.jsx: 정해진 깊이까지 다 보지 못한 평가까지 재사용함(정확도 손실)");
// 이미 분석된 대국도 2~3초 연출을 거친다(빠른 리뷰·일반 리뷰)
const qi = readFileSync(new URL("../src/components/QuickReviewIntro.jsx", import.meta.url), "utf8");
const num = (src, k) => { const x = new RegExp("\\b" + k + " = (\\d+)").exec(src); return x ? Number(x[1]) : NaN; };
const qMs = num(qi, "CACHED_STAGE_MS") * 3 + num(qi, "FINALE_MS") + num(qi, "LEAVE_MS"), nMs = num(rv, "REVEAL_CACHED_MS") + num(rv, "REVEAL_CACHED_HOLD_MS");
if (!(qMs >= 2000 && qMs <= 3000)) fails.push("QuickReviewIntro: 이미 분석된 대국의 연출이 2~3초가 아님: " + qMs + "ms");
if (!(nMs >= 2000 && nMs <= 3000) || !/cached=\{cachedEntry\}/.test(rv)) fails.push("review.jsx: 이미 분석된 대국의 일반 리뷰 연출이 2~3초가 아님: " + nMs + "ms");
if (!(num(qi, "DONE_STAGE_MS") <= 400 && num(qi, "FINALE_MS") <= 600)) fails.push("QuickReviewIntro: 분석이 끝난 뒤에도 연출이 오래 붙잡음");

// (v0.9.5) 답이 굳은 포지션만 일찍 멈춘다(빠른 리뷰만) — 최선수가 바뀌거나 평가가 흔들리면 끝까지 본다
const E = await import("../src/lib/reviewEarlyStop.js");
const H = (from, to, f) => Array.from({ length: to - from + 1 }, (_, i) => ({ depth: from + i, best: "e2e4", cp: 30, second: 20, ...(f ? f(from + i) : null) }));
eq("답이 굳으면 calmDepth에서 멈춤", [E.shouldStopEarly(H(1, 11)), E.shouldStopEarly(H(1, 12))], [false, true]);
eq("차이가 뚜렷하면 minDepth에서 멈춤", [E.shouldStopEarly(H(1, 9, () => ({ cp: 300 }))), E.shouldStopEarly(H(1, 10, () => ({ cp: 300 })))], [false, true]);
eq("최선수가 바뀌면 계속", E.shouldStopEarly(H(1, 13, (d) => (d === 12 ? { best: "d2d4" } : null))), false);
eq("평가가 흔들리면 계속", E.shouldStopEarly(H(1, 13, (d) => ({ cp: d * 20 }))), false);
eq("한 수뿐인 포지션(2순위 없음)", E.shouldStopEarly(H(1, 12, () => ({ second: null }))), true);
if (!/const early = quick \? /.test(cm)) fails.push("common.jsx: 일반 리뷰까지 일찍 멈춤(빠른 리뷰에서만 해야 함)");
// (v0.9.5) 서포터 — 결제를 열기 전에는 모두 빠른 리뷰를 쓰고 광고가 없다. 연 뒤에는 서포터만
const S = await import("../src/lib/supporter.js");
eq("결제 전", [S.quickReviewAllowed(false, false), S.reviewAdsOn(false, false)], [true, false]);
eq("결제 후 무료", [S.quickReviewAllowed(false, true), S.reviewAdsOn(false, true)], [false, true]);
eq("결제 후 서포터", [S.quickReviewAllowed(true, true), S.reviewAdsOn(true, true)], [true, false]);
S.cacheSupporter("u1", "2030-01-01T00:00:00Z");
eq("구독 기한 저장은 본인, 기한 안에서만", [S.cachedSupporter("u1", Date.parse("2029-01-01")), S.cachedSupporter("u2", Date.parse("2029-01-01")), S.cachedSupporter("u1", Date.parse("2031-01-01"))], [true, false, false]);
if (!/const quickReview = quickReviewPref && quickReviewAllowed\(supporter\);/.test(app) || !/ads=\{reviewAdsOn\(supporter\)\}/.test(app)) fails.push("App.jsx: 빠른 리뷰와 광고가 구독 여부를 보지 않음");

if (fails.length) { console.error("✗ 리뷰 속도·빠른 리뷰 검사 실패:"); fails.forEach((x) => console.error("  · " + x)); process.exit(1); }
console.log("✓ review speed check: 15/20/25·빠른 리뷰 15 고정·Lite 엔진, 옛 저장값 이전, 공유 캐시는 표준 깊이 이상만, 빠른 리뷰 최적화(이론 구간 단축·MultiPV 2·다시 그리기 묶음) 연결");
