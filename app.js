import { answer } from "./zoxy.js";
import { loadGPT, chat as talk } from "./gpt.js";
import { isImageRequest, loadZImages, findPictures, paint } from "./images.js";
import { calculate, codeExample, searchWeb, searchImages } from "./tools.js";
import { readFile, download } from "./files.js";
import { loadZoxyCode, writeCode } from "./zoxycode.js";
import { openTerminal } from "./terminal.js";
import { openCalculator } from "./calculator.js";
import { toExpression } from "./tools.js";
import { turns, forget, remember, recall, followUp, context, userName, title, newChat } from "./memory.js";
import { initChats } from "./chats.js";
import { loadMax, askMax, stopMax } from "./maxmodel.js";

const $ = (id) => document.getElementById(id);
const chat = $("chat");
let zoxy, gpt, zimages, coder, stopper, mode, attached, busy = false;

function el(tag, cls, text = "") {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}
function button(label, onclick) {
  const b = el("button", "", label);
  b.type = "button";
  b.onclick = onclick;
  return b;
}
function link(label, url) {
  const a = el("a", "link", label);
  a.href = url;
  if (!window.ZoxyAndroid) a.target = "_blank";
  return a;
}
const google = (q) => link("Search on Google", `https://www.google.com/search?q=${encodeURIComponent(q)}`);

function saver(name, content) {
  const row = el("div", "save"), input = el("input", "");
  input.value = name;
  input.setAttribute("aria-label", "File name");
  row.append(input, button("Download", () => download(input.value, content).catch((e) => ($("status").textContent = `Download failed: ${e.message}`))));
  return row;
}

// textContent only: model and web text is never parsed as HTML
function render(box, text) {
  box.dataset.text = text;
  box.replaceChildren();
  text.split("```").forEach((part, i) => {
    if (i % 2 === 0) return box.append(el("div", "text", part.trim()));
    const info = part.split("\n")[0].trim(), lang = info === "js" ? "javascript" : info, code = part.replace(/^[^\n]*\n/, "");
    const ext = { python: "py", javascript: "js" }[lang] ?? (lang || "txt");
    box.append(el("pre", "", code), saver(`zoxy.${ext}`, code));
    box.append(button("Run in terminal", () => openTerminal(code, lang, true)));
  });
}

async function loadImages() {
  zimages ??= await loadZImages();
}

$("load").onclick = async () => {
  const choice = $("model").value, bar = $("progress");
  const progress = (value, text) => { bar.value = value; $("status").textContent = `${Math.round(value * 100)}% ${text}`; };
  $("load").disabled = $("model").disabled = $("send").disabled = true;
  bar.hidden = false;
  try {
    progress(0.1, "Loading");
    if (choice === "zimages") await loadImages();
    else if (choice === "zoxymax") await loadMax((p) => progress(p, "Downloading ZoxyCodeMax (986 MB, once)"));
    else if (choice === "zoxycode") coder ??= await loadZoxyCode((p) => progress(p, "Downloading Zoxy Code (once)"));
    else {
      zoxy ??= await (await fetch("./zoxyassitent.json")).json();
      progress(0.5, "Loading chat model");
      gpt ??= await loadGPT();
    }
    mode = choice;
    progress(1, "Model ready.");
    $("send").disabled = false;
  } catch (err) {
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
    attached = { name: file.name, size: file.size, text: await readFile(file) };
    label.textContent = file.name;
  } catch (err) {
    label.textContent = `Could not read ${file.name}: ${err.message}`;
  }
};
$("detach").onclick = () => { attached = null; $("chip").hidden = true; };

async function pictures(question, body) {
  await loadImages();
  const { ids, missed, scene } = findPictures(zimages, question);
  const query = question.toLowerCase().replace(/\b(please|draw|paint|generate|create|make|show|me|an?|image|picture|drawing|photo|of|gambar\w*|buat\w*)\b/g, " ").trim();
  if ((missed || !ids.length) && navigator.onLine) {
    const found = await searchImages(query).catch(() => []);
    if (found.length) {
      body.replaceChildren(el("div", "text", "ZImages cannot draw that, so these are existing pictures from Wikimedia Commons. Check each license."));
      for (const f of found) {
        const img = el("img", "");
        img.src = f.src;
        img.alt = f.title;
        const save = button("Download", async () => download(f.title, await (await fetch(f.src)).blob()));
        body.append(img, link("Source and license", f.page), save);
      }
      return;
    }
  }
  if (!ids.length) return body.replaceChildren(el("div", "text", "ZImages cannot draw that offline. Try: a cat and a tree at night."), google(query));
  body.dataset.prompt = question;
  const canvas = paint(zimages, ids, scene);
  const png = await new Promise((done) => canvas.toBlob(done, "image/png"));
  body.replaceChildren(el("div", "text", missed ? "Made by ZImages (some things are missing)" : "Made by ZImages"), canvas, saver("zimages.png", png));
}

async function reply(asked, body) {
  const show = (text) => render(body, text);
  const memory = recall(asked);
  if (memory) return show(memory);
  const question = followUp(asked);
  const web = async (q) => {
    const found = await searchWeb(q);
    show(found.text);
    if (found.url) body.append(link("Open source", found.url));
    body.append(google(q));
  };
  const run = question.match(/^run[:\s]+([\s\S]+)/i);
  if (run) {
    openTerminal(run[1], "javascript", true);
    return show("Opened in the terminal.");
  }
  if (mode === "zimages" || isImageRequest(question) || (question !== asked && !calculate(question))) return pictures(question, body);
  if (mode === "zoxymax") {
    const math = calculate(question);
    if (math) return show(`Calculator tool\n${math}`);
    body.textContent = "ZoxyCodeMax is thinking. This can take a while on a phone.";
    $("stop").hidden = false;
    const request = attached ? `${question}\n\nFile ${attached.name}:\n${attached.text.slice(0, 3000)}` : question;
    const history = context("zoxymax");
    const system = "You are ZoxyCodeMax, an expert programmer. Reply in English with complete, working code in fenced code blocks labelled with the language. For a game, write one complete HTML file with a canvas, arrow-key controls and touch controls.";
    return show(await askMax([{ role: "system", content: system }, ...history, { role: "user", content: request }], (t) => (body.textContent = t)));
  }
  if (mode === "zoxycode") {
    const math = calculate(question);
    if (math) return show(`Calculator tool\n${math}`);
    stopper = new AbortController();
    $("stop").hidden = false;
    const request = attached ? `${question}\n\nFile ${attached.name}:\n${attached.text.slice(0, 2000)}` : question;
    const out = await writeCode(coder, request, (t) => (body.textContent = t), stopper.signal,
      context("zoxycode"), userName());
    $("stop").hidden = true;
    return show(out || "Stopped.");
  }
  const search = question.match(/^(?:search(?: for)?|google|cari|who is|who was)\s+(.+)/i);
  if (search) return web(search[1]);
  const math = calculate(question);
  if (math) {
    show(`Calculator tool\n${math}`);
    return body.append(button("Open in calculator", () => openCalculator(toExpression(question))));
  }
  const result = codeExample(question);
  if (result) return show(result);
  if (attached) return show(`${attached.name}: ${attached.size} bytes, ${attached.text.split("\n").length} lines. I can report this, but I cannot analyze the content.`);
  const known = answer(zoxy, question);
  if (known) return show(known);
  if (/\b(write|make|create|build)\b.*\b(code|program|app|script|website|game|function)\b/i.test(question)) {
    show("Choose Zoxy Code to write new code. ZoxyAssitent cannot. I have examples for factorial, fibonacci, prime, reverse and to-do.");
    return body.append(google(question));
  }
  const what = question.match(/^what (?:is|are) (?:an? |the )?(.+?)\??$/i);
  if (what && !/\b(your|you|my)\b/i.test(question) && navigator.onLine) return web(what[1]);
  show(await talk(gpt, question, (t) => (body.textContent = t)));
}

$("form").onsubmit = async (e) => {
  e.preventDefault();
  const question = $("input").value.trim();
  if (!question || busy || $("send").disabled) return;
  busy = true;
  $("input").value = "";
  chat.querySelector(".empty")?.remove();
  const box = el("div", "msg"), body = el("div", "", "Working");
  box.append(body);
  chat.append(el("div", "msg user", question), box);
  $("send").disabled = $("load").disabled = true;
  try {
    await reply(question, body);
    remember(mode, question, body.dataset.text ?? "(picture)", body.dataset.prompt);
    $("title").textContent = title();
  } catch (err) {
    body.textContent = `Something went wrong: ${err.message}`;
  }
  $("stop").hidden = true;
  busy = false;
  $("send").disabled = $("load").disabled = false;
  chat.scrollTop = chat.scrollHeight;
};
$("input").onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("form").requestSubmit(); };
function ask(text) {
  $("input").value = text;
  $("form").requestSubmit();
}
function welcome() {
  const box = el("div", "empty", "What shall we make today?");
  for (const text of ["my name is Budi", "2x + 5 = 17", "draw a woman and a dog"]) box.append(button(text, () => ask(text)));
  chat.replaceChildren(box);
}
function restore() {
  $("title").textContent = title();
  chat.replaceChildren();
  if (!turns().length) return welcome();
  for (const turn of turns()) {
    const box = el("div", "msg"), body = el("div", "");
    render(body, turn.a);
    box.append(body);
    if (turn.prompt) box.append(button("Draw again", () => ask(`draw ${turn.prompt.replace(/^(please )?draw /i, "")}`)));
    chat.append(el("div", "msg user", turn.q), box);
  }
  chat.scrollTop = chat.scrollHeight;
}
$("clear").onclick = () => { if (!busy) { newChat(); restore(); } };
initChats({ show: restore, busy: () => busy, forget });

const tabs = [...$("tabs").children];
for (const tab of tabs) {
  tab.onclick = async () => {
    if (busy) return;
    $("models").close();
    $("model").value = tab.dataset.model;
    $("picker").textContent = `${tab.querySelector("b").textContent} ▾`;
    $("picker").disabled = true;
    $("tabs").classList.add("busy");
    await $("load").onclick();
    $("tabs").classList.remove("busy");
    tabs.forEach((t) => t.classList.toggle("on", t.dataset.model === mode));
    $("picker").disabled = false;
    if (!mode) $("picker").textContent = "Choose a model ▾";
  };
}
restore();
$("stop").onclick = () => (mode === "zoxymax" ? stopMax() : stopper?.abort());
$("calc").onclick = () => openCalculator();
$("shell").onclick = () => openTerminal();
$("picker").onclick = () => { if (!busy) $("models").showModal(); };
$("models-close").onclick = () => $("models").close();
tabs[0].click();
