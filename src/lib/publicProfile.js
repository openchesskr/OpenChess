// (v0.9.1 보안 BUG-336) 공개 프로필(pub)은 그 계정 주인이 직접 써 넣는 값이다. 글자 자리에 객체가 들어 있으면 그 사람이 나오는 남의 화면이 멈춘다(React는 객체를 그릴 수 없음).
// 서버(_profiles_pub_guard)도 거르지만, 앱은 읽는 통로(supabaseClient의 sbSelect·sbRpc)에서 한 번 더 형식을 맞춘 값만 화면에 넘긴다. 화면마다 따로 검사하지 않는다.
export const PUB_TEXT_KEYS = ["nickname", "displayId", "bio", "title", "chesscom", "photo"];
export const PUB_NUMBER_KEYS = ["xp", "puzzleRating", "solvedCount"];
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const only = (o, type) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === type));

export function cleanPub(pub) {
  if (!isObj(pub)) return {};
  const p = { ...pub };
  for (const k of PUB_TEXT_KEYS) if (k in p && typeof p[k] !== "string") p[k] = "";
  for (const k of PUB_NUMBER_KEYS) if (k in p && !Number.isFinite(p[k])) delete p[k];
  for (const k of ["featuredTitles", "featuredPick", "lessonsDone"]) if (k in p) { if (Array.isArray(p[k])) p[k] = p[k].filter((x) => typeof x === "string"); else delete p[k]; }
  if ("solvedNos" in p) p.solvedNos = Array.isArray(p.solvedNos) ? p.solvedNos.filter((x) => typeof x === "string" || Number.isFinite(x)) : [];
  if ("firstMoves" in p) p.firstMoves = isObj(p.firstMoves) ? { ...only({ white: p.firstMoves.white }, "string"), black: isObj(p.firstMoves.black) ? only(p.firstMoves.black, "string") : {} } : null;
  for (const k of ["mainQuestSummary", "achv"]) if (k in p) p[k] = isObj(p[k]) ? only(p[k], "number") : null;
  return p;
}
// 서버 응답(행 목록 또는 한 행)에서 pub 칸만 정리한다. pub가 없는 응답은 그대로 돌려준다.
const cleanRow = (r) => (isObj(r) && isObj(r.pub) ? { ...r, pub: cleanPub(r.pub) } : isObj(r) && r.pub != null && "username" in r ? { ...r, pub: {} } : r);
export const cleanPubRows = (d) => (Array.isArray(d) ? (d.some((r) => isObj(r) && r.pub != null) ? d.map(cleanRow) : d) : cleanRow(d));
