// 이모티콘 고르기 — 채팅(social.jsx)과 데크메이트 대국(deckmate.jsx, v0.9.0)이 같은 버튼과 판을 쓴다.
import { forwardRef } from "react";
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { Smile } from "./ocIcons.jsx";
// (17차) 이모티콘 24종(MILKU/KOKOA 각 12종) — 정사각형으로 잘라 public/emoji에 미리 저장해둔 것을 사용.
// (20차 UI3) 한 번에 24개를 다 보여주면 아이콘이 너무 작아 잘 안 보이던 문제 — MILKU/KOKOA를
// 각각 한 페이지씩 좌우로 넘겨보도록 나눠, 페이지당 12개만 훨씬 크게 표시했었다.
// (버그 수정, 사용자 요청) 이 박스가 이제 뷰포트 전체 폭을 쓰도록 넓어져 24개를 한 번에 큼직하게
// 보여줄 자리가 충분해졌다 — 페이지 넘기기를 없애고, 6열×4행 한 판에 위 두 줄(6×2=12)은 MILKU,
// 아래 두 줄은 KOKOA가 오도록 순서 그대로 나열한다(grid가 행 우선으로 채우므로 별도 계산 없이
// MILKU 12개 다음 KOKOA 12개를 그대로 이어 붙이면 된다).
const EMOJI_GROUPS = [
  { label: "MILKU", codes: Array.from({ length: 12 }, (_, i) => "milku_" + (i + 1)) },
  { label: "KOKOA", codes: Array.from({ length: 12 }, (_, i) => "kokoa_" + (i + 1)) },
];
export const EMOJI_CODES = EMOJI_GROUPS.flatMap((g) => g.codes);
// (버그 수정, 사용자 요청) 예전엔 채팅 패널 안쪽 기준 position:absolute라 채팅 패널 자체 폭(데스크톱
// 플로팅 카드 등)에 갇혀 있었다 — position:fixed + left:0/right:0으로 어떤 조상의 폭과도 무관하게
// 항상 뷰포트 전체 폭을 채우게 한다. bottom은 ChatPanel이 이모티콘 버튼의 실제 화면 좌표를 열 때
// 한 번 재서 넘겨준 값(pos.bottom)을 그대로 써 버튼 바로 위에 붙는다.
export function EmojiPicker({ pos, onPick, onClose }) {
  return (
    <div onClick={(e) => e.stopPropagation()} style={{ position: "fixed", left: 0, right: 0, bottom: pos.bottom, background: T.paper, borderTop: "1px solid #DCCBA8", borderBottom: "1px solid #DCCBA8", boxShadow: "0 -12px 30px -8px rgba(0,0,0,.5), 0 12px 30px -8px rgba(0,0,0,.5)", padding: "10px 16px", zIndex: 95 }}>
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: T.brass, textAlign: "center", marginBottom: 8 }}>MILKU&amp;KOKOA</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 }}>
          {EMOJI_CODES.map((code) => (
            <button key={code} onClick={() => { onPick(code); onClose(); }} className="press" style={{ padding: 4, border: "none", background: "transparent", cursor: "pointer", borderRadius: 8 }}>
              <img src={"/emoji/" + code + ".png"} alt={code} style={{ width: "100%", display: "block" }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
/** 이모티콘 버튼 — 누르면 부르는 쪽이 이 버튼의 위치를 재서 EmojiPicker를 버튼 바로 위에 연다 */
export const EmojiButton = forwardRef(function EmojiButton({ open, onClick, size = 36, flat }, ref) {
  return <button ref={ref} onClick={onClick} className="press" aria-label={t("이모티콘")} style={{ width: size, height: size, flexShrink: 0, borderRadius: flat ? 999 : 9, background: open ? T.brass : flat ? "transparent" : "#fff", color: open ? "#241509" : flat ? "#A8842F" : T.inkSoft, border: flat ? "none" : "1px solid #C9B58C", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Smile size={flat ? 19 : 17} /></button>;
});
