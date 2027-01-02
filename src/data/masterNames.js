// (v0.6.3) 도감 "마스터" 서쪽 DB 선수·남쪽 FIDE 순위 노드의 이름 표기.
//  · 한국어: src/data/masterKo.json(선수 약 900명 — 챔피언·도전자·대회 우승자는 playerNames.js의 기존 표기를 그대로 가져왔고, 나머지는 AI 초안 · 출처는 항목마다 src에 기록)에서
//    "성, 이름" 그대로 찾고, 없으면 성 + 이름 첫 글자로 찾는다. 그래도 없으면 playerNames.js의 성 검색 → 영문.
//  · 그 밖의 언어: "Given Surname" (예: "Magnus Carlsen"). 이름이 이니셜뿐이면 "A. Surname".
import KO from "./masterKo.json";
import CC from "./masterCountry.json";
import { perFide } from "../lib/fideNow.js";
import { flagEmoji } from "../lib/flags.js";
import { dbPlayerName } from "./playerNames.js";
import { samePerson } from "../lib/masterGiven.js";

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, "").trim();
const splitName = (raw) => { const s = String(raw || "").replace(/\s+/g, " ").trim(), i = s.indexOf(","); return i >= 0 ? [s.slice(0, i).trim(), s.slice(i + 1).trim()] : (() => { const t = s.split(" "); return t.length > 1 ? [t[0], t.slice(1).join(" ")] : [s, ""]; })(); };
// (v0.6.6) 성의 공백·하이픈 차이를 없앤다 — DB "Vachier Lagrave, M"과 FIDE "Vachier-Lagrave, Maxime"가 같은 키가 되어 국적(FRA)을 찾는다.
const keyOf = (raw) => { const [sur, giv] = splitName(raw); return norm(sur).replace(/ /g, "") + "|" + norm(giv).slice(0, 1); };
const BY_KEY = (() => { const m = new Map(); for (const [name, v] of Object.entries(KO.names)) { const k = keyOf(name); if (!m.has(k)) m.set(k, []); m.get(k).push([name, v[0]]); } return m; })();
// 성과 첫 글자가 같아도 이름이 어긋나면 다른 사람이다(BUG-385)
const pick = (m, raw) => { const k = keyOf(raw), e = (m.get(k) || []).find(([n]) => samePerson(n, raw, k)); return e && e[1]; };

export function masterName(raw, lang) {
  if (lang === "ko") {
    const hit = KO.names[raw]; if (hit) return hit[0];
    const byKey = pick(BY_KEY, raw); if (byKey) return byKey;
    return dbPlayerName(raw, "ko");
  }
  const [sur, giv] = splitName(raw);
  if (!giv) return sur;
  return (giv.length <= 2 ? giv.replace(/\.?$/, ".") : giv) + " " + sur;
}

// 국적 → 국기 이모티콘. FIDE 순위에 있는 선수는 FIDE 연맹 코드, DB 선수는 masterCountry.json(위키데이터 시민권 — scripts 아닌 일회성 수집, 이름 → ISO 코드)에서 찾는다. 없으면 빈 문자열.
const fedByKey = perFide((FIDE) => { const m = new Map(); for (const l of Object.values(FIDE.lists)) for (const r of l) { const k = keyOf(r[2]); if (!m.has(k)) m.set(k, []); m.get(k).push([r[2], r[3]]); } return m; });
export function masterFlag(raw, fed) {
  if (fed) return flagEmoji(fed);
  const code = CC[raw] || pick(fedByKey(), raw);
  return code ? flagEmoji(code) : "";
}
