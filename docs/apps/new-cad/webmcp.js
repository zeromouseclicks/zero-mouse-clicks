/* New CAD · WebMCP: offers the app to AI agents that work in the browser (Chrome's document.modelContext,
   in origin trial). The agent uses its own model and account; nothing is configured here and no key is asked.
   Everything runs in this tab like a person's clicks: the plan is drawn in this browser and nothing is uploaded. */
(function () {
  var mc = document.modelContext;
  if (!mc || typeof mc.registerTool !== 'function') return;
  var $ = function (id) { return document.getElementById(id); };
  var APP = 'New CAD (turns the floor plan of an apartment, from a brochure or a listing, into a plan set: sheets, PDF, 3D, quantities; open in this tab). ';
  var last = null;
  document.addEventListener('zmc:result', function (e) { last = e.detail && e.detail.summary; });
  var cap = function (s) { return s ? s.charAt(0) + s.slice(1).toLowerCase() : s; };
  function note(t) { var h = $('zsHist'); if (!h) return; var p = document.createElement('p'); p.textContent = 'Agent · ' + t; h.appendChild(p); while (h.children.length > 6) h.removeChild(h.firstChild); }
  function busy() { return document.documentElement.classList.contains('working'); }
  function ready() { var d = $('done'); return !!(d && !d.hidden); }
  function step() { var li = document.querySelector('#wl li.on b') || document.querySelector('#wl li:last-child b'); return li ? li.textContent.trim() : ''; }
  function status() {
    if (busy()) return 'Drawing the plan set: ' + (step() || 'working') + '. It takes one to two minutes the first time. Call new_cad_status again in a while.';
    if (ready() && last) {
      return 'Plan set ready: ' + last.area + ' m², ' + last.sheets + ' sheets, ' + last.rooms.length + ' spaces (' +
        last.rooms.map(function (r) { return cap(r.name) + ' ' + r.area.toFixed(2) + ' m²'; }).join(', ') + '). ' +
        'Views: sheets, pdf, 3d, quantities, quote. The PDF can be downloaded with new_cad_download.';
    }
    var m = ($('msg') && $('msg').textContent.trim()) || ($('pgmsg') && $('pgmsg').textContent.trim());
    return m ? 'No plan set yet. The page says: ' + m : 'No plan set yet. Give a floor plan with new_cad_make_plan_set.';
  }
  function view(v) {
    var map = { sheets: 'sheets', pdf: 'pdf', '3d': '3d', quantities: 'qty', quote: 'quote', 'move-in': 'model', model: 'model', help: 'help' };
    var b = document.querySelector('.zs-side [data-tab="' + map[v] + '"]');
    if (!b) return 'Unknown view. Use sheets, pdf, 3d, quantities, quote, move-in or help.';
    if (b.disabled) return 'That view opens once the plan set is drawn. ' + status();
    b.click(); return 'Showing ' + v + '.';
  }
  function open3d() {
    return new Promise(function (res) {
      if (!ready()) return res(false);
      var box = $('v3'); if (box && !box.hidden && window.ZMC3D && window.ZMC3D.touring) return res(true);
      view('3d'); var n = 0;
      (function wait() { if (window.ZMC3D && $('v3walk') && box && !box.hidden && $('v3h').textContent.indexOf('Building') < 0) return res(true); if (++n > 100) return res(false); setTimeout(wait, 150); })();
    });
  }
  var tools = [
    { name: 'new_cad_make_plan_set',
      description: APP + 'Start a plan set from a floor plan on the web: the link of the floor plan image, or of the project or listing page (the plan is found on it). Optional area of the apartment. Returns at once; follow it with new_cad_status.',
      inputSchema: { type: 'object', properties: {
        url: { type: 'string', description: 'https link of the floor plan image (jpg, png, webp) or of the project or listing page' },
        area: { type: 'number', description: 'area of the apartment, if known (private or net area in m², or gross in sq ft)' },
        unit: { type: 'string', enum: ['m2', 'sqft'], description: 'unit of the area; m2 if not given' } }, required: ['url'] },
      run: function (a) {
        var u = String(a.url || '').trim();
        if (!/^https?:\/\/\S+\.\S+/i.test(u)) return 'Give a full https link.';
        if (busy()) return 'A plan set is being drawn already. ' + status();
        if (!window.ZMCLink) return 'The page is still loading. Try again in a moment.';
        var ar = a.area != null && isFinite(+a.area) ? String(Math.round(+a.area * 100) / 100) : null, un = a.unit === 'sqft' ? 'sqft' : (ar ? 'm2' : null);
        if (/\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(u)) window.ZMCLink.image(u, ar, un); else window.ZMCLink.page(u, ar, un);
        return 'Started with ' + u + (ar ? ' and ' + ar + (un === 'sqft' ? ' sq ft' : ' m²') : '') + '. The plan set is drawn in this browser in one to two minutes; call new_cad_status to follow it. If the page holds several images, the person picks the plan on screen.';
      } },
    { name: 'new_cad_open_sample', description: APP + 'Open the sample: a two-bedroom brochure with the plan set already drawn, to look around the sheets, 3D, quantities and move-in at once.',
      inputSchema: { type: 'object', properties: {} }, run: function () { return window.ZMCLink ? window.ZMCLink.sample().then(function (ok) { return ok ? 'The sample plan set is open.' : 'The sample could not be opened now.'; }) : 'The page is still loading. Try again in a moment.'; } },
    { name: 'new_cad_status', description: APP + 'Say where the plan set is: drawing (and which step), ready (area, sheets and every space with its area), or what went wrong.',
      inputSchema: { type: 'object', properties: {} }, readOnly: true, run: status },
    { name: 'new_cad_show', description: APP + 'Open a view of the plan set: sheets, pdf, 3d (the 3D view with an automatic walk-through), quantities, quote (check a contractor quote), move-in, help.',
      inputSchema: { type: 'object', properties: { view: { type: 'string', enum: ['sheets', 'pdf', '3d', 'quantities', 'quote', 'move-in', 'help'] } }, required: ['view'] },
      run: function (a) { return view(a.view); } },
    { name: 'new_cad_check_furniture',
      description: APP + 'Move-in simulator: follow each of the person\'s own pieces (furniture, beds, appliances) from the hall to its place: front door, turns, inner doors, tilting under the ceiling and what is already inside. Says what does not get in, where it stops and by how much. Works on the plan that was drawn, or on a sample home before that. One piece per line, e.g. "sofa 220 x 90 x 85", "bed 160 x 200 bedroom 2" (cm, or m). The list is kept in this browser.',
      inputSchema: { type: 'object', properties: { items: { type: 'string', description: 'one piece per line: name, width x depth x height, optional space' },
        hall: { type: 'number', description: 'width of the hall outside the front door, in m (optional)' }, stairs: { type: 'number', description: 'width of the stairs, in m (optional)' } }, required: ['items'] },
      run: function (a) {
        if (!window.ZMCMoveUI) return 'The page is still loading. Try again in a moment.';
        var b = {}; if (+a.hall > 0) b.hall = +a.hall; if (+a.stairs > 0) b.stairs = +a.stairs;
        view('model'); return window.ZMCMoveUI.check(a.items, b);
      } },
    { name: 'new_cad_download', description: APP + 'Download a result to the person\'s computer: pdf (the plan set), glb (the 3D model, for Blender, SketchUp or Revit) or walkthrough_video (a video walking through the apartment, about 40 s to record).',
      inputSchema: { type: 'object', properties: { what: { type: 'string', enum: ['pdf', 'glb', 'walkthrough_video'] } }, required: ['what'] },
      run: function (a) {
        if (!ready()) return 'Draw the plan set first. ' + status();
        if (a.what === 'pdf') { var d = $('dl'); if (!d) return 'No PDF button found.'; d.click(); return 'The PDF plan set is downloading.'; }
        return open3d().then(function (ok) {
          if (!ok) return 'The 3D view could not open (it needs WebGL).';
          if (a.what === 'glb') { $('v3glb').click(); return 'The 3D model (GLB) is downloading.'; }
          $('v3vid').click(); return 'Recording the walk-through in this browser; it is saved when it ends (about 40 s).';
        });
      } }
  ];
  tools.forEach(function (t) {
    Promise.resolve(mc.registerTool({
      name: t.name, description: t.description, inputSchema: t.inputSchema,
      annotations: { readOnlyHint: !!t.readOnly },
      execute: function (args) { note(t.name.replace('new_cad_', '').replace(/_/g, ' ')); return Promise.resolve(t.run(args || {})); }
    })).catch(function (e) { console.warn('WebMCP: could not offer', t.name, e); });
  });
})();
