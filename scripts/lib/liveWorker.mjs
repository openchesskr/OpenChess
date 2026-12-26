// (v0.9.1) update-live-data의 작업자 — 수순 목록을 받아 압축 부호로 바꾼다(chess.js 검증이 느려 나눠 돈다).
import { parentPort, workerData } from "node:worker_threads";
import { encodeMoves } from "../../src/lib/moveCodec.js";
parentPort.postMessage(workerData.map((m) => { const e = encodeMoves(m); return [e.code, e.n]; }));
