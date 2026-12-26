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
