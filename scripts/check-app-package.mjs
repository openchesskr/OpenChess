#!/usr/bin/env node
/** (v0.9.1) 만들어진 안드로이드 앱 파일(APK·AAB) 검사. 앱 빌드(Actions app-build) 끝에서 실행한다. 웹 빌드 전 검사에는 넣지 않는다(앱 파일과 안드로이드 SDK가 있어야 한다).
 *  실행: node scripts/check-app-package.mjs <파일.apk|파일.aab>… [--signed]
 *   ① 앱 식별자, 버전 이름(package.json), 버전 번호, 대상 SDK
 *   ② 권한이 아래 허용 목록 안에 있는지. 플러그인이 조용히 추가한 권한은 스토어 심사와 데이터 보안 답안에 영향을 준다
 *   ③ 스토어용(release)은 디버그 가능한 앱이 아니고, 16KB 메모리 페이지 기기에서 열리게 정렬돼 있다(Play 요건)
 *   ④ --signed: 모든 파일이 android/keystore.properties의 고정 키로 서명돼 있다. 키가 빌드마다 바뀌면 업데이트 설치가 거절된다(BUG-315)
 *   ⑤ AAB 크기가 200MB 아래, 비밀 파일이 들어 있지 않다 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2), signed = args.includes("--signed"), files = args.filter((a) => !a.startsWith("--"));
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
if (!files.length || !sdk) { console.error("✖ check-app-package: 앱 파일 경로와 ANDROID_HOME이 필요하다"); process.exit(1); }
const vers = readdirSync(join(sdk, "build-tools")).filter((v) => /^\d+\.\d+\.\d+$/.test(v)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const tool = (n) => join(sdk, "build-tools", vers.at(-1), n);
const run = (cmd, a, env) => { const r = spawnSync(cmd, a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, ...env } }); if (r.error) throw r.error; return { code: r.status, out: r.stdout + r.stderr }; };
const fails = [];

const APP = "kr.openchess.app", MIN_TARGET = 36;
const PERMISSIONS = new Set([
  "android.permission.INTERNET", "android.permission.ACCESS_NETWORK_STATE",
  "android.permission.VIBRATE",                                                  // 진동
  "android.permission.POST_NOTIFICATIONS", "android.permission.RECEIVE_BOOT_COMPLETED",   // 알림, 다시 켠 뒤 일일 퍼즐 알림 유지
  "android.permission.WAKE_LOCK", "com.google.android.c2dm.permission.RECEIVE",  // Firebase 알림 받기
  APP + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",                             // androidx가 앱 안에서만 쓰는 권한
]);
const SECRET = /(^|\/)(keystore\.properties|signing-secrets\.txt|\.env[^/]*|[^/]*\.(jks|keystore|p12)|[^/]*firebase-adminsdk[^/]*)$/;
const digits = (s) => s.replace(/:/g, "").toLowerCase();

const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version, [ma, mi, pa] = version.split(".").map(Number);
const wantCode = (ma * 10000 + mi * 100 + pa) * 10000 + Number(process.env.GITHUB_RUN_NUMBER || 0) % 10000;
let wantCert = null;
if (signed) {
  const props = Object.fromEntries(readFileSync(join(root, "android/keystore.properties"), "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const r = run("keytool", ["-list", "-v", "-keystore", join(root, "android", props.storeFile), "-alias", props.keyAlias, "-storepass:env", "OC_KS_PASS"], { OC_KS_PASS: props.storePassword });
  wantCert = (/SHA256: ([0-9A-F:]{95})/.exec(r.out) || [])[1];
  if (!wantCert) { console.error("✖ check-app-package: 서명 키를 열 수 없음(비밀번호와 키 파일이 짝이 맞는지 확인)"); process.exit(1); }
}

for (const f of files) {
  const bad = (m) => fails.push(f.split("/").at(-1) + ": " + m), aab = f.endsWith(".aab");
  if (!existsSync(f)) { bad("파일이 없음"); continue; }
  const names = run("unzip", ["-Z1", f]).out.split("\n");
  for (const n of names) if (SECRET.test(n)) bad("비밀 파일이 들어 있음: " + n);
  if (!names.some((n) => n.endsWith("assets/public/index.html"))) bad("웹 화면이 들어 있지 않음");
  const mb = statSync(f).size / 1048576; if (mb > 190) bad("크기 " + Math.round(mb) + "MB(Play 한도 200MB)");
  let cert;
  if (aab) {
    cert = (/SHA256: ([0-9A-F:]{95})/.exec(run("keytool", ["-printcert", "-jarfile", f]).out) || [])[1];
    if (signed && !/jar verified\./.test(run("jarsigner", ["-verify", f]).out)) bad("서명 확인 실패");
  } else {
    const b = run(tool("aapt2"), ["dump", "badging", f]).out, pick = (re) => (re.exec(b) || [])[1], release = !/^application-debuggable/m.test(b);
    if (pick(/^package: name='([^']+)'/m) !== APP) bad("앱 식별자가 다름");
    if (pick(/versionName='([^']+)'/) !== version) bad("버전 이름 " + pick(/versionName='([^']+)'/) + " ≠ package.json " + version);
    if (Number(pick(/versionCode='(\d+)'/)) !== wantCode) bad("버전 번호 " + pick(/versionCode='(\d+)'/) + " ≠ " + wantCode);
    if (!(Number(pick(/^targetSdkVersion:'(\d+)'/m)) >= MIN_TARGET)) bad("대상 SDK가 " + MIN_TARGET + "보다 낮음");
    for (const m of b.matchAll(/^uses-permission[^:]*: name='([^']+)'/gm)) if (!PERMISSIONS.has(m[1])) bad("허용 목록에 없는 권한 " + m[1] + ". 꼭 필요하면 이 파일의 목록과 스토어 데이터 보안 답안에 함께 추가할 것");
    if (/release/.test(f) && !release) bad("스토어용인데 디버그 가능한 앱임");
    if (release && run(tool("zipalign"), ["-c", "-P", "16", "4", f]).code !== 0) bad("16KB 페이지 정렬이 맞지 않음");
    const v = run(tool("apksigner"), ["verify", "--print-certs", f]);
    if (v.code !== 0) bad("서명 확인 실패"); cert = (/certificate SHA-256 digest: ([0-9a-f]{64})/.exec(v.out) || [])[1];
  }
  if (signed && digits(cert || "") !== digits(wantCert)) bad("고정 키가 아닌 다른 키로 서명됨");
  console.log("  " + f.split("/").at(-1) + " " + mb.toFixed(1) + "MB, 서명 " + (cert ? digits(cert).slice(0, 16) + "…" : "없음"));
}
if (fails.length) { console.error("✖ check-app-package 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-app-package: 앱 파일 " + files.length + "개가 " + version + "(" + wantCode + ") 기준에 맞다" + (signed ? "\n  고정 키 지문(SHA-256): " + wantCert : ", 고정 키 서명은 확인하지 않음"));
