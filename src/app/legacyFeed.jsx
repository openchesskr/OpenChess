// 유산·대국 게시물 공통 동작(좋아요·리포스트·공유 시트)과 공유 링크 페이지(LegacyPostPage). 피드 카드는 socialFeed.jsx, 재생기는 components/legacyPlayer.jsx.
// (v0.8.8) 쓰지 않던 옛 가로 스크롤 피드(LegacyFeed·PostCard, 남색 카드)는 지웠다.
import React, { useState, useEffect, useRef, useContext } from "react";
import { Heart, Send, Repeat2, X } from "../components/ocIcons.jsx";
import { SB_ON, sbSelect, sbRpc } from "../lib/supabaseClient.js";
import { LegacyPlayer, LegacyPanes, LEGACY_SCROLL_BOX, legacyHeadOf, legacyCloseBtn, LEGACY_CARD_W } from "../components/legacyPlayer.jsx";
import { LegacyCard, LegacyHeading, LEGACY_INK, LEGACY_SOFT, LEGACY_LINE } from "../components/legacyKit.jsx";
import { LegacyInfo } from "../components/legacyInfo.jsx";
import { SITE_URL } from "../lib/siteConfig.js";
import { shareLink } from "../lib/shareLang.js";
import { normalizeLegacyEntry } from "../lib/legacyEntry.js";
import { T } from "../lib/theme.js";
import { t, fmtDateOnly } from "../lib/i18n.js";
import { LEGACY_TYPES, postTypeInfo } from "./common.jsx";
import { SITE_FONT } from "../components/engineLines.jsx";
import { legacyLikeCounts, legacyLikedSlots, legacyLikeToggle } from "./profile.jsx";
import { LegacyShareSheet, legacyShareSend } from "./social.jsx";
import { FriendSharePane } from "../components/friendSharePane.jsx";
import { isSaved, kindOfPost, legacyPath } from "../lib/legacyPosts.js";
import { LegacyActionsCtx } from "./legacyCtx.js";

/* App이 내려 주는 동작 Context는 legacyCtx.js(v0.7.9, 첫 화면 번들 분할) — 기존 import 경로를 위해 다시 내보낸다. */
export { LegacyActionsCtx };

/* 주인(ownerUid)의 게시물별 좋아요 수·내가 누른 것·토글(로그인했을 때만). 피드와 링크 페이지가 같이 쓴다. */
function useLegacyLikes(ownerUid, viewerUid) {
  const [counts, setCounts] = useState({}), [liked, setLiked] = useState(new Set());
  const inflight = useRef(new Set());
  useEffect(() => {
    let off = false; setCounts({}); setLiked(new Set());
    if (!ownerUid) return undefined;
    (async () => { const [c, l] = await Promise.all([legacyLikeCounts(ownerUid), legacyLikedSlots(ownerUid, viewerUid)]); if (!off) { setCounts(c); setLiked(l); } })();
    return () => { off = true; };
  }, [ownerUid, viewerUid]);
  const toggle = viewerUid && ownerUid ? (id) => {
    if (inflight.current.has(id)) return; inflight.current.add(id);
    const was = liked.has(id);
    setLiked((s) => { const n = new Set(s); if (was) n.delete(id); else n.add(id); return n; });
    setCounts((m) => ({ ...m, [id]: Math.max(0, (m[id] || 0) + (was ? -1 : 1)) }));
    legacyLikeToggle(ownerUid, id, viewerUid).then((r) => {
      if (!r) { setLiked((s) => { const n = new Set(s); if (was) n.add(id); else n.delete(id); return n; }); setCounts((m) => ({ ...m, [id]: Math.max(0, (m[id] || 0) + (was ? 1 : -1)) })); return; }
      setCounts((m) => ({ ...m, [id]: r.likes })); setLiked((s) => { if (s.has(id) === r.liked) return s; const n = new Set(s); if (r.liked) n.add(id); else n.delete(id); return n; });
    }).finally(() => inflight.current.delete(id));
  } : null;
  return { counts, liked, toggle };
}
/* 주인의 MID(공유 링크에 쓰는 고유 번호) — 공개 프로필 조회와 같은 profiles 테이블. */
function useOwnerMid(ownerUid) {
  const [mid, setMid] = useState("");
  useEffect(() => {
    if (!ownerUid || !SB_ON) { setMid(""); return undefined; }
    let off = false;
    sbSelect("profiles?id=eq." + encodeURIComponent(ownerUid) + "&select=mid&limit=1").then((rows) => { if (!off) setMid((rows && rows[0] && rows[0].mid) || ""); }).catch(() => {});
    return () => { off = true; };
  }, [ownerUid]);
  return mid;
}
/* 리포스트 수 — 게시물별로 몇 명이 리포스트했는지(서버 legacy_repost_counts). 키는 "주인uid|게시물아이디". 여러 주인의 것을 한 번에 읽는다. */
async function legacyRepostCounts(ownerUids) {
  const ids = [...new Set((ownerUids || []).filter(Boolean))].slice(0, 50);
  if (!SB_ON || !ids.length) return {};
  try {
    const rows = await sbSelect("legacy_repost_counts?owner_uid=in.(" + ids.map(encodeURIComponent).join(",") + ")&select=owner_uid,slot_key,reposts");
    const m = {}; (rows || []).forEach((x) => { m[x.owner_uid + "|" + x.slot_key] = x.reposts; }); return m;
  } catch { return {}; }
}
async function legacyRepostToggle(ownerUid, slotKey) {
  if (!SB_ON || !ownerUid || !slotKey) return null;
  try { const r = await sbRpc("legacy_repost_toggle", { p_owner_uid: ownerUid, p_slot_key: slotKey }); const row = Array.isArray(r) ? r[0] : r; return row ? { reposted: !!row.reposted, reposts: row.reposts || 0 } : null; }
  catch { return null; }
}
function useRepostCounts(ownerUids) {
  const key = [...new Set((ownerUids || []).filter(Boolean))].sort().join(",");
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let off = false;
    legacyRepostCounts(key ? key.split(",") : []).then((m) => { if (!off) setCounts(m); });
    return () => { off = true; };
  }, [key]);
  return [counts, setCounts];
}
/* 리포스트 토글 — 내 리포스트함(로컬 목록)을 바꾸고 서버 집계도 맞춘다. 서버와 어긋나 있었으면 한 번 더 눌러 맞춘다. */
export async function doRepost(ctx, { owner, ownerName, id, entry }, was, setCounts) {
  ctx.toggleSave({ owner, ownerName, id, entry });
  let r = await legacyRepostToggle(owner, id);
  if (r && r.reposted === was) r = await legacyRepostToggle(owner, id);
  if (r) setCounts((m) => ({ ...m, [owner + "|" + id]: r.reposts }));
}
/* 공유 시트 — 주인의 MID를 읽어 공유 링크(openchess.kr/legacy/<MID>-<아이디>)를 함께 보여 준다. */
function ShareWithLink({ item, viewerUid, zIndex, onClose }) {
  const mid = useOwnerMid(item.owner);
  return <LegacyShareSheet slotKey={item.id} typeInfo={postTypeInfo(item.kind) || LEGACY_TYPES[0]} entry={item.entry} myUid={viewerUid} ownerUid={item.owner} zIndex={zIndex} link={mid ? shareLink(SITE_URL + legacyPath(mid, item.id)) : null} onClose={onClose} onShared={() => {}} />;
}
/* 공유 링크(openchess.kr/legacy/<MID>-<아이디>)로 여는 게시물 페이지 — 로그인 없이도 볼 수 있다. 좋아요·저장·보내기는 로그인했을 때만. */
export function LegacyPostPage({ mid, id, viewerUid, onClose, onOpenProfile }) {
  const ctx = useContext(LegacyActionsCtx);
  const [st, setSt] = useState({ loading: true });
  useEffect(() => {
    let off = false; setSt({ loading: true });
    (async () => {
      if (!SB_ON) { setSt({ missing: true }); return; }
      try {
        const rows = await sbSelect("profiles?mid=eq." + encodeURIComponent(mid) + "&select=id,username,pub,mid&limit=1");
        const row = rows && rows[0]; const pub = (row && row.pub) || {};
        const entry = normalizeLegacyEntry(pub.legacies && pub.legacies[id]);   // 남이 쓴 값이라 검증 후에만
        const kind = entry ? kindOfPost(id, entry) : null;
        if (!off) setSt(row && entry && kind ? { owner: row.id, name: pub.nickname || pub.displayId || row.username || "", entry, kind } : { missing: true });
      } catch { if (!off) setSt({ missing: true }); }
    })();
    return () => { off = true; };
  }, [mid, id]);
  const { counts, liked, toggle } = useLegacyLikes(st.owner, viewerUid);
  const [rpCounts, setRpCounts] = useRepostCounts([st.owner]);
  const [sending, setSending] = useState(false);
  const isOwn = !!(viewerUid && st.owner && viewerUid === st.owner);
  const canSave = !!(ctx && ctx.toggleSave && viewerUid && !isOwn);
  const info = st.kind ? postTypeInfo(st.kind) : null;
  useEffect(() => { const h = (e) => { if (e.key === "Escape" && !sending) onClose(); }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose, sending]);
  const reposted = canSave && isSaved(ctx.saved, st.owner, id), reposts = rpCounts[st.owner + "|" + id] || 0, on = liked.has(id);
  // 소셜 게시물(PostShell)의 동작 줄과 같은 모양
  const act = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, minWidth: 36, height: 36, padding: "0 6px", background: "none", border: "none", cursor: "pointer", fontFamily: SITE_FONT, fontSize: 13, fontWeight: 800, color: LEGACY_INK };
  const note = (text) => <p style={{ color: LEGACY_SOFT, fontSize: 13, textAlign: "center", padding: "60px 16px", margin: 0, lineHeight: 1.7 }}>{text}</p>;
  const closeBtn = <button type="button" onClick={onClose} aria-label={t("닫기")} className="press" style={legacyCloseBtn}><X size={15} /></button>;
  return (
    <div role="dialog" aria-modal="true" aria-label={t("유산")} style={{ position: "fixed", inset: 0, zIndex: 300, ...LEGACY_SCROLL_BOX, background: "#F1E6D0" }}>
      <div style={{ width: "100%", minWidth: 0, margin: "auto" }}>
        {st.loading || st.missing ? <LegacyCard style={{ maxWidth: LEGACY_CARD_W, margin: "0 auto" }} head={<><LegacyHeading title={t("유산")} />{closeBtn}</>}>{note(st.loading ? t("불러오는 중…") : t("삭제되었거나 존재하지 않는 유산임"))}</LegacyCard> : (
          <LegacyPanes info={<LegacyInfo kind={st.kind} entry={st.entry} owner={st.name} onOwner={onOpenProfile ? () => onOpenProfile(mid) : null} likes={counts[id] || 0} reposts={reposts}
            footer={<FriendSharePane myUid={viewerUid} send={(toUid) => legacyShareSend(viewerUid, toUid, id, st.owner)} style={{ marginTop: 16 }} />} />} player={<LegacyCard style={{ minHeight: "100%" }} head={<><LegacyHeading {...legacyHeadOf(st.kind, st.entry, info && info.label)} />{closeBtn}</>}>
            <LegacyPlayer kind={st.kind} entry={st.entry} />
            <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 8px 8px", borderTop: "1px solid " + LEGACY_LINE }}>
              <button type="button" onClick={toggle ? () => toggle(id) : undefined} disabled={!toggle} aria-pressed={on} aria-label={t("유산 좋아요")} className="press" style={{ ...act, color: on ? "#D9534F" : LEGACY_INK }}><Heart size={24} fill={on ? "#D9534F" : "none"} />{counts[id] || 0}</button>
              <button type="button" onClick={canSave ? () => doRepost(ctx, { owner: st.owner, ownerName: st.name, id, entry: st.entry }, reposted, setRpCounts) : undefined} disabled={!canSave} aria-pressed={reposted} aria-label={t("리포스트")} className="press" style={{ ...act, color: reposted ? T.brilliant : LEGACY_INK }}><Repeat2 size={25} />{reposts}</button>
              {/* 링크 복사·친구에게 보내기는 공유 시트에 있다 */}
              <button type="button" onClick={() => setSending(true)} aria-label={t("공유하기")} className="press" style={act}><Send size={22} /></button>
              <div style={{ marginLeft: "auto", minWidth: 0, textAlign: "right", lineHeight: 1.35, paddingRight: 4 }}>
                <button type="button" onClick={() => onOpenProfile && onOpenProfile(mid)} className="press" style={{ display: "block", maxWidth: "100%", marginLeft: "auto", border: "none", background: "none", padding: 0, cursor: onOpenProfile ? "pointer" : "default", color: LEGACY_INK, fontFamily: SITE_FONT, fontSize: 12.5, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{st.name}</button>
                {st.entry.savedAt && <span style={{ fontSize: 11, fontWeight: 700, color: LEGACY_SOFT, whiteSpace: "nowrap" }}>{fmtDateOnly(st.entry.savedAt, { year: "numeric", month: "2-digit", day: "2-digit" })}</span>}
              </div>
            </div>
            {!viewerUid && <p style={{ textAlign: "center", color: LEGACY_SOFT, fontSize: 12, margin: 0, padding: "0 16px 12px" }}>{t("로그인하면 좋아요, 리포스트, 친구에게 보내기를 할 수 있음")}</p>}
          </LegacyCard>} />
        )}
      </div>
      {sending && st.kind && <ShareWithLink item={{ id, owner: st.owner, entry: st.entry, kind: st.kind }} viewerUid={viewerUid} zIndex={350} onClose={() => setSending(false)} />}
    </div>
  );
}
