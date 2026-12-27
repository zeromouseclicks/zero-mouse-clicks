/* Zero Mouse Clicks · 3D walkthrough of the plan (v0.8). Runs in the browser, no tokens, nothing uploaded.
   Builds the apartment from the same plan as the PDF: walls at the assumed clear height, doors as openings
   with a lintel, windows with sill, lintel and glass, each floor with the finish read from the brochure.
   Dollhouse view (orbit) and "stand in" each room at eye height. Exports a GLB for other 3D tools
   (for example as the structure of a generated world). window.ZMC3D = { open(scene, el), close(), glb(), tour(), record() } */
(function (root) {
  'use strict';
  var V = '0.170.0', CDN = 'https://cdn.jsdelivr.net/npm/three@' + V;
  var T = null, mods = null, st = null, K = null;

  function lib() {
    if (mods) return mods;
    mods = Promise.all([
      root.ZMCKit || new Promise(function (r, j) { var s = document.createElement('script'); s.src = '/app/kit3d.js?v1'; s.onload = r; s.onerror = j; document.head.appendChild(s); }),   // furniture and materials
      import(CDN + '/build/three.module.js'),   // the page's import map maps 'three' here and checks each file's integrity
      import(CDN + '/examples/jsm/controls/OrbitControls.js'),
      import(CDN + '/examples/jsm/exporters/GLTFExporter.js')
    ]).then(function (m) { T = m[1]; K = root.ZMCKit.make(T); return { OrbitControls: m[2].OrbitControls, GLTFExporter: m[3].GLTFExporter }; });
    mods.catch(function () { mods = null; });
    return mods;
  }

  function label(text, sub) {
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 768; c.height = 128;
    g.font = '600 38px Inter, system-ui, sans-serif'; g.textAlign = 'center';
    var w = Math.min(760, Math.max(g.measureText(text).width, 150) + 56); g.fillStyle = 'rgba(24,25,27,.82)'; g.beginPath(); g.roundRect ? g.roundRect(384 - w / 2, 14, w, 100, 50) : g.rect(384 - w / 2, 14, w, 100); g.fill();
    g.fillStyle = '#fff'; g.fillText(text, 384, 60, 700); g.font = '400 27px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.72)'; g.fillText(sub, 384, 95);
    var tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
    s.scale.set(2.3, 0.383, 1); s.renderOrder = 10; s.userData.label = true;
    return s;
  }

  // ---------- build the apartment ----------
  // plano: x a la derecha, y hacia arriba (norte del dibujo) -> three: x, -z ; altura y
  // Names the move-in animation relies on: wall, lintel, sill, glass, frame (one mesh each, boxes centred on their own origin),
  // and the group «furniture» with one group per piece (userData.item).
  function build(sc) {
    var g = new T.Group(); g.name = 'apartment';
    var H = sc.h || 2.45, t = sc.t || 0.15, dh = sc.door_h || 2.1, sill = sc.sill || 0.9, wh = sc.win_h || 1.2;
    var wallM = K.mat(0xf4f2ee, { roughness: 0.94, envMapIntensity: 0.75 }), cutM = K.mat(0x45474b, { roughness: 0.9 });   // the cut through the walls reads dark, as on the plan
    var cutTop = [wallM, wallM, cutM, wallM, wallM, wallM];
    var glassM = K.mat(0xc4dbe4, { roughness: 0.04, metalness: 0, transparent: true, opacity: 0.20, envMapIntensity: 1.6 });
    var frameM = K.mat(0x2b2d30, { roughness: 0.45, metalness: 0.4 }), baseM = K.mat(0xfbfaf6, { roughness: 0.6 }), oakM = K.wood(0xd2a676), jambM = K.mat(0xf8f6f1, { roughness: 0.55 }), sillM = K.mat(0xe8e4dc, { roughness: 0.35 });
    function box(x0, y0, x1, y1, z0, z1, m, name, into) {
      var w = Math.max(0.004, x1 - x0), d = Math.max(0.004, y1 - y0), h = Math.max(0.004, z1 - z0);
      var b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
      b.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2); b.castShadow = b.receiveShadow = true; if (name) b.name = name;
      (into || g).add(b); return b;
    }
    // a box laid along an opening: a..b along the wall, u..v across it
    function along(h, a, b, u, v, z0, z1, m, name) { return h ? box(a, u, b, v, z0, z1, m, name) : box(u, a, v, b, z0, z1, m, name); }
    // glazing: outer frame, `n` panes with their mullions, glass in the middle
    function glaze(h, a, b, c, z0, z1, n, slide) {
      var e = 0.036, q = 0.03, i, p = (b - a) / n;
      along(h, a, b, c - q, c + q, z0, z0 + e, frameM, 'frame'); along(h, a, b, c - q, c + q, z1 - e, z1, frameM, 'frame');
      for (i = 0; i <= n; i++) { var x = Math.min(b - e / 2, Math.max(a + e / 2, a + p * i)); along(h, x - e / 2, x + e / 2, c - q, c + q, z0 + e, z1 - e, frameM, 'frame'); }
      for (i = 0; i < n; i++) { var o = slide ? (i % 2 ? 0.014 : -0.014) : 0, gl = along(h, a + p * i + e / 2, a + p * (i + 1) - e / 2, c + o - 0.004, c + o + 0.004, z0 + e, z1 - e, glassM, 'glass'); gl.castShadow = gl.receiveShadow = false; }
    }
    sc.walls.forEach(function (w) { box(w[0], w[1], w[2], w[3], 0, H, cutTop, 'wall'); });
    sc.ops.forEach(function (o) {
      var b = o.b, h = o.o === 'h', a0 = h ? b[0] : b[1], a1 = h ? b[2] : b[3], u0 = h ? b[1] : b[0], u1 = h ? b[3] : b[2];
      if (u1 - u0 < t * 0.6) { var m = (u0 + u1) / 2; u0 = m - t / 2; u1 = m + t / 2; }
      var c = (u0 + u1) / 2, n = Math.max(1, Math.round((a1 - a0) / 0.95));
      if (o.k === 'gap') { along(h, a0, a1, u0, u1, 0, H, cutTop, 'wall'); return; }
      if (o.k === 'door') {
        along(h, a0, a1, u0, u1, dh, H, cutTop, 'lintel');
        along(h, a0, a1, u0, u1, -0.004, 0.006, /sliding/.test(o.s || '') ? frameM : oakM);            // threshold
        if (/sliding/.test(o.s || '')) { glaze(h, a0, a1, c, 0.006, dh, Math.max(2, n), true); return; }
        [-1, 1].forEach(function (s) {                                                                  // casing on both faces
          var f0 = s < 0 ? u0 - 0.012 : u1, f1 = s < 0 ? u0 : u1 + 0.012; along(h, a0 - 0.05, a0 + 0.004, f0, f1, 0, dh + 0.05, jambM, 'frame'); along(h, a1 - 0.004, a1 + 0.05, f0, f1, 0, dh + 0.05, jambM, 'frame'); along(h, a0, a1, f0, f1, dh - 0.004, dh + 0.05, jambM, 'lintel'); });
        if (o.s === 'opening') return;
        var hg = o.hg || 0, sd = o.sd || 1, L = a1 - a0 - 0.03, at = hg ? a1 - 0.04 : a0, f = sd > 0 ? u1 : u0;   // the leaf, open at 90 degrees
        var lo = sd > 0 ? f : f - L, leafM = o.e ? K.mat(0x4a5b66, { roughness: 0.5 }) : K.mat(0xf1eee7, { roughness: 0.5 });
        along(!h, lo, lo + L, at, at + 0.04, 0.008, dh - 0.01, leafM, 'frame');
        [-1, 1].forEach(function (s) { var y0 = s < 0 ? at - 0.045 : at + 0.04, k = sd > 0 ? lo + L - 0.07 : lo + 0.07; along(!h, Math.min(k, k - sd * 0.11), Math.max(k, k - sd * 0.11), s < 0 ? at - 0.045 : at + 0.071, s < 0 ? at - 0.031 : at + 0.085, 1.0, 1.016, frameM); along(!h, k - 0.009, k + 0.009, y0, y0 + 0.045, 1.0, 1.016, frameM); });
        return;
      }
      var top = Math.min(H - 0.05, sill + wh + (H - sill - wh > 0.6 ? 0.2 : 0));
      along(h, a0, a1, u0, u1, 0, sill, wallM, 'sill'); along(h, a0, a1, u0, u1, top, H, cutTop, 'lintel');
      glaze(h, a0, a1, c, sill, top, n); along(h, a0 - 0.02, a1 + 0.02, u0 - 0.02, u1 + 0.02, sill - 0.022, sill + 0.002, sillM, 'sill');
    });
    // pisos (y cielos, ocultos en la vista de casa de muñecas)
    var floors = new T.Group(), ceils = new T.Group(), labels = new T.Group(), base = new T.Group();
    floors.name = 'floors'; ceils.name = 'ceilings'; labels.name = 'labels'; base.name = 'baseboards';
    var ceilM = K.mat(0xfbfaf7, { roughness: 1, side: T.DoubleSide, emissive: 0xfff8ee, emissiveIntensity: 0.34 });   // seen from below a ceiling only gets bounce light: keep it white, not grey
    var doors = sc.ops.filter(function (o) { return o.k === 'door'; });
    sc.rooms.forEach(function (r) {
      if (!r.poly || r.poly.length < 3) return;
      var sh = new T.Shape(r.poly.map(function (p) { return new T.Vector2(p[0], p[1]); }));
      var geo = new T.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2);
      var m = K.floor(r.ext ? (/balcon|terra|deck/i.test(r.name + r.type) ? 'deck' : 'exterior') : r.floor || 'porcelain');
      // UV en metros para que la textura quede a escala
      var pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
      for (var i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i); uv[2 * i + 1] = -pos.getZ(i); }
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      var f = new T.Mesh(geo, m); f.receiveShadow = true; f.name = 'floor ' + r.name; floors.add(f);
      if (r.ext) { rail(r.poly); slab(r.poly); }
      else {
        var cg = new T.ShapeGeometry(sh); cg.rotateX(-Math.PI / 2); var c = new T.Mesh(cg, ceilM); c.position.y = H - 0.004; c.name = 'ceiling ' + r.name; ceils.add(c);
        floors.add(K.foot(r.poly)); ceils.add(K.corners(r.poly, H, sc.ops)); skirt(r.poly);
      }
      var l = label(r.name, (r.area || 0).toFixed(1) + ' m²'); l.position.set(r.c[0], r.ext ? 1.25 : H + 0.35, -r.c[1]); labels.add(l);
    });
    function skirt(P) {                                           // baseboards, open at the doors
      var A = 0, i, n = P.length; for (i = 0; i < n; i++) A += P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1];
      for (i = 0; i < n; i++) {
        var p = P[i], q = P[(i + 1) % n], h = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]); if (Math.min(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) > 0.06) continue;
        var a = h ? Math.min(p[0], q[0]) : Math.min(p[1], q[1]), b = h ? Math.max(p[0], q[0]) : Math.max(p[1], q[1]), c = h ? (p[1] + q[1]) / 2 : (p[0] + q[0]) / 2, inn = (h ? (q[0] > p[0] ? 1 : -1) : (q[1] > p[1] ? -1 : 1)) * (A > 0 ? 1 : -1);
        var cuts = doors.filter(function (o) { var v = h ? (o.b[1] + o.b[3]) / 2 : (o.b[0] + o.b[2]) / 2; return (o.o === 'h') === h && Math.abs(v - c) < 0.3; }).map(function (o) { return h ? [o.b[0] - 0.05, o.b[2] + 0.05] : [o.b[1] - 0.05, o.b[3] + 0.05]; }).sort(function (x, y) { return x[0] - y[0]; }), at = a;
        cuts.concat([[b, b]]).forEach(function (k) { if (k[0] - at > 0.03) { var e = Math.min(k[0], b), u = Math.min(c, c + inn * 0.012), v = Math.max(c, c + inn * 0.012); (h ? box(at, u, e, v, 0, 0.075, baseM, 'base', base) : box(u, at, v, e, 0, 0.075, baseM, 'base', base)).castShadow = false; } at = Math.max(at, k[1]); });
      }
    }
    function rail(P) {                                            // glass balustrade on the open sides of a balcony
      for (var i = 0; i < P.length; i++) {
        var p = P[i], q = P[(i + 1) % P.length], h = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
        if (mx > -0.1 && mx < sc.W + 0.1 && my > -0.1 && my < sc.H + 0.1 && (h ? Math.min(Math.abs(my), Math.abs(my - sc.H)) < 0.12 : Math.min(Math.abs(mx), Math.abs(mx - sc.W)) < 0.12) && (h || Math.min(p[1], q[1]) > -0.1)) continue;
        var a = h ? Math.min(p[0], q[0]) : Math.min(p[1], q[1]), b = h ? Math.max(p[0], q[0]) : Math.max(p[1], q[1]), c = h ? my : mx, n = Math.max(1, Math.round((b - a) / 1.2));
        along(h, a, b, c - 0.02, c + 0.02, 1.02, 1.05, frameM); along(h, a, b, c - 0.02, c + 0.02, 0, 0.04, frameM); var gl = along(h, a, b, c - 0.004, c + 0.004, 0.04, 1.02, glassM); gl.castShadow = gl.receiveShadow = false;
        for (var j = 0; j <= n; j++) { var x = a + (b - a) * j / n; along(h, x - 0.015, x + 0.015, c - 0.015, c + 0.015, 0, 1.03, frameM); }
      }
    }
    function slab(P) { var xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; }); box(Math.min.apply(0, xs) - 0.03, Math.min.apply(0, ys) - 0.03, Math.max.apply(0, xs) + 0.03, Math.max.apply(0, ys) + 0.03, -0.18, -0.006, slabM, 'slab'); }
    // losa bajo todo (para que no flote); la cubierta solo existe por dentro: deja entrar el sol únicamente por las ventanas
    var slabM = K.mat(0xc9c5bc, { roughness: 1 }), bottom = box(-0.02, -0.02, sc.W + 0.02, sc.H + 0.02, -0.18, -0.006, slabM, 'slab'); bottom.castShadow = false;
    var roof = box(-0.05, -0.05, sc.W + 0.05, sc.H + 0.05, H + 0.005, H + 0.2, slabM, 'roof', ceils); roof.receiveShadow = false;
    var en = sc.ops.filter(function (o) { return o.k === 'door' && o.e; })[0];
    if (en) {                                                     // the hallway outside the front door, seen from inside
      var b = en.b, hz = en.o === 'h', mid = hz ? (b[1] + b[3]) / 2 : (b[0] + b[2]) / 2, out = mid > (hz ? sc.H : sc.W) / 2 ? 1 : -1, f0 = hz ? (out > 0 ? b[3] : b[1]) : (out > 0 ? b[2] : b[0]), d0 = hz ? b[0] : b[1], d1 = hz ? b[2] : b[3], a = d0 - 1.6, z = d1 + 1.6, f1 = f0 + out * 1.9;
      sc.ops.forEach(function (o) {                                // it stops short of the next window, which looks outside
        if (o === en || o.o !== en.o || o.k === 'gap' || Math.abs((hz ? (o.b[1] + o.b[3]) : (o.b[0] + o.b[2])) / 2 - mid) > 0.3) return;
        var p = hz ? o.b[0] : o.b[1], q = hz ? o.b[2] : o.b[3]; if (p >= d1) z = Math.min(z, p - 0.12); if (q <= d0) a = Math.max(a, q + 0.12);
      });
      var hall = function (p, q, u, v, z0, z1, m) { var o = hz ? box(p, Math.min(u, v), q, Math.max(u, v), z0, z1, m, 'hall', ceils) : box(Math.min(u, v), p, Math.max(u, v), q, z0, z1, m, 'hall', ceils); o.castShadow = false; };
      hall(a, z, f0, f1, -0.02, -0.004, K.mat(0xb9b2a6, { roughness: 0.6 })); hall(a, z, f1, f1 + out * 0.1, 0, H, wallM); hall(a, z, f0, f1, H, H + 0.05, ceilM); hall(a - 0.1, a, f0, f1, 0, H, wallM); hall(z, z + 0.1, f0, f1, 0, H, wallM);
    }
    g.add(floors); g.add(base); g.add(ceils); g.add(labels);
    if (sc.furn && sc.furn.length) g.add(furnish(sc.furn));
    ceils.visible = false;
    return g;
  }

  // ---------- furniture: the pieces of A-106 at catalogue sizes, drawn by kit3d.js ----------
  // each piece: k type, x y centre (m), w width, d depth, a angle of its front (deg; 0 = back to the north), h height
  function furnish(list) {
    var G = new T.Group(); G.name = 'furniture';
    K.place(list).forEach(function (p) {
      var f = p.userData.item;
      if (!/^(cooktop|sink|rug|lavatory)$/.test(f.k)) p.add(K.ground(f.w, f.d, 0.34, /^(plant|stool|chair|side_table)$/.test(f.k) || (/table$/.test(f.k) && Math.abs(f.w - f.d) < 0.03)));
      if (f.mine) { var ring = K.put(p, f.w + 0.08, 0.012, f.d + 0.08, 0, 0, 0, K.mat(f.ok === false ? 0xe5484d : 0x2f81f7, { roughness: 0.5 }), 0); ring.castShadow = false; }   // your own pieces: blue footprint, red if it does not get in
      G.add(p);
    });
    return G;
  }

  // ---------- the person's own pieces, read from a list; docs/apps/new-cad/movein.js checks their way in ----------
  var TALL = { sofa: 0.85, armchair: 0.85, bed: 0.55, dining_table: 0.76, desk: 0.76, fridge: 1.8, washer: 0.85, tv_unit: 0.5, wardrobe: 2.0, bookcase: 1.9, piano: 1.3, table: 0.76, chair: 0.9, nightstand: 0.55, dresser: 0.9 };
  var KINDS = [
    [/sof[aá]|couch|settee|sectional/i, 'sofa', 'living'], [/armchair|butaca|sill[oó]n|poltrona/i, 'armchair', 'living'],
    [/\bbed\b|cama|mattress|colch[oó]n|crib|cuna/i, 'bed', 'bed'], [/fridge|refrigerat|nevera|refrigerador|heladera/i, 'fridge', 'kitchen'],
    [/coffee table|mesa de centro/i, 'coffee_table', 'living'], [/washer|washing|lavadora|dryer|secadora/i, 'washer', 'kitchen'], [/dining|comedor/i, 'dining_table', 'living'],
    [/desk|escritorio/i, 'desk', 'bed'], [/\btv\b|tele|television|mueble tv|media/i, 'tv_unit', 'living'],
    [/wardrobe|closet|cl[oó]set|armario|ropero/i, 'wardrobe', 'bed'], [/book|librer|estante|shel/i, 'bookcase', 'living'],
    [/piano/i, 'piano', 'living'], [/nightstand|mesa de noche|mesita/i, 'nightstand', 'bed'], [/dresser|c[oó]moda|chest/i, 'dresser', 'bed'],
    [/table|mesa/i, 'dining_table', 'living'], [/chair|silla/i, 'chair', 'living']
  ];
  // one line per piece, as people write it: "sofa 220 x 90 x 85", "cama 160x200", "fridge 0.7 x 0.7 x 1.8 kitchen"
  function parseItems(text) {
    return String(text || '').split(/\n|;/).map(function (line) {
      var t = line.trim(), at = t.match(/\s@(.+)$/); if (!t) return null; if (at) t = t.slice(0, at.index).trim();   // «@BEDROOM 1»: a space chosen from the list
      // the space it goes to, if the line names one ("bed 160 x 200 bedroom 2", "nevera en la cocina")
      var RM = /\b(?:(?:in|en|to|al?|para|into)\s+(?:the\s+|la\s+|el\s+)?)?((?:master\s+)?(?:bedroom|alcoba|habitaci[oó]n|dormitorio|cuarto|sala|living|cocina|kitchen|ba[ñn]o|bath\w*|comedor|dining|estudio|study)(?:\s*\d+)?)\s*$/i;
      var rm = at ? null : t.match(RM), room = at ? at[1].trim() : rm ? rm[1] : ''; if (rm) t = t.slice(0, rm.index).trim();
      var nums = (t.match(/\d+(?:[.,]\d+)?/g) || []).map(function (x) { return parseFloat(x.replace(',', '.')); }).slice(0, 3);
      if (nums.length < 2) return { name: t, err: 'needs at least two sizes, e.g. 220 x 90' };
      var cm = nums.some(function (v) { return v > 10; }) || /\bcm\b/i.test(t), mm = /\bmm\b/i.test(t);
      nums = nums.map(function (v) { return mm ? v / 1000 : cm ? v / 100 : v; });
      var name = t.replace(/\d+(?:[.,]\d+)?\s*(cm|mm|m)?/gi, '').replace(/[x×*]/gi, ' ').replace(/\s+/g, ' ').trim();
      var hit = KINDS.filter(function (k) { return k[0].test(name); })[0], kind = hit ? hit[1] : 'other';
      var w = Math.max(nums[0], nums[1]), d = Math.min(nums[0], nums[1]), h = nums[2] || TALL[kind] || 0.9;
      if (kind === 'bed') { w = Math.min(nums[0], nums[1]); d = Math.max(nums[0], nums[1]); if (!nums[2]) h = 0.55; }   // a bed's width is its short side
      return { name: name || kind, kind: kind, w: w, d: d, h: h, room: room, want: hit ? hit[2] : 'living' };
    }).filter(Boolean);
  }
  // ---------- viewer ----------
  function open(sc, el) {
    return lib().then(function (L) {
      close();
      var w = el.clientWidth || 800, h = el.clientHeight || 520;
      var rd = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      rd.setPixelRatio(Math.min(/iP(hone|ad)|Android/i.test(navigator.userAgent) ? 1.75 : 2, root.devicePixelRatio || 1)); rd.setSize(w, h); rd.shadowMap.enabled = true; var phone = /iP(hone|ad)|Android/i.test(navigator.userAgent);
      rd.shadowMap.type = T.PCFSoftShadowMap; rd.toneMapping = T.NeutralToneMapping; rd.toneMappingExposure = 1.0; rd.outputColorSpace = T.SRGBColorSpace;
      el.innerHTML = ''; el.appendChild(rd.domElement);
      var scene = new T.Scene(); scene.background = backdrop(); scene.environment = K.sky(rd); 
      var cam = new T.PerspectiveCamera(50, w / h, 0.05, 200), s = Math.max(sc.W, sc.H), cx = sc.W / 2, cz = -sc.H / 2;
      // a low afternoon sun from the front left; the environment does the rest
      var sun = new T.DirectionalLight(0xfff9f0, 2.6); sun.position.set(cx - s * 0.62, s * 0.95, cz + s * 0.72); sun.castShadow = true;
      sun.shadow.mapSize.set(phone ? 2048 : 4096, phone ? 2048 : 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.018; sun.shadow.radius = 3.5; var q = sun.shadow.camera, e = Math.hypot(sc.W, sc.H) / 2 + 1.6; q.left = q.bottom = -e; q.right = q.top = e; q.near = 0.5; q.far = s * 3.2;
      sun.target.position.set(cx, 0, cz); scene.add(sun); scene.add(sun.target);
      var fill = new T.HemisphereLight(0xffffff, 0xd8cbb8, 0.35); scene.add(fill);
      var table = new T.Mesh(new T.CircleGeometry(s * 6, 48), new T.ShadowMaterial({ opacity: 0.16 })); table.rotation.x = -Math.PI / 2; table.position.set(cx, -0.185, cz); table.receiveShadow = true; table.name = 'table'; scene.add(table);
      var apt = build(sc); scene.add(apt);
      var ctl = new L.OrbitControls(cam, rd.domElement); ctl.enableDamping = true;
      st = { rd: rd, scene: scene, cam: cam, ctl: ctl, apt: apt, sc: sc, el: el, L: L, raf: 0, mode: 'house', sun: sun, fill: fill, table: table };
      house();
      function loop(now) {
        st.raf = requestAnimationFrame(loop);
        if (st.tour) tourStep(now || performance.now()); else { if (st.hook) st.hook(now || performance.now()); ctl.update(); }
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

  // the studio behind the model
  function backdrop() {
    var c = document.createElement('canvas'); c.width = 16; c.height = 256; var g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#b9b6b0'); gr.addColorStop(0.55, '#d3d0ca'); gr.addColorStop(1, '#c2beb7'); g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function vis(name, v) { var o = st.apt.getObjectByName(name); if (o) o.visible = v; }
  function house() {
    if (!st) return;
    if (st.tour && !st.rec) { st.tour = null; st.ctl.enabled = true; sky(false); }
    var sc = st.sc, s = Math.max(sc.W, sc.H);
    sky(false); vis('ceilings', false); vis('labels', true);
    st.cam.fov = 30; st.cam.updateProjectionMatrix();
    var box = new T.Box3().setFromObject(st.apt.getObjectByName('floors')); st.ctl.target.set((box.min.x + box.max.x) / 2, 0.5, (box.min.z + box.max.z) / 2);   // the whole home in the frame, whatever its shape
    var dir = new T.Vector3(0.05, 1, 0.80).normalize(), lo = 4, hi = 90, C = st.ctl.target;
    for (var i = 0; i < 22; i++) { var m = (lo + hi) / 2; st.cam.position.copy(C).addScaledVector(dir, m); st.cam.lookAt(C); st.cam.updateMatrixWorld(); [box.min.x, box.max.x].every(function (x) { return [box.min.z, box.max.z].every(function (z) { return [0, 2.6].every(function (y) { var q = new T.Vector3(x, y, z).project(st.cam); return Math.abs(q.x) < 0.94 && q.y < 0.72 && q.y > -0.88; }); }); }) ? hi = m : lo = m; }
    st.cam.position.copy(C).addScaledVector(dir, hi);
    st.ctl.minDistance = 2; st.ctl.maxDistance = s * 6; st.ctl.minPolarAngle = 0; st.ctl.maxPolarAngle = Math.PI * 0.49; st.ctl.enablePan = true; st.ctl.enableZoom = true;
    st.ctl.update(); st.mode = 'house';
  }
  // de pie en un espacio, a 1,60 m, mirando hacia el centro del apartamento; arrastrar = girar la cabeza
  function stand(name) {
    if (!st) return;
    if (st.tour && !st.rec) { st.tour = null; st.ctl.enabled = true; sky(false); }
    var sc = st.sc, r = sc.rooms.filter(function (x) { return x.name === name; })[0]; if (!r) return;
    vis('ceilings', true); vis('labels', false); sky(true);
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
      if (!d.r[0] || !d.r[1]) { if (!entry || o.e || (entry.slide && !/sliding/.test(o.s || ''))) { if (!entry || !entry.front) entry = Object.assign(d, { front: !!o.e, slide: /sliding/.test(o.s || '') }); } return; }   // the front door, never the balcony's if there is another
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
    // under the roof the sun only comes in by the windows: more of the soft light, or the rooms go dark
    st.fill.intensity = on ? 0.8 : 0.18; st.scene.environmentIntensity = on ? 0.46 : 0.27; st.sun.intensity = on ? 4 : 2.6; st.table.visible = !on;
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
    (function loop() { st.raf = requestAnimationFrame(loop); if (st.tour) tourStep(performance.now()); else { if (st.hook) st.hook(performance.now()); st.ctl.update(); } st.rd.render(st.scene, st.cam); if (st.rec) st.rec.frame(); })();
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
    if (st.scene.environment) st.scene.environment.dispose();
    if (st.rd.domElement.parentNode) st.rd.domElement.parentNode.removeChild(st.rd.domElement);
    st = null;
  }
  // GLB sin rótulos ni cielos ocultos: muros, vanos, pisos con su textura, cielos
  function glb() {
    if (!st) return Promise.reject(new Error('no scene'));
    var exp = new st.L.GLTFExporter(), copy = st.apt.clone(true);
    var lab = copy.getObjectByName('labels'); if (lab) copy.remove(lab);
    var ce = copy.getObjectByName('ceilings'); if (ce) ce.visible = true;
    [['ground'], ['foot'], ['roof']].forEach(function (n) { var L = []; copy.traverse(function (o) { if (o.name === n[0]) L.push(o); }); L.forEach(function (o) { o.parent.remove(o); }); });   // shading helpers, not things
    return new Promise(function (res, rej) { exp.parse(copy, function (buf) { res(new Blob([buf], { type: 'model/gltf-binary' })); }, rej, { binary: true, onlyVisible: true }); });
  }
  function shot() { return st ? st.rd.domElement.toDataURL('image/png') : null; }

  // what the move-in assistant needs to bring furniture in here (docs/apps/new-cad/movein-3d.js): hook(fn) is called on every frame
  // one piece in its place (x, y, a), standing on the floor with its front to +z before it turns; a counter opens under the sink of this home
  function piece(it) { return K.place(it.k === 'counter' && st ? [it].concat((st.sc.furn || []).filter(function (f) { return f.k === 'sink'; })) : [it])[0]; }
  function stage() {
    return st && { T: T, scene: st.scene, cam: st.cam, ctl: st.ctl, apt: st.apt, sc: st.sc, el: st.el, hook: function (f) { if (st) st.hook = f; },
                   piece: function (it) { return piece(it); } };
  }
  root.ZMC3D = { stage: stage, open: open, close: close, house: house, stand: stand, glb: glb, shot: shot, build: build, lib: lib, furnish: furnish, piece: piece,
                 tour: tour, pano: pano, panos: panos, parseItems: parseItems, stopTour: function () { if (st && !st.rec) stopTour(true); }, record: record, touring: function () { return !!(st && st.tour); } };
})(window);
