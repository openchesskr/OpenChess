#!/usr/bin/env node
/** (v0.9.7, BUG-390) 연결이 끊긴 채 푼 퍼즐과 레슨의 보상, 레이팅이 사라지지 않는지 — prebuild. 실행: node scripts/check-reward-outbox.mjs
 *  가짜 시계와 서버(중복 확인, 짧은 시간 한도 포함)로 끊김, 재시작, 답을 못 받은 경우, 계정 바뀜을 재현한다. */
import { readFileSync } from "node:fs";
import { createRewardOutbox, GAP } from "../src/lib/rewardOutbox.js";
const fails = [], eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); };
function world() {
  const w = { now: 0, timers: [], ls: new Map(), uid: "A", net: "on", given: [], hits: [], toast: [], idle: 0, calls: 0, quota: false };
  const storage = { getItem: (k) => w.ls.get(k) ?? null, setItem: (k, v) => { if (w.quota) throw new Error("QuotaExceeded"); w.ls.set(k, v); }, removeItem: (k) => w.ls.delete(k) };
  w.boot = () => { w.timers = []; w.box = createRewardOutbox({
    storage: () => storage, now: () => w.now, later: (f, ms) => { const t = { at: w.now + ms, f }; w.timers.push(t); return () => { w.timers = w.timers.filter((x) => x !== t); }; },
    canSend: (u) => u === w.uid && w.net !== "off", idle: () => w.idle++, done: (k, a, r, late) => { if (r.gain && !late) w.toast.push(a); },
    send: async (kind, a) => {
      w.calls++; if (w.net === "dead") throw new Error("Failed to fetch"); if (w.net === "500") throw Object.assign(new Error("rpc 500"), { status: 500 });
      if (a === "gone") throw Object.assign(new Error("rpc 400: puzzle not found"), { status: 400 });
      if (a === "bad") throw Object.assign(new Error("rpc 400: invalid"), { status: 400 });
      const id = w.uid + kind + a; if (w.given.includes(id)) return { gain: 0, duplicate: true };
      if (kind === "line") { w.hits = w.hits.filter((x) => x > w.now - 12000); if (w.hits.length >= 3) throw Object.assign(new Error("rpc 400: too fast"), { status: 400 }); w.hits.push(w.now); }
      w.given.push(id); if (w.net === "lost") { w.net = "on"; throw new Error("timeout"); } return { gain: 10 };
    } }); };
  w.add = (a, kind = "line", uid = "A") => w.box.add(kind, uid, [a], a);
  w.run = async (ms) => { const end = w.now + ms; await flush(); for (;;) { const t = w.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; w.timers = w.timers.filter((x) => x !== t); w.now = Math.max(w.now, t.at); t.f(); await flush(); } w.now = end; };
  w.boot(); return w;
}
const flush = async () => { for (let i = 0; i < 12; i++) await null; };
{ const w = world(); w.add("p1"); w.add("p1", "rate"); await flush(); eq([w.given, w.toast.length, w.calls, w.ls.size], [["Alinep1", "Aratep1"], 2, 2, 0], "연결돼 있으면 바로 한 번씩"); }
{ const w = world(); w.net = "off"; for (let i = 0; i < 20; i++) w.add("p" + i); w.add("p3"); await w.run(60000); eq([w.calls, w.box.waiting("A")], [0, 20], "끊긴 동안은 적어만 둠(같은 라인은 한 번)");
  w.boot(); w.net = "on"; w.box.resume("A"); await w.run(19 * GAP.line + 100); eq([w.given.length, w.calls, w.box.waiting("A"), w.toast.length, w.idle], [20, 20, 0, 0, 1], "다시 켜서 연결되면 한도에 걸리지 않고 모두 반영, 뒤늦은 알림은 띄우지 않음"); }
{ const w = world(); w.net = "dead"; w.add("p1"); await flush(); w.net = "on"; await w.run(4100); eq([w.given, w.box.waiting("A")], [["Alinep1"], 0], "실패하면 조금 뒤 다시"); }
{ const w = world(); w.net = "lost"; w.add("p1"); await w.run(5000); eq([w.given, w.calls, w.box.waiting("A")], [["Alinep1"], 2, 0], "답을 못 받아 다시 보내도 한 번만 반영"); }
{ const w = world(); w.net = "500"; w.add("p1"); await w.run(3600000); const n = w.calls; w.net = "on"; await w.run(300000); eq([n < 20, w.given.length], [true, 1], "서버 오류가 길어지면 간격을 늘리고 포기하지 않음"); }
{ const w = world(); for (const a of ["a", "b", "c", "d", "e"]) { w.add(a); await flush(); } await w.run(40000); eq([w.given.length, w.box.waiting("A")], [5, 0], "빨리 풀어 한도에 걸린 것도 뒤이어 반영(예전에는 사라짐)"); }
{ const w = world(); w.add("bad"); w.add("gone"); w.add("ok"); await w.run(600000); eq([w.given, w.box.waiting("A")], [["Alineok"], 0], "받을 수 없는 것이 뒤의 것을 막지 않음"); }
{ const w = world(); w.net = "off"; w.add("p1"); w.uid = "B"; w.net = "on"; w.box.resume("B"); await w.run(600000); eq([w.given, w.box.waiting("A")], [[], 1], "다른 계정으로 보내지 않음"); w.uid = "A"; w.box.resume("A"); await flush(); eq(w.given, ["Alinep1"], "그 계정으로 돌아오면 보냄"); }
{ const w = world(); w.net = "500"; w.add("p1"); await flush(); w.uid = "B"; w.net = "on"; w.add("p2", "line", "B"); await flush(); eq(w.given, ["Blinep2"], "앞 계정이 재시도를 기다리는 중이어도 새 계정 것은 바로 보냄"); }
{ const w = world(); w.quota = true; w.net = "off"; w.add("p1"); w.net = "on"; w.box.resume("A"); await flush(); eq(w.given, ["Alinep1"], "저장 공간이 없어도 이 접속 동안은 보냄"); }
{ const w = world(); w.ls.set("occ_rewards_v1:line:A", '{"x":1}'); w.box.resume("A"); w.add("p1"); await flush(); eq(w.given, ["Alinep1"], "망가진 저장값"); }
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
for (const fn of ["economyLineSolved", "puzzleRatingResult", "economyClaimChapter"]) if ((app.match(new RegExp("\\b" + fn + "\\(", "g")) || []).length !== 1) fails.push(fn + "을 대기 줄(rewardOutbox)을 거치지 않고 부름");
if (!/rewards\.resume\(netUid\)/.test(app)) fails.push("연결되거나 로그인한 뒤 밀린 보상을 보내지 않음");
if (fails.length) { console.error("✖ check-reward-outbox 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-reward-outbox: 끊긴 채 푼 퍼즐과 레슨의 보상이 연결된 뒤 한 번씩 반영된다");
