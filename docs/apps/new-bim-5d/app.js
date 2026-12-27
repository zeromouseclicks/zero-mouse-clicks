/* New BIM 5D: a Revit .rvt or an IFC model opened in the browser and turned into quantities, a priced budget,
   a 4D schedule with its critical path, earned value at a cut-off and an owner's dashboard. Nothing leaves the page.
   Readers: rvt-rs (WebAssembly, the New IFC worker) and web-ifc (ifc-worker.js). Maths: engine.js. Prices: pricebook.js. */
import * as THREE from 'three';
import { initAssistant } from './assist.js?v=23';
import { makePdf } from './minipdf.js?v=1';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as E from './engine.js?v=6';
import { measureTris } from './measure.js?v=1';
import { readWorkbook, writeWorkbook } from './xlsx.js?v=1';

const $ = (id) => document.getElementById(id);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const app = $('app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v, d = 0) => (v == null || !isFinite(v)) ? '' : (+v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fint = (v) => Math.round(v || 0).toLocaleString('en-US');
const mb = (n) => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';
const tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const pct = (v, d = 0) => v == null || !isFinite(v) ? '—' : (v * 100).toFixed(d) + '%';
const ratio = (v) => v == null || !isFinite(v) ? '—' : v.toFixed(2);
const T = (s) => (window.T ? window.T(s) : s);
const lang = () => (window.I18N ? window.I18N.lang() : 'en');
const fd = (d) => d ? (typeof d === 'string' ? E.parseDate(d) : d).toLocaleDateString(lang() === 'es' ? 'es-CO' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const store = { get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or private mode */ } } };
/* the sample: our own small building as six IFC models, one per discipline, written by examples/ceiba-building */
const SAMPLE = { name: 'Ceiba Building', dir: '/apps/new-bim-5d/samples/ceiba/', v: 1, size: 1293302,
  parts: [['architecture', 'Architecture'], ['structure', 'Structure'], ['plumbing', 'Plumbing'], ['electrical', 'Electrical'], ['hvac', 'HVAC'], ['site', 'Sitework']] };
const WHERE = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Press <b>⌥⌘L</b> (Safari) or <b>⇧⌘J</b> (Chrome) to see your downloads.' : 'Press <b>Ctrl+J</b> to see your downloads.';

/* ---------- categories (3D chips) and chapter colours ---------- */
const CAT = {
  IFCWALL: ['Walls', '#c9c4b8'], IFCWALLSTANDARDCASE: ['Walls', '#c9c4b8'], IFCCURTAINWALL: ['Curtain walls', '#7fc4ff'], IFCSLAB: ['Floors and slabs', '#9aa3a8'], IFCROOF: ['Roofs', '#b07a5a'],
  IFCCOVERING: ['Ceilings and finishes', '#e2dccd'], IFCCOLUMN: ['Columns', '#8e9bb0'], IFCBEAM: ['Beams and framing', '#b3926a'], IFCMEMBER: ['Mullions and members', '#6f7f8f'],
  IFCPLATE: ['Panels and glazing', '#7fd8ff'], IFCFOOTING: ['Foundations', '#80786c'], IFCPILE: ['Piles', '#80786c'], IFCDOOR: ['Doors', '#d79b5a'], IFCWINDOW: ['Windows', '#6fd0ff'],
  IFCSTAIR: ['Stairs', '#c4a46a'], IFCSTAIRFLIGHT: ['Stairs', '#c4a46a'], IFCRAMP: ['Ramps', '#c4a46a'], IFCRAMPFLIGHT: ['Ramps', '#c4a46a'], IFCRAILING: ['Railings', '#a7b0b8'],
  IFCFURNITURE: ['Furniture', '#d8b07a'], IFCFURNISHINGELEMENT: ['Furniture', '#d8b07a'], IFCSANITARYTERMINAL: ['Plumbing fixtures', '#f0f0f0'], IFCPIPESEGMENT: ['Pipes', '#4fb6ff'],
  IFCPIPEFITTING: ['Pipe fittings', '#3a8fd0'], IFCDUCTSEGMENT: ['Ducts', '#b8c7d6'], IFCDUCTFITTING: ['Duct fittings', '#93a6b8'], IFCAIRTERMINAL: ['Air terminals', '#d4e1ee'],
  IFCLIGHTFIXTURE: ['Lighting fixtures', '#ffe28a'], IFCELECTRICAPPLIANCE: ['Electrical equipment', '#ffd36a'], IFCOUTLET: ['Electrical devices', '#ffd36a'], IFCFLOWTERMINAL: ['Fixtures', '#e0e0e0'],
  IFCOPENINGELEMENT: ['Openings', '#5a5a55'], IFCTRANSPORTELEMENT: ['Elevators', '#a9b4bf'], IFCSPACE: ['Rooms', '#2ee6a8'], IFCBUILDINGELEMENTPROXY: ['Generic models', '#9b8fb0'],
  IFCFLOWSEGMENT: ['Pipes', '#4fb6ff'], IFCFLOWFITTING: ['Pipe fittings', '#3a8fd0'], IFCVALVE: ['Valves', '#3a8fd0'], IFCGEOGRAPHICELEMENT: ['Site', '#7fcf7f'], IFCSITE: ['Ground', '#9a8064'],
  IFCSHADINGDEVICE: ['Sun shades', '#b5824f'], IFCWASTETERMINAL: ['Drains', '#9c8a6e'], IFCFLOWMETER: ['Valves', '#3a8fd0'], IFCTANK: ['Mechanical equipment', '#8fb0a0'], IFCPUMP: ['Mechanical equipment', '#8fb0a0'], IFCFAN: ['Mechanical equipment', '#8fb0a0'],
  IFCUNITARYEQUIPMENT: ['Mechanical equipment', '#8fb0a0'], IFCAIRTOAIRHEATRECOVERY: ['Mechanical equipment', '#8fb0a0'], IFCCABLECARRIERSEGMENT: ['Conduits and cable trays', '#e2a52b'], IFCSWITCHINGDEVICE: ['Electrical devices', '#ffd36a'],
  IFCSENSOR: ['Electrical devices', '#ffd36a'], IFCELECTRICDISTRIBUTIONBOARD: ['Electrical equipment', '#ffd36a'], IFCTRANSFORMER: ['Electrical equipment', '#ffd36a'], IFCELECTRICFLOWSTORAGEDEVICE: ['Electrical equipment', '#ffd36a'], IFCSOLARDEVICE: ['Solar panels', '#3f62a8'],
};
const catOf = (t) => { t = String(t || '').toUpperCase(); return CAT[t] || [t.replace(/^IFC/, '').toLowerCase().replace(/^./, (c) => c.toUpperCase()) || 'Other', '#9b9b94']; };
const CHCOL = { GEN: '#8a8a84', SUB: '#a0785a', STR: '#8e9bb0', WAL: '#d8cfb8', ENV: '#6fd0ff', MEP: '#ffb454', FIN: '#e2a0ff', DOR: '#d79b5a', SIT: '#7fcf7f' };
const HIDE_FIRST = ['Rooms', 'Openings'];

/* ---------- state ---------- */
const S = {
  models: [], els: [], byId: new Map(), meshes: new Map(), loaded: false, key: '',
  settings: Object.assign(E.defaultSettings('US'), store.get('5d:settings', {})),
  base: null, budget: null, sched: null, itemBy: new Map(),
  prog: {}, progSample: false, cutoff: '', rfis: [], cuts: [],
  sel: null, isolate: null, day: 0, on4d: false, cutMode: false,
};
$('regionSel').value = S.settings.region;
const sys = () => S.settings.units;
const R = () => E.REGIONS[S.settings.region] || E.REGIONS.US;

/* money and units in the user's system (prices are stored per metric unit) */
const cur = () => S.settings.currency || R().currency;
const money = (v) => v == null || !isFinite(v) ? '—' : (v < 0 ? '−' : '') + (cur() === 'USD' ? '$' : '$ ') + Math.abs(Math.round(v)).toLocaleString('en-US');
const moneyP = (v) => v == null || !isFinite(v) ? '—' : (cur() === 'USD' ? '$' : '$ ') + v.toLocaleString('en-US', { minimumFractionDigits: v < 100 && cur() === 'USD' ? 2 : 0, maximumFractionDigits: v < 100 && cur() === 'USD' ? 2 : 0 });
const moneyC = (v) => { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v), s = cur() === 'USD' ? '$' : '$ '; return a >= 1e9 ? s + (v / 1e9).toFixed(a >= 1e10 ? 1 : 2) + 'B' : a >= 1e6 ? s + (v / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M' : a >= 1e3 ? s + (v / 1e3).toFixed(0) + 'k' : s + v.toFixed(0); };
const uL = (u) => E.unitLabel(u, sys());
const uF = (u) => E.unitFactor(u, sys());
const qD = (q, u) => q * uF(u);                 // quantity in display units
const pD = (p, u) => p / uF(u);                 // price per display unit
const areaL = () => sys() === 'imperial' ? 'SF' : 'm²';
const areaF = () => sys() === 'imperial' ? 10.7639 : 1;
const lenL = () => sys() === 'imperial' ? 'ft' : 'm';

/* ---------- the readers ---------- */
function makeRpc(url) {
  let w = null, seq = 0; const waiting = new Map(); const r = { onProgress: null };
  r.call = (msg, transfer) => {
    if (!w) {
      w = new Worker(url, { type: 'module' });
      w.onmessage = (e) => { const m = e.data; if (m.progress) { r.onProgress && r.onProgress(m.progress); return; } const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id); m.ok ? p.res(m.data) : p.rej(new Error(m.data)); };
      w.onerror = (e) => { waiting.forEach((p) => p.rej(new Error(e.message || 'The reader stopped (the browser may have run out of memory).'))); waiting.clear(); w = null; };
    }
    return new Promise((res, rej) => { const id = ++seq; waiting.set(id, { res, rej }); w.postMessage(Object.assign({ id }, msg), transfer || []); });
  };
  r.stop = () => { if (w) { w.terminate(); w = null; } };
  return r;
}
const RVT = makeRpc('/apps/new-ifc/worker.js?v=3');
const IFC = makeRpc('/apps/new-bim-5d/ifc-worker.js?v=3');
// the readers' WebAssembly, fetched by the page so the offline copy (sw.js) serves it; null: the worker fetches it itself
const wasmOf = {};
const wasmBytes = (u) => wasmOf[u] || (wasmOf[u] = fetch(u).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));

/* ---------- ribbon, views, status ---------- */
$$('.rtabs button').forEach((b) => b.addEventListener('click', () => ribbon(b.dataset.rt, true)));
const TAB_OF = { model: 'view', gantt: '4d', budget: '5d', qty: '5d', control: '5d', dash: '5d', base: '5d' };
let rtab = 'home';
function ribbon(t, user) {
  rtab = t;
  $$('.rtabs button').forEach((x) => x.classList.toggle('on', x.dataset.rt === t)); $$('.rpanel').forEach((p) => (p.hidden = p.dataset.rp !== t));
  if (!user) return;
  if (t === 'view' && current !== 'model') view('model');
  if (t === '4d' && current !== 'gantt') view('gantt');
  if (t === '5d' && TAB_OF[current] !== '5d') view('budget');
}
$$('.side button').forEach((b) => b.addEventListener('click', () => view(b.dataset.v)));
let current = 'model';
function view(v) {
  current = v;
  $$('.side button').forEach((x) => x.classList.toggle('on', x.dataset.v === v)); const sb = document.querySelector('.side button.on'); if (sb) sb.scrollIntoView({ inline: 'center', block: 'nearest' });
  $$('.view').forEach((s) => s.classList.toggle('on', s.dataset.view === v));
  app.dataset.view = v;
  if (TAB_OF[v] && ['view', '4d', '5d'].includes(rtab) && rtab !== TAB_OF[v]) ribbon(TAB_OF[v]);
  const slot = v === 'gantt' ? $('slotGantt') : v === 'budget' && side3d ? $('slotBudget') : $('slotModel');
  if ($('vp').parentNode !== slot) slot.appendChild($('vp'));
  if (v === 'gantt') { if (S.loaded && !S.on4d) set4d(true); drawGantt(); }
  if (v === 'dash') drawDash();
  requestAnimationFrame(resize);
}
$('helpBtn').addEventListener('click', () => view('help'));

/* light or dark view */
function theme(t) { if (t === 'light') document.documentElement.dataset.theme = 'light'; else document.documentElement.removeAttribute('data-theme'); store.set('5d:theme', t || 'dark'); }
theme(store.get('5d:theme', 'dark'));
$('themeBtn').addEventListener('click', () => theme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));

/* full screen 3D */
$('vpFull').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else if ($('vp').requestFullscreen) $('vp').requestFullscreen().catch(() => {}); });
document.addEventListener('fullscreenchange', () => { $('vpFull').classList.toggle('on', !!document.fullscreenElement); requestAnimationFrame(resize); });

/* budget with the 3D model beside it */
let side3d = !!store.get('5d:side3d', false);
function setSide3d(on) {
  side3d = on; store.set('5d:side3d', on);
  $$('.view[data-view=budget]').forEach((s) => s.classList.toggle('with3d', on));
  $('b3d').classList.toggle('on', on); $('b3d').textContent = on ? T('Hide 3D') : T('3D beside');
  if (!on) $$('#bSheet tr.picked').forEach((r) => r.classList.remove('picked'));
  if (current === 'budget') view('budget');
}
$('b3d').addEventListener('click', () => setSide3d(!side3d));
setSide3d(side3d);
$('bSheet').addEventListener('click', (e) => {
  if (!side3d || bTab !== 'budget' || e.target.closest('input, select, a, button')) return;
  const tr = e.target.closest('tr'), a = tr && tr.querySelector('[data-see]'); if (a) seeItem(a.dataset.see);
});

/* curtains: drag a panel edge to resize it; double-click puts it back */
const sizes = store.get('5d:sizes', {});
Object.keys(sizes).forEach((k) => app.style.setProperty('--' + k, sizes[k] + 'px'));
$$('.gut').forEach((g) => {
  const k = g.dataset.gut, y = g.classList.contains('gy');
  g.addEventListener('dblclick', () => { sizes[k] = null; app.style.removeProperty('--' + k); store.set('5d:sizes', Object.fromEntries(Object.entries(sizes).filter((x) => x[1] != null))); requestAnimationFrame(resize); });
  g.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('on'); document.body.classList.add('dragging', y ? 'dy' : 'dx');
    const box = (k === 'propsW' ? app : g.parentNode.parentNode).getBoundingClientRect();
    const move = (ev) => {
      let v;
      if (k === 'propsW') v = Math.min(Math.max(box.right - ev.clientX, 220), box.width * 0.6);
      else if (k === 'b3dW') v = Math.min(Math.max(box.right - ev.clientX, 240), box.width - 300);
      else v = Math.min(Math.max(ev.clientY - box.top, 120), box.height - 120);
      sizes[k] = Math.round(v); app.style.setProperty('--' + k, sizes[k] + 'px'); resize();
    };
    const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      g.classList.remove('on'); document.body.classList.remove('dragging', 'dx', 'dy'); store.set('5d:sizes', Object.fromEntries(Object.entries(sizes).filter((x) => x[1] != null))); resize(); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
});
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-goto]'); if (g) { e.preventDefault(); view(g.dataset.goto); const d = g.dataset.faq && $('faq-' + g.dataset.faq); if (d) { d.open = true; d.classList.remove('flash'); void d.offsetWidth; d.classList.add('flash'); d.scrollIntoView({ block: 'center' }); } }
  if (e.target.closest('[data-open]')) { addMode = false; $('file').click(); }
  if (e.target.closest('[data-sample]')) openSample();
  if (e.target.closest('[data-tour]')) tour.start();
  if (e.target.closest('[data-tpl]')) downloadTemplate();
  if (e.target.closest('[data-contact]')) { e.preventDefault(); contact(); }
  if (e.target.closest('[data-copyaddr]')) { e.preventDefault(); copyAddr(); }
  if (e.target.closest('#contactX')) contact(false);
  if (e.target.closest('[data-upbase]')) $('xfile').click();
  const see = e.target.closest('[data-see]'); if (see) { e.preventDefault(); seeItem(see.dataset.see); }
  const sa = e.target.closest('[data-act]'); if (sa) { e.preventDefault(); pickActivity(sa.dataset.act); }
  const go = e.target.closest('[data-go]'); if (go) { view(go.dataset.go); if (go.dataset.btab) budgetTab(go.dataset.btab); }
  const rg = e.target.closest('[data-rtgo]'); if (rg) ribbon(rg.dataset.rtgo, true);
  const ex = e.target.closest('[data-exp]'); if (ex && !ex.disabled) { const [r, f] = ex.dataset.exp.split(':'); doExport(r, f); }
});
$('expTop').addEventListener('click', () => { ribbon('export', true); const r = $('expRow'); r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash'); });
function status(text, state) {
  const b = S.budget;
  $('statusbar').innerHTML = `<span class="zs-cell"><i></i>${esc(state || 'Ready')}</span>` +
    (S.loaded ? `<span class="zs-cell"><b>${S.models.length}</b> model${S.models.length > 1 ? 's' : ''}</span><span class="zs-cell"><b>${fint(S.els.length)}</b> elements</span>` +
      (b ? `<span class="zs-cell">Budget <b>${moneyC(b.total)}</b></span><span class="zs-cell"><b>${S.sched.T}</b> working days</span>` : '') : '') +
    `<span class="zs-cell grow">${esc(text)}</span><span class="zs-cell">${esc(S.base && S.base.user ? 'your prices' : 'sample prices')}</span>` + CONTACT_CELL;
}
const CONTACT_CELL = '<button type="button" class="zs-cell clink" data-contact title="Write to us: suggestions, or work made to measure for your project">Suggestions · custom work</button>';
/* contact: an address the person writes to from their own email; no form, no server */
const ADDR = 'zeromouseclicks@agentmail.to';
function contact(open) {
  const c = $('contact'), show = open == null ? c.hidden : open;
  c.hidden = !show; if (show) { c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); }
}
function copyAddr() {
  const done = () => { toast(T('Address copied'), ADDR, T('Paste it into a new email in Gmail, Outlook or the mail service you use.')); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ADDR).then(done, () => prompt('', ADDR));
  else prompt('', ADDR);
}
let toastT = 0;
function toast(title, sub, hint, ms) {
  const t = $('toast'); t.innerHTML = `<span class="ok">✓</span><div><b>${esc(title)}</b>${sub ? `<span class="mono">${esc(sub)}</span>` : ''}<em>${hint == null ? WHERE : hint}</em></div>`;
  t.hidden = false; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms || 7000);
}
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
/* the project's name in titles and reports: the models' file names, or the sample's own name */
const isSample = () => S.models.length > 0 && S.models.every((m) => m.sample);
const projName = () => (isSample() ? SAMPLE.name : S.models.map((m) => m.name.replace(/\.(rvt|ifc)$/i, '')).join(' + '));
const baseName = () => (isSample() ? SAMPLE.name : S.models.length ? S.models[0].name.replace(/\.(rvt|ifc)$/i, '') : 'project').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'project';

/* ---------- open files ---------- */
let addMode = false;
$('openBtn').addEventListener('click', () => { addMode = false; $('file').click(); });
$('addBtn').addEventListener('click', () => { addMode = true; $('file').click(); });
$('sampleBtn').addEventListener('click', openSample);
$('file').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) openFile(f, addMode); e.target.value = ''; });
$('xfile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) uploadBase(f); e.target.value = ''; });
$('tplBtn').addEventListener('click', downloadTemplate);
$('baseBtn').addEventListener('click', () => $('xfile').click());
let dragN = 0;
addEventListener('dragenter', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) { dragN++; $('drop').hidden = false; e.preventDefault(); } });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('drop').hidden = true; } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); dragN = 0; $('drop').hidden = true; const f = e.dataTransfer.files[0]; if (!f) return; if (/\.xlsx$/i.test(f.name)) uploadBase(f); else openFile(f, S.loaded && e.shiftKey); });

async function openSample() {
  busy('Downloading the sample', 'Ceiba Building: architecture, structure, plumbing, electrical, HVAC and site', 0, ISTEPS);
  try {
    let got = 0;
    const files = await Promise.all(SAMPLE.parts.map(async ([k, label]) => {
      const r = await fetch(SAMPLE.dir + 'ceiba-' + k + '.ifc?v=' + SAMPLE.v); if (!r.ok) throw new Error('The sample could not be downloaded.');
      const reader = r.body.getReader(), parts = [];
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; setBar(Math.min(99, got / SAMPLE.size * 100)); }
      return { buf: await new Blob(parts).arrayBuffer(), name: 'ceiba-' + k + '.ifc', label: T(label) };
    }));
    await openBuffers(files, false, true);
  } catch (err) { fail(err); }
}
function openFile(f, add) {
  if (/\.xlsx$/i.test(f.name)) return uploadBase(f);
  if (!/\.(rvt|ifc)$/i.test(f.name)) { fail(new Error('New BIM 5D opens Revit .rvt and .ifc models. That file is a .' + (f.name.split('.').pop() || '?') + ' file.')); return; }
  busy('Reading ' + f.name, 'Loading the file into the page (' + mb(f.size) + ')', 0, /\.ifc$/i.test(f.name) ? ISTEPS : RSTEPS);
  f.arrayBuffer().then((b) => openBuffer(b, f.name, add, false), fail);
}

const RSTEPS = [['start', 'Opening the file and checking the Revit version'], ['scan', 'Finding the elements'], ['decode', 'Decoding walls, floors, doors and the rest'], ['mesh', 'Reading the shapes Revit saved'], ['3d', 'Building the 3D view'], ['qty', 'Measuring quantities'], ['price', 'Pricing and scheduling']];
const ISTEPS = [['start', 'Starting the IFC reader'], ['read', 'Reading the elements and their shapes'], ['measure', 'Measuring quantities'], ['3d', 'Building the 3D view'], ['price', 'Pricing and scheduling']];
const STAGE = { 'schema-parse': 'scan', 'candidate-scan': 'scan', 'partition-scan': 'scan', 'partition-recovery': 'scan', 'element-decode': 'decode', 'saved-graphics': 'mesh', 'saved-meshes': 'mesh' };
let STEPS = RSTEPS;
function busy(t, s, p, steps) {
  STEPS = steps || STEPS;
  $('busy').hidden = false; $('empty').hidden = true; $('busyT').textContent = t; $('busyS').textContent = s;
  $('busySteps').innerHTML = STEPS.map((x) => `<li data-s="${x[0]}">${x[1]}</li>`).join('');
  setBar(p); status(s, 'Working');
}
function setBar(p) { const b = $('busyBar').parentNode; if (p == null) b.classList.add('ind'); else { b.classList.remove('ind'); $('busyBar').style.width = p + '%'; } }
function step(key, sub, p) {
  let past = true;
  $$('#busySteps li').forEach((li) => { if (li.dataset.s === key) { li.className = 'on'; past = false; } else li.className = past ? 'done' : ''; });
  if (sub) { $('busyS').textContent = sub; status(sub, 'Working'); }
  setBar(p);
}
function fail(err) {
  console.error(err);
  $('busy').hidden = true; if (!S.loaded) $('empty').hidden = false;
  const msg = String(err && err.message || err);
  status('Could not open the model: ' + msg, 'Error');
  if (!S.loaded) { const sp = $('empty').querySelector('span'); if (sp) sp.innerHTML = '<b>' + T('That model did not open') + '.</b> ' + esc(msg) + ' <a href="#" data-goto="help">' + T('Which files work?') + '</a>'; }
  else toast('That model did not open', msg, '');
}

const openBuffer = (buf, name, add, sample) => openBuffers([{ buf, name }], add, sample);
async function openBuffers(files, add, sample) {
  try {
    if (!add) clearAll();
    for (const f of files) {
      const { buf, name } = f, mi = S.models.length, off = mi * 1e8;
      const model = { name, label: f.label || name.replace(/\.(rvt|ifc)$/i, ''), size: buf.byteLength, kind: /\.ifc$/i.test(name) ? 'IFC' : 'Revit', sample, n: 0, group: new THREE.Group() };
      const els = model.kind === 'Revit' ? await readRvt(buf, model, off) : await readIfcFile(buf, model, off);
      if (!els.length) throw new Error('No building elements with a shape were found in ' + name + '.');
      model.n = els.length; S.models.push(model); scene.add(model.group);
      els.forEach((e) => { e.model = mi; S.els.push(e); S.byId.set(e.id, e); });
    }
    const name = sample ? SAMPLE.name : files[files.length - 1].name;
    step('price', 'Pricing every element and building the schedule', null); await tick();
    S.key = S.models.map((m) => m.name).join('+');
    loadProject();
    S.loaded = true;
    afterLoad();
    $('busy').hidden = true; $('empty').hidden = true; $('vpbar').hidden = false; $('vpFull').hidden = false;
    fillExportRow(); $$('.need').forEach((b) => (b.disabled = false)); if (window.N5D && N5D.asst) N5D.asst.refresh(); ['levelSel', 'cut', 'colorSel', 'day4d', 'cutoff'].forEach((k) => ($(k).disabled = false));
    $('fileName').innerHTML = isSample() ? `<b>${esc(SAMPLE.name)}</b> · ${S.models.length} × IFC4 · ${mb(S.models.reduce((s, m) => s + m.size, 0))}` : S.models.map((m) => `<b>${esc(m.name)}</b> · ${m.kind}${m.version ? ' ' + esc(m.version) : ''} · ${mb(m.size)}`).join(' &nbsp;+&nbsp; ');
    document.title = name.replace(/\.(rvt|ifc)$/i, '') + ' — New BIM 5D';
    status('Opened ' + name + '. Click any element to see its cost and dates.');
    if (sample) toast('Sample model open', 'Ceiba Building · six federated IFC models', 'Prices are the sample base: see <b>Price base</b> to use yours.');
    else {   // the .rvt reader drew some elements as stand-in boxes: point to the IFC from Revit, which carries every shape
      const nb = S.els.filter((e) => e.approx).length, L = (en, es) => (lang() === 'es' ? es : en);
      if (nb > 0 && S.models.some((m) => m.kind === 'Revit')) toast(L('Some shapes are approximate', 'Algunas formas son aproximadas'), L(fint(nb) + ' elements with an approximate shape', fint(nb) + ' elementos con forma aproximada'),
        L('For every shape exact, export the model to IFC from Revit (File › Export › IFC) and open that file here.', 'Para ver todas las formas exactas, exporta el modelo a IFC desde Revit (Archivo › Exportar › IFC) y abre ese archivo aquí.'), 15000);
    }
  } catch (err) { RVT.onProgress = IFC.onProgress = null; fail(err); }
}

async function readRvt(buf, model, off) {
  step('start', 'Starting the Revit reader (4 MB, only the first time)', null);
  { const wasm = await wasmBytes('/apps/new-ifc/wasm/newbim_bg.wasm?v=2'); await RVT.call({ cmd: 'boot', arg: { wasm } }, wasm ? [wasm] : []); delete wasmOf['/apps/new-ifc/wasm/newbim_bg.wasm?v=2']; }
  RVT.onProgress = (p) => { const k = STAGE[p.stage] || 'decode'; step(k, STEPS.find((s) => s[0] === k)[1] + (p.pct >= 0 ? ' · ' + p.pct + '%' : ''), p.pct >= 0 ? p.pct : null); };
  const res = await RVT.call({ cmd: 'open', arg: { buf } }, [buf]);
  RVT.onProgress = null;
  model.version = res.meta && res.meta.revit_version ? String(res.meta.revit_version) : '';
  step('3d', 'Building the 3D view', null); await tick();
  const glb = await RVT.call({ cmd: 'glb' }), rows = await RVT.call({ cmd: 'schedule' }), csv = parseCSV(await RVT.call({ cmd: 'csv', arg: 'elements' }));
  const rooms = new Map(parseCSV(await RVT.call({ cmd: 'csv', arg: 'rooms' })).map((r) => [r.revit_element_id, r]));
  const csvBy = new Map(csv.map((r) => [r.revit_element_id, r])), lvElev = new Map();
  csv.forEach((r) => { if (r.level && r.level_elevation_m !== '' && !lvElev.has(r.level)) lvElev.set(r.level, +r.level_elevation_m); });
  const gltf = await new Promise((res2, rej) => new GLTFLoader().parse(glb, '', res2, rej));
  const root = gltf.scene; model.group.add(root); root.updateMatrixWorld(true);
  const byIdx = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    let n = o; while (n && !(n.userData && n.userData.entityIndex != null)) n = n.parent;
    const ix = n && n.userData.entityIndex; if (ix == null) return;
    o.material = [].concat(o.material).map((m) => m.clone()); if (o.material.length === 1) o.material = o.material[0];
    o.userData.twoFaced = true;   // Revit saves every face twice, once per side: draw front faces only, or the copies fight (speckled slabs)
    if (!byIdx.has(ix)) byIdx.set(ix, []); byIdx.get(ix).push(o);
  });
  step('qty', 'Measuring quantities from the geometry', null); await tick();
  const els = []; let k = 0;
  for (const r of rows || []) {
    const ms = byIdx.get(r.entity_index); if (!ms) continue;
    const c = csvBy.get(r.guid) || {};
    const level = r.storey || c.level || '';
    const e = { id: off + r.entity_index, cls: String(r.ifc_type || '').toUpperCase(), name: r.name || '', type: E.familyType(r.name), material: r.material || c.material || '', level,
      elev: lvElev.has(level) ? lvElev.get(level) : null, guid: r.guid, tag: '' };
    const parts = ms.map((m) => worldPart(m));
    const rm = e.cls === 'IFCSPACE' && rooms.get(r.guid);
    if (rm) { e.spaceKind = rm.space_kind || 'room'; e.area = +rm.area_m2 || 0; e.name = rm.name || e.name; e.type = (e.spaceKind === 'area' ? 'Area: ' : 'Room: ') + (rm.name || 'unnamed'); }
    e.q = measureTris(parts) || null;
    if (e.q && e.q.tris <= 12 && /bbox/i.test(c.body_source || '')) e.q.box = true;
    // a stand-in box (the reader could not decode the shape) that is not thin, e.g. a tree, a diagonal wall or a railing drawn as its
    // whole bounding box: show it as a see-through outline so it does not read as a solid block
    if (e.q && e.q.tris <= 12 && (/bbox|turned_box/i.test(c.body_source || '') || c.profile_resolved === 'false') && e.cls !== 'IFCSPACE') {
      const b = new THREE.Box3(); ms.forEach((m) => b.expandByObject(m)); const z = b.getSize(new THREE.Vector3());
      const lo = Math.min(z.x, z.z), hi = Math.max(z.x, z.z);   // a thick straight wall (foundation) is a true box: only flag walls far thicker than any wall
      if (/WALL/.test(e.cls) ? lo > 0.9 || (lo > 0.7 && lo / hi > 0.3) : Math.min(lo, z.y) > 0.6) {
        e.approx = true; e.q.box = true;
        if (TREE.test(e.name) && z.y > 1) plantTree(ms, b); else ms.forEach((m) => { m.userData.approx = true; });
      }
    }
    ms.forEach((m) => { m.userData.id = e.id; });
    S.meshes.set(e.id, ms); els.push(e);
    if (++k % 400 === 0) { step('qty', 'Measuring quantities · ' + fint(k) + ' of ' + fint(rows.length), k / rows.length * 100); await tick(); }
  }
  return els;
}
/* a tree or plant whose family shape the reader cannot decode: a trunk and a crown inside its box, instead of a block */
const TREE = /\b(tree|trees|árbol|arbol|baum|bäume|palm|palma|shrub|bush|arbusto|plant|planta|pflanze|hedge|seto|conifer|pine|pino|oak|maple|locust)\b/i;
const treeMats = [new THREE.MeshStandardMaterial({ color: 0x7a5a3e, roughness: .9 }), new THREE.MeshStandardMaterial({ color: 0x6f9a4e, roughness: .9 })];
function plantTree(ms, b) {
  const z = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), h = z.y, r = Math.min(z.x, z.z) / 2;
  const parts = [new THREE.CylinderGeometry(r * 0.07, r * 0.1, h * 0.45, 8).translate(c.x, b.min.y + h * 0.225, c.z),
    new THREE.IcosahedronGeometry(1, 2).scale(r * 0.95, h * 0.33, r * 0.95).translate(c.x, b.min.y + h * 0.64, c.z)].map((g) => g.toNonIndexed());
  const n = parts[0].attributes.position.count, pos = new Float32Array((n + parts[1].attributes.position.count) * 3);
  pos.set(parts[0].attributes.position.array); pos.set(parts[1].attributes.position.array, n * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.addGroup(0, n, 0); g.addGroup(n, pos.length / 3 - n, 1);
  ms.forEach((m, i) => {
    m.updateMatrixWorld(true);
    m.geometry = i ? new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)) : g.clone().applyMatrix4(m.matrixWorld.clone().invert());
    if (!i) m.geometry.computeVertexNormals();
    m.material = treeMats.map((x) => x.clone());
  });
}
function worldPart(m) {
  const g = m.geometry, p = g.attributes.position, W = m.matrixWorld, pos = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(W); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
  return { pos, idx: g.index ? g.index.array : null, stride: 3 };
}
async function readIfcFile(buf, model, off) {
  step('start', 'Starting the IFC reader (web-ifc, only the first time)', null);
  IFC.onProgress = (p) => { if (p.stage === 'read') step('read', 'Reading the elements and their shapes' + (p.n ? ' · ' + fint(p.n) : ''), null); else step('measure', 'Measuring quantities' + (p.of ? ' · ' + fint(p.n) + ' of ' + fint(p.of) : ''), p.of ? p.n / p.of * 100 : null); };
  const wasm = await wasmBytes('https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/web-ifc.wasm'); delete wasmOf['https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/web-ifc.wasm'];
  const r = await IFC.call({ buf, wasm }, wasm ? [buf, wasm] : [buf]);
  IFC.onProgress = null;
  model.version = r.schema || '';
  // the reader moves every file near its own first element: put each later model back where the project has it relative to the first one
  model.shift = r.shift;
  const m0 = S.models.find((m) => m.shift), d = m0 && r.shift ? m0.shift.map((v, i) => v - r.shift[i]) : null;
  if (d && Math.hypot(...d) < 5000) r.elements.forEach((e) => {
    e.parts.forEach((p) => { for (let i = 0; i < p.pos.length; i++) p.pos[i] += d[i % 3]; });
    if (e.q) { e.q.y0 += d[1]; e.q.y1 += d[1]; e.q.cx += d[0]; e.q.cz += d[2]; }
  });
  step('3d', 'Building the 3D view', null); await tick();
  const mats = new Map(), els = [];
  const matOf = (c) => { const k = c.map((x) => x.toFixed(3)).join(','); return mats.get(k) || mats.set(k, new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace), roughness: .85, metalness: 0, transparent: c[3] < 1, opacity: c[3] })).get(k); };
  let k = 0;
  for (const e of r.elements) {
    e.id = off + e.id;
    let nv = 0, ni = 0; e.parts.forEach((p) => { nv += p.pos.length; ni += p.idx.length; });
    const pos = new Float32Array(nv), idx = new Uint32Array(ni), geo = new THREE.BufferGeometry(), ml = [], mk = new Map();
    let ov = 0, oi = 0;
    e.parts.forEach((p) => {
      pos.set(p.pos, ov); const b = ov / 3; for (let j = 0; j < p.idx.length; j++) idx[oi + j] = p.idx[j] + b;
      const key = p.color.join(','); let m = mk.get(key); if (m == null) { m = ml.length; mk.set(key, m); ml.push(matOf(p.color).clone()); }
      geo.addGroup(oi, p.idx.length, m); ov += p.pos.length; oi += p.idx.length;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, ml.length === 1 ? ml[0] : ml); mesh.userData.id = e.id; mesh.matrixAutoUpdate = false;
    model.group.add(mesh); S.meshes.set(e.id, [mesh]);
    delete e.parts; els.push(e);
    if (++k % 1500 === 0) await tick();
  }
  return els;
}
function parseCSV(text) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
function clearAll() {
  S.models.forEach((m) => { scene.remove(m.group); m.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((x) => x.dispose()); }); });
  S.models = []; S.els = []; S.byId.clear(); S.meshes.clear(); S.loaded = false; S.sel = null; S.isolate = null; S.budget = null; S.sched = null;
  if (edges) { scene.remove(edges); edges.geometry.dispose(); edges.material.dispose(); edges = null; }
  clearMeasure();
}

/* ---------- project data kept in this browser ---------- */
function loadProject() {
  const p = store.get('5d:prog:' + S.key, null);
  S.prog = (p && p.prog) || {}; S.progSample = !!(p && p.sample); S.cutoff = (p && p.cutoff) || '';
  S.rfis = store.get('5d:rfi:' + S.key, []); S.cuts = store.get('5d:cuts:' + S.key, []); S.durs = store.get('5d:dur:' + S.key, {});
}
const saveProg = () => store.set('5d:prog:' + S.key, { prog: S.prog, sample: S.progSample, cutoff: S.cutoff });
const saveRfis = () => store.set('5d:rfi:' + S.key, S.rfis);
const saveDurs = () => store.set('5d:dur:' + S.key, S.durs);
/* the sample is a small building: one crew per trade, unless the person set their own. Those crews are never saved for other models */
const sameCrews = (a, b) => E.CHAPTERS.every((c) => +a[c.id] === +b[c.id]), oneCrew = () => Object.fromEntries(E.CHAPTERS.map((c) => [c.id, 1]));
function sampleCrews() {
  const def = E.defaultSettings(S.settings.region).crews;
  if (isSample() && sameCrews(S.settings.crews, def)) { S.settings.crews = oneCrew(); S.crews1 = true; }
  else if (!isSample() && S.crews1) { if (sameCrews(S.settings.crews, oneCrew())) S.settings.crews = def; S.crews1 = false; }
}
const saveSettings = () => store.set('5d:settings', S.crews1 && sameCrews(S.settings.crews, oneCrew()) ? Object.assign({}, S.settings, { crews: E.defaultSettings(S.settings.region).crews }) : S.settings);
const ovKey = () => '5d:base:' + S.settings.region;
const loadOV = () => Object.assign({ asm: {}, items: {}, map: {}, name: '' }, store.get(ovKey(), {}));
function makeBase() {
  const b = E.sampleBase(S.settings.region), ov = loadOV();
  Object.entries(ov.asm).forEach(([c, o]) => { b.asm[c] = Object.assign(b.asm[c] || { code: c, byDia: false, skip: '' }, o, { src: 'user' }); });
  b.items = ov.items; b.map = ov.map; b.ovName = ov.name;
  b.user = !!(Object.keys(ov.asm).length || Object.keys(ov.items).length || Object.keys(ov.map).length);
  return b;
}
function editOV(fn) { const ov = loadOV(); fn(ov); store.set(ovKey(), ov); recompute(); }

/* ---------- compute everything ---------- */
function recompute() {
  if (!S.loaded) return;
  sampleCrews();
  S.base = makeBase();
  S.budget = E.buildBudget({ elements: S.els }, S.base, S.settings);
  S.sched = E.buildSchedule(S.budget, Object.assign({}, S.settings, { durOv: S.durs || {} }));
  S.itemBy = new Map(S.budget.items.map((i) => [i.key, i]));
  S.els.forEach((e) => { const it = S.itemBy.get(e.key); e.cost = it && !it.skip ? e.qty * it.price : 0; });
  if (!S.cutoff || !E.parseDate(S.cutoff)) S.cutoff = defaultCutoff();
  $('cutoff').value = $('cutoff2').value = S.cutoff;
  $('day4d').max = S.sched.T; if (S.day > S.sched.T || !S.on4d) S.day = S.sched.T; $('day4d').value = S.day;
  fillKpis(); fillQty(); fillBudget(); fillControl(); fillBase(); fillRfis(); fillFilters();
  if (current === 'gantt') drawGantt(); if (current === 'dash') drawDash();
  label4d(); paint(); showProps();
  status(S.base.user ? 'Priced with your base.' : 'Priced with the sample base (' + R().name + '). Replace it with yours in Price base.');
}
function afterLoad() {
  fillChips(); fillLevels(); fitBox(); buildEdges(); recompute(); cam('iso');
}

/* ---------- 3D ---------- */
const vp = $('vp');
let renderer = null, controls = null, lostTries = 0;
/* The 3D view. If the graphics card drops it (seen twice on a MacBook Air), a new one is built on its own after a moment
   with the same model, camera and colours: the geometry lives here, not on the card. The new one asks less of the card
   (no shadows, no smoothing, one dot per pixel) and stays that way for a day; if that fails too, the page says so. */
const LIGHT_FOR = 864e5; let light3d = Date.now() - store.get('5d:light3d', 0) < LIGHT_FOR, losses = [], glWhy = '';
let vid4d = null;   // the 4D video being recorded, if any
let drawUntil = 0; const wake = () => { drawUntil = performance.now() + 400; };   // draw for a moment: something may have changed
function makeRenderer() {
  const old = renderer, tgt = controls ? controls.target.clone() : null, canvas = document.createElement('canvas');
  canvas.addEventListener('webglcontextcreationerror', (e) => { glWhy = e.statusMessage || ''; });
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !light3d, preserveDrawingBuffer: true, alpha: true }); }
  catch (e) { renderer = old; glWhy = glWhy || e.message; if (!old) no3d(e); return false; }
  const gone = $('no3d'); if (gone) gone.remove();
  renderer.setPixelRatio(light3d ? 1 : Math.min(devicePixelRatio, 2)); renderer.localClippingEnabled = true; renderer.outputColorSpace = THREE.SRGBColorSpace;
  // the render look: neutral tone mapping (keeps the status colours true), soft sun shadows drawn only when something changes
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  setShadows(); envFor(renderer);
  if (old) dropRenderer(old);
  const el = renderer.domElement;
  vp.prepend(el);
  el.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (renderer && renderer.domElement === el) lost3d(el); });
  el.addEventListener('pointerdown', canvasDown); el.addEventListener('pointerup', canvasUp);
  if (controls) controls.dispose();
  controls = new OrbitControls(camera, el); controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = true;
  if (tgt) controls.target.copy(tgt);
  resize();
  return true;
}
function dropRenderer(r) { r.domElement.remove(); try { r.dispose(); r.forceContextLoss(); } catch (e) { /* the old context is gone anyway */ } }
function lost3d(el) {
  el.style.visibility = 'hidden';   // not the browser's sad face
  losses = losses.filter((t) => Date.now() - t < 60000).concat(Date.now());
  light3d = true; store.set('5d:light3d', Date.now()); lostTries = 0;
  if (losses.length > 3) { stop3d(); return; }
  status(T('The graphics card dropped the 3D view. Getting it back…'));
  setTimeout(() => { if (renderer && renderer.domElement === el) recover3d(); }, 800);
}
function stop3d() {
  const r = renderer; renderer = null; if (r) dropRenderer(r);
  if (controls) { const t = controls.target.clone(); controls.dispose(); controls = new OrbitControls(camera, vp); controls.target.copy(t); }
  no3d(glWhy); status(T('No 3D view in this browser'));
}
/* Chrome can turn 3D graphics (WebGL) off for a whole computer, for example after the graphics card stopped several
   times. Then there is no 3D view, but quantities, budget, schedule, reports and the assistant must still work. */
function no3d(e) {
  console.warn('No 3D view in this browser:', e);
  if (!controls) controls = new OrbitControls(camera, vp);   // keeps the camera code working with nothing to draw
  if ($('no3d')) return;
  const d = document.createElement('div'); d.id = 'no3d'; d.className = 'no3d';
  d.innerHTML = '<b>' + T('No 3D view in this browser') + '</b><br>' + T('Chrome turned off 3D graphics (WebGL) on this computer. Quantities, budget, schedule, reports and the assistant still work.') +
    '<br>' + T('To get the 3D view back, quit Chrome completely (Cmd+Q on a Mac, or close every window) and open it again.');
  const b = document.createElement('button'); b.type = 'button'; b.className = 'zs-btn sm'; b.textContent = T('Try again');
  b.addEventListener('click', () => { losses = []; light3d = true; store.set('5d:light3d', Date.now()); d.remove(); if (makeRenderer()) { paint(); status(T('The 3D view was reset after the graphics card dropped it')); } });
  const w = document.createElement('small'); w.textContent = glWhy.slice(0, 200);   // the browser's own reason, for whoever helps
  d.addEventListener('pointerdown', (e) => e.stopPropagation());   // or the camera controls take the click
  d.append(b, w); vp.appendChild(d);
}
function recover3d() {
  if (makeRenderer()) { paint(); status(T('The 3D view was reset after the graphics card dropped it')); toast(T('The 3D view was reset after the graphics card dropped it'), '', T('It is lighter now: no shadows, so the card has less to do.')); return; }
  if (++lostTries < 3) setTimeout(recover3d, 1500 * lostTries); else stop3d();
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
// shadows cost the graphics card: not on phones, and switched off on its own for very big models (see fitBox)
let SHADOWS = !/iP(hone|ad)|Android/i.test(navigator.userAgent) && store.get('5d:shadows', '1') !== '0';
// soft studio light from every side, for reflections and the shaded faces (an environment map, built once)
function envFor(rd) { hemi.intensity = light3d ? 1.7 : 0.75; if (light3d) { scene.environment = null; return; } try { const pm = new THREE.PMREMGenerator(rd); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.4; pm.dispose(); } catch (e) { scene.environment = null; } }
const hemi = new THREE.HemisphereLight(0xfffaf2, 0x3a3631, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e6, 2.0); sun.position.set(1, 2, 1.4); sun.castShadow = true; scene.add(sun); scene.add(sun.target);
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
const fill = new THREE.DirectionalLight(0xd8ccff, 0.35); fill.position.set(-1.5, 0.6, -1); scene.add(fill);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.28 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.visible = false; scene.add(ground);
function setShadows() { renderer.shadowMap.enabled = SHADOWS && !light3d && S.els.length <= 15000; ground.visible = S.loaded && renderer.shadowMap.enabled; }
function shade() { wake(); if (renderer && renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true; }
const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
let box = new THREE.Box3(), grid = null, edges = null;
function resize() { const w = vp.clientWidth, h = vp.clientHeight; if (!w || !h) return; camera.aspect = w / h; camera.updateProjectionMatrix(); if (renderer) { renderer.setSize(w, h, false); renderer.render(scene, camera); } }
makeRenderer();
new ResizeObserver(resize).observe(vp); resize();
// draw only when there is something new to see (plus once a second, in case): a still building costs the graphics card nothing
let lastDraw = 0;
['pointerdown', 'pointerup', 'wheel', 'keydown', 'click', 'input', 'change'].forEach((k) => addEventListener(k, wake, { capture: true, passive: true }));
(function loop() { requestAnimationFrame(loop); const moved = controls.update(), now = performance.now(); if (renderer && (moved || vid4d || now < drawUntil || now - lastDraw > 1000)) { lastDraw = now; renderer.render(scene, camera); } })();
const allMeshes = () => { const out = []; S.meshes.forEach((ms) => ms.forEach((m) => out.push(m))); return out; };
function fitBox() {
  box = new THREE.Box3(); S.models.forEach((m) => { m.group.updateMatrixWorld(true); box.expandByObject(m.group); });
  if (grid) scene.remove(grid);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  grid = new THREE.GridHelper(Math.max(size.x, size.z) * 1.6 || 10, 40, 0xb79cff, 0x1f1d26); grid.position.set(c.x, box.min.y - 0.02, c.z);
  grid.material.transparent = true; grid.material.opacity = 0.3; scene.add(grid);
  camera.near = Math.max(0.05, size.length() / 2000); camera.far = size.length() * 20 + 100; camera.updateProjectionMatrix();
  cutPlane.constant = 1e6; $('cut').value = 1000; $('cutv').textContent = 'off';
  // sun and shadow sized to the model; a floor under it that only shows the shadow
  const R = Math.max(size.x, size.y, size.z, 1);
  sun.target.position.copy(c); sun.position.copy(c).add(new THREE.Vector3(0.55, 1, 0.75).normalize().multiplyScalar(R * 1.6));
  Object.assign(sun.shadow.camera, { left: -R * 0.9, right: R * 0.9, top: R * 0.9, bottom: -R * 0.9, near: R * 0.1, far: R * 3.5 }); sun.shadow.camera.updateProjectionMatrix();
  ground.scale.set(R * 3, R * 3, 1); ground.position.set(c.x, box.min.y - 0.01, c.z);
  if (renderer) setShadows();
  allMeshes().forEach((m) => { m.castShadow = !m.userData.approx; m.receiveShadow = true; });
  allMeshes().forEach((m) => { const el = S.byId.get(m.userData.id); const m0 = [].concat(m.material)[0], look = el && !m.userData.approx ? looks(el, m0 && m0.color) : null, own = el && S.models[el.model] && S.models[el.model].sample;
    [].concat(m.material).forEach((mt) => { if (mt.userData.real || !look) return; mt.userData.real = own ? ownLook(el, mt) : { color: new THREE.Color(look.c), rough: look.r, metal: look.m, op: look.o || 1 }; mt.userData.model = { rough: mt.roughness, metal: mt.metalness }; }); });
  shade();
  allMeshes().forEach((m) => [].concat(m.material).forEach((mt) => { if (mt.userData.base) return; mt.side = m.userData.twoFaced && !m.userData.approx ? THREE.FrontSide : THREE.DoubleSide; mt.clippingPlanes = [cutPlane]; mt.userData.base = m.userData.approx ? { color: mt.color.clone(), opacity: 0.16, transparent: true } : { color: mt.color.clone(), opacity: mt.opacity, transparent: mt.transparent }; }));
}
/* the "Materials" look: what each element is most likely made of, from its class, name and material */
const LOOK = {
  concrete: { c: 0xb3afa7, r: 0.92, m: 0 }, steel: { c: 0x6d7782, r: 0.42, m: 0.6 }, glass: { c: 0xa9cfe0, r: 0.06, m: 0.1, o: 0.38 },
  wood: { c: 0xb58a5c, r: 0.7, m: 0 }, masonry: { c: 0xb8765a, r: 0.9, m: 0 }, plaster: { c: 0xeeebe5, r: 0.95, m: 0 },
  roof: { c: 0x7b746c, r: 0.85, m: 0 }, metal: { c: 0xa9b0b6, r: 0.35, m: 0.7 }, earth: { c: 0x9c8a6e, r: 1, m: 0 }, door: { c: 0x8f6b4a, r: 0.6, m: 0 }
};
function looks(e, col) {
  const t = (e.cls + ' ' + e.name + ' ' + e.material).toLowerCase();
  if (/window|glaz|glass|vidrio|curtain ?wall|curtainwall/.test(t) && !/frame|marco/.test(t)) return LOOK.glass;
  if (/ifcdoor|\bdoor|puerta/.test(t)) return LOOK.door;
  if (/concrete|concreto|hormig|cast-in-place|in situ|pile cap|footing|zapata/.test(t)) return LOOK.concrete;   // "concrete on metal deck" is concrete
  if (/roof deck|metal roof|cubierta met/.test(t)) return LOOK.metal;
  if (/steel|acero|joist|\bhss\b|\bw\d+x|\bipe\b|\bhea\b|truss|cercha|ifcmember|ifcplate/.test(t)) return LOOK.steel;
  if (/ifcrailing|railing|baranda/.test(t)) return LOOK.metal;
  if (/wood|madera|timber|lumber/.test(t)) return LOOK.wood;
  if (/brick|ladrillo|masonry|mamposter|\bcmu\b|block|bloque/.test(t)) return LOOK.masonry;
  if (/gyp|drywall|plaster|paint|pintura|stucco|estuco|ifccovering|ceiling|cielo/.test(t)) return LOOK.plaster;
  if (/ifcroof|\broof|cubierta|techo/.test(t)) return LOOK.roof;
  if (/ifcsite|terrain|topo|terreno/.test(t)) return LOOK.earth;
  if (/ifcbeam/.test(t)) return LOOK.steel;
  // nothing in the name: a near-black colour in the model usually means steel
  if (col && col.r + col.g + col.b < 0.35 && /ifccolumn|ifcbeam|proxy/.test(t)) return LOOK.steel;
  return LOOK.concrete;   // slabs, walls, columns, footings, piles, stairs: cast in place unless the model says otherwise
}
/* our sample carries a real colour on every part (brick, timber, blue and red pipes…): keep them, and only add how each surface shines */
function ownLook(e, mt) {
  const glass = mt.opacity < 1, metal = /steel|alumin|metal|chrome|copper/i.test(e.material);
  return { color: mt.color.clone(), op: mt.opacity, rough: glass ? 0.06 : metal ? 0.45 : 0.85, metal: glass ? 0.1 : metal ? 0.35 : 0 };
}
function cam(k, target) {
  const b = target || box; if (b.isEmpty()) return;
  const size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), r = Math.max(size.length() * 0.62, 2);
  const d = { iso: [1, 0.75, 1.15], top: [0.0001, 1, 0.0001], front: [0, 0.18, 1], fit: null }[k];
  const dir = d ? new THREE.Vector3(...d).normalize() : camera.position.clone().sub(controls.target).normalize();
  const vf = THREE.MathUtils.degToRad(camera.fov / 2), hf = Math.atan(Math.tan(vf) * camera.aspect);
  controls.target.copy(c); camera.position.copy(c).addScaledVector(dir, r / Math.tan(Math.min(vf, hf)) * 0.62); camera.updateProjectionMatrix(); controls.update();
}
function fitIds(ids) {
  const b = new THREE.Box3(); ids.forEach((id) => (S.meshes.get(id) || []).forEach((m) => b.expandByObject(m)));
  if (!b.isEmpty()) cam('fit', b);
}
$$('[data-cam]').forEach((b) => b.addEventListener('click', () => { if (current !== 'gantt') view('model'); cam(b.dataset.cam); }));
$('xray').addEventListener('change', paint);
$('edges').addEventListener('change', buildEdges);
$('colorSel').addEventListener('change', paint);
$('cut').addEventListener('input', (e) => {
  const v = +e.target.value; if (box.isEmpty()) return;
  if (v >= 1000) { cutPlane.constant = 1e6; $('cutv').textContent = 'off'; shade(); return; }
  const y = box.min.y + (box.max.y - box.min.y) * v / 1000; cutPlane.constant = y; shade(); $('cutv').textContent = ((y - box.min.y) * (sys() === 'imperial' ? 3.28084 : 1)).toFixed(1) + ' ' + lenL();
});
function buildEdges() {
  if (edges) { scene.remove(edges); edges.geometry.dispose(); edges.material.dispose(); edges = null; }
  if (!$('edges').checked || !S.loaded) return;
  let tris = 0; S.els.forEach((e) => { tris += (e.q && e.q.tris) || 0; });
  if (tris > 1200000) { $('edges').checked = false; status('Edges are off for this model: it has ' + fint(tris) + ' triangles.'); return; }
  // every outline in one object: thousands of separate ones are thousands of orders to the graphics card in each frame
  const pts = [], v = new THREE.Vector3(), parts = []; let n = 0;
  allMeshes().forEach((m) => {
    m.updateMatrixWorld(true); const eg = new THREE.EdgesGeometry(m.userData.twoFaced ? oneFaced(m.geometry) : m.geometry, 35), p = eg.attributes.position;
    // a lattice (bar joists, trusses, rebar) gives hundreds of short edges that poke through the slab above as specks: outline solids only
    if (p.count && p.count <= 800) {
      const a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(a, i * 3);
      pts.push(a); parts.push({ src: m, from: n, count: p.count }); n += p.count;
    }
    eg.dispose();
  });
  const all = new Float32Array(n * 3); let o = 0; pts.forEach((a) => { all.set(a, o); o += a.length; });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(all, 3)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(n), 1));
  edges = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x0b0d0c, transparent: true, opacity: 0.5, clippingPlanes: [cutPlane] }));
  edges.frustumCulled = false; edges.userData.parts = parts;
  scene.add(edges); paint();
}

/* a Revit mesh holds each face twice (one per side): the pairs share every edge at 180°, so the edge finder would
   outline every little triangle (a speckled look). Keep one face of each pair before looking for edges. */
function oneFaced(geo) {
  const pos = geo.attributes.position, ix = geo.index ? geo.index.array : null, n = ix ? ix.length : pos.count, seen = new Set(), out = [];
  const k = (i) => Math.round(pos.getX(i) * 1000) + ',' + Math.round(pos.getY(i) * 1000) + ',' + Math.round(pos.getZ(i) * 1000);
  for (let t = 0; t + 2 < n; t += 3) {
    const a = ix ? ix[t] : t, b = ix ? ix[t + 1] : t + 1, c = ix ? ix[t + 2] : t + 2, key = [k(a), k(b), k(c)].sort().join('|');
    if (seen.has(key)) continue; seen.add(key);
    for (const v of [a, b, c]) out.push(pos.getX(v), pos.getY(v), pos.getZ(v));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return g;
}

/* visibility and colour: categories, level, isolation, colour mode, 4D, selection */
const hiddenCats = new Set(), hiddenModels = new Set(); let level = '';
const C = { sel: new THREE.Color(0xb79cff), built: null, prog: new THREE.Color(0xffb454), late: new THREE.Color(0xff5a6e), ghost: new THREE.Color(0x8d87a0), ok: new THREE.Color(0x3fe0a0), warn: new THREE.Color(0xffb454), none: new THREE.Color(0x55554f) };
const chCol = Object.fromEntries(Object.entries(CHCOL).map(([k, v]) => [k, new THREE.Color(v)]));
let costScale = null;
function heat(v) {
  if (!costScale) { const vs = S.els.map((e) => e.cost || 0).filter((x) => x > 0).sort((a, b) => a - b); costScale = [vs[Math.floor(vs.length * 0.05)] || 1, vs[Math.floor(vs.length * 0.95)] || 1]; }
  if (!(v > 0)) return C.none;
  const t = Math.max(0, Math.min(1, (Math.log(v) - Math.log(costScale[0])) / (Math.log(costScale[1]) - Math.log(costScale[0]) || 1)));
  return new THREE.Color().setHSL(0.72 - t * 0.6, 0.75, 0.42 + t * 0.18);
}
function state4d(e) {
  if (!S.on4d || !S.sched) return 'built';
  const x = S.sched.elAct.get(e.id); if (!x) return S.day >= S.sched.T ? 'built' : 'none';
  const a = x.a, t = S.day, at = a.es + x.r * a.dur;
  if (S.cutMode) {
    const p = S.prog[a.key], pr = p && p.pct != null ? p.pct / 100 : 0;
    if (x.r <= pr) return 'built';
    if (at <= t) return 'late';
    return t >= a.es ? 'prog' : 'ghost';
  }
  if (t >= at) return 'built';
  return t >= a.es ? 'prog' : 'ghost';
}
function paint() {
  if (!S.loaded) return;
  isoBar();
  costScale = null;
  const xr = $('xray').checked, mode = $('colorSel').value, ghost = $('ghost').checked;
  const counts = { built: 0, prog: 0, late: 0, ghost: 0 };
  S.els.forEach((e) => {
    const ms = S.meshes.get(e.id); if (!ms) return;
    let vis = !hiddenModels.has(e.model) && !hiddenCats.has(catOf(e.cls)[0]) && (!level || e.level === level) && (!S.isolate || S.isolate.has(e.id));
    const st = state4d(e); if (st in counts) counts[st]++;
    if (st === 'none' && S.on4d) vis = vis && !S.cutMode && ghost;
    if (st === 'ghost' && !ghost) vis = false;
    if (vid4d && vid4d.rise && (st === 'ghost' || st === 'none')) vis = false;   // in the 4D video the building rises from the ground: nothing unbuilt in the way
    const it = S.itemBy.get(e.key);
    let col = null;
    if (e.id === S.sel) col = C.sel;
    else if (st === 'prog') col = C.prog; else if (st === 'late') col = C.late;
    else if (mode === 'chapter') col = it && !it.skip ? chCol[it.ch] : C.none;
    else if (mode === 'cost') col = heat(e.cost);
    else if (mode === 'priced') col = !it ? C.none : it.skip === 'review' ? C.warn : it.skip ? C.none : C.ok;
    const ghosted = st === 'ghost' || st === 'none';
    ms.forEach((m) => {
      m.visible = vis;
      [].concat(m.material).forEach((mt) => {
        const b = mt.userData.base; if (!b) return;
        const rl = mode === 'real' && !col ? mt.userData.real : null, md = mt.userData.model;
        mt.color.copy(ghosted && e.id !== S.sel ? C.ghost : col || (rl ? rl.color : b.color));
        if (md) { mt.roughness = rl ? rl.rough : md.rough; mt.metalness = rl ? rl.metal : md.metal; }
        const bop = rl ? Math.min(b.opacity, rl.op) : b.opacity;
        const op = ghosted && e.id !== S.sel ? 0.07 : xr && e.id !== S.sel ? Math.min(bop, 0.14) : bop;
        mt.transparent = op < 1 || b.transparent; mt.opacity = op; mt.depthWrite = op >= 1;
      });
    });
  });
  if (edges) {   // outline what is on screen: list the points of the visible elements
    const ix = edges.geometry.index; let k = 0;
    edges.userData.parts.forEach(({ src, from, count }) => {
      const e = S.byId.get(src.userData.id); if (!src.visible || xr || (e && ['ghost', 'none'].includes(state4d(e)))) return;
      for (let i = 0; i < count; i++) ix.array[k++] = from + i;
    });
    ix.needsUpdate = true; edges.geometry.setDrawRange(0, k); edges.visible = k > 0;
  }
  S.counts4d = counts; shade();
  if (S.on4d) $('d4info').textContent = S.cutMode ? `At the cut-off: ${fint(counts.built)} built · ${fint(counts.late)} behind plan` : `${fint(counts.built)} built · ${fint(counts.prog)} in progress · ${fint(counts.ghost)} to build`;
}

/* picking and measuring */
const ray = new THREE.Raycaster(); let down = null, measuring = false, mpts = [], mline = null;
function canvasDown(e) { down = [e.clientX, e.clientY]; }
function canvasUp(e) {
  if (!down || !S.loaded || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
  const hit = ray.intersectObjects(allMeshes().filter((m) => m.visible && [].concat(m.material)[0].opacity > 0.1), false).find((h) => cutPlane.distanceToPoint(h.point) >= 0);
  if (measuring) { if (hit) addMeasure(hit.point); return; }
  select(hit ? hit.object.userData.id : null);
}
$('measBtn').addEventListener('click', () => { measuring = !measuring; $('measBtn').classList.toggle('on', measuring); clearMeasure(); if (measuring) { $('measInfo').hidden = false; $('measInfo').innerHTML = 'Click the first point'; } else $('measInfo').hidden = true; });
function clearMeasure() { mpts = []; if (mline) { scene.remove(mline); mline.geometry.dispose(); mline = null; } }
function addMeasure(p) {
  if (mpts.length >= 2) clearMeasure();
  mpts.push(p.clone());
  if (mpts.length === 1) { $('measInfo').innerHTML = 'Click the second point'; return; }
  const g = new THREE.BufferGeometry().setFromPoints(mpts);
  mline = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xb79cff, depthTest: false })); mline.renderOrder = 9; scene.add(mline);
  const f = sys() === 'imperial' ? 3.28084 : 1, d = mpts[0].distanceTo(mpts[1]) * f, dh = Math.abs(mpts[0].y - mpts[1].y) * f, dp = Math.hypot(mpts[0].x - mpts[1].x, mpts[0].z - mpts[1].z) * f;
  $('measInfo').innerHTML = `<b>${d.toFixed(2)} ${lenL()}</b><br>horizontal ${dp.toFixed(2)} · vertical ${dh.toFixed(2)}<br><span class="dim">click again to measure another</span>`;
}

/* level and plan */
function fillLevels() {
  const lv = new Map(); S.els.forEach((e) => { if (!e.level) return; const v = lv.get(e.level) || { elev: e.elev, ys: [] }; if (e.q) v.ys.push(e.q.y0); lv.set(e.level, v); });
  S.levels = Array.from(lv.entries()).map(([name, v]) => { v.ys.sort((a, b) => a - b); return { name, y: v.ys.length ? v.ys[Math.floor(v.ys.length * 0.15)] : 0, elev: v.elev }; }).sort((a, b) => (a.elev ?? a.y) - (b.elev ?? b.y));
  $('levelSel').innerHTML = '<option value="">All levels</option>' + S.levels.map((l) => `<option>${esc(l.name)}</option>`).join(''); level = '';
}
$('levelSel').addEventListener('change', (e) => { level = e.target.value; paint(); if (current !== 'gantt') view('model'); });
$('planBtn').addEventListener('click', () => {
  if (!level && S.levels.length) { level = S.levels[0].name; $('levelSel').value = level; }
  const l = S.levels.find((x) => x.name === level); if (!l) return;
  level = ''; $('levelSel').value = '';
  cutPlane.constant = l.y + 1.2; $('cut').value = Math.round((l.y + 1.2 - box.min.y) / (box.max.y - box.min.y) * 1000); $('cutv').textContent = 'plan ' + l.name;
  paint(); view('model'); cam('top');
});

/* categories */
function fillChips() {
  const cats = new Map(); S.els.forEach((e) => { const c = catOf(e.cls); const v = cats.get(c[0]) || { n: 0, color: c[1] }; v.n++; cats.set(c[0], v); });
  hiddenCats.clear(); HIDE_FIRST.forEach((k) => cats.has(k) && hiddenCats.add(k));
  $('chips').innerHTML = Array.from(cats.entries()).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `<button type="button" class="chip${hiddenCats.has(k) ? ' off' : ''}" data-cat="${esc(k)}"><i style="background:${v.color}"></i>${esc(k)} <em>${fint(v.n)}</em></button>`).join('');
  $$('#chips .chip').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.cat; hiddenCats.has(k) ? hiddenCats.delete(k) : hiddenCats.add(k); b.classList.toggle('off'); paint(); }));
  // federated project: one button per model on the 3D view, to switch each discipline on and off
  hiddenModels.clear(); $('mods').hidden = S.models.length < 2;
  $('mods').innerHTML = S.models.length < 2 ? '' : S.models.map((m, i) => `<button type="button" class="chip" data-mod="${i}" aria-pressed="true" title="${esc(m.name)}">${esc(m.label)}</button>`).join('');
  $$('#mods .chip').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.mod; hiddenModels.has(i) ? hiddenModels.delete(i) : hiddenModels.add(i); b.classList.toggle('off', hiddenModels.has(i)); b.setAttribute('aria-pressed', !hiddenModels.has(i)); paint(); }));
}

/* ---------- selection and the Properties panel ---------- */
$('propsClose').addEventListener('click', () => { S.isolate = null; select(null); });
function select(id) { S.sel = id; app.classList.toggle('sel', id != null); if (id != null) rightTab('props'); paint(); showProps(); }
/* right panel: Assistant | Properties */
function rightTab(t) { $('props').dataset.rtab = t; $$('.rtabs2 [data-rtab]').forEach((b) => b.classList.toggle('on', b.dataset.rtab === t)); }
$$('.rtabs2 [data-rtab]').forEach((b) => b.addEventListener('click', () => rightTab(b.dataset.rtab)));
$('asstTop').addEventListener('click', () => { const open = !(app.classList.contains('asst-open') && $('props').dataset.rtab === 'asst'); app.classList.toggle('asst-open', open); rightTab(open ? 'asst' : 'props'); if (open) setTimeout(() => $('aq').focus(), 50); requestAnimationFrame(resize); });
$('asstClose').addEventListener('click', () => { app.classList.remove('asst-open'); requestAnimationFrame(resize); });
function showProps() {
  const body = $('propsBody'); $('propsClose').hidden = S.sel == null && !S.isolate;
  if (!S.loaded) return;
  const b = S.budget, sc = S.sched;
  const kv = (k, v) => (v == null || v === '') ? '' : `<dt>${esc(k)}</dt><dd>${v}</dd>`;
  const grp = (t, h) => h ? `<div class="pg"><span>${esc(t)}</span><dl>${h}</dl></div>` : '';
  const e = S.byId.get(S.sel);
  if (!e) {
    body.innerHTML = `<div class="ptitle">${esc(projName())}</div><div class="psub">${fint(S.els.length)} elements · ${b.zones.length} floors</div>` +
      `<div class="money">${money(b.total)}</div><span class="dim">budget · ${b.gfa ? moneyP(b.total / (b.gfa * areaF())) + ' per ' + areaL() + ' of floor' : 'no floor area found'}</span>` +
      grp('Schedule', kv('Start', fd(sc.start)) + kv('Finish', fd(sc.finish)) + kv('Duration', sc.T + ' working days') + kv('Activities', sc.acts.length)) +
      `<div class="pg"><span>Chapters · click to see in 3D</span></div><div class="legend">` +
      b.chapters.map((c) => `<button type="button" data-ch="${c.id}"><i style="background:${CHCOL[c.id]}"></i>${esc(c.name)}<em>${moneyC(c.total)}</em></button>`).join('') + '</div>' +
      `<p class="fine" style="margin-top:10px">${S.base.user ? 'Priced with your base.' : 'Sample prices: <a href="#" data-goto="help" data-faq="prices">where they come from</a>.'}</p>`;
    $$('#propsBody [data-ch]').forEach((x) => x.addEventListener('click', () => { const ch = x.dataset.ch; S.isolate = new Set(S.els.filter((el) => { const it = S.itemBy.get(el.key); return it && it.ch === ch && !it.skip; }).map((el) => el.id)); $('colorSel').value = 'chapter'; paint(); fitIds(S.isolate); $('propsClose').hidden = false; status('Showing ' + E.CH[ch].name + '. Click × in Properties to show everything.'); }));
    return;
  }
  const it = S.itemBy.get(e.key), x = sc.elAct.get(e.id), a = x && x.a, q = e.q || {}, f = sys() === 'imperial' ? 3.28084 : 1;
  const tag = it ? srcTag(it) : '';
  let h = `<div class="ptitle">${esc(e.type || e.name || catOf(e.cls)[0])}</div><div class="psub">${esc(catOf(e.cls)[0])} · ${esc(e.level || 'no level')}</div>`;
  if (it && !it.skip) {
    h += `<div class="money">${money(e.cost)}</div><span class="dim">cost of this element</span>`;
    h += grp('Budget', kv('Item', `<a href="#" class="lnk" data-see="${esc(it.key)}">${esc(it.wbs)}</a> ${esc(it.name)}${tag}`) + kv('Quantity', nf(qD(e.qty, it.unit), 2) + ' ' + uL(it.unit)) + kv('Unit price', moneyP(pD(it.price, it.unit)) + ' / ' + uL(it.unit)) +
      kv('Whole item', nf(qD(it.qty, it.unit), 1) + ' ' + uL(it.unit) + ' · ' + money(it.total)));
  } else if (it) h += grp('Budget', kv('Status', it.skip === 'review' ? '<span class="neg">Not priced: give it an assembly in Budget › Not priced</span>' : it.skip === 'included' ? 'Included in another item (not counted twice)' : 'Not a building element (not priced)'));
  if (a) {
    const built = sc.cal.date(a.es + x.r * a.dur);
    h += grp('Schedule', kv('Activity', `<a href="#" class="lnk" data-act="${esc(a.key)}">${a.id}</a> ${esc(a.name)}`) + kv('Activity dates', fd(a.start) + ' → ' + fd(a.finish)) + kv('Built about', fd(built)) +
      kv('Float', a.crit ? '<span class="neg">0 days · critical path</span>' : a.tf + ' working days'));
  }
  h += grp('Identity', kv('Class', esc(e.cls)) + kv('Name', esc(e.name)) + kv('Material', esc(e.material)) + kv(S.models[e.model] && S.models[e.model].kind === 'Revit' ? 'Revit id' : 'GlobalId', esc(e.guid)) + kv('Model', esc(S.models[e.model] && S.models[e.model].name)));
  if (q.dims) h += grp('Measured on the geometry', kv('Length', nf(q.len * f, 2) + ' ' + lenL()) + kv('Top area', q.top ? nf(q.top * areaF(), 2) + ' ' + areaL() : '') + kv('Face area', q.side ? nf(q.side * areaF(), 2) + ' ' + areaL() : '') +
    kv('Volume', q.vol ? nf(q.vol * (sys() === 'imperial' ? 35.3147 : 1), 3) + (sys() === 'imperial' ? ' CF' : ' m³') : '') + kv('Size', q.dims.map((d) => (d * f).toFixed(2)).join(' × ') + ' ' + lenL()) + kv('Shape', q.box ? '<span class="neg">box of the right size (shape not decoded)</span>' : 'decoded'));
  h += `<div class="act"><button type="button" class="zs-btn" id="pRfi">Raise an RFI</button>${it ? `<button type="button" class="zs-btn ghost" id="pPrice">Change its price</button>` : ''}<button type="button" class="zs-btn ghost" id="pSame">Same type in 3D</button></div>`;
  body.innerHTML = h;
  $('pRfi').addEventListener('click', () => { rfiEl = e.id; $('rfiEl').innerHTML = 'Linked to <b>' + esc(e.type || e.name) + '</b> · ' + esc(e.level || ''); view('rfi'); $('rfiTitle').focus(); });
  if ($('pPrice')) $('pPrice').addEventListener('click', () => { view('base'); pTab = 'items'; fillBase(e.key); });
  $('pSame').addEventListener('click', () => { S.isolate = new Set(S.els.filter((o) => o.key === e.key).map((o) => o.id)); paint(); fitIds(S.isolate); $('propsClose').hidden = false; });
}
function seeItem(key) {
  const it = S.itemBy.get(key); if (!it) return;
  if (!it.els.length) { status(it.name + ' is derived from the building, not drawn in the model.'); return; }
  const beside = side3d && current === 'budget';
  if (beside) $$('#bSheet tr').forEach((r) => { const a = r.querySelector('[data-see]'); r.classList.toggle('picked', !!a && a.dataset.see === key); });
  S.isolate = new Set(it.els.map((e) => e.id)); S.sel = null; if (!beside) view('model'); paint(); fitIds(S.isolate); showProps(); $('propsClose').hidden = false;
  status('Showing ' + it.els.length + ' elements of ' + it.key + '. Click × in Properties to show everything.');
}
function srcTag(i) {
  if (i.allowance) return '<span class="tag c" title="Not in the model: an allowance per area">allowance</span>';
  if (i.derived) return '<span class="tag d" title="Computed from the building: footprint, depth or floor area">derived</span>';
  if (i.src === 'model' || i.src === 'user') return '<span class="tag y" title="From your price base">yours</span>';
  if (i.assumed) return '<span class="tag c" title="Matched by the generic name of the type: check it">assumed</span>';
  return '<span class="tag s" title="Sample price, not a quote">sample</span>';
}

/* ---------- ribbon KPIs ---------- */
function fillKpis() {
  const b = S.budget, sc = S.sched, v = evmNow();
  $('rk').innerHTML = `<div><b>${moneyC(b.total)}</b>budget</div><div><b>${b.gfa ? moneyP(b.total / (b.gfa * areaF())) : '—'}</b>per ${areaL()}</div><div><b>${sc.T}</b>working days</div><div><b>${fd(sc.finish)}</b>finish</div>` +
    `<div class="${v.spi != null && v.spi < 0.95 ? 'warn' : ''}"><b>${ratio(v.spi)}</b>SPI</div><div class="${v.cpi != null && v.cpi < 0.95 ? 'warn' : ''}"><b>${ratio(v.cpi)}</b>CPI</div>`;
}

/* ---------- quantities ---------- */
$('qGroup').addEventListener('change', fillQty);
function fillQty() {
  const g = $('qGroup').value, f = sys() === 'imperial' ? 3.28084 : 1, af = areaF(), vf = sys() === 'imperial' ? 35.3147 : 1;
  const zn = (e) => e.zone != null && S.budget.zones[e.zone] ? S.budget.zones[e.zone].name : 'Site';
  const kf = { type: (e) => e.key, cat: (e) => catOf(e.cls)[0], lvl: (e) => e.level || '(no level)', zone: zn }[g];
  const groups = new Map();
  S.els.forEach((e) => { const k = kf(e); const x = groups.get(k) || { k, ids: [], n: 0, len: 0, top: 0, side: 0, vol: 0, cost: 0, boxes: 0 }; const q = e.q || {};
    x.ids.push(e.id); x.n++; x.len += q.len || 0; x.top += q.top || 0; x.side += q.side || 0; x.vol += q.vol || 0; x.cost += e.cost || 0; if (q.box) x.boxes++; groups.set(k, x); });
  const rows = Array.from(groups.values()).sort((a, b) => g === 'type' ? b.cost - a.cost || a.k.localeCompare(b.k) : a.k.localeCompare(b.k));
  const vl = sys() === 'imperial' ? 'CF' : 'm³';
  let h = `<table><thead><tr><th>${{ type: 'Family and type', cat: 'Category', lvl: 'Level', zone: 'Floor' }[g]}</th>${g === 'type' ? '<th>Priced as</th><th class="n">Budget qty</th>' : ''}<th class="n">Count</th><th class="n">Length (${lenL()})</th><th class="n">Top area (${areaL()})</th><th class="n">Face area (${areaL()})</th><th class="n">Volume (${vl})</th><th class="n">Cost</th></tr></thead><tbody>`;
  rows.forEach((r, i) => { const it = g === 'type' ? S.itemBy.get(r.k) : null;
    h += `<tr data-i="${i}"><td class="w">${esc(r.k)}${r.boxes ? `<span class="box">${r.boxes} box${r.boxes > 1 ? 'es' : ''}</span>` : ''}</td>` +
      (g === 'type' ? `<td class="w">${it ? (it.skip ? `<span class="dim">${it.skip === 'review' ? 'not priced' : it.skip === 'included' ? 'included elsewhere' : 'not a building element'}</span>` : esc(it.name)) : ''}</td><td class="n">${it && !it.skip ? nf(qD(it.qty, it.unit), 1) + ' ' + uL(it.unit) : ''}</td>` : '') +
      `<td class="n">${fint(r.n)}</td><td class="n">${nf(r.len * f, 1)}</td><td class="n">${nf(r.top * af, 1)}</td><td class="n">${nf(r.side * af, 1)}</td><td class="n">${nf(r.vol * vf, 2)}</td><td class="n">${r.cost ? money(r.cost) : ''}</td></tr>`; });
  h += '</tbody></table>';
  $('qTable').innerHTML = h;
  $$('#qTable tbody tr').forEach((tr) => tr.addEventListener('click', () => { const r = rows[+tr.dataset.i]; S.isolate = new Set(r.ids); S.sel = null; view('model'); paint(); fitIds(S.isolate); showProps(); $('propsClose').hidden = false; status('Showing ' + r.n + ' elements: ' + r.k + '. Click × in Properties to show everything.'); }));
  $('qNote').textContent = fint(S.els.length) + ' elements · measured on the 3D geometry, each triangle once';
}

/* ---------- budget ---------- */
let bTab = 'budget';
$$('#bTabs button').forEach((b) => b.addEventListener('click', () => budgetTab(b.dataset.bt)));
function budgetTab(t) { bTab = t; $$('#bTabs button').forEach((x) => x.classList.toggle('on', x.dataset.bt === t)); fillBudget(); }
const sheet = (cols, names, body) => `<table><thead><tr class="cols"><th class="rn"></th>${cols.map((c) => `<th>${c}</th>`).join('')}</tr><tr class="names"><th class="rn">1</th>${names.map((n) => `<th${n[1] ? ' style="text-align:right"' : ''}>${n[0]}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
const L = (n) => Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
function fillBudget() {
  const b = S.budget, r = R(); if (!b) return;
  $('revN').textContent = b.review.length ? b.review.length : '';
  $('srcBadge').textContent = S.base.user ? 'Your price base' + (S.base.ovName ? ' · ' + S.base.ovName : '') : 'Sample prices · ' + r.name;
  $('srcBadge').classList.toggle('warn', !S.base.user);
  const per = b.gfa ? b.total / (b.gfa * areaF()) : null;
  $('bCards').innerHTML = `<div class="acc"><span>Total budget</span><b>${money(b.total)}</b></div><div><span>Direct cost</span><b>${money(b.direct)}</b></div><div><span>Cost per ${areaL()} of floor</span><b>${per ? moneyP(per) : '—'}</b><em>${b.gfa ? fint(b.gfa * areaF()) + ' ' + areaL() : ''}</em></div>` +
    `<div><span>Items</span><b>${b.chapters.reduce((s, c) => s + c.items.length, 0)}</b><em>${b.chapters.length} chapters</em></div><div class="${b.review.length ? 'neg' : 'pos'}"><span>Not priced</span><b>${b.review.reduce((s, i) => s + i.n, 0)}</b><em>elements</em></div>`;
  let n = 1; const rn = () => `<td class="rn">${++n}</td>`;
  if (bTab === 'budget') {
    let h = '';
    b.chapters.forEach((c) => {
      h += `<tr class="ch">${rn()}<td>${c.wbs}</td><td colspan="4">${esc(c.name)}</td><td class="n">${money(c.total)}</td><td></td></tr>`;
      c.items.forEach((i) => {
        h += `<tr>${rn()}<td>${i.wbs}</td><td class="w">${esc(i.name)}${srcTag(i)}<small>${esc(i.derived ? i.type : i.key)}</small></td><td>${uL(i.unit)}</td><td class="n">${qtyCell(i)}</td>` +
          `<td class="n"><input class="cell${i.src === 'model' ? ' own' : ''}" data-pi="${esc(i.key)}" value="${nf(pD(i.price, i.unit), 2)}" title="Type your unit price. Empty the box to go back to the sample price."></td><td class="n">${money(i.total)}</td>` +
          `<td>${i.n ? `<a href="#" class="lnk" data-see="${esc(i.key)}">${fint(i.n)} · see in the model</a>` : '<span class="dim">derived</span>'}</td></tr>`;
      });
    });
    const tr = (label, v, cls) => `<tr class="${cls || 'sum'}">${rn()}<td></td><td colspan="4">${label}</td><td class="n">${money(v)}</td><td></td></tr>`;
    h += tr('Direct cost', b.direct, 'tot') + tr('General conditions · ' + S.settings.gc + '%', b.gc) + tr(esc(r.ohpLabel) + ' · ' + S.settings.ohp + '%', b.ohp) + tr('Contingency · ' + S.settings.contingency + '%', b.cont) + tr('TOTAL', b.total, 'tot');
    $('bSheet').innerHTML = sheet(L(7), [['WBS'], ['Description'], ['Unit'], ['Quantity', 1], ['Unit price', 1], ['Total', 1], ['Elements']], h);
    $$('#bSheet [data-pi]').forEach((inp) => inp.addEventListener('change', () => setItemPrice(inp.dataset.pi, inp.value)));
    $$('#bSheet [data-qi]').forEach((inp) => inp.addEventListener('change', () => setItemQty(inp.dataset.qi, inp.value)));
    $('bNote').innerHTML = '';
  } else if (bTab === 'apu') {
    let h = '';
    b.chapters.forEach((c) => {
      h += `<tr class="ch">${rn()}<td>${c.wbs}</td><td colspan="10">${esc(c.name)}</td></tr>`;
      c.items.forEach((i) => { const a = E.apu(i), f = uF(i.unit), open = apuOpen === i.key, mine = !!(S.base.items[i.key] && S.base.items[i.key].res);
        h += `<tr class="apur${open ? ' open' : ''}" data-apu="${esc(i.key)}">${rn()}<td>${i.wbs}</td><td class="w"><span class="caret">${open ? '▾' : '▸'}</span> ${esc(i.name)}<small>${esc(i.derived ? i.type : i.key)}${mine ? ' · <span class="tag y">yours</span>' : ''}</small></td><td>${uL(i.unit)}</td><td class="n">${moneyP(pD(i.price, i.unit))}</td><td class="n">${moneyP(a.mat / f)}</td><td class="n">${moneyP(a.lab / f)}</td><td class="n">${moneyP(a.eq / f)}</td><td class="n">${moneyP(a.tra / f)}</td>` +
          `<td class="n"><input class="cell" data-ao="${esc(i.key)}" value="${i.out ? +(i.out * f).toFixed(i.out * f < 10 ? 2 : 0) : ''}" title="Output of one crew in a day, in ${uL(i.unit)}. Empty the box to go back to the sample."></td><td class="n"><input class="cell" data-ac="${esc(i.key)}" value="${i.crew || ''}" title="People in the crew. Empty the box to go back to the sample."></td><td class="n">${nf(a.crewDays, 1)}</td></tr>`;
        if (open) h += `<tr class="apued"><td class="rn"></td><td colspan="11">${apuEditor(i)}</td></tr>`; });
    });
    $('bSheet').innerHTML = sheet(L(11), [['WBS'], ['Item and assembly'], ['Unit'], ['Unit price', 1], ['Materials', 1], ['Labour', 1], ['Equipment', 1], ['Transport', 1], ['Output / crew-day', 1], ['Crew', 1], ['Crew-days', 1]], h);
    $$('#bSheet [data-apu]').forEach((tr) => tr.addEventListener('click', () => { apuOpen = apuOpen === tr.dataset.apu ? null : tr.dataset.apu; fillBudget(); const o = document.querySelector('#bSheet tr.apued'); if (o) o.scrollIntoView({ block: 'nearest' }); }));
    wireApu();
    $$('#bSheet [data-ao], #bSheet [data-ac]').forEach((x) => { x.addEventListener('click', (ev) => ev.stopPropagation());
      x.addEventListener('change', () => { const key = x.dataset.ao || x.dataset.ac, k = x.dataset.ao ? 'out' : 'crew', it = S.itemBy.get(key); if (!it) return;
        if (blank(x.value)) return dropOwn(key, k);
        const v = numIn(x.value); if (!(v > 0)) return fillBudget();
        editOV((ov) => { ov.items[key] = Object.assign(ov.items[key] || {}, { [k]: k === 'out' ? +(v / uF(it.unit)).toFixed(6) : Math.round(v) }); }); }); });
    $('bNote').innerHTML = '';
  } else {
    const opts = assemblyOptions();
    const rows = b.review.concat(b.zeroQty.filter((i) => !i.skip));
    let h = rows.map((i) => `<tr>${rn()}<td class="w">${esc(i.key)}<small>${esc(i.cls)} · ${i.zero ? 'measured 0: no usable geometry' : 'not recognised'}</small></td><td class="n">${fint(i.n)}</td><td><select class="cell" data-map="${esc(i.type)}"><option value="">Choose what it is…</option>${opts}</select></td><td><a href="#" class="lnk" data-see="${esc(i.key)}">see in the model</a></td></tr>`).join('');
    if (!rows.length) h = `<tr>${rn()}<td colspan="4" class="w pos">Every element was recognised and priced.</td></tr>`;
    const inc = b.included.reduce((s, i) => s + i.n, 0), exc = b.excluded.reduce((s, i) => s + i.n, 0);
    $('bSheet').innerHTML = sheet(L(4), [['Model type'], ['Elements', 1], ['Price it as'], ['']], h);
    $$('#bSheet [data-map]').forEach((s) => s.addEventListener('change', () => { if (s.value) editOV((ov) => { ov.map[s.dataset.map] = s.value; }); }));
    $('bNote').innerHTML = `Not counted on purpose: <b>${fint(inc)}</b> elements that are part of another (stair landings, mullion patterns, curtain-wall containers) and <b>${fint(exc)}</b> that are not building elements (rooms, openings).`;
  }
}
function assemblyOptions(sel) {
  return E.CHAPTERS.map((c) => `<optgroup label="${esc(c.name)}">` + Object.values(S.base.asm).filter((a) => a.ch === c.id).map((a) => `<option value="${a.code}"${a.code === sel ? ' selected' : ''}>${esc(a.name)} (${uL(a.unit)})</option>`).join('') + '</optgroup>').join('') +
    `<optgroup label="Not priced"><option value="X.INC"${sel === 'X.INC' ? ' selected' : ''}>Included in another item</option><option value="X.EXC"${sel === 'X.EXC' ? ' selected' : ''}>Not a building element</option></optgroup>`;
}
/* a typed value replaces the measured or sample one; an empty box gives it back */
const blank = (v) => String(v == null ? '' : v).trim() === '';
const numIn = (v) => +String(v).replace(/\s/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
function dropOwn(key, k) { editOV((ov) => { const o = ov.items[key]; if (o) { delete o[k]; if (!Object.keys(o).length) delete ov.items[key]; } }); }
function qtyCell(i) {
  const tip = i.qtyOwn ? 'Your quantity. Measured on the model: ' + nf(qD(i.qtyM, i.unit), 2) + ' ' + uL(i.unit) + '. Empty the box to go back to it.' : 'Measured on the model. Type your own quantity to replace it.';
  return `<input class="cell${i.qtyOwn ? ' own' : ''}" data-qi="${esc(i.key)}" value="${nf(qD(i.qty, i.unit), Math.abs(qD(i.qty, i.unit)) >= 1000 ? 0 : 2)}" title="${esc(tip)}">`;
}
function setItemQty(key, raw) {
  const it = S.itemBy.get(key); if (!it) return;
  if (blank(raw)) { dropOwn(key, 'qty'); status('Quantity of ' + key + ' back to the measured one.'); return; }
  const v = numIn(raw); if (!(v >= 0)) return fillBudget();
  editOV((ov) => { ov.items[key] = Object.assign(ov.items[key] || {}, { qty: +(v / uF(it.unit)).toFixed(6) }); });
  status('Quantity of ' + key + ' set to ' + nf(v, 2) + ' ' + uL(it.unit) + '.');
}
function setItemPrice(key, raw) {
  const it = S.itemBy.get(key); if (!it) return;
  if (blank(raw)) { dropOwn(key, 'price'); status('Unit price of ' + key + ' back to the sample.'); return; }
  const v = numIn(raw); if (!(v >= 0)) return fillBudget();
  const metric = v * uF(it.unit) / (+S.settings.locationFactor || 1);
  editOV((ov) => { ov.items[key] = Object.assign(ov.items[key] || {}, { price: +metric.toFixed(4) }); });
  status('Unit price of ' + key + ' set to ' + moneyP(v) + ' / ' + uL(it.unit) + '.');
}

/* ---------- schedule (Gantt) ---------- */
$('gCrit').addEventListener('change', () => { $('critBtn').classList.toggle('on', $('gCrit').checked); drawGantt(); });
$('critBtn').addEventListener('click', () => setCrit(!$('gCrit').checked));
function setCrit(on) { $('gCrit').checked = on; $('critBtn').classList.toggle('on', on); if (current !== 'gantt') view('gantt'); else drawGantt(); }
$('gZoom').addEventListener('change', drawGantt);
let selAct = null;
function drawGantt() {
  const sc = S.sched; if (!sc) return;
  const acts = sc.acts.filter((a) => !$('gCrit').checked || a.crit);
  $('gInfo').textContent = `${sc.acts.length} activities · ${sc.T} working days · ${fd(sc.start)} → ${fd(sc.finish)} · ${sc.acts.filter((a) => a.crit).length} on the critical path`;
  const tb = `<table><thead><tr><th>#</th><th>Activity</th><th>Days</th><th>Start</th><th>Finish</th><th>Pred.</th><th>Float</th></tr></thead><tbody>` +
    acts.map((a) => `<tr data-k="${esc(a.key)}" class="${a.crit ? 'crit' : ''}${a.key === selAct ? ' sel' : ''}"><td class="n">${a.id}</td><td class="nm" title="${esc(a.name)}"><div>${esc(a.name)}</div></td><td class="n"><input class="cell${a.durOwn ? ' own' : ''}" data-du="${esc(a.key)}" value="${a.dur}" title="${esc(a.durOwn ? 'Your duration, in working days. Computed from the quantities: ' + a.durCalc + '. Empty the box to go back to it.' : 'Working days, computed from the quantities, outputs and crews. Type your own to replace it.')}"></td><td>${fd(a.start)}</td><td>${fd(a.finish)}</td><td class="n">${a.pred.map((p) => p.id).join(', ')}</td><td class="n">${a.tf}</td></tr>`).join('') + '</tbody></table>';
  const nOwn = sc.acts.filter((a) => a.durOwn).length;
  $('gBody').innerHTML = (nOwn ? `<div class="gown"><span>${nOwn} durations typed by you</span><button type="button" class="lnk" id="gDurReset">Back to the computed durations</button></div>` : '') + `<div class="gwrap"><div class="gtab" id="gTab">${tb}</div><div class="gchart" id="gChart"></div></div>`;
  const tw = $('gTab').offsetWidth, avail = Math.max(300, $('gBody').clientWidth - tw - 24);
  const z = $('gZoom').value, pxd = z === 'w' ? 14 : z === 'm' ? 4 : Math.max(1.2, avail / (sc.T + 2));
  const W = Math.ceil((sc.T + 2) * pxd) + 20, H = 34 + acts.length * 24 + 8, x = (d) => 10 + d * pxd;
  let s = `<svg width="${W}" height="${H}" id="gSvg"><rect class="hdr" x="0" y="0" width="${W}" height="34"/>`;
  // months and weeks
  let lastM = -1, lastX = -99;
  for (let d = 0; d <= sc.T + 1; d++) {
    const dt = sc.cal.date(d), m = dt.getMonth();
    if (m !== lastM) { s += `<line class="gl" x1="${x(d)}" x2="${x(d)}" y1="0" y2="${H}"/>` + (x(d) - lastX > 44 ? `<text class="ht" x="${x(d) + 4}" y="13">${((lang() === 'es' ? ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])[dt.getMonth()] + ' ' + String(dt.getFullYear()).slice(2))}</text>` : ''); if (x(d) - lastX > 44) lastX = x(d); lastM = m; }
    if (dt.getDay() === 1 && pxd * sc.cal.dpw >= 26) s += `<line class="wk" x1="${x(d)}" x2="${x(d)}" y1="18" y2="${H}"/><text class="ht" x="${x(d) + 2}" y="29">${dt.getDate()}</text>`;
  }
  acts.forEach((a, i) => { s += `<line class="wk" x1="0" x2="${W}" y1="${34 + i * 24 + 24}" y2="${34 + i * 24 + 24}"/>`; });
  const row = new Map(acts.map((a, i) => [a.key, i]));
  acts.forEach((a, i) => a.pred.forEach((p) => { if (!row.has(p.key)) return; const y1 = 34 + row.get(p.key) * 24 + 12, y2 = 34 + i * 24 + 12, x1 = x(p.ef), x2 = x(a.es);
    s += `<path class="lnk${a.crit && p.crit ? ' crit' : ''}" d="M${x1} ${y1} H${x1 + 4} V${y2} H${Math.max(x2, x1 + 4)}"/>`; }));
  acts.forEach((a, i) => {
    const y = 34 + i * 24;
    if (a.dur === 0) { const cx = x(a.es); s += `<path class="mile" d="M${cx} ${y + 5} l7 7 -7 7 -7 -7z"><title>${esc(a.name)} · ${fd(a.start)}</title></path>`; return; }
    const p = S.prog[a.key], pr = p && p.pct ? p.pct / 100 : 0;
    s += `<rect class="bar${a.crit ? ' crit' : ''}" data-k="${esc(a.key)}" x="${x(a.es)}" y="${y + 6}" width="${Math.max(2, a.dur * pxd)}" height="12" rx="3"><title>${esc(a.name)}\n${fd(a.start)} → ${fd(a.finish)} · ${a.dur} days · ${money(a.cost)}${a.crit ? '\nCritical' : '\nFloat ' + a.tf + ' days'}</title></rect>`;
    if (pr) s += `<rect class="bar prog" x="${x(a.es)}" y="${y + 14}" width="${Math.max(1, a.dur * pxd * pr)}" height="4" rx="1"/>`;
  });
  const cd = sc.cal.dayOf(S.cutoff); s += `<line class="cline" x1="${x(cd)}" x2="${x(cd)}" y1="18" y2="${H}"><title>Cut-off ${fd(S.cutoff)}</title></line>`;
  const dx = x(S.day);
  s += `<g id="gDate"><line class="dline" x1="${dx}" x2="${dx}" y1="0" y2="${H}"/><rect class="dgrip" x="${dx - 34}" y="1" width="68" height="15" rx="4"/><text class="dlbl" x="${dx}" y="12" text-anchor="middle">${fd(dayDate(S.day))}</text></g></svg>`;
  $('gChart').innerHTML = s;
  const svg = $('gSvg'); let drag = false;
  const setX = (ev) => { const r = svg.getBoundingClientRect(); set4dDay(Math.round(Math.max(0, Math.min(sc.T, (ev.clientX - r.left - 10) / pxd)))); };
  svg.addEventListener('pointerdown', (ev) => { if (ev.target.closest('#gDate') || ev.offsetY < 34) { drag = true; svg.setPointerCapture(ev.pointerId); setX(ev); } });
  svg.addEventListener('pointermove', (ev) => { if (drag) setX(ev); });
  svg.addEventListener('pointerup', () => { drag = false; });
  $$('#gTab tbody tr, #gSvg .bar[data-k]').forEach((r) => r.addEventListener('click', () => pickActivity(r.dataset.k)));
  $$('#gTab [data-du]').forEach((x) => { x.addEventListener('click', (ev) => ev.stopPropagation());
    x.addEventListener('change', () => { const k = x.dataset.du, a = S.sched.acts.find((y) => y.key === k);
      if (blank(x.value)) delete S.durs[k]; else { const v = numIn(x.value); if (!(v >= 0)) return drawGantt(); S.durs[k] = Math.round(v); }
      saveDurs(); selAct = k; recompute(); if (a) status(a.name + ': ' + (S.durs[k] != null ? S.durs[k] + ' working days, typed by you.' : 'computed duration again.')); }); });
  if ($('gDurReset')) $('gDurReset').addEventListener('click', () => { S.durs = {}; saveDurs(); recompute(); });
  if (z !== 'fit') { const sx = Math.max(0, dx - avail / 2); $('gBody').scrollLeft = sx; }
}
function moveDateLine() {
  const g = $('gDate'); if (!g || !S.sched) return; const svg = $('gSvg'), z = $('gZoom').value;
  const tw = $('gTab').offsetWidth, avail = Math.max(300, $('gBody').clientWidth - tw - 24), pxd = z === 'w' ? 14 : z === 'm' ? 4 : Math.max(1.2, avail / (S.sched.T + 2)), dx = 10 + S.day * pxd;
  g.querySelector('line').setAttribute('x1', dx); g.querySelector('line').setAttribute('x2', dx); g.querySelector('rect').setAttribute('x', dx - 34);
  const t = g.querySelector('text'); t.setAttribute('x', dx); t.textContent = fd(dayDate(S.day)); void svg;
}
function pickActivity(key) {
  const a = S.sched.acts.find((x) => x.key === key); if (!a) return;
  selAct = key; if (current !== 'gantt' && current !== 'model') view('gantt');
  const ids = []; S.sched.elAct.forEach((v, id) => { if (v.a === a) ids.push(id); });
  S.isolate = null; set4dDay(a.ef, true);
  $$('#gTab tbody tr').forEach((r) => r.classList.toggle('sel', r.dataset.k === key));
  if (ids.length) fitIds(ids);
  status(`${a.id} ${a.name}: ${fd(a.start)} → ${fd(a.finish)}, ${a.dur} days, ${money(a.cost)}${a.crit ? ', on the critical path' : ', float ' + a.tf + ' days'}.`);
}

/* ---------- 4D ---------- */
/* day n of the 4D view = the end of the n-th working day (day 0 = before work starts, on the start date) */
const dayDate = (n) => S.sched.cal.date(Math.max(0, Math.min(n, S.sched.T) - 1));
$('on4d').addEventListener('change', (e) => set4d(e.target.checked));
$('ghost').addEventListener('change', paint);
$('day4d').addEventListener('input', (e) => set4dDay(+e.target.value));
$('cutoff').addEventListener('change', (e) => setCutoff(e.target.value));
$('cutoff2').addEventListener('change', (e) => setCutoff(e.target.value));
$('toCutBtn').addEventListener('click', () => { if (!S.sched) return; set4dDay(S.sched.cal.dayOf(S.cutoff), true); S.cutMode = true; paint(); label4d(); if (current !== 'gantt') view('model'); });
let playT = 0;
$('vid4dBtn').addEventListener('click', () => { video4d(); });
$('playBtn').addEventListener('click', () => {
  if (playT) { cancelAnimationFrame(playT); playT = 0; $('playBtn').querySelector('span').textContent = 'Play'; return; }
  if (S.day >= S.sched.T) S.day = 0; $('playBtn').querySelector('span').textContent = 'Pause';
  const t0 = performance.now(), d0 = S.day, span = Math.max(8000, Math.min(20000, S.sched.T * 60));
  const stepF = (now) => { const d = Math.min(S.sched.T, d0 + (now - t0) / span * S.sched.T); set4dDay(Math.round(d)); if (d < S.sched.T) playT = requestAnimationFrame(stepF); else { playT = 0; $('playBtn').querySelector('span').textContent = 'Play'; } };
  playT = requestAnimationFrame(stepF);
});
/* ---------- the 4D as a video, in one step: the building rises with the schedule while the camera turns around it ----------
   recorded in this browser (MP4 where it can, WebM elsewhere) with the date, the work under way and the planned spend */
function video4d() {
  if (!S.sched || !renderer) { toast(T('Open a model first')); return Promise.resolve(null); }
  if (vid4d) { vid4d.cancel = true; return Promise.resolve(null); }
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) { toast(T('This browser cannot record video'), T('Try Chrome, Edge or Firefox on a computer')); return Promise.resolve(null); }
  if (playT) $('playBtn').click();
  const prevView = current; if (current !== 'model') view('model'); resize();   // the full-size 3D view, not the strip above the Gantt
  const sc = S.sched, src = renderer.domElement, W = src.width - (src.width % 2), H = src.height - (src.height % 2);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  // the 3D canvas is see-through: paint the page's own background under it, or every frame would show through the next
  const bg = [vp, app, document.body].map((x) => x && getComputedStyle(x).backgroundColor).find((c) => c && !/rgba\(.*,\s*0\)|transparent/.test(c)) || '#141318';
  const lum = (bg.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).reduce((s, x) => s + +x, 0), ink = !/^#/.test(bg) && lum > 380 ? '18,18,24' : '255,255,255';   // title and credit, readable on either theme
  const fit = (t, w) => { if (g.measureText(t).width <= w) return t; while (t && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  const types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const type = types.find((x) => MediaRecorder.isTypeSupported(x)) || '';
  const rec = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined), chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  // the camera: a slow half-turn around the whole model, a little higher at the end
  const prev = { pos: camera.position.clone(), tgt: controls.target.clone(), day: S.day, on: S.on4d, cut: S.cutMode, iso: S.isolate, sel: S.sel };
  S.isolate = null; S.sel = null; cam('iso');
  const c0 = controls.target.clone(), off = camera.position.clone().sub(c0), R0 = Math.hypot(off.x, off.z), y0 = off.y, a0 = Math.atan2(off.z, off.x);
  const pv = E.pvCurve(sc, null, 1), bac = pv.length ? pv[pv.length - 1][1] : 0, name = isSample() ? SAMPLE.name : S.models.length ? S.models[0].name.replace(/\.(rvt|ifc)$/i, '') : 'Project';
  const HOLD0 = 1.5, RISE = Math.max(12, Math.min(24, sc.T / 12)), HOLD1 = 3, TT = HOLD0 + RISE + HOLD1;
  const btn = $('vid4dBtn'), lbl = btn && btn.querySelector('span');
  if (btn) btn.classList.add('rec'); if (lbl) lbl.textContent = T('Stop');
  controls.enabled = false;
  const job = vid4d = { cancel: false }; const gridWas = grid && grid.visible; if (grid) grid.visible = false;   // the floor grid shimmers on video
  return new Promise((res) => {
    rec.onstop = () => {
      vid4d = null; controls.enabled = true; if (grid) grid.visible = gridWas; paint(); if (btn) btn.classList.remove('rec'); if (lbl) lbl.textContent = T('4D video');
      camera.position.copy(prev.pos); controls.target.copy(prev.tgt); controls.update(); S.isolate = prev.iso; S.sel = prev.sel; if (prevView !== current) view(prevView);
      if (job.cancel) { set4dDay(prev.day); toast(T('Video stopped')); return res(null); }
      const blob = new Blob(chunks, { type: (type || 'video/webm').split(';')[0] }), ext = /mp4/.test(blob.type) ? 'mp4' : 'webm', fname = baseName() + '-4d.' + ext;
      let file = null; try { file = new File([blob], fname, { type: blob.type }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /iP(hone|ad)|Android/i.test(navigator.userAgent)) navigator.share({ files: [file], title: name + ' · 4D' }).catch(() => save(blob, fname));
      else save(blob, fname);
      toast(T('4D video ready'), ext.toUpperCase() + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB · ' + T('made in this browser, nothing uploaded'));
      res(blob);
    };
    let t0 = null;
    const step = (now) => {
      if (t0 == null) t0 = now;
      const t = (now - t0) / 1000;
      if (job.cancel || t > TT) { rec.state !== 'inactive' && rec.stop(); return; }
      const u = Math.max(0, Math.min(1, (t - HOLD0) / RISE)), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      if (!job.rise && t >= HOLD0) { job.rise = true; paint(); }       // first the whole building, faint; then it rises from the ground
      const day = Math.round(e * sc.T); if (day !== S.day || !S.on4d) set4dDay(day);
      const a = a0 + (t / TT) * Math.PI * 0.55, R = R0 * (1.02 - 0.08 * (t / TT));
      camera.position.set(c0.x + Math.cos(a) * R, c0.y + y0 * (0.9 + 0.25 * (t / TT)), c0.z + Math.sin(a) * R); controls.target.copy(c0); camera.lookAt(c0);
      // frame: the 3D view, then the captions
      g.fillStyle = bg; g.fillRect(0, 0, W, H); g.drawImage(src, 0, 0, W, H);
      const k = Math.max(12, Math.round(H / 40)), pad = k * 1.2, bw = Math.min(W - pad * 2, k * 30);
      const spent = (pv[Math.min(pv.length - 1, day)] || [0, 0])[1], now4 = sc.acts.filter((x) => x.dur > 0 && x.es <= day && day < x.ef).sort((x, y) => (y.cost || 0) - (x.cost || 0)).slice(0, 2).map((x) => T(x.name));
      g.fillStyle = 'rgba(10,10,14,.74)'; g.beginPath(); (g.roundRect ? g.roundRect(pad, H - pad - k * 6.4, bw, k * 6.4, k * 0.6) : g.rect(pad, H - pad - k * 6.4, bw, k * 6.4)); g.fill();
      g.fillStyle = '#fff'; g.font = `600 ${k * 1.1}px Inter, system-ui, sans-serif`; g.fillText(fd(dayDate(day)), pad + k, H - pad - k * 4.7);
      g.fillStyle = 'rgba(255,255,255,.72)'; g.font = `400 ${Math.round(k * 0.8)}px Inter, system-ui, sans-serif`;
      g.textAlign = 'right'; g.fillText(T('day') + ' ' + day + ' / ' + sc.T, pad + bw - k, H - pad - k * 4.7); g.textAlign = 'left';
      g.fillText(fit(now4.length ? now4.join(' · ') : (day >= sc.T ? T('Finished') : ''), bw - k * 2), pad + k, H - pad - k * 3.3);
      const by = H - pad - k * 1.5, bx = pad + k, bl = bw - k * 2;
      g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(bx, by, bl, k * 0.4); g.fillStyle = '#9b84ff'; g.fillRect(bx, by, bl * (bac ? spent / bac : day / sc.T), k * 0.4);
      g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `500 ${Math.round(k * 0.72)}px Inter, system-ui, sans-serif`;
      g.fillText(T('Planned spend') + ' ' + money(spent) + ' ' + T('of') + ' ' + money(bac), bx, by - k * 0.35);
      g.font = `600 ${Math.round(k * 0.95)}px Inter, system-ui, sans-serif`; g.fillStyle = `rgb(${ink})`; g.fillText(name.slice(0, 48), pad, pad + k);
      g.font = `500 ${Math.round(k * 0.62)}px "JetBrains Mono", monospace`; g.fillStyle = `rgba(${ink},.7)`; g.textAlign = 'right'; g.fillText('zeromouseclicks.com · New BIM 5D', W - pad, H - pad); g.textAlign = 'left';
      requestAnimationFrame(step);
    };
    set4dDay(0); rec.start(500); requestAnimationFrame(step);
  });
}
function set4d(on) { S.on4d = on; $('on4d').checked = on; $('date4d').hidden = !on; if (!on) S.cutMode = false; label4d(); paint(); }
function set4dDay(d, keepCut) { if (!S.sched) return; S.day = d; if (!keepCut) S.cutMode = false; $('day4d').value = d; if (!S.on4d) set4d(true); else { label4d(); paint(); } moveDateLine(); }
function label4d() {
  if (!S.sched) return; const d = dayDate(S.day);
  $('day4dv').textContent = fd(d); $('d4date').textContent = (S.cutMode ? 'Cut-off · ' : '') + d.toLocaleDateString(lang() === 'es' ? 'es-CO' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · day ' + S.day + ' of ' + S.sched.T;
}
function setCutoff(v) { if (!E.parseDate(v)) return; S.cutoff = v; $('cutoff').value = $('cutoff2').value = v; saveProg(); fillKpis(); fillControl(); if (current === 'gantt') drawGantt(); if (current === 'dash') drawDash(); if (S.cutMode) { S.day = S.sched.cal.dayOf(v); paint(); label4d(); } }

/* ---------- site control (earned value) ---------- */
const evmNow = (filter) => E.evm(S.sched, S.prog, S.cutoff, filter);
/* the cut-off starts at today, inside the project's dates (a new project has nothing late before it starts) */
function defaultCutoff() {
  const d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const a = E.iso(S.sched.cal.date(0)), z = E.iso(S.sched.cal.date(S.sched.T));
  return today < a ? a : today > z ? z : today;
}
$('sampleProg').addEventListener('click', () => { if (S.sched.cal.dayOf(S.cutoff) < S.sched.T * 0.1) setCutoff(E.iso(S.sched.cal.date(Math.round(S.sched.T * 0.4)))); S.prog = E.sampleProgress(S.sched, S.cutoff); S.progSample = true; saveProg(); afterProg(); toast('Example progress filled in', 'Marked as an example everywhere', 'Type your own % complete and actual cost over it, or click Clear.'); });
$('clearProg').addEventListener('click', () => { S.prog = {}; S.progSample = false; saveProg(); afterProg(); });
$('saveCut').addEventListener('click', () => {
  const v = evmNow(); S.cuts = S.cuts.filter((c) => c.date !== S.cutoff); S.cuts.push({ date: S.cutoff, pv: v.pv, ev: v.ev, ac: v.ac, sample: S.progSample }); S.cuts.sort((a, b) => a.date.localeCompare(b.date));
  store.set('5d:cuts:' + S.key, S.cuts); toast('Cut-off saved', fd(S.cutoff) + ' · SPI ' + ratio(v.spi) + ' · CPI ' + ratio(v.cpi), 'It appears on the S-curve of the dashboard.');
});
function afterProg() { fillControl(); fillKpis(); if (current === 'gantt') drawGantt(); if (current === 'dash') drawDash(); paint(); }
function fillControl() {
  const sc = S.sched; if (!sc) return;
  const v = evmNow(); $('progBadge').hidden = !S.progSample;
  const cls = (x) => x == null ? '' : x >= 0.98 ? 'pos' : x < 0.95 ? 'neg' : '';
  $('cCards').innerHTML = `<div><span>Budget (BAC)</span><b>${moneyC(v.bac)}</b></div><div><span>Planned value (PV)</span><b>${moneyC(v.pv)}</b><em>${pct(v.pctPlan)}</em></div><div><span>Earned value (EV)</span><b>${moneyC(v.ev)}</b><em>${pct(v.pctReal)}</em></div><div><span>Actual cost (AC)</span><b>${moneyC(v.ac)}</b></div>` +
    `<div class="${cls(v.spi)}"><span>SPI · schedule</span><b>${ratio(v.spi)}</b><em>${v.forecastDays ? '≈ ' + v.forecastDays + ' days' : ''}</em></div><div class="${cls(v.cpi)}"><span>CPI · cost</span><b>${ratio(v.cpi)}</b></div><div><span>Forecast at completion</span><b>${moneyC(v.eac)}</b><em>${v.vac != null ? (v.vac >= 0 ? 'under by ' : 'over by ') + moneyC(Math.abs(v.vac)) : ''}</em></div>`;
  let n = 1; const rn = () => `<td class="rn">${++n}</td>`;
  let h = v.rows.map((r) => { const a = r.a, p = S.prog[a.key] || {};
    return `<tr>${rn()}<td>${a.wbs}</td><td class="w"><a href="#" class="lnk" data-act="${esc(a.key)}">${esc(a.name)}</a><small>${fd(a.start)} → ${fd(a.finish)}</small></td><td class="n">${money(r.bac)}</td><td class="n">${pct(r.pp)}</td>` +
      `<td class="n"><input class="cell" data-pk="${esc(a.key)}" data-f="pct" value="${p.pct != null ? p.pct : ''}" placeholder="0" title="% complete"></td><td class="n">${money(r.pv)}</td><td class="n">${money(r.ev)}</td>` +
      `<td class="n"><input class="cell" data-pk="${esc(a.key)}" data-f="ac" value="${p.ac != null ? fint(p.ac) : ''}" placeholder="${r.pr ? 'type it' : '0'}" title="Actual cost"></td><td class="n ${cls(r.spi)}">${ratio(r.spi)}</td><td class="n ${cls(r.cpi)}">${ratio(r.cpi)}</td>` +
      `<td>${r.late ? `<span class="neg">behind ${pct(r.pp - r.pr)}</span>` : r.pr >= 1 ? '<span class="pos">done</span>' : r.pr > 0 ? 'on track' : r.pp > 0 ? '' : '<span class="dim">not started</span>'}</td></tr>`; }).join('');
  h += `<tr class="tot">${rn()}<td></td><td>TOTAL at ${fd(S.cutoff)}</td><td class="n">${money(v.bac)}</td><td class="n">${pct(v.pctPlan)}</td><td class="n">${pct(v.pctReal)}</td><td class="n">${money(v.pv)}</td><td class="n">${money(v.ev)}</td><td class="n">${money(v.ac)}</td><td class="n">${ratio(v.spi)}</td><td class="n">${ratio(v.cpi)}</td><td>${v.missingAc ? `<span class="neg">${v.missingAc} without actual cost</span>` : ''}</td></tr>`;
  $('cSheet').innerHTML = sheet(L(11), [['WBS'], ['Activity'], ['BAC', 1], ['% plan', 1], ['% real', 1], ['PV', 1], ['EV', 1], ['AC', 1], ['SPI', 1], ['CPI', 1], ['Status']], h);
  $$('#cSheet [data-pk]').forEach((inp) => inp.addEventListener('change', () => {
    const k = inp.dataset.pk, p = S.prog[k] = S.prog[k] || {}, val = inp.value.trim().replace(/[,%$ ]/g, '');
    if (val === '') delete p[inp.dataset.f]; else p[inp.dataset.f] = inp.dataset.f === 'pct' ? Math.max(0, Math.min(100, +val)) : Math.max(0, +val);
    S.progSample = false; saveProg(); afterProg();
  }));
}

/* ---------- owner's dashboard ---------- */
$('fCh').addEventListener('change', drawDash); $('fZone').addEventListener('change', drawDash);
function fillFilters() {
  const b = S.budget, c = $('fCh').value, z = $('fZone').value;
  $('fCh').innerHTML = '<option value="">All</option>' + b.chapters.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
  $('fZone').innerHTML = '<option value="">All</option>' + b.zones.map((x) => `<option value="${x.i}">${esc(x.name)}</option>`).join('');
  $('fCh').value = c; $('fZone').value = z;
}
function drawDash() {
  const sc = S.sched; if (!sc) return;
  const fc = $('fCh').value, fz = $('fZone').value;
  const filter = (fc || fz) ? (a) => (!fc || a.ch === fc) && (!fz || String(a.z) === fz) : null;
  const v = evmNow(filter), cls = (x) => x == null ? '' : x >= 0.98 ? 'pos' : x < 0.95 ? 'neg' : '';
  $('dInfo').textContent = 'cut-off ' + fd(S.cutoff) + (S.progSample ? ' · example progress' : '') + (fc || fz ? ' · filtered' : '');
  const openR = S.rfis.filter((r) => r.status !== 'closed');
  const fin = v.forecastDays ? sc.cal.date(Math.max(0, v.forecastDays - 1)) : null;
  let h = `<div class="card kpi"><h3>Budget</h3><b>${moneyC(v.bac)}</b><span>${filter ? 'of ' + moneyC(S.budget.total) + ' total' : 'direct, without indirects'}</span></div>` +
    `<div class="card kpi"><h3>Planned</h3><b>${pct(v.pctPlan)}</b><span>at the cut-off</span></div><div class="card kpi"><h3>Complete</h3><b>${pct(v.pctReal)}</b><span>earned value</span></div>` +
    `<div class="card kpi"><h3>SPI</h3><b class="${cls(v.spi)}">${ratio(v.spi)}</b><span>${v.spi == null ? 'no progress yet' : v.spi >= 0.995 ? 'on or ahead of schedule' : v.spi >= 0.97 ? 'slightly behind schedule' : 'behind schedule'}</span></div>` +
    `<div class="card kpi"><h3>CPI</h3><b class="${cls(v.cpi)}">${ratio(v.cpi)}</b><span>${v.cpi == null ? 'no actual cost yet' : v.cpi >= 0.995 ? 'on or under budget' : v.cpi >= 0.97 ? 'slightly over budget' : 'over budget'}</span></div>` +
    `<div class="card kpi"><h3>Finish</h3><b>${fd(fin || sc.finish).replace(/, \d{4}$/, '')}</b><span>${fin ? 'forecast · planned ' + fd(sc.finish) : 'planned'}</span></div>`;
  // S-curve
  const pts = E.pvCurve(sc, filter), maxV = Math.max(v.bac, v.ac || 0, 1), Wd = 640, Hd = 230, px = (t) => 40 + t / sc.T * (Wd - 60), py = (y) => Hd - 26 - y / maxV * (Hd - 46);
  const cuts = filter ? [] : S.cuts.filter((c) => c.date < S.cutoff);
  const evPts = [[0, 0, 0]].concat(cuts.map((c) => [sc.cal.dayOf(c.date), c.ev, c.ac]), [[v.t, v.ev, v.ac]]);
  let svg = `<svg viewBox="0 0 ${Wd} ${Hd}" width="100%">`;
  for (let k = 0; k <= 4; k++) { const y = py(maxV * k / 4); svg += `<line x1="40" x2="${Wd - 20}" y1="${y}" y2="${y}" stroke="#1d1d1b"/><text x="36" y="${y + 3}" text-anchor="end">${moneyC(maxV * k / 4)}</text>`; }
  for (let k = 0; k <= 4; k++) { const t = Math.round(sc.T * k / 4); svg += `<text x="${px(t)}" y="${Hd - 8}" text-anchor="middle">${fd(sc.cal.date(Math.max(0, t - 1))).replace(/, \d{4}$/, '')}</text>`; }
  svg += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + px(p[0]).toFixed(1) + ' ' + py(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="#7d68c9" stroke-width="2"/>`;
  svg += `<path d="${evPts.map((p, i) => (i ? 'L' : 'M') + px(p[0]).toFixed(1) + ' ' + py(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="#3fe0a0" stroke-width="2.4"/>`;
  svg += `<path d="${evPts.map((p, i) => (i ? 'L' : 'M') + px(p[0]).toFixed(1) + ' ' + py(p[2] || 0).toFixed(1)).join(' ')}" fill="none" stroke="#ffb454" stroke-width="1.8" stroke-dasharray="5 3"/>`;
  svg += `<line x1="${px(v.t)}" x2="${px(v.t)}" y1="10" y2="${Hd - 26}" stroke="#ffc84a" stroke-dasharray="4 3"/><circle cx="${px(v.t)}" cy="${py(v.ev)}" r="4" fill="#3fe0a0"/></svg>`;
  h += `<div class="card wide"><h3>S-curve · cost over time</h3>${svg}<div class="dleg"><span><i style="background:#7d68c9"></i>Planned value</span><span><i style="background:#3fe0a0"></i>Earned value</span><span><i style="background:#ffb454"></i>Actual cost</span><span><i style="background:#ffc84a"></i>Cut-off</span></div></div>`;
  const late = v.rows.filter((r) => r.late).sort((a, b) => b.lateBy - a.lateBy).slice(0, 8);
  h += `<div class="card side4"><h3>Late activities <em>${late.length}</em></h3><div class="lst">${late.length ? late.map((r) => `<div><span><a href="#" class="lnk" data-act="${esc(r.a.key)}">${esc(r.a.name)}</a></span><em class="neg">−${pct(r.pp - r.pr)}</em><em>${moneyC(r.lateBy)}</em></div>`).join('') : '<div><span class="dim">Nothing behind plan.</span></div>'}</div></div>`;
  const bars = (groups) => `<div class="hb">${groups.map((g) => `<span class="t" title="${esc(g.name)}">${esc(g.name)}</span><span class="tr"><span class="pl" style="width:${(g.pp * 100).toFixed(1)}%"></span><span class="re" style="width:${(g.pr * 100).toFixed(1)}%"></span></span><span class="v">${pct(g.pr)} / ${pct(g.pp)}</span>`).join('')}</div>`;
  const agg = (keyf, namef) => { const m = new Map(); v.rows.forEach((r) => { const k = keyf(r.a); const g = m.get(k) || { k, name: namef(k), bac: 0, pv: 0, ev: 0 }; g.bac += r.bac; g.pv += r.pv; g.ev += r.ev; m.set(k, g); }); return Array.from(m.values()).map((g) => Object.assign(g, { pp: g.bac ? g.pv / g.bac : 0, pr: g.bac ? g.ev / g.bac : 0 })); };
  const byCh = agg((a) => a.ch, (k) => E.CH[k] ? E.CH[k].name : k).sort((a, b) => E.CH[a.k].no - E.CH[b.k].no);
  const byZ = agg((a) => a.z == null ? -1 : a.z, (k) => k < 0 ? 'Site and foundations' : k === S.budget.site ? 'Site' : S.budget.zones[k].name).sort((a, b) => a.k - b.k);
  h += `<div class="card half"><h3>Progress by chapter · real / plan</h3>${bars(byCh)}</div><div class="card half"><h3>Progress by floor · real / plan</h3>${bars(byZ)}</div>`;
  h += `<div class="card half"><h3>Open RFIs <em>${openR.length}</em></h3><div class="lst">${openR.length ? openR.slice(0, 8).map((r) => `<div><span>${esc(r.no + ' · ' + r.title)}</span><em class="${r.due && r.due < S.cutoff ? 'neg' : ''}">${r.due ? 'due ' + fd(r.due) : ''}</em></div>`).join('') : '<div><span class="dim">No open RFIs. Raise one from any element in 3D.</span></div>'}</div></div>`;
  const top = S.budget.chapters.slice().sort((a, b) => b.total - a.total);
  h += `<div class="card half"><h3>Where the money goes</h3><div class="hb">${top.map((c) => `<span class="t">${esc(c.name)}</span><span class="tr"><span class="re" style="width:${(c.total / S.budget.direct * 100).toFixed(1)}%;background:${CHCOL[c.id]}"></span></span><span class="v">${moneyC(c.total)} · ${pct(c.total / S.budget.direct)}</span>`).join('')}</div></div>`;
  if (S.progSample) h += `<p class="fine full">The progress shown is an <b>example</b> so you can see how the dashboard works. Type your own in <a href="#" data-goto="control">Control</a>.</p>`;
  else if (!v.ev) h += `<p class="fine full">No progress yet. Type the % complete and actual cost of each activity in <a href="#" data-goto="control">Control</a>, or fill an example there.</p>`;
  $('dash').innerHTML = h;
}

/* ---------- price base ---------- */
let pTab = 'items';
$$('#pTabs button').forEach((b) => b.addEventListener('click', () => { pTab = b.dataset.pt; fillBase(); }));
$('regionSel').addEventListener('change', (e) => {
  const start = S.settings.start; S.settings = Object.assign(E.defaultSettings(e.target.value), { start }); saveSettings();
  if (S.loaded) recompute(); else fillBase();
  status('Price base: ' + R().name + '.');
});
$('resetBase').addEventListener('click', () => { if (!confirm('Forget your prices for ' + R().name + ' and go back to the sample?')) return; store.set(ovKey(), {}); recompute(); toast('Back to the sample prices', R().name, ''); });
function fillBase(focusKey) {
  $$('#pTabs button').forEach((x) => x.classList.toggle('on', x.dataset.pt === pTab));
  const r = R(), ov = loadOV();
  $('baseInfo').textContent = (Object.keys(ov.asm).length || Object.keys(ov.items).length || Object.keys(ov.map).length ? 'your base · ' : 'sample · ') + r.name;
  if (!S.loaded && pTab === 'items') pTab = 'asm';
  let n = 1; const rn = () => `<td class="rn">${++n}</td>`;
  const inp = (attr, v, d) => `<input class="cell" ${attr} value="${v == null || v === '' ? '' : (+v).toFixed(d)}">`;
  if (pTab === 'items') {
    const its = S.budget.items.filter((i) => !i.derived).sort((a, b) => a.ch.localeCompare(b.ch) || b.total - a.total);
    const h = its.map((i) => { const f = uF(i.unit);
      return `<tr${i.key === focusKey ? ' class="sum" id="pFocus"' : ''}>${rn()}<td class="w">${esc(i.key)}<small>${esc(i.cls)} · ${fint(i.n)} elements</small></td><td><select class="cell" data-pm="${esc(i.type)}">${assemblyOptions(i.skip ? i.code : i.code)}</select></td><td>${uL(i.unit)}</td><td class="n">${i.skip ? '' : qtyCell(i)}</td>` +
        (i.skip ? '<td colspan="6" class="dim">not priced</td>' :
          `<td class="n">${inp(`data-pk="${esc(i.key)}" data-f="price"`, pD(i.price, i.unit), 2)}</td><td class="n">${inp(`data-pk="${esc(i.key)}" data-f="mat"`, i.mat * 100, 0)}</td><td class="n">${inp(`data-pk="${esc(i.key)}" data-f="lab"`, i.lab * 100, 0)}</td><td class="n">${inp(`data-pk="${esc(i.key)}" data-f="eq"`, i.eq * 100, 0)}</td>` +
          `<td class="n">${inp(`data-pk="${esc(i.key)}" data-f="out"`, i.out * f, i.out * f < 10 ? 2 : 0)}</td><td class="n">${inp(`data-pk="${esc(i.key)}" data-f="crew"`, i.crew, 0)}</td>`) + `<td>${srcTag(i)}</td></tr>`; }).join('');
    $('pSheet').innerHTML = sheet(L(11), [['Model type'], ['Assembly'], ['Unit'], ['Quantity', 1], ['Unit price', 1], ['Mat. %', 1], ['Lab. %', 1], ['Eq. %', 1], ['Output / crew-day', 1], ['Crew', 1], ['Source']], h);
    $$('#pSheet [data-pm]').forEach((s) => s.addEventListener('change', () => editOV((ov2) => { ov2.map[s.dataset.pm] = s.value; })));
    $$('#pSheet [data-qi]').forEach((inp) => inp.addEventListener('change', () => setItemQty(inp.dataset.qi, inp.value)));
    $$('#pSheet input[data-pk]').forEach((x) => x.addEventListener('change', () => {
      const it = S.itemBy.get(x.dataset.pk), f = uF(it.unit), k = x.dataset.f;
      if (k === 'price') return setItemPrice(it.key, x.value);
      if (blank(x.value)) return dropOwn(it.key, k);
      const v = numIn(x.value); if (!(v >= 0)) return;
      editOV((o) => { const own = o.items[it.key] = o.items[it.key] || {}; own[k] = k === 'out' ? v / f : k === 'crew' ? v : v / 100; });
    }));
    const fo = $('pFocus'); if (fo) fo.scrollIntoView({ block: 'center' });
  } else if (pTab === 'asm') {
    const h = E.CHAPTERS.map((c) => `<tr class="ch">${rn()}<td colspan="11">${esc(c.name)}</td></tr>` + Object.values(S.base ? S.base.asm : makeBase().asm).filter((a) => a.ch === c.id).map((a) => { const f = uF(a.unit);
      return `<tr>${rn()}<td>${a.code}</td><td class="w">${esc(a.name)}</td><td>${uL(a.unit)}</td><td>${a.measure}</td>` +
        `<td class="n">${Array.isArray(a.price) ? `<span class="dim" title="Base price plus a price per mm of diameter">${moneyP(pD(a.price[0], a.unit))} + ${moneyP(pD(a.price[1], a.unit))}×DN</span>` : inp(`data-ak="${a.code}" data-f="price"`, pD(a.price, a.unit), 2)}</td>` +
        `<td class="n">${inp(`data-ak="${a.code}" data-f="mat"`, a.mat * 100, 0)}</td><td class="n">${inp(`data-ak="${a.code}" data-f="lab"`, a.lab * 100, 0)}</td><td class="n">${inp(`data-ak="${a.code}" data-f="eq"`, a.eq * 100, 0)}</td>` +
        `<td class="n">${inp(`data-ak="${a.code}" data-f="out"`, a.out * f, a.out * f < 10 ? 2 : 0)}</td><td class="n">${inp(`data-ak="${a.code}" data-f="crew"`, a.crew, 0)}</td><td>${a.src === 'user' ? '<span class="tag y">yours</span>' : a.allowance ? '<span class="tag c">allowance</span>' : '<span class="tag s">sample</span>'}</td></tr>`; }).join('')).join('');
    $('pSheet').innerHTML = sheet(L(11), [['Code'], ['Assembly'], ['Unit'], ['Measured as'], ['Unit price', 1], ['Mat. %', 1], ['Lab. %', 1], ['Eq. %', 1], ['Output / crew-day', 1], ['Crew', 1], ['Source']], h);
    $$('#pSheet input[data-ak]').forEach((x) => x.addEventListener('change', () => {
      const code = x.dataset.ak, a = (S.base || makeBase()).asm[code], f = uF(a.unit), v = +x.value, k = x.dataset.f; if (!(v >= 0)) return;
      const val = k === 'price' ? v * f : k === 'out' ? v / f : k === 'crew' ? v : v / 100;
      const ov2 = loadOV(); ov2.asm[code] = Object.assign(ov2.asm[code] || {}, { [k]: +val.toFixed(4) }); store.set(ovKey(), ov2);
      if (S.loaded) recompute(); else fillBase();
    }));
  } else {
    const s = S.settings;
    $('pSheet').innerHTML = `<div class="setform">
      <h3>Project</h3>
      <label>Start date<input type="date" data-s="start" value="${esc(s.start)}"></label>
      <label>Working days per week<select data-s="daysPerWeek">${[5, 6, 7].map((d) => `<option${+s.daysPerWeek === d ? ' selected' : ''}>${d}</option>`).join('')}</select></label>
      <label>Units<select data-s="units"><option value="metric"${s.units === 'metric' ? ' selected' : ''}>Metric (m, m², m³, kg)</option><option value="imperial"${s.units === 'imperial' ? ' selected' : ''}>US (LF, SF, CY, lb)</option></select></label>
      <label>Location factor (× every unit price)<input type="number" step="0.01" min="0.3" max="3" data-s="locationFactor" value="${s.locationFactor}"></label>
      <h3>Indirect costs</h3>
      <label>General conditions, % of direct cost<input type="number" step="0.5" data-s="gc" value="${s.gc}"></label>
      <label>${esc(R().ohpLabel)}, %<input type="number" step="0.5" data-s="ohp" value="${s.ohp}"></label>
      <label>Contingency, %<input type="number" step="0.5" data-s="contingency" value="${s.contingency}"></label>
      <label>Allowances for systems not in the model<select data-s="allowances"><option value="1"${s.allowances ? ' selected' : ''}>Include (HVAC, electrical, plumbing, fire protection)</option><option value="0"${!s.allowances ? ' selected' : ''}>Leave out</option></select></label>
      <h3>Schedule</h3>
      <label>Overlap of trades inside an activity, %<input type="number" step="5" min="0" max="100" data-s="overlap" value="${s.overlap}"></label>
      ${E.CHAPTERS.map((c) => `<label>Crews working at once · ${esc(c.name)}<input type="number" min="1" max="20" data-crew="${c.id}" value="${s.crews[c.id]}"></label>`).join('')}
    </div>`;
    $$('#pSheet [data-s]').forEach((x) => x.addEventListener('change', () => { const k = x.dataset.s; let v = x.value; if (['daysPerWeek', 'locationFactor', 'gc', 'ohp', 'contingency', 'overlap'].includes(k)) v = +v; if (k === 'allowances') v = v === '1'; S.settings[k] = v; saveSettings(); recompute(); if (!S.loaded) fillBase(); }));
    $$('#pSheet [data-crew]').forEach((x) => x.addEventListener('change', () => { S.settings.crews[x.dataset.crew] = Math.max(1, +x.value || 1); saveSettings(); recompute(); }));
  }
}

/* ---------- RFIs ---------- */
let rfiEl = null;
$('rfiAdd').addEventListener('click', () => {
  const t = $('rfiTitle').value.trim(); if (!t) { $('rfiTitle').focus(); return; }
  const e = S.byId.get(rfiEl), x = e && S.sched && S.sched.elAct.get(e.id);
  const nos = S.rfis.map((r) => +String(r.no).replace(/\D/g, '') || 0);
  S.rfis.push({ no: 'RFI-' + String(Math.max(0, ...nos) + 1).padStart(3, '0'), title: t, q: $('rfiQ').value.trim(), to: $('rfiTo').value.trim(), el: e ? e.id : null, guid: e ? e.guid : '', elName: e ? (e.type || e.name) + ' · ' + (e.level || '') : '', act: x ? x.a.name : '', due: $('rfiDue').value, status: 'open', answer: '', created: E.iso(new Date()) });
  saveRfis(); $('rfiTitle').value = ''; $('rfiQ').value = ''; rfiEl = null; $('rfiEl').textContent = 'No element linked · select one in 3D to link it'; fillRfis(); if (S.loaded) { fillKpis(); }
});
function fillRfis() {
  if (!S.rfis.length) { $('rfiTable').innerHTML = '<p class="none">No RFIs yet.</p>'; return; }
  $('rfiTable').innerHTML = `<table><thead><tr><th>No.</th><th>Subject</th><th>Element and activity</th><th>Needed by</th><th>Status</th><th>Answer</th><th>Send by your email</th><th></th></tr></thead><tbody>` +
    S.rfis.map((r, i) => `<tr data-i="${i}"><td>${esc(r.no)}</td><td class="w">${esc(r.title)}${r.q ? `<br><span class="dim">${esc(r.q)}</span>` : ''}${r.to ? `<br><span class="dim mono">→ ${esc(r.to)}</span>` : ''}</td><td class="w">${esc(r.elName)}${r.act ? `<br><span class="dim">${esc(r.act)}</span>` : ''}</td><td class="${r.status !== 'closed' && r.due && r.due < E.iso(new Date()) ? 'neg' : ''}">${r.due ? fd(r.due) : ''}</td>` +
      `<td><button type="button" class="lnk st-${r.status}" data-rs="${i}" title="Mark as answered or open">${r.status === 'closed' ? 'answered' : 'open'}</button></td>` +
      `<td><input class="rfians" data-ra="${i}" value="${esc(r.answer || '')}" placeholder="Type the answer when it comes"></td>` +
      `<td><div class="rfiact"><button type="button" class="zs-btn sm" data-rm="${i}" title="Save this RFI as a PDF, with a picture of the element, to attach to an email">PDF</button><button type="button" class="zs-btn ghost sm" data-rp="${i}" title="Copy the RFI as text, to paste into an email">Copy text</button></div></td>` +
      `<td><button type="button" class="lnk" data-rd="${i}" title="Delete">×</button></td></tr>`).join('') + '</tbody></table>';
  $$('#rfiTable [data-rs]').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); const r = S.rfis[+b.dataset.rs]; r.status = r.status === 'closed' ? 'open' : 'closed'; saveRfis(); fillRfis(); }));
  $$('#rfiTable [data-rd]').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); S.rfis.splice(+b.dataset.rd, 1); saveRfis(); fillRfis(); }));
  $$('#rfiTable [data-ra]').forEach((x) => { x.addEventListener('click', (ev) => ev.stopPropagation()); x.addEventListener('change', () => { const r = S.rfis[+x.dataset.ra]; r.answer = x.value.trim(); if (r.answer && r.status !== 'closed') r.status = 'closed'; saveRfis(); fillRfis(); }); });
  $$('#rfiTable [data-rm]').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); rfiPdf(S.rfis[+b.dataset.rm]); }));
  $$('#rfiTable [data-rp]').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); rfiCopy(S.rfis[+b.dataset.rp]); }));
  $$('#rfiTable tbody tr').forEach((tr) => tr.addEventListener('click', () => { const r = S.rfis[+tr.dataset.i]; if (r.el != null && S.byId.has(r.el)) { view('model'); select(r.el); fitIds([r.el]); } }));
}
/* an RFI leaves the app as a PDF (with a picture of the element) that the person attaches to their own email,
   or as text they copy into it. A web page cannot send email by itself without a server. */
function rfiText(r) {
  const es = lang() === 'es', e = r.el != null ? S.byId.get(r.el) : null;
  const L = (a, b) => (es ? b : a);
  const project = projName();
  return [
    L('Request for information', 'Solicitud de información') + ' ' + r.no + (project ? ' · ' + project : ''), '',
    L('Subject: ', 'Asunto: ') + r.title,
    r.q ? L('Question: ', 'Pregunta: ') + r.q : '',
    r.due ? L('Answer needed by: ', 'Respuesta requerida para: ') + fd(r.due) : '', '',
    r.elName ? L('Element: ', 'Elemento: ') + r.elName : '',
    e && e.cls ? L('Class: ', 'Clase: ') + e.cls : '',
    r.guid || (e && e.guid) ? (e && S.models[e.model] && S.models[e.model].kind === 'Revit' ? 'Revit id: ' : 'GlobalId: ') + (r.guid || e.guid) : '',
    r.act ? L('Activity in the schedule: ', 'Actividad en la programación: ') + r.act : '',
  ].filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== '')).join('\n').trim();
}
function rfiCopy(r) {
  const t = rfiText(r);
  const done = () => toast(T('RFI text copied'), r.no, T('Paste it into a new email, and attach the RFI PDF.'));
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => { prompt('', t); });
  else { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); done(); }
}
/* the element seen in 3D, as a JPEG on a dark background */
function elementJpeg(id) {
  return new Promise((res) => {
    if (id == null || !S.byId.has(id) || !renderer) return res(null);
    const prevIso = S.isolate, prevSel = S.sel, prevView = current, pos = camera.position.clone(), tgt = controls.target.clone();
    if (current !== 'model' && current !== 'gantt') view('model');
    const xr = $('xray'), prevX = xr.checked; xr.checked = true; S.sel = id; paint();
    /* x-ray and the element with some of the building around it, so the designer can tell where it is */
    const bx = new THREE.Box3(); (S.meshes.get(id) || []).forEach((m) => bx.expandByObject(m));
    if (!bx.isEmpty()) { const sz = bx.getSize(new THREE.Vector3()); bx.expandByScalar(Math.max(sz.x, sz.y, sz.z) * 0.35 + 0.3); cam('iso', bx); }
    setTimeout(() => requestAnimationFrame(() => {
      const src = renderer.domElement, k = Math.min(1, 1400 / src.width), c = document.createElement('canvas');
      c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#121214'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
      c.toBlob((b) => { S.isolate = prevIso; S.sel = prevSel; xr.checked = prevX; camera.position.copy(pos); controls.target.copy(tgt); controls.update(); paint(); if (prevView !== current) view(prevView); if (!b) return res(null); b.arrayBuffer().then((buf) => res({ jpeg: new Uint8Array(buf), w: c.width, h: c.height })); }, 'image/jpeg', 0.88);
    }), 800);
  });
}
async function rfiPdf(r) {
  const es = lang() === 'es', L = (a, b) => (es ? b : a), e = r.el != null ? S.byId.get(r.el) : null;
  const project = projName();
  status(T('Making the RFI PDF…'));
  const pic = await elementJpeg(r.el);
  const d = makePdf();
  d.text(L('REQUEST FOR INFORMATION', 'SOLICITUD DE INFORMACIÓN'), { size: 9, bold: true, color: [0.42, 0.33, 0.75], gap: 2 });
  d.text(r.no + ' · ' + r.title, { size: 17, bold: true, gap: 6 });
  d.pair(L('Project', 'Proyecto'), project).pair(L('Raised', 'Creada'), fd(r.created)).pair(L('Answer needed by', 'Respuesta requerida para'), r.due ? fd(r.due) : '').pair(L('To', 'Para'), r.to || '')
    .pair(L('Status', 'Estado'), r.status === 'closed' ? L('answered', 'respondida') : L('open', 'abierta'));
  d.rule();
  d.text(L('Question', 'Pregunta'), { size: 11.5, bold: true, gap: 2 }).text(r.q || r.title, { gap: 8 });
  if (e || r.elName) {
    d.text(L('Element', 'Elemento'), { size: 11.5, bold: true, gap: 2 });
    d.pair(L('Type and level', 'Tipo y nivel'), r.elName).pair(L('Class', 'Clase'), e && e.cls).pair(e && S.models[e.model] && S.models[e.model].kind === 'Revit' ? 'Revit id' : 'GlobalId', r.guid || (e && e.guid)).pair(L('Activity', 'Actividad'), r.act).space(6);
  }
  if (pic) d.image(pic.jpeg, pic.w, pic.h, 300);
  d.rule();
  if (r.answer) d.text(L('Answer', 'Respuesta'), { size: 11.5, bold: true, gap: 2 }).text(r.answer);
  else d.box(110, L('Answer (to be filled in by the designer)', 'Respuesta (la diligencia el diseñador)'));
  d.footer(L('Made with New BIM 5D · zeromouseclicks.com · free, in the browser', 'Hecho con New BIM 5D · zeromouseclicks.com · gratis, en el navegador'));
  const name = baseName() + '-' + r.no.toLowerCase() + '.pdf';
  save(d.blob(), name);
  toast(T('RFI PDF saved to your downloads'), name, T('Attach it to an email from your own mail service. Copy text gives you the message to paste.'));
  status(T('RFI PDF saved: ') + name);
}

/* ---------- Excel template: download and upload ---------- */
const SET_ROWS = [['Region', 'region'], ['Currency', 'currency'], ['Units (metric or imperial)', 'units'], ['Start date (YYYY-MM-DD)', 'start'], ['Working days per week', 'daysPerWeek'], ['Location factor', 'locationFactor'],
  ['General conditions %', 'gc'], ['Overhead and profit / AIU %', 'ohp'], ['Contingency %', 'contingency'], ['Allowances for systems not modelled (yes/no)', 'allowances'], ['Overlap of trades inside an activity %', 'overlap']];
function downloadTemplate() {
  const s = S.settings, r = R(), lf = +s.locationFactor || 1, base = S.base || makeBase();
  const readme = [['New BIM 5D · price and duration base'], [''], ['How to use this file'], ['1. Change the prices, splits, outputs and crews you know. Leave the rest: the sample values stay.'], ['2. Save it as .xlsx and click Upload base in New BIM 5D (or drop it on the window).'],
    ['3. Your base is kept in this browser and used for every model you open with the same region.'], [''], ['Sheets'], ['Settings: project data (start date, working days, indirect costs, crews per chapter).'],
    ['This model: one row per type of the model open now, with its measured quantity. A unit price here applies to that type only. Change the Assembly code to price a type as something else.'],
    ['Assemblies: the generic prices that apply to any model. Pipe prices depend on the diameter (base + per mm × DN).'], ['Progress: % complete and actual cost of each activity at the cut-off date, for the earned value.'], [''],
    ['Units'], ['Write prices per unit in the Unit column: m, m2, m3, kg, ea, or US units LF, SF, CY, lb. The app converts them.'], ['Output per crew-day = how many units one crew installs in an 8-hour day. Duration = quantity / output / crews.'], [''],
    ['Sample values'], [r.basis], ['They are typical values for a first order of magnitude, not a quote. Replace them with your own prices for a real estimate.']];
  const settings = [['Setting', 'Value']].concat(SET_ROWS.map(([l, k]) => [l, k === 'allowances' ? (s[k] ? 'yes' : 'no') : s[k]]), E.CHAPTERS.map((c) => ['Crews · ' + c.name + ' [' + c.id + ']', s.crews[c.id]]));
  const items = [['Key (do not change)', 'Model type', 'IFC class', 'Elements', 'Assembly code', 'Description', 'Unit', 'Quantity', 'Unit price', 'Materials %', 'Labour %', 'Equipment %', 'Output per crew-day', 'Crew size', 'Source']];
  if (S.budget) S.budget.items.filter((i) => !i.derived).sort((a, b) => a.ch.localeCompare(b.ch) || b.total - a.total).forEach((i) => { const f = uF(i.unit);
    items.push([i.key, i.type, i.cls, i.n, i.code, i.name, uL(i.unit), +(qD(i.qty, i.unit)).toFixed(3), i.skip ? '' : +(pD(i.price / lf, i.unit)).toFixed(4), i.skip ? '' : Math.round(i.mat * 100), i.skip ? '' : Math.round(i.lab * 100), i.skip ? '' : Math.round(i.eq * 100), i.skip ? '' : +(i.out * f).toFixed(3), i.skip ? '' : i.crew, i.skip ? i.skip : (i.src === 'model' ? 'yours' : 'sample')]); });
  const asm = [['Code', 'Chapter', 'Description', 'Unit', 'Measured as', 'Unit price', 'Materials %', 'Labour %', 'Equipment %', 'Output per crew-day', 'Crew size', 'Source']];
  Object.values(base.asm).filter((a) => a.ch).forEach((a) => { const f = uF(a.unit); asm.push([a.code, a.ch, a.name, uL(a.unit), a.measure, Array.isArray(a.price) ? pD(a.price[0], a.unit).toFixed(2) + ' + ' + pD(a.price[1], a.unit).toFixed(3) + '×DN' : +pD(a.price, a.unit).toFixed(4), Math.round(a.mat * 100), Math.round(a.lab * 100), Math.round(a.eq * 100), +(a.out * f).toFixed(3), a.crew, a.src === 'user' ? 'yours' : 'sample']); });
  const prog = [['Cut-off date', S.cutoff || ''], ['Key (do not change)', 'WBS', 'Activity', 'Start', 'Finish', 'Budget', '% planned', '% complete', 'Actual cost', 'Duration (working days)']];
  if (S.sched) { const v = evmNow(); v.rows.forEach((x) => { const p = S.prog[x.a.key] || {}; prog.push([x.a.key, x.a.wbs, x.a.name, E.iso(x.a.start), E.iso(x.a.finish), Math.round(x.bac), Math.round(x.pp * 100), p.pct != null ? p.pct : '', p.ac != null ? Math.round(p.ac) : '', x.a.dur]); }); }
  const name = (S.loaded ? baseName() + '-' : '') + 'price-base-' + s.region.toLowerCase() + '.xlsx';
  save(new Blob([writeWorkbook([
    { name: 'Read me', rows: readme, title: true, head: 0, widths: [120] },
    { name: 'Settings', rows: settings, widths: [52, 24], freeze: 1 },
    { name: 'This model', rows: items, widths: [44, 36, 22, 9, 12, 52, 7, 12, 12, 11, 9, 11, 16, 9, 9], fmt: { 7: 'qty', 8: 'money', 12: 'qty' }, freeze: 1 },
    { name: 'Assemblies', rows: asm, widths: [10, 8, 60, 7, 11, 14, 11, 9, 11, 16, 9, 9], fmt: { 5: 'money', 9: 'qty' }, freeze: 1 },
    { name: 'Progress', rows: prog, head: 2, widths: [16, 7, 48, 12, 12, 14, 11, 12, 14], fmt: { 5: 'money', 8: 'money' }, freeze: 2 },
  ])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
  toast('Template saved to your downloads', name, 'Edit it in Excel, then click <b>Upload base</b>. ' + WHERE);
}
async function uploadBase(f) {
  try {
    const wb = await readWorkbook(await f.arrayBuffer());
    const sh = (n) => { const k = Object.keys(wb).find((x) => x.toLowerCase().trim() === n.toLowerCase()); return k ? wb[k] : null; };
    const num = (v) => { if (v === '' || v == null) return null; const x = typeof v === 'number' ? v : +String(v).replace(/[^\d.\-]/g, ''); return isFinite(x) ? x : null; };
    const ov = loadOV(), base = S.base || makeBase(); let nS = 0, nI = 0, nA = 0, nM = 0, nP = 0;
    const st = sh('Settings');
    if (st) {
      st.forEach((r) => {
        const l = String(r[0] || ''), v = r[1]; if (v === '' || v == null) return;
        const m = /\[(\w+)\]$/.exec(l); if (m && E.CH[m[1]]) { S.settings.crews[m[1]] = Math.max(1, num(v) || 1); nS++; return; }
        const row = SET_ROWS.find((x) => x[0].toLowerCase() === l.toLowerCase()); if (!row) return; const k = row[1];
        if (k === 'region') { const rg = String(v).toUpperCase().trim(); if (E.REGIONS[rg] && rg !== S.settings.region) { S.settings = Object.assign(E.defaultSettings(rg), { start: S.settings.start, crews: S.settings.crews }); $('regionSel').value = rg; } return; }
        if (k === 'start') { const d = typeof v === 'number' ? E.iso(new Date(Math.round((v - 25569) * 864e5) + new Date().getTimezoneOffset() * 6e4)) : String(v).trim(); if (E.parseDate(d)) { S.settings.start = d; nS++; } return; }
        if (k === 'units') { S.settings.units = /imp|us/i.test(v) ? 'imperial' : 'metric'; nS++; return; }
        if (k === 'currency') { S.settings.currency = String(v).trim().toUpperCase().slice(0, 3); nS++; return; }
        if (k === 'allowances') { S.settings.allowances = /^(y|s|1|true)/i.test(String(v)); nS++; return; }
        const x = num(v); if (x != null) { S.settings[k] = x; nS++; }
      });
      saveSettings();
    }
    const ov2 = loadOV(); Object.assign(ov, ov2);
    const as = sh('Assemblies');
    if (as) as.slice(1).forEach((r) => {
      const code = String(r[0] || '').trim(); if (!code) return; const ch = String(r[1] || '').trim().toUpperCase();
      const pu = E.parseUnit(r[3]) || (base.asm[code] && [base.asm[code].unit, 1]); if (!pu) return;
      const a0 = base.asm[code], o = {};
      const pr = num(r[5]); if (pr != null && !String(r[5]).includes('×')) { const p = pr * pu[1]; if (!a0 || Array.isArray(a0.price) || Math.abs(p - a0.price) > Math.abs(a0.price) * 0.003 + 1e-9) o.price = p; }
      [['mat', 6], ['lab', 7], ['eq', 8]].forEach(([k, c]) => { const x = num(r[c]); if (x != null && (!a0 || Math.abs(x / 100 - a0[k]) > 0.005)) o[k] = x / 100; });
      const out = num(r[9]); if (out != null && (!a0 || Math.abs(out / pu[1] - a0.out) > a0.out * 0.001)) o.out = out / pu[1];
      const crew = num(r[10]); if (crew != null && (!a0 || crew !== a0.crew)) o.crew = crew;
      if (!a0) { if (!E.CH[ch] || o.price == null) return; Object.assign(o, { code, ch, name: String(r[2] || code), unit: pu[0], measure: String(r[4] || 'count'), mat: o.mat ?? 0.5, lab: o.lab ?? 0.5, eq: o.eq ?? 0, out: o.out ?? 0, crew: o.crew ?? 1 }); }
      if (Object.keys(o).length) { ov.asm[code] = Object.assign(ov.asm[code] || {}, o); nA++; }
    });
    const it = sh('This model');
    if (it) it.slice(1).forEach((r) => {
      const key = String(r[0] || '').trim(), type = String(r[1] || '').trim(), code = String(r[4] || '').trim(); if (!key) return;
      const cur0 = S.itemBy.get(key);
      if (code && cur0 && code !== cur0.code && (base.asm[code] || ov.asm[code])) { ov.map[type || cur0.type] = code; nM++; }
      const pu = E.parseUnit(r[6]); if (!pu) return; const own = {};
      const a = base.asm[code] || (cur0 && base.asm[cur0.code]); if (!a) return;
      const pr = num(r[8]); const ref = cur0 && !cur0.skip ? cur0.price / (+S.settings.locationFactor || 1) : null;
      if (pr != null && (ref == null || Math.abs(pr * pu[1] - ref) > ref * 0.003 + 1e-9)) own.price = pr * pu[1];
      [['mat', 9], ['lab', 10], ['eq', 11]].forEach(([k, c]) => { const x = num(r[c]); if (x != null && cur0 && Math.abs(x / 100 - cur0[k]) > 0.005) own[k] = x / 100; });
      const out = num(r[12]); if (out != null && cur0 && Math.abs(out / pu[1] - cur0.out) > cur0.out * 0.001 + 1e-9) own.out = out / pu[1];
      const crew = num(r[13]); if (crew != null && cur0 && crew !== cur0.crew) own.crew = crew;
      const qx = num(r[7]), qm = cur0 ? (cur0.qtyM != null ? cur0.qtyM : cur0.qty) : null;
      if (qx != null && cur0 && !cur0.skip && Math.abs(qx / pu[1] - qm) > Math.max(qm * 0.001, 1e-6)) own.qty = qx / pu[1];
      else if (qx != null && cur0 && cur0.qtyOwn && ov.items[key]) delete ov.items[key].qty;
      if (Object.keys(own).length) { ov.items[key] = Object.assign(ov.items[key] || {}, own); nI++; }
    });
    ov.name = f.name.replace(/\.xlsx$/i, '');
    store.set(ovKey(), ov);
    const pg = sh('Progress');
    if (pg && S.sched) {
      const cd = pg[0] && pg[0][1]; const d = typeof cd === 'number' ? E.iso(new Date(Math.round((cd - 25569) * 864e5) + new Date().getTimezoneOffset() * 6e4)) : String(cd || '').trim();
      if (E.parseDate(d)) S.cutoff = d;
      pg.slice(2).forEach((r) => { const k = String(r[0] || '').trim(); if (!k) return; const du = num(r[9]), a0 = S.sched.acts.find((y) => y.key === k);
        if (du != null && a0) { if (Math.round(du) !== a0.durCalc) S.durs[k] = Math.round(du); else delete S.durs[k]; saveDurs(); }
        const p = num(r[7]), ac = num(r[8]); if (p == null && ac == null) return; S.prog[k] = Object.assign({}, p != null ? { pct: Math.max(0, Math.min(100, p)) } : {}, ac != null ? { ac } : {}); nP++; });
      if (nP) { S.progSample = false; saveProg(); }
    }
    if (S.loaded) recompute(); else fillBase();
    toast('Your base is loaded', f.name, `${nI} model prices · ${nA} assemblies · ${nM} type matches · ${nS} settings${nP ? ' · progress of ' + nP + ' activities' : ''}. Kept in this browser.`);
    status('Price base loaded from ' + f.name + '.');
  } catch (err) { console.error(err); toast('That file could not be read', f.name, esc(err.message || String(err)) + '. Use the template from the Template button.'); }
}

/* ---------- exports: Excel, Word, PDF, picture ---------- */
function sheetsAll() {
  const b = S.budget, sc = S.sched, v = evmNow(), r = R();
  const bud = [['Budget · ' + projName()], ['WBS', 'Description', 'Model type', 'Unit', 'Quantity', 'Unit price', 'Total', 'Elements', 'Source']]; const bold = [];
  b.chapters.forEach((c) => { bold.push(bud.length); bud.push([c.wbs, c.name, '', '', '', '', Math.round(c.total)]);
    c.items.forEach((i) => bud.push([i.wbs, i.name, i.derived ? i.type : i.key, uL(i.unit), +qD(i.qty, i.unit).toFixed(3), +pD(i.price, i.unit).toFixed(2), Math.round(i.total), i.n, i.allowance ? 'allowance' : i.derived ? 'derived' : i.src === 'model' || i.src === 'user' ? 'yours' : 'sample'])); });
  const tl = (l, x) => { bold.push(bud.length); bud.push(['', l, '', '', '', '', Math.round(x)]); };
  tl('Direct cost', b.direct); tl('General conditions ' + S.settings.gc + '%', b.gc); tl(r.ohpLabel + ' ' + S.settings.ohp + '%', b.ohp); tl('Contingency ' + S.settings.contingency + '%', b.cont); tl('TOTAL ' + cur(), b.total);
  const apu = [['WBS', 'Item', 'Assembly', 'Unit', 'Unit price', 'Materials', 'Labour', 'Equipment', 'Output per crew-day', 'Crew', 'Labour-h per unit', 'Crew-days']];
  b.chapters.forEach((c) => c.items.forEach((i) => { const a = E.apu(i), f = uF(i.unit); apu.push([i.wbs, i.name, i.code, uL(i.unit), +pD(i.price, i.unit).toFixed(2), +(a.mat / f).toFixed(2), +(a.lab / f).toFixed(2), +(a.eq / f).toFixed(2), +(i.out * f).toFixed(3), i.crew, +(a.hrs / f).toFixed(4), +a.crewDays.toFixed(1)]); }));
  const sch = [['#', 'Activity', 'Chapter', 'Floor', 'Duration (working days)', 'Start', 'Finish', 'Predecessors (FS)', 'Total float', 'Critical', 'Budget', 'Elements']];
  sc.acts.forEach((a) => sch.push([a.id, a.name, a.ch ? E.CH[a.ch].name : '', a.z != null && b.zones[a.z] ? b.zones[a.z].name : '', a.dur, E.iso(a.start), E.iso(a.finish), a.pred.map((p) => p.id).join(', '), a.tf, a.crit ? 'yes' : '', Math.round(a.cost), a.n || 0]));
  const ctl = [['Cut-off ' + S.cutoff + (S.progSample ? ' (example progress)' : '')], ['WBS', 'Activity', 'BAC', '% plan', '% real', 'PV', 'EV', 'AC', 'SPI', 'CPI']];
  v.rows.forEach((x) => ctl.push([x.a.wbs, x.a.name, Math.round(x.bac), +x.pp.toFixed(3), +x.pr.toFixed(3), Math.round(x.pv), Math.round(x.ev), x.ac == null ? '' : Math.round(x.ac), x.spi == null ? '' : +x.spi.toFixed(2), x.cpi == null ? '' : +x.cpi.toFixed(2)]));
  ctl.push(['', 'TOTAL', Math.round(v.bac), +v.pctPlan.toFixed(3), +v.pctReal.toFixed(3), Math.round(v.pv), Math.round(v.ev), Math.round(v.ac), v.spi == null ? '' : +v.spi.toFixed(2), v.cpi == null ? '' : +v.cpi.toFixed(2)]);
  const qty = [['Model type', 'Class', 'Elements', 'Priced as', 'Unit', 'Quantity', 'Length (m)', 'Top area (m2)', 'Face area (m2)', 'Volume (m3)']];
  b.items.filter((i) => !i.derived).forEach((i) => { const s = { len: 0, top: 0, side: 0, vol: 0 }; i.els.forEach((e) => { const q = e.q || {}; s.len += q.len || 0; s.top += q.top || 0; s.side += q.side || 0; s.vol += q.vol || 0; });
    qty.push([i.key, i.cls, i.n, i.skip ? '(' + i.skip + ')' : i.name, uL(i.unit), +qD(i.qty, i.unit).toFixed(3), +s.len.toFixed(2), +s.top.toFixed(2), +s.side.toFixed(2), +s.vol.toFixed(3)]); });
  const about = [['New BIM 5D · zeromouseclicks.com/apps/new-bim-5d'], ['Models', S.models.map((m) => m.name + ' (' + m.kind + ' ' + (m.version || '') + ')').join(' + ')], ['Price base', S.base.user ? 'Yours (' + (S.base.ovName || 'edited in the app') + ') on ' + r.name : 'Sample · ' + r.name],
    ['Basis', r.basis], ['Currency', cur()], ['Units', sys()], ['Start', S.settings.start], ['Working days per week', S.settings.daysPerWeek], ['Location factor', S.settings.locationFactor], ['Gross floor area (m2)', Math.round(b.gfa)],
    ['Quantities', 'Measured on the 3D geometry of the model. Check them against the drawings before relying on the budget.']];
  return {
    budget: { name: 'Budget', rows: bud, title: true, boldRows: bold, widths: [8, 60, 40, 7, 13, 13, 15, 9, 10], fmt: { 4: 'qty', 5: 'money', 6: 'money' }, freeze: 2 },
    apu: { name: 'Unit price analysis', rows: apu, widths: [8, 56, 10, 7, 13, 12, 12, 12, 16, 7, 14, 11], fmt: { 4: 'money', 5: 'money', 6: 'money', 7: 'money', 8: 'qty' }, freeze: 1 },
    sched: { name: 'Schedule', rows: sch, widths: [5, 50, 28, 24, 10, 12, 12, 16, 10, 8, 14, 9], fmt: { 10: 'money' }, freeze: 1 },
    control: { name: 'Control', rows: ctl, title: true, widths: [7, 50, 14, 8, 8, 14, 14, 14, 7, 7], fmt: { 2: 'money', 3: 'pct', 4: 'pct', 5: 'money', 6: 'money', 7: 'money' }, freeze: 2 },
    qty: { name: 'Quantities', rows: qty, widths: [50, 24, 9, 52, 6, 12, 11, 12, 12, 11], fmt: { 5: 'qty' }, freeze: 1 },
    apures: { name: 'APU detail', rows: (() => { const rows = [['WBS', 'Item', 'Item unit', 'Resource group', 'Resource', 'Resource unit', 'Quantity per item unit', 'Resource price', 'Partial', 'Source']];
      b.chapters.forEach((c) => c.items.forEach((i) => { const f = uF(i.unit), mine = !!(S.base.items[i.key] && S.base.items[i.key].res);
        apuRes(i).forEach((r) => rows.push([i.wbs, i.name, uL(i.unit), AG.find((g) => g[0] === r.g)[1], r.d, r.u, +(r.q / f).toFixed(5), +(+r.p).toFixed(2), +((r.q / f) * r.p).toFixed(2), mine ? 'yours' : 'sample split'])); }));
      return rows; })(), widths: [8, 50, 8, 14, 44, 10, 14, 14, 14, 12], fmt: { 6: 'qty', 7: 'money', 8: 'money' }, freeze: 1 },
    rfi: { name: 'RFIs', rows: [['No.', 'Subject', 'Question', 'To', 'Element', 'Element id', 'Activity', 'Raised', 'Needed by', 'Status', 'Answer']].concat(S.rfis.map((x) => [x.no, x.title, x.q || '', x.to || '', x.elName || '', x.guid || '', x.act || '', x.created || '', x.due || '', x.status === 'closed' ? 'answered' : 'open', x.answer || ''])), widths: [9, 40, 60, 26, 40, 24, 30, 11, 11, 10, 60], freeze: 1 },
    about: { name: 'About', rows: about, title: true, head: 0, widths: [26, 100] },
  };
}
/* the reports: what each one holds in Excel and in the printed report (Word, PDF) */
const REPORTS = {
  full: { name: 'Full report', sub: 'Budget, unit prices, schedule, control and quantities', xlsx: ['budget', 'apu', 'apures', 'sched', 'control', 'qty', 'rfi', 'about'], doc: ['sum', 'budget', 'sched', 'control', 'rfi'], file: '5d' },
  budget: { name: '5D Budget', sub: 'Chapters, items and unit price analysis', xlsx: ['budget', 'apu', 'apures', 'about'], doc: ['sum', 'budget'], file: 'budget' },
  sched: { name: '4D Schedule', sub: 'Activities, dates, links and critical path', xlsx: ['sched', 'about'], doc: ['sched'], file: 'schedule' },
  control: { name: 'Cost control', sub: 'Earned value at the cut-off date', xlsx: ['control', 'about'], doc: ['control'], file: 'control' },
  qty: { name: 'Quantities', sub: 'Measured on the model, by type', xlsx: ['qty', 'about'], file: 'quantities' },
  rfi: { name: 'RFI log', sub: 'Every RFI with its element, status and answer', xlsx: ['rfi', 'about'], doc: ['rfi'], file: 'rfis' },
  base: { name: 'Price base', sub: 'Excel template to edit and upload', tpl: true },
  pic: { name: '3D view', sub: 'The model as you see it now', png: true },
};
const FMT = { xlsx: 'Excel', doc: 'Word', pdf: 'PDF', png: 'Picture' };
function fillExportRow() {
  $('expRow').innerHTML = Object.entries(REPORTS).map(([k, r]) => {
    const f = r.tpl ? ['xlsx'] : r.png ? ['png'] : ['xlsx'].concat(r.doc ? (k === 'full' ? ['doc', 'pdf'] : ['pdf']) : []);
    return `<div class="expc" title="${r.sub}"><b>${r.name}</b><div>${f.map((x) => `<button type="button" class="zs-btn ghost sm${r.tpl ? '' : ' need'}" data-exp="${k}:${x}"${r.tpl || S.loaded ? '' : ' disabled'}>${FMT[x]}</button>`).join('')}</div></div>`;
  }).join('');
}
fillExportRow();
function doExport(k, f) {
  const r = REPORTS[k]; if (!r) return false;
  if (r.tpl) { downloadTemplate(); return true; }
  if (!S.loaded) { toast(T('Open a model first'), '', T('Then every report can be downloaded.')); return false; }
  if (r.png && !renderer) { toast(T('No 3D view in this browser')); return false; }
  if (r.png) { requestAnimationFrame(() => renderer.domElement.toBlob((b) => { const n = baseName() + '-3d.png'; save(b, n); toast(T('Picture saved to your downloads'), n); })); return true; }
  if (f === 'xlsx') {
    const all = sheetsAll(), name = baseName() + '-' + r.file + '.xlsx';
    const tx = (sh) => lang() === 'es' ? Object.assign({}, sh, { name: T(sh.name), rows: sh.rows.map((row) => row.map((c) => typeof c === 'string' ? T(c) : c)) }) : sh;
    save(new Blob([writeWorkbook(r.xlsx.map((x) => tx(all[x])))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
    toast(T('Excel saved to your downloads'), name); status(T('Excel workbook saved: ') + name); return true;
  }
  const parts = r.doc || REPORTS.full.doc;
  if (f === 'doc') {
    const css = 'body,h1,h2,p,div,td,th{font-family:Calibri,Arial,sans-serif;color:#111}body{font-size:10.5pt}h1{font-size:18pt}h2{font-size:13pt;border-bottom:1px solid #999;margin-top:16pt}table{border-collapse:collapse;width:100%;font-size:9pt}th,td{border-bottom:1px solid #ddd;padding:2pt 4pt;text-align:left}td.n,th.n{text-align:right}tr.ch td{background:#eee;font-weight:bold}tr.tot td{font-weight:bold;border-top:1.5px solid #333}.muted{color:#666;font-size:8.5pt}td.d{white-space:nowrap}td p,th p{margin:0}.kp b{font-size:13pt}';
    // Word reads this page without the app's styles or its translation: words in the page's language, numbers to the right
    const body = I18N.html(reportHTML(parts, r.name)).replace(/<(t[dh]) class="n"/g, '<$1 class="n" align="right"').replace(/(<div><b>[^<]*<\/b>)/g, '$1 ');
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Report</title><style>${css}</style></head><body>${body}</body></html>`;
    const name = baseName() + '-' + r.file + '-report.doc';
    save(new Blob(['\ufeff' + html], { type: 'application/msword' }), name); toast(T('Word report saved to your downloads'), name); return true;
  }
  $('print').innerHTML = reportHTML(parts, r.name); setTimeout(() => window.print(), 60); status(T('In the print window, choose Save as PDF.')); return true;
}

function reportHTML(parts, title) {
  const b = S.budget, sc = S.sched, v = evmNow(), r = R(), P = new Set(parts || REPORTS.full.doc);
  let h = `<h1>${esc(projName())}</h1><p class="muted">${esc(T(title || 'Full report'))} · New BIM 5D · ${fd(new Date())} · ${S.base.user ? T('your price base') : T('sample price base') + ', ' + esc(T(r.name)) + ' (' + T('not a quote') + ')'}</p>`;
  h += `<div class="kp"><div><b>${money(b.total)}</b>total budget</div><div><b>${b.gfa ? moneyP(b.total / (b.gfa * areaF())) : '—'}</b>per ${areaL()}</div><div><b>${fd(sc.start)} → ${fd(sc.finish)}</b>${sc.T} working days</div><div><b>SPI ${ratio(v.spi)} · CPI ${ratio(v.cpi)}</b>${T('at')} ${fd(S.cutoff)}${S.progSample ? ' (' + T('example') + ')' : ''}</div></div>`;
  if (P.has('sum')) h += '<h2>Budget summary</h2><table><tr><th>WBS</th><th>Chapter</th><th class="n">Total</th><th class="n">%</th></tr>' + b.chapters.map((c) => `<tr><td>${c.wbs}</td><td>${esc(c.name)}</td><td class="n">${money(c.total)}</td><td class="n">${pct(c.total / b.direct, 1)}</td></tr>`).join('') +
    `<tr class="tot"><td></td><td>Direct cost</td><td class="n">${money(b.direct)}</td><td></td></tr><tr><td></td><td>General conditions ${S.settings.gc}%</td><td class="n">${money(b.gc)}</td><td></td></tr><tr><td></td><td>${esc(T(r.ohpLabel))} ${S.settings.ohp}%</td><td class="n">${money(b.ohp)}</td><td></td></tr><tr><td></td><td>Contingency ${S.settings.contingency}%</td><td class="n">${money(b.cont)}</td><td></td></tr><tr class="tot"><td></td><td>TOTAL</td><td class="n">${money(b.total)}</td><td></td></tr></table>`;
  if (P.has('budget')) { h += '<h2>Budget</h2><table><tr><th>WBS</th><th>Description</th><th>Unit</th><th class="n">Quantity</th><th class="n">Unit price</th><th class="n">Total</th></tr>';
  b.chapters.forEach((c) => { h += `<tr class="ch"><td>${c.wbs}</td><td colspan="4">${esc(c.name)}</td><td class="n">${money(c.total)}</td></tr>` + c.items.map((i) => `<tr><td>${i.wbs}</td><td>${esc(i.name)}<br><span class="muted">${esc(i.derived ? i.type : i.key)}</span></td><td>${uL(i.unit)}</td><td class="n">${nf(qD(i.qty, i.unit), 2)}</td><td class="n">${moneyP(pD(i.price, i.unit))}</td><td class="n">${money(i.total)}</td></tr>`).join(''); });
  h += '</table>'; }
  if (P.has('sched')) h += '<h2>Schedule</h2><table><tr><th>#</th><th>Activity</th><th class="n">Days</th><th>Start</th><th>Finish</th><th>Pred.</th><th class="n">Float</th><th class="n">Budget</th></tr>' +
    sc.acts.map((a) => `<tr${a.crit ? ' style="color:#b00020"' : ''}><td>${a.id}</td><td>${esc(a.name)}</td><td class="n">${a.dur}</td><td class="d">${fd(a.start)}</td><td class="d">${fd(a.finish)}</td><td>${a.pred.map((p) => p.id).join(', ')}</td><td class="n">${a.tf}</td><td class="n">${money(a.cost)}</td></tr>`).join('') + '</table><p class="muted">Critical activities in red.</p>';
  if (P.has('control')) h += `<h2>Control at ${fd(S.cutoff)}${S.progSample ? ' (example progress)' : ''}</h2><table><tr><th>Activity</th><th class="n">BAC</th><th class="n">% plan</th><th class="n">% real</th><th class="n">PV</th><th class="n">EV</th><th class="n">AC</th><th class="n">SPI</th><th class="n">CPI</th></tr>` +
    v.rows.filter((x) => x.pp > 0 || x.pr > 0).map((x) => `<tr><td>${esc(x.a.name)}</td><td class="n">${money(x.bac)}</td><td class="n">${pct(x.pp)}</td><td class="n">${pct(x.pr)}</td><td class="n">${money(x.pv)}</td><td class="n">${money(x.ev)}</td><td class="n">${x.ac == null ? '' : money(x.ac)}</td><td class="n">${ratio(x.spi)}</td><td class="n">${ratio(x.cpi)}</td></tr>`).join('') +
    `<tr class="tot"><td>TOTAL</td><td class="n">${money(v.bac)}</td><td class="n">${pct(v.pctPlan)}</td><td class="n">${pct(v.pctReal)}</td><td class="n">${money(v.pv)}</td><td class="n">${money(v.ev)}</td><td class="n">${money(v.ac)}</td><td class="n">${ratio(v.spi)}</td><td class="n">${ratio(v.cpi)}</td></tr></table>`;
  if (P.has('rfi') && (S.rfis.length || parts.length === 1)) h += '<h2>RFIs</h2>' + (S.rfis.length ? '<table><tr><th>No.</th><th>Subject and question</th><th>Element</th><th>Needed by</th><th>Status</th><th>Answer</th></tr>' + S.rfis.map((x) => `<tr><td>${esc(x.no)}</td><td><b>${esc(x.title)}</b>${x.q ? '<br>' + esc(x.q) : ''}${x.to ? '<br><span class="muted">To: ' + esc(x.to) + '</span>' : ''}</td><td>${esc(x.elName)}${x.guid ? '<br><span class="muted">' + esc(x.guid) + '</span>' : ''}</td><td>${x.due ? fd(x.due) : ''}</td><td>${x.status === 'closed' ? 'answered' : 'open'}</td><td>${esc(x.answer || '')}</td></tr>`).join('') + '</table>' : '<p class="muted">No RFIs yet.</p>');
  h += `<p class="muted" style="margin-top:14pt">${esc(T(r.basis))} ${T('Quantities measured on the 3D model; check them against the drawings.')} ${T('Made with')} New BIM 5D, zeromouseclicks.com.</p>`;
  return h;
}

/* ---------- guided tour ---------- */
const tour = window.ZSTour({
  key: '5d:toured',
  steps: [
    { sel: null, title: 'Welcome to New BIM 5D', text: 'New BIM 5D turns a <b>BIM model</b> (Revit <b>.rvt</b> or <b>.ifc</b>) into three dimensions of work: <b>3D</b>, the model and its quantities; <b>4D</b>, the schedule that plays in the model; <b>5D</b>, the budget and cost control.<br><br>Everything runs in your browser: the model is never uploaded.', before: () => { view('model'); ribbon('home'); } },
    { sel: '#openBtn', title: '1. Open your model', text: 'Click <b>Open model</b> or drop a <b>.rvt</b> or <b>.ifc</b> anywhere on the window. With <b>Add model</b> you can join the structure or the MEP model to the same project.' },
    { sel: '#sampleBtn', title: 'No model at hand?', text: '<b>Sample</b> opens the Ceiba Building, a small building made of six IFC models: architecture, structure, plumbing, electrical, HVAC and site. Switch each one on and off at the bottom of the 3D view.' },
    { sel: '#regionSel', title: '2. The prices and durations', text: 'Until you load yours, the app prices the model with a <b>sample base</b>: about a hundred assemblies with typical unit prices for the <b>United States</b> (USD) or <b>Colombia</b> (COP), split into materials, labour and equipment, with the <b>output of a crew per day</b> for the durations. Every sample value is marked as such.' },
    { sel: '#tplBtn', title: 'Use your own prices', text: '<b>Template</b> downloads an Excel made for your model: one row per type with its quantity and the price it got. Change what you know and click <b>Upload base</b>. The app recomputes the budget and the schedule at once, and remembers your base in this browser.' },
    { sel: '#asstTop', title: 'The assistant: zero clicks', text: 'Type what you want, like <b>export the budget to Excel</b> or <b>show me the doors</b>, or pick one of its actions. It is <b>the app’s own AI model</b>, small and trained only for New BIM 5D: it understands English and Spanish, runs in your browser for free, and does the clicks for you.', before: () => { rightTab('asst'); app.classList.add('asst-open'); } },
    { sel: '#vp', title: '3D Model', text: '<b>Drag</b> to turn, <b>right-drag</b> to slide, <b>scroll</b> to zoom. <b>Click any element</b>: Properties shows its budget item, quantity, unit price, cost, the activity that builds it and its dates.' },
    { sel: '[data-rp="view"]', title: 'The 3D Model tab', text: '<b>Plan</b> cuts a level 1.2 m above the floor, <b>Section</b> slices the building, <b>Measure</b> takes distances, and <b>Colour by</b> paints the model by chapter, by cost or by what is priced.', before: () => ribbon('view') },
    { sel: '[data-rp="4d"]', title: 'The 4D Schedule tab', text: 'In BIM, <b>4D is time</b>. The <b>Gantt</b> shows the activities and the <b>critical path</b>. Move the date or press <b>Play</b>: the building rises activity by activity. <b>Go to cut-off</b> shows in <span style="color:#ff6b7d">red</span> where the site is behind plan.', before: () => ribbon('4d') },
    { sel: '[data-rp="5d"]', title: 'The 5D Budget tab', text: 'In BIM, <b>5D is cost</b>. One click each: the <b>budget</b>, the <b>unit price analysis</b>, what is <b>not priced</b>, <b>cost control</b> by earned value, the owner\'s <b>dashboard</b> and the <b>price base</b>.', before: () => ribbon('5d') },
    { sel: '.side [data-v="gantt"]', title: '4D Schedule', text: 'A Gantt chart with finish-to-start links and the <b>critical path</b> in red, under the 3D model. Drag the purple date line and the model follows. Click an activity to see its elements.', before: () => ribbon('home') },
    { sel: '.side [data-v="budget"]', title: '5D Budget', text: 'A spreadsheet with chapters and items, unit, quantity, unit price and total, plus general conditions, overhead and profit (AIU) and contingency. Type a unit price to change it. The <b>Unit price analysis</b> tab splits each price; <b>Not priced</b> lists what still needs a price.' },
    { sel: '.side [data-v="control"]', title: 'Site control', text: 'At a <b>cut-off date</b>, type the % complete and the actual cost of each activity. The app computes PV, EV, AC, <b>SPI</b> and <b>CPI</b>. <b>Example progress</b> fills a clearly marked example so you can see how it works.' },
    { sel: '#expTop', title: 'Export reports', text: 'Every report in <b>Excel</b>, <b>Word</b> or <b>PDF</b>: the full report, the 5D budget, the 4D schedule, cost control, quantities, the price base template and a picture of the 3D view.', before: () => ribbon('export') },
    { sel: '.langsw', title: 'English or Spanish', text: '<b>EN · ES</b> switches the whole app between English and Spanish.' },
    { sel: null, title: 'You are ready', text: 'Open your model or try the sample. You can replay this tour from <b>Help</b> at any time.', before: () => { view('model'); ribbon('home'); } },
  ],
});
tour.auto(800);

/* ---------- start ---------- */
fillBase();
const qs = new URLSearchParams(location.search);
if (qs.has('sample')) openSample();
if (qs.get('view')) view(qs.get('view'));
status('Open a Revit .rvt or an .ifc model to begin');
/* ---------- unit price analysis by resource (APU): materials, labour, equipment, transport ---------- */
let apuOpen = null;
const AG = [['mat', 'Materials'], ['lab', 'Labour'], ['eq', 'Equipment'], ['tra', 'Transport']];
const HOURS = /^(h|hr|hrs|hh|hour|hours|hora|horas|h-h)$/i;
/* resources are kept per metric unit of the item; shown per unit of the user's system */
function apuRes(i) {
  const own = S.base.items[i.key];
  if (own && own.res) return own.res;
  const a = E.apu(i), lf = +S.settings.locationFactor || 1;
  const hrs = a.hrs || 0;
  const f = uF(i.unit);   // lump sums read as 1 per unit of the item, in the user's units
  return [
    { g: 'mat', d: T('Materials of the assembly (sample, lump sum)'), u: 'gl', q: f, p: +(a.mat / f).toFixed(4) },
    hrs ? { g: 'lab', d: T('Crew of') + ' ' + (i.crew || 1) + ' ' + T('(labour-hours)'), u: 'h', q: +hrs.toFixed(5), p: +(a.lab / hrs).toFixed(4) } : { g: 'lab', d: T('Labour (sample, lump sum)'), u: 'gl', q: f, p: +(a.lab / f).toFixed(4) },
    { g: 'eq', d: T('Equipment and tools (sample, lump sum)'), u: 'gl', q: f, p: +(a.eq / f).toFixed(4) },
    { g: 'tra', d: T('Transport of materials'), u: 'gl', q: f, p: +((a.tra || 0) / f).toFixed(4) },
  ].map((r) => Object.assign(r, { lf }));
}
function apuEditor(i) {
  const res = apuRes(i), f = uF(i.unit), u = uL(i.unit), mine = !!(S.base.items[i.key] && S.base.items[i.key].res);
  let tot = 0; const sums = {};
  res.forEach((r) => { const v = (r.q / f) * r.p; sums[r.g] = (sums[r.g] || 0) + v; tot += v; });
  let h = `<div class="apuhead"><b>${esc(i.name)}</b><span class="dim">${T('per')} ${u}</span><span class="grow"></span>${mine ? `<button type="button" class="zs-btn ghost sm" data-apureset="${esc(i.key)}">${T('Back to the sample split')}</button>` : `<span class="dim">${T('Sample split: type over it to make it yours')}</span>`}</div>`;
  h += `<table class="apuT"><thead><tr><th>${T('Resource')}</th><th>${T('Unit')}</th><th class="n">${T('Quantity per')} ${u}</th><th class="n">${T('Unit price')}</th><th class="n">${T('Partial')}</th><th></th></tr></thead><tbody>`;
  AG.forEach(([g, name]) => {
    h += `<tr class="apug"><td colspan="4">${T(name)}</td><td class="n">${moneyP(sums[g] || 0)}</td><td><button type="button" class="lnk" data-apuadd="${g}" title="${T('Add a resource')}">+ ${T('add')}</button></td></tr>`;
    res.forEach((r, k) => { if (r.g !== g) return;
      h += `<tr><td><input class="cell w" data-ar="${k}" data-af="d" value="${esc(r.d)}"></td><td><input class="cell u" data-ar="${k}" data-af="u" value="${esc(r.u)}"></td><td class="n"><input class="cell" data-ar="${k}" data-af="q" value="${+(r.q / f).toFixed(5)}"></td><td class="n"><input class="cell" data-ar="${k}" data-af="p" value="${+(+r.p).toFixed(2)}"></td><td class="n">${moneyP((r.q / f) * r.p)}</td><td><button type="button" class="lnk" data-ardel="${k}" title="${T('Remove')}">×</button></td></tr>`; });
  });
  h += `<tr class="apug tot"><td colspan="4">${T('Unit price')} (${u})</td><td class="n">${moneyP(tot)}</td><td></td></tr></tbody></table>`;
  const hrs = res.filter((r) => r.g === 'lab' && HOURS.test(r.u)).reduce((s, r) => s + r.q / f, 0);
  h += `<p class="fine">${hrs ? T('Labour-hours per') + ' ' + u + ': <b>' + nf(hrs, 3) + '</b> · ' + T('with a crew of') + ' ' + (i.crew || 1) + ' ' + T('the output is') + ' <b>' + nf((i.crew || 1) * 8 / hrs, 2) + ' ' + u + '</b> ' + T('per crew-day, which sets the duration in the 4D schedule.') : T('Give the labour in hours (unit h) and the app works out the output per crew-day and the duration.')} ${T('Quantities are per unit of the item; prices are per unit of the resource, already at this location.')}</p>`;
  return h;
}
function saveApu(i, res) {
  const f = uF(i.unit), lf = +S.settings.locationFactor || 1;
  const tot = res.reduce((s, r) => s + r.q * r.p, 0);           // per metric unit of the item
  const by = (g) => res.filter((r) => r.g === g).reduce((s, r) => s + r.q * r.p, 0);
  const hrs = res.filter((r) => r.g === 'lab' && HOURS.test(r.u)).reduce((s, r) => s + r.q, 0);
  editOV((ov) => {
    const o = ov.items[i.key] = Object.assign(ov.items[i.key] || {}, { res: res.map((r) => ({ g: r.g, d: r.d, u: r.u, q: +r.q, p: +r.p })), price: +(tot / lf).toFixed(4) });
    if (tot > 0) { o.mat = by('mat') / tot; o.lab = by('lab') / tot; o.eq = by('eq') / tot; o.tra = by('tra') / tot; }
    if (hrs > 0) o.out = +((i.crew || 1) * 8 / hrs).toFixed(5);
  });
  status(T('Unit price analysis saved:') + ' ' + i.name + ' · ' + moneyP(tot / f) + ' / ' + uL(i.unit));
  void f;
}
function wireApu() {
  const ed = document.querySelector('#bSheet tr.apued'); if (!ed) return;
  const i = S.itemBy.get(apuOpen) || (S.budget.items.find((x) => x.key === apuOpen)); if (!i) return;
  const f = uF(i.unit);
  const cur = () => apuRes(i).map((r) => Object.assign({}, r));
  ed.addEventListener('click', (e) => e.stopPropagation());
  $$('[data-ar]', ed).forEach((inp) => inp.addEventListener('change', () => {
    const res = cur(), r = res[+inp.dataset.ar], k = inp.dataset.af;
    if (k === 'q') r.q = (parseFloat(inp.value.replace(',', '.')) || 0) * f; else if (k === 'p') r.p = parseFloat(inp.value.replace(',', '.')) || 0; else r[k] = inp.value.trim();
    saveApu(i, res);
  }));
  $$('[data-ardel]', ed).forEach((b) => b.addEventListener('click', () => { const res = cur(); res.splice(+b.dataset.ardel, 1); saveApu(i, res); }));
  $$('[data-apuadd]', ed).forEach((b) => b.addEventListener('click', () => { const res = cur(); res.push({ g: b.dataset.apuadd, d: T('New resource'), u: b.dataset.apuadd === 'lab' ? 'h' : 'un', q: 0, p: 0 }); saveApu(i, res); }));
  $$('[data-apureset]', ed).forEach((b) => b.addEventListener('click', () => { editOV((ov) => { const o = ov.items[i.key]; if (o) { delete o.res; delete o.price; delete o.mat; delete o.lab; delete o.eq; delete o.tra; delete o.out; if (!Object.keys(o).length) delete ov.items[i.key]; } }); }));
}

/* ---------- part of the model shown: say so, and one click (or Esc) shows it all ---------- */
function partial() { return !!(S.isolate || hiddenModels.size || level || cutPlane.constant < 1e5 || [...hiddenCats].some((c) => !HIDE_FIRST.includes(c))); }
function isoBar() {
  const on = S.loaded && partial(); $('isoBar').hidden = !on; if (!on) return;
  const n = S.isolate ? S.isolate.size : null;
  $('isoTxt').textContent = n != null ? T('Showing') + ' ' + fint(n) + ' ' + T('of') + ' ' + fint(S.els.length) + ' ' + T('elements') : level ? T('Showing level') + ' ' + level : cutPlane.constant < 1e5 ? T('Plan or section cut on') : T(hiddenModels.size ? 'Some models are hidden' : 'Some categories are hidden');
}
function showAllModel() {
  S.isolate = null; level = ''; $('levelSel').value = ''; cutPlane.constant = 1e6; $('cut').value = 1000; $('cutv').textContent = 'off';
  hiddenModels.clear(); $$('#mods .chip').forEach((b) => { b.classList.remove('off'); b.setAttribute('aria-pressed', 'true'); });
  hiddenCats.clear(); HIDE_FIRST.forEach((c) => hiddenCats.add(c)); $$('#chips .chip').forEach((b) => b.classList.toggle('off', hiddenCats.has(b.dataset.cat)));
  select(null); if (current !== 'gantt') view('model'); cam('iso'); status(T('Showing the whole model.'));
}
$('isoAll').addEventListener('click', showAllModel);
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !S.loaded || /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return; const t = document.querySelector('.zs-tour'); if (t && !t.hidden) return; if (partial() || S.sel != null) showAllModel(); });

/* ---------- assistant (own AI model in brain.js + key-word routines in assist.js) ---------- */
const findLevel = (t) => {
  if (!S.levels || !S.levels.length) return null;
  const nrm = (x) => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const m = t.match(/\b(?:planta|plan|level|nivel|piso|floor|storey)\b\s*(?:(?:de|del|of|the|el)\s+)*(?:(?:level|nivel|piso|floor)\s+)?([a-z0-9\-_]+)/);
  const w = m ? m[1] : null; if (!w) return null;
  const L = S.levels.map((l) => [l.name, nrm(l.name)]);
  const tok = (n) => n.split(/[\s\-_]+/);
  const num = /^\d+$/.test(w) ? new RegExp('(^|[^0-9])' + w + '([^0-9]|$)') : null;
  const hit = L.find(([, n]) => n === w) || L.find(([, n]) => tok(n).includes(w)) || (num && L.find(([, n]) => tok(n).some((x) => num.test(x)))) || L.find(([, n]) => n.includes(w));
  return hit ? hit[0] : null;
};
const asst = initAssistant({
  S, T, lang: () => lang(), setLang: (l) => window.I18N && window.I18N.set(l), tour: () => tour.start(), REPORTS, doExport,
  pickBase: () => $('xfile').click(), addModel: () => { addMode = true; $('file').click(); }, openFile: () => { addMode = false; $('file').click(); }, openSample,
  ribbon: (t) => ribbon(t, true), view, current: () => current, budgetTab, money, moneyC, moneyP, fint, areaF, areaL, R, fd, iso: E.iso, pct, ratio,
  evm: () => evmNow(), sampleProgress: () => $('sampleProg').click(), setCutoff, setStart: (d) => { S.settings.start = d; saveSettings(); recompute(); },
  setCrit, play: () => { if (current !== 'gantt') view('model'); $('playBtn').click(); }, set4dDay, dayDate, video4d,
  catName: (e) => catOf(e.cls)[0], isolate: (ids) => { S.isolate = new Set(ids); S.sel = null; app.classList.remove('sel'); if (current !== 'gantt') view('model'); paint(); fitIds(S.isolate); showProps(); $('propsClose').hidden = false; },
  showAll: showAllModel, contact: () => contact(true),
  findLevel, plan: (name) => { level = name; $('levelSel').value = name; $('planBtn').click(); },
  xray: (on) => { const x = $('xray'); x.checked = on == null ? !x.checked : on; paint(); if (current !== 'gantt') view('model'); return x.checked; },
  colorBy: (m) => { $('colorSel').value = m; if (S.on4d) set4d(false); paint(); if (current !== 'gantt') view('model'); },
  cam: (k) => { if (current !== 'gantt') view('model'); cam(k); },
  region: (r) => { $('regionSel').value = r; $('regionSel').dispatchEvent(new Event('change')); },
  units: (u) => { S.settings.units = u; saveSettings(); if (S.loaded) recompute(); else fillBase(); },
  qtyL: (v, u) => nf(qD(v, u), 1) + ' ' + uL(u),
  /* several lines at once, one recompute: [[key, value shown to the person, or null to go back to measured/sample]] */
  setItems: (field, rows) => editOV((ov) => rows.forEach(([key, v]) => {
    const it = S.itemBy.get(key); if (!it) return; const o = ov.items[key] = ov.items[key] || {};
    if (v == null) delete o[field]; else o[field] = field === 'qty' ? +(v / uF(it.unit)).toFixed(6) : +(v * uF(it.unit) / (+S.settings.locationFactor || 1)).toFixed(4);
    if (!Object.keys(o).length) delete ov.items[key];
  })),
  setItemQty, setItemPrice, itemQ: (it) => qD(it.qty, it.unit), itemP: (it) => pD(it.price, it.unit), unitL: (u) => uL(u),
  setDur: (k, v) => { if (v == null) delete S.durs[k]; else S.durs[k] = Math.max(0, Math.round(v)); saveDurs(); recompute(); },
});
// AI agents in the browser (WebMCP, where Chrome offers it) can call the assistant's functions
if (document.modelContext) import('./webmcp.js?v=2').then((m) => m.start(asst)).catch((e) => console.warn('WebMCP:', e));
document.addEventListener('langchange', () => { asst.hello(); fillExportRow(); if (S.loaded) { $$('.need').forEach((b) => (b.disabled = false)); recompute(); } });
window.N5D = { S, view, select, recompute, THREE, set4dDay, asst };

