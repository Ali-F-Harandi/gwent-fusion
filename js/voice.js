/* ==========================================================================
   voice.js — card voice lines: chamber ambience + modal playback.

   Data: js/data/voices-data.js (window.GF_VOICES), one list per card, each
   line { u: mp3 url, t: spoken text (English) }.

   Two jobs:
   1. Chamber idle lines — a card that sits in a fusion slot occasionally
      says one of its lines, a random one, no repeats until the list is used
      up. Cards speak one at a time; opening a dialog or leaving the workshop
      silences them. A first tap anywhere in the document unlocks audio
      (autoplay policies) and is remembered.
   2. Modal lines (see modal.js) — the same module exposes playUrl/stopAll
      for the detail dialog. The browser HTTP cache and the service worker
      keep each mp3 after the first play, exactly like card art.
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
  var chamberTimer = null;
  var currentAudio = null;         // <audio> playing now
  var currentFor = null;           // card id it belongs to
  var recent = {};                 // card id -> [lines already played], no repeats per visit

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
    if (chamberTimer) { clearTimeout(chamberTimer); chamberTimer = null; }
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

  /* ---------- chamber idle chatter ---------- */
  var MIN_WAIT = 2600;             // ms of silence before a slot card may speak
  var MAX_WAIT = 9000;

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

  function slotChatter() {
    if (U_dialogOpen()) { scheduleChamber(); return; }            // dialogs have their own audio
    if (GF.app && GF.app.current && GF.app.current() !== 'workshop') { scheduleChamber(); return; }
    if (!unlocked) { scheduleChamber(); return; }                 // no gesture yet: keep waiting

    var ids = [S.getSlot('A'), S.getSlot('B')].filter(Boolean);
    var pool = ids.filter(function (id) { return lines(id).length; });
    if (!pool.length) { scheduleChamber(); return; }

    var id = pool[Math.floor(Math.random() * pool.length)];
    var line = pickLine(id);
    if (!line) { scheduleChamber(); return; }
    playUrl(line.u, id, function () { scheduleChamber(); });
    announce(id, line);
  }

  function scheduleChamber() {
    if (chamberTimer) clearTimeout(chamberTimer);
    var wait = MIN_WAIT + Math.floor(Math.random() * (MAX_WAIT - MIN_WAIT));
    chamberTimer = setTimeout(function () {
      chamberTimer = null;
      slotChatter();
    }, wait);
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
     The moment a card lands in a slot it says one of its lines — no waiting
     for the idle timer. Then the regular chatter loop takes over. */
  var prevA = null, prevB = null;

  function onSlotsChanged() {
    $$('.slot__speech').forEach(function (b) { b.hidden = true; });
    var a = S.getSlot('A'), b = S.getSlot('B');
    if (!a && !b) { stopAll(); prevA = a; prevB = b; return; }

    // a newly placed card speaks right away
    var placed = null;
    if (a && a !== prevA && lines(a).length) placed = a;
    if (!placed && b && b !== prevB && lines(b).length) placed = b;
    if (placed && unlocked && !U_dialogOpen() &&
        (!GF.app || !GF.app.current || GF.app.current() === 'workshop')) {
      var line = pickLine(placed);
      if (line) {
        // interrupt whatever is playing; the line IS the greeting
        if (chamberTimer) { clearTimeout(chamberTimer); chamberTimer = null; }
        playUrl(line.u, placed, function () { scheduleChamber(); });
        announce(placed, line);
      }
    } else if ((a || b) && unlocked && !chamberTimer) {
      scheduleChamber();           // slots filled but silent: keep the idle loop alive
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
    chatterOn: function () { if (!chamberTimer) scheduleChamber(); },
    chatterOff: function () { if (chamberTimer) { clearTimeout(chamberTimer); chamberTimer = null; } },
    _dbg: function () { return { unlocked: unlocked, waiting: !!chamberTimer, for: currentFor }; }
  };
})();
