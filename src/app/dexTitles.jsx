// (v0.8.8, 사용자 요청) 업적 도감 — 오프닝·마스터 도감과 같은 회로 모식도(components/schematicFrame.jsx). 칩에서 북 = 오프닝, 동 = 활동, 서 = 대국, 남 = 희귀 갈래로 뻗는다.
//  블록 하나가 칭호 갈래 하나고, 누르면 그 갈래의 칭호 배너(진척도·장착·새 업적 연출)가 카드로 열린다. 배치: lib/dexSmallLayouts.js.
import { useState, useEffect, useMemo, useRef } from "react";
import { T } from "../lib/theme.js";
import { t, WORD_BREAK } from "../lib/i18n.js";
import { Check, Trophy } from "../components/ocIcons.jsx";
import { SITE_FONT } from "../components/engineLines.jsx";
import { SCHEMATIC_SELECT_GOLD, SCHEMATIC_SELECT_GLOW } from "../lib/schematicGeometry.js";
import { peekTitleNav, takeTitleNav } from "../lib/titleNav.js";
import { useTabMemory } from "../lib/tabMemory.js";
import { layoutAchievements } from "../lib/dexSmallLayouts.js";
import { SchematicFrame, SchemSideCard } from "../components/schematicFrame.jsx";
import { CardHero } from "../components/dexCardKit.jsx";
import { TITLE_SERIES, TitleBadge, titleDef, titleCategoryText, SeriesGlyph, seriesDisplayLabel, seriesProgress } from "./common.jsx";

const BY_KEY = new Map(TITLE_SERIES.map((s) => [s.key, s]));
const FreshDot = ({ style }) => <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 999, background: "#E8453C", boxShadow: "0 0 0 2px #FBF5E8", ...style }} />;
const toolBtn = { display: "inline-flex", alignItems: "center", gap: 6, height: 28, padding: "0 10px", borderRadius: 8, border: "1px solid #DCCBA8", background: "rgba(255,255,255,.92)", color: T.inkSoft, fontSize: 11.5, fontWeight: 800, fontFamily: SITE_FONT, cursor: "pointer", whiteSpace: "nowrap" };

function SeriesNode({ s, n, fresh, picked, onPick }) {
  const total = s.mins.length, done = n === total, masked = s.cat === "rare" && !n;
  return (
    <button className="press" onClick={onPick} aria-label={seriesDisplayLabel(s, n) + " " + n + "/" + total} data-ach={s.key}
      style={{ position: "relative", width: "100%", height: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 9, padding: "0 12px 0 8px", borderRadius: 14, cursor: "pointer", textAlign: "left", fontFamily: SITE_FONT, border: (picked ? "2.5px solid " + SCHEMATIC_SELECT_GOLD : "1.5px solid " + (done ? "#B98A34" : n ? "#CDB98E" : "#DCCFB2")), background: done ? "linear-gradient(160deg,#FFF8E0,#F3DFA6)" : n ? "linear-gradient(180deg,#FFFDF7,#F3E8D0)" : "#F2EADA", color: T.ink, boxShadow: picked ? "0 0 0 3px " + SCHEMATIC_SELECT_GLOW : "0 2px 6px rgba(60,40,20,.16)" }}>
      <span style={{ flexShrink: 0, width: 50, height: 50, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(155deg,#3A2516,#1E130B)", filter: n ? "none" : "grayscale(.75)", opacity: n ? 1 : 0.62 }}><SeriesGlyph series={s} size={42} masked={masked} /></span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 14.5, fontWeight: 800, lineHeight: 1.2, wordBreak: WORD_BREAK, overflowWrap: "anywhere", color: n ? T.ink : T.inkSoft }}>{seriesDisplayLabel(s, n)}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
          <span style={{ flex: 1, height: 5, borderRadius: 3, background: "rgba(90,58,20,.16)", overflow: "hidden" }}><span style={{ display: "block", width: (100 * n) / total + "%", height: "100%", background: "linear-gradient(90deg,#F2D77F,#B98A34)" }} /></span>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: "#7A5516", fontVariantNumeric: "tabular-nums" }}>{n}/{total}</span>
        </span>
      </span>
      {fresh && <FreshDot style={{ position: "absolute", top: -4, right: -4 }} />}
    </button>
  );
}

export function AchievementsSchematic({ vertical, earned, seenTitles, onSeeTitle, currentTitle, onEquipTitle, titleMetrics }) {
  const seen = seenTitles || earned;
  const [onlyEarned, setOnlyEarned] = useTabMemory("dex.ach.onlyEarned", false);   // (v0.8.5, 사용자 요청) 달성한 업적만 보기
  const [sel, setSel] = useTabMemory("dex.titles.sel", null);
  const [spot, setSpot] = useState(null);
  const api = useRef(null);
  const earnedOf = (s) => s.mins.filter((_, i) => earned.has(s.key + ":" + (i + 1))).length;
  const freshOf = (s) => s.mins.some((_, i) => earned.has(s.key + ":" + (i + 1)) && !seen.has(s.key + ":" + (i + 1)));
  const shownKeys = TITLE_SERIES.filter((s) => !onlyEarned || earnedOf(s) > 0).map((s) => s.key).join("|");
  const layout = useMemo(() => { const g = {}; for (const k of shownKeys ? shownKeys.split("|") : []) { const s = BY_KEY.get(k); (g[s.cat] = g[s.cat] || []).push(k); } return layoutAchievements(g); }, [shownKeys]);
  const cur = sel && layout.nodes.some((n) => n.id === sel) ? BY_KEY.get(sel) : null;   // 거르기로 빠진 갈래는 고른 것으로 치지 않는다
  // (v0.6.9) 프로필의 장착 칭호를 눌러 들어오면(titleNav) 그 갈래로 찾아가 카드를 열고, 그 배너로 스크롤한 뒤 잠시 흔들어 보여 준다.
  const [nav] = useState(() => peekTitleNav());
  useEffect(() => {
    const d = nav ? titleDef(nav) : null; if (!d) return undefined;
    takeTitleNav(); setOnlyEarned(false); setSel(null);
    const ts = [setTimeout(() => api.current && api.current.flyTo(d.series.key, () => {
      setSel(d.series.key);
      ts.push(setTimeout(() => { const el = document.querySelector(`[data-title-id="${nav}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "nearest" }); setSpot(nav); }, 120), setTimeout(() => setSpot(null), 4200));
    }), 350)];
    return () => ts.forEach(clearTimeout);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // (v0.8.5, 사용자 요청) 달성한 업적이 있는 갈래로 바로 이동 — 확인하지 않은 새 업적이 있는 갈래가 먼저, 없으면 지금 갈래 다음의 달성 갈래로 차례로 돈다.
  const earnedSeries = TITLE_SERIES.filter((s) => earnedOf(s) > 0), hasFresh = earnedSeries.some(freshOf);
  const jumpToEarned = () => {
    if (!earnedSeries.length) return;
    const target = earnedSeries.find((s) => freshOf(s) && s.key !== sel) || earnedSeries[(earnedSeries.findIndex((s) => s.key === sel) + 1) % earnedSeries.length];
    setSel(null); api.current.flyTo(target.key, () => setSel(target.key));
  };
  const plaqueText = { N: titleCategoryText("opening"), E: titleCategoryText("activity"), W: titleCategoryText("game"), S: titleCategoryText("rare") };
  const find = (q) => layout.nodes.map((n) => BY_KEY.get(n.id)).filter((s) => seriesDisplayLabel(s, earnedOf(s)).toLowerCase().includes(q) || (!(s.cat === "rare" && !earnedOf(s)) && s.label.toLowerCase().includes(q)))
    .map((s) => ({ id: s.key, title: seriesDisplayLabel(s, earnedOf(s)), sub: earnedOf(s) + "/" + s.mins.length, tag: "ach", tagLabel: titleCategoryText(s.cat) }));
  const card = cur ? (boxRef) => {
    const n = earnedOf(cur), nextIdx = cur.mins.findIndex((_, i) => !earned.has(cur.key + ":" + (i + 1)));
    const prog = seriesProgress(cur, titleMetrics || {}, earned.size), cc = cur.metric === "opening" ? (((titleMetrics || {}).openingCc || {})[cur.key] || 0) : null;
    return (
      <SchemSideCard key={cur.key} boxRef={boxRef} width={360} dock label={seriesDisplayLabel(cur, n)}>
        <CardHero emblem={<SeriesGlyph series={cur} size={40} masked={cur.cat === "rare" && !n} />} eyebrow={titleCategoryText(cur.cat)} title={seriesDisplayLabel(cur, n)} chips={[n + "/" + cur.mins.length]} onClose={() => setSel(null)} />
        <div style={{ margin: "0 -4px", padding: "5px 2px", borderRadius: 12, background: "linear-gradient(180deg,#2A1B10,#1A100A)" }}>
          {cur.mins.map((_, i) => { const id = cur.key + ":" + (i + 1); if (onlyEarned && !earned.has(id)) return null; return (
            <TitleBadge key={id} id={id} compact earned={earned.has(id)} locked={nextIdx !== -1 && i > nextIdx} equipped={currentTitle === id}
              progress={prog} progress2={cc} spot={spot === id} fresh={earned.has(id) && !seen.has(id)} onSeen={onSeeTitle} onEquip={onEquipTitle} />
          ); })}
        </div>
      </SchemSideCard>
    );
  } : null;
  return (
    <SchematicFrame memKey="dex.titles" layout={layout} plaqueText={plaqueText} vertical={vertical} selId={cur ? cur.key : null} onSelect={setSel} onReset={() => setOnlyEarned(false)} apiRef={api} card={card}
      empty={onlyEarned && !layout.nodes.length ? t("아직 달성한 업적이 없습니다.") : null}
      search={{ placeholder: t("업적 검색"), empty: t("일치하는 업적 없음"), find }}
      renderNode={(nd, picked) => { const s = BY_KEY.get(nd.id); return <SeriesNode s={s} n={earnedOf(s)} fresh={freshOf(s)} picked={picked} onPick={() => setSel(picked ? null : s.key)} />; }}
      tools={<>
        <button type="button" role="checkbox" aria-checked={!!onlyEarned} onClick={() => setOnlyEarned(!onlyEarned)} className="press" style={{ ...toolBtn, borderColor: onlyEarned ? T.brass : "#DCCBA8", color: onlyEarned ? "#6B4A12" : T.inkSoft }}>
          <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 5, display: "inline-flex", alignItems: "center", justifyContent: "center", border: "1px solid " + (onlyEarned ? "#7A5A20" : "#C9B58C"), background: onlyEarned ? "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")" : "#fff", color: "#241509" }}>{onlyEarned && <Check size={11} />}</span>
          {t("달성한 업적만 보기")}
        </button>
        <button type="button" onClick={jumpToEarned} disabled={!earnedSeries.length} className="press" style={{ ...toolBtn, opacity: earnedSeries.length ? 1 : 0.55, cursor: earnedSeries.length ? "pointer" : "default" }}>
          <Trophy size={13} style={{ color: T.brass }} />{t("달성한 업적으로 이동")}{hasFresh && <FreshDot style={{ width: 7, height: 7, boxShadow: "none" }} />}
        </button>
      </>} />
  );
}
