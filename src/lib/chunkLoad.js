// (v0.9.4, BUG-359) 나눠 둔 화면 파일을 못 받았을 때의 처리. 끊긴 것이면 앱을 그대로 두고 기다렸다가 이어서 받고,
// 새 배포로 파일이 사라진 것일 때만 한 번 새로고침한다. 끊긴 채 새로고침하면 앱이 사라지고 브라우저 오류 화면만 남는다.
const CHUNK_ERR = /Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed|error loading dynamically|Unable to preload|MIME type/i;
const KEY = "oc_chunk_reload_at";
const text = (err) => String((err && (err.message || (err.reason && err.reason.message))) || err || "");
export const isChunkError = (err) => CHUNK_ERR.test(text(err));

/** 못 받은 이유: "offline"(서버에 닿지 않음) · "stale"(파일이 사라짐) · "ok"(지금은 받을 수 있음). 사파리는 오류에 주소를 적지 않아 첫 주소로 연결만 본다. */
export async function chunkState(err, get = (u) => fetch(u, { method: "HEAD", cache: "no-store" })) {
  const m = /(?:https?:\/)?\/[^\s"')]+\.(?:m?js|css)/.exec(text(err));
  try {
    const r = await get(m ? m[0] : "/");
    if (r.status >= 500) return "offline";
    // 사라진 파일 주소는 vercel.json의 SPA 설정 때문에 404 대신 첫 화면 HTML이 온다
    return m && (!r.ok || /text\/html/i.test(r.headers.get("content-type") || "")) ? "stale" : "ok";
  } catch { return "offline"; }
}

/** 60초 안에 한 번만 새로고침한다(계속 실패해도 무한 새로고침이 되지 않게). 새로고침했으면 true. */
export function reloadOnce() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { }
  window.location.reload();
  return true;
}
export async function reloadIfStale(err) { if (isChunkError(err) && await chunkState(err) === "stale") reloadOnce(); }

const pause = () => new Promise((done) => {
  const end = () => { clearTimeout(id); window.removeEventListener("online", end); done(); };
  const id = setTimeout(end, 4000); window.addEventListener("online", end);
});
/** 연결 안내(netNotice.jsx)에 알린다. navigator.onLine은 와이파이만 붙어 있으면 인터넷이 안 돼도 연결됨으로 나온다. */
const tell = (on) => window.dispatchEvent(new CustomEvent("oc:net", { detail: on }));

/** load를 부르고, 끊겨서 실패하면 연결될 때까지 기다렸다 다시 부른다. onWait(true/false): 기다림 시작과 끝. */
export async function loadChunk(load, onWait = () => { }, io = { chunkState, reloadOnce, pause, tell }) {
  let waiting = false, retried = false;
  const wait = (v) => { if (waiting !== v) { waiting = v; onWait(v); io.tell(!v); } };
  for (;;) {
    try { const m = await load(); wait(false); return m; }
    catch (e) {
      const why = isChunkError(e) ? await io.chunkState(e) : "";
      if (why === "offline") { wait(true); await io.pause(); continue; }
      if (why === "ok" && !retried) { retried = true; continue; }
      wait(false);
      if (why && io.reloadOnce()) return new Promise(() => { });   // 새로고침되는 동안 오류 화면을 보이지 않는다
      throw e;
    }
  }
}
