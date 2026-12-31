#!/usr/bin/env node
/** (v0.6.3, 앱 출시 준비 3단계) 앱 연결 안전장치 — 시스템 브라우저 로그인·딥링크·앱 링크 파일·엔진 내려받기
 *  ① 딥링크·로그인 복귀 분석(parseDeepLink·parseAuthFragment)이 앱 스킴·앱 링크·오류·복구 링크를 맞게 가른다.
 *  ② 엔진 내려받기(진행률·크기 검증·상태 전이)가 가짜 Capacitor 플러그인으로 정상·실패 경로 모두 맞게 동작한다.
 *  ③ 앱 링크 파일(public/.well-known)·vercel.json(rewrite 제외·Content-Type·엔진 CORS)·앱 식별자 일치·앱 번들 스크립트 연결.
 *  ④ OAuth 시작·워커 생성이 새 헬퍼를 거친다(앱에서 웹뷰 로그인이 구글에 막히는 회귀 방지).
 *  앱 링크 파일의 자리표시자(TEAMID·REPLACE_)는 출시 전에 실제 값으로 바꿔야 한다 — 검사는 경고만 한다. 실행: node scripts/check-app-links.mjs */
import { readFileSync, existsSync } from "node:fs";
const fails = [], warns = [];
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); };

// ① 딥링크
const { parseDeepLink, parseAuthFragment, APP_SCHEME, NATIVE_AUTH_REDIRECT, isNativeApp, oauthRedirectUrl } = await import("../src/lib/nativeApp.js");
eq(parseDeepLink("kr.openchess.app://auth/callback#access_token=a&refresh_token=r"), { kind: "auth", hash: "", query: "" }, "앱 스킴 주소의 토큰은 버림");
eq(parseDeepLink("kr.openchess.app://auth/callback#access_token=a&type=recovery"), { kind: "auth", hash: "", query: "" }, "앱 스킴으로는 비밀번호 재설정을 열 수 없음(BUG-310)");
for (const u of ["https://openchess.kr//evil.example/x", "https://openchess.kr/\\\\evil.example/x", "kr.openchess.app:////evil.example/x", "https://openchess.kr///evil.example/x"]) eq(new URL(parseDeepLink(u).path, "https://localhost/").host, "localhost", "링크가 앱 밖 사이트로 나감(BUG-311): " + u);
eq(parseDeepLink("https://openchess.kr/auth/callback#access_token=a")?.kind, "auth", "앱 링크 로그인 복귀");
for (const h of ["www.openchess.kr", "openchess.kr"]) eq(parseDeepLink("https://" + h + "/user/ABCDE1234?x=1"), { kind: "route", path: "/user/ABCDE1234?x=1" }, "앱 링크 경로 " + h);
eq(parseDeepLink("kr.openchess.app://puzzle/abcdef-12"), { kind: "route", path: "/puzzle/abcdef-12" }, "앱 스킴 경로");
eq(parseDeepLink("https://evil.example/auth/callback#access_token=a"), null, "다른 도메인은 거부");
eq(parseDeepLink("https://openchess.kr.evil.example/x"), null, "접두 일치 도메인은 거부");
eq(parseDeepLink("javascript:alert(1)"), null, "다른 스킴은 거부");
eq(parseDeepLink("not a url"), null, "잘못된 주소는 거부");
eq(parseAuthFragment("access_token=a&refresh_token=r&type=recovery"), { kind: "recovery", session: { access_token: "a", refresh_token: "r" } }, "복구 링크");
eq(parseAuthFragment("access_token=a")?.kind, "session", "세션");
eq(parseAuthFragment("error=access_denied&error_description=Email+exists")?.message, "Email exists", "오류 설명");
eq(parseAuthFragment(""), null, "빈 조각");
eq(APP_SCHEME, "kr.openchess.app", "앱 스킴");
eq(isNativeApp(), false, "웹(Capacitor 없음)은 앱이 아님");

// ② 엔진 내려받기 — 가짜 Capacitor
const store = new Map(); const ls = new Map();
globalThis.window = { location: { href: "http://localhost/", origin: "http://localhost", pathname: "/" }, localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v) } };
const manifest = { full18: { dir: "18", files: [{ name: "boot-single.js", size: 10 }, { name: "a-part-0.wasm", size: 100 }] } };
let corrupt = false; const dirs = new Set();   // 실제 안드로이드처럼 폴더가 없으면 저장이 실패한다(BUG-312). 너그러운 가짜라 이 버그를 놓쳤다
const FS = {
  getUri: async ({ path }) => ({ uri: "file:///data/" + path }),
  rmdir: async ({ path }) => { for (const k of [...store.keys()]) if (k.startsWith(path + "/")) store.delete(k); if (!dirs.delete(path)) throw new Error("nf"); },
  mkdir: async ({ path, recursive }) => { if (!recursive && path.includes("/")) throw new Error("no parent"); dirs.add(path); },
  downloadFile: async ({ url, path }) => { if (!dirs.has(path.slice(0, path.lastIndexOf("/")))) throw new Error("open failed: ENOENT"); const n = url.split("/").pop(); const f = manifest.full18.files.find((x) => x.name === n); store.set(path, corrupt ? f.size - 1 : f.size); },
  stat: async ({ path }) => { if (!store.has(path)) throw new Error("nf"); return { size: store.get(path) }; },
  writeFile: async ({ path }) => { store.set(path, 1); },
  addListener: async () => ({ remove() { } }),
};
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", convertFileSrc: (u) => u.replace("file://", "http://localhost/_capacitor_file_"), Plugins: { Filesystem: FS } };
globalThis.fetch = async () => ({ ok: true, json: async () => manifest });
const ed = await import("../src/lib/engineDownload.js");
eq(ed.manifestTotalBytes(manifest.full18), 110, "총 크기");
eq(ed.downloadProgress(manifest.full18, { "boot-single.js": 10, "a-part-0.wasm": 50 }), 60 / 110, "진행률");
eq(ed.downloadProgress(manifest.full18, { "a-part-0.wasm": 9999 }), 100 / 110, "진행률은 파일 크기를 넘지 않음");
eq(ed.isSameOriginUrl("http://localhost/_capacitor_file_/x.js", "http://localhost/"), true, "같은 출처");
eq(ed.isSameOriginUrl("https://cdn.jsdelivr.net/x.js", "http://localhost/"), false, "다른 출처");
const profiles = { full17: { urls: ["/engine/17/boot-single.js#a.wasm"] }, full18: { urls: ["/engine/18/boot-single.js"], mtUrl: "/engine/18/mt.js" } };
await ed.initDownloadedEngines(profiles);
eq(ed.engineUsable("lite"), true, "Lite는 항상 사용 가능");
eq(ed.engineUsable("full18"), false, "앱: 내려받기 전엔 큰 엔진 사용 불가");
eq(ed.engineNeedsDownload("full18"), true, "앱: 내려받기 필요");
corrupt = true; eq(await ed.downloadEngine("full18"), false, "깨진 파일(크기 불일치)은 실패");
eq(ed.engineDownloadState("full18").status, "error", "실패 상태"); eq(ed.engineUsable("full18"), false, "실패하면 쓸 수 없음");
eq(JSON.parse(ls.get("occ_engine_dl_v1") || "{}").full18, undefined, "실패는 완료로 기록되지 않음");
corrupt = false; eq(await ed.downloadEngine("full18"), true, "정상 내려받기");
eq(ed.engineUsable("full18"), true, "내려받은 뒤 사용 가능");
eq(profiles.full18.urls, ["/app-engine-boot.js?dir=" + encodeURIComponent("http://localhost/_capacitor_file_/data/engine/18/")], "워커는 앱 안의 시작 파일로 만들고 저장소 폴더를 넘김(BUG-331)");
// (v0.9.1, BUG-331) 시작 파일: 엔진이 찾는 모든 파일을 저장소 폴더에서 읽고, 저장소가 아닌 폴더는 거절한다
{
  const { runInNewContext } = await import("node:vm"), src = read("public/app-engine-boot.js");
  const boot = (dir) => { const got = [], self = { location: new URL(ed.localEngineUrl(dir, "sf.wasm"), "http://localhost"), fetch: (u) => got.push("f " + u), importScripts: (...u) => got.push(...u.map((x) => "i " + x)), addEventListener: () => { } }; runInNewContext(src, { self, URL, URLSearchParams, setTimeout, Error }); self.fetch("http://localhost/sf-part-0.wasm"); self.importScripts("./sf.js"); return got; };
  const D = "http://localhost/_capacitor_file_/data/engine/17"; eq(boot(D), ["i " + D + "/boot-single.js", "f " + D + "/sf-part-0.wasm", "i " + D + "/sf.js"], "시작 파일이 저장소 폴더에서 읽음");
  for (const bad of ["https://evil.example/_capacitor_file_/x", "http://localhost/other"]) { let threw = false; try { boot(bad); } catch { threw = true; } eq(threw, true, "저장소가 아닌 폴더 거절 " + bad); }
}
eq(profiles.full18.mtUrl, undefined, "앱은 멀티스레드 주소를 지움");
eq(await ed.deleteDownloadedEngine("full18"), true, "삭제"); eq(ed.engineUsable("full18"), false, "삭제하면 다시 내려받기 필요");
delete window.Capacitor; eq(ed.engineUsable("full18"), true, "웹은 항상 사용 가능(기존 동작)");
eq(oauthRedirectUrl(), "http://localhost/", "웹 로그인 복귀 주소는 현재 페이지");
window.Capacitor = { isNativePlatform: () => true, Plugins: {} }; eq(oauthRedirectUrl(), NATIVE_AUTH_REDIRECT, "앱 로그인 복귀 주소는 앱 스킴");

// ③ 앱 링크 파일·배포 설정
const aasaTxt = existsSync(new URL("../public/.well-known/apple-app-site-association", import.meta.url)) ? read("public/.well-known/apple-app-site-association") : null;
const alTxt = existsSync(new URL("../public/.well-known/assetlinks.json", import.meta.url)) ? read("public/.well-known/assetlinks.json") : null;
if (!aasaTxt) fails.push("public/.well-known/apple-app-site-association 없음"); if (!alTxt) fails.push("public/.well-known/assetlinks.json 없음");
try {
  const aasa = JSON.parse(aasaTxt), id = aasa.applinks.details[0].appIDs[0];
  if (!id.endsWith("." + APP_SCHEME)) fails.push("AASA appID가 앱 식별자(" + APP_SCHEME + ")와 다름: " + id);
  if (/^TEAMID\./.test(id)) warns.push("AASA의 TEAMID를 Apple 팀 ID로 바꿔야 함(출시 전)");
  const comps = aasa.applinks.details[0].components; if (!comps.some((c) => c["/"] === "/api/*" && c.exclude)) fails.push("AASA가 /api/*를 앱 링크에서 제외하지 않음");
} catch (e) { fails.push("AASA 형식 오류: " + e.message); }
try {
  const al = JSON.parse(alTxt)[0]; if (al.target.package_name !== APP_SCHEME) fails.push("assetlinks package_name이 앱 식별자와 다름");
  if (al.target.sha256_cert_fingerprints.some((x) => /REPLACE/.test(x))) warns.push("assetlinks의 SHA256 지문을 릴리스 키 값으로 바꿔야 함(출시 전)");
} catch (e) { fails.push("assetlinks 형식 오류: " + e.message); }
const vj = JSON.parse(read("vercel.json"));
if (vj.rewrites.some((r) => r.source.includes(".*)") && !/\.well-known/.test(r.source))) fails.push("vercel.json rewrite가 /.well-known/을 제외하지 않음(앱 링크 파일이 index.html로 바뀜)");
for (const f of ["apple-app-site-association", "assetlinks.json"]) {
  const h = vj.headers.find((x) => x.source.includes(f)); if (!h || !h.headers.some((x) => x.key === "Content-Type" && x.value === "application/json")) fails.push("vercel.json에 " + f + " Content-Type(application/json) 헤더 없음");
}
const eng = vj.headers.find((x) => x.source === "/engine/(.*)"); if (!eng || !eng.headers.some((x) => x.key === "Access-Control-Allow-Origin")) fails.push("vercel.json /engine/ 에 CORS 헤더 없음(앱이 엔진 목록을 못 받음)");
const pkg = JSON.parse(read("package.json")); if (!/build-app\.mjs/.test(pkg.scripts["build:app"] || "") || !/prune-app-engines/.test(read("scripts/build-app.mjs"))) fails.push("package.json build:app이 큰 엔진을 빼지 않음");
if (!existsSync(new URL("../scripts/prune-app-engines.mjs", import.meta.url))) fails.push("scripts/prune-app-engines.mjs 없음");
if (!/engine\/manifest\.json/.test(read("scripts/copy-engine.mjs"))) fails.push("copy-engine.mjs가 manifest.json을 만들지 않음");

// ④ 연결
const shell = read("src/app/shell.jsx"), settings = read("src/app/settings.jsx"), common = read("src/app/common.jsx"), app = read("src/App.jsx");
if (!/startOAuthNavigation\(SB_URL \+ "\/auth\/v1\/authorize/.test(shell)) fails.push("authOAuthStart가 startOAuthNavigation을 거치지 않음 — 앱에서 웹뷰 로그인으로 돌아가면 구글이 막음");
if (/window\.location\.href = SB_URL \+ "\/auth\/v1\/authorize/.test(shell)) fails.push("shell.jsx에 웹뷰 이동 방식 로그인이 남아 있음");
if (!/startOAuthNavigation\(j\.url\)/.test(settings) || /window\.location\.origin \+ window\.location\.pathname/.test(settings)) fails.push("계정 연결(linkIdentityRedirect)이 앱 로그인 경로를 쓰지 않음");
for (const [n, src] of [["shell.jsx", shell], ["common.jsx", common]]) if (!/isSameOriginUrl\(url\)\) w = new Worker\(url\)/.test(src)) fails.push(n + " 워커 생성이 같은 출처 주소(내려받은 엔진)를 직접 쓰지 않음");
if (!/listenDeepLinks\(/.test(app) || !/initDownloadedEngines\(ENGINE_PROFILES\)/.test(app)) fails.push("App.jsx에 딥링크 수신·내려받은 엔진 연결이 없음");

// ⑤ (v0.6.4) 외부 링크 처리·안드로이드 뒤로가기
{
  const { classifyLinkClick, decideBackAction, BACK_EXIT_WINDOW_MS, listenBackButton, openMailto, openExternal } = await import("../src/lib/nativeApp.js");
  const O = "capacitor://localhost";
  eq(classifyLinkClick("https://www.chess.com/register?x=1", null, O), { action: "external", url: "https://www.chess.com/register?x=1" }, "다른 출처 링크는 시스템 브라우저");
  eq(classifyLinkClick("https://openchess.kr/terms", "_blank", O), { action: "external", url: "https://openchess.kr/terms" }, "대표 사이트 주소도 앱 입장에서는 다른 출처");
  eq(classifyLinkClick("/terms", "_blank", O), { action: "site", url: "https://www.openchess.kr/terms" }, "같은 출처 새 탭 링크는 대표 사이트 주소로");
  eq(classifyLinkClick("/faq", null, O), { action: "none" }, "같은 출처 일반 이동은 건드리지 않음");
  eq(classifyLinkClick("mailto:a@b.c?subject=x", null, O).action, "mail", "mailto는 메일 앱");
  eq(classifyLinkClick("tel:+8210", null, O).action, "mail", "tel은 전화 앱");
  eq(classifyLinkClick("javascript:alert(1)", null, O), { action: "none" }, "javascript: 스킴은 건드리지 않음");
  eq(classifyLinkClick("#top", null, O), { action: "none" }, "앵커는 건드리지 않음");
  const st = { canGoBack: false, tab: "analysis", homeTab: "analysis", now: 10000, armedAt: 0 };
  eq(decideBackAction({ ...st, canGoBack: true }), "back", "되감을 히스토리가 있으면 history.back");
  eq(decideBackAction({ ...st, tab: "set" }), "home", "홈이 아닌 탭이면 홈으로");
  eq(decideBackAction(st), "hint", "홈에서 처음 누르면 종료 안내");
  eq(decideBackAction({ ...st, armedAt: 10000 - BACK_EXIT_WINDOW_MS }), "exit", "안내 직후(2초 안) 다시 누르면 종료");
  eq(decideBackAction({ ...st, armedAt: 10000 - BACK_EXIT_WINDOW_MS - 1 }), "hint", "2초가 지나면 다시 안내");
  // 가짜 Capacitor — 뒤로가기 리스너·AppLauncher·Browser 연결
  const calls = []; let backCb = null;
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: {
    App: { addListener: async (n, cb) => { if (n === "backButton") backCb = cb; return { remove() { calls.push("off"); } }; }, exitApp() { calls.push("exit"); } },
    AppLauncher: { openUrl: async ({ url }) => { calls.push("launch:" + url); return { completed: !url.startsWith("https://nohandler") }; } },
    Browser: { open: async ({ url }) => { calls.push("browser:" + url); } },
  } };
  const got = []; const off = listenBackButton((ev) => got.push(ev.canGoBack)); await Promise.resolve();
  backCb({ canGoBack: true }); backCb({}); eq(got, [true, false], "뒤로가기 이벤트가 handler에 전달됨"); off(); await Promise.resolve(); eq(calls.includes("off"), true, "해제 함수가 리스너를 지움");
  await openExternal("https://x.example/a"); eq(calls.pop(), "browser:https://x.example/a", "일반 외부 주소는 Browser");
  await openExternal("https://www.chess.com/r", { preferApp: true }); eq(calls.pop(), "launch:https://www.chess.com/r", "preferApp이면 앱 링크(AppLauncher)");
  await openExternal("https://nohandler.example/", { preferApp: true }); eq(calls.splice(-2), ["launch:https://nohandler.example/", "browser:https://nohandler.example/"], "처리할 앱이 없으면 브라우저로");
  await openMailto("mailto:a@b.c"); eq(calls.pop(), "launch:mailto:a@b.c", "mailto는 AppLauncher");
  delete window.Capacitor;
  eq(listenBackButton(() => { }) instanceof Function, true, "웹에서도 해제 함수를 돌려줌(아무 일도 안 함)");
  // 연결: App.jsx가 가드·뒤로가기를 실제로 설치하고, 개별 링크 호출부가 웹뷰를 덮어쓰는 방식으로 돌아가지 않는다.
  if (!/installNativeLinkGuard\(\)/.test(app) || !/listenBackButton\(/.test(app) || !/decideBackAction\(/.test(app)) fails.push("App.jsx에 링크 가드·뒤로가기 연결이 없음");
  if (/window\.location\.href\s*=\s*url;/.test(settings)) fails.push("settings.jsx 문의 메일이 openMailto를 거치지 않고 웹뷰 이동으로 돌아감");
  if (!/data-prefer-app/.test(common)) fails.push("chess.com 앱 링크가 data-prefer-app(앱 링크 우선 열기)을 잃음");
  // 새 window.open/location 이동이 코드에 늘어나면 앱에서 웹뷰를 덮어쓴다 — 허용 목록 밖이면 실패시켜 openExternal/링크 가드를 쓰게 한다.
  const { readAppSource } = await import("./lib/appSource.mjs");
  const bad = []; readAppSource().split("\n").forEach((l, i) => { if (!/^\s*(\/\/|\*|\{\/\*)/.test(l) && /window\.open\(|(window\.)?location\.(href\s*=[^=]|assign\()/.test(l)) bad.push(l.trim()); });
  const ALLOWED = [/CHESSCOM_APP_STORE\[platform\]/, /window\.location\.assign\(link\.path\)/]; // 둘 다 앱 안(내부 경로 딥링크·웹 전용 폴백 타이머)에서만 쓴다
  bad.filter((l) => !ALLOWED.some((re) => re.test(l))).forEach((l) => fails.push("웹뷰를 덮어쓰는 이동 발견(openExternal·링크 가드를 쓸 것): " + l.slice(0, 120)));
}

if (warns.length) console.warn("⚠ check-app-links 경고(출시 전 처리):\n  " + warns.join("\n  "));
if (fails.length) { console.error("✖ check-app-links 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-app-links: 딥링크·로그인 복귀 분석, 엔진 내려받기 상태 전이, 앱 링크 파일·배포 설정, 앱 로그인·워커 연결이 유지된다");
