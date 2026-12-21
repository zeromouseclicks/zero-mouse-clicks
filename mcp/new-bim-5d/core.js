/* New BIM 5D, headless: the same readers and maths as the web app (lib/ is copied from docs/apps by build.js),
   run on the user's computer. A Revit .rvt is read by rvt-rs (WebAssembly), an .ifc by web-ifc; every element is
   measured, priced with the sample base (or the person's changes) and scheduled with the critical path. */
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, basename } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as E from './lib/engine.js';
import { measureTris } from './lib/measure.js';
import { readIfc } from './lib/ifcread.js';
import { writeWorkbook } from './lib/xlsx.js';
import initRvt, * as R from './lib/newbim.js';

const require = createRequire(import.meta.url);

/* ---------- categories, as the app names them ---------- */
const CAT = {
  IFCWALL: 'Walls', IFCWALLSTANDARDCASE: 'Walls', IFCCURTAINWALL: 'Curtain walls', IFCSLAB: 'Floors and slabs', IFCROOF: 'Roofs', IFCCOVERING: 'Ceilings and finishes',
  IFCCOLUMN: 'Columns', IFCBEAM: 'Beams and framing', IFCMEMBER: 'Mullions and members', IFCPLATE: 'Panels and glazing', IFCFOOTING: 'Foundations', IFCPILE: 'Piles',
  IFCDOOR: 'Doors', IFCWINDOW: 'Windows', IFCSTAIR: 'Stairs', IFCSTAIRFLIGHT: 'Stairs', IFCRAMP: 'Ramps', IFCRAMPFLIGHT: 'Ramps', IFCRAILING: 'Railings',
  IFCFURNITURE: 'Furniture', IFCFURNISHINGELEMENT: 'Furniture', IFCSANITARYTERMINAL: 'Plumbing fixtures', IFCPIPESEGMENT: 'Pipes', IFCPIPEFITTING: 'Pipe fittings',
  IFCDUCTSEGMENT: 'Ducts', IFCDUCTFITTING: 'Duct fittings', IFCAIRTERMINAL: 'Air terminals', IFCLIGHTFIXTURE: 'Lighting fixtures', IFCELECTRICAPPLIANCE: 'Electrical equipment',
  IFCOUTLET: 'Electrical devices', IFCFLOWTERMINAL: 'Fixtures', IFCOPENINGELEMENT: 'Openings', IFCTRANSPORTELEMENT: 'Elevators', IFCSPACE: 'Rooms',
  IFCBUILDINGELEMENTPROXY: 'Generic models', IFCFLOWSEGMENT: 'Pipes', IFCFLOWFITTING: 'Pipe fittings', IFCVALVE: 'Valves', IFCGEOGRAPHICELEMENT: 'Site',
};
export const catOf = (cls) => { const t = String(cls || '').toUpperCase(); return CAT[t] || (t.replace(/^IFC/, '').toLowerCase().replace(/^./, (c) => c.toUpperCase()) || 'Other'); };
// words people use for each category, English and Spanish
const SYN = {
  Walls: 'wall walls muro muros pared paredes', 'Curtain walls': 'curtain fachada', 'Floors and slabs': 'slab slabs floor floors losa losas placa placas entrepiso',
  Roofs: 'roof roofs cubierta cubiertas techo', 'Ceilings and finishes': 'ceiling ceilings cielo cielos acabados', Columns: 'column columns columna columnas',
  'Beams and framing': 'beam beams viga vigas framing', Foundations: 'foundation foundations footing footings zapata zapatas cimentacion cimientos', Piles: 'pile piles pilote pilotes',
  Doors: 'door doors puerta puertas', Windows: 'window windows ventana ventanas', Stairs: 'stair stairs escalera escaleras', Railings: 'railing railings baranda barandas',
  Rooms: 'room rooms espacio espacios', Pipes: 'pipe pipes tuberia tuberias tubo tubos', Ducts: 'duct ducts ducto ductos',
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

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

/* ---------- readers ---------- */
let rvtReady = null;
async function readRvt(bytes) {
  if (!rvtReady) rvtReady = readFile(new URL('./lib/newbim_bg.wasm', import.meta.url)).then((w) => initRvt({ module_or_path: w }));
  await rvtReady;
  const res = JSON.parse(R.open(bytes, bytes.length > 150e6, () => {}));
  const glb = R.glb(), rows = JSON.parse(R.schedule()), csv = parseCSV(R.elementsCsv(true));
  const rooms = new Map(parseCSV(R.roomsCsv(true)).map((r) => [r.revit_element_id, r]));
  const csvBy = new Map(csv.map((r) => [r.revit_element_id, r])), lvElev = new Map();
  csv.forEach((r) => { if (r.level && r.level_elevation_m !== '' && !lvElev.has(r.level)) lvElev.set(r.level, +r.level_elevation_m); });
  const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  const gltf = await new Promise((ok, no) => new GLTFLoader().parse(ab, '', ok, no));
  const root = gltf.scene; root.updateMatrixWorld(true);
  const byIdx = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    let n = o; while (n && !(n.userData && n.userData.entityIndex != null)) n = n.parent;
    const ix = n && n.userData.entityIndex; if (ix == null) return;
    if (!byIdx.has(ix)) byIdx.set(ix, []); byIdx.get(ix).push(o);
  });
  const els = [], v = new THREE.Vector3();
  const worldPart = (m) => {
    const g = m.geometry, p = g.attributes.position, W = m.matrixWorld, pos = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(W); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    return { pos, idx: g.index ? g.index.array : null, stride: 3 };
  };
  for (const r of rows || []) {
    const ms = byIdx.get(r.entity_index); if (!ms) continue;
    const c = csvBy.get(r.guid) || {};
    const level = r.storey || c.level || '';
    const e = { id: r.entity_index, cls: String(r.ifc_type || '').toUpperCase(), name: r.name || '', type: E.familyType(r.name), material: r.material || c.material || '', level,
      elev: lvElev.has(level) ? lvElev.get(level) : null, guid: r.guid, tag: '' };
    const rm = e.cls === 'IFCSPACE' && rooms.get(r.guid);
    if (rm) { e.spaceKind = rm.space_kind || 'room'; e.area = +rm.area_m2 || 0; e.name = rm.name || e.name; e.type = (e.spaceKind === 'area' ? 'Area: ' : 'Room: ') + (rm.name || 'unnamed'); }
    e.q = measureTris(ms.map(worldPart)) || null;
    if (e.q && e.q.tris <= 12 && /bbox/i.test(c.body_source || '')) e.q.box = true;
    els.push(e);
  }
  try { R.close(); } catch (e) { /* */ }
  return { els, version: res.meta && res.meta.revit_version ? 'Revit ' + res.meta.revit_version : 'Revit' };
}

let ifcApi = null;
async function readIfcFile(bytes) {
  const W = await import('web-ifc');
  if (!ifcApi) { ifcApi = new W.IfcAPI(); ifcApi.SetWasmPath(dirname(require.resolve('web-ifc')) + '/', true); await ifcApi.Init(undefined, true); }
  const r = readIfc(ifcApi, W, bytes, () => {});
  r.elements.forEach((el) => { el.q = measureTris(el.parts) || null; delete el.parts; });
  return { els: r.elements, version: r.schema || 'IFC' };
}

/* ---------- the project: one model (or several, federated), priced and scheduled ---------- */
export class Project {
  constructor() { this.models = []; this.els = []; this.region = 'US'; this.settings = E.defaultSettings('US'); this.items = {}; this.durs = {}; this.undo = []; }
  get loaded() { return this.els.length > 0; }

  async open(path, { add = false, region, units, start } = {}) {
    const bytes = new Uint8Array(await readFile(path));
    const kind = /\.ifc$/i.test(path) ? 'ifc' : /\.rvt$/i.test(path) ? 'rvt' : null;
    if (!kind) throw new Error('Give a Revit .rvt or an .ifc file.');
    const r = kind === 'rvt' ? await readRvt(bytes) : await readIfcFile(bytes);
    if (!add) { this.models = []; this.els = []; this.items = {}; this.durs = {}; this.undo = []; }
    const off = this.els.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    r.els.forEach((e) => { e.id += off; });
    this.models.push({ name: basename(path), path, kind, version: r.version, size: bytes.length, n: r.els.length });
    this.els.push(...r.els);
    if (region) this.region = region === 'CO' ? 'CO' : 'US';
    if (region || !add) { const keep = this.settings.start; this.settings = E.defaultSettings(this.region); if (add) this.settings.start = keep; }
    if (units) this.settings.units = units;
    if (start) this.settings.start = start;
    this.compute();
    return this.summary();
  }

  compute() {
    const base = E.sampleBase(this.region); base.items = this.items; base.map = {};
    this.budget = E.buildBudget({ elements: this.els }, base, this.settings);
    this.sched = E.buildSchedule(this.budget, Object.assign({}, this.settings, { durOv: this.durs }));
    const by = new Map(this.budget.items.map((i) => [i.key, i]));
    this.els.forEach((e) => { const it = by.get(e.key); e.cost = it && !it.skip ? e.qty * it.price : 0; });
  }

  need() { if (!this.loaded) throw new Error('Open a model first with open_model (a .rvt or .ifc path on this computer).'); }
  cur() { return this.settings.currency; }
  money(v) { return this.cur() + ' ' + Math.round(v).toLocaleString('en-US'); }
  unit(u) { return E.unitLabel(u, this.settings.units); }
  q(v, u) { return +(v * E.unitFactor(u, this.settings.units)).toFixed(2); }

  summary() {
    this.need();
    const b = this.budget, s = this.sched, gfa = b.gfa || 0, af = this.settings.units === 'imperial' ? 10.7639 : 1;
    return {
      models: this.models.map((m) => ({ name: m.name, kind: m.version, elements: m.n })),
      elements: this.els.length,
      price_base: 'sample ' + (this.region === 'CO' ? 'Colombia (COP)' : 'United States (USD)') + ' — a sample, not a quote' + (Object.keys(this.items).length ? ', with your changes' : ''),
      units: this.settings.units,
      budget: { direct: this.money(b.direct), general_conditions: this.money(b.gc), overhead_profit: this.money(b.ohp), contingency: this.money(b.cont), total: this.money(b.total),
        per_area: gfa ? this.money(b.total / (gfa * af)) + ' per ' + (af > 1 ? 'SF' : 'm²') : null },
      schedule: { start: s.start, finish: E.iso(s.finish), working_days: s.T, activities: s.acts.length - 1, critical: s.acts.filter((a) => a.crit && a.key !== 'END').length },
      by_category: this.categories().slice(0, 12),
    };
  }

  categories() {
    const m = new Map();
    this.els.forEach((e) => { const c = catOf(e.cls); const x = m.get(c) || { category: c, count: 0, cost: 0 }; x.count++; x.cost += e.cost || 0; m.set(c, x); });
    return [...m.values()].sort((a, b) => b.cost - a.cost).map((x) => ({ ...x, cost: this.money(x.cost) }));
  }

  levels() { return [...new Set(this.els.map((e) => e.level).filter(Boolean))]; }
  levelOf(x) {
    const w = norm(x).replace(/^(the |el |la )?(level|nivel|piso|floor|storey|planta)\s*/, ''), L = this.levels().map((l) => [l, norm(l)]);
    if (!w) return null;
    const hit = L.find(([, n]) => n === w) || L.find(([, n]) => [`l${w}`, `level ${w}`, `nivel ${w}`, `piso ${w}`, `${w}`].includes(n)) || L.find(([, n]) => n.split(/[\s\-_]+/).includes(w))
      || (/^(roof|cubierta|azotea|techo)$/.test(w) && L.find(([, n]) => /roof|cubierta|azotea/.test(n)));
    return hit ? hit[0] : null;
  }
  pick(what, level) {
    let els = this.els; const w = norm(what);
    if (w && !/^(all|everything|todo|todos|elements?|elementos?|model|modelo)$/.test(w)) {
      const cats = [...new Set(this.els.map((e) => catOf(e.cls)))].filter((c) => { const words = (norm(c) + ' ' + (SYN[c] || '')).split(/\s+/); return w.split(/\s+/).some((x) => words.includes(x)); });
      els = cats.length ? els.filter((e) => cats.includes(catOf(e.cls))) : els.filter((e) => norm(`${e.type} ${e.name} ${e.material}`).includes(w));
    }
    let lv = null;
    if (level) { lv = this.levelOf(level); if (!lv) throw new Error(`No level like "${level}". Levels: ${this.levels().join(', ')}`); els = els.filter((e) => e.level === lv); }
    return { els, lv };
  }

  query({ measure, what, level }) {
    this.need();
    const { els, lv } = this.pick(what, level), where = lv ? ' on ' + lv : '';
    if (!els.length) return { answer: `No elements like "${what}"${where}.` };
    if (measure === 'count') {
      const t = new Map(); els.forEach((e) => t.set(e.type || e.name, (t.get(e.type || e.name) || 0) + 1));
      return { answer: `${els.length} elements${where}.`, by_type: [...t].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([type, n]) => ({ type, n })) };
    }
    if (measure === 'cost') {
      const c = els.reduce((s, e) => s + (e.cost || 0), 0);
      return { answer: `${els.length} elements${where} cost ${this.money(c)} (${(c / this.budget.direct * 100).toFixed(1)} % of the direct cost).` };
    }
    if (measure === 'quantity') {
      const byU = new Map(); els.forEach((e) => { const it = this.budget.items.find((i) => i.key === e.key); if (!it || it.skip) return; byU.set(it.unit, (byU.get(it.unit) || 0) + e.qty); });
      return { answer: `${els.length} elements${where}.`, quantities: [...byU].map(([u, v]) => ({ quantity: this.q(v, u), unit: this.unit(u) })) };
    }
    if (measure === 'dates') {
      const acts = new Map(); els.forEach((e) => { const x = this.sched.elAct.get(e.id); if (x) acts.set(x.a.key, x.a); });
      const list = [...acts.values()].sort((a, b) => a.es - b.es);
      if (!list.length) return { answer: 'Those elements are not in any scheduled activity.' };
      return { answer: `Built from ${E.iso(list[0].start)} to ${E.iso(list[list.length - 1].finish)}.`, activities: list.map((a) => ({ activity: a.name, start: E.iso(a.start), finish: E.iso(a.finish), critical: a.crit })) };
    }
    throw new Error('measure must be count, cost, quantity or dates');
  }

  budgetRows(detail = 'items') {
    this.need();
    const b = this.budget;
    if (detail === 'chapters') return b.chapters.map((c) => ({ wbs: c.wbs, chapter: c.name, total: this.money(c.total) }));
    return b.chapters.flatMap((c) => c.items.map((i) => ({ wbs: i.wbs, item: i.name || i.type, code: i.code, quantity: this.q(i.qty, i.unit), unit: this.unit(i.unit),
      unit_price: +(i.price / E.unitFactor(i.unit, this.settings.units)).toFixed(2), total: this.money(i.total), changed: !!(this.items[i.key]) })));
  }
  scheduleRows() {
    this.need();
    return this.sched.acts.filter((a) => a.key !== 'END').map((a) => ({ id: a.id, activity: a.name, days: a.dur, start: E.iso(a.start), finish: E.iso(a.finish),
      critical: a.crit, float: a.tf, predecessors: a.pred.map((p) => p.id).join(',') }));
  }

  findAct(name) {
    const w = norm(name).split(/\s+/).filter(Boolean);
    let best = null, bs = 0;
    this.sched.acts.forEach((a) => { if (a.key === 'END') return; const n = norm(a.name); const s = w.reduce((t, x) => t + (n.includes(x) ? 1 : 0) + (/^\d+$/.test(x) && n.split(/[^a-z0-9]+/).includes('l' + x) ? 2 : 0), 0); if (s > bs) { bs = s; best = a; } });
    if (!best) {
      const cats = this.pick(name).els; const acts = new Map(); cats.forEach((e) => { const x = this.sched.elAct.get(e.id); if (x) acts.set(x.a.key, x.a); });
      best = [...acts.values()].sort((a, b) => a.es - b.es)[0] || null;
    }
    return best;
  }
  whatIf({ activity, days }) {
    this.need();
    const a = this.findAct(activity); if (!a) throw new Error(`No activity like "${activity}". Use get_schedule to see them.`);
    const before = this.sched.finish, d0 = a.dur, key = a.key, nd = Math.max(0, d0 + Math.round(+days));
    this.undo.push(['dur', key, this.durs[key]]); this.durs[key] = nd; this.compute();
    return { answer: `${a.name}: ${d0} → ${nd} working days. Finish ${E.iso(this.sched.finish)} (before ${E.iso(before)}).`, finish: E.iso(this.sched.finish), working_days: this.sched.T };
  }

  findItems(item) {
    const w = norm(item), all = this.budget.items.filter((i) => !i.skip);
    if (/^(all|todo|todos|every|everything|presupuesto|budget)$/.test(w)) return all;
    const exact = all.filter((i) => i.wbs === item || norm(i.code) === w); if (exact.length) return exact;
    const words = w.split(/\s+/);
    const cats = this.pick(item).els; const keys = new Set(cats.map((e) => e.key));
    const hit = all.filter((i) => keys.has(i.key) || words.every((x) => norm(`${i.name} ${i.type} ${i.code}`).includes(x)));
    return hit;
  }
  setValue({ field, item, value, mode = 'set' }) {
    this.need();
    const v = +value; if (!isFinite(v)) throw new Error('value must be a number');
    if (field === 'duration') {
      const a = this.findAct(item); if (!a) throw new Error(`No activity like "${item}".`);
      const nd = Math.max(0, Math.round(mode === 'add' ? a.dur + v : mode === 'percent' ? a.dur * (1 + v / 100) : v));
      return this.whatIf({ activity: item, days: nd - a.dur });
    }
    const its = this.findItems(item); if (!its.length) throw new Error(`No budget item like "${item}". Use get_budget to see them.`);
    const before = this.budget.total, prev = {};
    its.forEach((i) => {
      prev[i.key] = this.items[i.key] ? { ...this.items[i.key] } : null;
      const f = field === 'price' ? 'price' : 'qty', cur = i[f === 'price' ? 'price' : 'qty'];
      const disp = cur * (f === 'price' ? 1 / E.unitFactor(i.unit, this.settings.units) : E.unitFactor(i.unit, this.settings.units));
      const nd = mode === 'add' ? disp + v : mode === 'percent' ? disp * (1 + v / 100) : v;
      const base = f === 'price' ? nd * E.unitFactor(i.unit, this.settings.units) : nd / E.unitFactor(i.unit, this.settings.units);
      this.items[i.key] = Object.assign({}, this.items[i.key], { [f]: base });
    });
    this.undo.push(['items', prev]); this.compute();
    return { answer: `${its.length} item${its.length > 1 ? 's' : ''} changed. Budget ${this.money(this.budget.total)} (before ${this.money(before)}).`, items: its.slice(0, 10).map((i) => i.wbs + ' ' + (i.name || i.type)) };
  }
  undoLast() {
    const u = this.undo.pop(); if (!u) return { answer: 'Nothing to undo.' };
    if (u[0] === 'dur') { if (u[2] == null) delete this.durs[u[1]]; else this.durs[u[1]] = u[2]; }
    else Object.entries(u[1]).forEach(([k, v]) => { if (v == null) delete this.items[k]; else this.items[k] = v; });
    this.compute(); return { answer: 'Change undone. Budget ' + this.money(this.budget.total) + ', finish ' + E.iso(this.sched.finish) + '.' };
  }
  configure({ region, units, start }) {
    if (region) { const keep = this.settings.start; this.region = region === 'CO' ? 'CO' : 'US'; this.settings = E.defaultSettings(this.region); this.settings.start = keep; }
    if (units) this.settings.units = units;
    if (start) { if (!E.parseDate(start)) throw new Error('start must be YYYY-MM-DD'); this.settings.start = start; }
    if (this.loaded) this.compute();
    return this.loaded ? this.summary() : { answer: 'Saved; open a model to use it.' };
  }

  async exportExcel(path) {
    this.need();
    const B = this.budgetRows('items'), S = this.scheduleRows(), s = this.summary();
    const sheets = [
      { name: 'Summary', rows: [['New BIM 5D', ''], ['Models', s.models.map((m) => m.name).join(' + ')], ['Price base', s.price_base], ['Direct cost', this.budget.direct],
        ['General conditions', this.budget.gc], ['Overhead and profit', this.budget.ohp], ['Contingency', this.budget.cont], ['Total', this.budget.total],
        ['Start', s.schedule.start], ['Finish', s.schedule.finish], ['Working days', s.schedule.working_days]], fmt: { 1: 'money' }, head: 0, boldRows: [0, 7] },
      { name: 'Budget', rows: [['WBS', 'Item', 'Code', 'Quantity', 'Unit', 'Unit price', 'Total']].concat(this.budget.chapters.flatMap((c) =>
        [[c.wbs, c.name, '', '', '', '', c.total]].concat(c.items.map((i) => [i.wbs, i.name || i.type, i.code, this.q(i.qty, i.unit), this.unit(i.unit), +(i.price / E.unitFactor(i.unit, this.settings.units)).toFixed(2), i.total])))),
        fmt: { 3: 'qty', 5: 'money', 6: 'money' } },
      { name: 'Schedule', rows: [['ID', 'Activity', 'Days', 'Start', 'Finish', 'Critical', 'Float', 'Predecessors']].concat(S.map((a) => [a.id, a.activity, a.days, a.start, a.finish, a.critical ? 'yes' : '', a.float, a.predecessors])) },
      { name: 'Elements', rows: [['ID', 'Category', 'Type', 'Level', 'Material', 'Item', 'Quantity', 'Cost']].concat(this.els.map((e) => [e.id, catOf(e.cls), e.type || e.name, e.level, e.material, e.key || '', +(e.qty || 0).toFixed(3), +(e.cost || 0).toFixed(2)])),
        fmt: { 6: 'qty', 7: 'money' } },
    ];
    const blob = writeWorkbook(sheets);
    await writeFile(path, Buffer.from(await blob.arrayBuffer()));
    return { answer: `Saved ${path}: Summary, Budget (${B.length} items), Schedule (${S.length} activities), Elements (${this.els.length}).`, path };
  }
}
