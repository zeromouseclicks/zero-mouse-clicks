/* New IFC worker: reads the Revit file with rvt-rs (WebAssembly) off the main thread.
   The model stays here; the page asks for the 3D view, the schedule, one element's properties or the IFC. */
import init, * as R from './wasm/newbim.js?v=2';
let ready = null;
// wasm: the reader's bytes when the page already has them (fetched through its offline copy); otherwise fetched here
const boot = (wasm) => ready || (ready = init({ module_or_path: wasm || new URL('./wasm/newbim_bg.wasm?v=2', import.meta.url) }));
const post = (id, ok, data, transfer) => self.postMessage({ id, ok, data }, transfer || []);

self.onmessage = async (e) => {
  const { id, cmd, arg } = e.data;
  try {
    await boot(cmd === 'boot' && arg && arg.wasm);
    if (cmd === 'boot') return post(id, true, null);
    if (cmd === 'open') {
      const bytes = new Uint8Array(arg.buf);
      const res = JSON.parse(R.open(bytes, bytes.length > 150e6, (stage, pct) => self.postMessage({ progress: { stage, pct } })));
      return post(id, true, res);
    }
    if (cmd === 'glb') { const b = R.glb(); return post(id, true, b.buffer, [b.buffer]); }
    if (cmd === 'schedule') return post(id, true, JSON.parse(R.schedule()));
    if (cmd === 'element') return post(id, true, JSON.parse(R.info(arg)));
    if (cmd === 'ifc') { const b = R.ifc(); return post(id, true, b.buffer, [b.buffer]); }
    if (cmd === 'csv') return post(id, true, arg === 'rooms' ? R.roomsCsv(true) : R.elementsCsv(true));
    if (cmd === 'close') { R.close(); return post(id, true, null); }
    throw new Error('unknown command ' + cmd);
  } catch (err) {
    post(id, false, String(err && err.message || err));
  }
};
