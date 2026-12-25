// Full-screen HTML/CSS preview. The frame is sandboxed: it cannot read the app or its memory
const $ = (id) => document.getElementById(id);
const SAMPLE = '<h1>Heading</h1><p>A paragraph with <a href="#">a link</a>.</p><button>Button</button><div class="box">.box</div><ul><li>Item</li><li>Item</li></ul>';

function turn(mode) {
  if (window.ZoxyAndroid) window.ZoxyAndroid.orientation(window.ZOXY_KEY, mode);
  else $("preview").classList.toggle("rotate", mode === "landscape");
}
// Runs inside the frame: turns the on-screen buttons into key presses and shows errors
const HELPER = `<script>
addEventListener("message", ({ data }) => {
  const e = new KeyboardEvent(data.type, { key: data.key, code: data.code, bubbles: true });
  for (const p of ["keyCode", "which"]) Object.defineProperty(e, p, { get: () => data.keyCode });
  document.body.dispatchEvent(e);
});
addEventListener("error", (e) => document.body.insertAdjacentText("beforeend", "Error: " + e.message));
<\/script>`;
const KEYS = [["◀", "ArrowLeft", 37], ["▲", "ArrowUp", 38], ["▼", "ArrowDown", 40], ["▶", "ArrowRight", 39], ["A", " ", 32]];
for (const [label, key, keyCode] of KEYS) {
  const b = document.createElement("button");
  const press = (type) => $("frame").contentWindow.postMessage({ type, key, code: key === " " ? "Space" : key, keyCode }, "*");
  b.type = "button";
  b.textContent = label;
  b.onpointerdown = () => press("keydown");
  b.onpointerup = b.onpointercancel = () => press("keyup");
  $("keys-pad").append(b);
}

export function openPreview(code, language) {
  let page = code;
  if (language === "css") page = `<style>${code}</style>${SAMPLE}`;
  // browser-style JavaScript expects a page: give it one with a canvas
  if (language === "javascript") page = `<body><canvas id="canvas" width="360" height="480" style="max-width:100%"></canvas><script>
const byId = document.getElementById.bind(document);
document.getElementById = (id) => byId(id) ?? byId("canvas");
<\/script><script>${code}<\/script></body>`;
  $("frame").srcdoc = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${HELPER}${page}`;
  $("preview").showModal();
}
$("tall").onclick = () => turn("portrait");
$("wide").onclick = () => turn("landscape");
$("exit").onclick = () => $("preview").close();
$("preview").onclose = () => { turn("auto"); $("frame").srcdoc = ""; };
