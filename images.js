// ZImages: the image generator from training/train_zimages.py
const ALIAS = { human: "adult", person: "adult", orang: "adult", pria: "man", wanita: "woman", anak: "child", bayi: "baby", buah: "apple", fruit: "apple", guru: "teacher", petani: "farmer", kucing: "cat", anjing: "dog", ikan: "fish", burung: "bird", gajah: "elephant", harimau: "tiger", singa: "lion", kuda: "horse", sapi: "cow", ayam: "chicken", kelinci: "rabbit", ular: "snake", monyet: "monkey", pohon: "tree", bunga: "flower", mawar: "rose", apel: "apple", pisang: "banana", jeruk: "tangerine", mobil: "car", rumah: "house", pesawat: "airplane", matahari: "sun", bulan: "moon", bintang: "star", hati: "heart", flower: "sunflower", merah: "red", biru: "blue", hijau: "green", kuning: "yellow" };
const FILLER = /\b(please|can|could|you|draw|paint|generate|create|make|show|me|a|an|the|some|image|picture|drawing|photo|of|tolong|gambar\w*|buat\w*|lukis\w*)\b/g;

export const isImageRequest = (text) => {
  const t = text.toLowerCase().trim();
  return !/\b(code|css|html|svg|python|javascript|canvas|docker)\b/.test(t) &&
    /^(please |can you |could you |tolong )?(draw|paint|gambar\w*|lukis\w*)\b|\b(generate|create|make|show|buat\w*)\b.*\b(image|picture|drawing|photo|gambar)\b|\b(image|picture|drawing) of\b|\b(image|picture)$/.test(t);
};

export async function loadZImages() {
  const meta = await (await fetch("./zimages.json")).json();
  const data = new Int16Array(await (await fetch("./zimages.bin")).arrayBuffer());
  let off = 0;
  const P = meta.shapes.map(([shape, scale]) => {
    const size = shape.reduce((a, b) => a * b, 1);
    return Float32Array.from(data.subarray(off, (off += size)), (v) => v * scale);
  });
  return { names: meta.names, P };
}

export function findPictures({ names }, text) {
  const t = text.toLowerCase();
  const scene = [["night", /night|malam/], ["sea", /\b(sea|ocean|beach|laut|pantai)\b/], ["grass", /\b(park|forest|garden|grass|field|taman|hutan)\b/], ["sky", /\b(sky|langit)\b/]].find(([, re]) => re.test(t))?.[0];
  const parts = t.replace(FILLER, " ").replace(/\b(at night|at the|in the|on the|night|malam|sea|ocean|beach|park|forest|garden|sky|laut|pantai|taman|hutan|langit)\b/g, " ")
    .split(/,|\b(?:and|dan|with|under|near|in|on)\b/).filter((p) => /[a-z]/.test(p));
  const found = parts.map((part) => {
    const words = (part.match(/[a-z]+/g) ?? []).map((w) => (Object.hasOwn(ALIAS, w) ? ALIAS[w] : w));
    for (const query of [words.join(" "), ...words.reverse()]) {
      if (!query) continue;
      const singular = query.replace(/s$/, "");
      let best = -1, low = Infinity;
      names.forEach((list, i) => list.forEach((n) => {
        const score = n === query || n === singular ? 0 : ` ${n} `.includes(` ${singular} `) ? n.length : Infinity;
        // equal matches are two art styles: pick either
        if (score < low || (score === low && score < Infinity && Math.random() < 0.5)) [best, low] = [i, score];
      }));
      if (best >= 0) return best;
    }
    return -1;
  });
  const ids = found.filter((i) => i >= 0).slice(0, 4);
  return { ids, missed: found.some((i) => i < 0), scene };
}

function layer(x, W, b) {
  const out = Float32Array.from(b), m = b.length;
  for (let i = 0; i < x.length; i++) {
    if (!x[i]) continue;
    for (let j = 0, a = x[i], o = i * m; j < m; j++) out[j] += a * W[o + j];
  }
  return out;
}

// Training pictures had white backgrounds: clear the near-white area connected to the border
function cutBackground(d) {
  const todo = [];
  for (let i = 0; i < 64; i++) todo.push(i, 4032 + i, i * 64, i * 64 + 63);
  while (todo.length) {
    const p = todo.pop(), o = p * 4;
    if (!d[o + 3] || Math.min(d[o], d[o + 1], d[o + 2]) < 222) continue;
    d[o + 3] = 0;
    if (p % 64) todo.push(p - 1);
    if (p % 64 < 63) todo.push(p + 1);
    if (p >= 64) todo.push(p - 64);
    if (p < 4032) todo.push(p + 64);
  }
}

// A 3x3 median filter removes the speckles a small network leaves behind
function smooth(d) {
  const src = d.slice();
  for (let y = 1; y < 63; y++) {
    for (let x = 1; x < 63; x++) {
      for (let c = 0; c < 3; c++) {
        const near = [-65, -64, -63, -1, 0, 1, 63, 64, 65].map((o) => src[(y * 64 + x + o) * 4 + c]).sort((a, b) => a - b);
        d[(y * 64 + x) * 4 + c] = near[4];
      }
    }
  }
}

export function paint({ P: [E, W1, b1, W2, b2, W3, b3] }, ids, scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 256 * Math.max(ids.length, scene ? 2 : 1);
  canvas.height = 256;
  const relu = (v) => Math.max(0, v), ctx = canvas.getContext("2d");
  const [top, ground] = { night: ["#0b1033", "#1f3b2d"], sea: ["#9fd8ff", "#1c77c3"], grass: ["#bfe6ff", "#5cae4a"], sky: ["#7cc4ff", "#dff1ff"] }[scene] ?? ["#fff", "#fff"];
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, canvas.width, 256);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 190, canvas.width, 66);
  ids.forEach((id, n) => {
    const h = layer(layer(E.subarray(id * 128, (id + 1) * 128), W1, b1).map(relu), W2, b2).map(relu);
    const rgb = layer(h, W3, b3);
    const tile = document.createElement("canvas");
    tile.width = tile.height = 64;
    const image = tile.getContext("2d").createImageData(64, 64);
    for (let p = 0; p < 4096; p++) {
      const color = [0, 1, 2].map((c) => 255 / (1 + Math.exp(-rgb[p * 3 + c])));
      image.data.set([...color, 255], p * 4);
    }
    smooth(image.data);
    if (scene) cutBackground(image.data);
    tile.getContext("2d").putImageData(image, 0, 0);
    ctx.drawImage(tile, n * 256 + (canvas.width - 256 * ids.length) / 2, 0, 256, 256);
  });
  return canvas;
}
