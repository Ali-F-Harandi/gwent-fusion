/* ==========================================================================
   pwa.js — service worker registration + the "Install app" button.
   Only does anything over http(s); opened as a plain file it stays inert.
   ========================================================================== */
(function () {
  'use strict';

  var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-install]'));
  var promptEvent = null;

  function show(on) {
    buttons.forEach(function (b) { b.hidden = !on; });
  }

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is optional */ });
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    promptEvent = e;
    show(true);
  });

  window.addEventListener('appinstalled', function () {
    promptEvent = null;
    show(false);
  });

  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!promptEvent) return;
      var evt = promptEvent;
      promptEvent = null;
      evt.prompt();
      if (evt.userChoice && evt.userChoice.then) {
        evt.userChoice.then(function () { show(false); }, function () { show(false); });
      } else {
        show(false);
      }
    });
  });
})();
