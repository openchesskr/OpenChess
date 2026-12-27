/** (v0.9.2, BUG-316) 오픈소스 라이선스 목록과 전문을 설치된 패키지에서 만든다. 쓰는 곳: scripts/build-licenses.mjs(파일 쓰기), scripts/check-licenses.mjs(최신인지 확인).
 *  · 라이브러리: package-lock의 배포용 의존성 전체 + 앱에 들어가는 Capacitor 패키지. 버전과 저작권 문구는 설치된 패키지의 것을 그대로 쓴다.
 *  · 엔진, 글꼴, 안드로이드 라이브러리, 공개 자료는 패키지에서 알 수 없는 정보(소스 위치 등)가 있어 아래 표에 적는다. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const json = (p) => JSON.parse(readFileSync(ROOT + p, "utf8"));

// GPL은 "배포한 바로 그 버전"의 소스를 받을 수 있어야 한다. 엔진 패키지 버전을 올리면 source도 그 버전의 커밋이나 태그로 바꿀 것(npm view stockfish@버전 gitHead).
const ENGINES = {
  stockfish19: { version: "19.0.1", source: "https://github.com/nmrugg/stockfish.js/tree/v19.0.1", copyright: "Stockfish.js (c) 2026, Chess.com, LLC" },
  stockfish18: { version: "18.0.8", source: "https://github.com/nmrugg/stockfish.js/tree/93c994592dcf3b4b21052ab925e9b534df9c0918", copyright: "Stockfish.js (c) 2026, Chess.com, LLC" },
  stockfish171: { version: "17.1.0", source: "https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f", copyright: "Stockfish.js (c) 2025, Chess.com, LLC" },
};
const FONTS = ["Alfa Slab One", "Black Ops One", "Bodoni Moda", "Cormorant Garamond", "Gasoek One", "IBM Plex Sans KR", "Merriweather", "Noto Sans", "Noto Sans Devanagari", "Noto Sans JP", "Noto Sans KR", "Noto Sans SC", "Noto Serif KR", "Playfair Display"];
const DATA = [
  { name: "Lichess Puzzle Database", license: "CC0 1.0", url: "https://database.lichess.org/#puzzles" },
  { name: "lichess-org/chess-openings", license: "CC0 1.0", url: "https://github.com/lichess-org/chess-openings" },
];
const ANDROID = [
  { name: "AndroidX (AppCompat, Browser, Core, SplashScreen, WebKit)", license: "Apache-2.0", url: "https://developer.android.com/jetpack/androidx" },
  { name: "Apache Cordova Android", license: "Apache-2.0", url: "https://github.com/apache/cordova-android" },
  { name: "Firebase Cloud Messaging", license: "Apache-2.0", url: "https://github.com/firebase/firebase-android-sdk" },
  { name: "Kotlin Coroutines", license: "Apache-2.0", url: "https://github.com/Kotlin/kotlinx.coroutines" },
  { name: "ion-android-filesystem", license: "MIT", url: "https://github.com/ionic-team/ion-android-filesystem" },
];
// 패키지로 설치하지 않고 소스를 가져와 쓰는 것
const VENDORED = [{ name: "@scoriiu/fenshot", version: "0.1.6", license: "MIT", url: "https://github.com/scoriiu/fenshot", file: "src/lib/boardScan/LICENSE-fenshot.txt" }];
const BUILD_ONLY = new Set(["loose-envify", "js-tokens", "@capacitor/cli"]);   // 만들 때만 쓰고 사이트와 앱에 들어가지 않는 것

const homepage = (p) => { const r = typeof p.repository === "string" ? p.repository : (p.repository && p.repository.url) || ""; const u = r.replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/^ssh:\/\/git@/, "https://").replace(/^github:/, "").replace(/\.git$/, ""); return /^https:/.test(u) ? u : u ? "https://github.com/" + u : "https://www.npmjs.com/package/" + p.name; };

export function shippedPackages() {
  const lock = json("package-lock.json").packages, pkg = json("package.json"), out = new Set();
  const add = (n) => { if (out.has(n) || BUILD_ONLY.has(n) || /^stockfish\d/.test(n)) return; const l = lock["node_modules/" + n]; if (!l) return; out.add(n); Object.keys(l.dependencies || {}).forEach(add); };
  Object.keys(pkg.dependencies).forEach(add);
  Object.keys(pkg.devDependencies).filter((n) => n.startsWith("@capacitor/")).forEach(add);
  return [...out].sort();
}

/** { data: 화면이 읽는 목록, text: 전문 모음, gpl: GPL-3.0 전문 } */
export function buildLicenses() {
  const errors = [], groups = new Map(), libraries = [];
  for (const n of shippedPackages()) {
    const dir = "node_modules/" + n + "/";
    if (!existsSync(ROOT + dir)) { errors.push(n + ": 설치돼 있지 않음(npm ci)"); continue; }
    const p = json(dir + "package.json"), file = readdirSync(ROOT + dir).find((f) => /^(licen[sc]e|copying)/i.test(f));
    const license = typeof p.license === "string" ? p.license : "";
    if (!license) errors.push(n + ": package.json에 라이선스가 없음");
    libraries.push({ name: n, version: p.version, license, url: homepage(p) });
    const body = file ? readFileSync(ROOT + dir + file, "utf8").replace(/\r\n/g, "\n").trim() : license + " (" + homepage(p) + ")";
    if (!groups.has(body)) groups.set(body, []); groups.get(body).push(n + " " + p.version);
  }
  for (const { file, ...v } of VENDORED) { libraries.push(v); const body = readFileSync(ROOT + file, "utf8").trim(); if (!groups.has(body)) groups.set(body, []); groups.get(body).push(v.name + " " + v.version); }
  libraries.sort((a, b) => (a.name < b.name ? -1 : 1));
  const engines = Object.entries(ENGINES).map(([alias, e]) => {
    const p = json("node_modules/" + alias + "/package.json");
    if (p.version !== e.version) errors.push(alias + ": 설치된 버전 " + p.version + "과 소스 링크의 버전 " + e.version + "이 다름. ENGINES의 version과 source를 그 버전으로 바꿀 것");
    return { name: "Stockfish.js " + e.version, license: "GPL-3.0", ...e };
  });
  const line = "=".repeat(78), apache = readFileSync(ROOT + "scripts/lib/apache-2.0.txt", "utf8").trim();
  const text = "OpenChess third-party licenses\n\nStockfish.js is licensed under the GNU GPL v3. See gpl-3.0.txt.\n\n" + [...groups].map(([b, names]) => line + "\n" + names.join("\n") + "\n" + line + "\n\n" + b + "\n").join("\n")
    + "\n" + line + "\n" + ANDROID.filter((a) => a.license === "Apache-2.0").map((a) => a.name).join("\n") + "\n(Android app)\n" + line + "\n\n" + apache + "\n";
  return { errors, data: { engines, libraries, android: ANDROID, fonts: FONTS, data: DATA }, text, gpl: readFileSync(ROOT + "node_modules/stockfish19/Copying.txt", "utf8") };
}
export const OUTPUTS = (b) => ({ "src/data/licenses.json": JSON.stringify(b.data, null, 1) + "\n", "public/legal/licenses.txt": b.text, "public/legal/gpl-3.0.txt": b.gpl });
