// (v0.8.8, 사용자 요청) 스킨 도감 — 오프닝·마스터 도감과 같은 회로 모식도(components/schematicFrame.jsx).
//  북 = 스킨 뽑기(상자·1회·5회·코인·확률), 서 = 기본·일반 세트, 동 = 희귀 세트, 남 = 티어 세트. 세트 한 줄이 "세트 판 → 기물 6칸 → 보드 칸"으로 이어진다.
//  세트 판·보드 칸을 누르면 세트 카드(장착·보드·수집 현황), 기물 칸을 누르면 그 기물의 세트별 모음이 열린다. 배치: lib/dexSmallLayouts.js, 조각: skinbook.jsx · gacha.jsx.
import { useMemo, useRef } from "react";
import { t, tx } from "../lib/i18n.js";
import { useTabMemory } from "../lib/tabMemory.js";
import { layoutSkins } from "../lib/dexSmallLayouts.js";
import { GACHA_POOL } from "../lib/gacha.js";
import { SchematicFrame, SchemSideCard } from "../components/schematicFrame.jsx";
import { bookSets, BOOK_PIECES, SetHub, PieceCell, BoardCell, SetCard, PieceCard } from "./skinbook.jsx";
import { useGacha, GachaNode } from "./gacha.jsx";

export function SkinsSchematic({ vertical, coins, ownedSkins, pieceSkin, onPullGacha, onEquipSet }) {
  const [sel, setSel] = useTabMemory("dex.skins.sel", null);
  const api = useRef(null);
  const sets = bookSets(), byId = new Map(sets.map((s) => [s.id, s]));
  const layout = useMemo(() => {
    const south = "grandmaster", rest = sets.filter((s) => s.id !== south);
    return layoutSkins({ west: rest.filter((s) => s.rarity === "common").map((s) => s.id), east: rest.filter((s) => s.rarity !== "common").map((s) => s.id), south, pool: GACHA_POOL.map((p) => p.id) });
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const gacha = useGacha({ coins, onPull: onPullGacha });
  const own = ownedSkins || new Set(), common = { owned: own, pieceSkin, onEquipSet };
  const node = sel ? layout.nodes.find((n) => n.id === sel && n.set && n.kind !== "rate") : null;
  const find = (q) => sets.filter((s) => s.label.toLowerCase().includes(q) || s.id.includes(q)).map((s) => ({ id: "set:" + s.id, title: s.label, tag: "set", tagLabel: t("세트") }))
    .concat(BOOK_PIECES.filter((p) => p.label().toLowerCase().includes(q)).map((p) => { const s = byId.has(pieceSkin) ? pieceSkin : "classic"; return { id: "pc:" + s + ":" + p.type, title: tx("{0} 스킨", p.label()), tag: "piece", tagLabel: t("기물") }; }));
  const card = node ? (boxRef) => (
    <SchemSideCard key={node.kind + (node.kind === "piece" ? node.piece : node.set)} boxRef={boxRef} width={290} dock label={byId.get(node.set).label}>
      {node.kind === "piece" ? <PieceCard {...common} type={node.piece} set={byId.get(node.set)} onClose={() => setSel(null)} /> : <SetCard {...common} set={byId.get(node.set)} onClose={() => setSel(null)} />}
    </SchemSideCard>
  ) : null;
  return (
    <>
      <SchematicFrame memKey="dex.skins" layout={layout} vertical={vertical} selId={node ? node.id : null} onSelect={setSel} apiRef={api} card={card}
        plaqueText={{ N: t("스킨 뽑기"), W: t("일반 세트"), E: t("희귀 세트"), S: t("티어 세트") }}
        search={{ placeholder: t("스킨 세트, 기물 검색"), empty: t("일치하는 스킨 없음"), find }}
        renderNode={(n, picked) => {
          const pick = () => setSel(picked ? null : n.id);
          if (n.kind === "hub") return <SetHub {...common} set={byId.get(n.set)} picked={picked} onClick={pick} />;
          if (n.kind === "piece") return <PieceCell {...common} set={byId.get(n.set)} type={n.piece} picked={picked} onClick={pick} />;
          if (n.kind === "board") return <BoardCell {...common} set={byId.get(n.set)} picked={picked} onClick={pick} />;
          return <GachaNode n={n} g={gacha} onOpenSet={(id) => { setSel(null); api.current.flyTo("set:" + id, () => setSel("set:" + id)); }} />;
        }} />
      {gacha.stage}
    </>
  );
}
