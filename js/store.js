/* ==========================================================================
   store.js — game state, persistence (localStorage) and change events
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;

  var KEY_OWNED = 'gf_owned';
  var KEY_SEEN = 'gf_seen';
  var KEY_TRIED = 'gf_tried';
  var KEY_VERSION = 'gf_version';

  /* Bump this whenever the recipe graph changes in a way that invalidates a
     saved collection: the first load after the bump starts from scratch. */
  var SAVE_VERSION = '3';

  /* ---------- storage (never throws: private mode, quota, file://) ---------- */
  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* storage unavailable — the game still works for this session */
    }
  }

  /* ---------- save versioning ---------- */
  var wasReset = false;
  (function migrate() {
    var stored = null;
    try { stored = localStorage.getItem(KEY_VERSION); } catch (e) {}
    if (stored === SAVE_VERSION) return;
    try {
      localStorage.removeItem(KEY_OWNED);
      localStorage.removeItem(KEY_SEEN);
      localStorage.removeItem(KEY_TRIED);
      localStorage.setItem(KEY_VERSION, SAVE_VERSION);
    } catch (e) { /* ignore */ }
    wasReset = !!stored;         // only announce a reset when there was a save
  })();

  /* ---------- state ---------- */
  var owned = new Set(
    (readJSON(KEY_OWNED, null) || C.STARTERS).filter(function (id) { return !!C.BY[id]; })
  );
  var seenNew = new Set(readJSON(KEY_SEEN, []));
  var triedPairs = new Set(readJSON(KEY_TRIED, []));

  var slotA = null;
  var slotB = null;
  var lastSlot = 'A';       // most recently filled slot

  var listeners = {};

  function on(evt, fn) {
    (listeners[evt] = listeners[evt] || []).push(fn);
  }
  function emit(evt, payload) {
    (listeners[evt] || []).forEach(function (fn) { fn(payload); });
  }

  function save() {
    writeJSON(KEY_OWNED, Array.from(owned));
    writeJSON(KEY_SEEN, Array.from(seenNew));
    writeJSON(KEY_TRIED, Array.from(triedPairs));
  }

  /* ---------- derived data ---------- */
  var craftableCache = null;
  function craftable() {
    if (!craftableCache) {
      craftableCache = C.RECIPES.filter(function (r) {
        return owned.has(r.a) && owned.has(r.b) && !owned.has(r.result);
      });
    }
    return craftableCache;
  }

  function has(id) { return owned.has(id); }
  function isFresh(id) { return owned.has(id) && !seenNew.has(id); }
  function ownedList() { return Array.from(owned); }

  /* ---------- slots ---------- */
  function getSlot(k) { return k === 'A' ? slotA : slotB; }
  function setSlot(k, id) {
    if (k === 'A') slotA = id; else slotB = id;
    if (id) lastSlot = k;
    emit('slots');
  }
  function clearSlots() {
    slotA = null;
    slotB = null;
    emit('slots');
  }
  /** Slot that should receive the next picked card. */
  function nextSlot() {
    if (!slotA) return 'A';
    if (!slotB) return 'B';
    return lastSlot === 'A' ? 'B' : 'A';   // both full: replace the older pick
  }
  /** Picker behaviour: tap a card to place it, tap again to also fill the other
      slot (a card may be combined with itself), tap a third time to clear it. */
  function toggleCard(id) {
    var inA = slotA === id, inB = slotB === id;
    if (inA && inB) { clearSlots(); return; }
    if (inA) { setSlot('B', id); return; }
    if (inB) { setSlot('A', id); return; }
    setSlot(nextSlot(), id);
  }

  /* ---------- actions ---------- */
  function fuse() {
    if (!slotA || !slotB) return { status: 'invalid' };

    var key = C.pairKey(slotA, slotB);
    var result = C.PAIR[key];

    if (!result) {
      triedPairs.add(key);
      save();
      emit('tried');
      return { status: 'none' };
    }
    if (owned.has(result)) return { status: 'owned', id: result };

    owned.add(result);
    craftableCache = null;
    save();
    emit('owned', { id: result, added: true });
    return { status: 'ok', id: result };
  }

  function markSeen(id) {
    if (!seenNew.has(id)) {
      seenNew.add(id);
      save();
      emit('seen', id);
    }
  }

  function reset() {
    owned = new Set(C.STARTERS);
    seenNew = new Set();
    triedPairs = new Set();
    slotA = null;
    slotB = null;
    craftableCache = null;
    save();
    emit('owned', { reset: true });
    emit('slots');
  }

  GF.store = {
    on: on,
    wasReset: wasReset,
    has: has,
    isFresh: isFresh,
    ownedList: ownedList,
    ownedCount: function () { return owned.size; },
    triedCount: function () { return triedPairs.size; },
    craftable: craftable,
    getSlot: getSlot,
    setSlot: setSlot,
    clearSlots: clearSlots,
    nextSlot: nextSlot,
    toggleCard: toggleCard,
    fuse: fuse,
    markSeen: markSeen,
    reset: reset
  };
})();
