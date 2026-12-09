/* ==========================================================================
   workshop.js — fusion chamber, outcome preview, card picker, celebration
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var S = GF.store;
  var U = GF.ui;
  var $ = C.$, $$ = C.$$;

  GF.views = GF.views || {};

  var chamber;
  var fusing = false;
  var pickerSearch = '';
  var pickerSort = 'rarity';
  var ctaVisible = true;
  var lastCrafted = null;

  /* ---------- sorting ---------- */
  function comparator(mode) {
    if (mode === 'rarity-desc') {
      return function (a, b) { return (C.TIER[b.rarity] - C.TIER[a.rarity]) || a.name.localeCompare(b.name); };
    }
    if (mode === 'name') {
      return function (a, b) { return a.name.localeCompare(b.name); };
    }
    return function (a, b) { return (C.TIER[a.rarity] - C.TIER[b.rarity]) || a.name.localeCompare(b.name); };
  }

  function matches(card, term) {
    if (!term) return true;
    return card.name.toLowerCase().indexOf(term) !== -1 ||
           (C.faName(card.id) || '').indexOf(term) !== -1;
  }

  /* ---------- chamber ---------- */
  function renderSlots() {
    ['A', 'B'].forEach(function (k) {
      var box = $('#slot' + k);
      var main = box.querySelector('.slot__main');
      var remove = box.querySelector('.slot__remove');
      var id = S.getSlot(k);
      var n = k === 'A' ? '1' : '2';

      box.classList.toggle('is-filled', !!id);

      if (id) {
        var card = C.BY[id];
        main.setAttribute('aria-label', 'Slot ' + n + ': ' + card.name + '. View card details.');
        main.innerHTML =
          '<img class="slot__img" src="' + C.artUrl(id) + '" alt="">' +
          '<span class="slot__index">' + n + '</span>' +
          '<span class="slot__name">' + C.esc(card.name) + '</span>';
        var im = main.querySelector('img');
        if (im) im.addEventListener('error', function () { im.style.display = 'none'; }, { once: true });
        remove.hidden = false;
        remove.setAttribute('aria-label', 'Remove ' + card.name + ' from slot ' + n);
      } else {
        main.setAttribute('aria-label', 'Slot ' + n + ', empty');
        main.innerHTML =
          '<span class="slot__ph">' + C.icon('i-plus') +
          '<span class="slot__ph-title">Card ' + n + '</span>' +
          '<span>Select from your cards</span></span>';
        remove.hidden = true;
      }
    });

    renderOutcome();
    renderHint();

    var a = S.getSlot('A'), b = S.getSlot('B');
    var ready = !!(a && b) && !fusing;
    $('#fuseBtn').disabled = !ready;
    $('#dockFuse').disabled = !ready;
  }

  function renderOutcome() {
    var el = $('#outcome');
    var a = S.getSlot('A'), b = S.getSlot('B');
    el.className = 'outcome';

    if (!a || !b) {
      el.innerHTML = C.icon('i-question') + '<span>Unknown outcome</span>';
      return;
    }
    var res = C.resultOf(a, b);
    if (!res) {
      el.classList.add('outcome--none');
      el.innerHTML = C.icon('i-ban') + '<span>No reaction</span>';
      return;
    }
    if (S.has(res)) {
      el.classList.add('outcome--owned');
      el.innerHTML =
        '<img class="outcome__img" src="' + C.artUrl(res) + '" alt="">' +
        '<div class="outcome__veil"></div>' +
        '<div class="outcome__text">' + C.icon('i-check') + '<span>Already crafted</span></div>';
      return;
    }
    el.classList.add('outcome--ready');
    el.innerHTML = C.icon('i-sparkles') + '<span>Promising — ready to fuse</span>';
  }

  function renderHint() {
    var h = $('#hint');
    var a = S.getSlot('A'), b = S.getSlot('B');
    h.className = 'status';

    if (!a || !b) {
      var can = S.craftable().length;
      h.innerHTML = C.icon('i-info') + '<span>' + (can
        ? 'Select two cards to fuse — ' + can + (can === 1 ? ' recipe is' : ' recipes are') + ' ready right now.'
        : 'Select two cards and fuse them to craft something new.') + '</span>';
      return;
    }
    var res = C.resultOf(a, b);
    if (!res) {
      h.className = 'status status--no';
      h.innerHTML = C.icon('i-ban') + '<span>These two do not fuse into anything.</span>';
      return;
    }
    if (S.has(res)) {
      h.innerHTML = C.icon('i-info') + '<span>You already crafted this one — ' + C.esc(C.BY[res].name) + '.</span>';
      return;
    }
    h.className = 'status status--ok';
    h.innerHTML = C.icon('i-sparkles') + '<span>Feels promising — fuse it!</span>';
  }

  /* ---------- fusion ---------- */
  function flash() {
    var fl = $('#flash');
    fl.classList.remove('go');
    void fl.offsetWidth;
    fl.classList.add('go');
  }

  function shake() {
    chamber.classList.add('is-casting');
    setTimeout(function () { chamber.classList.remove('is-casting'); }, 560);
  }

  function fuse() {
    if (fusing) return;
    var a = S.getSlot('A'), b = S.getSlot('B');
    if (!a || !b) return;

    var res = C.resultOf(a, b);
    if (!res) {
      S.fuse();                                   // records the failed pair
      shake();
      U.toast('No reaction — these two do not fuse.', 'error');
      return;
    }
    if (S.has(res)) {
      U.toast('You already own ' + C.BY[res].name + '.', 'info');
      return;
    }

    fusing = true;
    if (GF.voice) GF.voice.chatterOff();
    renderSlots();
    shake();

    setTimeout(function () {
      fusing = false;
      flash();
      S.fuse();                                   // adds the card, emits "owned"
      S.clearSlots();
      celebrate(res);
    }, 560);
  }

  function autoFill() {
    var can = S.craftable();
    if (!can.length) {
      U.toast('No craftable pair right now — fuse cards you own to unlock more.', 'info');
      return;
    }
    var r = can[Math.floor(Math.random() * can.length)];
    S.setSlot('A', r.a);
    S.setSlot('B', r.b);
    chamber.scrollIntoView({ behavior: 'smooth', block: 'center' });
    U.toast('Loaded a craftable pair.', 'success');
  }

  /* ---------- picker ---------- */
  function renderPicker() {
    var grid = $('#pickerGrid');
    if (!grid) return;

    var order = S.ownedList();
    var list;
    if (pickerSort === 'recent') {
      list = order.slice().reverse().map(function (id) { return C.BY[id]; })
        .filter(function (c) { return matches(c, pickerSearch); });
    } else {
      list = order.map(function (id) { return C.BY[id]; })
        .filter(function (c) { return matches(c, pickerSearch); })
        .sort(comparator(pickerSort));
    }

    grid.textContent = '';
    if (!list.length) {
      grid.innerHTML =
        '<div class="empty">' +
          '<div class="empty__icon">' + C.icon('i-search', 'icon--lg') + '</div>' +
          '<div class="empty__title">No cards match</div>' +
          '<p class="empty__text">Try another name, or clear the search field.</p>' +
        '</div>';
      return;
    }

    var a = S.getSlot('A'), b = S.getSlot('B');
    var frag = document.createDocumentFragment();
    list.forEach(function (card) {
      var selected = (a === card.id && b === card.id) ? 'AB' : (a === card.id ? 'A' : (b === card.id ? 'B' : null));
      var tile = U.cardTile(card, { selected: selected, meta: C.RARITY_EN[card.rarity] });
      tile.addEventListener('click', function () { S.toggleCard(card.id); });
      frag.appendChild(tile);
    });
    grid.appendChild(frag);
    U.observeImages(grid);
  }

  /* update slot badges without rebuilding the grid (keeps images and scroll stable) */
  function syncSelection() {
    var grid = $('#pickerGrid');
    if (!grid) return;
    var a = S.getSlot('A'), b = S.getSlot('B');

    $$('.card', grid).forEach(function (tile) {
      var id = tile.dataset.id;
      var sel = (a === id && b === id) ? 'AB' : (a === id ? 'A' : (b === id ? 'B' : null));
      tile.classList.toggle('card--selected', !!sel);

      var media = tile.querySelector('.card__media');
      var tag = media.querySelector('.card__tag');
      if (sel) {
        if (!tag) {
          tag = document.createElement('span');
          tag.className = 'card__tag';
          media.appendChild(tag);
        }
        tag.textContent = sel === 'AB' ? 'Slot 1 + 2' : 'Slot ' + (sel === 'A' ? '1' : '2');
      } else if (tag && !tag.classList.contains('card__tag--new')) {
        tag.remove();
      }
    });
  }

  /* ---------- mobile dock ---------- */
  function setThumb(el, id) {
    if (id) {
      el.style.backgroundImage = 'url("' + C.artUrl(id) + '")';
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.classList.remove('is-empty');
    } else {
      el.style.backgroundImage = '';
      el.classList.add('is-empty');
    }
  }

  function syncDock() {
    var dock = $('#dock');
    var a = S.getSlot('A'), b = S.getSlot('B');
    var inWorkshop = !GF.app || !GF.app.current || GF.app.current() === 'workshop';
    var show = inWorkshop && !ctaVisible && !!(a || b);

    if (show) {
      if (dock.hidden) {
        dock.hidden = false;
        requestAnimationFrame(function () { dock.classList.add('is-visible'); });
      }
    } else if (!dock.hidden) {
      dock.classList.remove('is-visible');
      setTimeout(function () {
        if (!dock.classList.contains('is-visible')) dock.hidden = true;
      }, 220);
    }

    setThumb($('#dockA'), a);
    setThumb($('#dockB'), b);

    /* same verdict as the chamber panel, so mobile users are never told
       "fuse it!" while the pair is a dud (or the other way round) */
    var st = $('#dockStatus');
    if (st) {
      if (!a || !b) {
        st.className = 'dock__status';
        st.textContent = 'Pick a second card';
      } else {
        var res = C.resultOf(a, b);
        if (!res) {
          st.className = 'dock__status dock__status--no';
          st.textContent = 'No reaction';
        } else if (S.has(res)) {
          st.className = 'dock__status dock__status--owned';
          st.textContent = 'Already crafted';
        } else {
          st.className = 'dock__status dock__status--ok';
          st.textContent = 'Ready to fuse';
        }
      }
    }
  }

  /* ---------- celebration ---------- */
  function sparks() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var colors = ['#e0763a', '#e8b84a', '#b478ea', '#5aa5e6', '#7bc47f'];
    for (var i = 0; i < 42; i++) {
      var s = document.createElement('div');
      s.className = 'spark';
      s.style.background = colors[i % colors.length];
      s.style.left = (46 + Math.random() * 8) + 'vw';
      s.style.top = (42 + Math.random() * 12) + 'vh';
      document.body.appendChild(s);

      var ang = Math.random() * Math.PI * 2;
      var dist = 120 + Math.random() * 280;
      var anim = s.animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          {
            transform: 'translate(' + (Math.cos(ang) * dist) + 'px,' + (Math.sin(ang) * dist + 140) + 'px) scale(.2)',
            opacity: 0
          }
        ],
        { duration: 1100 + Math.random() * 900, easing: 'cubic-bezier(.2,.6,.4,1)' }
      );
      anim.onfinish = (function (el) { return function () { el.remove(); }; })(s);
    }
  }

  function clearSparks() {
    $$('.spark').forEach(function (s) { s.remove(); });
  }

  function stopCelebVideo() {
    var v = $('#celebVideo');
    try {
      v.pause();
      v.removeAttribute('src');
      v.innerHTML = '';
      v.load();
    } catch (e) { /* ignore */ }
  }

  function celebrate(id) {
    var c = C.BY[id];
    lastCrafted = id;

    $('#celebName').textContent = c.name;
    $('#celebNameFa').textContent = C.faName(id);
    $('#celebCard').dataset.rarity = c.rarity;
    $('#celebTags').innerHTML =
      '<span class="badge badge--rarity" data-rarity="' + c.rarity + '">' + C.RARITY_EN[c.rarity] + '</span>' +
      '<span class="badge badge--muted">' + C.esc(C.FACTION_EN[c.faction] || c.faction) + '</span>' +
      (C.faCat(id) ? '<span class="badge badge--muted fa">' + C.esc(C.faCat(id)) + '</span>' : '');

    var v = $('#celebVideo');
    var im = $('#celebImg');
    stopCelebVideo();
    im.hidden = true;

    function showStill() {
      v.hidden = true;
      im.hidden = false;
      im.src = C.artUrl(id);
      im.alt = c.name;
    }

    var ok = C.hasVideo(id) && C.setVideoSrc(v, id, showStill);
    if (ok) {
      v.hidden = false;
      v.muted = true;                       // autoplay policies: start muted
      var p = v.play();
      if (p && p.then) {
        p.then(function () {
          // only unmute when the browser knows a real user gesture happened,
          // otherwise the element gets paused instead of unmuting
          var ua = navigator.userActivation;
          if (ua && ua.hasBeenActive) v.muted = false;
        }).catch(function () {});
      }
    } else {
      showStill();
    }

    var region = $('#toasts');
    if (region) region.textContent = '';      // no stale toasts under the reveal

    U.openDialog($('#celebrate'), { focus: '#celebClose' });
    sparks();
  }

  function closeCelebrate() {
    stopCelebVideo();
    U.closeDialog($('#celebrate'));
    clearSparks();
    if (GF.voice) GF.voice.chatterOn();   // the workshop is right behind the reveal
  }

  /* ---------- init ---------- */
  function init() {
    chamber = $('#chamber');

    ['A', 'B'].forEach(function (k) {
      $('#slot' + k).addEventListener('click', function (e) {
        if (e.target.closest('.slot__remove')) { S.setSlot(k, null); return; }
        var id = S.getSlot(k);
        if (id) GF.cardModal.open(id);
      });
    });

    $('#fuseBtn').addEventListener('click', fuse);
    $('#dockFuse').addEventListener('click', fuse);
    $('#autoFill').addEventListener('click', autoFill);

    $('#pickerSearch').addEventListener('input', C.debounce(function (e) {
      pickerSearch = e.target.value.trim().toLowerCase();
      renderPicker();
    }, 120));

    $('#pickerSort').addEventListener('change', function (e) {
      pickerSort = e.target.value;
      renderPicker();
    });

    $('#celebClose').addEventListener('click', closeCelebrate);
    $('#celebView').addEventListener('click', function () {
      var id = lastCrafted;
      closeCelebrate();
      if (id) GF.cardModal.open(id);
    });

    if ('IntersectionObserver' in window) {
      // the dock takes over once the primary Fuse button scrolls out of view
      new IntersectionObserver(function (entries) {
        ctaVisible = entries[entries.length - 1].isIntersecting;
        syncDock();
      }, { threshold: 0 }).observe($('#fuseBtn'));
    }

    S.on('slots', function () {
      renderSlots();
      syncSelection();
      syncDock();
    });
    S.on('owned', renderPicker);

    renderSlots();
    renderPicker();
  }

  GF.views.workshop = {
    init: init,
    render: function () { renderSlots(); renderPicker(); },
    onShow: function () { syncDock(); if (GF.voice) GF.voice.chatterOn(); },
    onHide: function () { syncDock(); if (GF.voice) GF.voice.chatterOff(); }
  };
})();
