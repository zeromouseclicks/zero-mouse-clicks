/* New BIM 5D · offline copy and the "Install" button (shown only when the browser offers to install the app) */
(function () {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost'))
    navigator.serviceWorker.register('/apps/new-bim-5d/sw.js', { scope: '/apps/new-bim-5d/' }).catch(function () {});
  var ev = null, b = document.getElementById('installBtn');
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ev = e; if (b) b.hidden = false; });
  addEventListener('appinstalled', function () { ev = null; if (b) b.hidden = true; });
  if (b) b.onclick = function () { if (!ev) return; ev.prompt(); ev.userChoice.then(function () { ev = null; b.hidden = true; }); };
})();
