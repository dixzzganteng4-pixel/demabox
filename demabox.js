/* moviebox.js — read-only client for themoviebox.xyz / MovieBox (Nuxt + wefeed BFF) */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DemaBox = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var BASE = 'https://themoviebox.xyz';
  var API = 'https://h5-api.aoneroom.com';
  var UA = 'Mozilla/5.0 (Linux; Android 14; arm64-v8a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  var ENDPOINTS = [
    'GET /wefeed-h5api-bff/home?host=', 'GET /wefeed-h5api-bff/subject/trending',
    'GET /wefeed-h5api-bff/filter?channelId=', 'GET /wefeed-h5api-bff/country-code',
    'GET /wefeed-h5api-bff/feature/flags', 'GET /wefeed-h5api-bff/tab/get-bottom-tab-list',
    'GET /wefeed-h5api-bff/ranking-list/content?id=&page=&perPage=20',
    'GET /wefeed-h5api-bff/subject/detail-rec?subjectId=&page=&perPage=12',
    'GET /wefeed-h5api-bff/subject/everyone-search', 'GET /wefeed-h5api-bff/subject/trending?tabId=',
    'GET /wefeed-h5api-bff/platform/play-list?page=&perPage=&platform=',
    'GET /wefeed-h5api-bff/platform/play-list-month?page=&perPage=&platform=&month=',
    'GET /wefeed-h5api-bff/upcoming-subject-list?page=&perPage=',
    'GET /wefeed-h5api-bff/staff/subject-list?perPage=&page=&staffId=',
    'GET /wefeed-h5api-bff/staff/staff-related?staffId=',
    'GET /wefeed-h5api-bff/app/get-latest-app-pkgs?appName=fm',
    'GET /wefeed-h5api-bff/detail?detailPath=', 'GET /wefeed-h5api-bff/subject/play?subjectId=&se=&ep=&detailPath=&streamSignType=', 'GET /wefeed-h5api-bff/tab-operating?tabId=&host=',
    'POST /wefeed-h5api-bff/subject/search', 'POST /wefeed-h5api-bff/subject/search-suggest',
    'POST /wefeed-h5api-bff/subject/filter', 'POST /wefeed-h5api-bff/share',
    'POST /wefeed-h5api-bff/share-unlock', 'POST /wefeed-h5api-bff/qrcode-unlock'
  ];

  function qs(o) { var u = new URLSearchParams(); Object.keys(o || {}).forEach(function (k) { if (o[k] != null && o[k] !== '') u.append(k, String(o[k])); }); return u.toString(); }
  async function request(path, opts) {
    opts = opts || {};
    if (typeof window !== 'undefined') {
      var h = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE };
      if (opts.token) h['mb_token'] = opts.token;
      if (opts.body) h['Content-Type'] = 'application/json';
      var r = await fetch(API + path, { method: opts.method || 'GET', headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined });
      var t = await r.text(); if (!r.ok) throw new Error('HTTP ' + r.status + ': ' + t.slice(0, 160)); return JSON.parse(t);
    }
    var cp = require('child_process');
    var args = ['-sS', '-L', '--compressed', '--max-time', '25', '-A', UA,
      '-H', 'Referer: ' + BASE + '/', '-H', 'Origin: ' + BASE, '-H', 'Accept: application/json'];
    if (opts.token) args.push('-H', 'mb_token: ' + opts.token);
    if (opts.body) { args.push('-X', 'POST', '-H', 'Content-Type: application/json', '--data', JSON.stringify(opts.body)); }
    args.push(API + path);
    return new Promise(function (resolve, reject) {
      cp.execFile('curl', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 30000 }, function (err, stdout, stderr) {
        if (err) return reject(new Error('Request DemaBox gagal: ' + (stderr || err.message)));
        try { resolve(JSON.parse(stdout)); }
        catch (e) { reject(new Error('Bukan JSON: ' + String(stdout).slice(0, 160))); }
      });
    });
  }
  function unwrap(j) { if (!j || j.code !== 0) { var e = new Error('API ' + ((j || {}).code) + ': ' + ((j || {}).reason || (j || {}).message || 'unknown')); e.payload = j; throw e; } return j.data; }
  async function get(path, opts) { return unwrap(await request(path, opts)); }
  function post(path, body, opts) { return get(path, Object.assign({}, opts || {}, { method: 'POST', body: body })); }

  function norm(x) {
    if (!x) return null;
    var s = x.subject || x;
    var cover = (s.cover && s.cover.url) || (x.image && x.image.url) || (s.image && s.image.url) || '';
    var trail = (s.trailer && s.trailer.videoAddress) || x.trailer || {};
    var backdrop = (s.stills && s.stills.url) || (s.trailer && s.trailer.cover && s.trailer.cover.url) || '';
    return {
      id: s.subjectId || x.id || x.subjectId || '',
      title: s.title || x.title || '',
      cover: cover, year: s.releaseDate || x.releaseDate || '',
      genre: s.genre || x.genre || '', duration: s.duration || x.duration || 0,
      type: s.subjectType || x.subjectType || 0,
      detailPath: s.detailPath || x.detailPath || '',
      hasResource: s.hasResource != null ? s.hasResource : x.hasResource,
      rating: s.imdbRatingValue || x.imdbRatingValue || '',
      country: s.countryName || x.countryName || '',
      backdrop: backdrop,
      trailer: (trail.videoAddress && trail.videoAddress.url) || trail.url || (typeof trail === 'string' ? trail : ''),
      raw: x
    };
  }
  function collect(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data.map(norm).filter(Boolean);
    if (data.subjectList) return collect(data.subjectList);
    if (data.items) return collect(data.items);
    if (Array.isArray(data.list)) return collect(data.list);
    if (data.subject) return [norm(data.subject)];
    var out = [];
    Object.values(data).forEach(function (v) { if (v && typeof v === 'object' && !Array.isArray(v)) out = out.concat(collect(v)); });
    return out.filter(Boolean).slice(0, 100);
  }

  function getHome(opts) { return get('/wefeed-h5api-bff/home?host=' + encodeURIComponent((opts || {}).host || 'themoviebox.xyz'), opts); }
  async function trending(opts) { return collect(await get('/wefeed-h5api-bff/subject/trending', opts)); }
  async function filter(channelId, opts) { return collect(await get('/wefeed-h5api-bff/filter?' + qs({ channelId: channelId || 2, page: (opts || {}).page || 1, perPage: (opts || {}).perPage || 36 }), opts)); }
  function countryCode(opts) { return get('/wefeed-h5api-bff/country-code', opts); }
  function appPkgs(opts) { return get('/wefeed-h5api-bff/app/get-latest-app-pkgs?appName=fm', opts); }
  async function ranking(id, opts) { return collect(await get('/wefeed-h5api-bff/ranking-list/content?' + qs({ id: id || '1', page: (opts || {}).page || 1, perPage: (opts || {}).perPage || 20 }), opts)); }
  function suggest(keyword, opts) { return post('/wefeed-h5api-bff/subject/search-suggest', { keyword: String(keyword || ''), perPage: (opts || {}).perPage || 10 }, opts); }
  function search(keyword, opts) {
    opts = opts || {};
    if (!opts.token && !(typeof process !== 'undefined' && process.env.MB_TOKEN)) return Promise.resolve({ code: 400, reason: 'PARAMS_ERROR', message: 'invalid token' });
    return post('/wefeed-h5api-bff/subject/search', { keyword: String(keyword || ''), page: opts.page || 1, perPage: opts.perPage || 10, subjectType: opts.subjectType || 1 }, opts);
  }
  function detail(detailPath, opts) { return get('/wefeed-h5api-bff/detail?' + qs({ detailPath: String(detailPath || ''), se: (opts || {}).se }), opts); }
  async function rec(subjectId, opts) { return collect(await get('/wefeed-h5api-bff/subject/detail-rec?' + qs({ subjectId: String(subjectId), page: (opts || {}).page || 1, perPage: (opts || {}).perPage || 12 }), opts)); }
  function detailByPath(detailPath, opts) { return get('/wefeed-h5api-bff/detail?' + qs({ detailPath: String(detailPath || ''), se: (opts || {}).se }), opts); }
  function seasons(detailPath, opts) { return detailByPath(detailPath, opts).then(function (d) { return ((d || {}).resource || {}).seasons || []; }); }
  function play(subjectId, se, ep, detailPath, opts) {
    opts = opts || {};
    return get('/wefeed-h5api-bff/subject/play?' + qs({
      subjectId: String(subjectId || ''), se: se == null ? 0 : se, ep: ep == null ? 1 : ep,
      detailPath: String(detailPath || ''), streamSignType: opts.streamSignType || 1
    }), opts);
  }
  async function guestToken() {
    if (typeof window !== 'undefined') { try { var m = document.cookie.match(/(?:^|;\s*)token=([^;]+)/); return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } }
    var cp = require('child_process');
    return new Promise(function (resolve) {
      cp.execFile('curl', ['-sS','-L','--compressed','--max-time','15','-A',UA,'-D','-','-o','/dev/null','-H','Referer: https://mzfi.me/','https://mzfi.me/wefeed-h5api-bff/home?host=themoviebox.xyz'], { encoding:'utf8', maxBuffer:1024*1024, timeout:20000 }, function (err, stdout) {
        var match = String(stdout || '').match(/^set-cookie:\s*token=([^;\r\n]+)/im);
        resolve(!err && match ? match[1] : '');
      });
    });
  }
  async function playFull(subjectId, se, ep, detailPath, opts) {
    opts = opts || {};
    var base = opts.base || 'https://mzfi.me';
    var tok = opts.token || await guestToken();
    var ref = base + '/spa/videoPlayPage/movies/' + encodeURIComponent(String(detailPath||'')) + '?id=' + encodeURIComponent(String(subjectId||'')) + '&type=%2Fmovie%2Fdetail&detailSe=&detailEp=&lang=en';
    var q = new URLSearchParams({ subjectId:String(subjectId||''), se:String(se||0), ep:String(ep||1), detailPath:String(detailPath||''), streamSignType:'1' });
    q.append('supportCodecs[h264]','1');
    var h = { 'Referer':ref, 'Authorization':'Bearer '+tok, 'x-vip-restrict':'1', 'x-no-high-risk-restrict':'0', 'X-Client-Info':'{"timezone":"Asia/Kuala_Lumpur"}', 'X-Request-Lang':'en', 'X-Source':'', 'Accept':'application/json', 'sec-ch-ua-platform':'"Windows"', 'sec-ch-ua':'"Chromium";v="158", "Not.A/Brand";v="24", "Microsoft Edge";v="158"', 'sec-ch-ua-mobile':'?0', 'Sec-Fetch-Site':'same-origin', 'Sec-Fetch-Mode':'cors', 'Sec-Fetch-Dest':'empty' };
    if (typeof window !== 'undefined') return fetch(base + '/wefeed-h5api-bff/subject/play?' + q.toString(), { headers:h }).then(function(r){return r.json()});
    var cp = require('child_process'), args = ['-sS','-L','--compressed','--max-time','25','-A',UA];
    Object.keys(h).forEach(function(k){ args.push('-H', k+': '+h[k]); });
    args.push(base + '/wefeed-h5api-bff/subject/play?' + q.toString());
    return new Promise(function(resolve,reject) {
      cp.execFile('curl', args, { encoding:'utf8', maxBuffer:16*1024*1024, timeout:30000 }, function(err, stdout, stderr) {
        if (err) return reject(new Error(stderr || err.message));
        try { resolve(JSON.parse(stdout)); } catch(e) { reject(new Error('Respons play bukan JSON')); }
      });
    });
  }

  function fullStreams(result) {
    var d = (result || {}).data || result || {};
    return (d.streams || []).filter(function (x) { return x.url && !x.vipLocked; }).map(function (x) { return { quality:x.resolutions || '', url:x.url, size:x.size || '', duration:x.duration || 0, format:x.format || '' }; });
  }
  function extractSubtitles(result) {
    var d = (result || {}).data || result || {};
    var raw = d.captions || d.subtitles || d.subs || [];
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (x) { return x && (x.url || x.src); }).map(function (x, i) {
      return {
        id: x.id || String(i),
        lang: x.lan || x.lang || x.language || 'und',
        label: x.lanName || x.langName || x.label || x.name || x.lan || ('Subtitle ' + (i + 1)),
        url: x.url || x.src
      };
    });
  }
  function detailMedia(data) {
    var d = (data || {}).data || data || {};
    var sub = d.subject || {};
    var trail = (sub.trailer && sub.trailer.videoAddress) || (d.trailer && d.trailer.videoAddress) || {};
    var links = [];
    var posts = (((d.postList || {}).items) || []);
    posts.forEach(function (p) {
      var l = p.link || {};
      if (l.url) links.push({ title: p.title || '', url: l.url, media: p.mediaType || '' });
    });
    return {
      title: sub.title || '', poster: (sub.cover && sub.cover.url) || '',
      trailer: trail.url || '', links: links
    };
  }
  function streamServers(result) {
    var d = (result || {}).data || result || {};
    var out = [];
    ['streams', 'hls', 'dash'].forEach(function (k) {
      (d[k] || []).forEach(function (x) { out.push({ kind: k, url: (typeof x === 'string' ? x : (x.url || x.src || x.playUrl || '')), quality: x.quality || x.resolution || '', raw: x }); });
    });
    return out.filter(function (x) { return x.url; });
  }
  function everyone(opts) { return get('/wefeed-h5api-bff/subject/everyone-search', opts); }
  function platformPlay(platform, opts) { return get('/wefeed-h5api-bff/platform/play-list?' + qs({ page: (opts || {}).page || 1, perPage: (opts || {}).perPage || 20, platform: platform || 'netflix' }), opts); }

  var api = { BASE: BASE, API: API, ENDPOINTS: ENDPOINTS, request: request, norm: norm, collect: collect,
    getHome: getHome, trending: trending, filter: filter, countryCode: countryCode,
    appPkgs: appPkgs, ranking: ranking, suggest: suggest, search: search, detail: detail,
    rec: rec, everyone: everyone, platformPlay: platformPlay,
    detailByPath: detailByPath, seasons: seasons, play: play, fullStreams: fullStreams, extractSubtitles: extractSubtitles, guestToken: guestToken, playFull: playFull, streamServers: streamServers, detailMedia: detailMedia };
  if (typeof require !== 'undefined' && require.main === module) {
    (async function () {
      var a = process.argv.slice(2), c = a[0] || 'info', out;
      try {
        if (c === 'info') out = { base: API, site: BASE, endpoints: ENDPOINTS.length };
        else if (c === 'home') out = await getHome();
        else if (c === 'trending') out = await trending();
        else if (c === 'filter') out = await filter(a[1]);
        else if (c === 'country') out = await countryCode();
        else if (c === 'suggest') out = await suggest(a.slice(1).join(' '));
        else if (c === 'search') out = await search(a.slice(1).join(' '));
        else if (c === 'detail') out = await detailByPath(a[1]);
        else if (c === 'seasons') out = await seasons(a[1]);
        else if (c === 'play') out = await play(a[1], a[2], a[3], a[4]);
        else if (c === 'full') out = await playFull(a[1], a[2], a[3], a[4]);
        else if (c === 'ranking') out = await ranking(a[1]);
        else out = { error: 'unknown' };
        console.log(JSON.stringify(out, null, 2));
      } catch (e) { console.error('ERROR ' + e.message); process.exitCode = 1; }
    })();
  }
  return api;
});
