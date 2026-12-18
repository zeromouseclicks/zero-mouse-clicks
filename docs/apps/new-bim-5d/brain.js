/* New BIM 5D's own AI model, running in this browser.
   A small transformer (1.7 M parameters, 1.8 MB) trained from scratch by Zero Mouse Clicks on English and Spanish requests
   for this app (training/new-bim-5d-assistant/). It reads what the person typed and answers three things: which action
   they want (one of 58), which file format they asked for, and which language they wrote in. The assistant then does it.
   Nothing is sent anywhere and nothing is paid per use: onnxruntime-web runs the model on this device.
   The words are turned into numbers exactly as training/new-bim-5d-assistant/tok.py does it. */

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const BASE = new URL('./model/', import.meta.url).href;

export function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,;:"()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const enc = new TextEncoder();
function fnv(s) {
  let h = 0x811c9dc5;
  for (const b of enc.encode(s)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
function wordFeats(w, K, B) {
  let f;
  if (/^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4})$/.test(w)) f = ['#date'];
  else if (/^\d+%$/.test(w)) f = ['#pct'];
  else if (/^\d+$/.test(w)) f = ['#num', '#num' + Math.min(w.length, 4)];
  else { const p = '<' + w + '>'; f = ['w:' + w]; for (let i = 0; i + 3 <= p.length; i++) f.push('t:' + p.slice(i, i + 3)); }
  return f.slice(0, K).map((x) => 1 + (fnv(x) % (B - 1)));
}
export function encode(text, L = 24, K = 12, B = 16384) {
  const n = norm(text), ws = n ? n.split(' ').slice(0, L) : [];
  const ids = new Array(L * K).fill(0);
  ws.forEach((w, i) => wordFeats(w, K, B).forEach((v, j) => { ids[i * K + j] = v; }));
  return ids;
}

let ready = null;
/* Subresource integrity: the browser refuses the file if the CDN ever serves different bytes. */
const SRI = { [ORT + 'ort.min.js']: 'sha384-RPL/K8tc0JVaNWsunkEmCzLeieefvFX2UCRLKLmLVChCI6P+CTKhzqF7VIeCc3Zp' };
function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; if (SRI[src]) { s.integrity = SRI[src]; s.crossOrigin = 'anonymous'; } s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.appendChild(s); });
}
/* Loads the runtime and the model once; resolves to null if this browser cannot run it (the routines still work). */
export function load() {
  if (!ready) ready = (async () => {
    if (!window.ort) await loadScript(ORT + 'ort.min.js');
    window.ort.env.wasm.wasmPaths = ORT;
    window.ort.env.wasm.numThreads = 1;
    const [meta, sess] = await Promise.all([
      fetch(BASE + 'brain.json').then((r) => r.json()),
      window.ort.InferenceSession.create(BASE + 'brain.onnx', { executionProviders: ['wasm'] }),
    ]);
    return { meta, sess };
  })().catch((e) => { console.warn('New BIM 5D model not available, using routines only:', e); return null; });
  return ready;
}

/* -> { intent, p, top: [[intent, p]…3], fmt, pf, lang, pl } or null */
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('too slow')), ms))]);
export async function predict(text) {
  try { return await within(guess(text), 20000); } catch (e) { console.warn('New BIM 5D model did not answer, using routines:', e); return null; }
}
async function guess(text) {
  const m = await load(); if (!m) return null;
  const { L, K, B, intents, formats, langs } = m.meta;
  const ids = BigInt64Array.from(encode(text, L, K, B), (v) => BigInt(v));
  const out = await m.sess.run({ ids: new window.ort.Tensor('int64', ids, [1, L, K]) });
  const arg = (a) => a.reduce((b, v, i) => (v > a[b] ? i : b), 0);
  const pi = Array.from(out.intent.data), pf = Array.from(out.fmt.data), pl = Array.from(out.lang.data);
  const top = pi.map((p, i) => [intents[i], p]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return { intent: top[0][0], p: top[0][1], top, fmt: formats[arg(pf)], pf: Math.max(...pf), lang: langs[arg(pl)], pl: Math.max(...pl) };
}
