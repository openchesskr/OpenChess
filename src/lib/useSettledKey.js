// (v0.8.3, 사용자 요청 "분석 탭에서 수를 빠르게 넘겨도 렉이 없게") 포지션(key)이 바뀐 뒤 잠시(ms) 그대로 머물렀는지.
//  framer-motion의 layout(순위 이동 애니메이션)은 켜져 있는 동안 갱신마다 모든 블록 위치와 문서 스크롤을 다시 재(강제 레이아웃) —
//  수를 빠르게 넘기면 넘길 때마다 수십 개 블록을 재서 휴대폰에서 한 번에 100ms 넘게 막혔다. 넘기는 동안은 끄고, 멈추면 켠다.
//  key가 바뀐 그 렌더부터 곧바로 false가 되도록(추가 렌더 없이) "마지막으로 머문 key"와 비교한다.
import { useEffect, useState } from "react";
export const SETTLE_MS = 650;
export function useSettledKey(key, ms = SETTLE_MS) {
  const [settledKey, setSettledKey] = useState(key);
  useEffect(() => {
    if (settledKey === key) return undefined;
    const id = setTimeout(() => setSettledKey(key), ms);
    return () => clearTimeout(id);
  }, [key, settledKey, ms]);
  return settledKey === key;
}
