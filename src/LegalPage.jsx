import React, { useState } from "react";
import { ArrowLeft } from "./components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { CONTACT_EMAIL } from "./lib/siteConfig.js";
import { TERMS_VERSION } from "./lib/consent.js";
import { PAYWALL_OPEN, SUPPORTER_PRICE } from "./lib/supporter.js";
import LICENSES from "./data/licenses.json";

import { t, tx, fmtDateOnly } from "./lib/i18n.js";
import LangSwitch from "./components/LangSwitch.jsx";
import { RevealOnce, ScrollTopButton } from "./components/motionKit.jsx";
import { usePageTitle } from "./lib/pageTitle.js";
// (v0.6.0, 앱 출시 준비) 개인정보처리방침(/privacy)·이용약관(/terms). App을 거치지 않는 가벼운 정적 페이지로,
// main.jsx가 경로만 보고 이 컴포넌트를 렌더링한다(스토어 심사에서 로그인 없이 열리는 주소가 필요하다).
// 문구는 사이트 규칙대로 명사형·개조식. (v0.9.2) 시행일은 lib/consent.js TERMS_VERSION 한 곳에서 정한다.
//  내용을 바꾸면 그 값도 바꾼다(가입자에게 다시 동의를 받는다). 외부 서비스를 새로 쓰면 4항에 적는다(check-legal이 코드의 접속 주소와 대조).
const EFFECTIVE_ISO = TERMS_VERSION;
const T = { ebony: "#1B1009", ivory: "#EBDDC4", ivoryHi: "#FAF2E2", inkSoft: "#B8A78C", brass: "#C49A50" };

// (v0.9.6) 서포터 구독을 여는 날(PAYWALL_OPEN) 함께 나타나는 조항. 그날 TERMS_VERSION도 올린다(check-legal이 검사).
const PRIVACY = [
  { h: t("1. 수집 항목"), list: [
    t("계정: 이메일, 로그인 수단(이메일, Google, Apple, Facebook)의 계정 식별값, 아이디, 닉네임, 회원 번호(MID)"),
    t("프로필: 프로필 사진(선택), 소개, 연결한 chess.com 아이디(선택)"),
    t("서비스 이용 기록: 학습 진도, 퍼즐 풀이, 제작 기록, 대국, 미니게임 결과와 레이팅, 설정값, 친구 관계, 알림"),
    t("앱 알림을 허용한 경우: 알림을 받을 기기의 식별값(푸시 토큰)"),
    t("채팅: 친구와 주고받은 메시지, 신고, 차단 내역(신고 시 해당 메시지 사본 포함)"),
    t("공개 활동: 유산 게시물, 좋아요, 리포스트, 친구에게만 보이는 접속 여부와 지금 하는 일"),
    t("동의 기록: 약관과 방침에 동의한 버전과 시각"),
    ...(PAYWALL_OPEN ? [t("서포터 구독: 결제 기록(주문번호, 금액, 일시, 결과), 카드사와 카드 번호 끝 네 자리, 자동 결제용 식별값(빌링키). 카드 번호 전체는 저장하지 않음")] : []),
    t("자동 수집: 접속 IP 주소(과도한 요청 차단용, 2일이 지나면 차례로 삭제), 접속 기록, 오류 로그"),
  ] },
  { h: t("2. 이용 목적"), list: [
    t("회원 식별, 로그인 유지, 진도, 기록 저장 및 기기 간 동기화"),
    t("대국 매칭, 레이팅 산정, 랭킹, 프로필 표시, 친구, 채팅 기능 제공"),
    t("신고 접수, 검토, 부정 이용 방지, 서비스 안정성 확보"),
    t("문의 응대, 공지 전달"),
  ] },
  { h: t("3. 보유 기간"), list: [
    t("회원 탈퇴 시 계정 센터의 \"계정 탈퇴\"로 프로필, 진도, 퍼즐, 친구, 채팅 등 모든 데이터를 7일의 유예 기간 후 영구 삭제(유예 기간에 다시 로그인하면 취소 가능)"),
    t("신고 내역은 부정 이용 대응을 위해 처리 완료 후 1년(처리 전이면 접수 후 2년) 보관 후 삭제. 탈퇴해도 이 기간 동안 보관"),
    ...(PAYWALL_OPEN ? [t("결제 기록은 전자상거래법에 따라 5년 보관. 탈퇴하면 계정과의 연결을 지움")] : []),
    t("법령에서 보관을 요구하는 정보는 해당 기간 동안 보관"),
  ] },
  { h: t("4. 제3자 제공, 처리 위탁"), list: [
    t("Supabase: 계정 인증, 데이터베이스 저장"),
    t("Vercel: 웹사이트, 서버 기능 호스팅"),
    ...(PAYWALL_OPEN ? [t("토스페이먼츠: 서포터 구독의 카드 등록, 결제, 환불 처리")] : []),
    t("Google(Firebase Cloud Messaging): 앱 알림을 허용한 이용자에게 알림 전달. 보낸 사람 아이디와 알림 종류만 전송하며, 채팅 내용은 전송하지 않음"),
    t("OpenChess는 이용자가 올리거나 쓴 내용을 AI 학습에 쓰지 않음"),
    t("YouTube(Google), Tavily: 오프닝 영상, 웹 검색 시 수순과 오프닝 이름만 전송"),
    t("Google Fonts, jsDelivr, GitHub: 글꼴, 엔진 파일, 대회 자료를 불러올 때 이용자의 기기가 직접 접속하며 IP 주소가 전달됨"),
    t("Google, Apple, Facebook: 소셜 로그인 선택 시 해당 사업자의 인증 절차 이용"),
    t("chess.com, Lichess 공개 API: 사용자가 연결한 아이디로 공개 대국 기록 조회"),
    t("위 사업자 외에는 이용자 동의 없이 개인정보를 제공하지 않으며, 광고 목적으로 사용하지 않음"),
  ] },
  { h: t("5. 이용자 권리"), list: [
    t("프로필, 설정은 앱에서 직접 열람, 수정, 로그인 수단은 계정 센터에서 연결, 해제"),
    t("계정 센터에서 언제든 계정 탈퇴, 데이터 삭제 가능"),
    t("열람, 정정, 삭제, 처리 정지 요청은 아래 문의처로 접수"),
  ] },
  { h: t("6. 아동 정보"), list: [
    t("만 14세 미만 아동의 가입은 받지 않음. 확인되면 계정과 데이터를 삭제"),
  ] },
  { h: t("7. 안전성 확보 조치"), list: [
    t("전송 구간 암호화(HTTPS), 행 단위 접근 제어(RLS)로 본인 데이터만 접근"),
    t("비밀번호는 인증 서비스가 암호화해 저장하며 운영자가 열람 불가"),
  ] },
  { h: t("8. 국외 이전"), list: [
    t("이전받는 자: 4항의 사업자. 미국 등 해외 서버에서 처리될 수 있음"),
    t("계정과 대국, 게시물 등 저장하는 정보의 보관 위치: 호주 시드니(Supabase)"),
    t("시기와 방법: 서비스를 이용할 때 암호화된 통신으로 전송. 항목과 목적은 1항, 2항, 4항과 같음"),
    t("보유 기간: 회원 탈퇴 또는 위탁 계약 종료 시까지"),
    t("거부 방법: 가입하지 않거나 계정을 탈퇴. 앱 알림은 쓰지 않으면 해당 정보가 이전되지 않음"),
  ] },
  { h: t("9. 기기에 저장하는 정보"), list: [
    t("로그인 유지, 설정, 비로그인 진도를 기기의 브라우저 저장소에 보관. 광고나 방문 추적용 쿠키는 쓰지 않음"),
    t("브라우저 설정에서 사이트 데이터를 지우면 삭제되며, 로그인이 풀리고 비로그인 진도가 사라짐"),
  ] },
  { h: t("10. 문의처"), list: [t("개인정보 보호 담당: OpenChess 운영팀"), t("개인정보 관련 문의: {0}", CONTACT_EMAIL)] },
  { h: t("11. 방침 변경"), list: [
    t("방침을 바꾸면 시행일을 고치고 앱 공지로 안내. 중요한 변경은 다시 동의를 받음"),
    t("이번 변경: 국외 이전, 기기에 저장하는 정보, 외부 서비스, 동의 기록 항목 추가"),
  ] },
];

const TERMS = [
  { h: t("1. 목적"), list: [t("이 약관은 OpenChess가 제공하는 체스 학습, 대국, 퍼즐 서비스의 이용 조건과 운영자, 이용자의 권리와 의무를 정함")] },
  { h: t("2. 계정"), list: [
    t("만 14세 이상만 가입 가능"),
    t("이용자는 정확한 정보로 가입하고 계정을 직접 관리"),
    t("계정 공유, 양도, 판매 금지"),
    t("탈퇴는 계정 센터에서 언제든 가능하며 탈퇴 요청 7일 후 데이터 영구 삭제"),
  ] },
  { h: t("3. 이용자 콘텐츠"), list: [
    t("닉네임, 프로필 사진, 소개, 채팅, 퍼즐 이름 등 이용자가 올린 콘텐츠의 책임은 작성자에게 있음"),
    t("공개로 설정한 퍼즐, 프로필은 다른 이용자에게 표시"),
    t("작성자는 OpenChess가 서비스 제공에 필요한 범위에서 콘텐츠를 저장, 표시하도록 허락"),
  ] },
  { h: t("4. 금지 행위"), list: [
    t("욕설, 혐오, 성적, 폭력적 표현, 괴롭힘, 스팸, 사칭"),
    t("엔진, 외부 도움으로 대국 결과를 조작하는 행위(치팅), 매칭, 레이팅 악용"),
    t("서비스 취약점 악용, 자동화 도구를 이용한 과도한 요청"),
    t("타인의 개인정보 수집, 노출"),
  ] },
  { h: t("5. 신고, 차단, 제재"), list: [
    t("모든 이용자는 채팅 메시지, 프로필을 신고하고 다른 이용자를 차단 가능. 차단하면 서로 메시지, 친구 요청, 도전장 전송 불가"),
    t("운영자는 신고를 검토해 콘텐츠 삭제, 이용 제한, 계정 정지 등을 조치"),
    t("부적절한 콘텐츠 신고는 앱 안의 신고 기능 또는 {0}로 접수", CONTACT_EMAIL),
  ] },
  { h: t("6. 서비스 변경, 중단"), list: [
    t("운영자는 서비스를 개선, 변경할 수 있으며 중대한 변경은 공지"),
    t("점검, 장애, 천재지변 등으로 서비스가 일시 중단될 수 있음"),
    t("분석, 레이팅, 정확도 수치는 참고용이며 정확성을 보증하지 않음"),
  ] },
  { h: t("7. 책임 제한"), list: [
    t("OC 코인, 스킨 등은 서비스 안에서만 쓰며 현금으로 바꿀 수 없음"),
    t("Stockfish 등 오픈소스는 각 라이선스를 따르며, 이 약관이 그 권리를 제한하지 않음"),
    t("운영자는 이용자 간 분쟁, 이용자의 귀책으로 생긴 손해에 책임지지 않음"),
    t("무료로 제공되는 서비스의 데이터 손실에 대해 고의, 중과실이 없는 한 책임지지 않음"),
  ] },
  { h: t("8. 문의 및 준거법"), list: [t("문의: {0}", CONTACT_EMAIL), t("이 약관은 대한민국 법령에 따라 해석")] },
  ...(PAYWALL_OPEN ? [{ h: t("9. 서포터 구독"), list: [
    t("서포터 구독은 월 {0}원(부가세 포함)이며 해지할 때까지 매달 자동 결제", SUPPORTER_PRICE.toLocaleString("en-US")),
    t("해지는 구독 화면에서 언제든 가능. 이미 결제한 기간이 끝날 때까지 혜택 유지"),
    t("첫 결제 후 7일 안에는 전액 환불. 그 밖의 환불은 관련 법령에 따라 문의로 접수"),
    t("미성년자가 법정대리인의 동의 없이 결제하면 본인이나 법정대리인이 취소 가능"),
    t("요금을 올릴 때는 미리 알리고 다시 동의를 받음"),
  ] }] : []),
];

// (v0.6.4) 계정·데이터 삭제 안내(/account-deletion) — Google Play 데이터 삭제 요청 주소, App Store 계정 삭제 안내로 쓴다. 로그인 없이 열려야 한다.
// 삭제 대상 목록은 supabase-setup.sql의 _erase_account가 실제로 지우는 것과 같아야 한다(scripts/check-account-deletion.mjs가 함수 쪽을 검사).
const DELETION = [
  { h: t("1. 앱, 웹에서 직접 삭제"), list: [
    t("OpenChess에 로그인한 뒤 설정 탭에서 계정 센터 열기"),
    t("계정 센터 아래쪽의 \"계정 탈퇴\"를 누르고 아이디를 입력해 확인"),
    t("요청하면 7일의 유예 기간 후 자동으로 영구 삭제되며, 유예 기간에 다시 로그인해 탈퇴를 취소하지 않으면 되돌릴 수 없음"),
  ] },
  { h: t("2. 삭제되는 데이터"), list: [
    t("계정 정보(이메일, 로그인 수단 연결, 아이디, 닉네임, 회원 번호)와 프로필 사진, 소개"),
    t("학습 진도, 퍼즐 풀이 기록과 직접 만든 퍼즐, 대국, 미니게임 기록과 레이팅"),
    t("친구 관계, 채팅 메시지, 알림, 차단 내역"),
    t("알림을 받던 기기 정보, 약관 동의 기록"),
    t("진행 중이던 대국은 기권 처리되어 상대에게 승리로 기록된 뒤 삭제"),
  ] },
  { h: t("3. 삭제 후에도 남는 정보"), list: [
    t("상대의 통계에 이미 반영된 승패, 레이팅 변동 수치는 남지만 탈퇴한 이용자를 알아볼 수 없음"),
    t("상대와 둔 끝난 대국의 수순은 상대의 대국 기록에 남지만 탈퇴한 이용자의 아이디, 닉네임은 표시하지 않음"),
    t("신고 내역(본인이 접수한 신고와 본인에 대한 신고)은 처리 완료 후 1년(처리 전이면 접수 후 2년)까지 보관 후 삭제"),
    t("법령에서 보관을 요구하는 정보는 해당 기간 동안 보관"),
  ] },
  { h: t("4. 로그인할 수 없는 경우"), list: [
    t("가입한 이메일 주소에서 {0}로 \"계정 삭제 요청\"과 아이디(또는 회원 번호)를 보내기", CONTACT_EMAIL),
    t("본인 확인 후 삭제하고 처리 결과를 회신"),
  ] },
  { h: t("5. 문의처"), list: [t("문의: {0}", CONTACT_EMAIL)] },
];

// (v0.9.2, BUG-316) 오픈소스 라이선스(/licenses). 목록과 전문은 scripts/build-licenses.mjs가 설치된 패키지에서 만든다.
//  전문은 새 창 대신 화면 안에서 펼친다(앱에서는 텍스트 파일로 이동하면 돌아올 버튼이 없다).
const linkStyle = { color: T.brass, fontWeight: 700, textDecoration: "none" };
const Ext = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" style={linkStyle}>{children}</a>;
function FullText({ file }) {
  const [open, setOpen] = useState(false), [body, setBody] = useState(null), [failed, setFailed] = useState(false);
  const toggle = async () => {
    setOpen(!open); if (open || body) return;
    setFailed(false);
    try { const r = await fetch("/legal/" + file); if (!r.ok) throw new Error(String(r.status)); setBody(await r.text()); } catch { setFailed(true); }
  };
  return (
    <div style={{ marginTop: 10 }}>
      <button onClick={toggle} aria-expanded={open} className="press" style={{ padding: "8px 14px", borderRadius: 9, border: "none", background: "#3A2516", color: T.ivoryHi, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{open ? t("라이선스 전문 접기") : t("라이선스 전문 보기")}</button>
      {open && failed && <p role="alert" style={{ fontSize: 13, color: T.inkSoft }}>{t("불러오기 실패")}</p>}
      {open && body && <pre tabIndex={0} style={{ margin: "10px 0 0", padding: 14, maxHeight: 420, overflow: "auto", background: "#140B05", borderRadius: 10, fontSize: 11.5, lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: T.ivory }}>{body}</pre>}
    </div>
  );
}
function LicenseList({ items }) {
  return <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>{items.map((x) => (
    <li key={x.name} style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "5px 0", fontSize: 13.5, lineHeight: 1.6 }}>
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{x.url ? <Ext href={x.url}>{x.name}</Ext> : x.name}{x.version ? " " + x.version : ""}</span>
      <span style={{ flexShrink: 0, color: T.inkSoft }}>{x.license}</span>
    </li>))}</ul>;
}
function LicenseBody() {
  const h = { fontSize: 15.5, fontWeight: 800, color: T.brass, margin: "0 0 10px" }, p = { fontSize: 13.5, lineHeight: 1.75, margin: "0 0 8px" }, sec = { marginBottom: 30 };
  return (<>
    <section style={sec}>
      <h2 style={h}>{t("체스 엔진")}</h2>
      <p style={p}>{t("Stockfish는 GNU GPL 버전 3으로 배포되는 자유 소프트웨어. 누구나 같은 조건으로 사용, 수정, 재배포할 수 있으며 보증은 없음")}</p>
      <p style={p}>{t("큰 엔진 파일은 내려받기 쉽게 나누어 담았으며 엔진 내용은 바꾸지 않음")}</p>
      {LICENSES.engines.map((e) => (
        <div key={e.name} style={{ padding: "8px 0", fontSize: 13.5, lineHeight: 1.7 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 14 }}><b style={{ color: T.ivoryHi }}>{e.name}</b><span style={{ color: T.inkSoft }}>{e.license}</span></div>
          <div style={{ color: T.inkSoft }}>{e.copyright}</div>
          <Ext href={e.source}>{t("이 버전의 소스 코드")}</Ext>
        </div>))}
      <p style={{ ...p, color: T.inkSoft }}>Based on <Ext href="https://github.com/official-stockfish/Stockfish">Stockfish</Ext> (c) T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors. NNUE: <Ext href="https://tests.stockfishchess.org/nns">tests.stockfishchess.org/nns</Ext></p>
      <p style={p}>{t("소스 코드를 받을 수 없으면 {0}로 요청", CONTACT_EMAIL)}</p>
      <FullText file="gpl-3.0.txt" />
    </section>
    <section style={sec}><h2 style={h}>{t("라이브러리")}</h2><LicenseList items={LICENSES.libraries} /></section>
    <section style={sec}><h2 style={h}>{t("안드로이드 앱")}</h2><LicenseList items={LICENSES.android} /><FullText file="licenses.txt" /></section>
    <section style={sec}><h2 style={h}>{t("글꼴")}</h2><LicenseList items={LICENSES.fonts.map((name) => ({ name, license: "OFL 1.1", url: "https://fonts.google.com/specimen/" + name.replace(/ /g, "+") }))} /></section>
    <section style={sec}><h2 style={h}>{t("공개 자료")}</h2><LicenseList items={LICENSES.data} /></section>
  </>);
}

export default function LegalPage({ kind }) {
  const isPrivacy = kind === "privacy", isDelete = kind === "account-deletion", isLicense = kind === "licenses";
  const title = isLicense ? t("오픈소스 라이선스") : isDelete ? t("계정 및 데이터 삭제 안내") : isPrivacy ? t("개인정보처리방침") : t("이용약관");
  usePageTitle(title);
  const sections = isDelete ? DELETION : isPrivacy ? PRIVACY : TERMS;
  const other = isPrivacy ? { href: "/terms", label: t("이용약관") } : { href: "/privacy", label: t("개인정보처리방침") };
  const licenseLink = { href: "/licenses", label: t("오픈소스 라이선스") };
  const deletionLink = { href: "/account-deletion", label: t("계정 및 데이터 삭제 안내") };
  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(180deg,#241509,#1B0F07 40%,#1B1009)", color: T.ivory, fontFamily: "'IBM Plex Sans KR', 'Noto Sans Devanagari', 'Noto Sans JP', 'Noto Sans SC', sans-serif" }}>
      <header style={{ borderBottom: "1px solid #000", background: "linear-gradient(180deg,#3A2516,#2A1810)" }}>
        <div className="flex items-center justify-between" style={{ maxWidth: 760, margin: "0 auto", padding: "14px 20px" }}>
          <a href="/" style={{ display: "inline-flex", alignItems: "center" }}>
            <img src="/OpenChessLogo.webp" alt="OpenChess" style={{ display: "block", height: 34, width: "auto" }} />
          </a>
          <LangSwitch />
        </div>
      </header>
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "44px 20px 80px" }}>
        <h1 style={{ fontSize: 26, fontWeight: 900, color: T.ivoryHi, margin: "0 0 6px" }}>{title}</h1>
        <p style={{ fontSize: 12.5, color: T.inkSoft, margin: "0 0 30px" }}>{isLicense ? t("OpenChess가 사용하는 오픈소스와 공개 자료의 저작권, 라이선스 안내") : t("시행일: {0}", fmtDateOnly(EFFECTIVE_ISO, { year: "numeric", month: "long", day: "numeric" }))}</p>
        {/* (v0.7.3) 섹션이 스크롤로 들어올 때 한 번 떠오른다(/about의 Reveal과 같은 곡선). */}
        {isLicense ? <LicenseBody /> : sections.map((s) => (
          <RevealOnce key={s.h} style={{ marginBottom: 26 }}>
          <section>
            <h2 style={{ fontSize: 15.5, fontWeight: 800, color: T.brass, margin: "0 0 10px" }}>{s.h}</h2>
            <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
              {s.list.map((t) => <li key={t} style={{ fontSize: 13.5, lineHeight: 1.75, color: T.ivory }}>{t}</li>)}
            </ul>
          </section>
          </RevealOnce>
        ))}
        <div style={{ display: "flex", gap: 18, marginTop: 40, flexWrap: "wrap" }}>
          <a href={other.href} style={{ color: T.brass, fontSize: 13, fontWeight: 700, textDecoration: "none" }}>{tx("{0} 보기", other.label)}</a>
          {!isDelete && <a href={deletionLink.href} style={{ color: T.brass, fontSize: 13, fontWeight: 700, textDecoration: "none" }}>{tx("{0} 보기", deletionLink.label)}</a>}
          {!isLicense && <a href={licenseLink.href} style={{ color: T.brass, fontSize: 13, fontWeight: 700, textDecoration: "none" }}>{tx("{0} 보기", licenseLink.label)}</a>}
          <a href="/" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: T.inkSoft, fontSize: 13, fontWeight: 700, textDecoration: "none" }}>{tx("{0} OpenChess로 돌아가기", <ArrowLeft size={13} />)}</a>
        </div>
      </main>
      <ScrollTopButton label={t("맨 위로")} threshold={500} />
    </div>
  );
}
