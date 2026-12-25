// Runs Python off the main thread. A function named frame(events) makes it a live game
import { loadPyodide } from "./vendor/pyodide/pyodide.mjs";
const ready = loadPyodide();
let globals, out = "";
onmessage = async ({ data: { code, stdin, events } }) => {
  let py, live = false;
  out = "";
  try {
    py = await ready;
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
