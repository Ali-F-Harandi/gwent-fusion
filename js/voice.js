/* ==========================================================================
   voice.js — card voice lines: one-shot placement greeting + modal playback.

   Data: js/data/voices-data.js (window.GF_VOICES), one list per card, each
   line { u: mp3 url, t: spoken text (English) }.

   When a line is heard:
   1. The placement greeting — the moment a card is put into a fusion slot
      it says one line. Just that one: a card that keeps sitting in a slot
      (or is taken back out) stays silent afterwards.
   2. The detail dialog (modal.js) — the user taps a line there on purpose.
      This module exposes playUrl/stopAll for it. The browser HTTP cache and
     the service worker keep each mp3 after the first play, like card art.
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var S = GF.store;
  var $$ = C.$$;

  var VOICES = window.GF_VOICES || {};

  /* ---------- module state ---------- */
  var unlocked = false;            // a real user gesture has happened
  var currentAudio = null;         // <audio> playing now
  var currentFor = null;           // card id it belongs to
  var recent = {};                 // card id -> [line indexes already played], no repeats per visit

  function lines(id) { return VOICES[id] || []; }

  /* Persian translation of a line. GF_VOICES_FA maps each card id to
     { english text: persian text } so the pairing survives reordering of the
     line list (the old array-by-index layout broke when the line order from
     the API changed). Textless lines have no entry, so no translation shows. */
  function faFor(id, line) {
    var m = window.GF_VOICES_FA && window.GF_VOICES_FA[id];
    if (!m || !line || !line.t) return '';
    return m[line.t] || '';
  }

  /* ---------- one shared <audio> element ---------- */
  function ensureAudio() {
    if (!currentAudio) {
      currentAudio = new Audio();
      currentAudio.preload = 'none';
    }
    return currentAudio;
  }

  /** Play one line. onDone fires after it ends (or immediately on failure). */
  function playUrl(url, id, onDone) {
    var a = ensureAudio();
    try { a.pause(); } catch (e) {}
    a.src = url;
    a.onended = function () { a.onended = a.onerror = null; if (onDone) onDone(true); };
    a.onerror = function () { a.onended = a.onerror = null; if (onDone) onDone(false); };
    currentFor = id || null;
    var p = a.play();
    if (p && p.catch) p.catch(function () { a.onended = a.onerror = null; if (onDone) onDone(false); });
  }

  function stopAll() {
    if (currentAudio) {
      try { currentAudio.pause(); currentAudio.removeAttribute('src'); currentAudio.load(); } catch (e) {}
    }
    currentFor = null;
    currentAudio = null;
  }

  /* ---------- unlock on first gesture ---------- */
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    // a muted, zero-length tone makes Chrome count the gesture for later plays
    try {
      var t = new Audio();
      t.muted = true;
      t.src = 'data:audio/mp3,';
      t.play().then(function () { t.pause(); }).catch(function () {});
    } catch (e) {}
  }
  ['pointerdown', 'keydown'].forEach(function (evt) {
    document.addEventListener(evt, unlock, { once: false, passive: true });
  });

  /* ---------- line picking ---------- */
  function pickLine(id) {
    var list = lines(id);
    if (!list.length) return null;
    var bag = recent[id];
    if (!bag || bag.length >= list.length) { bag = recent[id] = []; }   // refill when used up
    var rest = list.map(function (l, i) { return i; }).filter(function (i) { return bag.indexOf(i) === -1; });
    if (!rest.length) return null;
    var i = rest[Math.floor(Math.random() * rest.length)];
    bag.push(i);
    return list[i];
  }

  /* show a small speech bubble over the slot while it talks */
  function announce(id, line) {
    var slot = document.getElementById(S.getSlot('A') === id ? 'slotA' : 'slotB');
    if (!slot) return;
    var box = slot.querySelector('.slot__speech');
    if (!box) {
      box = document.createElement('div');
      box.className = 'slot__speech';
      slot.appendChild(box);
    }
    var fa = faFor(id, line);
    box.innerHTML = '';
    var en = document.createElement('span');
    en.dir = 'ltr';
    var code = line.u.split('/').pop().replace('.mp3', '');
    en.textContent = (line.t && line.t !== code) ? line.t : '…';
    box.appendChild(en);
    if (fa) {
      var faEl = document.createElement('span');
      faEl.className = 'fa';
      faEl.dir = 'rtl';
      faEl.lang = 'fa';
      faEl.style.cssText = 'display:block;font-family:var(--font-fa);color:var(--text-2);margin-top:2px';
      faEl.textContent = fa;
      box.appendChild(faEl);
    }
    box.hidden = false;
    clearTimeout(box._t);
    box._t = setTimeout(function () { box.hidden = true; }, 4200);
  }

  function U_dialogOpen() {
    return !!(document.querySelector('.dialog:not([hidden])') || document.getElementById('celebrate') && !document.getElementById('celebrate').hidden);
  }

  /* ---------- placement greeting ----------
     A card that lands in a slot says exactly one line, right away. It then
     stays quiet for as long as it sits there, and removing it plays nothing. */
  var prevA = null, prevB = null;

  function onSlotsChanged() {
    $$('.slot__speech').forEach(function (b) { b.hidden = true; });
    var a = S.getSlot('A'), b = S.getSlot('B');

    // both slots emptied: stop any sound mid-line too
    if (!a && !b) { stopAll(); prevA = a; prevB = b; return; }

    // a card that was swapped out does not get a farewell line — only the
    // newly placed one speaks, and only if it is truly new to its slot
    var placed = null;
    if (a && a !== prevA && lines(a).length) placed = a;
    if (!placed && b && b !== prevB && lines(b).length) placed = b;
    if (placed && unlocked && !U_dialogOpen() &&
        (!GF.app || !GF.app.current || GF.app.current() === 'workshop')) {
      var line = pickLine(placed);
      if (line) {
        playUrl(line.u, placed, null);
        announce(placed, line);
      }
    }
    prevA = a; prevB = b;
  }
  S.on('slots', onSlotsChanged);

  GF.voice = {
    has: function (id) { return lines(id).length > 0; },
    lines: lines,
    count: function () { return Object.keys(VOICES).length; },
    faFor: faFor,
    playUrl: playUrl,
    stopAll: stopAll,
    /* kept for older callers: the idle chatter loop is gone, so these are
       silent no-ops now (views still call them on show/hide) */
    chatterOn: function () {},
    chatterOff: function () {},
    _dbg: function () { return { unlocked: unlocked, for: currentFor }; }
  };
})();
