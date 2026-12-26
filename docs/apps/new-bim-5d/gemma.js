/* New BIM 5D's optional bigger AI model: FunctionGemma 270M fine-tuned on this app's actions
   (training/new-bim-5d-assistant/kaggle_gemma.ipynb). The person chooses to download it (about 340 MB, kept by the
   browser after the first time); it then runs on this device with transformers.js, on the graphics card (WebGPU). Nothing is sent anywhere and nothing is paid per use.
   It turns a request into function calls with their details, e.g. "export the budget and the schedule to excel" ->
   export{report:budget,format:excel} + export{report:schedule,format:excel}. assist.js carries them out.
   Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms. */

export const MODEL = 'Julianpaez/new-bim-5d-gemma-ONNX';
// exact Hugging Face versions to load: a browser keeps the files it downloaded under the same address, so a new name here
// is what makes every browser download a retrained model. After each retraining put the new commit ids here.
const REV = 'e420c500828e341cab87f8bdfb94e3ed743e5f39';        // MODEL (ONNX files, Plumb 1.1, 24-dic)
const TOOLS_REV = '75a389ea537beb82e01f2f8126003d6482fa0ea5';  // training repo: its tools.json is the list the model learned   // Hugging Face id of the ONNX model, set once it is published, e.g. 'user/new-bim-5d-gemma-ONNX'
/* transformers.js versions to try, newest first. Each brings its own build of the ONNX Runtime engine, and some graphics
   cards reject one build's shaders (e.g. 4.3.2: "Invalid ShaderModule LayerNorm") but take another's. A short test run
   right after loading decides. ?tjs=x.y.z in the address tries only that version. */
const TJS_VERSIONS = (() => { const v = new URLSearchParams(globalThis.location ? location.search : '').get('tjs'); return v && /^[\w.-]+$/.test(v) ? [v] : ['4.3.2', '4.2.0', '4.0.1']; })();
const tjs = (v) => `https://cdn.jsdelivr.net/npm/@huggingface/transformers@${v}/dist/transformers.min.js`; // checked against the integrity list in index.html
const SYSTEM = 'You are the assistant of New BIM 5D, a construction app (3D model, 4D schedule, 5D budget). Call the functions that do what the user asks.';
const KEY = '5d:gemma';

/* Offered wherever WebGPU works. The file is 4-bit weights with 32-bit math, so it needs no 16-bit support from the
   graphics card (the 16-bit build failed on two test cards: no shader-f16 on one, an invalid LayerNorm shader on the
   other). On the CPU a request takes minutes (the tool list makes the prompt about 900 tokens), so without WebGPU the
   small model works alone.
   The browser can answer "no graphics card" for a moment (it is starting, or its graphics process just restarted), so a
   "no" is asked again once here and every time the model menu opens; a "yes" is kept. */
let gpu = 'checking';   // 'checking' | 'ok' | 'none' (browser without WebGPU) | 'nocard' (WebGPU, but no card given) | 'blocked' (no card given, and it is one Chromium blocks)
/* Qualcomm cards that Chrome and Edge refuse on Windows with any driver, by device id: chromium gpu/config/webgpu_blocklist_impl.cc
   (Dec 2026; 37314430 = Snapdragon X with Adreno X1-45). Only picks the message: the card is always asked first, so this
   stops showing by itself the day the browser allows it. */
const BLOCKED = /0x(41333830|36334130|41333430|36333630|37314430)\b/i;
function blockedCard() {
  try {
    const g = document.createElement('canvas').getContext('webgl'), d = g.getExtension('WEBGL_debug_renderer_info');
    const name = String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)), x = g.getExtension('WEBGL_lose_context');
    if (x) x.loseContext();
    return /Windows/.test(navigator.userAgent) && BLOCKED.test(name);
  } catch (e) { return false; }
}
let checking = null;
const askCard = () => Promise.race([Promise.resolve().then(() => navigator.gpu.requestAdapter()).catch(() => null), new Promise((r) => setTimeout(r, 8000, null))]);
export function check() {
  if (gpu === 'ok') return Promise.resolve(true);
  if (!checking) checking = (async () => {
    if (!navigator.gpu) gpu = 'none';
    else {
      let a = await askCard();
      if (!a) { await new Promise((r) => setTimeout(r, 1500)); a = await askCard(); }
      gpu = a ? 'ok' : blockedCard() ? 'blocked' : 'nocard';
    }
    checking = null;
    return gpu === 'ok';
  })();
  return checking;
}
check();
export const gpuState = () => gpu;
export const available = () => !!MODEL && gpu === 'ok';
export const wanted = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
export const webgpu = () => !!navigator.gpu;

let ready = null, state = 'off', why = '';
/* A request the graphics card cannot finish in time must not leave the assistant waiting forever (seen on a MacBook Air). */
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('too slow'), { slow: true })), ms))]);
export const status = () => state;
export const reason = () => why;
const listeners = [];
export const onChange = (f) => listeners.push(f);

/* If the 3D view loses the graphics card while this model is on (seen on one laptop: the 3D view turned into a sad
   face), the card is overloaded: switch the model off for good on this computer, so the app stays usable. */
async function off(r) {
  const m = ready && (await ready.catch(() => null));
  state = 'failed'; why = r; ready = null; forget();
  try { m && m.model && m.model.dispose && (await m.model.dispose()); } catch (e) { /* */ }
  listeners.forEach((f) => f());
}
if (globalThis.document) document.addEventListener('webglcontextlost', () => { if (state === 'ready' || state === 'loading') off('gpu'); }, true);

// the function list the model was trained with (also given to the user's own model); the training repo has the newest one, the ONNX repo is the fallback
let toolsP = null;
export function getTools() {
  const getJson = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  if (!toolsP) toolsP = getJson(`https://huggingface.co/${MODEL.replace(/-ONNX$/, '')}/resolve/${TOOLS_REV}/tools.json`)
    .catch(() => getJson(`https://huggingface.co/${MODEL}/resolve/${REV}/tools.json`)).catch((e) => { toolsP = null; throw e; });
  return toolsP;
}

/* onProgress(fraction 0..1) while downloading. Resolves to true when the model can answer. */
export function load(onProgress) {
  if (!MODEL) return Promise.resolve(false);
  if (!ready) ready = (async () => {
    state = 'loading';
    const files = {};
    const progress_callback = (p) => {
      if (p.status === 'progress' && p.total) { files[p.file] = [p.loaded, p.total]; const v = Object.values(files); onProgress && onProgress(v.reduce((a, x) => a + x[0], 0) / v.reduce((a, x) => a + x[1], 0)); }
    };
    const tools = await getTools();
    let last;
    for (const v of TJS_VERSIONS) {
      let model;
      try {
        const T = await import(tjs(v));
        const [tok, mdl] = await Promise.all([
          T.AutoTokenizer.from_pretrained(MODEL, { revision: REV }),
          T.AutoModelForCausalLM.from_pretrained(MODEL, { revision: REV, dtype: 'q4', device: 'webgpu', progress_callback }),
        ]);
        model = mdl;
        const m = { tok, model, tools, v };
        await within(run(m, 'hola', 2), 90000);   // the graphics card compiles its programs here: fails now rather than on a real request
        try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ }
        state = 'ready';
        console.info('Bigger model ready with transformers.js', v);
        return m;
      } catch (e) {
        last = e; console.warn(`Bigger model: transformers.js ${v} could not run it here:`, e);
        try { model && model.dispose && (await model.dispose()); } catch (e2) { /* */ }
        if (e && e.slow) break;   // the card works but is too slow: another version will not be faster
      }
    }
    throw last;
  })().catch((e) => { console.warn('Bigger model not available:', e); state = 'failed'; why = e && e.slow ? 'slow' : ''; ready = null; forget(); listeners.forEach((f) => f()); return null; });
  return ready.then((m) => !!m);
}
export function forget() { try { localStorage.removeItem(KEY); } catch (e) { /* */ } }

/* "<start_function_call>call:export{report:<escape>budget<escape>,format:<escape>excel<escape>}<end_function_call>" -> [{name, args}] */
export function parse(out) {
  const calls = [];
  for (const m of String(out).matchAll(/<start_function_call>call:(\w+)\{([\s\S]*?)\}<end_function_call>/g)) {
    const args = {};
    for (const a of m[2].matchAll(/(\w+):(?:<escape>([\s\S]*?)<escape>|([^,}]*))/g)) {
      const raw = a[2] != null ? a[2] : a[3].trim();
      args[a[1]] = raw === 'true' ? true : raw === 'false' ? false : raw;
    }
    calls.push({ name: m[1], args });
  }
  const text = calls.length ? '' : String(out).replace(/<[^>]+>/g, '').trim();
  return { calls, text };
}

async function run(m, text, max) {
  const msgs = [{ role: 'developer', content: SYSTEM }, { role: 'user', content: String(text).slice(0, 400) }];
  const x = m.tok.apply_chat_template(msgs, { tools: m.tools, add_generation_prompt: true, return_dict: true });
  const out = await m.model.generate({ ...x, max_new_tokens: max, do_sample: false });
  const n = x.input_ids.dims.at(-1);
  return m.tok.batch_decode(out.slice(null, [n, out.dims[1]]), { skip_special_tokens: false })[0];
}
/* -> { calls: [{name, args}], text } or null if the model is not loaded. If the graphics card fails mid-way the model
   is switched off for this visit (status 'failed'; for good if it takes over 25 s) and null is returned, so the small model answers instead. */
export async function ask(text) {
  const m = ready && (await ready); if (!m) return null;
  try { return parse(await within(run(m, text, 128), 25000)); } catch (e) {
    console.warn('Bigger model failed:', e);
    if (e && e.slow) off('slow'); else { state = 'failed'; ready = null; }
    return null;
  }
}
