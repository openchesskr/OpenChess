#!/usr/bin/env node
/** (v0.9.0, 사용자 요청) 퍼즐·일일 퍼즐·유산·대국 상세 화면이 같은 2페이지 양식(TwoPane: 데스크톱 좌우 대칭, 모바일 가로 넘김)을 쓰는지,
 *  일일 퍼즐이 일반 퍼즐 풀이 화면을 그대로 쓰는지, FEN 퍼즐의 다시 보기·등급 판정이 그 FEN 기준인지(BUG-317) 검사한다. */
import { readFileSync } from "node:fs";
import { buildDailyLine, dailySolverPuzzle, isDailyLine } from "../src/lib/dailyLine.js";
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const two = rd("src/components/twoPane.jsx"), pz = rd("src/app/puzzle.jsx"), daily = rd("src/app/dailyPuzzle.jsx"), lp = rd("src/components/legacyPlayer.jsx"), lf = rd("src/app/legacyFeed.jsx"), info = rd("src/components/legacyInfo.jsx");
ok(/<SwipePager /.test(two) && /gridTemplateColumns: "minmax\(0, 1fr\) minmax\(0, 1fr\)"/.test(two) && /left: shift/.test(two), "TwoPane: 모바일 SwipePager 또는 뷰포트 가운데 대칭 두 열이 없음");
const solver = pz.slice(pz.indexOf("function PuzzleSolver({ puzzle"), pz.indexOf("function DailyPuzzleCarouselItem("));
ok(/<TwoPane [^>]*left=\{boardCard\} right=\{rightPane \|\| schematicCard\}/.test(solver), "퍼즐 풀이 화면이 TwoPane(보드 | 모식도)을 쓰지 않음");
const right = solver.slice(solver.indexOf("const schematicCard ="), solver.indexOf("<TwoPane "));
ok(right.length > 0 && !/<Board |<AnimatedMove |<PuzzlePgnBox /.test(right) && /<PuzzleSchematic [\s\S]*? fill /.test(right), "퍼즐 2페이지에 체스보드가 되살아났거나 모식도가 남은 영역을 채우지 않음");
ok(!/"퍼즐 종류|기본 이점 기준|기본 트리 재생성|모두 정복, 별/.test(solver), "없앤 편집 UI(퍼즐 종류·기본 이점 기준·재생성·완전 해결 띠)가 되살아남");
const sch = pz.slice(pz.indexOf("function PuzzleSchematic("), pz.indexOf("function LineClearBanner("));
ok(/x: it\.x \* colW, y: it\.depth \* rowH/.test(sch) && /aria-label=\{label\}/.test(pz.slice(pz.indexOf("function NodeAct("), pz.indexOf("function PuzzleSchematic("))), "퍼즐 모식도가 위에서 아래로 뻗지 않거나, 아이콘뿐인 편집 버튼에 이름(aria-label)이 없음");
// 일일 퍼즐
ok(!/themePuzzles|Mascot|haloSquares/.test(daily) && /<Solver key=\{p\.id\} daily puzzle=\{p\}/.test(daily) && /<DailyPuzzleScreen Solver=\{PuzzleSolver\}/.test(pz), "일일 퍼즐이 일반 퍼즐 풀이 화면(PuzzleSolver)을 쓰지 않거나 코치·금색 윤곽선이 되살아남");
ok(/const coachHidden = daily \|\|/.test(solver) && /\{quizMode && !daily && <PuzzleQuizStrip/.test(solver), "일일 퍼즐에 코치·설명 글이 나옴");
ok(/const local = daily \|\| !!puzzle\.main;/.test(solver), "일일·메인 퍼즐을 서버에 없는 퍼즐(local)로 다루지 않음");
ok(!/moveNumber\(setupLen[^,)]*\)/.test(pz), "모식도 수 번호가 흑 차례 FEN 시작을 무시함(BUG-320)");
for (const m of ["puzzleCreatorInfo(", "puzzleFetch(", "puzzleLineSolveTimeAdd("]) { const i = solver.indexOf(m); ok(i > 0 && /if \((local|!local)\)/.test(solver.slice(Math.max(0, i - 900), i)), "일일 퍼즐 id로 서버에 " + m + ") 요청이 나감"); }
{ const start = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4"], tree = { children: [{ san: "Nxd4", pass: true, kind: "best", ev: 1, accept: ["Nxe5"], children: [{ san: "exd4", pass: true, kind: "good", children: [{ san: "O-O", pass: true, kind: "excellent", tag: "L1", children: [] }] }] }] };
  const d = buildDailyLine({ dateStr: "2026-12-26", tree, lines: [{ tag: "L1", sans: ["Nxd4", "exd4", "O-O"] }], startSans: start, setupSans: start.slice(0, -1), mistakeSan: "Nd4", srcNo: 1, srcId: "x" });
  ok(d && isDailyLine(d) && d.meta.map((m) => m && m.k).join() === "best,good,excellent", "일일 퍼즐이 각 수의 등급을 담지 않음(엔진이 없으면 수 아이콘이 안 뜸)");
  const p = d && dailySolverPuzzle(d), n1 = p && p.tree.children[0];
  ok(p && p.mistakeSan === "Nd4" && p.setupSans.length === 5 && !p.fen && n1.kind === "best" && n1.accept[0] === "Nxe5" && n1.children[0].children[0].tag === "daily", "일일 퍼즐을 풀이 화면용 한 라인 트리로 바꾸지 못함");
  const old = d && { ...d }; if (old) delete old.meta; const q = old && dailySolverPuzzle(old);   // 서버에 이미 저장된 v0.8.9 캐시(등급 없음)
  ok(old && isDailyLine(old) && q.tree.children[0].san === "Nxd4" && !q.tree.children[0].kind, "등급이 없는 옛 캐시의 일일 퍼즐을 열지 못함");
  const f = buildDailyLine({ dateStr: "2026-12-20", lines: [{ tag: "L1", sans: ["Ra8#"] }], fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1" });
  ok(f && dailySolverPuzzle(f).fen === f.startFen, "FEN 일일 퍼즐이 시작 FEN을 넘기지 않음"); }
// BUG-317: 풀이 화면의 재생·판정은 모두 fenRoot 기준
for (const m of solver.matchAll(/<AnimatedMove [^\n]*/g)) ok(/fenRoot=\{fenRoot\}/.test(m[0]), "(BUG-317) 풀이 화면의 AnimatedMove가 fenRoot를 넘기지 않음: " + m[0].slice(0, 90));
for (const m of solver.matchAll(/classifyMoveKind(?:Detailed)?\(engine[^;]*?;/g)) ok(/fenRoot/.test(m[0]), "(BUG-317) 등급 판정이 fenRoot를 넘기지 않음: " + m[0].slice(0, 90));
// 유산·대국
ok(/<TwoPane [^>]*inPage=\{false\}/.test(lp) && /<LegacyPanes info=\{<LegacyInfo /.test(lp) && /<LegacyPanes info=\{<LegacyInfo /.test(lf), "유산·대국 재생 창이나 게시물 페이지가 2페이지 양식(LegacyPanes)을 쓰지 않음");
ok(/t\("대국 정보"\)/.test(info) && /t\("유산 정보"\)/.test(info), "유산·대국 정보 페이지가 없음");
// (v0.9.1, 사용자 요청) 네 종류 모두 2페이지에 친구에게 보내기, 일일 퍼즐은 원래 퍼즐(srcNo)을 보내고 해결 인원·푼 친구를 보여 준다
ok(/<FriendSharePane /.test(right) && /\{!local && <FriendSharePane /.test(right), "퍼즐 2페이지에 친구에게 보내기가 없거나 서버에 없는 퍼즐에도 나옴");
ok(/<FriendSharePane [^\n]*puzzleShareSend\(puzzle\.srcNo,/.test(daily) && /<DailySolvers /.test(daily) && /sbCount\(/.test(daily), "일일 퍼즐 2페이지에 친구에게 보내기(원래 퍼즐)나 해결 인원이 없음");
ok(/footer=\{<FriendSharePane /.test(lf) && /\{footer\}/.test(info), "유산·대국 게시물 2페이지에 친구에게 보내기가 없음");
if (fails.length) { console.error("✖ check-two-pane 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-two-pane: 퍼즐·일일 퍼즐·유산·대국이 같은 2페이지 양식, 일일 퍼즐은 일반 풀이 화면 공용, FEN 퍼즐 재생·판정은 FEN 기준(BUG-317)");
