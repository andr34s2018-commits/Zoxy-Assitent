import * as webllm from "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm";

const SYSTEM = `You are Zoxy Assistent, an expert programming assistant running on the open-source Qwen2.5-Coder model.
Always reply in English, even if the user writes in another language.
Help with any programming language. Give correct, complete, runnable code in fenced code blocks.
If you are unsure or the request is ambiguous, say so. Never invent libraries or APIs.`;
const PLAN = `Before answering, think it through. Write a short numbered plan: what is being asked, the approach, edge cases and likely mistakes. Do not write the final answer yet.`;
const ANSWER = `Now check your plan for mistakes, fix them, and write the final answer in English.`;

const $ = (id) => document.getElementById(id);
const chat = $("chat");
let engine, busy = false, stopped = false, history = [];

function el(tag, cls, text = "") {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

// textContent only: model output is never parsed as HTML
function render(box, text) {
  box.replaceChildren();
  text.split("```").forEach((part, i) => {
    if (i % 2 === 0) return box.append(el("div", "text", part.trim()));
    const code = part.replace(/^[^\n]*\n/, "");
    const copy = el("button", "", "Copy code");
    copy.type = "button";
    copy.onclick = async () => {
      await navigator.clipboard.writeText(code);
      copy.textContent = "Copied";
    };
    box.append(el("pre", "", code), copy);
  });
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
  if (!navigator.gpu) return ($("status").textContent = "This browser has no WebGPU. Use a recent Chrome or Edge.");
  $("load").disabled = $("model").disabled = true;
  $("send").disabled = true;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("No compatible GPU found");
    const suffix = adapter.features.has("shader-f16") ? "q4f16_1" : "q4f32_1";
    engine ??= new webllm.MLCEngine();
    engine.setInitProgressCallback((p) => ($("status").textContent = p.text));
    await engine.reload(`${$("model").value}-${suffix}-MLC`);
    $("status").textContent = "Model ready. It runs on your device.";
    $("send").disabled = false;
  } catch (err) {
    $("status").textContent = `Could not load the model: ${err.message}. Try the Light model.`;
  }
  $("load").disabled = $("model").disabled = false;
};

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

  const base = [{ role: "system", content: SYSTEM }, ...history.slice(-4)];
  try {
    const plan = await generate([...base, { role: "user", content: `${question}\n\n${PLAN}` }], 400, (t) => (notes.textContent = t));
    think.open = false;
    if (!stopped) {
      const answer = await generate([
        ...base,
        { role: "user", content: `${question}\n\n${PLAN}` },
        { role: "assistant", content: plan },
        { role: "user", content: ANSWER },
      ], 1500, (t) => (body.textContent = t));
      render(body, answer);
      history.push({ role: "user", content: question }, { role: "assistant", content: answer });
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
$("stop").onclick = () => { stopped = true; engine.interruptGenerate(); };
$("clear").onclick = () => { history = []; chat.replaceChildren(el("p", "empty", "New chat started. What are we building?")); };
