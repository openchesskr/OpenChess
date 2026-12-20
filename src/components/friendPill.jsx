// (v0.8.5, 사용자 요청) 친구 진척 알약 — 메인 퍼즐 경로(puzzlePath.jsx)·레슨 경로(lessons.jsx)에서 친구가 지금 하는 칸 옆에 띄운다.
//  알약 하나 안에 프로필 사진을 최대 3개 겹쳐 넣고, 그보다 많으면 알약 오른쪽 끝에 +N. 설정 탭 소셜 카드의 "친구 프로필 표시"로 끈다.
import { useSyncExternalStore } from "react";
import { SITE_FONT } from "./engineLines.jsx";
import { loadFriendProgressPref } from "../lib/prefs.js";

const subscribe = (cb) => { window.addEventListener("occ-friend-progress", cb); window.addEventListener("storage", cb); return () => { window.removeEventListener("occ-friend-progress", cb); window.removeEventListener("storage", cb); }; };
/** 친구 프로필 표시 설정(기본 켜짐). 설정 탭에서 바꾸면 바로 따라온다. */
export function useFriendProgressPref() { return useSyncExternalStore(subscribe, loadFriendProgressPref, () => true); }

const PILL_BG = "rgba(24,15,8,.86)";
/** list: [{ id, username, photo }], size: 사진 지름(px), title: 친구마다 붙일 설명 문구 함수(이름 → 문구). */
export function FriendPill({ list, size = 26, title }) {
  if (!list || !list.length) return null;
  const shown = list.slice(0, 3), more = list.length - shown.length, A = size;
  const names = list.map((f) => f.username).filter(Boolean);
  const label = title ? names.map(title).join(", ") : names.join(", ");
  return (
    <span role="img" aria-label={label} title={label}
      style={{ display: "inline-flex", alignItems: "center", height: A + 6, padding: 3, paddingRight: more > 0 ? 9 : 3, borderRadius: 999, background: PILL_BG, border: "1px solid rgba(255,246,226,.16)", boxShadow: "0 6px 14px -6px rgba(0,0,0,.7)", pointerEvents: "auto", fontFamily: SITE_FONT, whiteSpace: "nowrap" }}>
      {shown.map((f, i) => (
        <span key={f.id} style={{ width: A, height: A, marginLeft: i ? -A * 0.3 : 0, borderRadius: "50%", overflow: "hidden", flexShrink: 0, position: "relative", zIndex: 3 - i,
          boxShadow: "0 0 0 2px " + PILL_BG, background: "linear-gradient(160deg,#5A3A22,#2A1B0E)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          {f.photo ? <img src={f.photo} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : <span style={{ fontSize: A * 0.42, fontWeight: 900, color: "#F1E6D0" }}>{(f.username || "?").slice(0, 1).toUpperCase()}</span>}
        </span>
      ))}
      {more > 0 && <span aria-hidden="true" style={{ marginLeft: 6, fontSize: Math.max(10, A * 0.42), fontWeight: 900, color: "#F1E6D0" }}>{"+" + more}</span>}
    </span>
  );
}
