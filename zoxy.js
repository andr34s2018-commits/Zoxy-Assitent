// ZoxyAssitent inference; feats() must match training/train.py
export function feats(s, D = 1024) {
  s = s.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
  const p = ` ${s} `, x = new Float32Array(D);
  const add = (g, w) => { let h = 0; for (const c of g) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; x[h % D] += w; };
  s.split(" ").filter(Boolean).forEach((t) => add("w:" + t, 2));
  for (let i = 0; i < p.length - 2; i++) add(p.slice(i, i + 3), 1);
  const n = Math.hypot(...x) || 1;
  return x.map((v) => v / n);
}
export function answer({ D, A, W: [w1, b1, w2, b2] }, text) {
  const x = feats(text, D);
  const h = b1.map((b, j) => Math.max(0, x.reduce((s, v, i) => s + v * w1[i][j], b)));
  const z = b2.map((b, k) => h.reduce((s, v, j) => s + v * w2[j][k], b));
  const top = Math.max(...z), sum = z.reduce((s, v) => s + Math.exp(v - top), 0);
  const k = z.indexOf(top);
  return (1 / sum > 0.5 && A[k]) || "I don't know that yet. Please load a Light or Strong model.";
}

const COLORS = { red: "#e5383b", orange: "#f77f00", yellow: "#f4c20d", green: "#2a9d45", blue: "#2563eb", purple: "#7b3fd1", pink: "#ec4899", black: "#111111", brown: "#8b5a2b", gray: "#777777" };

export function drawRequest(text) {
  const t = text.toLowerCase().trim();
  if (!/^(please )?(draw|paint)\b|\b(image|picture) of\b/.test(t)) return null;
  const words = t.split(/[^a-z]+/);
  return { words, color: COLORS[words.find((w) => Object.hasOwn(COLORS, w))] };
}

// Runs the image network once per pixel
export function paint({ img: { shapes, F, W } }, shape, color, size = 192) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"), image = ctx.createImageData(size, size);
  const colors = Object.values(COLORS), fill = color ?? colors[Math.floor(Math.random() * colors.length)];
  const rgb = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16));
  const scale = 0.75 + Math.random() * 0.2, k = shapes.indexOf(shape);
  const layers = [0, 2, 4, 6].map((i) => ({ w: W[i].map((row) => Float32Array.from(row)), b: W[i + 1] }));
  const wave = (a) => F.flatMap((q) => [Math.sin(Math.PI * q * a), Math.cos(Math.PI * q * a)]);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px / (size - 1)) * 2 - 1, y = 1 - (py / (size - 1)) * 2;
      let v = [x, y, ...wave(x), ...wave(y), ...shapes.map((_, i) => +(i === k)), scale];
      layers.forEach(({ w, b }, l) => {
        const out = Float32Array.from(b);
        for (let i = 0; i < v.length; i++) if (v[i]) for (let j = 0; j < out.length; j++) out[j] += v[i] * w[i][j];
        v = l < 3 ? out.map((n) => Math.max(0, n)) : out;
      });
      const alpha = 1 / (1 + Math.exp(-v[0]));
      image.data.set([...rgb.map((c) => c * alpha + 255 * (1 - alpha)), 255], (py * size + px) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
