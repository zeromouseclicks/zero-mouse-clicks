/* Zero Mouse Clicks · 3D walkthrough of the plan (v0.8). Runs in the browser, no tokens, nothing uploaded.
   Builds the apartment from the same plan as the PDF: walls at the assumed clear height, doors as openings
   with a lintel, windows with sill, lintel and glass, each floor with the finish read from the brochure.
   Dollhouse view (orbit) and "stand in" each room at eye height. Exports a GLB for other 3D tools
   (for example as the structure of a generated world). window.ZMC3D = { open(scene, el), close(), glb() } */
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
    var ceilM = new T.MeshStandardMaterial({ color: 0xfbfaf7, roughness: 1, side: T.DoubleSide });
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
      p.position.set(f.x, 0.005, -f.y); p.rotation.y = (f.a || 0) * Math.PI / 180; p.name = k; G.add(p);
    });
    return G;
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
      st = { rd: rd, scene: scene, cam: cam, ctl: ctl, apt: apt, sc: sc, el: el, L: L, raf: 0, mode: 'house' };
      house();
      function loop() { st.raf = requestAnimationFrame(loop); ctl.update(); rd.render(scene, cam); }
      loop();
      st.onResize = function () { var W = el.clientWidth, Hh = el.clientHeight; if (!W || !Hh) return; rd.setSize(W, Hh); cam.aspect = W / Hh; cam.updateProjectionMatrix(); };
      root.addEventListener('resize', st.onResize);
      return { rooms: sc.rooms.filter(function (r) { return !r.ext; }).map(function (r) { return r.name; }) };
    });
  }

  function vis(name, v) { var o = st.apt.getObjectByName(name); if (o) o.visible = v; }
  function house() {
    if (!st) return;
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
  function close() {
    if (!st) return;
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

  root.ZMC3D = { open: open, close: close, house: house, stand: stand, glb: glb, shot: shot, build: build, lib: lib };
})(window);
