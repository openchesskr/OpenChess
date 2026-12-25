// (v0.7.4) 성장 분석 — 프로필 헤더(/user 상단 정보) + 리뷰 5판 게이트 + 마스터 스타일.
// 약점 지도·복습 카드·오프닝 실수·실수 요약은 "리뷰하는 대로 약점을 분석하고 성장 가능성을 찾는다"는 방향으로 처음부터 다시 설계하려고 모두 삭제했다(전용 라이브러리 3개 포함).
// 마스터 스타일 로직은 lib/masterStyle.js(순수 함수, scripts/check-growth.mjs가 검사).
import { memo, useState, useEffect, useMemo, useRef, Fragment, createContext, useContext } from "react";
import { motion } from "framer-motion";
import { OC_EASE } from "../components/motionKit.jsx";
import { isLite } from "../lib/perfMode.js";
import { Search } from "../components/ocIcons.jsx";
import { AnalysisScanner, SHOWCASE_MS, useShowcaseReplay, GrowthFxStyle, Reveal, StatPop, CountDec, CountUpFrom0, ReportStrip } from "./growthMotion.jsx";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { OnlineDot, Board, MOVE_FX_MS, useNarrow, fmtFull, ENGINE_PROFILES, isConstrainedDevice } from "./common.jsx";
import { QUICK_REVIEW_ENGINE } from "../lib/prefs.js";
import { explainMistake, explainAltMove } from "../lib/mistakeWhy.js";
import { GROWTH_RECENT_GAMES, RECENT_PERF_MIN_GAMES, recordOf } from "../lib/recentGames.js";   // (v0.7.9) 퍼포먼스 계산 모듈(recentPerformance.js)은 useRecentPerformanceModule이 따로 받는다
import { ensureReview, cachedReviewOf, reviewKeyOf } from "./autoReview.js";
import { analyzeGame, buildGrowth, classifyPending, loadCauseCache, saveCauseCache, betterMoves, phaseLabel, causeLabel, causeAdvice, causeWhat, causeFix, splitSteps, pieceLabel, actionLabel, PHASES, MIN_PHASE_GAMES, MIN_TYPE_MOVES } from "../lib/growthAnalysis.js";
import { boardFromSans, moveNumber, sanSrc, applySan } from "../lib/chessRules.js";
import { BestMoveJumpButton } from "../components/uiPrimitives.jsx";
import { badgeIcon, QLABEL } from "../components/badges.jsx";
import { gmPhotoRingStyle, tierFromXp } from "../lib/tierSystem.js";
import { SB_ON, sbSelect } from "../lib/supabaseClient.js";
import UgcText from "../components/UgcText.jsx";
import { styleFeatures, retreatStats, RETREAT_GAMES_APP, matchMasters, MIN_STYLE_GAMES, CRITERIA_GROUPS, criterionLabel, criterionGroupLabel, formatCriterion, formatDiff, compareCriteria, levelLabel } from "../lib/masterStyle.js";
import { masterName, masterFlag } from "../data/masterNames.js";
import { MasterNameLink } from "../components/masterLink.jsx";   // (v0.7.6) 마스터 이름 → /master 페이지
import { masterInfoLine } from "../lib/masterSearchInfo.js";
import { rankMasterMatches } from "../lib/masterNameSearch.js";
import { SearchResultRow, searchDropStyle } from "../components/searchResultRow.jsx";
import { t, WORD_BREAK } from "../lib/i18n.js";

// 학습 탭의 다른 카드와 같은 종이 카드 톤.
// (v0.7.4, 사용자 요청) 성장 분석의 모든 구획은 프로필의 크림색 블록 안에 들어간다 — 구획마다 따로 카드를 두지 않고 얇은 선으로 나눈다.
const card = { padding: "14px 16px", borderTop: "1px solid #E4D5B6" };
const sub = { fontSize: 11.5, color: T.inkSoft, lineHeight: 1.55 };
// 테마 묶음 안에서는 구획이 자체 테두리·머리말 없이(bare) 들어가고, 머리말은 ThemeSection이 한 번만 그린다.
const wrap = (bare) => (bare ? { padding: "2px 16px 14px" } : card);
const h3 = { fontSize: 14, fontWeight: 800, color: T.ink, margin: 0, letterSpacing: "-.01em" };
const critHead = { fontSize: 11, fontWeight: 800, color: T.inkSoft, paddingBottom: 2, paddingLeft: 12 };
const critCell = { borderTop: "1px solid rgba(0,0,0,.06)", padding: "6px 0" };
const critNum = { textAlign: "right", paddingLeft: 12, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const LEVEL_COLOR = { same: "#3F7A3A", close: "#7FA04A", far: "#D9822B", veryFar: "#C8453B", na: "#9A8B72" };

/* ── 공용: 구획 머리말 ── */
function SectionHead({ Icon, title, right }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
      <span style={{ width: 30, height: 30, borderRadius: 10, background: "rgba(196,154,80,.22)", color: "#8A6C2F", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={16} /></span>
      <h3 style={{ ...h3, flex: 1, minWidth: 0 }}>{title}</h3>
      {right}
    </div>
  );
}

/* ── 테마 묶음 (v0.7.4, 사용자 요청: 중구난방 나열 → 합칠 수 있는 건 한 테마로, 정보를 체계적으로 구분) ──
   성장 분석은 네 테마로 나뉜다: ① 성장 요약(평균·변화·곡선) ② 약점 진단(구간·원인·유형 탭 + 지금 고칠 한 가지) ③ 실수 기록 ④ 마스터 스타일. 각 테마는 번호·제목·한 줄 설명 머리말 하나만 갖는다. */
function ThemeSection({ id, no, title, right, children }) {
  // (v0.7.5, 사용자 요청) 테마마다 화면에 들어올 때 한 번 떠오르고(Reveal), 번호 표지는 계속 은은하게 빛난다(ab-textglow).
  // (v0.8.4, 사용자 요청: 가독성, 부가 설명 줄이기) 번호·제목을 한 줄로, 제목 아래 한 줄 설명은 없앴다.
  return (
    <div id={id} style={{ borderTop: "1px solid #E4D5B6", padding: "16px 0 4px", scrollMarginTop: 8 }}>
      <Reveal>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 16px 12px" }}>
        <span className="ab-textglow" style={{ flexShrink: 0, minWidth: 26, padding: "2px 0", borderRadius: 7, textAlign: "center", background: T.ebony2, fontSize: 10.5, fontWeight: 900, color: T.brassHi, fontFamily: SITE_FONT, fontVariantNumeric: "tabular-nums", animationDelay: (no * 0.7) + "s" }}>{"0" + no}</span>
        <h3 style={{ ...h3, fontSize: 17, flex: 1, minWidth: 0 }}>{title}</h3>
        {right}
      </div>
      </Reveal>
      <Reveal delay={0.12}>{children}</Reveal>
    </div>
  );
}
/* 테마로 바로 이동하는 칩 줄 — 성장 분석이 길어서 어디에 무엇이 있는지 먼저 보여 준다. */
function SectionNav({ items }) {
  const go = (id) => { try { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: isLite() ? "auto" : "smooth", block: "start" }); } catch { /* ignore */ } };
  return (
    <div role="navigation" style={{ display: "flex", gap: 6, overflowX: "auto", padding: "0 16px 12px", scrollbarWidth: "none" }}>
      {items.map(([id, label], i) => (
        <motion.button key={id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.2 + i * 0.08, ease: OC_EASE }} className="press" onClick={() => go(id)} style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0, padding: "6px 12px", borderRadius: 999, border: "1px solid #DCCBA8", background: "rgba(255,255,255,.45)", cursor: "pointer", fontFamily: SITE_FONT, fontSize: 12, fontWeight: 800, color: T.ink, whiteSpace: "nowrap" }}>
          <span style={{ fontSize: 10, fontWeight: 900, color: "#A8842F", fontFamily: SITE_FONT }}>{"0" + (i + 1)}</span>{label}
        </motion.button>
      ))}
    </div>
  );
}
/* 약점 진단 — 구간별·원인별·유형별을 한 카드의 탭으로 합친다(같은 질문 "어디서 잃나"의 세 가지 단면). */
function DiagnosisTabs({ g }) {
  const tabs = [["phase", t("구간별"), g.phases.length > 0], ["cause", t("원인별"), g.causes.length > 0], ["type", t("유형별"), g.moveTypes.length > 0]].filter((x) => x[2]);
  const [tab, setTab] = useState("phase");
  if (!tabs.length) return null;
  const cur = tabs.some((x) => x[0] === tab) ? tab : tabs[0][0];
  return (
    <div>
      <div role="tablist" style={{ display: "flex", gap: 4, padding: "3px", margin: "0 16px 10px", borderRadius: 12, background: "rgba(90,58,34,.08)" }}>
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={cur === k} className="press" onClick={() => setTab(k)} style={{ flex: 1, padding: "7px 6px", borderRadius: 9, border: "none", cursor: "pointer", fontFamily: SITE_FONT, fontSize: 12.5, fontWeight: 900, color: cur === k ? T.ink : T.inkSoft, background: cur === k ? "#FBF4E4" : "transparent", boxShadow: cur === k ? "0 1px 4px rgba(0,0,0,.18)" : "none" }}>{label}</button>
        ))}
      </div>
      {cur === "phase" && <PhaseCard g={g} bare />}
      {cur === "cause" && <CauseCard g={g} bare />}
      {cur === "type" && <TypeCard g={g} bare />}
    </div>
  );
}

/* ── 마스터 스타일 (v0.7.4) ──
   가장 닮은 마스터를 히어로 카드(일치도 링)로 크게 보여 주고, 후보 3명은 한 줄 탭, 기준 전체의 일치 여부는 "지문 띠"(기준 하나당 칸 하나, 색=판정)로 한눈에, 세부 비교는 묶음별로 접어 연다.
   비교할 마스터는 이름으로 직접 검색해 고를 수도 있다(검색창은 퍼즐 탭 "오프닝 · 생성자로 검색"과 같은 디자인).
   최고 레이팅 표기는 모든 언어에서 "Peak 2xxx"로 통일한다(번역하지 않는 고정 표기). */
const peakText = (elo) => (elo ? "Peak " + elo : "");
function SimRing({ pct, size = 66 }) {
  const r = (size - 8) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={"0 0 " + size + " " + size} aria-hidden style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="6" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={T.brassHi} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct / 100)))} transform={"rotate(-90 " + size / 2 + " " + size / 2 + ")"} style={{ transition: "stroke-dashoffset .6s ease" }} />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fill={T.ivoryHi} style={{ fontSize: size * 0.27, fontWeight: 900, fontFamily: SITE_FONT }}>{pct}%</text>
    </svg>
  );
}
function MasterStyle({ games, bare }) {
  const [data, setData] = useState(null);
  const [pickedName, setPickedName] = useState(null);   // 사용자가 고른 마스터(null이면 가장 닮은 마스터)
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(false);
  const narrow = useNarrow(520);   // (v0.8.4, 사용자 요청: 휴대폰 2페이지 레이아웃 왜곡) 좁은 화면 전용 배치
  useEffect(() => { let on = true; import("../data/masterStyles.json").then((m) => { if (on) setData(m.default || m); }); return () => { on = false; }; }, []);
  const styleGames = useMemo(() => (games || []).slice(0, 200).map((g) => ({ moves: g.moves, color: g.color, result: g.result })), [games]);
  const feat0 = useMemo(() => styleFeatures(styleGames), [styleGames]);
  // 후퇴 수 비율은 chess.js로 수순을 재생해야 해서(수당 약 90µs) 첫 화면을 먼저 그린 뒤 이어서 계산해 채운다.
  const [retreat, setRetreat] = useState(null);
  useEffect(() => {
    setRetreat(null);
    if (!styleGames.length) return undefined;
    const id = setTimeout(() => setRetreat(retreatStats(styleGames, RETREAT_GAMES_APP)), 60);
    return () => clearTimeout(id);
  }, [styleGames]);
  const feat = useMemo(() => { if (!retreat) return feat0; const vec = feat0.vec.slice(), den = feat0.den.slice(); vec[13] = retreat.rate; den[13] = retreat.den; return { ...feat0, vec, den }; }, [feat0, retreat]);
  const m = useMemo(() => (data ? matchMasters(feat, data, data.masters.length) : null), [feat, data]);
  const top3 = m && m.ok ? m.list.slice(0, 3) : [];
  const picked = m && m.ok ? (m.list.find((x) => x.name === pickedName) || m.list[0]) : null;
  const row = picked ? data.masters.find((r) => r[0] === picked.name) : null;
  const rows = useMemo(() => (row ? compareCriteria(m.u, row[3]) : []), [row, m]);
  const byKey = useMemo(() => Object.fromEntries(rows.map((r) => [r.key, r])), [rows]);
  // 검색: 영문 이름에서 "맨 앞 일치 → 단어 앞 일치 → 포함 일치" 순서(도감·퍼즐 검색과 같은 규칙, src/lib/masterNameSearch.js). 개수 제한 없음(드롭다운 스크롤).
  const suggestions = useMemo(() => {
    if (!query.trim() || !m || !m.ok) return [];
    return rankMasterMatches(m.list, query, (x) => masterName(x.name, "en"), (x) => x.name, (x) => x.elo);
  }, [query, m]);
  const choose = (x) => { setPickedName(x.name); setQuery(""); setFocus(false); try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch { /* ignore */ } };
  if (!data) return <div style={wrap(bare)}><p style={{ ...sub, margin: 0 }}>{t("불러오는 중…")}</p></div>;
  if (!m.ok) return (
    <div style={wrap(bare)}>
      <p style={{ ...sub, margin: 0 }}>{t("chess.com 대국이 {0}판 이상 연동되면 나와 닮은 마스터를 알려 줌 (지금 {1}판)", MIN_STYLE_GAMES, m.n)}</p>
    </div>
  );
  const similarN = rows.filter((r) => r.level === "same" || r.level === "close").length, comparable = rows.filter((r) => r.level !== "na").length;
  // (v0.7.4, 사용자 요청) 막대 그래프 레이아웃 — 백 첫 수(1.e4·1.d4·기타)와 흑 응수 레퍼토리는 비율을 채운 누적 막대 바로 아래에 같은 마스터의 막대를 붙여 견주고,
  // 미들게임·엔드게임 성향은 한 줄에 "나 / 마스터" 막대 한 쌍. 판정(거의 같음~많이 다름)은 줄 끝의 색 점(툴팁에 판정·차이)과 하단 범례.
  const lastName = masterName(picked.name, "en").split(" ").slice(-1)[0];
  const phaseRows = CRITERIA_GROUPS.map((gr) => ({ id: gr.id, ks: gr.keys.filter((k) => byKey[k]) })).filter((x) => x.ks.length);
  const simOf = (ks) => ks.filter((k) => byKey[k].level === "same" || byKey[k].level === "close").length;
  const levelsOf = (ks) => ks.map((k) => byKey[k]).filter((r) => r && r.level !== "na");
  const worstLevel = (ks) => { const ls = levelsOf(ks); if (!ls.length) return "na"; return ["veryFar", "far", "close", "same"].find((lv) => ls.some((r) => r.level === lv)); };
  const levelTip = (ks) => levelLabel(worstLevel(ks));
  const dot = (lv, size = 9) => <span aria-hidden style={{ display: "inline-block", width: size, height: size, borderRadius: "50%", background: LEVEL_COLOR[lv], flexShrink: 0 }} />;
  const val = (k, who) => (byKey[k] ? byKey[k][who] : null);
  const ONE = t("기타"), STACK_COLORS = [T.brass, T.boardDark, "#9A8B72"];   // (v0.8.5, 사용자 요청) 파란색 대신 사이트 갈색(보드 어두운 칸)
  const stack = (title, segs, ks, { other = true } = {}) => {
    // segs: [[이름, 키 또는 (who) => 값]…] — other(기본 true)면 마지막에 "기타"(1 − 합)를 붙인다. 합이 정확히 1인 구성(킹사이드+퀸사이드)은 other: false.
    const rowOf = (who) => {
      const vs = segs.map(([, k]) => (typeof k === "function" ? k(who) : val(k, who))), ok = vs.every((v) => v != null), sum = vs.reduce((a, v) => a + (v || 0), 0);
      return ok ? (other ? [...vs, Math.max(0, 1 - sum)] : vs) : null;
    };
    const names = other ? [...segs.map(([nm]) => nm), ONE] : segs.map(([nm]) => nm);
    return (
      <div style={{ padding: "5px 0 6px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 3 }}>
          <span style={{ fontSize: 11.5, fontWeight: 800, color: T.ink }}>{title}</span>
          <span style={{ display: "inline-flex", gap: 8, flexWrap: "wrap", fontSize: 10.5, fontWeight: 700, color: T.inkSoft }}>
            {names.map((nm, i) => <span key={nm + i} style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><span aria-hidden style={{ width: 8, height: 8, borderRadius: 2, background: STACK_COLORS[i] }} />{nm}</span>)}
          </span>
          <span style={{ marginLeft: "auto" }} title={levelTip(ks)}>{dot(worstLevel(ks), 10)}</span>
        </div>
        {[["mine", t("나"), true], ["theirs", lastName, false]].map(([who, who_label, me]) => {
          const r = rowOf(who);
          return (
            <div key={who} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: me ? 0 : 2 }}>
              <span style={{ width: 52, flexShrink: 0, fontSize: 10.5, fontWeight: 800, color: me ? T.ink : T.inkSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={who_label}>{who_label}</span>
              <div style={{ flex: 1, minWidth: 0, height: 16, borderRadius: 5, overflow: "hidden", display: "flex", background: "rgba(0,0,0,.07)", opacity: me ? 1 : 0.85 }}>
                {r ? r.map((v, i) => v > 0.0005 && (
                  <div key={i} title={names[i] + " " + Math.round(v * 100) + "%"} style={{ flex: v, minWidth: 2, background: STACK_COLORS[i], display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 900, color: i === 0 ? "#241509" : "#fff", whiteSpace: "nowrap", overflow: "hidden" }}>{v >= 0.12 ? Math.round(v * 100) + "%" : ""}</div>
                )) : <span style={{ fontSize: 10.5, color: T.inkSoft, margin: "auto" }}>–</span>}
              </div>
            </div>
          );
        })}
      </div>
    );
  };
  // 한 기준 = 한 줄: 왼쪽 이름, 가운데 "나 / 마스터" 막대 한 쌍(그 줄 안에서 큰 값 기준 길이), 오른쪽 판정 점
  const pair = (k) => {
    const a = val(k, "mine"), b = val(k, "theirs"), top = Math.max(a || 0, b || 0, 0.001) * 1.25;
    const bar = (v, color, who_label) => (
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ flex: 1, minWidth: 0, height: 7, borderRadius: 4, background: "rgba(0,0,0,.08)", overflow: "hidden" }} title={who_label}>{v != null && <div style={{ width: Math.max(2, (v / top) * 100) + "%", height: "100%", background: color, borderRadius: 4, transition: "width .5s ease" }} />}</div>
        <span style={{ width: 54, flexShrink: 0, textAlign: "right", fontSize: 10.5, fontWeight: 800, color: color === T.brass ? T.ink : T.inkSoft, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{formatCriterion(k, v)}</span>
      </div>
    );
    return (
      <div key={k} style={narrow ? { display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", columnGap: 10, rowGap: 4, alignItems: "center", padding: "7px 0", borderTop: "1px solid rgba(0,0,0,.06)" } : { display: "flex", alignItems: "center", gap: 10, padding: "5px 0", borderTop: "1px solid rgba(0,0,0,.06)" }}>
        {/* 좁은 화면: 기준 이름 한 줄(끝에 일치 점) → 아래 줄에 막대 두 개를 전체 폭으로. 예전엔 이름이 40% 칸에서 두 줄로 꺾이고 막대가 짧아졌다. */}
        <span style={narrow ? { minWidth: 0, fontSize: 11.5, fontWeight: 700, color: T.ink, lineHeight: 1.3, wordBreak: WORD_BREAK } : { flex: "0 0 40%", minWidth: 0, fontSize: 11.5, fontWeight: 700, color: T.ink, lineHeight: 1.3, wordBreak: WORD_BREAK }} title={criterionLabel(k)}>{criterionLabel(k)}</span>
        {narrow && <span title={levelLabel(byKey[k].level) + (byKey[k].diff != null ? ", " + formatDiff(k, byKey[k].diff) : "")} style={{ justifySelf: "end" }}>{dot(byKey[k].level, 10)}</span>}
        <div style={narrow ? { gridColumn: "1 / -1", minWidth: 0, display: "flex", flexDirection: "column", gap: 3 } : { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>{bar(a, T.brass, t("나"))}{bar(b, "#9A8B72", lastName)}</div>
        {!narrow && <span title={levelLabel(byKey[k].level) + (byKey[k].diff != null ? ", " + formatDiff(k, byKey[k].diff) : "")} style={{ flexShrink: 0 }}>{dot(byKey[k].level, 10)}</span>}
      </div>
    );
  };
  const section = (p, body) => (
    <div key={p.id} style={{ marginTop: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0 2px", borderTop: "1px solid rgba(0,0,0,.1)" }}>
        <span style={{ fontSize: 12.5, fontWeight: 800, color: T.ink }}>{criterionGroupLabel(p.id)}</span>
        <span style={{ fontSize: 10.5, fontWeight: 900, color: T.ink, background: "rgba(90,58,34,.1)", borderRadius: 999, padding: "1px 8px" }}>{simOf(p.ks)}/{p.ks.length}</span>
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 8, fontSize: 10.5, fontWeight: 700, color: T.inkSoft }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><span aria-hidden style={{ width: 10, height: 5, borderRadius: 2, background: T.brass }} />{t("나")}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><span aria-hidden style={{ width: 10, height: 5, borderRadius: 2, background: "#9A8B72" }} />{lastName}</span>
        </span>
      </div>
      {body}
    </div>
  );
  return (
    <div style={wrap(bare)}>
      <div style={{ borderRadius: 14, background: "linear-gradient(180deg,#2E1B10,#241509)", border: "1px solid #4A3322", padding: "10px 12px", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <SimRing pct={Math.round(picked.sim * 100)} size={50} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 15.5, fontWeight: 900, color: T.ivoryHi, fontFamily: SITE_FONT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{masterFlag(picked.name)} <MasterNameLink name={picked.name}>{masterName(picked.name, "en")}</MasterNameLink></div>
            <div style={{ fontSize: 11, color: "#CDBA98", marginTop: 2, lineHeight: 1.4 }}>{picked.elo ? peakText(picked.elo) + ", " : ""}{t("{0}판 분석", picked.games)}</div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: T.brassHi, marginTop: 1 }}>{t("비슷한 기준 {0}/{1}", similarN, comparable)}</div>
          </div>
        </div>
      </div>
      {/* 후보 3명 + 이름 검색(다른 마스터와 비교) — 한 줄 */}
      {/* 좁은 화면: 닮은 마스터 3명은 같은 폭 3칸, 검색 칸은 아래 한 줄 전체(예전엔 칩·검색 칸이 두 줄에 들쭉날쭉) */}
      <div style={narrow ? { display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 6, marginBottom: 8 } : { display: "flex", gap: 6, alignItems: "stretch", flexWrap: "wrap", marginBottom: 8 }}>
        {top3.map((x, i) => {
          const on = x.name === picked.name;
          return (
            <button key={x.name} className="press" onClick={() => choose(x)} aria-pressed={on} title={masterName(x.name, "en")} style={{ display: "inline-flex", alignItems: "center", justifyContent: narrow ? "center" : undefined, gap: narrow ? 4 : 6, height: 32, padding: narrow ? "0 6px" : "0 10px", borderRadius: 10, cursor: "pointer", border: "1.5px solid " + (on ? T.brass : "#DCCBA8"), background: on ? "rgba(196,154,80,.18)" : "rgba(0,0,0,.025)", fontFamily: SITE_FONT, minWidth: 0 }}>
              <span style={{ fontSize: 10.5, fontWeight: 900, color: i === 0 ? "#8A6C2F" : T.inkSoft }}>{i + 1}</span>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: T.ink, maxWidth: 84, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{masterFlag(x.name)} {masterName(x.name, "en").split(" ").slice(-1)[0]}</span>
              <span style={{ fontSize: 11.5, fontWeight: 900, color: T.ink }}>{Math.round(x.sim * 100)}%</span>
            </button>
          );
        })}
        <div style={narrow ? { position: "relative", gridColumn: "1 / -1" } : { position: "relative", flex: "1 1 120px", minWidth: 110 }}>
          <input value={focus ? query : masterName(picked.name, "en")} onChange={(e) => setQuery(e.target.value)} onFocus={() => { setQuery(""); setFocus(true); }} onBlur={() => setTimeout(() => setFocus(false), 150)}
            onKeyDown={(e) => { if (e.key === "Enter" && suggestions[0]) choose(suggestions[0]); }} aria-label={t("마스터 이름으로 검색")}
            placeholder={focus ? t("마스터 이름으로 검색") : masterName(picked.name, "en")} style={{ width: "100%", height: 32, boxSizing: "border-box", padding: "0 9px", borderRadius: 9, border: "1px solid #5A4630", background: "rgba(36,21,9,.92)", color: T.ivoryHi, fontSize: 12, fontFamily: SITE_FONT }} />
          {focus && suggestions.length > 0 && (
            <div style={{ ...searchDropStyle, zIndex: 20 }}>
              {suggestions.map((x) => <SearchResultRow key={x.name} tag="master" tagLabel={t("마스터")} flag={masterFlag(x.name)} title={masterName(x.name, "en")} sub={masterInfoLine(x.name)} onClick={() => choose(x)} />)}
            </div>
          )}
        </div>
      </div>
      <div className="growth-style-bars">
        {phaseRows.map((p) => section(p,
          p.id === "open" ? (
            <>
              {stack(t("백 첫 수"), [["1.e4", "w_e4"], ["1.d4", "w_d4"]], ["w_e4", "w_d4", "w_flank"])}
              {stack(t("흑 응수: 1.e4에 대해"), [["…e5", "b_e5"], ["…c5", "b_c5"]], ["b_e5", "b_c5"])}
              {stack(t("흑 응수: 1.d4에 대해"), [["…d5", "b_d5"], ["…Nf6", "b_nf6"]], ["b_d5", "b_nf6"])}
            </>
          ) : p.id === "mid" ? (
            <>
              {p.ks.filter((k) => k !== "castleQ").map((k) => pair(k))}
              {byKey.castleQ && stack(t("캐슬링 방향(캐슬링한 대국 중)"), [[t("킹사이드"), (who) => (val("castleQ", who) == null ? null : 1 - val("castleQ", who))], [t("퀸사이드"), (who) => val("castleQ", who)]], ["castleQ"], { other: false })}
            </>
          ) : p.ks.map((k) => pair(k))
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "flex-end", marginTop: 10, fontSize: 10.5, fontWeight: 700, color: T.inkSoft }} aria-hidden>
        {["same", "close", "far", "veryFar"].map((lv) => <span key={lv} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{dot(lv, 8)}{levelLabel(lv)}</span>)}
      </div>
    </div>
  );
}

/* ── 프로필 헤더 ──
   (v0.7.4, 사용자 요청) /user 페이지 상단에 있던 신원 정보(장착 칭호·프로필 사진·이름·소개·MID·티어/퍼즐 레이팅)를 성장 분석 맨 위에 그대로 가져온다.
   내 정보이므로 친구 요청·신고 메뉴는 없고, 접속 표시는 항상 켜 둔다. */
function useMyMid(uid) {
  const [mid, setMid] = useState("");
  useEffect(() => {
    if (!uid || !SB_ON) { setMid(""); return undefined; }
    let off = false;
    sbSelect("profiles?id=eq." + uid + "&select=mid&limit=1").then((rows) => { if (!off) setMid((rows && rows[0] && rows[0].mid) || ""); }).catch(() => {});
    return () => { off = true; };
  }, [uid]);
  return mid;
}
/* (v0.8.3) 성장 분석의 크림색 카드 — 분석 탭 다음 수 블록(MoveTile)과 같은 종이색·아래 두께 그림자 */
export const GROWTH_CARD = { background: "linear-gradient(180deg," + T.ivoryHi + " 0%," + T.paper + " 40%)", border: "1px solid #DCCBA8", borderRadius: 16, marginBottom: 12, overflow: "hidden", position: "relative", boxShadow: "0 4px 0 #B59A6E, 0 9px 16px -9px rgba(0,0,0,.55)" };
// (v0.8.4, 사용자 요청) 프로필 머리(사진·닉네임·소개)는 분석이 끝난 뒤에만, 성장 분석 결과와 같은 카드 하나의 맨 위에 둔다.
//  분석 중(자동 리뷰 진행 화면)에는 보이지 않는다. 예전엔 프로필이 따로 카드 하나로 늘 떠 있었다.
function ProfileHead({ uid, me }) {
  const mid = useMyMid(uid);
  const name = me ? me.nickname || me.displayId || me.username || "" : "";
  const isGM = me ? tierFromXp(me.xp || 0).tier.key === "grandmaster" : false;
  const photo = 52;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, padding: "14px 16px 12px", borderBottom: "1px solid #E4D5B6" }}>
      <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
        {me.photo
          ? <img src={me.photo} alt="" style={{ width: photo, height: photo, borderRadius: 15, objectFit: "cover", border: "1px solid #C9B58C", ...(gmPhotoRingStyle(isGM) || {}) }} />
          : <span style={{ width: photo, height: photo, borderRadius: 15, background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 22 }}>{(name || "?")[0].toUpperCase()}</span>}
        <OnlineDot lastSeenMs={Date.now()} overlay size={11} />
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, minWidth: 0 }}>
          <span style={{ fontSize: 17, fontWeight: 800, color: T.ink, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{name}</span>
          {!!mid && <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, color: T.inkSoft, fontFamily: SITE_FONT }}>#{mid}</span>}
        </div>
        {me.bio ? <div style={{ fontSize: 12, color: T.inkSoft, marginTop: 2, lineHeight: 1.4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><UgcText text={me.bio} kind="bio" mine inline render={(shown, tg) => <>{tg}{shown}</>} /></div> : null}
      </div>
    </div>
  );
}

// 예전 성장 분석(실수 기록·복습 카드)이 이 기기에 남긴 저장 데이터(occ_growth_v1:*)를 한 번 정리한다.
function purgeLegacyGrowthData() {
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i++) { const k = window.localStorage.key(i); if (k && k.startsWith("occ_growth_v1:")) keys.push(k); }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch { /* 저장소 접근 불가 */ }
}


/* ── 성장 분석 본문 (v0.7.4) ──
   요약 → 성장 곡선 → 지금 고칠 한 가지 → 구간 진단 → 반복되는 실수 원인 → 수 유형별 분석 → 실수 기록(수 하나씩 블록). 계산은 lib/growthAnalysis.js(순수 함수).
   원인 분류가 느려서(전술 탐색) 화면은 빠른 계산을 먼저 그리고, 분류가 끝나는 대로 다시 그린다. */
const tacLabel = (k) => ({ fork: t("포크"), skewer: t("스큐어"), discoveredAttack: t("디스커버드 어택"), discoveredCheck: t("디스커버드 체크"), doubleCheck: t("더블 체크"), promotion: t("승격") }[k] || k);
const fmtDate = (sec) => { if (!sec) return ""; const d = new Date(sec * 1000); return String(d.getMonth() + 1).padStart(2, "0") + "." + String(d.getDate()).padStart(2, "0"); };
const reviewGameOf = (g) => ({ sans: g.sans, color: g.color, white: { username: g.white }, black: { username: g.black }, endTime: g.endTime, id: g.id, opening: g.opening, username: g.owner });
// 대국 보기(검색 아이콘) 동작은 GrowthPanel이 context로 내려 준다 — 수 블록·대표 실수·곡선 선택 대국이 같은 버튼 쌍(검색 + 리뷰)을 쓴다.
const OpenGameCtx = createContext(null);
const searchBtnStyle = (size) => ({ width: size, height: size, borderRadius: 8, background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 });
function GameActions({ g, onReview, size = 28 }) {
  const openGame = useContext(OpenGameCtx);
  if (!onReview && !openGame) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
      {openGame && <button onClick={() => openGame(g.sans)} aria-label={t("대국 보기")} title={t("대국 보기")} className="press" style={searchBtnStyle(size)}><Search size={13} /></button>}
      {onReview && <BestMoveJumpButton size={size} title={t("리뷰하기")} onClick={() => onReview(reviewGameOf(g))} />}
    </span>
  );
}
const darkPanel = { borderRadius: 16, background: "linear-gradient(180deg,#2E1B10,#241509)", border: "1px solid #4A3322", marginBottom: 12 };
const miniLabel = { fontSize: 11, fontWeight: 800, color: T.inkSoft, letterSpacing: ".02em", marginBottom: 8 };
const pct = (x) => (x == null ? "–" : Math.round(x * 100));

function useGrowthData(records) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let off = false, timer = null, steps = 0;
    const cache = loadCauseCache();
    // (v0.8.4, BUG-243) buildGrowth는 오래된 순을 받는다 — 자동 리뷰 기록은 최근순이라 그대로 넘기면 곡선의 최근 대국이 왼쪽에, "최근 변화"는 가장 오래된 판들로 계산됐다.
    const games = [...records].sort((a, b) => (a.endTime || 0) - (b.endTime || 0)).map((r) => analyzeGame(r, cache)).filter((g) => g && g.mine.length);
    setData(buildGrowth(games));
    const step = () => {
      if (off) return;
      const { left, changed } = classifyPending(games, cache, 100);
      if (changed) setData(buildGrowth(games));
      if (++steps % 8 === 0) saveCauseCache(cache);
      if (left > 0) timer = setTimeout(step, 20); else saveCauseCache(cache);
    };
    timer = setTimeout(step, 40);
    return () => { off = true; clearTimeout(timer); saveCauseCache(cache); };
  }, [records]);
  return data;
}

function MiniBoard({ sans, ply, color, size = 92 }) {
  const board = useMemo(() => { try { return boardFromSans((sans || []).slice(0, ply)); } catch { return null; } }, [sans, ply]);
  return (
    <div style={{ width: size, flexShrink: 0, pointerEvents: "none", borderRadius: 6, overflow: "hidden", alignSelf: "flex-start" }}>
      {board ? <Board board={board} flip={color === "b"} size={size} interactive={false} showCoords={false} showEval={false} /> : <div style={{ width: size, height: size, background: "rgba(0,0,0,.08)" }} />}
    </div>
  );
}
// (v0.8.5, 사용자 요청) 지금 고칠 한 가지의 "주요 실수" 카드(MoveCard·확대 보드 ZoomBoard)는 없앴다.

// (v0.7.9 성능, 번들 분할) 퍼포먼스 레이팅 계산(퍼포먼스 곡선·오프닝 강도 표, 약 150KB)은 첫 화면 번들에서 빼고 성장 분석이 화면에 붙은 뒤 받는다.
// 값은 자동 리뷰(엔진, 수 초)가 끝나야 나오므로 그보다 먼저 도착한다. 실패하면(오프라인 등) 값 없이 "–" 안내만 남는다.
function useRecentPerformanceModule() {
  const [mod, setMod] = useState(null);
  useEffect(() => {
    let alive = true;
    import("../lib/recentPerformance.js").then((m) => { if (alive) setMod(m); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return mod;
}
/* (v0.7.6, 사용자 요청) 퍼포먼스 레이팅 — /user 프로필(최근 10판)에서 옮겨 와, 성장 분석이 자동 리뷰한 최근 5판의 수를 합산한다(src/lib/recentPerformance.js).
   한 판의 값은 오차가 커서 보여 주지 않는다. 합산할 판이 RECENT_PERF_MIN_GAMES보다 적으면(짧은 대국·분석 실패) "–"와 안내만. */
// (v0.8.4, 사용자 요청) 설명 문구 없이 이름과 값만. 값은 자동 리뷰가 끝난 판 전부로 계산하고, 분석한 판이 늘 때마다 다시 계산된다.
function PerfHero({ perf }) {
  const lab = { fontSize: 11, fontWeight: 800, color: "#CDBA98", lineHeight: 1.25, letterSpacing: "-.01em" };
  return (
    <StatPop i={0} style={{ borderRadius: 14, background: "linear-gradient(100deg,rgba(236,203,134,.14),rgba(236,203,134,.04) 70%)", border: "1px solid rgba(236,203,134,.28)", padding: "12px 13px", marginBottom: 8, display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={lab}>{t("퍼포먼스 레이팅")}</div>
      </div>
      <div style={{ flexShrink: 0, fontFamily: SITE_FONT, fontVariantNumeric: "tabular-nums", fontSize: 32, fontWeight: 900, letterSpacing: "-.03em", lineHeight: 1, color: perf ? T.brassHi : "#A8987C" }}>
        {perf ? <CountUpFrom0 value={Math.round(perf.rating)} format={(n) => fmtFull(Math.round(n))} /> : "–"}
      </div>
    </StatPop>
  );
}

/* 요약 히어로 — 퍼포먼스 레이팅 한 줄(v0.7.6), 핵심 숫자 세 개(평균 정확도·최근 변화·가장 약한 구간)를 타일로, 그 아래에 성장 곡선을 한 패널에 담는다. */
function Overview({ g, onReview, perf }) {
  const narrow = useNarrow(520);
  const d = g.trend.delta, up = d != null && d >= 0.5, down = d != null && d <= -0.5;
  const wk = g.weakPhase ? g.phases.find((p) => p.key === g.weakPhase.key) : null;
  // (v0.7.4, 사용자 요청: UI·폰트 정리) 세 타일 모두 같은 구조 — 한 줄 라벨 · 숫자(굵은 기본 글꼴, 같은 높이·밑줄 정렬) · 보조 문구. 숫자 글꼴은 세리프를 버리고 사이트 기본 글꼴의 고정폭 숫자.
  const tile = { borderRadius: 14, background: "rgba(255,255,255,.05)", border: "1px solid rgba(236,203,134,.16)", padding: "11px 11px 10px", minWidth: 0, minHeight: 116, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 6 };
  const lab = { fontSize: 11, fontWeight: 800, color: "#CDBA98", lineHeight: 1.25, minHeight: 27, letterSpacing: "-.01em", wordBreak: WORD_BREAK };
  const row = { display: "flex", alignItems: "baseline", gap: 2, minHeight: 30, whiteSpace: "nowrap", fontFamily: SITE_FONT, fontVariantNumeric: "tabular-nums" };
  const big = { fontSize: 25, fontWeight: 900, letterSpacing: "-.03em", lineHeight: 1 };
  const unit = { fontSize: 12, fontWeight: 800, opacity: 0.85 };
  const note = { fontSize: 10.5, color: "#A8987C", lineHeight: 1.3, minHeight: 27, wordBreak: WORD_BREAK };
  const dc = up ? "#7DB68A" : down ? "#FF8A7A" : "#E3CC93";
  return (
    <div style={{ padding: "0 16px 14px" }}>
      <div style={{ ...darkPanel, marginBottom: 0, padding: 12 }}>
        <PerfHero perf={perf ? perf.value : null} />
        {/* (v0.8.4, 사용자 요청: 휴대폰 레이아웃 왜곡) 좁은 화면은 2칸 — 평균 정확도·최근 변화 나란히, 가장 약한 구간은 아래 한 줄 전체(가로 배치) */}
        <div style={{ display: "grid", gridTemplateColumns: narrow ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1.2fr) minmax(0,1fr)", gap: 8 }}>
          <StatPop i={1} style={tile}>
            <div style={lab}>{t("평균 정확도")}</div>
            <div style={{ ...row, color: T.ivoryHi }}><span style={big}><CountDec value={g.avgAcc} /></span><span style={unit}>%</span></div>
            <div style={note}>{t("최근 {0}판 기준", g.n)}</div>
          </StatPop>
          <StatPop i={2} style={tile}>
            <div style={lab}>{t("최근 변화")}</div>
            <div style={{ ...row, color: dc }}>
              {d != null && <span style={{ fontSize: 11, marginRight: 3, alignSelf: "center" }}>{up ? "▲" : down ? "▼" : "±"}</span>}
              <span style={big}>{d == null ? "–" : <CountDec value={Math.abs(d)} />}</span>{d != null && <span style={unit}>%p</span>}
            </div>
            <div style={note}>{t("최근 {0}판 기준", g.trend.k)}</div>
          </StatPop>
          {narrow ? (
            <StatPop i={3} style={{ ...tile, gridColumn: "1 / -1", minHeight: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
              <div style={{ ...lab, minHeight: 0, flex: 1 }}>{t("가장 약한 구간")}</div>
              <span style={{ ...big, fontSize: 18, letterSpacing: "-.02em", color: g.weakPhase ? "#FFB066" : T.ivoryHi, whiteSpace: "nowrap" }}>{g.weakPhase ? phaseLabel(g.weakPhase.key) : "–"}</span>
              {wk && wk.acc != null && <span style={{ ...note, minHeight: 0, whiteSpace: "nowrap" }}>{t("정확도 {0}%", wk.acc.toFixed(1))}</span>}
            </StatPop>
          ) : (
          <StatPop i={3} style={tile}>
            <div style={lab}>{t("가장 약한 구간")}</div>
            <div style={{ ...row, whiteSpace: "normal", color: g.weakPhase ? "#FFB066" : T.ivoryHi }}><span style={{ ...big, fontSize: g.weakPhase && phaseLabel(g.weakPhase.key).length > 7 ? 14 : 18, letterSpacing: "-.02em", lineHeight: 1.1, wordBreak: WORD_BREAK }}>{g.weakPhase ? phaseLabel(g.weakPhase.key) : "–"}</span></div>
            <div style={note}>{wk && wk.acc != null ? t("정확도 {0}%", wk.acc.toFixed(1)) : "\u00A0"}</div>
          </StatPop>
          )}
        </div>
        <GrowthCurve g={g} onReview={onReview} bare dark />
      </div>
      {g.pending > 0 && <div style={{ ...sub, marginTop: 8 }}>{t("실수 원인 분석 중, {0}개 남음", g.pending)}</div>}
    </div>
  );
}

/* ① 성장 곡선 */
function GrowthCurve({ g, onReview, bare, dark }) {
  const ink = dark ? "#CDBA98" : T.inkSoft, line = dark ? T.brassHi : "#A8842F", ring = dark ? "#2E1B10" : "#F1E6D0", mark = "#EBCB86";
  const pts = g.curve.filter((c) => c.acc != null);   // 오래된 판 → 최근 판(왼쪽 → 오른쪽, BUG-243)
  const [sel, setSel] = useState(null);
  const wrapRef = useRef(null);
  const dragRef = useRef(false), markRef = useRef(null), lineRef = useRef(null), trackRef = useRef(null);   // trackRef: 지금 따라가는 x(없으면 고른 판의 자리)
  const idx = sel != null && sel < pts.length ? sel : pts.length - 1;
  const idxRef = useRef(idx); idxRef.current = idx;
  if (!pts.length) return null;
  // (v0.8.4, 사용자 요청) 가운데 평균 점선·안내 문구 없앰, 최근 판 영역 위에 "최근 n판", 리뷰 평가치 그래프처럼 역삼각형 마커(누르거나 끌어서 판 고르기)
  const W = 320, H = 132, PX = 14, TOP = 34, BOT = 12;
  const lo = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.acc)) - 5)), hi = Math.min(100, Math.ceil(Math.max(...pts.map((p) => p.acc)) + 5));
  const x = (i) => (pts.length === 1 ? W / 2 : PX + ((W - 2 * PX) * i) / (pts.length - 1));
  const y = (v) => TOP + (H - TOP - BOT) * (1 - (v - lo) / Math.max(1, hi - lo));
  const cur = pts[idx];
  const k = g.trend.k;
  const recentFrom = pts.length - k;
  const showRecent = k > 0 && pts.length > k;
  const rx0 = showRecent ? x(recentFrom) - 9 : 0, rx1 = W - PX + 9;
  const ptsAttr = pts.map((p, i) => x(i) + "," + y(p.acc).toFixed(1)).join(" ");
  const pct = (v) => (v / W) * 100 + "%";
  // (v0.8.9, 사용자 요청) 마커와 점선은 포인터의 x좌표를 그 순간 그대로 따라간다. 예전엔 가장 가까운 판의 자리로만 옮기면서 left에 0.15초 전환까지 걸려 있어 늘 뒤처졌다.
  //  움직일 때마다 곡선 전체를 다시 그리지 않도록 두 요소의 위치만 직접 바꾸고, 고른 판(점 강조·아래 정보)은 가장 가까운 판이 바뀔 때만 갱신한다. 손을 떼면 고른 판의 자리에 붙는다.
  const placeMark = (vx) => {
    trackRef.current = vx;
    const at = vx == null ? x(idxRef.current) : vx;
    if (markRef.current) markRef.current.style.left = pct(at);
    if (lineRef.current) { lineRef.current.setAttribute("x1", at); lineRef.current.setAttribute("x2", at); }
  };
  const release = () => { dragRef.current = false; placeMark(null); };
  const pickAt = (clientX) => {
    const el = wrapRef.current; if (!el) return;
    const r = el.getBoundingClientRect(); if (!r.width) return;
    const vx = Math.max(x(0), Math.min(x(pts.length - 1), ((clientX - r.left) / r.width) * W));
    placeMark(vx);
    let best = 0; for (let i = 1; i < pts.length; i++) if (Math.abs(x(i) - vx) < Math.abs(x(best) - vx)) best = i;
    idxRef.current = best;
    setSel(best);
  };
  const markX = trackRef.current == null ? x(idx) : trackRef.current;
  return (
    <div style={dark ? { marginTop: 12 } : wrap(bare)}>
      {/* (v0.7.7 BUG-161) 글자는 SVG 밖 HTML로 — SVG 안 글자는 viewBox 확대 비율을 따라 넓은 화면에서 커진다. 위치만 % 로 맞춘다. */}
      <div ref={wrapRef} style={{ position: "relative", touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none", cursor: "pointer" }}
        onPointerDown={(e) => { dragRef.current = true; pickAt(e.clientX); }} onPointerMove={(e) => { if (dragRef.current || e.pointerType === "mouse") pickAt(e.clientX); }}
        onPointerUp={(e) => { if (e.pointerType === "mouse") dragRef.current = false; else release(); }} onPointerLeave={release} onPointerCancel={release}>
        <span aria-hidden="true" style={{ position: "absolute", left: pct(PX), top: (y(hi) / H) * 100 + "%", transform: "translateY(-50%)", fontSize: 10, lineHeight: 1, color: ink, fontVariantNumeric: "tabular-nums", pointerEvents: "none", opacity: 0.8 }}>{hi}</span>
        <span aria-hidden="true" style={{ position: "absolute", left: pct(PX), top: (y(lo) / H) * 100 + "%", transform: "translateY(-50%)", fontSize: 10, lineHeight: 1, color: ink, fontVariantNumeric: "tabular-nums", pointerEvents: "none", opacity: 0.8 }}>{lo}</span>
        {showRecent && <span style={{ position: "absolute", left: pct((rx0 + rx1) / 2), top: 0, transform: "translateX(-50%)", fontSize: 10.5, fontWeight: 800, color: line, whiteSpace: "nowrap", pointerEvents: "none" }}>{t("최근 {0}판", k)}</span>}
        {/* 역삼각형 마커 — 고른 판의 x 위치(리뷰 평가치 그래프와 같은 모양) */}
        <div ref={markRef} data-growth-mark="" aria-hidden="true" style={{ position: "absolute", top: ((TOP - 14) / H) * 100 + "%", left: pct(markX), transform: "translateX(-50%)", width: 0, height: 0, borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderTop: "8px solid " + mark, pointerEvents: "none", zIndex: 2 }} />
        <svg viewBox={"0 0 " + W + " " + H} width="100%" role="img" aria-label={t("성장 곡선")} style={{ display: "block", overflow: "visible" }}>
          {showRecent && <rect x={rx0} y={TOP - 18} width={rx1 - rx0} height={H - TOP + 18 - BOT + 8} rx="8" fill={dark ? "rgba(236,203,134,.1)" : "rgba(196,154,80,.14)"} />}
          <line ref={lineRef} x1={markX} x2={markX} y1={TOP - 6} y2={H - BOT + 4} stroke={mark} strokeWidth="1" strokeDasharray="3 3" opacity=".75" />
          {/* (v0.7.5, 사용자 요청) 곡선이 화면에 들어올 때 왼쪽부터 그려지고, 그 위를 빛 한 점이 계속 흘러간다. */}
          <motion.polyline points={ptsAttr} fill="none" stroke={line} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: OC_EASE }} />
          <polyline points={ptsAttr} fill="none" stroke={dark ? "#FFF7DC" : "#FFF1B8"} strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray="6 94" className="gx-flow" style={{ filter: "drop-shadow(0 0 4px rgba(236,203,134,.9))" }} />
          {pts.map((p, i) => (
            <motion.g key={p.key} style={{ transformBox: "fill-box", transformOrigin: "center" }} initial={{ opacity: 0, scale: 0 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.35, delay: 0.3 + (i / Math.max(1, pts.length)) * 0.8, ease: OC_EASE }}>
              {i === idx && <circle cx={x(i)} cy={y(p.acc)} r="6" fill={p.acc >= g.avgAcc ? T.best : T.mistake} className="gx-ping" />}
              <circle cx={x(i)} cy={y(p.acc)} r={i === idx ? 6 : 4} fill={p.acc >= g.avgAcc ? T.best : T.mistake} stroke={i === idx ? (dark ? T.ivoryHi : T.ink) : ring} strokeWidth={i === idx ? 2 : 1.5} />
            </motion.g>
          ))}
        </svg>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, padding: "8px 10px", borderRadius: 10, background: dark ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.04)", border: dark ? "1px solid rgba(236,203,134,.14)" : "1px solid #DCCBA8" }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: dark ? T.ivoryHi : T.ink }}>{t("정확도")} <span style={{ color: T.best, fontFamily: SITE_FONT }}>{cur.acc.toFixed(1)}%</span></div>
          <div style={{ ...sub, color: ink, fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fmtDate(cur.endTime)}{cur.game.opening ? ", " + cur.game.opening : ""}</div>
        </div>
        <GameActions g={cur.game} onReview={onReview} />
      </div>
    </div>
  );
}

/* ② 지금 고칠 한 가지 + 성장 가능성 */
/* 지금 고칠 한 가지 — 가장 손실이 큰 반복 원인을 ① 무엇이 문제인가(설명 + 내 수치) ② 왜 생기나 ③ 이렇게 고쳐 보기로 풀어 쓰고, 고쳤을 때의 성장 가능성과 대표 실수를 붙인다. */
function FocusPart({ title, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11.5, fontWeight: 900, color: "#8A6C2F", letterSpacing: ".02em", marginBottom: 4 }}>{title}</div>
      {children}
    </div>
  );
}
function FocusCard({ g, onReview }) {
  const f = g.focus;
  const text = { fontSize: 12.5, color: T.ink, lineHeight: 1.65, margin: 0 };
  return (
    <div style={{ margin: "6px 16px 14px", padding: "14px 14px 4px", borderRadius: 14, background: "rgba(196,154,80,.1)", border: "1px solid rgba(196,154,80,.4)", borderLeft: "4px solid #C49A50" }}>
      <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: ".04em", color: "#8A6C2F", marginBottom: 4 }}>{t("지금 고칠 한 가지")}</div>
      {!f ? (
        <p style={{ ...sub, margin: 0 }}>{g.pending > 0 ? t("실수 원인 분석 중, {0}개 남음", g.pending) : t("아직 두 판 이상에서 반복된 실수가 없음")}</p>
      ) : (
        <>
          <div style={{ fontSize: 19, fontWeight: 900, color: T.ink }}>{causeLabel(f.cause)}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0 12px" }}>
            <span style={{ ...chipStyle }}>{t("{0}판에서 {1}회 반복", f.games, f.n)}</span>
            <span style={{ ...chipStyle }}>{t("전체 승률 손실의 {0}%", pct(f.share))}</span>
            {f.detail && <span style={{ ...chipStyle }}>{t("가장 자주 나온 전술: {0}", tacLabel(f.detail))}</span>}
          </div>
          {/* (v0.8.4, 사용자 요청: 부가 설명 줄이기) 수치 목록(칩과 겹침)·"왜 생기나"는 뺐다 — 무엇이 문제인지 한 줄과 고치는 방법만 */}
          <FocusPart title={t("무엇이 문제인가")}><p style={text}>{causeWhat(f.cause)}</p></FocusPart>
          <FocusPart title={t("이렇게 고쳐 보기")}>
            <ol style={{ margin: 0, padding: "0 0 0 20px", ...text }}>{splitSteps(causeFix(f.cause)).map((x, i) => <li key={i} style={{ marginBottom: 2 }}>{x}</li>)}</ol>
          </FocusPart>
          {f.gain != null && f.gain > 0 && g.pending === 0 && (   /* 분류가 끝나기 전에는 상승폭이 계속 바뀌므로 완료 후에만 보여 준다 */
            <div style={{ padding: "10px 12px", borderRadius: 12, background: "rgba(63,122,58,.1)", border: "1px solid rgba(63,122,58,.4)", marginBottom: 12 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: T.best }}>{t("이 실수를 모두 없애면 평균 정확도 최대 약 +{0}%p", f.gain.toFixed(1))}</div>
            </div>
          )}
          {/* (v0.8.5, 사용자 요청) "주요 실수" 블록(대표 실수 카드)은 보이지 않는다 — 실수는 03 실수 기록에서 본다. */}
        </>
      )}
    </div>
  );
}
const chipStyle = { fontSize: 11, fontWeight: 800, color: T.ink, background: "rgba(90,58,34,.1)", borderRadius: 999, padding: "3px 10px" };

/* (v0.7.5, 사용자 요청) 통계 막대 — 화면에 들어오면 차례로 차오르고(등장), 빛줄기가 주기적으로 훑는다(반복, ab-glint). */
function GrowBar({ width, bg, radius = 5, i = 0 }) {
  return (
    <motion.div className="ab-glint" initial={{ width: 0 }} whileInView={{ width: width + "%" }} viewport={{ once: true, amount: 0.5 }} transition={{ duration: 0.8, delay: 0.1 + i * 0.1, ease: OC_EASE }}
      style={{ height: "100%", borderRadius: radius, background: bg, animationDelay: (i * 0.6) + "s" }} />
  );
}
/* ③ 구간 진단 */
function PhaseCard({ g, bare }) {
  return (
    <div style={wrap(bare)}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {g.phases.map((p, pi) => {
          const weak = g.weakPhase && g.weakPhase.key === p.key, ok = p.acc != null && p.games >= MIN_PHASE_GAMES;
          return (
            <div key={p.key}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: T.ink }}>{phaseLabel(p.key)}</span>
                {weak && <span style={{ fontSize: 10.5, fontWeight: 900, color: "#fff", background: "#D9822B", borderRadius: 999, padding: "1px 8px" }}>{t("가장 약함")}</span>}
                <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: T.ink }}>{ok ? t("정확도 {0}%", p.acc.toFixed(1)) : t("표본 부족")}</span>
              </div>
              <div style={{ height: 10, borderRadius: 5, background: "rgba(0,0,0,.08)", overflow: "hidden" }}>
                {ok && <GrowBar i={pi} width={Math.max(2, Math.min(100, p.acc))} radius={5} bg={weak ? "#D9822B" : "linear-gradient(90deg,#C49A50,#ECCB86)"} />}
              </div>
              {p.total > 0 && <div style={{ ...sub, fontSize: 11, marginTop: 3 }}>{t("실수 {0}%", pct(p.badRate))}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ④ 반복되는 실수 원인 */
function CauseCard({ g, bare }) {
  const [open, setOpen] = useState(null);
  if (!g.causes.length) return null;
  const rows = g.causes.slice(0, 6), max = Math.max(...rows.map((c) => c.share), 0.01);
  return (
    <div style={wrap(bare)}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {rows.map((c, ci) => (
          <div key={c.key}>
            <button className="press" onClick={() => setOpen(open === c.key ? null : c.key)} aria-expanded={open === c.key} style={{ display: "flex", alignItems: "center", gap: 9, width: "100%", padding: "6px 0", background: "none", border: "none", cursor: "pointer", fontFamily: SITE_FONT, textAlign: "left" }}>
              <span style={{ flex: "0 0 38%", minWidth: 0, fontSize: 12, fontWeight: 700, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{causeLabel(c.key)}</span>
              <div style={{ flex: 1, minWidth: 0, height: 12, borderRadius: 6, background: "rgba(0,0,0,.07)", overflow: "hidden" }}><GrowBar i={ci} width={Math.round(100 * c.share / max)} radius={6} bg="#D9822B" /></div>
              <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 800, color: T.ink, whiteSpace: "nowrap" }}>{t("{0}회", c.n)}, {pct(c.share)}%</span>
            </button>
            {open === c.key && <p style={{ ...sub, margin: "0 0 6px", padding: "6px 10px", borderRadius: 8, background: "rgba(0,0,0,.04)" }}>{causeAdvice(c.key)}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ⑤ 수 유형별 분석 */
function TypeCard({ g, bare }) {
  const groups = [["piece", t("기물별"), pieceLabel], ["action", t("수 종류별"), actionLabel]];
  if (!g.moveTypes.length) return null;
  return (
    <div style={wrap(bare)}>
      {groups.map(([gk, title, lab]) => {
        const rows = g.moveTypes.filter((r) => r.group === gk); if (!rows.length) return null;
        return (
          <div key={gk} style={{ marginBottom: 10 }}>
            <div style={miniLabel}>{title}</div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto auto", fontSize: 11.5 }}>
              <span /><span style={{ ...critHead, textAlign: "right" }}>{t("횟수")}</span><span style={{ ...critHead, textAlign: "right" }}>{t("실수율")}</span><span style={{ ...critHead, textAlign: "right" }}>{t("평균 손실")}</span>
              {rows.map((r) => {
                const weak = g.weakType && g.weakType.key === r.key && g.weakType.group === r.group, thin = r.n < MIN_TYPE_MOVES;
                const base = { ...critCell, ...critNum, background: weak ? "rgba(217,130,43,.12)" : undefined, opacity: thin ? 0.6 : 1 };
                return (
                  <Fragment key={r.key}>
                    <span style={{ ...critCell, background: weak ? "rgba(217,130,43,.12)" : undefined, fontWeight: 700, color: T.ink, paddingLeft: 6, opacity: thin ? 0.6 : 1 }}>{lab(r.key)}</span>
                    <span style={{ ...base, color: T.ink, fontWeight: 700 }}>{r.n}</span>
                    <span style={{ ...base, color: weak ? "#D9822B" : T.ink, fontWeight: 800 }}>{pct(r.badRate)}%</span>
                    <span style={{ ...base, color: T.inkSoft, fontWeight: 700, paddingRight: 6 }}>−{r.avgLoss != null ? r.avgLoss.toFixed(1) : "0"}%p</span>
                  </Fragment>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ⑥ 실수 기록 (v0.7.4 — 예전 "오프닝 실수"를 되살려 발전시킴)
   리뷰한 내 대국의 실수·블런더·놓친 수를 한 수씩 블록으로 보여 준다. 블록: 미니 보드 · 구간(오프닝·미들게임·엔드게임) · 그 대국의 오프닝 · 승률 변동(평가치를 로지스틱 곡선으로 바꾼 값, 전→후) ·
   미들게임·엔드게임 실수는 유형 · MEC가 이 수가 왜 실수인지 설명 · 대신 둘 수 있었던 좋은 수(최선수 + 승률 차이 GOOD_ALT_MARGIN 이내 후보). */
const explainCache = new Map(), explainQueue = [];
let explainBusy = false;
// 승률이 떨어진 이유(lib/mistakeWhy.js)는 전술 탐색이 들어가면 수당 수백 ms라 한 번에 하나씩 대기열로 계산한다 — 화면에서 사라진 블록의 작업은 건너뛴다. 같은 수는 한 번만 계산해 캐시.
function explainPump() {
  if (explainBusy) return;
  let job; while ((job = explainQueue.shift()) && job.dead) { /* 건너뜀 */ }
  if (!job) return;
  explainBusy = true;
  setTimeout(() => { try { job.run(); } finally { explainBusy = false; explainPump(); } }, 0);
}
function useWhy(m) {
  const g = m.game, key = g.key + ":" + m.ply;
  const [v, setV] = useState(() => explainCache.get(key) || null);
  useEffect(() => {
    if (explainCache.has(key)) { setV(explainCache.get(key)); return undefined; }
    const job = { dead: false, run: () => {
      let out = { reasons: [], motive: null };
      try { out = explainMistake({ sansBefore: g.sans.slice(0, m.ply), san: m.san, best: m.best, winBefore: m.winBefore, winAfter: m.winAfter, phase: m.phase }) || out; } catch { out = { reasons: [], motive: null }; }
      if (explainCache.size > 500) explainCache.clear();
      explainCache.set(key, out);
      if (!job.dead) setV(out);
    } };
    explainQueue.push(job); explainPump();
    return () => { job.dead = true; };
  }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}
/* 승률 변동 막대: 전→후. 남은 승률은 초록(50% 미만이면 주황), 잃은 구간은 붉게. */
function WinDrop({ before, after }) {
  if (before == null || after == null) return null;
  const lost = Math.max(0, before - after), delta = after - before;
  return (
    <div title={t("승률은 평가치를 로지스틱 곡선으로 바꾼 값")}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 3 }}>
        <span style={{ fontSize: 11, fontWeight: 800, color: T.inkSoft }}>{t("승률")}</span>
        <span style={{ fontSize: 12.5, fontWeight: 900, color: T.ink, fontFamily: SITE_FONT }}>{Math.round(before)}% → {Math.round(after)}%</span>
        <span style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 900, color: T.blunder }}>{delta > 0 ? "+" : delta < 0 ? "−" : ""}{Math.abs(Math.round(delta))}%p</span>
      </div>
      <div style={{ display: "flex", height: 10, borderRadius: 5, overflow: "hidden", background: "rgba(0,0,0,.09)" }} aria-hidden>
        <div style={{ width: Math.max(0, Math.min(100, after)) + "%", background: after >= 50 ? T.best : "#D9822B" }} />
        <div style={{ width: Math.max(0, Math.min(100 - after, lost)) + "%", background: "rgba(200,69,59,.6)" }} />
      </div>
    </div>
  );
}
/* (v0.8.5, 사용자 요청) 화면 세로 가운데에 가장 가까운 실수 블록 하나에만 넣는 체스보드 — 실수한 수를 반복 재생하고,
   대신 둘 수 있는 수(alt)를 고르면 실수한 수를 무르는 모션(도착 칸 → 출발 칸)으로 직전 포지션에 돌아간 뒤 그 수를 두는 모션을 보여 준다(그 뒤로는 그 수를 반복).
   기물 이동은 리뷰 화면과 같은 방식(움직이는 기물만 뺀 보드 + Board slideMove 오버레이). */
// 수가 도착하면 등급 이펙트(MOVE_FX_MS)가 끝난 뒤에도 도착 칸 아이콘이 충분히 보이도록 머문다
const REPLAY_SLIDE_MS = 520, REPLAY_HOLD_MS = MOVE_FX_MS + 1300;
function replayMove(before, san, mover) {
  try {
    const info = sanSrc(before, san, mover);
    if (!info || !info.from || !info.to) return null;
    const piece = before[info.from[0]][info.from[1]];
    if (!piece) return null;
    return { from: info.from, to: info.to, piece, after: applySan(before, san, mover) };
  } catch { return null; }
}
// (v0.8.5, 사용자 요청) 수가 도착하면 도착 칸에 등급 아이콘(실수, 블런더 / 최선, 좋은 수)을 리뷰 보드와 같은 방식(Board lastQ)으로 띄운다.
function MistakeReplayBoard({ sans, ply, color, san, alt, size, kind, altKind }) {
  const mover = ply % 2 === 0 ? "w" : "b";
  const before = useMemo(() => { try { return boardFromSans((sans || []).slice(0, ply)); } catch { return null; } }, [sans, ply]);
  const mis = useMemo(() => (before ? replayMove(before, san, mover) : null), [before, san, mover]);
  const alm = useMemo(() => (before && alt ? replayMove(before, alt, mover) : null), [before, alt, mover]);
  const [frame, setFrame] = useState(() => ({ board: before, slide: null }));
  const shownRef = useRef(null);   // 지금 보드에 둔 상태로 떠 있는 수(바뀌면 그 수부터 무르는 모션)
  useEffect(() => {
    if (!before) return undefined;
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const without = (b, sq) => { const h = b.map((r) => r.slice()); h[sq[0]][sq[1]] = null; return h; };
    // 기물 하나를 from → to로 미끄러뜨린 뒤 end 보드로 마무리한다. base는 움직이는 기물을 뺀 보드.
    const slide = (t0, base, mv, from, to, end, landed = false) => {
      at(t0, () => setFrame({ board: base, slide: { from, to, piece: mv.piece, key: Date.now() + Math.random(), ms: REPLAY_SLIDE_MS } }));
      at(t0 + REPLAY_SLIDE_MS + 60, () => setFrame({ board: end, slide: null, landed }));
      return t0 + REPLAY_SLIDE_MS + 60;
    };
    const target = alt ? alm : mis;
    if (!target) { setFrame({ board: before, slide: null }); return () => timers.forEach(clearTimeout); }
    let t0 = 0;
    // 다른 수로 바꾸면(실수 → 대신 둘 수 있는 수 등) 지금 둔 채로 떠 있는 수를 먼저 무른다(도착 칸 → 출발 칸) — 직전 포지션으로 돌아간 뒤 새 수를 둔다
    const shown = shownRef.current;
    if (shown && shown !== target) {
      t0 = slide(250, without(before, shown.from), shown, shown.to, shown.from, before) + 350;
    }
    const loop = (start) => {
      at(start, () => { setFrame({ board: before, slide: null }); shownRef.current = null; });
      const end = slide(start + 450, without(before, target.from), target, target.from, target.to, target.after, true);
      at(end, () => { shownRef.current = target; });
      at(end + REPLAY_HOLD_MS, () => loop(0));
    };
    loop(t0);
    return () => timers.forEach(clearTimeout);
  }, [before, mis, alm, alt]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!frame.board) return null;
  const hl = alt ? alm : mis, qKind = alt ? altKind : kind;
  const showQ = !!(hl && frame.landed && !frame.slide && qKind);
  return (
    <div style={{ width: size, margin: "10px auto 0", borderRadius: 8, overflow: "hidden", boxShadow: "0 6px 16px -8px rgba(0,0,0,.5)" }}>
      <Board board={frame.board} flip={color === "b"} size={size} interactive={false} showCoords={false} showEval={false} slideMove={frame.slide}
        haloSquares={hl && !frame.slide ? (showQ ? [hl.from] : [hl.from, hl.to]) : []} lastQ={showQ ? { kind: qKind, to: hl.to } : null} />
    </div>
  );
}
/* 블록 안쪽 폭을 재서 보드 크기를 정한다(최대 320px). */
function useInnerWidth(ref) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const upd = () => setW(el.clientWidth || 0);
    upd();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(upd); ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}
// (v0.8.5, 사용자 요청) 색을 줄였다: 대국 진행도 알약은 사이트 기본 흑단·황동(구획 번호 표지와 같은 색), 승률이 떨어진 이유 박스는 "지금 고칠 한 가지"와 같은 황동 상자,
//  실수 유형 알약은 그 박스 안 제목 옆에 칩(chipStyle)으로. 진행도 알약 오른쪽 수 등급 글자는 없앴다(아이콘이 이미 등급을 보여 줌).
export const phasePill = { fontSize: 10.5, fontWeight: 900, color: T.brassHi, background: T.ebony2, borderRadius: 999, padding: "1px 8px", whiteSpace: "nowrap" };
export const brassBox = { marginTop: 8, padding: "8px 10px", borderRadius: 10, background: "rgba(196,154,80,.1)", border: "1px solid rgba(196,154,80,.4)" };
export const brassBoxTitle = { fontSize: 11, fontWeight: 900, color: "#8A6C2F", letterSpacing: ".02em" };
/* (v0.8.8, 사용자 요청) 학습 탭 "실수 복습" 카드(practice.jsx)가 실수 기록과 같은 부품을 쓴다 — 여기를 고치면 두 곳이 함께 바뀐다.
   mistakeBox: 블록 테두리 · MistakeHead: 등급 아이콘·수·진행도 알약·대국 보기·리뷰, 오프닝·날짜, 승률 변동 · MistakeWhy: 승률이 떨어진 이유 상자 · logPill: 걸러 보기 알약 */
export const mistakeBox = (focused) => ({ borderRadius: 14, border: "1px solid " + (focused ? "rgba(196,154,80,.75)" : "#DCCBA8"), background: "rgba(0,0,0,.025)", padding: 10, transition: "border-color .25s" });
export const logPill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 11px", borderRadius: 999, flexShrink: 0, cursor: "pointer", whiteSpace: "nowrap", fontFamily: SITE_FONT, fontSize: 11.5, fontWeight: 800, border: "1px solid " + (on ? T.brass : "#DCCBA8"), background: on ? "rgba(196,154,80,.2)" : "transparent", color: on ? T.ink : T.inkSoft });
export const altPill = (on, best) => ({ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 10, cursor: "pointer", fontFamily: SITE_FONT, border: "1px solid " + (on ? T.brass : best ? T.best : "#DCCBA8"), background: on ? "rgba(196,154,80,.25)" : best ? "rgba(63,122,58,.1)" : "rgba(0,0,0,.03)", fontSize: 12, fontWeight: 800, color: T.ink });
export function MistakeHead({ m, onReview }) {
  const g = m.game;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        {badgeIcon(m.kind, 16)}
        <span style={{ fontSize: 15, fontWeight: 900, color: T.ink, fontFamily: SITE_FONT }}>{moveNumber(m.ply)}{m.san}</span>
        <span style={phasePill}>{phaseLabel(m.phase)}</span>
        <span style={{ marginLeft: "auto" }}><GameActions g={g} onReview={onReview} /></span>
      </div>
      <div style={{ ...sub, fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={g.opening || undefined}>{g.opening || t("오프닝 정보 없음")}, {fmtDate(g.endTime)}</div>
      <WinDrop before={m.winBefore} after={m.winAfter} />
    </>
  );
}
export function MistakeWhy({ m }) {
  const why = useWhy(m), late = m.phase !== "opening";
  const causePill = late && m.cause ? <span style={{ ...chipStyle, fontSize: 10.5, padding: "1px 8px" }}>{causeLabel(m.cause)}{m.detail ? ", " + tacLabel(m.detail) : ""}</span> : null;
  if (!(why === null || why.reasons.length > 0 || causePill)) return null;
  return (
    <div style={brassBox}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: why && why.reasons.length ? 3 : 0 }}>
        <span style={brassBoxTitle}>{t("승률이 떨어진 이유")}</span>
        {causePill}
        {late && !m.cause && <span style={{ ...sub, fontSize: 10.5 }}>…</span>}
      </div>
      {why === null ? <p style={{ ...sub, margin: 0 }}>{t("설명 분석 중…")}</p>
        : why.reasons.map((r) => <p key={r.id} style={{ fontSize: 12, color: T.ink, lineHeight: 1.6, margin: "0 0 3px" }}>{r.text}</p>)}
    </div>
  );
}
function MistakeBlock({ m, onReview, noBoard, focused, blockRef }) {
  const g = m.game, better = betterMoves(m);
  const [alt, setAlt] = useState(null);
  const wasFocused = useRef(focused);
  useEffect(() => { if (wasFocused.current && !focused) setAlt(null); wasFocused.current = focused; }, [focused]);   // 가운데에서 벗어나면 처음(실수 재생)으로
  const innerRef = useRef(null), innerW = useInnerWidth(innerRef);
  const boardSize = Math.max(160, Math.min(320, Math.floor(innerW || 280)));
  const altPick = better.find((b) => b.san === alt) || null;
  const altWhy = useMemo(() => {
    if (!altPick) return null;
    // (v0.8.5, 사용자 요청) 최선이 아닌 대안도 이유를 보여 준다 — 설명을 못 만들면(수 해석 실패 등) 엔진 평가 문장으로라도 상자를 채운다
    const fallback = [altPick.best ? t("엔진이 이 포지션에서 가장 높게 평가한 수입니다.") : t("엔진이 이 포지션에서 실수한 수보다 좋게 평가한 수입니다.")];
    try { const r = explainAltMove({ sansBefore: g.sans.slice(0, m.ply), san: m.san, alt: altPick.san, winAlt: altPick.win, winAfter: m.winAfter, best: !!altPick.best }); return r && r.length ? r : fallback; } catch { return fallback; }
  }, [altPick, g, m]);
  const pickAlt = (san) => {
    setAlt((cur) => (cur === san ? null : san));
    if (!focused && blockRef && blockRef.current) { try { blockRef.current.scrollIntoView({ behavior: isLite() ? "auto" : "smooth", block: "center" }); } catch { /* ignore */ } }
  };
  return (
    <div ref={blockRef} style={{ ...mistakeBox(focused), marginBottom: 10 }}>
      <div style={{ display: "flex", gap: 12 }}>
        {!noBoard && !focused && <MiniBoard sans={g.sans} ply={m.ply} color={g.color} />}
        <div ref={innerRef} style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <MistakeHead m={m} onReview={onReview} />
          {focused && <MistakeReplayBoard sans={g.sans} ply={m.ply} color={g.color} san={m.san} alt={altPick ? altPick.san : null} kind={m.kind} altKind={altPick ? (altPick.best ? "best" : "good") : null} size={boardSize} />}
        </div>
      </div>
      <MistakeWhy m={m} />
      {better.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div style={{ ...sub, fontSize: 11, fontWeight: 800, marginBottom: 4 }}>{t("대신 둘 수 있는 수")}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {better.map((b) => {
              const on = alt === b.san;
              return (
                <button key={b.san} type="button" className="press" onClick={() => pickAlt(b.san)} aria-pressed={on} title={b.best ? t("최선의 수") : undefined}
                  style={altPill(on, b.best)}>
                  <span>{moveNumber(m.ply)}{b.san}</span>
                  {b.win != null && <span style={{ fontSize: 11, fontWeight: 800, color: b.best ? T.best : T.inkSoft }}>{Math.round(b.win)}%</span>}
                </button>
              );
            })}
          </div>
          {altPick && altWhy && altWhy.length > 0 && (
            <div style={brassBox}>
              <div style={{ ...brassBoxTitle, marginBottom: 3 }}>{altPick.best ? t("{0}가 최선의 수인 이유", moveNumber(m.ply) + altPick.san) : t("{0}가 좋은 수인 이유", moveNumber(m.ply) + altPick.san)}</div>
              {altWhy.map((x, i) => <p key={i} style={{ fontSize: 12, color: T.ink, lineHeight: 1.6, margin: "0 0 3px" }}>{x}</p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
/* (v0.8.5, 사용자 요청) 실수 블록 중 화면(뷰포트) 세로 가운데에 가장 가까운 블록 하나를 고른다 — 그 블록에만 체스보드를 넣는다.
   어느 요소가 스크롤되든(창, 휴대폰 페이지 넘기기) 다시 잰다(capture 단계 scroll). 옆 페이지에 있어 가로로 화면 밖인 블록, 화면에 전혀 안 보이는 블록은 제외.
   보드가 들어가며 블록 높이가 바뀌어 고른 블록이 왔다 갔다 하지 않게, 새 블록이 지금 블록보다 FOCUS_HYST px 이상 가까워야 바꾼다. */
const FOCUS_HYST = 40;
function useViewportCenterPick(keys, refs) {
  const [cur, setCur] = useState(null);
  const curRef = useRef(null);
  const sig = keys.join("|");
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const vh = window.innerHeight || 0, vw = window.innerWidth || 0, mid = vh / 2;
      let best = null, bd = Infinity, curD = Infinity;
      for (const k of keys) {
        const el = refs.current.get(k); if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw || r.width === 0) continue;
        const d = mid < r.top ? r.top - mid : mid > r.bottom ? mid - r.bottom : 0;   // 가운데 선이 블록 안이면 0
        const dc = Math.abs((r.top + r.bottom) / 2 - mid) / 1e4;                    // 둘 다 0이면 블록 중심이 더 가까운 쪽
        if (d + dc < bd) { bd = d + dc; best = k; }
        if (k === curRef.current) curD = d + dc;
      }
      const next = best == null ? null : curRef.current != null && curD !== Infinity && bd > curD - FOCUS_HYST ? curRef.current : best;
      if (next !== curRef.current) { curRef.current = next; setCur(next); }
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(measure); };
    kick();
    window.addEventListener("scroll", kick, { capture: true, passive: true });
    window.addEventListener("resize", kick);
    const id = setInterval(kick, 1200);   // 내용이 늦게 차오르는 경우(설명 계산 등) 보정
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", kick, { capture: true }); window.removeEventListener("resize", kick); clearInterval(id); };
  }, [sig]);   // eslint-disable-line react-hooks/exhaustive-deps
  return cur;
}
const PAGE = 3;
function MistakeLog({ g, onReview, bare }) {
  const narrow = useNarrow(720);   // (v0.7.4, 사용자 요청) 모바일에서는 체스보드 미리보기 없음
  const [phase, setPhase] = useState("all"), [sort, setSort] = useState("recent"), [shown, setShown] = useState(PAGE);
  const all = g.badMoves;
  const drop = (m) => (m.winBefore != null && m.winAfter != null ? m.winBefore - m.winAfter : m.loss || 0);
  const count = (ph) => (ph === "all" ? all.length : all.filter((m) => m.phase === ph).length);
  const list = all.filter((m) => phase === "all" || m.phase === phase).sort(sort === "recent" ? (a, b) => (b.game.endTime || 0) - (a.game.endTime || 0) || a.ply - b.ply : (a, b) => drop(b) - drop(a));
  const pick = (setter) => (v) => { setter(v); setShown(PAGE); };
  const visibleList = list.slice(0, shown), keyOf = (m) => m.game.key + ":" + m.ply;
  // (v0.8.5) 블록마다 ref를 두고(키별로 고정 객체) 화면 가운데에 가장 가까운 블록을 고른다 — 훅이라 아래 조기 반환보다 먼저
  const refs = useRef(new Map()), refObjs = useRef(new Map());
  const refFor = (k) => {
    if (!refObjs.current.has(k)) refObjs.current.set(k, { get current() { return refs.current.get(k) || null; }, set current(el) { if (el) refs.current.set(k, el); else refs.current.delete(k); } });
    return refObjs.current.get(k);
  };
  const focusKey = useViewportCenterPick(visibleList.map(keyOf), refs);
  if (!all.length) return null;
  const pill = logPill;
  return (
    <div style={wrap(bare)}>
      <div style={{ display: "flex", gap: 6, overflowX: "auto", margin: "0 -2px 8px", padding: "2px", scrollbarWidth: "none" }}>
        {[["all", t("전체")], ...PHASES.map((ph) => [ph, phaseLabel(ph)])].map(([k, label]) => (
          <button key={k} className="press" onClick={() => pick(setPhase)(k)} aria-pressed={phase === k} style={pill(phase === k)}>{label}<span style={{ opacity: 0.65, fontWeight: 700 }}>{count(k)}</span></button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {[["recent", t("최신순")], ["big", t("큰 실수순")]].map(([k, label]) => <button key={k} className="press" onClick={() => pick(setSort)(k)} aria-pressed={sort === k} style={{ ...pill(sort === k), padding: "3px 10px", fontSize: 11 }}>{label}</button>)}
      </div>
      {visibleList.map((m, i) => <Reveal key={keyOf(m)} delay={(i % PAGE) * 0.08}><MistakeBlock m={m} onReview={onReview} noBoard={narrow} focused={focusKey === keyOf(m)} blockRef={refFor(keyOf(m))} /></Reveal>)}
      {list.length > shown && <button className="press" onClick={() => setShown((n) => n + PAGE)} style={{ ...pill(false), width: "100%", justifyContent: "center", padding: "8px 11px" }}>{t("더 보기")} <span style={{ opacity: 0.65, fontWeight: 700 }}>{list.length - shown}</span></button>}
    </div>
  );
}

/* 학습 탭의 성장 분석 — 맨 위 프로필 헤더, 그 아래는 리뷰 5판 게이트(미달) 또는 분석 본문(달성: 요약·성장 곡선·고칠 한 가지·구간 진단·실수 원인·수 유형·아쉬운 수·마스터 스타일). */
/* 최근 대국 5판을 엔진이 백그라운드에서 자동 리뷰한다 — 캐시·서버 공유 캐시에 있으면 엔진 없이, 없으면 한 판씩 분석(리뷰 화면과 같은 캐시라 나중에 열면 바로 보임).
   새 대국이 생겨 최근 5판이 바뀌면 새 판만 분석한다(항상 최신). 반환: 분석이 끝난 판의 기록 목록과 진행 상황. */
// (v0.8.1, 사용자 요청) list: 최근순 대국 — 앞의 gateN판(성장 분석 시작 조건)을 먼저 분석하고, 다 끝난 뒤에도 멈추지 않고 그 뒤 판들을 한 판씩 이어서 분석한다.
//  records는 분석이 끝난 모든 판(최근순)이라, 한 판이 끝날 때마다 성장 분석 통계·판 수가 늘어난다. settled·gateDone은 앞 gateN판 기준(결과를 처음 보여 줄지).
//  (BUG-223) 화면이 꺼져 있거나 다른 앱에 가 있는 동안(document.hidden)은 새 판을 시작하지 않는다 — 그 사이 워커가 멈춰 평가가 잇달아 실패한다.
//  실패한 판은 화면이 다시 보이면 한 번 더 시도한다(예전엔 세션 내내 실패로 남아 5판이 영영 다 안 채워질 수 있었다).
function useAutoReview({ list, gateN, engine, reviewSpeed, quick, paused }) {
  const [tick, setTick] = useState(0), [failed, setFailed] = useState(() => new Set()), [activeKey, setActiveKey] = useState(null);
  const [visTick, setVisTick] = useState(0);
  const sig = list.map((g) => reviewKeyOf(g)).join("|");
  const ready = !!engine && engine.status === "ready";
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const onVis = () => { if (!document.hidden) { setFailed((prev) => (prev.size ? new Set() : prev)); setVisTick((n) => n + 1); } };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const game of list) {
        if (cancelled) return;
        const key = reviewKeyOf(game);
        if (!key || cachedReviewOf(game) || failed.has(key)) continue;
        setActiveKey(key);                        // (v0.7.5) 진행 화면이 지금 분석 중인 판을 보여 준다
        if (!ready || paused) return;             // 엔진이 준비되면(또는 화면에 보이면) 이 효과가 다시 돈다
        if (typeof document !== "undefined" && document.hidden) return;   // 다시 보이면(visTick) 이어서
        const r = await ensureReview(game, { engine, reviewSpeed, quick });
        if (cancelled) return;
        if (r) setTick((n) => n + 1); else setFailed((prev) => new Set(prev).add(key));
      }
      if (!cancelled) setActiveKey(null);
    })();
    return () => { cancelled = true; };
  }, [sig, ready, reviewSpeed, quick, paused, visTick, failed]);   // eslint-disable-line react-hooks/exhaustive-deps
  const records = useMemo(() => list.map((game) => { const key = reviewKeyOf(game), result = key ? cachedReviewOf(game) : null; return result ? recordOf(game, key, result) : null; }).filter(Boolean), [sig, tick]);   // eslint-disable-line react-hooks/exhaustive-deps
  // (v0.8.6 렉 수정) 결과 객체를 값이 바뀔 때만 새로 만든다 — 분석 탭에서 수를 둘 때마다 새 객체가 돼 화면 밖 성장 분석(2페이지)까지 다시 그렸다.
  return useMemo(() => {
    const states = {};
    for (const r of records) states[r.key] = "done";
    for (const key of failed) if (!states[key]) states[key] = "fail";
    const gate = list.slice(0, gateN);
    const gateDone = gate.filter((game) => states[reviewKeyOf(game)] === "done").length;
    const gateFailed = gate.filter((game) => states[reviewKeyOf(game)] === "fail").length;
    return { records, done: records.length, gateDone, total: list.length, settled: gate.length > 0 && gateDone + gateFailed >= gate.length, states, activeKey };
  }, [records, failed, list, gateN, activeKey]);
}

/* (v0.7.6) 학습 탭 맞춤 학습(복습·추천 레슨)용 — 엔진을 돌리지 않고, 성장 분석이 이미 리뷰해 둔(캐시) 최근 판만 모아 같은 분석(useGrowthData)을 만든다. */
export function useCachedGrowth(recent) {
  const sig = (recent || []).map((g) => reviewKeyOf(g)).join("|");
  const records = useMemo(() => (recent || []).map((game) => { const key = reviewKeyOf(game), result = key ? cachedReviewOf(game) : null; return result ? recordOf(game, key, result) : null; }).filter(Boolean), [sig]);   // eslint-disable-line react-hooks/exhaustive-deps
  return { g: useGrowthData(records), reviewed: records.length };
}
export { MiniBoard, tacLabel, reviewGameOf };

/* 학습 탭의 성장 분석 — 프로필의 크림색 블록 하나 안에 헤더(칭호·사진·이름·소개)와 분석 구획이 모두 들어간다. 최근 5판이 자동 분석되기 전에는 게이지 바 안내만 보인다. */
// (v0.7.6, 사용자 요청) 학습 탭에서 분석 탭(데스크톱: 아래쪽, 모바일: 옆으로 넘기는 2페이지)으로 옮겼다. active=false면(아직 화면에 안 보임) 엔진 자동 리뷰를 미뤄,
// 분석 탭의 실시간 평가와 엔진 대기열을 다투지 않게 한다. 캐시에 있는 판은 그대로 보인다.
// (v0.7.8, 사용자 요청) 자동 리뷰를 성장 분석 화면 바깥(분석 탭 전체, growthHome.jsx AnalysisWithGrowth)에서 돌린다 — 성장 분석을 스크롤해 보지 않아도,
//  집중 분석 중이라 성장 분석 영역이 화면에서 빠져 있어도 백그라운드에서 최근 대국을 모아 분석해 둔다. active=false면(접속 직후 엔진 부팅 중 등) 미룬다.
const EMPTY_LIST = [];
export function useGrowthAutoReview({ recent = [], pool = null, engine, reviewSpeed, quick, active = true }) {
  const need = GROWTH_RECENT_GAMES;
  const enough = recent.length >= need;
  // (v0.7.7 모바일 성장 분석 수정) 휴대폰·메모리 적은 기기에서 정식 대형 신경망(17·18·19, 워커 하나 약 580MB)을 고른 경우, 보조 워커 풀을 띄울 수 없어
  //  메인 엔진 하나로 5판을 차례로 분석하느라 판마다 몇 분씩 걸려 "아예 안 되는" 것처럼 보였다. 자동 리뷰만 Lite(빠른 리뷰 엔진, 워커 2개)로 돌린다.
  const reviewEngine = useMemo(() => {
    const prof = engine && ENGINE_PROFILES[engine.profile];
    if (!engine || !prof || !prof.parts || !isConstrainedDevice()) return engine;
    const lite = ENGINE_PROFILES[QUICK_REVIEW_ENGINE];
    return lite ? { ...engine, profile: lite.id, urls: lite.urls } : engine;
  }, [engine]);
  const list = pool && pool.length >= recent.length ? pool : recent;
  const auto = useAutoReview({ list: enough ? list : EMPTY_LIST, gateN: need, engine: reviewEngine, reviewSpeed, quick, paused: !active });
  return useMemo(() => ({ ...auto, enough, need }), [auto, enough, need]);   // (v0.8.6 렉 수정) 같은 값이면 같은 객체(GrowthPanel memo)
}

const GROWTH_SHOWN_KEY = "occ_growth_shown_v1";
export function growthShownBefore(sig) { try { return !!sig && window.localStorage.getItem(GROWTH_SHOWN_KEY) === sig; } catch { return false; } }
function markGrowthShown(sig) { try { if (sig) window.localStorage.setItem(GROWTH_SHOWN_KEY, sig); } catch { /* 저장 불가 */ } }
// visible: 성장 분석이 지금(또는 한 번이라도) 화면에 보였는지 — 이미 다 분석된 뒤 처음 보이면 분석 연출을 SHOWCASE_MS 동안 보여 준 뒤 결과를 낸다.
export const GrowthPanel = memo(GrowthPanelView, growthPanelPropsEqual);
// (v0.8.6 렉 수정, 사용자 요청: 분석 탭 1페이지에서 수를 둘 때 렉 없이) 분석 탭에서 수를 둘 때마다 App이 다시 그려지며 화면 밖 성장 분석까지 통째로 다시 그렸다.
//  props가 실제로 바뀔 때만 다시 그린다. me는 App이 렌더마다 새로 만드는 객체라 안의 값으로 비교한다.
function growthPanelPropsEqual(a, b) {
  for (const k of Object.keys({ ...a, ...b })) {
    if (a[k] === b[k]) continue;
    if (k === "me" && a.me && b.me && Object.keys({ ...a.me, ...b.me }).every((m) => a.me[m] === b.me[m])) continue;
    return false;
  }
  return true;
}
function GrowthPanelView({ uid, games, me, onOpenTitle, recent = [], pool = null, gamesLoading, engineStatus = "off", auto, visible = true, onOpenGameAnalyze, onOpenGame }) {
  useEffect(() => { purgeLegacyGrowthData(); }, []);
  const { need, enough } = auto;
  const showResults = enough && auto.settled && auto.gateDone >= 1;
  // (v0.7.8, 사용자 요청) 보여 주기 연출 — 분석이 끝난 상태에서 처음 화면에 들어오면 예전 분석 애니메이션을 약 5초(SHOWCASE_MS) 재생한 뒤 결과를 보인다.
  //  분석 진행을 화면에서 직접 지켜본 경우(보이는 동안 아직 분석 중이었음)는 이미 진짜 연출을 봤으므로 곧장 결과로 넘어간다.
  //  (v0.8.5, 사용자 요청: 새로고침해도 처음부터 다시 계산하지 않고 결과를 즉시) 이 기기에서 이미 결과를 보여 준 최근 5판과 같으면 연출 없이 곧장 결과를 낸다.
  //  연출은 새 대국이 분석 대상에 들어왔을 때만 다시 나온다. 보여 준 5판은 SHOWN_KEY에 남긴다.
  const sawLiveRef = useRef(false);
  const [showcase, setShowcase] = useState(null);   // null(아직 안 보임) | "run" | "done"
  const gateSig = recent.slice(0, need).map((game) => reviewKeyOf(game)).join("|");
  useEffect(() => {
    if (showcase) return;
    if (visible && enough && !showResults) sawLiveRef.current = true;
    if (visible && showResults) setShowcase(sawLiveRef.current || growthShownBefore(gateSig) ? "done" : "run");
  }, [visible, enough, showResults, showcase, gateSig]);
  useEffect(() => { if (showcase === "done" && showResults) markGrowthShown(gateSig); }, [showcase, showResults, gateSig]);
  useEffect(() => { if (showcase !== "run") return undefined; const id = setTimeout(() => setShowcase("done"), SHOWCASE_MS + 400); return () => clearTimeout(id); }, [showcase]);
  const replay = useShowcaseReplay(showResults && showcase === "run", recent.slice(0, need), cachedReviewOf);
  const g = useGrowthData(showResults ? auto.records : []);
  // (v0.7.6) 퍼포먼스 레이팅: 자동 리뷰가 끝난 최근 5판(기록)을 원래 대국 객체(진영·시간 규정·레이팅)와 짝지어 합산한다.
  const perfMod = useRecentPerformanceModule();
  // (v0.8.4, 사용자 요청) 퍼포먼스 레이팅은 리뷰하지 않아도 자동 리뷰가 끝난 판 전부(최근 5판 + 이어서 분석한 지난 판)로 계산해,
  //  분석한 판이 늘 때마다 갱신된다. 예전엔 깊이 20 이상 리뷰 결과만 합산해 "더 빠르게" 자동 리뷰만 있는 사용자는 늘 "–"였다.
  const perf = useMemo(() => {
    if (!showResults || !perfMod) return null;
    const byKey = new Map([...(pool || []), ...recent].map((game) => [reviewKeyOf(game), game]));
    const items = auto.records.map((r) => ({ game: byKey.get(r.key), moves: r.result && r.result.moves })).filter((x) => x.game && Array.isArray(x.moves))
      .sort((a, b) => (b.game.endTime || 0) - (a.game.endTime || 0));
    return { value: perfMod.recentPerformance(items, Math.max(items.length, RECENT_PERF_MIN_GAMES)), games: items.length };
  }, [showResults, auto.records, perfMod, pool, recent]);
  return (
    <section aria-label={t("성장 분석")} style={{ marginBottom: 8 }}>
      <GrowthFxStyle />
      <OpenGameCtx.Provider value={onOpenGame || null}>
      {!showResults ? (
          <AnalysisScanner phase={gamesLoading && !enough ? "loading" : !enough ? "need" : "analyze"} games={recent.slice(0, need)} states={auto.states} activeKey={auto.activeKey} need={need} engineStatus={engineStatus} />
        ) : showcase !== "done" ? (
          <AnalysisScanner phase="analyze" showcase games={recent.slice(0, need)} states={replay.states} activeKey={replay.activeKey} liveOverride={replay.live} need={need} engineStatus="ready" />
        ) : (
          <div style={{ ...GROWTH_CARD, paddingBottom: 6 }}>
            {me && <ProfileHead uid={uid} me={me} />}
            {g ? (
              <>
                <ReportStrip n={auto.done} />
                <SectionNav items={[["gp-sum", t("성장 요약")], ["gp-diag", t("약점 진단")], ...(g.badMoves.length ? [["gp-log", t("실수 기록")]] : []), ["gp-style", t("마스터 스타일")]]} />
                <ThemeSection id="gp-sum" no="1" title={t("성장 요약")}>
                  <Overview g={g} onReview={onOpenGameAnalyze} perf={perf} />
                </ThemeSection>
                <ThemeSection id="gp-diag" no="2" title={t("약점 진단")}>
                  <DiagnosisTabs g={g} />
                  <FocusCard g={g} onReview={onOpenGameAnalyze} />
                </ThemeSection>
                {g.badMoves.length > 0 && (
                  <ThemeSection id="gp-log" no="3" title={t("실수 기록")} right={<span style={{ ...sub, fontSize: 11, whiteSpace: "nowrap" }}>{t("실수, 블런더 {0}개", g.badMoves.length)}</span>}>
                    <MistakeLog g={g} onReview={onOpenGameAnalyze} bare />
                  </ThemeSection>
                )}
              </>
            ) : <div style={{ padding: "12px 12px 0" }}><AnalysisScanner phase="analyze" games={recent.slice(0, need)} states={auto.states} activeKey={null} need={need} engineStatus={engineStatus} /></div>}
            <ThemeSection id="gp-style" no="4" title={t("마스터 스타일")}>
              <MasterStyle games={games} bare />
            </ThemeSection>
          </div>
        )}
      </OpenGameCtx.Provider>
    </section>
  );
}
