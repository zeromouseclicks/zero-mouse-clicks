/* New BIM 5D engine: from measured model elements to a priced budget, a schedule with its critical path,
   and earned value at a cut-off date. Pure functions, no DOM: the page calls them and draws the results. */
import { REGIONS, CHAPTERS, CATALOG, BY_CODE, RULES, DN, steelKgPerM, STEEL_DENSITY } from './pricebook.js?v=3';
export { REGIONS, CHAPTERS, CATALOG, BY_CODE };

export const CH = Object.fromEntries(CHAPTERS.map((c) => [c.id, c]));
export const UNITS = { m: ['m', 'LF', 3.28084], m2: ['m²', 'SF', 10.7639], m3: ['m³', 'CY', 1.30795], kg: ['kg', 'lb', 2.20462], ea: ['ea', 'ea', 1], ls: ['ls', 'ls', 1] };
export const unitLabel = (u, sys) => (UNITS[u] || [u, u])[sys === 'imperial' ? 1 : 0];
export const unitFactor = (u, sys) => (sys === 'imperial' ? (UNITS[u] || [0, 0, 1])[2] : 1);
const IMP = { lf: 'm', ft: 'm', sf: 'm2', sqft: 'm2', ft2: 'm2', cy: 'm3', yd3: 'm3', lb: 'kg', lbs: 'kg', 'm²': 'm2', 'm³': 'm3', m2: 'm2', m3: 'm3', ml: 'm', und: 'ea', un: 'ea', u: 'ea', each: 'ea', ea: 'ea', kg: 'kg', m: 'm', gl: 'ls', ls: 'ls', lump: 'ls' };
/* a unit typed in a spreadsheet -> [metric unit, factor to turn a price per that unit into a price per metric unit] */
export function parseUnit(s) {
  const k = String(s || '').trim().toLowerCase().replace(/\.$/, '');
  const metric = IMP[k]; if (!metric) return null;
  const imperial = ['lf', 'ft', 'sf', 'sqft', 'ft2', 'cy', 'yd3', 'lb', 'lbs'].includes(k);
  return [metric, imperial ? UNITS[metric][2] : 1];
}

export function defaultSettings(region = 'US') {
  const r = REGIONS[region] || REGIONS.US;
  const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));    // next Monday
  return { region: r.id, currency: r.currency, units: r.units, daysPerWeek: r.daysPerWeek, start: iso(d), gc: r.gc, ohp: r.ohp, contingency: r.contingency,
    locationFactor: 1, allowances: true, overlap: 30, crews: Object.fromEntries(CHAPTERS.map((c) => [c.id, c.crews])) };
}

/* ---------- the price base: assemblies (generic, any model) ---------- */
export function sampleBase(region) {
  const col = region === 'CO' ? 'co' : 'us';
  const asm = {};
  CATALOG.forEach((a) => { asm[a.code] = { code: a.code, ch: a.ch, name: a.name, unit: a.unit, measure: a.measure, price: a[col], mat: a.mat, lab: a.lab, eq: a.eq, out: a.out, crew: a.crew,
    byDia: !!a.byDia, derived: !!a.derived, allowance: !!a.allowance, ffe: !!a.ffe, skip: a.skip || '', src: 'sample' }; });
  return { region, asm, items: {}, map: {}, name: REGIONS[region] ? REGIONS[region].name : region };
}
const priceAt = (p, dia) => Array.isArray(p) ? p[0] + p[1] * dia : p;

/* ---------- classification of one element ---------- */
export function familyType(name) { const n = String(name || ''); const i = n.lastIndexOf(':'); return (i > 0 && /^\d+$/.test(n.slice(i + 1)) ? n.slice(0, i) : n) || '(unnamed)'; }
export function classify(e) {
  const cls = String(e.cls || '').toUpperCase(), own = [e.type, e.name].join(' ').toLowerCase(), text = own + ' ' + String(e.material || '').toLowerCase();
  for (const r of RULES) {
    if (r.cls && !r.cls.includes(cls)) continue;
    if (r.re && !r.re.test(r.own ? own : text)) continue;
    return r.code;
  }
  return 'X.UNK';
}
const snapDN = (mm) => { let best = DN[0]; DN.forEach((d) => { if (Math.abs(d - mm) < Math.abs(best - mm)) best = d; }); return best; };
export function diameterOf(e) {
  const d = e.q.dims || [0, 0, 0]; const cls = String(e.cls).toUpperCase();
  const mm = (cls.includes('FITTING') ? d[2] : (d[1] + d[2]) / 2) * 1000;
  const m = /(\d+(?:\.\d+)?)\s*mm|(\d+(?:\.\d+)?(?:\s?\d\/\d)?)\s*(?:"|in\b)/i.exec(e.type || '');
  if (m && m[1]) return snapDN(+m[1]);
  return snapDN(Math.max(15, mm * 0.85));     // outside diameter -> nominal
}
/* thickness written in a type name (6", 12 in, 200 mm, 20 cm), in metres, or 0 */
export function thicknessOf(text) {
  const t = String(text || '');
  let m = /(?<![\d/.])(\d+(?:\.\d+)?)\s*(?:"|''|in\b|inch)/i.exec(t); if (m && +m[1] >= 2 && +m[1] <= 60) return +m[1] * 0.0254;
  m = /(?<![\d/.])(\d+(?:[.,]\d+)?)\s*mm\b/i.exec(t); if (m) { const v = +m[1].replace(',', '.'); if (v >= 50 && v <= 1500) return v / 1000; }
  m = /(?<![\d/.])(\d+(?:[.,]\d+)?)\s*cm\b/i.exec(t); if (m) { const v = +m[1].replace(',', '.'); if (v >= 5 && v <= 150) return v / 100; }
  return 0;
}
const FLAT = ['IFCSLAB', 'IFCROOF'], UPRIGHT = ['IFCWALL', 'IFCWALLSTANDARDCASE'];
/* the quantity of one element for a measure, in metric units */
export function qtyOf(e, measure, text) {
  const q = e.q || {}, d = q.dims || [0, 0, 0];
  switch (measure) {
    case 'count': return 1;
    case 'len': return q.len || d[0] || 0;
    case 'top': return q.top || 0;
    case 'side': return q.side || (d[0] * d[2]) || 0;
    case 'any': return Math.max(q.top || 0, q.side || 0);
    case 'vol': {
      // slabs and walls: area x the thickness written in the type (how an estimator measures them), else the solid volume
      const cls = String(e.cls || '').toUpperCase(), t = (FLAT.includes(cls) || UPRIGHT.includes(cls)) ? thicknessOf(e.type) : 0;
      if (t) { const a = FLAT.includes(cls) ? q.top : q.side; if (a > 0) return a * t; }
      const bb = d[0] * d[1] * d[2];
      return Math.min(q.vol || (q.box ? bb : 0), bb || Infinity);
    }
    case 'steel': { const k = steelKgPerM(text || e.type || ''); return k ? k * (q.len || d[0]) : (q.vol || 0) * STEEL_DENSITY; }
    case 'opening': return d[0] * d[1] || 0;
    case 'surf': return (q.len || d[0]) * 2 * (d[1] + d[2]);
    default: return 0;
  }
}

/* ---------- zones: levels grouped into floors the schedule can follow ---------- */
const ROOF = /roof|parapet|cubierta|azotea|terraza|penthouse|^r\s?\d|^t\.?o\.?\s|top of|mech(anical)? (pent|roof)|bulkhead/i;
export function zonesOf(elements) {
  const lv = new Map();
  elements.forEach((e) => { if (!e.level) return; const v = lv.get(e.level) || { name: e.level, elev: e.elev || 0, n: 0 }; v.n++; if (e.elev != null && isFinite(e.elev)) v.elev = e.elev; lv.set(e.level, v); });
  const levels = Array.from(lv.values()).sort((a, b) => a.elev - b.elev);
  const total = elements.length || 1, zones = [];
  let roof = false;
  levels.forEach((l) => {
    const cur = zones[zones.length - 1];
    if (!roof && ROOF.test(l.name) && zones.length) roof = true;
    if (roof) { if (!cur || !cur.roof) zones.push({ name: 'Roof', levels: [l.name], ns: [l.n], elev: l.elev, roof: true }); else { cur.levels.push(l.name); cur.ns.push(l.n); } return; }
    const gap = cur ? l.elev - cur.elev : 99;
    if (cur && (gap < 2.4 || (l.n / total < 0.015 && gap < 4))) { cur.levels.push(l.name); cur.ns.push(l.n); }
    else zones.push({ name: l.name, levels: [l.name], ns: [l.n], elev: l.elev });
  });
  zones.forEach((z, i) => {
    z.i = i; z.below = z.elev < -1.2;
    if (z.roof) return;
    const main = z.levels[z.ns.indexOf(Math.max(...z.ns))];
    z.name = z.levels.length === 1 ? main : z.levels.length === 2 ? z.levels.join(' + ') : main + ' (+' + (z.levels.length - 1) + ' levels)';
  });
  const byLevel = new Map(); zones.forEach((z) => z.levels.forEach((n) => byLevel.set(n, z.i)));
  return { zones, byLevel };
}

/* ---------- budget ---------- */
export function buildBudget(model, base, settings) {
  const sys = settings.units, lf = +settings.locationFactor || 1;
  const { zones, byLevel } = zonesOf(model.elements);
  const SITE = zones.length;                                   // zone index for site work and unlevelled elements
  const groups = new Map(), notes = [], base0 = (g) => base.asm[g.code];
  model.elements.forEach((e) => {
    const type = e.type || familyType(e.name);
    let code = base.map[type] || classify(e);
    if (!base.asm[code]) code = classify(e);
    const a = base.asm[code] || base.asm['X.UNK'];
    const dia = a.byDia ? diameterOf(e) : 0;
    const key = a.byDia ? type + ' · DN' + dia : type;
    const z = byLevel.has(e.level) ? byLevel.get(e.level) : SITE;
    let g = groups.get(key);
    if (!g) { g = { key, type, code, dia, cls: e.cls, els: [], qty: 0, zq: new Map(), assumed: !base.map[type] && /GWB$|FLR$|FIX$|FUR$/.test(code) }; groups.set(key, g); }
    const q = a.skip ? 0 : qtyOf(e, a.measure, type + ' ' + e.name);
    e.code = code; e.key = key; e.qty = q; e.zone = a.ch === 'SIT' ? SITE : z;
    g.els.push(e); g.qty += q; g.zq.set(e.zone, (g.zq.get(e.zone) || 0) + q);
  });
  // an element taller than its floor (multi-storey walls, curtain walls, columns) is spread over the floors it crosses, for the schedule
  const band = zones.map((z) => { const ys = []; model.elements.forEach((e) => { if (e.zone === z.i && e.q && e.q.h < 6) ys.push(e.q.y0); }); ys.sort((a, b) => a - b); return ys.length ? ys[Math.floor(ys.length * 0.2)] : null; });
  for (let i = 1; i < band.length; i++) if (band[i] == null || band[i] <= band[i - 1]) band[i] = band[i - 1] == null ? null : band[i - 1] + 3;
  if (zones.length > 1 && band[0] != null) groups.forEach((g) => {
    const a = base0(g); if (!a || a.measure === 'count' || a.skip) return;
    g.els.forEach((e) => {
      if (!e.q || e.zone == null || e.zone >= zones.length - 1 || !(e.q.h > 4.5)) return;
      const y0 = e.q.y0, y1 = e.q.y1, H = y1 - y0, parts = [];
      for (let k = e.zone; k < zones.length; k++) { const lo = Math.max(y0, k === e.zone ? -Infinity : band[k]), hi = Math.min(y1, k + 1 < zones.length ? band[k + 1] : Infinity); if (hi > lo) parts.push([k, (hi - lo) / H]); }
      if (parts.length < 2) return;
      g.zq.set(e.zone, g.zq.get(e.zone) - e.qty); parts.forEach(([k, f]) => g.zq.set(k, (g.zq.get(k) || 0) + e.qty * f));
    });
  });
  // items: one per model type (per diameter for pipes), with the assembly's price unless this model's own price was given
  const items = [];
  groups.forEach((g) => {
    const a = base.asm[g.code]; const own = base.items[g.key] || {};
    const it = { key: g.key, type: g.type, code: g.code, ch: a.ch, name: own.name || a.name, unit: a.unit, measure: a.measure,
      price: (own.price != null ? own.price : priceAt(a.price, g.dia)) * lf, mat: own.mat ?? a.mat, lab: own.lab ?? a.lab, eq: own.eq ?? a.eq, tra: own.tra ?? 0, out: own.out ?? a.out, crew: own.crew ?? a.crew,
      qty: g.qty, n: g.els.length, els: g.els, zq: g.zq, skip: a.skip, ffe: a.ffe, src: own.price != null ? 'model' : a.src, dia: g.dia, assumed: g.assumed && own.price == null, cls: g.cls };
    ownQty(it, own, g.els[0] ? g.els[0].zone : 0);
    if (!it.skip && it.qty <= 0) { it.zero = true; notes.push(g.key); }
    items.push(it);
  });
  // derived items: site preparation, excavation, foundations and systems not drawn in the model
  // floor area per zone: the largest of structural floors, floor finishes and rooms (rooms are net, so /0.88)
  // rooms: gross areas (area plans named "gross") are the floor area itself; otherwise rooms or other areas, net, so / 0.88
  const floorCodes = ['STR.SLB', 'STR.DCK'], finCodes = ['FIN.LAM', 'FIN.LVT', 'FIN.CPT', 'FIN.TIL', 'FIN.WOD', 'FIN.PCN', 'FIN.FLR'];
  const fl = zones.map(() => ({ slab: 0, fin: 0, gross: 0, room: 0, area: 0 }));
  model.elements.forEach((e) => { if (e.zone == null || !fl[e.zone] || !e.q) return; const t = e.q.top || 0, f = fl[e.zone];
    if (floorCodes.includes(e.code) && (e.q.dims ? e.q.dims[2] < 1.2 : true)) f.slab += t; else if (finCodes.includes(e.code)) f.fin += t;
    else if (String(e.cls).toUpperCase() === 'IFCSPACE') { const a = e.area > 0 ? e.area : t, n = (e.name || '') + ' ' + (e.type || ''); if (/gross|bruta|construida/i.test(n)) f.gross += a; else if (e.spaceKind === 'area') f.area += a; else f.room += a; } });
  const perZone = fl.map((f) => Math.max(f.slab, f.fin, f.gross || Math.max(f.room, f.area) / 0.88));
  let foot = Math.max(0, ...perZone.filter((a, i) => !zones[i].roof)) || 0;
  const gfa = perZone.reduce((s, a, i) => s + (zones[i].roof ? 0 : a), 0);
  const has = (pred) => items.some((i) => !i.skip && pred(i));
  const archi = items.filter((i) => ['WAL', 'DOR', 'ENV', 'FIN'].includes(i.ch) && !i.skip).reduce((s, i) => s + i.n, 0) > 20;
  const minElev = zones.length ? zones[0].elev : 0;
  const derived = [];
  const add = (code, qty, zq, why) => { const a = base.asm[code]; if (!a || !(qty > 0)) return; const own = base.items[code] || {};
    derived.push({ key: code, type: why, code, ch: a.ch, name: own.name || a.name, unit: a.unit, measure: a.measure, price: (own.price != null ? own.price : priceAt(a.price, 0)) * lf, mat: own.mat ?? a.mat, lab: own.lab ?? a.lab, eq: own.eq ?? a.eq, tra: own.tra ?? 0,
      out: own.out ?? a.out, crew: own.crew ?? a.crew, qty, n: 0, els: [], zq: zq || new Map([[0, qty]]), derived: true, allowance: a.allowance, src: own.price != null ? 'model' : a.src }); ownQty(derived[derived.length - 1], own, 0); };
  if (foot > 0 && (archi || has((i) => i.ch === 'STR'))) {
    add('GEN.PRE', foot, null, 'Footprint ' + foot.toFixed(0) + ' m² (largest floor of the model)');
    if (minElev < -1.2) { const z0 = zones[0]; const a0 = perZone[0] || foot; add('SUB.EXC', a0 * (-minElev + 0.6), null, 'Lowest level ' + z0.name + ' at ' + minElev.toFixed(2) + ' m: ' + a0.toFixed(0) + ' m² × ' + (-minElev + 0.6).toFixed(2) + ' m'); }
    if (!has((i) => i.ch === 'SUB')) add('SUB.FDN', foot, null, 'No footings or piles in the model: allowance on the footprint');
  }
  if (settings.allowances && archi && gfa > 0) {
    // parking and other below-grade floors need far less HVAC, power and plumbing than occupied floors (ventilation, lighting, drains), the same sprinklers
    const PARK = /park|garage|garaje|parqueadero|s[oó]tano|basement|cellar/i;
    const lowUse = zones.map((z) => !z.roof && (z.below || PARK.test(z.levels.join(' '))));
    const FAC = { 'MEP.AHV': 0.3, 'MEP.AEL': 0.45, 'MEP.APL': 0.25, 'MEP.AFP': 1 };
    const allow = (code, why) => {
      const zq = new Map(zones.map((z, i) => [i, z.roof ? 0 : perZone[i] * (lowUse[i] ? FAC[code] : 1)])); const q = Array.from(zq.values()).reduce((a, b) => a + b, 0);
      const low = zones.filter((z, i) => lowUse[i]).map((z) => z.name);
      add(code, q, zq, 'Gross floor area ' + gfa.toFixed(0) + ' m²' + (low.length && FAC[code] < 1 ? ', ' + low.join(', ') + ' at ' + Math.round(FAC[code] * 100) + '% (parking or below grade)' : '') + ' · ' + why);
    };
    if (!has((i) => /^MEP\.(DCT|AIR|DFT|EQ)$/.test(i.code))) allow('MEP.AHV', 'no ducts or air terminals in the model');
    if (!has((i) => /^MEP\.(ELE|CBL)$/.test(i.code))) allow('MEP.AEL', 'no electrical distribution in the model');
    if (!has((i) => /^MEP\.(P|PFT)/.test(i.code))) allow('MEP.APL', 'no piping in the model');
    allow('MEP.AFP', 'sprinklers are rarely modelled');
  }
  const all = items.concat(derived);
  all.forEach((i) => { i.total = i.skip ? 0 : i.qty * i.price; });
  // chapters and numbering
  const chapters = CHAPTERS.map((c) => ({ ...c, items: all.filter((i) => i.ch === c.id && !i.skip).sort((a, b) => a.code.localeCompare(b.code) || b.total - a.total) })).filter((c) => c.items.length);
  chapters.forEach((c, ci) => { c.wbs = String(ci + 1); c.total = c.items.reduce((s, i) => s + i.total, 0); c.items.forEach((i, k) => { i.wbs = c.wbs + '.' + (k + 1); }); });
  const direct = chapters.reduce((s, c) => s + c.total, 0);
  const gc = direct * (+settings.gc || 0) / 100, ohp = (direct + gc) * (+settings.ohp || 0) / 100, cont = (direct + gc + ohp) * (+settings.contingency || 0) / 100;
  const skipped = all.filter((i) => i.skip);
  return { zones, site: SITE, items: all, chapters, direct, gc, ohp, cont, total: direct + gc + ohp + cont, gfa, foot,
    review: skipped.filter((i) => i.skip === 'review'), included: skipped.filter((i) => i.skip === 'included'), excluded: skipped.filter((i) => i.skip === 'excluded'), zeroQty: items.filter((i) => i.zero) };
}

/* a quantity typed by the person replaces the measured one; it is spread over the floors like the measured one */
function ownQty(it, own, z0) {
  if (own.qty == null || it.skip || !(+own.qty >= 0)) return;
  const q = +own.qty, k = it.qty > 0 ? q / it.qty : 0;
  it.qtyM = it.qty; it.qty = q; it.qtyOwn = true;
  it.zq = k ? new Map(Array.from(it.zq, ([z, v]) => [z, v * k])) : new Map([[z0 == null ? 0 : z0, q]]);
}

/* ---------- schedule: activities per chapter and zone, finish-to-start logic, critical path ---------- */
const FLOOR_CH = ['STR', 'WAL', 'ENV', 'MEP', 'FIN', 'DOR'];
export function buildSchedule(budget, settings) {
  const Z = budget.zones, acts = [], byKey = new Map();
  const ov = Math.max(0, Math.min(100, +settings.overlap || 0)) / 100;
  const durOf = (items, ch, z) => {   // crew-days per trade (assembly), the longest trade plus a share of the others, over the chapter's crews
    const cd = new Map(); let cost = 0;
    items.forEach((i) => { const q = z == null ? i.qty : (i.zq.get(z) || 0); if (!q) return; cost += q * i.price; if (i.out > 0) cd.set(i.code, (cd.get(i.code) || 0) + q / i.out); });
    const v = Array.from(cd.values()); if (!v.length) return { d: 0, cost };
    const mx = Math.max(...v), rest = v.reduce((s, x) => s + x, 0) - mx;
    const crews = Math.max(1, +(settings.crews && settings.crews[ch]) || CH[ch].crews || 1);
    return { d: Math.max(2, Math.ceil((mx + ov * rest) / crews)), cost };
  };
  const chItems = (ch) => budget.items.filter((i) => i.ch === ch && !i.skip);
  const mk = (key, ch, z, name, dur, cost, items) => { const a = { key, ch, z, name, dur, cost, items, preds: [], virtual: false }; acts.push(a); byKey.set(key, a); return a; };
  // site preparation and earthwork
  const gen = chItems('GEN'), sub = chItems('SUB');
  const pre = durOf(gen, 'GEN'); mk('GEN', 'GEN', null, 'Site preparation and mobilisation', pre.cost > 0 ? Math.max(5, pre.d) : 0, pre.cost, gen);
  const exc = sub.filter((i) => i.code === 'SUB.EXC'), fdn = sub.filter((i) => i.code !== 'SUB.EXC');
  const de = durOf(exc, 'SUB'); const aE = mk('EXC', 'SUB', null, 'Excavation', de.d, de.cost, exc); aE.preds.push('GEN');
  const df = durOf(fdn, 'SUB'); const aF = mk('FDN', 'SUB', null, 'Foundations', df.d, df.cost, fdn); aF.preds.push('EXC');
  // floor by floor
  Z.forEach((z) => FLOOR_CH.forEach((ch) => { const it = chItems(ch); const r = durOf(it, ch, z.i); mk(ch + z.i, ch, z.i, CH[ch].name + ' · ' + z.name, r.d, r.cost, it); }));
  const last = Z.length - 1, up = (i) => Math.min(i + 1, last);
  Z.forEach((z) => {
    const i = z.i, P = (ch, k) => byKey.get(ch + k).preds;
    P('STR', i).push(i ? 'STR' + (i - 1) : 'FDN');
    P('WAL', i).push('STR' + up(i)); if (i) P('WAL', i).push('WAL' + (i - 1));
    P('ENV', i).push('STR' + up(i)); if (i) P('ENV', i).push('ENV' + (i - 1));
    P('MEP', i).push('WAL' + i); if (i) P('MEP', i).push('MEP' + (i - 1));
    P('FIN', i).push('MEP' + i, 'ENV' + i); if (i) P('FIN', i).push('FIN' + (i - 1));
    P('DOR', i).push('FIN' + i); if (i) P('DOR', i).push('DOR' + (i - 1));
  });
  // sitework, with whatever else stands in the site zone (café furniture, a garden wall): no floor activity would build it
  const inSite = (i) => (budget.site == null ? 0 : i.zq.get(budget.site) || 0);
  const out = FLOOR_CH.flatMap(chItems).filter((i) => inSite(i) > 0), sit = chItems('SIT').concat(out);
  const ds = durOf(chItems('SIT').concat(out.map((i) => ({ ...i, qty: inSite(i) }))), 'SIT');
  const aS = mk('SIT', 'SIT', budget.site, 'Sitework and landscaping', ds.d, ds.cost, sit); aS.preds.push(Z.length ? 'ENV' + last : 'FDN', Z.length ? 'STR' + last : 'FDN');
  const end = mk('END', '', null, 'Handover', 0, 0, []); end.preds.push('SIT', ...Z.map((z) => 'DOR' + z.i), ...Z.map((z) => 'FIN' + z.i));
  if (!Z.length) end.preds.push('FDN');
  // durations typed by the person (working days) replace the computed ones
  const dov = settings.durOv || {};
  acts.forEach((a) => { a.durCalc = a.dur; const d = dov[a.key]; if (d != null && a.key !== 'END' && +d >= 0) { a.dur = Math.round(+d); a.durOwn = true; } });
  acts.forEach((a) => { if (!(a.dur > 0) && a.key !== 'END' && !a.durOwn) { a.dur = 0; a.virtual = true; } });
  // CPM in working days (day 0 = the start date), in topological order
  acts.forEach((a) => { a.succ = []; a.np = 0; });
  acts.forEach((a) => a.preds.forEach((p) => { const b = byKey.get(p); if (b) { b.succ.push(a); a.np++; } }));
  const order = [], queue = acts.filter((a) => !a.np);
  while (queue.length) { const a = queue.shift(); order.push(a); a.succ.forEach((s) => { if (--s.np === 0) queue.push(s); }); }
  if (order.length !== acts.length) throw new Error('The schedule logic has a loop.');
  order.forEach((a) => { a.es = 0; a.preds.forEach((p) => { const b = byKey.get(p); if (b) a.es = Math.max(a.es, b.ef); }); a.ef = a.es + a.dur; });
  const T = Math.max(...acts.map((a) => a.ef));
  for (let k = order.length - 1; k >= 0; k--) { const a = order[k]; a.lf = a.succ.length ? Math.min(...a.succ.map((s) => s.ls)) : T; a.ls = a.lf - a.dur; a.tf = a.ls - a.es; a.crit = a.tf === 0; }
  // visible activities only, numbered; real predecessors (through the empty ones)
  const real = (k, seen = new Set()) => { const b = byKey.get(k); if (!b || seen.has(k)) return []; seen.add(k); return b.virtual ? b.preds.flatMap((p) => real(p, seen)) : [b]; };
  const shown = acts.filter((a) => !a.virtual);
  shown.forEach((a, k) => { a.id = k + 1; a.wbs = String(k + 1); });
  shown.forEach((a) => { const ps = new Map(); a.preds.forEach((p) => real(p).forEach((b) => ps.set(b.key, b))); a.pred = Array.from(ps.values()); });
  const cal = calendar(settings);
  shown.forEach((a) => { a.start = cal.date(a.es); a.finish = cal.date(Math.max(a.es, a.ef - 1)); });
  // which activity builds each element (4D), and its order inside the activity (bottom to top)
  const elAct = new Map();
  shown.forEach((a) => {
    if (a.key === 'END') return;
    const els = [];
    a.items.forEach((i) => i.els.forEach((e) => { if (i.ch === 'SIT' ? a.key === 'SIT' : (a.z == null || e.zone === a.z)) els.push(e); }));
    els.sort((x, y) => ((x.q && x.q.y0) || 0) - ((y.q && y.q.y0) || 0));
    els.forEach((e, k) => elAct.set(e.id, { a, r: (k + 0.5) / els.length }));
    a.n = els.length;
  });
  return { acts: shown, all: acts, T, cal, elAct, start: settings.start, finish: cal.date(Math.max(0, T - 1)) };
}

/* working-day calendar: day index <-> date (Monday to Friday, or to Saturday) */
export function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function parseDate(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
export function calendar(settings) {
  const dpw = Math.max(5, Math.min(7, +settings.daysPerWeek || 5));
  const work = (d) => { const w = d.getDay(); return dpw === 7 || (w !== 0 && (dpw === 6 || w !== 6)); };
  const s0 = parseDate(settings.start) || new Date(); while (!work(s0)) s0.setDate(s0.getDate() + 1);
  const cache = [new Date(s0)];
  const date = (n) => { n = Math.max(0, Math.floor(n)); while (cache.length <= n) { const d = new Date(cache[cache.length - 1]); do d.setDate(d.getDate() + 1); while (!work(d)); cache.push(d); } return cache[n]; };
  const dayOf = (d) => { if (typeof d === 'string') d = parseDate(d); if (!d || d < s0) return 0; let lo = 0, hi = 1; while (date(hi) <= d) hi *= 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (date(m) <= d) lo = m; else hi = m - 1; } return lo + 1; };  // working days completed by the end of d
  return { date, dayOf, dpw, start: s0 };
}

/* ---------- earned value at a cut-off ---------- */
export function planPct(a, t) { if (a.dur <= 0) return t >= a.es ? 1 : 0; return Math.max(0, Math.min(1, (t - a.es) / a.dur)); }
export function evm(schedule, progress, statusDate, filter) {
  const t = schedule.cal.dayOf(statusDate);
  // until someone types a progress figure, nothing is "late": the project simply has no status yet
  const none = !Object.keys(progress || {}).some((k) => { const p = progress[k]; return p && ((p.pct != null && p.pct !== '') || (p.ac != null && p.ac !== '')); });
  const rows = schedule.acts.filter((a) => a.cost > 0 && (!filter || filter(a))).map((a) => {
    const p = progress[a.key] || {}; const pp = planPct(a, t), pr = p.pct != null ? Math.max(0, Math.min(100, +p.pct)) / 100 : 0;
    const pv = a.cost * pp, ev = a.cost * pr, ac = p.ac != null && p.ac !== '' ? +p.ac : (pr ? null : 0);
    return { a, bac: a.cost, pp, pr, pv, ev, ac, spi: pv && !none ? ev / pv : null, cpi: ac ? ev / ac : null, late: !none && pr + 0.0001 < pp, lateBy: a.cost * (pp - pr) };
  });
  const S = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const bac = S('bac'), pv = S('pv'), ev = S('ev'), ac = S('ac');
  const spi = pv && !none ? ev / pv : null, cpi = ac ? ev / ac : null;
  return { t, rows, none, bac, pv, ev, ac, spi, cpi, eac: cpi ? bac / cpi : null, vac: cpi ? bac - bac / cpi : null,
    pctPlan: bac ? pv / bac : 0, pctReal: bac ? ev / bac : 0, forecastDays: spi ? Math.round(schedule.T / spi) : null, missingAc: rows.filter((r) => r.pr > 0 && r.ac == null).length };
}
/* planned value curve over the whole project, by week */
export function pvCurve(schedule, filter, step) {
  step = step || schedule.cal.dpw; const acts = schedule.acts.filter((a) => a.cost > 0 && (!filter || filter(a)));
  const pts = []; for (let t = 0; t <= schedule.T + step; t += step) { const tt = Math.min(t, schedule.T); pts.push([tt, acts.reduce((s, a) => s + a.cost * planPct(a, tt), 0)]); if (tt === schedule.T) break; }
  return pts;
}

/* example progress at a cut-off date: clearly an example, so the control and dashboard views have something to show until the user types theirs */
export function sampleProgress(schedule, statusDate) {
  const t = schedule.cal.dayOf(statusDate), out = {};
  const h = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return ((x >>> 0) % 1000) / 1000; };
  schedule.acts.forEach((a) => {
    if (!(a.cost > 0)) return;
    const pp = planPct(a, t); if (pp <= 0) { out[a.key] = { pct: 0, ac: 0 }; return; }
    const r = h(a.key), r2 = h(a.key + 'c');
    let pr = pp >= 1 ? (r < .7 ? 1 : .72 + r * .3) : Math.max(0, Math.min(1, pp * (.62 + r * .5)));
    pr = Math.round(pr * 100) / 100;
    out[a.key] = { pct: Math.round(pr * 100), ac: Math.round(a.cost * pr * (.93 + r2 * .15)) };
  });
  return out;
}

/* ---------- unit price analysis (APU) for one item ---------- */
export function apu(item, settings) {
  const hrs = item.out > 0 ? item.crew * 8 / item.out : 0;
  return { mat: item.price * item.mat, lab: item.price * item.lab, eq: item.price * item.eq, tra: item.price * (item.tra || 0), hrs, crewDays: item.out > 0 ? item.qty / item.out : 0 };
}
