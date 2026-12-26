// Zoxy Code runs LFM2.5-230M (Liquid AI, LFM Open License 1.0); it was not trained by this project
const MODEL = "https://huggingface.co/LiquidAI/LFM2.5-230M-GGUF/resolve/main/LFM2.5-230M-QAD-Q4_0.gguf";
const SYSTEM = "You are Zoxy Code, a coding assistant. Reply in English with short, working code in a fenced code block. For a game, write one complete HTML file with a canvas and JavaScript.";
const local = (path) => new URL("./vendor/" + path, location.href).href;

export async function loadZoxyCode(onProgress, url = MODEL) {
  const { Wllama } = await import("./vendor/wllama/index.js");
  const model = new Wllama({ default: local("wllama/wllama.wasm") });
  model.setCompat({ wasm: local("compat/wllama.wasm"), worker: local("compat/wllama.js") });
  await model.loadModelFromUrl(url, {
    n_ctx: 4096,
    n_gpu_layers: 0,
    progressCallback: ({ loaded, total }) => onProgress(loaded / total),
  });
  return model;
}

export async function writeCode(model, request, onText, abortSignal, history = [], name, system = SYSTEM) {
  const stream = await model.createChatCompletion({
    messages: [{ role: "system", content: name ? `${system} The user's name is ${name}.` : system }, ...history, { role: "user", content: request }],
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

// ZoxyAssitent is Falcon-H1-Tiny-Multilingual-100M-Instruct (TII, Falcon LLM License), not trained by this project
const FALCON = "https://huggingface.co/mradermacher/Falcon-H1-Tiny-Multilingual-100M-Instruct-GGUF/resolve/main/Falcon-H1-Tiny-Multilingual-100M-Instruct.Q8_0.gguf";
export const loadAssistant = (onProgress) => loadZoxyCode(onProgress, FALCON);
export const ASSISTANT = "You are Zoxy Assistent, a friendly assistant. Reply briefly in English.";
