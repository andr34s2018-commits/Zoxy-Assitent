# Zoxy Assistent

A coding chatbot that runs fully in your browser (WebGPU). No server, no API key.

- Plans before answering (see the "Thinking" panel)
- English-only replies
- Model: [(earlier versions) Qwen2.5-Coder](https://github.com/QwenLM/(earlier versions) Qwen2.5-Coder) (Apache 2.0 for 1.5B and 7B), run with [WebLLM](https://github.com/mlc-ai/web-llm). The model was not trained by this project.

## Run locally
`python -m http.server 8000`, then open http://localhost:8000

## Deploy
Every push to `main` deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions).

## Limits
Needs a recent Chrome or Edge with WebGPU. Small models can make mistakes, so test the code.

## Android
Each push builds `app-debug.apk` and attaches it to a GitHub Release (Android 12+).

## v6
Only two models, both small: **ZoxyAssitent** (chat) and **ZImages** (1023 pictures). Tools: calculator, a few code examples, a JavaScript runner, Wikipedia and Wikimedia Commons search. It cannot write arbitrary code or draw arbitrary images.

Data: chatterbot-corpus (BSD-3), Topical-Chat (CDLA-Sharing-1.0), Noto Emoji (Apache 2.0).

## v7
Adds **Zoxy Code**: [SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) (Apache 2.0, GGUF Q4_K_M, 105 MB), run with [wllama](https://github.com/ngxson/wllama) (MIT). Downloaded on first use, then works offline. Run `bash vendor.sh` before serving locally. A model this small often writes wrong code.

## v8
Terminal: JavaScript and Python (Pyodide) run on the device; Rust, C, C++, Java, Go, PHP, Ruby and C# are sent to [wandbox.org](https://wandbox.org).

## v9
Zoxy Code is now [LFM2.5-230M](https://huggingface.co/LiquidAI/LFM2.5-230M-GGUF) (LFM Open License 1.0, 149 MB). ZoxyAssitent uses a calculator tool. ZImages learned 2054 emoji pictures in two styles: Noto (Apache 2.0) and [Twemoji](https://github.com/jdecked/twemoji) (CC-BY 4.0).

## v10
Conversation memory stored on the device, a new interface, and a full-screen HTML/CSS preview in the terminal.

## v11
Back to the v10 app, with a new layout and conversation management: several chats, search, rename, delete and export.

## v11.1
Games in the terminal. Print `@clear color`, `@rect x y w h color`, `@circle x y r color`, `@line x1 y1 x2 y2 color`, `@text x y size color words`, `@button name`, `@size w h`. Controls: left, right, up, down, a, `tap x y`. Python and JavaScript: define `frame(events)` for a live game. Other languages: turn-based, the program reruns with all moves on stdin.

## v12
Terminal Setup tab: `pip install` (Pyodide and pure-Python PyPI packages), `npm install` (via jsDelivr, use `require`), and compiler version and flags for compiled languages. Type `help` there.

## v12.1
Terminal fixes for games (program input, on-screen keys, browser-style JavaScript). Adds **ZoxyCodeMax**: Qwen2.5-Coder-1.5B-Instruct (Apache 2.0, 986 MB) on llama.cpp (MIT), arm64 only.

## v13
ZoxyAssitent is now Falcon-H1-Tiny-Multilingual-100M-Instruct (Falcon LLM License). ZoxyDex is Qwen2.5-Coder-3B-Instruct (Qwen Research License: not for commercial use). pygame runs full screen, and the Setup tab knows more install commands.

## v14
The terminal is now its own app, **Terminal-Code** (same code as before). Releases contain only `allPACK.zip` with both debug APKs.
