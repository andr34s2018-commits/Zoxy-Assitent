// Game screen for every language: the program prints lines starting with @ and they are drawn here
const $ = (id) => document.getElementById(id);
const canvas = $("screen"), ctx = canvas.getContext("2d");
let queue = [], session = 0, send = () => {};

const turn = (mode) => window.ZoxyAndroid?.orientation(window.ZOXY_KEY, mode);
const button = (label, event = label) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.onpointerdown = () => send(event);
  return b;
};
const PAD = [["◀", "left"], ["▲", "up"], ["▼", "down"], ["▶", "right"], ["A", "a"]];
let shown = "";

function draw(text) {
  const extra = [], log = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("@")) { log.push(line); continue; }
    const [cmd, ...a] = line.slice(1).trim().split(/\s+/);
    const n = a.map(Number);
    if (cmd === "size") { canvas.width = Math.min(n[0] || 360, 1280); canvas.height = Math.min(n[1] || 480, 1280); }
    else if (cmd === "clear") { ctx.fillStyle = a[0] ?? "black"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    else if (cmd === "rect") { ctx.fillStyle = a[4] ?? "white"; ctx.fillRect(n[0], n[1], n[2], n[3]); }
    else if (cmd === "circle") { ctx.fillStyle = a[3] ?? "white"; ctx.beginPath(); ctx.arc(n[0], n[1], Math.abs(n[2]) || 0, 0, 7); ctx.fill(); }
    else if (cmd === "line") { ctx.strokeStyle = a[4] ?? "white"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(n[0], n[1]); ctx.lineTo(n[2], n[3]); ctx.stroke(); }
    else if (cmd === "text") { ctx.fillStyle = a[3] ?? "white"; ctx.font = `${n[2] || 16}px sans-serif`; ctx.fillText(a.slice(4).join(" "), n[0], n[1]); }
    else if (cmd === "button") extra.push(a.join(" "));
  }
  $("gamelog").textContent = log.join("\n").trim();
  if (extra.join("|") !== shown) { // rebuilding every frame would swallow taps
    shown = extra.join("|");
    $("pad").replaceChildren(...PAD.map(([l, e]) => button(l, e)), ...extra.map((l) => button(l)));
  }
}

// live: next(events) is called about 20 times a second. Otherwise next(history) reruns the program after each move
export async function showGame(first, live, next, stop) {
  const id = ++session, history = [];
  let busy = false;
  queue = [];
  shown = "";
  canvas.width = 360;
  canvas.height = 480;
  $("pad").replaceChildren(...PAD.map(([l, e]) => button(l, e)));
  $("game").onclose = () => { session++; turn("auto"); stop(); };
  $("game").showModal();
  draw(first);
  send = async (event) => {
    if (live) return void (queue.length < 20 && queue.push(event));
    if (busy) return;
    busy = true;
    history.push(event);
    $("wait").textContent = "Running...";
    const result = await next(history);
    if (id === session) { draw(result.done); $("wait").textContent = ""; }
    busy = false;
  };
  while (live && id === session) {
    await new Promise((done) => setTimeout(done, 50));
    if (id !== session) return;
    const result = await next(queue.splice(0));
    if (id === session) draw(result.done);
    live = result.live;
  }
}

canvas.onpointerdown = (e) => {
  const box = canvas.getBoundingClientRect(), scale = Math.min(box.width / canvas.width, box.height / canvas.height);
  const x = (e.clientX - box.left - (box.width - canvas.width * scale) / 2) / scale;
  const y = (e.clientY - box.top - (box.height - canvas.height * scale) / 2) / scale;
  send(`tap ${Math.round(x)} ${Math.round(y)}`);
};
$("game").onkeydown = (e) => {
  const key = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", " ": "a" }[e.key];
  if (key) { e.preventDefault(); send(key); }
};
$("game-tall").onclick = () => turn("portrait");
$("game-wide").onclick = () => turn("landscape");
$("game-exit").onclick = () => $("game").close();
