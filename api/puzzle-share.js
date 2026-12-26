// Vercel 서버리스 함수: 퍼즐 공유(첫 발견자가 서버에 올리기·테마 합치기·개발자 본문 교체)의 유일한 입구(v0.7.0 보안, BUG-121).
// 예전에는 브라우저가 DB 함수를 직접 불러, 이 번호에 무슨 내용이든 먼저 올릴 수 있었다(first-writer squatting). 이제 서버가 올라오는 퍼즐을 chess.js로 검증한다.
//  · id와 번호가 맞아야 하고(FNV 해시), id·이름 등 문자열 길이·형식 제한
//  · 시작 위치(FEN 퍼즐) 또는 표준 시작 위치에서 setupSans·mistakeSan을 재생해 합법이어야 하고,
//  · 정답 트리(tree)의 모든 노드 수가 부모 위치에서 합법이어야 하며(깊이 60·노드 3000 이하), 옛 형식(lines)이면 각 풀이가 합법이어야 한다.
// 비로그인(게스트)도 올릴 수 있다(크라우드소싱 유지) — IP당 분당 30회, 로그인 사용자는 분당 60회. 저장은 service_role 전용 RPC(puzzle_share_put_verified)가 한다.
// 남는 한계: 합법적이지만 엔진으로 검증되지 않은 라인, 일부러 같은 번호로 충돌하는 다른 id는 서버가 판별할 수 없다(같은 번호에 이미 다른 id가 있으면 거부 — BUGS.md BUG-121).
import { Chess } from "chess.js";
import { supabaseEnv, rateLimited, authUser, clientIp } from "./_lib/server.js";
import { withCors } from "./_lib/cors.js";

export function puzzleNoOf(id) {
  if (typeof id !== "string" || !id || /[^\x01-\x7f]/.test(id)) return null;
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 900000 + 100000;
}

const MAX_DEPTH = 60, MAX_NODES = 3000;
// (v0.8.7 퍼즐 개편, BUG-266) 정답 트리 노드의 문자 필드 형식 — 문제 표시(q)·이유 키(why)·정답 인정(accept)·대안 수(alts)·판정 규칙(rule)·제작자 설명(note).
//  제작자 설명은 다른 사람의 풀이 화면에 그대로 보이므로 길이를 제한한다(화면은 React가 글자로만 그린다).
export const NOTE_MAX = 140;
const strArr = (v, n, len) => v == null || (Array.isArray(v) && v.length <= n && v.every((x) => typeof x === "string" && x.length <= len));
export function nodeFieldsOk(k) {
  if (k.q != null && k.q !== 1 && k.q !== true) return false;
  if (k.note != null && (typeof k.note !== "string" || k.note.length > NOTE_MAX)) return false;
  if (k.rule != null && (typeof k.rule !== "string" || k.rule.length > 16)) return false;
  if (k.kind != null && (typeof k.kind !== "string" || k.kind.length > 16)) return false;
  if (k.tag != null && (typeof k.tag !== "string" || k.tag.length > 24)) return false;
  return strArr(k.why, 12, 40) && strArr(k.accept, 16, 14) && strArr(k.alts, 16, 14);
}
function rootPosition(d) {
  // 클라이언트(genPuzzleTree)와 동일: setupSans가 비어 있을 때만 fen을 시작 위치로 쓰고, 그 뒤에 setupSans·mistakeSan을 순서대로 둔다.
  if (d.fen != null && typeof d.fen !== "string") return null;
  if (d.mistakeSan != null && typeof d.mistakeSan !== "string") return null;
  if (d.setupSans != null && (!Array.isArray(d.setupSans) || d.setupSans.length > 120)) return null;
  for (const san of d.setupSans || []) if (typeof san !== "string" || !san || san.length > 12) return null;
  if (d.mistakeSan === "") return null;
  // fen은 setupSans가 있어 쓰이지 않더라도 저장되므로 항상 길이·합법성을 검증한다(다른 소비자가 읽어도 안전하게).
  if (d.fen) { if (d.fen.length > 100) return null; try { new Chess().load(d.fen); } catch { return null; } }
  const setup = [...(d.setupSans || []), d.mistakeSan].filter(Boolean);
  const c = new Chess();
  if (!(d.setupSans && d.setupSans.length) && d.fen) c.load(d.fen);
  for (const san of setup) { if (typeof san !== "string" || san.length > 12) return null; try { c.move(san); } catch { return null; } }
  return c;
}
function treeLegal(root, tree) {
  let nodes = 0;
  const walk = (node, fen, depth) => {
    if (!node || typeof node !== "object" || depth > MAX_DEPTH) return false;
    const kids = node.children == null ? [] : node.children;
    if (!Array.isArray(kids)) return false;
    for (const k of kids) {
      if (!k || typeof k.san !== "string" || k.san.length > 14 || ++nodes > MAX_NODES || !nodeFieldsOk(k)) return false;
      const c = new Chess(fen);
      try { c.move(k.san); } catch { return false; }
      if (!walk(k, c.fen(), depth + 1)) return false;
    }
    return true;
  };
  return walk(tree, root.fen(), 0);
}
function linesLegal(root, lines) {
  if (!Array.isArray(lines) || lines.length > 200) return false;
  for (const l of lines) {
    const sol = l && (l.solution || l.sans);
    if (!Array.isArray(sol) || sol.length > MAX_DEPTH) return false;
    const c = new Chess(root.fen());
    for (const san of sol) { if (typeof san !== "string" || san.length > 14) return false; try { c.move(san); } catch { return false; } }
  }
  return true;
}
// (v0.7.7) 게임 끝내기(checkmate) 퍼즐 — 정답 트리의 모든 끝이 실제 체크메이트인지 다시 두어 확인하고, 주 라인(맨 앞 가지)이 끝나는 체크메이트 장면의
//  키(mateKey = FEN 기물 배치 + 차례)와 길이(mateLen = 반수)를 서버가 직접 계산해 덮어쓴다(브라우저 값은 믿지 않는다). 같은 키의 기존 퍼즐과 중복 판정은 handler에서.
//  규칙은 src/lib/matePuzzle.js와 같다(MATE_* 상수·판정 — scripts/check-mate-puzzle.mjs가 두 곳이 같은지 검사).
export const MATE_PUZZLE_MIN_PLIES = 3, MATE_PUZZLE_MAX_PLIES = 15, MATE_KEY_MAX_PUZZLES = 2;
export function mateInfo(root, tree) {
  if (!tree || typeof tree !== "object") return null;
  let ok = true, main = null;
  const walk = (node, fen, path) => {
    const kids = (node.children || []).filter((k) => k && k.pass !== false);
    if (!kids.length) {
      if (!path.length) { ok = false; return; }
      const c = new Chess(fen);
      if (!c.isCheckmate()) ok = false;
      else if (!main) main = { fen, len: path.length };
      return;
    }
    for (const k of kids) { const c = new Chess(fen); try { c.move(k.san); } catch { ok = false; return; } walk(k, c.fen(), [...path, k.san]); if (!ok) return; }
  };
  walk(tree, root.fen(), []);
  if (!ok || !main) return null;
  const p = main.fen.split(" ");
  return { mateKey: p[0] + " " + p[1], mateLen: main.len };
}
export function mateDuplicateVerdict(existing, newLen) {
  const list = (existing || []).filter((x) => x && Number.isFinite(x.mateLen));
  if (!list.length) return { ok: true };
  const longest = list.reduce((a, b) => (b.mateLen > a.mateLen ? b : a));
  if (longest.mateLen >= newLen) return { ok: false, reason: "longer_exists", existing: longest };
  if (list.length >= MATE_KEY_MAX_PUZZLES) return { ok: false, reason: "cap", existing: longest };
  return { ok: true };
}
export const PUZZLE_THEMES = ["sacrifice", "checkmate"];
export function validatePuzzle(no, d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return "invalid";
  if (typeof d.id !== "string" || d.id.length > 400 || puzzleNoOf(d.id) !== no) return "number does not match id";
  // (v0.8.8) "study:" id와 study 필드는 추가 학습 퍼즐(openchesskr 명의, 서버가 만든 본문) 전용 — 이 길로는 받지 않는다(번호 선점·사칭 방지)
  if (d.id.startsWith("study:") || d.study != null) return "reserved id";
  if (d.name != null && (typeof d.name !== "string" || d.name.length > 120)) return "invalid name";
  if (JSON.stringify(d).length > 300000) return "too large";
  delete d.qtree;   // (v0.8.7 5단계) 다시 분류본은 quiz_classify로만(올리는 사람이 임의 정리본으로 라인 수를 정하지 못하게)
  // (v0.8.3, 사용자 요청) 퍼즐 테마는 기물 희생하기(sacrifice)·게임 끝내기(checkmate) 두 가지만 — 그 밖의 테마(없앤 advantage·punish 포함)가
  //  붙었거나 테마가 하나도 없으면 받지 않는다. 옛 단수 필드(theme)도 같은 규칙.
  if (!Array.isArray(d.themes) || !d.themes.length || d.themes.length > PUZZLE_THEMES.length || d.themes.some((x) => !PUZZLE_THEMES.includes(x))) return "unsupported theme";
  if (d.theme != null && !PUZZLE_THEMES.includes(d.theme)) return "unsupported theme";
  const root = rootPosition(d);
  if (!root) return "illegal start";
  // 합법성 검사 사슬(tree → lines → solution)은 그대로 한 덩어리로 두고, 게임 끝내기 검사는 그 뒤에 따로 돈다.
  // (v0.7.7 보안 수정) 처음엔 게임 끝내기 블록을 이 사슬 한가운데 끼워 넣어 else-if가 이어져 버려, mateKey 필드나 checkmate 테마를 붙이면 lines·solution 합법성 검사를 건너뛸 수 있었다.
  if (d.tree != null) { if (typeof d.tree !== "object" || !treeLegal(root, d.tree)) return "illegal tree"; }
  else if (d.lines != null) { if (!linesLegal(root, d.lines)) return "illegal lines"; }
  else if (d.solution != null) { if (!linesLegal(root, [{ solution: d.solution }])) return "illegal solution"; }
  if (Array.isArray(d.themes) && d.themes.includes("checkmate")) {
    const mi = d.tree ? mateInfo(root, d.tree) : null;
    if (!mi) return "checkmate puzzle must end in checkmate";
    if (mi.mateLen < MATE_PUZZLE_MIN_PLIES) return "checkmate puzzle too short";
    if (mi.mateLen > MATE_PUZZLE_MAX_PLIES) return "checkmate puzzle too long";   // (보안) 일부러 늘인 수순으로 같은 장면을 선점하지 못하게 상한
    d.mateKey = mi.mateKey; d.mateLen = mi.mateLen;   // 서버 계산값으로 덮어쓴다
  } else { delete d.mateKey; delete d.mateLen; }
  return null;
}

// (v0.8.7 보안, BUG-266) 생성자(또는 개발자)의 라인 편집 저장 — 예전엔 브라우저가 puzzle_creator_save RPC로 트리를 검증 없이 바꿨다.
//  저장된 퍼즐의 시작 위치에서 새 트리·라인이 합법인지, 노드 필드 형식이 맞는지, 게임 끝내기 퍼즐이면 모든 라인이 체크메이트로 끝나는지 확인한 뒤
//  서버 전용 RPC(puzzle_creator_save_verified)로 저장한다. 생성자 본인·1시간 주기 검사는 그 RPC가 한다.
async function creatorSave(env, user, body, res) {
  if (!user) { res.status(401).json({ error: "login_required" }); return; }
  const { no, tree, lines, tagSeq, target, puzzleType } = body;
  if (!Number.isInteger(no) || no < 100000 || no > 999999) { res.status(400).json({ error: "invalid" }); return; }
  if (!tree || typeof tree !== "object" || Array.isArray(tree) || !Array.isArray(lines) || JSON.stringify({ tree, lines }).length > 300000) { res.status(400).json({ error: "invalid tree" }); return; }
  if (tagSeq != null && !(Number.isInteger(tagSeq) && tagSeq >= 0 && tagSeq < 100000)) { res.status(400).json({ error: "invalid" }); return; }
  if (target != null && !(Number.isInteger(target) && target >= 0 && target <= 5000)) { res.status(400).json({ error: "invalid" }); return; }
  if (puzzleType != null && !(typeof puzzleType === "string" && puzzleType.length <= 16)) { res.status(400).json({ error: "invalid" }); return; }
  let stored;
  try {
    const q = await fetch(env.url + "/rest/v1/puzzles?no=eq." + no + "&select=data", { headers: { apikey: env.service, Authorization: "Bearer " + env.service } });
    const rows = q.ok ? await q.json() : null;
    stored = Array.isArray(rows) && rows[0] ? rows[0].data : null;
  } catch { res.status(502).json({ error: "unavailable" }); return; }
  if (!stored) { res.status(404).json({ error: "not_found" }); return; }
  const root = rootPosition(stored);
  if (!root) { res.status(400).json({ error: "illegal start" }); return; }
  if (!treeLegal(root, tree)) { res.status(400).json({ error: "illegal tree" }); return; }
  if (!linesLegal(root, lines)) { res.status(400).json({ error: "illegal lines" }); return; }
  const themes = Array.isArray(stored.themes) ? stored.themes : stored.theme ? [stored.theme] : [];
  if (themes.includes("checkmate")) {
    const mi = mateInfo(root, tree);
    if (!mi || mi.mateLen < MATE_PUZZLE_MIN_PLIES || mi.mateLen > MATE_PUZZLE_MAX_PLIES) { res.status(400).json({ error: "checkmate puzzle must end in checkmate" }); return; }
  }
  try {
    const r = await fetch(env.url + "/rest/v1/rpc/puzzle_creator_save_verified", {
      method: "POST", headers: { apikey: env.service, Authorization: "Bearer " + env.service, "Content-Type": "application/json" },
      body: JSON.stringify({ p_actor: user.id, p_no: no, p_tree: tree, p_lines: lines, p_tag_seq: tagSeq ?? null, p_target: target ?? null, p_puzzle_type: puzzleType ?? null }),
    });
    const text = await r.text();
    if (!r.ok) {
      if (/edit_cooldown/.test(text)) { res.status(429).json({ error: "edit_cooldown" }); return; }
      if (/not_puzzle_creator/.test(text)) { res.status(403).json({ error: "not_puzzle_creator" }); return; }
      res.status(502).json({ error: "rejected" }); return;
    }
    res.status(200).json({ ok: true });
  } catch { res.status(502).json({ error: "unavailable" }); }
}

// (v0.8.7 퍼즐 개편 5단계) 옛 퍼즐 다시 분류본(qtree) 검증 — 원본 트리의 부분 트리여야 한다(새 수·통과 불가 수 없음),
//  라인 끝(내 수)의 태그는 원본 라인 끝 태그 중 하나이고 겹치지 않으며, 라인마다 문제 수(q)가 하나 이상. 반환: 오류 문자열 또는 null.
const keyOf = (san) => String(san || "").replace(/[+#!?]+$/g, "");
export function qtreeVerdict(base, qtree) {
  if (!base || typeof base !== "object" || !qtree || typeof qtree !== "object" || Array.isArray(qtree)) return "invalid tree";
  const baseTags = new Set();
  (function w(n) { const k = (n.children || []).filter((x) => x && x.pass !== false); if (!k.length) { if (n.tag) baseTags.add(n.tag); return; } for (const x of k) w(x); })(base);
  if ((base.children || []).some((function hasQ(n) { return n && (n.q || (n.children || []).some(hasQ)); }))) return "not legacy";
  const used = new Set();
  let nodes = 0, leaves = 0, err = null;
  const walk = (q, b, depth, qSeen) => {
    if (err) return;
    if (!Array.isArray(q.children == null ? [] : q.children)) { err = "invalid tree"; return; }
    const kids = q.children || [];
    if (!kids.length) {
      if (depth === 0) { err = "empty"; return; }
      if (depth % 2 === 0) { err = "line must end with a user move"; return; }
      if (typeof q.tag !== "string" || !baseTags.has(q.tag) || used.has(q.tag)) { err = "bad tag"; return; }
      if (!qSeen) { err = "line without quiz move"; return; }
      used.add(q.tag); leaves++; return;
    }
    if (depth > MAX_DEPTH) { err = "too deep"; return; }
    for (const k of kids) {
      if (!k || typeof k.san !== "string" || k.pass === false || ++nodes > MAX_NODES || !nodeFieldsOk(k)) { err = "invalid node"; return; }
      const bk = (b.children || []).find((x) => x && x.pass !== false && keyOf(x.san) === keyOf(k.san));
      if (!bk || bk.san !== k.san) { err = "not a subtree"; return; }
      if (k.q && depth % 2 === 1) { err = "quiz mark on opponent move"; return; }
      walk(k, bk, depth + 1, qSeen || !!k.q);
      if (err) return;
    }
  };
  walk(qtree, base, 0, false);
  if (!err && !leaves) err = "empty";
  return err;
}
async function quizClassify(env, user, body, res) {
  if (!user) { res.status(401).json({ error: "login_required" }); return; }
  const { no, qtree } = body;
  if (!Number.isInteger(no) || no < 100000 || no > 999999) { res.status(400).json({ error: "invalid" }); return; }
  if (qtree != null && (typeof qtree !== "object" || JSON.stringify(qtree).length > 300000)) { res.status(400).json({ error: "invalid tree" }); return; }
  let stored;
  try {
    const q = await fetch(env.url + "/rest/v1/puzzles?no=eq." + no + "&select=data", { headers: { apikey: env.service, Authorization: "Bearer " + env.service } });
    const rows = q.ok ? await q.json() : null;
    stored = Array.isArray(rows) && rows[0] ? rows[0].data : null;
  } catch { res.status(502).json({ error: "unavailable" }); return; }
  if (!stored) { res.status(404).json({ error: "not_found" }); return; }
  if (qtree != null) {
    if (!stored.tree || typeof stored.tree !== "object") { res.status(400).json({ error: "no tree" }); return; }
    const why = qtreeVerdict(stored.tree, qtree);
    if (why) { res.status(400).json({ error: why }); return; }
    const themes = Array.isArray(stored.themes) ? stored.themes : stored.theme ? [stored.theme] : [];
    if (themes.includes("checkmate")) { const root = rootPosition(stored); if (!root || !mateInfo(root, qtree)) { res.status(400).json({ error: "checkmate puzzle must end in checkmate" }); return; } }
  }
  try {
    const r = await fetch(env.url + "/rest/v1/rpc/puzzle_quiz_save_verified", {
      method: "POST", headers: { apikey: env.service, Authorization: "Bearer " + env.service, "Content-Type": "application/json" },
      body: JSON.stringify({ p_actor: user.id, p_no: no, p_qtree: qtree ?? null }),
    });
    const text = await r.text();
    if (!r.ok) { res.status(/not_puzzle_creator/.test(text) ? 403 : 502).json({ error: /not_puzzle_creator/.test(text) ? "not_puzzle_creator" : "rejected" }); return; }
    res.status(200).json({ ok: true });
  } catch { res.status(502).json({ error: "unavailable" }); }
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ error: "POST 요청만 지원합니다." }); return; }
  const env = supabaseEnv();
  if (!env) { res.status(500).json({ error: "서버에 아직 설정되지 않았어요." }); return; }
  const user = await authUser(env, req);
  if (req.body && req.body.mode === "creator_save") {
    if (await rateLimited(env, user ? [["pcsave:u:" + user.id, 20, 60]] : [["pcsave:ip:" + clientIp(req), 10, 60]])) { res.status(429).json({ error: "rate_limited" }); return; }
    await creatorSave(env, user, req.body, res); return;
  }
  if (req.body && req.body.mode === "quiz_classify") {
    if (await rateLimited(env, user ? [["pqclass:u:" + user.id, 30, 60]] : [["pqclass:ip:" + clientIp(req), 10, 60]])) { res.status(429).json({ error: "rate_limited" }); return; }
    await quizClassify(env, user, req.body, res); return;
  }
  // (v0.8.8, 사용자 요청) 추가 학습 카드의 퍼즐을 openchesskr 명의로 실시간 등록 — 레슨 id·Lichess 퍼즐 id만 받는다(api/_lib/studyPuzzles.js)
  if (req.body && req.body.mode === "study") {
    if (await rateLimited(env, [["pstudy:ip:" + clientIp(req), 30, 60]])) { res.status(429).json({ error: "rate_limited" }); return; }
    const { studyRegister } = await import("./_lib/studyPuzzles.js");
    await studyRegister(env, req.body, res, puzzleNoOf); return;
  }
  const rules = user ? [["pshare:u:" + user.id, 60, 60]] : [["pshare:ip:" + clientIp(req), 30, 60]];
  if (await rateLimited(env, rules)) { res.status(429).json({ error: "rate_limited" }); return; }
  const { no, data, public: isPublic } = req.body || {};
  if (!Number.isInteger(no) || no < 100000 || no > 999999) { res.status(400).json({ error: "invalid" }); return; }
  const why = validatePuzzle(no, data);
  if (why) { res.status(400).json({ error: why }); return; }
  // (v0.7.7) 게임 끝내기 중복 방지 — 같은 체크메이트 장면의 기존 퍼즐이 같거나 더 길면, 또는 이미 상한(2개)이면 거부(409 duplicate_mate)
  if (data.mateKey) {
    // (v0.7.7 보안) 게임 끝내기 퍼즐은 로그인한 사용자만 올린다 — 게스트가 같은 장면을 대량으로 선점해 남의 생성을 막지 못하게.
    if (!user) { res.status(401).json({ error: "login_required" }); return; }
    try {
      // (보안) 공개 퍼즐 + 올리는 사람 자신의 비공개 퍼즐만 센다 — 남의 비공개 퍼즐의 존재가 드러나거나 그것으로 선점되지 않게.
      //  비공개로 올렸다가 공개로 바꾸는 우회는 SQL puzzle_set_visibility가 같은 규칙을 다시 적용해 막는다. 기존 퍼즐 id는 응답에 담지 않는다.
      const q = await fetch(env.url + "/rest/v1/puzzles?select=data->>id,data->>mateLen&or=(is_public.eq.true,creator_uid.eq." + encodeURIComponent(user.id) + ")&data->>mateKey=eq." + encodeURIComponent(data.mateKey) + "&limit=20", { headers: { apikey: env.service, Authorization: "Bearer " + env.service } });
      const rows = q.ok ? await q.json() : [];
      const others = (Array.isArray(rows) ? rows : []).filter((r) => r && r.id !== data.id).map((r) => ({ id: r.id, mateLen: Number(r.mateLen) }));
      const v = mateDuplicateVerdict(others, data.mateLen);
      if (!v.ok) { res.status(409).json({ error: "duplicate_mate", reason: v.reason }); return; }   // 기존 퍼즐 id는 돌려주지 않는다
    } catch { res.status(502).json({ error: "unavailable" }); return; }
  }
  try {
    const r = await fetch(env.url + "/rest/v1/rpc/puzzle_share_put_verified", {
      method: "POST", headers: { apikey: env.service, Authorization: "Bearer " + env.service, "Content-Type": "application/json" },
      body: JSON.stringify({ p_actor: user ? user.id : null, p_no: no, p_data: data, p_public: isPublic !== false }),
    });
    const text = await r.text();
    if (!r.ok) { res.status(r.status === 400 ? 409 : 502).json({ error: /collision/.test(text) ? "collision" : /duplicate_mate/.test(text) ? "duplicate_mate" : "rejected" }); return; }
    res.status(200).json({ ok: true });
  } catch { res.status(502).json({ error: "unavailable" }); }
}

export default withCors(handler);
