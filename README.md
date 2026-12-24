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

## v3
File upload and downloads, load progress, and **ZoxyAssitent**, a ~1 MB model trained from scratch:
- text: a classifier that picks prepared answers (2,000,000 SGD steps, `python training/train.py`)
- images: a small network that draws 13 simple shapes (`python training/train_images.py`)

It is not comparable to large language models.
