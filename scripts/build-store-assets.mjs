/**
 * (v0.9.3) Google Play 등록 이미지를 만든다. 글(이름, 소개, 화면 위 문구)은 store/listing.json 한 곳에서 읽는다.
 *  · 앱 아이콘 store/icon-512.png, 대표 이미지 store/feature-1024x500.png → 저장소에 넣는다(글자가 로고뿐이라 모든 언어 공용).
 *  · 스크린샷 store/out/<언어>/<phone|tablet7|tablet10>/NN-이름.jpg → 용량이 커서 저장소에 넣지 않는다. Actions "store-assets"의 Artifacts로 받는다.
 *  · 게스트 상태로 실제 화면을 조작해 찍는다(로그인 정보나 다른 이용자의 자료가 들어가지 않게).
 *
 *   npx vite build && npx vite preview --port 4173   (다른 터미널)
 *   npm run store:assets                       # 전부
 *   npm run store:assets -- art                # 아이콘, 대표 이미지만
 *   npm run store:assets -- ko-KR phone bot    # 언어, 기기, 화면을 골라서
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.STORE_SHOTS_URL || "http://localhost:4173";
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = await import("playwright")); }
const listing = JSON.parse(readFileSync(path.join(ROOT, "store/listing.json"), "utf8"));
const version = readFileSync(path.join(ROOT, "src/app/changelog.js"), "utf8").match(/version: "([\d.]+)"/)[1];

// 스크린샷 = 짧은 문구 + 실제 화면. w·h는 결과 크기, view는 화면을 띄울 폰·태블릿의 CSS 크기, scale은 확대 배율, top은 문구 자리 높이.
const DEVICES = {
  phone: { w: 1080, h: 1920, view: [360, 640], scale: 2.5, top: 320, font: 62 },
  tablet7: { w: 1200, h: 1920, view: [600, 912], scale: 1.8, top: 278, font: 66 },
  tablet10: { w: 2560, h: 1600, view: [1280, 800], scale: 1.68, top: 256, font: 84 },
};
const TABLET_SCENES = ["analysis", "bot", "puzzle", "deckmate"];

// ── 화면 조작 ──
const boardRect = (page) => page.evaluate(() => {
  const list = [...document.querySelectorAll("div")].filter((e) => e.children.length >= 64 && e.children.length <= 70).map((e) => e.getBoundingClientRect())
    .filter((r) => r.width > 200 && Math.abs(r.width - r.height) < 3 && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.top < innerHeight);
  const r = list.sort((a, b) => b.width - a.width)[0];
  return r ? { x: r.x, y: r.y, w: r.width } : null;
});
async function move(page, uci) {
  const b = await boardRect(page);
  if (!b) throw new Error("체스판을 찾지 못함");
  for (const s of [uci.slice(0, 2), uci.slice(2)]) {
    await page.mouse.click(b.x + (s.charCodeAt(0) - 96.5) * b.w / 8, b.y + (8.5 - Number(s[1])) * b.w / 8);
    await page.waitForTimeout(250);
  }
}
async function tap(page, label, exact = false) {
  const loc = page.getByText(label, { exact }).last();
  await loc.waitFor({ state: "attached", timeout: 15000 });
  await loc.click({ timeout: 8000 });
}
const SCENES = {
  async analysis(page) {
    for (const m of ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6"]) { await move(page, m); await page.waitForTimeout(700); }
    await page.waitForTimeout(9000);
  },
  async bot(page, tr) {
    await tap(page, tr("봇과 플레이하기")); await page.waitForTimeout(1200);
    await tap(page, tr("대국 시작")); await page.waitForTimeout(2500);
    for (const m of ["e2e4", "g1f3", "f1c4", "d2d3"]) { await move(page, m); await page.waitForTimeout(3500); }
  },
  async puzzle(page, tr) {
    await tap(page, tr("무한한 탐구의 세계")); await page.waitForTimeout(1500);
    await tap(page, tr("다음 단계")); await page.waitForTimeout(3500);
  },
  async deckmate(page, tr) {
    await tap(page, tr("봇과 플레이하기")); await page.waitForTimeout(900);
    await tap(page, tr("보통"), true); await page.waitForTimeout(8000);
  },
  async lesson(page, tr) {
    await tap(page, tr("다음 레슨")); await page.waitForTimeout(2200);
    for (let i = 0; i < 5; i++) { await page.getByRole("button", { name: tr("다음"), exact: true }).last().click({ timeout: 6000 }); await page.waitForTimeout(900); }
  },
  async skins(page, tr) {
    await page.waitForTimeout(1500);
    await tap(page, tr("스킨"), true); await page.waitForTimeout(3500);
    const box = page.locator("input").first();
    await box.fill(tr("나이트")); await page.waitForTimeout(500); await box.press("Enter");
    await page.locator("[data-schem-card]").first().waitFor({ timeout: 8000 }); await page.waitForTimeout(3000);
  },
  async minigames(page) {
    await page.mouse.move(page.viewportSize().width / 2, 400);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(150); }
    await page.waitForTimeout(1200);
  },
};
const ROUTES = { analysis: "/analysis", bot: "/play/standard", puzzle: "/play", deckmate: "/play/deckmate", lesson: "/learn", skins: "/book", minigames: "/play" };

const args = process.argv.slice(2);
const pick = (all) => { const s = args.filter((a) => all.includes(a)); return s.length ? s : all; };
const known = new Set([...Object.keys(listing), ...Object.keys(DEVICES), ...Object.keys(SCENES), "art"]);
const unknown = args.filter((a) => !known.has(a));
if (unknown.length) { console.error("✖ 알 수 없는 값: " + unknown.join(", ")); process.exit(1); }
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@600;700&family=Noto+Sans+JP:wght@700&family=Noto+Sans+SC:wght@700&family=Noto+Sans+Devanagari:wght@700&display=block">';
const FAMILY = { ko: "'IBM Plex Sans KR'", en: "'IBM Plex Sans KR'", es: "'IBM Plex Sans KR'", ja: "'Noto Sans JP'", zh: "'Noto Sans SC'", hi: "'Noto Sans Devanagari'" };
const file = (p) => "data:image/" + path.extname(p).slice(1) + ";base64," + readFileSync(path.join(ROOT, p)).toString("base64");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const browser = await chromium.launch();

async function render(html, w, h, out) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: "networkidle" });
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); });
  mkdirSync(path.dirname(out), { recursive: true });
  // 크기가 꽉 찬 불투명 화면이라 투명 채널 없는 PNG로 저장된다(대표 이미지와 스크린샷의 조건)
  await page.screenshot({ path: out, ...(out.endsWith(".jpg") ? { type: "jpeg", quality: 92 } : {}) });
  await page.close();
}

// 파셋 킹: 옆모습 점을 위에서 아래로 잇고, 띠마다 세로 네 면으로 나눠 왼쪽 위 빛으로 명암을 준다. ramp는 밝음 → 어두움 6단계.
const KING = [[13, 62], [40, 78], [47, 90], [41, 100], [25, 158], [39, 166], [39, 177], [27, 185], [25, 212], [31, 268], [43, 330], [58, 340], [58, 356], [50, 364], [74, 402], [78, 432], [78, 470]];
const KING_GOLD = new Set([1, 5, 11]);   // 금테로 칠하는 띠
const GOLD = ["#F6DF9E", "#E3BE6A", "#C99C45", "#A97C30", "#855E22", "#5E4117"];
function facetKing(ramp) {
  const cuts = [-1, -0.42, 0.22, 0.68, 1], tone = [1, 0, 3, 4], poly = (pts, c) => `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")}" fill="${c}" stroke="${c}" stroke-width=".5"/>`;
  let out = "";
  for (let b = 0; b < KING.length - 1; b++) {
    const [w0, y0] = KING[b], [w1, y1] = KING[b + 1], R = KING_GOLD.has(b) ? GOLD : ramp, lean = w1 < w0 ? 1 : 0;   // 아래로 좁아지는 띠는 빛을 덜 받는다
    for (let k = 0; k < 4; k++) {
      const q = [[cuts[k] * w0, y0], [cuts[k + 1] * w0, y0], [cuts[k + 1] * w1, y1], [cuts[k] * w1, y1]], at = (n) => R[Math.min(5, tone[k] + lean + n)];
      if (y1 - y0 < 14) out += poly(q, at(0));
      else out += (b + k) % 2 ? poly([q[0], q[1], q[2]], at(0)) + poly([q[0], q[2], q[3]], at(1)) : poly([q[0], q[1], q[3]], at(0)) + poly([q[1], q[2], q[3]], at(1));
    }
  }
  // 십자가(네 날개 × 두 면)와 하이라이트 보석 하나
  const cx = (pts, c) => poly(pts, c);
  out += cx([[0, 36], [-10, 10], [0, 7]], GOLD[0]) + cx([[0, 36], [0, 7], [10, 10]], GOLD[2]) + cx([[0, 36], [-26, 26], [-28, 36]], GOLD[1]) + cx([[0, 36], [-28, 36], [-26, 46]], GOLD[3])
    + cx([[0, 36], [26, 26], [28, 36]], GOLD[2]) + cx([[0, 36], [28, 36], [26, 46]], GOLD[4]) + cx([[0, 36], [-12, 64], [0, 66]], GOLD[2]) + cx([[0, 36], [0, 66], [12, 64]], GOLD[4]);
  out += cx([[-4, 108], [-13, 126], [-4, 126]], "#FFF6D8") + cx([[-4, 108], [-4, 126], [5, 126]], GOLD[1]) + cx([[-13, 126], [-4, 146], [-4, 126]], GOLD[1]) + cx([[-4, 126], [-4, 146], [5, 126]], GOLD[3]);
  return out;
}

const CREAM = "#F3E9D6";   // 앱 아이콘 바탕(android ic_launcher_background, iOS, 설치용 아이콘과 같은 색)
async function art() {
  // 아이콘(v0.9.3, 사용자 지정): 크림색 정사각형에 나이트만. 모서리는 Google Play가 둥글게 자르므로 네모를 꽉 채운다.
  await render(`<body style="margin:0;width:512px;height:512px;display:grid;place-items:center;background:${CREAM}"><img src="${file("public/icons/icon-512.png")}" style="width:428px;height:428px"></body>`, 512, 512, path.join(ROOT, "store/icon-512.png"));
  // 대표 이미지(v0.9.3): 백과 흑으로 나뉜 화면. 얇은 Open과 굵은 Chess 사이가 경계이고, 글자색도 경계에서 뒤집힌다.
  // 가장자리가 잘릴 수 있어 글자는 가운데에 두고, 아이콘과 겹치지 않게 나이트 대신 킹을 쓴다.
  const TOP = 515, BOT = 462, L = `polygon(0 0,${TOP}px 0,${BOT}px 500px,0 500px)`, R = `polygon(${TOP}px 0,1024px 0,1024px 500px,${BOT}px 500px)`;
  const word = (c) => `<div style="position:absolute;left:268px;top:188px;width:488px;height:112px;overflow:hidden"><div style="position:absolute;left:-152px;top:-58px;width:640px;height:212.7px;background:${c};-webkit-mask:url(${file("public/OpenChessLogo.webp")}) 0 0/100% 100%"></div></div>`;
  const king = (x, y, k, ramp) => `<svg width="1024" height="500" style="position:absolute;inset:0"><g transform="translate(${x} ${y}) scale(${k})">${facetKing(ramp)}</g></svg>`;
  const plane = (pts, c) => `<polygon points="${pts}" fill="${c}"/>`, bg = (x) => `<svg width="1024" height="500" style="position:absolute;inset:0">${x}</svg>`;
  await render(`<body style="margin:0;width:1024px;height:500px;position:relative;overflow:hidden;background:#1B1009">
    <div style="position:absolute;inset:0;clip-path:${L};background:#F3E9D6">${bg(plane("0,0 300,0 0,360", "#FBF5E8") + plane("0,500 0,360 210,500", "#E8DABD") + plane("300,0 516,0 470,370", "#EFE3CB"))}${king(134, 62, 1.12, ["#7A614B", "#5B4635", "#3E2D20", "#2B1D13", "#1D120B", "#120A05"])}${word("#2A1A0F")}</div>
    <div style="position:absolute;inset:0;clip-path:${R};background:#1F130A">${bg(plane("515,0 760,0 488,250", "#2C1C10") + plane("1024,0 1024,330 790,0", "#291A0F") + plane("1024,500 1024,330 830,500", "#140B05"))}${king(890, 62, 1.12, ["#FFFAEE", "#F3E8D2", "#DDCBA8", "#BFA67C", "#9C8259", "#73603F"])}${word("linear-gradient(180deg,#F0D796,#C99C45)")}</div>
  </body>`, 1024, 500, path.join(ROOT, "store/feature-1024x500.png"));
  console.log("✔ 아이콘, 대표 이미지");
}

async function shot(locale, device, scene, no) {
  const { ui, captions } = listing[locale], D = DEVICES[device];
  const dict = ui === "ko" ? {} : (await import(path.join(ROOT, "src/lib/i18n", ui + ".js"))).default;
  const tr = (ko) => dict[ko] || ko;
  const ctx = await browser.newContext({ viewport: { width: D.view[0], height: D.view[1] }, deviceScaleFactor: D.scale, isMobile: true, hasTouch: true, locale });
  await ctx.addInitScript(({ ui, version }) => {
    try {
      const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      localStorage.setItem("occ_lang", ui); localStorage.removeItem("occ_lang_auto");
      localStorage.setItem("oc_learn_pager_seen", "1");
      localStorage.setItem("oc_attend_celebrate_date", today);
      if (!localStorage.getItem("chess_state_v5:guest")) localStorage.setItem("chess_state_v5:guest", JSON.stringify({ dismissedAnnounceVersion: version, dailyPuzzleHideDate: today }));
    } catch { /* 무시 */ }
  }, { ui, version });
  const page = await ctx.newPage();
  await page.goto(BASE + ROUTES[scene], { waitUntil: "load", timeout: 45000 });
  await page.addStyleTag({ content: 'header a[href="/about"] { visibility: hidden !important }' });   // 버전 표기는 스토어 화면에서 금방 낡아 보이므로 가린다
  await page.waitForTimeout(3000);
  await SCENES[scene](page, tr);
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  await ctx.close();
  const sw = Math.round(D.view[0] * D.scale), left = Math.round((D.w - sw) / 2);
  await render(`${FONTS}<body style="margin:0;width:${D.w}px;height:${D.h}px;position:relative;overflow:hidden;background:radial-gradient(ellipse at 28% 0,#6A431F 0,#34200F 46%,#150C06 100%)">
    <div style="position:absolute;left:0;right:0;top:0;height:${D.top}px;display:grid;place-items:center"><div id="cap" style="max-width:${D.w - 110}px;text-align:center;font:700 ${D.font}px/1.28 ${FAMILY[ui]},sans-serif;color:#FAF2E2;letter-spacing:-.01em;text-wrap:balance;word-break:${ui === "ko" ? "keep-all" : "normal"}">${esc(captions[scene])}</div></div>
    <img src="data:image/png;base64,${png}" style="position:absolute;left:${left}px;top:${D.top}px;width:${sw}px;border-radius:44px 44px 0 0;box-shadow:0 0 0 10px #0D0704,0 0 0 13px #A67C3A,0 30px 90px rgba(0,0,0,.6)">
  </body>`, D.w, D.h, path.join(ROOT, "store/out", locale, device, String(no).padStart(2, "0") + "-" + scene + ".jpg"));
}

const artOnly = args.length > 0 && args.every((a) => a === "art");
if (!args.length || args.includes("art")) await art();
const failed = [];
if (!artOnly) {
  const queue = [];
  for (const locale of pick(Object.keys(listing))) for (const device of pick(Object.keys(DEVICES))) {
    const all = device === "phone" ? Object.keys(SCENES) : TABLET_SCENES;
    const want = args.filter((a) => SCENES[a]);
    all.forEach((scene, i) => { if (!want.length || want.includes(scene)) queue.push([locale, device, scene, i + 1]); });
  }
  const total = queue.length;
  // 엔진이 도는 화면이 많아 CPU 수만큼만 함께 찍는다. 실패한 화면은 한 번 더 찍는다.
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism())) }, async () => {
    for (let j; (j = queue.shift());) {
      try { await shot(...j); } catch (e) {
        if (j[4]) { failed.push(j.slice(0, 3).join("/") + ": " + e.message.split("\n")[0]); continue; }
        queue.push([...j.slice(0, 4), true]);
      }
    }
  }));
  console.log("스크린샷 " + (total - failed.length) + "/" + total + "장 → store/out/");
}
await browser.close();
if (failed.length) { console.error("✖ 찍지 못한 화면\n  " + failed.join("\n  ")); process.exit(1); }
