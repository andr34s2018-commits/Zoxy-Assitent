// Runs Python off the main thread. A function named frame(events) makes it a live game
import { loadPyodide } from "./vendor/pyodide/pyodide.mjs";
// Packages come from the Pyodide CDN or, for pure Python ones, from PyPI
const ready = loadPyodide({ packageBaseUrl: "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/" });
let globals, out = "";
const installed = new Set();
async function load(py, names) {
  const missing = names.filter((n) => !installed.has(n));
  if (!missing.length) return;
  await py.loadPackage("micropip");
  const micropip = py.pyimport("micropip");
  for (const name of missing) {
    await micropip.install(name);
    installed.add(name);
  }
  micropip.destroy();
}
onmessage = async ({ data: { code, stdin, events, packages = [], install, seed } }) => {
  let py, live = false;
  out = "";
  try {
    py = await ready;
    await load(py, packages);
    if (install) return postMessage({ done: "ok" });
    const decoder = new TextDecoder();
    const writer = { write: (bytes) => ((out += decoder.decode(bytes, { stream: true })), bytes.length) };
    py.setStdout(writer);
    py.setStderr(writer);
    if (code !== undefined) {
      postMessage({ ready: true });
      const lines = stdin ? stdin.split("\n") : [];
      py.setStdin({ stdin: () => lines.shift() ?? null });
      globals?.destroy();
      globals = py.toPy({ __name__: "__main__" });
      if (seed !== undefined) py.runPython(`import random; random.seed(${Number(seed)})`); // same numbers on every rerun
      await py.runPythonAsync(code, { globals });
    } else {
      const frame = globals.get("frame"), list = py.toPy(events);
      try { frame(list); } finally { list.destroy(); frame.destroy(); }
    }
    live = globals.has("frame");
  } catch (err) {
    out += err.message;
  }
  py?.runPython("import sys; sys.stdout.flush(); sys.stderr.flush()");
  postMessage({ done: out.slice(0, 20000), live });
};
