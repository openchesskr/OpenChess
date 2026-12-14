// (v0.6.6, 사용자 요청) 흑·백 표시 — 승률 막대(ResultBar)와 같은 색의 둥근 정사각형.
// (v0.8.4) 분석 탭 마스터·/user 대국 통계 줄(app/analysis.jsx MasterPlayerLine)과 플레이 탭 일반 대국 블록이 함께 쓰도록 이 파일로 옮겼다.
import { t } from "../lib/i18n.js";

export const MASTER_SIDE_COLOR = { w: { bg: "#FBF5E8", bd: "#CDB98E" }, b: { bg: "#3A2A18", bd: "#CDB98E" } };
export function SideSquare({ side, size = 15 }) {
  const c = MASTER_SIDE_COLOR[side];
  return <span aria-label={side === "w" ? t("백") : t("흑")} style={{ display: "inline-block", flexShrink: 0, width: size, height: size, borderRadius: 4, background: c.bg, border: "1.5px solid " + c.bd, boxSizing: "border-box", alignSelf: "center" }} />;
}
