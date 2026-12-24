/* A file dropped on the home page travels to the app that opens it. It waits in this browser's own storage
   (IndexedDB) for the moment the page changes, and is deleted as soon as the app takes it. Nothing is uploaded.
   Home page: ZMCHandoff.go('new-cad', file).   App pages: this script alone; it hands the file to their #file input. */
(function () {
  function store(mode, act) {
    return new Promise(function (ok, no) {
      var r = indexedDB.open('zmc-handoff', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('f'); };
      r.onerror = function () { no(r.error); };
      r.onsuccess = function () {
        var db = r.result, t = db.transaction('f', mode), q = act(t.objectStore('f'));
        t.oncomplete = function () { db.close(); ok(q && q.result); };
        t.onerror = t.onabort = function () { db.close(); no(t.error); };
      };
    });
  }
  window.ZMCHandoff = {
    go: function (app, file) {
      return store('readwrite', function (s) { return s.put({ file: file, name: file.name, type: file.type, at: Date.now() }, 'file'); })
        .then(function () { location.href = '/apps/' + app + '/?from=home&notour'; });
    },
    clear: function () { return store('readwrite', function (s) { return s.clear(); }); }
  };
  if (!/[?&]from=home\b/.test(location.search)) return;
  function take() {
    history.replaceState(null, '', location.pathname + location.hash);
    var got;
    store('readonly', function (s) { return s.get('file'); }).then(function (x) { got = x; return window.ZMCHandoff.clear(); }).then(function () {
      var input = document.getElementById('file');
      if (!got || !input || Date.now() - got.at > 10 * 60000) return;
      var dt = new DataTransfer(); dt.items.add(new File([got.file], got.name, { type: got.type }));
      input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    }).catch(function (e) { console.warn('The file from the home page could not be read', e); });
  }
  if (document.readyState === 'complete') take(); else window.addEventListener('load', take);
})();
