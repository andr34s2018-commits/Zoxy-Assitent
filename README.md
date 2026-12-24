# Zoxy Assistent

A coding chatbot that runs fully in your browser (WebGPU). No server, no API key.

- Plans before answering (see the "Thinking" panel)
- English-only replies
- Model: [Qwen2.5-Coder](https://github.com/QwenLM/Qwen2.5-Coder) (Apache 2.0 for 1.5B and 7B), run with [WebLLM](https://github.com/mlc-ai/web-llm). The model was not trained by this project.

## Run locally
`python -m http.server 8000`, then open http://localhost:8000

## Deploy
Every push to `main` deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions).

## Limits
Needs a recent Chrome or Edge with WebGPU. Small models can make mistakes, so test the code.

## Android
Each push builds `app-debug.apk` and attaches it to a GitHub Release (Android 12+).

## v2
File upload, file downloads, load progress, lessons you teach, and Zoxy Tiny: a small classifier trained from scratch with `python training/train.py`. Tiny picks prepared answers; it does not generate new text.
