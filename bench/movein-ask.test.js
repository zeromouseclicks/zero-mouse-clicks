/* The words of the move-in assistant: node bench/movein-ask.test.js
   1. sizes, pieces and rooms are read right from English and Spanish questions
   2. the steps follow the path the simulator found: same doors, same poses, ends in its place; and no blanks in any answer */
const fs = require('fs'), path = require('path'), assert = require('assert');
const DIR = path.join(__dirname, '../docs/apps/new-cad/'), M = require(DIR + 'movein.js'), Y = require(DIR + 'movein-say.js'), home = JSON.parse(fs.readFileSync(DIR + 'sample-home.json'));

const near = (a, b, t) => { assert(a, t); a.forEach((v, i) => assert(Math.abs(v - b[i]) < 0.011, t + ': ' + a)); };
for (const [t, L, kind, size] of [
  ['nevera de 80', 'es', 'fridge', [0.8, 0.7, 1.8]], ['sofá de 2,40 m', 'es', 'sofa', [2.4, 0.9, 0.85]], ['sofa 240 x 95 x 85', 'es', 'sofa', [2.4, 0.95, 0.85]], ['sofá de 240 por 90 por 80', 'es', 'sofa', [2.4, 0.9, 0.8]],
  ['sofá de 3 puestos', 'es', 'sofa', [2.1, 0.9, 0.85]], ['cama queen', 'es', 'bed', [1.6, 1.9, 0.55]], ['king bed', 'en', 'bed', [1.93, 2.03, 0.55]], ["couch 7'6\" long", 'en', 'sofa', [2.286, 0.9, 0.85]],
  ['fridge 32 inches wide and 70 inches tall', 'en', 'fridge', [0.813, 0.7, 1.778]], ['a 32 fridge', 'en', 'fridge', [0.813, 0.7, 1.8]], ['armario de 2 metros de alto y 1,5 de ancho', 'es', 'wardrobe', [1.5, 0.6, 2]],
  ['una nevera de 70 de ancho x 72 de fondo x 1.80 de alto', 'es', 'fridge', [0.7, 0.72, 1.8]], ['sofa 84 x 36 x 34 in', 'en', 'sofa', [2.134, 0.914, 0.864]], ['bed 160x200 bedroom 2', 'en', 'bed', [1.6, 2, 0.55]]
]) { const q = Y.parse(t, L, 'cm'); assert.equal(q.kind, kind, t); near(q.size, size, t); }
assert.equal(Y.parse('bed 160x200 bedroom 2', 'en', 'cm').room, 'bedroom 2'); assert.equal(Y.parse('el pasillo mide 1.20', 'es', 'cm').hall, 1.2); assert.equal(Y.parse('stairs are 110 cm wide', 'en', 'cm').stairs, 1.1);
assert(!Y.parse('nevera de 300 litros', 'es', 'cm').size, 'litres are not a size'); assert.equal(Y.langOf('¿cómo giro mi sofá?'), 'es'); assert.equal(Y.langOf('how do I turn my sofa'), 'en');

const it = (name, kind, w, d, h, room, want) => ({ name, kind, w, d, h, room, want });
const list = () => [it('Sofa', 'sofa', 2, 0.9, 0.85, 'living', 'living'), it('Fridge', 'fridge', 0.65, 0.6, 1.85, 'kitchen', 'kitchen'), it('Bed', 'bed', 1.6, 2, 0.55, 'bedroom 1', 'bed'), it('Wardrobe', 'wardrobe', 2.4, 0.6, 2.25, 'bedroom 1', 'bed'), it('Desk', 'desk', 1.4, 0.7, 0.75, 'bedroom 2', 'bed')];
const build = { hall: 1.5, stairs: 1.2, lift: { dw: 0.8, dh: 2, cw: 1.1, cd: 1.4, ch: 2.2 } }, res = M.simulate(home, list(), build), H = new M.Home(Object.assign({}, home, res.furn ? { furn: res.furn } : {}), build.hall);
const x = { M, H, rows: res.rows, res, own: false, mine: false, unit: 'cm', build };
const ST = (t, L) => Y.answer('how_in', Y.parse(t, L, 'cm'), x, L).steps;
let s = ST('el sofá', 'es'); assert(/escalera/.test(s[0])); assert(/páralo de punta/.test(s[1])); assert(/puerta de entrada.*2,5 cm/.test(s[2])); assert(/^En la sala, bájalo/.test(s[3])); assert.equal(s.length, 4);
s = ST('my bed', 'en'); assert(/mattress/.test(s[0])); assert(s.some(t => /front door/.test(t)) && s.some(t => /the door to bedroom 1/.test(t))); assert(/bedroom 1.*lay it flat.*place/.test(s[s.length - 1]));
assert(/legs off/.test(ST('desk', 'en')[0])); assert.equal(ST('wardrobe', 'en').length, 0);
let n = 0;
for (const u of ['cm', 'in']) for (const mine of [false, true]) for (const L of ['es', 'en']) for (const k of Object.keys(Y.LABEL).concat('none')) for (const t of ['', 'sofa', L === 'es' ? 'nevera' : 'fridge', 'bed', L === 'es' ? 'armario' : 'wardrobe', 'desk', 'piano']) {
  const a = Y.answer(k === 'max_size' ? 'fits' : k, Y.parse(t, L, u), Object.assign({}, x, { mine, unit: u }), L), all = [a.text, a.after || ''].concat(a.steps || [], a.list || [], a.chips.map(c => c.t)).join(' ');
  assert(a.text && !/undefined|NaN|null|@/.test(all), k + ' ' + t + ': ' + all); n++;
}
console.log(n + ' answers, all good');
