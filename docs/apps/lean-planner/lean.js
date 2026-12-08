/* Gantt -> Lean / Last Planner: reading and transformation logic.
   Everything runs in the browser; nothing is uploaded.
   Exposes window.Lean = { readFile, analyse, takt, ... } */
(function () {
'use strict';

/* ---------- days: integer day numbers (UTC), so time zones never shift a date ---------- */
const DAY = 86400000;
const dayOf = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
const toDate = dn => new Date(dn * DAY);
const iso = dn => toDate(dn).toISOString().slice(0, 10);
const weekday = dn => (toDate(dn).getUTCDay()); // 0 Sun .. 6 Sat
const mondayOf = dn => dn - ((weekday(dn) + 6) % 7);
const excelDay = serial => Math.floor(serial) - 25569; // Excel serial -> unix day

class Calendar {
  constructor(from, to, workdays) {
    this.work = new Set(workdays || [1, 2, 3, 4, 5]);
    this.from = from - 60; this.to = to + 800;
    this.idxArr = []; this.days = [];
    let k = 0;
    for (let d = this.from; d <= this.to; d++) {
      this.idxArr.push(k);
      if (this.work.has(weekday(d))) { this.days.push(d); k++; }
    }
  }
  isWork(d) { return this.work.has(weekday(d)); }
  // working-day index of a day (a non-working day maps to the next working day)
  idx(d) { d = Math.max(this.from, Math.min(this.to, d)); return this.idxArr[d - this.from]; }
  day(i) { i = Math.max(0, Math.min(this.days.length - 1, Math.round(i))); return this.days[i]; }
  // working days from a to b inclusive
  span(a, b) { if (b < a) return 0; return this.idx(b + 1) - this.idx(a); }
}

/* ---------- small text helpers ---------- */
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

/* ---------- dates and durations as people type them ---------- */
const MONTHS = { ene: 1, jan: 1, janv: 1, feb: 2, fev: 2, fevr: 2, mar: 3, mars: 3, abr: 4, apr: 4, avr: 4, may: 5, mai: 5,
  jun: 6, juin: 6, jul: 7, juil: 7, ago: 8, aug: 8, aou: 8, sep: 9, sept: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
function parseDay(v, dmy) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v > 1000 && v < 120000 ? excelDay(v) : null;
  let s = fold(v).replace(/^(lun|mar|mie|jue|vie|sab|dom|mon|tue|wed|thu|fri|sat|sun|lu|ma|me|je|ve|sa|di)[a-z]*\.?,?\s+/, '');
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return dayOf(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (m) {
    let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
    let d = dmy ? a : b, mo = dmy ? b : a;
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    return dayOf(y, mo, d);
  }
  m = s.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)\.?\s+(?:de\s+)?(\d{2,4})/); // 1 feb 2027
  if (m && MONTHS[m[2].slice(0, 4)] || m && MONTHS[m[2].slice(0, 3)]) {
    let y = +m[3]; if (y < 100) y += 2000;
    return dayOf(y, MONTHS[m[2].slice(0, 4)] || MONTHS[m[2].slice(0, 3)], +m[1]);
  }
  m = s.match(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{2,4})/); // Feb 1, 2027
  if (m && (MONTHS[m[1].slice(0, 3)])) {
    let y = +m[3]; if (y < 100) y += 2000;
    return dayOf(y, MONTHS[m[1].slice(0, 3)], +m[2]);
  }
  const t = Date.parse(v);
  return isNaN(t) ? null : Math.round(t / DAY);
}
// "8 días", "8d", "8 days", "2 sem", "1.5 wks", "16 h", "0 días?" -> working days
function parseDur(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  const s = fold(v).replace(',', '.');
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*([a-z]*)/);
  if (!m) return null;
  const n = +m[1], u = m[2];
  if (/^(s|sem|w|wk|week)/.test(u)) return n * 5;
  if (/^(h|hr|hora|hour)/.test(u)) return n / 8;
  if (/^(me|mo|mes|month|mois)/.test(u)) return n * 20;
  if (/^(min)/.test(u)) return n / 480;
  return n;
}
// MS Project predecessor text: "12;15CC+2 días;7FF-1d" / "12SS+2 days" / "12DD" (fr) ...
function parsePreds(v) {
  if (v == null || v === '') return [];
  return String(v).split(/[;,]/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = fold(x).match(/^(\d+)\s*(fc|fs|cc|ss|ff|cf|sf|dd|fd|df)?\s*([+-]\s*\d+(?:\.\d+)?\s*[a-z]*)?/);
    if (!m) return null;
    const ty = { fc: 'FS', fs: 'FS', fd: 'FS', cc: 'SS', ss: 'SS', dd: 'SS', ff: 'FF', cf: 'SF', sf: 'SF', df: 'SF' }[m[2] || 'fs'];
    return { id: +m[1], type: ty, lag: m[3] ? parseDur(m[3].replace(/\s/g, '')) || 0 : 0 };
  }).filter(Boolean);
}

/* ---------- CSV ---------- */
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

/* ---------- ZIP (read: stored/deflate via DecompressionStream; write: stored) ---------- */
async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const files = {}; const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    const lnlen = dv.getUint16(off + 26, true), lxlen = dv.getUint16(off + 28, true);
    const data = u8.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    files[name] = { method, data };
    p += 46 + nlen + xlen + clen;
  }
  return {
    names: Object.keys(files),
    async text(name) {
      const f = files[name]; if (!f) return null;
      if (f.method === 0) return dec.decode(f.data);
      const ds = new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(ds).text();
    }
  };
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(entries) { // [{name, text}] -> Blob (stored, no compression)
  const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
  for (const e of entries) {
    const name = enc.encode(e.name), data = enc.encode(e.text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(h, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
    c.setUint32(42, off, true);
    central.push(c, name);
    off += 30 + name.length + data.length;
  }
  const csize = central.reduce((s, x) => s + x.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------- XLSX read (first sheet with data) ---------- */
async function readXLSX(buf) {
  const z = await unzip(buf);
  const P = s => new DOMParser().parseFromString(s, 'application/xml');
  const shared = [];
  const ss = await z.text('xl/sharedStrings.xml');
  if (ss) for (const si of P(ss).getElementsByTagName('si')) shared.push([...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
  const wb = P(await z.text('xl/workbook.xml'));
  const rels = P(await z.text('xl/_rels/workbook.xml.rels'));
  const target = {};
  for (const r of rels.getElementsByTagName('Relationship')) target[r.getAttribute('Id')] = r.getAttribute('Target');
  const sheets = [...wb.getElementsByTagName('sheet')];
  let best = null;
  for (const sh of sheets) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let path = target[rid] || ''; path = path.replace(/^\//, ''); if (!path.startsWith('xl/')) path = 'xl/' + path;
    const xml = await z.text(path); if (!xml) continue;
    const doc = P(xml); const rows = [];
    for (const r of doc.getElementsByTagName('row')) {
      const ri = +r.getAttribute('r') - 1 || rows.length; const row = [];
      for (const c of r.getElementsByTagName('c')) {
        const ref = c.getAttribute('r') || ''; let col = 0;
        for (const ch of ref.replace(/\d+/g, '')) col = col * 26 + ch.charCodeAt(0) - 64;
        const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0];
        let val = v ? v.textContent : '';
        if (t === 's') val = shared[+val] || '';
        else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
        else if (t !== 'str' && t !== 'b' && val !== '' && !isNaN(+val)) val = +val;
        row[(col || row.length + 1) - 1] = val;
      }
      rows[ri] = row;
    }
    const filled = rows.filter(Boolean).map(r => Array.from(r, x => x == null ? '' : x));
    if (!best || filled.length > best.length) best = filled;
    if (filled.length > 5) break;
  }
  return best || [];
}
function writeXLSX(sheets) { // [{name, rows:[[...]]}] -> Blob
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const files = [];
  files.push({ name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>' });
  files.push({ name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
  files.push({ name: 'xl/workbook.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    sheets.map((s, i) => `<sheet name="${esc(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>' });
  files.push({ name: 'xl/_rels/workbook.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + '</Relationships>' });
  sheets.forEach((s, i) => {
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => {
      const ref = col(ci) + (ri + 1);
      if (v == null || v === '') return '';
      if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('') + '</row>').join('');
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>` });
  });
  return zip(files);
}

/* ---------- MS Project XML (MSPDI) ---------- */
function readMSPDI(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('xml');
  const kid = (el, tag) => { for (const c of el.children) if (c.localName === tag) return c.textContent; return null; };
  const root = doc.documentElement;
  const mpd = +(kid(root, 'MinutesPerDay') || 480);
  const dur = s => { // PT40H0M0S / P2DT4H...
    if (!s) return null; const m = s.match(/P(?:(\d+)D)?T?(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?/);
    if (!m) return null; return (+(m[1] || 0) * mpd + +(m[2] || 0) * 60 + +(m[3] || 0) + +(m[4] || 0) / 60) / mpd;
  };
  const day = s => s ? parseDay(s.slice(0, 10)) : null;
  const tasksEl = [...doc.getElementsByTagName('Task')];
  const res = {}; for (const r of doc.getElementsByTagName('Resource')) res[kid(r, 'UID')] = kid(r, 'Name');
  const asg = {};
  for (const a of doc.getElementsByTagName('Assignment')) {
    const t = kid(a, 'TaskUID'), r = res[kid(a, 'ResourceUID')];
    if (r) (asg[t] = asg[t] || []).push(r);
  }
  const tasks = [];
  for (const el of tasksEl) {
    const lvl = +(kid(el, 'OutlineLevel') || 1);
    if (lvl === 0 || kid(el, 'IsNull') === '1') continue;
    const name = kid(el, 'Name'); if (!name) continue;
    const preds = [];
    for (const pl of el.children) if (pl.localName === 'PredecessorLink') {
      const ty = ['FF', 'FS', 'SF', 'SS'][+(kid(pl, 'Type') || 1)] || 'FS';
      preds.push({ uid: kid(pl, 'PredecessorUID'), type: ty, lag: +(kid(pl, 'LinkLag') || 0) / 4800 });
    }
    tasks.push({
      uid: kid(el, 'UID'), name: clean(name), level: lvl, wbs: kid(el, 'WBS') || kid(el, 'OutlineNumber'),
      start: day(kid(el, 'Start')), finish: day(kid(el, 'Finish')), dur: dur(kid(el, 'Duration')),
      summary: kid(el, 'Summary') === '1', milestone: kid(el, 'Milestone') === '1',
      pct: +(kid(el, 'PercentComplete') || 0), res: (asg[kid(el, 'UID')] || []).join(', '), preds
    });
  }
  return { name: kid(root, 'Title') || kid(root, 'Name') || '', status: day(kid(root, 'StatusDate')), tasks, source: 'MS Project XML' };
}

/* ---------- flat table (CSV / Excel) ---------- */
const COLS = {
  id: /^(id|#|n[o°º]?\.?|num|numero|item|ítem|uid|unique id|id unico)$/,
  name: /^(nombre|nombre de (la )?tarea|tarea|actividad|actividades|descripcion|name|task|task name|activity|activity name|description|nom|nom de la tache|tache|activite)$/,
  start: /^(comienzo|inicio|fecha (de )?inicio|start|start date|begin|debut|date de debut)$/,
  finish: /^(fin|final|fecha (de )?fin(al)?|finish|finish date|end|end date|terminacion|date de fin)$/,
  dur: /^(duracion|duration|dur\.?|dias|days|duree)$/,
  preds: /^(predecesoras|predecesores|predecesor|predecessors|predecessor|antecesoras|predecesseurs|pred\.?)$/,
  level: /^(nivel de esquema|nivel|outline level|level|niveau hierarchique|niveau)$/,
  wbs: /^(edt|wbs|numero de esquema|outline number|codigo|code|uap)$/,
  res: /^(nombres de (los )?recursos|recursos|recurso|responsable|resource names|resources|resource|responsible|contratista|subcontratista|contractor|trade|ressources)$/,
  loc: /^(zona|ubicacion|piso|nivel de obra|sector|location|zone|area|floor|level of building|emplacement|etage)$/,
  pct: /^(% completado|% completo|% avance|avance|% complete|percent complete|complete|% achevé|% acheve)$/,
  summary: /^(resumen|summary|tarea de resumen|recapitulative)$/,
};
function readTable(rows) {
  // header = first row in the first 15 that names a task column and a date or duration column
  let h = -1, map = {};
  for (let r = 0; r < Math.min(15, rows.length); r++) {
    const m = {};
    rows[r].forEach((c, i) => {
      const f = fold(c).replace(/\s*\(.*\)$/, '');
      for (const k in COLS) if (m[k] == null && COLS[k].test(f)) { m[k] = i; break; }
    });
    if (m.name != null && (m.start != null || m.dur != null)) { h = r; map = m; break; }
  }
  if (h < 0) throw new Error('columns');
  // date order: if any start text has a first number > 12 it is day/month; Spanish/French headers also mean day/month
  const hdr = rows[h].map(fold).join(' ');
  let dmy = /comienzo|inicio|nombre|debut|tache|fin\b/.test(hdr);
  for (let r = h + 1; r < rows.length; r++) {
    const v = rows[r][map.start]; const m = typeof v === 'string' && v.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-]\d{2,4}/);
    if (m) { if (+m[1] > 12) { dmy = true; break; } if (+m[2] > 12) { dmy = false; break; } }
  }
  const tasks = [];
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r]; const g = k => map[k] == null ? '' : row[map[k]];
    const name = clean(g('name')); if (!name) continue;
    const start = parseDay(g('start'), dmy), finish = parseDay(g('finish'), dmy);
    const dur = parseDur(g('dur'));
    let lvl = +g('level') || 0;
    if (!lvl && g('wbs')) lvl = String(g('wbs')).split('.').filter(Boolean).length;
    const id = g('id') !== '' ? String(g('id')).trim() : String(tasks.length + 1);
    tasks.push({
      uid: id, name, level: lvl || 1, wbs: String(g('wbs') || ''), start, finish, dur,
      summary: /^(si|sí|yes|1|true|oui)$/i.test(String(g('summary'))), milestone: dur === 0,
      pct: parseFloat(String(g('pct')).replace(',', '.')) || 0, res: clean(g('res')), locText: clean(g('loc')),
      preds: parsePreds(g('preds')).map(p => ({ uid: String(p.id), type: p.type, lag: p.lag }))
    });
  }
  // summary = a task followed by a deeper one
  tasks.forEach((t, i) => { if (tasks[i + 1] && tasks[i + 1].level > t.level) t.summary = true; });
  // a percentage in 0..1 (Excel "%" cells)
  if (tasks.every(t => t.pct <= 1)) tasks.forEach(t => t.pct *= 100);
  return { name: '', status: null, tasks, source: 'table' };
}

async function readFile(file) {
  const name = (file.name || '').toLowerCase();
  if (/\.mpp$/.test(name)) throw new Error('mpp');
  if (/\.(xlsx|xlsm)$/.test(name)) return readTable(await readXLSX(await file.arrayBuffer()));
  if (/\.xls$/.test(name)) throw new Error('xls');
  const text = await file.text();
  if (/^\s*(<\?xml|<Project)/.test(text)) return readMSPDI(text);
  return readTable(parseCSV(text));
}

/* ---------- reading the structure: location (zone) and trade of every task ---------- */
const LOC_WORDS = 'piso|pisos|nivel|planta|level|floor|storey|story|lvl|torre|tower|bloque|block|bldg|edificio|building|zona|zone|sector|area|sotano|basement|etapa|stage|apto|apartamento|apartment|unit|unidad|eje|axis|niveau|etage|batiment|casa|house|lote|lot|modulo|module|fase|phase|tramo|section|seccion|frente|nave|bay|vano';
const LOC_RE = new RegExp('(?:^|[^a-z0-9])(' + LOC_WORDS + ')\\s*(?:n[o°º.]*\\s*)?[-#:.]?\\s*([a-z]?\\d{1,3}[a-z]?|[ivx]{1,4}(?![a-z])|[a-h](?![a-z]))(?![a-z0-9])', 'i');
const SHORT_RE = /(?:^|[^a-z0-9])([pnl])-?(\d{1,2})(?![a-z0-9])/i;
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const SHORT_WORD = { p: 'piso', n: 'nivel', l: 'level' };
function findLoc(name) {
  const f = fold(name);
  let m = f.match(LOC_RE), word, code, at, len;
  if (m) { word = m[1]; code = m[2]; at = m.index + m[0].indexOf(m[1]); len = m[0].length - (m[0].indexOf(m[1])); }
  else if ((m = f.match(SHORT_RE))) { word = SHORT_WORD[m[1].toLowerCase()]; code = m[2]; at = m.index + m[0].indexOf(m[1]); len = m[0].length - m[0].indexOf(m[1]); }
  else return null;
  const neg = /sotano|basement/.test(word) ? -1 : 1;
  let n = ROMAN[code] || parseInt(code.replace(/^[a-z]/, ''), 10);
  if (isNaN(n)) n = code.charCodeAt(0) - 96;
  const label = clean(String(name).substr(at, len)).replace(/^\w/, c => c.toUpperCase());
  return { key: word.slice(0, 3) + ':' + code, label, order: neg * n, at, len };
}
const STRIP = /^[\s\-–—:,.;/()]+|[\s\-–—:,.;/(]+$|\s+(en|de|del|la|el|in|on|at|of|the|du|des|au)$/gi;
function tradeOf(name, loc) {
  let s = String(name);
  if (loc) s = s.slice(0, loc.at) + ' ' + s.slice(loc.at + loc.len);
  for (let k = 0; k < 3; k++) s = s.replace(STRIP, '');
  s = clean(s.replace(/\(\s*\)/g, ''));
  return /[a-záéíóúñ]{3,}/i.test(s) ? s : '';
}

const LONG_LEAD = /ventan|window|fenetre|ascensor|elevator|lift|ascenseur|carpinter|cocina|kitchen|cabinet|joinery|menuiser|enchap|ceram|porcelan|tile|tiling|carrel|aparato|fixture|sanitar|appareil|fachad|facade|muro cortina|curtain wall|vidrio|glass|glazing|piso laminado|madera|wood|parquet|equipo|equipment|transformador|planta electrica|generator|bomba|pump|hvac|chiller|ducto|duct|tableros?|switchgear/;
const STRUCT = /estructur|structur|losa|slab|concret|hormigon|beton|columna|column|formaleta|formwork|encofr|placa|dalle/;

function analyse(raw, opts) {
  opts = opts || {};
  const tasks = raw.tasks.filter(t => t.name).map(t => Object.assign({}, t)); // raw stays untouched: analyse can run again
  // parents from outline levels
  const stack = [];
  for (const t of tasks) {
    while (stack.length && stack[stack.length - 1].level >= t.level) stack.pop();
    t.parent = stack.length ? stack[stack.length - 1] : null;
    t.path = stack.slice();
    if (t.summary) stack.push(t);
  }
  const leaves = tasks.filter(t => !t.summary);
  // dates: fill gaps from duration
  let lo = Infinity, hi = -Infinity;
  for (const t of tasks) { if (t.start != null) lo = Math.min(lo, t.start); if (t.finish != null) hi = Math.max(hi, t.finish); }
  if (!isFinite(lo)) throw new Error('dates');
  const cal = new Calendar(lo, hi, opts.workdays);
  for (const t of leaves) {
    if (t.start == null && t.finish != null && t.dur != null) t.start = cal.day(cal.idx(t.finish) - Math.max(0, Math.ceil(t.dur) - 1));
    if (t.finish == null && t.start != null) t.finish = t.dur ? cal.day(cal.idx(t.start) + Math.max(1, Math.ceil(t.dur)) - 1) : t.start;
    if (t.start == null) t.start = t.finish;
    if (t.dur == null || isNaN(t.dur)) t.dur = t.milestone ? 0 : cal.span(t.start, t.finish);
    if (t.dur === 0) t.milestone = true;
    if (t.finish < t.start) t.finish = t.start;
  }
  const byUid = new Map(tasks.map(t => [String(t.uid), t]));
  for (const t of tasks) t.predTasks = (t.preds || []).map(p => ({ ...p, task: byUid.get(String(p.uid)) })).filter(p => p.task);
  // location and trade
  for (const t of leaves) {
    let loc = t.locText ? (findLoc(t.locText) || { key: 'x:' + fold(t.locText), label: t.locText, order: 0, at: 0, len: 0, fromCol: true }) : null;
    let own = findLoc(t.name);
    if (!loc) loc = own;
    if (!loc) for (let k = t.path.length - 1; k >= 0 && !loc; k--) { const l = findLoc(t.path[k].name); if (l) loc = { ...l, inParent: true }; }
    let trade = tradeOf(t.name, own);
    if (!trade) for (let k = t.path.length - 1; k >= 0 && !trade; k--) trade = tradeOf(t.path[k].name, findLoc(t.path[k].name));
    if (!trade) trade = t.name;
    t.loc = loc; t.trade = trade; t.tradeKey = fold(trade);
    t.phase = t.path.length ? t.path[0] : null;
  }
  // repetitive trades: same trade in 3 or more zones
  const trades = new Map();
  for (const t of leaves) {
    if (!t.loc || t.milestone) continue;
    let tr = trades.get(t.tradeKey);
    if (!tr) trades.set(t.tradeKey, tr = { key: t.tradeKey, name: t.trade, cells: new Map(), tasks: [] });
    tr.tasks.push(t);
    let c = tr.cells.get(t.loc.key);
    if (!c) tr.cells.set(t.loc.key, c = { loc: t.loc, start: t.start, finish: t.finish, tasks: [] });
    c.start = Math.min(c.start, t.start); c.finish = Math.max(c.finish, t.finish); c.tasks.push(t);
  }
  const rep = [...trades.values()].filter(tr => tr.cells.size >= 3);
  const zones = new Map();
  for (const tr of rep) for (const c of tr.cells.values()) if (!zones.has(c.loc.key)) zones.set(c.loc.key, c.loc);
  const zoneList = [...zones.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
  for (const tr of rep) {
    tr.res = (tr.tasks.find(t => t.res) || {}).res || '';
    tr.dur = zoneList.map(z => { const c = tr.cells.get(z.key); return c ? cal.span(c.start, c.finish) : 0; });
    const d = tr.dur.filter(x => x > 0);
    tr.avg = d.reduce((s, x) => s + x, 0) / d.length; tr.max = Math.max(...d);
    tr.first = Math.min(...[...tr.cells.values()].map(c => c.start));
    tr.last = Math.max(...[...tr.cells.values()].map(c => c.finish));
    tr.mid = [...tr.cells.values()].map(c => cal.idx(c.start)).reduce((s, x) => s + x, 0) / tr.cells.size;
    tr.isStructure = STRUCT.test(tr.key);
    tr.longLead = LONG_LEAD.test(tr.key);
  }
  rep.sort((a, b) => a.mid - b.mid);
  rep.forEach((tr, i) => { tr.index = i; for (const t of tr.tasks) t.repTrade = tr; });

  // flow problems in the original Gantt
  const clashes = [];
  for (let i = 1; i < rep.length; i++) {
    const A = rep[i - 1], B = rep[i];
    for (const z of zoneList) {
      const a = A.cells.get(z.key), b = B.cells.get(z.key);
      if (!a || !b) continue;
      const ov = cal.span(Math.max(a.start, b.start), Math.min(a.finish, b.finish));
      if (ov > 0) clashes.push({ a: A, b: B, zone: z, days: ov, day: Math.max(a.start, b.start) });
    }
  }
  for (const tr of rep) {
    const cs = [...tr.cells.values()].sort((a, b) => a.start - b.start);
    tr.gaps = 0; tr.idle = 0;
    for (let k = 1; k < cs.length; k++) { const g = cal.span(cs[k - 1].finish + 1, cs[k].start - 1); if (g > 0) { tr.gaps++; tr.idle += g; } }
  }
  const phases = [];
  const tops = tasks.filter(t => t.summary && t.level === Math.min(...tasks.filter(x => x.summary).map(x => x.level)));
  if (tops.length >= 2) {
    for (const p of tops) {
      const kids = leaves.filter(t => t.path.includes(p));
      if (!kids.length) continue;
      phases.push({ name: p.name, start: Math.min(...kids.map(k => k.start)), finish: Math.max(...kids.map(k => k.finish)), tasks: kids });
    }
  } else { // no hierarchy: one phase per trade family, in order
    const fam = new Map();
    for (const t of leaves) { const k = t.tradeKey; if (!fam.has(k)) fam.set(k, { name: t.trade, tasks: [] }); fam.get(k).tasks.push(t); }
    for (const f of fam.values()) phases.push({ name: f.name, start: Math.min(...f.tasks.map(k => k.start)), finish: Math.max(...f.tasks.map(k => k.finish)), tasks: f.tasks });
    phases.sort((a, b) => a.start - b.start);
  }
  const milestones = leaves.filter(t => t.milestone);
  const start = Math.min(...leaves.map(t => t.start)), finish = Math.max(...leaves.map(t => t.finish));
  return { name: raw.name, source: raw.source, status: raw.status, tasks, leaves, cal, trades: rep, zones: zoneList,
           clashes, phases, milestones, start, finish, hasPct: leaves.some(t => t.pct > 0) };
}

/* ---------- takt plan ---------- */
function defaultTakt(A, included) {
  const tr = A.trades.filter(t => included.has(t.key));
  if (!tr.length) return 5;
  const avgs = tr.map(t => t.avg).sort((a, b) => a - b);
  return Math.max(1, Math.ceil(avgs[Math.floor((avgs.length - 1) / 2)] - 0.25));
}
function takt(A, T, included, buffer) {
  const cal = A.cal, tr = A.trades.filter(t => included.has(t.key)), Z = A.zones;
  if (!tr.length || !Z.length) return null;
  const step = 1 + (buffer || 0);
  const offset = (i, j) => (i * step + j) * T;
  const inc = new Set(tr.map(t => t.key));
  // keep every link to work outside the train (e.g. the structure two floors up): the train starts when they allow
  let S = Math.min(...tr.map(t => cal.idx(t.first)));
  tr.forEach((t, i) => Z.forEach((z, j) => {
    const c = t.cells.get(z.key); if (!c) return;
    for (const task of c.tasks) for (const p of task.predTasks) {
      if (p.task.repTrade && inc.has(p.task.repTrade.key)) continue;
      const pf = cal.idx(p.task.finish) + 1, ps = cal.idx(p.task.start);
      const need = p.type === 'SS' ? ps + p.lag : p.type === 'FF' ? pf + p.lag - Math.max(1, T) : pf + p.lag;
      S = Math.max(S, Math.ceil(need - offset(i, j)));
    }
  }));
  const wagons = [];
  tr.forEach((t, i) => Z.forEach((z, j) => {
    const c = t.cells.get(z.key); if (!c) return;
    const s = S + offset(i, j);
    wagons.push({ trade: t, zone: z, i, j, s, f: s + T - 1, start: cal.day(s), finish: cal.day(s + T - 1), work: t.dur[j] });
  }));
  const end = S + offset(tr.length - 1, Z.length - 1) + T - 1;
  const origFirst = Math.min(...tr.map(t => cal.idx(t.first))), origLast = Math.max(...tr.map(t => cal.idx(t.last)));
  const crews = tr.map(t => ({ trade: t, factor: t.max / T, crews: Math.ceil(t.max / T - 1e-9), slack: Math.max(0, T - t.max) }));
  return { T, buffer: buffer || 0, trades: tr, zones: Z, wagons, S, end, startDay: cal.day(S), endDay: cal.day(end),
           taktDays: end - S + 1, origDays: origLast - origFirst + 1, origStart: cal.day(origFirst), origEnd: cal.day(origLast),
           gain: (origLast - origFirst + 1) - (end - S + 1), finishGain: origLast - end, crews, periods: Math.ceil((end - S + 1) / T) };
}

/* ---------- Last Planner: status week, lookahead, constraints, weekly work plan ---------- */
function busiestMonday(A) {
  let best = A.start, n = -1;
  for (let d = mondayOf(A.start); d <= A.finish; d += 7) {
    const k = A.leaves.filter(t => !t.milestone && t.start <= d + 5 && t.finish >= d).length;
    if (k > n) { n = k; best = d; }
  }
  return best;
}
function isDone(A, t, at) { return A.hasPct ? t.pct >= 100 : t.finish < at; }

// Constraints are found from the schedule itself; the user releases them.
function constraints(A, monday, weeks, T) {
  const end = monday + weeks * 7 - 1;
  const win = A.leaves.filter(t => !t.milestone && t.start <= end && t.finish >= monday && !(A.hasPct && t.pct >= 100));
  const out = [];
  const firstOf = new Map(); // first task of each trade (first-run study)
  for (const t of A.leaves) if (!t.milestone && (!firstOf.has(t.tradeKey) || t.start < firstOf.get(t.tradeKey).start)) firstOf.set(t.tradeKey, t);
  const cal = A.cal;
  for (const t of win) {
    const due = d => Math.max(A.start, cal.day(cal.idx(t.start) - d));
    // prerequisite work
    // FS: the predecessor must be finished; SS: it only has to have started
    const late = t.predTasks.filter(p => p.type === 'FS' ? !isDone(A, p.task, Math.max(monday, t.start)) && p.task.finish >= t.start
      : p.type === 'SS' ? p.task.start > Math.max(monday, t.start) && !(A.hasPct && p.task.pct > 0) : false);
    if (late.length) out.push({ id: 'P' + t.uid, task: t, type: 'prereq', what: late.map(p => p.task), due: t.start, auto: true });
    // first run of a trade: method, mock-up, shop drawings
    if (firstOf.get(t.tradeKey) === t && t.start >= monday) out.push({ id: 'D' + t.uid, task: t, type: 'design', due: due(10) });
    // long-lead materials: order before the trade's first zone
    if (t.repTrade && t.repTrade.longLead && firstOf.get(t.tradeKey) === t) out.push({ id: 'M' + t.uid, task: t, type: 'material', due: due(15) });
    else if (!t.repTrade && LONG_LEAD.test(t.tradeKey)) out.push({ id: 'M' + t.uid, task: t, type: 'material', due: due(15) });
    // the crew must grow to keep the takt
    if (T && t.repTrade && t.repTrade.max > T && firstOf.get(t.tradeKey) === t) out.push({ id: 'L' + t.uid, task: t, type: 'labor', due: due(5), factor: t.repTrade.max / T });
    // two trades in the same zone at once
    const cl = A.clashes.find(c => c.b === t.repTrade && c.zone.key === (t.loc && t.loc.key));
    if (cl) out.push({ id: 'S' + t.uid, task: t, type: 'space', with: cl.a, days: cl.days, due: t.start });
  }
  return { window: win, list: out, end };
}

function weekPlan(A, monday, cons, released) {
  const end = monday + 6;
  const tasks = A.leaves.filter(t => !t.milestone && t.start <= end && t.finish >= monday && !(A.hasPct && t.pct >= 100));
  const sound = [], blocked = [];
  for (const t of tasks) {
    const open = cons.list.filter(c => c.task === t && !(released[c.id] || (c.type === 'prereq' && c.what.every(w => w.finish < monday))));
    (open.length ? blocked : sound).push({ task: t, open });
  }
  return { sound, blocked, monday };
}

window.Lean = { readFile, readTable, readMSPDI, parseCSV, readXLSX, writeXLSX, analyse, takt, defaultTakt, constraints, weekPlan,
  busiestMonday, mondayOf, iso, toDate, weekday, dayOf, parseDay, parseDur, parsePreds, findLoc, tradeOf, fold, isDone };
})();
