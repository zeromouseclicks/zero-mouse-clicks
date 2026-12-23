/* Zero Mouse Clicks · 3D walkthrough of the plan (v0.8). Runs in the browser, no tokens, nothing uploaded.
   Builds the apartment from the same plan as the PDF: walls at the assumed clear height, doors as openings
   with a lintel, windows with sill, lintel and glass, each floor with the finish read from the brochure.
   Dollhouse view (orbit) and "stand in" each room at eye height. Exports a GLB for other 3D tools
   (for example as the structure of a generated world). window.ZMC3D = { open(scene, el), close(), glb(), tour(), record() } */
(function (root) {
  'use strict';
  var V = '0.170.0', CDN = 'https://cdn.jsdelivr.net/npm/three@' + V;
  var T = null, mods = null, st = null;

  function lib() {
    if (mods) return mods;
    mods = Promise.all([
      import(CDN + '/build/three.module.js'),   // the page's import map maps 'three' here and checks each file's integrity
      import(CDN + '/examples/jsm/controls/OrbitControls.js'),
      import(CDN + '/examples/jsm/exporters/GLTFExporter.js')
    ]).then(function (m) { T = m[0]; return { OrbitControls: m[1].OrbitControls, GLTFExporter: m[2].GLTFExporter }; });
    mods.catch(function () { mods = null; });
    return mods;
  }

  // ---------- floor textures drawn on a canvas (no image downloads) ----------
  var FLOOR = {
    wood: { base: '#b9895a', line: 'rgba(70,40,15,.28)', kind: 'planks' },
    tile: { base: '#dcd8d0', line: 'rgba(90,85,75,.30)', kind: 'grid', n: 4 },
    porcelain: { base: '#ebe7e0', line: 'rgba(90,85,75,.18)', kind: 'grid', n: 2 },
    carpet: { base: '#8d9098', line: null, kind: 'noise' },
    exterior: { base: '#7f9a62', line: 'rgba(40,60,30,.25)', kind: 'noise' },
    '': { base: '#d8d4cc', line: null, kind: 'plain' }
  };
  function floorTex(kind) {
    var f = FLOOR[kind] || FLOOR[''], c = document.createElement('canvas'), g;
    c.width = c.height = 256; g = c.getContext('2d');
    g.fillStyle = f.base; g.fillRect(0, 0, 256, 256);
    var rnd = function (i) { var x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
    if (f.kind === 'planks') {
      for (var r = 0; r < 8; r++) {
        for (var k = 0; k < 3; k++) { g.fillStyle = 'rgba(0,0,0,' + (rnd(r * 7 + k) * 0.12) + ')'; g.fillRect(k * 96 + (r % 2) * 48 - 48, r * 32, 96, 32); }
        g.strokeStyle = f.line; g.lineWidth = 2; g.beginPath(); g.moveTo(0, r * 32); g.lineTo(256, r * 32); g.stroke();
        for (var j = 0; j < 4; j++) { var x = j * 96 + (r % 2) * 48; g.beginPath(); g.moveTo(x, r * 32); g.lineTo(x, r * 32 + 32); g.stroke(); }
      }
    } else if (f.kind === 'grid') {
      g.strokeStyle = f.line; g.lineWidth = 3;
      for (var i = 0; i <= f.n; i++) { var p = i * 256 / f.n; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 256); g.moveTo(0, p); g.lineTo(256, p); g.stroke(); }
    } else if (f.kind === 'noise') {
      for (var n = 0; n < 3000; n++) { g.fillStyle = 'rgba(0,0,0,' + (rnd(n) * 0.1) + ')'; g.fillRect(rnd(n + 1) * 256, rnd(n + 2) * 256, 2, 2); }
    }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace;
    t.repeat.set(kind === 'wood' ? 0.6 : kind === 'tile' ? 0.83 : 0.5, kind === 'wood' ? 0.6 : kind === 'tile' ? 0.83 : 0.5);   // m por repetición
    return t;
  }

  function label(text, sub) {
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 128;
    g.font = '600 40px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.55)';
    var w = Math.min(500, g.measureText(text).width + 40); g.beginPath(); g.roundRect ? g.roundRect(256 - w / 2, 14, w, 100, 22) : g.rect(256 - w / 2, 14, w, 100); g.fill();
    g.fillStyle = '#fff'; g.fillText(text, 256, 62); g.font = '400 30px system-ui, sans-serif'; g.fillStyle = '#cfe6ff'; g.fillText(sub, 256, 100);
    var tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.scale.set(2.4, 0.6, 1); s.renderOrder = 10; s.userData.label = true;
    return s;
  }

  // ---------- build the apartment ----------
  // plano: x a la derecha, y hacia arriba (norte del dibujo) -> three: x, -z ; altura y
  function build(sc) {
    var g = new T.Group(); g.name = 'apartment';
    var H = sc.h || 2.45, t = sc.t || 0.15, dh = sc.door_h || 2.1, sill = sc.sill || 0.9, wh = sc.win_h || 1.2;
    var wallM = new T.MeshStandardMaterial({ color: 0xf3f0ea, roughness: 0.92 });
    var lintM = wallM;
    var glassM = new T.MeshPhysicalMaterial({ color: 0xbfdcff, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.35, metalness: 0 });
    var frameM = new T.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.5 });
    function box(x0, y0, x1, y1, z0, z1, m, name) {
      var w = Math.max(0.01, x1 - x0), d = Math.max(0.01, y1 - y0), h = Math.max(0.01, z1 - z0);
      var b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
      b.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2); b.castShadow = b.receiveShadow = true; if (name) b.name = name;
      g.add(b); return b;
    }
    sc.walls.forEach(function (w) { box(w[0], w[1], w[2], w[3], 0, H, wallM, 'wall'); });
    sc.ops.forEach(function (o) {
      var b = o.b.slice();
      // el vano ocupa todo el espesor del muro
      if (o.o === 'h') { var cy = (b[1] + b[3]) / 2; b[1] = cy - t / 2; b[3] = cy + t / 2; } else { var cx = (b[0] + b[2]) / 2; b[0] = cx - t / 2; b[2] = cx + t / 2; }
      if (o.k === 'gap') { box(b[0], b[1], b[2], b[3], 0, H, wallM, 'wall'); return; }
      if (o.k === 'door') { box(b[0], b[1], b[2], b[3], dh, H, lintM, 'lintel'); return; }
      var top = Math.min(H - 0.05, sill + wh + (H - sill - wh > 0.6 ? 0.2 : 0));
      box(b[0], b[1], b[2], b[3], 0, sill, wallM, 'sill'); box(b[0], b[1], b[2], b[3], top, H, lintM, 'lintel');
      var gl = o.o === 'h' ? box(b[0], (b[1] + b[3]) / 2 - 0.01, b[2], (b[1] + b[3]) / 2 + 0.01, sill, top, glassM, 'glass') : box((b[0] + b[2]) / 2 - 0.01, b[1], (b[0] + b[2]) / 2 + 0.01, b[3], sill, top, glassM, 'glass');
      gl.castShadow = false;
      // marco
      if (o.o === 'h') { box(b[0], b[1], b[0] + 0.04, b[3], sill, top, frameM, 'frame'); box(b[2] - 0.04, b[1], b[2], b[3], sill, top, frameM, 'frame'); }
      else { box(b[0], b[1], b[2], b[1] + 0.04, sill, top, frameM, 'frame'); box(b[0], b[3] - 0.04, b[2], b[3], sill, top, frameM, 'frame'); }
    });
    // pisos (y cielos, ocultos en la vista de casa de muñecas)
    var floors = new T.Group(), ceils = new T.Group(), labels = new T.Group();
    floors.name = 'floors'; ceils.name = 'ceilings'; labels.name = 'labels';
    var ceilM = new T.MeshStandardMaterial({ color: 0xfbfaf7, roughness: 1, side: T.DoubleSide, emissive: 0x77746c });   // seen from below a ceiling only gets bounce light: keep it white, not grey
    var mats = {};
    sc.rooms.forEach(function (r) {
      if (!r.poly || r.poly.length < 3) return;
      var sh = new T.Shape(r.poly.map(function (p) { return new T.Vector2(p[0], p[1]); }));
      var geo = new T.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2);
      var key = r.ext ? 'exterior' : r.floor || '';
      var m = mats[key] || (mats[key] = new T.MeshStandardMaterial({ map: floorTex(key), roughness: key === 'porcelain' ? 0.35 : 0.8 }));
      // UV en metros para que la textura quede a escala
      var pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
      for (var i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i); uv[2 * i + 1] = -pos.getZ(i); }
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      var f = new T.Mesh(geo, m); f.receiveShadow = true; f.name = 'floor ' + r.name; floors.add(f);
      if (!r.ext) { var cg = new T.ShapeGeometry(sh); cg.rotateX(-Math.PI / 2); var c = new T.Mesh(cg, ceilM); c.position.y = H; c.castShadow = true; c.name = 'ceiling ' + r.name; ceils.add(c); }
      var l = label(r.name, (r.area || 0).toFixed(1) + ' m²'); l.position.set(r.c[0], H + 0.6, -r.c[1]); labels.add(l);
    });
    // losa bajo todo (para que no flote)
    var slab = new T.Mesh(new T.BoxGeometry(sc.W + 0.6, 0.12, sc.H + 0.6), new T.MeshStandardMaterial({ color: 0x3a3a38, roughness: 1 }));
    slab.position.set(sc.W / 2, -0.065, -sc.H / 2); slab.receiveShadow = true; slab.name = 'slab';
    g.add(floors); g.add(ceils); g.add(labels); g.add(slab);
    if (sc.furn && sc.furn.length) g.add(furnish(sc.furn));
    ceils.visible = false;
    return g;
  }

  // ---------- furniture: the pieces of A-106, as simple blocks at catalogue sizes ----------
  // each piece: k type, x y centre (m), w width, d depth, a angle of its front (deg; 0 = back to the north), h height
  function furnish(list) {
    var G = new T.Group(); G.name = 'furniture';
    var M = {}, mat = function (c, r, m) { var k = c + ':' + (r || 0.8); return M[k] || (M[k] = new T.MeshStandardMaterial({ color: c, roughness: r || 0.8, metalness: m || 0 })); };
    var FAB = 0x8fa3ab, FAB2 = 0x71878f, WOOD = 0xa9774b, WOOD2 = 0x8a5f3b, LIN = 0xf4f1ea, STEEL = 0xc9cdd1, DARK = 0x2f3235, WHITE = 0xf1f1ef;
    function blk(p, w, h, d, x, y, z, m) {
      var b = new T.Mesh(new T.BoxGeometry(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d)), m);
      b.position.set(x, y + h / 2, z); b.castShadow = b.receiveShadow = true; p.add(b); return b;
    }
    function legs(p, w, d, h, m) { var e = 0.04; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { blk(p, e, h, e, s[0] * (w / 2 - e), 0, s[1] * (d / 2 - e), m); }); }
    list.forEach(function (f) {
      var p = new T.Group(), w = f.w || 0.5, d = f.d || 0.5, k = f.k, back = -d / 2;   // local: back of the piece towards -z
      if (k === 'sofa' || k === 'armchair') {
        blk(p, w, 0.42, d, 0, 0, 0, mat(FAB)); blk(p, w, 0.85, 0.2, 0, 0, back + 0.1, mat(FAB2));
        blk(p, 0.16, 0.62, d, -w / 2 + 0.08, 0, 0, mat(FAB2)); blk(p, 0.16, 0.62, d, w / 2 - 0.08, 0, 0, mat(FAB2));
      } else if (k === 'bed') {
        blk(p, w, 0.3, d, 0, 0, 0, mat(WOOD2)); blk(p, w - 0.06, 0.2, d - 0.08, 0, 0.3, 0.02, mat(LIN, 0.95));
        blk(p, w, 1.0, 0.07, 0, 0, back + 0.035, mat(WOOD2));
        var pw = w > 1.2 ? (w - 0.3) / 2 : w - 0.2;
        (w > 1.2 ? [-1, 1] : [0]).forEach(function (sx) { blk(p, pw, 0.12, 0.38, sx * (pw / 2 + 0.05), 0.5, back + 0.3, mat(0xffffff, 0.95)); });
        blk(p, w - 0.04, 0.03, d * 0.4, 0, 0.5, d * 0.25, mat(0xc98b6b, 0.95));
      } else if (k === 'dining_table' || k === 'desk' || k === 'coffee_table' || k === 'table') {
        var h = f.h || (k === 'coffee_table' ? 0.45 : 0.76);
        blk(p, w, 0.04, d, 0, h - 0.04, 0, mat(WOOD)); legs(p, w, d, h - 0.04, mat(WOOD2));
      } else if (k === 'chair' || k === 'stool') {
        blk(p, w, 0.04, d, 0, 0.44, 0, mat(k === 'stool' ? DARK : WOOD)); legs(p, w, d, 0.44, mat(DARK));
        if (k === 'chair') blk(p, w, 0.42, 0.04, 0, 0.48, back + 0.02, mat(WOOD));
      } else if (k === 'fridge') {
        blk(p, w, f.h || 1.8, d, 0, 0, 0, mat(STEEL, 0.35, 0.6)); blk(p, 0.02, 0.5, 0.02, w / 2 - 0.08, 1.1, d / 2 + 0.01, mat(DARK));
      } else if (k === 'washer') {
        blk(p, w, 0.85, d, 0, 0, 0, mat(WHITE, 0.4));
      } else if (k === 'tv_unit') {
        blk(p, w, 0.5, d, 0, 0, 0, mat(DARK, 0.6)); blk(p, Math.min(w, 1.4), 0.75, 0.05, 0, 0.55, back + 0.05, mat(0x111214, 0.3));
      } else if (k === 'nightstand') {
        blk(p, w, 0.5, d, 0, 0, 0, mat(WOOD));
      } else if (k === 'toilet') {
        blk(p, w * 0.8, 0.4, d * 0.7, 0, 0, d * 0.12, mat(WHITE, 0.3)); blk(p, w, 0.75, 0.18, 0, 0, back + 0.09, mat(WHITE, 0.3));
      } else if (k === 'lavatory') {
        blk(p, w, 0.85, d, 0, 0, 0, mat(WHITE, 0.3));
      } else if (k === 'bathtub') {
        blk(p, w, 0.55, d, 0, 0, 0, mat(WHITE, 0.3));
      } else if (k === 'shower') {
        blk(p, w, 0.05, d, 0, 0, 0, mat(WHITE, 0.3));
      } else if (k === 'counter') {
        blk(p, w, 0.86, d, 0, 0, 0, mat(0xe9e6e0, 0.6)); blk(p, w, 0.04, d, 0, 0.86, 0, mat(0x3b3d40, 0.4));
      } else if (k === 'plant') {
        blk(p, 0.3, 0.35, 0.3, 0, 0, 0, mat(0xd8d2c8)); var s = new T.Mesh(new T.SphereGeometry(0.32, 14, 10), mat(0x5f8f4e, 0.9)); s.position.y = 0.75; s.castShadow = true; p.add(s);
      } else {
        blk(p, w, f.h || 0.5, d, 0, 0, 0, mat(0xd9d5cd));
      }
      if (f.mine) { var ring = blk(p, w + 0.08, 0.012, d + 0.08, 0, -0.004, 0, mat(f.ok === false ? 0xe5484d : 0x2f81f7, 0.5)); ring.castShadow = false; }   // your own pieces: blue footprint, red if it does not get in
      p.position.set(f.x, 0.005, -f.y); p.rotation.y = (f.a || 0) * Math.PI / 180; p.name = k; G.add(p);
    });
    return G;
  }

  // ---------- «will my furniture fit?»: the person's own pieces, through the doors on their way in, then placed ----------
  var LEAF = 0.07, TALL = { sofa: 0.85, armchair: 0.85, bed: 0.55, dining_table: 0.76, desk: 0.76, fridge: 1.8, washer: 0.85, tv_unit: 0.5, wardrobe: 2.0, bookcase: 1.9, piano: 1.3, table: 0.76, chair: 0.9, nightstand: 0.55, dresser: 0.9 };
  var KINDS = [
    [/sof[aá]|couch|settee|sectional/i, 'sofa', 'living'], [/armchair|butaca|sill[oó]n|poltrona/i, 'armchair', 'living'],
    [/\bbed\b|cama|mattress|colch[oó]n|crib|cuna/i, 'bed', 'bed'], [/fridge|refrigerat|nevera|refrigerador|heladera/i, 'fridge', 'kitchen'],
    [/washer|washing|lavadora|dryer|secadora/i, 'washer', 'kitchen'], [/dining|comedor/i, 'dining_table', 'living'],
    [/desk|escritorio/i, 'desk', 'bed'], [/\btv\b|tele|television|mueble tv|media/i, 'tv_unit', 'living'],
    [/wardrobe|closet|cl[oó]set|armario|ropero/i, 'wardrobe', 'bed'], [/book|librer|estante|shel/i, 'bookcase', 'living'],
    [/piano/i, 'piano', 'living'], [/nightstand|mesa de noche|mesita/i, 'nightstand', 'bed'], [/dresser|c[oó]moda|chest/i, 'dresser', 'bed'],
    [/table|mesa/i, 'dining_table', 'living'], [/chair|silla/i, 'chair', 'living']
  ];
  // one line per piece, as people write it: "sofa 220 x 90 x 85", "cama 160x200", "fridge 0.7 x 0.7 x 1.8 kitchen"
  function parseItems(text) {
    return String(text || '').split(/\n|;/).map(function (line) {
      var t = line.trim(); if (!t) return null;
      // the space it goes to, if the line names one ("bed 160 x 200 bedroom 2", "nevera en la cocina")
      var RM = /\b(?:(?:in|en|to|al?|para|into)\s+(?:the\s+|la\s+|el\s+)?)?((?:master\s+)?(?:bedroom|alcoba|habitaci[oó]n|dormitorio|cuarto|sala|living|cocina|kitchen|ba[ñn]o|bath\w*|comedor|dining|estudio|study)(?:\s*\d+)?)\s*$/i;
      var rm = t.match(RM), room = rm ? rm[1] : ''; if (rm) t = t.slice(0, rm.index).trim();
      var nums = (t.match(/\d+(?:[.,]\d+)?/g) || []).map(function (x) { return parseFloat(x.replace(',', '.')); }).slice(0, 3);
      if (nums.length < 2) return { name: t, err: 'needs at least two sizes, e.g. 220 x 90' };
      var cm = nums.some(function (v) { return v > 10; }) || /\bcm\b/i.test(t), mm = /\bmm\b/i.test(t);
      nums = nums.map(function (v) { return mm ? v / 1000 : cm ? v / 100 : v; });
      var name = t.replace(/\d+(?:[.,]\d+)?\s*(cm|mm|m)?/gi, '').replace(/[x×*]/gi, ' ').replace(/\s+/g, ' ').trim();
      var hit = KINDS.filter(function (k) { return k[0].test(name); })[0], kind = hit ? hit[1] : 'other';
      var w = Math.max(nums[0], nums[1]), d = Math.min(nums[0], nums[1]), h = nums[2] || TALL[kind] || 0.9;
      if (kind === 'bed' && !nums[2]) h = 0.55;
      return { name: name || kind, kind: kind, w: w, d: d, h: h, room: room, want: hit ? hit[2] : 'living' };
    }).filter(Boolean);
  }
  function doorsOf(sc) {
    var out = [], H = sc.door_h || 2.1;
    sc.ops.forEach(function (o) {
      if (o.k !== 'door') return;
      var cx = (o.b[0] + o.b[2]) / 2, cy = (o.b[1] + o.b[3]) / 2, h = o.o === 'h', e = 0.55, wid = h ? o.b[2] - o.b[0] : o.b[3] - o.b[1];
      var p1 = h ? [cx, cy + e] : [cx + e, cy], p2 = h ? [cx, cy - e] : [cx - e, cy];
      var r = [roomAt(sc, p1[0], p1[1]), roomAt(sc, p2[0], p2[1])];
      var swing = !o.s || !/sliding|opening/.test(o.s);
      out.push({ c: [cx, cy], r: r, w: wid, clear: swing ? wid - LEAF : wid, H: H, entry: !!o.e || (!!r[0] !== !!r[1]), o: o });
    });
    return out;
  }
  function pickRoom(sc, it) {
    var rooms = sc.rooms.filter(function (r) { return !r.ext && r.poly; });
    var q = (it.room || '').toLowerCase().replace(/[^a-z0-9áéíóúñ ]/g, ' ').trim();
    if (q) {
      var byName = rooms.filter(function (r) { return r.name.toLowerCase().indexOf(q) >= 0; })[0]; if (byName) return byName;
      var ES = { 'alcoba': 'bed', 'habitaci': 'bed', 'dormitorio': 'bed', 'cuarto': 'bed', 'sala': 'living', 'cocina': 'kitchen', 'baño': 'bath', 'bano': 'bath', 'bedroom': 'bed', 'living': 'living', 'kitchen': 'kitchen' };
      var ty = Object.keys(ES).filter(function (k) { return q.indexOf(k) >= 0; }).map(function (k) { return ES[k]; })[0];
      var n = (q.match(/\d+/) || [])[0];
      var c = rooms.filter(function (r) { return (!ty || r.type === ty || (ty === 'kitchen' && /kitchen|living/.test(r.type + r.name.toLowerCase()))) && (!n || r.name.indexOf(n) >= 0); });
      if (c.length) return c[0];
    }
    var want = it.want || 'living';
    var cands = rooms.filter(function (r) { return r.type === want || (want === 'kitchen' && /kitch|cocina/i.test(r.name)); });
    if (!cands.length && want === 'kitchen') cands = rooms.filter(function (r) { return r.type === 'living'; });
    if (!cands.length) cands = rooms.filter(function (r) { return r.type === 'living'; });
    if (!cands.length) cands = rooms;
    return cands.sort(function (a, b) { return b.area - a.area; })[0];
  }
  // doors from the front door to a space: fewest doors first
  function wayIn(sc, doors, room) {
    var entry = doors.filter(function (d) { return d.entry; })[0]; if (!entry) return null;
    var start = entry.r[0] || entry.r[1], prev = new Map([[start, null]]), q = [start];
    while (q.length) {
      var r = q.shift(); if (r === room) break;
      doors.forEach(function (d) { if (d.entry || !d.r[0] || !d.r[1]) return; var k = d.r[0] === r ? 1 : d.r[1] === r ? 0 : -1; if (k < 0 || prev.has(d.r[k])) return; prev.set(d.r[k], { from: r, door: d }); q.push(d.r[k]); });
    }
    var first = Object.assign({}, entry, { to: start });
    if (!prev.has(room)) return [first];
    var path = [], cur = room; while (prev.get(cur)) { path.unshift(Object.assign({}, prev.get(cur).door, { to: cur })); cur = prev.get(cur).from; }
    return [first].concat(path);
  }
  function footprint(x, y, w, d, a) {
    var r = a * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r), vx = -Math.sin(r), vy = Math.cos(r);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) { return [x + ux * s[0] * w / 2 + vx * s[1] * d / 2, y + uy * s[0] * w / 2 + vy * s[1] * d / 2]; });
  }
  function overlaps(A, B) {   // separating axis on two rectangles
    var ax = function (P) { return [[P[1][0] - P[0][0], P[1][1] - P[0][1]], [P[3][0] - P[0][0], P[3][1] - P[0][1]]]; };
    return ax(A).concat(ax(B)).every(function (n) {
      var pa = A.map(function (p) { return p[0] * n[0] + p[1] * n[1]; }), pb = B.map(function (p) { return p[0] * n[0] + p[1] * n[1]; });
      return Math.max.apply(null, pa) > Math.min.apply(null, pb) + 1e-3 && Math.max.apply(null, pb) > Math.min.apply(null, pa) + 1e-3;
    });
  }
  function edgeDist(P, x, y) {
    var m = 1e9; for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      var ax = P[j][0], ay = P[j][1], bx = P[i][0], by = P[i][1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
      var t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); m = Math.min(m, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
    return m;
  }
  // a place for the piece: where the brochure had one like it, else against a wall, clear of the rest and of the doors
  function place(sc, room, it, others, doors) {
    var P = room.poly, box = function (f) { return footprint(f.x, f.y, f.w, f.d, f.a || 0); };
    var ok = function (x, y, a) {
      var F = footprint(x, y, it.w, it.d, a);
      if (!F.every(function (p) { return inPoly(p[0], p[1], P) && edgeDist(P, p[0], p[1]) > -1e-6; })) return false;
      if (others.some(function (o) { return overlaps(F, box(o)); })) return false;
      return !doors.some(function (dd) { return Math.hypot(dd.c[0] - x, dd.c[1] - y) < Math.hypot(it.w, it.d) / 2 + 0.75; });
    };
    var same = others.filter(function (o) { return o.k === it.kind && inPoly(o.x, o.y, P); })[0];
    if (same) {
      var rest = others.filter(function (o) { return o !== same && o.w * o.d > 0.5; });   // in its place: small pieces around it (nightstands, a coffee table) can move
      var F0 = footprint(same.x, same.y, it.w, it.d, same.a || 0);
      if (F0.every(function (p) { return inPoly(p[0], p[1], P); }) && !rest.some(function (o) { return overlaps(F0, box(o)); }))
        return { x: same.x, y: same.y, a: same.a || 0, replaces: same, moves: others.filter(function (o) { return o !== same && o.w * o.d <= 0.5 && overlaps(F0, box(o)); }) };
    }
    if (same) others = others.filter(function (o) { return o !== same; });   // your bed takes the place of the drawn one, even if it goes elsewhere
    var xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; }), best = null;
    for (var x = Math.min.apply(null, xs); x <= Math.max.apply(null, xs); x += 0.1) for (var y = Math.min.apply(null, ys); y <= Math.max.apply(null, ys); y += 0.1)
      [0, 90, 180, 270].forEach(function (a) {
        if (!ok(x, y, a)) return;
        var r = a * Math.PI / 180, bx = x - Math.sin(r) * it.d / 2, by = y + Math.cos(r) * it.d / 2;   // the middle of its back
        var sc2 = edgeDist(P, bx, by) * 10 + Math.hypot(x - room.c[0], y - room.c[1]) * 0.05;      // back against a wall, then near the middle
        if (!best || sc2 < best.s) best = { x: x, y: y, a: a, s: sc2, replaces: same || null };
      });
    return best;
  }
  function fit(sc, items) {
    var doors = doorsOf(sc), furn = (sc.furn || []).filter(function (f) { return !f.mine; }), out = [];
    items.forEach(function (it) {
      if (it.err) { out.push({ it: it, status: 'error', why: it.err }); return; }
      var room = pickRoom(sc, it), way = room ? wayIn(sc, doors, room) : null;
      var dims = [it.w, it.d, it.h].sort(function (a, b) { return a - b; }), a = dims[0], b = dims[1];
      var status = 'fits', limit = null;
      (way || []).forEach(function (d) {
        var st = a <= d.clear - 0.05 && b <= d.H - 0.05 ? 'fits' : a <= d.clear && b <= d.H ? 'tight' : 'no';
        if (st === 'no' || (st === 'tight' && status === 'fits')) { status = st; limit = d; }
        if (!limit || d.clear < limit.clear) { if (status === 'fits') limit = d; }
      });
      var how = a !== it.h ? 'upright' : it.kind === 'bed' ? 'on its side' : 'tipped back';   // as A-106 says it
      var spot = room ? place(sc, room, it, furn, doors) : null;
      if (spot) {
        if (spot.replaces) furn = furn.filter(function (f) { return f !== spot.replaces && (spot.moves || []).indexOf(f) < 0; });
        furn.push({ k: it.kind === 'other' ? 'box' : it.kind, x: spot.x, y: spot.y, w: it.w, d: it.d, a: spot.a, h: it.h, mine: true, ok: status !== 'no', label: it.name });
      }
      out.push({ it: it, room: room, way: way, status: status, limit: limit, how: how, min: a, placed: spot, replaced: spot && spot.replaces ? spot.replaces.k : null });
    });
    return { rows: out, furn: furn };
  }
  // the plan seen from above, with the person's pieces in blue (red: do not get in), for the panel
  function planSvg(sc, furn, ways) {
    var W = sc.W, H = sc.H, k = 100, pad = 0.3, s = function (v) { return (v * k).toFixed(1); };
    var o = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + s(-pad) + ' ' + s(-pad) + ' ' + s(W + 2 * pad) + ' ' + s(H + 2 * pad) + '"><g transform="matrix(1 0 0 -1 0 ' + s(H) + ')">';
    sc.rooms.forEach(function (r) { if (!r.poly) return; o += '<polygon points="' + r.poly.map(function (p) { return s(p[0]) + ',' + s(p[1]); }).join(' ') + '" fill="' + (r.ext ? '#1d2a1f' : '#26262a') + '"/>'; });
    sc.walls.forEach(function (w) { o += '<rect x="' + s(w[0]) + '" y="' + s(w[1]) + '" width="' + s(w[2] - w[0]) + '" height="' + s(w[3] - w[1]) + '" fill="#e8e6e0"/>'; });
    (ways || []).forEach(function (d) { o += '<circle cx="' + s(d.c[0]) + '" cy="' + s(d.c[1]) + '" r="9" fill="' + (d.bad ? '#e5484d' : '#3fb950') + '"/>'; });
    furn.forEach(function (f) {
      var F = footprint(f.x, f.y, f.w, f.d, f.a || 0);
      o += '<polygon points="' + F.map(function (p) { return s(p[0]) + ',' + s(p[1]); }).join(' ') + '" fill="' + (f.mine ? (f.ok === false ? '#e5484d' : '#2f81f7') : '#55555c') + '" fill-opacity="' + (f.mine ? 0.85 : 0.6) + '"/>';
    });
    o += '</g>';
    furn.forEach(function (f) { if (f.mine) o += '<text x="' + s(f.x) + '" y="' + s(H - f.y) + '" font-size="22" fill="#fff" text-anchor="middle" dominant-baseline="middle" font-family="Inter,system-ui,sans-serif">' + String(f.label || f.k).slice(0, 14).replace(/[<&>]/g, '') + '</text>'; });
    return o + '</svg>';
  }

  // ---------- viewer ----------
  function open(sc, el) {
    return lib().then(function (L) {
      close();
      var w = el.clientWidth || 800, h = el.clientHeight || 520;
      var rd = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      rd.setPixelRatio(Math.min(2, root.devicePixelRatio || 1)); rd.setSize(w, h); rd.shadowMap.enabled = !/iP(hone|ad)|Android/i.test(navigator.userAgent);
      rd.shadowMap.type = T.PCFSoftShadowMap; rd.toneMapping = T.ACESFilmicToneMapping; rd.outputColorSpace = T.SRGBColorSpace;
      el.innerHTML = ''; el.appendChild(rd.domElement);
      var scene = new T.Scene(); scene.background = new T.Color(0x111110);
      var cam = new T.PerspectiveCamera(50, w / h, 0.05, 200);
      scene.add(new T.HemisphereLight(0xfff6e8, 0x5a5650, 1.9)); scene.add(new T.AmbientLight(0xffffff, 0.35));
      var sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(sc.W * 0.2 - 4, 9, -sc.H * 0.2 + 6); sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; var s = Math.max(sc.W, sc.H); sun.shadow.camera.left = -s; sun.shadow.camera.right = s; sun.shadow.camera.top = s; sun.shadow.camera.bottom = -s;
      sun.target.position.set(sc.W / 2, 0, -sc.H / 2); scene.add(sun); scene.add(sun.target);
      var apt = build(sc); scene.add(apt);
      var ctl = new L.OrbitControls(cam, rd.domElement); ctl.enableDamping = true;
      st = { rd: rd, scene: scene, cam: cam, ctl: ctl, apt: apt, sc: sc, el: el, L: L, raf: 0, mode: 'house', sun: sun };
      house();
      function loop(now) {
        st.raf = requestAnimationFrame(loop);
        if (st.tour) tourStep(now || performance.now()); else ctl.update();
        rd.render(scene, cam);
        if (st.rec) st.rec.frame();
      }
      loop();
      // touching the view during the walk-through hands it back to the person, where the camera is
      ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) {
        rd.domElement.addEventListener(ev, function () { if (st && st.tour && !st.rec) stopTour(true); }, { passive: true });
      });
      st.onResize = function () { var W = el.clientWidth, Hh = el.clientHeight; if (!W || !Hh) return; rd.setSize(W, Hh); cam.aspect = W / Hh; cam.updateProjectionMatrix(); };
      root.addEventListener('resize', st.onResize);
      return { rooms: sc.rooms.filter(function (r) { return !r.ext; }).map(function (r) { return r.name; }) };
    });
  }

  function vis(name, v) { var o = st.apt.getObjectByName(name); if (o) o.visible = v; }
  function house() {
    if (!st) return;
    if (st.tour && !st.rec) { st.tour = null; st.ctl.enabled = true; sky(false); }
    var sc = st.sc, s = Math.max(sc.W, sc.H);
    vis('ceilings', false); vis('labels', true);
    st.ctl.target.set(sc.W / 2, 0.6, -sc.H / 2);
    st.cam.position.set(sc.W / 2 + s * 0.1, s * 0.75 + 1.5, -sc.H / 2 + s * 0.7);
    st.ctl.minDistance = 2; st.ctl.maxDistance = s * 3; st.ctl.minPolarAngle = 0; st.ctl.maxPolarAngle = Math.PI * 0.49; st.ctl.enablePan = true; st.ctl.enableZoom = true;
    st.cam.fov = 45; st.cam.updateProjectionMatrix(); st.ctl.update(); st.mode = 'house';
  }
  // de pie en un espacio, a 1,60 m, mirando hacia el centro del apartamento; arrastrar = girar la cabeza
  function stand(name) {
    if (!st) return;
    if (st.tour && !st.rec) { st.tour = null; st.ctl.enabled = true; sky(false); }
    var sc = st.sc, r = sc.rooms.filter(function (x) { return x.name === name; })[0]; if (!r) return;
    vis('ceilings', true); vis('labels', false);
    var dx = sc.W / 2 - r.c[0], dy = sc.H / 2 - r.c[1], d = Math.hypot(dx, dy);
    if (d < 0.3) { dx = 1; dy = 0; d = 1; }
    var ux = dx / d, uy = dy / d, back = Math.min(0.8, 0.25 * Math.sqrt(r.area || 9));
    var px = r.c[0] - ux * back, py = r.c[1] - uy * back, k = 0.35;
    st.ctl.enableDamping = false;
    st.ctl.minDistance = k; st.ctl.maxDistance = k; st.ctl.enablePan = false; st.ctl.enableZoom = false;
    st.ctl.minPolarAngle = Math.PI * 0.2; st.ctl.maxPolarAngle = Math.PI * 0.8;
    // la cámara gira alrededor de un punto 35 cm delante de los ojos: se siente como mirar alrededor
    st.ctl.target.set(px + ux * k, 1.55, -(py + uy * k));
    st.cam.position.set(px, 1.6, -py);
    st.cam.fov = 72; st.cam.updateProjectionMatrix(); st.ctl.update(); st.ctl.enableDamping = true; st.mode = 'stand';
  }
  // ---------- walk-through: in by the front door, then every space through its doors, at eye height ----------
  function inPoly(x, y, P) {
    var c = false;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      var xi = P[i][0], yi = P[i][1], xj = P[j][0], yj = P[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function roomAt(sc, x, y) { var r = sc.rooms.filter(function (q) { return !q.ext && q.poly && inPoly(x, y, q.poly); }); return r[0] || null; }
  // a free spot near the middle of a space: the centre, nudged off the furniture when it lands on a piece
  function spot(sc, r) {
    var cx = r.c[0], cy = r.c[1], best = [cx, cy], bd = 1e9;
    var hit = function (x, y) { return (sc.furn || []).some(function (f) { var R = Math.max(f.w, f.d) / 2 + 0.35; return Math.abs(f.x - x) < R && Math.abs(f.y - y) < R && (f.h || 0.5) > 0.3; }); };
    for (var rr = 0; rr <= 1.6; rr += 0.2) for (var a = 0; a < 6.28; a += 0.6) {
      var x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
      if (!inPoly(x, y, r.poly) || hit(x, y)) continue;
      if (rr < bd) { bd = rr; best = [x, y]; }
    }
    return best;
  }
  // which way a person standing at (x, y) would look: towards the deepest view across the space
  function view(r, x, y) {
    var P = r.poly, best = 0, bd = -1, D = [];
    for (var i = 0; i < 48; i++) {
      var a = i / 48 * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), m = 30;
      for (var j = 0, k = P.length - 1; j < P.length; k = j++) {
        var ex = P[j][0] - P[k][0], ey = P[j][1] - P[k][1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
        var t = ((P[k][0] - x) * ey - (P[k][1] - y) * ex) / den, u = ((P[k][0] - x) * dy - (P[k][1] - y) * dx) / den;
        if (t > 0 && u >= 0 && u <= 1) m = Math.min(m, t);
      }
      D.push(m);
    }
    for (i = 0; i < 48; i++) { var v = 0; for (var q = -4; q <= 4; q++) v += D[(i + q + 48) % 48]; if (v > bd) { bd = v; best = i; } }
    return best / 48 * Math.PI * 2;
  }
  function route(sc) {
    var doors = [], entry = null;
    sc.ops.forEach(function (o) {
      if (o.k !== 'door') return;
      var cx = (o.b[0] + o.b[2]) / 2, cy = (o.b[1] + o.b[3]) / 2, h = o.o === 'h', e = 0.55;
      var p1 = h ? [cx, cy + e] : [cx + e, cy], p2 = h ? [cx, cy - e] : [cx - e, cy];
      var d = { c: [cx, cy], p: [p1, p2], r: [roomAt(sc, p1[0], p1[1]), roomAt(sc, p2[0], p2[1])] };
      if (!d.r[0] && !d.r[1]) return;
      if (!d.r[0] || !d.r[1]) { if (!entry) entry = d; return; }
      if (d.r[0] !== d.r[1]) doors.push(d);
    });
    var rooms = sc.rooms.filter(function (r) { return !r.ext && r.poly; });
    if (!rooms.length) return null;
    var pts = [], seen = new Set();
    var go = function (p, room, look) { pts.push({ x: p[0], y: p[1], room: room || null, look: !!look }); };
    var first;
    if (entry) {
      var out = entry.r[0] ? 1 : 0, inn = 1 - out, o = entry.p[out], i = entry.p[inn];
      first = entry.r[inn];
      go([o[0] + (o[0] - entry.c[0]) * 1.6, o[1] + (o[1] - entry.c[1]) * 1.6], null); go(o, null); go(entry.c, null); go(i, first);
      var arrive0 = [entry.c, i];
    } else {
      first = rooms.slice().sort(function (a, b) { return b.area - a.area; })[0];
    }
    // look from a step inside the door, as a visitor would: a small bedroom seen from its middle is all bed and wall
    var inside = function (r, a) {
      if (!a) return spot(sc, r);
      var dx = a[1][0] - a[0][0], dy = a[1][1] - a[0][1], L = Math.hypot(dx, dy) || 1;
      for (var k = 1.0; k >= 0.55; k -= 0.15) { var x = a[0][0] + dx / L * k, y = a[0][1] + dy / L * k; if (inPoly(x, y, r.poly)) return [x, y]; }
      return a[1];
    };
    (function visit(r, arrive) {
      seen.add(r); var sp = inside(r, arrive); go(sp, r, true); pts[pts.length - 1].yaw = view(r, sp[0], sp[1]);
      doors.forEach(function (d) {
        var k = d.r[0] === r ? 0 : d.r[1] === r ? 1 : -1; if (k < 0) return;
        var n = d.r[1 - k]; if (seen.has(n)) return;
        go(d.p[k], r); go(d.c, r); go(d.p[1 - k], n);
        visit(n, [d.c, d.p[1 - k]]);
        go(d.p[1 - k], n); go(d.c, r); go(d.p[k], r);
      });
    })(first, entry ? arrive0 : null);
    rooms.forEach(function (r) { if (!seen.has(r)) { var sp = spot(sc, r); go(sp, r, true); pts[pts.length - 1].yaw = view(r, sp[0], sp[1]); seen.add(r); } });   // spaces with no door found: visit them anyway
    while (pts.length > 1 && !pts[pts.length - 1].look) pts.pop();   // end in the last space, not walking back
    // the plan: walk legs at a calm pace, and a slow look around in the middle of each space
    var plan = [], t = 0, SPEED = 0.85, LOOK = 3.2;
    for (var j = 1; j < pts.length; j++) {
      var a0 = pts[j - 1], a1 = pts[j], L = Math.hypot(a1.x - a0.x, a1.y - a0.y);
      if (L > 0.02) { plan.push({ k: 'walk', a: a0, b: a1, t0: t, t: L / SPEED }); t += L / SPEED; }
      if (a1.look) { plan.push({ k: 'look', a: a1, t0: t, t: LOOK }); t += LOOK; }
    }
    return { plan: plan, T: t };
  }
  // daylight outside the windows while walking (the dollhouse keeps its dark backdrop)
  function sky(on) {
    // under the ceilings the sun's shadow leaks through the seams as bright streaks: inside, soft daylight from the windows instead
    st.sun.castShadow = !on; st.sun.intensity = on ? 0.9 : 1.6;
    if (!on) { st.scene.background = st.bg0 || st.scene.background; return; }
    if (!st.bg0) st.bg0 = st.scene.background;
    if (!st.sky) {
      var c = document.createElement('canvas'); c.width = 4; c.height = 256; var g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#7fb0dc'); gr.addColorStop(0.42, '#cfe2f1'); gr.addColorStop(0.5, '#eef3f4'); gr.addColorStop(0.53, '#b9c2a8'); gr.addColorStop(1, '#8e9a7c');
      g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
      st.sky = new T.CanvasTexture(c); st.sky.mapping = T.EquirectangularReflectionMapping; st.sky.colorSpace = T.SRGBColorSpace;
    }
    st.scene.background = st.sky;
  }
  function tourStart(opts) {
    if (!st) return null;
    var R = route(st.sc); if (!R || !R.plan.length) return null;
    vis('ceilings', true); vis('labels', false);
    st.ctl.enabled = false; st.cam.fov = 70; st.cam.updateProjectionMatrix(); sky(true);
    var seg0 = R.plan[0];
    st.tour = { R: R, t0: null, yaw: Math.atan2(seg0.b ? seg0.b.y - seg0.a.y : 0, seg0.b ? seg0.b.x - seg0.a.x : 1), room: undefined,
                onRoom: opts && opts.onRoom, onEnd: opts && opts.onEnd, x: seg0.a.x, y: seg0.a.y };
    st.mode = 'tour';
    return R.T;
  }
  function tourStep(now) {
    var tr = st.tour; if (tr.t0 == null) { tr.t0 = now; tr.last = now; }
    var t = (now - tr.t0) / 1000, dt = Math.min(0.1, (now - tr.last) / 1000); tr.last = now;
    var P = tr.R.plan, s = null;
    for (var i = 0; i < P.length; i++) if (t < P[i].t0 + P[i].t) { s = P[i]; break; }
    if (!s) { var end = tr.onEnd; stopTour(false); if (end) end(); return; }
    var u = (t - s.t0) / s.t, want;
    if (s.k === 'walk') {
      var e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;   // ease in and out on every leg
      tr.x = s.a.x + (s.b.x - s.a.x) * (0.15 * u + 0.85 * e); tr.y = s.a.y + (s.b.y - s.a.y) * (0.15 * u + 0.85 * e);
      want = Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x);
      var here = roomAt(st.sc, tr.x, tr.y);                            // name the space the camera is in, as soon as it is in it
      if (here && here !== tr.room) { tr.room = here; if (tr.onRoom) tr.onRoom(here); }
    } else {
      want = s.a.yaw + Math.sin(u * Math.PI * 2) * 0.75;               // face the deepest view, then look left and right
      if (s.a.room !== tr.room) { tr.room = s.a.room; if (tr.onRoom) tr.onRoom(tr.room); }
    }
    var d = Math.atan2(Math.sin(want - tr.yaw), Math.cos(want - tr.yaw));
    tr.yaw += d * Math.min(1, dt * 2.6);
    st.cam.position.set(tr.x, 1.6, -tr.y);
    st.cam.lookAt(tr.x + Math.cos(tr.yaw), 1.48, -(tr.y + Math.sin(tr.yaw)));
  }
  // stop: hand the view back where the camera stands (look around from there), or back to the dollhouse
  function stopTour(here) {
    if (!st || !st.tour) return;
    var tr = st.tour; st.tour = null; st.ctl.enabled = true; sky(false);
    if (!here) { house(); return; }
    var k = 0.35, ux = Math.cos(tr.yaw), uy = Math.sin(tr.yaw);
    st.ctl.enableDamping = false; st.ctl.minDistance = k; st.ctl.maxDistance = k; st.ctl.enablePan = false; st.ctl.enableZoom = false;
    st.ctl.minPolarAngle = Math.PI * 0.2; st.ctl.maxPolarAngle = Math.PI * 0.8;
    st.ctl.target.set(tr.x + ux * k, 1.55, -(tr.y + uy * k)); st.cam.position.set(tr.x, 1.6, -tr.y);
    st.ctl.update(); st.ctl.enableDamping = true; st.mode = 'stand';
  }
  // the walk-through as a video, recorded in the browser (MP4 where the browser can, WebM elsewhere)
  function record(opts) {
    if (!st || typeof MediaRecorder === 'undefined') return Promise.reject(new Error('This browser cannot record video.'));
    opts = opts || {};
    var src = st.rd.domElement, W = src.width - (src.width % 2), H = src.height - (src.height % 2);
    var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    var types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    var type = types.filter(function (x) { return MediaRecorder.isTypeSupported(x); })[0] || '';
    var stream = c.captureStream(30), mr = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6 } : undefined), chunks = [];
    var label = '', sub = '', fade = 0, brand = opts.brand || '';
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    return new Promise(function (res, rej) {
      mr.onstop = function () { st && (st.rec = null); res(new Blob(chunks, { type: (type || 'video/webm').split(';')[0] })); };
      mr.onerror = function (e) { st && (st.rec = null); rej(e.error || e); };
      st.rec = { frame: function () {
        g.drawImage(src, 0, 0, W, H);
        var u = Math.max(14, Math.round(H / 34));
        if (label) {                                                     // the space and its area, bottom left
          g.globalAlpha = Math.min(1, fade += 0.06);
          g.font = '600 ' + u + 'px Inter, system-ui, sans-serif'; var tw = Math.max(g.measureText(label).width, (g.font = '400 ' + Math.round(u * 0.72) + 'px Inter, system-ui, sans-serif', g.measureText(sub).width));
          g.fillStyle = 'rgba(8,10,14,.72)'; g.beginPath(); g.roundRect ? g.roundRect(u, H - u * 4.2, tw + u * 1.6, u * 3.1, u * 0.5) : g.rect(u, H - u * 4.2, tw + u * 1.6, u * 3.1); g.fill();
          g.fillStyle = '#fff'; g.font = '600 ' + u + 'px Inter, system-ui, sans-serif'; g.fillText(label, u * 1.8, H - u * 2.75);
          g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '400 ' + Math.round(u * 0.72) + 'px Inter, system-ui, sans-serif'; g.fillText(sub, u * 1.8, H - u * 1.65);
          g.globalAlpha = 1;
        }
        if (brand) { g.font = '500 ' + Math.round(u * 0.62) + 'px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(255,255,255,.7)'; g.textAlign = 'right'; g.fillText(brand, W - u, H - u); g.textAlign = 'left'; }
      } };
      var T = tourStart({
        onRoom: function (r) { label = r ? r.name.charAt(0) + r.name.slice(1).toLowerCase() : ''; sub = r ? '\u2248 ' + (r.area || 0).toFixed(1) + ' m\u00b2' : ''; fade = 0; if (opts.onRoom) opts.onRoom(r); },
        onEnd: function () { setTimeout(function () { mr.state !== 'inactive' && mr.stop(); }, 400); if (opts.onEnd) opts.onEnd(); }
      });
      if (T == null) { st.rec = null; rej(new Error('No route through this plan.')); return; }
      mr.start(500);
    });
  }
  // ---------- 360° photo of each space: a cube camera in the middle of the space at eye height, unwrapped to an
  // equirectangular JPEG with the XMP lines that Facebook, Google Photos and 360° viewers read ----------
  function gpano(jpg, W, H) {
    var x = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:GPano="http://ns.google.com/photos/1.0/panorama/" ' +
      'GPano:ProjectionType="equirectangular" GPano:UsePanoramaViewer="True" GPano:FullPanoWidthPixels="' + W + '" GPano:FullPanoHeightPixels="' + H + '" ' +
      'GPano:CroppedAreaImageWidthPixels="' + W + '" GPano:CroppedAreaImageHeightPixels="' + H + '" GPano:CroppedAreaLeftPixels="0" GPano:CroppedAreaTopPixels="0"/></rdf:RDF></x:xmpmeta>';
    var head = 'http://ns.adobe.com/xap/1.0/\0', body = new TextEncoder().encode(head + x), n = body.length + 2;
    var seg = new Uint8Array(4 + body.length); seg[0] = 0xFF; seg[1] = 0xE1; seg[2] = n >> 8; seg[3] = n & 255; seg.set(body, 4);
    var at = 2; if (jpg[2] === 0xFF && jpg[3] === 0xE0) at = 4 + ((jpg[4] << 8) | jpg[5]);   // after the JFIF block
    var out = new Uint8Array(jpg.length + seg.length); out.set(jpg.subarray(0, at), 0); out.set(seg, at); out.set(jpg.subarray(at), at + seg.length);
    return out;
  }
  function pano(name, size) {
    if (!st) return Promise.reject(new Error('no view'));
    var sc = st.sc, r = sc.rooms.filter(function (q) { return q.name === name; })[0]; if (!r || !r.poly) return Promise.reject(new Error('no such space'));
    var W = size || 2048, H = W / 2, rd = st.rd, p = spot(sc, r), was = { w: rd.domElement.width, h: rd.domElement.height, pr: rd.getPixelRatio(), bg: st.scene.background };
    if (st.tour && !st.rec) { st.tour = null; st.ctl.enabled = true; }
    vis('ceilings', true); vis('labels', false); sky(true);
    // six square views (a cube) drawn on the screen canvas, then unwrapped into one 2:1 equirectangular photo
    var S = Math.min(1024, W / 4), cam = new T.PerspectiveCamera(90, 1, 0.05, 200), P = new T.Vector3(p[0], 1.5, -p[1]);
    var F = [[1, 0, 0, 0, 1, 0], [-1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, 1, 0], [0, 0, -1, 0, 1, 0]].map(function (v) {
      var f = new T.Vector3(v[0], v[1], v[2]), u = new T.Vector3(v[3], v[4], v[5]); return { f: f, u: u, r: f.clone().cross(u) };
    });
    cancelAnimationFrame(st.raf);                                    // the view stands still while the photo is taken
    rd.setPixelRatio(1); rd.setSize(S, S, false); cam.position.copy(P);
    var fc = document.createElement('canvas'); fc.width = fc.height = S; var fx = fc.getContext('2d', { willReadFrequently: true });
    F.forEach(function (o) { cam.up.copy(o.u); cam.lookAt(P.clone().add(o.f)); cam.updateMatrixWorld(); rd.render(st.scene, cam); fx.clearRect(0, 0, S, S); fx.drawImage(rd.domElement, 0, 0); o.px = fx.getImageData(0, 0, S, S).data; });
    rd.setPixelRatio(was.pr); rd.setSize(was.w / was.pr, was.h / was.pr, false);
    var c = document.createElement('canvas'); c.width = W; c.height = H; var cx = c.getContext('2d'), img = cx.createImageData(W, H), out = img.data, yaw = Math.PI / 2 - view(r, p[0], p[1]);
    for (var y = 0; y < H; y++) {
      var lat = (0.5 - (y + 0.5) / H) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (var x = 0; x < W; x++) {
        var lon = ((x + 0.5) / W - 0.5) * 2 * Math.PI + yaw, dx = cl * Math.sin(lon), dy = sl, dz = -cl * Math.cos(lon), o = null, bd = -2;
        for (var k = 0; k < 6; k++) { var d = dx * F[k].f.x + dy * F[k].f.y + dz * F[k].f.z; if (d > bd) { bd = d; o = F[k]; } }
        var sx = (dx * o.r.x + dy * o.r.y + dz * o.r.z) / bd, sy = (dx * o.u.x + dy * o.u.y + dz * o.u.z) / bd;
        var ci = Math.min(S - 1, Math.max(0, ((sx + 1) / 2 * S) | 0)), ri = Math.min(S - 1, Math.max(0, ((1 - sy) / 2 * S) | 0)), a = (ri * S + ci) * 4, b = (y * W + x) * 4;
        out[b] = o.px[a]; out[b + 1] = o.px[a + 1]; out[b + 2] = o.px[a + 2]; out[b + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    sky(false); house(); st.onResize();
    (function loop() { st.raf = requestAnimationFrame(loop); if (st.tour) tourStep(performance.now()); else st.ctl.update(); st.rd.render(st.scene, st.cam); if (st.rec) st.rec.frame(); })();
    return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.9); }).then(function (b) { return b.arrayBuffer(); })
      .then(function (buf) { return new Blob([gpano(new Uint8Array(buf), W, H)], { type: 'image/jpeg' }); });
  }
  // a plain ZIP (stored, no compression: JPEGs are compressed already), so one download holds every space
  function zip(files) {
    var T32 = new Uint32Array(256); for (var i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T32[i] = c >>> 0; }
    var crc = function (u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = T32[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    var parts = [], cen = [], off = 0, enc = new TextEncoder();
    files.forEach(function (f) {
      var nm = enc.encode(f.name), d = f.data, cr = crc(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint32(14, cr, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true);
      var ce = new DataView(new ArrayBuffer(46)); ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint32(16, cr, true); ce.setUint32(20, d.length, true); ce.setUint32(24, d.length, true); ce.setUint16(28, nm.length, true); ce.setUint32(42, off, true);
      parts.push(h.buffer, nm, d); cen.push(ce.buffer, nm); off += 30 + nm.length + d.length;
    });
    var cl = cen.reduce(function (s, x) { return s + (x.byteLength || x.length); }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [e.buffer]), { type: 'application/zip' });
  }
  function panos(opts) {
    if (!st) return Promise.reject(new Error('no view'));
    opts = opts || {};
    var names = st.sc.rooms.filter(function (r) { return !r.ext && r.poly; }).map(function (r) { return r.name; }), out = [];
    return names.reduce(function (pr, n, i) {
      return pr.then(function () { if (opts.onStep) opts.onStep(i + 1, names.length, n); return new Promise(function (r) { setTimeout(r, 30); }); })
        .then(function () { return pano(n, opts.size); }).then(function (b) { return b.arrayBuffer(); })
        .then(function (buf) { out.push({ name: (i + 1) + '-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-360.jpg', data: new Uint8Array(buf) }); });
    }, Promise.resolve()).then(function () { return { zip: zip(out), files: out }; });
  }
  function tour(opts) { if (!st) return null; if (st.tour) stopTour(true); return tourStart(opts); }

  function close() {
    if (!st) return;
    if (st.rec) st.rec = null; st.tour = null;
    cancelAnimationFrame(st.raf); root.removeEventListener('resize', st.onResize);
    st.ctl.dispose(); st.rd.dispose(); st.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    if (st.rd.domElement.parentNode) st.rd.domElement.parentNode.removeChild(st.rd.domElement);
    st = null;
  }
  // GLB sin rótulos ni cielos ocultos: muros, vanos, pisos con su textura, cielos
  function glb() {
    if (!st) return Promise.reject(new Error('no scene'));
    var exp = new st.L.GLTFExporter(), copy = st.apt.clone(true);
    var lab = copy.getObjectByName('labels'); if (lab) copy.remove(lab);
    var ce = copy.getObjectByName('ceilings'); if (ce) ce.visible = true;
    return new Promise(function (res, rej) { exp.parse(copy, function (buf) { res(new Blob([buf], { type: 'model/gltf-binary' })); }, rej, { binary: true, onlyVisible: true }); });
  }
  function shot() { return st ? st.rd.domElement.toDataURL('image/png') : null; }

  root.ZMC3D = { open: open, close: close, house: house, stand: stand, glb: glb, shot: shot, build: build, lib: lib,
                 tour: tour, pano: pano, panos: panos, fit: fit, parseItems: parseItems, planSvg: planSvg, stopTour: function () { if (st && !st.rec) stopTour(true); }, record: record, touring: function () { return !!(st && st.tour); } };
})(window);
