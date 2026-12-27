/* New CAD · move-in simulator, the picture. An architect's section model of the apartment (walls cut at 1.15 m) where every
   piece follows the way in that movein.js found. Nothing here decides if a piece fits: it only shows the path, the tilts
   and, when there is no way, the place where it stops. window.ZMCMoveView.create(el) */
(function (root) {
  'use strict';
  var CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0', T = null, libs = null, CUT = 1.15;
  function lib() {
    if (!libs) { libs = Promise.all([import(CDN + '/build/three.module.js'), import(CDN + '/examples/jsm/controls/OrbitControls.js')]).then(function (m) { T = m[0]; return m[1].OrbitControls; }); libs.catch(function () { libs = null; }); }
    return libs;
  }
  var ease = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };

  // ---------- pieces: few shapes, soft edges, model-shop colours ----------
  function shop() {
    var M = {};
    var mat = function (c, o) { var k = c + JSON.stringify(o || 0); return M[k] || (M[k] = new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85 }, o))); };
    function rbox(w, h, d, r) {                                   // a box with rounded edges, standing on y = 0
      r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); if (r < 0.004) { var b = new T.BoxGeometry(w, h, d); b.translate(0, h / 2, 0); return b; }
      var s = new T.Shape(), x = w / 2 - r, y = h / 2 - r; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
      var g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 1 }); g.translate(0, h / 2, -d / 2 + r); return g;
    }
    function put(g, w, h, d, x, y, z, m, r) { var b = new T.Mesh(rbox(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d), r == null ? 0.012 : r), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; }
    var OAK = 0xc49a6c, OAK2 = 0xa67c52, FAB = 0x8ea6a0, FAB2 = 0x7b948e, LIN = 0xf2eee6, INK = 0x34373b, STEEL = 0xc3c8cc, WHITE = 0xf4f3f0;
    // one piece, back towards -z, standing on y = 0. part: what travels when it comes apart
    function piece(it, part) {
      var g = new T.Group(), w = it.w, d = it.d, h = it.h, k = it.kind, B = -d / 2, i;
      if (part === 'mattress') { put(g, w, h, d, 0, 0, 0, mat(LIN, { roughness: 0.95 }), 0.05); return g; }
      if (part === 'top') { put(g, w, h, d, 0, 0, 0, mat(OAK), 0.01); return g; }
      var legs = function (H, e, m) { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { put(g, e, H, e, s[0] * (w / 2 - e), 0, s[1] * (d / 2 - e), m, 0); }); };
      if (k === 'sofa' || k === 'armchair') {
        var a = Math.min(0.2, w * 0.14), n = k === 'sofa' ? (w > 1.9 ? 3 : 2) : 1, s = (w - 2 * a) / n;
        put(g, w - 0.04, 0.26, d - 0.04, 0, 0.08, 0, mat(FAB2), 0.03);
        for (i = 0; i < n; i++) { put(g, s - 0.015, 0.16, d - 0.24, -w / 2 + a + s * (i + 0.5), 0.32, 0.1, mat(FAB), 0.05); put(g, s - 0.03, h - 0.46, 0.17, -w / 2 + a + s * (i + 0.5), 0.45, B + 0.25, mat(FAB), 0.06); }
        put(g, w, h - 0.08, 0.17, 0, 0.08, B + 0.085, mat(FAB2), 0.05); [-1, 1].forEach(function (q) { put(g, a, 0.54, d, q * (w - a) / 2, 0.08, 0, mat(FAB2), 0.05); }); legs(0.08, 0.05, mat(OAK2));
      } else if (k === 'bed') {
        put(g, w + 0.04, 0.2, d, 0, 0.1, 0, mat(OAK2), 0.02); put(g, w - 0.03, 0.25, d - 0.06, 0, 0.3, 0.02, mat(LIN, { roughness: 0.95 }), 0.05); put(g, w + 0.04, 0.95, 0.06, 0, 0, B + 0.03, mat(OAK2), 0.02); legs(0.1, 0.06, mat(INK));
        var pn = w > 1.2 ? 2 : 1, pw = Math.min(0.68, (w - 0.16) / pn); for (i = 0; i < pn; i++) put(g, pw, 0.13, 0.4, pn > 1 ? (i - 0.5) * (w / 2) : 0, 0.54, B + 0.32, mat(0xffffff, { roughness: 1 }), 0.055);
        put(g, w + 0.01, 0.07, d * 0.55, 0, 0.5, d * 0.2, mat(0xb9c4c9, { roughness: 1 }), 0.03);
      } else if (k === 'desk' || k === 'dining_table' || k === 'coffee_table' || k === 'table') { put(g, w, 0.045, d, 0, h - 0.045, 0, mat(OAK), 0.012); legs(h - 0.045, 0.055, mat(k === 'desk' ? INK : OAK2)); }
      else if (k === 'chair') { put(g, w, 0.04, d, 0, 0.44, 0, mat(OAK), 0.015); legs(0.44, 0.035, mat(OAK2)); put(g, w, 0.3, 0.03, 0, h - 0.32, B + 0.02, mat(OAK), 0.012); }
      else if (k === 'fridge') {
        put(g, w, h, d - 0.05, 0, 0, -0.025, mat(STEEL, { roughness: 0.42, metalness: 0.45 }), 0.02); put(g, w - 0.01, h * 0.36 - 0.02, 0.045, 0, h * 0.64, d / 2 - 0.025, mat(0xd3d7da, { roughness: 0.4, metalness: 0.4 }), 0.014); put(g, w - 0.01, h * 0.64 - 0.05, 0.045, 0, 0.04, d / 2 - 0.025, mat(0xd3d7da, { roughness: 0.4, metalness: 0.4 }), 0.014);
        put(g, 0.025, 0.4, 0.03, -w / 2 + 0.07, h * 0.64 - 0.48, d / 2 + 0.005, mat(INK), 0.008); put(g, 0.025, 0.3, 0.03, -w / 2 + 0.07, h * 0.64 + 0.06, d / 2 + 0.005, mat(INK), 0.008);
      } else if (k === 'washer') {
        put(g, w, h, d - 0.02, 0, 0, -0.01, mat(WHITE, { roughness: 0.4 }), 0.02); var c = new T.Mesh(new T.CylinderGeometry(w * 0.3, w * 0.3, 0.03, 36), mat(INK, { roughness: 0.3 })); c.rotation.x = Math.PI / 2; c.position.set(0, h * 0.45, d / 2 - 0.01); g.add(c);
      } else if (k === 'tv_unit') { put(g, w, h - 0.1, d, 0, 0.1, 0, mat(OAK2), 0.012); legs(0.1, 0.04, mat(INK)); put(g, Math.min(w * 0.85, 1.35), 0.72, 0.04, 0, h + 0.05, B + 0.1, mat(0x15171a, { roughness: 0.25 }), 0.01); put(g, 0.3, 0.05, 0.16, 0, h, B + 0.1, mat(0x15171a), 0.01); }
      else if (k === 'wardrobe' || k === 'dresser' || k === 'nightstand') {
        put(g, w, h, d - 0.03, 0, 0, -0.015, mat(OAK2), 0.01); var tall = k === 'wardrobe', nx = tall ? Math.max(2, Math.round(w / 0.55)) : w > 1 ? 2 : 1, ny = tall ? 1 : Math.max(1, Math.round(h / 0.25));
        for (i = 0; i < nx * ny; i++) { var cw = w / nx, ch = (h - 0.06) / ny; put(g, cw - 0.012, ch - 0.012, 0.025, -w / 2 + cw * (i % nx + 0.5), 0.05 + ch * ((i / nx) | 0), d / 2 - 0.018, mat(OAK), 0.006); }
      } else if (k === 'bookcase') { put(g, w, h, 0.02, 0, 0, B + 0.01, mat(OAK2), 0); [-1, 1].forEach(function (q) { put(g, 0.025, h, d, q * (w / 2 - 0.0125), 0, 0, mat(OAK), 0); }); var sn = Math.max(2, Math.round(h / 0.36)); for (i = 0; i <= sn; i++) put(g, w, 0.025, d, 0, (h - 0.025) * i / sn, 0, mat(OAK), 0); }
      else if (k === 'piano') { put(g, w, h, d * 0.55, 0, 0, -d * 0.22, mat(0x1c1d20, { roughness: 0.25 }), 0.015); put(g, w, 0.12, d * 0.5, 0, 0.62, d * 0.24, mat(0x1c1d20, { roughness: 0.25 }), 0.012); put(g, w - 0.1, 0.02, 0.15, 0, 0.74, d * 0.36, mat(WHITE), 0); legs(0.62, 0.06, mat(0x1c1d20)); }
      else put(g, w, h, d, 0, 0, 0, mat(0xcbb79a), 0.015);
      return g;
    }
    function fixture(f) {
      var g = new T.Group(), w = f.w, d = f.d, W = mat(WHITE, { roughness: 0.35 }), D = mat(0xd9dee0, { roughness: 0.4 }), c;
      if (f.k === 'toilet') { put(g, w, 0.75, 0.18, 0, 0, -d / 2 + 0.09, W, 0.03); c = new T.Mesh(new T.CylinderGeometry(w * 0.46, w * 0.34, 0.4, 32), W); c.scale.z = 1.25; c.position.set(0, 0.2, d * 0.14); c.castShadow = true; g.add(c); }
      else if (f.k === 'bathtub' || f.k === 'shower') { var h = f.k === 'shower' ? 0.08 : 0.55; put(g, w, h, d, 0, 0, 0, W, 0.04); put(g, w - 0.16, 0.012, d - 0.16, 0, h - 0.004, 0, D, 0.004); }
      else if (f.k === 'cooktop') { put(g, w, 0.012, d, 0, 0.9, 0, mat(0x1d1f22, { roughness: 0.25 }), 0.004); [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { c = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.006, 28), mat(0x54585d)); c.position.set(a * w * 0.24, 0.915, b * d * 0.22); g.add(c); }); }); }
      else if (f.k === 'sink') { put(g, w, 0.01, d, 0, 0.9, 0, mat(0xc9ced2, { roughness: 0.3 }), 0.004); put(g, w - 0.1, 0.006, d - 0.12, 0, 0.908, 0.01, mat(0x7d848a, { roughness: 0.3 }), 0.002); put(g, 0.03, 0.22, 0.03, 0, 0.9, -d / 2 + 0.03, mat(0xaeb4b9, { roughness: 0.25 }), 0.01); }
      else if (f.k === 'counter' || f.k === 'lavatory') { put(g, w, 0.86, d, 0, 0, 0, mat(0xe7e3db), 0.006); put(g, w + 0.01, 0.04, d + 0.01, 0, 0.86, 0, mat(f.k === 'counter' ? 0x6d7175 : 0xf4f3f0, { roughness: 0.5 }), 0.006); if (f.k === 'lavatory') put(g, 0.42, 0.06, 0.32, 0, 0.9, 0.02, W, 0.028); }
      else put(g, w, 0.5, d, 0, 0, 0, mat(0xe7e3db));
      g.position.set(f.x, 0, -f.y); g.rotation.y = (f.a || 0) * Math.PI / 180; return g;
    }
    return { mat: mat, put: put, piece: piece, fixture: fixture };
  }

  // ---------- carrying: a piece along the way movein.js found. Used here and in the 3D view (movein-3d.js) ----------
  // o: { things, marks: groups to draw in, piece(it, part): a piece standing on y = 0, changed(), wake(), leaves(shown) }
  function mover(o) {
    var things = o.things, marks = o.marks, act = null, shown = {}, INK = 0x9fd0ff, RED = 0xff5a52;
    var X = null, yaw = function (a) { return new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a); };
    function cube() {                                             // the 24 ways a box can sit square
      if (X) return X; X = []; var ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], v = function (a, s) { return new T.Vector3(a[0] * s, a[1] * s, a[2] * s); };
      for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if (i !== j) [1, -1].forEach(function (s) { [1, -1].forEach(function (t) { var x = v(ax[i], s), y = v(ax[j], t); X.push({ x: i, y: j, q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y))) }); }); });
      return X;                                                   // x, y: the world axis the piece's own width and height point to
    }
    var SIT = [[0, 1], [0, 2], [1, 0]];                           // pose -> where its width and height go: standing; on its back; on its end
    function plan(row) {                                          // the turning of the piece at every point, worked back from how it ends up
      var L = row.legs, out = [], nextQ = yaw((row.spot ? row.spot.a : 0) * Math.PI / 180);
      for (var k = L.length - 1; k >= 0; k--) {
        var P = L[k].pts, e = P[P.length - 1][2], end = null;
        if (k === L.length - 1 && row.status !== 'no') end = nextQ.clone();
        else { var best = 9; cube().forEach(function (c) { if (c.x !== SIT[L[k].p][0] || c.y !== SIT[L[k].p][1]) return; var q = yaw(e).multiply(c.q), a = q.angleTo(nextQ); if (a < best) { best = a; end = q; } }); }
        (function (end, e) { out.unshift({ pts: P, at: function (th) { return yaw(th - e).multiply(end); } }); })(end, e);
        nextQ = out[0].at(P[0][2]);
      }
      // one timeline: straight stretches, turns and tilts
      var seg = [], time = 0;
      out.forEach(function (l, k) {
        if (k) { var a = out[k - 1], p = a.pts[a.pts.length - 1], n = l.pts[0]; seg.push({ t0: time, d: 0.75, p: p, n: n, q0: a.at(p[2]), q1: l.at(n[2]), tilt: true, leg: k }); time += 0.75; }
        for (var i = 1; i < l.pts.length; i++) { var u = l.pts[i - 1], v = l.pts[i], d = Math.max(Math.hypot(v[0] - u[0], v[1] - u[1]) / 1.7, Math.abs(v[2] - u[2]) / 1.9, 0.02); seg.push({ t0: time, d: d, p: u, n: v, l: l, leg: k, k: i }); time += d; }
      });
      var sum = time || 0.01, want = Math.max(1.6, Math.min(5.2, sum));
      return { seg: seg, len: sum, time: want };
    }
    // the same timeline, step by step: a moment to read each one, then its part of the way
    function pace(p, ends) {
      var t = 0, w = 0, lastAt = -1; ends.forEach(function (e, i) { if (e) lastAt = i; });
      return ends.map(function (e, i) {
        var s = e && p.seg.filter(function (q) { return !q.tilt && q.leg === e.leg && q.k === e.k; })[0], tl = e && !s && p.seg.filter(function (q) { return q.tilt && q.leg === e.leg; })[0];
        var to = Math.max(w, i === lastAt ? p.len : s ? s.t0 + s.d * e.f : tl ? tl.t0 + tl.d : w), z = { a: w, b: to, t1: t + 1.1 }; z.t2 = z.t1 + (to - w < 0.02 ? 1.3 : Math.max(1.6, (to - w) * 1.5)); t = z.t2; w = to; return z;
      });
    }
    var m4 = null;
    function pose(g, dims, x, y, q) {                             // stand it on the floor however it is turned
      m4 = m4 || new T.Matrix4(); m4.makeRotationFromQuaternion(q); var e = m4.elements, hy = (Math.abs(e[1]) * dims.w + Math.abs(e[5]) * dims.h + Math.abs(e[9]) * dims.d) / 2;
      g.position.set(x, hy + g.userData.up, -y); g.quaternion.copy(q);
    }
    function holder(it, part, dims) { var g = new T.Group(), b = o.piece(Object.assign({}, it, part ? dims : {}), part); b.position.y = -(part ? dims.h : it.h) / 2; g.add(b); g.userData.up = 0; return g; }
    function tint(g, c, a) { g.traverse(function (m) { if (!m.isMesh) return; if (!m.userData.m) { m.userData.m = m.material; m.material = m.material.clone(); } if (m.material.emissive) { m.material.emissive.set(c || 0); m.material.emissiveIntensity = a || 0; } if (!a) { m.material = m.userData.m; m.userData.m = null; } }); }
    function fade(g, a) { g.traverse(function (m) { if (!m.isMesh) return; if (!m.userData.m) { m.userData.m = m.material; m.material = m.material.clone(); } m.material.transparent = a < 1; m.material.opacity = a; }); }
    function outline(x, y, u, v, th, c, op, yy) {
      var P = root.ZMCMove.boxAt(x, y, u, v, th), g = new T.BufferGeometry().setFromPoints(P.map(function (p) { return new T.Vector3(p[0], yy || 0.012, -p[1]); }));
      return new T.LineLoop(g, new T.LineBasicMaterial({ color: c, transparent: true, opacity: op }));
    }
    function doorFrame(d, H, c) {                                 // the opening it does not pass, at its real height
      var g = new T.Group(), m = new T.MeshBasicMaterial({ color: c }), r = 0.02, b = function (al, z, la, lz) { var q = new T.Mesh(new T.BoxGeometry(d.h ? la : r * 2, lz, d.h ? r * 2 : la), m); q.position.set(d.h ? al : d.m, z, d.h ? -d.m : -al); g.add(q); };
      b(d.a, H / 2, r * 2, H); b(d.b, H / 2, r * 2, H); b((d.a + d.b) / 2, H, d.b - d.a + r * 2, r * 2); return g;
    }
    function settle(row) {                                        // in its place, whole
      drop(row.id); if (!row.spot) return;
      if (row.status === 'no') { var gh = outline(row.spot.x, row.spot.y, row.it.w, row.it.d, row.spot.a * Math.PI / 180, RED, 0.9); gh.userData.id = row.id; things.add(gh); shown[row.id] = gh; o.changed(); return; }
      var g = holder(row.it, '', row.it); g.userData.up = 0; pose(g, row.it, row.spot.x, row.spot.y, yaw(row.spot.a * Math.PI / 180)); things.add(g); shown[row.id] = g; g.userData.id = row.id; o.changed();
    }
    function drop(id) { if (shown[id]) { things.remove(shown[id]); delete shown[id]; } o.changed(); }
    function clearAct() { if (act) { things.remove(act.g); marks.clear(); o.leaves(true); var a = act; act = null; a.done(false); o.changed(); } }
    // guide: { ends: where each step of the way in ends, on: called when one starts }. Without it, one smooth run
    function carry(row, height, guide) {                          // resolves true at the end, false if it was cut short
      clearAct(); drop(row.id); marks.clear();
      if (!row.legs || !row.legs.length) { settle(row); return Promise.resolve(true); }
      return new Promise(function (res) {
        var dims = row.dims, g = holder(row.it, row.part, dims), p = plan(row); g.userData.up = 0.03; tint(g, INK, 0.16); things.add(g); o.leaves(row.fix !== 'door');
        act = { row: row, g: g, plan: p, dims: dims, t: 0, trail: 0, done: res, stuck: row.status === 'no', H: height || 2.1, phase: 'go', guide: guide && guide.ends.length ? guide : null, now: -1 }; if (act.guide) act.pace = pace(p, guide.ends); step(0); o.wake();
      });
    }
    function step(dt) {
      var A = act; if (!A) return; A.t += dt; o.changed();
      if (A.phase === 'go') {
        var f, w; if (A.guide) { var G = A.pace, n = 0; while (n < G.length - 1 && A.t >= G[n].t2) n++; var z0 = G[n]; w = z0.a + (z0.b - z0.a) * ease(Math.min(1, Math.max(0, (A.t - z0.t1) / (z0.t2 - z0.t1)))); f = A.t >= G[G.length - 1].t2 ? 1 : 0; if (n !== A.now) { A.now = n; A.guide.on(n); } }
          else { f = Math.min(1, A.t / A.plan.time); w = (ease(f) * 0.35 + f * 0.65) * A.plan.len; }
          var S2 = A.plan.seg, i = 0; while (i < S2.length - 1 && w >= S2[i + 1].t0) i++;
        var q = S2[i]; if (q) {
          var k = Math.min(1, Math.max(0, (w - q.t0) / q.d)), x = q.p[0] + (q.n[0] - q.p[0]) * k, y = q.p[1] + (q.n[1] - q.p[1]) * k, th = q.p[2] + (q.n[2] - q.p[2]) * k, Q = q.tilt ? q.q0.clone().slerp(q.q1, ease(k)) : q.l.at(th);
          pose(A.g, A.dims, x, y, Q); A.x = x; A.y = y; A.Q = Q;
          if (!q.tilt && (w - A.trail > 0.32 || !A.trail)) { A.trail = w || 0.001; var L = A.row.legs, li = A.plan.seg.slice(0, i + 1).filter(function (z) { return z.tilt; }).length; marks.add(outline(x, y, L[li].u, L[li].v, th, 0x2b7cc4, 0.6)); }
        }
        if (f >= 1) {
          A.t = 0;
          if (A.stuck) { A.phase = 'stuck'; tint(A.g, RED, 0.45); var y0 = A.row.why; if (y0 && y0.door) marks.add(doorFrame(y0.door, A.H, RED)); }
          else { A.phase = 'set'; A.g.userData.up = 0; }
        }
      } else if (A.phase === 'stuck') {
        var z = A.t < 0.9 ? Math.sin(A.t * 24) * 0.035 * (1 - A.t / 0.9) : 0; pose(A.g, A.dims, A.x + z, A.y + z * 0.4, A.Q); if (A.t > 2.6) fade(A.g, Math.max(0, 1 - (A.t - 2.6) / 0.5)); if (A.t > 3.1) end();
      } else { marks.children.forEach(function (m) { m.material.opacity = 0.6 * Math.max(0, 1 - A.t / 0.45); }); if (A.t > 0.45) end(); }
      function end() { things.remove(A.g); marks.clear(); o.leaves(true); act = null; settle(A.row); A.done(true); }
    }
    return { carry: carry, settle: settle, drop: drop, stop: clearAct, step: step, act: function () { return act; }, reset: function () { things.clear(); marks.clear(); shown = {}; act = null; } };
  }

  function create(el, o) {
    o = o || {};
    return lib().then(function (Orbit) {
      var rd = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }), phone = /iP(hone|ad)|Android/i.test(navigator.userAgent);
      rd.setPixelRatio(Math.min(phone ? 1.75 : 2, root.devicePixelRatio || 1)); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFSoftShadowMap; rd.outputColorSpace = T.SRGBColorSpace; rd.toneMapping = T.ACESFilmicToneMapping; rd.toneMappingExposure = 1.02;
      rd.domElement.className = 'mv-gl'; el.appendChild(rd.domElement);
      var scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.5, 120), ctl = new Orbit(cam, rd.domElement), S = shop();
      ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.maxPolarAngle = 1.35; ctl.enablePan = false; ctl.enableZoom = true; ctl.zoomSpeed = 0.6;
      rd.domElement.style.touchAction = 'pan-y';                    // a phone still scrolls past the picture
      scene.add(new T.HemisphereLight(0xffffff, 0x8d877d, 1.55)); var sun = new T.DirectionalLight(0xfff3e2, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
      var house = null, kit = null, things = new T.Group(), marks = new T.Group(), leaves = new T.Group(), box = null, view = '3d', raf = 0, last = 0, dirty = true, userCam = false; scene.add(things, marks);
      var mv = mover({ things: things, marks: marks, piece: S.piece, changed: function () { dirty = true; }, wake: function () { wake(); }, leaves: function (v) { leaves.visible = v; } });

      function home(sc, info) {
        if (house) { scene.remove(house); house.traverse(function (m) { if (m.geometry) m.geometry.dispose(); }); }
        mv.reset(); leaves = new T.Group(); house = new T.Group();
        var P = S.mat(0xf3f1ec, { roughness: 0.95 }), CAP = S.mat(0x4a4e54, { roughness: 1 }), GL = new T.MeshStandardMaterial({ color: 0xb9d8ea, transparent: true, opacity: 0.45, roughness: 0.1 });
        var bx = function (a, b, c, d, y0, y1, m) { var g = new T.Mesh(new T.BoxGeometry(c - a, y1 - y0, d - b), m); g.position.set((a + c) / 2, (y0 + y1) / 2, -(b + d) / 2); g.castShadow = m !== GL && m !== CAP; g.receiveShadow = true; house.add(g); return g; };
        var wall = function (a, b, c, d) { if (c - a < 0.005 || d - b < 0.005) return; bx(a, b, c, d, 0, CUT, P); bx(a, b, c, d, CUT, CUT + 0.012, CAP); };
        sc.walls.forEach(function (w) { wall(w[0], w[1], w[2], w[3]); });
        sc.ops.forEach(function (q) {
          var b = q.b, h = q.o === 'h', w = h ? b[2] - b[0] : b[3] - b[1], m = h ? (b[1] + b[3]) / 2 : (b[0] + b[2]) / 2;
          if (q.k === 'gap') return wall(b[0], b[1], b[2], b[3]);
          var pane = function (y0) { h ? bx(b[0], m - 0.015, b[2], m + 0.015, y0, CUT, GL) : bx(m - 0.015, b[1], m + 0.015, b[3], y0, CUT, GL); };
          if (q.k !== 'door') { bx(b[0], b[1], b[2], b[3], 0, sc.sill || 0.9, P); return pane(sc.sill || 0.9); }
          bx(b[0], b[1], b[2], b[3], -0.02, 0.004, S.mat(0xcfcac0));
          if (/sliding/.test(q.s || '')) return pane(0.01);
          if (q.s === 'opening') return;
          var hg = q.hg || 0, sd = q.sd || (q.e ? (info && info.hall ? -info.hall.side : 1) : 1), t = h ? b[3] - b[1] : b[2] - b[0], f = m + sd * t / 2, at = h ? (hg ? b[2] - 0.035 : b[0] + 0.035) : (hg ? b[3] - 0.035 : b[1] + 0.035);
          var L = new T.Mesh(new T.BoxGeometry(h ? 0.04 : w - 0.04, CUT - 0.02, h ? w - 0.04 : 0.04), S.mat(q.e ? 0x6f8fa8 : 0xd9c3a3)); L.position.set(h ? at : f + sd * w / 2, CUT / 2, h ? -(f + sd * w / 2) : -at); L.castShadow = L.receiveShadow = true; leaves.add(L);
        });
        var FL = { bed: 0xd8bf9c, bath: 0xc3cfd2, living: 0xe3ddd2, kitchen: 0xe3ddd2, balcony: 0xa9a294 };
        sc.rooms.forEach(function (r) {
          if (!r.poly) return; var g = new T.ShapeGeometry(new T.Shape(r.poly.map(function (p) { return new T.Vector2(p[0], p[1]); }))); g.rotateX(-Math.PI / 2);
          var m = new T.Mesh(g, S.mat(r.ext ? FL.balcony : FL[r.type] || (/wood/.test(r.floor) ? FL.bed : FL.living), { roughness: 0.9 })); m.position.y = r.ext ? -0.03 : 0; m.receiveShadow = true; house.add(m);
          if (r.type === 'bed' || r.floor === 'wood') {             // floor boards
            var xs = r.poly.map(function (p) { return p[0]; }), ys = r.poly.map(function (p) { return p[1]; }), x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), V = [];
            if (r.poly.length === 4) { for (var y = y0 + 0.18; y < y1; y += 0.18) V.push(x0, 0.003, -y, x1, 0.003, -y); var lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(V, 3)); house.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x8a6b45, transparent: true, opacity: 0.22 }))); }
          }
        });
        bx(-0.12, -0.12, sc.W + 0.12, sc.H + 0.12, -0.14, -0.035, S.mat(0xb9b5ac));
        kit = new T.Group(); house.add(kit); fixtures(sc.furn);
        box = [-0.1, -0.1, sc.W + 0.1, sc.H + 0.1];
        if (info && info.hall) {
          var q = info.hall.poly, a = Math.min.apply(0, q.map(function (p) { return p[0]; })), c = Math.max.apply(0, q.map(function (p) { return p[0]; })), b = Math.min.apply(0, q.map(function (p) { return p[1]; })), d = Math.max.apply(0, q.map(function (p) { return p[1]; }));
          bx(a, b, c, d, -0.14, -0.005, S.mat(0x8f9399));
          if (info.hall.known) { var far = info.hall.face + info.hall.side * info.hall.depth, t2 = info.hall.side * 0.08; info.entry.h ? bx(a, Math.min(far, far + t2), c, Math.max(far, far + t2), -0.14, 0.3, S.mat(0xa9adb2)) : bx(Math.min(far, far + t2), b, Math.max(far, far + t2), d, -0.14, 0.3, S.mat(0xa9adb2)); }
          box = [Math.min(box[0], a), Math.min(box[1], b), Math.max(box[2], c), Math.max(box[3], d)];
        }
        house.add(leaves); scene.add(house);
        var cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, R = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2; sun.position.set(cx - 5, 11, -cy + 6); sun.target.position.set(cx, 0, -cy);
        var sh = sun.shadow.camera; sh.left = sh.bottom = -R - 0.5; sh.right = sh.top = R + 0.5; sh.near = 1; sh.far = 30; sh.updateProjectionMatrix(); fit();
      }
      function fixtures(L) { kit.traverse(function (m) { if (m.geometry) m.geometry.dispose(); }); kit.clear(); (L || []).forEach(function (f) { if (/^(counter|toilet|lavatory|bathtub|shower|cooktop|sink)$/.test(f.k)) kit.add(S.fixture(f)); }); dirty = true; }
      function fit() {                                              // the whole home in the frame, whatever its shape
        if (!box) return; var top = view === 'top', cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, tall = cam.aspect < 1.05;
        var el2 = top ? 1.5705 : tall ? 1.1 : 0.98, az = top ? 0 : 0.1, dir = new T.Vector3(Math.sin(az) * Math.cos(el2), Math.sin(el2), Math.cos(az) * Math.cos(el2)), C = new T.Vector3(cx, 0.35, -cy);
        var P = []; [box[0], box[2]].forEach(function (x) { [box[1], box[3]].forEach(function (y) { [0, 1.3].forEach(function (z) { P.push(new T.Vector3(x, z, -y)); }); }); });
        var lo = 3, hi = 90; for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; cam.position.copy(C).addScaledVector(dir, m); cam.lookAt(C); cam.updateMatrixWorld(); var ok = P.every(function (p) { var q = p.clone().project(cam); return Math.abs(q.x) < 0.95 && q.y < 0.86 && q.y > -0.8; }); ok ? hi = m : lo = m; }
        cam.position.copy(C).addScaledVector(dir, hi); ctl.target.copy(C); ctl.minDistance = hi * 0.4; ctl.maxDistance = hi * 1.6; ctl.update(); userCam = false; dirty = true;
      }

      // ---------- loop: only while something moves ----------
      function size() { var r = el.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return false; rd.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); dirty = true; if (!userCam) fit(); return true; }
      function draw() { rd.render(scene, cam); dirty = false; if (o.onFrame) o.onFrame(tag()); }
      function tag() { var act = mv.act(); if (!act) return null; var v = act.g.position.clone(); v.y = v.y * 2 + 0.12; v.project(cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, row: act.row, stuck: act.phase === 'stuck' }; }
      var still = 0, paused = false, live = true;
      function loop(now) { raf = 0; if (!live) return; var dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; if (mv.act() && !paused) mv.step(dt); var turned = ctl.update(); if (dirty || turned) { draw(); still = 0; } else still++; if ((mv.act() && !paused) || still < 20) raf = requestAnimationFrame(loop); }
      function wake() { still = 0; if (!raf && live && !o.manual) { last = performance.now(); raf = requestAnimationFrame(loop); } }
      ctl.addEventListener('start', function () { userCam = true; wake(); }); ctl.addEventListener('change', wake);
      rd.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (o.onLost) o.onLost(); });
      var ro = new ResizeObserver(function () { if (size()) wake(); }); ro.observe(el); size();
      return { home: function (a, b) { mv.stop(); home(a, b); wake(); }, fixtures: function (L) { fixtures(L); wake(); }, carry: mv.carry, settle: function (r) { mv.settle(r); wake(); }, drop: function (id) { mv.drop(id); wake(); }, stop: function () { mv.stop(); wake(); },
        view: function (v) { view = v; fit(); wake(); }, pause: function (p) { paused = p; wake(); }, live: function (v) { live = v; if (v) wake(); }, step: function (dt) { mv.step(dt); draw(); }, draw: draw, canvas: rd.domElement,
        dispose: function () { live = false; ro.disconnect(); ctl.dispose(); rd.dispose(); rd.domElement.remove(); } };
    });
  }
  root.ZMCMoveView = { create: create, mover: mover, lib: lib };
})(window);
