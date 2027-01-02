// (v0.8.6, 사용자 요청) 데크메이트 게임 화면 — 플레이 탭 데크메이트 블록 → 로비(미니게임과 같은 형식, play.jsx DeckmateHub) → 이 화면.
//  규칙·봇·점수는 src/lib/deckmate.js, 카드 그림은 components/deckmateAnim.jsx(플레이 탭·소개와 공용)와 deckmateCards.jsx(이 화면 전용).
//  DmLayout 하나를 세 모드(봇·한 기기로 둘이·실시간 대전)가 함께 쓴다. 휴대폰: 위에서부터 상대 명패·체스판·상황판·카드 칸·배치대·버튼. 넓은 화면: 왼쪽 체스판, 오른쪽 조작판.
//  (v0.9.0, 사용자 요청)
//   · 배치대(DmRack)는 9칸 × 2단. 칸마다 카드 한 장이고 끌어서 자리를 자유롭게 바꾼다(상대 차례에도). (v0.9.7) 상대 차례에도 카드를 칸에 미리 올려놓고, 교체해도 칸의 카드는 그대로다. 우하단 세 자리는 더 어두운 특수 카드 자리로 고정.
//   · 카드는 눌러서도, 끌어서도 낸다: 카드 칸에 놓으면 그 자리에 들어가고, 체스판에 놓으면 완성된 수를 바로 둔다(useCardDrag).
//   · 교체는 교체 버튼을 먼저 누르고(버튼이 완료로 바뀜) 바꿀 카드를 누른다. 상대 차례에도 된다. (v0.9.1) 한 턴에 기회 3번, 기회마다 5장까지 — 완료를 누르거나 5장을 채우면 그 기회가 끝난다.
//   · 금지·잠금·시간 역행 카드의 연출은 DmReveal·DmRewind. 대국이 끝나면 일반 대국과 같은 결과 카드(Result, play.jsx)와 리뷰.
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Chess } from "chess.js";
import { T, BOARD_SKINS, boardSquareBg } from "../lib/theme.js";
import { t, WORD_BREAK } from "../lib/i18n.js";
import { PieceGlyph, SkinContext } from "../components/pieces.jsx";
import { SITE_FONT } from "../components/engineLines.jsx";
import { DeckCardFace, DeckCardBack, DeckCardSlot, DeckSpecialFace } from "../components/deckmateAnim.jsx";
import { DeckSepFace, DeckJokerFace, DeckBookFace, DeckAttackFace, BanMark, LockMark, RewindClock, ClockHands, HAND_SHARDS } from "../components/deckmateCards.jsx";
import { EMOJI_CODES, EmojiPicker, EmojiButton } from "../components/emojiPicker.jsx";
import { FacetPieceAt } from "../components/pieceIcons.jsx";
import { facetRamp } from "../components/facetIcons.jsx";
import { RefreshCw, Play as PlayIcon, Lightbulb, Check } from "../components/ocIcons.jsx";
import { fx, fxSeq, buzz } from "../lib/minigameFx.js";
import { EngineContext, useRealtimeTable } from "./common.jsx";
import { createDmEngine } from "../lib/deckmateEngine.js";
import { sbRpc, sbSelect, deckmateAction } from "../lib/supabaseClient.js";
import {
  DM_PLY_LIMIT, DM_BAN, DM_LOCK, DM_REWIND, DM_SEP, DM_WILD, DM_SPECIAL_SLOTS, DM_BAN_TURNS, dmAttackWait, dmBanFor, dmReadAttack, dmBookSan, dmSwapInfo, DM_SWAP_ROUNDS, DM_SWAP_CARDS, dmPhase, dmPlayable, dmCardKind, dmSlotKind, dmClass, dmCanSwap, dmReadCombo, dmReadyFor, dmBotTurn, DM_BOT_LEVELS, dmInitState, dmStep, dmMaterial, dmIsSpecial, dmCardText, dmTimeout, dmTurnMs, DM_STUCK_MS,
} from "../lib/deckmate.js";

const BOT = "b";   // 봇 대전에서 나는 늘 백
const REVEAL_MS = 1050, BOT_THINK_MS = 650;
const FLIP_WAIT_MS = 420, FLIP_MS = 260;   // 한 기기로 둘이: 수가 놓인 뒤 잠깐 쉬고, 반 바퀴(두 번에 나눠) 돌린다
const HINT_STEP_MS = 170;   // 가능한 수 보기: 카드가 한 장씩 칸으로 들어오는 간격
// 시간 역행 연출의 순서(ms) — 카드 공개 → 어두운 막과 거꾸로 도는 시계 → 기물이 되돌아감 → 낸 카드가 되돌아감 → 시곗바늘이 깨지며 새 카드로 → 끝
const RW = { clock: 700, piece: 1150, cards: 2100, shatter: 2800, end: 3700 };
const REASON = {
  empty: () => t("카드를 골라 기보를 만드세요"),
  form: () => t("기보 순서가 아님: 기물, 열, 행 순서"),
  none: () => t("그 기보로 둘 수 있는 수가 없음"),
  none_pawn: () => t("그 칸으로 갈 수 있는 폰이 없음: 다른 기물은 기물 카드와 함께"),
  ambiguous: () => t("갈 수 있는 기물이 둘 이상: 구분 카드를 더하세요"),
  pawn_file: (r) => t("폰이 잡는 수: 출발 열 카드({0})를 더하세요", r.files.join(", ")),
  sep_use: () => t("구분 카드는 같은 칸으로 갈 기물이 둘 이상일 때만"),
  pick: () => t("둘 수를 고르세요"),
  x: () => t("x 카드는 잡는 수에만"),
  plus: () => t("+ 카드는 체크하는 수에만"),
  dup: () => t("같은 결합 카드는 한 장만"),
  book: () => t("오프닝 카드는 혼자 내기: x, + 카드만 함께"),
  book_gone: () => t("지금 둘 수 없는 이론 수: 다음 차례에 새 수로 바뀜"),
  banned: () => t("상대가 금지한 카드"),
  attack: () => t("공격 카드는 기보에 쓰지 않음"),
  attack_alone: () => t("잠금 카드와 시간 역행 카드는 혼자 내기"),
  attack_wait: (r) => t("공격 카드는 3턴에 한 번: {0}턴 뒤 사용 가능", r.wait),
  ban_count: () => t("금지할 카드 1장을 더하세요"),
  ban_kind: () => t("금지할 수 있는 카드: 일반 카드와 결합 카드"),
  rewind_none: () => t("되돌릴 상대 수가 없음"),
  castle: () => t("캐슬링 카드는 혼자 내기: + 카드만 함께"),
  castle_card: () => t("캐슬링은 캐슬링 카드로"),
  promo_card: () => t("프로모션은 프로모션 카드로"),
  promo_piece: () => t("프로모션 카드와 함께 Q, R, B, N 카드 1장"),
  special_gone: () => t("지금 쓸 수 없는 특수 카드"),
};
// 고른 카드 읽기 — 공격 카드가 있으면 공격, 아니면 기보. ctx: dmReadAttack의 ctx + pick(여러 수로 읽힐 때 고른 SAN), moves(상대 차례에 미리 읽을 때의 합법 수)
function dmReadSel(chess, chars, ctx) {
  if (!chars.length) return null;
  return chars.some((c) => dmClass(c) === "attack") ? dmReadAttack(chars, ctx) : dmReadCombo(chess, chars, ctx.banned, ctx.moves || null, ctx.pick);
}
// 공격 카드 연출·안내 문구
const attackText = (r) => (r.attack === "ban" ? t("{0} 금지", bareText(r.banned)) : r.attack === "lock" ? t("교체 잠금") : t("시간 역행"));
const attackSub = (r, mine) => (r.attack === "ban" ? (mine ? t("상대 {0}턴", DM_BAN_TURNS) : t("내 {0}턴", DM_BAN_TURNS)) : r.attack === "lock" ? (mine ? t("상대 다음 턴까지") : t("내 다음 턴까지")) : null);
const bareText = (ch) => (ch === DM_SEP ? t("구분") : ch === DM_WILD ? t("조커") : ch);

// 보드 미리보기 — 수로 읽혔을 때만. ghost: 흐린 기물이 수를 미리 둬 보인다. (BUG-299) 공격 카드 조합은 ok여도 수(move)가 없다
const previewOf = (read, ghost) => (read && read.ok && read.move ? { from: read.move.from, to: read.move.to, ok: true, ghost, castle: /[kq]/.exec(read.move.flags) } : null);

function sqRC(sq) { return [8 - +sq[1], sq.charCodeAt(0) - 97]; }
function piecesOf(chess) {
  const out = [];
  chess.board().forEach((row, r) => row.forEach((p, c) => { if (p) out.push({ id: p.color + p.type + r + c, t: p.type.toUpperCase(), color: p.color, r, c }); }));
  return out;
}
/** 기물 목록을 포지션 fen에 맞춘다 — 같은 기물의 id를 이어 써서 수를 두거나(캐슬링·앙파상·승진 포함) 되돌려도(시간 역행) 미끄러지는 애니메이션이 된다 */
let pieceSeq = 0;
function retarget(cur, fen) {
  let left = piecesOf(new Chess(fen));
  if (!cur) return left;
  const out = [], pool = [];
  const take = (p, test) => { const i = left.findIndex(test); if (i < 0) return false; out.push({ ...left[i], id: p.id }); left = left.filter((_, j) => j !== i); return true; };
  for (const p of cur) if (!take(p, (x) => x.color === p.color && x.t === p.t && x.r === p.r && x.c === p.c)) pool.push(p);
  const rest = pool.filter((p) => !take(p, (x) => x.color === p.color && x.t === p.t));
  rest.forEach((p) => take(p, (x) => x.color === p.color && (x.t === "P" || p.t === "P")));   // 승진(과 그 되돌리기)
  return [...out, ...left.map((x) => ({ ...x, id: x.id + "#" + ++pieceSeq }))].sort((a, b) => (a.id < b.id ? -1 : 1));   // 순서가 바뀌면 전환이 끊긴다
}

// ── 보드 ──
// slow: 시간 역행으로 되돌아갈 때는 기물이 천천히 미끄러진다
function DmBoard({ pieces, size, flip, last, preview, checkSq, sfx, slow }) {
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
        {Array.from({ length: 64 }, (_, i) => { const r = i >> 3, c = i & 7, rr = flip ? 7 - r : r, cc = flip ? 7 - c : c; const coord = sk.image ? "rgba(255,255,255,.9)" : (rr + cc) % 2 === 0 ? sk.dark : sk.light; return <span key={i} style={{ ...boardSquareBg(sk, (rr + cc) % 2 === 0, rr, cc), position: "relative" }}>
          {c === 0 && <span aria-hidden="true" data-dm-coord="" style={{ position: "absolute", top: 1, left: 2, lineHeight: 1.1, fontSize: Math.max(9, cell * 0.15), fontWeight: 800, color: coord, textShadow: sk.image ? "0 1px 2px rgba(0,0,0,.65)" : "none" }}>{8 - rr}</span>}
          {r === 7 && <span aria-hidden="true" data-dm-coord="" style={{ position: "absolute", bottom: 0, right: 2, lineHeight: 1.1, fontSize: Math.max(9, cell * 0.15), fontWeight: 800, color: coord, textShadow: sk.image ? "0 1px 2px rgba(0,0,0,.65)" : "none" }}>{"abcdefgh"[cc]}</span>}
        </span>; })}
      </div>
      {last && [tint(last[0], "rgba(236,203,134,.45)"), tint(last[1], "rgba(236,203,134,.55)")]}
      {preview && [tint(preview.from, preview.ok ? "rgba(110,190,90,.45)" : "rgba(220,90,70,.35)"), tint(preview.to, preview.ok ? "rgba(110,190,90,.65)" : "rgba(220,90,70,.5)")]}
      {checkSq && <span style={{ position: "absolute", left: vc(sqRC(checkSq)[1]) * cell, top: vr(sqRC(checkSq)[0]) * cell, width: cell, height: cell, background: "radial-gradient(circle, rgba(220,60,40,.85) 0%, rgba(220,60,40,.35) 55%, rgba(220,60,40,0) 80%)", pointerEvents: "none" }} />}
      {pieces.map((p) => (
        <div key={p.id} style={{ position: "absolute", left: 0, top: 0, width: cell, height: cell, transform: "translate(" + vc(p.c) * cell + "px," + vr(p.r) * cell + "px)", transition: "transform " + (slow ? 850 : 380) + "ms cubic-bezier(.4,.1,.3,1)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1 }}>
          <PieceGlyph type={p.t} color={p.color} size={cell * 0.82} pieceSkin={skCtx.pieceSkin} />
        </div>
      ))}
      {/* (v0.9.7, 사용자 요청) 칸의 카드가 둘 수 있는 수가 되면(상대 차례에 미리 올려놓은 것도) 그 기물의 흐린 모습이 출발 칸에서 도착 칸으로 미끄러지기를 되풀이한다. 캐슬링은 룩도 함께 */}
      {preview && preview.ghost && [[preview.from, preview.to], ...(preview.castle ? [preview.castle[0] === "k" ? ["h" + preview.from[1], "f" + preview.from[1]] : ["a" + preview.from[1], "d" + preview.from[1]]] : [])].map(([from, to]) => {
        const [fr, fc] = sqRC(from), [tr, tc] = sqRC(to), p = pieces.find((x) => x.r === fr && x.c === fc);
        if (!p) return null;
        const x0 = vc(fc) * cell, y0 = vr(fr) * cell, x1 = vc(tc) * cell, y1 = vr(tr) * cell;
        return <motion.div key={"g" + from + to} data-dm-ghost={from + to} initial={{ x: x0, y: y0, opacity: 0 }} animate={{ x: [x0, x0, x1, x1], y: [y0, y0, y1, y1], opacity: [0, 0.75, 0.75, 0] }} transition={{ duration: 1.5, times: [0, 0.15, 0.7, 1], repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, width: cell, height: cell, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2, pointerEvents: "none" }}><PieceGlyph type={p.t} color={p.color} size={cell * 0.82} pieceSkin={skCtx.pieceSkin} /></motion.div>;
      })}
    </div>
  );
}

// ── 카드 ──
// 카드 앞면 — 종류에 맞는 그림
function DmFace({ ch }) {
  const k = dmCardKind(ch);
  if (k === "book") return <DeckBookFace san={dmBookSan(ch)} />;
  if (dmClass(ch) === "attack") return <DeckAttackFace kind={k} />;
  if (k === "sep") return <DeckSepFace />;
  if (k === "wild") return <DeckJokerFace />;
  if (k === "promo" || k === "castle") return <DeckSpecialFace kind={k} label={dmCardText(ch)} />;
  return <DeckCardFace label={ch} />;
}
function cardLabel(ch) {
  const k = dmCardKind(ch);
  return k === "book" ? (dmBookSan(ch) ? t("오프닝 카드 {0}", dmBookSan(ch)) : t("오프닝 카드")) : k === "ban" ? t("금지 카드") : k === "lock" ? t("잠금 카드") : k === "rewind" ? t("시간 역행 카드") : k === "sep" ? t("구분 카드") : k === "wild" ? t("조커 카드")
    : k === "promo" ? t("프로모션 카드 {0}", dmCardText(ch)) : k === "castle" ? t("캐슬링 카드 {0}", ch) : ch;
}
// deal: { i } — i번째로 들어오는 새 카드. rise: 아래에서 솟아 들어오는 카드(한 기기로 둘이 — 화면이 거꾸로 돌면 layoutId 이동이 반대로 날아가 쓰지 않는다)
// ban: 상대가 금지한 카드(남은 턴), rest: 공격 카드를 다시 쓸 때까지 남은 턴, swap: 교체 모드에서 고를 수 있음, waiting: 바꾸는 중(뒷면으로 뒤집힘)
function DmCard({ card, w, onClick, selected, muted, deal, rise, layoutId, order, ban, rest, swap, waiting }) {
  return (
    <motion.button type="button" layoutId={layoutId} onClick={onClick || undefined} aria-label={cardLabel(card.ch) + (ban ? ", " + t("금지됨") : "") + (rest ? ", " + t("{0}턴 뒤 사용 가능", rest) : "")} title={cardLabel(card.ch)} aria-disabled={!onClick || undefined} aria-pressed={onClick && !swap ? !!selected : undefined}
      initial={deal ? { y: -w * 0.5, rotateY: 90, opacity: 0, scale: 0.8 } : rise ? { x: 0, y: w * 1.3, rotate: 10, opacity: 0, scale: 1.15 } : false}
      animate={{ x: 0, y: 0, rotate: swap && !waiting ? [0, -1.6, 1.6, 0] : 0, rotateY: 0, opacity: muted ? 0.72 : 1, scale: 1 }}
      whileHover={onClick ? { y: -5 } : undefined} whileTap={onClick ? { scale: 0.95 } : undefined}
      transition={{ type: "spring", stiffness: 620, damping: 34, delay: deal ? deal.i * 0.03 : 0, opacity: { duration: 0.12, delay: deal ? deal.i * 0.03 : 0 }, rotate: swap && !waiting ? { duration: 0.55, repeat: Infinity } : { duration: 0.15 } }}
      style={{ position: "relative", display: "block", width: w, aspectRatio: "22 / 31", padding: 0, border: "none", background: "transparent", cursor: onClick ? (swap ? "pointer" : "grab") : "grab", flexShrink: 0, touchAction: "none",
        filter: selected ? "drop-shadow(0 0 7px rgba(232,196,106,.95))" : "drop-shadow(0 2px 2px rgba(20,12,6,.5))" }}>
      {waiting ? <motion.span initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={{ duration: 0.12 }} style={{ display: "block", width: "100%", height: "100%" }}><DeckCardBack /></motion.span> : <DmFace ch={card.ch} />}
      {ban > 0 && !waiting && <span data-dm-banned="" aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: w * 0.12, background: "rgba(60,10,8,.42)" }}>
        <span style={{ width: "84%" }}><BanMark /></span>
        <span style={{ position: "absolute", right: -2, bottom: -2, minWidth: 14, height: 14, borderRadius: 4, background: "#8E1F18", color: "#fff", fontSize: 10, fontWeight: 900, lineHeight: "14px", textAlign: "center" }}>{ban}</span>
      </span>}
      {rest > 0 && !waiting && <span data-dm-rest={rest} aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: w * 0.12, background: "rgba(16,8,3,.66)", color: "#F8E2A0", fontSize: w * 0.46, fontWeight: 900, lineHeight: 1, textShadow: "0 1px 2px #000" }}>{rest}</span>}
      {order != null && <span style={{ position: "absolute", top: -6, left: -4, minWidth: 16, height: 16, borderRadius: 5, background: T.ebony2, border: "1px solid " + T.brassHi, color: T.brassHi, fontSize: 10, fontWeight: 900, lineHeight: "14px", textAlign: "center" }}>{order}</span>}
    </motion.button>
  );
}
// 낸 카드가 보드 위에서 금빛 기보로 번쩍이는 연출. attack: 공격 카드 — 종류마다 빛 색이 다르다
const ATTACK_GLOW = { ban: "214,60,46", lock: "86,146,214", rewind: "150,100,220" };
function DmReveal({ reveal, cardW }) {
  const glow = reveal && reveal.attack ? ATTACK_GLOW[reveal.attack] : null;
  return (
    <AnimatePresence>
      {reveal && !reveal.rewinding && (
        <motion.div key={reveal.key} data-dm-reveal={reveal.attack || "play"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}
          style={{ position: "absolute", inset: 0, zIndex: 5, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, background: glow ? "radial-gradient(62% 56% at 50% 50%, rgba(" + glow + ",.5), rgba(20,8,6,.62) 60%, rgba(20,12,6,.2))" : "radial-gradient(60% 50% at 50% 50%, rgba(20,12,6,.72), rgba(20,12,6,.25) 70%, rgba(20,12,6,0))", pointerEvents: "none" }}>
          <div style={{ display: "flex", gap: 6 }}>
            {reveal.cards.map((c, i) => (
              <motion.span key={c.id} initial={{ y: reveal.by === "bot" ? -90 : 90, rotate: (i - reveal.cards.length / 2) * 8, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1, scale: glow ? [1, 1.18, 1.08] : 1 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 300, damping: 24, scale: { duration: 0.45, delay: 0.2 } }}
                style={{ width: cardW * (glow ? 1.25 : 1), display: "inline-flex", filter: glow ? "drop-shadow(0 0 14px rgb(" + glow + "))" : "none" }}>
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
/* (v0.9.0, 사용자 요청) 시간 역행 연출 — 어두운 막 위에서 큰 시계의 바늘이 거꾸로 돌고, 그동안 기물이 되돌아간다. 이어서 되돌려진 쪽이 냈던 카드 조합이 가운데에서 그 사람 쪽으로 거꾸로 물러나고,
   카드 위에 시곗바늘이 나타났다가 깨지며 다른 카드로 바뀐다(내 카드면 새 앞면, 상대 카드면 뒷면). rew: { stage: "clock"|"cards"|"shatter", side: 카드 주인이 "me"|"bot", chars, next(새 글자들), san } */
const REWIND_CSS = "@keyframes dmHandBack{to{transform:rotate(-360deg)}}.dm-hand-m{animation:dmHandBack .55s linear infinite}.dm-hand-h{animation:dmHandBack 2.4s linear infinite}";
function DmRewind({ rew, cardW, board }) {
  const cards = rew && rew.stage !== "clock", broken = rew && rew.stage === "shatter", dir = rew && rew.side === "me" ? 1 : -1;
  return (
    <AnimatePresence>
      {rew && (
        <motion.div key="rw" data-dm-rewind={rew.stage} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} role="status" aria-label={t("시간 역행")}
          style={{ position: "absolute", inset: 0, zIndex: 6, borderRadius: 6, background: "radial-gradient(circle, rgba(46,24,74,.5), rgba(10,5,14,.76))", pointerEvents: "none", overflow: "hidden" }}>
          <style>{REWIND_CSS}</style>
          <motion.span initial={{ scale: 0.4, opacity: 0, rotate: 90 }} animate={{ scale: cards ? 0.8 : 1, opacity: cards ? 0.3 : 0.95, rotate: 0 }} transition={{ duration: 0.45 }} style={{ position: "absolute", left: "20%", top: "20%", width: "60%", height: "60%" }}><RewindClock spin /></motion.span>
          {cards && (
            <motion.div initial={{ y: 0 }} animate={{ y: dir * board * 0.33 }} transition={{ duration: 0.6, ease: [0.5, 0, 0.3, 1] }} style={{ position: "absolute", left: 0, right: 0, top: "50%", marginTop: -cardW * 0.72, display: "flex", justifyContent: "center", gap: 6 }}>
              {rew.chars.map((ch, i) => (
                <motion.span key={i} initial={{ scale: 1.15, rotate: 0 }} animate={{ scale: 1, rotate: (i - (rew.chars.length - 1) / 2) * 5 }} transition={{ duration: 0.6 }} style={{ position: "relative", width: cardW, display: "block" }}>
                  <motion.span key={broken ? "n" : "o"} initial={broken ? { rotateY: 90 } : false} animate={{ rotateY: 0 }} transition={{ duration: 0.22, delay: broken ? 0.22 : 0 }} style={{ display: "block" }}>{!broken ? <DmFace ch={ch} /> : rew.next && rew.next[i] ? <DmFace ch={rew.next[i]} /> : <DeckCardBack />}</motion.span>
                  <svg viewBox="-12 -12 24 24" aria-hidden="true" style={{ position: "absolute", left: "-25%", top: "6%", width: "150%", overflow: "visible" }}>
                    {!broken ? <motion.g initial={{ opacity: 0, rotate: 200 }} animate={{ opacity: 1, rotate: -160 }} transition={{ duration: 0.65, delay: 0.05 }}><ClockHands hour={110} /></motion.g>
                      : HAND_SHARDS.map(([d, fill, dx, dy, rot], k) => <motion.path key={k} d={d} fill={fill} initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }} animate={{ x: dx, y: dy, rotate: rot, opacity: 0 }} transition={{ duration: 0.7, ease: "easeOut" }} />)}
                  </svg>
                </motion.span>
              ))}
            </motion.div>
          )}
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
function useDmHint({ playable, sel, setSel, setPick, myTurn }) {
  const [ids, setIds] = useState(null);
  const lastRef = useRef(""), timers = useRef([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const stop = useCallback(() => { clear(); setIds(null); }, []);
  useEffect(() => clear, []);
  useEffect(() => { if (!myTurn) stop(); }, [myTurn, stop]);
  const show = () => {
    if (!myTurn || !playable.length) return;
    const byMove = new Map(); for (const p of playable) { const k = p.move.san; byMove.set(k, [...(byMove.get(k) || []), p]); }   // 같은 수를 오프닝 카드로도 글자 카드로도 만들 수 있으면 둘 중 하나
    let moves = [...byMove.keys()]; if (moves.length > 1) moves = moves.filter((k) => k !== lastRef.current);
    const mk = moves[Math.floor(Math.random() * moves.length)], ways = byMove.get(mk), way = ways[Math.floor(Math.random() * ways.length)], next = way.cards.map((c) => c.id);
    lastRef.current = mk;
    clear(); setSel([]); setIds(next); setPick(next, way.pick);
    const wait = sel.length ? 240 : 40;
    next.forEach((id, i) => timers.current.push(setTimeout(() => { fx("card"); setSel(next.slice(0, i + 1)); if (i === next.length - 1) setTimeout(() => fx("correct"), 160); }, wait + i * HINT_STEP_MS)));
  };
  const active = !!ids && sel.every((id, i) => ids[i] === id);
  return { show, stop, any: playable.length > 0, active, done: active && sel.length === ids.length, key: ids ? ids.join() : "" };
}
// 여러 수로 읽히는 조합(구분·조커)에서 고른 수 — 그 카드 조합에만 유효하다
function usePick() {
  const [p, set] = useState(null);
  return [(ids) => (p && p.key === ids.join() ? p.san : null), useCallback((ids, san) => set({ key: ids.join(), san }), [])];
}

// ── 배치대 ── 9칸 × 2단. 특수 카드는 마지막 세 칸에만.
const RACK_COLS = 9, RACK_CELLS = 18, FREE_CELLS = RACK_CELLS - DM_SPECIAL_SLOTS;
const HOME_KINDS = [...["piece", "file", "rank", "comb"].flatMap((k) => [k, k, k]), "attack", null, null];   // 끝의 두 칸은 빈자리(카드를 옮겨 둘 수 있다)
/** 카드의 자리(칸 → 카드 id) — 화면에만 있는 정보. 새 카드는 같은 종류의 카드가 빠진 칸에 들어가고, 사용자가 옮긴 자리는 그대로 남는다. */
export function placeCards(prev, hand) {
  const ids = (prev ? prev.ids : Array(RACK_CELLS).fill(null)).map((id) => (hand.some((c) => c.id === id) ? id : null)), kinds = (prev ? prev.kinds : HOME_KINDS).slice();
  for (const c of hand) {
    if (ids.includes(c.id)) continue;
    const k = dmSlotKind(c.ch), free = [];
    for (let i = dmIsSpecial(c.ch) ? FREE_CELLS : 0; i < (dmIsSpecial(c.ch) ? RACK_CELLS : FREE_CELLS); i++) if (!ids[i]) free.push(i);
    const at = free.find((i) => kinds[i] === k) ?? free[0];
    if (at != null) { ids[at] = c.id; if (at < FREE_CELLS) kinds[at] = k; }
  }
  return { ids, kinds };
}
function useRackCells(hand, owner) {
  const store = useRef({}), [, bump] = useState(0);
  store.current[owner] = placeCards(store.current[owner], hand);
  const move = (id, to) => {
    const p = store.current[owner], from = p.ids.indexOf(id);
    if (from < 0 || from === to || from >= FREE_CELLS || to >= FREE_CELLS) return false;
    const ids = p.ids.slice(), kinds = p.kinds.slice();
    [ids[from], ids[to]] = [ids[to], ids[from]]; [kinds[from], kinds[to]] = [kinds[to], kinds[from]];
    store.current[owner] = { ids, kinds }; bump((n) => n + 1);
    return true;
  };
  return { ids: store.current[owner].ids, move };
}
/* (v0.8.9, 사용자 요청) 카드 끌기 — 6px 넘게 움직이면 끌기, 아니면 누르기(click)로 둔다.
   놓은 자리: 배치대 칸 → 그 자리로 옮김(있던 카드와 맞바꿈, 상대 차례에도), 카드 칸 → 가로 위치에 맞는 순서로 들어감, 체스판 → 맨 뒤에 더하고 수가 완성되면 바로 둠, 그 밖 → 칸에 있던 카드는 손패로.
   turned: 화면이 180도 돌아 있으면(한 기기로 둘이) 화면 좌표와 요소 좌표의 방향이 반대라 부호를 뒤집는다. */
function useCardDrag({ sel, setSel, canPick, turned, trayRef, boardRef, rackRef, moveCell, onPlay, onStart }) {
  const [drag, setDrag] = useState(null);   // { id, dx, dy, over, cell }
  const st = useRef(null), swallow = useRef(false);
  const live = useRef({}); live.current = { sel, setSel, canPick, onPlay, onStart, moveCell };
  const sg = turned ? -1 : 1;
  const hit = (el, x, y, pad = 0) => { if (!el) return false; const b = el.getBoundingClientRect(); return x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad; };
  const zone = (x, y) => {
    if (hit(rackRef.current, x, y, 4)) { const el = [...rackRef.current.querySelectorAll("[data-cell]")].find((e) => hit(e, x, y, 3)); return { over: "rack", cell: el ? +el.dataset.cell : -1 }; }
    return { over: !live.current.canPick ? null : hit(trayRef.current, x, y, 10) ? "tray" : hit(boardRef.current, x, y) ? "board" : null, cell: -1 };
  };
  const end = useCallback(() => { const s = st.current; st.current = null; if (s) s.off(); setDrag(null); }, []);
  useEffect(() => () => { if (st.current) st.current.off(); }, []);
  const drop = (id, x, y) => {
    const { sel: cur, setSel: set, onPlay: play, moveCell: moveTo } = live.current, z = zone(x, y), rest = cur.filter((c) => c !== id);
    if (z.over === "rack") { const moved = z.cell >= 0 && moveTo(id, z.cell); if (moved || cur.includes(id)) fx("card"); if (cur.includes(id)) set(rest); }
    else if (z.over === "tray") {
      const at = rest.filter((c) => { const el = trayRef.current.querySelector('[data-slot-card="' + c + '"]'); if (!el) return true; const b = el.getBoundingClientRect(); return ((b.left + b.right) / 2 - x) * sg < 0; }).length;
      fx("card"); set([...rest.slice(0, at), id, ...rest.slice(at)]);
    } else if (z.over === "board") { const next = cur.includes(id) ? cur : [...cur, id]; if (!play(next)) { fx("card"); set(next); } }
    else if (cur.includes(id)) { fx("card"); set(rest); }
  };
  const down = (id) => (e) => {
    if (e.button > 0 || st.current) return;
    const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId;
    swallow.current = false;
    const move = (ev) => {
      if (ev.pointerId !== pid || !st.current) return;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!st.current.on) { if (Math.hypot(dx, dy) < 6) return; st.current.on = true; swallow.current = true; live.current.onStart && live.current.onStart(); }
      setDrag({ id, dx: dx * sg, dy: dy * sg, ...zone(ev.clientX, ev.clientY) });
    };
    const up = (ev) => { if (ev.pointerId !== pid) return; const on = st.current && st.current.on; end(); if (on && ev.type === "pointerup") drop(id, ev.clientX, ev.clientY); };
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
// (v0.9.0, 사용자 요청) 카드 도움말 — 카드 칸 우상단의 ? 버튼을 누르면 왼쪽으로 말풍선이 펼쳐진다
const HELP = [
  [["N", "e", "4"], () => t("기물, 열, 행 카드로 기보 완성. 폰은 열과 행, 잡을 때는 출발 열도(e d 5)")],
  [["x", "+"], () => t("잡는 수에 x, 체크에 + 추가. 없어도 둘 수 있음")],
  [[DM_SEP], () => t("같은 칸으로 갈 기물이 둘 이상일 때 추가")],
  [[DM_WILD], () => t("일반 카드 아무 글자나 대신")],
  [["@Nf3"], () => t("적힌 이론 수를 한 장으로. 오프닝에만")],
  [["O-O", "=f8"], () => t("가능할 때 자동 추가. 프로모션은 Q, R, B, N 카드와 함께")],
  [[DM_BAN], () => t("뒤에 카드 1장. 상대가 그 카드를 2턴 동안 못 쓰고, 나는 한 턴 더")],
  [[DM_LOCK], () => t("상대가 다음 턴 동안 교체 불가, 나는 한 턴 더")],
  [[DM_REWIND], () => t("상대의 직전 수를 되돌리고 낸 카드를 다른 카드로 변경")],
  [[DM_BAN, DM_LOCK, DM_REWIND], () => t("손패에 늘 한 장, 3턴에 한 번 사용. 카드의 숫자는 다시 쓸 때까지 남은 턴")],
];
function DmHelp() {
  const [open, setOpen] = useState(false), [room, setRoom] = useState(520), ref = useRef(null);
  // 말풍선은 상대 정보 줄 아래까지만 — 넘치면 안에서 넘겨 본다(작은 화면에서 위가 잘리지 않게)
  const toggle = () => { const b = ref.current.getBoundingClientRect(), o = document.querySelector("[data-dm-opp]"); if (o) setRoom(Math.max(180, b.bottom + 8 - o.getBoundingClientRect().bottom - 8)); setOpen((v) => !v); };
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }, esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} style={{ position: "absolute", top: 4, right: 4, zIndex: 9 }}>
      <button type="button" data-dm-help="" onClick={toggle} aria-label={t("카드 설명")} aria-expanded={open} className="press hit" style={{ "--hy": "-10px", "--hx": "-10px", position: "relative", width: 22, height: 22, borderRadius: 7, border: "1px solid rgba(232,196,106,.6)", background: open ? T.brass : "#3A2212", color: open ? "#241509" : T.brassHi, fontSize: 13, fontWeight: 900, lineHeight: 1, padding: 0, cursor: "pointer", fontFamily: SITE_FONT }}>?</button>
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label={t("카드 설명")} initial={{ opacity: 0, scaleX: 0.2, scaleY: 0.6 }} animate={{ opacity: 1, scaleX: 1, scaleY: 1 }} exit={{ opacity: 0, scaleX: 0.3, transition: { duration: 0.14 } }} transition={{ type: "spring", stiffness: 420, damping: 32 }}
            style={{ position: "absolute", right: 32, bottom: -8, width: "min(330px, calc(100vw - 74px))", transformOrigin: "100% calc(100% - 18px)", background: T.paper, color: T.ink, borderRadius: 12, boxShadow: "0 16px 34px -10px rgba(0,0,0,.85)", cursor: "default" }}>
            <span aria-hidden="true" style={{ position: "absolute", right: -8, bottom: 11, width: 9, height: 16, background: T.paper, clipPath: "polygon(0 0,100% 50%,0 100%)" }} />
            <div style={{ maxHeight: Math.min(560, room), boxSizing: "border-box", overflowY: "auto", overscrollBehavior: "contain", padding: "10px 12px", display: "grid", gap: 8 }}>
              {HELP.map(([chs, text], i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ display: "flex", gap: 3, width: 78, flexShrink: 0, justifyContent: "center" }}>{chs.map((c) => <span key={c} style={{ width: 24, display: "block" }}><DmFace ch={c} /></span>)}</span>
                  <span style={{ minWidth: 0, fontSize: 12, fontWeight: 700, lineHeight: 1.4, wordBreak: WORD_BREAK }}><b>{chs.length === 3 ? (chs[0] === DM_BAN ? t("공격 카드") : t("일반 카드")) : chs[0] === "x" ? t("x, + 카드") : chs[0] === "O-O" ? t("캐슬링, 프로모션 카드") : chs[0][0] === "@" ? t("오프닝 카드") : cardLabel(chs[0])}</b><br />{text()}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
// 카드 칸 — (v0.8.7, 사용자 요청) 카드 모양으로 파인 빈칸들. 고른 카드가 순서대로 들어가고 다음 칸은 금빛으로 빛난다.
//  칸 수: 고른 카드 + 1(다음 자리), 최소 4칸·최대 7칸(N 구분 b x d 2 +처럼 가장 긴 기보)
// canPick: 카드를 칸에 올리고 내릴 수 있나(내 차례, 또는 상대 차례에 미리)
function DmTray({ selCards, read, myTurn, canPick, slotW: slotMax, hint, flat, toggle, dnd, trayRef, onPick, swapMode, swapCards, oppTurn, locked }) {
  const [boxRef, box] = useBoxSize({ w: 360, h: 60 });
  const nSlots = Math.min(7, Math.max(4, selCards.length + 1)), slotW = Math.min(slotMax, (box.w - 150) / (nSlots * 1.08));
  const good = !!(read && read.ok), over = dnd.drag && dnd.drag.over === "tray";
  // (v0.8.7 BUG-272) 아직 만드는 중인 기보(B, Bd처럼 도착 칸 앞까지)는 오류가 아니라 안내로 — 예전엔 "기보 순서가 아님"이 빨갛게 떴다
  const core = selCards.map((c) => c.ch).filter((ch) => ch !== "x" && ch !== "+" && ch !== DM_SEP).join("");
  const building = !!(read && read.reason === "form" && /^[KQRBN?]?[a-h?]?[1-8?]?[a-h?]?$/.test(core));
  const promoting = !!(read && read.reason === "promo_piece" && selCards.length === 1), asking = !!(read && (read.reason === "pick" || read.reason === "ban_count"));
  const chip = { padding: "4px 9px", borderRadius: 8, border: "1px solid rgba(232,196,106,.6)", background: "rgba(232,196,106,.16)", color: "#F8E2A0", fontSize: 13, fontWeight: 900, cursor: "pointer", fontFamily: SITE_FONT };
  return (
    <div ref={boxRef} style={{ position: "relative", width: "100%", zIndex: dnd.drag && selCards.some((c) => c.id === dnd.drag.id) ? 6 : 3 }}>
      <div ref={trayRef} data-dm-tray="" style={{ position: "relative", borderRadius: 12, padding: "5px 30px 5px 9px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 9, minHeight: slotMax * 1.41 + 12,
        ...bevel(over ? T.brassHi : good ? "rgba(140,210,110,.7)" : undefined), background: good ? "linear-gradient(180deg,#2F3D1E,#1B1C0F)" : over ? "linear-gradient(180deg,#4A3218,#2A1A0C)" : "linear-gradient(180deg,#1B1009,#2A1A0E)", transition: "background 200ms, border-color 200ms" }}>
        {/* 가능한 수가 완성되면 금빛 빛줄기가 칸을 한 번 훑고 지나간다 */}
        {hint && hint.done && <span aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: 12, overflow: "hidden", pointerEvents: "none", zIndex: 2 }}><motion.span key={"sweep" + hint.key} initial={{ x: "-120%" }} animate={{ x: "420%" }} transition={{ duration: 0.7, delay: 0.12, ease: "easeOut" }}
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "30%", background: "linear-gradient(100deg, rgba(248,226,160,0), rgba(248,226,160,.5), rgba(248,226,160,0))" }} /></span>}
        <div role="list" aria-label={t("카드를 놓는 칸")} style={{ display: "flex", gap: Math.max(3, slotW * 0.08), alignItems: "center", flexShrink: 0 }}>
          {Array.from({ length: nSlots }, (_, i) => {
            const c = selCards[i];
            return (
              <div key={i} role="listitem" style={{ position: "relative", width: slotW, aspectRatio: "22 / 31", flexShrink: 0 }}>
                <div style={{ position: "absolute", inset: 0, opacity: c ? 0.55 : 1 }}><DeckCardSlot active={!c && i === selCards.length && canPick} /></div>
                {c && <motion.div style={{ position: "absolute", inset: 0 }} animate={hint && hint.done ? { y: [0, -slotW * 0.16, 0], scale: [1, 1.08, 1] } : { y: 0, scale: 1 }} transition={{ duration: 0.42, delay: hint && hint.done ? 0.12 + i * 0.07 : 0 }}>
                  <div data-slot-card={c.id} onPointerDown={dnd.down(c.id)} style={dnd.styleOf(c.id)}><DmCard key={c.id} layoutId={flat ? undefined : "dm-" + c.id} rise={flat} card={c} w={slotW} order={i + 1} selected onClick={canPick ? dnd.tap(() => toggle(c.id)) : null} /></div></motion.div>}
              </div>
            );
          })}
        </div>
        <div style={{ minWidth: 0, flex: 1, fontSize: 12, fontWeight: 800, lineHeight: 1.35, wordBreak: WORD_BREAK, color: !selCards.length || building || promoting || asking ? "rgba(250,242,226,.7)" : good ? "#BFE6A8" : "#F2B8A8" }}>
          {swapMode ? t("바꿀 카드를 누르세요, {0}장 남음", swapCards) : !myTurn && !(canPick && selCards.length) ? (oppTurn ? (!canPick ? null : locked ? t("상대 차례: 카드 미리 올려놓기 가능") : t("상대 차례: 카드 미리 올려놓기와 교체 가능")) : null) : myTurn && hint && (!selCards.length || hint.active) ? <DmHintBox hint={hint} read={read} />
            : read && read.reason === "pick" ? <span style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center" }}>{read.options.slice(0, 8).map((m) => <button key={m.san} type="button" data-dm-pick={m.san} className="press" onClick={() => onPick(m.san)} style={chip}>{m.san}</button>)}</span>
              : promoting ? t("프로모션할 기물 카드를 더하세요 (Q, R, B, N)") : building ? t("이어서 도착 칸 카드를 고르세요")
                : good && read.attack ? <span style={{ fontSize: 14, fontWeight: 900 }}>{attackText(read)}</span>
                  : good ? <><span style={{ fontSize: 18, fontWeight: 900 }}>{read.move.san}</span></> : read ? REASON[read.reason](read) : null}
        </div>
        <DmHelp />
      </div>
    </div>
  );
}
// (v0.9.0, 사용자 요청) 카드 배치대 — 나무 판에 카드 자리가 한 칸씩 파여 있다(9칸 × 2단). 우하단 세 칸은 특수 카드 자리로, 바닥이 더 어둡다.
function DmRack({ hand, cells, sel, canPick, cardW: maxW, dealing, bans, attackWait, flat, toggle, dnd, rackRef, swapMode, onSwapCard, waiting, muted }) {
  const [boxRef, box] = useBoxSize({ w: 360, h: 150 });
  const gap = 4, w = Math.max(20, Math.min(maxW, (box.w - 16 - gap * (RACK_COLS - 1)) / RACK_COLS));
  const byId = new Map(hand.map((c) => [c.id, c])), dragId = dnd.drag && dnd.drag.id;
  const cell = (i) => {
    const id = cells[i], c = byId.get(id), special = i >= FREE_CELLS, target = dnd.drag && dnd.drag.cell === i && !special && dragId !== id, canSwap = swapMode && c && dmCanSwap(c.ch) && !waiting.has(c.id);
    return (
      <div key={i} data-cell={i} data-dm-special={special ? "" : undefined} style={{ position: "relative", width: w, aspectRatio: "22 / 31", zIndex: dragId === id ? 5 : 1 }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: 0 }}><DeckCardSlot active={!!target} dark={special} /></div>
        {c && !sel.includes(id) && (
          <div onPointerDown={waiting.has(id) ? undefined : dnd.down(id)} style={{ position: "relative", ...dnd.styleOf(id) }}>
            <DmCard key={id} layoutId={flat ? undefined : "dm-" + id} card={c} w={w} deal={dealing.includes(id) ? { i: dealing.indexOf(id) } : null} ban={bans[c.ch]} rest={dmClass(c.ch) === "attack" ? attackWait : 0} swap={canSwap} waiting={waiting.has(id)} muted={muted || (swapMode && !dmCanSwap(c.ch))}
              onClick={canSwap ? dnd.tap(() => onSwapCard(c)) : !swapMode && canPick ? dnd.tap(() => toggle(id)) : null} />
          </div>
        )}
      </div>
    );
  };
  const row = (from, to) => Array.from({ length: to - from }, (_, k) => cell(from + k));
  return (
    <div ref={boxRef} style={{ width: "100%", position: "relative", zIndex: dragId && !sel.includes(dragId) ? 6 : 1 }}>
      <div ref={rackRef} data-dm-rack="" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, boxSizing: "border-box", padding: "7px 5px 8px", borderRadius: 14, border: "1px solid " + (swapMode ? T.brassHi : "#2A1508"),
        background: "linear-gradient(180deg,#8A5A32 0%,#6E4325 46%,#4A2A15 100%)", boxShadow: "inset 0 2px 0 rgba(255,226,170,.35), inset 0 -3px 0 rgba(0,0,0,.4), 0 14px 22px -12px rgba(0,0,0,.9)" }}>
        <div style={{ display: "flex", gap }}>{row(0, RACK_COLS)}</div>
        <div style={{ display: "flex", gap }}>
          {row(RACK_COLS, FREE_CELLS)}
          <div role="group" aria-label={t("특수 카드 자리")} style={{ display: "flex", gap, margin: "-4px -4px -4px 0", padding: "4px 4px 4px 0", borderRadius: "0 9px 9px 0", background: "rgba(16,8,3,.55)", boxShadow: "-2px 0 0 rgba(16,8,3,.55), inset 0 2px 5px rgba(0,0,0,.6)" }}>{row(FREE_CELLS, RACK_CELLS)}</div>
        </div>
      </div>
    </div>
  );
}
/** 이모티콘 말풍선 — code가 바뀔 때마다(n) 잠깐 떠오른다 */
function useEmote(e) {
  const [shown, setShown] = useState(null), first = useRef(true), n = e ? e.n : 0;
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (!e) return undefined;
    setShown(e); fx("tap");
    const id = setTimeout(() => setShown(null), 2600);
    return () => clearTimeout(id);
  }, [n]);   // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}
function DmEmote({ emote, style, from = "bottom" }) {
  const e = useEmote(emote);
  return (
    <AnimatePresence>
      {e && <motion.div key={e.n} data-dm-emote={e.code} initial={{ scale: 0.3, opacity: 0, y: from === "bottom" ? 16 : -16 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.7, opacity: 0 }} transition={{ type: "spring", stiffness: 480, damping: 20 }}
        style={{ position: "absolute", zIndex: 12, width: 86, height: 86, padding: 5, boxSizing: "border-box", borderRadius: 16, background: T.paper, boxShadow: "0 12px 24px -8px rgba(0,0,0,.8)", pointerEvents: "none", ...style }}>
        <img src={"/emoji/" + e.code + ".png"} alt={t("이모티콘")} draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain" }} /></motion.div>}
    </AnimatePresence>
  );
}
function DmEmoteButton({ onEmote, mine }) {
  const [open, setOpen] = useState(false), ref = useRef(null);
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <EmojiButton ref={ref} open={open} onClick={() => setOpen((v) => !v)} size={44} />
      <DmEmote emote={mine} style={{ left: 0, bottom: 52 }} />
      {open && <EmojiPicker anchorRef={ref} onPick={onEmote} onClose={() => setOpen(false)} />}
    </span>
  );
}
// 카드 칸 + 배치대 + 버튼 — 세 모드(봇·한 기기로 둘이·실시간 대전)가 함께 쓴다. flat: 화면이 돌아가는 모드(카드 이동을 제자리 연출로), turned: 지금 180도 돌아 있음
//  owner: 손패 주인(한 기기로 둘이는 두 사람의 카드 자리를 따로 기억), canSwap: 지금 교체할 수 있는 상황인가(내 수를 두는 연출 중이 아님), locked: 상대의 잠금 카드
function DmHandArea({ owner, hand, sel, setSel, setPick, myTurn, canPick, cardW, read, onPlay, onSwapCard, onSwapStart, onSwapDone, swap, canSwap, locked, bans, attackWait, hint, flat, turned, boardRef, waiting, onEmote, myEmote, oppTurn }) {
  const trayRef = useRef(null), rackRef = useRef(null);
  const [mode, setMode] = useState(false), swapsLeft = swap.rounds, swapMode = mode && canSwap && !locked && swapsLeft > 0;
  useEffect(() => { if (mode && (locked || swapsLeft <= 0)) setMode(false); }, [mode, locked, swapsLeft]);
  const swapOne = (c) => { if (swap.cards <= 1) setMode(false); onSwapCard(c); };   // 다섯 장째면 이 기회가 저절로 끝난다
  useEffect(() => { setMode(false); }, [owner]);
  const { ids: cells, move: moveCell } = useRackCells(hand, owner);
  const selCards = sel.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  const toggle = (id) => { fx("card"); if (hint) hint.stop(); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  const dnd = useCardDrag({ sel, setSel, canPick: canPick && !swapMode, turned, trayRef, boardRef, rackRef, moveCell, onPlay, onStart: () => { fx("card"); if (hint) hint.stop(); } });
  // 처음 보는 카드는 한 번만 뒤집히며 들어온다(선택했다 되돌린 카드가 다시 들어오지 않게) + 장수만큼 카드 소리
  const dealtRef = useRef(new Set());
  const dealing = hand.filter((c) => !dealtRef.current.has(c.id)).map((c) => c.id), dealKey = dealing.join(",");
  useEffect(() => {
    if (!dealing.length) return;
    dealing.forEach((id) => dealtRef.current.add(id));
    fxSeq("deal", Math.min(8, dealing.length), 45);
  }, [dealKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  const swapOn = canSwap && !locked && swapsLeft > 0;
  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 7 }}>
      <DmTray selCards={selCards} read={read} myTurn={myTurn} canPick={canPick} slotW={cardW * 0.8} hint={hint} flat={flat} toggle={toggle} dnd={dnd} trayRef={trayRef} onPick={(san) => { fx("card"); setPick(sel, san); }} swapMode={swapMode} swapCards={swap.cards} oppTurn={oppTurn} locked={locked} />
      <DmRack hand={hand} cells={cells} sel={sel} canPick={canPick} cardW={cardW} dealing={dealing} bans={bans} attackWait={attackWait} flat={flat} toggle={toggle} dnd={dnd} rackRef={rackRef} swapMode={swapMode} onSwapCard={swapOne} waiting={waiting} muted={!canPick && !swapMode} />
      <div style={{ display: "flex", alignItems: "center", gap: 9, width: "100%" }}>
        <span style={{ flex: 1, minWidth: 0, display: "flex" }}>{onEmote && <DmEmoteButton onEmote={onEmote} mine={myEmote} />}</span>
        <DmButton Icon={swapMode ? Check : RefreshCw} active={swapMode} width={112} disabled={!swapOn} onClick={() => { fx("tap"); if (!swapMode) { if (hint) hint.stop(); if (onSwapStart) onSwapStart(); } else if (swap.open) onSwapDone(); setMode(!swapMode); }} data-dm-swap={swapMode ? "done" : "start"}
          label={locked ? t("교체 잠김") : swapMode ? t("교체 완료") : t("교체, 남은 횟수 {0}", swapsLeft)}
          foot={locked ? null : <span aria-hidden="true" style={{ display: "flex", gap: 3 }}>{Array.from({ length: swapMode ? DM_SWAP_CARDS : DM_SWAP_ROUNDS }, (_, i) => <span key={i} style={{ width: swapMode ? 9 : 16, height: 4, borderRadius: 2, background: i < (swapMode ? swap.cards : swapsLeft) ? T.brassHi : "rgba(255,246,222,.16)" }} />)}</span>}
          mark={locked ? <LockMark size={24} /> : null}>{swapMode ? t("완료") : t("교체")}</DmButton>
        <DmButton Icon={PlayIcon} primary width={132} onClick={() => { setMode(false); onPlay(sel); }} disabled={!myTurn || !read || !read.ok}>{t("내기")}</DmButton>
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
// mark: 아이콘 자리에 들어가는 표시(잠금 자물쇠)
function DmButton({ children, onClick, disabled, primary, active, Icon, foot, label, width, mark, ...rest }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="press" aria-label={label} {...rest}
      style={{ position: "relative", width, flexShrink: 0, minHeight: 46, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, padding: "6px 8px", borderRadius: 12, fontFamily: SITE_FONT, fontSize: primary ? 17 : 14, fontWeight: 900, cursor: disabled ? "default" : "pointer",
        border: "1px solid " + (primary ? "#5E4212" : active ? T.brassHi : "#1C0F06"), color: primary ? "#2B1906" : "#F6E7C6",
        background: primary ? "linear-gradient(180deg,#F8E2A0 0%,#E3BC5E 48%,#C6963A 52%,#B58632 100%)" : active ? "linear-gradient(180deg,#5D8A45 0%,#47702F 48%,#38601F 52%,#2E4F1A 100%)" : "linear-gradient(180deg,#6B4526 0%,#54341B 48%,#452914 52%,#3A2110 100%)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255," + (primary ? ".65" : ".22") + "), inset 0 -4px 0 " + (primary ? "#8A6322" : active ? "#223D12" : "#24140A") + ", 0 6px 12px -6px rgba(0,0,0,.85)", opacity: disabled && !mark ? 0.5 : 1, transition: "opacity .2s" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>{mark ? <motion.span data-dm-locked="" initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 20 }} style={{ display: "inline-flex" }}>{mark}</motion.span> : Icon && <Icon size={primary ? 18 : 15} />}<span style={{ opacity: mark ? 0.5 : 1 }}>{children}</span></span>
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
        {sub != null && <div style={{ fontSize: 11, fontWeight: 800, color: "rgba(250,242,226,.6)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{sub}</div>}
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
   opp·me: { name, color, photo, clock, active }, opp.count(손패 장수)·opp.bans([{ ch, n }] 내가 건 금지)·opp.lock·opp.emote, info: { phase, moveNo, msg, warn }, banner: 차례가 바뀔 때 보드 위로 지나가는 띠의 글자(key로 다시 재생) */
function DmLayout({ fit, opp, me, info, log, board, hand, banner }) {
  const marks = (opp.bans || []).length > 0 || opp.lock;
  const oppRow = (
    <div data-dm-opp="" style={{ position: "relative", zIndex: 3, width: "100%", display: "flex", alignItems: "center", gap: 10, padding: fit.wide ? "6px 10px 6px 7px" : "3px 10px 3px 6px", boxSizing: "border-box", borderRadius: 14, ...bevel(opp.active ? "rgba(232,196,106,.7)" : "rgba(232,196,106,.24)"), background: "linear-gradient(180deg,#3B2413,#26150A)" }}>
      <div style={{ minWidth: 0, flex: "0 1 auto" }}><DmPlate {...opp} size={fit.wide ? 46 : 38} /></div>
      {marks && <span style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
        {(opp.bans || []).map((b) => <span key={b.ch} role="img" aria-label={t("상대 {0} 금지, {1}턴 남음", bareText(b.ch), b.n)} style={{ position: "relative", width: 24, display: "block" }}><DmFace ch={b.ch} /><span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center" }}><BanMark /></span></span>)}
        {opp.lock && <span role="img" aria-label={t("상대 교체 잠김")} style={{ display: "inline-flex" }}><LockMark size={24} /></span>}
      </span>}
      <div aria-label={t("상대 손패 {0}장", opp.count)} style={{ position: "relative", flex: 1, minWidth: 90, height: 40 }}>
        {Array.from({ length: opp.count }, (_, i) => { const d = i - (opp.count - 1) / 2; return <span key={i} style={{ position: "absolute", top: 3 + d * d * 0.09, right: (opp.count - 1 - i) * Math.min(12, 100 / opp.count), width: 24, transform: "rotate(" + d * 1.6 + "deg)" }}><DeckCardBack /></span>; })}
      </div>
      <DmEmote emote={opp.emote} from="top" style={{ left: 40, top: fit.wide ? 50 : 38 }} />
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
            <DmPlate {...me} />{status}{hand}
          </div>
        </div>
      </> : <>{oppRow}{boardBox}<div style={{ position: "relative", zIndex: 2, width: "100%", maxWidth: 600, margin: "0 auto", display: "flex", flexDirection: "column", gap: 6 }}>{status}{hand}</div></>}
    </div>
  );
}
const banMap = (state, color) => { const on = dmBanFor(state, color) || [], m = {}; for (const b of state.piles.bans[color] || []) if (on.includes(b.ch)) m[b.ch] = b.n; return m; };
const kingSqOf = (chess) => (chess.inCheck() ? (chess.board().flat().find((p) => p && p.type === "k" && p.color === chess.turn()) || {}).square : null);
const lastOf = (sans) => { const e = sans[sans.length - 1]; return e && e.from ? [e.from, e.to] : null; };
const limitText = (fen) => { const c = new Chess(fen); return t("{0}수 제한: 기물 점수 {1} 대 {2}", DM_PLY_LIMIT / 2, dmMaterial(c, "w"), dmMaterial(c, "b")); };
const NO_WAIT = new Set();

// ═════════ 봇 대전 · 한 기기로 둘이 ═════════
// (v0.8.9, 사용자 요청) local: 한 기기를 사이에 두고 두 사람이 번갈아 둔다. 수가 놓이면 화면 전체가 반 바퀴 돌아 다음 사람 쪽을 향하고, 손패·안내가 그 사람 것으로 바뀐다
//  (상대 손패는 위쪽에 뒷면으로만). 보드는 둘이 마주 앉은 실제 판처럼 늘 같은 방향에 있다. 규칙은 봇 대전·실시간 대전과 같은 dmStep.
//  (v0.9.0) 상태는 gRef에 두고, 연출이 끝나 실제로 반영하는 순간에 dmStep을 부른다 — 봇이 두는 연출 중에 내가 바꾼 카드가 덮이지 않는다.
/** (v0.9.0, 사용자 요청) 대국 내내 뒤에서 도는 Stockfish — 새 카드의 등장 확률에 쓰는 상위 수. jobs: 지금 필요한 포지션 [{ fen, color }] 급한 순서대로 */
function useDmEngine(jobs) {
  const engine = useContext(EngineContext), ref = useRef(engine); ref.current = engine;
  const [dm] = useState(() => createDmEngine(() => ref.current));
  useEffect(() => { dm.resume(); return () => dm.stop(); }, [dm]);
  const key = jobs.map((j) => j.color + j.fen).join("|"), jobsRef = useRef(jobs); jobsRef.current = jobs;
  useEffect(() => { dm.focus(jobsRef.current); }, [dm, key, engine && engine.status]);
  return dm;
}
/** 읽힌 수를 둔 뒤의 포지션 — 수가 아니거나 상대 차례에 미리 읽은 수면 null */
const fenAfter = (fen, read) => { if (!read || !read.ok || !read.move || (read.move.color && read.move.color !== fen.split(" ")[1])) return null; const c = new Chess(fen); c.move(read.move.san); return c.fen(); };
export function DeckmateBotGame({ level: levelKey = "normal", levelLabel, local = false, onExit, onStatusChange, onRematch, onResult, onReview, Result }) {
  const level = DM_BOT_LEVELS.find((l) => l.key === levelKey) || DM_BOT_LEVELS[1];
  const [g, setGState] = useState(() => { const st = dmInitState(); return { ...st, plies: 0, sans: [], outcome: null, tk: 0, acts: 0 }; });
  const gRef = useRef(g); gRef.current = g;
  const setG = (next) => { gRef.current = next; setGState(next); };
  const [pieces, setPieces] = useState(() => piecesOf(new Chess(g.fen)));
  const [last, setLast] = useState(null);
  const [sel, setSel] = useState([]), [pickOf, setPick] = usePick();
  const [flips, setFlips] = useState(0), [turning, setTurning] = useState(false);   // 화면을 반 바퀴 돌린 횟수 — 짝수면 백 쪽, 홀수면 흑 쪽
  const me = local && flips % 2 ? "b" : "w", foe = me === "w" ? "b" : "w";
  const [reveal, setReveal] = useState(null), [rew, setRew] = useState(null);
  const [busy, setBusy] = useState(null);   // 지금 연출 중인 쪽("w"|"b") — 내 수 연출 중에는 교체도 쉬고, 봇의 연출 중에는 교체·자리 옮기기가 된다
  const [note, setNote] = useState(null);   // 시간 초과 안내
  const [emotes, setEmotes] = useState({});
  const chess = useMemo(() => new Chess(g.fen), [g.fen]);
  const turn = chess.turn(), myTurn = turn === me && !g.outcome && !busy && !turning;
  const mine = g.piles[me], hand = mine.hand, phase = dmPhase(g.fen, g.plies);
  const myBan = useMemo(() => dmBanFor(g, me), [g, me]), ready = useMemo(() => dmReadyFor(g.fen, me), [g.fen, me]);
  const ctx = { wait: dmAttackWait(mine), canRewind: turn !== me || (!!g.piles.undo && g.piles.undo.by === foe), banned: myBan, moves: ready.moves };   // 상대 차례에 미리 올린 역행은 상대가 두고 나면 쓸 수 있다
  const canPick = myTurn || (!local && turn !== me && !g.outcome);   // 상대 차례에도 미리 올려놓는다
  const readOf = (ids) => dmReadSel(chess, ids.map((id) => (hand.find((c) => c.id === id) || {}).ch).filter(Boolean), { ...ctx, pick: pickOf(ids) });
  const read = readOf(sel);
  const playable = useMemo(() => (myTurn ? dmPlayable(chess, hand, myBan) : []), [myTurn, chess, hand, myBan]);
  const hint = useDmHint({ playable, sel, setSel, setPick, myTurn });
  // 엔진: 만든 수를 둔 뒤의 포지션(새 카드) → 지금 포지션의 내 쪽(교체) → 상대 쪽(봇의 새 카드, 둘이 하기의 상대 교체)
  const [ahead, setAhead] = useState(null);   // 연출 중인 동작 뒤의 포지션 { fen, color }
  const after = useMemo(() => fenAfter(g.fen, read), [g.fen, read && read.ok && read.move ? read.move.san : null]);   // eslint-disable-line react-hooks/exhaustive-deps
  const eng = useDmEngine(g.outcome ? [] : [...(ahead ? [ahead] : after && myTurn ? [{ fen: after, color: me }] : []), { fen: g.fen, color: turn }, { fen: g.fen, color: turn === "w" ? "b" : "w" }]);
  const topFor = (side, next) => ({ now: eng.peek(gRef.current.fen, side), next: next ? eng.peek(next, side) : null });
  useEffect(() => { onStatusChange && onStatusChange(g.outcome ? "finished" : "active"); }, [g.outcome, onStatusChange]);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));

  // 한 동작 반영 — r: dmStep·dmTimeout의 결과. 규칙은 실시간 대전 서버와 같은 함수 하나로.
  const applyResult = (r, movePieces = true) => {
    if (!r.ok) return;
    const p = gRef.current, undo = r.turn && r.turn.k === "undo", sans = undo ? p.sans.slice(0, -1) : r.turn ? [...p.sans, r.turn] : p.sans;
    if (r.turn && movePieces) { setPieces((cur) => retarget(cur, r.state.fen)); setLast(lastOf(sans)); }
    setG({ ...p, fen: r.state.fen, piles: r.state.piles, sans, plies: sans.length, outcome: r.outcome, tk: p.tk + (r.turn || r.fresh ? 1 : 0), acts: p.acts + 1 });
  };
  const step = (side, kind, ids, opts) => dmStep(gRef.current, gRef.current.plies, side, kind, ids, Math.random, { ...opts, top: topFor(side, opts && opts.next) });
  // 낸 카드의 연출 → 반영. spec: { kind, ids, pick, cards, attack, banned, text, sub }
  const perform = (side, spec) => {
    const by = local || side !== BOT ? "me" : "bot", key = side + gRef.current.acts;
    setBusy(side); setNote(null);
    setReveal({ key, by, cards: spec.cards, text: spec.text, sub: spec.sub, attack: spec.attack, swap: spec.swap });
    fx("whoosh");
    const next = spec.pick ? fenAfter(gRef.current.fen, { ok: true, move: { san: spec.pick } }) : spec.attack === "rewind" ? gRef.current.piles.undo.fen : null;
    if (next) setAhead({ fen: next, color: side });
    if (spec.attack !== "rewind") {
      later(REVEAL_MS * 0.6, () => { if (spec.attack) { fx("warn"); buzz(40); } applyResult(spec.run ? spec.run() : step(side, spec.kind, spec.ids, { pick: spec.pick, next })); });
      later(REVEAL_MS, () => { setReveal(null); setBusy(null); setAhead(null); });
      return;
    }
    const u = gRef.current.piles.undo, victim = side === "w" ? "b" : "w", rw = { side: local ? "bot" : victim === me ? "me" : "bot", chars: u.cards };
    later(RW.clock, () => { setReveal(null); setRew({ ...rw, stage: "clock" }); fxSeq("tick", 6, 150); });
    later(RW.piece, () => { setPieces((cur) => retarget(cur, u.fen)); setLast(lastOf(gRef.current.sans.slice(0, -1))); });
    later(RW.cards, () => { setRew({ ...rw, stage: "cards" }); fx("whoosh"); });
    later(RW.shatter, () => {
      const before = new Set(gRef.current.piles[victim].hand.map((c) => c.id)), r = step(side, "attack", spec.ids, { next });
      const fresh = r.ok && rw.side === "me" ? r.state.piles[victim].hand.filter((c) => !before.has(c.id)).map((c) => c.ch) : null;
      setRew({ ...rw, stage: "shatter", next: fresh }); fx("capture"); buzz(60); applyResult(r, false);
    });
    later(RW.end, () => { setRew(null); setBusy(null); setAhead(null); });
  };
  const specOf = (rd, ids, cards, isMine) => (rd.attack ? { kind: "attack", ids, cards, attack: rd.attack, banned: rd.banned, text: attackText(rd), sub: attackSub(rd, isMine) }
    : { kind: "play", ids, cards, pick: rd.move.san, text: rd.move.san, sub: null });

  // 내기 — ids(고른 카드)로 수나 공격이 되면 내고 true, 아니면 false(체스판에 끌어다 놓은 카드가 아직 수가 안 되면 칸에 들어간다)
  const playMine = (ids) => {
    const rd = myTurn && ids.length ? readOf(ids) : null;
    if (!rd || !rd.ok) return false;
    const cards = ids.map((id) => hand.find((c) => c.id === id));
    setSel([]); perform(me, specOf(rd, ids, cards, true));
    return true;
  };
  const canSwap = !g.outcome && busy !== me && !turning && !rew;
  const swapCard = (card) => { if (!canSwap) return; fx("card"); setNote(null); applyResult(step(me, "swap", [card.id], { keep: sel })); };
  const swapDone = () => applyResult(step(me, "swap_done", [], { keep: sel }));
  // (v0.8.9, 사용자 요청) 시간 초과 — 둘 수 있는 수 중 하나를 무작위로 두거나, 없으면 손패를 자동으로 바꾸고 15초를 더 준다. 카드를 낸 뒤(연출 중)에는 시계가 멈춰 있어 낸 수가 그대로 둬진다.
  const onExpire = () => {
    if (!myTurn) return;
    const r = dmTimeout(gRef.current, gRef.current.plies, me, Math.random, topFor(me));
    if (!r.ok) return;
    setSel([]); fx("warn");
    if (r.auto === "swap") { applyResult(r); setNote(t("시간 초과: 손패를 자동으로 교체함")); return; }
    perform(me, { run: () => r, cards: r.cards, text: r.move.san, sub: t("시간 초과: 무작위 수") });
  };
  const clock = useTurnClock({ turnKey: g.tk + me, can: playable.length > 0, running: myTurn, onExpire });
  useTickSound(clock, myTurn);
  useEffect(() => { setNote(null); }, [g.tk]);
  useEffect(() => { setSel((s) => (s.every((id) => hand.some((c) => c.id === id)) ? s : s.filter((id) => hand.some((c) => c.id === id)))); }, [hand]);
  // 한 기기로 둘이 — 차례가 바뀌면 화면을 다음 사람 쪽으로 돌린다(흐려지며 반의 반 바퀴 → 내용을 바꾸고 → 마저 반의 반 바퀴)
  useEffect(() => {
    if (!local || turn === me || reveal || rew || g.outcome) return undefined;
    const a = setTimeout(() => setTurning(true), FLIP_WAIT_MS);
    const b = setTimeout(() => { setSel([]); setFlips((n) => n + 1); }, FLIP_WAIT_MS + FLIP_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [local, turn, me, reveal, rew, g.outcome]);
  useEffect(() => { if (!flips) return undefined; const id = setTimeout(() => setTurning(false), 30); return () => clearTimeout(id); }, [flips]);
  // 봇 차례 — tk(차례·추가 턴)와 봇의 교체 횟수로만 다시 시작한다(내가 카드를 바꿔도 생각하던 시간이 처음으로 돌아가지 않게)
  const botKey = !local && turn === BOT && !g.outcome && !busy ? g.tk + ":" + g.piles[BOT].swaps : null;
  useEffect(() => {
    if (botKey == null) return undefined;
    const id = setTimeout(() => {
      const st = gRef.current, bt = dmBotTurn(st, st.plies, level, Math.random, { now: eng.peek(st.fen, BOT), opp: eng.peek(st.fen, "w") }), ids = bt.cards.map((c) => c.id);
      if (bt.kind === "swap") perform(BOT, { run: () => step(BOT, "swap", ids), cards: bt.cards.map((c) => ({ id: c.id, ch: "e" })), text: t("교체 {0}장", ids.length), swap: true });
      else perform(BOT, bt.kind === "attack" ? specOf({ attack: bt.attack, banned: bt.banned }, ids, bt.cards, false) : { kind: "play", ids, cards: bt.cards, pick: bt.pick, text: bt.move.san });
    }, BOT_THINK_MS);
    return () => clearTimeout(id);
  }, [botKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 결과는 한 번만 알린다(봇 전적 기록)
  const reportedRef = useRef(false);
  useEffect(() => {
    if (!g.outcome || reportedRef.current) return;
    reportedRef.current = true;
    if (onResult) onResult(g.outcome.winner === "w" ? "win" : g.outcome.winner === BOT ? "lose" : "draw");
  }, [g.outcome]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 이모티콘 — 봇은 가끔 답한다
  const sendEmote = (c, code) => setEmotes((e) => ({ ...e, [c]: { code, n: ((e[c] && e[c].n) || 0) + 1 } }));
  const emote = (code) => { sendEmote("w", code); if (Math.random() < 0.5) later(1100 + Math.random() * 900, () => sendEmote(BOT, EMOJI_CODES[Math.floor(Math.random() * EMOJI_CODES.length)])); };

  const boardRef = useRef(null);
  const fit = useTableFit();
  const ended = g.outcome && !reveal, o = g.outcome;
  const kingSq = kingSqOf(chess), canPlay = !myTurn || playable.length > 0, swap = dmSwapInfo(mine.swaps, g.piles.lock[me]);
  const sideName = (c) => (c === "w" ? t("백") : t("흑"));
  const table = (
    <DmLayout fit={fit} log={g.sans.map((e) => e.san)}
      opp={{ name: local ? sideName(foe) : t("봇") + (levelLabel ? " " + levelLabel : ""), color: foe, active: turn === foe && !g.outcome, count: g.piles[foe].hand.length, bans: g.piles.bans[foe], lock: g.piles.lock[foe], emote: local ? null : emotes[BOT] }}
      me={{ name: local ? sideName(me) : t("나"), color: me, active: turn === me && !g.outcome, clock: turn === me ? clock : null }}
      info={{ phase, moveNo: Math.floor(g.plies / 2) + 1, warn: !!note || (!!kingSq && turn === me) || !canPlay,
        msg: note || (g.outcome ? "" : turn === me ? dmTurnHint({ inCheck: !!kingSq, swapsLeft: swap.rounds, locked: g.piles.lock[me], canPlay, myBan, attacked: mine.attacked }) : local ? "" : t("봇이 카드를 고르는 중")) }}
      banner={turn === me && !reveal && !rew && !g.outcome ? { key: "t" + g.tk, text: local ? t("{0} 차례", sideName(me)) : mine.attacked ? t("추가 턴") : t("내 차례") } : null}
      board={<div ref={boardRef}><DmBoard sfx pieces={pieces} size={fit.board} flip={me === "b"} last={last} checkSq={rew ? null : kingSq} preview={previewOf(rew ? null : read, true)} slow={!!rew} /><DmReveal reveal={reveal} cardW={fit.cardW} /><DmRewind rew={rew} cardW={fit.cardW} board={fit.board} /></div>}
      hand={ended ? <Result mode={local ? "local" : "bot"} color={local ? o.winner || "w" : "w"} winner={o.winner} reason={o.reason} detail={o.reason === "limit" ? limitText(g.fen) : null} botLabel={levelLabel} sans={g.sans.map((e) => e.san)} onReview={onReview} onExit={onExit} onRematch={onRematch} />
        : <DmHandArea owner={me} hand={hand} sel={sel} setSel={setSel} setPick={setPick} myTurn={myTurn} canPick={canPick} cardW={fit.cardW} read={read} onPlay={playMine} onSwapCard={swapCard} onSwapDone={swapDone} swap={swap} canSwap={canSwap} locked={g.piles.lock[me]} oppTurn={turn !== me}
          bans={banMap(g, me)} attackWait={ctx.wait} hint={hint} flat={local} turned={me === "b"} boardRef={boardRef} waiting={NO_WAIT} onEmote={local ? null : emote} myEmote={emotes.w} />} />
  );
  if (!local) return table;
  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <motion.div data-dm-side={me} initial={false} animate={{ rotate: flips * 180 + (turning && turn !== me ? 90 : 0), opacity: turning ? 0 : 1, scale: turning ? 0.84 : 1 }} transition={{ duration: FLIP_MS / 1000, ease: "easeInOut" }}
        style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{table}</motion.div>
    </div>
  );
}

// (사용자 요청) 게임 단계 표시 — 단계마다 색을 달리하고, 지금 단계에서 바뀌는 카드 규칙을 툴팁으로.
const DM_PHASE_STYLE = {
  opening: { c: "#E9C49B", label: () => t("오프닝"), tip: () => t("오프닝 카드를 쓸 수 있는 단계") },
  middlegame: { c: "#9FD0E6", label: () => t("미들게임"), tip: () => t("오프닝 카드가 사라지는 단계") },
  endgame: { c: "#E6A3A3", label: () => t("엔드게임"), tip: () => t("마지막 단계: 통과한 폰을 미는 카드와 K 카드가 잘 나옴") },
};
function dmTurnHint({ inCheck, swapsLeft, locked, canPlay, myBan, attacked }) {
  if (inCheck) return t("체크! 막는 수를 만들거나 교체하세요");
  if (!canPlay) return t("둘 수 있는 수 없음: 시간이 지나면 손패 자동 교체");
  if (attacked) return t("추가 턴: 이어서 수를 두세요");
  if (locked) return t("상대가 교체를 잠금: 이번 턴에는 교체 불가");
  if (myBan && myBan.length) return t("상대가 금지한 카드: {0}", myBan.map(bareText).join(", "));
  if (!swapsLeft) return t("교체를 모두 씀: 손패로 수를 두세요");
  return t("내 차례: 카드로 기보를 만들어 두세요");
}

// ═════════ 실시간 대전 ═════════
// (v0.8.7, 사용자 요청) 손패는 서버만 안다(supabase-setup.sql deckmate_games). 이 화면은
//  · pvp_games 행(공개 기록 sans·결과)을 실시간으로 받고, 바뀔 때마다 deckmate_view로 내 손패·공개 상태(금지·잠금·마지막 공격 카드·이모티콘·시계)를 읽는다.
//  · 카드를 내거나 교체하면 서버(deckmateAction → api/pvp-finish.js dm_*)가 dmStep으로 검증해 반영한다. (v0.9.0) 응답에 새 손패(view)가 실려 와 새 카드가 바로 보인다.
//  · 새 상태가 오면 present가 이전 상태와 비교해 상대의 수·금지·잠금·시간 역행을 연출한 뒤 반영한다. 연출 중에 온 상태는 끝난 뒤 이어서 처리한다.
const plyOf = (fen) => { const f = fen.split(" "); return (+f[5] - 1) * 2 + (f[1] === "b" ? 1 : 0); };
const sansOf = (game) => (Array.isArray(game.sans) ? game.sans : []);
const asCards = (chars, k) => chars.map((ch, i) => ({ id: k + "-" + i, ch }));
export function DeckmatePvpGame({ game: initialGame, myUid, opp, onExit, onStatusChange, onReview, Result }) {
  const id = initialGame.id;
  const [game, setGame] = useState(initialGame), gameRef = useRef(initialGame);
  const [view, setView] = useState(null), viewRef = useRef(null);
  const [pieces, setPieces] = useState(null), [last, setLast] = useState(null);
  const [sel, setSel] = useState([]), [pickOf, setPick] = usePick();
  const [reveal, setReveal] = useState(null), [rew, setRew] = useState(null);
  const [busy, setBusy] = useState(false);   // 내가 낸 카드가 서버에 가 있음
  const [playing, setPlaying] = useState(false);   // 연출 중(내 것·상대 것)
  const [waiting, setWaiting] = useState(NO_WAIT);   // 바꾸는 중인 카드
  const [msg, setMsg] = useState(null), [myEmote, setMyEmote] = useState(null);
  const [now, setNow] = useState(Date.now());
  const timers = useRef([]), anim = useRef({ on: false, next: null, victim: false });
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  const say = (text, ms = 2600) => { setMsg(text); later(ms, () => setMsg((m) => (m === text ? null : m))); };
  useEffect(() => { onStatusChange && onStatusChange(game.status); }, [game.status, onStatusChange]);
  const putGame = (g) => { gameRef.current = g; setGame(g); };

  const stamp = (v) => ({ ...v, endAt: v.clock ? Date.now() + (v.clock.at + v.clock.ms - Number(v.now)) : null });
  // 화면 상태로 확정 — 연출 중에 더 새 상태(내 교체)가 왔으면 손패는 그쪽 것을 쓴다
  const commit = (v, g, movePieces = true) => {
    const n = anim.current.next, newer = n && n.v.seq > v.seq && n.v.fen === v.fen ? n.v : v, s = { ...stamp(v), hand: newer.hand, swaps: newer.swaps };
    viewRef.current = s; setView(s);
    if (movePieces) { setPieces((cur) => retarget(cur, v.fen)); setLast(lastOf(sansOf(g).slice(0, plyOf(v.fen)))); }
  };
  const begin = (victim = false) => { anim.current = { ...anim.current, on: true, victim }; setPlaying(true); };
  const finish = () => { const n = anim.current.next; anim.current = { on: false, next: null, victim: false }; setPlaying(false); setReveal(null); setRew(null); if (n) presentRef.current(n.v, n.g); };
  const runRewind = (v, g, victimMe, chars) => {
    const rw = { side: victimMe ? "me" : "bot", chars }, cur = viewRef.current, had = new Set(cur.hand.map((c) => c.id));
    setRew({ ...rw, stage: "clock" }); setReveal(null); fxSeq("tick", 6, 150);
    const at = (k) => RW[k] - RW.clock;
    later(at("piece"), () => { setPieces((p) => retarget(p, v.fen)); setLast(lastOf(sansOf(g).slice(0, plyOf(v.fen)))); });
    later(at("cards"), () => { setRew({ ...rw, stage: "cards" }); fx("whoosh"); });
    later(at("shatter"), () => { setRew({ ...rw, stage: "shatter", next: victimMe ? v.hand.filter((c) => !had.has(c.id)).map((c) => c.ch) : null }); fx("capture"); buzz(60); commit(v, g, false); });
    later(at("end"), finish);
  };
  const lastSans = useRef(sansOf(initialGame));   // 시간 역행이 오면 기록의 마지막 칸은 이미 지워져 있다 — 직전 기록에서 되돌려진 수의 카드를 찾는다
  const present = (v, g) => {
    if (g) putGame(g); else g = gameRef.current;
    const cur = viewRef.current;
    if (!v || !v.fen) return;
    if (!cur) { commit(v, g); lastSans.current = sansOf(g); return; }
    if (v.seq <= cur.seq) return;
    if (anim.current.on) {
      if (!anim.current.next || anim.current.next.v.seq < v.seq) anim.current.next = { v, g };
      if (!anim.current.victim && v.color !== v.fen.split(" ")[1]) setView((p) => ({ ...p, hand: v.hand, swaps: v.swaps }));   // 상대의 연출 중에 내가 바꾼 카드는 바로 보인다
      return;
    }
    const me = v.color, sans = sansOf(g), n = plyOf(v.fen), was = plyOf(cur.fen), e = sans[n - 1], ev = v.ev && v.ev.n > ((cur.ev && cur.ev.n) || 0) && v.ev.by !== me ? v.ev : null;
    const gone = lastSans.current[lastSans.current.length - 1]; lastSans.current = sans.slice(0, n);
    if (ev && ev.k === "rewind" && gone && n < was) {
      begin(true);
      setReveal({ key: "ev" + ev.n, by: "bot", cards: asCards([DM_REWIND], "ev" + ev.n), text: t("시간 역행"), attack: "rewind" }); fx("whoosh");
      later(RW.clock, () => runRewind(v, g, true, gone.cards || []));
    } else if (ev && n === was && ev.k !== "rewind") {
      const a = { attack: ev.k, banned: ev.ch };
      begin(); setReveal({ key: "ev" + ev.n, by: "bot", cards: asCards(ev.k === "ban" ? [DM_BAN, ev.ch] : [DM_LOCK], "ev" + ev.n), text: attackText(a), sub: attackSub(a, false), attack: ev.k }); fx("whoosh");
      later(REVEAL_MS * 0.6, () => { fx("warn"); buzz(40); commit(v, g); });
      later(REVEAL_MS + 250, finish);
    } else if (n > was && e && (e.c !== me || e.auto)) {
      begin(); setReveal({ key: "o" + v.seq, by: e.c === me ? "me" : "bot", cards: asCards(e.cards || [], "o" + v.seq), text: e.san, sub: e.auto ? t("시간 초과: 무작위 수") : null }); fx("whoosh");
      later(REVEAL_MS * 0.6, () => commit(v, g));
      later(REVEAL_MS, finish);
    } else commit(v, g);
  };
  const presentRef = useRef(present); presentRef.current = present;
  // 서버에서 다시 읽기 — 공개 기록(pvp_games)과 비공개 상태(deckmate_view)는 따로 오므로, 수의 개수가 서로 다르면 한 번 더 맞춰 읽는다
  const pull = useCallback(async () => {
    try {
      let v = await sbRpc("deckmate_view", { p_game_id: id }), g = null;
      for (let i = 0; i < 2 && v && v.fen && plyOf(v.fen) !== sansOf(g || gameRef.current).length; i++) {
        const rows = await sbSelect("pvp_games?id=eq." + id + "&select=*"); if (rows && rows[0]) g = rows[0];
        if (g && plyOf(v.fen) !== sansOf(g).length) v = await sbRpc("deckmate_view", { p_game_id: id });
      }
      if (v) presentRef.current(v, g);
    } catch { }
  }, [id]);
  useRealtimeTable("pvp_games", "id=eq." + id, useCallback((payload) => {
    if (payload && payload.new) putGame(payload.new);
    else if (!payload) sbSelect("pvp_games?id=eq." + id + "&select=*").then((rows) => { if (rows && rows[0]) putGame(rows[0]); }).catch(() => { });
  }, [id]), true, 4000);
  // 처음: 서버에 상태가 없으면 만들게 한 뒤(dm_sync) 읽는다. 상태가 늦게 생기면 몇 번 더 읽는다.
  useEffect(() => { deckmateAction("dm_sync", id).then(pull); }, [id, pull]);
  useEffect(() => { if (view) return undefined; const iv = setInterval(pull, 1500); return () => clearInterval(iv); }, [view, pull]);
  const sans = sansOf(game);
  useEffect(() => { pull(); }, [sans.length, game.updated_at, pull]);

  const myColor = view ? view.color : (myUid === game.white_uid ? "w" : "b"), oppColor = myColor === "w" ? "b" : "w";
  const finished = game.status !== "active";
  const chess = useMemo(() => new Chess(view ? view.fen : undefined), [view && view.fen]);   // eslint-disable-line react-hooks/exhaustive-deps
  const turn = chess.turn(), hand = view ? view.hand || [] : [];
  const myTurn = !!view && turn === myColor && !finished && !busy && !playing;
  // 규칙 함수가 읽는 모양으로 — 내가 아는 것만 채운 상태
  const st = useMemo(() => (view ? { fen: view.fen, piles: { bans: { w: [], b: [], ...view.bans }, lock: view.lock || {}, [view.color]: view } } : null), [view]);
  const myBan = useMemo(() => (st ? dmBanFor(st, myColor) : null), [st, myColor]), ready = useMemo(() => dmReadyFor(chess.fen(), myColor), [chess, myColor]);
  const ctx = view ? { wait: view.attack_wait || 0, canRewind: turn !== myColor || view.can_rewind, banned: myBan, moves: ready.moves } : {};
  const canPick = myTurn || (!!view && turn !== myColor && !finished);   // 상대 차례에도 미리 올려놓는다
  const readOf = (ids) => (view ? dmReadSel(chess, ids.map((cid) => (hand.find((c) => c.id === cid) || {}).ch).filter(Boolean), { ...ctx, pick: pickOf(ids) }) : null);
  const read = readOf(sel);
  useEffect(() => { setSel((s) => (s.every((cid) => hand.some((c) => c.id === cid)) ? s : s.filter((cid) => hand.some((c) => c.id === cid)))); }, [hand]);
  const playable = useMemo(() => (myTurn ? dmPlayable(chess, hand, myBan) : []), [myTurn, chess, hand, myBan]);
  const hint = useDmHint({ playable, sel, setSel, setPick, myTurn });
  // 엔진: 만든 수를 둔 뒤의 포지션 → 지금 포지션, 둘 다 내 쪽만(상대 손패의 확률은 상대 화면이 보낸다). 서버에는 상위 수 목록만 보낸다.
  const after = useMemo(() => (view ? fenAfter(view.fen, read) : null), [view && view.fen, read && read.ok && read.move ? read.move.san : null]);   // eslint-disable-line react-hooks/exhaustive-deps
  const eng = useDmEngine(!view || finished ? [] : [...(after ? [{ fen: after, color: myColor }] : []), { fen: view.fen, color: myColor }]);

  // (v0.8.9, 사용자 요청) 차례 시계 — 서버가 정한 { at, ms }를 서버 시각과의 차이로 옮겨 센다. 0이 되면 서버에 자동 진행(dm_timeout)을 청한다: 내 차례면 바로, 상대 차례면
  //  서버의 유예(LATE_GRACE_MS 3초)가 지난 뒤(상대가 화면을 닫았거나 연결이 끊겼을 때 대신). (v0.9.0, 사용자 요청) 내가 카드를 낸 뒤(busy)나 연출 중에는 청하지 않는다 — 제한 시간 안에 정한 수가 그대로 둬진다.
  useEffect(() => { if (finished) return undefined; const iv = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(iv); }, [finished]);
  const endAt = view && view.endAt, clock = endAt && !finished ? { left: Math.max(0, endAt - now), ms: view.clock.ms } : null;
  useTickSound(clock, myTurn);
  const askedAt = useRef(0);
  const expired = !!endAt && !finished && !busy && !playing && !waiting.size && now > endAt + (turn === myColor ? 250 : 3500);
  useEffect(() => {
    if (!expired || now - askedAt.current < 3000) return;
    askedAt.current = now;
    const mine = turn === myColor;
    deckmateAction("dm_timeout", id, [], mine ? { top: { now: eng.peek(view.fen, myColor) } } : null).then((r) => {
      if (r.ok && r.body && r.body.view) { if (mine) { setSel([]); fx("warn"); if (r.body.auto === "swap") say(t("시간 초과: 손패를 자동으로 교체함")); } present(r.body.view, r.body.game); }
      else pull();
    });
  }, [expired, now]);   // eslint-disable-line react-hooks/exhaustive-deps

  const failed = (r) => { say(r.status === 409 || r.status === 422 ? t("상태가 바뀜. 다시 확인") : t("연결 실패. 다시 시도")); pull(); };
  const playMine = (ids) => {
    const rd = myTurn && ids.length ? readOf(ids) : null;
    if (!rd || !rd.ok) return false;
    const cards = ids.map((cid) => hand.find((c) => c.id === cid)), gone = sans[sans.length - 1], t0 = Date.now();
    begin(); setBusy(true); setSel([]); setMsg(null); fx("whoosh");
    setReveal(rd.attack ? { key: "m" + view.seq, by: "me", cards, text: attackText(rd), sub: attackSub(rd, true), attack: rd.attack } : { key: "m" + view.seq, by: "me", cards, text: rd.move.san, sub: null });
    const back = new Chess();
    if (rd.attack === "rewind") for (const e of sans.slice(0, -1)) back.move(e.san);
    const now = eng.peek(view.fen, myColor), next = rd.attack === "rewind" ? back.fen() : fenAfter(view.fen, rd);
    // 둔 뒤 포지션의 첫 결과를 잠깐만 기다린다(보통은 카드를 고르는 동안 이미 끝나 있다). 남은 시간이 2초 안쪽이면 기다리지 않는다(낸 수가 시간 초과로 넘어가지 않게).
    const wait = Math.min(600, view.endAt ? view.endAt - Date.now() - 2000 : 600);
    Promise.resolve(next ? (wait > 0 ? eng.ready(next, myColor, wait) : eng.peek(next, myColor)) : null)
      .then(async (top) => { await swapJob.current; return top; })   // 보내 둔 교체와 부딪치지 않게
      .then((top) => deckmateAction(rd.attack ? "dm_attack" : "dm_play", id, ids, { ...(rd.attack ? {} : { pick: rd.move.san }), top: { now, next: top } })).then((r) => {
      const ok = r.ok && r.body && r.body.view, wait = (ms) => Math.max(0, ms - (Date.now() - t0));
      setBusy(false);
      if (!ok) { finish(); failed(r); return; }
      const { view: v, game: g } = r.body;
      if (rd.attack === "rewind") { later(wait(RW.clock), () => { putGame(g); lastSans.current = sansOf(g); runRewind(v, g, false, (gone && gone.cards) || []); }); return; }
      later(wait(REVEAL_MS * 0.6), () => { if (rd.attack) fx("warn"); putGame(g); lastSans.current = sansOf(g).slice(0, plyOf(v.fen)); commit(v, g); });
      later(wait(REVEAL_MS), finish);
    });
    return true;
  };
  const locked = !!(view && view.lock && view.lock[myColor]), swap = dmSwapInfo(view ? (view.swaps || 0) + waiting.size : Infinity, locked);
  const [ending, setEnding] = useState(false);   // ending: 완료를 서버에 알리는 중 — 그동안은 새 교체를 시작하지 않는다
  const canSwap = !!view && !ending && !finished && !busy && !rew && !(playing && turn === myColor);
  // (v0.9.2, 사용자 요청) 교체를 빠르게 — 요청은 한 번에 하나만 보내고, 그동안 누른 카드는 모아서 다음 요청에 함께 보낸다. 따로 보내면 서버에서 서로 부딪쳐(stale) 다시 읽느라 더 늦다.
  const swapQ = useRef([]), swapJob = useRef(null), swapUsed = useRef(null), engRef = useRef(eng), selRef = useRef(sel); engRef.current = eng; selRef.current = sel;
  const pumpSwaps = async () => {
    while (swapQ.current.length) {
      const cur = viewRef.current, u = swapUsed.current, used = u && u.seq > cur.seq && u.fen === cur.fen ? u.swaps : cur.swaps || 0;   // 연출 중이면 방금 받은 응답이 화면 상태보다 새것이다
      const ids = swapQ.current.splice(0, Math.max(1, dmSwapInfo(used).cards));   // 서버는 한 요청에 한 기회의 남은 장수까지만 받는다
      const r = await deckmateAction("dm_swap", id, ids, { top: { now: engRef.current.peek(cur.fen, myColor) }, keep: selRef.current }), v = r.ok && r.body && r.body.view;
      if (!v) { swapQ.current = []; setWaiting(NO_WAIT); failed(r); break; }
      swapUsed.current = v;
      setWaiting((w) => new Set([...w].filter((x) => !ids.includes(x))));
      presentRef.current(v, r.body.game);
    }
  };
  const swapCard = (card) => {
    if (!canSwap || swap.cards <= 0 || waiting.has(card.id)) return;
    fx("card"); setWaiting((w) => new Set([...w, card.id]));
    swapQ.current.push(card.id);
    if (!swapJob.current) swapJob.current = pumpSwaps().finally(() => { swapJob.current = null; });
  };
  // 교체 버튼을 누르는 순간 서버를 깨워 로그인과 손패를 미리 확인하게 한다 — 카드를 고르는 사이에 끝나, 카드를 누르면 저장만 기다린다
  const swapStart = () => { if (!swapJob.current) deckmateAction("dm_sync", id); };
  // 완료 — 보내 둔 교체가 모두 반영된 뒤에 알린다(완료가 먼저 닿으면 늦은 교체가 다음 기회를 쓴다)
  const swapDone = async () => {
    setEnding(true);
    await swapJob.current;
    const r = await deckmateAction("dm_swap_done", id, [], { top: { now: engRef.current.peek(viewRef.current.fen, myColor) }, keep: selRef.current });
    setEnding(false);
    if (r.ok && r.body && r.body.view) present(r.body.view, r.body.game); else pull();
  };
  const emoteAt = useRef(0);
  const emote = (code) => { if (Date.now() - emoteAt.current < 1100) return; emoteAt.current = Date.now(); setMyEmote((e) => ({ code, n: ((e && e.n) || 0) + 1 })); deckmateAction("dm_emote", id, [], { code }); };

  const boardRef = useRef(null);
  const fit = useTableFit();
  // 마지막 수의 연출이 끝난 뒤 결과 카드 — 상태를 끝내 못 읽어도 3초 뒤에는 보여 준다
  const [late, setLate] = useState(false);
  useEffect(() => { if (!finished) return undefined; const x = setTimeout(() => setLate(true), 3000); return () => clearTimeout(x); }, [finished]);
  const ended = finished && !playing && !reveal && (late || (!!view && plyOf(view.fen) >= sans.length));
  const kingSq = kingSqOf(chess), canPlay = !myTurn || playable.length > 0, mineNow = turn === myColor && !finished && !!view;
  const winner = game.status === "white_won" ? "w" : game.status === "black_won" ? "b" : null, reason = String(game.result_reason || "").replace(/^dm_/, "");
  return (
    <DmLayout fit={fit} log={sans.map((e) => e.san)}
      opp={{ name: (opp && opp.name) || t("상대"), photo: opp && opp.photo, color: oppColor, active: !!view && !mineNow && !finished, clock: mineNow ? null : clock, count: view ? view.opp_hand : 14, bans: view && view.bans && view.bans[oppColor], lock: !!(view && view.lock && view.lock[oppColor]), emote: view && view.emote && view.emote[oppColor] }}
      me={{ name: t("나"), color: myColor, active: mineNow, clock: mineNow ? clock : null }}
      info={{ phase: view ? dmPhase(view.fen, plyOf(view.fen)) : "opening", moveNo: Math.floor((view ? plyOf(view.fen) : 0) / 2) + 1, warn: !!msg || (!!kingSq && mineNow) || !canPlay,
        msg: msg || (mineNow ? dmTurnHint({ inCheck: !!kingSq, swapsLeft: swap.rounds, locked, canPlay, myBan, attacked: view.attacked }) : view && !finished ? t("상대 차례") : "") }}
      banner={mineNow && !playing && !reveal ? { key: "t" + plyOf(view.fen) + (view.attacked ? "x" : ""), text: view.attacked ? t("추가 턴") : t("내 차례") } : null}
      board={<div ref={boardRef}>
        {pieces ? <DmBoard sfx pieces={pieces} size={fit.board} flip={myColor === "b"} last={last} checkSq={rew ? null : kingSq} preview={previewOf(rew ? null : read, true)} slow={!!rew} />
          : <div style={{ width: fit.board, height: fit.board, display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(250,242,226,.7)", fontWeight: 800, fontSize: 13 }}>{t("카드를 섞는 중…")}</div>}
        <DmReveal reveal={reveal} cardW={fit.cardW} /><DmRewind rew={rew} cardW={fit.cardW} board={fit.board} /></div>}
      hand={ended ? <Result mode="pvp" color={myColor} winner={winner} aborted={game.status === "aborted"} reason={reason} detail={reason === "limit" && view ? limitText(view.fen) : null} game={game} opp={opp} sans={sans.map((e) => e.san)} onReview={onReview} onExit={onExit} />
        : <DmHandArea owner={myColor} hand={hand} sel={sel} setSel={setSel} setPick={setPick} myTurn={myTurn} canPick={canPick} cardW={fit.cardW} read={read} onPlay={playMine} onSwapCard={swapCard} onSwapStart={swapStart} onSwapDone={swapDone} swap={swap} canSwap={canSwap} locked={locked} oppTurn={!!view && turn !== myColor}
          bans={st ? banMap(st, myColor) : {}} attackWait={ctx.wait || 0} hint={hint} boardRef={boardRef} waiting={waiting} onEmote={emote} myEmote={myEmote} />} />
  );
}

// play.jsx가 지연 로딩하는 진입점 — mode: "bot" | "local"(한 기기로 둘이, v0.8.9) | "pvp"(v0.8.7)
export default function DeckmateScreen({ mode, ...p }) {
  if (mode === "pvp") return <DeckmatePvpGame {...p} />;
  return <DeckmateBotGame {...p} local={mode === "local"} />;
}
