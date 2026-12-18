/* New BIM 5D's optional bigger AI model: FunctionGemma 270M fine-tuned on this app's actions
   (training/new-bim-5d-assistant/kaggle_gemma.ipynb). The person chooses to download it (about 430 MB, kept by the
   browser after the first time); it then runs on this device with transformers.js, on the graphics card (WebGPU). Nothing is sent anywhere and nothing is paid per use.
   It turns a request into function calls with their details, e.g. "export the budget and the schedule to excel" ->
   export{report:budget,format:excel} + export{report:schedule,format:excel}. assist.js carries them out.
   Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms. */

export const MODEL = 'Julianpaez/new-bim-5d-gemma-ONNX';   // Hugging Face id of the ONNX model, set once it is published, e.g. 'user/new-bim-5d-gemma-ONNX'
const TJS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const SYSTEM = 'You are the assistant of New BIM 5D, a construction app (3D model, 4D schedule, 5D budget). Call the functions that do what the user asks.';
const KEY = '5d:gemma';

/* Only offered on graphics cards that WebGPU lets compute in 16 bits (shader-f16): there it is about 430 MB and quick.
   Older ones (e.g. Intel 9th gen) can't run this file, and on the CPU it takes minutes per request, so they keep the
   small model alone. `supported` settles once the card has been asked. */
let f16 = false;
export const supported = (navigator.gpu ? navigator.gpu.requestAdapter() : Promise.resolve(null))
  .then((a) => { f16 = !!a && a.features.has('shader-f16'); return f16; }).catch(() => false);
export const available = () => !!MODEL && f16;
export const wanted = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
export const webgpu = () => !!navigator.gpu;

let ready = null, state = 'off';
export const status = () => state;

/* onProgress(fraction 0..1) while downloading. Resolves to true when the model can answer. */
export function load(onProgress) {
  if (!MODEL) return Promise.resolve(false);
  if (!ready) ready = (async () => {
    state = 'loading';
    const T = await import(TJS);
    const device = 'webgpu';
    const files = {};
    const progress_callback = (p) => {
      if (p.status === 'progress' && p.total) { files[p.file] = [p.loaded, p.total]; const v = Object.values(files); onProgress && onProgress(v.reduce((a, x) => a + x[0], 0) / v.reduce((a, x) => a + x[1], 0)); }
    };
    const [tok, model, tools] = await Promise.all([
      T.AutoTokenizer.from_pretrained(MODEL),
      T.AutoModelForCausalLM.from_pretrained(MODEL, { dtype: 'q4f16', device, progress_callback }),
      fetch(`https://huggingface.co/${MODEL}/resolve/main/tools.json`).then((r) => r.json()),
    ]);
    try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ }
    state = 'ready';
    return { tok, model, tools };
  })().catch((e) => { console.warn('Bigger model not available:', e); state = 'failed'; ready = null; return null; });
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

/* -> { calls: [{name, args}], text } or null if the model is not loaded */
export async function ask(text) {
  const m = ready && (await ready); if (!m) return null;
  const msgs = [{ role: 'developer', content: SYSTEM }, { role: 'user', content: String(text).slice(0, 400) }];
  const x = m.tok.apply_chat_template(msgs, { tools: m.tools, add_generation_prompt: true, return_dict: true });
  const out = await m.model.generate({ ...x, max_new_tokens: 128, do_sample: false });
  const n = x.input_ids.dims.at(-1);
  return parse(m.tok.batch_decode(out.slice(null, [n, out.dims[1]]), { skip_special_tokens: false })[0]);
}
