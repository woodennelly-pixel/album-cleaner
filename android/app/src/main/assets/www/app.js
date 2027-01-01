(function () {
  'use strict';

  var LS_STATE = 'albumclean_state_v1';
  var LS_HINT = 'albumclean_hint_v1';
  var LS_THEME = 'albumclean_theme_v1';
  var LS_SYSTRASH_HELP = 'albumclean_systrash_help_v1';
  var LARGE = 50 * 1024 * 1024;
  var autoUpdateTimer = 0;

  var S = {
    perm: 'none',
    assets: [],
    byId: {},
    loaded: false,
    loadedPerm: null,
    state: { keep: {}, trash: {}, filed: {}, gone: {}, cleaned: {}, protect: {}, lastTrash: null },
    filter: { type: 'all', month: null, year: null, album: null },
    randomMode: false,
    similar: { status: 'idle', done: 0, total: 0, entries: [], groups: [], picked: {}, skipped: {}, limit: 12, month: null, type: 'all' },
    sysTrash: { loading: false, data: null, error: '', shown: 40, busy: false, lastReport: null, pendingTk: '', pendingBatchTk: '', helpOpen: false },
    pending: [],
    deck: [],
    history: [],
    busy: false,
    screen: 'home',
    homeOpenYear: null,
    homeScroll: 0,
    albumsScroll: 0,
    round: null,
    decisionLock: false,
    infoTarget: null,
    navStack: [],
    previewAsset: null,
    previewList: [],
    previewIndex: 0,
    previewSource: '',
    memory: { mode: 'random', list: [], idx: 0, lastId: 0, viewId: 0, shownId: 0, drag: null },
    deckPos: 0,
    deckReset: false,
    cardAnim: false,
    albumTarget: null,
    albumTargetGen: -1,
    albumSearch: '',
    confirmFn: null,
    confirmKind: '',
    confirmCancelFn: null,
    toastTimer: null,
    hintShown: false,
    stackEls: [],
    previewSpring: null,
    liveCache: {},
    liveErrFor: null,
    deckTouching: false,
    deckSwipeCancel: null,
    theme: 'system',
    update: { checking: false, downloading: false, available: false, version: '', size: 0, current: '', state: 'idle', message: '', percent: -1, manual: false, notes: '', published: '' },
    story: { open: false, gen: 0, reqSeq: 0, reqId: '', op: '', targetId: 0, target: null, identity: null, original: '', rev: 0, exists: false, loading: false, loadedOk: false, saving: false, deleting: false, saveText: '', rid: '', proof: '', getMode: '', refreshDraft: '' },
    postcard: { open: false, viewId: 0, mode: 'random', shownId: 0, assetId: 0, snapshot: null, template: 'blindbox', sourceLabel: '回忆盲盒', baseYear: '', baseDate: '', baseTime: '', baseCity: '', seq: 0, reqId: '', shareReqId: '', busy: false, sharing: false, shared: false, phase: 'form', token: 0 }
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
  function monthLabel(k) { var p = String(k).split('-'); return p[0] + ' 年 ' + parseInt(p[1], 10) + ' 月'; }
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
  function dateTimeLabel(ts) {
    var d = new Date(ts || 0);
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日　' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function cardCrossYear() {
    var list = (S.deck && S.deck.length) ? S.deck : (S.pending || []);
    var ys = {}, n = 0;
    for (var i = 0; i < list.length; i++) {
      var y = new Date(list[i].d || 0).getFullYear();
      if (!ys[y]) { ys[y] = 1; n++; if (n > 1) return true; }
    }
    return false;
  }
  function cardDateLabel(ts, withYear) {
    var d = new Date(ts || 0);
    return (withYear ? d.getFullYear() + ' 年 ' : '') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function sourceLabel(a) {
    if (a.sc) return '截图';
    var b = (a.b || '').trim();
    if (!b) return a.t === 'v' ? '视频' : '照片';
    if (/^(camera|相机)$/i.test(b)) return '相机';
    if (/^(screenshots?|截图)$/i.test(b)) return '截图';
    return b;
  }
  function cardMetaLabel(a) {
    var parts = [sourceLabel(a), fmtSize(a.s)];
    if (a.t === 'v' && a.du) parts.push(fmtDur(a.du));
    return parts.join(' · ');
  }
  function normalizeFilter(f) {
    f = f || {};
    var t = f.type || 'all';
    if (t === 'month' || t === 'year' || t === 'album') t = 'all';
    if (['all', 'photo', 'video', 'screenshot', 'large'].indexOf(t) < 0) t = 'all';
    return { type: t, month: f.month || null, year: f.year || null, album: f.album || null };
  }
  function scopeKey(f) {
    f = normalizeFilter(f);
    return JSON.stringify([f.type, f.month || '', f.year || '', f.album || '']);
  }
  function isDefaultFilter(f) {
    f = normalizeFilter(f);
    return f.type === 'all' && !f.month && !f.year && !f.album;
  }
  function isWholeLibraryFilter(f) { return isDefaultFilter(f); }
  function filterTypeLabel(t) {
    if (t === 'photo') return '仅照片';
    if (t === 'video') return '视频';
    if (t === 'screenshot') return '截图';
    if (t === 'large') return '大文件';
    return '全部';
  }
  function scopeTitle(f) {
    f = normalizeFilter(f || S.filter);
    var parts = [];
    if (f.type !== 'all') parts.push(filterTypeLabel(f.type));
    if (f.month) parts.push(monthLabel(f.month));
    else if (f.year) parts.push(f.year + ' 年');
    if (f.album) parts.push('相簿「' + f.album + '」');
    return parts.length ? parts.join(' · ') : '全部';
  }
  function startRound() {
    S.round = {
      key: scopeKey(S.filter),
      random: false,
      initialIds: [],
      initialCount: 0,
      _set: {},
      monthKey: '',
      monthInitialIds: [],
      monthInitialCount: 0
    };
    addRoundIds(S.round, (S.deck || []).map(function (a) { return a.id; }));
  }
  function addRoundIds(r, ids) {
    if (!r || !ids) return;
    if (!r._set) r._set = {};
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (!r._set[id]) { r._set[id] = 1; r.initialIds.push(id); }
    }
    r.initialCount = r.initialIds.length;
  }
  function addRoundMonth(m) {
    var r = S.round;
    if (!r) return;
    var ids = [];
    for (var i = 0; i < S.deck.length; i++) ids.push(S.deck[i].id);
    r.monthKey = m;
    r.monthInitialIds = ids.slice();
    r.monthInitialCount = ids.length;
    addRoundIds(r, ids);
  }
  function roundReport(r) {
    if (!r || !r.initialIds || !r.initialIds.length) return null;
    var keep = 0, filed = 0, trash = 0, size = 0;
    for (var i = 0; i < r.initialIds.length; i++) {
      var id = r.initialIds[i];
      if (S.state.keep[id]) keep++;
      else if (S.state.filed[id]) filed++;
      else if (S.state.trash[id]) {
        trash++;
        var a = S.byId[id];
        if (a) size += a.s || 0;
      }
    }
    var handled = keep + filed + trash;
    return { keep: keep, filed: filed, trash: trash, size: size, handled: handled, initial: r.initialCount };
  }
  function canUndo() {
    if (!S.history.length) return false;
    return S.history[S.history.length - 1].action !== 'filed';
  }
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
    var unprocessed = S.assets.filter(function (a) { return !isProcessed(a) && !isFoldedForDisplay(a); });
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
    S.liveCache = {};
    for (var i = 0; i < S.assets.length; i++) S.byId[S.assets[i].id] = S.assets[i];
  }
  function isProcessed(a) {
    return !!(S.state.keep[a.id] || S.state.trash[a.id] || S.state.filed[a.id] || S.state.gone[a.id]);
  }
  function baseList() {
    var out = [];
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      if (!isProcessed(a) && !isFoldedForDisplay(a)) out.push(a);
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
    var cur = S.filter.month;
    if (keys.length > 1 && cur) {
      keys = keys.filter(function (k) { return k !== cur; });
    }
    return keys[Math.floor(Math.random() * keys.length)];
  }
  function randomStartMonth() {
    var keys = Object.keys(pendingMonths());
    if (!keys.length) { toast('暂无待整理月份'); return false; }
    if (S.randomMode && S.filter.month) {
      var cur = S.filter.month;
      if (keys.length === 1 && keys[0] === cur) { toast('只剩这个月了'); return 'same'; }
      var cand = keys.filter(function (k) { return k !== cur; });
      if (!cand.length) cand = keys;
      var nm = cand[Math.floor(Math.random() * cand.length)];
      S.filter = { type: 'all', month: nm, year: null, album: null };
      S.deckReset = true;
      recomputeDeck();
      addRoundMonth(nm);
      renderDeck();
      updateHeader();
      toast('随机到 ' + monthLabel(nm));
      return true;
    }
    var m = keys[Math.floor(Math.random() * keys.length)];
    S.round = {
      key: 'random', random: true, initialIds: [], initialCount: 0, _set: {},
      monthKey: m, monthInitialIds: [], monthInitialCount: 0
    };
    S.randomMode = true;
    S.filter = { type: 'all', month: m, year: null, album: null };
    S.deckReset = true;
    recomputeDeck();
    addRoundMonth(m);
    renderDeck();
    updateHeader();
    toast('随机到 ' + monthLabel(m));
    return true;
  }
  function advanceRandomIfNeeded() {
    var r = S.round;
    if (!r || !r.random) return false;
    if (!S.filter.month) return false;
    if (pendingMonths()[S.filter.month]) return false;
    var next = pickRandomMonth();
    if (next) {
      S.filter = { type: 'all', month: next, year: null, album: null };
      S.deckReset = true;
      S.randomMode = true;
      recomputeDeck();
      addRoundMonth(next);
      updateHeader();
      toast('下一组 · ' + monthLabel(next));
      return true;
    }
    S.randomMode = false;
    updateHeader();
    return true;
  }
  function applyFilter(list) {
    var f = normalizeFilter(S.filter);
    var out = list.slice();
    if (f.type === 'screenshot') out = out.filter(function (a) { return a.t === 'i' && a.sc; });
    else if (f.type === 'video') out = out.filter(function (a) { return a.t === 'v'; });
    else if (f.type === 'photo') out = out.filter(function (a) { return a.t === 'i'; });
    else if (f.type === 'large') out = out.filter(function (a) { return (a.s || 0) >= LARGE; });
    if (f.month) out = out.filter(function (a) { return monthKey(a.d) === f.month; });
    else if (f.year) out = out.filter(function (a) { return monthKey(a.d).slice(0, 4) === f.year; });
    if (f.album) out = out.filter(function (a) { return (a.b || '未分类') === f.album; });
    return out;
  }

  // ---------- deck & filter UI ----------

  function updateHeader() {
    if (!$('scopeTitle') || !$('scopeCount')) return;
    $('scopeTitle').textContent = scopeTitle();
    var rb = $('randomMonthBtn');
    if (rb) rb.classList.toggle('hidden', !(S.randomMode && S.screen === 'deck'));
    if (!S.loaded) { $('scopeCount').textContent = '正在读取…'; return; }
    $('scopeCount').textContent = '还剩 ' + fmtNum(S.deck.length) + ' 项';
    var bar = $('deckProgress');
    if (bar) {
      var init = 0;
      if (S.round) {
        if (S.round.random) init = S.round.monthInitialCount || 0;
        else if (S.round.key === scopeKey(S.filter)) init = S.round.initialCount || 0;
      }
      var p = 0;
      if (init > 0) p = 1 - S.deck.length / init;
      bar.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%';
    }
  }

  function updateFilterButton() {
    var b = $('filterBtn');
    if (!b) return;
    var on = !isDefaultFilter(S.filter);
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function updateUndoButton() {
    var b = $('undoBtn');
    if (!b) return;
    var dis = !canUndo();
    b.disabled = dis;
    b.classList.toggle('disabled', dis);
    if (dis) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
  }

  function updateTrashBadge() {
    var t = trashInfo();
    $('trashCount').textContent = t.n;
    $('trashBtn').classList.toggle('has', t.n > 0);
    var b = $('tabTrashBadge');
    if (b) {
      b.textContent = t.n > 99 ? '99+' : String(t.n);
      b.classList.toggle('hidden', t.n === 0);
    }
  }

  function topDeckAsset() {
    if (!S.deck || !S.deck.length) return null;
    var idx = (S.sliderPreview != null) ? S.sliderPreview : (S.deckPos || 0);
    idx = Math.max(0, Math.min(S.deck.length - 1, idx));
    return S.deck[idx] || null;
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
    updateHeader();
    updateTrashBadge();
    updateUndoButton();
    updateFilterButton();
    if (S.screen === 'home') renderHome();
    if (S.screen === 'albums') renderAlbumsPage();
  }

  function buildCard(a, idx) {
    var isPrev = idx === 'prev';
    var el = document.createElement('div');
    el.className = isPrev ? 'card posprev' : 'card pos' + idx;
    if (idx === 0) el.id = 'card0';
    var badge = '';
    if (a.t === 'v') badge = '<span class="pill">视频 ' + fmtDur(a.du) + '</span>';
    else if (a.sc) badge = '<span class="pill">截图</span>';
    if (a.t !== 'v' && isLiveAsset(a)) badge += '<span class="pill pill-live">实况</span>';
    var dateLine = a.d ? cardDateLabel(a.d, cardCrossYear()) : '时间未知';
    el.innerHTML =
      '<div class="card-media">' +
        '<div class="card-bg"></div>' +
        '<img class="card-img" draggable="false" src="' + cardThumbUrl(a) + '" alt="">' +
        '<div class="card-top">' + badge + '</div>' +
        '<div class="hint hint-trash">待删</div>' +
        '<div class="hint hint-keep">保留</div>' +
        '<div class="noimg-tip">无法预览</div>' +
      '</div>' +
      '<button class="card-bottom" type="button">' +
        '<span class="card-date">' + esc(dateLine) + '</span>' +
        '<span class="card-meta">' + esc(cardMetaLabel(a)) + '</span>' +
      '</button>';
    var img = el.querySelector('.card-img');
    img.addEventListener('error', function () { el.classList.add('noimg'); img.style.visibility = 'hidden'; });
    var bottom = el.querySelector('.card-bottom');
    bottom.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    bottom.addEventListener('click', function (e) {
      e.stopPropagation();
      haptic(6);
      openInfoSheet(a);
    });
    if (idx !== 0) bottom.tabIndex = -1;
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

  function cancelDeckSwipe() {
    var fn = S.deckSwipeCancel;
    S.deckSwipeCancel = null;
    S.deckTouching = false;
    if (fn) { try { fn(); } catch (e) {} }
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

    function cancelActive() {
      if (!dragging && pid == null) {
        if (S.deckTouching) S.deckTouching = false;
        return;
      }
      dragging = false;
      pid = null;
      S.deckTouching = false;
      stopSprings();
      x = 0; y = 0; axis = null; moved = false; hist = [];
      if (prevEl) removePrev();
      if (el.isConnected) {
        el.style.transform = cardTransform(0, 0);
        el.style.opacity = '1';
        if (hintTrash) hintTrash.style.opacity = '0';
        if (hintKeep) hintKeep.style.opacity = '0';
        setStackProgress(0);
      }
      if (S.deckSwipeCancel === cancelActive) S.deckSwipeCancel = null;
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
      if (S.sliderDrag || S.sliderPreview != null) return;
      if (S.busy || S.cardAnim || topDeckAsset() !== a || e.button === 2) return;
      stopSprings();
      dragging = true; moved = false; pid = e.pointerId;
      S.deckTouching = true;
      S.deckSwipeCancel = cancelActive;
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
      pid = null;
      S.deckTouching = false;
      if (S.deckSwipeCancel === cancelActive) S.deckSwipeCancel = null;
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
        if (!finalizeSwipe(py < 0 ? 'trash' : 'keep', el, a, x, y, v.vx, v.vy)) {
          springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
        }
        return;
      }
      springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
    }
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', function (e) {
      if (!dragging || e.pointerId !== pid) return;
      cancelActive();
    });
    el.addEventListener('lostpointercapture', function (e) {
      if (!dragging || e.pointerId !== pid || e.target !== el) return;
      cancelActive();
    });
  }

  function renderDeckEmpty() {
    var empty = $('empty');
    var bottom = $('deckBottom');
    var screenEl = $('deckScreen');
    if (screenEl) screenEl.classList.add('done-mode');
    applySystemBars();
    if (bottom) bottom.classList.add('hidden');
    empty.classList.remove('hidden');
    empty.classList.remove('is-report');
    var eico = empty.querySelector('.empty-icon');
    if (eico) eico.innerHTML = icon('check');
    var f = normalizeFilter(S.filter);
    var r = S.round;
    var sameRound = r && ((r.random && r.monthKey === f.month) || (!r.random && r.key === scopeKey(f)));
    var report = (sameRound && r.initialIds.length && !S.deck.length) ? roundReport(r) : null;
    var acts = '';
    if (report && report.handled > 0) {
      empty.classList.add('is-report');
      if (eico) eico.innerHTML = '<img class="done-postcard postcard-day" src="postcard_day.svg" alt=""><img class="done-postcard postcard-night" src="postcard_night.svg" alt=""><span class="done-check">' + icon('check') + '</span>';
      $('emptyTitle').textContent = r.random ? '本次随机整理完成' : (f.month ? '本月整理完成' : '这一组整理完成');
      var html = '<div class="done-sub">本次共整理 <b>' + fmtNum(report.handled) + '</b> 项</div>';
      html += '<div class="done-breakdown">' +
        '<span class="done-item keep"><b>' + fmtNum(report.keep) + '</b><i></i><em>保留</em></span>' +
        '<span class="done-item filed"><b>' + fmtNum(report.filed) + '</b><i></i><em>归档</em></span>' +
        '<span class="done-item trash"><b>' + fmtNum(report.trash) + '</b><i></i><em>待删</em></span>' +
        '</div>';
      if (report.trash > 0) html += '<div class="done-cap"><span>待删项目合计</span><b>' + fmtSize(report.size) + '</b></div>' +
        '<div class="done-note">照片和视频仍在待删箱，可逐项检查。</div>';
      $('emptyText').innerHTML = html;
      if (report.trash > 0) acts += '<button class="btn primary" id="emptyTrashOpen">查看待删箱</button>';
      acts += '<button class="btn' + (report.trash > 0 ? '' : ' primary') + '" id="emptyContinue">' + ((!S.pending.length || isWholeLibraryFilter(f)) ? '返回首页' : '继续整理') + '</button>';
      if (canUndo()) acts += '<button class="btn text" id="emptyUndo">撤销上一步</button>';
      $('emptyActions').innerHTML = acts;
      if ($('emptyTrashOpen')) $('emptyTrashOpen').onclick = openTrash;
      if ($('emptyContinue')) $('emptyContinue').onclick = function () { S.randomMode = false; S.navStack = []; showScreen('home'); };
      if ($('emptyUndo')) $('emptyUndo').onclick = undoLast;
      return;
    }
    if (isWholeLibraryFilter(f) && !S.pending.length) {
      $('emptyTitle').textContent = '全部整理完了';
      var st = stats();
      $('emptyText').textContent = '保留 ' + st.keep + ' 项 · 归档 ' + st.filed + ' 项 · 待删 ' + st.trash + ' 项 · 已移入系统回收站 ' + st.gone + ' 项';
      if (st.trash > 0) acts += '<button class="btn primary" id="emptyTrashOpen">查看待删箱（' + st.trash + '）</button>';
      acts += '<button class="btn" id="emptyContinue">返回首页</button>';
    } else {
      $('emptyTitle').textContent = '该范围暂无待整理内容';
      $('emptyText').textContent = '换一个时间段或筛选条件再看看。';
      acts += '<button class="btn primary" id="emptyFilter">修改筛选</button><button class="btn" id="emptyContinue">返回首页</button>';
    }
    $('emptyActions').innerHTML = acts;
    if ($('emptyTrashOpen')) $('emptyTrashOpen').onclick = openTrash;
    if ($('emptyContinue')) $('emptyContinue').onclick = function () { S.randomMode = false; S.navStack = []; showScreen('home'); };
    if ($('emptyFilter')) $('emptyFilter').onclick = openFilterSheet;
  }

  function renderDeck() {
    var layer = $('cardLayer');
    layer.innerHTML = '';
    S.stackEls = [];
    var screenEl = $('deckScreen');
    if (screenEl) screenEl.classList.remove('done-mode');
    applySystemBars();
    var empty = $('empty');
    var bottom = $('deckBottom');
    empty.classList.add('hidden');
    empty.classList.remove('is-report');
    if (bottom) bottom.classList.add('hidden');
    if (!S.loaded) return;
    if (!S.assets.length) {
      empty.classList.remove('hidden');
      $('emptyTitle').textContent = '没有读取到照片或视频';
      $('emptyText').textContent = S.perm === 'partial'
        ? '当前只授权了部分照片，允许访问全部后再试。'
        : '检查相册权限，或点“刷新相册”。';
      $('emptyActions').innerHTML = '<button class="btn primary" id="emptyPerm">允许访问相册</button><button class="btn" id="emptyRefresh">刷新相册</button>';
      if ($('emptyPerm')) $('emptyPerm').onclick = requestPerm;
      if ($('emptyRefresh')) $('emptyRefresh').onclick = refreshLibrary;
      return;
    }
    if (!S.deck.length) {
      renderDeckEmpty();
      return;
    }
    updateHeader();
    if (bottom) bottom.classList.remove('hidden');
    var show = S.deck.slice(S.deckPos, S.deckPos + 3);
    for (var i = show.length - 1; i >= 0; i--) layer.appendChild(buildCard(show[i], i));
    var kids = layer.children;
    for (var k = 0; k < kids.length; k++) {
      var mm = /pos(\d)/.exec(kids[k].className || '');
      if (mm) S.stackEls[+mm[1]] = kids[k];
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
    if (S.decisionLock || S.cardAnim || S.busy) return;
    if (topDeckAsset() !== a) return;
    S.decisionLock = true;
    setTimeout(function () { S.decisionLock = false; }, 320);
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
    if (!S.history.length) { toast('没有可撤销的操作'); return; }
    var lastTop = S.history[S.history.length - 1];
    if (lastTop.action === 'filed') { toast('归档操作不可撤销'); return; }
    while (S.history.length) {
      var last = S.history.pop();
      if (last.action === 'filed') { S.history.push(last); toast('归档操作不可撤销'); return; }
      if (last.action === 'trash' && S.state.trash[last.id]) {
        delete S.state.trash[last.id];
        saveState(); recomputeDeck();
        if (S.round && S.round.random && S.filter.month) S.randomMode = true;
        for (var ui = 0; ui < S.deck.length; ui++) { if (S.deck[ui].id === last.id) { S.deckPos = ui; break; } }
        renderDeck();
        if (S.screen === 'trash') renderTrash();
        toast('已撤销，回到待整理');
        return;
      }
      if (last.action === 'keep' && S.state.keep[last.id]) {
        delete S.state.keep[last.id];
        saveState(); recomputeDeck();
        if (S.round && S.round.random && S.filter.month) S.randomMode = true;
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
      list = (S.memory.list || []).slice();
    }
    else if (S.screen === 'trash') list = trashInfo().items.slice();
    else {
      list = (S.deck || []).slice();
    }
    if (!list.length) list = [a];
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === a.id) { idx = i; break; }
    }
    if (idx < 0) { list = [a]; idx = 0; }
    return { list: list, idx: idx };
  }
  function previewDateLabel(a) {
    if (!a || !a.d) return '时间未知';
    var list = S.previewList || [];
    var ys = {}, n = 0;
    for (var i = 0; i < list.length; i++) {
      var y = new Date(list[i].d || 0).getFullYear();
      if (!ys[y]) { ys[y] = 1; n++; }
    }
    var withYear = n > 1 || S.screen === 'memory' || cardCrossYear();
    return cardDateLabel(a.d, withYear);
  }

  function fillPreview(a, i, n) {
    $('pvImg').src = previewThumbUrl(a);
    S.previewList = S.previewList || [a];
    $('pvName').textContent = previewDateLabel(a);
    $('pvMeta').textContent = sourceLabel(a) + ' · ' + fmtSize(a.s) + (a.t === 'v' ? ' · ' + fmtDur(a.du) : '');
    if ($('pvCount')) $('pvCount').textContent = n > 1 ? ((i + 1) + ' / ' + n) : '';
    var isV = a.t === 'v';
    var live = !isV && isLiveAsset(a);
    S.liveErrFor = null;
    if ($('pvPlay')) $('pvPlay').classList.toggle('hidden', !isV);
    if ($('pvLive')) $('pvLive').classList.toggle('hidden', !live);
    if ($('pvTip')) {
      var tip = n > 1 ? '左右滑动切换' : '';
      if (isV) tip = n > 1 ? '左右滑动切换 · 点中间播放' : '点中间播放视频';
      else if (live) tip = n > 1 ? '左右滑动切换 · 点「实况」播放动态' : '点「实况」播放动态';
      $('pvTip').textContent = tip;
      $('pvTip').classList.toggle('hidden', !tip);
    }
    var btns;
    if (S.state.trash[a.id]) {
      btns = '<button class="btn" data-pv="restore">' + icon('restore') + '<span>恢复</span></button>' +
        '<button class="btn" data-pv="open" aria-label="用系统应用打开">' + icon('open') + '<span>打开</span></button>';
    } else {
      btns = '<button class="btn keep" data-pv="keep">' + icon('heart') + '<span>保留</span></button>' +
        '<button class="btn danger" data-pv="trash">' + icon('trash') + '<span>待删</span></button>' +
        '<button class="btn" data-pv="album">' + icon('folder') + '<span>归档</span></button>' +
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
    applySystemBars();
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
    applySystemBars();
  }

  function previewStep(dir) {
    var list = S.previewList || [];
    if (list.length < 2) return;
    var ni = S.previewIndex + dir;
    if (ni < 0 || ni >= list.length) { haptic(6); return; }
    S.previewIndex = ni;
    var a = list[ni];
    S.previewAsset = a;
    if (typeof syncDeckPosToPreview === 'function') syncDeckPosToPreview();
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
    if (pv.dataset.pvDragBound === '1') return;
    pv.dataset.pvDragBound = '1';
    var pid = null, dragging = false, sx = 0, sy = 0, dx = 0, dy = 0, axis = null, hist = [];
    function stageEl() { return pv.querySelector('.pv-stage'); }
    function markEl() { return $('pvMark'); }
    function hideTriageMark() {
      var m = markEl();
      if (m) { m.className = 'pv-mark hidden'; m.textContent = ''; }
    }
    function triageActive() {
      var a = S.previewAsset;
      return !!a && !S.state.trash[a.id];
    }
    function updateTriageMark(v) {
      if (!triageActive()) { hideTriageMark(); return; }
      var m = markEl();
      if (!m) return;
      if (v > 70) { m.className = 'pv-mark keep'; m.textContent = '松开保留'; }
      else if (v < -70) { m.className = 'pv-mark trash'; m.textContent = '松开待删'; }
      else hideTriageMark();
    }
    function resetStage() {
      var st = stageEl();
      if (st) { st.style.transform = ''; st.style.opacity = ''; }
      hideTriageMark();
    }
    function setDrag(v) {
      dy = v;
      pv.style.transform = 'translate3d(0,' + dy + 'px,0) scale(' + (1 - 0.04 * Math.min(1, Math.max(0, dy) / 300)) + ')';
      var op = 0.25 + 0.75 * (1 - Math.max(0, dy) / (window.innerHeight * 0.5));
      pv.style.opacity = String(Math.max(0.25, Math.min(1, op)));
      updateTriageMark(v);
    }
    function allowedTarget(t) { return t && t.closest && !t.closest('button, input, .pv-foot'); }
    function begin(px, py) {
      stopPreviewSpring();
      pv.classList.remove('pv-in');
      dragging = true;
      sx = px; sy = py; dx = 0; dy = 0; axis = null;
      hist = [{ t: performance.now(), x: px, y: py }];
      hideTriageMark();
      resetStage();
    }
    pv.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button === 2) return;
      if (pv.classList.contains('hidden')) return;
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
        // 预览页不做上下滑决定，避免误触待删/保留
        dy = 0;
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
        pv.style.transform = ''; pv.style.opacity = '';
        hideTriageMark();
        dx = 0; dy = 0; axis = null;
        return;
      }
      pv.style.transform = ''; pv.style.opacity = '';
    }
    function cancelDrag() {
      if (!dragging) return;
      dragging = false; pid = null; touchId = null;
      pv.style.transform = ''; pv.style.opacity = '';
      hideTriageMark();
      resetStage();
      dx = 0; dy = 0; axis = null;
    }
    var touchId = null;
    pv.addEventListener('pointerup', finish);
    pv.addEventListener('pointercancel', cancelDrag);
    pv.addEventListener('lostpointercapture', function (e) {
      if (dragging && e.pointerId === pid && e.target === pv) finish(e);
    });
  }

  function previewAfterDecision(a) {
    var list = (S.previewList || []).slice();
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(a.id)) { idx = i; break; }
    }
    if (idx < 0) idx = Math.max(0, Math.min(S.previewIndex || 0, list.length - 1));
    var next = list.filter(function (x) {
      return x && String(x.id) !== String(a.id) && S.byId[x.id] && validAccessible(x);
    });
    if (!next.length) { closePreview(); return false; }
    var ni = Math.max(0, Math.min(idx, next.length - 1));
    S.previewList = next;
    S.previewIndex = ni;
    S.previewAsset = next[ni];
    if (typeof syncDeckPosToPreview === 'function') syncDeckPosToPreview();
    fillPreview(next[ni], ni, next.length);
    return true;
  }
  function previewDecide(a, act) {
    if (!a) return;
    if (S.busy || S.cardAnim || S.decisionLock) return;
    var cur = validAccessible(a);
    if (!cur) { toast('这项内容已不可访问'); closePreview(); return; }
    if (S.state.trash[cur.id]) return;
    if (!guardUncertainLive(cur, act)) return;
    if (!applyDecision(cur, act)) { toast('保存失败，请重试'); return; }
    haptic(act === 'trash' ? 14 : 10);
    recomputeDeck();
    if (S.round && S.round.random) advanceRandomIfNeeded();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'memory') memoryAfterDecision(cur);
    if (S.screen === 'similar') renderSimilar();
    if (S.screen === 'stats') renderStats();
    previewAfterDecision(cur);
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
      head.addEventListener('pointercancel', function (e) {
        if (!dragging || e.pointerId !== pid) return;
        dragging = false; pid = null;
        springToZero(0);
      });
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
    sheetCtl.filter = createSheet('filterSheet');
    sheetCtl.info = createSheet('infoSheet', function () { S.infoTarget = null; });
  }

  function openAlbumSheet(target) {
    var a = target || topDeckAsset() || null;
    var why = albumTargetBlockReason(a);
    if (why) { toast(why); return false; }
    S.albumTarget = a;
    S.albumTargetGen = S.liveScanGen;
    S.albumSearch = '';
    $('albumSearch').value = '';
    $('albumNewInput').value = '';
    renderAlbumQuick();
    renderAlbumList();
    if (sheetCtl.album) sheetCtl.album.open();
    else { $('albumSheet').classList.remove('hidden'); syncBack(); }
    return true;
  }

  function albumTargetBlockReason(a) {
    if (!a) return '先选一张照片';
    if (!validAccessible(a)) return '这张内容已不可访问';
    if (isCompanionVideo(a)) return '实况附片仅供预览';
    if (liveInfoUncertain(a)) return '实况信息尚未确认，请稍后再试';
    return '';
  }

  function closeAlbumSheet() {
    if (sheetCtl.album) sheetCtl.album.close();
    else { $('albumSheet').classList.add('hidden'); syncBack(); }
    S.albumTarget = null;
    S.albumTargetGen = -1;
  }

  function pendingAlbumCounts() {
    var m = {};
    for (var i = 0; i < S.pending.length; i++) {
      var name = S.pending[i].b || '未分类';
      m[name] = (m[name] || 0) + 1;
    }
    return m;
  }

  function renderAlbumQuick() {
    var box = $('albumQuick');
    if (!box) return;
    var counts = pendingAlbumCounts();
    var cur = S.albumTarget ? (S.albumTarget.b || '未分类') : '';
    var names = Object.keys(counts).filter(function (n) { return n !== cur; });
    names.sort(function (x, y) { return counts[y] - counts[x] || x.localeCompare(y); });
    names = names.slice(0, 8);
    if (!names.length) { box.innerHTML = ''; box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    var h = '<span class="album-quick-label">常用</span>';
    for (var i = 0; i < names.length; i++) {
      h += '<button class="album-quick-chip" type="button" data-album="' + esc(names[i]) + '">' + esc(names[i]) + '<em>' + counts[names[i]] + '</em></button>';
    }
    box.innerHTML = h;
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

  // ---------- filter sheet ----------

  function filterChip(attr, label, active, count) {
    return '<button type="button" class="filter-chip' + (active ? ' active' : '') + '" ' + attr + '><span>' + label + '</span>' +
      (count == null ? '' : '<em>' + count + '</em>') + '</button>';
  }

  function renderFilterSheet() {
    var box = $('filterBody');
    if (!box) return;
    var f = normalizeFilter(S.filter);
    var tc = { all: S.pending.length, photo: 0, video: 0, screenshot: 0, large: 0 };
    for (var i = 0; i < S.pending.length; i++) {
      var a = S.pending[i];
      if (a.t === 'i') tc.photo++;
      if (a.t === 'v') tc.video++;
      if (a.t === 'i' && a.sc) tc.screenshot++;
      if ((a.s || 0) >= LARGE) tc.large++;
    }
    var pm = pendingMonths();
    var monthKeys = Object.keys(pm);
    if (f.month && monthKeys.indexOf(f.month) < 0) monthKeys.push(f.month);
    monthKeys.sort(function (x, y) { return x < y ? 1 : -1; });
    var years = [];
    for (var mi = 0; mi < monthKeys.length; mi++) {
      var yy = monthKeys[mi].slice(0, 4);
      if (years.indexOf(yy) < 0) years.push(yy);
    }
    if (f.year && years.indexOf(f.year) < 0) years.push(f.year);
    years.sort(function (x, y) { return x < y ? 1 : -1; });
    var pa = pendingAlbumCounts();
    var albumNames = Object.keys(pa);
    if (f.album && albumNames.indexOf(f.album) < 0) albumNames.unshift(f.album);
    albumNames.sort(function (x, y) { return (pa[y] || 0) - (pa[x] || 0) || x.localeCompare(y); });
    var h = '';
    if (!isDefaultFilter(f)) {
      h += '<div class="filter-top"><span>当前：' + esc(scopeTitle(f)) + '</span><button type="button" class="filter-reset" data-filter-clear="1">重置筛选</button></div>';
    }
    h += '<div class="filter-sec"><div class="filter-label">类型</div><div class="filter-chips">';
    h += filterChip('data-filter-type="all"', '全部', f.type === 'all', tc.all);
    h += filterChip('data-filter-type="photo"', '仅照片', f.type === 'photo', tc.photo);
    h += filterChip('data-filter-type="video"', '视频', f.type === 'video', tc.video);
    h += filterChip('data-filter-type="screenshot"', '截图', f.type === 'screenshot', tc.screenshot);
    h += filterChip('data-filter-type="large"', '大文件', f.type === 'large', tc.large);
    h += '</div></div>';
    h += '<div class="filter-sec"><div class="filter-label">相簿</div><div class="filter-chips">';
    h += filterChip('data-filter-album=""', '全部相簿', !f.album);
    for (var ai = 0; ai < albumNames.length; ai++) {
      var an = albumNames[ai];
      h += filterChip('data-filter-album="' + esc(an) + '"', esc(an), f.album === an, pa[an] || 0);
    }
    h += '</div></div>';
    h += '<div class="filter-sec"><div class="filter-label">时间</div><div class="filter-chips">';
    h += filterChip('data-filter-time-all="1"', '全部时间', !f.month && !f.year);
    h += '</div>';
    var randN = 0;
    for (var rk = 0; rk < monthKeys.length; rk++) { if ((pm[monthKeys[rk]] || 0) > 0) randN++; }
    h += '<button type="button" class="filter-random" data-filter-random="1">' + icon('shuffle') + '<span>随机月份</span><em>' + (randN ? ('还有 ' + randN + ' 个月可选') : '暂无待整理月份') + '</em></button>';
    h += '<div class="filter-sublabel">年份</div><div class="filter-chips">';
    if (!years.length) h += '<span class="filter-empty">暂无年份</span>';
    for (var yi = 0; yi < years.length; yi++) {
      var yv = years[yi];
      var yCount = 0;
      for (var ki = 0; ki < monthKeys.length; ki++) {
        if (monthKeys[ki].slice(0, 4) === yv) yCount += pm[monthKeys[ki]] || 0;
      }
      h += filterChip('data-filter-year="' + esc(yv) + '"', esc(yv) + ' 年', f.year === yv, yCount);
    }
    h += '</div><div class="filter-sublabel">月份</div><div class="filter-chips">';
    if (!monthKeys.length) h += '<span class="filter-empty">暂无月份</span>';
    for (var mj = 0; mj < monthKeys.length; mj++) {
      var mk = monthKeys[mj];
      h += filterChip('data-filter-month="' + esc(mk) + '"', esc(monthLabel(mk)), f.month === mk, pm[mk] || 0);
    }
    h += '</div></div>';
    box.innerHTML = h;
  }

  function applyFilterChoice(next) {
    var before = scopeKey(S.filter);
    var wasRandom = !!(S.round && S.round.random);
    S.randomMode = false;
    S.filter = normalizeFilter(next);
    if (scopeKey(S.filter) === before) {
      if (wasRandom) { startRound(); renderDeck(); }
      renderFilterSheet(); return;
    }
    S.deckReset = true;
    haptic(6);
    recomputeDeck();
    startRound();
    renderDeck();
    renderFilterSheet();
  }

  function onFilterClick(e) {
    var b = e.target.closest('button');
    if (!b) return;
    var f = normalizeFilter(S.filter);
    if (b.hasAttribute('data-filter-random')) {
      var rres = randomStartMonth();
      if (rres) { closeFilterSheet(); if (S.screen !== 'deck') showScreen('deck'); }
      return;
    }
    if (b.hasAttribute('data-filter-clear')) { applyFilterChoice({ type: 'all', month: null, year: null, album: null }); return; }
    if (b.hasAttribute('data-filter-time-all')) { f.month = null; f.year = null; applyFilterChoice(f); return; }
    if (b.hasAttribute('data-filter-type')) {
      var t = b.getAttribute('data-filter-type');
      f.type = (f.type === t && t !== 'all') ? 'all' : t;
      applyFilterChoice(f); return;
    }
    if (b.hasAttribute('data-filter-album')) {
      var n = b.getAttribute('data-filter-album');
      f.album = (n && f.album !== n) ? n : null;
      applyFilterChoice(f); return;
    }
    if (b.hasAttribute('data-filter-year')) {
      var yv = b.getAttribute('data-filter-year');
      f.month = null;
      f.year = (f.year === yv) ? null : yv;
      applyFilterChoice(f); return;
    }
    if (b.hasAttribute('data-filter-month')) {
      var mk = b.getAttribute('data-filter-month');
      f.month = (f.month === mk) ? null : mk;
      f.year = null;
      applyFilterChoice(f); return;
    }
  }

  function openFilterSheet() {
    renderFilterSheet();
    if (sheetCtl.filter) sheetCtl.filter.open();
    else { $('filterSheet').classList.remove('hidden'); syncBack(); }
  }

  function closeFilterSheet() {
    if (sheetCtl.filter) sheetCtl.filter.close();
    else { $('filterSheet').classList.add('hidden'); syncBack(); }
  }

  // ---------- photo info sheet ----------

  function infoRowsHtml(a) {
    var rows = [];
    rows.push(['文件名', a.n || '未命名']);
    rows.push(['类型', a.t === 'v' ? '视频' : (a.sc ? '截图' : '照片')]);
    if (a.d) rows.push(['时间', dateTimeLabel(a.d)]);
    if (a.w && a.h) rows.push(['分辨率', a.w + ' × ' + a.h]);
    if (a.s != null) rows.push(['大小', fmtSize(a.s)]);
    if (a.t === 'v' && a.du) rows.push(['时长', fmtDur(a.du)]);
    rows.push(['相册', a.b || '未分类']);
    var h = '<div class="info-list">';
    for (var i = 0; i < rows.length; i++) {
      h += '<div class="info-row"><span>' + rows[i][0] + '</span><b>' + esc(String(rows[i][1])) + '</b></div>';
    }
    return h + '</div>';
  }

  function renderInfoSheet(a) {
    if (!a) return;
    $('infoTitle').textContent = a.t === 'v' ? '视频信息' : (a.sc ? '截图信息' : '照片信息');
    $('infoBody').innerHTML = infoRowsHtml(a);
  }
  function openLiveCompanion(a) {
    if (a && a.t === 'i' && a.liveVid != null) {
      if (liveInfoUncertain(a)) resolveLiveInfo(a, { retry: true });
      if (liveInfoUncertain(a)) { toast('实况信息尚未确认，请稍后再试'); return; }
    }
    var v = liveCompanionOf(a);
    if (!v) { toast('没有可用的实况附片'); return; }
    var cur = validAccessible(v);
    if (!cur) { toast('实况附片已不可访问'); return; }
    closeInfoSheet();
    S.previewOverride = [cur];
    openPreview(cur, 'companion');
  }

  function openInfoSheet(a) {
    if (!a) return;
    S.infoTarget = a;
    renderInfoSheet(a);
    if (sheetCtl.info) sheetCtl.info.open();
    else { $('infoSheet').classList.remove('hidden'); syncBack(); }
  }

  function closeInfoSheet() {
    if (sheetCtl.info) sheetCtl.info.close();
    else { $('infoSheet').classList.add('hidden'); syncBack(); }
    S.infoTarget = null;
  }

  function renderMonthList() {
    var mc = monthCounts();
    var f = normalizeFilter(S.filter);
    var keys = Object.keys(mc);
    keys.sort(function (x, y) { return x < y ? 1 : -1; });
    var pendingKeys = keys.filter(function (k) { return mc[k].pending > 0; });
    var cleanedKeys = keys.filter(function (k) { return mc[k].pending === 0; });
    var html = '';
    if (pendingKeys.length) {
      html += '<button class="month-row random-row" data-month-random="1">' + icon('shuffle') + '<span>随机月份</span><em>还有 ' + pendingKeys.length + ' 个月可选</em></button>';
    } else {
      html += '<button class="month-row random-row" disabled>' + icon('shuffle') + '<span>随机月份</span><em>暂无待整理月份</em></button>';
    }
    html += '<button class="month-row month-all' + (!f.month && !f.year ? ' active' : '') + '" data-month=""><span class="month-label">全部月份</span><em>' + fmtNum(S.pending.length) + ' 项</em>' + (!f.month && !f.year ? icon('check', 'month-check') : '') + '</button>';
    for (var i = 0; i < pendingKeys.length; i++) {
      var k = pendingKeys[i];
      html += '<button class="month-row' + (f.month === k ? ' active' : '') + '" data-month="' + k + '"><span class="month-label">' + esc(monthLabel(k)) + '</span><em>' + fmtNum(mc[k].pending) + ' 项</em>' + (f.month === k ? icon('check', 'month-check') : '') + '</button>';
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
    if (rnd) {
      var res = randomStartMonth();
      if (res) {
        closeMonthSheet();
        if (S.screen !== 'deck') showScreen('deck');
      }
      return;
    }
    var b = e.target.closest('[data-month]');
    if (!b || b.disabled) return;
    var m = b.getAttribute('data-month');
    S.randomMode = false;
    S.filter = m ? { type: 'all', month: m, year: null, album: null } : { type: 'all', month: null, year: null, album: null };
    S.deckReset = true;
    closeMonthSheet();
    recomputeDeck(); startRound(); renderDeck();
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
      var tileCap = (st.showAll && st.showAll[g.gid]) ? g.members.length : 24;
      for (j = 0; j < g.members.length && j < tileCap; j++) {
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
    var mt = e.target.closest('[data-sim-more-tiles]');
    if (mt) {
      if (!st.showAll) st.showAll = {};
      st.showAll[mt.getAttribute('data-sim-more-tiles')] = true;
      renderSimilar();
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
    if (S.screen === 'trash') retryFailedTrashLive();
    showScreen('trash');
    renderTrash();
  }

  function retryFailedTrashLive() {
    if (S.liveScanTimer || S.liveScanActive) return;
    var t = trashInfo();
    if (!t || !t.items || !t.items.length) return;
    var seen = {};
    for (var i = 0; i < t.items.length; i++) {
      var owner = livePairOwnerOf(t.items[i]);
      if (!owner) continue;
      var k = String(owner.id);
      if (seen[k]) continue;
      seen[k] = true;
      if (S.liveCache && Object.prototype.hasOwnProperty.call(S.liveCache, k)) continue;
      resolveLiveInfo(owner, { retry: true });
    }
  }

  function renderTrash() {
    var t = trashInfo();
    $('trashTitle').textContent = '待删箱';
    var pc = $('trashPageCount');
    if (pc) pc.textContent = t.n ? (fmtNum(t.n) + ' 项 · ' + fmtSize(t.size)) : '';
    updateTrashBadge();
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

  // ---------- in-app update ----------
  function updateStatusText() {
    var u = S.update;
    if (u.state === 'checking') return '检查中…';
    if (u.state === 'downloading') return (u.percent >= 0 ? '下载中 ' + u.percent + '%' : '下载中…');
    if (u.state === 'verifying') return '校验中…';
    if (u.state === 'permission') return '待允许安装';
    if (u.state === 'installing') return '待系统安装';
    if (u.state === 'available') return '可更新 v' + u.version;
    if (u.state === 'error') return '失败';
    if (u.state === 'uptodate') return '已是最新';
    return '检查';
  }
  function updateHintText() {
    var u = S.update;
    if (u.state === 'checking') return '正在获取最新版本信息…';
    if (u.state === 'downloading' || u.state === 'verifying') return u.message || '正在下载安装包…';
    if (u.state === 'permission') return u.message || '请允许“遇影”安装应用';
    if (u.state === 'installing') return u.message || '请在弹出的系统界面完成安装';
    if (u.state === 'available') return (u.size ? '安装包约 ' + fmtSize(u.size) : '发现新版本') + '，点击下载更新';
    if (u.state === 'error') return u.message || '检查失败，点击重试';
    if (u.state === 'uptodate') return '当前已是最新版本';
    return '从 GitHub 获取新版安装包，确认后安装';
  }
  function syncUpdateUI() {
    var vals = document.querySelectorAll('[data-update-status]');
    var i;
    for (i = 0; i < vals.length; i++) vals[i].textContent = updateStatusText();
    var hints = document.querySelectorAll('[data-update-msg]');
    for (i = 0; i < hints.length; i++) hints[i].textContent = updateHintText();
  }
  function releaseDateText(raw) {
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(String(raw || ''));
    return m ? m[1] : '';
  }
  function releaseInlineFormat(s) {
    return String(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '$1');
  }
  function releaseNotesHtml(raw) {
    var txt = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n');
    if (txt.length > 4000) txt = txt.slice(0, 4000);
    txt = txt.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    var lines = txt.split('\n'), html = '', inList = false;
    function closeList() { if (inList) { html += '</ul>'; inList = false; } }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\s+$/, '').replace(/^\s+/, '');
      if (!line) { closeList(); continue; }
      var mh = /^#{1,6}\s*(.+)$/.exec(line);
      if (mh) { closeList(); html += '<div class="ud-nh">' + releaseInlineFormat(esc(mh[1])) + '</div>'; continue; }
      var mb = /^[-*•·]\s+(.+)$/.exec(line);
      if (mb) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + releaseInlineFormat(esc(mb[1])) + '</li>'; continue; }
      closeList();
      html += '<p>' + releaseInlineFormat(esc(line)) + '</p>';
    }
    closeList();
    if (!html) html = '<p>修复已知问题，提升稳定性与使用体验。</p>';
    return html;
  }
  function offerUpdate(res) {
    var ver = res && res.version ? String(res.version) : '';
    if (!ver || !$('updateDialog')) return;
    var meta = 'v' + ver;
    var dt = releaseDateText(res.published);
    if (dt) meta += ' · ' + dt;
    $('udMeta').textContent = meta;
    $('udNotes').innerHTML = releaseNotesHtml(res.notes);
    $('updateDialog').classList.remove('hidden');
    syncBack();
  }
  function closeUpdateDialog() {
    var d = $('updateDialog');
    if (!d || d.classList.contains('hidden')) return;
    d.classList.add('hidden');
    syncBack();
  }
  function onUpdateDialogDownload() {
    closeUpdateDialog();
    startUpdateDownload();
  }
  function onUpdateCheckClick() {
    var u = S.update;
    if (u.checking || u.downloading) { toast(u.checking ? '正在检查更新，请稍候' : '更新正在进行中，请稍候'); return; }
    haptic(6);
    if (u.state === 'permission' || u.state === 'installing') { startUpdateDownload(); return; }
    if (u.available && u.version) { offerUpdate({ version: u.version, size: u.size, notes: u.notes, published: u.published }); return; }
    checkForUpdate(true);
  }
  function checkForUpdate(manual) {
    if (manual && autoUpdateTimer) { clearTimeout(autoUpdateTimer); autoUpdateTimer = 0; }
    var u = S.update;
    if (u.checking || u.downloading) return;
    if (!window.bridge || typeof window.bridge.checkUpdate !== 'function') {
      if (manual) toast('当前版本不支持应用内更新');
      return;
    }
    u.checking = true;
    u.manual = !!manual;
    u.state = 'checking';
    u.message = '';
    syncUpdateUI();
    try {
      window.bridge.checkUpdate(!!manual);
    } catch (e) {
      u.checking = false;
      u.state = 'error';
      u.message = '检查更新失败，请稍后重试';
      syncUpdateUI();
      if (manual) toast(u.message);
    }
  }
  function startUpdateDownload() {
    var u = S.update;
    if (u.downloading) return;
    if (!window.bridge || typeof window.bridge.downloadUpdate !== 'function') {
      toast('当前版本不支持应用内更新');
      return;
    }
    u.downloading = true;
    u.state = 'downloading';
    u.percent = -1;
    u.message = '正在准备下载…';
    syncUpdateUI();
    try {
      window.bridge.downloadUpdate();
    } catch (e) {
      u.downloading = false;
      u.state = 'error';
      u.message = '无法开始下载更新';
      syncUpdateUI();
      toast(u.message);
    }
  }
  window.onUpdateCheck = function (raw) {
    var u = S.update;
    var res = null;
    try { res = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { res = null; }
    var manual = !!u.manual;
    u.checking = false;
    if (!res || !res.ok) {
      u.state = 'error';
      u.message = (res && res.error) ? String(res.error) : '检查更新失败，请稍后重试';
      syncUpdateUI();
      if (manual) toast(u.message);
      return;
    }
    u.current = res.current ? String(res.current) : getAppVersion();
    u.notes = res.notes ? String(res.notes) : '';
    u.published = res.published ? String(res.published) : '';
    if (res.available && res.version) {
      u.available = true;
      u.version = String(res.version);
      u.size = +res.size || 0;
      u.state = 'available';
      u.message = '';
      syncUpdateUI();
      offerUpdate({ version: u.version, size: u.size, notes: u.notes, published: u.published });
    } else {
      u.available = false;
      u.version = '';
      u.size = 0;
      u.notes = '';
      u.published = '';
      u.state = 'uptodate';
      u.message = '当前已是最新版本';
      syncUpdateUI();
      if (manual) toast('已是最新版本 v' + (u.current || getAppVersion()));
    }
  };
  window.onUpdateDownload = function (raw) {
    var u = S.update;
    var res = null;
    try { res = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { res = null; }
    if (!res || !res.state) return;
    var st = String(res.state);
    if (st === 'downloading') {
      u.downloading = true;
      u.state = 'downloading';
      u.percent = (typeof res.percent === 'number') ? res.percent : -1;
      u.message = res.message || (u.percent >= 0 ? '正在下载更新 ' + u.percent + '%' : '正在下载更新…');
      syncUpdateUI();
      return;
    }
    if (st === 'verifying') {
      u.downloading = true;
      u.state = 'verifying';
      u.message = res.message || '正在校验安装包…';
      syncUpdateUI();
      return;
    }
    if (st === 'permission') {
      u.downloading = false;
      u.state = 'permission';
      u.message = res.message || '请在系统设置中允许“遇影”安装未知应用';
      syncUpdateUI();
      toast('请允许“遇影”安装应用，返回后继续');
      return;
    }
    if (st === 'installing') {
      u.downloading = false;
      u.state = 'installing';
      u.message = res.message || '已打开系统安装界面，请点击“安装”';
      syncUpdateUI();
      toast('请在系统界面点击“安装”完成更新');
      return;
    }
    if (st === 'error' || st === 'permission_denied') {
      u.downloading = false;
      u.state = 'error';
      u.message = res.message || '更新失败，请稍后重试';
      syncUpdateUI();
      toast(u.message);
      return;
    }
  };
  function maybeAutoCheckUpdate() {
    autoUpdateTimer = 0;
    try {
      if (!window.bridge || typeof window.bridge.checkUpdate !== 'function') return;
      if (S.update.checking || S.update.downloading) return;
      checkForUpdate(false);
    } catch (e) {}
  }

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
      '<span class="row-ico">' + icon('photos') + '</span>' +
      '<div class="row-main"><b>相册访问</b><small>' + esc(permText) + '</small></div>' +
      (S.perm === 'full' ? '<span class="ok">' + icon('check') + '正常</span>' : '<button class="btn tiny primary" id="stPerm">允许全部</button>') +
      '</div>';
    html += '<button class="row row-btn" id="stSys">' +
      '<span class="row-ico">' + icon('settings') + '</span>' +
      '<div class="row-main"><b>系统应用设置</b><small>管理相册与通知权限</small></div>' +
      icon('chevron', 'row-chevron') +
      '</button>';
    html += '</div></div>';
    html += '<div class="sec"><div class="sec-title">外观</div><div class="card-box">';
    html += '<div class="row">' +
      '<span class="row-ico">' + icon('sparkles') + '</span>' +
      '<div class="row-main"><b>主题</b><small>跟随系统，或固定浅色 / 深色</small></div>' +
      '</div>';
    html += '<div class="segmented theme-seg" role="group" aria-label="主题">' +
      themeBtn('system', '跟随系统') + themeBtn('light', '浅色') + themeBtn('dark', '深色') +
      '</div>';
    html += '</div></div>';
    html += '<div class="sec"><div class="sec-title">工具</div><div class="card-box">';
    html += '<button class="row row-btn" data-st-open="similar">' +
      '<span class="row-ico">' + icon('similar') + '</span>' +
      '<div class="row-main"><b>相似内容</b><small>按类型与时间段比对照片、视频、截图</small></div>' +
      icon('chevron', 'row-chevron') +
      '</button>';
    html += '<button class="row row-btn" data-st-open="trash">' +
      '<span class="row-ico">' + icon('trash') + '</span>' +
      '<div class="row-main"><b>待删箱</b><small>' + st.trash + ' 项等待确认</small></div>' +
      '<span class="row-count">' + st.trash + '</span>' + icon('chevron', 'row-chevron') +
      '</button>';
    html += '<button class="row row-btn" data-st-open="month">' +
      '<span class="row-ico">' + icon('clock') + '</span>' +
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
      '<button class="row row-btn" id="stRefresh"><span class="row-ico">' + icon('restore') + '</span><div class="row-main"><b>刷新相册</b><small>重新读取系统相册</small></div></button>' +
      '<button class="row row-btn danger-row" id="stReset"><span class="row-ico">' + icon('trash') + '</span><div class="row-main"><b>重置本地整理进度</b><small>不恢复已删除文件</small></div></button>' +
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
        S.filter = { type: 'all', month: null, year: null, album: null };
        S.round = null;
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
    var show = S.screen === 'home' || S.screen === 'albums' || S.screen === 'trash';
    bar.classList.toggle('hidden', !show);
    var tabs = bar.querySelectorAll('[data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === S.screen);
    }
  }

  function renderHome() {
    var box = $('homeBody');
    if (!box) return;
    updateTabbar();
    var sc = S.homeScroll || 0;
    if (!S.loaded) {
      box.innerHTML = '<div class="home-loading"><div class="spinner"></div><span>正在读取相册…</span></div>';
      return;
    }
    var pending = S.pending || [];
    var totalAll = S.assets.length;
    var nPhoto = 0, nVideo = 0, nShot = 0, nLarge = 0;
    for (var i = 0; i < pending.length; i++) {
      var a = pending[i];
      if (a.t === 'i') nPhoto++;
      if (a.t === 'v') nVideo++;
      if (a.t === 'i' && a.sc) nShot++;
      if ((a.s || 0) >= LARGE) nLarge++;
    }
    var st = stats();
    var processed = st.keep + st.filed + st.trash + st.gone;
    var pct = totalAll ? Math.min(100, Math.round(processed * 100 / totalAll)) : 0;
    var todayList = todayMemories().filter(function (x) { return !S.state.gone[x.id] && !S.state.trash[x.id]; });
    var html = '';
    if (!totalAll) {
      html += '<div class="done-card"><div class="done-ico">' + icon('photos') + '</div>' +
        '<h3>还没有读取到照片</h3><p>' + (S.perm === 'partial' ? '当前只授权了部分照片，允许访问全部后再试。' : '检查相册权限，或重新读取系统相册。') + '</p>' +
        '<div class="done-actions"><button class="btn primary" id="homePerm">允许访问相册</button><button class="btn" id="homeRefresh">重新读取</button></div></div>';
    } else {
      html += '<div class="hero-card">' +
        '<div class="hero-art" aria-hidden="true">' +
          '<img class="hero-postcard postcard-day" src="postcard_day.svg" alt="">' +
          '<img class="hero-postcard postcard-night" src="postcard_night.svg" alt="">' +
        '</div>' +
        '<div class="hero-top"><span class="hero-label">待整理</span>' +
          (S.perm === 'partial' ? '<small class="hero-note">仅统计已授权内容</small>' : '') +
          '<div class="hero-number"><b class="hero-count">' + fmtNum(pending.length) + '</b><span class="hero-unit">项</span></div></div>' +
        '<div class="hero-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="hero-foot"><span>已处理 ' + fmtNum(processed) + '</span><span>' + pct + '%</span></div>' +
        '</div>';
      html += '<div class="section-head"><h2>快速开始</h2></div><div class="card-list">';
      html += '<button class="list-row" type="button" data-open-filter="all">' +
        '<span class="row-ico">' + icon('photos') + '</span>' +
        '<span class="row-main"><b>所有未整理</b></span>' +
        '<span class="row-count">' + fmtNum(pending.length) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" type="button" data-open-similar="1">' +
        '<span class="row-ico">' + icon('similar') + '</span>' +
        '<span class="row-main"><b>相似内容</b></span>' +
        '<span class="row-start">开始比对</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" type="button" data-open-filter="photo">' +
        '<span class="row-ico">' + icon('photos') + '</span>' +
        '<span class="row-main"><b>仅照片</b></span>' +
        '<span class="row-count">' + fmtNum(nPhoto) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" type="button" data-open-filter="screenshot">' +
        '<span class="row-ico">' + icon('screenshot') + '</span>' +
        '<span class="row-main"><b>截图</b></span>' +
        '<span class="row-count">' + fmtNum(nShot) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" type="button" data-open-filter="video">' +
        '<span class="row-ico">' + icon('video') + '</span>' +
        '<span class="row-main"><b>视频</b></span>' +
        '<span class="row-count">' + fmtNum(nVideo) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '<button class="list-row" type="button" data-open-filter="large">' +
        '<span class="row-ico">' + icon('large') + '</span>' +
        '<span class="row-main"><b>大文件</b></span>' +
        '<span class="row-count">' + fmtNum(nLarge) + '</span>' + icon('chevron', 'row-chevron') +
        '</button>';
      html += '</div>';
      html += '<div class="section-head memory-head"><h2>旧时光</h2></div><div class="memory-grid">' +
        '<button class="memory-card" type="button" data-memory="random">' +
          '<span class="mem-text"><b>回忆盲盒</b><small>随机翻一张</small></span>' + icon('chevron', 'mem-arrow') +
        '</button>' +
        '<button class="memory-card" type="button" data-memory="today">' +
          '<span class="mem-text"><b>那年今日</b><small>' + (todayList.length ? (todayList.length + ' 张旧照片') : '暂无往年照片') + '</small></span>' + icon('chevron', 'mem-arrow') +
        '</button>' +
        '</div>';
      var years = {};
      for (i = 0; i < pending.length; i++) {
        var aa = pending[i];
        var mk = monthKey(aa.d);
        var yk = mk.slice(0, 4);
        if (!years[yk]) years[yk] = { total: 0, months: {} };
        years[yk].total++;
        if (!years[yk].months[mk]) years[yk].months[mk] = { count: 0 };
        years[yk].months[mk].count++;
      }
      var ykeys = Object.keys(years).sort().reverse();
      if (ykeys.length) {
        var openY = S.homeOpenYear;
        if (openY && ykeys.indexOf(openY) < 0) { openY = null; S.homeOpenYear = null; }
        html += '<div class="section-head time-head"><h2>按时间整理</h2><button class="section-action" type="button" data-home-random="1">' + icon('shuffle', 'section-action-ico') + '<span>随机月份</span></button></div><div class="time-card">';
        for (i = 0; i < ykeys.length; i++) {
          var yk2 = ykeys[i];
          var yr = years[yk2];
          var isOpen = openY === yk2;
          html += '<div class="year-block' + (isOpen ? ' open' : '') + '">' +
            '<button class="year-row" type="button" data-toggle-year="' + esc(yk2) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="year-panel-' + esc(yk2) + '">' +
              '<span class="year-name">' + esc(yk2) + '<em>年</em></span>' +
              '<span class="year-right"><span class="year-meta">' + fmtNum(yr.total) + ' 项</span>' + icon('chevron', 'year-chevron') + '</span>' +
            '</button>';
          if (isOpen) {
            html += '<div class="year-panel" id="year-panel-' + esc(yk2) + '"><div class="month-grid">';
            var mkeys = Object.keys(yr.months).sort().reverse();
            for (var j = 0; j < mkeys.length; j++) {
              var mkey = mkeys[j];
              var mm = parseInt(mkey.slice(5, 7), 10);
              html += '<button class="month-card" type="button" data-open-month="' + esc(mkey) + '">' +
                '<span class="month-name">' + mm + '月</span>' +
                '<span class="month-count">' + fmtNum(yr.months[mkey].count) + ' 项</span>' +
                icon('chevron', 'month-arrow') +
                '</button>';
            }
            html += '</div><button class="year-all" type="button" data-open-year="' + esc(yk2) + '"><span>整理全年</span>' + icon('forward') + '</button></div>';
          }
          html += '</div>';
        }
        html += '</div>';
      } else {
        html += '<div class="done-card"><div class="done-ico">' + icon('check') + '</div>' +
          '<h3>全部整理完了</h3><p>没有待整理的照片和视频了。已保留 ' + fmtNum(st.keep) + ' 项，已归档 ' + fmtNum(st.filed) + ' 项。</p>' +
          '<div class="done-actions">' + (st.trash ? '<button class="btn" id="homeTrash">查看待删箱（' + st.trash + '）</button>' : '') + '</div></div>';
      }
    }
    box.innerHTML = html;
    if (sc) {
      box.scrollTop = sc;
      requestAnimationFrame(function () { if (box.scrollTop !== sc) box.scrollTop = sc; });
    }
    if (S.animateYearYear) {
      var ay = S.animateYearYear;
      S.animateYearYear = null;
      animateYearPanel(ay);
    }
  }

  function animateYearPanel(y) {
    var panel = $('year-panel-' + y);
    if (!panel || Motion.reduced || !panel.animate) return;
    var h = panel.offsetHeight;
    if (!h) return;
    panel.style.overflow = 'hidden';
    var an = panel.animate([
      { height: '0px', opacity: 0 },
      { height: h + 'px', opacity: 1 }
    ], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
    an.onfinish = function () { panel.style.overflow = ''; };
  }

  function renderAlbumsPage() {
    var box = $('albumsBody');
    if (!box) return;
    updateTabbar();
    var sc = S.albumsScroll || 0;
    if (!S.loaded) {
      box.innerHTML = '<div class="home-loading"><div class="spinner"></div><span>正在读取相册…</span></div>';
      return;
    }
    var map = {};
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      if (S.state.gone[a.id]) continue;
      var name = a.b || '未分类';
      if (!map[name]) map[name] = { name: name, total: 0, pending: 0 };
      map[name].total++;
      if (!isProcessed(a)) map[name].pending++;
    }
    var arr = Object.keys(map).map(function (k) { return map[k]; });
    arr.sort(function (x, y) { return (y.pending - x.pending) || (y.total - x.total) || x.name.localeCompare(y.name); });
    var html = '';
    if (!arr.length) {
      html = '<div class="done-card"><div class="done-ico">' + icon('folder') + '</div><h3>还没有相簿</h3><p>整理照片时点“归档”，相簿会出现在这里。</p></div>';
    } else {
      html = '<div class="section-head"><h2>全部相簿</h2><span class="section-sub">共 ' + arr.length + ' 个</span></div><div class="card-list">';
      for (var j = 0; j < arr.length; j++) {
        var al = arr[j];
        html += '<button class="list-row" type="button" data-open-album="' + esc(al.name) + '">' +
          '<span class="row-ico">' + icon('album') + '</span>' +
          '<span class="row-main"><b>' + esc(al.name) + '</b><small>待整理 ' + fmtNum(al.pending) + ' 项 · 共 ' + fmtNum(al.total) + ' 项</small></span>' +
          '<span class="row-count">' + fmtNum(al.pending) + '</span>' + icon('chevron', 'row-chevron') +
          '</button>';
      }
      html += '</div>';
    }
    box.innerHTML = html;
    if (sc) {
      box.scrollTop = sc;
      requestAnimationFrame(function () { if (box.scrollTop !== sc) box.scrollTop = sc; });
    }
  }

  function openHomeFilter(f) {
    var nf = normalizeFilter(f);
    var sameManual = S.round && !S.round.random && S.round.key === scopeKey(nf);
    S.randomMode = false;
    S.filter = nf;
    if (sameManual) {
      recomputeDeck();
      if (S.deck.length) {
        renderDeck();
        showScreen('deck');
        return;
      }
    }
    S.deckReset = true;
    recomputeDeck();
    startRound();
    renderDeck();
    showScreen('deck');
  }

  function onHomeClick(e) {
    var ty = e.target.closest('[data-toggle-year]');
    if (ty) {
      var yv = ty.getAttribute('data-toggle-year');
      S.homeOpenYear = (S.homeOpenYear === yv) ? null : yv;
      S.animateYearYear = S.homeOpenYear ? yv : null;
      haptic(6);
      renderHome();
      return;
    }
    var m = e.target.closest('[data-open-month]');
    if (m) { openHomeFilter({ type: 'all', month: m.getAttribute('data-open-month'), year: null, album: null }); return; }
    var y = e.target.closest('[data-open-year]');
    if (y) { openHomeFilter({ type: 'all', month: null, year: y.getAttribute('data-open-year'), album: null }); return; }
    var f = e.target.closest('[data-open-filter]');
    if (f) { openHomeFilter({ type: f.getAttribute('data-open-filter'), month: null, year: null, album: null }); return; }
    if (e.target.closest('[data-open-similar]')) { openSimilarPage(); return; }
    var mem = e.target.closest('[data-memory]');
    if (mem) { openMemory(mem.getAttribute('data-memory')); return; }
    if (e.target.closest('[data-home-random]')) {
      var homeRes = randomStartMonth();
      if (homeRes === true) { S.navStack = []; showScreen('deck'); }
      else if (homeRes === 'same' && S.screen !== 'deck') {
        S.navStack = [];
        recomputeDeck();
        renderDeck();
        showScreen('deck');
      }
      return;
    }
    if (e.target.closest('#homePerm')) { requestPerm(); return; }
    if (e.target.closest('#homeRefresh')) { refreshLibrary(); return; }
    if (e.target.closest('#homeTrash')) { openTrash(); return; }
  }

  function onAlbumsClick(e) {
    var b = e.target.closest('[data-open-album]');
    if (!b) return;
    haptic(6);
    openHomeFilter({ type: 'all', album: b.getAttribute('data-open-album'), month: null, year: null });
  }

  function onTabClick(e) {
    var b = e.target.closest('[data-tab]');
    if (!b) return;
    var t = b.getAttribute('data-tab');
    if (t !== 'home' && t !== 'albums' && t !== 'trash') return;
    S.navStack = [];
    haptic(6);
    if (t === 'home') {
      if (S.screen === 'home') renderHome(); else showScreen('home', { noPush: true });
    } else if (t === 'albums') {
      if (S.screen === 'albums') renderAlbumsPage(); else showScreen('albums', { noPush: true });
    } else {
      if (S.screen === 'trash') renderTrash(); else showScreen('trash', { noPush: true });
    }
  }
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
    if (S.memory.drag) cancelMemoryDrag();
    S.memory.viewId = (S.memory.viewId || 0) + 1;
    var prevShown = S.memory.shownId || 0;
    var mode = S.memory.mode === 'today' ? 'today' : 'random';
    $('memoryTitle').textContent = mode === 'today' ? '那年今日' : '回忆盲盒';
    var prevList = S.memory.list || [];
    var list = prevList.filter(function (x) { return x && !isProcessed(x) && !isFoldedForDisplay(x); });
    var removedByFold = prevList.length > 0 && prevList.every(function (x) {
      return x && !isProcessed(x) && S.liveScanSettled && isFoldedForDisplay(x);
    });
    if (mode === 'random' && !list.length && removedByFold) {
      var replacement = pickRandomOldAsset();
      if (replacement && !isProcessed(replacement) && !isFoldedForDisplay(replacement)) {
        S.memory.list = list = [replacement];
        S.memory.idx = 0;
        S.memory.lastId = replacement.id;
      }
    }
    if (list.length !== (S.memory.list || []).length) {
      S.memory.list = list;
      if ((S.memory.idx || 0) >= list.length) S.memory.idx = 0;
    }
    if (!list.length) {
      S.memory.shownId = 0;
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
    if (prevShown) {
      for (var si = 0; si < list.length; si++) {
        if (list[si].id === prevShown) { idx = si; break; }
      }
    }
    if (idx < 0) idx = 0;
    if (idx >= list.length) idx = list.length - 1;
    S.memory.idx = idx;
    var a = list[idx];
    S.memory.shownId = a.id;
    var ago = yearsAgo(a.d);
    var dt = new Date(a.d || 0);
    var y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate();
    var prefix = ago > 0 ? (ago + ' 年前') : '不久之前';
    var showInfo = S.prefs.showInfo !== false;
    var html = '<div class="mem-stage">';
    html += '<div class="mem-paper tone-' + (m - 1) % 5 + '">' +
      '<div class="mem-hint mem-hint-keep">↓ 保留</div>' +
      '<div class="mem-hint mem-hint-trash">↑ 待删</div>' +
      '<div class="mem-date"><span>' + y + '年' + m + '月' + d + '日</span><em>' + prefix + '</em></div>' +
      '<button class="mem-photo" data-mem-open="' + a.id + '">' +
        '<img draggable="false" src="' + previewThumbUrl(a) + '" alt="">' +
        '<span class="mem-pill">' + (a.t === 'v' ? ('视频 ' + fmtDur(a.du)) : (a.sc ? '截图' : '照片')) + '</span>' +
      '</button>' +
      (showInfo
        ? '<div class="mem-info">' +
            '<div class="mem-date-line">' + esc(cardDateText(a)) + '</div>' +
            '<div class="mem-sub" data-mem-meta="' + a.id + '">' + esc(cardMetaLine(a)) + '</div>' +
          '</div>'
        : '') +
      '</div>';
    html += '<div class="mem-gesture-tip">上滑待删 · 下滑保留' + (mode === 'today' ? ' · 左右切换' : '') + ' · 点图看大图</div>';
    if (mode === 'today' && list.length > 1) {
      html += '<div class="mem-pager">' +
        '<button class="icon-btn glass" data-mem-step="-1" aria-label="上一张"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('back') + '</button>' +
        '<span>' + (idx + 1) + ' / ' + list.length + '</span>' +
        '<button class="icon-btn glass" data-mem-step="1" aria-label="下一张"' + (idx >= list.length - 1 ? ' disabled' : '') + '>' + icon('forward') + '</button>' +
        '</div>';
    }
    html += '<div class="mem-actions">' +
      '<button class="btn primary" data-mem-again="1">' + icon(mode === 'today' ? 'forward' : 'shuffle') + (mode === 'today' ? '看下一张' : '再翻一张') + '</button>' +
      (a.t !== 'v' ? '<button class="btn" data-mem-postcard="' + a.id + '">' + icon('share') + '分享</button>' : '') +
      '</div>';
    if (storyEligible(a)) html += '<button class="btn mem-story-btn" data-mem-story="' + a.id + '">' + icon('book') + '照片故事</button>';
    html += '<button class="btn text mem-clean" data-mem-clean="' + esc(monthKey(a.d)) + '">整理这个月（' + esc(monthLabel(monthKey(a.d))) + '）</button>';
    html += '</div>';
    box.innerHTML = html;
    var paper = box.querySelector('.mem-paper');
    if (paper) bindMemorySwipe(paper, a);
    if (showInfo) requestLocation(a, true);
  }

  function cancelMemoryDrag() {
    var d = S.memory && S.memory.drag;
    if (!d) return;
    S.memory.drag = null;
    if (typeof d.cancel === 'function') {
      try { d.cancel(); } catch (e) {}
    }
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
    var dragToken = null;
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
      if (Math.abs(x) > 6 || Math.abs(y) > 6) {
        if (!moved) {
          moved = true;
          try { el.setPointerCapture(pid); } catch (err) {}
        }
      }
      hist.push({ t: now, x: e.clientX, y: e.clientY });
      while (hist.length > 2 && now - hist[0].t > 90) hist.shift();
      apply();
    }

    function cleanup() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    }

    function cancelActive() {
      dragging = false; pid = null;
      dragToken = null;
      if (S.memory && S.memory.drag && S.memory.drag.el === el) S.memory.drag = null;
      cleanup();
      stopSprings();
      if (el.isConnected) springTo(0, 0, 0, 0, 1, 0.34);
    }

    function onCancel(e) {
      if (!dragging || (e && e.pointerId !== pid)) return;
      cancelActive();
    }

    function onUp(e) {
      if (!dragging || e.pointerId !== pid) return;
      var tok = dragToken;
      dragging = false; pid = null;
      dragToken = null;
      if (S.memory && S.memory.drag === tok) S.memory.drag = null;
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
        if (!tok || tok.id !== a.id || tok.viewId !== S.memory.viewId || tok.gen !== S.liveScanGen ||
            !el.isConnected || S.screen !== 'memory' || S.byId[a.id] !== a || !validAccessible(a) || S.busy) {
          stopSprings();
          if (el.isConnected) springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
          return;
        }
        stopSprings();
        var done = finalizeMemorySwipe(el, a, py < 0 ? 'trash' : 'keep', x, y, v.vx, v.vy);
        if (!done && el.isConnected) springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
        return;
      }
      var horizontal = S.memory.mode === 'today' && Math.abs(x) > Math.abs(y) * 1.2 &&
        Math.abs(px) >= Math.abs(py) && Math.abs(px) > 72;
      if (horizontal) {
        if (!tok || tok.id !== a.id || tok.viewId !== S.memory.viewId || tok.gen !== S.liveScanGen ||
            !el.isConnected || S.screen !== 'memory' || S.byId[a.id] !== a || !validAccessible(a) || S.busy) {
          stopSprings();
          if (el.isConnected) springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
          return;
        }
        var l = S.memory.list || [];
        var ni = (S.memory.idx || 0) + (x < 0 ? 1 : -1);
        if (ni >= 0 && ni < l.length) {
          S.memory.shownId = 0;
          S.memory.idx = ni;
          renderMemory();
          haptic(6);
        } else {
          springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
        }
        return;
      }
      springTo(0, 0, v.vx, v.vy, 1.0, 0.34);
    }

    el.addEventListener('pointerdown', function (e) {
      if (S.busy || e.button === 2) return;
      if (e.target.closest('.mem-actions, .mem-clean, .mem-pager, .memory-empty')) return;
      if (S.memory.drag) cancelMemoryDrag();
      stopSprings();
      dragging = true; moved = false; pid = e.pointerId;
      dragToken = { id: a.id, viewId: S.memory.viewId, gen: S.liveScanGen, el: el, cancel: cancelActive };
      S.memory.drag = dragToken;
      sx = e.clientX - x; sy = e.clientY - y;
      t0 = performance.now();
      h = el.offsetHeight || h;
      hist = [{ t: t0, x: e.clientX, y: e.clientY }];
      el.style.transition = 'none';
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
    el.addEventListener('lostpointercapture', function (e) {
      if (dragging && e.pointerId === pid && e.target === el) cancelActive();
    });
  }

  function onMemoryClick(e) {
    if (performance.now() < (S.memSuppressClick || 0)) { e.preventDefault(); return; }
    var postcardBtn = e.target.closest('[data-mem-postcard]');
    if (postcardBtn) {
      var pid = parseInt(postcardBtn.getAttribute('data-mem-postcard'), 10);
      var pa = S.byId[pid];
      if (pa) openPostcard(pa);
      return;
    }
    var storyBtn = e.target.closest('[data-mem-story]');
    if (storyBtn) {
      var sid = parseInt(storyBtn.getAttribute('data-mem-story'), 10);
      var sa = S.byId[sid];
      if (sa) openStoryEditor(sa);
      return;
    }
    if (e.target.closest('[data-mem-random]')) { S.memory.shownId = 0; openMemory('random'); return; }
    if (e.target.closest('[data-mem-back]')) { goBack(); return; }
    var openBtn = e.target.closest('[data-mem-open]');
    if (openBtn) {
      var id = parseInt(openBtn.getAttribute('data-mem-open'), 10);
      var a = S.byId[id];
      if (a) openPreview(a);
      return;
    }
    if (e.target.closest('[data-mem-again]')) {
      S.memory.shownId = 0;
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
      if (ni >= 0 && ni < l.length) { S.memory.shownId = 0; S.memory.idx = ni; renderMemory(); haptic(6); }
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
    var pages = { home: 'homeScreen', deck: 'deckScreen', trash: 'trashPage', settings: 'settingsPage', similar: 'similarPage', memory: 'memoryPage', albums: 'albumsPage' };
    var ids = ['homeScreen', 'deckScreen', 'trashPage', 'settingsPage', 'similarPage', 'memoryPage', 'albumsPage'];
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
    if (name === 'albums') renderAlbumsPage();
    if (name === 'settings') renderSettings();
    if (name === 'trash') renderTrash();
    if (name === 'similar') renderSimilar();
    if (name === 'memory') renderMemory();
    updateTabbar();
    updateHeader();
    syncBack();
    applySystemBars();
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
      sheetVisible('filterSheet') ||
      sheetVisible('infoSheet') ||
      !$('confirm').classList.contains('hidden') ||
      !$('updateDialog').classList.contains('hidden');
    var need = overlay || S.screen !== 'home';
    try { window.bridge.setBackIntercept(!!need); } catch (e) {}
  }

  window.handleBack = function () {
    if (window.bridge && window.bridge.closeVideoIfOpen && window.bridge.closeVideoIfOpen()) return;
    if (!$('updateDialog').classList.contains('hidden')) { closeUpdateDialog(); return; }
    if (!$('confirm').classList.contains('hidden')) { closeConfirm(); return; }
    if (!$('preview').classList.contains('hidden')) { closePreview(); return; }
    if (sheetVisible('albumSheet')) { closeAlbumSheet(); return; }
    if (sheetVisible('monthSheet')) { closeMonthSheet(); return; }
    if (sheetVisible('filterSheet')) { closeFilterSheet(); return; }
    if (sheetVisible('infoSheet')) { closeInfoSheet(); return; }
    if (S.screen !== 'home') { goBack(); return; }
  };

  function confirmBox(title, msg, okText, fn, kind, cancelFn, cancelText) {
    S.confirmFn = fn;
    S.confirmKind = kind || '';
    S.confirmCancelFn = cancelFn || null;
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    $('confirmOk').textContent = okText || '确定';
    $('confirmCancel').textContent = cancelText || '取消';
    $('confirm').classList.remove('hidden');
    syncBack();
  }
  function closeConfirm() {
    $('confirm').classList.add('hidden');
    $('confirmCancel').textContent = '取消';
    var cfn = S.confirmCancelFn;
    S.confirmFn = null;
    S.confirmKind = '';
    S.confirmCancelFn = null;
    syncBack();
    if (cfn) cfn();
  }
  function onConfirmOk() {
    var fn = S.confirmFn;
    $('confirm').classList.add('hidden');
    $('confirmCancel').textContent = '取消';
    S.confirmFn = null;
    S.confirmKind = '';
    S.confirmCancelFn = null;
    syncBack();
    if (fn) fn();
  }
  function invalidatePurgeConfirm() {
    if (S.confirmKind === 'purge' && S.confirmFn && !$('confirm').classList.contains('hidden')) {
      closeConfirm();
      toast('页面或权限状态已变化，请重新确认');
    }
  }
  function trashConfirmSnapshot() {
    var t = trashInfo();
    var items = t.items.slice().sort(function (x, y) { return x.id - y.id; });
    var ids = [], parts = [];
    for (var i = 0; i < items.length; i++) {
      var a = items[i];
      ids.push(a.id);
      parts.push([a.id, String(a.t || ''), String(a.n || ''), String(a.p || ''), String(a.m || ''), Math.round(+(a.s || 0)), +(a.d || 0)]);
    }
    return {
      ids: ids,
      sig: JSON.stringify(parts),
      perm: S.perm,
      liveGen: S.liveScanGen,
      hasCompanion: items.some(isCompanionVideo),
      hasUncertain: items.some(liveInfoUncertain)
    };
  }
  function trashConfirmStillValid(snap) {
    if (!snap || snap.hasCompanion || snap.hasUncertain || S.busy) return false;
    if (snap.liveGen !== S.liveScanGen) return false;
    if (S.perm === 'none' || S.perm !== snap.perm) return false;
    var cur = trashConfirmSnapshot();
    return !cur.hasCompanion && !cur.hasUncertain && cur.perm === snap.perm && cur.liveGen === snap.liveGen && cur.ids.length === snap.ids.length && cur.sig === snap.sig;
  }
  function invalidateTrashConfirm() {
    if (S.confirmKind === 'trash' && S.confirmFn && !$('confirm').classList.contains('hidden')) {
      closeConfirm();
      toast('页面或权限状态已变化，请重新确认');
    }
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
    invalidatePurgeConfirm();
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

  function deckAction(action) {
    var a = topDeckAsset();
    if (!a) return;
    if (S.sliderDrag || S.sliderPreview != null) return;
    if (action === 'archive') { if (openAlbumSheet(a)) haptic(8); return; }
    if (S.busy || S.cardAnim || S.decisionLock) return;
    var el = $('card0');
    if (!el) return;
    finalizeSwipe(action, el, a, 0, 0, 0, action === 'trash' ? -900 : 900);
  }

  function bindEvents() {
    $('authPerm').addEventListener('click', requestPerm);
    $('authSys').addEventListener('click', openSystemSettings);
    $('homeMore').addEventListener('click', openSettings);
    $('homeBody').addEventListener('click', onHomeClick);
    $('albumsBody').addEventListener('click', onAlbumsClick);
    $('tabbar').addEventListener('click', onTabClick);
    $('deckBack').addEventListener('click', goBack);
    $('undoBtn').addEventListener('click', undoLast);
    $('filterBtn').addEventListener('click', openFilterSheet);
    $('randomMonthBtn').addEventListener('click', function () {
      haptic(6);
      randomStartMonth();
    });
    $('actionTrash').addEventListener('click', function () { deckAction('trash'); });
    $('actionArchive').addEventListener('click', function () { deckAction('archive'); });
    $('actionKeep').addEventListener('click', function () { deckAction('keep'); });
    $('permBannerBtn').addEventListener('click', requestPerm);
    $('trashBtn').addEventListener('click', openTrash);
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
    $('albumQuick').addEventListener('click', onAlbumPick);
    $('albumList').addEventListener('click', onAlbumPick);
    $('albumNewBtn').addEventListener('click', onAlbumNew);
    $('albumSearch').addEventListener('input', function () { S.albumSearch = $('albumSearch').value; renderAlbumList(); });
    $('monthList').addEventListener('click', onMonthPick);
    $('filterBody').addEventListener('click', onFilterClick);
    $('filterDoneBtn').addEventListener('click', closeFilterSheet);
    $('confirmCancel').addEventListener('click', closeConfirm);
    $('confirmOk').addEventListener('click', onConfirmOk);
    var aClose = $('albumSheet').querySelector('[data-close="album"]');
    if (aClose) aClose.addEventListener('click', closeAlbumSheet);
    var mClose = $('monthSheet').querySelector('[data-close="month"]');
    if (mClose) mClose.addEventListener('click', closeMonthSheet);
    var mCloseBtn = $('monthClose');
    if (mCloseBtn) mCloseBtn.addEventListener('click', closeMonthSheet);
    var fClose = $('filterSheet').querySelector('[data-close="filter"]');
    if (fClose) fClose.addEventListener('click', closeFilterSheet);
    var iClose = $('infoSheet').querySelectorAll('[data-close-info]');
    for (var ii = 0; ii < iClose.length; ii++) iClose[ii].addEventListener('click', closeInfoSheet);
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
    var dark = false;
    try {
      var root = document.documentElement;
      dark = resolvedDark();
      if (root.getAttribute('data-theme') !== (dark ? 'dark' : 'light')) root.setAttribute('data-theme', dark ? 'dark' : 'light');
    } catch (e) {}
    var deckEl = $('deckScreen');
    var deckDark = S.screen === 'deck' && deckEl && !deckEl.classList.contains('done-mode');
    var pvEl = $('preview');
    var previewOpen = pvEl && !pvEl.classList.contains('hidden');
    var barDark = dark || deckDark || previewOpen;
    var mode = barDark ? 'dark' : 'light';
    if (S.lastBarMode !== mode) {
      S.lastBarMode = mode;
      try { if (window.bridge && window.bridge.setSystemBars) window.bridge.setSystemBars(mode); } catch (e) {}
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) { try { meta.setAttribute('content', barDark ? '#23262C' : '#F8F3EE'); } catch (e) {} }
  }
  function setTheme(mode) {
    S.theme = (mode === 'light' || mode === 'dark') ? mode : 'system';
    try { localStorage.setItem(LS_THEME, S.theme); } catch (e) {}
    applySystemBars();
    haptic(6);
    if (S.screen === 'settings') renderSettings();
  }
  window.onSystemTheme = function () { S.lastBarMode = null; applySystemBars(); };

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



  // ================= v1.6 overlay =================
  var LS_PREF = 'albumclean_prefs_v1';
  var LS_BP = 'albumclean_breakpoint_v1';
  var LS_LOC = 'albumclean_loc_cache_v2';
  var LS_HINT_N = 'albumclean_hint_count_v1';
  var V16_DEF = { order: 'newest', vibrate: true, keepAwake: false, showInfo: true, locNet: false, location: 'offline' };
  S.prefs = { order: 'newest', vibrate: true, keepAwake: false, showInfo: true, locNet: false, location: 'offline', deepSens: 'standard', deepCats: { blur: true, dark: true, bright: true, accidental: true }, protectedDirs: [], recentDays: 30, liveCache: true, liveCacheExplicit: false };
  S.bp = null;
  S.simTask = 0;
  S.simWorker = null;
  S.simGrouping = null;
  S.hintCount = 0;
  S.locCache = {};
  S.liveCache = {};
  S.liveHints = {};
  S.liveCacheToken = 0;
  S.liveCacheWaiting = false;
  S.liveCachePolls = 0;
  S.liveErrFor = null;
  S.liveFailed = {};
  S.liveScanGen = 0;
  S.liveScanDone = true;
  S.liveScanSettled = true;
  S.liveScanStart = 0;
  S.liveScanSlow = false;
  S.liveScanTotal = 0;
  S.liveScanChecked = 0;
  S.liveScanStats = { hits: 0, reads: 0, waitMs: 0 };
  S.liveScanWaitStart = 0;
  S.locPending = {};
  S.locTried = {};
  S.locPermOk = null;
  S.locPermRequesting = false;
  S.locPermWaiting = [];
  S.stale = false;
  S.loadError = false;
  S.suppressStartClick = false;
  S.lpTimer = null;
  S.homeSegTab = null;

  function loadPrefs() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_PREF) || 'null') || {};
      for (var k in V16_DEF) if (o[k] !== undefined) S.prefs[k] = o[k];
      S.prefs.order = S.prefs.order === 'oldest' ? 'oldest' : 'newest';
      S.prefs.vibrate = S.prefs.vibrate !== false;
      S.prefs.keepAwake = S.prefs.keepAwake === true;
      S.prefs.showInfo = S.prefs.showInfo !== false;
      S.prefs.locNet = S.prefs.locNet === true;
      S.prefs.location = 'offline';
      S.prefs.deepSens = (o.deepSens === 'low' || o.deepSens === 'high') ? o.deepSens : 'standard';
      var dc = (o.deepCats && typeof o.deepCats === 'object') ? o.deepCats : {};
      S.prefs.deepCats = {
        blur: dc.blur !== false, dark: dc.dark !== false, bright: dc.bright !== false, accidental: dc.accidental !== false
      };
      S.prefs.protectedDirs = Array.isArray(o.protectedDirs) ? o.protectedDirs.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 60) : [];
      S.prefs.recentDays = (o.recentDays === 0 || o.recentDays === 7 || o.recentDays === 14 || o.recentDays === 30 || o.recentDays === 90) ? o.recentDays : 30;
      S.prefs.liveCacheExplicit = o.liveCacheExplicit === true;
      S.prefs.liveCache = S.prefs.liveCacheExplicit ? (o.liveCache !== false) : true;
    } catch (e) {}
  }
  function savePrefs() {
    try { localStorage.setItem(LS_PREF, JSON.stringify(S.prefs)); return true; } catch (e) { return false; }
  }
  function syncLiveCachePref() {
    try {
      if (window.bridge && typeof window.bridge.setLiveCacheEnabled === 'function') {
        window.bridge.setLiveCacheEnabled(!!S.prefs.liveCache);
      }
    } catch (e) {}
  }
  function loadBp() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_BP) || 'null');
      if (o && o.id != null && o.filter) S.bp = o;
    } catch (e) {}
  }
  function persistBp() {
    try {
      if (S.bp) localStorage.setItem(LS_BP, JSON.stringify(S.bp));
      else localStorage.removeItem(LS_BP);
    } catch (e) {}
  }
  function loadLocCache() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_LOC) || 'null') || {};
      if (o && typeof o === 'object') S.locCache = o;
    } catch (e) { S.locCache = {}; }
  }
  function saveLocCache() {
    try {
      var keys = Object.keys(S.locCache);
      if (keys.length > 400) {
        for (var i = 0; i < keys.length - 400; i++) delete S.locCache[keys[i]];
      }
      localStorage.setItem(LS_LOC, JSON.stringify(S.locCache));
    } catch (e) {}
  }
  function haptic(ms) {
    if (S.prefs && S.prefs.vibrate === false) return;
    try { if (window.bridge && window.bridge.haptic) window.bridge.haptic(ms); } catch (e) {}
  }
  function monthKey(ts) {
    if (!ts || isNaN(ts) || ts <= 0) return 'unknown';
    var d = new Date(ts);
    if (isNaN(d.getTime()) || d.getFullYear() < 1970) return 'unknown';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }
  function monthLabel(k) {
    if (k === 'unknown' || !k) return '日期未知';
    var p = String(k).split('-');
    return p[0] + ' 年 ' + parseInt(p[1], 10) + ' 月';
  }
  function monthLabelShort(k) {
    if (k === 'unknown' || !k) return '日期未知';
    var p = String(k).split('-');
    return parseInt(p[1], 10) + '月 ' + p[0];
  }
  function cardDateLabel(ts, withYear) {
    if (!ts || ts <= 0) return '日期未知';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '日期未知';
    return (withYear ? d.getFullYear() + ' 年 ' : '') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fullDate(ts) {
    if (!ts || ts <= 0) return '日期未知';
    var d = new Date(ts);
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function dateTimeLabel(ts) {
    if (!ts || ts <= 0) return '日期未知';
    var d = new Date(ts);
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日　' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function cardCrossYear() {
    var list = (S.deck && S.deck.length) ? S.deck : (S.pending || []);
    var ys = {}, n = 0;
    for (var i = 0; i < list.length; i++) {
      var t = list[i].d || 0; if (t <= 0) continue;
      var y = new Date(t).getFullYear();
      if (!ys[y]) { ys[y] = 1; n++; if (n > 1) return true; }
    }
    return false;
  }
  function hapticOk() { return S.prefs.vibrate !== false; }

  // ---- state persistence ----
  function loadState() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_STATE) || 'null');
      if (o && typeof o === 'object') {
        S.state = {
          keep: (o.keep && typeof o.keep === 'object') ? o.keep : {},
          trash: (o.trash && typeof o.trash === 'object') ? o.trash : {},
          filed: (o.filed && typeof o.filed === 'object') ? o.filed : {},
          gone: (o.gone && typeof o.gone === 'object') ? o.gone : {},
          cleaned: (o.cleaned && typeof o.cleaned === 'object') ? o.cleaned : {},
          protect: (o.protect && typeof o.protect === 'object') ? o.protect : {},
          goneAway: (o.goneAway && typeof o.goneAway === 'object') ? o.goneAway : {},
          lastTrash: (o.lastTrash && typeof o.lastTrash === 'object') ? o.lastTrash : null
        };
      }
    } catch (e) {}
    try {
      var hc = parseInt(localStorage.getItem(LS_HINT_N) || '0', 10);
      S.hintCount = (hc > 0 && hc < 3) ? hc : 0;
    } catch (e) {}
    try { S.hintShown = localStorage.getItem(LS_HINT) === '1'; } catch (e) {}
  }
  function saveState() {
    try { localStorage.setItem(LS_STATE, JSON.stringify(S.state)); return true; } catch (e) { return false; }
  }
  function indexAssets() {
    if (S.memory && S.memory.drag) cancelMemoryDrag();
    if (S.memory) {
      S.memory.viewId = (S.memory.viewId || 0) + 1;
      S.memory.shownId = 0;
    }
    S.byId = {};
    S.liveCache = {};
    S.liveHints = {};
    S.liveCacheToken = 0;
    S.liveCacheWaiting = false;
    S.liveCachePolls = 0;
    S.liveFailed = {};
    S.liveScanGen = (S.liveScanGen || 0) + 1;
    S.liveScanDone = false;
    S.liveScanSettled = false;
    S.liveScanStart = 0;
    S.liveScanSlow = false;
    S.liveScanTotal = 0;
    S.liveScanChecked = 0;
    S.liveScanActive = false;
    S.liveScanIds = {};
    S.liveScanSeen = {};
    S.liveScanStats = { hits: 0, reads: 0, waitMs: 0 };
    S.liveScanWaitStart = 0;
    if (S.liveSlowTimer) { clearTimeout(S.liveSlowTimer); S.liveSlowTimer = 0; }
    if (S.liveScanTimer) { clearTimeout(S.liveScanTimer); S.liveScanTimer = 0; }
    if (S.liveRefreshTimer) { clearTimeout(S.liveRefreshTimer); S.liveRefreshTimer = 0; }
    for (var i = 0; i < S.assets.length; i++) S.byId[S.assets[i].id] = S.assets[i];
    if (!S.assets.length) { S.liveScanDone = true; S.liveScanSettled = true; }
  }
  function libAssets() {
    var out = [];
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      if (S.state.gone[a.id] || isFoldedForDisplay(a)) continue;
      out.push(a);
    }
    return out;
  }
  function stats() {
    var s = { photos: 0, videos: 0, screenshots: 0, keep: 0, filed: 0, trash: 0, gone: 0, total: 0, pending: 0 };
    var lib = libAssets(), i;
    s.total = lib.length;
    for (i = 0; i < lib.length; i++) {
      var a = lib[i];
      if (a.t === 'v') s.videos++; else { s.photos++; if (a.sc) s.screenshots++; }
      if (!isProcessed(a)) s.pending++;
      if (S.state.keep[a.id]) s.keep++;
      else if (S.state.filed[a.id]) s.filed++;
      else if (S.state.trash[a.id]) s.trash++;
    }
    var gone = 0;
    for (var k in S.state.gone) if (S.state.gone[k]) gone++;
    s.gone = gone;
    return s;
  }
  function todayMemories() {
    var now = new Date();
    var m = now.getMonth() + 1, d = now.getDate(), y = now.getFullYear();
    var out = [];
    var pool = baseList();
    for (var i = 0; i < pool.length; i++) {
      var a = pool[i];
      if (!a.d || a.d <= 0) continue;
      var dt = new Date(a.d);
      if (isNaN(dt.getTime())) continue;
      if (dt.getMonth() + 1 === m && dt.getDate() === d && dt.getFullYear() < y) out.push(a);
    }
    out.sort(function (x, y2) { return (y2.d || 0) - (x.d || 0); });
    return out;
  }
  function roundReport(r) {
    if (!r || !r.initialIds || !r.initialIds.length) return null;
    var keep = 0, filed = 0, trash = 0, gone = 0, size = 0;
    var seen = {};
    for (var i = 0; i < r.initialIds.length; i++) {
      var id = r.initialIds[i];
      if (seen[id]) continue; seen[id] = 1;
      if (S.state.keep[id]) keep++;
      else if (S.state.filed[id]) filed++;
      else if (S.state.trash[id]) { trash++; var a = S.byId[id]; if (a) size += a.s || 0; }
      else if (S.state.gone[id]) gone++;
    }
    var handled = keep + filed + trash + gone;
    return { keep: keep, filed: filed, trash: trash, gone: gone, size: size, handled: handled, initial: r.initialCount || r.initialIds.length };
  }
  function canUndo() {
    if (!S.history.length) return false;
    var top = S.history[S.history.length - 1];
    return top.action !== 'filed';
  }
  function totalPending() { return baseList().length; }

  // ---- album identity ----
  function albumKeyOf(a) {
    if (a && a.bid != null && a.bid !== '') return 'd:' + a.bid;
    if (a && a.p) {
      var rel = String(a.p).replace(/\\/g, '/').replace(/\/+$/g, '');
      var dir = rel.replace(/\/[^\/]*$/, '');
      return 'p:' + dir;
    }
    return 'n:' + (((a && a.b) || '未分类').trim() || '未分类');
  }
  function albumRegistry() {
    var map = {};
    var lib = libAssets();
    for (var i = 0; i < lib.length; i++) {
      var a = lib[i];
      var key = albumKeyOf(a);
      var name = ((a.b || '').trim() || '未分类');
      if (!map[key]) map[key] = { key: key, name: name, parent: '', total: 0, pending: 0, _p: a.p || '' };
      var x = map[key];
      x.total++;
      if (!isProcessed(a)) x.pending++;
      if (!x._p && a.p) x._p = a.p;
    }
    var keys = Object.keys(map);
    var nameCount = {};
    for (var k = 0; k < keys.length; k++) { var nm = map[keys[k]].name; nameCount[nm] = (nameCount[nm] || 0) + 1; }
    var list = [];
    for (k = 0; k < keys.length; k++) {
      var o = map[keys[k]];
      if (o._p) {
        var parts = String(o._p).replace(/\\/g, '/').replace(/\/+$/g, '').split('/');
        if (parts.length && parts[parts.length - 1] === o.name) parts.pop();
        else parts.pop();
        o.parent = parts.join('/');
      }
      o.label = (nameCount[o.name] > 1 && o.parent) ? (o.parent + '/' + o.name) : (o.name);
      if (nameCount[o.name] > 1 && !o.parent) o.label = o.name + '（' + o.key.replace(/^[a-z]:/, '') + '）';
      delete o._p;
      list.push(o);
    }
    list.sort(function (x, y) { return (y.pending - x.pending) || (y.total - x.total) || x.label.localeCompare(y.label); });
    var byKey = {};
    for (k = 0; k < list.length; k++) byKey[list[k].key] = list[k];
    return { list: list, byKey: byKey };
  }
  function albumLabel(key) {
    if (!key) return '';
    var reg = albumRegistry();
    return reg.byKey[key] ? reg.byKey[key].label : key;
  }
  function scopeTitle(f) {
    f = normalizeFilter(f || S.filter);
    var parts = [];
    if (f.type !== 'all') parts.push(filterTypeLabel(f.type));
    if (f.month) parts.push(monthLabel(f.month));
    else if (f.year) parts.push(f.year + ' 年');
    if (f.album) parts.push('相簿「' + albumLabel(f.album) + '」');
    return parts.length ? parts.join(' · ') : '全部';
  }
  function applyFilter(list) {
    var f = normalizeFilter(S.filter);
    var out = list.slice();
    if (f.type === 'screenshot') out = out.filter(function (a) { return a.t === 'i' && a.sc; });
    else if (f.type === 'video') out = out.filter(function (a) { return a.t === 'v'; });
    else if (f.type === 'photo') out = out.filter(function (a) { return a.t === 'i'; });
    else if (f.type === 'large') out = out.filter(function (a) { return (a.s || 0) >= LARGE; });
    if (f.month) out = out.filter(function (a) { return monthKey(a.d) === f.month; });
    else if (f.year) out = out.filter(function (a) { return monthKey(a.d).slice(0, 4) === f.year; });
    if (f.album) out = out.filter(function (a) { return albumKeyOf(a) === f.album; });
    return out;
  }
  function sortDeckList(list) {
    var ord = S.prefs.order === 'oldest' ? 'oldest' : 'newest';
    list.sort(function (x, y) {
      var dx = x.d || 0, dy = y.d || 0;
      if (!dx && dy) return 1;
      if (dx && !dy) return -1;
      if (dx === dy) return ord === 'oldest' ? (x.id - y.id) : (y.id - x.id);
      return ord === 'oldest' ? (dx - dy) : (dy - dx);
    });
    return list;
  }
  function filterFromScopeKey(key) {
    try { var p = JSON.parse(key); return normalizeFilter({ type: p[0], month: p[1] || null, year: p[2] || null, album: p[3] || null }); } catch (e) { return normalizeFilter({}); }
  }
  function scopedPendingCount(f) {
    if (!f) return 0;
    var saved = S.filter;
    S.filter = normalizeFilter(f);
    var arr = applyFilter(baseList());
    S.filter = saved;
    return arr.length;
  }
  function canContinue() {
    if (!S.bp || !S.bp.filter) return false;
    if (S.bp.order && S.bp.order !== S.prefs.order) return false;
    return scopedPendingCount(S.bp.filter) > 0;
  }
  function findBreakIndex() {
    if (!S.bp || !S.bp.filter || S.randomMode) return -1;
    if (scopeKey(S.bp.filter) !== scopeKey(S.filter)) return -1;
    if (S.bp.order && S.bp.order !== S.prefs.order) return -1;
    var deck = S.deck || [];
    if (!deck.length) return -1;
    for (var i = 0; i < deck.length; i++) if (deck[i].id === S.bp.id) return i;
    var ts = S.bp.ts || 0;
    if (ts > 0) {
      if (S.prefs.order === 'oldest') {
        for (var j = 0; j < deck.length; j++) if ((deck[j].d || 0) > ts) return j;
      } else {
        for (var k = 0; k < deck.length; k++) if ((deck[k].d || 0) < ts && (deck[k].d || 0) > 0) return k;
      }
    }
    return 0;
  }
  function saveBreakpoint() {
    if (S.screen !== 'deck' || S.randomMode) return;
    var a = topDeckAsset();
    if (!a) { S.bp = null; persistBp(); return; }
    S.bp = { id: a.id, ts: a.d || 0, order: S.prefs.order, filter: normalizeFilter(S.filter), scope: scopeKey(S.filter) };
    persistBp();
  }
  function recomputeDeck() {
    var old = S.deck || [];
    var curId = old[S.deckPos] ? old[S.deckPos].id : null;
    var oldPos = S.deckPos || 0;
    S.pending = baseList();
    S.deck = sortDeckList(applyFilter(S.pending));
    if (S.deckReset) {
      S.deckReset = false;
      S.deckPos = 0;
      if (!S.randomMode) { var bi = findBreakIndex(); if (bi >= 0) S.deckPos = bi; }
    } else if (curId != null) {
      var ni = -1;
      for (var di = 0; di < S.deck.length; di++) if (S.deck[di].id === curId) { ni = di; break; }
      if (ni >= 0) S.deckPos = ni;
      else S.deckPos = Math.min(oldPos, Math.max(0, S.deck.length - 1));
    } else {
      var bi2 = findBreakIndex();
      S.deckPos = bi2 >= 0 ? bi2 : 0;
    }
    if (!(S.deckPos >= 0)) S.deckPos = 0;
    if (S.deckPos >= S.deck.length) S.deckPos = Math.max(0, S.deck.length - 1);
    if (typeof syncCleaned === 'function') syncCleaned();
    updateHeader(); updateTrashBadge(); updateUndoButton(); updateFilterButton();
    if (S.screen === 'home') renderHome();
    if (S.screen === 'albums') renderAlbumsPage();
    if (S.screen === 'trash') renderTrash();
  }
  function updateHeader() {
    if (!$('scopeTitle') || !$('scopeCount')) return;
    var rb = $('randomMonthBtn');
    if (rb) rb.classList.toggle('hidden', !(S.randomMode && S.screen === 'deck'));
    if (!S.loaded) { $('scopeTitle').textContent = scopeTitle(); $('scopeCount').textContent = '正在读取…'; return; }
    var rep = S.round ? roundReport(S.round) : null;
    var doneN = rep ? rep.handled : 0;
    $('scopeTitle').textContent = scopeTitle();
    $('scopeCount').textContent = '· 本次已整理 ' + fmtNum(doneN) + ' 项';
    var init = 0;
    if (S.round) {
      if (S.round.random) init = S.round.monthInitialCount || 0;
      else if (S.round.key === scopeKey(S.filter)) init = S.round.initialCount || 0;
    }
    if (!init) init = S.deck.length;
    updateSlider();
    var sc = $('scopeCount');
    if (sc) sc.setAttribute('aria-label', '本次已整理 ' + fmtNum(doneN) + ' 项，还剩 ' + S.deck.length + ' 项，共 ' + init + ' 项');
    var tip = document.querySelector('.gesture-tip');
    if (tip) tip.classList.toggle('hidden', !!S.hintShown);
  }
  function updateTrashBadge() {
    var t = trashInfo();
    if ($('trashCount')) $('trashCount').textContent = t.n;
    if ($('trashBtn')) {
      $('trashBtn').classList.toggle('has', t.n > 0);
      $('trashBtn').setAttribute('aria-label', '查看待删箱，共 ' + t.n + ' 项');
    }
    var b = $('tabTrashBadge');
    if (b) { b.textContent = t.n > 99 ? '99+' : String(t.n); b.classList.toggle('hidden', t.n === 0); }
  }
  function updateUndoButton() {
    var b = $('undoBtn');
    if (!b) return;
    var dis = !canUndo();
    b.disabled = dis;
    b.classList.toggle('disabled', dis);
    if (dis) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
  }
  function updateFilterButton() {
    var b = $('filterBtn');
    if (!b) return;
    var on = !isDefaultFilter(S.filter);
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  // ---- 卡牌快翻滑块（阶段2） ----
  function sliderDeckLen() { return (S.deck && S.deck.length) ? S.deck.length : 0; }
  function sliderEffectiveIndex() {
    var n = sliderDeckLen();
    if (!n) return 0;
    var idx = (S.sliderPreview != null) ? S.sliderPreview : (S.deckPos || 0);
    return Math.max(0, Math.min(n - 1, idx));
  }
  function sliderAbortState() {
    var d = S.sliderDrag;
    S.sliderDrag = null;
    if (S.sliderRaf) { cancelAnimationFrame(S.sliderRaf); S.sliderRaf = 0; }
    S.sliderPending = null;
    if (d && d.target && d.target.releasePointerCapture) {
      try { d.target.releasePointerCapture(d.pid); } catch (e) {}
    }
  }
  function updateSlider() {
    var box = $('deckPos');
    if (!box) return;
    var track = $('deckPosTrack'), num = $('deckPosNum'), fill = $('deckPosFill'), thumb = $('deckPosThumb');
    var n = sliderDeckLen();
    if (!n || !S.loaded) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    var idx = sliderEffectiveIndex();
    var single = n <= 1;
    box.classList.toggle('disabled', single);
    if (track) {
      track.setAttribute('aria-valuemin', '1');
      track.setAttribute('aria-valuemax', String(n));
      track.setAttribute('aria-valuenow', String(idx + 1));
      track.setAttribute('aria-valuetext', '第 ' + (idx + 1) + ' 项，共 ' + n + ' 项');
      if (single) track.setAttribute('aria-disabled', 'true'); else track.removeAttribute('aria-disabled');
    }
    if (num) num.textContent = (idx + 1) + ' / ' + n;
    var p = n > 1 ? idx / (n - 1) : 0;
    if (fill) fill.style.width = (p * 100) + '%';
    if (thumb) thumb.style.left = (p * 100) + '%';
  }
  function sliderRenderStack(idx) {
    var layer = $('cardLayer');
    if (!layer) return;
    var n = sliderDeckLen();
    if (!n) return;
    idx = Math.max(0, Math.min(n - 1, idx));
    layer.innerHTML = '';
    S.stackEls = [];
    var show = S.deck.slice(idx, idx + 3);
    for (var i = show.length - 1; i >= 0; i--) layer.appendChild(buildCard(show[i], i));
    var kids = layer.children;
    for (var k = 0; k < kids.length; k++) {
      var mm = /pos(\d)/.exec(kids[k].className || '');
      if (mm) S.stackEls[+mm[1]] = kids[k];
    }
  }
  function sliderQueuePreview(idx) {
    S.sliderPending = idx;
    if (S.sliderRaf) return;
    S.sliderRaf = requestAnimationFrame(function () {
      S.sliderRaf = 0;
      var i = S.sliderPending;
      S.sliderPending = null;
      if (i == null || !S.sliderDrag) return;
      sliderRenderStack(i);
    });
  }
  function sliderIndexFromX(track, clientX) {
    var r = track.getBoundingClientRect();
    var w = Math.max(1, r.width - 16);
    var ratio = Math.max(0, Math.min(1, (clientX - r.left - 8) / w));
    var n = sliderDeckLen();
    if (n <= 1) return 0;
    return Math.round(ratio * (n - 1));
  }
  function sliderCancelDrag() {
    if (!S.sliderDrag) return;
    sliderAbortState();
    S.sliderPreview = null;
    if (S.deck && S.deck.length && S.loaded) sliderRenderStack(S.deckPos || 0);
    updateSlider();
  }
  function sliderCommit(idx) {
    var n = sliderDeckLen();
    if (!n) return;
    idx = Math.max(0, Math.min(n - 1, idx));
    sliderAbortState();
    if (S.cardAnim || S.decisionLock || S.busy) {
      S.sliderPreview = null;
      updateSlider();
      sliderRenderStack(S.deckPos || 0);
      return;
    }
    S.sliderPreview = null;
    S.deckPos = idx;
    renderDeck();
  }
  function bindSlider(track) {
    function pointDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (S.sliderDrag) { e.preventDefault(); return; }
      if (S.cardAnim || S.decisionLock || S.busy) return;
      var n = sliderDeckLen();
      if (n <= 1) return;
      e.preventDefault();
      e.stopPropagation();
      S.sliderDrag = { pid: e.pointerId, target: track, startIdx: S.deckPos || 0, targetIdx: S.deckPos || 0, startX: e.clientX };
      try { track.setPointerCapture(e.pointerId); } catch (err) {}
      var idx = sliderIndexFromX(track, e.clientX);
      S.sliderDrag.targetIdx = idx;
      S.sliderPreview = idx;
      updateSlider();
      sliderQueuePreview(idx);
    }
    function pointMove(e) {
      var d = S.sliderDrag;
      if (!d || e.pointerId !== d.pid) return;
      e.preventDefault();
      var idx = sliderIndexFromX(track, e.clientX);
      if (idx === d.targetIdx) return;
      d.targetIdx = idx;
      S.sliderPreview = idx;
      updateSlider();
      sliderQueuePreview(idx);
    }
    function pointUp(e) {
      var d = S.sliderDrag;
      if (!d || e.pointerId !== d.pid) return;
      S.sliderDrag = null;
      try { track.releasePointerCapture(e.pointerId); } catch (err) {}
      if (S.sliderRaf) { cancelAnimationFrame(S.sliderRaf); S.sliderRaf = 0; }
      S.sliderPending = null;
      if (e.type === 'pointercancel') {
        S.sliderPreview = null;
        updateSlider();
        sliderRenderStack(S.deckPos || 0);
        return;
      }
      var idx = d.targetIdx;
      if (typeof e.clientX === 'number') idx = sliderIndexFromX(track, e.clientX);
      sliderCommit(idx);
    }
    track.addEventListener('pointerdown', pointDown);
    track.addEventListener('pointermove', pointMove);
    track.addEventListener('pointerup', pointUp);
    track.addEventListener('pointercancel', pointUp);
    track.addEventListener('lostpointercapture', function (e) {
      if (S.sliderDrag && S.sliderDrag.pid === e.pointerId && e.target === track) sliderCancelDrag();
    });
    track.addEventListener('keydown', function (e) {
      var n = sliderDeckLen();
      if (n <= 1) return;
      var cur = sliderEffectiveIndex(), target = null;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') target = cur - 1;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') target = cur + 1;
      else if (e.key === 'PageUp') target = cur - Math.max(1, Math.round(n * 0.1));
      else if (e.key === 'PageDown') target = cur + Math.max(1, Math.round(n * 0.1));
      else if (e.key === 'Home') target = 0;
      else if (e.key === 'End') target = n - 1;
      if (target == null) return;
      e.preventDefault();
      target = Math.max(0, Math.min(n - 1, target));
      if (target === cur && S.sliderPreview == null) return;
      if (S.cardAnim || S.decisionLock || S.busy) return;
      S.sliderPreview = target;
      updateSlider();
      sliderCommit(target);
      haptic(4);
    });
    track.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); });
  }

  // ---- deck rendering / decisions ----
  function locCached(a) {
    if (!a) return '';
    var v = (S.locCache && S.locCache[String(a.id)]) ? S.locCache[String(a.id)] : '';
    if (!v && a.loc) v = a.loc;
    return v ? String(v).replace(/[·•]/g, ' · ') : '';
  }
  function liveInfoOf(a) {
    // Cache-only read. List/first-screen builders must not synchronously call
    // bridge.liveInfo for every photo; background scan resolves reciprocal pairs.
    if (!a || a.id == null || a.t === 'v') return null;
    if (!S.liveCache) S.liveCache = {};
    var k = String(a.id);
    if (!Object.prototype.hasOwnProperty.call(S.liveCache, k)) return null;
    return S.liveCache[k] || null;
  }
  function resolveLiveInfo(a, opts) {
    if (!a || a.id == null || a.t === 'v') return null;
    if (!S.liveCache) S.liveCache = {};
    var k = String(a.id);
    if (Object.prototype.hasOwnProperty.call(S.liveCache, k)) return S.liveCache[k] || null;
    if (!S.liveFailed) S.liveFailed = {};
    if (S.liveFailed[k] && !(opts && opts.retry)) return null;
    var info = null, answered = false, bridgeCalled = false;
    if (window.bridge && window.bridge.liveInfo) {
      bridgeCalled = true;
      try {
        var raw = window.bridge.liveInfo(a.id);
        if (raw != null && raw !== '') {
          answered = true;
          if (typeof raw === 'string') {
            try { info = JSON.parse(raw); } catch (e) { info = null; }
          } else if (typeof raw === 'object') info = raw;
        }
      } catch (e) { answered = false; info = null; }
    }
    if (bridgeCalled && S.liveScanActive && S.liveScanIds && S.liveScanIds[k] && !S.liveScanSeen[k]) {
      S.liveScanSeen[k] = 1;
      if (S.liveScanStats) S.liveScanStats.reads++;
      S.liveScanChecked = Math.min(S.liveScanTotal, S.liveScanChecked + 1);
    }
    if (!answered || !livePairedInfoValid(a, info)) {
      if (!S.liveRaw) S.liveRaw = {};
      S.liveRaw[k] = (info && info.live === true) ? info : null;
      S.liveFailed[k] = true;
      return null;
    }
    S.liveCache[k] = info;
    if (!S.liveRaw) S.liveRaw = {};
    S.liveRaw[k] = info;
    delete S.liveFailed[k];
    if (opts && opts.retry && S.liveScanSettled && info.source === 'paired') scheduleLiveScanRefresh(S.liveScanGen);
    return info;
  }
  function livePairedInfoValid(a, info) {
    if (!a || !info || info.live !== true) return false;
    if (info.source === 'embedded') return Number(info.size) > 0;
    if (info.source !== 'paired') return false;
    if (String(info.companionId) !== String(a.liveVid)) return false;
    var v = S.byId ? S.byId[a.liveVid] : null;
    return !!(v && v.t === 'v' && String(v.liveOf) === String(a.id));
  }
  function isLiveAsset(a) {
    if (!a || a.id == null || a.t === 'v') return false;
    if (S.liveCacheWaiting) return false;
    if (a.liveVid != null && S.liveHints && String(S.liveHints[String(a.id)]) === String(a.liveVid)) {
      var hv = S.byId ? S.byId[a.liveVid] : null;
      if (hv && hv.t === 'v' && String(hv.liveOf) === String(a.id)) return true;
    }
    if (resolveLiveInfo(a)) return true;
    var k = String(a.id), raw = S.liveRaw && S.liveRaw[k];
    return !!(raw && raw.live === true);
  }
  function livePlayable(a) {
    return !!resolveLiveInfo(a);
  }
  // 只有主图与附片双向索引、内嵌/配对结论都一致时，才把独立短视频视为实况附片。
  function liveCompanionOf(a) {
    if (!a || a.t !== 'i' || a.liveVid == null) return null;
    var info = liveInfoOf(a);
    if (!info || info.source !== 'paired' || String(info.companionId) !== String(a.liveVid)) return null;
    var v = S.byId ? S.byId[a.liveVid] : null;
    if (!v || v.t !== 'v' || String(v.liveOf) !== String(a.id)) return null;
    return v;
  }
  function livePairOwnerOf(a) {
    if (!a) return null;
    if (a.t === 'i') {
      if (a.liveVid == null) return null;
      var v2 = S.byId ? S.byId[a.liveVid] : null;
      if (!v2 || v2.t !== 'v' || String(v2.liveOf) !== String(a.id)) return null;
      return a;
    }
    if (a.t === 'v' && a.liveOf != null) {
      var o = S.byId ? S.byId[a.liveOf] : null;
      if (!o || o.t !== 'i' || String(o.liveVid) !== String(a.id)) return null;
      return o;
    }
    return null;
  }
  function liveInfoUncertain(a) {
    var owner = livePairOwnerOf(a);
    if (!owner) return false;
    if (!S.liveCache) S.liveCache = {};
    return !Object.prototype.hasOwnProperty.call(S.liveCache, String(owner.id));
  }
  function guardUncertainLive(a, action) {
    if (!a || (action !== 'trash' && action !== 'keep')) return true;
    var owner = livePairOwnerOf(a);
    if (owner && liveInfoUncertain(a)) {
      resolveLiveInfo(owner, { retry: true });
      if (liveInfoUncertain(a)) { toast('实况信息尚未确认，请稍后再试'); return false; }
    }
    if (a.t === 'v' && isCompanionVideo(a)) { toast('实况附片仅供预览'); return false; }
    return true;
  }
  function isCompanionVideo(a) {
    if (!a || a.t !== 'v' || a.liveOf == null) return false;
    var owner = S.byId ? S.byId[a.liveOf] : null;
    if (!owner || owner.t !== 'i' || String(owner.liveVid) !== String(a.id)) return false;
    return !!liveCompanionOf(owner);
  }
  function isFoldedForDisplay(a) {
    // 扫描未完成前保持展示稳定：未结算的附片先按普通项计数，只标记“实况核对中”，
    // 扫描完成后由 applyLiveScanRefresh 统一折叠并重算一次，避免边扫边掉数字。
    if (!S.liveScanSettled) return false;
    if (isCompanionVideo(a)) return true;
    if (!a || a.t !== 'v' || a.liveOf == null || !S.liveHints) return false;
    var owner = S.byId ? S.byId[a.liveOf] : null;
    if (!owner || owner.t !== 'i' || String(owner.liveVid) !== String(a.id)) return false;
    return String(S.liveHints[String(owner.id)]) === String(a.id);
  }
  function liveScanCandidates() {
    var out = [], seen = {};
    for (var i = 0; i < S.assets.length; i++) {
      var a = S.assets[i];
      if (!a || a.t !== 'i' || a.liveVid == null) continue;
      var v = S.byId ? S.byId[a.liveVid] : null;
      if (!v || v.t !== 'v' || String(v.liveOf) !== String(a.id)) continue;
      if (seen[a.id]) continue;
      seen[a.id] = true;
      out.push(a);
    }
    return out;
  }
  function liveRefreshBlocked() {
    if (S.cardAnim || S.decisionLock || S.deckTouching || S.sliderDrag || S.sliderPreview != null || S.busy) return true;
    if (S.memory && S.memory.drag) return true;
    if (sheetVisible('albumSheet')) return true;
    if ((S.story && S.story.open) || sheetVisible('storySheet')) return true;
    if ((S.postcard && S.postcard.open) || sheetVisible('postcardSheet')) return true;
    var pv = $('preview');
    if (pv && !pv.classList.contains('hidden')) return true;
    var fly = $('flyLayer');
    if (fly && fly.querySelector && fly.querySelector('.flying')) return true;
    return false;
  }
  function liveScanNoteText(base) {
    if (S.liveScanSettled) return '';
    if (S.liveScanDone) return '核对完成，操作结束后更新';
    if (S.liveScanSlow && S.liveScanTotal > 0) {
      return base + ' · 已核对 ' + Math.min(S.liveScanChecked, S.liveScanTotal) + '/' + S.liveScanTotal + ' 组';
    }
    return base;
  }
  function updateLiveNotes() {
    try {
      var notes = document.querySelectorAll('[data-live-note]');
      for (var i = 0; i < notes.length; i++) {
        var el = notes[i], base = el.getAttribute('data-live-note') || '';
        var txt = liveScanNoteText(base);
        if (txt) { el.textContent = txt; el.style.display = ''; }
        else { el.style.display = 'none'; }
      }
    } catch (e) {}
  }
  function applyLiveScanRefresh() {
    if (S.liveScanWaitStart) {
      if (S.liveScanStats) S.liveScanStats.waitMs += Math.max(0, Date.now() - S.liveScanWaitStart);
      S.liveScanWaitStart = 0;
    }
    if (S.deep && S.deep.ready && S.deep.status !== 'scanning') deepRebuildCats();
    S.liveScanSettled = true;
    recomputeDeck();
    if (S.screen === 'deck') renderDeck();
    else if (S.screen === 'similar') renderSimilar();
    else if (S.screen === 'memory') renderMemory();
    else if (S.screen === 'stats') renderStats();
    else if (S.screen === 'trash') renderTrash();
    else if (S.screen === 'deep' && S.deep && S.deep.status !== 'scanning') renderDeep();
  }
  function scheduleLiveScanRefresh(gen) {
    if (S.liveRefreshTimer) return;
    function tick() {
      S.liveRefreshTimer = 0;
      if (gen !== S.liveScanGen) return;
      if (liveRefreshBlocked()) {
        if (!S.liveScanWaitStart) S.liveScanWaitStart = Date.now();
        S.liveRefreshTimer = setTimeout(tick, 250);
        return;
      }
      applyLiveScanRefresh();
    }
    S.liveRefreshTimer = setTimeout(tick, 0);
  }
  function finishLiveScan(gen) {
    if (gen !== S.liveScanGen) return;
    if (S.liveSlowTimer) { clearTimeout(S.liveSlowTimer); S.liveSlowTimer = 0; }
    S.liveScanDone = true;
    S.liveScanActive = false;
    S.liveCacheWaiting = false;
    S.liveScanIds = {};
    S.liveScanChecked = S.liveScanTotal;
    updateLiveNotes();
    var tok = S.liveCacheToken;
    S.liveCacheToken = 0;
    if (tok && window.bridge && typeof window.bridge.liveCacheFinish === 'function') {
      try { window.bridge.liveCacheFinish(tok); } catch (e) {}
    }
    scheduleLiveScanRefresh(gen);
  }
  function startLiveScan() {
    var gen = S.liveScanGen;
    if (S.liveScanTimer) { clearTimeout(S.liveScanTimer); S.liveScanTimer = 0; }
    var st = null;
    try {
      if (S.prefs.liveCache && window.bridge && typeof window.bridge.liveCacheHits === 'function') {
        var hraw = window.bridge.liveCacheHits();
        st = (hraw && typeof hraw === 'object') ? hraw : JSON.parse(hraw);
        if (st && st.enabled === false) st = null;
      }
    } catch (e) { st = null; }
    if (st && st.ready === false) {
      S.liveCachePolls = (S.liveCachePolls || 0) + 1;
      if (S.liveCachePolls > 100) {
        st = null;
      } else {
      S.liveCacheWaiting = true;
      S.liveScanTimer = setTimeout(function () {
        S.liveScanTimer = 0;
        if (gen === S.liveScanGen) startLiveScan();
      }, 30);
      return;
      }
    }
    S.liveCachePolls = 0;
    S.liveCacheWaiting = false;
    S.liveHints = {};
    S.liveCacheToken = (st && st.token != null) ? st.token : 0;
    if (st && st.hits && st.hits.length) {
      var cleanHints = {};
      for (var hi = 0; hi < st.hits.length; hi++) {
        var hp = st.hits[hi];
        if (!hp || hp.length < 2) continue;
        var hpPhoto = S.byId ? S.byId[hp[0]] : null;
        var hpVideo = S.byId ? S.byId[Number(hp[1])] : null;
        if (!hpPhoto || hpPhoto.t !== 'i' || hpPhoto.liveVid == null
            || String(hpPhoto.liveVid) !== String(hp[1]) || !hpVideo || hpVideo.t !== 'v'
            || String(hpVideo.liveOf) !== String(hpPhoto.id)) continue;
        cleanHints[String(hpPhoto.id)] = Number(hp[1]);
      }
      S.liveHints = cleanHints;
    }
    var allCands = liveScanCandidates();
    var list = allCands.filter(function (a) { return S.liveHints[String(a.id)] == null; });
    S.liveScanStart = Date.now();
    S.liveScanSlow = false;
    S.liveScanTotal = allCands.length;
    var hintCount = S.liveScanTotal - list.length;
    S.liveScanChecked = hintCount;
    S.liveScanIds = {};
    S.liveScanSeen = {};
    for (var ci = 0; ci < allCands.length; ci++) S.liveScanIds[String(allCands[ci].id)] = 1;
    S.liveScanActive = true;
    S.liveScanStats = {
      hits: hintCount,
      reads: 0,
      waitMs: 0
    };
    S.liveScanWaitStart = 0;
    if (S.liveSlowTimer) clearTimeout(S.liveSlowTimer);
    S.liveSlowTimer = setTimeout(function () {
      S.liveSlowTimer = 0;
      if (gen !== S.liveScanGen || S.liveScanDone) return;
      S.liveScanSlow = true;
      updateLiveNotes();
    }, 1000);
    if (!list.length) { finishLiveScan(gen); return; }
    var idx = 0, batchSize = 2;
    function step() {
      S.liveScanTimer = 0;
      if (gen !== S.liveScanGen) return;
      var end = Math.min(list.length, idx + batchSize);
      for (; idx < end; idx++) {
        if (gen !== S.liveScanGen) return;
        var a = list[idx];
        if (!a || !S.byId[a.id]) continue;
        var k = String(a.id);
        if (!S.liveCache) S.liveCache = {};
        if (Object.prototype.hasOwnProperty.call(S.liveCache, k)) continue;
        resolveLiveInfo(a, { retry: true });
      }
      if (S.liveScanSlow) updateLiveNotes();
      if (idx < list.length) S.liveScanTimer = setTimeout(step, 0);
      else finishLiveScan(gen);
    }
    S.liveScanTimer = setTimeout(step, 0);
  }
  function cardMetaLine(a) {
    var loc = locCached(a);
    var src = sourceLabel(a);
    var parts = [src, fmtSize(a.s)];
    if (a.t === 'v' && a.du) parts.push(fmtDur(a.du));
    var right = parts.join(' · ');
    return loc ? (loc + ' ｜ ' + right) : right;
  }
  function cardDateText(a) {
    if (!a.d || a.d <= 0) return '日期未知';
    return cardDateLabel(a.d, cardCrossYear());
  }
  function buildCard(a, idx) {
    var isPrev = idx === 'prev';
    var el = document.createElement('div');
    el.className = isPrev ? 'card posprev' : 'card pos' + idx;
    if (idx === 0) el.id = 'card0';
    var badge = '';
    if (a.t === 'v') badge = '<span class="pill">视频 ' + fmtDur(a.du) + '</span>';
    else if (a.sc) badge = '<span class="pill">截图</span>';
    if (a.t !== 'v' && isLiveAsset(a)) badge += '<span class="pill pill-live">实况</span>';
    var showInfo = S.prefs.showInfo !== false;
    el.innerHTML =
      '<div class="card-media">' +
        '<div class="card-bg"></div>' +
        '<img class="card-img" draggable="false" src="' + cardThumbUrl(a) + '" alt="">' +
        '<div class="card-top">' + badge + '</div>' +
        '<div class="hint hint-trash">待删</div>' +
        '<div class="hint hint-keep">保留</div>' +
        '<div class="noimg-tip">无法预览</div>' +
      '</div>' +
      (showInfo ?
      '<button class="card-bottom" type="button">' +
        '<span class="card-info-text"><span class="card-date">' + esc(cardDateText(a)) + '</span>' +
        '<span class="card-meta">' + esc(cardMetaLine(a)) + '</span></span>' +
        icon('chevron', 'row-chevron') +
      '</button>' : '');
    var img = el.querySelector('.card-img');
    img.addEventListener('error', function () { el.classList.add('noimg'); img.style.visibility = 'hidden'; });
    var bottom = el.querySelector('.card-bottom');
    if (bottom) {
      bottom.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      bottom.addEventListener('click', function (e) {
        e.stopPropagation();
        haptic(6);
        openInfoSheet(a);
      });
      if (idx !== 0) bottom.tabIndex = -1;
    }
    if (idx === 0) bindSwipe(el, a);
    return el;
  }
  function ensureLocationPerm(cb) {
    if (!window.bridge || !window.bridge.requestLocationPermission) {
      if (cb) cb(true);
      return;
    }
    var ok = false;
    try { ok = window.bridge.hasLocationPermission ? !!window.bridge.hasLocationPermission() : true; }
    catch (e) { ok = true; }
    S.locPermOk = ok;
    if (ok) { if (cb) cb(true); return; }
    if (!S.locPermWaiting) S.locPermWaiting = [];
    if (cb) S.locPermWaiting.push(cb);
    if (S.locPermRequesting) return;
    S.locPermRequesting = true;
    try { window.bridge.requestLocationPermission(); }
    catch (e) {
      S.locPermRequesting = false;
      var q = S.locPermWaiting || []; S.locPermWaiting = [];
      for (var i = 0; i < q.length; i++) { try { q[i](false); } catch (e2) {} }
    }
  }
  window.onLocationPermission = function (ok) {
    S.locPermOk = !!ok;
    S.locPermRequesting = false;
    var q = S.locPermWaiting || []; S.locPermWaiting = [];
    for (var i = 0; i < q.length; i++) { try { q[i](!!ok); } catch (e) {} }
    if (!ok) {
      if (S.locPending) S.locPending = {};
      toast('未授权读取照片位置，无法显示地点');
      refreshLocUIAll();
      return;
    }
    S.locTried = {};
    S.locPending = {};
    var top = topDeckAsset();
    if (top) requestLocation(top);
    if (S.infoTarget) requestLocation(S.infoTarget, true);
    if (S.previewAsset) requestLocation(S.previewAsset, true);
    requestCurrentMemoryLocation(true);
    refreshLocUIAll();
  };
  function currentMemoryAsset() {
    if (S.screen !== 'memory') return null;
    var box = $('memoryContent');
    var photo = box ? box.querySelector('.mem-paper .mem-photo[data-mem-open]') : null;
    if (!photo) return null;
    var id = photo.getAttribute('data-mem-open');
    if (S.byId && S.byId[id]) return S.byId[id];
    var l = (S.memory && S.memory.list) || [];
    for (var i = 0; i < l.length; i++) if (l[i] && String(l[i].id) === String(id)) return l[i];
    return null;
  }
  function requestCurrentMemoryLocation(force) {
    if (!S.prefs || S.prefs.showInfo === false) return;
    var a = currentMemoryAsset();
    if (a) requestLocation(a, !!force);
  }
  function refreshLocUIAll() {
    var top = topDeckAsset();
    if (top) refreshLocUI(top.id);
    if (S.infoTarget) refreshLocUI(S.infoTarget.id);
    if (S.previewAsset) refreshLocUI(S.previewAsset.id);
    var mem = currentMemoryAsset();
    if (mem) refreshLocUI(mem.id);
  }
  function maybeAskLocPerm() {
    if (!S.prefs || !S.prefs.locNet || S.perm === 'none') return;
    if (!(window.bridge && window.bridge.hasLocationPermission)) return;
    var ok = false;
    try { ok = !!window.bridge.hasLocationPermission(); } catch (e) { ok = true; }
    S.locPermOk = ok;
    if (!ok) {
      ensureLocationPerm(function (granted) {
        if (!granted) return;
        S.locTried = {};
        S.locPending = {};
        var t = topDeckAsset();
        if (t) requestLocation(t);
        requestCurrentMemoryLocation(true);
        refreshLocUIAll();
      });
    }
  }
  function requestLocation(a, force) {
    if (!a || a.id == null || !S.prefs || !S.prefs.locNet) return;
    if (S.locPermOk === false) return;
    var key = String(a.id);
    if (Object.prototype.hasOwnProperty.call(S.locCache, a.id)) return;
    if (!S.locPending) S.locPending = {};
    if (!S.locTried) S.locTried = {};
    if (S.locPending[key]) return;
    if (!force && S.locTried[key]) return;
    if (!(window.bridge && window.bridge.assetLocation)) return;
    S.locPending[key] = true;
    S.locTried[key] = true;
    try {
      window.bridge.assetLocation(a.id, true);
    } catch (e) {
      delete S.locPending[key];
      delete S.locTried[key];
      return;
    }
    refreshLocUI(a.id);
  }
  window.onLocationResult = function (id, text) {
    if (id == null) return;
    if (S.locPending) delete S.locPending[String(id)];
    if (text) {
      S.locCache[id] = String(text);
      saveLocCache();
    }
    refreshLocUI(id);
  };
  function refreshLocUI(id) {
    var key = String(id);
    var top = topDeckAsset();
    if (S.screen === 'deck' && top && String(top.id) === key && $('card0')) {
      var meta = $('card0').querySelector('.card-meta');
      if (meta && S.prefs.showInfo !== false) meta.textContent = cardMetaLine(top);
    }
    if (S.infoTarget && String(S.infoTarget.id) === key && sheetVisible('infoSheet')) renderInfoSheet(S.infoTarget);
    if (S.previewAsset && String(S.previewAsset.id) === key && $('preview') && !$('preview').classList.contains('hidden')) {
      if ($('pvMeta')) $('pvMeta').textContent = summaryMeta(S.previewAsset);
    }
    if (S.screen === 'memory' && S.prefs.showInfo !== false) {
      var mBox = $('memoryContent');
      var mPhoto = mBox ? mBox.querySelector('.mem-paper .mem-photo[data-mem-open]') : null;
      var mMeta = mBox ? mBox.querySelector('.mem-paper [data-mem-meta]') : null;
      if (mPhoto && mMeta && String(mPhoto.getAttribute('data-mem-open')) === key) {
        var mAsset = (S.byId && S.byId[id]) ? S.byId[id] : (S.memory && S.memory.list ? S.memory.list.filter(function (x) { return x && String(x.id) === key; })[0] : null);
        if (mAsset) mMeta.textContent = cardMetaLine(mAsset);
      }
    }
  }
  function updateHintTip() {
    var tip = document.querySelector('.gesture-tip');
    if (tip) tip.classList.toggle('hidden', !!S.hintShown);
  }
  function markHintSuccess() {
    if (S.hintShown) return;
    S.hintCount = (S.hintCount || 0) + 1;
    try {
      if (S.hintCount >= 3) {
        S.hintShown = true;
        localStorage.setItem(LS_HINT, '1');
        localStorage.setItem(LS_HINT_N, '3');
      } else {
        localStorage.setItem(LS_HINT_N, String(S.hintCount));
      }
    } catch (e) {}
    updateHintTip();
  }
  function renderDeck() {
    var layer = $('cardLayer');
    if (!layer) return;
    if (S.sliderDrag) sliderAbortState();
    S.sliderPreview = null;
    layer.innerHTML = '';
    S.stackEls = [];
    updateSlider();
    var screenEl = $('deckScreen');
    if (screenEl) screenEl.classList.remove('done-mode');
    applySystemBars();
    var empty = $('empty');
    var bottom = $('deckBottom');
    empty.classList.add('hidden');
    empty.classList.remove('is-report');
    if (bottom) bottom.classList.add('hidden');
    updateHintTip();
    if (!S.loaded) return;
    if (!S.assets.length && S.loadError) {
      empty.classList.remove('hidden');
      $('emptyTitle').textContent = '读取相册失败';
      $('emptyText').textContent = '暂时没有拿到相册内容，请重试。';
      $('emptyActions').innerHTML = '<button class="btn primary" id="emptyRefresh">重试</button>';
      if ($('emptyRefresh')) $('emptyRefresh').onclick = function () { refreshLibrary(); };
      return;
    }
    if (!S.assets.length) {
      empty.classList.remove('hidden');
      $('emptyTitle').textContent = S.perm === 'none' ? '还没有访问相册权限' : '还没有读取到照片或视频';
      $('emptyText').textContent = S.perm === 'partial'
        ? '当前只授权了部分照片，允许访问全部后再试。'
        : '检查相册权限，或点“刷新相册”。';
      $('emptyActions').innerHTML = '<button class="btn primary" id="emptyPerm">允许访问相册</button><button class="btn" id="emptyRefresh">刷新相册</button>';
      if ($('emptyPerm')) $('emptyPerm').onclick = requestPerm;
      if ($('emptyRefresh')) $('emptyRefresh').onclick = refreshLibrary;
      return;
    }
    if (!S.deck.length) {
      renderDeckEmpty();
      return;
    }
    updateHeader();
    if (bottom) bottom.classList.remove('hidden');
    var show = S.deck.slice(S.deckPos, S.deckPos + 3);
    for (var i = show.length - 1; i >= 0; i--) layer.appendChild(buildCard(show[i], i));
    var kids = layer.children;
    for (var k = 0; k < kids.length; k++) {
      var mm = /pos(\d)/.exec(kids[k].className || '');
      if (mm) S.stackEls[+mm[1]] = kids[k];
    }
    if (show[0]) requestLocation(show[0]);
    if (show[1]) requestLocation(show[1]);
    updateSlider();
    saveBreakpoint();
  }
  function renderDeckEmpty() {
    var empty = $('empty');
    var bottom = $('deckBottom');
    var screenEl = $('deckScreen');
    if (screenEl) screenEl.classList.add('done-mode');
    applySystemBars();
    if (bottom) bottom.classList.add('hidden');
    empty.classList.remove('hidden');
    empty.classList.remove('is-report');
    var eico = empty.querySelector('.empty-icon');
    if (eico) eico.innerHTML = icon('check');
    var f = normalizeFilter(S.filter);
    var r = S.round;
    var sameRound = r && ((r.random && r.monthKey === f.month) || (!r.random && r.key === scopeKey(f)));
    var report = (sameRound && r.initialIds.length && !S.deck.length) ? roundReport(r) : null;
    var allDone = isWholeLibraryFilter(f) && !totalPending();
    var acts = '';
    if (report && report.handled > 0) {
      empty.classList.add('is-report');
      if (eico) eico.innerHTML = '<img class="done-postcard postcard-day" src="postcard_day.svg" alt=""><img class="done-postcard postcard-night" src="postcard_night.svg" alt=""><span class="done-check">' + icon('check') + '</span>';
      $('emptyTitle').textContent = allDone ? '全部整理完了' : (r.random ? '本次随机整理完成' : (f.month ? '本月整理完成' : '这一组整理完成'));
      var html = '<div class="done-sub">本次共整理 <b>' + fmtNum(report.handled) + '</b> 项</div>';
      html += '<div class="done-breakdown">' +
        '<span class="done-item keep"><b>' + fmtNum(report.keep) + '</b><i></i><em>保留</em></span>' +
        '<span class="done-item filed"><b>' + fmtNum(report.filed) + '</b><i></i><em>归档</em></span>' +
        '<span class="done-item trash"><b>' + fmtNum(report.trash) + '</b><i></i><em>待删</em></span>' +
        '</div>';
      if (report.gone > 0) html += '<div class="done-gone">已移入系统回收站 <b>' + fmtNum(report.gone) + '</b> 项</div>';
      if (report.trash > 0) html += '<div class="done-cap"><span>待删项目合计</span><b>' + fmtSize(report.size) + '</b></div>' +
        '<div class="done-note">照片和视频仍在待删箱，可逐项检查。</div>';
      $('emptyText').innerHTML = html;
      if (report.trash > 0) acts += '<button class="btn primary" id="emptyTrashOpen">查看待删箱</button>';
      var left = totalPending();
      acts += '<button class="btn' + (report.trash > 0 ? '' : ' primary') + '" id="emptyContinue">' + (left ? '返回首页选下一组' : '返回首页') + '</button>';
      if (canUndo()) acts += '<button class="btn text" id="emptyUndo">撤销上一步</button>';
      $('emptyActions').innerHTML = acts;
      if ($('emptyTrashOpen')) $('emptyTrashOpen').onclick = openTrash;
      if ($('emptyContinue')) $('emptyContinue').onclick = function () { S.randomMode = false; S.navStack = []; showScreen('home'); };
      if ($('emptyUndo')) $('emptyUndo').onclick = undoLast;
      S.bp = null; persistBp();
      return;
    }
    if (isWholeLibraryFilter(f) && !totalPending()) {
      $('emptyTitle').textContent = '全部整理完了';
      var st = stats();
      $('emptyText').textContent = '保留 ' + st.keep + ' 项 · 归档 ' + st.filed + ' 项 · 待删 ' + st.trash + ' 项 · 已移入系统回收站 ' + st.gone + ' 项';
      if (st.trash > 0) acts += '<button class="btn primary" id="emptyTrashOpen">查看待删箱（' + st.trash + '）</button>';
      acts += '<button class="btn" id="emptyContinue">返回首页</button>';
    } else {
      $('emptyTitle').textContent = '该范围暂无待整理内容';
      $('emptyText').textContent = '换一个时间段或筛选条件再看看。';
      acts += '<button class="btn primary" id="emptyFilter">修改筛选</button><button class="btn" id="emptyContinue">返回首页</button>';
    }
    $('emptyActions').innerHTML = acts;
    if ($('emptyTrashOpen')) $('emptyTrashOpen').onclick = openTrash;
    if ($('emptyContinue')) $('emptyContinue').onclick = function () { S.randomMode = false; S.navStack = []; showScreen('home'); };
    if ($('emptyFilter')) $('emptyFilter').onclick = openFilterSheet;
  }
  function validAccessible(a) {
    if (!a || a.id == null) return null;
    var cur = S.byId[a.id];
    if (!cur || S.state.gone[a.id]) return null;
    return cur;
  }
  function applyDecision(a, action) {
    if (action !== 'trash' && action !== 'keep') return false;
    var cur = validAccessible(a);
    if (!cur) return false;
    if (!guardUncertainLive(cur, action)) return false;
    var id = cur.id;
    var prev = { keep: S.state.keep[id], trash: S.state.trash[id], filed: S.state.filed[id], gone: S.state.gone[id] };
    if (action === 'trash') { delete S.state.keep[id]; S.state.trash[id] = Date.now(); }
    else { delete S.state.trash[id]; S.state.keep[id] = true; }
    if (!saveState()) {
      if (prev.keep !== undefined) S.state.keep[id] = prev.keep; else delete S.state.keep[id];
      if (prev.trash !== undefined) S.state.trash[id] = prev.trash; else delete S.state.trash[id];
      return false;
    }
    S.history.push({ id: id, action: action, scope: normalizeFilter(S.filter), random: !!S.randomMode, ts: Date.now() });
    invalidateTrashConfirm();
    markHintSuccess();
    return true;
  }
  function finalizeSwipe(action, el, a, x, y, vx, vy) {
    if (S.sliderDrag || S.sliderPreview != null) return false;
    if (S.decisionLock || S.cardAnim || S.busy) return false;
    if (topDeckAsset() !== a) return false;
    var cur = validAccessible(a);
    if (!cur) return false;
    if (!guardUncertainLive(cur, action)) return false;
    S.decisionLock = true;
    setTimeout(function () { S.decisionLock = false; }, 320);
    if (!applyDecision(cur, action)) {
      S.decisionLock = false;
      toast('保存失败，请重试');
      return false;
    }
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
    recomputeDeck();
    advanceRandomIfNeeded();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'settings') renderSettings();
    if (S.screen === 'stats') renderStats();
    if (fly) flyOut(el, x, y, vx, vy, dir);
    return true;
  }
  function undoLast() {
    if (S.busy || S.cardAnim) return;
    if (!S.history.length) { toast('没有可撤销的操作'); return; }
    var lastTop = S.history[S.history.length - 1];
    if (lastTop.action === 'filed') { toast('归档操作不可撤销'); return; }
    while (S.history.length) {
      var h = S.history[S.history.length - 1];
      if (h.action === 'filed') { toast('归档操作不可撤销'); return; }
      var valid = (h.action === 'keep' && S.state.keep[h.id]) || (h.action === 'trash' && S.state.trash[h.id]);
      if (!valid) { S.history.pop(); continue; }
      var prev = h.action === 'keep' ? S.state.keep[h.id] : S.state.trash[h.id];
      if (h.action === 'keep') delete S.state.keep[h.id]; else delete S.state.trash[h.id];
      if (!saveState()) {
        if (h.action === 'keep') S.state.keep[h.id] = prev; else S.state.trash[h.id] = prev;
        toast('保存失败，请重试');
        return;
      }
      S.history.pop();
      invalidateTrashConfirm();
      var f = h.scope ? normalizeFilter(h.scope) : normalizeFilter(S.filter);
      S.filter = f;
      S.randomMode = !!h.random;
      if (h.random && S.round) {
        S.round.monthKey = f.month || '';
        var mids = [];
        for (var i = 0; i < S.round.initialIds.length; i++) {
          var id0 = S.round.initialIds[i];
          var a0 = S.byId[id0];
          if (a0 && monthKey(a0.d) === f.month) mids.push(id0);
        }
        S.round.monthInitialIds = mids;
        S.round.monthInitialCount = mids.length;
      }
      S.deckReset = true;
      recomputeDeck();
      var idx = -1;
      for (var j = 0; j < S.deck.length; j++) if (S.deck[j].id === h.id) { idx = j; break; }
      if (idx >= 0) S.deckPos = idx;
      renderDeck();
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'settings') renderSettings();
      if (S.screen === 'stats') renderStats();
      toast('已撤销，回到待整理');
      return;
    }
    toast('没有可撤销的操作');
  }
  function finalizeMemorySwipe(el, a, action, x, y, vx, vy) {
    if (S.busy) return false;
    if (S.screen !== 'memory') return false;
    var cur = validAccessible(a);
    if (!cur) { toast('内容已不可访问'); S.memory.list = []; renderMemory(); return false; }
    if (!guardUncertainLive(cur, action)) return false;
    if (!applyDecision(cur, action)) { toast('保存失败，请重试'); return false; }
    haptic(action === 'trash' ? 14 : 10);
    S.memSuppressClick = performance.now() + 600;
    flyMemoryOut(el, action, vx, vy);
    recomputeDeck();
    memoryAfterDecision(cur);
    return true;
  }

  // ---- preview ----
  function previewListFor(a) {
    var list;
    if (S.previewOverride && S.previewOverride.length) {
      list = S.previewOverride.slice();
    } else if (S.screen === 'memory') {
      list = (S.memory.list || []).slice();
    } else if (S.screen === 'trash') {
      list = trashInfo().items.slice();
    } else if (S.screen === 'similar') {
      list = (S.deck || []).slice();
    } else {
      list = (S.deck || []).slice();
    }
    list = list.filter(function (x) { return !!S.byId[x.id] && !S.state.gone[x.id]; });
    if (!list.length) list = [a];
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === a.id) { idx = i; break; }
    if (idx < 0) { list = [a]; idx = 0; }
    return { list: list, idx: idx };
  }
  function closePreview() {
    stopPreviewSpring();
    stopLiveVideo();
    var pv = $('preview');
    if (!pv) return;
    var deckSynced = syncDeckPosToPreview();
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
    if ($('pvLive')) $('pvLive').classList.add('hidden');
    S.previewAsset = null;
    S.previewList = [];
    S.previewIndex = 0;
    S.previewOverride = null;
    S.previewSource = '';
    if ($('pvCount')) $('pvCount').textContent = '';
    syncBack();
    applySystemBars();
    if (S.screen === 'deep' && typeof deepRebuildCats === 'function') {
      deepRebuildCats();
      if (S.screen === 'deep') renderDeep();
    }
    if (S.screen === 'deck' || deckSynced) renderDeck();
    if (S.screen === 'similar' && typeof renderSimilar === 'function') renderSimilar();
    if (S.liveScanDone && !S.liveScanSettled) scheduleLiveScanRefresh(S.liveScanGen);
  }
  // 预览里左右切换或处理后，把整理卡牌的当前位置同步到正在看的这一项
  function syncDeckPosToPreview() {
    var a = S.previewAsset;
    if (!a || !S.deck || !S.deck.length) return false;
    if (S.screen !== 'deck' && S.screen !== 'similar') return false;
    for (var i = 0; i < S.deck.length; i++) {
      if (String(S.deck[i].id) === String(a.id)) { S.deckPos = i; return true; }
    }
    return false;
  }
  function openPreview(a, source) {
    var cur = validAccessible(a);
    if (!cur) { toast('这项内容已不可访问'); return; }
    a = cur;
    S.previewAsset = a;
    S.previewSource = source || '';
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
    applySystemBars();
  }
  function summaryMeta(a) {
    var loc = locCached(a);
    var parts = [sourceLabel(a), fmtSize(a.s)];
    if (a.t === 'v' && a.du) parts.push(fmtDur(a.du));
    var right = parts.join(' · ');
    return loc ? (loc + ' ｜ ' + right) : right;
  }
  function stopLiveVideo() {
    var v = $('pvVideo');
    if (!v) return;
    try { v.pause(); } catch (e) {}
    v.removeAttribute('src');
    v.removeAttribute('data-live-id');
    try { v.load(); } catch (e) {}
    v.classList.add('hidden');
  }
  function livePlaybackFailed(showMsg) {
    var v = $('pvVideo');
    if (v) { try { v.pause(); } catch (e) {} v.classList.add('hidden'); }
    var a = S.previewAsset;
    var dbg = '';
    var errCode = '';
    try { if (v && v.error) errCode = ' e' + v.error.code; } catch (e) {}
    try { if (a && window.bridge && window.bridge.liveDebug) dbg = String(window.bridge.liveDebug(a.id) || ''); } catch (e) {}
    if (a && $('pvTip')) $('pvTip').textContent = '实况失败' + errCode + '：' + dbg;
    if (showMsg === false) return;
    if (a && S.liveErrFor !== String(a.id)) {
      S.liveErrFor = String(a.id);
      toast('无法播放实况动态，已显示静态图' + errCode + (dbg ? '（' + dbg + '）' : ''));
    }
  }
  function playLiveOnce(fromUser) {
    var v = $('pvVideo');
    var a = S.previewAsset;
    if (!v || !a || !livePlayable(a)) return;
    var idStr = String(a.id);
    if (v.getAttribute('data-live-id') !== idStr) {
      try { v.pause(); } catch (e) {}
      v.setAttribute('data-live-id', idStr);
      var src = '';
      try { if (window.bridge && window.bridge.liveFileUrl) src = String(window.bridge.liveFileUrl(a.id) || ''); } catch (e) {}
      v.src = src || ('https://thumb.local/live/' + a.id);
    } else {
      try { v.currentTime = 0; } catch (e) {}
    }
    v.muted = !fromUser;
    v.loop = false;
    v.classList.remove('hidden');
    var p = null;
    try { p = v.play(); } catch (e) { livePlaybackFailed(fromUser); return; }
    if (p && p.catch) p.catch(function () {
      if (S.previewAsset && String(S.previewAsset.id) === idStr) livePlaybackFailed(fromUser);
    });
  }
  function fillPreview(a, i, n) {
    stopLiveVideo();
    $('pvImg').src = previewThumbUrl(a);
    S.previewList = S.previewList || [a];
    $('pvName').textContent = previewDateLabel(a);
    $('pvMeta').textContent = summaryMeta(a);
    if ($('pvCount')) $('pvCount').textContent = n > 1 ? ((i + 1) + ' / ' + n) : '';
    var isV = a.t === 'v';
    var live = !isV && livePlayable(a);
    S.liveErrFor = null;
    if ($('pvPlay')) $('pvPlay').classList.toggle('hidden', !isV);
    if ($('pvLive')) $('pvLive').classList.toggle('hidden', !live);
    if ($('pvTip')) {
      var tip = n > 1 ? '左右滑动切换' : '';
      if (isV) tip = n > 1 ? '左右滑动切换 · 点中间播放' : '点中间播放视频';
      else if (live) tip = n > 1 ? '左右滑动切换 · 点「实况」播放动态' : '点「实况」播放动态';
      $('pvTip').textContent = tip;
      $('pvTip').classList.toggle('hidden', !tip);
    }
    var btns;
    if (isCompanionVideo(a)) {
      // 附片预览只读。主图操作不会自动追加附片。
      btns = '<button class="btn" data-pv="open" aria-label="用系统应用打开">' + icon('open') + '<span>打开</span></button>';
    } else if (S.state.trash[a.id]) {
      btns = '<button class="btn" data-pv="restore">' + icon('restore') + '<span>恢复</span></button>' +
        '<button class="btn" data-pv="open" aria-label="用系统应用打开">' + icon('open') + '<span>打开</span></button>';
    } else {
      btns = '<button class="btn keep" data-pv="keep">' + icon('heart') + '<span>保留</span></button>' +
        '<button class="btn danger" data-pv="trash">' + icon('trash') + '<span>待删</span></button>' +
        '<button class="btn" data-pv="album">' + icon('folder') + '<span>归档</span></button>' +
        (storyEligible(a) ? '<button class="btn" data-pv="story">' + icon('book') + '<span>故事</span></button>' : '') +
        '<button class="btn" data-pv="open" aria-label="用系统应用打开">' + icon('open') + '<span>打开</span></button>';
    }
    $('pvActions').innerHTML = btns;
    var prev = $('pvPrev'), next = $('pvNext');
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= n - 1;
    requestLocation(a, true);
    if (live) {
      var lid = String(a.id);
      setTimeout(function () {
        if (!S.previewAsset || String(S.previewAsset.id) !== lid) return;
        var pvEl = $('preview');
        if (!pvEl || pvEl.classList.contains('hidden')) return;
        var vv = $('pvVideo');
        if (vv && vv.getAttribute('data-live-id') === lid) return;
        playLiveOnce(false);
      }, 90);
    }
  }
  function onPreviewAction(e) {
    var b = e.target.closest('[data-pv]');
    if (!b) return;
    var act = b.getAttribute('data-pv');
    var a = S.previewAsset;
    if (!a) return;
    var cur = validAccessible(a);
    if (!cur) { toast('这项内容已不可访问'); closePreview(); return; }
    a = cur;
    if (isCompanionVideo(a) && act !== 'open') {
      toast('实况附片仅供预览');
      return;
    }
    if (act === 'story') {
      if (!storyEligible(a)) { toast('仅普通照片可以写故事'); return; }
      openStoryEditor(a);
      return;
    }
    if (act === 'open') {
      try { window.bridge.openAsset(a.id); } catch (err) { toast('无法打开'); }
      return;
    }
    if (act === 'album') {
      if (S.state.trash[a.id]) { toast('先恢复到待整理再归档'); return; }
      var why = albumTargetBlockReason(a);
      if (why) { toast(why); return; }
      closePreview();
      openAlbumSheet(a);
      return;
    }
    if (act === 'restore') { restoreTrash(a.id); closePreview(); return; }
    if (act === 'keep' || act === 'trash') {
      previewDecide(a, act);
      return;
    }
  }

  // ---- home / albums / filter / month / random ----
  function canContinue() {
    if (!S.bp || !S.bp.filter) return false;
    return scopedPendingCount(S.bp.filter) > 0;
  }
  function findBreakIndex() {
    if (!S.bp || !S.bp.filter || S.randomMode) return -1;
    if (scopeKey(S.bp.filter) !== scopeKey(S.filter)) return -1;
    var deck = S.deck || [];
    if (!deck.length) return -1;
    for (var i = 0; i < deck.length; i++) if (deck[i].id === S.bp.id) return i;
    var ts = S.bp.ts || 0;
    if (ts > 0) {
      if (S.prefs.order === 'oldest') {
        for (var j = 0; j < deck.length; j++) if ((deck[j].d || 0) > ts) return j;
      } else {
        for (var k = 0; k < deck.length; k++) if ((deck[k].d || 0) < ts && (deck[k].d || 0) > 0) return k;
      }
    }
    return 0;
  }
  function pickRandomOldAsset() {
    var pool = (S.pending || []).filter(function (a) { return a.d && a.d > 0; });
    var now = Date.now();
    var old = pool.filter(function (a) { return (now - a.d) > 365 * 864e5; });
    pool = old.length ? old : pool;
    if (!pool.length) return null;
    if (pool.length > 1 && S.memory.lastId) {
      var f = pool.filter(function (a) { return a.id !== S.memory.lastId; });
      if (f.length) pool = f;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function monthCounts() {
    var map = {};
    var lib = libAssets();
    for (var i = 0; i < lib.length; i++) {
      var a = lib[i];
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
  function randomCandidates() {
    var pm = pendingMonths();
    var out = [];
    for (var k in pm) if (k !== 'unknown' && pm[k] > 0) out.push(k);
    out.sort();
    return out;
  }
  function pickRandomMonth() {
    var cands = randomCandidates();
    if (!cands.length) return null;
    var cur = S.filter && S.filter.month;
    if (cands.length > 1 && cur) cands = cands.filter(function (k) { return k !== cur; });
    if (!cands.length) return null;
    return cands[Math.floor(Math.random() * cands.length)];
  }
  function startRoundRandom(m) {
    S.round = {
      key: 'random', random: true, initialIds: [], initialCount: 0, _set: {},
      monthKey: '', monthInitialIds: [], monthInitialCount: 0
    };
    addRoundMonth(m);
  }
  function randomStartMonth() {
    if (!S.loaded) { toast('相册还在读取'); return false; }
    var cands = randomCandidates();
    if (!cands.length) { toast('暂无待整理月份'); return false; }
    var inDeck = S.randomMode && S.screen === 'deck' && S.round && S.round.random;
    if (inDeck) {
      var cur = S.filter.month;
      if (cands.length === 1 && cur && cands[0] === cur) { toast('只剩这个月了'); return 'same'; }
      var pool = cands.filter(function (k) { return k !== cur; });
      if (!pool.length) pool = cands;
      var m = pool[Math.floor(Math.random() * pool.length)];
      S.filter = { type: 'all', month: m, year: null, album: null };
      S.deckReset = true;
      S.randomMode = true;
      recomputeDeck();
      addRoundMonth(m);
      renderDeck();
      updateHeader();
      toast('随机到 ' + monthLabel(m));
      return true;
    }
    S.randomMode = true;
    S.history = [];
    var pick = cands[Math.floor(Math.random() * cands.length)];
    S.filter = { type: 'all', month: pick, year: null, album: null };
    S.deckReset = true;
    recomputeDeck();
    startRoundRandom(pick);
    renderDeck();
    showScreen('deck');
    toast('随机到 ' + monthLabel(pick));
    return true;
  }
  function advanceRandomIfNeeded() {
    var r = S.round;
    if (!r || !r.random) return false;
    if (!S.filter.month) return false;
    var pm = pendingMonths();
    if (pm[S.filter.month]) return false;
    var next = pickRandomMonth();
    if (next) {
      S.filter = { type: 'all', month: next, year: null, album: null };
      S.deckReset = true;
      S.randomMode = true;
      recomputeDeck();
      addRoundMonth(next);
      updateHeader();
      toast('下一组 · ' + monthLabel(next));
      return true;
    }
    S.randomMode = false;
    updateHeader();
    return true;
  }
  function openHomeFilter(f) {
    var nf = normalizeFilter(f);
    S.randomMode = false;
    S.filter = nf;
    S.deckReset = true;
    S.history = [];
    S.previewOverride = null;
    recomputeDeck();
    startRound();
    renderDeck();
    showScreen('deck');
  }
  function startNormal(opts) {
    opts = opts || {};
    if (!opts.forceOrder && canContinue()) {
      S.filter = normalizeFilter(S.bp.filter);
    } else {
      if (opts.forceOrder && opts.order) { S.prefs.order = opts.order === 'oldest' ? 'oldest' : 'newest'; savePrefs(); }
      S.filter = { type: 'all', month: null, year: null, album: null };
      S.bp = null; persistBp();
    }
    S.randomMode = false;
    S.history = [];
    S.deckReset = true;
    recomputeDeck();
    startRound();
    renderDeck();
    showScreen('deck');
  }
  function resumeNormal() {
    if (canContinue()) {
      S.randomMode = false;
      S.history = [];
      S.filter = normalizeFilter(S.bp.filter);
      S.deckReset = true;
      recomputeDeck();
      startRound();
      renderDeck();
      showScreen('deck');
    } else {
      startNormal({ forceOrder: false });
    }
  }
  function renderHome() {
    var box = $('homeBody');
    if (!box) return;
    updateTabbar();
    var sc = S.homeScroll || 0;
    if (!S.loaded) {
      if (S.loadError) {
        box.innerHTML = '<div class="done-card"><div class="done-ico">' + icon('photos') + '</div><h3>读取相册失败</h3><p>暂时没有拿到相册内容，请重试。</p><div class="done-actions"><button class="btn primary" id="homeRefresh">重试</button></div></div>';
        return;
      }
      box.innerHTML = '<div class="home-loading"><div class="spinner"></div><span>正在读取相册…</span></div>';
      return;
    }
    var pending = S.pending || [];
    var st = stats();
    var totalAll = st.total;
    var processed = st.keep + st.filed + st.trash;
    var pct = totalAll ? Math.round(processed * 100 / totalAll) : 0;
    if (pending.length > 0 && pct >= 100) pct = 99;
    var nPhoto = 0, nVideo = 0, nShot = 0, nLarge = 0;
    for (var i = 0; i < pending.length; i++) {
      var pa = pending[i];
      if (pa.t === 'i') nPhoto++;
      if (pa.t === 'v') nVideo++;
      if (pa.t === 'i' && pa.sc) nShot++;
      if ((pa.s || 0) >= LARGE) nLarge++;
    }
    var deepBytes = (S.deep && S.deep.estimateBytes) || 0;
    var allToday = todayMemories();
    var todayList = allToday.filter(function (x) { return !isProcessed(x); });
    var todayHasVideo = todayList.some(function (x) { return x.t === 'v'; });
    var todayLabel = todayList.length ? (fmtNum(todayList.length) + (todayHasVideo ? ' 项旧照片' : ' 张旧照片')) : (allToday.length ? '已整理完' : '暂无往年照片');
    var html = '';
    if (S.loadError && S.stale) {
      html += '<div class="home-banner"><span>上次刷新失败，当前显示的是上次读取的结果</span><button type="button" data-home-refresh-fail="1">重试</button></div>';
    }
    if (S.perm === 'partial') {
      html += '<div class="perm-banner" id="homePermBanner"><span>当前只显示已授权内容，允许访问全部后整理更完整</span><button type="button" data-allow-all="1">允许全部</button></div>';
    }
    if (!totalAll) {
      if (S.loadError) {
        html += '<div class="done-card"><div class="done-ico">' + icon('photos') + '</div><h3>读取相册失败</h3><p>暂时没有拿到相册内容，请重试。</p><div class="done-actions"><button class="btn primary" id="homeRefresh">重试</button></div></div>';
      } else if (S.perm === 'none') {
        html += '<div class="done-card"><div class="done-ico">' + icon('photos') + '</div><h3>还没有访问相册权限</h3><p>允许访问相册后，才能开始整理照片和视频。</p><div class="done-actions"><button class="btn primary" id="homePerm">允许访问相册</button></div></div>';
      } else {
        html += '<div class="done-card"><div class="done-ico">' + icon('photos') + '</div><h3>还没有读取到照片</h3><p>' + (S.perm === 'partial' ? '当前只授权了部分照片，允许访问全部后再试。' : '检查相册权限，或重新读取系统相册。') + '</p><div class="done-actions"><button class="btn primary" id="homePerm">允许访问相册</button><button class="btn" id="homeRefresh">重新读取</button></div></div>';
      }
    } else {
      html += '<div class="hero-card">' +
        '<div class="hero-art" aria-hidden="true">' +
          '<img class="hero-postcard postcard-day" src="postcard_day.svg" alt="">' +
          '<img class="hero-postcard postcard-night" src="postcard_night.svg" alt="">' +
        '</div>' +
        '<div class="hero-stats" role="button" tabindex="0" data-open-stats="home" aria-label="待整理 ' + fmtNum(pending.length) + ' 项，查看整理统计">' +
          '<div class="hero-top"><span class="hero-label">待整理</span>' +
            (S.perm === 'partial' ? '<small class="hero-note">仅统计已授权内容</small>' : '') +
            (liveScanNoteText('实况核对中') ? '<small class="hero-note" data-live-note="实况核对中">' + liveScanNoteText('实况核对中') + '</small>' : '') +
            '<div class="hero-number"><b class="hero-count">' + fmtNum(pending.length) + '</b><span class="hero-unit">项</span></div></div>' +
          '<div class="hero-bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="hero-foot"><span>已处理 ' + fmtNum(processed) + '</span><span>' + pct + '%</span></div>' +
        '</div>' +
        '<div class="hero-actions">' +
          '<button class="btn primary hero-start" type="button" data-home-start="1" aria-label="' + (canContinue() ? '继续整理' : '开始整理') + '，长按选择整理顺序"><span data-start-label="1">' + (canContinue() ? '继续整理' : '开始整理') + '</span>' + icon('forward', 'start-arrow') + '</button>' +
          '<button class="btn hero-random" type="button" data-home-random="1" aria-label="随机整理">' + icon('shuffle', 'random-ico') + '<span>随机整理</span></button>' +
        '</div>' +
        '</div>';
      html += '<div class="section-head"><h2>分类整理</h2></div>' +
        '<div class="cat-grid">' +
        '<button class="cat-item" type="button" data-open-filter="photo">' + icon('photos') + '<b>仅照片</b><small>' + fmtNum(nPhoto) + '</small></button>' +
        '<button class="cat-item" type="button" data-open-filter="screenshot">' + icon('screenshot') + '<b>截图</b><small>' + fmtNum(nShot) + '</small></button>' +
        '<button class="cat-item" type="button" data-open-filter="video">' + icon('video') + '<b>视频</b><small>' + fmtNum(nVideo) + '</small></button>' +
        '<button class="cat-item" type="button" data-open-filter="large">' + icon('large') + '<b>大文件</b><small>' + fmtNum(nLarge) + '</small></button>' +
        '</div>' +
        '<button class="similar-entry" type="button" data-open-deep="1" aria-label="深度清理">' + icon('broom') + '<span>深度清理</span><em>' + (deepBytes > 0 ? ('预计可释放 ' + fmtSize(deepBytes)) : '开始扫描') + '</em>' + icon('chevron', 'row-chevron') + '</button>';
      html += '<div class="section-head memory-head"><h2>旧时光</h2></div><div class="memory-grid">' +
        '<button class="memory-card" type="button" data-memory="random">' +
          '<span class="mem-text"><b>回忆盲盒</b><small>随机翻一张</small></span>' + icon('chevron', 'mem-arrow') +
        '</button>' +
        '<button class="memory-card" type="button" data-memory="today">' +
          '<span class="mem-text"><b>那年今日</b><small>' + todayLabel + '</small></span>' + icon('chevron', 'mem-arrow') +
        '</button>' +
        '</div>' +
        '<button class="color-link" type="button" data-open-color="1">' +
          '<span class="color-link-dot" aria-hidden="true"></span>' +
          '<span class="color-link-main">色彩墙</span>' +
          '<span class="color-link-sub">按颜色浏览</span>' +
          icon('chevron', 'mem-arrow') +
        '</button>';
      var years = {};
      var unknownN = 0;
      for (i = 0; i < pending.length; i++) {
        var aa = pending[i];
        var mk = monthKey(aa.d);
        if (mk === 'unknown') { unknownN++; continue; }
        var yk = mk.slice(0, 4);
        if (!years[yk]) years[yk] = { total: 0, months: {} };
        years[yk].total++;
        if (!years[yk].months[mk]) years[yk].months[mk] = { count: 0 };
        years[yk].months[mk].count++;
      }
      var ykeys = Object.keys(years).sort().reverse();
      if (ykeys.length || unknownN) {
        var openY = S.homeOpenYear;
        if (openY && ykeys.indexOf(openY) < 0) { openY = null; S.homeOpenYear = null; }
        html += '<div class="section-head time-head"><h2>按时间整理</h2></div><div class="time-card">';
        if (unknownN) {
          html += '<button class="unknown-row" type="button" data-open-month="unknown"><span class="unknown-ico">' + icon('clock') + '</span><span class="unknown-main"><b>日期未知</b><small>没有可靠的拍摄时间</small></span><em>' + fmtNum(unknownN) + ' 项</em>' + icon('chevron', 'row-chevron') + '</button>';
        }
        for (i = 0; i < ykeys.length; i++) {
          var yk2 = ykeys[i];
          var yr = years[yk2];
          var isOpen = openY === yk2;
          html += '<div class="year-block' + (isOpen ? ' open' : '') + '">' +
            '<button class="year-row" type="button" data-toggle-year="' + esc(yk2) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="year-panel-' + esc(yk2) + '">' +
              '<span class="year-name">' + esc(yk2) + '<em>年</em></span>' +
              '<span class="year-right"><span class="year-meta">' + fmtNum(yr.total) + ' 项</span>' + icon('chevron', 'year-chevron') + '</span>' +
            '</button>';
          if (isOpen) {
            html += '<div class="year-panel" id="year-panel-' + esc(yk2) + '"><div class="month-grid">';
            var mkeys = Object.keys(yr.months).sort().reverse();
            for (var j = 0; j < mkeys.length; j++) {
              var mkey = mkeys[j];
              var mm = parseInt(mkey.slice(5, 7), 10);
              html += '<button class="month-card" type="button" data-open-month="' + esc(mkey) + '">' +
                '<span class="month-name">' + mm + '月</span>' +
                '<span class="month-count">' + fmtNum(yr.months[mkey].count) + ' 项</span>' +
                icon('chevron', 'month-arrow') +
                '</button>';
            }
            html += '</div><button class="year-all" type="button" data-open-year="' + esc(yk2) + '"><span>整理全年</span>' + icon('forward') + '</button></div>';
          }
          html += '</div>';
        }
        html += '</div>';
      } else {
        html += '<div class="done-card"><div class="done-ico">' + icon('check') + '</div>' +
          '<h3>全部整理完了</h3><p>没有待整理的照片和视频了。已保留 ' + fmtNum(st.keep) + ' 项，已归档 ' + fmtNum(st.filed) + ' 项。</p>' +
          '<div class="done-actions">' + (st.trash ? '<button class="btn" id="homeTrash">查看待删箱（' + st.trash + '）</button>' : '') + '</div></div>';
      }
    }
    box.innerHTML = html;
    var statsEl = box.querySelector('[data-open-stats]');
    if (statsEl) statsEl.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openStatsPage('home'); } });
    if (sc) {
      box.scrollTop = sc;
      requestAnimationFrame(function () { if (box.scrollTop !== sc) box.scrollTop = sc; });
    }
    if (S.animateYearYear) {
      var ay = S.animateYearYear;
      S.animateYearYear = null;
      animateYearPanel(ay);
    }
  }
  function renderAlbumsPage() {
    var box = $('albumsBody');
    if (!box) return;
    updateTabbar();
    var sc = S.albumsScroll || 0;
    if (!S.loaded) {
      box.innerHTML = S.loadError
        ? '<div class="done-card"><div class="done-ico">' + icon('folder') + '</div><h3>读取相册失败</h3><p>暂时没有拿到相册内容，请重试。</p><div class="done-actions"><button class="btn primary" id="albumsRefresh">重试</button></div></div>'
        : '<div class="home-loading"><div class="spinner"></div><span>正在读取相册…</span></div>';
      if ($('albumsRefresh')) $('albumsRefresh').onclick = function () { refreshLibrary(); };
      return;
    }
    var reg = albumRegistry();
    var arr = reg.list;
    var html = '<div class="memory-grid one">' +
        '<button class="memory-card" type="button" data-open-color="1">' +
          '<span class="mem-text"><b>色彩墙</b><small>按颜色浏览照片</small></span>' + icon('chevron', 'mem-arrow') +
        '</button>' +
      '</div>';
    if (!arr.length) {
      html += '<div class="done-card"><div class="done-ico">' + icon('folder') + '</div><h3>还没有相簿</h3><p>整理照片时点“归档”，相簿会出现在这里。</p></div>';
    } else {
      html += '<div class="section-head"><h2>全部相簿</h2><span class="section-sub">共 ' + fmtNum(arr.length) + ' 个</span></div><div class="card-list">';
      for (var j = 0; j < arr.length; j++) {
        var al = arr[j];
        var sub = al.pending > 0 ? ('待整理 ' + fmtNum(al.pending) + ' 项 · 共 ' + fmtNum(al.total) + ' 项') : ('已整理完 · 共 ' + fmtNum(al.total) + ' 项');
        html += '<button class="list-row' + (al.pending > 0 ? '' : ' done') + '" type="button" data-open-album="' + esc(al.key) + '">' +
          '<span class="row-ico">' + icon('album') + '</span>' +
          '<span class="row-main"><b>' + esc(al.label) + '</b><small>' + sub + '</small></span>' +
          '<span class="row-count">' + (al.pending > 0 ? fmtNum(al.pending) : '已整理完') + '</span>' + icon('chevron', 'row-chevron') +
          '</button>';
      }
      html += '</div>';
    }
    box.innerHTML = html;
    if (sc) {
      box.scrollTop = sc;
      requestAnimationFrame(function () { if (box.scrollTop !== sc) box.scrollTop = sc; });
    }
  }
  function onHomeClick(e) {
    if (e.target.closest('[data-open-stats]')) { openStatsPage('home'); return; }
    var ty = e.target.closest('[data-toggle-year]');
    if (ty) {
      var yv = ty.getAttribute('data-toggle-year');
      S.homeOpenYear = (S.homeOpenYear === yv) ? null : yv;
      S.animateYearYear = S.homeOpenYear ? yv : null;
      haptic(6);
      renderHome();
      return;
    }
    var stBtn = e.target.closest('[data-home-start]');
    if (stBtn) {
      if (S.suppressStartClick) { S.suppressStartClick = false; return; }
      resumeNormal();
      return;
    }
    if (e.target.closest('[data-home-random]')) { randomStartMonth(); return; }
    var m = e.target.closest('[data-open-month]');
    if (m) { openHomeFilter({ type: 'all', month: m.getAttribute('data-open-month'), year: null, album: null }); return; }
    var y = e.target.closest('[data-open-year]');
    if (y) { openHomeFilter({ type: 'all', month: null, year: y.getAttribute('data-open-year'), album: null }); return; }
    var f = e.target.closest('[data-open-filter]');
    if (f) { openHomeFilter({ type: f.getAttribute('data-open-filter'), month: null, year: null, album: null }); return; }
    if (e.target.closest('[data-open-similar]')) { openSimilarPage(); return; }
    if (e.target.closest('[data-open-deep]')) { openDeepPage(); return; }
    if (e.target.closest('[data-open-color]')) { openColorPage(); return; }
    var mem = e.target.closest('[data-memory]');
    if (mem) { openMemory(mem.getAttribute('data-memory')); return; }
    if (e.target.closest('[data-home-refresh-fail]') || e.target.closest('#homeRefresh') || e.target.closest('#albumsRefresh')) { refreshLibrary(); return; }
    if (e.target.closest('#homePerm')) { requestPerm(); return; }
    if (e.target.closest('[data-allow-all]')) { requestPerm(); return; }
    if (e.target.closest('#homeTrash')) { openTrash(); return; }
  }
  function onAlbumsClick(e) {
    if (e.target.closest('[data-open-color]')) { haptic(6); openColorPage(); return; }
    var b = e.target.closest('[data-open-album]');
    if (!b) return;
    haptic(6);
    openHomeFilter({ type: 'all', album: b.getAttribute('data-open-album'), month: null, year: null });
  }
  function onTabClick(e) {
    var b = e.target.closest('[data-tab]');
    if (!b) return;
    var t = b.getAttribute('data-tab');
    if (t !== 'home' && t !== 'albums' && t !== 'trash') return;
    S.navStack = [];
    haptic(6);
    if (t === 'home') { if (S.screen === 'home') renderHome(); else showScreen('home', { noPush: true }); }
    else if (t === 'albums') { if (S.screen === 'albums') renderAlbumsPage(); else showScreen('albums', { noPush: true }); }
    else { if (S.screen === 'trash') { retryFailedTrashLive(); renderTrash(); } else showScreen('trash', { noPush: true }); }
  }
  // ---- month list ----
  function renderMonthList() {
    var mc = monthCounts();
    var f = normalizeFilter(S.filter);
    var keys = Object.keys(mc);
    keys.sort(function (x, y) { if (x === 'unknown') return 1; if (y === 'unknown') return -1; return x < y ? 1 : -1; });
    var pendingKeys = keys.filter(function (k) { return mc[k].pending > 0; });
    var cleanedKeys = keys.filter(function (k) { return mc[k].pending === 0; });
    var realPending = pendingKeys.filter(function (k) { return k !== 'unknown'; });
    var html = '';
    if (realPending.length) html += '<button class="month-row random-row" data-month-random="1">' + icon('shuffle') + '<span>随机月份</span><em>还有 ' + realPending.length + ' 个月可选</em></button>';
    else html += '<button class="month-row random-row" disabled>' + icon('shuffle') + '<span>随机月份</span><em>暂无待整理月份</em></button>';
    html += '<button class="month-row month-all' + (!f.month && !f.year ? ' active' : '') + '" data-month=""><span class="month-label">全部月份</span><em>' + fmtNum(S.pending.length) + ' 项</em>' + (!f.month && !f.year ? icon('check', 'month-check') : '') + '</button>';
    for (var i = 0; i < pendingKeys.length; i++) {
      var k = pendingKeys[i];
      html += '<button class="month-row' + (f.month === k ? ' active' : '') + '" data-month="' + k + '"><span class="month-label">' + esc(monthLabel(k)) + '</span><em>' + fmtNum(mc[k].pending) + ' 项</em>' + (f.month === k ? icon('check', 'month-check') : '') + '</button>';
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
    if (rnd) {
      var res = randomStartMonth();
      if (res) { closeMonthSheet(); if (S.screen !== 'deck') { /* showScreen called */ } }
      return;
    }
    var b = e.target.closest('[data-month]');
    if (!b || b.disabled) return;
    var m = b.getAttribute('data-month');
    S.randomMode = false;
    S.filter = m ? { type: 'all', month: m, year: null, album: null } : { type: 'all', month: null, year: null, album: null };
    S.deckReset = true;
    S.history = [];
    closeMonthSheet();
    recomputeDeck();
    startRound();
    renderDeck();
    if (S.screen !== 'deck') showScreen('deck');
  }
  // ---- filter sheet (P2-05) ----
  function fMatch(a, f, skip) {
    if (skip !== 'type') {
      if (f.type === 'screenshot' && !(a.t === 'i' && a.sc)) return false;
      if (f.type === 'video' && a.t !== 'v') return false;
      if (f.type === 'photo' && a.t !== 'i') return false;
      if (f.type === 'large' && (a.s || 0) < LARGE) return false;
    }
    if (skip !== 'album' && f.album && albumKeyOf(a) !== f.album) return false;
    if (skip !== 'time') {
      if (f.month) { if (monthKey(a.d) !== f.month) return false; }
      else if (f.year) { if (monthKey(a.d).slice(0, 4) !== f.year) return false; }
    }
    return true;
  }
  function fchip(attr, label, active, count) {
    var zero = count != null && count === 0 && !active;
    return '<button type="button" class="filter-chip' + (active ? ' active' : '') + (zero ? ' zero' : '') + '"' + (zero ? ' disabled' : '') + ' ' + attr + '><span>' + label + '</span>' + (count == null ? '' : '<em>' + fmtNum(count) + '</em>') + '</button>';
  }
  function renderFilterSheet() {
    var box = $('filterBody');
    if (!box) return;
    var f = normalizeFilter(S.filter);
    var pend = S.pending || [];
    var i, a;
    var tc = { all: 0, photo: 0, video: 0, screenshot: 0, large: 0 };
    for (i = 0; i < pend.length; i++) { a = pend[i]; if (fMatch(a, f, 'type')) tc.all++; }
    tc.photo = pend.filter(function (x) { return x.t === 'i' && fMatch(x, f, 'type'); }).length;
    tc.screenshot = pend.filter(function (x) { return x.t === 'i' && x.sc && fMatch(x, f, 'type'); }).length;
    tc.video = pend.filter(function (x) { return x.t === 'v' && fMatch(x, f, 'type'); }).length;
    tc.large = pend.filter(function (x) { return (x.s || 0) >= LARGE && fMatch(x, f, 'type'); }).length;
    var reg = albumRegistry();
    var albumOpts = reg.list.map(function (x) { return { key: x.key, label: x.label }; });
    if (f.album && !reg.byKey[f.album]) albumOpts.unshift({ key: f.album, label: albumLabel(f.album) });
    var timeBase = pend.filter(function (x) { return fMatch(x, f, 'time'); });
    var monthMap = {};
    for (i = 0; i < timeBase.length; i++) { var mk = monthKey(timeBase[i].d); if (!monthMap[mk]) monthMap[mk] = 0; if (fMatch(timeBase[i], { type: f.type, album: f.album, month: mk, year: null }, 'time')) {} monthMap[mk]++; }
    var monthKeys = Object.keys(monthMap).sort(function (x, y) { if (x === 'unknown') return 1; if (y === 'unknown') return -1; return x < y ? 1 : -1; });
    if (f.month && monthKeys.indexOf(f.month) < 0) monthKeys.unshift(f.month);
    var years = [];
    for (i = 0; i < monthKeys.length; i++) { if (monthKeys[i] === 'unknown') continue; var yy = monthKeys[i].slice(0, 4); if (years.indexOf(yy) < 0) years.push(yy); }
    if (f.year && years.indexOf(f.year) < 0) years.push(f.year);
    years.sort(function (x, y) { return x < y ? 1 : -1; });
    var h = '';
    if (!isDefaultFilter(f)) h += '<div class="filter-top"><span>当前：' + esc(scopeTitle(f)) + '</span><button type="button" class="filter-reset" data-filter-clear="1">清空筛选</button></div>';
    h += '<div class="filter-sec"><div class="filter-label">排序</div><div class="filter-chips">';
    h += fchip('data-filter-order="newest"', '从最新开始', S.prefs.order !== 'oldest');
    h += fchip('data-filter-order="oldest"', '从最早开始', S.prefs.order === 'oldest');
    h += '</div></div>';
    h += '<div class="filter-sec"><div class="filter-label">类型</div><div class="filter-chips">';
    h += fchip('data-filter-type="all"', '全部', f.type === 'all', tc.all);
    h += fchip('data-filter-type="photo"', '仅照片', f.type === 'photo', tc.photo);
    h += fchip('data-filter-type="video"', '视频', f.type === 'video', tc.video);
    h += fchip('data-filter-type="screenshot"', '截图', f.type === 'screenshot', tc.screenshot);
    h += fchip('data-filter-type="large"', '大文件', f.type === 'large', tc.large);
    h += '</div></div>';
    h += '<div class="filter-sec"><div class="filter-label">相簿</div><div class="filter-chips">';
    var allAlbumCount = pend.filter(function (x) { return fMatch(x, f, 'album'); }).length;
    h += fchip('data-filter-album=""', '全部相簿', !f.album, allAlbumCount);
    for (i = 0; i < albumOpts.length; i++) {
      var ao = albumOpts[i];
      var cnt = pend.filter(function (x) { return albumKeyOf(x) === ao.key && fMatch(x, f, 'album'); }).length;
      h += fchip('data-filter-album="' + esc(ao.key) + '"', esc(ao.label), f.album === ao.key, cnt);
    }
    h += '</div></div>';
    h += '<div class="filter-sec"><div class="filter-label">时间</div><div class="filter-chips">';
    h += fchip('data-filter-time-all="1"', '全部时间', !f.month && !f.year);
    h += '</div>';
    var randN = randomCandidates().length;
    h += '<button type="button" class="filter-random" data-filter-random="1">' + icon('shuffle') + '<span>随机月份</span><em>' + (randN ? ('还有 ' + randN + ' 个月可选') : '暂无待整理月份') + '</em></button>';
    h += '<div class="filter-sublabel">年份</div><div class="filter-chips">';
    if (!years.length) h += '<span class="filter-empty">暂无年份</span>';
    for (i = 0; i < years.length; i++) {
      var yv = years[i];
      var yc = pend.filter(function (x) { var k = monthKey(x.d); return k !== 'unknown' && k.slice(0, 4) === yv && fMatch(x, { type: f.type, album: f.album, month: null, year: null }, 'time'); }).length;
      h += fchip('data-filter-year="' + esc(yv) + '"', esc(yv) + ' 年', f.year === yv, yc);
    }
    h += '</div><div class="filter-sublabel">月份</div><div class="filter-chips">';
    if (!monthKeys.length) h += '<span class="filter-empty">暂无月份</span>';
    for (i = 0; i < monthKeys.length; i++) {
      var mkk = monthKeys[i];
      var mc2 = pend.filter(function (x) { return monthKey(x.d) === mkk && fMatch(x, { type: f.type, album: f.album, month: null, year: (mkk === 'unknown' ? null : (f.year || null)) }, 'time'); }).length;
      h += fchip('data-filter-month="' + esc(mkk) + '"', esc(monthLabel(mkk)), f.month === mkk, mc2);
    }
    h += '</div></div>';
    box.innerHTML = h;
  }
  function applyFilterChoice(next) {
    var before = scopeKey(S.filter);
    var wasRandom = !!S.randomMode || !!(S.round && S.round.random);
    var nf = normalizeFilter(next);
    S.randomMode = false;
    if (scopeKey(nf) === before && !wasRandom) { S.filter = nf; renderFilterSheet(); return; }
    S.filter = nf;
    S.history = [];
    S.deckReset = true;
    haptic(6);
    recomputeDeck();
    startRound();
    renderDeck();
    renderFilterSheet();
  }
  function onFilterClick(e) {
    var b = e.target.closest('button');
    if (!b || b.disabled) return;
    var f = normalizeFilter(S.filter);
    if (b.hasAttribute('data-filter-random')) {
      var rres = randomStartMonth();
      if (rres) { closeFilterSheet(); }
      return;
    }
    if (b.hasAttribute('data-filter-clear')) { applyFilterChoice({ type: 'all', month: null, year: null, album: null }); return; }
    if (b.hasAttribute('data-filter-order')) {
      var ord = b.getAttribute('data-filter-order') === 'oldest' ? 'oldest' : 'newest';
      if (S.prefs.order !== ord) {
        S.prefs.order = ord;
        savePrefs();
        S.deckReset = true;
        S.history = [];
        haptic(6);
        recomputeDeck();
        startRound();
        renderDeck();
        renderFilterSheet();
      }
      return;
    }
    if (b.hasAttribute('data-filter-time-all')) { f.month = null; f.year = null; applyFilterChoice(f); return; }
    if (b.hasAttribute('data-filter-type')) {
      var t = b.getAttribute('data-filter-type');
      f.type = (f.type === t && t !== 'all') ? 'all' : t;
      applyFilterChoice(f); return;
    }
    if (b.hasAttribute('data-filter-album')) {
      var n = b.getAttribute('data-filter-album');
      f.album = (n && f.album !== n) ? n : null;
      applyFilterChoice(f); return;
    }
    if (b.hasAttribute('data-filter-year')) {
      var yv = b.getAttribute('data-filter-year');
      f.month = null;
      f.year = (f.year === yv) ? null : yv;
      applyFilterChoice(f); return;
    }
    if (b.hasAttribute('data-filter-month')) {
      var mk = b.getAttribute('data-filter-month');
      f.month = (f.month === mk) ? null : mk;
      f.year = null;
      applyFilterChoice(f); return;
    }
  }
  // ================= v1.6 overrides: albums, similar, trash =================

  function albumKeyOf(a) {
    if (!a) return 'n:未分类';
    if (a.bid) return 'd:' + String(a.bid);
    var p = String(a.p || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (p) return 'p:' + p;
    return 'n:' + ((a.b || '').trim() || '未分类');
  }
  function albumPathFor(key) {
    key = String(key || '');
    if (key.indexOf('p:') === 0) {
      var p = key.slice(2).replace(/^\/+|\/+$/g, '');
      return p ? (p + '/') : '';
    }
    if (key.indexOf('d:') === 0) {
      var bid = key.slice(2);
      for (var i = 0; i < S.assets.length; i++) {
        var a = S.assets[i];
        if (isCompanionVideo(a)) continue;
        if (a.bid && String(a.bid) === bid) {
          var pp = String(a.p || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
          if (pp) return pp + '/';
        }
      }
    }
    var reg = albumRegistry();
    var al = reg.byKey && reg.byKey[key];
    if (al) {
      if (al.path) return al.path + '/';
      if (al.parent) return al.parent + '/' + al.name + '/';
      return al.name;
    }
    return key.indexOf('n:') === 0 ? key.slice(2) : key;
  }
  function albumRegistry() {
    var map = {};
    var i, a;
    for (i = 0; i < S.assets.length; i++) {
      a = S.assets[i];
      if (isCompanionVideo(a)) continue;
      var key = albumKeyOf(a);
      var name = (a.b || '').trim() || '未分类';
      var path = String(a.p || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      var e = map[key];
      if (!e) e = map[key] = { key: key, name: name, path: '', count: 0, total: 0, pending: 0 };
      if (!e.path && path) e.path = path;
      e.total++;
      if (!isProcessed(a)) e.pending++;
    }
    var list = [];
    var nameSeen = {};
    for (var k in map) { list.push(map[k]); nameSeen[map[k].name] = (nameSeen[map[k].name] || 0) + 1; }
    for (i = 0; i < list.length; i++) {
      var al = list[i];
      var segs = al.path ? al.path.split('/') : [];
      var parent = '';
      if (segs.length) {
        if (segs[segs.length - 1] === al.name) parent = segs.slice(0, -1).join('/');
        else parent = al.path;
      }
      al.parent = parent;
      if (nameSeen[al.name] > 1 && al.key.indexOf('n:') !== 0) {
        var suf = al.key.slice(2);
        al.label = parent ? (parent + '/' + al.name) : (al.name + '（' + suf + '）');
      } else if (nameSeen[al.name] > 1) {
        al.label = al.name + '（未分类）';
      } else {
        al.label = al.name;
      }
    }
    list.sort(function (x, y) { return y.pending - x.pending || y.total - x.total || x.label.localeCompare(y.label); });
    return { list: list, byKey: map };
  }
  function albumList() {
    var reg = albumRegistry();
    return reg.list.map(function (al) { return { key: al.key, name: al.label, rawName: al.name, label: al.label, count: al.total, pending: al.pending, path: al.path, parent: al.parent }; });
  }
  function pendingAlbumCounts() {
    var reg = albumRegistry();
    var out = {};
    for (var i = 0; i < reg.list.length; i++) if (reg.list[i].pending > 0) out[reg.list[i].key] = { n: reg.list[i].pending, label: reg.list[i].label };
    return out;
  }
  function renderAlbumQuick() {
    var box = $('albumQuick');
    if (!box) return;
    var reg = albumRegistry();
    var curKey = S.albumTarget ? albumKeyOf(S.albumTarget) : '';
    var list = reg.list.filter(function (al) { return al.key !== curKey && al.pending > 0; });
    list = list.slice(0, 8);
    if (!list.length) { box.innerHTML = ''; box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    var h = '<span class="album-quick-label">待整理较多</span>';
    for (var i = 0; i < list.length; i++) {
      h += '<button class="album-quick-chip" type="button" data-album="' + esc(list[i].key) + '">' + esc(list[i].label) + '<em>' + list[i].pending + '</em></button>';
    }
    box.innerHTML = h;
  }
  function renderAlbumList() {
    var target = S.albumTarget;
    var curKey = target ? albumKeyOf(target) : '';
    var q = (S.albumSearch || '').trim().toLowerCase();
    var albums = albumRegistry().list.filter(function (al) {
      return !q || al.label.toLowerCase().indexOf(q) >= 0 || al.name.toLowerCase().indexOf(q) >= 0;
    });
    var html = '';
    if (!albums.length) html = '<div class="sheet-empty">没有匹配的相册</div>';
    for (var i = 0; i < albums.length; i++) {
      var al = albums[i];
      var cur = !!(target && al.key === curKey);
      html += '<button class="album-row' + (cur ? ' disabled' : '') + '" data-album="' + esc(al.key) + '"' + (cur ? ' disabled' : '') + '>' +
        '<span class="album-name">' + esc(al.label) + '</span>' +
        '<span class="album-meta">' + (cur ? '当前相册' : fmtNum(al.total) + ' 项') + '</span></button>';
    }
    $('albumList').innerHTML = html;
  }
  function onAlbumPick(e) {
    var b = e.target.closest('[data-album]');
    if (!b || b.disabled) return;
    var key = b.getAttribute('data-album');
    var a = S.albumTarget;
    var gen = S.albumTargetGen;
    closeAlbumSheet();
    fileAsset(a, key, gen);
  }
  function onAlbumNew() {
    var raw = ($('albumNewInput').value || '').trim();
    if (!raw) { toast('请输入相册名'); return; }
    var name = sanitizeAlbumName(raw);
    if (!name) { toast('相册名无效'); return; }
    var a = S.albumTarget;
    var gen = S.albumTargetGen;
    closeAlbumSheet();
    fileAsset(a, name, gen);
  }
  function fileAsset(a, album, gen) {
    if (!a) { toast('先选一张照片'); return false; }
    if (S.busy) return false;
    if (gen !== S.liveScanGen) { toast('相册或媒体状态已变化，请重新选择'); return false; }
    if (S.byId[a.id] !== a) { toast('页面内容已更新，请重新打开归档'); return false; }
    var why = albumTargetBlockReason(a);
    if (why) { toast(why); return false; }
    if (!validAccessible(a)) { toast('这张内容已不可访问'); return; }
    var target;
    if (album && /^(p:|d:|n:)/.test(String(album))) target = albumPathFor(album);
    else target = sanitizeAlbumName(album);
    if (!target) { toast('相册名无效'); return false; }
    S.busy = true;
    busyShow('等待系统授权…');
    try {
      window.bridge.moveToAlbum(JSON.stringify([a.id]), target);
    } catch (e) {
      S.busy = false; busyHide(); toast('调用失败');
      return false;
    }
    return true;
  }

  // ---------- similar content (P1-04, P1-06, P2-10) ----------

  function popcount32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    x = (x + (x >>> 4)) & 0x0F0F0F0F;
    return (Math.imul(x, 0x01010101) >>> 24);
  }
  function ham32(hi, lo) {
    var x = hi ^ lo;
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    x = (x + (x >>> 4)) & 0x0F0F0F0F;
    return (Math.imul(x, 0x01010101) >>> 24);
  }
  // Self-contained merge routine; also serialized into the Web Worker.
  function similarMerge(items, report) {
    var T = 8, CT = 96, VT = 10;
    function bits(id, lo) { return (id ^ lo) >>> 0; }
    function pc(x) {
      x = x - ((x >>> 1) & 0x55555555);
      x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
      x = (x + (x >>> 4)) & 0x0F0F0F0F;
      return (Math.imul(x, 0x01010101) >>> 24);
    }
    function dh(a, b) { return pc((a.hi ^ b.hi) >>> 0) + pc((a.lo ^ b.lo) >>> 0); }
    function dh2(a, h) { return pc((a.hi ^ h) >>> 0) + pc((a.lo ^ h) >>> 0); }
    function col(a, b) { return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b); }
    var n = items.length;
    var parent = [];
    for (var i = 0; i < n; i++) parent[i] = i;
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function union(x, y) { x = find(x); y = find(y); if (x !== y) parent[y] = x; }
    function similar(a, b) {
      if (a.kind !== b.kind) return false;
      if (dh(a, b) > (a.kind === 'video' ? VT : T)) return false;
      if (col(a, b) > CT) return false;
      if (a.kind === 'video') {
        var mx = Math.max(a.dur || 0, b.dur || 0);
        var lim = Math.max(2000, Math.floor(mx * 0.12));
        if (Math.abs((a.dur || 0) - (b.dur || 0)) > lim) return false;
        if (a.h2hi !== undefined && b.h2hi !== undefined && (pc((a.h2hi ^ b.h2hi) >>> 0) + pc((a.h2lo ^ b.h2lo) >>> 0)) > VT) return false;
        if (a.h3hi !== undefined && b.h3hi !== undefined && (pc((a.h3hi ^ b.h3hi) >>> 0) + pc((a.h3lo ^ b.h3lo) >>> 0)) > VT) return false;
      }
      return true;
    }
    var kinds = ['photo', 'screenshot', 'video'];
    var done = 0;
    for (var ki = 0; ki < kinds.length; ki++) {
      var kind = kinds[ki];
      var list = [];
      for (i = 0; i < n; i++) if (items[i].kind === kind) list.push(i);
      if (!list.length) continue;
      var sigInfo = {}, reps = [];
      for (var q = 0; q < list.length; q++) {
        var qidx = list[q], it = items[qidx];
        var sig = kind === 'video'
          ? [it.hi, it.lo, it.r, it.g, it.b, it.dur, it.h2hi, it.h2lo, it.h3hi, it.h3lo].join(',')
          : [it.hi, it.lo, it.r, it.g, it.b].join(',');
        var info = sigInfo[sig];
        if (!info) { info = sigInfo[sig] = { idx: qidx, count: 0 }; reps.push(qidx); }
        else { union(info.idx, qidx); }
        info.count++;
      }
      var th = kind === 'video' ? VT : T;
      // 4 x 16-bit block index: by pigeonhole, hamming <= 8 means one block differs by <= 2 bits.
      var blockMaps = [{}, {}, {}, {}];
      var mark = new Int32Array(n);
      var stamp = 0;
      function blockVal(it, bi) {
        if (bi < 2) return (it.hi >>> (bi * 16)) & 0xFFFF;
        return (it.lo >>> ((bi - 2) * 16)) & 0xFFFF;
      }
      function tryCand(cidx, itx, idx) {
        if (mark[cidx] === stamp) return;
        mark[cidx] = stamp;
        if (similar(items[cidx], itx)) union(idx, cidx);
      }
      var processed = 0;
      for (var rp = 0; rp < reps.length; rp++) {
        var ridx = reps[rp], itr = items[ridx];
        stamp++;
        for (var bi = 0; bi < 4; bi++) {
          var v = blockVal(itr, bi), mp = blockMaps[bi];
          var arr0 = mp[v];
          if (arr0) for (var q0 = 0; q0 < arr0.length; q0++) tryCand(arr0[q0], itr, ridx);
          for (var b1 = 0; b1 < 16; b1++) {
            var arr1 = mp[v ^ (1 << b1)];
            if (arr1) for (var q1 = 0; q1 < arr1.length; q1++) tryCand(arr1[q1], itr, ridx);
            for (var b2 = b1 + 1; b2 < 16; b2++) {
              var arr2 = mp[v ^ (1 << b1) ^ (1 << b2)];
              if (arr2) for (var q2 = 0; q2 < arr2.length; q2++) tryCand(arr2[q2], itr, ridx);
            }
          }
        }
        for (var bi2 = 0; bi2 < 4; bi2++) {
          var v2 = blockVal(itr, bi2), mp2 = blockMaps[bi2];
          if (!mp2[v2]) mp2[v2] = [];
          mp2[v2].push(ridx);
        }
        var sig2 = kind === 'video'
          ? [itr.hi, itr.lo, itr.r, itr.g, itr.b, itr.dur, itr.h2hi, itr.h2lo, itr.h3hi, itr.h3lo].join(',')
          : [itr.hi, itr.lo, itr.r, itr.g, itr.b].join(',');
        processed += sigInfo[sig2].count;
        done = done + 0;
        if (report && (rp % 128 === 127)) report(done + processed, n);
      }
      done += list.length;
      if (report) report(done, n);
    }
    var map = {};
    for (i = 0; i < n; i++) {
      var r = find(i);
      if (!map[r]) map[r] = [];
      map[r].push(items[i].id);
    }
    var groups = [];
    for (var g in map) if (map[g].length >= 2) groups.push(map[g]);
    return groups;
  }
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
    var map = {};
    for (var i = 0; i < S.pending.length; i++) {
      var a = S.pending[i];
      if (!matchesSimilarType(a, S.similar.type)) continue;
      var k = monthKey(a.d);
      if (!map[k]) map[k] = { key: k, count: 0 };
      map[k].count++;
    }
    var arr = [];
    for (var k2 in map) arr.push(map[k2]);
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
  function resetSimilarResults() {
    var st = S.similar;
    st.entries = [];
    st.groups = [];
    st.items = [];
    st.picked = {};
    st.skipped = {};
    st.applied = {};
    st.limit = 12;
    st.showAll = {};
    st.done = 0;
    st.total = 0;
    st.taskId = null;
    st.mergeDone = 0;
    st.mergeTotal = 0;
  }
  function currentSimilarGroups() {
    var out = [];
    var gs = S.similar.groups || [];
    for (var i = 0; i < gs.length; i++) {
      var members = [];
      for (var j = 0; j < gs[i].length; j++) {
        var id = gs[i][j];
        var a = S.byId[id];
        if (a && !isProcessed(a) && validAccessible(a) && !isCompanionVideo(a)) members.push(id);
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
  function stopSimWorker() {
    if (S.simWorker) { try { S.simWorker.terminate(); } catch (e) {} S.simWorker = null; }
    S.simGrouping = null;
  }
  function finishSimilarGroups(taskId, groups) {
    if (!S.similar.taskId || S.similar.taskId !== taskId) return;
    var st = S.similar;
    var gs = (groups || []).slice();
    gs.sort(function (g1, g2) {
      var t1 = 0, t2 = 0, z;
      for (var a1 = 0; a1 < g1.length; a1++) { z = S.byId[g1[a1]]; if (z && z.d > t1) t1 = z.d; }
      for (var a2 = 0; a2 < g2.length; a2++) { z = S.byId[g2[a2]]; if (z && z.d > t2) t2 = z.d; }
      return t2 - t1;
    });
    st.groups = gs;
    st.limit = 12;
    st.status = 'done';
    if (S.screen === 'similar') renderSimilar();
    toast(gs.length ? ('发现 ' + gs.length + ' 组相似内容') : '没有发现相似内容');
  }
  function mergeItemsFor(entries) {
    var items = [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e) continue;
      var a = S.byId[e[0]];
      if (!a || isProcessed(a) || !validAccessible(a) || isCompanionVideo(a)) continue;
      var hex = String(e[1] || '0000000000000000');
      while (hex.length < 16) hex = '0' + hex;
      var it = {
        id: a.id,
        kind: a.t === 'v' ? 'video' : (a.sc ? 'screenshot' : 'photo'),
        hi: parseInt(hex.slice(0, 8), 16) | 0,
        lo: parseInt(hex.slice(8, 16), 16) | 0,
        r: e[2] | 0, g: e[3] | 0, b: e[4] | 0,
        dur: a.t === 'v' ? (e[5] | 0) : 0,
      };
      if (a.t === 'v') {
        var x2 = String(e[6] || '0000000000000000');
        var x3 = String(e[7] || '0000000000000000');
        while (x2.length < 16) x2 = '0' + x2;
        while (x3.length < 16) x3 = '0' + x3;
        it.h2hi = parseInt(x2.slice(0, 8), 16) | 0; it.h2lo = parseInt(x2.slice(8, 16), 16) | 0;
        it.h3hi = parseInt(x3.slice(0, 8), 16) | 0; it.h3lo = parseInt(x3.slice(8, 16), 16) | 0;
      }
      items.push(it);
    }
    return items;
  }
  function startSimilarScan(force) {
    var st = S.similar;
    if (st.status === 'scanning' || st.status === 'grouping') cancelSimilarScan();
    if (!S.loaded) { toast('相册还在读取'); return; }
    stopSimWorker();
    var scope = similarScopeList();
    var ids = scope.map(function (a) { return a.id; });
    resetSimilarResults();
    st.taskId = ++S.simTask;
    if (!ids.length) {
      st.status = 'done';
      renderSimilar();
      return;
    }
    st.total = ids.length;
    st.status = 'scanning';
    renderSimilar();
    try {
      window.bridge.scanSimilar(JSON.stringify(ids), !!force, st.taskId);
    } catch (e) {
      st.status = 'idle';
      renderSimilar();
      toast('无法开始比对');
    }
  }
  function cancelSimilarScan() {
    var st = S.similar;
    stopSimWorker();
    if (st.status === 'scanning') { try { window.bridge.cancelSimilarScan(); } catch (e) {} }
    if (st.status === 'scanning' || st.status === 'grouping') {
      st.status = 'canceled';
      if (S.screen === 'similar') renderSimilar();
    }
  }
  function openSimilarPage() {
    showScreen('similar');
    if (S.similar.status === 'idle') startSimilarScan(false);
    renderSimilar();
  }
  function onSimilarProgress(done, total, taskId) {
    var st = S.similar;
    if (taskId != null && st.taskId != null && taskId !== st.taskId) return;
    if (st.status !== 'scanning') return;
    st.done = done | 0;
    st.total = total | 0;
    if (S.screen === 'similar') {
      var pg = $('simProgress');
      if (pg) pg.textContent = fmtNum(st.done) + ' / ' + fmtNum(st.total);
      var bar = document.querySelector('#similarContent .sim-bar');
      if (bar) bar.style.setProperty('--v', (st.total ? Math.min(100, Math.floor(st.done * 100 / st.total)) : 0) + '%');
    }
  }
  function onSimilarCanceled(taskId) {
    if (taskId != null && S.similar.taskId != null && taskId !== S.similar.taskId) return;
    if (S.similar.status === 'scanning') {
      S.similar.status = 'canceled';
      if (S.screen === 'similar') renderSimilar();
    }
  }
  function onSimilarDone(json, taskId) {
    var st = S.similar;
    if (taskId != null && st.taskId != null && taskId !== st.taskId) return;
    if (st.status !== 'scanning') return;
    var entries = [];
    try { entries = JSON.parse(json) || []; } catch (e) { entries = []; }
    st.entries = entries;
    st.done = st.total;
    var items = mergeItemsFor(entries);
    if (!items.length) { st.groups = []; st.status = 'done'; if (S.screen === 'similar') renderSimilar(); return; }
    st.status = 'grouping';
    st.mergeDone = 0;
    st.mergeTotal = items.length;
    S.simGrouping = { taskId: st.taskId, items: items };
    if (S.screen === 'similar') renderSimilar();
    var tid = st.taskId;
    var canWorker = false;
    try { canWorker = typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'; } catch (e) { canWorker = false; }
    if (canWorker) {
      try {
        var src = 'self.onmessage=function(e){var d=e.data;if(!d||d.type!=="start")return;' +
          'var report=function(done,total){self.postMessage({type:"progress",done:done,total:total});};' +
          'try{var merge=' + similarMerge.toString() + ';var groups=merge(d.items,report);self.postMessage({type:"done",groups:groups});}' +
          'catch(err){self.postMessage({type:"error",message:String(err&&err.message||err)});}};';
        var blob = new Blob([src], { type: 'text/javascript' });
        var url = URL.createObjectURL(blob);
        var w = new Worker(url);
        S.simWorker = w;
        w.onmessage = function (ev) {
          var d = ev.data || {};
          if (S.similar.taskId !== tid) return;
          if (d.type === 'progress') {
            if (S.similar.status !== 'grouping') return;
            S.similar.mergeDone = d.done | 0;
            S.similar.mergeTotal = d.total | 0;
            updateSimilarProgressDom();
          } else if (d.type === 'done') {
            stopSimWorker();
            finishSimilarGroups(tid, d.groups || []);
          } else if (d.type === 'error') {
            stopSimWorker();
            fallbackSimilarSync(tid, items);
          }
        };
        w.onerror = function () { stopSimWorker(); fallbackSimilarSync(tid, items); };
        w.postMessage({ type: 'start', items: items });
        return;
      } catch (e) { stopSimWorker(); }
    }
    fallbackSimilarSync(tid, items);
  }
  function fallbackSimilarSync(tid, items) {
    setTimeout(function () {
      if (S.similar.taskId !== tid || S.similar.status !== 'grouping') return;
      var groups = similarMerge(items, function (done, total) {
        if (S.similar.taskId !== tid) return;
        S.similar.mergeDone = done;
        S.similar.mergeTotal = total;
        updateSimilarProgressDom();
      });
      stopSimWorker();
      finishSimilarGroups(tid, groups);
    }, 0);
  }
  function updateSimilarProgressDom() {
    if (S.screen !== 'similar') return;
    var st = S.similar;
    var pg = $('simProgress');
    if (pg) pg.textContent = fmtNum(st.mergeDone) + ' / ' + fmtNum(st.mergeTotal);
    var bar = document.querySelector('#similarContent .sim-bar');
    if (bar) bar.style.setProperty('--v', (st.mergeTotal ? Math.min(100, Math.floor(st.mergeDone * 100 / st.mergeTotal)) : 0) + '%');
  }
  function similarGroupType(members) {
    var video = true, shot = true;
    for (var i = 0; i < members.length; i++) {
      var a = S.byId[members[i]];
      if (!a || a.t !== 'v') video = false;
      if (!a || a.t !== 'i' || !a.sc) shot = false;
    }
    return video ? 'video' : (shot ? 'screenshot' : 'photo');
  }
  function renderSimilar() {
    var box = $('similarContent');
    if (!box) return;
    var st = S.similar;
    var bar = similarRangeBar();
    if (!S.loaded) { box.innerHTML = bar + '<div class="sim-empty">正在读取相册…</div>'; return; }
    var typeLabel = similarTypeLabel(st.type);
    var filtered = st.type !== 'all' || !!st.month;
    if (st.status === 'scanning') {
      var pct = st.total ? Math.min(100, Math.floor(st.done * 100 / st.total)) : 0;
      box.innerHTML = bar + '<div class="sim-scan"><div class="spinner"></div>' +
        '<div class="sim-scan-title">正在比对' + (filtered ? ' · ' + similarScopeDesc() : (st.type === 'all' ? '照片、视频和截图' : typeLabel)) + '</div>' +
        '<div class="sim-scan-msg" id="simProgress">' + fmtNum(st.done) + ' / ' + fmtNum(st.total) + '</div>' +
        '<div class="sim-bar" style="--v:' + pct + '%"><i></i></div>' +
        '<button class="btn" data-sim-cancel="1">取消比对</button></div>';
      return;
    }
    if (st.status === 'grouping') {
      var mp = st.mergeTotal ? Math.min(100, Math.floor(st.mergeDone * 100 / st.mergeTotal)) : 0;
      box.innerHTML = bar + '<div class="sim-scan"><div class="spinner"></div>' +
        '<div class="sim-scan-title">正在分组相似内容</div>' +
        '<div class="sim-scan-msg" id="simProgress">' + fmtNum(st.mergeDone) + ' / ' + fmtNum(st.mergeTotal) + '</div>' +
        '<div class="sim-bar" style="--v:' + mp + '%"><i></i></div>' +
        '<button class="btn" data-sim-cancel="1">取消比对</button></div>';
      return;
    }
    if (st.status === 'idle' || st.status === 'canceled') {
      var idleText = '点下面按钮开始比对' + (st.type === 'all' ? '照片、视频和截图' : typeLabel);
      var idleBtn = '开始比对' + (st.type === 'all' ? '相似内容' : '相似' + typeLabel);
      box.innerHTML = bar + '<div class="sim-empty">' + (st.status === 'canceled' ? '已取消比对' : idleText) +
        '<br><button class="btn primary" data-sim-start="1">' + idleBtn + '</button></div>';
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
    var appliedHtml = '';
    var appliedKeys = Object.keys(st.applied || {});
    if (appliedKeys.length) {
      appliedHtml += '<div class="sim-applied"><div class="sim-applied-title">已处理的组</div>';
      for (i = 0; i < appliedKeys.length; i++) {
        var app = st.applied[appliedKeys[i]];
        if (!app) continue;
        appliedHtml += '<div class="sim-applied-row"><span>' + esc(app.summary || '') + '</span>' +
          '<button class="btn tiny" data-sim-undo="' + esc(appliedKeys[i]) + '">' + icon('undo') + '撤销本组</button></div>';
      }
      appliedHtml += '</div>';
    }
    if (!groups.length) {
      if (!st.total) {
        box.innerHTML = bar + appliedHtml + '<div class="sim-empty">这个范围还没有待整理的内容<br><span>换个类型或时间段试试</span>' +
          '<button class="btn" data-sim-again="1">重新比对</button></div>';
        return;
      }
      var noneTitle = '没有发现相似的' + typeLabel;
      var unit = st.type === 'video' ? ' 项' : ' 张';
      box.innerHTML = bar + appliedHtml + '<div class="sim-empty">' + noneTitle + '<br><span>已比对 ' + fmtNum(totalScanned) + unit + '</span>' +
        '<button class="btn" data-sim-again="1">重新比对</button></div>';
      return;
    }
    var lim = Math.min(st.limit || 12, groups.length);
    var headLabel = '发现 ' + groups.length + ' 组相似' + typeLabel;
    var html = bar + '<div class="sim-top"><span>' + headLabel + '</span><button class="btn tiny" data-sim-again="1">' + icon('undo') + '重新比对</button></div>' + appliedHtml;
    for (i = 0; i < lim; i++) {
      var g = groups[i];
      ensurePicked(g.gid, g.members);
      var picked = st.picked[g.gid] || {};
      var chosenCount = 0;
      var newest = 0, totalSize = 0;
      for (var j = 0; j < g.members.length; j++) {
        var a = S.byId[g.members[j]];
        if (!a) continue;
        if (picked[a.id]) chosenCount++;
        if (a.d > newest) newest = a.d;
        totalSize += a.s || 0;
      }
      var gt = similarGroupType(g.members);
      var videoGroup = gt === 'video';
      var tiles = '';
      var tileCap = (st.showAll && st.showAll[g.gid]) ? g.members.length : 24;
      for (j = 0; j < g.members.length && j < tileCap; j++) {
        var id = g.members[j];
        var aa = S.byId[id];
        if (!aa) continue;
        var pk = !!picked[id];
        var info = aa.t === 'v'
          ? ('视频 ' + fmtDur(aa.du) + ' · ' + fmtSize(aa.s))
          : (fmtSize(aa.s) + ' · ' + aa.w + '×' + aa.h);
        tiles += '<div class="sim-tile' + (pk ? ' picked' : '') + '" data-sim-tile="' + id + '" data-sim-gid="' + esc(g.gid) + '">' +
          '<img draggable="false" src="' + tileThumbUrl(aa) + '" alt="">' +
          '<span class="sim-badge">' + (pk ? '✓ 保留' : '点选保留') + '</span>' +
          '<button class="sim-view" data-sim-view="' + id + '" data-sim-gid="' + esc(g.gid) + '" aria-label="查看大图">' + icon('open') + '</button>' +
          (aa.t === 'v' ? '<button class="sim-view sim-play" data-sim-play="' + id + '" data-sim-gid="' + esc(g.gid) + '" aria-label="播放视频">' + icon('play') + '</button>' : '') +
          '<span class="sim-info">' + esc(info) + '</span>' +
          '</div>';
      }
      if (g.members.length > tileCap) tiles += '<button class="btn block sim-more-tiles" type="button" data-sim-more-tiles="' + esc(g.gid) + '">显示其余 ' + fmtNum(g.members.length - tileCap) + ' 项</button>';
      var groupHead = videoGroup ? (g.members.length + ' 个相似视频')
        : (gt === 'screenshot' ? (g.members.length + ' 张相似截图') : (g.members.length + ' 张相似照片'));
      var unit2 = videoGroup ? '个' : '张';
      var applyLabel;
      if (chosenCount > 0) applyLabel = '保留 ' + chosenCount + ' ' + unit2 + ' · 待删 ' + (g.members.length - chosenCount) + ' ' + unit2;
      else applyLabel = '至少选一项保留';
      html += '<div class="sim-group">' +
        '<div class="sim-head"><b>' + groupHead + '</b><span>' + fmtDate(newest) + ' · 共 ' + fmtSize(totalSize) + '</span></div>' +
        '<div class="sim-grid">' + tiles + '</div>' +
        '<div class="sim-actions">' +
          '<button class="btn small" data-sim-skip="' + esc(g.gid) + '">跳过</button>' +
          '<button class="btn small primary" data-sim-apply="' + esc(g.gid) + '"' + (chosenCount > 0 ? '' : ' disabled') + '>' + applyLabel + '</button>' +
        '</div>' +
        '</div>';
    }
    if (groups.length > lim) {
      html += '<button class="btn block" id="simMore" data-sim-more="1">显示更多（还有 ' + (groups.length - lim) + ' 组）</button>';
    }
    box.innerHTML = html;
  }
  function similarGroupMembers(gid) {
    var all = currentSimilarGroups();
    for (var i = 0; i < all.length; i++) if (similarGid(all[i]) === gid) return all[i];
    // fall back to stored applied members
    if (S.similar.applied && S.similar.applied[gid]) return S.similar.applied[gid].members.filter(function (id) { return !!S.byId[id]; });
    return null;
  }
  function onSimilarClick(e) {
    var st = S.similar;
    var typeBtn = e.target.closest('[data-sim-type]');
    if (typeBtn) {
      var nt = typeBtn.getAttribute('data-sim-type');
      if (nt === st.type) return;
      st.type = nt; st.month = null;
      st.status = 'idle';
      renderSimilar();
      startSimilarScan(false);
      return;
    }
    var monthBtn = e.target.closest('[data-sim-month]');
    if (monthBtn) {
      var nm = monthBtn.getAttribute('data-sim-month') || null;
      if (nm === st.month) return;
      st.month = nm;
      st.status = 'idle';
      renderSimilar();
      startSimilarScan(false);
      return;
    }
    var vw = e.target.closest('[data-sim-view]');
    if (vw) {
      var vid = parseInt(vw.getAttribute('data-sim-view'), 10);
      var va = S.byId[vid];
      if (!va || !validAccessible(va)) { toast('内容已不可访问'); return; }
      var gidv = vw.getAttribute('data-sim-gid');
      var mem = similarGroupMembers(gidv) || [vid];
      var list = mem.map(function (x) { return S.byId[x]; }).filter(function (x) { return x && !isProcessed(x) && validAccessible(x); });
      S.previewOverride = list.length ? list : [va];
      openPreview(va);
      return;
    }
    var pb = e.target.closest('[data-sim-play]');
    if (pb) {
      var pid = parseInt(pb.getAttribute('data-sim-play'), 10);
      var pa = S.byId[pid];
      if (!pa || !validAccessible(pa)) { toast('内容已不可访问'); return; }
      try {
        if (window.bridge.playVideo) window.bridge.playVideo(pa.id);
        else window.bridge.openAsset(pa.id);
      } catch (err) { toast('无法播放'); }
      return;
    }
    var sk = e.target.closest('[data-sim-skip]');
    if (sk) { st.skipped[sk.getAttribute('data-sim-skip')] = true; renderSimilar(); return; }
    var ap = e.target.closest('[data-sim-apply]');
    if (ap) { if (!ap.disabled) applySimilarGroup(ap.getAttribute('data-sim-apply')); return; }
    var ud = e.target.closest('[data-sim-undo]');
    if (ud) { undoSimilarGroup(ud.getAttribute('data-sim-undo')); return; }
    var mt = e.target.closest('[data-sim-more-tiles]');
    if (mt) {
      if (!st.showAll) st.showAll = {};
      st.showAll[mt.getAttribute('data-sim-more-tiles')] = true;
      renderSimilar();
      return;
    }
    var tile = e.target.closest('[data-sim-tile]');
    if (tile) {
      var gid = tile.getAttribute('data-sim-gid');
      var id = parseInt(tile.getAttribute('data-sim-tile'), 10);
      var p = st.picked[gid];
      if (!p) { p = {}; st.picked[gid] = p; }
      if (p[id]) delete p[id]; else p[id] = true;
      renderSimilar();
      return;
    }
    if (e.target.closest('[data-sim-start]')) { startSimilarScan(false); return; }
    if (e.target.closest('[data-sim-again]')) { startSimilarScan(true); return; }
    if (e.target.closest('[data-sim-cancel]')) { cancelSimilarScan(); return; }
    if (e.target.closest('[data-sim-more]')) { st.limit = (st.limit || 12) + 12; renderSimilar(); return; }
  }
  function applySimilarGroup(gid) {
    var members = similarGroupMembers(gid);
    if (!members || !members.length) { renderSimilar(); return; }
    for (var mi = 0; mi < members.length; mi++) {
      var ma = S.byId[members[mi]];
      if (!ma) continue;
      if (isCompanionVideo(ma)) { toast('实况附片仅供预览'); return; }
      if (liveInfoUncertain(ma)) { toast('实况信息尚未确认，请稍后再试'); return; }
    }
    var picked = S.similar.picked[gid] || {};
    var keptIds = [];
    for (var i = 0; i < members.length; i++) if (picked[members[i]] && S.byId[members[i]]) keptIds.push(members[i]);
    if (!keptIds.length) { toast('至少选一项保留'); return; }
    var prev = {}, histStart = S.history.length;
    var kept = 0, trashed = 0;
    for (i = 0; i < members.length; i++) {
      var id = members[i];
      var a = S.byId[id];
      if (!a) continue;
      prev[id] = { keep: !!S.state.keep[id], trash: S.state.trash[id] || 0, filed: S.state.filed[id] || null };
      if (picked[id]) {
        delete S.state.trash[id]; delete S.state.filed[id];
        S.state.keep[id] = true;
        kept++;
      } else {
        delete S.state.keep[id]; delete S.state.filed[id];
        S.state.trash[id] = Date.now();
        trashed++;
      }
      S.history.push({ id: id, action: picked[id] ? 'keep' : 'trash', scope: normalizeFilter(S.filter), random: !!S.randomMode, ts: Date.now(), gid: gid });
    }
    if (!saveState()) {
      for (i = 0; i < members.length; i++) {
        var sid = members[i];
        var pv = prev[sid];
        if (!pv) continue;
        if (pv.keep) S.state.keep[sid] = true; else delete S.state.keep[sid];
        if (pv.trash) S.state.trash[sid] = pv.trash; else delete S.state.trash[sid];
        if (pv.filed) S.state.filed[sid] = pv.filed; else delete S.state.filed[sid];
      }
      S.history.length = histStart;
      recomputeDeck();
      renderDeck();
      toast('保存失败，请重试');
      return;
    }
    S.similar.applied = S.similar.applied || {};
    S.similar.applied[gid] = {
      members: members.slice(),
      prev: prev,
      pickedIds: keptIds.slice(),
      kept: kept, trashed: trashed,
      summary: '保留 ' + kept + ' 项 · 待删 ' + trashed + ' 项'
    };
    delete S.similar.picked[gid];
    recomputeDeck();
    advanceRandomIfNeeded();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'home') renderHome();
    renderSimilar();
    toast('保留 ' + kept + ' 项，' + trashed + ' 项进待删箱');
  }
  function undoSimilarGroup(gid) {
    var app = S.similar.applied && S.similar.applied[gid];
    if (!app) return;
    var ids = Object.keys(app.prev || {});
    var saved = {}, i;
    for (i = 0; i < ids.length; i++) {
      var id = ids[i];
      saved[id] = { keep: !!S.state.keep[id], trash: S.state.trash[id] || 0, filed: S.state.filed[id] || null };
      var pv = app.prev[id];
      if (pv.keep) S.state.keep[id] = true; else delete S.state.keep[id];
      if (pv.trash) S.state.trash[id] = pv.trash; else delete S.state.trash[id];
      if (pv.filed) S.state.filed[id] = pv.filed; else delete S.state.filed[id];
    }
    var hist = S.history;
    for (i = hist.length - 1; i >= 0; i--) {
      if (hist[i] && hist[i].gid === gid) hist.splice(i, 1);
    }
    if (!saveState()) {
      for (i = 0; i < ids.length; i++) {
        var sid = ids[i];
        var sv = saved[sid];
        if (sv.keep) S.state.keep[sid] = true; else delete S.state.keep[sid];
        if (sv.trash) S.state.trash[sid] = sv.trash; else delete S.state.trash[sid];
        if (sv.filed) S.state.filed[sid] = sv.filed; else delete S.state.filed[sid];
      }
      toast('保存失败，请重试');
      return;
    }
    delete S.similar.applied[gid];
    S.similar.picked[gid] = {};
    for (i = 0; i < app.pickedIds.length; i++) S.similar.picked[gid][app.pickedIds[i]] = true;
    recomputeDeck();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    renderSimilar();
    toast('已撤销本组');
  }

  // ---------- trash page ----------

  function trashStateLabel(st) {
    return st === 'trashed' ? '已移入系统回收站' : st === 'exists' ? '仍在原处，未移入' : st === 'missing' ? '媒体库查不到（待核实）' : st === 'partial' ? '部分项目待核实' : '状态无法确认（待核实）';
  }
  function trashVerifyMap() {
    var map = {}, lt = S.state.lastTrash;
    if (lt && lt.groups && lt.groups.length) {
      for (var i = 0; i < lt.groups.length; i++) {
        var g = lt.groups[i];
        if (g && g.id != null) map[String(g.id)] = g;
      }
    }
    return map;
  }
  function trashVerifyHtml() {
    var lt = S.state.lastTrash;
    if (!lt || !lt.counts) return '';
    var c = lt.counts || {}, sz = lt.sizes || {};
    var open = !!S.trashVerifyOpen;
    var h = '<button class="tv-head tv-toggle" type="button" data-tv-toggle="1" aria-expanded="' + (open ? 'true' : 'false') + '">'
      + '<span>上次移入系统回收站 · 结果核对</span>'
      + '<span class="tv-sum">' + fmtNum(c.groupsTrashed || 0) + ' 项 <span class="tv-chev">▾</span></span></button>';
    if (!open) return h;
    h += '<div class="tv-body">';
    h += '<div class="tv-time">' + esc(dateTimeLabel(lt.t || 0)) + '</div>';
    h += '<div class="tv-row"><span>已移入系统回收站' + (c.groupsTrashed ? '（仍占用 ' + fmtSize(sz.trashedStillOccupies != null ? sz.trashedStillOccupies : (sz.trashed || 0)) + '）' : '') + '</span><b>' + fmtNum(c.groupsTrashed || 0) + ' 项</b></div>';
    if (c.groupsExists) h += '<div class="tv-row tv-warn"><span>仍在原处，未移入</span><b>' + fmtNum(c.groupsExists) + ' 项 · ' + fmtSize(sz.exists || 0) + '</b></div>';
    if (c.groupsMissing) h += '<div class="tv-row tv-warn"><span>媒体库查不到，待核实</span><b>' + fmtNum(c.groupsMissing) + ' 项 · ' + fmtSize(sz.missing || 0) + '</b></div>';
    if (c.groupsUnknown || c.groupsPartial) h += '<div class="tv-row tv-warn"><span>状态无法确认，待核实</span><b>' + fmtNum((c.groupsUnknown || 0) + (c.groupsPartial || 0)) + ' 项</b></div>';
    var delta = (typeof lt.freeDelta === 'number') ? lt.freeDelta : null;
    var ds = delta === null ? '无法读取' : ((delta > 0 ? '+' : (delta < 0 ? '-' : '±')) + fmtSize(Math.abs(delta)));
    h += '<div class="tv-row"><span>系统可用空间变化</span><b>' + esc(ds) + '</b></div>';
    if (lt.freeBefore != null && lt.freeAfter != null) h += '<div class="tv-time">操作前 ' + fmtSize(lt.freeBefore) + ' → 操作后 ' + fmtSize(lt.freeAfter) + '</div>';
    var warns = [];
    if (lt.groups && lt.groups.length) {
      for (var i = 0; i < lt.groups.length && warns.length < 6; i++) {
        var g = lt.groups[i];
        if (!g || g.state === 'trashed') continue;
        var a = S.byId[String(g.id)];
        warns.push(trashStateLabel(g.state) + '：' + (a ? (a.name || a.n) : ('#' + g.id)) + '（' + fmtSize(g.size || 0) + '）');
      }
    }
    if (warns.length) h += '<div class="tv-note">' + esc(warns.join('；')) + '</div>';
    h += '<div class="tv-note">移入系统回收站不等于已释放空间：回收站中的项目仍占用存储，直到系统清除或恢复。</div>';
    h += '</div>';
    return h;
  }
  function renderTrash() {
    var t = trashInfo();
    var pb = $('trashPermBanner');
    if (pb) pb.classList.toggle('hidden', S.perm !== 'partial');
    $('trashTitle').textContent = '待删箱';
    var pc = $('trashPageCount');
    if (pc) pc.textContent = t.n ? (fmtNum(t.n) + ' 项 · ' + fmtSize(t.size)) : '';
    updateTrashBadge();
    var vh = trashVerifyHtml(), vbox = $('trashVerify');
    if (vbox) { vbox.innerHTML = vh; vbox.classList.toggle('hidden', !vh); }
    if (!t.items.length) {
      $('trashGrid').innerHTML = '<div class="trash-empty">待删箱是空的<br><span>上滑卡片把不要的照片放进来</span></div>';
      $('trashEmptyBtn').classList.add('hidden');
      $('trashNote').classList.add('hidden');
      return;
    }
    var vmap = trashVerifyMap(), html = '', companions = 0, uncertain = 0;
    var waiting = !S.liveScanSettled && !S.liveScanDone;
    for (var i = 0; i < t.items.length; i++) {
      var a = t.items[i];
      var g = vmap[String(a.id)];
      var flag = g ? (g.state === 'exists' ? '仍在原处' : g.state === 'partial' ? '部分待核实' : '待核实') : '';
      if (isCompanionVideo(a)) {
        companions++;
        flag = '实况附片' + (flag ? ' · ' + flag : '');
      } else if (liveInfoUncertain(a)) {
        uncertain++;
        flag = (waiting ? '实况确认中' : '实况信息未能确认') + (flag ? ' · ' + flag : '');
      }
      html += '<div class="tile" data-id="' + a.id + '">' +
        (flag ? '<span class="tile-flag">' + esc(flag) + '</span>' : '') +
        '<img draggable="false" src="' + tileThumbUrl(a) + '" alt="">' +
        '<button class="tile-restore" data-restore="' + a.id + '">恢复</button>' +
        '</div>';
    }
    $('trashGrid').innerHTML = html;
    $('trashEmptyBtn').classList.remove('hidden');
    if (companions || uncertain) {
      if (companions) {
        $('trashEmptyBtn').textContent = '请先恢复实况附片 · ' + fmtNum(companions) + ' 项';
        $('trashNote').textContent = '移除附片可能让实况照片失去动态画面。请先点标有「实况附片」的缩略图上的「恢复」，再核对其余项目。' +
          (uncertain ? ' 另有项目正在确认实况信息，完成后会自动刷新。' : '');
      } else {
        if (waiting) {
          $('trashEmptyBtn').textContent = '请等待实况信息确认 · ' + fmtNum(uncertain) + ' 项';
          $('trashNote').textContent = '正在确认实况信息，请稍候；确认完成后页面会自动刷新，再核对并清空待删箱。';
        } else {
          $('trashEmptyBtn').textContent = '实况信息未能确认 · ' + fmtNum(uncertain) + ' 项';
          $('trashNote').textContent = '实况信息读取失败或格式不符，暂时不能清空待删箱；请稍后重新进入本页重试。';
        }
      }
      $('trashNote').classList.remove('hidden');
      return;
    }
    $('trashEmptyBtn').textContent = '清空待删箱 · ' + fmtNum(t.n) + ' 项 · ' + fmtSize(t.size);
    $('trashNote').classList.add('hidden');
    $('trashNote').textContent = '';
  }
  function restoreTrash(id) {
    if (!S.state.trash[id]) return;
    var old = S.state.trash[id];
    delete S.state.trash[id];
    var hist = S.history, removed = [];
    for (var i = hist.length - 1; i >= 0; i--) {
      if (hist[i] && hist[i].id === id && hist[i].action === 'trash') { removed.push({ idx: i, item: hist[i] }); hist.splice(i, 1); }
    }
    if (!saveState()) {
      S.state.trash[id] = old;
      for (i = removed.length - 1; i >= 0; i--) hist.splice(removed[i].idx, 0, removed[i].item);
      toast('保存失败，请重试');
      return;
    }
    invalidateTrashConfirm();
    recomputeDeck();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'settings') renderSettings();
    if (S.screen === 'stats') renderStats();
    toast(isCompanionVideo(S.byId[id]) ? '实况附片已移出待删箱' : '已恢复到待整理');
  }
  function emptyTrash() {
    if (S.busy) return;
    var t = trashInfo();
    if (!t.n) return;
    var snap = trashConfirmSnapshot();
    // 旧版待删记录可能在重新索引后成为实况附片。保留原记录，阻止整批提交。
    if (snap.hasUncertain) {
      renderTrash();
      toast('实况信息尚未确认，请稍后再试');
      return;
    }
    if (snap.hasCompanion) {
      renderTrash();
      toast('请先恢复标有「实况附片」的项目');
      return;
    }
    confirmBox('移入系统回收站？', '会请求系统把待删箱中的 ' + t.n + ' 项内容移入系统回收站。移入后仍占用存储，直到系统清除或恢复；具体以系统回收站显示为准。', '继续', function () {
      if (S.busy) return;
      if (!trashConfirmStillValid(snap)) {
        toast('待删箱或权限状态已变化，请重新确认');
        return;
      }
      S.busy = true;
      busyShow('等待系统确认…');
      try {
        window.bridge.trashAssets(JSON.stringify(snap.ids));
      } catch (e) {
        S.busy = false; busyHide(); toast('调用失败');
      }
    }, 'trash');
  }


  // ================= v1.6 overrides: settings / stats / about / sheets / data / nav =================

  function getAppVersion() {
    if (S.appVersion) return S.appVersion;
    var v = '1.6';
    try { if (window.bridge && window.bridge.appVersion) { var x = window.bridge.appVersion(); if (x) v = String(x); } } catch (e) {}
    S.appVersion = v;
    return v;
  }
  function themeLabelOf(mode) {
    mode = mode || S.theme || 'system';
    return mode === 'light' ? '浅色' : (mode === 'dark' ? '深色' : '跟随系统');
  }
  function orderLabelOf(o) { return o === 'oldest' ? '从最早开始' : '从最新开始'; }
  function permLabelOf(p) { return p === 'full' ? '已全部授权' : (p === 'partial' ? '仅部分授权' : '未授权'); }

  // ---------- sheets: theme / order / loc / text ----------

  function initSheets() {
    sheetCtl.album = createSheet('albumSheet', function () { S.albumTarget = null; });
    sheetCtl.month = createSheet('monthSheet');
    sheetCtl.filter = createSheet('filterSheet');
    sheetCtl.info = createSheet('infoSheet', function () { S.infoTarget = null; S.infoCustom = false; });
    sheetCtl.theme = createSheet('themeSheet');
    sheetCtl.order = createSheet('orderSheet');
    sheetCtl.loc = createSheet('locSheet');
    sheetCtl.text = createSheet('textSheet');
    sheetCtl.postcard = createSheet('postcardSheet', postcardFinishAfterSheetClosed);
  }
  function updateThemeUI() {
    var rows = document.querySelectorAll('#themeOptions [data-theme-set]');
    for (var i = 0; i < rows.length; i++) rows[i].classList.toggle('on', rows[i].getAttribute('data-theme-set') === (S.theme || 'system'));
    var labels = document.querySelectorAll('[data-theme-label]');
    for (i = 0; i < labels.length; i++) labels[i].textContent = themeLabelOf(S.theme);
  }
  function openThemeSheet() {
    updateThemeUI();
    if (sheetCtl.theme) sheetCtl.theme.open();
    else { $('themeSheet').classList.remove('hidden'); syncBack(); }
  }
  function closeThemeSheet() {
    if (sheetCtl.theme) sheetCtl.theme.close();
    else { $('themeSheet').classList.add('hidden'); syncBack(); }
  }
  function setTheme(mode) {
    S.theme = (mode === 'light' || mode === 'dark') ? mode : 'system';
    try { localStorage.setItem(LS_THEME, S.theme); } catch (e) {}
    applySystemBars();
    haptic(6);
    updateThemeUI();
    var ml = document.querySelectorAll('[data-theme-label]');
    for (var i = 0; i < ml.length; i++) ml[i].textContent = themeLabelOf(S.theme);
    if (S.screen === 'settings') renderSettings();
    if (S.screen === 'about') renderAbout();
    if (S.screen === 'contact') renderContact();
  }
  function updateOrderSheetUI() {
    var cont = $('orderContinue');
    if (cont) {
      var ok = canContinue();
      cont.disabled = !ok;
      cont.classList.toggle('disabled', !ok);
      var sp = cont.querySelector('small');
      if (!sp) { sp = document.createElement('small'); cont.appendChild(sp); }
      sp.textContent = ok ? '上次停在了上次的位置' : '还没有上次整理的位置';
    }
    var tNew = document.querySelector('[data-order-tick="new"]');
    var tOld = document.querySelector('[data-order-tick="old"]');
    if (tNew) tNew.classList.toggle('on', S.prefs.order !== 'oldest');
    if (tOld) tOld.classList.toggle('on', S.prefs.order === 'oldest');
  }
  function openOrderSheet(from) {
    S.orderFrom = from === 'settings' ? 'settings' : 'home';
    var cont = $('orderContinue');
    if (cont) cont.classList.toggle('hidden', S.orderFrom === 'settings');
    updateOrderSheetUI();
    if (sheetCtl.order) sheetCtl.order.open();
    else { $('orderSheet').classList.remove('hidden'); syncBack(); }
  }
  function closeOrderSheet() {
    if (sheetCtl.order) sheetCtl.order.close();
    else { $('orderSheet').classList.add('hidden'); syncBack(); }
  }
  function onOrderSheetClick(e) {
    if (e.target.closest('#orderContinue')) {
      if (!canContinue()) return;
      haptic(8);
      closeOrderSheet();
      resumeNormal();
      return;
    }
    var b = e.target.closest('#orderNewest, #orderOldest');
    if (!b) return;
    var order = b.id === 'orderOldest' ? 'oldest' : 'newest';
    S.prefs.order = order;
    savePrefs();
    haptic(8);
    if (S.screen === 'settings') {
      updateOrderSheetUI();
      closeOrderSheet();
      renderSettings();
      toast('默认整理顺序：' + orderLabelOf(order));
      return;
    }
    S.orderFrom = null;
    closeOrderSheet();
    startNormal({ forceOrder: true, order: order });
  }
  function updateLocSwitch() {
    var sw = $('locNetSwitch');
    if (sw) {
      sw.classList.toggle('on', !!S.prefs.locNet);
      sw.setAttribute('aria-checked', S.prefs.locNet ? 'true' : 'false');
    }
    var labels = document.querySelectorAll('[data-loc-label]');
    for (var i = 0; i < labels.length; i++) labels[i].textContent = S.prefs.locNet ? '联网补充' : '离线优先';
  }
  function openLocSheet() {
    updateLocSwitch();
    if (sheetCtl.loc) sheetCtl.loc.open();
    else { $('locSheet').classList.remove('hidden'); syncBack(); }
  }
  function closeLocSheet() {
    if (sheetCtl.loc) sheetCtl.loc.close();
    else { $('locSheet').classList.add('hidden'); syncBack(); }
  }
  function onLocSheetClick(e) {
    if (!e.target.closest('#locNetSwitch')) return;
    S.prefs.locNet = !S.prefs.locNet;
    savePrefs();
    haptic(8);
    updateLocSwitch();
    var top = topDeckAsset();
    if (S.prefs.locNet) {
      S.locTried = {};
      S.locPending = {};
      ensureLocationPerm(function (ok) {
        if (!ok) return;
        var t = topDeckAsset();
        if (t) requestLocation(t);
        refreshLocUIAll();
      });
    }
    toast(S.prefs.locNet ? '已开启联网补充：仅发送拍摄坐标' : '已关闭联网补充，不再发送坐标');
  }
  var TEXT_TITLES = { guide: '使用说明', privacy: '隐私与数据', license: '开源许可', gesture: '手势操作说明' };
  function openTextSheet(key) {
    S.textKey = key || 'guide';
    $('textSheetTitle').textContent = TEXT_TITLES[S.textKey] || '说明';
    var h = '';
    if (S.textKey === 'guide') {
      h = '<div class="text-sheet-body">' +
        '<h3>开始整理</h3><p>首页点「开始整理」，默认从最新开始；长按主按钮可以选「从最新开始 / 从最早开始」。想接着上次的位置，点「继续整理」。</p>' +
        '<h3>上滑、下滑、点按</h3><p>上滑卡片或点「待删」把内容放进 App 待删箱；下滑或点「保留」不再出现在待整理队列；点「归档」移动到系统相册的相册。</p>' +
        '<h3>随机整理</h3><p>点首页「随机整理」，会从仍有待整理内容的月份中随机挑一个月；当前月清完后自动接下一月，全部清完才统一结算。</p>' +
        '<h3>相似内容</h3><p>按照片、视频、截图分开比对，也可以限定时间段。默认只推荐保留一项，不会自动把其余项放进待删箱，需要你确认后才执行。</p>' +
        '<h3>待删箱</h3><p>待删箱里的内容不会直接删除。确认清空时会请求系统把项目移入系统回收站，具体恢复期限以系统回收站显示为准。</p></div>';
    } else if (S.textKey === 'privacy') {
      h = '<div class="text-sheet-body">' +
        '<h3>默认在本机处理</h3><p>照片和视频的读取、整理标记、相似比对都在本机完成；不会上传照片或视频文件。</p>' +
        '<h3>联网补充拍摄地点</h3><p>在「设置 → 整理偏好 → 拍摄地点」中默认关闭。开启后，缺少本地地点信息且照片带有拍摄坐标时，坐标会发送给公开地图反查服务（BigDataCloud，失败时回退 OpenStreetMap Nominatim），用于反查城市与行政区；结果只显示城市和行政区，不显示街道、门牌或经纬度，也不会上传照片本身。关闭后不再发送任何坐标。</p>' +
        '<h3>目前未完成的部分</h3><p>本应用目前没有内置离线行政区数据库；关闭联网补充时不会把照片里的坐标反查成地址，只显示照片中已经带有、可直接读取的地名信息。</p>' +
        '<h3>删除与归档</h3><p>删除由系统回收站执行，具体恢复期限以系统回收站显示为准。归档会把文件移动到系统相册中对应的目录。</p></div>';
    } else if (S.textKey === 'license') {
      h = '<div class="text-sheet-body">' +
        '<h3>本应用</h3><p>遇影（自用版）。界面与整理逻辑为本项目自研。</p>' +
        '<h3>系统能力</h3><p>相册读取与写入使用 Android MediaStore / Photo Picker；联网补充地点的公开数据来自 BigDataCloud 与 OpenStreetMap Nominatim；界面运行在系统 WebView 中。</p>' +
        '<h3>示例素材</h3><p>明信片插画为本项目绘制；测试用示例图片由项目测试脚本生成，不随 APK 打包。</p>' +
        '<h3>字体与图标</h3><p>界面使用系统字体与自绘线性 SVG 图标。</p></div>';
    } else {
      h = '<div class="text-sheet-body">' +
        '<h3>整理卡片</h3><p>左右滑动可以前后翻看，不改变任何决定。上滑待删，下滑保留；也可以点按底部的待删、归档、保留按钮。点照片看全图，点左右区域或横向滑动切换。</p>' +
        '<h3>待删箱与预览</h3><p>待删箱里点缩略图可看大图并恢复；在预览里横滑或点箭头切换，用返回按钮关闭。信息栏点按打开详情，不计数。</p>' +
        '<h3>手势提示</h3><p>整理成功 3 次后，卡片下方的手势提示会自动隐藏。之后可以在这里重新打开。</p>' +
        '<div class="text-actions"><button class="btn" type="button" data-hint-reset="1">重新显示手势提示</button></div></div>';
    }
    $('textSheetBody').innerHTML = h;
    if (sheetCtl.text) sheetCtl.text.open();
    else { $('textSheet').classList.remove('hidden'); syncBack(); }
  }
  function closeTextSheet() {
    if (sheetCtl.text) sheetCtl.text.close();
    else { $('textSheet').classList.add('hidden'); syncBack(); }
  }

  // ---------- settings ----------

  function openSettings() {
    showScreen('settings');
    renderSettings();
  }
  function switchRow(label, key, desc, checked) {
    return '<div class="set-row"><span class="set-main"><b>' + label + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</span>' +
      '<button class="switch' + (checked ? ' on' : '') + '" type="button" role="switch" data-pref-toggle="' + key + '" aria-checked="' + (checked ? 'true' : 'false') + '" aria-label="' + label + '"><i></i></button></div>';
  }
  function renderSettings() {
    var curTheme = S.theme || 'system';
    var html = '';
    html += '<div class="set-group"><div class="set-group-title">外观</div><div class="set-card">' +
      '<button class="set-row set-row-btn" type="button" data-open-theme="1">' +
        '<span class="set-ico">' + icon('sparkles') + '</span>' +
        '<span class="set-main"><b>外观主题</b></span>' +
        '<span class="set-value" data-theme-label="1">' + themeLabelOf(curTheme) + '</span>' + icon('chevron', 'row-chevron') +
      '</button></div></div>';
    html += '<div class="set-group"><div class="set-group-title">整理偏好</div><div class="set-card">' +
      '<button class="set-row set-row-btn" type="button" data-open-order="1">' +
        '<span class="set-ico">' + icon('clock') + '</span>' +
        '<span class="set-main"><b>默认整理顺序</b></span>' +
        '<span class="set-value">' + orderLabelOf(S.prefs.order) + '</span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      '<button class="set-row set-row-btn" type="button" data-open-loc="1">' +
        '<span class="set-ico">' + icon('folder') + '</span>' +
        '<span class="set-main"><b>拍摄地点</b><small>默认离线，不申请实时定位</small></span>' +
        '<span class="set-value" data-loc-label="1">' + (S.prefs.locNet ? '联网补充' : '离线优先') + '</span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      '<button class="set-row set-row-btn" type="button" data-open-deep-settings="1">' +
        '<span class="set-ico">' + icon('broom') + '</span>' +
        '<span class="set-main"><b>深度清理</b><small>灵敏度、识别类别、受保护目录</small></span>' +
        '<span class="set-value">' + deepSensLabel() + '</span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      switchRow('滑动振动反馈', 'vibrate', '', !!S.prefs.vibrate) +
      switchRow('整理时保持屏幕常亮', 'keepAwake', '仅在前台整理卡片时', !!S.prefs.keepAwake) +
      switchRow('显示照片详细信息', 'showInfo', '关闭后隐藏随卡信息栏', !!S.prefs.showInfo) +
      switchRow('实况增量识别', 'liveCache', '默认开启，记住已确认的实况配对，加快下次核对；仅用于展示折叠', !!S.prefs.liveCache) +
      '<button class="set-row set-row-btn" type="button" data-open-text="gesture">' +
        '<span class="set-ico">' + icon('photos') + '</span>' +
        '<span class="set-main"><b>手势操作说明</b></span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      '</div></div>';
    html += '<div class="set-group"><div class="set-group-title">相册与数据</div><div class="set-card">' +
      '<button class="set-row set-row-btn" type="button" id="stPerm">' +
        '<span class="set-ico">' + icon('folder') + '</span>' +
        '<span class="set-main"><b>相册访问权限</b></span>' +
        '<span class="set-value">' + permLabelOf(S.perm) + '</span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      '<button class="set-row set-row-btn" type="button" data-open-stats="settings">' +
        '<span class="set-ico">' + icon('grid') + '</span>' +
        '<span class="set-main"><b>整理统计</b></span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      '<button class="set-row set-row-btn" type="button" id="stRefresh">' +
        '<span class="set-ico">' + icon('restore') + '</span>' +
        '<span class="set-main"><b>刷新相册</b><small>重新读取系统相册</small></span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      '</div></div>';
    html += '<div class="set-group"><div class="set-group-title">关于</div><div class="set-card">' +
      '<button class="set-row set-row-btn" type="button" data-open-about="1">' +
        '<span class="set-ico">' + icon('open') + '</span>' +
        '<span class="set-main"><b>关于本应用</b></span>' +
        '<span class="set-value">v' + esc(getAppVersion()) + '</span>' + icon('chevron', 'row-chevron') +
      '</button>' +
      '<button class="set-row set-row-btn" type="button" data-check-update="1">' +
        '<span class="set-ico">' + icon('restore') + '</span>' +
        '<span class="set-main"><b>检查更新</b><small data-update-msg="1">' + esc(updateHintText()) + '</small></span>' +
        '<span class="set-value" data-update-status="1">' + esc(updateStatusText()) + '</span>' + icon('chevron', 'row-chevron') +
      '</button></div></div>';
    html += '<div class="set-group"><div class="set-group-title">数据管理</div><div class="set-card">' +
      '<button class="set-row set-row-btn danger-row" type="button" id="stReset">' +
        '<span class="set-ico">' + icon('trash') + '</span>' +
        '<span class="set-main"><b>重置本地整理进度</b><small>会清除本地整理记录，不会删除相册中的文件，也不会恢复已删除的文件。</small></span>' + icon('chevron', 'row-chevron') +
      '</button></div></div>';
    $('settingsContent').innerHTML = html;
  }
  function togglePref(key) {
    if (key !== 'vibrate' && key !== 'keepAwake' && key !== 'showInfo' && key !== 'liveCache') return;
    S.prefs[key] = !S.prefs[key];
    if (key === 'liveCache') S.prefs.liveCacheExplicit = true;
    savePrefs();
    haptic(8);
    var btns = document.querySelectorAll('[data-pref-toggle="' + key + '"]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('on', !!S.prefs[key]);
      btns[i].setAttribute('aria-checked', S.prefs[key] ? 'true' : 'false');
    }
    if (key === 'keepAwake') applyKeepAwake();
    if (key === 'showInfo' && (S.screen === 'deck' || S.screen === 'memory')) renderDeck();
    if (key === 'liveCache') {
      syncLiveCachePref();
      S.liveHints = {};
      S.liveCacheToken = 0;
      ensureLoaded({ force: true });
    }
  }
  function onSettingsClick(e) {
    var t;
    if (e.target.closest('[data-open-theme]')) { openThemeSheet(); return; }
    if (e.target.closest('[data-open-order]')) { openOrderSheet('settings'); return; }
    if (e.target.closest('[data-open-loc]')) { openLocSheet(); return; }
    if (e.target.closest('[data-open-deep-settings]')) { openDeepSettings(); return; }
    t = e.target.closest('[data-pref-toggle]');
    if (t) { togglePref(t.getAttribute('data-pref-toggle')); return; }
    t = e.target.closest('[data-open-text]');
    if (t) { openTextSheet(t.getAttribute('data-open-text')); return; }
    t = e.target.closest('[data-open-stats]');
    if (t) { openStatsPage(t.getAttribute('data-open-stats') || 'settings'); return; }
    if (e.target.closest('[data-open-about]')) { openAboutPage(); return; }
    if (e.target.closest('[data-open-contact]')) { openContactPage(); return; }
    if (e.target.closest('[data-check-update]')) { onUpdateCheckClick(); return; }
    if (e.target.closest('#stPerm')) {
      if (S.perm === 'full') openSystemSettings(); else requestPerm();
      return;
    }
    if (e.target.closest('#stRefresh')) { refreshLibrary(); return; }
    if (e.target.closest('#stReset')) { askReset(); return; }
  }
  function askReset() {
    confirmBox('重置本地整理进度？',
      '会清除本地整理记录，不会删除相册中的文件，也不会恢复已删除的文件。主题、偏好设置和权限保持不变。',
      '重置',
      function () {
        var oldState = S.state;
        var keptProtect = {};
        if (oldState && oldState.protect && typeof oldState.protect === 'object') {
          for (var pk in oldState.protect) if (Object.prototype.hasOwnProperty.call(oldState.protect, pk)) keptProtect[pk] = oldState.protect[pk];
        }
        S.state = { keep: {}, trash: {}, filed: {}, gone: {}, goneAway: {}, cleaned: {}, protect: keptProtect, lastTrash: null };
        if (!saveState()) {
          S.state = oldState;
          toast('保存失败，请重试');
          return;
        }
        S.history = [];
        S.filter = { type: 'all', month: null, year: null, album: null };
        S.round = null;
        S.randomMode = false;
        S.deckReset = true;
        S.deckPos = 0;
        S.bp = null;
        persistBp();
        invalidateTrashConfirm();
        recomputeDeck();
        renderDeck();
        renderHome();
        renderTrash();
        if (S.screen === 'stats') renderStats();
        toast('已重置本地进度');
      });
  }
  function refreshLibrary() {
    ensureLoaded({ force: true });
  }
  function applyKeepAwake() {
    var on = !!(S.prefs.keepAwake && S.screen === 'deck' && S.deck && S.deck.length > 0 && !S.cardAnim);
    try { if (window.bridge && window.bridge.setKeepAwake) window.bridge.setKeepAwake(on); } catch (e) {}
  }

  // ---------- stats page ----------

  function openStatsPage(from) {
    S.statsFrom = from === 'settings' ? 'settings' : 'home';
    showScreen('stats', { noPush: true });
    renderStats();
  }
  function statsYearRows() {
    var map = {}, unknown = { total: 0, pending: 0, gone: 0 };
    var lib = libAssets();
    for (var i = 0; i < lib.length; i++) {
      var a = lib[i];
      var mk = monthKey(a.d);
      var key = mk === 'unknown' ? 'unknown' : mk.slice(0, 4);
      if (!map[key]) map[key] = { key: key, months: {}, total: 0, pending: 0, gone: 0 };
      var y = map[key];
      y.total++;
      if (!isProcessed(a)) y.pending++;
      if (mk !== 'unknown') {
        if (!y.months[mk]) y.months[mk] = { total: 0, pending: 0 };
        y.months[mk].total++;
        if (!isProcessed(a)) y.months[mk].pending++;
      }
    }
    return map;
  }
  function renderStats() {
    var box = $('statsContent');
    if (!box) return;
    var st = stats();
    var partial = S.perm === 'partial';
    var html = '';
    if (partial) html += '<div class="stats-partial">' + icon('photos') + '<span>仅统计已授权内容</span></div>';
    if (liveScanNoteText('实况核对中，统计将在核对完成后校准')) html += '<div class="stats-partial">' + icon('clock') + '<span data-live-note="实况核对中，统计将在核对完成后校准">' + liveScanNoteText('实况核对中，统计将在核对完成后校准') + '</span></div>';
    html += '<div class="sx-head">相册概览</div><div class="sx-card">';
    if (!st.total) {
      html += '<div class="stats-empty">还没有可统计的相册内容</div>';
    } else {
      var pPhoto = st.total ? Math.round(st.photos * 1000 / st.total) / 10 : 0;
      var pVideo = st.total ? Math.round(st.videos * 1000 / st.total) / 10 : 0;
      var pShot = st.total ? Math.round(st.screenshots * 1000 / st.total) / 10 : 0;
      html += '<div class="sx-total"><span>全部媒体</span><b>' + fmtNum(st.total) + '</b></div>' +
        '<div class="sx-bar" aria-hidden="true"><i class="photo" style="width:' + pPhoto + '%"></i><i class="video" style="width:' + Math.max(0, 100 - pPhoto) + '%"></i></div>' +
        '<div class="sx-media-row"><i class="sx-dot photo"></i><span class="sx-name">照片</span><span class="sx-num">' + fmtNum(st.photos) + '</span><em>' + pPhoto + '%</em></div>' +
        '<div class="sx-media-row"><i class="sx-dot video"></i><span class="sx-name">视频</span><span class="sx-num">' + fmtNum(st.videos) + '</span><em>' + pVideo + '%</em></div>' +
        '<div class="sx-divider"></div>' +
        '<div class="sx-media-row shot">' + icon('screenshot', 'sx-shot-ico') + '<span class="sx-name">其中截图</span><span class="sx-num">' + fmtNum(st.screenshots) + '</span><em>' + pShot + '%</em></div>';
    }
    html += '</div>';
    html += '<div class="sx-head">整理成果</div><div class="sx-card sx-results">' +
      '<div class="sx-result keep"><span>已保留</span><b>' + fmtNum(st.keep) + '</b></div>' +
      '<div class="sx-result filed"><span>已归档</span><b>' + fmtNum(st.filed) + '</b></div>' +
      '<div class="sx-result trash"><span>待删箱</span><b>' + fmtNum(st.trash) + '</b></div>' +
      '<div class="sx-result gone"><span>已移除</span><b>' + fmtNum(st.gone) + '</b></div>' +
      '</div><p class="sx-note">以上为系统相册当前的真实状态；已移入系统回收站的内容单独计数，不计入已处理比例。</p>';
    var ymap = statsYearRows();
    var doneMonths = 0, pendingMonthsN = 0, totalMonths = 0;
    var ykeys = [];
    for (var yk in ymap) {
      if (yk === 'unknown') continue;
      ykeys.push(yk);
      for (var mk in ymap[yk].months) {
        totalMonths++;
        if (ymap[yk].months[mk].pending > 0) pendingMonthsN++; else doneMonths++;
      }
    }
    ykeys.sort(function (a, b) { return a < b ? 1 : -1; });
    html += '<div class="sx-head">时间整理进度</div><div class="sx-card">';
    html += '<div class="sx-time-head"><div><b>' + fmtNum(doneMonths) + '</b><span>已完成月份</span></div><div><b>' + fmtNum(pendingMonthsN) + '</b><span>还有月份</span></div></div>';
    if (!ykeys.length && !ymap.unknown) {
      html += '<div class="stats-empty">还没有可按时间统计的内容</div>';
    }
    for (var i = 0; i < ykeys.length; i++) {
      var y = ymap[ykeys[i]];
      var mKeys = Object.keys(y.months);
      var done = 0;
      for (var j = 0; j < mKeys.length; j++) if (y.months[mKeys[j]].pending === 0) done++;
      var mpct = mKeys.length ? Math.round(done * 100 / mKeys.length) : 0;
      html += '<div class="stats-year">' +
        '<div class="stats-year-top"><b>' + esc(ykeys[i]) + '</b><span>已完成 ' + done + ' / ' + mKeys.length + ' 个月</span></div>' +
        '<div class="stats-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + mpct + '"><i style="width:' + mpct + '%"></i></div>' +
        '<div class="stats-year-sub">' + fmtNum(y.total) + ' 项 · 仍有 ' + fmtNum(y.pending) + ' 项待整理</div>' +
        '</div>';
    }
    if (ymap.unknown && ymap.unknown.total) {
      html += '<div class="stats-year"><div class="stats-year-top"><b>日期未知</b><span>' + fmtNum(ymap.unknown.total) + ' 项</span></div>' +
        '<div class="stats-year-sub">仍有 ' + fmtNum(ymap.unknown.pending) + ' 项待整理（不参与随机月份）</div></div>';
    }
    html += '</div>';
    html += '<p class="sx-note">已完成月份按系统相册中仍有媒体内容的月份去重计算，没有内容的空月不计入完成。</p>';
    box.innerHTML = html;
  }

  // ---------- about page ----------

  function openAboutPage() {
    showScreen('about', { noPush: true });
    renderAbout();
  }
  function renderAbout() {
    var box = $('aboutContent');
    if (!box) return;
    box.innerHTML = '<div class="about-hero">' +
      '<img class="about-icon" src="app-icon.png" alt="遇影图标">' +
      '<h2>遇影</h2><p class="about-ver">版本 v' + esc(getAppVersion()) + '</p>' +
      '<div class="about-actions" role="group" aria-label="联系与更新">' +
        '<button class="about-action" type="button" data-about-action="contact" aria-label="反馈建议" title="反馈建议">' + icon('mail') + '</button>' +
        '<button class="about-action" type="button" data-about-action="github" aria-label="GitHub 项目主页" title="GitHub 项目主页">' + icon('github') + '</button>' +
        '<button class="about-action" type="button" data-about-action="update" aria-label="检查更新" title="检查更新">' + icon('cloud-down') + '</button>' +
      '</div>' +
      '<p class="about-quote">每一张照片，都曾是值得按下快门的瞬间。</p>' +
      '</div>' +
      '<div class="set-card about-links">' +
      '<button class="set-row set-row-btn" type="button" data-about-open="guide"><span class="set-ico">' + icon('book') + '</span><span class="set-main"><b>使用说明</b></span>' + icon('chevron', 'row-chevron') + '</button>' +
      '<button class="set-row set-row-btn" type="button" data-about-open="privacy"><span class="set-ico">' + icon('shield') + '</span><span class="set-main"><b>隐私与数据</b></span>' + icon('chevron', 'row-chevron') + '</button>' +
      '<button class="set-row set-row-btn" type="button" data-about-open="license"><span class="set-ico">' + icon('code') + '</span><span class="set-main"><b>开源许可</b></span>' + icon('chevron', 'row-chevron') + '</button>' +
      '<button class="set-row set-row-btn" type="button" data-open-contact="1"><span class="set-ico">' + icon('mail') + '</span><span class="set-main"><b>联系作者</b><small>反馈建议 · 鼓励一下作者</small></span>' + icon('chevron', 'row-chevron') + '</button>' +
      '</div>';
  }
  function onAboutClick(e) {
    var a = e.target.closest('[data-about-action]');
    if (a) {
      var act = a.getAttribute('data-about-action');
      if (act === 'contact') { openContactPage('about'); return; }
      if (act === 'github') { openProjectPage(); return; }
      if (act === 'update') { onUpdateCheckClick(); return; }
    }
    var b = e.target.closest('[data-about-open]');
    if (b) openTextSheet(b.getAttribute('data-about-open'));
    var c = e.target.closest('[data-open-contact]');
    if (c) openContactPage('about');
  }

  // ---------- contact author page ----------

  var PROJECT_URL = 'https://github.com/woodennelly-pixel/album-cleaner';
  function openProjectPage() {
    haptic(6);
    if (window.bridge && typeof window.bridge.openExternalUrl === 'function') {
      try { window.bridge.openExternalUrl(PROJECT_URL); return; } catch (e) {}
    }
    toast('无法打开链接，请稍后重试');
  }

  var CONTACT_EMAIL = 'woodennelly@gmail.com';
  function openContactPage(from) {
    S.contactFrom = from === 'about' ? 'about' : 'settings';
    showScreen('contact', { noPush: true });
    renderContact();
  }
  function renderContact() {
    var box = $('contactContent');
    if (!box) return;
    box.innerHTML =
      '<div class="contact-card">' +
        '<div class="contact-head">' + icon('mail', 'contact-ico') +
          '<div><h3>反馈建议</h3><p>Bug 反馈 · 功能建议</p></div>' +
        '</div>' +
        '<p class="contact-text">使用遇影时遇到 Bug，或者有想增加的新功能，欢迎把 <b>Bug 截图</b>和<b>详细故障情况</b>，或建议的具体内容发到作者邮箱：</p>' +
        '<div class="contact-mail">' +
          '<b>' + CONTACT_EMAIL + '</b>' +
          '<button class="btn primary contact-copy" type="button" data-contact-copy="1">复制邮箱</button>' +
        '</div>' +
        '<p class="contact-tip">反馈 Bug 时，请尽量说明在哪个页面、做了什么操作、出现了什么情况；功能建议可以写写想解决什么问题、平时怎么用。</p>' +
      '</div>' +
      '<div class="contact-card contact-donate">' +
        '<div class="contact-head">' + icon('heart', 'contact-ico') +
          '<div><h3>鼓励一下作者</h3><p>感谢你的支持</p></div>' +
        '</div>' +
        '<p class="contact-text">如果遇影帮到了你，欢迎扫码鼓励一下作者。</p>' +
        '<div class="contact-qr"><img src="alipay-qr.png" alt="作者支付宝收款二维码" width="220" height="220"></div>' +
        '<p class="contact-qr-cap">支付宝扫码</p>' +
      '</div>';
  }
  function copyContactEmail() {
    var email = CONTACT_EMAIL;
    try {
      if (window.bridge && window.bridge.copyText) {
        var copied = window.bridge.copyText(email);
        if (copied !== false) {
          haptic(8);
          toast('邮箱已复制');
          return;
        }
      }
    } catch (e) {}
    try {
      var ta = document.createElement('textarea');
      ta.value = email;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      toast(ok ? '邮箱已复制' : '请长按邮箱地址复制');
    } catch (e2) {
      toast('请长按邮箱地址复制');
    }
  }
  function onContactClick(e) {
    if (e.target.closest('[data-contact-copy]')) copyContactEmail();
  }

  // ---------- info sheet & range info ----------

  function infoRowsHtml(a) {
    var rows = [];
    rows.push(['文件名', a.n || '未命名']);
    rows.push(['类型', a.t === 'v' ? '视频' : (a.sc ? '截图' : '照片')]);
    if (isLiveAsset(a)) rows.push(['实况', liveInfoUncertain(a) ? '动态照片（待确认）' : '动态照片']);
    var companion = (a.t === 'i') ? liveCompanionOf(a) : null;
    if (companion) rows.push(['实况附片', (companion.n || '视频') + ' · ' + fmtSize(companion.s)]);
    rows.push(['时间', a.d ? dateTimeLabel(a.d) : '日期未知']);
    if (a.w && a.h) rows.push(['分辨率', a.w + ' × ' + a.h]);
    if (a.s != null) rows.push(['大小', fmtSize(a.s)]);
    if (a.t === 'v' && a.du) rows.push(['时长', fmtDur(a.du)]);
    rows.push(['相册', albumLabel(albumKeyOf(a))]);
    var storyEligibleFlag = storyEligible(a);
    var loc = locCached(a);
    var locText;
    if (loc) locText = loc;
    else if (!S.prefs || !S.prefs.locNet) locText = '未开启联网补充';
    else if (S.locPermOk === false) locText = '未授权读取照片位置';
    else if (S.locPending && S.locPending[a.id]) locText = '查询中…';
    else locText = '未查到';
    rows.push(['地点', locText]);
    var h = '<div class="info-list">';
    for (var i = 0; i < rows.length; i++) {
      h += '<div class="info-row"><span>' + rows[i][0] + '</span><b>' + esc(String(rows[i][1])) + '</b></div>';
    }
    h += '</div>';
    if (companion) h += '<button type="button" class="btn block info-live-btn" id="infoLiveCompanion">查看实况附片</button>';
    if (storyEligibleFlag) h += '<div class="info-row info-story-row"><span>照片故事</span><button type="button" class="btn small" data-info-story="' + a.id + '">写故事 / 看故事</button></div>';
    return h;
  }
  function renderInfoSheet(a) {
    if (!a) return;
    if (S.infoCustom) { renderRangeInfoBody(); return; }
    $('infoTitle').textContent = a.t === 'v' ? '视频信息' : (a.sc ? '截图信息' : '照片信息');
    $('infoBody').innerHTML = infoRowsHtml(a);
    var liveBtn = $('infoLiveCompanion');
    if (liveBtn) liveBtn.addEventListener('click', function () { openLiveCompanion(a); });
  }
  function openInfoSheet(a) {
    if (!a) return;
    S.infoCustom = false;
    S.infoTarget = a;
    renderInfoSheet(a);
    if (sheetCtl.info) sheetCtl.info.open();
    else { $('infoSheet').classList.remove('hidden'); syncBack(); }
    requestLocation(a, true);
  }
  function renderRangeInfoBody() {
    var f = normalizeFilter(S.filter);
    var init = S.round ? (S.round.initialIds ? S.round.initialIds.length : 0) : 0;
    var handled = S.round ? (S.round.handled || 0) : 0;
    var left = S.deck ? S.deck.length : 0;
    var pct = init ? Math.round(handled * 100 / init) : 0;
    $('infoTitle').textContent = '本次整理';
    $('infoBody').innerHTML = '<div class="info-list">' +
      '<div class="info-row"><span>范围</span><b>' + esc(scopeTitle(f)) + '</b></div>' +
      '<div class="info-row"><span>本次已整理</span><b>' + fmtNum(handled) + ' 项</b></div>' +
      '<div class="info-row"><span>当前范围剩余</span><b>' + fmtNum(left) + ' 项</b></div>' +
      '<div class="info-row"><span>范围总数</span><b>' + fmtNum(init) + ' 项</b></div>' +
      '<div class="info-row"><span>进度</span><b>' + pct + '%</b></div>' +
      '</div><div class="range-mini-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>';
  }
  function openRangeInfo() {
    S.infoCustom = true;
    S.infoTarget = null;
    renderRangeInfoBody();
    if (sheetCtl.info) sheetCtl.info.open();
    else { $('infoSheet').classList.remove('hidden'); syncBack(); }
  }
  function closeInfoSheet() {
    if (sheetCtl.info) sheetCtl.info.close();
    else { $('infoSheet').classList.add('hidden'); syncBack(); }
    S.infoTarget = null;
    S.infoCustom = false;
  }

  // ---------- 照片故事（仅本地私有文字） ----------

  var STORY_MAX_CHARS = 500;
  var STORY_MAX_BYTES = 2000;
  function storySupported() {
    return !!(window.bridge && typeof window.bridge.storyRequest === 'function');
  }
  function storyEligible(a) {
    if (!storySupported()) return false;
    if (!a || a.t !== 'i') return false;
    if (isCompanionVideo(a)) return false;
    if (!validAccessible(a)) return false;
    if (S.state && S.state.trash && S.state.trash[a.id]) return false;
    if (S.state && S.state.gone && S.state.gone[a.id]) return false;
    return true;
  }

  function storyIdentityOf(a) {
    return {
      vol: String(a && a.vol || ''),
      p: String(a && a.p || ''),
      n: String(a && a.n || ''),
      s: Number(a && a.s || 0),
      d: Number(a && a.d || 0)
    };
  }

  function storyReqId() {
    S.story.reqSeq = (S.story.reqSeq || 0) + 1;
    return 'st' + S.story.reqSeq + '-' + Date.now();
  }

  function storyNormalizeText(raw) {
    var v = String(raw == null ? '' : raw);
    return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  }

  function storyUtf8Bytes(text) {
    try {
      if (window.TextEncoder) return new TextEncoder().encode(text).length;
    } catch (e) {}
    return unescape(encodeURIComponent(text)).length;
  }

  function storyMeasure(raw) {
    var text = storyNormalizeText(raw);
    var chars = Array.from(text).length;
    var bytes = storyUtf8Bytes(text);
    return {
      text: text,
      chars: chars,
      bytes: bytes,
      overChars: chars > STORY_MAX_CHARS,
      overBytes: bytes > STORY_MAX_BYTES
    };
  }

  function updateStoryCount() {
    var el = $('storyCount');
    var input = storyInputEl();
    if (!el) return;
    var m = storyMeasure(input ? input.value : '');
    el.textContent = m.chars + '/' + STORY_MAX_CHARS;
    el.classList.toggle('err', m.overChars || m.overBytes);
  }

  function setStoryState(text) {
    var el = $('storyState');
    if (el) el.textContent = text || '';
  }

  function setStoryMsg(text, kind) {
    var el = $('storyMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'story-msg' + (kind === 'err' ? ' err' : (kind === 'ok' ? ' ok' : ''));
  }

  function storyInputEl() { return $('storyInput'); }

  function updateStoryDirty() {
    var st = S.story;
    if (!st.open || !st.loadedOk || st.loading || st.saving || st.deleting) return;
    var input = storyInputEl();
    if (!input) return;
    var clean = storyNormalizeText(input.value);
    if (clean !== input.value) input.value = clean;
    var m = storyMeasure(input.value);
    updateStoryCount();
    if (m.overChars) setStoryMsg('故事最多 ' + STORY_MAX_CHARS + ' 个字，当前 ' + m.chars + ' 字，请删减后再保存。', 'err');
    else if (m.overBytes) setStoryMsg('故事最多 ' + STORY_MAX_BYTES + ' 字节，当前 ' + m.bytes + ' 字节，请删减后再保存。', 'err');
    else if (input.value !== st.original) setStoryMsg('有未保存的修改', '');
    else setStoryMsg('', '');
    updateStoryButtons();
  }

  function updateStoryButtons() {
    var st = S.story;
    var saveBtn = $('storySaveBtn'), delBtn = $('storyDeleteBtn'), cancelBtn = $('storyCancelBtn'), closeBtn = $('storyCloseBtn');
    var input = storyInputEl();
    var ready = st.open && st.loadedOk && !st.loading;
    var m = input ? storyMeasure(input.value) : null;
    var over = !!(m && (m.overChars || m.overBytes));
    var empty = !(m && m.text.trim());
    var unchanged = !!(m && st.exists && st.loadedOk && m.text === st.original);
    if (saveBtn) {
      saveBtn.disabled = !ready || st.saving || st.deleting || over || empty || unchanged;
      saveBtn.textContent = st.saving ? '保存中…' : '保存';
    }
    if (delBtn) {
      delBtn.classList.toggle('hidden', !(st.open && st.exists && st.loadedOk));
      delBtn.disabled = st.saving || st.deleting || st.loading;
      delBtn.textContent = st.deleting ? '删除中…' : '删除故事';
    }
    if (cancelBtn) cancelBtn.disabled = st.saving || st.deleting;
    if (closeBtn) closeBtn.disabled = st.saving || st.deleting;
    if (input) {
      input.disabled = !st.open || !st.loadedOk || st.loading || st.saving || st.deleting;
      input.readOnly = st.saving || st.deleting;
    }
  }

  function storyCall(payload) {
    var st = S.story;
    try {
      if (!window.bridge || typeof window.bridge.storyRequest !== 'function') throw new Error('missing');
      window.bridge.storyRequest(JSON.stringify(payload));
    } catch (e) {
      if (window.onStoryResult) window.onStoryResult(JSON.stringify({
        reqId: payload.reqId, op: payload.op, gen: payload.gen, id: payload.id, ok: false,
        status: 'error', message: '当前版本不支持故事存储'
      }));
    }
  }

  function openStoryEditor(a) {
    if (S.story.open) return;
    if (!storyEligible(a)) { toast('仅普通照片可以写故事'); return; }
    var st = S.story;
    var ident = storyIdentityOf(a);
    st.open = true;
    st.gen = (st.gen || 0) + 1;
    st.targetId = a.id;
    st.target = a;
    st.identity = ident;
    st.original = '';
    st.rev = 0;
    st.exists = false;
    st.loading = true;
    st.loadedOk = false;
    st.saving = false;
    st.deleting = false;
    st.saveText = '';
    st.rid = '';
    st.proof = '';
    st.getMode = '';
    st.refreshDraft = '';
    st.op = 'get';
    st.reqId = storyReqId();
    var thumb = $('storyThumb');
    if (thumb) thumb.src = previewThumbUrl(a);
    var nameEl = $('storyTargetName');
    if (nameEl) nameEl.textContent = a.n || '未命名';
    var subEl = $('storyTargetSub');
    if (subEl) subEl.textContent = (a.d ? dateTimeLabel(a.d) : '日期未知') + ' · ' + fmtSize(a.s);
    var input = storyInputEl();
    if (input) { input.value = ''; input.disabled = true; input.readOnly = false; }
    updateStoryCount();
    setStoryState('正在读取已保存的故事…');
    setStoryMsg('', '');
    updateStoryButtons();
    var sheet = $('storySheet');
    if (sheet) sheet.classList.remove('hidden');
    syncBack();
    var payload = {
      reqId: st.reqId, op: 'get', gen: st.gen, id: a.id,
      vol: ident.vol, p: ident.p, n: ident.n, s: ident.s, d: ident.d
    };
    storyCall(payload);
  }

  function finishStoryClose() {
    var st = S.story;
    if (!st) return;
    st.open = false;
    st.gen = (st.gen || 0) + 1;
    st.reqId = '';
    st.op = '';
    st.targetId = 0;
    st.target = null;
    st.identity = null;
    st.original = '';
    st.rev = 0;
    st.exists = false;
    st.loading = false;
    st.loadedOk = false;
    st.saving = false;
    st.deleting = false;
    st.saveText = '';
    st.rid = '';
    st.proof = '';
    st.getMode = '';
    st.refreshDraft = '';
    var sheet = $('storySheet');
    if (sheet) sheet.classList.add('hidden');
    var input = storyInputEl();
    if (input) { input.value = ''; input.disabled = true; input.readOnly = false; }
    updateStoryCount();
    setStoryState('');
    setStoryMsg('', '');
    syncBack();
    if (S.liveScanDone && !S.liveScanSettled) scheduleLiveScanRefresh(S.liveScanGen);
  }

  function forceCloseStory() {
    if (S.confirmKind === 'story-discard' || S.confirmKind === 'story-delete' || S.confirmKind === 'story-conflict') closeConfirm();
    if (S.story && S.story.open) finishStoryClose();
  }

  function requestCloseStory() {
    var st = S.story;
    if (!st || !st.open) return;
    if (st.saving || st.deleting) return;
    if (st.loading) { finishStoryClose(); return; }
    var input = storyInputEl();
    if (input && input.value !== st.original) {
      confirmBox('还没保存这段故事', '关闭后这次修改会丢失。', '放弃修改', function () {
        finishStoryClose();
      }, 'story-discard', null, '继续编辑');
      return;
    }
    finishStoryClose();
  }

  function refreshStorySession(keepDraft) {
    var st = S.story;
    if (!st || !st.open || st.loading || st.saving || st.deleting || !st.identity) return;
    var input = storyInputEl();
    st.getMode = keepDraft ? 'keep' : 'replace';
    st.refreshDraft = keepDraft && input ? input.value : '';
    st.proof = '';
    st.rid = '';
    st.loading = true;
    st.loadedOk = false;
    st.op = 'get';
    st.reqId = storyReqId();
    updateStoryButtons();
    setStoryState('正在读取最新内容…');
    setStoryMsg('', '');
    storyCall({
      reqId: st.reqId, op: 'get', gen: st.gen, id: st.targetId,
      vol: st.identity.vol, p: st.identity.p, n: st.identity.n, s: st.identity.s, d: st.identity.d
    });
  }

  function saveStory() {
    var st = S.story;
    if (!st || !st.open || st.loading || st.saving || st.deleting || !st.loadedOk) return;
    var input = storyInputEl();
    if (!input) return;
    var m = storyMeasure(input.value);
    updateStoryCount();
    if (!m.text.trim()) {
      setStoryMsg(st.exists ? '故事内容不能为空；要删除请用「删除故事」。' : '先写一点内容再保存。', 'err');
      return;
    }
    if (m.overChars) {
      setStoryMsg('故事最多 ' + STORY_MAX_CHARS + ' 个字，当前 ' + m.chars + ' 字，请删减后再保存。', 'err');
      updateStoryButtons();
      return;
    }
    if (m.overBytes) {
      setStoryMsg('故事最多 ' + STORY_MAX_BYTES + ' 字节，当前 ' + m.bytes + ' 字节，请删减后再保存。', 'err');
      updateStoryButtons();
      return;
    }
    if (!st.rid || !st.proof) {
      setStoryMsg('故事会话已失效，请关闭后重新打开。', 'err');
      return;
    }
    st.saveText = m.text;
    st.saving = true;
    st.op = 'save';
    st.reqId = storyReqId();
    updateStoryButtons();
    setStoryMsg('正在保存…', '');
    storyCall({
      reqId: st.reqId, op: 'save', gen: st.gen, id: st.targetId,
      vol: st.identity.vol, p: st.identity.p, n: st.identity.n, s: st.identity.s, d: st.identity.d,
      expectedRev: st.rev, rid: st.rid, proof: st.proof, text: m.text
    });
  }

  function deleteStoryNow() {
    var st = S.story;
    if (!st || !st.open || !st.exists || st.loading || st.saving || st.deleting) return;
    if (!st.rid || !st.proof) {
      setStoryMsg('故事会话已失效，请关闭后重新打开。', 'err');
      return;
    }
    st.deleting = true;
    st.op = 'delete';
    st.reqId = storyReqId();
    updateStoryButtons();
    setStoryMsg('正在删除…', '');
    storyCall({
      reqId: st.reqId, op: 'delete', gen: st.gen, id: st.targetId,
      vol: st.identity.vol, p: st.identity.p, n: st.identity.n, s: st.identity.s, d: st.identity.d,
      expectedRev: st.rev, rid: st.rid, proof: st.proof
    });
  }

  function askDeleteStory() {
    var st = S.story;
    if (!st || !st.open || !st.exists || st.loading || st.saving || st.deleting) return;
    confirmBox('删除这段故事？', '只删除这段文字，照片会保留。删除后无法恢复。', '删除故事', function () {
      deleteStoryNow();
    }, 'story-delete', function () {
      var input = storyInputEl();
      if (input && !input.disabled) { try { input.focus(); } catch (e) {} }
    });
  }

  window.onStoryResult = function (raw) {
    var st = S.story;
    if (!st || !st.open) return;
    var res;
    try { res = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
    if (!res) return;
    if (String(res.reqId || '') !== String(st.reqId || '')) return;
    if (Number(res.gen) !== Number(st.gen)) return;
    if (Number(res.id) !== Number(st.targetId)) return;
    if (String(res.op || '') !== String(st.op || '')) return;
    var op = st.op;
    st.reqId = '';
    var input = storyInputEl();
    if (!res.ok) {
      var msg = res.message || '操作失败，请重试';
      if (op === 'get') {
        st.loading = false;
        st.loadedOk = false;
        st.getMode = '';
        st.refreshDraft = '';
        setStoryState('');
        setStoryMsg(msg + '。请关闭后重新打开。', 'err');
        updateStoryButtons();
        return;
      }
      if (op === 'save') {
        st.saving = false;
        if (res.status === 'conflict' && Number(res.rev) > 0) {
          setStoryMsg(res.message || '故事已在其他窗口更新', 'err');
          updateStoryButtons();
          var cGen = st.gen;
          var cTarget = st.targetId;
          confirmBox('故事已在其他窗口更新', '载入最新会替换当前草稿；选择保留我的草稿后，再次保存将覆盖最新内容。', '载入最新', function () {
            if (!S.story || !S.story.open || S.story.gen !== cGen || S.story.targetId !== cTarget) return;
            refreshStorySession(false);
          }, 'story-conflict', function () {
            if (!S.story || !S.story.open || S.story.gen !== cGen || S.story.targetId !== cTarget) return;
            refreshStorySession(true);
          }, '保留我的草稿');
          return;
        }
        if (res.status === 'stale' || res.status === 'identity_changed') {
          st.loadedOk = false;
          st.rid = '';
          st.proof = '';
          setStoryMsg(msg + '。请关闭后重新打开。', 'err');
        } else {
          setStoryMsg(msg, 'err');
        }
        updateStoryButtons();
        return;
      }
      if (op === 'delete') {
        st.deleting = false;
        setStoryMsg(msg, 'err');
        updateStoryButtons();
        return;
      }
      updateStoryButtons();
      return;
    }
    if (op === 'get') {
      var gotMode = st.getMode || '';
      st.loading = false;
      if ((res.status === 'stored' || res.status === 'empty') && res.rid && res.proof) {
        st.rid = String(res.rid);
        st.proof = String(res.proof);
        st.loadedOk = true;
        if (gotMode === 'keep') {
          var keep = st.refreshDraft != null ? st.refreshDraft : '';
          st.exists = res.status === 'stored';
          st.rev = res.status === 'stored' ? (Number(res.rev) || 0) : 0;
          st.original = res.status === 'stored' ? String(res.text == null ? '' : res.text) : '';
          if (input) input.value = keep;
          updateStoryCount();
          setStoryState(st.exists ? '已保存的故事' : '还没有故事，写下第一句吧。');
          setStoryMsg(st.exists ? '已载入最新版本；已保留你的草稿，再次保存将覆盖最新故事。' : '最新故事为空；已保留你的草稿。', 'ok');
        } else {
          if (res.status === 'stored') {
            st.exists = true;
            st.rev = Number(res.rev) || 0;
            st.original = String(res.text == null ? '' : res.text);
            if (input) input.value = st.original;
            updateStoryCount();
            setStoryState('已保存的故事');
            setStoryMsg(gotMode === 'replace' ? '已载入最新内容' : '', gotMode === 'replace' ? 'ok' : '');
          } else {
            st.exists = false;
            st.rev = 0;
            st.original = '';
            if (input) input.value = '';
            updateStoryCount();
            setStoryState('还没有故事，写下第一句吧。');
            setStoryMsg(gotMode === 'replace' ? '已载入最新内容' : '', gotMode === 'replace' ? 'ok' : '');
          }
        }
        st.getMode = '';
        st.refreshDraft = '';
        updateStoryButtons();
        if (input) { try { input.focus(); } catch (e) {} }
        syncBack();
        return;
      }
      st.loadedOk = false;
      st.getMode = '';
      st.refreshDraft = '';
      setStoryState('');
      setStoryMsg(res.status === 'error' ? (res.message || '读取故事失败，请关闭后重新打开') : '故事会话凭据无效，请关闭后重新打开。', 'err');
      updateStoryButtons();
      return;
    }
    if (op === 'save') {
      st.saving = false;
      if (res.rid && res.proof) {
        st.rid = String(res.rid);
        st.proof = String(res.proof);
      }
      st.loadedOk = true;
      st.exists = true;
      st.rev = Number(res.rev) || st.rev;
      st.original = String(res.text == null ? st.saveText : res.text);
      if (input) input.value = st.original;
      updateStoryCount();
      setStoryState('已保存的故事');
      setStoryMsg('已保存', 'ok');
      updateStoryButtons();
      syncBack();
      return;
    }
    if (op === 'delete') {
      st.deleting = false;
      if (res.status === 'deleted' || res.status === 'empty') {
        finishStoryClose();
        toast('故事已删除，照片已保留');
      } else {
        setStoryMsg(res.message || '删除失败，请重试', 'err');
        updateStoryButtons();
      }
      return;
    }
  };

  // ---------- memory: today set consistency (P2-06) ----------

  function openMemory(mode) {
    S.memory.drag = null;
    S.memory.shownId = 0;
    S.memory.viewId = (S.memory.viewId || 0) + 1;
    S.memory.mode = mode === 'today' ? 'today' : 'random';
    S.memory.idx = 0;
    S.memory.cleared = false;
    if (S.memory.mode === 'random') {
      var a = pickRandomOldAsset();
      S.memory.list = a ? [a] : [];
      if (a) { S.memory.lastId = a.id; haptic(8); } else S.memory.cleared = true;
    } else {
      var allToday = todayMemories();
      S.memory.docList = allToday.filter(function (x) { return !isProcessed(x) && !isFoldedForDisplay(x); });
      S.memory.list = S.memory.docList.slice();
      if (!S.memory.list.length) S.memory.cleared = allToday.length > 0;
    }
    showScreen('memory');
    renderMemory();
  }

  // ---------- data loading (P2-07) ----------

  function renderAllAfterLoad() {
    updatePermBanner();
    renderDeck();
    if (S.screen === 'home') renderHome();
    if (S.screen === 'albums') renderAlbumsPage();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'settings') renderSettings();
    if (S.screen === 'similar') renderSimilar();
    if (S.screen === 'memory') renderMemory();
    if (S.screen === 'color') renderColorPage();
    if (S.screen === 'stats') renderStats();
    if (S.screen === 'about') renderAbout();
    if (S.screen === 'contact') renderContact();
    updateTabbar();
    updateHeader();
    applyKeepAwake();
  }
  function revalidateOverlays() {
    var pv = $('preview');
    if (pv && !pv.classList.contains('hidden')) {
      var pa = S.previewAsset;
      if (!pa || !S.byId[pa.id] || !validAccessible(pa)) closePreview();
      else {
        S.previewList = (S.previewList || []).filter(function (x) { return x && S.byId[x.id] && validAccessible(x); });
        if (S.previewIndex >= S.previewList.length) S.previewIndex = Math.max(0, S.previewList.length - 1);
        if (S.previewList.length) { S.previewAsset = S.previewList[S.previewIndex]; fillPreview(S.previewAsset); }
        else closePreview();
      }
    }
    if (S.infoTarget && !S.byId[S.infoTarget.id]) { closeInfoSheet(); }
    if (S.albumTarget && !S.byId[S.albumTarget.id]) { closeAlbumSheet(); }
    if (S.screen === 'memory') {
      S.memory.list = (S.memory.list || []).filter(function (x) { return x && S.byId[x.id] && validAccessible(x); });
      renderMemory();
    }
  }
  function ensureLoaded(opts) {
    invalidateTrashConfirm();
    opts = opts || {};
    var force = !!opts.force;
    if (!force && S.loaded && S.loadedPerm === S.perm && !S.loadError && !S.stale) {
      recomputeDeck();
      renderAllAfterLoad();
      return;
    }
    if (S.loadingNow) { S.reloadQueued = true; return; }
    S.loadingNow = true;
    var hadOld = S.loaded && S.loadedPerm === S.perm && S.assets.length > 0;
    S.loadError = false;
    if (force){ S.loaded = false; }
    $('loading').classList.remove('hidden');
    if (S.screen === 'home') renderHome();
    setTimeout(function () {
      var raw = null, failed = false;
      syncLiveCachePref();
      try {
        raw = window.bridge.loadAssets();
        if (raw == null) failed = true;
      } catch (e) { failed = true; }
      var list = null;
      if (!failed) {
        try {
          list = JSON.parse(raw);
          if (!list || Object.prototype.toString.call(list) !== '[object Array]') failed = true;
        } catch (e) { failed = true; }
      }
      S.loadingNow = false;
      $('loading').classList.add('hidden');
      if (failed) {
        if (hadOld) {
          S.loaded = true;
          S.loadedPerm = S.perm;
          S.stale = true;
          S.loadError = true;
          toast('读取相册失败，已保留上次结果');
        } else {
          S.assets = [];
          indexAssets();
          S.loaded = true;
          S.loadedPerm = S.perm;
          S.loadError = true;
          S.stale = false;
          recomputeDeck();
          toast('读取相册失败，请重试');
          startLiveScan();
        }
        renderAllAfterLoad();
        if (S.reloadQueued) { S.reloadQueued = false; ensureLoaded({ force: true }); }
        return;
      }
      // dedupe by id
      var seen = {}, uniq = [];
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if (!a || a.id == null) continue;
        var id = a.id;
        if (seen[id]) continue;
        seen[id] = true;
        uniq.push(a);
      }
      S.assets = uniq;
      indexAssets();
      // gone reconciliation (P2-02)
      S.state.gone = S.state.gone || {};
      S.state.goneAway = S.state.goneAway || {};
      var gk, changed = false;
      for (gk in S.state.gone) {
        if (!S.state.gone[gk]) continue;
        var gid = parseInt(gk, 10);
        if (S.byId[gid]) {
          if (S.state.goneAway[gk]) { delete S.state.gone[gk]; delete S.state.goneAway[gk]; changed = true; }
        } else {
          if (!S.state.goneAway[gk]) { S.state.goneAway[gk] = true; changed = true; }
        }
      }
      for (gk in S.state.goneAway) {
        if (!S.state.gone[gk]) { delete S.state.goneAway[gk]; changed = true; }
      }
      S.loaded = true;
      S.loadedPerm = S.perm;
      S.loadError = false;
      S.stale = false;
      // cancel/invalidate in-flight similar tasks
      S.simTask++;
      stopSimWorker();
      if (S.similar.status === 'scanning') { try { window.bridge.cancelSimilarScan(); } catch (e) {} }
      S.similar.status = 'idle';
      resetSimilarResults();
      startLiveScan();
      recomputeDeck();
      saveState();
      renderAllAfterLoad();
      revalidateOverlays();
      if (changed) saveState();
      if (S.reloadQueued) { S.reloadQueued = false; ensureLoaded({ force: true }); }
    }, 30);
  }

  // ---------- permission changes (P1-03) ----------

  function dropTransientForPermChange() {
    S.simTask++;
    if (S.sliderDrag) sliderCancelDrag();
    stopSimWorker();
    if (S.similar.status === 'scanning') { try { window.bridge.cancelSimilarScan(); } catch (e) {} }
    S.similar.status = 'idle';
    resetSimilarResults();
    if (S.story && S.story.open) forceCloseStory();
    closePreview();
    S.previewOverride = null;
    if (S.infoTarget || sheetCtl.info && sheetCtl.info.isOpen()) { closeInfoSheet(); }
    if (S.albumTarget || sheetCtl.album && sheetCtl.album.isOpen()) { closeAlbumSheet(); }
    S.infoTarget = null; S.infoCustom = false; S.albumTarget = null;
    S.memory.list = []; S.memory.docList = []; S.memory.cleared = false;
    S.similar.entries = [];
  }
  window.onPermission = function (perm) {
    invalidatePurgeConfirm();
    invalidateTrashConfirm();
    if (S.postcard && (S.postcard.open || sheetVisible('postcardSheet'))) postcardCloseNow();
    S.perm = perm || 'none';
    dropTransientForPermChange();
    S.assets = [];
    indexAssets();
    if (S.perm === 'none') {
      showAuth();
      S.loaded = true;
      S.loadedPerm = 'none';
      S.loadError = false;
      S.stale = false;
      recomputeDeck();
      renderAllAfterLoad();
      revalidateOverlays();
      syncBack();
      toast('未获得相册访问权限');
    } else {
      hideAuth();
      S.loaded = false;
      S.loadedPerm = null;
      S.loadError = false;
      S.stale = false;
      recomputeDeck();
      renderDeck();
      updatePermBanner();
      ensureLoaded({ force: true });
      maybeAskLocPerm();
      syncBack();
    }
  };

  // ---------- app lifecycle ----------

  function postcardBridgeReady() {
    return !!(window.bridge && typeof window.bridge.postcardPrepare === 'function'
      && typeof window.bridge.postcardShare === 'function' && typeof window.bridge.postcardCancel === 'function');
  }
  function postcardIdentityOf(a) {
    return { vol: String(a && a.vol || ''), p: String(a && a.p || ''), n: String(a && a.n || ''),
      s: Number(a && a.s || 0), d: Number(a && a.d || 0),
      t: String(a && a.t == null ? '' : a.t), m: String(a && a.m || '') };
  }
  function postcardSnapshotOf(a) {
    var id = postcardIdentityOf(a);
    id.id = Number(a && a.id || 0);
    return id;
  }
  function postcardSameSnapshot(a, snap) {
    if (!a || !snap) return false;
    if (Number(a.id) !== Number(snap.id)) return false;
    var cur = postcardIdentityOf(a);
    return cur.vol === snap.vol && cur.p === snap.p && cur.n === snap.n && cur.s === snap.s
      && cur.d === snap.d && cur.t === snap.t && cur.m === snap.m;
  }
  function postcardStillCurrent() {
    var st = S.postcard;
    if (!st || !st.open) return false;
    var mem = S.memory || {};
    if (Number(mem.viewId || 0) !== Number(st.viewId)) return false;
    if (Number(mem.shownId || 0) !== Number(st.shownId)) return false;
    if (String(mem.mode || '') !== String(st.mode)) return false;
    var a = S.byId ? S.byId[st.assetId] : null;
    if (!a || a.t === 'v') return false;
    if (!postcardSameSnapshot(a, st.snapshot)) return false;
    return !!validAccessible(a);
  }
  function postcardDateParts(a) {
    var out = { year: '', date: '', time: '' };
    if (!a || !(Number(a.d) > 0)) return out;
    var d = new Date(Number(a.d));
    if (isNaN(d.getTime())) return out;
    var ago = yearsAgo(a.d);
    out.year = ago > 0 ? (ago + ' 年前') : '';
    out.date = d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
    out.time = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return out;
  }
  function postcardCityOf(a) {
    var raw = locCached(a);
    if (!raw) return '';
    var city = String(raw).split('·')[0].trim();
    var out = '', n = 0;
    for (var i = 0; i < city.length && n < 20; i++) {
      var c = city.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < city.length) {
        var d = city.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) { out += city.charAt(i) + city.charAt(i + 1); i++; n++; continue; }
      }
      out += city.charAt(i); n++;
    }
    return out.trim();
  }
  function postcardCodePoints(v) {
    v = String(v == null ? '' : v);
    var n = 0;
    for (var i = 0; i < v.length; i++) {
      var c = v.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < v.length) {
        var d = v.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) i++;
      }
      n++;
    }
    return n;
  }
  var POSTCARD_PREVIEW_TPL = {
    blindbox: {
      title: '回忆盲盒', iconLeft: 70, iconTop: 53, iconW: 85, iconH: 92,
      titleLeft: 186, titleBaseline: 141, relBaseline: 140
    },
    today: {
      title: '那年今日', iconLeft: 69, iconTop: 77, iconW: 89, iconH: 68,
      titleLeft: 193, titleBaseline: 148, relBaseline: 142
    }
  };
  function postcardIconSvg(tpl) {
    if (tpl === 'today') {
      return '<svg viewBox="0 0 89 68" aria-hidden="true"><path d="M0 66 L14 14 L72 13 L69 67 Z M72 15 L88 58 L70 59" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="31" cy="13" r="9" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="63" cy="13" r="9" fill="none" stroke="currentColor" stroke-width="5"/><path d="M42 26.5 Q45.2 35.8 54 39 Q45.2 42.2 42 51.5 Q38.8 42.2 30 39 Q38.8 35.8 42 26.5 Z" fill="currentColor"/></svg>';
    }
    return '<svg viewBox="0 0 85 92" aria-hidden="true"><path d="M6 58 L36 46 L67 58 L39 70 Z" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 58 L7 83 L39 92 L67 81 L67 58 M39 70 L39 92" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M0 48 L3 36 L35 19 L40 37 Z" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 44 Q48 31 61 25" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M72.5 -1 Q75.7 8.3 84.5 11.5 Q75.7 14.7 72.5 24 Q69.3 14.7 60.5 11.5 Q69.3 8.3 72.5 -1 Z" fill="currentColor"/></svg>';
  }
  function postcardBrandSvg() {
    return '<svg viewBox="0 0 52 37" aria-hidden="true"><rect x="0.5" y="0.5" width="25.5" height="24.5" rx="5" fill="none" stroke="currentColor" stroke-width="5"/><rect x="13" y="9" width="39" height="28" rx="5" style="fill:var(--postcard-paper,#F7F2E8)" stroke="currentColor" stroke-width="5"/></svg>';
  }
  function postcardCleanText(v) {
    return String(v == null ? '' : v).replace(/\u0000/g, ' ').trim();
  }
  function postcardFooterDate(date, showYear) {
    date = String(date || '');
    if (!showYear && date.length > 5 && date.charAt(4) === '.' && /^\d{4}$/.test(date.slice(0, 4))) return date.slice(5);
    return date;
  }
  var postcardMeasureCtx = null;
  function postcardMeasureWidth(text) {
    if (!postcardMeasureCtx) {
      var c = document.createElement('canvas');
      var ctx = c.getContext && c.getContext('2d');
      if (ctx) {
        var cv = $('postcardCanvas');
        var fam = cv && window.getComputedStyle ? window.getComputedStyle(cv).fontFamily : '';
        ctx.font = '34px ' + (fam || 'serif');
        postcardMeasureCtx = ctx;
      }
    }
    if (!postcardMeasureCtx) return String(text == null ? '' : text).length * 34;
    return postcardMeasureCtx.measureText(String(text == null ? '' : text)).width;
  }
  function postcardCodePointArray(v) {
    v = String(v == null ? '' : v);
    var out = [];
    for (var i = 0; i < v.length; i++) {
      var c = v.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < v.length) {
        var d = v.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) { out.push(v.charAt(i) + v.charAt(i + 1)); i++; continue; }
      }
      out.push(v.charAt(i));
    }
    return out;
  }
  function postcardWrapText(text, maxWidth) {
    var cps = postcardCodePointArray(text);
    var lines = [];
    var i = 0;
    while (i < cps.length) {
      var line = '';
      while (i < cps.length) {
        var candidate = line + cps[i];
        if (line && postcardMeasureWidth(candidate) > maxWidth) break;
        line = candidate;
        i++;
      }
      lines.push(line);
    }
    return lines;
  }
  function postcardPreviewTemplate(tpl) {
    return POSTCARD_PREVIEW_TPL[tpl] || POSTCARD_PREVIEW_TPL.blindbox;
  }
  function postcardPreviewLines(st, showLoc, caption) {
    var lines = [];
    if (showLoc && st.baseCity) lines = lines.concat(postcardWrapText(st.baseCity, 778));
    if (caption) lines = lines.concat(postcardWrapText(caption, 778));
    return lines;
  }
  function postcardPhotoSize(a) {
    var img = $('postcardPreviewPhoto');
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      return { w: img.naturalWidth, h: img.naturalHeight };
    }
    if (a && Number(a.w) > 0 && Number(a.h) > 0) return { w: Number(a.w), h: Number(a.h) };
    return { w: 3, h: 4 };
  }
  function postcardPreviewMaxH() {
    return Math.max(180, Math.floor((window.innerHeight || 700) * 0.38));
  }
  function postcardFitPreview(height) {
    var wrap = $('postcardPreviewWrap');
    var cv = $('postcardCanvas');
    if (!wrap || !cv) return;
    var h = Number(height || cv.getAttribute('data-canvas-height') || 0);
    if (!(h > 0)) h = 1440;
    var width = wrap.clientWidth || Math.max(240, (window.innerWidth || 360) - 36);
    var scale = Math.min(width / 1080, postcardPreviewMaxH() / h);
    if (!(scale > 0)) scale = width / 1080;
    wrap.style.height = Math.ceil(h * scale) + 'px';
    wrap.style.aspectRatio = 'auto';
    cv.style.transform = 'translateX(-50%) scale(' + scale + ')';
  }
  function postcardFitGenerated(w, h) {
    var wrap = $('postcardPreviewWrap');
    if (!wrap) return;
    w = Number(w) > 0 ? Number(w) : 1080;
    h = Number(h) > 0 ? Number(h) : 1440;
    var width = wrap.clientWidth || Math.max(240, (window.innerWidth || 360) - 36);
    var scale = Math.min(width / w, postcardPreviewMaxH() / h);
    if (!(scale > 0)) scale = width / w;
    wrap.style.height = Math.ceil(h * scale) + 'px';
    wrap.style.aspectRatio = 'auto';
  }
  function postcardLayoutPreview() {
    var st = S.postcard;
    if (!st || !st.open) return null;
    var a = S.byId ? S.byId[st.assetId] : null;
    if (!a) return null;
    var cv = $('postcardCanvas');
    if (!cv) return null;
    var showYear = postcardSwitchOn('postcardShowYear');
    var showLoc = postcardSwitchOn('postcardShowLoc');
    var input = $('postcardCaption');
    var caption = postcardCleanText(input ? input.value : '');
    var info = postcardPreviewTemplate(st.template);
    var size = postcardPhotoSize(a);
    var photoH = Math.max(544.5, Math.min(1720.8889, 968 * size.h / Math.max(1, size.w)));
    var photoBottom = 196 + photoH;
    var footerBaseline = photoBottom + 100;
    var lines = postcardPreviewLines(st, showLoc, caption);
    var metaFirst = lines.length ? footerBaseline + 58 : 0;
    var brandBaseline = lines.length ? metaFirst + (lines.length - 1) * 46 : footerBaseline;
    var height = Math.ceil(brandBaseline + 74);
    cv.style.height = height + 'px';
    cv.setAttribute('data-canvas-height', String(height));
    cv.setAttribute('data-template', st.template);
    var icon = $('postcardPreviewIcon');
    if (icon) {
      icon.style.left = info.iconLeft + 'px';
      icon.style.top = info.iconTop + 'px';
      icon.style.width = info.iconW + 'px';
      icon.style.height = info.iconH + 'px';
      var svg = postcardIconSvg(st.template);
      if (icon.getAttribute('data-svg') !== svg) { icon.innerHTML = svg; icon.setAttribute('data-svg', svg); }
    }
    var title = $('postcardPreviewTitle');
    if (title) {
      title.textContent = info.title;
      title.style.left = info.titleLeft + 'px';
      title.style.top = (info.titleBaseline - 74 * 0.88) + 'px';
    }
    var rel = $('postcardPreviewRel');
    if (rel) {
      rel.textContent = showYear ? String(st.baseYear || '') : '';
      rel.style.display = rel.textContent ? '' : 'none';
      rel.style.right = '62px';
      rel.style.top = (info.relBaseline - 44 * 0.88) + 'px';
    }
    var frame = cv.querySelector('.postcard-canvas-photo');
    if (frame) {
      frame.style.top = '196px';
      frame.style.height = photoH + 'px';
    }
    var date = $('postcardPreviewDate');
    if (date) date.textContent = postcardFooterDate(st.baseDate, showYear);
    var time = $('postcardPreviewTime');
    if (time) time.textContent = String(st.baseTime || '');
    var footer = cv.querySelector('.postcard-canvas-footer');
    if (footer) footer.style.top = (footerBaseline - 72 * 0.88) + 'px';
    var meta = $('postcardPreviewMetaLines');
    if (meta) {
      var sig = lines.join('\u0001');
      if (meta.getAttribute('data-lines') !== sig) {
        meta.textContent = '';
        for (var k = 0; k < lines.length; k++) {
          var div = document.createElement('div');
          div.textContent = lines[k];
          meta.appendChild(div);
        }
        meta.setAttribute('data-lines', sig);
      }
      meta.style.display = lines.length ? '' : 'none';
      if (lines.length) meta.style.top = (metaFirst - 35.92) + 'px';
    }
    var brand = $('postcardPreviewBrand');
    if (brand) brand.style.top = (brandBaseline - 46 * 0.88) + 'px';
    var brandIcon = $('postcardPreviewBrandIcon');
    if (brandIcon) {
      var bsvg = postcardBrandSvg();
      if (brandIcon.getAttribute('data-svg') !== bsvg) { brandIcon.innerHTML = bsvg; brandIcon.setAttribute('data-svg', bsvg); }
    }
    st.previewHeight = height;
    postcardUpdatePreviewMeta();
    postcardFitPreview(height);
    return { height: height, photoHeight: photoH, lines: lines.length };
  }
  function postcardShowLivePreview(a) {
    var cv = $('postcardCanvas');
    var img = $('postcardImg');
    var ph = $('postcardPlaceholder');
    var photo = $('postcardPreviewPhoto');
    if (cv) cv.classList.remove('hidden');
    if (img) { img.classList.add('hidden'); img.removeAttribute('src'); }
    if (ph) ph.classList.add('hidden');
    if (photo) {
      photo.src = previewThumbUrl(a);
    }
    postcardLayoutPreview();
  }
  function postcardPreviewFailed() {
    var st = S.postcard;
    if (!st || !st.open || st.phase !== 'form') return;
    var cv = $('postcardCanvas');
    if (cv) cv.classList.add('hidden');
    var ph = $('postcardPlaceholder');
    if (ph) {
      ph.textContent = (st.sourceLabel || '回忆盲盒') + ' · 无法预览照片';
      ph.classList.remove('hidden');
    }
  }
  function postcardRefit() {
    var st = S.postcard;
    if (!st || !st.open) return;
    if (st.phase === 'form') {
      var cv = $('postcardCanvas');
      if (cv && !cv.classList.contains('hidden')) postcardLayoutPreview();
      else postcardFitGenerated(st.generatedW || 1080, st.generatedH || 1440);
    } else if (st.phase === 'preview' || st.phase === 'shared') {
      postcardFitGenerated(st.generatedW || 1080, st.generatedH || 1440);
    }
  }
  function postcardSetMsg(text, kind) {
    var el = $('postcardMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'postcard-msg' + (kind ? ' ' + kind : '');
  }
  function postcardSetSwitch(id, on) {
    var el = $(id);
    if (!el) return;
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  function postcardSwitchOn(id) {
    var el = $(id);
    return !!(el && el.classList.contains('on'));
  }
  function postcardToggleSwitch(id) {
    var st = S.postcard;
    if (!st || !st.open || st.phase !== 'form' || st.busy) return;
    var el = $(id);
    if (!el || el.disabled) return;
    postcardSetSwitch(id, !postcardSwitchOn(id));
    haptic(5);
    var cv = $('postcardCanvas');
    if (cv && !cv.classList.contains('hidden')) postcardLayoutPreview();
  }
  function postcardSetInputsDisabled(dis) {
    var input = $('postcardCaption');
    if (input) input.disabled = !!dis;
    var a = $('postcardShowYear'), b = $('postcardShowLoc');
    if (a) a.disabled = !!dis;
    if (b) b.disabled = !!dis;
  }
  function postcardUpdateCount() {
    var st = S.postcard;
    if (!st) return 0;
    var input = $('postcardCaption');
    var n = postcardCodePoints(input ? input.value : '');
    var c = $('postcardCount');
    if (c) {
      c.textContent = n + '/60';
      c.classList.toggle('over', n > 60);
    }
    if (st.open && st.phase === 'form' && n > 60) {
      postcardSetMsg('文案最多 60 字，请精简后再生成', 'err');
    } else if (st.open && st.phase === 'form' && n <= 60 && $('postcardMsg') && $('postcardMsg').textContent === '文案最多 60 字，请精简后再生成') {
      postcardSetMsg('', '');
    }
    var btn = $('postcardGenerateBtn');
    if (btn && st.open && st.phase === 'form') btn.disabled = !!st.busy || n > 60 || !postcardBridgeReady();
    var cv = $('postcardCanvas');
    if (st.open && st.phase === 'form' && cv && !cv.classList.contains('hidden')) postcardLayoutPreview();
    return n;
  }
  function postcardUpdatePreviewMeta() {
    var st = S.postcard;
    var el = $('postcardPreviewMeta');
    if (!st || !el) return;
    var h = Number(st.previewHeight) > 0 ? Number(st.previewHeight) : 1440;
    var locNote = st.baseCity ? (postcardSwitchOn('postcardShowLoc') ? ' · 含地点' : ' · 地点默认关闭') : '';
    el.textContent = '成图 1080×' + h + ' · ' + (st.sourceLabel || '回忆明信片') + locNote;
  }
  function postcardResetUi() {
    var img = $('postcardImg');
    if (img) { img.classList.add('hidden'); img.removeAttribute('src'); }
    var cv = $('postcardCanvas');
    if (cv) { cv.classList.add('hidden'); cv.removeAttribute('data-canvas-height'); }
    var pv = $('postcardPreviewPhoto');
    if (pv) pv.removeAttribute('src');
    var ph = $('postcardPlaceholder');
    if (ph) ph.classList.remove('hidden');
    var form = $('postcardForm');
    if (form) form.classList.remove('hidden');
    var after = $('postcardAfter');
    if (after) after.classList.add('hidden');
    var input = $('postcardCaption');
    if (input) { input.value = ''; input.disabled = false; }
    var sy = $('postcardShowYear'), sl = $('postcardShowLoc');
    if (sy) sy.disabled = false;
    if (sl) sl.disabled = false;
    var share = $('postcardShareBtn');
    if (share) { share.disabled = false; share.textContent = '分享明信片'; }
    var gen = $('postcardGenerateBtn');
    if (gen) { gen.disabled = false; gen.textContent = '生成预览'; }
    postcardSetMsg('', '');
  }
  function openPostcard(a) {
    if (!a || a.t === 'v') return;
    var st = S.postcard;
    if (!st || st.open) return;
    var sheet = $('postcardSheet');
    if (!sheet) return;
    st.open = true;
    st.viewId = Math.max(1, Number(S.memory && S.memory.viewId || 0));
    st.mode = (S.memory && S.memory.mode === 'today') ? 'today' : 'random';
    st.shownId = Number(a.id);
    st.assetId = a.id;
    st.snapshot = postcardSnapshotOf(a);
    st.template = st.mode === 'today' ? 'today' : 'blindbox';
    st.sourceLabel = st.mode === 'today' ? '那年今日' : '回忆盲盒';
    var parts = postcardDateParts(a);
    st.baseYear = parts.year;
    st.baseDate = parts.date;
    st.baseTime = parts.time;
    st.baseCity = postcardCityOf(a);
    st.previewHeight = 0; st.generatedW = 0; st.generatedH = 0;
    st.seq = Number(st.seq || 0); st.reqId = ''; st.shareReqId = '';
    st.busy = false; st.sharing = false; st.shared = false; st.phase = 'form'; st.token = 0;
    postcardResetUi();
    var ph = $('postcardPlaceholder');
    if (ph) ph.textContent = st.sourceLabel + ' · 明信片';
    var title = $('postcardTitle');
    if (title) title.textContent = st.sourceLabel;
    sheet.setAttribute('data-template', st.template);
    postcardSetSwitch('postcardShowYear', !!st.baseYear);
    postcardSetSwitch('postcardShowLoc', false);
    postcardSetInputsDisabled(false);
    postcardShowLivePreview(a);
    postcardUpdatePreviewMeta();
    postcardUpdateCount();
    if (!postcardBridgeReady()) postcardSetMsg('当前版本暂不支持生成明信片，请更新后再试', 'err');
    if (sheetCtl.postcard) sheetCtl.postcard.open();
    else { sheet.classList.remove('hidden'); syncBack(); }
    postcardLayoutPreview();
    postcardFitPreview();
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () {
      if (S.postcard && S.postcard.open) { postcardLayoutPreview(); postcardFitPreview(); }
    });
  }
  function postcardCancelActive() {
    var st = S.postcard;
    if (!st) return;
    var wasOpen = !!st.open || sheetVisible('postcardSheet');
    var token = st.token;
    var cancelNative = wasOpen && !st.shared && !st.sharing;
    st.open = false;
    st.seq++;
    st.busy = false; st.sharing = false; st.shared = false;
    st.phase = 'form'; st.token = 0; st.reqId = ''; st.shareReqId = '';
    if (cancelNative && window.bridge && typeof window.bridge.postcardCancel === 'function') {
      try { window.bridge.postcardCancel(token || 0); } catch (e) {}
    }
  }
  function postcardCloseNow() {
    var st = S.postcard;
    if (!st) return;
    if (st.sharing) return;
    postcardCancelActive();
    var sheet = $('postcardSheet');
    if (sheet) { sheet.classList.add('hidden'); sheet.classList.remove('closing'); }
    postcardResetUi();
    syncBack();
  }
  function postcardFinishAfterSheetClosed() {
    postcardCancelActive();
    postcardResetUi();
    syncBack();
  }
  function requestClosePostcard() {
    if (!S.postcard || !S.postcard.open) return;
    if (S.postcard.sharing) return;
    postcardCloseNow();
  }
  function postcardGenerate() {
    var st = S.postcard;
    if (!st || !st.open || st.busy || st.phase !== 'form') return;
    if (!postcardBridgeReady()) { postcardSetMsg('当前版本暂不支持生成明信片，请更新后再试', 'err'); postcardUpdateCount(); return; }
    var input = $('postcardCaption');
    var caption = input ? input.value : '';
    if (postcardCodePoints(caption) > 60) {
      postcardSetMsg('文案最多 60 字，请精简后再生成', 'err');
      postcardUpdateCount();
      return;
    }
    if (!postcardStillCurrent()) {
      postcardSetMsg('照片已变化，请返回相册后重新打开', 'err');
      postcardUpdateCount();
      return;
    }
    st.seq++;
    st.reqId = 'pc_' + st.seq + '_' + st.viewId;
    st.busy = true; st.phase = 'busy';
    st.shared = false; st.token = 0;
    postcardSetInputsDisabled(true);
    var gen = $('postcardGenerateBtn');
    if (gen) { gen.disabled = true; gen.textContent = '生成中…'; }
    postcardSetMsg('正在生成明信片…', '');
    var payload = {
      template: st.template,
      caption: caption,
      year: st.baseYear,
      showYear: postcardSwitchOn('postcardShowYear'),
      fullDate: st.baseDate,
      sourceLabel: st.sourceLabel,
      city: st.baseCity,
      showLocation: postcardSwitchOn('postcardShowLoc'),
      time: st.baseTime
    };
    try {
      window.bridge.postcardPrepare(st.assetId, JSON.stringify(payload), st.reqId, st.viewId);
    } catch (e) {
      st.busy = false; st.phase = 'form';
      try { if (window.bridge && typeof window.bridge.postcardCancel === 'function') window.bridge.postcardCancel(0); } catch (e2) {}
      if (gen) { gen.disabled = false; gen.textContent = '生成预览'; }
      postcardSetInputsDisabled(false);
      postcardSetMsg('暂时无法生成明信片，请重试', 'err');
    }
  }
  function postcardShare() {
    var st = S.postcard;
    if (!st || !st.open || st.phase !== 'preview' || st.busy || st.sharing || st.shared) return;
    if (!st.token || !postcardStillCurrent()) {
      postcardSetMsg('照片已变化，请关闭后重新打开', 'err');
      return;
    }
    st.seq++;
    st.shareReqId = 'pcs_' + st.seq + '_' + st.viewId;
    st.sharing = true; st.busy = true;
    var btn = $('postcardShareBtn');
    if (btn) { btn.disabled = true; btn.textContent = '正在打开…'; }
    postcardSetMsg('正在打开系统分享面板…', '');
    try {
      window.bridge.postcardShare(st.token, st.shareReqId, st.viewId);
    } catch (e) {
      st.sharing = false; st.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = '分享明信片'; }
      postcardSetMsg('暂时无法打开系统分享，请重试', 'err');
    }
  }
  window.onPostcardResult = function (raw) {
    var res = raw;
    if (typeof res === 'string') { try { res = JSON.parse(res); } catch (e) { return; } }
    var st = S.postcard;
    if (!st || !st.open || !res) return;
    if (Number(res.pageGen) !== Number(st.viewId)) return;
    if (res.callbackId === st.shareReqId) {
      var sb = $('postcardShareBtn');
      st.shareReqId = '';
      st.sharing = false; st.busy = false;
      if (res.ok) {
        st.shared = true; st.phase = 'shared';
        if (sb) { sb.disabled = true; sb.textContent = '已打开分享'; }
        postcardSetMsg('已打开系统分享面板。仅分享这张成图，不含位置与 EXIF。', 'ok');
      } else {
        if (res.code === 'stale') st.token = 0;
        if (sb) { sb.disabled = (res.code === 'stale'); sb.textContent = '分享明信片'; }
        postcardSetMsg(res.message || '暂时无法打开系统分享，请重试', 'err');
      }
      return;
    }
    if (res.callbackId !== st.reqId) return;
    st.busy = false;
    var gen = $('postcardGenerateBtn');
    if (res.ok) {
      if (Number(res.assetId) !== Number(st.assetId) || !(Number(res.token) > 0) || !postcardStillCurrent()) {
        if (Number(res.token) > 0 && window.bridge && typeof window.bridge.postcardCancel === 'function') {
          try { window.bridge.postcardCancel(Number(res.token)); } catch (e) {}
        }
        st.phase = 'form'; st.token = 0;
        if (gen) { gen.disabled = false; gen.textContent = '生成预览'; }
        postcardSetInputsDisabled(false);
        postcardSetMsg('照片已变化，请关闭后返回相册重试', 'err');
        postcardUpdateCount();
        return;
      }
      st.token = Number(res.token);
      st.phase = 'preview';
      var img = $('postcardImg');
      if (img) { img.src = res.url; img.classList.remove('hidden'); }
      var pcv = $('postcardCanvas');
      if (pcv) pcv.classList.add('hidden');
      st.generatedW = Number(res.width) > 0 ? Number(res.width) : 1080;
      st.generatedH = Number(res.height) > 0 ? Number(res.height) : 1440;
      postcardFitGenerated(st.generatedW, st.generatedH);
      var ph = $('postcardPlaceholder');
      if (ph) ph.classList.add('hidden');
      var form = $('postcardForm');
      if (form) form.classList.add('hidden');
      var after = $('postcardAfter');
      if (after) after.classList.remove('hidden');
      postcardSetMsg('明信片已生成，仅保存在本机临时目录。', 'ok');
      var share = $('postcardShareBtn');
      if (share) { share.disabled = false; share.textContent = '分享明信片'; }
    } else {
      st.phase = 'form';
      if (res.code === 'text_too_long') postcardSetMsg('文案最多 60 字，请精简后再生成', 'err');
      else postcardSetMsg(res.message || '明信片生成失败，请重试', 'err');
      if (gen) { gen.disabled = false; gen.textContent = '生成预览'; }
      postcardSetInputsDisabled(false);
      postcardUpdateCount();
    }
  };

  window.onAppResume = function () {
    invalidatePurgeConfirm();
    invalidateTrashConfirm();
    applyKeepAwake();
    try {
      var p = getPermState();
      if (p !== S.perm) window.onPermission(p);
    } catch (e) {}
  };
  window.onAppPause = function () {
    cancelDeckSwipe();
    if (S.memory && S.memory.drag) cancelMemoryDrag();
    if (S.postcard && S.postcard.open && !S.postcard.sharing) postcardCloseNow();
    if (S.sliderDrag && typeof sliderCancelDrag === 'function') sliderCancelDrag();
    invalidatePurgeConfirm();
    invalidateTrashConfirm();
    try { if (window.bridge && window.bridge.setKeepAwake) window.bridge.setKeepAwake(false); } catch (e) {}
  };

  // ---------- bridge callbacks ----------

  window.onMoveResult = function (ok, idsJson, album, moved) {
    busyHide();
    S.busy = false;
    var ids = [];
    try { ids = JSON.parse(idsJson) || []; } catch (e) { ids = []; }
    if (ok && moved > 0) {
      var target = String(album || '');
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        var a = S.byId[id];
        if (!a) continue;
        var destDir = target.indexOf('/') >= 0 ? target : ((a.t === 'v' ? 'Movies/' : 'Pictures/') + target);
        destDir = destDir.replace(/^\/+|\/+$/g, '');
        var disp = destDir.split('/').pop() || target;
        S.state.filed[id] = disp;
        delete S.state.trash[id];
        delete S.state.keep[id];
        a.b = disp;
        a.p = destDir + '/';
        a.bid = null;
        for (var h = S.history.length - 1; h >= 0; h--) if (S.history[h] && S.history[h].id === id) S.history.splice(h, 1);
      }
      if (S.bp && S.bp.currentId && ids.indexOf(S.bp.currentId) >= 0) { /* keep position; it will advance */ }
      if (!saveState()) {
        toast('已归档，但本地记录未保存，正在重新读取相册…');
        ensureLoaded({ force: true });
        return;
      }
      recomputeDeck();
      advanceRandomIfNeeded();
      renderDeck();
      var first = S.byId[ids[0]];
      var dispName = first ? (first.b || '') : '';
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'settings') renderSettings();
      if (S.screen === 'similar') renderSimilar();
      if (S.screen === 'stats') renderStats();
      if (S.screen === 'home') renderHome();
      if (S.screen === 'deep') { deepRebuildCats(); renderDeep(); }
      toast('已归档到「' + dispName + '」');
    } else {
      renderDeck();
      toast('未归档（已取消或系统拒绝）');
    }
  };
  function compactTrashReport(report) {
    if (!report || report.supported === false) return null;
    var c = report.counts || {}, sz = report.sizes || {};
    var groups = [];
    if (report.groups && report.groups.length) {
      for (var i = 0; i < report.groups.length; i++) {
        var g = report.groups[i];
        if (!g || g.state === 'trashed') continue;
        if (groups.length >= 200) break;
        groups.push({ id: g.id, state: g.state || 'unknown', size: g.size || 0 });
      }
    }
    return {
      t: report.time || Date.now(),
      counts: {
        items: c.items || 0, groupsTrashed: c.groupsTrashed || 0, groupsExists: c.groupsExists || 0,
        groupsMissing: c.groupsMissing || 0, groupsUnknown: c.groupsUnknown || 0, groupsPartial: c.groupsPartial || 0
      },
      sizes: {
        selected: sz.selected || 0, trashed: sz.trashed || 0, exists: sz.exists || 0,
        missing: sz.missing || 0, unknown: sz.unknown || 0,
        trashedStillOccupies: sz.trashedStillOccupies != null ? sz.trashedStillOccupies : (sz.trashed || 0)
      },
      freeBefore: (typeof report.freeBefore === 'number') ? report.freeBefore : null,
      freeAfter: (typeof report.freeAfter === 'number') ? report.freeAfter : null,
      freeDelta: (typeof report.freeDelta === 'number') ? report.freeDelta : null,
      groups: groups,
      note: report.note || ''
    };
  }
  window.onTrashResult = function (ok, idsJson, reportJson) {
    busyHide();
    S.busy = false;
    var ids = [];
    try { ids = JSON.parse(idsJson) || []; } catch (e) { ids = []; }
    if (!ok) {
      renderDeck();
      if (S.screen === 'trash') renderTrash();
      toast('已取消，未移入回收站');
      return;
    }
    var report = null;
    try { report = reportJson ? JSON.parse(reportJson) : null; } catch (e) { report = null; }
    var verified = !!(report && report.supported !== false && report.counts && report.groups && report.groups.length);
    var goneIds = [];
    if (verified) {
      for (var gi = 0; gi < report.groups.length; gi++) {
        var g = report.groups[gi];
        if (g && g.id != null && g.state === 'trashed') goneIds.push(String(g.id));
      }
    }
    for (var k = 0; k < goneIds.length; k++) {
      var gid = goneIds[k];
      if (S.state.trash[gid]) delete S.state.trash[gid];
      S.state.gone[gid] = true;
    }
    var hist = S.history;
    for (var i = hist.length - 1; i >= 0; i--) {
      if (hist[i] && goneIds.indexOf(String(hist[i].id)) >= 0 && hist[i].action === 'trash') hist.splice(i, 1);
    }
    var compact = verified ? compactTrashReport(report) : null;
    if (compact) S.state.lastTrash = compact;
    if (!saveState()) {
      toast('已请求系统处理，但本地记录未保存，正在重新读取相册…');
      ensureLoaded({ force: true });
      return;
    }
    recomputeDeck();
    advanceRandomIfNeeded();
    renderDeck();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'settings') renderSettings();
    if (S.screen === 'stats') renderStats();
    if (S.screen === 'home') renderHome();
    if (!verified) {
      toast('系统已受理，但结果状态未能核实，项目仍在待删箱，请以系统回收站为准');
      return;
    }
    var c = report.counts || {};
    var trashed = c.groupsTrashed || 0;
    var other = (c.groupsExists || 0) + (c.groupsMissing || 0) + (c.groupsUnknown || 0) + (c.groupsPartial || 0);
    if (other < ids.length - trashed) other = ids.length - trashed;
    if (trashed > 0 && other === 0) {
      var delta = (typeof report.freeDelta === 'number') ? report.freeDelta : null;
      var ds = delta === null ? '' : ('；系统可用空间变化 ' + (delta > 0 ? '+' : (delta < 0 ? '-' : '±')) + fmtSize(Math.abs(delta)));
      toast('已移入系统回收站 ' + trashed + ' 项（仍占用 ' + fmtSize((report.sizes && report.sizes.trashedStillOccupies) || 0) + '）' + ds);
    } else if (trashed > 0) {
      toast('已移入系统回收站 ' + trashed + ' 项；另有 ' + other + ' 项未确认，已留在待删箱');
    } else {
      toast('未能确认移入系统回收站，' + (other || ids.length) + ' 项仍在待删箱，请查看核对记录');
    }
  };

  // ---------- system trash page ----------

  function fmtExpireStr(v) {
    var ms = Number(v || 0);
    if (!ms) return '由系统决定';
    if (ms < 1e12) ms = ms * 1000;
    if (ms <= Date.now()) return '已到期（等待系统清除）';
    return dateTimeLabel(ms);
  }
  function sysRestoreReportHtml() {
    var r = S.sysTrash.lastReport;
    if (!r) return '';
    var h = '<div class="st-report"><h4>上次恢复结果核对</h4><div class="tv-time">' + esc(dateTimeLabel(r.t || 0)) + '</div>';
    h += '<div class="tv-row"><span>已恢复到相册</span><b>' + fmtNum(r.restored || 0) + ' 项</b></div>';
    if (r.stillTrashed) h += '<div class="tv-row tv-warn"><span>仍在系统回收站</span><b>' + fmtNum(r.stillTrashed) + ' 项</b></div>';
    if (r.missing) h += '<div class="tv-row tv-warn"><span>媒体库查不到，待核实</span><b>' + fmtNum(r.missing) + ' 项</b></div>';
    if (r.unknown) h += '<div class="tv-row tv-warn"><span>状态无法确认，待核实</span><b>' + fmtNum(r.unknown) + ' 项</b></div>';
    if (r.items && r.items.length) {
      var rows = [];
      for (var i = 0; i < r.items.length && rows.length < 6; i++) {
        var it = r.items[i];
        rows.push((it.n || ('#' + it.uid)) + '：' + (it.state === 'stillTrashed' ? '仍在回收站' : it.state === 'missing' ? '查不到（待核实）' : '待核实'));
      }
      h += '<div class="tv-note">' + esc(rows.join('；')) + '</div>';
    }
    h += '<div class="tv-note">' + esc(r.note || '恢复后的项目会重新出现在相册并正常占用空间；状态无法确认的项目请以系统相册为准。') + '</div></div>';
    return h;
  }
  function renderSysTrash() {
    var box = $('sysTrashBody');
    if (!box) return;
    var st = S.sysTrash, d = st.data;
    if (st.loading && !d) {
      box.innerHTML = '<div class="st-loading"><div class="spinner"></div><span>正在读取系统回收站…</span></div>';
      return;
    }
    if (st.error) {
      box.innerHTML = '<div class="st-card"><div class="st-warn bad">' + esc(st.error) + '。这不代表系统回收站为空，也不会删除任何内容。</div><div class="st-actions"><button class="btn primary" data-sys-refresh="1">重新读取</button></div></div>';
      return;
    }
    if (!d) {
      box.innerHTML = '<div class="st-card"><div class="st-warn">尚未读取系统回收站。</div><div class="st-actions"><button class="btn primary" data-sys-refresh="1">读取系统回收站</button></div></div>';
      return;
    }
    if (d.supported === false) {
      box.innerHTML = '<div class="st-card"><div class="st-warn bad">无法读取系统回收站：' + esc(d.error || '此系统版本不支持') + '。这不代表回收站为空，也不会删除任何内容。</div><div class="st-actions"><button class="btn primary" data-sys-refresh="1">重新读取</button></div></div>';
      return;
    }
    var items = d.items || [];
    var total = (typeof d.total === 'number') ? d.total : items.length;
    var totalSize = Number(d.totalSize) || 0;
    var batchTk = (typeof d.batchTk === 'string' && /^[0-9a-f]{32}$/.test(d.batchTk)) ? d.batchTk : '';
    var eligible = 0, eligibleSize = 0;
    for (var bi = 0; bi < items.length; bi++) {
      var bri = items[bi] || {};
      if (typeof bri.tk === 'string' && /^[0-9a-f]{32}$/.test(bri.tk)) { eligible++; eligibleSize += Number(bri.s) || 0; }
    }
    var canBatch = !!batchTk && eligible > 0 && Number(d.batchCount) === eligible;
    var h = '<div class="st-card"><div class="st-total"><span>系统允许本应用看到的已回收媒体</span><b>' + fmtNum(total) + ' 项</b></div>';
    h += '<div class="st-sub">合计 ' + fmtSize(totalSize) + ' · 仍在系统回收站中占用存储</div>';
    if (d.warning) h += '<div class="st-warn">' + esc(d.warning) + '</div>';
    h += '<div class="st-actions"><button class="btn primary" data-sys-restore-all="1"' + (st.busy || S.busy || !items.length ? ' disabled' : '') + '>全部恢复' + (items.length ? '（' + fmtNum(total) + ' 项）' : '') + '</button>' +
      '<button class="btn" data-sys-refresh="1"' + (st.loading ? ' disabled' : '') + '>' + (st.loading ? '读取中…' : '重新读取') + '</button></div></div>';
    if (canBatch) {
      h += '<div class="st-card"><div class="st-sub">可彻底删除 ' + fmtNum(eligible) + ' 项 · 合计 ' + fmtSize(eligibleSize) + '（不会进入最近删除，不可恢复）</div>' +
        '<div class="st-actions"><button class="btn danger" data-sys-purge-all="1"' + (st.busy || S.busy ? ' disabled' : '') + '>一键彻底删除（' + fmtNum(eligible) + ' 项）</button></div></div>';
    }
    h += sysRestoreReportHtml();
    if (st.helpOpen) { try { if (localStorage.getItem(LS_SYSTRASH_HELP) !== '1') localStorage.setItem(LS_SYSTRASH_HELP, '1'); } catch (e) {} }
    var helpNote = d.note || '这里只列出系统媒体库允许本应用看到的已回收媒体（可能包括本应用提交的项，也可能不包含其他应用或系统相册放入回收站的内容）。回收站中的项目仍占用存储空间。';
    h += '<div class="st-help"><button class="st-help-btn" type="button" data-sys-help-toggle="1" aria-expanded="' + (st.helpOpen ? 'true' : 'false') + '"><span>回收站说明</span><span class="st-help-state">' + (st.helpOpen ? '收起' : '展开') + '</span></button>';
    if (st.helpOpen) {
      h += '<div class="st-help-body"><p>' + esc(helpNote) + '</p>' +
        '<p>' + (items.length ? '' : '当前没有显示项目，也不等于系统回收站为空：') + '其他应用、系统相册或“最近删除”中的项目可能对这里不可见；权限或厂商限制下也可能读不到。恢复和彻底删除需要系统确认，可能失败或状态未知，结果以上方核对为准。</p></div>';
    }
    h += '</div>';
    if (items.length) {
      h += '<div class="st-list">';
      var limit = Math.min(items.length, st.shown || 40);
      for (var i = 0; i < limit; i++) {
        var it = items[i] || {};
        var nm = it.n || ('媒体 #' + (it.rawId != null ? it.rawId : it.uid));
        var owner = it.owner ? (d.package && it.owner === d.package ? '由本应用移入' : '归属 ' + it.owner) : '归属未知';
        var tk = (typeof it.tk === 'string' && /^[0-9a-f]{32}$/.test(it.tk)) ? it.tk : '';
        h += '<div class="st-item"><div class="st-thumb"><img draggable="false" loading="lazy" src="' + tileThumbUrl({ id: it.uid, t: it.t }) + '" alt=""></div>' +
          '<div class="st-main"><b>' + esc(nm) + '</b>' +
          '<small>' + fmtSize(it.s || 0) + (it.p ? ' · ' + esc(it.p) : '') + '</small>' +
          '<small>' + (it.d ? esc(fullDate(it.d)) + ' · ' : '') + esc(owner) + '</small>' +
          '<small>系统到期：' + esc(fmtExpireStr(it.expires)) + '</small>' +
          '<small class="st-state">仍在回收站 · 占用存储</small></div>' +
          '<div class="st-ops"><button class="btn small" data-sys-restore="' + it.uid + '"' + (st.busy || S.busy ? ' disabled' : '') + '>恢复</button>' +
          (tk ? '<button class="btn small danger" data-sys-purge="' + tk + '"' + (st.busy || S.busy ? ' disabled' : '') + '>彻底删除</button>' : '') +
          '</div></div>';
      }
      h += '</div>';
      if (items.length > limit) h += '<button class="btn block st-more" data-sys-more="1">显示更多（还有 ' + fmtNum(items.length - limit) + ' 项）</button>';
    }
    box.innerHTML = h;
  }
  function loadSysTrash() {
    invalidatePurgeConfirm();
    if (S.sysTrash.loading) return;
    S.sysTrash.loading = true;
    S.sysTrash.error = '';
    if (S.screen === 'sysTrash') renderSysTrash();
    setTimeout(function () {
      var raw = null, err = '';
      try {
        if (window.bridge && window.bridge.listSystemTrash) raw = window.bridge.listSystemTrash();
        else err = '当前版本不支持读取系统回收站';
      } catch (e) { err = '读取失败：' + e; }
      var data = null;
      if (!err && raw != null) {
        try { data = JSON.parse(raw); } catch (e) { err = '读取结果无法解析'; }
      } else if (!err) { err = '没有返回读取结果'; }
      S.sysTrash.loading = false;
      if (err) { S.sysTrash.error = err; }
      else { S.sysTrash.data = data; S.sysTrash.error = ''; S.sysTrash.shown = 40; }
      if (S.screen === 'sysTrash') renderSysTrash();
    }, 30);
  }
  function openSysTrash() {
    var seen = false;
    try { seen = localStorage.getItem(LS_SYSTRASH_HELP) === '1'; } catch (e) {}
    S.sysTrash.helpOpen = !seen;
    showScreen('sysTrash');
    loadSysTrash();
  }
  function doRestoreSys(ids) {
    if (S.busy || S.sysTrash.busy) return;
    if (!window.bridge || !window.bridge.restoreTrash) { toast('当前版本不支持恢复'); return; }
    S.busy = true; S.sysTrash.busy = true;
    busyShow('等待系统确认…');
    if (S.screen === 'sysTrash') renderSysTrash();
    try { window.bridge.restoreTrash(JSON.stringify(ids)); }
    catch (e) { S.busy = false; S.sysTrash.busy = false; busyHide(); if (S.screen === 'sysTrash') renderSysTrash(); toast('调用失败'); }
  }
  function doPurgeSys(tk) {
    if (S.busy || S.sysTrash.busy) return;
    if (!window.bridge || !window.bridge.deleteTrash) { toast('当前版本不支持彻底删除'); return; }
    S.busy = true; S.sysTrash.busy = true;
    S.sysTrash.pendingTk = tk;
    busyShow('等待系统确认…');
    if (S.screen === 'sysTrash') renderSysTrash();
    try { window.bridge.deleteTrash(tk); }
    catch (e) { S.busy = false; S.sysTrash.busy = false; S.sysTrash.pendingTk = ''; busyHide(); if (S.screen === 'sysTrash') renderSysTrash(); toast('调用失败'); }
  }
  function doPurgeSysAll(tk) {
    if (S.busy || S.sysTrash.busy) return;
    if (!window.bridge || !window.bridge.deleteTrashBatch) { toast('当前版本不支持一键彻底删除'); return; }
    S.busy = true; S.sysTrash.busy = true;
    S.sysTrash.pendingBatchTk = tk;
    busyShow('等待系统确认…');
    if (S.screen === 'sysTrash') renderSysTrash();
    try { window.bridge.deleteTrashBatch(tk); }
    catch (e) { S.busy = false; S.sysTrash.busy = false; S.sysTrash.pendingBatchTk = ''; busyHide(); if (S.screen === 'sysTrash') renderSysTrash(); toast('调用失败'); }
  }
  function onSysTrashClick(e) {
    var t = e.target.closest ? e.target.closest('[data-sys-restore],[data-sys-restore-all],[data-sys-refresh],[data-sys-more],[data-sys-purge],[data-sys-purge-all],[data-sys-help-toggle]') : null;
    if (!t) return;
    if (t.hasAttribute('data-sys-help-toggle')) {
      S.sysTrash.helpOpen = !S.sysTrash.helpOpen;
      if (S.screen === 'sysTrash') renderSysTrash();
      return;
    }
    if (t.hasAttribute('data-sys-more')) { S.sysTrash.shown = (S.sysTrash.shown || 40) + 60; renderSysTrash(); return; }
    if (t.hasAttribute('data-sys-refresh')) { loadSysTrash(); return; }
    if (S.busy || S.sysTrash.busy) return;
    if (t.hasAttribute('data-sys-purge-all')) {
      var d = S.sysTrash.data || {};
      var btk = (typeof d.batchTk === 'string' && /^[0-9a-f]{32}$/.test(d.batchTk)) ? d.batchTk : '';
      var blist = d.items || [];
      var bcount = 0, bsize = 0, skipped = 0;
      for (var k = 0; k < blist.length; k++) {
        var bi = blist[k] || {};
        if (typeof bi.tk === 'string' && /^[0-9a-f]{32}$/.test(bi.tk)) { bcount++; bsize += Number(bi.s) || 0; } else skipped++;
      }
      if (!btk || !bcount || Number(d.batchCount) !== bcount) { toast('列表已更新，请重新读取后再试'); loadSysTrash(); return; }
      if (!window.bridge || !window.bridge.deleteTrashBatch) { toast('当前版本不支持一键彻底删除'); return; }
      var bmsg = '将彻底删除当前列表里全部 ' + bcount + ' 项（合计 ' + fmtSize(bsize) + '，包括尚未展开显示的项目）。它们会从系统回收站彻底删除、不可恢复，也不会进入最近删除' +
        (skipped ? '；另有 ' + skipped + ' 项身份信息不完整，不会处理' : '') + '。接下来还会由系统统一确认一次。';
      confirmBox('一键彻底删除 ' + bcount + ' 项？', bmsg, '全部彻底删除', function () { doPurgeSysAll(btk); }, 'purge');
      return;
    }
    if (t.hasAttribute('data-sys-purge')) {
      var ptk = t.getAttribute('data-sys-purge') || '';
      var list = (S.sysTrash.data && S.sysTrash.data.items) || [];
      var hit = null;
      for (var j = 0; j < list.length; j++) { if (list[j] && list[j].tk === ptk) { hit = list[j]; break; } }
      if (!hit) { toast('列表已更新，请重新读取后再试'); loadSysTrash(); return; }
      var pnm = hit.n || ('媒体 #' + (hit.rawId != null ? hit.rawId : hit.uid));
      confirmBox('彻底删除这一项？', '「' + pnm + '」' + fmtSize(hit.s || 0) + '。将从系统回收站彻底删除且不可恢复，也不会进入最近删除；接下来还会由系统再次确认。只处理这一项，不影响其他项目。', '继续', function () { doPurgeSys(ptk); }, 'purge');
      return;
    }
    var items = (S.sysTrash.data && S.sysTrash.data.items) || [];
    if (t.hasAttribute('data-sys-restore-all')) {
      if (!items.length) return;
      var all = [];
      for (var i = 0; i < items.length; i++) all.push(items[i].uid);
      confirmBox('恢复全部？', '会请求系统把这 ' + items.length + ' 项从系统回收站恢复到原位置。', '恢复全部', function () { doRestoreSys(all); });
      return;
    }
    var uid = Number(t.getAttribute('data-sys-restore'));
    if (!uid) return;
    confirmBox('恢复到相册？', '会请求系统把这一项从系统回收站恢复到原位置。', '恢复', function () { doRestoreSys([uid]); });
  }
  window.onRestoreResult = function (ok, idsJson, reportJson) {
    busyHide();
    S.busy = false; S.sysTrash.busy = false;
    var ids = [];
    try { ids = JSON.parse(idsJson) || []; } catch (e) { ids = []; }
    if (!ok) {
      if (S.screen === 'sysTrash') renderSysTrash();
      toast('已取消恢复');
      return;
    }
    var report = null;
    try { report = reportJson ? JSON.parse(reportJson) : null; } catch (e) { report = null; }
    var restored = 0, still = 0, missing = 0, unknown = 0;
    var itemsOut = [], reportItems = (report && report.items) || [];
    if (report && report.supported !== false && reportItems.length) {
      for (var i = 0; i < reportItems.length; i++) {
        var it = reportItems[i];
        if (!it) continue;
        if (it.state === 'restored') {
          restored++;
          var k = String(it.uid);
          if (S.state.gone[k]) delete S.state.gone[k];
          if (S.state.trash[k]) delete S.state.trash[k];
        } else if (it.state === 'stillTrashed') still++;
        else if (it.state === 'missing') missing++;
        else unknown++;
        if (it.state !== 'restored') itemsOut.push({ uid: it.uid, n: it.n || '', s: it.s || 0, state: it.state || 'unknown', note: it.note || '' });
      }
      S.sysTrash.lastReport = { t: report.time || Date.now(), restored: restored, stillTrashed: still, missing: missing, unknown: unknown, items: itemsOut.slice(0, 20), note: report.note || '' };
    } else {
      unknown = ids.length;
      S.sysTrash.lastReport = { t: Date.now(), restored: 0, stillTrashed: 0, missing: 0, unknown: unknown, items: [], note: '未能读取恢复结果核对，请重新读取系统回收站确认。' };
    }
    saveState();
    if (restored > 0) {
      ensureLoaded({ force: true });
    } else {
      recomputeDeck(); renderDeck();
      if (S.screen === 'trash') renderTrash();
      if (S.screen === 'home') renderHome();
    }
    if (S.screen === 'sysTrash') { renderSysTrash(); loadSysTrash(); }
    if (restored > 0 && still === 0 && missing === 0 && unknown === 0) toast('已恢复 ' + restored + ' 项到相册');
    else if (restored > 0) toast('已恢复 ' + restored + ' 项；其余 ' + (still + missing + unknown) + ' 项仍在回收站或待核实');
    else if (still > 0) toast('恢复未生效，' + still + ' 项仍在系统回收站');
    else toast('未能确认恢复结果，请以系统回收站为准');
  };
  window.onPurgeResult = function (state, tk, reportJson) {
    if (!S.sysTrash.pendingTk || tk !== S.sysTrash.pendingTk) return;
    S.sysTrash.pendingTk = '';
    busyHide();
    S.busy = false; S.sysTrash.busy = false;
    var report = null;
    try { report = reportJson ? JSON.parse(reportJson) : null; } catch (e) { report = null; }
    var msg = ({
      deleted: '系统已确认，媒体库中查不到这一项了',
      stillTrashed: '系统已返回，但这一项仍在系统回收站，请重新读取核对',
      exists: '系统已返回，但这一项仍在相册中，请重新读取核对',
      cancelled: '系统未允许或已取消，未执行彻底删除',
      blocked: (report && report.note) ? report.note : '这一项已变化或已有待确认请求，未执行彻底删除',
      stale: '列表已更新或这项确认已失效，未执行彻底删除',
      error: (report && report.note) ? report.note : '未能发起彻底删除请求',
      unknown: '已收到系统返回，但无法核对当前状态，请重新读取系统回收站核对'
    })[state] || '无法确认彻底删除结果，请重新读取系统回收站核对';
    if (state === 'deleted') {
      if (report && report.uid != null) {
        var k = String(report.uid);
        var changed = false;
        if (S.state.trash[k]) { delete S.state.trash[k]; changed = true; }
        if (S.state.gone[k]) { delete S.state.gone[k]; changed = true; }
        if (changed) saveState();
      }
      ensureLoaded({ force: true });
    }
    if (S.screen === 'sysTrash') { renderSysTrash(); loadSysTrash(); }
    toast(msg);
  };
  window.onPurgeBatchResult = function (state, tk, reportJson) {
    if (!S.sysTrash.pendingBatchTk || tk !== S.sysTrash.pendingBatchTk) return;
    S.sysTrash.pendingBatchTk = '';
    busyHide();
    S.busy = false; S.sysTrash.busy = false;
    var report = null;
    try { report = reportJson ? JSON.parse(reportJson) : null; } catch (e) { report = null; }
    var msg = '';
    if (state === 'completed' && report) {
      var tot = Number(report.total) || 0, del = Number(report.deleted) || 0, still = Number(report.stillTrashed) || 0, ex = Number(report.exists) || 0, unk = Number(report.unknown) || 0;
      if (tot > 0 && del === tot) {
        msg = '系统已返回：' + del + ' 项在媒体库中查不到了';
        var items = report.items || [];
        var changed = false;
        for (var i = 0; i < items.length; i++) {
          var it = items[i];
          if (!it || it.state !== 'deleted' || it.uid == null) continue;
          var k = String(it.uid);
          if (S.state.trash[k]) { delete S.state.trash[k]; changed = true; }
          if (S.state.gone[k]) { delete S.state.gone[k]; changed = true; }
        }
        if (changed) saveState();
        ensureLoaded({ force: true });
      } else {
        msg = '系统已返回：' + del + ' 项查不到，' + still + ' 项仍在回收站，' + ex + ' 项仍在相册，' + unk + ' 项待核实';
        if (del > 0) ensureLoaded({ force: true });
      }
    } else if (state === 'cancelled') {
      msg = '系统未允许或已取消，未执行彻底删除';
    } else if (state === 'stale') {
      msg = '列表已更新或这次确认已失效，未执行彻底删除';
    } else if (state === 'blocked') {
      msg = (report && report.note) ? report.note : '列表中有项目已变化或已有待确认请求，未执行彻底删除';
    } else if (state === 'error') {
      msg = (report && report.note) ? report.note : '未能发起彻底删除请求';
    } else {
      msg = '已收到系统返回，但无法确认结果，请重新读取系统回收站核对';
    }
    if (S.screen === 'sysTrash') { renderSysTrash(); loadSysTrash(); }
    toast(msg);
  };

  // ---------- navigation ----------

  function showScreen(name, opts) {
    opts = opts || {};
    cancelDeckSwipe();
    if (S.memory && S.memory.drag) cancelMemoryDrag();
    var prev = S.screen;
    if (prev === name) {
      updateTabbar(); updateHeader(); syncBack(); applySystemBars(); applyKeepAwake();
      return;
    }
    if (name === 'trash' && prev !== 'trash') retryFailedTrashLive();
    if (!opts.noPush) {
      if (name === 'home') S.navStack = [];
      else if (prev) S.navStack.push(prev);
    } else if (name === 'home') {
      S.navStack = [];
    }
    S.screen = name;
    var pages = { home: 'homeScreen', deck: 'deckScreen', trash: 'trashPage', sysTrash: 'sysTrashPage', settings: 'settingsPage', similar: 'similarPage', deep: 'deepPage', memory: 'memoryPage', color: 'colorPage', albums: 'albumsPage', stats: 'statsPage', about: 'aboutPage', contact: 'contactPage' };
    var ids = ['homeScreen', 'deckScreen', 'trashPage', 'sysTrashPage', 'settingsPage', 'similarPage', 'deepPage', 'memoryPage', 'colorPage', 'albumsPage', 'statsPage', 'aboutPage', 'contactPage'];
    var dir = (name === 'home' || name === 'albums' || name === 'trash') && prev === 'deck' ? 'left' : 'right';
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (!el) continue;
      var showIt = ids[i] === pages[name];
      if (showIt) {
        el.classList.remove('hidden');
        if (prev !== name && !Motion.reduced) {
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
    if (name === 'albums') renderAlbumsPage();
    if (name === 'settings') renderSettings();
    if (name === 'trash') renderTrash();
    if (name === 'sysTrash') renderSysTrash();
    if (name === 'similar') renderSimilar();
    if (name === 'deep') renderDeep();
    if (name === 'memory') renderMemory();
    if (name === 'color') renderColorPage();
    if (name === 'stats') renderStats();
    if (name === 'about') renderAbout();
    if (name === 'contact') renderContact();
    updateTabbar();
    updateHeader();
    syncBack();
    applySystemBars();
    applyKeepAwake();
  }
  function goBack() {
    if (S.screen === 'deep' && deepHandleBack()) return;
    var target;
    if (S.screen === 'stats') target = S.statsFrom === 'settings' ? 'settings' : 'home';
    else if (S.screen === 'about') target = 'settings';
    else if (S.screen === 'contact') target = S.contactFrom === 'about' ? 'about' : 'settings';
    else target = S.navStack.length ? S.navStack.pop() : 'home';
    if (S.navStack.length && S.navStack[S.navStack.length - 1] === target) S.navStack.pop();
    if (!target || target === S.screen) target = 'home';
    showScreen(target, { noPush: true });
  }
  function syncBack() {
    var overlay = !$('preview').classList.contains('hidden') ||
      sheetVisible('albumSheet') || sheetVisible('monthSheet') || sheetVisible('filterSheet') ||
      sheetVisible('infoSheet') || sheetVisible('themeSheet') || sheetVisible('orderSheet') ||
      sheetVisible('locSheet') || sheetVisible('textSheet') || sheetVisible('storySheet') ||
      sheetVisible('postcardSheet') || (S.postcard && S.postcard.open) ||
      !$('confirm').classList.contains('hidden') ||
      !$('updateDialog').classList.contains('hidden');
    var need = overlay || S.screen !== 'home';
    try { window.bridge.setBackIntercept(!!need); } catch (e) {}
  }
  window.handleBack = function () {
    if (window.bridge && window.bridge.closeVideoIfOpen && window.bridge.closeVideoIfOpen()) return;
    if (!$('updateDialog').classList.contains('hidden')) { closeUpdateDialog(); return; }
    if (!$('confirm').classList.contains('hidden')) { closeConfirm(); return; }
    if (sheetVisible('storySheet')) { requestCloseStory(); return; }
    if (sheetVisible('postcardSheet') || (S.postcard && S.postcard.open)) { requestClosePostcard(); return; }
    if (!$('preview').classList.contains('hidden')) { closePreview(); return; }
    if (sheetVisible('albumSheet')) { closeAlbumSheet(); return; }
    if (sheetVisible('monthSheet')) { closeMonthSheet(); return; }
    if (sheetVisible('filterSheet')) { closeFilterSheet(); return; }
    if (sheetVisible('infoSheet')) { closeInfoSheet(); return; }
    if (sheetVisible('themeSheet')) { closeThemeSheet(); return; }
    if (sheetVisible('orderSheet')) { closeOrderSheet(); return; }
    if (sheetVisible('locSheet')) { closeLocSheet(); return; }
    if (sheetVisible('textSheet')) { closeTextSheet(); return; }
    if (S.sliderDrag) { sliderCancelDrag(); return; }
    if (S.screen !== 'home') { goBack(); return; }
  };


  // ================= v1.6 overrides: event wiring & init =================

  function onHomePointerDown(e) {
    var btn = e.target.closest && e.target.closest('[data-home-start]');
    if (!btn) return;
    if (S.lpTimer) { clearTimeout(S.lpTimer); S.lpTimer = null; }
    S.suppressStartClick = false;
    var sx = e.clientX, sy = e.clientY, moved = false;
    S.lpTimer = setTimeout(function () {
      S.lpTimer = null;
      S.suppressStartClick = true;
      haptic(10);
      openOrderSheet('home');
    }, 500);
    function clear() {
      if (S.lpTimer) { clearTimeout(S.lpTimer); S.lpTimer = null; }
      window.removeEventListener('pointerup', clear);
      window.removeEventListener('pointercancel', clear);
    }
    window.addEventListener('pointerup', clear, { once: true });
    window.addEventListener('pointercancel', clear, { once: true });
  }
  function onHomePointerEnd() {
    if (S.lpTimer) { clearTimeout(S.lpTimer); S.lpTimer = null; }
  }
  function onTextSheetClick(e) {
    if (!e.target.closest('[data-hint-reset]')) return;
    try { localStorage.removeItem(LS_HINT); localStorage.removeItem(LS_HINT_N); } catch (err) {}
    S.hintCount = 0;
    S.hintShown = false;
    haptic(8);
    renderDeck();
    toast('已重新显示手势提示');
  }
  function bindEvents() {
    var el;
    el = $('authPerm'); if (el) el.addEventListener('click', requestPerm);
    el = $('authSys'); if (el) el.addEventListener('click', openSystemSettings);
    el = $('homeMore'); if (el) el.addEventListener('click', openSettings);
    el = $('homeBody');
    if (el) {
      el.addEventListener('click', onHomeClick);
      el.addEventListener('pointerdown', onHomePointerDown);
      el.addEventListener('pointerup', onHomePointerEnd);
      el.addEventListener('pointercancel', onHomePointerEnd);
      el.addEventListener('pointerleave', onHomePointerEnd);
      el.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('[data-home-start]')) e.preventDefault(); });
      el.addEventListener('scroll', function () { S.homeScroll = el.scrollTop; }, { passive: true });
    }
    el = $('albumsBody');
    if (el) {
      el.addEventListener('click', onAlbumsClick);
      el.addEventListener('scroll', function () { S.albumsScroll = el.scrollTop; }, { passive: true });
    }
    el = $('tabbar'); if (el) el.addEventListener('click', onTabClick);
    el = $('deckBack'); if (el) el.addEventListener('click', goBack);
    el = $('undoBtn'); if (el) el.addEventListener('click', undoLast);
    el = $('filterBtn'); if (el) el.addEventListener('click', openFilterSheet);
    el = $('randomMonthBtn'); if (el) el.addEventListener('click', function () { haptic(6); randomStartMonth(); });
    el = $('scopeCount'); if (el) el.addEventListener('click', openRangeInfo);
    el = $('deckPosTrack'); if (el) bindSlider(el);
    window.addEventListener('blur', function () {
      if (S.sliderDrag) sliderCancelDrag();
      if (S.memory && S.memory.drag) cancelMemoryDrag();
      cancelDeckSwipe();
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) return;
      if (S.sliderDrag) sliderCancelDrag();
      if (S.memory && S.memory.drag) cancelMemoryDrag();
      cancelDeckSwipe();
    });
    el = $('actionTrash'); if (el) el.addEventListener('click', function () { deckAction('trash'); });
    el = $('actionArchive'); if (el) el.addEventListener('click', function () { deckAction('archive'); });
    el = $('actionKeep'); if (el) el.addEventListener('click', function () { deckAction('keep'); });
    el = $('permBannerBtn'); if (el) el.addEventListener('click', requestPerm);
    el = $('trashPermBtn'); if (el) el.addEventListener('click', requestPerm);
    el = $('trashBtn'); if (el) el.addEventListener('click', openTrash);
    el = $('settingsBack'); if (el) el.addEventListener('click', goBack);
    el = $('similarBack'); if (el) el.addEventListener('click', goBack);
    el = $('memoryBack'); if (el) el.addEventListener('click', goBack);
    el = $('colorBack'); if (el) el.addEventListener('click', goBack);
    el = $('colorBody'); if (el) {
      el.addEventListener('click', onColorClick);
      el.addEventListener('scroll', onColorScroll, { passive: true });
      el.addEventListener('touchstart', onColorTouchStart, { passive: true });
      el.addEventListener('touchmove', onColorTouchMove, { passive: false });
      el.addEventListener('touchend', onColorTouchEnd, { passive: true });
      el.addEventListener('touchcancel', onColorTouchEnd, { passive: true });
    }
    el = $('statsBack'); if (el) el.addEventListener('click', goBack);
    el = $('aboutBack'); if (el) el.addEventListener('click', goBack);
    el = $('similarContent'); if (el) el.addEventListener('click', onSimilarClick);
    el = $('memoryContent'); if (el) el.addEventListener('click', onMemoryClick);
    el = $('settingsContent'); if (el) el.addEventListener('click', onSettingsClick);
    el = $('aboutContent'); if (el) el.addEventListener('click', onAboutClick);
    el = $('contactBack'); if (el) el.addEventListener('click', goBack);
    el = $('contactContent'); if (el) el.addEventListener('click', onContactClick);
    el = $('deepBack'); if (el) el.addEventListener('click', goBack);
    el = $('deepSettingsBtn'); if (el) el.addEventListener('click', openDeepSettings);
    el = $('deepContent'); if (el) {
      el.addEventListener('click', onDeepClick);
      el.addEventListener('input', onDeepInput);
      el.addEventListener('compositionend', onDeepInput);
      el.addEventListener('scroll', onDeepScroll, { passive: true });
    }
    el = $('trashEmptyBtn'); if (el) el.addEventListener('click', emptyTrash);
    el = $('trashSysBtn'); if (el) el.addEventListener('click', openSysTrash);
    el = $('sysTrashBack'); if (el) el.addEventListener('click', goBack);
    el = $('sysTrashBody'); if (el) el.addEventListener('click', onSysTrashClick);
    el = $('trashGrid'); if (el) {
      el.addEventListener('click', onTrashGridClick);
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    el = $('trashVerify'); if (el && !el.dataset.tvBound) {
      el.dataset.tvBound = '1';
      el.addEventListener('click', function (e) {
        if (!e.target.closest('[data-tv-toggle]')) return;
        S.trashVerifyOpen = !S.trashVerifyOpen;
        haptic(6);
        renderTrash();
      });
    }
    el = $('pvClose'); if (el) el.addEventListener('click', closePreview);
    el = $('pvPrev'); if (el) el.addEventListener('click', function () { previewStep(-1); });
    el = $('pvNext'); if (el) el.addEventListener('click', function () { previewStep(1); });
    el = $('pvPlay'); if (el) el.addEventListener('click', function () {
      var a = S.previewAsset;
      if (!a || a.t !== 'v' || !validAccessible(a) || S.busy) return;
      try {
        haptic(8);
        if (window.bridge && window.bridge.playVideo) window.bridge.playVideo(a.id);
        else if (window.bridge && window.bridge.openAsset) window.bridge.openAsset(a.id);
      } catch (e) { toast('无法播放这个视频'); }
    });
    var pvV = $('pvVideo'); if (pvV) {
      pvV.addEventListener('ended', function () { pvV.classList.add('hidden'); });
      pvV.addEventListener('error', function () {
        if (!pvV.getAttribute('src')) return;
        livePlaybackFailed(true);
      });
    }
    el = $('pvLive'); if (el) el.addEventListener('click', function () {
      var a = S.previewAsset;
      if (!a || a.t === 'v' || !livePlayable(a) || !validAccessible(a) || S.busy) return;
      try { haptic(8); } catch (e) {}
      playLiveOnce(true);
    });
    el = $('pvActions'); if (el) el.addEventListener('click', onPreviewAction);
    el = $('storyCloseBtn'); if (el) el.addEventListener('click', requestCloseStory);
    el = $('storyCancelBtn'); if (el) el.addEventListener('click', requestCloseStory);
    el = $('postcardCloseBtn'); if (el) el.addEventListener('click', requestClosePostcard);
    el = $('postcardCancelBtn'); if (el) el.addEventListener('click', requestClosePostcard);
    el = $('postcardCloseAfterBtn'); if (el) el.addEventListener('click', requestClosePostcard);
    el = $('postcardGenerateBtn'); if (el) el.addEventListener('click', postcardGenerate);
    el = $('postcardShareBtn'); if (el) el.addEventListener('click', postcardShare);
    el = $('postcardCaption'); if (el) el.addEventListener('input', postcardUpdateCount);
    el = $('postcardShowYear'); if (el) el.addEventListener('click', function () { postcardToggleSwitch('postcardShowYear'); });
    el = $('postcardShowLoc'); if (el) el.addEventListener('click', function () { postcardToggleSwitch('postcardShowLoc'); });
    el = $('postcardPreviewPhoto');
    if (el) {
      el.addEventListener('load', function () {
        if (S.postcard && S.postcard.open && S.postcard.phase === 'form') {
          var cv = $('postcardCanvas');
          if (cv && !cv.classList.contains('hidden')) postcardLayoutPreview();
        }
      });
      el.addEventListener('error', postcardPreviewFailed);
    }
    window.addEventListener('resize', postcardRefit);
    window.addEventListener('orientationchange', function () { setTimeout(postcardRefit, 80); });
    el = $('storySaveBtn'); if (el) el.addEventListener('click', saveStory);
    el = $('storyDeleteBtn'); if (el) el.addEventListener('click', askDeleteStory);
    el = $('storyInput'); if (el) el.addEventListener('input', updateStoryDirty);
    el = $('infoBody'); if (el) el.addEventListener('click', function (e) {
      var sb = e.target.closest('[data-info-story]');
      if (!sb) return;
      var ia = S.infoTarget;
      if (!ia || String(ia.id) !== String(sb.getAttribute('data-info-story'))) return;
      closeInfoSheet();
      openStoryEditor(ia);
    });
    el = $('albumQuick'); if (el) el.addEventListener('click', onAlbumPick);
    el = $('albumList'); if (el) el.addEventListener('click', onAlbumPick);
    el = $('albumNewBtn'); if (el) el.addEventListener('click', onAlbumNew);
(function () {
      var searchEl = $('albumSearch');
      if (searchEl) searchEl.addEventListener('input', function () { S.albumSearch = searchEl.value; renderAlbumList(); });
    })();
    el = $('monthList'); if (el) el.addEventListener('click', onMonthPick);
    el = $('monthClose'); if (el) el.addEventListener('click', closeMonthSheet);
    el = $('filterBody'); if (el) el.addEventListener('click', onFilterClick);
    el = $('filterDoneBtn'); if (el) el.addEventListener('click', closeFilterSheet);
    el = $('themeOptions'); if (el) el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-theme-set]');
      if (!b) return;
      setTheme(b.getAttribute('data-theme-set'));
      closeThemeSheet();
    });
    el = $('orderSheet'); if (el) el.addEventListener('click', onOrderSheetClick);
    el = $('locSheet'); if (el) el.addEventListener('click', onLocSheetClick);
    el = $('textSheet'); if (el) el.addEventListener('click', onTextSheetClick);
    el = $('confirmCancel'); if (el) el.addEventListener('click', closeConfirm);
    el = $('confirmOk'); if (el) el.addEventListener('click', onConfirmOk);
    el = $('udDownload'); if (el) el.addEventListener('click', onUpdateDialogDownload);
    el = $('udLater'); if (el) el.addEventListener('click', closeUpdateDialog);
    el = $('cardLayer'); if (el) el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // generic backdrops
    var backdrops = document.querySelectorAll('[data-close]');
    for (var i = 0; i < backdrops.length; i++) {
      (function (bd) {
        var which = bd.getAttribute('data-close');
        var fn = which === 'album' ? closeAlbumSheet : which === 'month' ? closeMonthSheet
          : which === 'filter' ? closeFilterSheet : which === 'info' ? closeInfoSheet
          : which === 'theme' ? closeThemeSheet : which === 'order' ? closeOrderSheet
          : which === 'loc' ? closeLocSheet : which === 'text' ? closeTextSheet
          : which === 'story' ? requestCloseStory : which === 'postcard' ? requestClosePostcard : null;
        if (fn) bd.addEventListener('click', fn);
      })(backdrops[i]);
    }
    var cInfos = document.querySelectorAll('[data-close-info]');
    for (i = 0; i < cInfos.length; i++) cInfos[i].addEventListener('click', closeInfoSheet);
  }

  function init() {
    loadPrefs();
    loadBp();
    loadLocCache();
    loadTheme();
    applySystemBars();
    try {
      var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
      if (mq) {
        var onChange = function () { applySystemBars(); updateThemeUI(); };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
      }
    } catch (e) {}
    loadState();
    try {
      var n = parseInt(localStorage.getItem(LS_HINT_N) || '0', 10);
      S.hintCount = isNaN(n) ? 0 : n;
      S.hintShown = localStorage.getItem(LS_HINT) === '1';
    } catch (e) { S.hintCount = 0; S.hintShown = false; }
    initSheets();
    bindPreviewDrag();
    bindEvents();
    S.perm = getPermState();
    updatePermBanner();
    applyKeepAwake();
    var tabbar = $('tabbar');
    if (tabbar) tabbar.classList.toggle('hidden', !(S.screen === 'home' || S.screen === 'albums' || S.screen === 'trash'));
    if (S.perm === 'none') {
      showAuth();
      S.loaded = true;
      S.loadedPerm = 'none';
      recomputeDeck();
      renderHome();
      renderDeck();
    } else {
      hideAuth();
      ensureLoaded({ force: true });
      maybeAskLocPerm();
    }
    updateTabbar();
    updateHeader();
    syncBack();
    if (window.bridge && typeof window.bridge.checkUpdate === 'function') {
      autoUpdateTimer = setTimeout(maybeAutoCheckUpdate, 2500);
    }
  }



  // ---------- deep clean (stage 3) ----------
  var LS_DEEP_META = 'albumclean.deepmeta.v1';
  var DEEP_LARGE = 50 * 1024 * 1024;
  var DEEP_REC_OLD_MS = 180 * 86400000;
  S.deep = {
    view: 'home', scroll: 0, status: 'idle', scanned: false, ready: false,
    rows: {}, rowsVersion: 0, scanSeq: 0, scanDone: 0, scanTotal: 0,
    groupsStatus: 'idle', groupsVersion: 0, groupsRaw: null, simList: [], worker: null,
    groupDone: 0, groupTotal: 0, _simMap: {},
    exact: { status: 'idle', list: [], raw: [], done: 0, total: 0, autoStarted: false, candidates: [], capped: false, cappedCount: 0, err: '', seq: 0 },
    picks: { sim: {}, exact: {}, low: {}, shot: {}, video: {}, large: {} },
    derived: { low: [], shot: [], video: [], large: [] },
    cats: { dup: { ids: [], size: 0, groups: 0 }, low: { ids: [], size: 0 }, shot: { ids: [], size: 0 }, video: { ids: [], size: 0 }, large: { ids: [], size: 0, count: 0 } },
    viewState: {
      dup: { tab: 'similar', limit: 12 },
      low: { filter: 'all', limit: 80 },
      shot: { q: '', cat: 'all', limit: 80 },
      video: { filter: 'all', limit: 80 },
      large: { limit: 80 },
      review: null
    },
    expanded: {}, lowPower: false, settingsFrom: 'home', cacheLoaded: false,
    estimateBytes: 0, lastScan: 0, autoChecked: false, _exactMap: {}
  };
  (function deepBootState() {
    try {
      var m = JSON.parse(localStorage.getItem(LS_DEEP_META) || 'null');
      if (m && typeof m === 'object') {
        S.deep.scanned = !!m.scanned;
        S.deep.lastScan = +m.lastScan || 0;
        S.deep.estimateBytes = +m.bytes || 0;
      }
    } catch (e) {}
    try { localStorage.removeItem('albumclean.deepocr.v1'); } catch (e) {}
  })();

  function deepHasBridge(name) {
    try { return !!(window.bridge && typeof window.bridge[name] === 'function'); } catch (e) { return false; }
  }
  function deepNextSeq(field) {
    S.deep[field] = (S.deep[field] || 0) + 1;
    return S.deep[field];
  }
  function deepSaveMeta() {
    try {
      localStorage.setItem(LS_DEEP_META, JSON.stringify({
        scanned: !!S.deep.scanned,
        lastScan: S.deep.lastScan || 0,
        bytes: S.deep.estimateBytes || 0
      }));
    } catch (e) {}
  }
  function deepSigFor(a) { return String(a.id) + '|' + (a.s || 0) + '|' + (a.d || 0); }
  function deepRowFor(a) {
    if (!a) return null;
    var row = S.deep.rows[deepSigFor(a)];
    if (!row || !Array.isArray(row)) return null;
    if (Number(row[0]) !== Number(a.id)) return null;
    return row;
  }
  function deepScopeAssets() {
    var out = [], arr = S.assets || [];
    for (var i = 0; i < arr.length; i++) {
      var a = arr[i];
      if (!a || !validAccessible(a) || S.state.trash[a.id] || isCompanionVideo(a)) continue;
      out.push(a);
    }
    return out;
  }
  function deepIsReadyRowForScope() {
    var arr = deepScopeAssets();
    for (var i = 0; i < arr.length; i++) if (deepRowFor(arr[i])) return true;
    return false;
  }
  function deepDirOf(a) {
    var b = a && a.b != null && String(a.b).trim() ? String(a.b) : '未分类';
    return b;
  }
  function deepProtectionRank(a) {
    if (!a) return 0;
    if (isCompanionVideo(a)) return 6;
    if (S.state.protect && S.state.protect[a.id]) return 6;
    if (a.fav) return 5;
    if (S.state.keep && S.state.keep[a.id]) return 4;
    if (S.state.filed && S.state.filed[a.id]) return 3;
    var dirs = S.prefs.protectedDirs || [];
    if (dirs.length) {
      var d = deepDirOf(a);
      for (var i = 0; i < dirs.length; i++) if (dirs[i] === d) return 2;
    }
    var days = +S.prefs.recentDays || 0;
    if (days > 0 && a.t !== 'v' && !a.sc && a.d && (Date.now() - a.d) <= days * 86400000) return 1;
    return 0;
  }
  function deepProtectReason(a) {
    if (isCompanionVideo(a)) return '实况附片（随主图保护）';
    var r = deepProtectionRank(a);
    if (r === 6) return '已手动保护';
    if (r === 5) return '已收藏';
    if (r === 4) return '已保留';
    if (r === 3) return '已归档';
    if (r === 2) return '受保护目录「' + deepDirOf(a) + '」';
    if (r === 1) return '近期原片';
    return '';
  }
  function deepSizeOf(ids) {
    var s = 0;
    for (var i = 0; i < ids.length; i++) {
      var a = S.byId[ids[i]];
      if (a) s += a.s || 0;
    }
    return s;
  }
  function deepSumIdSet(map) {
    var size = 0;
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
      var a = S.byId[k];
      if (a) size += a.s || 0;
    }
    return size;
  }
  function deepLen(map) {
    var n = 0;
    for (var k in map) if (Object.prototype.hasOwnProperty.call(map, k)) n++;
    return n;
  }
  function deepLoadCache() {
    if (S.deep.cacheLoaded) return;
    S.deep.cacheLoaded = true;
    var obj = {};
    try {
      if (deepHasBridge('deepCache')) {
        var raw = window.bridge.deepCache();
        if (raw) obj = JSON.parse(raw) || {};
      }
    } catch (e) { obj = {}; }
    var count = 0;
    if (obj && typeof obj === 'object') {
      for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        var row = obj[k];
        if (Array.isArray(row) && row.length >= 8) { S.deep.rows[k] = row; count++; }
      }
    }
    if (count) S.deep.rowsVersion++;
    S.deep.ready = count > 0 && deepIsReadyRowForScope();
  }
  function deepSetProgressUI(kind) {
    var done = 0, total = 0, active = true;
    if (kind === 'scan') { done = S.deep.scanDone || 0; total = S.deep.scanTotal || 0; active = S.deep.status === 'scanning'; }
    else if (kind === 'group') { done = S.deep.groupDone || 0; total = S.deep.groupTotal || 0; active = S.deep.groupsStatus === 'grouping'; }
    else if (kind === 'exact') { done = S.deep.exact.done || 0; total = S.deep.exact.total || 0; active = S.deep.exact.status === 'verifying'; }
    var pct = total > 0 ? Math.max(0, Math.min(100, Math.floor(done * 100 / total))) : (active ? 2 : 0);
    var fills = document.querySelectorAll('[data-deep-prog-fill="' + kind + '"]');
    for (var i = 0; i < fills.length; i++) fills[i].style.width = pct + '%';
    var texts = document.querySelectorAll('[data-deep-prog-text="' + kind + '"]');
    for (i = 0; i < texts.length; i++) texts[i].textContent = fmtNum(done) + ' / ' + fmtNum(total);
    var steps = document.querySelectorAll('[data-deep-prog-step="' + kind + '"]');
    for (i = 0; i < steps.length; i++) steps[i].textContent = fmtNum(done);
  }
  function deepProgressCard(kind, title, sub) {
    var done = 0, total = 0;
    if (kind === 'scan') { done = S.deep.scanDone || 0; total = S.deep.scanTotal || 0; }
    else if (kind === 'group') { done = S.deep.groupDone || 0; total = S.deep.groupTotal || 0; }
    else if (kind === 'exact') { done = S.deep.exact.done || 0; total = S.deep.exact.total || 0; }
    var pct = total > 0 ? Math.max(0, Math.min(100, Math.floor(done * 100 / total))) : 0;
    return '<div class="deep-progress-card">' +
      '<div class="deep-progress-title">' + esc(title) + '</div>' +
      '<div class="deep-scanbar"><i data-deep-prog-fill="' + kind + '" style="width:' + pct + '%"></i></div>' +
      '<div class="deep-progress-foot"><span data-deep-prog-text="' + kind + '">' + fmtNum(done) + ' / ' + fmtNum(total) + '</span>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>' +
    '</div>';
  }

  function startDeepScan(force) {
    if (!S.loaded) { toast('相册还在读取，请稍候'); return; }
    if (S.deep.status === 'scanning') return;
    if (!deepHasBridge('scanDeep')) { toast('当前环境不支持深度扫描'); return; }
    var scope = deepScopeAssets(), ids = [];
    for (var i = 0; i < scope.length; i++) ids.push(scope[i].id);
    if (!ids.length) {
      S.deep.scanned = true; S.deep.lastScan = Date.now(); S.deep.ready = false;
      deepInvalidateGrouping(); deepInvalidateExact();
      S.deep.picks = { sim: {}, exact: {}, low: {}, shot: {}, video: {}, large: {} };
      deepRebuildCats(); renderDeep(); toast('相册里没有可分析的内容'); return;
    }
    var seq = deepNextSeq('scanSeq');
    S.deep.status = 'scanning'; S.deep.scanDone = 0; S.deep.scanTotal = ids.length;
    deepInvalidateGrouping(); deepInvalidateExact();
    S.deep.picks = { sim: {}, exact: {}, low: {}, shot: {}, video: {}, large: {} };
    S.deep.expanded = {};
    try { window.bridge.scanDeep(JSON.stringify(ids), !!force, seq); }
    catch (e) { S.deep.status = 'idle'; toast('扫描启动失败'); renderDeep(); return; }
    renderDeep();
  }
  function cancelDeepScan() {
    if (S.deep.status !== 'scanning') return;
    try { if (deepHasBridge('cancelDeepScan')) window.bridge.cancelDeepScan(); } catch (e) {}
    deepNextSeq('scanSeq');
    S.deep.status = 'idle'; S.deep.scanDone = 0; S.deep.scanTotal = 0;
    if (S.deep.ready) deepAfterDataReady(true); else renderDeep();
    toast('已暂停扫描');
  }
  function deepOnChunk(json, taskId) {
    if (!taskId || taskId !== S.deep.scanSeq) return;
    var arr;
    try { arr = JSON.parse(json); } catch (e) { return; }
    if (!Array.isArray(arr) || !arr.length) return;
    var put = 0;
    for (var i = 0; i < arr.length; i++) {
      var row = arr[i];
      if (!Array.isArray(row) || row.length < 8) continue;
      var a = S.byId[Number(row[0])];
      if (!a) continue;
      S.deep.rows[deepSigFor(a)] = row;
      put++;
    }
    if (put) S.deep.rowsVersion++;
  }
  function deepOnScanDone(count, taskId) {
    if (!taskId || taskId !== S.deep.scanSeq) return;
    S.deep.status = 'idle'; S.deep.scanned = true; S.deep.lastScan = Date.now();
    S.deep.ready = deepIsReadyRowForScope();
    S.deep.scanTotal = S.deep.scanTotal || (count || 0); S.deep.scanDone = S.deep.scanTotal;
    deepSaveMeta();
    deepAfterDataReady();
    if (S.screen === 'deep' && (S.deep.view === 'home')) renderDeep();
    if (S.screen === 'home' || S.screen === 'deep') renderHome();
  }
  function deepOnScanCanceled(taskId) {
    if (taskId !== S.deep.scanSeq) return;
    S.deep.status = 'idle'; S.deep.scanDone = 0; S.deep.scanTotal = 0;
    if (S.screen === 'deep') renderDeep();
  }
  function deepAfterDataReady(skipAuto) {
    deepRebuildCats();
    if (!skipAuto && S.deep.ready && S.deep.groupsStatus === 'idle' && S.deep.status !== 'scanning') deepStartSimilarGrouping(false);
    if (S.screen === 'home') renderHome();
    if (S.screen === 'deep') renderDeep();
  }
  function openDeepPage() {
    deepLoadCache();
    S.deep.view = 'home'; S.deep.scroll = 0;
    S.deep.viewState.review = null;
    showScreen('deep');
    deepMaybeAutoIncremental();
    if (S.deep.autoScanPending) { renderDeep(); return; }
    if (S.deep.ready && S.deep.status !== 'scanning') deepAfterDataReady(); else renderDeep();
  }
  function deepMaybeAutoIncremental() {
    if (S.deep.autoChecked || !S.deep.scanned || S.deep.status === 'scanning') return;
    S.deep.autoChecked = true;
    var allow = true;
    try {
      if (deepHasBridge('powerStatus')) {
        var ps = JSON.parse(window.bridge.powerStatus() || '{}');
        if (ps && ps.charging === false && (+ps.level) >= 0 && (+ps.level) < 50) allow = false;
      }
    } catch (e) {}
    S.deep.lowPower = !allow;
    if (!allow) { S.deep.autoScanPending = false; if (S.screen === 'deep') renderDeep(); return; }
    S.deep.autoScanPending = true;
    setTimeout(function () {
      S.deep.autoScanPending = false;
      if (!S.deep.scanned || S.deep.status === 'scanning') return;
      startDeepScan(false);
    }, 60);
  }

  function deepHexParts(hex) {
    hex = String(hex || '0');
    while (hex.length < 16) hex = '0' + hex;
    return [parseInt(hex.slice(0, 8), 16) | 0, parseInt(hex.slice(8, 16), 16) | 0];
  }
  function deepPopcount(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24;
  }
  function deepHashDist(h1, h2) {
    var a = deepHexParts(h1), b = deepHexParts(h2);
    return deepPopcount(a[0] ^ b[0]) + deepPopcount(a[1] ^ b[1]);
  }
  function deepSimilarItems() {
    var items = [], scope = deepScopeAssets();
    for (var i = 0; i < scope.length; i++) {
      var a = scope[i];
      if (a.t !== 'i' && a.t !== 'v') continue;
      var row = deepRowFor(a);
      if (!row) continue;
      var hp = deepHexParts(row[1]);
      var it = {
        id: a.id,
        kind: a.t === 'v' ? 'video' : (a.sc ? 'screenshot' : 'photo'),
        hi: hp[0], lo: hp[1],
        r: row[2] | 0, g: row[3] | 0, b: row[4] | 0,
        dur: a.t === 'v' ? (row[5] | 0) : 0
      };
      if (a.t === 'v') {
        var p2 = deepHexParts(row[6]), p3 = deepHexParts(row[7]);
        it.h2hi = p2[0]; it.h2lo = p2[1]; it.h3hi = p3[0]; it.h3lo = p3[1];
      }
      items.push(it);
    }
    return items;
  }
  function deepRunGroupingSync(items, seq) {
    var groups = [];
    try {
      groups = similarMerge(items, function (done, total) {
        if (seq !== S.deep.groupsVersion) return;
        S.deep.groupDone = done; S.deep.groupTotal = total;
        deepSetProgressUI('group');
      }) || [];
    } catch (e) { groups = []; }
    deepOnGroupsResult(groups, seq, items.length);
  }
  function deepStartSimilarGrouping(force) {
    if (!S.deep.ready || S.deep.status === 'scanning') return;
    if (S.deep.groupsStatus === 'grouping' && !force) return;
    if (force) deepInvalidateGrouping();
    var items = deepSimilarItems();
    var seq = ++S.deep.groupsVersion;
    S.deep.groupsStatus = 'grouping';
    S.deep.groupsRaw = null; S.deep.simList = []; S.deep._simMap = {};
    S.deep.groupDone = 0; S.deep.groupTotal = items.length;
    if (items.length < 2) {
      S.deep.groupsStatus = 'done'; S.deep.groupsRaw = []; S.deep.groupDone = items.length; S.deep.groupTotal = items.length;
      deepRebuildCats(); if (S.screen === 'deep') renderDeep();
      return;
    }
    var started = false;
    try {
      if (window.Worker && window.Blob && window.URL && URL.createObjectURL) {
        var src = similarMerge.toString() + '\n' +
          'self.onmessage=function(ev){var d=ev.data||{};try{var g=similarMerge(d.items,function(done,total){self.postMessage({seq:d.seq,progress:true,done:done,total:total});});self.postMessage({seq:d.seq,groups:g});}catch(e){self.postMessage({seq:d.seq,err:String(e&&e.message||e)});}};';
        var url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
        var w = new Worker(url);
        S.deep.worker = w;
        w.onmessage = function (ev) {
          var d = ev.data || {};
          if (d.seq !== seq || seq !== S.deep.groupsVersion) return;
          if (d.progress) {
            S.deep.groupDone = d.done || 0; S.deep.groupTotal = d.total || 0;
            deepSetProgressUI('group');
            return;
          }
          if (d.err) {
            try { w.terminate(); } catch (e) {}
            if (S.deep.worker === w) S.deep.worker = null;
            try { URL.revokeObjectURL(url); } catch (e) {}
            deepRunGroupingSync(items, seq);
            return;
          }
          try { w.terminate(); } catch (e) {}
          if (S.deep.worker === w) S.deep.worker = null;
          try { URL.revokeObjectURL(url); } catch (e) {}
          deepOnGroupsResult(d.groups || [], seq, items.length);
        };
        w.onerror = function () {
          if (seq !== S.deep.groupsVersion) return;
          try { w.terminate(); } catch (e) {}
          if (S.deep.worker === w) S.deep.worker = null;
          try { URL.revokeObjectURL(url); } catch (e) {}
          deepRunGroupingSync(items, seq);
        };
        if (S.deep.worker === w) {
          w.postMessage({ seq: seq, items: items });
          started = true;
        } else {
          try { URL.revokeObjectURL(url); } catch (e) {}
        }
      }
    } catch (e) { started = false; }
    if (!started) {
      if (S.deep.worker) { try { S.deep.worker.terminate(); } catch (e) {} S.deep.worker = null; }
      setTimeout(function () { if (seq === S.deep.groupsVersion) deepRunGroupingSync(items, seq); }, 0);
    }
    if (S.screen === 'deep') renderDeep();
  }
  function deepOnGroupsResult(groups, seq, itemCount) {
    if (seq !== S.deep.groupsVersion) return;
    S.deep.groupsStatus = 'done';
    S.deep.groupsRaw = Array.isArray(groups) ? groups : [];
    S.deep.groupDone = itemCount; S.deep.groupTotal = itemCount;
    deepRebuildCats();
    deepMaybeAutoExact();
    if (S.screen === 'deep') renderDeep();
    if (S.screen === 'home') renderHome();
  }
  function deepInvalidateGrouping() {
    S.deep.groupsVersion++;
    if (S.deep.worker) { try { S.deep.worker.terminate(); } catch (e) {} S.deep.worker = null; }
    S.deep.groupsStatus = 'idle'; S.deep.groupsRaw = null; S.deep.simList = []; S.deep._simMap = {};
    S.deep.groupDone = 0; S.deep.groupTotal = 0;
    S.deep.picks.sim = {};
    for (var k in S.deep.expanded) {
      if (Object.prototype.hasOwnProperty.call(S.deep.expanded, k) && k.indexOf('s:') === 0) delete S.deep.expanded[k];
    }
  }
  function deepInvalidateExact() {
    var ex = S.deep.exact;
    if (ex.status === 'verifying') {
      try { if (deepHasBridge('cancelDuplicates')) window.bridge.cancelDuplicates(); } catch (e) {}
    }
    deepNextSeq('dupSeq');
    ex.seq = 0; ex.status = 'idle'; ex.raw = []; ex.list = []; ex.done = 0; ex.total = 0;
    ex.candidates = []; ex.capped = false; ex.cappedCount = 0; ex.err = ''; ex.autoStarted = false;
    S.deep.picks.exact = {}; S.deep._exactMap = {};
    for (var k in S.deep.expanded) {
      if (Object.prototype.hasOwnProperty.call(S.deep.expanded, k) && k.indexOf('e:') === 0) delete S.deep.expanded[k];
    }
  }
  function deepExactCandidates() {
    var scope = deepScopeAssets(), map = {};
    for (var i = 0; i < scope.length; i++) {
      var a = scope[i];
      if (a.t !== 'i' && a.t !== 'v') continue;
      var row = deepRowFor(a);
      if (!row) continue;
      var key = a.t + '|' + (a.s || 0) + '|' + row[1] + '|' + (row[2] | 0) + ',' + (row[3] | 0) + ',' + (row[4] | 0);
      if (a.t === 'v') key += '|' + (row[5] | 0) + '|' + row[6] + '|' + row[7];
      if (!map[key]) map[key] = [];
      map[key].push(a.id);
    }
    var groups = [];
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
      if (map[k].length >= 2) groups.push(map[k]);
    }
    groups.sort(function (g1, g2) {
      var s1 = deepSizeOf(g1), s2 = deepSizeOf(g2);
      if (s2 !== s1) return s2 - s1;
      return g2.length - g1.length;
    });
    var capped = false, out = [], items = 0, LIMIT_G = 1000, LIMIT_I = 6000;
    for (i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (out.length >= LIMIT_G || (items + g.length) > LIMIT_I) { capped = true; break; }
      out.push(g); items += g.length;
    }
    return { groups: out, capped: capped };
  }
  function startDeepExactVerify() {
    var ex = S.deep.exact;
    if (!S.deep.ready || S.deep.status === 'scanning') { toast('请先完成深度扫描'); return; }
    if (ex.status === 'verifying') return;
    if (!deepHasBridge('verifyDuplicates')) { toast('当前环境不支持逐字节核对'); return; }
    var cand = deepExactCandidates();
    if (!cand.groups.length) {
      deepNextSeq('dupSeq');
      ex.status = 'done'; ex.raw = []; ex.list = []; ex.done = 0; ex.total = 0;
      ex.candidates = []; ex.capped = cand.capped; ex.err = ''; ex.autoStarted = true;
      deepRebuildCats(); if (S.screen === 'deep') renderDeep();
      return;
    }
    var seq = deepNextSeq('dupSeq');
    ex.seq = seq; ex.status = 'verifying'; ex.done = 0; ex.total = cand.groups.length;
    ex.candidates = cand.groups; ex.capped = cand.capped; ex.err = ''; ex.autoStarted = true;
    S.deep.picks.exact = {};
    try { window.bridge.verifyDuplicates(JSON.stringify(cand.groups), seq); }
    catch (e) { ex.status = 'idle'; toast('启动核对失败'); renderDeep(); return; }
    renderDeep();
  }
  function deepCancelExact() {
    var ex = S.deep.exact;
    if (ex.status !== 'verifying') return;
    try { if (deepHasBridge('cancelDuplicates')) window.bridge.cancelDuplicates(); } catch (e) {}
    deepNextSeq('dupSeq');
    ex.status = 'canceled'; ex.done = 0; ex.total = 0; ex.seq = 0;
    renderDeep();
  }
  function deepMaybeAutoExact() {
    var ex = S.deep.exact;
    if (!S.deep.ready || S.deep.status === 'scanning') return;
    if (S.deep.view !== 'dup' || S.deep.viewState.dup.tab !== 'exact') return;
    if (ex.status !== 'idle' || ex.autoStarted) return;
    ex.autoStarted = true;
    startDeepExactVerify();
  }
  function deepOnDupProgress(done, total, taskId) {
    var ex = S.deep.exact;
    if (!taskId || taskId !== ex.seq) return;
    ex.status = 'verifying'; ex.done = done || 0; ex.total = total || ex.total || 0;
    deepSetProgressUI('exact');
  }
  function deepOnDupResult(json, taskId) {
    var ex = S.deep.exact;
    if (!taskId || taskId !== ex.seq) return;
    var arr = [];
    try { arr = JSON.parse(json || '[]'); } catch (e) { arr = []; ex.err = '核对结果读取失败'; }
    if (!Array.isArray(arr)) arr = [];
    ex.raw = arr; ex.list = []; ex.status = 'done'; ex.done = ex.total; ex.autoStarted = true;
    deepRebuildCats();
    if (S.screen === 'deep') renderDeep();
  }
  function deepHashPartsForRow(row) {
    return row ? { h1: String(row[1] || ''), h2: String(row[6] || ''), h3: String(row[7] || '') } : null;
  }
  function deepGroupDistance(a, b) {
    var ra = deepRowFor(a), rb = deepRowFor(b);
    if (!ra || !rb) return { d: 99, col: 999 };
    var d = deepHashDist(ra[1], rb[1]);
    if (a.t === 'v' && b.t === 'v') {
      d = Math.max(d, deepHashDist(ra[6], rb[6]), deepHashDist(ra[7], rb[7]));
    }
    var col = Math.abs((ra[2] | 0) - (rb[2] | 0)) + Math.abs((ra[3] | 0) - (rb[3] | 0)) + Math.abs((ra[4] | 0) - (rb[4] | 0));
    return { d: d, col: col };
  }
  function deepGroupHash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(16);
  }
  function deepMakeGroup(rawMembers, exact) {
    if (!Array.isArray(rawMembers)) return null;
    var active = [];
    for (var i = 0; i < rawMembers.length; i++) {
      var id = Number(rawMembers[i]), a = S.byId[id];
      if (!a || !validAccessible(a) || S.state.trash[id] || isCompanionVideo(a)) continue;
      if (active.indexOf(id) < 0) active.push(id);
    }
    if (active.length < 2) return null;
    var keepId = active[0], keepRank = -1;
    for (i = 0; i < active.length; i++) {
      var a1 = S.byId[active[i]];
      var r = deepProtectionRank(a1);
      if (r > keepRank) { keepRank = r; keepId = a1.id; }
    }
    if (keepRank <= 0) {
      keepId = active[0];
      var best = S.byId[keepId], bestArea = (best.w || 0) * (best.h || 0);
      var bestRow = deepRowFor(best), bestSharp = bestRow ? (+bestRow[11] || 0) : 0;
      for (i = 1; i < active.length; i++) {
        var cur = S.byId[active[i]], area = (cur.w || 0) * (cur.h || 0);
        var cr = deepRowFor(cur), sharp = cr ? (+cr[11] || 0) : 0;
        var better = false;
        if (area !== bestArea) better = area > bestArea;
        else if (sharp !== bestSharp) better = sharp > bestSharp;
        else if ((cur.s || 0) !== (best.s || 0)) better = (cur.s || 0) > (best.s || 0);
        else if ((cur.d || 0) !== (best.d || 0)) better = (cur.d || 0) > (best.d || 0);
        else better = cur.id < best.id;
        if (better) { keepId = cur.id; best = cur; bestArea = area; bestSharp = sharp; }
      }
    }
    var keepA = S.byId[keepId], keepRow = deepRowFor(keepA);
    var reason = '';
    if (keepRank > 0) reason = deepProtectReason(keepA);
    else {
      var compare = active[0] === keepId ? (active.length > 1 ? S.byId[active[1]] : keepA) : S.byId[active[0]];
      var ka = (keepA.w || 0) * (keepA.h || 0), ca = (compare.w || 0) * (compare.h || 0);
      var kr = deepRowFor(keepA), cr2 = deepRowFor(compare);
      var ks = kr ? (+kr[11] || 0) : 0, cs = cr2 ? (+cr2[11] || 0) : 0;
      if (ka > ca) reason = '分辨率更高';
      else if (ks > cs) reason = '画面更清晰';
      else if ((keepA.s || 0) > (compare.s || 0)) reason = '文件更大';
      else if ((keepA.d || 0) > (compare.d || 0)) reason = '拍摄时间较新';
      else reason = '默认保留';
    }
    var others = [];
    for (i = 0; i < active.length; i++) if (active[i] !== keepId) others.push(S.byId[active[i]]);
    others.sort(function (a1, a2) {
      var diff = ((a2.w || 0) * (a2.h || 0)) - ((a1.w || 0) * (a1.h || 0));
      if (diff) return diff;
      return (a2.s || 0) - (a1.s || 0);
    });
    var members = [keepId];
    for (i = 0; i < others.length; i++) members.push(others[i].id);
    var confLabel = '内容相同', conf = 'exact';
    if (!exact) {
      var maxD = 0, maxCol = 0;
      for (i = 1; i < members.length; i++) {
        var dist = deepGroupDistance(keepA, S.byId[members[i]]);
        if (dist.d > maxD) maxD = dist.d;
        if (dist.col > maxCol) maxCol = dist.col;
      }
      if (maxD <= 2 && maxCol <= 24) { conf = 'high'; confLabel = '高可信'; }
      else if (maxD <= 4 && maxCol <= 60) { conf = 'medium'; confLabel = '中可信'; }
      else { conf = 'low'; confLabel = '低可信'; }
    }
    var rawSorted = rawMembers.map(function (x) { return Number(x); }).filter(function (x, idx, arr) { return arr.indexOf(x) === idx; }).sort(function (x, y) { return x - y; }).join('-');
    var gid = (exact ? 'e:' : 's:') + deepGroupHash(rawSorted + '|' + (exact ? 'x' : 's'));
    var total = 0;
    for (i = 0; i < members.length; i++) { var mm = S.byId[members[i]]; if (mm) total += mm.s || 0; }
    var saveSize = Math.max(0, total - (keepA.s || 0));
    return { gid: gid, members: members, count: members.length, keepId: keepId, keep: keepA, reason: reason, conf: conf, confLabel: confLabel, exact: !!exact, saveSize: saveSize, totalSize: total };
  }
  function deepGroupRawKey(g) {
    var arr = [];
    for (var i = 0; i < g.members.length; i++) {
      var a = S.byId[g.members[i]];
      if (a && validAccessible(a) && !S.state.trash[a.id]) arr.push(a.id);
    }
    arr.sort(function (x, y) { return x - y; });
    return arr.join('-');
  }
  function deepRefreshGroupInfos() {
    var sim = [], simMap = {}, i;
    if (S.deep.groupsStatus === 'done' && Array.isArray(S.deep.groupsRaw)) {
      for (i = 0; i < S.deep.groupsRaw.length; i++) {
        var g = deepMakeGroup(S.deep.groupsRaw[i], false);
        if (!g) continue;
        sim.push(g);
        for (var j = 0; j < g.members.length; j++) simMap[g.members[j]] = g;
      }
    }
    S.deep.simList = sim; S.deep._simMap = simMap;
    var exList = [], exMap = {};
    var ex = S.deep.exact;
    if (ex.status === 'done' && Array.isArray(ex.raw)) {
      for (i = 0; i < ex.raw.length; i++) {
        var eg = deepMakeGroup(ex.raw[i], true);
        if (!eg) continue;
        exList.push(eg);
        for (var k = 0; k < eg.members.length; k++) exMap[eg.members[k]] = eg;
      }
    }
    ex.list = exList; S.deep._exactMap = exMap;
  }
  function deepShotInfo(a, now) {
    var age = now - (a.d || now);
    if (age < 0) age = 0;
    var old = age > 365 * 86400000;
    return { id: a.id, exp: old ? '旧截图超过 1 年' : '', suggest: old };
  }
  function deepIsRecordingVideo(a) {
    var s = String(a.n || '') + ' ' + String(a.b || '');
    return /屏幕录制|录屏|屏幕记录|screen[ _-]?record|screenrecord|screencast/i.test(s);
  }
  function deepLowFlags(row, sens) {
    var lum = +row[8] || 0, darkFrac = +row[9] || 0, brightFrac = +row[10] || 0, sharp = +row[11] || 0;
    var cfg;
    if (sens === 'low') cfg = { blur: 45, dark: 18, brightMean: 235, brightFrac: 0.65 };
    else if (sens === 'high') cfg = { blur: 150, dark: 38, brightMean: 215, brightFrac: 0.45 };
    else cfg = { blur: 90, dark: 28, brightMean: 225, brightFrac: 0.55 };
    var cats = S.prefs.deepCats || {};
    var flags = [], sureAny = false, score = 0;
    if (cats.blur !== false && sharp < cfg.blur) {
      var sb = sharp < Math.max(20, cfg.blur * 0.30) && lum > cfg.dark + 5 && lum < 225;
      flags.push({ key: 'blur', label: '模糊', sure: sb });
      score += Math.max(1, cfg.blur - sharp);
      if (sb) sureAny = true;
    }
    if (cats.dark !== false && lum < cfg.dark) {
      var sd = lum < cfg.dark - 10 && (sharp < 70 || lum < 8);
      flags.push({ key: 'dark', label: '过暗', sure: sd });
      score += Math.max(1, cfg.dark - lum);
      if (sd) sureAny = true;
    }
    if (cats.bright !== false && lum > cfg.brightMean && brightFrac > cfg.brightFrac) {
      var sbr = lum > cfg.brightMean + 8 && brightFrac > Math.min(1, cfg.brightFrac + 0.15) && sharp < 600;
      flags.push({ key: 'bright', label: '过曝', sure: sbr });
      score += Math.max(1, lum - cfg.brightMean);
      if (sbr) sureAny = true;
    }
    if (cats.accidental !== false && sharp < 20 && lum >= 20 && lum <= 235 && darkFrac < 0.85 && brightFrac < 0.85) {
      var sa = sharp < 8;
      flags.push({ key: 'accidental', label: '疑似误拍', sure: sa });
      score += Math.max(1, 20 - sharp);
      if (sa) sureAny = true;
    }
    return { flags: flags, sure: sureAny, score: score };
  }
  function deepRefreshDerived() {
    var scope = deepScopeAssets(), now = Date.now();
    var low = [], shot = [], video = [], large = [];
    var sens = S.prefs.deepSens || 'standard';
    for (var i = 0; i < scope.length; i++) {
      var a = scope[i];
      if (isCompanionVideo(a)) continue;
      if ((a.s || 0) >= DEEP_LARGE) large.push(a);
      if (a.t === 'v') {
        var rec = deepIsRecordingVideo(a);
        var oldRec = rec && a.d && (now - a.d) > DEEP_REC_OLD_MS;
        var vg = S.deep._simMap[a.id] || null;
        video.push({ id: a.id, rec: rec, oldRec: !!oldRec, group: vg });
      } else if (a.sc) {
        var si = deepShotInfo(a, now);
        shot.push(si);
      } else {
        var row = deepRowFor(a);
        if (!row) continue;
        var lf = deepLowFlags(row, sens);
        if (!lf.flags.length) continue;
        low.push({ id: a.id, flags: lf.flags, sure: lf.sure, score: lf.score });
      }
    }
    low.sort(function (x, y) {
      if (x.sure !== y.sure) return x.sure ? -1 : 1;
      if (y.score !== x.score) return y.score - x.score;
      var ax = S.byId[x.id], ay = S.byId[y.id];
      return ((ay && ay.s) || 0) - ((ax && ax.s) || 0);
    });
    shot.sort(function (x, y) {
      if (x.suggest !== y.suggest) return x.suggest ? -1 : 1;
      if (!!x.exp !== !!y.exp) return x.exp ? -1 : 1;
      var ax2 = S.byId[x.id], ay2 = S.byId[y.id];
      return ((ax2 && ax2.d) || 0) - ((ay2 && ay2.d) || 0);
    });
    video.sort(function (x, y) {
      if (!!x.group !== !!y.group) return x.group ? -1 : 1;
      if (x.rec !== y.rec) return x.rec ? -1 : 1;
      var ax3 = S.byId[x.id], ay3 = S.byId[y.id];
      return ((ay3 && ay3.s) || 0) - ((ax3 && ax3.s) || 0);
    });
    large.sort(function (a1, a2) { return (a2.s || 0) - (a1.s || 0); });
    S.deep.derived = { low: low, shot: shot, video: video, large: large };
  }
  function deepGroupConfLabel(g) { return g ? (g.exact ? '内容相同' : g.confLabel) : ''; }
  function deepSelectSet() { return { dup: {}, low: {}, shot: {}, video: {} }; }
  function deepRebuildCats() {
    if (!S.deep.ready) {
      S.deep.simList = []; S.deep._simMap = {};
      S.deep.exact.list = []; S.deep._exactMap = {};
      S.deep.derived = { low: [], shot: [], video: [], large: [] };
      S.deep.cats = {
        dup: { ids: [], size: 0, groups: 0 },
        low: { ids: [], size: 0 }, shot: { ids: [], size: 0 },
        video: { ids: [], size: 0 },
        large: { ids: [], size: 0, count: 0 }
      };
      S.deep.estimateBytes = 0;
      S.deep.picks = { sim: {}, exact: {}, low: {}, shot: {}, video: {}, large: {} };
      deepSaveMeta();
      return;
    }
    deepRefreshGroupInfos();
    deepRefreshDerived();
    var d = S.deep.derived;
    var dupSet = {}, lowSet = {}, shotSet = {}, videoSet = {}, i, j;
    var ex = S.deep.exact, sim = S.deep.simList;
    for (i = 0; i < ex.list.length; i++) {
      var eg = ex.list[i];
      for (j = 0; j < eg.members.length; j++) {
        var eid = eg.members[j];
        if (eid === eg.keepId) continue;
        var ea = S.byId[eid];
        if (ea && !deepProtectReason(ea)) dupSet[eid] = true;
      }
    }
    for (i = 0; i < sim.length; i++) {
      var sg = sim[i];
      if (sg.conf !== 'high') continue;
      for (j = 0; j < sg.members.length; j++) {
        var sid = sg.members[j];
        if (sid === sg.keepId) continue;
        var sa = S.byId[sid];
        if (sa && !deepProtectReason(sa)) dupSet[sid] = true;
      }
    }
    for (i = 0; i < d.low.length; i++) {
      var li = d.low[i];
      if (!li.sure) continue;
      var la = S.byId[li.id];
      if (la && !deepProtectReason(la)) lowSet[li.id] = true;
    }
    for (i = 0; i < d.shot.length; i++) {
      var si = d.shot[i];
      if (!si.suggest) continue;
      var sha = S.byId[si.id];
      if (sha && !deepProtectReason(sha)) shotSet[si.id] = true;
    }
    for (i = 0; i < d.video.length; i++) {
      var vi = d.video[i], va = S.byId[vi.id];
      if (!va || deepProtectReason(va)) continue;
      var addV = false;
      if (vi.group && vi.group.conf === 'high' && vi.id !== vi.group.keepId) addV = true;
      if (vi.rec && vi.oldRec && !(vi.group && vi.group.conf === 'high' && vi.id === vi.group.keepId)) addV = true;
      if (addV) videoSet[vi.id] = true;
    }
    var dupIds = Object.keys(dupSet).map(Number);
    var lowIds = Object.keys(lowSet).map(Number);
    var shotIds = Object.keys(shotSet).map(Number);
    var videoIds = Object.keys(videoSet).map(Number);
    var simKeys = {}, extraExact = 0;
    for (i = 0; i < sim.length; i++) simKeys[deepGroupRawKey(sim[i])] = true;
    for (i = 0; i < ex.list.length; i++) if (!simKeys[deepGroupRawKey(ex.list[i])]) extraExact++;
    var largeSize = 0;
    for (i = 0; i < d.large.length; i++) largeSize += d.large[i].s || 0;
    S.deep.cats = {
      dup: { ids: dupIds, size: deepSizeOf(dupIds), groups: sim.length + extraExact },
      low: { ids: lowIds, size: deepSizeOf(lowIds) },
      shot: { ids: shotIds, size: deepSizeOf(shotIds) },
      video: { ids: videoIds, size: deepSizeOf(videoIds) },
      large: { ids: [], size: largeSize, count: d.large.length }
    };
    var est = {};
    for (i = 0; i < dupIds.length; i++) est[dupIds[i]] = true;
    for (i = 0; i < lowIds.length; i++) est[lowIds[i]] = true;
    for (i = 0; i < shotIds.length; i++) est[shotIds[i]] = true;
    for (i = 0; i < videoIds.length; i++) est[videoIds[i]] = true;
    S.deep.estimateBytes = deepSumIdSet(est);
    deepCleanPicks();
    deepSaveMeta();
  }
  function deepValidPickIdsFor(key) {
    var set = {};
    if (key === 'sim') { for (var i = 0; i < S.deep.simList.length; i++) for (var j = 0; j < S.deep.simList[i].members.length; j++) set[S.deep.simList[i].members[j]] = true; }
    else if (key === 'exact') { for (i = 0; i < S.deep.exact.list.length; i++) for (j = 0; j < S.deep.exact.list[i].members.length; j++) set[S.deep.exact.list[i].members[j]] = true; }
    else if (key === 'low') { for (i = 0; i < S.deep.derived.low.length; i++) set[S.deep.derived.low[i].id] = true; }
    else if (key === 'shot') { for (i = 0; i < S.deep.derived.shot.length; i++) set[S.deep.derived.shot[i].id] = true; }
    else if (key === 'video') { for (i = 0; i < S.deep.derived.video.length; i++) set[S.deep.derived.video[i].id] = true; }
    else if (key === 'large') { for (i = 0; i < S.deep.derived.large.length; i++) set[S.deep.derived.large[i].id] = true; }
    return set;
  }
  function deepCleanPicks() {
    var keys = ['sim', 'exact', 'low', 'shot', 'video', 'large'];
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i], map = S.deep.picks[key];
      if (!map) { map = {}; S.deep.picks[key] = map; continue; }
      var valid = deepValidPickIdsFor(key);
      for (var id in map) {
        if (!Object.prototype.hasOwnProperty.call(map, id)) continue;
        var a = S.byId[id];
        if (!valid[id] || !a || deepPickBlockedReason(key, id)) delete map[id];
      }
    }
  }
  function deepMaybeAutoExactLater() {}
  // ---------- deep clean UI (stage 3) ----------
  function deepPct(done, total) { if (!(total > 0)) return 0; return Math.max(0, Math.min(100, Math.floor(done * 100 / total))); }
  function deepSensLabel() { var v = S.prefs.deepSens || 'standard'; return v === 'low' ? '保守' : (v === 'high' ? '灵敏' : '标准'); }
  function deepShortProtect(a) {
    var r = deepProtectionRank(a);
    if (r === 6) return '已保护'; if (r === 5) return '已收藏'; if (r === 4) return '已保留';
    if (r === 3) return '已归档'; if (r === 2) return '目录保护'; if (r === 1) return '近期原片';
    return '';
  }
  function deepBadge(text, cls) { return '<span class="deep-badge' + (cls ? ' ' + cls : '') + '">' + esc(text) + '</span>'; }
  function deepProtectChip(a) {
    var id = a.id, manual = !!(S.state.protect && S.state.protect[id]), r = deepProtectionRank(a);
    if (manual) return '<button type="button" class="deep-chip-btn on" data-deep-action="toggle-protect" data-id="' + id + '">' + icon('shield') + ' 已保护</button>';
    if (r > 0) return '<span class="deep-chip-btn on" title="' + esc(deepProtectReason(a)) + '">' + icon('shield') + ' ' + deepShortProtect(a) + '</span>';
    return '<button type="button" class="deep-chip-btn" data-deep-action="toggle-protect" data-id="' + id + '">' + icon('shield') + ' 保护</button>';
  }
  function deepGroupSuggestedIds(g) {
    var out = [];
    if (!g) return out;
    for (var i = 0; i < g.members.length; i++) {
      var id = g.members[i]; if (id === g.keepId) continue;
      var a = S.byId[id];
      if (!a || !validAccessible(a) || S.state.trash[id] || S.state.keep[id] || S.state.filed[id] || S.state.gone[id]) continue;
      if (deepProtectReason(a)) continue;
      out.push(id);
    }
    return out;
  }
  function deepVideoIsSuggested(vi) {
    if (!vi) return false;
    if (vi.group && vi.group.conf === 'high' && vi.id !== vi.group.keepId) return true;
    if (vi.group && vi.group.conf === 'high' && vi.id === vi.group.keepId) return false;
    return !!(vi.rec && vi.oldRec);
  }
  function deepVideoSuggestedIds() {
    var out = [], d = S.deep.derived.video || [];
    for (var i = 0; i < d.length; i++) {
      var vi = d[i], a = S.byId[vi.id];
      if (!a || !deepVideoIsSuggested(vi) || deepProtectReason(a)) continue;
      out.push(vi.id);
    }
    return out;
  }
  function deepAssetRow(a, key, opts) {
    opts = opts || {};
    var sel = !!opts.sel, locked = !!opts.locked, badges = opts.badges || [];
    var html = '<div class="deep-asset' + (sel ? ' sel' : '') + (locked ? ' locked' : '') + '" data-deep-action="toggle-pick" data-key="' + key + '" data-id="' + a.id + '"' + (locked ? ' data-locked="1"' : '') + '>';
    html += '<div class="deep-asset-thumb"><img loading="lazy" decoding="async" src="' + thumbUrl(a, 256) + '" alt="">';
    html += '<span class="deep-thumb-sel">' + icon(locked ? 'shield' : (sel ? 'check' : 'plus')) + '</span>';
    if (a.t === 'v') html += '<span class="deep-duration">' + fmtDur(a.du || 0) + '</span>';
    html += '</div>';
    html += '<div class="deep-asset-main"><b>' + esc(opts.title || a.n || '') + '</b><small>' + esc(opts.meta || '') + '</small><div class="deep-badges">';
    for (var i = 0; i < badges.length; i++) html += badges[i];
    if (opts.preview) html += '<button type="button" class="deep-chip-btn" data-deep-action="preview" data-key="' + key + '" data-id="' + a.id + '">' + icon(a.t === 'v' ? 'play' : 'open') + ' ' + (a.t === 'v' ? '播放' : '查看') + '</button>';
    html += deepProtectChip(a);
    html += '</div></div></div>';
    return html;
  }
  function deepActionBar(key) {
    var map = S.deep.picks[key] || {};
    var n = deepLen(map), size = deepSumIdSet(map);
    if (!n) return '';
    return '<div class="deep-actionbar"><div class="deep-action-text"><b>已选 ' + fmtNum(n) + ' 项</b><span>' + fmtSize(size) + '</span></div>' +
      '<button type="button" class="btn small" data-deep-action="clear-picks" data-key="' + key + '">清空</button>' +
      '<button type="button" class="btn primary small" data-deep-action="review" data-key="' + key + '">复核</button></div>';
  }
  function deepGateHtml() {
    if (S.deep.status === 'scanning') {
      return deepProgressCard('scan', '正在扫描相册', '只在本机分析') +
        '<div class="deep-tools"><span class="deep-tools-note">扫描完成前不会显示旧列表</span><button type="button" class="btn small" data-deep-action="cancel-scan">暂停</button></div>';
    }
    var scanned = S.deep.scanned;
    return '<div class="deep-empty"><div class="deep-empty-ico">' + icon('broom') + '</div>' +
      '<b>' + (scanned ? '暂未分析相册' : '先扫描一次相册') + '</b>' +
      '<p>' + (S.deep.lowPower ? '当前电量较低且未充电，已跳过自动扫描。' : '深度清理需要在本机分析照片内容，不会上传任何文件。') + '</p>' +
      '<button type="button" class="btn primary" data-deep-action="scan">开始扫描</button></div>';
  }
  function deepHomeHtml() {
    var d = S.deep, scanning = d.status === 'scanning';
    var est = d.ready ? fmtSize(d.estimateBytes || 0) : '—';
    var sub = '';
    if (scanning) sub = '正在扫描相册 · 已检查 ' + fmtNum(d.scanDone || 0) + ' / ' + fmtNum(d.scanTotal || 0);
    else if (d.groupsStatus === 'grouping') sub = '正在整理相似内容 · ' + fmtNum(d.groupDone || 0) + ' / ' + fmtNum(d.groupTotal || 0);
    else if (d.ready) sub = '上次扫描 ' + fmtDate(d.lastScan || 0);
    else sub = '扫描一次相册，找出重复、低质量、旧截图与大文件';
    var html = '<div class="deep-hero">' +
      '<div class="deep-hero-top"><span class="deep-hero-ico">' + icon('broom') + '</span><div class="deep-hero-label">预计可释放</div></div>' +
      '<div class="deep-hero-size">' + est + '</div>' +
      '<div class="deep-hero-sub">' + esc(sub) + '</div>';
    if (scanning) {
      html += '<div class="deep-scanbar"><i data-deep-prog-fill="scan" style="width:' + deepPct(d.scanDone, d.scanTotal) + '%"></i></div>' +
        '<div class="deep-progress-foot"><span data-deep-prog-text="scan">' + fmtNum(d.scanDone || 0) + ' / ' + fmtNum(d.scanTotal || 0) + '</span><span>只在本机分析</span></div>';
    } else if (d.groupsStatus === 'grouping') {
      html += '<div class="deep-scanbar"><i data-deep-prog-fill="group" style="width:' + deepPct(d.groupDone, d.groupTotal) + '%"></i></div>' +
        '<div class="deep-progress-foot"><span data-deep-prog-text="group">' + fmtNum(d.groupDone || 0) + ' / ' + fmtNum(d.groupTotal || 0) + '</span><span>相似内容整理中</span></div>';
    }
    html += '<div class="deep-hero-actions">';
    if (scanning) html += '<button type="button" class="btn small" data-deep-action="cancel-scan">暂停扫描</button>';
    else if (d.ready) {
      html += '<button type="button" class="btn small" data-deep-action="scan">检查新增</button>';
      html += '<button type="button" class="btn small" data-deep-action="scan" data-force="1">重新扫描</button>';
      if (d.groupsStatus === 'idle') html += '<button type="button" class="btn small" data-deep-action="group-start">整理相似</button>';
    } else html += '<button type="button" class="btn primary small" data-deep-action="scan">开始扫描</button>';
    html += '</div></div>';
    if (d.lowPower && !scanning) html += '<div class="deep-note">当前电量较低且未充电，已跳过自动扫描；可手动开始。</div>';
    var cats = d.cats || {};
    var rows = [
      { go: 'dup', ic: 'similar', name: '重复与相似', sub: '内容相同与连拍相似', size: cats.dup && cats.dup.size, count: (cats.dup && cats.dup.groups ? fmtNum(cats.dup.groups) + ' 组' : '') },
      { go: 'low', ic: 'photos', name: '低质量照片', sub: '模糊、过暗、过曝与误拍', size: cats.low && cats.low.size, count: (cats.low && cats.low.ids ? fmtNum(cats.low.ids.length) + ' 张' : '') },
      { go: 'shot', ic: 'screenshot', name: '截图整理', sub: '旧截图标注与手动挑选', size: cats.shot && cats.shot.size, count: (cats.shot && cats.shot.ids ? fmtNum(cats.shot.ids.length) + ' 张' : '') },
      { go: 'video', ic: 'video', name: '视频与录屏', sub: '旧录屏与相似视频片段', size: cats.video && cats.video.size, count: (cats.video && cats.video.ids ? fmtNum(cats.video.ids.length) + ' 个' : '') },
      { go: 'large', ic: 'large', name: '大文件', sub: '50 MB 及以上，需自行挑选', size: cats.large && cats.large.size, count: (cats.large && cats.large.count ? fmtNum(cats.large.count) + ' 个' : '') }
    ];
    html += '<div class="section-head"><h2>分类清理</h2></div><div class="deep-cat-list">';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      html += '<button type="button" class="deep-row" data-deep-go="' + r.go + '">' +
        '<span class="deep-row-ico">' + icon(r.ic) + '</span>' +
        '<span class="deep-row-main"><b>' + r.name + '</b><small>' + r.sub + '</small></span>' +
        '<span class="deep-row-side"><b>' + (d.ready ? fmtSize(r.size || 0) : '—') + '</b><small>' + (d.ready ? r.count : '') + '</small></span>' +
        icon('chevron', 'row-chevron') + '</button>';
    }
    html += '</div><div class="deep-note">分类可能重叠，预计空间已按文件去重。大文件请自行挑选，不会自动选中。</div>';
    return html;
  }
  function deepGroupCard(g, key) {
    var picks = S.deep.picks[key] || {};
    var suggested = deepGroupSuggestedIds(g);
    var picked = 0;
    for (var i = 0; i < suggested.length; i++) if (picks[suggested[i]]) picked++;
    var allPicked = suggested.length > 0 && picked === suggested.length;
    var expanded = !!S.deep.expanded[g.gid];
    var show = expanded ? g.members : g.members.slice(0, 9);
    var html = '<div class="deep-group">' +
      '<div class="deep-group-head"><span class="deep-conf' + (g.exact ? ' exact' : ' ' + g.conf) + '">' + esc(g.confLabel) + '</span>' +
      '<span class="deep-count">' + fmtNum(g.count) + ' 张</span>' +
      '<span class="deep-group-save">可省 ' + fmtSize(g.saveSize) + '</span></div>' +
      '<div class="deep-group-reason">推荐保留：<b>' + esc(g.reason) + '</b>' + (g.keep && g.keep.n ? ' · ' + esc(g.keep.n) : '') + '</div>' +
      '<div class="deep-mem-grid">';
    for (i = 0; i < show.length; i++) {
      var id = show[i], a = S.byId[id]; if (!a) continue;
      var isKeep = id === g.keepId, rank = deepProtectionRank(a), manual = !!(S.state.protect && S.state.protect[id]);
      var sel = !!picks[id], locked = isKeep || rank > 0;
      var badge = '';
      if (isKeep) badge = '<span class="deep-mem-badge keep">推荐保留</span>';
      else if (rank > 0) badge = '<span class="deep-mem-badge prot">' + esc(deepShortProtect(a)) + '</span>';
      var protBtn = (manual || rank === 0) ? '<button type="button" class="deep-mem-protect' + (manual ? ' on' : '') + '" data-deep-action="toggle-protect" data-id="' + id + '">' + icon('shield') + '</button>' : '';
      html += '<div class="deep-mem' + (sel ? ' sel' : '') + (locked ? ' locked' : '') + '" data-deep-action="toggle-pick" data-key="' + key + '" data-id="' + id + '">' +
        '<img loading="lazy" decoding="async" src="' + thumbUrl(a, 256) + '" alt="">' + badge +
        '<span class="deep-mem-check">' + icon(locked ? 'shield' : (sel ? 'check' : 'plus')) + '</span>' + protBtn + '</div>';
    }
    html += '</div>';
    if (g.members.length > 9) {
      html += '<button type="button" class="deep-group-more" data-deep-action="expand" data-gid="' + esc(g.gid) + '">' + (expanded ? '收起' : '显示全部 ' + fmtNum(g.members.length) + ' 张') + '</button>';
    }
    if (suggested.length > 0 && (g.exact || g.conf === 'high')) {
      html += '<div class="deep-group-foot"><button type="button" class="btn tiny' + (allPicked ? '' : ' primary') + '" data-deep-action="pick-group" data-key="' + key + '" data-gid="' + esc(g.gid) + '">' + (allPicked ? '取消本组选择' : '选择本组建议清理') + '</button>' +
        (picked ? '<span class="deep-group-picked">已选 ' + picked + '</span>' : '') + '</div>';
    }
    html += '</div>';
    return html;
  }
  function deepDupHtml() {
    var vs = S.deep.viewState.dup, ex = S.deep.exact, tab = vs.tab || 'similar';
    var html = '<div class="deep-seg">' +
      '<button type="button" class="' + (tab === 'similar' ? 'active' : '') + '" data-deep-action="dup-tab" data-tab="similar">相似内容<em>' + fmtNum(S.deep.simList.length) + '</em></button>' +
      '<button type="button" class="' + (tab === 'exact' ? 'active' : '') + '" data-deep-action="dup-tab" data-tab="exact">内容完全相同<em>' + (ex.status === 'done' ? fmtNum(ex.list.length) : '…') + '</em></button>' +
      '</div>';
    var limit = vs.limit || 12;
    if (tab === 'similar') {
      html += '<div class="deep-intro">按内容指纹与颜色分组，优先保留更清晰、更完整的一张；高可信组建议清理，中低可信请人工确认。</div>';
      if (S.deep.groupsStatus === 'grouping') {
        return html + deepProgressCard('group', '正在整理相似内容', '本机计算') + '<div class="deep-note">完成后会显示分组，可继续手动选择。</div>';
      }
      if (S.deep.groupsStatus === 'idle') {
        return html + '<div class="deep-empty"><b>相似内容还没整理</b><p>点击下方按钮开始整理，或重新扫描。</p><button type="button" class="btn primary" data-deep-action="group-start">整理相似</button></div>';
      }
      if (!S.deep.simList.length) {
        return html + '<div class="deep-empty"><div class="deep-empty-ico">' + icon('similar') + '</div><b>没有发现相似内容</b><p>当前相册中没有达到相似阈值的分组。</p></div>';
      }
      var list = S.deep.simList.slice().sort(function (a, b) { return b.saveSize - a.saveSize; });
      var suggestedCount = 0;
      for (var gi = 0; gi < S.deep.simList.length; gi++) if (S.deep.simList[gi].conf === 'high') suggestedCount += deepGroupSuggestedIds(S.deep.simList[gi]).length;
      var pickedN = deepLen(S.deep.picks.sim || {});
      html += '<div class="deep-tools"><span class="deep-tools-note">高可信 ' + fmtNum(list.filter(function (g) { return g.conf === 'high'; }).length) + ' 组</span>' +
        '<button type="button" class="btn tiny" data-deep-action="select-page" data-key="sim">全选建议清理 ' + fmtNum(suggestedCount) + '</button>' +
        (pickedN ? '<button type="button" class="btn tiny" data-deep-action="clear-picks" data-key="sim">清空</button>' : '') + '</div>';
      var show = list.slice(0, limit);
      for (var i = 0; i < show.length; i++) html += deepGroupCard(show[i], 'sim');
      if (list.length > show.length) html += '<button type="button" class="btn block small deep-more" data-deep-action="more" data-key="dup">显示更多（还有 ' + fmtNum(list.length - show.length) + ' 组）</button>';
      return html + deepActionBar('sim');
    }
    html += '<div class="deep-intro">先用文件大小与内容指纹筛候选，再逐字节 SHA-256 核对；只有内容完全相同才归为一组。</div>';
    if (ex.status === 'verifying') {
      return html + deepProgressCard('exact', '正在逐字节核对', 'SHA-256') +
        '<div class="deep-tools"><span class="deep-tools-note">核对期间不会改动文件</span><button type="button" class="btn small" data-deep-action="cancel-exact">暂停核对</button></div>';
    }
    if (ex.status === 'idle' || ex.status === 'canceled') {
      return html + (ex.status === 'canceled' ? '<div class="deep-note">已暂停核对，可重新开始。</div>' : '') +
        '<div class="deep-empty"><div class="deep-empty-ico">' + icon('shield') + '</div><b>' + (ex.status === 'canceled' ? '核对已暂停' : '内容完全相同的文件需要逐字节核对') + '</b><p>会用候选组做 SHA-256 校验，只有完全一致才建议清理。</p>' +
        '<button type="button" class="btn primary" data-deep-action="exact-start">' + (ex.status === 'canceled' ? '重新开始核对' : '开始核对') + '</button></div>';
    }
    if (ex.err) html += '<div class="deep-note">' + esc(ex.err) + '</div>';
    if (ex.capped) html += '<div class="deep-note">候选较多，本次仅核对前 1000 组 / 6000 项。</div>';
    if (!ex.list.length) {
      return html + '<div class="deep-empty"><div class="deep-empty-ico">' + icon('shield') + '</div><b>没有内容完全相同的文件</b><p>已完成 SHA-256 核对。</p></div>';
    }
    var exList = ex.list.slice().sort(function (a, b) { return b.saveSize - a.saveSize; });
    var exSuggested = 0;
    for (var xi = 0; xi < S.deep.exact.list.length; xi++) exSuggested += deepGroupSuggestedIds(S.deep.exact.list[xi]).length;
    var exPicked = deepLen(S.deep.picks.exact || {});
    html += '<div class="deep-tools"><span class="deep-tools-note">完全一致 ' + fmtNum(exList.length) + ' 组</span>' +
      '<button type="button" class="btn tiny" data-deep-action="select-page" data-key="exact">全选建议清理 ' + fmtNum(exSuggested) + '</button>' +
      (exPicked ? '<button type="button" class="btn tiny" data-deep-action="clear-picks" data-key="exact">清空</button>' : '') + '</div>';
    var exShow = exList.slice(0, limit);
    for (i = 0; i < exShow.length; i++) html += deepGroupCard(exShow[i], 'exact');
    if (exList.length > exShow.length) html += '<button type="button" class="btn block small deep-more" data-deep-action="more" data-key="dup">显示更多（还有 ' + fmtNum(exList.length - exShow.length) + ' 组）</button>';
    return html + deepActionBar('exact');
  }
  function deepLowerChip(label, val, count, active, action, key) {
    return '<button type="button" class="chip' + (active ? ' active' : '') + '" data-deep-action="' + action + '" data-val="' + esc(val) + '" data-key="' + (key || '') + '">' + esc(label) + (count != null ? '<em>' + fmtNum(count) + '</em>' : '') + '</button>';
  }
  function deepLowHtml() {
    var vs = S.deep.viewState.low, items = S.deep.derived.low || [], filter = vs.filter || 'all';
    var counts = { all: items.length, sure: 0, blur: 0, dark: 0, bright: 0, accidental: 0 };
    var i, j;
    for (i = 0; i < items.length; i++) {
      if (items[i].sure) counts.sure++;
      for (j = 0; j < items[i].flags.length; j++) { var k = items[i].flags[j].key; if (counts[k] != null) counts[k]++; }
    }
    var list = [];
    for (i = 0; i < items.length; i++) {
      var it = items[i], ok = false;
      if (filter === 'all') ok = true;
      else if (filter === 'sure') ok = it.sure;
      else for (j = 0; j < it.flags.length; j++) if (it.flags[j].key === filter) ok = true;
      if (ok) list.push(it);
    }
    var html = '<div class="deep-intro">按清晰度、曝光与疑似误拍筛选；只自动推荐较有把握的项目。夜景、逆光、艺术虚化可能被误判，请复核。</div>';
    html += '<div class="deep-chips">' +
      deepLowerChip('全部', 'all', counts.all, filter === 'all', 'set-filter', 'low') +
      deepLowerChip('较有把握', 'sure', counts.sure, filter === 'sure', 'set-filter', 'low') +
      deepLowerChip('模糊', 'blur', counts.blur, filter === 'blur', 'set-filter', 'low') +
      deepLowerChip('过暗', 'dark', counts.dark, filter === 'dark', 'set-filter', 'low') +
      deepLowerChip('过曝', 'bright', counts.bright, filter === 'bright', 'set-filter', 'low') +
      deepLowerChip('疑似误拍', 'accidental', counts.accidental, filter === 'accidental', 'set-filter', 'low') +
      '</div>';
    var suggested = S.deep.cats.low ? S.deep.cats.low.ids.length : 0;
    var pickedN = deepLen(S.deep.picks.low || {});
    html += '<div class="deep-tools"><span class="deep-tools-note">灵敏度：' + deepSensLabel() + '</span>' +
      '<button type="button" class="btn tiny" data-deep-action="select-page" data-key="low">全选较有把握 ' + fmtNum(suggested) + '</button>' +
      (pickedN ? '<button type="button" class="btn tiny" data-deep-action="clear-picks" data-key="low">清空</button>' : '') + '</div>';
    if (!list.length) {
      return html + '<div class="deep-empty"><div class="deep-empty-ico">' + icon('photos') + '</div><b>这一组没有候选</b><p>可以调整灵敏度，或切换到其他分类查看。</p></div>';
    }
    var limit = vs.limit || 80, show = list.slice(0, limit);
    html += '<div class="deep-list">';
    for (i = 0; i < show.length; i++) {
      var li = show[i], a = S.byId[li.id]; if (!a) continue;
      var row = deepRowFor(a) || [];
      var badges = [];
      for (j = 0; j < li.flags.length; j++) badges.push(deepBadge(li.flags[j].label, li.flags[j].sure ? 'warn' : ''));
      if (row.length >= 12) { badges.push(deepBadge('清晰度 ' + Math.round(+row[11] || 0))); badges.push(deepBadge('亮度 ' + Math.round(+row[8] || 0))); }
      html += deepAssetRow(a, 'low', {
        sel: !!(S.deep.picks.low || {})[a.id],
        locked: !!deepProtectionRank(a),
        meta: fmtDate(a.d) + ' · ' + fmtSize(a.s) + ' · ' + deepDirOf(a),
        badges: badges, preview: true
      });
    }
    html += '</div>';
    if (list.length > show.length) html += '<button type="button" class="btn block small deep-more" data-deep-action="more" data-key="low">显示更多（还有 ' + fmtNum(list.length - show.length) + ' 张）</button>';
    return html + deepActionBar('low');
  }
  function deepShotHtml() {
    var vs = S.deep.viewState.shot, all = S.deep.derived.shot || [];
    var html = '<div class="deep-intro">截图按拍摄时间列出；超过 1 年的旧截图会标注建议清理，其余由你自行勾选。</div>';
    if (!all.length) return html + '<div class="deep-empty"><div class="deep-empty-ico">' + icon('screenshot') + '</div><b>没有截图</b></div>';
    var suggested = S.deep.cats.shot ? S.deep.cats.shot.ids.length : 0;
    var pickedN = deepLen(S.deep.picks.shot || {});
    html += '<div class="deep-tools"><span class="deep-tools-note">共 ' + fmtNum(all.length) + ' 张截图</span>' +
      '<button type="button" class="btn tiny" data-deep-action="select-page" data-key="shot">全选建议 ' + fmtNum(suggested) + '</button>' +
      (pickedN ? '<button type="button" class="btn tiny" data-deep-action="clear-picks" data-key="shot">清空</button>' : '') + '</div>';
    var limit = vs.limit || 80, show = all.slice(0, limit), i;
    html += '<div class="deep-list">';
    for (i = 0; i < show.length; i++) {
      var sh = show[i], a = S.byId[sh.id];
      if (!a) continue;
      var badges = [];
      if (sh.exp) badges.push(deepBadge(sh.exp, 'warn'));
      if (sh.suggest) badges.push(deepBadge('建议清理', 'warn'));
      html += deepAssetRow(a, 'shot', {
        sel: !!(S.deep.picks.shot || {})[a.id], locked: !!deepProtectionRank(a),
        meta: fmtDate(a.d) + ' · ' + fmtSize(a.s), badges: badges, preview: true
      });
    }
    html += '</div>';
    if (all.length > show.length) html += '<button type="button" class="btn block small deep-more" data-deep-action="more" data-key="shot">显示更多（还有 ' + fmtNum(all.length - show.length) + ' 张）</button>';
    return html + deepActionBar('shot');
  }
  function deepVideoHtml() {
    var vs = S.deep.viewState.video, all = S.deep.derived.video || [], filter = vs.filter || 'all';
    var counts = { all: all.length, suggest: 0, record: 0, similar: 0 };
    var i;
    for (i = 0; i < all.length; i++) {
      var vi = all[i], a = S.byId[vi.id];
      if (a && deepVideoIsSuggested(vi) && !deepProtectReason(a)) counts.suggest++;
      if (vi.rec) counts.record++;
      if (vi.group) counts.similar++;
    }
    var list = [];
    for (i = 0; i < all.length; i++) {
      var v = all[i], a2 = S.byId[v.id]; if (!a2) continue;
      var ok = false;
      if (filter === 'all') ok = true;
      else if (filter === 'suggest') ok = deepVideoIsSuggested(v) && !deepProtectReason(a2);
      else if (filter === 'record') ok = v.rec;
      else if (filter === 'similar') ok = !!v.group;
      if (ok) list.push(v);
    }
    var html = '<div class="deep-intro">视频分为屏幕录制、普通视频与相似片段；只建议清理旧录屏和高可信相似副本，播放不会改变勾选。</div>';
    html += '<div class="deep-chips">' +
      deepLowerChip('全部', 'all', counts.all, filter === 'all', 'set-filter', 'video') +
      deepLowerChip('建议清理', 'suggest', counts.suggest, filter === 'suggest', 'set-filter', 'video') +
      deepLowerChip('屏幕录制', 'record', counts.record, filter === 'record', 'set-filter', 'video') +
      deepLowerChip('相似片段', 'similar', counts.similar, filter === 'similar', 'set-filter', 'video') +
      '</div>';
    var suggested = counts.suggest;
    var pickedN = deepLen(S.deep.picks.video || {});
    html += '<div class="deep-tools"><span class="deep-tools-note">旧录屏（180 天以上）与高可信副本会进入建议</span>' +
      '<button type="button" class="btn tiny" data-deep-action="select-page" data-key="video">全选建议清理 ' + fmtNum(suggested) + '</button>' +
      (pickedN ? '<button type="button" class="btn tiny" data-deep-action="clear-picks" data-key="video">清空</button>' : '') + '</div>';
    if (!list.length) {
      return html + '<div class="deep-empty"><div class="deep-empty-ico">' + icon('video') + '</div><b>这一组没有视频</b><p>可以切换筛选查看全部。</p></div>';
    }
    var limit = vs.limit || 80, show = list.slice(0, limit);
    html += '<div class="deep-list">';
    for (i = 0; i < show.length; i++) {
      var vv = show[i], a3 = S.byId[vv.id]; if (!a3) continue;
      var badges = [];
      if (vv.rec) badges.push(deepBadge('屏幕录制'));
      if (vv.rec && vv.oldRec) badges.push(deepBadge('旧录屏', 'warn'));
      var keepRec = !!(vv.group && vv.group.conf === 'high' && vv.id === vv.group.keepId);
      if (vv.group) {
        if (vv.group.conf === 'high' && !keepRec) badges.push(deepBadge('相似建议清理', 'warn'));
        else if (keepRec) badges.push(deepBadge('推荐保留', 'good'));
        else badges.push(deepBadge('相似待确认'));
      }
      if (!vv.rec && !vv.group) badges.push(deepBadge('普通视频'));
      html += deepAssetRow(a3, 'video', {
        sel: !!(S.deep.picks.video || {})[a3.id], locked: keepRec || !!deepProtectionRank(a3),
        meta: fmtDur(a3.du || 0) + ' · ' + fmtSize(a3.s) + ' · ' + fmtDate(a3.d),
        badges: badges, preview: true
      });
    }
    html += '</div>';
    if (list.length > show.length) html += '<button type="button" class="btn block small deep-more" data-deep-action="more" data-key="video">显示更多（还有 ' + fmtNum(list.length - show.length) + ' 个）</button>';
    return html + deepActionBar('video');
  }
  function deepLargeHtml() {
    var vs = S.deep.viewState.large, all = S.deep.derived.large || [], i;
    var html = '<div class="deep-intro">50 MB 及以上的大文件按体积从大到小列出；不会自动选中，请逐个确认。大文件不参与预计可释放空间。</div>';
    if (!all.length) return html + '<div class="deep-empty"><div class="deep-empty-ico">' + icon('large') + '</div><b>没有 50 MB 以上的大文件</b></div>';
    var pickedN = deepLen(S.deep.picks.large || {});
    html += '<div class="deep-tools"><span class="deep-tools-note">共 ' + fmtNum(all.length) + ' 个 · ' + fmtSize(S.deep.cats.large ? S.deep.cats.large.size : 0) + '</span>' +
      (pickedN ? '<button type="button" class="btn tiny" data-deep-action="clear-picks" data-key="large">清空选择</button>' : '') + '</div>';
    var limit = vs.limit || 80, show = all.slice(0, limit);
    html += '<div class="deep-list">';
    for (i = 0; i < show.length; i++) {
      var a = show[i]; if (!a) continue;
      var badges = [deepBadge(a.t === 'v' ? '视频' : '照片')];
      if ((a.s || 0) >= 100 * 1024 * 1024) badges.push(deepBadge('100 MB+', 'warn'));
      html += deepAssetRow(a, 'large', {
        sel: !!(S.deep.picks.large || {})[a.id], locked: !!deepProtectionRank(a),
        meta: fmtSize(a.s) + ' · ' + fmtDate(a.d) + ' · ' + deepDirOf(a),
        badges: badges, preview: true
      });
    }
    html += '</div>';
    if (all.length > show.length) html += '<button type="button" class="btn block small deep-more" data-deep-action="more" data-key="large">显示更多（还有 ' + fmtNum(all.length - show.length) + ' 个）</button>';
    return html + deepActionBar('large');
  }
  function deepReviewHtml() {
    var rv = S.deep.viewState.review;
    if (!rv) return '';
    var key = rv.key, picks = S.deep.picks[key] || {}, labelMap = { sim: '相似内容', exact: '内容完全相同', low: '低质量照片', shot: '截图整理', video: '视频与录屏', large: '大文件' };
    var ids = [], i;
    for (i = 0; i < rv.ids.length; i++) {
      var id = rv.ids[i], a = S.byId[id];
      if (!a || !picks[id] || deepPickBlockedReason(key, id)) continue;
      ids.push(id);
    }
    rv.ids = ids;
    var html = '<div class="deep-intro">复核范围：' + esc(labelMap[key] || '深度清理') + '。确认后只写入应用待删箱，不会立即删除系统文件。</div>';
    if (!ids.length) return html + '<div class="deep-empty"><div class="deep-empty-ico">' + icon('check') + '</div><b>没有待复核的项目</b><p>选择可能已被处理或取消。</p><button type="button" class="btn primary" data-deep-action="review-back">返回修改选择</button></div>';
    ids = ids.slice().sort(function (x, y) { var ax = S.byId[x], ay = S.byId[y]; return ((ay && ay.s) || 0) - ((ax && ax.s) || 0); });
    var totalSize = deepSizeOf(ids);
    html += '<div class="deep-review"><div class="deep-review-shot"><div><b>' + fmtNum(ids.length) + ' 项</b><span>将移入待删箱</span></div><div class="deep-review-size">' + fmtSize(totalSize) + '</div></div>' +
      '<div class="deep-note left">真正删除需要在待删箱或系统回收站中再次确认。可逐项移除；全部确认后才会写入待删箱。</div></div>';
    var limit = rv.limit || 100, show = ids.slice(0, limit);
    html += '<div class="deep-list">';
    for (i = 0; i < show.length; i++) {
      var aid = show[i], a2 = S.byId[aid]; if (!a2) continue;
      var badges = [deepBadge('将移入待删箱', 'warn')];
      html += '<div class="deep-asset sel" data-deep-action="noop" data-key="' + key + '" data-id="' + aid + '">' +
        '<div class="deep-asset-thumb"><img loading="lazy" decoding="async" src="' + thumbUrl(a2, 256) + '" alt=""><span class="deep-thumb-sel">' + icon('check') + '</span>' + (a2.t === 'v' ? '<span class="deep-duration">' + fmtDur(a2.du || 0) + '</span>' : '') + '</div>' +
        '<div class="deep-asset-main"><b>' + esc(a2.n || '') + '</b><small>' + esc(fmtDate(a2.d) + ' · ' + fmtSize(a2.s) + ' · ' + deepDirOf(a2)) + '</small><div class="deep-badges">' + badges.join('') +
        '<button type="button" class="deep-chip-btn" data-deep-action="review-remove" data-id="' + aid + '">' + icon('close') + ' 移出</button>' +
        (deepProtectionRank(a2) ? '' : '<button type="button" class="deep-chip-btn" data-deep-action="toggle-protect" data-id="' + aid + '">' + icon('shield') + ' 保护</button>') +
        '</div></div></div>';
    }
    html += '</div>';
    if (ids.length > show.length) html += '<button type="button" class="btn block small deep-more" data-deep-action="review-more">显示更多（还有 ' + fmtNum(ids.length - show.length) + ' 项）</button>';
    html += '<div class="deep-foot"><button type="button" class="btn danger block" data-deep-action="confirm-apply">' + icon('trash') + ' 移入待删箱（' + fmtNum(ids.length) + ' 项）</button>' +
      '<button type="button" class="btn block" data-deep-action="review-back">返回修改选择</button></div>';
    return html;
  }
  function deepSettingsHtml() {
    var sens = S.prefs.deepSens || 'standard', cats = S.prefs.deepCats || {};
    var recent = +S.prefs.recentDays || 0;
    var dirs = S.prefs.protectedDirs || [];
    // sensitivity
    var html = '<div class="deep-set-title">低质量识别</div><div class="deep-set-card"><div class="deep-set-desc">灵敏度越高，候选越多，也更容易误判。夜景、逆光、艺术虚化建议人工复核。</div>' +
      '<div class="deep-set-label">灵敏度</div><div class="deep-chips">' +
      deepLowerChip('保守', 'low', null, sens === 'low', 'set-sens', '') +
      deepLowerChip('标准', 'standard', null, sens === 'standard', 'set-sens', '') +
      deepLowerChip('灵敏', 'high', null, sens === 'high', 'set-sens', '') +
      '</div><div class="deep-switch-list">';
    var swRows = [
      ['blur', '模糊', '清晰度低、画面发虚'],
      ['dark', '过暗', '整体亮度偏低'],
      ['bright', '过曝', '高亮区域占比过高'],
      ['accidental', '疑似误拍', '极度模糊且曝光异常']
    ];
    for (var i = 0; i < swRows.length; i++) {
      var sw = swRows[i], on = cats[sw[0]] !== false;
      html += '<div class="deep-switch-row"><div><b>' + sw[1] + '</b><small>' + sw[2] + '</small></div>' +
        '<button type="button" class="switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + sw[1] + '" data-deep-action="toggle-cat" data-cat="' + sw[0] + '"><i></i></button></div>';
    }
    html += '</div></div>';
    // protection
    html += '<div class="deep-set-title">保护规则</div><div class="deep-set-card"><div class="deep-set-desc">收藏、已保留、已归档、近期原片、手动保护和受保护目录不会进入建议，也不能被选择。可在此调整目录和近期范围，或在条目上取消手动保护。</div>' +
      '<div class="deep-set-label">近期原片</div><div class="deep-chips">' +
      deepLowerChip('不保护', '0', null, recent === 0, 'set-recent', '') +
      deepLowerChip('7 天内', '7', null, recent === 7, 'set-recent', '') +
      deepLowerChip('30 天内', '30', null, recent === 30, 'set-recent', '') +
      deepLowerChip('90 天内', '90', null, recent === 90, 'set-recent', '') +
      '</div>';
    var dirMap = {}, dirList = [];
    var scope = deepScopeAssets();
    for (i = 0; i < scope.length; i++) { var dn = deepDirOf(scope[i]); if (!dirMap[dn]) { dirMap[dn] = true; dirList.push(dn); } }
    for (i = 0; i < dirs.length; i++) if (!dirMap[dirs[i]]) { dirMap[dirs[i]] = true; dirList.push(dirs[i]); }
    dirList.sort(function (x, y) { return x.localeCompare(y, 'zh-Hans-CN'); });
    html += '<div class="deep-set-label">受保护目录（相册）</div>';
    if (dirList.length) {
      html += '<div class="deep-chips">';
      for (i = 0; i < dirList.length; i++) {
        var dir = dirList[i], onDir = dirs.indexOf(dir) >= 0;
        html += '<button type="button" class="chip' + (onDir ? ' active' : '') + '" data-deep-action="dir-toggle" data-dir="' + esc(dir) + '">' + esc(dir) + '</button>';
      }
      html += '</div>';
    } else html += '<div class="deep-tools-note">没有可用相册目录</div>';
    html += '</div>';
    // scan + notes
    html += '<div class="deep-set-title">扫描与缓存</div><div class="deep-set-card"><div class="deep-set-desc">扫描只在本机计算；分类可能重叠，预计空间按文件去重。大文件不会自动选中。</div>' +
      '<div class="deep-tools"><span class="deep-tools-note">' + (S.deep.ready ? '已建立本机索引' : '尚未完成扫描') + '</span><button type="button" class="btn small' + (S.deep.status === 'scanning' ? ' off' : '') + '" data-deep-action="scan" data-force="1"' + (S.deep.status === 'scanning' ? ' disabled' : '') + '>重新扫描</button></div>' +
      '<div class="deep-note left">深度清理只写入应用待删箱；真正删除需要另行确认。</div></div>';
    return html;
  }
  function deepTitleForView() {
    var d = S.deep;
    if (d.viewState.review) return '复核清理项';
    var m = { home: '深度清理', dup: '重复与相似', low: '低质量照片', shot: '截图整理', video: '视频与录屏', large: '大文件', settings: '深度清理设置' };
    return m[d.view] || '深度清理';
  }
  function renderDeep() {
    var d = S.deep;
    var titleEl = document.getElementById('deepTitle');
    if (titleEl) titleEl.textContent = deepTitleForView();
    var gear = document.getElementById('deepSettingsBtn');
    if (gear) gear.style.display = (d.viewState.review || d.view === 'settings') ? 'none' : 'inline-flex';
    var wrap = document.getElementById('deepContent');
    if (!wrap) return;
    var html = '';
    if (d.viewState.review) html = deepReviewHtml();
    else if (d.view === 'settings') html = deepSettingsHtml();
    else if (d.view === 'home') html = deepHomeHtml();
    else if (!d.ready || d.status === 'scanning') html = deepGateHtml();
    else if (d.view === 'dup') html = deepDupHtml();
    else if (d.view === 'low') html = deepLowHtml();
    else if (d.view === 'shot') html = deepShotHtml();
    else if (d.view === 'video') html = deepVideoHtml();
    else if (d.view === 'large') html = deepLargeHtml();
    else html = deepHomeHtml();
    wrap.innerHTML = html;
    wrap.scrollTop = d.scroll || 0;
  }
  // ---------- deep clean actions, settings, picks (stage 3) ----------
  function deepSetView(v) {
    if (v === 'settings') { openDeepSettings(); return; }
    var d = S.deep;
    if (d._qTimer) { clearTimeout(d._qTimer); d._qTimer = null; }
    d.view = v; d.scroll = 0; d.viewState.review = null;
    if (v === 'dup') d.viewState.dup.limit = 12;
    if (v === 'low') d.viewState.low.limit = 80;
    if (v === 'shot') d.viewState.shot.limit = 80;
    if (v === 'video') d.viewState.video.limit = 80;
    if (v === 'large') d.viewState.large.limit = 80;
    renderDeep();
    if (S.screen === 'deep') syncBack();
    if (v === 'dup' && d.viewState.dup.tab === 'exact') deepMaybeAutoExact();
  }
  function openDeepSettings() {
    var d = S.deep;
    var fromSettings = S.screen === 'settings';
    if (fromSettings) {
      d.settingsFrom = 'settings'; d.settingsBackView = 'home';
    } else {
      d.settingsFrom = 'deep';
      if (d.view !== 'settings') d.settingsBackView = d.view || 'home';
    }
    d.view = 'settings'; d.scroll = 0; d.viewState.review = null;
    if (S.screen === 'deep') { renderDeep(); syncBack(); }
    else showScreen('deep');
  }
  function deepHandleBack() {
    var d = S.deep;
    if (d.viewState.review) { d.viewState.review = null; renderDeep(); return true; }
    if (d.view === 'settings') {
      if (d.settingsFrom === 'settings') {
        if (S.navStack.length && S.navStack[S.navStack.length - 1] === 'settings') S.navStack.pop();
        d.view = 'home'; d.scroll = 0;
        showScreen('settings', { noPush: true });
      } else {
        d.view = d.settingsBackView || 'home'; d.scroll = 0;
        renderDeep(); syncBack();
        if (d.view === 'dup' && d.viewState.dup.tab === 'exact') deepMaybeAutoExact();
      }
      return true;
    }
    if (d.view !== 'home') { d.view = 'home'; d.scroll = 0; renderDeep(); syncBack(); return true; }
    return false;
  }
  function deepGroupById(key, gid) {
    var groups = key === 'exact' ? S.deep.exact.list : S.deep.simList;
    for (var i = 0; i < groups.length; i++) if (String(groups[i].gid) === String(gid)) return groups[i];
    return null;
  }
  function deepIsKeepLocked(key, id) {
    var g = null;
    if (key === 'exact') g = S.deep._exactMap[id];
    else if (key === 'sim') g = S.deep._simMap[id];
    else if (key === 'video') { var vg = S.deep._simMap[id]; if (vg && vg.conf === 'high') g = vg; }
    return !!(g && g.keepId === id);
  }
  function deepPickBlockedReason(key, id) {
    var a = S.byId[id];
    if (!a || !validAccessible(a) || S.state.gone[id]) return '不可访问';
    if (S.state.trash[id]) return '已在待删箱';
    if (S.state.keep[id]) return '已保留';
    if (S.state.filed[id]) return '已归档';
    if (liveInfoUncertain(a)) return '实况信息确认中';
    var pr = deepProtectReason(a);
    if (pr) return pr;
    if (deepIsKeepLocked(key, id)) return '推荐保留';
    return '';
  }
  function deepAssetListForIds(ids) {
    var out = [];
    for (var i = 0; i < ids.length; i++) {
      var a = S.byId[ids[i]];
      if (a && validAccessible(a) && !S.state.gone[ids[i]]) out.push(a);
    }
    return out;
  }
  function deepOpenPreview(key, id) {
    var a = S.byId[id];
    if (!a) { toast('这项内容已不可访问'); return; }
    var ids = [], i;
    if (key === 'sim' || key === 'exact') {
      var g = (key === 'exact' ? S.deep._exactMap : S.deep._simMap)[id];
      if (g) ids = g.members.slice(); else ids = [a.id];
    } else {
      var list = key === 'low' ? S.deep.derived.low : key === 'shot' ? S.deep.derived.shot : key === 'video' ? S.deep.derived.video : S.deep.derived.large;
      for (i = 0; i < list.length; i++) if (list[i]) ids.push(list[i].id);
    }
    var assets = deepAssetListForIds(ids);
    if (!assets.length) assets = deepAssetListForIds([a.id]);
    if (!assets.length) { toast('这项内容已不可访问'); return; }
    S.previewOverride = assets;
    openPreview(a);
  }
  function deepSuggestedIdsFor(key) {
    var out = [], i, j, ids;
    if (key === 'sim' || key === 'exact') {
      var groups = key === 'exact' ? S.deep.exact.list : S.deep.simList;
      for (i = 0; i < groups.length; i++) {
        if (key === 'sim' && groups[i].conf !== 'high') continue;
        ids = deepGroupSuggestedIds(groups[i]);
        for (j = 0; j < ids.length; j++) out.push(ids[j]);
      }
    } else if (key === 'low') {
      ids = (S.deep.cats.low && S.deep.cats.low.ids) || [];
      out = ids.slice();
    } else if (key === 'shot') {
      ids = (S.deep.cats.shot && S.deep.cats.shot.ids) || [];
      out = ids.slice();
    } else if (key === 'video') {
      ids = (S.deep.cats.video && S.deep.cats.video.ids) || [];
      out = ids.slice();
    }
    return out;
  }
  function deepSelectAll(key) {
    var ids = deepSuggestedIdsFor(key);
    if (!ids.length) { toast('当前没有可全选的建议项'); return; }
    var map = {}, n = 0;
    for (var i = 0; i < ids.length; i++) {
      var id = Number(ids[i]);
      if (!deepPickBlockedReason(key, id)) { map[id] = true; n++; }
    }
    if (!n) { toast('建议项都已处理或受保护'); return; }
    S.deep.picks[key] = map;
    renderDeep();
    haptic(6);
    toast('已选择 ' + n + ' 项建议清理');
  }
  function deepTogglePick(key, id) {
    var a = S.byId[id];
    if (!a || S.state.gone[id]) return;
    var d = S.deep, map = d.picks[key];
    if (!map) { map = {}; d.picks[key] = map; }
    if (map[id]) delete map[id];
    else {
      var why = deepPickBlockedReason(key, id);
      if (why) { toast('不能选择：' + why); return; }
      map[id] = true; haptic(4);
    }
    renderDeep();
  }
  function deepPickGroup(key, gid) {
    var g = deepGroupById(key, gid);
    if (!g) return;
    var ids = deepGroupSuggestedIds(g);
    if (!ids.length) { toast('本组没有建议清理项'); return; }
    var d = S.deep, map = d.picks[key] || {}, all = true, i;
    for (i = 0; i < ids.length; i++) if (!map[ids[i]]) { all = false; break; }
    if (all) {
      for (i = 0; i < ids.length; i++) delete map[ids[i]];
      toast('已取消本组选择');
    } else {
      var n = 0;
      for (i = 0; i < ids.length; i++) {
        if (!deepPickBlockedReason(key, ids[i])) { map[ids[i]] = true; n++; }
      }
      if (!n) { toast('本组建议项都受保护'); return; }
      toast('已选择本组 ' + n + ' 项');
    }
    d.picks[key] = map;
    renderDeep();
  }
  function deepToggleProtect(id) {
    var a = S.byId[id];
    var cur = validAccessible(a);
    if (!cur) { toast('这项内容已不可访问'); return; }
    if (!S.state.protect || typeof S.state.protect !== 'object') S.state.protect = {};
    var was = !!(S.state.protect && S.state.protect[id]);
    if (was) delete S.state.protect[id]; else S.state.protect[id] = true;
    if (!saveState()) {
      if (was) S.state.protect[id] = true; else delete S.state.protect[id];
      toast('保存失败，请重试');
      return;
    }
    if (!was) {
      for (var k in S.deep.picks) { if (Object.prototype.hasOwnProperty.call(S.deep.picks, k)) delete S.deep.picks[k][id]; }
    }
    deepRebuildCats();
    renderDeep();
    haptic(6);
    toast(was ? '已取消保护' : '已手动保护');
  }
  function deepStartReview(key) {
    var map = S.deep.picks[key] || {}, ids = [];
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
      var id = Number(k);
      if (!deepPickBlockedReason(key, id)) ids.push(id);
    }
    if (!ids.length) { toast('请先选择要复核的项目'); return; }
    S.deep.viewState.review = { key: key, ids: ids, limit: 100 };
    S.deep.scroll = 0;
    renderDeep();
  }
  function deepCollectReviewIds(rv) {
    var ids = [];
    for (var i = 0; i < rv.ids.length; i++) {
      var id = rv.ids[i];
      if (!deepPickBlockedReason(rv.key, id)) ids.push(id);
    }
    return ids;
  }
  function deepApplySelected() {
    var d = S.deep, rv = d.viewState.review;
    if (!rv) return;
    var ids = deepCollectReviewIds(rv);
    if (!ids.length) { toast('没有可移入待删箱的项目'); renderDeep(); return; }
    var now = Date.now(), prevs = [], i;
    for (i = 0; i < ids.length; i++) {
      var id = ids[i];
      prevs.push({ id: id, keep: S.state.keep[id], trash: S.state.trash[id], filed: S.state.filed[id] });
      delete S.state.keep[id];
      delete S.state.filed[id];
      S.state.trash[id] = now;
    }
    if (!saveState()) {
      for (i = 0; i < prevs.length; i++) {
        var p = prevs[i];
        if (p.keep !== undefined) S.state.keep[p.id] = p.keep; else delete S.state.keep[p.id];
        if (p.trash !== undefined) S.state.trash[p.id] = p.trash; else delete S.state.trash[p.id];
        if (p.filed !== undefined) S.state.filed[p.id] = p.filed; else delete S.state.filed[p.id];
      }
      toast('保存失败，请重试');
      return;
    }
    for (i = 0; i < ids.length; i++) {
      S.history.push({ id: ids[i], action: 'trash', scope: normalizeFilter(S.filter), random: !!S.randomMode, ts: now });
    }
    d.viewState.review = null; d.scroll = 0;
    deepRebuildCats();
    recomputeDeck();
    if (S.round && S.round.random) advanceRandomIfNeeded();
    renderDeck();
    if (S.screen === 'deep') renderDeep();
    if (S.screen === 'home') renderHome();
    if (S.screen === 'trash') renderTrash();
    if (S.screen === 'stats') renderStats();
    haptic(12);
    toast('已移入待删箱 ' + ids.length + ' 项');
  }
  // ---------- deep clean input, clicks, exports (stage 3) ----------
  function onDeepClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-deep-action]');
    if (el) {
      var act = el.getAttribute('data-deep-action');
      var key = el.getAttribute('data-key') || '';
      var id = Number(el.getAttribute('data-id') || 0);
      var d = S.deep;
      if (act === 'noop') return;
      if (act === 'scan') {
        if (d.status === 'scanning') return;
        startDeepScan(el.getAttribute('data-force') === '1');
        return;
      }
      if (act === 'cancel-scan') { cancelDeepScan(); return; }
      if (act === 'group-start') { deepStartSimilarGrouping(true); return; }
      if (act === 'dup-tab') {
        var tab = el.getAttribute('data-tab') === 'exact' ? 'exact' : 'similar';
        d.viewState.dup.tab = tab; d.viewState.dup.limit = 12;
        renderDeep();
        if (tab === 'exact') deepMaybeAutoExact();
        return;
      }
      if (act === 'exact-start') { startDeepExactVerify(); return; }
      if (act === 'cancel-exact') { deepCancelExact(); return; }
      if (act === 'more') {
        if (key === 'dup') { d.viewState.dup.limit = (d.viewState.dup.limit || 12) + 12; }
        else if (key === 'low') { d.viewState.low.limit = (d.viewState.low.limit || 80) + 80; }
        else if (key === 'shot') { d.viewState.shot.limit = (d.viewState.shot.limit || 80) + 80; }
        else if (key === 'video') { d.viewState.video.limit = (d.viewState.video.limit || 80) + 80; }
        else if (key === 'large') { d.viewState.large.limit = (d.viewState.large.limit || 80) + 80; }
        renderDeep();
        return;
      }
      if (act === 'set-filter') {
        var val = el.getAttribute('data-val') || 'all';
        if (key === 'shot') { d.viewState.shot.cat = val; d.viewState.shot.limit = 80; }
        else if (key === 'low') { d.viewState.low.filter = val; d.viewState.low.limit = 80; }
        else if (key === 'video') { d.viewState.video.filter = val; d.viewState.video.limit = 80; }
        renderDeep();
        return;
      }
      if (act === 'select-page') { deepSelectAll(key); return; }
      if (act === 'clear-picks') { d.picks[key] = {}; renderDeep(); haptic(4); return; }
      if (act === 'review') { deepStartReview(key); return; }
      if (act === 'review-remove') {
        var rv0 = d.viewState.review;
        if (rv0 && d.picks[rv0.key]) { delete d.picks[rv0.key][id]; renderDeep(); }
        return;
      }
      if (act === 'review-back') { d.viewState.review = null; d.scroll = 0; renderDeep(); return; }
      if (act === 'review-more') {
        if (d.viewState.review) { d.viewState.review.limit = (d.viewState.review.limit || 100) + 100; renderDeep(); }
        return;
      }
      if (act === 'confirm-apply') {
        var rv = d.viewState.review;
        if (!rv) return;
        var cids = deepCollectReviewIds(rv);
        if (!cids.length) { toast('没有待移入的项目'); renderDeep(); return; }
        confirmBox('移入待删箱', '将 ' + cids.length + ' 项（' + fmtSize(deepSizeOf(cids)) + '）只写入应用待删箱，不会立即删除系统文件；真正删除需在待删箱中再次确认。', '移入待删箱', function () { deepApplySelected(); });
        return;
      }
      if (act === 'toggle-pick') { deepTogglePick(key, id); return; }
      if (act === 'pick-group') { deepPickGroup(key, el.getAttribute('data-gid')); return; }
      if (act === 'expand') {
        var gid = el.getAttribute('data-gid');
        if (gid) { d.expanded[gid] = !d.expanded[gid]; renderDeep(); }
        return;
      }
      if (act === 'toggle-protect') { deepToggleProtect(id); return; }
      if (act === 'preview') { deepOpenPreview(key, id); return; }
      if (act === 'set-sens') {
        var sval = el.getAttribute('data-val');
        if (sval !== 'low' && sval !== 'standard' && sval !== 'high') return;
        S.prefs.deepSens = sval; savePrefs(); deepRebuildCats(); renderDeep();
        return;
      }
      if (act === 'toggle-cat') {
        var cat = el.getAttribute('data-cat');
        if (!cat) return;
        if (!S.prefs.deepCats) S.prefs.deepCats = { blur: true, dark: true, bright: true, accidental: true };
        S.prefs.deepCats[cat] = !(S.prefs.deepCats[cat] !== false);
        savePrefs(); deepRebuildCats(); renderDeep();
        return;
      }
      if (act === 'set-recent') {
        var days = Number(el.getAttribute('data-val') || 0);
        if (isNaN(days)) days = 0;
        S.prefs.recentDays = days; savePrefs(); deepRebuildCats(); renderDeep();
        return;
      }
      if (act === 'dir-toggle') {
        var dir = el.getAttribute('data-dir') || '';
        if (!dir) return;
        if (!Array.isArray(S.prefs.protectedDirs)) S.prefs.protectedDirs = [];
        var at = S.prefs.protectedDirs.indexOf(dir);
        if (at >= 0) S.prefs.protectedDirs.splice(at, 1); else S.prefs.protectedDirs.push(dir);
        savePrefs(); deepRebuildCats(); renderDeep();
        return;
      }
      return;
    }
    var goEl = t.closest('[data-deep-go]');
    if (goEl) {
      var go = goEl.getAttribute('data-deep-go');
      if (go === 'settings') openDeepSettings();
      else if (go) deepSetView(go);
    }
  }
  function onDeepInput(e) {
    var t = e.target;
    if (!t || t.id !== 'deepShotQ') return;
    S.deep.viewState.shot.q = t.value || '';
    S.deep.viewState.shot.limit = 80;
    if (S.deep._qTimer) clearTimeout(S.deep._qTimer);
    S.deep._qTimer = setTimeout(function () {
      S.deep._qTimer = null;
      if (S.screen !== 'deep' || S.deep.view !== 'shot' || S.deep.viewState.review) return;
      renderDeep();
      var inp = document.getElementById('deepShotQ');
      if (inp) {
        inp.focus();
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (err) {}
      }
    }, 180);
  }
  function onDeepScroll(e) {
    if (e.target && e.target.id === 'deepContent') S.deep.scroll = e.target.scrollTop;
  }
  window.onDeepProgress = function (done, total, taskId) {
    if (!taskId || taskId !== S.deep.scanSeq) return;
    S.deep.scanDone = done || 0; S.deep.scanTotal = total || S.deep.scanTotal || 0;
    deepSetProgressUI('scan');
  };
  window.onDeepChunk = deepOnChunk;
  window.onDeepCanceled = deepOnScanCanceled;
  window.onDeepDone = deepOnScanDone;
  window.onDupProgress = deepOnDupProgress;
  window.onDupResult = deepOnDupResult;

  window.onSimilarProgress = onSimilarProgress;
  window.onSimilarCanceled = onSimilarCanceled;
  window.onSimilarDone = onSimilarDone;

  // ================= stage 4: footprints & color wall =================
  var COLOR_COLS = [3, 4, 5, 6, 8];
  S.place = { loaded: false, loading: false, err: '', geo: {}, groups: [], years: [], year: '', mode: 'photos', selected: null, token: 0 };
  S.color = { all: [], list: [], zoom: 2, shown: 0, hasColor: 0, hasColorTotal: 0, total: 0, loaded: false, cat: 'all', counts: {} };
  var colorPinch = null;

  function openPlacePage() {
    if (S.screen === 'place') { renderPlace(); return; }
    S.place.selected = null;
    showScreen('place');
  }
  function openColorPage() {
    if (S.screen === 'color') { renderColorPage(); return; }
    showScreen('color');
  }
  function openFromColorScan() {
    haptic(6);
    openDeepPage();
  }

  function placeReset() {
    S.place.loaded = false;
    S.place.loading = false;
    S.place.err = '';
    S.place.geo = {};
    S.place.groups = [];
    S.place.years = [];
    S.place.selected = null;
    S.place.token++;
  }
  function loadPlaceData(force) {
    if (S.place.loading) return;
    if (S.place.loaded && !force) return;
    if (!window.bridge || !window.bridge.geoIndex) {
      S.place.err = 'unsupported';
      renderPlace();
      return;
    }
    S.place.loading = true;
    S.place.err = '';
    var token = ++S.place.token;
    renderPlace();
    ensureLocationPerm(function (ok) {
      if (token !== S.place.token) return;
      if (!ok) {
        S.place.loading = false;
        S.place.err = 'perm';
        renderPlace();
        return;
      }
      setTimeout(function () {
        if (token !== S.place.token) return;
        var raw = null;
        try { raw = window.bridge.geoIndex(); } catch (e) { raw = null; }
        if (raw == null) {
          S.place.loading = false;
          S.place.err = 'read';
          renderPlace();
          return;
        }
        var arr = [];
        try { arr = JSON.parse(raw) || []; } catch (e2) { arr = []; }
        var geo = {};
        for (var i = 0; i < arr.length; i++) {
          var g = arr[i];
          if (!g || g.length < 3) continue;
          var lat = +g[1], lon = +g[2];
          if (!isFinite(lat) || !isFinite(lon)) continue;
          if (lat < -90 || lat > 90 || lon < -180 || lon > 180) continue;
          if (lat === 0 && lon === 0) continue;
          geo[+g[0]] = [lat, lon];
        }
        S.place.geo = geo;
        S.place.loading = false;
        S.place.loaded = true;
        S.place.err = '';
        buildPlacePoints();
        renderPlace();
      }, 20);
    });
  }
  function nearestCity(lat, lon) {
    var list = window.CITY_LIST || [];
    if (!list.length) return null;
    var cl = Math.cos(lat * Math.PI / 180);
    if (cl < 0.05) cl = 0.05;
    var best = null, bestD = 1e9, bestScore = 1e9;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var dy = c[1] - lat;
      if (dy > 4 || dy < -4) continue;
      var dx = (c[2] - lon) * cl;
      var d = dx * dx + dy * dy;
      if (d > 7.29) continue;
      var pop = Math.max(+c[4] || 0, 1000);
      var score = Math.sqrt(d) / Math.pow(pop, 0.12);
      if (score < bestScore) { bestScore = score; bestD = d; best = c; }
    }
    if (best && bestD <= 7.29) return best;
    return null;
  }
  function buildPlacePoints() {
    var geo = S.place.geo || {};
    var list = libAssets();
    var map = {};
    var groups = [];
    var yearsMap = {};
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a || a.t === 'v') continue;
      var g = geo[(+a.id) * 2];
      if (!g) continue;
      var lat = g[0], lon = g[1];
      var near = nearestCity(lat, lon);
      var name, cc, key, glat, glon, unknown = false;
      if (near) {
        name = near[0]; cc = near[3] || '';
        key = cc + '|' + name;
        glat = near[1]; glon = near[2];
      } else {
        name = '未知地点'; cc = '';
        key = 'u:' + Math.round(lat * 2) + ',' + Math.round(lon * 2);
        glat = lat; glon = lon; unknown = true;
      }
      var grp = map[key];
      if (!grp) {
        grp = { key: key, name: name, cc: cc, lat: glat, lon: glon, assets: [], unknown: unknown, sumLat: 0, sumLon: 0 };
        map[key] = grp;
        groups.push(grp);
      }
      grp.assets.push(a);
      if (unknown) { grp.sumLat += lat; grp.sumLon += lon; }
      if (a.d > 0) {
        var y = new Date(a.d).getFullYear();
        if (y >= 1900 && y < 2200) yearsMap[String(y)] = true;
      }
    }
    for (var j = 0; j < groups.length; j++) {
      var gg = groups[j];
      gg.assets.sort(function (x, y) { return (y.d || 0) - (x.d || 0); });
      if (gg.unknown && gg.assets.length) {
        gg.lat = gg.sumLat / gg.assets.length;
        gg.lon = gg.sumLon / gg.assets.length;
      }
    }
    var years = Object.keys(yearsMap).sort(function (a, b) { return +b - +a; });
    S.place.groups = groups;
    S.place.years = years;
    if (S.place.year && years.indexOf(S.place.year) < 0) S.place.year = '';
  }
  function filteredPlaceGroups() {
    var out = [];
    var year = S.place.year || '';
    var gs = S.place.groups || [];
    for (var i = 0; i < gs.length; i++) {
      var g = gs[i];
      var assets = g.assets;
      if (year) {
        assets = [];
        for (var j = 0; j < g.assets.length; j++) {
          var a = g.assets[j];
          if (a.d > 0 && String(new Date(a.d).getFullYear()) === year) assets.push(a);
        }
      }
      if (!assets.length) continue;
      out.push({ key: g.key, name: g.name, cc: g.cc, lat: g.lat, lon: g.lon, assets: assets, unknown: g.unknown });
    }
    out.sort(function (a, b) {
      return b.assets.length - a.assets.length || ((b.assets[0] && b.assets[0].d) || 0) - ((a.assets[0] && a.assets[0].d) || 0);
    });
    return out;
  }
  function renderPlaceHead() {
    var tabs = document.querySelectorAll('.place-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-place-mode') === S.place.mode;
      tabs[i].classList.toggle('active', on);
      tabs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var sel = $('placeYear'), wrap = $('placeYearWrap');
    var years = S.place.years || [];
    if (sel) {
      var cur = S.place.year || '';
      var html = '<option value="">全部年份</option>';
      for (var j = 0; j < years.length; j++) html += '<option value="' + esc(years[j]) + '">' + esc(years[j]) + ' 年</option>';
      sel.innerHTML = html;
      sel.value = cur;
    }
    if (wrap) wrap.classList.toggle('hidden', !(S.place.loaded && years.length));
  }
  function placeCardHtml(g) {
    if (!g) return '';
    var thumbs = '';
    var n = Math.min(4, g.assets.length);
    for (var i = 0; i < n; i++) {
      thumbs += '<img src="' + esc(thumbUrl(g.assets[i], 120)) + '" alt="" loading="lazy">';
    }
    return '<span class="place-card-main"><b>' + esc(g.name) + '</b><span>' + fmtNum(g.assets.length) + ' 张照片' +
      (g.unknown ? ' · 未匹配到城市' : '') + '</span></span>' +
      '<span class="place-thumbs">' + thumbs + '</span>' + icon('chevron', 'row-chevron');
  }
  function selectedPlaceGroup(groups) {
    var key = S.place.selected;
    var g = null;
    for (var i = 0; i < groups.length; i++) if (groups[i].key === key) { g = groups[i]; break; }
    if (!g) { g = groups[0]; S.place.selected = g ? g.key : null; }
    return g;
  }
  function renderPlace() {
    var body = $('placeBody');
    if (!body) return;
    renderPlaceHead();
    if (!S.place.loaded && !S.place.loading && !S.place.err) { loadPlaceData(false); return; }
    if (S.place.loading) {
      body.innerHTML = '<div class="place-loading"><div class="spinner"></div><span>正在整理足迹…</span></div>';
      return;
    }
    if (S.place.err) {
      var h = '还没有读取到拍摄地点', p = '需要读取照片位置才能在地图上回看足迹。';
      if (S.place.err === 'perm') { h = '需要读取拍摄地点'; p = '允许访问照片位置后，才能在地图上看到你的足迹。'; }
      else if (S.place.err === 'unsupported') { h = '当前环境不支持读取地点'; p = '请在手机 App 内打开足迹地图。'; }
      else if (S.place.err === 'read') { h = '读取地点失败'; p = '没有拿到照片地点，请重试。'; }
      body.innerHTML = '<div class="place-state"><div class="place-empty-icon">' + icon('shield') + '</div><h3>' + h + '</h3><p>' + p + '</p>' +
        '<button class="btn primary" type="button" data-place-retry="1">' + (S.place.err === 'perm' ? '允许读取地点' : '重试') + '</button></div>';
      return;
    }
    var groups = filteredPlaceGroups();
    if (!groups.length) {
      var hasAny = (S.place.groups || []).length > 0;
      var h2 = hasAny ? '这一年没有带地点的照片' : '还没有带地点的照片';
      var p2 = hasAny ? '换一个年份，或者查看全部年份。' : '相册里还没有可用的 GPS 拍摄地点。拍照时开启位置记录后再来看看。';
      body.innerHTML = '<div class="place-state"><div class="place-empty-icon">' + icon('photos') + '</div><h3>' + h2 + '</h3><p>' + p2 + '</p>' +
        (hasAny && S.place.year ? '<button class="btn primary" type="button" data-place-year-all="1">查看全部年份</button>' : '<button class="btn primary" type="button" data-place-retry="1">重新读取</button>') + '</div>';
      return;
    }
    var selG = selectedPlaceGroup(groups);
    var year = S.place.year || '';
    var photoN = 0, cityN = 0, unknownN = 0, regionMap = {}, regionN = 0;
    for (var i = 0; i < groups.length; i++) {
      photoN += groups[i].assets.length;
      if (groups[i].unknown) unknownN++;
      else {
        cityN++;
        var ccKey = groups[i].cc || '??';
        if (!regionMap[ccKey]) { regionMap[ccKey] = 1; regionN++; }
      }
    }
    var countHtml;
    if (S.place.mode === 'cities') {
      countHtml = '已点亮 <b>' + fmtNum(cityN) + '</b> 座城市 · <b>' + fmtNum(regionN) + '</b> 个国家/地区' + (unknownN ? ' · 其他地点 <b>' + fmtNum(unknownN) + '</b> 处' : '');
    } else {
      countHtml = '共 <b>' + fmtNum(photoN) + '</b> 张带地点照片 · <b>' + fmtNum(groups.length) + '</b> 个地方';
    }
    var note = S.place.mode === 'cities'
      ? '同一座城市的多次拍摄只点亮一次' + (year ? ' · ' + esc(year) + ' 年' : '')
      : '照片按最近城市归并，同城只显示一个气泡' + (year ? ' · ' + esc(year) + ' 年' : '');
    body.innerHTML = '<div class="place-count">' + countHtml + '</div>' +
      '<div class="place-map-shell" id="placeMapShell"><div class="place-map" id="placeMap">' +
        '<canvas class="place-canvas" id="placeCanvas"></canvas>' +
        '<div class="place-tiles" id="placeTiles"></div>' +
        '<div class="place-markers" id="placeMarkers"></div>' +
        '<div class="place-attrib">地图 © OpenStreetMap · Natural Earth</div>' +
        '<div class="place-legend-note">' + (S.place.mode === 'cities' ? '同城只点亮一次' : '点气泡查看地点') + '</div>' +
      '</div></div>' +
      '<button class="place-card" id="placeCard" type="button" data-place-open="1" aria-label="查看 ' + esc(selG.name) + ' 的照片">' + placeCardHtml(selG) + '</button>' +
      '<div class="place-note">' + note + '</div>';
    layoutPlaceMap(groups, selG.key);
  }
  function mercX(lon) { return (lon + 180) / 360; }
  function mercY(lat) {
    var s = Math.sin(lat * Math.PI / 180);
    if (s > 0.9999) s = 0.9999;
    if (s < -0.9999) s = -0.9999;
    return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  }
  function layoutPlaceMap(groups, selKey) {
    var shell = $('placeMapShell');
    var map = $('placeMap');
    var cv = $('placeCanvas');
    var tiles = $('placeTiles');
    var marks = $('placeMarkers');
    if (!shell || !map || !cv || !tiles || !marks) return;
    var w = map.clientWidth, h = map.clientHeight;
    if (!w || !h) return;
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    var i, g, x, y;
    for (i = 0; i < groups.length; i++) {
      g = groups[i];
      x = mercX(g.lon); y = mercY(g.lat);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    var spanX = maxX - minX, spanY = maxY - minY;
    var fit = Math.min((w - 76) / Math.max(spanX, 1e-6), (h - 92) / Math.max(spanY, 1e-6));
    var z;
    if (spanX < 1e-6 && spanY < 1e-6) z = 10;
    else {
      z = Math.floor(Math.log(fit / 256) / Math.LN2);
      if (!isFinite(z)) z = 1;
    }
    z = Math.max(0, Math.min(12, z));
    var scale = 256 * Math.pow(2, z);
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    var markerModeCities = S.place.mode === 'cities';
    var markers = [];
    var bubbleOffset = markerModeCities ? 0 : 14;
    for (i = 0; i < groups.length; i++) {
      g = groups[i];
      var ox = (mercX(g.lon) - cx) * scale + w / 2;
      var oy = (mercY(g.lat) - cy) * scale + h / 2;
      var trueX = Math.max(10, Math.min(w - 10, ox));
      var trueY = Math.max(10, Math.min(h - 10, oy));
      var bw = markerModeCities ? 66 : 74;
      var bh = markerModeCities ? 68 : 82;
      var mcx = Math.max(bw / 2 + 2, Math.min(w - bw / 2 - 2, trueX));
      var mcy = Math.max(bh / 2 + 2, Math.min(h - bh / 2 - 2, trueY - bubbleOffset));
      markers.push({ g: g, tx: trueX, ty: trueY, cx: mcx, cy: mcy, w: bw, h: bh });
    }
    for (var iter = 0; iter < 120; iter++) {
      var moved = 0;
      for (var a = 0; a < markers.length; a++) {
        for (var b = a + 1; b < markers.length; b++) {
          var ma = markers[a], mb = markers[b];
          var ddx = ma.cx - mb.cx, ddy = ma.cy - mb.cy;
          var needX = (ma.w + mb.w) / 2 + 3;
          var needY = (ma.h + mb.h) / 2 + 3;
          var ovx = needX - Math.abs(ddx);
          var ovy = needY - Math.abs(ddy);
          if (ovx > 0 && ovy > 0) {
            if (ovx < ovy) {
              var dirx = ddx === 0 ? (((a + b) % 2) ? 1 : -1) : (ddx > 0 ? 1 : -1);
              var pushx = Math.min(ovx / 2 + 0.5, 12);
              ma.cx += pushx * dirx; mb.cx -= pushx * dirx;
            } else {
              var diry = ddy === 0 ? (((a + b) % 2) ? 1 : -1) : (ddy > 0 ? 1 : -1);
              var pushy = Math.min(ovy / 2 + 0.5, 12);
              ma.cy += pushy * diry; mb.cy -= pushy * diry;
            }
            moved++;
          }
        }
      }
      for (var c2 = 0; c2 < markers.length; c2++) {
        var mm = markers[c2];
        mm.cx = Math.max(mm.w / 2 + 2, Math.min(w - mm.w / 2 - 2, mm.cx));
        mm.cy = Math.max(mm.h / 2 + 2, Math.min(h - mm.h / 2 - 2, mm.cy));
      }
      if (!moved) break;
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    var ctx = cv.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var grd = ctx.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#dbe9ef');
      grd.addColorStop(1, '#c6dce6');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      var polys = window.LAND_POLYS || [];
      ctx.fillStyle = '#eef0e5';
      ctx.strokeStyle = '#d5d9c8';
      ctx.lineWidth = 0.7;
      for (var p = 0; p < polys.length; p++) {
        var poly = polys[p];
        if (!poly || !poly.length) continue;
        ctx.beginPath();
        for (var q = 0; q < poly.length; q++) {
          var sx = (mercX(poly[q][0]) - cx) * scale + w / 2;
          var sy = (mercY(poly[q][1]) - cy) * scale + h / 2;
          if (q === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(52, 74, 86, .38)';
      ctx.fillStyle = 'rgba(52, 74, 86, .48)';
      ctx.lineWidth = 1;
      for (var k = 0; k < markers.length; k++) {
        var m0 = markers[k];
        var anx = m0.cx, any = m0.cy + bubbleOffset;
        var ddx2 = anx - m0.tx, ddy2 = any - m0.ty;
        if (ddx2 * ddx2 + ddy2 * ddy2 > 4) {
          ctx.beginPath();
          ctx.moveTo(m0.tx, m0.ty);
          ctx.lineTo(anx, any);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(m0.tx, m0.ty, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    var tileHtml = '';
    if (z <= 12) {
      var n = Math.pow(2, z);
      var centerPx = cx * scale, centerPy = cy * scale;
      var txMin = Math.floor((centerPx - w / 2) / 256);
      var txMax = Math.floor((centerPx + w / 2) / 256);
      var tyMin = Math.max(0, Math.floor((centerPy - h / 2) / 256));
      var tyMax = Math.min(n - 1, Math.floor((centerPy + h / 2) / 256));
      for (var ty = tyMin; ty <= tyMax; ty++) {
        for (var tx = txMin; tx <= txMax; tx++) {
          var wx = ((tx % n) + n) % n;
          var left = tx * 256 - centerPx + w / 2;
          var top = ty * 256 - centerPy + h / 2;
          tileHtml += '<img class="place-tile" alt="" src="https://tile.openstreetmap.org/' + z + '/' + wx + '/' + ty + '.png" style="left:' + Math.round(left) + 'px;top:' + Math.round(top) + 'px" onerror="this.remove()">';
        }
      }
    }
    tiles.innerHTML = tileHtml;
    var markHtml = '';
    for (i = 0; i < markers.length; i++) {
      var m1 = markers[i];
      g = m1.g;
      var px = m1.cx;
      var py = m1.cy + bubbleOffset;
      var selCls = g.key === selKey ? ' selected' : '';
      if (markerModeCities) {
        markHtml += '<button class="place-dot' + (g.unknown ? ' unknown' : '') + selCls + '" type="button" data-place-key="' + esc(g.key) + '" style="left:' + Math.round(px) + 'px;top:' + Math.round(py) + 'px" aria-label="' + esc(g.name) + '，' + g.assets.length + ' 张照片"><i></i><span>' + esc(g.name) + '</span></button>';
      } else {
        markHtml += '<button class="place-bubble' + selCls + '" type="button" data-place-key="' + esc(g.key) + '" style="left:' + Math.round(px) + 'px;top:' + Math.round(py) + 'px" aria-label="' + esc(g.name) + '，' + g.assets.length + ' 张照片"><img src="' + esc(thumbUrl(g.assets[0], 120)) + '" alt="" draggable="false"><span class="place-badge">' + fmtNum(g.assets.length) + '</span><span class="place-bubble-name">' + esc(g.name) + '</span></button>';
      }
    }
    marks.innerHTML = markHtml;
  }
  function applyPlaceSelection() {
    var groups = filteredPlaceGroups();
    var g = selectedPlaceGroup(groups);
    if (!g) return;
    var marks = document.querySelectorAll('#placeMarkers [data-place-key]');
    for (var i = 0; i < marks.length; i++) {
      marks[i].classList.toggle('selected', marks[i].getAttribute('data-place-key') === g.key);
    }
    var card = $('placeCard');
    if (card) {
      card.innerHTML = placeCardHtml(g);
      card.setAttribute('aria-label', '查看 ' + g.name + ' 的照片');
    }
  }
  function onPlaceClick(e) {
    if (e.target.closest('[data-place-retry]')) { placeReset(); loadPlaceData(true); return; }
    if (e.target.closest('[data-place-year-all]')) { S.place.year = ''; S.place.selected = null; renderPlace(); return; }
    var open = e.target.closest('[data-place-open]');
    if (open) {
      var groups = filteredPlaceGroups();
      var g = selectedPlaceGroup(groups);
      if (g && g.assets.length) {
        haptic(6);
        S.previewOverride = g.assets.slice();
        openPreview(g.assets[0]);
      }
      return;
    }
    var mark = e.target.closest('[data-place-key]');
    if (mark) {
      var key = mark.getAttribute('data-place-key');
      if (key && key !== S.place.selected) {
        S.place.selected = key;
        haptic(6);
        applyPlaceSelection();
      }
    }
  }
  function onPlaceTabClick(e) {
    var b = e.target.closest('[data-place-mode]');
    if (!b) return;
    var mode = b.getAttribute('data-place-mode');
    if (mode !== 'photos' && mode !== 'cities') return;
    if (S.place.mode === mode) return;
    S.place.mode = mode;
    S.place.selected = null;
    haptic(6);
    renderPlace();
  }
  function onPlaceYearChange() {
    var sel = $('placeYear');
    S.place.year = sel ? (sel.value || '') : '';
    S.place.selected = null;
    renderPlace();
  }

  var COLOR_CATS = [
    { id: 'all', label: '全部', dot: '' },
    { id: 'red', label: '红', dot: '#e5534b' },
    { id: 'orange', label: '橙', dot: '#ed8b3a' },
    { id: 'yellow', label: '黄', dot: '#e8c840' },
    { id: 'green', label: '绿', dot: '#4f9f5f' },
    { id: 'cyan', label: '青', dot: '#41a7a5' },
    { id: 'blue', label: '蓝', dot: '#4479d4' },
    { id: 'purple', label: '紫', dot: '#7d58c4' },
    { id: 'pink', label: '粉', dot: '#e06fa7' },
    { id: 'brown', label: '棕', dot: '#8a6045' },
    { id: 'white', label: '白', dot: '#f4f2ee' },
    { id: 'gray', label: '灰', dot: '#9a9a9a' },
    { id: 'black', label: '黑', dot: '#2b2b2b' },
    { id: 'other', label: '其他', dot: '#c9c4be' }
  ];
  function colorCatMeta(id) {
    for (var i = 0; i < COLOR_CATS.length; i++) if (COLOR_CATS[i].id === id) return COLOR_CATS[i];
    return COLOR_CATS[0];
  }
  function rgbColorOrder(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    var hh = 0, ll = (mx + mn) / 2;
    var ss = mx ? d / mx : 0;
    if (d > 0) {
      if (mx === r) hh = ((g - b) / d + (g < b ? 6 : 0));
      else if (mx === g) hh = (b - r) / d + 2;
      else hh = (r - g) / d + 4;
      hh *= 60;
    }
    if (ss < 0.08) return 720 + ll * 100;
    return hh + (1 - ss) * 30 + ll * 20;
  }
  function colorCategoryOf(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (mx < 0.20) return 'black';
    var s = mx ? d / mx : 0;
    if (d === 0 || s < 0.13) {
      if (mx >= 0.90) return 'white';
      if (mx < 0.30) return 'black';
      return 'gray';
    }
    var hh = 0;
    if (mx === r) hh = ((g - b) / d + (g < b ? 6 : 0));
    else if (mx === g) hh = (b - r) / d + 2;
    else hh = (r - g) / d + 4;
    hh *= 60;
    if (mx < 0.72 && hh >= 14 && hh < 68) return 'brown';
    if (hh < 14 || hh >= 345) return 'red';
    if (hh < 40) return 'orange';
    if (hh < 68) return 'yellow';
    if (hh < 165) return 'green';
    if (hh < 198) return 'cyan';
    if (hh < 255) return 'blue';
    if (hh < 292) return 'purple';
    if (hh < 345) return mx < 0.55 ? 'purple' : 'pink';
    return 'red';
  }
  function applyColorCategory() {
    var cat = S.color.cat || 'all';
    var src = S.color.all || [];
    var arr = [];
    var has = 0;
    for (var i = 0; i < src.length; i++) {
      if (cat === 'all' || src[i].cat === cat) {
        arr.push(src[i].a);
        if (src[i].order != null) has++;
      }
    }
    S.color.list = arr;
    S.color.total = arr.length;
    S.color.hasColor = has;
    S.color.shown = Math.min(300, arr.length);
  }
  function buildColorList() {
    try { if (typeof deepLoadCache === 'function') deepLoadCache(); } catch (e) {}
    var lib = libAssets();
    var arr = [];
    var has = 0;
    for (var i = 0; i < lib.length; i++) {
      var a = lib[i];
      if (!a || a.t === 'v') continue;
      var order = null;
      var row = null;
      var cat = 'other';
      try { row = deepRowFor(a); } catch (e2) { row = null; }
      if (row && row.length >= 8) {
        var r = +row[2], g = +row[3], b = +row[4];
        if (isFinite(r) && isFinite(g) && isFinite(b) && r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255) {
          order = rgbColorOrder(r, g, b);
          cat = colorCategoryOf(r, g, b);
          has++;
        }
      }
      arr.push({ a: a, order: order, idx: arr.length, cat: cat });
    }
    arr.sort(function (x, y) {
      if (x.order != null && y.order != null) {
        if (x.order !== y.order) return x.order - y.order;
        return (y.a.d || 0) - (x.a.d || 0);
      }
      if (x.order != null) return -1;
      if (y.order != null) return 1;
      return (y.a.d || 0) - (x.a.d || 0);
    });
    S.color.all = arr;
    var counts = { all: arr.length };
    for (var k = 0; k < arr.length; k++) counts[arr[k].cat] = (counts[arr[k].cat] || 0) + 1;
    S.color.counts = counts;
    S.color.hasColorTotal = has;
    if (S.color.cat !== 'all' && !counts[S.color.cat]) S.color.cat = 'all';
    applyColorCategory();
    S.color.loaded = true;
  }
  function colorCols() {
    var z = S.color.zoom | 0;
    if (z < 0) z = 0;
    if (z >= COLOR_COLS.length) z = COLOR_COLS.length - 1;
    return COLOR_COLS[z];
  }
  function colorTilesHtml(from, to) {
    var html = '';
    for (var i = from; i < to && i < S.color.list.length; i++) {
      var a = S.color.list[i];
      html += '<button class="color-tile" type="button" data-color-id="' + esc(a.id) + '" aria-label="查看照片">' +
        '<img src="' + esc(thumbUrl(a, 256)) + '" alt="" loading="lazy" decoding="async" draggable="false"></button>';
    }
    return html;
  }
  function updateColorFooter() {
    var f = $('colorFooter');
    if (!f) return;
    f.textContent = S.color.shown >= S.color.total
      ? ('共 ' + fmtNum(S.color.total) + ' 张')
      : ('已显示 ' + fmtNum(S.color.shown) + ' / ' + fmtNum(S.color.total) + ' 张，继续下滑加载');
  }
  function applyColorZoom() {
    var cols = colorCols();
    var grid = $('colorGrid');
    if (grid) grid.style.setProperty('--cols', String(cols));
    var lab = $('colorZoomLabel');
    if (lab) lab.textContent = cols + ' 列';
    var bigger = document.querySelector('[data-color-zoom="1"]');
    var smaller = document.querySelector('[data-color-zoom="-1"]');
    if (bigger) bigger.disabled = S.color.zoom <= 0;
    if (smaller) smaller.disabled = S.color.zoom >= COLOR_COLS.length - 1;
  }
  function setColorZoom(z) {
    if (z < 0) z = 0;
    if (z >= COLOR_COLS.length) z = COLOR_COLS.length - 1;
    if (z === S.color.zoom) return;
    S.color.zoom = z;
    applyColorZoom();
  }
  function renderColorPage() {
    var body = $('colorBody');
    if (!body) return;
    if (!S.loaded) {
      body.innerHTML = S.loadError
        ? '<div class="place-state"><div class="place-empty-icon">' + icon('photos') + '</div><h3>读取相册失败</h3><p>暂时没有拿到相册内容，请重试。</p></div>'
        : '<div class="place-loading"><div class="spinner"></div><span>正在读取相册…</span></div>';
      return;
    }
    buildColorList();
    if (!S.color.all.length) {
      body.innerHTML = '<div class="place-state"><div class="place-empty-icon">' + icon('photos') + '</div><h3>还没有照片</h3><p>允许访问相册后，这里会按颜色排成一面墙。</p></div>';
      return;
    }
    var cols = colorCols();
    var cat = S.color.cat || 'all';
    var meta = colorCatMeta(cat);
    var chips = '';
    for (var ci = 0; ci < COLOR_CATS.length; ci++) {
      var cc = COLOR_CATS[ci];
      var cn = S.color.counts[cc.id] || 0;
      if (cc.id !== 'all' && !cn) continue;
      chips += '<button type="button" class="color-cat' + (cc.id === cat ? ' on' : '') + '" data-color-cat="' + cc.id + '" aria-pressed="' + (cc.id === cat ? 'true' : 'false') + '">' +
        (cc.dot ? '<span class="cat-dot" style="--dot:' + cc.dot + '"></span>' : '') +
        '<span>' + esc(cc.label) + '</span><span class="cat-n">' + fmtNum(cn) + '</span></button>';
    }
    var html = '<div class="color-info"><span>' + (cat === 'all' ? ('共 <b>' + fmtNum(S.color.total) + '</b> 张照片') : (esc(meta.label) + ' · <b>' + fmtNum(S.color.total) + '</b> 张')) + '</span><span>' + (S.color.hasColor ? '按色彩渐变' : '按时间排列') + '</span></div>';
    html += '<div class="color-cats" id="colorCats" role="group" aria-label="按颜色筛选">' + chips + '</div>';
    if (cat === 'all' && !S.color.hasColorTotal) {
      html += '<div class="color-hint">还没有色彩数据，当前按时间排列。运行一次深度扫描后，这里会按颜色渐变排列。<button type="button" data-color-scan="1">去深度扫描</button></div>';
    } else if (cat === 'all' && S.color.hasColorTotal < S.color.all.length) {
      html += '<div class="color-hint">已按 ' + fmtNum(S.color.hasColorTotal) + ' 张色彩排列，其余 ' + fmtNum(S.color.all.length - S.color.hasColorTotal) + ' 张暂按时间排在后面。</div>';
    }
    html += '<div class="color-grid" id="colorGrid" style="--cols:' + cols + '">' + colorTilesHtml(0, S.color.shown) + '</div>';
    html += '<div class="color-footer" id="colorFooter"></div>';
    html += '<div class="color-zoom" id="colorZoom">' +
      '<button type="button" data-color-zoom="-1" aria-label="缩小图片"' + (S.color.zoom >= COLOR_COLS.length - 1 ? ' disabled' : '') + '>−</button>' +
      '<span id="colorZoomLabel">' + cols + ' 列</span>' +
      '<button type="button" data-color-zoom="1" aria-label="放大图片"' + (S.color.zoom <= 0 ? ' disabled' : '') + '>+</button>' +
      '</div>';
    body.innerHTML = html;
    updateColorFooter();
  }
  function onColorClick(e) {
    if (e.target.closest('[data-color-scan]')) { openFromColorScan(); return; }
    var cb = e.target.closest('[data-color-cat]');
    if (cb) {
      var nextCat = cb.getAttribute('data-color-cat');
      if (!S.color.all || !nextCat || nextCat === S.color.cat) return;
      var chipsWrap = $('colorCats');
      var keepLeft = chipsWrap ? chipsWrap.scrollLeft : 0;
      S.color.cat = nextCat;
      applyColorCategory();
      haptic(6);
      renderColorPage();
      var ns = $('colorBody'); if (ns) ns.scrollTop = 0;
      var nc = $('colorCats'); if (nc) nc.scrollLeft = keepLeft;
      return;
    }
    var zb = e.target.closest('[data-color-zoom]');
    if (zb) {
      if (zb.disabled) return;
      var dir = +zb.getAttribute('data-color-zoom');
      haptic(6);
      setColorZoom(S.color.zoom - (dir > 0 ? 1 : -1));
      return;
    }
    var tp = e.target.closest('[data-color-id]');
    if (!tp) return;
    var id = tp.getAttribute('data-color-id');
    var a = S.byId[id] || S.byId[+id];
    if (!a) a = null;
    for (var i = 0; i < S.color.list.length; i++) if (String(S.color.list[i].id) === String(id)) { a = S.color.list[i]; break; }
    if (!a) return;
    haptic(6);
    S.previewOverride = S.color.list.slice();
    openPreview(a, 'color');
  }
  function onColorScroll(e) {
    if (S.screen !== 'color' || !S.color.loaded) return;
    if (S.color.shown >= S.color.total) return;
    var el = e.target;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 500) {
      var grid = $('colorGrid');
      if (!grid) return;
      var from = S.color.shown;
      var to = Math.min(S.color.total, from + 300);
      if (to <= from) return;
      grid.insertAdjacentHTML('beforeend', colorTilesHtml(from, to));
      S.color.shown = to;
      updateColorFooter();
    }
  }
  function colorTouchDist(t) {
    var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function onColorTouchStart(e) {
    if (S.screen !== 'color' || !e.touches || e.touches.length !== 2) { colorPinch = null; return; }
    colorPinch = { d: colorTouchDist(e.touches) };
  }
  function onColorTouchMove(e) {
    if (S.screen !== 'color' || !colorPinch || !e.touches || e.touches.length !== 2) return;
    var d = colorTouchDist(e.touches);
    if (!colorPinch.d || !d) return;
    var ratio = d / colorPinch.d;
    if (ratio > 1.22) {
      e.preventDefault();
      setColorZoom(S.color.zoom - 1);
      colorPinch.d = d;
    } else if (ratio < 0.82) {
      e.preventDefault();
      setColorZoom(S.color.zoom + 1);
      colorPinch.d = d;
    }
  }
  function onColorTouchEnd(e) {
    if (!e.touches || e.touches.length < 2) colorPinch = null;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
