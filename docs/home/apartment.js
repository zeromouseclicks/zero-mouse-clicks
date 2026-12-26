/* The brochure apartment of the New CAD scene, modelled by hand over img/brochure.jpg.
   Plan coordinates are pixels of that picture (72 px = 1 m, from its printed 8.60 m living room). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const PX = 72, X = (p) => (p - 490) / PX, Z = (p) => (p - 380) / PX, CLEAR = 2.6, SLAB = 0.3, HEAD = 2.15;
/* the brochure's colours, brought down to a scale model's */
const quiet = (c) => { if (c === 'brick') return c; const k = new THREE.Color(c), h = {}; k.getHSL(h); return k.setHSL(h.h, h.s * .42, h.l); };
class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; }
  quad(v, n, col) { for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...v[i]); this.n.push(...n); } this.c.push([quiet(col), 6]); }
  solid(geo, x, y, z, col, rot) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (rot) g.rotateY(rot); g.translate(x, y, z); for (const v of g.attributes.position.array) this.p.push(v); for (const v of g.attributes.normal.array) this.n.push(v); this.c.push([quiet(col), g.attributes.position.count]); }
}
/* A box in metres. col = one colour, or a colour per face { t, b, n, s, w, e, o }; brick = the faces that look outside. */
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
    if (brick.includes(f)) skin.quad(v, n, 'brick');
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
   
    let at = a0;
    for (const [p, q, t] of ops) {
      put(s.wall, s.brick, at, p, 0, CLEAR, face, skin);
      put(s.lintel, s.lintelBrick, p, q, HEAD, CLEAR, face, skin);
      if (t === 'win') put(s.wall, s.brick, p, q, 0, 0.9, face, skin);
      if (t !== 'door') {
        const y0 = t === 'win' ? 0.9 : 0.02, m = (b0 + b1) / 2, n = Math.max(1, Math.round((q - p) / PX / 0.95)), f = 3;
        
        const bar = (p1, q1, y1, y2) => (o === 'h' ? box(s.frame, A(p1), y1, B(m - 2.5), A(q1), y2, B(m + 2.5), FRAME) : box(s.frame, B(m - 2.5), y1, A(p1), B(m + 2.5), y2, A(q1), FRAME));
        bar(p, q, y0, y0 + 0.05); bar(p, q, HEAD - 0.05, HEAD);
        for (let i = 0; i <= n; i++) { const c = p + (q - p - f) * i / n; bar(c, c + f, y0 + 0.05, HEAD - 0.05); }
        if (o === 'h') box(s.glass, A(p), y0, B(m - 0.5), A(q), HEAD, B(m + 0.5), GLASS); else box(s.glass, B(m - 0.5), y0, A(p), B(m + 0.5), HEAD, A(q), GLASS);
      }
      at = q;
    }
    put(s.wall, s.brick, at, a1, 0, CLEAR, face, skin);
  };
  wall('h', 181, 800, 122, 136, [[234, 357, 'win'], [458, 523, 'win'], [623, 746, 'win']], 'n');
  wall('h', 181, 800, 625, 639, [[547, 757, 'slide']], 's');
  wall('v', 122, 639, 167, 181, [[419, 499, 'win'], [546, 614, 'door']], 'ns');
  wall('v', 122, 639, 800, 813, [[200, 308, 'win'], [431, 545, 'win']], 'ens');
  wall('h', 181, 800, 376, 384, [[342, 398, 'door'], [475, 527, 'door'], [591, 644, 'door']]);
  wall('v', 136, 376, 407, 415); wall('v', 136, 376, 565, 573);

  // slab, balcony and railing
  box(s.slab, X(167), -SLAB, Z(122), X(813), -0.012, Z(639), CONC);
  box(s.slab, X(527), -0.22, Z(639), X(812), -0.012, Z(728), CONC);
  
  const r = (x0, z0, x1, z1, y0, y1, c) => box(s.frame, X(x0), y0, Z(z0), X(x1), y1, Z(z1), c);
  r(527, 725, 812, 728, 1.0, 1.05, '#3a3d40'); r(527, 639, 530, 728, 1.0, 1.05, '#3a3d40'); r(809, 639, 812, 728, 1.0, 1.05, '#3a3d40');
  for (let i = 0; i <= 24; i++) r(527 + i * 11.75, 726, 528.6 + i * 11.75, 727.6, -0.01, 1.0, '#3a3d40');
  for (let i = 1; i < 8; i++) for (const x of [527.5, 810.5]) r(x, 639 + i * 11, x + 1.6, 640.6 + i * 11, -0.01, 1.0, '#3a3d40');

  // columns, hidden inside the walls once those are up
  for (const [x, z] of [[174, 129], [411, 129], [569, 129], [806, 129], [174, 380], [806, 380], [174, 632], [380, 632], [520, 632], [806, 632]]) {
    box(s.column, X(x) - 0.065, 0, Z(z) - 0.065, X(x) + 0.065, CLEAR - 0.01, Z(z) + 0.065, '#d5d0c5');
  }

  // floors: real boards and tiles, each a slightly different tone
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
function doorShape(d) { const S = new Shape(); box(S, 0, 0.01, -0.02, d.w / PX, HEAD - 0.03, 0.02, d.entry ? '#8a5230' : '#fbfaf7'); box(S, d.w / PX - 0.12, 1.0, -0.06, d.w / PX - 0.04, 1.03, 0.06, '#3a3d40'); return S; }

/* ---------- furniture ---------- */
function furniture(fine) {
  const list = [];
  const put = (name, draw, more) => { const S = new Shape(); draw(S); list.push(Object.assign({ name, S }, more)); };
  const b = (S, x0, z0, x1, z1, y0, y1, c, r = 0) => {
    if (!fine || !r) return box(S, X(x0), y0, Z(z0), X(x1), y1, Z(z1), c);
    const w = (x1 - x0) / PX, d = (z1 - z0) / PX, h = y1 - y0;
    S.solid(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, d / 2.01, h / 2.01)), X((x0 + x1) / 2), (y0 + y1) / 2, Z((z0 + z1) / 2), c);
  };
  const cyl = (S, x, z, r, y0, y1, c, r2 = r) => S.solid(new THREE.CylinderGeometry(r2 / PX, r / PX, y1 - y0, fine ? 36 : 10), X(x), (y0 + y1) / 2, Z(z), c);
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
  put('table', (S) => { cyl(S, 457, 495, 39, 0.7, 0.75, WOOD); cyl(S, 457, 495, 5, 0.04, 0.7, '#9b6a3f'); cyl(S, 457, 495, 19, 0, 0.04, '#9b6a3f'); cyl(S, 457, 495, 4, 0.75, 0.87, WHITE); });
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
  put('bistro', (S) => { cyl(S, 662, 684, 20, 0.7, 0.73, WHITE); cyl(S, 662, 684, 2.5, 0.02, 0.7, '#3a3d40'); cyl(S, 662, 684, 13, 0, 0.02, '#3a3d40'); });
  for (const x of [623, 702]) put('stool', (S) => { cyl(S, x, 684, 16, 0.38, 0.45, WOOD); cyl(S, x, 684, 12, 0, 0.38, '#b57e4a', 14); });
  return list;
}

/* everything that stays put, the glass, and what moves: three inner doors, the front door and the fridge */
export function apartment() {
  const s = shell(), F = furniture(true), fr = F.find((f) => f.name === 'fridge');
  return { still: [s.slab, s.wall, s.brick, s.lintel, s.lintelBrick, s.floor, s.frame, ...F.filter((f) => f !== fr).map((f) => f.S)], glass: [s.glass],
    doors: s.doors.map((d) => ({ shape: doorShape(d), x: X(d.x), z: Z(d.z), a: d.a, shut: d.shut, entry: !!d.entry })), fridge: { shape: fr.S, slide: fr.slide } };
}
