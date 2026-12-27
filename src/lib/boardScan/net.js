// 칸 분류 신경망의 실행기. onnxruntime(약 11MB)을 들이지 않으려고 필요한 계산만 직접 쓴다.
/** 칸 그림(32×32 회색조, 0~1) 64장 → 칸마다 13가지 확률. 합성곱 3층과 완전 연결 2층을 직접 계산한다. */
const CELL = 32;
/** 층의 크기: 합성곱 3층의 채널 수와 완전 연결층의 폭. 가중치 파일은 16비트 실수를 층 순서(가중치, 편향)로 이어 붙인 것이다. */
export const GENERAL = { channels: [32, 64, 64], hidden: 256 }, OPENCHESS = { channels: [24, 48, 48], hidden: 128 };

/** 16비트 부동소수점 가중치를 32비트로 푼다. */
export function unpackWeights(buf, { channels, hidden }) {
  const h = new Uint16Array(buf), f = new Float32Array(h.length);
  for (let i = 0; i < h.length; i++) { const s = h[i] & 0x8000 ? -1 : 1, e = (h[i] >> 10) & 31, m = h[i] & 1023; f[i] = e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -24 * m; }
  let p = 0; const take = (n) => f.subarray(p, (p += n));
  const conv = channels.map((b, i) => [i ? channels[i - 1] : 1, b]).map(([a, b]) => ({ a, b, w: take(a * b * 9), bias: take(b) }));
  const fc = [[channels[2] * 16, hidden], [hidden, 13]].map(([a, b]) => ({ a, b, w: take(a * b), bias: take(b) }));
  if (p !== f.length) throw new Error("board scan weights: size mismatch");
  return { conv, fc };
}

/** 3×3 합성곱(가장자리 0) + ReLU + 2×2 최댓값. 입력과 출력은 채널별로 이어 붙인 배열. */
function convPool(x, n, { a, b, w, bias }) {
  const W = n + 2, pad = new Float32Array(a * W * W), h = n >> 1, out = new Float32Array(b * h * h), acc = new Float32Array(n * n);
  for (let c = 0; c < a; c++) for (let y = 0; y < n; y++) pad.set(x.subarray((c * n + y) * n, (c * n + y + 1) * n), (c * W + y + 1) * W + 1);
  for (let o = 0; o < b; o++) {
    acc.fill(bias[o]);
    for (let c = 0; c < a; c++) {
      const k = (o * a + c) * 9, w0 = w[k], w1 = w[k + 1], w2 = w[k + 2], w3 = w[k + 3], w4 = w[k + 4], w5 = w[k + 5], w6 = w[k + 6], w7 = w[k + 7], w8 = w[k + 8];
      for (let y = 0; y < n; y++) {
        let p = (c * W + y) * W, q = p + W, r = q + W;
        for (let i = y * n, e = i + n; i < e; i++, p++, q++, r++) acc[i] += w0 * pad[p] + w1 * pad[p + 1] + w2 * pad[p + 2] + w3 * pad[q] + w4 * pad[q + 1] + w5 * pad[q + 2] + w6 * pad[r] + w7 * pad[r + 1] + w8 * pad[r + 2];
      }
    }
    for (let y = 0; y < h; y++) for (let i = 0; i < h; i++) { const t = (2 * y) * n + 2 * i; out[(o * h + y) * h + i] = Math.max(0, acc[t], acc[t + 1], acc[t + n], acc[t + n + 1]); }
  }
  return out;
}

export function classifyTiles(net, tiles) {
  const count = tiles.length / (CELL * CELL), probs = new Float32Array(count * 13);
  for (let t = 0; t < count; t++) {
    let x = tiles.subarray(t * 1024, (t + 1) * 1024), n = CELL;
    for (const c of net.conv) { x = convPool(x, n, c); n >>= 1; }
    net.fc.forEach(({ a, b, w, bias }, li) => {
      const y = new Float32Array(b);
      for (let o = 0; o < b; o++) { let s = bias[o]; for (let i = 0; i < a; i++) s += w[o * a + i] * x[i]; y[o] = li ? s : Math.max(0, s); }
      x = y;
    });
    const m = Math.max(...x); let sum = 0; for (let i = 0; i < 13; i++) sum += probs[t * 13 + i] = Math.exp(x[i] - m);
    for (let i = 0; i < 13; i++) probs[t * 13 + i] /= sum;
  }
  return probs;
}
