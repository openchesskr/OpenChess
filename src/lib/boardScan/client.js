// 화면 쪽 창구: 사진 파일 → 회색조 그림 → worker.js. 확인 화면(components/boardScanSheet.jsx)이 쓴다.
import { rgbaToGray } from "./tiles.js";
const MAX_SIDE = 1600, TIMEOUT_MS = 45000;

/** 파일 → { gray, width, height, url }. url은 확인 화면에 보여 줄 그림이며 쓰고 나면 release()로 지운다. */
export async function openScanImage(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h); bmp.close();
  const gray = rgbaToGray(cx.getImageData(0, 0, w, h).data, w, h), url = URL.createObjectURL(file);
  return { gray, width: w, height: h, url, release: () => URL.revokeObjectURL(url) };
}

let worker = null, seq = 0;
/** corners를 주면 그 자리만 읽고, 없으면 보드를 찾는다. 못 찾으면 null */
export function scanBoard(gray, corners) {
  if (!worker) worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  const w = worker, id = ++seq;
  return new Promise((resolve, reject) => {
    const end = (fn, v) => { clearTimeout(timer); w.removeEventListener("message", onMsg); w.removeEventListener("error", onErr); fn(v); };
    const drop = (e) => { w.terminate(); if (worker === w) worker = null; end(reject, e); };
    const onMsg = ({ data }) => { if (data.id === id) data.error ? end(reject, new Error(data.error)) : end(resolve, data.result); }, onErr = () => drop(new Error("scan worker failed"));
    const timer = setTimeout(() => drop(new Error("scan timeout")), TIMEOUT_MS);
    w.addEventListener("message", onMsg); w.addEventListener("error", onErr);
    w.postMessage({ id, gray, corners });
  });
}
