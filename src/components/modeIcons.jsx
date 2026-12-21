// (v0.8.1, 사용자 요청) 플레이 모드 아이콘(24×24) — 모드 소개 박스·매칭 화면·프로필 미니게임 전적이 같은 아이콘을 쓴다.
//  미니게임 4종을 다시 디자인했다(예전: 봉투처럼 보이던 사각 조준, 두 마름모, 룩+화살 등 뜻이 약했다).
//   · 좌표 인지  — 네 조각 고리 조준경 + 고리 틈으로 들어오는 십자 날 + 가운데 보석(칸을 짚는다)
//   · 나이트 레이스 — 오른쪽으로 달리는 나이트 + 뒤로 끌리는 속도선(끝이 가늘어지는 면)
//   · 무한 체크메이트 — 끝없이 도는 화살표 고리 + 가운데 메이트 기호 "#"(v0.8.1 2차)
//   · 백랭크 러시아워 — 러시아워 퍼즐 차고: 위쪽 출구 틀 + 엉킨 상아 블록 + 출구로 빠져나가는 금빛 룩(v0.8.1 3차)
//   · 데크메이트(v0.8.6) — 비스듬히 겹친 카드 두 장(뒤 카드 어둡게, 앞 카드는 왼쪽 위 밝은 면 / 오른쪽 아래 어두운 면) + 앞 카드 가운데 보석
//  CLAUDE.md 파셋 규칙: 윤곽선 없이 채운 면, 빛은 왼쪽 위(왼쪽·위 면 밝게, 오른쪽·아래 면 어둡게), 받침은 가장 어두운 톤, 하이라이트 하나.
//  작은 크기(16px)에서도 뭉개지지 않게 면 수를 줄이고 면끼리 틈 없이 맞닿게 했다. scripts/check-facet-icons.mjs ZONES에 등록.
import { GOLD, FacetDiamond } from "./facetIcons.jsx";
import { FacetPieceShape, FacetPieceAt } from "./pieceIcons.jsx";

const P = (pts) => "M" + pts.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join("L") + "Z";

function ClockGlyph({ R }) {
  return <g>
    <path d={P([[6, 5.4], [9.4, 5.4], [9.4, 8.4], [6, 8.4]])} fill={R.l1} /><path d={P([[14.6, 6.6], [18, 6.6], [18, 8.4], [14.6, 8.4]])} fill={R.l3} />
    <path d={P([[2.6, 8.4], [12, 8.4], [12, 19.6], [3.4, 19.6]])} fill={R.l2} /><path d={P([[12, 8.4], [21.4, 8.4], [20.6, 19.6], [12, 19.6]])} fill={R.l4} />
    <path d={P([[3.4, 19.6], [20.6, 19.6], [21.2, 21.8], [2.8, 21.8]])} fill={R.base} />
    <FacetDiamond cx={7.6} cy={14} r={3.3} R={R} gem={false} /><FacetDiamond cx={16.4} cy={14} r={3.3} R={R} gem={true} />
  </g>;
}
// 좌표 인지 — 조준경
export function TargetGlyph({ R, ringClass, gemClass, spikeClass }) {
  const C = 12, ro = 10.4, ri = 6.9, gap = 0.3;
  const arc = (a0, a1) => {
    const n = 5, out = [], inn = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([C + ro * Math.cos(a), C + ro * Math.sin(a)]); inn.unshift([C + ri * Math.cos(a), C + ri * Math.sin(a)]); }
    return P([...out, ...inn]);
  };
  const q = Math.PI / 2;
  const spike = (dx, dy, light) => {
    const tip = [C + dx * 4.2, C + dy * 4.2], far = [C + dx * 11.8, C + dy * 11.8], w = 1.6;
    const a = dy ? [far[0] - w, far[1]] : [far[0], far[1] - w], b = dy ? [far[0] + w, far[1]] : [far[0], far[1] + w];
    return <g key={dx + "," + dy}><path d={P([a, tip, far])} fill={light ? R.l1 : R.l3} /><path d={P([far, tip, b])} fill={light ? R.l2 : R.l4} /></g>;
  };
  return <g>
    <g className={ringClass}>
      <path d={arc(2 * q + gap, 3 * q - gap)} fill={R.l1} />
      <path d={arc(3 * q + gap, 4 * q - gap)} fill={R.l2} />
      <path d={arc(q + gap, 2 * q - gap)} fill={R.l3} />
      <path d={arc(gap, q - gap)} fill={R.l4} />
    </g>
    <g className={spikeClass}>{spike(0, -1, true)}{spike(-1, 0, true)}{spike(1, 0, false)}{spike(0, 1, false)}</g>
    <g className={gemClass}><FacetDiamond cx={C} cy={C} r={2.3} R={R} gem={true} /></g>
  </g>;
}
// 나이트 레이스 — 달리는 나이트 + 속도선
export function KnightGlyph({ R, streakClass, knightClass }) {
  const streak = (y, x0, len, w, f, i) => <path className={streakClass} style={streakClass ? { animationDelay: i * 0.16 + "s" } : undefined} d={P([[x0, y], [x0 + len, y - w], [x0 + len, y + w]])} fill={f} />;
  return <g>
    {streak(8.6, 0.6, 7.2, 1.15, R.l2, 0)}{streak(12.6, 1.6, 6.4, 1.1, R.l3, 1)}{streak(16.6, 2.6, 5.6, 1.05, R.l4, 2)}
    <g className={knightClass}><g transform="translate(5.6 0.4) scale(.82)"><FacetPieceShape type="N" R={R} /></g></g>
  </g>;
}
// 무한 체크메이트 — 끝없이 도는 화살표 고리(왼쪽 위 밝음 → 오른쪽 아래 어두움, 끝에 화살촉) 안에 메이트 기호 "#"
const deg = (d) => (d * Math.PI) / 180;
/** 화살표 고리(24×24, 가운데 (12,12)). 시계 방향으로 -60°에서 240°까지, 위쪽 틈에 화살촉 */
export function LoopRing({ R }) {
  const C = 12, ro = 10.6, ri = 7.4;
  const pt = (a, r) => [C + r * Math.cos(deg(a)), C + r * Math.sin(deg(a))];
  const arc = (a0, a1) => { const n = Math.max(2, Math.round((a1 - a0) / 15)), out = [], inn = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push(pt(a, ro)); inn.unshift(pt(a, ri)); } return P([...out, ...inn]); };
  const e = 240, tang = [-Math.sin(deg(e)), Math.cos(deg(e))];   // 화살촉 방향(시계 방향 접선)
  const o = pt(e, ro + 2), i2 = pt(e, ri - 2), mid = pt(e, (ro + ri) / 2), tip = [mid[0] + tang[0] * 5.4, mid[1] + tang[1] * 5.4];
  return <g>
    <path d={arc(-60, 30)} fill={R.l2} />
    <path d={arc(30, 120)} fill={R.l4} />
    <path d={arc(120, 200)} fill={R.l3} />
    <path d={arc(200, e)} fill={R.l1} />
    <path d={P([o, tip, mid])} fill={R.l1} /><path d={P([mid, tip, i2])} fill={R.l3} />
    <path d={P([o, [o[0] + (tip[0] - o[0]) * 0.35, o[1] + (tip[1] - o[1]) * 0.35], [o[0] + (mid[0] - o[0]) * 0.5, o[1] + (mid[1] - o[1]) * 0.5]])} fill={R.hi} />
  </g>;
}
/** 메이트 기호 "#"(24×24, 가운데 (12,12)) — 세로 막대 둘(밝음·어두움)과 가로 막대 둘(위 밝음·아래 어두움) */
export function HashMark({ R }) {
  return <g>
    <path d={P([[10, 7.4], [11.6, 7.4], [10.6, 16.6], [9, 16.6]])} fill={R.l2} />
    <path d={P([[13.6, 7.4], [15.2, 7.4], [14.2, 16.6], [12.6, 16.6]])} fill={R.l4} />
    <path d={P([[7.6, 9.4], [16.8, 9.4], [16.6, 10.9], [7.4, 10.9]])} fill={R.l1} />
    <path d={P([[7.2, 13.1], [16.4, 13.1], [16.2, 14.6], [7, 14.6]])} fill={R.l3} />
  </g>;
}
export function EndlessGlyph({ R }) {
  return <g><LoopRing R={R} /><HashMark R={R} /></g>;
}
// 백랭크 러시아워(v0.8.1 3차) — 러시아워 퍼즐처럼 꽉 막힌 "차고": 위쪽에만 출구가 난 틀 안에 상아색 막힘 블록(가로 하나·세로 하나)이 엉켜 있고,
//  금빛 룩이 그 사이를 뚫고 출구(백랭크 쪽)로 빠져나간다(속도선은 작은 크기에서 룩 다리처럼 보여 장면에만 둔다). 장면(modeHero.jsx RushScene)은 같은 부품(GarageFrame·JamBlock)을 키워 쓴다.
const RUSH_IVORY = { hi: "#FFFFFF", l1: "#FFF9EC", l2: "#F2E6CC", l3: "#DCC7A0", l4: "#BEA477", base: "#8C7350", gem: "#FFFFFF" };   // 상아(pieceIcons IVORY와 같은 값) — 금빛 룩과 구분
export { RUSH_IVORY };
/** 위쪽 가운데에 출구가 난 틀 — 왼쪽 벽 밝음, 아래 벽 가장 어두움, 오른쪽 벽 어두움, 위 왼쪽 턱 가장 밝음. (x,y) 왼쪽 위, w·h 크기, t 두께, gap 출구 폭 */
export function GarageFrame({ x, y, w, h, t, gap, R }) {
  const gx0 = x + (w - gap) / 2, gx1 = gx0 + gap, x1 = x + w, y1 = y + h;
  return <g>
    <path d={P([[x, y], [gx0, y], [gx0, y + t], [x + t, y + t]])} fill={R.l1} />
    <path d={P([[gx1, y], [x1, y], [x1 - t, y + t], [gx1, y + t]])} fill={R.l3} />
    <path d={P([[x, y], [x + t, y + t], [x + t, y1 - t], [x, y1]])} fill={R.l2} />
    <path d={P([[x1, y], [x1, y1], [x1 - t, y1 - t], [x1 - t, y + t]])} fill={R.l4} />
    <path d={P([[x, y1], [x + t, y1 - t], [x1 - t, y1 - t], [x1, y1]])} fill={R.base} />
  </g>;
}
/** 막힘 블록(러시아워의 차) — 위·왼쪽 테 밝음, 오른쪽·아래 테 어두움, 가운데 면. 모서리는 비스듬히 깎아 둥근 느낌 */
export function JamBlock({ x, y, w, h, R }) {
  const c = Math.min(w, h) * 0.22, b = Math.min(w, h) * 0.2, x1 = x + w, y1 = y + h;
  return <g>
    <path d={P([[x + c, y], [x1 - c, y], [x1, y + c], [x1, y1 - c], [x1 - c, y1], [x + c, y1], [x, y1 - c], [x, y + c]])} fill={R.l3} />
    <path d={P([[x + c, y], [x1 - c, y], [x1 - b, y + b], [x + b, y + b]])} fill={R.l1} />
    <path d={P([[x, y + c], [x + c, y], [x + b, y + b], [x + b, y1 - b], [x, y1 - c]])} fill={R.l2} />
    <path d={P([[x1, y + c], [x1, y1 - c], [x1 - c, y1], [x + c, y1], [x + b, y1 - b], [x1 - b, y1 - b], [x1 - b, y + b], [x1 - c, y]])} fill={R.l4} />
  </g>;
}
export function RushGlyph({ R }) {
  return <g>
    <GarageFrame x={1.6} y={5.2} w={20.8} h={17.2} t={1.9} gap={7.6} R={R} />
    <JamBlock x={4.1} y={15.4} w={6.6} h={4.4} R={RUSH_IVORY} />
    <JamBlock x={15.2} y={8.6} w={4.6} h={11.2} R={RUSH_IVORY} />
    <FacetPieceAt type="R" cx={12} cy={7.4} h={11.2} R={R} />
  </g>;
}
/** 카드 한 장(파셋) — 기울기 a(도), 중심 (cx, cy), 폭 w·높이 h. 윗면 밝음 / 아랫면 어두움, 받침 테는 가장 어두운 톤 */
export function FacetCard({ cx, cy, w, h, a = 0, R, gem }) {
  const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2, k = Math.min(w, h) * 0.12;
  const out = [[x0 + k, y0], [x1 - k, y0], [x1, y0 + k], [x1, y1 - k], [x1 - k, y1], [x0 + k, y1], [x0, y1 - k], [x0, y0 + k]];
  return <g transform={`translate(${cx} ${cy}) rotate(${a})`}>
    <path d={P(out.map(([x, y]) => [x + w * 0.06, y + h * 0.05]))} fill={R.base} />
    <path d={P([out[7], out[0], out[1], out[2], [x1, y0 + h * 0.42], [x0, y0 + h * 0.78], out[6]])} fill={R.l1} />
    <path d={P([[x0, y0 + h * 0.78], [x1, y0 + h * 0.42], out[3], out[4], out[5], out[6]])} fill={R.l3} />
    {gem && <FacetDiamond cx={0} cy={0} r={Math.min(w, h) * 0.22} R={R} gem={true} />}
  </g>;
}
const DECK_BACK_R = { hi: "#B98A52", l1: "#8C6234", l2: "#734E28", l3: "#5E3E1F", l4: "#4A3018", base: "#2E1D0E", gem: "#FFF1B8" };
export function DeckGlyph({ R }) {
  return <g>
    <FacetCard cx={9.4} cy={12.6} w={10.6} h={15.2} a={-14} R={DECK_BACK_R} />
    <FacetCard cx={14.4} cy={12} w={10.6} h={15.2} a={10} R={R} gem />
  </g>;
}
const GLYPHS = { standard: ClockGlyph, coord: TargetGlyph, knight: KnightGlyph, attack: EndlessGlyph, rush: RushGlyph, deckmate: DeckGlyph };
/** 모드 아이콘(파셋). R 기본 GOLD. */
export function ModeIcon({ mode, size = 24, R = GOLD, style }) {
  const G = GLYPHS[mode] || ClockGlyph;
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: "block", overflow: "visible", ...style }}><G R={R} /></svg>;
}

/* ───────── (v0.8.1, 사용자 요청) 소셜 탭 랭킹 종목 아이콘 — 일반 대국·미니게임은 위 ModeIcon 그대로, 나머지 셋을 같은 파셋 규칙으로 새로 그렸다 ─────────
   · 퍼즐 XP   — 다섯 꼭짓점 별(가운데에서 꼭짓점마다 두 면, 왼쪽 위 밝음 → 오른쪽 아래 어두움, 맨 위 꼭짓점 하이라이트)
   · 퍼즐 레이팅 — 퍼즐 조각(몸통 대각선 두 면 + 위·오른쪽 돌기, 밑단 가장 어두움)
   · 칭호      — 리본 두 갈래에 매달린 팔각 메달(네 면 + 가운데 보석) */
function StarGlyph({ R }) {
  const C = [12, 12.8], ro = 11, ri = 4.6, pts = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? ri : ro; pts.push([C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]); }
  const shade = (mx, my) => { const d = (mx - C[0]) * 0.7 + (my - C[1]) * 0.7; return d < -2.5 ? R.l1 : d < 0 ? R.l2 : d < 2.5 ? R.l3 : R.l4; };
  return <g>
    {pts.map((p, i) => { const q = pts[(i + 1) % 10]; const mx = (p[0] + q[0] + C[0]) / 3, my = (p[1] + q[1] + C[1]) / 3; return <path key={i} d={P([C, p, q])} fill={shade(mx, my)} />; })}
    <path d={P([pts[0], [pts[0][0] - 1.1, pts[0][1] + 3.2], [pts[0][0], pts[0][1] + 2.4]])} fill={R.hi} />
  </g>;
}
function PuzzleGlyph({ R }) {
  const knob = (cx, cy, r, f) => <circle cx={cx} cy={cy} r={r} fill={f} />;
  return <g>
    {knob(11, 6.4, 3.4, R.l1)}
    {knob(19.6, 14.4, 3.4, R.l3)}
    <path d={P([[3.4, 8.6], [18.4, 8.6], [3.4, 21.4]])} fill={R.l2} />
    <path d={P([[18.4, 8.6], [18.4, 21.4], [3.4, 21.4]])} fill={R.l4} />
    <path d={P([[3.4, 21.4], [18.4, 21.4], [18.4, 22.8], [3.4, 22.8]])} fill={R.base} />
    <path d={P([[3.4, 8.6], [6.4, 8.6], [3.4, 11.6]])} fill={R.hi} />
  </g>;
}
function MedalGlyph({ R }) {
  const C = [12, 15.4], r = 7.2, oct = Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 8 + i * Math.PI / 4; return [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]; });
  // 팔각형 꼭짓점: 0 오른쪽 아래 … 시계 방향. 네 면: 왼쪽 위(4,5,6) 밝음 · 오른쪽 위(6,7,0) · 왼쪽 아래(2,3,4) · 오른쪽 아래(0,1,2) 어두움
  const face = (a, b, c, f) => <path d={P([C, oct[a], oct[b], oct[c]])} fill={f} />;
  return <g>
    <path d={P([[4.2, 0.8], [8.6, 0.8], [12.4, 8.6], [9.6, 9.6]])} fill={R.l2} />
    <path d={P([[15.4, 0.8], [19.8, 0.8], [14.4, 9.6], [11.6, 8.6]])} fill={R.l4} />
    {face(4, 5, 6, R.l1)}{face(6, 7, 0, R.l2)}{face(2, 3, 4, R.l3)}{face(0, 1, 2, R.l4)}
    <FacetDiamond cx={C[0]} cy={C[1]} r={2.8} R={R} gem={true} />
  </g>;
}
const RANK_GLYPHS = { xp: StarGlyph, rating: PuzzleGlyph, titles: MedalGlyph };
/** 랭킹 종목 아이콘 — kind: chess(=standard)·coord·knight·attack·rush는 ModeIcon, xp·rating·titles는 위 세 그림 */
export function RankIcon({ kind, size = 24, R = GOLD }) {
  const G = RANK_GLYPHS[kind];
  if (!G) return <ModeIcon mode={kind === "chess" ? "standard" : kind} size={size} R={R} />;
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: "block", overflow: "visible" }}><G R={R} /></svg>;
}
