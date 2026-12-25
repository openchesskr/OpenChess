// (v0.8.0, 사용자 요청) 플레이 탭 모드 화면의 소개 박스(갈색 박스) — 설명 문구 대신 모드 이름을 크게 보이고, 모드마다 고유한 장면을 담는다.
//  · 일반 대국: 마주 선 두 킹 사이의 체스 시계(버튼이 눌린 쪽은 멈추고 반대쪽 바늘만 돈다)
//  · 좌표 인지 게임: 좌표가 적힌 보드 위로 조준경이 칸을 옮겨 다니며 좌표 이름표가 뜬다
//  · 나이트 레이스: 점으로 이어진 L자 길을 따라 나이트가 별(목표 칸)까지 뛴다
//  · 무한 체크메이트 게임: ∞ 모양으로 늘어선 보석을 빛이 끝없이 돌고, 가운데에 쓰러진 킹과 3:00
//  · 백랭크 러시아워: 막힌 줄 사이로 주인공 룩이 파일을 타고 올라가 백랭크로
//  아이콘·장식은 모두 CLAUDE.md 파셋 규칙(채운 면, 왼쪽 위 광원, GOLD/IVORY/EBONY ramp, 하이라이트 하나) — scripts/check-facet-icons.mjs ZONES에 등록.
//  애니메이션은 transform·opacity만 쓰고, 가벼운 모드(html[data-perf="lite"])에서는 멈춘다.
import { GOLD, FacetDiamond, facetRamp } from "./facetIcons.jsx";
import { ModeIcon, TargetGlyph, KnightGlyph, LoopRing, HashMark, GarageFrame, JamBlock, RUSH_IVORY, FacetCard } from "./modeIcons.jsx";
import { FacetPieceShape, FacetPieceAt, IVORY, EBONY } from "./pieceIcons.jsx";
import { T } from "../lib/theme.js";
import { lang, WORD_BREAK } from "../lib/i18n.js";

const P = (pts) => "M" + pts.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join("L") + "Z";

export const MODE_TAGS = { standard: "STANDARD", coord: "COORDINATES", knight: "KNIGHT RACE", attack: "ENDLESS MATE", rush: "BACK RANK RUSH", deckmate: "DECKMATE" };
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

/* 아이콘(24×24)은 components/modeIcons.jsx로 옮겼다(v0.8.1 미니게임 4종 다시 디자인, 프로필 전적 목록도 같은 아이콘). */
export { ModeIcon };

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
// 일반 대국 — 단상 위에 마주 선 두 킹, 그 사이의 체스 시계.
//  (v0.8.9, 사용자 요청) 실제 체스 시계처럼: 버튼이 눌린(내려간) 쪽 바늘은 멈춰 있고 반대쪽 바늘만 돈다. 돌던 쪽 버튼이 눌리면 그 바늘이 멈추고,
//  눌려 있던 버튼이 올라오면서 그쪽 바늘이 돌기 시작한다. 네 동작이 같은 8초 주기 하나(HERO_CSS의 mhBtn*·mhHand*)를 쓴다.
function StandardScene() {
  return <g>
    <Plinth cx={100} y={92} w={176} />
    <g className="mh-float-a"><FacetPieceAt type="K" cx={38} cy={62} h={54} R={IVORY} /></g>
    <g className="mh-float-b"><FacetPieceAt type="K" cx={162} cy={62} h={54} R={EBONY} /></g>
    <g transform="translate(100 66)">
      <g className="mh-btn-l"><path d={P([[-21, -23], [-16, -23], [-16, -14], [-21, -14]])} fill={GOLD.l1} /><path d={P([[-16, -23], [-11, -23], [-11, -14], [-16, -14]])} fill={GOLD.l3} /></g>
      <g className="mh-btn-r"><path d={P([[11, -23], [16, -23], [16, -14], [11, -14]])} fill={GOLD.l1} /><path d={P([[16, -23], [21, -23], [21, -14], [16, -14]])} fill={GOLD.l3} /></g>
      <path d={P([[-30, -16], [0, -16], [0, 20], [-27, 20]])} fill={GOLD.l2} /><path d={P([[0, -16], [30, -16], [27, 20], [0, 20]])} fill={GOLD.l4} />
      <path d={P([[-27, 20], [27, 20], [29, 25], [-29, 25]])} fill={GOLD.base} />
      {[-14, 14].map((cx, i) => (
        <g key={i} transform={`translate(${cx} 2)`}>
          <circle r={10.5} fill={i ? "#2C2016" : "#FFF9EC"} /><path d="M-10.5 0 A10.5 10.5 0 0 1 10.5 0Z" fill={i ? "#3E2E1F" : "#FFFFFF"} />
          <g className={i ? "mh-hand-r" : "mh-hand-l"}><path d={P([[-1.1, 0], [0, -9], [1.1, 0]])} fill={i ? GOLD.l2 : "#8C3B2A"} /></g>
          <circle r={1.6} fill={GOLD.base} />
        </g>
      ))}
      <path d={P([[-28, -15], [-24, -15], [-28, -11]])} fill={GOLD.hi} />
    </g>
  </g>;
}
// (v0.8.1, 사용자 요청) 미니게임 4종 장면은 모드 아이콘(components/modeIcons.jsx)과 같은 도형을 크게 키워 움직이게 했다 — 아이콘과 장면이 한 가족으로 보이게.
// 좌표 인지 — 아이콘의 조준경(십자 날이 가운데로 조여들고 가운데 보석이 맥박) 오른쪽 위로 좌표 이름표가 차례로 바뀌어 뜬다
function CoordScene() {
  const k = 4.6, ox = 100 - 12 * k, oy = 60 - 12 * k;
  const names = ["e4", "c7", "g2", "b5"];
  return <g>
    <g transform={`translate(${ox} ${oy}) scale(${k})`}><TargetGlyph R={GOLD} spikeClass="mh-aim" gemClass="mh-pulse" /></g>
    {names.map((nm, i) => (
      <g key={nm} className="mh-label" style={{ animationDelay: i * 1.2 + "s" }}>
        <path d={P([[150, 10], [182, 10], [182, 28], [150, 28]])} fill="#FFF6DE" />
        <path d={P([[150, 28], [182, 28], [180, 31], [152, 31]])} fill="#C9B58C" />
        <path d={P([[150, 28], [156, 28], [146, 36]])} fill="#FFF6DE" />
        <text x={166} y={24} textAnchor="middle" fontSize="14" fontWeight="900" fill="#241509">{nm}</text>
      </g>
    ))}
  </g>;
}
// 나이트 레이스 — 아이콘의 달리는 나이트(속도선이 깜빡이며 흐르고 나이트는 출렁인다) + 앞쪽 보석 길 끝의 목표 보석
function KnightScene() {
  const k = 4.4, ox = 18, oy = 60 - 12 * k;
  const goal = [178, 60];
  const trail = Array.from({ length: 4 }, (_, i) => [128 + i * 10, 60 + Math.sin(i * 1.3) * 2]);
  return <g>
    <g transform={`translate(${ox} ${oy}) scale(${k})`}><KnightGlyph R={GOLD} streakClass="mh-streak-x" knightClass="mh-bob" /></g>
    {trail.map(([x, y], i) => <g key={i} className="mh-trail" style={{ animationDelay: i * 0.18 + "s" }}><FacetDiamond cx={x} cy={y} r={2.6} R={GOLD} gem={false} /></g>)}
    <g className="mh-goal" style={{ transformOrigin: goal[0] + "px " + goal[1] + "px" }}><FacetDiamond cx={goal[0]} cy={goal[1]} r={12} R={GOLD} gem={true} /></g>
  </g>;
}
// 무한 체크메이트 — 아이콘의 화살표 고리가 계속 돌고(끝없이 이어지는 판), 가운데 "#"이 맥박한다. 아래 보석 다섯 개가 차례로 켜져
//  "메이트를 하나씩 쌓아 가는" 3분을 나타낸다.
function AttackScene() {
  const k = 4, cx = 100, cy = 54;
  return <g>
    <g transform={`translate(${cx} ${cy})`}>
      <g className="mh-loop"><g transform={`scale(${k}) translate(-12 -12)`}><LoopRing R={GOLD} /></g></g>
      <g className="mh-pulse"><g transform={`scale(${k}) translate(-12 -12)`}><HashMark R={facetRamp("#E26B5A")} /></g></g>
    </g>
    {[0, 1, 2, 3, 4].map((i) => <g key={i} className="mh-count" style={{ animationDelay: i * 0.6 + "s", transformOrigin: (76 + i * 12) + "px 110px" }}><FacetDiamond cx={76 + i * 12} cy={110} r={4} R={GOLD} gem={i === 4} /></g>)}
  </g>;
}
// 백랭크 러시아워(v0.8.1 3차) — 아이콘의 차고를 키웠다. 출구 바로 아래를 가로 블록이 막고 있다가 옆으로 비켜나면, 금빛 룩이 속도선을 끌며 출구로 솟아
//  맨 위 백랭크(옅은 금빛 줄)의 상아 킹 옆에 닿고 "#"이 뜬다. 처음으로 돌아가 반복한다.
function RushScene() {
  const fx = 62, fy = 34, fw = 76, fh = 80, t = 7, gap = 28, cx = fx + fw / 2;
  const rookY = 96, topY = 24;
  return <g>
    {/* 백랭크 줄 + 상아 킹 */}
    <path d={P([[20, topY + 15], [180, topY + 15], [178, topY + 18], [22, topY + 18]])} fill={GOLD.l4} opacity={0.55} />
    <FacetPieceAt type="K" cx={cx + 42} cy={topY} h={28} R={RUSH_IVORY} />
    <text x={cx + 64} y={16} textAnchor="middle" fontSize="16" fontWeight="900" fill="#F4B2A6" className="mh-mate">#</text>
    <GarageFrame x={fx} y={fy} w={fw} h={fh} t={t} gap={gap} R={GOLD} />
    {/* 엉킨 블록 — 세로 블록 둘은 그대로, 출구 밑 가로 블록이 왼쪽으로 비켜난다 */}
    <JamBlock x={fx + t + 3} y={fy + 44} w={14} h={26} R={RUSH_IVORY} />
    <JamBlock x={fx + fw - t - 17} y={fy + t + 4} w={14} h={36} R={RUSH_IVORY} />
    <g className="mh-car" style={{ "--cx": "-30px" }}><JamBlock x={cx - 14} y={fy + t + 6} w={30} h={13} R={RUSH_IVORY} /></g>
    {/* 룩 — 아래 속도선과 함께 솟는다 */}
    <g className="mh-rook-up" style={{ "--ry": (topY + 1 - rookY) + "px" }}>
      <path className="mh-slide-streak" d={P([[cx - 7, rookY + 40], [cx - 9.5, rookY + 22], [cx - 4.5, rookY + 22]])} fill={GOLD.l3} />
      <path className="mh-slide-streak" d={P([[cx + 7, rookY + 40], [cx + 4.5, rookY + 22], [cx + 9.5, rookY + 22]])} fill={GOLD.l4} />
      <FacetPieceAt type="R" cx={cx} cy={rookY} h={30} R={GOLD} />
    </g>
  </g>;
}
// 데크메이트(v0.8.6) — 상아 카드 세 장(N · f · 3)이 부채꼴로 펼쳐졌다 모이고, 가운데 위로 금빛 나이트가 떠오른다(카드로 만든 수 Nf3).
const DM_IVORY = facetRamp("#E9D8B4");
function DeckmateScene() {
  const cards = [["N", -16, 64], ["f", 0, 100], ["3", 16, 136]];
  return <g>
    {cards.map(([ch, a, cx], i) => (
      <g key={ch} className="mh-deal" style={{ animationDelay: i * 0.18 + "s", transformOrigin: cx + "px 112px" }}>
        <FacetCard cx={cx} cy={74} w={34} h={48} a={a} R={DM_IVORY} gem={i === 2} />
        <text x={cx} y={84} transform={`rotate(${a} ${cx} 74)`} textAnchor="middle" fontSize="22" fontWeight="900" fill="#8A6322">{ch}</text>
      </g>
    ))}
    <g className="mh-pop"><FacetPieceAt type="N" cx={100} cy={22} h={30} R={GOLD} /></g>
  </g>;
}
const SCENES = { standard: StandardScene, coord: CoordScene, knight: KnightScene, attack: AttackScene, rush: RushScene, deckmate: DeckmateScene };

const HERO_CSS = `
@keyframes mhDeal{0%,8%{transform:rotate(0deg) translateY(10px);opacity:.4}22%,82%{transform:none;opacity:1}100%{transform:rotate(0deg) translateY(10px);opacity:.4}}
@keyframes mhPop{0%,30%{opacity:0;transform:translateY(10px)}45%,85%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-4px)}}
.mode-hero .mh-deal{animation:mhDeal 4.2s cubic-bezier(.22,1,.36,1) infinite}.mode-hero .mh-pop{animation:mhPop 4.2s ease infinite}
@keyframes mhFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes mhSpin{to{transform:rotate(360deg)}}
@keyframes mhBtnL{0%,48%{transform:translateY(5px)}50%,98%{transform:none}100%{transform:translateY(5px)}}
@keyframes mhBtnR{0%,48%{transform:none}50%,98%{transform:translateY(5px)}100%{transform:none}}
@keyframes mhHandR{0%,2%{transform:rotate(0)}49%,100%{transform:rotate(360deg)}}
@keyframes mhHandL{0%,52%{transform:rotate(0)}99%,100%{transform:rotate(360deg)}}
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
@keyframes mhAim{0%,100%{transform:scale(1.1);opacity:.75}45%,60%{transform:scale(.94);opacity:1}}
@keyframes mhCount{0%,100%{opacity:.3;transform:scale(.8)}15%,55%{opacity:1;transform:scale(1.1)}}
@keyframes mhCar{0%,8%{transform:translateX(0)}20%,90%{transform:translateX(var(--cx))}100%{transform:translateX(0)}}
@keyframes mhRookUp{0%,22%{transform:translateY(0)}44%,88%{transform:translateY(var(--ry))}100%{transform:translateY(0)}}
@keyframes mhSlide{0%,18%{transform:translateX(0)}42%,88%{transform:translateX(var(--sx))}100%{transform:translateX(0)}}
@keyframes mhSlideStreak{0%,18%{opacity:0}24%,38%{opacity:.9}45%,100%{opacity:0}}
@keyframes mhBob{from{transform:translateY(.5px) rotate(0)}to{transform:translateY(-.7px)}}
@keyframes mhStreakX{0%,100%{opacity:.35;transform:translateX(1.2px)}50%{opacity:1;transform:translateX(-1.2px)}}
@keyframes mhFlash{0%,50%{opacity:1}60%,85%{opacity:.35}100%{opacity:1}}
.mh-float-a{animation:mhFloat 3.2s ease-in-out infinite}.mh-float-b{animation:mhFloat 3.2s ease-in-out 1.6s infinite}
.mh-btn-l{animation:mhBtnL 8s linear infinite}.mh-btn-r{animation:mhBtnR 8s linear infinite}.mh-hand-l,.mh-hand-r{transform-box:fill-box;transform-origin:50% 100%;animation:mhHandL 8s linear infinite}.mh-hand-r{animation-name:mhHandR}
.mh-hit{opacity:0;animation:mhHit 4.4s ease-in-out infinite}
.mh-trail{animation:mhTrail 2.4s ease-in-out infinite}.mh-goal{animation:mhGoal 1.6s ease-in-out infinite}
.mh-knight{animation:mhKnight 3.6s cubic-bezier(.5,0,.3,1.2) infinite}
.mh-bead{animation:mhBead 2.4s linear infinite}
.mh-topple{animation:mhTopple 4.8s ease-in-out infinite}.mh-mate{animation:mhMate 4.8s ease-in-out infinite}
.mh-chev{animation:mhChev 1.2s ease-in-out infinite}.mh-rook{animation:mhRook 3.6s cubic-bezier(.6,0,.3,1) infinite}
.mh-spin-slow{animation:mhSpin 14s linear infinite}
.mh-aim{transform-box:fill-box;transform-origin:50% 50%;animation:mhAim 2.4s ease-in-out infinite}
.mh-pulse{transform-box:fill-box;transform-origin:50% 50%;animation:mhGoal 1.6s ease-in-out infinite}
.mh-streak-x{animation:mhStreakX 1.1s ease-in-out infinite}
.mh-bob{animation:mhBob .55s ease-in-out infinite alternate}
.mh-loop{animation:mhSpin 9s linear infinite}
.mh-count{animation:mhCount 3s ease-in-out infinite}
.mh-slide{animation:mhSlide 4.8s cubic-bezier(.6,0,.25,1) infinite}
.mh-car{animation:mhCar 4.8s cubic-bezier(.5,0,.3,1) infinite}
.mh-rook-up{animation:mhRookUp 4.8s cubic-bezier(.6,0,.25,1) infinite}
.mh-slide-streak{opacity:0;animation:mhSlideStreak 4.8s ease-in-out infinite}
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
          <span className="mh-name" style={{ display: "block", fontWeight: 900, letterSpacing: "-.03em", lineHeight: 1.12, color: T.ivoryHi, wordBreak: WORD_BREAK, overflowWrap: "break-word" }}>{head.title}</span>
        </span>
      </div>
      <svg className="mh-scene" viewBox="0 0 200 120" aria-hidden="true" style={{ position: "relative", flexShrink: 0, marginLeft: "auto", width: 150, height: 90, overflow: "visible" }}>
        <Scene />
      </svg>
    </div>
  );
}
