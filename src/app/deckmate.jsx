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
import { t, WORD_BREAK } from "../lib/i18n.js";
import { PieceGlyph, SkinContext } from "../components/pieces.jsx";
import { SITE_FONT } from "../components/engineLines.jsx";
import { DeckCardFace, DeckCardBack, DeckBookFace, DeckCardSlot, DeckBanFace } from "../components/deckmateAnim.jsx";
import { RefreshCw, Play as PlayIcon, ArrowUpDown, Lightbulb } from "../components/ocIcons.jsx";
import { fx, fxSeq, buzz } from "../lib/minigameFx.js";
import { useRealtimeTable } from "./common.jsx";
import { sbRpc, sbSelect, deckmateAction } from "../lib/supabaseClient.js";
import {
  DM_SWAP_MAX, DM_PLY_LIMIT, DM_WILD, DM_BAN, dmBanFor, dmReadBan, dmBookSan, dmSwapsLeft, DM_SWAPS_PER_TURN, dmPhase, dmPlayable, dmCardKind, dmReadCombo, dmBotTurn, DM_BOT_LEVELS, dmInitState, dmStep, dmMaterial,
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
// deal: { dx, i } — 덱 더미 쪽(dx px 왼쪽)에서 i번째로 날아오는 새 카드(v0.8.7 연출)
// rise: 아래에서 솟아 들어오는 카드(한 기기로 둘이 — 화면이 거꾸로 돌면 layoutId 이동이 반대로 날아가 쓰지 않는다)
function DmCard({ card, w, onClick, selected, disabled, back, deal, rise, layoutId, order, dim }) {
  const book = !back && dmCardKind(card.ch) === "book", ban = !back && card.ch === DM_BAN;
  const st = back || book || ban ? null : CARD_STYLE[dmCardKind(card.ch)];
  const label = back ? "" : book ? (dmBookSan(card.ch) ? t("이론 카드 {0}", dmBookSan(card.ch)) : t("이론 카드")) : ban ? t("금지 카드") : card.ch === DM_WILD ? "?" : card.ch;
  return (
    <motion.button type="button" layoutId={layoutId} onClick={onClick} disabled={disabled || !onClick} aria-label={back ? t("카드 뒷면") : label} aria-pressed={onClick ? !!selected : undefined}
      initial={deal ? { x: deal.dx, y: -w * 0.2, rotate: -28, opacity: 0, scale: 0.55 } : rise ? { x: 0, y: w * 1.3, rotate: 10, opacity: 0, scale: 1.15 } : false} animate={{ x: 0, y: 0, rotate: 0, opacity: disabled ? 0.55 : 1, scale: 1 }}
      whileHover={onClick && !disabled ? { y: -8 } : undefined} whileTap={onClick && !disabled ? { scale: 0.94 } : undefined}
      transition={{ type: "spring", stiffness: 420, damping: 30, delay: deal ? 0.08 + deal.i * 0.075 : 0 }}
      style={{ position: "relative", width: w, aspectRatio: "22 / 31", padding: 0, border: "none", background: "transparent", cursor: onClick && !disabled ? "pointer" : "default", flexShrink: 0, filter: selected ? "drop-shadow(0 0 7px rgba(232,196,106,.95))" : "drop-shadow(0 3px 4px rgba(20,12,6,.45))" }}>
      {back ? <DeckCardBack /> : book ? <DeckBookFace san={dmBookSan(card.ch)} /> : ban ? <DeckBanFace /> : <DeckCardFace label={label} tone={st.tone} ink={st.ink} accent={st.accent} front={card.ch === DM_WILD} />}
      {dim && <span aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: w * 0.12, background: "rgba(120,30,24,.45)", mixBlendMode: "multiply" }} />}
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
                {reveal.swap ? <DeckCardBack /> : dmCardKind(c.ch) === "book" ? <DeckBookFace san={dmBookSan(c.ch)} /> : c.ch === DM_BAN ? <DeckBanFace /> : <DeckCardFace label={c.ch === DM_WILD ? "?" : c.ch} {...CARD_STYLE[dmCardKind(c.ch)]} front={c.ch === DM_WILD} />}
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
    const byMove = new Map(); for (const p of playable) { const k = p.move.from + p.move.to; byMove.set(k, [...(byMove.get(k) || []), p]); }   // 같은 수를 이론 카드로도 글자 카드로도 만들 수 있으면 둘 중 하나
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
// 기보 슬롯 + 손패 + 버튼 — 세 모드(봇·한 기기로 둘이·실시간 대전)가 함께 쓴다. flat: 화면이 돌아가는 모드(카드 이동을 제자리 연출로)
// 손패 정렬 순서 — 기물 → 열 → 행 → 기호 → 와일드(기보를 읽는 순서). 화면 표시만 바꾼다(카드 id는 그대로라 서버·규칙과 무관).
const DM_SORT_ORDER = "KQRBNabcdefgh12345678x+";
const DM_KIND_RANK = { book: 0, piece: 1, file: 2, rank: 3, sym: 4, wild: 5, ban: 6 };
const dmSortKey = (ch) => DM_KIND_RANK[dmCardKind(ch)] * 100 + Math.max(0, DM_SORT_ORDER.indexOf(ch));
const HAND_SORT_KEY = "oc.deckmate.handSort";
function loadHandSort() { try { return window.localStorage.getItem(HAND_SORT_KEY) !== "0"; } catch { return true; } }
function DmHandArea({ hand: rawHand, sel, setSel, myTurn, cardW, fresh, read, actions, deckCount, discardCount, comboHint, banned, hint, flat }) {
  const [sorted, setSorted] = useState(loadHandSort);
  const hand = useMemo(() => (sorted ? [...rawHand].sort((a, b) => dmSortKey(a.ch) - dmSortKey(b.ch)) : rawHand), [rawHand, sorted]);
  const toggleSort = () => setSorted((v) => { try { window.localStorage.setItem(HAND_SORT_KEY, v ? "0" : "1"); } catch { } return !v; });
  const selCards = sel.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  const toggle = (id) => { fx("card"); if (hint) hint.stop(); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  // (v0.8.7 BUG-264) 카드 간격은 손패 칸의 실제 폭으로 — 예전엔 520px 고정 기준이라 좁은 휴대폰에서 끝 카드가 버린 더미·화면 밖으로 넘쳤다
  const [fanRef, fan] = useBoxSize({ w: 520, h: 100 });
  const n = hand.length, fanDrop = ((n - 1) / 2) ** 2 * 1.6, spread = n > 1 ? Math.max(cardW * 0.3, Math.min(cardW * 0.92, (fan.w - cardW * 1.1) / (n - 1))) : 0;
  // 새로 받은 카드는 한 번만 덱에서 날아온다(선택했다 되돌린 카드가 다시 날아오지 않게) + 장수만큼 카드 소리
  const dealtRef = useRef(new Set());
  const dealing = hand.filter((c) => fresh.has(c.id) && !dealtRef.current.has(c.id)).map((c) => c.id);
  const dealKey = dealing.join(",");
  useEffect(() => {
    if (!dealing.length) return;
    dealing.forEach((id) => dealtRef.current.add(id));
    fxSeq("deal", dealing.length, 75);
  }, [dealKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      {/* 기보 슬롯 — (v0.8.7, 사용자 요청) 카드 모양으로 파인 빈칸들. 고른 카드가 순서대로 들어가고, 다음 칸은 금빛으로 빛난다.
           칸 수: 고른 카드 + 1(다음 자리), 최소 4칸·최대 7칸(Qh4xe1+처럼 가장 긴 기보) */}
      {(() => {
        const slotW = cardW * 0.72, nSlots = Math.min(7, Math.max(4, selCards.length + 1));
        const good = !!(read && read.ok);
        // (v0.8.7 BUG-272) 아직 만드는 중인 기보(B, Bd처럼 도착 칸 앞까지)는 오류가 아니라 안내로 — 예전엔 "기보 순서가 아님"이 빨갛게 떴다
        const core = selCards.map((c) => c.ch).filter((ch) => ch !== "x" && ch !== "+").join("");
        const building = !!(read && read.reason === "form" && /^[KQRBN?]?[a-h?]?[1-8?]?[a-h?]?$/.test(core));
        return (
          <div style={{ position: "relative", overflow: "hidden", width: "100%", maxWidth: 560, borderRadius: 14, padding: "8px 10px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 10,
            background: good ? "linear-gradient(180deg, rgba(60,92,40,.38), rgba(20,12,6,.5))" : "linear-gradient(180deg, rgba(10,6,3,.55), rgba(36,21,11,.35))",
            boxShadow: "inset 0 2px 6px rgba(0,0,0,.55), inset 0 -1px 0 rgba(255,246,222,.06)" + (good ? ", 0 0 0 1px rgba(140,210,110,.55)" : ""), transition: "background 200ms, box-shadow 200ms" }}>
            {/* 가능한 수가 완성되면 금빛 빛줄기가 칸을 한 번 훑고 지나간다 */}
            {hint && hint.done && <motion.span key={"sweep" + hint.key} aria-hidden="true" initial={{ x: "-120%" }} animate={{ x: "420%" }} transition={{ duration: 0.7, delay: 0.12, ease: "easeOut" }}
              style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "30%", background: "linear-gradient(100deg, rgba(248,226,160,0), rgba(248,226,160,.5), rgba(248,226,160,0))", pointerEvents: "none", zIndex: 2 }} />}
            <div role="list" aria-label={t("카드를 놓는 칸")} style={{ display: "flex", gap: Math.max(3, slotW * 0.08), alignItems: "center", flexShrink: 0 }}>
              {Array.from({ length: nSlots }, (_, i) => {
                const c = selCards[i];
                return (
                  <div key={i} role="listitem" style={{ position: "relative", width: slotW, aspectRatio: "22 / 31", flexShrink: 0 }}>
                    <div style={{ position: "absolute", inset: 0, opacity: c ? 0.55 : 1 }}><DeckCardSlot active={!c && i === selCards.length && myTurn} /></div>
                    {c && <motion.div style={{ position: "absolute", inset: 0 }} animate={hint && hint.done ? { y: [0, -slotW * 0.16, 0], scale: [1, 1.08, 1] } : { y: 0, scale: 1 }} transition={{ duration: 0.42, delay: hint && hint.done ? 0.12 + i * 0.07 : 0 }}><DmCard key={c.id} layoutId={flat ? undefined : "dm-" + c.id} rise={flat} card={c} w={slotW} order={i + 1} selected onClick={myTurn ? () => toggle(c.id) : null} /></motion.div>}
                  </div>
                );
              })}
            </div>
            <div style={{ minWidth: 0, flex: 1, fontSize: 12, fontWeight: 800, lineHeight: 1.35, wordBreak: WORD_BREAK, color: !selCards.length || building ? "rgba(250,242,226,.55)" : good ? "#BFE6A8" : "#F2B8A8" }}>
              {hint && myTurn && (!selCards.length || hint.active) ? <DmHintBox hint={hint} read={read} /> : !selCards.length ? comboHint : building ? t("이어서 도착 칸 카드를 고르세요") : good && read.ban ? t("상대 다음 수에 {0} 금지", read.banned.join(" ")) : good ? <>{read.move.san}{read.bonus ? <span style={{ color: "#F8E2A0" }}> {t("+{0}장 보너스", read.bonus)}</span> : null}</> : read ? REASON[read.reason]() : null}
            </div>
            {rawHand.length > 1 && (
              <button type="button" onClick={toggleSort} aria-pressed={sorted} aria-label={t("카드 정렬")} title={t("카드 정렬")} className="press"
                style={{ alignSelf: "flex-start", flexShrink: 0, width: 28, height: 28, borderRadius: 8, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                  border: "1px solid " + (sorted ? T.brassHi : "rgba(232,196,106,.35)"), background: sorted ? "rgba(232,196,106,.18)" : "rgba(20,12,6,.55)", color: sorted ? T.brassHi : "rgba(250,242,226,.6)" }}>
                <ArrowUpDown size={14} />
              </button>
            )}
          </div>
        );
      })()}
      {/* 손패 + 덱·버린 더미 */}
      <div style={{ width: "100%", maxWidth: 600, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 8 }}>
        {deckCount != null && <DmPile count={deckCount} label={t("덱")} back w={cardW * 0.62} />}
        <div ref={fanRef} style={{ position: "relative", flex: 1, minWidth: 0, height: cardW * 1.41 + fanDrop + 10, display: "flex", justifyContent: "center" }}>
          <div style={{ position: "relative", width: spread * (n - 1) + cardW, height: "100%" }}>
            {hand.map((c, i) => {
              const picked = sel.includes(c.id);
              const mid = (n - 1) / 2, rot = (i - mid) * 4, dy = Math.abs(i - mid) * Math.abs(i - mid) * 1.6;
              return (
                <div key={c.id} style={{ position: "absolute", left: i * spread, bottom: 0, transition: "left 260ms cubic-bezier(.4,.1,.3,1)", transform: "translateY(" + (dy - fanDrop) + "px) rotate(" + rot + "deg)", transformOrigin: "50% 120%", zIndex: i, visibility: picked ? "hidden" : "visible" }}>
                  {!picked && <DmCard layoutId={flat ? undefined : "dm-" + c.id} card={c} w={cardW} deal={dealing.includes(c.id) ? { dx: -(i * spread + cardW * 0.9), i: dealing.indexOf(c.id) } : null} onClick={myTurn ? () => toggle(c.id) : null} disabled={!myTurn} dim={!!(banned && banned.includes(c.ch))} />}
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
  const selChars = sel.map((id) => (hand.find((c) => c.id === id) || {}).ch).filter(Boolean);
  const phase = dmPhase(g.fen, g.plies), bans = g.piles.bans || {};
  const myBan = dmBanFor({ fen: g.fen, piles: g.piles }, me), banUsed = !!(bans[foe] && bans[foe].length && turn === me);
  const read = dmReadSel(chess, selChars, phase, myBan, banUsed);
  const playable = useMemo(() => (myTurn ? dmPlayable(chess, hand, myBan) : []), [myTurn, chess, hand, (myBan || []).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hint = useDmHint({ playable, sel, setSel, myTurn });
  useEffect(() => { onStatusChange && onStatusChange(g.outcome ? "finished" : "active"); }, [g.outcome, onStatusChange]);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));

  // 한 차례 적용 — side가 cards로 move를 두거나(play) cards를 교체(swap). (v0.8.7) 규칙은 실시간 대전 서버와 같은 dmStep 하나로.
  const applyTurn = useCallback((side, kind, cards) => {
    setG((prev) => {
      const r = dmStep({ fen: prev.fen, piles: prev.piles, swaps: prev.swapsThisTurn }, prev.plies, side, kind, cards.map((c) => c.id));
      if (!r.ok) return prev;
      let { pieces, last, log } = prev;
      if (r.move) { pieces = applyMove(pieces, r.move); last = [r.move.from, r.move.to]; log = [...log, r.move.san]; }
      else if (r.turn) log = [...log, "…"];
      const mine = local || side !== BOT;
      if (mine) setFresh(new Set(r.drawn));
      const stats = mine ? { bonus: prev.stats.bonus + r.bonus, swaps: prev.stats.swaps + (kind === "swap" ? 1 : 0) } : prev.stats;
      return { ...prev, fen: r.state.fen, plies: prev.plies + (r.turn ? 1 : 0), pieces, last, log, piles: r.state.piles, outcome: r.outcome, stats, swapsThisTurn: r.state.swaps, acts: (prev.acts || 0) + 1 };
    });
  }, [local]);

  const playMine = () => {
    if (!myTurn || !read || !read.ok) return;
    const cards = sel.map((id) => hand.find((c) => c.id === id));
    setBusy(true); setSel([]);
    setReveal(read.ban ? { key: "m" + g.plies + "ban", by: "me", cards, text: t("{0} 금지", read.banned.join(" ")), sub: t("상대 다음 수") }
      : { key: "m" + g.plies, by: "me", cards, text: read.move.san, sub: read.bonus ? t("+{0}장 보너스", read.bonus) : null });
    fx("whoosh");
    later(REVEAL_MS * 0.6, () => applyTurn(me, read.ban ? "ban" : "play", cards));
    later(REVEAL_MS, () => { setReveal(null); setBusy(false); });
  };
  const swapMine = () => {
    if (!myTurn || !sel.length || sel.length > DM_SWAP_MAX || !dmSwapsLeft(g.swapsThisTurn)) return;
    const cards = sel.map((id) => hand.find((c) => c.id === id));
    setSel([]);
    applyTurn(me, "swap", cards);
  };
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
      setBusy(true);
      if (bt.kind === "ban") {
        const chars = bt.cards.filter((c) => c.ch !== DM_BAN).map((c) => c.ch);
        setReveal({ key: "b" + g.plies + "ban", by: "bot", cards: bt.cards, text: t("{0} 금지", chars.join(" ")), sub: t("내 다음 수") });
        timers.current.push(setTimeout(() => applyTurn(BOT, "ban", bt.cards), REVEAL_MS * 0.6));
      } else if (bt.kind === "play") {
        setReveal({ key: "b" + g.plies, by: "bot", cards: bt.cards, text: bt.move.san });
        timers.current.push(setTimeout(() => applyTurn(BOT, "play", bt.cards), REVEAL_MS * 0.6));
      } else {
        setReveal({ key: "b" + g.plies + "s" + g.swapsThisTurn, by: "bot", cards: bt.cards, swap: true, text: t("교체 {0}장", bt.cards.length), sub: null });
        timers.current.push(setTimeout(() => applyTurn(BOT, "swap", bt.cards), REVEAL_MS * 0.6));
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

  const fit = useTableFit();
  if (g.outcome && !reveal) {
    const o = g.outcome, res = local ? (o.winner ? "win" : "draw") : o.winner === "w" ? "win" : o.winner === BOT ? "lose" : "draw";
    const why = o.reason === "mate" ? t("체크메이트") : o.reason === "limit" ? t("{0}수 제한: 기물 점수 {1} 대 {2}", DM_PLY_LIMIT / 2, o.score.w, o.score.b) : o.reason === "stalemate" ? t("스테일메이트") : o.reason === "nomove" ? t("교체를 다 써도 둘 수 있는 수가 없음") : o.reason === "nomove_check" ? t("교체를 다 써도 체크를 막지 못함") : t("무승부 규칙");
    return <Result outcome={res} title={local && o.winner ? (o.winner === "w" ? t("백 승리") : t("흑 승리")) : undefined} scoreText={why} stats={[{ label: t("둔 수"), value: Math.ceil(g.plies / 2) }, { label: t("기호 보너스"), value: g.stats.bonus }, { label: t("교체"), value: g.stats.swaps }]}
      note={levelLabel ? t("봇 난이도: {0}", levelLabel) : null} onExit={onExit} onRematch={onRematch} />;
  }
  const inCheck = chess.inCheck();
  const kingSq = inCheck ? (chess.board().flat().find((p) => p && p.type === "k" && p.color === turn) || {}).square : null;
  const other = g.piles[foe];
  const table = (
    <DmTable tableRef={fit.ref}>
      {/* 상대 줄 */}
      <div style={{ width: "100%", maxWidth: 560, display: "flex", alignItems: "center", gap: 10, minHeight: 38 }}>
        <span style={{ fontSize: 12.5, fontWeight: 900, color: T.brassHi, whiteSpace: "nowrap" }}>{local ? (foe === "w" ? t("백") : t("흑")) : t("봇") + (levelLabel ? " " + levelLabel : "")}</span>
        <div style={{ position: "relative", flex: 1, height: 36 }}>
          {other.hand.map((c, i) => <span key={c.id} style={{ position: "absolute", top: 0, left: "calc(50% + " + (i - (other.hand.length - 1) / 2) * 15 + "px - 12px)", width: 25, transform: "rotate(" + (i - (other.hand.length - 1) / 2) * 5 + "deg)" }}><DeckCardBack /></span>)}
        </div>
        <span style={{ fontSize: 11, fontWeight: 800, color: "rgba(250,242,226,.65)", whiteSpace: "nowrap" }}>{t("덱")} {other.deck.length}</span>
        <span style={{ fontSize: 11, fontWeight: 900, padding: "3px 9px", borderRadius: 999, background: "rgba(232,196,106,.14)", border: "1px solid rgba(232,196,106,.4)", color: T.brassHi, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{t("{0}수", Math.floor(g.plies / 2) + 1)} / {DM_PLY_LIMIT / 2}</span>
      </div>
      {/* 보드 — 남는 높이를 다 차지하는 칸 가운데 */}
      <div ref={fit.slotRef} style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "relative" }}>
        <DmBoard sfx pieces={g.pieces} size={fit.board} flip={me === "b"} last={g.last} checkSq={kingSq} preview={previewOf(read, hint.done)} />
        <DmReveal reveal={reveal} cardW={fit.cardW * 0.8} />
        <AnimatePresence>{!local && turn === BOT && !reveal && !g.outcome && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: "absolute", left: "50%", top: 10, transform: "translateX(-50%)", zIndex: 4, padding: "4px 12px", borderRadius: 999, background: "rgba(20,12,6,.8)", border: "1px solid rgba(232,196,106,.45)", fontSize: 12, fontWeight: 800, color: T.brassHi }}>{t("봇이 카드를 고르는 중")}</motion.div>
        )}</AnimatePresence>
      </div>
      </div>
      {/* 차례 안내 */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap", fontSize: 12, fontWeight: 800, color: inCheck && turn === me ? "#F2B8A8" : "rgba(250,242,226,.75)", minHeight: 16 }}>
        <DmPhaseBadge phase={dmPhase(g.fen, g.plies)} />
        {local && <span style={{ fontWeight: 900, color: T.brassHi, whiteSpace: "nowrap" }}>{me === "w" ? t("백") : t("흑")}</span>}
        {turn === me && !g.outcome ? dmTurnHint({ inCheck, sel, swapsLeft: dmSwapsLeft(g.swapsThisTurn), canPlay: !myTurn || playable.length > 0, myBan, oppBan: bans[foe] }) : ""}
      </div>
      <DmHandArea hand={hand} sel={sel} setSel={setSel} myTurn={myTurn} cardW={fit.cardW} fresh={fresh} read={read} deckCount={g.piles[me].deck.length} discardCount={g.piles[me].discard.length} banned={turn === me ? myBan : null} hint={hint} flat={local}
        comboHint={t("카드를 눌러 기보 만들기 (예: N f 3, 폰은 e 4)")}
        actions={<>
          <DmButton Icon={RefreshCw} onClick={swapMine} disabled={!myTurn || !sel.length || sel.length > DM_SWAP_MAX || !dmSwapsLeft(g.swapsThisTurn)}>{t("교체({0}/{1})", dmSwapsLeft(g.swapsThisTurn), DM_SWAPS_PER_TURN)}</DmButton>
          <DmButton Icon={PlayIcon} primary onClick={playMine} disabled={!myTurn || !read || !read.ok}>{read && read.ban ? t("금지하기") : t("내기")}</DmButton>
        </>} />
    </DmTable>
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
  endgame: { c: "#E6A3A3", bg: "rgba(200,110,110,.14)", bd: "rgba(200,110,110,.5)", label: () => t("엔드게임"), tip: () => t("마지막 단계: 승진 줄 카드, K 카드, 만능 카드가 잘 나옴") },
};
function DmPhaseBadge({ phase }) {
  const p = DM_PHASE_STYLE[phase];
  return <span title={p.tip()} aria-label={p.label() + ": " + p.tip()} style={{ fontSize: 11, fontWeight: 900, padding: "3px 9px", borderRadius: 999, background: p.bg, border: "1px solid " + p.bd, color: p.c, whiteSpace: "nowrap", transition: "color .4s, background .4s, border-color .4s" }}>{p.label()}</span>;
}

// (v0.8.7) 차례 안내 — 패스가 없어 교체 횟수·마지막 교체 경고를 알려 준다
function dmTurnHint({ inCheck, sel, swapsLeft, canPlay, myBan, oppBan }) {
  if (sel.length > DM_SWAP_MAX) return t("교체는 한 번에 {0}장까지", DM_SWAP_MAX);
  if (myBan && myBan.length && canPlay && !inCheck) return t("상대가 {0} 금지: 이번 수의 기보에 쓸 수 없음", myBan.join(" "));
  if (oppBan && oppBan.length && canPlay && !inCheck) return t("{0} 금지를 걸었음: 이어서 수를 두세요", oppBan.join(" "));
  if (!canPlay && swapsLeft === 1) return inCheck ? t("마지막 교체: 그래도 체크를 막지 못하면 패배") : t("마지막 교체: 그래도 둘 수 있는 수가 없으면 무승부");
  if (!swapsLeft) return t("교체를 모두 씀: 손패로 수를 두세요");
  if (inCheck) return t("체크! 막는 수를 만들거나 교체하세요");
  return t("내 차례: 카드로 기보를 만들어 두세요");
}

// ═════════ 실시간 대전 ═════════
// (v0.8.7, 사용자 요청) 덱·손패는 서버만 안다(supabase-setup.sql deckmate_games). 이 화면은
//  · pvp_games 행(공개 기록 sans·시계·결과)을 실시간으로 받고, 바뀔 때마다 deckmate_view로 내 손패·장수만 다시 읽는다.
//  · 카드를 내거나 교체하면 서버(deckmateAction → api/pvp-finish.js dm_*)가 dmStep으로 검증해 반영한다. 화면은 낸 카드 연출만 먼저 보여 준다.
//  · 보드 기물은 새로 읽은 FEN과 맞춰 본다: 방금 공개 기록에 올라온 수를 적용해 맞으면 미끄러지게, 아니면(재접속 등) 그 FEN으로 다시 그린다.
const sigOf = (pieces) => pieces.map((p) => p.color + p.t + p.r + p.c).sort().join(",");
function fmtClock(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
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
    try { const v = await sbRpc("deckmate_view", { p_game_id: id }); if (v && v.seq >= viewSeq.current) { if (viewSeq.current < 0 && Array.isArray(v.hand)) setFresh(new Set(v.hand.map((c) => c.id))); viewSeq.current = v.seq; setView(v); } } catch { }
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
    if (!e || e.c === myColor) return;
    if (e.k === "play") { setReveal({ key: "o" + sans.length, by: "bot", cards: e.cards.map((ch, i) => ({ id: "o" + sans.length + "-" + i, ch })), text: e.san, sub: e.bonus ? t("+{0}장 보너스", e.bonus) : null }); fx("whoosh"); }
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
  const selChars = sel.map((cid) => (hand.find((c) => c.id === cid) || {}).ch).filter(Boolean);
  const oppColor = myColor === "w" ? "b" : "w", vBans = (view && view.bans) || {};
  const myBan = view ? dmBanFor({ fen: view.fen, piles: { bans: vBans } }, myColor) : null, banUsed = !!(vBans[oppColor] && vBans[oppColor].length);
  const read = view ? dmReadSel(chess, selChars, dmPhase(view.fen, sans.length), myBan, banUsed) : null;
  useEffect(() => { setSel((s) => s.filter((cid) => hand.some((c) => c.id === cid))); }, [view && view.seq]);   // eslint-disable-line react-hooks/exhaustive-deps
  const playable = useMemo(() => (myTurn ? dmPlayable(chess, hand, myBan) : []), [myTurn, chess, view && view.seq, (myBan || []).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hint = useDmHint({ playable, sel, setSel, myTurn });

  // 시계 — 서버 시계(white_ms·black_ms·clock_synced_at)와 차례(공개 기록 길이의 홀짝). 둘 쪽이 0에 닿으면 서버에 확인(pvp_check_flag).
  useEffect(() => { if (finished) return undefined; const iv = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(iv); }, [finished]);
  const moverW = sans.length % 2 === 0;
  const elapsed = finished ? 0 : Math.max(0, now - new Date(game.clock_synced_at).getTime());
  const clock = { w: game.white_ms == null ? null : game.white_ms - (moverW ? elapsed : 0), b: game.black_ms == null ? null : game.black_ms - (moverW ? 0 : elapsed) };
  const moverLeft = clock[moverW ? "w" : "b"];
  const flagAt = useRef(0);
  useEffect(() => {
    if (finished || moverLeft == null || moverLeft > 0 || now - flagAt.current < 2000) return;
    flagAt.current = now;
    sbRpc("pvp_check_flag", { p_game_id: id }).then((g) => { if (g && g.id) setGame(g); }).catch(() => { });
  }, [moverLeft != null && moverLeft <= 0, now]);   // eslint-disable-line react-hooks/exhaustive-deps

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
  const playMine = () => {
    if (!myTurn || !read || !read.ok) return;
    const cards = sel.map((cid) => hand.find((c) => c.id === cid));
    if (read.ban) act("dm_ban", cards, { key: "m" + sans.length + "ban", by: "me", cards, text: t("{0} 금지", read.banned.join(" ")), sub: t("상대 다음 수") });
    else act("dm_play", cards, { key: "m" + sans.length, by: "me", cards, text: read.move.san, sub: read.bonus ? t("+{0}장 보너스", read.bonus) : null });
  };
  const swapMine = () => {
    if (!myTurn || !sel.length || sel.length > DM_SWAP_MAX || !view || !dmSwapsLeft(view.swaps)) return;
    act("dm_swap", sel.map((cid) => hand.find((c) => c.id === cid)), null);
  };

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

  const clockChip = (c) => {
    const v = clock[c]; if (v == null) return null;
    const live = !finished && (moverW ? "w" : "b") === c, low = v < 30000;
    return <span style={{ fontSize: 12, fontWeight: 900, padding: "3px 9px", borderRadius: 999, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
      background: live ? (low ? "rgba(226,107,90,.3)" : "rgba(232,196,106,.24)") : "rgba(255,246,222,.06)", border: "1px solid " + (live ? (low ? "#E26B5A" : T.brassHi) : "rgba(232,196,106,.3)"), color: live ? (low ? "#F2B8A8" : "#F8E2A0") : "rgba(250,242,226,.55)" }}>{fmtClock(v)}</span>;
  };
  const oppHand = view ? view.opp_hand : 8;
  return (
    <DmTable tableRef={fit.ref}>
      {/* 상대 줄 */}
      <div style={{ width: "100%", maxWidth: 560, display: "flex", alignItems: "center", gap: 10, minHeight: 38 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0, maxWidth: "34%" }}>
          {opp && opp.photo ? <img src={opp.photo} alt="" style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover", flexShrink: 0, border: "1px solid rgba(232,196,106,.5)" }} /> : null}
          <span style={{ fontSize: 12.5, fontWeight: 900, color: T.brassHi, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{(opp && opp.name) || t("상대")}</span>
        </span>
        <div style={{ position: "relative", flex: 1, height: 36 }}>
          {Array.from({ length: oppHand }, (_, i) => <span key={i} style={{ position: "absolute", top: 0, left: "calc(50% + " + (i - (oppHand - 1) / 2) * 13 + "px - 12px)", width: 25, transform: "rotate(" + (i - (oppHand - 1) / 2) * 5 + "deg)" }}><DeckCardBack /></span>)}
        </div>
        <span style={{ fontSize: 11, fontWeight: 800, color: "rgba(250,242,226,.65)", whiteSpace: "nowrap" }}>{t("덱")} {view ? view.opp_deck : "-"}</span>
        {clockChip(oppColor)}
      </div>
      <div ref={fit.slotRef} style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "relative" }}>
          {pieces ? <DmBoard sfx pieces={pieces} size={fit.board} flip={myColor === "b"} last={last} checkSq={kingSq} preview={previewOf(read, hint.done)} />
            : <div style={{ width: fit.board, height: fit.board, display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(250,242,226,.7)", fontWeight: 800, fontSize: 13 }}>{t("카드를 섞는 중…")}</div>}
          <DmReveal reveal={reveal} cardW={fit.cardW * 0.8} />
          <AnimatePresence>{view && turn !== myColor && !reveal && !finished && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: "absolute", left: "50%", top: 10, transform: "translateX(-50%)", zIndex: 4, padding: "4px 12px", borderRadius: 999, background: "rgba(20,12,6,.8)", border: "1px solid rgba(232,196,106,.45)", fontSize: 12, fontWeight: 800, color: T.brassHi, whiteSpace: "nowrap" }}>{t("상대 차례")}</motion.div>
          )}</AnimatePresence>
        </div>
      </div>
      <div style={{ width: "100%", maxWidth: 560, display: "flex", alignItems: "center", gap: 8, minHeight: 22 }}>
        {view && <DmPhaseBadge phase={dmPhase(view.fen, sans.length)} />}
        <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 800, color: msg || (inCheck && turn === myColor) ? "#F2B8A8" : "rgba(250,242,226,.75)" }}>
          {msg || (turn === myColor && !finished && view ? dmTurnHint({ inCheck, sel, swapsLeft: dmSwapsLeft(view.swaps), canPlay: !myTurn || playable.length > 0, myBan, oppBan: vBans[oppColor] }) : "")}
        </span>
        <span style={{ fontSize: 11, fontWeight: 900, padding: "3px 9px", borderRadius: 999, background: "rgba(232,196,106,.14)", border: "1px solid rgba(232,196,106,.4)", color: T.brassHi, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{t("{0}수", Math.floor(sans.length / 2) + 1)} / {DM_PLY_LIMIT / 2}</span>
        {clockChip(myColor)}
      </div>
      <DmHandArea hand={hand} sel={sel} setSel={setSel} myTurn={myTurn} cardW={fit.cardW} fresh={fresh} read={read} deckCount={view ? view.deck : null} discardCount={view ? view.discard : null} banned={turn === myColor ? myBan : null} hint={hint}
        comboHint={t("카드를 눌러 기보 만들기 (예: N f 3, 폰은 e 4)")}
        actions={<>
          <DmButton Icon={RefreshCw} onClick={swapMine} disabled={!myTurn || !sel.length || sel.length > DM_SWAP_MAX || !view || !dmSwapsLeft(view.swaps)}>{t("교체({0}/{1})", view ? dmSwapsLeft(view.swaps) : 0, DM_SWAPS_PER_TURN)}</DmButton>
          <DmButton Icon={PlayIcon} primary onClick={playMine} disabled={!myTurn || !read || !read.ok}>{read && read.ban ? t("금지하기") : t("내기")}</DmButton>
        </>} />
    </DmTable>
  );
}

// play.jsx가 지연 로딩하는 진입점 — mode: "bot" | "local"(한 기기로 둘이, v0.8.9) | "pvp"(v0.8.7)
export default function DeckmateScreen({ mode, ...p }) {
  if (mode === "pvp") return <DeckmatePvpGame {...p} />;
  return <DeckmateBotGame {...p} local={mode === "local"} />;
}
