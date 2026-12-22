// (v0.8.8) 도감 네 모식도(오프닝·마스터·업적·스킨)의 공통 규칙.
//  · 업적·스킨 배치: 블록·명판·칩이 겹치지 않고, 모든 블록이 칩에서 시작하는 회로선에 이어진다.
//  · 카드: 어떤 자리의 블록을 눌러도 모식도 영역 밖으로 나가지 않고(BUG-290), 카드 위 휠은 카드만 스크롤한다(BUG-288).
//  · 분석 탭에 다녀와도 보던 자리가 그대로다(BUG-289), 주소도 화면과 함께 바뀐다(BUG-291).
//  · 전류 색은 평소 점선(황동)과 같고, 칩 윤곽에는 선을 긋지 않는다. 영역 높이는 정사각형에 가깝게.
import { readFileSync } from "node:fs";
import { layoutAchievements, layoutSkins } from "../src/lib/dexSmallLayouts.js";
import { cardArea, placeCard, packView, unpackView, trimPolyStart, polyLen, CHIP_CLEAR } from "../src/lib/schematicCard.js";
import { dexPanelHeight, DEX_NAV_H } from "../src/lib/dexPanel.js";
import { SCHEMATIC_ELECTRIC, SCHEMATIC_SELECT_GOLD } from "../src/lib/schematicGeometry.js";
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };

// ── 1. 배치: 겹침·연결 ──
const onSeg = ([x, y], [a, b]) => Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) < 0.5 && x >= Math.min(a[0], b[0]) - 0.5 && x <= Math.max(a[0], b[0]) + 0.5 && y >= Math.min(a[1], b[1]) - 0.5 && y <= Math.max(a[1], b[1]) + 0.5;
function checkLayout(L, name) {
  const chip = { id: "칩", x: -L.chip.size / 2, y: -L.chip.size / 2, w: L.chip.size, h: L.chip.size };
  const boxes = [chip, ...L.plaques.map((p) => ({ ...p, id: "명판 " + p.key })), ...L.nodes];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) fails.push(name + ": " + a.id + " / " + b.id + " 겹침");
  }
  ok(new Set(L.nodes.map((n) => n.id)).size === L.nodes.length, name + ": 블록 id 중복");
  const segs = L.wires.flatMap((w) => w.pts.slice(1).map((p, i) => [w.pts[i], p]));
  for (const n of L.nodes) {
    const last = n.pts[n.pts.length - 1];
    ok(n.pts[0][0] === 0 && n.pts[0][1] === 0, name + ": " + n.id + " 경로가 칩에서 시작하지 않음");
    ok(last[0] >= n.x - 1 && last[0] <= n.x + n.w + 1 && last[1] >= n.y - 1 && last[1] <= n.y + n.h + 1, name + ": " + n.id + " 경로가 블록에 닿지 않음");
    for (let i = 1; i < n.pts.length; i++) {
      const [p, q] = [n.pts[i - 1], n.pts[i]];
      ok(p[0] === q[0] || p[1] === q[1], name + ": " + n.id + " 회로선이 직각이 아님");
      for (let k = 0; k <= 8; k++) { const m = [p[0] + (q[0] - p[0]) * k / 8, p[1] + (q[1] - p[1]) * k / 8]; if (!segs.some((s) => onSeg(m, s))) { fails.push(name + ": " + n.id + " 앞의 회로선이 끊김 (" + m.map(Math.round) + ")"); break; } }
    }
  }
}
const ids = (p, n) => Array.from({ length: n }, (_, i) => p + i);
for (const c of [[28, 12, 8, 6], [1, 1, 1, 1], [0, 1, 0, 0], [5, 3, 2, 7], [44, 20, 20, 20]]) checkLayout(layoutAchievements({ opening: ids("o", c[0]), activity: ids("a", c[1]), game: ids("g", c[2]), rare: ids("r", c[3]) }), "업적 " + c);
for (const c of [[3, 3, 5], [1, 1, 1], [5, 4, 9], [2, 0, 3]]) checkLayout(layoutSkins({ west: ids("w", c[0]), east: ids("e", c[1]), south: "tier", pool: ids("p", c[2]) }), "스킨 " + c);

// ── 2. 카드는 언제나 영역 안 ──
let placed = 0;
for (const [bw, bh, vw, vh, top] of [[1080, 820, 1280, 900, 193], [1080, 820, 1280, 900, -90], [354, 599, 390, 844, 173], [354, 599, 390, 844, -200], [324, 420, 360, 640, 173], [1880, 1000, 1920, 1080, 0]])
  for (const fs of [false, true]) {
    const area = cardArea({ top, height: bh, width: bw }, vw, vh, { fs });
    ok(area.top >= 0 && area.bottom <= bh && area.left >= 0 && area.right <= bw, "카드 영역이 박스를 벗어남");
    for (const vertical of [false, true]) for (const [W, H] of [[280, 288], [280, 900], [420, 300]])
      for (let x = -200; x <= bw + 100; x += 90) for (let y = -120; y <= bh + 100; y += 90) {
        const f = placeCard({ node: { x, y, w: 110, h: 50 }, W, H, area, vertical, scale: 1.1 }), h = Math.min(H, f.maxH) * f.scale; placed++;
        if (f.left < area.left - 0.5 || f.left + W * f.scale > area.right + 0.5 || f.top < area.top - 0.5 || f.top + h > area.bottom + 0.5) { fails.push("카드가 모식도 밖으로 나감: 박스 " + [bw, bh] + " 블록 " + [x, y] + " 카드 " + [W, H]); x = y = 1e9; }
      }
  }

// ── 3. 보던 자리: 저장 → 복원 왕복, 트리가 자라 칩 좌표가 바뀌어도 같은 곳 ──
const size = { w: 1080, h: 820 }, c1 = { x: 900, y: 1200 }, pan = { x: -410, y: -730 }, z = 0.75, v = packView(pan, z, size, c1);
const same = (a, b) => a && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
const u1 = unpackView(v, c1, size), c2 = { x: 1500, y: 2100 }, u2 = unpackView(v, c2, size);
ok(u1 && same(u1, pan) && u1.z === z, "보던 자리가 저장 → 복원 뒤 달라짐");
ok(u2 && same({ x: u2.x + c2.x * z, y: u2.y + c2.y * z }, { x: pan.x + c1.x * z, y: pan.y + c1.y * z }), "트리가 자란 뒤 보던 자리가 어긋남");
ok(!unpackView(null, c1, size), "저장한 자리가 없는데 복원함");

// ── 4. 전류 색·칩 여백·높이 ──
ok(SCHEMATIC_ELECTRIC === SCHEMATIC_SELECT_GOLD, "전류 색이 평소 회로 점선 색과 다름");
const app = rd("src/App.jsx"), surge = (app.match(/@keyframes (?:dexSurgeGlow|dexNodeSurge|dexChipSurge)\{(?:[^{}]*\{[^{}]*\})*\}/g) || []);
ok(surge.length === 3 && surge.every((s) => (s.match(/rgba\([^)]*\)/g) || []).every((c) => c.startsWith("rgba(212,162,58"))), "전류 애니메이션에 황동이 아닌 색이 있음");
ok(surge.length === 3 && !/shadow|border|outline/.test(surge.find((s) => s.includes("dexChipSurge"))), "칩 윤곽에 전류 선·빛이 그려짐");
const trimmed = trimPolyStart([[0, 0], [0, -100], [50, -100]], 30 + CHIP_CLEAR);
ok(Math.abs(polyLen(trimmed) - (150 - 30 - CHIP_CLEAR)) < 0.01 && trimmed[0][1] === -(30 + CHIP_CLEAR), "전류 선이 칩 밖에서 시작하지 않음");
ok(dexPanelHeight(900, 193, false, 0, 1080) >= 1080 * 0.7 && dexPanelHeight(1400, 193, false, 0, 1080) >= 1080 * 0.88, "모식도 영역이 정사각형에 가깝지 않음");
for (const h of [600, 760, 900, 1100, 1400]) ok(dexPanelHeight(h, 193, false, 0, 1080) <= Math.max(400, h - DEX_NAV_H), "모식도 영역이 한 화면보다 큼(" + h + ")");

// ── 5. 네 모식도가 같은 부품을 쓴다 ──
const SITES = ["src/app/dex.jsx", "src/app/dexMasters.jsx", "src/components/schematicFrame.jsx"];
for (const f of SITES) { const s = rd(f); for (const n of ["wheelOnCard(", "trimPolyStart(", "packView(", "unpackView(", "useFitPanelHeight("]) ok(s.includes(n), f + ": " + n + ") 를 쓰지 않음"); }
ok(/\{\.\.\.SCHEM_CARD\}/.test(rd("src/app/dex.jsx")) && /\{\.\.\.SCHEM_CARD\}/.test(rd("src/components/schematicFrame.jsx")) && /\{\.\.\.SCHEM_CARD\}/.test(rd("src/components/tournamentView.jsx")), "도감 카드에 SCHEM_CARD 표시가 없음(휠이 뒤 모식도로 샘)");
for (const f of ["src/app/dexTitles.jsx", "src/app/dexSkins.jsx"]) { const s = rd(f); ok(/<SchematicFrame/.test(s) && /<SchemSideCard/.test(s), f + ": 공용 모식도(SchematicFrame)·카드(SchemSideCard)를 쓰지 않음"); }
const open = (app.match(/const openSansOnBoard = [\s\S]{0,2600}/) || [""])[0];
ok(/urlTabRef\.current = "analysis"/.test(open) && /pushState\([^\n]*TAB_PATH\.analysis/.test(open), "도감에서 분석 탭으로 넘어갈 때 주소가 바뀌지 않음(BUG-291)");

if (fails.length) { console.error("✗ check-dex-schematics 실패:\n  " + [...new Set(fails)].slice(0, 20).join("\n  ")); process.exit(1); }
console.log("✓ check-dex-schematics: 업적·스킨 배치(겹침 없음·회로 연결), 카드 자리 " + placed + "가지가 모두 영역 안, 보던 자리 복원, 전류 색·칩 여백·높이가 유지된다");
