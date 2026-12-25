// (v0.8.6, 사용자 요청) 데크메이트 게임 화면 — 플레이 탭 데크메이트 블록 → 로비(미니게임과 같은 형식, play.jsx DeckmateHub) → 이 화면.
//  규칙·봇·점수는 src/lib/deckmate.js. 화면은 카드게임(하스스톤·발라트로 같은 테이블 배치)을 벤치마킹했다:
//   (v0.8.9, 사용자 요청) 게임 화면으로 다시 짰다 — DmLayout 하나를 세 모드가 함께 쓴다.
//   · 휴대폰: 위에서부터 상대 명패(남은 시간 고리)·체스판·상황판·카드 칸·카드 받침대·동작 버튼. 넓은 화면: 왼쪽 체스판, 오른쪽 조작판(수순 포함).
//   · 손패는 루미큐브 받침대처럼 두 단에 세워 두고, 카드 종류마다 간격을 둔다(DmRack).
//   · 카드는 눌러서도, 끌어서도 낸다: 카드 칸에 놓으면 그 자리에 들어가고, 체스판에 놓으면 완성된 수를 바로 둔다(useCardDrag).
//   · 낸 카드는 보드 위로 날아가 금빛 기보로 한 번 번쩍인 뒤 수가 둬진다(상대 봇의 카드도 같은 연출로 앞면을 보여 준다).
//  카드 그림은 플레이 탭 블록 애니메이션과 같은 파셋 카드(components/deckmateAnim.jsx).
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Chess } from "chess.js";
import { T, BOARD_SKINS, boardSquareBg } from "../lib/theme.js";
import { t, WORD_BREAK } from "../lib/i18n.js";
import { PieceGlyph, SkinContext } from "../components/pieces.jsx";
import { SITE_FONT } from "../components/engineLines.jsx";
import { DeckCardFace, DeckCardBack, DeckBookFace, DeckCardSlot, DeckBanFace, DeckSpecialFace } from "../components/deckmateAnim.jsx";
import { FacetPieceAt } from "../components/pieceIcons.jsx";
import { facetRamp } from "../components/facetIcons.jsx";
import { RefreshCw, Play as PlayIcon, Lightbulb } from "../components/ocIcons.jsx";
import { fx, fxSeq, buzz } from "../lib/minigameFx.js";
import { useRealtimeTable } from "./common.jsx";
import { sbRpc, sbSelect, deckmateAction } from "../lib/supabaseClient.js";
import {
  DM_PLY_LIMIT, DM_BAN, dmBanFor, dmReadBan, dmBookSan, dmSwapsLeft, DM_SWAPS_PER_TURN, dmPhase, dmPlayable, dmCardKind, dmReadCombo, dmBotTurn, DM_BOT_LEVELS, dmInitState, dmStep, dmMaterial, dmIsSpecial, dmCardText, dmTimeout, dmTurnMs, DM_STUCK_MS,
} from "../lib/deckmate.js";

const BOT = "b";   // 봇 대전에서 나는 늘 백
const REVEAL_MS = 1050, BOT_THINK_MS = 650;
const FLIP_WAIT_MS = 420, FLIP_MS = 260;   // 한 기기로 둘이: 수가 놓인 뒤 잠깐 쉬고, 반 바퀴(두 번에 나눠) 돌린다
const HINT_STEP_MS = 170;   // 가능한 수 보기: 카드가 한 장씩 칸으로 들어오는 간격
// 카드 글자 색 — 기물(진한 갈색)·파일(청회색)·랭크(적갈색)·기호(금 카드)·만능(라일락 카드)
const CARD_STYLE = {
  piece: { tone: "ivory", ink: "#3A2516", accent: "#5A3A22" },
  file: { tone: "ivory", ink: "#24465C", accent: "#2F5D7A" },
  rank: { tone: "ivory", ink: "#5C2A1F", accent: "#8A3F2C" },
  sym: { tone: "gold", ink: "#4A3208", accent: "#6B4410" },
  wild: { tone: "lilac", ink: "#3B1F5E", accent: "#5B3A8A" },
};
const REASON = {
  empty: () => t("카드를 골라 기보를 만드세요"),
  form: () => t("기보 순서가 아님: 기물, 출발 칸, 도착 칸 순서(폰은 도착 칸만)"),
  none: () => t("그 기보로 둘 수 있는 수가 없음"),
  none_pawn: () => t("그 칸으로 갈 수 있는 폰이 없음: 다른 기물은 기물 카드와 함께"),
  ambiguous: () => t("갈 수 있는 기물이 둘 이상: 출발 파일이나 랭크 카드를 더하세요"),
  x: () => t("x 카드는 잡는 수에만"),
  plus: () => t("+ 카드는 체크하는 수에만"),
  dup: () => t("같은 기호 카드는 한 장만"),
  book: () => t("이론 카드는 혼자 내기: x, + 카드만 함께"),
  book_gone: () => t("지금 둘 수 없는 이론 수: 다음 차례에 새 수로 바뀜"),
  banned: () => t("상대가 금지한 글자는 이번 수에 쓸 수 없음"),
  ban_play: () => t("금지 카드는 기보에 쓰지 않음: 함께 낼 카드와 골라 금지하기"),
  ban_phase: () => t("금지 카드는 미들게임부터"),
  ban_count: () => t("금지 카드 1장과 함께 낼 카드: 미들게임 1장, 엔드게임 2장"),
  ban_kind: () => t("금지할 수 있는 카드: 기물, 파일, 랭크 카드"),
  ban_used: () => t("금지 카드는 차례마다 한 번"),
  castle: () => t("캐슬링 카드는 혼자 내기: + 카드만 함께"),
  castle_card: () => t("캐슬링은 O-O 카드로"),
  promo_card: () => t("승진은 승진 카드로"),
  promo_piece: () => t("승진 카드와 함께 Q, R, B, N 카드 1장"),
  special_gone: () => t("지금 쓸 수 없는 특수 카드"),
};
// 고른 카드 읽기 — 금지 카드가 있으면 금지 조합, 아니면 기보(내게 걸린 금지 글자 반영)
function dmReadSel(chess, chars, phase, myBan, banUsed) {
  if (!chars.length) return null;
  if (chars.includes(DM_BAN)) { const r = dmReadBan(chars, phase, banUsed); return r.ok ? { ...r, ban: true } : r; }
  return dmReadCombo(chess, chars, myBan);
}

// 보드 미리보기 — 수로 읽혔을 때만. (BUG-299) 금지 카드 조합은 ok여도 수(move)가 없다: 예전엔 여기서 read.move.from을 바로 읽어 화면이 통째로 멈췄다
const previewOf = (read, ghost) => (read && read.ok && read.move ? { from: read.move.from, to: read.move.to, ok: true, ghost } : null);

function sqRC(sq) { return [8 - +sq[1], sq.charCodeAt(0) - 97]; }
function piecesOf(chess) {
  const out = [];
  chess.board().forEach((row, r) => row.forEach((p, c) => { if (p) out.push({ id: p.color + p.type + r + c, t: p.type.toUpperCase(), color: p.color, r, c }); }));
  return out;
}
// 수 하나를 기물 목록에 반영(잡힘·캐슬링 룩·앙파상·승진) — 기물이 미끄러지는 애니메이션을 위해 id를 유지한다
function applyMove(pieces, mv) {
  const [fr, fc] = sqRC(mv.from), [tr, tc] = sqRC(mv.to);
  const capR = mv.flags.includes("e") ? fr : tr;
  let out = pieces.filter((p) => !(mv.captured && p.r === capR && p.c === tc && p.color !== mv.color));
  out = out.map((p) => (p.r === fr && p.c === fc ? { ...p, r: tr, c: tc, t: mv.promotion ? mv.promotion.toUpperCase() : p.t } : p));
  if (mv.flags.includes("k")) out = out.map((p) => (p.r === fr && p.c === 7 && p.t === "R" ? { ...p, c: 5 } : p));
  if (mv.flags.includes("q")) out = out.map((p) => (p.r === fr && p.c === 0 && p.t === "R" ? { ...p, c: 3 } : p));
  return out;
}

// ── 보드 ──
function DmBoard({ pieces, size, flip, last, preview, checkSq, mateSq, sfx }) {
  // (v0.8.7 연출) sfx: 수가 놓일 때 소리 — 잡으면 capture, 아니면 place, 체크면 경고음을 덧붙인다
  const lastKey = last ? last.join("-") + ":" + pieces.length : "";
  const prevRef = useRef({ key: lastKey, n: pieces.length });
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { key: lastKey, n: pieces.length };
    if (!sfx || !lastKey || lastKey === prev.key) return;
    fx(pieces.length < prev.n ? "capture" : "place");
    if (checkSq) setTimeout(() => fx("warn"), 140);
  }, [lastKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  const sk = BOARD_SKINS[useContext(SkinContext).boardSkin] || BOARD_SKINS.classic;
  const skCtx = useContext(SkinContext);
  const cell = size / 8;
  const vr = (r) => (flip ? 7 - r : r), vc = (c) => (flip ? 7 - c : c);
  const tint = (sq, bg) => { if (!sq) return null; const [r, c] = sqRC(sq); return <span key={sq + bg} style={{ position: "absolute", left: vc(c) * cell, top: vr(r) * cell, width: cell, height: cell, background: bg, pointerEvents: "none" }} />; };
  return (
    <div style={{ position: "relative", width: size, height: size, borderRadius: 6, overflow: "hidden", boxShadow: "0 0 0 3px #2A190B, 0 0 0 5px rgba(232,196,106,.55), 0 18px 34px -16px rgba(0,0,0,.8)", flexShrink: 0 }}>
      <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: "repeat(8,1fr)", gridTemplateRows: "repeat(8,1fr)" }}>
        {Array.from({ length: 64 }, (_, i) => { const r = i >> 3, c = i & 7, rr = flip ? 7 - r : r, cc = flip ? 7 - c : c; return <span key={i} style={boardSquareBg(sk, (rr + cc) % 2 === 0, rr, cc)} />; })}
      </div>
      {last && [tint(last[0], "rgba(236,203,134,.45)"), tint(last[1], "rgba(236,203,134,.55)")]}
      {preview && [tint(preview.from, preview.ok ? "rgba(110,190,90,.45)" : "rgba(220,90,70,.35)"), tint(preview.to, preview.ok ? "rgba(110,190,90,.65)" : "rgba(220,90,70,.5)")]}
      {checkSq && <span style={{ position: "absolute", left: vc(sqRC(checkSq)[1]) * cell, top: vr(sqRC(checkSq)[0]) * cell, width: cell, height: cell, background: "radial-gradient(circle, rgba(220,60,40,.85) 0%, rgba(220,60,40,.35) 55%, rgba(220,60,40,0) 80%)", pointerEvents: "none" }} />}
      {pieces.map((p) => (
        <div key={p.id} style={{ position: "absolute", left: 0, top: 0, width: cell, height: cell, transform: "translate(" + vc(p.c) * cell + "px," + vr(p.r) * cell + "px)", transition: "transform 380ms cubic-bezier(.4,.1,.3,1)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1 }}>
          <PieceGlyph type={p.t} color={p.color} size={cell * 0.82} pieceSkin={skCtx.pieceSkin} />
        </div>
      ))}
      {/* (v0.8.9) 가능한 수 보기 — 수가 완성되면 그 기물의 흐린 모습이 출발 칸에서 도착 칸으로 미끄러지기를 되풀이한다 */}
      {preview && preview.ghost && (() => {
        const [fr, fc] = sqRC(preview.from), [tr, tc] = sqRC(preview.to), p = pieces.find((x) => x.r === fr && x.c === fc);
        if (!p) return null;
        const x0 = vc(fc) * cell, y0 = vr(fr) * cell, x1 = vc(tc) * cell, y1 = vr(tr) * cell;
        return <motion.div key={"g" + preview.from + preview.to} initial={{ x: x0, y: y0, opacity: 0 }} animate={{ x: [x0, x0, x1, x1], y: [y0, y0, y1, y1], opacity: [0, 0.75, 0.75, 0] }} transition={{ duration: 1.5, times: [0, 0.15, 0.7, 1], repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, width: cell, height: cell, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2, pointerEvents: "none" }}><PieceGlyph type={p.t} color={p.color} size={cell * 0.82} pieceSkin={skCtx.pieceSkin} /></motion.div>;
      })()}
      {mateSq && <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ position: "absolute", zIndex: 3, left: vc(sqRC(mateSq)[1]) * cell + cell * 0.55, top: vr(sqRC(mateSq)[0]) * cell - cell * 0.1, padding: "1px 6px", borderRadius: 6, background: T.blunder, color: "#fff", fontWeight: 900, fontSize: Math.max(11, cell * 0.3), fontFamily: SITE_FONT, boxShadow: "0 2px 6px rgba(0,0,0,.5)" }}>#</motion.span>}
    </div>
  );
}

// ── 카드 ──
// 카드 앞면 — 종류에 맞는 그림
function DmFace({ ch }) {
  const k = dmCardKind(ch);
  if (k === "book") return <DeckBookFace san={dmBookSan(ch)} />;
  if (k === "ban") return <DeckBanFace />;
  if (k === "promo" || k === "castle") return <DeckSpecialFace kind={k} label={dmCardText(ch)} />;
  return <DeckCardFace label={ch} {...CARD_STYLE[k]} front={k === "wild"} />;
}
function cardLabel(ch) {
  const k = dmCardKind(ch);
  return k === "book" ? (dmBookSan(ch) ? t("이론 카드 {0}", dmBookSan(ch)) : t("이론 카드")) : k === "ban" ? t("금지 카드") : k === "promo" ? t("승진 카드 {0}", dmCardText(ch)) : k === "castle" ? t("캐슬링 카드 {0}", ch) : ch;
}
// deal: { i } — 덱에서 i번째로 날아오는 새 카드(v0.8.7 연출)
// rise: 아래에서 솟아 들어오는 카드(한 기기로 둘이 — 화면이 거꾸로 돌면 layoutId 이동이 반대로 날아가 쓰지 않는다)
function DmCard({ card, w, onClick, selected, disabled, deal, rise, layoutId, order, dim }) {
  const special = dmIsSpecial(card.ch);
  return (
    <motion.button type="button" layoutId={layoutId} onClick={onClick} disabled={disabled || !onClick} aria-label={cardLabel(card.ch)} aria-pressed={onClick ? !!selected : undefined}
      initial={deal ? { x: -w * 1.4, y: w * 1.5, rotate: -24, opacity: 0, scale: 0.55 } : rise ? { x: 0, y: w * 1.3, rotate: 10, opacity: 0, scale: 1.15 } : false} animate={{ x: 0, y: 0, rotate: 0, opacity: disabled ? 0.6 : 1, scale: 1 }}
      whileHover={onClick && !disabled ? { y: -6 } : undefined} whileTap={onClick && !disabled ? { scale: 0.95 } : undefined}
      transition={{ type: "spring", stiffness: 420, damping: 30, delay: deal ? 0.08 + deal.i * 0.075 : 0 }}
      style={{ position: "relative", display: "block", width: w, aspectRatio: "22 / 31", padding: 0, border: "none", background: "transparent", cursor: onClick && !disabled ? "grab" : "default", flexShrink: 0, touchAction: "none",
        filter: selected ? "drop-shadow(0 0 7px rgba(232,196,106,.95))" : special ? "drop-shadow(0 0 6px rgba(248,226,160,.7))" : "drop-shadow(0 3px 3px rgba(20,12,6,.45))" }}>
      <DmFace ch={card.ch} />
      {dim && <span aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: w * 0.12, background: "rgba(120,30,24,.45)", mixBlendMode: "multiply" }} />}
      {order != null && <span style={{ position: "absolute", top: -6, left: -4, minWidth: 16, height: 16, borderRadius: 5, background: T.ebony2, border: "1px solid " + T.brassHi, color: T.brassHi, fontSize: 10, fontWeight: 900, lineHeight: "14px", textAlign: "center" }}>{order}</span>}
    </motion.button>
  );
}
// 덱·버린 더미(카드 몇 장이 겹친 뭉치 + 장수) — 덱 맨 위 카드에서는 금빛 나이트가 떠오른다
function DmPile({ count, label, back, w }) {
  return (
    <div role="img" aria-label={label + " " + count} title={label + " " + count} style={{ position: "relative", width: w, aspectRatio: "22 / 31", flexShrink: 0, margin: "3px 5px 6px 2px" }}>
      {[2, 1, 0].map((i) => (
        <span key={i} style={{ position: "absolute", inset: 0, opacity: count ? 1 : 0.35, transform: "translate(" + i * 1.5 + "px," + -i * 1.5 + "px)" }}>
          {back ? <DeckCardBack live={i === 0} /> : <DeckCardFace label="" tone="ivory" />}
        </span>
      ))}
      <span style={{ position: "absolute", left: "50%", bottom: -7, transform: "translateX(-50%)", padding: "0 5px", borderRadius: 5, background: "#1A0F07", border: "1px solid rgba(232,196,106,.5)", fontSize: 10, lineHeight: "14px", fontWeight: 900, color: "#F8E2A0", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{label} {count}</span>
    </div>
  );
}
// 낸 카드가 보드 위에서 금빛 기보로 번쩍이는 연출
function DmReveal({ reveal, cardW }) {
  return (
    <AnimatePresence>
      {reveal && (
        <motion.div key={reveal.key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}
          style={{ position: "absolute", inset: 0, zIndex: 5, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, background: "radial-gradient(60% 50% at 50% 50%, rgba(20,12,6,.72), rgba(20,12,6,.25) 70%, rgba(20,12,6,0))", pointerEvents: "none" }}>
          <div style={{ display: "flex", gap: 6 }}>
            {reveal.cards.map((c, i) => (
              <motion.span key={c.id} initial={{ y: reveal.by === "bot" ? -90 : 90, rotate: (i - reveal.cards.length / 2) * 8, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 300, damping: 24 }}
                style={{ width: cardW, display: "inline-flex" }}>
                {reveal.swap ? <DeckCardBack /> : <DmFace ch={c.ch} />}
              </motion.span>
            ))}
          </div>
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.25 }}
            style={{ fontFamily: SITE_FONT, fontWeight: 900, fontSize: Math.max(22, cardW * 0.55), color: "#F8E2A0", textShadow: "0 0 14px rgba(232,196,106,.85), 0 0 30px rgba(232,196,106,.4)" }}>
            {reveal.text}
          </motion.div>
          {reveal.sub && <div style={{ fontSize: 12, fontWeight: 800, color: "#F8E2A0", background: "rgba(20,12,6,.7)", padding: "2px 10px", borderRadius: 999, border: "1px solid rgba(232,196,106,.5)" }}>{reveal.sub}</div>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// 화면 크기 — 카드 폭은 테이블 폭·높이로, 보드 한 변은 보드 칸(남는 높이를 다 차지하는 flex 칸)을 직접 재서 정한다(ResizeObserver 알림 안에서만).
function useBoxSize(init) {
  const [el, ref] = useState(null);   // 상태로 들고 있어야 배치가 바뀌어(좁은 화면 ↔ 넓은 화면) 요소가 새로 생겨도 새 요소를 다시 잰다
  const [box, setBox] = useState(init);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (w && h) setBox((p) => (Math.abs(p.w - w) > 1 || Math.abs(p.h - h) > 1 ? { w, h } : p)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [ref, box];
}
function useTableFit() {
  const [ref, box] = useBoxSize({ w: 360, h: 640 });
  const [slotRef, slot] = useBoxSize({ w: 320, h: 320 });
  const wide = box.w >= 820 && box.w > box.h * 1.1;
  const cardW = Math.round(wide ? Math.max(44, Math.min(60, box.h * 0.085)) : Math.max(32, Math.min(58, box.h * 0.057)));   // 받침대 카드의 최대 폭(실제 폭은 받침대 폭에 맞춰 더 줄 수 있다)
  const board = Math.floor(Math.max(120, Math.min(slot.w, slot.h, 860) - 10));
  return { ref, slotRef, board, cardW, wide };
}

/* (v0.8.9, 사용자 요청) 가능한 수 보기 — 누를 때마다 지금 손패로 둘 수 있는 수 중 하나를 무작위로 골라(바로 앞에 보여 준 수는 빼고), 그 수를 이루는 카드가
   손패에서 한 장씩 칸으로 들어와 기보가 만들어지는 과정을 보여 준다. 실제로 고른 상태가 되므로 마음에 들면 그대로 "내기"를 누르면 된다.
   반환: { show(), any(둘 수 있는 수가 있나), active(지금 칸의 카드가 보여 준 수), done(다 모임), stop() } */
function useDmHint({ playable, sel, setSel, myTurn }) {
  const [ids, setIds] = useState(null);
  const lastRef = useRef(""), timers = useRef([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const stop = useCallback(() => { clear(); setIds(null); }, []);
  useEffect(() => clear, []);
  useEffect(() => { if (!myTurn) stop(); }, [myTurn, stop]);
  const show = () => {
    if (!myTurn || !playable.length) return;
    const byMove = new Map(); for (const p of playable) { const k = p.move.san; byMove.set(k, [...(byMove.get(k) || []), p]); }   // 같은 수를 이론 카드로도 글자 카드로도 만들 수 있으면 둘 중 하나
    let moves = [...byMove.keys()]; if (moves.length > 1) moves = moves.filter((k) => k !== lastRef.current);
    const mk = moves[Math.floor(Math.random() * moves.length)], ways = byMove.get(mk), pick = ways[Math.floor(Math.random() * ways.length)], next = pick.cards.map((c) => c.id);
    lastRef.current = mk;
    clear(); setSel([]); setIds(next);
    const wait = sel.length ? 240 : 40;
    next.forEach((id, i) => timers.current.push(setTimeout(() => { fx("card"); setSel(next.slice(0, i + 1)); if (i === next.length - 1) setTimeout(() => fx("correct"), 160); }, wait + i * HINT_STEP_MS)));
  };
  const active = !!ids && sel.every((id, i) => ids[i] === id);
  return { show, stop, any: playable.length > 0, active, done: active && sel.length === ids.length, key: ids ? ids.join() : "" };
}
/* (v0.8.9, 사용자 요청) 카드 끌기 — 6px 넘게 움직이면 끌기, 아니면 누르기(click)로 둔다.
   놓은 자리: 카드 칸 → 가로 위치에 맞는 순서로 들어감(칸 안의 카드는 순서 바꾸기), 체스판 → 맨 뒤에 더하고 수가 완성되면 바로 둠, 그 밖 → 칸에 있던 카드는 손패로 되돌아감.
   turned: 화면이 180도 돌아 있으면(한 기기로 둘이) 화면 좌표와 요소 좌표의 방향이 반대라 부호를 뒤집는다. */
function useCardDrag({ sel, setSel, myTurn, turned, trayRef, boardRef, onPlay, onStart }) {
  const [drag, setDrag] = useState(null);   // { id, dx, dy, over }
  const st = useRef(null), swallow = useRef(false);
  const live = useRef({}); live.current = { sel, setSel, myTurn, onPlay, onStart };
  const sg = turned ? -1 : 1;
  const hit = (el, x, y, pad = 0) => { if (!el) return false; const b = el.getBoundingClientRect(); return x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad; };
  const zone = (x, y) => (hit(trayRef.current, x, y, 10) ? "tray" : hit(boardRef.current, x, y) ? "board" : null);
  const end = useCallback(() => { const s = st.current; st.current = null; if (s) s.off(); setDrag(null); }, []);
  useEffect(() => { if (!myTurn) end(); }, [myTurn, end]);
  useEffect(() => () => { if (st.current) st.current.off(); }, []);
  const drop = (id, x, y) => {
    const { sel: cur, setSel: set, onPlay: play } = live.current, where = zone(x, y), rest = cur.filter((c) => c !== id);
    if (where === "tray") {
      const at = rest.filter((c) => { const el = trayRef.current.querySelector('[data-slot-card="' + c + '"]'); if (!el) return true; const b = el.getBoundingClientRect(); return ((b.left + b.right) / 2 - x) * sg < 0; }).length;
      fx("card"); set([...rest.slice(0, at), id, ...rest.slice(at)]);
    } else if (where === "board") { const next = cur.includes(id) ? cur : [...cur, id]; if (!play(next)) { fx("card"); set(next); } }
    else if (cur.includes(id)) { fx("card"); set(rest); }
  };
  const down = (id) => (e) => {
    if (!live.current.myTurn || e.button > 0 || st.current) return;
    const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId;
    swallow.current = false;
    const move = (ev) => {
      if (ev.pointerId !== pid || !st.current) return;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!st.current.on) { if (Math.hypot(dx, dy) < 6) return; st.current.on = true; swallow.current = true; live.current.onStart && live.current.onStart(); }
      setDrag({ id, dx: dx * sg, dy: dy * sg, over: zone(ev.clientX, ev.clientY) });
    };
    const up = (ev) => { if (ev.pointerId !== pid) return; const on = st.current && st.current.on; end(); if (on && ev.type === "pointerup" && live.current.myTurn) drop(id, ev.clientX, ev.clientY); };
    const off = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    st.current = { on: false, off };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  // 끌기를 마친 뒤 따라오는 click은 누르기로 세지 않는다
  const tap = (fn) => () => { if (swallow.current) { swallow.current = false; return; } fn(); };
  const styleOf = (id) => (drag && drag.id === id ? { transform: "translate(" + drag.dx + "px," + drag.dy + "px) scale(1.08)", zIndex: 50, position: "relative", pointerEvents: "none" } : null);
  return { drag, down, tap, styleOf };
}
const bevel = (edge = "rgba(232,196,106,.34)") => ({ border: "1px solid " + edge, boxShadow: "inset 0 1px 0 rgba(255,246,222,.12), inset 0 -2px 0 rgba(0,0,0,.35), 0 6px 14px -8px rgba(0,0,0,.8)" });
// 카드 칸 — (v0.8.7, 사용자 요청) 카드 모양으로 파인 빈칸들. 고른 카드가 순서대로 들어가고 다음 칸은 금빛으로 빛난다.
//  칸 수: 고른 카드 + 1(다음 자리), 최소 4칸·최대 7칸(Qh4xe1+처럼 가장 긴 기보)
function DmTray({ selCards, read, myTurn, slotW: slotMax, hint, flat, toggle, dnd, trayRef }) {
  const [boxRef, box] = useBoxSize({ w: 360, h: 60 });
  const nSlots = Math.min(7, Math.max(4, selCards.length + 1)), slotW = Math.min(slotMax, (box.w - 128) / (nSlots * 1.08));
  const good = !!(read && read.ok), over = dnd.drag && dnd.drag.over === "tray";
  // (v0.8.7 BUG-272) 아직 만드는 중인 기보(B, Bd처럼 도착 칸 앞까지)는 오류가 아니라 안내로 — 예전엔 "기보 순서가 아님"이 빨갛게 떴다
  const core = selCards.map((c) => c.ch).filter((ch) => ch !== "x" && ch !== "+").join("");
  const building = !!(read && read.reason === "form" && /^[KQRBN?]?[a-h?]?[1-8?]?[a-h?]?$/.test(core));
  const promoting = !!(read && read.reason === "promo_piece" && selCards.length === 1);
  return (
    <div ref={boxRef} style={{ position: "relative", width: "100%", zIndex: dnd.drag && selCards.some((c) => c.id === dnd.drag.id) ? 6 : 1 }}>
      <div ref={trayRef} data-dm-tray="" style={{ position: "relative", borderRadius: 12, padding: "5px 9px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 9, minHeight: slotMax * 1.41 + 12,
        ...bevel(over ? T.brassHi : good ? "rgba(140,210,110,.7)" : undefined), background: good ? "linear-gradient(180deg,#2F3D1E,#1B1C0F)" : over ? "linear-gradient(180deg,#4A3218,#2A1A0C)" : "linear-gradient(180deg,#1B1009,#2A1A0E)", transition: "background 200ms, border-color 200ms" }}>
        {/* 가능한 수가 완성되면 금빛 빛줄기가 칸을 한 번 훑고 지나간다 */}
        {hint && hint.done && <span aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: 12, overflow: "hidden", pointerEvents: "none", zIndex: 2 }}><motion.span key={"sweep" + hint.key} initial={{ x: "-120%" }} animate={{ x: "420%" }} transition={{ duration: 0.7, delay: 0.12, ease: "easeOut" }}
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "30%", background: "linear-gradient(100deg, rgba(248,226,160,0), rgba(248,226,160,.5), rgba(248,226,160,0))" }} /></span>}
        <div role="list" aria-label={t("카드를 놓는 칸")} style={{ display: "flex", gap: Math.max(3, slotW * 0.08), alignItems: "center", flexShrink: 0 }}>
          {Array.from({ length: nSlots }, (_, i) => {
            const c = selCards[i];
            return (
              <div key={i} role="listitem" style={{ position: "relative", width: slotW, aspectRatio: "22 / 31", flexShrink: 0 }}>
                <div style={{ position: "absolute", inset: 0, opacity: c ? 0.55 : 1 }}><DeckCardSlot active={!c && i === selCards.length && myTurn} /></div>
                {c && <motion.div style={{ position: "absolute", inset: 0 }} animate={hint && hint.done ? { y: [0, -slotW * 0.16, 0], scale: [1, 1.08, 1] } : { y: 0, scale: 1 }} transition={{ duration: 0.42, delay: hint && hint.done ? 0.12 + i * 0.07 : 0 }}>
                  <div data-slot-card={c.id} onPointerDown={dnd.down(c.id)} style={dnd.styleOf(c.id)}><DmCard key={c.id} layoutId={flat ? undefined : "dm-" + c.id} rise={flat} card={c} w={slotW} order={i + 1} selected onClick={myTurn ? dnd.tap(() => toggle(c.id)) : null} /></div></motion.div>}
              </div>
            );
          })}
        </div>
        <div style={{ minWidth: 0, flex: 1, fontSize: 12, fontWeight: 800, lineHeight: 1.35, wordBreak: WORD_BREAK, color: !selCards.length || building || promoting ? "rgba(250,242,226,.6)" : good ? "#BFE6A8" : "#F2B8A8" }}>
          {hint && myTurn && (!selCards.length || hint.active) ? <DmHintBox hint={hint} read={read} /> : !selCards.length ? t("카드를 누르거나 끌어서 기보 만들기") : promoting ? t("승진할 기물 카드를 더하세요 (Q, R, B, N)") : building ? t("이어서 도착 칸 카드를 고르세요") : good && read.ban ? t("상대 다음 수에 {0} 금지", read.banned.join(" ")) : good ? <><span style={{ fontSize: 18, fontWeight: 900 }}>{read.move.san}</span>{read.bonus ? <span style={{ color: "#F8E2A0" }}> {t("+{0}장 보너스", read.bonus)}</span> : null}</> : read ? REASON[read.reason]() : null}
        </div>
      </div>
    </div>
  );
}
// (v0.8.9, 사용자 요청) 카드 받침대 — 루미큐브처럼 나무 받침대 두 단에 카드를 세워 두고, 종류마다 간격을 띄운다. 앞턱이 카드 밑단을 살짝 가리고 종류 이름이 새겨져 있다.
const DM_GROUPS = [
  { key: "special", has: (k) => k === "castle" || k === "promo", label: () => t("특수") },
  { key: "book", has: (k) => k === "book", label: () => t("이론") },
  { key: "piece", has: (k) => k === "piece", label: () => t("기물") },
  { key: "file", has: (k) => k === "file", label: () => t("파일") },
  { key: "rank", has: (k) => k === "rank", label: () => t("랭크") },
  { key: "sym", has: (k) => k === "sym" || k === "wild" || k === "ban", label: () => t("기호") },
];
const DM_SORT_ORDER = "KQRBNabcdefgh12345678x+?!";
const GROUP_GAP = 0.34, CARD_GAP = 0.07;   // 카드 폭에 대한 비율
/** 손패를 종류별 묶음으로 나눠 두 단에 — 묶음은 쪼개지 않고, 두 단의 폭이 가장 비슷해지는 곳에서 나눈다 */
export function dmRackRows(hand) {
  const groups = DM_GROUPS.map((g) => ({ ...g, cards: hand.filter((c) => g.has(dmCardKind(c.ch))).sort((a, b) => DM_SORT_ORDER.indexOf(a.ch) - DM_SORT_ORDER.indexOf(b.ch)) })).filter((g) => g.cards.length);
  const units = (gs) => gs.reduce((a, g) => a + g.cards.length * (1 + CARD_GAP), 0) + Math.max(0, gs.length - 1) * GROUP_GAP;
  let best = [groups, []], bestW = units(groups);
  for (let i = 1; i < groups.length; i++) { const w = Math.max(units(groups.slice(0, i)), units(groups.slice(i))); if (w < bestW) { bestW = w; best = [groups.slice(0, i), groups.slice(i)]; } }
  return { rows: best, units: bestW };
}
const LIP = 13;
function DmRack({ hand, sel, myTurn, cardW: maxW, dealing, banned, flat, toggle, dnd }) {
  const [rackRef, box] = useBoxSize({ w: 360, h: 150 });
  const { rows, units } = useMemo(() => dmRackRows(hand), [hand]);
  // (v0.8.7 BUG-264) 카드 폭은 받침대의 실제 폭으로 — 좁은 휴대폰에서도 화면 밖으로 넘치지 않는다
  const w = Math.max(20, Math.min(maxW, (box.w - 26) / Math.max(units, 4.6)));
  return (
    <div ref={rackRef} data-dm-rack="" style={{ position: "relative", zIndex: dnd.drag && !sel.includes(dnd.drag.id) ? 6 : 1, width: "100%", boxSizing: "border-box", padding: "5px 6px 6px", borderRadius: 14, border: "1px solid #2A1508",
      background: "linear-gradient(180deg,#8A5A32 0%,#6E4325 46%,#4A2A15 100%)", boxShadow: "inset 0 2px 0 rgba(255,226,170,.35), inset 0 -3px 0 rgba(0,0,0,.4), 0 14px 22px -12px rgba(0,0,0,.9)" }}>
      {rows.map((groups, ri) => (
        <div key={ri} style={{ position: "relative", height: maxW * 1.41 + LIP + 3, marginTop: ri ? 4 : 0, borderRadius: 8, background: "linear-gradient(180deg,#2B170B 0%,#4A2C17 70%,#5B381E 100%)", boxShadow: "inset 0 5px 9px rgba(0,0,0,.6)" }}>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: LIP - 4, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: w * GROUP_GAP }}>
            {groups.map((g) => (
              <div key={g.key} data-dm-group={g.key} style={{ display: "flex", gap: w * CARD_GAP }}>
                {g.cards.map((c) => (
                  <div key={c.id} onPointerDown={myTurn ? dnd.down(c.id) : undefined} style={{ width: w, aspectRatio: "22 / 31", ...dnd.styleOf(c.id) }}>
                    {!sel.includes(c.id) && <DmCard layoutId={flat ? undefined : "dm-" + c.id} card={c} w={w} deal={dealing.includes(c.id) ? { i: dealing.indexOf(c.id) } : null} onClick={myTurn ? dnd.tap(() => toggle(c.id)) : null} disabled={!myTurn} dim={!!(banned && banned.includes(c.ch))} />}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {/* 앞턱 — 카드 밑단을 가리는 나무 턱, 묶음 이름을 새긴다 */}
          <div aria-hidden="true" style={{ position: "absolute", left: -2, right: -2, bottom: 0, height: LIP, borderRadius: 5, background: "linear-gradient(180deg,#B98552 0%,#94643A 35%,#714625 100%)", boxShadow: "0 -2px 4px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,232,190,.6)", display: "flex", justifyContent: "center", gap: w * GROUP_GAP, pointerEvents: "none" }}>
            {groups.map((g) => <span key={g.key} style={{ width: g.cards.length * w * (1 + CARD_GAP) - w * CARD_GAP, textAlign: "center", fontSize: 10, lineHeight: LIP + "px", fontWeight: 900, color: "#2E1808", textShadow: "0 1px 0 rgba(255,232,190,.45)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "clip" }}>{g.label()}</span>)}
          </div>
        </div>
      ))}
    </div>
  );
}
// 카드 칸 + 받침대 + 버튼 — 세 모드(봇·한 기기로 둘이·실시간 대전)가 함께 쓴다. flat: 화면이 돌아가는 모드(카드 이동을 제자리 연출로), turned: 지금 180도 돌아 있음
function DmHandArea({ hand, sel, setSel, myTurn, cardW, fresh, read, onPlay, onSwap, swapsLeft, deckCount, discardCount, banned, hint, flat, turned, boardRef }) {
  const trayRef = useRef(null);
  const selCards = sel.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  const toggle = (id) => { fx("card"); if (hint) hint.stop(); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  const dnd = useCardDrag({ sel, setSel, myTurn, turned, trayRef, boardRef, onPlay, onStart: () => { fx("card"); if (hint) hint.stop(); } });
  // 새로 받은 카드는 한 번만 덱에서 날아온다(선택했다 되돌린 카드가 다시 날아오지 않게) + 장수만큼 카드 소리. 특수 카드는 상대 수 뒤에도 들어온다
  const dealtRef = useRef(new Set());
  const dealing = hand.filter((c) => (fresh.has(c.id) || dmIsSpecial(c.ch)) && !dealtRef.current.has(c.id)).map((c) => c.id);
  const dealKey = dealing.join(",");
  useEffect(() => {
    if (!dealing.length) return;
    dealing.forEach((id) => dealtRef.current.add(id));
    fxSeq("deal", dealing.length, 75);
  }, [dealKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  const canSwap = myTurn && swapsLeft > 0 && selCards.some((c) => !dmIsSpecial(c.ch));
  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 7 }}>
      <DmTray selCards={selCards} read={read} myTurn={myTurn} slotW={cardW * 0.8} hint={hint} flat={flat} toggle={toggle} dnd={dnd} trayRef={trayRef} />
      <DmRack hand={hand} sel={sel} myTurn={myTurn} cardW={cardW} dealing={dealing} banned={banned} flat={flat} toggle={toggle} dnd={dnd} />
      <div style={{ display: "flex", alignItems: "center", gap: 9, width: "100%" }}>
        {deckCount != null && <DmPile count={deckCount} label={t("덱")} back w={30} />}
        <DmButton Icon={RefreshCw} onClick={onSwap} disabled={!canSwap} label={t("교체") + " " + swapsLeft + "/" + DM_SWAPS_PER_TURN}
          foot={<span aria-hidden="true" style={{ display: "flex", gap: 4 }}>{Array.from({ length: DM_SWAPS_PER_TURN }, (_, i) => <span key={i} style={{ width: 14, height: 4, borderRadius: 2, background: i < swapsLeft ? T.brassHi : "rgba(255,246,222,.16)" }} />)}</span>}>{t("교체")}</DmButton>
        <DmButton Icon={PlayIcon} primary onClick={() => onPlay(sel)} disabled={!myTurn || !read || !read.ok}>{read && read.ban ? t("금지하기") : t("내기")}</DmButton>
        {discardCount != null && <DmPile count={discardCount} label={t("버림")} w={30} />}
      </div>
    </div>
  );
}
// 카드 칸 옆 — 아무 카드도 고르지 않았거나 보여 준 수가 놓여 있을 때: (완성된 수 이름) + 가능한 수 보기 버튼
function DmHintBox({ hint, read }) {
  if (!hint.any) return <span>{t("둘 수 있는 수 없음: 카드를 교체하세요")}</span>;
  return (
    <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px" }}>
      {hint.done && read && read.ok && read.move && (
        <motion.span key={hint.key} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.16 }}
          style={{ fontSize: 18, fontWeight: 900, color: "#F8E2A0", fontFamily: SITE_FONT, lineHeight: 1.1 }}>{read.move.san}</motion.span>
      )}
      <button type="button" data-dm-hint="" onClick={hint.show} className="press"
        style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 32, padding: "5px 10px", borderRadius: 10, border: "1px solid rgba(232,196,106,.55)", background: "rgba(232,196,106,.14)", color: T.brassHi, fontSize: 12, fontWeight: 900, lineHeight: 1.2, textAlign: "left", cursor: "pointer", fontFamily: SITE_FONT, wordBreak: WORD_BREAK }}>
        <Lightbulb size={14} style={{ flexShrink: 0 }} />{hint.active ? t("다른 수 보기") : t("가능한 수 보기")}
      </button>
    </span>
  );
}
function DmButton({ children, onClick, disabled, primary, Icon, foot, label }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="press" aria-label={label}
      style={{ flex: primary ? 1.7 : 1, minWidth: 0, minHeight: 46, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, padding: "6px 8px", borderRadius: 12, fontFamily: SITE_FONT, fontSize: primary ? 17 : 14, fontWeight: 900, cursor: disabled ? "default" : "pointer",
        filter: disabled ? "saturate(.35) brightness(.72)" : "none", transition: "filter .2s",
        border: "1px solid " + (primary ? "#5E4212" : "#1C0F06"), color: primary ? "#2B1906" : "#F6E7C6",
        background: primary ? "linear-gradient(180deg,#F8E2A0 0%,#E3BC5E 48%,#C6963A 52%,#B58632 100%)" : "linear-gradient(180deg,#6B4526 0%,#54341B 48%,#452914 52%,#3A2110 100%)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255," + (primary ? ".65" : ".22") + "), inset 0 -4px 0 " + (primary ? "#8A6322" : "#24140A") + ", 0 6px 12px -6px rgba(0,0,0,.85)" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>{Icon && <Icon size={primary ? 18 : 15} />}{children}</span>
      {foot}
    </button>
  );
}
/* ───── 제한 시간(v0.8.9, 사용자 요청) — 한 차례 30초, 둘 수 있는 수가 없으면 15초 ─────
   봇 대전·한 기기로 둘이: 이 화면이 잰다. turnKey(차례)가 바뀌면 새로 시작하고, 같은 차례에 없던 수가 생기면(교체) 15초를 새로 준다.
   실시간 대전은 서버 시계를 쓴다(DeckmatePvpGame). */
function useTurnClock({ turnKey, can, running, onExpire }) {
  const st = useRef({ key: null, endAt: 0, ms: 0, can: false, fired: 0 });
  const [now, setNow] = useState(() => Date.now());
  const cb = useRef(onExpire); cb.current = onExpire;
  useEffect(() => {
    if (!running) return undefined;
    const s = st.current, start = Date.now();
    if (s.key !== turnKey) Object.assign(s, { key: turnKey, ms: dmTurnMs(can), endAt: start + dmTurnMs(can) });
    else if (can && !s.can) Object.assign(s, { ms: DM_STUCK_MS, endAt: start + DM_STUCK_MS });
    s.can = can; setNow(start);
    const iv = setInterval(() => { const n = Date.now(); setNow(n); if (n >= s.endAt && s.fired !== s.endAt) { s.fired = s.endAt; cb.current(); } }, 200);
    return () => clearInterval(iv);
  }, [turnKey, can, running]);
  const s = st.current;
  return s.key === turnKey ? { left: Math.max(0, s.endAt - now), ms: s.ms } : null;
}
// 남은 시간이 5초 아래로 내려가면 1초마다 째깍(내 차례에만)
function useTickSound(clock, on) {
  const sec = clock ? Math.ceil(clock.left / 1000) : null;
  useEffect(() => { if (on && sec != null && sec > 0 && sec <= 5) fx("tick"); }, [sec, on]);
}
const PLATE_IVORY = facetRamp("#E9D8B4"), PLATE_EBONY = facetRamp("#5A3A20");
// 명패 — 남은 시간이 줄어드는 고리 안의 킹(또는 프로필 사진) + 이름. active: 이 사람 차례
function DmPlate({ name, color, photo, active, clock, size = 46, sub }) {
  const f = active && clock ? Math.max(0, Math.min(1, clock.left / clock.ms)) : 0, sec = clock ? Math.ceil(clock.left / 1000) : 0, low = active && clock && sec <= 5;
  const ring = low ? "#E8604C" : T.brassHi;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
      <motion.div animate={low ? { scale: [1, 1.07, 1] } : { scale: 1 }} transition={low ? { duration: 0.6, repeat: Infinity } : { duration: 0.2 }} role={active && clock ? "timer" : undefined} aria-label={active && clock ? t("남은 시간 {0}초", sec) : undefined}
        style={{ position: "relative", width: size, height: size, borderRadius: "50%", flexShrink: 0, background: active && clock ? "conic-gradient(" + ring + " " + f * 360 + "deg, rgba(255,246,222,.12) 0)" : active ? T.brass : "rgba(255,246,222,.12)", boxShadow: active ? "0 0 14px -2px " + ring : "none" }}>
        <span style={{ position: "absolute", inset: 4, borderRadius: "50%", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: color === "w" ? "linear-gradient(135deg,#6B4A2C,#3A2212)" : "linear-gradient(135deg,#F3E6CB,#CDB68A)" }}>
          {photo ? <img src={photo} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <svg viewBox="0 0 24 24" width="78%" height="78%" aria-hidden="true"><FacetPieceAt type="K" cx={12} cy={12} h={19} R={color === "w" ? PLATE_IVORY : PLATE_EBONY} /></svg>}
        </span>
        {active && clock && <span data-dm-clock="" style={{ position: "absolute", right: -7, bottom: -4, minWidth: 24, height: 19, padding: "0 4px", boxSizing: "border-box", borderRadius: 6, background: low ? "#B93A2A" : "#1A0F07", border: "1px solid " + ring, color: low ? "#fff" : "#F8E2A0", fontSize: 12, fontWeight: 900, lineHeight: "17px", textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{sec}</span>}
      </motion.div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 900, color: active ? "#F8E2A0" : "rgba(250,242,226,.75)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
        {sub && <div style={{ fontSize: 11, fontWeight: 800, color: "rgba(250,242,226,.6)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{sub}</div>}
      </div>
    </div>
  );
}
// 단계 표시 — 세 칸 가운데 지금 단계만 켜진다
function DmPhaseTrack({ phase }) {
  const p = DM_PHASE_STYLE[phase], at = Object.keys(DM_PHASE_STYLE).indexOf(phase);
  return (
    <span title={p.tip()} aria-label={p.label() + ": " + p.tip()} style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
      <span style={{ display: "inline-flex", gap: 3 }}>{Object.values(DM_PHASE_STYLE).map((x, i) => <span key={i} style={{ width: i === at ? 16 : 7, height: 7, borderRadius: 2, background: i <= at ? x.c : "rgba(255,246,222,.16)", transition: "width .4s, background .4s" }} />)}</span>
      <span style={{ fontSize: 12, fontWeight: 900, color: p.c, whiteSpace: "nowrap" }}>{p.label()}</span>
    </span>
  );
}
// 수순 판(넓은 화면)
function DmLog({ log }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [log.length]);
  const rows = []; for (let i = 0; i < log.length; i += 2) rows.push([log[i], log[i + 1]]);
  return (
    <div ref={ref} aria-label={t("수순")} style={{ flex: 1, minHeight: 0, overflowY: "auto", borderRadius: 12, padding: "8px 12px", ...bevel("rgba(232,196,106,.2)"), background: "rgba(14,8,4,.55)", fontSize: 13, fontWeight: 800 }}>
      {rows.length ? rows.map((r, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "30px 1fr 1fr", padding: "3px 0", color: i === rows.length - 1 ? "#F8E2A0" : "rgba(250,242,226,.72)" }}><span style={{ color: "rgba(250,242,226,.4)" }}>{i + 1}</span><span>{r[0]}</span><span>{r[1] || ""}</span></div>)
        : <div style={{ color: "rgba(250,242,226,.45)" }}>{t("아직 둔 수 없음")}</div>}
    </div>
  );
}
/* 게임 화면 틀 — 세 모드가 함께 쓴다.
   opp·me: { name, color, photo, clock, active }, opp.count(손패 장수)·opp.deck, info: { phase, moveNo, msg, warn }, banner: 차례가 바뀔 때 보드 위로 지나가는 띠의 글자(key로 다시 재생) */
function DmLayout({ fit, opp, me, info, log, board, hand, banner }) {
  const oppRow = (
    <div style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: fit.wide ? "6px 10px 6px 7px" : "3px 10px 3px 6px", boxSizing: "border-box", borderRadius: 14, ...bevel(opp.active ? "rgba(232,196,106,.7)" : "rgba(232,196,106,.24)"), background: "linear-gradient(180deg,#3B2413,#26150A)" }}>
      <div style={{ minWidth: 0, flex: "0 1 auto" }}><DmPlate {...opp} size={fit.wide ? 46 : 38} sub={t("덱") + " " + opp.deck} /></div>
      <div aria-label={t("상대 손패 {0}장", opp.count)} style={{ position: "relative", flex: 1, minWidth: 90, height: 40 }}>
        {Array.from({ length: opp.count }, (_, i) => { const d = i - (opp.count - 1) / 2; return <span key={i} style={{ position: "absolute", top: 1 + d * d * 0.35, right: (opp.count - 1 - i) * Math.min(14, 90 / opp.count), width: 26, transform: "rotate(" + d * 3 + "deg)" }}><DeckCardBack /></span>; })}
      </div>
    </div>
  );
  const status = (
    <div style={{ width: "100%", display: "flex", alignItems: "center", gap: 9, minHeight: 26 }}>
      {!fit.wide && <DmPlate {...me} name="" size={36} />}
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <DmPhaseTrack phase={info.phase} />
          <span style={{ marginLeft: "auto", fontSize: 11.5, fontWeight: 900, color: "rgba(250,242,226,.7)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{t("{0}수", info.moveNo)} / {DM_PLY_LIMIT / 2}</span>
        </span>
        <span aria-live="polite" style={{ fontSize: 12, fontWeight: 800, lineHeight: 1.35, minHeight: 16, wordBreak: WORD_BREAK, color: info.warn ? "#F2B8A8" : "rgba(250,242,226,.78)" }}>{info.msg}</span>
      </span>
    </div>
  );
  const low = me.active && me.clock && me.clock.left <= 5000;
  const boardBox = (
    <div ref={fit.slotRef} style={{ flex: 1, minHeight: 0, minWidth: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "relative" }}>
        {board}
        {low && <motion.span aria-hidden="true" animate={{ opacity: [0.2, 0.9, 0.2] }} transition={{ duration: 1, repeat: Infinity }} style={{ position: "absolute", inset: 0, borderRadius: 6, boxShadow: "inset 0 0 34px 6px rgba(214,60,40,.75)", pointerEvents: "none", zIndex: 4 }} />}
        {banner && <motion.div key={banner.key} initial={{ opacity: 0, scaleX: 0.3 }} animate={{ opacity: [0, 1, 1, 0], scaleX: [0.3, 1, 1, 1] }} transition={{ duration: 1.15, times: [0, 0.18, 0.72, 1] }} aria-hidden="true"
          style={{ position: "absolute", left: 0, right: 0, top: "50%", marginTop: -24, height: 48, zIndex: 4, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", fontSize: 22, fontWeight: 900, color: "#F8E2A0",
            background: "linear-gradient(90deg,rgba(20,12,6,0),rgba(20,12,6,.88) 22%,rgba(20,12,6,.88) 78%,rgba(20,12,6,0))" }}>{banner.text}</motion.div>}
      </div>
    </div>
  );
  return (
    <div ref={fit.ref} data-dm-layout={fit.wide ? "wide" : "narrow"} style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: fit.wide ? "row" : "column", alignItems: "stretch", gap: fit.wide ? 18 : 6, padding: fit.wide ? 16 : "7px 8px 8px", borderRadius: 18, overflow: "hidden", userSelect: "none", WebkitUserSelect: "none",
      background: "radial-gradient(90% 70% at " + (fit.wide ? "32% 45%" : "50% 34%") + ", #5A3820 0%, #331E10 52%, #170D06 100%)", boxShadow: "inset 0 0 0 1px rgba(232,196,106,.32), inset 0 0 60px rgba(0,0,0,.55), 0 14px 30px -16px rgba(36,21,9,.8)", fontFamily: SITE_FONT, color: T.ivoryHi }}>
      {fit.wide ? <>
        {boardBox}
        <div style={{ position: "relative", zIndex: 2, width: 440, flexShrink: 0, display: "flex", flexDirection: "column", gap: 10, minHeight: 0 }}>
          {oppRow}<DmLog log={log} />
          <div style={{ display: "flex", flexDirection: "column", gap: 9, padding: 11, borderRadius: 16, ...bevel(me.active ? "rgba(232,196,106,.7)" : "rgba(232,196,106,.24)"), background: "linear-gradient(180deg,#3B2413,#26150A)" }}>
            <DmPlate {...me} sub={null} />{status}{hand}
          </div>
        </div>
      </> : <>{oppRow}{boardBox}<div style={{ position: "relative", zIndex: 2, width: "100%", maxWidth: 600, margin: "0 auto", display: "flex", flexDirection: "column", gap: 6 }}>{status}{hand}</div></>}
    </div>
  );
}

// ═════════ 봇 대전 · 한 기기로 둘이 ═════════
// (v0.8.9, 사용자 요청) local: 한 기기를 사이에 두고 두 사람이 번갈아 둔다. 수가 놓이면 화면 전체가 반 바퀴 돌아 다음 사람 쪽을 향하고, 손패·덱·안내가 그 사람 것으로 바뀐다
//  (상대 손패는 위쪽에 뒷면으로만). 보드는 둘이 마주 앉은 실제 판처럼 늘 같은 방향에 있다. 규칙은 봇 대전·실시간 대전과 같은 dmStep.
export function DeckmateBotGame({ level: levelKey = "normal", levelLabel, local = false, onExit, onStatusChange, onRematch, onResult, Result }) {
  const level = DM_BOT_LEVELS.find((l) => l.key === levelKey) || DM_BOT_LEVELS[1];
  const init = useMemo(() => {
    const st = dmInitState();
    return { fen: st.fen, pieces: piecesOf(new Chess(st.fen)), piles: st.piles, drawn: [...st.piles.w.hand.map((c) => c.id)] };
  }, []);
  const [g, setG] = useState({ fen: init.fen, plies: 0, pieces: init.pieces, piles: init.piles, last: null, log: [], outcome: null, stats: { bonus: 0, swaps: 0 }, swapsThisTurn: 0 });
  const [sel, setSel] = useState([]);
  const [flips, setFlips] = useState(0), [turning, setTurning] = useState(false);   // 화면을 반 바퀴 돌린 횟수 — 짝수면 백 쪽, 홀수면 흑 쪽
  const me = local && flips % 2 ? "b" : "w", foe = me === "w" ? "b" : "w";
  const [fresh, setFresh] = useState(() => new Set(init.drawn));
  const [reveal, setReveal] = useState(null);
  const [busy, setBusy] = useState(false);
  const chess = useMemo(() => new Chess(g.fen), [g.fen]);
  const turn = chess.turn();
  const myTurn = turn === me && !g.outcome && !busy && !turning;
  const hand = g.piles[me].hand;
  const phase = dmPhase(g.fen, g.plies), bans = g.piles.bans || {};
  const myBan = dmBanFor({ fen: g.fen, piles: g.piles }, me), banUsed = !!(bans[foe] && bans[foe].length && turn === me);
  const readOf = (ids) => dmReadSel(chess, ids.map((id) => (hand.find((c) => c.id === id) || {}).ch).filter(Boolean), phase, myBan, banUsed);
  const read = readOf(sel);
  const playable = useMemo(() => (myTurn ? dmPlayable(chess, hand, myBan) : []), [myTurn, chess, hand, (myBan || []).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hint = useDmHint({ playable, sel, setSel, myTurn });
  useEffect(() => { onStatusChange && onStatusChange(g.outcome ? "finished" : "active"); }, [g.outcome, onStatusChange]);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));

  // 한 차례 적용 — r: dmStep·dmTimeout의 결과. 규칙은 실시간 대전 서버와 같은 함수 하나로.
  const applyResult = useCallback((side, r) => {
    if (!r.ok) return;
    const mine = local || side !== BOT;
    if (mine) setFresh(new Set(r.drawn));
    setG((prev) => {
      let { pieces, last, log } = prev;
      if (r.move) { pieces = applyMove(pieces, r.move); last = [r.move.from, r.move.to]; log = [...log, r.move.san]; }
      const stats = mine ? { bonus: prev.stats.bonus + r.bonus, swaps: prev.stats.swaps + Math.max(0, r.state.swaps - prev.swapsThisTurn) } : prev.stats;
      return { ...prev, fen: r.state.fen, plies: prev.plies + (r.turn ? 1 : 0), pieces, last, log, piles: r.state.piles, outcome: r.outcome, stats, swapsThisTurn: r.state.swaps, acts: (prev.acts || 0) + 1 };
    });
  }, [local]);
  const stepOf = (side, kind, cards) => dmStep({ fen: g.fen, piles: g.piles, swaps: g.swapsThisTurn }, g.plies, side, kind, cards.map((c) => c.id));
  const [note, setNote] = useState(null);   // 시간 초과 안내

  // 내기 — ids(고른 카드)로 수가 되면 두고 true, 아니면 false(체스판에 끌어다 놓은 카드가 아직 수가 안 되면 칸에 들어간다)
  const playMine = (ids) => {
    const rd = myTurn && ids.length ? readOf(ids) : null;
    if (!rd || !rd.ok) return false;
    const cards = ids.map((id) => hand.find((c) => c.id === id)), r = stepOf(me, rd.ban ? "ban" : "play", cards);
    if (!r.ok) return false;
    setBusy(true); setSel([]); setNote(null);
    setReveal(rd.ban ? { key: "m" + g.plies + "ban", by: "me", cards, text: t("{0} 금지", rd.banned.join(" ")), sub: t("상대 다음 수") }
      : { key: "m" + g.plies, by: "me", cards, text: rd.move.san, sub: rd.bonus ? t("+{0}장 보너스", rd.bonus) : null });
    fx("whoosh");
    later(REVEAL_MS * 0.6, () => applyResult(me, r));
    later(REVEAL_MS, () => { setReveal(null); setBusy(false); });
    return true;
  };
  const swapMine = () => {
    const cards = sel.map((id) => hand.find((c) => c.id === id)).filter((c) => c && !dmIsSpecial(c.ch));
    if (!myTurn || !cards.length || !dmSwapsLeft(g.swapsThisTurn)) return;
    setSel([]); setNote(null);
    applyResult(me, stepOf(me, "swap", cards));
  };
  // (v0.8.9, 사용자 요청) 시간 초과 — 둘 수 있는 수 중 하나를 무작위로 두거나, 없으면 손패를 자동으로 전부 교체하고 15초를 더 준다
  const onExpire = () => {
    if (!myTurn) return;
    const r = dmTimeout({ fen: g.fen, piles: g.piles, swaps: g.swapsThisTurn }, g.plies, me);
    if (!r.ok) return;
    setSel([]); fx("warn");
    if (r.auto === "swap") { setNote(t("시간 초과: 손패를 자동으로 교체함")); applyResult(me, r); return; }
    setBusy(true); setNote(null);
    setReveal({ key: "m" + g.plies + "auto", by: "me", cards: r.cards, text: r.move.san, sub: t("시간 초과: 무작위 수") });
    later(REVEAL_MS * 0.6, () => applyResult(me, r));
    later(REVEAL_MS, () => { setReveal(null); setBusy(false); });
  };
  const clock = useTurnClock({ turnKey: g.plies + me, can: playable.length > 0, running: myTurn, onExpire });
  useTickSound(clock, myTurn);
  useEffect(() => { setNote(null); }, [g.plies]);
  // 한 기기로 둘이 — 수가 놓이면 화면을 다음 사람 쪽으로 돌린다(흐려지며 반의 반 바퀴 → 내용을 바꾸고 → 마저 반의 반 바퀴)
  useEffect(() => {
    if (!local || turn === me || reveal || g.outcome) return undefined;
    const a = setTimeout(() => setTurning(true), FLIP_WAIT_MS);
    const b = setTimeout(() => { setSel([]); setFresh(flips === 0 ? new Set(g.piles.b.hand.map((c) => c.id)) : new Set()); setFlips((n) => n + 1); }, FLIP_WAIT_MS + FLIP_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [local, turn, me, reveal, g.outcome]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!flips) return undefined; const id = setTimeout(() => setTurning(false), 30); return () => clearTimeout(id); }, [flips]);
  // 봇 차례
  useEffect(() => {
    if (local || turn !== BOT || g.outcome || busy) return undefined;
    const id = setTimeout(() => {
      const bb = g.piles.bans || {};
      const bt = dmBotTurn(g.fen, g.piles.b.hand, level, Math.random, { plies: g.plies, banned: dmBanFor({ fen: g.fen, piles: g.piles }, BOT), banUsed: !!(bb.w && bb.w.length) });
      const r = stepOf(BOT, bt.kind, bt.cards);
      setBusy(true);
      if (bt.kind === "ban") {
        const chars = bt.cards.filter((c) => c.ch !== DM_BAN).map((c) => c.ch);
        setReveal({ key: "b" + g.plies + "ban", by: "bot", cards: bt.cards, text: t("{0} 금지", chars.join(" ")), sub: t("내 다음 수") });
        timers.current.push(setTimeout(() => applyResult(BOT, r), REVEAL_MS * 0.6));
      } else if (bt.kind === "play") {
        setReveal({ key: "b" + g.plies, by: "bot", cards: bt.cards, text: bt.move.san });
        timers.current.push(setTimeout(() => applyResult(BOT, r), REVEAL_MS * 0.6));
      } else {
        setReveal({ key: "b" + g.plies + "s" + g.swapsThisTurn, by: "bot", cards: bt.cards, swap: true, text: t("교체 {0}장", bt.cards.length), sub: null });
        timers.current.push(setTimeout(() => applyResult(BOT, r), REVEAL_MS * 0.6));
      }
      timers.current.push(setTimeout(() => { setReveal(null); setBusy(false); }, REVEAL_MS));
    }, BOT_THINK_MS);
    return () => clearTimeout(id);
  }, [turn, g.fen, g.outcome, busy, g.swapsThisTurn, g.acts]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 결과는 한 번만 알린다(봇 전적 기록)
  const reportedRef = useRef(false);
  useEffect(() => {
    if (!g.outcome || reportedRef.current) return;
    reportedRef.current = true;
    if (onResult) onResult(g.outcome.winner === "w" ? "win" : g.outcome.winner === BOT ? "lose" : "draw");
  }, [g.outcome]);   // eslint-disable-line react-hooks/exhaustive-deps

  const boardRef = useRef(null);
  const fit = useTableFit();
  if (g.outcome && !reveal) {
    const o = g.outcome, res = local ? (o.winner ? "win" : "draw") : o.winner === "w" ? "win" : o.winner === BOT ? "lose" : "draw";
    const why = o.reason === "mate" ? t("체크메이트") : o.reason === "limit" ? t("{0}수 제한: 기물 점수 {1} 대 {2}", DM_PLY_LIMIT / 2, o.score.w, o.score.b) : o.reason === "stalemate" ? t("스테일메이트") : o.reason === "nomove" ? t("교체를 다 써도 둘 수 있는 수가 없음") : o.reason === "nomove_check" ? t("교체를 다 써도 체크를 막지 못함") : t("무승부 규칙");
    return <Result outcome={res} title={local && o.winner ? (o.winner === "w" ? t("백 승리") : t("흑 승리")) : undefined} scoreText={why} stats={[{ label: t("둔 수"), value: Math.ceil(g.plies / 2) }, { label: t("기호 보너스"), value: g.stats.bonus }, { label: t("교체"), value: g.stats.swaps }]}
      note={levelLabel ? t("봇 난이도: {0}", levelLabel) : null} onExit={onExit} onRematch={onRematch} />;
  }
  const inCheck = chess.inCheck();
  const kingSq = inCheck ? (chess.board().flat().find((p) => p && p.type === "k" && p.color === turn) || {}).square : null;
  const other = g.piles[foe], canPlay = !myTurn || playable.length > 0;
  const sideName = (c) => (c === "w" ? t("백") : t("흑"));
  const table = (
    <DmLayout fit={fit} log={g.log}
      opp={{ name: local ? sideName(foe) : t("봇") + (levelLabel ? " " + levelLabel : ""), color: foe, active: turn === foe && !g.outcome, count: other.hand.length, deck: other.deck.length }}
      me={{ name: local ? sideName(me) : t("나"), color: me, active: turn === me && !g.outcome, clock: turn === me ? clock : null }}
      info={{ phase, moveNo: Math.floor(g.plies / 2) + 1, warn: !!note || (inCheck && turn === me) || !canPlay,
        msg: note || (turn === me && !g.outcome ? dmTurnHint({ inCheck, swapsLeft: dmSwapsLeft(g.swapsThisTurn), canPlay, myBan, oppBan: bans[foe] }) : local ? "" : t("봇이 카드를 고르는 중")) }}
      banner={turn === me && !reveal && !g.outcome ? { key: "t" + g.plies, text: local ? t("{0} 차례", sideName(me)) : t("내 차례") } : null}
      board={<div ref={boardRef}><DmBoard sfx pieces={g.pieces} size={fit.board} flip={me === "b"} last={g.last} checkSq={kingSq} preview={previewOf(read, hint.done)} /><DmReveal reveal={reveal} cardW={fit.cardW} /></div>}
      hand={<DmHandArea hand={hand} sel={sel} setSel={setSel} myTurn={myTurn} cardW={fit.cardW} fresh={fresh} read={read} onPlay={playMine} onSwap={swapMine} swapsLeft={dmSwapsLeft(g.swapsThisTurn)}
        deckCount={g.piles[me].deck.length} discardCount={g.piles[me].discard.length} banned={turn === me ? myBan : null} hint={hint} flat={local} turned={me === "b"} boardRef={boardRef} />} />
  );
  if (!local) return table;
  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <motion.div data-dm-side={me} initial={false} animate={{ rotate: flips * 180 + (turning && turn !== me ? 90 : 0), opacity: turning ? 0 : 1, scale: turning ? 0.84 : 1 }} transition={{ duration: FLIP_MS / 1000, ease: "easeInOut" }}
        style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{table}</motion.div>
    </div>
  );
}

// (사용자 요청) 게임 단계 표시 — 오프닝(이론 카드), 미들게임(x·+ 카드부터), 엔드게임. 단계마다 색을 달리하고, 지금 단계에서 바뀌는 카드 규칙을 툴팁으로.
const DM_PHASE_STYLE = {
  opening: { c: "#E9C49B", bg: "rgba(213,164,125,.16)", bd: "rgba(213,164,125,.55)", label: () => t("오프닝"), tip: () => t("이론 카드를 쓸 수 있는 단계: x, + 카드는 아직 나오지 않음") },
  middlegame: { c: "#9FD0E6", bg: "rgba(110,170,200,.14)", bd: "rgba(110,170,200,.5)", label: () => t("미들게임"), tip: () => t("x, + 카드와 금지 카드가 나오는 단계: 이론 카드는 사라짐") },
  endgame: { c: "#E6A3A3", bg: "rgba(200,110,110,.14)", bd: "rgba(200,110,110,.5)", label: () => t("엔드게임"), tip: () => t("마지막 단계: 통과한 폰을 미는 카드, K 카드, 만능 카드가 잘 나옴") },
};
// (v0.8.7) 차례 안내 — 패스가 없어 교체 횟수·마지막 교체 경고를 알려 준다
function dmTurnHint({ inCheck, swapsLeft, canPlay, myBan, oppBan }) {
  if (myBan && myBan.length && canPlay && !inCheck) return t("상대가 {0} 금지: 이번 수의 기보에 쓸 수 없음", myBan.join(" "));
  if (oppBan && oppBan.length && canPlay && !inCheck) return t("{0} 금지를 걸었음: 이어서 수를 두세요", oppBan.join(" "));
  if (!canPlay && swapsLeft === 1) return inCheck ? t("마지막 교체: 그래도 체크를 막지 못하면 패배") : t("마지막 교체: 그래도 둘 수 있는 수가 없으면 무승부");
  if (!swapsLeft) return t("교체를 모두 씀: 손패로 수를 두세요");
  if (inCheck) return t("체크! 막는 수를 만들거나 교체하세요");
  if (!canPlay) return t("둘 수 있는 수 없음: 시간이 지나면 손패 자동 교체");
  return t("내 차례: 카드로 기보를 만들어 두세요");
}

// ═════════ 실시간 대전 ═════════
// (v0.8.7, 사용자 요청) 덱·손패는 서버만 안다(supabase-setup.sql deckmate_games). 이 화면은
//  · pvp_games 행(공개 기록 sans·시계·결과)을 실시간으로 받고, 바뀔 때마다 deckmate_view로 내 손패·장수만 다시 읽는다.
//  · 카드를 내거나 교체하면 서버(deckmateAction → api/pvp-finish.js dm_*)가 dmStep으로 검증해 반영한다. 화면은 낸 카드 연출만 먼저 보여 준다.
//  · 보드 기물은 새로 읽은 FEN과 맞춰 본다: 방금 공개 기록에 올라온 수를 적용해 맞으면 미끄러지게, 아니면(재접속 등) 그 FEN으로 다시 그린다.
const sigOf = (pieces) => pieces.map((p) => p.color + p.t + p.r + p.c).sort().join(",");
const PVP_REASON = {
  dm_nomove: () => t("교체를 다 써도 둘 수 있는 수가 없음"), dm_nomove_check: () => t("교체를 다 써도 체크를 막지 못함"),
  dm_mate: () => t("체크메이트"), dm_stalemate: () => t("스테일메이트"), dm_material: () => t("무승부 규칙"), dm_draw: () => t("무승부 규칙"),
  timeout: () => t("시간 초과"), deckmate_forfeit: () => t("대전 포기"),
};
export function DeckmatePvpGame({ game: initialGame, myUid, opp, onExit, onStatusChange, Result, ratingOf }) {
  const id = initialGame.id;
  const [game, setGame] = useState(initialGame);
  const [view, setView] = useState(null);
  const [pieces, setPieces] = useState(null);
  const [last, setLast] = useState(null);
  const [sel, setSel] = useState([]);
  const [fresh, setFresh] = useState(() => new Set());
  const [reveal, setReveal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [stats, setStats] = useState({ bonus: 0, swaps: 0 });
  const [now, setNow] = useState(Date.now());
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => { onStatusChange && onStatusChange(game.status); }, [game.status, onStatusChange]);

  useRealtimeTable("pvp_games", "id=eq." + id, useCallback((payload) => {
    if (payload && payload.new) setGame(payload.new);
    else if (!payload) sbSelect("pvp_games?id=eq." + id + "&select=*").then((rows) => { if (rows && rows[0]) setGame(rows[0]); }).catch(() => { });
  }, [id]), true, 4000);
  const viewSeq = useRef(-1);
  const loadView = useCallback(async () => {
    try { const v = await sbRpc("deckmate_view", { p_game_id: id }); if (v && v.seq >= viewSeq.current) { if (viewSeq.current < 0 && Array.isArray(v.hand)) setFresh(new Set(v.hand.map((c) => c.id))); viewSeq.current = v.seq; setView({ ...v, endAt: v.clock ? Date.now() + (v.clock.at + v.clock.ms - Number(v.now)) : null }); } } catch { }
  }, [id]);
  // 처음: 서버에 상태가 없으면 만들게 한 뒤(dm_sync) 읽는다. 상태가 늦게 생기면 몇 번 더 읽는다.
  useEffect(() => { deckmateAction("dm_sync", id).then(loadView); }, [id, loadView]);
  useEffect(() => { if (view) return undefined; const iv = setInterval(loadView, 1500); return () => clearInterval(iv); }, [view, loadView]);
  const sans = Array.isArray(game.sans) ? game.sans : [];
  useEffect(() => { loadView(); }, [sans.length, game.updated_at, loadView]);

  const myColor = view ? view.color : (myUid === game.white_uid ? "w" : "b");
  // 상대가 낸 카드·교체 연출 — 공개 기록에 새 칸이 생기면
  const seenRef = useRef(sans.length);
  useEffect(() => {
    if (sans.length <= seenRef.current) { seenRef.current = sans.length; return; }
    const e = sans[sans.length - 1];
    seenRef.current = sans.length;
    if (!e || (e.c === myColor && !e.auto)) return;   // 내 수는 낼 때 이미 보여 줬다 — 시간 초과로 서버가 대신 둔 수(auto)만
    if (e.k === "play") { setReveal({ key: "o" + sans.length, by: e.c === myColor ? "me" : "bot", cards: e.cards.map((ch, i) => ({ id: "o" + sans.length + "-" + i, ch })), text: e.san, sub: e.auto ? t("시간 초과: 무작위 수") : e.bonus ? t("+{0}장 보너스", e.bonus) : null }); fx("whoosh"); }
    else setReveal({ key: "o" + sans.length, by: "bot", cards: Array.from({ length: e.n || 1 }, (_, i) => ({ id: "o" + sans.length + "-" + i, ch: "?" })), swap: true, text: t("교체 {0}장", e.n || 1), sub: t("차례 넘김") });
    later(REVEAL_MS, () => setReveal(null));
  }, [sans.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 상대의 무료 교체(차례 그대로) — 상대 차례에 교체 횟수가 늘면 짧게 알린다
  const oppSwapRef = useRef(0);
  useEffect(() => {
    if (!view) return;
    const oppTurn = new Chess(view.fen).turn() !== view.color;
    if (oppTurn && view.swaps > oppSwapRef.current) { setMsg(t("상대가 카드를 교체함")); later(1600, () => setMsg(null)); }
    oppSwapRef.current = oppTurn ? view.swaps : 0;
  }, [view && view.seq]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 보드 기물 맞추기
  useEffect(() => {
    if (!view) return;
    const target = piecesOf(new Chess(view.fen));
    setPieces((cur) => {
      if (cur && sigOf(cur) === sigOf(target)) return cur;
      const e = [...sans].reverse().find((x) => x.k === "play");
      if (cur && e) { const moved = applyMove(cur, { ...e, color: e.c, flags: e.flags || "" }); if (sigOf(moved) === sigOf(target)) { setLast([e.from, e.to]); return moved; } }
      if (e) setLast([e.from, e.to]);
      return target;
    });
  }, [view && view.fen]);   // eslint-disable-line react-hooks/exhaustive-deps

  const finished = game.status !== "active";
  const chess = useMemo(() => new Chess(view ? view.fen : new Chess().fen()), [view && view.fen]);   // eslint-disable-line react-hooks/exhaustive-deps
  const turn = chess.turn();
  const hand = view ? view.hand || [] : [];
  const myTurn = !!view && turn === myColor && !finished && !busy;
  const oppColor = myColor === "w" ? "b" : "w", vBans = (view && view.bans) || {};
  const myBan = view ? dmBanFor({ fen: view.fen, piles: { bans: vBans } }, myColor) : null, banUsed = !!(vBans[oppColor] && vBans[oppColor].length);
  const readOf = (ids) => (view ? dmReadSel(chess, ids.map((cid) => (hand.find((c) => c.id === cid) || {}).ch).filter(Boolean), dmPhase(view.fen, sans.length), myBan, banUsed) : null);
  const read = readOf(sel);
  useEffect(() => { setSel((s) => s.filter((cid) => hand.some((c) => c.id === cid))); }, [view && view.seq]);   // eslint-disable-line react-hooks/exhaustive-deps
  const playable = useMemo(() => (myTurn ? dmPlayable(chess, hand, myBan) : []), [myTurn, chess, view && view.seq, (myBan || []).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hint = useDmHint({ playable, sel, setSel, myTurn });

  // (v0.8.9, 사용자 요청) 차례 시계 — 서버가 정한 { at, ms }(비공개 상태 piles.clock)를 서버 시각과의 차이로 옮겨 센다. 0이 되면 서버에 자동 진행(dm_timeout)을 청한다:
  //  내 차례면 바로, 상대 차례면 2초 뒤(상대가 화면을 닫았거나 연결이 끊겼을 때 대신). 시간이 정말 지났는지는 서버가 판정한다.
  useEffect(() => { if (finished) return undefined; const iv = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(iv); }, [finished]);
  const endAt = view && view.endAt, clock = endAt && !finished ? { left: Math.max(0, endAt - now), ms: view.clock.ms } : null;
  useTickSound(clock, myTurn);
  const askedAt = useRef(0);
  const expired = !!endAt && !finished && !busy && now > endAt + (turn === myColor ? 250 : 2000);
  useEffect(() => {
    if (!expired || now - askedAt.current < 3000) return;
    askedAt.current = now;
    const mine = turn === myColor;
    deckmateAction("dm_timeout", id).then((r) => {
      if (r.ok && r.body && r.body.game) {
        setGame(r.body.game);
        if (mine) { setSel([]); setFresh(new Set(r.body.drawn || [])); if (r.body.auto === "swap") { setMsg(t("시간 초과: 손패를 자동으로 교체함")); later(2600, () => setMsg(null)); } }
      }
      loadView();
    });
  }, [expired, now]);   // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (action, cards, revealSpec) => {
    setBusy(true); setSel([]); setMsg(null);
    if (revealSpec) { setReveal(revealSpec); fx("whoosh"); }
    const t0 = Date.now();
    const r = await deckmateAction(action, id, cards.map((c) => c.id));
    if (r.ok && r.body && r.body.game) {
      setGame(r.body.game); setFresh(new Set(r.body.drawn || []));
      if (action === "dm_play") setStats((s) => ({ ...s, bonus: s.bonus + (r.body.bonus || 0) })); else if (action === "dm_swap") setStats((s) => ({ ...s, swaps: s.swaps + 1 }));
    } else {
      setReveal(null);
      setMsg(r.status === 409 || r.status === 422 ? t("상태가 바뀜. 다시 확인") : t("연결 실패. 다시 시도"));
    }
    await loadView();
    later(Math.max(0, REVEAL_MS - (Date.now() - t0)), () => { setReveal(null); setBusy(false); });
  };
  const playMine = (ids) => {
    const rd = myTurn && ids.length ? readOf(ids) : null;
    if (!rd || !rd.ok) return false;
    const cards = ids.map((cid) => hand.find((c) => c.id === cid));
    if (rd.ban) act("dm_ban", cards, { key: "m" + sans.length + "ban", by: "me", cards, text: t("{0} 금지", rd.banned.join(" ")), sub: t("상대 다음 수") });
    else act("dm_play", cards, { key: "m" + sans.length, by: "me", cards, text: rd.move.san, sub: rd.bonus ? t("+{0}장 보너스", rd.bonus) : null });
    return true;
  };
  const swapMine = () => {
    const cards = sel.map((cid) => hand.find((c) => c.id === cid)).filter((c) => c && !dmIsSpecial(c.ch));
    if (!myTurn || !cards.length || !view || !dmSwapsLeft(view.swaps)) return;
    act("dm_swap", cards, null);
  };

  const boardRef = useRef(null);
  const fit = useTableFit();
  if (finished && !reveal) {
    const iWon = (game.status === "white_won" && myColor === "w") || (game.status === "black_won" && myColor === "b");
    const res = game.status === "draw" || game.status === "aborted" ? "draw" : iWon ? "win" : "lose";
    let why = (PVP_REASON[game.result_reason] || (() => (game.status === "aborted" ? t("대국 중단") : "")))();
    if (game.result_reason === "dm_limit" && view) { const c = new Chess(view.fen); why = t("{0}수 제한: 기물 점수 {1} 대 {2}", DM_PLY_LIMIT / 2, dmMaterial(c, "w"), dmMaterial(c, "b")); }
    if (game.result_reason === "deckmate_forfeit") why = iWon ? t("상대가 대전 포기") : t("대전 포기");
    return <Result outcome={res} scoreText={why} rating={ratingOf ? ratingOf(game) : null}
      stats={[{ label: t("둔 수"), value: Math.ceil(sans.filter((e) => e.k === "play").length / 2) }, { label: t("기호 보너스"), value: stats.bonus }, { label: t("교체"), value: stats.swaps }]}
      onExit={onExit} />;
  }
  const inCheck = chess.inCheck();
  const kingSq = inCheck ? (chess.board().flat().find((p) => p && p.type === "k" && p.color === turn) || {}).square : null;

  const canPlay = !myTurn || playable.length > 0, mineNow = turn === myColor && !finished && !!view;
  return (
    <DmLayout fit={fit} log={sans.map((e) => (e.k === "play" ? e.san : "…"))}
      opp={{ name: (opp && opp.name) || t("상대"), photo: opp && opp.photo, color: oppColor, active: !!view && !mineNow && !finished, clock: mineNow ? null : clock, count: view ? view.opp_hand : 8, deck: view ? view.opp_deck : "-" }}
      me={{ name: t("나"), color: myColor, active: mineNow, clock: mineNow ? clock : null }}
      info={{ phase: view ? dmPhase(view.fen, sans.length) : "opening", moveNo: Math.floor(sans.length / 2) + 1, warn: !!msg || (inCheck && mineNow) || !canPlay,
        msg: msg || (mineNow ? dmTurnHint({ inCheck, swapsLeft: dmSwapsLeft(view.swaps), canPlay, myBan, oppBan: vBans[oppColor] }) : view && !finished ? t("상대 차례") : "") }}
      banner={mineNow && !reveal ? { key: "t" + sans.length, text: t("내 차례") } : null}
      board={<div ref={boardRef}>
        {pieces ? <DmBoard sfx pieces={pieces} size={fit.board} flip={myColor === "b"} last={last} checkSq={kingSq} preview={previewOf(read, hint.done)} />
          : <div style={{ width: fit.board, height: fit.board, display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(250,242,226,.7)", fontWeight: 800, fontSize: 13 }}>{t("카드를 섞는 중…")}</div>}
        <DmReveal reveal={reveal} cardW={fit.cardW} /></div>}
      hand={<DmHandArea hand={hand} sel={sel} setSel={setSel} myTurn={myTurn} cardW={fit.cardW} fresh={fresh} read={read} onPlay={playMine} onSwap={swapMine} swapsLeft={view ? dmSwapsLeft(view.swaps) : 0}
        deckCount={view ? view.deck : null} discardCount={view ? view.discard : null} banned={turn === myColor ? myBan : null} hint={hint} boardRef={boardRef} />} />
  );
}

// play.jsx가 지연 로딩하는 진입점 — mode: "bot" | "local"(한 기기로 둘이, v0.8.9) | "pvp"(v0.8.7)
export default function DeckmateScreen({ mode, ...p }) {
  if (mode === "pvp") return <DeckmatePvpGame {...p} />;
  return <DeckmateBotGame {...p} local={mode === "local"} />;
}
