#!/usr/bin/env node
/** (v0.9.8) 처음 온 사람의 첫 화면 검사: prebuild. 실행: node scripts/check-first-visit.mjs
 *  BUG-392: 처음 온 사람과 막 가입한 계정에게 출석 연출, 업데이트 소식, 일일 퍼즐 창이 줄줄이 뜨지 않는다
 *  BUG-393: 로그인이 필요한 대국 버튼은 꺼진 채 두지 않고 로그인 창을 연다 */
import { readFileSync } from "node:fs";
import { ATTEND_EMPTY, attendFirstEver, attendTick } from "../src/lib/attendance.js";
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const tick = (a, d, legacy) => attendFirstEver(a, attendTick(a, d, legacy).next);
ok(tick(ATTEND_EMPTY, "2027-01-03") && tick(null, "2027-01-03"), "첫 출석을 알아보지 못함");
ok(!tick({ count: 1, best: 1, lastDate: "2027-01-02" }, "2027-01-03"), "둘째 날 출석 연출이 사라짐");
ok(!tick({ count: 1, best: 1, lastDate: "2026-12-01" }, "2027-01-03"), "끊겼다 돌아온 사람을 처음 온 사람으로 봄");
ok(!tick(null, "2027-01-03", { count: 4, best: 9, lastDate: "2027-01-02" }), "옛 연속 기록이 있는 사람을 처음 온 사람으로 봄");
const app = rd("src/App.jsx"), play = rd("src/app/play.jsx");
ok((app.match(/!attendFirstEver\(attendStreak, /g) || []).length === 2, "App.jsx: 첫 출석의 전체 화면 연출을 막지 않음(게스트와 로그인 두 곳)");
ok(/dismissedAnnounceVersion == null\) \{ setDailyPuzzleLastShownAt\(\(v\) => v \|\| Date\.now\(\)\); setDismissedAnnounceVersion\(APP_VERSION\)/.test(app), "App.jsx: 처음 온 사람에게 업데이트 소식이나 일일 퍼즐 창이 뜸");
ok(/const announceWillShow = dismissedAnnounceVersion !== APP_VERSION;/.test(app), "App.jsx: 첫 방문 처리가 끝나기 전에 일일 퍼즐 창이 뜰 수 있음");
ok(/addEventListener\(LOGIN_EVENT/.test(app), "App.jsx: 로그인 부탁(lib/loginPrompt.js)을 듣지 않음");
ok(!/disabled=\{!myUid/.test(play) && (play.match(/askLogin/g) || []).length >= 5, "play.jsx: 로그인이 필요한 버튼이 꺼진 채 있거나 로그인 창을 열지 않음");
ok(/dismissedAnnounceVersion == null && landedHomeRef\.current && !uid && !needUser && !isCrawler\(\)\) setStartOpen\(true\)/.test(app), "App.jsx: 시작 화면이 처음 온 사람의 첫 화면 주소가 아닌 곳에서도 뜨거나, 검색 로봇에게 보임");
if (fails.length) { console.error("✖ check-first-visit 실패:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("✔ check-first-visit: 첫 방문 창 겹침, 로그인 버튼 통과");
