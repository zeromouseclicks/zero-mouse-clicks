/* New BIM 5D assistant: type what you want, or pick an action, and it is done for you.
   It is NOT AI: a fixed list of routines, each found by keyword rules in English and Spanish.
   Nothing is sent anywhere. initAssistant(api) receives the app's own functions. */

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
const MONTHS = { jan: 0, january: 0, ene: 0, enero: 0, feb: 1, february: 1, febrero: 1, mar: 2, march: 2, marzo: 2, apr: 3, april: 3, abr: 3, abril: 3, may: 4, mayo: 4, jun: 5, june: 5, junio: 5,
  jul: 6, july: 6, julio: 6, aug: 7, august: 7, ago: 7, agosto: 7, sep: 8, sept: 8, september: 8, septiembre: 8, setiembre: 8, oct: 9, october: 9, octubre: 9, nov: 10, november: 10, noviembre: 10, dec: 11, december: 11, dic: 11, diciembre: 11 };

export function initAssistant(A) {
  const $ = (id) => document.getElementById(id);
  let said = null;   // the language of the request being answered
  const es = () => (said || A.lang()) === 'es';
  const SPANISH = /[áéíóúñ¿¡]|\b(que|cuanto|cuantos|cuantas|muestra\w*|ensena\w*|el|la|los|las|del|de|para|por|presupuesto|programacion|exporta\w*|descarga\w*|ver|todo|planta|nivel|hay|abre|abrir|cambia\w*|colorea\w*|ruta|ayuda|hola|precios|cantidades|tablero|avance|corte|piso)\b/;
  const ENGLISH = /\b(the|how|show|export|what|me|open|find|plan|level|play|go|to|of|prices|budget|schedule|help|hello|hi|doors|walls|all)\b/;
  const L = (en, sp) => (es() ? sp : en);
  const TT = (x) => (es() && window.I18N ? window.I18N.es(x) : x);
  const log = $('alog'), sug = $('asug'), form = $('aform'), q = $('aq');

  function say(html, chips, who) {
    const d = document.createElement('div'); d.className = 'amsg ' + (who || 'bot');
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
  function fillSug() { sug.innerHTML = suggestions().map(chip).join(''); }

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
  const add = (test, run) => R.push({ test, run });
  const EXPORT = /\b(export|exporta\w*|download|descarga\w*|baja\w*|save|guarda\w*|print|imprim\w*|report|reporte|informe|generate|genera\w*)\b/;
  const FORMAT = /\b(excel|xlsx|spreadsheet|hoja de calculo|pdf|word|docx?|png|picture|image|imagen|foto|captura|screenshot)\b/;

  add((t) => /^(help|ayuda|hi|hello|hola|buenas|menu|options|opciones)$|what can you do|que (puedes|sabes) hacer|como funciona|comandos|instrucciones/.test(t), () => {
    say(L('I am a set of <b>routines, not AI</b>: I look for key words in what you type and run the matching action. Some things you can ask:',
      'Soy un conjunto de <b>rutinas, no IA</b>: busco palabras clave en lo que escribes y ejecuto la acción que corresponde. Algunas cosas que puedes pedir:') +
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
  add((t) => has(t, /\b(sample|example model|demo|snowdon|muestra|probar|try)\b/) || /modelo de ejemplo|ejemplo$/.test(t) && !/avance|progreso|progress/.test(t), () => { A.openSample(); say(L('Opening the sample model (Snowdon Towers, structure). It takes about half a minute.', 'Abriendo el modelo de ejemplo (Snowdon Towers, estructura). Tarda cerca de medio minuto.')); return true; });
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
      [[L('Critical path', 'Ruta crítica'), 'critical path'], [L('Play the 4D', 'Reproducir el 4D'), 'play 4d'], [L('Schedule to Excel', 'Programación a Excel'), 'export schedule excel']]);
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
  add((t) => /\b(cut-?off|corte)\b/.test(t) && dateOf(t), (t) => { if (!A.S.loaded) return needModel(); const d = dateOf(t); A.setCutoff(d); A.view('control'); say(L(`Cut-off set to <b>${A.fd(d)}</b>.`, `Corte en <b>${A.fd(d)}</b>.`), [['SPI / CPI', 'spi cpi']]); return true; });
  add((t) => /\b(start|starts|empiez\w*|empez\w*|inici\w*|arranc\w*|comienz\w*)\b/.test(t) && dateOf(t), (t) => { if (!A.S.loaded) return needModel(); const d = dateOf(t); A.setStart(d); A.view('gantt'); say(L(`The work now starts on <b>${A.fd(d)}</b> and finishes on <b>${A.fd(A.S.sched.finish)}</b>.`, `La obra ahora empieza el <b>${A.fd(d)}</b> y termina el <b>${A.fd(A.S.sched.finish)}</b>.`)); return true; });

  /* 4D */
  add((t) => /critical|critic[oa]/.test(t), (t) => { if (!A.S.loaded) return needModel(); A.setCrit(!/\b(all|todas|off|quita\w*|hide)\b/.test(t)); const n = A.S.sched.acts.filter((a) => a.crit).length; say(L(`Showing the <b>${n} critical activities</b>: any delay in them delays the finish.`, `Se muestran las <b>${n} actividades críticas</b>: cualquier retraso en ellas retrasa el final.`), [[L('All activities', 'Todas las actividades'), 'critical off']]); return true; });
  add((t) => /\b(play|reproduc\w*|simula\w*|anima\w*|pause|pausa)\b|watch it|ver como se construye|construir el edificio|build it/.test(t), () => { if (!A.S.loaded) return needModel(); A.play(); say(L('Playing the construction sequence. Ask me again to pause.', 'Reproduciendo la secuencia constructiva. Pídemelo otra vez para pausar.')); return true; });
  add((t) => parseDay(t) != null && /\b(day|dia|week|semana|month|mes|date|fecha|on|at|in|en|al|el|go|ir|show|muestra\w*|ver|built|construido|4d|model|modelo)\b|%|\d{4}/.test(t) && !/\b(level|nivel|piso|floor|planta|plan)\b/.test(t), (t) => {
    if (!A.S.loaded) return needModel();
    const d = Math.max(0, Math.min(A.S.sched.T, parseDay(t))); A.set4dDay(d); if (A.current() !== 'gantt') A.view('model');
    const sc = A.S.sched, done = sc.acts.filter((a) => a.ef <= d).length, on = sc.acts.filter((a) => a.es < d && a.ef > d);
    say(L(`Day <b>${d}</b> of ${sc.T}, ${A.fd(A.dayDate(d))}: ${done} activities finished` + (on.length ? `, in progress: ${on.slice(0, 3).map((a) => escH(a.name)).join(' · ')}${on.length > 3 ? '…' : ''}` : '') + '.',
      `Día <b>${d}</b> de ${sc.T}, ${A.fd(A.dayDate(d))}: ${done} actividades terminadas` + (on.length ? `, en curso: ${on.slice(0, 3).map((a) => escH(TT(a.name))).join(' · ')}${on.length > 3 ? '…' : ''}` : '') + '.'));
    return true;
  });

  /* finding things in the model */
  add((t) => /how many|cuant[oa]s/.test(t) && catIn(t).length, (t) => {
    if (!A.S.loaded) return needModel();
    const cs = catIn(t), ids = A.S.els.filter((e) => cs.includes(A.catName(e))).map((e) => e.id);
    A.isolate(ids);
    say(cs.map((c) => { const n = A.S.els.filter((e) => A.catName(e) === c).length; return `<b>${A.fint(n)}</b> ${escH(TT(c).toLowerCase())}`; }).join(' · ') + (ids.length ? L(', shown in 3D.', ', resaltados en 3D.') : ''), [[L('Show everything', 'Mostrar todo'), 'show all']]);
    return true;
  });
  add((t) => /\b(show all|show everything|everything|reset|clear|limpia\w*|mostrar todo|muestra todo|ver todo|todo el modelo|quita(r)? (el )?filtro)\b/.test(t), () => { if (!A.S.loaded) return needModel(); A.showAll(); say(L('Showing the whole model.', 'Se ve todo el modelo.')); return true; });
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
  add((t) => A.S.loaded && (catIn(t).length || /\b(find|search|busca\w*|show me|muestra\w*|ensena\w*|where|donde|select|selecciona\w*|ver)\b\s+\S/.test(t)), (t) => {
    let cs = catIn(t), ids;
    if (cs.length) ids = A.S.els.filter((e) => cs.includes(A.catName(e))).map((e) => e.id);
    else { const w = t.replace(/\b(find|search|busca\w*|show me|muestra\w*|ensena\w*|where|donde|are|is|esta\w*|the|los|las|el|la|me|select|selecciona\w*|ver)\b/g, ' ').trim(); ids = w.length > 1 ? A.S.els.filter((e) => norm((e.type || '') + ' ' + (e.name || '') + ' ' + (e.material || '')).includes(w)).map((e) => e.id) : []; cs = [w]; }
    if (!ids.length) { say(L(`Nothing in the model matches “${escH(cs.join(', '))}”.`, `Nada en el modelo coincide con “${escH(cs.join(', '))}”.`)); return true; }
    A.isolate(ids); say(L(`<b>${A.fint(ids.length)}</b> elements shown in 3D. Click one for its cost and dates.`, `<b>${A.fint(ids.length)}</b> elementos resaltados en 3D. Haz clic en uno para ver su costo y fechas.`), [[L('Show everything', 'Mostrar todo'), 'show all']]);
    return true;
  });

  function ask(text) {
    const raw = String(text || '').trim(); if (!raw) return;
    const t = norm(raw);
    said = SPANISH.test(raw.toLowerCase()) || SPANISH.test(t) ? 'es' : ENGLISH.test(t) ? 'en' : null;
    say(escH(raw), null, 'me');
    try {
      for (const r of R) if (r.test(t)) { if (r.run(t)) { said = null; fillSug(); return; } }
    } catch (err) { console.error(err); say(L('That did not work: ', 'Eso no funcionó: ') + escH(err.message || err)); return; }
    said = said || null;
    say(L('I did not find a routine for that. I work with key words, not AI. Try one of these, or type <b>help</b>:', 'No encontré una rutina para eso. Funciono con palabras clave, no con IA. Prueba una de estas, o escribe <b>ayuda</b>:'), suggestions().slice(0, 6));
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = q.value; q.value = ''; ask(v); });
  document.addEventListener('click', (e) => { const c = e.target.closest('[data-ask]'); if (c) { e.preventDefault(); ask(c.dataset.ask === 'export' ? 'export' : c.dataset.ask); } });

  function hello() {
    log.innerHTML = '';
    say(L('Hi. Tell me what you want, for example <b>export the budget to Excel</b> or <b>show me the doors</b>, and I do it for you. I work with <b>routines</b> (key words), <b>not AI</b>.',
      'Hola. Dime qué quieres, por ejemplo <b>exporta el presupuesto a Excel</b> o <b>muéstrame las puertas</b>, y lo hago por ti. Funciono con <b>rutinas</b> (palabras clave), <b>no con IA</b>.'));
    fillSug();
  }
  hello();
  return { ask, refresh: fillSug, hello };
}
