/**
 * (v0.9.3) Google Play 등록 자료 검사(prebuild). store/listing.json의 글과 store/의 이미지가 등록 조건에 맞는지 본다.
 *  · 글자 수: 이름 30, 짧은 소개 80, 자세한 소개 4000. 이름에 이모지·순위·가격 표현 금지
 *  · 모든 언어에 스크린샷 문구가 빠짐없이 있어야 한다(build-store-assets.mjs의 SCENES와 같은 목록)
 *  · 아이콘 512×512(1MB 이하), 대표 이미지 1024×500(투명 채널 없음). store/out이 있으면 스크린샷 크기와 장수도 본다
 *  · 소개 글의 메인 퍼즐 수는 실제 데이터와 같아야 한다
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { PATH_CHAPTERS, PATH_LEVELS, PATH_PER } from "../src/lib/puzzlePathChapters.js";
const MAIN_PUZZLES = PATH_CHAPTERS.length * PATH_LEVELS * PATH_PER;
const root = new URL("../", import.meta.url), read = (p) => readFileSync(new URL(p, root));
const fails = [], bad = (m) => fails.push(m);
const listing = JSON.parse(read("store/listing.json")), src = read("scripts/build-store-assets.mjs").toString();
const scenes = [...src.slice(src.indexOf("const SCENES"), src.indexOf("const ROUTES")).matchAll(/^  async (\w+)\(/gm)].map((m) => m[1]);
if (scenes.length < 4 || scenes.length > 8) bad("폰 스크린샷은 4~8장이어야 함(지금 " + scenes.length + ")");
const BANNED = /#\s?1\b|\bbest\b|\bfree\b|\btop\b|\bsale\b|최고|무료|1위|할인|無料|最高|免费|最佳|gratis|mejor|मुफ़?्त|सर्वश्रेष्ठ/i;
const EMOJI = /\p{Extended_Pictographic}/u, len = (s) => [...s].length;
for (const [loc, L] of Object.entries(listing)) {
  for (const [k, max] of [["title", 30], ["short", 80], ["full", 4000]]) {
    if (!L[k]) { bad(loc + ": " + k + " 없음"); continue; }
    if (len(L[k]) > max) bad(loc + ": " + k + " " + len(L[k]) + "자(최대 " + max + ")");
    if (EMOJI.test(L[k])) bad(loc + ": " + k + "에 이모지");
    const hit = L[k].match(BANNED); if (hit) bad(loc + ": " + k + "에 순위·가격 표현 '" + hit[0] + "'");
  }
  for (const s of scenes) if (!L.captions?.[s]) bad(loc + ": 스크린샷 문구 '" + s + "' 없음");
  for (const s of Object.keys(L.captions || {})) if (!scenes.includes(s)) bad(loc + ": 쓰지 않는 문구 '" + s + "'");
  for (const text of [L.full, L.captions?.puzzle]) if (!String(text).replace(/(\d)[.,](\d{3})/g, "$1$2").includes(String(MAIN_PUZZLES))) bad(loc + ": 메인 퍼즐 수가 실제(" + MAIN_PUZZLES + ")와 다름");
}
const png = (p) => { const b = read(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 4 || b[25] === 6, size: b.length }; };
const icon = png("store/icon-512.png"), feat = png("store/feature-1024x500.png");
if (icon.w !== 512 || icon.h !== 512 || icon.size > 1024 * 1024) bad("아이콘은 512×512, 1MB 이하여야 함");
if (feat.w !== 1024 || feat.h !== 500 || feat.alpha) bad("대표 이미지는 1024×500, 투명 채널 없음이어야 함");
// 설치된 앱의 아이콘 바탕이 스토어 아이콘과 같은 크림색인지
const cream = (read("src/lib/storeArt.js").toString().match(/cr:\s*'(#\w{6})'/) || [])[1], droid = read("android/app/src/main/res/values/ic_launcher_background.xml").toString();
if (!cream || !droid.includes(cream)) bad("안드로이드 아이콘 바탕색(ic_launcher_background.xml)이 스토어 아이콘 색 " + cream + "과 다름");
// (v0.9.5, 사용자 요청) 앱 시작 화면이 앱 아이콘과 같은 바탕색, 같은 나이트인지 — 네이티브(안드로이드, iOS) → 웹뷰 바탕 → 로딩 화면이 이어진다
const { appBoot } = await import("../src/lib/storeArt.js");
const html = read("index.html").toString(), boot = appBoot(html), sb = read("ios/App/App/Base.lproj/LaunchScreen.storyboard").toString();
const rgb = ["red", "green", "blue"].map((c) => Math.round(255 * Number((sb.match(new RegExp(c + '="([\\d.]+)"')) || [])[1])).toString(16).padStart(2, "0")).join("").toUpperCase();
if (!/windowSplashScreenBackground">@color\/ic_launcher_background</.test(read("android/app/src/main/res/values/styles.xml").toString())) bad("안드로이드 시작 화면 바탕이 앱 아이콘 바탕색이 아님");
if ("#" + rgb !== cream) bad("iOS 시작 화면 바탕 #" + rgb + "이 앱 아이콘 색과 다름");
if (JSON.parse(read("capacitor.config.json").toString()).backgroundColor !== cream) bad("capacitor.config.json 바탕색이 앱 아이콘 색과 다름(시작 화면 뒤에 다른 색이 번쩍임)");
if (!boot.includes("#boot{background:" + cream) || !boot.includes('<svg role="img"')) bad("앱의 로딩 화면(appBoot)이 index.html에 적용되지 않음");
for (const [d, n] of [["mdpi", 288], ["hdpi", 432], ["xhdpi", 576], ["xxhdpi", 864], ["xxxhdpi", 1152]]) if (png("android/app/src/main/res/mipmap-" + d + "/ic_splash.png").w !== n) bad(d + " 시작 화면 그림이 " + n + "px이 아님(npm run store:assets -- art)");
const jpg = (b) => { for (let i = 2; i < b.length;) { const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return [0, 0]; };
let shots = 0;
if (existsSync(new URL("store/out/", root)) && process.argv.includes("--shots")) for (const loc of Object.keys(listing)) for (const [dev, w, h, n] of [["phone", 1080, 1920, scenes.length], ["tablet7", 1200, 1920, 4], ["tablet10", 2560, 1600, 4]]) {
  const dir = new URL("store/out/" + loc + "/" + dev + "/", root), files = existsSync(dir) ? readdirSync(dir) : [];
  if (files.length !== n) bad(loc + "/" + dev + ": 스크린샷 " + files.length + "장(필요 " + n + ")");
  for (const f of files) { const b = readFileSync(new URL(f, dir)), [a, c] = jpg(b); shots++; if (a !== w || c !== h || b.length > 8e6 || b.length < 40000) bad(loc + "/" + dev + "/" + f + ": 크기 이상 " + a + "×" + c + ", " + b.length + "바이트"); }
}
if (fails.length) { console.error("✖ check-store-listing\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-store-listing: " + Object.keys(listing).length + "개 언어 소개 글, 아이콘, 대표 이미지" + (shots ? ", 스크린샷 " + shots + "장" : "") + " 정상");
