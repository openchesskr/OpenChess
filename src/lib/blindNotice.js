// (v0.9.4, BUG-335) 블라인드 대국의 안내 메시지. 채팅에는 한국어 문장으로 저장하고(예전 앱과 이미 보낸 메시지도 그대로 읽힌다), 볼 때 그 사람의 언어로 바꾼다.
import { t } from "./i18n.js";
const VIEW = {
  ready: () => t("블라인드 대국 준비 완료. 백을 맡은 사람이 \"1.e4\"처럼 첫 수를 보내면 시작"),
  start: () => t("블라인드 대국 시작"),
  resign: (a, b) => t("{0}님 기권 {1}님 승리", a, b),
  offer: (a) => t("{0}님이 무승부 제안. /draw로 동의하면 대국 종료", a),
  agreed: () => t("합의 무승부로 대국 종료"),
  checkmate: (a) => t("체크메이트. {0}님 승리", a),
  stalemate: () => t("스테일메이트로 무승부"),
  threefold: () => t("3회 동형 반복으로 무승부"),
  material: () => t("기물 부족으로 무승부"),
  fifty: () => t("50수 규칙으로 무승부"),
  thinking: () => t("분석 중…"),
};
/* 저장하는 문장. 이미 보낸 메시지를 알아보는 기준이라 바꾸지 않는다. */
const STORED = {
  ready: "블라인드 대국 준비 완료. 백을 맡은 사람이 \"1.e4\"처럼 첫 수를 보내면 시작",
  start: "블라인드 대국 시작",
  resign: "{0}님 기권 {1}님 승리",
  offer: "{0}님이 무승부 제안. /draw로 동의하면 대국 종료",
  agreed: "합의 무승부로 대국 종료",
  checkmate: "체크메이트. {0}님 승리",
  stalemate: "스테일메이트로 무승부",
  threefold: "3회 동형 반복으로 무승부",
  material: "기물 부족으로 무승부",
  fifty: "50수 규칙으로 무승부",
  thinking: "분석 중…",
};
const RE = Object.entries(STORED).map(([k, s]) => [k, new RegExp("^" + s.replace(/[.*+?^$()|[\]\\/]/g, "\\$&").replace(/\{\d\}/g, "(.{1,60})") + "$")]);
/** 보낼 문장 */
export const blindNotice = (kind, ...names) => STORED[kind].replace(/\{(\d)\}/g, (_, i) => names[+i]);
/** 화면에 보일 글. 안내 문장이 아니면 받은 그대로 */
export function chatBodyText(body) {
  if (typeof body !== "string" || body.length > 200) return body;
  for (const [k, re] of RE) { const m = re.exec(body); if (m) return VIEW[k](...m.slice(1)); }
  return body;
}
