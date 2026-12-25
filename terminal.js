import { showGame } from "./game.js";
import { SAMPLES } from "./samples.js";
import { openPreview } from "./preview.js";

const ONLINE = { rust: "Rust", c: "C", cpp: "C++", java: "Java", go: "Go", php: "PHP", ruby: "Ruby", csharp: "C#" };
const ALIAS = { py: "python", python3: "python", js: "javascript", node: "javascript", rs: "rust", "c++": "cpp", golang: "go", rb: "ruby", cs: "csharp" };
const $ = (id) => document.getElementById(id);
let cancel, compilers, current = 0;

for (const name of ["python", "javascript", "html", "css", ...Object.keys(ONLINE)]) $("lang").add(new Option(name, name));

const workers = {};
const drop = (lang) => { workers[lang]?.terminate(); delete workers[lang]; };

// One message to a Python or JavaScript worker, which is killed if it takes too long
function post(lang, message, ms) {
  return new Promise((done) => {
    const worker = (workers[lang] ??= new Worker(new URL(lang === "python" ? "./pyworker.js" : "./jsworker.js", import.meta.url), { type: lang === "python" ? "module" : "classic" }));
    let timer;
    const end = (data, kill) => {
      clearTimeout(timer);
      if (kill) drop(lang);
      cancel = null;
      done(data);
    };
    const arm = () => (timer = setTimeout(() => end({ done: "Stopped: it ran too long." }, true), ms));
    cancel = () => end({ done: "Stopped." }, true);
    worker.onerror = (e) => end({ done: `Could not start: ${e.message}` }, true);
    worker.onmessage = ({ data }) => (data.ready ? arm() : end(data));
    if (lang !== "python" || message.code === undefined) arm();
    worker.postMessage(message);
  });
}

async function execute(lang, code, stdin) {
  if (lang === "javascript") drop(lang);
  if (lang === "javascript" || lang === "python") return post(lang, { code, stdin }, 10000);
  return { done: await runOnline(lang, code, stdin) };
}

// Compiled languages run on wandbox.org, a free public service
async function runOnline(lang, code, stdin) {
  const abort = new AbortController();
  cancel = () => abort.abort();
  const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(90000)]);
  compilers ??= await (await fetch("https://wandbox.org/api/list.json", { signal })).json();
  const names = compilers.filter((c) => c.language === ONLINE[lang]).map((c) => c.name);
  const compiler = names.find((n) => !n.includes("head")) ?? names[0];
  if (lang === "java") code = code.replace(/\bpublic\s+((final|abstract)\s+)?class\b/g, "$1class");
  const request = () => fetch("https://wandbox.org/api/compile.json", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ compiler, code, stdin }), signal,
  });
  let res = await request();
  if (res.status === 502 || res.status === 504) res = await request(); // the free server is sometimes busy
  if (!res.ok) throw new Error(`wandbox.org answered ${res.status}. Try again`);
  const r = await res.json();
  return `$ ${compiler}\n${r.compiler_error ?? ""}${r.program_output ?? ""}${r.program_error ?? ""}\n[exit ${r.status || r.signal || 0}]`;
}

async function run() {
  const lang = $("lang").value, code = $("code").value, stdin = $("stdin").value, id = ++current;
  const show = (text) => { if (id === current) $("output").textContent = text; };
  cancel?.();
  if (lang === "html" || lang === "css") return openPreview(code, lang);
  $("run").disabled = true;
  try {
    show(lang === "python" ? "Starting Python..." : lang === "javascript" ? "Running..." : "Sending code to wandbox.org...");
    const result = await execute(lang, code, stdin);
    show(result.done || "(no output)");
    if (id === current && (result.live || /^@/m.test(result.done))) {
      const next = result.live
        ? (events) => post(lang, { events }, 3000)
        : (history) => execute(lang, code, [stdin, ...history].filter(Boolean).join("\n")).catch((err) => ({ done: `Error: ${err.message}` }));
      showGame(result.done, !!result.live, next, () => cancel?.());
    }
  } catch (err) {
    show(navigator.onLine ? `Error: ${err.message}` : "This language needs an internet connection.");
  }
  cancel = null;
  $("run").disabled = false;
}

export function openTerminal(code, language, autorun) {
  if (code !== undefined) {
    const name = ALIAS[language] ?? language;
    $("lang").value = ["javascript", "html", "css"].includes(name) || name in ONLINE ? name : "python";
    $("code").value = code;
    $("output").textContent = "";
  }
  $("terminal").showModal();
  if (autorun) run();
}

$("run").onclick = run;
$("halt").onclick = () => cancel?.();
$("close").onclick = () => $("terminal").close();
$("sample").onclick = () => { $("code").value = SAMPLES[$("lang").value] ?? ".box { background: orange; padding: 40px; }"; $("stdin").value = ""; };
