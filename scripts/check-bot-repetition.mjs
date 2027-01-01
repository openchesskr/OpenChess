#!/usr/bin/env node
/** (v0.8.1, 사용자 제보) 3회 동형 반복 안전장치 — 엔진은 FEN만 보고 평가해 지나온 수순(반복 횟수)을 모른다.
 *  ① isRepetitionDraw: 지나온 수순으로 3회 동형 반복을 정확히 판정하는가
 *  ② gradeMoveKind repDraw: 유리한 쪽이 반복으로 비기는 마지막 수 — +1.0~+1.5 부정확한 수, +1.5 이상(메이트 포함) 실수, 그 밖·강제 수는 그대로
 *  ③ 봇(repetitionAwareScores): 반복을 완성하는 수는 0.00, 이기고 있을 때 반복 쪽으로 가는 수는 감점
 *  ④ 연결: 리뷰(analyzeGame)·실시간 채점(gradeMoveKindConfirmed)·분석 탭 후보 블록·봇 수 선택이 지나온 수순을 넘기는가
 *  실행: node scripts/check-bot-repetition.mjs (prebuild로 자동 실행) */
import { readFileSync } from "node:fs";
import { isRepetitionDraw, repetitionCountAfter, fenOfRoot } from "../src/lib/chessRules.js";
import { gradeMoveKind, repDrawKind, REP_DRAW_INACCURACY_CP, REP_DRAW_MISTAKE_CP } from "../src/lib/moveQuality.js";
import { repetitionAwareScores, REP_AWARE_MIN_ELO, REP_STEP_PENALTY_CP } from "../src/lib/botRepetition.js";
const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };

// ① 나이트 왕복: 시작 포지션이 처음·4수 뒤·8수 뒤 → 8번째 수(Ng8)가 3회째
const shuffle = ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1"];
ok(isRepetitionDraw(shuffle, "Ng8", null) === true, "나이트 왕복 두 번 뒤 Ng8이 3회 동형 반복으로 판정되지 않음");
ok(isRepetitionDraw(shuffle, "e5", null) === false, "반복이 아닌 수를 3회 동형 반복으로 판정");
ok(isRepetitionDraw(shuffle.slice(0, 3), "Ng8", null) === false && repetitionCountAfter(shuffle.slice(0, 3), "Ng8", null) === 2, "두 번째 반복을 3회로 셈");

// ② 등급 규칙
const g = (bestCp, extra = {}) => gradeMoveKind({ loss: 0, matched: false, bestCp, playedCp: bestCp, secondCp: bestCp - 10, san: "Ng8", repDraw: true, ...extra });
ok(REP_DRAW_INACCURACY_CP === 100 && REP_DRAW_MISTAKE_CP === 150, "반복 무승부 기준(+1.0 부정확 · +1.5 실수)이 사용자 요청과 다름");
ok(g(120) === "inaccuracy", "+1.2에서 반복으로 비기는 수가 부정확한 수가 아님: " + g(120));
ok(g(150) === "mistake" && g(320) === "mistake", "+1.5 이상에서 반복으로 비기는 수가 실수가 아님");
ok(g(1e5, { playedCp: 1e5 }) === "mistake", "메이트가 있는데 반복으로 비기는 수가 실수가 아님(승부 난 포지션 완화에 묻힘)");
ok(g(80) === gradeMoveKind({ loss: 0, matched: false, bestCp: 80, playedCp: 80, secondCp: 70, san: "Ng8" }), "+1.0 미만인데 반복 무승부로 등급을 바꿈");
ok(g(200, { secondCp: null }) !== "mistake", "다른 수가 없는 강제 수까지 실수로 매김");
ok(repDrawKind("blunder", 200, 0) === "blunder", "이미 블런더인 수를 실수로 올림");
ok(gradeMoveKind({ loss: 0, matched: false, bestCp: 200, playedCp: 200, secondCp: 190, san: "Ng8" }) !== "mistake", "repDraw가 없을 때도 등급이 바뀜");

// ③ 봇
const fen = fenOfRoot(null, shuffle);
const s1 = repetitionAwareScores([{ uci: "f6g8", cp: 300 }, { uci: "e7e5", cp: 250 }], { sans: shuffle, fenRoot: null }, fen);
ok(s1[0].cp === 0 && s1[0].repDraw && s1[1].cp === 250, "봇이 3회 동형 반복을 완성하는 수를 0.00으로 보지 않음");
const sh3 = shuffle.slice(0, 3), fen3 = fenOfRoot(null, sh3);
const s2 = repetitionAwareScores([{ uci: "f6g8", cp: 300 }, { uci: "e7e5", cp: 250 }], { sans: sh3, fenRoot: null }, fen3);
ok(s2[0].cp === 300 - REP_STEP_PENALTY_CP, "이기고 있을 때 반복 쪽으로 가는 수를 깎지 않음");
const s3 = repetitionAwareScores([{ uci: "f6g8", cp: -300 }, { uci: "e7e5", cp: -350 }], { sans: shuffle, fenRoot: null }, fen);
ok(s3[0].cp === 0, "지고 있을 때 반복 무승부(0.00)를 더 나은 결과로 보지 않음");
ok(repetitionAwareScores([{ uci: "e7e5", cp: 10 }], null, fen)[0].cp === 10, "지나온 수순이 없으면 점수를 바꾸면 안 됨");

// ④ 연결
const common = rd("src/app/common.jsx"), play = rd("src/app/play.jsx"), an = rd("src/app/analysis.jsx");
ok(/repDraw: repAfter\[i\]/.test(common) && /repAfter\[i\] = track\.count\(\) >= 3;/.test(common), "리뷰(analyzeGame)가 3회 동형 반복을 등급에 넘기지 않음");
ok(/winAfter = winPctFromCp\(repDrawn \? 0 : playedCp\)/.test(common), "리뷰 정확도가 반복 무승부를 0.00으로 계산하지 않음");
ok(/if \(args\.repDraw === undefined\) args = \{ \.\.\.args, repDraw: isRepetitionDraw\(/.test(common), "실시간 채점(gradeMoveKindConfirmed)이 반복 무승부를 판정하지 않음");
ok(/repDraw: !!sans && isRepetitionDraw\(sans, m\.san, null\)/.test(common) && (an.match(/repDraw: isRepetitionDraw\(/g) || []).length >= 2, "분석 탭 후보 블록·직접 둔 수가 반복 무승부를 판정하지 않음");
ok(/if \(elo >= REP_AWARE_MIN_ELO\) scored = repetitionAwareScores\(scored, history, fen\);/.test(play) && /pickBotMove\(engine, fen, botTier\.elo, botMoveMemoryRef\.current, botTier\.style, \{ sans: curSans, fenRoot \}\)/.test(play), "봇이 지나온 수순을 보고 반복을 피하지 않음");
ok(REP_AWARE_MIN_ELO <= 2000, "상위 봇(2000·2400·2700·KOKOA·MILKU)이 반복 회피 대상이 아님");
if (fails.length) { console.error("✗ check-bot-repetition 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✓ check-bot-repetition: 3회 동형 반복 판정 · 유리한 쪽 반복 무승부 등급(+1.0 부정확·+1.5 실수) · 상위 봇 반복 회피 · 리뷰/실시간/분석 탭 연결");
