// Runs JavaScript off the main thread. A function named frame(events) makes it a live game
let out = [];
console.log = (...a) => out.push(a.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))).join(" "));
onmessage = ({ data }) => {
  out = [];
  try {
    if (data.code !== undefined) {
      const lines = data.stdin ? data.stdin.split("\n") : [];
      self.input = () => lines.shift() ?? null;
      (0, eval)(data.code + "\n;self.gameFrame = typeof frame === 'function' ? frame : null;");
    } else self.gameFrame(data.events);
  } catch (err) {
    out.push(String(err));
    self.gameFrame = null;
  }
  postMessage({ done: out.join("\n").slice(0, 20000), live: !!self.gameFrame });
};
