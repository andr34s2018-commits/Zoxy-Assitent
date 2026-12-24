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

## v5
Two models, both trained from random weights:
- **ZoxyAssitent**: a small word-level GPT plus a classifier for programming basics
- **ZImagea**: redraws 525 pictures of animals, plants, food, places and hearts (`python training/train_zimagea.py <dir>`); it cannot invent new scenes

Data: [chatterbot-corpus](https://github.com/gunthercox/chatterbot-corpus) (BSD-3), [Topical-Chat](https://github.com/alexa/Topical-Chat) (CDLA-Sharing-1.0), [Noto Emoji](https://github.com/googlefonts/noto-emoji) (Apache 2.0).
