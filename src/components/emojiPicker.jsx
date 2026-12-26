// 이모티콘 고르기 — 채팅(social.jsx)과 데크메이트 대국(deckmate.jsx, v0.9.0)이 같은 버튼과 판을 쓴다.
import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { Smile } from "./ocIcons.jsx";
// (17차) 이모티콘 24종(MILKU/KOKOA 각 12종) — 정사각형으로 잘라 public/emoji에 미리 저장해둔 것을 사용.
// (20차 UI3) 한 번에 24개를 다 보여주면 아이콘이 너무 작아 잘 안 보이던 문제 — MILKU/KOKOA를
// 각각 한 페이지씩 좌우로 넘겨보도록 나눠, 페이지당 12개만 훨씬 크게 표시했었다.
// 지금은 24개를 6열×4행 한 판에 보인다. 위 두 줄은 MILKU, 아래 두 줄은 KOKOA.
const EMOJI_GROUPS = [
  { label: "MILKU", codes: Array.from({ length: 12 }, (_, i) => "milku_" + (i + 1)) },
  { label: "KOKOA", codes: Array.from({ length: 12 }, (_, i) => "kokoa_" + (i + 1)) },
];
export const EMOJI_CODES = EMOJI_GROUPS.flatMap((g) => g.codes);
const BUBBLE_W = 324, EDGE = 8, TAIL = 9;
/** (v0.9.1 BUG-339, 사용자 요청) 이모티콘 버튼에 꼬리가 달린 작은 말풍선. 예전엔 화면 전체 폭이라 데스크톱에서 화면을 덮었다.
 *  버튼(anchorRef) 위에 열고, 위가 좁으면 아래에 연다. body에 그려 채팅 창이나 대국 화면의 폭에 잘리지 않는다. 바깥을 누르거나 Esc로 닫힌다. */
export function EmojiPicker({ anchorRef, onPick, onClose }) {
  const box = useRef(null), closeRef = useRef(onClose), [at, setAt] = useState(null);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    const place = () => {
      const a = anchorRef.current; if (!a) return;
      const r = a.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, w = Math.min(BUBBLE_W, vw - EDGE * 2);
      const cx = r.left + r.width / 2, left = Math.max(EDGE, Math.min(vw - EDGE - w, cx - w / 2));
      const above = r.top, below = vh - r.bottom, up = above >= 270 || above >= below;
      setAt({ w, left, up, y: up ? vh - r.top + TAIL + 2 : r.bottom + TAIL + 2, max: (up ? above : below) - TAIL - 2 - EDGE, tail: Math.max(18, Math.min(w - 18, cx - left)) });
    };
    const outside = (e) => { if (!(box.current && box.current.contains(e.target)) && !(anchorRef.current && anchorRef.current.contains(e.target))) closeRef.current(); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); } };
    place();
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true); document.addEventListener("pointerdown", outside, true); document.addEventListener("keydown", esc, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", esc, true); };
  }, [anchorRef]);
  if (!at) return null;
  const stop = (e) => e.stopPropagation();
  return createPortal(
    <div ref={box} role="dialog" aria-label={t("이모티콘")} data-emoji-bubble="" onClick={stop} onMouseDown={stop} onTouchStart={stop}
      style={{ position: "fixed", left: at.left, width: at.w, [at.up ? "bottom" : "top"]: at.y, zIndex: 700, filter: "drop-shadow(0 10px 18px rgba(0,0,0,.4))" }}>
      <div style={{ maxHeight: at.max, overflowY: "auto", boxSizing: "border-box", padding: 8, borderRadius: 18, background: T.paper, display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 2 }}>
        {EMOJI_CODES.map((code) => (
          <button key={code} onClick={() => { onPick(code); onClose(); }} className="press" style={{ padding: 3, border: "none", background: "transparent", cursor: "pointer", borderRadius: 10 }}>
            <img src={"/emoji/" + code + ".png"} alt={code} style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "contain", display: "block" }} />
          </button>
        ))}
      </div>
      <span aria-hidden="true" style={{ position: "absolute", left: at.tail - TAIL, [at.up ? "top" : "bottom"]: "calc(100% - 1px)", width: TAIL * 2, height: TAIL, background: T.paper, clipPath: at.up ? "polygon(0 0,100% 0,50% 100%)" : "polygon(50% 0,100% 100%,0 100%)" }} />
    </div>, document.body);
}
/** 이모티콘 버튼 — ref를 EmojiPicker의 anchorRef로 넘기면 말풍선이 이 버튼에 붙는다 */
export const EmojiButton = forwardRef(function EmojiButton({ open, onClick, size = 36, flat }, ref) {
  return <button ref={ref} onClick={onClick} className="press" aria-label={t("이모티콘")} aria-expanded={!!open} style={{ width: size, height: size, flexShrink: 0, borderRadius: flat ? 999 : 9, background: open ? T.brass : flat ? "transparent" : "#fff", color: open ? "#241509" : flat ? "#A8842F" : T.inkSoft, border: flat ? "none" : "1px solid #C9B58C", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Smile size={flat ? 19 : 17} /></button>;
});
