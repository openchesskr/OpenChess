// (v0.9.1) Lichess 중계 이름(BroadcastName) → 도감 대회·회차 연결 규칙. scripts/update-live-data.mjs가 쓴다.
//  id: 도감 대회 id(chessTournaments.js) · re: 중계 이름 · sub: 같은 해에 회차가 여럿일 때의 구분 · stage: 단계 이름(""이면 본 경기)
//  ko: 녹아웃(라운드마다 중계가 따로 있다) · nw: 점수 합계로 우승자를 정할 수 없는 대회(단체전, 승점 방식이 다른 대회, 결선이 따로 있는 대회)
//  위에서부터 처음 맞는 규칙 하나만 쓴다. 도전자 부문·오픈·청소년·여자부는 이름을 정확히 적어 섞이지 않게 한다.
const cap = (m, i = 1) => (m && m[i] ? m[i].trim() : "");
export const LIVE_RULES = [
  { id: "tata", re: /^Tata Steel (Chess|Masters) \d{4}( \| Masters)?$/i },
  { id: "candidates", re: /^FIDE Candidates( Tournament)? \d{4}( \||:) Open$/i },
  { id: "womenCandidates", re: /^FIDE (Women['’]s )?Candidates( Tournament)? \d{4}( \||:) Women$/i },
  { id: "pm_worldchamp", re: /^FIDE World (Chess )?Championship( Match)? \d{4}$/i },
  { id: "womenWcc", re: /^FIDE Women['’]s World (Chess )?Championship( Match)? \d{4}$/i },
  { id: "worldCup", re: /^FIDE World Cup \d{4} \| (Round \d+|Quarter-?finals?|Semi-?finals?|Finals?)/i, ko: 1 },
  { id: "womenWorldCup", re: /^FIDE Women['’]s World Cup \d{4} \| (Round \d+|Quarter-?finals?|Semi-?finals?|Finals?)/i, ko: 1 },
  { id: "grandSwiss", re: /^FIDE Grand Swiss \d{4} \| Open$/i },
  { id: "olympiad", re: /^\d+(st|nd|rd|th) (FIDE )?Chess Olympiad .*\| Open\b/i, nw: 1 },
  { id: "womenOlympiad", re: /^\d+(st|nd|rd|th) (FIDE )?Chess Olympiad .*\| Women\b/i, nw: 1 },
  { id: "euroTeam", re: /^European Team Chess Championships? \d{4} \| Open$/i, nw: 1 },
  { id: "rapidBlitzTeam", re: /^FIDE World (Rapid ?& ?Blitz Team|Team Rapid ?& ?Blitz) (Chess )?Championships \d{4} \| (Rapid|Blitz.*Knockout)/i, stage: (m) => (/^blitz/i.test(m[3]) ? "Blitz Knockout" : ""), nw: 1 },
  { id: "rapidBlitz", re: /^FIDE World Rapid ?& ?Blitz (Chess )?Championships \d{4} (?:\| )?(Rapid|Blitz)\b(.*\bOpen\b.*)$/i, not: /women/i, sub: (m) => cap(m, 2), stage: (m) => (/knockout|stage 2|play-?off/i.test(m[3]) ? "Knockout" : ""), nw: (m) => /blitz/i.test(m[2]) },
  { id: "norway", re: /^Norway Chess \d{4} \| Open$/i, nw: 1 },
  { id: "sinquefield", re: /^(GCT: )?Sinquefield Cup \d{4}( \| (Sinquefield Cup|Playoff))?$/i, stage: (m) => (/playoff/i.test(m[3] || "") ? "Playoff" : "") },
  { id: "superbet", re: /(Superbet|Super)( Romania)?( Chess)? Classic( Romania)?( \d{4})?$/i },
  { id: "gct", re: /(Saint Louis|Croatia|Poland|Romania).*Rapid ?& ?Blitz|Rapid ?& ?Blitz (Croatia|Poland|Romania)|SuperUnited (Croatia)/i, need: /GCT|Super|Saint Louis Rapid/i, not: /junior|women|open/i, sub: (m) => cap(m, 1) || cap(m, 2) || cap(m, 3), stage: (m, n) => (/\| Blitz$/i.test(n) ? "Blitz" : ""), nw: 1 },
  { id: "gct", re: /Grand Chess Tour Finals \| (Semifinals|Finals)$/i, sub: () => "Finals", stage: (m) => (/^semi/i.test(m[1]) ? "Semifinals" : ""), nw: 1 },
  { id: "gashimov", re: /Gashimov Memorial \d{4}( \| (Rapid|Blitz))?$/i, stage: (m) => (/blitz/i.test(m[2] || "") ? "Blitz" : ""), nw: 1 },
  { id: "freestyle", re: /^(FIDE )?Freestyle Chess (World Championship|G\.O\.A\.T\.? Challenge|Grand Slam(?: Tour)?)(?: Finals)?(?: \d{4})?(?: - (Weissenhaus|Paris|Karlsruhe|New York|Delhi|Cape Town)| (Las Vegas))?( Finals)?(?: \d{4})?( \| .*)?$/i,
    not: /qualif|play-?in|women/i, sub: (m, n) => cap(m, 3) || cap(m, 4) || (/world championship/i.test(n) ? "World Championship" : /G\.O\.A\.T/i.test(n) ? "Weissenhaus" : "Finals"), stage: (m) => { const s = cap(m, 6).replace(/^\|\s*/, ""); return /^(finals?|knockout|grand final.*)$/i.test(s) ? "" : s; }, nw: 1 },
  { id: "speedChess", re: /^(Chess\.com )?Speed Chess Championship \d{4}( \| (.*))?$/i, not: /women|junior|qualif|bullet/i, stage: (m) => (/^finals?$/i.test(cap(m, 3)) ? "" : cap(m, 3)), nw: 1 },
  { id: "esports", re: /^Esports World Cup \d{4} \| (Playoffs|Group.*)$/i, stage: (m) => (/^playoffs$/i.test(m[1]) ? "" : "Group Stage"), nw: 1 },
  { id: "totalChess", re: /^Total Chess World Championship Tour( Pilot)? \d{4} \| (.*)$/i, not: /women|open/i, stage: (m) => (/^finals$/i.test(m[2]) ? "" : cap(m, 2).replace(/ \| [A-D]$/, "")), nw: 1 },
  { id: "gcl", re: /Global Chess League \d{4} \| (.*)$/i, stage: (m) => (/^finals?$/i.test(m[1]) ? "Final" : ""), nw: 1 },
  { id: "prague", re: /^Prague (International )?Chess Festival \d{4} \| Masters$/i },
  { id: "uzchess", re: /UzChess Cup( \d{4})? \| Masters$/i },
  { id: "pm_chennai", re: /^Chennai Grand ?Masters \d{4}( \| Masters)?$/i },
  { id: "pm_london", re: /London Chess Classic( \d{4})?( \| Elite|: Masters)$/i },
  { id: "pm_biel", re: /Biel( International Chess Festival)?( \d{4})? \| (Triathlon \| )?Masters (Qualifier|Final)$/i, stage: (m) => (/qual/i.test(m[4]) ? "Qualifier" : ""), nw: 1 },
  { id: "pm_baden", re: /^GRENKE Chess Classic \d{4}$/i },
  { id: "pm_saintlouis", re: /^(\d{4} )?U\.?S\.? Chess Championships?( \d{4})?( \| Open)?$/i },
  { id: "qatar", re: /^Qatar Masters( \d{4})? \| Open A$/i },
  { id: "hastings", re: /^(Caplin )?Hastings (International Chess Congress \d{4}: )?Masters( \d{4})?$/i },
];

/** 중계 이름(과 날짜) → { id, y, k(회차 키), label, stage, ko, nw } 또는 null. 연도는 이름에 적힌 해, 없으면 대국 날짜의 해. */
export function matchBroadcast(name, date) {
  const n = String(name || "").replace(/\s+/g, " ").trim(); if (!n) return null;
  for (const r of LIVE_RULES) {
    const m = r.re.exec(n); if (!m) continue;
    if (r.need && !r.need.test(n)) continue;
    if (r.not && r.not.test(n)) continue;
    let y = +((/\b(20\d\d)\b/.exec(n) || [])[1] || String(date || "").slice(0, 4)); if (!(y >= 2020 && y <= 2100)) return null;
    // 헤이스팅스는 해를 넘겨 열린다 — 이름에 해가 없으면 시작한 해(1월 대국은 지난해)로 적는다
    if (r.id === "hastings" && !/\b20\d\d\b/.test(n) && +String(date || "").slice(5, 7) <= 2) y--;
    const sub = r.sub ? r.sub(m, n) : "", base = n.split(/ \| |: (?=Open$|Women$|Masters$)/)[0];
    return { id: r.id, y, k: String(y) + (sub ? "-" + sub.toLowerCase().replace(/[^a-z0-9]+/g, "") : ""), label: r.sub && r.id === "rapidBlitz" ? base + ", " + sub : base, stage: r.stage ? r.stage(m, n) : "", ko: r.ko ? koOrder(n) : 0, nw: typeof r.nw === "function" ? (r.nw(m) ? 1 : 0) : r.nw || 0 };
  }
  return null;
}
/** 녹아웃 라운드 순서(뒤로 갈수록 큼) */
export function koOrder(n) { const m = /Round (\d+)/i.exec(n); return m ? +m[1] : /quarter/i.test(n) ? 90 : /semi/i.test(n) ? 91 : 92; }

// 규칙에 없는 최상위 대회를 자동으로 새 대회로 넣는 조건(매일 갱신에서만, Lichess가 가장 높은 등급(tier 5)으로 중계한 대회).
const AUTO_NOT = /TCEC|engine|computer|\bU-?\d\d\b|under|youth|junior|cadet|senior|school|amateur|qualif|challenger|futures|women|girls|bughouse|antichess|puzzle|simul|\bvs\.?\b|bundesliga|league|liga|club|\bteams?\b|\| (?!masters|open|elite|classic)/i;
export function autoSeries(tour) {
  const n = String(tour.name || "").replace(/\s+/g, " ").trim();
  if (!(tour.tier >= 5) || AUTO_NOT.test(n)) return null;
  const y = +((/\b(20\d\d)\b/.exec(n) || [])[1] || new Date((tour.dates || [0])[0]).getUTCFullYear());
  const name = n.split(" | ")[0].replace(/\b20\d\d\b/g, "").replace(/^\s*\d+(st|nd|rd|th)\s+/i, "").replace(/^GCT:\s*/i, "").replace(/\s+/g, " ").replace(/^[\s:,-]+|[\s:,-]+$/g, "");
  const slug = name.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 32); if (slug.length < 4 || !(y >= 2020)) return null;
  return { id: "lv_" + slug, y, k: String(y), label: n.split(" | ")[0], stage: "", ko: 0, nw: 0, series: name };
}
