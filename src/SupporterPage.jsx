import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, Star } from "./components/ocIcons.jsx";
import LangSwitch from "./components/LangSwitch.jsx";
import { refreshAccessToken } from "./app/shell.jsx";
import { SB_TOKEN } from "./lib/supabaseClient.js";
import { BUSINESS_INFO, CONTACT_EMAIL, apiUrl } from "./lib/siteConfig.js";
import { SUPPORTER_PRICE } from "./lib/supporter.js";
import { isNativeApp } from "./lib/nativeApp.js";
import { T } from "./lib/theme.js";
import { t, tx, fmtDateOnly } from "./lib/i18n.js";
import { usePageTitle } from "./lib/pageTitle.js";

// (v0.9.6) 서포터 구독 화면(/supporter). 카드 번호는 토스페이먼츠 화면에서만 입력받고 OpenChess를 거치지 않는다.
//  금액, 구독 상태, 환불 가능 여부는 모두 서버가 정한 것을 보여 주기만 한다(api/_lib/billing.js).
//  앱에서는 결제 버튼을 보이지 않는다(앱 안의 디지털 상품은 스토어 결제만 쓸 수 있다).
const FONT = "'IBM Plex Sans KR', 'Noto Sans Devanagari', 'Noto Sans JP', 'Noto Sans SC', sans-serif";
const SDK = "https://js.tosspayments.com/v2/standard";
const won = (n) => Number(n || 0).toLocaleString("en-US");
const day = (iso) => fmtDateOnly(iso, { year: "numeric", month: "long", day: "numeric" });

async function api(action, body) {
  const call = () => fetch(apiUrl("/api/pvp-finish"), { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_TOKEN }, body: JSON.stringify({ action, ...body }) });
  let r = await call();
  if (r.status === 401 && await refreshAccessToken()) r = await call();
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || String(r.status)), { code: j.error });
  return j;
}
function loadToss() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  return new Promise((ok, no) => {
    const s = document.createElement("script"); s.src = SDK;
    s.onload = () => (window.TossPayments ? ok(window.TossPayments) : no(new Error("sdk"))); s.onerror = () => { s.remove(); no(new Error("sdk")); };
    document.head.appendChild(s);
  });
}
// 카드 등록을 마치고 돌아온 주소의 값. 한 번 읽고 바로 지운다(새로고침하거나 주소를 공유해도 다시 쓰이지 않게).
function takeReturn() {
  const q = new URLSearchParams(window.location.search), v = { authKey: q.get("authKey"), customerKey: q.get("customerKey"), fail: q.get("code") };
  if (v.authKey || v.fail) { const lang = q.get("lang"); window.history.replaceState(null, "", "/supporter" + (lang ? "?lang=" + encodeURIComponent(lang) : "")); }
  return v;
}
const RETURNED = typeof window === "undefined" ? {} : takeReturn();
const RESULT = {
  done: () => t("구독 시작. 지금부터 서포터 혜택 적용"), active: () => t("변경 완료"), canceled: () => t("해지 완료. 남은 기간까지 혜택 유지"), refunded: () => t("환불 완료. 카드사에 따라 며칠 걸릴 수 있음"),
  card_failed: () => t("카드 등록 실패. 다른 카드로 다시 시도"), failed: () => t("결제 거절. 카드 한도나 상태를 확인한 뒤 다시 시도"), pending: () => t("결제 결과 확인 중. 잠시 후 새로고침"), refund_failed: () => t("환불 실패. 잠시 후 다시 시도하거나 문의"),
  none: () => t("처리 실패. 잠시 후 다시 시도"),
};
const GOOD = new Set(["done", "active", "canceled", "refunded"]);

const btn = (kind) => ({ padding: kind === "main" ? "14px 18px" : "9px 14px", width: kind === "main" ? "100%" : "auto", borderRadius: 11, border: "none", fontFamily: FONT, fontSize: kind === "main" ? 15.5 : 13, fontWeight: 800, cursor: "pointer", background: kind === "main" ? T.brass : "#EADBBD", color: T.ink });
const card = { background: T.paper, color: T.ink, borderRadius: 14, padding: 18, marginBottom: 14, border: "1px solid #DCCBA8" };

export default function SupporterPage() {
  usePageTitle(t("OpenChess 서포터"));
  const native = isNativeApp();
  const [st, setSt] = useState(null);          // 서버가 준 상태
  const [view, setView] = useState("loading");  // loading | login | closed | error | ready
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);         // { text, good }
  const [agreed, setAgreed] = useState({ renew: false, minor: false });
  const [ask, setAsk] = useState("");           // 해지나 환불을 한 번 더 확인
  const show = (r) => { if (r && RESULT[r]) setMsg({ text: RESULT[r](), good: GOOD.has(r) }); };
  const apply = useCallback((j) => { if (j.closed) { setView("closed"); return; } setSt(j); setView("ready"); show(j.result); }, []);

  const load = useCallback(async () => {
    setView("loading");
    try {
      if (!SB_TOKEN && !(await refreshAccessToken())) { setView("login"); return; }
      const { authKey, customerKey, fail } = RETURNED;
      RETURNED.authKey = null; RETURNED.fail = null;
      if (authKey) {
        setBusy("confirm");
        try { apply(await api("billing_confirm", { authKey, customerKey, agreed: true })); return; }
        catch (e) { setMsg({ text: e.code === "customer" ? t("카드를 등록한 계정과 지금 계정이 다름. 결제하지 않음") : t("결제 결과 확인 중. 잠시 후 새로고침"), good: false }); }
        finally { setBusy(""); }
      } else if (fail) setMsg({ text: /CANCEL/.test(fail) ? t("카드 등록 취소") : t("카드 등록 실패. 다른 카드로 다시 시도"), good: false });
      apply(await api("billing_state"));
    } catch { setView("error"); }
  }, [apply]);
  useEffect(() => { load(); }, [load]);

  // 토스 화면으로 옮겨 간다(현재 창 이동). 성공과 실패 모두 이 주소로 돌아온다.
  const register = async () => {
    setBusy("start"); setMsg(null);
    try {
      const [{ clientKey, customerKey }, Toss] = await Promise.all([api("billing_start"), loadToss()]);
      const redirect = window.location.origin + "/supporter" + window.location.search;
      await Toss(clientKey).payment({ customerKey }).requestBillingAuth({ method: "CARD", successUrl: redirect, failUrl: redirect, windowTarget: "self" });
    } catch (e) {
      setBusy("");
      setMsg({ text: e.code === "restricted" ? t("지금은 구독할 수 없는 계정") : /CANCEL/.test(String(e.code)) ? t("카드 등록 취소") : t("결제 화면을 열지 못함. 연결을 확인하고 다시 시도"), good: false });
    }
  };
  const act = async (action) => {
    setBusy(action); setMsg(null); setAsk("");
    try { apply(await api(action)); } catch { setMsg({ text: RESULT.none(), good: false }); }
    setBusy("");
  };

  const on = !!(st && st.until), renewing = on && st.status === "active", ended = on && st.status === "canceled", late = st && st.status === "past_due";
  const ready = agreed.renew && agreed.minor;
  const box = (k, text) => (
    <label style={{ display: "flex", gap: 9, alignItems: "flex-start", fontSize: 13, lineHeight: 1.55, marginBottom: 10, cursor: "pointer" }}>
      <input type="checkbox" checked={agreed[k]} onChange={(e) => setAgreed((a) => ({ ...a, [k]: e.target.checked }))} style={{ width: 18, height: 18, marginTop: 1, accentColor: T.brass, flexShrink: 0 }} />
      <span>{text}</span>
    </label>
  );
  const confirmRow = (key, text, yes) => (
    <div role="alertdialog" aria-label={yes} style={{ background: "#F3E6CB", borderRadius: 11, padding: 13, marginTop: 12, fontSize: 13, lineHeight: 1.6 }}>
      {text}
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <button className="press" style={{ ...btn(), background: "#9C3B2E", color: "#fff" }} onClick={() => act(key)}>{yes}</button>
        <button className="press" style={btn()} onClick={() => setAsk("")}>{t("닫기")}</button>
      </div>
    </div>
  );
  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(180deg,#241509,#1B0F07 40%,#1B1009)", color: T.ivory, fontFamily: FONT }}>
      <header style={{ borderBottom: "1px solid #000", background: "linear-gradient(180deg,#3A2516,#2A1810)" }}>
        <div className="flex items-center justify-between" style={{ maxWidth: 560, margin: "0 auto", padding: "14px 20px" }}>
          <a href="/" style={{ display: "inline-flex", alignItems: "center" }}><img src="/OpenChessLogo.webp" alt="OpenChess" style={{ display: "block", height: 34, width: "auto" }} /></a>
          <LangSwitch />
        </div>
      </header>
      <main style={{ maxWidth: 560, margin: "0 auto", padding: "30px 16px 70px" }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <Star size={46} style={{ color: T.brassHi }} />
          <h1 style={{ fontSize: 25, fontWeight: 900, color: T.ivoryHi, margin: "8px 0 4px" }}>{t("OpenChess 서포터")}</h1>
          {!native && view !== "closed" && <div style={{ fontSize: 15, fontWeight: 700, color: T.brassHi }}>{t("월 {0}원", won((st && st.price) || SUPPORTER_PRICE))}</div>}
        </div>

        {st && st.test && <div style={{ ...card, background: "#2A1810", color: T.brassHi, borderColor: T.brass, fontSize: 13, fontWeight: 700 }}>{t("시험 모드. 실제로 결제되지 않음")}</div>}
        {msg && <div role="status" style={{ ...card, fontSize: 13.5, fontWeight: 700, color: msg.good ? "#3F6B2A" : "#9C3B2E" }}>{msg.text}</div>}

        <section style={card}>
          <h2 style={{ fontSize: 14.5, fontWeight: 800, margin: "0 0 10px" }}>{t("서포터 혜택")}</h2>
          {[[t("빠른 리뷰"), t("기다림을 줄인 게임 리뷰")], [t("광고 없는 분석 화면"), t("리뷰를 기다리는 동안 광고 대신 MILKU와 KOKOA 삽화 표시")]].map(([h, d]) => (
            <div key={h} style={{ display: "flex", gap: 10, padding: "7px 0" }}>
              <Check size={17} style={{ color: T.brass, flexShrink: 0, marginTop: 2 }} />
              <div><div style={{ fontSize: 14, fontWeight: 800 }}>{h}</div><div style={{ fontSize: 12.5, color: T.inkSoft, lineHeight: 1.5 }}>{d}</div></div>
            </div>))}
          <div style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 8 }}>{t("게임 리뷰, 대국, 퍼즐, 학습은 구독하지 않아도 무료")}</div>
        </section>

        {(view === "loading" || busy === "confirm") && <div role="status" style={{ ...card, fontSize: 13.5 }}>{busy === "confirm" ? t("결제 처리 중. 창을 닫지 말고 잠시 대기") : t("불러오는 중…")}</div>}
        {view === "login" && <section style={card}><div style={{ fontSize: 13.5, marginBottom: 12 }}>{t("구독하려면 로그인 필요")}</div><a href="/setting" style={{ ...btn(), display: "inline-block", textDecoration: "none" }}>{t("로그인하러 가기")}</a></section>}
        {view === "closed" && <div style={{ ...card, fontSize: 13.5 }}>{t("아직 열리지 않은 기능")}</div>}
        {view === "error" && <section style={card}><div role="alert" style={{ fontSize: 13.5, marginBottom: 12 }}>{t("불러오기 실패")}</div><button className="press" style={btn()} onClick={load}>{t("다시 시도")}</button></section>}

        {view === "ready" && (on || late) && (
          <section style={card}>
            <h2 style={{ fontSize: 14.5, fontWeight: 800, margin: "0 0 10px" }}>{t("내 구독")}</h2>
            <div style={{ fontSize: 13.5, lineHeight: 1.8 }}>
              {renewing && <div>{t("다음 결제: {0}", day(st.next_charge_at))}</div>}
              {ended && <div>{t("해지됨. {0}까지 혜택 유지", day(st.until))}</div>}
              {late && <div style={{ color: "#9C3B2E", fontWeight: 700 }}>{t("정기결제 실패. 카드를 바꾸면 바로 다시 결제")}</div>}
              {on && !renewing && !ended && !late && <div>{t("{0}까지 혜택 유지", day(st.until))}</div>}
              {st.card && <div>{t("결제 카드: {0}", st.card)}</div>}
            </div>
            {!native && <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              {ended && st.has_card && <button className="press" disabled={!!busy} style={btn()} onClick={() => act("billing_resume")}>{t("해지 취소")}</button>}
              {(renewing || late) && <button className="press" disabled={!!busy} style={btn()} onClick={register}>{t("카드 변경")}</button>}
              {(renewing || late) && <button className="press" disabled={!!busy} style={btn()} onClick={() => setAsk("cancel")}>{t("구독 해지")}</button>}
              {st.refundable && <button className="press" disabled={!!busy} style={btn()} onClick={() => setAsk("refund")}>{t("환불")}</button>}
            </div>}
            {ask === "cancel" && confirmRow("billing_cancel", t("다음 달부터 결제하지 않음. 이미 결제한 기간은 끝까지 이용 가능"), t("해지하기"))}
            {ask === "refund" && confirmRow("billing_refund", t("전액 환불하고 혜택을 바로 종료. 첫 결제 후 7일 안에 한 번만 가능"), t("환불받기"))}
          </section>
        )}

        {view === "ready" && !native && !on && !late && (
          <section style={card}>
            {box("renew", t("매달 {0}원 자동 결제에 동의. 해지는 이 화면에서 언제든 가능하며 다음 결제부터 멈춤", won(st.price || SUPPORTER_PRICE)))}
            {box("minor", t("만 19세 이상이거나 법정대리인의 동의를 받음. 미성년자가 동의 없이 결제하면 본인이나 법정대리인이 취소 가능"))}
            <button className="press" disabled={!ready || !!busy || st.pending} onClick={register} style={{ ...btn("main"), opacity: ready && !busy && !st.pending ? 1 : 0.5, cursor: ready && !busy ? "pointer" : "default", marginTop: 4 }}>{busy === "start" ? t("결제 화면 여는 중…") : t("월 {0}원으로 구독", won(st.price || SUPPORTER_PRICE))}</button>
            <div style={{ fontSize: 12, color: T.inkSoft, lineHeight: 1.6, marginTop: 10 }}>{t("카드 등록과 결제는 토스페이먼츠에서 처리. 카드 번호는 OpenChess에 저장하지 않음")}</div>
          </section>
        )}

        {view === "ready" && st.payments && st.payments.length > 0 && (
          <section style={card}>
            <h2 style={{ fontSize: 14.5, fontWeight: 800, margin: "0 0 8px" }}>{t("결제 내역")}</h2>
            {st.payments.map((p) => (
              <div key={p.order_id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "7px 0", flexWrap: "wrap" }}>
                <span>{day(p.at)}</span>
                <span style={{ color: T.inkSoft }}>{p.status === "done" ? t("결제 완료") : p.status === "refunded" ? t("환불됨") : t("결제 실패")}</span>
                <span style={{ fontWeight: 700 }}>{t("{0}원", won(p.amount))}</span>
                {/^https:\/\/([a-z0-9-]+\.)*tosspayments\.com\//.test(p.receipt_url || "") && <a href={p.receipt_url} target="_blank" rel="noopener noreferrer" style={{ color: "#7A5418", fontWeight: 700 }}>{t("영수증")}</a>}
              </div>))}
          </section>
        )}

        <div style={{ fontSize: 12, color: "#B8A78C", lineHeight: 1.7 }}>
          {t("문의: {0}", CONTACT_EMAIL)}
          {BUSINESS_INFO.map(([k, v]) => <div key={k}>{k} {v}</div>)}
          <div style={{ display: "flex", gap: 16, marginTop: 14, flexWrap: "wrap" }}>
            <a href="/terms" style={{ color: T.brass, fontWeight: 700, textDecoration: "none" }}>{t("이용약관")}</a>
            <a href="/privacy" style={{ color: T.brass, fontWeight: 700, textDecoration: "none" }}>{t("개인정보처리방침")}</a>
            <a href="/setting" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#B8A78C", fontWeight: 700, textDecoration: "none" }}>{tx("{0} OpenChess로 돌아가기", <ArrowLeft size={13} />)}</a>
          </div>
        </div>
      </main>
    </div>
  );
}
