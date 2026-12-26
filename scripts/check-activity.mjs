#!/usr/bin/env node
/** (v0.9.1) 지금 하는 일(친구 채팅방 위쪽 상태)과 채팅방 화면 검사(prebuild) — 앱과 서버의 종류 목록 일치, 알림 규칙, 메시지 묶음·날짜·Enter 규칙. */
import { readFileSync } from "node:fs";
import { ACTIVITY_KINDS, claimActivity, currentActivity, freshActivity, startActivitySync } from "../src/lib/myActivity.js";
import { dayGapOf, enterSends, msgPlace } from "../src/lib/chatRoomView.js";
const fails = [], J = JSON.stringify, eq = (a, b, m) => { if (J(a) !== J(b)) fails.push(m + ": " + J(a) + " ≠ " + J(b)); }, rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = rd("supabase-setup.sql"), fn = sql.slice(sql.indexOf("function public.set_presence_activity(")), list = (fn.match(/not in \(([^)]+)\)/) || ["", ""])[1].match(/[a-z]+/g) || [];
eq([...list].sort(), [...ACTIVITY_KINDS].sort(), "서버 허용 목록");
const kit = rd("src/components/chatRoomKit.jsx"), acts = kit.slice(kit.indexOf("const ACTS"), kit.indexOf("};", kit.indexOf("const ACTS")));
for (const k of ACTIVITY_KINDS) if (!new RegExp("\\b" + k + ": \\[").test(acts)) fails.push("아이콘과 문구가 없는 종류: " + k);
const used = ["App.jsx", "app/puzzle.jsx", "app/lessons.jsx", "app/review.jsx", "app/dex.jsx", "app/analysis.jsx", "app/play.jsx"].filter((f) => !/useActivity\(|startActivitySync\(/.test(rd("src/" + f)));
eq(used, [], "하는 일을 알리지 않는 화면");
const a = claimActivity("puzzle"), b = claimActivity("review"); eq(currentActivity(), "review", "나중에 연 화면"); a(); eq(currentActivity(), "review", "아래 화면이 닫혀도 유지"); b(); eq(currentActivity(), null, "모두 닫음");
{ const log = [], stop = startActivitySync((k) => { log.push(k); }, { delay: 5, beat: 1e6, hidden: () => false });
  await wait(20); eq(log, [], "하는 일이 없던 탭은 서버를 건드리지 않음");
  const c = claimActivity("lesson"); c(); const d = claimActivity("dex"); await wait(20); eq(log, ["dex"], "짧은 전환은 마지막 것만"); d(); await wait(20); stop(); eq(log, ["dex", null], "끝나면 비움");
  let n = 0; const s2 = startActivitySync(() => { n++; return Promise.reject({ code: "PGRST202" }); }, { delay: 5, beat: 1e6, hidden: () => false }); const e = claimActivity("dex"); await wait(20); e(); await wait(20); s2(); eq(n, 1, "서버에 없는 기능이면 한 번만 부름"); }
const now = Date.now(); eq([freshActivity({ kind: "dex", updated_at: new Date(now - 1000) }, now), freshActivity({ kind: "dex", updated_at: new Date(now - 95000) }, now), freshActivity({ kind: "?", updated_at: new Date(now) }, now), freshActivity(null, now)], ["dex", null, null, null], "오래된 상태");
const at = (h, mi, day = 26) => new Date(2026, 11, day, h, mi).toISOString(), M = (u, iso, x) => ({ from_uid: u, created_at: iso, ...x });
const ms = [M("a", at(23, 59, 25)), M("a", at(0, 0)), M("a", at(0, 2)), M("a", at(0, 9)), M("b", at(0, 9)), M("b", at(0, 9), { share_reward: {} })];
eq(ms.map((_, i) => { const p = msgPlace(ms, i); return (p.newDay ? "D" : "") + (p.first ? "F" : "") + (p.last ? "L" : ""); }), ["DFL", "DF", "L", "FL", "FL", "FL"], "묶음과 날짜");
eq([dayGapOf(at(23, 0, 25), new Date(2026, 11, 26, 1)), dayGapOf(new Date(2025, 11, 31).toISOString(), new Date(2026, 0, 1))], [[1, true], [1, false]], "며칠 전");
const E = (o) => enterSends({ key: "Enter", shift: false, composing: false, touch: false, text: "hi", ...o });
eq([E({}), E({ shift: true }), E({ composing: true }), E({ touch: true }), E({ touch: true, text: "/help" }), E({ touch: true, text: "/a\nb" }), E({ key: "a" })], [true, false, false, false, true, false, false], "Enter");
const soc = rd("src/app/social.jsx"); for (const x of ["<PeerStatus", "<DayMark", "<GrowInput", "<ToBottomButton", "atEndRef.current"]) if (!soc.includes(x)) fails.push("채팅방에 없음: " + x);
{ const em = rd("src/components/emojiPicker.jsx"); if (!/BUBBLE_W = \d{3},/.test(em) || /left: 0, right: 0/.test(em)) fails.push("이모티콘 판이 화면 전체 폭으로 펼쳐진다(BUG-339)"); }
if (fails.length) { console.error("✖ check-activity 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-activity: 하는 일 종류가 앱과 서버에서 같고, 메시지 묶음·날짜·Enter 규칙이 유지된다");
