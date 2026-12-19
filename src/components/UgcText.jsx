// (v0.6.5 기능, 사용자 요청) 다른 사람이 쓴 글(수 설명 "note"·프로필 소개글 "bio")을 내 언어로 번역해 보여 주는 래퍼.
// 번역이 없거나 꺼져 있으면(설정 > 언어) 원문을 그대로 그린다. 번역됐을 때만 "원문 보기" 토글이 붙는다.
// (v0.7.5) 분석 탭의 주요 분기점·편집자가 쓴 수 추천 이유("content")도 번역한다.
// 채팅 메시지에는 쓰지 않는다 — kind는 "note"·"bio"·"content"뿐이고 scripts/check-ugc-translate.mjs가 채팅 화면의 사용을 막는다.
import { useState, useEffect, useSyncExternalStore } from "react";
import { Languages } from "./ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { loadUgcTranslatePref } from "../lib/prefs.js";
import { peekTranslation, requestTranslation } from "../lib/ugcTranslate.js";

const subscribePref = (cb) => { window.addEventListener("occ-ugc-translate", cb); return () => window.removeEventListener("occ-ugc-translate", cb); };
// (v0.8.5, 사용자 요청) 내가 쓴 글(내 프로필 소개, 내 수 설명 등)은 자동 번역하지 않는다 — 지금 로그인한 계정 uid는 App이 setUgcSelf로 알려 주고,
//  글마다 쓴 사람(authorUid)이나 mine을 넘겨 비교한다. scripts/check-ugc-translate.mjs가 모든 사용처에 작성자 정보가 있는지 검사한다.
let SELF_UID = null;
export function setUgcSelf(uid) { SELF_UID = uid || null; }
const isMine = (authorUid, mine) => !!mine || (!!SELF_UID && !!authorUid && authorUid === SELF_UID);

/** 번역문(없으면 null). 설정이 꺼지면 즉시 null. */
export function useUgcTranslation(text, kind, own = false) {
  const on = useSyncExternalStore(subscribePref, loadUgcTranslatePref, () => true) && !own;
  const [res, setRes] = useState(() => (on ? peekTranslation(text, kind) : null));
  useEffect(() => {
    let live = true;
    if (!on) { setRes(null); return undefined; }
    const hit = peekTranslation(text, kind);
    if (hit) { setRes(hit); return undefined; }
    setRes(null);
    requestTranslation(text, kind).then((r) => { if (live) setRes(r); });
    return () => { live = false; };
  }, [text, kind, on]);
  return res && !res.same ? res.text : null;
}

/** render(보여줄 글, 토글 노드)로 글을 그린다. inline이면 토글 노드를 render가 직접 놓고, 아니면 글 아래에 한 줄로 붙인다. */
export default function UgcText({ text, kind, render, inline = false, authorUid = null, mine = false }) {
  const tr = useUgcTranslation(text, kind, isMine(authorUid, mine));
  const [orig, setOrig] = useState(false);
  const shown = tr && !orig ? tr : text;
  const label = orig ? t("번역 보기") : t("원문 보기");
  if (!tr) return render(text, null);
  // inline은 <button> 안(유저 검색 행 등)에도 놓이므로 중첩 버튼을 피해 span[role=button]으로 만든다.
  const flip = (e) => { e.stopPropagation(); e.preventDefault(); setOrig((v) => !v); };
  const toggle = inline
    ? <span role="button" tabIndex={0} className="press" title={label} aria-label={label} onClick={flip} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") flip(e); }} style={{ display: "inline-flex", alignItems: "center", verticalAlign: "middle", marginRight: 4, cursor: "pointer", color: orig ? T.inkSoft : T.brass }}><Languages size={12} /></span>
    : <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 4, fontSize: 10.5, color: T.inkSoft }}>
      <Languages size={11} style={{ color: T.brass, flexShrink: 0 }} /><span>{orig ? t("원문") : t("번역됨")}</span><span aria-hidden="true">, </span>
      <button type="button" className="press" onClick={() => setOrig((v) => !v)} style={{ padding: 0, border: "none", background: "none", cursor: "pointer", color: T.brass, fontWeight: 800, fontSize: 10.5, fontFamily: "inherit" }}>{label}</button>
    </div>;
  return <>{render(shown, inline ? toggle : null)}{inline ? null : toggle}</>;
}
