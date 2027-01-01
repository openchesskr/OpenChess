#!/usr/bin/env node
/** (v0.9.0) 앱 틀 안전장치
 *  ① 서버: api/ 의 모든 함수가 withCors로 감싸져 있고, 허용 출처는 앱 두 곳뿐이며 Vary: Origin이 항상 붙는다.
 *  ② 앱 로그인(PKCE): 확인 값은 한 번만·15분 안에만 쓰이고, 웹에서는 아무것도 바뀌지 않는다. 토큰이 실린 딥링크는 앱이 받지 않는다.
 *  ③ 진동: 무늬 변환, 앱에서만 울리는 보드 진동, 설정 끄기, 웹 동작 유지.
 *  ④ 앱 번들: 내려받기 목록의 큰 엔진이 모두 빠진다(BUG-307), 앱 CSP가 웹 정책에서 만들어진다.
 *  ⑤ 네이티브 프로젝트: 앱 식별자·스킴·버전·권한 설명·Capacitor 패키지 주 버전이 서로 맞는다.
 *  ⑥ 일일 퍼즐 알림: 푼 날은 빼고 예약하며, 정확한 알람을 쓰지 않고, 권한이 없으면 예약하지 않는다.
 *  실행: node scripts/check-app-shell.mjs */
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const rd = (p) => readFileSync(root + p, "utf8");
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b));

// ① 서버 허용
const fns = readdirSync(root + "api").filter((f) => f.endsWith(".js"));
for (const f of fns) ok(/^export default withCors\(handler\);$/m.test(rd("api/" + f)), "api/" + f + ": withCors로 감싸지 않음 — 앱에서 부르면 막힌다");
const { withCors, APP_ORIGINS } = await import("../api/_lib/cors.js");
eq(APP_ORIGINS, ["https://localhost", "capacitor://localhost"], "허용 출처");
const call = async (method, origin) => {
  const r = { code: 0, h: {}, ran: false, setHeader(k, v) { r.h[k] = v; }, status(c) { r.code = c; return r; }, end() { return r; }, json() { return r; } };
  await withCors((_q, s) => { r.ran = true; s.status(200).json({}); })({ method, headers: origin ? { origin } : {} }, r);
  return r;
};
for (const o of APP_ORIGINS) {
  const p = await call("OPTIONS", o); eq([p.code, p.ran, p.h["Access-Control-Allow-Origin"], /Authorization/.test(p.h["Access-Control-Allow-Headers"])], [204, false, o, true], "사전 요청 허용 " + o);
  const g = await call("POST", o); eq([g.code, g.ran, g.h["Access-Control-Allow-Origin"], g.h.Vary], [200, true, o, "Origin"], "본 요청 허용 " + o);
}
for (const o of ["https://evil.example", "http://localhost", "https://localhost.evil.example", "https://localhost:8443", "null"]) {
  const p = await call("OPTIONS", o); eq([p.code, p.ran, p.h["Access-Control-Allow-Origin"]], [403, false, undefined], "사전 요청 거부 " + o);
  eq((await call("POST", o)).h["Access-Control-Allow-Origin"], undefined, "본 요청에 허용 헤더 없음 " + o);
}
const web = await call("GET"); eq([web.code, web.ran, web.h["Access-Control-Allow-Origin"], web.h.Vary], [200, true, undefined, "Origin"], "웹 요청은 그대로, Vary는 항상");
for (const f of [...fns.map((x) => "api/" + x), ...readdirSync(root + "api/_lib").map((x) => "api/_lib/" + x)]) if (!f.endsWith("cors.js")) ok(!/Access-Control-|setHeader\(\s*["']vary/i.test(rd(f)), f + ": 허용 헤더·Vary를 직접 쓰지 말고 api/_lib/cors.js에서 관리할 것");

// ② 앱 로그인
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.window = { localStorage: mem(), sessionStorage: mem(), location: { href: "https://localhost/", origin: "https://localhost", pathname: "/" } };
const listeners = {}; globalThis.document = { documentElement: {}, addEventListener: (n, f) => { listeners[n] = f; } };
const N = await import("../src/lib/nativeApp.js");
eq(await N.pkceAuthorizeParams(), "", "웹은 로그인 주소가 그대로");
const impacts = []; let launch = null;
const app = { addListener: async () => ({ remove() { } }), getLaunchUrl: async () => launch };
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { App: app, Haptics: { impact: async ({ style }) => { impacts.push(style); } } } };
const q = new URLSearchParams((await N.pkceAuthorizeParams()).slice(1)), stored = JSON.parse(window.localStorage.getItem("occ_pkce_v1"));
ok(stored.v.length >= 43 && /^[A-Za-z0-9_-]+$/.test(stored.v), "확인 값 길이·글자");
eq([q.get("code_challenge_method"), q.get("code_challenge")], ["s256", createHash("sha256").update(stored.v).digest("base64url")], "challenge = SHA-256(확인 값)");
eq(N.takePkceVerifier(), stored.v, "확인 값 꺼내기"); eq(N.takePkceVerifier(), null, "확인 값은 한 번만");
await N.pkceAuthorizeParams(); eq(N.takePkceVerifier(Date.now() + N.PKCE_TTL_MS + 1000), null, "오래된 확인 값은 버림");
const back = N.parseDeepLink("kr.openchess.app://auth/callback?code=abc-123"); eq(N.parseAuthFragment(back.hash) || N.parseAuthFragment(back.query), { kind: "code", code: "abc-123" }, "코드 복귀 분석");
eq(N.parseDeepLink("https://openchess.kr/#access_token=a&type=recovery")?.kind, "auth", "비밀번호 재설정 링크는 조각을 잃지 않음");
launch = { url: "https://openchess.kr/puzzle/1" }; const opened = [];
N.listenDeepLinks((u) => opened.push(u)); await new Promise((r) => setTimeout(r)); N.listenDeepLinks((u) => opened.push(u)); await new Promise((r) => setTimeout(r));
eq(opened, [launch.url], "앱을 켠 링크는 새로고침해도 한 번만 처리");
const App = rd("src/App.jsx"), shell = rd("src/app/shell.jsx"), settings = rd("src/app/settings.jsx");
ok(/if \(r\.kind !== "code"\) return;\s*const verifier = takePkceVerifier\(\); if \(!verifier\) return;/.test(App), "App.jsx: 앱 로그인 복귀가 코드·확인 값 없이도 받아들여짐");
ok(/if \(!owner\) return;/.test(shell) && /disabled=\{busy \|\| !owner\}/.test(shell), "shell.jsx: 재설정 창이 계정 확인 없이 비밀번호를 바꿈(BUG-310)");
ok(/const pkce = await pkceAuthorizeParams\(\);/.test(shell) && /encodeURIComponent\(redirect\) \+ pkce\)/.test(shell), "shell.jsx: 로그인 시작이 PKCE를 쓰지 않음");
ok(/identities\/authorize\?.*await pkceAuthorizeParams\(\)/.test(settings), "settings.jsx: 계정 연결이 PKCE를 쓰지 않음");

// ③ 진동
const H = await import("../src/lib/haptics.js");
eq(H.patternToImpacts([30, 40, 30]), [{ at: 0, style: "LIGHT" }, { at: 70, style: "LIGHT" }], "진동 무늬 변환");
eq(H.patternToImpacts(120), [{ at: 0, style: "HEAVY" }], "긴 진동은 세게");
eq(H.moveHaptic(false), false, "건드리지 않았으면 울리지 않음(자동 재생·상대 수)");
listeners.pointerup(); eq([H.moveHaptic(true, Date.now() + 1), impacts.at(-1)], [true, "MEDIUM"], "내 수(포획)");
eq(H.moveHaptic(false, Date.now() + 2), false, "같은 순간엔 한 번만");
H.saveHapticPref(false); impacts.length = 0; H.vibrate(40, true); listeners.pointerup(); eq([H.moveHaptic(false, Date.now() + 200), impacts], [false, []], "끄면 울리지 않음");
delete window.Capacitor; const buzzed = [];
Object.defineProperty(globalThis, "navigator", { value: { vibrate: (p) => buzzed.push(p) }, configurable: true });
H.vibrate(40, true); H.vibrate(50, false); H.saveHapticPref(true); listeners.pointerup(); eq([H.moveHaptic(false, Date.now() + 400), buzzed], [false, [40]], "웹은 예전 그대로(효과음 설정을 따르고 보드 진동 없음)");
ok(!/navigator\.vibrate/.test(rd("src/lib/minigameFx.js")), "minigameFx.js가 vibrate()를 거치지 않음(iOS에서 진동 안 됨)");

// ④ 앱 번들
const tmp = mkdtempSync(join(tmpdir(), "oc-app-"));
try {
  const manifest = { full18: { dir: "18", files: [] }, full19: { dir: "19", files: [] }, future: { dir: "20", files: [] } };
  for (const d of ["18", "19", "20", "lite", "lite19"]) mkdirSync(join(tmp, "engine", d), { recursive: true });
  for (const f of ["18/a.wasm", "19/a.wasm", "20/a.wasm", "lite/stockfish-18-lite-single.wasm", "lite/stockfish-18-lite.wasm"]) writeFileSync(join(tmp, "engine", f), "x");
  writeFileSync(join(tmp, "engine/manifest.json"), JSON.stringify(manifest));
  const { aboutOgFiles } = await import("./lib/aboutOg.mjs"), og = aboutOgFiles()[0], ogDrop = "og/ko/home.png";   // 링크 미리보기 그림은 소개 페이지가 쓰는 것만 앱에 남는다
  for (const f of [og, ogDrop].filter(Boolean)) { mkdirSync(join(tmp, f, ".."), { recursive: true }); writeFileSync(join(tmp, f), "x"); }
  const r = spawnSync(process.execPath, [root + "scripts/prune-app-engines.mjs", tmp]); eq(r.status, 0, "prune 실행");
  eq([!og || existsSync(join(tmp, og)), existsSync(join(tmp, ogDrop))], [true, false], "소개 페이지의 미리보기 그림만 남음");
  eq(["18", "19", "20", "lite/stockfish-18-lite.wasm", "lite/stockfish-18-lite-single.wasm", "manifest.json"].map((f) => existsSync(join(tmp, "engine", f))), [false, false, false, false, true, true], "큰 엔진은 모두 빠지고 Lite·목록은 남음");
} finally { rmSync(tmp, { recursive: true, force: true }); }
const { HEAVY_ENGINE_IDS } = await import("../src/lib/engineDownload.js"), copy = rd("scripts/copy-engine.mjs");
for (const id of HEAVY_ENGINE_IDS) ok(copy.includes('["' + id + '", "'), "copy-engine.mjs의 내려받기 목록에 " + id + "가 없음");
const { SERVER_URL, SITE_URL } = await import("../src/lib/siteConfig.js");
// (v0.9.1, BUG-328) 앱은 www로 넘기는 대표 주소가 아니라 최종 주소를 부른다
ok([SERVER_URL, SITE_URL].every((u) => u === "https://www.openchess.kr") && /VITE_API_BASE = SERVER_URL;/.test(rd("scripts/build-app.mjs")) && /VITE_ENGINE_REMOTE_BASE\) \|\| SERVER_URL\)/.test(rd("src/lib/engineDownload.js")), "앱의 서버 주소가 SERVER_URL이 아님 — 넘기는 주소를 부르면 모든 요청이 막힌다");
for (const f of ["src/app/shell.jsx", "src/app/common.jsx"]) ok(/engineBootTimeoutMs/.test(rd(f)) && !/bootTimeoutMs[ \t]*[=:][^=;\n]*\b4000\b/.test(rd(f)), f + ": 엔진 대기 시간은 engineBootTimeoutMs로 정할 것(BUG-329)");
const { appCsp } = await import("./lib/appCsp.mjs"), csp = appCsp(JSON.parse(rd("vercel.json")), SERVER_URL);
ok(!/frame-ancestors|report-uri/.test(csp) && /connect-src[^;]* https:\/\/www\.openchess\.kr/.test(csp) && /script-src[^;]*capacitor:\/\/localhost/.test(csp) && !/script-src[^;]*'unsafe-inline'/.test(csp), "앱 CSP 내용: " + csp);

// ⑤ 네이티브 프로젝트
const cfg = JSON.parse(rd("capacitor.config.json")), manifestXml = rd("android/app/src/main/AndroidManifest.xml"), plist = rd("ios/App/App/Info.plist"), gradle = rd("android/app/build.gradle"), pbx = rd("ios/App/App.xcodeproj/project.pbxproj"), pkg = JSON.parse(rd("package.json"));
eq([cfg.appId, cfg.webDir, cfg.server.hostname, cfg.server.androidScheme, cfg.server.url, cfg.server.cleartext], [N.APP_SCHEME, "dist", "localhost", "https", undefined, undefined], "capacitor.config.json(출처가 바뀌면 허용 출처와 어긋나고, server.url이 남으면 개발용 앱이 배포된다)");
ok(gradle.includes('applicationId "' + N.APP_SCHEME + '"') && rd("android/app/src/main/res/values/strings.xml").includes('"custom_url_scheme">' + N.APP_SCHEME + "<"), "안드로이드 앱 식별자·스킴");
ok(/android:scheme="@string\/custom_url_scheme"/.test(manifestXml) && /autoVerify="true"[\s\S]*android:host="www\.openchess\.kr"/.test(manifestXml) && !/host="openchess\.kr"/.test(manifestXml), "안드로이드 딥링크 등록");
ok(/allowBackup="false"/.test(manifestXml), "로그인 정보가 기기 백업에 들어감(allowBackup)");
eq([...new Set([...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1]))], [N.APP_SCHEME], "iOS 앱 식별자");
ok(new RegExp("CFBundleURLSchemes</key>\\s*<array>\\s*<string>" + N.APP_SCHEME.replace(/\./g, "\\.")).test(plist), "iOS 스킴 등록");
for (const k of ["NSCameraUsageDescription", "NSPhotoLibraryUsageDescription"]) ok(plist.includes(k), "Info.plist에 " + k + "가 없음 — 사진 버튼을 누르면 iOS가 앱을 종료한다");
ok(/pkgVersion/.test(gradle) && !/versionName "/.test(gradle), "안드로이드 버전이 package.json을 따르지 않음");
// (v0.9.1, BUG-315) 고정 서명 키: 시험용과 스토어용이 같은 키를 쓰고, 버전 번호가 빌드마다 올라가며, 키 파일은 저장소에 들어가지 않는다
for (const b of ["debug", "release"]) ok(new RegExp("\\n        " + b + " \\{\\s*if \\(keystoreFile\\.exists\\(\\)\\) \\{ signingConfig signingConfigs\\.release \\}").test(gradle), "build.gradle: " + b + " 빌드가 고정 서명 키를 쓰지 않음(BUG-315)");
ok(/versionCode\(.*\* 10000 \+ ciRun % 10000\)/.test(gradle), "안드로이드 버전 번호에 실행 번호가 없음 — 같은 버전을 스토어에 다시 올릴 수 없다");
const keyDir = mkdtempSync(join(tmpdir(), "oc-key-"));
try {
  const mk = () => spawnSync(process.execPath, [root + "scripts/make-android-key.mjs", keyDir], { encoding: "utf8" }), first = mk(), kp = join(keyDir, "openchess-upload.keystore"), made = existsSync(kp) ? readFileSync(kp) : null;
  eq([first.status, mk().status, !!made && made.equals(readFileSync(kp))], [0, 1, true], "서명 키 만들기(두 번째 실행은 기존 키를 덮어쓰지 않음)");
  const secrets = readFileSync(join(keyDir, "signing-secrets.txt"), "utf8"), pass = /storePassword=(.+)/.exec(readFileSync(join(keyDir, "keystore.properties"), "utf8"))[1];
  ok(secrets.includes(made.toString("base64")) && secrets.includes(pass) && !(first.stdout + first.stderr).includes(pass), "GitHub에 넣을 값이 키와 다르거나, 비밀번호가 화면에 찍힘");
  const ign = spawnSync("git", ["check-ignore", "--no-index", ...readdirSync(keyDir).map((f) => "android/" + f)], { cwd: root, encoding: "utf8" });
  if (!ign.error && existsSync(root + ".git")) eq(ign.stdout.trim().split("\n").length, 3, "서명 키 파일이 .gitignore에 없음: " + ign.stdout);
} finally { rmSync(keyDir, { recursive: true, force: true }); }
const { iosVersion } = await import("./lib/appVersion.mjs"); eq(iosVersion("1.2.3"), { marketing: "1.2.3", build: "10203" }, "iOS 버전 변환");
const caps = Object.entries(pkg.devDependencies).filter(([k]) => k.startsWith("@capacitor/")); eq([...new Set(caps.map(([, v]) => v.replace(/^\D*(\d+).*/, "$1")))].length, 1, "Capacitor 패키지의 주 버전이 섞임");
const plug = caps.map(([k]) => k.split("/")[1]).filter((k) => !["core", "cli", "android", "ios"].includes(k));
for (const p of plug) ok(rd("android/capacitor.settings.gradle").includes("capacitor-" + p + "'") && rd("ios/App/CapApp-SPM/Package.swift").includes("@capacitor/" + p + '"'), "플러그인 " + p + "가 네이티브 프로젝트에 없음 — npx cap sync를 실행할 것");

// ⑥ 일일 퍼즐 알림
const R = await import("../src/lib/dailyReminder.js"), kst = (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const now0 = new Date(2026, 11, 25, 12), plan = (streak, hour = 20) => R.planReminders({ now: now0, hour, streak, dayOf: kst }), first = new Date(2026, 11, 25, 20);
const none = plan(null); eq([none.length, none[0].at.getTime(), none[0].streakDays, new Set(none.map((x) => kst(x.at))).size], [R.REMINDER_DAYS, first.getTime(), 0, R.REMINDER_DAYS], "안 풀었으면 오늘부터 하루 하나씩");
eq(plan(null, 9)[0].at.getTime(), new Date(2026, 11, 26, 9).getTime(), "지난 시각은 내일부터");
const solvedToday = plan({ lastDate: kst(first), count: 5 }); eq([solvedToday[0].at.getTime(), solvedToday[0].streakDays, solvedToday[1].streakDays], [new Date(2026, 11, 26, 20).getTime(), 5, 0], "푼 날은 빼고, 연속 기록 문구는 이어질 수 있는 날에만");
eq([plan({ lastDate: kst(new Date(first - 864e5)), count: 3 })[0].streakDays, plan({ lastDate: kst(new Date(first - 3 * 864e5)), count: 3 })[0].streakDays, plan({ lastDate: kst(new Date(first - 864e5)), count: 1 })[0].streakDays], [3, 0, 0], "연속 기록 문구 조건");
window.dispatchEvent = () => { }; const calls = [], taps = []; let grant = "denied", tap = null;
await R.syncReminders({ streak: null, dayOf: kst }); eq(calls, [], "웹에서는 아무 일도 하지 않음");
const rec = (n, r) => async (a) => { calls.push([n, a]); return r; };
window.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: { cancel: rec("cancel"), schedule: rec("schedule"), createChannel: async () => { throw new Error("iOS"); }, checkPermissions: async () => ({ display: grant }), requestPermissions: rec("ask", { display: "denied" }), addListener: async (_n, f) => { tap = f; return { remove() { } }; } } } };
await R.syncReminders({ streak: null, dayOf: kst }); eq(calls.map((c) => c[0]), ["cancel"], "처음에는 꺼져 있음");
R.saveReminderPref({ on: true, hour: 8 }); calls.length = 0; await R.syncReminders({ streak: null, dayOf: kst }); eq(calls.map((c) => c[0]), ["cancel"], "권한이 없으면 예약도 권한 요청도 하지 않음");
grant = "granted"; calls.length = 0; await Promise.all([R.syncReminders({ streak: null, dayOf: kst }), R.syncReminders({ streak: null, dayOf: kst })]); eq(calls.map((c) => c[0]), ["cancel", "schedule", "cancel", "schedule"], "겹쳐 불려도 차례로 실행");
const sent = calls[1][1].notifications; ok(sent.length === R.REMINDER_DAYS && sent.every((n) => n.isExactNotification === false && n.schedule.at instanceof Date && n.schedule.at.getHours() === 8), "예약 내용(정확한 알람을 쓰면 안드로이드가 설정 화면을 연다)");
R.listenReminderTap(() => taps.push(1)); tap({ actionId: "tap", notification: { id: sent[0].id } }); tap({ actionId: "dismiss", notification: { id: sent[0].id } }); tap({ actionId: "tap", notification: { id: 1 } }); eq(taps.length, 1, "일일 퍼즐 알림을 눌렀을 때만 반응");
ok(/SCHEDULE_EXACT_ALARM" tools:node="remove"/.test(manifestXml), "정확한 알람 권한이 앱에 들어감");
for (const d of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) ok(existsSync(root + "android/app/src/main/res/drawable-" + d + "/" + cfg.plugins.LocalNotifications.smallIcon + ".png"), "상태 표시줄 알림 아이콘 없음: " + d);

if (fails.length) { console.error("✖ check-app-shell 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-app-shell: 서버 함수 " + fns.length + "개 앱 허용, 앱 로그인(PKCE), 진동, 앱 번들·보안 정책, 안드로이드·iOS 프로젝트 설정, 일일 퍼즐 알림이 맞다");
