// Zoxy Code runs SmolLM2-135M-Instruct (Hugging Face, Apache 2.0); it was not trained by this project
const MODEL = "https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf";
const SYSTEM = "You are Zoxy Code, a coding assistant. Reply in English with short, working code in a fenced code block.";
const local = (path) => new URL("./vendor/" + path, location.href).href;

export async function loadZoxyCode(onProgress) {
  const { Wllama } = await import("./vendor/wllama/index.js");
  const model = new Wllama({ default: local("wllama/wllama.wasm") });
  model.setCompat({ wasm: local("compat/wllama.wasm"), worker: local("compat/wllama.js") });
  await model.loadModelFromUrl(MODEL, {
    n_ctx: 2048,
    n_gpu_layers: 0,
    progressCallback: ({ loaded, total }) => onProgress(loaded / total),
  });
  return model;
}

export async function writeCode(model, request, onText, abortSignal) {
  const stream = await model.createChatCompletion({
    messages: [{ role: "system", content: SYSTEM }, { role: "user", content: request }],
    max_tokens: 400,
    temperature: 0.2,
    repeat_penalty: 1.1,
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
