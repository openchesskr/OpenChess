// (v0.8.6, 사용자 요청) 채팅에 공유되는 글자 아닌 요소(퍼즐·유산·리뷰 공유, 코드 미리보기, 퀴즈·투표·룰렛, 같이 보기·대국 초대)를
// 최신 소셜 게시물 디자인에 맞춰 하나로 통일한다.
//  · 카드: 게시물(PostShell)과 같은 상아색 바탕 + 금빛 테두리 + 아래로 떨어지는 그림자(0 3px 0).
//  · 머리줄: 종류 아이콘 + 종류 이름(금색 굵게) + 짧은 설명.
//  · 보드·미디어: 게시물과 같은 금색 배경(GoldPostBackdrop) 위에 얇은 금빛 테를 두른 보드.
//  · 아랫줄: 키워드 박스는 왼쪽, 버튼(보기·풀기 등)은 오른쪽 — 게시물의 키워드 좌하단 규칙과 같다.
import React from "react";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "./engineLines.jsx";
import { POST_BG_GOLD, GoldPostBackdrop } from "./postBackdrops.jsx";

export const CHAT_CARD_LINE = "#D6C29A";
export const CHAT_CARD = { boxSizing: "border-box", borderRadius: 14, background: T.ivoryHi, border: "1px solid " + CHAT_CARD_LINE, boxShadow: "0 3px 0 #B59A6E, 0 8px 18px -12px rgba(0,0,0,.45)", color: T.ink };
export const CHAT_CARD_KIND = { fontSize: 11, fontWeight: 900, color: "#8A6C2F", fontFamily: SITE_FONT, letterSpacing: ".01em", whiteSpace: "nowrap" };
export const chatCardBtn = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4, height: 26, padding: "0 11px", borderRadius: 999, border: "1px solid #A8842F", background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", color: "#241509", fontSize: 11, fontWeight: 900, cursor: "pointer", fontFamily: SITE_FONT, whiteSpace: "nowrap", flexShrink: 0 };

export function ChatCardHead({ icon, label, detail, right }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
      {icon && <span style={{ display: "inline-flex", flexShrink: 0 }}>{icon}</span>}
      <span style={CHAT_CARD_KIND}>{label}</span>
      {detail && <span style={{ fontSize: 10.5, fontWeight: 700, color: T.inkSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, flex: 1 }}>{detail}</span>}
      {right && <span style={{ marginLeft: "auto", display: "inline-flex", flexShrink: 0 }}>{right}</span>}
    </div>
  );
}

// 금색 매트 — 게시물 미디어 칸과 같은 배경 위에 보드(children)를 얇은 금빛 테와 함께 가운데에 둔다. pad: 보드 둘레 여백(px)
export function ChatGoldMat({ children, pad = 10, style }) {
  return (
    <div style={{ position: "relative", background: POST_BG_GOLD, padding: pad, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", ...style }}>
      <GoldPostBackdrop ornament={false} />
      <div style={{ position: "relative", zIndex: 1, borderRadius: 5, boxShadow: "0 0 0 1px rgba(235,198,99,.55), 0 8px 18px -8px rgba(0,0,0,.85)", lineHeight: 0 }}>{children}</div>
    </div>
  );
}

// 키워드 박스(소셜 게시물 KwBox와 같은 모양)
export function ChatKw({ label, color = "#7A6648" }) {
  return <span style={{ display: "inline-flex", alignItems: "center", height: 18, padding: "0 6px", borderRadius: 5, border: "1px solid " + color + "88", background: color + "1a", color, fontSize: 10, fontWeight: 800, fontFamily: SITE_FONT, whiteSpace: "nowrap", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>;
}

// 공유 카드 한 장 — 머리줄, (있으면) 금색 매트 위 미디어, 본문, 아랫줄(키워드 왼쪽·버튼 오른쪽)
export function ChatShareCard({ width = 220, icon, label, detail, headRight, media, keywords, action, children, style }) {
  const kws = (keywords || []).filter(Boolean);
  return (
    <div data-chat-share="" style={{ ...CHAT_CARD, width, overflow: "hidden", userSelect: "none", WebkitUserSelect: "none", ...style }}>
      <div style={{ padding: "8px 10px" }}><ChatCardHead icon={icon} label={label} detail={detail} right={headRight} /></div>
      {media}
      {children && <div style={{ padding: "8px 10px 0" }}>{children}</div>}
      {(kws.length > 0 || action) && (
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, padding: "8px 10px 9px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, flex: 1, minWidth: 0 }}>{kws.map((k, i) => <ChatKw key={i} {...k} />)}</div>
          {action}
        </div>
      )}
      {!(kws.length > 0 || action) && <div style={{ height: 9 }} />}
    </div>
  );
}

// 금색 판 — 어두운 금색 배경 위에 밝은 글씨 내용(대국 신청·같이 보기·룰렛)을 그대로 얹는다
export function ChatGoldPanel({ children, style }) {
  return (
    <div style={{ position: "relative", background: POST_BG_GOLD, overflow: "hidden", color: T.ivoryHi, ...style }}>
      <GoldPostBackdrop ornament={false} />
      <div style={{ position: "relative", zIndex: 1 }}>{children}</div>
    </div>
  );
}
