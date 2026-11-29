// (v0.8.1, 사용자 요청) 플레이 모드 아이콘(24×24) — 모드 소개 박스·매칭 화면·프로필 미니게임 전적이 같은 아이콘을 쓴다.
//  미니게임 4종을 다시 디자인했다(예전: 봉투처럼 보이던 사각 조준, 두 마름모, 룩+화살 등 뜻이 약했다).
//   · 좌표 인지  — 네 조각 고리 조준경 + 고리 틈으로 들어오는 십자 날 + 가운데 보석(칸을 짚는다)
//   · 나이트 레이스 — 오른쪽으로 달리는 나이트 + 뒤로 끌리는 속도선(끝이 가늘어지는 면)
//   · 무한 체크메이트 — 면으로 쌓은 ∞ 고리 두 개 + 맞물린 가운데 보석(끝없이 이어지는 메이트)
//   · 백랭크 러시아워 — 맨 위 가로대(백랭크) + 위를 가리키는 갈매기표 + 아래에서 솟는 룩
//  CLAUDE.md 파셋 규칙: 윤곽선 없이 채운 면, 빛은 왼쪽 위(왼쪽·위 면 밝게, 오른쪽·아래 면 어둡게), 받침은 가장 어두운 톤, 하이라이트 하나.
//  작은 크기(16px)에서도 뭉개지지 않게 면 수를 줄이고 면끼리 틈 없이 맞닿게 했다. scripts/check-facet-icons.mjs ZONES에 등록.
import { GOLD, FacetDiamond, FacetRook } from "./facetIcons.jsx";
import { FacetPieceShape } from "./pieceIcons.jsx";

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
// 무한 체크메이트 — 면으로 쌓은 ∞ 고리 + 가운데 보석
export function EndlessGlyph({ R, gemClass }) {
  const loop = (cx, faces) => {
    const a = 6, b = 6.6, a2 = 2.7, b2 = 2.9, cy = 12;
    const L = [cx - a, cy], T = [cx, cy - b], Rt = [cx + a, cy], B = [cx, cy + b];
    const l = [cx - a2, cy], t = [cx, cy - b2], r = [cx + a2, cy], bt = [cx, cy + b2];
    return <g>
      <path d={P([L, T, t, l])} fill={faces[0]} /><path d={P([T, Rt, r, t])} fill={faces[1]} />
      <path d={P([L, l, bt, B])} fill={faces[2]} /><path d={P([r, Rt, B, bt])} fill={faces[3]} />
    </g>;
  };
  return <g>
    {loop(7, [R.l1, R.l2, R.l3, R.l4])}
    {loop(17, [R.l2, R.l3, R.l4, R.base])}
    <g className={gemClass}><FacetDiamond cx={12} cy={12} r={2.6} R={R} gem={true} /></g>
  </g>;
}
// 백랭크 러시아워 — 가로대 + 갈매기표 + 솟는 룩
/** 위를 가리키는 갈매기표(24×24 좌표, 꼭짓점 (cx, y)) — 왼쪽 면 밝음 · 오른쪽 면 어두움 */
export function Chevron({ cx = 12, y, k = 1, R, className, style }) {
  return <g className={className} style={style}>
    <path d={P([[cx, y], [cx, y + 2.2 * k], [cx - 3.4 * k, y + 4.6 * k], [cx - 4.8 * k, y + 3.6 * k]])} fill={R.l1} />
    <path d={P([[cx, y], [cx + 4.8 * k, y + 3.6 * k], [cx + 3.4 * k, y + 4.6 * k], [cx, y + 2.2 * k]])} fill={R.l3} />
  </g>;
}
function RushGlyph({ R }) {
  const chev = (y) => <Chevron y={y} R={R} />;
  return <g>
    <path d={P([[1.6, 1.4], [22.4, 1.4], [21.4, 3.1], [2.6, 3.1]])} fill={R.l2} />
    <path d={P([[2.6, 3.1], [21.4, 3.1], [21.4, 4.4], [2.6, 4.4]])} fill={R.base} />
    {chev(5.4)}
    <FacetRook x={12} y={17} s={12.2} R={R} />
  </g>;
}
const GLYPHS = { standard: ClockGlyph, coord: TargetGlyph, knight: KnightGlyph, attack: EndlessGlyph, rush: RushGlyph };
/** 모드 아이콘(파셋). R 기본 GOLD. */
export function ModeIcon({ mode, size = 24, R = GOLD, style }) {
  const G = GLYPHS[mode] || ClockGlyph;
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: "block", overflow: "visible", ...style }}><G R={R} /></svg>;
}
