// (v0.7.8, 사용자 요청) 소셜 탭 오른쪽 영역(모바일은 옆으로 넘기는 2페이지) — 퍼즐 티어 박스 아래에
//  ① 리더보드(v0.8.0: 한 블록에 종목별로 옆으로 넘김 + 전체/친구 — 아래 Leaderboards)
//  (v0.8.1) 친구 퍼즐 현황 블록은 없앴다.
//  모두 서버 공개 프로필(profiles.pub, 누구나 읽기)만 쓴다. 이름을 누르면 그 사람의 /user 페이지.
import { LEADERBOARD_EVENT, takePendingLeaderboard } from "../lib/leaderboardNav.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { T } from "../lib/theme.js";
import { t, tx } from "../lib/i18n.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { SB_ON, sbRpc, sbSelect } from "../lib/supabaseClient.js";
import { tierFromXp, tierDisplayLabelArabic, gmPhotoRingStyle } from "../lib/tierSystem.js";
import { TierLogoDisc } from "../components/pieces.jsx";
import { RankIcon } from "../components/modeIcons.jsx";
import { CHESS_RATING_CATS, TC_KEY_CAT } from "../lib/chessRating.js";
import { tcCatLabel } from "./common.jsx";
import { LoadingRows } from "../components/motionKit.jsx";

const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const xpOf = (pub) => num(pub && pub.xp, 0);
const ratingOf = (pub) => num(pub && pub.puzzleRating, 800);
const fmt = (n) => Math.round(n).toLocaleString();
// 서버 응답(행 모양이 틀리면 버림)
const cleanRows = (r) => (Array.isArray(r) ? r.filter((x) => x && x.id && typeof x.username === "string").map((x) => ({ id: x.id, username: x.username, pub: x.pub && typeof x.pub === "object" ? x.pub : {} })) : []);


const card = { background: T.paper, border: "1px solid #DCCBA8", borderRadius: 14, padding: "12px 12px 8px", marginBottom: 12, boxShadow: "0 3px 0 #B59A6E" };
// (v0.8.1, 사용자 요청) 순위 한 줄 — 검색 창(app/social.jsx userSearchRow)처럼: 1~3위는 검색 창의 메달 이미지(/rank-1·2·3.png), 그 밖은 숫자 /
//  프로필 사진(없으면 첫 글자) / 윗줄 닉네임 · 아랫줄 @아이디 / 오른쪽 값. 퍼즐 XP는 값 대신 티어 아이콘. "나" 표시는 하지 않는다.
const MEDAL_H = { 1: 40, 2: 33, 3: 30 };   // 검색 창 메달(촘촘한 줄 크기 48·39·35)을 한 번 더 줄였다 — 1위가 가장 크게(왕관 높이)
function Row({ rank, row, right, onOpenProfile }) {
  const p = row.pub || {};
  const isGM = tierFromXp(xpOf(p)).tier.key === "grandmaster";
  const name = p.nickname || p.displayId || row.username, handle = p.displayId || row.username;
  return (
    <button type="button" onClick={() => onOpenProfile && onOpenProfile(row.username)} className="press"
      style={{ display: "flex", alignItems: "center", gap: 9, width: "100%", minHeight: 46, padding: "4px 6px", borderRadius: 10, border: "none", background: "transparent", cursor: "pointer", textAlign: "left" }}>
      <span style={{ width: 40, height: 40, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
        {rank >= 1 && rank <= 3
          ? <img src={"/rank-" + rank + ".png"} alt={t("{0}위", rank)} style={{ height: MEDAL_H[rank], width: "auto", maxWidth: 40, filter: "drop-shadow(0 1px 2px rgba(0,0,0,.3))" }} />
          : <span style={{ fontFamily: SITE_FONT, fontSize: 13.5, fontWeight: 900, color: T.inkSoft, fontVariantNumeric: "tabular-nums" }}>{rank}</span>}
      </span>
      {p.photo
        ? <img src={p.photo} alt="" loading="lazy" style={{ width: 32, height: 32, borderRadius: 9, objectFit: "cover", flexShrink: 0, ...(gmPhotoRingStyle(isGM, 2) || {}) }} />
        : <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 9, flexShrink: 0, background: T.brass, color: "#241509", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 14 }}>{String(name || "?").charAt(0).toUpperCase()}</span>}
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 800, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
        <span style={{ display: "block", fontSize: 10.5, color: T.inkSoft, fontFamily: SITE_FONT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{handle}</span>
      </span>
      <span style={{ flexShrink: 0, textAlign: "right", display: "inline-flex", flexDirection: "column", alignItems: "flex-end" }}>{right}</span>
    </button>
  );
}
const ValueCell = ({ value, label }) => <>
  <span style={{ display: "block", fontFamily: SITE_FONT, fontSize: 13.5, fontWeight: 900, color: T.ink, fontVariantNumeric: "tabular-nums" }}>{value}</span>
  <span style={{ display: "block", fontSize: 9.5, fontWeight: 700, color: T.inkSoft }}>{label}</span>
</>;

/* (v0.8.0) 리더보드 — 종목: 일반 대국(시간 분류별)·미니게임 4종·퍼즐 XP·퍼즐 레이팅·칭호, 오른쪽 위 전체/친구 토글.
   · 일반 대국·미니게임: minigame_leaderboard(p_scope 'all' | 'friends') — 레이팅 대전 3판 이상만(서버 규칙)
   · 퍼즐 XP·퍼즐 레이팅: 전체는 leaderboard_top·puzzle_rating_leaderboard, 친구는 친구 공개 프로필을 받아 화면에서 줄세움
   · 칭호 수: 공개 프로필 pub.achv.earned 순(jsonb 숫자 정렬), 친구도 같은 값
   (v0.8.1, 사용자 요청) 블록 맨 위에 금색 "랭킹", 종목 아이콘은 플레이 탭과 같은 아이콘(components/modeIcons.jsx RankIcon), 지금 종목 하나만 그리고
   아래로 끝없이 — 목록 끝(보초)이 보이면 RANK_STEP씩 더 받아 온다(서버가 더 줄 게 없으면 멈춤). 예전의 좌우 넘김은 긴 목록과 맞지 않아 이름표 고르기만 남겼다. */
const LB_PAGES = [
  { key: "chess", label: () => t("일반 대국"), kind: "mg" },
  { key: "coord", label: () => t("좌표 인지 게임"), kind: "mg" },
  { key: "knight", label: () => t("나이트 레이스"), kind: "mg" },
  { key: "attack", label: () => t("무한 체크메이트 게임"), kind: "mg" },
  { key: "rush", label: () => t("백랭크 러시아워"), kind: "mg" },
  { key: "deckmate", label: () => t("데크메이트"), kind: "mg" },   // (v0.8.7) 실시간 대전 레이팅
  { key: "xp", label: () => t("퍼즐 XP"), kind: "pz" },
  { key: "rating", label: () => t("퍼즐 레이팅"), kind: "pz" },
  { key: "titles", label: () => t("칭호"), kind: "pz" },
];
/* (v0.8.8, 사용자 요청) 윗줄 알약은 종목 묶음 — 미니게임 4종은 "미니게임" 하나, 퍼즐 XP·퍼즐 레이팅은 "퍼즐" 하나로 모으고,
   묶음 안의 종목은 일반 대국의 시간 분류처럼 아랫줄에서 고른다(SubPills). 묶음마다 마지막에 고른 종목을 기억한다. */
const LB_GROUPS = [
  { key: "chess", label: () => t("일반 대국"), pages: ["chess"] },
  { key: "mini", label: () => t("미니게임"), pages: ["coord", "knight", "attack", "rush"] },
  { key: "deckmate", label: () => t("데크메이트"), pages: ["deckmate"] },
  { key: "puzzle", label: () => t("퍼즐"), pages: ["xp", "rating"] },
  { key: "titles", label: () => t("칭호"), pages: ["titles"] },
];
const pageOf = (key) => LB_PAGES.find((p) => p.key === key) || LB_PAGES[0];
const groupOf = (key) => LB_GROUPS.find((g) => g.pages.includes(key)) || LB_GROUPS[0];
/* 아랫줄 알약 — 시간 분류·미니게임 종류·퍼즐 종목이 같이 쓴다. items: [[값, 이름]] */
function SubPills({ items, value, onPick, label }) {
  return (
    <div role="group" aria-label={label} data-rank-sub="" className="flex" style={{ gap: 4, margin: "0 0 8px", flexWrap: "wrap" }}>
      {items.map(([k, l]) => (
        <button key={k} type="button" onClick={() => onPick(k)} className="press" aria-pressed={value === k}
          style={{ height: 24, padding: "0 7px", borderRadius: 999, border: "1px solid " + (value === k ? "#A8842F" : "#DCCBA8"), background: value === k ? "rgba(196,154,80,.2)" : "transparent", color: value === k ? "#5A3A22" : T.inkSoft, fontSize: 11, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>{l}</button>
      ))}
    </div>
  );
}
const TC_CATS = CHESS_RATING_CATS;   // bullet·blitz·rapid·standard
export const RANK_STEP = 20, RANK_MAX = 1000;
const earnedOf = (pub) => num(pub && pub.achv && pub.achv.earned, 0);
// (v0.8.1) 서버는 순위 밖의 내 줄(is_me)을 맨 끝에 덧붙여 준다 — 끝없이 이어지는 목록에서는 순서가 어긋나므로 받은 범위(rank ≤ limit) 안의 줄만 쓴다.
const mgRows = (r, limit) => (Array.isArray(r) ? r.filter((x) => x && x.uid && typeof x.username === "string" && num(x.rank, 0) <= limit).map((x) => ({ id: x.uid, username: x.username, pub: x.pub && typeof x.pub === "object" ? x.pub : {}, rating: num(x.rating, 0), games: num(x.rated_games, 0), rank: num(x.rank, 0) })) : []);

function useBoardRows(page, scope, tc, friendIds, me, limit) {
  const [st, setSt] = useState({ sig: null, rows: null, loading: true });
  const sig = page.key + "|" + scope + "|" + (page.key === "chess" ? tc : "") + "|" + (scope === "friends" ? friendIds.join(",") + "|" + ((me && me.uid) || "") : "");
  useEffect(() => {
    if (!SB_ON) { setSt({ sig, rows: [], loading: false }); return undefined; }
    let off = false;
    setSt((prev) => (prev.sig === sig ? { ...prev, loading: true } : { sig, rows: null, loading: true }));   // 같은 종목에서 더 받을 때는 지금 목록을 남겨 둔다
    const done = (r) => { if (!off) setSt({ sig, rows: r, loading: false }); };
    const fail = () => { if (!off) setSt((prev) => ({ sig, rows: prev.sig === sig && prev.rows ? prev.rows : [], loading: false })); };
    if (page.kind === "mg") {
      sbRpc("minigame_leaderboard", { p_game: page.key === "chess" ? "chess_" + tc : page.key, p_kind: "rating", p_scope: scope, p_limit: limit }).then((r) => done(mgRows(r, limit))).catch(fail);
    } else if (scope === "friends") {
      const ids = [...new Set([...friendIds, me && me.uid].filter(Boolean))];   // 나도 함께 받아 내 칭호 수(pub.achv)까지 서버 값으로
      if (!ids.length) { done([]); return () => { off = true; }; }
      sbSelect("profiles?select=id,username,pub&id=in.(" + ids.join(",") + ")").then((r) => done(cleanRows(r))).catch(fail);
    } else if (page.key === "xp") sbRpc("leaderboard_top", { p_limit: limit }).then((r) => done(cleanRows(r))).catch(fail);
    else if (page.key === "rating") sbRpc("puzzle_rating_leaderboard", { p_limit: limit }).then((r) => done(cleanRows(r))).catch(fail);
    else sbSelect("profiles?select=id,username,pub&deletion_scheduled_at=is.null&order=pub->achv->earned.desc.nullslast,username.asc&limit=" + limit).then((r) => done(cleanRows(r))).catch(fail);
    return () => { off = true; };
  }, [sig, limit]);   // eslint-disable-line react-hooks/exhaustive-deps
  const rows = st.sig === sig ? st.rows : null;
  // 퍼즐 종목: 값 계산 + (친구 범위면) 나를 넣어 화면에서 줄세움
  const list = useMemo(() => {
    if (rows == null) return rows;
    if (page.kind === "mg") return rows;
    const valueOf = page.key === "xp" ? (r) => xpOf(r.pub) : page.key === "rating" ? (r) => ratingOf(r.pub) : (r) => earnedOf(r.pub);
    let out = rows.map((r) => (me && r.id === me.uid ? { ...r, pub: { ...r.pub, xp: me.xp, puzzleRating: me.rating } } : r));   // 내 퍼즐 XP·레이팅은 이 기기 값이 더 최신일 수 있다
    if (scope === "friends" && me && me.uid && !out.some((r) => r.id === me.uid)) out.push({ id: me.uid, username: me.username || "", pub: { xp: me.xp, puzzleRating: me.rating } });
    if (scope === "friends") out = out.sort((a, b) => valueOf(b) - valueOf(a) || String(a.username).localeCompare(String(b.username)));
    return out.map((r, i) => ({ ...r, rank: i + 1, value: valueOf(r) }));
  }, [rows, page.key, scope, me && me.uid, me && me.xp, me && me.rating]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 더 받을 게 있는가 — 친구 범위 퍼즐 종목은 한 번에 다 받는다. 그 밖은 요청한 만큼 꽉 차 왔으면 더 있을 수 있다.
  const more = !!rows && !(page.kind === "pz" && scope === "friends") && rows.length >= limit && limit < RANK_MAX;
  return { rows: list, loading: st.loading, more };
}

function BoardPage({ page, scope, friendIds, me, onOpenProfile, tcReq }) {
  const [tc, setTc] = useState(() => (tcReq && TC_CATS.includes(tcReq.tc) ? tcReq.tc : "blitz"));
  useEffect(() => { if (tcReq && TC_CATS.includes(tcReq.tc)) setTc(tcReq.tc); }, [tcReq && tcReq.nonce]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [limit, setLimit] = useState(RANK_STEP);
  useEffect(() => { setLimit(RANK_STEP); }, [page.key, scope, tc]);
  const { rows, loading, more } = useBoardRows(page, scope, tc, friendIds, me, limit);
  // 목록 끝 보초가 화면(또는 소셜 탭 오른쪽 스크롤 칸)에 들어오면 더 받는다
  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !more || loading || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setLimit((n) => Math.min(RANK_MAX, n + RANK_STEP)); }, { rootMargin: "240px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [more, loading, rows && rows.length]);
  const loginNeeded = scope === "friends" && !(me && me.uid);
  const right = (r) => {
    if (page.key === "xp") { const info = tierFromXp(r.value); return <span title={tierDisplayLabelArabic(info) + ", " + fmt(r.value) + " XP"}><TierLogoDisc tierKey={info.tier.key} division={info.division} size={28} discSize={30} /></span>; }
    if (page.kind === "mg") return <ValueCell value={fmt(r.rating)} label={t("{0}판", fmt(r.games))} />;   // (v0.8.1) 예전엔 tx()(React 요소)를 문자열에 이어 붙여 "[object Object]"로 보였다
    return <ValueCell value={fmt(r.value)} label={page.key === "titles" ? t("칭호") : t("레이팅")} />;
  };
  return (
    <div role="tabpanel" aria-label={page.label()}>
      {page.key === "chess" && <SubPills label={t("일반 대국")} items={TC_CATS.map((c) => [c, tcCatLabel(TC_KEY_CAT[c])])} value={tc} onPick={setTc} />}
      {loginNeeded ? <p style={{ fontSize: 12, color: T.inkSoft, margin: "6px 2px 10px" }}>{t("로그인하면 친구 순위를 볼 수 있음")}</p>
        : rows == null ? <LoadingRows lines={5} height={18} gap={10} label={t("불러오는 중…")} />
        : !rows.length ? <p style={{ fontSize: 12, color: T.inkSoft, margin: "6px 2px 10px" }}>{page.kind === "mg" ? t("표시할 기록 없음. 레이팅 대전을 3판 이상 두면 순위에 오름") : t("표시할 기록 없음")}</p>
        : <>
          {rows.map((r) => <Row key={r.id} rank={r.rank} row={r} right={right(r)} onOpenProfile={onOpenProfile} />)}
          {more && <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />}
          {loading && <LoadingRows lines={2} height={18} gap={10} label={t("불러오는 중…")} />}
        </>}
    </div>
  );
}

function Leaderboards({ me, friendUids, onOpenProfile }) {
  const [scope, setScope] = useState("all");
  const [cur, setCur] = useState("chess");   // 지금 종목(LB_PAGES 키)
  const lastIn = useRef({});   // 묶음 → 그 안에서 마지막에 고른 종목
  const pick = (key) => { lastIn.current[groupOf(key).key] = key; setCur(key); };
  const secRef = useRef(null);
  const friendIds = useMemo(() => [...new Set((friendUids || []).filter(Boolean))].slice(0, 100).sort(), [friendUids]);
  // (v0.8.1, 사용자 요청) 플레이 탭 모드의 "랭킹" → 이 리더보드의 그 종목으로(lib/leaderboardNav.js). 소셜 탭이 처음 그려질 때 남아 있던 요청도 받는다.
  //  종목으로 넘기고(일반 대국은 시간 분류까지), 리더보드가 화면에 오도록 스크롤(휴대폰은 넘김 2페이지로 가로 이동까지), 테두리를 잠깐 빛낸다.
  const [req, setReq] = useState(null);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    const apply = (r) => {
      if (!r) return;
      if (!LB_PAGES.some((p) => p.key === r.key)) return;
      setReq(r); pick(r.key);
      setTimeout(() => {
        try { if (secRef.current) secRef.current.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" }); } catch { /* ignore */ }
        setFlash(r.nonce);
      }, 380);
    };
    apply(takePendingLeaderboard());
    const on = () => apply(takePendingLeaderboard());
    window.addEventListener(LEADERBOARD_EVENT, on);
    return () => window.removeEventListener(LEADERBOARD_EVENT, on);
  }, []);
  useEffect(() => { if (!flash) return undefined; const id = setTimeout(() => setFlash(0), 1800); return () => clearTimeout(id); }, [flash]);
  const tabsRef = useRef(null);
  const page = pageOf(cur), group = groupOf(cur), gi = LB_GROUPS.indexOf(group);
  useEffect(() => { const el = tabsRef.current && tabsRef.current.children[gi]; if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [gi]);
  return (
    <section ref={secRef} style={{ ...card, scrollMarginTop: 72, transition: "box-shadow .4s", ...(flash ? { boxShadow: "0 0 0 3px rgba(232,196,106,.85), 0 0 22px rgba(232,196,106,.45)" } : null) }} aria-label={t("랭킹")}>
      {/* (v0.8.1, 사용자 요청) 블록 맨 위 금색 "랭킹" */}
      <div style={{ fontSize: 16, fontWeight: 900, color: "#A8842F", letterSpacing: "-.01em", margin: "0 2px 8px", fontFamily: SITE_FONT }}>{t("랭킹")}</div>
      <div className="flex items-center" style={{ gap: 9, marginBottom: 8 }}>
        <span style={{ width: 32, height: 32, borderRadius: 10, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg," + T.ebony3 + "," + T.ebony2 + ")", border: "1px solid rgba(236,203,134,.4)" }}><RankIcon kind={page.key} size={20} /></span>
        <div style={{ minWidth: 0, flex: 1, fontSize: 13.5, fontWeight: 900, color: T.ink, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{page.label()}</div>
        {/* 전체/친구 토글 */}
        <div role="group" aria-label={t("순위 범위")} style={{ display: "inline-flex", flexShrink: 0, padding: 2, borderRadius: 999, background: "rgba(90,58,34,.1)", border: "1px solid #DCCBA8" }}>
          {[["all", t("전체")], ["friends", t("친구")]].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setScope(k)} aria-pressed={scope === k} className="press"
              style={{ height: 24, padding: "0 11px", borderRadius: 999, border: "none", background: scope === k ? "#5A3A22" : "transparent", color: scope === k ? T.ivoryHi : T.inkSoft, fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>{l}</button>
          ))}
        </div>
      </div>
      {/* 종목 묶음 — 누르면 그 묶음에서 마지막에 본 종목으로 */}
      <div ref={tabsRef} role="tablist" className="no-scrollbar" style={{ display: "flex", gap: 5, overflowX: "auto", margin: "0 -2px 8px", padding: "0 2px 2px", scrollbarWidth: "none" }}>
        {LB_GROUPS.map((g, i) => (
          <button key={g.key} type="button" role="tab" aria-selected={i === gi} onClick={() => pick(lastIn.current[g.key] || g.pages[0])} className="press"
            style={{ flexShrink: 0, height: 24, padding: "0 9px", borderRadius: 7, border: "1px solid " + (i === gi ? "#A8842F" : "transparent"), background: i === gi ? "rgba(196,154,80,.18)" : "rgba(90,58,34,.06)", color: i === gi ? "#5A3A22" : T.inkSoft, fontSize: 11, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>{g.label()}</button>
        ))}
      </div>
      {group.pages.length > 1 && <SubPills label={group.label()} items={group.pages.map((k) => [k, pageOf(k).label()])} value={cur} onPick={pick} />}
      <BoardPage key={page.key} page={page} scope={scope} friendIds={friendIds} me={me} onOpenProfile={onOpenProfile} tcReq={req && req.key === page.key ? req : null} />
    </section>
  );
}

// (v0.8.1, 사용자 요청) "친구 퍼즐 현황" 블록은 없앴다 — 랭킹의 "친구" 범위(퍼즐 XP·퍼즐 레이팅)가 같은 정보를 준다.
export function PuzzleSidePanels({ me, friendUids, onOpenProfile }) {
  return <Leaderboards me={me} friendUids={friendUids} onOpenProfile={onOpenProfile} />;
}
