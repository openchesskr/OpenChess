// (v0.9.1, 사용자 확정 시안) 채팅방 화면의 부품 — 위쪽 상태 줄, 날짜 구분, 시각과 읽음, 새 메시지 버튼, 여러 줄 입력 칸.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { t, fmtDate, fmtDateOnly } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "./engineLines.jsx";
import { ModeIcon } from "./modeIcons.jsx";
import { BarChart3, BookOpen, CalendarDays, ChevronDown, Cpu, GraduationCap, Puzzle, Search, Send, Swords } from "./ocIcons.jsx";
import { freshActivity } from "../lib/myActivity.js";
import { dayGapOf } from "../lib/chatRoomView.js";
import { sbSelect } from "../lib/supabaseClient.js";
import { ONLINE_WINDOW_MS, relTimeFromMs, useRealtimeTable } from "../app/common.jsx";

const ACTS = {
  puzzle: [Puzzle, () => t("퍼즐 푸는 중")], daily: [CalendarDays, () => t("일일 퍼즐 푸는 중")], lesson: [GraduationCap, () => t("레슨 배우는 중")],
  review: [BarChart3, () => t("대국 리뷰 보는 중")], analysis: [Search, () => t("포지션 분석하는 중")], dex: [BookOpen, () => t("도감 보는 중")],
  bot: [Cpu, () => t("봇과 대국 중")], pvp: [Swords, () => t("실시간 대국 중")], deckmate: ["deckmate", () => t("데크메이트 하는 중")],
  coord: ["coord", () => t("좌표 인지 게임 하는 중")], knight: ["knight", () => t("나이트 레이스 하는 중")], attack: ["attack", () => t("무한 체크메이트 게임 하는 중")], rush: ["rush", () => t("백랭크 러시아워 하는 중")],
};
export const ACTIVITY_VIEW_KEYS = Object.keys(ACTS);

/** 상대가 지금 하는 일(종류 이름 | null). 친구가 아니거나 차단한 사이면 서버가 빈 결과를 준다. */
function usePeerActivity(uid, online) {
  const [row, setRow] = useState(null);
  const load = useCallback(async () => { if (!uid) return; try { const r = await sbSelect("presence_activity?uid=eq." + uid + "&select=kind,updated_at&limit=1"); setRow((r && r[0]) || null); } catch { setRow(null); } }, [uid]);
  useEffect(() => { setRow(null); load(); }, [load]);
  useRealtimeTable("presence_activity", uid ? "uid=eq." + uid : null, (p) => (p && p.new && "kind" in p.new ? setRow(p.new) : load()), !!uid && online, 30000);
  return online ? freshActivity(row, Date.now()) : null;
}
/** 이름 아래 한 줄: 하는 일(아이콘과 함께), 없으면 "온라인", 접속 중이 아니면 최근 활동 시각. */
export function PeerStatus({ uid, lastSeenMs }) {
  const online = !!lastSeenMs && Date.now() - lastSeenMs < ONLINE_WINDOW_MS, kind = usePeerActivity(uid, online);
  const [Ic, label] = (kind && ACTS[kind]) || [];
  const text = label ? label() : online ? t("온라인") : lastSeenMs ? t("최근 활동 : {0}", relTimeFromMs(lastSeenMs)) : "";
  return (
    <span data-peer-status={kind || (online ? "online" : "off")} style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, minHeight: 17, marginTop: 1, fontSize: 12, fontWeight: 700, color: kind ? "#7A5A1E" : online ? "#2F7D3B" : T.inkSoft }}>
      {Ic && (typeof Ic === "string" ? <ModeIcon mode={Ic} size={15} style={{ flexShrink: 0 }} /> : <Ic size={14} style={{ color: "#A8842F", flexShrink: 0 }} />)}
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</span>
    </span>
  );
}

export function DayMark({ iso }) {
  const [gap, sameYear] = dayGapOf(iso, Date.now());
  return <div style={{ alignSelf: "center", margin: "12px 0 6px", padding: "3px 12px", borderRadius: 999, background: "rgba(196,154,80,.2)", fontSize: 11.5, fontWeight: 700, color: "#7A6650" }}>
    {gap === 0 ? t("오늘") : gap === 1 ? t("어제") : fmtDateOnly(iso, { ...(sameYear ? null : { year: "numeric" }), month: "long", day: "numeric", weekday: "short" })}</div>;
}
/** 이어진 메시지의 마지막에만 붙는 시각. 읽힌 내 메시지는 위에 "읽음". */
export function MsgTime({ iso, read, row }) {
  return <span style={{ display: "flex", flexDirection: row ? "row" : "column", gap: row ? 5 : 0, alignItems: read && !row ? "flex-end" : "center", flexShrink: 0, fontSize: 11, lineHeight: 1.3, color: "#7A6650", fontFamily: SITE_FONT, whiteSpace: "nowrap" }}>
    {read && <b style={{ fontWeight: 800, color: "#8A6A2F" }}>{t("읽음")}</b>}{fmtDate(iso, { hour: "numeric", minute: "2-digit" })}</span>;
}
/** 지난 대화를 보는 동안 맨 아래로 내려가는 버튼. 그사이 온 상대 메시지 수를 함께 적는다. */
export function ToBottomButton({ count, onClick }) {
  return (
    <button onClick={onClick} aria-label={count ? undefined : t("맨 아래로")} className="press" style={{ position: "absolute", right: 14, bottom: 12, zIndex: 20, minWidth: 36, height: 36, padding: count ? "0 14px 0 11px" : 0, borderRadius: 999, border: "none", background: "#2E1B10", color: T.ivoryHi, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 12.5, fontWeight: 800, boxShadow: "0 6px 16px -6px rgba(0,0,0,.6)", cursor: "pointer" }}>
      <ChevronDown size={14} />{count > 0 && t("새 메시지 {0}", count)}
    </button>
  );
}

const MAX_H = 132;   // 약 다섯 줄, 그 뒤로는 칸 안에서 스크롤
/** 여러 줄 입력 칸. onSend가 Enter로 불릴지는 onKeyDown(부르는 쪽)이 정한다. children은 칸 안 오른쪽 아래(이모티콘 버튼). */
export function GrowInput({ value, onChange, onKeyDown, placeholder, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = "auto"; const h = el.scrollHeight; el.style.height = Math.min(MAX_H, h) + "px"; el.style.overflowY = h > MAX_H ? "auto" : "hidden"; }, [value]);
  return (
    <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "flex-end", background: "#fff", border: "1px solid #DCCBA8", borderRadius: 20, padding: "0 4px 0 14px", boxSizing: "border-box" }}>
      {/* 16px보다 작으면 iOS가 입력할 때 화면을 확대한다 */}
      <textarea ref={ref} rows={1} value={value} onChange={onChange} onKeyDown={onKeyDown} placeholder={placeholder} aria-label={placeholder}
        style={{ flex: 1, minWidth: 0, display: "block", resize: "none", border: "none", outline: "none", background: "transparent", padding: "8px 0", margin: 0, fontSize: 16, lineHeight: "22px", color: T.ink, fontFamily: SITE_FONT, boxSizing: "border-box" }} />
      {children}
    </span>
  );
}
export function SendButton({ disabled, editing, onClick }) {
  // onMouseDown을 막아 입력 칸의 초점을 지킨다 — 휴대폰에서 보낼 때마다 자판이 내려가지 않는다
  return <button onClick={onClick} onMouseDown={(e) => e.preventDefault()} disabled={disabled} aria-label={editing ? t("수정") : t("전송")} title={editing ? t("수정") : t("전송")} className="press"
    style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 999, border: "none", background: "#2E1B10", color: T.ivoryHi, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1 }}><Send size={16} /></button>;
}
