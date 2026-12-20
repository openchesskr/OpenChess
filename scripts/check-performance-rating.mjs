#!/usr/bin/env node
/** (v0.6.7) 퍼포먼스 레이팅 불변식 검사(prebuild). src/lib/performanceRating.js의 상수를 어떻게 조정해도 아래 성질은 깨지면 안 된다:
 *   ① 정확도가 오르면 점수가 내려가지 않는다(R(A) 곡선이 단조 증가, 구간별 앵커 순서).
 *   ② 같은 정확도에서 근거 수(n)가 늘면 점수가 올라간다(정확도 > 0).
 *   ③ 이론 수·탁월·유일이 늘면 점수가 올라가고, 블런더가 늘면 내려간다. 블런더는 개수가 늘수록 한 개당 더 아프다.
 *   ④ 오프닝 항은 ±OPENING_MAX 안, 총점은 [FLOOR, CAP] 안.
 *   ⑤ 근거 수가 0이면 점수를 만들지 않는다(null).
 *   ⑥ 오프닝 데이터: 이론 연속 구간 계산이 실제 ECO 목록에서 동작하고, openingStrength.json 형식이 맞다.
 *   ⑦ 곡선 파일(performanceCurve.json): 보정된 곡선도 ①②를 지키고, 기준 길이(refMoves)에서 곡선 값이 그대로 나오고, 정확도가 실측 구간 밖이면 provisional이며,
 *      보정 당시의 정확도 계산 지문이 지금과 같다(정확도 계산이 바뀌었는데 곡선을 안 맞추면 빌드 실패).
 */
import { readFileSync } from "node:fs";
import { PERF, softCeil, timeProfile, robustAccuracy, tierScore, TIER_LOSS, pooledPerformance, RA_ANCHORS, ratingFromAccuracy, performanceRating, countSideMoves, openingTerm, bookNodesOfLine, openingTermFromLine, isCurveCalibrated } from "../src/lib/performanceRating.js";
import { accuracyFingerprint } from "./lib/accuracyFingerprint.mjs";
import { sansToFen } from "../src/lib/chessRules.js";
import { bookPositionKey, ecoHash } from "../src/lib/ecoHash.js";

const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };
const rp = (acc, c, opening = 0) => performanceRating({ acc, counts: { evidence: 20, book: 0, brilliant: 0, only: 0, blunder: 0, ...c }, opening });

// ① 앵커 순서 + 단조
for (let i = 1; i < RA_ANCHORS.length; i++) ok(RA_ANCHORS[i][0] > RA_ANCHORS[i - 1][0] && RA_ANCHORS[i][1] > RA_ANCHORS[i - 1][1], `RA_ANCHORS ${i}번째가 증가하지 않음`);
ok(RA_ANCHORS[0][0] === 0 && RA_ANCHORS[RA_ANCHORS.length - 1][0] === 100, "RA_ANCHORS가 정확도 0~100을 덮지 않음");
for (let a = 0; a < 100; a += 0.5) ok(ratingFromAccuracy(a + 0.5) >= ratingFromAccuracy(a), `R(A)가 ${a}→${a + 0.5}에서 줄어듦`);
for (let a = 0; a < 100; a += 1) { const lo = rp(a, {}), hi = rp(a + 1, {}); ok(hi.rating >= lo.rating, `정확도 ${a}→${a + 1}에서 점수가 줄어듦`); }

// ② n 증가
for (const a of [10, 40, 60, 80, 95]) for (let n = 1; n < 120; n++) {
  const lo = performanceRating({ acc: a, counts: { evidence: n, book: 0, brilliant: 0, only: 0, blunder: 0 } });
  const hi = performanceRating({ acc: a, counts: { evidence: n + 1, book: 0, brilliant: 0, only: 0, blunder: 0 } });
  ok(hi.rating >= lo.rating, `정확도 ${a}에서 n ${n}→${n + 1}에 점수가 줄어듦`);
}
ok(rp(85, {}).rating > performanceRating({ acc: 85, counts: { evidence: 5, book: 0, brilliant: 0, only: 0, blunder: 0 } }).rating, "정확도 85에서 n=20이 n=5보다 높지 않음");

// ③ 항별 방향
for (let k = 0; k < 30; k++) {
  ok(rp(80, { book: k + 1 }).rating >= rp(80, { book: k }).rating, `이론 ${k}→${k + 1}에 점수가 줄어듦`);
  ok(rp(80, { brilliant: k + 1 }).rating >= rp(80, { brilliant: k }).rating, `탁월 ${k}→${k + 1}에 점수가 줄어듦`);
  ok(rp(80, { only: k + 1 }).rating >= rp(80, { only: k }).rating, `유일 ${k}→${k + 1}에 점수가 줄어듦`);
  ok(rp(80, { blunder: k + 1 }).rating <= rp(80, { blunder: k }).rating, `블런더 ${k}→${k + 1}에 점수가 늘어남`);
}
ok(rp(80, { brilliant: 1 }).rating > rp(80, {}).rating, "탁월 1개가 점수를 올리지 못함");
ok(rp(80, { blunder: 1 }).rating < rp(80, {}).rating, "블런더 1개가 점수를 내리지 못함");
{ const d = (b) => rp(80, { blunder: b }).blunder; ok(d(2) - d(1) > d(1) - d(0) && d(3) - d(2) > d(2) - d(1), "블런더 한 개당 감점이 개수에 따라 커지지 않음"); }
ok(rp(80, { brilliant: 1 }).quality >= rp(80, { only: 1 }).quality, "탁월 1개가 유일 1개보다 낮게 반영됨");

// ④ 범위
for (const a of [0, 20, 50, 80, 100]) for (const c of [{}, { book: 40, brilliant: 20, only: 20 }, { blunder: 40 }]) {
  const r = rp(a, c, 999);
  ok(r.rating >= PERF.FLOOR && r.rating <= PERF.CAP, `총점이 범위 밖: acc ${a}, ${JSON.stringify(c)} → ${r.rating}`);
  ok(Math.abs(r.opening) <= PERF.OPENING_MAX + 1e-9, "오프닝 항이 상한을 넘음");
}
ok(Math.abs(openingTerm([100000, 99999], 2500)) <= PERF.OPENING_MAX && Math.abs(openingTerm([100000, 1], 2500)) <= PERF.OPENING_MAX, "openingTerm이 상한을 넘음");
ok(openingTerm([1000, 2700], 2500) > 0 && openingTerm([1000, 2300], 2500) < 0 && openingTerm(null, 2500) === 0, "openingTerm 방향/빈 값 처리 오류");
ok(Math.abs(openingTerm([2, 2800], 2500)) < Math.abs(openingTerm([2000, 2800], 2500)), "표본이 적은 포지션이 표본 많은 포지션만큼 크게 반영됨");

// ⑤ 근거 없음
ok(performanceRating({ acc: null, counts: { evidence: 10 } }) === null, "정확도가 없는데 점수가 나옴");
ok(performanceRating({ acc: 90, counts: { evidence: 0, book: 10 } }) === null, "근거 수 0인데 점수가 나옴");

// countSideMoves: 평가 안 끝난 수는 증거가 아님, 이론은 따로 센다
{
  const c = countSideMoves([{ kind: "book" }, { kind: "good", lossWinPct: null }, { kind: "brilliant", lossWinPct: 0 }, { kind: "only", lossWinPct: 0 }, { kind: "blunder", lossWinPct: 30 }, { kind: "best", lossWinPct: 0 }]);
  ok(c.book === 1 && c.evidence === 4 && c.brilliant === 1 && c.only === 1 && c.blunder === 1, `countSideMoves 집계 오류: ${JSON.stringify(c)}`);
}

// ⑥ 오프닝 데이터
{
  const eco = JSON.parse(readFileSync(new URL("../src/data/ecoBook.json", import.meta.url), "utf8"));
  const set = new Set((eco.hashes || "").split(" ").filter(Boolean));
  const isBook = (key) => set.has(ecoHash(key));
  const nodes = bookNodesOfLine(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"], sansToFen, bookPositionKey, ecoHash, isBook);
  ok(nodes.length >= 5, `루이 로페스 수순이 이론으로 잡히지 않음(${nodes.length}수)`);
  const nonBook = bookNodesOfLine(["h4", "a5", "Rh3", "a4", "Rg3", "a3", "Rg4"], sansToFen, bookPositionKey, ecoHash, isBook);
  ok(nonBook.length < 7, "이론이 아닌 수순이 끝까지 이론으로 잡힘");
  const last = nodes[nodes.length - 1];
  const strength = { globalMean: 2500, entries: { ["w:" + last.key]: [500, 2700], ["b:" + last.key]: [500, 2300] } };
  ok(openingTermFromLine(nodes, "w", strength) > 0 && openingTermFromLine(nodes, "b", strength) < 0, "진영별 오프닝 항이 통계 방향과 다름");
  ok(openingTermFromLine(nodes, "w", { globalMean: 2500, entries: {} }) === 0 && openingTermFromLine([], "w", strength) === 0, "통계가 없는데 오프닝 항이 0이 아님");
  const file = JSON.parse(readFileSync(new URL("../src/data/openingStrength.json", import.meta.url), "utf8"));
  ok(file && typeof file.entries === "object" && file.entries !== null, "openingStrength.json 형식 오류(entries 없음)");
  for (const [k, v] of Object.entries(file.entries)) { if (!/^[wb]:[0-9a-z]+$/.test(k) || !Array.isArray(v) || v.length !== 2 || !(v[0] > 0) || !(v[1] > 0)) { fails.push(`openingStrength.json 항목 형식 오류: ${k}`); break; } }
  if (Object.keys(file.entries).length) ok(file.globalMean > 0, "openingStrength.json에 항목이 있는데 globalMean이 없음");
}

// robustAccuracy: 수별 정확도가 오르면 오르고, 블런더 한 수의 영향은 화면 정확도(조화·하한 22)보다 작거나 같다
{
  const clean = Array(34).fill(["best", 100]);
  ok(robustAccuracy(clean) === 100 && robustAccuracy([]) === null && robustAccuracy([["pending", null]]) === null, "robustAccuracy 기본값 오류");
  for (const [fl, pw] of [[22, -1], [40, -1], [50, 0], [60, 1]]) {
    let prev = -1; for (let a = 0; a <= 100; a += 5) { const v = robustAccuracy([...clean, ["blunder", a]], fl, pw); ok(v >= prev, `robustAccuracy가 수 정확도 ${a}에서 줄어듦(하한 ${fl}, 지수 ${pw})`); prev = v; }
    ok(robustAccuracy([...clean, ["blunder", 5]], fl, pw) >= robustAccuracy([...clean, ["blunder", 5]], 22, -1), `하한 ${fl}·지수 ${pw}가 화면 정확도(조화·22)보다 블런더에 더 민감함`);
    ok(robustAccuracy([...clean, ["blunder", 5]], fl, pw) <= 100, "robustAccuracy가 100을 넘음");
  }
  ok(robustAccuracy([{ acc: 90 }, { acc: 80 }, { acc: null }]) === robustAccuracy([["x", 90], ["y", 80]]), "수 객체와 수별 기록 형식의 결과가 다름");
}

// tierScore(수 질 점수)·pooledPerformance(여러 판 합산)
{
  const mv = (kind, loss = 5) => ({ kind, lossWinPct: loss });
  const clean = Array.from({ length: 30 }, () => mv("best", 0));
  ok(tierScore(clean) === 100 && tierScore([]) === null && tierScore([mv("book", null), mv("best", null)]) === null, "tierScore 기본값 오류");
  ok(tierScore([[ "best", 100, 0, 0 ], [ "good", 90, 5, 0 ]]) === tierScore([mv("best", 0), mv("good", 5)]), "tierScore가 수 객체/수별 기록 형식에서 다른 값");
  // 등급이 나빠질수록 점수가 내려가고, 블런더의 손실은 상한(TIER_CAP)에서 멈춘다
  const order = ["best", "excellent", "good", "inaccuracy", "mistake"];
  for (let i = 1; i < order.length; i++) ok(tierScore([...clean, mv(order[i])]) < tierScore([...clean, mv(order[i - 1])]), `tierScore: ${order[i - 1]} → ${order[i]}에서 점수가 내려가지 않음`);
  ok(tierScore([...clean, mv("blunder")]) === tierScore([...clean, mv("mistake")]) && Math.min(PERF.TIER_CAP, TIER_LOSS.blunder) === PERF.TIER_CAP, "블런더 한 수의 손실이 상한에서 멈추지 않음");
  ok(tierScore([...clean, mv("blunder")]) > robustAccuracy([...clean.map((m) => ["best", 100, 0, 0]), ["blunder", 5, 90, 0]], 22, -1) - 1000 && tierScore([...clean, mv("blunder")]) <= 100, "tierScore 범위 오류");
  ok(tierScore([...clean, mv("book", null), mv("blunder", null)]) === 100, "이론 수·평가 안 된 수가 점수에 들어감");
  ok(tierScore([mv("zzz")]) === tierScore([mv("good")]) || tierScore([mv("zzz")]) != null, "알 수 없는 등급 처리 오류");

  const curve = { anchors: [[0, 100], [68, 400], [76, 1600], [84, 2700], [100, 3500]], refMoves: 34, calibratedRange: [68, 84] };
  const game = (kinds, extra = {}) => ({ moves: kinds.map((k) => mv(k)), ...extra });
  const g30 = (k) => game([...Array(30 - 2).fill("best"), k, "good"]);
  ok(pooledPerformance([], PERF, curve) === null && pooledPerformance([game(["best", "good"])], PERF, curve) === null, "쓸 수 있는 판이 없는데 null이 아님");
  const one = pooledPerformance([g30("good")], PERF, curve), same = pooledPerformance([g30("good"), g30("good"), g30("good")], PERF, curve);
  ok(one && same && same.games === 3 && Math.abs(one.rating - same.rating) <= 1, "같은 판을 여러 번 합쳐도 점수가 같아야 함(판 길이 보너스가 부풀면 안 됨)");
  ok(pooledPerformance([g30("good"), g30("blunder")], PERF, curve).rating < one.rating, "블런더 판이 섞였는데 점수가 안 내려감");
  ok(pooledPerformance([g30("good"), g30("blunder")], PERF, curve).rating > pooledPerformance([g30("blunder")], PERF, curve).rating, "좋은 판이 섞였는데 점수가 안 올라감");
  ok(pooledPerformance([g30("good"), game([...Array(5).fill("best"), "good"])], PERF, curve).games === 1, "너무 짧은 판이 합산에 들어감");
  ok(pooledPerformance([g30("good"), g30("good", { forceProvisional: true })], PERF, curve).provisional === true, "임시 표시 판이 섞이면 임시여야 함");
  const mid = (extra) => game([...Array(10).fill("good"), ...Array(10).fill("inaccuracy"), ...Array(8).fill("excellent"), "mistake", "good"], extra);
  ok(pooledPerformance([mid({ timeShift: 3 })], PERF, curve).rating < pooledPerformance([mid()], PERF, curve).rating, "시간 규정 보정이 합산에서 사라짐");
  for (let n = 1; n < 12; n++) { const gs = Array.from({ length: n }, () => g30("good")); ok(pooledPerformance(gs, PERF, curve).rating >= PERF.FLOOR && pooledPerformance(gs, PERF, curve).rating <= PERF.CAP, "합산 점수가 [FLOOR, CAP] 밖"); }
}

// 시간 규정 보정: 클래시컬은 지표에서 δ를 빼 점수가 낮아지고, 래피드는 그대로, 자료 없는 시간 규정은 임시 표시
{
  const curve = { anchors: [[0, 100], [84, 664], [92.75, 2700], [100, 3500]], refMoves: 36, calibratedRange: [84, 92.75], fit: { model: { delta: 2.7 } } };
  const mk = (extra) => performanceRating({ acc: 91, counts: { evidence: 36, book: 0, brilliant: 0, only: 0, blunder: 0 }, ...extra }, PERF, curve);
  const rapid = timeProfile({ timeClass: "rapid" }, curve), std = timeProfile({ timeClass: "standard" }, curve), bl = timeProfile({ timeClass: "blitz" }, curve);
  ok(rapid.shift === 0 && !rapid.provisional, "래피드는 보정 없이 확정이어야 함");
  ok(std.shift === 2.7 && !std.provisional, "스탠다드는 δ만큼 보정");
  ok(bl.shift === 0 && bl.provisional === true && timeProfile({ timeClass: "daily" }, curve).provisional === true, "블리츠·일일은 provisional");
  ok(timeProfile({ white: { rating: 2750 }, black: { rating: 2700 } }, curve).shift === 2.7, "시간 규정 없는 마스터 대국(양쪽 2300+)은 클래시컬로 봐야 함");
  ok(timeProfile({ white: { rating: 1500 }, black: { rating: 1500 } }, curve).provisional === true && timeProfile(null, curve).provisional === true, "시간 규정·레이팅 불명은 provisional");
  ok(timeProfile({ timeClass: "standard" }, null).shift === 0, "곡선이 없으면 시간 규정 보정도 없음");
  const base = mk({}), cl = mk({ timeShift: 2.7 });
  ok(cl.rating < base.rating && cl.time < 0 && base.time === 0, "클래시컬 보정이 점수를 낮추지 않음");
  ok(Math.abs(cl.base + cl.time - (mk({ timeShift: 2.7 }).base + mk({ timeShift: 2.7 }).time)) < 1e-9 && Math.abs((cl.base + cl.time) - base.base) > 100, "시간 규정 보정 크기가 비정상");
  ok(mk({ forceProvisional: true }).provisional === true, "forceProvisional이 무시됨");
  for (let sh = 0; sh < 6; sh += 0.5) ok(mk({ timeShift: sh + 0.5 }).rating <= mk({ timeShift: sh }).rating, `보정량 ${sh}→${sh + 0.5}에서 점수가 올라감`);
}

// ⑧ (v0.8.6 BUG-259) 화면 상한: 최정상 선수 대국도 3000점대 초반을 넘지 않는다. 상한은 순서를 바꾸지 않는다(단조), KNEE 아래는 그대로.
{
  ok(PERF.SHOW_CAP <= 3100 && PERF.SHOW_KNEE < PERF.SHOW_CAP, `화면 상한(SHOW_CAP ${PERF.SHOW_CAP})이 3100을 넘음, 최정상 퍼포먼스는 보통 3000점대`);
  for (let r = PERF.FLOOR; r < PERF.CAP; r += 5) ok(softCeil(r + 5) >= softCeil(r) && softCeil(r) <= PERF.SHOW_CAP, `softCeil이 ${r}→${r + 5}에서 줄어들거나 상한을 넘음`);
  ok(softCeil(PERF.SHOW_KNEE - 1) === PERF.SHOW_KNEE - 1 && softCeil(1500) === 1500, "상한 아래 점수가 바뀜");
  ok(softCeil(2900) > softCeil(2800) + 50, "상한 근처에서 2800과 2900의 차이가 너무 눌림");
  const file = JSON.parse(readFileSync(new URL("../src/data/performanceCurve.json", import.meta.url), "utf8"));
  // 실제 곡선 + 매그너스 칼슨 온라인 래피드에 가까운 판(거의 모두 최선, 이론 많음, 탁월·유일 다수, 블런더 없음) 5판
  const mvk = (kind) => ({ kind, lossWinPct: 0 });
  const top = () => ({ moves: [...Array(12).fill("book"), ...Array(30).fill("best"), ...Array(4).fill("excellent"), "brilliant", "only", "only"].map(mvk) });
  const g = pooledPerformance(Array.from({ length: 5 }, top), PERF, file);
  ok(g && g.rating <= PERF.SHOW_CAP && g.rating >= 2900, `최정상 수준 5판의 퍼포먼스가 ${g && g.rating}점, 2900~${PERF.SHOW_CAP} 안이어야 함`);
  for (const a of [86, 90, 95, 100]) { const r = performanceRating({ acc: a, counts: { evidence: 40, book: 20, brilliant: 10, only: 10, blunder: 0 }, opening: 10 }, PERF, file); ok(r.rating <= PERF.SHOW_CAP, `정확도 ${a}·가산 최대에서 ${r.rating}점, 상한 ${PERF.SHOW_CAP} 초과`); }
}

// ⑦ 곡선 파일
{
  const rpc = (curve, acc, c) => performanceRating({ acc, counts: { evidence: 30, book: 0, brilliant: 0, only: 0, blunder: 0, ...c } }, PERF, curve);
  const synth = { anchors: [[0, 100], [87, 2300], [93, 2850], [100, 3400]], refMoves: 30, calibratedRange: [87, 93] };
  ok(isCurveCalibrated(synth) && !isCurveCalibrated({ anchors: null }) && !isCurveCalibrated(null), "isCurveCalibrated 판정 오류");
  ok(rpc(null, 90).provisional === true && rpc({ anchors: null }, 90).provisional === true, "곡선이 없는데 provisional이 아님");
  ok(rpc(synth, 90).provisional === false && rpc(synth, 80).provisional === true && rpc(synth, 97).provisional === true, "실측 구간 안/밖 provisional 판정 오류");
  ok(Math.abs(rpc(synth, 90).base - ratingFromAccuracy(90, synth.anchors)) < 1e-9, "기준 길이(refMoves)에서 곡선 값이 그대로 나오지 않음");
  for (let a = 0; a < 100; a += 1) ok(rpc(synth, a + 1).rating >= rpc(synth, a).rating, `곡선 사용 시 정확도 ${a}→${a + 1}에서 점수가 줄어듦`);
  for (const a of [20, 70, 90, 98]) for (let n = 1; n < 100; n++) {
    const lo = performanceRating({ acc: a, counts: { evidence: n, book: 0, brilliant: 0, only: 0, blunder: 0 } }, PERF, synth), hi = performanceRating({ acc: a, counts: { evidence: n + 1, book: 0, brilliant: 0, only: 0, blunder: 0 } }, PERF, synth);
    ok(hi.rating >= lo.rating, `곡선 사용 시 정확도 ${a}에서 n ${n}→${n + 1}에 점수가 줄어듦`);
  }
  const file = JSON.parse(readFileSync(new URL("../src/data/performanceCurve.json", import.meta.url), "utf8"));
  if (isCurveCalibrated(file)) {
    const A = file.anchors;
    ok(A[0][0] === 0 && A[A.length - 1][0] === 100, "곡선 파일 앵커가 정확도 0~100을 덮지 않음");
    for (let i = 1; i < A.length; i++) ok(A[i][0] > A[i - 1][0] && A[i][1] > A[i - 1][1], `곡선 파일 앵커 ${i}번째가 증가하지 않음`);
    ok(A.every(([, y]) => y >= PERF.FLOOR && y <= PERF.CAP), "곡선 파일 앵커가 [FLOOR, CAP] 밖");
    ok(Array.isArray(file.calibratedRange) && file.calibratedRange[0] >= 0 && file.calibratedRange[1] <= 100 && file.calibratedRange[0] < file.calibratedRange[1], "곡선 파일 calibratedRange 오류");
    ok(file.refMoves > 0, "곡선 파일에 refMoves가 없음");
    ok(file.statistic && file.statistic.kind === "tier" && file.statistic.cap === PERF.TIER_CAP && JSON.stringify(file.statistic.loss) === JSON.stringify(TIER_LOSS), `곡선은 수 질 점수(${JSON.stringify(file.statistic)})로 보정됐는데 현재 코드는 tier·상한 ${PERF.TIER_CAP}·손실 가중치가 다름, 지표를 바꿨으면 곡선을 다시 맞출 것`);
    const fp = accuracyFingerprint();
    ok(file.fingerprint === fp, `정확도 계산이 곡선 보정 이후 바뀜(곡선 ${file.fingerprint} ≠ 현재 ${fp}), scripts/calibrate-performance.mjs → fit-performance-curve.mjs로 곡선을 다시 맞출 것`);
  } else ok(file && file.anchors === null, "performanceCurve.json 형식 오류(보정 전이면 anchors는 null)");
}

// (v0.7.7 BUG-095 → v0.8.4 사용자 요청으로 변경) 퍼포먼스 레이팅은 리뷰 깊이와 무관하게 자동 리뷰가 끝난 판 전부로 계산하고(분석한 판이 늘면 갱신),
//  기기 저장 실패로 깊이를 모르는 판(BUG-241)이나 "더 빠르게" 설정 사용자도 "–"에 머물지 않게 한다. 한 판 오차(±1000)에 비해 깊이 차이 영향은 작다(BUG-095 비고).
{ const { readFileSync: rf2 } = await import("node:fs"); const gsrc = rf2(new URL("../src/app/growth.jsx", import.meta.url), "utf8");
  if (!/const items = auto\.records\.map\([\s\S]{0,300}recentPerformance\(items, Math\.max\(items\.length, RECENT_PERF_MIN_GAMES\)\)/.test(gsrc)) fails.push("growth.jsx: 퍼포먼스 레이팅이 자동 리뷰가 끝난 판 전부로 계산되지 않음(v0.8.4) — 깊이 필터나 판 수 제한이 되살아났다"); }
if (fails.length) { console.error("퍼포먼스 레이팅 검사 실패:\n- " + fails.join("\n- ")); process.exit(1); }
console.log("퍼포먼스 레이팅 검사 통과");
