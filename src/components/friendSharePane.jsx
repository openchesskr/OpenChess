// (v0.9.1, 사용자 요청) 상세 화면 2페이지 맨 아래의 "친구에게 보내기" — 퍼즐·일일 퍼즐·유산·대국이 같이 쓴다.
//  · 목록과 보내기 버튼은 공유 창과 같은 부품(common.jsx FriendSendList)이다. 5명까지 보이고 나머지는 안에서 스크롤한다.
//  · 링크 복사와 다른 앱 공유는 1페이지 공유 버튼의 창에 있다.
//  · 2페이지가 실제로 보일 때 친구를 불러온다(휴대폰에서 1페이지만 보고 닫으면 요청하지 않는다).
import React, { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n.js";
import { FriendSendList, ShareSection } from "../app/common.jsx";

const ROW_H = 52, ROW_GAP = 6, ROWS = 5, PEEK = 20;   // 여섯 번째 줄이 살짝 보여 더 있다는 것을 알 수 있다
export function FriendSharePane({ myUid, send, onSent, style }) {
  const ref = useRef(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !myUid) return undefined;
    if (typeof IntersectionObserver === "undefined" || !ref.current) { setSeen(true); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setSeen(true); });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen, myUid]);
  return (
    <div ref={ref} data-friend-share="" style={{ flexShrink: 0, borderRadius: 12, border: "1px solid #DCCBA8", background: "rgba(255,255,255,.45)", minHeight: 84, ...style }}>
      {!myUid ? <ShareSection label={t("친구에게 보내기")} last><div style={{ fontSize: 12.5, color: "#7A6648", padding: "4px 0" }}>{t("로그인하면 친구에게 보낼 수 있음")}</div></ShareSection>
        : seen ? <FriendSendList myUid={myUid} send={send} onSent={onSent} maxHeight={ROWS * ROW_H + ROWS * ROW_GAP + PEEK} /> : null}
    </div>
  );
}
