#!/usr/bin/env bash
# Builds New BIM's WebAssembly reader into docs/apps/new-bim/wasm/.
# Needs: rustup target add wasm32-unknown-unknown; cargo install wasm-bindgen-cli --version 0.2.118 --locked
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cargo build --release --target wasm32-unknown-unknown --manifest-path "$here/Cargo.toml"
wasm-bindgen --target web --out-dir "$here/../../docs/apps/new-bim/wasm" --out-name newbim --no-typescript \
  "$here/target/wasm32-unknown-unknown/release/new_bim_wasm.wasm"
ls -la "$here/../../docs/apps/new-bim/wasm"
