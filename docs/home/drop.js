/* Drop any file on the home page: its extension says which app opens it. Only a .rvt needs a question. */
(function () {
  var $ = function (id) { return document.getElementById(id); }, box = $('drop'), any = $('any'), depth = 0;
  var APPS = {
    'new-cad': ['New CAD', 'new-cad', 'Plan set, quantities and 3D'], 'lean-planner': ['New Project', 'new-project', 'Lean and Last Planner'],
    'new-ifc': ['New IFC', 'new-ifc', 'An open IFC file, 3D and quantities'], 'new-bim-5d': ['New BIM 5D', 'new-bim-5d', 'Budget, 4D schedule and cost control']
  };
  var OPENS = [[/\.(jpe?g|png|webp|gif|bmp|avif|heic)$/i, ['new-cad']], [/\.(xml|xlsx|xlsm|csv|tsv)$/i, ['lean-planner']], [/\.ifc$/i, ['new-bim-5d']], [/\.rvt$/i, ['new-bim-5d', 'new-ifc']]];
  var HELP = [
    [/\.pdf$/i, 'PDF plans need one step first', 'Take a screenshot of the floor plan and drop that picture here. New CAD will open it.'],
    [/\.(mpp|xls)$/i, 'Save that schedule in another format', 'In MS Project choose Save as, then XML. From Excel, save it as .xlsx. Then drop it here.'],
    [/\.(dwg|dxf)$/i, 'CAD drawings do not open here yet', 'Drop a picture of the floor plan and New CAD will draw the plan set from it.']
  ];
  function say(t, p) { $('dropT').textContent = t; $('dropP').textContent = p; $('dropA').textContent = ''; }
  function show(over) { box.classList.toggle('over', !!over); if (!box.open) box.showModal(); }
  function choice(app, act) {
    var a = APPS[app], b = document.createElement(act ? 'button' : 'a'), i = document.createElement('img'), s = document.createElement('span'), n = document.createElement('b');
    if (act) { b.type = 'button'; b.addEventListener('click', act); } else b.href = '/apps/' + app + '/';
    i.src = '/apps/icons/' + a[1] + '.svg?v=2'; i.alt = ''; i.width = i.height = 56; n.textContent = a[0]; s.append(n, a[2]); b.append(i, s); $('dropA').append(b);
  }
  function go(app, f) {
    say('Opening ' + APPS[app][0], f.name); show();
    window.ZMCHandoff.go(app, f).catch(function () { say('This browser would not pass the file along', 'Open the app and drop ' + f.name + ' there.'); choice(app); });
  }
  function open(f) {
    if (!f) { box.close(); return; }
    var hit = OPENS.filter(function (o) { return o[0].test(f.name); })[0], apps = hit ? hit[1] : /^image\//.test(f.type) ? ['new-cad'] : null;
    if (apps && apps.length === 1) { go(apps[0], f); return; }
    if (apps) { say('What do you need from this model?', f.name); apps.forEach(function (a) { choice(a, function () { go(a, f); }); }); show(); return; }
    var h = HELP.filter(function (o) { return o[0].test(f.name); })[0];
    say(h ? h[1] : 'No app opens that file yet', h ? h[2] : 'These files work: a picture of a floor plan, a schedule in XML, Excel or CSV, and IFC or Revit models.'); show();
  }
  function files(e) { return e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
  addEventListener('dragenter', function (e) { if (!files(e)) return; e.preventDefault(); if (depth++ === 0) { say('Drop it anywhere', 'We will open the right app with your file in it.'); show(true); } });
  addEventListener('dragover', function (e) { if (files(e)) e.preventDefault(); });
  addEventListener('dragleave', function (e) { if (files(e) && --depth <= 0) { depth = 0; box.close(); } });
  addEventListener('drop', function (e) { if (!files(e)) return; e.preventDefault(); depth = 0; box.classList.remove('over'); open(e.dataTransfer.files[0]); });
  $('pick').addEventListener('click', function () { any.click(); });
  any.addEventListener('change', function () { var f = any.files[0]; if (f) open(f); any.value = ''; });
  $('dropX').addEventListener('click', function () { box.close(); });
  addEventListener('pageshow', function (e) { if (e.persisted && box.open) box.close(); });
})();
