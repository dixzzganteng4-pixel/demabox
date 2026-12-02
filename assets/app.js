(function () {
  'use strict';
  var P = window.__MB.prefix, DATA = null;
  try { DATA = JSON.parse(document.getElementById('catalog-data').textContent); } catch (e) {}
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); };
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var MY_KEY = 'mb_mylist', CONT_KEY = 'mb_continue';
  var LIST = { get:function(){ return store.get(MY_KEY); }, set:function(v){ store.set(MY_KEY,v); } };
  var CONT = { get:function(){ return store.get(CONT_KEY); }, set:function(v){ store.set(CONT_KEY,v); } };

  /* NAV */
  var nav = $('#nav');
  function navScroll() { nav.classList.toggle('solid', window.scrollY > 40); }
  window.addEventListener('scroll', navScroll, { passive:true }); navScroll();
  var drawer = $('#drawer');
  $('#menu-open').addEventListener('click', function () { drawer.classList.add('open'); });
  $('#drawer-close').addEventListener('click', function () { drawer.classList.remove('open'); });
  $$('#drawer a').forEach(function (a) { a.addEventListener('click', function () { drawer.classList.remove('open'); }); });

  /* SEARCH */
  var ov = $('#search-overlay'), input = $('#search-input'), body = $('#search-body'), timer;
  $('#search-open').addEventListener('click', function () { ov.classList.add('open'); setTimeout(function () { input.focus(); }, 120); });
  $('#search-close').addEventListener('click', function () { ov.classList.remove('open'); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      ov.classList.remove('open');
      $('#modal').classList.remove('open');
      drawer.classList.remove('open');
      var pm = $('#player-menu'); if (pm) pm.hidden = true;
    }
  });
  input.addEventListener('input', function () {
    clearTimeout(timer); var q = input.value.trim();
    if (!q) { body.innerHTML = '<p class="search-hint">Mulai ketik untuk mencari…</p>'; return; }
    body.innerHTML = '<p class="search-hint">Mencari…</p>';
    timer = setTimeout(function () {
      fetch(P + '/api/search?q=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (j) {
        var items = (j.items || []).slice(0, 20);
        body.innerHTML = items.length ? items.map(function (x, i) {
          var poster = x.poster || (DATA && DATA.rows.reduce(function (a, r) { var f = r.items.find(function (y) { return y.id === x.id; }); return f && f.poster ? f.poster : a; }, '')) || P + '/assets/no-poster.svg';
          return '<div class="search-item" data-i="' + i + '" data-path="' + esc(x.path) + '" data-id="' + esc(x.id) + '" data-backdrop="' + esc(x.backdrop || poster) + '" data-rating="' + esc(x.rating || '') + '" data-year="' + esc(x.year || '') + '" data-genre="' + esc(x.genre || '') + '"><img loading="lazy" src="' + esc(poster) + '" alt="" onerror="this.onerror=null;this.src=\'' + P + '/assets/no-poster.svg\'"><div><div class="si-title">' + esc(x.word) + '</div><div class="si-sub">' + esc(x.title || 'DemaBox') + '</div></div></div>';
        }).join('') : '<p class="search-hint">Tidak ada hasil.</p>';
        $$('.search-item', body).forEach(function (el, i) { el.addEventListener('click', function () {
          ov.classList.remove('open'); var it = items[i];
          if (it && it.path) openDetail({ id:it.id, path:it.path, title:it.title||it.word, poster:it.poster, backdrop:it.backdrop, rating:it.rating, year:it.year, genre:it.genre });
        }); });
      }).catch(function () { body.innerHTML = '<p class="search-hint">Gagal memuat.</p>'; });
    }, 250);
  });

  /* HERO */
  var slides = $$('.hero-slide'), dots = $$('.hero-dots .dot'), hi = 0, heroTimer;
  function goSlide(i) {
    if (!slides.length) return;
    hi = (i + slides.length) % slides.length;
    slides.forEach(function (s, n) { s.classList.toggle('active', n === hi); });
    dots.forEach(function (d, n) { d.classList.toggle('active', n === hi); });
  }
  function startHero() { clearInterval(heroTimer); heroTimer = setInterval(function () { goSlide(hi + 1); }, 8000); }
  dots.forEach(function (d) { d.addEventListener('click', function () { goSlide(+d.dataset.i); startHero(); }); });
  var hero = $('#hero');
  if (hero) { hero.addEventListener('mouseenter', function () { clearInterval(heroTimer); }); hero.addEventListener('mouseleave', startHero); hero.addEventListener('touchstart', function () { clearInterval(heroTimer); }, { passive:true }); startHero(); }

  /* CARD / ROW RENDER */
  function metaLine(x) { return '<span class="card-meta"><b>★ ' + esc(x.rating || '—') + '</b><span>' + esc(String(x.year || '').slice(0,4)) + '</span><span>' + esc(String(x.genre || '').split(',').slice(0,2).join(' / ')) + '</span></span>'; }
  function cardHTML(x) {
    var inList = LIST.get().some(function (y) { return y.id === x.id; });
    var pct = (x.duration && x.time) ? Math.min(100, Math.round((x.time / x.duration) * 100)) : 0;
    var progBar = pct > 1 ? '<div class="card-progress"><i style="width:' + pct + '%"></i></div>' : '';
    return '<article class="card" data-id="' + esc(x.id) + '" data-path="' + esc(x.path) + '" data-title="' + esc(x.title) + '" data-poster="' + esc(x.poster) + '" data-backdrop="' + esc(x.backdrop) + '" data-year="' + esc(x.year) + '" data-rating="' + esc(x.rating) + '" data-genre="' + esc(x.genre) + '">'
      + '<div class="card-media"><img loading="lazy" decoding="async" src="' + esc(x.poster) + '" alt="" onerror="this.style.display=\'none\';this.parentNode.insertAdjacentHTML(\'beforeend\',\'<span class=fallback>D</span>\')">' + progBar + '</div>'
      + '<div class="card-overlay"><div class="card-actions"><button class="mini play" title="Putar">▶</button><button class="mini list' + (inList ? ' added' : '') + '" title="My List">' + (inList ? '✓' : '＋') + '</button></div><h3 class="card-title">' + esc(x.title) + '</h3>' + metaLine(x) + '</div></article>';
  }
  function bindCards(track) {
    $$('.card', track).forEach(function (card) {
      var img = $('img', card);
      if (img) { if (img.complete) card.classList.add('loaded'); else { img.addEventListener('load', function () { card.classList.add('loaded'); }); img.addEventListener('error', function () { card.classList.add('loaded'); }); } }
      card.addEventListener('click', function (e) {
        if (e.target.closest('.mini.play')) { e.stopPropagation(); var x = getData(card); addContinue(x); location.href = P + '/play?id=' + encodeURIComponent(x.id) + '&se=1&ep=1&path=' + encodeURIComponent(x.path); return; }
        if (e.target.closest('.mini.list')) { e.stopPropagation(); toggleList(getData(card), card); return; }
        openDetail(getData(card));
      });
    });
  }
  function getData(card) { return { id:card.dataset.id, path:card.dataset.path, title:card.dataset.title, poster:card.dataset.poster, backdrop:card.dataset.backdrop, year:card.dataset.year, rating:card.dataset.rating, genre:card.dataset.genre }; }
  function fillRow(section, items) {
    var track = $('.row-track', section);
    $('.skeleton-track', track) && $('.skeleton-track', track).remove();
    $('.empty-track', track) && $('.empty-track', track).remove();
    if (!items || !items.length) { track.insertAdjacentHTML('afterbegin', '<div class="empty-track">Belum ada judul.</div>'); return; }
    track.insertAdjacentHTML('afterbegin', '<div class="track">' + items.map(cardHTML).join('') + '</div>');
    var t = $('.track', track); bindCards(t);
    $$('.arrow', track).forEach(function (b) { b.addEventListener('click', function () { t.scrollBy({ left: (+b.dataset.dir || 1) * t.clientWidth * 0.85, behavior:'smooth' }); }); });
  }
  function openDetail(x) {
    var m = $('#modal'), c = $('#modal-card');
    var inList = LIST.get().some(function (y) { return y.id === x.id; });
    c.innerHTML = '<div class="modal-art" style="background-image:url(\'' + esc(x.backdrop || x.poster) + '\')"><button class="modal-close">✕</button></div><div class="modal-info"><h2>' + esc(x.title) + '</h2><div class="hero-meta"><span class="score">★ ' + esc(x.rating || '—') + '</span><span>' + esc(String(x.year||'').slice(0,4)) + '</span><span>' + esc(x.genre) + '</span></div><div class="modal-actions"><a class="btn-primary" href="' + P + '/detail?path=' + encodeURIComponent(x.path) + '">▶ Detail & Nonton</a><button class="btn-ghost list' + (inList ? ' added' : '') + '">' + (inList ? '✓ Di My List' : '＋ My List') + '</button></div><p class="modal-desc">' + esc((x.description || '') + ' Tersedia dalam berbagai resolusi & subtitle di DemaBox.') + '</p></div>';
    m.classList.add('open');
    $('.modal-close', c).addEventListener('click', function () { m.classList.remove('open'); });
    $('.btn-ghost.list', c).addEventListener('click', function () { toggleList(x, null); m.classList.remove('open'); });
  }
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') this.classList.remove('open'); });
  function toggleList(x, card) {
    var l = LIST.get(), i = l.findIndex(function (y) { return y.id === x.id; });
    if (i >= 0) l.splice(i, 1); else l.push(x);
    LIST.set(l);
    if (card) { var b = $('.mini.list', card); if (b) { b.textContent = i >= 0 ? '＋' : '✓'; b.classList.toggle('added', i < 0); } }
    var mr = $('#row-mylist'); if (mr) fillRow(mr, l);
  }
  function addContinue(x) {
    if (!x || !x.id) return;
    var existing = CONT.get().find(function (y) { return y.id === x.id; }) || {};
    var item = Object.assign({}, existing, x);
    var c = CONT.get().filter(function (y) { return y.id !== x.id; });
    c.unshift(item);
    CONT.set(c.slice(0, 12));
    var cr = $('#row-continue'); if (cr) fillRow(cr, c.slice(0, 12));
  }

  /* LAZY ROW RENDER */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var el = en.target, id = el.dataset.row;
      if (el.dataset.done) return; el.dataset.done = '1';
      if (id === 'mylist') fillRow(el, LIST.get());
      else if (id === 'continue') fillRow(el, CONT.get());
      else if (DATA) { var r = DATA.rows.find(function (x) { return x.id === id; }); fillRow(el, r ? r.items : []); }
      io.unobserve(el);
    });
  }, { rootMargin:'400px 0px' });
  $$('.row').forEach(function (r) { io.observe(r); });

  /* GENRE */
  $$('.genre-chip').forEach(function (b) { b.addEventListener('click', function () {
    $$('.genre-chip').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active');
    var g = b.dataset.genre, target = $('#row-' + ({ 'sci-fi':'scifi' }[g] || g));
    if (target) target.scrollIntoView({ behavior:'smooth', block:'start' });
    else $('#row-popular').scrollIntoView({ behavior:'smooth', block:'start' });
  }); });

  /* CUSTOM PLAYER: SKIP +/-10S, FULLSCREEN AUTO-LANDSCAPE 16:9, 5S CONTROLS, SOLID 3-DOTS POPUP */
  function initPlayer() {
    var wrap = $('#mb-player');
    var stage = $('#player-stage');
    var video = $('#mb-video');
    if (!wrap || !video) return;

    var cfg = { streams: [], subs: [], meta: null };
    try { cfg = JSON.parse($('#player-config').textContent); } catch (e) {}

    var centerBtn = $('#center-play-btn');
    var rewBtn = $('#pc-rew');
    var fwdBtn = $('#pc-fwd');
    var skipToast = $('#skip-toast');
    var dotsWrap = $('#pc-dots-wrap');
    var dotsBtn = $('#player-dots-btn');
    var menu = $('#player-menu');
    var pmMain = $('#pm-main');
    var panels = {
      quality: $('#pm-panel-quality'),
      sub: $('#pm-panel-sub'),
      sleep: $('#pm-panel-sleep'),
      speed: $('#pm-panel-speed')
    };

    var curEl = $('#pc-cur');
    var durEl = $('#pc-dur');
    var muteBtn = $('#pc-mute');
    var fsBtn = $('#pc-fs');
    var seekWrap = $('#pc-seek-wrap');
    var seekFill = $('#pc-seek-fill');
    var seekBuf = $('#pc-seek-buf');
    var seekThumb = $('#pc-seek-thumb');
    var dlLink = $('#pm-download');
    var pipBtn = $('#pm-pip');

    var curQualityIdx = 0;
    var curSubIdx = -1;
    var curSpeed = 1;
    var sleepState = { mode: 'off', endAt: 0, timerId: null, origVol: 1 };
    var idleTimer = null;
    var toastTimer = null;

    function fmtTime(sec) {
      if (!isFinite(sec) || sec < 0) return '0:00';
      sec = Math.floor(sec);
      var h = Math.floor(sec / 3600);
      var m = Math.floor((sec % 3600) / 60);
      var s = sec % 60;
      if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      return m + ':' + String(s).padStart(2, '0');
    }

    function showControls(autoHide) {
      wrap.classList.remove('idle');
      clearTimeout(idleTimer);
      if (autoHide !== false && !video.paused && (!menu || menu.hidden)) {
        idleTimer = setTimeout(function () {
          if (!video.paused && (!menu || menu.hidden)) {
            wrap.classList.add('idle');
          }
        }, 5000);
      }
    }

    function closeMenu() {
      if (menu) menu.hidden = true;
      showMainPanel();
    }

    function showMainPanel() {
      if (pmMain) pmMain.hidden = false;
      Object.keys(panels).forEach(function (k) { if (panels[k]) panels[k].hidden = true; });
    }

    function openSubPanel(name) {
      if (pmMain) pmMain.hidden = true;
      Object.keys(panels).forEach(function (k) { if (panels[k]) panels[k].hidden = (k !== name); });
    }

    function showSkipToast(text) {
      if (!skipToast) return;
      skipToast.textContent = text;
      skipToast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { skipToast.hidden = true; }, 750);
    }

    function skipBy(delta) {
      if (!video.duration || !isFinite(video.duration)) return;
      video.currentTime = Math.max(0, Math.min(video.duration, (video.currentTime || 0) + delta));
      updateSeekUI((video.currentTime / video.duration) * 100);
      if (curEl) curEl.textContent = fmtTime(video.currentTime);
      showSkipToast(delta > 0 ? '+10 detik ↻' : '↺ -10 detik');
      showControls(true);
    }

    if (rewBtn) {
      rewBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        skipBy(-10);
      });
    }
    if (fwdBtn) {
      fwdBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        skipBy(10);
      });
    }

    function syncPlayState() {
      if (centerBtn) centerBtn.textContent = video.paused ? '▶' : '❚❚';
      wrap.classList.toggle('paused', video.paused);
      if (video.paused) showControls(false);
    }

    function togglePlay() {
      if (video.paused) {
        if (video.muted) video.muted = false;
        video.play().catch(function () {});
      } else {
        video.pause();
      }
      syncMuteState();
    }

    if (centerBtn) {
      centerBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (menu && !menu.hidden) { closeMenu(); return; }
        togglePlay();
        showControls(true);
      });
    }

    // Tap & Double-tap di area video (single tap TIDAK pause video, double-tap kiri/kanan skip +/-10s)
    var lastTapTime = 0;
    var singleTapTimer = null;

    stage.addEventListener('click', function (e) {
      if (e.target.closest('.player-controls') || e.target.closest('.center-controls') || e.target.closest('.sleep-badge') || e.target.closest('.next-ep-overlay')) {
        return;
      }
      if (menu && !menu.hidden) {
        closeMenu();
        showControls(true);
        return;
      }
      var now = Date.now();
      var rect = stage.getBoundingClientRect();
      var relX = (e.clientX - rect.left) / rect.width;

      if (now - lastTapTime < 280) {
        clearTimeout(singleTapTimer);
        lastTapTime = 0;
        if (relX < 0.4) skipBy(-10);
        else if (relX > 0.6) skipBy(10);
        return;
      }
      lastTapTime = now;

      singleTapTimer = setTimeout(function () {
        if (wrap.classList.contains('idle')) {
          showControls(true);
        } else if (!video.paused) {
          clearTimeout(idleTimer);
          wrap.classList.add('idle');
        } else {
          showControls(false);
        }
      }, 240);
    });

    if (dotsBtn && menu) {
      dotsBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var willOpen = menu.hidden;
        if (willOpen) {
          showMainPanel();
          menu.hidden = false;
          clearTimeout(idleTimer);
          wrap.classList.remove('idle');
        } else {
          closeMenu();
          showControls(true);
        }
      });

      menu.addEventListener('click', function (e) {
        e.stopPropagation();
      });
    }

    document.addEventListener('click', function (e) {
      if (menu && !menu.hidden && dotsWrap && !dotsWrap.contains(e.target)) {
        closeMenu();
        showControls(true);
      }
    });

    $$('.pm-item[data-panel]', menu).forEach(function (btn) {
      btn.addEventListener('click', function () {
        openSubPanel(btn.dataset.panel);
      });
    });
    $$('.pm-back[data-back]', menu).forEach(function (btn) {
      btn.addEventListener('click', function () {
        showMainPanel();
      });
    });

    function syncMuteState() {
      if (muteBtn) muteBtn.classList.toggle('muted', video.muted || video.volume === 0);
    }
    if (muteBtn) {
      muteBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        video.muted = !video.muted;
        if (!video.muted && video.volume === 0) video.volume = 1;
        syncMuteState();
        showControls(true);
      });
    }

    // Fullscreen Auto-Landscape 16:9
    function lockLandscape() {
      try {
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(function () {});
        }
      } catch (e) {}
    }
    function unlockOrientation() {
      try {
        if (screen.orientation && screen.orientation.unlock) {
          screen.orientation.unlock();
        }
      } catch (e) {}
    }
    document.addEventListener('fullscreenchange', function () {
      if (document.fullscreenElement) lockLandscape();
      else unlockOrientation();
    });
    document.addEventListener('webkitfullscreenchange', function () {
      if (document.webkitFullscreenElement) lockLandscape();
      else unlockOrientation();
    });

    if (fsBtn) {
      fsBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var isFs = document.fullscreenElement || document.webkitFullscreenElement;
        if (isFs) {
          unlockOrientation();
          (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
        } else if (stage.requestFullscreen) {
          stage.requestFullscreen().then(lockLandscape).catch(function () {});
        } else if (stage.webkitRequestFullscreen) {
          stage.webkitRequestFullscreen();
          lockLandscape();
        } else if (video.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
        }
        showControls(true);
      });
    }

    var seeking = false;
    function updateSeekUI(pct) {
      pct = Math.max(0, Math.min(100, pct));
      if (seekFill) seekFill.style.width = pct + '%';
      if (seekThumb) seekThumb.style.left = pct + '%';
    }
    function seekFromEvent(e) {
      if (!seekWrap || !video.duration || !isFinite(video.duration)) return;
      var rect = seekWrap.getBoundingClientRect();
      var clientX = e.touches && e.touches.length ? e.touches[0].clientX : e.clientX;
      var ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      updateSeekUI(ratio * 100);
      video.currentTime = ratio * video.duration;
      if (curEl) curEl.textContent = fmtTime(video.currentTime);
    }
    if (seekWrap) {
      seekWrap.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
        seeking = true;
        seekFromEvent(e);
        showControls(true);
      });
      window.addEventListener('pointermove', function (e) {
        if (seeking) seekFromEvent(e);
      });
      window.addEventListener('pointerup', function () {
        seeking = false;
      });
    }

    video.addEventListener('loadedmetadata', function () {
      if (durEl) durEl.textContent = fmtTime(video.duration);
      syncMuteState();
      syncPlayState();
    });
    video.addEventListener('progress', function () {
      if (seekBuf && video.duration && video.buffered.length) {
        var end = video.buffered.end(video.buffered.length - 1);
        seekBuf.style.width = Math.min(100, (end / video.duration) * 100) + '%';
      }
    });
    video.addEventListener('play', function () { syncPlayState(); showControls(true); });
    video.addEventListener('pause', function () { syncPlayState(); saveWatchProgress(); });
    video.addEventListener('volumechange', syncMuteState);

    // 1. QUALITY SWITCHER
    function renderQualityList() {
      var listEl = $('#pm-list-quality');
      var valEl = $('#pm-val-quality');
      if (!listEl) return;
      var streams = cfg.streams || [];
      if (!streams.length) {
        listEl.innerHTML = '<div class="pm-empty">Hanya 1 sumber tersedia</div>';
        return;
      }
      if (valEl) valEl.textContent = streams[curQualityIdx].quality + ' ›';
      listEl.innerHTML = streams.map(function (s, idx) {
        return '<button type="button" class="pm-opt' + (idx === curQualityIdx ? ' active' : '') + '" data-q="' + idx + '">'
          + '<span>' + esc(s.quality) + '</span>' + (idx === curQualityIdx ? '<b>✓</b>' : '') + '</button>';
      }).join('');

      $$('.pm-opt[data-q]', listEl).forEach(function (opt) {
        opt.addEventListener('click', function () {
          var idx = Number(opt.dataset.q);
          if (idx === curQualityIdx || !streams[idx]) { closeMenu(); return; }
          var prevTime = video.currentTime || 0;
          var wasPaused = video.paused;
          curQualityIdx = idx;
          video.src = streams[idx].src;
          if (dlLink) dlLink.href = streams[idx].src + (streams[idx].src.indexOf('?') >= 0 ? '&dl=1' : '');
          video.load();
          video.addEventListener('loadedmetadata', function onMeta() {
            video.removeEventListener('loadedmetadata', onMeta);
            video.playbackRate = curSpeed;
            if (prevTime > 0 && isFinite(video.duration)) {
              video.currentTime = Math.min(prevTime, Math.max(0, video.duration - 1));
            }
            applySubtitleTrack(curSubIdx);
            if (!wasPaused) video.play().catch(function () {});
          });
          var footLeft = $('#player-foot-left');
          if (footLeft) {
            footLeft.textContent = footLeft.textContent.replace(/\b\d{3,4}p\b/i, streams[idx].quality);
          }
          renderQualityList();
          closeMenu();
          showControls(true);
        });
      });
    }

    // 2. SUBTITLE SWITCHER
    function applySubtitleTrack(idx) {
      curSubIdx = idx;
      var tracks = video.textTracks;
      if (!tracks) return;
      for (var i = 0; i < tracks.length; i++) {
        tracks[i].mode = (i === idx) ? 'showing' : 'disabled';
      }
    }

    function renderSubList() {
      var listEl = $('#pm-list-sub');
      var valEl = $('#pm-val-sub');
      if (!listEl) return;
      var subs = cfg.subs || [];
      if (!subs.length) {
        listEl.innerHTML = '<div class="pm-empty">Subtitle tidak tersedia</div>';
        if (valEl) valEl.textContent = 'Tidak ada ›';
        return;
      }
      if (curSubIdx === -1 && video.textTracks) {
        for (var i = 0; i < video.textTracks.length; i++) {
          if (video.textTracks[i].mode === 'showing') { curSubIdx = i; break; }
        }
      }
      if (valEl) valEl.textContent = (curSubIdx >= 0 && subs[curSubIdx] ? subs[curSubIdx].label : 'Mati') + ' ›';

      var html = '<button type="button" class="pm-opt' + (curSubIdx === -1 ? ' active' : '') + '" data-sub="-1"><span>Mati (Off)</span>' + (curSubIdx === -1 ? '<b>✓</b>' : '') + '</button>';
      html += subs.map(function (s, idx) {
        return '<button type="button" class="pm-opt' + (idx === curSubIdx ? ' active' : '') + '" data-sub="' + idx + '">'
          + '<span>' + esc(s.label) + '</span>' + (idx === curSubIdx ? '<b>✓</b>' : '') + '</button>';
      }).join('');
      listEl.innerHTML = html;

      $$('.pm-opt[data-sub]', listEl).forEach(function (opt) {
        opt.addEventListener('click', function () {
          var idx = Number(opt.dataset.sub);
          applySubtitleTrack(idx);
          renderSubList();
          closeMenu();
          showControls(true);
        });
      });
    }

    // 3. SLEEP TIMER
    var sleepOptions = [
      { id: 'off', label: 'Mati (Off)', mins: 0 },
      { id: '15', label: '15 Menit', mins: 15 },
      { id: '30', label: '30 Menit', mins: 30 },
      { id: '45', label: '45 Menit', mins: 45 },
      { id: '60', label: '1 Jam (60 Menit)', mins: 60 },
      { id: 'end', label: 'Akhir Episode', mins: -1 }
    ];

    function fmtCountdown(sec) {
      var m = Math.floor(sec / 60);
      var s = sec % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function clearSleepTimer() {
      if (sleepState.timerId) {
        clearInterval(sleepState.timerId);
        sleepState.timerId = null;
      }
      if (sleepState.origVol != null && video.volume < sleepState.origVol) {
        video.volume = sleepState.origVol;
      }
      sleepState.mode = 'off';
      sleepState.endAt = 0;
      var badge = $('#sleep-badge');
      if (badge) badge.hidden = true;
    }

    function setSleepTimer(optId) {
      clearSleepTimer();
      var opt = sleepOptions.find(function (o) { return o.id === optId; }) || sleepOptions[0];
      sleepState.mode = opt.id;
      var badge = $('#sleep-badge');
      var text = $('#sleep-text');

      if (opt.id === 'off') {
        renderSleepList();
        return;
      }

      if (opt.id === 'end') {
        if (badge && text) {
          text.textContent = 'Akhir Episode';
          badge.hidden = false;
        }
        renderSleepList();
        return;
      }

      sleepState.origVol = video.volume || 1;
      sleepState.endAt = Date.now() + opt.mins * 60 * 1000;
      if (badge && text) {
        text.textContent = fmtCountdown(opt.mins * 60);
        badge.hidden = false;
      }

      sleepState.timerId = setInterval(function () {
        var remMs = sleepState.endAt - Date.now();
        var remSec = Math.max(0, Math.ceil(remMs / 1000));
        if (text) text.textContent = fmtCountdown(remSec);

        if (remSec <= 10 && remSec > 0 && !video.paused) {
          video.volume = Math.max(0.05, (remSec / 10) * sleepState.origVol);
        }

        if (remSec <= 0) {
          saveWatchProgress();
          video.pause();
          video.volume = sleepState.origVol;
          clearSleepTimer();
          renderSleepList();
        }
      }, 1000);

      renderSleepList();
    }

    function renderSleepList() {
      var listEl = $('#pm-list-sleep');
      var valEl = $('#pm-val-sleep');
      if (!listEl) return;
      var curOpt = sleepOptions.find(function (o) { return o.id === sleepState.mode; }) || sleepOptions[0];
      if (valEl) valEl.textContent = (curOpt.id === 'off' ? 'Off' : curOpt.label) + ' ›';

      listEl.innerHTML = sleepOptions.map(function (o) {
        var active = o.id === sleepState.mode;
        return '<button type="button" class="pm-opt' + (active ? ' active' : '') + '" data-sleep="' + o.id + '">'
          + '<span>' + esc(o.label) + '</span>' + (active ? '<b>✓</b>' : '') + '</button>';
      }).join('');

      $$('.pm-opt[data-sleep]', listEl).forEach(function (opt) {
        opt.addEventListener('click', function () {
          setSleepTimer(opt.dataset.sleep);
          closeMenu();
          showControls(true);
        });
      });
    }

    var sleepBadge = $('#sleep-badge');
    if (sleepBadge) {
      sleepBadge.addEventListener('click', function (e) {
        e.stopPropagation();
        openSubPanel('sleep');
        menu.hidden = false;
        clearTimeout(idleTimer);
        wrap.classList.remove('idle');
      });
    }

    // 4. PLAYBACK SPEED & PIP
    var speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
    function renderSpeedList() {
      var listEl = $('#pm-list-speed');
      var valEl = $('#pm-val-speed');
      if (!listEl) return;
      if (valEl) valEl.textContent = (curSpeed === 1 ? 'Normal' : curSpeed + 'x') + ' ›';
      listEl.innerHTML = speeds.map(function (sp) {
        var active = sp === curSpeed;
        return '<button type="button" class="pm-opt' + (active ? ' active' : '') + '" data-sp="' + sp + '">'
          + '<span>' + (sp === 1 ? 'Normal (1x)' : sp + 'x') + '</span>' + (active ? '<b>✓</b>' : '') + '</button>';
      }).join('');
      $$('.pm-opt[data-sp]', listEl).forEach(function (opt) {
        opt.addEventListener('click', function () {
          curSpeed = Number(opt.dataset.sp) || 1;
          video.playbackRate = curSpeed;
          renderSpeedList();
          closeMenu();
          showControls(true);
        });
      });
    }

    if (pipBtn) {
      pipBtn.addEventListener('click', function () {
        closeMenu();
        if (document.pictureInPictureElement) {
          document.exitPictureInPicture().catch(function () {});
        } else if (video.requestPictureInPicture) {
          video.requestPictureInPicture().catch(function () {});
        }
      });
    }

    // 5. RESUME TIMESTAMP & CONTINUE WATCHING
    function saveWatchProgress() {
      var m = cfg.meta;
      if (!m || !m.id || !video.duration || !isFinite(video.duration)) return;
      var cur = Math.floor(video.currentTime || 0);
      var dur = Math.floor(video.duration || 0);
      if (cur < 5) return;
      addContinue({
        id: m.id, path: m.path, title: m.title, poster: m.poster, backdrop: m.backdrop,
        year: m.year, rating: m.rating, genre: m.genre,
        se: m.se, ep: m.ep, time: cur, duration: dur
      });
    }

    if (cfg.meta && cfg.meta.id) {
      var saved = CONT.get().find(function (y) {
        return y.id === cfg.meta.id && Number(y.se || 0) === Number(cfg.meta.se || 0) && Number(y.ep || 1) === Number(cfg.meta.ep || 1);
      });
      if (saved && saved.time > 10) {
        video.addEventListener('loadedmetadata', function onResume() {
          video.removeEventListener('loadedmetadata', onResume);
          if (saved.time < (video.duration - 15)) {
            video.currentTime = saved.time;
          }
        });
      }
    }

    var lastSave = 0;
    video.addEventListener('timeupdate', function () {
      if (!seeking && video.duration && isFinite(video.duration)) {
        updateSeekUI((video.currentTime / video.duration) * 100);
        if (curEl) curEl.textContent = fmtTime(video.currentTime);
        if (durEl) durEl.textContent = fmtTime(video.duration);
      }
      var now = Date.now();
      if (now - lastSave > 5000) {
        lastSave = now;
        saveWatchProgress();
      }
    });

    // 6. AUTO-NEXT EPISODE (RESPECTS SLEEP TIMER 'END')
    var nextOverlay = $('#next-ep-overlay');
    var nextSecEl = $('#next-ep-sec');
    var nextTimer = null;

    video.addEventListener('ended', function () {
      saveWatchProgress();
      syncPlayState();
      if (sleepState.mode === 'end') {
        clearSleepTimer();
        renderSleepList();
        return;
      }
      if (cfg.meta && cfg.meta.nextUrl && nextOverlay && nextSecEl) {
        var sec = 5;
        nextSecEl.textContent = String(sec);
        nextOverlay.hidden = false;
        nextTimer = setInterval(function () {
          sec--;
          nextSecEl.textContent = String(Math.max(0, sec));
          if (sec <= 0) {
            clearInterval(nextTimer);
            location.href = cfg.meta.nextUrl;
          }
        }, 1000);
      }
    });

    if ($('#next-ep-now')) {
      $('#next-ep-now').addEventListener('click', function () {
        clearInterval(nextTimer);
        if (cfg.meta && cfg.meta.nextUrl) location.href = cfg.meta.nextUrl;
      });
    }
    if ($('#next-ep-cancel')) {
      $('#next-ep-cancel').addEventListener('click', function () {
        clearInterval(nextTimer);
        if (nextOverlay) nextOverlay.hidden = true;
      });
    }

    syncPlayState();
    syncMuteState();
    renderQualityList();
    renderSubList();
    renderSleepList();
    renderSpeedList();
  }

  initPlayer();
})();
