#!/usr/bin/env node
/** (v0.9.2, BUG-316·341 재발 방지) 법과 정책 화면이 실제 앱과 어긋나지 않는지 검사 — prebuild. 실행: npm run check:legal
 *  ① 라이선스 목록·전문이 설치된 패키지와 같은지(패키지를 올리고 build:licenses를 잊는 일 방지), 배포하는 엔진과 글꼴이 모두 들어 있는지
 *  ② 가입 경로(이메일, 소셜 첫 로그인)가 모두 필수 동의를 확인하고 동의 버전을 서버에 남기는지
 *  ③ 코드가 접속하는 외부 서비스가 모두 개인정보처리방침에 적혀 있는지
 *  ④ Play 답안(STORE_POLICY.md)의 동의 버전과 수집 권한이 앱과 같은지 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { buildLicenses, OUTPUTS } from "./lib/licenses.mjs";
const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8"), fails = [], ok = (c, m) => { if (!c) fails.push(m); };

// ① 라이선스
const b = buildLicenses(); fails.push(...b.errors);
for (const [f, s] of Object.entries(OUTPUTS(b))) ok(existsSync(new URL("../" + f, import.meta.url)) && rd(f) === s, f + "가 설치된 패키지와 다름. npm run build:licenses를 실행할 것");
const engineSrc = rd("scripts/copy-engine.mjs");
for (const m of new Set([...engineSrc.matchAll(/require\.resolve\("(stockfish\w+)\/package\.json"\)/g)].map((x) => x[1]))) ok(b.data.engines.some((e) => e.name.endsWith(" " + JSON.parse(rd("node_modules/" + m + "/package.json")).version)), "배포하는 엔진 " + m + "의 소스 링크가 라이선스 목록에 없음");
for (const e of b.data.engines) ok(/^https:\/\/github\.com\/nmrugg\/stockfish\.js\/tree\/(v\d|[0-9a-f]{40})/.test(e.source), e.name + ": 소스 링크가 특정 버전(태그나 커밋)을 가리키지 않음");
const fonts = [...rd("index.html").matchAll(/family=([^:&"]+)/g), ...rd("src/lib/i18n.js").matchAll(/gf: ?"([^:"]+)/g)].map((m) => m[1].replace(/\+/g, " "));
ok(fonts.length > 5, "글꼴 목록을 읽지 못함");
for (const f of new Set(fonts)) ok(b.data.fonts.includes(f), "글꼴 " + f + "이 라이선스 목록(scripts/lib/licenses.mjs FONTS)에 없음");
const main = rd("src/main.jsx"), settings = rd("src/app/settings.jsx"), legal = rd("src/LegalPage.jsx");
ok(main.includes('"/licenses"') && settings.includes('"/licenses"'), "/licenses 화면이나 설정 탭 링크가 없음");

// ② 동의
const shell = rd("src/app/shell.jsx"), app = rd("src/App.jsx"), sql = rd("supabase-setup.sql");
const part = (from, to) => { const i = shell.indexOf(from), j = shell.indexOf(to, i + 1); return i < 0 || j < 0 ? "" : shell.slice(i, j); };
const setup = part("export function UsernameSetupModal", "export function AuthModal"), auth = part("export function AuthModal", "export function NewPasswordModal");
for (const [n, s, call] of [["소셜 첫 로그인(UsernameSetupModal)", setup, "claimUsername("], ["이메일 가입(AuthModal)", auth, "authSignup("]]) {
  const gate = s.indexOf("!allAgreed(agreed)"), act = s.indexOf(call);
  ok(gate > 0 && act > gate, n + ": 필수 동의를 확인하기 전에 가입이 진행됨"); ok(s.includes("<ConsentChecks"), n + ": 동의 체크 목록이 없음");
}
ok(/const joining = !!needUser \|\| consentNeeded/.test(app) && ["attendCelebrate && !joining", "!joining && <AnnouncementModal", "!joining && todayPuzzle"].every((x) => app.includes(x)), "가입 중에 다른 창이 가입 창을 덮음(BUG-346)");
for (const [n, s] of [["아이디 설정 창", setup], ["가입 창", auth]]) ok(/maxHeight: "100%", overflowY: "auto"/.test(s), n + "이 작은 화면에서 스크롤되지 않아 잘림");
ok(setup.includes("recordConsent()") && /terms_version: TERMS_VERSION/.test(shell), "가입할 때 동의 버전을 서버에 보내지 않음");
ok(app.includes("needsConsent()") && app.includes("<ConsentModal"), "동의 기록이 없는 계정에 다시 묻지 않음");
const C = await import("../src/lib/consent.js").catch((e) => { fails.push("consent.js를 읽지 못함: " + e.message); return null; });
if (C) {
  ok(/^20\d\d-\d\d-\d\d$/.test(C.TERMS_VERSION) && !Number.isNaN(Date.parse(C.TERMS_VERSION)), "TERMS_VERSION이 날짜가 아님");
  ok(C.consentOutdated(null) && C.consentOutdated("2020-01-01") && !C.consentOutdated(C.TERMS_VERSION), "재동의 판단이 틀림");
  ok(!C.allAgreed({}) && !C.allAgreed({ age: true, terms: true }) && C.allAgreed({ age: true, terms: true, privacy: true }), "필수 동의 판단이 틀림");
  ok(/EFFECTIVE_ISO = TERMS_VERSION/.test(legal), "방침의 시행일이 동의 버전과 따로 정해짐");
}
ok(/create table if not exists public\.user_consents/.test(sql) && /raw_user_meta_data->>'terms_version'/.test(sql), "SQL에 동의 기록 표나 가입 트리거가 없음");

// ③ 외부 서비스: 주소 → 방침에 있어야 할 이름. 새 주소가 나오면 방침에 적은 뒤 여기에 추가한다.
const SERVICES = [[/supabase\.co$/, "Supabase"], [/(^|\.)lichess\.(org|ovh)$/, "Lichess"], [/chess\.com$/, "chess.com"], [/^cdn\.jsdelivr\.net$/, "jsDelivr"], [/^raw\.githubusercontent\.com$/, "GitHub"], [/^fonts\.(googleapis|gstatic)\.com$/, "Google Fonts"],
  [/^generativelanguage\.googleapis\.com$/, "Gemini"], [/^(fcm|oauth2)\.googleapis\.com$/, "Firebase"], [/^www\.googleapis\.com$/, "YouTube"], [/^i\.ytimg\.com$/, "YouTube"], [/^api\.tavily\.com$/, "Tavily"], [/(^|\.)tosspayments\.com$/, "토스페이먼츠"]];
// 접속하지 않는 주소: 우리 사이트, 누르면 새 창으로 여는 링크, XML 이름공간.
const LINK_ONLY = new Set(["openchess.kr", "www.openchess.kr", "localhost", "www.w3.org", "x.com", "www.instagram.com", "www.facebook.com", "story.kakao.com", "play.google.com", "apps.apple.com", "discord.gg", "www.youtube.com"]);
const privacy = legal.slice(legal.indexOf("const PRIVACY"), legal.indexOf("const TERMS ="));
const files = (d) => readdirSync(new URL("../" + d, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "i18n" || e.name === "lessons" ? [] : files(d + "/" + e.name)) : /\.jsx?$/.test(e.name) ? [d + "/" + e.name] : []));
// (BUG-344) Gemini를 쓰는 기능은 스위치(aiFeatures.js) 하나로 켜고 끈다. 화면과 서버가 모두 그 값을 거쳐야 하고, 미성년자가 가입할 수 있는 동안은 Gemini로 켤 수 없다.
const AI = await import("../src/lib/aiFeatures.js");
for (const [f, flag] of [["api/scan-board.js", "BOARD_SCAN_ON"], ["api/translate.js", "UGC_TRANSLATE_ON"]]) {
  const src = rd(f);
  ok(!(AI[flag] && src.includes("generativelanguage.googleapis.com")), f + ": Gemini API는 18세 미만이 쓸 수 있는 앱에서 켤 수 없음(BUG-344). 다른 서비스로 바꾼 뒤 켤 것");
  const mod = await import("../" + f); let code = 0, called = 0; const prev = globalThis.fetch; globalThis.fetch = async () => { called++; throw new Error("호출됨"); };
  const res = { status(c) { code = c; return this; }, json() { }, setHeader() { }, end() { } };
  await mod.default({ method: "POST", headers: { authorization: "Bearer t" }, get body() { called++; return {}; } }, res); globalThis.fetch = prev;
  ok(AI[flag] || (code === 410 && called === 0), f + ": 꺼져 있는데 본문을 읽거나 외부를 부름(code " + code + ", " + called + "회)");
}
for (const f of files("src/app")) rd(f).split("\n").forEach((line, n, all) => {
  const tag = line.includes("<UgcTranslateToggle ") ? "UGC_TRANSLATE_ON && " : null;
  if (tag) ok(((all[n - 1] || "") + line).includes(tag), f + ":" + (n + 1) + " 버튼이 스위치(aiFeatures.js)를 거치지 않음");
});
ok(/return UGC_TRANSLATE_ON && /.test(rd("src/lib/ugcTranslate.js")), "글을 보내는 함수가 스위치를 확인하지 않음");
// 화면의 이미지 스캔은 기기 안에서만 읽는다: 앱 코드가 서버의 scan-board를 부르지 않고, 인식 코드가 받는 것은 가중치 파일 둘뿐이다.
for (const f of ["src/App.jsx", ...files("src/app"), ...files("src/lib"), ...files("src/components")]) ok(!/api\/scan-board/.test(rd(f).replace(/^\s*(\/\/|\*).*$/gm, "")) || AI.BOARD_SCAN_ON, f + ": 꺼져 있는 서버 이미지 인식을 부름(BUG-344)");
{ const scan = files("src/lib/boardScan").concat("src/components/boardScanSheet.jsx").map(rd).join("\n");
  ok((scan.match(/\bfetch\(/g) || []).length === 1 && /fetch\(url\)/.test(scan) && !/XMLHttpRequest|sendBeacon|WebSocket|sbRpc|apiUrl/.test(scan), "기기 안 이미지 인식 코드가 가중치 파일 말고 다른 곳에 접속함. 확인 화면의 \"전송되지 않음\" 안내와 어긋남"); }
const hosts = new Map();
for (const f of [...files("api"), "src/App.jsx", ...files("src/app"), ...files("src/lib"), ...files("src/components")]) for (const m of rd(f).replace(/^\s*(\/\/|\*).*$/gm, "").matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]+)/g)) if (!hosts.has(m[1])) hosts.set(m[1], f);
for (const m of rd("vercel.json").matchAll(/connect-src ([^;]+)/g)) for (const h of m[1].matchAll(/(?:https|wss):\/\/(?:\*\.)?([a-z0-9.-]+)/g)) if (!hosts.has(h[1])) hosts.set(h[1], "vercel.json");
ok(hosts.size > 8, "외부 주소를 읽지 못함");
for (const [h, f] of hosts) {
  if (LINK_ONLY.has(h)) continue;
  const s = SERVICES.find(([re]) => re.test(h));
  if (!s) fails.push(f + ": " + h + "가 개인정보처리방침과 대조되지 않음. 이용자 정보가 가는 곳이면 LegalPage 4항에 적고 check-legal의 SERVICES에 추가할 것");
  else if (s[1] === "Gemini" && !AI.BOARD_SCAN_ON && !AI.UGC_TRANSLATE_ON) ok(!privacy.includes("Gemini"), "Gemini 기능이 꺼져 있는데 개인정보처리방침에 남아 있음");
  else ok(privacy.includes(s[1]), "개인정보처리방침에 " + s[1] + "이 없음(" + f + "가 " + h + "에 접속)");
}

// (v0.9.6) 서포터 결제를 여는 날(PAYWALL_OPEN) 빠뜨리면 안 되는 것. 닫혀 있는 동안은 시험 결제만 되고(개발자 전용) 방침의 결제 조항도 나오지 않는다.
const SUP = await import("../src/lib/supporter.js"), SITE = await import("../src/lib/siteConfig.js");
if (SUP.PAYWALL_OPEN) {
  ok(C && C.TERMS_VERSION > "2026-12-27", "결제를 열었는데 TERMS_VERSION이 예전 그대로임. 결제 조항에 다시 동의를 받아야 함");
  for (const k of ["상호", "대표자", "사업자등록번호", "통신판매업 신고번호"]) ok(SITE.BUSINESS_INFO.some(([n, v]) => n === k && v), "결제를 열었는데 구독 화면의 사업자 정보(siteConfig.js BUSINESS_INFO)에 " + k + "가 없음");
  ok(!/디지털 상품 구매 \| 아니요/.test(rd("STORE_POLICY.md")), "결제를 열었는데 STORE_POLICY.md의 디지털 상품 답이 '아니요'임");
}
ok(/\.\.\.\(PAYWALL_OPEN \? \[t\("토스페이먼츠/.test(legal) && legal.includes('t("9. 서포터 구독")'), "방침이나 약관에서 결제 조항이 사라짐");

// ④ 스토어 답안
const store = rd("STORE_POLICY.md");
if (C) ok(store.includes("동의 버전: " + C.TERMS_VERSION), "STORE_POLICY.md의 동의 버전이 다름. 방침이 바뀌었으면 데이터 보안 답안도 다시 확인할 것");
if (fails.length) { console.error("✖ check-legal 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-legal: 엔진 " + b.data.engines.length + "개, 라이브러리 " + b.data.libraries.length + "개, 글꼴 " + b.data.fonts.length + "개의 라이선스가 최신, 가입 두 경로 모두 동의 확인, 외부 주소 " + hosts.size + "곳 확인");
