// Runs JavaScript off the main thread. A function named frame(events) makes it a live game
let out = [];
const modules = {};
console.log = (...a) => out.push(a.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))).join(" "));
self.require = (name) => {
  if (!(name in modules)) throw new Error(`Type "npm install ${name}" in the Setup tab first`);
  return modules[name];
};
async function load(specs) {
  for (const spec of specs) {
    const found = await import(`https://cdn.jsdelivr.net/npm/${spec}/+esm`);
    modules[spec.replace(/(?<=.)[@=<>~^].*$/, "")] = found.default ?? found;
  }
}
onmessage = async ({ data }) => {
  out = [];
  try {
    if (data.packages) await load(data.packages);
    if (data.install) return postMessage({ done: "ok" });
    if (data.code !== undefined) {
      const lines = data.stdin ? data.stdin.split("\n") : [];
      self.input = self.prompt = (question) => {
        if (question) out.push(String(question));
        if (!lines.length) throw new Error("EOFError");
        return lines.shift();
      };
      self.alert = console.log;
      if (data.seed !== undefined) {
        let s = data.seed;
        Math.random = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647; // same numbers on every rerun
      }
      (0, eval)(data.code + "\n;self.gameFrame = typeof frame === 'function' ? frame : null;");
    } else self.gameFrame(data.events);
  } catch (err) {
    out.push(String(err));
    self.gameFrame = null;
  }
  postMessage({ done: out.join("\n").slice(0, 20000), live: !!self.gameFrame });
};
