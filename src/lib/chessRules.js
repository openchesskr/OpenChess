import { FILES } from "./theme.js";

import { t } from "./i18n.js";
/* ============================================================ 기보(SAN) 엔진 ============================================================ */
export function startBoard() {
  const b = Array.from({ length: 8 }, () => Array(8).fill(null));
  const back = ["R", "N", "B", "Q", "K", "B", "N", "R"];
  for (let c = 0; c < 8; c++) { b[0][c] = { c: "b", t: back[c] }; b[1][c] = { c: "b", t: "P" }; b[6][c] = { c: "w", t: "P" }; b[7][c] = { c: "w", t: back[c] }; }
  return b;
}
// (UI2) FEN 붙여넣기 미리보기용 — 기물 배치(1번째 필드)만 8x8 보드로 변환, 실패 시 null.
export function fenToBoard(fen) {
  const rows = (fen || "").trim().split(/\s+/)[0]?.split("/");
  if (!rows || rows.length !== 8) return null;
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (/[1-8]/.test(ch)) { c += parseInt(ch, 10); continue; }
      if (c > 7) return null;
      const t = ch.toUpperCase();
      if (!"PNBRQK".includes(t)) return null;
      board[r][c] = { c: ch === t ? "w" : "b", t };
      c++;
    }
    if (c !== 8) return null;
  }
  return board;
}
export function looksLikeFen(s) { return /^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7}\b/.test((s || "").trim()); }
// (사용자 요청) 분석 탭 메인 보드의 "FEN 모드" — 붙여넣은 FEN의 기물 배치뿐 아니라 차례·캐슬링
// 권리·앙파상까지 전부 읽어 그 위치에서부터 실제로 이어서 둘 수 있게 한다. 표준 시작 위치를 가정하는
// 공용 replaySans/boardFromSans(모듈 전역 캐시, 앱 전체가 표준 시작 위치를 전제로 공유)는 건드리지
// 않고, FEN 모드 전용으로 이 위치를 시드로 같은 저수준 함수(sanSrc/applySan/updateCastleRights/
// epTargetFromMoveInfo)를 재사용해 로컬로 재생한다.
export function parseFenFull(fen) {
  const board = fenToBoard(fen);
  if (!board) return null;
  const parts = (fen || "").trim().split(/\s+/);
  const turn = parts[1] === "b" ? "b" : "w";
  const castleField = parts[2] || "-";
  const rights = { K: castleField.includes("K"), Q: castleField.includes("Q"), k: castleField.includes("k"), q: castleField.includes("q") };
  const epField = parts[3];
  let ep = null;
  // (버그 수정, 코드 리뷰 지적) 앙파상 타깃 칸은 실제로 3랭크(흑이 방금 더블 푸시)나 6랭크(백이 방금
  // 더블 푸시)에만 있을 수 있는데, 랭크 전체(1~8)를 다 허용해 "e4" 같은 있을 수 없는 칸도 그대로
  // 받아들였다 — 붙여넣은/조작된 FEN에 이런 값이 있으면 legalDests·exposesKing이 실제로는 불가능한
  // 앙파상 캡처를 합법으로 계산해 버린다.
  if (epField && /^[a-h][36]$/.test(epField)) ep = [8 - parseInt(epField[1], 10), FILES.indexOf(epField[0])];
  // (v0.3.4 기능) raw — 원본 FEN 문자열 그대로. 게임 리뷰 고유 URL의 식별자로 이 값을 그대로
  // 쓰고(사용자 요청: "fen 코드를 그대로 쓰고"), 딥링크로 돌아왔을 때도 이 문자열만 있으면
  // parseFenFull을 다시 호출해 완전히 같은 시작 위치를 복원할 수 있다.
  return { board, turn, rights, ep, raw: (fen || "").trim() };
}
// fenRoot에서 sans(그 위치부터 둔 수순)만큼 재생한 {board, rights, ep}를 돌려준다.
export function replayFromFen(fenRoot, sans) {
  let board = fenRoot.board, rights = fenRoot.rights, ep = fenRoot.ep;
  for (let i = 0; i < sans.length; i++) {
    const color = plyIsWhite(i, fenRoot.turn) ? "w" : "b";
    const info = sanSrc(board, sans[i], color);
    if (!info) break;
    rights = updateCastleRights(rights, info, color);
    ep = epTargetFromMoveInfo(info);
    board = applySan(board, sans[i], color);
  }
  return { board, rights, ep };
}
// legalDests의 캐슬링 판정은 지금 기물 배치(킹/룩이 원위치인지)만 볼 뿐 "캐슬링 권리를 실제로
// 아직 갖고 있는지"는 전혀 확인하지 않는다 — FEN 모드는 애초에 캐슬링 권리가 없는 위치로 시작할 수도
// 있으므로, 이 함수가 FEN에서 유래한 rights로 한 번 더 걸러낸다. (버그 수정) "표준 시작 위치에서만
// 재생돼 왔으므로 문제가 되지 않는다"던 예전 전제는 틀렸다 — 아래 liveLegalDests 주석 참고.
export function fenLegalDests(fr, fc, color, board, rights, ep) {
  let dests = legalDests(board, fr, fc, color, ep);
  const p = board[fr][fc];
  if (p && p.t === "K" && fc === 4) {
    const rank = color === "w" ? 7 : 0;
    dests = dests.filter(([tr, tc]) => {
      if (tr !== rank) return true;
      if (tc === 6) return color === "w" ? rights.K : rights.k;
      if (tc === 2) return color === "w" ? rights.Q : rights.q;
      return true;
    });
  }
  return dests;
}
// (버그 수정, 코드 리뷰 지적) 위 fenLegalDests는 FEN 모드에서만 rights로 캐슬링을 한 번 더
// 걸러낸다 — "앱이 항상 표준 시작 위치에서만 재생돼 왔으므로 문제가 되지 않았다"는 위 주석의 전제가
// 틀렸다: 표준 시작 위치 게임에서도 킹이 홈 칸을 벗어났다가(체크 회피 등) 룩은 건드리지 않은 채
// 그대로 되돌아오면, legalDests는 지금 board 배치만 보고 캐슬링 권리가 이미 사라졌다는 걸 전혀 알
// 방법이 없어 다시 "합법"으로 계산한다 — PvP·봇 대국·퍼즐 풀이 등 표준 시작 위치를 쓰는 모든
// 호출부(fenLegalDests를 안 쓰던 legalDests(board,...,ep) 직접 호출)가 전부 이 허점을 그대로 안고
// 있었다. replaySans가 이미 매 수마다 캐슬링 권리를 계산·캐시해 두므로(updateCastleRights), 그
// 결과를 fenLegalDests와 똑같은 방식으로 다시 적용하는 얇은 래퍼를 표준 시작 위치 전용으로 둔다.
export function liveLegalDests(sans, fr, fc, color, board, ep) {
  return fenLegalDests(fr, fc, color, board, replaySans(sans).rights, ep);
}
export function clearPath(b, r, c, dr, dc) {
  const sr = Math.sign(dr - r), sc = Math.sign(dc - c); let rr = r + sr, cc = c + sc;
  while (rr !== dr || cc !== dc) { if (b[rr][cc]) return false; rr += sr; cc += sc; } return true;
}
export function canMove(b, piece, color, r, c, dr, dc, isCap) {
  const ddr = dr - r, ddc = dc - c;
  if (piece === "N") { const a = Math.abs(ddr), bb = Math.abs(ddc); return (a === 1 && bb === 2) || (a === 2 && bb === 1); }
  if (piece === "B") return Math.abs(ddr) === Math.abs(ddc) && clearPath(b, r, c, dr, dc);
  if (piece === "R") return (ddr === 0 || ddc === 0) && clearPath(b, r, c, dr, dc);
  if (piece === "Q") return (ddr === 0 || ddc === 0 || Math.abs(ddr) === Math.abs(ddc)) && clearPath(b, r, c, dr, dc);
  if (piece === "K") return Math.abs(ddr) <= 1 && Math.abs(ddc) <= 1;
  if (piece === "P") {
    const dir = color === "w" ? -1 : 1, start = color === "w" ? 6 : 1;
    if (isCap) return ddr === dir && Math.abs(ddc) === 1;
    if (ddc !== 0) return false;
    if (ddr === dir) return !b[dr][dc];
    if (ddr === 2 * dir && r === start) return !b[r + dir][c] && !b[dr][dc];
    return false;
  }
  return false;
}
export function sanSrc(board, sanRaw, color) {
  let san = sanRaw.replace(/[+#!?]/g, "");
  const rank = color === "w" ? 7 : 0;
  if (san === "O-O") return { castle: "k", from: [rank, 4], to: [rank, 6] };
  if (san === "O-O-O") return { castle: "q", from: [rank, 4], to: [rank, 2] };
  let promo = null; const pm = san.match(/=([QRBN])$/); if (pm) { promo = pm[1]; san = san.replace(/=[QRBN]$/, ""); }
  let piece = "P", s = san; if ("KQRBN".includes(s[0])) { piece = s[0]; s = s.slice(1); }
  const isCap = s.includes("x"); s = s.replace("x", "");
  const dest = s.slice(-2); s = s.slice(0, -2);
  if (!/^[a-h][1-8]$/.test(dest)) return null;   // 불완전한 SAN(예: "Qd","Qxd") 방어 — 튕김 방지
  const dc = FILES.indexOf(dest[0]), dr = 8 - parseInt(dest[1], 10);
  let fHint = null, rHint = null;
  for (const ch of s) { if (FILES.includes(ch)) fHint = FILES.indexOf(ch); else if ("12345678".includes(ch)) rHint = 8 - parseInt(ch, 10); }
  let first = null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c];
    if (!p || p.c !== color || p.t !== piece) continue;
    if (fHint !== null && c !== fHint) continue;
    if (rHint !== null && r !== rHint) continue;
    if (!canMove(board, piece, color, r, c, dr, dc, isCap)) continue;
    const cand = { from: [r, c], to: [dr, dc], piece, promo, isCap };
    if (!first) { first = cand; continue; }
    // (v0.8.9 BUG-303) 갈 수 있는 기물이 둘 이상인데 표기에 구분이 없으면, 핀에 걸려(두면 자기 킹이 공격받아) 못 두는 기물을 뺀다 — PGN 표준은 그런 기물을 구분 표시 없이 적는다(예: Nc3가 핀이면 g1 나이트의 수를 Nge2가 아니라 Ne2로).
    //  예전엔 보드 위쪽·왼쪽부터 먼저 만난 기물을 그대로 옮겨, 그 뒤 보드·리뷰·평가가 전부 어긋났다. 후보가 하나뿐이면 이 확인을 하지 않으므로 속도는 그대로다.
    if (!exposesKing(board, first.from[0], first.from[1], dr, dc, color, null)) return first;
    first = cand;
  }
  return first;
}
/** 이 기보에서 표기만으로는 기물이 둘 이상이라 핀으로 가려낸 첫 수(0부터), 없으면 -1. BUG-303 이전에 저장된 리뷰 결과가 틀린 보드로 분석됐는지 가리는 데 쓴다. */
export function pinResolvedPly(sans) {
  let b = startBoard();
  for (let i = 0; i < sans.length; i++) {
    const color = i % 2 === 0 ? "w" : "b", info = sanSrc(b, sans[i], color);
    if (!info) return -1;
    if (!info.castle && info.piece !== "P" && info.piece !== "K") {
      const hint = String(sans[i]).replace(/[+#!?x]/g, "").slice(1, -2);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p || p.c !== color || p.t !== info.piece || (r === info.from[0] && c === info.from[1])) continue;
        if ([...hint].some((h) => (FILES.includes(h) ? FILES.indexOf(h) !== c : 8 - Number(h) !== r))) continue;
        if (r * 8 + c < info.from[0] * 8 + info.from[1] && canMove(b, info.piece, color, r, c, info.to[0], info.to[1], info.isCap)) return i;
      }
    }
    b = applySan(b, sans[i], color);
  }
  return -1;
}
export function applySan(board, sanRaw, color) {
  const info = sanSrc(board, sanRaw, color); const b = board.map((row) => row.slice()); if (!info) return b;
  if (info.castle) {
    const rank = color === "w" ? 7 : 0;
    if (info.castle === "k") { b[rank][6] = b[rank][4]; b[rank][4] = null; b[rank][5] = b[rank][7]; b[rank][7] = null; }
    else { b[rank][2] = b[rank][4]; b[rank][4] = null; b[rank][3] = b[rank][0]; b[rank][0] = null; }
    return b;
  }
  const [sr, sc] = info.from, [dr, dc] = info.to; const moving = b[sr][sc];
  if (info.piece === "P" && info.isCap && !b[dr][dc]) b[color === "w" ? dr + 1 : dr - 1][dc] = null;
  b[dr][dc] = info.promo ? { c: color, t: info.promo } : moving; b[sr][sc] = null; return b;
}
// (v0.2.3 성능) boardFromSans/sansToFen이 매번 sans 전체를 시작 포지션부터 처음부터 재생해, 학습
// 탭·리뷰 페이지에서 긴 기보를 두거나 포지션을 빠르게 넘길 때마다 호출 하나하나의 비용이 그 시점의
// 수순 길이만큼 커지고, 이 비용이 포지션을 옮길 때마다 누적돼 뒤쪽 수순으로 갈수록 체감 속도가
// 심각하게 느려졌다(엔진 평가·후보 수 계산 등 이 두 함수를 쓰는 모든 곳이 함께 영향을 받음). 모듈
// 스코프에 "마지막으로 재생한 경로"를 기억하는 캐시를 두고, 새 호출의 sans와 캐시된 경로의 공통
// 접두사(prefix)까지는 이미 계산해 둔 보드·캐슬링 권리·앙파상 상태를 그대로 재사용하고, 갈라지는
// 지점부터만 증분으로 적용한다 — 실제 진행(한 수씩 앞으로, 같은 위치에서 여러 후보 수를 평가하기
// 위해 sansToFen([...sans, san])을 후보 수마다 반복 호출하는 것 등)은 대부분 직전 호출과 긴 공통
// 접두사를 공유하므로 실질 비용이 거의 O(1)에 가까워진다. board는 항상 새로 만들어지고(applySan이
// 원본을 건드리지 않음) 캐시가 그 스냅샷을 그대로 들고 있어도 다른 곳에서 값을 바꿀 위험이 없다.
export let _replayCache = { sans: [], boards: [startBoard()], rights: [{ K: true, Q: true, k: true, q: true }], eps: [null] };
export function _commonPrefixLen(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}
// sans까지 재생한 {board, rights, ep}를 반환한다. boardFromSans·sansToFen이 공유하는 단일 재생
// 경로라, 어느 한쪽으로 호출해도 다른 쪽 호출의 캐시를 그대로 재사용할 수 있다.
export function replaySans(sans) {
  const c = _replayCache;
  const start = _commonPrefixLen(c.sans, sans);
  let board = c.boards[start], rights = c.rights[start], ep = c.eps[start];
  const boards = c.boards.slice(0, start + 1), rightsArr = c.rights.slice(0, start + 1), eps = c.eps.slice(0, start + 1);
  for (let i = start; i < sans.length; i++) {
    const color = i % 2 === 0 ? "w" : "b";
    const info = sanSrc(board, sans[i], color);
    rights = updateCastleRights(rights, info, color);
    ep = epTargetFromMoveInfo(info);
    board = applySan(board, sans[i], color);
    boards.push(board); rightsArr.push(rights); eps.push(ep);
  }
  _replayCache = { sans: sans.slice(), boards, rights: rightsArr, eps };
  return { board, rights, ep };
}
export function boardFromSans(sans) { return replaySans(sans).board; }
// (버그 수정) sanSrc가 돌려주는 한 수의 from/to 정보(그 수를 두기 "직전" 보드 기준)만으로 그 수가
// 진짜 폰 더블 푸시였는지 판정한다 — epTarget과 analyzeGame의 FEN 생성 루프가 이 판정을 공유해,
// 둘의 기준이 서로 어긋나는 일이 없게 한다.
export function epTargetFromMoveInfo(info) {
  if (!info || info.castle || info.piece !== "P" || info.isCap) return null;
  const [fr] = info.from, [tr, tc] = info.to;
  if (Math.abs(tr - fr) !== 2) return null;
  return [(fr + tr) / 2, tc];
}
// (버그 수정) 직전 더블 푸시로 생기는 앙파상 타깃 칸 (없으면 null). SAN은 도착 칸만 담고 있어,
// 예전엔 "도착 랭크가 4/5랭크인 폰 수"이면 무조건 더블 푸시로 간주했다 — 그런데 폰이 한 칸씩 두
// 번(예: e2-e3, 그다음 턴에 e3-e4) 나눠 전진해도 마지막 수의 도착 칸은 똑같이 4랭크라 이 조건을
// 통과했고, 실제로는 스타팅 칸에서 두 칸을 한 번에 건너뛴 게 아닌데도 앙파상을 허용하는 버그가
// 있었다. 직전 수 바로 이전의 보드에서 실제 출발 칸을 구해, 정말로 두 칸을 건너뛰었는지 검증한다.
export function epTarget(sans) {
  if (!sans || !sans.length) return null;
  const lastRaw = sans[sans.length - 1];
  if (!/^[a-h][1-8]$/.test(lastRaw.replace(/[+#!?]/g, ""))) return null; // 기물 문자/캡처 없는 폰 전진만
  const moverColor = (sans.length - 1) % 2 === 0 ? "w" : "b";
  const prevBoard = boardFromSans(sans.slice(0, -1));
  return epTargetFromMoveInfo(sanSrc(prevBoard, lastRaw, moverColor));
}
export const sqName = (r, c) => FILES[c] + (8 - r);
// (버그 수정) FEN의 캐슬링 권리 필드 — 예전엔 실제 수순과 무관하게 항상 "KQkq"를 그대로 내보내,
// 킹이나 룩이 한 번이라도 움직였다가(캐슬링 권리는 영구히 사라짐) 제자리로 돌아와도 엔진은
// 캐슬링이 여전히 합법이라고 착각했다. 매 수마다(그 수를 두기 직전 보드에서 얻은 sanSrc 정보로)
// 킹/룩이 움직였는지, 또는 상대가 룩의 시작 칸을 그대로 점령(포획)했는지를 반영해 갱신한다 — 한
// 번 잃은 권리는 다시 생기지 않으므로 앞에서부터 한 번만 순서대로 훑으면 된다.
export function updateCastleRights(rights, info, color) {
  if (!info) return rights;
  if (info.castle) return color === "w" ? { ...rights, K: false, Q: false } : { ...rights, k: false, q: false };
  let next = info.piece === "K" ? (color === "w" ? { ...rights, K: false, Q: false } : { ...rights, k: false, q: false }) : rights;
  const homeFlag = (r, c) => (r === 7 && c === 0) ? "Q" : (r === 7 && c === 7) ? "K" : (r === 0 && c === 0) ? "q" : (r === 0 && c === 7) ? "k" : null;
  const fromFlag = homeFlag(info.from[0], info.from[1]); if (fromFlag && next[fromFlag]) next = { ...next, [fromFlag]: false };
  const toFlag = homeFlag(info.to[0], info.to[1]); if (toFlag && next[toFlag]) next = { ...next, [toFlag]: false };
  return next;
}
export function castleRightsStr(rights) { const s = (rights.K ? "K" : "") + (rights.Q ? "Q" : "") + (rights.k ? "k" : "") + (rights.q ? "q" : ""); return s || "-"; }
export function sansToUci(sans) {
  let b = startBoard(); const out = [];
  sans.forEach((s, i) => {
    const color = i % 2 === 0 ? "w" : "b"; const info = sanSrc(b, s, color);
    if (info) {
      if (info.castle) { const rank = color === "w" ? 7 : 0; out.push(FILES[4] + (8 - rank) + FILES[info.castle === "k" ? 6 : 2] + (8 - rank)); }
      else { const [fr, fc] = info.from, [tr, tc] = info.to; out.push(FILES[fc] + (8 - fr) + FILES[tc] + (8 - tr) + (info.promo ? info.promo.toLowerCase() : "")); }
    }
    b = applySan(b, s, color);
  });
  return out;
}
// (20차 기능5) 이미 만들어진 board를 그대로 FEN으로 직렬화 — sansToFen처럼 매번 sans 전체를
// 처음부터 재생(boardFromSans)하지 않아도 되므로, 이미 진행 중인 보드가 있는 호출부(analyzeGame 등)에서
// O(n²) 재생을 피할 수 있다. plyCount는 sans.length와 동일한 의미(선수 결정·풀무브 번호 계산용).
// (버그 수정) castleStr/epStr을 캐슬링 권리·앙파상 필드로 그대로 받는다 — 예전엔 이 두 필드가
// 항상 "KQkq -"로 하드코딩돼 있어, 엔진이 이미 사라진 캐슬링 권리를 합법으로 착각하거나 실제
// 앙파상 기회를 항상 놓쳤다. 호출부가 안 넘기면 "-"(권리 없음/대상 없음)로 안전하게 기본값을
// 둔다 — 예전 버그처럼 "일단 다 된다"고 잘못 알리는 대신, 모르면 "안 된다"고 보수적으로 답한다.
// (v0.3.4 기능) startColor — 표준 시작 위치(백이 0수째 둠)를 전제하던 이 함수를, 임의 FEN에서
// 시작한 리뷰(analyzeGame의 fenRoot)에서도 재사용할 수 있도록 시작 진영을 선택적으로 받는다.
// 안 넘기면(기존 모든 호출부) 예전과 완전히 같게 백이 시작한다고 본다 — 하위 호환.
export function boardToFen(b, plyCount, castleStr, epStr, startColor) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let row = "", empty = 0;
    for (let c = 0; c < 8; c++) { const p = b[r][c]; if (!p) empty++; else { if (empty) { row += empty; empty = 0; } const ch = p.t; row += p.c === "w" ? ch : ch.toLowerCase(); } }
    if (empty) row += empty; rows.push(row);
  }
  const turn = plyIsWhite(plyCount, startColor || "w") ? "w" : "b";
  return rows.join("/") + " " + turn + " " + (castleStr || "-") + " " + (epStr || "-") + " 0 " + (Math.floor(plyCount / 2) + 1);
}
export function sansToFen(sans) {
  const { board, rights, ep } = replaySans(sans);
  return boardToFen(board, sans.length, castleRightsStr(rights), ep ? sqName(ep[0], ep[1]) : "-");
}
// (v0.3.5 기능) 사용자 요청 — v0.3.4에서 "이번 범위를 넘어선다"고 미뤄 둔 FEN 리뷰 관련 작업 중,
// 보드 조작(자유 탐색)·정확한 무승부 판정만 이번에 마저 지원한다(수의 등급·코치 코멘트 같은 MEC
// 채점까지는 여전히 범위 밖 — LearnTab의 기존 FEN 모드도 처음부터 같은 선을 긋고 있었다, goFen
// 참고). boardFromSans/sansToFen(둘 다 표준 시작 위치 전용, 모듈 전역 캐시로 최적화됨)을 그대로
// 두고, fenRoot가 있을 때만 이 보조 함수들로 갈아탄다 — fenRoot 재생은 호출 빈도가 낮아(자유 탐색
// 중에만) 캐시 없이 매번 replayFromFen을 불러도 무방하다.
export function boardOfRoot(fenRoot, sans) { return fenRoot ? replayFromFen(fenRoot, sans).board : boardFromSans(sans); }
export function fenOfRoot(fenRoot, sans) {
  if (!fenRoot) return sansToFen(sans);
  const r = replayFromFen(fenRoot, sans);
  return boardToFen(r.board, sans.length, castleRightsStr(r.rights), r.ep ? sqName(r.ep[0], r.ep[1]) : "-", fenRoot.turn);
}
export function colorOfRoot(fenRoot, plyCount) { return plyIsWhite(plyCount, fenRoot ? fenRoot.turn : "w") ? "w" : "b"; }
// (v0.2.9 기능) 실시간 분석(evaluateMulti)에 더 이상 depth 상한(예전엔 20)을 걸지 않기 위한 값 —
// 분석 탭·게임 리뷰(자유 탐색 엔진 라인·평가치 막대·수 체계 아이콘)가 공유한다. UCI "go depth N"은
// 프로토콜상 숫자가 필요하지만, 스톡피시 WASM이 movetime 몇 초~몇십 초 안에 실제로 도달할 수 있는
// depth(대체로 20~40대)보다 훨씬 큰 값을 줘서 사실상 도달 불가능한 상한으로 만든다 — 그러면 각 단계를
// 실제로 멈추는 건 depth가 아니라 movetime뿐이 되어, 주어진 시간 동안 depth가 막힘없이 계속 늘어난다.
export const MAX_SEARCH_DEPTH = 99;
/* UCI -> SAN (보드 기준). ep를 넘기면 앙파상 캡처도 올바르게 "x"를 붙인다. uci 5번째 글자(승진 기물,
   소문자)가 있으면 승진 기물로 반영한다 — 예전엔 이 글자를 아예 읽지 않아 언더프로모션 계속 수순이
   전부 퀸 승진으로 잘못 표기됐다. */
export function uciToSan(board, uci, color, ep) {
  if (!uci || uci.length < 4) return null;
  const fc = FILES.indexOf(uci[0]), fr = 8 - parseInt(uci[1], 10), tc = FILES.indexOf(uci[2]), tr = 8 - parseInt(uci[3], 10);
  if (fc < 0 || tc < 0 || !board[fr] || !board[fr][fc]) return null;
  const promo = uci.length > 4 ? uci[4].toUpperCase() : undefined;
  return buildSan(board, fr, fc, tr, tc, color, ep, promo);
}
// (v0.1.3 기능) MultiPV 한 줄의 UCI 수 목록(그 줄이 시작하는 위치 prevSans 기준)을 순서대로 SAN으로
// 바꾼다 — 분석 탭 엔진 라인(여러 수 앞까지 미리보기)에서 쓴다. 변환할 수 없는 수를 만나면(드묾)
// 거기서 멈추고 그때까지 변환된 수만 돌려준다.
// (버그 수정) 앙파상 타깃(ep)을 넘기지 않아 매 반복마다 uciToSan이 이를 일반 전진으로 오인했다 —
// isCap이 빠지며 SAN 자체는 만들어지지만(null 아님) 그 앙파상으로 실제로 사라지는 상대 폰이 이후
// 보드 재구성(boardFromSans)에는 반영되지 않아, 다음 반복의 uciToSan이 그 폰이 여전히 있다고 보고
// 완전히 다른(때로는 불가능한) 수로 오판해 null을 반환하며 그 지점에서 라인이 조용히 끊겼다. 매
// 반복마다 직전 수로 새로 생긴 ep 타깃을 계산해 다음 uciToSan 호출에 넘긴다.
// (v0.3.5 기능) fenRoot를 선택적으로 받는다 — 예전엔 항상 표준 시작 위치를 전제해(boardFromSans),
// FEN 리뷰의 실시간 엔진 라인 패널에 그대로 쓰면 PV가 엉뚱한(때로는 불법인) 표기로 보였다("범위가
// 커진다"고 미룬 항목). fenRoot 경로는 표준 경로가 쓰는 전역 재생 캐시(replaySans)가 없어 매번
// replayFromFen부터 다시 재생하지만, 이 함수는 최대 maxPlies(보통 15수 안팎)만 도는 짧은 루프라
// 비용은 무시할 만하다.
export function pvUciToSans(prevSans, uciList, maxPlies, fenRoot) {
  const sans = [];
  const cur = prevSans.slice();
  const n = Math.min(uciList.length, maxPlies || uciList.length);
  if (fenRoot) {
    let { board, ep } = replayFromFen(fenRoot, cur);
    for (let i = 0; i < n; i++) {
      const color = plyIsWhite(cur.length, fenRoot.turn) ? "w" : "b";
      const san = uciToSan(board, uciList[i], color, ep);
      if (!san) break;
      sans.push(san);
      cur.push(san);
      ep = epTargetFromMoveInfo(sanSrc(board, san, color));
      board = applySan(board, san, color);
    }
    return sans;
  }
  let ep = epTarget(cur);
  for (let i = 0; i < n; i++) {
    const color = cur.length % 2 === 0 ? "w" : "b";
    const board = boardFromSans(cur);
    const san = uciToSan(board, uciList[i], color, ep);
    if (!san) break;
    sans.push(san);
    cur.push(san);
    ep = epTargetFromMoveInfo(sanSrc(board, san, color));
  }
  return sans;
}
export function kingPos(board, color) { for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = board[r][c]; if (p && p.c === color && p.t === "K") return [r, c]; } return null; }
export function isAttacked(board, tr, tc, byColor) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== byColor) continue;
    if (p.t === "P") { const dir = byColor === "w" ? -1 : 1; if (tr - r === dir && Math.abs(tc - c) === 1) return true; continue; }
    if (p.t === "K") { if (Math.abs(tr - r) <= 1 && Math.abs(tc - c) <= 1) return true; continue; }
    if (canMove(board, p.t, byColor, r, c, tr, tc, true)) return true;
  }
  return false;
}
export function exposesKing(board, fr, fc, tr, tc, color, ep) {
  const b = board.map((r) => r.slice()); const p = b[fr][fc];
  if (p.t === "P" && fc !== tc && !b[tr][tc] && ep && tr === ep[0] && tc === ep[1]) b[color === "w" ? tr + 1 : tr - 1][tc] = null;
  b[tr][tc] = p; b[fr][fc] = null;
  const kp = kingPos(b, color); if (!kp) return false;
  return isAttacked(b, kp[0], kp[1], color === "w" ? "b" : "w");
}
export function legalDests(board, fr, fc, color, ep) {
  const p = board[fr][fc]; if (!p || p.c !== color) return [];
  const opp = color === "w" ? "b" : "w";
  let out = [];
  for (let tr = 0; tr < 8; tr++) for (let tc = 0; tc < 8; tc++) {
    const tgt = board[tr][tc];
    if (tgt && tgt.c === color) continue;
    const isCap = !!tgt && tgt.c !== color;
    if (canMove(board, p.t, color, fr, fc, tr, tc, isCap)) out.push([tr, tc]);
    else if (p.t === "P" && !tgt && fc !== tc && ep && tr === ep[0] && tc === ep[1] && canMove(board, "P", color, fr, fc, tr, tc, true)) out.push([tr, tc]);
  }
  // 자기 킹을 체크에 노출시키는 수 제거
  out = out.filter(([tr, tc]) => !exposesKing(board, fr, fc, tr, tc, color, ep));
  // 캐슬링: 킹/룩 원위치 + 경로 비어있음 + 체크 통과/진입 금지
  if (p.t === "K" && fc === 4 && (fr === 7 || fr === 0) && !isAttacked(board, fr, 4, opp)) {
    if (board[fr][5] == null && board[fr][6] == null && board[fr][7] && board[fr][7].t === "R" && board[fr][7].c === color && !isAttacked(board, fr, 5, opp) && !isAttacked(board, fr, 6, opp)) out.push([fr, 6]);
    if (board[fr][3] == null && board[fr][2] == null && board[fr][1] == null && board[fr][0] && board[fr][0].t === "R" && board[fr][0].c === color && !isAttacked(board, fr, 3, opp) && !isAttacked(board, fr, 2, opp)) out.push([fr, 2]);
  }
  return out;
}
export function isInCheck(board, color) {
  const kp = kingPos(board, color); if (!kp) return false;
  return isAttacked(board, kp[0], kp[1], color === "w" ? "b" : "w");
}
// (v0.9.5, BUG-376) 대국 종료 판정. 서버(api/pvp-finish.js, api/bot-game.js의 chess.js)와 반드시 같은 규칙이어야 한다. scripts/check-game-end.mjs가 무작위 대국으로 한 수씩 비교한다.
//  예전에는 기물 부족과 50수 규칙이 없었고, 캐슬링 권리와 앙파상을 무시해 아직 두 번 나온 포지션을 세 번으로 세거나 앙파상으로 피할 수 있는 체크를 메이트로 봤다.
/** 어느 쪽도 체크메이트를 만들 수 없는 배치인가: 킹만 남음, 한쪽에 비숍이나 나이트 하나, 또는 남은 기물이 모두 같은 색 칸의 비숍. */
export function isInsufficientMaterial(board) {
  let minors = 0, knights = 0, light = 0, dark = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.t === "K") continue;
    if (p.t === "N") knights++; else if (p.t === "B") { if ((r + c) % 2) dark++; else light++; } else return false;
    minors++;
  }
  return minors <= 1 || (knights === 0 && (light === 0 || dark === 0));
}
/** 시간이 다 된 쪽(loser)의 결과. 상대에게 킹만 남았으면 이길 방법이 없으므로 무승부다(서버 _pvp_resolve_timeout과 같은 규칙). */
export function flagEndState(board, loser) {
  const alone = !board.some((row) => row.some((p) => p && p.c !== loser && p.t !== "K"));
  return alone ? { end: "material" } : { end: "flag", color: loser };
}
/** 무승부로 끝난 종류인가 */
export const isDrawEnd = (end) => end === "stalemate" || end === "threefold" || end === "material" || end === "fifty";
/** 분석, 리뷰의 자유 탐색에서 더 둘 수 없게 막는 무승부. 50수는 실제 대국 기보가 그 뒤로 이어지기도 해 막지 않는다. */
export const isBoardDrawn = (end) => end !== "fifty" && isDrawEnd(end);
// 앙파상으로 실제로 잡을 수 있을 때만 그 칸(잡을 수 없는 앙파상 칸은 같은 포지션으로 본다)
function liveEp(board, ep, color) {
  if (!ep) return null;
  const r = ep[0] + (color === "w" ? 1 : -1);
  for (const c of [ep[1] - 1, ep[1] + 1]) { const p = board[r] && board[r][c]; if (p && p.t === "P" && p.c === color && !exposesKing(board, r, c, ep[0], ep[1], color, ep)) return ep; }
  return null;
}
/** 수순을 따라가며 종료를 판정한다. push(san)으로 한 수씩 두고, end()로 지금 포지션의 상태를, count()로 지금 포지션이 나온 횟수를 묻는다. */
export function trackGame(fenRoot) {
  let board = fenRoot ? fenRoot.board : startBoard(), color = fenRoot ? fenRoot.turn : "w";
  let rights = fenRoot && fenRoot.rights ? fenRoot.rights : { K: !fenRoot, Q: !fenRoot, k: !fenRoot, q: !fenRoot }, ep = liveEp(board, fenRoot && fenRoot.ep, color);
  let quiet = fenRoot && fenRoot.raw ? parseInt(fenRoot.raw.split(/\s+/)[4], 10) || 0 : 0;   // 폰이 움직이거나 기물이 잡힌 뒤 지난 수(백과 흑을 따로 셈)
  const seen = new Map();
  const key = (b, side, rt, e) => { let k = side + castleRightsStr(rt) + (e ? sqName(e[0], e[1]) : ""); for (const row of b) for (const p of row) k += p ? p.c + p.t : "."; return k; };
  const step = (san) => { const info = sanSrc(board, san, color), next = applySan(board, san, color), opp = color === "w" ? "b" : "w"; return { info, next, opp, rt: updateCastleRights(rights, info, color), e: liveEp(next, epTargetFromMoveInfo(info), opp) }; };
  const note = () => { const k = key(board, color, rights, ep); seen.set(k, (seen.get(k) || 0) + 1); };
  note();
  return {
    push(san) { const s = step(san); quiet = s.info && !s.info.castle && (s.info.piece === "P" || s.info.isCap) ? 0 : quiet + 1; board = s.next; rights = s.rt; ep = s.e; color = s.opp; note(); },
    /** 지금 포지션이 나온 횟수 */
    count() { return seen.get(key(board, color, rights, ep)) || 0; },
    /** san을 두면 그 포지션이 몇 번째로 나오는지(두지는 않는다) */
    countAfter(san) { const s = step(san); return (seen.get(key(s.next, s.opp, s.rt, s.e)) || 0) + 1; },
    end() {
      if (!hasAnyLegalMove(board, color, ep)) return isInCheck(board, color) ? { end: "checkmate", color } : { end: "stalemate", color };
      if (isInsufficientMaterial(board)) return { end: "material" };
      if (this.count() >= 3) return { end: "threefold" };
      if (quiet >= 100) return { end: "fifty" };
      return { end: null };
    },
  };
}
// sans가 나타내는 수순이 지금 체크메이트, 스테일메이트, 기물 부족, 3회 동형 반복, 50수로 끝나 있는지 판정한다(진행 중이면 end: null).
// fenRoot가 있으면 그 위치와 차례부터 재생한다(없으면 표준 시작 위치).
export function gameEndState(sans, fenRoot) {
  const g = trackGame(fenRoot);
  for (const san of sans || []) g.push(san);
  return g.end();
}
// (v0.8.1, 사용자 요청) 3회 동형 반복 판정 공용 함수. 엔진은 FEN 하나만 보고 평가해 지나온 수순(반복 횟수)을 모른다. 그래서 이기던 쪽이 같은 포지션을
//  되풀이해 무승부가 되는 수도 "여전히 이기는 수"로 평가됐다(수 등급: 우수한 수, 봇: 계속 반복). 수 등급(lib/moveQuality.js gradeMoveKind repDraw)과
//  봇 수 선택(app/play.jsx pickBotMove)이 이 함수로 지나온 수순을 함께 본다.
/** prevSans 다음에 san을 두면 그 포지션이 몇 번째로 나오는지(1 = 처음). 계산 못 하면 0. */
export function repetitionCountAfter(prevSans, san, fenRoot) {
  try {
    const g = trackGame(fenRoot);
    for (const x of prevSans || []) g.push(x);
    return g.countAfter(san);
  } catch { return 0; }
}
const _repDrawCache = new Map();
/** prevSans 다음의 san이 3회 동형 반복으로 대국을 끝내는 수인가. 같은 질문은 캐시(분석 탭 후보 블록이 렌더마다 묻는다). */
export function isRepetitionDraw(prevSans, san, fenRoot) {
  if (!san || !prevSans || prevSans.length < 7) return false;   // 같은 포지션이 세 번 나오려면 최소 8수(왕복 두 번)가 필요하다
  const k = (fenRoot ? (fenRoot.raw || JSON.stringify(fenRoot.board) + fenRoot.turn) : "") + "|" + prevSans.join(" ") + "|" + san;
  if (_repDrawCache.has(k)) return _repDrawCache.get(k);
  const v = repetitionCountAfter(prevSans, san, fenRoot) >= 3;
  if (_repDrawCache.size > 3000) _repDrawCache.clear();
  _repDrawCache.set(k, v);
  return v;
}
// (v0.6.4) gameEndState 결과를 pvp_games.status 값으로 바꾼다 — 서버(api/pvp-finish.js)가 chess.js로 다시 계산하는 값과 같은 규칙이다.
// 체크메이트면 걸린 쪽의 반대편 승, 스테일메이트·3회 동형 반복은 무승부, 진행 중이면 null. 이 변환을 한 곳에 둬 호출부마다 다르게 쓰지 않는다.
export function pvpStatusFromEnd(es) {
  if (!es || !es.end) return null;
  if (es.end === "checkmate") return es.color === "w" ? "black_won" : "white_won";
  return "draw";
}
// 수순이 이미 끝난 위치인지 안전하게 확인한다(불법 수가 섞여 있으면 재생이 던지므로 null).
export function safeGameEndState(sans) { try { return gameEndState(sans || [], null); } catch { return { end: null }; } }
// (v0.2.3 기능) 무승부로 기록된 대국(chess.com 동기화·마스터 대국 등)의 기보를 그대로 재생해 실제로
// 스테일메이트·3회 동형 반복으로 끝났는지 확인하고, 그 이름을 돌려준다. 둘 다 아니면(기권 없이 서로
// 합의한 경우) "합의 무승부"로 간주한다.
export function drawKindLabel(moves) {
  const end = moves && moves.length ? gameEndState(moves).end : null;
  return end === "stalemate" ? t("스테일메이트") : end === "threefold" ? t("3회 동형 반복") : end === "material" ? t("기물 부족") : end === "fifty" ? t("50수 규칙") : t("합의 무승부");
}
export function buildSanBare(board, fr, fc, tr, tc, color, ep, promo) {
  const p = board[fr][fc]; if (!p) return null;
  if (p.t === "K" && Math.abs(tc - fc) === 2) return tc > fc ? "O-O" : "O-O-O";
  const tgt = board[tr][tc];
  const isCap = (!!tgt && tgt.c !== color) || (p.t === "P" && fc !== tc && !tgt && !!ep && tr === ep[0] && tc === ep[1]);
  const dest = FILES[tc] + (8 - tr);
  if (p.t === "P") {
    let san = (isCap ? FILES[fc] + "x" : "") + dest;
    if ((color === "w" && tr === 0) || (color === "b" && tr === 7)) san += "=" + (promo && /^[QRBN]$/.test(promo) ? promo : "Q");
    return san;
  }
  // (버그 수정, 코드 리뷰 지적) 같은 종류의 기물이 세 개 이상(승진으로 흔히 생김) 같은 칸으로 갈 수
  // 있을 때, 예전엔 이 루프가 매번 disamb를 덮어써 마지막으로 찾은 기물 기준으로만 파일/랭크 하나를
  // 골랐다 — 예를 들어 한쪽은 파일이 같고 다른 쪽은 랭크가 같으면, 파일만(또는 랭크만) 적은 SAN이
  // 여전히 두 후보 중 어느 쪽인지 가려내지 못했다(나중에 sanSrc로 되읽으면 엉뚱한 기물로 해석될 수
  // 있음). 정식 SAN 표기 규칙대로 — 후보들과 파일이 겹치지 않으면 파일만, 파일은 겹치고 랭크는
  // 안 겹치면 랭크만, 파일·랭크 둘 다 겹치는 후보가 있으면 칸 전체(파일+랭크)를 쓴다.
  const others = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === fr && c === fc) continue;
    const o = board[r][c];
    // (v0.9.6, BUG-383) 핀에 걸려 실제로는 둘 수 없는 기물은 세지 않는다(PGN 표준, 서버 chess.js와 같은 표기)
    if (o && o.c === color && o.t === p.t && canMove(board, p.t, color, r, c, tr, tc, isCap) && !exposesKing(board, r, c, tr, tc, color, null)) others.push([r, c]);
  }
  let disamb = "";
  if (others.length) {
    const sameFile = others.some(([, c]) => c === fc);
    const sameRank = others.some(([r]) => r === fr);
    if (!sameFile) disamb = FILES[fc];
    else if (!sameRank) disamb = (8 - fr) + "";
    else disamb = FILES[fc] + (8 - fr);
  }
  return p.t + disamb + (isCap ? "x" : "") + dest;
}
/* 상대에게 어떤 합법수라도 남아있는가 (체크메이트 판정용) */
export function hasAnyLegalMove(board, color, ep = null) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== color) continue;
    if (legalDests(board, r, c, color, ep).length) return true;
  }
  return false;
}
// (UI) 사용자 요청 — 지금 둘 수 있는 합법수 총 개수(승격은 목적지 1칸으로 뭉뚱그려 셈, 이 용도로는
// 충분하다). 1~2개뿐인 "사실상 강제된" 국면에서는 엔진 라인·평가치 박스를 깔끔하게 비우는 데 쓴다.
export function countLegalMoves(board, color, ep) {
  let n = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== color) continue;
    n += legalDests(board, r, c, color, ep).length;
  }
  return n;
}
/* 수가 만드는 체크(+)·체크메이트(#) 기호 */
export function checkSuffix(boardBefore, sanBare, color) {
  const after = applySan(boardBefore, sanBare, color);
  const enemy = color === "w" ? "b" : "w";
  const kp = kingPos(after, enemy); if (!kp) return "";
  if (!isAttacked(after, kp[0], kp[1], color)) return "";
  return hasAnyLegalMove(after, enemy) ? "+" : "#";
}
export const stripSuffix = (s) => (s || "").replace(/[+#]/g, "");
/* 임의의 SAN 에 현재 보드 기준 체크/체크메이트 기호를 부여(표기·매칭 일관성) */
export function decorateSan(boardBefore, sanRaw, color) {
  const bare = stripSuffix(sanRaw);
  const info = sanSrc(boardBefore, sanRaw, color);
  if (!info) return bare;
  return bare + checkSuffix(boardBefore, bare, color);
}
// (v0.7.6, BUG-164) 리뷰 기보 줄·표에 보일 SAN 목록 — stripSuffix로 체크 기호까지 지우던 것을 바로잡는다. 원본 SAN에 +/#가 없으면 그 포지션에서 계산해 붙이고,
// 수를 재현하지 못하면(손상된 기보) 그 수부터는 원본 그대로 둔다. scripts/check-review-ui.mjs가 시험한다.
export function displaySans(fenRoot, sans) {
  const out = [];
  let ok = true;
  for (let i = 0; i < (sans || []).length; i++) {
    const s = sans[i];
    if (!ok || !s) { out.push(s); continue; }
    try {
      const b = boardOfRoot(fenRoot, sans.slice(0, i)), c = colorOfRoot(fenRoot, i);
      if (!sanSrc(b, s, c)) { ok = false; out.push(s); continue; }
      out.push(decorateSan(b, s, c));
    } catch { ok = false; out.push(s); }
  }
  return out;
}
export function buildSan(board, fr, fc, tr, tc, color, ep, promo) {
  const bare = buildSanBare(board, fr, fc, tr, tc, color, ep, promo);
  if (!bare) return null;
  return bare + checkSuffix(board, bare, color);
}
/* (20차) 수순 전체를 시작 위치부터 재생하며 각 수에 체크(+)/체크메이트(#) 기호를 보정 —
   출처(과거 저장 퍼즐, 외부 PGN 등)와 무관하게 기보 '표시'가 항상 올바른 기호를 갖도록 한다.
   재생 불가능한 수를 만나면 그 이후는 원본 그대로 반환(깨진 보드 상태로 잘못 붙이지 않음). */
export function decorateLine(sans) {
  let b = startBoard(); let broken = false;
  return (sans || []).map((s, i) => {
    if (broken || !s) return s;
    const color = i % 2 === 0 ? "w" : "b";
    try {
      if (!sanSrc(b, s, color)) { broken = true; return s; }
      const d = decorateSan(b, s, color);
      b = applySan(b, s, color);
      return d || s;
    } catch { broken = true; return s; }
  });
}
// (사용자 요청, FEN 모드) startColor — 기본은 "w"(표준 시작 위치, 0번 수부터 백)라 기존 모든 호출부는
// 그대로 동작한다. FEN으로 시작한 위치가 흑 차례라면 startColor="b"를 넘겨, 그 위치에서 처음 두는
// 수(ply 0)부터 "1..."으로, 그다음 백의 응수를 "2."으로 표기한다(흑이 먼저 두면 백 차례에서 수
// 번호가 올라가는 표준 PGN 관례와 동일).
export function plyIsWhite(ply, startColor) { return (startColor === "b") ? (ply % 2 === 1) : (ply % 2 === 0); }
export function plyMoveNum(ply, startColor) { return Math.floor((ply + (startColor === "b" ? 1 : 0)) / 2) + 1; }
export function moveNumber(ply, startColor) { return plyMoveNum(ply, startColor) + (plyIsWhite(ply, startColor) ? "." : "..."); }
export const STANDARD_START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const EDITOR_EMPTY_FEN = "8/8/8/8/8/8/8/8 w - - 0 1";
