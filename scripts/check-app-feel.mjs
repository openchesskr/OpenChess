/** (v0.9.4) 앱 사용감 안전장치 — prebuild. 실행: npm run check:app-feel
 *  ① 키보드: 입력 중에 화면이 줄거나 덮였을 때만 켜지고, 주소창이 접히는 것이나 확대는 키보드로 보지 않는다
 *  ② 대국 수 보내기(BUG-357): 끊겼다 돌아오면 다시 보내고, 이미 전달된 수는 두 번 보내지 않으며, 서버가 거절하면 서버 수순을 따른다
 *  ③ 첫 화면: 글꼴 서버를 기다리지 않는다(BUG-358) · ④ 화면 연결
 *  ⑤ 화면 파일을 못 받았을 때(BUG-359): 끊긴 것이면 새로고침 없이 기다렸다 이어서 열고, 배포로 사라진 파일일 때만 새로고침한다 */
import { readFileSync } from "node:fs";
import { keyboardState } from "../src/lib/keyboard.js";
import { sendMoveReliably } from "../src/lib/pvpSend.js";
import { chunkState, loadChunk } from "../src/lib/chunkLoad.js";
const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8"), fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b));

// ①
eq(keyboardState({ focused: true, full: 844, inner: 520, visual: 520 }), { open: true, cover: 0 }, "안드로이드: 화면이 줄어듦");
eq(keyboardState({ focused: true, full: 844, inner: 844, visual: 508 }), { open: true, cover: 336 }, "iOS: 키보드가 덮음");
eq(keyboardState({ focused: true, full: 844, inner: 788, visual: 788 }), { open: false, cover: 0 }, "주소창");
eq(keyboardState({ focused: false, full: 844, inner: 500, visual: 500 }), { open: false, cover: 0 }, "입력 중이 아님(화면 나누기)");
eq(keyboardState({ focused: true, full: 844, inner: 844, visual: 420, scale: 2 }), { open: false, cover: 0 }, "손가락 확대");

// ②
async function play(script, { status = "active", sans = ["e4"] } = {}) {
  const w = { sans: [...sans], status, sends: 0, waits: 0 };
  const row = await sendMoveReliably({
    send: async () => { w.sends++; const s = script.shift(); if (s === "drop") throw new Error("offline"); if (s === "lost") { w.sans.push("e5"); throw new Error("offline"); } if (s === "refuse") throw Object.assign(new Error("400"), { status: 400 }); w.sans.push("e5"); },
    read: async () => { if (script[0] === "down") { script.shift(); throw new Error("offline"); } return { status: w.status, sans: [...w.sans] }; },
    ply: sans.length, alive: () => w.waits < 20 && !w.left, wait: async () => { w.waits++; if (script[0] === "leave") w.left = true; if (script[0] === "end") { script.shift(); w.status = "black_won"; } } });
  return [w.sans, w.sends, row && row.sans];
}
eq(await play([]), [["e4", "e5"], 1, null], "평소");
eq(await play(["drop", "down", "down"]), [["e4", "e5"], 2, null], "끊겼다 돌아오면 다시 보냄(BUG-357)");
eq(await play(["lost", "down"]), [["e4", "e5"], 1, ["e4", "e5"]], "응답만 잃은 수를 두 번 보내지 않음");
eq(await play(["refuse"]), [["e4"], 1, ["e4"]], "서버가 거절하면 서버 수순으로");
eq(await play(["drop", "end"]), [["e4"], 1, ["e4"]], "그 사이 끝난 대국에는 보내지 않음");
eq(await play(["drop", "leave"]), [["e4"], 1, null], "대국을 나가면 멈춤");

// ③
const html = rd("index.html"), guard = rd("public/boot-guard.js");
for (const l of html.match(/<link[^>]*rel="stylesheet"[^>]*>/g) || []) ok(!/https?:/.test(l) || /media="print"/.test(l), "index.html: 다른 서버의 스타일이 첫 그림을 막음(BUG-358): " + l.slice(0, 80));
ok(/id="oc-fonts"/.test(html) && /getElementById\("oc-fonts"\)/.test(guard) && /media = "all"/.test(guard), "글꼴 목록을 켜는 코드가 없음");
ok(/interactive-widget=resizes-content/.test(html), "index.html: 안드로이드에서 키보드만큼 화면을 줄이는 설정이 없음");
// ④
const app = rd("src/App.jsx"), css = rd("src/index.css");
ok(/watchKeyboard\(\)/.test(rd("src/main.jsx")) && /html\[data-kb\] \.oc-nav/.test(css) && /<nav className="oc-nav"/.test(app) && /className="oc-composer oc-kb"/.test(rd("src/app/postComposer.jsx")) && /"oc-kb"/.test(rd("src/app/social.jsx")), "키보드 처리가 화면에 연결되지 않음");
ok(/<NetNotice /.test(app), "연결 끊김 안내가 없음");
ok(/sendMoveReliably\(/.test(rd("src/app/play.jsx")) && !/sbRpc\("pvp_move"[^\n]*\.catch/.test(rd("src/app/play.jsx")), "play.jsx: 수를 sendMoveReliably로 보내지 않음");
ok(/ACCESS_NETWORK_STATE/.test(rd("android/app/src/main/AndroidManifest.xml")), "안드로이드: 연결 상태 권한이 없으면 웹뷰가 끊김을 모른다");
// ⑤
const lost = new TypeError("Failed to fetch dynamically imported module: https://openchess.kr/assets/play-a1.js"), res = (status, type) => async () => ({ status, ok: status < 400, headers: { get: () => type } });
eq(await chunkState(lost, async () => { throw new TypeError("Failed to fetch"); }), "offline", "서버에 닿지 않음");
eq(await chunkState(lost, res(200, "text/html; charset=utf-8")), "stale", "사라진 파일 자리에 첫 화면 HTML이 옴");
eq(await chunkState(lost, res(404, "text/plain")), "stale", "사라진 파일");
eq(await chunkState(lost, res(503, "text/html")), "offline", "서버 일시 오류");
eq(await chunkState(lost, res(200, "text/javascript")), "ok", "지금은 받을 수 있음");
eq(await chunkState(new TypeError("Importing a module script failed."), res(200, "text/html")), "ok", "사파리(주소 없음)");
async function chunk(states, err = lost) {
  const w = { reloads: 0, waits: [], n: 0, told: [] };
  const got = await Promise.race([loadChunk(async () => { if (states.length) throw err; return "화면"; }, (v) => w.waits.push(v),
    { chunkState: async () => states.shift(), reloadOnce: () => { w.reloads++; return true; }, pause: async () => { }, tell: (v) => w.told.push(v) }).catch((e) => "오류 " + e.message), new Promise((r) => setTimeout(r, 30, "새로고침 중"))]);
  return [got, w.reloads, w.waits, w.told];
}
eq(await chunk([]), ["화면", 0, [], []], "평소");
eq(await chunk(["offline", "offline"]), ["화면", 0, [true, false], [false, true]], "끊기면 새로고침 없이 기다렸다 이어서 엶(BUG-359)");
eq(await chunk(["ok"]), ["화면", 0, [], []], "잠깐 실패는 바로 다시");
eq(await chunk(["stale"].concat("남음")), ["새로고침 중", 1, [], []], "새 배포로 사라진 파일");
eq(await chunk(["남음"], new Error("버그")), ["오류 버그", 0, [], []], "파일 문제가 아닌 오류는 그대로 알림");
ok(/loadChunk\(load/.test(rd("src/lib/lazyView.jsx")) && !/location\.reload/.test(rd("src/main.jsx")) && /navigator\.onLine !== false/.test(guard), "끊긴 채 새로고침하지 않는 처리가 연결되지 않음(BUG-359)");
if (fails.length) { console.error("✘ check-app-feel:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-app-feel: 키보드 판정, 끊긴 수 다시 보내기, 글꼴을 기다리지 않는 첫 화면, 연결 안내, 끊긴 채 화면 열기가 맞다");
