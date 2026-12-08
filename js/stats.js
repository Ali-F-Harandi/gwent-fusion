/* ==========================================================================
   stats.js — progress dashboard and the reset flow
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var S = GF.store;
  var U = GF.ui;
  var $ = C.$;

  GF.views = GF.views || {};

  function kpi(value, label, accent) {
    return (
      '<div class="kpi' + (accent ? ' kpi--accent' : '') + '">' +
        '<div class="kpi__value num">' + value + '</div>' +
        '<div class="kpi__label">' + label + '</div>' +
      '</div>'
    );
  }

  function bars(host, groups, labels, useRarity) {
    if (!host) return;
    host.textContent = '';

    Object.keys(groups)
      .sort(function (a, b) { return groups[b].total - groups[a].total; })
      .forEach(function (key) {
        var g = groups[key];
        var pct = g.total ? (100 * g.have / g.total) : 0;
        var row = document.createElement('div');
        row.className = 'progress-row';
        if (useRarity) row.dataset.rarity = key;
        row.setAttribute('aria-label', (labels[key] || key) + ': ' + g.have + ' of ' + g.total);
        row.innerHTML =
          '<span class="progress-row__label">' + C.esc(labels[key] || key) + '</span>' +
          '<span class="track"><span class="track__fill' + (useRarity ? ' track__fill--rarity' : '') +
            '" style="width:' + pct.toFixed(1) + '%"></span></span>' +
          '<span class="progress-row__value num">' + g.have + ' / ' + g.total + '</span>';
        host.appendChild(row);
      });
  }

  function fmtBytes(n) {
    if (!n) return '0 KB';
    var mb = n / (1024 * 1024);
    if (mb >= 1024) return (mb / 1024).toFixed(2) + ' GB';
    if (mb >= 1) return mb.toFixed(1) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function mediaRow(label, value) {
    return (
      '<div class="media-row">' +
        '<span class="media-row__label">' + C.esc(label) + '</span>' +
        '<span class="media-row__value num">' + C.esc(value) + '</span>' +
      '</div>'
    );
  }

  /** Media panel: what is on disk, and whether the on-demand cache is running. */
  function renderMedia() {
    var rows = $('#mediaRows');
    if (!rows) return;
    var info = C.mediaInfo();
    var mode = $('#mediaMode');
    var note = $('#mediaNote');

    var base =
      mediaRow('Art in the local library', info.localArt + ' files') +
      mediaRow('Animations in the local library', info.localVideo + ' cards');

    if (!info.cacheServer) {
      mode.textContent = 'Streaming from the web';
      note.textContent =
        'The app is opened as a plain file, so art and animations come straight from the web ' +
        'and only the browser cache keeps them. Run start.bat to switch on the permanent cache: ' +
        'each file is then downloaded the first time it is needed and reused from the cache folder.';
      rows.innerHTML = base;
      return;
    }

    mode.textContent = 'On-demand cache active';
    note.textContent =
      'Nothing is pre-downloaded. The first time an image or animation is needed it is fetched ' +
      'from the web and stored in assets/cache/; after that it is served from there, even with no ' +
      'internet connection.';
    rows.innerHTML = base;

    fetch((window.GF_CACHE || '__cache/') + 'status', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (st) {
        if (!st || !st.cache) return;
        var art = st.cache.art, vid = st.cache.video;
        rows.innerHTML =
          base +
          mediaRow('Downloaded on demand (art)', art.files + ' files · ' + fmtBytes(art.bytes)) +
          mediaRow('Downloaded on demand (animations)', vid.files + ' files · ' + fmtBytes(vid.bytes));
      })
      .catch(function () { /* server not reachable: keep the static rows */ });
  }

  function render() {
    var grid = $('#statsGrid');
    if (!grid) return;

    var owned = S.ownedCount();
    var total = C.TOTAL;
    var pct = total ? (100 * owned / total) : 0;
    var can = S.craftable().length;
    var discovered = C.RECIPES.filter(function (r) { return S.has(r.a) && S.has(r.b); }).length;

    grid.innerHTML =
      kpi(owned + ' / ' + total, 'Cards crafted', true) +
      kpi(pct.toFixed(1) + '%', 'Collection complete') +
      kpi(String(total - owned), 'Cards remaining') +
      kpi(String(can), 'Recipes ready right now') +
      kpi(discovered + ' / ' + C.RECIPES.length, 'Discovered recipes') +
      kpi(String(S.triedCount()), 'Failed pairs tried');

    var byFaction = {}, byRarity = {};
    C.CARDS.forEach(function (c) {
      var f = byFaction[c.faction] || (byFaction[c.faction] = { have: 0, total: 0 });
      f.total++;
      if (S.has(c.id)) f.have++;

      var r = byRarity[c.rarity] || (byRarity[c.rarity] = { have: 0, total: 0 });
      r.total++;
      if (S.has(c.id)) r.have++;
    });

    bars($('#factionBars'), byFaction, C.FACTION_EN, false);
    bars($('#rarityBars'), byRarity, C.RARITY_EN, true);
    renderMedia();
  }

  function init() {
    var dialog = $('#confirmDialog');
    var starters = C.STARTERS.length;
    var starterCount = $('#starterCount');
    if (starterCount) starterCount.textContent = String(starters);
    var confirmCount = $('#confirmStarterCount');
    if (confirmCount) confirmCount.textContent = String(starters);

    $('#resetBtn').addEventListener('click', function () {
      U.openDialog(dialog, { focus: '#confirmCancel' });
    });
    $('#confirmCancel').addEventListener('click', function () {
      U.closeDialog(dialog);
    });
    $('#confirmOk').addEventListener('click', function () {
      S.reset();
      U.closeDialog(dialog);
      U.toast('Progress reset — back to the ' + starters + ' starter cards.', 'info');
    });

    S.on('owned', function () {
      if (!$('#view-stats').hidden) render();
    });

    render();
  }

  GF.views.stats = { init: init, render: render };
})();
