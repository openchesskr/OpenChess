// (v0.8.1, 사용자 요청) 연속 출석 — 불꽃 아이콘 + 연속 일수("n일"). 예전엔 소셜 탭 머리줄 왼쪽에 있었고, 이제 사이트 상단 헤더(티어 여정 아이콘 자리)에 둔다.
//  App 첫 화면 번들에 들어가므로 작성기(postComposer.jsx) 대신 이 작은 파일에 둔다(postComposer는 이 함수를 다시 내보낸다).
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { Flame as FlameIcon } from "./ocIcons.jsx";
import { SITE_FONT } from "./engineLines.jsx";

/* count: 연속 일수(기록이 없으면 0). compact: 휴대폰 헤더. onClick: 누르면(헤더에서는 연속 출석 애니메이션, v0.8.5)
   (v0.8.4, 사용자 요청) 불꽃 애니메이션: 불이 붙어 있으면(lit) 바닥을 축으로 늘 살짝 일렁이고(oc-flame-live),
   ignite 값이 바뀔 때마다(출석 애니메이션을 닫은 순간) 한 번 크게 타오른다(oc-flame-ignite, key로 다시 시작). 둘 다 index.css, 가벼운 모드에서는 일렁임을 멈춘다. */
export function StreakCount({ count, compact = false, onClick, ignite = 0 }) {
  const n = Math.max(0, count | 0), lit = n > 0;
  const label = t("{0}일 연속", n);
  const inner = <>
    <span key={ignite} className={lit && ignite ? "oc-flame-ignite" : undefined} style={{ display: "inline-flex", color: lit ? "#E8874A" : "rgba(235,221,196,.35)" }}>
      <span className={lit ? "oc-flame-live" : undefined} style={{ display: "inline-flex" }}><FlameIcon size={compact ? 18 : 20} /></span>
    </span>
    <span style={{ fontSize: compact ? 14 : 16, fontWeight: 900, color: lit ? T.ivoryHi : "rgba(235,221,196,.5)", fontFamily: SITE_FONT, lineHeight: 1 }}>{t("{0}일", n)}</span>
  </>;
  if (onClick) return <button type="button" onClick={onClick} className="press flex items-center" title={label} aria-label={label} style={{ gap: 5, flexShrink: 0, padding: 0, border: "none", background: "transparent", cursor: "pointer" }}>{inner}</button>;
  return <span className="flex items-center" title={label} aria-label={label} style={{ gap: 5, flexShrink: 0 }}>{inner}</span>;
}
