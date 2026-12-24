import { runJS } from "./tools.js";
import { openPreview } from "./preview.js";

const ONLINE = { rust: "Rust", c: "C", cpp: "C++", java: "Java", go: "Go", php: "PHP", ruby: "Ruby", csharp: "C#" };
const ALIAS = { py: "python", python3: "python", js: "javascript", node: "javascript", rs: "rust", "c++": "cpp", golang: "go", rb: "ruby", cs: "csharp" };
const $ = (id) => document.getElementById(id);
let python, cancel, compilers, current = 0;

for (const name of ["python", "javascript", "html", "css", ...Object.keys(ONLINE)]) $("lang").add(new Option(name, name));

function runPython(code, stdin, status) {
  return new Promise((done) => {
    python ??= new Worker(new URL("./pyworker.js", import.meta.url), { type: "module" });
    let timer;
    const end = (text, kill) => {
      clearTimeout(timer);
      if (kill) { python.terminate(); python = null; }
      cancel = null;
      done(text || "(no output)");
    };
    cancel = () => end("Stopped.", true);
    python.onerror = (e) => end(`Python could not start: ${e.message}`, true);
    python.onmessage = ({ data }) => {
      if (!data.ready) return end(data.done);
      status("Running...");
      timer = setTimeout(() => end("Stopped after 10 seconds.", true), 10000);
    };
    status("Starting Python...");
    python.postMessage({ code, stdin });
  });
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
  const res = await fetch("https://wandbox.org/api/compile.json", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ compiler, code, stdin }), signal,
  });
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
    if (lang === "javascript") show(await runJS(code));
    else if (lang === "python") show(await runPython(code, stdin, show));
    else {
      show("Sending code to wandbox.org...");
      show(await runOnline(lang, code, stdin));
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
