/* ==========================================================================
   modal.js — card detail dialog (centered on desktop, bottom sheet on mobile)
   ========================================================================== */
(function () {
  'use strict';

  var GF = window.GF;
  var C = GF.core;
  var S = GF.store;
  var U = GF.ui;
  var $ = C.$, $$ = C.$$;

  var modal, video, img, note;
  var currentId = null;

  function statTile(label, value) {
    return (
      '<div class="stat-tile">' +
        '<div class="stat-tile__label">' + label + '</div>' +
        '<div class="stat-tile__value">' + C.esc(value) + '</div>' +
      '</div>'
    );
  }

  function rarityBadge(rarity) {
    return '<span class="badge badge--rarity" data-rarity="' + rarity + '">' + C.RARITY_EN[rarity] + '</span>';
  }

  function stopVideo() {
    try {
      video.pause();
      video.removeAttribute('src');
      video.innerHTML = '';
      video.load();
    } catch (e) { /* ignore */ }
  }

  function showStill() {
    if (!currentId) return;
    video.hidden = true;
    note.hidden = false;
    img.hidden = false;
    img.src = C.artUrl(currentId);
    img.alt = C.BY[currentId].name;
  }

  function open(id) {
    var c = C.BY[id];
    if (!c) return;
    currentId = id;
    S.markSeen(id);

    $('#mName').innerHTML =
      C.esc(c.name) + (C.faName(id) ? '<span class="fa">' + C.esc(C.faName(id)) + '</span>' : '');

    var tags = rarityBadge(c.rarity) +
      '<span class="badge badge--muted">' + C.esc(C.FACTION_EN[c.faction] || c.faction) + '</span>';
    if (c.category) tags += '<span class="badge badge--muted">' + C.esc(c.category) + '</span>';
    $('#mTags').innerHTML = tags;

    var stats = '';
    if (c.power && c.power !== '0') stats += statTile('Power', c.power);
    stats += statTile('Provision', c.provision || '—');
    stats += statTile('Type', 'Unit');
    $('#mStat').innerHTML = stats;

    var flavor = c.flavor || '';
    var flavorFa = C.faFlavor(id);
    $('#mFlavor').innerHTML = flavor
      ? '“' + C.esc(flavor) + '”' + (flavorFa ? '<span class="fa">' + C.esc(flavorFa) + '</span>' : '')
      : (flavorFa
          ? '<span class="fa">' + C.esc(flavorFa) + '</span>'
          : '<span style="color:var(--text-3)">No flavor text.</span>');

    /* voice lines: full list with texts, each playable; Persian line under the English */
    var vlist = GF.voice ? GF.voice.lines(id) : [];
    var voiceBox = $('#mVoice');
    var vlistEl = $('#mVoiceList');
    if (vlist.length) {
      voiceBox.hidden = false;
      $('#mVoicePlay').textContent = 'Play a random line (' + vlist.length + ')';
      vlistEl.textContent = '';
      vlist.forEach(function (line, i) {
        var fa = (window.GF_VOICES_FA && window.GF_VOICES_FA[id] && window.GF_VOICES_FA[id][i] && window.GF_VOICES_FA[id][i].fa) || '';
        var hasText = !!(line.t && line.t !== line.u.split('/').pop().replace('.mp3', ''));
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'voiceline';
        row.dataset.i = i;
        row.innerHTML =
          '<span class="voiceline__play" aria-hidden="true">' + C.icon('i-play') + '</span>' +
          '<span class="voiceline__texts">' +
            (hasText
              ? '<span class="voiceline__en" dir="ltr">' + C.esc(line.t) + '</span>' +
                (fa ? '<span class="voiceline__fa fa" dir="rtl" lang="fa">' + C.esc(fa) + '</span>' : '')
              : '<span class="voiceline__en voiceline__en--none" dir="ltr">(unscripted — no text available)</span>') +
          '</span>';
        row.addEventListener('click', function () {
          // highlight the row while it plays
          $$('.voiceline', vlistEl).forEach(function (r2) { r2.classList.remove('voiceline--active'); });
          row.classList.add('voiceline--active');
          GF.voice.playUrl(line.u, id, function () { row.classList.remove('voiceline--active'); });
        });
        vlistEl.appendChild(row);
      });
    } else {
      voiceBox.hidden = true;
    }

    var recipe = C.RESULT_OF[id];
    $('#mNote').innerHTML = recipe
      ? C.icon('i-flask', 'icon--sm') +
        '<span>Recipe: <b>' + C.esc(C.BY[recipe.a].name) + '</b> + <b>' + C.esc(C.BY[recipe.b].name) + '</b></span>' +
        (recipe.w ? '<span class="detail__why">' + C.esc(recipe.w) + '</span>' : '')
      : C.icon('i-sparkles', 'icon--sm') + '<span>Starter card — available from the beginning.</span>';

    /* lore: one English and one Persian paragraph, when the card has one */
    var lore = window.GF_LORE && window.GF_LORE[id];
    var loreBox = $('#mLore');
    if (lore && lore.en) {
      $('#mLoreEn').textContent = lore.en;
      var fa = $('#mLoreFa');
      fa.textContent = lore.fa || '';
      fa.hidden = !lore.fa;
      loreBox.hidden = false;
    } else {
      loreBox.hidden = true;
    }

    /* media: premium animation when available, still art otherwise */
    stopVideo();
    img.hidden = true;
    note.hidden = true;
    var ok = C.hasVideo(id) && C.setVideoSrc(video, id, showStill);
    if (ok) {
      video.hidden = false;
      var p = video.play();
      if (p && p.catch) p.catch(function () { /* autoplay blocked: poster + controls stay visible */ });
    } else {
      showStill();
    }
    if (GF.voice) GF.voice.chatterOff();

    $('#mUseA').textContent = S.getSlot('A') === id ? 'Remove from slot 1' : 'Place in slot 1';
    $('#mUseB').textContent = S.getSlot('B') === id ? 'Remove from slot 2' : 'Place in slot 2';

    U.openDialog(modal, { focus: '#modalClose' });
  }

  function close() {
    stopVideo();
    if (GF.voice) { GF.voice.stopAll(); GF.voice.chatterOn(); }
    U.closeDialog(modal);
  }

  function useSlot(k) {
    if (!currentId) return;
    if (S.getSlot(k) === currentId) S.setSlot(k, null);
    else S.setSlot(k, currentId);
    close();
    if (GF.app && GF.app.showView) GF.app.showView('workshop');
  }

  function init() {
    modal = $('#cardModal');
    video = $('#modalVideo');
    img = $('#modalImg');
    note = $('#noVideoNote');

    $('#modalClose').addEventListener('click', close);
    $('#mUseA').addEventListener('click', function () { useSlot('A'); });
    $('#mUseB').addEventListener('click', function () { useSlot('B'); });

    $('#mVoicePlay').addEventListener('click', function () {
      if (!currentId || !GF.voice) return;
      var list = GF.voice.lines(currentId);
      if (!list.length) return;
      var line = list[Math.floor(Math.random() * list.length)];
      GF.voice.playUrl(line.u, currentId, null);
    });
  }

  GF.cardModal = { init: init, open: open, close: close };
})();
