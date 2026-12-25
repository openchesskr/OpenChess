#!/usr/bin/env node
/** (v0.8.8) 플레이 탭 미니게임 버튼·일일 퀘스트 화면을 지키는 검사(BUGS.md BUG-281·BUG-282).
 *  ① 버튼 장면(src/data/hubScenes.json): 모든 기물·움직임이 무대 칸(lib/hubStage.js — 이름·레이팅·가운데 육각형에 가리지 않는 칸) 안이고,
 *     보이는 기물만으로 8×8 보드에서 성립한다 — 무한 체크메이트는 양쪽 킹이 있는 합법 수순 + 체크메이트, 러시아워는 게임 규칙 엔진으로 메이트.
 *  ② 이름은 네 버튼 모두 아래쪽, 어두운 비네트 없음, 레이팅은 불투명한 금색 상자 + 크림색 글자.
 *  ③ 초기화 시각: 언어 7개의 표준시, 모두 같은 순간(한국 자정)을 가리킨다.
 *  ④ 일일 퀘스트: 이름은 왕복, 하이라이트는 다른 탭으로 가면 지움, 데스크톱은 비율 확대(grow).
 *  실행: node scripts/check-play-hub.mjs */
import fs from "node:fs";
import { Chess } from "chess.js";
import { rushApply } from "../src/lib/rushHour.js";
import { stageOk, STAGE_ROWS } from "../src/lib/hubStage.js";
import { LANG_GMT, resetClock } from "../src/lib/questReset.js";
const rd = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const H = JSON.parse(rd("src/data/hubScenes.json")), sq = (c, r) => "abcdefgh"[c] + (8 - r);
const inStage = (mode, s, i) => ok(s.p.every(([, c, r]) => stageOk(mode, c, r)) && s.m.every(([a, b, c, d]) => stageOk(mode, a, b) && stageOk(mode, c, d)) && stageOk(mode, ...s.k), mode + " 장면 " + i + ": 가려지는 칸을 쓴다");
ok(H.mate.length >= 24 && H.rush.length >= 16, "장면 수가 너무 적음");
H.mate.forEach((s, i) => {
  inStage("attack", s, i);
  const at = (c, r) => s.p.find((p) => p[1] === c && p[2] === r), att = at(s.m[0][0], s.m[0][1])[0][0], ch = new Chess(); ch.clear();
  // 공격 측은 늘 아래에서 위로 — 색을 "공격 = 백"으로 맞춰 확인한다
  for (const [code, c, r] of s.p) ch.put({ type: code[1].toLowerCase(), color: code[0] === att ? "w" : "b" }, sq(c, r));
  try { const g = new Chess(ch.fen().split(" ")[0] + " w - - 0 1"); for (const [a, b, c, d] of s.m) g.move({ from: sq(a, b), to: sq(c, d) }); ok(g.isCheckmate(), "attack 장면 " + i + ": 메이트로 끝나지 않음"); }
  catch (e) { fails.push("attack 장면 " + i + ": 불법 포지션·수순 " + e.message); }
});
H.rush.forEach((s, i) => {
  inStage("rush", s, i);
  const idx = (c, r) => (7 - r) * 8 + c, board = new Array(64).fill(null); for (const [code, c, r] of s.p) board[idx(c, r)] = code;
  let st = { board, hero: idx(...s.h) }, res = null, k = 0;
  while (k < s.m.length) { const [a, b, c, d] = s.m[k]; res = rushApply(st, idx(a, b), idx(c, d)); k += Math.max(1, res.events.length); st = res.state; }
  ok(res && res.status === "win", "rush 장면 " + i + ": 규칙 엔진에서 메이트가 아님");
});
const play = rd("src/app/play.jsx"), hub = play.slice(play.indexOf("function MinigameHubBoard("), play.indexOf("// ---- 좌표 인지 게임(coord)")), dq = rd("src/app/dailyQuest.jsx"), app = rd("src/App.jsx");
const pings = [...((/const MG_PINGS = \[(.*?)\];/.exec(play) || [])[1] || "").matchAll(/c: (\d), r: (\d)/g)];
ok(pings.length >= 6 && pings.every((m) => +m[2] < STAGE_ROWS && stageOk("coord", +m[1], +m[2])), "좌표 인지 조준경이 이름에 가리는 칸에 뜬다");
ok(/const MG_KNIGHT_AVOID = stageBlocked\("knight"\)/.test(play), "나이트 레이스가 무대 표(hubStage)를 쓰지 않음");
ok(!/radial-gradient|비네트 중심/.test(hub), "미니게임 버튼에 비네트가 남아 있음");
ok((play.match(/gameType: "\w+", lines: [^\n]*bottom: MG_LABEL_(UP|DN)/g) || []).length === 4, "네 버튼 이름이 모두 아래쪽에 있지 않음");
ok(/rated \? <MgRatingChip>\{st\.rating\}<\/MgRatingChip> : null/.test(play) && !/MG_CHIP_STYLE/.test(play), "미니게임 레이팅이 처음 디자인(옅은 금색 바탕 + 금색 글자 알약, MgRatingChip 기본 모양)이 아님");
ok(/data-mg-strip=""[^\n]*top: MG_STRIP_TOP[^\n]*T\.paper/.test(hub) && /MG_STRIP_TOP = STAGE_ROWS \/ 8/.test(play) && /data-mg-label=[^\n]*color: T\.ink \}/.test(hub), "미니게임 버튼 아래 세 줄이 크림색 바탕 + 갈색 글자가 아님(v0.8.9)");
const inst = (l) => { const m = /^(\d\d):(\d\d) GMT/.exec(resetClock(l)); return (((+m[1] * 60 + +m[2] - LANG_GMT[l]) % 1440) + 1440) % 1440; };
ok(["ko", "en", "hi", "ja", "zh", "es", "uz"].every((l) => l in LANG_GMT && inst(l) === 900), "초기화 시각이 언어마다 같은 순간(15:00 UTC)이 아님");
ok(resetClock("ko") === "00:00 GMT+9" && resetClock("hi") === "20:30 GMT+5:30" && resetClock("en") === "10:00 GMT-5", "초기화 시각 표기가 틀림");
ok(/<MarqueeText bounce /.test(dq) && !/dq-tag|doneCount\}\/5/.test(dq) && /<QuestRewardTrack /.test(dq), "일일 퀘스트: 왕복 이름·보상 길·이름표/n/5 삭제 중 빠진 것이 있음");
ok(/if \(tab !== "store"\) setQuestHighlight\(null\)/.test(app), "다른 탭으로 옮겨도 퀘스트 하이라이트가 남음");
ok(/highlight=\{questHighlight\} fill grow \/>/.test(play), "데스크톱 일일 퀘스트가 비율 확대(grow)를 쓰지 않음");
ok(/data-tc-grid=""[^\n]*"repeat\(4, minmax\(0, 1fr\)\)"/.test(play), "타임 컨트롤 4열이 minmax(0, 1fr)이 아님 — 좁은 화면에서 카드 밖으로 넘친다(BUG-294)");
ok(/ analytics: [^\n]*tint\(gem\(rr\(6\.4[^\n]*"e"\)/.test(rd("src/components/ocIcons.jsx")), "분석 탭 아이콘 막대가 어두운 면이 아님 — 선택하면 금색에 묻힌다(BUG-295)");
// (v0.8.8, BUG-296) 일본어·중국어는 keep-all이면 줄이 나뉘지 않아 칸 밖으로 넘친다 → 화면 코드는 i18n.js의 WORD_BREAK만 쓴다(플레이 블록 제목 하나만 예외)
for (const d of ["src", "src/app", "src/components"]) for (const f of fs.readdirSync(new URL("../" + d, import.meta.url)).filter((x) => x.endsWith(".jsx")))
  ok(!rd(d + "/" + f).split("\n").some((l) => /wordBreak: [^,}]*"keep-all"/.test(l) && !l.includes("data-play-title")), d + "/" + f + ": wordBreak에 \"keep-all\"을 직접 씀 — WORD_BREAK를 쓴다(BUG-296)");
ok(/WORD_BREAK = lang === "ja" \|\| lang === "zh" \? "normal" : "keep-all"/.test(rd("src/lib/i18n.js")), "WORD_BREAK가 일본어·중국어에서 글자 단위 줄바꿈이 아님(BUG-296)");
// (v0.8.8, BUG-297) 도감 탭 이름은 탭 전체를 가리킨다 — "오프닝"으로 옮기지 않는다
for (const l of ["en", "es", "hi", "ja", "uz", "zh"]) { const s = rd("src/lib/i18n/" + l + ".js"), v = (k) => (s.match(new RegExp('^\\s*"' + k + '": "([^"]*)"', "m")) || [])[1]; ok(v("도감") && v("오프닝") && !v("도감").startsWith(v("오프닝")), l + ": 도감 탭 이름이 오프닝과 같음(BUG-297)"); }
const pp = rd("src/app/puzzlePath.jsx");
ok((pp.match(/<LessonIcon glyph=/g) || []).length === 2 && !/FacetCrown/.test(pp), "메인 퍼즐 장·단계 아이콘이 레슨 아이콘 형식(LessonIcon)이 아님");
ok(/useWithPublic\(ownPuzzles, c\.deleted\)/.test(pp) && /is_public=eq\.true/.test(pp) && /"repeat\(2, minmax\(0, 1fr\)\)"/.test(pp), "사용자 퍼즐: 로그아웃 상태의 공개 퍼즐 또는 데스크톱 2열이 없음");
if (fails.length) { console.error("✘ check-play-hub:\n  " + fails.slice(0, 20).join("\n  ")); process.exit(1); }
console.log("✔ check-play-hub: 버튼 장면 " + (H.mate.length + H.rush.length) + "개(가려지지 않는 칸·전체 보드에서 메이트), 이름 아래·비네트 없음, 초기화 시각 7개 언어, 일일 퀘스트 화면");
