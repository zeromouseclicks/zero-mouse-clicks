/* New BIM 5D: reads an .ifc file off the main thread with web-ifc (open source, MPL-2.0) and measures every element.
   Sends back the elements (class, name, type, storey, material, quantities) and their triangles for the 3D view. */
import * as W from 'https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/web-ifc-api.js';
import { readIfc } from './ifcread.js?v=1';
import { measureTris } from './measure.js?v=1';
let api = null;
self.onmessage = async (e) => {
  const { id, buf, wasm } = e.data;
  try {
    if (!api) {
      // wasm: web-ifc's bytes when the page already has them (fetched through its offline copy); otherwise fetched from the CDN
      const own = wasm ? URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })) : null;
      api = new W.IfcAPI(); api.SetWasmPath('https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/', true);
      await api.Init(own ? (path) => (path.endsWith('.wasm') ? own : path) : undefined, true);
    }
    self.postMessage({ progress: { stage: 'read', n: 0 } });
    const r = readIfc(api, W, new Uint8Array(buf), (n) => self.postMessage({ progress: { stage: 'read', n } }));
    self.postMessage({ progress: { stage: 'measure', n: r.elements.length } });
    const transfer = [];
    r.elements.forEach((el, k) => {
      el.q = measureTris(el.parts) || null;
      el.parts.forEach((p) => transfer.push(p.pos.buffer, p.idx.buffer));
      if (k % 1000 === 0) self.postMessage({ progress: { stage: 'measure', n: k, of: r.elements.length } });
    });
    self.postMessage({ id, ok: true, data: r }, transfer);
  } catch (err) { self.postMessage({ id, ok: false, data: String(err && err.message || err) }); }
};
