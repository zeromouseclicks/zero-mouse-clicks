/* Zero Mouse Clicks · check a contractor's quote against the plan set quantities (v0.7).
   Everything runs in the browser: nothing is uploaded, no AI tokens. Reads Excel / CSV / PDF with text /
   a photo or screenshot of the quote / pasted text, finds the items, sorts them into floor, walls, ceilings,
   skirting, tiling, doors and windows (Spanish, English, French), and compares each quantity with the plan.
   Exposes window.ZMCQuote = { readFile, readText, parseRows, compare, num, norm }. */
(function (root) {
  'use strict';
  // Subresource integrity: the browser refuses a library if the CDN ever serves different bytes.
  var SRI = {
   "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js": "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F",
   "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js": "sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw",
   "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js": "sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e"
  };
  var CDN = {
    xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
    pdf: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
    tess: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    tessWorker: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    tessCore: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    tessLang: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/'
  };
  var M2_PER_FT2 = 0.09290304, M_PER_FT = 0.3048;

  function load(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; if (SRI[src]) { s.integrity = SRI[src]; s.crossOrigin = 'anonymous'; } s.onload = res; s.onerror = function () { rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
  }

  // texto sin tildes, minúsculas, espacios simples
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/m²/g, 'm2').replace(/ft²/g, 'ft2').replace(/\s+/g, ' ').trim();
  }

  // «1.250.000,50» · «1,250,000.50» · «$ 297.000» · «12,5» · «42.60» -> número (o null)
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v == null ? '' : v).replace(/[\s $€£]|cop|usd|cad|eur/gi, '');
    if (!/\d/.test(s) || /[a-z]{2,}/i.test(s)) return null;
    s = s.replace(/[^\d.,\-]/g, '');
    var lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc >= 0 && ld >= 0) {                       // los dos: el último es el decimal
      s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (lc >= 0 || ld >= 0) {
      var sep = lc >= 0 ? ',' : '.', parts = s.split(sep);
      // un separador seguido de exactamente 3 cifras, o varios: miles; si no, decimal
      if (parts.length > 2 || (parts[1] && parts[1].length === 3 && parts[0].replace('-', '').length >= 1 && parts[0] !== '0')) s = parts.join('');
      else s = parts[0] + '.' + parts[1];
    }
    var x = parseFloat(s);
    return isFinite(x) ? x : null;
  }

  // unidades
  var UNITS = [
    [/^(m2|m\^2|mt2|mts2|mt\.2|metros? cuadrados?|metro2|sqm|sq\.? ?m|m\.2|mc)$/, 'm2'],
    [/^(ft2|sf|sq\.? ?ft|sqft|pie2|pies2|pi2|pi ca)$/, 'ft2'],
    [/^(ml|m|mt|mts|metros? lineal(es)?|metro|lm|m\.l\.?|ml\.|mi|m1)$/, 'm'],
    [/^(lf|ft|lin\.? ?ft|pie|pies|pi)$/, 'ft'],
    [/^(und|un|u|unid|unidad(es)?|ea|each|pza|pieza|pc|pcs|uds?|nr|no|#|unite)$/, 'u'],
    [/^(gl|glb|global|ls|lump ?sum|lote|forfait|sg)$/, 'gl'],
    [/^(m3|mt3|metros? cubicos?)$/, 'm3'],
    [/^(kg|kilo|kilos|lb|bulto|saco|gal|galon|galones|l|lt|litros?)$/, 'other']
  ];
  function unitOf(s) {
    var t = norm(s).replace(/[()\[\]]/g, '').replace(/\.$/, '');
    if (!t || t.length > 22) return null;
    for (var i = 0; i < UNITS.length; i++) if (UNITS[i][0].test(t)) return UNITS[i][1];
    return null;
  }

  // ---------- leer el archivo -> filas (arreglos de celdas de texto) ----------
  function rowsFromText(text) {
    return String(text).split(/\r?\n/).map(function (l) {
      var t = l.replace(/ /g, ' ').trim();
      if (!t) return null;
      var c = t.indexOf('\t') >= 0 ? t.split('\t') : t.indexOf(';') >= 0 ? t.split(';') : t.indexOf('|') >= 0 ? t.split('|') : t.split(/\s{2,}/);
      if (c.length === 1) c = splitLoose(t);
      return c.map(function (x) { return x.trim(); }).filter(function (x) { return x !== ''; });
    }).filter(function (r) { return r && r.length; });
  }

  // renglón leído por OCR o pegado sin columnas: «Piso porcelanato m2 42,5 85.000 3.612.500»
  function splitLoose(t) {
    var toks = t.split(/\s+/), out = [], txt = [];
    for (var i = 0; i < toks.length; i++) {
      var k = toks[i];
      if (unitOf(k) || (num(k) !== null && /\d/.test(k) && !/[a-z]{2,}/i.test(k))) {
        if (txt.length) { out.push(txt.join(' ')); txt = []; }
        out.push(k);
      } else txt.push(k);
    }
    if (txt.length) out.push(txt.join(' '));
    return out;
  }

  function rowsFromCSV(text) {
    var head = String(text).split(/\r?\n/).slice(0, 15).join('\n'), cnt = function (ch) { return head.split(ch).length - 1; };
    var d = cnt('\t') > 2 ? '\t' : cnt(';') >= cnt(',') / 2 && cnt(';') > 2 ? ';' : ',';
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === d) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.map(function (r) { return r.map(function (x) { return String(x).trim(); }); }).filter(function (r) { return r.some(function (x) { return x; }); });
  }

  function rowsFromXLSX(buf) {
    return load(CDN.xlsx).then(function () {
      var wb = root.XLSX.read(new Uint8Array(buf), { type: 'array' }), all = [];
      wb.SheetNames.forEach(function (n) {
        var rows = root.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
        rows.forEach(function (r) { var c = r.map(function (x) { return x === null ? '' : x; }); if (c.some(function (x) { return x !== ''; })) all.push(c); });
      });
      return all;
    });
  }

  // PDF con texto: cada renglón por su y; columnas por saltos grandes en x
  function rowsFromPDF(buf) {
    return load(CDN.pdf).then(function () {
      var lib = root.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
      return lib.getDocument({ data: new Uint8Array(buf) }).promise;
    }).then(function (doc) {
      var pages = [];
      for (var p = 1; p <= Math.min(doc.numPages, 20); p++) pages.push(doc.getPage(p).then(function (pg) { return pg.getTextContent(); }));
      return Promise.all(pages);
    }).then(function (contents) {
      var rows = [], chars = 0;
      contents.forEach(function (tc) {
        var items = tc.items.filter(function (it) { return it.str && it.str.trim(); }).map(function (it) {
          chars += it.str.length;
          return { s: it.str.trim(), x: it.transform[4], y: it.transform[5], w: it.width || it.str.length * 4, h: Math.abs(it.transform[3]) || 8 };
        });
        items.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
        var lines = [];
        items.forEach(function (it) {
          var L = lines.length ? lines[lines.length - 1] : null;
          if (L && Math.abs(L.y - it.y) <= 0.5 * Math.max(L.h, it.h)) L.items.push(it); else lines.push({ y: it.y, h: it.h, items: [it] });
        });
        lines.forEach(function (L) {
          L.items.sort(function (a, b) { return a.x - b.x; });
          var cells = [], cur = null;
          L.items.forEach(function (it) {
            if (cur && it.x - (cur.x + cur.w) < 0.9 * it.h) { cur.s += ' ' + it.s; cur.w = it.x + it.w - cur.x; }
            else { cur = { s: it.s, x: it.x, w: it.w }; cells.push(cur); }
          });
          rows.push(cells.map(function (c) { return c.s; }));
        });
      });
      if (chars < 20) throw new Error('pdf_no_text');
      return rows;
    });
  }

  function rowsFromImage(blob, lang) {
    return load(CDN.tess).then(function () {
      return root.Tesseract.createWorker(lang || 'spa', 1, { workerPath: CDN.tessWorker, corePath: CDN.tessCore, langPath: CDN.tessLang + (lang || 'spa') + '/4.0.0_best_int' });
    }).catch(function () { return null; }).then(function (w) {
      // datos en español (leen bien también el inglés de las cotizaciones); si no cargan, inglés
      if (!w) return root.Tesseract.createWorker('eng', 1, { workerPath: CDN.tessWorker, corePath: CDN.tessCore, langPath: CDN.tessLang + 'eng/4.0.0_best_int' });
      return w;
    }).then(function (w) {
      return w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }).then(function () { return w.recognize(blob); })
        .then(function (r) { w.terminate(); return rowsFromText((r.data.text || '').replace(/ {3,}/g, '  ')); });
    });
  }

  function readFile(file) {
    var name = (file.name || '').toLowerCase(), type = file.type || '';
    if (/\.(xlsx|xlsm|xls|ods)$/.test(name) || /spreadsheet|excel/.test(type)) return file.arrayBuffer().then(rowsFromXLSX);
    if (/\.pdf$/.test(name) || type === 'application/pdf') return file.arrayBuffer().then(rowsFromPDF);
    if (/^image\//.test(type) || /\.(jpe?g|png|webp|heic)$/.test(name)) return rowsFromImage(file);
    return file.text().then(function (t) { return /\.(csv|tsv)$/.test(name) ? rowsFromCSV(t) : rowsFromText(t); });
  }
  function readText(t) { return Promise.resolve(rowsFromText(t)); }

  // ---------- filas -> partidas ----------
  var HEAD = {
    desc: /^(descripcion|description|actividad|concepto|detalle|item description|designation|desc\.?|partida|trabajo|work|ouvrage|libelle|capitulo)/,
    unit: /^(und\.?|un\.?|unidad|unid\.?|unit|u\.?m\.?|um|uom|medida|unite)$/,
    qty: /^(cant\.?|cantidad|qty|quantity|quantite|qte|cant\. ?total|metrado|medicion)/,
    price: /^(v(r|l|lr|alor)?\.? ?unit|valor unitario|precio unitario|p\.? ?u\.?|unit (price|cost|rate)|rate|prix unitaire|precio|price|costo unitario|vr\.? ?unitario)/,
    total: /^(v(r|l|lr|alor)?\.? ?total|valor total|total|subtotal|importe|amount|parcial|montant|vr\.? ?parcial|costo total)/
  };

  function findHeader(rows) {
    for (var i = 0; i < Math.min(rows.length, 25); i++) {
      var map = {}, hits = 0;
      rows[i].forEach(function (c, j) {
        var t = norm(c);
        for (var k in HEAD) if (map[k] === undefined && HEAD[k].test(t)) { map[k] = j; hits++; break; }
      });
      if (hits >= 2 && (map.desc !== undefined || map.qty !== undefined)) return { row: i, map: map };
    }
    return null;
  }

  function parseRows(rows) {
    var h = findHeader(rows), items = [];
    var start = h ? h.row + 1 : 0;
    for (var i = start; i < rows.length; i++) {
      var r = rows[i], it = null;
      if (h) {
        var m = h.map, g = function (k) { return m[k] !== undefined ? r[m[k]] : undefined; };
        var desc = g('desc');
        if (desc === undefined || desc === '') desc = r.filter(function (c) { return typeof c === 'string' && /[a-z]{3,}/i.test(c); }).sort(function (a, b) { return b.length - a.length; })[0];
        it = { desc: String(desc || '').trim(), unitRaw: g('unit'), qty: num(g('qty')), price: num(g('price')), total: num(g('total')) };
        if (it.unitRaw === undefined) it.unitRaw = r.find(function (c) { return unitOf(c); });
      } else it = loose(r);
      if (!it || !it.desc || !/[a-z]{3,}/i.test(norm(it.desc))) continue;
      it.unit = unitOf(it.unitRaw) || unitIn(it.desc);
      if (it.qty === null && it.price !== null && it.total !== null && it.price) it.qty = it.total / it.price;
      if (it.total === null && it.qty !== null && it.price !== null) it.total = it.qty * it.price;
      if (it.qty === null && it.total === null) continue;               // título de capítulo
      if (/^(sub)?total|^iva|^aiu|^administracion|^imprevistos|^utilidad|^gran total|^total general|^tax|^taxes|^vat|^tps|^tvq|^hst|^gst/.test(norm(it.desc))) { it.summary = true; }
      it.row = i;
      items.push(it);
    }
    return items;
  }

  function unitIn(desc) {
    var t = norm(desc).match(/\b(m2|ft2|sf|ml|lf|und|un|gl)\b/);
    return t ? unitOf(t[1]) : null;
  }

  // sin encabezado: texto más largo = descripción; celda de unidad; números: cant, v. unitario, total
  function loose(r) {
    var desc = '', unitRaw = null, nums = [];
    r.forEach(function (c) {
      var s = String(c), n = num(c);
      if (unitOf(s) && !unitRaw) unitRaw = s;
      else if (n !== null && !/[a-z]{3,}/i.test(s)) nums.push(n);
      else if (s.length > desc.length) desc = s;
    });
    if (!desc) return null;
    if (nums.length && /^\d{1,3}(\.\d{1,2})*$/.test(String(r[0]).trim()) && nums.length > 1 && String(r[0]).trim() !== String(nums[nums.length - 1])) nums.shift(); // número de ítem «1.2»
    var it = { desc: desc.replace(/^\d+(\.\d+)*\s+/, ''), unitRaw: unitRaw, qty: null, price: null, total: null };
    if (nums.length >= 3) {
      var a = nums[nums.length - 3], b = nums[nums.length - 2], c = nums[nums.length - 1];
      if (Math.abs(a * b - c) <= 0.02 * Math.max(1, c)) { it.qty = a; it.price = b; it.total = c; }
      else { it.qty = a; it.total = c; it.price = b; }
    } else if (nums.length === 2) {
      it.qty = nums[0]; it.total = nums[1]; if (nums[0]) it.price = nums[1] / nums[0];
    } else if (nums.length === 1) it.qty = nums[0];
    return it;
  }

  // ---------- partidas -> categoría ----------
  var W = function (s) { return new RegExp('(^|[^a-z])(' + s + ')', 'i'); };
  var CATS = [
    // [categoría, prueba]; el orden importa
    ['demolition', W('demol|desmont|retiro de|retirar|regata|demolition|tear ?out|remove|removal|demolir|depose')],
    ['skirting', W('guardaescoba|guarda escoba|zocalo|baseboard|skirting|plinthe|base de muro')],
    ['wall_tile', W('enchap|revestimiento (de )?(muro|pared)|ceramica (de |en )?(muro|pared)|azulejo|salpicadero|backsplash|wall til(e|ing)|faience|carrelage mural|tile (wall|surround)|shower (wall|tile)')],
    ['ceiling', W('cielo ?raso|cielorraso|cielos?|techo|plafon|ceiling|plafond|soffit')],
    ['floor', W('piso|pisos|porcelanato|laminado|madera laminada|tableta|alistado|afinado de piso|nivelacion de piso|contrapiso|mortero de nivel|floor|flooring|hardwood|carpet|alfombra|lvp|laminate|sol |plancher|parquet|baldosa|ceramica|antideslizante|vinil(o|ico) (de |para )?piso|spc')],
    ['walls', W('revoque|estuco|pintura|vinilo|resane|muro|muros|pared|paredes|drywall|panel yeso|pañete|panete|repello|paint|painting|wall|walls|peinture|mur |murs|enduit|plaster|skim')],
    ['door', W('puerta|puertas|door|doors|porte|portes|marco de puerta')],
    ['window', W('ventana|ventanas|ventaneria|window|windows|fenetre|fenêtre|glazing')]
  ];
  var ROOMS = [
    ['bath', W('bano|banos|bath|bathroom|toilet|wc|aseo|salles? de bains?|ducha|shower|douche')],
    ['kitchen', W('cocina|kitchen|cuisine|meson|countertop|backsplash|salpicadero')],
    ['bed', W('alcoba|habitacion|habitaciones|dormitorio|cuarto|bedroom|chambre')],
    ['living', W('sala|comedor|living|dining|salon|estar|sejour|salle a manger')],
    ['laundry', W('ropas|lavadero|laundry|buanderie|zona de labores')],
    ['study', W('estudio|study|office|bureau')],
    ['patio', W('patio|balcon|terraza|balcony|terrace|deck')]
  ];

  function classify(desc) {
    var t = norm(desc), cat = null, scope = [];
    for (var i = 0; i < CATS.length; i++) if (CATS[i][1].test(t)) { cat = CATS[i][0]; break; }
    // «pintura de cielos» es cielo; «pintura muros y cielos» es las dos cosas
    var wallWord = W('muro|muros|pared|paredes|wall|walls|mur|murs');
    if (cat === 'walls' && CATS[3][1].test(t)) cat = wallWord.test(t) ? 'walls_ceiling' : 'ceiling';
    else if (cat === 'ceiling' && wallWord.test(t) && W('pintura|estuco|vinilo|paint|peinture|resane|enduit').test(t)) cat = 'walls_ceiling';
    if (cat === 'demolition') {
      if (CATS[4][1].test(t)) cat = 'demo_floor'; else if (CATS[2][1].test(t)) cat = 'demo_wall_tile';
      else if (CATS[1][1].test(t)) cat = 'demo_skirting'; else if (CATS[3][1].test(t)) cat = 'demo_ceiling';
    }
    ROOMS.forEach(function (r) { if (r[1].test(t)) scope.push(r[0]); });
    if (cat === 'wall_tile' && !scope.length) scope = ['bath', 'kitchen'];
    return { cat: cat, scope: scope };
  }

  // ---------- comparar ----------
  var LABEL = {
    floor: 'Floor', demo_floor: 'Floor removal', skirting: 'Skirting', demo_skirting: 'Skirting removal', walls: 'Walls (net of openings)',
    walls_ceiling: 'Walls + ceilings', ceiling: 'Ceilings', demo_ceiling: 'Ceiling removal', wall_tile: 'Wall tiling', demo_wall_tile: 'Wall tile removal',
    door: 'Doors', window: 'Windows'
  };
  // margen normal por encima del plano (desperdicio de corte en pisos y enchapes)
  var ALLOW = { floor: 0.10, demo_floor: 0.05, wall_tile: 0.12, demo_wall_tile: 0.05, skirting: 0.10, demo_skirting: 0.05, walls: 0.08, walls_ceiling: 0.08, ceiling: 0.08, demo_ceiling: 0.05, door: 0, window: 0 };

  function planQty(cat, scope, unit, q) {
    var rooms = (q.rooms || []).filter(function (r) { return !r.exterior || scope.indexOf('patio') >= 0; });
    if (scope.length && cat !== 'door' && cat !== 'window') {
      var sel = rooms.filter(function (r) { return scope.indexOf(r.type) >= 0 || (r.type === 'living' && scope.indexOf('kitchen') >= 0 && /KITCHEN/.test(r.name)); });
      if (!sel.length) return { none: 'scope' };
      rooms = sel;
    }
    var sum = function (k) { return rooms.reduce(function (a, r) { return a + (r[k] || 0); }, 0); };
    var area = { floor: 'floor', demo_floor: 'floor', ceiling: 'ceiling', demo_ceiling: 'ceiling', walls: 'walls' }[cat];
    if (area) return { v: sum(area), dim: 'm2', note: scope.length ? scopeNote(rooms) : '' };
    if (cat === 'walls_ceiling') return { v: sum('walls') + sum('ceiling'), dim: 'm2', note: scope.length ? scopeNote(rooms) : '' };
    if (cat === 'skirting' || cat === 'demo_skirting') return { v: sum('skirting'), dim: 'm', note: scope.length ? scopeNote(rooms) : '' };
    if (cat === 'wall_tile' || cat === 'demo_wall_tile') return { v: sum('walls'), dim: 'm2', ceilingOnly: true, note: 'all ' + scopeNote(rooms) + ' walls, floor to ceiling: the most it can be' };
    if ((cat === 'door' || cat === 'window') && scope.length && unit !== 'm2') {
      var k = cat === 'door' ? 'doors' : 'windows';
      var sel2 = rooms.filter(function (r) { return scope.indexOf(r.type) >= 0; });
      if (sel2.length && sel2[0][k] !== undefined) return { v: sel2.reduce(function (a, r) { return a + (r[k] || 0); }, 0), dim: 'u', note: scopeNote(sel2) };
    }
    if (cat === 'door') return unit === 'm2' ? { v: q.door_area, dim: 'm2' } : { v: q.doors, dim: 'u' };
    if (cat === 'window') return unit === 'm2' ? { v: q.window_area, dim: 'm2' } : { v: q.windows, dim: 'u' };
    return null;
  }
  function scopeNote(rooms) { return rooms.map(function (r) { return r.name.toLowerCase(); }).join(', '); }

  // cantidad de la cotización llevada a la dimensión del plano (m2, m, u)
  function toPlanUnit(qty, unit, dim) {
    if (unit === dim) return qty;
    if (unit === 'ft2' && dim === 'm2') return qty * M2_PER_FT2;
    if (unit === 'ft' && dim === 'm') return qty * M_PER_FT;
    if (!unit) return qty;                                // sin unidad: se supone la del plano
    return null;
  }

  function compare(items, q) {
    var tiledBath = items.some(function (it) { var c = classify(it.desc); return c.cat === 'wall_tile' && c.scope.indexOf('bath') >= 0; });
    var bathWalls = (q.rooms || []).filter(function (r) { return r.type === 'bath'; }).reduce(function (a, r) { return a + (r.walls || 0); }, 0);
    var out = [], sum = { checked: 0, over: 0, under: 0, ok: 0, notChecked: 0, overMoney: 0, quoteTotal: 0, currency: null };
    items.forEach(function (it) {
      if (it.summary) return;
      if (it.total) sum.quoteTotal += it.total;
      var c = classify(it.desc), row = { desc: it.desc, unit: it.unit, qty: it.qty, price: it.price, total: it.total, cat: c.cat, scope: c.scope };
      out.push(row);
      if (!c.cat) { row.status = 'other'; sum.notChecked++; return; }
      if (it.unit === 'gl' || it.unit === 'other' || it.unit === 'm3') { row.status = 'global'; sum.notChecked++; return; }
      var p = planQty(c.cat, c.scope, it.unit, q);
      if (!p || p.none) { row.status = p && p.none === 'scope' ? 'noroom' : 'other'; sum.notChecked++; return; }
      if ((c.cat === 'door' || c.cat === 'window') && it.unit && it.unit !== 'u' && it.unit !== 'm2') { row.status = 'unit'; sum.notChecked++; return; }
      var qq = toPlanUnit(it.qty, it.unit, p.dim);
      if (qq === null || it.qty === null) { row.status = 'unit'; sum.notChecked++; return; }
      if (c.cat === 'walls' && !c.scope.length && tiledBath && bathWalls) { p = { v: p.v - bathWalls, dim: p.dim, note: 'without the bathroom walls, tiled in this quote' }; }
      row.plan = p.v; row.dim = p.dim; row.note = p.note || ''; row.qtyPlanUnit = qq;
      row.diff = p.v ? (qq - p.v) / p.v : null;
      var allow = ALLOW[c.cat] || 0.08, tolLow = (c.cat === 'door' || c.cat === 'window') ? 0 : 0.08;
      if (c.cat === 'window' && p.dim === 'u') { row.status = 'info'; row.note = 'window panes are hard to count on a marketing plan: compare by m²'; sum.notChecked++; return; }
      if (p.ceilingOnly) row.status = qq > p.v * (1 + allow) ? 'over' : 'ok';
      else if (p.dim === 'u') row.status = qq > p.v ? 'over' : qq < p.v ? 'under' : 'ok';
      else row.status = row.diff > allow ? 'over' : row.diff < -tolLow ? 'under' : 'ok';
      if (row.status === 'over' && it.price) {
        var limit = p.dim === 'u' || p.ceilingOnly ? p.v : p.v * (1 + allow);
        var extra = (qq - limit) / (qq / it.qty);           // en la unidad de la cotización
        row.overMoney = Math.max(0, extra * it.price); sum.overMoney += row.overMoney;
      }
      sum.checked++; sum[row.status === 'over' ? 'over' : row.status === 'under' ? 'under' : 'ok']++;
    });
    return { rows: out, sum: sum, allow: ALLOW, label: LABEL };
  }

  // ---------- cotización global (sin cantidades): lo que incluye -> lo que mide el plano ----------
  // Muchas cotizaciones de acabados son un valor total con una lista de lo que incluyen. No hay cantidades que
  // revisar, pero sí se puede mostrar lo que el plano mide para cada cosa incluida, valorar los precios unitarios
  // que se mencionen («≈ $70.000/m²») y decir qué pedir cuantificado.
  function lumpSum(rows) {
    var lines = [], cur = null;
    rows.forEach(function (r) {
      var t = r.map(function (c) { return String(c); }).join(' ').replace(/\s+/g, ' ').trim();
      if (!t) return;
      var bullet = /^[•·\-–*▪●◦]\s*/.test(t) || /^\d+[.)]\s+[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(t);
      if (bullet) { cur = { t: t.replace(/^([•·\-–*▪●◦]|\d+[.)])\s*/, ''), bullet: true }; lines.push(cur); }
      else if (cur && cur.bullet && /^[a-záéíóúñ(]/.test(t)) cur.t += ' ' + t;      // renglón partido
      else { cur = { t: t, bullet: false }; lines.push(cur); }
    });
    var total = null, items = [], currency = null;
    lines.forEach(function (L) {
      var n = norm(L.t);
      var mt = n.match(/(costo|valor|precio|monto|total|amount)[^\d$]{0,25}\$?\s*([\d][\d.,]{3,})/);
      if (total === null && mt && /total|costo|valor/.test(n) && !/%/.test(n.slice(0, mt.index + mt[0].length))) total = num(mt[2]);
      var cu = L.t.match(/\b(COP|USD|CAD|EUR|MXN)\b/); if (cu && !currency) currency = cu[1];
      if (/^(forma de pago|nota|tiempo|plazo|validez|payment|terms|incluye:?$|includes:?$)/.test(n)) return;
      var c = classify(L.t);
      if (!L.bullet && !c.cat) return;
      var up = L.t.match(/\$\s?([\d][\d.,]*)\s*(?:cop|usd)?\s*\/\s*(m2|m²|ml|m|und|un|u|sf|ft2|lf)(?![a-z0-9])/i);
      items.push({ desc: L.t.replace(/\s*\.$/, ''), cat: c.cat, scope: c.scope, price: up ? num(up[1]) : null, unit: up ? unitOf(up[2]) : null });
    });
    return { total: total, currency: currency, items: items };
  }

  function compareLumpSum(ls, q) {
    var tiledBath = ls.items.some(function (it) { return it.cat === 'wall_tile' && it.scope.indexOf('bath') >= 0; });
    var rows = ls.items.map(function (it) {
      var row = { desc: it.desc, cat: it.cat, scope: it.scope, price: it.price, unit: it.unit };
      if (!it.cat) { row.status = 'scope_other'; return row; }
      var p = planQty(it.cat, it.scope, it.unit || (it.cat === 'door' || it.cat === 'window' ? 'u' : null), q);
      if (!p || p.none) { row.status = p && p.none === 'scope' ? 'noroom' : 'scope_other'; return row; }
      row.plan = p.v; row.dim = p.dim; row.note = p.note || '';
      // pintura de muros cuando los baños van enchapados: los muros del baño no se pintan
      if (it.cat === 'walls' && tiledBath && !it.scope.length) {
        var bw = (q.rooms || []).filter(function (r) { return r.type === 'bath'; }).reduce(function (a, r) { return a + r.walls; }, 0);
        if (bw) { row.plan = p.v - bw; row.note = 'without the bathroom walls, which are tiled'; }
      }
      if (it.cat === 'wall_tile') row.note = (row.note || '').replace(': the most it can be', '');
      if (it.cat === 'window' && p.dim === 'u') row.note = 'count from a marketing plan: check it';
      if (it.price) {
        var qq = toPlanUnit(1, it.unit, p.dim);
        row.value = qq ? row.plan / qq * it.price : null;
      }
      row.status = 'scope';
      return row;
    });
    var floor = q.floor || 0;
    return { lump: true, rows: rows, total: ls.total, currency: ls.currency, perM2: ls.total && floor ? ls.total / floor : null, floor: floor };
  }

  // ---------- plantilla de cotización con las cantidades del plano (Excel) ----------
  // El contratista solo pone los valores unitarios; devuelta, se revisa ítem por ítem sin adivinar nada.
  var T = {
    en: { sheet: 'Quote', title: 'Quote request — finishes', h: ['Item', 'Description', 'Unit', 'Quantity', 'Unit price', 'Total'],
      floor: 'Floor finish — ', bed: 'bedrooms', bath: 'bathrooms', social: 'living, dining, kitchen, halls', laundry: 'laundry', patio: 'patio, balcony, terrace',
      skirting: 'Skirting', walls: 'Wall paint (rest of the apartment)', tile: 'Bathroom wall tiling, floor to ceiling', ceiling: 'Ceiling paint',
      doors: 'Doors (leaf and frame)', windows: 'Windows', total: 'Total',
      note: 'Quantities measured on a marketing floor plan by Zero Mouse Clicks (clear height 2.45 m, doors 2.10 m, windows 1.20 m). Verify on site. Fill in the unit prices; add lines for anything else.' },
    es: { sheet: 'Cotización', title: 'Solicitud de cotización — acabados', h: ['Ítem', 'Descripción', 'Unidad', 'Cantidad', 'Valor unitario', 'Valor total'],
      floor: 'Piso — ', bed: 'alcobas', bath: 'baños', social: 'sala, comedor, cocina, pasillos', laundry: 'zona de ropas', patio: 'patio, balcón, terraza',
      skirting: 'Guardaescoba', walls: 'Pintura de muros (resto del apartamento)', tile: 'Enchape de muros de baños, piso a techo', ceiling: 'Pintura de cielos',
      doors: 'Puertas (hoja y marco)', windows: 'Ventanas', total: 'Total',
      note: 'Cantidades medidas por Zero Mouse Clicks sobre un plano comercial (altura libre 2,45 m, puertas 2,10 m, ventanas 1,20 m). Verificar en obra. Llene los valores unitarios; agregue renglones para lo demás.' },
    fr: { sheet: 'Soumission', title: 'Demande de soumission — finitions', h: ['Article', 'Description', 'Unité', 'Quantité', 'Prix unitaire', 'Total'],
      floor: 'Revêtement de sol — ', bed: 'chambres', bath: 'salles de bain', social: 'séjour, salle à manger, cuisine, couloirs', laundry: 'buanderie', patio: 'patio, balcon, terrasse',
      skirting: 'Plinthes', walls: 'Peinture des murs (reste de l’appartement)', tile: 'Carrelage mural des salles de bain, sol au plafond', ceiling: 'Peinture des plafonds',
      doors: 'Portes (vantail et cadre)', windows: 'Fenêtres', total: 'Total',
      note: 'Quantités mesurées par Zero Mouse Clicks sur un plan commercial (hauteur libre 2,45 m, portes 2,10 m, fenêtres 1,20 m). À vérifier sur place. Remplissez les prix unitaires ; ajoutez des lignes au besoin.' }
  };
  function templateLines(q, lang) {
    var t = T[lang] || T.en, rooms = q.rooms || [], r2 = function (v) { return Math.round(v * 100) / 100; };
    var grp = { bed: 0, bath: 0, social: 0, laundry: 0, patio: 0 }, bathWalls = 0;
    rooms.forEach(function (r) {
      var g = r.exterior || r.type === 'patio' ? 'patio' : r.type === 'bed' ? 'bed' : r.type === 'bath' ? 'bath' : r.type === 'laundry' ? 'laundry' : 'social';
      grp[g] += r.floor; if (r.type === 'bath') bathWalls += r.walls;
    });
    var L = [];
    ['social', 'bed', 'bath', 'laundry', 'patio'].forEach(function (g) { if (grp[g] > 0.05) L.push([t.floor + t[g], 'm2', r2(grp[g])]); });
    L.push([t.skirting, 'ml', r2(q.skirting)]);
    L.push([t.walls, 'm2', r2(q.walls - bathWalls)]);
    if (bathWalls > 0) L.push([t.tile, 'm2', r2(bathWalls)]);
    L.push([t.ceiling, 'm2', r2(q.ceiling)]);
    if (q.doors) L.push([t.doors, 'und', q.doors]);
    if (q.window_area) L.push([t.windows, 'm2', r2(q.window_area)]);
    return { t: t, lines: L };
  }
  function template(q, lang) {
    var o = templateLines(q, lang), t = o.t;
    return load(CDN.xlsx).then(function () {
      var X = root.XLSX, aoa = [[t.title], [t.note], [], t.h];
      o.lines.forEach(function (l, i) { aoa.push([String(i + 1), l[0], l[1], l[2], null, null]); });
      var ws = X.utils.aoa_to_sheet(aoa), first = 5, last = 4 + o.lines.length;
      for (var r = first; r <= last; r++) ws['F' + r] = { t: 'n', f: 'IF(E' + r + '="","",D' + r + '*E' + r + ')' };
      ws['E' + (last + 2)] = { t: 's', v: t.total }; ws['F' + (last + 2)] = { t: 'n', f: 'SUM(F' + first + ':F' + last + ')' };
      ws['!ref'] = 'A1:F' + (last + 2);
      ws['!cols'] = [{ wch: 6 }, { wch: 52 }, { wch: 8 }, { wch: 10 }, { wch: 14 }, { wch: 16 }];
      var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, t.sheet);
      return new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    });
  }

  // ¿cotización por ítems (cantidades) o global (un total y lo que incluye)?
  function analyze(rows, q) {
    var items = parseRows(rows).filter(function (it) { return !it.summary; });
    var good = items.filter(function (it) { return it.unit && it.unit !== 'other' && it.qty !== null; });
    if (items.length && (findHeader(rows) || good.length >= Math.max(2, 0.5 * items.length))) return compare(items, q);
    var ls = lumpSum(rows);
    if (ls.items.length >= 2) return compareLumpSum(ls, q);
    return items.length ? compare(items, q) : null;
  }

  root.ZMCQuote = { template: template, templateLines: templateLines, analyze: analyze, lumpSum: lumpSum, compareLumpSum: compareLumpSum, readFile: readFile, readText: readText, parseRows: parseRows, compare: compare, classify: classify, num: num, norm: norm, unitOf: unitOf, rowsFromText: rowsFromText, rowsFromCSV: rowsFromCSV, LABEL: LABEL };
})(typeof window !== 'undefined' ? window : globalThis);
