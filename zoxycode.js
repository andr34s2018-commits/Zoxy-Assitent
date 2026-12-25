// Zoxy Code runs LFM2.5-230M (Liquid AI, LFM Open License 1.0); it was not trained by this project
const MODEL = "https://huggingface.co/LiquidAI/LFM2.5-230M-GGUF/resolve/main/LFM2.5-230M-QAD-Q4_0.gguf";
const SYSTEM = "You are Zoxy Code, a coding assistant. Reply in English with short, working code in a fenced code block. For a game, write one complete HTML file with a canvas and JavaScript.";
const local = (path) => new URL("./vendor/" + path, location.href).href;

export async function loadZoxyCode(onProgress) {
  const { Wllama } = await import("./vendor/wllama/index.js");
  const model = new Wllama({ default: local("wllama/wllama.wasm") });
  model.setCompat({ wasm: local("compat/wllama.wasm"), worker: local("compat/wllama.js") });
  await model.loadModelFromUrl(MODEL, {
    n_ctx: 4096,
    n_gpu_layers: 0,
    progressCallback: ({ loaded, total }) => onProgress(loaded / total),
  });
  return model;
}

export async function writeCode(model, request, onText, abortSignal, history = [], name) {
  const stream = await model.createChatCompletion({
    messages: [{ role: "system", content: name ? `${SYSTEM} The user's name is ${name}.` : SYSTEM }, ...history, { role: "user", content: request }],
    max_tokens: 1500,
    temperature: 0,
    stream: true,
    abortSignal,
  });
  let out = "";
  try {
    for await (const chunk of stream) onText((out += chunk.choices[0]?.delta?.content ?? ""));
  } catch (err) {
    if (!abortSignal.aborted) throw err;
  }
  return out;
}
