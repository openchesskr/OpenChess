// (v0.5.7 기능, 사용자 요청 "채팅을 실제 SNS 수준으로") 채팅 강화 화면 조각 — ChatPanel(src/App.jsx)이 가져다 쓴다.
//  1단계(메신저 기본기): 메시지 메뉴(반응·답장·복사·수정·삭제·신고), 반응 칩, 답장 인용, 신고 시트, 대화 검색
//  2단계(체스 특화): 텍스트 속 FEN/수순 미니 보드, "여기서 뭐 둘래?" 수 투표, 같이 보기(실시간 공동 분석) 보드
// 체스 보드는 앱의 Board(스킨·드래그 포함)를 그대로 쓰도록 prop(Board)으로 받는다 — App.jsx를 되부르는 순환 import를 피하려는 것.
import { chatBodyText } from "../lib/blindNotice.js";
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Reply, Copy, Flag, Search, X, Pencil, Trash2, Ban, BarChart3, Users, Cpu, ExternalLink, RotateCcw, Undo2, Plus, MoreVertical, Send, Brain, Dices } from "./ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { T } from "../lib/theme.js";
import { CHAT_CARD, ChatCardHead, ChatGoldMat, ChatGoldPanel } from "./chatShareCard.jsx";   // (v0.8.6) 채팅 공유 카드 통일 디자인
import { parseFenFull, replayFromFen, replaySans, boardFromSans, epTarget, fenLegalDests, buildSan, colorOfRoot, fenOfRoot } from "../lib/chessRules.js";
import { parsePgnSans, sanSequenceValid } from "../lib/pgn.js";
import { CHAT_REACTIONS, REPORT_REASONS, FEN_IN_TEXT, MOVETEXT_IN_TEXT, reportsForDev, reportSetStatus, moderate, userReport, chatBlockSet } from "../lib/chatApi.js";

import { fmtDate, fmtDateOnly, t, tx } from "../lib/i18n.js";
const menuBtn = { display: "flex", alignItems: "center", gap: 7, width: "100%", padding: "7px 9px", borderRadius: 7, background: "transparent", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700, color: T.ivory, textAlign: "left", whiteSpace: "nowrap" };
export const stop = (e) => e.stopPropagation();

// ---- 메시지 메뉴 — 위에 반응 줄, 아래에 동작 버튼. 말풍선이 없는 쪽(대화창 가운데 쪽)에 뜬다(위치는 호출부가 잡는다). ----
export const CHAT_MENU_W = 214;
export function ChatMsgMenu({ myReacts, onReact, onReply, onCopy, onForward, onEdit, onDelete, onReport, style }) {
  return (
    <div onMouseDown={stop} onTouchStart={stop} role="menu"
      style={{ position: "absolute", zIndex: 30, width: CHAT_MENU_W, padding: 6, borderRadius: 12, background: T.ebony2, border: "1px solid #000", boxShadow: "0 10px 24px -8px rgba(0,0,0,.6)", ...style }}>
      {onReact && (
        <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 2px 6px", borderBottom: onReply || onCopy || onForward || onEdit || onDelete || onReport ? "1px solid rgba(255,255,255,.08)" : "none", marginBottom: 4 }}>
          {CHAT_REACTIONS.map((e) => {
            const on = myReacts && myReacts.has(e);
            return (
              <button key={e} onClick={() => onReact(e)} aria-label={t("반응 {0}", e)} aria-pressed={!!on} className="press"
                style={{ width: 30, height: 30, borderRadius: 999, border: "none", cursor: "pointer", fontSize: 17, lineHeight: 1, background: on ? "rgba(196,154,80,.35)" : "transparent", padding: 0 }}>{e}</button>
            );
          })}
        </div>
      )}
      {onReply && <button onClick={onReply} className="press" style={menuBtn}>{tx("{0}답장", <Reply size={14} />)}</button>}
      {onCopy && <button onClick={onCopy} className="press" style={menuBtn}>{tx("{0}복사", <Copy size={14} />)}</button>}
      {onForward && <button onClick={onForward} className="press" style={menuBtn}>{tx("{0}전달", <Send size={14} />)}</button>}
      {onEdit && <button onClick={onEdit} className="press" style={menuBtn}>{tx("{0}수정", <Pencil size={14} />)}</button>}
      {onDelete && <button onClick={onDelete} className="press" style={{ ...menuBtn, color: "#F4A0A0" }}>{tx("{0}삭제", <Trash2 size={14} />)}</button>}
      {onReport && <button onClick={onReport} className="press" style={{ ...menuBtn, color: "#F4A0A0" }}>{tx("{0}신고", <Flag size={14} />)}</button>}
    </div>
  );
}

// ---- 반응 칩 — 이모지별로 묶어 개수 표시, 내가 단 것은 금색 테두리. 누르면 내 반응을 켜고 끈다. ----
export function ReactionChips({ list, myUid, onToggle, align = "flex-start", dense }) {
  const groups = useMemo(() => {
    const m = new Map();
    (list || []).forEach((r) => { const g = m.get(r.emoji) || { emoji: r.emoji, n: 0, mine: false }; g.n++; if (r.uid === myUid) g.mine = true; m.set(r.emoji, g); });
    return CHAT_REACTIONS.map((e) => m.get(e)).filter(Boolean);
  }, [list, myUid]);
  if (!groups.length) return null;
  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: align, marginTop: dense ? 0 : 3 }}>
      <AnimatePresence initial={false}>
        {groups.map((g) => (
          <motion.button key={g.emoji} layout initial={{ opacity: 0, transform: "scale(0.6)" }} animate={{ opacity: 1, transform: "scale(1)" }} exit={{ opacity: 0, transform: "scale(0.6)" }}
            transition={{ duration: 0.18 }} onClick={() => onToggle && onToggle(g.emoji, !g.mine)} className="press" aria-pressed={g.mine}
            style={{ display: "inline-flex", alignItems: "center", gap: 3, padding: "1px 7px", height: 22, borderRadius: 999, cursor: "pointer", fontSize: 12, fontWeight: 800, color: T.ink,
              background: g.mine ? "#F6E7C4" : "#fff", border: "1px solid " + (g.mine ? T.brass : "#E4D5B6"), boxShadow: dense ? "0 0 0 2px #FBF5E8, 0 1px 3px rgba(0,0,0,.15)" : "none" }}>
            <span style={{ fontSize: 13, lineHeight: 1 }}>{g.emoji}</span>{g.n > 1 && <span>{g.n}</span>}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

// 답장·검색 결과에 쓰는 한 줄 요약 — 특수 메시지는 종류 이름으로.
export function chatSnippet(m) {
  if (!m) return t("삭제된 메시지");
  if (m.body) { const s = chatBodyText(m.body); return s.length > 60 ? s.slice(0, 60) + "…" : s; }
  if (m.emoji) return t("이모티콘");
  if (m.puzzle_no != null) return t("퍼즐 #{0}", m.puzzle_no);
  if (m.review_id != null) return t("리뷰 공유");
  if (m.legacy_slot != null) return t("유산 공유");
  if (m.poll) return t("수 투표");
  if (m.cobo) return t("같이 보기 보드");
  if (m.quiz) return t("퀴즈");
  if (m.roulette) return t("오프닝 룰렛");
  return t("메시지");
}

// ---- 말풍선 위 답장 인용 — 누르면 원문으로 이동. ----
export function ReplyQuote({ target, authorName, mine, onJump }) {
  return (
    <button onClick={(e) => { e.stopPropagation(); onJump && onJump(); }} onMouseDown={stop} onTouchStart={stop} className="press"
      style={{ display: "block", maxWidth: "min(50vw, 300px)", textAlign: "left", margin: mine ? "0 0 3px auto" : "0 0 3px 0", padding: "4px 9px", borderRadius: 9, cursor: "pointer",
        background: "rgba(90,58,34,.07)", border: "none", borderLeft: "3px solid " + T.brass, color: T.inkSoft, fontSize: 10.5, lineHeight: 1.35 }}>
      <b style={{ color: T.ink, fontSize: 10 }}>{authorName}</b>
      <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{chatSnippet(target)}</span>
    </button>
  );
}

// ---- 입력창 위 "답장 중" 줄 ----
export function ReplyBar({ target, authorName, onCancel }) {
  return (
    <div className="flex items-center justify-between" style={{ gap: 8, marginBottom: 6, padding: "5px 10px", borderRadius: 8, background: "rgba(196,154,80,.12)", borderLeft: "3px solid " + T.brass }}>
      <span style={{ minWidth: 0, fontSize: 10.5, color: T.inkSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {tx("{0}{1}에게 답장, {2}", <Reply size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />, <b style={{ color: T.ink }}>{authorName}</b>, chatSnippet(target))}
      </span>
      <button onClick={onCancel} aria-label={t("답장 취소")} className="press" style={{ background: "none", border: "none", color: T.inkSoft, cursor: "pointer", padding: 0, flexShrink: 0 }}><X size={14} /></button>
    </div>
  );
}

// ---- 가운데 모달 틀(신고·투표 만들기 공통) ----
export function Sheet({ title, onClose, children, width = 360 }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} onMouseDown={stop} onTouchStart={stop}
      style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(10,6,3,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <motion.div initial={{ opacity: 0, transform: "translateY(10px) scale(0.97)" }} animate={{ opacity: 1, transform: "translateY(0px) scale(1)" }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
        onClick={stop} style={{ width: "100%", maxWidth: width, maxHeight: "90vh", overflowY: "auto", background: T.paper, borderRadius: 16, border: "1px solid #DCCBA8", padding: 16, boxShadow: "0 20px 50px -10px rgba(0,0,0,.6)" }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
          <span style={{ fontSize: 15, fontWeight: 800, color: T.ink }}>{title}</span>
          <button onClick={onClose} aria-label={t("닫기")} className="press" style={{ width: 28, height: 28, borderRadius: 8, border: "1px solid #000", background: T.ebony2, color: T.ivory, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={15} /></button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}
export const primaryBtn = (on = true) => ({ width: "100%", padding: "10px 0", borderRadius: 10, border: "none", fontWeight: 800, fontSize: 13, cursor: on ? "pointer" : "default", opacity: on ? 1 : 0.5, background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509" });

// ---- 신고 시트 — 사유 + 자세한 내용(선택) + "차단도 하기" ----
// note(v0.7.8): 맨 아래 안내 문구 — 소셜 탭 게시물 신고처럼 대화가 아닌 대상을 신고할 때 바꿔 준다
export function ReportSheet({ targetName, snippet, onSubmit, onClose, alreadyBlocked, note }) {
  // (v0.6.1, 사용자 요청) 사유를 체크박스로 여러 개 고를 수 있다 — 서버에는 "spam,abuse"처럼 쉼표로 이어 보낸다.
  const [reasons, setReasons] = useState([]);
  const toggleReason = (k) => setReasons((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  const [detail, setDetail] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(!alreadyBlocked);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const submit = async () => {
    if (!reasons.length || busy) return;
    setBusy(true); setMsg("");
    const r = await onSubmit(REPORT_REASONS.map((x) => x.key).filter((k) => reasons.includes(k)).join(","), detail.trim(), alsoBlock);
    setBusy(false);
    if (r && r.ok) onClose();
    else setMsg(r && r.error === "limit" ? t("오늘은 더 신고할 수 없음 (하루 20건)") : t("신고 전송 실패. 잠시 후 다시 시도"));
  };
  return (
    <Sheet title={t("{0}님 신고", (targetName))} onClose={onClose}>
      {snippet && <div style={{ fontSize: 11.5, color: T.inkSoft, padding: "7px 10px", borderRadius: 8, background: "#fff", border: "1px solid #E4D5B6", marginBottom: 10 }}>“{snippet}”</div>}
      <div style={{ fontSize: 11, fontWeight: 700, color: T.inkSoft, marginBottom: 6 }}>{t("신고 사유 (중복 선택 가능)")}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
        {REPORT_REASONS.map((r) => {
          const on = reasons.includes(r.key);
          return (
            <label key={r.key} className="press"
              style={{ display: "flex", alignItems: "center", gap: 9, textAlign: "left", padding: "9px 11px", borderRadius: 9, cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: T.ink, background: on ? "rgba(196,154,80,.2)" : "#fff", border: "1px solid " + (on ? T.brass : "#E4D5B6") }}>
              <input type="checkbox" checked={on} onChange={() => toggleReason(r.key)} style={{ width: 16, height: 16, accentColor: T.brass, flexShrink: 0, margin: 0 }} />{r.label}
            </label>
          );
        })}
      </div>
      <textarea value={detail} onChange={(e) => setDetail(e.target.value.slice(0, 500))} placeholder={t("자세한 내용(선택)")} rows={3}
        style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 9, border: "1px solid #C9B58C", background: "#fff", fontSize: 12, color: T.ink, resize: "vertical", fontFamily: "inherit", marginBottom: 8 }} />
      {!alreadyBlocked && (
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 700, color: T.ink, marginBottom: 12, cursor: "pointer" }}>
          <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />{t("이 사용자 차단 (게시물 숨김, 서로 연락 불가)")}</label>
      )}
      {msg && <p style={{ fontSize: 11.5, color: T.blunder, fontWeight: 700, margin: "0 0 8px" }}>{msg}</p>}
      <button onClick={submit} disabled={!reasons.length || busy} className="press" style={primaryBtn(!!reasons.length && !busy)}>{busy ? t("보내는 중…") : t("신고하기")}</button>
      <p style={{ fontSize: 10.5, color: T.inkSoft, margin: "8px 0 0", lineHeight: 1.5 }}>{note || t("신고한 메시지와 최근 대화는 검토를 위해 운영진에게 전달. 상대에게는 알리지 않음")}</p>
    </Sheet>
  );
}

// ---- (v0.9.5 BUG-368) 게시물에서 바로 차단 — 확인을 한 번 받는다(되돌리는 곳도 알려 준다) ----
export function BlockSheet({ myUid, targetUid, targetName, onClose }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async () => {
    setBusy(true); setFailed(false);
    const uid = typeof targetUid === "function" ? await targetUid() : targetUid;
    if (await chatBlockSet(myUid, uid, true)) { onClose(); return; }
    setBusy(false); setFailed(true);
  };
  return (
    <Sheet title={t("{0}님 차단", targetName)} onClose={onClose}>
      <p style={{ fontSize: 12.5, color: T.ink, margin: "0 0 12px", lineHeight: 1.6 }}>{t("이 사용자의 게시물과 댓글 숨김. 서로 메시지, 친구 요청, 도전장 전송과 랜덤 매칭 불가. 상대에게는 알리지 않으며 설정의 차단 목록에서 해제 가능")}</p>
      {failed && <p style={{ fontSize: 11.5, color: T.blunder, fontWeight: 700, margin: "0 0 8px" }}>{t("차단 실패")}</p>}
      <button onClick={run} disabled={busy} className="press" style={primaryBtn(!busy)}>{t("차단")}</button>
    </Sheet>
  );
}
// 분석 탭 수 설명의 신고와 차단 — 분석 탭(첫 화면 파일)에 채팅 코드를 넣지 않으려고 따로 받는다(lazyScreens의 safety)
export function NoteSafetySheet({ mode, note, myUid, onClose }) {
  const name = note.author_username || t("익명");
  if (mode === "block") return <BlockSheet myUid={myUid} targetUid={note.uid} targetName={name} onClose={onClose} />;
  return <ReportSheet targetName={name} snippet={String(note.body || "").slice(0, 150)} onClose={onClose} note={t("신고한 댓글은 검토를 위해 운영진에게 전달. 상대에게는 알리지 않음")}
    onSubmit={async (reason, detail, alsoBlock) => {
      const r = await userReport(note.uid, null, reason, detail, { kind: "note", ref: note.id, label: t("댓글") + " " + note.id });
      if (r.ok && alsoBlock) await chatBlockSet(myUid, note.uid, true);
      return r;
    }} />;
}

// ---- 대화 검색 줄 + 결과 ----
export function ChatSearchPanel({ onSearch, onPick, onClose, nameOf }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    if (!term) { setRes(null); return undefined; }
    const my = ++seq.current;
    const t = setTimeout(async () => { setBusy(true); const r = await onSearch(term); if (my === seq.current) { setRes(r); setBusy(false); } }, 280);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const mark = (text) => {
    const i = text.toLowerCase().indexOf(q.trim().toLowerCase());
    if (i < 0) return text;
    return <>{text.slice(0, i)}<mark style={{ background: "rgba(236,203,134,.8)", color: "inherit", borderRadius: 3, padding: "0 1px" }}>{text.slice(i, i + q.trim().length)}</mark>{text.slice(i + q.trim().length)}</>;
  };
  return (
    <div style={{ marginBottom: 8, flexShrink: 0 }}>
      <div className="flex items-center gap-2">
        <div style={{ flex: 1, position: "relative" }}>
          <Search size={14} color={T.inkSoft} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("대화 내용 검색")} style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px 8px 30px", borderRadius: 9, border: "1px solid #C9B58C", background: "#fff", fontSize: 12.5, color: T.ink }} />
        </div>
        <button onClick={onClose} className="press" style={{ padding: "7px 10px", borderRadius: 9, border: "none", background: "transparent", color: T.inkSoft, fontWeight: 800, fontSize: 12, cursor: "pointer" }}>{t("닫기")}</button>
      </div>
      {q.trim() && (
        <div style={{ marginTop: 6, maxHeight: 180, overflowY: "auto", borderRadius: 10, border: "1px solid #E4D5B6", background: "#fff" }}>
          {busy && !res ? <div style={{ fontSize: 11.5, color: T.inkSoft, padding: 10 }}>{t("찾는 중…")}</div>
            : res && res.length ? res.map((m) => (
              <button key={m.id} onClick={() => onPick(m)} className="press" style={{ display: "block", width: "100%", textAlign: "left", padding: "7px 10px", border: "none", borderBottom: "1px solid #F1E6D0", background: "transparent", cursor: "pointer" }}>
                <div style={{ fontSize: 10, color: T.inkSoft, fontWeight: 700 }}>{nameOf(m.from_uid)}, {fmtDate(m.created_at, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
                <div style={{ fontSize: 12, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{mark(chatBodyText(m.body) || "")}</div>
              </button>
            )) : <div style={{ fontSize: 11.5, color: T.inkSoft, padding: 10 }}>{t("검색 결과 없음")}</div>}
        </div>
      )}
    </div>
  );
}

// ---- 체스 코드 인식 — 텍스트 안의 FEN 또는 수순(1.e4 e5 …) ----
// 돌려주는 값: { kind: "fen", fen, root } | { kind: "moves", sans } | null
export function chessSnippetOf(text) {
  if (!text || text.length > 2000) return null;
  const f = FEN_IN_TEXT.exec(text);
  if (f) {
    const fen = [f[1], f[2] || "w", f[3] || "-", f[4] || "-", f[5] || "0", f[6] || "1"].join(" ");
    const root = parseFenFull(fen);
    if (root) {
      const flat = root.board.flat().filter(Boolean);
      if (flat.filter((p) => p.t === "K" && p.c === "w").length === 1 && flat.filter((p) => p.t === "K" && p.c === "b").length === 1) return { kind: "fen", fen, root };
    }
  }
  const mv = MOVETEXT_IN_TEXT.exec(text);
  if (mv) {
    const sans = parsePgnSans(mv[1]);
    if (sans.length >= 2 && sanSequenceValid(sans, null)) return { kind: "moves", sans };
  }
  return null;
}

// 포지션 정보 — root(FEN 시작) 또는 표준 시작 위치에서 sans만큼 둔 뒤의 보드·캐슬링 권리·앙파상·둘 차례.
export function chatPosInfo(root, sans) {
  const s = sans || [];
  if (root) { const r = replayFromFen(root, s); return { board: r.board, rights: r.rights, ep: r.ep, color: colorOfRoot(root, s.length) }; }
  return { board: boardFromSans(s), rights: replaySans(s).rights, ep: epTarget(s), color: s.length % 2 === 0 ? "w" : "b" };
}

// ---- 둘 수 있는 보드 — 클릭·드래그로 합법 수만 둔다(승진은 퀸). onMove(san) ----
export function ChatMoveBoard({ Board, root, sans, size = 220, interactive = true, onMove, flip, halo }) {
  const [sel, setSel] = useState(null);
  const info = useMemo(() => chatPosInfo(root, sans), [root, sans]);
  const targets = useMemo(() => (sel ? fenLegalDests(sel[0], sel[1], info.color, info.board, info.rights, info.ep) : []), [sel, info]);
  useEffect(() => { setSel(null); }, [root, (sans || []).join(" ")]); // eslint-disable-line react-hooks/exhaustive-deps
  const own = (sq) => { const p = info.board[sq[0]][sq[1]]; return p && p.c === info.color; };
  const tryMove = (sq) => {
    if (!sel || !targets.some(([r, c]) => r === sq[0] && c === sq[1])) return false;
    const san = buildSan(info.board, sel[0], sel[1], sq[0], sq[1], info.color, info.ep, "Q");
    setSel(null);
    if (san && onMove) onMove(san);
    return true;
  };
  // Board는 기물을 누르면(상대 기물 포함) 드래그 시작(onPieceDrag)으로, 떼면 그 칸 onDrop으로 알린다 — 제자리 놓기는 "선택 유지",
  // 이미 고른 기물의 합법 칸(잡을 상대 기물)을 누르는 건 선택을 바꾸지 않고 떼는 순간 그 수를 둔다.
  const onClick = (sq) => { if (!interactive) return; if (tryMove(sq)) return; setSel(own(sq) ? sq : null); };
  return (
    <Board board={info.board} flip={flip} size={size} showEval={false} showCoords={size >= 240} interactive={interactive}
      legalTargets={interactive ? targets : []} selected={interactive ? sel : null} haloSquares={halo || []}
      onSquareClick={onClick} onPieceDrag={interactive ? (sq) => { if (sel && targets.some(([r, c]) => r === sq[0] && c === sq[1])) return; setSel(own(sq) ? sq : null); } : undefined} onDrop={interactive ? (sq) => { if (sel && sq && sq[0] === sel[0] && sq[1] === sel[1]) return; if (!tryMove(sq)) setSel(null); } : undefined} />
  );
}

// ---- 텍스트 속 체스 코드 미리보기 카드 ----
export function ChessSnippetCard({ Board, snippet, onOpen }) {
  const sans = snippet.kind === "moves" ? snippet.sans : [];
  const root = snippet.kind === "fen" ? snippet.root : null;
  return (
    <div onMouseDown={stop} onTouchStart={stop} style={{ ...CHAT_CARD, width: 196, marginTop: 4, overflow: "hidden" }}>
      <ChatGoldMat pad={6}><ChatMoveBoard Board={Board} root={root} sans={sans} size={184} interactive={false} flip={root ? root.turn === "b" : false} /></ChatGoldMat>
      <div className="flex items-center justify-between" style={{ padding: "6px 8px 8px", gap: 6 }}>
        <span style={{ fontSize: 10, fontWeight: 800, color: T.inkSoft }}>{snippet.kind === "fen" ? t("FEN 포지션, {0} 차례", root.turn === "w" ? t("백") : t("흑")) : t("{0}수 진행", (Math.ceil(sans.length / 2)))}</span>
        <button onClick={onOpen} className="press" style={{ display: "inline-flex", alignItems: "center", gap: 3, padding: "4px 8px", borderRadius: 7, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontSize: 10.5, fontWeight: 800, cursor: "pointer" }}>
          {tx("{0}분석하기", <ExternalLink size={11} />)}</button>
      </div>
    </div>
  );
}

// ---- 입력창 옆 "+" 메뉴 ----
export function ChatAttachMenu({ onQuiz, onRoulette, onClose, anchorStyle }) {
  useEffect(() => {
    const close = () => onClose();
    document.addEventListener("mousedown", close); document.addEventListener("touchstart", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("touchstart", close); };
  }, [onClose]);
  return (
    <div onMouseDown={stop} onTouchStart={stop} style={{ position: "absolute", bottom: "calc(100% + 6px)", left: 0, zIndex: 40, width: 220, padding: 6, borderRadius: 12, background: T.ebony2, border: "1px solid #000", boxShadow: "0 10px 24px -8px rgba(0,0,0,.6)", ...anchorStyle }}>
      <button onClick={onQuiz} className="press" style={menuBtn}>{tx("{0}퀴즈: 최선의 수 맞히기", <Brain size={14} />)}</button>
      <button onClick={onRoulette} className="press" style={menuBtn}>{tx("{0}오프닝 룰렛", <Dices size={14} />)}</button>
    </div>
  );
}
export function AttachButton({ open, onClick }) {
  return (
    <button onClick={onClick} onMouseDown={stop} onTouchStart={stop} aria-label={t("더 보내기")} aria-expanded={open} className="press"
      style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 12, background: open ? T.brass : "rgba(196,154,80,.22)", color: open ? "#241509" : T.ink, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
      <Plus size={17} style={{ transform: open ? "rotate(45deg)" : "none", transition: "transform .15s" }} />
    </button>
  );
}

// ---- "여기서 뭐 둘래?" 투표 카드 ----
// 내가 투표하기 전엔 결과를 숨기고 보드에서 수를 두면 그 수로 투표한다. 투표 뒤엔 수별 표·누가 골랐는지, "엔진 정답 보기"로
// 앱 엔진이 찾은 최선의 수를 공개한다(맞힌 표에 ✓). 다시 두면 표를 바꿀 수 있다.
export function PollCard({ Board, msg, votes, myUid, nameOf, onVote, engineBest, mine }) {
  const root = useMemo(() => parseFenFull(msg.poll && msg.poll.fen), [msg.poll && msg.poll.fen]);
  const [changing, setChanging] = useState(false);
  const [best, setBest] = useState(null); // null | "loading" | { san, evalTxt } | "error"
  const myVote = (votes || []).find((v) => v.uid === myUid);
  const tallies = useMemo(() => {
    const m = new Map();
    (votes || []).forEach((v) => { const t = m.get(v.san) || { san: v.san, uids: [] }; t.uids.push(v.uid); m.set(v.san, t); });
    return [...m.values()].sort((a, b) => b.uids.length - a.uids.length);
  }, [votes]);
  if (!root) return <div style={{ ...CHAT_CARD, fontSize: 11.5, color: T.inkSoft, padding: 10 }}>{t("포지션을 읽을 수 없는 투표")}</div>;
  const voting = !myVote || changing;
  const total = (votes || []).length;
  const reveal = async () => {
    if (!engineBest) return;
    setBest("loading");
    const r = await engineBest(root);
    setBest(r || "error");
  };
  return (
    <div onMouseDown={stop} onTouchStart={stop} style={{ ...CHAT_CARD, width: 236, overflow: "hidden" }}>
      <div style={{ padding: "8px 10px" }}><ChatCardHead icon={<BarChart3 size={14} color="#8A6C2F" />} label={t("여기서 뭐 둘래?")} detail={t("{0} 차례, {1}", (root.turn === "w" ? t("백") : t("흑")), voting ? t("보드에서 수를 두면 투표") : t("투표 {0}표", total))} /></div>
      <ChatGoldMat pad={8}><ChatMoveBoard Board={Board} root={root} sans={[]} size={220} interactive={voting} flip={root.turn === "b"} onMove={(san) => { setChanging(false); onVote(san); }} /></ChatGoldMat>
      <div style={{ padding: "0 8px 8px" }}>
      {!voting && (
        <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
          {tallies.map((t) => {
            const pct = Math.round((t.uids.length / Math.max(1, total)) * 100);
            const isBest = best && typeof best === "object" && best.san === t.san;
            return (
              <div key={t.san} style={{ position: "relative", borderRadius: 7, overflow: "hidden", border: "1px solid " + (isBest ? T.best : "#E4D5B6") }}>
                <motion.div initial={{ transform: "scaleX(0)" }} animate={{ transform: "scaleX(" + pct / 100 + ")" }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.3, 1] }}
                  style={{ position: "absolute", inset: 0, transformOrigin: "left", background: isBest ? "rgba(63,122,58,.18)" : "rgba(196,154,80,.18)" }} />
                <div className="flex items-center justify-between" style={{ position: "relative", padding: "4px 8px", fontSize: 11.5, fontWeight: 800, color: T.ink }}>
                  <span>{t.san}{isBest && " ✓"} <span style={{ fontSize: 10, fontWeight: 700, color: T.inkSoft }}>{t.uids.map(nameOf).join(", ")}</span></span>
                  <span>{pct}%</span>
                </div>
              </div>
            );
          })}
          <div className="flex items-center gap-1" style={{ marginTop: 2 }}>
            <button onClick={() => setChanging(true)} className="press" style={{ flex: 1, padding: "5px 0", borderRadius: 7, border: "1px solid #C9B58C", background: "#fff", color: T.ink, fontSize: 10.5, fontWeight: 800, cursor: "pointer" }}>{t("표 바꾸기")}</button>
            {engineBest && (
              <button onClick={reveal} disabled={best === "loading"} className="press" style={{ flex: 1.4, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 3, padding: "5px 0", borderRadius: 7, border: "none", background: "linear-gradient(180deg,#3A2516,#241509)", color: T.ivoryHi, fontSize: 10.5, fontWeight: 800, cursor: "pointer" }}>
                <Cpu size={11} />{best === "loading" ? t("계산 중…") : t("엔진 정답 보기")}
              </button>
            )}
          </div>
          {best && typeof best === "object" && (
            <motion.div initial={{ opacity: 0, transform: "translateY(4px)" }} animate={{ opacity: 1, transform: "translateY(0px)" }}
              style={{ fontSize: 11.5, fontWeight: 800, color: T.best, textAlign: "center", marginTop: 2 }}>{tx("엔진 최선의 수: {0}", best.san)} <span style={{ color: T.inkSoft, fontWeight: 700 }}>({best.evalTxt})</span>
              {myVote && <span style={{ display: "block", fontSize: 10.5, color: myVote.san === best.san ? T.best : T.inkSoft }}>{myVote.san === best.san ? t("정답") : t("내 선택: {0}", myVote.san)}</span>}
            </motion.div>
          )}
          {best === "error" && <div style={{ fontSize: 10.5, color: T.inkSoft, textAlign: "center" }}>{t("엔진 준비 중. 잠시 후 다시 시도")}</div>}
        </div>
      )}
      {mine && voting && myVote == null && total > 0 && <div style={{ fontSize: 10, color: T.inkSoft, marginTop: 4 }}>{tx("{0}명 투표. 나도 두면 결과 표시", total)}</div>}
      </div>
    </div>
  );
}

// ---- 같이 보기 초대 카드 ----
export function CoboCard({ msg, mine, otherName, onJoin }) {
  return (
    <div onMouseDown={stop} onTouchStart={stop} style={{ ...CHAT_CARD, width: 220, overflow: "hidden" }}>
      <div style={{ padding: "8px 10px" }}><ChatCardHead icon={<Users size={14} color="#8A6C2F" />} label={t("같이 보기 보드")} /></div>
      <ChatGoldPanel style={{ padding: "10px 12px" }}>
      <div style={{ fontSize: 11, color: "rgba(250,242,226,.75)", margin: "4px 0 9px", lineHeight: 1.45 }}>{mine ? t("{0}님과 한 보드를 같이 봄. 누가 두든 서로의 화면에 바로 표시", (otherName)) : t("{0}님이 같이 보기 보드에 초대", (otherName))}</div>
      <button onClick={onJoin} className="press" style={{ width: "100%", padding: "7px 0", borderRadius: 9, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{mine ? t("보드 열기") : t("참여하기")}</button>
      </ChatGoldPanel>
    </div>
  );
}

// ---- 같이 보기 화면 — Supabase Realtime broadcast 채널(cobo:<메시지 id>)로 수순을 주고받는다. DB에는 쓰지 않는다. ----
// 규칙: 누가 두든 "지금까지의 전체 수순"을 보내고 받은 쪽은 그대로 덮어쓴다(마지막에 둔 사람이 이긴다 — 두 사람이 동시에
// 두는 드문 경우도 한쪽 수순으로 곧 맞춰진다). 늦게 들어온 사람은 "state-req"를 보내고 먼저 있던 사람이 지금 수순으로 답한다.
export function CoBoardScreen({ Board, sbClient, msg, myUid, myName, otherName, onClose, onOpenAnalysis }) {
  const root = useMemo(() => (msg.cobo && msg.cobo.fen ? parseFenFull(msg.cobo.fen) : null), [msg.cobo && msg.cobo.fen]);
  const [sans, setSans] = useState((msg.cobo && msg.cobo.sans) || []);
  const [lastBy, setLastBy] = useState(null);
  const [peerHere, setPeerHere] = useState(false);
  const chanRef = useRef(null);
  const sansRef = useRef(sans);
  sansRef.current = sans;
  const [boardPx, setBoardPx] = useState(() => Math.max(240, Math.min(520, (typeof window !== "undefined" ? Math.min(window.innerWidth - 48, window.innerHeight - 260) : 320))));
  useEffect(() => {
    const onR = () => setBoardPx(Math.max(240, Math.min(520, Math.min(window.innerWidth - 48, window.innerHeight - 260))));
    window.addEventListener("resize", onR); return () => window.removeEventListener("resize", onR);
  }, []);
  useEffect(() => {
    if (!sbClient) return undefined;
    const ch = sbClient.channel("cobo:" + msg.id, { config: { broadcast: { self: false }, presence: { key: myUid } } });
    ch.on("broadcast", { event: "state" }, ({ payload }) => { if (payload && Array.isArray(payload.sans)) { setSans(payload.sans); setLastBy(payload.by || null); } });
    ch.on("broadcast", { event: "state-req" }, () => { ch.send({ type: "broadcast", event: "state", payload: { sans: sansRef.current, by: null } }); });
    ch.on("presence", { event: "sync" }, () => { const st = ch.presenceState(); setPeerHere(Object.keys(st).some((k) => k !== myUid)); });
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") { ch.track({ at: Date.now() }); ch.send({ type: "broadcast", event: "state-req", payload: {} }); }
    });
    chanRef.current = ch;
    return () => { sbClient.removeChannel(ch); chanRef.current = null; };
  }, [sbClient, msg.id, myUid]);
  const push = useCallback((next) => {
    setSans(next); setLastBy(myUid);
    if (chanRef.current) chanRef.current.send({ type: "broadcast", event: "state", payload: { sans: next, by: myUid } });
  }, [myUid]);
  const info = chatPosInfo(root, sans);
  const movesTxt = sans.map((s, i) => { const ply = i + (root && root.turn === "b" ? 1 : 0); return (ply % 2 === 0 ? (Math.floor(ply / 2) + 1) + ". " : (i === 0 ? (Math.floor(ply / 2) + 1) + "... " : "")) + s; }).join(" ");
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={stop} onTouchStart={stop}
      style={{ position: "fixed", inset: 0, zIndex: 390, background: "linear-gradient(180deg,#F7EFDF 0%,#EDE0C6 100%)", display: "flex", flexDirection: "column", alignItems: "center", padding: "calc(env(safe-area-inset-top,0px) + 12px) 16px calc(env(safe-area-inset-bottom,0px) + 16px)", overflowY: "auto" }}>
      <div className="flex items-center justify-between" style={{ width: "100%", maxWidth: boardPx + 40, marginBottom: 10 }}>
        <button onClick={onClose} aria-label={t("닫기")} className="press" style={{ width: 32, height: 32, borderRadius: 9, background: "rgba(255,255,255,.55)", border: "1px solid rgba(90,58,34,.18)", color: T.ink, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={16} /></button>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: T.ink }}>{t("같이 보기")}</div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: peerHere ? T.best : T.inkSoft }}>{peerHere ? t("● {0}님도 보는 중", otherName) : t("○ {0}님을 기다리는 중", otherName)}</div>
        </div>
        <span style={{ width: 32 }} />
      </div>
      <ChatMoveBoard Board={Board} root={root} sans={sans} size={boardPx} onMove={(san) => push([...sans, san])} flip={false} />
      <div style={{ width: "100%", maxWidth: boardPx + 40, marginTop: 10 }}>
        <div style={{ fontSize: 11, color: T.inkSoft, fontWeight: 700, marginBottom: 6, minHeight: 16 }}>
          {tx("{0} 차례{1}", info.color === "w" ? t("백") : t("흑"), lastBy && sans.length ? t(", 마지막 수: {0}", lastBy === myUid ? (myName || t("나")) : otherName) : "")}
        </div>
        <div style={{ fontSize: 12, color: T.ink, fontFamily: "ui-monospace,monospace", background: "#fff", border: "1px solid #E4D5B6", borderRadius: 9, padding: "7px 10px", minHeight: 20, marginBottom: 10, wordBreak: "break-word" }}>{movesTxt || t("둔 수 없음. 먼저 두기")}</div>
        <div className="flex gap-2">
          <button onClick={() => push(sans.slice(0, -1))} disabled={!sans.length} className="press" style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "9px 0", borderRadius: 9, border: "1px solid #C9B58C", background: "#fff", color: T.ink, fontSize: 12, fontWeight: 800, cursor: sans.length ? "pointer" : "default", opacity: sans.length ? 1 : 0.5 }}>{tx("{0}무르기", <Undo2 size={13} />)}</button>
          <button onClick={() => push([])} disabled={!sans.length} className="press" style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "9px 0", borderRadius: 9, border: "1px solid #C9B58C", background: "#fff", color: T.ink, fontSize: 12, fontWeight: 800, cursor: sans.length ? "pointer" : "default", opacity: sans.length ? 1 : 0.5 }}>{tx("{0}처음부터", <RotateCcw size={13} />)}</button>
          <button onClick={() => onOpenAnalysis(root, sans)} className="press" style={{ flex: 1.3, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "9px 0", borderRadius: 9, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{tx("{0}분석 탭에서 열기", <ExternalLink size={13} />)}</button>
        </div>
      </div>
    </motion.div>
  );
}

// 헤더 우측 버튼(검색·신고·차단) — 작은 아이콘 버튼 묶음.
export function ChatHeaderActions({ onSearch, onReport, blocked, onToggleBlock }) {
  const b = { width: 36, height: 36, borderRadius: 10, border: "none", background: "transparent", color: T.inkSoft, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
  return (
    <div className="flex items-center gap-1" style={{ marginLeft: "auto" }}>
      <button onClick={onSearch} aria-label={t("대화 검색")} title={t("대화 검색")} className="press" style={b}><Search size={17} /></button>
      {/* (v0.6.1, 사용자 요청) 신고·차단 버튼은 /user 페이지와 같은 점 3개 메뉴 하나로 */}
      <UserSafetyMenu flat blocked={blocked} onReport={onReport} onToggleBlock={onToggleBlock} />
    </div>
  );
}

// ---- (v0.5.7, 사용자 요청 "명령어 체계 정리") 명령어 자동완성 — "/"를 치면 입력창 위에 뜬다. ↑↓로 고르고 Tab·Enter로 채운다. ----
export function ChatCommandPalette({ sugg, activeIdx, onPick, onHover, onPickChoice }) {
  if (!sugg || sugg.mode === "none" || !sugg.items.length) return null;
  if (sugg.mode === "hint") {
    const c = sugg.items[0];
    // (v0.5.7) 고를 수 있는 인자가 정해진 명령어(/play)는 힌트 아래 칩으로 보여 준다 — 누르면 입력창에 채워진다.
    return (
      <div onMouseDown={(e) => e.preventDefault()} style={{ marginBottom: 6, padding: "7px 11px", borderRadius: 10, background: "#fff", border: "1px solid #E4D5B6", fontSize: 11.5, color: T.inkSoft }}>
        <b style={{ color: T.ink, fontFamily: "ui-monospace,monospace" }}>{c.usage}</b>, {c.desc}
        {c.choices && onPickChoice && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 7 }}>
            {c.choices.map((ch) => (
              <button key={ch.value} onClick={() => onPickChoice(c, ch.value)} className="press"
                style={{ padding: "4px 9px", borderRadius: 999, border: "1px solid #D9C396", background: "rgba(196,154,80,.1)", color: T.ink, fontSize: 11, fontWeight: 800, cursor: "pointer" }}>{ch.label}</button>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div role="listbox" aria-label={t("명령어")} onMouseDown={(e) => e.preventDefault()}
      style={{ marginBottom: 6, maxHeight: 220, overflowY: "auto", borderRadius: 12, background: "#fff", border: "1px solid #E4D5B6", boxShadow: "0 8px 20px -10px rgba(0,0,0,.35)", padding: 4 }}>
      {sugg.items.map((c, i) => (
        <button key={c.name} role="option" aria-selected={i === activeIdx} onClick={() => onPick(c)} onMouseEnter={() => onHover && onHover(i)} className="press"
          style={{ display: "block", width: "100%", textAlign: "left", padding: "6px 9px", borderRadius: 8, border: "none", cursor: "pointer", background: i === activeIdx ? "rgba(196,154,80,.18)" : "transparent" }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: T.ink, fontFamily: "ui-monospace,monospace" }}>{c.usage}</span>
          <span style={{ display: "block", fontSize: 10.5, color: T.inkSoft, marginTop: 1 }}>{c.desc}</span>
        </button>
      ))}
      <div style={{ fontSize: 9.5, color: T.inkSoft, padding: "4px 9px 2px" }}>{t("↑↓ 고르기, Tab/Enter 채우기, Esc 닫기")}</div>
    </div>
  );
}

// ---- /help — 보내지 않고 나에게만 보이는 명령어 카드(무리별로) ----
export function ChatHelpCard({ commands, onPick, onClose }) {
  const groups = [];
  commands.forEach((c) => { let g = groups.find((x) => x.name === c.group); if (!g) { g = { name: c.group, items: [] }; groups.push(g); } g.items.push(c); });
  return (
    <div style={{ position: "relative", marginBottom: 6, padding: "10px 13px", borderRadius: 12, background: "#fff", border: "1px solid #E4D5B6", maxHeight: 260, overflowY: "auto" }}>
      <button onClick={onClose} aria-label={t("도움말 닫기")} className="press" style={{ position: "absolute", top: 6, right: 6, background: "none", border: "none", color: T.inkSoft, cursor: "pointer", padding: 2 }}><X size={14} /></button>
      <div style={{ fontSize: 10, fontWeight: 800, color: T.brass, marginBottom: 2 }}>{t("명령어 (나에게만 표시)")}</div>
      {groups.map((g) => (
        <div key={g.name} style={{ marginTop: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: T.inkSoft, marginBottom: 2 }}>{g.name}</div>
          {g.items.map((c) => (
            <button key={c.name} onClick={() => onPick(c)} className="press" style={{ display: "block", width: "100%", textAlign: "left", padding: "3px 0", border: "none", background: "none", cursor: "pointer" }}>
              <b style={{ fontSize: 11.5, color: T.ink, fontFamily: "ui-monospace,monospace" }}>{c.usage}</b> <span style={{ fontSize: 11, color: T.inkSoft }}>{c.desc}</span>
            </button>
          ))}
        </div>
      ))}
      <div style={{ fontSize: 10, color: T.inkSoft, marginTop: 8, lineHeight: 1.5 }}>{t("블라인드 대국 중에는 \"2.Nf3\", \"2...Nc6\"처럼 수순 번호를 붙여 전송")}</div>
    </div>
  );
}

// ---- (v0.6.0, 스토어 심사 대비) 프로필 화면 신고·차단 메뉴 + 설정의 차단 목록 ----
// 채팅 밖(프로필·차단 목록)에서도 같은 신고 시트(ReportSheet)·차단 동작을 쓴다.
export function UserSafetyMenu({ blocked, onReport, onToggleBlock, flat }) {
  const [open, setOpen] = useState(false);
  const item = { ...menuBtn, color: "#F4A0A0" };
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button onClick={() => setOpen((v) => !v)} aria-label={t("신고, 차단")} aria-expanded={open} title={t("신고, 차단")} className="press"
        style={{ width: flat ? 36 : 30, height: flat ? 36 : 30, borderRadius: flat ? 10 : 9, background: flat ? "transparent" : T.ebony2, color: flat ? T.inkSoft : T.ivory, border: flat ? "none" : "1px solid #000", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><MoreVertical size={flat ? 18 : 16} /></button>
      {open && (
        <>
          <span onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 30 }} />
          <div role="menu" style={{ position: "absolute", right: 0, top: 36, zIndex: 31, width: 150, padding: 6, borderRadius: 12, background: T.ebony2, border: "1px solid #000", boxShadow: "0 10px 24px -8px rgba(0,0,0,.6)" }}>
            <button onClick={() => { setOpen(false); onReport(); }} className="press" style={item}>{tx("{0}신고", <Flag size={14} />)}</button>
            <button onClick={() => { setOpen(false); onToggleBlock(); }} className="press" style={item}><Ban size={14} />{blocked ? t("차단 해제") : t("차단")}</button>
          </div>
        </>
      )}
    </span>
  );
}

// ---- (v0.6.1, 사용자 요청) 개발자 모드 신고 열람 — 신고한 사람·신고당한 사람 아이디, 사유, 신고된 메시지, 신고 순간의 최근 대화 ----
// (v0.9.5 BUG-370) 신고 하나에 할 수 있는 조치 — 되돌릴 수 없는 것이 있어 두 번 눌러야 실행된다
const contentLabel = (kind) => ({ note: t("댓글"), legacy: t("소셜 게시물"), puzzle: t("퍼즐") })[kind];
function ReportActions({ r, onDone }) {
  const [armed, setArmed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const snap = r.message_snapshot || {}, done = r.actions || [];
  const acts = [];
  if (contentLabel(snap.kind)) acts.push({ key: "remove_" + snap.kind, label: t("게시물 삭제"), opt: { ref: snap.ref } });
  if (snap.kind === "profile") acts.push({ key: "clear_nickname", label: t("닉네임 비우기") }, { key: "clear_bio", label: t("소개글 비우기") }, { key: "clear_photo", label: t("사진 비우기") });
  if (r.suspended) acts.push({ key: "unsuspend", label: t("정지 해제") });
  else acts.push({ key: "suspend", id: "s7", label: t("{0}일 정지", 7), opt: { days: 7 } }, { key: "suspend", id: "s30", label: t("{0}일 정지", 30), opt: { days: 30 } }, { key: "suspend", id: "s0", label: t("무기한 정지") });
  const run = async (a) => {
    const id = a.id || a.key;
    if (armed !== id) { setArmed(id); setMsg(""); return; }
    setBusy(true); setArmed(null);
    const res = await moderate(a.key, r.target_uid, { ...a.opt, reportId: r.id });
    setBusy(false);
    setMsg(!res.ok ? t("조치 실패. 잠시 후 다시 시도") : res.changed ? t("조치 완료") : t("이미 삭제되었거나 비어 있음"));
    if (res.ok) onDone();
  };
  return (
    <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #EFE3C8" }}>
      {r.suspended && <div style={{ fontSize: 11, fontWeight: 800, color: T.blunder, marginBottom: 6 }}>{r.suspended_until ? t("정지 중, {0}까지", fmtDate(r.suspended_until, { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })) : t("무기한 정지 중")}</div>}
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
        {acts.map((a) => {
          const id = a.id || a.key, on = armed === id, was = a.key !== "suspend" && a.key !== "unsuspend" && done.includes(a.key);
          return <button key={id} disabled={busy || was} onClick={() => run(a)} className="press" style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid " + (on ? T.blunder : "#C9B58C"), background: on ? "rgba(217,115,106,.16)" : "#fff", color: on ? T.blunder : T.ink, fontWeight: 800, fontSize: 11, cursor: busy || was ? "default" : "pointer", opacity: busy || was ? 0.5 : 1 }}>{on ? t("한 번 더 누르면 실행") : a.label}</button>;
        })}
      </div>
      {msg && <p role="status" style={{ fontSize: 11, fontWeight: 700, color: T.inkSoft, margin: "6px 0 0" }}>{msg}</p>}
    </div>
  );
}
export function ReportsDevPanel() {
  const [state, setState] = useState({ loading: true, ok: true, rows: [], error: null });
  const [filter, setFilter] = useState("open");
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    const r = await reportsForDev(150);
    setState({ loading: false, ok: r.ok, rows: r.rows, error: r.error || null });
  }, []);
  useEffect(() => { load(); }, [load]);
  const setStatus = async (row, status) => {
    setState((s) => ({ ...s, rows: s.rows.map((x) => (x.id === row.id ? { ...x, status } : x)) }));
    if (!(await reportSetStatus(row.id, status))) load();
  };
  const reasonLabel = (key) => { const f = REPORT_REASONS.find((r) => r.key === key); return f ? f.label : key; };
  const rows = state.rows.filter((r) => (filter === "all" ? true : (r.status || "open") === filter));
  const seg = (k, label) => <button key={k} onClick={() => setFilter(k)} className="press" style={{ padding: "5px 11px", borderRadius: 8, border: "1px solid " + (filter === k ? T.brass : "#C9B58C"), background: filter === k ? "rgba(196,154,80,.22)" : "#fff", color: T.ink, fontWeight: 800, fontSize: 11.5, cursor: "pointer" }}>{label}</button>;
  const nameOf = (r, uid) => (uid === (r.message_snapshot && r.message_snapshot.from_uid) ? r.target_username : null);
  return (
    <div>
      <div className="flex items-center justify-between" style={{ marginBottom: 8, gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: T.ink }}>{t("신고 목록")}</div>
        <button onClick={load} className="press" style={{ padding: "5px 11px", borderRadius: 8, border: "1px solid #C9B58C", background: "#fff", color: T.ink, fontWeight: 800, fontSize: 11.5, cursor: "pointer" }}>{state.loading ? t("불러오는 중…") : t("새로 고침")}</button>
      </div>
      <div className="flex gap-2" style={{ marginBottom: 10 }}>{seg("open", t("처리 대기"))}{seg("done", t("처리 완료"))}{seg("all", t("전체"))}</div>
      {state.error === "setup" && <p style={{ fontSize: 11.5, color: T.blunder, fontWeight: 700 }}>{t("서버에 반영되지 않음. supabase-setup.sql 재실행 필요")}</p>}
      {state.error === "failed" && <p style={{ fontSize: 11.5, color: T.blunder, fontWeight: 700 }}>{t("불러오기 실패")}</p>}
      {!state.loading && state.ok && !rows.length && <p style={{ fontSize: 11.5, color: T.inkSoft }}>{t("신고 없음")}</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 460, overflowY: "auto" }}>
        {rows.map((r) => {
          const snap = r.message_snapshot || {};
          const ctx = Array.isArray(r.context) ? r.context : [];
          const profile = snap.kind === "profile";
          return (
            <div key={r.id} style={{ padding: "9px 11px", borderRadius: 10, background: "#fff", border: "1px solid " + ((r.status || "open") === "done" ? "#E4D5B6" : T.brass) }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.ink }}>@{r.reporter_username} → @{r.target_username}</div>
              <div style={{ fontSize: 10.5, color: T.inkSoft, marginTop: 2 }}>#{r.id}, {fmtDate(r.created_at, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 6 }}>
                {String(r.reason || "").split(",").filter(Boolean).map((k) => <span key={k} style={{ padding: "2px 8px", borderRadius: 999, background: "rgba(217,115,106,.14)", border: "1px solid rgba(217,115,106,.5)", color: T.ink, fontSize: 10.5, fontWeight: 800 }}>{reasonLabel(k)}</span>)}
              </div>
              {r.detail && <div style={{ fontSize: 11.5, color: T.ink, marginTop: 6, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{r.detail}</div>}
              {profile ? (
                <div style={{ marginTop: 6, fontSize: 11, color: T.inkSoft, padding: "6px 8px", borderRadius: 8, background: "#FBF5E8" }}>
                  <b style={{ color: T.ink }}>{t("프로필 신고")}</b>, @{snap.username}{snap.nickname ? ", " + snap.nickname : ""}{snap.bio ? ", " + snap.bio : ""}
                </div>
              ) : contentLabel(snap.kind) ? (
                <div style={{ marginTop: 6, fontSize: 11, color: T.ink, padding: "6px 8px", borderRadius: 8, background: "#FFF1EE", border: "1px solid rgba(217,115,106,.4)", wordBreak: "break-word", whiteSpace: "pre-wrap" }}>
                  <b>{contentLabel(snap.kind)} #{snap.ref}</b>{"\n"}{snap.body || snap.name || (snap.entry && Array.isArray(snap.entry.sans) ? snap.entry.sans.join(" ").slice(0, 300) : "")}
                </div>
              ) : (
                <div style={{ marginTop: 6, fontSize: 11, color: T.inkSoft }}>
                  <div style={{ fontWeight: 800, marginBottom: 3 }}>{t("신고된 메시지")}</div>
                  <div style={{ padding: "6px 8px", borderRadius: 8, background: "#FFF1EE", border: "1px solid rgba(217,115,106,.4)", color: T.ink, wordBreak: "break-word", whiteSpace: "pre-wrap" }}>{snap.body || (snap.emoji ? t("이모티콘") : chatSnippet(snap))}</div>
                  {ctx.length > 0 && (
                    <>
                      <div style={{ fontWeight: 800, margin: "7px 0 3px" }}>{t("대화 기록")}</div>
                      <div style={{ maxHeight: 150, overflowY: "auto", padding: "6px 8px", borderRadius: 8, background: "#FBF5E8", display: "flex", flexDirection: "column", gap: 2 }}>
                        {ctx.map((c) => (
                          <div key={c.id} style={{ fontSize: 11, color: T.ink, background: c.id === r.message_id ? "rgba(236,203,134,.55)" : "transparent", borderRadius: 4, padding: "1px 3px", wordBreak: "break-word" }}>
                            <b>@{c.from_uid === snap.from_uid ? r.target_username : r.reporter_username}</b>: {c.body || (c.emoji ? t("이모티콘") : "…")}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
              {r.target_uid && <ReportActions r={r} onDone={load} />}
              <div style={{ marginTop: 8, display: "flex", justifyContent: "flex-end" }}>
                <button onClick={() => setStatus(r, (r.status || "open") === "done" ? "open" : "done")} className="press" style={{ padding: "5px 11px", borderRadius: 8, border: "1px solid #C9B58C", background: (r.status || "open") === "done" ? "#fff" : "linear-gradient(180deg," + T.brass + ",#A8842F)", color: (r.status || "open") === "done" ? T.ink : "#241509", fontWeight: 800, fontSize: 11.5, cursor: "pointer" }}>{(r.status || "open") === "done" ? t("처리 대기") : t("처리 완료")}</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BlockListSheet({ items, loading, onUnblock, onClose }) {
  const [busy, setBusy] = useState(null);
  return (
    <Sheet title={t("차단 목록")} onClose={onClose}>
      {loading ? <p style={{ fontSize: 12.5, color: T.inkSoft, margin: 0 }}>{t("불러오는 중…")}</p>
        : !items.length ? <p style={{ fontSize: 12.5, color: T.inkSoft, margin: 0 }}>{t("차단한 사용자 없음")}</p>
          : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {items.map((u) => (
                <div key={u.uid} className="flex items-center justify-between" style={{ gap: 10, padding: "8px 10px", borderRadius: 10, background: "#fff", border: "1px solid #E4D5B6" }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.name}</span>
                  <button disabled={busy === u.uid} onClick={async () => { setBusy(u.uid); await onUnblock(u.uid); setBusy(null); }} className="press"
                    style={{ flexShrink: 0, padding: "6px 11px", borderRadius: 8, border: "1px solid #C9B58C", background: "transparent", color: T.ink, fontWeight: 800, fontSize: 11.5, cursor: "pointer" }}>{t("차단 해제")}</button>
                </div>
              ))}
            </div>
          )}
      <p style={{ fontSize: 10.5, color: T.inkSoft, margin: "10px 0 0", lineHeight: 1.5 }}>{t("이 사용자의 게시물과 댓글 숨김. 서로 메시지, 친구 요청, 도전장 전송과 랜덤 매칭 불가. 상대에게는 알리지 않음")}</p>
    </Sheet>
  );
}
