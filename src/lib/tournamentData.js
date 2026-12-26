// (v0.6.5) 대회 데이터 지연 로드 — 대회마다 한 파일(src/data/tournaments/<id>.json)이고 Vite가 파일마다 별도 덩어리로 나눈다(대회를 열 때만 내려받음).
// 선수 → 대회 검색 색인(tournamentSearch.json)도 처음 검색할 때만 불러온다.
import { liveIndex, loadLiveSearch, loadLiveTournament } from "./liveData.js";   // (v0.9.1) 매일 갱신되는 최신 회차
import { mergeSearch, mergeTournament } from "./liveMerge.js";
const LOADERS = import.meta.glob("../data/tournaments/*.json");
const cache = new Map();
export const hasTournamentData = (id) => !!LOADERS["../data/tournaments/" + id + ".json"] || !!(liveIndex() && liveIndex().byId[id]);
/** 대회 한 곳의 모든 회차 { id, eds }. 없으면 null. */
export function loadTournament(id) {
  const key = "../data/tournaments/" + id + ".json";
  if (!cache.has(key)) cache.set(key, Promise.all([LOADERS[key] ? LOADERS[key]().then((m) => m.default || m) : null, loadLiveTournament(id)]).then(([base, live]) => {
    if (!live) cache.delete(key);   // 최신 자료를 못 받았으면 다음에 열 때 다시 시도
    return mergeTournament(base, live);
  }).catch(() => { cache.delete(key); return null; }));
  return cache.get(key);
}
let searchP = null;
export function loadTournamentSearch() { if (!searchP) searchP = Promise.all([import("../data/tournamentSearch.json"), loadLiveSearch()]).then(([m, live]) => mergeSearch(m.default || m, live)).catch(() => { searchP = null; return null; }); return searchP; }
let profP = null;
/** 마스터 상세 프로필 { p: { "성|이름첫글자": 프로필 } } — 마스터 카드를 처음 열 때만 불러온다. */
export function loadMasterProfiles() { if (!profP) profP = import("../data/masterProfiles.json").then((m) => m.default || m).catch(() => { profP = null; return null; }); return profP; }
