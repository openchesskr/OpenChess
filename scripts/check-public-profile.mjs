#!/usr/bin/env node
/** (v0.9.1 BUG-336) 공개 프로필 형식 검사(prebuild): 남이 써 넣은 pub의 글자 자리에 객체가 있어도 화면에는 글자만 넘어가는지, 읽는 통로가 모두 정리를 거치는지, 서버 가드가 같은 칸을 거르는지. */
import { readFileSync, readdirSync } from "node:fs";
import { cleanPub, cleanPubRows, PUB_TEXT_KEYS } from "../src/lib/publicProfile.js";
const fails = [], ok = (c, m) => { if (!c) fails.push(m); }, J = JSON.stringify, rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
for (const bad of [{ a: 1 }, [1], 5, true, null]) for (const k of PUB_TEXT_KEYS) ok(cleanPub({ [k]: bad })[k] === "", k + "에 " + J(bad) + "가 그대로 넘어감");
const m = cleanPub({ solvedCount: {}, solvedNos: [1, "2", {}], featuredTitles: {}, firstMoves: { white: {}, black: { e4: {}, d4: "d5" } }, mainQuestSummary: { claimed: {}, totalItems: 3 }, achv: "x" });
ok(J(m) === J({ solvedNos: [1, "2"], firstMoves: { black: { d4: "d5" } }, mainQuestSummary: { totalItems: 3 }, achv: null }), "묶음 값 정리가 다름: " + J(m));
const good = { nickname: "체스왕", bio: "", photo: "data:image/png;base64,AA", xp: 3, solvedNos: ["1"], featuredTitles: ["a"], firstMoves: { white: "e4", black: { e4: "c5" } }, achv: { earned: 1, total: 2 }, legacies: { a: { x: 1 } } };
ok(J(cleanPub(good)) === J(good), "정상 프로필이 바뀜");
ok(cleanPubRows([{ username: "a", pub: { nickname: {} } }])[0].pub.nickname === "" && cleanPubRows({ username: "a", pub: { nickname: {} } }).pub.nickname === "" && J(cleanPubRows([{ username: "a", pub: "x" }])) === J([{ username: "a", pub: {} }]), "행 정리");
const same = [{ no: 1 }]; ok(cleanPubRows(same) === same && cleanPubRows(null) === null && cleanPubRows(3) === 3, "pub 없는 응답은 그대로여야 함");
const sb = rd("src/lib/supabaseClient.js"); ok((sb.match(/cleanPubRows\(/g) || []).length === 2, "sbSelect와 sbRpc가 cleanPubRows를 거쳐야 함");
for (const f of readdirSync(new URL("../src", import.meta.url), { recursive: true }).filter((f) => /\.jsx?$/.test(f))) if (/fetch\([^\n]*profiles\?[^\n]*select=[^"&]*\bpub\b/.test(rd("src/" + f))) fails.push(f + ": pub를 fetch로 직접 읽음 (sbSelect를 쓸 것)");
const sql = rd("supabase-setup.sql"), at = sql.lastIndexOf("function public._profiles_pub_guard()"), guard = sql.slice(at, sql.indexOf("end; $$;", at));
ok(guard.includes("array[" + PUB_TEXT_KEYS.map((k) => "'" + k + "'").join(", ") + "]"), "서버 가드의 글자 칸 목록이 앱(PUB_TEXT_KEYS)과 다름");
if (fails.length) { console.error("✖ check-public-profile 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-public-profile: 공개 프로필의 잘못된 형식이 화면에 닿지 않고 서버 가드와 같은 칸을 거른다");
