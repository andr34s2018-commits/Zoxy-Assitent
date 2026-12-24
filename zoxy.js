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
  return (1 / sum > 0.7 && A[k]) || null;
}

const COLORS = { red: "#e5383b", orange: "#f77f00", yellow: "#f4c20d", green: "#2a9d45", blue: "#2563eb", purple: "#7b3fd1", pink: "#ec4899", black: "#111111", brown: "#8b5a2b", gray: "#777777" };

const ALIAS = { kitten: "cat", kucing: "cat", hati: "heart", bintang: "star", rumah: "house", pohon: "tree", bunga: "flower", ikan: "fish", matahari: "sun", bulan: "moon", awan: "cloud", lingkaran: "circle", persegi: "square", kotak: "square", segitiga: "triangle", payung: "umbrella", jamur: "mushroom", roket: "rocket", petir: "lightning", cincin: "ring", merah: "red", biru: "blue", hijau: "green", kuning: "yellow", ungu: "purple", hitam: "black", cokelat: "brown", jingga: "orange" };
const DEFAULTS = { heart: "red", star: "yellow", sun: "yellow", tree: "green", flower: "pink", fish: "blue", cloud: "gray", drop: "blue", mushroom: "red", house: "brown", moon: "yellow", lightning: "orange" };

export function drawRequest(text) {
  const t = text.toLowerCase().trim();
  if (/\b(code|css|html|svg|python|javascript|canvas|docker)\b/.test(t)) return null;
  const asks = /^(please |can you |could you |tolong )?(draw|paint|gambar\w*|lukis\w*)\b|\b(generate|create|make|show|buat\w*)\b.*\b(image|picture|drawing|gambar)\b|\b(image|picture|drawing) of\b|\b(image|picture)$/.test(t);
  if (!asks) return null;
  const words = t.split(/[^a-z]+/).map((w) => (Object.hasOwn(ALIAS, w) ? ALIAS[w] : w));
  return { words, color: COLORS[words.find((w) => Object.hasOwn(COLORS, w))] };
}

// Runs the image network once per pixel, one tile per shape
export function paint({ img: { shapes, F, W } }, wanted, color, size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = 256 * wanted.length;
  canvas.height = 256;
  const layers = [0, 2, 4, 6].map((i) => ({ w: Float32Array.from(W[i].flat()), b: W[i + 1] }));
  const wave = (a) => F.flatMap((q) => [Math.sin(Math.PI * q * a), Math.cos(Math.PI * q * a)]);
  wanted.forEach((shape, n) => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = size;
    const image = tile.getContext("2d").createImageData(size, size);
    const fill = color ?? COLORS[DEFAULTS[shape] ?? "purple"];
    const rgb = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16));
    const scale = 0.8 + Math.random() * 0.18, k = shapes.indexOf(shape);
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const x = (px / (size - 1)) * 2 - 1, y = 1 - (py / (size - 1)) * 2;
        let v = [x, y, ...wave(x), ...wave(y), ...shapes.map((_, i) => +(i === k)), scale];
        for (let l = 0; l < 4; l++) {
          const { w, b } = layers[l], m = b.length, out = Float32Array.from(b);
          for (let i = 0; i < v.length; i++) {
            if (!v[i]) continue;
            for (let j = 0, a = v[i], o = i * m; j < m; j++) out[j] += a * w[o + j];
          }
          if (l < 3) for (let j = 0; j < m; j++) if (out[j] < 0) out[j] = 0;
          v = out;
        }
        const alpha = 1 / (1 + Math.exp(-v[0]));
        image.data.set([...rgb.map((c) => c * alpha + 255 * (1 - alpha)), 255], (py * size + px) * 4);
      }
    }
    tile.getContext("2d").putImageData(image, 0, 0);
    canvas.getContext("2d").drawImage(tile, n * 256, 0, 256, 256);
  });
  return canvas;
}
