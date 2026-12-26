// (v0.9.2) 필수 동의 체크 목록(가입, 소셜 첫 로그인, 재동의가 같이 쓴다)과 재동의 창. 동의 버전과 기록은 lib/consent.js.
import React, { useState } from "react";
import { t, tx } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
import { CONSENT_KEYS, allAgreed, recordConsent } from "../lib/consent.js";

const LINK = { color: "#5A3A22", fontWeight: 800 };
const doc = (href, label) => <a href={href} target="_blank" rel="noopener noreferrer" style={LINK}>{label}</a>;

export function ConsentChecks({ value, onChange }) {
  const all = allAgreed(value);
  const row = (key, checked, set, label, bold) => (
    <label key={key} style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "5px 0", fontSize: 12.5, lineHeight: 1.5, fontWeight: bold ? 800 : 600, color: T.ink, cursor: "pointer" }}>
      <input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} style={{ width: 17, height: 17, margin: "1px 0 0", flexShrink: 0, accentColor: "#5A3A22", cursor: "pointer" }} />
      <span>{label}</span>
    </label>
  );
  const one = (k, label) => row(k, !!value[k], (on) => onChange({ ...value, [k]: on }), label);
  return (
    <div style={{ margin: "4px 0 10px" }}>
      {row("all", all, (on) => onChange(Object.fromEntries(CONSENT_KEYS.map((k) => [k, on]))), t("필수 항목에 모두 동의"), true)}
      <div style={{ height: 1, background: "#C9B58C", margin: "4px 0" }} />
      {one("age", t("만 14세 이상(필수)"))}
      {one("terms", tx("{0} 동의(필수)", doc("/terms", t("이용약관"))))}
      {one("privacy", tx("{0}에 따른 개인정보 수집, 이용 동의(필수)", doc("/privacy", t("개인정보처리방침"))))}
      <p style={{ fontSize: 11, color: T.inkSoft, lineHeight: 1.55, margin: "2px 0 0 25px" }}>{t("이메일, 아이디, 이용 기록을 회원 식별과 기록 저장에 사용하고 탈퇴 7일 후 삭제. 동의를 거부할 수 있으나 계정을 이용할 수 없음")}</p>
    </div>
  );
}

/** 약관이나 방침이 바뀌었거나 동의 기록이 없는 계정에 로그인 직후 뜬다. 동의하거나 로그아웃만 할 수 있다. */
export function ConsentModal({ onAgreed, onLogout }) {
  const [value, setValue] = useState({}), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const ready = allAgreed(value) && !busy;
  const agree = async () => {
    if (!ready) return;
    setBusy(true); setErr("");
    try { await recordConsent(); onAgreed(); } catch { setErr(t("동의 저장 실패. 잠시 후 다시 시도")); setBusy(false); }
  };
  return (
    <div className="oc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="oc-consent-title" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.75)", zIndex: 390, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 360, maxHeight: "100%", overflowY: "auto", boxSizing: "border-box", background: "linear-gradient(180deg,#F2E8D5,#E2D2B2)", borderRadius: 16, padding: 22, boxShadow: "0 20px 50px -10px rgba(0,0,0,.7)" }}>
        <div id="oc-consent-title" style={{ fontSize: 17, fontWeight: 800, color: T.ink, marginBottom: 8 }}>{t("약관과 개인정보처리방침 동의")}</div>
        <p style={{ fontSize: 12.5, fontWeight: 600, color: T.ink, lineHeight: 1.65, margin: "0 0 8px" }}>{t("약관과 방침이 바뀌어 동의가 필요함. 동의하지 않고 로그아웃해도 계정과 기록은 그대로 남음")}</p>
        <ConsentChecks value={value} onChange={setValue} />
        {err && <div role="alert" style={{ fontSize: 12, color: T.blunder, marginBottom: 8 }}>{err}</div>}
        <button onClick={agree} disabled={!ready} className="press" style={{ width: "100%", padding: "11px 0", borderRadius: 10, border: "none", background: "linear-gradient(180deg,#3A2516,#241509)", color: T.ivoryHi, fontWeight: 800, cursor: ready ? "pointer" : "default", opacity: ready ? 1 : .5, marginBottom: 8 }}>{busy ? t("처리 중…") : t("동의하고 계속")}</button>
        <button onClick={onLogout} disabled={busy} className="press" style={{ width: "100%", padding: "8px 0", border: "none", background: "transparent", color: T.inkSoft, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{t("로그아웃")}</button>
        <div style={{ textAlign: "center", fontSize: 11.5, marginTop: 4 }}>{doc("/account-deletion", t("계정 및 데이터 삭제 안내"))}</div>
      </div>
    </div>
  );
}
