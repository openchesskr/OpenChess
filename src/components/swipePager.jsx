// (v0.7.4) 모바일 가로 스와이프 페이지 — 학습 탭(성장 분석·최근 대국)과 플레이 탭(게임·퀘스트)이 이 하나를 같이 쓴다(완전히 같은 디자인).
// 다음 페이지가 오른쪽에 살짝 보이게(peek) 페이지 폭을 줄이고, 처음 한 번 넘기면 사라지는 "옆으로 밀어서 이동" 안내를 보여 준다. 위쪽 탭 줄·점·n/N 표시는 두지 않는다.
// pages: [{ key, node }]. 바깥 여백(18px)에 맞춰 좌우로 -18px 넓혀 그린다.
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronsRight } from "./ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { LOOP } from "../lib/perfMode.js";
import { OffscreenPause } from "./offscreenPause.jsx";

const PAGER_SEEN_KEY = "oc_learn_pager_seen";
const HINT_MS = 4500;   // (v0.8.0) 안내를 보여 주는 시간
export function SwipePager({ pages, onIndexChange, stretch = false, apiRef = null, label = true }) {   // (v0.8.0) stretch: 페이지 내용이 페이지 높이(가장 긴 페이지)를 채운다 — 플레이 탭 퀘스트 페이지 아래 끝 맞춤   // (v0.7.6) onIndexChange(i): 지금 보이는 페이지가 바뀔 때(분석 탭 성장 분석이 보일 때만 자동 리뷰를 돌리려고)
  const scRef = useRef(null), pageRefs = useRef([]);
  const [idx, setIdx] = useState(0);
  const [hint, setHint] = useState(() => { try { return window.localStorage.getItem(PAGER_SEEN_KEY) !== "1"; } catch { return true; } });
  // (v0.9.4, BUG-362) 안내는 페이지 위 빈 띠(머리줄과 내용 사이)에 둔다. 페이지 안에 겹치면 보드 위 버튼과 제목을 가린다.
  //  위 띠가 없는 화면(퍼즐 경로, 퍼즐 풀이)은 label={false}로 글자를 띄우지 않는다. 안내가 있는 탭을 거쳐 들어가고, 옆 페이지도 살짝 보인다.
  // (v0.8.0, BUG-205) 몇 초 보여 준 뒤 이번 방문 동안은 접는다.
  //  한 번도 넘기지 않은 사용자에게는 다음 방문 때 다시 보인다(넘기면 영구히 사라짐 — PAGER_SEEN_KEY).
  const [hintShown, setHintShown] = useState(true);
  useEffect(() => { if (!hint) return undefined; const id = setTimeout(() => setHintShown(false), HINT_MS); return () => clearTimeout(id); }, [hint]);
  const raf = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const sc = scRef.current; if (!sc) return;
      const mid = sc.scrollLeft + sc.clientWidth / 2;
      let best = 0, bd = Infinity;
      pageRefs.current.forEach((el, i) => { if (!el) return; const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
      setIdx(best);
      if (onIndexChange) onIndexChange(best);
      if (best > 0 || sc.scrollLeft > 24) { setHint(false); try { window.localStorage.setItem(PAGER_SEEN_KEY, "1"); } catch { } }
    });
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // (v0.8.5) 바깥에서 페이지를 옮길 수 있게(분석 탭 2·3페이지의 대국 보기 → 1페이지). apiRef.current.go(i, smooth)
  if (apiRef) apiRef.current = {
    go: (i, smooth = true) => { const sc = scRef.current, el = pageRefs.current[i]; if (!sc || !el) return; try { sc.scrollTo({ left: Math.max(0, el.offsetLeft - 18), behavior: smooth ? "smooth" : "auto" }); } catch { sc.scrollLeft = Math.max(0, el.offsetLeft - 18); } },
  };
  return (
    <div>
      <div style={{ position: "relative" }}>
        <div ref={scRef} onScroll={onScroll} style={{ display: "flex", gap: 10, overflowX: "auto", scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch", margin: "0 -18px", padding: "2px 18px 6px", scrollPaddingLeft: 18, alignItems: stretch ? "stretch" : "flex-start" }}>
          {pages.map((pg, i) => (
            <div key={pg.key} ref={(el) => { pageRefs.current[i] = el; }} role="tabpanel" style={{ flex: "0 0 calc(100% - 14px)", minWidth: 0, scrollSnapAlign: "center", opacity: i === idx ? 1 : 0.55, transform: i === idx ? "none" : "scale(.985)", transition: "opacity .25s, transform .25s", transformOrigin: "center top" }}>
              {/* (v0.7.7 렉 수정) 지금 보이지 않는 옆 페이지는 장식 애니메이션·반복 타이머를 멈춘다 */}
              <OffscreenPause visible={i === idx} style={stretch ? { height: "100%", display: "flex", flexDirection: "column" } : undefined}>{pg.node}</OffscreenPause>
            </div>
          ))}
        </div>
        <AnimatePresence>
        {label && hint && hintShown && pages.length > 1 && (
          <motion.div key="pager-hint" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.6 } }} exit={{ opacity: 0, transition: { duration: 0.4 } }}
            style={{ position: "absolute", right: -8, bottom: "100%", height: 20, zIndex: 5, pointerEvents: "none", display: "flex", alignItems: "center", gap: 2, paddingRight: 6, whiteSpace: "nowrap", color: T.brassHi, fontSize: 11.5, lineHeight: 1, fontWeight: 900 }}>
            {t("옆으로 밀어서 이동")}
            <motion.span animate={{ x: [0, 6, 0] }} transition={{ duration: 1.1, repeat: LOOP(), ease: "easeInOut" }} style={{ display: "flex" }}><ChevronsRight size={16} /></motion.span>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </div>
  );
}
