#!/usr/bin/env node
/** (v0.9.1) 채팅 대화 목록 검사(prebuild) — 미리보기 종류, 시간 구간, 이름 검색, 사람별 색, 미리보기에 그림 글자를 다시 넣지 않았는지. */
import { readFileSync } from "node:fs";
import { listTimeOf, nameMatches, PEER_TONES, peerTone, roomPreview } from "../src/lib/chatRoomView.js";
const fails = [], eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); }, rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const pv = (m) => { const r = roomPreview({ from_uid: "me", ...m }, "me"); return r.kind + (r.mine ? "+나" : ""); };
eq(pv({ body: "hi" }), "text+나", "내 글"); eq(pv({ body: "hi", from_uid: "u" }), "text", "상대 글"); eq(pv({ puzzle_no: 0 }), "puzzle+나", "0번 퍼즐"); eq(pv({ share_reward: { amount: 2 } }), "reward", "보상 알림에는 나를 붙이지 않음");
eq(pv({ legacy_slot: 0 }), "legacy+나", "유산 첫 칸"); eq(pv({ body: "x", puzzle_no: null, poll: null, emoji: "" }), "text+나", "빈 칸은 무시");
const now = new Date(2026, 11, 26, 9, 0).getTime(), T = (...a) => listTimeOf(new Date(...a).toISOString(), now)[0];
eq([T(2026, 11, 26, 8, 59, 30), T(2026, 11, 26, 8, 30), T(2026, 11, 26, 1, 0), T(2026, 11, 25, 23, 0), T(2026, 11, 24, 23, 0), T(2025, 11, 31), T(2026, 11, 26, 9, 5)], ["now", "min", "hour", "yesterday", "date", "year", "now"], "시간 구간");
eq([nameMatches("체스 왕", ["체스왕"]), nameMatches("@KING", ["x", "king7"]), nameMatches("", ["a"]), nameMatches("z", ["a", null])], [true, true, true, false], "이름 검색");
eq(peerTone("u1"), peerTone("u1"), "같은 사람은 같은 색"); if (new Set(Array.from({ length: 200 }, (_, i) => peerTone("user-" + i)[0])).size !== PEER_TONES.length) fails.push("색이 고르게 나뉘지 않음");
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
for (const tone of PEER_TONES) for (const c of tone) { const r = (lum("#FFF8E8") + .05) / (lum(c) + .05); if (r < 3.8) fails.push("글자 대비 부족 " + c + " " + r.toFixed(2)); }
if (/\p{Extended_Pictographic}/u.test(rd("src/components/chatRooms.jsx"))) fails.push("chatRooms.jsx에 그림 글자가 있음 — ocIcons의 아이콘을 쓸 것");
const soc = rd("src/app/social.jsx"), at = soc.indexOf("export function ChatsModal("), body = soc.slice(at, soc.indexOf("\nexport ", at + 10));
for (const x of ["<RoomPreview", "<FriendPicker", "<ListSearch", "to_uid=eq.", "from_uid=eq."]) if (!body.includes(x)) fails.push("ChatsModal에 없음: " + x);
if (fails.length) { console.error("✖ check-chat-rooms 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-chat-rooms: 대화 목록의 미리보기, 시간, 검색, 색, 실시간 구독이 유지된다");
