// (v0.9.1, 사용자 확정 시안) 채팅 대화 목록의 부품 — 사진 없는 사람의 색, 마지막 메시지 미리보기, 시간, 검색 칸, 새 대화의 친구 고르기.
//  목록의 자료와 동작(고정·알림·삭제·열기)은 app/social.jsx의 ChatsModal이 맡는다.
import { chatBodyText } from "../lib/blindNotice.js";
import React, { useEffect, useState } from "react";
import { t, fmtDateOnly } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "./engineLines.jsx";
import { LoadingRows } from "./motionKit.jsx";
import { BarChart3, Brain, Dices, Gem, Plus, Puzzle, Search, Smile, Swords, Trophy, Users, X } from "./ocIcons.jsx";
import { listTimeOf, nameMatches, peerTone, roomPreview } from "../lib/chatRoomView.js";
import { friendEdges, OnlineDot, usePresenceMap, usersProfiles } from "../app/common.jsx";

export const peerName = (pub, username) => (pub && (pub.nickname || pub.displayId)) || username || "";

/** 프로필 사진. 없으면 이름 첫 글자를 그 사람의 색(아이디로 정해져 늘 같다) 위에 쓴다. */
export function PeerAvatar({ id, name, photo, size = 48, radius, lastSeenMs, dot }) {
  const r = radius || Math.round(size * .3), [hi, lo] = peerTone(id);
  return (
    <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
      {photo ? <img src={photo} alt="" style={{ width: size, height: size, borderRadius: r, objectFit: "cover", border: "1px solid #C9B58C", boxSizing: "border-box" }} />
        : <span style={{ width: size, height: size, borderRadius: r, background: "linear-gradient(145deg," + hi + "," + lo + ")", color: "#FFF8E8", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: Math.round(size * .39) }}>{(Array.from(name || "?")[0] || "?").toUpperCase()}</span>}
      <OnlineDot lastSeenMs={lastSeenMs} overlay size={dot || Math.max(9, Math.round(size * .25))} />
    </span>
  );
}

const ICONS = { puzzle: Puzzle, legacy: Gem, review: BarChart3, invite: Swords, reward: Trophy, poll: BarChart3, cobo: Users, quiz: Brain, roulette: Dices, emoji: Smile };
const TEXTS = {
  puzzle: (m) => t("퍼즐 #{0} 공유", m.puzzle_no), legacy: () => t("유산 카드 공유"), review: () => t("대국 리뷰 공유"), invite: () => t("실시간 대국 신청"),
  reward: (m, mine) => t("함께 해결, 공유 보상 XP +{0}", (mine && m.share_reward.solver) || m.share_reward.amount),
  poll: () => t("투표: 여기서 뭐 둘래?"), cobo: () => t("같이 보기 보드 초대"), quiz: () => t("최선의 수 퀴즈"), roulette: () => t("오프닝 룰렛"), emoji: () => t("이모티콘"), text: (m) => chatBodyText(m.body) || "",
};
/** 마지막 메시지 한 줄. 내가 보낸 것은 "나: "로 시작한다(함께 받은 보상 알림은 제외). */
export function RoomPreview({ m, myUid, unread }) {
  const { kind, mine } = roomPreview(m, myUid), Ic = ICONS[kind], text = TEXTS[kind](m, m.from_uid === myUid);
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, flex: 1, fontSize: 13, color: unread ? T.ink : T.inkSoft, fontWeight: unread ? 700 : 500 }}>
      {Ic && <Ic size={13} style={{ color: "#A8842F", flexShrink: 0 }} />}
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{mine ? t("나: {0}", text) : text}</span>
    </span>
  );
}

export function listTime(iso) {
  const [k, n] = listTimeOf(iso, Date.now());
  return k === "now" ? t("방금") : k === "min" ? t("{0}분", n) : k === "hour" ? t("{0}시간", n) : k === "yesterday" ? t("어제") : fmtDateOnly(iso, k === "year" ? { year: "numeric", month: "numeric", day: "numeric" } : { month: "short", day: "numeric" });
}

export function ListSearch({ value, onChange, placeholder, autoFocus }) {
  return (
    <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, padding: "0 10px", height: 38, borderRadius: 11, background: "rgba(255,253,246,.75)", border: "1px solid #DCCBA8", boxSizing: "border-box" }}>
      <Search size={14} style={{ color: T.inkSoft, flexShrink: 0 }} />
      {/* 16px보다 작으면 iOS가 입력할 때 화면을 확대한다 */}
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoFocus={autoFocus} style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 16, color: T.ink, fontFamily: SITE_FONT, padding: 0 }} />
      {value && <button onClick={() => onChange("")} aria-label={t("지우기")} className="press" style={{ border: "none", background: "none", padding: 4, cursor: "pointer", color: T.inkSoft, display: "inline-flex" }}><X size={13} /></button>}
    </span>
  );
}
export const NewChatButton = ({ onClick, size = 38 }) => <button onClick={onClick} aria-label={t("새 대화")} title={t("새 대화")} className="press" style={{ width: size, height: size, borderRadius: Math.round(size * .29), background: T.ebony2, color: T.ivoryHi, border: "1px solid #000", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Plus size={Math.round(size * .42)} /></button>;

/** 새 대화 — 친구 목록에서 고르면 그 사람과의 대화가 열린다. */
export function FriendPicker({ myUid, q, onPick }) {
  const [friends, setFriends] = useState(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const ids = (await friendEdges()).filter((e) => e.status === "accepted" && (e.from_uid === myUid || e.to_uid === myUid)).map((e) => (e.from_uid === myUid ? e.to_uid : e.from_uid));
      const pm = ids.length ? await usersProfiles(ids) : {};
      if (!off) setFriends(ids.filter((id) => pm[id]).map((uid) => ({ uid, username: pm[uid].username, pub: pm[uid].pub || {} })).sort((a, b) => peerName(a.pub, a.username).localeCompare(peerName(b.pub, b.username))));
    })();
    return () => { off = true; };
  }, [myUid]);
  const presence = usePresenceMap(React.useMemo(() => (friends || []).map((f) => f.uid), [friends]));
  if (friends == null) return <div style={{ padding: "4px 16px" }}><LoadingRows lines={4} label={t("불러오는 중…")} height={46} gap={8} /></div>;
  const shown = friends.filter((f) => nameMatches(q, [f.pub.nickname, f.pub.displayId, f.username]));
  if (!shown.length) return <ListEmpty>{friends.length ? t("검색 결과 없음") : t("친구를 추가하면 여기서 대화를 시작할 수 있음")}</ListEmpty>;
  return shown.map((f) => (
    <button key={f.uid} onClick={() => onPick({ uid: f.uid, username: f.pub.displayId || f.username || "", photo: f.pub.photo || null })} className="press" style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "9px 16px", border: "none", background: "transparent", cursor: "pointer", textAlign: "left" }}>
      <PeerAvatar id={f.uid} name={peerName(f.pub, f.username)} photo={f.pub.photo} size={42} lastSeenMs={presence[f.uid]} />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 14.5, fontWeight: 800, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{peerName(f.pub, f.username)}</span>
        <span style={{ display: "block", fontSize: 12, color: T.inkSoft, fontFamily: SITE_FONT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{f.pub.displayId || f.username}</span>
      </span>
    </button>
  ));
}
export const ListEmpty = ({ children }) => <div style={{ fontSize: 13, lineHeight: 1.6, color: T.inkSoft, padding: "28px 20px", textAlign: "center" }}>{children}</div>;
