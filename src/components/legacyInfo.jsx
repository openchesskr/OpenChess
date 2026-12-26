// (v0.9.0, 사용자 요청) 유산·대국 상세 화면의 2페이지(데스크톱 오른쪽) — 그 유산·대국에 관한 정보. 1페이지는 재생기(legacyPlayer.jsx).
//  · 유산: 등급·유산 수·진영·오프닝·주인·날짜, 전체 기보(유산 수 강조)
//  · 대국: 백·흑·결과·오프닝·수·시작 위치, 양쪽 기록(잡기·체크·캐슬링·승격)
//  · 저장된 등급(kinds)이 있으면 둘 다 수 등급별 개수
import React, { useMemo } from "react";
import { t, fmtDateOnly } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
import { QCOLOR } from "../lib/moveKinds.js";
import { badgeIcon, QLABEL } from "./badges.jsx";
import { PieceGlyph } from "./pieces.jsx";
import { moveNumber as moveNumberAt, plyIsWhite } from "../lib/chessRules.js";
import { entryRoot } from "../lib/legacyEntry.js";
import { openingNameOf } from "../app/common.jsx";
import { LEGACY_LINE, LEGACY_SOFT, legacyColor, LegacyCard, LegacyHeading } from "./legacyKit.jsx";
import { InfoRow } from "./infoRow.jsx";

const KIND_ORDER = ["brilliant", "only", "best", "excellent", "good", "book", "inaccuracy", "mistake", "blunder"];
const count = (sans, turn, white, re) => sans.reduce((n, s, i) => n + (plyIsWhite(i, turn) === white && re.test(s) ? 1 : 0), 0);
const SubTitle = ({ children }) => <div style={{ fontSize: 13, fontWeight: 900, margin: "18px 0 8px" }}>{children}</div>;
const Side = ({ white, name }) => <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><PieceGlyph type="K" color={white ? "w" : "b"} size={22} />{name || (white ? t("백") : t("흑"))}</span>;

const castleSide = (sans, turn, white) => {
  const m = sans.find((san, i) => plyIsWhite(i, turn) === white && /^O-O/.test(san));
  return m ? (/^O-O-O/.test(m) ? t("퀸사이드") : t("킹사이드")) : t("없음");
};
export function LegacyInfo({ kind, entry, owner = "", onOwner, likes = null, reposts = null, footer = null, style }) {
  const isGame = kind === "game", root = useMemo(() => entryRoot(entry), [entry]), turn = root ? root.turn : "w";
  const { sans, moveIndex } = entry, m = entry.meta || {};
  const opening = useMemo(() => (root ? null : openingNameOf(sans)), [sans, root]);
  const kinds = useMemo(() => {
    const c = {}; (entry.kinds || []).forEach((k) => { if (QCOLOR[k]) c[k] = (c[k] || 0) + 1; });
    return Object.keys(c).sort((a, b) => (KIND_ORDER.indexOf(a) + 1 || 99) - (KIND_ORDER.indexOf(b) + 1 || 99)).map((k) => [k, c[k]]);
  }, [entry.kinds]);
  const table = isGame ? [[t("잡은 횟수"), /x/], [t("체크"), /[+#]/], [t("승격"), /=/]].map(([label, re]) => [label, count(sans, turn, true, re), count(sans, turn, false, re)]) : null;
  // (사용자 요청) 캐슬링은 한 대국에 한 번뿐이라 횟수 대신 어느 쪽으로 했는지 적는다
  if (table) table.splice(2, 0, [t("캐슬링"), castleSide(sans, turn, true), castleSide(sans, turn, false)]);
  const rows = [
    isGame && [t("백"), <Side white name={m.white} />],
    isGame && [t("흑"), <Side name={m.black} />],
    isGame && [t("결과"), m.result && m.result !== "*" ? m.result : t("기록 없음")],
    !isGame && [t("수 등급"), <span style={{ color: legacyColor(kind) }}>{QLABEL[kind] || kind}</span>],
    !isGame && [t("유산 수"), moveNumberAt(moveIndex, turn) + sans[moveIndex]],
    !isGame && [t("진영"), <Side white={plyIsWhite(moveIndex, turn)} />],
    opening && [t("오프닝"), opening],
    [t("전체 길이"), t("{0}수", Math.ceil((sans.length + (turn === "b" ? 1 : 0)) / 2))],
    root && [t("시작 위치"), t("직접 정한 포지션")],
    owner && [t("게시한 사람"), onOwner ? <button type="button" onClick={onOwner} className="press" style={{ border: "none", background: "none", padding: 0, font: "inherit", color: "#8A6A18", cursor: "pointer" }}>{owner}</button> : owner],
    entry.savedAt && [t("게시한 날"), fmtDateOnly(entry.savedAt, { year: "numeric", month: "2-digit", day: "2-digit" })],
    likes != null && [t("좋아요"), likes],
    reposts != null && [t("리포스트"), reposts],
  ].filter(Boolean);
  return (
    <LegacyCard style={{ display: "flex", flexDirection: "column", ...style }} head={<LegacyHeading title={isGame ? t("대국 정보") : t("유산 정보")} />}>
      <div style={{ padding: "0 16px 16px", flex: "1 1 auto", display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div>{rows.map(([label, v], i) => <InfoRow key={label + i} label={label} last={i === rows.length - 1}>{v}</InfoRow>)}</div>
        {table && <>
          <SubTitle>{t("대국 기록")}</SubTitle>
          <div style={{ borderRadius: 10, border: "1px solid " + LEGACY_LINE, background: "#FBF5E8", padding: "2px 14px" }}>
            {table.map(([label, w, b], i) => (
              <div key={label} style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", height: 38, borderTop: i ? "1px solid rgba(122,102,72,.18)" : "none", fontSize: 14, fontWeight: 900 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><PieceGlyph type="K" color="w" size={20} />{w}</span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: LEGACY_SOFT }}>{label}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>{b}<PieceGlyph type="K" color="b" size={20} /></span>
              </div>
            ))}
          </div>
        </>}
        {kinds.length > 0 && <>
          <SubTitle>{t("수 등급 분포")}</SubTitle>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px" }}>
            {kinds.map(([k, n]) => (
              <span key={k} title={QLABEL[k]} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 800 }}>
                <span style={{ width: 20, height: 20, borderRadius: "50%", background: QCOLOR[k], color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{badgeIcon(k, 16)}</span>{n}
              </span>
            ))}
          </div>
        </>}
        {!isGame && <>
          <SubTitle>{t("전체 기보")}</SubTitle>
          <div style={{ flex: "1 1 120px", minHeight: 96, maxHeight: 260, overflowY: "auto", overscrollBehavior: "contain", padding: "8px 10px", borderRadius: 10, background: "#FBF5E8", border: "1px solid " + LEGACY_LINE, display: "flex", flexWrap: "wrap", alignContent: "flex-start", gap: "3px 6px", fontSize: 13, fontWeight: 700, color: T.ink }}>
            {sans.map((san, i) => {
              const hero = i === moveIndex;
              return <span key={i} style={{ padding: "1px 5px", borderRadius: 5, ...(hero ? { background: legacyColor(kind), color: "#fff", fontWeight: 900 } : null) }}>{(plyIsWhite(i, turn) || i === 0) && <span style={{ color: hero ? "inherit" : LEGACY_SOFT }}>{moveNumberAt(i, turn)}</span>}{san}</span>;
            })}
          </div>
        </>}
        {footer}
      </div>
    </LegacyCard>
  );
}
