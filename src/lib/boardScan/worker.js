// 사진 인식은 이 작업자 안에서만 한다. 사진은 기기 밖으로 나가지 않는다(가중치 파일만 우리 사이트에서 받는다).
import { GENERAL, OPENCHESS, unpackWeights } from "./net.js";
import { readBoardAt, recognizeBoard } from "./recognize.js";

const load = async (url, shape) => { const r = await fetch(url); if (!r.ok) throw new Error("weights " + r.status); return unpackWeights(await r.arrayBuffer(), shape); };
let nets = null;
const getNets = () => (nets = nets || Promise.all([load(new URL("./general.bin", import.meta.url), GENERAL), load(new URL("./openchess.bin", import.meta.url), OPENCHESS)])
  .then(([general, openchess]) => ({ general, openchess })).catch((e) => { nets = null; throw e; }));

self.onmessage = async ({ data: { id, gray, corners } }) => {
  try { const n = await getNets(); self.postMessage({ id, result: corners ? readBoardAt(gray, corners, n) : recognizeBoard(gray, n) }); }
  catch (e) { self.postMessage({ id, error: String((e && e.message) || e) }); }
};
