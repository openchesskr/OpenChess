// (v0.6.3) 도감 "마스터" — 역대 세계 체스 챔피언 모식도.
// 위→아래가 시간 순서(1886 → 현재)이고, 챔피언 노드 옆에는 그 챔피언에게 도전했다가 타이틀전에서 탈락한 마스터가 붙는다.
// 1993~2006 분열기에는 정통 계보가 PCA→클래식(왼쪽)·FIDE(오른쪽) 두 줄로 갈라졌다가 통합전에서 다시 합쳐진다.
// 데이터: src/data/worldChampions.js · 배치: src/lib/masterTreeLayout.js · 팬/줌: 오프닝 모식도와 같은 기하 함수(src/lib/schematicGeometry.js).
import { readTabMemory, writeTabMemory, useTabMemory } from "../lib/tabMemory.js";
import { createLayerHint } from "../lib/layerHint.js";
import React, { useRef, useState, useEffect, useCallback, useLayoutEffect } from "react";
import { X, Cpu, Crown, Swords, Trophy, CalendarDays, User, RotateCcw } from "../components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { T } from "../lib/theme.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { t, lang, fmtDateOnly } from "../lib/i18n.js";
import { LoadingRows } from "../components/motionKit.jsx";
import { useSchematicFullscreen, SchematicFsButton } from "../components/schematicFullscreen.jsx";
import { CHAMPIONS, TRANSFERS, SPLIT_ROWS, UPCOMING } from "../data/worldChampions.js";
import { TOURNAMENTS as BASE_TOURNAMENTS } from "../data/chessTournaments.js";
import { fideNow, perFide } from "../lib/fideNow.js";
import { liveIndex, loadLive, useLiveData } from "../lib/liveData.js";   // (v0.9.1) 매일 갱신되는 랭킹·대회 자료
import { mergeIndex, mergeTours, monthDate } from "../lib/liveMerge.js";
import DBM from "../data/dbMasters.json";
import { COUNTRY_KO, WINNERS, WINNER_KIND } from "../data/chessTournamentWinners.js";
import { enName, playerName } from "../data/playerNames.js";
import { masterName, masterFlag } from "../data/masterNames.js";
import { candidateKeys } from "../lib/masterProfile.js";
import { samePerson } from "../lib/masterGiven.js";
import { masterInfoLine, champNumText } from "../lib/masterSearchInfo.js";
import { SearchResultRow, searchDropStyle } from "../components/searchResultRow.jsx";
import { flagEmoji } from "../lib/flags.js";
import { laurelBranch } from "../lib/laurel.js";
import { FacetLeaf, FacetSpark, taperedStem, GOLD } from "../components/facetIcons.jsx";
import { MT, championAt, clampMasterPan, flightPoints, layoutMasters, polyLength, polyPointAt, transferPath } from "../lib/masterTreeLayout.js";
import { takeMasterNav } from "../lib/masterNav.js";
import { useFitPanelHeight } from "../lib/dexPanel.js";
import { wheelOnCard, packView, unpackView, trimPolyStart, CHIP_CLEAR } from "../lib/schematicCard.js";
import { DEX_ELECTRIC_FLOW_SPEED, DEX_SELECT_FLOW_SPEED, MASTER_ZOOM_LABEL_BASE, MASTER_ZOOM_STEP, SCHEMATIC_DRAG_MULT, SCHEMATIC_ELECTRIC, SCHEMATIC_SELECT_GOLD, SCHEMATIC_SELECT_GLOW, anchoredZoomPan, masterZoomLabel, snapMasterZoom } from "../lib/schematicGeometry.js";
import { playSfx } from "../lib/prefs.js";
import { INTRO_FROM, INTRO_HOLD_MS, INTRO_ZOOM_MS, introDelay, introEase, introReach, INTRO_CLOSE, INTRO_GO_MS } from "../lib/treeIntro.js";
import { IntroDirArrows } from "../components/introArrows.jsx";
import EditionView from "../components/tournamentView.jsx";
import { GameViewButton, BestMoveJumpButton } from "../components/uiPrimitives.jsx";
import { MasterNameLink } from "../components/masterLink.jsx";   // (v0.7.6) 마스터 이름 → /master 페이지
import MasterProfile from "../components/masterProfile.jsx";
import { CardHero, StatGrid, StatList, Section, TimeRow, splitWhen, ChipList } from "../components/dexCardKit.jsx";
import { SchemSideCard } from "../components/schematicFrame.jsx";   // (v0.7.9) 상세 카드 뼈대
import { hasTournamentData, loadTournamentSearch } from "../lib/tournamentData.js";
import { tournamentsOfPlayerQuery } from "../lib/masterProfile.js";
import { decodeMoves } from "../lib/moveCodec.js";

const CULL_MARGIN = 1.0, CULL_Q = 240;
const cullK = (z) => (z < 0.5 * MASTER_ZOOM_LABEL_BASE ? 0.7 : 1);   // (v0.7.9, BUG-198) 0.3 → 0.7: 25% 배율에서 빠르게 끌면 그려 둔 범위 끝(빈 칸)이 화면에 드러나 트리가 끊겨 보였다   // (v0.6.6) 낮은 배율에서는 화면 안에 노드가 수백 개라 여유 범위를 좁혀 그리는 노드 수를 줄인다   // 화면 밖 노드·선은 그리지 않는다 — 보이는 영역 둘레에 화면 한 개 분량의 여유를 두고 240px 격자로 맞춘다
// (v0.9.1) 앱에 든 대회 목록에 최신 자료의 대회를 합친 것. 자료가 새로 오면(useLiveData) 다시 만든다.
let _tours = BASE_TOURNAMENTS, _toursFor = null;
const tours = () => { const L = liveIndex(); if (L !== _toursFor) { _toursFor = L; _tours = mergeTours(BASE_TOURNAMENTS, L); } return _tours; };
/** 대회 색인(앱에 든 것 + 최신 자료). 처음에는 null. */
function useTourIndex() {
  const live = useLiveData(), [base, setBase] = useState(null);
  useEffect(() => { let off = false; import("../data/tournamentIndex.json").then((m) => { if (!off) setBase(m.default || m); }).catch(() => { }); return () => { off = true; }; }, []);
  return React.useMemo(() => (base ? mergeIndex(base, liveIndex()) : null), [base, live]);   // eslint-disable-line react-hooks/exhaustive-deps
}
const BASE_LAYOUT = layoutMasters(CHAMPIONS, TRANSFERS, SPLIT_ROWS, null);   // 챔피언·도전자 노드만(상세 카드가 위성 노드를 찾는 용도)
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
const TOUR_COLOR = { elite: "#B8862F", cycle: "#7B5EA7", team: "#3F7A3A", speed: "#D9822B", women: "#C0507A", historic: "#8A7A66", general: "#5F8A8B" };
const LABEL_TEXT = () => ({ champs: t("역대 세계 챔피언"), tours: t("주요 대회"), db: t("주요 그랜드마스터"), rank: t("랭킹"), "fide-standard": t("FIDE 스탠다드 랭킹"), "fide-rapid": t("FIDE 래피드 랭킹"), "fide-blitz": t("FIDE 블리츠 랭킹") });
const TOUR_LABEL = () => ({ elite: t("슈퍼 토너먼트"), cycle: t("세계선수권 사이클"), team: t("팀 대회"), speed: t("속기, 프리스타일, 온라인"), women: t("여자 대회"), historic: t("역사적 대회"), general: t("일반 대회") });
const FREQ_LABEL = () => ({ annual: t("매년"), biennial: t("격년"), oneoff: t("일회성") });
const tourPeriod = (r) => (r.to === r.from ? String(r.from) : r.from + "–" + (r.to == null ? "" : r.to));
const tourPlace = (r) => (r.place === "various" ? t("개최지 매번 변경") : r.place === "online" ? t("온라인") : (lang === "ko" && r.placeKo ? r.placeKo : r.place) + (r.cc ? " " + flagEmoji(r.cc) : ""));
const BY_ID = new Map(CHAMPIONS.map((c) => [c.id, c]));
const LANE_COLOR = { C: T.brass, L: "#5B8DB8", R: "#C0624F" };
// (v0.6.4) 마스터 이름은 언어와 상관없이 영어 한 가지로 표기한다.
const personName = (p) => (p.name || p.opp);
const TAG_LABEL = () => ({ PCA: "PCA", FIDE: "FIDE", CLASSIC: t("클래식") });
// "6대 챔피언(1기)" · en "6th (Reign 1)" — 재위가 한 번뿐인 사람은 "(n기)"를 붙이지 않는다.
const numText = champNumText;
const reignText = (c) => c.from + "–" + (c.to == null ? "" : c.to);
const KIND_LABEL = () => ({ tournament: t("토너먼트"), forfeit: t("몰수승"), split: t("분열"), unify: t("통합전"), knockout: t("녹아웃"), vacated: t("반납") });
const edgeLabel = (tr) => { const k = KIND_LABEL()[tr.kind]; return tr.y + (k ? ", " + k : "") + (tr.score ? ", " + tr.score : ""); };

/* 국적은 3글자 코드 대신 국기 이모지로 표기한다(코드는 마우스를 올렸을 때 툴팁으로만). */
function CountryChip({ cc, size = 15 }) {
  const f = flagEmoji(cc);
  return f ? <span title={cc} aria-label={cc} style={{ fontSize: size, lineHeight: 1 }}>{f}</span> : null;
}

/* 오프닝 트리와 같은 노드 장식 — 왼쪽 위 모서리에 걸친 17px 원형 배지, 전류 서지(dex-surge-node)·선택(금색 테두리+발광). */
/* 마스터 트리 서체 — 제목(Playfair Display)·이름(Cormorant Garamond)·한글 명조(Noto Serif KR)·숫자(Bodoni Moda). 숫자는 항상 라이닝 숫자. */
const FONT_DISPLAY = "'Playfair Display','Noto Serif KR',serif", FONT_NUM = "'Bodoni Moda','Playfair Display',serif", FONT_SERIF = "'Cormorant Garamond','Noto Serif KR',serif", FONT_MYEONGJO = "'Noto Serif KR','Cormorant Garamond',serif";
const NUM = { fontVariantNumeric: "lining-nums tabular-nums" };
const MG_GOLD_TXT = "#A97A2C";
const NODE_PARCH = "linear-gradient(160deg,#F8F1E1,#EEE1C4)", NODE_EDGE = "#CDB98E", SEL_GLOW = "0 0 9px 1px " + SCHEMATIC_SELECT_GLOW;
function CornerBadge({ children, bg = T.brass, big }) {
  const d = big ? 24 : 17, o = big ? -9 : -6;
  return <span aria-hidden="true" style={{ position: "absolute", left: o, top: o, width: d, height: d, borderRadius: "50%", background: bg, color: "#fff", border: "1.5px solid #fff", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 3px rgba(0,0,0,.4)", zIndex: 3, pointerEvents: "none" }}>{children}</span>;
}
/* 이름 왼쪽 국기 이모티콘(없으면 아무것도 안 그린다) */
const Flag = ({ code, size = 16 }) => { const f = flagEmoji(code); return f ? <span aria-hidden="true" style={{ fontSize: size, lineHeight: 1, marginRight: 5, flexShrink: 0 }}>{f}</span> : null; };
const FlagE = ({ emoji, size = 16 }) => (emoji ? <span aria-hidden="true" style={{ fontSize: size, lineHeight: 1, marginRight: 5, flexShrink: 0 }}>{emoji}</span> : null);
const fxClass = (fx) => (fx ? (fx.intro ? " dex-intro-node" : " dex-surge-node") : "");
const fxDelay = (fx) => (fx ? { animationDelay: fx.delay + "s" } : null);

/* 월계수 가지 한 쪽 — 양쪽 모두 잎 끝이 안쪽(이름 쪽)을 향하게 그린다(왼쪽은 side=+1, 오른쪽은 side=-1). */
// (v0.7.5, 사용자 요청) 파셋 규칙으로 다시 그림 — 잎은 잎맥을 기준으로 밝은 반·어두운 반, 줄기는 끝으로 갈수록 가늘어지는 채운 면(윤곽선 없음).
function Laurel({ side, h = 60 }) {
  const b = React.useMemo(() => laurelBranch({ side, len: 36, leaves: 7, leaf: 7.5 }), [side]);
  const stem = React.useMemo(() => { const n = b.stem.match(/-?[\d.]+/g).map(Number); return taperedStem(n[0], n[1], n[2], n[3], n[4], n[5], 2.2, 0.6); }, [b]);
  const k = h / b.height;
  return (
    <svg width={b.width * k} height={h} viewBox={"0 0 " + b.width + " " + b.height} style={{ overflow: "visible", display: "block" }} aria-hidden="true">
      <path d={stem} fill={GOLD.l4} />
      {b.leaves.map((l, i) => <FacetLeaf key={i} x={l.x} y={l.y} rot={l.rot} sz={l.sz} />)}
    </svg>
  );
}
/* 챔피언 블록(시안 A) — 금속성 금색 프레임 안의 어두운 명판, 이름 양옆에 월계수. 현 챔피언은 ♛와 금빛 발광. 줄(PCA·클래식/FIDE)은 태그 칩 색으로 구분한다. */
const DIM = 0.3;   // 검색과 맞지 않는 블록과 선의 진하기
const ChampNode = React.memo(function ChampNode({ n, onPick, picked, fx, dim }) {
  const c = n.champ, current = c.to == null;
  return (
    <button className={"press" + fxClass(fx)} onClick={() => onPick({ type: "champ", id: c.id })} aria-label={personName(c) + " " + numText(c) + " " + reignText(c)}
      style={{ ...fxDelay(fx), opacity: dim ? DIM : 1, position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", padding: 0, cursor: "pointer", borderRadius: 14, border: "1.5px solid #6E4E18",
        background: "linear-gradient(135deg,#F7E3A1 0%,#E2B652 28%,#B98A34 52%,#E9C970 74%,#9C7228 100%)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,.7), inset 0 -2px 3px rgba(80,50,10,.45)," + (picked ? " 0 0 0 3px " + SCHEMATIC_SELECT_GOLD + ", 0 0 12px 2px " + SCHEMATIC_SELECT_GLOW + "," : "") + (current ? " 0 0 18px 4px rgba(236,203,134,.65)," : "") + " 0 4px 10px rgba(60,40,10,.38)" }}>
      <CornerBadge bg={current ? "#C2453A" : "#241509"}><Crown size={11} color={T.brassHi} /></CornerBadge>
      <span aria-hidden="true" style={{ position: "absolute", inset: 5, borderRadius: 10, background: "linear-gradient(180deg,#3A2414,#1D1108)", boxShadow: "inset 0 0 0 1px rgba(236,203,134,.55), inset 0 2px 6px rgba(0,0,0,.6)" }} />
      <span style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)" }}><Laurel side={1} /></span>
      <span style={{ position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)" }}><Laurel side={-1} /></span>
      <span style={{ position: "absolute", inset: 0, padding: "9px 34px 7px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, textAlign: "center", minWidth: 0 }}>
        <span className="flex items-center justify-center" style={{ whiteSpace: "nowrap", gap: 6 }}>
          {c.no && <span style={{ fontSize: 10, fontWeight: 900, padding: "1px 8px", borderRadius: 6, background: "linear-gradient(180deg,#F6DE97,#C49A50)", color: "#2A1807", whiteSpace: "nowrap" }}>{numText(c)}</span>}
          <span style={{ fontFamily: FONT_NUM, ...NUM, fontSize: 11.5, fontWeight: 600, color: T.brassHi, letterSpacing: .3 }}>{reignText(c)}</span>
          {c.tag && <span style={{ fontSize: 8.5, fontWeight: 900, padding: "1px 5px", borderRadius: 5, background: LANE_COLOR[n.lane], color: "#fff" }}>{TAG_LABEL()[c.tag]}</span>}
        </span>
        <span style={{ maxWidth: "100%", fontFamily: FONT_MYEONGJO, fontSize: 15, fontWeight: 700, lineHeight: 1.2, color: "#FFF3D3", textShadow: "0 1px 0 #000", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Flag code={c.cc} size={15} />{current ? "♛ " : ""}{personName(c)}</span>
      </span>
    </button>
  );
});

/* 오른쪽 대회 열의 대회 카드 — 왼쪽 띠 색이 종류(슈퍼 토너먼트·사이클·팀 …)다. */
const TourNode = React.memo(function TourNode({ n, onPick, picked, fx, dim }) {
  const r = n.tour, color = TOUR_COLOR[r.type];
  return (
    <button className={"press" + fxClass(fx)} onClick={() => onPick({ type: "tour", id: r.id })} aria-label={personName(r) + " " + tourPeriod(r)}
      style={{ ...fxDelay(fx), position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", padding: "14px 16px 14px 24px", textAlign: "left", cursor: "pointer", borderRadius: 14, zIndex: 2,
        border: (picked ? "2px solid " + SCHEMATIC_SELECT_GOLD : "1.5px solid " + NODE_EDGE), background: NODE_PARCH, color: T.ink, boxShadow: picked ? SEL_GLOW : "0 2px 6px rgba(60,40,20,.16)", opacity: dim ? DIM : 1 }}>
      <CornerBadge bg={color}><Trophy size={10} /></CornerBadge>
      <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 10, background: color, borderRadius: "13px 0 0 13px" }} />
      <div style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.2, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{personName(r)}</div>
      <div style={{ marginTop: 6, fontSize: 13, fontWeight: 700, color: T.inkSoft, fontFamily: SITE_FONT, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tourPeriod(r)}, {tourPlace(r)}</div>
    </button>
  );
});

/* ── 남쪽 FIDE 랭킹 블록(270×84) ──
   왼쪽 랭킹 리본(1~3위는 금·은·동 메달 프레임, 10위까지는 따뜻한 금빛 테두리), 윗줄 국기+이름, 아랫줄 레이팅 막대(그 순위표 안에서의 상대 위치)와 레이팅, 맨 아래 연맹·출생 연도. */
/** FIDE 순위표의 기준 달("2026년 12월"). */
const fideMonth = () => { const m = fideNow().month, d = monthDate(m); return (d && fmtDateOnly(d, { year: "numeric", month: "long" })) || m; };
const fideRange = perFide((f) => Object.fromEntries(Object.entries(f.lists).map(([k, l]) => [k, [l[l.length - 1][4], l[0][4]]])));
const RANK_TIER = {
  1: { frame: "linear-gradient(135deg,#FBEAB0,#DDAE45 45%,#8F6A22)", ribbon: "linear-gradient(180deg,#F8E3A0,#CFA13E)", ink: "#2A1807", bg: "linear-gradient(160deg,#FFF8E0,#F6E6B4)", glow: "0 0 14px 2px rgba(236,203,134,.6)" },
  2: { frame: "linear-gradient(135deg,#F4F6F8,#B9C0C7 45%,#7C858E)", ribbon: "linear-gradient(180deg,#EDF0F3,#B4BBC3)", ink: "#27313A", bg: "linear-gradient(160deg,#FAFBFC,#E8ECEF)", glow: "0 0 12px 1px rgba(190,198,206,.7)" },
  3: { frame: "linear-gradient(135deg,#F0CDA6,#C0803F 45%,#7A4A1E)", ribbon: "linear-gradient(180deg,#EBC196,#BC7B3C)", ink: "#2F1805", bg: "linear-gradient(160deg,#FFF3E6,#F0D9BE)", glow: "0 0 12px 1px rgba(205,140,80,.55)" },
};
const FideNode = React.memo(function FideNode({ n, onPick, picked, fx, dim }) {
  const f = n.fide, medal = RANK_TIER[n.rank], top10 = n.rank <= 10;
  const [lo, hi] = fideRange()[n.list], pct = hi > lo ? 12 + 88 * (f.rating - lo) / (hi - lo) : 100;
  const frame = medal ? medal.frame : top10 ? "linear-gradient(135deg,#E8D3A0,#C49A50)" : NODE_EDGE;
  const ribbon = medal ? medal.ribbon : top10 ? "linear-gradient(180deg,#EBD7A6,#CDAA5E)" : "linear-gradient(180deg,#E9DDC2,#D3C09A)";
  return (
    <button className={"press mt-card" + fxClass(fx)} onClick={() => onPick({ type: "fide", id: n.id })} aria-label={n.rank + " " + masterName(f.name, "en") + " " + f.rating}
      style={{ ...fxDelay(fx), opacity: dim ? DIM : 1, position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", padding: 0, cursor: "pointer", borderRadius: 15, border: "none", background: picked ? SCHEMATIC_SELECT_GOLD : frame, fontFamily: SITE_FONT, color: T.ink,
        boxShadow: picked ? SEL_GLOW : (medal ? medal.glow + ", 0 3px 8px rgba(60,40,10,.3)" : "0 2px 6px rgba(60,40,20,.2)") }}>
      <span style={{ position: "absolute", inset: medal || picked ? 2.5 : 1.5, borderRadius: 13, overflow: "hidden", display: "flex", background: medal ? medal.bg : NODE_PARCH }}>
        {/* 위쪽 광택 + 1~3위는 대각선 결 무늬 */}
        <span aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,0) 42%)" + (medal ? ",repeating-linear-gradient(135deg,rgba(150,105,30,.06) 0 2px,transparent 2px 9px)" : "") }} />
        <span style={{ position: "relative", width: 62, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: ribbon, clipPath: "polygon(0 0,100% 0,calc(100% - 9px) 50%,100% 100%,0 100%)", color: medal ? medal.ink : "#4A3118" }}>
          <span style={{ fontFamily: FONT_NUM, ...NUM, fontWeight: 800, fontSize: n.rank >= 100 ? 19 : 26, lineHeight: 1, marginRight: 6, letterSpacing: n.rank >= 100 ? -1 : 0, textShadow: "0 1px 0 rgba(255,255,255,.55), 0 -1px 0 rgba(90,58,20,.2)" }}>{n.rank}</span>
        </span>
        <span style={{ position: "relative", minWidth: 0, flex: 1, padding: "9px 12px 7px 8px", display: "flex", flexDirection: "column", justifyContent: "space-between", textAlign: "left" }}>
          <span style={{ display: "flex", alignItems: "center", minWidth: 0, fontFamily: FONT_SERIF, fontSize: 17.5, fontWeight: 700, lineHeight: 1.1, letterSpacing: 0, whiteSpace: "nowrap" }}><Flag code={f.fed} size={19} /><span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{masterName(f.name, "en")}</span></span>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span aria-hidden="true" style={{ position: "relative", flex: 1, height: 7, borderRadius: 4, background: "rgba(90,58,20,.14)", overflow: "hidden", boxShadow: "inset 0 1px 1px rgba(90,58,20,.25)" }}>
              <span className="oc-grow" style={{ display: "block", width: pct + "%", height: "100%", borderRadius: 4, background: medal ? "linear-gradient(90deg,#F2D77F,#B98A34)" : "linear-gradient(90deg,#D9BE86,#B08A3E)" }} />
              <span style={{ position: "absolute", inset: 0, background: "repeating-linear-gradient(90deg,transparent 0 17px,rgba(255,255,255,.45) 17px 18px)" }} />
            </span>
            <span style={{ fontFamily: FONT_NUM, ...NUM, fontSize: 21, fontWeight: 700, lineHeight: 1, color: MG_GOLD_TXT, textShadow: "0 1px 0 rgba(255,255,255,.6)" }}>{f.rating}</span>
          </span>
          <span style={{ fontFamily: FONT_NUM, ...NUM, fontSize: 11.5, fontWeight: 500, color: T.inkSoft, letterSpacing: .3 }}>{f.born ? t("{0}년생", f.born) : ""}</span>
        </span>
      </span>
    </button>
  );
});
/* ── 서쪽 마스터 대국 DB 선수 블록(270×78) ──
   왼쪽 국기 판(국기가 없으면 사람 아이콘), 이름, 최고 엘로 알약(2800+ 금, 2700+ 황동, 그 외 베이지)과 DB 대국 수. */
const DB_ELO_RANGE = (() => { const e = DBM.masters.map((m) => m[2]).filter(Boolean); return [Math.min(...e), Math.max(...e)]; })();
const DbMasterNode = React.memo(function DbMasterNode({ n, onPick, picked, fx, dim }) {
  const m = n.dbm, flag = masterFlag(m.name), star = m.elo >= 2800;
  const eloTier = star ? { bg: "linear-gradient(180deg,#F6DE97,#C49A50)", ink: "#2A1807" } : m.elo >= 2700 ? { bg: "rgba(196,154,80,.32)", ink: "#7A5516" } : { bg: "rgba(90,58,20,.1)", ink: "#6B5230" };
  const pct = m.elo ? 10 + 90 * (m.elo - DB_ELO_RANGE[0]) / (DB_ELO_RANGE[1] - DB_ELO_RANGE[0]) : 0;
  return (
    <button className={"press mt-card" + fxClass(fx)} onClick={() => onPick({ type: "dbm", id: n.id })} aria-label={masterName(m.name, "en")}
      style={{ ...fxDelay(fx), opacity: dim ? DIM : 1, position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", padding: 0, cursor: "pointer", borderRadius: 15, border: "none", background: picked ? SCHEMATIC_ELECTRIC : (star ? "linear-gradient(135deg,#EFD9A3,#C49A50 55%,#8F6A22)" : NODE_EDGE), fontFamily: SITE_FONT, color: T.ink,
        boxShadow: picked ? SEL_GLOW : (star ? "0 0 12px 1px rgba(236,203,134,.5), 0 3px 8px rgba(60,40,10,.28)" : "0 2px 6px rgba(60,40,20,.2)") }}>
      <span style={{ position: "absolute", inset: picked || star ? 2.5 : 1.5, borderRadius: 13, overflow: "hidden", display: "flex", background: star ? "linear-gradient(160deg,#FFF8E0,#F6E6B4)" : NODE_PARCH }}>
        <span aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 40%)" }} />
        <span style={{ position: "relative", width: 62, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(180deg,#EFE4CB,#DCCAA2)", clipPath: "polygon(0 0,100% 0,calc(100% - 9px) 50%,100% 100%,0 100%)" }}>
          <span style={{ width: 40, height: 40, marginRight: 5, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "radial-gradient(circle at 35% 30%,#FFFFFF,#F1E7CF)", border: "2px solid " + (star ? "#C49A50" : "#CDB98E"), boxShadow: "0 1px 3px rgba(60,40,10,.3), inset 0 -2px 3px rgba(150,110,40,.18)", fontSize: 23, lineHeight: 1 }}>
            {flag ? <span aria-hidden="true">{flag}</span> : <User size={20} color="#8A7458" strokeWidth={1.8} />}
          </span>
        </span>
        <span style={{ position: "relative", minWidth: 0, flex: 1, padding: "10px 12px 11px 6px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 7, textAlign: "left" }}>
          <span style={{ fontFamily: FONT_SERIF, fontSize: 19, fontWeight: 700, lineHeight: 1.1, letterSpacing: .1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "block" }}>{star ? <span aria-hidden="true" style={{ color: "#C49A50", marginRight: 4 }}>✦</span> : null}{masterName(m.name, "en")}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {m.elo ? <><span style={{ fontFamily: FONT_DISPLAY, fontSize: 10, fontWeight: 700, letterSpacing: 1.2, color: MG_GOLD_TXT }}>MAX</span><span style={{ fontFamily: FONT_NUM, ...NUM, fontSize: 14.5, fontWeight: 700, lineHeight: 1.3, padding: "0 10px", borderRadius: 999, background: eloTier.bg, color: eloTier.ink, boxShadow: star ? "0 1px 2px rgba(90,58,20,.3)" : "none" }}>{m.elo}</span></> : null}
            <span style={{ marginLeft: "auto", fontFamily: FONT_NUM, ...NUM, fontSize: 11.5, fontWeight: 500, color: T.inkSoft }}>{t("대국 {0}판", m.games)}</span>
          </span>
        </span>
        {/* 아래쪽 가는 엘로 막대 — DB 선수들 사이에서의 최고 엘로 위치 */}
        {m.elo ? <span aria-hidden="true" style={{ position: "absolute", left: 62, right: 0, bottom: 0, height: 4, background: "rgba(90,58,20,.1)" }}><span className="oc-grow" style={{ display: "block", width: pct + "%", height: "100%", background: star ? "linear-gradient(90deg,#F2D77F,#B98A34)" : "linear-gradient(90deg,#D9BE86,#B08A3E)" }} /></span> : null}
      </span>
    </button>
  );
});

/* 연도 블록 아래 대진표 영역에 놓이는 그 연도 출전자(마스터 대국 DB). PGN의 라운드 정보가 들어오면 실제 대진표 노드로 바뀔 자리. */
function PlayerNode({ n }) {
  const color = TOUR_COLOR[n.tour.type];
  return (
    <div style={{ position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", padding: "0 10px", display: "flex", alignItems: "center", borderRadius: 9, zIndex: 2, fontSize: 12.5, fontWeight: 700, fontFamily: SITE_FONT, color: T.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
      border: "1.5px solid " + color + "99", background: "#fff" }}>{enName(n.name)}</div>
  );
}

/* 대회 허브에서 오른쪽으로 한 줄로 이어지는 연도 블록 — 누르면 그 연도의 대진표 영역이 아래로 펼쳐지고(아래 대회들이 밀려난다), 다시 누르면 접힌다. */
const EditionNode = React.memo(function EditionNode({ n, onToggle, fx, active, dim }) {
  const color = TOUR_COLOR[n.tour.type], open = n.open || active;
  return (
    <button className={"press" + fxClass(fx)} onClick={() => onToggle(n)} aria-expanded={!!open} aria-label={personName(n.tour) + " " + n.year}
      style={{ ...fxDelay(fx), position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", cursor: "pointer", borderRadius: 14, zIndex: 2, fontFamily: SITE_FONT, color: open ? "#241509" : T.ink, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2,
        border: "2px solid " + (open ? T.brass : NODE_EDGE), background: open ? "linear-gradient(180deg," + T.brass + "," + T.book + ")" : NODE_PARCH, boxShadow: "0 2px 5px rgba(60,40,20,.16)", opacity: dim ? DIM : 1 }}>
      <CornerBadge bg={color}><CalendarDays size={10} /></CornerBadge>
      <span style={{ fontSize: 20, fontWeight: 900, lineHeight: 1 }}>{n.year}</span>
      <span style={{ fontSize: 10, fontWeight: 800, opacity: .7 }}>{n.games ? t("{0}판", n.games) : ""}</span>
    </button>
  );
});

/* 펼쳐진 연도의 대진표 영역 틀(제목 + 안내). 안의 노드는 PlayerNode. */
function BracketPanel({ p }) {
  const color = TOUR_COLOR[p.tour.type];
  return (
    <div style={{ position: "absolute", left: p.x, top: p.y, width: p.w, height: p.h, boxSizing: "border-box", borderRadius: 14, border: "2px solid " + color + "88", background: "rgba(255,255,255,.55)", zIndex: 1, padding: "10px 14px", fontFamily: SITE_FONT, pointerEvents: "none" }}>
      <div style={{ fontSize: 15, fontWeight: 900, color: T.ink }}>{personName(p.tour)} {p.year}, {t("대진표")}</div>
      {p.empty && <div style={{ marginTop: 8, fontSize: 12.5, fontWeight: 700, color: T.inkSoft }}>{t("마스터 대국 DB에 이 연도 대국 없음")}</div>}
    </div>
  );
}

const SatNode = React.memo(function SatNode({ n, onPick, picked, fx, dim }) {
  const s = n.sat;
  return (
    <button className={"press" + fxClass(fx)} onClick={() => onPick({ type: "sat", id: n.id })} aria-label={personName(s) + " " + s.years.join(", ")}
      style={{ ...fxDelay(fx), opacity: dim ? DIM : 1, position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", padding: "5px 10px", textAlign: "left", cursor: "pointer", borderRadius: 8,
        border: picked ? "2px solid " + SCHEMATIC_SELECT_GOLD : "1.5px solid " + NODE_EDGE, background: NODE_PARCH, color: T.ink, boxShadow: picked ? SEL_GLOW : "none" }}>
      <CornerBadge bg="#8A7458"><Swords size={10} /></CornerBadge>
      <div style={{ fontSize: 12.5, fontWeight: 800, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "flex", alignItems: "center" }}><Flag code={s.cc} size={13} />{personName(s)}</div>
      <div className="flex items-center justify-between gap-1" style={{ marginTop: 2 }}>
        <span style={{ fontSize: 10, fontWeight: 700, color: T.inkSoft, fontFamily: SITE_FONT }}>{s.years.join(", ")}</span>
      </div>
    </button>
  );
});

function UpcomingNode({ n }) {
  const u = n.upcoming;
  return (
    <div style={{ position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, boxSizing: "border-box", padding: "5px 10px", borderRadius: 11, border: "2px dashed " + T.brass, background: "rgba(196,154,80,.1)", color: T.ink }}>
      <div className="flex items-center justify-between gap-1">
        <span style={{ fontSize: 9.5, fontWeight: 900, color: T.brass, letterSpacing: ".04em" }}>{t("2026 타이틀전, 예정")}</span>
        <CountryChip cc={u.cc} />
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{personName(u)}</div>
      <div style={{ fontSize: 10, fontWeight: 700, color: T.inkSoft, fontFamily: SITE_FONT }}>{u.date}</div>
    </div>
  );
}

/* 선택한 노드의 상세 — 챔피언: 획득·상실·방어전 / 도전자: 도전 기록. */
/* 대회 카드 아래 — 역대 우승 기록(입력 자료 + DB 교차확인 ✓), 마스터 대국 DB 요약, DB 집계 결과, 대표 대국(눌러서 보드·리뷰로 열기). 색인(tournamentIndex.json)은 카드를 처음 열 때 지연 로드한다. */
const fmtScore = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
function TourExtra({ r, onOpenGame, onOpenGameAnalyze }) {
  const idx = useTourIndex();
  const info = idx && idx.byId ? idx.byId[r.id] : null;
  const checks = (info && info.winnerCheck) || {};
  const winners = WINNERS[r.id] || [];
  const isTeam = r.type === "team";
  const winName = (n) => (isTeam ? (lang === "ko" && COUNTRY_KO[n] ? COUNTRY_KO[n] : n) : playerName(n, "en"));
  const rowSty = { fontSize: 12, fontWeight: 600, color: T.ink, lineHeight: 1.5, fontFamily: SITE_FONT };
  const results = info ? [...(info.complete || []).map((x) => ({ ...x, sure: true })), ...(info.partial || []).map((x) => ({ ...x, sure: false }))].sort((a, b) => b.y - a.y) : [];
  const sansOf = (g) => (g.mc ? decodeMoves(g.mc) : g.m.split(" "));
  const openReview = (g) => onOpenGameAnalyze && onOpenGameAnalyze({ sans: sansOf(g), white: { username: enName(g.w), rating: g.we }, black: { username: enName(g.b), rating: g.be } });
  const note = (txt) => <div style={{ fontSize: 9.5, color: T.inkSoft, marginTop: 4, fontFamily: SITE_FONT }}>{txt}</div>;
  return (
    <div>
      {winners.length > 0 && (
        <Section title={WINNER_KIND[r.id] === "titleChanges" ? t("챔피언이 바뀐 해") : t("역대 우승")} aside={winners.length}>
          <div style={{ maxHeight: 188, overflowY: "auto", paddingRight: 4 }}>
            {[...winners].reverse().map(([y, names]) => (
              <TimeRow key={y} when={y} badge={checks[y] === "ok" ? <span title={t("마스터 대국 DB의 출전자와 일치")} style={{ flexShrink: 0, fontSize: 10, fontWeight: 900, color: T.best }}>✓</span> : null}>{names.map(winName).join(", ")}</TimeRow>
            ))}
          </div>
          {note(t("✓ = 마스터 대국 DB 출전자와 대조 확인. 우승 기록은 검수 전 자료"))}
        </Section>
      )}
      <Section title={info && info.pgn ? t("대회 자료") : t("마스터 대국 DB")}>
        {info && info.pgn && <div style={{ fontSize: 10.5, color: T.inkSoft, marginBottom: 6, fontFamily: SITE_FONT }}>{t("연도 블록을 누르면 순위, 대진표와 모든 대국을 볼 수 있음")}</div>}
        {!idx ? <LoadingRows lines={2} label={t("불러오는 중…")} /> : !info || !info.games ? <div style={rowSty}>{t("수록된 대국 없음")}</div> : <>
          <StatList items={[{ label: t("수록 대국"), value: t("대국 {0}판", info.games) }, { label: t("수록 기간"), value: info.y0 + (info.y1 !== info.y0 ? "–" + info.y1 : "") }]} />
          {!info.pgn && note(t("DB에는 일부 대국만 수록되어 실제 대회보다 적음"))}
          {info.players.length > 0 && <div style={{ marginTop: 8 }}><div style={{ fontSize: 10, fontWeight: 800, color: T.inkSoft, marginBottom: 4, fontFamily: SITE_FONT }}>{t("최다 출전")}</div><ChipList items={info.players.map(([n, c]) => ({ main: enName(n), sub: t("{0}회", c) }))} /></div>}
        </>}
      </Section>
      {results.length > 0 && (
        <Section title={info.pgn ? t("집계 결과") : t("DB 집계 결과")} aside={results.length}>
          {results.map((x) => <TimeRow key={x.y} when={x.y} badge={<span style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 800, color: x.sure ? T.best : T.inkSoft, border: "1px solid " + (x.sure ? "rgba(63,122,58,.45)" : "#D9C9A8"), borderRadius: 999, padding: "1px 6px", whiteSpace: "nowrap" }}>{x.sure ? t("확정") : t("참고") + " " + x.cov + "%"}</span>}>{x.winners.map((n) => enName(n)).join(", ")} <span style={{ color: T.inkSoft }}>({fmtScore(x.score)})</span></TimeRow>)}
          {note(t("확정 = 모든 대국이 DB에 있음. 참고 = 일부 대국 누락"))}
        </Section>
      )}
      {info && info.top && info.top.length > 0 && (
        <Section title={t("대표 대국")} aside={info.top.length}>
          {info.top.map((g) => (
            <div key={g.id} className="flex items-center gap-1" style={{ marginBottom: 4 }}>
              <div style={{ flex: 1, minWidth: 0, background: "#fff", border: "1px solid #E4D5B6", borderRadius: 9, padding: "5px 8px", color: T.ink, fontFamily: SITE_FONT, fontSize: 11, fontWeight: 600, lineHeight: 1.35 }}>
                <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}><MasterNameLink name={g.w}>{enName(g.w)}</MasterNameLink>{g.we ? " (" + g.we + ")" : ""} – <MasterNameLink name={g.b}>{enName(g.b)}</MasterNameLink>{g.be ? " (" + g.be + ")" : ""}</div>
                <div style={{ fontSize: 10, color: T.inkSoft }}>{g.y}, {g.r}</div>
              </div>
              <GameViewButton onClick={() => onOpenGame && onOpenGame(sansOf(g))} />
              <BestMoveJumpButton onClick={() => openReview(g)} />
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}

// (v0.7.9, 사용자 요청) 상세 카드 재디자인 — 머리띠(엠블럼·이름·요약 칩) → 핵심 수치 타일 → 섹션(연도 알약 목록·통계)의 한 가지 뼈대(components/dexCardKit.jsx).
function DetailCard({ boxRef, pick, onClose, onOpenGame, onOpenGameAnalyze, onOpenTour }) {
  let title = "", cc = "", profName = "", eyebrow = "", rank = null, chips = [], stats = [], sections = [], kind = pick.type;
  const rows = (lines, toneOf) => lines.map((l, j) => { const [w, rest] = splitWhen(l); return w ? <TimeRow key={j} when={w} tone={toneOf ? toneOf(j) : undefined}>{rest}</TimeRow> : <div key={j} style={{ fontSize: 12, fontWeight: 600, color: T.ink, fontFamily: SITE_FONT, lineHeight: 1.5 }}>{rest}</div>; });
  if (pick.type === "champ") {
    const c = BY_ID.get(pick.id);
    title = personName(c); cc = c.cc; profName = c.name; eyebrow = t("세계 챔피언");
    const ins = TRANSFERS.filter((x) => x.to === c.id && !x.loser && x.kind !== "vacated"), outs = TRANSFERS.filter((x) => x.from === c.id && x.kind !== "split");
    chips = [c.no ? numText(c) : t("FIDE 세계 챔피언(분열기)"), reignText(c)].concat(c.tag ? [TAG_LABEL()[c.tag]] : []);
    const won = c.defenses.filter((d) => d.won).length, drew = c.defenses.filter((d) => d.draw).length;
    stats = [
      { label: t("재위"), value: reignText(c), sub: c.to == null ? t("현 챔피언") : t("{0}년", c.to - c.from) },
      { label: t("타이틀전 기록"), value: t("{0}회", c.defenses.length), sub: c.defenses.length ? t("승 {0}, 무 {1}, 패 {2}", won, drew, c.defenses.length - won - drew) : null },
    ];
    if (ins.length) sections.push({ head: t("타이틀 획득"), body: rows(ins.map((x) => edgeLabel(x) + ", " + personName(BY_ID.get(x.from)))) });
    if (c.defenses.length) sections.push({ head: t("타이틀전 기록"), aside: c.defenses.length, body: rows(c.defenses.map((d) => d.y + ", " + personName(d) + ", " + d.score + (d.won ? ", " + t("등극") : d.draw ? ", " + t("무승부") : d.tourney ? ", " + t("토너먼트") : "")), (j) => (c.defenses[j].won ? "win" : c.defenses[j].draw ? "draw" : undefined)) });
    if (outs.length) sections.push({ head: t("타이틀 상실"), body: rows(outs.map((x) => edgeLabel(x) + ", " + personName(BY_ID.get(x.to))), () => "lose") });
    if (c.to == null && UPCOMING) sections.push({ head: t("다음 타이틀전"), body: <TimeRow when={UPCOMING.date.slice(0, 4)}>{UPCOMING.date + ", " + personName(UPCOMING)}</TimeRow> });
  } else if (pick.type === "tour") {
    const r = tours().find((x) => x.id === pick.id), at = championAt(CHAMPIONS, r.from);
    title = personName(r); cc = r.cc; eyebrow = TOUR_LABEL()[r.type];
    chips = [tourPeriod(r)].concat(r.freq ? [FREQ_LABEL()[r.freq]] : []);
    stats = [
      { label: t("개최지"), value: tourPlace(r) },
      { label: t("개최 당시 세계 챔피언"), value: at ? personName(at) + (at.no ? ", " + numText(at) : "") : t("공위기") },
    ];
  } else if (pick.type === "fide") {
    const FIDE = fideNow(), [, list, rk] = pick.id.split(":"), f = FIDE.lists[list][+rk - 1], cat = { standard: t("스탠다드"), rapid: t("래피드"), blitz: t("블리츠") }[list];
    title = masterName(f[2], "en"); cc = f[3]; profName = f[2]; eyebrow = "FIDE " + cat; rank = f[0];
    chips = ["FIDE " + cat + " #" + f[0], t("{0} 기준", fideMonth())];
    stats = [{ label: t("랭킹"), value: "#" + f[0], sub: "FIDE " + cat }, { label: t("레이팅"), value: String(f[4]) }, { label: t("출생 연도"), value: f[5] ? String(f[5]) : null }, { label: "FIDE", value: fideMonth() }];
  } else if (pick.type === "dbm") {
    const m = DBM.masters[+pick.id.split(":")[1]];
    title = masterName(m[0], "en"); profName = m[0]; eyebrow = t("마스터 대국 DB");
    chips = [t("대국 {0}판", m[1])];
    stats = [{ label: t("마스터 대국 DB"), value: t("대국 {0}판", m[1]) }, { label: t("최고 레이팅"), value: m[2] ? String(m[2]) : null }];
  } else {
    const n = BASE_LAYOUT.byNodeId.get(pick.id), sat = n.sat, c = BY_ID.get(n.champId);
    kind = "sat"; title = personName(sat); cc = sat.cc; profName = sat.name; eyebrow = t("세계선수권 도전자");
    chips = [t("도전 {0}회", sat.matches.length)];
    sections.push({ head: t("세계선수권 도전 기록"), body: rows(sat.matches.map((d) => d.y + ", " + personName(c) + ", " + d.score + (d.draw ? ", " + t("무승부") : d.tourney ? ", " + t("토너먼트") : ", " + t("패"))), (j) => (sat.matches[j].draw ? "draw" : sat.matches[j].tourney ? undefined : "lose")) });
  }
  const tour = pick.type === "tour";
  const flagNode = !cc ? (pick.type === "dbm" && masterFlag(profName) ? <span style={{ fontSize: 17, lineHeight: 1 }}>{masterFlag(profName)}</span> : null) : <CountryChip cc={cc} size={17} />;
  return (
    <SchemSideCard boxRef={boxRef} width={tour ? 236 : 372} label={title}>   {/* (v0.8.8, 사용자 요청) 대회 카드는 모식도를 가리지 않게 좁은 세로 띠로 */}
      <CardHero kind={kind} rank={rank} slim={tour} eyebrow={eyebrow} title={profName ? <MasterNameLink name={profName} style={{ textDecorationColor: "rgba(236,203,134,.5)" }}>{title}</MasterNameLink> : title} chips={chips} right={flagNode} onClose={onClose} />
      {tour ? <StatList items={stats} /> : <StatGrid items={stats} />}
      {sections.map((b, i) => <Section key={i} title={b.head} aside={b.aside}>{b.body}</Section>)}
      {pick.type === "tour" && <TourExtra r={tours().find((x) => x.id === pick.id)} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} />}
      {profName && <MasterProfile name={profName} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} onOpenTour={onOpenTour} />}
      {pick.type === "champ" || pick.type === "sat" ? <div style={{ fontSize: 9.5, color: T.inkSoft, marginTop: 12 }}>{t("점수는 챔피언–도전자 순. 괄호는 타이브레이크")}</div> : null}
    </SchemSideCard>
  );
}

/* 회로선 — 오프닝 트리의 선과 같은 규칙: 기본은 황동색 2px 둥근 끝, 전류 서지(electric)나 선택 경로(lit)면 금색 3px 점선이 흐른다. delay는 칩에서의 거리에 비례. */
// (v0.8.5) 선택 경로는 칩→블록 금색 점선(trailRef 한 줄)만 그린다 — 예전엔 같은 자리의 회로선(lit)도 점선으로 겹쳐 두 점선의 위상이 어긋나 실선처럼 보였다.
function Wire({ d, lit, surge, delay, stroke = T.brass, opacity = 0.9, dash, intro }) {
  const on = surge; lit = false;
  if (intro != null && !on) return <path d={d} pathLength={1} fill="none" stroke={stroke} strokeWidth={2} opacity={opacity} strokeLinecap="round" strokeLinejoin="round" className="dex-intro-line" style={{ animationDelay: intro + "s" }} />;   // 시작 연출: 칩에서 바깥으로 선이 그려진다
  return <path d={d} fill="none" stroke={surge ? SCHEMATIC_ELECTRIC : lit ? SCHEMATIC_SELECT_GOLD : stroke} strokeWidth={on ? 3 : 2} opacity={on ? 1 : opacity} strokeLinecap="round" strokeLinejoin="round"
    className={surge ? "dex-surge-line" : lit ? "dex-current-line" : undefined}
    style={on ? { strokeDasharray: "7 5", transition: lit ? "stroke .25s ease " + delay + "s, opacity .25s ease " + delay + "s" : undefined, animationDelay: surge ? delay + "s" : undefined } : (dash ? { strokeDasharray: dash } : undefined)} />;
}
const elbowH = (x1, y1, x2, y2) => { const mx = (x1 + x2) / 2; return "M" + x1 + " " + y1 + " H" + mx + " V" + y2 + " H" + x2; };   // 가로로 나왔다가 꺾이는 ㄱ자(위성 연결)
const elbowV = (x1, y1, x2, y2) => { const my = (y1 + y2) / 2; return "M" + x1 + " " + y1 + " V" + my + " H" + x2 + " V" + y2; };   // 세로로 나왔다가 꺾이는 ㄱ자(챔피언 사이)

// (v0.7.5, 사용자 요청) 도감 첫 화면 마스터 카드의 "수록 선수 수" — 마스터 모식도에 실제로 그려지는 선수 노드(세계 챔피언·도전자·대국 DB 선수·FIDE 순위)를
// 같은 사람은 한 번만(프로필 키 규칙 candidateKeys의 첫 키) 센다. 모식도와 같은 layoutMasters를 쓰므로 노드 구성이 바뀌어도 숫자가 따라간다. 한 번만 계산해 둔다.
// 이름 → 사람마다 하나인 키. 성과 첫 글자가 같아도 이름이 어긋나면(Petrosian, TL과 Petrosian, Tigran V) 다른 키를 준다(BUG-385).
const personKeys = () => { const m = new Map(); return (name) => { const k = candidateKeys(name)[0] || name; if (!m.has(k)) m.set(k, []); const l = m.get(k); let i = l.findIndex((n) => samePerson(n, name, k)); if (i < 0) i = l.push(name) - 1; return i ? k + "~" + i : k; }; };
let _playerCount = null;
export function masterPlayerCount() {
  if (_playerCount != null) return _playerCount;
  const L = layoutMasters(CHAMPIONS, TRANSFERS, SPLIT_ROWS, null, tours(), {}, null, fideNow(), DBM.masters);
  const keys = new Set(), keyOf = personKeys();
  for (const n of L.nodes) { const x = n.champ || n.sat || n.dbm || n.fide; if (x && x.name && ["champ", "sat", "dbm", "fide"].includes(n.kind)) keys.add(keyOf(x.name)); }
  _playerCount = keys.size;
  return _playerCount;
}
// (v0.7.5) 마스터 트리 검색 — 화면(MastersSchematic)과 통합 검색(app/social.jsx SearchModal)이 같은 규칙을 쓴다.
function buildMasterKeys(LAYOUT) {
  const seen = new Map(), keyOf = personKeys(), PRI = { champ: 0, sat: 1, fide: 2, dbm: 3 };
  for (const n of LAYOUT.nodes) {
    let names = null, title = "", flag = "", nm = "";
    if (n.kind === "champ") { names = [n.champ.name, n.champ.ko]; nm = n.champ.name; title = personName(n.champ); flag = flagEmoji(n.champ.cc); }
    else if (n.kind === "sat") { names = [n.sat.opp, n.sat.ko]; nm = n.sat.opp; title = personName(n.sat); flag = flagEmoji(n.sat.cc); }
    else if (n.kind === "fide") { names = [n.fide.name, masterName(n.fide.name, "ko"), masterName(n.fide.name, "en")]; nm = n.fide.name; title = masterName(n.fide.name, "en"); flag = masterFlag(n.fide.name) || ""; }
    else if (n.kind === "dbm") { names = [n.dbm.name, masterName(n.dbm.name, "ko"), masterName(n.dbm.name, "en")]; nm = n.dbm.name; title = masterName(n.dbm.name, "en"); flag = masterFlag(n.dbm.name) || ""; }
    if (!names) continue;
    const pk = keyOf(nm), cur = seen.get(pk), pri = PRI[n.kind];
    const hay = names.filter(Boolean).map((x) => String(x).toLowerCase()), keys = names.filter(Boolean).map(norm);
    if (!cur) seen.set(pk, { id: n.id, pri, title, flag, nm, hay, keys });
    else { cur.hay.push(...hay); cur.keys.push(...keys); if (pri < cur.pri) Object.assign(cur, { id: n.id, pri, title, flag, nm }); }
  }
  return [...seen.values()].map((m) => ({ ...m, sub: masterInfoLine(m.nm) }));
}
function matchMasters(q, psearch, masterKeys) {
  const raw = q.trim().toLowerCase(), key = norm(raw), byPlayer = psearch ? tournamentsOfPlayerQuery(psearch, raw) : new Set();
  if (!raw) return null;
  const found = tours().filter((tr) => [tr.name, tr.ko, tr.place, tr.placeKo].some((x) => x && (String(x).toLowerCase().includes(raw) || (key.length >= 2 && norm(x).includes(key)))) || byPlayer.has(tr.id))
    .sort((a, b) => a.from - b.from).map((tr) => ({ id: "tour:" + tr.id, tourId: tr.id, title: personName(tr), sub: tourPeriod(tr) + ", " + tourPlace(tr), flag: "", tag: "tour" }));
  const masters = masterKeys.filter((m) => m.hay.some((h) => h.includes(raw)) || (key.length >= 2 && m.keys.some((k) => k.includes(key)))).map((m) => ({ id: m.id, title: m.title, sub: m.sub, flag: m.flag, tag: "master" }));
  return [...masters, ...found];
}
// 통합 검색용: 배치(대회 연도 펼침 없음)를 한 번만 만들어 두고 같은 규칙으로 찾는다. 결과 { id(트리 노드), tourId?, title, sub, flag, tag }.
let _globalKeys = null, _globalSig = "";
export function searchMastersGlobal(q, psearch) {
  loadLive();
  const sig = fideNow().month + (liveIndex() ? liveIndex().updated : ""); if (sig !== _globalSig) { _globalSig = sig; _globalKeys = null; }
  if (!_globalKeys) _globalKeys = buildMasterKeys(layoutMasters(CHAMPIONS, TRANSFERS, SPLIT_ROWS, null, tours(), {}, null, fideNow(), DBM.masters));
  return matchMasters(q, psearch || null, _globalKeys) || [];
}
export { loadTournamentSearch };
export function MastersSchematic({ vertical, tabsSlot, onOpenGame, onOpenGameAnalyze }) {
  const fsv = useSchematicFullscreen();   // (v0.6.4) 전체 화면 보기
  const idx = useTourIndex(), liveV = useLiveData();
  const [openEd, setOpenEd] = useTabMemory("dex.masters.openEd", null);   // "대회id:연도" — 펼쳐 둔 연도 블록(한 번에 하나). 대국 자료가 없는 대회만 이 방식(출전자 패널)이고, 자료가 있는 대회는 아래 edView 화면으로 연다.
  const [edView, setEdView] = useTabMemory("dex.masters.edView", null);   // { id, year } — 대회 회차 화면(순위·대진표·대국 목록)
  const [q, setQ] = useState(""), [psearch, setPsearch] = useState(null), [focusId, setFocusId] = useState(null);
  useEffect(() => { if (q.trim().length >= 2 && !psearch) loadTournamentSearch().then((x) => setPsearch(x)); }, [q, psearch]);
  // 대회 찾기(v0.6.5): 모든 대회를 항상 트리에 그린다. 종류·검색어(대회 이름·개최지·선수 이름 — 선수는 출전한 대회)에 맞는 대회만 또렷하게 두고
  // 나머지는 흐리게 하며(dim), 맞는 대회로 화면을 옮긴다. 맞는 대회가 없으면 흐리게 하지 않고 안내만 띄운다.
  const LAYOUT = React.useMemo(() => {
    const ed = {}; if (idx) for (const [id, v] of Object.entries(idx.byId)) ed[id] = v.editions;
    return layoutMasters(CHAMPIONS, TRANSFERS, SPLIT_ROWS, null, tours(), ed, openEd, fideNow(), DBM.masters);
  }, [idx, openEd, liveV]);   // eslint-disable-line react-hooks/exhaustive-deps
  // (BUG-080) 마스터(세계 챔피언·도전자·FIDE 순위·대국 DB 선수) 이름도 같은 방식으로 찾는다 — 예전엔 대회만 찾아서 선수 이름을 쳐도 마스터 노드가 안 잡혔다.
  //  이름은 원문·영어 표기·한국어 표기를 모두 대상으로 한다(대소문자·악센트·쉼표 무시). 결과 항목은 { id: 트리 노드 id, tourId? }.
  // (v0.6.6, 사용자 요청) 같은 사람은 한 번만 나온다(챔피언 > 챔피언 도전자 > FIDE 순위 > 대국 DB 선수 순으로 노드를 고른다). 이름 아래에는 조건에 맞는 정보만(챔피언 대수, 챔피언 도전자, FIDE 부문 순위) 쉼표로 이어 보인다(masterInfoLine).
  const masterKeys = React.useMemo(() => buildMasterKeys(LAYOUT), [LAYOUT]);
  const matches = React.useMemo(() => matchMasters(q, psearch, masterKeys), [q, psearch, masterKeys]);
  const matchIds = React.useMemo(() => (matches ? new Set(matches.map((x) => x.id)) : null), [matches]);
  const matchTourIds = React.useMemo(() => (matches ? new Set(matches.filter((x) => x.tourId).map((x) => x.tourId)) : null), [matches]);
  const dimOn = !!matches && matches.length > 0;
  // 검색과 맞지 않아 흐리게 할 블록(대회와 그 연도 블록은 대회 단위로 맞춘다)
  const isDim = (n) => dimOn && (n.kind === "tour" ? !matchTourIds.has(n.tour.id) : n.kind === "edition" ? !matchTourIds.has(n.tourId) : (n.kind === "champ" || n.kind === "fide" || n.kind === "dbm" || n.kind === "sat") && !matchIds.has(n.id));
  const [matchIdx, setMatchIdx] = useState(0);
  // (BUG-082) 결과 "목록"이 바뀔 때만 첫 결과로 옮긴다. 예전엔 matches 배열이 새로 만들어질 때마다(연도 블록을 펼쳐 배치가 바뀔 때도) 옮겨, 검색 중에 연도를 누르면 화면이 대회 카드로 되돌아가 펼친 대진표가 화면 밖에 남았다.
  const matchSig = matches ? matches.map((x) => x.id).join("|") : "";
  const [dropOpen, setDropOpen] = useState(false);
  useEffect(() => { setMatchIdx(0); }, [matchSig]);   // (v0.6.6, 사용자 요청) 찾아가는 연출은 결과를 눌렀을 때(또는 Enter)만 재생한다.   // eslint-disable-line react-hooks/exhaustive-deps
  const stepMatch = (d) => { if (!matches || !matches.length) return; const i = (matchIdx + d + matches.length) % matches.length; setMatchIdx(i); };
  const pickMatch = (i) => { if (!matches || !matches[i]) return; endIntro(); setMatchIdx(i); setFocusId(matches[i].id); setDropOpen(false); };
  const layoutRef = useRef(LAYOUT); layoutRef.current = LAYOUT;
  const openTour = useCallback((id) => { setQ(""); setEdView(null); setPick({ type: "tour", id }); setFocusId("tour:" + id); }, []);
  const boxRef = useRef(null);
  const panelH = useFitPanelHeight(boxRef, vertical);
  // (v0.6.3, 사용자 요청) 예전 75% 배율이 새 100%(MASTER_ZOOM_LABEL_BASE)다 — 데스크톱·모바일 모두 이 배율로 시작한다.
  const baseZ = MASTER_ZOOM_LABEL_BASE;
  // (v0.6.5, 렉 수정) 시점(viewRef)이 항상 최신이다. 드래그·휠 중에는 캔버스 변환만 직접 바꾸고(paint) React는 다시 그리지 않는다 — 예전엔 포인터가 움직일 때마다
  // setState로 노드 2,600여 개·선 수천 개를 통째로 다시 그려 프레임당 0.6초가 걸렸다. 배율 표시와 "화면 밖 노드 제외" 범위(cull)는 필요할 때만 state로 반영한다.
  // (v0.6.6, 사용자 요청) 시작 연출: 50% 배율에서 칩부터 트리가 그려진 뒤(INTRO_HOLD_MS) 100%로 서서히 확대된다(src/lib/treeIntro.js). 사용자가 건드리면 바로 끝낸다.
  // (v0.7.7, 사용자 요청) 도감 탭을 떠났다 돌아오면 보던 위치·배율 그대로(탭 메모리). 저장된 값이 있으면 시작 연출을 건너뛴다.
  const savedViewRef = useRef(undefined);
  if (savedViewRef.current === undefined) savedViewRef.current = unpackView(readTabMemory("dex.masters.view", null), { x: LAYOUT.chip.cx, y: LAYOUT.chip.cy });
  const [introOn, setIntroOn] = useState(!savedViewRef.current);
  const [flying, setFlying] = useState(false);
  const [view, setView] = useState(() => savedViewRef.current || { x: 0, y: 0, z: baseZ * INTRO_FROM });
  const introOnRef = useRef(introOn); introOnRef.current = introOn;
  const boxSizeRef = useRef(savedViewRef.current ? { w: savedViewRef.current.w, h: savedViewRef.current.h } : null);
  const userMovedRef = useRef(!!savedViewRef.current);   // (BUG-289) 사용자가 옮겨 본 화면인가 — 그렇다면 자료가 늦게 와 배치가 바뀌어도 가운데로 되돌리지 않는다
  const saveView = () => { if (introOnRef.current) return; const L = layoutRef.current, v = packView(viewRef.current, viewRef.current.z, boxSizeRef.current, { x: L.chip.cx, y: L.chip.cy }); if (v) writeTabMemory("dex.masters.view", v); };
  useEffect(() => { saveView(); }, [view, introOn]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => saveView(), []);   // eslint-disable-line react-hooks/exhaustive-deps
  const viewRef = useRef(view), canvasRef = useRef(null), commitTimerRef = useRef(null), cullRef = useRef(null);
  const [pick, setPick] = useTabMemory("dex.masters.pick", null);   // (v0.8.8) 보던 카드도 돌아오면 그대로
  // 오프닝 트리와 같은 "회로에 전류 흘리기" — 중심 칩을 누르면 모든 선·노드에 칩에서의 거리 비례 지연으로 전기 서지가 한 번 퍼진다.
  const [electric, setElectric] = useState(false);
  const electricTimerRef = useRef(null);
  const triggerElectric = useCallback(() => {
    playSfx("electric", 700);
    setElectric(false);
    requestAnimationFrame(() => {
      setElectric(true);
      if (electricTimerRef.current) clearTimeout(electricTimerRef.current);
      electricTimerRef.current = setTimeout(() => setElectric(false), 1500);
    });
  }, []);
  useEffect(() => () => { if (electricTimerRef.current) clearTimeout(electricTimerRef.current); }, []);
  const dragRef = useRef(null), movedRef = useRef(false);
  const rect = () => (boxRef.current ? boxRef.current.getBoundingClientRect() : { width: 640, height: 640, left: 0, top: 0 });
  const clamp = (p, z) => { const r = rect(); return clampMasterPan(p, z, r.width, r.height, layoutRef.current); };
  const layerHintRef = useRef(null);
  if (!layerHintRef.current) layerHintRef.current = createLayerHint();   // BUG-198: 조작 중에만 will-change
  useEffect(() => () => layerHintRef.current.dispose(), []);
  const paint = (v) => { const el = canvasRef.current; if (el) { el.style.transform = "translate(" + v.x + "px," + v.y + "px) scale(" + v.z + ")"; layerHintRef.current.touch(el, v.z); } };
  const commit = useCallback(() => { commitTimerRef.current = null; setView({ ...viewRef.current }); }, []);
  const apply = useCallback((p, z) => {
    const v = { ...clamp(p, z), z }; viewRef.current = v; paint(v);
    // 지금 보이는 영역(+여유)이 그려 둔 범위를 벗어나려 하면 바로 다시 그리고, 그렇지 않으면 움직임이 멈춘 뒤(150ms)에 배율 표시만 갱신한다.
    const r = rect(), c = cullRef.current, m = Math.max(r.width, r.height) / v.z * CULL_MARGIN * cullK(v.z) * 0.5;
    const out = !c || -v.x / v.z - m < c.x0 || (r.width - v.x) / v.z + m > c.x1 || -v.y / v.z - m < c.y0 || (r.height - v.y) / v.z + m > c.y1;
    if (out) { if (commitTimerRef.current) { clearTimeout(commitTimerRef.current); commitTimerRef.current = null; } setView(v); }
    else { if (commitTimerRef.current) clearTimeout(commitTimerRef.current); commitTimerRef.current = setTimeout(commit, 150); }   // 움직임이 멈춘 뒤에만(디바운스)
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (commitTimerRef.current) clearTimeout(commitTimerRef.current); }, []);
  const zoomBy = useCallback((dz, ax, ay) => {
    endIntro(); userMovedRef.current = true;
    const v = viewRef.current, r = rect(), nz = snapMasterZoom(v.z + dz); if (nz === v.z) return;
    const a = anchoredZoomPan(v, v.z, nz, ax != null ? ax : r.width / 2, ay != null ? ay : r.height / 2);
    apply(a, nz);
  }, [apply]);
  // (v0.6.6) 박스 크기가 바뀌면(전체 화면 전환 등) 보던 중심 지점을 유지한다.
  useEffect(() => {
    const el = boxRef.current; if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight, last = boxSizeRef.current;
      if (!w || !h) return;
      if (last && (w !== last.w || h !== last.h) && !introRafRef.current && !flightRafRef.current) { const v = viewRef.current; apply({ x: v.x + (w - last.w) / 2, y: v.y + (h - last.h) / 2 }, v.z); }
      boxSizeRef.current = { w, h };
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const introRafRef = useRef(null), introTimerRef = useRef(null);
  // (v0.6.6, 사용자 요청) 찾아가기 연출 — 중심 회로 칩에서 회로선(꺾은선)을 따라 목표 노드까지 빠르게 이동하며 금색 선이 그려진다. 검색·대회 이름 링크가 함께 쓴다.
  const flightRef = useRef(null), flightRafRef = useRef(null);
  const cancelFlight = useCallback(() => { if (flightRafRef.current) { cancelAnimationFrame(flightRafRef.current); flightRafRef.current = null; } if (flightRef.current) flightRef.current.style.display = "none"; setFlying(false); }, []);
  // (v0.8.5, 사용자 요청) 시작 연출 끝의 클로즈업 화면에서 칩 둘레에 갈래 방향 화살표를 띄운다(arrowsOn). 화면을 건드리면 endIntro로 사라진다.
  const [arrowsOn, setArrowsOn] = useState(false);
  const endIntro = useCallback(() => { cancelFlight(); if (introTimerRef.current) { clearTimeout(introTimerRef.current); introTimerRef.current = null; } if (introRafRef.current) { cancelAnimationFrame(introRafRef.current); introRafRef.current = null; } setIntroOn(false); setArrowsOn(false); }, [cancelFlight]);
  const startIntro = useCallback(() => {
    if (introTimerRef.current) clearTimeout(introTimerRef.current);
    if (introRafRef.current) { cancelAnimationFrame(introRafRef.current); introRafRef.current = null; }
    introTimerRef.current = setTimeout(() => {
      introTimerRef.current = null;
      const z0 = viewRef.current.z, t0 = performance.now(), z1 = baseZ * INTRO_CLOSE;   // (v0.8.5) 100%에서 멈추지 않고 칩을 더 클로즈업
      setArrowsOn(true);
      const step = (now) => {
        const k = Math.min(1, (now - t0) / INTRO_ZOOM_MS), z = z0 + (z1 - z0) * introEase(k), r = rect(), L = layoutRef.current;
        apply({ x: r.width / 2 - L.chip.cx * z, y: r.height / 2 - L.chip.cy * z }, z);
        if (k < 1) introRafRef.current = requestAnimationFrame(step); else { introRafRef.current = null; setIntroOn(false); commit(); }
      };
      introRafRef.current = requestAnimationFrame(step);
    }, INTRO_HOLD_MS);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (savedViewRef.current) return undefined; startIntro(); return () => { if (introTimerRef.current) clearTimeout(introTimerRef.current); if (introRafRef.current) cancelAnimationFrame(introRafRef.current); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // (v0.6.6) "처음으로" 버튼 — 시작 연출을 다시 재생한다(50% 배율로 돌아가 칩부터 다시 그려진 뒤 100%로 확대).
  const replayIntro = useCallback(() => {
    const z = baseZ * INTRO_FROM, r = rect(), L = layoutRef.current;
    setIntroOn(false); userMovedRef.current = false;
    apply({ x: r.width / 2 - L.chip.cx * z, y: r.height / 2 - L.chip.cy * z }, z); commit();
    requestAnimationFrame(() => { setIntroOn(true); startIntro(); });
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // (v0.8.5, 사용자 요청) 칩 둘레 화살표를 누르면 그 방향 회로선 끝 너머(첫 갈래)로 100% 배율까지 빠르게 날아간다. 도중에 화면을 건드리면 endIntro가 멈춘다.
  const goIntroDir = useCallback((dir) => {
    endIntro(); userMovedRef.current = true;
    const L = layoutRef.current, tr = L.traces.find((x) => x.dir === dir); if (!tr) return;
    const end = tr.pts[tr.pts.length - 1], u = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[dir], far = 180;
    const tx = end[0] + u[0] * far, ty = end[1] + u[1] * far;
    const v0 = { ...viewRef.current }, r0 = rect(), cx0 = (r0.width / 2 - v0.x) / v0.z, cy0 = (r0.height / 2 - v0.y) / v0.z, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / INTRO_GO_MS), e = introEase(k), z = v0.z + (baseZ - v0.z) * e, x = cx0 + (tx - cx0) * e, y = cy0 + (ty - cy0) * e, r = rect();
      apply({ x: r.width / 2 - x * z, y: r.height / 2 - y * z }, z);
      if (k < 1) introRafRef.current = requestAnimationFrame(step); else { introRafRef.current = null; commit(); }
    };
    introRafRef.current = requestAnimationFrame(step);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const resetView = useCallback(() => { endIntro(); const r = rect(), L = layoutRef.current; apply({ x: r.width / 2 - L.chip.cx * baseZ, y: r.height / 2 - L.chip.cy * baseZ }, baseZ); }, [apply]);   // eslint-disable-line react-hooks/exhaustive-deps
  const toTop = useCallback(() => { const r = rect(), z = viewRef.current.z, L = layoutRef.current; apply({ x: r.width / 2 - L.chip.cx * z, y: r.height / 2 - L.chip.cy * z }, z); }, [apply]);
  // 배치가 바뀌면(대회 색인이 늦게 옴 · 박스 높이 확정): 아직 손대지 않은 화면은 칩을 가운데에 두고, 옮겨 본 화면은 칩 좌표가 바뀐 만큼만 밀어 보던 곳을 그대로 둔다(BUG-289).
  const lastChipRef = useRef({ x: LAYOUT.chip.cx, y: LAYOUT.chip.cy });
  useLayoutEffect(() => {
    const last = lastChipRef.current, c = LAYOUT.chip; lastChipRef.current = { x: c.cx, y: c.cy };
    if (!userMovedRef.current) { toTop(); return; }
    const v = viewRef.current;
    if (c.cx !== last.x || c.cy !== last.y) viewRef.current = { x: v.x - (c.cx - last.x) * v.z, y: v.y - (c.cy - last.y) * v.z, z: v.z };
    paint(viewRef.current); setView({ ...viewRef.current });
  }, [panelH, LAYOUT.chip.cx, LAYOUT.chip.cy, !!idx]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 휠은 세로 이동, Ctrl/⌘+휠은 확대·축소(브라우저 페이지 스크롤은 막는다 — 네이티브 리스너로 passive:false).
  useEffect(() => {
    const el = boxRef.current; if (!el) return undefined;
    const onWheel = (e) => {
      if (wheelOnCard(e, el)) return;   // (BUG-288) 카드 위의 휠은 카드가 굴러간다
      e.preventDefault(); endIntro(); userMovedRef.current = true;
      const v = viewRef.current;
      if (e.ctrlKey || e.metaKey) { const r = el.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? MASTER_ZOOM_STEP : -MASTER_ZOOM_STEP, e.clientX - r.left, e.clientY - r.top); return; }
      apply({ x: v.x - e.deltaX, y: v.y - e.deltaY }, v.z);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [apply, zoomBy]);
  // 포인터: 한 손가락·마우스는 끌기(이동), 두 손가락은 핀치 확대·축소(오프닝 트리와 같은 방식 — 값은 25%p 단계로 스냅).
  const pointersRef = useRef(new Map()), pinchRef = useRef(null);
  const localPt = (e) => { const r = rect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const startPinch = () => {
    const pts = [...pointersRef.current.values()], v = viewRef.current;
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    pinchRef.current = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, zoom: v.z, content: { x: (mid.x - v.x) / v.z, y: (mid.y - v.y) / v.z } };
    dragRef.current = null; movedRef.current = true; userMovedRef.current = true;   // 핀치가 끝나도 그 손가락 떼기가 노드 클릭으로 새지 않게
  };
  const onPointerDown = (e) => {
    if (e.target.closest && e.target.closest(".no-pan")) return;
    endIntro();
    pointersRef.current.set(e.pointerId, localPt(e));
    if (pointersRef.current.size === 2) { for (const id of pointersRef.current.keys()) { try { e.currentTarget.setPointerCapture(id); } catch { } } startPinch(); return; }
    if (pointersRef.current.size > 2) return;
    // 노드 위에서도 끌 수 있게 노드는 no-pan이 아니다. 포인터 캡처는 실제로 끌기가 시작될 때만 건다(누르자마자 걸면 노드 클릭이 캔버스로 넘어가 사라진다).
    dragRef.current = { px: e.clientX, py: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y }; movedRef.current = false;
  };
  const onPointerMove = (e) => {
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, localPt(e));
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()], pr = pinchRef.current;
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const nz = snapMasterZoom(pr.zoom * dist / pr.dist);
      apply({ x: mid.x - pr.content.x * nz, y: mid.y - pr.content.y * nz }, nz);
      return;
    }
    const d = dragRef.current; if (!d) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (!movedRef.current && Math.hypot(dx, dy) < 4) return;
    if (!movedRef.current) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { } }
    movedRef.current = true; userMovedRef.current = true; apply({ x: d.vx + dx * SCHEMATIC_DRAG_MULT, y: d.vy + dy * SCHEMATIC_DRAG_MULT }, viewRef.current.z);
  };
  const onPointerUp = (e) => {
    if (e && e.pointerId != null) pointersRef.current.delete(e.pointerId);
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) pinchRef.current = null;
      // 한 손가락이 남으면 그 손가락으로 이어서 끌 수 있게 기준점을 다시 잡는다.
      if (pointersRef.current.size === 1) { const [pt] = [...pointersRef.current.values()], r = rect(); dragRef.current = { px: pt.x + r.left, py: pt.y + r.top, vx: viewRef.current.x, vy: viewRef.current.y }; movedRef.current = true; }
      return;
    }
    dragRef.current = null;
  };
  // 칩에서 nodeId까지 flightPoints(회로선)를 따라 카메라가 이동한다(길이에 비례해 0.75~1.7초). 끝나면 onDone. 사용자가 화면을 건드리면 endIntro가 중단시킨다.
  const flyTo = useCallback((nodeId, onDone) => {
    const L = layoutRef.current, pts = flightPoints(L, nodeId);
    endIntro();
    if (!pts) { if (onDone) onDone(); return; }
    userMovedRef.current = true;
    setFlying(true);
    const total = polyLength(pts), z = baseZ, dur = Math.min(1700, Math.max(750, total / 3.2)), t0 = performance.now(), line = flightRef.current;
    const prefix = (s2) => { const out = [pts[0]]; let acc = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc + d <= s2) { out.push(pts[i]); acc += d; } else { out.push(polyPointAt(pts, s2)); break; } } return trimPolyStart(out, L.chip.size / 2 + CHIP_CLEAR).map((q) => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" "); };
    const r0 = rect(); apply({ x: r0.width / 2 - pts[0][0] * z, y: r0.height / 2 - pts[0][1] * z }, z);   // 칩이 화면 가운데에 오게 하고 출발
    if (line) { line.style.display = "block"; line.setAttribute("points", ""); }
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), s2 = total * introEase(k), p2 = polyPointAt(pts, s2), r = rect();
      apply({ x: r.width / 2 - p2[0] * z, y: r.height / 2 - p2[1] * z }, z);
      if (line) line.setAttribute("points", prefix(s2));
      if (k < 1) flightRafRef.current = requestAnimationFrame(step);
      else { flightRafRef.current = null; setFlying(false); commit(); if (onDone) onDone(); setTimeout(() => { if (!flightRafRef.current && line) line.style.display = "none"; }, 900); }
    };
    flightRafRef.current = requestAnimationFrame(step);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // 검색 결과를 고르거나(입력이 잠시 멈추면 첫 결과로) 하면 그 위치로 찾아간다 — 오프닝 트리 검색과 같은 연출.
  useEffect(() => {
    if (!focusId) return undefined;
    const n = LAYOUT.byNodeId.get(focusId); if (!n) return undefined;
    const tm = setTimeout(() => { setFocusId(null); flyTo(focusId); }, 260);
    return () => clearTimeout(tm);
  }, [focusId, LAYOUT]); // eslint-disable-line react-hooks/exhaustive-deps
  // 다른 탭(집중 분석의 대회 이름)에서 "이 대회로 찾아가기" 요청이 오면, 시작 연출이 끝난 뒤 그 연도 블록까지 이동하고 회차 화면을 연다.
  const [navTarget] = useState(() => takeMasterNav());
  const navFiredRef = useRef(false);
  useEffect(() => {
    if (!navTarget || navFiredRef.current || introOn) return;
    // (v0.7.5) 통합 검색에서 고른 마스터·대회 — 화면 안 검색 결과를 고를 때와 같이 그 노드로 찾아간다
    if (navTarget.focusId) { if (!LAYOUT.byNodeId.get(navTarget.focusId)) return; navFiredRef.current = true; setFocusId(navTarget.focusId); return; }
    const ed = LAYOUT.byNodeId.get("ed:" + navTarget.tourId + ":" + navTarget.year), hub = LAYOUT.byNodeId.get("tour:" + navTarget.tourId);
    if (!(ed || hub) || (!ed && !idx)) return;   // 연도 블록은 색인(idx)이 올 때 생긴다 — 기다린다
    navFiredRef.current = true;
    flyTo(ed ? ed.id : hub.id, () => { if (ed && hasTournamentData(navTarget.tourId)) { setPick(null); setEdView({ id: navTarget.tourId, year: navTarget.year }); } else if (hub) setPick({ type: "tour", id: navTarget.tourId }); });
  }, [introOn, LAYOUT, idx, navTarget]); // eslint-disable-line react-hooks/exhaustive-deps
  const openEdSeenRef = useRef(openEd);
  // 연도 블록을 펼치면(대회 데이터가 없는 대회의 출전자 상자) 상자가 보이도록 화면을 그 블록 쪽으로 옮긴다 — 예전엔 상자가 화면 밖에 열려 "아무것도 안 뜨는" 것처럼 보였다(BUG-082).
  useEffect(() => {
    if (!openEd) { openEdSeenRef.current = null; return; }
    const en = LAYOUT.nodes.find((n) => n.kind === "edition" && n.open); if (!en) return;
    if (openEdSeenRef.current === openEd) return;   // 탭으로 돌아온 것뿐이면 화면을 옮기지 않는다
    openEdSeenRef.current = openEd;
    endIntro(); userMovedRef.current = true; const r = rect(), z = viewRef.current.z;
    apply({ x: Math.min(r.width * 0.12, 20) - en.x * z, y: Math.min(r.height * 0.18, 90) - en.y * z }, z);
  }, [openEd]);   // eslint-disable-line react-hooks/exhaustive-deps
  const { nodes, edges, width, height, chip, traces } = LAYOUT;
  // 지금 보이는 영역 둘레(여유 포함)에 걸친 노드·선만 그린다 — 전체는 논리적으로 모두 트리에 있고, 화면 밖은 움직여 오면 그려진다.
  const cr = rect(), vv = viewRef.current, mg = Math.max(cr.width, cr.height) / vv.z * CULL_MARGIN * cullK(vv.z);
  const cull = { x0: Math.floor((-vv.x / vv.z - mg) / CULL_Q) * CULL_Q, x1: Math.ceil(((cr.width - vv.x) / vv.z + mg) / CULL_Q) * CULL_Q, y0: Math.floor((-vv.y / vv.z - mg) / CULL_Q) * CULL_Q, y1: Math.ceil(((cr.height - vv.y) / vv.z + mg) / CULL_Q) * CULL_Q };
  cullRef.current = cull;
  const inC = (x, y, w, h) => x + w > cull.x0 && x < cull.x1 && y + h > cull.y0 && y < cull.y1;
  const shown = nodes.filter((n) => inC(n.x, n.y, n.w, n.h));
  const editionToggle = useCallback((n) => { if (hasTournamentData(n.tourId)) { setPick(null); setEdView((v) => (v && v.id === n.tourId && v.year === n.year ? null : { id: n.tourId, year: n.year })); } else { const k = n.tourId + ":" + n.year; setOpenEd((v) => (v === k ? null : k)); } }, []);
  const champEdges = edges.filter((e) => e.kind === "transfer");
  const distC = (x, y) => Math.abs(x - chip.cx) + Math.abs(y - chip.cy);
  const surgeAt = (x, y) => (electric ? distC(x, y) / DEX_ELECTRIC_FLOW_SPEED : 0);
  const litDelay = (x, y) => Math.min(1, distC(x, y) / DEX_SELECT_FLOW_SPEED);
  // 시작 연출(introOn): 칩에서 멀수록 늦게 나타난다. 50% 배율에서 화면에 보이는 범위(introReach) 밖은 연출 없이 그대로 둔다.
  const reach = introOn ? introReach(cr.width, cr.height, baseZ * INTRO_FROM) : 0;
  const introAt = (x, y) => (introOn ? introDelay(Math.hypot(x - chip.cx, y - chip.cy), reach) : null);
  const fxOf = (n) => { if (electric) return { delay: surgeAt(n.x + n.w / 2, n.y + n.h / 2) }; const d = introAt(n.x + n.w / 2, n.y + n.h / 2); return d == null ? null : { delay: d, intro: true }; };
  // (v0.6.6, 사용자 요청) 블록을 누르면 중심 회로 칩에서 그 블록까지 회로선을 따라 금색 점선이 흘러가며 이어진다(오프닝 트리의 선택 경로와 같은 표현). 선택을 풀면 사라진다.
  const trailRef = useRef(null), trailRafRef = useRef(null), trailIdRef = useRef(null);
  const trailId = edView ? "ed:" + edView.id + ":" + edView.year : openEd ? "ed:" + openEd : pick ? (pick.type === "tour" ? "tour:" + pick.id : pick.id) : null;
  useEffect(() => {
    const line = trailRef.current; if (!line) return undefined;
    if (trailRafRef.current) { cancelAnimationFrame(trailRafRef.current); trailRafRef.current = null; }
    const pts = trailId ? flightPoints(LAYOUT, trailId) : null;
    if (!pts) { line.style.display = "none"; trailIdRef.current = trailId; return undefined; }
    const fmt = (arr) => trimPolyStart(arr, chip.size / 2 + CHIP_CLEAR).map((q) => q[0] + "," + q[1]).join(" ");
    line.style.display = "block";
    if (trailIdRef.current === trailId) { line.setAttribute("points", fmt(pts)); return undefined; }   // 같은 블록의 배치만 바뀐 경우(연도 블록을 펼침 등)는 다시 그리지 않는다
    trailIdRef.current = trailId;
    const total = polyLength(pts), t0 = performance.now(), dur = Math.min(900, Math.max(350, total / 4));
    const prefix = (len) => { const out = [pts[0]]; let acc = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc + d <= len) { out.push(pts[i]); acc += d; } else { out.push(polyPointAt(pts, len)); break; } } return out; };
    const step = (now) => { const k = Math.min(1, (now - t0) / dur); line.setAttribute("points", fmt(prefix(total * introEase(k)))); trailRafRef.current = k < 1 ? requestAnimationFrame(step) : null; };
    trailRafRef.current = requestAnimationFrame(step);
    return () => { if (trailRafRef.current) { cancelAnimationFrame(trailRafRef.current); trailRafRef.current = null; } };
  }, [trailId, LAYOUT]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 선택한 노드까지 칩에서 이어지는 회로선 — 챔피언·도전자는 남쪽 선과 타이틀 이동선, 대회는 동쪽 선과 세로선(rail).
  const lit = React.useMemo(() => {
    const keys = new Set(); let railTo = null, wrailTo = null, wrailCol = 0;
    if (!pick) return { keys, railTo, wrailTo, wrailCol };
    const last = CHAMPIONS[CHAMPIONS.length - 1].id;
    const champPath = (cid) => {
      keys.add("N"); if (LAYOUT.lastChamp.kind === "upcoming") keys.add("up");
      const prev = new Map([[cid, null]]), q = [cid];
      while (q.length) { const c = q.shift(); if (c === last) break; for (const e of LAYOUT.edges) if (e.kind === "transfer" && e.from === c && !prev.has(e.to)) { prev.set(e.to, c); q.push(e.to); } }
      for (let c = last; prev.get(c); c = prev.get(c)) keys.add("tr:" + prev.get(c) + ">" + c);
    };
    if (pick.type === "champ") champPath(pick.id);
    else if (pick.type === "sat") { const n = LAYOUT.byNodeId.get(pick.id); if (n) { champPath(n.champId); keys.add("sat:" + n.id); } }
    else if (pick.type === "tour") { const h = LAYOUT.byNodeId.get("tour:" + pick.id); if (h) { keys.add("E"); keys.add("hl:" + h.id); railTo = h.y + h.h / 2; } }
    else if (pick.type === "fide") { const n = LAYOUT.byNodeId.get(pick.id); if (n) { keys.add("S"); keys.add("bus"); keys.add("drop:" + n.list); for (let r = 2; r <= n.rank; r++) keys.add("fc:" + n.list + ":" + r); } }
    else if (pick.type === "dbm") { const n = LAYOUT.byNodeId.get(pick.id); if (n) { keys.add("W"); for (let k = 1; k <= n.col; k++) keys.add("wseg:" + k); keys.add("dl:" + n.index); wrailTo = n.y + n.h / 2; wrailCol = n.col; } }
    return { keys, railTo, wrailTo, wrailCol };
  }, [pick, LAYOUT]);
  const wire = (key, d, mx, my, extra) => <Wire key={key} d={d} lit={lit.keys.has(key)} surge={electric && !lit.keys.has(key)} delay={lit.keys.has(key) ? litDelay(mx, my) : surgeAt(mx, my)} intro={introAt(mx, my)} {...extra} />;
  return (
    <div>
      {/* 대회·마스터 찾기 — 대회 이름·개최지·마스터 이름(챔피언·FIDE·대국 DB 선수, 한국어·영어)으로 검색한다(종류 거르기는 없앴다).
          (v0.6.6, 사용자 요청) 검색창·되돌리기 버튼은 오프닝 트리(dex.jsx searchHeader)와 같은 모양, 결과 드롭다운은 퍼즐 탭 검색(puzzle.jsx searchSuggestions)과 같은 모양(종류 태그 + 이름)이다. 한 줄 고정 높이(패널 높이 계산이 이 줄 아래부터 시작). */}
      <div style={{ display: "flex", alignItems: vertical ? "flex-start" : "center", justifyContent: "space-between", gap: 10, marginBottom: 8, flexWrap: vertical ? "wrap" : "nowrap" }}>
        {tabsSlot}
        <div className="no-pan" style={{ position: "relative", zIndex: 80, flex: "1 1 0", minWidth: 120 }}>   {/* (v0.7.8, 사용자 요청) 검색 바는 오른쪽 여백 없이 줄 전체 */}
          <div style={{ display: "flex", gap: 4 }}>
            <input value={q} onChange={(e) => { setQ(e.target.value); setDropOpen(true); }} onFocus={() => setDropOpen(true)} onBlur={() => setTimeout(() => setDropOpen(false), 150)}
              onKeyDown={(e) => { if (e.key === "Enter") { if (matches && matches.length) pickMatch(dropOpen ? matchIdx : (matchIdx + 1) % matches.length); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); stepMatch(e.key === "ArrowDown" ? 1 : -1); setDropOpen(true); } else if (e.key === "Escape") setDropOpen(false); }}
              placeholder={t("대회, 개최지, 마스터 이름 검색")} aria-label={t("대회, 개최지, 마스터 이름 검색")}
              style={{ flex: 1, minWidth: 0, boxSizing: "border-box", padding: "6px 9px", borderRadius: 9, border: "1px solid #5A4630", background: "rgba(0,0,0,.25)", color: T.ivoryHi, fontSize: 12 }} />
            {/* 오프닝 트리와 같은 자리·같은 모양의 되돌리기 버튼 — 확대·이동으로 흐트러진 화면을 중심 칩이 가운데 오는 처음 화면(기본 배율)으로 되돌린다. */}
            <button onClick={() => { setQ(""); setDropOpen(false); setMatchIdx(0); setFocusId(null); setPick(null); setEdView(null); setOpenEd(null); replayIntro(); }} title={t("화면 가운데로 되돌리기")} aria-label={t("화면 가운데로 되돌리기")} className="press" style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 9, border: "1px solid #5A4630", background: "rgba(0,0,0,.25)", color: T.brassHi, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><RotateCcw size={14} /></button>
          </div>
          {q.trim() && dropOpen && (
            <div style={searchDropStyle}>
              {!matches || matches.length === 0
                ? <div style={{ padding: "8px 10px", fontSize: 11, color: T.inkSoft }}>{t("일치하는 마스터, 대회 없음")}</div>
                : matches.map((it, i) => <SearchResultRow key={it.id} tag={it.tag} tagLabel={it.tag === "tour" ? t("대회") : t("마스터")} flag={it.flag} title={it.title} sub={it.sub} active={i === matchIdx} onClick={() => pickMatch(i)} />)}
            </div>
          )}
        </div>
      </div>
      <div ref={boxRef} className={fsv.boxClass} onScroll={(e) => { e.currentTarget.scrollLeft = 0; e.currentTarget.scrollTop = 0; }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClickCapture={(e) => { if (movedRef.current) { e.stopPropagation(); e.preventDefault(); movedRef.current = false; } }}
        // (v0.8.5, 사용자 요청) 배경의 빈 곳을 누르면 블록 선택(금색 점선·상세 카드)을 푼다 — 시점은 그대로.
        onClick={(e) => { if (e.target !== e.currentTarget && e.target !== canvasRef.current) return; if (pick) setPick(null); if (openEd) setOpenEd(null); }}
        style={{ position: "relative", overflow: "hidden", overscrollBehavior: "contain", height: panelH, borderRadius: 12, border: "1px solid #DCCBA8", touchAction: "none", userSelect: "none", WebkitUserSelect: "none", cursor: dragRef.current ? "grabbing" : "grab",
          background: "repeating-linear-gradient(45deg, rgba(196,154,80,.09) 0, rgba(196,154,80,.09) 1px, transparent 1px, transparent 26px), repeating-linear-gradient(-45deg, rgba(196,154,80,.09) 0, rgba(196,154,80,.09) 1px, transparent 1px, transparent 26px), #FBF5E8" }}>
        <div className="no-pan flex" style={{ position: "absolute", top: 6, right: 6, zIndex: 60, gap: 3, background: "rgba(255,255,255,.9)", borderRadius: 8, border: "1px solid #DCCBA8", padding: 2, opacity: introOn || flying ? 0 : 1, pointerEvents: introOn || flying ? "none" : "auto", transition: "opacity .5s ease" }}>
          <button onClick={() => zoomBy(-MASTER_ZOOM_STEP)} title={t("축소")} style={{ width: 22, height: 22, borderRadius: 6, border: "none", background: "transparent", color: T.inkSoft, fontWeight: 900, cursor: "pointer", fontSize: 14 }}>－</button>
          <button onClick={() => zoomBy(baseZ - viewRef.current.z)} title={t("초기화")} style={{ padding: "0 6px", height: 22, borderRadius: 6, border: "none", background: "transparent", color: T.inkSoft, fontWeight: 800, cursor: "pointer", fontSize: 9.5, fontFamily: SITE_FONT }}>{masterZoomLabel(view.z)}</button>
          <button onClick={() => zoomBy(MASTER_ZOOM_STEP)} title={t("확대")} style={{ width: 22, height: 22, borderRadius: 6, border: "none", background: "transparent", color: T.inkSoft, fontWeight: 900, cursor: "pointer", fontSize: 14 }}>＋</button>
        </div>
        <SchematicFsButton fs={fsv.fs} onToggle={fsv.toggle} hidden={introOn || flying} />
        <div ref={canvasRef} style={{ position: "absolute", left: 0, top: 0, width, height, transform: "translate(" + viewRef.current.x + "px," + viewRef.current.y + "px) scale(" + viewRef.current.z + ")", transformOrigin: "0 0" }}>
          <style>{".mt-card{transition:transform .12s ease, box-shadow .12s ease}.mt-card:hover{transform:translateY(-2px)}"}</style>
          <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
            {/* (v0.9.1, 사용자 지정) 검색 중에는 선도 맞지 않는 블록처럼 흐리게 한다. 고른 블록까지의 빛나는 길은 그대로 */}
            <g opacity={dimOn ? DIM : 1}>
            {/* 중심 칩에서 뻗는 동서남북 회로선 — 남: 역대 세계 챔피언, 동: 주요 대회(세로선 꼭대기까지), 북·서: 아직 비어 있는 단자 */}
            {traces.map((tr) => { const a0 = tr.pts[0], a1 = tr.pts[tr.pts.length - 1]; return wire(tr.dir, "M" + trimPolyStart(tr.pts, CHIP_CLEAR).map((q) => q[0] + " " + q[1]).join(" L"), (a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2, { opacity: 0.5 }); })}
            {LAYOUT.wrails && LAYOUT.wrails.filter((w) => inC(w.x - 1, w.y1, 2, w.y2 - w.y1)).map((w) => wire("wrail:" + w.col, "M" + w.x + " " + w.y1 + " V" + w.y2, w.x, chip.cy, { opacity: 0.9 }))}
            {edges.filter((e) => e.kind === "wseg" && inC(e.x2, chip.cy - 1, e.x1 - e.x2, 2)).map((e) => wire("wseg:" + e.col, "M" + e.x1 + " " + chip.cy + " H" + e.x2, (e.x1 + e.x2) / 2, chip.cy, { opacity: 0.9 }))}
            {LAYOUT.wrails && lit.wrailTo != null && <Wire key="wrailLit" d={"M" + LAYOUT.wrails[lit.wrailCol].x + " " + chip.cy + " V" + lit.wrailTo} lit delay={litDelay(LAYOUT.wrails[lit.wrailCol].x, lit.wrailTo)} />}
            {edges.filter((e) => e.kind === "dlink" && inC(e.a.x, e.a.y, e.a.w + 160, e.a.h)).map((e) => wire("dl:" + e.a.index, "M" + e.wx + " " + (e.a.y + e.a.h / 2) + " H" + (e.a.x + e.a.w), (e.wx + e.a.x + e.a.w) / 2, e.a.y + e.a.h / 2))}
            {LAYOUT.south && wire("bus", "M" + LAYOUT.south.bus.x1 + " " + LAYOUT.south.jy + " H" + LAYOUT.south.bus.x2, chip.cx, LAYOUT.south.jy, { opacity: 0.9 })}
            {LAYOUT.south && LAYOUT.south.cols.map((c) => wire("drop:" + c.key, "M" + c.drop.x + " " + c.drop.y1 + " V" + c.drop.y2, c.drop.x, (c.drop.y1 + c.drop.y2) / 2))}
            {edges.filter((e) => e.kind === "fchain" && inC(e.a.x, e.a.y, e.a.w, e.b.y + e.b.h - e.a.y)).map((e) => wire("fc:" + e.list + ":" + e.rank, "M" + (e.a.x + e.a.w / 2) + " " + (e.a.y + e.a.h) + " V" + e.b.y, e.a.x + e.a.w / 2, e.b.y))}
            {edges.filter((e) => e.kind === "sat" && inC(Math.min(e.a.x, e.b.x), Math.min(e.a.y, e.b.y), Math.abs(e.a.x - e.b.x) + e.a.w, Math.abs(e.a.y - e.b.y) + e.a.h)).map((e) => {
              const a = e.a, b = e.b, ay = a.y + a.h / 2, by = b.y + b.h / 2;
              const ax = e.side === "L" ? a.x : a.x + a.w, bx = e.side === "L" ? b.x + b.w : b.x;
              return wire("sat:" + b.id, elbowH(ax, ay, bx, by), (ax + bx) / 2, (ay + by) / 2);
            })}
            {LAYOUT.rail && wire("rail", "M" + LAYOUT.rail.x + " " + LAYOUT.rail.y1 + " V" + LAYOUT.rail.y2, LAYOUT.rail.x, (LAYOUT.rail.y1 + LAYOUT.rail.y2) / 2, { opacity: 0.9 })}
            {LAYOUT.rail && lit.railTo != null && <Wire key="railLit" d={"M" + LAYOUT.rail.x + " " + LAYOUT.rail.mid + " V" + lit.railTo} lit delay={litDelay(LAYOUT.rail.x, lit.railTo)} />}
            {LAYOUT.rail && nodes.filter((n) => n.kind === "tour" && inC(LAYOUT.rail.x, n.y, n.x - LAYOUT.rail.x + n.w, n.h)).map((n) => wire("hl:" + n.id, "M" + LAYOUT.rail.x + " " + (n.y + n.h / 2) + " H" + n.x, (LAYOUT.rail.x + n.x) / 2, n.y + n.h / 2))}
            {edges.filter((e) => e.kind === "drop").map((e) => { const en = LAYOUT.byNodeId.get(e.enId); return wire("drop:" + e.enId, "M" + (en.x + en.w / 2) + " " + (en.y + en.h) + " V" + e.panel.y, en.x + en.w / 2, e.panel.y, { stroke: TOUR_COLOR[e.tour.type] }); })}
            {edges.filter((e) => e.kind === "row" && inC(e.x1, e.y - 2, e.x2 - e.x1, 4)).map((e) => wire("row:" + e.tour.id, "M" + e.x1 + " " + e.y + " H" + e.x2, (e.x1 + e.x2) / 2, e.y, { stroke: TOUR_COLOR[e.tour.type], opacity: 0.6 }))}
            {edges.filter((e) => e.kind === "upcoming").map((e) => wire("up", elbowV(e.a.x + e.a.w / 2, e.a.y + e.a.h, e.b.x + e.b.w / 2, e.b.y), e.a.x + e.a.w / 2, e.b.y, { dash: "5 5" }))}
            {champEdges.map((e) => {
              const x1 = e.a.x + e.a.w / 2, y1 = e.a.y + e.a.h, x2 = e.b.x + e.b.w / 2, y2 = e.b.y;
              return wire("tr:" + e.from + ">" + e.to, elbowV(x1, y1, x2, y2), (x1 + x2) / 2, (y1 + y2) / 2, e.t.loser ? { stroke: "#C9B58C", dash: "6 6" } : null);
            })}
            </g>
            <polyline ref={trailRef} points="" fill="none" stroke={SCHEMATIC_SELECT_GOLD} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="7 5" className="dex-current-line" style={{ display: "none", pointerEvents: "none", filter: "drop-shadow(0 0 4px " + SCHEMATIC_SELECT_GLOW + ")" }} />
            <polyline ref={flightRef} points="" fill="none" stroke={SCHEMATIC_ELECTRIC} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="9 6" className="dex-current-line" style={{ display: "none", filter: "drop-shadow(0 0 5px " + SCHEMATIC_SELECT_GLOW + ")" }} />
          </svg>
          {/* 흐려진 블록은 반투명이라 뒤의 선이 비친다. 블록마다 바탕색 판을 깔아 가린다 */}
          {dimOn && shown.filter(isDim).map((n) => <div key={"dimbg-" + n.id} aria-hidden="true" style={{ position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, borderRadius: n.kind === "sat" ? 8 : 14, background: "#FBF5E8", pointerEvents: "none" }} />)}
          {champEdges.filter((e) => !e.t.loser && (e.t.score || e.t.kind !== "match")).map((e, i) => {
            const p = transferPath(e.a, e.b), pd = introAt(p.lx, p.ly);
            return <span key={"l" + i} className={pd == null ? undefined : "dex-intro-fade"} style={{ ...(pd == null ? null : { animationDelay: pd + "s" }), position: "absolute", left: p.lx, top: p.ly, transform: "translate(-50%,-50%)", fontSize: 10.5, fontWeight: 800, fontFamily: SITE_FONT, whiteSpace: "nowrap", padding: "2px 8px", borderRadius: 999, background: "#fff", border: "1px solid " + (dimOn ? "#EFE5D0" : "#DCCBA8"), color: dimOn ? "#B9AB96" : T.ink, boxShadow: dimOn ? "none" : "0 1px 3px rgba(60,40,20,.15)" }}>{edgeLabel(e.t)}</span>;
          })}
          {LAYOUT.labels.map((l) => { const ld = introAt(l.x + l.w / 2, l.y + l.h / 2), lc = ld == null ? undefined : "dex-intro-fade", lx = ld == null ? null : { animationDelay: ld + "s" }; return (l.plaque ? (
            /* FIDE 랭킹 갈래 머리판 — 챔피언 명판처럼 어두운 바탕에 금테·금색 글자 */
            <div key={"label-" + l.key} className={lc} style={{ ...lx, position: "absolute", left: l.x, top: l.y, width: l.w, height: l.h, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, zIndex: 3, pointerEvents: "none", borderRadius: 14, border: "1.5px solid #6E4E18",
              background: "linear-gradient(135deg,#F7E3A1 0%,#E2B652 28%,#B98A34 52%,#E9C970 74%,#9C7228 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.7), 0 4px 10px rgba(60,40,10,.38)" }}>
              <span aria-hidden="true" style={{ position: "absolute", inset: 4, borderRadius: 10, background: "linear-gradient(180deg,#3A2414,#1D1108)", boxShadow: "inset 0 0 0 1px rgba(236,203,134,.55)" }} />
              <span style={{ position: "relative", fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 17, letterSpacing: .6, color: "#FFF3D3", textShadow: "0 1px 0 #000, 0 0 8px rgba(236,203,134,.35)", whiteSpace: "nowrap", textAlign: "center", lineHeight: 1.15 }}>{LABEL_TEXT()[l.key]}<span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 10, fontWeight: 700, letterSpacing: 0, color: "#ECCB86" }}>{t("{0} 기준", fideMonth())}</span></span>
            </div>
          ) : (
            <div key={"label-" + l.key} className={lc} style={{ ...lx, position: "absolute", left: l.x, top: l.y, width: l.w, height: l.h, display: "flex", alignItems: "center", justifyContent: l.align === "left" ? "flex-start" : "center", pointerEvents: "none", zIndex: 3 }}>
              <FacetSpark size={15} style={{ marginRight: 6 }} /><span style={{ fontFamily: FONT_SERIF, fontStyle: "italic", fontWeight: 700, fontSize: 20, letterSpacing: .3, whiteSpace: "nowrap", backgroundImage: "linear-gradient(180deg,#F3DFAE,#C49A50 55%,#8A6C2F)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 1px 1px rgba(0,0,0,.35))" }}>
                {LABEL_TEXT()[l.key]}
              </span><FacetSpark size={15} style={{ marginLeft: 6 }} />
            </div>
          )); })}
          {LAYOUT.panels.map((p) => <BracketPanel key={p.id} p={p} />)}
          <IntroDirArrows cx={chip.cx} cy={chip.cy} gap={chip.size / 2 + 40} show={arrowsOn} onGo={goIntroDir}
            dirs={traces.map((tr) => ({ dir: tr.dir, label: t("{0} 쪽으로 이동", LABEL_TEXT()[{ N: "champs", E: "tours", S: "rank", W: "db" }[tr.dir]]) }))} />
          {/* 중심 회로 칩 — 오프닝 트리와 같은 칩(네 변 핀 + CPU 아이콘). 누르면 회로 전체에 전류가 흐른다. */}
          <div className={"no-pan" + (electric ? " dex-chip-surge" : introOn ? " dex-intro-node" : "")} onPointerDown={(e) => e.stopPropagation()} onClick={triggerElectric} title={t("회로에 전류 흘리기")} style={{ position: "absolute", left: chip.cx - chip.size / 2, top: chip.cy - chip.size / 2, width: chip.size, height: chip.size, cursor: "pointer", zIndex: 2 }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: 14, background: "linear-gradient(155deg,#3A2516,#1E130B)", border: "1.5px solid " + T.brass, boxShadow: "0 0 0 3px rgba(196,154,80,.16), 0 6px 16px -6px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.08)" }} />
            {[0, 1, 2].map((i) => (
              <React.Fragment key={i}>
                <div style={{ position: "absolute", left: 11 + i * 15, top: -4, width: 6, height: 4, background: T.brass, borderRadius: 1, opacity: 0.75 }} />
                <div style={{ position: "absolute", left: 11 + i * 15, bottom: -4, width: 6, height: 4, background: T.brass, borderRadius: 1, opacity: 0.75 }} />
                <div style={{ position: "absolute", top: 11 + i * 15, left: -4, width: 4, height: 6, background: T.brass, borderRadius: 1, opacity: 0.75 }} />
                <div style={{ position: "absolute", top: 11 + i * 15, right: -4, width: 4, height: 6, background: T.brass, borderRadius: 1, opacity: 0.75 }} />
              </React.Fragment>
            ))}
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: T.brassHi }}>
              <Cpu size={26} strokeWidth={1.6} />
            </div>
          </div>
          {shown.map((n) => n.kind === "champ" ? <ChampNode key={n.id} n={n} onPick={setPick} picked={pick && pick.id === n.id} fx={fxOf(n)} dim={isDim(n)} />
            : n.kind === "tour" ? <TourNode key={n.id} n={n} onPick={setPick} picked={pick && pick.id === n.tour.id} fx={fxOf(n)} dim={isDim(n)} />
            : n.kind === "fide" ? <FideNode key={n.id} n={n} onPick={setPick} picked={pick && pick.id === n.id} fx={fxOf(n)} dim={isDim(n)} />
            : n.kind === "dbm" ? <DbMasterNode key={n.id} n={n} onPick={setPick} picked={pick && pick.id === n.id} fx={fxOf(n)} dim={isDim(n)} />
            : n.kind === "player" ? <PlayerNode key={n.id} n={n} />
            : n.kind === "edition" ? <EditionNode key={n.id} n={n} fx={fxOf(n)} dim={isDim(n)} active={!!edView && edView.id === n.tourId && edView.year === n.year}
              onToggle={editionToggle} />
            : n.kind === "sat" ? <SatNode key={n.id} n={n} onPick={setPick} picked={pick && pick.id === n.id} fx={fxOf(n)} dim={isDim(n)} /> : <UpcomingNode key={n.id} n={n} />)}
        </div>
        {pick && !edView && (pick.type !== "tour" || tours().some((x) => x.id === pick.id)) && <DetailCard boxRef={boxRef} pick={pick} onClose={() => setPick(null)} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} onOpenTour={openTour} />}
        {edView && (() => {
          const tr = tours().find((x) => x.id === edView.id), info = idx && idx.byId[edView.id];
          const years = info ? info.editions.map((e) => e[0]).filter((y) => y > 0) : [edView.year];
          return tr ? <EditionView boxRef={boxRef} key={tr.id} tour={tr} year={edView.year} years={years.includes(edView.year) ? years : [...years, edView.year].sort((a, b) => a - b)} onYear={(y) => setEdView({ id: tr.id, year: y })} onClose={() => setEdView(null)} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} /> : null;
        })()}
        {matches && matches.length === 0 && <div style={{ position: "absolute", left: 0, right: 0, top: "42%", textAlign: "center", fontSize: 13, fontWeight: 700, color: T.inkSoft, pointerEvents: "none", fontFamily: SITE_FONT }}>{t("조건에 맞는 결과 없음")}</div>}
      </div>
    </div>
  );
}
