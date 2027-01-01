#!/usr/bin/env node
/** (v0.9.0) 앱(Capacitor) 빌드 — 웹 빌드(dist)를 앱용으로 만들고 android/·ios/에 옮긴다. 실행: npm run build:app
 *   ① 빌드 전 검사(run-checks). --skip-checks로 건너뛸 수 있다(방금 통과한 뒤 다시 빌드할 때).
 *   ② vite build. API 주소(VITE_API_BASE)는 지정하지 않으면 운영 주소를 쓴다. 상대 주소로 두면 앱에서 /api/* 가 모두 실패한다.
 *   ③ 앱에 넣지 않는 파일 제거(큰 엔진 등) — scripts/prune-app-engines.mjs
 *   ④ index.html에 콘텐츠 보안 정책(CSP)을 넣는다. 웹은 vercel.json 헤더로 받지만 앱은 기기 안의 파일이라 헤더가 없다.
 *   ⑤ iOS 프로젝트의 앱 버전을 package.json에 맞추고(안드로이드는 build.gradle이 직접 읽는다) cap sync.
 *  Supabase 접속 정보(VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY)가 없으면 로그인이 안 되는 앱이 만들어지므로 멈춘다.
 *  화면만 확인할 때는 --no-backend를 붙인다. --web-only는 ④까지만 하고 끝낸다. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { appCsp } from "./lib/appCsp.mjs";
import { SERVER_URL } from "../src/lib/siteConfig.js";
import { appBoot } from "../src/lib/storeArt.js";
import { iosVersion } from "./lib/appVersion.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const has = (f) => process.argv.includes(f);
const env = { ...loadEnv("production", root, "VITE_"), ...process.env };
if (!env.VITE_API_BASE) env.VITE_API_BASE = SERVER_URL;
if (new URL(env.VITE_API_BASE).host === "openchess.kr") { console.error("✖ build-app: VITE_API_BASE가 www 없는 openchess.kr이면 앱의 모든 서버 호출이 막힌다(BUG-328). " + SERVER_URL + "을 쓸 것"); process.exit(1); }
if (!/^https:\/\//.test(env.VITE_API_BASE)) { console.error("✖ build-app: VITE_API_BASE는 https 주소여야 한다: " + env.VITE_API_BASE); process.exit(1); }
if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
  const msg = "VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY가 없어 로그인·저장이 안 되는 앱이 만들어진다";
  if (!has("--no-backend")) { console.error("✖ build-app: " + msg + ". .env.local에 넣거나, 화면만 확인하려면 --no-backend를 붙일 것"); process.exit(1); }
  console.warn("⚠ build-app: " + msg);
}
// 푸시 알림은 Firebase 설정 파일이 있을 때만 켠다. 없는 채로 켜면 로그인한 순간 앱이 종료된다.
env.VITE_PUSH = existsSync(root + "android/app/google-services.json") ? "android" : "";
if (!env.VITE_PUSH) console.warn("⚠ build-app: android/app/google-services.json이 없어 채팅·친구·대국 알림이 없는 앱이 만들어진다(APP_BUILD.md)");
const run = (args) => { const r = spawnSync(process.execPath, args, { cwd: root, env, stdio: "inherit" }); if (r.status !== 0) process.exit(r.status || 1); };

run(has("--skip-checks") ? ["scripts/build-master-shards.mjs"] : ["scripts/run-checks.mjs"]);
run(["node_modules/vite/bin/vite.js", "build"]);
run(["scripts/prune-app-engines.mjs"]);

const htmlPath = root + "dist/index.html", html = readFileSync(htmlPath, "utf8");
const vercel = JSON.parse(readFileSync(root + "vercel.json", "utf8"));
const out = html.replace('<meta charset="utf-8" />', '<meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="' + appCsp(vercel, env.VITE_API_BASE) + '" />');
if (out === html) { console.error("✖ build-app: index.html에 CSP를 넣을 자리를 찾지 못함"); process.exit(1); }
const boot = appBoot(out);
if (!boot.includes("#boot{background:#F3E9D6") || !boot.includes('aria-label="OpenChess"')) { console.error("✖ build-app: index.html의 로딩 화면을 앱 아이콘과 같게 바꾸지 못함"); process.exit(1); }
writeFileSync(htmlPath, boot);

if (!has("--web-only")) {
  const pbx = root + "ios/App/App.xcodeproj/project.pbxproj", v = iosVersion(JSON.parse(readFileSync(root + "package.json", "utf8")).version);
  const s = readFileSync(pbx, "utf8"), n = s.replace(/MARKETING_VERSION = [^;]+;/g, "MARKETING_VERSION = " + v.marketing + ";").replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, "CURRENT_PROJECT_VERSION = " + v.build + ";");
  if (n !== s) writeFileSync(pbx, n);
  run(["node_modules/@capacitor/cli/bin/capacitor", "sync"]);
}
console.log("✔ build-app: API " + env.VITE_API_BASE + (has("--web-only") ? ", dist 준비 완료" : ", android/·ios/ 동기화 완료"));
