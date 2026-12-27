/* New CAD · move-in simulator, the panel. Opens on a sample home with a sample household so anyone sees what it does;
   then the person's own things, on their own plan. movein.js (a worker) decides, movein-view.js shows.
   window.ZMCMoveUI = { ready, check(text, building), home(scene), furn(scene), edit() } */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, box = $('mv'); if (!box) return;
  var KEY = 'zmc:myFurniture', BKEY = 'zmc:building', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SAMPLE = 'Sofa 200 x 90 x 85 living\nFridge 65 x 60 x 185 kitchen\nBed 160 x 200 x 55 bedroom 1\nWardrobe 240 x 60 x 225 bedroom 1\nSingle bed 90 x 190 x 50 bedroom 2\nDesk 140 x 70 x 75 bedroom 2\nDining table 140 x 80 x 75 living\nTV unit 160 x 40 x 50 living\nCoffee table 80 x 80 x 45 living';
  var SAMPLE_B = { hall: 1.5, stairs: 1.2, lift: { dw: 0.8, dh: 2, cw: 1.1, cd: 1.4, ch: 2.2 } };
  var ADD = [['Sofa', 220, 90, 85], ['Bed', 160, 200, 55], ['Fridge', 75, 75, 180], ['Wardrobe', 150, 60, 210], ['Washer', 60, 60, 85], ['Desk', 140, 70, 75], ['Dining table', 160, 90, 75], ['TV unit', 160, 40, 50], ['Bookcase', 90, 30, 200], ['Dresser', 120, 50, 85], ['Armchair', 80, 85, 85], ['Piano', 150, 60, 125]];
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var cap = function (t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }, cm = function (m) { return Math.round(m * 100); };
  var get = function (k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, put = function (k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
  var S = { sample: null, scene: null, own: false, name: '', rows: {}, order: [], res: null, items: [], alt: {}, view: null, playing: false, paused: false, tok: 0, job: 0, unit: get('zmc:len') === 'in' ? 'in' : 'cm', mineIn: false };

  // ---------- what a person reads ----------
  function len(m, down) { var k = S.unit === 'in' ? 2 / 0.0254 : 100, v = m * k; v = down ? Math.floor(v + 1e-6) : Math.round(v); return (S.unit === 'in' ? v / 2 : v) + ' ' + S.unit; }
  var LAID = { sofa: ['upright', 'on its back', 'on its end'], bed: ['flat', 'standing up', 'on its edge'], fridge: ['upright', 'laid on its back', 'laid on its side'], wardrobe: ['upright', 'on its back', 'on its side'], bookcase: ['upright', 'on its back', 'on its side'] };
  function how(r) { if (r.part === 'top') return 'on its edge'; var L = LAID[r.it.kind] || ['as it stands', 'on its back', 'on its end']; return L[r.door ? r.door.pose : 0]; }
  function whyNot(r) {
    var y = r.why || {}, d = y.name;
    if (y.kind === 'size') { var over = len(Math.max(0.01, y.over)); return over + (y.tall ? ' too tall for ' : ' too wide for ') + d + ': ' + len(y.need) + ' against ' + len(y.have, true) + (y.tall ? '.' : ' clear.'); }
    if (y.kind === 'turn') return 'It is narrow enough for ' + d + ', but it cannot make the turn.' + (y.upTo ? ' One up to about ' + len(y.upTo) + ' long would.' : '');
    if (y.kind === 'stand') return 'It gets in lying down, but cannot be stood up under a ' + y.ceil.toFixed(2) + ' m ceiling.';
    if (y.kind === 'space') return 'It gets in, but there is no room to turn it into its place.';
    if (y.kind === 'place') return 'No free place for it' + (r.room ? ' in ' + r.room : '') + '.';
    return 'There is no room for it in the hall outside the front door.';
  }
  function to(r) {                                                  // «Living / dining / kitchen»: say the part the piece goes to
    var P = String(r.room || 'its room').split('/').map(function (x) { return x.trim(); }), want = { fridge: /kitch/i, washer: /kitch|laund/i, dining_table: /dining/i }[r.it.kind];
    return P.length < 2 ? P[0] : (P.filter(function (x) { return want && want.test(x); })[0] || P[0]).toLowerCase();
  }
  function dest(r) { var t = to(r); return /^[a-z]/.test(t) && t !== 'its room' ? 'the ' + t + (t === 'living' || t === 'dining' ? ' room' : '') : t; }
  function up(r) {
    var v = r.via || {}, L = v.lift === false, T = v.stairs === false;
    if (v.ok) return v.by === 'stairs' && L ? 'Too big for the elevator, so by the stairs. ' : v.by === 'lift' ? 'Up in the elevator. ' : '';
    return L && T ? 'Too big for the elevator and for the turn of the stairs. ' : L ? 'Too big for the elevator: measure the stairs. ' : T ? 'It cannot make the turn of the stairs. ' : '';
  }
  function say(r) {
    if (r.status === 'no') return whyNot(r);
    var t = up(r), g = r.door ? Math.max(0, r.door.gap) : null;
    if (r.part === 'mattress') t += 'The frame travels apart. The mattress goes in ' + how(r);
    else if (r.fix === 'legs') t += 'Only with its legs off, the top on its edge';
    else t += 'Goes in ' + how(r);
    if (r.fix === 'door') t += ', with the door leaves off their hinges';
    else if (r.fix !== 'legs' && g != null) t += ', ' + (g < 0.01 ? 'with nothing to spare' : len(g, true) + ' to spare') + ' at ' + r.door.name;
    t += '.'; if (r.fix) t += ' Whole: ' + whyNot(r).replace(/^It /, 'it ');
    if (r.it.kind === 'fridge' && S.res && S.res.drawnInSwing) t += ' The brochure draws it in the swing of the front door; here it stands clear.';
    if (r.cut > 0.02) t += ' It takes ' + len(r.cut) + ' of the counter, to stand in the kitchen.';
    if (r.works === false && r.it.kind === 'fridge') t += ' In place, its door does not open all the way.';
    else if (r.works === false) t += ' In place, it has less than ' + len(r.need) + ' in front to use it.';
    return t;
  }
  var MARK = { ok: ['✓', 'Gets in'], tight: ['!', 'Only just'], fix: ['!', 'Gets in, with a trick'], up: ['!', 'Check the way up'], no: ['✕', 'Does not get in'] };
  function total() {
    var R = S.order.map(function (i) { return S.rows[i]; }).filter(Boolean), no = R.filter(function (r) { return r.status === 'no'; }), upq = R.filter(function (r) { return r.status === 'up'; }), n = R.length;
    var t = no.length ? (n - no.length) + ' of ' + n + ' get in.' : n === 1 ? 'It gets in.' : 'Everything gets in.'; if (upq.length) t += ' Check the way up for ' + upq.map(function (r) { return r.it.name.toLowerCase(); }).join(', ') + '.';
    if (S.res && S.res.shut && S.res.shut.length) t += ' With all of it inside you cannot walk into ' + S.res.shut.join(' or ') + '.';
    return t;
  }

  // ---------- list ----------
  function size(i) { return [i.w, i.d, i.h].map(function (v) { return S.unit === 'in' ? Math.round(v / 0.0254) : cm(v); }).join(' × ') + ' ' + S.unit; }
  function list() {
    var ul = $('mvL'); ul.innerHTML = '';
    var ids = S.order.concat(S.items.map(function (x, i) { return i; }).filter(function (i) { return S.order.indexOf(i) < 0; }));
    ids.forEach(function (id) {
      var it = S.items[id], r = S.rows[id], seen = r && r.shown, li = document.createElement('li'); if (!it) return;
      li.className = 'mv-r ' + (it.err ? 'no' : seen ? r.status : S.now === id ? 'now' : 'wait'); li.setAttribute('data-id', id);
      li.innerHTML = '<button type="button" class="mv-b"' + (r ? '' : ' disabled') + '><i aria-hidden="true">' + (it.err ? '?' : seen ? MARK[r.status][0] : '') + '</i><span><b>' + esc(cap(it.name)) + '</b> <small>' + (it.err ? '' : size(it)) + '</small><em>' + (it.err ? esc(it.err) : seen ? '<span class="mv-sr">' + MARK[r.status][1] + '. </span>' + esc(say(r)) : S.now === id ? 'On its way…' : '') + '</em></span></button>';
      li.firstChild.title = 'Play it again'; li.firstChild.addEventListener('click', function () { if (r) again(id); });
      if (seen && r.status === 'no' && window.ZMCMade && !/^(fridge|washer|piano|bed)$/.test(it.kind)) act(li, 'Make it to measure', function () { made(r); });
      if (seen && r.status !== 'no' && r.more !== false && S.now == null && S.res && !/coffee|chair|night/.test(it.kind)) act(li, 'Try another spot', function () { S.alt[id] = (S.alt[id] || 0) + 1; run(true); }, 'q');
      ul.appendChild(li);
    });
    function act(li, t, f, c) { var b = document.createElement('button'); b.type = 'button'; b.className = 'mv-a ' + (c || ''); b.textContent = t; b.addEventListener('click', f); li.appendChild(b); }
  }
  function caption(t, c) { var p = $('mvC'); p.className = 'mv-cap ' + (c || ''); p.textContent = t || ''; p.hidden = !t; }
  function head() {
    $('mvT').textContent = S.smp ? 'Sample brochure' : S.own ? 'Your plan' : 'Sample home'; $('mvS').textContent = S.mineIn ? 'with your things' : S.own && !S.smp ? 'with a typical household' : 'with a sample household';
    $('mvEdit').textContent = S.mineIn ? 'Edit my things' : 'Check my own things';
  }
  function sum() { var t = S.res ? total() : ''; $('mvSum').textContent = t; $('mvSum').className = 'mv-sum ' + (/^\d/.test(t) ? 'no' : ''); }

  // ---------- compute (worker), then play in order ----------
  var W = null, drop = null;
  function compute(sc, items, opt, onStep) {
    var job = ++S.job;
    return new Promise(function (res, rej) {
      if (drop) drop(null); drop = res; if (W) W.terminate();      // a new question: drop the one before
      try { W = new Worker('/apps/new-cad/movein.js?v=4'); } catch (e) { W = null; }
      var data = { job: job, scene: sc, items: items, opt: opt };
      if (!W) return setTimeout(function () { try { res(window.ZMCMove.simulate(sc, items, Object.assign({ onRow: onStep }, opt))); } catch (e) { rej(e); } }, 30);
      W.onmessage = function (e) { var m = e.data; if (m.job !== S.job) return; if (m.step) onStep(m.step); else if (m.done) res(m.done); else rej(new Error(m.fail)); };
      W.onerror = function (e) { rej(new Error(e.message || 'worker')); }; W.postMessage(data);
    });
  }
  var waiters = [];
  function next() { waiters.splice(0).forEach(function (f) { f(); }); }
  function build() { if (!S.mineIn && (!S.own || S.smp)) return SAMPLE_B; var b = {}; try { b = JSON.parse(get(BKEY) || '{}'); } catch (e) {} return b || {}; }
  function run(quiet) {                                             // quiet: put everything in place, then only list the changes
    var sc = S.scene || S.sample; if (!sc || !window.ZMC3D) return Promise.resolve(null);
    var tok = ++S.tok, text = S.mineIn ? get(KEY) : SAMPLE, b = build();
    S.items = window.ZMC3D.parseItems(text).map(function (i, n) { i.id = n; i.alt = S.alt[n] || 0; return i; }); S.rows = {}; S.order = []; S.res = null; S.kit = null; S.now = null; S.fail = ''; head(); list(); sum();
    $('mvP').hidden = false; caption('Checking every door, turn and ceiling on the way in…');
    var H = null; try { H = new window.ZMCMove.Home(sc, b.hall); } catch (e) {}
    if (H && !H.entry) { caption('No front door was read on this plan, so the way in cannot be checked.', 'no'); if (S.view) S.view.home(sc, null); return Promise.resolve(null); }
    if (S.view) S.view.home(sc, { hall: H.land, entry: { h: H.entry.h } });
    var done = compute(sc, S.items, b, function (x) {
      if (tok !== S.tok) return;
      if (x.furn) { S.kit = x.furn; if (S.view) S.view.fixtures(x.furn); }
      if (x.redo) { x.redo.forEach(function (id) { delete S.rows[id]; S.order = S.order.filter(function (i) { return i !== id; }); if (S.view) S.view.drop(id); }); }
      if (x.row) { S.rows[x.row.id] = x.row; S.order.push(x.row.id); }
      next();
    }).then(function (r) {
      if (tok !== S.tok) return null; S.res = r; r.rows.forEach(function (q) { var o = S.rows[q.id]; if (o) { o.works = q.works; o.need = q.need; } }); S.furn = r.rows.filter(function (q) { return q.spot && q.status !== 'no'; }); next(); return r;
    }).catch(function (e) { if (tok !== S.tok) return null; S.fail = String(e && e.message || e); console.error('move-in:', S.fail); caption('The move could not be checked on this plan.', 'no'); next(); return null; });
    play(tok, quiet || calm || !S.view);
    return (S.last = done);
  }
  function seen(id) { var r = S.rows[id]; if (r) r.shown = true; list(); if (!S.view) flat(); }
  function play(tok, quiet) {
    var done = {}; S.playing = true; btn();
    (function step() {
      if (tok !== S.tok) return;
      var id = S.order.filter(function (i) { return !done[i] && S.rows[i]; })[0];
      if (id == null) {
        if (S.fail) { S.playing = false; btn(); return; }
        if (!S.res) return void waiters.push(step);
        S.now = null; S.playing = false; list(); sum(); btn();
        var bad = S.res.rows.filter(function (r) { return r.status === 'no'; })[0];
        caption(total() + (bad ? ' ' + cap(bad.it.name) + ': ' + whyNot(bad).replace(/^It /, 'it ') : ''), bad ? 'no' : 'ok');
        document.dispatchEvent(new CustomEvent('zmc:movein', { detail: { own: S.own, mine: S.mineIn } })); return;
      }
      done[id] = 1; var r = S.rows[id];
      if (quiet) { if (S.view) S.view.settle(r); seen(id); return void step(); }
      S.now = id; S.told = null; list(); show(id); caption(cap(r.it.name) + ' to ' + dest(r) + '…');
      S.view.carry(r, 2.1).then(function (ok) { if (!ok || tok !== S.tok) return; S.now = null; seen(id); caption(cap(r.it.name) + ': ' + lowerFirst(say(r)), r.status); setTimeout(step, r.status === 'ok' ? 500 : 1500); });
    })();
  }
  function lowerFirst(t) { return /^(It|In|Only|Goes|The|Too|Up|No|There)\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  function show(id) { var li = document.querySelector('#mvL [data-id="' + id + '"]'), L = $('mvL'); if (li && L.scrollHeight > L.clientHeight) L.scrollTo({ top: li.offsetTop - L.offsetTop - 60, behavior: calm ? 'auto' : 'smooth' }); }
  function again(id) {                                              // one piece, once more
    var r = S.rows[id]; if (!r || !S.view) return; var tok = ++S.tok; pause(false); S.now = null; S.told = null;
    S.order.forEach(function (i) { if (i !== id && S.rows[i].n < r.n) S.view.settle(S.rows[i]); else if (i !== id) S.view.drop(i); }); seen(id); caption(cap(r.it.name) + ' to ' + dest(r) + '…');
    S.playing = true; btn();
    S.view.carry(r, 2.1).then(function (ok) { if (tok !== S.tok || !ok) return; caption(cap(r.it.name) + ': ' + lowerFirst(say(r)), r.status); S.order.forEach(function (i) { if (S.rows[i].n > r.n) S.view.settle(S.rows[i]); S.rows[i].shown = true; }); S.playing = false; btn(); list();
      if (!S.res && !S.fail) waiters.push(function f() { S.res ? (S.order.forEach(function (i) { S.rows[i].shown || (S.rows[i].shown = true, S.view.settle(S.rows[i])); }), list(), sum()) : waiters.push(f); }); });
  }
  function replay() {                                               // everything again, without asking the worker
    if (!S.res || !S.view) return run(); var tok = ++S.tok; S.view.stop(); S.order.forEach(function (i) { S.rows[i].shown = false; S.view.drop(i); }); pause(false); $('mvSum').textContent = ''; list(); play(tok, false);
  }
  function pause(p) { S.paused = p; if (S.view) S.view.pause(p); btn(); }
  function btn() { var b = $('mvPlay'); b.textContent = S.playing ? (S.paused ? '▶ Play' : '❚❚ Pause') : '↻ Replay'; b.hidden = !S.view; }

  // ---------- made to measure ----------
  function save(name, text, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  function made(x) {
    var M = window.ZMCMade, it = x.it, r = M.plan(it, { H: S.res && S.res.height || 2.1 }), nm = cap(it.name), base = it.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'piece', th = r.sheets.filter(function (q) { return q.t === 18; }).length, tn = r.sheets.length - th;
    var h = '<p>' + (r.kind === 'sofa' ? r.modules + ' seat module' + (r.modules > 1 ? 's' : '') + ', two arms and ' + (r.modules > 1 ? 'their backs' : 'a back') + ', in 18 mm plywood. Each part goes in flat and is bolted together in the room; foam and covers are bought.'
      : r.modules + ' module' + (r.modules > 1 ? 's' : '') + ' of ' + r.mw + ' mm in 18 mm plywood, carried in as panels and put together in the room with cam locks.' + (r.capped ? ' Depth kept to ' + r.md + ' mm, as deep as a cabinet usually goes.' : ''))
      + (r.passes ? ' The widest panel is ' + Math.max.apply(null, r.parts.map(function (p) { return p.b; })) + ' mm, so every panel goes in on its edge.' : ' Some panels are taller than the door head: carry them in at an angle or have them cut in two.') + '</p>' + M.svg(it, r)
      + '<table><thead><tr><th>Part</th><th class="n">Qty</th><th class="n">mm</th></tr></thead><tbody>' + r.parts.map(function (p) { return '<tr><td>' + p.name + (p.t !== 18 ? ' (' + p.t + ' mm)' : '') + '</td><td class="n">' + p.qty + '</td><td class="n">' + p.a + ' × ' + p.b + '</td></tr>'; }).join('') + '</tbody></table><ul>' + r.hardware.map(function (q) { return '<li>' + q + '</li>'; }).join('') + '</ul>'
      + '<p>' + th + ' sheet' + (th > 1 ? 's' : '') + ' of 18 mm' + (tn ? ' and ' + tn + ' of 6 mm' : '') + ', 2440 × 1220 mm.</p><p class="mv-fine">An indicative design: have a carpenter check it before cutting. Wall-fix anything tall.</p>';
    $('mvMT').textContent = nm + ', to measure'; $('mvMB').innerHTML = h; $('mvCsv').onclick = function () { save(base + '-cut-list.csv', M.csv(it, r), 'text/csv'); }; $('mvDxf').onclick = function () { save(base + '-panels.dxf', M.dxf(r), 'application/dxf'); }; panel('made');
  }

  // ---------- the person's own things ----------
  var K = function () { return S.unit === 'in' ? 0.0254 : 0.01; };
  function panel(p) { ['list', 'edit', 'made', 'ask'].forEach(function (x) { var e = $('mv-' + x); if (e) e.hidden = x !== p; }); }
  function num(v) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; }
  function line(q) {
    var li = document.createElement('li'), rooms = (S.scene || S.sample).rooms.filter(function (r) { return !r.ext && r.poly; });
    li.innerHTML = '<input class="nm" aria-label="Piece" maxlength="30"><button type="button" class="rm" aria-label="Remove">×</button><span class="dm"><input inputmode="decimal" aria-label="Width" placeholder="W"><i>×</i><input inputmode="decimal" aria-label="Depth" placeholder="D"><i>×</i><input inputmode="decimal" aria-label="Height" placeholder="H"></span><select aria-label="Goes to"><option value="">Best room</option></select>';
    var I = li.querySelectorAll('input'), sel = li.querySelector('select'); I[0].value = q.name;
    [q.w, q.d, q.h].forEach(function (v, i) { I[i + 1].value = v ? Math.round(v / K()) : ''; });
    rooms.forEach(function (r) { var o = document.createElement('option'); o.value = r.name; o.textContent = cap(r.name.toLowerCase()); sel.appendChild(o); });
    if (q.room) { var H = new window.ZMCMove.Home(S.scene || S.sample, 0), pr = H.pickRoom(q); if (pr) sel.value = pr.name; }
    li.querySelector('.rm').addEventListener('click', function () { li.remove(); }); $('mvI').appendChild(li); return li;
  }
  function edit() {
    pause(true); $('mvI').innerHTML = ''; var own = window.ZMC3D.parseItems(get(KEY) || SAMPLE).filter(function (i) { return !i.err; }); own.forEach(line);
    var b = {}; try { b = JSON.parse(get(BKEY) || '{}') || {}; } catch (e) {} var L = b.lift || {}, V = { hall: b.hall, stairs: b.stairs, dw: L.dw, dh: L.dh, cw: L.cw, cd: L.cd, ch: L.ch };
    document.querySelectorAll('#mv-edit [data-b]').forEach(function (i) { var v = V[i.getAttribute('data-b')]; i.value = v ? Math.round(v / K()) : ''; }); $('mvBd').open = !!(b.hall || b.stairs || b.lift); $('mvE').textContent = ''; units(); panel('edit');
  }
  function units() { document.querySelectorAll('#mv-edit [data-u]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-u') === S.unit); }); document.querySelectorAll('.mv-u').forEach(function (x) { x.textContent = S.unit; }); }
  function read() {
    var out = [], bad = null;
    $('mvI').querySelectorAll('li').forEach(function (li) { var I = li.querySelectorAll('input'), n = I[0].value.replace(/[\d;\n]+/g, ' ').trim() || 'Piece', v = [1, 2, 3].map(function (i) { return num(I[i].value) * K(); }), sel = li.querySelector('select').value; li.classList.toggle('bad', !v.every(Boolean)); if (!v.every(Boolean)) bad = bad || li; else out.push(n + ' ' + v.map(function (m) { return Math.max(11, Math.round(m * 1000) / 10); }).join(' x ') + ' cm' + (sel ? ' @' + sel : '')); });
    return { text: out.join('\n'), bad: bad, n: out.length };
  }
  function go() {
    var r = read(); if (r.bad) { $('mvE').textContent = 'Fill in the three sizes of each piece.'; r.bad.querySelector('.dm input').focus(); return; } if (!r.n) { $('mvE').textContent = 'Add at least one piece.'; return; }
    var B = {}; document.querySelectorAll('#mv-edit [data-b]').forEach(function (i) { B[i.getAttribute('data-b')] = num(i.value) * K(); });
    var o = {}; if (B.hall) o.hall = B.hall; if (B.stairs) o.stairs = B.stairs; var any = ['dw', 'dh', 'cw', 'cd', 'ch'].filter(function (k) { return B[k]; });
    if (any.length && any.length < 5) { $('mvBd').open = true; $('mvE').textContent = 'The elevator needs its five sizes, or none.'; return; } if (any.length) o.lift = { dw: B.dw, dh: B.dh, cw: B.cw, cd: B.cd, ch: B.ch };
    put(KEY, r.text); put(BKEY, Object.keys(o).length ? JSON.stringify(o) : ''); S.mineIn = true; S.alt = {}; panel('list'); pause(false); run(); box.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }

  // ---------- wiring ----------
  $('mvEdit').addEventListener('click', edit); $('mvGo').addEventListener('click', go);
  $('mvBack').addEventListener('click', function () { panel('list'); pause(false); }); $('mvMBack').addEventListener('click', function () { panel('list'); });
  $('mvReset').addEventListener('click', function () { put(KEY, ''); put(BKEY, ''); S.mineIn = false; S.alt = {}; panel('list'); pause(false); run(); });
  $('mvPlay').addEventListener('click', function () { if (S.playing) pause(!S.paused); else replay(); });
  $('mvTop').addEventListener('click', function () { var on = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', on); if (S.view) S.view.view(on ? 'top' : '3d'); });
  document.querySelectorAll('#mv-edit [data-u]').forEach(function (b) { b.addEventListener('click', function () { var u = b.getAttribute('data-u'); if (u === S.unit) return; var f = (S.unit === 'in' ? 0.0254 : 0.01) / (u === 'in' ? 0.0254 : 0.01); document.querySelectorAll('#mvI .dm input, #mv-edit [data-b]').forEach(function (i) { var v = num(i.value); if (v) i.value = Math.round(v * f); }); S.unit = u; put('zmc:len', u); units(); list(); }); });
  ADD.forEach(function (a) { var b = document.createElement('button'); b.type = 'button'; b.textContent = '+ ' + a[0]; b.addEventListener('click', function () { var li = line({ name: a[0], w: a[1] / 100, d: a[2] / 100, h: a[3] / 100 }); li.scrollIntoView({ block: 'nearest' }); var i = li.querySelector('.dm input'); i.focus(); i.select(); }); $('mvAdd').appendChild(b); });
  function script(src, test) { return window[test] ? Promise.resolve() : new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  function noPicture() { S.view = null; box.classList.add('flat'); btn(); }
  // no 3D on this device: the same result as a plan
  function flat() {
    var sc = S.scene || S.sample, e = $('mvF'); if (!e) { e = document.createElement('div'); e.id = 'mvF'; e.className = 'mv-flat'; $('mvG').appendChild(e); }
    var P = function (p, c) { return '<polygon points="' + p.map(function (q) { return q[0].toFixed(2) + ',' + (sc.H - q[1]).toFixed(2); }).join(' ') + '" ' + c + '/>'; }, R = window.ZMCMove.rect, B = window.ZMCMove.boxAt, a = Math.PI / 180;
    var h = sc.rooms.map(function (r) { return r.poly ? P(r.poly, 'fill="' + (r.ext ? '#8f8a7e' : '#e3ddd2') + '"') : ''; }).join('') + sc.walls.map(function (w) { return P(R(w[0], w[1], w[2], w[3]), 'fill="#5a5f66"'); }).join('') + sc.ops.map(function (o) { return o.k === 'door' ? '' : P(R(o.b[0], o.b[1], o.b[2], o.b[3]), 'fill="#9cc3da"'); }).join('')
      + (S.kit || sc.furn || []).map(function (f) { return /^(counter|toilet|lavatory|bathtub|shower)$/.test(f.k) ? P(B(f.x, f.y, f.w, f.d, (f.a || 0) * a), 'fill="#bdb8ae"') : ''; }).join('');
    S.order.forEach(function (i) { var r = S.rows[i], q = r.spot; if (!q || !r.shown) return; var no = r.status === 'no'; h += P(B(q.x, q.y, r.it.w, r.it.d, q.a * a), no ? 'fill="none" stroke="#d92f27" stroke-width=".04"' : 'fill="#8ea6a0" stroke="#4d625d" stroke-width=".02"') + '<text x="' + q.x.toFixed(2) + '" y="' + (sc.H - q.y + 0.06).toFixed(2) + '" font-size=".2" text-anchor="middle" fill="' + (no ? '#a81f18' : '#17191c') + '">' + esc(cap(r.it.name)) + '</text>'; });
    e.innerHTML = '<svg viewBox="-0.2 -0.2 ' + (sc.W + 0.4) + ' ' + (sc.H + 0.4) + '" role="img" aria-label="Plan with every piece in its place">' + h + '</svg>';
  }
  var started = null;
  function start() {
    return started || (started = Promise.all([fetch('/apps/new-cad/sample-home.json?v=2').then(function (r) { return r.json(); }), script('/app/view3d.js?v10', 'ZMC3D'), script('/apps/new-cad/movein.js?v=4', 'ZMCMove'), script('/apps/new-cad/movein-view.js?v=4', 'ZMCMoveView')]).then(function (a) {
      S.sample = a[0]; S.mineIn = !!get(KEY).trim();
      return window.ZMCMoveView.create($('mvG'), { onLost: function () { noPicture(); caption(S.res ? total() : 'The 3D picture stopped, but the check goes on in the list.'); S.tok++; if (!S.res) run(true); }, onFrame: function (t) { var e = $('mvN'); if (!t) { e.hidden = true; return; } e.hidden = false; if (t.stuck && S.told !== t.row) { S.told = t.row; caption(cap(t.row.it.name) + ': ' + lowerFirst(whyNot(t.row)), 'no'); } e.className = 'mv-tag' + (t.stuck ? ' no' : ''); e.style.left = (t.x * 100) + '%'; e.style.top = (t.y * 100) + '%'; e.textContent = cap(t.row.it.name) + (t.row.part ? ' · ' + t.row.part : ''); } }).then(function (v) { S.view = v; }, noPicture);
    }).then(function () { return true; }));
  }
  // starts when it is on screen, and rests when it is not
  var first = true;
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { var on = e[0].isIntersecting; if (on && first) { first = false; start().then(function () { if (!S.tok) run(); }).catch(function (x) { console.error(x); caption('The simulator could not load. Check the connection and reload the page.', 'no'); }); } if (S.view) S.view.live(on); }, { threshold: 0.15 }).observe(box);
  document.addEventListener('zmc:result', function (e) {
    var s = e.detail && e.detail.summary && e.detail.summary.scene; if (!s) return; S.smp = !!e.detail.sample; home(s);
  });
  document.addEventListener('zmc:reset', function () { if (S.own) { S.scene = null; S.own = false; S.smp = false; S.alt = {}; if (started) started.then(function () { run(true); }); } });
  function home(sc) { S.scene = sc; S.own = true; S.alt = {}; panel('list'); return start().then(function () { return run(); }); }
  window.ZMCMoveUI = {
    home: home, edit: function () { start().then(edit); }, state: S,
    // for the assistant (movein-ask.js): the same buttons, and a new list of things without leaving the conversation
    ready: function () { return start().then(function () { if (!S.tok) run(); return S.last; }); }, panel: panel, build: build, again: again,
    made: function (id) { made(S.rows[id]); }, spot: function (id) { S.alt[id] = (S.alt[id] || 0) + 1; return run(true); },
    set: function (text, b) { if (text != null) { put(KEY, text); S.mineIn = !!text.trim(); S.alt = {}; } if (b) put(BKEY, Object.keys(b).length ? JSON.stringify(b) : ''); pause(false); return run(); },
    // for the 3D view: the person's own pieces, where the simulator put them
    furn: function (sc) { return S.mineIn && S.scene === sc && S.res ? S.furn.map(function (q) { return { k: q.it.kind === 'other' ? 'box' : q.it.kind, x: q.spot.x, y: q.spot.y, a: q.spot.a, w: q.it.w, d: q.it.d, h: q.it.h, mine: true, ok: true }; }).concat((S.kit || sc.furn || []).filter(function (f) { return /^(counter|toilet|lavatory|bathtub|shower|sink|cooktop)$/.test(f.k); })) : null; },
    // for AI agents: the same check, in words
    check: function (text, b) {
      return start().then(function () { if (text) { put(KEY, String(text)); S.mineIn = true; S.alt = {}; } if (b && Object.keys(b).length) put(BKEY, JSON.stringify(b)); panel('list'); return run(); }).then(function (r) {
        if (!r) return 'The move could not be checked on this plan.';
        return (S.own ? 'On the person\'s plan. ' : 'On the sample home (no plan drawn yet). ') + (build().hall ? 'Hall outside the door: ' + len(build().hall) + '. ' : 'The hall outside the door was not checked. ') + total() + '\n' + S.order.map(function (i) { var q = S.rows[i]; return MARK[q.status][1] + ' · ' + cap(q.it.name) + ' (' + size(q.it) + ') to ' + (q.room || '?') + ': ' + say(q); }).concat(S.items.filter(function (i) { return i.err; }).map(function (i) { return 'Not read · ' + i.name + ': ' + i.err; })).join('\n');
      });
    }
  };
  head();
})();
