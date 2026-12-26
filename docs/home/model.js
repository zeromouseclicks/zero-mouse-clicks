/* The tower measured, priced and scheduled by the New BIM 5D engine itself (the app's own files). */
import { buildTower, solid } from './tower.js?v=2';
import * as E from '/apps/new-bim-5d/engine.js?v=4';
import { measureTris } from '/apps/new-bim-5d/measure.js?v=1';
export { E };
export const els = buildTower();
els.forEach((e) => { e.q = measureTris(e.b.map(solid)); });
export const base = E.sampleBase('US');
export const settings = Object.assign(E.defaultSettings('US'), { start: '2027-01-04', units: 'metric' });
Object.assign(settings.crews, { STR: 1, ENV: 1, WAL: 2, MEP: 2, FIN: 2 });
export let budget, sched, curve;
export function price() { budget = E.buildBudget({ elements: els }, base, settings); return budget; }
price(); sched = E.buildSchedule(budget, settings); 
export function spent(t) { return sched.acts.reduce((s, a) => s + (a.cost > 0 ? a.cost * E.planPct(a, t) : 0), 0); }
export const item = (e) => budget.items.find((i) => i.key === e.key);
