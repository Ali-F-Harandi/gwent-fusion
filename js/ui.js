/* ==========================================================================
   ui.js — toasts, dialogs (modal + bottom sheet), lazy images, shared tiles
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var $ = C.$, $$ = C.$$;

  /* ================= toasts ================= */
  var TOAST_ICON = { info: 'i-info', success: 'i-check', error: 'i-ban' };

  function toast(message, type) {
    type = type || 'info';
    var region = $('#toasts');
    if (!region) return;

    var el = document.createElement('div');
    el.className = 'toast toast--' + type;
    el.innerHTML = C.icon(TOAST_ICON[type] || 'i-info') + '<span></span>';
    el.querySelector('span').textContent = message;
    region.appendChild(el);

    while (region.children.length > 3) region.removeChild(region.firstChild);

    setTimeout(function () {
      el.classList.add('is-leaving');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }, 3200);
  }

  /* ================= dialogs ================= */
  var stack = [];

  function focusables(root) {
    return $$(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      root
    ).filter(function (el) { return el.offsetParent !== null; });
  }

  function openDialog(el, opts) {
    opts = opts || {};
    if (!el || isOpen(el)) return;

    var prevFocus = document.activeElement;
    el.hidden = false;
    void el.offsetWidth;                       // commit the closed state before animating
    el.classList.add('is-open');
    stack.push(el);
    document.documentElement.style.overflow = 'hidden';

    var target = opts.focus ? $(opts.focus, el) : null;
    if (!target) target = focusables(el)[0];
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) {} }

    el._restoreFocus = prevFocus;
  }

  function closeDialog(el) {
    if (!el || el.hidden) return;

    el.classList.remove('is-open');
    var i = stack.indexOf(el);
    if (i >= 0) stack.splice(i, 1);

    setTimeout(function () {
      if (!el.classList.contains('is-open')) el.hidden = true;
    }, 220);

    if (!stack.length) document.documentElement.style.overflow = '';

    var prev = el._restoreFocus;
    if (prev && document.contains(prev)) { try { prev.focus({ preventScroll: true }); } catch (e) {} }
  }

  function isOpen(el) { return !!el && !el.hidden && el.classList.contains('is-open'); }

  function topDialog() { return stack[stack.length - 1] || null; }

  document.addEventListener('keydown', function (e) {
    var top = topDialog();
    if (!top) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeDialog(top);
      return;
    }
    if (e.key === 'Tab') {
      var f = focusables(top);
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // click on the backdrop closes the dialog (unless data-dismissible="false")
  document.addEventListener('click', function (e) {
    var top = topDialog();
    if (top && e.target === top && top.dataset.dismissible !== 'false') closeDialog(top);
  });

  /* ================= lazy images ================= */
  var io = 'IntersectionObserver' in window
    ? new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          io.unobserve(entry.target);
          loadImage(entry.target);
        });
      }, { rootMargin: '400px 0px' })
    : null;

  function loadImage(img) {
    var src = img.dataset.src;
    if (!src) return;
    delete img.dataset.src;
    img.src = src;
  }

  function brokenImage(img) {
    img.classList.remove('img-loading');
    img.style.display = 'none';
    var host = img.parentNode;
    // the placeholder is styled for card tiles; elsewhere just hide the art
    if (host && host.classList.contains('card__media') && !host.querySelector('.card__fallback')) {
      var fb = document.createElement('div');
      fb.className = 'card__fallback';
      fb.textContent = img.dataset.fallback || 'Art unavailable';
      host.appendChild(fb);
    }
  }

  /* core.js walks local file -> on-demand cache -> CDN on every failed <img> and
     calls this only when all of them failed. */
  C.onArtFail(brokenImage);

  /** Register every img[data-src] under root for lazy loading. */
  function observeImages(root) {
    $$('img[data-src]', root || document).forEach(function (img) {
      if (!img.classList.contains('img-loading')) img.classList.add('img-loading');
      img.addEventListener('load', function () {
        img.classList.remove('img-loading');
        img.classList.add('img-ready');
      }, { once: true });
      if (io) io.observe(img); else loadImage(img);
    });
  }

  /* ================= search field clear buttons ================= */
  function bindClearButtons(root) {
    $$('[data-clear]', root || document).forEach(function (btn) {
      var input = document.getElementById(btn.dataset.clear);
      if (!input) return;
      function sync() { btn.hidden = !input.value; }
      input.addEventListener('input', sync);
      btn.addEventListener('click', function () {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      });
      sync();
    });
  }

  /* ================= shared card tile ================= */
  /**
   * Build a card tile (button).
   * opts: { locked, fresh, selected: 'A'|'B', meta, fallback }
   */
  function cardTile(card, opts) {
    opts = opts || {};
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'card' +
      (opts.locked ? ' card--locked' : '') +
      (opts.selected ? ' card--selected' : '') +
      (opts.fresh ? ' is-fresh' : '');
    btn.dataset.rarity = card.rarity;
    btn.dataset.id = card.id;

    var tag = '';
    if (opts.selected) {
      var label = opts.selected === 'AB' ? 'Slot 1 + 2' : 'Slot ' + (opts.selected === 'A' ? '1' : '2');
      tag = '<span class="card__tag">' + label + '</span>';
    } else if (opts.fresh) tag = '<span class="card__tag card__tag--new">New</span>';

    var lock = opts.locked ? '<div class="card__lock"><span>' + C.icon('i-lock') + '</span></div>' : '';

    btn.innerHTML =
      '<div class="card__media">' +
        '<img class="img-loading" data-src="' + C.artUrl(card.id) + '" alt=""' +
          (opts.fallback ? ' data-fallback="' + C.esc(opts.fallback) + '"' : '') + '>' +
        lock + tag +
      '</div>' +
      '<div class="card__body">' +
        '<span class="card__name">' + C.esc(opts.locked ? '???' : card.name) + '</span>' +
        (opts.meta ? '<span class="card__meta">' + C.esc(opts.meta) + '</span>' : '') +
      '</div>';

    return btn;
  }

  GF.ui = {
    toast: toast,
    openDialog: openDialog,
    closeDialog: closeDialog,
    isOpen: isOpen,
    observeImages: observeImages,
    bindClearButtons: bindClearButtons,
    cardTile: cardTile
  };
})();
