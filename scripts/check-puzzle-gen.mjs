#!/usr/bin/env node
/** (v0.7.3 재발 방지) 퍼즐 생성(genPuzzleTree·findSacrificeFirstMove)이 지켜야 할 구조를 소스에서 직접 검사한다.
 *  ① 라인이 미해결 위치(상대가 바로 이득을 보는 잡기·체크·되찾지 못한 희생)에서 끊기지 않도록 정리(settle) 로직이 있다 — 상한에 닿아도, 이득 기준을 채워도 미해결이면 이어 간다.
 *  ② 상대 차례 노드는 사용자 응수가 상한을 넘으면 만들지 않는다(버려질 노드를 평가하느라 라인이 사용자 수 직후에서 끊기던 문제).
 *  ③ 희생 첫 수 후보는 보드 순서가 아니라 유망한 순서(체크·큰 기물)로 정렬해 평가한다 — 앞 N개만 자르는 구조에서 진짜 탁월한 수가 버려지지 않게.
 *  실제 엔진으로 라인 끝의 미해결 비율을 재려면: node scripts/analyze-puzzle-gen.mjs "<FEN>" sacrifice|checkmate  (개발용, 느림)
 *  실행: node scripts/check-puzzle-gen.mjs (npm run build 전에 prebuild로 자동 실행)
 */
import fs from "node:fs";
const src = fs.readFileSync(new URL("../src/app/common.jsx", import.meta.url), "utf8");
const gen = (src.match(/export async function genPuzzleTree[\s\S]*?\n}\n/) || [""])[0];
const fsac = (src.match(/export async function findSacrificeFirstMove[\s\S]*?\n}\n/) || [""])[0];
const fails = [];
if (!gen) fails.push("genPuzzleTree를 찾지 못함");
if (!fsac) fails.push("findSacrificeFirstMove를 찾지 못함");
if (gen) {
  // (v0.8.7) 미해결 판정은 puzzlePosUnsettled 하나로(생성기의 정리 이어 가기와 puzzleQuizPrune의 끝 정리가 같은 기준)
  const unset = (src.match(/export function puzzlePosUnsettled[\s\S]*?\n}\n/) || [""])[0];
  if (!/const leafUnsettled = \(cur\) => puzzlePosUnsettled\(/.test(gen)) fails.push("genPuzzleTree: leafUnsettled가 puzzlePosUnsettled를 쓰지 않음");
  if (!/hangingLossSq\(brd, userColor, null\)\.loss >= 2/.test(unset)) fails.push("puzzlePosUnsettled: 상대가 바로 이득을 보는 잡기(≥2점) 검사가 없음");
  // (v0.8.7 퍼즐 개편 2단계) 판정기 연결: 내 수마다 판정(거르기 전 후보 전체로), 지정 첫 수도 판정(희생 themeFirst), 정리 후 문제 수 0이면 불성립, 첫 수 기본 1갈래
  if (!/markQuiz\(node, allCands, cur\)/.test(gen)) fails.push("genPuzzleTree: 내 수 판정이 없거나 거른 후보로 판정함(allCands)");
  if (!/markQuiz\(node, await puzzleCandidatesAt\(nextWorker\(\), preSans, rootPvs, fenRoot\), preSans, requireMaterialRecovery\)/.test(gen)) fails.push("genPuzzleTree: 지정 첫 수(희생·메이트) 판정이 없음");
  if (!/puzzleQuizPrune\(children, \{[^}]*keepTail: requireMate/.test(gen)) fails.push("genPuzzleTree: puzzleQuizPrune 정리(메이트 퍼즐 keepTail)가 없음");
  if (!/if \(!children\.length\) return null;/.test(gen)) fails.push("genPuzzleTree: 문제 수 없는 퍼즐을 불성립으로 처리하지 않음");
  if (!/firstBranches = 1,/.test(gen)) fails.push("genPuzzleTree: 첫 수 기본값이 1갈래가 아님");
  if (!/SETTLE_EXTRA_PLIES/.test(gen) || !/SETTLE_EXTRA_NODES/.test(gen) || !/settleCount/.test(gen)) fails.push("genPuzzleTree: 정리용 추가 깊이·노드 예산(SETTLE_EXTRA_*, settleCount)이 없음");
  if (!/isUserTurn \? depth >= maxPlies : depth \+ 1 >= maxPlies/.test(gen)) fails.push("expand: 상대 차례 노드는 사용자 응수가 상한을 넘으면 만들지 않아야 함(isUserTurn ? depth >= maxPlies : depth + 1 >= maxPlies)");
  if (!/leafUnsettled\(cur2\)\) settleHere = true/.test(gen)) fails.push("종료 판정: 이득 기준을 채워도 미해결이면 이어 가야 함(settleHere)");
  if (/\|\| nodeCount >= maxNodes\) return \[\];/.test(gen)) fails.push("expand: 노드 상한에서 무조건 끊는 옛 코드가 남아 있음(정리 예산을 무시함)");
}
if (fsac) {
  if (!/\.sort\(\(a, b\) => sacScore\(b\) - sacScore\(a\)\)/.test(fsac)) fails.push("findSacrificeFirstMove: 희생 후보를 유망한 순서로 정렬해야 함(sacScore)");
  if (!/\/\[\+#\]\/\.test\(san\)/.test(fsac)) fails.push("findSacrificeFirstMove: 정렬 점수에 체크 여부가 있어야 함");
}
// (v0.7.8, 사용자 요청) 퍼즐 라인 편집 — 수 추가·갈래 추가 패널에 실시간 엔진·후보(평가치·손실·채택률)·보드 화살표, 특정 수부터 하위 갈래 잘라내기
{ const pz = fs.readFileSync(new URL("../src/app/puzzle.jsx", import.meta.url), "utf8");
  const ok2 = (c, m) => { if (!c) fails.push(m); };
  ok2(/function LineEditAssist\(/.test(pz) && (pz.match(/<LineEditAssist /g) || []).length === 2, "수 추가·갈래 추가 패널 둘 다 LineEditAssist(실시간 엔진·후보)를 써야 함");
  ok2(/engine\.evaluate\(fen, 22, onProg, 8000, "pz-edit"\)/.test(pz) && /\bt\("깊이 \{0\}"/.test(pz), "라인 편집 패널에 깊이가 오르는 실시간 엔진이 없음");
  ok2(/export function cutSubtreeAt\(/.test(pz) && /if \(!treeLinesOf\(clone\)\.length\) return \{ error:/.test(pz) && /onCutSubtree=\{cutSubtreeFrom\}/.test(pz), "하위 갈래 잘라내기가 없거나 라인이 모두 사라지는 것을 막지 않음");
  ok2(/cutArm !== it\.key\) \{ setCutArm\(it\.key\)/.test(pz), "잘라내기는 두 번 눌러 확정해야 함"); }
if (fails.length) { console.error("✗ puzzle-gen check 실패:\n" + fails.map((x) => "  " + x).join("\n")); process.exit(1); }
console.log("✓ puzzle-gen check: 미해결 위치 정리·상대 노드 상한·희생 후보 정렬 유지");
