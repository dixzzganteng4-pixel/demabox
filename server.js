'use strict';
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), cp = require('child_process');
const PORT = Number(process.env.PORT || 3104), HOST = process.env.HOST || '0.0.0.0', PREFIX = (process.env.BASE_PATH === undefined ? '/demabox' : process.env.BASE_PATH).replace(/\/$/, ''), ROOT = __dirname;
const M = require('./demabox.js');
const CACHE = new Map(), V = '20261202i';

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function wrap(key, fn, ttl) { const h = CACHE.get(key); if (h && Date.now() - h.t < (ttl || 120000)) return h.v; const v = fn(); CACHE.set(key, { t: Date.now(), v }); if (CACHE.size > 300) CACHE.clear(); return v; }
async function cached(key, fn, ttl) { const h = CACHE.get(key); if (h && Date.now() - h.t < (ttl || 600000)) return h.v; const v = await fn(); CACHE.set(key, { t: Date.now(), v }); return v; }
function safeSrc(u) { try { const x = new URL(String(u || '')); if (!/^https?:$/.test(x.protocol)) return ''; if (!/(^|\.)(aoneroom\.com|moviebox\.xyz|hakunaymatata\.com)$/.test(x.hostname)) return ''; return x.href; } catch (e) { return ''; } }
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';

async function guestToken() {
  const key = 'mb_guest', h = CACHE.get(key);
  if (h && Date.now()-h.t < 3600000 && h.v) return h.v;
  let tok = '';
  try {
    const raw = await new Promise((resolve,reject) => cp.execFile('curl', ['-sS','-L','--compressed','--max-time','15','-A',UA,'-D','-','-o','/dev/null','-H','Referer: https://mzfi.me/','https://mzfi.me/wefeed-h5api-bff/home?host=themoviebox.xyz'], { encoding:'utf8', maxBuffer:1024*1024, timeout:20000 }, (err,out) => err ? reject(err) : resolve(out)));
    const m = raw.match(/^set-cookie:\s*token=([^;\r\n]+)/im); if (m) tok = m[1];
  } catch (e) {}
  CACHE.set(key,{t:Date.now(),v:tok}); return tok;
}

async function playFull(id, se, ep, pp) {
  const tok = await guestToken();
  if (!tok) throw new Error('guest token tidak tersedia');
  const ref = 'https://mzfi.me/spa/videoPlayPage/movies/' + encodeURIComponent(String(pp||'')) + '?id=' + encodeURIComponent(String(id||'')) + '&type=%2Fmovie%2Fdetail&detailSe=&detailEp=&lang=en';
  const q = new URLSearchParams({ subjectId:String(id||''), se:String(se||0), ep:String(ep||1), detailPath:String(pp||''), streamSignType:'1' });
  q.append('supportCodecs[h264]','1');
  const args = ['-sS','-L','--compressed','--max-time','25','-A',UA,'-H','Referer: '+ref,'-H','Authorization: Bearer '+tok,'-H','x-vip-restrict: 1','-H','x-no-high-risk-restrict: 0','-H','X-Client-Info: {"timezone":"Asia/Kuala_Lumpur"}','-H','X-Request-Lang: en','-H','X-Source: ','-H','Accept: application/json','-H','sec-ch-ua-platform: "Windows"','-H','sec-ch-ua: "Chromium";v="158", "Not.A/Brand";v="24", "Microsoft Edge";v="158"','-H','sec-ch-ua-mobile: ?0','-H','Sec-Fetch-Site: same-origin','-H','Sec-Fetch-Mode: cors','-H','Sec-Fetch-Dest: empty','https://mzfi.me/wefeed-h5api-bff/subject/play?'+q.toString()];
  const raw = await new Promise((resolve,reject) => cp.execFile('curl', args, { encoding:'utf8', maxBuffer:32*1024*1024, timeout:30000 }, (err,out,stderr) => err ? reject(new Error(stderr || err.message)) : resolve(out)));
  return JSON.parse(raw);
}

async function searchApi(q) {
  const tok = await guestToken();
  if (!tok || !q) return [];
  const key = 'search:'+q.toLowerCase();
  const h = CACHE.get(key); if (h && Date.now()-h.t < 300000) return h.v;
  try {
    const args = ['-sS','-L','--compressed','--max-time','25','-A',UA,'-H','Referer: https://mzfi.me/','-H','Authorization: Bearer '+tok,'-H','Content-Type: application/json','-H','x-vip-restrict: 1','-H','x-request-lang: en','-H','X-Client-Info: {"timezone":"Asia/Kuala_Lumpur"}','-X','POST','--data',JSON.stringify({ keyword:String(q), page:1, perPage:24, subjectType:0 }),'https://mzfi.me/wefeed-h5api-bff/subject/search'];
    const raw = await new Promise((resolve,reject) => cp.execFile('curl', args, { encoding:'utf8', maxBuffer:32*1024*1024, timeout:30000 }, (err,out,stderr) => err ? reject(new Error(stderr || err.message)) : resolve(out)));
    const r = JSON.parse(raw);
    const items = M.collect(r.data || {}).slice(0,24).map(x => ({ word:x.title, title:x.title, path:x.detailPath, id:x.id, poster:x.cover, backdrop:x.backdrop, rating:x.rating, year:x.year, genre:x.genre }));
    CACHE.set(key,{t:Date.now(),v:items}); return items;
  } catch (e) { return []; }
}

function videoProxy(req, res, u) {
  const rawSrc = u.searchParams.get('src');
  if (process.env.VERCEL && rawSrc && u.searchParams.get('dl') !== '1') {
    res.writeHead(302, { 'Location': rawSrc, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  let t; try { t = new URL(String(u.searchParams.get('src')||'')); } catch (e) { res.writeHead(400); res.end('bad src'); return; }
  if (!/\.hakunaymatata\.com$/.test(t.hostname)) { res.writeHead(403); res.end('host not allowed'); return; }
  const opts = { hostname:t.hostname, path:t.pathname+t.search, method:'GET', headers:{ 'Referer':'https://mzfi.me/', 'User-Agent':UA } };
  if (process.env.VERCEL && u.searchParams.get('dl') !== '1') {
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = m ? parseInt(m[1], 10) : 0;
    const reqEnd = (m && m[2]) ? parseInt(m[2], 10) : (start + 2621439);
    opts.headers.Range = 'bytes=' + start + '-' + Math.min(reqEnd, start + 2621439);
  } else if (req.headers.range) {
    opts.headers.Range = req.headers.range;
  }
  const up = https.get(opts, ur => {
    const h = { 'Content-Type': ur.headers['content-type'] || 'video/mp4', 'Accept-Ranges':'bytes', 'Cache-Control':'public,max-age=300', 'X-Content-Type-Options':'nosniff' };
    if (ur.headers['content-length']) h['Content-Length'] = ur.headers['content-length'];
    if (ur.headers['content-range']) h['Content-Range'] = ur.headers['content-range'];
    if (u.searchParams.get('dl') === '1') h['Content-Disposition'] = 'attachment; filename="demabox-video.mp4"';
    res.writeHead(ur.statusCode === 206 ? 206 : 200, h);
    ur.pipe(res);
  });
  up.on('error', e => { if (!res.headersSent) res.writeHead(502); res.end(String(e.message)); });
}

function subtitleProxy(req, res, u) {
  const src = safeSrc(u.searchParams.get('src'));
  if (!src) { res.writeHead(400); res.end('bad sub src'); return; }
  let t; try { t = new URL(src); } catch (e) { res.writeHead(400); res.end('bad url'); return; }
  const mod = t.protocol === 'https:' ? https : http;
  const up = mod.get({ hostname:t.hostname, path:t.pathname+t.search, method:'GET', headers:{ 'Referer':'https://mzfi.me/', 'User-Agent':UA } }, ur => {
    let raw = '';
    ur.setEncoding('utf8');
    ur.on('data', chunk => { raw += chunk; });
    ur.on('end', () => {
      let vtt = raw.replace(/^\uFEFF/, '').trim();
      if (!/^WEBVTT/i.test(vtt)) {
        vtt = 'WEBVTT\n\n' + vtt.replace(/\r\n/g, '\n').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
      }
      res.writeHead(200, { 'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': 'public,max-age=3600', 'Access-Control-Allow-Origin': '*' });
      res.end(vtt);
    });
  });
  up.on('error', e => { if (!res.headersSent) res.writeHead(502); res.end(String(e.message)); });
}

function pageTemplate() {
  return fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
}
function nav() {
  return `<header class="nav" id="nav"><div class="nav-inner"><a class="logo" href="${PREFIX}/"><img class="logo-img" src="${PREFIX}/assets/logo.jpg" alt="DEMABOX"><span class="logo-text">DEMA<span>BOX</span></span></a>`
    + `<nav class="nav-links"><a href="${PREFIX}/" class="active">Home</a><a href="#row-popular">Movies</a><a href="#row-trending">TV Shows</a><a href="#genre-strip">Categories</a><a href="#row-mylist">My List</a></nav>`
    + `<div class="nav-actions"><button class="icon-btn" id="search-open" aria-label="Cari"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></button><img class="avatar-img" src="${PREFIX}/assets/logo.jpg" alt="D"><button class="icon-btn menu-btn" id="menu-open" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button></div></div></header>`
    + `<div class="drawer" id="drawer"><button class="drawer-close" id="drawer-close">✕</button><a href="${PREFIX}/">Home</a><a href="#row-popular">Movies</a><a href="#row-trending">TV Shows</a><a href="#genre-strip">Categories</a><a href="#row-mylist">My List</a></div>`;
}
function searchOverlay() {
  return `<div class="search-overlay" id="search-overlay"><div class="search-top"><button class="back" id="search-close">←</button><div class="search-field"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="search-input" placeholder="Judul, genre, atau orang" autocomplete="off"></div></div><div class="search-body" id="search-body"><p class="search-hint">Mulai ketik untuk mencari…</p></div></div>`;
}
function layout(title, body, hero) {
  const vars = {
    TITLE: esc(title), PREFIX: PREFIX, VERSION: V,
    PREFIX_JSON: JSON.stringify(PREFIX), VERSION_JSON: JSON.stringify(V),
    NAV: nav(), MAIN_CLASS: hero ? 'has-hero' : '', BODY: body, SEARCH: searchOverlay()
  };
  return pageTemplate().replace(/\{\{(\w+)\}\}/g, (m, k) => Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m);
}

function mapPlayerStreams(streams) {
  return (streams || []).filter(x => x && x.url && !x.vipLocked).map(x => {
    const raw = safeSrc(x.url);
    if (!raw) return null;
    const isCdn = /hakunaymatata\.com/.test(new URL(raw).hostname);
    return {
      quality: String(x.resolutions || x.quality || 'HD') + (String(x.resolutions || '').endsWith('p') ? '' : 'p'),
      src: isCdn ? (PREFIX + '/video?src=' + encodeURIComponent(raw)) : raw,
      rawUrl: raw
    };
  }).filter(Boolean);
}

function mapPlayerSubs(subs) {
  return (subs || []).map(x => {
    const raw = safeSrc(x.url);
    if (!raw) return null;
    return {
      id: x.id,
      lang: x.lang || 'und',
      label: x.label || x.lang || 'Subtitle',
      src: PREFIX + '/subtitle?src=' + encodeURIComponent(raw)
    };
  }).filter(Boolean);
}

function playerMarkup(src, poster, footLeft, footRight, autoplay, opts) {
  opts = opts || {};
  const streams = opts.streams || [];
  const subs = opts.subs || [];
  const meta = opts.meta || null;
  const effectiveSrc = (streams.length ? streams[0].src : src) || '';
  if (!effectiveSrc) return '<p class="empty">Tidak ada sumber video yang bisa diputar.</p>';

  const tracksHtml = subs.map((s, i) => `<track kind="subtitles" srclang="${esc(s.lang)}" label="${esc(s.label)}" src="${esc(s.src)}"${i === 0 && /ind|id/i.test(s.lang + ' ' + s.label) ? ' default' : ''}>`).join('');
  const cfgJson = JSON.stringify({ streams, subs, meta }).replace(/</g, '\\u003c');

  return `<div class="player" id="mb-player">`
    + `<div class="player-stage" id="player-stage">`
    + `<video id="mb-video" playsinline${autoplay ? ' autoplay muted' : ''} preload="metadata" poster="${esc(poster||'')}" src="${esc(effectiveSrc)}">${tracksHtml}</video>`
    + `<div class="sleep-badge" id="sleep-badge" hidden>⏳ <span id="sleep-text"></span></div>`
    + `<div class="center-controls" id="center-controls"><button type="button" class="skip-btn" id="pc-rew" aria-label="Mundur 10 detik">↺<span>10s</span></button><button type="button" class="center-play-btn" id="center-play-btn" aria-label="Putar / Jeda">▶</button><button type="button" class="skip-btn" id="pc-fwd" aria-label="Maju 10 detik">↻<span>10s</span></button></div><div class="skip-toast" id="skip-toast" hidden></div>`
    + `<div class="player-controls" id="player-controls">`
    + `<div class="pc-row">`
    + `<span class="pc-time"><b id="pc-cur">0:00</b> / <span id="pc-dur">0:00</span></span>`
    + `<div class="pc-right">`
    + `<button type="button" class="pc-btn" id="pc-mute" aria-label="Suara" title="Suara / Bisu"><svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path class="vol-wave" d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/></svg></button>`
    + `<button type="button" class="pc-btn" id="pc-fs" aria-label="Layar Penuh" title="Layar Penuh"><svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg></button>`
    + `<div class="pc-dots-wrap" id="pc-dots-wrap">`
    + `<button type="button" class="pc-btn pc-dots-btn" id="player-dots-btn" aria-label="Opsi Video" title="Kualitas, Subtitle, Sleep Timer">⋮</button>`
    + `<div class="player-menu" id="player-menu" hidden>`
    + `<div class="pm-main" id="pm-main">`
    + `<button type="button" class="pm-item" data-panel="quality"><span>⚙ Kualitas</span><b id="pm-val-quality">${esc(streams.length ? streams[0].quality : 'Auto')} ›</b></button>`
    + `<button type="button" class="pm-item" data-panel="sub"><span>💬 Subtitle</span><b id="pm-val-sub">${subs.length ? 'Tersedia (' + subs.length + ')' : 'Tidak ada'} ›</b></button>`
    + `<button type="button" class="pm-item" data-panel="sleep"><span>⏳ Sleep Timer</span><b id="pm-val-sleep">Off ›</b></button>`
    + `<button type="button" class="pm-item" data-panel="speed"><span>⏩ Kecepatan</span><b id="pm-val-speed">Normal ›</b></button>`
    + `<button type="button" class="pm-item" id="pm-pip"><span>🖼 Picture-in-Picture</span><b></b></button>`
    + `<a class="pm-item" id="pm-download" href="${esc(effectiveSrc + (effectiveSrc.includes('?') ? '&dl=1' : ''))}" download="demabox-video.mp4"><span>⬇ Download</span><b></b></a>`
    + `</div>`
    + `<div class="pm-sub" id="pm-panel-quality" hidden><button type="button" class="pm-back" data-back>‹ Kualitas Video</button><div class="pm-list" id="pm-list-quality"></div></div>`
    + `<div class="pm-sub" id="pm-panel-sub" hidden><button type="button" class="pm-back" data-back>‹ Subtitle</button><div class="pm-list" id="pm-list-sub"></div></div>`
    + `<div class="pm-sub" id="pm-panel-sleep" hidden><button type="button" class="pm-back" data-back>‹ Sleep Timer</button><div class="pm-list" id="pm-list-sleep"></div></div>`
    + `<div class="pm-sub" id="pm-panel-speed" hidden><button type="button" class="pm-back" data-back>‹ Kecepatan Pemutaran</button><div class="pm-list" id="pm-list-speed"></div></div>`
    + `</div></div></div></div>`
    + `<div class="pc-seek-wrap" id="pc-seek-wrap"><div class="pc-seek-bg"><div class="pc-seek-buf" id="pc-seek-buf"></div><div class="pc-seek-fill" id="pc-seek-fill"></div><div class="pc-seek-thumb" id="pc-seek-thumb"></div></div></div>`
    + `</div>`
    + `<div class="next-ep-overlay" id="next-ep-overlay" hidden><div class="next-ep-box"><p>Episode berikutnya dalam <b id="next-ep-sec">5</b>s…</p><div class="next-ep-btns"><button type="button" class="btn-primary" id="next-ep-now">▶ Putar Sekarang</button><button type="button" class="btn-ghost" id="next-ep-cancel">Batal</button></div></div></div>`
    + `</div>`
    + `<script id="player-config" type="application/json">${cfgJson}</script>`
    + `<div class="player-foot"><span id="player-foot-left">${esc(footLeft||'')}</span><span id="player-foot-right">${esc(footRight||'')}</span></div></div>`;
}

function slideMarkup(s) {
  return `<div class="hero-slide${s.active ? ' active' : ''}" data-path="${esc(s.path)}" style="--img:url('${esc(s.backdrop)}')">`
    + `<div class="hero-art" style="background-image:url('${esc(s.backdrop)}')"></div><div class="hero-shade"></div>`
    + `<div class="hero-copy"><div class="hero-kicker"><span class="redbar"></span>DEMABOX ORIGINAL · FEATURED</div>`
    + `<h1>${esc(s.title)}</h1><div class="hero-meta"><span class="score">★ ${esc(s.rating||'8.0')}</span><span>${esc(s.year)}</span><span>${esc(s.genre||'')}</span><span>HD</span></div>`
    + `<p class="hero-desc">${esc(s.description||'')}</p><div class="hero-actions"><a class="btn-primary" href="${PREFIX}/play?id=${encodeURIComponent(s.id)}&se=${encodeURIComponent(s.se)}&ep=1&path=${encodeURIComponent(s.path)}">▶ Nonton Sekarang</a><button class="btn-ghost" data-list="${esc(s.id)}" data-title="${esc(s.title)}">＋ My List</button></div></div></div>`;
}
function rowMarkup(id, title, note) { return `<section class="row" id="row-${esc(id)}" data-row="${esc(id)}"><div class="row-head"><h2>${esc(title)}</h2><span>${esc(note||'')}</span></div><div class="row-track"><div class="skeleton-track">${Array.from({length:8},()=>'<div class="sk-card"></div>').join('')}</div><button class="arrow left" data-dir="-1" aria-label="Sebelumnya">‹</button><button class="arrow right" data-dir="1" aria-label="Berikutnya">›</button></div></section>`; }
function genreStrip() { const g=[['2026','2026 Releases'],['anime','Anime'],['newseries','New Series'],['action','Action'],['horror','Horror'],['romance','Romance'],['comedy','Comedy'],['sci-fi','Sci-Fi'],['drama','Drama'],['fantasy','Fantasy'],['animation','Animation']]; return `<div class="genre-strip" id="genre-strip">${g.map(([k,n])=>`<button class="genre-chip" data-genre="${k}">${n}</button>`).join('')}</div>`; }

async function catalog() {
  return cached('catalog', async () => {
    const [trend, filter, ch1, ch4, ch7] = await Promise.all([M.trending(), M.filter(2), M.filter(1), M.filter(4), M.filter(7)]);
    const seen = new Set(), all = [];
    trend.concat(filter, ch1, ch4, ch7).forEach(x => { if (x && x.id && !seen.has(x.id)) { seen.add(x.id); all.push(x); } });
    const simple = x => ({ id:x.id, title:x.title, poster:x.cover, backdrop:x.backdrop || x.cover, year:x.year, rating:x.rating, genre:x.genre, path:x.detailPath, country:x.country });
    const byRating = all.slice().filter(x => parseFloat(x.rating) > 0).sort((a,b) => parseFloat(b.rating)-parseFloat(a.rating));
    const byDate = all.slice().sort((a,b) => String(b.year).localeCompare(String(a.year)));
    const pickGenre = g => { const m = all.filter(x => new RegExp(g.replace('-',''),'i').test((x.genre||'').replace('-',''))); return m.length >= 6 ? m : all.slice(0,18); };
    const slides = [];
    for (const x of trend.slice(0,5)) {
      let desc = '', se = 0;
      try { const d = await M.detailByPath(x.detailPath); const sub = (d||{}).subject||{}; desc = sub.description || ''; const ss = ((d||{}).resource||{}).seasons||[]; se = ss.length ? ss[ss.length-1].se : 0; } catch (e) {}
      slides.push(Object.assign(simple(x), { description: desc || x.title + ' — tonton sekarang di DemaBox.', se, active: slides.length === 0 }));
    }
    const rows = [
      { id:'trending', title:'Trending Now', note:'Paling banyak ditonton', items:trend.map(simple) },
      { id:'popular', title:'Popular Movies', note:'Pilihan bulan ini', items:filter.map(simple) },
      { id:'toprated', title:'Top Rated', note:'Rating tertinggi', items:byRating.map(simple) },
      { id:'latest', title:'Latest Releases', note:'Rilis terbaru', items:byDate.map(simple) },
      { id:'recommended', title:'Recommended For You', note:'Berdasarkan katalog', items:all.slice().reverse().map(simple) },
      { id:'2026', title:'2026 Releases', note:'Rilis tahun ini', items:all.filter(x=>String(x.year||'').indexOf('2026')===0).map(simple) },
      { id:'anime', title:'Latest Anime', note:'Anime & serial Jepang', items:ch1.filter(x=>/animation|anime|japan/i.test((x.genre||'')+' '+(x.country||'')) || /naruto|dragon ball|one piece| Attack/i.test(x.title||'')).concat(ch1).slice(0,36).map(simple) },
      { id:'newseries', title:'New Series', note:'Serial terbaru', items:ch7.map(simple) },
      { id:'action', title:'Action Movies', note:'Genre', items:pickGenre('action').map(simple) },
      { id:'horror', title:'Horror Movies', note:'Genre', items:pickGenre('horror').map(simple) },
      { id:'romance', title:'Romance Movies', note:'Genre', items:pickGenre('romance').map(simple) },
      { id:'comedy', title:'Comedy Movies', note:'Genre', items:pickGenre('comedy').map(simple) },
      { id:'scifi', title:'Sci-Fi Movies', note:'Genre', items:pickGenre('sci').map(simple) },
      { id:'recent', title:'Recently Added', note:'Baru masuk', items:byDate.slice().reverse().map(simple) }
    ];
    return { hero:slides, rows, genres:['action','horror','romance','comedy','sci-fi','drama','fantasy','animation'] };
  }, 600000);
}

async function home() {
  let c;
  try { c = await catalog(); }
  catch (e) { c = { hero: [], rows: [], genres: [], error: e.message }; }
  const rows = c.rows.map(r => rowMarkup(r.id, r.title, r.note));
  const extra = `<section class="row" id="row-continue" data-row="continue"><div class="row-head"><h2>Continue Watching</h2><span>Dari perangkat ini</span></div><div class="row-track"><div class="empty-track">Belum ada yang ditonton.</div><button class="arrow left" data-dir="-1">‹</button><button class="arrow right" data-dir="1">›</button></div></section>`
    + `<section class="row" id="row-mylist" data-row="mylist"><div class="row-head"><h2>My List</h2><span>Tersimpan di perangkat ini</span></div><div class="row-track"><div class="empty-track">Belum ada judul disimpan.</div><button class="arrow left" data-dir="-1">‹</button><button class="arrow right" data-dir="1">›</button></div></section>`;
  const heroHtml = c.hero.length
    ? `<section class="hero" id="hero"><div class="slides">${c.hero.map(slideMarkup).join('')}</div><div class="hero-dots">${c.hero.map((s,i)=>`<button class="dot${i===0?' active':''}" data-i="${i}" aria-label="Slide ${i+1}"></button>`).join('')}</div><div class="hero-fade"></div></section>`
    : `<section class="page-head"><div class="hero-kicker"><span class="redbar"></span>DEMABOX</div><h1>Katalog belum tersedia</h1><p class="hero-desc">Server berhasil dibuka, tetapi API katalog sedang tidak merespons. Coba muat ulang beberapa saat lagi.</p></section>`;
  const body = heroHtml + `<div class="catalog">${c.hero.length ? genreStrip() : ''}${rows.slice(0,4).join('')}${rows.slice(4,8).join('')}${rows.slice(8).join('')}${c.hero.length ? extra : ''}</div>`;
  return layout('Beranda', body, true).replace('<script>window.__MB=', `<script id="catalog-data" type="application/json">${JSON.stringify(c).replace(/</g,'\\u003c')}</script><script>window.__MB=`);
}

async function detailPage(pp) {
  let d = {}, media = { title:'', poster:'', backdrop:'', trailer:'', links:[] }, seasons = [];
  try { d = await wrap('detail:'+pp, () => M.detailByPath(pp), 600000); const sub=(d||{}).subject||{}; media = { title:sub.title||'', poster:(sub.cover&&sub.cover.url)||'', backdrop:(sub.stills&&sub.stills.url)||'', trailer:(sub.trailer&&sub.trailer.videoAddress&&sub.trailer.videoAddress.url)||'', links:[] }; const posts=((d||{}).postList||{}).items||[]; posts.forEach(p=>{if(p.link&&p.link.url)media.links.push({title:p.title||'',url:p.link.url})}); seasons = ((d||{}).resource||{}).seasons||[]; } catch (e) {}
  const sub = (d||{}).subject || {};
  const meta = [sub.releaseDate, sub.countryName, sub.genre, sub.imdbRatingValue ? '★ '+sub.imdbRatingValue : ''].filter(Boolean).join('  ·  ');
  const firstSe = seasons.length ? seasons[seasons.length-1].se : 0;
  const maxEp = seasons.length ? Number(seasons[seasons.length-1].maxEp || 1) : 1;
  let streams = [], subs = [];
  try {
    const fp = await playFull(sub.subjectId||'', firstSe, 1, pp);
    streams = mapPlayerStreams((fp.data||{}).streams||[]);
    subs = mapPlayerSubs(M.extractSubtitles(fp));
  } catch (e) {}
  const playerMeta = {
    id: sub.subjectId || '', path: pp || '', title: media.title || '', poster: media.poster || '', backdrop: media.backdrop || '',
    year: sub.releaseDate || '', rating: sub.imdbRatingValue || '', genre: sub.genre || '',
    se: firstSe, ep: 1, maxEp: maxEp,
    nextUrl: (maxEp > 1) ? `${PREFIX}/play?id=${encodeURIComponent(sub.subjectId||'')}&se=${encodeURIComponent(firstSe)}&ep=2&path=${encodeURIComponent(pp||'')}` : ''
  };
  const player = playerMarkup(
    media.trailer,
    media.backdrop || media.poster,
    streams.length ? `EPISODE · S${firstSe} E1 · ${streams[0].quality}` : 'TRAILER · fallback',
    streams.length ? streams.length + ' kualitas tersedia' : 'stream tidak tersedia',
    true,
    { streams, subs, meta: playerMeta }
  ).replace('<div class="player-foot">', `<div class="player-foot"><a href="${PREFIX}/play?id=${encodeURIComponent(sub.subjectId||'')}&se=${encodeURIComponent(firstSe)}&ep=1&path=${encodeURIComponent(pp||'')}">Halaman Play ↗</a>`);
  const eps = seasons.length ? seasons.map(s => { const items=[]; for(let e=1;e<=Math.min(Number(s.maxEp)||0,40);e++) items.push(`<a class="ep" href="${PREFIX}/play?id=${encodeURIComponent(sub.subjectId||'')}&se=${esc(s.se)}&ep=${e}&path=${encodeURIComponent(pp||'')}"><span>E${String(e).padStart(2,'0')}</span><b>▶</b></a>`); return `<div class="ep-group"><div class="ep-label">SEASON ${esc(s.se)} · ${esc(s.maxEp)} episode</div><div class="ep-grid">${items.join('')}</div></div>`; }).join('') : '<p class="empty">Data season belum tersedia.</p>';
  const links = media.links.length ? `<div class="source-links">${media.links.slice(0,12).map(l=>`<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title||'Sumber komunitas')} ↗</a>`).join('')}</div>` : '';
  return layout(media.title||'Detail', `<section class="detail-hero" style="--bg:url('${esc(media.backdrop||media.poster)}')"><div class="detail-shade"></div><div class="detail-copy"><button class="back-link" onclick="history.back()">← Kembali</button><div class="hero-kicker"><span class="redbar"></span>DETAIL</div><h1>${esc(media.title||'Detail')}</h1><p class="hero-meta">${esc(meta)}</p><p class="hero-desc">${esc(sub.description||'')}</p><a class="btn-primary" href="${PREFIX}/play?id=${encodeURIComponent(sub.subjectId||'')}&se=${encodeURIComponent(firstSe)}&ep=1&path=${encodeURIComponent(pp||'')}">▶ Nonton Sekarang</a></div></section><section class="watch-block">${player}${links}</section><section class="detail-eps"><h2>Episode</h2>${eps}</section>`);
}

async function playPage(id, se, ep, pp) {
  let d = {}, servers = [], streams = [], subs = [];
  try {
    d = await playFull(id, se, ep, pp); const data = d.data || {};
    servers = (data.streams||[]).filter(x=>x.url&&!x.vipLocked).map(x=>({kind:x.resolutions+'p',url:x.url,quality:x.resolutions,raw:x}));
    streams = mapPlayerStreams(data.streams||[]);
    subs = mapPlayerSubs(M.extractSubtitles(d));
    if (!servers.length) { d = await M.play(id,se,ep,pp); servers = M.streamServers(d); }
  } catch (e) { d = { error:e.message }; }
  let det = { trailer:'', poster:'', backdrop:'', title:'', year:'', rating:'', genre:'', seasons:[] };
  try {
    const rawDet = await M.detailByPath(pp);
    const dd = (rawDet||{}).subject||{};
    det = {
      title:dd.title||'', poster:(dd.cover&&dd.cover.url)||'', backdrop:(dd.stills&&dd.stills.url)||'',
      trailer:(dd.trailer&&dd.trailer.videoAddress&&dd.trailer.videoAddress.url)||'',
      year:dd.releaseDate||'', rating:dd.imdbRatingValue||'', genre:dd.genre||'',
      seasons: ((rawDet||{}).resource||{}).seasons || []
    };
  } catch (e) {}
  const curSe = Number(se || 0), curEp = Number(ep || 1);
  const sObj = det.seasons.find(x => Number(x.se) === curSe);
  const maxEp = sObj ? Number(sObj.maxEp || 1) : 1;
  let nextUrl = '';
  if (curEp < maxEp) {
    nextUrl = `${PREFIX}/play?id=${encodeURIComponent(id)}&se=${curSe}&ep=${curEp + 1}&path=${encodeURIComponent(pp)}`;
  } else if (det.seasons.length) {
    const sortedSe = det.seasons.slice().sort((a,b) => Number(a.se) - Number(b.se));
    const nextSeObj = sortedSe.find(x => Number(x.se) > curSe);
    if (nextSeObj) nextUrl = `${PREFIX}/play?id=${encodeURIComponent(id)}&se=${nextSeObj.se}&ep=1&path=${encodeURIComponent(pp)}`;
  }
  const playerMeta = {
    id, path: pp, title: det.title || '', poster: det.poster || '', backdrop: det.backdrop || '',
    year: det.year, rating: det.rating, genre: det.genre,
    se: curSe, ep: curEp, maxEp, nextUrl
  };
  const src = servers.length ? servers[0].url : det.trailer;
  let playSrc = safeSrc(src); if (playSrc && /hakunaymatata\.com/.test(new URL(playSrc).hostname)) playSrc = PREFIX+'/video?src='+encodeURIComponent(playSrc);
  const player = playerMarkup(
    playSrc,
    det.backdrop||det.poster,
    streams.length ? `STREAM · S${esc(se)} E${esc(ep)} · ${streams[0].quality}` : `TRAILER · S${esc(se)} E${esc(ep)}`,
    servers.length ? servers.length+' server' : 'Pratinjau — butuh sesi app',
    true,
    { streams, subs, meta: playerMeta }
  );
  const rows = servers.map(x=>`<a class="server-row" href="${PREFIX}/watch?src=${encodeURIComponent(x.url)}&title=${encodeURIComponent(det.title||'')}&poster=${encodeURIComponent(det.backdrop||det.poster||'')}"><span>${esc(x.kind)}</span><code>${esc(x.url)}</code><b>▶</b></a>`).join('');
  return layout(det.title||'Nonton', `<section class="page-head"><button class="back-link" onclick="history.back()">← Kembali</button><div class="hero-kicker"><span class="redbar"></span>PLAYBACK</div><h1>${esc(det.title||'Nonton')}</h1><p class="hero-meta">Season ${esc(se)} · Episode ${esc(ep)}</p></section><section class="watch-block">${player}</section>`);
}

async function watchPage(u) {
  let src = safeSrc(u.searchParams.get('src'));
  const title = u.searchParams.get('title') || 'Tonton';
  const poster = u.searchParams.get('poster') || '';
  if (src && /hakunaymatata\.com/.test(new URL(src).hostname)) src = PREFIX + '/video?src=' + encodeURIComponent(src);
  const streams = src ? [{ quality: 'Default', src, rawUrl: src }] : [];
  const player = src ? playerMarkup(src, poster, esc(title), 'DEMABOX PLAYER', true, { streams, subs: [], meta: null }) : `<div class="player empty-player"><p>Masukkan tautan video dari API publik.</p><form class="searchline wide" method="get"><input name="src" placeholder="https://…"><button type="submit">PUTAR ▶</button></form></div>`;
  return layout('Tonton', `<section class="page-head"><button class="back-link" onclick="history.back()">← Kembali</button><div class="hero-kicker"><span class="redbar"></span>PLAYER</div><h1>${esc(title)}</h1></section><section class="watch-block">${player}</section>`);
}

function send(res, st, body, type) { res.writeHead(st, { 'Content-Type': type || 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options':'nosniff' }); res.end(body); }
const server = http.createServer(async (req,res) => {
  try {
    const u = new URL(req.url,'http://x'); let p = u.pathname;
    if (PREFIX && (p === '/' || p === '')) { res.writeHead(302, { Location: PREFIX + '/' }); res.end(); return; }
    if (p === PREFIX) p = PREFIX+'/';
    if (p.indexOf(PREFIX+'/') !== 0) { send(res,404,'Not found','text/plain'); return; }
    const sub = p.slice(PREFIX.length) || '/';
    if (sub === '/') return send(res,200,await home());
    if (sub === '/index.html') { res.writeHead(302,{ Location: PREFIX+'/' }); res.end(); return; }
    if (sub === '/detail') return send(res,200,await detailPage((u.searchParams.get('path')||'').trim()));
    if (sub === '/play') return send(res,200,await playPage((u.searchParams.get('id')||'').trim(),u.searchParams.get('se')||0,u.searchParams.get('ep')||1,(u.searchParams.get('path')||'').trim()));
    if (sub === '/watch') return send(res,200,await watchPage(u));
    if (sub === '/api/catalog') return send(res,200,JSON.stringify(await catalog()),'application/json');
    if (sub === '/api/search') {
      const q=(u.searchParams.get('q')||'').trim();
      const items=[], seen=new Set();
      function push(x){ if(!x || !x.word && !x.title) return; const id=x.id||''; if(id && seen.has(id)) return; if(id) seen.add(id); items.push(Object.assign({},x,{poster:x.poster||PREFIX+'/assets/no-poster.svg',backdrop:x.backdrop||x.poster||PREFIX+'/assets/no-poster.svg'})); }
      (await searchApi(q)).forEach(push);
      const c=await catalog(), all=[];
      c.rows.forEach(r=>r.items.forEach(x=>{ if(!all.some(y=>y.id===x.id)) all.push(x); }));
      all.filter(x=>q && String(x.title||'').toLowerCase().includes(q.toLowerCase())).forEach(x=>push({word:x.title,title:x.title,path:x.path,id:x.id,poster:x.poster,backdrop:x.backdrop,rating:x.rating,year:x.year,genre:x.genre}));
      try { ((await M.suggest(q)).items||[]).forEach(x=>{ const sj=x.subject||{}; push({word:x.word,title:sj.title||'',path:sj.detailPath||'',id:sj.subjectId||'',poster:(sj.cover&&sj.cover.url)||'',backdrop:(sj.stills&&sj.stills.url)||''}); }); } catch(e){}
      return send(res,200,JSON.stringify({items:items.slice(0,40),q}),'application/json');
    }
    if (sub === '/api/trending') return send(res,200,JSON.stringify(await M.trending(),null,2),'application/json');
    if (sub === '/api/filter') return send(res,200,JSON.stringify(await M.filter(u.searchParams.get('channel')||2),null,2),'application/json');
    if (sub === '/api/suggest') return send(res,200,JSON.stringify(await M.suggest(u.searchParams.get('q')||''),null,2),'application/json');
    if (sub === '/api/detail') return send(res,200,JSON.stringify(await M.detailByPath(u.searchParams.get('path')||''),null,2),'application/json');
    if (sub === '/api/play') return send(res,200,JSON.stringify(await playFull(u.searchParams.get('id')||'',u.searchParams.get('se')||0,u.searchParams.get('ep')||1,u.searchParams.get('path')||''),null,2),'application/json');
    if (sub === '/video') return videoProxy(req,res,u);
    if (sub === '/subtitle') return subtitleProxy(req,res,u);
    if (sub === '/demabox.js') return send(res,200,fs.readFileSync(path.join(ROOT,'demabox.js')),'application/javascript; charset=utf-8');
    if (sub.indexOf('/assets/') === 0) { const n=path.basename(sub),f=path.join(ROOT,'assets',n); if(!f.startsWith(path.join(ROOT,'assets'))||!fs.existsSync(f)){send(res,404,'nf','text/plain');return} const ext=path.extname(n).toLowerCase(); const mime={'.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png'}[ext]||'application/octet-stream'; return send(res,200,fs.readFileSync(f),mime); }
    send(res,404,'Not found','text/plain');
  } catch (e) { send(res,500,layout('Error',`<section class="page-head"><h1>Oops</h1><p>${esc(e.message)}</p></section>`)); }
}).listen(PORT,HOST,()=>console.log('demabox on http://'+HOST+':'+PORT+(PREFIX||'/')));

module.exports = (req, res) => server.emit('request', req, res);
