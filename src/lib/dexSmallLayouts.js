// (v0.8.8, 사용자 요청) 업적·스킨 도감의 회로 모식도 배치 — 오프닝·마스터 도감과 같은 모양: 한가운데 회로 칩(좌표 원점)에서 동서남북으로 회로선이 뻗고, 그 위에 블록이 놓인다.
//  화면(app/dexTitles.jsx · app/dexSkins.jsx)과 검사(scripts/check-dex-schematics.mjs: 겹침·연결)가 같은 함수를 쓴다. 그리기·조작은 components/schematicFrame.jsx.
//  결과: { chip:{cx,cy,size}, nodes:[{id,kind,x,y,w,h,dir,pts(칩 중심 → 블록 꺾은선),…}], wires:[{key,pts}], plaques:[{key,dir,x,y,w,h}], dirs:[{dir,x,y}] }
const CHIP = 60, PLAQUE_W = 190, PLAQUE_H = 44, PLAQUE_AT = { N: 140, S: 140, E: 212, W: 212 };
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const box = (cx, cy, w, h) => ({ x: cx - w / 2, y: cy - h / 2, w, h });
function base() { return { chip: { cx: 0, cy: 0, size: CHIP }, nodes: [], wires: [], plaques: [], dirs: [] }; }
function plaque(L, dir) { const [ux, uy] = DIRS[dir], d = PLAQUE_AT[dir]; L.plaques.push({ key: dir, dir, ...box(ux * d, uy * d, PLAQUE_W, PLAQUE_H) }); }

/* ── 업적: 북 = 오프닝, 동 = 활동, 서 = 대국, 남 = 희귀(히든). 블록 하나가 칭호 갈래 하나다. ── */
export const ACH_W = 184, ACH_H = 72;
export const ACH_DIRS = [["N", "opening"], ["E", "activity"], ["W", "game"], ["S", "rare"]];
const GX = 18, TRUNK = 26, GY = 26;
/** groups: { opening:[key…], activity:[…], game:[…], rare:[…] } — 보이는 갈래만(검색이 아니라 "달성한 업적만 보기"로 거른 목록). */
export function layoutAchievements(groups) {
  const L = base();
  for (const [dir, cat] of ACH_DIRS) {
    const list = groups[cat] || []; if (!list.length) continue;
    plaque(L, dir);
    const [ux, uy] = DIRS[dir], vert = uy !== 0;
    // 줄기에 수직인 한 줄에 4칸(양쪽 2칸씩, 안쪽부터 채운다)
    const cross = vert ? [-1, 1, -2, 2].map((s) => Math.sign(s) * (TRUNK + ACH_W / 2 + (Math.abs(s) - 1) * (ACH_W + GX))) : [-1, 1, -2, 2].map((s) => Math.sign(s) * (TRUNK + ACH_H / 2 + (Math.abs(s) - 1) * (ACH_H + 14)));
    const start = vert ? 260 : PLAQUE_AT.E + PLAQUE_W / 2 + 30 + ACH_W / 2, step = vert ? ACH_H + GY : ACH_W + 24;
    const rows = Math.ceil(list.length / 4);
    for (let r = 0; r < rows; r++) {
      const at = start + r * step, inRow = list.slice(r * 4, r * 4 + 4), jx = ux * at, jy = uy * at;
      inRow.forEach((id, i) => {
        const cx = vert ? cross[i] : jx, cy = vert ? jy : cross[i];
        L.nodes.push({ id, kind: "series", dir, ...box(cx, cy, ACH_W, ACH_H), pts: [[0, 0], [jx, jy], [cx, cy]] });
      });
      for (const side of [-1, 1]) { const far = inRow.map((_, i) => cross[i]).filter((v) => Math.sign(v) === side); if (far.length) { const v = side * Math.max(...far.map(Math.abs)); L.wires.push({ key: dir + r + (side < 0 ? "a" : "b"), pts: [[jx, jy], vert ? [v, jy] : [jx, v]] }); } }
    }
    const end = start + (rows - 1) * step;
    L.wires.push({ key: dir, trunk: true, pts: [[0, 0], [ux * end, uy * end]] });
    L.dirs.push({ dir, x: ux * start, y: uy * start });
  }
  return L;
}

/* ── 스킨: 북 = 뽑기(상자·1회·5회·코인·확률), 서 = 기본·일반 세트, 동 = 희귀 세트, 남 = 티어 세트. 세트 한 줄 = 세트 판 → 기물 6칸 → 보드 칸. ── */
export const SET_HUB_W = 196, SET_CELL = 84, SET_GAP = 18;
const PIECES = ["P", "N", "B", "R", "Q", "K"], ROW_STEP = SET_CELL + 30;
/** west·east: 세트 id 배열(칩에서 가까운 갈래 순서 그대로 위→아래), south: 세트 id 하나, pool: 확률 칸으로 놓을 세트 id 배열 */
export function layoutSkins({ west, east, south, pool }) {
  const L = base();
  const cells = (setId) => [...PIECES.map((p) => ({ id: "pc:" + setId + ":" + p, kind: "piece", set: setId, piece: p })), { id: "bd:" + setId, kind: "board", set: setId }];
  for (const [dir, sets] of [["W", west], ["E", east]]) {
    if (!sets.length) continue;
    plaque(L, dir);
    const u = DIRS[dir][0], rail = PLAQUE_AT.E + PLAQUE_W / 2 + 26, y0 = -((sets.length - 1) * ROW_STEP) / 2, hubX = rail + 30 + SET_HUB_W / 2;
    sets.forEach((id, r) => {
      const y = y0 + r * ROW_STEP, end = hubX + SET_HUB_W / 2 + cells(id).length * (SET_CELL + SET_GAP) - SET_CELL / 2;
      const to = (x) => [[0, 0], [u * rail, 0], [u * rail, y], [u * x, y]];
      L.nodes.push({ id: "set:" + id, kind: "hub", set: id, dir, ...box(u * hubX, y, SET_HUB_W, SET_CELL), pts: to(rail + 30) });
      cells(id).forEach((c, i) => { const x = hubX + SET_HUB_W / 2 + SET_GAP + SET_CELL / 2 + i * (SET_CELL + SET_GAP); L.nodes.push({ ...c, dir, ...box(u * x, y, SET_CELL, SET_CELL), pts: to(x) }); });
      L.wires.push({ key: dir + id, pts: [[u * rail, y], [u * end, y]] });
    });
    if (sets.length > 1) L.wires.push({ key: dir + "rail", pts: [[u * rail, y0], [u * rail, -y0]] });
    L.wires.push({ key: dir, trunk: true, pts: [[0, 0], [u * rail, 0]] });
    L.dirs.push({ dir, x: u * hubX, y: 0 });
  }
  if (south) {
    plaque(L, "S");
    const hy = 250, by = 330, cy = 398, cs = cells(south), x0 = -((cs.length - 1) * (SET_CELL + SET_GAP)) / 2;
    L.nodes.push({ id: "set:" + south, kind: "hub", set: south, dir: "S", ...box(0, hy, SET_HUB_W, SET_CELL), pts: [[0, 0], [0, hy]] });
    cs.forEach((c, i) => { const x = x0 + i * (SET_CELL + SET_GAP); L.nodes.push({ ...c, dir: "S", ...box(x, cy, SET_CELL, SET_CELL), pts: [[0, 0], [0, by], [x, by], [x, cy]] }); L.wires.push({ key: "Sd" + i, pts: [[x, by], [x, cy]] }); });
    L.wires.push({ key: "Sbus", pts: [[x0, by], [-x0, by]] }, { key: "S", trunk: true, pts: [[0, 0], [0, by]] });
    L.dirs.push({ dir: "S", x: 0, y: 300 });
  }
  plaque(L, "N");
  const pullY = -222, chestY = -396, coinY = -568, rateBus = -626, rateY = -682,   // 뽑기 버튼은 상자 바로 아래 좌우 — 휴대폰 폭(100%)에서도 둘 다 보인다
     RW = 158, RH = 64;
  L.nodes.push({ id: "gacha:chest", kind: "chest", dir: "N", ...box(0, chestY, 236, 220), pts: [[0, 0], [0, chestY]] });
  L.nodes.push({ id: "gacha:1", kind: "pull", count: 1, dir: "N", ...box(-102, pullY, 176, 84), pts: [[0, 0], [0, pullY], [-102, pullY]] });
  L.nodes.push({ id: "gacha:5", kind: "pull", count: 5, dir: "N", ...box(102, pullY, 176, 84), pts: [[0, 0], [0, pullY], [102, pullY]] });
  L.nodes.push({ id: "gacha:coins", kind: "coins", dir: "N", ...box(0, coinY, 210, 56), pts: [[0, 0], [0, coinY]] });
  const rx0 = -((pool.length - 1) * (RW + SET_GAP)) / 2;
  pool.forEach((id, i) => { const x = rx0 + i * (RW + SET_GAP); L.nodes.push({ id: "rate:" + id, kind: "rate", set: id, dir: "N", ...box(x, rateY, RW, RH), pts: [[0, 0], [0, rateBus], [x, rateBus], [x, rateY]] }); L.wires.push({ key: "Nr" + i, pts: [[x, rateBus], [x, rateY]] }); });
  L.wires.push({ key: "Npull", pts: [[-102, pullY], [102, pullY]] }, { key: "Nbus", pts: [[rx0, rateBus], [-rx0, rateBus]] }, { key: "N", trunk: true, pts: [[0, 0], [0, rateBus]] });
  L.dirs.push({ dir: "N", x: 0, y: chestY });
  return L;
}
