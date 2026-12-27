/* New CAD · the move, inside the 3D view: the pieces come in through the front door of the full 3D model, along the way
   movein.js found, and the assistant's steps are read out as they happen (movein-ask.js). The walls come down to 1.15 m
   while something moves, so the way in can be seen. window.ZMCMove3D = { play(id, o), all(o), leave(), pause(), onState } */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, box = $('v3'), UI = window.ZMCMoveUI; if (!box || !UI) return;
  var S = UI.state, CUT = 1.15, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, now = null, tok = 0, API = null;
  var FIXED = /^(counter|toilet|lavatory|bathtub|shower|sink|cooktop)$/, WALLS = /^(wall|lintel|sill|glass|frame)$/;
  var cap = document.createElement('p'), tag = document.createElement('div'); cap.className = 'mv-cap'; cap.hidden = true; cap.setAttribute('aria-live', 'polite'); tag.className = 'mv-tag'; tag.hidden = true; box.append(cap, tag);
  function caption(t, c) { cap.className = 'mv-cap ' + (c || ''); cap.textContent = t || ''; cap.hidden = !t; }
  function Say() { return window.ZMCMoveSay; }
  function busy() { return $('v3vid').classList.contains('rec') || $('v3pano').classList.contains('on'); }   // a video or the 360° photos are being made

  // ---------- pieces ----------
  function piece(q, it, part) {                                     // the 3D view's own furniture, at the size of this piece
    var T = q.T, g = new T.Group(), b, w = it.w, d = it.d, h = it.h;
    var slab = function (c, r) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: c, roughness: r })); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; g.add(m); return g; };
    if (part === 'mattress') return slab(0xf4f1ea, 0.95); if (part === 'top') return slab(0xa9774b, 0.7);
    b = q.piece({ k: it.kind === 'other' ? 'box' : it.kind, x: 0, y: 0, a: 0, w: w, d: d, h: h }); b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); g.add(b);
    if (!/^(bed|tv_unit)$/.test(it.kind)) { var top = new T.Box3().setFromObject(b).max.y; if (top > 0.05) b.scale.y *= h / top; }   // a headboard and a television stand above the size given
    return g;
  }

  // ---------- into the 3D view, and out of it ----------
  function stage(n) {                                               // the 3D view may still be on its way
    var q = !box.hidden && window.ZMC3D && window.ZMC3D.stage && window.ZMC3D.stage(); if (q) return Promise.resolve(q);
    return (n || 0) > 60 || box.hidden ? Promise.reject(new Error('the 3D view is not open')) : new Promise(function (r) { setTimeout(r, 200); }).then(function () { return stage((n || 0) + 1); });
  }
  function enter() {
    if (busy()) return Promise.reject(new Error('busy'));
    return Promise.all([stage(), window.ZMCMoveView.lib()]).then(function (a) {
      var q = a[0], sc = S.scene || S.sample, T = q.T; if (now && now.q.scene !== q.scene) now = null;   // the view was opened again
      window.ZMC3D.house(); box.querySelectorAll('.v3t button').forEach(function (b) { b.classList.remove('on'); });
      if (!now) {
        now = { q: q, g: new T.Group(), things: new T.Group(), marks: new T.Group(), kit: new T.Group(), cut: 0, walls: [], last: 0, res: null }; now.g.name = 'move-in'; now.g.add(now.kit, now.things, now.marks); q.apt.add(now.g);
        now.mv = window.ZMCMoveView.mover({ things: now.things, marks: now.marks, piece: function (it, part) { return piece(q, it, part); }, changed: function () {}, wake: function () {}, leaves: function () {} });
        q.apt.traverse(function (m) { if (!m.isMesh || !WALLS.test(m.name)) return; m.geometry.computeBoundingBox(); var b = m.geometry.boundingBox; now.walls.push({ m: m, y: m.position.y, s: m.scale.y, lo: m.position.y + b.min.y * m.scale.y, hi: m.position.y + b.max.y * m.scale.y, min: b.min.y }); });
        var me = now; q.ctl.addEventListener('start', function () { me.free = true; });
      }
      now.on = true; now.free = false; now.g.visible = true; now.q.hook(frame); hide('furniture', true); hide('labels', true); box.classList.add('moving');
      if (now.res !== S.res) {                                      // another list of things: the kitchen and the hall may have changed too
        now.mv.stop(); now.mv.reset(); now.kit.clear(); now.res = S.res;
        (S.kit || sc.furn || []).forEach(function (f) { if (FIXED.test(f.k)) now.kit.add(q.piece(f)); });
        var H = new window.ZMCMove.Home(sc, UI.build().hall), b = [0, 0, sc.W, sc.H];
        if (H.land && H.land.poly) {
          var X = H.land.poly.map(function (p) { return p[0]; }), Y = H.land.poly.map(function (p) { return p[1]; }), x0 = Math.min.apply(0, X), x1 = Math.max.apply(0, X), y0 = Math.min.apply(0, Y), y1 = Math.max.apply(0, Y);
          var fl = new T.Mesh(new T.BoxGeometry(x1 - x0, 0.1, y1 - y0), new T.MeshStandardMaterial({ color: 0x8f9399, roughness: 0.95 })); fl.position.set((x0 + x1) / 2, -0.055, -(y0 + y1) / 2); fl.receiveShadow = true; now.kit.add(fl);
          b = [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)];
        }
        now.box = b;
      }
      look(); return now;
    });
  }
  function hide(n, v) { var o = now.q.apt.getObjectByName(n); if (o) o.visible = !v; }
  function leave() {                                                // walls up again; the person's own things stay where they went
    tok++; if (!now || !now.on) return; now.on = false; now.mv.stop(); now.marks.clear(); caption(''); tag.hidden = true; box.classList.remove('moving'); now.q.hook(null); state('');
    now.cut = 0; walls(0); hide('labels', false); if (S.mineIn && S.res && now.res === S.res) S.order.forEach(function (i) { now.mv.settle(S.rows[i]); }); else { now.g.visible = false; hide('furniture', false); }
  }

  // ---------- every frame ----------
  function walls(c) {
    now.walls.forEach(function (w) { var hi = w.hi + (Math.min(w.hi, CUT) - w.hi) * c, k = (hi - w.lo) / (w.hi - w.lo); w.m.visible = k > 0.01; if (k > 0.01) { w.m.scale.y = w.s * k; w.m.position.y = w.lo - w.min * w.s * k; } });
  }
  function look() {                                                 // where the camera stands to see the home and the hall, whatever the shape of the window
    var T = now.q.T, cam = now.q.cam, b = now.box, el = cam.aspect < 1 ? 1.12 : 0.95, az = 0.12, was = cam.position.clone(), rot = cam.quaternion.clone(), lo = 3, hi = 80, P = [];
    now.dir = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); now.mid = new T.Vector3((b[0] + b[2]) / 2, 0.3, -(b[1] + b[3]) / 2);
    [b[0], b[2]].forEach(function (x) { [b[1], b[3]].forEach(function (y) { P.push(new T.Vector3(x, 0, -y), new T.Vector3(x, CUT, -y)); }); });
    for (var i = 0; i < 20; i++) { var m = (lo + hi) / 2; cam.position.copy(now.mid).addScaledVector(now.dir, m); cam.lookAt(now.mid); cam.updateMatrixWorld(); P.every(function (p) { var q = p.clone().project(cam); return Math.abs(q.x) < 0.95 && q.y < 0.84 && q.y > -0.78; }) ? hi = m : lo = m; }
    now.far = hi; cam.position.copy(was); cam.quaternion.copy(rot); cam.updateMatrixWorld();
  }
  function frame(t) {
    if (!now || !now.on) return; var dt = Math.min(0.05, (t - now.last) / 1000 || 0), q = now.q, A; now.last = t;
    if (now.cut < 1) { now.cut = calm ? 1 : Math.min(1, now.cut + dt * 1.6); walls(now.cut * now.cut * (3 - 2 * now.cut)); }
    if (!now.paused) now.mv.step(dt); A = now.mv.act();
    if (!now.free) {                                                // follow the piece from above, until the person takes the camera
      var c = now.mid.clone(), d = now.far, k = calm ? 1 : 1 - Math.exp(-dt * 2.4); if (A && !calm) { c.lerp(A.g.position, 0.6); c.y = 0.3; d *= 0.74; }
      q.ctl.target.lerp(c, k); q.cam.position.lerp(c.addScaledVector(now.dir, d), k);
    }
    tag.hidden = !A; if (!A) return;
    var v = A.g.position.clone(); v.y = v.y * 2 + 0.15; q.cam.updateMatrixWorld(); v.project(q.cam); tag.style.left = ((v.x + 1) * 50) + '%'; tag.style.top = ((1 - v.y) * 50) + '%';
    if (A.phase === 'stuck' && now.told !== A) { now.told = A; tag.className = 'mv-tag no'; if (now.stuck) now.stuck(); }
  }

  // ---------- what plays ----------
  function name(r, L) { return Say().cap(Say().nm(r.it, L, false)); }
  function state(s) { now && (now.paused = s === 'paused'); if (API.onState) API.onState(s); }
  function carry(r, o, guide) {
    now.told = null; now.free = false; now.stuck = function () { caption(name(r, o.lang) + ': ' + Say().why(r, o.lang, S.unit), 'no'); }; tag.className = 'mv-tag'; tag.textContent = name(r, o.lang);
    caption(name(r, o.lang) + ', ' + Say().to(r, o.lang) + '…'); state('playing');
    return now.mv.carry(r, S.res.height || 2.1, guide);
  }
  // one piece, among what went in before it. o: { lang, steps: read each step out, on(i): which one is on }
  function play(id, o) {
    var my = ++tok, r = S.rows[id]; if (!r || !S.res) return Promise.resolve(false);
    return enter().then(function () {
      if (my !== tok) return false; var guide = null, Y = Say();
      S.order.forEach(function (i) { if (i !== id && S.rows[i].n < r.n) now.mv.settle(S.rows[i]); else if (i !== id) now.mv.drop(i); });
      if (o.steps && r.status !== 'no') { var L = Y.steps(window.ZMCMove, new window.ZMCMove.Home(S.scene || S.sample, UI.build().hall), r, o.lang, S.unit); guide = { ends: L.at, on: function (i) { caption((i + 1) + ' / ' + L.length + ' · ' + L[i]); if (o.on) o.on(i); } }; }
      return carry(r, o, guide).then(function (ok) {
        if (o.on) o.on(-1); if (!ok || my !== tok) return false; S.order.forEach(function (i) { if (S.rows[i].n > r.n) now.mv.settle(S.rows[i]); });
        caption(name(r, o.lang) + ': ' + Y.verdict(r, o.lang, S.unit), r.status); state(''); return true;
      });
    });
  }
  // the whole move, in order
  function all(o) {
    var my = ++tok; if (!S.res) return Promise.resolve(false);
    return enter().then(function () {
      if (my !== tok) return false; now.mv.stop(); S.order.forEach(function (i) { now.mv.drop(i); });
      return S.order.map(function (i) { return S.rows[i]; }).sort(function (a, b) { return a.n - b.n; }).reduce(function (p, r) { return p.then(function (go) { return go && my === tok ? carry(r, o).then(function (ok) { return ok && my === tok; }) : false; }); }, Promise.resolve(true)).then(function (ok) {
        if (!ok) return false; var no = S.order.filter(function (i) { return S.rows[i].status === 'no'; }).length; caption(o.done || '', no ? 'no' : 'ok'); state(''); return true;
      });
    });
  }
  // any other way of looking (walk-through, dollhouse, a room, photos, video, GLB) puts the walls back first
  box.querySelector('.v3t').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && b.id !== 'v3fit') leave(); }, true);
  new MutationObserver(function () { if (box.hidden && now) { tok++; now = null; caption(''); tag.hidden = true; box.classList.remove('moving'); state(''); } }).observe(box, { attributes: true, attributeFilter: ['hidden'] });
  API = window.ZMCMove3D = { play: play, all: all, leave: leave, pause: function () { if (now && now.mv.act()) state(now.paused ? 'playing' : 'paused'); return !!(now && now.paused); }, playing: function () { return !!(now && now.on && now.mv.act()); }, onState: null };
})();
