import React from "react";
import { ArrowLeft } from "./components/ocIcons.jsx";
import { CHANGELOG } from "./app/changelogHistory.js";
import { T } from "./lib/theme.js";
import { t, tx } from "./lib/i18n.js";
import LangSwitch from "./components/LangSwitch.jsx";
import { ScrollTopButton } from "./components/motionKit.jsx";
import { usePageTitle } from "./lib/pageTitle.js";

// (v0.8.8, 사용자 요청) 개발자 기록(/developer-log) — 설정 탭 개발진 블록 안에 펼치던 버전별 기록을 전용 페이지로 옮겼다.
//  카드·글자 크기·점선 구분은 그 블록의 디자인 그대로다. 내용은 업데이트 공지와 같은 CHANGELOG(app/changelog.js + changelogHistory.js)를 쓴다.
const FONT = "'IBM Plex Sans KR', 'Noto Sans Devanagari', 'Noto Sans JP', 'Noto Sans SC', sans-serif";

export default function DeveloperLogPage() {
  usePageTitle(t("개발자 기록"));
  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(180deg,#241509,#1B0F07 40%,#1B1009)", color: T.ivory, fontFamily: FONT }}>
      <header style={{ borderBottom: "1px solid #000", background: "linear-gradient(180deg,#3A2516,#2A1810)" }}>
        <div className="flex items-center justify-between" style={{ maxWidth: 760, margin: "0 auto", padding: "14px 20px" }}>
          <a href="/" style={{ display: "inline-flex", alignItems: "center" }}>
            <img src="/OpenChessLogo.webp" alt="OpenChess" style={{ display: "block", height: 34, width: "auto" }} />
          </a>
          <LangSwitch />
        </div>
      </header>
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "36px 16px 80px" }}>
        <h1 style={{ fontSize: 26, fontWeight: 900, color: T.ivoryHi, margin: "0 0 18px" }}>{t("개발자 기록")}</h1>
        <div style={{ background: T.paper, borderRadius: 14, padding: 16, border: "1px solid #DCCBA8", boxShadow: "0 1px 0 rgba(255,255,255,.5) inset, 0 4px 14px rgba(20,10,4,.12)", color: T.ink }}>
          {CHANGELOG.map((v, i) => (
            <section key={v.version} aria-label={"v" + v.version} style={{ marginBottom: i < CHANGELOG.length - 1 ? 12 : 0, paddingBottom: i < CHANGELOG.length - 1 ? 12 : 0, borderBottom: i < CHANGELOG.length - 1 ? "1px dashed #DCCBA8" : "none" }}>
              <div className="flex items-center gap-2" style={{ marginBottom: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: i === 0 ? T.brass : T.inkSoft, fontFamily: FONT }}>v{v.version}</span>
                <span style={{ fontSize: 11.5, color: T.inkSoft }}>{v.date}</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 16, listStyle: "disc" }}>
                {v.items.map((it, j) => <li key={j} style={{ fontSize: 11.5, color: T.ink, fontWeight: 600, lineHeight: 1.55, marginBottom: 3 }}>{it}</li>)}
              </ul>
              {v.dev && v.dev.length > 0 && <div style={{ fontSize: 11.5, color: T.inkSoft, marginTop: 3 }}>{tx("개발: {0}", v.dev.join(", "))}</div>}
            </section>
          ))}
        </div>
        <a href="/" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 28, color: "#B8A78C", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>{tx("{0} OpenChess로 돌아가기", <ArrowLeft size={13} />)}</a>
      </main>
      <ScrollTopButton label={t("맨 위로")} threshold={500} />
    </div>
  );
}
