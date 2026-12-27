/* Checks of the move-in simulator (docs/apps/new-cad/movein.js):  node bench/movein.test.js
   1. the longest box that turns a corner agrees with the textbook formula;
   2. every way in it reports is walked again, 1 cm at a time, with a separate collision check;
   3. known cases of the sample apartment (docs/apps/new-cad/sample-home.json). */
const assert = require('assert'), fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '../docs/apps/new-cad/');
const M = require(DIR + 'movein.js'), home = JSON.parse(fs.readFileSync(DIR + 'sample-home.json'));

// 1. a right-angled corner between two halls a and b wide: longest plank of thickness t (min over the angle)
function theory(a, b, t) { let m = 1e9; for (let q = 0.001; q < Math.PI / 2; q += 0.001) m = Math.min(m, a / Math.sin(q) + b / Math.cos(q) - t * (Math.tan(q) + 1 / Math.tan(q))); return m; }
function corner(a, b, t, L) {
  const W = new M.World({ x0: -0.1, y0: -0.1, x1: 5, y1: 5, lines: { x: [a / 2], y: [b / 2] }, ceil: 2.4, free: [M.rect(0, 0, 5, 5)],
    solids: [M.rect(-1, -1, 0, 9), M.rect(-1, -1, 9, 0), M.rect(a, b, 9, 9)] });
  const g = W.cell(3.4, b / 2), D0 = M.field(W, W.free, [g]);
  return M.search(W, { w: L, d: t, h: 2.39 }, { starts: [{ x: a / 2, y: 3.4, t: 30, p: 0 }], goalCells: [g], D0, goal: (p, th, c) => !p && !th && c === g }).ok;
}
for (const [a, b, t] of [[1.2, 1.2, 0.6], [1.5, 0.9, 0.5], [1, 1, 0.3], [1.4, 1.1, 0.8]]) {
  let lo = 0.8, hi = 4; while (hi - lo > 0.01) { const m = (lo + hi) / 2; if (corner(a, b, t, m)) lo = m; else hi = m; }
  const T = theory(a, b, t); console.log(`corner ${a} x ${b}, thickness ${t}: finds ${lo.toFixed(2)} m, theory ${T.toFixed(2)} m`);
  assert(lo <= T + 0.02 && lo > T - 0.12, 'corner');
}

// 2 and 3
const WANT = { sofa: 'living', fridge: 'kitchen', bed: 'bed', wardrobe: 'bed', desk: 'bed', tv_unit: 'living', dining_table: 'living', coffee_table: 'living', washer: 'kitchen', bookcase: 'living', piano: 'living' };
const it = (kind, w, d, h, room) => ({ name: kind, kind, w, d, h, room, want: WANT[kind] });
function check(sc, items, opt) {
  const r = M.simulate(sc, items, opt), H = new M.Home(r.furn ? Object.assign({}, sc, { furn: r.furn }) : sc, opt.hall), inside = [];   // furn: a counter cut to make room
  let worst = 0;
  r.rows.forEach(q => {
    if (q.status === 'no' || !q.legs) return;
    const W = H.world(q.fix === 'door'), ps = M.poses(q.dims), S = W.solids.concat(inside);
    q.legs.forEach(l => { for (let k = 1; k < l.pts.length; k++) {
      const a = l.pts[k - 1], b = l.pts[k], n = Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.abs(b[2] - a[2])) / 0.01) || 1;
      for (let i = 0; i <= n; i++) { const f = i / n, F = M.boxAt(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, l.u, l.v, a[2] + (b[2] - a[2]) * f);
        S.forEach(P => { while (M.overlap(F, P, worst + 1e-4)) worst += 0.002; });
        W.lintels.forEach(t => { if (l.z > t.h) assert(!M.overlap(F, t.p, 0.02), q.it.kind + ' goes through a lintel'); }); }
    } });
    inside.push(M.boxAt(q.spot.x, q.spot.y, q.it.w, q.it.d, q.spot.a * Math.PI / 180));
  });
  console.log(r.rows.map(q => q.it.kind + ':' + q.status + (q.fix ? '(' + q.fix + ')' : '')).join(' '), '| deepest touch', (worst * 100).toFixed(1), 'cm');
  assert(worst <= 0.021, 'a path goes through something');
  return r;
}
const by = (r, k) => r.rows.find(q => q.it.kind === k);
let r = check(home, [it('sofa', 2, 0.9, 0.85), it('fridge', 0.75, 0.75, 1.85), it('bed', 1.6, 2, 0.55, 'bedroom 1'), it('wardrobe', 2.4, 0.6, 2.25, 'bedroom 1'), it('desk', 1.4, 0.7, 0.75, 'bedroom 2')], { hall: 1.5, stairs: 1.2, lift: { dw: 0.8, dh: 2, cw: 1.1, cd: 1.4, ch: 2.2 } });
assert.equal(by(r, 'wardrobe').status, 'no'); assert.equal(by(r, 'wardrobe').why.kind, 'size'); assert(by(r, 'wardrobe').why.tall);
assert.equal(by(r, 'desk').fix, 'legs'); assert.equal(by(r, 'desk').why.kind, 'size'); assert(/Bedroom 2/.test(by(r, 'desk').why.name));
assert(/ok|tight/.test(by(r, 'sofa').status)); assert.equal(by(r, 'sofa').via.by, 'stairs'); assert.equal(r.drawnInSwing, 'fridge');
r = check(home, [it('sofa', 2.8, 0.95, 0.85)], { hall: 1.2 }); assert.equal(by(r, 'sofa').status, 'no'); assert.equal(by(r, 'sofa').why.kind, 'turn');
r = check(home, [it('fridge', 0.95, 0.95, 1.8)], {}); assert.equal(by(r, 'fridge').status, 'no'); assert(Math.abs(by(r, 'fridge').why.over - 0.075) < 0.02);
r = check(home, [it('wardrobe', 2, 0.6, 2.3, 'bedroom 2'), it('piano', 1.5, 0.6, 1.3), it('bookcase', 0.9, 0.3, 2), it('washer', 0.6, 0.6, 0.85), it('tv_unit', 1.8, 0.45, 0.5)], {}); assert(/ok|tight/.test(by(r, 'wardrobe').status)); assert(by(r, 'wardrobe').pose.length > 1, 'a 2.3 m wardrobe goes in lying down and is stood up inside');
// the fridge stands in the kitchen, in room cut from the counter against the wall, never beside the door of another room
for (const [w, d] of [[0.65, 0.6], [0.7, 0.7], [0.75, 0.75], [0.8, 0.75]]) {
  r = check(home, [it('fridge', w, d, 1.85), it('dining_table', 1.4, 0.8, 0.75)], {}); const f = by(r, 'fridge'), F = M.boxAt(f.spot.x, f.spot.y, w, d, f.spot.a * Math.PI / 180);
  assert(f.spot.x < 0.7 && f.cut > 0.2 && f.cut < 0.6, 'the fridge is in the counter run'); assert.equal(f.works, w < 0.7);
  r.furn.filter(q => /counter|sink|cooktop/.test(q.k)).forEach(q => assert(!M.overlap(F, M.boxAt(q.x, q.y, q.w, q.d, q.a * Math.PI / 180), 0.004), 'the fridge stands in a ' + q.k));
}
console.log('all good');
