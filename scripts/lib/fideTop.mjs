// (v0.9.1) FIDE 사이트의 "Top 100 Players" 표 읽기 — build-fide-rankings(앱에 넣는 자료)와 update-live-data(매일 갱신)가 함께 쓴다.
const LISTS = { standard: "open", rapid: "men_rapid", blitz: "men_blitz" };
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').trim();
export function parseTop(html, list) {
  const month = (html.match(/(?:Rapid |Blitz )?Top 100 Players ([A-Za-z]+ \d{4})/) || [])[1];
  if (!month) throw new Error(list + ": 제목(월)을 찾지 못함");
  const rows = [];
  for (const tr of html.split("<tr>").slice(1)) {
    const m = tr.match(/<td>(?:<span class="rank_span">)?(\d+)(?:<\/span>)?<\/td>\s*<td><a href=\/profile\/(\d+)>([^<]*)<\/a><\/td>[\s\S]*?height=20>\s*([A-Z]{3})[\s\S]*?rating_column>(\d+)<[\s\S]*?bday_column>(\d{4})?</);
    if (m) rows.push([+m[1], +m[2], decode(m[3]), m[4], +m[5], m[6] ? +m[6] : null]);
  }
  if (rows.length !== 100) throw new Error(list + ": 100명이 아님(" + rows.length + ")");
  rows.forEach((r, i) => { if (r[0] !== i + 1) throw new Error(list + ": 순위가 1부터 이어지지 않음 " + r[0]); if (i && r[4] > rows[i - 1][4]) throw new Error(list + ": 레이팅이 내림차순이 아님 " + r[2]); });
  return { month, rows };
}
/** get(url) → 글자. 세 부문을 받아 fideRankings.json과 같은 형식으로 돌려준다. */
export async function fetchFide(get) {
  const out = { source: "https://ratings.fide.com/a_top.php", month: null, fetched: new Date().toISOString().slice(0, 10), lists: {} };
  for (const [key, list] of Object.entries(LISTS)) {
    const { month, rows } = parseTop(await get("https://ratings.fide.com/a_top.php?list=" + list), list);
    if (out.month && out.month !== month) throw new Error("목록의 월이 서로 다름: " + out.month + " vs " + month);
    out.month = month; out.lists[key] = rows;
  }
  return out;
}

// ── 대체 경로: Lichess의 FIDE 선수 목록 ──
// FIDE 사이트는 GitHub Actions 서버의 접속을 받지 않을 때가 많다(2026-12-26 확인, 연결 시간 초과). Lichess는 매달 FIDE 공식 자료를 그대로 옮겨 실으므로 레이팅이 같다.
const SKIP = new Set([2026961]);   // FIDE 순위표에서 빠진 고인(Lichess 목록에는 남아 있음)
export function parseLichess(html, col) {
  return html.split('<tr class="paginated">').slice(1).map((tr) => {
    const td = [...tr.matchAll(/<td>([^<]*)<\/td>/g)].map((m) => m[1]);
    return [+(/href="\/fide\/(\d+)\//.exec(tr) || [])[1], decode((/player-intro__name">(?:<span[^>]*>[^<]*<\/span>)?(?:&nbsp;|\s)*([^<]*)</.exec(tr) || [])[1] || ""), (/class="flag" title="([A-Z]{3})"/.exec(tr) || [])[1], +td[col]];
  }).filter((r) => r[0] && r[1] && r[2] && r[3] && !SKIP.has(r[0]));
}
/** 가진 순위표(have)와 레이팅이 하나라도 다르면 이달의 새 목록으로 본다. 같으면 have를 그대로 돌려준다(목록에 기준 월이 없어서). */
export function fromLichess(lists, have, now, born = new Map()) {
  let changed = false; const out = { source: "https://lichess.org/fide", month: now.toLocaleDateString("en-US", { year: "numeric", month: "long", timeZone: "UTC" }), fetched: now.toISOString().slice(0, 10), lists: {} };
  const known = new Map(Object.values(have.lists).flat().map((r) => [r[1], r]));
  for (const [k, rows] of Object.entries(lists)) {
    const cur = new Map(have.lists[k].map((r) => [r[1], r[4]]));
    const top = [...rows].sort((a, b) => b[3] - a[3]).slice(0, 100); if (top.length !== 100) throw new Error("Lichess " + k + ": 100명이 아님(" + top.length + ")");
    if (top.some((r) => cur.has(r[0]) && cur.get(r[0]) !== r[3])) changed = true;
    out.lists[k] = top.map((r, i) => { const o = known.get(r[0]); return [i + 1, r[0], r[1], r[2] === "FID" && o ? o[3] : r[2], r[3], (o && o[5]) || born.get(r[0]) || null]; });
  }
  return changed ? out : have;
}
export async function fetchFideFromLichess(get, have, wait) {
  const lists = {}, born = new Map(), known = new Set(Object.values(have.lists).flat().map((r) => r[1]));
  for (const [i, k] of ["standard", "rapid", "blitz"].entries()) { lists[k] = []; for (let p = 1; p <= 4; p++) { lists[k].push(...parseLichess(await get("https://lichess.org/fide?page=" + p + "&order=" + k), i)); await wait(1500); } }
  for (const id of new Set(Object.values(lists).flatMap((l) => l.slice(0, 100)).map((r) => r[0]))) if (!known.has(id)) { born.set(id, JSON.parse(await get("https://lichess.org/api/fide/player/" + id)).year || null); await wait(1000); }
  return fromLichess(lists, have, new Date(), born);
}
