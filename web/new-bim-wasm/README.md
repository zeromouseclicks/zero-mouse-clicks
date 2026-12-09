# New BIM reader (WebAssembly)

The Revit reader behind [New BIM](https://zeromouseclicks.com/apps/new-bim/). It wraps
[rvt-rs](https://github.com/DrunkOnJava/rvt-rs) (Apache-2.0, a clean-room Revit reader not
affiliated with Autodesk) and keeps one model in WebAssembly memory, so the page asks only for
what it shows: the 3D view (glTF), the element schedule, one element's properties, the room and
element CSVs, and the IFC4 file. It runs in a Web Worker (`docs/apps/new-bim/worker.js`) and makes
no network calls.

Build (Rust 1.87+):

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.118 --locked
./build.sh   # writes docs/apps/new-bim/wasm/newbim.js and newbim_bg.wasm
```

To move to a newer rvt-rs, change `rev` in `Cargo.toml`, rebuild, and open the three
Snowdon Towers samples (Revit 2024) to compare element counts with the previous build.
