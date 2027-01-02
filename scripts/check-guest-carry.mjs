#!/usr/bin/env node
/** (v0.9.8) 가입 전 기록 옮기기 검사: prebuild. 실행: node scripts/check-guest-carry.mjs
 *  막 만든 계정에만, 푼 퍼즐과 끝낸 레슨만 옮긴다. 쓰던 계정에는 섞지 않고 경험치, 코인, 레이팅, 업적 코인은 넘기지 않는다 */
import { readFileSync } from "node:fs";
import { carryGuest } from "../src/lib/guestCarry.js";
import { achievableTitles, computeTitleMetrics } from "../src/lib/titles.js";
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const ids = Array.from({ length: 12 }, (_, i) => "p" + i);
const guest = { solved: new Set(ids), lineSolves: { p0: ["a", "b"], p1: [], p2: "x" }, lessons: { v: 1, done: { } }, totalXp: 9999, ocCoins: 9999, puzzleRating: 2800, botWins: { milku: 1 } };
const lessonState = await import("../src/lib/lessons/state.js");
guest.lessons = lessonState.markLessonDone(null, lessonState.LESSON_IDS ? lessonState.LESSON_IDS[0] : "coords");
const r = carryGuest(guest, {});
ok(r && r.puzzles === 12 && r.lessons === 1 && r.progress.solved.length === 12, "새 계정으로 푼 퍼즐과 레슨이 옮겨지지 않음");
ok(r && JSON.stringify(r.progress.lineSolves) === '{"p0":["a","b"]}', "푼 라인 기록이 잘못 옮겨짐");
ok(r && Object.keys(r.progress).sort().join() === "lessons,lineSolves,seenTitles,solved,titles", "옮기기로 한 것 말고 다른 값이 넘어감: " + (r && Object.keys(r.progress)));
ok(carryGuest(guest, null), "진행 기록이 아직 없는 계정(null)으로 옮겨지지 않음");
for (const pr of [{ solved: [] }, { dismissedAnnounceVersion: "0.9.7" }, { solved: ["z"] }]) ok(carryGuest(guest, pr) === null, "쓰던 계정에 게스트 기록이 섞임: " + JSON.stringify(pr));
ok(carryGuest(null, {}) === null && carryGuest({ solved: new Set(), lineSolves: {}, lessons: null }, {}) === null, "옮길 것이 없는데 옮김");
// 옮긴 기록만으로 새 업적이 잡히면 App이 업적 코인을 청구한다
const got = achievableTitles(computeTitleMetrics({ botWins: {}, solved: r.progress.solved.length, puzzleRating: 800, tierIndex: 0, dailyBest: 0, unlocked: 0, community: 0, friends: 0, coins: 0, cc: {}, openingSolved: {}, openingCc: {} }));
ok([...got].length > 0 && [...got].every((id) => r.progress.titles.includes(id)), "옮긴 기록으로 업적 코인이 청구됨: " + [...got]);
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
ok(/guestRef\.current = uid \? null : \{ solved, lineSolves, lessons: lessonState \}/.test(app), "App.jsx: 로그인한 계정의 기록을 게스트 기록으로 볼 수 있음");
ok(/carryGuest\(guestRef\.current, acc\.progress\)/.test(app), "App.jsx: onAuth가 가입 전 기록을 옮기지 않음");
if (fails.length) { console.error("✖ check-guest-carry 실패:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("✔ check-guest-carry: 가입 전 기록 옮기기 통과");
