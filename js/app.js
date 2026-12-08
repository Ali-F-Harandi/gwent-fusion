/* ==========================================================================
   app.js — navigation, view routing and global counters
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var S = GF.store;
  var U = GF.ui;
  var $ = C.$, $$ = C.$$;

  var ORDER = ['workshop', 'collection', 'book', 'stats'];
  var current = 'workshop';
  var suppressHash = false;

  /* ---------- counters shown in sidebar / top bar / nav badges ---------- */
  function updateCounters() {
    var owned = S.ownedCount();
    var total = C.TOTAL;
    var pct = total ? (100 * owned / total) : 0;
    var can = S.craftable().length;

    $$('[data-bind="owned"]').forEach(function (el) { el.textContent = owned; });
    $$('[data-bind="total"]').forEach(function (el) { el.textContent = total; });
    $$('[data-bind="pct"]').forEach(function (el) { el.textContent = pct.toFixed(1) + '% complete'; });
    $$('[data-bind="progress"]').forEach(function (el) { el.style.width = pct.toFixed(2) + '%'; });

    var meter = $('#progressMeter');
    if (meter) meter.setAttribute('aria-valuenow', String(Math.round(pct)));

    $$('[data-bind="craftable"]').forEach(function (el) {
      el.textContent = can;
      el.hidden = !can;
      el.title = can + (can === 1 ? ' recipe' : ' recipes') + ' ready';
    });
  }

  /* ---------- view switching ---------- */
  function showView(view, fromHash) {
    if (ORDER.indexOf(view) === -1) view = 'workshop';
    current = view;

    $$('[data-view]').forEach(function (btn) {
      if (btn.dataset.view === view) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    ORDER.forEach(function (name) {
      var section = $('#view-' + name);
      if (section) section.hidden = name !== view;
    });

    if (GF.views[view] && GF.views[view].render) GF.views[view].render();

    ORDER.forEach(function (name) {
      var v = GF.views[name];
      if (!v) return;
      if (name === view) { if (v.onShow) v.onShow(); }
      else if (v.onHide) v.onHide();
    });

    if (!fromHash && location.hash !== '#' + view) {
      suppressHash = true;
      location.hash = view;
    }
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', function () {
    if (suppressHash) { suppressHash = false; return; }
    var view = location.hash.replace('#', '');
    if (ORDER.indexOf(view) !== -1) showView(view, true);
  });

  /* ---------- boot ---------- */
  function init() {
    U.bindClearButtons(document);
    GF.cardModal.init();

    ORDER.forEach(function (name) {
      if (GF.views[name] && GF.views[name].init) GF.views[name].init();
    });

    $$('[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () { showView(btn.dataset.view); });
    });

    S.on('owned', updateCounters);
    updateCounters();

    var start = location.hash.replace('#', '');
    showView(ORDER.indexOf(start) !== -1 ? start : 'workshop', true);

    if (S.wasReset) U.toast('Progress was reset for the new recipe graph.', 'info');
  }

  GF.app = {
    showView: showView,
    current: function () { return current; },
    updateCounters: updateCounters
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
