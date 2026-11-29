// (v0.8.1, 사용자 요청) 플레이 모드 아이콘(24×24) — 모드 소개 박스·매칭 화면·프로필 미니게임 전적이 같은 아이콘을 쓴다.
//  미니게임 4종을 다시 디자인했다(예전: 봉투처럼 보이던 사각 조준, 두 마름모, 룩+화살 등 뜻이 약했다).
//   · 좌표 인지  — 네 조각 고리 조준경 + 고리 틈으로 들어오는 십자 날 + 가운데 보석(칸을 짚는다)
//   · 나이트 레이스 — 오른쪽으로 달리는 나이트 + 뒤로 끌리는 속도선(끝이 가늘어지는 면)
//   · 무한 체크메이트 — 끝없이 도는 화살표 고리 + 가운데 메이트 기호 "#"(v0.8.1 2차)
//   · 백랭크 러시아워 — 백랭크 메이트 장면: 폰 벽 뒤에 갇힌 킹 + 그 줄로 미끄러져 오는 룩(v0.8.1 2차)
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
// 백랭크 러시아워 — 백랭크 메이트 한 장면: 맨 윗줄의 상아 킹이 자기 폰 벽(아래 세 폰)에 갇혀 있고, 왼쪽에서 금빛 룩이 그 줄로 미끄러져 들어온다(뒤로 속도선)
const RUSH_ENEMY = { hi: "#FFFFFF", l1: "#FFF9EC", l2: "#F2E6CC", l3: "#DCC7A0", l4: "#BEA477", base: "#8C7350", gem: "#FFFFFF" };   // 상아(pieceIcons IVORY와 같은 값) — 어두운 바탕에서도 금빛 룩과 구분된다
export function RushGlyph({ R }) {
  const streak = (y, x0, len, w, f) => <path d={P([[x0, y], [x0 + len, y - w], [x0 + len, y + w]])} fill={f} />;
  return <g>
    {streak(4.6, 0.2, 3.6, 0.8, R.l2)}{streak(8.6, 0.6, 3.2, 0.75, R.l4)}
    <FacetPieceAt type="R" cx={7.6} cy={6.8} h={11.6} R={R} />
    <FacetPieceAt type="K" cx={18.4} cy={6.4} h={11.4} R={RUSH_ENEMY} />
    {[13.6, 18.4, 23.2].map((x) => <FacetPieceAt key={x} type="P" cx={x} cy={18} h={7.6} R={RUSH_ENEMY} />)}
  </g>;
}
const GLYPHS = { standard: ClockGlyph, coord: TargetGlyph, knight: KnightGlyph, attack: EndlessGlyph, rush: RushGlyph };
/** 모드 아이콘(파셋). R 기본 GOLD. */
export function ModeIcon({ mode, size = 24, R = GOLD, style }) {
  const G = GLYPHS[mode] || ClockGlyph;
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: "block", overflow: "visible", ...style }}><G R={R} /></svg>;
}
