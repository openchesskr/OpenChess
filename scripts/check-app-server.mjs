#!/usr/bin/env node
/** (v0.9.1, BUG-328) 운영 서버가 앱의 요청을 받는지 실제로 확인한다. 앱 빌드(Actions app-build)에서 실행한다(네트워크가 필요해 빌드 전 검사에는 넣지 않는다).
 *  ① 앱이 부르는 주소(SERVER_URL)는 다른 주소로 넘기지 않고, 두 앱 출처를 허용한다. 넘기는 응답에는 허용 헤더가 없어 앱의 요청이 모두 막힌다
 *  ② 큰 엔진 목록과 파일이 있고 크기가 목록과 같다
 *  ③ (경고만, 배포 전에는 옛 파일일 수 있다) 앱 링크 파일을 넘기지 않고 주며, 내용이 저장소의 파일과 같다. 안드로이드와 iOS는 넘기는 주소의 확인 파일을 인정하지 않는다 */
import { readFileSync } from "node:fs";
import { SERVER_URL, SITE_URL } from "../src/lib/siteConfig.js";
import { APP_ORIGINS } from "../api/_lib/cors.js";
const fails = [], warns = [];
const req = async (url, opts) => { for (let i = 0; ; i++) try { return await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20000), ...opts }); } catch (e) { if (i >= 2) throw new Error(url + ": " + (e.cause?.message || e.message)); await new Promise((r) => setTimeout(r, 2000)); } };
const where = (r) => r.status + (r.headers.get("location") ? " → " + r.headers.get("location") : "");

for (const origin of APP_ORIGINS) for (const p of ["/api/auth-login", "/api/lichess", "/api/pvp-finish"]) {
  const r = await req(SERVER_URL + p, { method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type,authorization" } });
  if (r.status !== 204 || r.headers.get("access-control-allow-origin") !== origin) fails.push(SERVER_URL + p + " 가 앱(" + origin + ")을 허용하지 않음: " + where(r));
}
const mr = await req(SERVER_URL + "/engine/manifest.json", { headers: { Origin: APP_ORIGINS[0] } });
if (mr.status !== 200 || mr.headers.get("access-control-allow-origin") !== "*") fails.push("엔진 목록을 앱에서 읽을 수 없음: " + where(mr));
else for (const [id, e] of Object.entries(await mr.json())) for (const f of e.files) {
  const r = await req(SERVER_URL + "/engine/" + e.dir + "/" + f.name, { method: "HEAD", headers: { "Accept-Encoding": "identity" } }), n = r.headers.get("content-length");
  if (r.status !== 200 || (n && Number(n) !== f.size)) fails.push(id + " " + f.name + ": " + where(r) + ", 크기 " + n + "(목록 " + f.size + ")");
}
for (const f of ["assetlinks.json", "apple-app-site-association"]) { const r = await req(SITE_URL + "/.well-known/" + f); const same = r.status === 200 && JSON.stringify(await r.json().catch(() => null)) === JSON.stringify(JSON.parse(readFileSync(new URL("../public/.well-known/" + f, import.meta.url), "utf8"))); if (!same) warns.push(SITE_URL + "/.well-known/" + f + " " + where(r) + (r.status === 200 ? " 저장소의 파일과 다름(아직 배포 전)" : "") + ". 배포되기 전까지 공유 링크가 앱으로 열리지 않는다"); }

for (const w of warns) console.log("::warning::" + w);
if (fails.length) { console.error("✖ check-app-server 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-app-server: " + SERVER_URL + "가 앱의 요청을 받고, 큰 엔진 파일이 목록과 같다");
