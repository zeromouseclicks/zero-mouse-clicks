/* New CAD · move-in assistant, the words. Nothing here guesses: every figure and every step comes from what movein.js
   worked out (the path of each piece, the doors it goes through, where it stops). This file reads the sizes and the piece in
   a question, turns a path into steps a person can follow, and writes the answer in English or Spanish.
   In the page: window.ZMCMoveSay (movein-ask.js uses it). In Node: bench/movein-ask.test.js. */
(function (root) {
  'use strict';
  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function cap(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---------- pieces: [pattern on the text without accents, kind, name es, gender, name en, typical size in cm, room] ----------
  var THINGS = [
    [/sofas? ?camas?|sofa ?beds?|sleeper sofas?/, 'sofa', 'sofá cama', 'm', 'sofa bed', [210, 95, 90]],
    [/sofas?|couch(es)?|settees?|sectionals?|loveseats?/, 'sofa', 'sofá', 'm', 'sofa', [220, 90, 85]],
    [/armchairs?|recliners?|butacas?|sillon(es)?|poltronas?/, 'armchair', 'sillón', 'm', 'armchair', [80, 85, 85]],
    [/mesas? de noche|mesitas?|nocheros?|nightstands?|bedside tables?/, 'nightstand', 'mesa de noche', 'f', 'nightstand', [50, 40, 55]],
    [/mesas? de centro|coffee tables?/, 'coffee_table', 'mesa de centro', 'f', 'coffee table', [80, 80, 45]],
    [/(mueble|mesa|centro)s? (de |del |para (el |la )?)?(tv|tele\w*)|tv (units?|stands?|consoles?|cabinets?)|media (units?|consoles?)/, 'tv_unit', 'mueble de TV', 'm', 'TV unit', [160, 40, 50]],
    [/lavavajillas|lavaplatos|dishwashers?/, 'washer', 'lavavajillas', 'm', 'dishwasher', [60, 60, 85], 'kitchen'],
    [/cunas?|cribs?/, 'bed', 'cuna', 'f', 'crib', [70, 130, 95]],
    [/camas?|beds?|colchon(es)?|mattress(es)?/, 'bed', 'cama', 'f', 'bed', [160, 200, 55]],
    [/neveras?|refrigerador(es|a|as)?|frigorificos?|heladeras?|neverita|nevecon(es)?|fridges?|refrigerators?|freezers?|congelador(es)?/, 'fridge', 'nevera', 'f', 'fridge', [75, 70, 180]],
    [/lavadoras?|secadoras?|lavarropas|washers?|washing machines?|dryers?|torre de lavado/, 'washer', 'lavadora', 'f', 'washer', [60, 60, 85]],
    [/comedor(es)?|dining( room)? (tables?|sets?)|mesas?( grande)?|tables?/, 'dining_table', 'mesa de comedor', 'f', 'dining table', [160, 90, 75]],
    [/escritorios?|desks?/, 'desk', 'escritorio', 'm', 'desk', [140, 70, 75]],
    [/armarios?|roperos?|closets?|wardrobes?|guardarropas?/, 'wardrobe', 'armario', 'm', 'wardrobe', [150, 60, 210]],
    [/bibliotecas?|librer(o|os|ia|ias)|estanter(ia|ias)|estantes?|bookcases?|book ?shel(f|ves)|shel(f|ves)/, 'bookcase', 'biblioteca', 'f', 'bookcase', [90, 30, 200]],
    [/pianos?/, 'piano', 'piano', 'm', 'piano', [150, 60, 125]],
    [/comodas?|cajoner(a|as|o|os)|dressers?|chests? of drawers/, 'dresser', 'cómoda', 'f', 'dresser', [120, 50, 85]],
    [/sillas?|chairs?/, 'chair', 'silla', 'f', 'chair', [45, 50, 90]],
    [/televisor(es)?|television(es)?|teles?|tvs?|pantallas?|screens?/, 'other', 'pantalla', 'f', 'screen', [125, 10, 73]],
    [/estufas?|cocina de gas|hornos?|stoves?|ovens?|ranges?/, 'other', 'estufa', 'f', 'stove', [60, 60, 90], 'kitchen'],
    [/caminadoras?|trotadoras?|treadmills?/, 'other', 'caminadora', 'f', 'treadmill', [175, 80, 135]],
    [/bicicletas?|bicis?|bikes?|bicycles?/, 'other', 'bicicleta', 'f', 'bicycle', [175, 60, 105]],
    [/espejos?|mirrors?/, 'other', 'espejo', 'm', 'mirror', [80, 5, 180]],
    [/cajas?|box(es)?/, 'other', 'caja', 'f', 'box', [60, 40, 40]]
  ].map(function (t) { return { re: new RegExp('(^|[^a-z])(' + t[0].source + ')(?![a-z])'), kind: t[1], es: t[2], g: t[3], en: t[4], typ: t[5].map(function (v) { return v / 100; }), room: t[6] || '' }; });
  function thing(n) { var best = null; THINGS.forEach(function (T) { var m = n.match(T.re); if (m) { var at = m.index + m[1].length; if (!best || at < best.at) best = { T: T, at: at, len: m[2].length }; } }); return best; }
  // the thing behind a piece of the list
  function of(it) { var h = thing(norm(it.name)); if (h) return h.T; return THINGS.filter(function (T) { return T.kind === it.kind && T.kind !== 'other' && !/^(sofá cama|cuna|lavavajillas)$/.test(T.es); })[0] || { kind: 'other', es: it.name.toLowerCase(), en: it.name.toLowerCase(), g: 'm', typ: [1, 0.5, 0.9], room: '' }; }

  // bed and sofa sizes people say by name: in Spanish as sold in Colombia, in English as sold in the US (cm)
  var BEDS = { es: [[/semi ?doble/, 120, 190], [/super ?king|king/, 200, 200], [/queen/, 160, 190], [/sencilla|individual|una plaza/, 100, 190], [/doble|matrimonial|dos plazas/, 140, 190]],
    en: [[/cal(ifornia)? king/, 183, 213], [/king/, 193, 203], [/queen/, 152, 203], [/twin|single/, 97, 191], [/full|double/, 137, 191]] };
  var SEATS = [0, 90, 160, 210, 260, 310], WORD = { un: 1, una: 1, one: 1, dos: 2, two: 2, tres: 3, three: 3, cuatro: 4, four: 4, cinco: 5, five: 5 };

  var SPACES = [[/(alcoba|habitacion|dormitorio|cuarto|recamara|pieza|bed ?room)( principal| master)?( ?\d)?|master bedroom/, 'bedroom'], [/sala|living( room)?|lounge/, 'living'], [/cocina|kitchen/, 'kitchen'], [/bano|bath ?room/, 'bath'], [/estudio|study|home office/, 'study'], [/dining room/, 'dining']];

  // what a question says: the piece, its sizes in metres, the room, the hall and the stairs
  function parse(text, lang, unit) {
    var n = norm(text).replace(/[“”″]/g, '"').replace(/[’′]/g, "'"), q = { text: text }, h = thing(n);
    if (h) { q.T = h.T; q.kind = h.T.kind; }
    var rest = h ? n.slice(0, h.at) + ' '.repeat(h.len) + n.slice(h.at + h.len) : n;
    SPACES.some(function (s) { var m = rest.match(new RegExp('(^|[^a-z])(' + s[0].source + ')(?![a-z])')); if (!m) return false; var d = m[2].match(/\d/); q.room = s[1] + (d ? ' ' + d[0] : ''); rest = rest.replace(m[2], ' '); return true; });
    if (/entrada|front door|entry door|main door|puerta principal/.test(rest)) q.entry = true;
    var seat = rest.match(/(\d|un|una|one|dos|two|tres|three|cuatro|four|cinco|five)[ -]*(puestos?|plazas?|cuerpos|seats?|seaters?|personas)/);
    if (seat) { rest = rest.replace(seat[0], ' '); if (q.kind === 'sofa') { var k = WORD[seat[1]] || +seat[1]; if (SEATS[k]) { q.size = [SEATS[k] / 100, 0.9, 0.85]; q.guess = true; } } }
    if (q.kind === 'bed') (BEDS[lang] || BEDS.en).concat(BEDS[lang === 'es' ? 'en' : 'es']).some(function (b) { if (!b[0].test(rest)) return false; q.size = [b[1] / 100, b[2] / 100, 0.55]; q.guess = true; return true; });
    rest = rest.replace(/\d+ *(litros?|lts?|kg|kilos?|pisos?|floors?|usd|dolares|pesos|%|grados|degrees)/g, ' ');
    // 7'6" and 7 ft 6 in are one length
    rest = rest.replace(/(\d+(?:[.,]\d+)?) *(?:'|ft\b|feet\b|foot\b|pies?\b) *(?:(\d+(?:[.,]\d+)?) *(?:"|in\b|inch(?:es)?\b)?)?/g, function (m, f, i) { return ' ' + (num(f) * 12 + (i ? num(i) : 0)) + ' in '; });
    var L = [], re = /(\d+(?:[.,]\d+)?) *(mm\b|milimetros?\b|cms?\b|centimetros?\b|centimeters?\b|mts?\b|metros?\b|meters?\b|m\b|"|in\b|inch(?:es)?\b|pulgadas?\b)?/g, m;
    while ((m = re.exec(rest))) L.push({ v: num(m[1]), u: m[2] ? (/^mm|^mili/.test(m[2]) ? 0.001 : /^c/.test(m[2]) ? 0.01 : /^m/.test(m[2]) ? 1 : 0.0254) : 0, at: m.index, end: m.index + m[0].length });
    if (L.length) {
      var said = L.filter(function (x) { return x.u; }), big = L.some(function (x) { return !x.u && x.v > 10; });
      L.forEach(function (x, i) {
        var next = L.slice(i).filter(function (y) { return y.u; })[0], near = next && /^[\s\dx*.,×]*(por|by|x)?[\s\dx*.,×]*$/.test(rest.slice(x.end, next.at));
        if (!x.u) x.u = near || (said.length && L.length <= 3) ? (next || said[0]).u : x.v > 10 || big ? (big && x.v <= 3.5 && x.v % 1 ? 1 : small(x, i) ? 0.0254 : 0.01) : 1;
        if (x.u === 1 && x.v > 10) x.u = 0.01;
        x.m = Math.round(x.v * x.u * 1000) / 1000;
        var a = rest.slice(x.end, x.end + 14), b = rest.slice(Math.max(0, x.at - 22), x.at), W = /^ *(cm|m)? *(de |of )?/;
        a = a.replace(W, ''); x.ax = ax(a, true) || ax(b, false);
      });
      L = L.filter(function (x) { return x.m >= 0.03 && x.m <= 6; });
      var way = function (r) { return r.test(rest); };
      if (L.length && !h && way(/pasillo|corredor|\bhall(way)?\b|corridor|\bpalier\b/)) { q.hall = L[0].m; L = []; }
      else if (L.length && !h && way(/escaleras?|stairs?|staircase|stairway/)) { q.stairs = L[0].m; L = []; }
      if (L.length === 1 && h && h.T.en === 'screen' && L[0].u === 0.0254 && !L[0].ax) q.size = [L[0].m * 0.872 + 0.02, 0.1, L[0].m * 0.49 + 0.03];   // a screen is sold by its diagonal
      else if (L.length) {
        var t = h ? h.T.typ : null, s = [0, 0, 0], free = [];
        L.slice(0, 3).forEach(function (x) { if (x.ax && !s[x.ax - 1]) s[x.ax - 1] = x.m; else free.push(x.m); });
        [0, 1, 2].forEach(function (i) { if (!s[i] && free.length) s[i] = free.shift(); });
        if (s[0] && s[1] && !L[0].ax && !L[1].ax) { var a0 = s[0], b0 = s[1], bed = q.kind === 'bed'; s[0] = bed ? Math.min(a0, b0) : Math.max(a0, b0); s[1] = bed ? Math.max(a0, b0) : Math.min(a0, b0); }
        q.said = s.slice(); q.given = s.filter(Boolean).length;
        if (!q.size) q.size = t && t.slice() || (q.given === 3 ? s : null); if (q.size) { q.size = q.size.map(function (v, i) { return s[i] || v; }); q.guess = q.given < 3; }
      }
    }
    return q;
    // «a 32 fridge»: inches when the app is in inches, or when it would be far too small in cm
    function small(x, i) { if (unit === 'in') return x.v < 130; if (lang !== 'en' || !h) return false; var t = h.T.typ[L.length > 1 ? Math.min(i, 2) : 0]; return L.every(function (y) { return y.v < 110; }) && x.v * 0.01 < t * 0.65 && x.v * 0.0254 > t * 0.5; }
    function num(v) { return parseFloat(String(v).replace(',', '.')); }
    // which side a number is: 1 width or length, 2 depth, 3 height
    function ax(s, after) {
      var R = [[/alto|altura|high|tall|height/, 3], [/fondo|profund|deep|depth/, 2], [/largo|longitud|ancho|anchura|wide|width|long|length/, 1]], got = 0, at = after ? 99 : -1;
      R.forEach(function (r) { var m = s.match(r[0]); if (!m) return; if (after ? m.index < 2 : /^[a-z]*( *(de|es|is|of|:|=|mide))* *$/.test(s.slice(m.index)) && m.index > at) { got = r[1]; at = m.index; } });
      return got;
    }
  }

  // ---------- names in both languages ----------
  var ROOM = [[/master/i, 'alcoba principal', 'f'], [/bed ?room|alcoba|habitaci|dormitor/i, 'alcoba', 'f'], [/living|sala/i, 'sala', 'f'], [/dining|comedor/i, 'comedor', 'm'], [/kitchen|cocina/i, 'cocina', 'f'], [/bath|ba[ñn]o|toilet|wc/i, 'baño', 'm'], [/laundry|ropas/i, 'zona de ropas', 'f'], [/closet|vestier/i, 'clóset', 'm'], [/hall|foyer|entry|corridor|passage/i, 'hall', 'm'], [/balcon|terrace|terraza/i, 'balcón', 'm'], [/study|studio|estudio|office/i, 'estudio', 'm'], [/storage|dep[oó]sito/i, 'depósito', 'm']];
  function roomName(name, L, kind) {                                // «Living / dining / kitchen»: the part the piece goes to
    var P = String(name || '').split('/').map(function (x) { return x.trim(); }).filter(Boolean), want = { fridge: /kitch|cocina/i, washer: /kitch|cocina|laund|ropas/i, dining_table: /dining|comedor/i }[kind], p = (want && P.filter(function (x) { return want.test(x); })[0]) || P[0] || '';
    var d = p.match(/\d+/); if (L !== 'es') return /^(living|dining)$/i.test(p) ? 'the ' + p.toLowerCase() + ' room' : /\d/.test(p) ? p.toLowerCase() : 'the ' + p.toLowerCase();
    var r = ROOM.filter(function (r) { return r[0].test(p); })[0]; return r ? (r[2] === 'f' ? 'la ' : 'el ') + r[1] + (d ? ' ' + d[0] : '') : '«' + cap(p.toLowerCase()) + '»';
  }
  function de(t) { return t.replace(/^el /, 'del ').replace(/^(la |«)/, 'de $1'); }
  function al(t) { return t.replace(/^el /, 'al ').replace(/^(la |«)/, 'a $1'); }
  function doorSay(d, L) {
    if (d.entry) return L === 'es' ? 'la puerta de entrada' : 'the front door';
    var A = d.plus, B = d.minus, r = !A || A.ext ? B : !B || B.ext ? A : A.type === 'living' ? B : B.type === 'living' ? A : A.area < B.area ? A : B, n = roomName(r && r.name, L);
    return L === 'es' ? 'la puerta ' + de(n) : 'the door to ' + n;
  }
  function doorText(name, L) { if (/front door/.test(name)) return L === 'es' ? 'la puerta de entrada' : 'the front door'; var n = roomName(String(name).replace(/^the door to /, ''), L); return L === 'es' ? 'la puerta ' + de(n) : 'the door to ' + n; }
  function len(m, L, u) { if (u === 'in') { var i = Math.round(m / 0.0254 * 2) / 2; return i + ' in'; } var c = m * 100; c = c < 10 ? Math.floor(c * 2 + 1e-6) / 2 : Math.round(c); return (L === 'es' ? String(c).replace('.', ',') : c) + ' cm'; }
  function size(s, u) { return s.map(function (v) { return Math.round(u === 'in' ? v / 0.0254 : v * 100); }).join(' × ') + (u === 'in' ? ' in' : ' cm'); }
  function dims(it) { return [it.w, it.d, it.h]; }

  // how each piece is carried: 0 as it stands, 1 on its back, 2 on its end
  var DO = {
    es: { base: ['ponl@ de pie', 'acuéstal@ sobre la parte de atrás', 'páral@ de punta, con el lado largo hacia arriba'],
      sofa: ['bájal@ sobre sus patas', 'vuélcal@ sobre el respaldo', 'páral@ de punta, apoyad@ en un brazo'], bed: ['acuéstal@', 'páral@ a lo largo', 'ponl@ de canto'], table: ['ponl@ horizontal', 'ponl@ de canto', 'páral@ de punta'],
      tall: ['ponl@ de pie', 'acuéstal@ sobre la espalda', 'acuéstal@ de lado'] },
    en: { base: ['stand it up', 'lay it on its back', 'stand it on its end, long side up'],
      sofa: ['set it down on its feet', 'tip it onto its back', 'stand it on its end, resting on one arm'], bed: ['lay it flat', 'stand it up lengthwise', 'stand it on its edge'], table: ['lay it flat', 'stand it on its edge', 'stand it on its end'],
      tall: ['stand it up', 'lay it on its back', 'lay it on its side'] }
  };
  function pose(row, p, L, g) {
    var k = row.part === 'top' ? 'table' : row.it.kind === 'sofa' || row.it.kind === 'armchair' ? 'sofa' : row.it.kind === 'bed' ? (row.part ? 'bed' : 'base') : /fridge|wardrobe|bookcase/.test(row.it.kind) ? 'tall' : 'base';
    return DO[L][k][p].replace(/@/g, g === 'f' ? 'a' : 'o');
  }

  // ---------- the path, as steps ----------
  function inBox(d, x, y, e) { var a = d.h ? x : y, m = d.h ? y : x; return a > d.a - 0.05 && a < d.b + 0.05 && Math.abs(m - d.m) < d.t / 2 + (e || 0); }
  function crossings(M, H, row) {                                  // samples of the path, and every door it goes through with how it turns there
    var S = [];
    row.legs.forEach(function (l, i) {
      for (var k = 1; k < l.pts.length; k++) {
        var a = l.pts[k - 1], b = l.pts[k], n = Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03, Math.abs(b[2] - a[2]) / 0.05)) || 1;
        for (var j = k === 1 ? 0 : 1; j <= n; j++) { var f = j / n; S.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, th: a[2] + (b[2] - a[2]) * f, leg: i, k: k, f: f }); }
      }
      if (l.pts.length === 1) S.push({ x: l.pts[0][0], y: l.pts[0][1], th: l.pts[0][2], leg: i, k: 0, f: 0 });
    });
    var D = [];
    H.inner.forEach(function (d) {
      var R = d.h ? M.rect(d.a, d.m - d.t / 2, d.b, d.m + d.t / 2) : M.rect(d.m - d.t / 2, d.a, d.m + d.t / 2, d.b);
      for (var i = 0; i < S.length; i++) {
        if (!inBox(d, S[i].x, S[i].y)) continue;
        var j = i; while (j + 1 < S.length && inBox(d, S[j + 1].x, S[j + 1].y)) j++;
        var side = function (s) { return (d.h ? s.y : s.x) > d.m; }, a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, j + 1)];
        if (side(a) !== side(b)) {                                  // it goes through, not just to the threshold
          var on = function (s) { var l = row.legs[s.leg]; return M.overlap(M.boxAt(s.x, s.y, l.u, l.v, s.th), R, 0.01); }, i0 = i, i1 = j;
          while (i0 > 0 && on(S[i0 - 1])) i0--; while (i1 < S.length - 1 && on(S[i1 + 1])) i1++;
          D.push({ d: d, i: (i + j) >> 1, i0: i0, i1: i1 });
        }
        i = j;
      }
    });
    D.sort(function (a, b) { return a.i - b.i; });
    return { S: S, D: D };
  }
  function turned(S, a, b) { var t = 0; for (var i = a + 1; i <= b; i++) if (S[i].leg === S[i - 1].leg) t += S[i].th - S[i - 1].th; return t * 180 / Math.PI; }
  // steps(...).at: where on the path each step ends { leg, k, f }, or null when it happens before the piece moves
  // one step for each door, and one for what is done between doors: the turn and the pose it ends in
  function steps(M, H, row, L, u) {
    if (!row.legs || row.status === 'no') return [];
    var es = L === 'es', out = [], T = of(row.it), g = row.part ? 'm' : T.g, it = g === 'f' ? 'la' : 'lo', C = crossings(M, H, row), S = C.S, D = C.D, via = row.via || {}, dest = roomName(row.room, L, row.it.kind);
    var spin = function (t) { var a = Math.round(Math.abs(t) / 5) * 5; return es ? 'gíra' + it + ' unos ' + a + '° hacia la ' + (t > 0 ? 'izquierda' : 'derecha') : 'turn it about ' + a + '° to the ' + (t > 0 ? 'left' : 'right'); };
    var where = function (i) { var s = S[i], r = H.rooms.filter(function (r) { return inPoly(s.x, s.y, r.poly); })[0]; return r ? roomName(r.name, L, row.it.kind) : es ? 'el pasillo' : 'the hall'; };
    var join = function (A) { return A.length < 2 ? A.join('') : A.slice(0, -1).join(', ') + (es ? ' y ' : ' and ') + A[A.length - 1]; };
    var add = function (t, i) { var s = i == null ? null : S[i]; out.push(cap(t) + '.'); out.at.push(s && { leg: s.leg, k: s.k, f: s.f }); }; out.at = [];
    if (row.part === 'mattress') add(es ? 'desarma la cama: la base viaja aparte. Lo que sigue es para el colchón' : 'take the bed apart: the frame travels on its own. The next steps are for the mattress');
    if (row.fix === 'legs') add(es ? 'quítale las patas. Lo que sigue es para el tablero' : 'take the legs off. The next steps are for the top');
    if (row.fix === 'door') { var dn = row.why && row.why.name ? doorText(row.why.name, L) : es ? 'la puerta' : 'the door'; add(es ? 'quita la hoja de ' + dn + ' de sus bisagras' : 'lift the leaf of ' + dn + ' off its hinges'); }
    if (via.by === 'lift') add(es ? 'súbe' + it + ' en el ascensor' : 'take it up in the elevator');
    if (via.by === 'stairs') add(es ? 'súbe' + it + ' por la escalera' + (via.lift === false ? ': en el ascensor no cabe' : '') : 'take it up the stairs' + (via.lift === false ? ': it does not fit in the elevator' : ''));
    var at = 0, held = 0;                                           // held: how it is being carried; what is delivered stands as it stands
    D.forEach(function (c, n) {
      var next = D[n + 1], a = Math.max(at, c.i0), b = Math.max(a, next ? Math.min(c.i1, (c.i + next.i) >> 1) : c.i1), s = S[c.i], l = row.legs[s.leg], p = l.p, X = [];
      while (a < c.i && S[a].leg !== s.leg) a++; while (b > c.i && S[b].leg !== s.leg) b--;    // a tilt belongs to the room, not to the door
      var t0 = turned(S, at, a), t = turned(S, a, b); if (p !== held) X.push(pose(row, p, L, g)); if (Math.abs(t0) >= 20) X.push(spin(t0)); held = p;
      if (X.length) add((es ? 'en ' : 'in ') + where(Math.min(a, Math.max(at, c.i0 - 1))) + ', ' + join(X), a);
      var gp = M.gap(H, c.d, l, s.th, row.fix === 'door'), square = Math.abs(l.u - l.v) < 0.1, tx = (es ? 'pása' + it + ' por ' : 'go through ') + doorSay(c.d, L);
      if (!square) tx += gp.skew ? (es ? ' en diagonal, con una punta primero' : ' at an angle, one corner first') : gp.across === Math.min(l.u, l.v) ? (es ? ' con el lado angosto primero' : ' narrow side first') : (es ? ' con el lado ancho primero' : ' wide side first');
      if (Math.abs(t) >= 20) tx += es ? ' y, a medida que entra, ' + spin(t) : ' and, as it goes in, ' + spin(t);
      if (gp.gap < 0.005) tx += es ? '. Con cuidado: pasa justo, sin espacio libre' : '. Careful: it only just passes, with no room to spare'; else tx += '. ' + (gp.gap < 0.03 ? (es ? 'Con cuidado: quedan solo ' : 'Careful: only ') : es ? 'Quedan ' : '') + len(gp.gap, L, u) + (es ? ' libres' + (gp.up ? ' por arriba' : '') : ' to spare' + (gp.up ? ' above it' : ''));
      add(tx, b); at = b;
    });
    var t = turned(S, at, S.length - 1), Z = []; if (Math.abs(t) >= 20) Z.push(spin(t)); if (held) Z.push(pose(row, 0, L, g)); Z.push(es ? 'déja' + it + ' en su lugar' : 'leave it in its place');
    add((es ? 'en ' : 'in ') + dest + ', ' + join(Z), S.length - 1);
    if (row.it.kind === 'fridge' && row.legs.some(function (l) { return l.p; })) add(es ? 'como viajó acostada, déjala de pie unas horas antes de conectarla' : 'it travelled lying down, so leave it standing for a few hours before you plug it in', S.length - 1);
    return out;
  }
  function inPoly(x, y, P) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }

  // ---------- answers ----------
  function why(r, L, u) {
    var y = r.why || {}, es = L === 'es', o = r.it && of(r.it).g === 'f' ? 'a' : 'o',  d = y.name ? doorText(y.name, L) : '';
    if (y.kind === 'size') return es ? 'Le sobran ' + len(Math.max(0.005, y.over), L, u) + (y.tall ? ' de alto' : ' de ancho') + ' para ' + d + ': el lado que tiene que pasar mide ' + len(y.need, L, u) + ' y la puerta deja ' + len(y.have, L, u) + '.' : 'It is ' + len(Math.max(0.005, y.over), L, u) + (y.tall ? ' too tall' : ' too wide') + ' for ' + d + ': the side that has to pass is ' + len(y.need, L, u) + ' and the door leaves ' + len(y.have, L, u) + '.';
    if (y.kind === 'turn') return es ? 'De ancho sí pasa por ' + d + ', pero no alcanza a dar el giro.' + (y.upTo ? ' Un' + (o === 'a' ? 'a' : 'o') + ' de hasta unos ' + len(y.upTo, L, u) + ' de largo sí entraría.' : '') : 'It is narrow enough for ' + d + ', but it cannot make the turn.' + (y.upTo ? ' One up to about ' + len(y.upTo, L, u) + ' long would get in.' : '');
    if (y.kind === 'stand') return es ? 'Entra acostad' + o + ', pero no se puede poner de pie con un techo de ' + len(y.ceil, L, u) + '.' : 'It gets in lying down, but it cannot be stood up under a ' + len(y.ceil, L, u) + ' ceiling.';
    if (y.kind === 'space') return es ? 'Entra a la vivienda, pero no hay espacio para girarl' + o + ' hasta su lugar.' : 'It gets into the home, but there is no room to turn it into its place.';
    if (y.kind === 'place') return es ? 'No queda un lugar libre para ponerl' + o + (r.room ? ' en ' + roomName(r.room, L, r.it.kind) : '') + '.' : 'There is no free place for it' + (r.room ? ' in ' + roomName(r.room, L, r.it.kind) : '') + '.';
    return es ? 'No cabe en el pasillo, antes de la puerta de entrada.' : 'There is no room for it in the hall, before the front door.';
  }
  function nm(it, L, art) { var T = of(it); return L === 'es' ? (art === false ? '' : T.g === 'f' ? 'la ' : 'el ') + T.es : (art === false ? '' : 'the ') + T.en; }
  function verdict(r, L, u) {
    var es = L === 'es', v = r.via || {}, g = r.door ? Math.max(0, r.door.gap) : null;
    if (r.status === 'no') return (es ? 'No entra. ' : 'It does not get in. ') + why(r, L, u);
    var t = r.fix === 'door' ? (es ? 'Entra, pero hay que quitar la hoja de la puerta.' : 'It gets in, but a door leaf has to come off.') : r.fix === 'legs' ? (es ? 'Entra, pero sin las patas.' : 'It gets in, but with its legs off.') : es ? 'Sí entra.' : 'Yes, it gets in.';
    if (!r.fix && g != null) t = t.slice(0, -1) + (g < 0.01 ? (es ? ', sin nada de sobra en ' : ', with nothing to spare at ') : es ? ', con ' + len(g, L, u) + ' libres en ' : ', with ' + len(g, L, u) + ' to spare at ') + doorText(r.door.name, L) + '.';
    if (!r.fix && g != null && g < 0.03) t += es ? ' Es muy justo y el plano es de folleto: mide esa puerta antes.' : ' That is very tight and brochure plans are not exact: measure that door first.';
    if (r.status === 'up') t += es ? ' Pero no sube: ' + (v.lift === false && v.stairs === false ? 'no cabe en el ascensor ni da la vuelta en la escalera.' : v.lift === false ? 'no cabe en el ascensor, y falta medir la escalera.' : 'no da la vuelta en la escalera.') : ' But it does not make it up: ' + (v.lift === false && v.stairs === false ? 'too big for the elevator and for the turn of the stairs.' : v.lift === false ? 'too big for the elevator, and the stairs are not measured.' : 'it cannot make the turn of the stairs.');
    if (r.works === false) t += es ? ' En su lugar queda con poco espacio libre al frente.' : ' In its place there is little room in front to use it.';
    return t;
  }
  var CH = { es: { how: '¿Cómo lo entro?', max: '¿Cuál es el más grande que entra?', all: '¿Entra todo?', meas: '¿Qué mido antes?', again: 'Verlo otra vez', whole: 'Ver entrar todo', way: 'Medir pasillo, escalera y ascensor', things: 'Escribir mis cosas', made: 'Hacerlo a la medida', spot: 'Ponerlo en otro lugar', play: 'Verlo en 3D', undo: 'Deshacer' },
    en: { how: 'How do I get it in?', max: 'What is the largest that gets in?', all: 'Does everything get in?', meas: 'What do I measure first?', again: 'See it again', whole: 'Watch it all go in', way: 'Measure hall, stairs, elevator', things: 'Enter my things', made: 'Make it to measure', spot: 'Try another spot', play: 'See it in 3D', undo: 'Undo' } };
  function chip(L, k, x) { return Object.assign({ t: CH[L][k], k: k }, x || {}); }
  // which piece of the list a question is about
  function find(rows, q) {
    var same = rows.filter(function (r) { return q.T && of(r.it).es === q.T.es; }), c = same.length ? same : q.kind === 'other' ? [] : rows.filter(function (r) { return r.it.kind === q.kind; }); if (c.length < 2) return c[0] || null;
    if (q.size) c = c.slice().sort(function (a, b) { return Math.abs(a.it.w - q.size[0]) - Math.abs(b.it.w - q.size[0]); });
    if (q.room) { var d = (q.room.match(/\d/) || [])[0], f = c.filter(function (r) { return d ? r.room.indexOf(d) >= 0 : roomName(r.room, 'en').indexOf(q.room) >= 0; }); if (f.length) return f[0]; }
    return c[0];
  }
  // x: { M, H, rows, res, items, own, mine, unit, build, last } → { text, steps, chips, id, ask }
  function answer(intent, q, x, L) {
    var es = L === 'es', u = x.unit, R = x.rows, r = q.kind ? find(R, q) : null, out = { text: '', steps: [], chips: [] };
    var one = function (r, art) { return nm(r.it, L, art ? undefined : false) + (R.filter(function (q) { return of(q.it).es === of(r.it).es; }).length > 1 ? ' (' + size(dims(r.it), u) + ')' : ''); }, low = function (t) { return t.charAt(0).toLowerCase() + t.slice(1); };
    var about = function (r) { return (x.mine ? '' : es ? 'Con ' + nm(r.it, L) + ' de ejemplo (' + size(dims(r.it), u) + '): ' : 'With the sample ' + nm(r.it, L, false) + ' (' + size(dims(r.it), u) + '): '); };
    var yours = function (r) { if (x.mine) return ''; out.ask = r.it.kind; out.askT = of(r.it); return es ? ' Dime las medidas de tu ' + nm(r.it, L, false) + ' y las reviso.' : ' Tell me the size of your own and I will check it.'; };
    var note = function () { return x.build.hall ? '' : es ? ' No sé el ancho del pasillo del edificio, así que supuse espacio libre frente a la puerta.' : ' I do not know how wide the hall of the building is, so I took the floor in front of the door as clear.'; };
    var trouble = function (r) {                                    // it does not get in: what can still be done
      out.chips.push(chip(L, 'max', { kind: r.it.kind })); if (!/^(fridge|washer|piano|bed|other)$/.test(r.it.kind)) out.chips.push(chip(L, 'made', { id: r.id }));
      var f = /^(size|turn)$/.test((r.why || {}).kind) ? (es ? ' Lo revisé como una caja rígida. Si se le quitan patas, brazos o puertas, dime las medidas sin eso y lo vuelvo a revisar.' : ' I checked it as a solid box. If legs, arms or doors come off, tell me the size without them and I will check again.') : '';
      return f;
    };
    if (/^(how_in|fits|why_not|where|play|other_spot|made)$/.test(intent) && !r) {
      if (q.kind) { out.ask = q.kind; out.askT = q.T; out.text = es ? '¿Qué medidas tiene ' + nm({ name: q.T.es, kind: q.kind }, L) + '? Escríbeme ancho × fondo × alto, por ejemplo ' + size(q.T.typ, u) + '.' : 'What size is ' + nm({ name: q.T.en, kind: q.kind }, L) + '? Give me width × depth × height, for example ' + size(q.T.typ, u) + '.'; out.chips.push({ t: (es ? 'Usar ' : 'Use ') + size(q.T.typ, u), k: 'say', say: size(q.T.typ, u) }); return out; }
      if (intent === 'fits' || intent === 'play') intent = 'summary';
      else { out.text = es ? '¿De qué mueble o electrodoméstico hablas?' : 'Which piece do you mean?'; out.pick = intent; R.slice(0, 6).forEach(function (r) { out.chips.push({ t: cap(nm(r.it, L, false)), k: 'pick', kind: r.it.kind }); }); return out; }
    }
    if (r) out.id = r.id;
    if (intent === 'why_not' && r.status !== 'no' && r.status !== 'up') intent = r.fix ? 'how_in' : 'fits';
    switch (intent) {
      case 'how_in':
        if (r.status === 'no') { out.text = about(r) + verdict(r, L, u) + trouble(r) + yours(r); return out; }
        out.steps = steps(x.M, x.H, r, L, u); out.text = about(r) + verdict(r, L, u) + (es ? ' Se hace así:' : ' This is the way:'); out.after = ((out.steps.some(function (s) { return /°/.test(s); }) ? (es ? 'Los giros son vistos desde arriba.' : 'Turns are as seen from above.') : '') + note() + yours(r)).trim(); out.chips.push(chip(L, 'play', { id: r.id })); if (!x.build.hall) out.chips.push(chip(L, 'way')); return out;
      case 'fits': case 'why_not':
        out.text = about(r) + verdict(r, L, u) + (r.status === 'no' ? trouble(r) : note()) + yours(r); if (r.status !== 'no') out.chips.push(chip(L, 'how', { id: r.id, kind: r.it.kind }), chip(L, 'max', { kind: r.it.kind })); return out;
      case 'where':
        if (r.status === 'no') { out.text = about(r) + verdict(r, L, u) + trouble(r) + yours(r); return out; }
        out.text = about(r) + (es ? 'va en ' : 'it goes in ') + roomName(r.room, L, r.it.kind) + (r.cut > 0.02 ? (es ? ', y toma ' + len(r.cut, L, u) + ' del mesón' : ', and takes ' + len(r.cut, L, u) + ' of the counter') : '') + '. ' + (r.works === false ? (es ? 'Queda con menos de ' + len(r.need, L, u) + ' libres al frente.' : 'It has less than ' + len(r.need, L, u) + ' in front to use it.') : r.need ? (es ? 'Le quedan al menos ' + len(r.need, L, u) + ' libres al frente.' : 'It keeps at least ' + len(r.need, L, u) + ' clear in front to use it.') : '') + yours(r); out.text = out.text.trim(); out.chips.push(chip(L, 'spot', { id: r.id }), chip(L, 'play', { id: r.id })); return out;
      case 'other_spot': out.act = 'spot'; out.text = es ? 'Le busco otro lugar ' + (of(r.it).g === 'f' ? 'a ' : 'a') + nm(r.it, L).replace(/^la /, 'la ').replace(/^el /, 'l ') + '. Míralo en el 3D.' : 'Trying another spot for ' + nm(r.it, L) + '. See it in the 3D.'; return out;
      case 'play': out.act = 'play'; out.text = es ? 'Míralo en el 3D: ' + nm(r.it, L) + ' va ' + al(roomName(r.room, L, r.it.kind)) + '.' : 'See it in the 3D: ' + nm(r.it, L) + ' goes to ' + roomName(r.room, L, r.it.kind) + '.'; return out;
      case 'made':
        if (/^(fridge|washer|piano|bed|other|chair|armchair)$/.test(r.it.kind)) { out.text = es ? 'Eso no lo puedo diseñar a la medida. Sí puedo con sofás, armarios, bibliotecas, mesas, escritorios y muebles de TV.' : 'I cannot design that one to measure. I can do sofas, wardrobes, bookcases, tables, desks and TV units.'; return out; }
        out.act = 'made'; out.text = es ? 'Te abro el diseño por piezas, con la lista de cortes.' : 'Opening the design in parts, with its cut list.'; return out;
      case 'take_apart':
        var A = (r ? [r] : R).map(function (r) {
          if (r.part === 'mattress') return es ? 'Cama (' + size(dims(r.it), u) + '): la base se desarma, el colchón entra entero.' : 'Bed (' + size(dims(r.it), u) + '): the frame comes apart, the mattress goes in whole.';
          if (r.fix === 'legs') return cap(nm(r.it, L, false)) + (es ? ': hay que quitarle las patas.' : ': its legs have to come off.'); if (r.fix === 'door') return cap(nm(r.it, L, false)) + (es ? ': hay que quitar la hoja de la puerta.' : ': a door leaf has to come off.');
          if (r.status === 'no') return cap(nm(r.it, L, false)) + (es ? ': entero no entra.' : ': it does not get in whole.'); return r === (r && find(R, q)) && q.kind ? cap(nm(r.it, L, false)) + (es ? ': entra entero, no hay que desarmarlo.' : ': it goes in whole, nothing to take apart.') : null;
        }).filter(Boolean);
        out.text = A.length ? (x.mine ? '' : es ? 'Con las cosas de ejemplo. ' : 'With the sample things. ') + (es ? 'Esto es lo que se desarma:' : 'This is what comes apart:') : es ? 'Nada: todo entra entero.' : 'Nothing: everything goes in whole.'; out.list = A; return out;
      case 'measure':
        var W = x.H.inner.slice().sort(function (a, b) { return (b.entry ? 1 : 0) - (a.entry ? 1 : 0) || a.clear - b.clear; }).slice(0, 2);
        out.text = es ? 'Antes de comprar o de mudarte, mide con cinta:' : 'Before you buy or move, take a tape and measure:';
        out.list = es ? ['Cada puerta abierta: el paso libre entre la hoja y el marco. En el plano leo ' + W.map(function (d) { return len(d.clear, L, u) + ' en ' + doorSay(d, L); }).join(' y ') + '.', 'El pasillo del edificio frente a tu puerta: el ancho.', 'El ascensor: ancho y alto de la puerta, y ancho, fondo y alto por dentro.', 'La escalera: el ancho y el descanso donde gira.', 'El mueble: ancho, fondo y alto, con y sin patas.', 'El techo, si vas a parar algo alto: aquí cuento ' + len(x.H.ceil, L, u) + '.']
          : ['Every door, open: the clear way between the leaf and the frame. On the plan I read ' + W.map(function (d) { return len(d.clear, L, u) + ' at ' + doorSay(d, L); }).join(' and ') + '.', 'The hall of the building outside your door: its width.', 'The elevator: door width and height, and width, depth and height inside.', 'The stairs: their width and the landing where they turn.', 'The piece: width, depth and height, with and without its legs.', 'The ceiling, if you will stand up something tall: I count ' + len(x.H.ceil, L, u) + ' here.'];
        out.chips.push(chip(L, 'way'), chip(L, 'things')); return out;
      case 'way_up':
        var b = x.build, up = R.filter(function (r) { return r.via && !r.via.ok; }), has = b.lift || b.stairs;
        if (q.kind && r && has) { out.text = about(r) + (r.via.by === 'lift' ? (es ? 'sube en el ascensor.' : 'it goes up in the elevator.') : r.via.by === 'stairs' ? (es ? 'sube por la escalera' : 'it goes up the stairs') + (r.via.lift === false ? (es ? '; en el ascensor no cabe.' : '; it does not fit in the elevator.') : '.') : verdict(r, L, u)) + yours(r); return out; }
        if (!has) { out.text = (b.hall ? (es ? 'Cuento un pasillo de ' + len(b.hall, L, u) + ' frente a tu puerta. ' : 'I count a hall ' + len(b.hall, L, u) + ' wide outside your door. ') : '') + (es ? 'Para saber si algo sube necesito las medidas del ascensor o de la escalera. Puedes escribirme, por ejemplo, «la escalera mide 110 cm».' : 'To know if something makes it up I need the sizes of the elevator or the stairs. You can write, for example, «the stairs are 110 cm wide».'); out.chips.push(chip(L, 'way')); return out; }
        var S = R.filter(function (r) { return r.via && r.via.by === 'stairs' && r.via.lift === false; });
        out.text = (x.mine ? '' : es ? 'Con el edificio de ejemplo: ' : 'With the sample building: ') + (up.length ? (es ? 'no suben: ' : 'these do not make it up: ') + up.map(function (r) { return one(r, true); }).join(', ') + '.' : es ? 'todo sube.' : 'everything makes it up.') + (S.length ? (es ? ' No caben en el ascensor y van por la escalera: ' : ' Too big for the elevator, so by the stairs: ') + S.map(function (r) { return one(r, true); }).join(', ') + '.' : ''); out.text = cap(out.text); out.chips.push(chip(L, 'way')); return out;
      case 'door_size':
        var P = x.H.inner; if (q.entry) P = P.filter(function (d) { return d.entry; }); else if (q.room) { var f = P.filter(function (d) { return !d.entry && doorSay(d, 'en').indexOf(q.room) >= 0; }); if (f.length) P = f; }
        out.text = es ? 'Paso libre con la puerta abierta, según el plano. Confírmalo con cinta:' : 'Clear way with the door open, as read from the plan. Check it with a tape:'; out.list = P.map(function (d) { return cap(doorSay(d, L)) + ': ' + len(d.clear, L, u) + (es ? ' libres' : ' clear') + '.'; }); return out;
      case 'room_size':
        var Q = x.H.rooms, k = q.room && Q.filter(function (r) { return roomName(r.name, 'en').indexOf(q.room) >= 0 || r.name.toLowerCase().indexOf(q.room) >= 0; }); if (k && k.length) Q = k;
        out.text = es ? 'Medidas leídas del plano:' : 'Sizes read from the plan:'; out.list = Q.map(function (r) { var X = r.poly.map(function (p) { return p[0]; }), Y = r.poly.map(function (p) { return p[1]; }), w = Math.max.apply(0, X) - Math.min.apply(0, X), h = Math.max.apply(0, Y) - Math.min.apply(0, Y), D = function (v) { return es ? v.toFixed(2).replace('.', ',') : v.toFixed(2); };
          var name = r.name.split('/').map(function (p) { return roomName(p, L).replace(/^(la|el|the) /, ''); }).join(' / '); return cap(name) + ': ' + (u === 'in' ? len(w, L, u) + ' × ' + len(h, L, u) : D(w) + ' × ' + D(h) + ' m') + (r.area ? (u === 'in' ? ', ' + Math.round(r.area * 10.764) + ' sq ft.' : ', ' + D(r.area) + ' m².') : '.'); }); return out;
      case 'order':
        var O = R.filter(function (r) { return r.status !== 'no'; }).sort(function (a, b) { return a.n - b.n; });
        out.text = (x.mine ? '' : es ? 'Con las cosas de ejemplo. ' : 'With the sample things. ') + (es ? 'En este orden ninguna le tapa el paso a la siguiente:' : 'In this order no piece blocks the next one:'); out.steps = O.map(function (r) { return cap(one(r)) + ', ' + (es ? al(roomName(r.room, L, r.it.kind)) : 'to ' + roomName(r.room, L, r.it.kind)) + '.'; }); return out;
      case 'summary':
        var no = R.filter(function (r) { return r.status === 'no'; }), ne = x.res && x.res.shut || [];
        out.text = (x.mine ? '' : es ? 'Con las cosas de ejemplo: ' : 'With the sample things: ') + (no.length ? (es ? 'entran ' + (R.length - no.length) + ' de ' + R.length + '. No entra' + (no.length > 1 ? 'n' : '') + ':' : (R.length - no.length) + ' of ' + R.length + ' get in. Not these:') : es ? 'entra todo.' : 'everything gets in.'); out.text = cap(out.text);
        out.list = no.map(function (r) { return cap(one(r)) + ': ' + low(why(r, L, u)); });
        var fx = function (k) { return R.filter(function (r) { return r.fix === k; }).map(function (r) { return one(r, true); }).join(', '); }, A2 = [], lg = fx('legs'), dr = fx('door');
        if (lg) A2.push(es ? 'Entra sin las patas: ' + lg + '.' : 'Gets in with its legs off: ' + lg + '.'); if (dr) A2.push(es ? 'Entra si se quita la hoja de la puerta: ' + dr + '.' : 'Gets in if a door leaf comes off: ' + dr + '.');
        if (ne.length) A2.push(es ? 'Ojo: con todo adentro ya no se puede entrar a ' + ne.map(function (n) { return roomName(n, L); }).join(' ni a ') + '.' : 'Careful: with all of it inside you cannot walk into ' + ne.map(function (n) { return roomName(n, L); }).join(' or ') + '.');
        out.after = A2.join(' ');
        if (!x.mine) out.chips.push(chip(L, 'things')); return out;
      case 'remove': out.act = r && x.mine ? 'remove' : ''; out.text = !q.kind ? (es ? '¿Cuál quito?' : 'Which one do I take out?') : !x.mine ? (es ? 'Esas son cosas de ejemplo. Escribe las tuyas y las reviso.' : 'Those are sample things. Enter yours and I will check them.') : r ? (es ? 'Listo, quité ' : 'Done, I took out ') + nm(r.it, L) + '.' : es ? 'Eso no está en tu lista.' : 'That is not on your list.'; if (!x.mine) out.chips.push(chip(L, 'things')); return out;
      case 'own_plan': out.text = x.own ? (es ? 'Ya estoy usando tu plano. Para cambiarlo, sube otro folleto en «New plan».' : 'I am already using your plan. To change it, add another brochure in “New plan”.') : es ? 'Ahora ves una casa de ejemplo. Sube la imagen o el PDF del folleto de tu apartamento (o pega el enlace) en el panel del plano, y reviso tus cosas ahí.' : 'This is a sample home. Add the picture or PDF of your apartment brochure (or paste its link) in the plan panel, and I will check your things there.'; return out;
      case 'help': out.text = es ? 'Te ayudo con la mudanza: si tus muebles y electrodomésticos entran, cómo girarlos, dónde quedan y qué medir. Pregúntame, por ejemplo:' : 'I help with the move: whether your furniture and appliances get in, how to turn them, where they go and what to measure. Ask me, for example:'; out.chips = (es ? ['¿Cómo giro mi sofá para que entre?', '¿Cabe una nevera de 80 cm?', '¿En qué orden entro las cosas?'] : ['How do I turn my sofa to get it in?', 'Does a 32 in fridge fit?', 'In what order do I bring things in?']).map(function (t) { return { t: t, k: 'say', say: t }; }); return out;
    }
    out.none = true; out.text = es ? 'No entendí bien. Puedo ayudarte con tus muebles, sus medidas y cómo entrarlos. Prueba así:' : 'I did not get that. I can help with your furniture, its sizes and how to get it in. Try this:'; out.chips = answer('help', q, x, L).chips; return out;
  }

  // ---------- without the model: key words, in order ----------
  var RULES = [
    ['remove', /\b(quita|quite|elimina|borra|saca|remove|delete|take out|forget)\b(?!.*(patas|puerta|legs|door))/], ['made', /a (la )?medida|made to measure|make it to measure|custom|carpinter/],
    ['max_size', /mas grande|maxim|hasta que (tamano|medida)|que tan (grande|largo|ancho)|how (big|large|long|wide) (a|can|of)|largest|biggest|longest|\bmax\b|que tamano de/],
    ['order', /orden\b|que (entro|meto|subo) primero|primero|\border\b|first/], ['take_apart', /desarm|desmont|patas|take .*apart|disassembl|legs|dismantl|off its hinges/],
    ['way_up', /ascensor|elevador|escalera|pasillo|elevator|\blift\b|stairs|staircase|hallway|\bhall\b/], ['measure', /que (debo |tengo que |hay que )?(medir|mido)|what .*measure|como (se )?mid|how .*measure/],
    ['door_size', /(mide|ancho|medida|wide|width|size|big).*(puerta|door)|(puerta|door).*(mide|ancho|wide|width|size|big)/], ['room_size', /(mide|area|metros|medidas|big|size|square).*(sala|alcoba|cuarto|cocina|habitacion|apartamento|bano|bedroom|room|kitchen|apartment)/],
    ['other_spot', /otr[oa] (lugar|sitio|lado|parte|pared|cuarto)|another (spot|place|wall)|somewhere else|elsewhere/], ['why_not', /por ?que no|why (not|doesn|won|can)|donde se (atasca|atora|traba)|stuck/],
    ['how_in', /como (lo |la )?(giro|gira|entro|entra|meto|meter|paso|pasar|subo|volteo|hago|muevo|hacer)|how (do|can|should|to)|girar|turn|rotate|pivot|voltear|instruc|steps|pasos/], ['where', /donde|where/],
    ['summary', /todo|everything|\ball\b|que no (cabe|entra)|resumen|summary/], ['play', /muestra|ver |video|show|play|animac|otra vez|again/], ['own_plan', /mi (propio )?(plano|folleto|apartamento)|my (own )?(plan|brochure|apartment|floor)/],
    ['fits', /cabe|entra|pasa|quep|fit|get in|go(es)? (in|through)|sirve/], ['help', /ayuda|help|que (puedes|haces)|what can you|^(hola|hi|hello|hey)\b/]
  ];
  function rules(text) { var n = norm(text), h = RULES.filter(function (r) { return r[1].test(n); })[0]; return h ? h[0] : ''; }
  function langOf(text) { var n = ' ' + norm(text).replace(/[^a-z]+/g, ' ') + ' ', c = function (w) { return n.split(new RegExp(' (?:' + w + ')(?= )')).length - 1; }; if (/[¿¡ñ]/.test(text)) return 'es'; var s = c('el|la|los|las|de|mi|mis|que|como|para|un|una|por|en|cabe|entra|sofa cama|nevera|cama|puerta|es|no se|y|se|cuanto|cual|donde|hola|lo|al|del|con|todo'), e = c('the|my|a|an|do|does|how|what|is|can|to|in|it|fit|will|of|where|which|i|bed|fridge|door|hi|hello|and|through|get|with|everything'); return s > e ? 'es' : e > s ? 'en' : ''; }

  var LABEL = { how_in: ['Cómo entrarlo', 'How to get it in'], fits: ['Si cabe', 'Whether it fits'], max_size: ['El tamaño máximo', 'The largest size'], why_not: ['Por qué no entra', 'Why it does not get in'], where: ['Dónde queda', 'Where it goes'], other_spot: ['Ponerlo en otro lugar', 'Another spot'], take_apart: ['Qué se desarma', 'What comes apart'], measure: ['Qué medir', 'What to measure'], way_up: ['Ascensor y escalera', 'Elevator and stairs'], door_size: ['Medidas de las puertas', 'Door sizes'], room_size: ['Medidas de los espacios', 'Room sizes'], order: ['En qué orden entrar todo', 'The order to bring things in'], summary: ['Si entra todo', 'Whether everything gets in'], made: ['Hacerlo a la medida', 'Make it to measure'], play: ['Verlo en 3D', 'See it in 3D'], own_plan: ['Usar mi plano', 'Use my plan'], remove: ['Quitar un mueble', 'Take a piece out'], help: ['Qué puedes hacer', 'What you can do'] };
  var API = { parse: parse, steps: steps, answer: answer, rules: rules, langOf: langOf, find: find, nm: nm, of: of, size: size, len: len, why: why, verdict: verdict, to: function (r, L) { return L === 'es' ? al(roomName(r.room, L, r.it.kind)) : 'to ' + roomName(r.room, L, r.it.kind); }, norm: norm, cap: cap, chip: chip, LABEL: LABEL, THINGS: THINGS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ZMCMoveSay = API;
})(typeof self !== 'undefined' ? self : this);
