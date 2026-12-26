// (v0.9.1) 지금 쓰는 FIDE 순위표. 처음에는 앱에 든 자료이고, liveData.js가 더 최근 달의 목록을 받으면 바뀐다.
// 순위표로 표를 만들어 두는 곳은 perFide로 감싸면 목록이 바뀔 때 다시 만든다.
import BUNDLED from "../data/fideRankings.json";
let current = BUNDLED;
export const fideNow = () => current;
export const setFide = (f) => { current = f; };
/** make(순위표)의 결과를 순위표가 바뀔 때만 새로 만든다. */
export function perFide(make) { let key = null, val; return () => { if (key !== current) { key = current; val = make(current); } return val; }; }
