// Runs Python off the main thread so a stuck program can be stopped
import { loadPyodide } from "./vendor/pyodide/pyodide.mjs";
const ready = loadPyodide();
onmessage = async ({ data: { code, stdin } }) => {
  let out = "";
  try {
    const py = await ready;
    postMessage({ ready: true });
    const decoder = new TextDecoder();
    const writer = { write: (bytes) => ((out += decoder.decode(bytes, { stream: true })), bytes.length) };
    py.setStdout(writer);
    py.setStderr(writer);
    const lines = stdin ? stdin.split("\n") : [];
    py.setStdin({ stdin: () => lines.shift() ?? null });
    const globals = py.toPy({ __name__: "__main__" });
    try {
      await py.runPythonAsync(code, { globals });
    } finally {
      py.runPython("import sys; sys.stdout.flush(); sys.stderr.flush()");
      globals.destroy();
    }
  } catch (err) {
    out += err.message;
  }
  postMessage({ done: out.slice(0, 20000) });
};
