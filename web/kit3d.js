/* New CAD · the furniture and materials of the two 3D views (view3d.js and movein-view.js), drawn in code: no models or
   pictures to download. A piece stands on y = 0, its back towards -z and its front towards +z, and measures exactly
   w x h x d. Every piece is joined into one mesh per material, so a furnished apartment stays light on a phone.
   var kit = ZMCKit.make(THREE, renderer); kit.piece({ kind, w, d, h, tone }, part) · kit.floor(kind) · kit.light(scene) */
(function (root) {
  'use strict';
  var STD = { sofa: 0.85, armchair: 0.82, bed: 0.5, dining_table: 0.75, table: 0.75, desk: 0.75, coffee_table: 0.4, side_table: 0.5, fridge: 1.8, washer: 0.85, tv_unit: 0.5,
              wardrobe: 2.2, bookcase: 1.9, dresser: 0.85, nightstand: 0.5, piano: 1.25, chair: 0.82, stool: 0.68, plant: 1.15, toilet: 0.78, lavatory: 0.85, bathtub: 0.56, shower: 2.0, counter: 0.9, cooktop: 0.9, sink: 0.9, rug: 0.012 };

  function make(T) {
    var rnd = function (i) { var x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
    var texs = {}, mats = {};

    // ---------- textures, painted on a canvas ----------
    function tex(name, size, paint, srgb) {
      if (texs[name]) return texs[name];
      var c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size);
      var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb !== false) t.colorSpace = T.SRGBColorSpace;
      t.userData.keep = true; return texs[name] = t;
    }
    var hex = function (c, k) { var r = c >> 16, g = c >> 8 & 255, b = c & 255, f = function (v) { return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); }; return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')'; };
    function grain(g, x, y, w, h, seed, dark, n) {                // long, almost straight wood fibres
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      for (var i = 0; i < n; i++) {
        var yy = y + rnd(seed + i) * h, a = (rnd(seed + i + 9) - 0.5) * h * 0.10; g.strokeStyle = 'rgba(' + dark + ',' + (0.04 + 0.09 * rnd(seed + i + 40)) + ')'; g.lineWidth = 0.6 + 1.6 * rnd(seed + i + 70);
        g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + w * 0.3, yy + a, x + w * 0.7, yy - a, x + w, yy); g.stroke();
      }
      g.restore();
    }
    // floors: one tile of the texture is `m` metres
    var FLOORS = {
      wood: { m: 2.4, rough: 0.55, paint: function (g, S) {
        var rows = 16, rh = S / rows; for (var r = 0; r < rows; r++) for (var k = -1; k < 2; k++) {
          var x = (k + rnd(r * 3)) * S, col = hex(0xc9a57a, (rnd(r * 7 + ((k + 2) % 2) * 3) - 0.55) * 0.22); g.fillStyle = col; g.fillRect(x, r * rh, S, rh); grain(g, Math.max(0, x), r * rh, S, rh, r * 91 + ((k + 2) % 2) * 17, '88,52,22', 9);
          g.fillStyle = 'rgba(70,42,20,.55)'; g.fillRect(x, r * rh, 1.6, rh); }
        g.fillStyle = 'rgba(70,42,20,.42)'; for (r = 0; r < rows; r++) g.fillRect(0, r * rh, S, 1.5); } },
      deck: { m: 1.92, rough: 0.75, paint: function (g, S) {
        var rows = 16, rh = S / rows; for (var r = 0; r < rows; r++) { g.fillStyle = hex(0x8d6348, (rnd(r * 7 + 2) - 0.5) * 0.24); g.fillRect(0, r * rh, S, rh); grain(g, 0, r * rh, S, rh, r * 51, '40,20,10', 9); g.fillStyle = 'rgba(25,14,8,.85)'; g.fillRect(0, r * rh, S, 4); } } },
      tile: { m: 1.2, rough: 0.3, paint: function (g, S) {
        var n = 4, w = S / n; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) { g.fillStyle = hex(0xd3d8da, (rnd(i * 13 + j * 29) - 0.5) * 0.16); g.fillRect(i * w, j * w, w, w); }
        g.strokeStyle = 'rgba(128,136,140,.75)'; g.lineWidth = 3; for (i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w, S); g.moveTo(0, i * w); g.lineTo(S, i * w); g.stroke(); } } },
      porcelain: { m: 2.4, rough: 0.28, paint: function (g, S) {
        var n = 4, w = S / n; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
          g.save(); g.beginPath(); g.rect(i * w, j * w, w, w); g.clip(); g.fillStyle = hex(0xe6e1d8, (rnd(i * 13 + j * 29) - 0.5) * 0.10); g.fillRect(i * w, j * w, w, w);
          for (var k = 0; k < 14; k++) { var x = (i + rnd(i * 5 + j * 3 + k)) * w, y = (j + rnd(i * 7 + j * 11 + k)) * w, q = w * (0.15 + 0.35 * rnd(k)), gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, k % 2 ? 'rgba(255,253,248,.20)' : 'rgba(168,156,138,.10)'); gr.addColorStop(1, 'rgba(230,225,216,0)'); g.fillStyle = gr; g.fillRect(i * w, j * w, w, w); }
          g.restore(); }
        g.strokeStyle = 'rgba(165,156,142,.7)'; g.lineWidth = 2; for (i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w, S); g.moveTo(0, i * w); g.lineTo(S, i * w); g.stroke(); } } },
      carpet: { m: 1, rough: 1, paint: function (g, S) { g.fillStyle = '#a9a69f'; g.fillRect(0, 0, S, S); speck(g, S, 9000, 0.10); } },
      exterior: { m: 1.6, rough: 0.9, paint: function (g, S) { var w = S / 4; for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { g.fillStyle = hex(0xb7b3aa, (rnd(i * 13 + j * 29) - 0.5) * 0.18); g.fillRect(i * w, j * w, w, w); g.strokeStyle = 'rgba(90,88,80,.6)'; g.lineWidth = 4; g.strokeRect(i * w, j * w, w, w); } speck(g, S, 5000, 0.06); } }
    };
    function speck(g, S, n, a) { for (var i = 0; i < n; i++) { g.fillStyle = (i % 2 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + rnd(i) * a + ')'; g.fillRect(rnd(i + 11) * S, rnd(i + 23) * S, 2, 2); } }
    function floor(kind) {                                        // uv of the floor mesh in metres
      var k = FLOORS[kind] ? kind : 'porcelain', f = FLOORS[k]; if (mats['floor:' + k]) return mats['floor:' + k];
      var t = tex('floor:' + k, 1024, f.paint); t.repeat.set(1 / f.m, 1 / f.m);
      return mats['floor:' + k] = new T.MeshStandardMaterial({ map: t, roughness: f.rough, envMapIntensity: 0.8 });
    }
    var woodT = function () { return tex('wood', 512, function (g, S) { g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); for (var i = 0; i < 4; i++) { g.fillStyle = 'rgba(120,80,45,' + 0.10 * rnd(i) + ')'; g.fillRect(0, i * S / 4, S, S / 4); } grain(g, 0, 0, S, S, 3, '96,58,28', 150); }); };
    var weaveT = function () { return tex('weave', 512, function (g, S) { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, S, S); for (var i = 0; i < 16000; i++) { var L = 4 + 9 * rnd(i + 3), v = i % 2; g.fillStyle = (rnd(i + 5) > 0.5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + 0.10 * rnd(i + 9) + ')'; g.fillRect(rnd(i) * S, rnd(i + 17) * S, v ? L : 2, v ? 2 : L); } }); };
    var rugT = function () { return tex('rug', 512, function (g, S) { g.fillStyle = '#e9e2d5'; g.fillRect(0, 0, S, S); for (var i = 0; i < 26; i++) { var x = rnd(i) * S, y = rnd(i + 5) * S, q = S * (0.08 + 0.2 * rnd(i + 9)), gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, i % 2 ? 'rgba(255,252,244,.5)' : 'rgba(176,160,136,.20)'); gr.addColorStop(1, 'rgba(230,222,208,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
      speck(g, S, 26000, 0.10); g.strokeStyle = 'rgba(96,80,64,.55)'; g.lineWidth = 3; [30, 48].forEach(function (e) { g.strokeRect(e, e, S - 2 * e, S - 2 * e); }); }); };
    var blobT = function () { return tex('blob', 128, function (g, S) { g.clearRect(0, 0, S, S); var im = g.createImageData(S, S); for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) { var f = function (v) { v = Math.min(v, S - 1 - v) / (S * 0.22); v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, i = (y * S + x) * 4; im.data[i] = 24; im.data[i + 1] = 19; im.data[i + 2] = 14; im.data[i + 3] = 255 * f(x) * f(y); } g.putImageData(im, 0, 0); }); };
    var spotT = function () { return tex('spot', 128, function (g, S) { g.clearRect(0, 0, S, S); var gr = g.createRadialGradient(S / 2, S / 2, S * 0.08, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(24,19,14,1)'); gr.addColorStop(0.55, 'rgba(24,19,14,.6)'); gr.addColorStop(1, 'rgba(24,19,14,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }); };
    var edgeT = function () { return tex('edge', 64, function (g, S) { g.clearRect(0, 0, S, S); var gr = g.createLinearGradient(0, S, 0, 0); gr.addColorStop(0, 'rgba(38,30,22,.62)'); gr.addColorStop(0.25, 'rgba(38,30,22,.28)'); gr.addColorStop(1, 'rgba(38,30,22,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }); };
    var clamp = function (t) { t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t; };

    // ---------- materials ----------
    function mat(c, o) { var k = c + JSON.stringify(o || 0); return mats[k] || (mats[k] = new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8 }, o))); }
    function wood(c, r) { var k = 'wood' + c; if (mats[k]) return mats[k]; return mats[k] = new T.MeshStandardMaterial({ color: c, map: woodT(), roughness: r || 0.52, envMapIntensity: 0.8 }); }
    function cloth(c) { var k = 'cloth' + c; if (mats[k]) return mats[k]; var t = weaveT(); t.repeat.set(3, 3); return mats[k] = new T.MeshStandardMaterial({ color: c, map: t, bumpMap: t, bumpScale: 0.25, roughness: 0.96, envMapIntensity: 0.55 }); }
    var OAK = 0xd2a676, OAK2 = 0xb98a5b, WAL = 0x7a553b, INK = 0x2c2d30, SAGE = 0x91a59a, SAND = 0xe3cda2, CLAY = 0xb9684a, LIN = 0xf3eee4, BLUE = 0x9ab6cf;
    var metal = function () { return mat(0xd4d6d8, { roughness: 0.22, metalness: 0.95 }); }, black = function () { return mat(0x1f2022, { roughness: 0.45, metalness: 0.35 }); }, white = function () { return mat(0xf6f5f2, { roughness: 0.16 }); };
    var steel = function () { return mat(0xb9bdc1, { roughness: 0.34, metalness: 0.75 }); }, stone = function () { return mat(0xe8e4dc, { roughness: 0.3 }); }, dark = function () { return mat(0x3a3c40, { roughness: 0.38 }); }, lacq = function () { return mat(0xefece5, { roughness: 0.42 }); }, screen = function () { return mat(0x0c0d10, { roughness: 0.12 }); };

    // ---------- shapes ----------
    function boxUV(g) {                                           // texture in metres, seen square from each side
      var p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
      for (var i = 0; i < p.count; i++) { var a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i), u, v; if (b >= a && b >= c) { u = x; v = z; } else if (a >= c) { u = y; v = z; } else { u = x; v = y; } uv[2 * i] = u; uv[2 * i + 1] = v; }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
    }
    function rbox(w, h, d, r, seg) {                              // rounded edges, flat faces, standing on y = 0
      r = Math.min(r || 0, w / 2.02, h / 2.02, d / 2.02); var g;
      if (r < 0.0025) { g = new T.BoxGeometry(w, h, d); }
      else {
        var s = seg || (r > 0.03 ? 3 : r > 0.012 ? 2 : 1), n = 2 * s + 1; g = new T.BoxGeometry(1, 1, 1, n, n, n);
        var p = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = [0, 0, 0], q = [0, 0, 0], o = [0, 0, 0];
        for (var i = 0; i < p.count; i++) {
          v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i);
          for (var a = 0; a < 3; a++) { var k = Math.round((v[a] + 0.5) * n), t = k <= s ? s - k : k - s - 1, sg = k <= s ? -1 : 1, face = Math.abs(Math.abs(v[a]) - 0.5) < 1e-6; q[a] = sg * (H[a] - r); o[a] = sg * (face ? 1 : Math.tan(t / s * Math.PI / 4)); }
          var L = Math.hypot(o[0], o[1], o[2]) || 1; p.setXYZ(i, q[0] + o[0] / L * r, q[1] + o[1] / L * r, q[2] + o[2] / L * r); N.setXYZ(i, o[0] / L, o[1] / L, o[2] / L);
        }
      }
      g.translate(0, h / 2, 0); return boxUV(g);
    }
    function puff(w, h, d, e) {                                   // a stuffed cushion: full in the middle, thin at the seam
      var g = new T.SphereGeometry(1, 26, 14), p = g.attributes.position, f = function (v, k) { return Math.sign(v) * Math.pow(Math.abs(v), k); }; e = e || 0.42;
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), m = Math.max(1e-6, Math.hypot(x, z)), c = x / m, s = z / m, R = Math.pow(m, 0.62); p.setXYZ(i, f(c, e) * R * w / 2, f(y, 0.8) * h / 2, f(s, e) * R * d / 2); }
      g.computeVertexNormals(); g.translate(0, h / 2, 0); return boxUV(g);
    }
    function cyl(r1, r2, h, n) { var g = new T.CylinderGeometry(r1, r2, h, n || 28); g.translate(0, h / 2, 0); return g; }
    function tube(pts, r) { return new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); })), 18, r, 8); }
    function lathe(pts, n) { return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), n || 32); }
    function add(g, geo, m, x, y, z, rx, ry, rz) { var b = new T.Mesh(geo, m); b.position.set(x || 0, y || 0, z || 0); if (rx || ry || rz) b.rotation.set(rx || 0, ry || 0, rz || 0); b.castShadow = b.receiveShadow = true; g.add(b); return b; }
    function put(g, w, h, d, x, y, z, m, r) { return add(g, rbox(Math.max(0.004, w), Math.max(0.004, h), Math.max(0.004, d), r == null ? 0.006 : r), m, x, y, z); }
    // one mesh per material: a sofa is two draws, not thirty
    function bake(g) {
      var by = new Map(), out = new T.Group(); g.updateMatrixWorld(true);
      g.traverse(function (m) { if (!m.isMesh) return; var L = by.get(m.material) || []; L.push(m); by.set(m.material, L); });
      by.forEach(function (L, m) {
        var P = [], N = [], U = [], I = [], base = 0;
        L.forEach(function (b) { var q = b.geometry; q.applyMatrix4(b.matrixWorld); var p = q.attributes.position, n = q.attributes.normal, u = q.attributes.uv, x = q.index; for (var i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); } if (x) for (i = 0; i < x.count; i++) I.push(base + x.getX(i)); else for (i = 0; i < p.count; i++) I.push(base + i); base += p.count; q.dispose(); });
        var G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); G.setIndex(I);
        var M = new T.Mesh(G, m), glass = m.transparent; M.castShadow = !glass; M.receiveShadow = !glass; out.add(M);
      });
      return out;
    }

    // ---------- the pieces ----------
    var P = {};
    function legs(g, w, d, h, r, m, inset, splay) { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { var b = add(g, cyl(r, r * 0.68, h, 14), m, s[0] * (w / 2 - inset), 0, s[1] * (d / 2 - inset)); if (splay) { b.rotation.set(-s[1] * splay, 0, s[0] * splay); } }); }
    P.sofa = P.armchair = function (g, w, d, h, it) {
      var one = it.kind === 'armchair', c = one ? SAND : SAGE, M = cloth(c), B = -d / 2, a = Math.min(0.17, w * 0.15), n = one ? 1 : w > 1.7 ? 3 : 2, s = (w - 2 * a) / n, i, sh = 0.42, up = 0.13;
      put(g, w - 0.02, 0.17, d - 0.03, 0, up, 0, M, 0.03); put(g, w, h - up - 0.10, 0.17, 0, up, B + 0.085, M, 0.06);
      [-1, 1].forEach(function (q) { put(g, a, 0.60 - up, d, q * (w - a) / 2, up, 0, M, 0.055); });
      for (i = 0; i < n; i++) { var x = -w / 2 + a + s * (i + 0.5); put(g, s - 0.008, sh - 0.27, d - 0.24, x, 0.285, 0.115, M, 0.05); var b = add(g, rbox(s - 0.014, h - sh, 0.19, 0.075), M, x, sh - 0.005, B + 0.235); b.rotation.x = -0.10; }
      if (!one) [[-1, SAND, 0.18], [1, CLAY, -0.2]].forEach(function (q) { var p = add(g, puff(0.42, 0.15, 0.42), cloth(q[1]), q[0] * (w / 2 - a - 0.22), sh + 0.02, B + 0.40, Math.PI / 2 - 0.32, 0, q[2] * 0.6); p.position.y += 0.20; p.position.z -= 0.03; });
      legs(g, w, d, up + 0.01, 0.02, one ? wood(OAK2) : black(), 0.08);
    };
    var TONE = { cream: [0xefe4cf, CLAY, WAL], blue: [BLUE, 0xc9d8e4, OAK2], sage: [0xc3cfc6, LIN, OAK] };
    P.bed = function (g, w, d, h, it) {
      var t = TONE[it.tone] || TONE[w >= 1.35 ? 'cream' : 'blue'], F = wood(t[2]), B = -d / 2, two = w >= 1.35, i, top = Math.max(0.36, h);
      put(g, w, 0.20, d - 0.02, 0, 0.09, 0.01, F, 0.012); put(g, w, Math.min(1.0, top + 0.5), 0.05, 0, 0, B + 0.025, F, 0.012);
      put(g, w - 0.05, top - 0.27, d - 0.10, 0, 0.27, 0.02, mat(LIN, { roughness: 0.95 }), 0.05); legs(g, w, d, 0.10, 0.026, black(), 0.10);
      var n = two ? 2 : 1, pw = Math.min(0.68, (w - 0.16) / n);
      for (i = 0; i < n; i++) { var x = n > 1 ? (i - 0.5) * (pw + 0.03) : 0; add(g, puff(pw, 0.17, 0.44), mat(0xffffff, { roughness: 0.95 }), x, top - 0.035, B + 0.33, 0.14); }
      var dl = d - 0.66, dz = d / 2 - dl / 2 + 0.004;                     // the duvet hangs over the sides
      add(g, drape(w + 0.035, dl, top + 0.045, 0.24), cloth(t[0]), 0, 0, dz); put(g, w + 0.03, 0.05, 0.24, 0, top + 0.022, d / 2 - dl + 0.10, mat(0xfbf9f4, { roughness: 0.95 }), 0.024);
      if (two) add(g, drape(w + 0.05, 0.50, top + 0.063, 0.22), cloth(t[1]), 0, 0, d / 2 - 0.42);
    };
    function drape(w, d, top, drop) {                             // cloth over a mattress: flat on top, soft folds at the sides
      var nx = 40, nz = 22, g = new T.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, W = w + 2 * drop, half = w / 2;
      for (var i = 0; i < p.count; i++) {
        var u = p.getX(i) * W, z = -p.getY(i) * d, a = Math.abs(u), s = Math.sign(u), y = top, x = u, r = 0.05;
        if (a > half - r) { var o = a - (half - r), q = Math.min(o / r, Math.PI / 2); x = s * (half - r + r * Math.sin(q)); y = top - r * (1 - Math.cos(q)) - Math.max(0, o - r * Math.PI / 2); x += s * 0.010 * Math.sin(z * 19 + s) * Math.min(1, Math.max(0, o - r) / 0.12); }
        else y += 0.004 * Math.sin(z * 7 + u * 3) + 0.003 * Math.sin(u * 9 - z * 4);
        p.setXYZ(i, x, y, z);
      }
      g.computeVertexNormals(); boxUV(g); return thick(g);
    }
    function thick(g) { var x = g.index.array, n = x.length, I = new Uint32Array(n * 2), p = g.attributes.position, c = p.count, P2 = new Float32Array(c * 6), N = g.attributes.normal, N2 = new Float32Array(c * 6), U2 = new Float32Array(c * 4), i; // both faces, without a second material
      for (i = 0; i < c * 3; i++) { P2[i] = p.array[i]; P2[c * 3 + i] = p.array[i] - N.array[i] * 0.008; N2[i] = N.array[i]; N2[c * 3 + i] = -N.array[i]; } for (i = 0; i < c * 2; i++) U2[i] = U2[c * 2 + i] = g.attributes.uv.array[i];
      for (i = 0; i < n; i += 3) { I[i] = x[i]; I[i + 1] = x[i + 1]; I[i + 2] = x[i + 2]; I[n + i] = c + x[i]; I[n + i + 1] = c + x[i + 2]; I[n + i + 2] = c + x[i + 1]; }
      var q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(P2, 3)); q.setAttribute('normal', new T.BufferAttribute(N2, 3)); q.setAttribute('uv', new T.BufferAttribute(U2, 2)); q.setIndex(new T.BufferAttribute(I, 1)); return q; }
    P.desk = function (g, w, d, h) {
      put(g, w, 0.032, d, 0, h - 0.032, 0, wood(OAK), 0.006); put(g, w - 0.10, 0.09, d - 0.10, 0, h - 0.122, -0.02, wood(OAK2), 0.004); legs(g, w, d, h - 0.03, 0.022, black(), 0.05, 0.03);
      var S = mat(0x8f9398, { roughness: 0.35, metalness: 0.7 }); put(g, 0.33, 0.014, 0.23, 0, h, 0.04, S, 0.006); var b = add(g, rbox(0.33, 0.22, 0.010, 0.004), S, 0, h + 0.012, -0.075); b.rotation.x = -0.28; b = add(g, rbox(0.305, 0.195, 0.004, 0), screen(), 0, h + 0.024, -0.071); b.rotation.x = -0.28;
      if (w > 0.95) { lamp(g, -w / 2 + 0.15, h, -d / 2 + 0.14); [CLAY, 0xe7dfd0, 0x6e8078].forEach(function (c, i) { put(g, 0.20 - i * 0.015, 0.024, 0.145, w / 2 - 0.17, h + i * 0.024, -d / 2 + 0.13, mat(c, { roughness: 0.8 }), 0.003).rotation.y = 0.12 * i; }); }
    };
    function lamp(g, x, y, z) { add(g, cyl(0.055, 0.06, 0.012), black(), x, y, z); add(g, cyl(0.006, 0.006, 0.26, 10), black(), x, y + 0.01, z); add(g, lathe([[0.05, 0.17], [0.095, 0]], 28), mat(0xfff3dc, { roughness: 0.9, emissive: 0xffdfae, emissiveIntensity: 0.55, side: T.DoubleSide }), x, y + 0.21, z); }
    P.dining_table = P.table = function (g, w, d, h, it) {
      if (it.round || (Math.abs(w - d) < 0.03 && it.kind === 'dining_table')) { var R = w / 2; add(g, lathe([[0, 0], [R - 0.05, 0], [R - 0.008, 0.018], [R, 0.026], [R - 0.004, 0.034], [0, 0.034]], 64), wood(OAK), 0, h - 0.034, 0); planar(g.children[g.children.length - 1].geometry);
        add(g, lathe([[0.30, 0], [0.30, 0.012], [0.10, 0.035], [0.045, 0.10], [0.04, h - 0.12], [0.12, h - 0.034]], 40), wood(WAL), 0, 0, 0); }
      else { put(g, w, 0.036, d, 0, h - 0.036, 0, wood(OAK), 0.008); put(g, w - 0.16, 0.07, d - 0.16, 0, h - 0.10, 0, wood(OAK2), 0.004); legs(g, w, d, h - 0.03, 0.032, wood(OAK2), 0.07); }
      add(g, lathe([[0, 0], [0.05, 0], [0.13, 0.055], [0.125, 0.056], [0.045, 0.012], [0, 0.012]], 32), white(), 0, h, 0); leaves(g, 0, h + 0.03, 0, 0.13, 0.16, 16, 5);
    };
    function planar(q) { var p = q.attributes.position, u = q.attributes.uv; for (var i = 0; i < p.count; i++) u.setXY(i, p.getX(i), p.getZ(i)); }
    P.coffee_table = P.side_table = function (g, w, d, h, it) {
      var small = it.kind === 'side_table', M = wood(small ? OAK : WAL);
      if (small || it.round || Math.abs(w - d) < 0.03) { var R = w / 2; add(g, lathe([[0, 0], [R - 0.012, 0], [R, 0.012], [R, 0.026], [R - 0.008, 0.032], [0, 0.032]], 56), M, 0, h - 0.032, 0); planar(g.children[g.children.length - 1].geometry); for (var i = 0; i < 3; i++) { var a = i * 2.094 + 0.5, b = add(g, cyl(0.017, 0.012, h - 0.03, 12), small ? black() : wood(WAL), Math.cos(a) * R * 0.62, 0, Math.sin(a) * R * 0.62); b.rotation.set(-Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12); } }
      else { put(g, w, 0.034, d, 0, h - 0.034, 0, M, 0.008); legs(g, w, d, h - 0.03, 0.018, black(), 0.06); }
      if (small) { add(g, lathe([[0, 0], [0.03, 0], [0.036, 0.07], [0.032, 0.07], [0.027, 0.006], [0, 0.006]], 20), white(), 0.06, h, 0.05); return; }
      put(g, 0.27, 0.022, 0.20, -0.04, h, -0.02, mat(CLAY, { roughness: 0.75 }), 0.003).rotation.y = 0.25; put(g, 0.23, 0.02, 0.17, -0.04, h + 0.022, -0.02, mat(0xf1ece1, { roughness: 0.85 }), 0.003).rotation.y = 0.12; add(g, lathe([[0, 0], [0.032, 0], [0.04, 0.08], [0.035, 0.08], [0.029, 0.006], [0, 0.006]], 24), white(), w * 0.24, h, d * 0.16);
    };
    P.chair = function (g, w, d, h) {
      var M = cloth(0x3b3e43), k = wood(OAK2), sh = 0.45; add(g, puff(w - 0.02, 0.09, d - 0.05, 0.55), M, 0, sh - 0.075, 0.02); legs(g, w - 0.03, d - 0.03, sh - 0.04, 0.016, k, 0.055, 0.09);
      var n = 24, q = new T.CylinderGeometry(w / 2 + 0.01, w / 2 - 0.03, h - sh - 0.02, n, 6, true, Math.PI - 1.05, 2.1), p = q.attributes.position, i; for (i = 0; i < p.count; i++) { var a = Math.atan2(p.getX(i), -p.getZ(i)); p.setY(i, p.getY(i) - 0.10 * a * a * (p.getY(i) > 0 ? 1 : 0.2)); p.setZ(i, p.getZ(i) * (d / 2 - 0.004) / (w / 2 + 0.01)); }
      q.computeVertexNormals(); boxUV(q); add(g, shell(q, 0.028), M, 0, sh + (h - sh) / 2 + 0.01, 0);
    };
    function shell(q, t) { var p = q.attributes.position, n = q.attributes.normal, c = p.count, a = q.index.array, A = new Float32Array(c * 6), N = new Float32Array(c * 6), U = new Float32Array(c * 4), I = [], i; for (i = 0; i < c * 3; i++) { A[i] = p.array[i]; A[c * 3 + i] = p.array[i] - n.array[i] * t; N[i] = n.array[i]; N[c * 3 + i] = -n.array[i]; } for (i = 0; i < c * 2; i++) U[i] = U[c * 2 + i] = q.attributes.uv.array[i]; for (i = 0; i < a.length; i += 3) I.push(a[i], a[i + 1], a[i + 2], c + a[i], c + a[i + 2], c + a[i + 1]);
      var E = {}, k; for (i = 0; i < a.length; i += 3) [[0, 1], [1, 2], [2, 0]].forEach(function (e) { var x = a[i + e[0]], y = a[i + e[1]]; if (E[y + '_' + x]) delete E[y + '_' + x]; else E[x + '_' + y] = [x, y]; }); for (k in E) { var x = E[k][0], y = E[k][1]; I.push(y, x, c + x, y, c + x, c + y); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(A, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(I); return g; }
    P.stool = function (g, w, d, h) { var R = w / 2; add(g, lathe([[0, 0], [R - 0.02, 0], [R, 0.02], [R, 0.045], [R - 0.025, 0.065], [0, 0.07]], 36), cloth(0x3b3e43), 0, h - 0.07, 0); for (var i = 0; i < 4; i++) { var a = i * Math.PI / 2 + Math.PI / 4, b = add(g, cyl(0.013, 0.010, h - 0.06, 10), black(), Math.cos(a) * R * 0.62, 0, Math.sin(a) * R * 0.62); b.rotation.set(-Math.sin(a) * 0.07, 0, Math.cos(a) * 0.07); } var t = new T.TorusGeometry(R * 0.78, 0.007, 8, 32); t.rotateX(Math.PI / 2); add(g, t, black(), 0, h * 0.36, 0); };
    P.fridge = function (g, w, d, h) {
      var S = steel(), D = mat(0xc9cdd0, { roughness: 0.3, metalness: 0.7 }), F = d / 2; put(g, w, h - 0.03, d - 0.065, 0, 0.03, -0.032, mat(0x8d9195, { roughness: 0.5, metalness: 0.5 }), 0.008); put(g, w - 0.04, 0.03, d - 0.12, 0, 0, -0.03, black(), 0);
      put(g, w - 0.004, h * 0.34, 0.058, 0, h * 0.66, F - 0.029, D, 0.014); put(g, w - 0.004, h * 0.66 - 0.045, 0.058, 0, 0.038, F - 0.029, D, 0.014);
      [[h * 0.66 - 0.06 - h * 0.30, h * 0.30], [h * 0.66 + 0.05, h * 0.2]].forEach(function (q) { put(g, 0.018, q[1], 0.018, -w / 2 + 0.06, q[0], F + 0.018, S, 0.006); [0.03, q[1] - 0.04].forEach(function (y) { put(g, 0.014, 0.014, 0.03, -w / 2 + 0.06, q[0] + y, F + 0.004, S, 0); }); });
    };
    P.washer = function (g, w, d, h) {
      var W = mat(0xf4f4f2, { roughness: 0.3 }); put(g, w, h, d - 0.02, 0, 0, -0.01, W, 0.012); put(g, w - 0.03, 0.10, 0.012, 0, h - 0.125, d / 2 - 0.012, mat(0xdadcde, { roughness: 0.35 }), 0.003); put(g, 0.14, 0.05, 0.008, 0.02, h - 0.10, d / 2 - 0.004, screen(), 0.002);
      var t = new T.TorusGeometry(w * 0.27, 0.022, 12, 40); add(g, t, metal(), 0, h * 0.44, d / 2 - 0.004); var c = cyl(w * 0.255, w * 0.255, 0.012, 40); add(g, c, mat(0x20262c, { roughness: 0.1 }), 0, h * 0.44, d / 2 - 0.012, Math.PI / 2); add(g, cyl(0.026, 0.026, 0.02, 24), metal(), -w * 0.32, h - 0.075, d / 2 - 0.012, Math.PI / 2);
    };
    function fronts(g, w, h, d, y0, nx, ny, M, how) {               // cabinet doors or drawers with a thin shadow gap, and their pulls
      var cw = w / nx, ch = h / ny; for (var i = 0; i < nx; i++) for (var j = 0; j < ny; j++) {
        var x = -w / 2 + cw * (i + 0.5), y = y0 + ch * j; put(g, cw - 0.005, ch - 0.005, 0.02, x, y + 0.0025, d / 2 - 0.01, M, 0.0028);
        if (how === 'tall') put(g, 0.012, 0.36, 0.022, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.035), y + ch * 0.44, d / 2 + 0.010, black(), 0.004); else if (how === 'bar') put(g, Math.min(0.20, cw * 0.5), 0.011, 0.020, x, y + ch - 0.05, d / 2 + 0.010, black(), 0.004); else if (how === 'knob') add(g, cyl(0.011, 0.011, 0.02, 16), black(), x, y + ch / 2, d / 2 - 0.002, Math.PI / 2);
      }
    }
    P.tv_unit = function (g, w, d, h) {
      var M = wood(WAL); put(g, w, h - 0.12, d - 0.02, 0, 0.12, -0.01, M, 0.006); fronts(g, w - 0.02, h - 0.15, d, 0.135, w > 1.3 ? 3 : 2, 1, wood(0x87604a), ''); legs(g, w, d, 0.13, 0.018, black(), 0.10, 0.06);
      var tw = Math.min(w * 0.86, 1.32), B = -d / 2; put(g, tw, tw * 0.575, 0.028, 0, h + 0.07, B + 0.09, mat(0x17181a, { roughness: 0.4 }), 0.006); put(g, tw - 0.02, tw * 0.575 - 0.026, 0.004, 0, h + 0.085, B + 0.105, screen(), 0); put(g, 0.36, 0.010, 0.18, 0, h, B + 0.10, black(), 0.004); put(g, 0.05, 0.10, 0.02, 0, h, B + 0.085, black(), 0.004);
    };
    P.wardrobe = function (g, w, d, h) { put(g, w, h, d - 0.022, 0, 0, -0.011, wood(OAK2), 0.004); fronts(g, w - 0.006, h - 0.075, d, 0.065, Math.max(2, Math.round(w / 0.52)), 1, wood(OAK), 'tall'); put(g, w - 0.02, 0.05, 0.01, 0, 0.004, d / 2 - 0.035, black(), 0); };
    P.dresser = function (g, w, d, h) { put(g, w, h - 0.10, d - 0.02, 0, 0.10, -0.01, wood(OAK2), 0.006); fronts(g, w - 0.02, h - 0.13, d, 0.115, w > 0.95 ? 2 : 1, 3, wood(OAK), 'bar'); legs(g, w, d, 0.11, 0.018, black(), 0.07); };
    P.nightstand = function (g, w, d, h) { put(g, w, h - 0.12, d - 0.02, 0, 0.12, -0.01, wood(OAK2), 0.006); fronts(g, w - 0.02, h - 0.15, d, 0.135, 1, 2, wood(OAK), 'knob'); legs(g, w, d, 0.13, 0.016, black(), 0.06, 0.05); add(g, lathe([[0, 0], [0.055, 0], [0.06, 0.03], [0.03, 0.13], [0.012, 0.15]], 28), mat(0xd9cdb9, { roughness: 0.6 }), 0, h, 0); add(g, lathe([[0.085, 0.17], [0.125, 0]], 32), mat(0xfff3dc, { roughness: 0.9, emissive: 0xffdfae, emissiveIntensity: 0.55, side: T.DoubleSide }), 0, h + 0.13, 0); };
    P.bookcase = function (g, w, d, h) { var M = wood(OAK), n = Math.max(2, Math.round(h / 0.36)), i, x, C = [CLAY, 0xe4dccb, 0x6e8078, 0x34373b, 0xb7a27e, 0x8ea2b4]; put(g, w, h, 0.012, 0, 0, -d / 2 + 0.006, wood(OAK2), 0); [-1, 1].forEach(function (q) { put(g, 0.022, h, d, q * (w / 2 - 0.011), 0, 0, M, 0.003); });
      for (i = 0; i <= n; i++) { var y = (h - 0.022) * i / n; put(g, w - 0.04, 0.022, d - 0.012, 0, y, 0.006, M, 0.003); if (i === n) break; for (x = -w / 2 + 0.05 + 0.12 * rnd(i), k = 0; x < w / 2 - 0.12 - 0.3 * rnd(i + 4); k++) { var t = 0.018 + 0.026 * rnd(i * 9 + k), H = Math.min(h / n - 0.05, 0.19 + 0.09 * rnd(i * 5 + k)); put(g, t - 0.002, H, d * 0.62, x + t / 2, y + 0.022, -d * 0.08, mat(C[(i * 3 + k) % 6], { roughness: 0.8 }), 0.002); x += t; } } var k; };
    P.piano = function (g, w, d, h) { var M = mat(0x131416, { roughness: 0.12 }); put(g, w, h, d * 0.52, 0, 0, -d * 0.24, M, 0.008); put(g, w, 0.15, d * 0.46, 0, 0.60, d * 0.25, M, 0.01); put(g, w - 0.10, 0.018, 0.14, 0, 0.75, d * 0.36, mat(0xfaf8f2, { roughness: 0.3 }), 0.002); for (var i = 0; i < Math.floor((w - 0.14) / 0.033); i++) put(g, 0.012, 0.012, 0.085, -w / 2 + 0.08 + i * 0.033, 0.767, d * 0.335, M, 0); [-1, 1].forEach(function (q) { put(g, 0.06, 0.61, 0.06, q * (w / 2 - 0.05), 0, d / 2 - 0.05, M, 0.004); }); };
    function leaves(g, x, y, z, R, H, n, seed, M) {                 // blades that arch out from the middle
      M = M || leafM(); for (var i = 0; i < n; i++) {
        var a = i * 2.399 + seed, t = (i + 0.6) / n, len = R * (0.75 + 0.5 * rnd(seed + i)), up = H * (1.12 - 0.75 * t) * (0.8 + 0.4 * rnd(seed + i + 7)), wd = R * 0.20 * (0.8 + 0.5 * rnd(i + seed + 3)), V = [], N = [], U = [], I = [], s = 7;
        for (var k = 0; k <= s; k++) { var u = k / s, r = len * u * (0.35 + 0.65 * t + 0.1), yy = up * (u * 1.75 - 1.05 * u * u), ww = wd * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + 0.9 * u)), 0.8), sg; for (sg = -1; sg <= 1; sg++) { V.push(Math.cos(a) * r - Math.sin(a) * ww * sg, yy + (sg ? 0.18 * ww : 0), Math.sin(a) * r + Math.cos(a) * ww * sg); U.push(0.5 + sg / 2, u); } if (k < s) { var b = k * 3; I.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5); } }
        var q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(V, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); q.setIndex(I); q.computeVertexNormals(); add(g, q, M[i % M.length], x, y, z);
      }
    }
    function leafM() { return [0x5d8250, 0x4b6f43, 0x74975f].map(function (c) { return mat(c, { roughness: 0.62, side: T.DoubleSide }); }); }
    P.plant = function (g, w, d, h) { var R = w * 0.30, p = Math.min(0.34, h * 0.32); add(g, lathe([[0, 0], [R * 0.72, 0], [R, p], [R * 0.9, p], [R * 0.86, p - 0.03], [0, p - 0.03]], 36), mat(0xe2dcd0, { roughness: 0.75 }), 0, 0, 0); add(g, cyl(R * 0.86, R * 0.86, 0.012, 24), mat(0x3b2c20, { roughness: 1 }), 0, p - 0.035, 0); leaves(g, 0, p - 0.03, 0, w * 0.62, h - p, 22, 2 + w * 9); };
    P.toilet = function (g, w, d, h) {
      var W = white(), B = -d / 2; put(g, w, h - 0.40, 0.17, 0, 0.40, B + 0.085, W, 0.028); put(g, w + 0.008, 0.028, 0.178, 0, h - 0.028, B + 0.088, W, 0.01); add(g, cyl(0.018, 0.018, 0.008, 20), metal(), 0, h, B + 0.085);
      var L = d - 0.19, o = function (q, r, top) { var p = q.attributes.position; for (var i = 0; i < p.count; i++) { var z = p.getZ(i); p.setZ(i, z * (z > 0 ? 1.0 : 0.82)); } q.computeVertexNormals(); return q; };
      var bowl = lathe([[0, 0], [0.62, 0], [0.60, 0.25], [0.70, 0.60], [0.96, 0.86], [1, 1], [0, 1]], 40); bowl.scale(w * 0.47, 0.40, L * 0.53); add(g, o(bowl), W, 0, 0, B + 0.18 + L * 0.46); put(g, w * 0.56, 0.38, 0.22, 0, 0.0, B + 0.12, W, 0.03);
      var lid = lathe([[0, 0], [0.99, 0], [1.02, 0.35], [0.98, 0.9], [0.90, 1], [0, 1.02]], 40); lid.scale(w * 0.475, 0.036, L * 0.535); add(g, o(lid), W, 0, 0.404, B + 0.18 + L * 0.46);
    };
    function tap(g, x, y, z, r, H, M) { add(g, cyl(0.024, 0.026, 0.02, 20), M, x, y, z); add(g, tube([[0, 0, 0], [0, H * 0.75, 0], [0, H, r * 0.35], [0, H * 0.96, r * 0.85], [0, H * 0.74, r]], 0.010), M, x, y + 0.01, z); put(g, 0.008, 0.045, 0.008, x + 0.032, y + 0.03, z, M, 0.003).rotation.z = -0.9; }
    P.lavatory = function (g, w, d, h) {
      var n = w > 1.15 ? 2 : 1, i; put(g, w - 0.01, 0.34, d - 0.03, 0, h - 0.36, -0.015, wood(OAK2), 0.004); fronts(g, w - 0.02, 0.32, d - 0.01, h - 0.355, w > 0.7 ? 2 : 1, 1, wood(OAK), 'bar'); put(g, w, 0.022, d, 0, h - 0.022, 0, stone(), 0.004); put(g, w * 0.92, 0.02, d * 0.8, 0, 0.18, -0.02, wood(OAK2), 0.004); [-1, 1].forEach(function (q) { put(g, 0.022, h - 0.36, 0.022, q * (w / 2 - 0.03), 0, d / 2 - 0.05, black(), 0.002); put(g, 0.022, h - 0.36, 0.022, q * (w / 2 - 0.03), 0, -d / 2 + 0.03, black(), 0.002); });
      for (i = 0; i < n; i++) { var x = n > 1 ? (i - 0.5) * w / 2 : 0, R = Math.min(0.20, d * 0.36); add(g, lathe([[0, 0], [R * 0.72, 0], [R * 0.95, 0.05], [R, 0.115], [R - 0.012, 0.118], [R * 0.85, 0.05], [R * 0.5, 0.018], [0, 0.014]], 44), white(), x, h, 0.045); add(g, cyl(0.016, 0.016, 0.004, 16), metal(), x, h + 0.014, 0.045); tap(g, x, h, -d / 2 + 0.055, 0.14, 0.24, black()); }
    };
    function basin(g, w, d, h, m, rim, depth, r) {                  // a real hollow: rim, four sloped sides and the bottom
      var s = new T.Shape(), q = new T.Path(), rr = function (p, a, b, c) { p.moveTo(-a + c, -b); p.lineTo(a - c, -b); p.quadraticCurveTo(a, -b, a, -b + c); p.lineTo(a, b - c); p.quadraticCurveTo(a, b, a - c, b); p.lineTo(-a + c, b); p.quadraticCurveTo(-a, b, -a, b - c); p.lineTo(-a, -b + c); p.quadraticCurveTo(-a, -b, -a + c, -b); };
      rr(s, w / 2, d / 2, 0.02); rr(q, w / 2 - rim, d / 2 - rim, r); s.holes.push(q); var top = new T.ShapeGeometry(s, 8); top.rotateX(-Math.PI / 2); add(g, top, m, 0, h, 0);
      var pts = q.getSpacedPoints(64), V = [], N, I = [], k, y = [0, -depth * 0.85, -depth], f = [1, 0.93, 0.86]; for (var j = 0; j < 3; j++) for (k = 0; k < pts.length; k++) V.push(pts[k].x * f[j], h + y[j], -pts[k].y * f[j]); var n = pts.length; for (j = 0; j < 2; j++) for (k = 0; k < n - 1; k++) { var a = j * n + k; I.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } var c0 = V.length / 3; V.push(0, h - depth, 0); for (k = 0; k < n - 1; k++) I.push(2 * n + k, 2 * n + k + 1, c0);
      N = new T.BufferGeometry(); N.setAttribute('position', new T.Float32BufferAttribute(V, 3)); N.setIndex(I); N.computeVertexNormals(); if (N.attributes.normal.getY(c0) < 0) { for (k = 0; k < I.length; k += 3) { var t = I[k]; I[k] = I[k + 1]; I[k + 1] = t; } N.setIndex(I); N.computeVertexNormals(); } add(g, N, m);
    }
    function frameBox(g, w, d, y0, y1, m, r) { put(g, w, y1 - y0, 0.02, 0, y0, d / 2 - 0.01, m, r); put(g, w, y1 - y0, 0.02, 0, y0, -d / 2 + 0.01, m, r); [-1, 1].forEach(function (q) { put(g, 0.02, y1 - y0, d - 0.02, q * (w / 2 - 0.01), y0, 0, m, r); }); }
    P.bathtub = function (g, w, d, h) { var W = white(); basin(g, w, d, h, W, 0.07, h - 0.14, 0.20); frameBox(g, w, d, 0, h - 0.0005, W, 0.004); var a = w >= d; tap(g, a ? -w / 2 + 0.035 : 0, h, a ? 0 : -d / 2 + 0.035, 0.13, 0.16, metal()); if (a) g.children[g.children.length - 2].rotation.y = Math.PI / 2; };
    P.shower = function (g, w, d, h) { var G = mat(0xd4e6ea, { roughness: 0.05, transparent: true, opacity: 0.22, metalness: 0 }); put(g, w, 0.05, d, 0, 0, 0, white(), 0.012); put(g, w, h - 0.05, 0.008, 0, 0.05, d / 2 - 0.02, G, 0); put(g, w, 0.02, 0.02, 0, h - 0.02, d / 2 - 0.02, metal(), 0.003); add(g, cyl(0.03, 0.03, 0.004, 20), metal(), 0, 0.05, 0); add(g, tube([[0, 1.0, 0.02], [0, 1.9, 0.02], [0, 1.98, 0.10], [0, 1.96, 0.26]], 0.009), metal(), 0, 0, -d / 2); add(g, cyl(0.10, 0.10, 0.012, 32), metal(), 0, 1.94, -d / 2 + 0.26); };
    P.counter = function (g, w, d, h, it) {
      var D = it.isle, n = Math.max(1, Math.round(w / 0.55)), M = D ? mat(0x55585d, { roughness: 0.5 }) : lacq(), tk = 0.10; put(g, w - 0.01, h - tk - 0.03, d - 0.045, 0, tk, -0.012, M, 0.003); put(g, w - 0.03, tk, d - 0.12, 0, 0, -0.03, black(), 0);
      fronts(g, w - 0.012, h - tk - 0.045, d - 0.025, tk + 0.004, n, 1, M, 'bar'); if (D) { g.children.forEach(function () {}); }
      if (!it.hole) { put(g, w, 0.03, d, 0, h - 0.03, 0, D ? dark() : stone(), 0.004); }
      else { var q = it.hole, x0 = q.x - q.w / 2, x1 = q.x + q.w / 2, z0 = q.z - q.d / 2, z1 = q.z + q.d / 2, S = stone(); put(g, x0 + w / 2, 0.03, d, (x0 - w / 2) / 2, h - 0.03, 0, S, 0); put(g, w / 2 - x1, 0.03, d, (x1 + w / 2) / 2, h - 0.03, 0, S, 0); put(g, q.w, 0.03, z0 + d / 2, q.x, h - 0.03, (z0 - d / 2) / 2, S, 0); put(g, q.w, 0.03, d / 2 - z1, q.x, h - 0.03, (z1 + d / 2) / 2, S, 0); }
      if (D) { add(g, lathe([[0, 0], [0.07, 0], [0.15, 0.06], [0.143, 0.063], [0.06, 0.014], [0, 0.014]], 36), white(), 0.05, h, 0.02); [[0, 0], [0.065, 0.02], [0.02, 0.07], [-0.05, 0.045]].forEach(function (p, i) { add(g, new T.SphereGeometry(0.036, 18, 14), mat(i % 2 ? 0xd98236 : 0xc9502e, { roughness: 0.5 }), 0.05 + p[0], h + 0.052, 0.02 + p[1] - 0.03); }); }
    };
    P.cooktop = function (g, w, d) { put(g, w, 0.010, d, 0, 0.90, 0, screen(), 0.004); [[-0.24, -0.20, 0.088], [0.24, -0.20, 0.07], [-0.24, 0.17, 0.07], [0.24, 0.17, 0.088]].forEach(function (q) { [1, 0.62].forEach(function (k) { var t = new T.TorusGeometry(q[2] * k, 0.0022, 6, 40); t.rotateX(Math.PI / 2); add(g, t, mat(0x8a8e93, { roughness: 0.4 }), q[0] * w, 0.9105, q[1] * d); }); }); for (var i = 0; i < 4; i++) add(g, cyl(0.013, 0.014, 0.014, 18), metal(), (-0.12 + 0.08 * i) * w, 0.909, d / 2 - 0.035);
      add(g, lathe([[0, 0], [0.085, 0], [0.092, 0.01], [0.092, 0.10], [0.086, 0.10], [0.086, 0.014], [0, 0.012]], 36), steel(), -0.24 * w, 0.912, -0.20 * d); add(g, lathe([[0, 0.022], [0.012, 0.02], [0.012, 0.006], [0.09, 0]], 36), steel(), -0.24 * w, 1.012, -0.20 * d); put(g, 0.10, 0.012, 0.016, -0.24 * w - 0.135, 0.985, -0.20 * d, black(), 0.004); };
    P.sink = function (g, w, d) { basin(g, w, d, 0.902, steel(), 0.035, 0.17, 0.05); add(g, cyl(0.03, 0.03, 0.004, 24), black(), 0, 0.734, 0); tap(g, 0, 0.902, -d / 2 + 0.02, 0.19, 0.30, metal()); };
    P.rug = function (g, w, d) { var q = new T.BoxGeometry(w, 0.012, d); q.translate(0, 0.006, 0); add(g, q, mats.rug || (mats.rug = new T.MeshStandardMaterial({ map: rugT(), roughness: 1, envMapIntensity: 0.4 }))).castShadow = false; };
    P.other = function (g, w, d, h) { put(g, w, h, d, 0, 0, 0, mat(0xcdb08a, { roughness: 0.9 }), 0.006); put(g, 0.06, h + 0.001, d + 0.002, 0, 0, 0, mat(0xe0cba6, { roughness: 0.6 }), 0.004); };

    function piece(it, part) {
      var k = it.kind || it.k, w = it.w || 0.5, d = it.d || 0.5, h = it.h || STD[k] || 0.6, g = new T.Group();
      if (part === 'mattress') { put(g, w, h, d, 0, 0, 0, mat(LIN, { roughness: 0.95 }), 0.05); put(g, w + 0.002, 0.012, d + 0.002, 0, h * 0.5, 0, mat(0xd8d2c6, { roughness: 0.9 }), 0.004); }
      else if (part === 'top') put(g, w, h, d, 0, 0, 0, wood(OAK), 0.006);
      else (P[k] || P.other)(g, w, d, h, Object.assign({}, it, { kind: k }));
      return bake(g);
    }
    // all the pieces of a scene, each one placed; the counter opens under its sink
    function place(list) {
      var out = [];
      (list || []).forEach(function (f) {
        var it = f, r = (f.a || 0) * Math.PI / 180;
        if (f.k === 'counter') list.forEach(function (s) { if (s.k !== 'sink' || it.hole) return; var dx = s.x - f.x, dy = s.y - f.y, x = dx * Math.cos(r) + dy * Math.sin(r), y = -dx * Math.sin(r) + dy * Math.cos(r), sq = Math.abs(Math.sin((s.a || 0) * Math.PI / 180 - r)) > 0.7, sw = (sq ? s.d : s.w) - 0.03, sd = (sq ? s.w : s.d) - 0.03; if (Math.abs(x) < f.w / 2 - sw / 2 && Math.abs(y) < f.d / 2 - sd / 2) it = Object.assign({}, f, { hole: { x: x, z: -y, w: sw, d: sd } }); });
        var g = piece(it); g.position.set(f.x, 0, -f.y); g.rotation.y = r; g.name = f.k; g.userData.item = f; out.push(g);
      });
      return out;
    }
    // a soft dark patch under a piece, and along the foot of the walls: what makes things sit on the floor
    function ground(w, d, a, round) { var k = 'blob' + (a || 0.5) + !!round, m = mats[k] || (mats[k] = new T.MeshBasicMaterial({ map: round ? spotT() : blobT(), transparent: true, opacity: a || 0.5, depthWrite: false })), q = new T.PlaneGeometry(w + 0.22, d + 0.22); q.rotateX(-Math.PI / 2); var b = new T.Mesh(q, m); b.position.y = 0.006; b.renderOrder = 1; b.name = 'ground'; return b; }
    function foot(poly) {
      var V = [], U = [], I = [], A = 0, i, n = poly.length, W = 0.42; for (i = 0; i < n; i++) A += poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1];
      for (i = 0; i < n; i++) { var p = poly[i], q = poly[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / L * (A > 0 ? 1 : -1), ny = (q[0] - p[0]) / L * (A > 0 ? 1 : -1), b = V.length / 3; V.push(p[0], 0.004, -p[1], q[0], 0.004, -q[1], q[0] + nx * W, 0.004, -(q[1] + ny * W), p[0] + nx * W, 0.004, -(p[1] + ny * W)); U.push(0, 0, 1, 0, 1, 1, 0, 1); A > 0 ? I.push(b, b + 1, b + 2, b, b + 2, b + 3) : I.push(b, b + 2, b + 1, b, b + 3, b + 2); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
      var m = new T.Mesh(g, mats.edge || (mats.edge = new T.MeshBasicMaterial({ map: clamp(edgeT()), transparent: true, opacity: 0.6, depthWrite: false }))); m.renderOrder = 1; m.name = 'foot'; return m;
    }
    // the same soft shade where walls meet each other and the ceiling, for the views from inside
    function corners(poly, H, ops) {
      var V = [], U = [], I = [], A = 0, i, n = poly.length, W = 0.5, e = 0.004, quad = function (a, b, c, d) { var k = V.length / 3; V.push.apply(V, a.concat(b, c, d)); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      for (i = 0; i < n; i++) A += poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1];
      for (i = 0; i < n; i++) {
        var p = poly[i], q = poly[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.3) continue; var u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], s = A > 0 ? 1 : -1, m = [-u[1] * s, u[0] * s], at = function (t, f, y) { return [p[0] + u[0] * t + m[0] * f, y, -(p[1] + u[1] * t + m[1] * f)]; };
        quad(at(0, 0, H - 0.008), at(L, 0, H - 0.008), at(L, W, H - 0.008), at(0, W, H - 0.008)); quad(at(0, e, H), at(L, e, H), at(L, e, H - 0.34), at(0, e, H - 0.34));
        [[0, 1], [L, -1]].forEach(function (c) { var w = Math.min(W, L / 3), a = at(c[0], 0, 0), b = at(c[0] + c[1] * w, 0, 0), x0 = Math.min(a[0], b[0]) - 0.1, x1 = Math.max(a[0], b[0]) + 0.1, y0 = Math.min(-a[2], -b[2]) - 0.1, y1 = Math.max(-a[2], -b[2]) + 0.1;
          if ((ops || []).some(function (o) { return o.k !== 'gap' && o.b[0] < x1 && o.b[2] > x0 && o.b[1] < y1 && o.b[3] > y0; })) return; quad(at(c[0], e, 0), at(c[0], e, H), at(c[0] + c[1] * w, e, H), at(c[0] + c[1] * w, e, 0)); });
      }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
      var o = new T.Mesh(g, mats.corner || (mats.corner = new T.MeshBasicMaterial({ map: clamp(edgeT()), transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide }))); o.renderOrder = 1; o.name = 'foot'; return o;
    }
    // soft daylight from every side, computed once from a small painted room: what metal, glass and porcelain reflect
    function sky(rd) {
      var s = new T.Scene(), room = new T.Mesh(new T.BoxGeometry(10, 6, 10), new T.MeshBasicMaterial({ color: 0xb9b2a8, side: T.BackSide })), pl = function (c, k, w, h, x, y, z, rx, ry) { var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
      s.add(room); pl(0xffffff, 2.6, 9, 9, 0, 2.9, 0, Math.PI / 2, 0); pl(0xeaf3ff, 7, 3, 3, -4.9, 0.6, 1, 0, Math.PI / 2); pl(0xfff4e2, 5, 3.4, 2.6, 1, 0.6, 4.9, 0, 0); pl(0xeaf3ff, 3, 2.4, 3, 4.9, 0.4, -1, 0, Math.PI / 2); pl(0x8a7a66, 1, 9.8, 9.8, 0, -2.9, 0, Math.PI / 2, 0);
      var pm = new T.PMREMGenerator(rd), t = pm.fromScene(s, 0.03).texture; pm.dispose(); s.traverse(function (m) { if (m.geometry) { m.geometry.dispose(); m.material.dispose(); } }); return t;
    }
    return { mat: mat, wood: wood, cloth: cloth, metal: metal, black: black, put: put, piece: piece, place: place, fixture: function (f) { return place([f])[0]; }, floor: floor, ground: ground, foot: foot, corners: corners, sky: sky, rbox: rbox, add: add, bake: bake, STD: STD };
  }
  root.ZMCKit = { make: make };
})(window);
