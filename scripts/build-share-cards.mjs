/** (v0.9.4, 사용자 요청) 링크 미리보기 그림을 만든다: public/og/<언어>/<카드>.png (1200×630). 글은 share/cards.mjs, 그림은 scripts/lib/shareArt.mjs.
 *   npm run share:cards              # 전부
 *   npm run share:cards -- ko play   # 언어, 카드를 골라서
 *   npm run share:cards -- masters-each [선수 주소...]   # 마스터 카드(public/og/master/<벌>/<선수>.png). 전부 말고 고른 선수만 그릴 수도 있다
 *  다 만들면 share/cards.lock.json에 글과 그림의 지문을 남긴다. check-share-cards가 이 지문으로 "글만 고치고 그림은 안 만든" 상태를 막는다. */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { CARDS, SHARE_LANGS } from "../share/cards.mjs";
import { ART } from "./lib/shareArt.mjs";
import { cardHash } from "./lib/sharePages.mjs";
import { MASTERS, MASTER_SETS, masterCard, masterHash } from "./lib/shareMasters.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), OUT = process.env.SHARE_OUT || path.join(ROOT, "public/og");
const { chromium } = createRequire(import.meta.url)("playwright");
const want = process.argv.slice(2), pick = (l) => { const w = l.filter((x) => want.includes(x)); return w.length ? w : l; };
const FAMILY = { ko: "'Outfit','Noto Sans KR'", ja: "'Outfit','Noto Sans JP'", zh: "'Outfit','Noto Sans SC'", hi: "'Outfit','Noto Sans Devanagari'", en: "Outfit", es: "Outfit", uz: "Outfit" };
const FONTS = "https://fonts.googleapis.com/css2?family=Outfit:wght@600;800&family=Noto+Sans+KR:wght@700;900&family=Noto+Sans+JP:wght@700;900&family=Noto+Sans+SC:wght@700;900&family=Noto+Sans+Devanagari:wght@700;900&display=block";
const logo = "data:image/webp;base64," + readFileSync(path.join(ROOT, "public/OpenChessLogo.webp")).toString("base64");
// 로고 파일에서 글자 부분만 오려 한 가지 색으로 칠한다
const wordmark = (color, k) => `<div style="width:${488 * k}px;height:${112 * k}px;overflow:hidden;position:relative"><div style="position:absolute;left:0;top:0;transform:scale(${k});transform-origin:0 0"><div style="position:absolute;left:-152px;top:-58px;width:640px;height:212.7px;background:${color};-webkit-mask:url(${logo}) 0 0/100% 100%"></div></div></div>`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
function html(key, lang) {
  const [name, head] = CARDS[key][lang], a = ART[key], big = lang === "hi" ? 1.3 : 1.16;
  const text = (color, extra = "") => `<div id="head" style="font-weight:${/en|es|uz/.test(lang) ? 800 : 900};line-height:${big};letter-spacing:${/en|es|uz/.test(lang) ? "-.025em" : lang === "hi" ? 0 : "-.035em"};color:${color};white-space:nowrap;${extra}">${esc(head).replace(/\n/g, "<br>")}</div>`;
  const body = a.full
    ? `<div style="position:absolute;inset:0">${a.full()}</div><div style="position:absolute;left:300px;width:600px;top:0;height:630px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px"><div>${wordmark(a.ink, .78)}</div><div id="fit" style="width:540px;text-align:center" data-max="50">${text(C_BR)}</div></div>`
    : `<div style="position:absolute;left:570px;top:0;width:630px;height:630px;overflow:hidden"><svg width="630" height="630" viewBox="0 0 630 630">${a.art()}</svg></div>
      <div style="position:absolute;left:60px;top:58px;opacity:.96">${wordmark(a.ink, .46)}</div>
      <div id="fit" style="position:absolute;left:60px;width:462px;bottom:64px" data-max="76"><div id="tag" style="display:inline-block;white-space:nowrap;background:${a.tag};color:${a.tagInk};font-weight:700;font-size:32px;line-height:1.2;padding:9px 18px 10px;margin-bottom:24px">${esc(name)}</div>${text(a.ink)}</div>`;
  return `<body style="margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:${a.bg};font-family:${FAMILY[lang]},sans-serif">${body}</body>`;
}
const mastersOnly = want.includes("masters-each");
function masterHtml(slug, set) {
  const c = masterCard(slug, set), ko = set === "ko";
  return `<body style="margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:${c.bg};font-family:${FAMILY[ko ? "ko" : "en"]},sans-serif">
    <div style="position:absolute;left:570px;top:0;width:630px;height:630px"><svg width="630" height="630" viewBox="0 0 630 630">${c.art}</svg></div>
    <div style="position:absolute;left:60px;top:58px;opacity:.96">${wordmark(c.ink, .46)}</div>
    <div id="fit" style="position:absolute;left:60px;width:462px;bottom:60px" data-max="${c.lines.length > 1 ? 88 : 104}">${c.tag ? `<div style="display:inline-flex;align-items:center;gap:12px;background:${c.tagBg};color:#2E1C10;font-weight:800;font-size:30px;line-height:1.2;padding:9px 18px 10px;margin-bottom:22px;white-space:nowrap">${c.tag}</div>` : ""}
      <div id="head" style="font-weight:${ko ? 900 : 800};line-height:1.1;letter-spacing:-.03em;color:${c.ink};white-space:nowrap">${c.lines.map(esc).join("<br>")}</div>
      <div style="display:flex;align-items:center;gap:22px;margin-top:26px;white-space:nowrap" id="foot">${c.foot}</div></div></body>`;
}
/** 평평한 그림이라 PNG를 줄 필터 없이 다시 압축하면 화질 그대로 용량이 크게 준다. */
function shrink(png, indexed = false) {
  let p = 8, head, data = []; while (p < png.length) { const n = png.readUInt32BE(p), t = png.toString("latin1", p + 4, p + 8), d = png.subarray(p + 8, p + 8 + n); if (t === "IHDR") head = d; if (t === "IDAT") data.push(d); p += n + 12; }
  const w = head.readUInt32BE(0), h = head.readUInt32BE(4), bpp = { 2: 3, 6: 4 }[head[9]], raw = inflateSync(Buffer.concat(data)), row = w * bpp, px = Buffer.alloc(row * h), out = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) { const i = y * row + x, a = x >= bpp ? px[i - bpp] : 0, b = y ? px[i - row] : 0, c = y && x >= bpp ? px[i - row - bpp] : 0, q = a + b - c, A = Math.abs(q - a), B = Math.abs(q - b), Q = Math.abs(q - c);
    px[i] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, A <= B && A <= Q ? a : B <= Q ? b : c][f]; }
    for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) out[y * (w * 3 + 1) + 1 + x * 3 + k] = px[y * row + x * bpp + k]; }
  const pal = indexed && palette(out, w, h);
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, "latin1"); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; }, ih = Buffer.from(head); ih[9] = pal ? 3 : 2;
  if (pal) return Buffer.concat([png.subarray(0, 8), chunk("IHDR", ih), chunk("PLTE", pal[0]), chunk("IDAT", deflateSync(pal[1], { level: 9, memLevel: 9 })), chunk("IEND", Buffer.alloc(0))]);
  return Buffer.concat([png.subarray(0, 8), chunk("IHDR", ih), chunk("IDAT", deflateSync(out, { level: 9, memLevel: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
/** 256색으로 줄인다(마스터 카드 732장의 용량). 많이 쓰인 색부터 서로 충분히 다른 색을 고르고, 나머지는 가장 가까운 색으로 바꾼다. 바뀌는 것은 가장자리의 중간색뿐이다. */
function palette(rgb, w, h) {
  const n = new Map(), row = w * 3 + 1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * row + 1 + x * 3, c = (rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2]; n.set(c, (n.get(c) || 0) + 1); }
  const all = [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0]), d = (a, b) => ((a >> 16) - (b >> 16)) ** 2 + (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 + ((a & 255) - (b & 255)) ** 2;
  let set = all; for (let t = 60; set.length > 256; t *= 1.5) { set = []; for (const c of all) { if (set.every((s) => d(s, c) > t)) set.push(c); if (set.length > 256) break; } }
  const near = new Map(all.map((c) => { let k = 0, m = Infinity; set.forEach((s, i) => { const v = d(s, c); if (v < m) { m = v; k = i; } }); return [c, k]; }));
  const px = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * row + 1 + x * 3; px[y * (w + 1) + 1 + x] = near.get((rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2]); }
  return [Buffer.from(set.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255])), px];
}
const C_BR = "#7A4E2C";
const browser = await chromium.launch();
const jobs = mastersOnly ? MASTER_SETS.flatMap((l) => pick(Object.keys(MASTERS)).map((k) => ["master/" + l, k])) : pick(Object.keys(SHARE_LANGS)).flatMap((l) => pick(Object.keys(CARDS)).map((k) => [l, k])), total = jobs.length, small = [];
await Promise.all([0, 1, 2, 3].map(async () => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<head><link rel="stylesheet" href="${FONTS}"></head><body></body>`, { waitUntil: "networkidle" });
  for (let j; (j = jobs.shift());) {
    const [l, k] = j, set = mastersOnly && l.slice(7);
    const px = await page.evaluate(async (h) => {
      const d = new DOMParser().parseFromString(h, "text/html"); document.body.replaceWith(d.body);
      const fit = document.getElementById("fit"), head = document.getElementById("head"), tag = document.getElementById("tag"); let s = +fit.dataset.max; const set = () => { head.style.fontSize = s + "px"; }; set();
      const wants = getComputedStyle(document.body).fontFamily.split(",").slice(0, -1);
      await Promise.all(wants.flatMap((f) => [600, 700, 800, 900].map((w) => document.fonts.load(w + " 40px " + f, head.textContent + (tag ? tag.textContent : ""))))); await document.fonts.ready;
      await Promise.all([...document.querySelectorAll("image,img")].map((i) => i.decode && i.decode()));
      while (s > 30 && head.scrollWidth > fit.clientWidth) { s -= 1; set(); }
      if (tag) { let q = 32; while (q > 16 && tag.offsetWidth > fit.clientWidth) { q--; tag.style.fontSize = q + "px"; } }
      const foot = document.getElementById("foot"); if (foot && foot.scrollWidth > fit.clientWidth) { const v = foot.lastElementChild; let q = 27; while (q > 18 && foot.scrollWidth > fit.clientWidth) { q--; v.style.fontSize = q + "px"; } }
      return foot && foot.scrollWidth > fit.clientWidth ? 0 : s;
    }, set ? masterHtml(k, set) : html(k, l));
    if (px < 40) small.push(l + "/" + k + " " + px + "px");
    mkdirSync(path.join(OUT, l), { recursive: true });
    writeFileSync(path.join(OUT, l, k + ".png"), shrink(await page.screenshot(), !!set));
  }
}));
await browser.close();
if (!process.env.SHARE_OUT) {
  const lock = path.join(ROOT, "share/cards.lock.json"), old = existsSync(lock) ? JSON.parse(readFileSync(lock, "utf8")) : {};
  if (mastersOnly) for (const l of MASTER_SETS) for (const k of pick(Object.keys(MASTERS))) old["master/" + l + "/" + k] = masterHash(k, l);
  else for (const l of pick(Object.keys(SHARE_LANGS))) for (const k of pick(Object.keys(CARDS))) old[l + "/" + k] = cardHash(k, l);
  writeFileSync(lock, JSON.stringify(Object.fromEntries(Object.entries(old).sort()), null, 1) + "\n");
}
console.log("카드 " + total + "장" + (small.length ? ", 글자가 작은 카드: " + small.join(", ") : ""));
