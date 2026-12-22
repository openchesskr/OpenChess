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
import { RefreshCw, Play as PlayIcon, SkipForward, X, ArrowUpDown } from "../components/ocIcons.jsx";
import { fx, fxSeq, buzz } from "../lib/minigameFx.js";
import PUZZLE_PATH from "../data/puzzlePath.json";
import { useRealtimeTable } from "./common.jsx";
import { sbRpc, sbSelect, deckmateAction } from "../lib/supabaseClient.js";
import {
  DM_SWAP_MAX, DM_PLY_LIMIT, DM_WILD, DM_BAN, dmBanFor, dmReadBan, dmBookSan, dmSwapsLeft, DM_SWAPS_PER_TURN, dmPhase, dmPlayable, dmCardKind, dmReadCombo, dmBotTurn, DM_BOT_LEVELS, dmInitState, dmStep, dmMaterial,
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
      {mateSq && <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ position: "absolute", zIndex: 3, left: vc(sqRC(mateSq)[1]) * cell + cell * 0.55, top: vr(sqRC(mateSq)[0]) * cell - cell * 0.1, padding: "1px 6px", borderRadius: 6, background: T.blunder, color: "#fff", fontWeight: 900, fontSize: Math.max(11, cell * 0.3), fontFamily: SITE_FONT, boxShadow: "0 2px 6px rgba(0,0,0,.5)" }}>#</motion.span>}
    </div>
  );
}

// ── 카드 ──
// deal: { dx, i } — 덱 더미 쪽(dx px 왼쪽)에서 i번째로 날아오는 새 카드(v0.8.7 연출)
function DmCard({ card, w, onClick, selected, disabled, back, deal, layoutId, order, dim }) {
  const book = !back && dmCardKind(card.ch) === "book", ban = !back && card.ch === DM_BAN;
  const st = back || book || ban ? null : CARD_STYLE[dmCardKind(card.ch)];
  const label = back ? "" : book ? (dmBookSan(card.ch) ? t("이론 카드 {0}", dmBookSan(card.ch)) : t("이론 카드")) : ban ? t("금지 카드") : card.ch === DM_WILD ? "?" : card.ch;
  return (
    <motion.button type="button" layoutId={layoutId} onClick={onClick} disabled={disabled || !onClick} aria-label={back ? t("카드 뒷면") : label} aria-pressed={onClick ? !!selected : undefined}
      initial={deal ? { x: deal.dx, y: -w * 0.2, rotate: -28, opacity: 0, scale: 0.55 } : false} animate={{ x: 0, y: 0, rotate: 0, opacity: disabled ? 0.55 : 1, scale: 1 }}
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

// 기보 슬롯 + 손패 + 버튼 — 두 모드가 함께 쓴다
// 손패 정렬 순서 — 기물 → 열 → 행 → 기호 → 와일드(기보를 읽는 순서). 화면 표시만 바꾼다(카드 id는 그대로라 서버·규칙과 무관).
const DM_SORT_ORDER = "KQRBNabcdefgh12345678x+";
const DM_KIND_RANK = { book: 0, piece: 1, file: 2, rank: 3, sym: 4, wild: 5, ban: 6 };
const dmSortKey = (ch) => DM_KIND_RANK[dmCardKind(ch)] * 100 + Math.max(0, DM_SORT_ORDER.indexOf(ch));
const HAND_SORT_KEY = "oc.deckmate.handSort";
function loadHandSort() { try { return window.localStorage.getItem(HAND_SORT_KEY) !== "0"; } catch { return true; } }
function DmHandArea({ hand: rawHand, sel, setSel, myTurn, cardW, fresh, read, actions, deckCount, discardCount, comboHint, banned }) {
  const [sorted, setSorted] = useState(loadHandSort);
  const hand = useMemo(() => (sorted ? [...rawHand].sort((a, b) => dmSortKey(a.ch) - dmSortKey(b.ch)) : rawHand), [rawHand, sorted]);
  const toggleSort = () => setSorted((v) => { try { window.localStorage.setItem(HAND_SORT_KEY, v ? "0" : "1"); } catch { } return !v; });
  const selCards = sel.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  const toggle = (id) => { fx("card"); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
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
          <div style={{ width: "100%", maxWidth: 560, borderRadius: 14, padding: "8px 10px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 10,
            background: good ? "linear-gradient(180deg, rgba(60,92,40,.38), rgba(20,12,6,.5))" : "linear-gradient(180deg, rgba(10,6,3,.55), rgba(36,21,11,.35))",
            boxShadow: "inset 0 2px 6px rgba(0,0,0,.55), inset 0 -1px 0 rgba(255,246,222,.06)" + (good ? ", 0 0 0 1px rgba(140,210,110,.55)" : ""), transition: "background 200ms, box-shadow 200ms" }}>
            <div role="list" aria-label={t("카드를 놓는 칸")} style={{ display: "flex", gap: Math.max(3, slotW * 0.08), alignItems: "center", flexShrink: 0 }}>
              {Array.from({ length: nSlots }, (_, i) => {
                const c = selCards[i];
                return (
                  <div key={i} role="listitem" style={{ position: "relative", width: slotW, aspectRatio: "22 / 31", flexShrink: 0 }}>
                    <div style={{ position: "absolute", inset: 0, opacity: c ? 0.55 : 1 }}><DeckCardSlot active={!c && i === selCards.length && myTurn} /></div>
                    {c && <div style={{ position: "absolute", inset: 0 }}><DmCard layoutId={"dm-" + c.id} card={c} w={slotW} order={i + 1} selected onClick={myTurn ? () => toggle(c.id) : null} /></div>}
                  </div>
                );
              })}
            </div>
            <div style={{ minWidth: 0, flex: 1, fontSize: 12, fontWeight: 800, lineHeight: 1.35, wordBreak: WORD_BREAK, color: !selCards.length || building ? "rgba(250,242,226,.55)" : good ? "#BFE6A8" : "#F2B8A8" }}>
              {!selCards.length ? comboHint : building ? t("이어서 도착 칸 카드를 고르세요") : good && read.ban ? t("상대 다음 수에 {0} 금지", read.banned.join(" ")) : good ? <>{read.move.san}{read.bonus ? <span style={{ color: "#F8E2A0" }}> {t("+{0}장 보너스", read.bonus)}</span> : null}</> : read ? REASON[read.reason]() : null}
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
                  {!picked && <DmCard layoutId={"dm-" + c.id} card={c} w={cardW} deal={dealing.includes(c.id) ? { dx: -(i * spread + cardW * 0.9), i: dealing.indexOf(c.id) } : null} onClick={myTurn ? () => toggle(c.id) : null} disabled={!myTurn} dim={!!(banned && banned.includes(c.ch))} />}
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
    const st = dmInitState();
    return { fen: st.fen, pieces: piecesOf(new Chess(st.fen)), piles: st.piles, drawn: [...st.piles.w.hand.map((c) => c.id)] };
  }, []);
  const [g, setG] = useState({ fen: init.fen, plies: 0, pieces: init.pieces, piles: init.piles, last: null, log: [], outcome: null, stats: { bonus: 0, swaps: 0 }, swapsThisTurn: 0 });
  const [sel, setSel] = useState([]);
  const [fresh, setFresh] = useState(() => new Set(init.drawn));
  const [reveal, setReveal] = useState(null);
  const [busy, setBusy] = useState(false);
  const chess = useMemo(() => new Chess(g.fen), [g.fen]);
  const turn = chess.turn();
  const myTurn = turn === ME && !g.outcome && !busy;
  const hand = g.piles.w.hand;
  const selChars = sel.map((id) => (hand.find((c) => c.id === id) || {}).ch).filter(Boolean);
  const phase = dmPhase(g.fen, g.plies), bans = g.piles.bans || {};
  const myBan = dmBanFor({ fen: g.fen, piles: g.piles }, ME), banUsed = !!(bans[BOT] && bans[BOT].length && turn === ME);
  const read = dmReadSel(chess, selChars, phase, myBan, banUsed);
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
      if (side === ME) setFresh(new Set(r.drawn));
      const stats = side === ME ? { bonus: prev.stats.bonus + r.bonus, swaps: prev.stats.swaps + (kind === "swap" ? 1 : 0) } : prev.stats;
      return { ...prev, fen: r.state.fen, plies: prev.plies + (r.turn ? 1 : 0), pieces, last, log, piles: r.state.piles, outcome: r.outcome, stats, swapsThisTurn: r.state.swaps, acts: (prev.acts || 0) + 1 };
    });
  }, []);

  const playMine = () => {
    if (!myTurn || !read || !read.ok) return;
    const cards = sel.map((id) => hand.find((c) => c.id === id));
    setBusy(true); setSel([]);
    setReveal(read.ban ? { key: "m" + g.plies + "ban", by: "me", cards, text: t("{0} 금지", read.banned.join(" ")), sub: t("상대 다음 수") }
      : { key: "m" + g.plies, by: "me", cards, text: read.move.san, sub: read.bonus ? t("+{0}장 보너스", read.bonus) : null });
    fx("whoosh");
    later(REVEAL_MS * 0.6, () => applyTurn(ME, read.ban ? "ban" : "play", cards));
    later(REVEAL_MS, () => { setReveal(null); setBusy(false); });
  };
  const swapMine = () => {
    if (!myTurn || !sel.length || sel.length > DM_SWAP_MAX || !dmSwapsLeft(g.swapsThisTurn)) return;
    const cards = sel.map((id) => hand.find((c) => c.id === id));
    setSel([]);
    applyTurn(ME, "swap", cards);
  };
  // 봇 차례
  useEffect(() => {
    if (turn !== BOT || g.outcome || busy) return undefined;
    const id = setTimeout(() => {
      const bb = g.piles.bans || {};
      const bt = dmBotTurn(g.fen, g.piles.b.hand, level, Math.random, { plies: g.plies, banned: dmBanFor({ fen: g.fen, piles: g.piles }, BOT), banUsed: !!(bb[ME] && bb[ME].length) });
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
    if (onResult) onResult(g.outcome.winner === ME ? "win" : g.outcome.winner === BOT ? "lose" : "draw");
  }, [g.outcome]);   // eslint-disable-line react-hooks/exhaustive-deps

  const fit = useTableFit();
  if (g.outcome && !reveal) {
    const o = g.outcome, res = o.winner === ME ? "win" : o.winner === BOT ? "lose" : "draw";
    const why = o.reason === "mate" ? t("체크메이트") : o.reason === "limit" ? t("{0}수 제한: 기물 점수 {1} 대 {2}", DM_PLY_LIMIT / 2, o.score.w, o.score.b) : o.reason === "stalemate" ? t("스테일메이트") : o.reason === "nomove" ? t("교체를 다 써도 둘 수 있는 수가 없음") : o.reason === "nomove_check" ? t("교체를 다 써도 체크를 막지 못함") : t("무승부 규칙");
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
        <DmBoard sfx pieces={g.pieces} size={fit.board} last={g.last} checkSq={kingSq} preview={read && read.ok ? { from: read.move.from, to: read.move.to, ok: true } : null} />
        <DmReveal reveal={reveal} cardW={fit.cardW * 0.8} />
        <AnimatePresence>{turn === BOT && !reveal && !g.outcome && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: "absolute", left: "50%", top: 10, transform: "translateX(-50%)", zIndex: 4, padding: "4px 12px", borderRadius: 999, background: "rgba(20,12,6,.8)", border: "1px solid rgba(232,196,106,.45)", fontSize: 12, fontWeight: 800, color: T.brassHi }}>{t("봇이 카드를 고르는 중")}</motion.div>
        )}</AnimatePresence>
      </div>
      </div>
      {/* 차례 안내 */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap", fontSize: 12, fontWeight: 800, color: inCheck && turn === ME ? "#F2B8A8" : "rgba(250,242,226,.75)", minHeight: 16 }}>
        <DmPhaseBadge phase={dmPhase(g.fen, g.plies)} />
        {turn === ME && !g.outcome ? dmTurnHint({ inCheck, sel, swapsLeft: dmSwapsLeft(g.swapsThisTurn), canPlay: dmPlayable(chess, hand, myBan).length > 0, myBan, oppBan: bans[BOT] }) : ""}
      </div>
      <DmHandArea hand={hand} sel={sel} setSel={setSel} myTurn={myTurn} cardW={fit.cardW} fresh={fresh} read={read} deckCount={g.piles.w.deck.length} discardCount={g.piles.w.discard.length} banned={turn === ME ? myBan : null}
        comboHint={t("카드를 눌러 기보 만들기 (예: N f 3)")}
        actions={<>
          <DmButton Icon={RefreshCw} onClick={swapMine} disabled={!myTurn || !sel.length || sel.length > DM_SWAP_MAX || !dmSwapsLeft(g.swapsThisTurn)}>{t("교체({0}/{1})", dmSwapsLeft(g.swapsThisTurn), DM_SWAPS_PER_TURN)}</DmButton>
          <DmButton Icon={PlayIcon} primary onClick={playMine} disabled={!myTurn || !read || !read.ok}>{read && read.ban ? t("금지하기") : t("내기")}</DmButton>
        </>} />
    </DmTable>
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
          {pieces ? <DmBoard sfx pieces={pieces} size={fit.board} flip={myColor === "b"} last={last} checkSq={kingSq} preview={read && read.ok ? { from: read.move.from, to: read.move.to, ok: true } : null} />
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
          {msg || (turn === myColor && !finished && view ? dmTurnHint({ inCheck, sel, swapsLeft: dmSwapsLeft(view.swaps), canPlay: dmPlayable(chess, hand, myBan).length > 0, myBan, oppBan: vBans[oppColor] }) : "")}
        </span>
        <span style={{ fontSize: 11, fontWeight: 900, padding: "3px 9px", borderRadius: 999, background: "rgba(232,196,106,.14)", border: "1px solid rgba(232,196,106,.4)", color: T.brassHi, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{t("{0}수", Math.floor(sans.length / 2) + 1)} / {DM_PLY_LIMIT / 2}</span>
        {clockChip(myColor)}
      </div>
      <DmHandArea hand={hand} sel={sel} setSel={setSel} myTurn={myTurn} cardW={fit.cardW} fresh={fresh} read={read} deckCount={view ? view.deck : null} discardCount={view ? view.discard : null} banned={turn === myColor ? myBan : null}
        comboHint={t("카드를 눌러 기보 만들기 (예: N f 3)")}
        actions={<>
          <DmButton Icon={RefreshCw} onClick={swapMine} disabled={!myTurn || !sel.length || sel.length > DM_SWAP_MAX || !view || !dmSwapsLeft(view.swaps)}>{t("교체({0}/{1})", view ? dmSwapsLeft(view.swaps) : 0, DM_SWAPS_PER_TURN)}</DmButton>
          <DmButton Icon={PlayIcon} primary onClick={playMine} disabled={!myTurn || !read || !read.ok}>{read && read.ban ? t("금지하기") : t("내기")}</DmButton>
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
// play.jsx가 지연 로딩하는 진입점 — mode: "bot" | "rush" | "pvp"(v0.8.7)
export default function DeckmateScreen({ mode, ...p }) {
  if (mode === "pvp") return <DeckmatePvpGame {...p} />;
  return mode === "rush" ? <DeckmateRushGame {...p} /> : <DeckmateBotGame {...p} />;
}
