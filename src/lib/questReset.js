// (v0.8.8, 사용자 요청) 일일 퀘스트 초기화 시각을 고른 언어의 표준시로 — 초기화 순간은 서버와 같은 한국 자정(KST) 하나이고, 보여 주는 시각만 바꾼다.
//  영어·스페인어처럼 여러 나라가 쓰는 언어는 언어 목록(i18n.js LANGS)의 지역(en-US → 미국 동부, es-ES → 스페인)을 따른다. 표준시라 서머타임은 넣지 않는다.
export const LANG_GMT = { ko: 540, en: -300, hi: 330, ja: 540, zh: 480, es: 60, uz: 300 };   // GMT와의 차(분)
const KST = 540, p2 = (n) => String(n).padStart(2, "0");
/** "00:00 GMT+9" */
export function resetClock(lang) {
  const off = LANG_GMT[lang] ?? KST, m = (((off - KST) % 1440) + 1440) % 1440, a = Math.abs(off);
  return p2(Math.floor(m / 60)) + ":" + p2(m % 60) + " GMT" + (off < 0 ? "-" : "+") + Math.floor(a / 60) + (a % 60 ? ":" + p2(a % 60) : "");
}
