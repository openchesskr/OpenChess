import React from "react";
import { ArrowLeft, MessageCircle, Search, User, Users } from "./ocIcons.jsx";
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { useNarrow } from "../app/common.jsx";
import { SITE_FONT } from "./engineLines.jsx";
import { WINDOW_PATH } from "../lib/windowPages.js";

// (v0.8.8, 사용자 요청) 외부 창 전용 페이지(/search·/chat·/friend·/user)의 공통 상단 바 — 로고(홈), 페이지 이동, 내 계정.
//  이동은 새로고침 없이(onNav) 하되, 링크라서 가운데 클릭·Ctrl 클릭으로 또 다른 탭에 열 수도 있다.
export function DeskHeader({ current, me, photo, unread = 0, requests = 0, onNav, onBack, onLogin }) {
  const narrow = useNarrow(720);
  const items = [["search", t("검색"), Search, 0], ["chat", t("채팅"), MessageCircle, unread], ["friend", t("친구"), Users, requests], ["user", t("프로필"), User, 0]];
  const go = (kind) => (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onNav(kind); };
  return (
    <header style={{ position: "sticky", top: 0, zIndex: 20, flexShrink: 0, borderBottom: "1px solid " + T.brass, background: "linear-gradient(180deg,#3A2516,#241509)", boxShadow: "0 6px 18px -10px rgba(0,0,0,.6)" }}>
      <div className="flex items-center" style={{ maxWidth: 1440, height: narrow ? 54 : 62, margin: "0 auto", padding: narrow ? "0 10px" : "0 24px", gap: narrow ? 6 : 20, boxSizing: "border-box" }}>
        <a href="/" aria-label="OpenChess" style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}><img src="/OpenChessLogo.webp" alt="OpenChess" style={{ display: "block", height: narrow ? 24 : 32, width: "auto" }} /></a>
        <nav className="flex items-center" style={{ gap: narrow ? 2 : 6, flex: 1, minWidth: 0, justifyContent: narrow ? "flex-end" : "flex-start" }}>
          {items.map(([k, label, Icon, n]) => { const on = current === k; return (
            <a key={k} href={WINDOW_PATH[k]} onClick={go(k)} aria-label={label} aria-current={on ? "page" : undefined} className="press"
              style={{ position: "relative", display: "inline-flex", alignItems: "center", gap: 8, height: 38, padding: narrow ? "0 11px" : "0 15px", borderRadius: 11, textDecoration: "none", fontSize: 14, fontWeight: 800, whiteSpace: "nowrap", color: on ? "#241509" : T.ivory, background: on ? "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")" : "transparent" }}>
              <Icon size={16} />{!narrow && label}
              {n > 0 && <span style={{ minWidth: 18, height: 18, padding: "0 5px", borderRadius: 999, boxSizing: "border-box", background: T.blunder, color: "#fff", fontSize: 10.5, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", ...(narrow ? { position: "absolute", top: -2, right: -2 } : null) }}>{n > 99 ? "99+" : n}</span>}
            </a>
          ); })}
        </nav>
        {me ? (!narrow && (
          <span className="flex items-center gap-2" style={{ flexShrink: 0, minWidth: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: T.ivory, fontFamily: SITE_FONT, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{me}</span>
            {photo ? <img src={photo} alt="" style={{ width: 34, height: 34, borderRadius: 10, objectFit: "cover", border: "1px solid " + T.brass }} />
              : <span style={{ width: 34, height: 34, borderRadius: 10, background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>{me[0].toUpperCase()}</span>}
          </span>
        )) : onLogin && <button onClick={onLogin} className="press" style={{ flexShrink: 0, height: 36, padding: "0 16px", borderRadius: 10, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{t("로그인")}</button>}
        {/* (v0.9.5, 사용자 요청) 맨 오른쪽: 이 페이지를 열기 전에 있던 창으로 돌아간다(App.jsx leaveWinPage) */}
        {onBack && <button type="button" onClick={onBack} aria-label={t("돌아가기")} title={t("돌아가기")} className="press"
          style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, height: 38, padding: narrow ? "0 10px" : "0 14px", borderRadius: 11, border: "1px solid " + T.brass, background: "rgba(255,255,255,.07)", color: T.ivory, fontSize: 14, fontWeight: 800, whiteSpace: "nowrap", cursor: "pointer" }}>
          <ArrowLeft size={16} />{!narrow && t("돌아가기")}
        </button>}
      </div>
    </header>
  );
}
