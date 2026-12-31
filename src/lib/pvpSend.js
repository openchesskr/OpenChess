// (v0.9.4, BUG-357) 실시간 대국의 수 보내기. 연결이 끊긴 순간 둔 수는 다시 연결되면 보낸다(예전엔 그대로 사라지고 시계만 흘렀다).
//  이미 전달됐는데 응답만 못 받았을 수 있어, 다시 보내기 전에 서버 수순의 길이를 확인한다. 서버도 내 차례가 아니면 거절한다.
/** 연결이 돌아오거나 ms가 지날 때까지 기다린다. */
export const waitOnline = (ms = 1500) => new Promise((res) => { const done = () => { clearTimeout(id); window.removeEventListener("online", done); res(); }; const id = setTimeout(done, ms); window.addEventListener("online", done); });
/** send() 수 보내기, read() 서버 대국 행, ply 이 수를 두기 전의 수 개수, alive() 아직 이 대국을 보고 있는지.
 *  돌려주는 값: null(전달됨) 또는 서버 대국 행(화면을 이 값에 맞춘다). */
export async function sendMoveReliably({ send, read, ply, alive, wait = waitOnline }) {
  for (;;) {
    let refused = false;
    try { await send(); return null; } catch (e) { refused = !!(e && e.status && e.status < 500 && e.status !== 401 && e.status !== 408 && e.status !== 429); }
    for (;;) {
      if (!refused) await wait();
      if (!alive()) return null;
      let row = null; try { row = await read(); } catch { /* 아직 끊김 */ }
      if (row && (refused || row.status !== "active" || (row.sans || []).length !== ply)) return row;
      if (row) break;   // 서버에 아직 없다. 다시 보낸다
      if (refused) await wait();
    }
  }
}
