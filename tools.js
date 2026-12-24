// Calculator, code examples, JavaScript runner and web search
const WORDS = [[/\b(plus|tambah)\b/g, "+"], [/\b(minus|kurang)\b/g, "-"], [/\b(times|multiplied by|kali)\b|×/g, "*"], [/\b(divided by|bagi)\b|÷/g, "/"], [/squared/g, "^2"], [/(percent|%) of/g, "/100*"]];
const FUNCS = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log, abs: Math.abs };

function evaluate(source, x = 0) {
  const t = source.replace(/\s+/g, "").match(/\d+(\.\d+)?|[a-z]+|\S/g) ?? [];
  let i = 0;
  const fail = () => { throw new Error("not math"); };
  const sum = () => { let v = term(); while (t[i] === "+" || t[i] === "-") v = t[i++] === "+" ? v + term() : v - term(); return v; };
  const term = () => {
    let v = unary();
    for (;;) {
      if (t[i] === "*") { i++; v *= unary(); }
      else if (t[i] === "/") { i++; v /= unary(); }
      else if (t[i] === "x" || t[i] === "(") v *= unary();
      else return v;
    }
  };
  const unary = () => (t[i] === "-" ? (i++, -unary()) : power());
  const power = () => { const v = atom(); return t[i] === "^" ? (i++, v ** unary()) : v; };
  const atom = () => {
    const k = t[i++];
    let v;
    if (k === "(") { v = sum(); if (t[i++] !== ")") fail(); }
    else if (/^\d/.test(k)) v = Number(k);
    else if (k === "x") v = x;
    else if (k === "pi") v = Math.PI;
    else if (k === "e") v = Math.E;
    else if (Object.hasOwn(FUNCS, k)) v = FUNCS[k](atom());
    else fail();
    while (t[i] === "!") {
      i++;
      if (v < 0 || v > 170 || !Number.isInteger(v)) fail();
      for (let n = v - 1; n > 1; n--) v *= n;
      v ||= 1;
    }
    return v;
  };
  const v = sum();
  if (i !== t.length) fail();
  return v;
}

const tidy = (n) => String(Number(n.toPrecision(12)));

// Turns an everyday sentence into an expression the calculator understands
export function toExpression(question) {
  let s = question.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1");
  const n = "(-?\\d+(?:\\.\\d+)?)";
  const list = (text) => text.match(/-?\d+(\.\d+)?/g) ?? [];
  s = s.replace(/\b(average|mean) of ([\d\s.,and-]+)/, (_, __, t) => `(${list(t).join("+")})/${list(t).length}`)
    .replace(/\bsum of ([\d\s.,and-]+)/, (_, t) => `(${list(t).join("+")})`)
    .replace(new RegExp(`square root of ${n}`, "g"), "sqrt($1)")
    .replace(new RegExp(`\\badd ${n} (and|to) ${n}`), "$1+$3")
    .replace(new RegExp(`\\bmultiply ${n} (by|and) ${n}`), "$1*$3")
    .replace(new RegExp(`\\bdivide ${n} by ${n}`), "$1/$2")
    .replace(new RegExp(`\\bsubtract ${n} from ${n}`), "$2-$1")
    .replace(/to the power of/g, "^")
    .replace(/(\d)\s*x\s*(?=\d)/g, "$1*");
  for (const [from, to] of WORDS) s = s.replace(from, to);
  const keep = [...Object.keys(FUNCS), "x", "e", "pi"];
  return s.replace(/[a-z']+/g, (w) => (keep.includes(w) ? w : " ")).replace(/[?:,]|\.(?!\d)|[=\s]+$/g, " ").trim();
}

export function calculate(question) {
  const s = toExpression(question);
  if (!/\d/.test(s) || !/[+\-*/^!=(]/.test(s)) return null;
  try {
    const sides = s.split("=");
    if (sides.length === 1) {
      const v = evaluate(s);
      return Number.isFinite(v) ? `${s.trim()} = ${tidy(v)}` : "That has no finite result.";
    }
    if (sides.length !== 2 || !s.includes("x")) return null;
    const f = (x) => evaluate(sides[0], x) - evaluate(sides[1], x);
    const c = f(0), a = (f(1) + f(-1)) / 2 - c, b = (f(1) - f(-1)) / 2;
    if ([2, 3].some((x) => Math.abs(f(x) - (a * x * x + b * x + c)) > 1e-7)) return "I can only solve linear and quadratic equations.";
    if (Math.abs(a) < 1e-12) return b ? `x = ${tidy(-c / b)}` : "That equation has no single solution.";
    const d = b * b - 4 * a * c;
    if (d < 0) return `No real solution (discriminant ${tidy(d)}).`;
    const roots = [...new Set([(-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a)].map(tidy))];
    return `Discriminant ${tidy(d)}\nx = ${roots.join(" or x = ")}`;
  } catch {
    return null;
  }
}

const CODE = {
  factorial: {
    python: "def factorial(n):\n    return 1 if n < 2 else n * factorial(n - 1)\n\nprint(factorial(5))",
    javascript: "const factorial = (n) => (n < 2 ? 1 : n * factorial(n - 1));\nconsole.log(factorial(5));",
    java: "class Main {\n  static long factorial(int n) { return n < 2 ? 1 : n * factorial(n - 1); }\n  public static void main(String[] a) { System.out.println(factorial(5)); }\n}",
    cpp: "#include <iostream>\nlong f(int n) { return n < 2 ? 1 : n * f(n - 1); }\nint main() { std::cout << f(5); }",
    go: "package main\nimport \"fmt\"\nfunc f(n int) int { if n < 2 { return 1 }; return n * f(n-1) }\nfunc main() { fmt.Println(f(5)) }",
  },
  fibonacci: {
    python: "a, b = 0, 1\nfor _ in range(10):\n    print(a)\n    a, b = b, a + b",
    javascript: "let [a, b] = [0, 1];\nfor (let i = 0; i < 10; i++) {\n  console.log(a);\n  [a, b] = [b, a + b];\n}",
    java: "class Main {\n  public static void main(String[] x) {\n    int a = 0, b = 1;\n    for (int i = 0; i < 10; i++) { System.out.println(a); int c = a + b; a = b; b = c; }\n  }\n}",
  },
  prime: {
    python: "def is_prime(n):\n    return n > 1 and all(n % i for i in range(2, int(n ** 0.5) + 1))\n\nprint([n for n in range(50) if is_prime(n)])",
    javascript: "const isPrime = (n) => {\n  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;\n  return n > 1;\n};\nconsole.log([...Array(50).keys()].filter(isPrime));",
  },
  reverse: {
    python: "text = \"Zoxy\"\nprint(text[::-1])",
    javascript: "console.log([...\"Zoxy\"].reverse().join(\"\"));",
    php: "<?php echo strrev(\"Zoxy\");",
  },
  "to-?do": {
    python: "tasks = []\nwhile (t := input(\"Task (empty to stop): \")):\n    tasks.append(t)\nprint(*tasks, sep=\"\\n\")",
    html: "<input id=\"t\"><button onclick=\"l.insertAdjacentHTML('beforeend','<li></li>');l.lastChild.textContent=t.value\">Add</button>\n<ul id=\"l\"></ul>",
  },
};
const NAMES = { python: "python", javascript: "javascript", js: "javascript", java: "java", "c\\+\\+": "cpp", cpp: "cpp", golang: "go", go: "go", php: "php", html: "html" };

export function codeExample(question) {
  const q = question.toLowerCase();
  const task = Object.keys(CODE).find((k) => new RegExp(`\\b(${k})`).test(q));
  if (!task) return null;
  const name = Object.keys(NAMES).find((n) => new RegExp(`(^|[^a-z+])${n}($|[^a-z+])`).test(q));
  const lang = name ? NAMES[name] : "python";
  const code = CODE[task][lang];
  return code ? `\`\`\`${lang}\n${code}\n\`\`\``
    : `I only have that example in: ${Object.keys(CODE[task]).join(", ")}.`;
}

// Runs in a worker so it cannot touch the page, and is stopped after 2 seconds
export function runJS(code) {
  const source = `const out = []; console.log = (...a) => { out.push(a.map((v) => typeof v === "object" ? JSON.stringify(v) : String(v)).join(" ")); };
onmessage = (e) => { try { const r = eval(e.data); if (r !== undefined) console.log(r); } catch (err) { console.log(String(err)); } postMessage(out.join("\\n")); };`;
  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  const worker = new Worker(url);
  return new Promise((done) => {
    const finish = (text) => { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(url); done(text || "(no output)"); };
    const timer = setTimeout(() => finish("Stopped: it ran longer than 2 seconds."), 2000);
    worker.onmessage = (e) => finish(e.data);
    worker.postMessage(code);
  });
}

async function api(host, params) {
  const query = new URLSearchParams({ origin: "*", action: "query", format: "json", generator: "search", ...params });
  const res = await fetch(`https://${host}/w/api.php?${query}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  return Object.values((await res.json()).query?.pages ?? {});
}

// Wikipedia answers are kept on the device so they work offline later
export async function searchWeb(text) {
  const key = "zoxy-search:" + text.toLowerCase();
  try {
    const [page] = await api("en.wikipedia.org", { gsrsearch: text, gsrlimit: 1, prop: "extracts", exintro: 1, explaintext: 1, exsentences: 3 });
    if (!page) return { text: "Wikipedia has no result for that." };
    const found = { text: `${page.title} (Wikipedia)\n${page.extract}`, url: `https://en.wikipedia.org/?curid=${page.pageid}` };
    try { localStorage.setItem(key, JSON.stringify(found)); } catch {}
    return found;
  } catch {
    try { const saved = JSON.parse(localStorage.getItem(key)); if (saved) return saved; } catch {}
    return { text: "I could not search. Check your internet connection." };
  }
}

export async function searchImages(text) {
  const pages = await api("commons.wikimedia.org", { gsrsearch: `filetype:bitmap ${text}`, gsrnamespace: 6, gsrlimit: 3, prop: "imageinfo", iiprop: "url", iiurlwidth: 640 });
  return pages.map((p) => ({ src: p.imageinfo[0].thumburl, page: p.imageinfo[0].descriptionurl, title: p.title.replace("File:", "") }));
}
