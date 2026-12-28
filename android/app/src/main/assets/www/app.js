(function () {
  'use strict';

  var LS_STATE = 'albumclean_state_v1';
  var LS_HINT = 'albumclean_hint_v1';
  var LS_THEME = 'albumclean_theme_v1';
  var LARGE = 50 * 1024 * 1024;

  var S = {
    perm: 'none',
    assets: [],
    byId: {},
    loaded: false,
    loadedPerm: null,
    state: { keep: {}, trash: {}, filed: {}, gone: {}, cleaned: {} },
    filter: { type: 'all', month: null },
    randomMode: false,
    similar: { status: 'idle', done: 0, total: 0, entries: [], groups: [], picked: {}, skipped: {}, limit: 12, month: null, type: 'all' },
    pending: [],
    deck: [],
    history: [],
    busy: false,
    screen: 'home',
    homeSeg: 'pending',
    navStack: [],
    previewAsset: null,
    previewList: [],
    previewIndex: 0,
    memory: { mode: 'random', list: [], idx: 0, lastId: 0 },
    deckPos: 0,
    deckReset: false,
    cardAnim: false,
    albumTarget: null,
    albumSearch: '',
    confirmFn: null,
    toastTimer: null,
    hintShown: false,
    stackEls: [],
    previewSpring: null,
    theme: 'system'
  };

  var THRESH = 100;
  var FLICK = 520;

  function $(id) { return document.getElementById(id); }

  function haptic(ms) {
    try { if (window.bridge && window.bridge.haptic) window.bridge.haptic(ms); } catch (e) {}
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtSize(b) {
    if (!b) return '0 B';
    var u = ['B', 'KB', 'MB', 'GB', 'TB'];
    var i = 0, v = b;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i === 0 ? v.toFixed(0) : v.toFixed(v >= 100 ? 0 : 1)) + ' ' + u[i];
  }
  function fmtDate(ts) {
    var d = new Date(ts || 0);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function monthKey(ts) { var d = new Date(ts || 0); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
  function monthLabel(k) { var p = String(k).split('-'); return p[0] + '年' + parseInt(p[1], 10) + '月'; }
  function fmtDur(sec) {
    sec = Math.round(sec || 0);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + pad2(s);
  }
  function thumbUrl(a, size) { return 'https://thumb.local/t/' + a.id + '?s=' + size; }
  function icon(name, extra) {
    return '<svg class="icon' + (extra ? ' ' + extra : '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }
  function dpr() { return Math.min(3, window.devicePixelRatio || 1); }
  function thumbSizeFor(cssPx) {
    return Math.max(256, Math.min(2048, Math.round(cssPx * dpr() * 1.8 / 64) * 64));
  }
function cardThumbUrl(a) {
  var boxW = Math.max(280, (window.innerWidth || 390) - 72) * dpr();
  var boxH = Math.max(280, (window.innerHeight || 844) - 320) * dpr();
  var iw = (a && a.w) || 4, ih = (a && a.h) || 3;
  var longest = Math.max(iw, ih);
  var need = Math.max(boxW * longest / iw, boxH * longest / ih) * 1.05;
  var s = Math.round(need / 64) * 64;
  return thumbUrl(a, Math.max(512, Math.min(2560, s)));
}
  function previewThumbUrl(a) {
    var w = Math.max(window.innerWidth || 390, window.innerHeight || 844);
    return thumbUrl(a, thumbSizeFor(w));
  }
  function tileThumbUrl(a) { return thumbUrl(a, thumbSizeFor(120)); }
  function monthLabelShort(k) { var p = String(k).split('-'); return parseInt(p[1], 10) + '月 ' + p[0]; }
  function todayMemories() {
    var now = new Date();
    var m = now.getMonth() + 1, d = now.getDate(), y = now.getFullYear();
    var out = [];
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      var dt = new Date(a.d || 0);
      if (dt.getMonth() + 1 === m && dt.getDate() === d && dt.getFullYear() < y) out.push(a);
    }
    out.sort(function (x, y2) { return y2.d - x.d; });
    return out;
  }
  function pickRandomOldAsset() {
    if (!S.assets.length) return null;
    var now = Date.now();
    var unprocessed = S.assets.filter(function (a) { return !isProcessed(a); });
    var old = unprocessed.filter(function (a) { return (now - (a.d || 0)) > 365 * 864e5; });
    var pool = old.length ? old : unprocessed;
    if (!pool.length) return null;
    if (pool.length > 1 && S.memory.lastId) {
      var filtered = pool.filter(function (a) { return a.id !== S.memory.lastId; });
      if (filtered.length) pool = filtered;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function yearsAgo(ts) {
    var now = new Date(), d = new Date(ts || 0);
    var y = now.getFullYear() - d.getFullYear();
    return y > 0 ? y : 0;
  }

  function loadState() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_STATE) || 'null');
      if (o && typeof o === 'object') {
        S.state = {
          keep: (o.keep && typeof o.keep === 'object') ? o.keep : {},
          trash: (o.trash && typeof o.trash === 'object') ? o.trash : {},
          filed: (o.filed && typeof o.filed === 'object') ? o.filed : {},
          gone: (o.gone && typeof o.gone === 'object') ? o.gone : {},
          cleaned: (o.cleaned && typeof o.cleaned === 'object') ? o.cleaned : {}
        };
      }
    } catch (e) {}
  }
  function saveState() {
    try { localStorage.setItem(LS_STATE, JSON.stringify(S.state)); } catch (e) {}
  }
  function indexAssets() {
    S.byId = {};
    for (var i = 0; i < S.assets.length; i++) S.byId[S.assets[i].id] = S.assets[i];
  }
  function isProcessed(a) {
    return !!(S.state.keep[a.id] || S.state.trash[a.id] || S.state.filed[a.id] || S.state.gone[a.id]);
  }
  function baseList() {
    var out = [];
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      if (!isProcessed(a)) out.push(a);
    }
    return out;
  }
  function stats() {
    var s = { photos: 0, videos: 0, screenshots: 0, keep: 0, filed: 0, trash: 0, gone: 0 };
    var i;
    for (i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      if (a.t === 'i') s.photos++; else s.videos++;
      if (a.t === 'i' && a.sc) s.screenshots++;
    }
    var k;
    for (k in S.state.keep) if (S.byId[k]) s.keep++;
    for (k in S.state.filed) if (S.byId[k]) s.filed++;
    for (k in S.state.trash) if (S.byId[k]) s.trash++;
    s.gone = Object.keys(S.state.gone).length;
    return s;
  }
  function trashInfo() {
    var items = [], size = 0;
    for (var k in S.state.trash) {
      var a = S.byId[k];
      if (a) { items.push(a); size += a.s || 0; }
    }
    return { n: items.length, size: size, items: items };
  }
  function albumList() {
    var map = {};
    for (var i = 0; i < S.assets.length; i++) {
      var b = (S.assets[i].b || '').trim();
      if (!b) continue;
      map[b] = (map[b] || 0) + 1;
    }
    var out = [];
    for (var k in map) out.push({ name: k, count: map[k] });
    out.sort(function (x, y) { return y.count - x.count; });
    return out;
  }
  function monthList() {
    var map = {};
    for (var i = 0; i < S.pending.length; i++) {
      var k = monthKey(S.pending[i].d);
      map[k] = (map[k] || 0) + 1;
    }
    var out = [];
    for (var m in map) out.push({ key: m, count: map[m] });
    out.sort(function (x, y) { return x.key < y.key ? 1 : -1; });
    return out;
  }
  function monthCounts() {
    var map = {};
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      var k = monthKey(a.d);
      if (!map[k]) map[k] = { key: k, total: 0, pending: 0 };
      map[k].total++;
      if (!isProcessed(a)) map[k].pending++;
    }
    return map;
  }
  function pendingMonths() {
    var map = {};
    for (var i = 0; i < S.pending.length; i++) {
      var k = monthKey(S.pending[i].d);
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }
  function syncCleaned() {
    if (!S.loaded) return;
    var mc = monthCounts();
    var changed = false;
    for (var k in mc) {
      if (mc[k].pending === 0 && !S.state.cleaned[k]) {
        S.state.cleaned[k] = Date.now();
        changed = true;
      } else if (mc[k].pending > 0 && S.state.cleaned[k]) {
        delete S.state.cleaned[k];
        changed = true;
      }
    }
    if (changed) saveState();
  }
  function cleanedMonthCount() {
    var n = 0;
    for (var k in S.state.cleaned) if (S.state.cleaned[k]) n++;
    return n;
  }
  function pickRandomMonth() {
    var map = pendingMonths();
    var keys = Object.keys(map);
    if (!keys.length) return null;
    var cur = S.filter.type === 'month' ? S.filter.month : null;
    if (keys.length > 1 && cur) {
      keys = keys.filter(function (k) { return k !== cur; });
    }
    return keys[Math.floor(Math.random() * keys.length)];
  }
  function randomStartMonth() {
    var m = pickRandomMonth();
    if (!m) { toast('没有未清理的时间段了'); return; }
    S.filter = { type: 'month', month: m };
    S.randomMode = true;
    S.deckReset = true;
    if (!$('monthSheet').classList.contains('hidden')) closeMonthSheet();
    recomputeDeck(); renderDeck();
    toast('随机到 ' + monthLabel(m));
  }
  function advanceRandomIfNeeded() {
    if (!S.randomMode) return false;
    if (S.filter.type !== 'month' || !S.filter.month) return false;
    if (pendingMonths()[S.filter.month]) return false;
    var next = pickRandomMonth();
    if (next) {
      S.filter = { type: 'month', month: next };
      S.deckReset = true;
      recomputeDeck();
      toast('下一组：' + monthLabel(next));
      return true;
    }
    S.randomMode = false;
    S.filter = { type: 'all', month: null };
    S.deckReset = true;
    recomputeDeck();
    toast('没清理的时间段都清完了');
    return true;
  }
  function applyFilter(list) {
    var f = S.filter;
    if (f.type === 'screenshot') {
      return list.filter(function (a) { return a.t === 'i' && a.sc; });
    }
    if (f.type === 'video') {
      return list.filter(function (a) { return a.t === 'v'; });
    }
    if (f.type === 'photo') {
      return list.filter(function (a) { return a.t === 'i'; });
    }
    if (f.type === 'large') {
      return list.filter(function (a) { return (a.s || 0) >= LARGE; });
    }
    if (f.type === 'month' && f.month) {
      return list.filter(function (a) { return monthKey(a.d) === f.month; });
    }
    if (f.type === 'year' && f.year) {
      return list.filter(function (a) { return monthKey(a.d).slice(0, 4) === f.year; });
    }
    if (f.type === 'album' && f.album) {
      return list.filter(function (a) { return (a.b || '') === f.album; });
    }
    return list.slice();
  }

  // ---------- deck & filter UI ----------

  function countFilters() {
    var c = { all: S.pending.length, screenshot: 0, video: 0, large: 0 };
    for (var i = 0; i < S.pending.length; i++) {
      var a = S.pending[i];
      if (a.t === 'i' && a.sc) c.screenshot++;
      if (a.t === 'v') c.video++;
      if ((a.s || 0) >= LARGE) c.large++;
    }
    return c;
  }

  function updateChips() {
    var c = countFilters();
    var f = S.filter;
    var h = '';
    if (f.type === 'year' && f.year) h += '<button class="chip active" data-f="all">' + esc(f.year) + '年 ×</button>';
    if (f.type === 'album' && f.album) h += '<button class="chip active" data-f="all">' + esc(f.album) + ' ×</button>';
    if (f.type === 'photo') h += '<button class="chip active" data-f="all">照片 ×</button>';
    h += '<button class="chip' + (f.type === 'all' ? ' active' : '') + '" data-f="all">全部 <em>' + c.all + '</em></button>';
    h += '<button class="chip' + (f.type === 'screenshot' ? ' active' : '') + '" data-f="screenshot">截图 <em>' + c.screenshot + '</em></button>';
    h += '<button class="chip' + (f.type === 'video' ? ' active' : '') + '" data-f="video">视频 <em>' + c.video + '</em></button>';
    h += '<button class="chip' + (f.type === 'large' ? ' active' : '') + '" data-f="large">大文件 <em>' + c.large + '</em></button>';
    var ml = (f.type === 'month' && f.month) ? ((S.randomMode ? '🎲 ' : '') + monthLabel(f.month)) : '时间段';
    h += '<button class="chip' + (f.type === 'month' ? ' active' : '') + '" data-f="month">' + esc(ml) + ' ▾</button>';
    h += '<button class="chip chip-similar" data-f="similar">相似内容</button>';
    $('chips').innerHTML = h;
  }

  function updateHeader() {
    if (!S.loaded) { $('counter').textContent = '正在读取…'; return; }
    var total = S.assets.length;
    var done = total - S.pending.length;
    if (S.pending.length) {
      $('counter').innerHTML = '<b>待整理 ' + S.pending.length + '</b><span>已处理 ' + done + '</span>';
    } else {
      $('counter').textContent = '已整理完 · 共 ' + total + ' 项';
    }
  }

  function updateUndoButton() { $('undoBtn').disabled = !S.history.length; }

  function updateTrashBadge() {
    var t = trashInfo();
    $('trashCount').textContent = t.n;
    $('trashBtn').classList.toggle('has', t.n > 0);
  }

  function topDeckAsset() { return (S.deck && S.deck.length) ? S.deck[S.deckPos] : null; }

  function updateAlbumBar() {
    var cur = topDeckAsset();
    var albums = albumList().filter(function (x) { return !cur || x.name !== cur.b; }).slice(0, 6);
    var h = '<button class="chip album-chip accent" data-album-open="1">' + icon('folder') + '归档到相册…</button>';
    for (var i = 0; i < albums.length; i++) {
      var al = albums[i];
      h += '<button class="chip album-chip" data-album-quick="' + esc(al.name) + '">' + esc(al.name) + ' <em>' + al.count + '</em></button>';
    }
    $('albumBar').innerHTML = h;
  }

  function recomputeDeck() {
    var old = S.deck || [];
    var curId = old[S.deckPos] ? old[S.deckPos].id : null;
    var oldPos = S.deckPos || 0;
    S.pending = baseList();
    S.deck = applyFilter(S.pending);
    if (S.deckReset) {
      S.deckPos = 0;
      S.deckReset = false;
    } else if (curId != null) {
      var ni = -1;
      for (var di = 0; di < S.deck.length; di++) {
        if (S.deck[di].id === curId) { ni = di; break; }
      }
      S.deckPos = ni >= 0 ? ni : oldPos;
    }
    if (!(S.deckPos >= 0)) S.deckPos = 0;
    if (S.deckPos >= S.deck.length) S.deckPos = Math.max(0, S.deck.length - 1);
    syncCleaned();
    updateChips();
    updateHeader();
    updateTrashBadge();
    updateUndoButton();
    updateAlbumBar();
    if (S.screen === 'home') renderHome();
  }

  function buildCard(a, idx) {
    var isPrev = idx === 'prev';
    var el = document.createElement('div');
    el.className = isPrev ? 'card posprev' : 'card pos' + idx;
    if (idx === 0) el.id = 'card0';
    var badge = '';
    if (a.t === 'v') badge = '<span class="pill">视频 ' + fmtDur(a.du) + '</span>';
    else if (a.sc) badge = '<span class="pill">截图</span>';
    el.innerHTML =
      '<div class="card-media">' +
        '<div class="card-bg"></div>' +
        '<img class="card-img" draggable="false" src="' + cardThumbUrl(a) + '" alt="">' +
        '<div class="card-top">' + badge + '</div>' +
        '<div class="card-grad"></div>' +
        '<div class="hint hint-trash">丢弃</div>' +
        '<div class="hint hint-keep">保留</div>' +
        '<div class="noimg-tip">无法预览</div>' +
      '</div>' +
      '<div class="card-bottom">' +
        '<div class="card-name">' + esc(a.n) + '</div>' +
        '<div class="card-meta">' + fmtSize(a.s) + ' · ' + fmtDate(a.d) + (a.b ? ' · ' + esc(a.b) : '') + '</div>' +
      '</div>';
    var img = el.querySelector('.card-img');
    img.addEventListener('error', function () { el.classList.add('noimg'); img.style.visibility = 'hidden'; });
    if (idx === 0) bindSwipe(el, a);
    return el;
  }

  function cardTransform(x, y) {
    var rot = Math.max(-14, Math.min(14, x / 28));
    return 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + rot + 'deg)';
  }

  function setStackProgress(p) {
    p = Math.max(0, Math.min(1, p));
    var els = S.stackEls || [];
    var c1 = els[1], c2 = els[2];
    if (c1) {
      c1.style.transform = 'translate3d(0,' + (8 * (1 - p)) + 'px,0) scale(' + (0.96 + 0.04 * p) + ')';
      c1.style.opacity = String(0.94 + 0.06 * p);
    }
    if (c2) {
      c2.style.transform = 'translate3d(0,' + (16 - 8 * p) + 'px,0) scale(' + (0.925 + 0.035 * p) + ')';
      c2.style.opacity = String(0.84 + 0.10 * p);
    }
  }

  function bindSwipe(el, a) {
    var x = 0, y = 0;
    var pid = null, dragging = false, moved = false, t0 = 0, sx = 0, sy = 0;
    var hist = [];
    var xSpring = null, ySpring = null;
    var hintTrash = el.querySelector('.hint-trash');
    var hintKeep = el.querySelector('.hint-keep');
    var h = el.offsetHeight || 600;
    var axis = null;
    var w = el.offsetWidth || 320;
    var prevEl = null;

    function ensurePrev() {
      if (prevEl || S.deckPos <= 0) return;
      var pa = S.deck[S.deckPos - 1];
      if (!pa) return;
      w = w || el.offsetWidth || 320;
      var pe = buildCard(pa, 'prev');
      pe.style.pointerEvents = 'none';
      pe.style.transform = 'translate3d(' + (-w) + 'px,0,0) scale(.96)';
      pe.style.opacity = '.9';
      var layer = $('cardLayer');
      if (layer) layer.insertBefore(pe, el);
      prevEl = pe;
    }

    function removePrev() {
      if (prevEl && prevEl.parentNode) prevEl.parentNode.removeChild(prevEl);
      prevEl = null;
    }

    function apply() {
      if (axis === 'h') {
        y = 0;
        el.style.transform = cardTransform(x, 0);
        el.style.opacity = '1';
        if (hintTrash) hintTrash.style.opacity = '0';
        if (hintKeep) hintKeep.style.opacity = '0';
        var nx = Math.max(0, Math.min(1, -x / w));
        setStackProgress(nx);
        if (prevEl) {
          var pr = Math.max(0, Math.min(1, x / w));
          prevEl.style.transform = 'translate3d(' + (x - w) + 'px,0,0) scale(' + (0.96 + 0.04 * pr) + ')';
          prevEl.style.opacity = String(0.9 + 0.1 * pr);
        }
        return;
      }
      el.style.transform = cardTransform(x, y);
      var ay = Math.abs(y);
      var op = 1 - Math.max(0, ay - 30) / (h * 0.75);
      el.style.opacity = String(Math.max(0, Math.min(1, op)));
      var p = Math.min(1, ay / THRESH);
      if (hintTrash) hintTrash.style.opacity = String(y < 0 ? p : 0);
      if (hintKeep) hintKeep.style.opacity = String(y > 0 ? p : 0);
      setStackProgress(p);
    }

    function stopSprings() {
      if (xSpring) { xSpring.stop(); xSpring = null; }
      if (ySpring) { ySpring.stop(); ySpring = null; }
    }

    function springTo(tx, ty, ivx, ivy, damping, response, done) {
      stopSprings();
      if (Motion.reduced) { x = tx; y = ty; apply(); if (done) done(); return; }
      var left = 2;
      function settle() { left--; if (left <= 0 && done) done(); }
      xSpring = new Motion.Spring({
        from: x, to: tx, velocity: ivx, damping: damping, response: response,
        onUpdate: function (v) { x = v; apply(); },
        onRest: function () { x = tx; xSpring = null; settle(); }
      });
      ySpring = new Motion.Spring({
        from: y, to: ty, velocity: ivy, damping: damping, response: response,
        onUpdate: function (v) { y = v; apply(); },
        onRest: function () { y = ty; ySpring = null; settle(); }
      });
    }

    function resetHorizontal() {
      removePrev();
      axis = null;
      x = 0; y = 0;
      el.style.transform = cardTransform(0, 0);
      el.style.opacity = '1';
      if (hintTrash) hintTrash.style.opacity = '0';
      if (hintKeep) hintKeep.style.opacity = '0';
      setStackProgress(0);
    }

    function snapBackHorizontal(vx) {
      if (Motion.reduced) { resetHorizontal(); return; }
      stopSprings();
      xSpring = new Motion.Spring({
        from: x, to: 0, velocity: vx, damping: 1, response: 0.34,
        onUpdate: function (v) { x = v; apply(); },
        onRest: function () { x = 0; xSpring = null; resetHorizontal(); }
      });
    }

    function commitNext(x0, vx) {
      if (S.cardAnim) return;
      S.cardAnim = true;
      var W = w || el.offsetWidth || 320;
      var p0 = Math.max(0, Math.min(1, -x0 / W));
      var topDone = false, stackDone = false, finished = false;
      var topSpring = null, stackSpring = null;
      haptic(6);
      function finish() {
        if (finished) return;
        finished = true;
        if (topSpring) topSpring.stop();
        if (stackSpring) stackSpring.stop();
        S.cardAnim = false;
        S.deckPos = Math.min(S.deck.length - 1, S.deckPos + 1);
        renderDeck();
      }
      var fallback = setTimeout(finish, 620);
      if (Motion.reduced) { clearTimeout(fallback); finish(); return; }
      function maybe() {
        if (topDone && stackDone) { clearTimeout(fallback); finish(); }
      }
      topSpring = new Motion.Spring({
        from: x0, to: -W * 1.15, velocity: vx, damping: 0.9, response: 0.34,
        onUpdate: function (v) { el.style.transform = cardTransform(v, 0); el.style.opacity = '1'; },
        onRest: function () { topDone = true; maybe(); }
      });
      if (S.stackEls[1]) {
        stackSpring = new Motion.Spring({
          from: p0, to: 1, velocity: Math.abs(vx) / W, damping: 0.9, response: 0.32,
          onUpdate: function (v) { setStackProgress(v); },
          onRest: function () { stackDone = true; maybe(); }
        });
      } else {
        stackDone = true;
      }
    }

    function commitPrev(x0, vx) {
      if (S.cardAnim || !prevEl) return;
      S.cardAnim = true;
      var W = w || el.offsetWidth || 320;
      var pe = prevEl;
      var topDone = false, prevDone = false, finished = false;
      var topSpring = null, prevSpring = null;
      haptic(6);
      function finish() {
        if (finished) return;
        finished = true;
        if (topSpring) topSpring.stop();
        if (prevSpring) prevSpring.stop();
        S.cardAnim = false;
        S.deckPos = Math.max(0, S.deckPos - 1);
        renderDeck();
      }
      var fallback = setTimeout(finish, 620);
      if (Motion.reduced) { clearTimeout(fallback); finish(); return; }
      function maybe() {
        if (topDone && prevDone) { clearTimeout(fallback); finish(); }
      }
      topSpring = new Motion.Spring({
        from: x0, to: W * 1.15, velocity: vx, damping: 0.9, response: 0.34,
        onUpdate: function (v) { el.style.transform = cardTransform(v, 0); el.style.opacity = '1'; },
        onRest: function () { topDone = true; maybe(); }
      });
      var p0x = x0 - W;
      prevSpring = new Motion.Spring({
        from: p0x, to: 0, velocity: vx, damping: 0.9, response: 0.34,
        onUpdate: function (v) {
          var pr = 1 - Math.min(1, Math.abs(v) / W);
          pe.style.transform = 'translate3d(' + v + 'px,0,0) scale(' + (0.96 + 0.04 * pr) + ')';
          pe.style.opacity = String(0.9 + 0.1 * pr);
        },
        onRest: function () { prevDone = true; maybe(); }
      });
    }

    el.addEventListener('pointerdown', function (e) {
      if (S.busy || S.cardAnim || topDeckAsset() !== a || e.button === 2) return;
      stopSprings();
      dragging = true; moved = false; pid = e.pointerId;
      axis = null;
      sx = e.clientX - x; sy = e.clientY - y;
      t0 = performance.now();
      h = el.offsetHeight || h;
      w = el.offsetWidth || w;
      hist = [{ t: t0, x: e.clientX, y: e.clientY }];
      el.style.transition = 'none';
      try { el.setPointerCapture(pid); } catch (err) {}
    });

    el.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== pid) return;
      var now = performance.now();
      x = e.clientX - sx;
      y = e.clientY - sy;
      if (!moved && (Math.abs(x) > 6 || Math.abs(y) > 6)) {
        moved = true;
        axis = Math.abs(x) > Math.abs(y) ? 'h' : 'v';
        if (axis === 'h') {
          w = el.offsetWidth || w;
          if (x > 0) ensurePrev();
        } else if (prevEl) {
          removePrev();
        }
      }
      if (axis === 'h') {
        var hasNext = S.deckPos < S.deck.length - 1;
        var hasPrev = S.deckPos > 0;
        if (x < 0 && !hasNext) x = -Motion.rubberband(-x, 160, 0.55);
        if (x > 0 && !hasPrev) x = Motion.rubberband(x, 160, 0.55);
        if (x > 0) ensurePrev();
      }
      hist.push({ t: now, x: e.clientX, y: e.clientY });
      while (hist.length > 2 && now - hist[0].t > 90) hist.shift();
      apply();
    }, { passive: true });

    function velocity() {
      if (hist.length < 2) return { vx: 0, vy: 0 };
      var b = hist[hist.length - 1];
      if (performance.now() - b.t > 100) return { vx: 0, vy: 0 };
      var a0 = hist[0];
      while (hist.length > 2 && a0.t < b.t - 90) { hist.shift(); a0 = hist[0]; }
      var dt = (b.t - a0.t) / 1000;
      if (dt < 0.008) return { vx: 0, vy: 0 };
      return { vx: (b.x - a0.x) / dt, vy: (b.y - a0.y) / dt };
    }

    function finish(e) {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false;
      var dt = performance.now() - t0;
      var v = velocity();
      if (!moved && dt < 450) {
        springTo(0, 0, 0, 0, 1, 0.32);
        openPreview(a);
        return;
      }
      if (axis === 'h') {
        var projx = x + Motion.project(v.vx);
        var go = Math.abs(x) > 24 && (Math.abs(projx) > w * 0.22 || Math.abs(v.vx) > 520);
        if (go && x < 0 && S.deckPos < S.deck.length - 1) { commitNext(x, v.vx); return; }
        if (go && x > 0 && S.deckPos > 0 && prevEl) { commitPrev(x, v.vx); return; }
        snapBackHorizontal(v.vx);
        return;
      }
      var py = y + Motion.project(v.vy);
      var px = x + Motion.project(v.vx);
      var vertical = Math.abs(y) > Math.abs(x) * 0.8 && Math.abs(py) >= Math.abs(px);
      if (vertical && Math.abs(y) > 24 && Math.abs(py) > THRESH) {
        finalizeSwipe(py < 0 ? 'trash' : 'keep', el, a, x, y, v.vx, v.vy);
        return;
      }
      springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
    }
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
  }

  function renderDeck() {
    var layer = $('cardLayer');
    layer.innerHTML = '';
    S.stackEls = [];
    if (!S.loaded) { $('empty').classList.add('hidden'); return; }
    if (!S.assets.length) {
      $('empty').classList.remove('hidden');
      $('emptyTitle').textContent = '没有读取到照片或视频';
      $('emptyText').textContent = S.perm === 'partial'
        ? '当前只授权了部分照片，允许访问全部后再试。'
        : '检查相册权限，或点“刷新相册”。';
      $('emptyActions').innerHTML = '<button class="btn primary" id="emptyPerm">允许访问相册</button><button class="btn" id="emptyRefresh">刷新相册</button>';
      $('emptyPerm').onclick = requestPerm;
      $('emptyRefresh').onclick = refreshLibrary;
      return;
    }
    if (!S.deck.length) {
      $('empty').classList.remove('hidden');
      $('emptyTitle').textContent = S.pending.length ? '这一组已经清完了' : '全部整理完了';
      var st = stats();
      $('emptyText').textContent = '已保留 ' + st.keep + ' · 已归档 ' + st.filed + ' · 待删 ' + st.trash + ' · 已移入回收站 ' + st.gone;
      var acts = '';
      if (S.pending.length) acts += '<button class="btn primary" id="emptyRandom">' + icon('shuffle') + '随机一个时间段</button><button class="btn" id="emptyAll">看全部待整理</button>';
      if (st.trash > 0) acts += '<button class="btn danger" id="emptyTrash">清空待删箱（' + st.trash + '）</button>';
      if (!acts) acts = '<button class="btn" id="emptySettings">打开设置</button>';
      $('emptyActions').innerHTML = acts;
      if ($('emptyRandom')) $('emptyRandom').onclick = randomStartMonth;
      if ($('emptyAll')) $('emptyAll').onclick = function () { S.randomMode = false; S.filter = { type: 'all', month: null }; S.deckReset = true; recomputeDeck(); renderDeck(); };
      if ($('emptyTrash')) $('emptyTrash').onclick = emptyTrash;
      if ($('emptySettings')) $('emptySettings').onclick = openSettings;
      return;
    }
    $('empty').classList.add('hidden');
    var show = S.deck.slice(S.deckPos, S.deckPos + 3);
    for (var i = show.length - 1; i >= 0; i--) layer.appendChild(buildCard(show[i], i));
    var kids = layer.children;
    for (var k = 0; k < kids.length; k++) {
      var mm = /pos(\d)/.exec(kids[k].className || '');
      if (mm) S.stackEls[+mm[1]] = kids[k];
    }
    if (!S.hintShown) {
      var ch = $('card0');
      if (ch) {
        var tip = document.createElement('div');
        tip.className = 'first-hint';
        tip.textContent = '↑ 丢弃 · ↓ 保留 · 左右翻看 · 点图看大图';
        (ch.querySelector('.card-media') || ch).appendChild(tip);
      }
    }
  }

  function applyDecision(a, action) {
    var id = a.id;
    if (action === 'trash') {
      delete S.state.keep[id];
      S.state.trash[id] = Date.now();
      S.history.push({ id: id, action: 'trash' });
    } else if (action === 'keep') {
      delete S.state.trash[id];
      S.state.keep[id] = true;
      S.history.push({ id: id, action: 'keep' });
    }
    if (!S.hintShown) {
      S.hintShown = true;
      try { localStorage.setItem(LS_HINT, '1'); } catch (e) {}
    }
    saveState();
  }

  function finalizeSwipe(action, el, a, x, y, vx, vy) {
    if (topDeckAsset() !== a) return;
    var dir = action === 'trash' ? -1 : 1;
    setStackProgress(1);
    haptic(action === 'trash' ? 14 : 10);
    var fly = $('flyLayer');
    if (fly) {
      el.id = '';
      el.classList.add('flying');
      fly.appendChild(el);
    } else if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
    applyDecision(a, action);
    recomputeDeck();
    advanceRandomIfNeeded();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'settings') renderSettings();
    if (fly) flyOut(el, x, y, vx, vy, dir);
  }

  function flyOut(el, x0, y0, vx, vy, dir) {
    if (Motion.reduced) {
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
    }
    var rect = el.getBoundingClientRect();
    var baseTop = rect.top - y0;
    var h = el.offsetHeight || 600;
    var ty = dir < 0 ? -(baseTop + h + 80) : (window.innerHeight - baseTop + 80);
    var tx = x0 + vx * 0.03;
    var cx = x0, cy = y0;
    var pending = 2, removed = false;
    function remove() {
      if (removed) return;
      removed = true;
      if (el.parentNode) el.parentNode.removeChild(el);
    }
    function upd() {
      el.style.transform = cardTransform(cx, cy);
      var acy = Math.abs(cy);
      var op = 1 - Math.max(0, acy - 20) / (h * 0.9);
      el.style.opacity = String(Math.max(0, Math.min(1, op)));
    }
    function one() {
      pending--;
      if (pending <= 0) remove();
    }
    new Motion.Spring({ from: cx, to: tx, velocity: vx, damping: 0.9, response: 0.34, onUpdate: function (v) { cx = v; upd(); }, onRest: one });
    new Motion.Spring({ from: cy, to: ty, velocity: vy, damping: 0.9, response: 0.34, onUpdate: function (v) { cy = v; upd(); }, onRest: one });
    setTimeout(remove, 800);
  }

  function undoLast() {
    if (S.busy) return;
    while (S.history.length) {
      var last = S.history.pop();
      if (last.action === 'trash' && S.state.trash[last.id]) {
        delete S.state.trash[last.id];
        saveState(); recomputeDeck();
        for (var ui = 0; ui < S.deck.length; ui++) { if (S.deck[ui].id === last.id) { S.deckPos = ui; break; } }
        renderDeck();
        if (S.screen === 'trash') renderTrash();
        toast('已撤销，回到待整理');
        return;
      }
      if (last.action === 'keep' && S.state.keep[last.id]) {
        delete S.state.keep[last.id];
        saveState(); recomputeDeck();
        for (var uj = 0; uj < S.deck.length; uj++) { if (S.deck[uj].id === last.id) { S.deckPos = uj; break; } }
        renderDeck();
        toast('已撤销，回到待整理');
        return;
      }
    }
    toast('没有可撤销的操作');
  }

  // ---------- preview ----------

  function previewListFor(a) {
    var list;
    if (S.screen === 'memory') {
      list = (S.memory.list && S.memory.list.length) ? S.memory.list.slice() : (S.pending || []).slice();
      if (list.length < 2) list = (S.pending || []).slice();
    }
    else if (S.screen === 'trash') list = trashInfo().items.slice();
    else {
      list = (S.deck && S.deck.length ? S.deck : S.pending).slice();
      if (list.length < 2) list = (S.pending || []).slice();
    }
    if (!list.length) list = [a];
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === a.id) { idx = i; break; }
    }
    if (idx < 0) { list = [a]; idx = 0; }
    return { list: list, idx: idx };
  }

  function fillPreview(a, i, n) {
    $('pvImg').src = previewThumbUrl(a);
    $('pvName').textContent = a.n;
    $('pvMeta').textContent = fmtSize(a.s) + ' · ' + fmtDate(a.d) + (a.b ? ' · ' + a.b : '') + (a.t === 'v' ? ' · 视频 ' + fmtDur(a.du) : '');
    if ($('pvCount')) $('pvCount').textContent = n > 1 ? ((i + 1) + ' / ' + n) : '';
    var isV = a.t === 'v';
    if ($('pvPlay')) $('pvPlay').classList.toggle('hidden', !isV);
    if ($('pvTip')) {
      $('pvTip').textContent = isV ? (n > 1 ? '左右滑动切换 · 点中间播放' : '点中间播放视频') : '左右滑动切换';
      $('pvTip').classList.toggle('hidden', n < 2 && !isV);
    }
    var btns;
    if (S.state.trash[a.id]) {
      btns = '<button class="btn" data-pv="restore">' + icon('restore') + '<span>恢复</span></button>' +
        '<button class="btn" data-pv="open" aria-label="用系统应用打开">' + icon('open') + '<span>打开</span></button>';
    } else {
      btns = '<button class="btn keep" data-pv="keep">' + icon('heart') + '<span>保留</span></button>' +
        '<button class="btn danger" data-pv="trash">' + icon('trash') + '<span>丢弃</span></button>' +
        '<button class="btn" data-pv="album">' + icon('folder') + '<span>归档…</span></button>' +
        '<button class="btn" data-pv="open" aria-label="用系统应用打开">' + icon('open') + '<span>打开</span></button>';
    }
    $('pvActions').innerHTML = btns;
    var prev = $('pvPrev'), next = $('pvNext');
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= n - 1;
  }

  function openPreview(a) {
    if (!a) return;
    S.previewAsset = a;
    var r = previewListFor(a);
    S.previewList = r.list;
    S.previewIndex = r.idx;
    fillPreview(a, S.previewIndex, S.previewList.length);
    var pv = $('preview');
    var c0 = $('card0');
    var rect = c0 ? c0.getBoundingClientRect() : null;
    if (rect && rect.width > 0) {
      pv.style.setProperty('--pv-x', (rect.left + rect.width / 2 - window.innerWidth / 2) + 'px');
      pv.style.setProperty('--pv-y', (rect.top + rect.height / 2 - window.innerHeight / 2) + 'px');
    } else {
      pv.style.setProperty('--pv-x', '0px');
      pv.style.setProperty('--pv-y', '0px');
    }
    pv.style.transform = '';
    pv.style.opacity = '';
    var stage = pv.querySelector('.pv-stage');
    if (stage) { stage.style.transform = ''; stage.style.opacity = ''; }
    pv.classList.remove('hidden');
    pv.classList.remove('pv-in');
    void pv.offsetWidth;
    pv.classList.add('pv-in');
    syncBack();
  }

  function stopPreviewSpring() {
    if (S.previewSpring) { S.previewSpring.stop(); S.previewSpring = null; }
  }

  function closePreview() {
    stopPreviewSpring();
    var pv = $('preview');
    pv.classList.add('hidden');
    pv.classList.remove('pv-in');
    pv.style.transform = '';
    pv.style.opacity = '';
    pv.style.removeProperty('--pv-x');
    pv.style.removeProperty('--pv-y');
    var stage = pv.querySelector('.pv-stage');
    if (stage) { stage.style.transform = ''; stage.style.opacity = ''; }
    $('pvImg').src = '';
    if ($('pvPlay')) $('pvPlay').classList.add('hidden');
    S.previewAsset = null;
    S.previewList = [];
    S.previewIndex = 0;
    if ($('pvCount')) $('pvCount').textContent = '';
    syncBack();
  }

  function previewStep(dir) {
    var list = S.previewList || [];
    if (list.length < 2) return;
    var ni = S.previewIndex + dir;
    if (ni < 0 || ni >= list.length) { haptic(6); return; }
    S.previewIndex = ni;
    var a = list[ni];
    S.previewAsset = a;
    fillPreview(a, ni, list.length);
    if (Motion.reduced) return;
    var stage = document.querySelector('#preview .pv-stage');
    if (stage && stage.animate) {
      try {
        stage.animate([
          { transform: 'translate3d(' + (dir * 32) + 'px,0,0)', opacity: 0.35 },
          { transform: 'translate3d(0,0,0)', opacity: 1 }
        ], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
      } catch (e) {}
    }
  }

  function bindPreviewDrag() {
    var pv = $('preview');
    if (!pv) return;
    var pid = null, dragging = false, sx = 0, sy = 0, dx = 0, dy = 0, axis = null, hist = [];
    function stageEl() { return pv.querySelector('.pv-stage'); }
    function resetStage() {
      var st = stageEl();
      if (st) { st.style.transform = ''; st.style.opacity = ''; }
    }
    function setDrag(v) {
      dy = v;
      pv.style.transform = 'translate3d(0,' + dy + 'px,0) scale(' + (1 - 0.04 * Math.min(1, Math.max(0, dy) / 300)) + ')';
      var op = 0.25 + 0.75 * (1 - Math.max(0, dy) / (window.innerHeight * 0.5));
      pv.style.opacity = String(Math.max(0.25, Math.min(1, op)));
    }
    function allowedTarget(t) { return t && t.closest && !t.closest('button, input, .pv-foot'); }
    function begin(px, py) {
      stopPreviewSpring();
      pv.classList.remove('pv-in');
      dragging = true;
      sx = px; sy = py; dx = 0; dy = 0; axis = null;
      hist = [{ t: performance.now(), x: px, y: py }];
      resetStage();
    }
    pv.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      if (e.button === 2 || pv.classList.contains('hidden')) return;
      if (!allowedTarget(e.target)) return;
      begin(e.clientX, e.clientY);
      pid = e.pointerId;
      try { pv.setPointerCapture(pid); } catch (err) {}
    });
    function moveTo(cx, cy) {
      if (!dragging) return;
      var now = performance.now();
      var rawX = cx - sx, rawY = cy - sy;
      hist.push({ t: now, x: cx, y: cy });
      while (hist.length > 2 && now - hist[0].t > 90) hist.shift();
      if (!axis && (Math.abs(rawX) > 8 || Math.abs(rawY) > 8)) {
        axis = Math.abs(rawX) > Math.abs(rawY) ? 'h' : 'v';
      }
      if (axis === 'h') {
        dx = rawX;
        var edge = (S.previewIndex <= 0 && dx > 0) || (S.previewIndex >= S.previewList.length - 1 && dx < 0);
        var vx = edge ? Motion.rubberband(dx, 120, 0.55) : dx;
        var st = stageEl();
        if (st) {
          st.style.transform = 'translate3d(' + vx + 'px,0,0)';
          st.style.opacity = String(Math.max(0.55, 1 - Math.abs(vx) / (window.innerWidth * 1.6)));
        }
        pv.style.transform = ''; pv.style.opacity = '';
      } else if (axis === 'v') {
        dy = rawY;
        if (dy < 0) setDrag(Motion.rubberband(dy, 180, 0.55)); else setDrag(dy);
      }
    }
    pv.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== pid) return;
      moveTo(e.clientX, e.clientY);
    }, { passive: true });
    function velocity() {
      if (hist.length < 2) return { vx: 0, vy: 0 };
      var b = hist[hist.length - 1];
      if (performance.now() - b.t > 100) return { vx: 0, vy: 0 };
      var a0 = hist[0];
      while (hist.length > 2 && a0.t < b.t - 90) { hist.shift(); a0 = hist[0]; }
      var dt = (b.t - a0.t) / 1000;
      if (dt < 0.008) return { vx: 0, vy: 0 };
      return { vx: (b.x - a0.x) / dt, vy: (b.y - a0.y) / dt };
    }
    function finish(e) {
      if (!dragging || (e && e.pointerId !== pid)) return;
      dragging = false;
      var v = velocity();
      if (axis === 'h') {
        var st = stageEl();
        var projx = dx + Motion.project(v.vx);
        if ((projx < -90 || v.vx < -500) && S.previewIndex < S.previewList.length - 1) {
          resetStage();
          previewStep(1);
          return;
        }
        if ((projx > 90 || v.vx > 500) && S.previewIndex > 0) {
          resetStage();
          previewStep(-1);
          return;
        }
        if (st && !Motion.reduced && (Math.abs(dx) > 1 || Math.abs(v.vx) > 10)) {
          var fromX = dx;
          try {
            st.animate([
              { transform: 'translate3d(' + fromX + 'px,0,0)', opacity: 0.75 },
              { transform: 'translate3d(0,0,0)', opacity: 1 }
            ], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
          } catch (err) {}
          setTimeout(resetStage, 250);
        } else {
          resetStage();
        }
        if (Math.abs(dx) > 90) haptic(6);
        dx = 0; axis = null;
        return;
      }
      if (axis === 'v') {
        if (Math.abs(dy) < 6) { pv.style.transform = ''; pv.style.opacity = ''; axis = null; return; }
        if (dy + Motion.project(v.vy) > 140) { closePreview(); return; }
        stopPreviewSpring();
        if (Motion.reduced) { pv.style.transform = ''; pv.style.opacity = ''; axis = null; return; }
        S.previewSpring = new Motion.Spring({
          from: dy, to: 0, velocity: v.vy, damping: 1, response: 0.34,
          onUpdate: function (val) { setDrag(val); },
          onRest: function () {
            pv.style.transform = ''; pv.style.opacity = '';
            S.previewSpring = null;
          }
        });
        axis = null;
        return;
      }
      pv.style.transform = ''; pv.style.opacity = '';
    }
    function cancelDrag() {
      if (!dragging) return;
      dragging = false; pid = null; touchId = null;
      pv.style.transform = ''; pv.style.opacity = '';
      resetStage();
      dx = 0; dy = 0; axis = null;
    }
    var touchId = null;
    pv.addEventListener('touchstart', function (e) {
      if (pv.classList.contains('hidden') || e.touches.length !== 1) return;
      var t = e.touches[0];
      if (!allowedTarget(e.target)) return;
      touchId = t.identifier;
      begin(t.clientX, t.clientY);
    }, { passive: true });
    pv.addEventListener('touchmove', function (e) {
      if (touchId === null) return;
      var t = null;
      for (var i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === touchId) { t = e.touches[i]; break; }
      }
      if (!t) return;
      if (e.cancelable) e.preventDefault();
      moveTo(t.clientX, t.clientY);
    }, { passive: false });
    pv.addEventListener('touchend', function () {
      if (touchId === null) return;
      touchId = null;
      finish();
    }, { passive: true });
    pv.addEventListener('touchcancel', cancelDrag, { passive: true });
    pv.addEventListener('pointerup', finish);
    pv.addEventListener('pointercancel', finish);
  }

  function onPreviewAction(e) {
    var b = e.target.closest('[data-pv]');
    if (!b) return;
    var act = b.getAttribute('data-pv');
    var a = S.previewAsset;
    if (!a) return;
    if (act === 'open') {
      try { window.bridge.openAsset(a.id); } catch (err) { toast('无法打开'); }
      return;
    }
    if (act === 'album') { closePreview(); openAlbumSheet(a); return; }
    if (act === 'restore') { restoreTrash(a.id); closePreview(); return; }
    if (act === 'keep' || act === 'trash') {
      applyDecision(a, act);
      closePreview(); recomputeDeck(); advanceRandomIfNeeded(); renderDeck();
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'memory') memoryAfterDecision(a);
      return;
    }
  }

  // ---------- albums & months ----------

  function sanitizeAlbumName(s) {
    s = String(s == null ? '' : s).replace(/[\\/:*?"<>|\r\n\t]/g, ' ').trim();
    if (s.length > 60) s = s.slice(0, 60).trim();
    return s;
  }

  var sheetCtl = {};

  function sheetVisible(id) {
    var el = $(id);
    return !!el && !el.classList.contains('hidden') && !el.classList.contains('closing');
  }

  function createSheet(id, onClosed) {
    var wrap = $(id);
    var panel = wrap ? wrap.querySelector('.sheet') : null;
    var backdrop = wrap ? wrap.querySelector('.sheet-backdrop') : null;
    var head = wrap ? wrap.querySelector('.sheet-head') : null;
    var y = 0, spring = null, hiddenFully = true, dragVelocity = 0, suppressClickUntil = 0;
    var dragging = false, pid = null, dragBaseY = 0, dragStartY = 0, dragLastY = 0, hist = [], moved = false;

    function hgt() { return (panel && panel.offsetHeight) || 400; }
    function setY(v) {
      y = v;
      if (panel) panel.style.transform = v === 0 ? '' : 'translate3d(0,' + v + 'px,0)';
      if (backdrop) backdrop.style.opacity = String(Math.max(0, Math.min(1, 1 - v / hgt())));
    }
    function stop() { if (spring) { spring.stop(); spring = null; } }
    function settle() {
      spring = null;
      y = 0;
      if (panel) panel.style.transform = '';
      if (backdrop) backdrop.style.opacity = '';
    }
    function finishClose(h) {
      y = h;
      if (panel) panel.style.transform = '';
      if (backdrop) backdrop.style.opacity = '';
      if (wrap) {
        wrap.classList.add('hidden');
        wrap.classList.remove('closing');
      }
      hiddenFully = true;
      syncBack();
      if (onClosed) onClosed();
    }
    function springToZero(v0) {
      stop();
      if (Motion.reduced) { setY(0); if (panel) panel.style.transform = ''; if (backdrop) backdrop.style.opacity = ''; return; }
      spring = new Motion.Spring({
        from: y, to: 0, velocity: v0 || 0, damping: 0.85, response: 0.32,
        onUpdate: function (v) { setY(v); },
        onRest: settle
      });
    }

    function open() {
      if (!wrap || !panel) return;
      var closing = wrap.classList.contains('closing');
      if (!hiddenFully && !wrap.classList.contains('hidden') && !closing) return;
      stop();
      wrap.classList.remove('closing');
      wrap.classList.remove('hidden');
      if (hiddenFully) {
        hiddenFully = false;
        dragVelocity = 0;
        y = hgt();
      }
      syncBack();
      if (Motion.reduced) { setY(0); if (panel) panel.style.transform = ''; if (backdrop) backdrop.style.opacity = ''; return; }
      setY(y);
      if (y === 0) { settle(); return; }
      springToZero(0);
    }

    function close() {
      if (!wrap || hiddenFully) return;
      if (wrap.classList.contains('closing')) return;
      stop();
      var h = hgt();
      wrap.classList.add('closing');
      var v0 = dragVelocity;
      dragVelocity = 0;
      syncBack();
      if (Motion.reduced) { finishClose(h); return; }
      spring = new Motion.Spring({
        from: y, to: h, velocity: v0, damping: 0.9, response: 0.3,
        onUpdate: function (v) { setY(v); },
        onRest: function () { spring = null; finishClose(h); }
      });
    }

    function vel(now) {
      if (hist.length < 2) return 0;
      var b = hist[hist.length - 1];
      if (now - b.t > 100) return 0;
      var a0 = hist[0];
      while (hist.length > 2 && a0.t < b.t - 90) { hist.shift(); a0 = hist[0]; }
      var dt = (b.t - a0.t) / 1000;
      if (dt < 0.008) return 0;
      return (b.y - a0.y) / dt;
    }

    if (head) {
      head.addEventListener('pointerdown', function (e) {
        if (e.button === 2 || hiddenFully || wrap.classList.contains('closing')) return;
        if (e.target.closest('button, input')) return;
        stop();
        dragging = true; moved = false; pid = e.pointerId;
        dragBaseY = y;
        dragStartY = e.clientY; dragLastY = e.clientY;
        hist = [{ t: performance.now(), y: e.clientY }];
        try { head.setPointerCapture(pid); } catch (err) {}
      });
      head.addEventListener('pointermove', function (e) {
        if (!dragging || e.pointerId !== pid) return;
        var now = performance.now();
        var dy = e.clientY - dragStartY;
        if (Math.abs(dy) > 8) moved = true;
        dragLastY = e.clientY;
        hist.push({ t: now, y: e.clientY });
        while (hist.length > 2 && now - hist[0].t > 90) hist.shift();
        var ny = dragBaseY + dy;
        if (ny < 0) ny = -Motion.rubberband(-ny, hgt() * 0.85, 0.55);
        setY(ny);
      }, { passive: true });
      function finish(e) {
        if (!dragging || e.pointerId !== pid) return;
        dragging = false;
        var dy = dragLastY - dragStartY;
        if (!moved && Math.abs(dy) < 8) {
          if (y > 0) springToZero(0);
          return;
        }
        suppressClickUntil = performance.now() + 350;
        var v = vel(performance.now());
        if (y + Motion.project(v) > hgt() * 0.32 || v > 700) {
          dragVelocity = v;
          close();
        } else {
          springToZero(v);
        }
      }
      head.addEventListener('pointerup', finish);
      head.addEventListener('pointercancel', finish);
      head.addEventListener('click', function (e) {
        if (performance.now() < suppressClickUntil) {
          e.stopPropagation();
          e.preventDefault();
        }
      }, true);
    }

    return { open: open, close: close, isOpen: function () { return !hiddenFully && !wrap.classList.contains('hidden'); } };
  }

  function initSheets() {
    sheetCtl.album = createSheet('albumSheet', function () { S.albumTarget = null; });
    sheetCtl.month = createSheet('monthSheet');
  }

  function openAlbumSheet(target) {
    S.albumTarget = target || topDeckAsset() || null;
    if (!S.albumTarget) { toast('先选一张照片'); return; }
    S.albumSearch = '';
    $('albumSearch').value = '';
    $('albumNewInput').value = '';
    renderAlbumList();
    if (sheetCtl.album) sheetCtl.album.open();
    else { $('albumSheet').classList.remove('hidden'); syncBack(); }
  }

  function closeAlbumSheet() {
    if (sheetCtl.album) sheetCtl.album.close();
    else { $('albumSheet').classList.add('hidden'); syncBack(); }
    S.albumTarget = null;
  }

  function renderAlbumList() {
    var target = S.albumTarget;
    var q = (S.albumSearch || '').trim().toLowerCase();
    var albums = albumList().filter(function (x) { return !q || x.name.toLowerCase().indexOf(q) >= 0; });
    var html = '';
    if (!albums.length) html = '<div class="sheet-empty">没有匹配的相册</div>';
    for (var i = 0; i < albums.length; i++) {
      var al = albums[i];
      var cur = !!(target && al.name === target.b);
      html += '<button class="album-row' + (cur ? ' disabled' : '') + '" data-album="' + esc(al.name) + '"' + (cur ? ' disabled' : '') + '>' +
        '<span class="album-name">' + esc(al.name) + '</span>' +
        '<span class="album-meta">' + (cur ? '当前相册' : al.count + ' 项') + '</span></button>';
    }
    $('albumList').innerHTML = html;
  }

  function onAlbumPick(e) {
    var b = e.target.closest('[data-album]');
    if (!b || b.disabled) return;
    var name = b.getAttribute('data-album');
    var a = S.albumTarget;
    closeAlbumSheet();
    fileAsset(a, name);
  }

  function onAlbumNew() {
    var raw = ($('albumNewInput').value || '').trim();
    if (!raw) { toast('请输入相册名'); return; }
    var name = sanitizeAlbumName(raw);
    if (!name) { toast('相册名无效'); return; }
    var a = S.albumTarget;
    closeAlbumSheet();
    fileAsset(a, name);
  }

  function onAlbumBarClick(e) {
    if (e.target.closest('[data-album-open]')) { openAlbumSheet(topDeckAsset()); return; }
    var q = e.target.closest('[data-album-quick]');
    if (q) fileAsset(topDeckAsset(), q.getAttribute('data-album-quick'));
  }

  function fileAsset(a, album) {
    if (!a) { toast('先选一张照片'); return; }
    if (S.busy) return;
    var name = sanitizeAlbumName(album);
    if (!name) { toast('相册名无效'); return; }
    S.busy = true;
    busyShow('等待系统授权…');
    try {
      window.bridge.moveToAlbum(JSON.stringify([a.id]), name);
    } catch (e) {
      S.busy = false; busyHide(); toast('调用失败');
    }
  }

  function openMonthSheet() {
    renderMonthList();
    if (sheetCtl.month) sheetCtl.month.open();
    else { $('monthSheet').classList.remove('hidden'); syncBack(); }
  }
  function closeMonthSheet() {
    if (sheetCtl.month) sheetCtl.month.close();
    else { $('monthSheet').classList.add('hidden'); syncBack(); }
  }

  function renderMonthList() {
    var mc = monthCounts();
    var f = S.filter;
    var keys = Object.keys(mc);
    keys.sort(function (x, y) { return x < y ? 1 : -1; });
    var pendingKeys = keys.filter(function (k) { return mc[k].pending > 0; });
    var cleanedKeys = keys.filter(function (k) { return mc[k].pending === 0; });
    var html = '';
    if (pendingKeys.length) {
      html += '<button class="month-row random-row" data-month-random="1">🎲 随机一个没清理的时间段 <em>' + pendingKeys.length + ' 个可选</em></button>';
    } else {
      html += '<button class="month-row random-row" disabled>🎲 没有未清理的时间段了</button>';
    }
    html += '<button class="month-row' + (f.type !== 'month' ? ' active' : '') + '" data-month="">全部月份 <em>' + S.pending.length + ' 项</em></button>';
    for (var i = 0; i < pendingKeys.length; i++) {
      var k = pendingKeys[i];
      html += '<button class="month-row' + (f.type === 'month' && f.month === k ? ' active' : '') + '" data-month="' + k + '">' + esc(monthLabel(k)) + ' <em>' + mc[k].pending + ' 项</em></button>';
    }
    if (cleanedKeys.length) {
      html += '<div class="month-sep"><span>已清理（随机不会再抽到）</span></div>';
      for (var j = 0; j < cleanedKeys.length; j++) {
        html += '<div class="month-row cleaned"><span>' + esc(monthLabel(cleanedKeys[j])) + '</span><em>✓ 已清理</em></div>';
      }
    }
    $('monthList').innerHTML = html;
  }

  function onMonthPick(e) {
    var rnd = e.target.closest('[data-month-random]');
    if (rnd) { randomStartMonth(); return; }
    var b = e.target.closest('[data-month]');
    if (!b || b.disabled) return;
    var m = b.getAttribute('data-month');
    S.randomMode = false;
    S.filter = m ? { type: 'month', month: m } : { type: 'all', month: null };
    S.deckReset = true;
    closeMonthSheet();
    recomputeDeck(); renderDeck();
    if (S.screen !== 'deck') showScreen('deck');
  }

  // ---------- similar content (photos / videos / screenshots) ----------

  function popcount32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    x = (x + (x >>> 4)) & 0x0F0F0F0F;
    return (Math.imul(x, 0x01010101) >>> 24);
  }
  function hamBits(a, b) { return popcount32(a.hi ^ b.hi) + popcount32(a.lo ^ b.lo); }

  function similarTypeLabel(type) {
    if (type === 'video') return '视频';
    if (type === 'screenshot') return '截图';
    if (!type || type === 'all') return '内容';
    return '照片';
  }
  function matchesSimilarType(a, type) {
    if (!type || type === 'all') return true;
    if (type === 'video') return a.t === 'v';
    if (type === 'screenshot') return a.t === 'i' && !!a.sc;
    return a.t === 'i' && !a.sc;
  }
  function similarScopeList() {
    var st = S.similar;
    var out = [];
    for (var i = 0; i < S.pending.length; i++) {
      var a = S.pending[i];
      if (!matchesSimilarType(a, st.type)) continue;
      if (st.month && monthKey(a.d) !== st.month) continue;
      out.push(a);
    }
    return out;
  }
  function similarMonthOptions() {
    var st = S.similar;
    var map = {};
    for (var i = 0; i < S.pending.length; i++) {
      var a = S.pending[i];
      if (!matchesSimilarType(a, st.type)) continue;
      var k = monthKey(a.d);
      if (!map[k]) map[k] = { key: k, count: 0 };
      map[k].count++;
    }
    var arr = Object.keys(map).map(function (k) { return map[k]; });
    arr.sort(function (x, y) { return x.key < y.key ? 1 : -1; });
    return arr;
  }
  function similarRangeBar() {
    var st = S.similar;
    var types = [['all', '全部'], ['photo', '照片'], ['video', '视频'], ['screenshot', '截图']];
    var h = '<div class="range-bar">';
    h += '<div class="range-label">类型</div><div class="chips range-chips">';
    for (var i = 0; i < types.length; i++) {
      h += '<button class="chip' + (st.type === types[i][0] ? ' active' : '') + '" data-sim-type="' + types[i][0] + '">' + types[i][1] + '</button>';
    }
    h += '</div><div class="range-label">时间</div><div class="chips range-chips">';
    h += '<button class="chip' + (!st.month ? ' active' : '') + '" data-sim-month="">全部时间</button>';
    var months = similarMonthOptions();
    for (i = 0; i < months.length; i++) {
      h += '<button class="chip' + (st.month === months[i].key ? ' active' : '') + '" data-sim-month="' + esc(months[i].key) + '">' + esc(monthLabelShort(months[i].key)) + ' <em>' + months[i].count + '</em></button>';
    }
    h += '</div></div>';
    return h;
  }
  function similarScopeDesc() {
    var st = S.similar;
    var parts = [];
    parts.push(st.type === 'all' ? '全部类型' : similarTypeLabel(st.type));
    if (st.month) parts.push(monthLabel(st.month));
    return parts.join(' · ');
  }

  function buildSimilarGroups() {
    var entries = S.similar.entries || [];
    var items = [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var a = S.byId[e[0]];
      if (!a || isProcessed(a)) continue;
      var hex = String(e[1] || '0000000000000000');
      while (hex.length < 16) hex = '0' + hex;
      items.push({
        id: a.id,
        hi: parseInt(hex.slice(0, 8), 16) | 0,
        lo: parseInt(hex.slice(8, 16), 16) | 0,
        r: e[2] | 0, g: e[3] | 0, b: e[4] | 0
      });
    }
    var n = items.length;
    var parent = new Array(n);
    for (i = 0; i < n; i++) parent[i] = i;
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function union(x, y) { x = find(x); y = find(y); if (x !== y) parent[y] = x; }
    var T = 8, CT = 96;
    var root = null;
    function insert(node, item) {
      var d = hamBits(item, node);
      var ch = node.kids[d];
      if (ch) insert(ch, item);
      else node.kids[d] = { hi: item.hi, lo: item.lo, idx: item.idx, kids: {} };
    }
    function query(node, item) {
      var d = hamBits(item, node);
      if (d <= T) {
        var o = items[node.idx];
        if (Math.abs(o.r - item.r) + Math.abs(o.g - item.g) + Math.abs(o.b - item.b) <= CT) union(item.idx, node.idx);
      }
      for (var k in node.kids) {
        var kk = +k;
        if (kk >= d - T && kk <= d + T) query(node.kids[k], item);
      }
    }
    for (i = 0; i < n; i++) {
      items[i].idx = i;
      if (root) { query(root, items[i]); insert(root, items[i]); }
      else root = { hi: items[i].hi, lo: items[i].lo, idx: i, kids: {} };
    }
    var map = {};
    for (i = 0; i < n; i++) {
      var r = find(i);
      if (!map[r]) map[r] = [];
      map[r].push(items[i].id);
    }
    var groups = [];
    for (var k2 in map) if (map[k2].length >= 2) groups.push(map[k2]);
    groups.sort(function (g1, g2) {
      var t1 = 0, t2 = 0;
      for (var a1 = 0; a1 < g1.length; a1++) { var x1 = S.byId[g1[a1]]; if (x1 && x1.d > t1) t1 = x1.d; }
      for (var a2 = 0; a2 < g2.length; a2++) { var x2 = S.byId[g2[a2]]; if (x2 && x2.d > t2) t2 = x2.d; }
      return t2 - t1;
    });
    S.similar.groups = groups;
  }

  function currentSimilarGroups() {
    var out = [];
    var gs = S.similar.groups || [];
    for (var i = 0; i < gs.length; i++) {
      var members = [];
      for (var j = 0; j < gs[i].length; j++) {
        var id = gs[i][j];
        var a = S.byId[id];
        if (a && !isProcessed(a)) members.push(id);
      }
      if (members.length >= 2) out.push(members);
    }
    return out;
  }
  function similarGid(members) {
    return members.slice().sort(function (x, y) { return x - y; }).join('-');
  }
  function ensurePicked(gid, members) {
    if (S.similar.picked[gid]) return;
    var best = null;
    for (var i = 0; i < members.length; i++) {
      var a = S.byId[members[i]];
      if (!a) continue;
      if (!best) { best = a; continue; }
      var pa = (a.w || 0) * (a.h || 0), pb = (best.w || 0) * (best.h || 0);
      if (pa > pb || (pa === pb && ((a.s || 0) > (best.s || 0) || ((a.s || 0) === (best.s || 0) && a.d > best.d)))) best = a;
    }
    var p = {};
    if (best) p[best.id] = true;
    S.similar.picked[gid] = p;
  }

  function resetSimilarResults() {
    S.similar.entries = [];
    S.similar.groups = [];
    S.similar.picked = {};
    S.similar.skipped = {};
    S.similar.limit = 12;
    S.similar.done = 0;
    S.similar.total = 0;
  }

  function openSimilarPage() {
    showScreen('similar');
    if (S.similar.status === 'idle') startSimilarScan(false);
    renderSimilar();
  }

  function startSimilarScan(force) {
    if (S.similar.status === 'scanning') return;
    if (!S.loaded) { toast('相册还在读取'); return; }
    var scope = similarScopeList();
    var ids = scope.map(function (a) { return a.id; });
    resetSimilarResults();
    if (!ids.length) {
      S.similar.status = 'done';
      renderSimilar();
      return;
    }
    S.similar.total = ids.length;
    S.similar.status = 'scanning';
    renderSimilar();
    try {
      window.bridge.scanSimilar(JSON.stringify(ids), !!force);
    } catch (e) {
      S.similar.status = 'idle';
      renderSimilar();
      toast('无法开始比对');
    }
  }

  function cancelSimilarScan() {
    try { window.bridge.cancelSimilarScan(); } catch (e) {}
  }

  function renderSimilar() {
    var box = $('similarContent');
    if (!box) return;
    var st = S.similar;
    if (!S.loaded) { box.innerHTML = similarRangeBar() + '<div class="sim-empty">正在读取相册…</div>'; return; }
    var bar = similarRangeBar();
    var typeLabel = similarTypeLabel(st.type);
    var filtered = st.type !== 'all' || !!st.month;
    if (st.status === 'scanning') {
      var pct = st.total ? Math.min(100, Math.floor(st.done * 100 / st.total)) : 0;
      box.innerHTML = bar + '<div class="sim-scan"><div class="spinner"></div>' +
        '<div class="sim-scan-title">正在比对' + (filtered ? ' · ' + similarScopeDesc() : (st.type === 'all' ? '照片、视频和截图' : '相似' + typeLabel)) + '</div>' +
        '<div class="sim-scan-msg" id="simProgress">' + st.done + ' / ' + st.total + '</div>' +
        '<div class="sim-bar"><i style="width:' + pct + '%"></i></div>' +
        '<button class="btn" id="simCancel">取消比对</button></div>';
      var cb = $('simCancel');
      if (cb) cb.onclick = cancelSimilarScan;
      return;
    }
    if (st.status === 'idle' || st.status === 'canceled') {
      var idleText = '点下面按钮开始比对' + (st.type === 'all' ? '照片、视频和截图' : typeLabel);
      var idleBtn = '开始比对' + (st.type === 'all' ? '相似内容' : '相似' + typeLabel);
      box.innerHTML = bar + '<div class="sim-empty">' + (st.status === 'canceled' ? '已取消比对' : idleText) +
        '<br><button class="btn primary" id="simStart">' + idleBtn + '</button></div>';
      var sb = $('simStart');
      if (sb) sb.onclick = function () { startSimilarScan(false); };
      return;
    }
    var totalScanned = (st.entries ? st.entries.length : 0);
    var groups = [];
    var all = currentSimilarGroups();
    for (var i = 0; i < all.length; i++) {
      var gid = similarGid(all[i]);
      if (st.skipped[gid]) continue;
      groups.push({ gid: gid, members: all[i] });
    }
    if (!groups.length) {
      if (!st.total) {
        box.innerHTML = bar + '<div class="sim-empty">这个范围还没有待整理的内容<br><span>换个类型或时间段试试</span>' +
          '<button class="btn" id="simAgain">重新比对</button></div>';
        var ag0 = $('simAgain');
        if (ag0) ag0.onclick = function () { startSimilarScan(true); };
        return;
      }
      var noneTitle = '没有发现相似的' + typeLabel;
      var unit = st.type === 'video' ? ' 项' : ' 张';
      box.innerHTML = bar + '<div class="sim-empty">' + noneTitle + '<br><span>已比对 ' + totalScanned + unit + '</span>' +
        '<button class="btn" id="simAgain">重新比对</button></div>';
      var ag = $('simAgain');
      if (ag) ag.onclick = function () { startSimilarScan(true); };
      return;
    }
    var lim = Math.min(st.limit || 12, groups.length);
    var headLabel = '发现 ' + groups.length + ' 组相似' + typeLabel;
    var html = bar + '<div class="sim-top"><span>' + headLabel + '</span><button class="btn tiny" id="simAgain">重新比对</button></div>';
    for (i = 0; i < lim; i++) {
      var g = groups[i];
      ensurePicked(g.gid, g.members);
      var picked = st.picked[g.gid] || {};
      var newest = 0, totalSize = 0;
      for (var j = 0; j < g.members.length; j++) {
        var a = S.byId[g.members[j]];
        if (!a) continue;
        if (a.d > newest) newest = a.d;
        totalSize += a.s || 0;
      }
      var tiles = '';
      for (j = 0; j < g.members.length; j++) {
        var id = g.members[j];
        var aa = S.byId[id];
        if (!aa) continue;
        var pk = !!picked[id];
        var info = aa.t === 'v'
          ? ('视频 ' + fmtDur(aa.du) + ' · ' + fmtSize(aa.s))
          : (fmtSize(aa.s) + ' · ' + aa.w + '×' + aa.h);
        tiles += '<div class="sim-tile' + (pk ? ' picked' : '') + '" data-sim-tile="' + id + '" data-sim-gid="' + esc(g.gid) + '">' +
          '<img draggable="false" src="' + tileThumbUrl(aa) + '" alt="">' +
          (pk ? '<span class="sim-badge">✓ 保留</span>' : '<span class="sim-badge empty">点选保留</span>') +
          '<span class="sim-info">' + info + '</span>' +
          '</div>';
      }
      var groupAllVideo = true;
      for (j = 0; j < g.members.length; j++) { var gm = S.byId[g.members[j]]; if (!gm || gm.t !== 'v') groupAllVideo = false; }
      var groupHead = groupAllVideo ? (g.members.length + ' 个相似视频') : (g.members.length + ' 张相似');
      html += '<div class="sim-group">' +
        '<div class="sim-head"><b>' + groupHead + '</b><span>' + fmtDate(newest) + ' · 共 ' + fmtSize(totalSize) + '</span></div>' +
        '<div class="sim-grid">' + tiles + '</div>' +
        '<div class="sim-actions">' +
          '<button class="btn small" data-sim-skip="' + esc(g.gid) + '">跳过</button>' +
          '<button class="btn small primary" data-sim-apply="' + esc(g.gid) + '">保留选中的，其余进待删箱</button>' +
        '</div>' +
        '</div>';
    }
    if (groups.length > lim) {
      html += '<button class="btn block" id="simMore">显示更多（还有 ' + (groups.length - lim) + ' 组）</button>';
    }
    box.innerHTML = html;
    var ag2 = $('simAgain');
    if (ag2) ag2.onclick = function () { startSimilarScan(true); };
    var mb = $('simMore');
    if (mb) mb.onclick = function () { st.limit = (st.limit || 12) + 12; renderSimilar(); };
  }

  function onSimilarClick(e) {
    var typeBtn = e.target.closest('[data-sim-type]');
    if (typeBtn) {
      var nt = typeBtn.getAttribute('data-sim-type');
      if (nt === S.similar.type) return;
      if (S.similar.status === 'scanning') { toast('正在比对，请稍候'); return; }
      S.similar.type = nt;
      S.similar.month = null;
      S.similar.status = 'idle';
      resetSimilarResults();
      startSimilarScan(false);
      return;
    }
    var monthBtn = e.target.closest('[data-sim-month]');
    if (monthBtn) {
      var nm = monthBtn.getAttribute('data-sim-month') || null;
      if (nm === S.similar.month) return;
      if (S.similar.status === 'scanning') { toast('正在比对，请稍候'); return; }
      S.similar.month = nm;
      S.similar.status = 'idle';
      resetSimilarResults();
      startSimilarScan(false);
      return;
    }
    var tile = e.target.closest('[data-sim-tile]');
    if (tile) {
      var gid = tile.getAttribute('data-sim-gid');
      var id = parseInt(tile.getAttribute('data-sim-tile'), 10);
      var p = S.similar.picked[gid];
      if (!p) { p = {}; S.similar.picked[gid] = p; }
      if (p[id]) delete p[id]; else p[id] = true;
      renderSimilar();
      return;
    }
    var sk = e.target.closest('[data-sim-skip]');
    if (sk) {
      S.similar.skipped[sk.getAttribute('data-sim-skip')] = true;
      renderSimilar();
      return;
    }
    var ap = e.target.closest('[data-sim-apply]');
    if (ap) applySimilarGroup(ap.getAttribute('data-sim-apply'));
  }

  function applySimilarGroup(gid) {
    var all = currentSimilarGroups();
    var members = null;
    for (var i = 0; i < all.length; i++) {
      if (similarGid(all[i]) === gid) { members = all[i]; break; }
    }
    if (!members) { renderSimilar(); return; }
    var picked = S.similar.picked[gid] || {};
    var keptIds = [];
    for (i = 0; i < members.length; i++) if (picked[members[i]]) keptIds.push(members[i]);
    if (!keptIds.length) { toast('至少选一张保留'); return; }
    var kept = 0, trashed = 0;
    for (i = 0; i < members.length; i++) {
      var id = members[i];
      if (picked[id]) {
        delete S.state.trash[id];
        delete S.state.filed[id];
        S.state.keep[id] = true;
        kept++;
      } else {
        delete S.state.keep[id];
        S.state.trash[id] = Date.now();
        trashed++;
      }
    }
    delete S.similar.picked[gid];
    saveState();
    recomputeDeck();
    advanceRandomIfNeeded();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    renderSimilar();
    toast('保留 ' + kept + ' 张，' + trashed + ' 张进待删箱');
  }

  // ---------- trash page ----------

  function openTrash() {
    showScreen('trash');
    renderTrash();
  }

  function renderTrash() {
    var t = trashInfo();
    $('trashTitle').textContent = '待删箱 · ' + t.n;
    if (!t.items.length) {
      $('trashGrid').innerHTML = '<div class="trash-empty">待删箱是空的<br><span>上滑卡片把不要的照片放进来</span></div>';
      $('trashEmptyBtn').classList.add('hidden');
      $('trashNote').classList.add('hidden');
      return;
    }
    var html = '';
    for (var i = 0; i < t.items.length; i++) {
      var a = t.items[i];
      html += '<div class="tile" data-id="' + a.id + '">' +
        '<img draggable="false" src="' + tileThumbUrl(a) + '" alt="">' +
        '<button class="tile-restore" data-restore="' + a.id + '">恢复</button>' +
        '</div>';
    }
    $('trashGrid').innerHTML = html;
    $('trashEmptyBtn').classList.remove('hidden');
    $('trashEmptyBtn').textContent = '清空待删箱 · ' + t.n + ' 张 · ' + fmtSize(t.size);
    $('trashNote').classList.remove('hidden');
    $('trashNote').textContent = '清空后会进入系统回收站，30 天内可在系统相册的“回收站”中恢复。';
  }

  function onTrashGridClick(e) {
    var rb = e.target.closest('[data-restore]');
    if (rb) { restoreTrash(parseInt(rb.getAttribute('data-restore'), 10)); return; }
    var tile = e.target.closest('.tile');
    if (tile) {
      var a = S.byId[tile.getAttribute('data-id')];
      if (a) openPreview(a);
    }
  }

  function restoreTrash(id) {
    if (!S.state.trash[id]) return;
    delete S.state.trash[id];
    saveState();
    recomputeDeck();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'settings') renderSettings();
    toast('已恢复到待整理');
  }

  function emptyTrash() {
    if (S.busy) return;
    var t = trashInfo();
    if (!t.n) return;
    S.busy = true;
    busyShow('等待系统确认…');
    var ids = [];
    for (var i = 0; i < t.items.length; i++) ids.push(t.items[i].id);
    try {
      window.bridge.trashAssets(JSON.stringify(ids));
    } catch (e) {
      S.busy = false; busyHide(); toast('调用失败');
    }
  }

  // ---------- settings ----------

  function openSettings() {
    showScreen('settings');
    renderSettings();
  }

  function stat(label, v) {
    return '<div class="stat"><b>' + v + '</b><span>' + label + '</span></div>';
  }

  function onSettingsClick(e) {
    var themeBtn = e.target.closest('[data-theme-set]');
    if (themeBtn) { setTheme(themeBtn.getAttribute('data-theme-set')); return; }
    var op = e.target.closest('[data-st-open]');
    if (op) {
      var w = op.getAttribute('data-st-open');
      if (w === 'similar') { openSimilarPage(); return; }
      if (w === 'trash') { openTrash(); return; }
      if (w === 'month') { openMonthSheet(); return; }
      return;
    }
    if (e.target.closest('#stPerm')) { requestPerm(); return; }
    if (e.target.closest('#stSys')) { openSystemSettings(); return; }
    if (e.target.closest('#stRefresh')) { refreshLibrary(); return; }
    if (e.target.closest('#stReset')) { askReset(); return; }
  }

  function renderSettings() {
    var st = stats();
    var permText = S.perm === 'full' ? '已允许访问全部照片和视频'
      : (S.perm === 'partial' ? '仅允许访问部分照片' : '未授权');
    var curTheme = S.theme || 'system';
    function themeBtn(v, label) {
      return '<button class="seg-btn' + (curTheme === v ? ' active' : '') + '" data-theme-set="' + v + '">' + label + '</button>';
    }
    var html = '';
    html += '<div class="sec"><div class="sec-title">相册权限</div><div class="card-box">';
    html += '<div class="row">' +
      '<span class="row-ico tone-blue">' + icon('photos') + '</span>' +
      '<div class="row-main"><b>相册访问</b><small>' + esc(permText) + '</small></div>' +
      (S.perm === 'full' ? '<span class="ok">' + icon('check') + '正常</span>' : '<button class="btn tiny primary" id="stPerm">允许全部</button>') +
      '</div>';
    html += '<button class="row row-btn" id="stSys">' +
      '<span class="row-ico tone-gray">' + icon('settings') + '</span>' +
      '<div class="row-main"><b>系统应用设置</b><small>管理相册与通知权限</small></div>' +
      icon('chevron', 'row-chevron') +
      '</button>';
    html += '</div></div>';
    html += '<div class="sec"><div class="sec-title">外观</div><div class="card-box">';
    html += '<div class="row">' +
      '<span class="row-ico tone-indigo">' + icon('sparkles') + '</span>' +
      '<div class="row-main"><b>主题</b><small>跟随系统，或固定浅色 / 深色</small></div>' +
      '</div>';
    html += '<div class="segmented theme-seg" role="group" aria-label="主题">' +
      themeBtn('system', '跟随系统') + themeBtn('light', '浅色') + themeBtn('dark', '深色') +
      '</div>';
    html += '</div></div>';
    html += '<div class="sec"><div class="sec-title">工具</div><div class="card-box">';
    html += '<button class="row row-btn" data-st-open="similar">' +
      '<span class="row-ico tone-purple">' + icon('similar') + '</span>' +
      '<div class="row-main"><b>相似内容</b><small>按类型与时间段比对照片、视频、截图</small></div>' +
      icon('chevron', 'row-chevron') +
      '</button>';
    html += '<button class="row row-btn" data-st-open="trash">' +
      '<span class="row-ico tone-red">' + icon('trash') + '</span>' +
      '<div class="row-main"><b>待删箱</b><small>' + st.trash + ' 项等待确认</small></div>' +
      '<span class="row-count">' + st.trash + '</span>' + icon('chevron', 'row-chevron') +
      '</button>';
    html += '<button class="row row-btn" data-st-open="month">' +
      '<span class="row-ico tone-green">' + icon('clock') + '</span>' +
      '<div class="row-main"><b>按时间段整理</b><small>选择年份、月份慢慢清理</small></div>' +
      icon('chevron', 'row-chevron') +
      '</button>';
    html += '</div></div>';
    html += '<div class="sec"><div class="sec-title">整理进度</div><div class="card-box stat-grid">' +
      stat('总数', S.assets.length) + stat('照片', st.photos) + stat('视频', st.videos) + stat('截图', st.screenshots) +
      stat('已保留', st.keep) + stat('已归档', st.filed) + stat('待删箱', st.trash) + stat('已移除', st.gone) +
      stat('已清理时间段', cleanedMonthCount()) +
      '</div></div>';
    html += '<div class="sec"><div class="sec-title">操作</div><div class="card-box">' +
      '<button class="row row-btn" id="stRefresh"><span class="row-ico tone-blue">' + icon('restore') + '</span><div class="row-main"><b>刷新相册</b><small>重新读取系统相册</small></div></button>' +
      '<button class="row row-btn danger-row" id="stReset"><span class="row-ico tone-red">' + icon('trash') + '</span><div class="row-main"><b>重置本地整理进度</b><small>不恢复已删除文件</small></div></button>' +
      '</div></div>';
    html += '<div class="sec"><div class="sec-title">说明</div><div class="card-box note-box">所有数据处理都在本机完成，不联网、不上传。' +
      '删除会先进入 App 内的“待删箱”，清空时由系统弹窗确认并移入系统回收站；30 天内可在系统相册恢复。' +
      '归档会把照片移动到 Pictures/相册名（视频到 Movies/相册名）。</div></div>';
    $('settingsContent').innerHTML = html;
  }

  function askReset() {
    confirmBox('重置本地整理进度？',
      '会清空 App 内记录（保留、待删箱、归档、已移除标记），不会恢复任何已删除的文件。',
      '重置',
      function () {
        S.state = { keep: {}, trash: {}, filed: {}, gone: {}, cleaned: {} };
        S.history = [];
        S.filter = { type: 'all', month: null };
        S.randomMode = false;
        S.deckReset = true;
        saveState();
        refreshLibrary();
        toast('已重置本地进度');
      });
  }

  function refreshLibrary() {
    S.loaded = false;
    S.loadedPerm = null;
    ensureLoaded();
  }

  // ---------- home screen ----------

  function fmtNum(n) {
    try { return Number(n || 0).toLocaleString('zh-CN'); } catch (e) { return String(n || 0); }
  }
  function fullDate(ts) {
    var d = new Date(ts || 0);
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function updateTabbar() {
    var bar = $('tabbar');
    if (!bar) return;
    var show = S.screen === 'home';
    bar.classList.toggle('hidden', !show);
    var active = 'home';
    if (show && S.homeSeg === 'albums') active = 'albums';
    var tabs = bar.querySelectorAll('[data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === active);
    }
  }

  function renderHome() {
    var box = $('homeBody');
    if (!box) return;
    var seg = $('homeSeg');
    if (seg) {
      var sbs = seg.querySelectorAll('[data-home-seg]');
      for (var i = 0; i < sbs.length; i++) sbs[i].classList.toggle('active', sbs[i].getAttribute('data-home-seg') === S.homeSeg);
    }
    updateTabbar();
    if (!S.loaded) {
      box.innerHTML = '<div class="home-loading"><div class="spinner"></div><span>正在读取相册…</span></div>';
      return;
    }
    if (S.homeSeg === 'albums') { renderHomeAlbums(box); return; }
    var pending = S.pending || [];
    var totalAll = S.assets.length;
    var processed = 0;
    var nPhoto = 0, nVideo = 0, nShot = 0, nLarge = 0;
    for (i = 0; i < pending.length; i++) {
      var a = pending[i];
      if (a.t === 'v') nVideo++;
      else if (a.t === 'i' && a.sc) nShot++;
      if ((a.s || 0) >= LARGE) nLarge++;
    }
    var st = stats();
    processed = st.keep + st.filed + st.trash + st.gone;
    var pct = totalAll ? Math.min(100, Math.round(processed * 100 / totalAll)) : 0;
    var todayList = todayMemories().filter(function (x) { return !S.state.gone[x.id] && !S.state.trash[x.id]; });

    var html = '<div class="home-scroll">';
    if (!totalAll) {
      html += '<div class="done-card"><div class="done-ico">' + icon('photos') + '</div>' +
        '<h3>还没有读取到照片</h3><p>' + (S.perm === 'partial' ? '当前只授权了部分照片，允许访问全部后再试。' : '检查相册权限，或重新读取系统相册。') + '</p>' +
        '<div class="done-actions"><button class="btn primary" id="homePerm">允许访问相册</button><button class="btn" id="homeRefresh">重新读取</button></div></div>';
    } else {
      html += '<div class="hero-card">' +
        '<div class="hero-top"><span class="hero-label">待整理</span><b class="hero-count">' + fmtNum(pending.length) + '</b></div>' +
        '<div class="hero-sub">' + (pending.length ? '照片和视频还等你决定去留' : '所有照片都整理完了，真棒') + '</div>' +
        '<div class="hero-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="hero-foot"><span>已处理 ' + fmtNum(processed) + '</span><span>' + pct + '%</span></div>' +
        '</div>';
      html += '<div class="section-head"><h2>快速开始</h2></div><div class="card-list">';
      html += '<button class="list-row" data-open-filter="all">' +
        '<span class="row-ico tone-blue">' + icon('photos') + '</span>' +
        '<span class="row-main"><b>所有未整理</b><small>照片和视频都在一起</small></span>' +
        '<span class="row-count">' + fmtNum(pending.length) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" data-open-similar="1">' +
        '<span class="row-ico tone-purple">' + icon('similar') + '</span>' +
        '<span class="row-main"><b>相似照片 · 视频 · 截图</b><small>按时间段找出重复与连拍</small></span>' +
        icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" data-open-filter="video">' +
        '<span class="row-ico tone-indigo">' + icon('video') + '</span>' +
        '<span class="row-main"><b>未整理的视频</b><small>单独清理占空间的视频</small></span>' +
        '<span class="row-count">' + fmtNum(nVideo) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" data-open-filter="screenshot">' +
        '<span class="row-ico tone-teal">' + icon('screenshot') + '</span>' +
        '<span class="row-main"><b>未整理的截图</b><small>截图单独过一遍</small></span>' +
        '<span class="row-count">' + fmtNum(nShot) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" data-open-filter="large">' +
        '<span class="row-ico tone-orange">' + icon('large') + '</span>' +
        '<span class="row-main"><b>未整理的大文件</b><small>50 MB 以上，最占空间</small></span>' +
        '<span class="row-count">' + fmtNum(nLarge) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '</div>';
      html += '<div class="section-head"><h2>旧时光</h2></div><div class="memory-grid">' +
        '<button class="memory-card tone-sky" data-memory="random">' +
          '<span class="mem-ico">' + icon('sparkles') + '</span>' +
          '<b>回忆盲盒</b><small>随机翻开一张旧照片</small>' +
        '</button>' +
        '<button class="memory-card tone-warm" data-memory="today">' +
          '<span class="mem-ico">' + icon('clock') + '</span>' +
          '<b>那年今日</b><small>' + (todayList.length ? ('今天有 ' + todayList.length + ' 张旧照片') : '还没有那年今日的照片') + '</small>' +
        '</button>' +
        '</div>';
      var years = {};
      for (i = 0; i < pending.length; i++) {
        var aa = pending[i];
        var mk = monthKey(aa.d);
        var yk = mk.slice(0, 4);
        if (!years[yk]) years[yk] = { total: 0, months: {} };
        years[yk].total++;
        if (!years[yk].months[mk]) years[yk].months[mk] = { count: 0, years: yk };
        years[yk].months[mk].count++;
      }
      var ykeys = Object.keys(years).sort().reverse();
      var monthTotal = 0;
      for (i = 0; i < ykeys.length; i++) monthTotal += Object.keys(years[ykeys[i]].months).length;
      if (ykeys.length) {
        html += '<div class="section-head"><h2>按时间清理</h2><span class="section-sub">' + ykeys.length + ' 个年份 · ' + monthTotal + ' 个月份</span></div>';
        for (i = 0; i < ykeys.length; i++) {
          var yk2 = ykeys[i];
          var yr = years[yk2];
          html += '<div class="year-block">' +
            '<button class="year-head" data-open-year="' + esc(yk2) + '">' +
              '<span class="year-name">' + esc(yk2) + '<em>年</em></span>' +
              '<span class="year-meta">' + fmtNum(yr.total) + ' 项</span>' +
              icon('chevron', 'row-chevron') +
            '</button><div class="month-grid">';
          var mkeys = Object.keys(yr.months).sort().reverse();
          for (var j = 0; j < mkeys.length; j++) {
            var mkey = mkeys[j];
            var mm = parseInt(mkey.slice(5, 7), 10);
            var tone = (mm - 1) % 7;
            html += '<button class="month-card tone-' + tone + '" data-open-month="' + esc(mkey) + '">' +
              '<span class="month-top"><b>' + mm + '月</b><small>' + esc(mkey.slice(0, 4)) + '</small></span>' +
              '<span class="month-count">' + fmtNum(yr.months[mkey].count) + '</span>' +
              '</button>';
          }
          html += '</div></div>';
        }
      } else {
        html += '<div class="done-card"><div class="done-ico">' + icon('check') + '</div>' +
          '<h3>全部整理完了</h3><p>没有待整理的照片和视频了。已保留 ' + fmtNum(st.keep) + ' 项，已归档 ' + fmtNum(st.filed) + ' 项。</p>' +
          '<div class="done-actions">' + (st.trash ? '<button class="btn danger" id="homeTrash">清空待删箱（' + st.trash + '）</button>' : '') +
          '<button class="btn" id="homeAlbums">看看相簿</button></div></div>';
      }
    }
    html += '</div>';
    box.innerHTML = html;
  }

  function renderHomeAlbums(box) {
    var map = {};
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      if (S.state.gone[a.id]) continue;
      var name = a.b || '未分类';
      if (!map[name]) map[name] = { name: name, total: 0, pending: 0 };
      map[name].total++;
      if (S.pending.indexOf(a) >= 0) map[name].pending++;
    }
    var arr = Object.keys(map).map(function (k) { return map[k]; });
    arr.sort(function (x, y) { return y.total - x.total; });
    var tones = ['blue', 'purple', 'teal', 'orange', 'pink', 'indigo', 'green'];
    var html = '<div class="home-scroll">';
    if (!arr.length) {
      html += '<div class="done-card"><div class="done-ico">' + icon('folder') + '</div><h3>还没有相簿</h3><p>整理照片时点“归档”会自动出现在这里。</p></div>';
    } else {
      html += '<div class="section-head"><h2>相簿</h2><span class="section-sub">共 ' + arr.length + ' 个</span></div><div class="card-list">';
      for (var j = 0; j < arr.length; j++) {
        var al = arr[j];
        html += '<button class="list-row" data-open-album="' + esc(al.name) + '">' +
          '<span class="row-ico tone-' + tones[j % tones.length] + '">' + icon('album') + '</span>' +
          '<span class="row-main"><b>' + esc(al.name) + '</b><small>待整理 ' + fmtNum(al.pending) + ' 项 · 共 ' + fmtNum(al.total) + ' 项</small></span>' +
          '<span class="row-count">' + fmtNum(al.pending) + '</span>' + icon('chevron', 'row-chevron') +
          '</button>';
      }
      html += '</div>';
    }
    html += '</div>';
    box.innerHTML = html;
  }

  function openHomeFilter(f) {
    S.randomMode = false;
    S.filter = f;
    S.deckReset = true;
    recomputeDeck();
    renderDeck();
    showScreen('deck');
  }

  function onHomeClick(e) {
    var fbtn = e.target.closest('[data-open-filter]');
    if (fbtn) { openHomeFilter({ type: fbtn.getAttribute('data-open-filter'), month: null }); return; }
    if (e.target.closest('[data-open-similar]')) { openSimilarPage(); return; }
    var mb = e.target.closest('[data-open-month]');
    if (mb) { openHomeFilter({ type: 'month', month: mb.getAttribute('data-open-month') }); return; }
    var yb = e.target.closest('[data-open-year]');
    if (yb) { openHomeFilter({ type: 'year', year: yb.getAttribute('data-open-year') }); return; }
    var ab = e.target.closest('[data-open-album]');
    if (ab) { openHomeFilter({ type: 'album', album: ab.getAttribute('data-open-album') }); return; }
    var mem = e.target.closest('[data-memory]');
    if (mem) { openMemory(mem.getAttribute('data-memory')); return; }
    if (e.target.closest('#homePerm')) { requestPerm(); return; }
    if (e.target.closest('#homeRefresh')) { refreshLibrary(); return; }
    if (e.target.closest('#homeAlbums')) { S.homeSeg = 'albums'; renderHome(); return; }
    if (e.target.closest('#homeTrash')) { openTrash(); return; }
  }

  function onTabClick(e) {
    var t = e.target.closest('[data-tab]');
    if (!t) return;
    var tab = t.getAttribute('data-tab');
    if (tab === 'home') {
      S.homeSeg = 'pending';
      if (S.screen === 'home') renderHome(); else showScreen('home');
      return;
    }
    if (tab === 'deck') { openHomeFilter({ type: 'photo', month: null }); return; }
    if (tab === 'albums') {
      S.homeSeg = 'albums';
      if (S.screen === 'home') renderHome(); else showScreen('home');
      return;
    }
    if (tab === 'more') openSettings();
  }

  // ---------- memory (random blind box / on this day) ----------

  function openMemory(mode) {
    S.memory.mode = mode === 'today' ? 'today' : 'random';
    S.memory.idx = 0;
    S.memory.cleared = false;
    if (S.memory.mode === 'random') {
      var a = pickRandomOldAsset();
      S.memory.list = a ? [a] : [];
      if (a) {
        S.memory.lastId = a.id;
        haptic(8);
      } else S.memory.cleared = true;
    } else {
      S.memory.docList = todayMemories().filter(function (x) { return !isProcessed(x); });
      S.memory.list = S.memory.docList;
      if (!S.memory.list.length) S.memory.cleared = true;
    }
    showScreen('memory');
    renderMemory();
  }

  function memoryAfterDecision(a) {
    if (S.memory.mode === 'today') {
      var l = (S.memory.list || []).filter(function (x) { return x.id !== a.id && !isProcessed(x); });
      S.memory.list = l;
      if ((S.memory.idx || 0) >= l.length) S.memory.idx = 0;
      if (!l.length) S.memory.cleared = true;
    } else {
      var na = pickRandomOldAsset();
      S.memory.list = na ? [na] : [];
      S.memory.idx = 0;
      if (na) S.memory.lastId = na.id; else S.memory.cleared = true;
    }
    if (S.screen === 'memory') renderMemory();
  }

  function renderMemory() {
    var box = $('memoryContent');
    if (!box) return;
    var mode = S.memory.mode === 'today' ? 'today' : 'random';
    $('memoryTitle').textContent = mode === 'today' ? '那年今日' : '回忆盲盒';
    var list = (S.memory.list || []).filter(function (x) { return x && !isProcessed(x); });
    if (list.length !== (S.memory.list || []).length) {
      S.memory.list = list;
      if ((S.memory.idx || 0) >= list.length) S.memory.idx = 0;
    }
    if (!list.length) {
      var emptyToday = mode === 'today';
      var cleared = !!S.memory.cleared;
      var emptyTitle = emptyToday
        ? (cleared ? '今天的老照片都整理完了' : '今天还没有往年的照片')
        : (cleared ? '旧照片都翻完了' : '还没有可以翻的旧照片');
      var emptyMsg = emptyToday
        ? (cleared ? '保留的已经收好，丢弃的进了待删箱。' : '也许还要再攒一年，或者先去翻翻回忆盲盒。')
        : (cleared ? '相册里的旧照片都整理过了，可以去整理其他月份。' : '相册里还不够一年，或照片都已经被整理掉了。');
      box.innerHTML = '<div class="memory-empty">' +
        '<div class="mem-empty-ico">' + icon(emptyToday ? 'clock' : 'sparkles') + '</div>' +
        '<h3>' + emptyTitle + '</h3>' +
        '<p>' + emptyMsg + '</p>' +
        '<div class="mem-actions">' + (emptyToday ? '<button class="btn primary" data-mem-random="1">翻回忆盲盒</button>' : '') +
        '<button class="btn" data-mem-back="1">返回</button></div></div>';
      return;
    }
    var idx = S.memory.idx || 0;
    if (idx < 0) idx = 0;
    if (idx >= list.length) idx = list.length - 1;
    S.memory.idx = idx;
    var a = list[idx];
    var ago = yearsAgo(a.d);
    var dt = new Date(a.d || 0);
    var y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate();
    var prefix = ago > 0 ? (ago + ' 年前') : '不久之前';
    var html = '<div class="mem-stage">';
    html += '<div class="mem-paper tone-' + (m - 1) % 5 + '">' +
      '<div class="mem-hint mem-hint-keep">↓ 保留</div>' +
      '<div class="mem-hint mem-hint-trash">↑ 丢弃</div>' +
      '<div class="mem-date"><span>' + y + '年' + m + '月' + d + '日</span><em>' + prefix + '</em></div>' +
      '<button class="mem-photo" data-mem-open="' + a.id + '">' +
        '<img draggable="false" src="' + previewThumbUrl(a) + '" alt="">' +
        '<span class="mem-pill">' + (a.t === 'v' ? ('视频 ' + fmtDur(a.du)) : (a.sc ? '截图' : '照片')) + '</span>' +
      '</button>' +
      '<div class="mem-caption">' + esc(a.n) + '</div>' +
      '<div class="mem-sub">' + fmtSize(a.s) + (a.b ? ' · ' + esc(a.b) : '') + '</div>' +
      '</div>';
    html += '<div class="mem-gesture-tip">上滑丢弃 · 下滑保留 · 点图看大图</div>';
    if (mode === 'today' && list.length > 1) {
      html += '<div class="mem-pager">' +
        '<button class="icon-btn glass" data-mem-step="-1" aria-label="上一张"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('back') + '</button>' +
        '<span>' + (idx + 1) + ' / ' + list.length + '</span>' +
        '<button class="icon-btn glass" data-mem-step="1" aria-label="下一张"' + (idx >= list.length - 1 ? ' disabled' : '') + '>' + icon('forward') + '</button>' +
        '</div>';
    }
    html += '<div class="mem-actions">' +
      '<button class="btn primary" data-mem-again="1">' + icon(mode === 'today' ? 'forward' : 'shuffle') + (mode === 'today' ? '看下一张' : '再翻一张') + '</button>' +
      '<button class="btn" data-mem-open="' + a.id + '">' + icon('open') + '看大图</button>' +
      '</div>';
    html += '<button class="btn text mem-clean" data-mem-clean="' + esc(monthKey(a.d)) + '">整理这个月（' + esc(monthLabel(monthKey(a.d))) + '）</button>';
    html += '</div>';
    box.innerHTML = html;
    var paper = box.querySelector('.mem-paper');
    if (paper) bindMemorySwipe(paper, a);
  }

  function flyMemoryOut(el, action, vx, vy) {
    if (Motion.reduced) { if (el.parentNode) el.parentNode.removeChild(el); return; }
    var rect = el.getBoundingClientRect();
    el.style.position = 'fixed';
    el.style.left = rect.left + 'px';
    el.style.top = rect.top + 'px';
    el.style.width = rect.width + 'px';
    el.style.height = rect.height + 'px';
    el.style.margin = '0';
    el.style.zIndex = '60';
    el.style.pointerEvents = 'none';
    el.style.transform = 'none';
    el.style.transition = 'none';
    document.body.appendChild(el);
    var ty = action === 'trash' ? -(rect.top + rect.height + 120) : (window.innerHeight - rect.top + 120);
    var tx = vx * 0.04;
    var cx = 0, cy = 0, pending = 2, done = false;
    function check() {
      pending--;
      if (pending <= 0 && !done) { done = true; if (el.parentNode) el.parentNode.removeChild(el); }
    }
    new Motion.Spring({
      from: 0, to: tx, velocity: vx, damping: 0.9, response: 0.34,
      onUpdate: function (v) { cx = v; el.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)'; },
      onRest: check
    });
    new Motion.Spring({
      from: 0, to: ty, velocity: vy, damping: 0.9, response: 0.34,
      onUpdate: function (v) {
        cy = v;
        el.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)';
        el.style.opacity = String(Math.max(0, 1 - Math.abs(cy) / (window.innerHeight * 0.9)));
      },
      onRest: check
    });
    setTimeout(function () { done = true; if (el.parentNode) el.parentNode.removeChild(el); }, 800);
  }

  function finalizeMemorySwipe(el, a, action, x, y, vx, vy) {
    haptic(action === 'trash' ? 14 : 10);
    S.memSuppressClick = performance.now() + 600;
    flyMemoryOut(el, action, vx, vy);
    applyDecision(a, action);
    recomputeDeck();
    memoryAfterDecision(a);
  }

  function bindMemorySwipe(el, a) {
    var x = 0, y = 0;
    var pid = null, dragging = false, moved = false, t0 = 0, sx = 0, sy = 0;
    var hist = [];
    var xSpring = null, ySpring = null;
    var hintTrash = el.querySelector('.mem-hint-trash');
    var hintKeep = el.querySelector('.mem-hint-keep');
    var h = el.offsetHeight || 500;

    function apply() {
      el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + Math.max(-10, Math.min(10, x / 45)) + 'deg)';
      var p = Math.min(1, Math.abs(y) / THRESH);
      if (hintTrash) hintTrash.style.opacity = String(y < 0 ? p : 0);
      if (hintKeep) hintKeep.style.opacity = String(y > 0 ? p : 0);
    }

    function stopSprings() {
      if (xSpring) { xSpring.stop(); xSpring = null; }
      if (ySpring) { ySpring.stop(); ySpring = null; }
    }

    function springTo(tx, ty, ivx, ivy, damping, response) {
      stopSprings();
      if (Motion.reduced) { x = tx; y = ty; apply(); return; }
      xSpring = new Motion.Spring({
        from: x, to: tx, velocity: ivx, damping: damping, response: response,
        onUpdate: function (v) { x = v; apply(); },
        onRest: function () { x = tx; xSpring = null; }
      });
      ySpring = new Motion.Spring({
        from: y, to: ty, velocity: ivy, damping: damping, response: response,
        onUpdate: function (v) { y = v; apply(); },
        onRest: function () { y = ty; ySpring = null; }
      });
    }

    function velocity() {
      if (hist.length < 2) return { vx: 0, vy: 0 };
      var b = hist[hist.length - 1];
      if (performance.now() - b.t > 100) return { vx: 0, vy: 0 };
      var a0 = hist[0];
      while (hist.length > 2 && a0.t < b.t - 90) { hist.shift(); a0 = hist[0]; }
      var dt = (b.t - a0.t) / 1000;
      if (dt < 0.008) return { vx: 0, vy: 0 };
      return { vx: (b.x - a0.x) / dt, vy: (b.y - a0.y) / dt };
    }

    function onMove(e) {
      if (!dragging || e.pointerId !== pid) return;
      var now = performance.now();
      x = e.clientX - sx; y = e.clientY - sy;
      if (Math.abs(x) > 6 || Math.abs(y) > 6) moved = true;
      hist.push({ t: now, x: e.clientX, y: e.clientY });
      while (hist.length > 2 && now - hist[0].t > 90) hist.shift();
      apply();
    }

    function cleanup() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    }

    function onUp(e) {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false; pid = null;
      cleanup();
      var dt = performance.now() - t0;
      var v = velocity();
      if (!moved && dt < 450) {
        springTo(0, 0, 0, 0, 1, 0.32);
        return;
      }
      S.memSuppressClick = performance.now() + 600;
      var py = y + Motion.project(v.vy);
      var px = x + Motion.project(v.vx);
      var vertical = Math.abs(y) > Math.abs(x) * 0.8 && Math.abs(py) >= Math.abs(px);
      if (vertical && Math.abs(y) > 24 && Math.abs(py) > THRESH) {
        stopSprings();
        finalizeMemorySwipe(el, a, py < 0 ? 'trash' : 'keep', x, y, v.vx, v.vy);
        return;
      }
      springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
    }

    el.addEventListener('pointerdown', function (e) {
      if (S.busy || e.button === 2) return;
      if (e.target.closest('.mem-actions, .mem-clean, .mem-pager, .memory-empty')) return;
      stopSprings();
      dragging = true; moved = false; pid = e.pointerId;
      sx = e.clientX - x; sy = e.clientY - y;
      t0 = performance.now();
      h = el.offsetHeight || h;
      hist = [{ t: t0, x: e.clientX, y: e.clientY }];
      el.style.transition = 'none';
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  function onMemoryClick(e) {
    if (performance.now() < (S.memSuppressClick || 0)) { e.preventDefault(); return; }
    if (e.target.closest('[data-mem-random]')) { openMemory('random'); return; }
    if (e.target.closest('[data-mem-back]')) { goBack(); return; }
    var openBtn = e.target.closest('[data-mem-open]');
    if (openBtn) {
      var id = parseInt(openBtn.getAttribute('data-mem-open'), 10);
      var a = S.byId[id];
      if (a) openPreview(a);
      return;
    }
    if (e.target.closest('[data-mem-again]')) {
      if (S.memory.mode === 'today') {
        var list = S.memory.list || [];
        if (list.length) {
          S.memory.idx = (S.memory.idx + 1) % list.length;
          renderMemory();
          haptic(6);
        }
      } else {
        var na = pickRandomOldAsset();
        if (na) {
          S.memory.lastId = na.id;
          S.memory.list = [na];
          S.memory.idx = 0;
          haptic(8);
          renderMemory();
        } else {
          S.memory.list = [];
          S.memory.cleared = true;
          renderMemory();
          toast('没有更多旧照片了');
        }
      }
      return;
    }
    var step = e.target.closest('[data-mem-step]');
    if (step) {
      var dir = parseInt(step.getAttribute('data-mem-step'), 10);
      var l = S.memory.list || [];
      var ni = (S.memory.idx || 0) + dir;
      if (ni >= 0 && ni < l.length) { S.memory.idx = ni; renderMemory(); haptic(6); }
      return;
    }
    var cleanBtn = e.target.closest('[data-mem-clean]');
    if (cleanBtn) {
      openHomeFilter({ type: 'month', month: cleanBtn.getAttribute('data-mem-clean') });
      return;
    }
  }

  // ---------- permission / auth ----------

  function getPermState() {
    try {
      var st = JSON.parse(window.bridge.getState());
      return (st && st.perm) ? st.perm : 'none';
    } catch (e) { return 'none'; }
  }

  function showAuth() { $('auth').classList.remove('hidden'); }
  function hideAuth() { $('auth').classList.add('hidden'); }

  function updatePermBanner() {
    var show = S.perm === 'partial' && S.loaded;
    $('permBanner').classList.toggle('hidden', !show);
  }

  function requestPerm() {
    try { window.bridge.requestPermission(); } catch (e) { toast('调用失败'); }
  }
  function openSystemSettings() {
    try { window.bridge.openAppSettings(); } catch (e) { toast('调用失败'); }
  }

  function ensureLoaded() {
    if (S.loaded && S.loadedPerm === S.perm) {
      recomputeDeck(); renderDeck();
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'settings') renderSettings();
      return;
    }
    $('loading').classList.remove('hidden');
    if (S.screen === 'home') renderHome();
    setTimeout(function () {
      var raw = '[]';
      try { raw = window.bridge.loadAssets(); } catch (e) { raw = '[]'; }
      try { S.assets = JSON.parse(raw) || []; } catch (e) { S.assets = []; }
      indexAssets();
      S.loaded = true;
      S.loadedPerm = S.perm;
      S.similar.status = 'idle';
      resetSimilarResults();
      $('loading').classList.add('hidden');
      recomputeDeck();
      renderDeck();
      updatePermBanner();
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'settings') renderSettings();
      if (S.screen === 'similar') renderSimilar();
      if (S.screen === 'home') renderHome();
    }, 30);
  }

  // ---------- navigation / overlays ----------

  function showScreen(name, opts) {
    opts = opts || {};
    var prev = S.screen;
    if (prev === name) {
      updateTabbar();
      syncBack();
      return;
    }
    if (!opts.noPush) {
      if (name === 'home') S.navStack = [];
      else if (prev) S.navStack.push(prev);
    } else if (name === 'home') {
      S.navStack = [];
    }
    S.screen = name;
    var pages = { home: 'homeScreen', deck: 'deckScreen', trash: 'trashPage', settings: 'settingsPage', similar: 'similarPage', memory: 'memoryPage' };
    var ids = ['homeScreen', 'deckScreen', 'trashPage', 'settingsPage', 'similarPage', 'memoryPage'];
    var dir = name === 'home' ? 'left' : 'right';
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (!el) continue;
      var showIt = ids[i] === pages[name];
      if (showIt) {
        el.classList.remove('hidden');
        if (prev !== name) {
          el.classList.remove('page-in');
          el.setAttribute('data-dir', dir);
          void el.offsetWidth;
          el.classList.add('page-in');
        }
      } else {
        el.classList.add('hidden');
        el.classList.remove('page-in');
      }
    }
    if (name === 'home') renderHome();
    if (name === 'settings') renderSettings();
    if (name === 'trash') renderTrash();
    if (name === 'similar') renderSimilar();
    if (name === 'memory') renderMemory();
    updateTabbar();
    syncBack();
  }

  function goBack() {
    var p = S.navStack.length ? S.navStack.pop() : 'home';
    if (!p || p === S.screen) p = 'home';
    showScreen(p, { noPush: true });
  }

  function syncBack() {
    var overlay = !$('preview').classList.contains('hidden') ||
      sheetVisible('albumSheet') ||
      sheetVisible('monthSheet') ||
      !$('confirm').classList.contains('hidden');
    var need = overlay || S.screen !== 'home' || S.homeSeg === 'albums';
    try { window.bridge.setBackIntercept(!!need); } catch (e) {}
  }

  window.handleBack = function () {
    if (!$('confirm').classList.contains('hidden')) { closeConfirm(); return; }
    if (!$('preview').classList.contains('hidden')) { closePreview(); return; }
    if (sheetVisible('albumSheet')) { closeAlbumSheet(); return; }
    if (sheetVisible('monthSheet')) { closeMonthSheet(); return; }
    if (S.screen === 'home' && S.homeSeg === 'albums') { S.homeSeg = 'pending'; renderHome(); syncBack(); return; }
    if (S.screen !== 'home') { goBack(); return; }
  };

  function confirmBox(title, msg, okText, fn) {
    S.confirmFn = fn;
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    $('confirmOk').textContent = okText || '确定';
    $('confirm').classList.remove('hidden');
    syncBack();
  }
  function closeConfirm() {
    $('confirm').classList.add('hidden');
    S.confirmFn = null;
    syncBack();
  }
  function onConfirmOk() {
    var fn = S.confirmFn;
    $('confirm').classList.add('hidden');
    S.confirmFn = null;
    syncBack();
    if (fn) fn();
  }

  // ---------- misc ui ----------

  function busyShow(msg) {
    $('busyMsg').textContent = msg || '处理中…';
    $('busy').classList.remove('hidden');
  }
  function busyHide() { $('busy').classList.add('hidden'); }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    if (S.toastTimer) clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  // ---------- bridge callbacks ----------

  window.onPermission = function (perm) {
    S.perm = perm || 'none';
    if (S.perm === 'none') {
      showAuth();
      toast('未获得相册访问权限');
    } else {
      hideAuth();
      S.loaded = false;
      S.loadedPerm = null;
      S.assets = [];
      indexAssets();
      S.similar.status = 'idle';
      resetSimilarResults();
      recomputeDeck();
      renderDeck();
      ensureLoaded();
    }
  };

  window.onMoveResult = function (ok, idsJson, album, moved) {
    busyHide();
    S.busy = false;
    var ids = [];
    try { ids = JSON.parse(idsJson); } catch (e) {}
    if (ok && moved > 0) {
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        S.state.filed[id] = album;
        var a = S.byId[id];
        if (a) {
          a.b = album;
          a.p = (a.t === 'v' ? 'Movies/' : 'Pictures/') + album + '/';
        }
      }
      saveState();
      recomputeDeck();
      advanceRandomIfNeeded();
      renderDeck();
      if (S.screen === 'home') renderHome();
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'settings') renderSettings();
      if (S.screen === 'similar') renderSimilar();
      if (S.screen === 'memory') renderMemory();
      toast('已归档到「' + album + '」');
    } else {
      toast('未归档（已取消或系统拒绝）');
    }
  };

  window.onTrashResult = function (ok, idsJson) {
    busyHide();
    S.busy = false;
    var ids = [];
    try { ids = JSON.parse(idsJson); } catch (e) {}
    if (ok) {
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        if (S.state.trash[id]) {
          delete S.state.trash[id];
          S.state.gone[id] = true;
        }
      }
      S.history = S.history.filter(function (h) { return ids.indexOf(h.id) < 0; });
      saveState();
      recomputeDeck();
      advanceRandomIfNeeded();
      renderDeck();
      if (S.screen === 'home') renderHome();
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'settings') renderSettings();
      if (S.screen === 'similar') renderSimilar();
      if (S.screen === 'memory') renderMemory();
      toast('已移入系统回收站，可在系统相册恢复');
    } else {
      toast('已取消，未删除');
    }
  };

  window.onSimilarProgress = function (done, total) {
    S.similar.done = done || 0;
    S.similar.total = total || 0;
    if (S.screen === 'similar') {
      var el = $('simProgress');
      if (el) {
        el.textContent = S.similar.done + ' / ' + S.similar.total;
        var bar = document.querySelector('.sim-bar i');
        if (bar) bar.style.width = (S.similar.total ? Math.min(100, Math.floor(S.similar.done * 100 / S.similar.total)) : 0) + '%';
      }
    }
  };
  window.onSimilarCanceled = function () {
    S.similar.status = 'canceled';
    if (S.screen === 'similar') renderSimilar();
  };
  window.onSimilarDone = function (json) {
    var entries = [];
    try { entries = JSON.parse(json) || []; } catch (e) { entries = []; }
    S.similar.entries = entries;
    S.similar.status = 'done';
    S.similar.picked = {};
    S.similar.skipped = {};
    S.similar.limit = 12;
    buildSimilarGroups();
    if (S.screen === 'similar') renderSimilar();
    var n = (S.similar.groups || []).length;
    if (n > 0) toast('发现 ' + n + ' 组相似内容');
  };

  // ---------- wiring ----------

  function bindEvents() {
    $('authPerm').addEventListener('click', requestPerm);
    $('authSys').addEventListener('click', openSystemSettings);
    $('homeMore').addEventListener('click', openSettings);
    $('homeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-home-seg]');
      if (!b) return;
      var seg = b.getAttribute('data-home-seg');
      if (seg === S.homeSeg) return;
      S.homeSeg = seg;
      renderHome();
      syncBack();
    });
    $('homeBody').addEventListener('click', onHomeClick);
    $('tabbar').addEventListener('click', onTabClick);
    $('deckBack').addEventListener('click', goBack);
    $('undoBtn').addEventListener('click', undoLast);
    $('settingsBtn').addEventListener('click', openSettings);
    $('chips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      var f = b.getAttribute('data-f');
      if (f === 'month') { openMonthSheet(); return; }
      if (f === 'similar') { openSimilarPage(); return; }
      S.filter = { type: f, month: null };
      S.deckReset = true;
      recomputeDeck(); renderDeck();
    });
    $('permBannerBtn').addEventListener('click', requestPerm);
    $('trashBtn').addEventListener('click', openTrash);
    $('trashBack').addEventListener('click', goBack);
    $('settingsBack').addEventListener('click', goBack);
    $('similarBack').addEventListener('click', goBack);
    $('memoryBack').addEventListener('click', goBack);
    $('similarContent').addEventListener('click', onSimilarClick);
    $('memoryContent').addEventListener('click', onMemoryClick);
    $('settingsContent').addEventListener('click', onSettingsClick);
    $('trashEmptyBtn').addEventListener('click', emptyTrash);
    $('trashGrid').addEventListener('click', onTrashGridClick);
    $('pvClose').addEventListener('click', closePreview);
    $('pvPrev').addEventListener('click', function () { previewStep(-1); });
    $('pvNext').addEventListener('click', function () { previewStep(1); });
    $('pvPlay').addEventListener('click', function () {
      var a = S.previewAsset;
      if (!a || a.t !== 'v') return;
      try {
        if (window.bridge && window.bridge.playVideo) { haptic(8); window.bridge.playVideo(a.id); return; }
        if (window.bridge && window.bridge.openAsset) window.bridge.openAsset(a.id);
      } catch (e) { toast('无法播放这个视频'); }
    });
    $('pvActions').addEventListener('click', onPreviewAction);
    $('albumList').addEventListener('click', onAlbumPick);
    $('albumNewBtn').addEventListener('click', onAlbumNew);
    $('albumSearch').addEventListener('input', function () { S.albumSearch = $('albumSearch').value; renderAlbumList(); });
    $('monthList').addEventListener('click', onMonthPick);
    $('confirmCancel').addEventListener('click', closeConfirm);
    $('confirmOk').addEventListener('click', onConfirmOk);
    $('albumBar').addEventListener('click', onAlbumBarClick);
    var aClose = $('albumSheet').querySelector('[data-close="album"]');
    if (aClose) aClose.addEventListener('click', closeAlbumSheet);
    var mClose = $('monthSheet').querySelector('[data-close="month"]');
    if (mClose) mClose.addEventListener('click', closeMonthSheet);
    $('cardLayer').addEventListener('contextmenu', function (e) { e.preventDefault(); });
    $('trashGrid').addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function loadTheme() {
    try {
      var t = localStorage.getItem(LS_THEME);
      if (t === 'light' || t === 'dark' || t === 'system') S.theme = t;
    } catch (e) {}
  }
  function resolvedDark() {
    if (S.theme === 'dark') return true;
    if (S.theme === 'light') return false;
    try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }
  function applySystemBars() {
    var t = S.theme || 'system';
    try {
      var root = document.documentElement;
      if (t === 'system') { if (root.hasAttribute('data-theme')) root.removeAttribute('data-theme'); }
      else if (root.getAttribute('data-theme') !== t) root.setAttribute('data-theme', t);
    } catch (e) {}
    var dark = resolvedDark();
    try { if (window.bridge && window.bridge.setSystemBars) window.bridge.setSystemBars(dark ? 'dark' : 'light'); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) { try { meta.setAttribute('content', dark ? '#0D1219' : '#EEF5FF'); } catch (e) {} }
  }
  function setTheme(mode) {
    S.theme = (mode === 'light' || mode === 'dark') ? mode : 'system';
    try { localStorage.setItem(LS_THEME, S.theme); } catch (e) {}
    applySystemBars();
    haptic(6);
    if (S.screen === 'settings') renderSettings();
  }
  window.onSystemTheme = applySystemBars;

  function init() {
    loadTheme();
    applySystemBars();
    try {
      var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
      if (mq && mq.addEventListener) mq.addEventListener('change', applySystemBars);
    } catch (e) {}
    loadState();
    try { S.hintShown = localStorage.getItem(LS_HINT) === '1'; } catch (e) {}
    initSheets();
    bindPreviewDrag();
    bindEvents();
    S.perm = getPermState();
    updatePermBanner();
    if (S.perm === 'none') {
      showAuth();
    } else {
      hideAuth();
      ensureLoaded();
    }
    renderHome();
    updateTabbar();
    syncBack();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
