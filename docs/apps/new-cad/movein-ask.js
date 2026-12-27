/* New CAD · move-in assistant: ask in plain words, in English or Spanish, how to get a piece in, whether it fits, what to
   measure. Our own small model (model/brain.onnx, trained from scratch in training/new-cad-move-in, 1.8 MB) says what is
   being asked; the simulator (movein.js) works out the answer; movein-say.js puts it in words. All in this browser: nothing
   typed is sent anywhere. Without the model, key words do the reading. */
(function () {
  'use strict';
  var V = '?v=2', DIR = '/apps/new-cad/', $ = function (id) { return document.getElementById(id); }, list = $('mv-list'); if (!list || !window.ZMCMoveUI) return;
  var UI = window.ZMCMoveUI, V3 = window.ZMCMove3D, v3 = $('v3'), in3d = false, S = UI.state, Y = null, lang = /^es/i.test(navigator.language || '') ? 'es' : 'en', last = null, wait = null, undo = null, busy = false;
  var TX = { es: { ph: '¿Cómo giro mi sofá?', ask: 'Preguntar', h: 'Tu mudanza', back: 'Volver a la lista', think: 'Revisando el recorrido…', sizes: 'Probando tamaños…', mean: '¿Quisiste decir…?', not: 'No era eso', thanks: 'Con gusto. Buena mudanza.', undone: 'Listo, quedó como antes.', err: 'No pude revisarlo en este plano.', hint: 'Pregúntame cómo entra algo y te lo muestro aquí.', all: 'Ver entrar todo', door: 'En este plano no se leyó la puerta de entrada, así que no puedo revisar por dónde entran las cosas.' },
    en: { ph: 'How do I turn my sofa?', ask: 'Ask', h: 'Your move', back: 'Back to the list', think: 'Checking the way in…', sizes: 'Trying sizes…', mean: 'Did you mean…?', not: 'Not that', thanks: 'You are welcome. Have a good move.', undone: 'Done, it is as it was.', err: 'I could not check that on this plan.', hint: 'Ask me how something gets in and I will show you here.', all: 'Move everything in', stop: 'Pause', go: 'Carry on', door: 'No front door was read on this plan, so I cannot check the way in.' } };
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }
  function T(k) { return TX[lang][k]; }

  // ---------- the panel ----------
  var css = el('link'); css.rel = 'stylesheet'; css.href = DIR + 'movein-ask.css' + V; document.head.appendChild(css);
  var form = el('form', 'mva-f'), inp = el('input'), go = el('button', '', '→'), pane = el('div', 'mv-pane'), log = el('div', 'mva-l'), title = el('b'), back = el('button', 'mv-lnk');
  inp.type = 'text'; inp.maxLength = 200; inp.autocomplete = 'off'; inp.enterKeyHint = 'send'; go.type = 'submit'; form.append(inp, go);
  pane.id = 'mv-ask'; pane.hidden = true; back.type = 'button'; back.style.marginTop = '0'; log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite');
  var head = el('div', 'mv-h'); head.append(title, back); pane.append(head, log); $('mvP').appendChild(pane);
  list.insertBefore(form, list.querySelector('.mv-l'));
  // the same conversation goes along to the 3D view, where the answers are played in the model itself
  var side = el('aside', 'v3a'), hi = el('div', 'mva-s'), fit = $('v3fit'); side.id = 'v3a'; if (v3) { side.append(el('b', 'v3a-h'), hi); v3.after(side); }
  function words() { side.lang = lang; if (v3) side.firstChild.textContent = T('h'); inp.placeholder = T('ph'); inp.setAttribute('aria-label', T('ph')); go.setAttribute('aria-label', T('ask')); title.textContent = T('h'); back.textContent = T('back'); pane.lang = lang; }
  words();
  function dock() {
    if (!v3 || !V3 || in3d === !v3.hidden) return; in3d = !v3.hidden; if (in3d) { side.append(log, form); hello(); } else { pane.append(log); if (log.children.length) { pane.append(form); if (!list.hidden) UI.panel('ask'); } else home(); } }
  function home() { list.insertBefore(form, list.querySelector('.mv-l')); }
  function hello() {                                                // before the first question: two pieces of the list to try, and the whole move
    hi.hidden = !!log.children.length; if (hi.hidden) return; hi.textContent = ''; hi.appendChild(el('p', '', T('hint')));
    Promise.all([prep(), UI.ready()]).then(function () {
      if (!S.res || S.res.error || hi.children.length > 1) return; var es = lang === 'es', R = S.order.map(function (i) { return S.rows[i]; }), c = [];
      ['sofa', 'fridge', 'bed', 'wardrobe', 'piano'].map(function (k) { return R.filter(function (r) { return r.status !== 'no' && r.it.kind === k; })[0]; }).filter(Boolean).slice(0, 2).concat(R.filter(function (r) { return r.status === 'no'; }).slice(0, 1)).forEach(function (r) { var n = Y.nm(r.it, lang); c.push(r.status === 'no' ? { t: es ? '¿Por qué no entra ' + n + '?' : 'Why does ' + n + ' not get in?', k: 'mean', intent: 'why_not', q: Y.parse(Y.nm(r.it, lang, false), lang, S.unit) } : { t: es ? '¿Cómo entra ' + n + '?' : 'How does ' + n + ' get in?', k: 'how', id: r.id, kind: r.it.kind }); });
      hi.appendChild(chips(c.concat([{ t: T('all'), k: 'whole' }])));
    }).catch(function (e) { console.warn('Move-in assistant:', e); });
  }
  if (v3) new MutationObserver(dock).observe(v3, { attributes: true, attributeFilter: ['hidden'] });
  if (fit && V3) { fit.addEventListener('click', function () { if (V3.playing()) V3.pause(); else whole(); });
    V3.onState = function (s) { fit.textContent = s === 'playing' ? '❚❚ ' + TX.en.stop : s === 'paused' ? '▶ ' + TX.en.go : '▶ ' + TX.en.all; fit.classList.toggle('on', !!s); }; V3.onState(''); }
  // the whole move in the 3D view, and what came of it
  function whole() { return Promise.all([prep(), UI.ready()]).then(function () { if (!S.res || S.res.error) { hi.hidden = true; return paint(show(''), { text: T(!context().H.entry ? 'door' : 'err') }); } inView(); return V3.all({ lang: lang, done: brief() }); }).catch(function (e) { console.warn('Move-in 3D:', e); }); }
  function brief() { var o = Y.answer('summary', {}, context(), lang); return o.text + (o.list && o.list.length ? ' ' + o.list[0] : ''); }
  function inView() { if (matchMedia('(max-width: 900px)').matches) v3.scrollIntoView({ block: 'start', behavior: 'smooth' }); }   // on a phone the answer is under the picture
  function act3(id, steps, a) {                                     // one piece; its steps light up in the answer as they happen
    var L = a && steps ? a.querySelectorAll('ol li') : []; inView();
    V3.play(id, { lang: lang, steps: steps, on: function (i) { L.forEach(function (li, k) { li.classList.toggle('on', k === i); }); if (i >= 0 && L[i] && a === log.lastElementChild && log.scrollHeight > log.clientHeight + 4) { var t = L[i].offsetTop - log.offsetTop; if (t < log.scrollTop || t + L[i].offsetHeight > log.scrollTop + log.clientHeight) log.scrollTop = t - 30; } } }).catch(function (e) { console.warn('Move-in 3D:', e); });
  }
  function open() { if (in3d) { hi.hidden = true; return; } if (form.parentNode !== pane) pane.appendChild(form); UI.panel('ask'); }
  function close() { home(); UI.panel('list'); }
  back.addEventListener('click', close);
  // the list comes back by other ways too (a new plan, the editor): the question box goes with it
  new MutationObserver(function () { if (!in3d && !list.hidden && form.parentNode !== list) home(); }).observe(list, { attributes: true, attributeFilter: ['hidden'] });
  form.addEventListener('submit', function (e) { e.preventDefault(); var t = inp.value.trim(); if (!t || busy) return; inp.value = ''; if (matchMedia('(pointer: coarse)').matches) inp.blur(); ask(t); });   // on a phone the keyboard would cover the answer
  inp.addEventListener('focus', function () { prep(); model(); }, { once: true });

  // ---------- the model ----------
  function script(src, sri) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; if (sri) { s.integrity = sri; s.crossOrigin = 'anonymous'; } s.onload = ok; s.onerror = function () { no(new Error('could not load ' + src)); }; document.head.appendChild(s); }); }
  var saying = null, brain = null, ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
  function prep() { return saying || (saying = script(DIR + 'movein-say.js' + V).then(function () { Y = window.ZMCMoveSay; }, function (e) { saying = null; throw e; })); }
  function model() {
    return brain || (brain = Promise.all([import('/apps/new-bim-5d/brain.js?v=3'), fetch(DIR + 'model/brain.json' + V).then(function (r) { return r.json(); }), window.ort ? 0 : script(ORT + 'ort.min.js', 'sha384-RPL/K8tc0JVaNWsunkEmCzLeieefvFX2UCRLKLmLVChCI6P+CTKhzqF7VIeCc3Zp')]).then(function (a) {
      window.ort.env.wasm.wasmPaths = ORT; window.ort.env.wasm.numThreads = 1;
      return window.ort.InferenceSession.create(DIR + 'model/brain.onnx' + V, { executionProviders: ['wasm'] }).then(function (s) { return { encode: a[0].encode, m: a[1], s: s }; });
    }).catch(function (e) { console.warn('Move-in assistant: model not available, reading key words:', e); return null; }));
  }
  function read(text) {                                             // → { intent, p, top } or null when it is not there in time
    var late = new Promise(function (r) { setTimeout(r, 6000, null); });
    return Promise.race([model(), late]).then(function (b) {
      if (!b) return null; var m = b.m, ids = BigInt64Array.from(b.encode(text, m.L, m.K, m.B), function (v) { return BigInt(v); });
      return b.s.run({ ids: new window.ort.Tensor('int64', ids, [1, m.L, m.K]) }).then(function (o) { var P = Array.from(o.intent.data), top = P.map(function (p, i) { return [m.intents[i], p]; }).sort(function (a, b) { return b[1] - a[1]; }); return { intent: top[0][0], p: top[0][1], top: top.slice(0, 3) }; });
    }).catch(function (e) { console.warn(e); return null; });
  }

  // ---------- what the answers need ----------
  function context() {
    var sc = S.scene || S.sample, b = UI.build(), M = window.ZMCMove, H = new M.Home(S.res && S.res.furn ? Object.assign({}, sc, { furn: S.res.furn }) : sc, b.hall);
    return { M: M, H: H, rows: S.order.map(function (i) { return S.rows[i]; }).filter(Boolean), res: S.res, own: S.own && !S.smp, mine: S.mineIn, unit: S.unit, build: b };
  }
  function line(n, w, d, h, room) { return n + ' ' + [w, d, h].map(function (m) { return Math.max(11, Math.round(m * 1000) / 10); }).join(' x ') + ' cm' + (room ? ' @' + room : ''); }   // under 11 the list would read metres
  function keep() { undo = { text: S.mineIn ? S.items.filter(function (i) { return !i.err; }).map(function (i) { return line(i.name, i.w, i.d, i.h, i.room); }).join('\n') : '', b: S.mineIn || (S.own && !S.smp) ? UI.build() : {} }; return undo; }
  function putPiece(q) {                                            // the piece with the size just said: in place of the one like it, or added
    var x = context(), old = S.mineIn ? Y.find(x.rows, q) : null, L = keep().text ? undo.text.split('\n') : [], n = Y.cap(lang === 'es' ? (q.T.es === 'biblioteca' ? 'estantería' : q.T.es) : q.T.en);
    var items = S.items.filter(function (i) { return !i.err; }), at = old ? items.findIndex(function (i) { return i.id === old.id; }) : -1, room = q.room || (old && old.it.room) || q.T.room || '', b = S.mineIn ? null : S.own && !S.smp ? null : {};
    var t = line(n, q.size[0], q.size[1], q.size[2], room); if (at >= 0) L[at] = t; else L.push(t);
    return UI.set(L.join('\n'), b);
  }
  var W = null;
  function largest(q) {                                             // tries sizes on the empty home, in a worker of its own
    var x = context(), r = q.kind && S.mineIn ? Y.find(x.rows, q) : null, t = (r ? [r.it.w, r.it.d, r.it.h] : q.T.typ).slice(), n = 0; if (q.said) t = t.map(function (v, i) { return i && q.said[i] || v; });
    var sc = S.scene || S.sample, k = q.T.kind, lo = Math.max(0.2, q.T.typ[0] * 0.4), hi = Math.min(4, q.T.typ[0] * (/^(fridge|washer|bed|chair|armchair)$/.test(k) ? 1.6 : 2)), want = { bed: 'bed', wardrobe: 'bed', desk: 'bed', nightstand: 'bed', dresser: 'bed', fridge: 'kitchen', washer: 'kitchen' }[k] || 'living';
    if (W) W.terminate(); W = new Worker(DIR + 'movein.js?v=4');
    var test = function (w) { return new Promise(function (ok, no) { W.onmessage = function (e) { var m = e.data; if (m.done) ok(m.done.rows[0] && !/^(no|up)$/.test(m.done.rows[0].status)); else if (m.fail) no(new Error(m.fail)); }; W.onerror = no; W.postMessage({ job: ++n, scene: sc, items: [{ name: k, kind: k, w: w, d: t[1], h: t[2], room: q.room || q.T.room || '', want: want }], opt: Object.assign({ quick: true }, x.build) }); }); };
    var cut = function (v) { return Math.round(v * 20) / 20; };
    return test(cut(hi)).then(function (ok) { if (ok) return { w: cut(hi), more: true };
      return (function half(lo, hi, got) { var m = cut((lo + hi) / 2); if (hi - lo < 0.06 || m <= lo + 1e-6 || m >= hi - 1e-6) return got ? { w: got } : test(cut(lo)).then(function (ok) { return { w: ok ? cut(lo) : 0 }; }); return test(m).then(function (ok) { return ok ? half(m, hi, m) : half(lo, m, got); }); })(lo, cut(hi), 0);
    }).then(function (o) { W.terminate(); W = null; return Object.assign(o, { d: t[1], h: t[2], b: x.build }); });
  }
  function largestSay(q, o) {
    var es = lang === 'es', u = S.unit, nm = q.T.es, g = q.T.g === 'f', side = q.T.kind === 'fridge' || q.T.kind === 'washer' || q.T.kind === 'bed' ? (es ? 'ancho' : 'wide') : es ? 'largo' : 'long', dh = es ? Y.len(o.d, lang, u) + ' de fondo y ' + Y.len(o.h, lang, u) + ' de alto' : Y.len(o.d, lang, u) + ' deep and ' + Y.len(o.h, lang, u) + ' tall';
    if (q.T.kind === 'bed') dh = es ? Y.len(o.d, lang, u) + ' de largo' : Y.len(o.d, lang, u) + ' long';
    var t = !o.w ? (es ? 'Con ' + dh + ' no entra ningun' + (g ? 'a' : 'o') + '. Prueba con menos fondo o menos alto.' : 'None gets in at ' + dh + '. Try less depth or height.')
      : (es ? (g ? 'La ' : 'El ') + nm + ' más grande que entra mide ' + (o.more ? 'más de ' : 'unos ') + Y.len(o.w, lang, u) + ' de ' + side + ', con ' + dh + '.' : 'The largest ' + q.T.en + ' that gets in is ' + (o.more ? 'over ' : 'about ') + Y.len(o.w, lang, u) + ' ' + side + ', at ' + dh + '.');
    return { text: t, after: es ? 'Lo probé con la vivienda vacía' + (S.own && !S.smp ? '' : ' de ejemplo') + ', cada 5 cm. Deja un margen y mide tus puertas antes de comprar.' : 'Tried in the empty ' + (S.own && !S.smp ? 'home' : 'sample home') + ', every 5 cm. Leave a margin and measure your doors before you buy.', chips: o.w && !o.more ? [{ t: (es ? 'Revisar uno así' : 'Check one like that'), k: 'try', q: { T: q.T, kind: q.kind, size: [o.w, o.d, o.h], room: q.room } }] : [] };
  }

  // ---------- a question ----------
  function show(q) { open(); if (q) log.appendChild(el('div', 'mva-q', q)); var a = el('div', 'mva-a'); a.appendChild(el('p', 'mva-w', T('think'))); log.appendChild(a); see(a); return a; }
  function see(a) { var q = a.previousElementSibling && a.previousElementSibling.className === 'mva-q' ? a.previousElementSibling : a; if (log.scrollHeight > log.clientHeight + 4 && getComputedStyle(log).overflowY === 'auto') log.scrollTop = q.offsetTop - log.offsetTop - 8; else q.scrollIntoView({ block: a.getBoundingClientRect().bottom > innerHeight ? 'start' : 'nearest' }); }
  function paint(a, o) {
    a.textContent = ''; if (o.text) a.appendChild(el('p', '', o.text)); a.lang = lang;
    [['steps', 'ol'], ['list', 'ul']].forEach(function (k) { if (!o[k[0]] || !o[k[0]].length) return; var l = el(k[1]); o[k[0]].forEach(function (t) { l.appendChild(el('li', '', t)); }); a.appendChild(l); });
    if (o.after) a.appendChild(el('p', 'mva-n', o.after));
    if (o.chips && o.chips.length) a.appendChild(chips(o.chips, a));
    see(a);
  }
  function chips(A, a) { var c = el('div', 'mva-c'); A.forEach(function (x) { var b = el('button', '', x.t); b.type = 'button'; b.addEventListener('click', function () { if (!busy) press(x, a); }); c.appendChild(b); }); return c; }
  function press(x, from) {
    if (in3d) {
      if (x.k === 'play') return act3(x.id, x.steps !== false, from); if (x.k === 'whole') return whole();
      if (x.k === 'spot') { var n = show(x.t); return UI.spot(x.id).then(function () { var r = S.rows[x.id]; paint(n, r ? Y.answer('where', { kind: r.it.kind, T: Y.of(r.it), size: [r.it.w, r.it.d, r.it.h] }, context(), lang) : { text: T('err') }); if (r) act3(x.id); }); }
      if (/^(way|things|made)$/.test(x.k)) { V3.leave(); document.querySelector('.zs-side [data-tab="model"]').click(); }   // these open in the Move-in panel
    }
    var say = { how: 'how_in', max: 'max_size', all: 'summary', meas: 'measure' }[x.k];
    if (say) return ask(x.t, { intent: say, kind: x.kind, id: x.id });
    if (x.k === 'say') return ask(x.say); if (x.k === 'pick') return ask(x.t, { intent: wait && wait.intent || 'how_in', kind: x.kind }); if (x.k === 'mean') return ask(x.t, { intent: x.intent, q: x.q });
    if (x.k === 'not') return paint(show(x.t), { text: T('mean'), chips: options(x.g, '', x.was, x.q).concat([{ t: Y.LABEL.help[lang === 'es' ? 0 : 1], k: 'mean', intent: 'help' }]) });
    if (x.k === 'try') return ask(x.t, { intent: 'fits', q: x.q });
    if (x.k === 'way') { UI.edit(); $('mvBd').open = true; $('mvBd').scrollIntoView({ block: 'nearest' }); return; } if (x.k === 'things') return UI.edit();
    if (x.k === 'made') return UI.made(x.id); if (x.k === 'play') { UI.again(x.id); $('mvG').scrollIntoView({ block: 'nearest' }); return; } if (x.k === 'spot') { UI.spot(x.id); $('mvG').scrollIntoView({ block: 'nearest' }); return; }
    if (x.k === 'undo' && undo) { var u = undo, a = show(x.t); undo = null; UI.set(u.text, u.b); paint(a, { text: T('undone') }); }
  }
  function options(g, rule, not, q) {                               // what it may have been, to pick with one tap
    var K = (rule ? [rule] : []).concat(g.top.map(function (t) { return t[0]; })).filter(function (k, i, A) { return Y.LABEL[k] && k !== not && A.indexOf(k) === i; });
    return K.slice(0, 3).map(function (k) { return { t: Y.LABEL[k][lang === 'es' ? 0 : 1], k: 'mean', intent: k, q: q }; });
  }
  // f: what a button already knows { intent, kind, id, q }
  function ask(text, f) {
    f = f || {}; busy = true; var a = show(text);
    return Promise.all([prep(), UI.ready()]).then(function () { return f.intent ? { intent: f.intent, p: 1, top: [] } : read(text); }).then(function (g) {
      if (!f.intent) lang = Y.langOf(text) || lang; words();
      if (!f.intent && /^\W*(muchas |mil )?(gracias|thanks|thank you|thx)\b[^?]{0,20}$/i.test(text)) return paint(a, { text: T('thanks') });
      if (!S.res || S.res.error) return paint(a, { text: T(!context().H.entry ? 'door' : 'err') });
      var q = f.q || Y.parse(text, lang, S.unit); if (f.kind) { q = { kind: f.kind, T: Y.THINGS.filter(function (t) { return t.kind === f.kind && t.es !== 'sofá cama' && t.es !== 'cuna' && t.es !== 'lavavajillas'; })[0] }; if (f.id != null && S.rows[f.id]) q.T = Y.of(S.rows[f.id].it); }
      // the model answers when it is sure; when the key words say something else and it is not very sure, the person picks
      var rule = f.intent ? '' : Y.rules(text), intent = !g ? rule : g.p >= 0.97 || (g.p >= 0.6 && (!rule || rule === g.intent)) ? g.intent : '', sized = function () { return q.said && q.said.some(Boolean) || q.size; };
      // «y si mide 210?», «220 x 90 x 85»: about the piece we were talking about
      if (!q.kind && !q.hall && !q.stairs && (wait || last) && (sized() || /^(how_in|fits|why_not|where|other_spot|take_apart|max_size|play|made|remove)$/.test(intent) && !/\b(todo|todos|todas|everything|all)\b/.test(Y.norm(text)))) { var was = (wait && wait.T) || (last && last.T); if (was) { var q2 = Y.parse((lang === 'es' ? was.es : was.en) + ' ' + text, lang, S.unit); if (last && last.size && !wait && q2.said) { q2.size = last.size.map(function (v, i) { return q2.said[i] || v; }); q2.guess = false; } q = q2; q.T = was; q.kind = was.kind; } }
      if (q.hall || q.stairs) intent = 'way_up'; else if (sized() && q.kind && (wait || !intent || /^(none|help|room_size)$/.test(intent))) intent = wait ? wait.intent : 'fits';
      if (!intent && g) { wait = null; return paint(a, { text: T('mean'), chips: options(g, rule, '', q) }); }
      var w0 = wait; wait = null; if (q.kind) last = { T: q.T, size: q.size || (last && last.T === q.T ? last.size : null) };
      if (intent === 'max_size') {
        if (!q.kind) { var p = Y.answer('how_in', q, context(), lang); wait = { intent: 'max_size' }; return paint(a, p); }
        a.firstChild.textContent = T('sizes'); return largest(q).then(function (o) { paint(a, largestSay(q, o)); });
      }
      if (q.hall || q.stairs) { var b = Object.assign({}, S.mineIn || (S.own && !S.smp) ? UI.build() : {}, q.hall ? { hall: q.hall } : { stairs: q.stairs }); keep(); if (!S.mineIn && !(S.own && !S.smp)) return paint(a, { text: lang === 'es' ? 'Primero dime qué mueble quieres entrar, con sus medidas. Lo que ves ahora es un edificio de ejemplo.' : 'First tell me the piece you want to bring in, with its size. What you see now is a sample building.', chips: [Y.chip(lang, 'things')] });
        return UI.set(null, b).then(function () { var o = Y.answer('summary', {}, context(), lang); o.text = (lang === 'es' ? 'Listo, ya cuento ' + (q.hall ? 'un pasillo de ' : 'una escalera de ') + Y.len(q.hall || q.stairs, lang, S.unit) + '. ' : 'Done, I now count ' + (q.hall ? 'a hall ' : 'stairs ') + Y.len(q.hall || q.stairs, lang, S.unit) + ' wide. ') + o.text; o.chips = [Y.chip(lang, 'undo')]; paint(a, o); }); }
      var put = q.kind && q.size && /^(fits|how_in|why_not|where|take_apart|way_up)$/.test(intent) && (q.given || !Y.find(context().rows, q) || !S.mineIn) ? putPiece(q) : Promise.resolve();
      return put.then(function (r) {
        if (!S.res) return paint(a, { text: T('err') });
        var changed = r !== undefined, o = Y.answer(intent || 'none', q, context(), lang);
        if (o.ask || o.pick) wait = { intent: o.pick || (/^(how_in|where|why_not|fits)$/.test(intent) ? intent : 'fits'), T: o.askT };
        if (changed) { var es = lang === 'es'; o.text = Y.cap(Y.nm({ name: es ? q.T.es : q.T.en, kind: q.kind }, lang, false)) + (es ? ' de ' : ', ') + Y.size(q.size, S.unit) + (q.guess ? (es ? ' (completé con medidas típicas)' : ' (the rest filled in with typical sizes)') : '') + '. ' + o.text; o.chips.push(Y.chip(lang, 'undo')); }
        if (o.act === 'remove') { keep(); var id = o.id, L = S.items.filter(function (i) { return !i.err; }), i = L.findIndex(function (x) { return x.id === id; }), t = undo.text.split('\n'); t.splice(i, 1); last = null; if (!t.length) o.text += lang === 'es' ? ' Era lo último de tu lista, así que vuelven las cosas de ejemplo.' : ' It was the last thing on your list, so the sample things are back.'; UI.set(t.join('\n'), null); o.chips.push(Y.chip(lang, 'undo')); }
        if (!f.intent && g && !o.none && !w0) o.chips.push({ t: T('not'), k: 'not', g: g, was: intent, q: q });
        if (in3d) {
          o.chips.forEach(function (c) { if (c.k === 'play') { c.t = Y.chip(lang, 'again').t; c.steps = !!o.steps.length; } });
          if (o.id != null && S.rows[o.id] && /^(fits|why_not|how_in)$/.test(intent) && !o.chips.some(function (c) { return c.k === 'play'; })) o.chips.push(Y.chip(lang, 'again', { k: 'play', id: o.id, steps: false }));
          if (/^(summary|order)$/.test(intent) || (intent === 'play' && o.id == null)) o.chips.unshift(Y.chip(lang, 'whole'));
          paint(a, o); if (o.act === 'spot') { UI.spot(o.id).then(function () { act3(o.id); }); return; } if (o.act === 'made') return press({ k: 'made', id: o.id });
          if (o.id != null && S.rows[o.id] && /^(how_in|fits|why_not|where|play)$/.test(intent)) act3(o.id, /^(how_in|play)$/.test(intent), a); else if (intent === 'play' && o.id == null && !o.ask) whole();
          return;
        }
        paint(a, o); if (o.act === 'play') press({ k: 'play', id: o.id }); if (o.act === 'spot') press({ k: 'spot', id: o.id }); if (o.act === 'made') UI.made(o.id);
      });
    }).catch(function (e) { console.error('Move-in assistant:', e); paint(a, { text: T('err') }); }).then(function () { busy = false; });
  }
  dock();
  window.ZMCMoveAsk = { ask: ask };
})();
