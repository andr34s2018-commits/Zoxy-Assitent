#!/bin/bash
# Bundles the model runtime (wllama, MIT) so the app does not load it from a CDN
set -e
root="$PWD"; tmp=$(mktemp -d); cd "$tmp"
npm pack -q @wllama/wllama@4.0.0 @wllama/wllama-compat@4.0.0 >/dev/null
mkdir a b; tar xzf wllama-wllama-4.0.0.tgz -C a; tar xzf wllama-wllama-compat-4.0.0.tgz -C b
mkdir -p "$root/vendor/wllama" "$root/vendor/compat"
cp a/package/esm/index.js a/package/esm/wasm/wllama.wasm "$root/vendor/wllama/"
cp b/package/wasm/wllama.js b/package/wasm/wllama.wasm "$root/vendor/compat/"
