// 수 등급별 코치 문구 — /review의 코치 카드(review.jsx)와 유산 재생기의 해설 말풍선(components/legacyCommentary.jsx)이 같이 쓴다.
import { t } from "../lib/i18n.js";
import { stripSuffix, moveNumber } from "../lib/chessRules.js";

// 수 등급별 코치 코멘트 — chess.com처럼 "Xx is a Y move" 형식의 헤드라인 + 짧은 설명.
// (설계) chess.com의 실제 코멘트는 그 수의 구체적인 전술적 의미(예: "이 수는 공격받던 기물을
// 지킵니다")까지 자연어로 분석해 주지만, 그 수준의 맥락 분석 엔진은 이 세션 범위를 벗어난다 — 등급별로
// 뜻이 통하는 일반적인 설명 템플릿을 여러 개 두고 ply로 순환시켜, 같은 등급이 반복돼도 문구가 안 겹치게 한다.
const REVIEW_COACH_COPY = {
  brilliant: { head: t(": 탁월한 수"), mascot: ["kokoa", "celebrate"], body: [t("기물을 내주는 위험을 감수했지만 정확히 계산된 최고의 수입니다."), t("찾기 어려운 수를 정확히 찾아냈습니다.")] },
  best: { head: t(": 최선의 수"), mascot: ["milku", "great"], body: [t("엔진이 찾은 이 포지션의 가장 좋은 수입니다."), t("정확한 수입니다.")] },
  only: { head: t(": 유일한 수"), mascot: ["milku", "surprise"], body: [t("다른 수는 크게 불리하며, 반드시 이 수를 두어야 합니다."), t("이 수는 현재 포지션에서 유일한 수입니다.")] },
  excellent: { head: t(": 우수한 수"), mascot: ["milku", "wink"], body: [t("최선은 아니지만 아주 좋은 선택입니다."), t("이 포지션에서 둘 만한 좋은 수 가운데 하나입니다.")] },
  good: { head: t(": 좋은 수"), mascot: ["milku", "great"], body: [t("무난하고 안정적인 수입니다."), t("포지션을 잘 유지하는 수입니다.")] },
  tricky: { head: t(": 까다로운 수"), mascot: ["kokoa", "wink"], body: [t("최선은 아니지만 상대가 전술이나 함정에 걸리기 쉬운 수입니다."), t("상대에게 까다로운 문제를 낸 수입니다. 상대가 정확히 받아야 합니다.")] },
  book: { head: t(": 이론 수"), mascot: ["milku", "wink"], body: [t("오래 검증된 정석 수입니다."), t("책에 나오는 잘 알려진 수입니다.")] },
  inaccuracy: { head: t(": 부정확한 수"), mascot: ["kokoa", "think"], body: [t("더 나은 수가 있습니다. 큰 손해는 아니지만 아쉬운 수입니다."), t("포지션이 약간 나빠졌습니다.")] },
  miss: { head: t(": 기회를 놓침"), mascot: ["kokoa", "surprise"], body: [t("상대의 실수를 응징할 기회를 활용하지 못했습니다."), t("더 강한 수가 있었습니다.")] },
  mistake: { head: t(": 실수"), mascot: ["kokoa", "surprise"], body: [t("포지션이 눈에 띄게 나빠졌습니다."), t("더 나은 대안이 있었습니다.")] },
  blunder: { head: t(": 블런더"), mascot: ["kokoa", "angry"], body: [t("포지션이 크게 불리해졌습니다."), t("포지션이 크게 무너졌습니다.")] },
  pending: { head: "", mascot: ["milku", "think"], body: [t("아직 분석되지 않은 수입니다.")] },
};
// (기능) MEC(mecFactsArr)·punishLine·brilliantNote·onlyRefutation의 근거를 코멘트에 덧붙인다 —
// Stockfish 등급(m.kind) 자체는 바꾸지 않는다. 정석 수(book)만 제외하고 모든 등급에 적용한다
// (MEC가 이제 "원칙 위반 판정"이 아니라 사실 나열이라 정석 수를 제외한 나머지에는 부담 없이 붙일
// 수 있다 — 자세한 설계는 mecFacts 정의부 주석 참고). 등급별 전용 근거(블런더의 punishLine, 탁월한
// 수의 brilliantNote, 유일한 수의 onlyRefutation)는 그 등급에만 덧붙인다.
export function reviewCoachCopy(m, brilliantNote, punishLine, mecFactsArr, onlyRefutation) {
  const c = REVIEW_COACH_COPY[m.kind] || REVIEW_COACH_COPY.good;
  // (기능) 탁월한 수는 brilliantExplain이 만든 하나의 논리적인 글(유형 설명 + 엔진 PV 근거)이
  // 준비되면 일반 문구 대신 그 글을 그대로 보여준다 — 계산 전(엔진 응답 대기 중)에는 기존 기본
  // 문구로 대체해 빈 카드가 보이지 않게 한다.
  // (v0.7.3 BUG-137) ply가 없는 수(예전 자유 탐색 수)가 와도 NaN이 화면에 나오지 않게 한다 — 번호·문구 선택 모두 같은 ply를 쓴다.
  const ply = Number.isFinite(m.ply) ? m.ply : 0;
  let body = (m.kind === "brilliant" && brilliantNote) ? brilliantNote : c.body[ply % c.body.length];
  if (m.kind !== "book") {
    const extra = [];
    if (m.kind === "blunder" && punishLine && punishLine.length) extra.push(t("상대의 응징 수순은 {0}입니다.", punishLine.join(" ")));
    // 유일한 수: "다른 수는 안 돼요"로 끝내지 않고, 실제 2순위 후보를 뒀다면 상대가 어떻게
    // 응징하는지(onlyRefutation)까지 — 이게 없으면(엔진 계산 실패 등) 조용히 생략한다.
    if (m.kind === "only" && onlyRefutation) {
      extra.push(t("{0} 등 다른 수는 상대의 {1} 응징으로 불리해집니다.", onlyRefutation.altSan, onlyRefutation.continuation.join(" ")));
    }
    if (extra.length) body = body + " " + extra.join(" ");
  }
  // (R7 기능) MEC의 마지막 한 줄(mecFactsArr[0])은 body 문자열에 그냥 이어붙이지 않고 mecLine으로
  // 따로 돌려준다 — "위협" 사실이면 ReviewCoachCard가 이 줄만 밑줄+클릭 가능하게 렌더링해서, 눌렀을
  // 때 공격자→수비자 화살표 애니메이션을 재생할 수 있게 하기 위함이다.
  const mecLine = (mecFactsArr && mecFactsArr.length) ? mecFactsArr[0] : null; // (v0.7.5) 정석 수도 오프닝 레파토리 설명을 보여 준다
  // (v0.2.1) 마스코트는 등급에 따라 랜덤/고정으로 정하지 않고, 그 수를 둔 진영으로 정한다 —
  // 백이 둔 수는 MILKU, 흑이 둔 수는 KOKOA. 표정(emotion)만 등급별 기본값을 그대로 쓴다.
  const emo = (c.mascot && c.mascot[1]) || "great";
  const name = m.white ? "milku" : "kokoa";
  // (v0.7.2) 제목 맨 앞에 수 번호를 붙인다(백 "10.Na4", 흑 "10...Na4"). 시작 진영은 이 수의 ply 홀짝과 둔 쪽으로 알아낸다.
  const startColor = ((ply % 2 === 0) === !!m.white) ? "w" : "b";
  return { headline: moveNumber(ply, startColor) + stripSuffix(m.san) + c.head, body, mecLine, mascot: [name, emo] };
}
