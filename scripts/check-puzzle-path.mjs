#!/usr/bin/env node
/** (v0.8.3) 플레이 탭 "퍼즐" 메인 퍼즐 트리 검사.
 *  ① src/data/puzzlePath.json: (v0.9.0) 테마(장) 24개 × 단계 8 × 문제 12(lib/puzzlePathChapters.js). 모든 문제는 합법 수순이고 같은 포지션이 두 번 나오지 않는다.
 *     메이트 장은 마지막 수가 체크메이트이며 수순 길이가 장의 메이트 수와 맞고(희생 장은 2~3수, 첫 수가 기물 희생), 새 문제의 레이팅은 단계가 오를수록 오른다.
 *     예전 150문제(마스터 대국)는 원래 단계에 남아 있다 — 풀이 기록이 문제 id로 저장돼 있어 빠지면 사용자의 진행이 사라진다.
 *  ② 정답 판정(puzzleMoveOk): 내 차례에 체크메이트를 두면 수순의 몇 번째든 정답.
 *  ③ 화면 연결: 플레이 탭에 데크메이트(처음 크기, 고정 비율) + 퍼즐 버튼, 퍼즐 화면(PuzzleHub)에 사용자 퍼즐 목록과 퍼즐 열기 연결.
 *  실행: node scripts/check-puzzle-path.mjs (prebuild)
 */
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { parseFenFull } from "../src/lib/chessRules.js";
import { isSacrifice } from "../src/lib/moveQuality.js";
import { puzzleMoveOk } from "../src/lib/lessonPuzzles.js";
import { attackHash } from "../src/lib/attackPool.js";
import { PATH_CHAPTERS, PATH_LEVELS, PATH_PER } from "../src/lib/puzzlePathChapters.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const data = JSON.parse(read("src/data/puzzlePath.json"));
const MATE = { m1: [1, 1], m2: [2, 2], sac: [2, 3], m3: [3, 3], m4: [4, 4] };
ok(JSON.stringify(data.map((c) => c[0])) === JSON.stringify(PATH_CHAPTERS) && PATH_CHAPTERS.length >= 24, "장 순서가 puzzlePathChapters.js와 다름");
const seen = new Set(); let n = 0;
ok(new Set(data.flatMap(([, rows]) => rows.map((r) => attackHash(r[0])))).size === data.reduce((a, [, rows]) => a + rows.length, 0), "풀이 기록에 쓰는 문제 id(포지션 해시)가 겹침");
for (const [ch, rows] of data) {
  ok(rows.length === PATH_LEVELS * PATH_PER && PATH_LEVELS >= 8 && PATH_PER >= 12, ch + ": 문제 수가 단계 × 단계별 문제 수가 아님 — " + rows.length);
  const avg = Array.from({ length: PATH_LEVELS }, (_, l) => { const r = rows.slice(l * PATH_PER, (l + 1) * PATH_PER).map((x) => x[2]).filter((x) => x > 0); return r.reduce((a, b) => a + b, 0) / r.length; });
  ok(avg.every((x, i) => i === 0 || x > avg[i - 1]), ch + ": 단계가 올라도 레이팅이 오르지 않음 — " + avg.map(Math.round).join(", "));
  if (MATE[ch]) for (let l = 0; l < 6; l++) ok(rows.slice(l * PATH_PER, l * PATH_PER + 5).every((x) => x[3]), ch + ": 예전 마스터 대국 문제가 " + (l + 1) + "단계에 없음(풀이 기록이 사라짐)");
  for (const r of rows) {
    n++;
    const key = r[0].split(" ").slice(0, 4).join(" ");
    ok(!seen.has(key), ch + ": 같은 포지션이 두 번 — " + r[0]); seen.add(key);
    const c = new Chess(r[0]); const ucis = String(r[1]).split(" ").filter(Boolean);
    let legal = true; const sans = [];
    for (const u of ucis) { let m = null; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }); } catch { m = null; } if (!m) { legal = false; break; } sans.push([m.before, m.san]); }
    ok(legal, ch + ": 합법이 아닌 수순 — " + r[0] + " " + r[1]);
    if (!MATE[ch]) continue;
    ok(legal && c.isCheckmate(), ch + ": 마지막 수가 체크메이트가 아님 — " + r[0]);
    const mate = Math.ceil(ucis.length / 2), [lo, hi] = MATE[ch];
    ok(mate >= lo && mate <= hi, ch + ": " + mate + "수 메이트(장 기준 " + lo + "~" + hi + ") — " + r[0]);
    const first = sans[ucis.length % 2 ? 0 : 1];   // 짝수 개면 첫 수는 상대의 직전 수
    if (ch === "sac" && first) { const p = parseFenFull(first[0]); ok(isSacrifice(p.board, first[1], p.turn), "sac: 첫 수 " + first[1] + "가 기물 희생이 아님 — " + r[0]); }
  }
}
// ② 메이트는 언제나 정답 — 2수 메이트 수순 중간이 아니라 첫 수에 바로 메이트를 둬도
{
  const fen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";   // Ra8# 즉시 메이트
  ok(puzzleMoveOk(fen, "Ra8#", ["Ra7", "h6", "Ra8#"], 0), "puzzleMoveOk: 첫 수 즉시 체크메이트를 오답으로 판정");
  ok(!puzzleMoveOk(fen, "Ra7", ["Rb1", "h6", "Rb8#"], 0), "puzzleMoveOk: 정답이 아닌 수를 정답으로 판정");
}
// ③ 화면 연결
{
  const play = read("src/app/play.jsx"), app = read("src/App.jsx"), hub = read("src/app/puzzlePath.jsx");
  const deck = play.slice(play.indexOf("function DeckmateButton("), play.indexOf("function PlayPuzzleButton("));
  // (v0.8.4, 사용자 요청) 일반 대국·퍼즐·데크메이트 세 블록은 같은 크기(공용 playBlockSizing) — 예전 "데크메이트 처음 크기(1 : 0.42) 고정" 규칙을 대체
  ok(/function DeckmateButton\(\{ (onClick, )?fill = false, height = null \}\) \{/.test(deck) && /\.\.\.playBlockSizing\(fill, height\)/.test(deck) && (play.match(/\.\.\.playBlockSizing\(fill, height\)/g) || []).length === 3, "일반 대국·퍼즐·데크메이트가 같은 크기 규칙(playBlockSizing)을 쓰지 않음");
  ok(/<PlayPuzzleButton onClick=\{\(\) => setPuzzleOpen\(true\)\}/.test(play) && /<PuzzleHub puzzles=\{puzzles\} solved=\{puzzleSolved\}/.test(play), "플레이 탭에 퍼즐 버튼·퍼즐 화면 연결 없음");
  ok(/puzzles=\{puzzles\} puzzleSolved=\{solved\} onOpenPuzzle=\{onOpenPuzzle\} puzzleCtx=\{\{/.test(app), "App이 PlayPage에 퍼즐 목록·푼 퍼즐·퍼즐 열기·필터 정보(puzzleCtx)를 넘기지 않음");
  ok(/function UserPuzzles\(/.test(hub) && /function PathView\(/.test(hub) && /levelStatus\(levels, solved\)/.test(hub), "퍼즐 화면에 메인 퍼즐 경로 또는 사용자 퍼즐 목록 없음");
  // (v0.8.5, 사용자 요청) 메인/사용자 전환 토글 없음 — 데스크톱 좌우 두 판, 휴대폰 넘김 페이지 1·2. 메인 경로는 레슨 경로와 같은 판(고정 높이·아래→위),
  //  사용자 퍼즐은 소셜 탭과 같은 공용 검색·필터 부품, 휴대폰은 한 줄에 1개
  const pz = read("src/app/puzzle.jsx");
  ok(!/role="tablist"/.test(hub) && !/setView\(/.test(hub), "퍼즐 허브에 메인/사용자 퍼즐 전환 토글이 남아 있음");
  ok(/<SwipePager pages=\{\[\{ key: "main", node: path \}, \{ key: "user", node: user \}\]\}/.test(hub) && /gridTemplateColumns: "minmax\(0, 1fr\) minmax\(0, 1fr\)"/.test(hub), "퍼즐 허브가 데스크톱 좌우 두 판, 휴대폰 1·2페이지 배치가 아님");
  ok(/from "\.\/lessons\.jsx"/.test(hub) && /ProgressRing/.test(hub) && /CtaButton/.test(hub) && /CHECKER/.test(hub) && /\.reverse\(\)/.test(hub) && /overflowY: "auto"/.test(hub), "메인 퍼즐 경로가 레슨 경로와 같은 판(진행 고리·입체 버튼·체크무늬·아래→위 배치)이 아님");
  ok(/<PuzzleFilterMenu f=\{pf\}/.test(hub) && /<PuzzleFilterMenu f=\{pf\}/.test(pz) && /<PuzzleFilterChips /.test(hub) && /<PuzzleFilterChips /.test(pz) && /<PuzzleSearchSuggest /.test(hub) && /<PuzzleSearchSuggest /.test(pz), "사용자 퍼즐과 소셜 탭이 같은 검색·필터 부품을 쓰지 않음");
  ok(/puzzleMatchers\(pf, feedCtx\)/.test(hub) && /puzzleMatchers\(pf, feedCtx\)/.test(pz) && /sortPuzzleFeed\(/.test(hub) && /sortPuzzleFeed\(/.test(pz), "사용자 퍼즐과 소셜 탭의 필터 판정·정렬 규칙이 하나가 아님");
  // (v0.9.0, 사용자 요청) 메인 퍼즐 풀이도 사용자 퍼즐과 같은 두 페이지 화면. 보드는 카드 폭을 거의 다 채운다(화면 높이로 줄이지 않는다)
  ok(/<PuzzleSolver key=\{p\.id\} puzzle=\{puzzle\}/.test(hub) && !/themePuzzles/.test(hub) && /main: true/.test(hub) && /const local = daily \|\| !!puzzle\.main;/.test(pz), "메인 퍼즐이 사용자 퍼즐과 같은 풀이 화면(puzzle.jsx PuzzleSolver)을 쓰지 않음");
  ok(/useBoardSize\(720, 22\)/.test(pz) && /"0 -" \+ BOARD_BLEED \+ "px"/.test(pz), "퍼즐 보드가 카드 폭을 채우지 않음");
  ok(/accept: ms\[i\]\.mates/.test(hub), "메인 퍼즐: 마지막에 메이트가 되는 다른 수를 정답으로 받지 않음");
  // (v0.8.5) 친구 진척 알약 — 경로 두 곳(메인 퍼즐·레슨)이 같은 알약 부품을 쓰고, 설정 탭 "친구 프로필 표시"로 끌 수 있으며, 지금 단계가 공개 프로필로 올라간다
  { const les = read("src/app/lessons.jsx"), set = read("src/app/settings.jsx"), app = read("src/App.jsx"), pill = read("src/components/friendPill.jsx");
    ok(/<FriendPill /.test(hub) && /<FriendPill /.test(les) && !/function FriendStack/.test(les), "메인 퍼즐·레슨 경로가 공용 친구 알약(FriendPill)을 쓰지 않음");
    ok(/useFriendProgressPref\(\)/.test(hub) && /useFriendProgressPref\(\)/.test(les) && /showFriends && friendsAt\[/.test(hub) && /showFriends && friendsAt\[/.test(les), "친구 알약이 설정의 친구 프로필 표시를 따르지 않음");
    ok(/slice\(0, 3\)/.test(pill) && /"\+" \+ more/.test(pill), "친구 알약이 사진 최대 3개 + 나머지 +N 형태가 아님");
    ok(/saveFriendProgressPref\(/.test(set) && /t\("소셜"\)/.test(set) && /<BlockListBody /.test(set), "설정 탭 소셜 카드(친구 프로필 표시 토글 + 차단 목록)가 없음");
    ok(/writePathProgress\(/.test(hub) && /puzzlePathAt: readPathAt\(\)/.test(app) && /pub->puzzlePathAt/.test(hub), "메인 퍼즐 지금 단계가 공개 프로필로 올라가거나 친구 화면에서 읽히지 않음"); }
  ok(/narrow \? "minmax\(0, 1fr\)"/.test(hub) && /<PuzzleCard [^>]*\bcompact\b/.test(hub), "휴대폰 사용자 퍼즐이 한 줄에 1개가 아니거나 블록 높이(compact)를 줄이지 않음");
}
if (fails.length) { console.error("✘ check-puzzle-path:\n  " + fails.slice(0, 30).join("\n  ")); process.exit(1); }
console.log("✔ check-puzzle-path: 메인 퍼즐 " + n + "문제(" + PATH_CHAPTERS.length + "장 × " + PATH_LEVELS + "단계 × " + PATH_PER + ") 합법·체크메이트·장별 수 길이·희생 첫 수·난이도 상승·예전 문제 보존, 즉시 메이트 정답 판정, 플레이 탭 연결, 허브 배치(좌우/1·2페이지)·레슨형 경로·소셜 탭 공용 필터·친구 알약(설정으로 끄기)");
