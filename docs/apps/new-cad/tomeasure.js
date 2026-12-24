/* New CAD · «make it to measure»: a piece that does not get through a door is redrawn as flat-pack modules
   of 18 mm plywood that are carried in as panels and put together in the room, with a cut list, the sheets
   it takes (2440 x 1220 mm) and a DXF of every panel for a saw shop or a CNC. All in this browser. */
(function () {
  'use strict';
  var T = 18, BACK = 6, SHEET = [2440, 1220], KERF = 4;   // mm
  var CASE = { wardrobe: 1000, bookcase: 900, dresser: 900, tv_unit: 1200, desk: 1200, nightstand: 600, other: 1000 };
  var mm = function (m) { return Math.round(m * 1000); };

  // the widest module the piece is cut into (a wardrobe door pair, a bookcase bay), so nothing sags and each one is light
  function split(w, max) { var n = Math.max(1, Math.ceil(w / max - 1e-6)); return { n: n, w: Math.round(w / n) }; }

  function cabinet(it) {
    var W = mm(it.w), D = Math.min(mm(it.d), 650), H = mm(it.h), s = split(W, CASE[it.kind] || CASE.other), wm = s.w, P = [];
    var add = function (name, qty, a, b, t, note) { P.push({ name: name, qty: qty * s.n, a: Math.max(a, b), b: Math.min(a, b), t: t || T, note: note || '' }); };
    add('Side', 2, H, D);
    add('Top and bottom', 2, wm - 2 * T, D);
    add('Back', 1, wm - 2, H - 2, BACK, 'hardboard or 6 mm plywood, in a 6 mm groove');
    var shelves = it.kind === 'bookcase' ? Math.max(1, Math.round(H / 350) - 1) : it.kind === 'wardrobe' ? 1 : it.kind === 'tv_unit' || it.kind === 'desk' ? 0 : Math.max(1, Math.round(H / 300) - 1);
    if (shelves) add('Shelf', shelves, wm - 2 * T - 2, D - BACK - 20, T, 'on shelf pins');
    if (it.kind === 'wardrobe' || it.kind === 'tv_unit') { var dn = wm > 600 ? 2 : 1; add('Door', dn, H - 4, Math.round(wm / dn) - 4, T, 'concealed 35 mm hinges'); }
    if (it.kind === 'desk') add('Top', 1, wm + 2 * T, D + 20);
    var hw = [it.kind === 'wardrobe' ? s.n + ' hanging rail' + (s.n > 1 ? 's' : '') + ', ' + (wm - 2 * T) + ' mm' : null,
      s.n * 8 + ' cam-lock connectors (assembled in the room, no glue)', s.n > 1 ? (s.n - 1) * 4 + ' connector bolts to join the modules' : null,
      it.kind === 'wardrobe' || it.kind === 'tv_unit' ? s.n * (wm > 600 ? 2 : 1) * (H > 1500 ? 3 : 2) + ' concealed hinges' : null,
      shelves ? s.n * shelves * 4 + ' shelf pins' : null, H > 1200 ? s.n * 2 + ' wall brackets (tall pieces must be fixed to the wall)' : null].filter(Boolean);
    return { modules: s.n, mw: wm, md: D, mh: H, parts: P, hardware: hw, kind: 'cabinet', capped: mm(it.d) > D };
  }

  // a sofa: plywood seat boxes on slats, separate arms and back frames, bought foam and covers
  function sofa(it) {
    var W = mm(it.w), D = mm(it.d), H = mm(it.h), s = split(W - 2 * Math.min(200, Math.round(W * 0.09)), 900), wm = s.w, arm = Math.round((W - s.n * wm) / 2), P = [];   // the arms take up the rounding
    var seatH = 420, add = function (name, qty, a, b, t, note) { P.push({ name: name, qty: qty, a: Math.max(a, b), b: Math.min(a, b), t: t || T, note: note || '' }); };
    add('Seat box side', 2 * s.n, D - 150, seatH - 100);
    add('Seat box front and back', 2 * s.n, wm - 2 * T, seatH - 100);
    add('Seat slat', 7 * s.n, wm - 2 * T, 70, T, 'or webbing');
    add('Back frame', s.n, wm, H - seatH + 60, T, 'leans on the seat box, bolted');
    add('Arm', 4, D, H - 120, T, 'two layers glued and screwed');
    var hw = [s.n + ' seat cushion' + (s.n > 1 ? 's' : '') + ' ' + wm + ' x ' + (D - 150) + ' x 120 mm (HR foam, 35 kg/m3)', s.n + ' back cushion' + (s.n > 1 ? 's' : ''),
      'Covers and batting for arms and backs', (s.n + 1) * 4 + ' M8 bolts with T-nuts to join seats, arms and backs', s.n * 4 + ' legs, 100 mm'];
    return { modules: s.n, mw: wm, md: D - 150, mh: seatH, arm: arm, parts: P, hardware: hw, kind: 'sofa' };
  }

  // panels on sheets: largest first, in rows (guillotine cuts a saw shop can make)
  function nest(parts) {
    var list = []; parts.forEach(function (p) { for (var i = 0; i < p.qty; i++) list.push({ name: p.name, a: p.a, b: p.b, t: p.t }); });
    var byT = {}; list.forEach(function (p) { (byT[p.t] = byT[p.t] || []).push(p); });
    var sheets = [];
    Object.keys(byT).sort(function (x, y) { return y - x; }).forEach(function (t) {
      var L = byT[t].sort(function (p, q) { return q.b - p.b || q.a - p.a; }), mine = [];
      L.forEach(function (p) {
        var a = p.a, b = p.b;
        if (a > SHEET[0] || b > SHEET[1]) { p.over = true; }
        var placed = false;
        for (var i = 0; i < mine.length && !placed; i++) {
          var S = mine[i];
          for (var r = 0; r < S.rows.length && !placed; r++) { var R = S.rows[r]; if (b <= R.h && R.x + a <= SHEET[0]) { S.cuts.push({ p: p, x: R.x, y: R.y, w: a, h: b }); R.x += a + KERF; placed = true; } }
          if (!placed && S.y + b <= SHEET[1]) { S.rows.push({ y: S.y, h: b, x: a + KERF }); S.cuts.push({ p: p, x: 0, y: S.y, w: a, h: b }); S.y += b + KERF; placed = true; }
        }
        if (!placed) { var N = { t: +t, rows: [{ y: 0, h: b, x: a + KERF }], cuts: [{ p: p, x: 0, y: 0, w: a, h: b }], y: b + KERF }; mine.push(N); }
      });
      sheets = sheets.concat(mine);
    });
    return sheets;
  }

  function plan(it, limit) {
    var r = it.kind === 'sofa' || it.kind === 'armchair' ? sofa(it) : cabinet(it);
    r.sheets = nest(r.parts);
    var longest = 0; r.parts.forEach(function (p) { longest = Math.max(longest, p.a); });
    r.longest = longest;
    // a panel goes through on its edge: 18 mm through the door, its width under the door head
    r.passes = !limit || r.parts.every(function (p) { return p.b <= mm(limit.H) - 50; });
    return r;
  }

  function csv(it, r) {
    var q = function (s) { return '"' + String(s).replace(/"/g, '""') + '"'; }, o = ['Part,Qty,Length mm,Width mm,Thickness mm,Note'];
    r.parts.forEach(function (p) { o.push([q(p.name), p.qty, p.a, p.b, p.t, q(p.note)].join(',')); });
    o.push(''); o.push(q('Hardware and bought parts')); r.hardware.forEach(function (h) { o.push(q(h)); });
    o.push(''); o.push(q(r.sheets.length + ' sheets of 2440 x 1220 mm (' + r.sheets.filter(function (s) { return s.t === T; }).length + ' of 18 mm, ' + r.sheets.filter(function (s) { return s.t !== T; }).length + ' of 6 mm)'));
    o.push(q('New CAD · zeromouseclicks.com · indicative design, have a carpenter check it before cutting'));
    return o.join('\r\n');
  }

  // DXF R12: one rectangle per panel, sheets side by side, a label on each, in mm
  function dxf(r) {
    var o = ['0', 'SECTION', '2', 'ENTITIES'], line = function (l, x1, y1, x2, y2) { o.push('0', 'LINE', '8', l, '10', x1, '20', y1, '30', 0, '11', x2, '21', y2, '31', 0); };
    var rect = function (l, x, y, w, h) { line(l, x, y, x + w, y); line(l, x + w, y, x + w, y + h); line(l, x + w, y + h, x, y + h); line(l, x, y + h, x, y); };
    var text = function (l, x, y, hgt, s) { o.push('0', 'TEXT', '8', l, '10', x, '20', y, '30', 0, '40', hgt, '1', s.replace(/[^\x20-\x7e]/g, '')); };
    r.sheets.forEach(function (S, i) {
      var ox = i * (SHEET[0] + 200);
      rect('SHEET', ox, 0, SHEET[0], SHEET[1]); text('LABEL', ox, SHEET[1] + 40, 40, 'Sheet ' + (i + 1) + ' - ' + S.t + ' mm');
      S.cuts.forEach(function (c) { rect('CUT', ox + c.x, c.y, c.w, c.h); text('LABEL', ox + c.x + 20, c.y + c.h / 2 - 12, Math.min(28, c.h / 4), c.p.name + ' ' + c.w + 'x' + c.h); });
    });
    o.push('0', 'ENDSEC', '0', 'EOF');
    return o.join('\r\n');
  }

  // the modules from the front, with their sizes, for the panel
  function svg(it, r) {
    var k = 0.12, W = r.kind === 'sofa' ? mm(it.w) : r.modules * r.mw, H = r.kind === 'sofa' ? mm(it.h) : r.mh, pad = 30;
    var o = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (W * k + 2 * pad) + ' ' + (H * k + 2 * pad + 18) + '" font-family="Inter,system-ui,sans-serif" font-size="11" fill="#cfcfd4">';
    var R = function (x, y, w, h, f) { o += '<rect x="' + (pad + x * k) + '" y="' + (pad + (H - y - h) * k) + '" width="' + w * k + '" height="' + h * k + '" fill="' + f + '" stroke="#e8e6e0" stroke-width="1"/>'; };
    if (r.kind === 'sofa') {
      R(0, 0, r.arm, H - 120, '#2f3a4a'); R(W - r.arm, 0, r.arm, H - 120, '#2f3a4a');
      for (var i = 0; i < r.modules; i++) { R(r.arm + i * r.mw, 100, r.mw, r.mh - 100, '#2f81f7'); R(r.arm + i * r.mw, r.mh, r.mw, H - r.mh, '#1f5fb8'); }
    } else for (var j = 0; j < r.modules; j++) {
      R(j * r.mw, 0, r.mw, H, '#2f81f7');
      var doors = r.parts.filter(function (p) { return p.name === 'Door'; }).length ? (r.mw > 600 ? 2 : 1) : 0, sh = r.parts.filter(function (p) { return p.name === 'Shelf'; })[0];
      if (doors) for (var q = 0; q < doors; q++) {   // the doors and their handles
        var dx = j * r.mw + q * r.mw / doors; R(dx + 3, 3, r.mw / doors - 6, H - 6, '#3a8dff');
        var hx = q === 0 && doors === 2 ? dx + r.mw / doors - 40 : dx + 25; R(hx, H * 0.45, 14, 160, '#e8e6e0');
      } else if (sh) for (var z = 1; z <= sh.qty / r.modules; z++) R(j * r.mw + 18, z * H / (sh.qty / r.modules + 1), r.mw - 36, 18, '#1f5fb8');
    }
    o += '<text x="' + (pad + W * k / 2) + '" y="' + (pad + H * k + 18) + '" text-anchor="middle">' + r.modules + ' module' + (r.modules > 1 ? 's' : '') + ' of ' + r.mw + ' mm · ' + W + ' x ' + H + ' mm</text></svg>';
    return o;
  }

  window.ZMCMade = { plan: plan, csv: csv, dxf: dxf, svg: svg, SHEET: SHEET };
})();
