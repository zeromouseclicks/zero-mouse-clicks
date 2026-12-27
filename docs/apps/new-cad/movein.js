/* New CAD · move-in simulator, the geometry. No drawing here: movein-view.js shows what this file finds.
   Every piece is a solid box carried upright on the floor in one of three poses (as it stands, on its back, on its end).
   The way in is searched over position, angle and pose together: a 4 cm grid, turns of 3°, against the walls, the door
   frames, the open leaves, the lintels, the ceiling and whatever is already inside. If there is a way, the search finds the
   movements; if there is none, it says where the piece stops and by how much. Runs in a Web Worker; the same file loads
   in the page (window.ZMCMove) and in Node for the tests (bench/movein.test.js). */
(function (root) {
  'use strict';
  var STEP = 0.04, NT = 60, DEG = Math.PI / 60, EPS = 0.001;      // grid (m), headings over 180°, 3° each, contact tolerance
  var LEAF_T = 0.04, STOP = 0.015, HEAD = 0.02, BIG = 1e9;
  var LANDING_OPEN = 3.4;                                         // m of free floor in front of the door when the hall is not known

  // ---------- small geometry ----------
  function rect(x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
  function boxAt(x, y, u, v, th) {                                // u along the heading, v across it
    var c = Math.cos(th), s = Math.sin(th), a = u / 2, b = v / 2;
    return [[-a, -b], [a, -b], [a, b], [-a, b]].map(function (q) { return [x + q[0] * c - q[1] * s, y + q[0] * s + q[1] * c]; });
  }
  function inPoly(x, y, P) {
    var c = false;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++)
      if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    return c;
  }
  function overlap(A, B, eps) {                                   // separating axes of two convex polygons; eps = overlap forgiven
    for (var k = 0; k < 2; k++) {
      var P = k ? B : A;
      for (var i = 0; i < P.length; i++) {
        var q = P[(i + 1) % P.length], nx = q[1] - P[i][1], ny = P[i][0] - q[0], L = Math.hypot(nx, ny); if (L < 1e-9) continue;
        var a0 = BIG, a1 = -BIG, b0 = BIG, b1 = -BIG, j, d;
        for (j = 0; j < A.length; j++) { d = (A[j][0] * nx + A[j][1] * ny) / L; if (d < a0) a0 = d; if (d > a1) a1 = d; }
        for (j = 0; j < B.length; j++) { d = (B[j][0] * nx + B[j][1] * ny) / L; if (d < b0) b0 = d; if (d > b1) b1 = d; }
        if (a1 - eps <= b0 || b1 - eps <= a0) return false;
      }
    }
    return true;
  }
  function hull(P) {
    P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var x = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }, L = [], U = [];
    P.forEach(function (p) { while (L.length > 1 && x(L[L.length - 2], L[L.length - 1], p) <= 0) L.pop(); L.push(p); });
    P.reverse().forEach(function (p) { while (U.length > 1 && x(U[U.length - 2], U[U.length - 1], p) <= 0) U.pop(); U.push(p); });
    return L.slice(0, -1).concat(U.slice(0, -1));
  }
  function lower(A, v) { var lo = 0, hi = A.length; while (lo < hi) { var m = (lo + hi) >> 1; if (A[m] < v) lo = m + 1; else hi = m; } return lo; }
  // mark every grid point strictly inside a convex polygon
  function fill(P, W, out, off) {
    var y0 = BIG, y1 = -BIG, n = P.length, i;
    for (i = 0; i < n; i++) { if (P[i][1] < y0) y0 = P[i][1]; if (P[i][1] > y1) y1 = P[i][1]; }
    for (var j = lower(W.ys, y0 + 1e-9); j < W.ny && W.ys[j] < y1 - 1e-9; j++) {
      var y = W.ys[j], a = BIG, b = -BIG;
      for (i = 0; i < n; i++) {
        var p = P[i], q = P[(i + 1) % n];
        if ((p[1] <= y && q[1] >= y) || (q[1] <= y && p[1] >= y)) {
          if (Math.abs(q[1] - p[1]) < 1e-12) { a = Math.min(a, p[0], q[0]); b = Math.max(b, p[0], q[0]); }
          else { var x = p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1]); if (x < a) a = x; if (x > b) b = x; }
        }
      }
      for (var c = lower(W.xs, a + 1e-9); c < W.nx && W.xs[c] < b - 1e-9; c++) out[off + j * W.nx + c] = 1;
    }
  }

  // ---------- the world a piece moves in ----------
  // o: { x0, y0, x1, y1, lines: { x: [], y: [] }, free: [polygons its middle may be in], solids: [polygons], lintels: [{ p, h }], ceil }
  function World(o) {
    var mk = function (a, b, keep) {
      var n = Math.ceil((b - a) / STEP) + 1, A = new Float64Array(n); for (var i = 0; i < n; i++) A[i] = a + i * STEP;
      keep.forEach(function (v) { var k = Math.round((v - a) / STEP); if (k > 0 && k < n - 1) A[k] = v; });   // the middle of every door is on the grid
      return A;
    };
    this.xs = mk(o.x0, o.x1, o.lines.x); this.ys = mk(o.y0, o.y1, o.lines.y);
    this.nx = this.xs.length; this.ny = this.ys.length; this.n = this.nx * this.ny;
    this.solids = o.solids; this.lintels = o.lintels || []; this.ceil = o.ceil; this.soft = !!o.soft;
    this.free = new Uint8Array(this.n);
    for (var i = 0; i < o.free.length; i++) fillAny(o.free[i], this);
  }
  function fillAny(P, W) {                                        // any simple polygon (rooms can be L-shaped)
    for (var j = 0; j < W.ny; j++) for (var i = 0; i < W.nx; i++) if (!W.free[j * W.nx + i] && inPoly(W.xs[i], W.ys[j], P)) W.free[j * W.nx + i] = 1;
  }
  World.prototype.cell = function (x, y) {
    var i = Math.max(0, Math.min(this.nx - 1, Math.round((x - this.xs[0]) / STEP))), j = Math.max(0, Math.min(this.ny - 1, Math.round((y - this.ys[0]) / STEP)));
    return j * this.nx + i;
  };

  // the three ways of carrying a box: u along the heading, v across, z up
  function poses(d) { return [{ u: d.w, v: d.d, z: d.h, name: 'as it stands' }, { u: d.w, v: d.h, z: d.d, name: 'on its back' }, { u: d.h, v: d.d, z: d.w, name: 'on its end' }]; }

  // configuration space: for every pose and heading, the points where the middle of the piece cannot be
  function cspace(W, ps, extra) {
    var N = W.n, B = new Uint8Array(3 * NT * N), U = W.soft ? null : new Uint8Array(3 * NT * N), any = new Uint8Array(N);
    var solids = extra && extra.length ? W.solids.concat(extra) : W.solids;
    ps.forEach(function (q, p) {
      if (q.z > W.ceil - 0.01) { B.fill(1, p * NT * N, (p + 1) * NT * N); return; }
      for (var t = 0; t < NT; t++) {
        var off = (p * NT + t) * N, K = boxAt(0, 0, q.u - 2 * EPS, q.v - 2 * EPS, t * DEG);
        var grow = function (P) { var S = []; P.forEach(function (a) { K.forEach(function (b) { S.push([a[0] + b[0], a[1] + b[1]]); }); }); return hull(S); };
        solids.forEach(function (P) { fill(grow(P), W, B, off); });
        W.lintels.forEach(function (l) { if (q.z > l.h - HEAD + 1e-9) fill(grow(l.p), W, B, off); else if (U) fill(grow(l.p), W, U, off); });
        for (var c = 0; c < N; c++) { if (!W.free[c]) B[off + c] = 1; else if (!B[off + c]) any[c] = 1; }
      }
    });
    return { B: B, U: U, any: any };
  }
  // walking distance to the goal for a point, in tenths of a cell
  function field(W, ok, cells) {
    var D = new Uint16Array(W.n).fill(65535), Q = [[]], nx = W.nx; cells.forEach(function (c) { if (ok[c] && D[c]) { D[c] = 0; Q[0].push(c); } });
    var dc = [1, -1, nx, -nx, nx + 1, nx - 1, -nx + 1, -nx - 1];
    for (var d = 0; d < Q.length; d++) {
      var b = Q[d]; if (!b) continue;
      for (var k = 0; k < b.length; k++) {
        var c = b[k]; if (D[c] !== d) continue; var x = c % nx;
        for (var m = 0; m < 8; m++) {
          var e = c + dc[m], ex = e % nx; if (e < 0 || e >= W.n || Math.abs(ex - x) > 1 || !ok[e]) continue;
          var g = d + (m < 4 ? 10 : 14); if (g < D[e] && g < 65000) { D[e] = g; (Q[g] || (Q[g] = [])).push(e); }
        }
      }
      Q[d] = null;
    }
    return D;
  }

  // A* over position, heading and pose. starts: [{ x, y, t, p, g }]; goal(p, t, c) says if a state is home
  function search(W, dims, opt) {
    var ps = poses(dims), C = cspace(W, ps, opt.extra), B = C.B, U = C.U, N = W.n, nx = W.nx, PT = NT * N;
    var H = field(W, C.any, opt.goalCells), G = new Uint16Array(3 * PT).fill(65535), From = new Uint8Array(3 * PT), Done = new Uint8Array(3 * PT);
    // no way through for any pose: look around anyway, to find out how far it gets
    if (!opt.starts.some(function (q) { return H[W.cell(q.x, q.y)] < 65535; })) H = opt.D0;
    var Q = [], top = BIG, last = 0, lay = opt.lay || 0;
    var push = function (s, f) { (Q[f] || (Q[f] = [])).push(s); if (f < top) top = f; if (f > last) last = f; };
    var DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1], cost = new Uint8Array(NT * 8), t, m;
    for (t = 0; t < NT; t++) for (m = 0; m < 8; m++) {            // people carry a long thing lengthwise: sideways costs a little more
      var L = m < 4 ? 10 : 14, a = Math.atan2(DY[m], DX[m]) - t * DEG; cost[t * 8 + m] = Math.round(L * (1 + 0.5 * Math.abs(Math.sin(a))));
    }
    // changing pose: tilt about the edge of the box that stays put. sh: the side shared by both, turn: the heading changes frame
    var tilts = [];
    [[0, 1, 'v', 'v', 0], [0, 2, 'u', 'u', 0], [1, 2, 'u', 'v', 30]].forEach(function (r) {
      var A = ps[r[0]], Z = ps[r[1]], la = A[r[2]], lz = Z[r[3]], up = Math.hypot(la, lz);
      if (up > W.ceil - 0.01) return;                             // the diagonal hits the ceiling: it cannot be tilted here
      tilts.push([r[0], r[1], r[2], la, lz, r[4], up], [r[1], r[0], r[3], lz, la, -r[4], up]);
    });
    var hits = 0;
    opt.starts.forEach(function (q) {
      var c = W.cell(q.x, q.y), s = q.p * PT + q.t * N + c; if (B[s]) return; hits++;
      var g = q.g || 0; if (g < G[s]) { G[s] = g; From[s] = 255; if (H[c] < 65535) push(s, g + H[c]); }
    });
    var end = -1, seen = 0;
    outer:
    for (var f = top === BIG ? 0 : top; f <= last; f++) {
      var b = Q[f]; if (!b) continue;
      for (var k = 0; k < b.length; k++) {
        var s = b[k], p = (s / PT) | 0, r = s - p * PT; t = (r / N) | 0; var c = r - t * N, g = G[s];
        if (g + H[c] > f || Done[s]) continue; Done[s] = 1;
        seen++;
        if (opt.goal(p, t, c)) { end = s; break outer; }
        var x = c % nx, e, s2, g2;
        for (m = 0; m < 8; m++) {
          e = c + DX[m] + DY[m] * nx; if (e < 0 || e >= N) continue; var ex = x + DX[m]; if (ex < 0 || ex >= nx) continue;
          s2 = s - c + e; if (B[s2] || H[e] === 65535) continue;
          g2 = g + cost[t * 8 + m]; if (g2 < G[s2]) { G[s2] = g2; From[s2] = m + 1; push(s2, Math.max(f, g2 + H[e])); }
        }
        for (m = 0; m < 2; m++) {
          var t2 = (t + (m ? NT - 1 : 1)) % NT; s2 = p * PT + t2 * N + c; if (B[s2]) continue;
          g2 = g + 5; if (g2 < G[s2]) { G[s2] = g2; From[s2] = 9 + m; push(s2, g2 + H[c]); }
        }
        for (m = 0; m < tilts.length; m++) {
          var T = tilts[m]; if (T[0] !== p) continue;
          if (U && U[s]) continue;                                // not under a lintel
          var th = t * DEG + (T[2] === 'v' ? Math.PI / 2 : 0), sh = (T[3] - T[4]) / 2;
          for (var sg = -1; sg < 2; sg += 2) {
            var c2 = W.cell(W.xs[x] + sg * sh * Math.cos(th), W.ys[(c / nx) | 0] + sg * sh * Math.sin(th));
            s2 = T[1] * PT + ((t + T[5] + NT) % NT) * N + c2; if (B[s2] || (U && U[s2]) || H[c2] === 65535) continue;
            g2 = g + 260 + (T[1] ? lay : 0); if (g2 < G[s2]) { G[s2] = g2; From[s2] = 11 + m * 2 + (sg > 0 ? 1 : 0); push(s2, Math.max(f, g2 + H[c2])); }
          }
        }
      }
      Q[f] = null;
    }
    // walk back from the end, or from the reached state nearest to the goal
    if (end < 0) {
      var D0 = opt.D0, best = BIG;
      for (var z = 0; z < 3 * PT; z++) if (G[z] !== 65535) { var v = D0[z % N] * 8 + (G[z] >> 6); if (v < best) { best = v; end = z; } }
      var near = end < 0 ? null : trace(end);
      return { ok: false, path: near, at: end < 0 ? null : end % N, started: hits > 0, seen: seen, inRoom: function (test) {
        var out = [0, 0, 0]; for (var p = 0; p < 3; p++) for (var t = 0; t < NT; t++) for (var c = 0; c < N; c++) if (G[(p * NT + t) * N + c] !== 65535 && test(c)) out[p]++; return out; } };
    }
    return { ok: true, path: trace(end), seen: seen };
    function trace(s) {
      var out = [], guard = 0;
      while (guard++ < 20000) {
        var p = (s / PT) | 0, r = s - p * PT, t = (r / N) | 0, c = r - t * N, k = From[s];
        out.push({ x: W.xs[c % nx], y: W.ys[(c / nx) | 0], t: t, p: p });
        if (k === 255 || !k) break;
        if (k <= 8) s -= DX[k - 1] + DY[k - 1] * nx;
        else if (k <= 10) s = p * PT + ((t + (k === 9 ? NT - 1 : 1)) % NT) * N + c;
        else {
          var T = tilts[(k - 11) >> 1], sg = (k - 11) & 1 ? 1 : -1, t0 = (t - T[5] + NT) % NT, th = t0 * DEG + (T[2] === 'v' ? Math.PI / 2 : 0), sh = (T[3] - T[4]) / 2;
          // the tilt snapped to the grid: look for the state it came from around the exact point
          var bx = W.xs[c % nx] - sg * sh * Math.cos(th), by = W.ys[(c / nx) | 0] - sg * sh * Math.sin(th), base = T[0] * PT + t0 * N, got = -1, gd = 65535;
          for (var j = -2; j <= 2; j++) for (var i = -2; i <= 2; i++) {
            var cc = W.cell(bx + i * STEP, by + j * STEP), q = base + cc; if (G[q] === 65535 || G[q] > G[s] || G[q] >= gd) continue;
            if (W.cell(W.xs[cc % nx] + sg * sh * Math.cos(th), W.ys[(cc / nx) | 0] + sg * sh * Math.sin(th)) === c) { got = q; gd = G[q]; }
          }
          if (got < 0) break; s = got;
        }
      }
      return out.reverse();
    }
  }

  // ---------- a path people would walk: straighten what can be straight, then say it in metres and radians ----------
  function smooth(W, dims, path, extra) {
    var ps = poses(dims), solids = W.solids.concat(extra || []), out = [], i = 0;
    var bad = function (q, p) {
      var F = boxAt(q[0], q[1], ps[p].u, ps[p].v, q[2]), k;
      for (k = 0; k < solids.length; k++) if (overlap(F, solids[k], 0.012)) return true;
      for (k = 0; k < W.lintels.length; k++) if (ps[p].z > W.lintels[k].h - HEAD + 1e-9 && overlap(F, W.lintels[k].p, 0.012)) return true;
      return !W.free[W.cell(q[0], q[1])];
    };
    var clear = function (a, b, p) {
      var n = Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03, Math.abs(b[2] - a[2]) / 0.03));
      for (var k = 1; k < n; k++) { var f = k / n; if (bad([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], p)) return false; }
      return true;
    };
    while (i < path.length) {
      var j = i, run = [], th = path[i].t * DEG; while (j < path.length && path[j].p === path[i].p) {
        if (j > i) { var d = path[j].t - path[j - 1].t; if (d > NT / 2) d -= NT; if (d < -NT / 2) d += NT; th += d * DEG; }
        run.push([path[j].x, path[j].y, th]); j++;
      }
      var keep = [run[0]], a = 0, p = path[i].p;
      while (a < run.length - 1) {
        var b = run.length - 1; while (b > a + 1 && !clear(run[a], run[b], p)) b = b - Math.max(1, (b - a) >> 3);
        keep.push(run[b]); a = b;
      }
      out.push({ p: p, u: ps[p].u, v: ps[p].v, z: ps[p].z, pts: keep.map(function (q) { return q.map(function (n) { return Math.round(n * 1e4) / 1e4; }); }) });
      i = j;
    }
    return out;
  }

  // ---------- the apartment ----------
  function roomAt(sc, x, y) { for (var i = 0; i < sc.rooms.length; i++) if (sc.rooms[i].poly && inPoly(x, y, sc.rooms[i].poly)) return sc.rooms[i]; return null; }
  function cap(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(); }
  function doors(sc) {
    var out = [];
    sc.ops.forEach(function (o) {
      if (o.k !== 'door') return;
      var h = o.o === 'h', a = h ? o.b[0] : o.b[1], b = h ? o.b[2] : o.b[3], m = h ? (o.b[1] + o.b[3]) / 2 : (o.b[0] + o.b[2]) / 2, c = (a + b) / 2, e = 0.55, T = sc.t || 0.15;
      var plus = h ? roomAt(sc, c, m + e) : roomAt(sc, m + e, c), minus = h ? roomAt(sc, c, m - e) : roomAt(sc, m - e, c);
      var swing = !o.s || !/sliding|opening/.test(o.s), w = b - a;
      out.push({ h: h, a: a, b: b, m: m, c: h ? [c, m] : [m, c], w: w, t: Math.max(T, h ? o.b[3] - o.b[1] : o.b[2] - o.b[0]), plus: plus, minus: minus, swing: swing,
        side: swing ? o.sd || 0 : 0, hinge: o.hg == null ? -1 : o.hg, slide: /sliding/.test(o.s || ''),
        clear: Math.round((swing ? w - LEAF_T - 2 * STOP : /sliding/.test(o.s || '') ? w / 2 - 0.02 : w) * 1000) / 1000,
        entry: !!o.e, ext: !plus || !minus || !!plus.ext || !!minus.ext });
    });
    if (!out.some(function (d) { return d.entry; })) { var f = out.filter(function (d) { return d.ext && !(d.plus && d.plus.ext) && !(d.minus && d.minus.ext) && d.w < 1.4; })[0]; if (f) f.entry = true; }
    return out;
  }
  function P2(d, along, across) { return d.h ? [along, across] : [across, along]; }
  function R2(d, a0, m0, a1, m1) { return d.h ? rect(a0, m0, a1, m1) : rect(m0, a0, m1, a1); }
  // what a door puts in the way: its frame, its open leaf, and the lintel over it
  function doorSolids(d, off) {
    var T = d.t / 2 + 0.01, L, R, S = [], len = d.w;
    if (!d.swing) { if (d.slide) { S.push(R2(d, d.a, d.m - T, d.a + d.w / 2 + 0.02, d.m + T)); } return S; }
    if (off) { L = R = STOP; } else if (d.hinge < 0) { L = R = STOP + LEAF_T / 2; } else { L = d.hinge ? STOP : STOP + LEAF_T; R = d.hinge ? STOP + LEAF_T : STOP; }
    S.push(R2(d, d.a - 0.03, d.m - T, d.a + L, d.m + T), R2(d, d.b - R, d.m - T, d.b + 0.03, d.m + T));
    if (!off && d.hinge >= 0 && d.side) {                          // the leaf, open at 90°
      var x = d.hinge ? d.b - LEAF_T - STOP : d.a + STOP, f = d.m + d.side * d.t / 2;
      S.push(R2(d, x, Math.min(f, f + d.side * (len - 0.04)), x + LEAF_T, Math.max(f, f + d.side * (len - 0.04))));
    }
    return S;
  }
  var FIXED = /^(counter|toilet|lavatory|bathtub|shower|sink|cooktop|column)$/;

  function Home(sc, hall) {
    this.sc = sc; this.doors = doors(sc); this.entry = this.doors.filter(function (d) { return d.entry; })[0] || null;
    this.rooms = sc.rooms.filter(function (r) { return !r.ext && r.poly; }); this.ceil = sc.h || 2.45; this.dh = sc.door_h || 2.1; this.hall = hall || 0;
    var e = this.entry, W = sc.walls.map(function (w) { return rect(w[0], w[1], w[2], w[3]); }), me = this;
    sc.ops.forEach(function (o) { if (o.k !== 'door') W.push(rect(o.b[0], o.b[1], o.b[2], o.b[3])); });
    this.doors.forEach(function (d) { if (d.ext && !d.entry) W.push(R2(d, d.a, d.m - d.t / 2, d.b, d.m + d.t / 2)); });
    this.inner = this.doors.filter(function (d) { return !d.ext || d.entry; });
    this.setFurn(sc.furn || []); this.cut = [];
    this.free = this.rooms.map(function (r) { return r.poly; });
    this.inner.forEach(function (d) { me.free.push(R2(d, d.a, d.m - d.t / 2 - 0.12, d.b, d.m + d.t / 2 + 0.12)); });
    // walls and floors traced from a picture leave slivers between them: the middle of a piece may cross those
    var x0 = 0, y0 = 0, x1 = sc.W, y1 = sc.H; this.walls = W; this.land = null;
    if (e) {
      var s = e.plus && !e.plus.ext ? -1 : 1, depth = hall || LANDING_OPEN, f = e.m + s * e.t / 2, lo = 0.3, hi = 0.3, RUN = hall ? 2.3 : 1.4;
      var open = function (al) { return [0.15, 0.5].every(function (k) { var q = P2(e, al, f + s * k * Math.min(depth, 1.5)); return !roomAt(sc, q[0], q[1]); }); };
      while (lo < RUN && open(e.a - lo - 0.1)) lo += 0.1; while (hi < RUN && open(e.b + hi + 0.1)) hi += 0.1;
      var A = e.a - lo, Z = e.b + hi, far = f + s * depth, q = R2(e, A, Math.min(f, far), Z, Math.max(f, far));
      this.land = { side: s, face: f, a: A, b: Z, depth: depth, known: !!hall, poly: q };
      this.free.push(q);
      this.hallWalls = [R2(e, A, Math.min(f, f - s * 0.1), e.a, Math.max(f, f - s * 0.1)), R2(e, e.b, Math.min(f, f - s * 0.1), Z, Math.max(f, f - s * 0.1))];
      if (hall) this.hallWalls.push(R2(e, A, Math.min(far, far + s * 0.15), Z, Math.max(far, far + s * 0.15)));
      q.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    } else this.hallWalls = [];
    this.box = [x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1];
    this.lines = { x: this.inner.filter(function (d) { return d.h; }).map(mid), y: this.inner.filter(function (d) { return !d.h; }).map(mid) };
    function mid(d) { return (d.a + d.b) / 2 + (d.swing && d.hinge >= 0 ? (d.hinge ? -1 : 1) * LEAF_T / 2 : d.slide ? d.w / 4 : 0); }
  }
  Home.prototype.world = function (off) {
    var k = off ? 1 : 0, me = this; if (this.w[k]) return this.w[k];
    var S = this.walls.concat(this.hallWalls, this.fixed);
    this.inner.forEach(function (d) { S = S.concat(doorSolids(d, off)); });
    return (this.w[k] = new World({ x0: this.box[0], y0: this.box[1], x1: this.box[2], y1: this.box[3], lines: this.lines, free: this.free, solids: S, ceil: this.ceil,
      lintels: this.inner.map(function (d) { return { p: R2(d, d.a, d.m - d.t / 2, d.b, d.m + d.t / 2), h: me.dh }; }) }));
  };
  Home.prototype.starts = function (dims) {
    var L = this.land, e = this.entry, out = [], ps = poses(dims), along = e.h ? 0 : 30, across = e.h ? 30 : 0;
    ps.forEach(function (q, p) {
      var g = p * 40;
      if (L.known) {                                               // along the hall, from either end; or square to the door if the hall is deep
        [-1, 1].forEach(function (s) { for (var k = 0.35; k < 1.9; k += 0.15) { var al = s < 0 ? L.a + q.u / 2 + k - 0.3 : L.b - q.u / 2 - k + 0.3, c = P2(e, al, L.face + L.side * L.depth / 2); out.push({ x: c[0], y: c[1], t: along, p: p, g: g }); } });
      } else { var m = P2(e, (e.a + e.b) / 2, L.face + L.side * (q.u / 2 + 0.35)); out.push({ x: m[0], y: m[1], t: across, p: p, g: g }); }
    });
    return out;
  };

  // ---------- where each piece goes ----------
  // clear floor a piece needs in front of it to be used (m); any: from any one side
  var USE = { sofa: 0.45, armchair: 0.4, bed: 0.5, fridge: 0.75, washer: 0.65, wardrobe: 0.6, bookcase: 0.5, dresser: 0.7, desk: 0.6, piano: 0.7, dining_table: 0.6 };
  var ANY = { bed: 1, dining_table: 1, coffee_table: 1, fridge: 1 };
  var CUTS = /^(fridge|washer)$/, LEFT = 0.45;                      // pieces a counter makes room for, and the shortest counter worth leaving (m)
  function rank(it) { var s = { wardrobe: 6, bed: 5, fridge: 4.5, sofa: 4, piano: 4, washer: 3.5, dining_table: 3, tv_unit: 2.5, bookcase: 2.4, desk: 2.2, dresser: 2.1, armchair: 1.2, coffee_table: 1, nightstand: 0.8, chair: 0.4 }[it.kind]; return (s == null ? 2 : s) + it.w * it.d * 0.1; }

  Home.prototype.pickRoom = function (it) {
    var rooms = this.rooms, q = (it.room || '').toLowerCase().trim(), big = function (a, b) { return b.area - a.area; };
    var type = function (t) { return rooms.filter(function (r) { return r.type === t || (t === 'kitchen' && /kitch|cocina/i.test(r.name)) || (t === 'living' && /living|sala|dining/i.test(r.name)); }).sort(big); };
    if (q) {
      var hit = rooms.filter(function (r) { return r.name.toLowerCase() === q; })[0] || rooms.filter(function (r) { return r.name.toLowerCase().indexOf(q) >= 0; })[0]; if (hit) return hit;
      var n = (q.match(/\d+/) || [])[0], ty = [[/bed|alcoba|habitac|dormitor|cuarto|master/, 'bed'], [/living|sala|comedor|dining/, 'living'], [/kitchen|cocina/, 'kitchen'], [/bath|ba[ñn]o/, 'bath']].filter(function (k) { return k[0].test(q); })[0];
      if (ty) { var c = type(ty[1]); if (!c.length && ty[1] === 'kitchen') c = type('living'); if (n) c = c.filter(function (r) { return r.name.indexOf(n) >= 0; }).concat(c); if (c.length) return c[0]; }
    }
    var w = type(it.want || 'living'); if (!w.length) w = type('living'); if (!w.length) w = rooms.slice().sort(big);
    return w[0] || null;
  };
  Home.prototype.keepClear = function () {                         // swings and the way through every door
    if (this._kc) return this._kc; var out = [];
    this.inner.forEach(function (d) {
      out.push(R2(d, d.a + 0.02, d.m - d.t / 2 - 0.6, d.b - 0.02, d.m + d.t / 2 + 0.6));
      if (d.swing) (d.side ? [d.side] : d.entry ? [d.plus && !d.plus.ext ? 1 : -1] : [1, -1]).forEach(function (s) { var f = d.m + s * d.t / 2; out.push(R2(d, d.a, Math.min(f, f + s * d.w), d.b, Math.max(f, f + s * d.w))); });
    });
    return (this._kc = out);
  };
  function fbox(q, w, d) { return boxAt(q.x, q.y, w, d, q.a * Math.PI / 180); }
  // the clear strips a piece needs: its front, or each of its open sides
  function useZones(it, q) {
    var n = USE[it.kind]; if (!n) return []; var r = q.a * Math.PI / 180, F = function (dx, dy, w, d) { return boxAt(q.x + dx * Math.cos(r) - dy * Math.sin(r), q.y + dx * Math.sin(r) + dy * Math.cos(r), w, d, r); };
    var front = F(0, -(it.d + n) / 2, it.w * 0.9, n);
    if (it.kind === 'fridge') {                                    // its own door has to open a quarter turn: hung on either side, or as two leaves when wide
      if (it.w >= 0.8) return [F(0, -(it.d + 0.55) / 2, it.w * 0.9, 0.55)];
      return [-1, 1].map(function (s) { var P = [], X = s * it.w / 2, Y = -it.d / 2; P.push([X, Y]); for (var k = 0; k <= 6; k++) P.push([X - s * it.w * Math.cos(k * Math.PI / 12), Y - it.w * Math.sin(k * Math.PI / 12)]);
        return P.map(function (p) { return [q.x + p[0] * Math.cos(r) - p[1] * Math.sin(r), q.y + p[0] * Math.sin(r) + p[1] * Math.cos(r)]; }); });
    }
    if (!ANY[it.kind]) return [front];
    return [F(-(it.w + n) / 2, 0, n, it.d * 0.7), F((it.w + n) / 2, 0, n, it.d * 0.7), front].concat(it.kind === 'dining_table' ? [F(0, (it.d + n) / 2, it.w * 0.9, n)] : []);
  }
  // the counters that would have to be shortened for a piece standing at F, or null if that would not leave a kitchen
  Home.prototype.cuts = function (F, room) {
    var me = this, out = [], ok = true;
    this.counters.forEach(function (c) {
      if (!overlap(F, c.box, 0.004)) return;
      if (!c.wall || !inPoly(c.f.x, c.f.y, room.poly)) { ok = false; return; }
      var r = (c.f.a || 0) * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r), T = F.map(function (p) { return (p[0] - c.f.x) * ux + (p[1] - c.f.y) * uy; });
      var t0 = Math.min.apply(0, T) - 0.02, t1 = Math.max.apply(0, T) + 0.02, h = c.f.w / 2, low = t0 + h, high = h - t1, keep = Math.max(low, high);   // what is left on each side; only one side may stay
      if (Math.min(low, high) > 0.03 || keep < LEFT) { ok = false; return; }
      var n = low > high ? [-h, t0] : [t1, h], m = (n[0] + n[1]) / 2;
      me.riders.forEach(function (g) {                             // a sink or a cooktop slides along what is left of its counter
        if (g.on !== c.i) return; var q = me.furn[g.i], at = (q.x - c.f.x) * ux + (q.y - c.f.y) * uy, e = ((q.a || 0) - (c.f.a || 0)) * Math.PI / 180, half = (Math.abs(Math.cos(e)) * q.w + Math.abs(Math.sin(e)) * q.d) / 2 + 0.03;
        if (n[1] - n[0] < 2 * half) { ok = false; return; } var to = Math.max(n[0] + half, Math.min(n[1] - half, at)); if (Math.abs(to - at) > 0.3) { ok = false; return; } if (Math.abs(to - at) > 0.001) out.push({ i: g.i, was: q, now: Object.assign({}, q, { x: q.x + ux * (to - at), y: q.y + uy * (to - at) }), len: 0 });
      });
      out.push({ i: c.i, was: c.f, now: Object.assign({}, c.f, { x: c.f.x + ux * m, y: c.f.y + uy * m, w: n[1] - n[0] }), len: c.f.w - (n[1] - n[0]) });
    });
    return ok ? out : null;
  };
  Home.prototype.setFurn = function (furn) {
    var me = this; this.furn = furn; this.fixed = []; this.counters = []; this.riders = []; this.w = {}; this.w0 = null;
    furn.forEach(function (f, i) {
      if (!FIXED.test(f.k)) return; var b = boxAt(f.x, f.y, f.w, f.d, (f.a || 0) * Math.PI / 180), r = (f.a || 0) * Math.PI / 180;
      me.fixed.push(b); if (f.k !== 'counter') return;
      var room = me.rooms.filter(function (q) { return inPoly(f.x, f.y, q.poly); })[0];
      // against a wall: one of its long sides runs along the edge of the room
      var wall = room && [-1, 1].some(function (s) { return [-0.35, 0.35].every(function (k) { return edge(room.poly, f.x + k * f.w * Math.cos(r) - s * f.d / 2 * Math.sin(r), f.y + k * f.w * Math.sin(r) + s * f.d / 2 * Math.cos(r)) < 0.12; }); });
      me.counters.push({ i: i, f: f, box: b, wall: !!wall });
    });
    furn.forEach(function (f, i) { if (!/^(sink|cooktop)$/.test(f.k)) return; var c = me.counters.filter(function (q) { return inPoly(f.x, f.y, q.box); })[0]; if (c) me.riders.push({ i: i, on: c.i, box: boxAt(f.x, f.y, f.w, f.d, (f.a || 0) * Math.PI / 180) }); });
  };
  Home.prototype.spots = function (it, room, placed) {
    var sc = this.sc, P = room.poly, me = this, keep = this.keepClear(), kit = CUTS.test(it.kind), box = this.counters.map(function (c) { return c.box; }), out = [];
    var taken = placed.map(function (p) { return p.box; }).concat(kit ? this.fixed.filter(function (b, i) { return box.indexOf(b) < 0 && !me.riders.some(function (g) { return String(g.box) === String(b); }); }) : this.fixed);
    var wins = sc.ops.filter(function (o) { return o.k !== 'door' || (o.b[2] - o.b[0] > 1.4 || o.b[3] - o.b[1] > 1.4); });
    var same = (sc.furn || []).filter(function (f) { return f.k === it.kind && inPoly(f.x, f.y, P); });
    var by = function (k) { return placed.filter(function (p) { return p.it.kind === k && p.room === room; })[0]; }, sofa = by('sofa'), bed = by('bed'), table = by('dining_table');
    var kitchen = this.counters.map(function (c) { return c.f; }).filter(function (f) { return inPoly(f.x, f.y, P); }), wall = kitchen.filter(function (f) { return me.counters.some(function (c) { return c.f === f && c.wall; }); }), run = wall.length ? wall : kitchen;
    var ways = this.inner.filter(function (d) { return !d.entry && (d.plus === room || d.minus === room); }).map(function (d) { return R2(d, d.a - 0.3, d.m - 0.8, d.b + 0.3, d.m + 0.8); });      // beside the door of another room
    var corners = function (F) { return F.every(function (p) { return inPoly(p[0], p[1], P) || edge(P, p[0], p[1]) < 0.03; }); };
    var add = function (x, y, a, s) {
      var F = boxAt(x, y, it.w, it.d, a * Math.PI / 180); if (!corners(F)) return;
      var i; for (i = 0; i < me.walls.length; i++) if (overlap(F, me.walls[i], 0.012)) return;
      for (i = 0; i < taken.length; i++) if (overlap(F, taken[i], 0.004)) return;
      for (i = 0; i < keep.length; i++) if (overlap(F, keep[i], 0.01)) return;
      var cut = null, block = taken;
      if (kit) {
        cut = me.cuts(F, room); if (!cut) return;
        block = taken.concat(me.counters.map(function (c) { var k = cut.filter(function (q) { return q.i === c.i; })[0]; return k ? boxAt(k.now.x, k.now.y, k.now.w, k.now.d, (k.now.a || 0) * Math.PI / 180) : c.box; }));
        cut.forEach(function (q) { s += 0.6 * q.len; }); if (ways.some(function (w) { return overlap(F, w, 0.01); })) s += 12;
      }
      same.forEach(function (f) { s -= (it.kind === 'tv_unit' ? 14 : 5) * Math.exp(-Math.pow(Math.hypot(f.x - x, f.y - y) / 0.5, 2)) * ((((f.a || 0) - a) % 360 + 360) % 360 < 5 ? 1 : 0.5); });
      wins.forEach(function (o) { if (o.k === 'door' && it.kind !== 'chair' && overlap(boxAt(x, y, it.w, it.d + 0.5, a * Math.PI / 180), rect(o.b[0], o.b[1], o.b[2], o.b[3]), 0.05)) s += 8; });      // never across the way to the balcony
      if (it.h > (sc.sill || 0.9) + 0.05) wins.forEach(function (o) { var g = rect(o.b[0], o.b[1], o.b[2], o.b[3]), B = function (w) { return boxAt(x, y, w, it.d + 0.5, a * Math.PI / 180); }; if (overlap(B(it.w), g, 0.05)) s += overlap(B(it.w * 0.55), g, 0.01) ? 6 : 0.8; });
      var Z = useZones(it, { x: x, y: y, a: a }), ok = Z.map(function (z) { return corners(z) && !block.some(function (t, i) { return overlap(z, t, 0.02) && !(placed[i] && /coffee_table|chair/.test(placed[i].it.kind)); }); });
      if (Z.length && !(ANY[it.kind] ? ok.some(Boolean) : ok[0])) s += it.kind === 'fridge' ? 1 : 8; else if (it.kind === 'dining_table') s += ok.filter(function (v) { return !v; }).length * 1.5; else if (it.kind === 'bed' && !(ok[0] && ok[1]) && it.w > 1.2) s += 1.5;
      placed.forEach(function (p) { p.zones.forEach(function (z) { if (it.kind !== 'coffee_table' && it.kind !== 'chair' && it.kind !== 'nightstand' && overlap(F, z, 0.02)) s += ANY[p.it.kind] && p.it.kind !== 'fridge' ? 1.2 : 8; }); });
      out.push({ x: x, y: y, a: ((a % 360) + 360) % 360, s: s, cut: cut && cut.length ? cut : undefined, z: it.kind === 'fridge' && ok.some(Boolean) ? ok.indexOf(true) : -1, works: !Z.length || (ANY[it.kind] ? ok.some(Boolean) : ok[0]) });
    };
    if (it.kind === 'coffee_table' && sofa) { var f = Math.PI / 180 * sofa.spot.a, k = sofa.it.d / 2 + it.d / 2 + 0.38; add(sofa.spot.x + Math.sin(f) * k, sofa.spot.y - Math.cos(f) * k, sofa.spot.a, -20); }
    if (it.kind === 'nightstand' && bed) [-1, 1].forEach(function (sd) { var r = bed.spot.a * Math.PI / 180, dx = sd * (bed.it.w / 2 + it.w / 2 + 0.04), dy = bed.it.d / 2 - it.d / 2; add(bed.spot.x + dx * Math.cos(r) - dy * Math.sin(r), bed.spot.y + dx * Math.sin(r) + dy * Math.cos(r), bed.spot.a, -20 + sd); });
    if (it.kind === 'chair' && table) for (var c = 0; c < 4; c++) { var r2 = (table.spot.a + c * 90) * Math.PI / 180, q = (c % 2 ? table.it.w : table.it.d) / 2 + it.d / 2 - 0.12; add(table.spot.x - Math.sin(r2) * (q + 0.13), table.spot.y + Math.cos(r2) * (q + 0.13), table.spot.a + c * 90, -20 + c); }
    if (it.kind === 'dining_table' || it.kind === 'other' || it.kind === 'coffee_table') {      // free-standing
      var xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; }), x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
      for (var x = x0 + 0.3; x < x1; x += 0.15) for (var y = y0 + 0.3; y < y1; y += 0.15) [0, 90].forEach(function (a) { add(x, y, a, 3 + 0.15 * Math.abs(y - (y0 + y1) / 2) + (kitchen.length ? 0.35 * near(kitchen, x, y) : 0)); });
    }
    if (it.kind !== 'dining_table') P.forEach(function (p, i) {                                  // back to a wall
      var q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < it.w * 0.98 && L < 0.6) return;
      var ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, nx = -uy, ny = ux, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (!inPoly(mx + nx * 0.05, my + ny * 0.05, P)) { nx = -nx; ny = -ny; }
      var a = Math.round(Math.atan2(nx, -ny) * 180 / Math.PI), n = Math.max(1, Math.round((L - it.w) / (kit ? 0.03 : 0.06)));     // the front looks away from the wall
      for (var k = 0; k <= n; k++) {
        var al = it.w / 2 + 0.02 + (L - it.w - 0.04) * k / n, X = p[0] + ux * al + nx * (it.d / 2 + 0.03), Y = p[1] + uy * al + ny * (it.d / 2 + 0.03), end = Math.min(al, L - al) - it.w / 2, s = 0;
        if (it.kind === 'bed') s = 0.6 * Math.abs(al - L / 2) + (L < it.w + 0.6 ? 2 : 0) - 0.4 * doorDist(X, Y);
        else if (it.kind === 'sofa') s = 0.5 * end - 0.12 * L - 0.25 * doorDist(X, Y);
        else if (it.kind === 'tv_unit' && sofa) { var r = sofa.spot.a * Math.PI / 180, fx = Math.sin(r), fy = -Math.cos(r), dx = X - sofa.spot.x, dy = Y - sofa.spot.y, fr = dx * fx + dy * fy; s = 1.5 * Math.abs(dx * fy - dy * fx) + (fr < 1.6 ? 6 : 0) + (nx * fx + ny * fy > -0.9 ? 5 : 0) + 0.3 * Math.max(0, fr - 4); }
        else if (kit && kitchen.length) s = 5 * Math.max(0, near(run, X, Y) - Math.max(it.w, it.d) / 2 - 0.06);
        else if (it.kind === 'desk') { s = 1 + 0.5 * end; wins.forEach(function (o) { s = Math.min(s, 0.6 * Math.hypot((o.b[0] + o.b[2]) / 2 - X, (o.b[1] + o.b[3]) / 2 - Y)); }); }
        else s = 0.8 * end;
        add(X, Y, a, s);
      }
    });
    function near(L, x, y) { return Math.min.apply(0, L.map(function (f) { var b = boxAt(f.x, f.y, f.w, f.d, (f.a || 0) * Math.PI / 180); return Math.min(edge(b, x, y), 9); })); }
    function doorDist(x, y) { return Math.min(4, Math.min.apply(0, me.inner.filter(function (d) { return d.plus === room || d.minus === room; }).map(function (d) { return Math.hypot(d.c[0] - x, d.c[1] - y); }).concat([4]))); }
    out.sort(function (a, b) { return a.s - b.s; });
    return out;
  };
  function edge(P, x, y) {
    var m = BIG; for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      var ax = P[j][0], ay = P[j][1], dx = P[i][0] - ax, dy = P[i][1] - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); m = Math.min(m, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
    return m;
  }
  // where a person 55 cm wide can walk once the pieces are in
  Home.prototype.walk = function (boxes) {
    var W = this.world(true), b = new Uint8Array(W.n), R = 0.27, O = [], i; for (i = 0; i < 8; i++) O.push([R * Math.cos((i + 0.5) * Math.PI / 4), R * Math.sin((i + 0.5) * Math.PI / 4)]);
    var put = function (P, to) { var S = []; P.forEach(function (a) { O.forEach(function (q) { S.push([a[0] + q[0], a[1] + q[1]]); }); }); fill(hull(S), W, to, 0); };
    if (!this.w0) { this.w0 = new Uint8Array(W.n); W.solids.forEach(function (P) { put(P, this.w0); }, this); for (i = 0; i < W.n; i++) if (!W.free[i]) this.w0[i] = 1; }
    b.set(this.w0); boxes.forEach(function (P) { put(P, b); });
    var e = this.entry, s = this.land.side, q = P2(e, (e.a + e.b) / 2, this.land.face + s * 0.4), st = [W.cell(q[0], q[1])], seen = new Uint8Array(W.n), nx = W.nx; seen[st[0]] = 1;
    while (st.length) { var c = st.pop(); [c + 1, c - 1, c + nx, c - nx].forEach(function (n) { if (n >= 0 && n < W.n && !seen[n] && !b[n]) { seen[n] = 1; st.push(n); } }); }
    return { seen: seen, W: W };
  };
  Home.prototype.reach = function (w, P) { var W = w.W, n = 0, x0 = BIG, x1 = -BIG, y0 = BIG, y1 = -BIG; P.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    for (var j = lower(W.ys, y0); j < W.ny && W.ys[j] <= y1; j++) for (var i = lower(W.xs, x0); i < W.nx && W.xs[i] <= x1; i++) if (w.seen[j * W.nx + i] && inPoly(W.xs[i], W.ys[j], P)) n++; return n; };

  Home.prototype.arrange = function (items) {
    var me = this, placed = [], base = null, order = items.slice().sort(function (a, b) { return rank(b) - rank(a); });
    var blocked = function (list) {                                // rooms that could be walked into, and pieces that could be used, before
      var w = me.walk(list.map(function (p) { return p.box; }).filter(function (b, i) { return !/chair/.test(list[i].it.kind); })), n = 0;
      me.rooms.forEach(function (r) { if (!me.reach(w, r.poly)) n++; });
      list.forEach(function (p) { if (p.zones.length && !p.zones.some(function (z) { return me.reach(w, z); })) n++; });
      return n;
    };
    base = blocked([]);
    order.forEach(function (it) {
      var room = me.pickRoom(it), S = room ? me.spots(it, room, placed) : [], got = null, skip = it.alt || 0, used = [];
      for (var i = 0, tries = 0; i < S.length && tries < 60; i++) {
        var q = S[i]; if (used.some(function (u) { return u.a === q.a && Math.hypot(u.x - q.x, u.y - q.y) < Math.max(0.9, it.w * 0.75); })) continue;
        var p = { it: it, room: room, spot: q, box: fbox(q, it.w, it.d), zones: useZones(it, q).filter(function (z, k) { return !(q.z >= 0) || k === q.z; }) }; tries++;
        if (blocked(placed.concat([p])) > base) { if (!got) got = Object.assign(p, { jam: true }); continue; }
        used.push(q); got = p; if (skip-- > 0) continue; break;
      }
      if (got) {
        placed.push(got);
        if (got.spot.cut) { me.cut = me.cut.concat(got.spot.cut.map(function (c) { return { by: it.id, i: c.i, len: c.len }; })); me.setFurn(me.furn.map(function (f, i) { var c = got.spot.cut.filter(function (q) { return q.i === i; })[0]; return c ? c.now : f; })); delete got.spot.cut; base = blocked(placed); }
      }
      it._p = got; it._room = room;
    });
    return placed;
  };

  // ---------- one piece on its way ----------
  // beds and tables travel in parts: the mattress, the top. What travels is what has to pass
  function carried(it) { return it.kind === 'bed' && it.h > 0.3 ? { w: it.w, d: it.d, h: 0.25, part: 'mattress' } : { w: it.w, d: it.d, h: it.h, part: '' }; }
  Home.prototype.go = function (dims, p, others, off) {
    var W = this.world(off), q = p.spot, gt = Math.round(q.a / 3) % NT, ok = new Uint8Array(W.n), cells = [], me = this, i, j;
    for (j = 0; j < W.ny; j++) for (i = 0; i < W.nx; i++) if (Math.abs(W.xs[i] - q.x) <= 0.085 && Math.abs(W.ys[j] - q.y) <= 0.085) { ok[j * W.nx + i] = 1; cells.push(j * W.nx + i); }
    var D0 = (p.D0 = p.D0 || field(W, W.free, cells));
    var lay = p.it.kind === 'fridge' ? 900 : 0;
    var r = search(W, dims, { starts: this.starts(dims), goal: function (p, t, c) { return !p && t === gt && ok[c]; }, goalCells: cells, extra: others, D0: D0, lay: lay });
    if (r.path) { r.legs = smooth(W, dims, r.path, others); if (r.ok) { var L = r.legs[r.legs.length - 1].pts, z = L[L.length - 1], a = q.a * Math.PI / 180; a += Math.PI * Math.round((z[2] - a) / Math.PI); L.push([q.x, q.y, a]); } }
    return r;
  };
  Home.prototype.why = function (dims, p, r, off) {
    var W = this.world(off), D0 = p.D0, at = r.at, me = this, door = null;
    if (at == null) return { kind: 'hall' };
    // the next door on the walk from where it stopped to its place
    var c = at, nx = W.nx, guard = 0, spot = [W.xs[c % nx], W.ys[(c / nx) | 0]];
    while (D0[c] > 0 && D0[c] < 65535 && guard++ < 5000 && !door) {
      var b = c; [1, -1, nx, -nx, nx + 1, nx - 1, 1 - nx, -nx - 1].forEach(function (k) { if (D0[c + k] < D0[b]) b = c + k; }); if (b === c) break; c = b;
      var x = W.xs[c % nx], y = W.ys[(c / nx) | 0]; me.inner.forEach(function (d) { if (!door && inPoly(x, y, R2(d, d.a - 0.05, d.m - d.t / 2, d.b + 0.05, d.m + d.t / 2))) door = d; });
    }
    if (door) {
      var clear = off && door.swing ? door.w - 2 * STOP : door.clear, H = this.dh - HEAD, best = null, D = [dims.w, dims.d, dims.h];
      [[0, 1], [1, 0], [0, 2], [2, 0], [1, 2], [2, 1]].forEach(function (k) { var a = D[k[0]] - clear, b = D[k[1]] - H, v = Math.max(a, b); if (!best || v < best.over) best = { over: v, tall: b > a, have: b > a ? H : clear, need: b > a ? D[k[1]] : D[k[0]] }; });
      if (best.over > 0) return { kind: 'size', door: door, over: best.over, tall: best.tall, have: best.have, need: best.need, at: door.c };
      return { kind: 'turn', door: door, clear: clear, at: door.c };
    }
    var inR = r.inRoom(function (c) { return inPoly(W.xs[c % nx], W.ys[(c / nx) | 0], p.room.poly); });
    if (!inR[0] && (inR[1] || inR[2])) return { kind: 'stand', at: spot, diag: Math.min(Math.hypot(dims.h, dims.d), Math.hypot(dims.h, dims.w)), ceil: this.ceil };
    return { kind: 'space', at: spot };
  };

  // ---------- the building: lift and stairs, before the front door ----------
  function rectIn(a, b, W, D) { for (var k = 0; k <= 90; k += 1) { var r = k * Math.PI / 180; if (a * Math.cos(r) + b * Math.sin(r) <= W + 1e-9 && a * Math.sin(r) + b * Math.cos(r) <= D + 1e-9) return true; } return false; }
  function lift(d, L) {                                            // through the lift door, then inside with the doors shut, leaning if it has to
    var D = [d.w, d.d, d.h], best = -BIG, ok = false;
    [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].forEach(function (k) {
      var p = D[k[0]], q = D[k[1]], r = D[k[2]]; if (p > L.dw - 0.01) return;
      for (var a = 0; a <= 90; a += 2) { var f = a * Math.PI / 180, E = r * Math.cos(f) + q * Math.sin(f), V = r * Math.sin(f) + q * Math.cos(f); if (V <= Math.min(L.dh, L.ch) - 0.01 && rectIn(E, p, L.cw, L.cd)) ok = true; }
    });
    return ok;
  }
  // two flights side by side and a landing as deep as the flight is wide: can it get round?
  function stairs(d, s) {
    var g = 0.1, L = 3, W = new World({ x0: -0.1, y0: -L, x1: 2 * s + g + 0.1, y1: s + 0.1, lines: { x: [s / 2, 1.5 * s + g], y: [s / 2] }, soft: true,
      free: [rect(0, -L, 2 * s + g, s)], ceil: 2.4, solids: [rect(-0.3, -L - 3, 0, s + 1), rect(2 * s + g, -L - 3, 2 * s + g + 0.3, s + 1), rect(-1, s, 2 * s + 1, s + 0.3), rect(s, -L - 3, s + g, 0)],
      lintels: [{ p: rect(0, -L - 3, 2 * s + g, -0.6), h: 2.1 }] });   // soft: over a flight the head room follows the slope, so a tilt may start over the last steps
    var yG = -1.4, cells = [], st = []; for (var i = 0; i < W.nx; i++) if (W.xs[i] > s + g) cells.push(W.cell(W.xs[i], yG));
    for (var p = 0; p < 3; p++) st.push({ x: s / 2, y: -1.4, t: 30, p: p, g: 0 });
    var all = new Uint8Array(W.n).fill(1);
    return search(W, d, { starts: st, goalCells: cells, D0: field(W, W.free, cells), goal: function (p, t, c) { return W.xs[c % W.nx] > s + g && W.ys[(c / W.nx) | 0] <= yG + 0.05; } }).ok;
  }
  function building(d, o) {
    var out = {}; if (o.lift) out.lift = lift(d, o.lift); if (o.stairs) out.stairs = stairs(d, o.stairs);
    out.ok = !(o.lift || o.stairs) || !!out.lift || !!out.stairs; out.by = out.lift ? 'lift' : out.stairs ? 'stairs' : ''; return out;
  }

  // ---------- the whole move ----------
  var LEGS = { desk: 0.06, dining_table: 0.06, coffee_table: 0.06 };
  function simulate(sc, items, o) {
    o = o || {}; var H = new Home(sc, o.hall), good = items.filter(function (i) { return !i.err; }), rows = [];
    if (!H.entry) return { error: 'no-entry', rows: [] };
    items.forEach(function (it, i) { it.id = it.id == null ? i : it.id; });
    var placed = H.arrange(good), queue = placed.slice(), inside = [], n = 0, step = o.onRow || function () {};
    if (H.cut.length) step({ furn: H.furn });                      // the kitchen as it has to be: a counter gave way to an appliance
    var boxes = function () { return inside.map(function (p) { return p.box; }); };
    if (o.onPlan) o.onPlan({ total: items.length });
    good.forEach(function (it) { if (!it._p) emit({ id: it.id, it: pub(it), room: it._room ? cap(it._room.name) : '', status: 'no', why: { kind: 'place' }, via: building(carried(it), o), legs: null }); });
    while (queue.length) {
      var p = queue.shift(), it = p.it, d = carried(it), B = boxes(), r = H.go(d, p, B, false), row = { id: it.id, it: pub(it), room: cap(p.room.name), spot: p.spot, part: d.part, fix: '', cut: H.cut.filter(function (c) { return c.by === it.id; }).reduce(function (m, c) { return m + c.len; }, 0) };
      if (!r.ok) {
        var r2 = B.length ? H.go(d, p, [], false) : r;
        if (r2.ok && !p.moved) {                                   // only what is already inside stops it: this one goes in first
          var k = inside.length; while (k > 0) { k--; if (H.go(d, p, inside.slice(0, k).map(function (z) { return z.box; }), false).ok) break; }
          p.moved = true; var again = inside.splice(k); again.forEach(function (z) { rows = rows.filter(function (w) { return w.id !== z.it.id; }); });
          queue = [p].concat(again, queue); again.forEach(function (z) { z.moved = true; }); step({ redo: again.map(function (z) { return z.it.id; }) }); continue;
        }
        var why = H.why(d, p, r, false), off = o.quick ? r : H.go(d, p, B, true);   // quick: only whether it gets in as it is
        if (off.ok) { r = off; row.fix = 'door'; row.why = why; }
        else if (LEGS[it.kind] && it.h > 0.2 && !o.quick) {
          var top = { w: it.w, d: it.d, h: LEGS[it.kind], part: 'top' }, rt = H.go(top, p, B, false);
          if (rt.ok) { r = rt; row.fix = 'legs'; row.part = 'top'; row.why = why; d = top; } else row.why = why;
        } else row.why = why;
        if (!r.ok && row.why.kind === 'turn' && !o.quick) row.why.upTo = longest(H, d, p, B);
      }
      row.via = building(d, o); row.legs = r.legs || null; row.dims = d;
      var c = narrowest(H, r, d); row.door = c && { name: doorName(c.d), clear: c.d.clear, gap: c.gap, pose: c.p, at: c.d.c };
      row.pose = r.legs ? r.legs.map(function (l) { return l.p; }) : [];
      row.status = !r.ok ? 'no' : row.fix ? 'fix' : !row.via.ok ? 'up' : c && c.gap < 0.03 ? 'tight' : 'ok';
      if (row.why && row.why.door) { var D = row.why.door; row.why = Object.assign({}, row.why, { name: doorName(D), door: { h: D.h, a: D.a, b: D.b, m: D.m } }); }
      if (r.ok) inside.push(p);
      emit(row);
    }
    // once everything is in: does it still work as a home?
    var w = H.walk(inside.filter(function (p) { return p.it.kind !== 'chair'; }).map(function (p) { return p.box; }));
    var shut = H.rooms.filter(function (r) { return !H.reach(w, r.poly); }).map(function (r) { return cap(r.name); });
    inside.forEach(function (p) { var row = rows.filter(function (q) { return q.id === p.it.id; })[0], z = p.zones; row.works = p.spot.works !== false && (!z.length || z.some(function (q) { return H.reach(w, q) > 0; })); row.need = USE[p.it.kind] || 0; });
    // the classic brochure mistake: something drawn where the front door swings
    var e = H.entry, sw = R2(e, e.a, Math.min(e.m, e.m - H.land.side * e.w), e.b, Math.max(e.m, e.m - H.land.side * e.w)), note = (sc.furn || []).filter(function (f) { return f.k === 'fridge' && overlap(boxAt(f.x, f.y, f.w, f.d, (f.a || 0) * Math.PI / 180), sw, 0.05); })[0];
    return { rows: rows, shut: shut, furn: H.cut.length ? H.furn : null, cut: H.cut, drawnInSwing: note ? note.k : '', hall: H.land, entry: { h: e.h, a: e.a, b: e.b, m: e.m, clear: e.clear }, height: H.dh, bad: items.filter(function (i) { return i.err; }) };
    function emit(row) { row.n = ++n; rows.push(row); step({ row: row }); }
    function pub(i) { return { name: i.name, kind: i.kind, w: i.w, d: i.d, h: i.h, room: i.room || '' }; }
  }
  function doorName(d) { if (d.entry) return 'the front door'; var A = d.plus, B = d.minus, r = !A || A.ext ? B : !B || B.ext ? A : A.type === 'living' ? B : B.type === 'living' ? A : A.area < B.area ? A : B; return 'the door to ' + cap(r.name); }
  // the room left beside the piece (or above it) at one door, with the side it shows to the door at that heading
  function gapAt(H, d, P, th, off) {
    th -= d.h ? 0 : Math.PI / 2; var clear = off && d.swing ? d.w - 2 * STOP : d.clear, c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th)), skew = Math.min(c, s) > 0.4;
    var ac = skew || (c > s ? P.u : P.v) > clear + 0.02 ? Math.min(P.u, P.v) : c > s ? P.u : P.v, a = clear - ac, b = H.dh - P.z;
    return { gap: Math.min(a, b), up: b < a, across: ac, skew: skew };
  }
  // the least room left at any door it goes through
  function narrowest(H, r, dims) {
    if (!r.ok) return null; var ps = poses(dims), best = null;
    r.path.forEach(function (q) {
      H.inner.forEach(function (d) {
        if (!inPoly(q.x, q.y, R2(d, d.a, d.m - d.t / 2 - 0.03, d.b, d.m + d.t / 2 + 0.03))) return;
        var g = gapAt(H, d, ps[q.p], q.t * DEG).gap; if (!best || g < best.gap) best = { d: d, gap: g, p: q.p };
      });
    });
    return best;
  }
  function longest(H, d, p, B) {                                   // the same piece, shorter: how long could it be?
    var k = ['w', 'd', 'h'].sort(function (a, b) { return d[b] - d[a]; }), lo = d[k[1]], hi = d[k[0]], got = 0;
    for (var i = 0; i < 5 && hi - lo > 0.04; i++) { var m = (lo + hi) / 2, q = Object.assign({}, d); q[k[0]] = m; if (H.go(q, p, B, false).ok) { got = lo = m; } else hi = m; }
    return got ? Math.floor(got * 20 + 1e-6) / 20 : 0;
  }

  var API = { simulate: simulate, lift: lift, stairs: stairs, search: search, World: World, Home: Home, field: field, poses: poses, boxAt: boxAt, rect: rect, overlap: overlap, gap: gapAt, NT: NT };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else if (typeof document === 'undefined' && typeof root.postMessage === 'function') {
    root.onmessage = function (e) {
      var m = e.data;
      try { var r = simulate(m.scene, m.items, Object.assign({}, m.opt, { onRow: function (x) { root.postMessage({ job: m.job, step: x }); } })); root.postMessage({ job: m.job, done: r }); }
      catch (x) { root.postMessage({ job: m.job, fail: String(x && x.message || x) }); }
    };
  } else root.ZMCMove = API;
})(typeof self !== 'undefined' ? self : this);
