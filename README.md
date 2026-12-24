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

## v4
**ZoxyAssitent** (about 6 MB, all trained from random weights):
- chat: a 3-layer word-level GPT (`python training/train_gpt.py <dir of english .yml>`), data from [chatterbot-corpus](https://github.com/gunthercox/chatterbot-corpus) (BSD-3)
- programming basics: a classifier with prepared answers
- images: a network that draws 21 simple shapes

It is far weaker than large language models.
