// copies the app's own code (docs/apps) into lib/, so the server computes exactly what the web app computes
import { cpSync, mkdirSync } from 'node:fs';
const A = new URL('../../docs/apps/', import.meta.url);
mkdirSync(new URL('./lib/', import.meta.url), { recursive: true });
for (const f of ['engine.js', 'pricebook.js', 'measure.js', 'ifcread.js', 'xlsx.js'])
  cpSync(new URL('new-bim-5d/' + f, A), new URL('./lib/' + f, import.meta.url));
for (const f of ['newbim.js', 'newbim_bg.wasm']) cpSync(new URL('new-ifc/wasm/' + f, A), new URL('./lib/' + f, import.meta.url));
console.log('lib/ updated from docs/apps');
