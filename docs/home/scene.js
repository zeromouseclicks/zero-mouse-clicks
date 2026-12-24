/* The living building. Everything is drawn from code: the only picture is the brochure plan itself.
   Plan coordinates are pixels of /img/brochure.jpg (72 px = 1 m, from its printed 8.60 m living room). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const root = document.documentElement, $ = (id) => document.getElementById(id);
const PX = 72, X = (p) => (p - 490) / PX, Z = (p) => (p - 380) / PX;
const FLOORS = 12, FH = 2.9, CLEAR = 2.6, SLAB = 0.3, HEAD = 2.15;
const CORE = 3.2, MX = X(167) - CORE / 2;               // the twin apartment is mirrored across the stair core
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (u, a, b) => clamp((u - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);
const out = (t) => 1 - (1 - t) ** 3;
const mix = (a, b, t) => a + (b - a) * t;

/* ---------- what each piece is ---------- */
const KINDS = {
  slab:   { name: 'Slabs',     color: '#35d69a', unit: 'm³' },
  column: { name: 'Columns',   color: '#ff9fd0', unit: 'm³' },
  wall:   { name: 'Walls',     color: '#ff7f5c', unit: 'm²' },
  window: { name: 'Windows',   color: '#58c4ff', unit: 'm²' },
  door:   { name: 'Doors',     color: '#ffd05c', unit: '' },
  rail:   { name: 'Railings',  color: '#f4f3ef', unit: 'm' },
  furn:   { name: 'Furniture', color: '#b48cff', unit: '' },
};
/* the cost, per metric unit: US sample prices of New BIM 5D (apps/new-bim-5d/pricebook.js, codes on the right) */
const COST = [
  ['Slabs and columns', (T) => T.slab.q * 980 + T.column.q * 2050],                          // STR.SLB, STR.COL
  ['Brick façade', (T) => T.wall.skin * 340],                                                // ENV.BRK
  ['Inner walls', (T) => (T.wall.q - T.wall.skin) * 185],                                    // WAL.CMU
  ['Windows', (T) => T.window.q * 900],                                                      // ENV.WIN
  ['Doors and railings', (T) => T.door.n * 1450 + T.rail.q * 395],                           // DOR.WD, FIN.RLS
];
/* the sample schedule, in weeks: every crew takes 1.5 weeks a floor, so none catches up with the one ahead */
const BEAT = 1.5, WEEKS = 34, CREWS = [['Structure', 6, '#5b6470'], ['Walls', 9, '#b4553a'], ['Windows', 11.5, '#1a78b3'], ['Fit-out', 14, '#7a4fc0']];
const newTally = () => Object.fromEntries(Object.keys(KINDS).map((k) => [k, { n: 0, q: 0, skin: 0 }]));
let tally = newTally(), kind = 'wall';
const piece = (k, q = 0) => { kind = k; tally[k].n++; tally[k].q += q; };

/* ---------- geometry builder: coloured faces, plus the colour of their kind ---------- */
const cache = {}, rgb = (c) => cache[c] || (cache[c] = new THREE.Color(c).toArray());
class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.t = []; }
  quad(v, n, col, uv) {
    const c = rgb(col), k = rgb(KINDS[kind].color);
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...v[i]); this.n.push(...n); this.c.push(...c); this.k.push(...k); this.t.push(...(uv ? uv[i] : [0, 0])); }
  }
  solid(geo, x, y, z, col, rot) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rot) g.rotateY(rot);
    g.translate(x, y, z);
    const c = rgb(col), k = rgb(KINDS[kind].color), N = g.attributes.position.count;
    for (const v of g.attributes.position.array) this.p.push(v);
    for (const v of g.attributes.normal.array) this.n.push(v);
    for (let i = 0; i < N; i++) { this.c.push(...c); this.k.push(...k); this.t.push(0, 0); }
  }
  geometry(mirror) {
    const g = new THREE.BufferGeometry(), p = this.p.slice(), n = this.n.slice();
    if (mirror) {
      for (let i = 0; i < p.length; i += 3) { p[i] = 2 * MX - p[i]; n[i] = -n[i]; }
      const swap = (a, i, j, s) => { for (let q = 0; q < s; q++) [a[i * s + q], a[j * s + q]] = [a[j * s + q], a[i * s + q]]; };
      const c = this.c.slice(), k = this.k.slice(), t = this.t.slice();
      for (let i = 0; i < p.length / 3; i += 3) { for (const a of [p, n, c, k]) swap(a, i + 1, i + 2, 3); swap(t, i + 1, i + 2, 2); }
      return fill(g, p, n, c, k, t);
    }
    return fill(g, p, n, this.c, this.k, this.t);
  }
}
function fill(g, p, n, c, k, t) {
  const f = (a, s) => new THREE.Float32BufferAttribute(a, s);
  g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); g.setAttribute('color', f(c, 3)); g.setAttribute('kind', f(k, 3)); g.setAttribute('uv', f(t, 2));
  return g;
}
/* A box in metres. col = one colour, or a colour per face { t, b, n, s, w, e, o }; brick = faces that go to the brick skin. */
function box(S, x0, y0, z0, x1, y1, z1, col, brick = '', skin) {
  const C = (f) => (typeof col === 'string' ? col : col[f] || col.o);
  const F = [
    ['t', [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]],
    ['b', [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]],
    ['s', [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]],
    ['n', [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]],
    ['e', [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]],
    ['w', [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]],
  ];
  for (const [f, v, n] of F) {
    if (brick.includes(f)) skin.quad(v, n, '#ffffff', v.map((p) => [n[0] ? p[2] : p[0], p[1]]));
    else S.quad(v, n, C(f));
  }
}

/* ---------- the apartment, read off the plan ---------- */
const POCHE = '#2d2e30', PLASTER = '#f3efe7', FRAME = '#f7f7f5', GLASS = '#a8d8ea', CONC = '#e9e4da';
function shell() {
  const s = { slab: new Shape(), wall: new Shape(), brick: new Shape(), lintel: new Shape(), lintelBrick: new Shape(), glass: new Shape(), floor: new Shape(), frame: new Shape(), column: new Shape(), doors: [] };
  // h: runs along x (b = its two z faces); v: runs along z (b = its two x faces). skin = the faces that look outside.
  const wall = (o, a0, a1, b0, b1, ops = [], skin = '') => {
    const A = o === 'h' ? X : Z, B = o === 'h' ? Z : X;
    const put = (S, K, p, q, y0, y1, col, br) => (o === 'h' ? box(S, A(p), y0, B(b0), A(q), y1, B(b1), col, br, K) : box(S, B(b0), y0, A(p), B(b1), y1, A(q), col, br, K));
    const face = { t: POCHE, o: PLASTER };
    let area = (a1 - a0) / PX * CLEAR;
    for (const [p, q, t] of ops) area -= (q - p) / PX * (t === 'win' ? HEAD - 0.9 : HEAD);
    piece('wall', area); if (skin) tally.wall.skin += area;
    let at = a0;
    for (const [p, q, t] of ops) {
      kind = 'wall';
      put(s.wall, s.brick, at, p, 0, CLEAR, face, skin);
      put(s.lintel, s.lintelBrick, p, q, HEAD, CLEAR, face, skin);
      if (t === 'win') put(s.wall, s.brick, p, q, 0, 0.9, face, skin);
      if (t !== 'door') {
        const y0 = t === 'win' ? 0.9 : 0.02, m = (b0 + b1) / 2, n = Math.max(1, Math.round((q - p) / PX / 0.95)), f = 3;
        piece('window', (q - p) / PX * (HEAD - y0));
        const bar = (p1, q1, y1, y2) => (o === 'h' ? box(s.frame, A(p1), y1, B(m - 2.5), A(q1), y2, B(m + 2.5), FRAME) : box(s.frame, B(m - 2.5), y1, A(p1), B(m + 2.5), y2, A(q1), FRAME));
        bar(p, q, y0, y0 + 0.05); bar(p, q, HEAD - 0.05, HEAD);
        for (let i = 0; i <= n; i++) { const c = p + (q - p - f) * i / n; bar(c, c + f, y0 + 0.05, HEAD - 0.05); }
        if (o === 'h') box(s.glass, A(p), y0, B(m - 0.5), A(q), HEAD, B(m + 0.5), GLASS); else box(s.glass, B(m - 0.5), y0, A(p), B(m + 0.5), HEAD, A(q), GLASS);
      }
      at = q;
    }
    kind = 'wall'; put(s.wall, s.brick, at, a1, 0, CLEAR, face, skin);
  };
  wall('h', 181, 800, 122, 136, [[234, 357, 'win'], [458, 523, 'win'], [623, 746, 'win']], 'n');
  wall('h', 181, 800, 625, 639, [[547, 757, 'slide']], 's');
  wall('v', 122, 639, 167, 181, [[419, 499, 'win'], [546, 614, 'door']], 'ns');
  wall('v', 122, 639, 800, 813, [[200, 308, 'win'], [431, 545, 'win']], 'ens');
  wall('h', 181, 800, 376, 384, [[342, 398, 'door'], [475, 527, 'door'], [591, 644, 'door']]);
  wall('v', 136, 376, 407, 415); wall('v', 136, 376, 565, 573);

  // slab, balcony and railing
  piece('slab', 8.97 * 7.18 * SLAB); box(s.slab, X(167), -SLAB, Z(122), X(813), -0.012, Z(639), CONC);
  piece('slab', 3.96 * 1.24 * 0.2); box(s.slab, X(527), -0.22, Z(639), X(812), -0.012, Z(728), CONC);
  piece('rail', 3.96 + 2 * 1.24);
  const r = (x0, z0, x1, z1, y0, y1, c) => box(s.frame, X(x0), y0, Z(z0), X(x1), y1, Z(z1), c);
  r(527, 725, 812, 728, 1.0, 1.05, '#3a3d40'); r(527, 639, 530, 728, 1.0, 1.05, '#3a3d40'); r(809, 639, 812, 728, 1.0, 1.05, '#3a3d40');
  for (let i = 0; i <= 24; i++) r(527 + i * 11.75, 726, 528.6 + i * 11.75, 727.6, -0.01, 1.0, '#3a3d40');
  for (let i = 1; i < 8; i++) for (const x of [527.5, 810.5]) r(x, 639 + i * 11, x + 1.6, 640.6 + i * 11, -0.01, 1.0, '#3a3d40');

  // columns, hidden inside the walls once those are up
  for (const [x, z] of [[174, 129], [411, 129], [569, 129], [806, 129], [174, 380], [806, 380], [174, 632], [380, 632], [520, 632], [806, 632]]) {
    piece('column', 0.13 * 0.13 * CLEAR); box(s.column, X(x) - 0.065, 0, Z(z) - 0.065, X(x) + 0.065, CLEAR - 0.01, Z(z) + 0.065, '#d5d0c5');
  }

  // floors: real boards and tiles, each a slightly different tone
  kind = 'slab';
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tone = (a, b) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), rnd()).getHexString();
  const flat = (x0, z0, x1, z1, y, c) => s.floor.quad([[X(x0), y, Z(z1)], [X(x1), y, Z(z1)], [X(x1), y, Z(z0)], [X(x0), y, Z(z0)]], [0, 1, 0], c);
  const boards = (x0, z0, x1, z1, a, b, w = 10, l = 86) => {
    flat(x0, z0, x1, z1, -0.006, '#8d6a47');
    for (let z = z0, i = 0; z < z1; z += w, i++) for (let x = x0 - (i * 37) % l; x < x1; x += l) flat(Math.max(x, x0) + 0.25, z + 0.25, Math.min(x + l, x1) - 0.25, Math.min(z + w, z1) - 0.25, 0, tone(a, b));
  };
  const tiles = (x0, z0, x1, z1, a, b, g, w) => {
    flat(x0, z0, x1, z1, -0.006, g);
    for (let z = z0; z < z1; z += w) for (let x = x0; x < x1; x += w) flat(x + 0.3, z + 0.3, Math.min(x + w, x1) - 0.3, Math.min(z + w, z1) - 0.3, 0, tone(a, b));
  };
  boards(181, 136, 407, 376, '#c99766', '#dcb283'); boards(573, 136, 800, 376, '#c99766', '#dcb283');
  tiles(415, 136, 565, 376, '#cfd4d8', '#dfe3e6', '#aab0b5', 25);
  tiles(181, 384, 800, 625, '#ece3d5', '#f4ede2', '#cdc2b1', 44);
  for (const [a, b] of [[342, 398], [475, 527], [591, 644]]) flat(a, 376, b, 384, 0, '#e6dccb');
  flat(167, 546, 181, 614, 0, '#e6dccb');
  boards(530, 639, 809, 725, '#8c5a3a', '#a06a46', 9, 279);

  // doors: hinge, closed direction, open leaf (all as drawn on the plan)
  s.doors = [
    { x: 181, z: 613, w: 66, a: 0, shut: Math.PI / 2, entry: 1 },
    { x: 398, z: 378, w: 55, a: Math.PI / 2 }, { x: 527, z: 378, w: 51, a: Math.PI / 2 }, { x: 591, z: 378, w: 55, a: Math.PI / 2 },
  ];
  return s;
}
function doorShape(d) { const S = new Shape(); piece('door'); box(S, 0, 0.01, -0.02, d.w / PX, HEAD - 0.03, 0.02, d.entry ? '#8a5230' : '#fbfaf7'); box(S, d.w / PX - 0.12, 1.0, -0.06, d.w / PX - 0.04, 1.03, 0.06, '#3a3d40'); return S; }

/* ---------- furniture. fine = rounded, for the apartment you look into; plain = for the other 23 ---------- */
function furniture(fine) {
  const list = [];
  const put = (name, draw, more) => { const S = new Shape(); piece('furn'); draw(S); list.push(Object.assign({ name, S }, more)); };
  const b = (S, x0, z0, x1, z1, y0, y1, c, r = 0) => {
    if (!fine || !r) return box(S, X(x0), y0, Z(z0), X(x1), y1, Z(z1), c);
    const w = (x1 - x0) / PX, d = (z1 - z0) / PX, h = y1 - y0;
    S.solid(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, d / 2.01, h / 2.01)), X((x0 + x1) / 2), (y0 + y1) / 2, Z((z0 + z1) / 2), c);
  };
  const cyl = (S, x, z, r, y0, y1, c, r2 = r) => S.solid(new THREE.CylinderGeometry(r2 / PX, r / PX, y1 - y0, fine ? 36 : 10), X(x), (y0 + y1) / 2, Z(z), c);
  const plant = (S, x, z, R, h) => {
    cyl(S, x, z, R * 0.45, 0, h * 0.34, '#e8e3da', R * 0.6);
    const g = new THREE.IcosahedronGeometry(1, fine ? 2 : 0);
    [[0, 0.72, 0, 0.62], [0.5, 0.55, 0.2, 0.42], [-0.45, 0.6, 0.3, 0.45], [0.1, 0.52, -0.5, 0.42], [-0.2, 0.95, -0.1, 0.4]].forEach(([dx, y, dz, r], i) =>
      S.solid(g.clone().scale(r * R / PX, r * R / PX * 1.15, r * R / PX), X(x + dx * R), y * h, Z(z + dz * R), ['#4f9a3c', '#67b14c', '#3f8733', '#5aa744', '#7cc25c'][i]));
  };
  const WOOD = '#cf9660', DARK = '#6b4029', CHAR = '#3a3d43', WHITE = '#f8f7f4', TERRA = '#cf6a45';
  const lamp = (S, x, z, y) => { cyl(S, x, z, 2, y, y + 0.18, '#3a3d43'); cyl(S, x, z, 8, y + 0.16, y + 0.38, '#fff4dc', 6); };
  const bed = (S, x0, x1, z0, z1, duvet, thr) => {
    b(S, x0 - 2, z0 - 3, x1 + 2, z0 + 1, 0, 1.0, DARK, 0.02); b(S, x0, z0, x1, z1, 0.06, 0.28, WOOD, 0.02); b(S, x0 + 1, z0 + 1, x1 - 1, z1 - 1, 0.28, 0.5, WHITE, 0.07);
    b(S, x0 - 1, z0 + 34, x1 + 1, z1 + 1, 0.3, 0.57, duvet, 0.06); if (thr) b(S, x0 - 2, z1 - 38, x1 + 2, z1 - 2, 0.31, 0.595, TERRA, 0.05);
  };
  put('rug1', (S) => b(S, 216, 272, 375, 327, 0, 0.018, '#e4d8c4'));
  put('bed1', (S) => { bed(S, 235, 357, 142, 284, '#f3e6cf', 1); b(S, 240, 146, 293, 174, 0.48, 0.64, WHITE, 0.07); b(S, 299, 146, 352, 174, 0.48, 0.64, WHITE, 0.07); });
  put('ns', (S) => { b(S, 199, 139, 230, 166, 0, 0.5, DARK, 0.02); lamp(S, 214, 152, 0.5); });
  put('ns', (S) => { b(S, 361, 139, 392, 166, 0, 0.5, DARK, 0.02); lamp(S, 377, 152, 0.5); });
  const robe = (S, x0, x1) => { b(S, x0, 333, x1, 375, 0, 2.2, WOOD, 0.01); for (let i = 1; i < 4; i++) b(S, x0 + (x1 - x0) * i / 4 - 0.4, 332.4, x0 + (x1 - x0) * i / 4 + 0.4, 333.2, 0.05, 2.15, '#8f6238'); };
  put('robe', (S) => robe(S, 182, 339)); put('robe', (S) => robe(S, 650, 799));
  put('tub', (S) => { b(S, 424, 138, 540, 190, 0, 0.5, WHITE, 0.06); b(S, 430, 144, 534, 184, 0.42, 0.506, '#d4e9ef', 0.04); cyl(S, 437, 163, 2, 0.5, 0.72, '#9aa0a6'); });
  put('vanity', (S) => { b(S, 416, 233, 453, 304, 0.25, 0.82, WOOD, 0.01); b(S, 415, 232, 454, 305, 0.82, 0.87, WHITE, 0.01); cyl(S, 436, 268, 13, 0.87, 0.97, WHITE, 15); cyl(S, 436, 268, 12, 0.965, 0.972, '#cfe3ea'); });
  put('wc', (S) => { b(S, 551, 233, 565, 259, 0.1, 0.85, WHITE, 0.04); S.solid(new THREE.CylinderGeometry(0.2, 0.14, 0.4, fine ? 32 : 10).scale(1.15, 1, 0.9), X(535), 0.2, Z(246), WHITE); S.solid(new THREE.CylinderGeometry(0.2, 0.2, 0.04, fine ? 32 : 10).scale(1.15, 1, 0.9), X(535), 0.42, Z(246), '#e6e8ea'); });
  put('mat', (S) => b(S, 428, 319, 472, 362, 0, 0.02, '#d9ccb6'));
  put('bed2', (S) => { bed(S, 666, 742, 142, 283, '#9cc3e6'); b(S, 673, 146, 735, 174, 0.48, 0.64, WHITE, 0.07); });
  put('ns', (S) => { b(S, 747, 137, 776, 163, 0, 0.5, WOOD, 0.02); lamp(S, 761, 150, 0.5); });
  put('desk', (S) => { b(S, 581, 161, 613, 247, 0.71, 0.75, WOOD, 0.01); b(S, 583, 163, 611, 166, 0, 0.71, WOOD); b(S, 583, 242, 611, 245, 0, 0.71, WOOD); b(S, 584, 172, 588, 200, 0.77, 1.12, '#22262b', 0.01); b(S, 584, 214, 600, 232, 0.75, 0.79, TERRA); });
  put('chair', (S) => { b(S, 620, 190, 650, 221, 0.4, 0.48, CHAR, 0.03); b(S, 647, 191, 651, 220, 0.48, 0.92, CHAR, 0.03); cyl(S, 635, 205, 2.5, 0.05, 0.4, '#8d9298'); cyl(S, 635, 205, 13, 0, 0.05, '#8d9298'); });
  put('rug2', (S) => b(S, 602, 283, 670, 327, 0, 0.018, '#e4d8c4'));
  // kitchen: the side counter stops where the moved fridge begins
  put('kitchen', (S) => {
    b(S, 182, 385, 331, 427, 0.08, 0.86, '#e9e4da'); b(S, 182, 427, 224, 494, 0.08, 0.86, '#e9e4da'); b(S, 181, 384, 332, 429, 0.86, 0.91, WHITE, 0.01); b(S, 181, 429, 226, 494, 0.86, 0.91, WHITE, 0.01);
    b(S, 228, 389, 270, 424, 0.91, 0.922, '#26282c'); for (const [x, z] of [[238, 398], [260, 398], [238, 415], [260, 415]]) cyl(S, x, z, 6, 0.922, 0.927, '#6b6f75');
    b(S, 187, 439, 217, 484, 0.905, 0.916, '#c3c8cd'); b(S, 190, 443, 214, 480, 0.912, 0.92, '#6e747a'); cyl(S, 185, 461, 1.6, 0.91, 1.2, '#9aa0a6');
    b(S, 236, 384.5, 262, 404, 1.62, 1.8, '#c3c8cd', 0.02);
  });
  put('fridge', (S) => { b(S, 182, 522, 230, 570, 0.02, 1.8, '#cfd5da', 0.03); b(S, 229.4, 523, 230.6, 569, 1.18, 1.195, '#8d949a'); b(S, 231, 527, 233, 529.5, 0.7, 1.12, '#7f868c'); b(S, 231, 527, 233, 529.5, 1.26, 1.6, '#7f868c'); }, { slide: -26 / PX });
  put('island', (S) => { b(S, 270, 471, 371, 508, 0.06, 0.86, '#8a5a3b'); b(S, 267, 468, 374, 515, 0.86, 0.92, '#45474b', 0.015); cyl(S, 328, 491, 9, 0.92, 0.95, WHITE, 11); for (const [x, z] of [[325, 489], [331, 489], [328, 494]]) S.solid(new THREE.SphereGeometry(0.045, 14, 10), X(x), 0.985, Z(z), '#e2703f'); });
  for (const x of [288, 321, 353]) put('stool', (S) => { cyl(S, x, 534, 12, 0.6, 0.67, CHAR); cyl(S, x, 534, 2, 0.03, 0.6, '#8d9298'); cyl(S, x, 534, 10, 0, 0.03, '#8d9298'); });
  put('table', (S) => { cyl(S, 457, 495, 39, 0.7, 0.75, WOOD); cyl(S, 457, 495, 5, 0.04, 0.7, '#9b6a3f'); cyl(S, 457, 495, 19, 0, 0.04, '#9b6a3f'); plant(S, 457, 495, 7, 0.01); cyl(S, 457, 495, 4, 0.75, 0.87, WHITE); S.solid(new THREE.IcosahedronGeometry(0.1, 1), X(457), 0.95, Z(495), '#5aa744'); });
  for (const [x, z] of [[420, 458], [494, 458], [420, 531], [494, 531]]) put('seat', (S) => {
    const a = Math.atan2(x - 457, z - 495), L = 14; cyl(S, x, z, 16, 0.4, 0.47, CHAR); cyl(S, x, z, 2.4, 0.02, 0.4, '#8d9298'); cyl(S, x, z, 11, 0, 0.02, '#8d9298');
    S.solid(fine ? new RoundedBoxGeometry(0.38, 0.4, 0.05, 3, 0.024) : new THREE.BoxGeometry(0.38, 0.4, 0.05), X(x + Math.sin(a) * L), 0.66, Z(z + Math.cos(a) * L), CHAR, a);
  });
  put('rug3', (S) => { b(S, 566, 423, 724, 566, 0, 0.018, '#eadfcb'); b(S, 600, 423, 603, 566, 0.018, 0.02, '#b9a684'); b(S, 566, 470, 724, 473, 0.018, 0.02, '#b9a684'); b(S, 690, 423, 693, 566, 0.018, 0.02, '#b9a684'); });
  put('tv', (S) => { b(S, 652, 386, 774, 412, 0.12, 0.5, DARK, 0.015); b(S, 667, 391, 762, 394, 0.58, 1.3, '#17191c', 0.01); b(S, 700, 390, 728, 398, 0.5, 0.58, '#17191c'); });
  put('sofa', (S) => {
    const G = '#86a199', H = '#94aea6';
    b(S, 736, 414, 797, 576, 0.08, 0.4, G, 0.05); b(S, 780, 412, 798, 577, 0.1, 0.85, G, 0.08); b(S, 734, 412, 798, 427, 0.1, 0.62, G, 0.08); b(S, 734, 562, 798, 577, 0.1, 0.62, G, 0.08);
    for (let i = 0; i < 3; i++) { b(S, 736, 428 + i * 44.5, 781, 471 + i * 44.5, 0.36, 0.52, H, 0.05); b(S, 768, 429 + i * 44.5, 784, 470 + i * 44.5, 0.48, 0.82, H, 0.07); }
    b(S, 760, 434, 772, 466, 0.52, 0.86, '#f0dfae', 0.07); b(S, 760, 524, 772, 556, 0.52, 0.86, TERRA, 0.07);
  });
  put('coffee', (S) => { cyl(S, 673, 495, 28, 0.34, 0.4, DARK); cyl(S, 673, 495, 14, 0, 0.34, '#4e2f1f', 11); b(S, 660, 486, 684, 502, 0.4, 0.43, TERRA); cyl(S, 677, 473, 4, 0.4, 0.48, WHITE); });
  put('armchair', (S) => { const G = '#ecd9a4'; b(S, 583, 560, 634, 606, 0.08, 0.42, G, 0.06); b(S, 581, 594, 636, 610, 0.1, 0.82, G, 0.08); b(S, 581, 557, 592, 608, 0.1, 0.6, G, 0.06); b(S, 625, 557, 636, 608, 0.1, 0.6, G, 0.06); b(S, 592, 560, 625, 596, 0.36, 0.52, '#f4e4b8', 0.06); });
  put('plant', (S) => plant(S, 545, 411, 15, 1.1)); put('plant', (S) => plant(S, 771, 602, 15, 1.3)); put('plant', (S) => plant(S, 548, 200, 11, 0.8));
  put('bistro', (S) => { cyl(S, 662, 684, 20, 0.7, 0.73, WHITE); cyl(S, 662, 684, 2.5, 0.02, 0.7, '#3a3d40'); cyl(S, 662, 684, 13, 0, 0.02, '#3a3d40'); });
  for (const x of [623, 702]) put('stool', (S) => { cyl(S, x, 684, 16, 0.38, 0.45, WOOD); cyl(S, x, 684, 12, 0, 0.38, '#b57e4a', 14); });
  put('plant', (S) => plant(S, 550, 700, 15, 1.0)); put('plant', (S) => plant(S, 788, 703, 15, 1.0));
  return list;
}

/* ---------- stair core, roof and the block around ---------- */
function coreFloor() {
  const S = new Shape(), G = new Shape(), x0 = MX - CORE / 2, x1 = MX + CORE / 2, z0 = Z(122) + 0.35, z1 = Z(639) - 0.35, y = CLEAR;
  piece('slab', CORE * (z1 - z0) * SLAB); box(S, x0, -SLAB, z0, x1, 0, z1, CONC);
  piece('wall', 2 * 1.9 * y); box(S, x0 + 0.1, 0, -1.0, x0 + 1.9, y, 0.9, '#d8d3c8');                // lift shaft
  piece('door'); box(S, x0 + 0.5, 0, 0.9, x0 + 1.5, 2.1, 0.93, '#9aa0a6');
  for (const z of [z0, z1]) {
    piece('window', CORE * y); box(G, x0, 0, z - 0.02, x1, y, z + 0.02, GLASS);
    for (let i = 0; i <= 4; i++) box(S, x0 + (CORE - 0.05) * i / 4, 0, z - 0.04, x0 + (CORE - 0.05) * i / 4 + 0.05, y, z + 0.04, '#3a3d40');
  }
  kind = 'slab'; for (let i = 0; i < 9; i++) { box(S, x1 - 1.1, i * 0.16, -1.0 - i * 0.25, x1 - 0.1, i * 0.16 + 0.16, -0.75 - i * 0.25, CONC); }
  return [S, G];
}
function roof() {
  const S = new Shape(), a = 2 * MX - X(813), b = X(813), z0 = Z(122), z1 = Z(639);
  piece('slab', (b - a) * (z1 - z0) * SLAB); box(S, a, -SLAB, z0, b, 0, z1, { t: '#d9d4c8', o: CONC });
  piece('wall', 2 * (b - a + z1 - z0) * 0.7);
  box(S, a, 0, z0, b, 0.7, z0 + 0.18, CONC); box(S, a, 0, z1 - 0.18, b, 0.7, z1, CONC); box(S, a, 0, z0, a + 0.18, 0.7, z1, CONC); box(S, b - 0.18, 0, z0, b, 0.7, z1, CONC);
  box(S, MX - 1.7, 0, -1.6, MX + 1.7, 2.7, 1.6, '#cbc5b8');
  piece('furn');
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const g = new THREE.BoxGeometry(1.5, 0.05, 1.7); g.rotateX(0.3); S.solid(g, MX + s * (3.6 + i * 1.8), 0.55, -1.7 + j * 2.6, '#24405f');
  }
  return S;
}
function block() {
  const S = new Shape(); kind = 'slab';
  const B = (x0, z0, x1, z1, y0, y1, c) => box(S, MX + x0, y0, z0, MX + x1, y1, z1, c);
  const T = -SLAB - 0.02;
  B(-21, -15, 21, 19, T - 1.1, T - 0.12, { t: '#d6d0c4', o: '#f4f0e8' });
  B(-21, -15, 21, 10, T - 0.12, T, { t: '#ded8cc', o: '#cfc8ba' });                                     // pavement
  B(-20, -14, 20, -5.2, T, T + 0.05, '#8fbf6f'); B(-20, -4.6, -12, 8.6, T, T + 0.05, '#8fbf6f'); B(12, -4.6, 20, 8.6, T, T + 0.05, '#8fbf6f');
  B(-10.5, 6.2, -2.2, 8.4, T, T + 0.05, '#9cc97b'); B(2.2, 6.2, 10.5, 8.4, T, T + 0.05, '#9cc97b');
  B(-21, 10, 21, 19, T - 0.13, T - 0.11, '#6a6e74');                                                    // street
  for (let i = -20; i < 20; i += 3) B(i, 14.4, i + 1.6, 14.6, T - 0.11, T - 0.1, '#f4f3ef');
  for (let i = 0; i < 7; i++) B(-1.9 + i * 0.6, 10.3, -1.55 + i * 0.6, 18.7, T - 0.11, T - 0.1, '#f4f3ef');
  const tree = (x, z, h, r) => {
    S.solid(new THREE.CylinderGeometry(0.1, 0.16, h * 0.5, 8), MX + x, T + h * 0.25, z, '#7a553a');
    [[0, 0.72, 0, 1], [0.55, 0.6, 0.2, 0.7], [-0.5, 0.62, 0.35, 0.72], [0.05, 0.6, -0.6, 0.7], [-0.1, 0.94, 0, 0.66]].forEach(([dx, y, dz, q], i) =>
      S.solid(new THREE.IcosahedronGeometry(r * q, 2), MX + x + dx * r, T + y * h, z + dz * r, ['#5c9c48', '#6fb057', '#4d8a3d', '#62a54e', '#82bf67'][i]));
  };
  for (const [x, z, h, r] of [[-17, -10, 6.5, 1.8], [-10, -10.5, 5.6, 1.5], [-2, -9.5, 6.8, 1.9], [6, -10.6, 5.4, 1.5], [13, -9.6, 6.6, 1.8], [18, -11.5, 5.5, 1.5], [-17, 1, 6, 1.7], [-15.5, 7, 4.8, 1.3], [17, 0, 6.2, 1.7], [15.6, 6.8, 5, 1.4], [-6.4, 7.3, 4.2, 1.1], [6.4, 7.3, 4.2, 1.1]]) tree(x, z, h, r);
  const car = (x, z, c) => { S.solid(new RoundedBoxGeometry(4.2, 0.75, 1.75, 3, 0.25), MX + x, T + 0.45, z, c); S.solid(new RoundedBoxGeometry(2.3, 0.65, 1.55, 3, 0.25), MX + x - 0.1, T + 1.0, z, '#28323c'); for (const i of [-1.3, 1.3]) for (const j of [-0.8, 0.8]) { const g = new THREE.CylinderGeometry(0.33, 0.33, 0.2, 16); g.rotateX(Math.PI / 2); S.solid(g, MX + x + i, T + 0.22, z + j, '#1d2024'); } };
  car(-10, 12.2, '#f4f3ef'); car(9, 16.6, '#d9694a'); car(14.5, 12.2, '#3d6fa8');
  const who = (x, z, c) => { S.solid(new THREE.CapsuleGeometry(0.2, 0.75, 4, 10), MX + x, T + 0.75, z, c); S.solid(new THREE.SphereGeometry(0.14, 12, 10), MX + x, T + 1.55, z, '#c98d68'); };
  who(-1, 7.2, '#28323c'); who(0.2, 7.6, '#d9694a'); who(4.2, 9.3, '#f0c95c'); who(-12, 9.2, '#3d6fa8'); who(11.4, 9.1, '#28323c');
  return S;
}

/* the tower crane: it climbs ahead of the structure and comes down when the walls are closed */
function makeCrane(solid, mesh) {
  const Y = '#f2b61d', all = new THREE.Group(), jib = new THREE.Group(), M = new Shape(), J = new Shape(), C = new Shape(); kind = 'rail';
  const beam = (S, a, b, t) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.BoxGeometry(t, t, A.distanceTo(B)); g.applyMatrix4(new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0.01, 1, 0.02))); const m = A.add(B).multiplyScalar(0.5); S.solid(g, m.x, m.y, m.z, Y); };
  const c = [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]];
  c.forEach(([x, z], i) => { const [p, q] = c[(i + 1) % 4]; beam(M, [x, 0, z], [x, 2.4, z], 0.16); beam(M, [x, 0, z], [p, 2.4, q], 0.09); beam(M, [x, 2.4, z], [p, 2.4, q], 0.09); });
  for (const z of [-0.6, 0.6]) { beam(J, [-23, 0, z], [8, 0, z], 0.16); } beam(J, [-22, 1.3, 0], [3, 1.3, 0], 0.14);
  for (let x = -22; x < 3; x += 1.6) for (const z of [-0.6, 0.6]) { beam(J, [x, 0, z], [x + 0.8, 1.3, 0], 0.08); beam(J, [x + 0.8, 1.3, 0], [x + 1.6, 0, z], 0.08); }
  beam(J, [0, 0, 0], [0, 6, 0], 0.4); beam(J, [0, 6, 0], [-15, 1.3, 0], 0.07); beam(J, [0, 6, 0], [7.5, 0, 0], 0.07);
  box(J, 5.4, -1.9, -0.8, 7.8, 0, 0.8, '#8d9298'); box(J, -1.9, -1.6, 0.7, -0.4, 0.2, 2.0, '#f4f3ef'); box(J, -1.92, -1.0, 0.8, -1.7, 0.0, 1.9, '#28323c');
  box(C, -0.03, -1, -0.03, 0.03, 0, 0.03, '#28323c');
  const mast = new THREE.InstancedMesh(M.geometry(), solid, 26), m4 = new THREE.Matrix4(), cable = mesh(C.geometry(), solid), L = new Shape(); mast.castShadow = true; mast.frustumCulled = false;
  for (let i = 0; i < 26; i++) mast.setMatrixAt(i, m4.makeTranslation(0, i * 2.4, 0));
  box(L, -1.6, -0.25, -0.8, 1.6, 0, 0.8, CONC); const load = mesh(L.geometry(), solid);
  jib.add(mesh(J.geometry(), solid), cable, load); all.add(mast, jib); all.position.set(MX + 14.2, -SLAB, -5.5);
  return { all, pose(show, w) {
    const floor = clamp((w - 6) / BEAT, 0, FLOORS), n = Math.max(0, Math.min(26, Math.round((8 + floor * 1.0) * show) - Math.round(26 * ease(span(w, 27, 31)))));
    all.visible = show > 0 && n > 1; if (!all.visible) return;
    mast.count = n; jib.position.y = n * 2.4; jib.rotation.y = -0.5 + Math.sin(w * 1.1) * 0.42;
    const r = -13 + Math.sin(w * 0.7) * 6, drop = Math.max(1, n * 2.4 - floor * FH - 3 - 2 * Math.sin(w * 2.2)); cable.position.set(r, 0, 0); cable.scale.y = drop; load.position.set(r, -drop, 0); load.visible = w < 25;
  } };
}

/* ---------- the story ---------- */
function flat() { root.classList.remove('live'); root.classList.add('flat'); }
let renderer;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const bill = { total: 0, rows: [] };
fillNumbers();
if (still) flat(); else try { start(); } catch (e) { console.warn(e); flat(); }

function fillNumbers() {
  tally = newTally();
  const s = shell(); s.doors.forEach(doorShape); furniture(false); const apt = tally;
  tally = newTally(); coreFloor(); const core = tally;
  tally = newTally(); roof(); const top = tally;
  const num = (v) => Math.round(v).toLocaleString('en-US'), el = (t, x) => { const e = document.createElement(t); e.textContent = x || ''; return e; };
  const T = {};
  for (const [k, K] of Object.entries(KINDS)) {
    const sum = (p, t = true) => apt[k][p] * FLOORS * 2 + core[k][p] * FLOORS + (t ? top[k][p] : 0);
    T[k] = { n: sum('n', k !== 'furn'), q: sum('q'), skin: sum('skin') };
    const li = el('li'), i = el('i'); i.style.background = K.color;
    li.append(i, el('span', K.name), el('b', num(T[k].n)), el('em', K.unit ? num(T[k].q) + ' ' + K.unit : '')); $('takeoff').append(li);
  }
  const cost = COST.map(([name, f]) => [name, f(T)]), most = Math.max(...cost.map((c) => c[1]));
  bill.total = cost.reduce((a, c) => a + c[1], 0); $('nC').textContent = '$' + num(bill.total);
  for (const [name, v] of cost) { const li = el('li'), i = el('i'), b = el('b', '$' + num(v)); i.style.width = v / most * 100 + '%'; li.append(el('span', name), b, i); $('costs').append(li); bill.rows.push([b, i, v, v / most]); }
  drawBalance();
  $('nM').textContent = num(built(FLOORS)) + ' m²';
}
/* line of balance: one line per crew, weeks across, floors up */
function drawBalance() {
  const w = 420, h = 214, L = 4, B = 26, x = (t) => L + t / WEEKS * (w - L - 4), y = (f) => h - B - f / FLOORS * (h - B - 8);
  let out = '';
  for (let f = 0; f <= FLOORS; f += 3) out += `<path d="M${L} ${y(f)}H${w}" stroke="currentColor" stroke-opacity=".16"/>`;
  for (let t = 10; t < WEEKS; t += 10) out += `<text x="${x(t)}" y="${h - 7}" text-anchor="middle">Week ${t}</text>`;
  const line = CREWS.map(([n, s, c]) => `<path d="M${x(s)} ${y(0)}L${x(s + FLOORS * BEAT)} ${y(FLOORS)}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`).join('');
  const deg = -Math.atan2(y(0) - y(FLOORS), x(FLOORS * BEAT) - x(0)) * 180 / Math.PI;
  CREWS.forEach(([n, s, c], i) => { out += `<text transform="translate(${x(s + 1.2 + i * 0.4) - 5} ${y(0.8 + i * 0.27) - 5}) rotate(${deg})" style="fill:${c}" font-weight="600">${n}</text>`; });
  out += `<g opacity=".28">${line}</g><clipPath id="lobC"><rect id="lobR" width="${w}" height="${h}"/></clipPath><g clip-path="url(#lobC)">${line}</g><path id="lobL" d="M0 4V${h - B}" stroke="currentColor" stroke-width="1.5"/>`;
  $('lob').innerHTML = out; bill.week = x;
}
function built(f) { return f * (2 * 8.97 * 7.18 + CORE * (7.18 - 0.7)); }

function start() {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('view').addEventListener('webglcontextlost', flat);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 1, 600);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight('#fff1dc', 3); sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  const hemi = new THREE.HemisphereLight('#e8f3ff', '#d9c7b0', 0.7), DAY = new THREE.Color('#fff1dc'), MOON = new THREE.Color('#8ea8ff'); scene.add(sun, sun.target, hemi);

  /* materials: every one can turn into the colour of its kind */
  const K = { value: 0 };
  const coded = (m) => { m.onBeforeCompile = (sh) => { sh.uniforms.uK = K; sh.vertexShader = 'attribute vec3 kind; varying vec3 vKind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKind = kind;'); sh.fragmentShader = 'uniform float uK; varying vec3 vKind;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vKind, uK);'); }; return m; };
  const solid = coded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }));
  const brick = coded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: brickMap() }));
  const glass = coded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1.8 }));
  const LIT = { value: 0 }, tint = glass.onBeforeCompile;                      // lit rooms, up to a height in metres
  glass.onBeforeCompile = (sh) => {
    tint(sh); sh.uniforms.uLit = LIT;
    sh.vertexShader = 'varying vec3 vAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec4 at = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n at = instanceMatrix * at;\n#endif\n vAt = at.xyz;');
    sh.fragmentShader = 'uniform float uLit; varying vec3 vAt;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float fl = floor(vAt.y / 2.9), who = fract(sin(dot(vec3(floor(vAt.x / 2.3), fl, floor(vAt.z / 3.0)), vec3(12.99, 78.23, 37.7))) * 43758.5);
      float on = step((fl + who * 0.8) * 2.9 + 0.3, uLit) * step(0.2, who);
      totalEmissiveRadiance += on * mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.55, 0.2), fract(who * 7.0)) * (0.7 + 0.5 * fract(who * 13.0));`);
  };
  const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow && m !== glass; o.receiveShadow = true; o.frustumCulled = false; return o; };

  /* the apartment you see being made */
  const s = shell(), hero = new THREE.Group(), walls = new THREE.Group(), lintels = new THREE.Group(), base = new THREE.Group();
  walls.add(mesh(s.wall.geometry(), solid), mesh(s.frame.geometry(), solid), mesh(s.brick.geometry(), brick), mesh(s.glass.geometry(), glass));
  lintels.add(mesh(s.lintel.geometry(), solid), mesh(s.lintelBrick.geometry(), brick));
  base.add(mesh(s.slab.geometry(), solid), mesh(s.floor.geometry(), solid, false));
  const doors = s.doors.map((d) => { const o = mesh(doorShape(d).geometry(), solid); o.position.set(X(d.x), 0, Z(d.z)); o.rotation.y = d.a; o.userData = d; return o; });
  const order = furniture(true).map((f) => { const o = mesh(f.S.geometry(), solid); o.userData = f; return o; });
  hero.add(base, walls, lintels, ...doors, ...order); scene.add(hero);

  const photo = new THREE.Mesh(new THREE.PlaneGeometry(900 / PX, 900 / PX).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
  photo.position.set(X(450), 0.03, Z(450)); photo.renderOrder = 1; scene.add(photo);

  /* blue lines over the walls it finds */
  const LINES = [[167, 122, 813, 122], [813, 122, 813, 639], [813, 639, 167, 639], [167, 639, 167, 122], [181, 136, 800, 136], [800, 136, 800, 625], [800, 625, 181, 625], [181, 625, 181, 136], [181, 376, 800, 376], [800, 384, 181, 384], [407, 136, 407, 376], [415, 376, 415, 136], [565, 136, 565, 376], [573, 376, 573, 136]];
  const blue = new THREE.MeshBasicMaterial({ color: '#1f6feb', toneMapped: false, transparent: true });
  const lines = LINES.map(([a, b, c, d]) => { const L = Math.hypot(c - a, d - b) / PX, g = new THREE.BoxGeometry(L, 0.01, 0.05).translate(L / 2, 0, 0), o = new THREE.Mesh(g, blue); o.position.set(X(a), 0.05, Z(b)); o.rotation.y = -Math.atan2(d - b, c - a); o.renderOrder = 2; scene.add(o); return o; });

  /* the other 23 apartments, the core, the roof, the block */
  const whole = (list) => { const S = new Shape(); for (const a of list) for (const k of ['p', 'n', 'c', 'k', 't']) for (const v of a[k]) S[k].push(v); return S; };
  const lite = furniture(false).map((f) => { if (f.slide) for (let i = 2; i < f.S.p.length; i += 3) f.S.p[i] += f.slide; return f.S; });
  const leaf = s.doors.map((d) => { const S = new Shape(); const g = doorShape(d).geometry(); const m = new THREE.Matrix4().makeRotationY(d.entry ? d.shut : d.a).setPosition(X(d.x), 0, Z(d.z)); g.applyMatrix4(m); S.p = [...g.attributes.position.array]; S.n = [...g.attributes.normal.array]; S.c = [...g.attributes.color.array]; S.k = [...g.attributes.kind.array]; S.t = [...g.attributes.uv.array]; return S; });
  /* by trade, so that the tower can also be built in the order of its schedule */
  const [cs, cg] = coreFloor();
  const parts = [[0, [s.slab, s.floor, s.column], solid], [1, [s.wall, s.lintel], solid], [1, [s.brick, s.lintelBrick], brick], [2, [s.frame], solid], [2, [s.glass], glass], [3, [...leaf, ...lite], solid]];
  const stack = [];
  const many = (g, m, trade, hero) => { const o = new THREE.InstancedMesh(g, m, FLOORS); o.castShadow = m !== glass; o.receiveShadow = true; o.frustumCulled = false; o.userData = { trade, hero }; o.visible = false; scene.add(o); stack.push(o); };
  for (const [trade, list, m] of parts) { const S = whole(list); many(S.geometry(), m, trade, true); many(S.geometry(true), m, trade, false); }
  many(cs.geometry(), solid, 0, false); many(cg.geometry(), glass, 2, false);
  const top = mesh(roof().geometry(), solid), site = mesh(block().geometry(), solid); scene.add(top, site);

  const crane = makeCrane(solid, mesh); scene.add(crane.all);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2, color: '#1b2a38' })); ground.receiveShadow = true; scene.add(ground);

  /* labels pinned to the model */
  const tag = (text, cls, x, y, z, a, b) => { const e = document.createElement('span'); e.className = cls; e.textContent = text; $('labels').append(e); return { e, at: new THREE.Vector3(X(x), y, Z(z)), a, b }; };
  const tags = [tag('3.14 m', 'dim', 294, 0.1, 108, 1.35, 2.05), tag('2.08 m', 'dim', 490, 0.1, 108, 1.42, 2.05), tag('3.14 m', 'dim', 686, 0.1, 108, 1.49, 2.05), tag('8.60 m', 'dim', 330, 0.1, 655, 1.56, 2.05), tag('3.34 m', 'dim', 836, 0.1, 256, 1.6, 2.05),
    tag('Bedroom 10.5 m²', 'room', 296, 1.0, 250, 2.66, 3.02), tag('Bath 6.9 m²', 'room', 490, 1.0, 270, 2.7, 3.02), tag('Bedroom 10.5 m²', 'room', 690, 1.0, 250, 2.74, 3.02), tag('Living and kitchen 28.7 m²', 'room', 540, 1.0, 560, 2.78, 3.02)];

  /* camera: what to look at, from where, and how many metres must fit in the free part of the screen */
  const H = FLOORS * FH;
  const SHOTS = [ // at, target x y z, azimuth, tilt from vertical, width, height to fit
    [0, 0, 0, 0.6, 0, 0.001, 9.6, 9.4], [1.0, 0, 0, 0.2, 0, 0.001, 10.6, 9.4], [2.0, 0, 0, 0.2, 0, 0.001, 10.6, 9.4],
    [2.55, 0, 0.6, 0.3, -0.36, 0.62, 11.6, 9.4], [3.0, 0, 0.6, 0.5, 0.36, 0.72, 11.6, 9.0],
    [3.32, X(226), 0.7, Z(535), 1.5, 0.72, 4.4, 4.3], [3.95, X(226), 0.7, Z(535), 1.28, 0.62, 4.4, 4.3],
    [4.35, MX + 2, 7, 2, 0.5, 1.14, 36, 27], [4.8, MX, H * 0.42, 1, 0.5, 1.3, 38, H * 1.34], [5.08, MX, H * 0.42, 1, 0.66, 1.3, 38, H * 1.34],
    [5.42, MX, H * 1.0, 0, 0.72, 1.12, 30, 46], [5.93, MX, H * 1.35, 0, 0.32, 1.0, 25, 27],
    [6.1, MX + 2, H * 0.62, 0, 0.5, 1.3, 42, H * 1.74], [6.92, MX + 2, H * 0.62, 0, -0.42, 1.3, 42, H * 1.74], [7.12, MX, H * 0.44, 1, -0.5, 1.34, 36, H * 1.32], [8, MX, H * 0.44, 1, -0.16, 1.42, 32, H * 1.2]];
  const shot = (u) => { let i = 0; while (i < SHOTS.length - 2 && u > SHOTS[i + 1][0]) i++; const a = SHOTS[i], b = SHOTS[i + 1], t = ease(span(u, a[0], b[0])); return a.map((v, k) => (k > 5 ? Math.exp(mix(Math.log(v), Math.log(b[k]), t)) : mix(v, b[k], t))); };

  const SKY = [[0, '#ffffff'], [2.1, '#ffffff'], [3.0, '#e6f1f4'], [4.3, '#a9d6e8'], [4.9, '#a9d6e8'], [5.05, '#0b0f14'], [5.93, '#0b0f14'], [6.05, '#f8dcc1'], [6.92, '#fbe6d0'], [7.06, '#3a3a66'], [7.35, '#0b0f14'], [8, '#0b0f14']].map(([u, c]) => [u, new THREE.Color(c)]);
  const sky = new THREE.Color(), M = new THREE.Matrix4(), v = new THREE.Vector3();
  const copies = [...document.querySelectorAll('.copy')];
  let W = 0, Ht = 0, full = false, mx = 0, my = 0, dark = null, shownWeek = -1, shownLit = -1;
  const size = () => { const r = $('stage').getBoundingClientRect(); W = r.width; Ht = r.height; renderer.setSize(W, Ht, false); };

  function draw(u) {
    /* 1. plan to apartment */
    lines.forEach((o, i) => { const t = ease(span(u, 1.02 + i * 0.025, 1.3 + i * 0.03)); o.scale.x = Math.max(t, 0.0001); o.visible = t > 0 && u < 2.35; }); blue.opacity = 1 - span(u, 2.05, 2.3);
    const up = ease(span(u, 2.02, 2.45));
    photo.material.opacity = 1 - ease(span(u, 2.1, 2.5)); photo.visible = photo.material.opacity > 0; base.visible = u > 2.02;
    walls.visible = up > 0; walls.scale.y = Math.max(up, 0.001);
    lintels.children.forEach((o) => { const t = out(span(u, 2.4, 2.62)); o.visible = t > 0; o.position.y = (1 - t) * 2.2; o.scale.setScalar(1); });
    doors.forEach((o, i) => { const t = out(span(u, 2.35, 2.6)); o.visible = t > 0; o.scale.y = Math.max(t, 0.001); if (o.userData.entry) { const w = u < 3.1 ? 0.62 : mix(0.62, 0, ease(span(u, 3.62, 3.85))); o.rotation.y = mix(mix(o.userData.a, o.userData.shut, w), o.userData.shut, ease(span(u, 4.0, 4.15))); } });
    order.forEach((o, i) => { const q = span(u, 2.22 + i * 0.011, 2.42 + i * 0.011), t = out(q) + Math.sin(q * Math.PI) * 0.08; o.visible = q > 0; o.scale.y = Math.max(t, 0.001); if (o.userData.slide) o.position.z = o.userData.slide * ease(span(u, 3.38, 3.62)); });

    /* 2. apartment to tower, then taken apart */
    const apart = ease(span(u, 5.1, 5.5)) * 4.6, level = (f) => f * (FH + apart);
    const drop = (f) => span(u, 4.12 + f * 0.043, 4.3 + f * 0.043), fall = (q) => (1 - out(q)) * 16;
    const away = ease(span(u, 5.88, 6.03)) * 150, build = u >= 6.03, week = span(u, 6.1, 6.9) * WEEKS;
    hero.visible = u < 5.6;
    for (const o of stack) {
      const { trade, hero: hers } = o.userData, first = hers && hero.visible ? 1 : 0; let n = 0;
      for (let i = first; i < FLOORS; i++) {
        let y, sy = 1;
        if (build) {
          const q = clamp((week - CREWS[trade][1] - i * BEAT) / BEAT); if (q <= 0) break;
          y = i * FH + (trade ? 0 : (1 - out(clamp(q * 1.6))) * 5); if (trade) sy = Math.max(ease(q), 0.001);
        } else { const q = drop(i); if (q <= 0) break; y = level(i) + fall(q) + away; }
        M.makeScale(1, sy, 1).setPosition(0, y, 0); o.setMatrixAt(n++, M);
      }
      o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = true;
    }
    const qr = build ? clamp((week - 24.5) / 1.5) : drop(FLOORS); top.visible = qr > 0; top.position.y = level(FLOORS) * (build ? 0 : 1) + (build ? FLOORS * FH : 0) + fall(qr) * (build ? 0.5 : 1) + (build ? 0 : away);
    const st = build ? ease(span(u, 6.0, 6.12)) : ease(span(u, 4.0, 4.3)); site.visible = st > 0 && (u < 5.3 || build); site.position.y = -(1 - st) * (build ? 14 : 3) - (build ? 0 : ease(span(u, 5.05, 5.3)) * 14);
    ground.position.y = mix(-SLAB, -1.45, build ? 1 : st); ground.material.opacity = 0.2 * (build ? st * (1 - span(u, 6.92, 7.1)) : 1 - span(u, 4.95, 5.1));
    crane.pose(build ? st : 0, week);
    if (week !== shownWeek) { shownWeek = week; const x = bill.week(week); $('lobR').setAttribute('width', x); $('lobL').setAttribute('transform', `translate(${x} 0)`); $('nW').textContent = Math.max(1, Math.ceil(week)); }

    /* 4. night falls, the lights come on and the bill adds up */
    const night = ease(span(u, 6.95, 7.3)), lit = span(u, 7.12, 7.7) * (FLOORS + 0.4); LIT.value = lit * FH;
    if (lit !== shownLit && u > 6.8) { shownLit = lit; const q = clamp(lit / FLOORS), usd = (v) => '$' + Math.round(v * q).toLocaleString('en-US'); $('nC').textContent = usd(bill.total); for (const [b, i, v, w] of bill.rows) { b.textContent = usd(v); i.style.width = w * q * 100 + '%'; } }
    K.value = ease(span(u, 5.12, 5.45)) * (u < 6.03 ? 1 : 0); glass.opacity = Math.max(mix(0.5, 0.78, K.value), mix(0.5, 0.92, night));

    /* one text at a time, out of the way of the model */
    copies.forEach((c, i) => { const o = full ? 0 : Math.min(i ? span(u, i + 0.0, i + 0.09) : 1, 1 - span(u, i + 0.91, i + 1)); c.style.opacity = o; c.style.visibility = o > 0 ? 'visible' : 'hidden'; });

    const done = clamp((u - 4.2) / 0.52), f = Math.max(1, Math.round(done * FLOORS));
    $('nF').textContent = f; $('nA').textContent = f * 2; $('nM').textContent = Math.round(built(f)).toLocaleString('en-US') + ' m²';

    /* sky and ink */
    let i = 0; while (i < SKY.length - 2 && u > SKY[i + 1][0]) i++;
    sky.copy(SKY[i][1]).lerp(SKY[i + 1][1], span(u, SKY[i][0], SKY[i + 1][0]));
    root.style.setProperty('--ground', '#' + sky.getHexString());
    const d = u > 5 && u < 5.985 || u > 6.99; if (d !== dark) { dark = d; root.style.setProperty('--ink', d ? '#f4f3ef' : '#14181d'); }
    sun.intensity = mix(mix(3, 2.2, K.value), 0.5, night); sun.color.copy(DAY).lerp(MOON, night); hemi.intensity = mix(0.7, 0.22, night); scene.environmentIntensity = mix(0.55, 0.1, night);

    /* camera */
    const [, tx, ty, tz, az, tilt, fw, fh] = shot(u), tall = W < 760 || W < Ht, low = ease(span(u, 5.95, 6.1));
    const area = full ? [0.5, 0.5, 0.94, 0.94] : tall ? [0.5, mix(0.69, 0.76, low), 0.92, mix(0.54, 0.43, low)] : [0.7, 0.53, 0.54, 0.86];           // centre x, y and size of the free part
    const tan = Math.tan(cam.fov * Math.PI / 360) * 2, D = Math.max(fh / (tan * area[3]), fw / (tan * (W / Ht) * area[2]));
    const a = az + mx * 0.09, p = clamp(tilt + my * 0.05 + (u < 2 ? Math.abs(mx) * 0.03 : 0), 0.001, 1.5);
    cam.aspect = W / Ht; cam.near = D * 0.2; cam.far = D * 4;
    cam.position.set(tx + D * Math.sin(p) * Math.sin(a), ty + D * Math.cos(p), tz + D * Math.sin(p) * Math.cos(a)); cam.lookAt(tx, ty, tz);
    cam.setViewOffset(W, Ht, (0.5 - area[0]) * W, (0.5 - area[1]) * Ht, W, Ht);

    /* the sun follows what is in view, so shadows stay sharp */
    const R = Math.max(fw, fh) * 0.62 + 2; sun.target.position.set(tx, ty, tz); sun.position.set(tx - R * 1.1, ty + R * 1.9, tz + R * 1.25);
    const c = sun.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 0.1; c.far = R * 5; c.updateProjectionMatrix(); sun.shadow.normalBias = R * 0.003;

    cam.updateMatrixWorld();
    for (const g of tags) { const o = Math.min(span(u, g.a, g.a + 0.08), 1 - span(u, g.b, g.b + 0.08)); g.e.style.opacity = o; if (o > 0) { v.copy(g.at).project(cam); g.e.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * Ht).toFixed(1)}px) translate(-50%,-50%)`; } }
    renderer.render(scene, cam);
  }

  /* scroll position in chapters, read at mid-screen: 2.5 = halfway through the third one */
  const beats = [...document.querySelectorAll('.beat')];
  const where = () => { for (let i = 0; i < beats.length; i++) { const r = beats[i].getBoundingClientRect(); const y = innerHeight / 2; if (r.bottom > y || i === beats.length - 1) return i + clamp((y - r.top) / r.height); } return 0; };
  let now = 0, sx = 0, sy = 0, last = 0, dirty = true, shown = false, slow = 0, drew = false, saved = 0;
  function tick(t) {
    requestAnimationFrame(tick); if (!shown) return;
    const gap = t - last, dt = Math.min(0.05, gap / 1000); last = t;
    if (drew && gap < 1000) {                                                    // a computer that falls behind gets fewer pixels, then no shadows
      slow = Math.max(0, slow + (gap > 34 ? 1 : -1));
      if (slow > 14 && saved < 2) { slow = 0; saved++; if (saved === 1) renderer.setPixelRatio(1); else { sun.castShadow = false; } size(); }
    }
    drew = false;
    const to = where(), k = 1 - Math.exp(-dt * 6), n = now + (to - now) * k;
    mx += (sx - mx) * k; my += (sy - my) * k;
    if (!dirty && Math.abs(n - now) < 1e-5 && Math.abs(sx - mx) + Math.abs(sy - my) < 1e-3) return;
    now = Math.abs(to - n) < 1e-4 ? to : n; dirty = false;
    const left = beats[beats.length - 1].getBoundingClientRect().bottom; root.classList.toggle('end', left < innerHeight * 0.25);
    if (left < -50) now = to;                                                   // behind the footer: go straight to the last picture
    draw(now); drew = true;
  }
  addEventListener('resize', () => { size(); dirty = true; });
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { sx = e.clientX / innerWidth * 2 - 1; sy = e.clientY / innerHeight * 2 - 1; });
  size();
  new THREE.TextureLoader().load('/img/brochure.jpg', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; photo.material.map = tex; photo.material.needsUpdate = true;
    now = where(); draw(now); shown = true; root.classList.add('live');
  }, undefined, flat);
  requestAnimationFrame(tick);
  window.building = { draw(u, whole = false) { shown = false; full = whole; size(); draw(u); return renderer.info.render; } };   // for checking single frames
}

function brickMap() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#a98a78'; g.fillRect(0, 0, 512, 512);
  const h = 512 / 12, w = 512 / 4;
  for (let y = 0; y < 12; y++) for (let x = -1; x < 5; x++) { g.fillStyle = `hsl(${13 + r() * 6} ${34 + r() * 8}% ${45 + r() * 8}%)`; g.fillRect(x * w + (y % 2) * w / 2 + 2, y * h + 2, w - 4, h - 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
