// (v0.8.9, 사용자 요청) 유산 해설 말풍선 — 유산 주인이 백이면 MILKU, 흑이면 KOKOA가 유산 수를 설명한다.
//  글은 /review 코치와 같은 것: 등급 문구(app/reviewCoachCopy.js) + 그 수가 하는 일(MEC 사실, common.jsx mecFacts). 엔진 없이 바로 나온다.
import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { Mascot, mecFacts } from "../app/common.jsx";
import { reviewCoachCopy } from "../app/reviewCoachCopy.js";
import { displaySans } from "../lib/chessRules.js";
import { WORD_BREAK } from "../lib/i18n.js";
import { SITE_FONT } from "./engineLines.jsx";
import { LEGACY_INK, LEGACY_SOFT, LEGACY_LINE } from "./legacyKit.jsx";

const BG = "#FBF5E8";
/** 유산 주인 진영 → 해설하는 마스코트 */
export const legacyCoachOf = (side) => (side === "b" ? "kokoa" : "milku");
export default function LegacyCommentary({ entry, kind, root }) {
  const { sans, moveIndex, side } = entry;
  const copy = useMemo(() => {
    const before = sans.slice(0, moveIndex), san = displaySans(root, sans.slice(0, moveIndex + 1))[moveIndex], turn = root ? root.turn : "w", white = (turn === "w") === (moveIndex % 2 === 0);
    let facts = [];   // 체크메이트 설명은 기보의 #으로 알아보므로 기호를 채워 넘긴다
    try { facts = mecFacts(before, san, white ? "w" : "b", kind, san, undefined, null, root, sans.slice(moveIndex + 1)) || []; } catch { /* 설명할 사실이 없으면 등급 문구만 */ }
    return reviewCoachCopy({ san, kind, white, ply: moveIndex }, null, null, facts, null);
  }, [entry, kind, root]);   // eslint-disable-line react-hooks/exhaustive-deps
  const name = legacyCoachOf(side);
  return (
    <motion.div data-legacy-coach={name} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} style={{ display: "flex", alignItems: "flex-start", gap: 12, margin: "4px 0 8px", fontFamily: SITE_FONT }}>
      <div style={{ flexShrink: 0, width: 58, textAlign: "center" }}>
        <Mascot name={name} emotion={copy.mascot[1]} size={58} />
        <div style={{ marginTop: 2, fontSize: 10, fontWeight: 900, letterSpacing: ".04em", color: LEGACY_SOFT }}>{name.toUpperCase()}</div>
      </div>
      <div style={{ position: "relative", flex: 1, minWidth: 0, padding: "9px 12px 10px", borderRadius: 12, background: BG, border: "1px solid " + LEGACY_LINE }}>
        <span aria-hidden="true" style={{ position: "absolute", left: -6, top: 22, width: 10, height: 10, background: BG, borderLeft: "1px solid " + LEGACY_LINE, borderBottom: "1px solid " + LEGACY_LINE, transform: "rotate(45deg)" }} />
        <div style={{ fontSize: 13, fontWeight: 900, color: LEGACY_INK, lineHeight: 1.35 }}>{copy.headline}</div>
        <p style={{ margin: "4px 0 0", fontSize: 12.5, fontWeight: 600, color: "#4A3826", lineHeight: 1.55, wordBreak: WORD_BREAK }}>{copy.body}{copy.mecLine ? " " + copy.mecLine : ""}</p>
      </div>
    </motion.div>
  );
}
