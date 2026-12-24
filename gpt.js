// Runs the small GPT from training/train_gpt.py in plain JavaScript
export async function loadGPT() {
  const meta = await (await fetch("./gpt.json")).json();
  const data = new Float32Array(await (await fetch("./gpt.bin")).arrayBuffer());
  const P = {};
  let off = 0;
  for (const [k, shape] of meta.shapes) P[k] = data.subarray(off, (off += shape.reduce((a, b) => a * b, 1)));
  return { ...meta, P };
}
function mul(v, W, bias) {
  const m = W.length / v.length, out = bias ? Float32Array.from(bias) : new Float32Array(m);
  for (let i = 0; i < v.length; i++) for (let j = 0, a = v[i], o = i * m; j < m; j++) out[j] += a * W[o + j];
  return out;
}
function norm(x, g, b) {
  const mean = x.reduce((s, a) => s + a, 0) / x.length;
  const sd = Math.sqrt(x.reduce((s, a) => s + (a - mean) ** 2, 0) / x.length + 1e-5);
  return x.map((a, i) => ((a - mean) / sd) * g[i] + b[i]);
}
function logits({ P, D, H, NL, vocab }, ids) {
  const n = D / H;
  let h = ids.map((id, t) => Float32Array.from({ length: D }, (_, i) => P.E[id * D + i] + P.P[t * D + i]));
  for (let l = 0; l < NL; l++) {
    const qkv = h.map((x) => mul(norm(x, P["g" + l], P["b" + l]), P["qkv" + l]));
    h = h.map((x, t) => {
      const ctx = new Float32Array(D);
      for (let a = 0; a < H; a++) {
        const scores = qkv.slice(0, t + 1).map((k) => {
          let s = 0;
          for (let i = a * n; i < (a + 1) * n; i++) s += qkv[t][i] * k[D + i];
          return s / Math.sqrt(n);
        });
        const top = Math.max(...scores), exp = scores.map((s) => Math.exp(s - top)), sum = exp.reduce((p, q) => p + q, 0);
        exp.forEach((w, s) => { for (let i = a * n; i < (a + 1) * n; i++) ctx[i] += (w / sum) * qkv[s][2 * D + i]; });
      }
      const out = mul(ctx, P["o" + l]);
      return x.map((v, i) => v + out[i]);
    });
    h = h.map((x) => {
      const mid = mul(norm(x, P["h" + l], P["e" + l]), P["w" + l], P["c" + l]).map((v) => Math.max(0, v));
      const out = mul(mid, P["v" + l], P["d" + l]);
      return x.map((v, i) => v + out[i]);
    });
  }
  const last = norm(h[h.length - 1], P.g, P.b);
  return vocab.map((_, w) => last.reduce((s, v, i) => s + v * P.E[w * D + i], 0));
}
export async function chat(model, text, onText = () => {}) {
  const { vocab, L } = model;
  const words = text.toLowerCase().match(/[a-z0-9']+|[.,!?]|\p{Extended_Pictographic}/gu) ?? [];
  const ids = [1, ...words.slice(0, 18).map((w) => Math.max(vocab.indexOf(w), 0) || 4), 2];
  const reply = [];
  let out = "";
  while (ids.length < L) {
    const z = logits(model, ids);
    const best = z.map((v, i) => [v, i]).filter(([, i]) => i === 3 || i > 4).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const p = best.map(([v]) => Math.exp((v - best[0][0]) / 0.4));
    let r = Math.random() * p.reduce((a, b) => a + b, 0), k = 0;
    while ((r -= p[k]) > 0) k++;
    const id = best[k][1];
    if (id === 3) break;
    ids.push(id);
    reply.push(vocab[id]);
    out = reply.join(" ").replace(/ ([.,!?])/g, "$1").replace(/\bi\b/g, "I").replace(/(^|[.!?] )([a-z])/g, (_, a, c) => a + c.toUpperCase());
    onText(out);
    await new Promise((done) => setTimeout(done));
  }
  return out || "I am not sure what to say.";
}
