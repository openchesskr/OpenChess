// (v0.8.6, 사용자 요청) 데크메이트 게임 화면 — 플레이 탭 데크메이트 블록 → 로비(미니게임과 같은 형식, play.jsx DeckmateHub) → 이 화면.
//  규칙·봇·점수는 src/lib/deckmate.js. 화면은 카드게임(하스스톤·발라트로 같은 테이블 배치)을 벤치마킹했다:
//   · 위: 상대 손패(뒷면 부채꼴)·덱 수, 가운데: 체스판, 그 아래: 기보 슬롯(고른 카드가 순서대로 놓이고 수가 되는지 바로 보여 줌), 맨 아래: 내 손패 부채꼴 + 덱·버린 더미.
//   · 카드를 누르면 손패에서 솟아 슬롯으로 들어가고, 슬롯 카드를 누르면 돌아온다. 만든 수가 맞으면 보드에 출발·도착 칸이 초록으로 미리 보인다.
//   · 낸 카드는 보드 위로 날아가 금빛 기보로 한 번 번쩍인 뒤 수가 둬진다(상대 봇의 카드도 같은 연출로 앞면을 보여 준다).
//  카드 그림은 플레이 탭 블록 애니메이션과 같은 파셋 카드(components/deckmateAnim.jsx DeckCardFace·DeckCardBack).
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Chess } from "chess.js";
import { T, BOARD_SKINS, boardSquareBg } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { PieceGlyph, SkinContext } from "../components/pieces.jsx";
import { SITE_FONT } from "../components/engineLines.jsx";
import { DeckCardFace, DeckCardBack } from "../components/deckmateAnim.jsx";
import { RefreshCw, Play as PlayIcon, SkipForward, X } from "../components/ocIcons.jsx";
import { fx, buzz } from "../lib/minigameFx.js";
import PUZZLE_PATH from "../data/puzzlePath.json";
import {
  DM_HAND, DM_HAND_MAX, DM_SWAP_MAX, DM_PLY_LIMIT, DM_WILD, dmSwapPasses, dmCardKind, dmNewDeck, dmDraw, dmReadCombo, dmPassFen, dmOutcome, dmBotTurn, DM_BOT_LEVELS,
  dmMateInOneFrom, dmRushHand, dmRushScore, dmShuffle, DM_RUSH_MS, DM_RUSH_WRONG_MS,
} from "../lib/deckmate.js";

const ME = "w", BOT = "b";
const REVEAL_MS = 1050, BOT_THINK_MS = 650;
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
  form: () => t("기보 순서가 아님: 기물, 출발 칸, 도착 칸 순서"),
  none: () => t("그 기보로 둘 수 있는 수가 없음"),
  ambiguous: () => t("갈 수 있는 기물이 둘 이상: 출발 파일이나 랭크 카드를 더하세요"),
  x: () => t("x 카드는 잡는 수에만"),
  plus: () => t("+ 카드는 체크하는 수에만"),
  dup: () => t("같은 기호 카드는 한 장만"),
};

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
function DmBoard({ pieces, size, flip, last, preview, checkSq, mateSq }) {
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
      {mateSq && <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ position: "absolute", zIndex: 3, left: vc(sqRC(mateSq)[1]) * cell + cell * 0.55, top: vr(sqRC(mateSq)[0]) * cell - cell * 0.1, padding: "1px 6px", borderRadius: 6, background: T.blunder, color: "#fff", fontWeight: 900, fontSize: Math.max(11, cell * 0.3), fontFamily: SITE_FONT, boxShadow: "0 2px 6px rgba(0,0,0,.5)" }}>#</motion.span>}
    </div>
  );
}

// ── 카드 ──
function DmCard({ card, w, onClick, selected, disabled, back, fresh, layoutId, order }) {
  const st = back ? null : CARD_STYLE[dmCardKind(card.ch)];
  const label = back ? "" : card.ch === DM_WILD ? "?" : card.ch;
  return (
    <motion.button type="button" layoutId={layoutId} onClick={onClick} disabled={disabled || !onClick} aria-label={back ? t("카드 뒷면") : label} aria-pressed={onClick ? !!selected : undefined}
      initial={fresh ? { y: -60, opacity: 0, scale: 0.6 } : false} animate={{ y: 0, opacity: disabled ? 0.55 : 1, scale: 1 }}
      whileHover={onClick && !disabled ? { y: -6 } : undefined} transition={{ type: "spring", stiffness: 420, damping: 30 }}
      style={{ position: "relative", width: w, aspectRatio: "22 / 31", padding: 0, border: "none", background: "transparent", cursor: onClick && !disabled ? "pointer" : "default", flexShrink: 0, filter: selected ? "drop-shadow(0 0 7px rgba(232,196,106,.95))" : "drop-shadow(0 3px 4px rgba(20,12,6,.45))" }}>
      {back ? <DeckCardBack /> : <DeckCardFace label={label} tone={st.tone} ink={st.ink} accent={st.accent} front={card.ch === DM_WILD} />}
      {order != null && <span style={{ position: "absolute", top: -7, left: -5, minWidth: 16, height: 16, borderRadius: 8, background: T.ebony2, border: "1px solid " + T.brassHi, color: T.brassHi, fontSize: 10, fontWeight: 900, lineHeight: "14px", textAlign: "center" }}>{order}</span>}
    </motion.button>
  );
}
// 덱·버린 더미(카드 몇 장이 겹친 뭉치 + 장수)
function DmPile({ count, label, back, w }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, width: w + 10 }}>
      <div style={{ position: "relative", width: w, aspectRatio: "22 / 31", opacity: count ? 1 : 0.35 }}>
        {[2, 1, 0].map((i) => (
          <span key={i} style={{ position: "absolute", inset: 0, transform: "translate(" + i * 1.5 + "px," + -i * 1.5 + "px)" }}>
            {back ? <DeckCardBack /> : <DeckCardFace label="" tone="ivory" />}
          </span>
        ))}
      </div>
      <span style={{ fontSize: 10, fontWeight: 800, color: "rgba(250,242,226,.7)", whiteSpace: "nowrap" }}>{label} {count}</span>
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
                {reveal.swap ? <DeckCardBack /> : <DeckCardFace label={c.ch === DM_WILD ? "?" : c.ch} {...CARD_STYLE[dmCardKind(c.ch)]} front={c.ch === DM_WILD} />}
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
  const ref = useRef(null);
  const [box, setBox] = useState(init);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (w && h) setBox((p) => (Math.abs(p.w - w) > 1 || Math.abs(p.h - h) > 1 ? { w, h } : p)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box];
}
function useTableFit() {
  const [ref, box] = useBoxSize({ w: 360, h: 640 });
  const [slotRef, slot] = useBoxSize({ w: 320, h: 320 });
  const cardW = Math.round(Math.max(38, Math.min(62, (Math.min(box.w, 600) - 24) / 8.2, box.h * 0.075)));
  const board = Math.floor(Math.max(160, Math.min(slot.w, slot.h, 600) - 6));
  return { ref, slotRef, board, cardW };
}

// 기보 슬롯 + 손패 + 버튼 — 두 모드가 함께 쓴다
function DmHandArea({ hand, sel, setSel, myTurn, cardW, fresh, read, actions, deckCount, discardCount, comboHint }) {
  const selCards = sel.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const n = hand.length, spread = Math.min(cardW * 0.92, 520 / Math.max(1, n));
  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      {/* 기보 슬롯 */}
      <div style={{ width: "100%", maxWidth: 560, minHeight: cardW * 1.41 * 0.72 + 30, borderRadius: 12, padding: "6px 10px", boxSizing: "border-box", background: "rgba(20,12,6,.45)", border: "1px dashed " + (read && read.ok ? "rgba(140,210,110,.75)" : "rgba(232,196,106,.4)"), display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ display: "flex", gap: 4, minHeight: cardW * 1.41 * 0.72, alignItems: "center", flexShrink: 0 }}>
          {selCards.length === 0 && <span style={{ fontSize: 12, fontWeight: 700, color: "rgba(250,242,226,.55)" }}>{comboHint}</span>}
          {selCards.map((c, i) => <DmCard key={c.id} layoutId={"dm-" + c.id} card={c} w={cardW * 0.72} order={i + 1} selected onClick={myTurn ? () => toggle(c.id) : null} />)}
        </div>
        {selCards.length > 0 && (
          <div style={{ minWidth: 0, flex: 1, fontSize: 12, fontWeight: 800, lineHeight: 1.35, color: read && read.ok ? "#BFE6A8" : "#F2B8A8", wordBreak: "keep-all" }}>
            {read && read.ok ? <>{read.move.san}{read.bonus ? <span style={{ color: "#F8E2A0" }}> {t("+{0}장 보너스", read.bonus)}</span> : null}</> : read ? REASON[read.reason]() : null}
          </div>
        )}
      </div>
      {/* 손패 + 덱·버린 더미 */}
      <div style={{ width: "100%", maxWidth: 600, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 8 }}>
        {deckCount != null && <DmPile count={deckCount} label={t("덱")} back w={cardW * 0.62} />}
        <div style={{ position: "relative", flex: 1, minWidth: 0, height: cardW * 1.41 + 18, display: "flex", justifyContent: "center" }}>
          <div style={{ position: "relative", width: spread * (n - 1) + cardW, height: "100%" }}>
            {hand.map((c, i) => {
              const picked = sel.includes(c.id);
              const mid = (n - 1) / 2, rot = (i - mid) * 4, dy = Math.abs(i - mid) * Math.abs(i - mid) * 1.6;
              return (
                <div key={c.id} style={{ position: "absolute", left: i * spread, bottom: 0, transform: "translateY(" + dy + "px) rotate(" + rot + "deg)", transformOrigin: "50% 120%", zIndex: i, visibility: picked ? "hidden" : "visible" }}>
                  {!picked && <DmCard layoutId={"dm-" + c.id} card={c} w={cardW} fresh={fresh.has(c.id)} onClick={myTurn ? () => toggle(c.id) : null} disabled={!myTurn} />}
                </div>
              );
            })}
          </div>
        </div>
        {discardCount != null && <DmPile count={discardCount} label={t("버림")} w={cardW * 0.62} />}
      </div>
      <div style={{ display: "flex", gap: 8, width: "100%", maxWidth: 560 }}>{actions}</div>
    </div>
  );
}
function DmButton({ children, onClick, disabled, primary, Icon }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="press"
      style={{ flex: primary ? 1.6 : 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "11px 10px", borderRadius: 12, fontSize: 13.5, fontWeight: 900, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1,
        border: primary ? "1px solid " + T.brassHi : "1px solid rgba(232,196,106,.45)", color: primary ? "#241509" : T.brassHi,
        background: primary ? "linear-gradient(180deg,#E3C27A,#B48E3C)" : "rgba(255,246,222,.06)", boxShadow: primary && !disabled ? "0 8px 18px -10px rgba(232,196,106,.8)" : "none" }}>
      {Icon && <Icon size={15} />}{children}
    </button>
  );
}
// 테이블(어두운 펠트 판) — 카드게임 화면의 바탕
function DmTable({ children, tableRef }) {
  return (
    <div ref={tableRef} style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "10px 10px 12px", borderRadius: 18, overflow: "hidden",
      background: "radial-gradient(120% 80% at 50% 40%, #3A2414 0%, #24150B 60%, #160D06 100%)", boxShadow: "inset 0 0 0 1px rgba(232,196,106,.28), inset 0 1px 0 rgba(255,246,222,.06), 0 14px 30px -16px rgba(36,21,9,.8)", fontFamily: SITE_FONT, color: T.ivoryHi }}>
      {children}
    </div>
  );
}

// ═════════ 봇 대전 ═════════
export function DeckmateBotGame({ level: levelKey = "normal", levelLabel, onExit, onStatusChange, onRematch, onResult, Result }) {
  const level = DM_BOT_LEVELS.find((l) => l.key === levelKey) || DM_BOT_LEVELS[1];
  const init = useMemo(() => {
    const c = new Chess();
    return { fen: c.fen(), pieces: piecesOf(c), piles: { w: dmDraw({ hand: [], deck: dmNewDeck("w"), discard: [] }, DM_HAND), b: dmDraw({ hand: [], deck: dmNewDeck("b"), discard: [] }, DM_HAND) } };
  }, []);
  const [g, setG] = useState({ fen: init.fen, plies: 0, pieces: init.pieces, piles: init.piles, last: null, log: [], outcome: null, stats: { bonus: 0, swaps: 0 }, swapsThisTurn: 0 });
  const [sel, setSel] = useState([]);
  const [fresh, setFresh] = useState(() => new Set(init.piles.w.drawn));
  const [reveal, setReveal] = useState(null);
  const [busy, setBusy] = useState(false);
  const chess = useMemo(() => new Chess(g.fen), [g.fen]);
  const turn = chess.turn();
  const myTurn = turn === ME && !g.outcome && !busy;
  const hand = g.piles.w.hand;
  const selChars = sel.map((id) => (hand.find((c) => c.id === id) || {}).ch).filter(Boolean);
  const read = sel.length ? dmReadCombo(chess, selChars) : null;
  useEffect(() => { onStatusChange && onStatusChange(g.outcome ? "finished" : "active"); }, [g.outcome, onStatusChange]);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));

  // 한 차례 적용 — side가 cards로 move를 두거나(play) cards를 교체(swap)
  const applyTurn = useCallback((side, kind, cards, move) => {
    setG((prev) => {
      const P = prev.piles[side], ids = new Set(cards.map((c) => c.id));
      const rest = P.hand.filter((c) => !ids.has(c.id));
      const c = new Chess(prev.fen);
      let fen = prev.fen, plies = prev.plies, pieces = prev.pieces, last = prev.last, log = prev.log, bonus = 0, swapsThisTurn = 0;
      if (kind === "play") {
        const r = dmReadCombo(c, cards.map((x) => x.ch));
        if (!r.ok) return prev;
        c.move(r.move); fen = c.fen(); plies++; pieces = applyMove(pieces, r.move); last = [r.move.from, r.move.to]; log = [...log, r.move.san]; bonus = r.bonus;
      } else if (dmSwapPasses(c.inCheck(), prev.swapsThisTurn)) { fen = dmPassFen(prev.fen); plies++; log = [...log, "…"]; }
      else swapsThisTurn = prev.swapsThisTurn + 1;   // 첫 교체(또는 체크 중 교체) — 차례 그대로
      const keep = kind === "play" ? Math.min(DM_HAND_MAX, Math.max(DM_HAND, rest.length) + bonus) : P.hand.length;
      const np = dmDraw({ hand: rest, deck: P.deck, discard: [...P.discard, ...cards] }, keep);
      if (side === ME) setFresh(new Set(np.drawn));
      const outcome = dmOutcome(new Chess(fen), plies);
      const stats = side === ME ? { bonus: prev.stats.bonus + bonus, swaps: prev.stats.swaps + (kind === "swap" ? 1 : 0) } : prev.stats;
      return { ...prev, fen, plies, pieces, last, log, piles: { ...prev.piles, [side]: np }, outcome, stats, swapsThisTurn };
    });
  }, []);

  const playMine = () => {
    if (!myTurn || !read || !read.ok) return;
    const cards = sel.map((id) => hand.find((c) => c.id === id));
    setBusy(true); setSel([]);
    setReveal({ key: "m" + g.plies, by: "me", cards, text: read.move.san, sub: read.bonus ? t("+{0}장 보너스", read.bonus) : null });
    fx("whoosh");
    later(REVEAL_MS * 0.6, () => applyTurn(ME, "play", cards));
    later(REVEAL_MS, () => { setReveal(null); setBusy(false); });
  };
  const swapMine = () => {
    if (!myTurn || !sel.length || sel.length > DM_SWAP_MAX) return;
    const cards = sel.map((id) => hand.find((c) => c.id === id));
    setSel([]);
    applyTurn(ME, "swap", cards);
  };
  // 봇 차례
  useEffect(() => {
    if (turn !== BOT || g.outcome || busy) return undefined;
    const id = setTimeout(() => {
      const bt = dmBotTurn(g.fen, g.piles.b.hand, level);
      setBusy(true);
      if (bt.kind === "play") {
        setReveal({ key: "b" + g.plies, by: "bot", cards: bt.cards, text: bt.move.san });
        timers.current.push(setTimeout(() => applyTurn(BOT, "play", bt.cards), REVEAL_MS * 0.6));
      } else {
        setReveal({ key: "b" + g.plies + "s" + g.swapsThisTurn, by: "bot", cards: bt.cards, swap: true, text: t("교체 {0}장", bt.cards.length), sub: dmSwapPasses(new Chess(g.fen).inCheck(), g.swapsThisTurn) ? t("차례 넘김") : null });
        timers.current.push(setTimeout(() => applyTurn(BOT, "swap", bt.cards), REVEAL_MS * 0.6));
      }
      timers.current.push(setTimeout(() => { setReveal(null); setBusy(false); }, REVEAL_MS));
    }, BOT_THINK_MS);
    return () => clearTimeout(id);
  }, [turn, g.fen, g.outcome, busy, g.swapsThisTurn]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 결과는 한 번만 알린다(봇 전적 기록)
  const reportedRef = useRef(false);
  useEffect(() => {
    if (!g.outcome || reportedRef.current) return;
    reportedRef.current = true;
    if (onResult) onResult(g.outcome.winner === ME ? "win" : g.outcome.winner === BOT ? "lose" : "draw");
  }, [g.outcome]);   // eslint-disable-line react-hooks/exhaustive-deps

  const fit = useTableFit();
  if (g.outcome && !reveal) {
    const o = g.outcome, res = o.winner === ME ? "win" : o.winner === BOT ? "lose" : "draw";
    const why = o.reason === "mate" ? t("체크메이트") : o.reason === "limit" ? t("{0}수 제한: 기물 점수 {1} 대 {2}", DM_PLY_LIMIT / 2, o.score.w, o.score.b) : o.reason === "stalemate" ? t("스테일메이트") : t("무승부 규칙");
    return <Result outcome={res} scoreText={why} stats={[{ label: t("둔 수"), value: Math.ceil(g.plies / 2) }, { label: t("기호 보너스"), value: g.stats.bonus }, { label: t("교체"), value: g.stats.swaps }]}
      note={levelLabel ? t("봇 난이도: {0}", levelLabel) : null} onExit={onExit} onRematch={onRematch} />;
  }
  const inCheck = chess.inCheck();
  const kingSq = inCheck ? (chess.board().flat().find((p) => p && p.type === "k" && p.color === turn) || {}).square : null;
  const bot = g.piles.b;
  return (
    <DmTable tableRef={fit.ref}>
      {/* 상대(봇) 줄 */}
      <div style={{ width: "100%", maxWidth: 560, display: "flex", alignItems: "center", gap: 10, minHeight: 38 }}>
        <span style={{ fontSize: 12.5, fontWeight: 900, color: T.brassHi, whiteSpace: "nowrap" }}>{t("봇")}{levelLabel ? " " + levelLabel : ""}</span>
        <div style={{ position: "relative", flex: 1, height: 36 }}>
          {bot.hand.map((c, i) => <span key={c.id} style={{ position: "absolute", top: 0, left: "calc(50% + " + (i - (bot.hand.length - 1) / 2) * 15 + "px - 12px)", width: 25, transform: "rotate(" + (i - (bot.hand.length - 1) / 2) * 5 + "deg)" }}><DeckCardBack /></span>)}
        </div>
        <span style={{ fontSize: 11, fontWeight: 800, color: "rgba(250,242,226,.65)", whiteSpace: "nowrap" }}>{t("덱")} {bot.deck.length}</span>
        <span style={{ fontSize: 11, fontWeight: 900, padding: "3px 9px", borderRadius: 999, background: "rgba(232,196,106,.14)", border: "1px solid rgba(232,196,106,.4)", color: T.brassHi, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{t("{0}수", Math.floor(g.plies / 2) + 1)} / {DM_PLY_LIMIT / 2}</span>
      </div>
      {/* 보드 — 남는 높이를 다 차지하는 칸 가운데 */}
      <div ref={fit.slotRef} style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "relative" }}>
        <DmBoard pieces={g.pieces} size={fit.board} last={g.last} checkSq={kingSq} preview={read && read.ok ? { from: read.move.from, to: read.move.to, ok: true } : null} />
        <DmReveal reveal={reveal} cardW={fit.cardW * 0.8} />
        <AnimatePresence>{turn === BOT && !reveal && !g.outcome && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: "absolute", left: "50%", top: 10, transform: "translateX(-50%)", zIndex: 4, padding: "4px 12px", borderRadius: 999, background: "rgba(20,12,6,.8)", border: "1px solid rgba(232,196,106,.45)", fontSize: 12, fontWeight: 800, color: T.brassHi }}>{t("봇이 카드를 고르는 중")}</motion.div>
        )}</AnimatePresence>
      </div>
      </div>
      {/* 차례 안내 */}
      <div style={{ fontSize: 12, fontWeight: 800, color: inCheck && turn === ME ? "#F2B8A8" : "rgba(250,242,226,.75)", minHeight: 16 }}>
        {turn === ME && !g.outcome ? (inCheck ? t("체크! 막는 수를 만들거나 교체하세요(체크 중 교체는 차례가 넘어가지 않음)") : sel.length > DM_SWAP_MAX ? t("교체는 한 번에 {0}장까지", DM_SWAP_MAX) : t("내 차례: 카드로 기보를 만들어 두세요")) : ""}
      </div>
      <DmHandArea hand={hand} sel={sel} setSel={setSel} myTurn={myTurn} cardW={fit.cardW} fresh={fresh} read={read} deckCount={g.piles.w.deck.length} discardCount={g.piles.w.discard.length}
        comboHint={t("카드를 눌러 기보 만들기 (예: N f 3)")}
        actions={<>
          <DmButton Icon={RefreshCw} onClick={swapMine} disabled={!myTurn || !sel.length || sel.length > DM_SWAP_MAX}>{dmSwapPasses(inCheck, g.swapsThisTurn) ? t("교체하고 넘기기") : t("교체 (무료)")}</DmButton>
          <DmButton Icon={PlayIcon} primary onClick={playMine} disabled={!myTurn || !read || !read.ok}>{t("내기")}</DmButton>
        </>} />
    </DmTable>
  );
}

// ═════════ 혼자 플레이: 메이트 러시 ═════════
let _rushPool = null;
function rushPool() {
  if (_rushPool) return _rushPool;
  const out = [];
  for (const [, list] of PUZZLE_PATH) for (const [fen, uci] of list) { const q = dmMateInOneFrom(fen, uci); if (q) out.push(q.fen); }
  _rushPool = out;
  return out;
}
function rushProblem(fen) { const c = new Chess(fen); return { fen, pieces: piecesOf(c), flip: c.turn() === "b", hand: dmRushHand(fen) || [] }; }
export function DeckmateRushGame({ onExit, onStatusChange, onRematch, Result, loadBest, saveBest, bestLabel }) {
  const order = useMemo(() => dmShuffle(rushPool()), []);
  const [idx, setIdx] = useState(0);
  const [prob, setProb] = useState(() => rushProblem(order[0]));
  const [sel, setSel] = useState([]);
  const [score, setScore] = useState({ total: 0, mates: 0, streak: 0, bestStreak: 0, bonus: 0, wrong: 0 });
  const [deadline, setDeadline] = useState(() => Date.now() + DM_RUSH_MS);
  const [now, setNow] = useState(Date.now());
  const [solved, setSolved] = useState(null);
  const [shake, setShake] = useState(0);
  const [msg, setMsg] = useState(null);
  const [best, setBest] = useState(null);
  const over = now >= deadline;
  useEffect(() => { if (over) return undefined; const id = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(id); }, [over]);
  useEffect(() => { onStatusChange && onStatusChange(over ? "finished" : "active"); }, [over, onStatusChange]);
  const chess = useMemo(() => new Chess(prob.fen), [prob.fen]);
  const selChars = sel.map((id) => (prob.hand.find((c) => c.id === id) || {}).ch).filter(Boolean);
  const read = sel.length ? dmReadCombo(chess, selChars) : null;
  const next = (i) => { const j = (i + 1) % order.length; setIdx(j); setProb(rushProblem(order[j])); setSel([]); setSolved(null); setMsg(null); };
  const submit = () => {
    if (over || solved || !read || !read.ok) return;
    const c = new Chess(prob.fen); c.move(read.move);
    if (c.isCheckmate()) {
      const gain = dmRushScore(sel.length, read.bonus, score.streak);
      fx("correct");
      setScore((s) => ({ ...s, total: s.total + gain, mates: s.mates + 1, streak: s.streak + 1, bestStreak: Math.max(s.bestStreak, s.streak + 1), bonus: s.bonus + read.bonus }));
      setSolved({ san: read.move.san, gain, pieces: applyMove(prob.pieces, read.move), last: [read.move.from, read.move.to], to: read.move.to });
      setSel([]);
      setTimeout(() => next(idx), 900);
    } else {
      fx("wrong"); buzz(80);
      setShake((k) => k + 1); setMsg(t("{0}: 메이트가 아님, {1}초 감점", read.move.san, DM_RUSH_WRONG_MS / 1000));
      setDeadline((d) => d - DM_RUSH_WRONG_MS);
      setScore((s) => ({ ...s, streak: 0, wrong: s.wrong + 1 }));
    }
  };
  const skip = () => { if (over || solved) return; setScore((s) => ({ ...s, streak: 0 })); next(idx); };
  useEffect(() => {
    if (!over || best) return;
    const prev = loadBest ? loadBest() : null;
    const isNew = score.total > 0 && (prev == null || score.total > prev);
    if (isNew && saveBest) saveBest(score.total);
    setBest({ prev, isNew });
  }, [over, best]);   // eslint-disable-line react-hooks/exhaustive-deps

  const fit = useTableFit();
  if (over) {
    if (!best) return null;
    return <Result outcome={best.isNew ? "win" : "draw"} title={best.isNew ? t("신기록") : t("기록")} scoreText={t("{0}점", score.total)}
      stats={[{ label: t("메이트"), value: score.mates }, { label: t("최고 연속"), value: score.bestStreak }, { label: t("기호 보너스"), value: score.bonus }]}
      note={best.prev != null ? t("이전 최고 기록 {0}", bestLabel ? bestLabel(best.prev) : best.prev) : t("첫 기록")} onExit={onExit} onRematch={onRematch} />;
  }
  const left = Math.max(0, deadline - now), pct = left / DM_RUSH_MS;
  const mult = Math.min(3, 1 + 0.25 * score.streak);
  return (
    <DmTable tableRef={fit.ref}>
      {/* 점수·시간 줄 */}
      <div style={{ width: "100%", maxWidth: 560, display: "flex", alignItems: "center", gap: 10, minHeight: 38 }}>
        <span style={{ fontSize: 22, fontWeight: 900, color: "#F8E2A0", fontVariantNumeric: "tabular-nums", minWidth: 64 }}>{score.total}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ height: 8, borderRadius: 4, background: "rgba(0,0,0,.45)", overflow: "hidden" }}>
            <div style={{ width: (pct * 100).toFixed(2) + "%", height: "100%", borderRadius: 4, background: pct < 0.2 ? "linear-gradient(90deg,#B4442F,#E26B5A)" : "linear-gradient(90deg,#8A6C2F,#ECCB86)", transition: "width .1s linear" }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3, fontSize: 11, fontWeight: 800, color: "rgba(250,242,226,.7)" }}>
            <span>{t("메이트 {0}", score.mates)}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{(left / 1000).toFixed(1)}s</span>
          </div>
        </div>
        <span style={{ fontSize: 12, fontWeight: 900, padding: "3px 9px", borderRadius: 999, background: score.streak ? "rgba(232,196,106,.22)" : "rgba(255,246,222,.06)", border: "1px solid rgba(232,196,106,.45)", color: T.brassHi, whiteSpace: "nowrap" }}>×{mult.toFixed(2).replace(/0$/, "")}</span>
      </div>
      <div ref={fit.slotRef} style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.35 }} style={{ position: "relative" }}>
        <DmBoard pieces={solved ? solved.pieces : prob.pieces} size={fit.board} flip={prob.flip} last={solved ? solved.last : null} mateSq={solved ? solved.to : null}
          preview={!solved && read && read.ok ? { from: read.move.from, to: read.move.to, ok: true } : null} />
        <AnimatePresence>{solved && (
          <motion.div key={"s" + idx} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            style={{ position: "absolute", left: "50%", bottom: 12, transform: "translateX(-50%)", zIndex: 4, padding: "5px 14px", borderRadius: 999, background: "rgba(20,12,6,.85)", border: "1px solid rgba(232,196,106,.6)", fontSize: 14, fontWeight: 900, color: "#F8E2A0", whiteSpace: "nowrap" }}>
            {solved.san} +{solved.gain}
          </motion.div>
        )}</AnimatePresence>
      </motion.div>
      </div>
      <div style={{ fontSize: 12, fontWeight: 800, color: msg ? "#F2B8A8" : "rgba(250,242,226,.75)", minHeight: 16, textAlign: "center" }}>
        {msg || (prob.flip ? t("흑 차례: 한 수 메이트를 카드로 만드세요") : t("백 차례: 한 수 메이트를 카드로 만드세요"))}
      </div>
      <DmHandArea hand={prob.hand} sel={sel} setSel={(f) => { setMsg(null); setSel(f); }} myTurn={!solved} cardW={fit.cardW} fresh={new Set()} read={read} deckCount={null} discardCount={null}
        comboHint={t("카드를 눌러 메이트 수 만들기")}
        actions={<>
          <DmButton Icon={SkipForward} onClick={skip} disabled={!!solved}>{t("건너뛰기")}</DmButton>
          <DmButton Icon={X} onClick={() => setSel([])} disabled={!sel.length || !!solved}>{t("비우기")}</DmButton>
          <DmButton Icon={PlayIcon} primary onClick={submit} disabled={!!solved || !read || !read.ok}>{t("내기")}</DmButton>
        </>} />
    </DmTable>
  );
}
// play.jsx가 지연 로딩하는 진입점 — mode: "bot" | "rush"
export default function DeckmateScreen({ mode, ...p }) {
  return mode === "rush" ? <DeckmateRushGame {...p} /> : <DeckmateBotGame {...p} />;
}
