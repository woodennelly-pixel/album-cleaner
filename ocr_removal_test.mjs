// 回归测试：确认 OCR 功能已移除，截图整理与深度清理其余路径仍正常。
// 用 `node ocr_removal_test.mjs` 运行；只读、不碰任何真实媒体。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pwmod from '/root/workspace/inkmas/node_modules/playwright/index.js';
const chromium = pwmod.chromium || (pwmod.default && pwmod.default.chromium);
const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.join(here, 'android/app/src/main/assets/www');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(www, p);
  if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
try {
  const oldDate = Date.parse('2023-01-01T10:00:00');
  const newDate = Date.parse('2026-12-01T10:00:00');
  const assets = [
    { id: 401, t: 'i', n: 'Screenshot_old.png', w: 1080, h: 2400, s: 300000, d: oldDate, du: 0, b: 'Pictures', bid: 1, p: '/sdcard/Pictures/Screenshots/Screenshot_old.png', m: 'image/png', sc: true, fav: false },
    { id: 402, t: 'i', n: 'Screenshot_new.png', w: 1080, h: 2400, s: 400000, d: newDate, du: 0, b: 'Pictures', bid: 1, p: '/sdcard/Pictures/Screenshots/Screenshot_new.png', m: 'image/png', sc: true, fav: false },
    { id: 403, t: 'i', n: 'photo.jpg', w: 4000, h: 3000, s: 2000000, d: newDate, du: 0, b: 'Camera', bid: 1, p: '/sdcard/DCIM/Camera/photo.jpg', m: 'image/jpeg', sc: false, fav: false }
  ];
  const deep = {};
  for (const a of assets) deep[a.id + '|' + a.s + '|' + a.d] = [a.id, 'h' + a.id, 120, 120, 120, 0, 0, '', 0.5, 0.2, 0.3, 0.8];
  const browser = await chromium.launch({ headless: true, executablePath: '/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  await page.route('https://thumb.local/**', async route => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="rgb(120,150,170)"/></svg>';
    await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
  });
  await page.addInitScript(({ assets, deep }) => {
    window.__ocrCalls = 0;
    try {
      localStorage.setItem('albumclean.deepocr.v1', JSON.stringify({ '401': '旧文字索引' }));
      localStorage.setItem('albumclean_prefs_v1', JSON.stringify({ ocrOn: true, recentDays: 30 }));
    } catch (e) {}
    window.bridge = {
      getState: () => JSON.stringify({ perm: 'full', sdk: 34 }), loadAssets: () => JSON.stringify(assets),
      hasLocationPermission: () => false, hasMediaLocationPermission: () => false, geoIndex: () => '[]',
      deepCache: () => JSON.stringify(deep), haptic: () => {}, setBackIntercept: () => {}, setSystemBars: () => {}, setKeepAwake: () => {},
      requestLocationPermission: () => {}, requestPermission: () => {}, openAppSettings: () => {},
      deepState: () => JSON.stringify({ status: 'idle' }), similarState: () => JSON.stringify({ status: 'idle' }),
      powerStatus: () => JSON.stringify({ charging: true, level: 100 }),
      listSystemTrash: () => JSON.stringify([]), appVersion: () => '3.5', markPageSeen: () => {}, liveInfo: () => false,
      ocrImages: () => { window.__ocrCalls++; }, cancelOcr: () => { window.__ocrCalls++; }
    };
  }, { assets, deep });
  const out = {};
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'), { timeout: 15000 });
  out.deepocr_removed = await page.evaluate(() => localStorage.getItem('albumclean.deepocr.v1'));
  out.no_ocr_callbacks = await page.evaluate(() => typeof window.onOcrProgress + '/' + typeof window.onOcrDone);
  await page.click('[data-open-deep]');
  await page.waitForSelector('#deepPage:not(.hidden)', { timeout: 3000 });
  await page.waitForFunction(() => document.querySelector('#deepContent') && /截图整理/.test(document.querySelector('#deepContent').innerText), { timeout: 5000 });
  out.home_shot_row = await page.locator('[data-deep-go="shot"]').innerText();
  await page.click('[data-deep-go="shot"]');
  await page.waitForFunction(() => document.querySelector('#deepContent') && /截图按拍摄时间列出/.test(document.querySelector('#deepContent').innerText), { timeout: 5000 });
  const shotText = await page.locator('#deepContent').innerText();
  out.shot_cards = await page.locator('#deepContent .deep-asset').count();
  out.shot_has_old_badge = /旧截图超过 1 年/.test(shotText);
  out.shot_has_ocr_text = /OCR|文字识别|识别截图文字|清空索引/.test(shotText);
  out.has_start_ocr_btn = await page.locator('[data-deep-action="start-ocr"], [data-deep-action="clear-ocr"], [data-deep-action="cancel-ocr"]').count();
  out.has_search_input = await page.locator('#deepShotQ').count();
  out.suggest_btn = await page.locator('[data-deep-action="select-page"][data-key="shot"]').innerText();
  await page.click('[data-deep-action="select-page"][data-key="shot"]');
  await page.waitForTimeout(120);
  out.selected_cards = await page.locator('#deepContent .deep-asset.sel').count();
  out.selected_id = await page.locator('#deepContent .deep-asset.sel').first().getAttribute('data-id');
  out.actionbar = await page.locator('.deep-actionbar').count() ? await page.locator('.deep-actionbar').innerText() : '';
  await page.screenshot({ path: '/tmp/ocrtest/out/ocr-shot.png' });
  await page.click('#deepSettingsBtn');
  await page.waitForFunction(() => document.querySelector('#deepContent') && /保护规则/.test(document.querySelector('#deepContent').innerText), { timeout: 5000 });
  const setText = await page.locator('#deepContent').innerText();
  out.settings_has_ocr = /OCR|截图文字识别|识别截图文字/.test(setText);
  out.settings_has_protection = /保护规则/.test(setText);
  out.ocr_calls = await page.evaluate(() => window.__ocrCalls);
  out.errors = errors;
  await browser.close();
  console.log(JSON.stringify(out, null, 2));
} finally { server.close(); }
