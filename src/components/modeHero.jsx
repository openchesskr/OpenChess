// (v0.8.0, 사용자 요청) 플레이 탭 모드 화면의 소개 박스(갈색 박스) — 설명 문구 대신 모드 이름을 크게 보이고, 모드마다 고유한 장면을 담는다.
//  · 일반 대국: 마주 선 두 킹 사이의 체스 시계(바늘이 돈다)
//  · 좌표 인지 게임: 좌표가 적힌 보드 위로 조준경이 칸을 옮겨 다니며 좌표 이름표가 뜬다
//  · 나이트 레이스: 점으로 이어진 L자 길을 따라 나이트가 별(목표 칸)까지 뛴다
//  · 무한 체크메이트 게임: ∞ 모양으로 늘어선 보석을 빛이 끝없이 돌고, 가운데에 쓰러진 킹과 3:00
//  · 백랭크 러시아워: 막힌 줄 사이로 주인공 룩이 파일을 타고 올라가 백랭크로
//  아이콘·장식은 모두 CLAUDE.md 파셋 규칙(채운 면, 왼쪽 위 광원, GOLD/IVORY/EBONY ramp, 하이라이트 하나) — scripts/check-facet-icons.mjs ZONES에 등록.
//  애니메이션은 transform·opacity만 쓰고, 가벼운 모드(html[data-perf="lite"])에서는 멈춘다.
import { GOLD, FacetDiamond, FacetRook, FacetArrow, facetRamp } from "./facetIcons.jsx";
import { FacetPieceShape, FacetPieceAt, IVORY, EBONY } from "./pieceIcons.jsx";
import { T } from "../lib/theme.js";
import { lang } from "../lib/i18n.js";

const P = (pts) => "M" + pts.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join("L") + "Z";

export const MODE_TAGS = { standard: "STANDARD", coord: "COORDINATES", knight: "KNIGHT RACE", attack: "ENDLESS MATE", rush: "BACK RANK RUSH" };
// (v0.8.1, 사용자 요청) 영어에서는 금색 영문 표지와 흰 모드 이름이 같은 말을 되풀이했다("STANDARD / Standard game", "KNIGHT RACE / Knight Race").
//  영어일 때만 표지 내용을 흰 이름 자리로 옮기고, 금색 자리에는 게임을 한 줄로 설명하는 문구를 둔다(다른 언어는 영문 표지 + 그 언어 이름 그대로).
//  이 문구는 영어 화면에만 나오므로 번역 키가 아니라 영어 상수다. 휴대폰 소개 박스 한 줄에 들어가게 20자 안쪽.
export const MODE_TITLES_EN = { standard: "Standard", coord: "Coordinates", knight: "Knight Race", attack: "Endless Mate", rush: "Back Rank Rush", deckmate: "Deckmate" };
export const MODE_TAGLINES_EN = { standard: "Classic timed chess", coord: "Find squares fast", knight: "Knight to the goal", attack: "Mate after mate", rush: "Rook to back rank", deckmate: "Card chess" };
/** 모드 머리글 — { kicker: 금색 작은 글씨, title: 흰 이름 }. name: 그 언어의 모드 이름(t()). */
export function modeHeading(mode, name) {
  if (lang === "en" && MODE_TITLES_EN[mode]) return { kicker: MODE_TAGLINES_EN[mode], title: MODE_TITLES_EN[mode] };
  return { kicker: MODE_TAGS[mode] || (mode === "deckmate" ? "DECKMATE" : ""), title: name };
}

/* ───────────── 아이콘(24×24) ───────────── */
function ClockGlyph({ R }) {
  return <g>
    <path d={P([[6, 5.4], [9.4, 5.4], [9.4, 8.4], [6, 8.4]])} fill={R.l1} /><path d={P([[14.6, 6.6], [18, 6.6], [18, 8.4], [14.6, 8.4]])} fill={R.l3} />
    <path d={P([[2.6, 8.4], [12, 8.4], [12, 19.6], [3.4, 19.6]])} fill={R.l2} /><path d={P([[12, 8.4], [21.4, 8.4], [20.6, 19.6], [12, 19.6]])} fill={R.l4} />
    <path d={P([[3.4, 19.6], [20.6, 19.6], [21.2, 21.8], [2.8, 21.8]])} fill={R.base} />
    <FacetDiamond cx={7.6} cy={14} r={3.3} R={R} gem={false} /><FacetDiamond cx={16.4} cy={14} r={3.3} R={R} gem={true} />
  </g>;
}
function TargetGlyph({ R }) {
  const C = [12, 12];
  return <g>
    <path d={P([[3, 3], [21, 3], C])} fill={R.l1} /><path d={P([[3, 3], C, [3, 21]])} fill={R.l2} />
    <path d={P([[21, 3], [21, 21], C])} fill={R.l3} /><path d={P([[3, 21], C, [21, 21]])} fill={R.l4} />
    <path d={P([[3, 3], [7.5, 3], [3, 7.5]])} fill={R.base} /><path d={P([[21, 21], [16.5, 21], [21, 16.5]])} fill={R.base} />
    <FacetDiamond cx={12} cy={12} r={4.2} R={R} gem={true} />
  </g>;
}
function KnightGlyph({ R }) {
  return <g><FacetPieceShape type="N" R={R} /><FacetDiamond cx={19.6} cy={4.6} r={2.6} R={R} gem={false} /></g>;
}
function EndlessGlyph({ R }) {
  return <g><FacetDiamond cx={7.2} cy={12} r={5.6} R={R} gem={true} /><FacetDiamond cx={16.8} cy={12} r={5.6} R={R} gem={false} /><FacetDiamond cx={12} cy={12} r={1.6} R={R} gem={false} /></g>;
}
function RushGlyph({ R }) {
  return <g><FacetRook x={9.6} y={13.2} s={17} R={R} /><FacetArrow pts={[[19.4, 19.5], [19.4, 4.5]]} w={2.6} head={5} R={R} /></g>;
}
const GLYPHS = { standard: ClockGlyph, coord: TargetGlyph, knight: KnightGlyph, attack: EndlessGlyph, rush: RushGlyph };
/** 모드 아이콘(파셋). R 기본 GOLD. */
export function ModeIcon({ mode, size = 24, R = GOLD, style }) {
  const G = GLYPHS[mode] || ClockGlyph;
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: "block", overflow: "visible", ...style }}><G R={R} /></svg>;
}

/* ───────────── 장면(200×120) ─────────────
   (v0.8.1, 사용자 요청) 실제 체스판(칸 무늬)을 쓰지 않고 모드를 상징하는 그림으로 다시 그렸다 — 모두 채운 면·왼쪽 위 광원·하이라이트 하나. */
// 받침(파셋 단상) — 위 밝은 면 · 앞면 두 쪽 · 밑단 가장 어두움
function Plinth({ cx, y, w, h = 8, R = GOLD }) {
  const x0 = cx - w / 2, x1 = cx + w / 2, k = 5;
  return <g>
    <path d={P([[x0 + k, y], [x1 - k, y], [x1, y + 3], [x0, y + 3]])} fill={R.l1} />
    <path d={P([[x0, y + 3], [cx, y + 3], [cx, y + h], [x0 + 2, y + h]])} fill={R.l3} />
    <path d={P([[cx, y + 3], [x1, y + 3], [x1 - 2, y + h], [cx, y + h]])} fill={R.l4} />
    <path d={P([[x0 + 2, y + h], [x1 - 2, y + h], [x1 - 4, y + h + 3], [x0 + 4, y + h + 3]])} fill={R.base} />
  </g>;
}
// 일반 대국 — 단상 위에 마주 선 두 킹, 그 사이의 체스 시계(바늘이 돈다)
function StandardScene() {
  return <g>
    <Plinth cx={100} y={92} w={176} />
    <g className="mh-float-a"><FacetPieceAt type="K" cx={38} cy={62} h={54} R={IVORY} /></g>
    <g className="mh-float-b"><FacetPieceAt type="K" cx={162} cy={62} h={54} R={EBONY} /></g>
    <g transform="translate(100 66)">
      <path d={P([[-30, -16], [0, -16], [0, 20], [-27, 20]])} fill={GOLD.l2} /><path d={P([[0, -16], [30, -16], [27, 20], [0, 20]])} fill={GOLD.l4} />
      <path d={P([[-27, 20], [27, 20], [29, 25], [-29, 25]])} fill={GOLD.base} />
      <path d={P([[-21, -23], [-11, -23], [-11, -16], [-21, -16]])} fill={GOLD.l1} /><path d={P([[11, -20], [21, -20], [21, -16], [11, -16]])} fill={GOLD.l3} />
      {[-14, 14].map((cx, i) => (
        <g key={i} transform={`translate(${cx} 2)`}>
          <circle r={10.5} fill={i ? "#2C2016" : "#FFF9EC"} /><path d="M-10.5 0 A10.5 10.5 0 0 1 10.5 0Z" fill={i ? "#3E2E1F" : "#FFFFFF"} />
          <g className={i ? "mh-hand-slow" : "mh-hand"}><path d={P([[-0.9, 0], [0, -9], [0.9, 0]])} fill={i ? GOLD.l2 : "#8C3B2A"} /></g>
          <circle r={1.6} fill={GOLD.base} />
        </g>
      ))}
      <path d={P([[-28, -15], [-24, -15], [-28, -11]])} fill={GOLD.hi} />
    </g>
  </g>;
}
// 좌표 인지 — 파셋 조준경(네 조각 고리 + 십자 날) 가운데에 좌표 이름표가 차례로 바뀌어 뜬다
function CoordScene() {
  const C = [100, 60], R0 = 40, R1 = 31, T = facetRamp("#2EAA8C");
  const arc = (a0, a1, ro, ri) => { const pt = (a, r) => [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]; const n = 6, out = [], inn = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push(pt(a, ro)); inn.unshift(pt(a, ri)); } return P([...out, ...inn]); };
  const g = 0.16, quads = [[Math.PI, 1.5 * Math.PI, T.l1], [1.5 * Math.PI, 2 * Math.PI, T.l2], [0.5 * Math.PI, Math.PI, T.l3], [0, 0.5 * Math.PI, T.l4]];
  const names = ["e4", "c7", "g2", "b5"];
  return <g>
    <g className="mh-spin-slow" style={{ transformOrigin: C[0] + "px " + C[1] + "px" }}>
      {quads.map(([a0, a1, f], i) => <path key={i} d={arc(a0 + g, a1 - g, R0, R1)} fill={f} />)}
    </g>
    {[[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy], j) => {
      const tip = [C[0] + dx * 22, C[1] + dy * 22], far = [C[0] + dx * 50, C[1] + dy * 50], w = 3.2;
      const side = dy ? [[far[0] - w, far[1]], [far[0] + w, far[1]]] : [[far[0], far[1] - w], [far[0], far[1] + w]];
      return <g key={j}><path d={P([side[0], tip, [far[0], far[1]]])} fill={j < 2 ? "#FFFFFF" : "#CFEFE6"} /><path d={P([[far[0], far[1]], tip, side[1]])} fill={j < 2 ? "#CFEFE6" : "#9FD9C9"} /></g>;
    })}
    {names.map((nm, i) => (
      <g key={nm} className="mh-label" style={{ animationDelay: i * 1.2 + "s" }}>
        <path d={P([[C[0] - 17, C[1] - 11], [C[0] + 17, C[1] - 11], [C[0] + 17, C[1] + 9], [C[0] - 17, C[1] + 9]])} fill="#FFF6DE" />
        <path d={P([[C[0] - 17, C[1] + 9], [C[0] + 17, C[1] + 9], [C[0] + 15, C[1] + 12], [C[0] - 15, C[1] + 12]])} fill="#C9B58C" />
        <text x={C[0]} y={C[1] + 5} textAnchor="middle" fontSize="15" fontWeight="900" fill="#241509">{nm}</text>
      </g>
    ))}
    <FacetDiamond cx={C[0] + 32} cy={C[1] - 32} r={4} R={GOLD} gem={true} />
  </g>;
}
// 나이트 레이스 — L자 두 번을 그리는 금빛 점 길을 따라 나이트가 뛰어 별 보석(목표)에 닿는다
function KnightScene() {
  const a = [36, 92], b = [36, 56], c = [92, 56], d = [92, 22], goal = [160, 22];
  const dots = (p, q, n) => Array.from({ length: n }, (_, i) => [p[0] + (q[0] - p[0]) * (i + 1) / (n + 1), p[1] + (q[1] - p[1]) * (i + 1) / (n + 1)]);
  const trail = [...dots(a, b, 3), b, ...dots(b, c, 4), c, ...dots(c, d, 3), d, ...dots(d, goal, 5)];
  return <g>
    <Plinth cx={36} y={100} w={44} h={6} R={facetRamp("#7A5634")} />
    {trail.map(([x, y], i) => <g key={i} className="mh-trail" style={{ animationDelay: i * 0.09 + "s" }}><FacetDiamond cx={x} cy={y} r={2.2} R={GOLD} gem={false} /></g>)}
    <g className="mh-goal" style={{ transformOrigin: goal[0] + "px " + goal[1] + "px" }}><FacetDiamond cx={goal[0]} cy={goal[1]} r={11} R={GOLD} gem={true} /></g>
    <g className="mh-knight" style={{ "--k1x": (c[0] - a[0]) + "px", "--k1y": (c[1] - a[1]) + "px", "--k2x": (goal[0] - 22 - a[0]) + "px", "--k2y": (d[1] - a[1]) + "px", "--k3x": (goal[0] - 22 - a[0]) + "px", "--k3y": (d[1] - a[1]) + "px" }}>
      <FacetPieceAt type="N" cx={a[0]} cy={a[1] - 8} h={30} R={IVORY} />
    </g>
  </g>;
}
// 무한 체크메이트 — ∞ 고리를 도는 보석 사이로 킹이 쓰러지고 "#", 옆에서 모래시계가 흐른다(시간 안에 끝없이 메이트)
function AttackScene() {
  const n = 22, A = 62, cx = 92, cy = 58;
  const pts = Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, d = 1 + Math.sin(t) ** 2; return [cx + A * Math.cos(t) / d, cy + A * Math.sin(t) * Math.cos(t) / d * 1.25]; });
  const H = facetRamp("#C8453B");
  return <g>
    {pts.map(([x, y], i) => <g key={i} className="mh-bead" style={{ animationDelay: (i / n) * 2.4 + "s", transformOrigin: x + "px " + y + "px" }}><FacetDiamond cx={x} cy={y} r={3.4} R={GOLD} gem={false} /></g>)}
    <g className="mh-topple" style={{ transformOrigin: cx + "px 76px" }}><FacetPieceAt type="K" cx={cx} cy={60} h={34} R={EBONY} /></g>
    <text x={cx + 26} y={40} textAnchor="middle" fontSize="16" fontWeight="900" fill="#F4B2A6" className="mh-mate">#</text>
    {/* 모래시계 */}
    <g transform="translate(178 58)"><g className="mh-tilt">
      <path d={P([[-11, -26], [11, -26], [11, -22], [-11, -22]])} fill={GOLD.l1} /><path d={P([[-11, 22], [11, 22], [11, 26], [-11, 26]])} fill={GOLD.base} />
      <path d={P([[-9, -22], [0, -22], [0, 0], [-1.5, 0]])} fill="rgba(255,246,222,.22)" /><path d={P([[0, -22], [9, -22], [1.5, 0], [0, 0]])} fill="rgba(255,246,222,.12)" />
      <path d={P([[-1.5, 0], [0, 0], [0, 22], [-9, 22]])} fill="rgba(255,246,222,.22)" /><path d={P([[0, 0], [1.5, 0], [9, 22], [0, 22]])} fill="rgba(255,246,222,.12)" />
      <path d={P([[-6, -16], [6, -16], [0, -3]])} fill={H.l2} /><path d={P([[0, 4], [7, 21], [-7, 21]])} fill={H.l3} />
      <path d={P([[-9, -22], [-6, -22], [-9, -17]])} fill={GOLD.hi} />
    </g></g>
  </g>;
}
// 백랭크 러시아워 — 금빛 룩이 속도선을 끌며 위로 솟아, 맨 위 가로대(백랭크)의 킹에게 닿는다
function RushScene() {
  const rx = 96, bar = 18, E = facetRamp("#7A5634");
  return <g>
    {/* 백랭크 가로대 */}
    <path d={P([[30, bar - 6], [176, bar - 6], [172, bar], [34, bar]])} fill={E.l2} /><path d={P([[34, bar], [172, bar], [170, bar + 3], [36, bar + 3]])} fill={E.base} />
    <g className="mh-mate-flash"><FacetPieceAt type="K" cx={rx} cy={bar - 15} h={18} R={EBONY} /></g>
    <FacetPieceAt type="P" cx={58} cy={bar - 12} h={12} R={EBONY} /><FacetPieceAt type="P" cx={134} cy={bar - 12} h={12} R={EBONY} />
    {/* 속도선(끝이 가늘어지는 채운 면) */}
    {[-16, 0, 16].map((dx, i) => <path key={i} className="mh-streak" style={{ animationDelay: i * 0.18 + "s" }} d={P([[rx + dx - 2, 112], [rx + dx + 2, 112], [rx + dx, 56]])} fill={i === 1 ? GOLD.l2 : GOLD.l4} />)}
    <g className="mh-rook" style={{ "--ry": (bar + 22 - 96) + "px" }}><FacetPieceAt type="R" cx={rx} cy={96} h={30} R={GOLD} /></g>
    {[0, 1, 2].map((i) => <g key={i} className="mh-chev" style={{ animationDelay: i * 0.25 + "s" }}><FacetArrow pts={[[160, 104 - i * 24], [160, 90 - i * 24]]} w={3} head={6} R={GOLD} /></g>)}
  </g>;
}
const SCENES = { standard: StandardScene, coord: CoordScene, knight: KnightScene, attack: AttackScene, rush: RushScene };

const HERO_CSS = `
@keyframes mhFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes mhSpin{to{transform:rotate(360deg)}}
@keyframes mhHit{0%,100%{opacity:0;transform:scale(.6)}6%,22%{opacity:1;transform:scale(1)}28%{opacity:0;transform:scale(1.15)}}
@keyframes mhTrail{0%,100%{opacity:.25}20%{opacity:1}}
@keyframes mhGoal{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}
@keyframes mhKnight{0%,12%{transform:translate(0,0)}24%,36%{transform:translate(var(--k1x),var(--k1y))}48%,60%{transform:translate(var(--k2x),var(--k2y))}72%,92%{transform:translate(var(--k3x),var(--k3y))}100%{transform:translate(0,0)}}
@keyframes mhBead{0%,100%{opacity:.35;transform:scale(.8)}10%{opacity:1;transform:scale(1.25)}25%{opacity:.35;transform:scale(.8)}}
@keyframes mhTopple{0%,40%{transform:rotate(0)}55%,85%{transform:rotate(78deg)}100%{transform:rotate(0)}}
@keyframes mhMate{0%,45%{opacity:0}55%,85%{opacity:1}100%{opacity:0}}
@keyframes mhChev{0%,100%{opacity:.2;transform:translateY(4px)}40%{opacity:1;transform:translateY(-2px)}}
@keyframes mhRook{0%,15%{transform:translateY(0)}55%,85%{transform:translateY(var(--ry))}100%{transform:translateY(0)}}
@keyframes mhLabel{0%,100%{opacity:0;transform:translateY(4px)}4%,22%{opacity:1;transform:translateY(0)}26%{opacity:0;transform:translateY(-4px)}}
@keyframes mhTilt{0%,40%{transform:rotate(0)}50%,90%{transform:rotate(180deg)}100%{transform:rotate(180deg)}}
@keyframes mhStreak{0%,100%{opacity:0}30%,60%{opacity:.85}}
@keyframes mhFlash{0%,50%{opacity:1}60%,85%{opacity:.35}100%{opacity:1}}
.mh-float-a{animation:mhFloat 3.2s ease-in-out infinite}.mh-float-b{animation:mhFloat 3.2s ease-in-out 1.6s infinite}
.mh-hand{transform-box:fill-box;transform-origin:50% 100%;animation:mhSpin 3s linear infinite}.mh-hand-slow{transform-box:fill-box;transform-origin:50% 100%;animation:mhSpin 12s linear infinite}
.mh-hit{opacity:0;animation:mhHit 4.4s ease-in-out infinite}
.mh-trail{animation:mhTrail 2.4s ease-in-out infinite}.mh-goal{animation:mhGoal 1.6s ease-in-out infinite}
.mh-knight{animation:mhKnight 3.6s cubic-bezier(.5,0,.3,1.2) infinite}
.mh-bead{animation:mhBead 2.4s linear infinite}
.mh-topple{animation:mhTopple 4.8s ease-in-out infinite}.mh-mate{animation:mhMate 4.8s ease-in-out infinite}
.mh-chev{animation:mhChev 1.2s ease-in-out infinite}.mh-rook{animation:mhRook 3.6s cubic-bezier(.6,0,.3,1) infinite}
.mh-spin-slow{animation:mhSpin 14s linear infinite}
.mh-label{opacity:0;animation:mhLabel 4.8s ease-in-out infinite}
.mh-tilt{transform-box:fill-box;transform-origin:50% 50%;animation:mhTilt 4.8s ease-in-out infinite}
.mh-streak{opacity:0;animation:mhStreak 3.6s ease-in-out infinite}
.mh-mate-flash{animation:mhFlash 3.6s ease-in-out infinite}
html[data-perf="lite"] .mode-hero *{animation-iteration-count:1!important}
.mode-hero .mh-name{font-size:clamp(19px,6.2vw,26px)}
.mode-hero .mh-text{flex:1 1 auto}
@media (max-width:440px){.mode-hero .mh-scene{width:112px!important;height:68px!important}}
@media (min-width:900px){.mode-hero.big{min-height:200px}.mode-hero.big .mh-scene{width:240px!important;height:144px!important}.mode-hero.big .mh-name{font-size:32px}.mode-hero.big .mh-icon{width:64px!important;height:64px!important;border-radius:18px!important}}
`;

/** 모드 소개 박스 — mode: standard | coord | knight | attack | rush, name: 화면에 보일 모드 이름, accent: 모드 강조색, big: 데스크톱 로비 왼쪽의 큰 카드 */
export function ModeHero({ mode, name, accent = T.brass, big = false }) {
  const Scene = SCENES[mode] || StandardScene;
  const head = modeHeading(mode, name);
  return (
    <div className={"mode-hero" + (big ? " big" : "")} style={{ position: "relative", overflow: "hidden", display: "flex", alignItems: "center", gap: 10, padding: "14px 14px 14px 16px", borderRadius: 16,
      background: "linear-gradient(135deg," + T.ebony3 + "," + T.ebony2 + ")", border: "1px solid rgba(236,203,134,.38)", boxShadow: "inset 0 1px 0 rgba(255,246,222,.08), 0 12px 26px -14px rgba(36,21,9,.75)" }}>
      <style>{HERO_CSS}</style>
      <span aria-hidden="true" style={{ position: "absolute", right: -40, top: -60, width: 220, height: 220, borderRadius: "50%", background: "radial-gradient(circle," + accent + "55 0%," + accent + "00 70%)", pointerEvents: "none" }} />
      {/* (v0.8.1, 사용자 요청) 왼쪽: 둥근 사각 아이콘 + 모드 이름(왼쪽 정렬), 오른쪽: 모드 장면 — 휴대폰·데스크톱 모두 같은 가로 배치. */}
      {/* (v0.8.0, BUG-220) 이름 칸은 늘 줄어들 수 있게(mh-text flex 1) — 휴대폰에서 big이 flex:none이라 다른 언어의 긴 모드 이름이 잘렸다. 데스크톱 세로 배치에서만 flex none */}
      <div className="mh-text" style={{ position: "relative", minWidth: 0, display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 12 }}>
        <span className="mh-icon" style={{ width: 52, height: 52, borderRadius: 15, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "rgba(255,246,222,.06)", border: "1px solid rgba(236,203,134,.35)" }}>
          <ModeIcon mode={mode} size={32} />
        </span>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 10, fontWeight: 900, letterSpacing: lang === "en" ? ".14em" : ".22em", textTransform: "uppercase", color: accent }}>{head.kicker}</span>
          <span className="mh-name" style={{ display: "block", fontWeight: 900, letterSpacing: "-.03em", lineHeight: 1.12, color: T.ivoryHi, wordBreak: "keep-all", overflowWrap: "break-word" }}>{head.title}</span>
        </span>
      </div>
      <svg className="mh-scene" viewBox="0 0 200 120" aria-hidden="true" style={{ position: "relative", flexShrink: 0, marginLeft: "auto", width: 150, height: 90, overflow: "visible" }}>
        <Scene />
      </svg>
    </div>
  );
}
