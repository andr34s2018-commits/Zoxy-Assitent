import { showGame } from "./game.js";
import { SAMPLES } from "./samples.js";
import { ONLINE, config, compilers, command } from "./setup.js";
import { openPreview } from "./preview.js";

const ALIAS = { cpp: "c++", csharp: "c#", py: "python", python3: "python", js: "javascript", node: "javascript", rs: "rust", golang: "go", rb: "ruby", cs: "c#" };
const $ = (id) => document.getElementById(id);
let cancel, current = 0;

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

async function execute(lang, code, stdin, seed) {
  if (lang === "javascript") drop(lang);
  if (lang === "javascript" || lang === "python") return post(lang, { code, stdin, seed, packages: config[lang === "python" ? "pip" : "npm"] }, 30000);
  return { done: await runOnline(lang, code, stdin) };
}

// Compiled languages run on wandbox.org, a free public service
async function runOnline(lang, code, stdin) {
  const abort = new AbortController();
  cancel = () => abort.abort();
  const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(90000)]);
  // Code that uses crates goes to the Rust Playground, which ships the popular ones (no program input there)
  if (lang === "rust" && /^\s*(use|extern crate)\s+(?!std\b|core\b|alloc\b|crate\b|self\b|super\b)[a-z]/m.test(code)) {
    const res = await fetch("https://play.rust-lang.org/execute", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ channel: "stable", mode: "debug", edition: "2021", crateType: "bin", tests: false, backtrace: false, code }),
    });
    if (!res.ok) throw new Error(`play.rust-lang.org answered ${res.status}`);
    const r = await res.json();
    return `$ Rust Playground\n${r.success ? "" : r.stderr}${r.stdout}`;
  }
  const names = config.compiler[lang] ? [config.compiler[lang]] : await compilers(lang);
  const compiler = names.find((n) => !n.includes("head")) ?? names[0];
  if (lang === "java") code = code.replace(/\bpublic\s+((final|abstract)\s+)?class\b/g, "$1class");
  const request = () => fetch("https://wandbox.org/api/compile.json", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ compiler, code, stdin, "compiler-option-raw": config.flags[lang] ?? "" }), signal,
  });
  let res = await request();
  if (res.status === 502 || res.status === 504) res = await request(); // the free server is sometimes busy
  if (!res.ok) throw new Error(`wandbox.org answered ${res.status}. Try again`);
  const r = await res.json();
  return `$ ${compiler}\n${r.compiler_error ?? ""}${r.program_output ?? ""}${r.program_error ?? ""}\n[exit ${r.status || r.signal || 0}]`;
}

// Programs that read input get an answer box. Each answer reruns them with all answers so far
const READS = /\b(input|prompt|readline|read_line|fgets|gets|scanf)\s*\(|cin\s*>>|getline|Scanner|ReadLine|Scan(ln|f)?\(|STDIN|stdin/;
const PAGE = /\b(document|window|requestAnimationFrame)\b|getContext\(/;
let answers = [], seed = 0;

// What the pasted code really is, whatever the language menu says
function detect(code, lang) {
  if (/^\s*<(!|[a-z])/i.test(code)) return "html";
  if (/^\s*(import|from)\s+pygame\b/m.test(code)) return "python";
  if (PAGE.test(code) && !/^\s*(def |#include|use |package )/m.test(code)) return "javascript";
  return lang;
}

async function run(more) {
  $("lang").value = detect($("code").value, $("lang").value);
  const lang = $("lang").value, code = $("code").value, id = ++current;
  if (more !== true) { answers = []; seed = Math.floor(Math.random() * 1e9); }
  const stdin = [$("stdin").value, ...answers].filter(Boolean).join("\n");
  $("answer-row").hidden = true;
  const show = (text) => { if (id === current) $("output").textContent = text; };
  cancel?.();
  if (lang === "html" || lang === "css" || (lang === "javascript" && PAGE.test(code))) return openPreview(code, lang);
  if (lang === "python" && /^\s*(import|from)\s+pygame\b/m.test(code)) return openPreview(code, "pygame");
  if (lang === "python" && /^\s*(import|from)\s+(tkinter|turtle)\b/m.test(code)) {
    $("output").textContent = "tkinter and turtle cannot open a window here. Use pygame, HTML or the @ drawing commands.";
    return;
  }
  $("run").disabled = true;
  try {
    show(lang === "python" ? "Starting Python..." : lang === "javascript" ? "Running..." : "Sending code to wandbox.org...");
    const result = await execute(lang, code, stdin, seed);
    const waits = /(PythonError: )?Traceback[\s\S]*EOFError[\s\S]*$|\n?Error: EOFError$/;
    show(result.done.replace(waits, "") || "(no output)");
    if (id === current && !result.live && !/^@/m.test(result.done)) $("answer-row").hidden = !READS.test(code);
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
    // code blocks often have no label or the wrong one
    const guess = /^\s*<(!|[a-z])/i.test(code) ? "html" : null;
    if (guess) return (($("lang").value = guess), ($("code").value = code), $("terminal").showModal(), autorun && run());
    $("lang").value = ["javascript", "html", "css"].includes(name) || name in ONLINE ? name : "python";
    $("code").value = code;
    $("output").textContent = "";
  }
  $("terminal").showModal();
  $("answer-row").hidden = true;
  if (autorun) run();
}

$("run").onclick = () => run();
const reply = () => {
  const value = $("answer").value;
  if (!value || $("run").disabled) return;
  answers.push(value);
  $("answer").value = "";
  run(true);
};
$("send-answer").onclick = reply;
$("answer").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); reply(); } };
$("halt").onclick = () => cancel?.();
if ($("close")) $("close").onclick = () => $("terminal").close();
// With code in the editor this button runs it as a game; with an empty editor it loads an example
$("sample").onclick = () => {
  if ($("code").value.trim()) return run();
  $("code").value = SAMPLES[$("lang").value] ?? ".box { background: orange; padding: 40px; }"; $("stdin").value = "";
};

// Setup tab
async function install(tool, names) {
  const lang = tool === "pip" ? "python" : "javascript";
  if (lang === "javascript") drop(lang);
  return (await post(lang, { install: true, packages: names }, 180000)).done;
}
async function setup() {
  const line = $("command").value.trim();
  if (!line) return;
  $("command").value = "";
  $("log").textContent += `$ ${line}\n...\n`;
  const result = await command(line, install).catch((err) => `Error: ${err.message}`);
  $("log").textContent = $("log").textContent.replace(/\.\.\.\n$/, `${result}\n`);
  $("log").scrollTop = $("log").scrollHeight;
}
$("enter").onclick = setup;
$("command").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); setup(); } };
for (const chip of $("quick").children) chip.onclick = () => { $("command").value = chip.textContent; $("command").focus(); };
const tab = (name) => {
  for (const id of ["run", "setup"]) {
    $(`${id}-panel`).hidden = id !== name;
    $(`tab-${id}`).classList.toggle("on", id === name);
  }
};
$("tab-run").onclick = () => tab("run");
$("tab-setup").onclick = () => tab("setup");
