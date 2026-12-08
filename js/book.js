/* ==========================================================================
   book.js — recipe book: every fusion, filterable and paginated
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var S = GF.store;
  var U = GF.ui;
  var $ = C.$, $$ = C.$$;

  GF.views = GF.views || {};

  var PAGE_SIZE = 60;
  var bookFilter = 'all';
  var bookSearch = '';
  var bookPage = 1;

  /* craftable rows first, then crafted, then locked */
  function statusRank(r) {
    if (S.has(r.result)) return 1;
    return (S.has(r.a) && S.has(r.b)) ? 0 : 2;
  }

  function filtered() {
    return C.RECIPES.filter(function (r) {
      var made = S.has(r.result);
      if (bookFilter === 'can' && (made || !S.has(r.a) || !S.has(r.b))) return false;
      if (bookFilter === 'made' && !made) return false;
      if (bookFilter === 'locked' && made) return false;
      if (bookSearch) {
        var hay = (C.BY[r.result].name + ' ' + C.BY[r.a].name + ' ' + C.BY[r.b].name).toLowerCase();
        if (hay.indexOf(bookSearch) === -1) return false;
      }
      return true;
    }).sort(function (x, y) {
      return (statusRank(x) - statusRank(y)) ||
             (C.TIER[C.BY[x.result].rarity] - C.TIER[C.BY[y.result].rarity]) ||
             C.BY[x.result].name.localeCompare(C.BY[y.result].name);
    });
  }

  /* ---------- rows ---------- */
  function thumb(id, known, extraClass) {
    return '<img class="recipe__thumb' + (known ? '' : ' recipe__thumb--locked') +
      (extraClass ? ' ' + extraClass : '') + '" data-src="' + C.artUrl(id) + '" alt="">';
  }

  function buildRow(r) {
    var made = S.has(r.result);
    var knowA = S.has(r.a), knowB = S.has(r.b);
    var can = knowA && knowB && !made;
    var res = C.BY[r.result];

    var row = document.createElement('article');
    row.className = 'recipe' + (can ? ' recipe--can' : '');
    row.dataset.rarity = res.rarity;

    var title =
      '<span class="truncate">' + (made ? C.esc(res.name) : '???') + '</span>' +
      '<span class="badge badge--rarity" data-rarity="' + res.rarity + '">' +
        C.RARITY_EN[res.rarity] + (made ? '' : ' · ' + C.esc(C.FACTION_EN[res.faction] || res.faction)) +
      '</span>';

    var ingredients = (knowA ? C.esc(C.BY[r.a].name) : '?') + ' + ' + (knowB ? C.esc(C.BY[r.b].name) : '?');

    var action;
    if (can) {
      action = '<span class="badge badge--success">' + C.icon('i-sparkles') + 'Craftable</span>' +
               '<button class="btn btn--primary btn--sm" type="button">Load</button>';
    } else if (made) {
      action = '<span class="badge badge--muted">' + C.icon('i-check') + 'Crafted</span>' +
               '<button class="btn btn--ghost btn--sm" type="button">View</button>';
    } else {
      action = '<span class="badge badge--muted">' + C.icon('i-lock') + 'Locked</span>';
    }

    row.innerHTML =
      '<div class="recipe__formula">' +
        thumb(r.a, knowA) +
        '<span class="recipe__op" aria-hidden="true">+</span>' +
        thumb(r.b, knowB) +
        '<span class="recipe__op" aria-hidden="true">→</span>' +
        thumb(r.result, made, 'recipe__thumb--result') +
      '</div>' +
      '<div class="recipe__text">' +
        '<div class="recipe__title">' + title + '</div>' +
        '<div class="recipe__meta">' + ingredients + '</div>' +
        (r.w && (made || can) ? '<div class="recipe__why">' + C.esc(r.w) + '</div>' : '') +
        (made && C.faName(r.result) ? '<div class="recipe__fa fa">' + C.esc(C.faName(r.result)) + '</div>' : '') +
      '</div>' +
      '<div class="recipe__action">' + action + '</div>';

    function load() {
      S.setSlot('A', r.a);
      S.setSlot('B', r.b);
      GF.app.showView('workshop');
      U.toast('Recipe loaded into the chamber.', 'success');
    }
    function view() { GF.cardModal.open(r.result); }

    var btn = row.querySelector('button');
    if (can) {
      row.addEventListener('click', load);
      if (btn) btn.addEventListener('click', function (e) { e.stopPropagation(); load(); });
    } else if (made) {
      if (btn) btn.addEventListener('click', view);
    } else {
      row.addEventListener('click', function () {
        U.toast('Craft both ingredient cards first.', 'info');
      });
    }

    return row;
  }

  /* ---------- pager ---------- */
  function renderPager(pages, total) {
    var pager = $('#bookPager');
    pager.textContent = '';
    if (pages <= 1) return;

    function btn(label, page, opts) {
      opts = opts || {};
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pager__btn num';
      b.innerHTML = label;
      if (opts.disabled) b.disabled = true;
      if (opts.current) b.setAttribute('aria-current', 'page');
      if (opts.label) b.setAttribute('aria-label', opts.label);
      b.addEventListener('click', function () {
        bookPage = page;
        render();
        var list = $('#bookList');
        if (list) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      pager.appendChild(b);
    }

    btn(C.icon('i-chevron-left', 'icon--sm'), bookPage - 1, {
      disabled: bookPage === 1,
      label: 'Previous page'
    });

    var start = Math.max(1, Math.min(bookPage - 2, pages - 4));
    var end = Math.min(pages, start + 4);
    for (var p = start; p <= end; p++) {
      btn(String(p), p, { current: p === bookPage, label: 'Page ' + p });
    }

    btn(C.icon('i-chevron-right', 'icon--sm'), bookPage + 1, {
      disabled: bookPage === pages,
      label: 'Next page'
    });

    var info = document.createElement('span');
    info.className = 'pager__info num';
    info.textContent = 'Page ' + bookPage + ' of ' + pages;
    pager.appendChild(info);
  }

  /* ---------- render ---------- */
  function render() {
    var host = $('#bookList');
    if (!host) return;

    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    bookPage = Math.min(Math.max(bookPage, 1), pages);
    var slice = list.slice((bookPage - 1) * PAGE_SIZE, bookPage * PAGE_SIZE);

    host.textContent = '';

    if (!slice.length) {
      host.innerHTML =
        '<div class="empty">' +
          '<div class="empty__icon">' + C.icon('i-book', 'icon--lg') + '</div>' +
          '<div class="empty__title">No recipes here</div>' +
          '<p class="empty__text">' + (bookFilter === 'can'
            ? 'No craftable pair right now. Fuse the cards you own to unlock new recipes.'
            : 'Try another filter or search term.') + '</p>' +
        '</div>';
    } else {
      var frag = document.createDocumentFragment();
      slice.forEach(function (r) { frag.appendChild(buildRow(r)); });
      host.appendChild(frag);
      U.observeImages(host);
    }

    var count = $('#bookCount');
    if (count) {
      count.textContent = list.length + (list.length === 1 ? ' recipe' : ' recipes') +
        (bookFilter !== 'all' || bookSearch ? ' of ' + C.RECIPES.length : '');
    }

    renderPager(pages, list.length);
  }

  function init() {
    $$('#bookFilters .segmented__btn').forEach(function (b) {
      b.addEventListener('click', function () {
        bookFilter = b.dataset.bf;
        bookPage = 1;
        $$('#bookFilters .segmented__btn').forEach(function (x) {
          x.setAttribute('aria-pressed', String(x === b));
        });
        render();
      });
    });

    $('#bookSearch').addEventListener('input', C.debounce(function (e) {
      bookSearch = e.target.value.trim().toLowerCase();
      bookPage = 1;
      render();
    }, 120));

    S.on('owned', function () {
      if (!$('#view-book').hidden) render();
    });

    render();
  }

  GF.views.book = { init: init, render: render };
})();
