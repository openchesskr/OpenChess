/** (v0.9.2) check-board-scan이 읽는 그림을 다시 만든다: 스킨마다 한 장과 다른 사이트 모양(위키백과 기물) 두 장. 가짜 앱 화면 안에 보드를 놓고 회색조로 줄여 담는다.
 *  실행: node scripts/board-scan/fixtures.mjs [위키백과 기물 폴더]   (폴더를 주지 않으면 그 두 장은 그대로 둔다) */
import { createRequire } from "node:module"; import { existsSync, readFileSync, writeFileSync } from "node:fs"; import { gzipSync } from "node:zlib"; import { fileURLToPath } from "node:url";
import { BOARD_SKINS, PIECE_IMG_SETS, boardSquareBg, pieceShadow } from "../../src/lib/theme.js";
const { chromium } = createRequire(import.meta.url)("playwright"), OUT = new URL("./fixtures.json", import.meta.url), W = 400, H = 640, Z = 45;
const FENS = ["r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1", "2r3k1/1q1nbppp/r3p3/3pP3/pPpP4/P1Q2N2/2RN1PPP/2R4K", "8/5pk1/4p1p1/3bP2p/1P1B1P1P/6P1/r4K2/3R4", "r2qk2r/pb1nbppp/1p2pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R"];
const uri = (p) => "data:image/" + (/png$/.test(p) ? "png" : "webp") + ";base64," + readFileSync(p).toString("base64"), pub = (s) => fileURLToPath(new URL("../../public" + s, import.meta.url));
const css = (o) => Object.entries(o).map(([k, v]) => k.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase()) + ":" + String(v).replace(/url\((\/[^)]+)\)/, (_, u) => "url(data:image/jpeg;base64," + readFileSync(pub(u)).toString("base64") + ")")).join(";").replace(/"/g, "'");
const art = process.argv[2], jobs = Object.keys(PIECE_IMG_SETS).map((id, i) => ({ name: "openchess-" + id, id, fen: FENS[i % 4], flip: i % 2 === 1 }));
if (art) jobs.push({ name: "wikipedia-brown", light: "#f0d9b5", dark: "#b58863", fen: FENS[1], flip: false }, { name: "wikipedia-green", light: "#ebecd0", dark: "#739552", fen: FENS[3], flip: true });
// app-*: 실제 앱을 찍은 화면(그림자, 좌표, 추천 화살표 포함). 만든 그림으로는 못 잡는 차이를 잡는다
const kept = existsSync(OUT) ? JSON.parse(readFileSync(OUT)).filter((f) => f.name.startsWith("app-") || (!art && f.name.startsWith("wikipedia"))) : [];
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: W, height: H } }), out = [];
for (const j of jobs) {
  const g = j.fen.split("/").map((r) => r.replace(/\d/g, (d) => ".".repeat(+d))); let h = "";
  for (let ri = 0; ri < 8; ri++) for (let ci = 0; ci < 8; ci++) {
    const r = j.flip ? 7 - ri : ri, c = j.flip ? 7 - ci : ci, light = (r + c) % 2 === 0, ch = g[r][c], w = ch === ch.toUpperCase(), bg = j.id ? boardSquareBg(BOARD_SKINS[j.id], light, r, c) : { background: light ? j.light : j.dark }; let im = "";
    if (ch !== "." && j.id) { const set = PIECE_IMG_SETS[j.id], m = set.images[ch.toUpperCase()][w ? "w" : "b"], q = Z * 0.74 * 0.74 / set.basePx; im = `<img src="${uri(pub(m.src))}" style="width:${m.w * q}px;height:${m.h * q}px;flex-shrink:0;filter:${pieceShadow(w)}">`; }
    else if (ch !== ".") im = `<img src="${uri(art + "/cburnett_" + (w ? "w" : "b") + ch.toUpperCase() + ".png")}" style="width:${Z}px;height:${Z}px">`;
    h += `<div style="height:${Z}px;display:flex;align-items:center;justify-content:center;${css(bg)}">${im}</div>`;
  }
  await page.setContent(`<body style="margin:0;background:#241509;color:#eee;font:14px sans-serif"><div style="padding:14px 20px;background:#3A2516">OpenChess 10:00</div><div style="margin:70px 20px 24px;display:grid;grid-template-columns:repeat(8,${Z}px)">${h}</div><div style="padding:0 20px">1. d4 d5 2. c4 e6 3. Nc3 Nf6</div></body>`);
  await page.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
  const png = (await page.screenshot()).toString("base64");
  const gray = await page.evaluate(async (b) => { const i = new Image(); i.src = "data:image/png;base64," + b; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let s = ""; for (let p = 0; p < d.length; p += 4) s += String.fromCharCode(Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2])); return btoa(s); }, png);
  out.push({ name: j.name, fen: j.fen, flip: j.flip, w: W, h: H, gz: gzipSync(Buffer.from(gray, "base64"), { level: 9 }).toString("base64") });
}
await browser.close();
writeFileSync(OUT, "[\n" + [...out, ...kept].map((o) => JSON.stringify(o)).join(",\n") + "\n]\n"); console.log("✔ fixtures.json " + (out.length + kept.length) + "장");
