/** (v0.9.5, 사용자 요청) 기본 기물 스킨 그림을 만든다: public/pieces/classic/{white,black}-<기물>.webp. 실행: node scripts/build-default-pieces.mjs
 *  그림은 앱 아이콘, 링크 미리보기와 같은 2D 기물(src/lib/storeArt.js)이고, 대국용으로만 색 대비를 높이고 얇은 테두리(뒤에 깐 넓은 실루엣)를 두른다.
 *  캔버스를 기물에 꼭 맞게 자르므로 어느 기물이든 칸 정중앙에 놓인다. 크기 표(마지막에 출력)는 theme.js의 PIECE_IMG_SETS.classic과 같아야 한다(check-skins가 검사). */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { piece } from "../src/lib/storeArt.js";
const { chromium } = createRequire(import.meta.url)("playwright");
const OUT = new URL("../public/pieces/classic/", import.meta.url), S = 4;   // S: 그림 좌표 1칸당 픽셀
const TONE = { white: { a: "#FFFDF6", b: "#D2AC74", rim: "#5A3A24", w: 3.2 }, black: { a: "#4A2E1A", b: "#170D06", rim: "#D9BD8C", w: 2.2 } };
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage(), table = {};
for (const [K, t] of Object.entries({ P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king" })) for (const [side, c] of Object.entries(TONE)) {
  const rim = `<g stroke="${c.rim}" stroke-width="${c.w}" stroke-linejoin="round">${piece(t, 0, 0, 1, c.rim, c.rim)}</g>`;
  // 도형끼리 맞닿은 자리에 테두리 색이 비치지 않게 면마다 같은 색으로 아주 조금 넓힌다
  const body = piece(t, 0, 0, 1, c.a, c.b).replaceAll(`fill="${c.a}"`, `fill="${c.a}" stroke="${c.a}" stroke-width=".7"`).replaceAll(`fill="${c.b}"`, `fill="${c.b}" stroke="${c.b}" stroke-width=".7"`);
  const r = await page.evaluate(async ({ g, S, pad }) => {
    document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${g}</svg>`;
    // 오른쪽 면을 자르는 clip이 있는 묶음은 화면에 보이는 것보다 넓게 잡히므로 왼쪽 면 묶음(전체 실루엣)의 크기를 쓴다
    const b = document.querySelector("svg g g g").getBBox(), x = b.x - pad, y = b.y - pad, w = Math.ceil((b.width + pad * 2) * S), h = Math.ceil((b.height + pad * 2) * S);
    const img = new Image(); img.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w / S} ${h / S}">${g}</svg>`); await img.decode();
    const cv = Object.assign(document.createElement("canvas"), { width: w, height: h }); cv.getContext("2d").drawImage(img, 0, 0);
    return { w, h, data: cv.toDataURL("image/webp", 0.95).split(",")[1] };
  }, { g: `<g>${rim}</g>${body}`, S, pad: c.w / 2 });
  writeFileSync(new URL(side + "-" + t + ".webp", OUT), Buffer.from(r.data, "base64"));
  (table[K] ||= []).push([r.w, r.h]);
}
await browser.close();
console.log("✔ 기본 기물 12장. 크기 표(백, 흑): " + JSON.stringify(table));
