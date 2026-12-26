/* New BIM 5D assistant: type what you want, or pick an action, and it is done for you.
   What people type is read by the app's own AI model (brain.js: trained from scratch, runs in this browser, free),
   which picks one of the routines below; key-word rules stay as the backup when the model is unsure or cannot load.
   Nothing is sent anywhere. initAssistant(api) receives the app's own functions. */
import * as brain from './brain.js?v=3';
import * as gemma from './gemma.js?v=12';
import * as own from './own.js?v=1';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
const escH = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* words people use for the categories of the model (category names are the app's English ones) */
const CATS = [
  [/\b(walls?|muros?|paredes?|tabiques?|particiones?)\b/, 'Walls'], [/\b(curtain ?walls?|muros? cortina|fachadas? de vidrio)\b/, 'Curtain walls'],
  [/\b(slabs?|floors?|losas?|placas?|entrepisos?)\b/, 'Floors and slabs'], [/\b(roofs?|cubiertas?|techos?)\b/, 'Roofs'], [/\b(ceilings?|cielos?( rasos?)?|cielorrasos?|acabados?)\b/, 'Ceilings and finishes'],
  [/\b(columns?|columnas?|pilares?)\b/, 'Columns'], [/\b(beams?|framing|vigas?|viguetas?)\b/, 'Beams and framing'], [/\b(foundations?|footings?|zapatas?|cimentacion(es)?|cimientos?)\b/, 'Foundations'],
  [/\b(piles?|pilotes?)\b/, 'Piles'], [/\b(doors?|puertas?)\b/, 'Doors'], [/\b(windows?|ventanas?)\b/, 'Windows'], [/\b(stairs?|escaleras?)\b/, 'Stairs'], [/\b(ramps?|rampas?)\b/, 'Ramps'],
  [/\b(railings?|barandas?|barandales?|pasamanos)\b/, 'Railings'], [/\b(furniture|muebles?|mobiliario)\b/, 'Furniture'], [/\b(plumbing fixtures?|fixtures?|aparatos? sanitarios?|sanitarios?|lavamanos|inodoros?)\b/, 'Plumbing fixtures'],
  [/\b(pipes?|piping|tuberias?|tubos?)\b/, 'Pipes'], [/\b(fittings?|accesorios?)\b/, 'Pipe fittings'], [/\b(ducts?|ductos?)\b/, 'Ducts'], [/\b(lights?|lighting|luminarias?|lamparas?)\b/, 'Lighting fixtures'],
  [/\b(mullions?|perfiles?|parteluces?)\b/, 'Mullions and members'], [/\b(panels?|glazing|paneles?|vidrios?)\b/, 'Panels and glazing'], [/\b(elevators?|ascensores?)\b/, 'Elevators'], [/\b(rooms?|spaces?|espacios?|recintos?)\b/, 'Rooms'],
];
/* site words for materials (the model's materials and type names are English) */
const MATS = [[/^(concreto|hormigon|cemento)s?$/, 'concrete'], [/^(hierros?|aceros?|varillas?|refuerzos?|metal(ica)?)$/, 'steel'], [/^(madera)s?$/, 'wood'],
  [/^(vidrio|cristal)(es)?$/, 'glass'], [/^(ladrillos?|mamposteria|bloques?)$/, 'masonry'], [/^(yeso|drywall|pa[nñ]ete)$/, 'gypsum'], [/^(aluminio)$/, 'aluminum']];
const enMat = (w) => { const m = MATS.find(([re]) => re.test(w)); return m ? m[1] : w; };
const MONTHS = { jan: 0, january: 0, ene: 0, enero: 0, feb: 1, february: 1, febrero: 1, mar: 2, march: 2, marzo: 2, apr: 3, april: 3, abr: 3, abril: 3, may: 4, mayo: 4, jun: 5, june: 5, junio: 5,
  jul: 6, july: 6, julio: 6, aug: 7, august: 7, ago: 7, agosto: 7, sep: 8, sept: 8, september: 8, septiembre: 8, setiembre: 8, oct: 9, october: 9, octubre: 9, nov: 10, november: 10, noviembre: 10, dec: 11, december: 11, dic: 11, diciembre: 11 };

export function initAssistant(A) {
  const $ = (id) => document.getElementById(id);
  let said = null;   // the language of the request being answered
  let asked_t = '';   // the words of that request (normalised), for details the model does not carry, such as m³
  const es = () => (said || A.lang()) === 'es';
  const SPANISH = /[áéíóúñ¿¡]|\b(que|cuanto|cuantos|cuantas|muestra\w*|ensena\w*|el|la|los|las|del|de|para|por|presupuesto|programacion|exporta\w*|descarga\w*|ver|todo|planta|nivel|hay|abre|abrir|cambia\w*|colorea\w*|ruta|ayuda|hola|deshacer|precios|cantidades|tablero|avance|corte|piso)\b/;
  const ENGLISH = /\b(the|how|show|export|what|me|open|find|plan|level|play|go|to|of|prices|budget|schedule|help|hello|hi|doors|walls|all|undo)\b/;
  const L = (en, sp) => (es() ? sp : en);
  const TT = (x) => (es() && window.I18N ? window.I18N.es(x) : x);
  const log = $('alog'), sug = $('asug'), form = $('aform'), q = $('aq');

  function say(html, chips, who) {
    const d = document.createElement('div'); d.className = 'amsg ' + (who || 'bot'); if (who !== 'me' && why) d.title = why;
    d.innerHTML = html + (chips && chips.length ? '<div class="achips">' + chips.map((c) => chip(c)).join('') + '</div>' : '');
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    while (log.children.length > 60) log.firstChild.remove();
  }
  const chip = (c) => `<button type="button" class="achip" data-ask="${escH(c[1] || c[0])}">${escH(c[0])}</button>`;

  /* the actions offered as buttons, before and after a model is open */
  function suggestions() {
    if (!A.S.loaded) return [[L('Try the sample model', 'Probar el modelo de ejemplo'), 'open the sample'], [L('Open my model', 'Abrir mi modelo'), 'open my model'], [L('Download the price template', 'Descargar la plantilla de precios'), 'template'], [L('What can you do?', '¿Qué puedes hacer?'), 'help']];
    const lv = A.S.levels && A.S.levels.length ? A.S.levels[Math.min(1, A.S.levels.length - 1)].name : '';
    return [
      [L('How much does it cost?', '¿Cuánto cuesta?'), 'how much does it cost'],
      [L('How long does it take?', '¿Cuánto dura la obra?'), 'how long does it take'],
      [L('Play the 4D', 'Reproducir el 4D'), 'play 4d'],
      [L('Critical path', 'Ruta crítica'), 'critical path'],
      [L('Budget to Excel', 'Presupuesto a Excel'), 'export budget excel'],
      [L('Schedule to Excel', 'Programación a Excel'), 'export schedule excel'],
      [L('Full report as PDF', 'Informe completo en PDF'), 'export full report pdf'],
      [L('Most expensive items', 'Ítems más costosos'), 'most expensive'],
      [L('Colour by cost', 'Colorear por costo'), 'colour by cost'],
      showSug(),
      lv ? [L('Plan of ', 'Planta de ') + lv, 'plan ' + lv] : null,
      [L('What can you do?', '¿Qué puedes hacer?'), 'help'],
      [L('Suggestions or custom work', 'Sugerencias o trabajo a la medida'), 'suggestions'],
    ].filter(Boolean);
  }
  function showSug() {
    const has = (c) => A.S.els.some((e) => A.catName(e) === c);
    const c = [['Doors', 'Show me the doors', 'Muéstrame las puertas', 'find doors'], ['Columns', 'Show me the columns', 'Muéstrame las columnas', 'find columns'], ['Walls', 'Show me the walls', 'Muéstrame los muros', 'find walls'], ['Pipes', 'Show me the pipes', 'Muéstrame las tuberías', 'find pipes']].find((x) => has(x[0]));
    return c ? [L(c[1], c[2]), c[3]] : null;
  }
  /* the buttons help at the start; after the first request they would only take room from the conversation */
  let asked = false;
  function fillSug() { sug.innerHTML = asked ? '' : suggestions().map(chip).join(''); sug.hidden = asked; }

  /* ---- reading dates and numbers in what people type ---- */
  function parseDay(t) {
    const sc = A.S.sched; if (!sc) return null;
    let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return sc.cal.dayOf(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`) + 1;
    m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) { const a = +m[1], b = +m[2]; const [mo, d] = es() || a > 12 ? [b, a] : [a, b]; return sc.cal.dayOf(`${m[3]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`) + 1; }
    m = t.match(/(?:(\d{1,2})\s*(?:de\s+)?)?\b([a-z]{3,10})\b\s*(?:de\s+|del\s+)?(\d{4})/);
    if (m && MONTHS[m[2]] != null) { const d = new Date(+m[3], MONTHS[m[2]], m[1] ? +m[1] : 1); return sc.cal.dayOf(A.iso(d)) + 1; }
    m = t.match(/\b(?:day|dia)\s*(\d+)/); if (m) return +m[1];
    m = t.match(/\b(?:week|semana)\s*(\d+)/); if (m) return Math.round(+m[1] * A.S.settings.daysPerWeek);
    m = t.match(/\b(?:month|mes)\s*(\d+)/); if (m) return Math.round(+m[1] * A.S.settings.daysPerWeek * 4.33);
    m = t.match(/(\d{1,3})\s*%/); if (m) return Math.round(sc.T * Math.min(100, +m[1]) / 100);
    if (/\b(half|halfway|middle|mitad|medio)\b/.test(t)) return Math.round(sc.T / 2);
    if (/\b(end|finish|final|fin|terminad[oa])\b/.test(t)) return sc.T;
    if (/\b(start|beginning|inicio|comienzo)\b/.test(t)) return 1;
    if (/\b(today|hoy)\b/.test(t)) return sc.cal.dayOf(A.iso(new Date())) + 1;
    return null;
  }
  function dateOf(t) {
    let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = t.match(/(?:(\d{1,2})\s*(?:de\s+)?)?\b([a-z]{3,10})\b\s*(?:de\s+|del\s+)?(\d{4})/); if (m && MONTHS[m[2]] != null) return A.iso(new Date(+m[3], MONTHS[m[2]], m[1] ? +m[1] : 1));
    if (/\b(today|hoy)\b/.test(t)) return A.iso(new Date());
    return null;
  }
  const catIn = (t) => { const out = []; CATS.forEach(([re, c]) => { if (re.test(t) && !out.includes(c)) out.push(c); }); return out; };
  const has = (t, re) => re.test(t);
  const needModel = () => { say(L('Open a model first: your own <b>.rvt</b> or <b>.ifc</b>, or the sample.', 'Primero abre un modelo: tu <b>.rvt</b> o <b>.ifc</b>, o el de ejemplo.'), [[L('Try the sample model', 'Probar el modelo de ejemplo'), 'open the sample'], [L('Open my model', 'Abrir mi modelo'), 'open my model']]); return true; };

  /* ---- the routines, tried in order; each returns true when it handled the request ---- */
  const R = [];
  let named = null;   // the name of the next routine, for the ones the AI model calls with their own words
  const add = (test, run) => { R.push({ test, run, name: named }); named = null; };
  const EXPORT = /\b(export|exporta\w*|download|descarga\w*|baja\w*|save|guarda\w*|print|imprim\w*|report|reporte|informe|generate|genera\w*)\b/;
  const FORMAT = /\b(excel|xlsx|spreadsheet|hoja de calculo|pdf|word|docx?|png|picture|image|imagen|foto|captura|screenshot)\b/;

  add((t) => /^(help|ayuda|hi|hello|hola|buenas|menu|options|opciones)$|what can you do|que (puedes|sabes) hacer|como funciona|comandos|instrucciones/.test(t), () => {
    say((effective() === 'own' ? L(`I am New BIM 5D's assistant, and <b>${escH(nameOf('own'))}</b>, your own model, reads what you type. Tell me in your own words what you want and I do it. Some things you can ask:`,
        `Soy el asistente de New BIM 5D, y <b>${escH(nameOf('own'))}</b>, tu propio modelo, lee lo que escribes. Dime con tus palabras qué quieres y lo hago. Algunas cosas que puedes pedir:`)
      : L(`I am <b>${nameOf(effective())}</b>, New BIM 5D's own AI model, trained only for this app. I run in your browser, free, and nothing you type leaves it. Tell me in your own words what you want and I do it. Some things you can ask:`,
        `Soy <b>${nameOf(effective())}</b>, el modelo de IA propio de New BIM 5D, entrenado solo para esta app. Corro en tu navegador, gratis, y nada de lo que escribes sale de él. Dime con tus palabras qué quieres y lo hago. Algunas cosas que puedes pedir:`)) +
      '<ul>' + L('<li><b>Open</b> the sample or my model · add the structure model</li><li><b>How much</b> does it cost? · <b>how long</b> does it take? · most expensive items</li><li><b>Export</b> the budget / schedule / control / quantities to Excel or PDF · full report in Word</li><li><b>Play</b> the 4D · show the model on <b>March 2027</b> · day 40 · 50%</li><li>Critical path · cut-off on 2027-05-01 · example progress · SPI and CPI</li><li>Show me the <b>doors</b> · how many columns · plan of level 2 · top view · x-ray · colour by cost</li><li>Prices in Colombia / US · metric or imperial units · start on 2027-02-01</li><li>Template · upload my prices · tour · switch to Spanish</li><li>Save my project · suggestions · custom work</li>',
        '<li><b>Abrir</b> el ejemplo o mi modelo · agregar el modelo de estructura</li><li>¿<b>Cuánto cuesta</b>? · ¿<b>cuánto dura</b>? · ítems más costosos</li><li><b>Exportar</b> presupuesto / programación / control / cantidades a Excel o PDF · informe completo en Word</li><li><b>Reproducir</b> el 4D · ver el modelo en <b>marzo 2027</b> · día 40 · 50%</li><li>Ruta crítica · corte al 2027-05-01 · avance de ejemplo · SPI y CPI</li><li>Muéstrame las <b>puertas</b> · cuántas columnas · planta del nivel 2 · vista superior · rayos X · colorear por costo</li><li>Precios de Colombia / EE. UU. · unidades métricas o imperiales · iniciar el 2027-02-01</li><li>Plantilla · subir mis precios · recorrido · cambiar a inglés</li><li>Guardar mi proyecto · sugerencias · trabajo a la medida</li>') + '</ul>');
    return true;
  });
  add((t) => has(t, /\b(suggest\w*|sugerencias?|sugiero|feedback|contact\w*|contacto|escribirles|escribirte|custom|tailored|consultor\w*|hire|contratar|cotizar un servicio)\b/) || /a la medida|made to measure|hecho a medida|save (my|the) project|guardar (mi|el) proyecto|guarda (mi|el) proyecto|share (my|the) project|compartir (mi|el) proyecto/.test(t), () => {
    A.contact();
    say(L('Your prices, progress and RFIs are already <b>saved in this browser</b>. For anything more, like keeping a whole project online, or for a <b>service made to measure for your project</b>, write to <b>zeromouseclicks@agentmail.to</b> from your own email. The address is in the panel at the bottom right.',
      'Tus precios, avances y RFIs ya se <b>guardan en este navegador</b>. Para algo más, como guardar un proyecto completo en línea, o para un <b>servicio hecho a la medida de tu proyecto</b>, escribe a <b>zeromouseclicks@agentmail.to</b> desde tu propio correo. La dirección está en el panel de abajo a la derecha.'));
    return true;
  });
  add((t) => has(t, /\b(spanish|espanol|castellano)\b/), () => { A.setLang('es'); say('Listo: la app está en español. Escribe <b>inglés</b> para volver.'); return true; });
  add((t) => has(t, /\b(english|ingles)\b/), () => { A.setLang('en'); say('Done: the app is in English. Type <b>Spanish</b> to switch back.'); return true; });
  add((t) => has(t, /\b(tour|recorrido|guided|guiad[oa]|tutorial)\b/), () => { A.tour(); say(L('Starting the guided tour.', 'Empieza el recorrido guiado.')); return true; });
  add((t) => has(t, /\b(template|plantilla|formato de precios)\b/), () => { A.doExport('base', 'xlsx'); say(L('The Excel template is in your downloads. Fill in your prices and durations, then ask me to <b>upload my prices</b>.', 'La plantilla de Excel quedó en tus descargas. Llena tus precios y duraciones y luego pídeme <b>subir mis precios</b>.')); return true; });
  add((t) => has(t, /\b(upload|sube|subir|cargar|carga|load|importa\w*)\b/) && has(t, /\b(prices?|precios?|base|costs?|costos?|excel|xlsx|durations?|duraciones|rendimientos?)\b/), () => { A.pickBase(); say(L('Choose your Excel price base (the template, filled in).', 'Elige tu base de precios en Excel (la plantilla, llena).')); return true; });
  add((t) => has(t, /\b(add|agrega\w*|anad\w*|suma\w*|federa\w*|join|une|unir)\b/) && has(t, /\b(models?|modelos?|structure|estructura|mep|plumbing|hidraulic\w*|rvt|ifc|disciplin\w*)\b/), () => { if (!A.S.loaded) return needModel(); A.addModel(); say(L('Choose the other model (structure, MEP…). It joins the same budget and schedule.', 'Elige el otro modelo (estructura, instalaciones…). Se une al mismo presupuesto y programación.')); return true; });
  add((t) => has(t, /\b(sample|example model|demo|ceiba|snowdon|muestra|probar|try)\b/) || /modelo de ejemplo|ejemplo$/.test(t) && !/avance|progreso|progress/.test(t), () => { A.openSample(); say(L('Opening the sample: the Ceiba Building, six IFC models in one project.', 'Abriendo el ejemplo: el Edificio Ceiba, seis modelos IFC en un solo proyecto.')); return true; });
  add((t) => has(t, /\b(open|abr\w*|abre|load|cargar|carga|subir|sube|upload)\b/) && (has(t, /\b(models?|modelos?|rvt|ifc|files?|archivos?|mine|mio)\b/) || /^(open|abrir|abre)$/.test(t)), () => { A.openFile(); say(L('Choose your <b>.rvt</b> or <b>.ifc</b>. It is read in this browser, nothing is uploaded.', 'Elige tu <b>.rvt</b> o <b>.ifc</b>. Se lee en este navegador, no se sube nada.')); return true; });

  /* exports */
  add((t) => has(t, EXPORT) || (has(t, FORMAT) && !/\b(colou?r|color)\b/.test(t)), (t) => {
    let rep = null;
    if (/\b(full|complete|completo|todo|everything|all|general)\b/.test(t)) rep = 'full';
    else if (/\b(budget|presupuesto|costs?|costos?|5d|apu|unit prices?|precios unitarios)\b/.test(t)) rep = 'budget';
    else if (/\b(schedule|programacion|cronograma|gantt|4d|activities|actividades)\b/.test(t)) rep = 'sched';
    else if (/\b(control|earned|valor ganado|evm|spi|cpi|avance|progress)\b/.test(t)) rep = 'control';
    else if (/\b(quantit\w*|cantidades|takeoff|metrados?|medicion\w*)\b/.test(t)) rep = 'qty';
    else if (/\b(price base|base de precios|template|plantilla)\b/.test(t)) rep = 'base';
    else if (/\b(picture|image|imagen|foto|captura|screenshot|png|3d)\b/.test(t)) rep = 'pic';
    let f = /\bpdf\b/.test(t) ? 'pdf' : /\b(word|docx?)\b/.test(t) ? 'doc' : 'xlsx';
    if (!rep && (f === 'pdf' || f === 'doc' || /\b(report|informe|reporte)\b/.test(t))) rep = 'full';
    if (!rep) { A.ribbon('export'); say(L('Which report? They are all in the <b>Export reports</b> tab too.', '¿Qué informe? También están todos en la pestaña <b>Export reports</b> (Exportar informes).'), [[L('Full report (Excel)', 'Informe completo (Excel)'), 'export full excel'], [L('Budget (Excel)', 'Presupuesto (Excel)'), 'export budget excel'], [L('Schedule (Excel)', 'Programación (Excel)'), 'export schedule excel'], [L('Full report (PDF)', 'Informe completo (PDF)'), 'export full pdf']]); return true; }
    if (rep !== 'base' && !A.S.loaded) return needModel();
    const r = A.REPORTS[rep];
    if (rep === 'pic') f = 'png';
    if (f === 'doc' && rep !== 'full') f = 'pdf';
    if (f === 'pdf' && !r.doc && !r.png && !r.tpl) { f = 'xlsx'; }
    A.doExport(rep, f);
    const nm = TT(r.name), fm = { xlsx: 'Excel', pdf: 'PDF', doc: 'Word', png: L('picture', 'imagen') }[f];
    say(f === 'pdf' ? L(`<b>${nm}</b>: the print window is open. Choose <b>Save as PDF</b>.`, `<b>${nm}</b>: se abrió la ventana de impresión. Elige <b>Guardar como PDF</b>.`)
      : L(`<b>${nm}</b> saved as ${fm} in your downloads.`, `<b>${nm}</b> guardado como ${fm} en tus descargas.`),
    [[L('All the reports', 'Todos los informes'), 'export'], ...(f !== 'pdf' && r.doc ? [[L('Same as PDF', 'El mismo en PDF'), 'export ' + rep + ' pdf']] : [])]);
    return true;
  });

  /* questions answered with numbers */
  add((t) => /how much|cuanto (cuesta|vale|sale|cuestan)|costo total|valor total|total cost|budget total|precio total|presupuesto total|what does it cost|cost per|costo por|por m2|per (sf|m2|square)/.test(t), () => {
    if (!A.S.loaded) return needModel();
    const b = A.S.budget; A.view('budget'); A.budgetTab('budget');
    say(L(`Total budget <b>${A.money(b.total)}</b>: direct cost ${A.money(b.direct)} plus general conditions, ${escH(TT(A.R().ohpLabel))} and contingency.`, `Presupuesto total <b>${A.money(b.total)}</b>: costo directo ${A.money(b.direct)} más gastos generales, ${escH(TT(A.R().ohpLabel).toLowerCase())} e imprevistos.`) +
      (b.gfa ? L(` That is <b>${A.moneyP(b.total / (b.gfa * A.areaF()))} per ${A.areaL()}</b> on ${A.fint(b.gfa * A.areaF())} ${A.areaL()} of floor.`, ` Son <b>${A.moneyP(b.total / (b.gfa * A.areaF()))} por ${A.areaL()}</b> sobre ${A.fint(b.gfa * A.areaF())} ${A.areaL()} de piso.`) : '') +
      ' ' + (A.S.base.user ? L('Priced with your base.', 'Con tus precios.') : L('Sample prices, not a quote.', 'Precios de muestra, no es una cotización.')),
    [[L('Most expensive items', 'Ítems más costosos'), 'most expensive'], [L('Budget to Excel', 'Presupuesto a Excel'), 'export budget excel']]);
    return true;
  });
  add((t) => /how long|cuanto (dura|tarda|demora|tiempo)|duracion|duration|when (does it|will it)? ?(finish|end)|cuando (termina|acaba|se termina)|fecha (de )?(fin|terminacion|entrega)|finish date/.test(t), () => {
    if (!A.S.loaded) return needModel();
    const sc = A.S.sched; A.view('gantt');
    say(L(`<b>${sc.T} working days</b>, from ${A.fd(sc.start)} to <b>${A.fd(sc.finish)}</b> (${sc.acts.length} activities, ${sc.acts.filter((a) => a.crit).length} on the critical path).`, `<b>${sc.T} días hábiles</b>, del ${A.fd(sc.start)} al <b>${A.fd(sc.finish)}</b> (${sc.acts.length} actividades, ${sc.acts.filter((a) => a.crit).length} en la ruta crítica).`),
      [[L('Critical path', 'Ruta crítica'), 'critical path'], [L('Play the 4D', 'Reproducir el 4D'), 'play 4d'], [L('4D video', 'Video 4D'), 'video 4d'], [L('Schedule to Excel', 'Programación a Excel'), 'export schedule excel']]);
    return true;
  });
  add((t) => /expensive|costos[oa]s|car[oa]s|mayor(es)? costo|biggest|largest|top items|mas cuesta|cuestan mas|principales items/.test(t), () => {
    if (!A.S.loaded) return needModel();
    const b = A.S.budget, top = b.items.filter((i) => !i.skip).sort((x, y) => y.total - x.total).slice(0, 5); A.view('budget'); A.budgetTab('budget');
    say(L('The five most expensive items:', 'Los cinco ítems más costosos:') + '<ol>' + top.map((i) => `<li><a href="#" data-see="${escH(i.key)}">${escH(i.name)}</a> <b>${A.moneyC(i.total)}</b> <span class="dim">${(i.total / b.direct * 100).toFixed(1)}%</span></li>`).join('') + '</ol>');
    return true;
  });
  add((t) => /\b(spi|cpi|earned value|valor ganado|evm|how is the (site|project|work) going|como va( la obra| el proyecto)?|avance real|atrasad[oa]|behind)\b/.test(t), () => {
    if (!A.S.loaded) return needModel();
    const v = A.evm(); A.view('control');
    const late = v.spi != null && v.spi < 0.95, over = v.cpi != null && v.cpi < 0.95;
    say(L(`At the cut-off ${A.fd(A.S.cutoff)}: planned ${A.pct(v.pctPlan)}, done ${A.pct(v.pctReal)}. <b>SPI ${A.ratio(v.spi)}</b> ${late ? '(behind schedule)' : '(on schedule)'} · <b>CPI ${A.ratio(v.cpi)}</b> ${over ? '(over budget)' : '(within budget)'}.`,
      `Al corte ${A.fd(A.S.cutoff)}: programado ${A.pct(v.pctPlan)}, ejecutado ${A.pct(v.pctReal)}. <b>SPI ${A.ratio(v.spi)}</b> ${late ? '(atrasado)' : '(al día)'} · <b>CPI ${A.ratio(v.cpi)}</b> ${over ? '(sobrecosto)' : '(dentro del presupuesto)'}.`) +
      (A.S.progSample ? L(' This is <b>example progress</b>.', ' Es <b>avance de ejemplo</b>.') : Object.keys(A.S.prog).length ? '' : L(' No progress typed yet.', ' Aún no hay avance registrado.')),
    [[L('Example progress', 'Avance de ejemplo'), 'example progress'], [L('Dashboard', 'Tablero'), 'dashboard'], [L('Control to Excel', 'Control a Excel'), 'export control excel']]);
    return true;
  });
  add((t) => /(example|sample|ejemplo) (progress|de avance|de progreso)|(avance|progreso) de ejemplo/.test(t), () => { if (!A.S.loaded) return needModel(); A.view('control'); A.sampleProgress(); say(L('Example progress filled in and marked as an example. Type your own over it.', 'Avance de ejemplo cargado y marcado como ejemplo. Escribe el tuyo encima.'), [['SPI / CPI', 'spi cpi']]); return true; });
  named = 'cutoff';
  add((t) => /\b(cut-?off|corte)\b/.test(t) && dateOf(t), (t) => { if (!A.S.loaded) return needModel(); const d = dateOf(t); A.setCutoff(d); A.view('control'); say(L(`Cut-off set to <b>${A.fd(d)}</b>.`, `Corte en <b>${A.fd(d)}</b>.`), [['SPI / CPI', 'spi cpi']]); return true; });
  named = 'start_date';
  add((t) => /\b(start|starts|empiez\w*|empez\w*|inici\w*|arranc\w*|comienz\w*)\b/.test(t) && dateOf(t), (t) => { if (!A.S.loaded) return needModel(); const d = dateOf(t); A.setStart(d); A.view('gantt'); say(L(`The work now starts on <b>${A.fd(d)}</b> and finishes on <b>${A.fd(A.S.sched.finish)}</b>.`, `La obra ahora empieza el <b>${A.fd(d)}</b> y termina el <b>${A.fd(A.S.sched.finish)}</b>.`)); return true; });

  /* 4D */
  add((t) => /\b(videos?|clip|mp4|grab\w*|record\w*|film\w*)\b/.test(t), () => {
    if (!A.S.loaded) return needModel();
    A.video4d();
    say(L('Recording the 4D video: the building rises with the schedule while the camera turns around it. It is saved when it ends (about 20 s); ask me again to stop.',
          'Grabando el video 4D: el edificio sube con la programación mientras la cámara gira. Se guarda al terminar (unos 20 s); pídemelo otra vez para detenerlo.'));
    return true;
  });
  add((t) => /critical|critic[oa]/.test(t), (t) => { if (!A.S.loaded) return needModel(); A.setCrit(!/\b(all|todas|off|quita\w*|hide)\b/.test(t)); const n = A.S.sched.acts.filter((a) => a.crit).length; say(L(`Showing the <b>${n} critical activities</b>: any delay in them delays the finish.`, `Se muestran las <b>${n} actividades críticas</b>: cualquier retraso en ellas retrasa el final.`), [[L('All activities', 'Todas las actividades'), 'critical off']]); return true; });
  add((t) => /\b(play|reproduc\w*|simula\w*|anima\w*|pause|pausa)\b|watch it|ver como se construye|construir el edificio|build it/.test(t), () => { if (!A.S.loaded) return needModel(); A.play(); say(L('Playing the construction sequence. Ask me again to pause.', 'Reproduciendo la secuencia constructiva. Pídemelo otra vez para pausar.')); return true; });
  named = 'go_day';
  add((t) => parseDay(t) != null && /\b(day|dia|week|semana|month|mes|date|fecha|on|at|in|en|al|el|go|ir|show|muestra\w*|ver|built|construido|4d|model|modelo)\b|%|\d{4}/.test(t) && !/\b(level|nivel|piso|floor|planta|plan)\b/.test(t), (t) => {
    if (!A.S.loaded) return needModel();
    const d = Math.max(0, Math.min(A.S.sched.T, parseDay(t))); A.set4dDay(d); if (A.current() !== 'gantt') A.view('model');
    const sc = A.S.sched, done = sc.acts.filter((a) => a.ef <= d).length, on = sc.acts.filter((a) => a.es < d && a.ef > d);
    say(L(`Day <b>${d}</b> of ${sc.T}, ${A.fd(A.dayDate(d))}: ${done} activities finished` + (on.length ? `, in progress: ${on.slice(0, 3).map((a) => escH(a.name)).join(' · ')}${on.length > 3 ? '…' : ''}` : '') + '.',
      `Día <b>${d}</b> de ${sc.T}, ${A.fd(A.dayDate(d))}: ${done} actividades terminadas` + (on.length ? `, en curso: ${on.slice(0, 3).map((a) => escH(TT(a.name))).join(' · ')}${on.length > 3 ? '…' : ''}` : '') + '.'));
    return true;
  });

  /* finding things in the model */
  named = 'how_many';
  add((t) => /how many|cuant[oa]s/.test(t) && catIn(t).length, (t) => {
    if (!A.S.loaded) return needModel();
    const cs = catIn(t), ids = A.S.els.filter((e) => cs.includes(A.catName(e))).map((e) => e.id);
    A.isolate(ids);
    say(cs.map((c) => { const n = A.S.els.filter((e) => A.catName(e) === c).length; return `<b>${A.fint(n)}</b> ${escH(TT(c).toLowerCase())}`; }).join(' · ') + (ids.length ? L(', shown in 3D.', ', resaltados en 3D.') : ''), [[L('Show everything', 'Mostrar todo'), 'show all']]);
    return true;
  });
  add((t) => /\b(show all|show everything|everything|reset|clear|limpia\w*|mostrar todo|muestra todo|ver todo|todo el modelo|quita(r)? (el )?filtro)\b/.test(t), () => { if (!A.S.loaded) return needModel(); A.showAll(); say(L('Showing the whole model.', 'Se ve todo el modelo.')); return true; });
  named = 'plan_level';
  add((t) => /\b(plan|planta|level|nivel|piso|floor|storey)\b/.test(t) && A.S.loaded && A.findLevel(t), (t) => { const l = A.findLevel(t); A.plan(l); say(L(`Plan of <b>${escH(l)}</b>, cut 1.2 m above the floor.`, `Planta de <b>${escH(l)}</b>, cortada a 1,2 m sobre el piso.`), [[L('Back to 3D', 'Volver al 3D'), 'show all']]); return true; });
  add((t) => /\b(x-?ray|rayos x|transparen\w*)\b/.test(t), (t) => { if (!A.S.loaded) return needModel(); const on = A.xray(/\b(off|quita\w*|sin|no)\b/.test(t) ? false : null); say(on ? L('X-ray on.', 'Rayos X activados.') : L('X-ray off.', 'Rayos X desactivados.')); return true; });
  add((t) => /\b(colou?r|colorea\w*|pinta\w*)\b/.test(t), (t) => {
    if (!A.S.loaded) return needModel();
    const m = /\b(cost|costo|precio caro|heat)\b/.test(t) ? 'cost' : /\b(chapter|capitulo|trade|oficio)\b/.test(t) ? 'chapter' : /\b(priced|precio|sin precio|not priced)\b/.test(t) ? 'priced' : 'model';
    A.colorBy(m); say({ cost: L('Coloured by cost per element: the warmer, the more it costs.', 'Coloreado por costo de cada elemento: más cálido, más costoso.'), chapter: L('Coloured by budget chapter.', 'Coloreado por capítulo del presupuesto.'), priced: L('Green is priced, grey is not.', 'Verde tiene precio, gris no.'), model: L('Back to the model colours.', 'De vuelta a los colores del modelo.') }[m]);
    return true;
  });
  add((t) => /\b(top|plan view|vista (superior|en planta|de arriba)|arriba|from above|desde arriba)\b/.test(t), () => { if (!A.S.loaded) return needModel(); A.cam('top'); say(L('Top view.', 'Vista superior.')); return true; });
  add((t) => /\b(front|frente|frontal|fachada|elevation|alzado)\b/.test(t), () => { if (!A.S.loaded) return needModel(); A.cam('front'); say(L('Front view.', 'Vista frontal.')); return true; });
  add((t) => /\b(fit|zoom|encuadr\w*|centra\w*|iso|isometric\w*|perspectiva)\b/.test(t), (t) => { if (!A.S.loaded) return needModel(); A.cam(/fit|zoom|encuadr|centra/.test(t) ? 'fit' : 'iso'); say(L('Done.', 'Listo.')); return true; });
  add((t) => /\b(prices? in|precios? de|region|pais)\b.*\b(colombia|bogota|cop|pesos)\b|^(colombia|pesos|cop)$|\b(colombia|pesos colombianos)\b/.test(t), () => { A.region('CO'); say(L('Now priced with the <b>Colombia</b> sample (Bogotá 2026, COP).', 'Ahora con los precios de muestra de <b>Colombia</b> (Bogotá 2026, COP).')); return true; });
  add((t) => /\b(united states|estados unidos|usa|usd|dollars|dolares|eeuu|ee uu)\b/.test(t), () => { A.region('US'); say(L('Now priced with the <b>United States</b> sample (2026, USD).', 'Ahora con los precios de muestra de <b>Estados Unidos</b> (2026, USD).')); return true; });
  add((t) => /\b(imperial|feet|pies|sf|square feet|pies cuadrados|us units)\b/.test(t), () => { A.units('imperial'); say(L('Units: US (LF, SF, CY, lb).', 'Unidades: EE. UU. (LF, SF, CY, lb).')); return true; });
  add((t) => /\b(metric|metrico|metros|meters|m2)\b/.test(t), () => { A.units('metric'); say(L('Units: metric (m, m², m³, kg).', 'Unidades: métricas (m, m², m³, kg).')); return true; });

  /* going to a view */
  const GO = [
    [/\b(not priced|sin precio|unpriced|faltan precios|sin valor)\b/, () => { A.view('budget'); A.budgetTab('review'); const n = A.S.budget ? A.S.budget.items.filter((i) => i.skip || !i.price).length : 0; return L(`Not priced: <b>${n}</b> types.`, `Sin precio: <b>${n}</b> tipos.`); }],
    [/\b(apu|unit price analysis|analisis de precios?( unitarios)?|precios unitarios|unit prices)\b/, () => { A.view('budget'); A.budgetTab('apu'); return L('Unit price analysis: materials, labour and equipment of each price.', 'Análisis de precios unitarios: materiales, mano de obra y equipo de cada precio.'); }],
    [/\b(dashboard|tablero|curva s|s-?curve|indicadores)\b/, () => { A.view('dash'); return L("Owner's dashboard.", 'Tablero del propietario.'); }],
    [/\b(price base|base de precios|precios|prices|rendimientos|durations)\b/, () => { A.view('base'); return L('The price and duration base the model uses.', 'La base de precios y duraciones que usa el modelo.'); }],
    [/\b(quantit\w*|cantidades|takeoff|metrados?)\b/, () => { A.view('qty'); return L('Quantities measured on the model.', 'Cantidades medidas en el modelo.'); }],
    [/\b(control|avance|progress)\b/, () => { A.view('control'); return L('Cost control at the cut-off date.', 'Control de costos a la fecha de corte.'); }],
    [/\b(budget|presupuesto|5d|costs?|costos?)\b/, () => { A.view('budget'); A.budgetTab('budget'); return L('The 5D budget.', 'El presupuesto 5D.'); }],
    [/\b(schedule|programacion|cronograma|gantt|4d|plazo)\b/, () => { A.view('gantt'); return L('The 4D schedule, under the model.', 'La programación 4D, bajo el modelo.'); }],
    [/\b(rfis?|consultas?|preguntas tecnicas)\b/, () => { A.view('rfi'); return L('RFIs: select an element in 3D and raise one.', 'RFIs: selecciona un elemento en 3D y crea una.'); }],
    [/\b(3d|model|modelo|viewer|visor)\b/, () => { A.view('model'); return L('The 3D model.', 'El modelo 3D.'); }],
    [/\b(help|ayuda|faq|preguntas)\b/, () => { A.view('help'); return L('Help: questions, method and the tour.', 'Ayuda: preguntas, método y recorrido.'); }],
  ];
  add((t) => GO.some(([re]) => re.test(t)), (t) => { const g = GO.find(([re]) => re.test(t)); if (!A.S.loaded && !/help|ayuda|faq|preguntas/.test(t)) return needModel(); say(g[1]()); return true; });

  /* last: a category or a type name the person typed, shown in 3D */
  named = 'find';
  add((t) => A.S.loaded && (catIn(t).length || /\b(find|search|busca\w*|show me|muestra\w*|ensena\w*|where|donde|select|selecciona\w*|ver)\b\s+\S/.test(t)), (t) => {
    let cs = catIn(t), ids;
    if (cs.length) ids = A.S.els.filter((e) => cs.includes(A.catName(e))).map((e) => e.id);
    else { const w = t.replace(/\b(find|search|busca\w*|show me|muestra\w*|ensena\w*|where|donde|are|is|esta\w*|the|los|las|el|la|me|select|selecciona\w*|ver)\b/g, ' ').trim(); ids = w.length > 1 ? A.S.els.filter((e) => norm((e.type || '') + ' ' + (e.name || '') + ' ' + (e.material || '')).includes(enMat(w))).map((e) => e.id) : []; cs = [w]; }
    if (!ids.length) { say(L(`Nothing in the model matches “${escH(cs.join(', '))}”.`, `Nada en el modelo coincide con “${escH(cs.join(', '))}”.`)); return true; }
    A.isolate(ids); say(L(`<b>${A.fint(ids.length)}</b> elements shown in 3D. Click one for its cost and dates.`, `<b>${A.fint(ids.length)}</b> elementos resaltados en 3D. Haz clic en uno para ver su costo y fechas.`), [[L('Show everything', 'Mostrar todo'), 'show all']]);
    return true;
  });

  /* ---- the app's own AI model: what each of its answers does ---- */
  // actions that need nothing from the words: the model's answer becomes the routine's own command
  const CANON = { help: 'help', contact: 'contact', lang_es: 'spanish', lang_en: 'english', tour: 'tour', template: 'template', upload_prices: 'upload my prices',
    add_model: 'add model', open_sample: 'open the sample', open_file: 'open my model', export_full: 'export full', export_budget: 'export budget',
    export_sched: 'export schedule', export_control: 'export control', export_qty: 'export quantities', export_pic: 'export picture', export_menu: 'export',
    cost_total: 'how much', duration: 'how long', most_expensive: 'most expensive', evm_status: 'spi cpi', sample_progress: 'example progress',
    critical_on: 'critical', critical_off: 'critical off', play: 'play', show_all: 'show all', xray_on: 'x-ray', xray_off: 'x-ray off',
    color_cost: 'colour cost', color_chapter: 'colour chapter', color_priced: 'colour priced', color_model: 'colour model', cam_top: 'top view',
    cam_front: 'front view', cam_fit: 'fit', cam_iso: 'iso', region_co: 'colombia', region_us: 'usd', units_imperial: 'imperial', units_metric: 'metric',
    view_unpriced: 'not priced', view_apu: 'apu', view_dash: 'dashboard', view_base: 'price base', view_qty: 'quantities', view_control: 'control',
    view_budget: 'budget', view_gantt: 'schedule', view_rfi: 'rfi', view_model: '3d', view_help: 'faq' };
  const FMTW = { xlsx: ' excel', pdf: ' pdf', doc: ' word', png: ' png', none: '' };
  const LABEL = { help: ['What can you do?', '¿Qué puedes hacer?'], contact: ['Suggestions or custom work', 'Sugerencias o trabajo a la medida'], lang_es: ['Spanish', 'Español'],
    lang_en: ['English', 'Inglés'], tour: ['Guided tour', 'Recorrido guiado'], template: ['Price template', 'Plantilla de precios'], upload_prices: ['Upload my prices', 'Subir mis precios'],
    add_model: ['Add another model', 'Agregar otro modelo'], open_sample: ['Try the sample model', 'Probar el modelo de ejemplo'], open_file: ['Open my model', 'Abrir mi modelo'],
    export_full: ['Full report', 'Informe completo'], export_budget: ['Export the budget', 'Exportar el presupuesto'], export_sched: ['Export the schedule', 'Exportar la programación'],
    export_control: ['Export the control', 'Exportar el control'], export_qty: ['Export the quantities', 'Exportar las cantidades'], export_pic: ['Picture of the 3D', 'Imagen del 3D'],
    export_menu: ['All the reports', 'Todos los informes'], cost_total: ['How much does it cost?', '¿Cuánto cuesta?'], duration: ['How long does it take?', '¿Cuánto dura la obra?'],
    most_expensive: ['Most expensive items', 'Ítems más costosos'], evm_status: ['SPI and CPI', 'SPI y CPI'], sample_progress: ['Example progress', 'Avance de ejemplo'],
    cutoff: ['Set the cut-off date', 'Fecha de corte'], start_date: ['Set the start date', 'Fecha de inicio'], critical_on: ['Critical path', 'Ruta crítica'], critical_off: ['All activities', 'Todas las actividades'],
    play: ['Play the 4D', 'Reproducir el 4D'], go_day: ['Model on a date', 'Modelo en una fecha'], how_many: ['Count elements', 'Contar elementos'], find: ['Find in the model', 'Buscar en el modelo'],
    show_all: ['Show everything', 'Mostrar todo'], plan_level: ['Plan of a level', 'Planta de un nivel'], xray_on: ['X-ray', 'Rayos X'], xray_off: ['X-ray off', 'Quitar rayos X'],
    color_cost: ['Colour by cost', 'Colorear por costo'], color_chapter: ['Colour by chapter', 'Colorear por capítulo'], color_priced: ['Colour priced / not priced', 'Colorear con y sin precio'],
    color_model: ['Model colours', 'Colores del modelo'], cam_top: ['Top view', 'Vista superior'], cam_front: ['Front view', 'Vista frontal'], cam_fit: ['Zoom to fit', 'Encuadrar'], cam_iso: ['Isometric view', 'Vista isométrica'],
    region_co: ['Colombia prices', 'Precios de Colombia'], region_us: ['US prices', 'Precios de EE. UU.'], units_imperial: ['US units', 'Unidades de EE. UU.'], units_metric: ['Metric units', 'Unidades métricas'],
    view_unpriced: ['Not priced', 'Sin precio'], view_apu: ['Unit price analysis', 'Análisis de precios unitarios'], view_dash: ['Dashboard', 'Tablero'], view_base: ['Price base', 'Base de precios'],
    view_qty: ['Quantities', 'Cantidades'], view_control: ['Cost control', 'Control de costos'], view_budget: ['Budget', 'Presupuesto'], view_gantt: ['Schedule', 'Programación'],
    view_rfi: ['RFIs', 'RFIs'], view_model: ['3D model', 'Modelo 3D'], view_help: ['Help', 'Ayuda'] };
  const SURE = 0.6, MAYBE = 0.15;
  const named_ = (n) => R.find((r) => r.name === n);
  const levelChips = () => (A.S.levels || []).slice(0, 8).map((l) => [L('Plan of ', 'Planta de ') + l.name, 'plan ' + l.name]);
  const rules = (t) => { for (const r of R) if (r.test(t)) { if (r.run(t)) return true; } return false; };

  /* does what the model understood; false if it cannot (the key-word rules then get their turn) */
  function act(pr, t) {
    const it = pr.intent;
    if (CANON[it] != null) { const c = CANON[it] + (it.startsWith('export_') ? FMTW[pr.pf > 0.6 ? pr.fmt : 'none'] : ''); return rules(c); }
    const r = named_(it);
    if (it === 'cutoff' || it === 'start_date') {
      if (dateOf(t)) return r.run(t);
      say(it === 'cutoff' ? L('Which cut-off date? For example <b>cut-off 2027-05-01</b>.', '¿Qué fecha de corte? Por ejemplo <b>corte al 2027-05-01</b>.') : L('Which start date? For example <b>start on 2027-02-01</b>.', '¿Qué fecha de inicio? Por ejemplo <b>iniciar el 2027-02-01</b>.'));
      return true;
    }
    if (!A.S.loaded) return needModel();
    if (it === 'go_day') {
      if (parseDay(t) != null) return r.run(t);
      say(L('Which moment? For example <b>day 40</b>, <b>week 12</b>, <b>March 2027</b> or <b>50%</b>.', '¿Qué momento? Por ejemplo <b>día 40</b>, <b>semana 12</b>, <b>marzo 2027</b> o <b>50%</b>.'), [[L('Halfway', 'La mitad'), 'go to 50%'], [L('The end', 'El final'), 'go to the end']]);
      return true;
    }
    if (it === 'plan_level') {
      if (A.findLevel(t)) return r.run(t);
      say(L('Which level?', '¿Qué nivel?'), levelChips()); return true;
    }
    if (it === 'how_many' && catIn(t).length) return r.run(t);
    if (it === 'how_many' || it === 'find') return named_('find').run(t);
    return false;
  }

  /* ---- the optional bigger model (gemma.js): function calls with their details, several per request ---- */
  const GCMD = {
    tell: { k: 'what', v: { cost: 'how much', duration: 'how long', most_expensive: 'most expensive', progress: 'spi cpi' } },
    view: { k: 'name', v: { model: '3d', budget: 'budget', unit_prices: 'apu', not_priced: 'not priced', schedule: 'schedule', control: 'control', dashboard: 'dashboard', price_base: 'price base', quantities: 'quantities', rfi: 'rfi', help: 'faq' } },
    display: { k: 'option', v: { critical_path: 'critical', all_activities: 'critical off', play: 'play', video_4d: 'video 4d', xray_on: 'x-ray', xray_off: 'x-ray off', color_cost: 'colour cost', color_chapter: 'colour chapter', color_priced: 'colour priced', color_model: 'colour model', top: 'top view', front: 'front view', fit: 'fit', iso: 'iso', show_all: 'show all' } },
    settings: { k: 'set', v: { prices_colombia: 'colombia', prices_usa: 'usd', units_imperial: 'imperial', units_metric: 'metric', spanish: 'spanish', english: 'english' } },
    app: { k: 'do', v: { open_sample: 'open the sample', open_file: 'open my model', add_model: 'add model', upload_prices: 'upload my prices', price_template: 'template', example_progress: 'example progress', tour: 'tour', help: 'help', contact: 'contact' } },
  };
  const GREP = { full: 'full', budget: 'budget', schedule: 'schedule', control: 'control', quantities: 'quantities', picture: 'picture', list: '' };
  const GFMT = { excel: ' excel', pdf: ' pdf', word: ' word', png: ' png', default: '' };
  function gcall(c) {
    const a = c.args || {};
    if (GCMD[c.name]) { const cmd = GCMD[c.name].v[a[GCMD[c.name].k]]; return cmd ? rules(cmd) : false; }
    if (c.name === 'export') { if (!(a.report in GREP)) return false; return rules(('export ' + GREP[a.report] + (GFMT[a.format] || '')).trim()); }
    const one = (intent, words) => act({ intent }, norm(words));
    if (c.name === 'find' && a.what) return one(a.count === true ? 'how_many' : 'find', (a.count === true ? 'how many ' : 'find ') + a.what);
    if (c.name === 'plan' && a.level) return one('plan_level', 'plan ' + a.level);
    if (c.name === 'go_to' && a.when) return one('go_day', 'go to ' + a.when);
    if (c.name === 'query') return gquery(a);
    if (c.name === 'what_if') return gwhatif(a);
    if (c.name === 'set_value') return gset(a);
    if (c.name === 'set_date' && a.date) return one(a.which === 'start' ? 'start_date' : 'cutoff', (a.which === 'start' ? 'start ' : 'cut-off ') + a.date);
    return false;
  }
  /* questions answered from the open model's own data: the AI model only picks what to measure, the app does the sums */
  function levelOf(x) {
    const w = norm(String(x)).replace(/^(the |el |la )?(level|nivel|piso|floor|storey|planta)\s*/, '').trim(), Ls = A.S.levels.map((l) => [l.name, norm(l.name)]);
    if (!w) return null;
    const roof = /^(roof|cubierta|azotea|techo|terraza)$/.test(w);
    const hit = Ls.find(([, n]) => n === w) || Ls.find(([, n]) => n === 'l' + w || n === 'level ' + w || n === 'nivel ' + w || n === 'piso ' + w)
      || (roof && (Ls.find(([, n]) => /roof|cubierta|azotea/.test(n)) || Ls.filter(([, n]) => /^r\d*$/.test(n)).pop()))
      || Ls.find(([, n]) => n.split(/[\s\-_]+/).includes(w));
    return hit ? hit[0] : A.findLevel('level ' + w);
  }
  function pickEls(a) {
    let els = A.S.els, lv = null, what = a.what ? norm(String(a.what)) : '';
    if (what && !/^(all|everything|todo|todos|elements?|elementos?|model|modelo)$/.test(what)) {
      const cs = catIn(what);
      els = cs.length ? els.filter((e) => cs.includes(A.catName(e))) : els.filter((e) => norm((e.type || '') + ' ' + (e.name || '') + ' ' + (e.material || '')).includes(enMat(what)));
    }
    if (a.level) { lv = levelOf(a.level); if (!lv) return { els: [], lv: null, badLevel: a.level }; els = els.filter((e) => e.level === lv); }
    return { els, lv };
  }
  function gquery(a) {
    if (!A.S.loaded) return needModel();
    const { els, lv, badLevel } = pickEls(a);
    const what = a.what && !/^(all|everything|todo|todos|elements?|elementos?|model|modelo)$/.test(norm(String(a.what))) ? escH(String(a.what)) : L('elements', 'elementos'), where = lv ? L(' on ', ' en ') + '<b>' + escH(lv) + '</b>' : '';
    if (badLevel) { say(L(`There is no level “${escH(badLevel)}” in this model.`, `No hay un nivel “${escH(badLevel)}” en este modelo.`)); return true; }
    if (!els.length) { say(L(`Nothing in the model matches “${what}”${where}.`, `Nada en el modelo coincide con “${what}”${where}.`)); return true; }
    A.isolate(els.map((e) => e.id));
    const m = a.measure || 'count', n = A.fint(els.length), back = [[L('Show everything', 'Mostrar todo'), 'show all']];
    if (m === 'cost') {
      const c = els.reduce((t, e) => t + (isFinite(e.cost) ? e.cost : 0), 0), tot = A.S.budget ? A.S.budget.direct : 0;
      say(L(`${n} ${what}${where} cost <b>${A.money(c)}</b>` + (tot ? ` (${Math.round(c / tot * 100)}% of the direct cost)` : '') + '. Shown in 3D.',
        `${n} ${what}${where} cuestan <b>${A.money(c)}</b>` + (tot ? ` (${Math.round(c / tot * 100)} % del costo directo)` : '') + '. Resaltados en 3D.'), back);
      return true;
    }
    // «cubos», m³, volumen: the volume measured on the model, whatever unit the line is priced in
    if ((m === 'quantity' || m === 'count') && /\b(cubos?|m3|metros? cubicos?|volumen(es)?|volumes?|cubic|cy|yardas? cubicas?)\b/.test(asked_t)) {
      const v = els.reduce((s, e) => s + ((e.q && isFinite(e.q.vol)) ? e.q.vol : 0), 0);
      say(L(`${n} ${what}${where}: <b>${A.qtyL(v, 'm3')}</b> measured on the model.`, `${n} ${what}${where}: <b>${A.qtyL(v, 'm3')}</b> medidos en el modelo.`), back);
      return true;
    }
    if (m === 'quantity') {
      const by = new Map(); els.forEach((e) => { const it = A.S.itemBy && A.S.itemBy.get(e.key); if (!it || it.skip || !isFinite(e.qty)) return; by.set(it.unit, (by.get(it.unit) || 0) + e.qty); });
      const q = [...by].map(([u, v]) => '<b>' + A.qtyL(v, u) + '</b>').join(' · ');
      say(q ? L(`${n} ${what}${where}: ${q}.`, `${n} ${what}${where}: ${q}.`) : L(`${n} ${what}${where}; they have no priced quantity.`, `${n} ${what}${where}; no tienen cantidad con precio.`), back);
      return true;
    }
    if (m === 'dates' || m === 'duration') {
      const sc = A.S.sched, acts = new Set(); els.forEach((e) => { const x = sc && sc.elAct.get(e.id); if (x && x.a) acts.add(x.a); });
      if (!acts.size) { say(L(`${n} ${what}${where}; they are not in the schedule.`, `${n} ${what}${where}; no están en la programación.`), back); return true; }
      const L0 = [...acts], es = Math.min(...L0.map((x) => x.es)), ef = Math.max(...L0.map((x) => x.ef)), crit = L0.some((x) => x.crit);
      say(L(`${n} ${what}${where} are built from <b>${A.fd(A.dayDate(es))}</b> to <b>${A.fd(A.dayDate(ef))}</b>, ${ef - es} working days in ${L0.length} ${L0.length > 1 ? 'activities' : 'activity'}` + (crit ? ', on the critical path.' : '.'),
        `${n} ${what}${where} se construyen del <b>${A.fd(A.dayDate(es))}</b> al <b>${A.fd(A.dayDate(ef))}</b>, ${ef - es} días hábiles en ${L0.length} ${L0.length > 1 ? 'actividades' : 'actividad'}` + (crit ? ', en la ruta crítica.' : '.')), back);
      return true;
    }
    say(L(`<b>${n}</b> ${what}${where}, shown in 3D.`, `<b>${n}</b> ${what}${where}, resaltados en 3D.`), back);
    return true;
  }
  /* "what if the slabs take 5 days more?": changes that activity's duration (shown in yellow, undo with one click) */
  function gwhatif(a) {
    if (!A.S.loaded) return needModel();
    const sc = A.S.sched, w = norm(String(a.activity || '')), d = Math.round(Number(a.days));
    if (!w || !isFinite(d) || !d) return false;
    const act = findAct(w);
    if (!act) { say(L(`I could not find an activity like “${escH(a.activity)}” in the schedule.`, `No encontré una actividad como “${escH(a.activity)}” en la programación.`)); return true; }
    return changeDur(act, act.dur + d);
  }
  function findAct(w) {
    const sc = A.S.sched;
    const words = w.split(/\s+/).filter((x) => x.length > 2), nums = w.match(/\b\d+\b/g) || [];
    const score = (x) => { const n = norm(x.name + ' ' + (TT(x.name) || '')), tk = n.split(/[^a-z0-9]+/); return words.filter((k) => n.includes(k.replace(/e?s$/, ''))).length + nums.reduce((t, d) => t + (tk.includes('l' + d) ? 2 : tk.includes(d) ? 0.5 : 0), 0); };
    let act = null, best = 0; sc.acts.forEach((x) => { if (x.virtual) return; const s = score(x); if (s > best || (s === best && s && x.crit && !act.crit)) { best = s; act = x; } });
    const cs = catIn(w);
    if (cs.length && best < words.length) {   // "the slabs": the activity that builds most of them
      const n = new Map(); A.S.els.forEach((e) => { const x = cs.includes(A.catName(e)) && sc.elAct.get(e.id); if (x && x.a) n.set(x.a, (n.get(x.a) || 0) + 1); });
      const top = [...n].sort((p, q) => q[1] - p[1] || (q[0].crit - p[0].crit))[0]; if (top) act = top[0];
    }
    return act;
  }
  function changeDur(act, nd) {
    const sc = A.S.sched; nd = Math.max(1, Math.round(nd));
    const before = sc.T, f0 = A.fd(sc.finish), k = act.key, was = act.dur, name = escH(TT(act.name)), prev = A.S.durs ? A.S.durs[k] : undefined;
    A.setDur(k, nd);
    const after = A.S.sched.T, f1 = A.fd(A.S.sched.finish), diff = after - before;
    say(L(`<b>${name}</b>: ${was} → ${nd} working days. The project now ends <b>${f1}</b> (was ${f0}): ` + (diff ? `<b>${diff > 0 ? '+' : ''}${diff}</b> working days.` : 'no change, the activity had float.'),
      `<b>${name}</b>: ${was} → ${nd} días hábiles. El proyecto ahora termina el <b>${f1}</b> (antes ${f0}): ` + (diff ? `<b>${diff > 0 ? '+' : ''}${diff}</b> días hábiles.` : 'sin cambio, la actividad tenía holgura.')),
      [[L('Undo', 'Deshacer'), 'undo that change']]); undo.push([k, prev]);
    return true;
  }
  /* "concrete at 520 a cubic yard", "beams quantity 40", "excavation takes 15 days", "all prices up 10%" */
  function findItems(w) {
    const its = (A.S.budget ? A.S.budget.items : []).filter((i) => !i.skip);
    if (/^\d+(\.\d+)+$/.test(w)) return its.filter((i) => i.wbs === w);
    if (!w || /^(all|everything|todo|todos|budget|presupuesto|all prices|todos los precios)$/.test(w)) return its;
    const cs = catIn(w), words = w.split(/\s+/).filter((x) => x.length > 2).map((k) => k.replace(/e?s$/, ''));
    const sc = (i) => { const n = norm(i.name + ' ' + (TT(i.name) || '') + ' ' + (i.type || '') + ' ' + (i.wbs || '')); return words.filter((k) => n.includes(k)).length; };
    let best = 0, out = []; its.forEach((i) => { const v = sc(i); if (v > best) { best = v; out = [i]; } else if (v && v === best) out.push(i); });
    if (best < words.length && cs.length) { const byCat = its.filter((i) => i.els && i.els.some((e) => cs.includes(A.catName(e)))); if (byCat.length) out = byCat; }
    return out;
  }
  function gset(a) {
    if (!A.S.loaded) return needModel();
    const f = String(a.field || '').toLowerCase(), mode = String(a.mode || 'set').toLowerCase(), v = Number(String(a.value).replace(/[^0-9.\-]/g, '')), w = norm(String(a.item || ''));
    if (!isFinite(v)) return false;
    const nv = (cur) => mode === 'percent' ? cur * (1 + v / 100) : mode === 'add' ? cur + v : v;
    if (f === 'duration') {
      const act = findAct(w); if (!act) { say(L(`I could not find an activity like “${escH(a.item)}” in the schedule.`, `No encontré una actividad como “${escH(a.item)}” en la programación.`)); return true; }
      return changeDur(act, nv(act.dur));
    }
    if (f !== 'price' && f !== 'quantity') return false;
    const wb = String(a.item || '').trim().replace(/-/g, '.'), its = findItems(/^\d+(\.\d+)+$/.test(wb) ? wb : w);
    if (!its.length) { say(L(`No budget line matches “${escH(a.item || '')}”.`, `Ninguna línea del presupuesto coincide con “${escH(a.item || '')}”.`)); return true; }
    if (mode === 'set' && its.length > 1 && (f === 'quantity' || its.length > 6)) {
      say(L(`“${escH(a.item)}” matches ${its.length} budget lines. Which one?`, `“${escH(a.item)}” coincide con ${its.length} líneas del presupuesto. ¿Cuál?`), its.slice(0, 6).map((i) => [i.wbs + ' ' + TT(i.name).slice(0, 40), (f === 'price' ? 'price ' : 'quantity ') + i.wbs.replace(/\./g, '-') + ' ' + v]));
      return true;
    }
    const before = A.S.budget.total, rows = [];
    const fld = f === 'price' ? 'price' : 'qty';
    its.forEach((i) => { const cur = f === 'price' ? A.itemP(i) : A.itemQ(i), to = nv(cur); if (to >= 0) rows.push([i, cur, to]); });
    undo.push(['items', fld, rows.map(([i, cur]) => [i.key, (fld === 'price' ? i.src === 'model' : i.qtyOwn) ? cur : null])]);
    A.setItems(fld, rows.map(([i, , to]) => [i.key, to]));
    const after = A.S.budget.total, d = after - before, fmt = (i, x) => f === 'price' ? A.money(x) + ' / ' + A.unitL(i.unit) : A.fint(Math.round(x * 10) / 10) + ' ' + A.unitL(i.unit);
    const list = rows.slice(0, 3).map(([i, cur, to]) => `${escH(i.wbs)} ${escH(TT(i.name))}: ${fmt(i, cur)} → <b>${fmt(i, to)}</b>`).join('<br>') + (rows.length > 3 ? L(`<br>…and ${rows.length - 3} more lines.`, `<br>…y ${rows.length - 3} líneas más.`) : '');
    say(list + '<br>' + L(`Budget now <b>${A.money(after)}</b> (${d >= 0 ? '+' : ''}${A.money(d)}). Shown in yellow in the budget.`, `Presupuesto ahora <b>${A.money(after)}</b> (${d >= 0 ? '+' : ''}${A.money(d)}). Se ve en amarillo en el presupuesto.`),
      [[L('Undo', 'Deshacer'), 'undo that change'], [L('See the budget', 'Ver el presupuesto'), 'budget']]);
    return true;
  }
  const undo = [];
  // the same questions without the bigger model, for the usual wordings
  const DR = [], drun = (t) => { for (const [ok, run] of DR) if (ok(t)) return run(t); return false; };
  const lvIn = (t) => { const m = t.match(/\b(?:on|in|at|en|del?)\s+(?:the\s+|el\s+)?(?:level|nivel|piso|floor)\s+([a-z0-9\-_]+)/); return m ? m[1] : null; };
  DR.push([(t) => A.S.loaded && catIn(t).length && /\b(cost|costs|cuestan?|costo|cuanta plata|valen?|valor)\b/.test(t), (t) => gquery({ measure: 'cost', what: TT(catIn(t)[0]).toLowerCase(), level: lvIn(t) })]);
  DR.push([(t) => A.S.loaded && catIn(t).length && /\b(when|cuando|dates?|fechas?|how long|demora\w*)\b/.test(t), (t) => gquery({ measure: 'dates', what: TT(catIn(t)[0]).toLowerCase(), level: lvIn(t) })]);
  DR.push([(t) => A.S.loaded && /\b(what if|que pasa si|y si|si)\b.*\b(\d+)\s*(more )?(days?|dias?)\b/.test(t), (t) => {
    const n = +t.match(/(\d+)\s*(?:more )?(?:days?|dias?)/)[1], early = /\b(earlier|antes|less|menos|fewer)\b/.test(t);
    const act = t.replace(/\b(what if|que pasa si|y si|si|takes?|tarda|se demora|se atrasa|is delayed|delayed|demora|\d+|more|mas|days?|dias?|earlier|antes|longer|when do we finish|cuando terminamos)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return gwhatif({ activity: act, days: early ? -n : n });
  }]);
  add((t) => /^(price|quantity) \d+(-\d+)+ -?\d+$/.test(t), (t) => { const [f, w, v] = t.split(' '); return gset({ field: f, item: w, value: v }); });
  add((t) => undo.length && /^(undo|deshacer)( (that|this|the|ese|este|el))? (change|cambio)$|^(undo|deshacer)$/.test(t), () => { const u = undo.pop(); if (u[0] === 'items') A.setItems(u[1], u[2]); else A.setDur(u[0], u[1] == null ? null : u[1]); say(L('Change undone.', 'Cambio deshecho.')); return true; });
  /* ---- which model reads what is typed: Plumb Mini (built in), Plumb (downloaded once) or the user's own model ---- */
  const MINI = 'Plumb Mini 1.0', BIG = 'Plumb 1.1';   // after retraining: 1.1; a bigger model or new abilities: 2.0
  const MK = '5d:ai';
  let mode = (() => { try { return localStorage.getItem(MK) || (gemma.wanted() ? 'plumb' : 'mini'); } catch (e) { return 'mini'; } })();
  let menuOpen = false, setupOpen = false, pct = 0;
  const gbox = $('agemma'), mbox = $('amodel');
  const effective = () => (mode === 'own' && own.get() ? 'own' : mode === 'plumb' && gemma.status() === 'ready' ? 'plumb' : 'mini');
  const nameOf = (m) => (m === 'own' ? own.name(own.get()) : m === 'plumb' ? BIG : MINI);
  function setMode(m) {
    mode = m; try { localStorage.setItem(MK, m); } catch (e) { /* private mode */ }
    if (m !== 'plumb') gemma.forget();
    menuOpen = false; setupOpen = false; modelUI();
  }
  function modelUI() {
    if (gbox) {   // only when Plumb had to stop
      const st = gemma.status(), r = gemma.reason();
      gbox.hidden = !(mode === 'plumb' && st === 'failed');
      gbox.innerHTML = r === 'slow' ? L(`${BIG} was too slow on this computer and was switched off; ${MINI} answers.`, `${BIG} era demasiado lento en este computador y se apagó; responde ${MINI}.`)
        : r === 'gpu' ? L(`${BIG} was too heavy for this graphics card and was switched off; the 3D view was rebuilt.`, `${BIG} era demasiado pesado para esta tarjeta gráfica y se apagó; el visor 3D se rehízo.`)
        : L(`${BIG} could not start in this browser; ${MINI} answers.`, `${BIG} no pudo arrancar en este navegador; responde ${MINI}.`);
    }
    if (!mbox) return;
    const eff = effective(), loading = mode === 'plumb' && gemma.status() === 'loading';
    const where = eff === 'own' ? (own.PROVIDERS[own.get().provider].local ? L('on this computer', 'en este computador') : own.PROVIDERS[own.get().provider].label)
      : L('in your browser', 'en tu navegador');
    let h = `<button type="button" class="apill" id="apill" title="${L('Change the AI model', 'Cambiar el modelo de IA')}" aria-expanded="${menuOpen}"><i class="dot${loading ? ' busy' : ''}"></i><b>${escH(loading ? BIG : nameOf(eff))}</b> · ${loading ? L('downloading ', 'descargando ') + pct + '%' : escH(where)} ▾</button>`;
    if (menuOpen) {
      const c = own.get(), gpuOk = gemma.available();
      const item = (m, title, sub, dis) => `<button type="button" class="aopt${eff === m || (m === 'plumb' && loading) ? ' on' : ''}" data-m="${m}"${dis ? ' disabled' : ''}><b>${title}</b><span>${sub}</span></button>`;
      h += '<div class="amenu">' +
        item('mini', MINI, L('Built in and instant. Short requests, in English or Spanish.', 'Incluido e instantáneo. Pedidos cortos, en inglés o español.')) +
        item('plumb', BIG, gpuOk ? L('Freer requests, two things at once. About 340 MB, downloaded once.', 'Pedidos más libres, dos cosas a la vez. Unos 340 MB, se bajan una vez.')
          : gemma.gpuState() === 'checking' ? L('Checking this computer’s graphics card…', 'Revisando la tarjeta gráfica de este computador…')
          : gemma.gpuState() === 'none' ? L('This browser cannot run it. Open the app in an up-to-date Chrome or Edge.', 'Este navegador no puede correrlo. Abre la app en Chrome o Edge actualizado.')
          : gemma.gpuState() === 'blocked' ? L(`Chrome and Edge do not allow it yet on this computer’s Qualcomm graphics card. There is nothing to change here; ${MINI} keeps working.`, `Chrome y Edge todavía no lo permiten en la tarjeta gráfica Qualcomm de este computador. No hay nada que cambiar aquí; ${MINI} sigue funcionando.`)
          : L('The browser is not using the graphics card. In its settings, under System, turn on graphics acceleration and restart it. If it is already on, update the graphics driver.', 'El navegador no está usando la tarjeta gráfica. En su configuración, en Sistema, activa la aceleración gráfica y reinícialo. Si ya está activa, actualiza el controlador de gráficos.'), !gpuOk) +
        item('own', L('My own model', 'Mi propio modelo'), c ? escH(c.model) + ' · ' + own.PROVIDERS[c.provider].label : L('Claude, OpenAI, OpenRouter, or Ollama / LM Studio on this computer.', 'Claude, OpenAI, OpenRouter, u Ollama / LM Studio en este computador.')) +
        (c && !setupOpen ? `<button type="button" class="alink" id="aownset">${L('Change my model', 'Cambiar mi modelo')}</button>` : '') +
        (setupOpen ? ownForm(c) : '') + '</div>';
    }
    mbox.innerHTML = h;
    $('apill').onclick = (e) => { e.stopPropagation(); menuOpen = !menuOpen; setupOpen = false; modelUI(); if (menuOpen && !gemma.available()) checkCard(); };
    mbox.querySelectorAll('.aopt').forEach((b) => { b.onclick = (e) => {
      e.stopPropagation(); const m = b.dataset.m;
      if (m === 'plumb') { setMode('plumb'); startGemma(); } else if (m === 'own' && !own.get()) { setupOpen = true; modelUI(); } else setMode(m);
    }; });
    const set = $('aownset'); if (set) set.onclick = (e) => { e.stopPropagation(); setupOpen = true; modelUI(); };
    const f = $('aownf'); if (f) wireOwnForm(f);
  }
  function ownForm(c) {
    const pv = (c && c.provider) || 'anthropic', P = own.PROVIDERS[pv];
    const opts = Object.entries(own.PROVIDERS).map(([k, v]) => `<option value="${k}"${k === pv ? ' selected' : ''}>${v.label}${v.local ? L(' (this computer)', ' (este computador)') : ''}</option>`).join('');
    return `<form class="aown" id="aownf" autocomplete="off">
      <label>${L('Provider', 'Proveedor')}<select name="provider">${opts}</select></label>
      <label>${L('Model', 'Modelo')}<input name="model" required value="${escH((c && c.provider === pv && c.model) || P.model)}" placeholder="${L('model name, as your provider writes it', 'nombre del modelo, como lo escribe tu proveedor')}"></label>
      <label class="k"${P.key ? '' : ' hidden'}>${L('API key', 'Clave de API')}<input name="key" type="password" value="${escH((c && c.provider === pv && c.key) || '')}"></label>
      <label>${L('Address', 'Dirección')}<input name="url" value="${escH((c && c.provider === pv && c.url) || P.url)}"></label>
      <p class="dim">${L('Saved only in this browser. What you type in the assistant goes to this provider, and it charges you as usual. Your 3D model never leaves this computer.',
        'Se guarda solo en este navegador. Lo que escribes en el asistente va a este proveedor, que te cobra como siempre. El modelo 3D nunca sale de este computador.')}
      <span class="lnote"${P.local ? '' : ' hidden'}>${L('Ollama: start it with <code>OLLAMA_ORIGINS=https://zeromouseclicks.com</code>. LM Studio: turn on CORS in its server settings. Use a model that can call tools.',
        'Ollama: arráncalo con <code>OLLAMA_ORIGINS=https://zeromouseclicks.com</code>. LM Studio: activa CORS en la configuración del servidor. Usa un modelo que sepa llamar herramientas (tools).')}</span></p>
      <div class="arow"><button type="submit" class="zs-btn">${L('Save and use', 'Guardar y usar')}</button>${c ? `<button type="button" class="alink" id="aownx">${L('Forget it', 'Olvidarlo')}</button>` : ''}</div>
    </form>`;
  }
  function wireOwnForm(f) {
    f.onclick = (e) => e.stopPropagation();
    f.provider.onchange = () => {   // a new provider: its own defaults
      const P = own.PROVIDERS[f.provider.value];
      f.model.value = P.model; f.url.value = P.url; f.key.value = '';
      f.querySelector('.k').hidden = !P.key; f.querySelector('.lnote').hidden = !P.local;
    };
    f.onsubmit = (e) => {
      e.preventDefault();
      const P = own.PROVIDERS[f.provider.value];
      own.save({ provider: f.provider.value, model: f.model.value.trim(), key: P.key ? f.key.value.trim() : '', url: f.url.value.trim() || P.url });
      setMode('own');
      say(L(`Now <b>${escH(own.name(own.get()))}</b> reads what you type. Ask me anything about the model.`, `Ahora <b>${escH(own.name(own.get()))}</b> lee lo que escribes. Pídeme lo que quieras sobre el modelo.`));
    };
    const x = $('aownx'); if (x) x.onclick = (e) => { e.stopPropagation(); own.forget(); setMode('mini'); };
  }
  document.addEventListener('click', (e) => { if (menuOpen && mbox && !mbox.contains(e.target)) { menuOpen = false; setupOpen = false; modelUI(); } });
  function startGemma() {
    pct = 0;
    const p = gemma.load((f) => { pct = Math.round(f * 100); modelUI(); });
    modelUI(); p.then(modelUI);
  }
  gemma.onChange(modelUI);
  let armed = false;
  function checkCard() {
    gemma.check().then((ok) => {
      if (ok && !armed && mode === 'plumb' && gemma.wanted() && gemma.status() === 'off') { armed = true; q.addEventListener('focus', () => { if (mode === 'plumb' && gemma.status() === 'off') startGemma(); }, { once: true }); }
      if (!setupOpen) modelUI();   // an open form keeps what is being typed
    });
  }
  checkCard();
  modelUI();

  let why = '';   // shown when hovering an answer: what the model understood
  async function ask(text, viaChip) {
    const raw = String(text || '').trim(); if (!raw) return;
    asked = true;
    const t = norm(raw); asked_t = t;
    said = SPANISH.test(raw.toLowerCase()) || SPANISH.test(t) ? 'es' : ENGLISH.test(t) ? 'en' : null;
    say(escH(raw), null, 'me');
    const wait = document.createElement('div'); wait.className = 'amsg bot wait'; wait.innerHTML = '<i></i><i></i><i></i>';
    log.appendChild(wait); log.scrollTop = log.scrollHeight;
    try {
      // buttons carry the routines' own commands; typed words go to the model first
      const eff = viaChip ? 'mini' : effective();
      if (eff !== 'mini') {
        let g = null;
        const tag = nameOf(eff);
        if (eff === 'own') {
          try { g = await own.ask(own.get(), raw, await gemma.getTools()); } catch (e) {
            say(L(`${escH(tag)} did not answer (${escH(e.message || e)}). ${MINI} answers instead.`, `${escH(tag)} no respondió (${escH(e.message || e)}). Responde ${MINI} en su lugar.`));
          }
        } else { g = await gemma.ask(forModel(raw)); if (gemma.status() === 'failed') modelUI(); }
        if (g && g.calls.length) {
          why = tag + ': ' + g.calls.map((c) => c.name).join(' + ');
          let n = 0; for (const c of g.calls) if (gcall(priceFix(c, raw))) n++;
          if (n) return done();
        }
        if (g && !g.calls.length && g.text) {
          if (eff === 'own') { why = tag; say(escH(g.text), suggestions().slice(0, 4)); return done(); }
          const p2 = await brain.predict(raw);
          if (!(p2 && p2.intent !== 'none' && p2.p >= SURE)) { why = tag; say(escH(g.text), suggestions().slice(0, 4)); return done(); }
        }
      }
      if (!viaChip && drun(t)) { why = 'data question'; return done(); }
      const pr = viaChip ? null : await brain.predict(raw);
      if (pr && pr.pl > 0.8) said = pr.lang;
      why = pr ? `${MINI}: ${pr.intent} ${Math.round(pr.p * 100)}%` : '';
      if (pr && pr.p >= SURE && pr.intent !== 'none' && act(pr, t)) return done();
      why = pr ? why + ' · rules' : '';
      if (rules(t)) return done();
      if (pr && pr.intent === 'none' && pr.p >= SURE) {
        say(L('That is outside what I know. I am ' + MINI + ', this app\'s own small AI model: I understand what you want to do <b>in New BIM 5D</b>, like these:', 'Eso está fuera de lo que sé. Soy ' + MINI + ', el modelo de IA propio de esta app, pequeño: entiendo lo que quieres hacer <b>en New BIM 5D</b>, como esto:'), suggestions().slice(0, 6));
        return done();
      }
      const maybe = pr ? pr.top.filter(([i, p]) => p >= MAYBE && i !== 'none' && LABEL[i] && CANON[i] != null) : [];
      if (maybe.length) { say(L('Did you mean one of these?', '¿Quisiste decir alguna de estas?'), maybe.map(([i]) => [LABEL[i][es() ? 1 : 0], CANON[i]])); return done(); }
    } catch (err) { console.error(err); say(L('That did not work: ', 'Eso no funcionó: ') + escH(err.message || err)); return; } finally { wait.remove(); }
    say(L('I did not understand that. Try one of these, or type <b>help</b>:', 'No entendí eso. Prueba una de estas, o escribe <b>ayuda</b>:'), suggestions().slice(0, 6));
    done();
  }
  // words the bigger model reads badly: weeks become working days, "por ciento" becomes %
  const NUMW = { a: 1, an: 1, one: 1, un: 1, una: 1, two: 2, dos: 2, three: 3, tres: 3, four: 4, cuatro: 4 };
  function forModel(s) {
    return s.replace(/\b(\d+|an?|one|two|three|four|una?|dos|tres|cuatro)\s+(semanas?|weeks?)\b/gi,
      (m, n, w) => { const k = (/^\d+$/.test(n) ? +n : NUMW[n.toLowerCase()]) * 5; return /^s/i.test(w) ? k + ' días' : k + ' days'; })
      .replace(/\s*(por ?ciento|percent)\b/gi, ' %');
  }
  // "súbele un 10 % a los precios" sometimes comes back as a schedule what-if: it is a price change
  function priceFix(c, s) {
    if (c.name !== 'what_if' || !/\b(precios?|prices?)\b/i.test(s)) return c;
    const a = c.args || {}, all = /\b(tod[oa]s|all|every)\b/i.test(s) || a.activity === 'all';
    return { name: 'set_value', args: { field: 'price', item: all ? 'all' : a.activity, mode: /%|por ?ciento|percent/i.test(s) ? 'percent' : 'add', value: a.days } };
  }
  function done() { said = null; asked_t = ''; why = ''; fillSug(); modelUI(); }
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = q.value; q.value = ''; ask(v); });
  document.addEventListener('click', (e) => { const c = e.target.closest('[data-ask]'); if (c) { e.preventDefault(); ask(c.dataset.ask, true); } });
  q.addEventListener('focus', () => brain.load(), { once: true });

  function hello() {
    log.innerHTML = ''; said = null; asked = false;
    say(L('Hi. Tell me what you want in your own words, for example <b>put the budget in a spreadsheet</b> or <b>where are the doors?</b>, and I do it for you.',
      'Hola. Dime con tus palabras qué quieres, por ejemplo <b>pásame el presupuesto en Excel</b> o <b>¿dónde están las puertas?</b>, y lo hago por ti.'));
    fillSug();
  }
  hello();
  /* an outside agent (WebMCP) calls one function: shown in the chat, done like the models' calls, answered with what the chat said */
  function agentCall(c) {
    asked = true;
    say(`<span class="dim">${L('Agent', 'Agente')} ·</span> ${escH(c.name)} <span class="dim">${escH(JSON.stringify(c.args || {}))}</span>`, null, 'me');
    const n0 = log.children.length;
    let ok = false;
    try { ok = gcall(c); } catch (e) { say(L('That did not work: ', 'Eso no funcionó: ') + escH(e.message || e)); }
    const text = [...log.children].slice(n0).map((d) => { const x = d.cloneNode(true); x.querySelectorAll('.achips').forEach((c) => c.remove()); return x.textContent.trim(); }).filter(Boolean).join('\n');
    fillSug(); modelUI();
    return { ok: !!ok, text: text || (ok ? 'Done.' : 'Nothing done: check the arguments against the tool description.') };
  }
  return { ask, refresh: fillSug, hello, gcall, agentCall };
}
