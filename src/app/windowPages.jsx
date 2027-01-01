import React from "react";
import { DeskHeader } from "../components/deskHeader.jsx";
import { User } from "../components/ocIcons.jsx";
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { chatPath } from "../lib/windowPages.js";
import { ChatsModal, FriendsModal, SearchModal } from "./social.jsx";

// (v0.8.8, 사용자 요청) 작은 창의 외부 창 버튼으로 여는 전용 페이지 — /search·/chat·/friend. 창 내용을 늘려 보여 주지 않고 데스크톱 비율로 따로 짠 배치(social.jsx의 page 모드)를 쓴다.
//  /user는 내 MID를 알고 나면 UserProfilePage가 그리고(App.jsx), 여기서는 그 전의 불러오는 중·로그인 안내만 그린다.
const Notice = ({ children }) => <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: "80px 20px", color: T.inkSoft, fontSize: 14, fontWeight: 700, textAlign: "center" }}>{children}</div>;

export function WindowPage({ page, ready, onNav, onBack, onLogin, me, myUid, unread, requests, profile, ...rest }) {
  const { kind, peer } = page;
  // 대화를 고를 때마다 뒤로 가기 기록을 쌓지 않는다(목록 ↔ 대화는 한 페이지 안의 일).
  const syncPeer = (username) => { try { window.history.replaceState(window.history.state, "", chatPath(username)); } catch { /* 주소를 못 바꿔도 대화는 열린다 */ } };
  const needLogin = ready && !me && kind !== "search";
  const common = { ...rest, me, myUid, page: true, onClose: () => { } };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 70, background: "linear-gradient(180deg,#E9DCC2,#DDCCAA)", display: "flex", flexDirection: "column", overflowY: kind === "chat" ? "hidden" : "auto", WebkitOverflowScrolling: "touch" }}>
      <DeskHeader current={kind} me={me} photo={profile && profile.photo} unread={unread} requests={requests} onNav={onNav} onBack={onBack} onLogin={ready ? onLogin : undefined} />
      {!ready ? <Notice>{t("불러오는 중…")}</Notice>
        : needLogin ? (
          <Notice>
            <User size={48} style={{ color: T.brass }} />
            <span style={{ fontSize: 17, fontWeight: 900, color: T.ink }}>{t("로그인 후 이용 가능")}</span>
            <button onClick={onLogin} className="press" style={{ padding: "12px 30px", borderRadius: 12, border: "none", background: "linear-gradient(180deg,#3A2516,#241509)", color: T.ivoryHi, fontSize: 14, fontWeight: 800, cursor: "pointer" }}>{t("로그인")}</button>
          </Notice>
        )
          : kind === "search" ? <SearchModal {...common} />
            : kind === "chat" ? <ChatsModal {...common} peer={peer} onPeer={syncPeer} />
              : kind === "friend" ? <FriendsModal {...common} onOpenChat={(c) => onNav("chat", c.username)} />
                : <Notice>{t("불러오는 중…")}</Notice>}
    </div>
  );
}
