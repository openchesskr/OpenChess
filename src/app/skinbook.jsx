// (v0.6.9) 스킨 도감 — (v0.8.8) 회로 모식도(dexSkins.jsx)에 놓이는 블록과 카드. 세트의 여섯 기물(폰·나이트·비숍·룩·퀸·킹)이 한 칸씩 대응하고, 여섯 개를 모두 모으면 보드가 해금된다.
// 등급 이름은 언어와 상관없이 영어(Common·Rare·Epic·Legendary)로 쓴다.
import { Check, Lock } from "../components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { T, BOARD_SKINS, SKIN_SETS, boardSquareBg, BOARD_GLOSS } from "../lib/theme.js";
import { PieceGlyph } from "../components/pieces.jsx";
import { GACHA_POOL, GACHA_RARITY, ownsPiece, ownsBoard, ownedPieceTypes } from "../lib/gacha.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { t, tx, WORD_BREAK } from "../lib/i18n.js";
import { CardHero, Section } from "../components/dexCardKit.jsx";
import { SCHEMATIC_SELECT_GOLD, SCHEMATIC_SELECT_GLOW } from "../lib/schematicGeometry.js";

export const BOOK_PIECES = [
  { type: "P", label: () => t("폰") }, { type: "N", label: () => t("나이트") }, { type: "B", label: () => t("비숍") },
  { type: "R", label: () => t("룩") }, { type: "Q", label: () => t("퀸") }, { type: "K", label: () => t("킹") },
];
// 기본 세트(항상 보유) + 뽑기 세트들 + 그랜드마스터(티어 해금) — 도감에 나오는 순서의 원본(화면은 희귀한 것부터 보여 준다)
export function bookSets() {
  return [
    { id: "classic", label: t("기본"), rarity: "common" },
    { id: "openchess", label: "OpenChess", rarity: "founder", desc: t("OpenChess 초기 개발 단계 기념"), lockedLabel: t("v1.0.0 출시 전 가입자 전용") },
    ...SKIN_SETS.map((s) => ({ ...s, rarity: (GACHA_POOL.find((p) => p.id === s.id) || {}).rarity || "common" })),
    { id: "grandmaster", label: t("그랜드마스터"), rarity: "legend", lockedLabel: t("그랜드마스터 달성 시 해금") },
  ];
}
const none = new Set();
export const ownedSetCount = (owned) => bookSets().filter((s) => ownedPieceTypes(owned || none, s.id).length > 0).length;

const FOUNDER = { label: "Founder", color: "#C08A3E" };   // 뽑기에 없는 기념 스킨(서버 economy_get이 지급)
const rarOf = (rarity) => (rarity === "founder" ? FOUNDER : GACHA_RARITY[rarity] || GACHA_RARITY.common);

/** 등급 표시 — 항상 영어. */
export function RarityTag({ rarity, size = 10, light = false }) {
  const rar = rarOf(rarity);
  if (light) return <span style={{ display: "inline-block", fontSize: size, fontWeight: 800, letterSpacing: 0.6, textTransform: "uppercase", color: "#fff", background: "linear-gradient(rgba(20,12,4,.34),rgba(20,12,4,.34)), " + rar.color, borderRadius: 6, padding: "1px 7px", lineHeight: 1.5 }}>{rar.label}</span>;   // 밝은 바탕(모식도 블록)용
  return <span style={{ fontSize: size, fontWeight: 800, letterSpacing: 0.9, textTransform: "uppercase", color: rar.color, border: "1px solid " + rar.color + "88", background: rar.color + "1F", borderRadius: 6, padding: "1px 7px", lineHeight: 1.5, flexShrink: 0 }}>{rar.label}</span>;
}

// 정사각 타일 — 보유하면 기물, 미보유면 흐린 실루엣 + 자물쇠
function Tile({ set, type, owned, equipped, onClick, label, big = false, glyph }) {
  const rar = rarOf(set.rarity);
  return (
    <button onClick={onClick} disabled={!onClick} aria-label={label} title={label} className={onClick ? "press" : undefined}
      style={{ position: "relative", width: "100%", aspectRatio: "1", padding: 0, borderRadius: big ? 16 : 11, cursor: onClick ? "pointer" : "default", overflow: "hidden", display: "flex", alignItems: "flex-end", justifyContent: "center",
        border: "1px solid " + (equipped ? T.brassHi : owned ? rar.color + "99" : "rgba(255,255,255,.08)"),
        background: owned ? "radial-gradient(90% 80% at 50% 25%, " + rar.color + "40, rgba(10,6,3,.85) 78%)" : "rgba(0,0,0,.35)",
        boxShadow: equipped ? "0 0 0 1px " + T.brassHi + ", 0 0 16px " + rar.color + "88" : "none" }}>
      <span style={{ width: "88%", display: "flex", justifyContent: "center", paddingBottom: "6%", filter: owned ? "none" : "brightness(0) opacity(.28)" }}><PieceGlyph type={type} color="w" size={glyph || (big ? 80 : 40)} pieceSkin={set.id} /></span>
      {!owned && <Lock size={big ? 18 : 13} color="#8B7550" style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)" }} />}
    </button>
  );
}
function BoardTile({ set, owned, n = 4 }) {
  const bsk = BOARD_SKINS[set.id];
  return (
    <span aria-hidden style={{ position: "relative", boxSizing: "border-box", width: "100%", aspectRatio: "1", overflow: "hidden", display: "grid", gridTemplateColumns: "repeat(" + n + ",1fr)", gridTemplateRows: "repeat(" + n + ",1fr)", filter: owned ? "none" : "brightness(.28) saturate(.4)", ...BOARD_GLOSS, border: "2px solid #C49A50", borderImage: "none", borderRadius: n > 4 ? 11 : 16 }}>
      {Array.from({ length: n * n }).map((_, i) => { const r = Math.floor(i / n), c = i % n; return <span key={i} style={boardSquareBg(bsk, (r + c) % 2 === 0, r, c)} />; })}
      {!owned && <Lock size={13} color="#B9A27C" style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)" }} />}
    </span>
  );
}
const PICKED = { boxShadow: "0 0 0 3px " + SCHEMATIC_SELECT_GOLD + ", 0 0 10px 3px " + SCHEMATIC_SELECT_GLOW };
const usable = (owned, set) => ownedPieceTypes(owned, set.id).length > 0 || set.id === "classic";
const isOn = (owned, pieceSkin, set) => pieceSkin === set.id && usable(owned, set);
const lockText = (set) => set.lockedLabel || t("뽑기로 획득");

/* ── 모식도 블록 ── */
/** 세트 판 — 이름·등급·수집 수, 장착 중 표시 */
export function SetHub({ set, owned, pieceSkin, picked, onClick }) {
  const rar = rarOf(set.rarity), n = ownedPieceTypes(owned, set.id).length, on = isOn(owned, pieceSkin, set);
  return (
    <button onClick={onClick} className="press" aria-label={set.label + " " + n + "/6"}
      style={{ position: "relative", width: "100%", height: "100%", boxSizing: "border-box", padding: "0 12px 0 18px", overflow: "hidden", borderRadius: 14, border: "1.5px solid " + (on ? "#B98A34" : "#CDB98E"), background: n ? "linear-gradient(180deg,#FFFDF7,#F3E8D0)" : "#EFE7D6", color: T.ink, cursor: "pointer", textAlign: "left", fontFamily: SITE_FONT, boxShadow: "0 2px 6px rgba(60,40,20,.16)", ...(picked ? PICKED : null) }}>
      <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 8, background: rar.color }} />
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 16.5, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{set.label}</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: n === 6 ? "#7A5516" : T.inkSoft, fontVariantNumeric: "tabular-nums" }}>{n}/6</span>
      </span>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginTop: 7 }}>
        <RarityTag rarity={set.rarity} size={10.5} light />
        {on && <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 12, fontWeight: 800, color: "#7A5516" }}><Check size={13} />{t("장착중")}</span>}
      </span>
    </button>
  );
}
const cellWrap = (picked) => ({ display: "block", width: "100%", height: "100%", borderRadius: 16, background: "#EFE4CB", ...(picked ? PICKED : { boxShadow: "0 2px 6px rgba(60,40,20,.28)" }) });
export function PieceCell({ set, type, owned, pieceSkin, picked, onClick }) {
  const o = ownsPiece(owned, set.id, type), p = BOOK_PIECES.find((x) => x.type === type);
  return <span style={cellWrap(picked)}><Tile set={set} type={type} owned={o} equipped={o && isOn(owned, pieceSkin, set)} big glyph={64} label={set.label + " " + p.label()} onClick={onClick} /></span>;
}
export function BoardCell({ set, owned, picked, onClick }) {
  const label = set.label + " " + t("보드");
  return <button onClick={onClick} aria-label={label} title={label} className="press" style={{ ...cellWrap(picked), padding: 0, border: "none", background: "none", cursor: "pointer" }}><BoardTile set={set} owned={ownsBoard(owned, set.id)} /></button>;
}

/* ── 카드 ── */
const goldBtn = { width: "100%", marginTop: 12, padding: "9px 0", borderRadius: 10, border: "none", background: "linear-gradient(180deg,#F3D58B,#D9A93F)", color: "#241509", fontSize: 12.5, fontWeight: 900, cursor: "pointer", fontFamily: SITE_FONT };
const stateBox = { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 12, padding: "9px 0", borderRadius: 10, fontSize: 12.5, fontWeight: 800, fontFamily: SITE_FONT };
/** 세트 카드 — 보드 미리보기, 기물 6칸, 장착 버튼, 세트 수집 현황 */
export function SetCard({ set, owned, pieceSkin, onEquipSet, onClose }) {
  const types = ownedPieceTypes(owned, set.id), board = ownsBoard(owned, set.id), sets = bookSets(), full = sets.filter((s) => ownsBoard(owned, s.id)).length;
  return (
    <>
      <CardHero kind="skin" eyebrow={rarOf(set.rarity).label} title={set.label} chips={[types.length + "/6"]} onClose={onClose} />
      {set.id === "openchess" && <div style={{ marginBottom: 10, fontSize: 13, fontWeight: 700, lineHeight: 1.5, color: T.ink, fontFamily: SITE_FONT, wordBreak: WORD_BREAK }}>{set.desc}</div>}
      {isOn(owned, pieceSkin, set) ? <div style={{ ...stateBox, marginTop: 0, border: "1px solid " + T.brass, color: "#7A5516" }}><Check size={14} />{t("장착중")}</div>
        : usable(owned, set) ? <button onClick={() => onEquipSet(set.id)} className="press" style={{ ...goldBtn, marginTop: 0 }}>{t("세트 장착하기")}</button>
          : <div style={{ ...stateBox, marginTop: 0, border: "1px dashed #C9B58C", color: T.inkSoft }}><Lock size={12} />{lockText(set)}</div>}
      <Section title={t("기물")} aside={types.length + "/6"}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7 }}>{BOOK_PIECES.map((p) => <Tile key={p.type} set={set} type={p.type} owned={types.includes(p.type)} label={p.label()} big glyph={54} />)}</div>
      </Section>
      <Section title={t("보드")} aside={board ? t("해금됨") : null}><BoardTile set={set} owned={board} n={8} /></Section>
      <Section title={t("세트 수집 현황")} aside={full + "/" + sets.length}>
        <div style={{ height: 6, borderRadius: 999, background: "rgba(90,58,20,.16)", overflow: "hidden" }}><div className="oc-grow" style={{ width: (100 * full / sets.length) + "%", height: "100%", background: "linear-gradient(90deg,#F2D77F,#B98A34)" }} /></div>
      </Section>
    </>
  );
}
/** 기물 카드 — 고른 기물 하나를 세트별로 모아 보여 준다. 가진 칸을 누르면 그 세트를 장착한다. */
export function PieceCard({ type, set: from, owned, pieceSkin, onEquipSet, onClose }) {
  const p = BOOK_PIECES.find((x) => x.type === type), sets = [from, ...bookSets().filter((s) => s.id !== from.id).reverse()], got = sets.filter((s) => ownsPiece(owned, s.id, type)).length;
  return (
    <>
      <CardHero kind="skin" eyebrow={t("기물 도감")} title={tx("{0} 스킨", p.label())} chips={[got + "/" + sets.length]} onClose={onClose} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px 8px" }}>
        {sets.map((s) => {
          const o = ownsPiece(owned, s.id, type);
          return (
            <div key={s.id} style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <Tile set={s} type={type} owned={o} equipped={o && isOn(owned, pieceSkin, s)} big glyph={58} label={s.label} onClick={o ? () => onEquipSet(s.id) : undefined} />
              <div style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: o ? T.ink : T.inkSoft, lineHeight: 1.25, fontFamily: SITE_FONT, overflow: "hidden", textOverflow: "ellipsis" }}>{s.label}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
