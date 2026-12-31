// 回归测试：归档到相册面板的搜索框应实时过滤相册列表（合成数据，不涉及真实相册）。
// 用法：node album_search_test.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const pwmod = await import('/root/workspace/inkmas/node_modules/playwright/index.js');
const { chromium } = pwmod.default || pwmod;
const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.join(here, 'android/app/src/main/assets/www');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(www, p);
  if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/index.html';

const assets = [];
const buckets = ['Camera', 'Camera', 'Camera', '微信', '微信', 'huajia相册', '花嫁', 'Notes', 'Pictures/WeiXin'];
const bucketIds = {}; let nextBid = 11;
buckets.forEach((b, i) => {
  const id = 201 + i;
  if (!bucketIds[b]) bucketIds[b] = nextBid++;
  assets.push({ id, t: 'i', n: 'IMG_' + id + '.jpg', w: 1200, h: 900, s: 1.2e6, d: Date.parse('2026-01-0' + (i + 1) + 'T10:00:00'), du: 0, b: b, bid: bucketIds[b], p: '/sdcard/DCIM/' + b, m: 'image/jpeg', sc: false, fav: false });
});
const state = { keep: {}, trash: {}, filed: {}, gone: {}, cleaned: {} };

const browser = await chromium.launch({ headless: true, executablePath: '/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_FAILED|Failed to load resource/.test(t)) errors.push('CONSOLE ' + t); } });
await page.route('https://thumb.local/**', async route => {
  await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#c96"/></svg>' });
});
await page.addInitScript(({ assets, state }) => {
  try { localStorage.setItem('albumclean_state_v1', JSON.stringify(state)); } catch (e) {}
  window.bridge = {
    getState: () => JSON.stringify({ perm: 'full', sdk: 34 }), loadAssets: () => JSON.stringify(assets),
    hasLocationPermission: () => false, hasMediaLocationPermission: () => false, geoIndex: () => '[]',
    deepCache: () => '{}', haptic: () => {}, setBackIntercept: () => {}, setSystemBars: () => {}, setKeepAwake: () => {},
    requestLocationPermission: () => {}, requestPermission: () => {}, openAppSettings: () => {},
    deepState: () => JSON.stringify({ status: 'idle' }), similarState: () => JSON.stringify({ status: 'idle' }),
    listSystemTrash: () => JSON.stringify([]), appVersion: () => '3.6', markPageSeen: () => {}, liveInfo: () => false,
    fileAsset: () => {}, toast: () => {}, closeAlbumSheet: () => {}
  };
}, { assets, state });

const out = {};
const rows = () => page.locator('#albumList .album-row').count();
await page.goto(base, { waitUntil: 'load' });
await page.waitForSelector('[data-open-color]', { timeout: 15000 });
await page.waitForFunction(() => document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'), { timeout: 10000 });
await page.click('[data-open-color]');
await page.waitForSelector('#colorPage:not(.hidden) .color-tile', { timeout: 5000 });
await page.locator('.color-tile').first().click();
await page.waitForSelector('#preview:not(.hidden) [data-pv="album"]', { timeout: 5000 });
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('#preview [data-pv="album"]').click());
await page.waitForSelector('#albumSheet:not(.hidden) #albumSearch', { timeout: 5000 });
await page.waitForTimeout(300);
out.initialRows = await rows();

await page.fill('#albumSearch', 'huajia');
await page.waitForTimeout(150);
out.searchHuajiaRows = await rows();
out.searchHuajiaLabels = await page.locator('#albumList .album-row .album-name').allInnerTexts();

await page.fill('#albumSearch', 'HUajia');
await page.waitForTimeout(150);
out.upperRows = await rows();

await page.fill('#albumSearch', '花');
await page.waitForTimeout(150);
out.searchChineseRows = await rows();
out.searchChineseLabels = await page.locator('#albumList .album-row .album-name').allInnerTexts();

await page.fill('#albumSearch', 'Pictures');
await page.waitForTimeout(150);
out.searchPathRows = await rows();

await page.fill('#albumSearch', '绝对不存在的相册xyz');
await page.waitForTimeout(150);
out.noMatchEmpty = (await page.locator('#albumList').innerText()).trim();

await page.fill('#albumSearch', '');
await page.waitForTimeout(150);
out.clearedRows = await rows();

await page.fill('#albumSearch', 'huajia');
await page.waitForTimeout(100);
await page.click('#albumSheet .sheet-backdrop[data-close="album"]');
await page.waitForSelector('#albumSheet.hidden', { state: 'attached', timeout: 3000 });
await page.locator('.color-tile').first().click();
await page.waitForSelector('#preview:not(.hidden) [data-pv="album"]', { timeout: 5000 });
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('#preview [data-pv="album"]').click());
await page.waitForSelector('#albumSheet:not(.hidden)', { timeout: 3000 });
await page.waitForTimeout(200);
out.reopenInput = await page.inputValue('#albumSearch');
out.reopenRows = await rows();

const pass = out.initialRows === 6 && out.searchHuajiaRows === 1 && out.upperRows === 1 &&
  out.searchChineseRows === 1 && out.searchPathRows === 1 &&
  out.noMatchEmpty === '没有匹配的相册' && out.clearedRows === 6 &&
  out.reopenInput === '' && out.reopenRows === 6 && errors.length === 0 && fs.existsSync(path.join(www, 'app.js'));
await browser.close(); server.close();
console.log(JSON.stringify({ pass, ...out, errors }, null, 2));
process.exit(pass ? 0 : 1);
