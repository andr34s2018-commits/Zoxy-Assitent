// Full-screen HTML/CSS preview. The frame is sandboxed: it cannot read the app or its memory
const $ = (id) => document.getElementById(id);
const SAMPLE = '<h1>Heading</h1><p>A paragraph with <a href="#">a link</a>.</p><button>Button</button><div class="box">.box</div><ul><li>Item</li><li>Item</li></ul>';

function turn(mode) {
  if (window.ZoxyAndroid) window.ZoxyAndroid.orientation(window.ZOXY_KEY, mode);
  else $("preview").classList.toggle("rotate", mode === "landscape");
}
export function openPreview(code, language) {
  const page = language === "css" ? `<style>${code}</style>${SAMPLE}` : code;
  $("frame").srcdoc = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${page}`;
  $("preview").showModal();
}
$("tall").onclick = () => turn("portrait");
$("wide").onclick = () => turn("landscape");
$("exit").onclick = () => $("preview").close();
$("preview").onclose = () => { turn("auto"); $("frame").srcdoc = ""; };
