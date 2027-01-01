import React, { useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";

import { t } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
// KW는 이 컴포넌트뿐 아니라 App.jsx의 학습 콘텐츠 편집기(키워드 칩 선택 UI)에서도 함께 쓰여 여기서
// export하고 App.jsx가 다시 import해서 쓴다(SITE_FONT/QLABEL과 같은 패턴).
export const KW = {
  "NORMAL": { bg: "#E3EDD9", fg: "#3F5B33", desc: t("가장 일반적으로 두어지는 수") },
  "TOP LEVEL": { bg: "#F3E6C2", fg: "#7A5A14", desc: t("마스터가 압도적으로 선택") },
  "LOW-LEVEL": { bg: "#E6E0D6", fg: "#6B6052", desc: t("낮은 레벨에서 주로 보이는 수") },
  "TRICKY": { bg: T.tricky, fg: "#FFFFFF", desc: t("전술이나 함정을 노리는 까다로운 수") },
  "INTUITIVE": { bg: "#DCE8EC", fg: "#3C5A63", desc: t("의도가 직관적으로 보이는 수") },
  "DRAWING-WEAPON": { bg: "#E2E2E2", fg: "#555", desc: t("무승부를 노리는 수단") },
  "ANTI-": { bg: "#EAD7D7", fg: "#8A3A3A", desc: t("특정 시스템에 대한 대응(안티) 수") },
  "SWITCH": { bg: "#DCE0EA", fg: "#43507A", desc: t("다른 구조, 플랜으로 전환하는 수") },
  // 상보쌍 (대비색, 상호 배타)
  "MAIN-LINE": { bg: "#CDE8C9", fg: "#1E6B2C", desc: t("정석 메인 라인") },
  "SIDESTEPPING": { bg: "#E0DAEC", fg: "#574A78", desc: t("잘 알려지지 않은 사이드라인") },
  "BALANCE": { bg: "#D3E4F2", fg: "#235C86", desc: t("균형 잡힌 포지션") },
  "IMBALANCE": { bg: "#F5DEC9", fg: "#9A5418", desc: t("불균형(비대칭) 포지션") },
  "SHARP": { bg: "#F4D2D2", fg: "#A8322F", desc: t("날카롭고 전술적인 수") },
  "QUIET": { bg: "#D2ECE6", fg: "#1F6E63", desc: t("조용하고 포지셔널한 수") },
  "STRAIGHT-LINE": { bg: "#E6E2D8", fg: "#5C564A", desc: t("이후가 단순, 강제적인 수") },
  "FLEXIBLE": { bg: "#F3E8C6", fg: "#8A6A18", desc: t("여러 플랜을 남겨두는 유연한 수") },
  "OPEN": { bg: "#FBE3CE", fg: "#A85A1E", desc: t("개방적인 포지션을 지향") },
  "CLOSED": { bg: "#D7DEE8", fg: "#3E4C66", desc: t("폐쇄적인 포지션을 지향") },
  // (v0.8.0, 사용자 요청) 포지션 성격 키워드 — 평가·채택률과 무관하게 보드만 보고 붙는다(lib/moveKeywords.js 19~28)
  "GAMBIT": { bg: "#F6D9C4", fg: "#94431A", desc: t("폰을 내주고 발전, 주도권을 얻는 갬빗") },
  "EARLY QUEEN": { bg: "#EED7E3", fg: "#86365F", desc: t("이른 퀸 출동. 상대 발전 수에 쫓기기 쉬움") },
  "TEMPO LOSS": { bg: "#E7DCCF", fg: "#7A5634", desc: t("이미 나간 기물을 다시 움직여 발전이 늦어지는 수") },
  "KING WALK": { bg: "#F0D6CF", fg: "#923B2A", desc: t("캐슬링 대신 킹이 직접 움직이는 수") },
  "WEAKENING": { bg: "#EFDCD2", fg: "#8A4A33", desc: t("킹 앞 폰을 밀어 킹 주변 칸이 약해지는 수") },
  "FIANCHETTO": { bg: "#D9E6DA", fg: "#355F3D", desc: t("비숍을 긴 대각선에 세우는 피앙케토") },
  "PROPHYLAXIS": { bg: "#DDE3EF", fg: "#3A4D78", desc: t("상대 기물이 들어올 칸을 미리 막는 예방 수") },
  "WING": { bg: "#E4E0F0", fg: "#4D4382", desc: t("측면 폰으로 공간을 넓히거나 공격하는 수") },
  "CENTER": { bg: "#F2E4C8", fg: "#7D5A17", desc: t("중앙 칸을 차지하거나 겨냥하는 수") },
  "SPACE": { bg: "#D4E9EC", fg: "#245F69", desc: t("폰을 상대 진영으로 밀어 공간을 확보하는 수") },
  // (v0.8.4, 사용자 요청) 오프닝 단계가 지난 뒤 잡기·체크·회피·위협 없이 기물을 다른 자리로 옮기는 재배치(lib/moveKeywords.js 29)
  "RELOCATE": { bg: "#DFE5DC", fg: "#46593F", desc: t("전개를 마친 기물을 더 나은 자리로 옮기는 재배치") },
};
// (사용자 요청) 수 키워드 칩(NORMAL/TOP LEVEL 등)을 누르면 그 뜻(KW[k].desc)을 보여주는 말풍선 —
// 예전엔 브라우저 기본 title 호버 툴팁뿐이라 모바일에서는 사실상 볼 방법이 없었다.
// (버그 수정, 사용자 재제보) 한때 앵커 위치와 무관하게 항상 뷰포트 정중앙에 띄웠는데, 그러면 지금
// 어느 키워드를 눌러 연 말풍선인지 시각적으로 알기 어려웠다 — 수 체계 설명 말풍선(App.jsx의
// CircleBadge)과 같은 방식으로, 클릭한 칩 바로 위/아래에 그 칩을 향한 꼬리와 함께 뜨도록 바꾼다.
// position:fixed로 앵커의 실제 화면 좌표를 계산해 어떤 조상의 overflow와도 무관하게 항상 온전히
// 그려지고, 화면 가장자리에서는 안쪽으로 당겨지되 꼬리(tailX)는 그 보정과 무관하게 항상 실제 칩
// 중심을 가리킨다.
const KEYWORD_DESC_W = 220;
export function KeywordChip({ k, style }) {
  const info = KW[k];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null); // { left, top, bottom, tailX, openDown }
  const anchorRef = useRef(null);
  const toggle = (e) => {
    e.stopPropagation();
    setOpen((v) => {
      const next = !v;
      if (next && anchorRef.current) {
        const rect = anchorRef.current.getBoundingClientRect();
        const margin = 10;
        const cx = rect.left + rect.width / 2;
        const left = Math.max(margin, Math.min(cx - KEYWORD_DESC_W / 2, window.innerWidth - KEYWORD_DESC_W - margin));
        // 화면 위쪽 절반의 칩이면 말풍선을 아래로, 아래쪽 절반이면 위로 열어 항상 화면 중앙 쪽을
        // 향하게 한다(세로로 잘리지 않도록).
        const openDown = rect.top < window.innerHeight / 2;
        setPos({
          left,
          top: openDown ? rect.bottom + 9 : undefined,
          bottom: openDown ? undefined : window.innerHeight - rect.top + 9,
          tailX: cx - left,
          openDown,
        });
      }
      return next;
    });
  };
  useEffect(() => {
    if (!open) return;
    const onScroll = () => setOpen(false);
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [open]);
  if (!info) return null;
  return (
    <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
      <span ref={anchorRef} onClick={toggle} style={{ cursor: "pointer", fontSize: 9, fontWeight: 800, letterSpacing: ".04em", padding: "2px 6px", borderRadius: 4, background: info.bg, color: info.fg, whiteSpace: "nowrap", ...style }}>{k}</span>
      {open && pos && typeof document !== "undefined" && createPortal(
        <>
          <span onClick={(e) => { e.stopPropagation(); setOpen(false); }} style={{ position: "fixed", inset: 0, zIndex: 9998 }} />
          <span style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, width: KEYWORD_DESC_W, maxWidth: "calc(100vw - 20px)", padding: "10px 13px", borderRadius: 10, background: "#F7F0DE", border: "1px solid " + info.fg, boxShadow: "0 12px 28px -6px rgba(0,0,0,.6)", zIndex: 9999, fontSize: 12, fontWeight: 700, color: "#2B2013", textAlign: "left" }}>
            <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: ".04em", color: info.fg, marginBottom: 4 }}>{k}</div>
            {info.desc}
            {/* 말풍선 꼬리 — tailX(뷰포트 기준 팝업 left로부터 기준 칩 중심까지 거리)를 그대로 써서,
                팝업이 화면 가장자리에서 얼마나 밀렸든 항상 기준 칩을 가리킨다. */}
            <span style={{ position: "absolute", ...(pos.openDown ? { top: -7 } : { bottom: -7 }), left: pos.tailX, transform: "translateX(-50%) rotate(45deg)", width: 12, height: 12, background: "#F7F0DE", ...(pos.openDown ? { borderLeft: "1px solid " + info.fg, borderTop: "1px solid " + info.fg } : { borderRight: "1px solid " + info.fg, borderBottom: "1px solid " + info.fg }) }} />
          </span>
        </>,
        document.body
      )}
    </span>
  );
}
// (사용자 요청) 수 블록의 키워드 칩들을 두 줄 이상으로 줄바꿈하는 대신 한 줄에 담는다. 다 안 들어가면
// 같은 키워드 묶음을 한 번 더 이어 붙여, 오른쪽으로 끝까지 갔다가 처음으로 되돌아오는 대신 같은
// 순서로 끊김 없이 계속 오른쪽으로 흘러가게 한다(한 묶음 길이만큼 이동하면 scrollLeft를 그만큼 빼
// 눈에는 보이지 않게 제자리로 돌린다). 학습 탭 전체(집중 분석 모드 포함)의 키워드 자리에 공용으로 쓴다.
const KW_GAP = 4;
export function KeywordScroll({ kws, chipStyle }) {
  const ref = useRef(null);
  const setRef = useRef(null);
  const [overflow, setOverflow] = useState(false);
  const [period, setPeriod] = useState(0);   // 한 묶음 길이(px) — CSS 애니메이션이 이만큼 이동하면 제자리로 돌아온다
  const sig = kws.join(",");
  // (v0.8.0 렉 수정) 폭 재기는 ResizeObserver 알림 안에서만 한다(브라우저가 레이아웃을 마친 뒤라 강제 레이아웃이 없다).
  //  예전엔 키워드가 바뀔 때마다 layout effect에서 offsetWidth를 바로 읽어, 분석 탭이 그려지는 도중 레이아웃을 한 번 더 강제로 계산했다.
  //  묶음(one)도 함께 관찰해 키워드 글자 폭이 바뀌면 다시 잰다. 알림은 그리기 전에 오므로 깜빡임은 없다.
  useEffect(() => {
    const el = ref.current, one = setRef.current;
    if (!el || !one) return undefined;
    const check = () => { const w = one.offsetWidth; setOverflow(w > el.clientWidth + 1); setPeriod(w + KW_GAP); };
    if (typeof ResizeObserver === "undefined") { check(); return undefined; }
    const ro = new ResizeObserver(check);
    ro.observe(el); ro.observe(one);
    return () => ro.disconnect();
  }, [sig, kws.length > 0]);
  if (!kws.length) return null;
  const set = (key, extra) => (
    <div key={key} ref={key === "a" ? setRef : null} aria-hidden={extra ? "true" : undefined} style={{ display: "flex", flexWrap: "nowrap", gap: KW_GAP, flexShrink: 0 }}>
      {kws.map((k) => <KeywordChip key={k} k={k} style={chipStyle} />)}
    </div>
  );
  // (v0.6.6, 렉 완화) 예전엔 수 블록마다 30ms 간격 setInterval로 offsetWidth·scrollLeft를 읽고 써서(강제 레이아웃) 블록이 많을수록 메인 스레드를 계속 잡아먹었다 —
  // 이제 CSS 애니메이션(kwMarquee, 컴포지터가 처리)으로 같은 속도(초당 20px)로 흘려보낸다. 자바스크립트는 크기가 바뀔 때만 한 번 잰다.
  return (
    <div ref={ref} className="hide-scrollbar" style={{ overflow: "hidden" }}>
      <div style={{ display: "flex", flexWrap: "nowrap", gap: KW_GAP, width: "max-content", willChange: overflow ? "transform" : undefined, ...(overflow && period > KW_GAP ? { "--kw-period": period + "px", animation: "kwMarquee " + (period / 20) + "s linear infinite" } : null) }}>
        {set("a", false)}
        {overflow && set("b", true)}
      </div>
    </div>
  );
}

// (v0.6.6, 사용자 요청) 한 줄 고정 높이의 오프닝 이름 — 칸보다 길면 KeywordScroll과 같은 CSS 흐름(kwMarquee)으로 자동으로 흘러가며 전체 명칭을 보여준다. 짧으면 그대로 멈춰 있다.
// (v0.8.8, 사용자 요청) bounce: 한 바퀴 도는 대신 왼쪽 끝에서 시작해 이름 끝까지 간 뒤 잠시 멈췄다가 다시 왼쪽 끝으로 돌아온다(일일 퀘스트 이름).
const BOUNCE_CSS = "@keyframes kwBounce{0%,14%{transform:translateX(0)}46%,64%{transform:translateX(calc(-1*var(--kw-over)))}96%,100%{transform:translateX(0)}}";
export function MarqueeText({ children, height = 18, style, bounce = false }) {
  const ref = useRef(null), oneRef = useRef(null);
  const [over, setOver] = useState(0), [period, setPeriod] = useState(0);   // over: 칸 밖으로 넘친 폭(px), 넘치지 않으면 0
  const sig = typeof children === "string" ? children : "";
  // (v0.8.0 렉 수정) KeywordScroll과 같이 폭 재기는 ResizeObserver 알림 안에서만(강제 레이아웃 없음). 글 묶음(one)도 관찰해 글이 바뀌면 다시 잰다.
  useEffect(() => {
    const el = ref.current, one = oneRef.current; if (!el || !one) return undefined;
    const check = () => { const w = one.offsetWidth, o = w - el.clientWidth; setOver(o > 1 ? o : 0); setPeriod(w + MARQUEE_GAP); };
    if (typeof ResizeObserver === "undefined") { check(); return undefined; }
    const ro = new ResizeObserver(check); ro.observe(el); ro.observe(one);
    return () => ro.disconnect();
  }, [sig]);
  // 왕복: 가는 데 전체 시간의 32%를 쓰므로 초당 약 30px로 움직인다(짧게 넘쳐도 최소 5초 — 양 끝에서 읽을 틈).
  const move = !over ? null : bounce ? { "--kw-over": over + "px", animation: "kwBounce " + Math.max(5, over / 30 / 0.32) + "s ease-in-out infinite" }
    : period > MARQUEE_GAP ? { "--kw-period": period + "px", animation: "kwMarquee " + (period / 24) + "s linear infinite" } : null;
  return (
    <div ref={ref} style={{ overflow: "hidden", whiteSpace: "nowrap", height, lineHeight: height + "px", ...style }}>
      {bounce && over > 0 && <style>{BOUNCE_CSS}</style>}
      <div style={{ display: "flex", gap: MARQUEE_GAP, width: "max-content", willChange: over ? "transform" : undefined, ...move }}>
        <span ref={oneRef}>{children}</span>
        {over > 0 && !bounce && <span aria-hidden="true">{children}</span>}
      </div>
    </div>
  );
}
const MARQUEE_GAP = 28;
