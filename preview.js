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

// pygame runs unchanged: waiting calls (tick, flip, delay, sleep) are patched to yield to the screen
const SHIM = `
import asyncio, time, pygame
from pyodide.ffi import run_sync
def _wait(s): run_sync(asyncio.sleep(s))
class Clock:
    def __init__(self): self.last, self.dt = time.time(), 0
    def tick(self, fps=0):
        _wait(max(0, 1 / fps - (time.time() - self.last)) if fps else 0)
        now = time.time()
        self.dt, self.last = now - self.last, now
        return int(self.dt * 1000)
    tick_busy_loop = tick
    def get_fps(self): return 1 / self.dt if self.dt else 0
    def get_time(self): return int(self.dt * 1000)
pygame.time.Clock = Clock
_flip, _update = pygame.display.flip, pygame.display.update
def _new_flip(): _flip(); _wait(0)
def _new_update(*a): _update(*a); _wait(0)
pygame.display.flip, pygame.display.update = _new_flip, _new_update
pygame.time.delay = pygame.time.wait = lambda ms: _wait(ms / 1000)
time.sleep = _wait
`;
const CDN = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const text = (s) => JSON.stringify(s).replace(/</g, "\\u003c");
const pygamePage = (code) => `<body style="margin:0;background:#000;color:#fff">
<canvas id="canvas" tabindex="0" style="display:block;max-width:100%;max-height:100vh;margin:auto"></canvas>
<pre id="log" style="white-space:pre-wrap">Loading pygame (needs internet)...</pre>
<script type="module">
const log = document.getElementById("log");
const print = (s) => (log.textContent += s + "\\n");
try {
  const { loadPyodide } = await import("${CDN}pyodide.mjs");
  const py = await loadPyodide({ stdout: print, stderr: print });
  py.canvas.setCanvas2D(document.getElementById("canvas"));
  py._api._skip_unwind_fatal_error = true;
  await py.loadPackage("pygame-ce", { messageCallback: () => {} });
  log.textContent = "";
  await py.runPythonAsync(${text(SHIM)});
  await py.runPythonAsync(${text(code)});
} catch (err) {
  print(err.message);
}
<\/script></body>`;

export function openPreview(code, language) {
  let page = code;
  if (language === "pygame") page = pygamePage(code);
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
