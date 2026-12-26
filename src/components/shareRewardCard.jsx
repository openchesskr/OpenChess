// (v0.9.1, 사용자 요청) 공유 퍼즐 보상 알림 — 공유한 사람과 푼 사람이 함께 추가 XP를 받았다는 채팅 카드.
//  · 대화 가운데에 놓이는 어두운 나무색 카드. 장식 없이 가는 황동 선과 글자 크기 차이로만 꾸민다(이모티콘·보석 없음, 사용자 결정).
//  · 공유 한 번에 카드 하나 — 라인을 더 풀면 서버가 같은 메시지의 XP를 올리고, 바뀐 숫자가 아래에서 올라온다.
import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { t } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "./engineLines.jsx";
import { ChevronRight } from "./ocIcons.jsx";

const LINE = "rgba(236,203,134,.2)", SOFT = "#B79F78";
function Person({ name, photo, role, xp }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 11, padding: "10px 0" }}>
      {photo ? <img src={photo} alt="" style={{ width: 34, height: 34, borderRadius: 10, objectFit: "cover", flexShrink: 0 }} />
        : <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, background: "#4A3220", color: T.brassHi, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 800 }}>{(name || "?")[0].toUpperCase()}</span>}
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 800, color: T.ivoryHi, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
        <span style={{ display: "block", marginTop: 1, fontSize: 10.5, fontWeight: 600, color: SOFT }}>{role}</span>
      </span>
      {xp != null && (
        <span style={{ display: "inline-flex", alignItems: "baseline", gap: 3, flexShrink: 0, overflow: "hidden", fontVariantNumeric: "tabular-nums" }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={xp} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0 }} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }} style={{ display: "inline-block", fontSize: 21, fontWeight: 800, letterSpacing: "-.02em", lineHeight: 1.2, color: T.brassHi }}>+{xp}</motion.span>
          </AnimatePresence>
          <span style={{ fontSize: 10, fontWeight: 700, color: SOFT }}>XP</span>
        </span>
      )}
    </span>
  );
}
/** reward: chat_messages.share_reward, sharer·solver: { name, photo }. v0.9.1 전에 온 알림에는 solver(푼 사람 XP)·lines가 없다 — 있는 값만 보여 준다. */
export function ShareRewardCard({ reward, sharer, solver, puzzleName, onOpen }) {
  const num = (v) => (Number(v) > 0 ? Number(v) : null), lines = num(reward.lines);
  return (
    <button type="button" onClick={onOpen} className="press" data-share-reward="" style={{ width: 268, maxWidth: "100%", padding: 0, textAlign: "left", cursor: "pointer", borderRadius: 16, border: "none", background: "linear-gradient(155deg,#38261A 0%,#231509 62%)", boxShadow: "inset 0 0 0 1px " + LINE + ", 0 12px 26px -16px rgba(36,21,9,.85)", color: T.ivoryHi, fontFamily: SITE_FONT }}>
      <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, padding: "13px 16px 5px" }}>
        <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: "-.01em" }}>{t("함께 해결")}</span>
        {lines && <span style={{ fontSize: 10.5, fontWeight: 700, color: SOFT }}>{t("라인 {0}개", lines)}</span>}
      </span>
      <span style={{ display: "block", padding: "0 16px" }}>
        <Person {...sharer} role={t("퍼즐을 공유")} xp={num(reward.amount)} />
        <span style={{ display: "block", height: 1, background: LINE }} />
        <Person {...solver} role={t("퍼즐을 해결")} xp={num(reward.solver)} />
      </span>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "9px 12px 10px 16px", borderTop: "1px solid " + LINE, fontSize: 11.5, fontWeight: 700, color: "#DCC8A2" }}>
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{puzzleName || t("퍼즐 #{0}", reward.no)}</span>
        <ChevronRight size={14} color={SOFT} style={{ flexShrink: 0 }} />
      </span>
    </button>
  );
}
