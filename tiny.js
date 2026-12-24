// Zoxy Tiny inference; feats() must match training/train.py
export function feats(s, D = 1024) {
  s = s.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
  const p = ` ${s} `, x = new Float32Array(D);
  const add = (g, w) => { let h = 0; for (const c of g) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; x[h % D] += w; };
  s.split(" ").filter(Boolean).forEach((t) => add("w:" + t, 2));
  for (let i = 0; i < p.length - 2; i++) add(p.slice(i, i + 3), 1);
  const n = Math.hypot(...x) || 1;
  return x.map((v) => v / n);
}
export const similarity = (a, b) => { const y = feats(b); return feats(a).reduce((s, v, i) => s + v * y[i], 0); };
export function answer({ D, A, W: [w1, b1, w2, b2] }, text) {
  const x = feats(text, D);
  const h = b1.map((b, j) => Math.max(0, x.reduce((s, v, i) => s + v * w1[i][j], b)));
  const z = b2.map((b, k) => h.reduce((s, v, j) => s + v * w2[j][k], b));
  const top = Math.max(...z), sum = z.reduce((s, v) => s + Math.exp(v - top), 0);
  const k = z.indexOf(top);
  return (1 / sum > 0.5 && A[k]) || "I don't know that yet. Press Teach to give me the answer, or load a Light or Strong model.";
}
