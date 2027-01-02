// (v0.9.7, 사용자 요청) 의견 보내기 창과 개발자 모드의 의견 목록. 서버 호출과 기기 정보는 lib/feedback.js.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { T } from "../lib/theme.js";
import { t, lang, fmtDate } from "../lib/i18n.js";
import { isNativeApp, openMailto } from "../lib/nativeApp.js";
import { FEEDBACK_DAILY, FEEDBACK_KINDS, FEEDBACK_MAX, deviceSummary, feedbackForDev, feedbackKindLabel, feedbackMine, feedbackReply, feedbackSend, feedbackSetStatus, inquiryMailUrl } from "../lib/feedback.js";
import { APP_VERSION } from "../app/changelog.js";
import { TABS } from "../app/shell.jsx";
import { Sheet, primaryBtn } from "./chatPlus.jsx";

const when = (iso) => fmtDate(iso, { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const screenLabel = (key) => { const f = TABS.find((x) => x.key === key); return f ? f.label : key === "etc" ? t("기타") : key || ""; };
const box = { width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 9, border: "1px solid #C9B58C", background: "#fff", fontSize: 13, color: T.ink, resize: "vertical", fontFamily: "inherit", lineHeight: 1.5 };
const label = { fontSize: 11.5, fontWeight: 700, color: T.inkSoft, margin: "0 0 6px" };
const text = { fontSize: 12.5, color: T.ink, whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.55 };
const small = { padding: "6px 12px", borderRadius: 8, border: "1px solid #C9B58C", background: "#fff", color: T.ink, fontWeight: 800, fontSize: 12, cursor: "pointer" };
function Choices({ items, value, onChange, name }) {
  return (
    <div role="radiogroup" aria-label={name} style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
      {items.map((x) => {
        const on = value === x.key;
        return <button key={x.key} type="button" role="radio" aria-checked={on} onClick={() => onChange(x.key)} className="press" style={{ ...small, padding: "8px 13px", borderColor: on ? T.brass : "#C9B58C", background: on ? "rgba(196,154,80,.24)" : "#fff" }}>{x.label}</button>;
      })}
    </div>
  );
}

// 창을 실수로 닫아도 쓰던 글이 남게 이 접속 동안 기억한다. 보내면 지운다.
let draft = { uid: null, kind: "bug", body: "" };
function SendForm({ myUid, user, fromTab, onSent }) {
  const [form, setForm] = useState(() => (draft.uid === myUid ? draft : { uid: myUid, kind: "bug", body: "" }));
  const [screen, setScreen] = useState(fromTab || "etc");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const put = (patch) => setForm((f) => (draft = { ...f, ...patch }));
  const [device] = useState(() => deviceSummary({ ua: navigator.userAgent, native: isNativeApp(), width: window.innerWidth, height: window.innerHeight, lang, touch: navigator.maxTouchPoints }));
  const ready = !!form.body.trim() && !busy;
  const submit = async () => {
    if (!ready) return;
    setBusy(true); setError("");
    const r = await feedbackSend({ kind: form.kind, body: form.body.trim(), screen, version: APP_VERSION, device });
    setBusy(false);
    if (r.ok) { draft = { uid: myUid, kind: "bug", body: "" }; onSent(); }
    else setError(r.error === "limit" ? t("하루에 {0}건까지 전송 가능", FEEDBACK_DAILY) : t("전송 실패. 쓴 내용은 그대로 있음. 잠시 후 다시 시도"));
  };
  return (
    <div>
      <p style={label}>{t("의견 유형")}</p>
      <Choices items={FEEDBACK_KINDS} value={form.kind} onChange={(kind) => put({ kind })} name={t("의견 유형")} />
      <p style={label}>{t("관련 화면")}</p>
      <Choices items={[...TABS.map(({ key, label: l }) => ({ key, label: l })), { key: "etc", label: t("기타") }]} value={screen} onChange={setScreen} name={t("관련 화면")} />
      <textarea value={form.body} onChange={(e) => put({ body: e.target.value.slice(0, FEEDBACK_MAX) })} rows={6} maxLength={FEEDBACK_MAX} aria-label={t("내용")} style={box}
        placeholder={form.kind === "bug" ? t("무엇을 했을 때 어떻게 달랐는지") : form.kind === "idea" ? t("어떤 점이 바뀌면 좋을지") : t("내용")} />
      <div style={{ textAlign: "right", fontSize: 11, color: T.inkSoft, margin: "3px 0 10px" }}>{form.body.length} / {FEEDBACK_MAX}</div>
      {error && <p role="alert" style={{ fontSize: 12, color: T.blunder, fontWeight: 700, margin: "0 0 8px" }}>{error}</p>}
      <button onClick={submit} disabled={!ready} className="press" style={primaryBtn(ready)}>{busy ? t("보내는 중…") : t("의견 보내기")}</button>
      <p style={{ fontSize: 11, color: T.inkSoft, margin: "10px 0 0", lineHeight: 1.6 }}>
        {t("함께 전송되는 정보: 아이디, 관련 화면, 앱 버전 {0}, 기기 정보({1})", APP_VERSION, device)}<br />
        {t("의견 확인과 답장에만 사용. 처리 완료 후 1년(처리 전이면 접수 후 2년)이 지나거나 탈퇴하면 삭제")}
      </p>
      <MailLink user={user} body={form.body} />
    </div>
  );
}
function MailLink({ user, body = "" }) {
  return <button onClick={() => openMailto(inquiryMailUrl(user, body))} className="press" style={{ display: "block", margin: "12px auto 0", padding: "4px 8px", background: "none", border: "none", color: T.inkSoft, fontSize: 12, fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}>{t("이메일로 문의하기")}</button>;
}
const loadError = (e) => <p role="alert" style={{ fontSize: 12, color: T.blunder, fontWeight: 700 }}>{e === "setup" ? t("서버에 반영되지 않음. supabase-setup.sql 재실행 필요") : t("불러오기 실패")}</p>;
function MyList({ myUid, focusId, justSent }) {
  const [state, setState] = useState({ loading: true, rows: [], error: null });
  const focusRef = useRef(null);
  useEffect(() => { let dead = false; feedbackMine(myUid).then((r) => { if (!dead) setState({ loading: false, rows: r.rows, error: r.ok ? null : "failed" }); }); return () => { dead = true; }; }, [myUid]);
  useEffect(() => { if (focusRef.current) focusRef.current.scrollIntoView({ block: "nearest" }); }, [state.rows]);
  return (
    <div>
      {justSent && <p role="status" style={{ fontSize: 12.5, color: T.ink, fontWeight: 700, padding: "9px 11px", borderRadius: 9, background: "rgba(196,154,80,.2)", margin: "0 0 10px" }}>{t("전송 완료. 답장이 오면 알림으로 안내")}</p>}
      {state.loading && <p style={{ fontSize: 12.5, color: T.inkSoft }}>{t("불러오는 중…")}</p>}
      {state.error && loadError(state.error)}
      {!state.loading && !state.error && !state.rows.length && <p style={{ fontSize: 12.5, color: T.inkSoft }}>{t("보낸 의견 없음")}</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {state.rows.map((r) => (
          <div key={r.id} ref={r.id === focusId ? focusRef : null} style={{ padding: "10px 12px", borderRadius: 10, background: "#fff", border: "1px solid " + (r.id === focusId ? T.brass : "#E4D5B6") }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11, color: T.inkSoft, fontWeight: 700, marginBottom: 5 }}>
              <span>{feedbackKindLabel(r.kind)}, {when(r.created_at)}</span><span style={{ flexShrink: 0 }}>{r.reply ? t("답장 도착") : r.status === "done" ? t("확인함") : t("확인 전")}</span>
            </div>
            <div style={text}>{r.body}</div>
            {r.reply && (
              <div style={{ marginTop: 9, padding: "9px 11px", borderRadius: 9, background: "#FBF5E8" }}>
                <div style={{ fontSize: 11, color: T.inkSoft, fontWeight: 700, marginBottom: 4 }}>{t("OpenChess의 답장")}, {when(r.replied_at)}</div>
                <div style={text}>{r.reply}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
/** start: { view: "send" | "list", id } — 알림에서 열면 그 의견이 보이는 목록으로 시작한다. */
export function FeedbackSheet({ myUid, user, start, fromTab, onLogin, onClose }) {
  const [view, setView] = useState(start.view || "send"), [sent, setSent] = useState(false);
  useEffect(() => { setView(start.view || "send"); setSent(false); }, [start]);
  if (!myUid) return (
    <Sheet title={t("문의하기")} onClose={onClose}>
      <p style={{ ...text, margin: "0 0 12px" }}>{t("로그인하면 앱 안에서 의견을 보내고 답장 수신 가능")}</p>
      <button onClick={onLogin} className="press" style={primaryBtn()}>{t("로그인")}</button>
      <MailLink />
    </Sheet>
  );
  const tab = (k, l) => <button key={k} role="tab" aria-selected={view === k} onClick={() => { setView(k); setSent(false); }} className="press" style={{ ...small, flex: 1, padding: "9px 0", borderColor: view === k ? T.brass : "#E4D5B6", background: view === k ? "rgba(196,154,80,.24)" : "transparent" }}>{l}</button>;
  return (
    <Sheet title={t("문의하기")} onClose={onClose} width={440}>
      <div role="tablist" style={{ display: "flex", gap: 6, marginBottom: 14 }}>{tab("send", t("의견 보내기"))}{tab("list", t("보낸 의견"))}</div>
      {view === "send" ? <SendForm key={myUid} myUid={myUid} user={user} fromTab={fromTab} onSent={() => { setSent(true); setView("list"); }} />
        : <MyList key={myUid} myUid={myUid} focusId={start.id || null} justSent={sent} />}
    </Sheet>
  );
}

// ---- 개발자 모드 ----
function DevRow({ r, onChanged }) {
  const [reply, setReply] = useState(r.reply || ""), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const done = r.status === "done", body = reply.trim(), changed = !!body && body !== (r.reply || "");
  const run = async (job, patch) => { if (busy) return; setBusy(true); setMsg(""); const ok = await job(); setBusy(false); if (ok) onChanged(r.id, patch); else setMsg(t("저장 실패")); };
  return (
    <div style={{ padding: "10px 12px", borderRadius: 10, background: "#fff", border: "1px solid " + (done ? "#E4D5B6" : T.brass) }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: T.ink }}>{feedbackKindLabel(r.kind)}, @{r.username || "?"}</div>
      <div style={{ fontSize: 11, color: T.inkSoft, margin: "2px 0 6px", wordBreak: "break-word" }}>#{r.id}, {when(r.created_at)}<br />{[screenLabel(r.screen), r.app_version && "v" + r.app_version, r.device].filter(Boolean).join(", ")}</div>
      <div style={text}>{r.body}</div>
      <textarea value={reply} onChange={(e) => setReply(e.target.value.slice(0, FEEDBACK_MAX))} rows={2} maxLength={FEEDBACK_MAX} aria-label={t("답장")} placeholder={t("답장")} style={{ ...box, marginTop: 8 }} />
      {r.replied_at && <div style={{ fontSize: 11, color: T.inkSoft, marginTop: 3 }}>{t("답장함, {0}", when(r.replied_at))}</div>}
      {msg && <p role="alert" style={{ fontSize: 11.5, color: T.blunder, fontWeight: 700, margin: "5px 0 0" }}>{msg}</p>}
      <div style={{ marginTop: 8, display: "flex", justifyContent: "flex-end", gap: 6 }}>
        <button disabled={busy} onClick={() => run(() => feedbackSetStatus(r.id, done ? "open" : "done"), { status: done ? "open" : "done" })} className="press" style={small}>{done ? t("처리 대기") : t("처리 완료")}</button>
        <button disabled={busy || !changed} onClick={() => run(() => feedbackReply(r.id, body), { reply: body, replied_at: new Date().toISOString(), status: "done" })} className="press" style={{ ...small, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", opacity: busy || !changed ? 0.5 : 1, cursor: busy || !changed ? "default" : "pointer" }}>{r.reply ? t("답장 수정") : t("답장 보내기")}</button>
      </div>
    </div>
  );
}
export function FeedbackDevPanel() {
  const [state, setState] = useState({ loading: true, rows: [], error: null }), [filter, setFilter] = useState("open");
  const load = useCallback(async () => { setState((s) => ({ ...s, loading: true })); const r = await feedbackForDev(); setState({ loading: false, rows: r.rows, error: r.ok ? null : r.error }); }, []);
  useEffect(() => { load(); }, [load]);
  const open = state.rows.filter((r) => r.status === "open").length, rows = state.rows.filter((r) => filter === "all" || r.status === filter);
  const seg = (k, l) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)} className="press" style={{ ...small, borderColor: filter === k ? T.brass : "#C9B58C", background: filter === k ? "rgba(196,154,80,.22)" : "#fff" }}>{l}</button>;
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "8px 0 10px" }}>
        {seg("open", t("처리 대기") + (open ? " " + open : ""))}{seg("done", t("처리 완료"))}{seg("all", t("전체"))}
        <button onClick={load} className="press" style={{ ...small, marginLeft: "auto" }}>{state.loading ? t("불러오는 중…") : t("새로 고침")}</button>
      </div>
      {state.error && loadError(state.error)}
      {!state.loading && !state.error && !rows.length && <p style={{ fontSize: 12, color: T.inkSoft }}>{t("의견 없음")}</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 520, overflowY: "auto" }}>
        {rows.map((r) => <DevRow key={r.id} r={r} onChanged={(id, patch) => setState((s) => ({ ...s, rows: s.rows.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))} />)}
      </div>
    </div>
  );
}
