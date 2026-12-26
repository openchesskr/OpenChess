// (v0.9.1) 마스터 도감의 최신 자료(FIDE 랭킹, 국제대회) 불러오기.
//  자료는 GitHub Actions가 매일 live-data 브랜치에 올린다(scripts/update-live-data.mjs). 사이트를 새로 배포하거나 앱을 업데이트하지 않아도 반영된다.
//  처음에는 앱에 든 자료로 바로 그리고, 최신 자료가 도착하면 바꿔 그린다. 받지 못하거나 형식이 어긋나면 앱에 든 자료를 그대로 쓴다.
import { useEffect, useState } from "react";
import { fideNow, setFide } from "./fideNow.js";
import { newerFide, validFide, validIndex, validTournament } from "./liveMerge.js";

const HOSTS = ["https://cdn.jsdelivr.net/gh/openchesskr/openchess@live-data/", "https://raw.githubusercontent.com/openchesskr/openchess/live-data/"];
let index = null, version = 0, started = null;
const subs = new Set();
const bump = () => { version++; subs.forEach((f) => f(version)); };

/** 두 주소를 차례로 시도한다. 둘 다 안 되거나 check가 거절하면 null. tag가 바뀌면 브라우저 캐시를 쓰지 않는다. */
async function getJson(path, tag, check) {
  for (const h of HOSTS) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000);
    try { const r = await fetch(h + path + "?v=" + encodeURIComponent(tag), { signal: ac.signal, credentials: "omit" }); if (r.ok) { const v = check(await r.json()); if (v) return v; } } catch { /* 다음 주소 */ } finally { clearTimeout(tm); }
  }
  return null;
}
export const liveIndex = () => index;
export function loadLive() {
  if (started) return started;
  const day = new Date().toISOString().slice(0, 10);
  started = Promise.all([
    getJson("fide.json", day, validFide).then((f) => { if (f && newerFide(fideNow(), f) === f) { setFide(f); bump(); } }),
    getJson("tournaments.json", day, validIndex).then((x) => { if (x) { index = x; bump(); } else started = null; }),   // 실패하면 다음에 화면을 열 때 다시 시도
  ]);
  return started;
}
export async function loadLiveTournament(id) { await loadLive(); const L = index && index.byId[id]; return L ? getJson("t/" + id + ".json", L.h, (d) => validTournament(d, id)) : null; }
export async function loadLiveSearch() { await loadLive(); return index ? getJson("search.json", index.updated, (x) => (x && Array.isArray(x.t) && x.p ? x : null)) : null; }
/** 최신 자료를 불러오고, 도착하면 다시 그리게 하는 훅. 값은 자료가 바뀔 때마다 커지는 번호다. */
export function useLiveData() {
  const [v, setV] = useState(version);
  useEffect(() => { subs.add(setV); setV(version); loadLive(); return () => { subs.delete(setV); }; }, []);
  return v;
}
