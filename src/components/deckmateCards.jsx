// (v0.9.0, 사용자 요청) 데크메이트 게임 화면(지연 로딩)에서만 쓰는 카드와 표시 — 결합 카드의 구분·조커, 오프닝 카드, 공격 카드 3종, 금지·잠금 표시, 시간 역행의 시곗바늘.
//  플레이 탭 블록 애니메이션·소개 페이지와 함께 쓰는 카드 면(일반·x·+·캐슬링·프로모션·뒷면·빈칸)은 deckmateAnim.jsx.
//  아이콘 규칙: 윤곽선 없이 채운 면만, 빛은 왼쪽 위, 색은 6단계 ramp — check-facet-icons ZONES에 파일 전체를 등록.
import { facetRamp, FacetDiamond, GOLD } from "./facetIcons.jsx";
import { pts, pathOf, DeckBody, DeckSvg, DeckPlate, DECK_BROWN, DECK_W, DECK_H } from "./deckmateAnim.jsx";

const CX = DECK_W / 2, INK = facetRamp("#7A4E1E"), IVORY = facetRamp("#F6EEE2"), EBONY = facetRamp("#3E281A"), RED_CLOTH = facetRamp("#B8402E");

/** 구분 카드 — 한 줄기가 두 갈래로 나뉘는 길(같은 칸으로 갈 수 있는 두 기물 중 하나를 고름) */
export function DeckSepFace() {
  return (
    <DeckSvg>
      <DeckBody R={GOLD} hi="l1" lo="l2" />
      <path d={pathOf([[9.4, 25], [CX, 25], [CX, 16.6], [9.4, 18.2]])} fill={INK.l2} /><path d={pathOf([[CX, 25], [12.6, 25], [12.6, 18.2], [CX, 16.6]])} fill={INK.base} />
      <path d={pathOf([[9.4, 18.2], [CX, 16.6], [CX, 14.2], [7.1, 9.6], [4.9, 11.2]])} fill={INK.l3} /><path d={pathOf([[12.6, 18.2], [CX, 16.6], [CX, 14.2], [14.9, 9.6], [17.1, 11.2]])} fill={INK.l4} />
      <path d={pathOf([[2.8, 12.4], [3.4, 5.6], [9.4, 8.6]])} fill={INK.l3} /><path d={pathOf([[19.2, 12.4], [18.6, 5.6], [12.6, 8.6]])} fill={INK.base} />
      <path d={pathOf([[3.9, 7.4], [6.2, 8.4], [4.2, 9.6]])} fill={INK.hi} />
    </DeckSvg>
  );
}
/** 조커 카드 — 광대 모자(세 갈래 + 방울) */
export function DeckJokerFace() {
  const bell = (x, y) => <g key={x}><path d={pathOf([[x, y - 1.7], [x - 1.7, y], [x, y + 1.7]])} fill={IVORY.hi} /><path d={pathOf([[x, y - 1.7], [x + 1.7, y], [x, y + 1.7]])} fill={IVORY.l4} /></g>;
  return (
    <DeckSvg>
      <DeckBody R={GOLD} hi="l1" lo="l2" />
      <path d={pathOf([[5.4, 21], [8.8, 21], [9.4, 12], [6.4, 8.6], [3, 9.6], [1.9, 15.4], [4.4, 13.2], [5.6, 14.6]])} fill={INK.l3} />
      <path d={pathOf([[8.8, 21], [9.4, 12], [8.2, 9], [CX, 4.8], [CX, 21]])} fill={RED_CLOTH.l2} /><path d={pathOf([[13.2, 21], [12.6, 12], [13.8, 9], [CX, 4.8], [CX, 21]])} fill={RED_CLOTH.l4} />
      <path d={pathOf([[16.6, 21], [13.2, 21], [12.6, 12], [15.6, 8.6], [19, 9.6], [20.1, 15.4], [17.6, 13.2], [16.4, 14.6]])} fill={INK.base} />
      <path d={pathOf([[4.2, 21], [CX, 21], [CX, 24.6], [4.8, 24.6]])} fill={IVORY.l1} /><path d={pathOf([[CX, 21], [17.8, 21], [17.2, 24.6], [CX, 24.6]])} fill={IVORY.l4} />
      {[[2.6, 16.4], [CX, 4.4], [19.4, 16.4]].map(([x, y]) => bell(x, y))}
    </DeckSvg>
  );
}
/** 오프닝 카드 — 펼친 책 + 정해진 수(SAN). 상대 차례라 아직 정해지지 않았으면 "…" */
export function DeckBookFace({ san }) {
  const top = 4, bot = 14;
  return (
    <DeckSvg>
      <DeckBody R={DECK_BROWN} hi="l2" lo="l3" />
      <path d={pathOf([[CX - 7.4, top + 1.4], [CX, top + 2.2], [CX + 7.4, top + 1.4], [CX + 7.4, bot + 1.6], [CX, bot + 2.4], [CX - 7.4, bot + 1.6]])} fill={DECK_BROWN.base} />
      <path d={pathOf([[CX - 6.8, top], [CX - 0.35, top + 1.1], [CX - 0.35, bot + 0.9], [CX - 6.8, bot - 0.2]])} fill={IVORY.hi} />
      <path d={pathOf([[CX + 0.35, top + 1.1], [CX + 6.8, top], [CX + 6.8, bot - 0.2], [CX + 0.35, bot + 0.9]])} fill={IVORY.l3} />
      <path d={pathOf([[CX - 5.6, top + 1.2], [CX - 4.4, top + 0.6], [CX - 3.9, top + 1.5], [CX - 5.1, top + 2.1]])} fill={IVORY.gem} />
      <DeckPlate label={san || "…"} />
    </DeckSvg>
  );
}

// ── 공격 카드 — 흑단 몸통, 금 베벨 액자, 색 유리 안쪽(가운데에서 퍼지는 빛살 12면), 엠블럼 받침, 네 모서리 보석, 아래 금 명판 ──
const ATTACK = { ban: facetRamp("#B8322E"), lock: facetRamp("#3F6EA8"), rewind: facetRamp("#7A4FB0") };
const poly = (n, r, cx, cy, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i * 2 * Math.PI) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const at = (cx, cy, r, deg) => { const a = (deg * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
/** 고리 한 조각(a0→a1도, 시계 방향) — 채운 면 */
function ringPart(cx, cy, ro, ri, a0, a1, n = 10) {
  const o = [], i = []; for (let k = 0; k <= n; k++) { const a = a0 + ((a1 - a0) * k) / n; o.push(at(cx, cy, ro, a)); i.push(at(cx, cy, ri, a)); }
  return pathOf([...o, ...i.reverse()]);
}
export function DeckAttackFace({ kind }) {
  const R = ATTACK[kind] || ATTACK.ban, w = DECK_W, h = DECK_H, cy = 13.6;
  const o = pts(1.1, 1.1, w - 2.2, h - 2.2, 2.2), i = pts(2.3, 2.3, w - 4.6, h - 4.6, 1.7);
  const rays = [[CX, 2.3], [w - 4, 2.3], [w - 2.3, 4], [w - 2.3, cy], [w - 2.3, h - 4], [w - 4, h - 2.3], [CX, h - 2.3], [4, h - 2.3], [2.3, h - 4], [2.3, cy], [2.3, 4], [4, 2.3]], tone = ["l2", "l3", "l4", "l4", "base", "l4", "base", "l4", "l3", "l2", "l1", "l1"];
  const med = poly(12, 7.7, CX, cy, Math.PI / 12), core = poly(12, 6.9, CX, cy, Math.PI / 12);
  return (
    <DeckSvg>
      <DeckBody R={EBONY} hi="l2" lo="l3" />
      <path d={pathOf([o[6], o[7], o[0], o[1], o[2], i[2], i[1], i[0], i[7], i[6]])} fill={GOLD.l1} /><path d={pathOf([o[2], o[3], o[4], o[5], o[6], i[6], i[5], i[4], i[3], i[2]])} fill={GOLD.l4} />
      {rays.map((p, k) => <path key={k} d={pathOf([[CX, cy], p, rays[(k + 1) % 12]])} fill={R[tone[k]]} />)}
      <path d={pathOf(med)} fill={GOLD.l3} /><path d={pathOf([...med.slice(6), med[0]])} fill={GOLD.l1} />
      <path d={pathOf(core)} fill={EBONY.base} /><path d={pathOf([...core.slice(5, 11)])} fill={EBONY.l4} />
      <g transform={"translate(" + CX + " " + cy + ")"}><AttackEmblem kind={kind} /></g>
      <path d={pathOf([[5.4, 24.2], [w - 5.4, 24.2], [w - 4.4, 25.7], [4.4, 25.7]])} fill={GOLD.l1} /><path d={pathOf([[4.4, 25.7], [w - 4.4, 25.7], [w - 5.4, 27.2], [5.4, 27.2]])} fill={GOLD.l4} />
      <FacetDiamond cx={CX} cy={25.7} r={2} R={R} />
      {[[3.5, 3.5], [w - 3.5, 3.5], [3.5, h - 3.5], [w - 3.5, h - 3.5]].map(([x, y], k) => <FacetDiamond key={k} cx={x} cy={y} r={1.35} gem={k === 0} />)}
    </DeckSvg>
  );
}
// 엠블럼 — 원점이 가운데, 반지름 약 5.6
function AttackEmblem({ kind }) {
  if (kind === "lock") return (
    <g>
      <path d={ringPart(0, -1.2, 3.5, 2, 180, 270)} fill={IVORY.l1} /><path d={ringPart(0, -1.2, 3.5, 2, 270, 360)} fill={IVORY.l4} />
      <path d={pathOf([[-3.5, -1.3], [-2, -1.3], [-2, 0], [-3.5, 0]])} fill={IVORY.l1} /><path d={pathOf([[2, -1.3], [3.5, -1.3], [3.5, 0], [2, 0]])} fill={IVORY.l4} />
      <path d={pathOf([[-4.4, -0.3], [0, -0.3], [0, 5], [-3.7, 5], [-4.4, 4.3]])} fill={GOLD.l1} /><path d={pathOf([[0, -0.3], [4.4, -0.3], [4.4, 4.3], [3.7, 5], [0, 5]])} fill={GOLD.l3} />
      <path d={pathOf([[-4.4, 3.9], [4.4, 3.9], [3.7, 5], [-3.7, 5]])} fill={GOLD.base} />
      <path d={pathOf([[-1, 1.5], [0, 0.6], [1, 1.5], [0.5, 2.4], [0.7, 3.5], [-0.7, 3.5], [-0.5, 2.4]])} fill={EBONY.base} /><path d={pathOf([[-3.7, 0.2], [-2.2, 0.2], [-3.7, 1.7]])} fill={GOLD.hi} />
    </g>
  );
  if (kind === "rewind") return (
    <g>
      {/* 시계 반대 방향 화살 고리(왼쪽 위에 촉) + 두 시곗바늘 */}
      <path d={ringPart(0, 0, 5.6, 4, 90, 215)} fill={IVORY.l1} /><path d={ringPart(0, 0, 5.6, 4, -70, 90)} fill={IVORY.l4} />
      <path d={pathOf([at(0, 0, 7, 213), at(0, 0, 2.6, 213), at(0, 0, 5, 262)])} fill={IVORY.hi} />
      <ClockHands R={GOLD} s={0.5} hour={-62} minute={0} />
    </g>
  );
  return <BanRing R={IVORY} r={5.6} />;
}
/** 금지 표시(고리 + 빗금) — 대각선으로 나눈 두 면씩 */
function BanRing({ R, r }) {
  const ri = r * 0.68, t = r * 0.17, a = at(0, 0, ri + 0.3, 225), b = at(0, 0, ri + 0.3, 45), k = Math.SQRT1_2;
  return (
    <g>
      <path d={ringPart(0, 0, r, ri, 135, 315, 14)} fill={R.l1} /><path d={ringPart(0, 0, r, ri, -45, 135, 14)} fill={R.l3} />
      <path d={pathOf([[a[0] + t * k, a[1] - t * k], [b[0] + t * k, b[1] - t * k], b, a])} fill={R.l2} /><path d={pathOf([a, b, [b[0] - t * k, b[1] + t * k], [a[0] - t * k, a[1] + t * k]])} fill={R.l4} />
      <FacetDiamond cx={at(0, 0, r * 0.84, 225)[0]} cy={at(0, 0, r * 0.84, 225)[1]} r={r * 0.15} R={R} />
    </g>
  );
}
/** 두 시곗바늘(원점이 축, 12시 방향이 0도) — 바늘마다 왼쪽 면이 밝고 오른쪽 면이 어둡다. 작은 표시·카드·보드 연출이 함께 쓴다. */
export function ClockHands({ R = GOLD, s = 1, hour = 0, minute = 0 }) {
  const hand = (len, w, deg, key) => <g key={key} transform={"rotate(" + deg + ")"}><path d={pathOf([[0, -len], [-w, -len * 0.55], [-w * 0.55, len * 0.16], [0, len * 0.16]])} fill={R.l1} /><path d={pathOf([[0, -len], [w, -len * 0.55], [w * 0.55, len * 0.16], [0, len * 0.16]])} fill={R.l4} /></g>;
  return <g transform={"scale(" + s + ")"}>{hand(5.4, 1.15, hour, "h")}{hand(8, 0.95, minute, "m")}<FacetDiamond cx={0} cy={0} r={1.5} R={R} /></g>;
}
const RED = facetRamp("#D8342C"), STEEL = facetRamp("#C9D3DE");
/** 상대가 금지한 카드 위의 붉은 표시 */
export function BanMark({ size = "100%" }) { return <svg viewBox="-6 -6 12 12" width={size} height={size} aria-hidden="true" style={{ display: "block" }}><BanRing R={RED} r={5.6} /></svg>; }
/** 교체가 잠겼다는 자물쇠 표시 */
export function LockMark({ size = 18 }) {
  return <svg viewBox="-5.5 -5.5 11 11" width={size} height={size} aria-hidden="true" style={{ display: "block" }}>
    <path d={ringPart(0, -1.2, 3.7, 2, 180, 270)} fill={STEEL.hi} /><path d={ringPart(0, -1.2, 3.7, 2, 270, 360)} fill={STEEL.l3} />
    <path d={pathOf([[-4.6, -1], [0, -1], [0, 5], [-4, 5], [-4.6, 4.4]])} fill={GOLD.l1} /><path d={pathOf([[0, -1], [4.6, -1], [4.6, 4.4], [4, 5], [0, 5]])} fill={GOLD.l4} />
    <path d={pathOf([[-0.9, 1.2], [0, 0.4], [0.9, 1.2], [0.5, 2], [0.6, 3.3], [-0.6, 3.3], [-0.5, 2]])} fill={GOLD.base} />
  </svg>;
}
/** 시간 역행 — 보드 한가운데의 큰 시계(열두 눈금 보석 + 바늘). 바늘은 화면(CSS)이 거꾸로 돌린다. */
export function RewindClock({ spin }) {
  const V = ATTACK.rewind;
  return (
    <svg viewBox="-12 -12 24 24" width="100%" height="100%" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
      <path d={ringPart(0, 0, 11.4, 9.9, 135, 315, 24)} fill={GOLD.l1} /><path d={ringPart(0, 0, 11.4, 9.9, -45, 135, 24)} fill={GOLD.l4} />
      <path d={pathOf(poly(24, 9.95, 0, 0))} fill={V.base} fillOpacity=".55" />
      {Array.from({ length: 12 }, (_, i) => { const p = at(0, 0, 8.5, i * 30 - 90); return <FacetDiamond key={i} cx={p[0]} cy={p[1]} r={i % 3 ? 0.55 : 1.05} gem={i === 10} />; })}
      <g className={spin ? "dm-hand-h" : undefined}><path d="M0 -5 L-1 -2.6 L-.5 .8 L0 .8Z" fill={IVORY.hi} /><path d="M0 -5 L1 -2.6 L.5 .8 L0 .8Z" fill={IVORY.l3} /></g>
      <g className={spin ? "dm-hand-m" : undefined}><path d="M0 -8 L-.8 -4.2 L-.45 1.2 L0 1.2Z" fill={GOLD.l1} /><path d="M0 -8 L.8 -4.2 L.45 1.2 L0 1.2Z" fill={GOLD.l4} /></g>
      <FacetDiamond cx={0} cy={0} r={1.3} />
    </svg>
  );
}
/** 카드 위에서 깨지는 시곗바늘 조각들 — [면 경로, 색, 날아가는 방향(dx, dy, 회전)] */
export const HAND_SHARDS = [
  ["M0 -8 L-1.6 -4.6 L.2 -4Z", GOLD.l1, -7, -9, -140], ["M0 -8 L1.6 -4.6 L.2 -4Z", GOLD.l3, 8, -8, 160], ["M-1.6 -4.6 L.2 -4 L-.9 -.4Z", GOLD.l2, -10, -1, -90], ["M1.6 -4.6 L.2 -4 L.9 -.4Z", GOLD.l4, 10, 1, 110],
  ["M-.9 -.4 L.9 -.4 L0 1.8Z", GOLD.hi, 1, 10, 200], ["M0 0 L4.8 1 L3.6 2.6Z", IVORY.l1, 9, 8, -170], ["M0 0 L3.6 2.6 L1 2.2Z", IVORY.l4, -8, 9, 130],
];
