import { answer, similarity } from "./tiny.js";
import { readFile, download, LIMIT } from "./files.js";

const SYSTEM = `You are Zoxy Assistent, an expert programming assistant running on the open-source Qwen2.5-Coder model.
Always reply in English, even if the user writes in another language.
Help with any programming language. Give correct, complete, runnable code in fenced code blocks.
If you are unsure or the request is ambiguous, say so. Never invent libraries or APIs.
When asked to create a file, put its full content in a code block whose first line is \`\`\`file:name.ext (use CSV content for .xlsx, plain text for .docx and .pdf).`;
const PLAN = `Before answering, think it through. Write a short numbered plan: what is being asked, the approach, edge cases and likely mistakes. Do not write the final answer yet.`;
const ANSWER = `Now check your plan for mistakes, fix them, and write the final answer in English.`;

const $ = (id) => document.getElementById(id);
const chat = $("chat");
let engine, tiny, mode, attached, busy = false, stopped = false, history = [];
let lessons = [];
try { lessons = JSON.parse(localStorage.getItem("zoxy-lessons")) ?? []; } catch {}
const saveLessons = () => { try { localStorage.setItem("zoxy-lessons", JSON.stringify(lessons.slice(-200))); } catch {} };
const recall = (q, min) => lessons.map((l) => ({ ...l, score: similarity(q, l.q) })).filter((l) => l.score > min).sort((a, b) => b.score - a.score);
const EXT = { python: "py", javascript: "js", typescript: "ts", rust: "rs", kotlin: "kt", markdown: "md", bash: "sh", "c++": "cpp", "c#": "cs" };

function el(tag, cls, text = "") {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

// textContent only: model output is never parsed as HTML
function saver(name, text) {
  const row = el("div", "save"), input = el("input", ""), btn = el("button", "", "Download");
  input.value = name;
  input.setAttribute("aria-label", "File name");
  btn.type = "button";
  btn.onclick = () => download(input.value, text).catch((e) => ($("status").textContent = `Download failed: ${e.message}`));
  row.append(input, btn);
  return row;
}

function render(box, text) {
  box.replaceChildren();
  text.split("```").forEach((part, i) => {
    if (i % 2 === 0) return box.append(el("div", "text", part.trim()));
    const info = part.split("\n")[0].trim();
    const code = part.replace(/^[^\n]*\n/, "");
    const name = info.startsWith("file:") ? info.slice(5).trim() : `zoxy.${EXT[info] || info || "txt"}`;
    box.append(el("pre", "", code), saver(name, code));
  });
}

function teachButton(question) {
  const btn = el("button", "ghost", "Teach a better answer");
  btn.type = "button";
  btn.onclick = () => {
    const box = el("textarea", "teach"), save = el("button", "", "Save lesson");
    box.placeholder = "Type the answer Zoxy should remember";
    save.type = "button";
    save.onclick = () => {
      if (!box.value.trim()) return;
      lessons = lessons.filter((l) => l.q !== question).concat({ q: question, a: box.value.trim() });
      saveLessons();
      box.remove();
      save.replaceWith(el("p", "", "Lesson saved."));
    };
    btn.replaceWith(box, save);
  };
  return btn;
}

async function generate(messages, max_tokens, onText) {
  const stream = await engine.chat.completions.create({ messages, max_tokens, temperature: 0.2, stream: true });
  let out = "";
  for await (const chunk of stream) {
    out += chunk.choices[0]?.delta?.content ?? "";
    onText(out);
    chat.scrollTop = chat.scrollHeight;
  }
  return out;
}

$("load").onclick = async () => {
  const choice = $("model").value, bar = $("progress");
  const progress = (value, text) => { bar.value = value; $("status").textContent = `${Math.round(value * 100)}% ${text}`; };
  $("load").disabled = $("model").disabled = true;
  $("send").disabled = true;
  bar.hidden = false;
  try {
    progress(0, "Starting");
    if (choice === "tiny") {
      const res = await fetch("./tiny.json");
      if (!res.ok) throw new Error("tiny.json is missing");
      tiny = await res.json();
    } else {
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) throw new Error("This device has no WebGPU support. Use Tiny");
      const webllm = await import("https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm");
      engine ??= new webllm.MLCEngine();
      engine.setInitProgressCallback((p) => progress(p.progress, p.text));
      await engine.reload(`${choice}-${adapter.features.has("shader-f16") ? "q4f16_1" : "q4f32_1"}-MLC`);
    }
    mode = choice;
    progress(1, "Model ready. It runs on your device.");
    $("send").disabled = false;
  } catch (err) {
    mode = null;
    $("status").textContent = `Could not load the model: ${err.message}.`;
  }
  bar.hidden = true;
  $("load").disabled = $("model").disabled = false;
};

$("file").onchange = async () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (!file) return;
  $("chip").hidden = false;
  const label = $("chip").firstElementChild;
  label.textContent = `Reading ${file.name}`;
  attached = null;
  try {
    const text = await readFile(file);
    attached = { name: file.name, size: file.size, text: text.slice(0, LIMIT) };
    label.textContent = file.name + (text.length > LIMIT ? ` (only the first ${LIMIT} characters are read)` : "");
  } catch (err) {
    label.textContent = `Could not read ${file.name}: ${err.message}`;
  }
};
$("detach").onclick = () => { attached = null; $("chip").hidden = true; };
$("forget").onclick = () => { lessons = []; saveLessons(); $("status").textContent = "All lessons deleted."; };

$("form").onsubmit = async (e) => {
  e.preventDefault();
  const question = $("input").value.trim();
  if (!question || busy || $("send").disabled) return;
  busy = true; stopped = false;
  $("input").value = "";
  chat.querySelector(".empty")?.remove();
  chat.append(el("div", "msg user", question));
  const reply = el("div", "msg");
  const think = el("details", "");
  const body = el("div", "", "");
  const notes = el("div", "", "");
  think.append(el("summary", "", "Thinking"), notes);
  think.open = true;
  reply.append(think, body);
  chat.append(reply);
  $("send").disabled = $("load").disabled = $("clear").disabled = true;
  $("stop").hidden = false;

  const notes_ = recall(question, 0.45).slice(0, 2).map((l) => `Q: ${l.q}\nA: ${l.a.slice(0, 300)}`).join("\n");
  const system = SYSTEM + (notes_ ? `\nThe user taught you these, use them when relevant:\n${notes_}` : "");
  const prompt = attached ? `File "${attached.name}":\n${attached.text}\n\nRequest: ${question}` : question;
  const base = [{ role: "system", content: system }, ...history.slice(-2)];
  try {
    let result;
    if (mode === "tiny") {
      think.remove();
      const lesson = recall(question, 0.75)[0];
      result = lesson?.a ?? (attached
        ? `${attached.name}: ${attached.size} bytes, ${attached.text.split("\n").length} lines read. Tiny cannot analyze content. Load Light or Strong.`
        : answer(tiny, question));
    } else {
      const ask = { role: "user", content: `${prompt}\n\n${PLAN}` };
      const plan = await generate([...base, ask], 300, (t) => (notes.textContent = t));
      think.open = false;
      if (!stopped) result = await generate([...base, ask, { role: "assistant", content: plan }, { role: "user", content: ANSWER }], 1300, (t) => (body.textContent = t));
    }
    if (result) {
      render(body, result);
      reply.append(saver("zoxy-reply.md", result), teachButton(question));
      history.push({ role: "user", content: question.slice(0, 1000) }, { role: "assistant", content: result.slice(0, 1000) });
    }
  } catch (err) {
    body.textContent = `Something went wrong: ${err.message}. Press New chat or shorten your message.`;
  }
  busy = false;
  $("send").disabled = $("load").disabled = $("clear").disabled = false;
  $("stop").hidden = true;
};

$("input").onkeydown = (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("form").requestSubmit();
};
$("stop").onclick = () => { stopped = true; engine?.interruptGenerate(); };
$("clear").onclick = () => { history = []; chat.replaceChildren(el("p", "empty", "New chat started. What are we building?")); };
