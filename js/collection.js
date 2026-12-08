/* ==========================================================================
   collection.js — full card grid with search, sort and filters
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var S = GF.store;
  var U = GF.ui;
  var $ = C.$, $$ = C.$$;

  GF.views = GF.views || {};

  var factionFilter = 'all';
  var rarityFilter = 'all';
  var ownFilter = 'all';
  var searchTerm = '';
  var sortMode = 'rarity';

  /* ---------- sorting ---------- */
  function comparator(mode) {
    if (mode === 'rarity-desc') {
      return function (a, b) { return (C.TIER[b.rarity] - C.TIER[a.rarity]) || a.name.localeCompare(b.name); };
    }
    if (mode === 'name') {
      return function (a, b) { return a.name.localeCompare(b.name); };
    }
    if (mode === 'power') {
      return function (a, b) {
        return ((parseInt(b.power, 10) || 0) - (parseInt(a.power, 10) || 0)) || a.name.localeCompare(b.name);
      };
    }
    return function (a, b) { return (C.TIER[a.rarity] - C.TIER[b.rarity]) || a.name.localeCompare(b.name); };
  }

  function matches(card, term) {
    if (!term) return true;
    return card.name.toLowerCase().indexOf(term) !== -1 ||
           (C.faName(card.id) || '').indexOf(term) !== -1;
  }

  /* ---------- filter chips ---------- */
  function chipRow(host, items, current, onPick) {
    if (!host) return;
    host.textContent = '';
    items.forEach(function (item) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.setAttribute('aria-pressed', String(item.value === current));
      if (item.rarity) b.dataset.rarity = item.rarity;
      b.innerHTML = (item.rarity ? '<span class="chip__dot"></span>' : '') + '<span>' + C.esc(item.label) + '</span>';
      b.addEventListener('click', function () { onPick(item.value); });
      host.appendChild(b);
    });
  }

  function buildFilters() {
    var factions = [{ value: 'all', label: 'All' }];
    C.FACTIONS.forEach(function (f) {
      if (C.CARDS.some(function (c) { return c.faction === f; })) {
        factions.push({ value: f, label: C.FACTION_EN[f] || f });
      }
    });

    var rarities = [{ value: 'all', label: 'All' }];
    C.RARITIES.forEach(function (r) {
      rarities.push({ value: r, label: C.RARITY_EN[r], rarity: r });
    });

    var own = [
      { value: 'all', label: 'All cards' },
      { value: 'owned', label: 'Owned' },
      { value: 'missing', label: 'Missing' }
    ];

    function pick(kind, value) {
      if (kind === 'faction') factionFilter = value;
      else if (kind === 'rarity') rarityFilter = value;
      else ownFilter = value;
      buildFilters();
      render();
    }

    chipRow($('#factionFilters'), factions, factionFilter, function (v) { pick('faction', v); });
    chipRow($('#rarityFilters'), rarities, rarityFilter, function (v) { pick('rarity', v); });
    chipRow($('#ownFilters'), own, ownFilter, function (v) { pick('own', v); });
  }

  function isFiltered() {
    return factionFilter !== 'all' || rarityFilter !== 'all' || ownFilter !== 'all' || !!searchTerm;
  }

  function resetFilters() {
    factionFilter = 'all';
    rarityFilter = 'all';
    ownFilter = 'all';
    searchTerm = '';
    var box = $('#searchBox');
    if (box) { box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true })); }
    buildFilters();
    render();
  }

  /* ---------- grid ---------- */
  function render() {
    var grid = $('#collectionGrid');
    if (!grid) return;

    var list = C.CARDS.filter(function (c) {
      if (factionFilter !== 'all' && c.faction !== factionFilter) return false;
      if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
      if (ownFilter === 'owned' && !S.has(c.id)) return false;
      if (ownFilter === 'missing' && S.has(c.id)) return false;
      return matches(c, searchTerm);
    }).sort(comparator(sortMode));

    grid.textContent = '';

    if (!list.length) {
      grid.innerHTML =
        '<div class="empty">' +
          '<div class="empty__icon">' + C.icon('i-search', 'icon--lg') + '</div>' +
          '<div class="empty__title">No cards match these filters</div>' +
          '<p class="empty__text">Try widening the faction, rarity or status filters.</p>' +
        '</div>';
    } else {
      var frag = document.createDocumentFragment();
      list.forEach(function (card) {
        var has = S.has(card.id);
        var tile = U.cardTile(card, {
          locked: !has,
          fresh: has && S.isFresh(card.id),
          meta: has ? (C.FACTION_EN[card.faction] || card.faction) : C.RARITY_EN[card.rarity],
          fallback: has ? card.name : 'Undiscovered'
        });
        tile.addEventListener('click', function () {
          if (has) GF.cardModal.open(card.id);
          else U.toast('You have not crafted this card yet.', 'info');
        });
        frag.appendChild(tile);
      });
      grid.appendChild(frag);
      U.observeImages(grid);
    }

    var count = $('#collectionCount');
    if (count) {
      count.textContent = isFiltered()
        ? 'Showing ' + list.length + ' of ' + C.TOTAL + ' cards'
        : C.TOTAL + ' cards';
    }
    var clear = $('#clearFilters');
    if (clear) clear.hidden = !isFiltered();
  }

  /* drop the NEW badge once the card has been opened */
  function clearFresh(id) {
    var tile = $('#collectionGrid .card[data-id="' + id + '"]');
    if (!tile) return;
    tile.classList.remove('is-fresh');
    var tag = tile.querySelector('.card__tag--new');
    if (tag) tag.remove();
  }

  function init() {
    buildFilters();

    $('#searchBox').addEventListener('input', C.debounce(function (e) {
      searchTerm = e.target.value.trim().toLowerCase();
      render();
    }, 120));

    $('#collectionSort').addEventListener('change', function (e) {
      sortMode = e.target.value;
      render();
    });

    $('#clearFilters').addEventListener('click', resetFilters);

    S.on('owned', function () {
      if (!$('#view-collection').hidden) render();
    });
    S.on('seen', clearFresh);

    render();
  }

  GF.views.collection = { init: init, render: render };
})();
