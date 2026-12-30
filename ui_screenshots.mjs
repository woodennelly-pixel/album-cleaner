// 生成 docs/screens 下的当前界面截图（合成演示数据，不含任何真实相册内容）。
// 用法：node ui_screenshots.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const pwmod = await import('/root/workspace/inkmas/node_modules/playwright/index.js');
const { chromium } = pwmod.default || pwmod;
const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.join(here, 'android/app/src/main/assets/www');
const outDir = path.join(here, 'docs/screens');
fs.mkdirSync(outDir, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(www, p);
  if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/index.html';

const COLORS = [[214,86,66],[228,150,60],[236,205,78],[96,164,92],[74,158,120],[64,168,190],[70,116,196],[122,96,186],[210,110,170],[166,124,88],[128,132,136],[242,238,228]];
// [y,m,d,H,min, kind, bucket, sc, w,h, MB, name]
const DEFS = [
  [2026,12,28,16,20,'i','相机',false,1600,1200,4.2,'IMG_20261228_1620.jpg'],
  [2026,12,24,9,10,'i','相机',false,1920,1080,3.1,'IMG_20261224_0910.jpg'],
  [2026,12,18,20,5,'i','微信',false,1200,1600,2.6,'mmexport179241.jpg'],
  [2026,12,10,18,42,'v','相机',false,1920,1080,48.0,'VID_20261210_1842.mp4'],
  [2026,12,2,9,15,'i','截图',true,1080,2400,0.9,'Screenshot_20261202-0915.png'],
  [2026,11,26,11,30,'i','相机',false,1600,1200,5.0,'IMG_20261126_1130.jpg'],
  [2026,11,19,15,8,'i','相机',false,1600,1200,78.0,'IMG_20261119_1508.jpg'],
  [2026,11,11,10,20,'i','旅行',false,1600,1200,4.8,'IMG_20261111_1020.jpg'],
  [2026,11,3,21,0,'i','下载',false,1200,1200,1.8,'weibo_178201.jpg'],
  [2026,10,27,8,5,'i','相机',false,1200,1600,3.9,'IMG_20261027_0805.jpg'],
  [2026,10,15,19,20,'v','相机',false,3840,2160,210.0,'VID_20261015_1920.mp4'],
  [2026,10,4,14,12,'i','截图',true,1080,2400,1.1,'Screenshot_20261004-1412.png'],
  [2026,9,20,17,45,'i','相机',false,1600,1200,3.7,'IMG_20260920_1745.jpg'],
  [2026,8,14,7,30,'i','旅行',false,1920,1080,4.4,'IMG_20260814_0730.jpg'],
  [2026,8,2,12,0,'i','相机',false,1200,1200,2.2,'IMG_20260802_1200.jpg'],
  [2026,5,18,16,40,'i','相机',false,1600,1200,4.0,'IMG_20260518_1640.jpg'],
  [2026,5,2,10,25,'i','截图',true,1080,2400,0.8,'Screenshot_20260502-1025.png'],
  [2026,4,11,14,55,'i','微信',false,1200,1600,2.9,'mmexport175810.jpg'],
  [2025,12,30,19,0,'i','相机',false,1600,1200,3.6,'IMG_20251230_1900.jpg'],
  [2025,9,12,9,50,'i','相机',false,1600,1200,4.5,'IMG_20250912_0950.jpg'],
  [2025,9,3,18,15,'i','旅行',false,1920,1080,3.8,'IMG_20250903_1815.jpg'],
  [2025,8,21,21,30,'i','截图',true,1080,2400,0.7,'Screenshot_20250821-2130.png'],
  [2025,6,6,8,20,'i','相机',false,1200,1600,2.7,'IMG_20250606_0820.jpg'],
  [2025,6,1,16,0,'v','相机',false,1920,1080,32.0,'VID_20250601_1600.mp4'],
  [2025,3,15,13,5,'i','相机',false,1200,1200,1.9,'IMG_20250315_1305.jpg'],
  [2025,1,20,10,45,'i','微信',false,1600,1200,2.4,'mmexport171720.jpg'],
  [2024,12,30,15,10,'i','相机',false,1600,1200,3.3,'IMG_20241230_1510.jpg'],
  [2024,10,5,11,38,'i','旅行',false,1200,1600,4.1,'IMG_20241005_1138.jpg'],
  [2024,10,2,17,20,'i','相机',false,1600,1200,3.0,'IMG_20241002_1720.jpg'],
  [2024,7,19,6,55,'i','相机',false,1600,1200,2.8,'IMG_20240719_0655.jpg'],
  [2024,5,8,12,0,'i','截图',true,1080,2400,0.6,'Screenshot_20240508-1200.png'],
  [2024,3,22,20,30,'v','相机',false,1920,1080,22.0,'VID_20240322_2030.mp4'],
  [2023,12,30,10,5,'i','微信',false,1600,1200,2.1,'mmexport163610.jpg'],
  [2023,8,16,14,0,'i','相机',false,1600,1200,3.4,'IMG_20230816_1400.jpg'],
  [2022,11,9,9,30,'i','旅行',false,1920,1080,3.3,'IMG_20221109_0930.jpg'],
  [2022,5,1,11,11,'i','相机',false,1200,1200,1.6,'IMG_20220501_1111.jpg'],
];
const assets = [], deep = {}, byId = {};
DEFS.forEach((d, i) => {
  const id = 101 + i, [y, mo, da, H, M, kind, bucket, sc, w, h, MB, name] = d;
  const date = new Date(y, mo - 1, da, H, M, 0).getTime();
  const size = Math.round(MB * 1024 * 1024), c = COLORS[i % COLORS.length];
  const a = { id, t: kind, n: name, w, h, s: size, d: date, du: kind === 'v' ? (id % 3 === 0 ? 92 : 18) : 0, b: bucket, bid: 1 + (i % 5), p: '/sdcard/DCIM/' + bucket + '/' + name, m: kind === 'v' ? 'video/mp4' : 'image/jpeg', sc: !!sc, fav: false };
  assets.push(a); byId[id] = a;
  // 亮度(0-255)、暗部占比、过亮占比、清晰度；大部分正常，少数故意设为模糊/过暗/过曝
  let lum = 128 + (i % 25), darkFrac = 0.04, brightFrac = 0.08, sharp = 160 + (i % 40);
  if (id === 109) sharp = 18;            // 模糊
  if (id === 125) { lum = 240; brightFrac = 0.8; } // 过曝
  if (id === 130) { lum = 15; sharp = 55; }        // 过暗
  deep[id + '|' + size + '|' + date] = [id, 'h' + id, c[0], c[1], c[2], 0, 0, '', lum, darkFrac, brightFrac, sharp];
});
const state = { keep: { 102: 1, 108: 1, 114: 1, 116: 1, 125: 1, 126: 1, 130: 1, 135: 1 }, trash: { 118: 1 }, filed: {}, gone: {}, cleaned: {} };

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h, s;
  if (mx === mn) { h = 0; s = 0; }
  else {
    const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
  }
  return [h, s * 100, l * 100];
}
const hsl = (h, s, l) => 'hsl(' + ((h % 360) + 360) % 360 + ' ' + Math.round(s) + '% ' + Math.round(l) + '%)';
function sceneSvg(a) {
  const c = COLORS[assets.findIndex(x => x.id === a.id) % COLORS.length], [h, s, l] = rgbToHsl(c[0], c[1], c[2]);
  const W = 1000, H = Math.round(1000 * Math.min(1.9, Math.max(0.58, a.h / a.w)));
  const sunX = W * (0.18 + (a.id % 7) * 0.1), sunY = H * (0.2 + (a.id % 3) * 0.04), r = H * 0.095;
  const ridge = (base, amp, seed) => {
    let pts = `0,${H} 0,${base}`; const n = 6;
    for (let i = 1; i <= n; i++) { const x = W * i / n, y = base - amp * (((i * 7 + seed) % 5) / 4); pts += ` ${x.toFixed(0)},${y.toFixed(0)}`; }
    pts += ` ${W},${H}`; return `<polygon points="${pts}" fill="${hsl(h + seed * 9, s * 0.45, 40 - seed * 4)}"/>`;
  };
  const waterTop = H * 0.72;
  let g = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(h, s * 0.55, 88)}"/><stop offset="1" stop-color="${hsl(h + 22, s * 0.7, 62)}"/></linearGradient>` +
    `<linearGradient id="wat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(h + 8, s * 0.5, 55)}"/><stop offset="1" stop-color="${hsl(h + 8, s * 0.4, 30)}"/></linearGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="${sunX.toFixed(0)}" cy="${sunY.toFixed(0)}" r="${r.toFixed(0)}" fill="${hsl(h + 45, 90, 88)}" opacity="0.95"/>`;
  if (a.id % 3 === 0) g += `<path d="M${W * 0.62} ${H * 0.16} q ${W * 0.03} -${H * 0.03} ${W * 0.06} 0 q ${W * 0.03} -${H * 0.03} ${W * 0.06} 0" stroke="${hsl(h, 20, 30)}" stroke-width="3" fill="none" opacity="0.6"/>`;
  g += ridge(waterTop + H * 0.02, H * 0.28, 1) + ridge(waterTop + H * 0.05, H * 0.31, 2);
  g += `<rect x="0" y="${waterTop}" width="${W}" height="${H - waterTop}" fill="url(#wat)"/>`;
  for (let k = 0; k < 7; k++) { const y = waterTop + 18 + k * (H - waterTop - 20) / 8; g += `<rect x="${W * 0.08 + (k % 3) * W * 0.2}" y="${y.toFixed(0)}" width="${W * (0.32 - k * 0.02)}" height="4" rx="2" fill="${hsl(h + 20, 40, 78)}" opacity="${(0.42 - k * 0.04).toFixed(2)}"/>`; }
  if (a.t === 'v') g += `<circle cx="${W / 2}" cy="${H / 2}" r="${H * 0.13}" fill="rgba(15,15,15,0.55)"/><polygon points="${W / 2 - H * 0.04},${H / 2 - H * 0.065} ${W / 2 - H * 0.04},${H / 2 + H * 0.065} ${W / 2 + H * 0.07},${H / 2}" fill="#fff"/>`;
  return g + '</svg>';
}
function shotSvg(a) {
  const W = 600, H = Math.round(W * Math.min(2.4, Math.max(1, a.h / a.w))), c = COLORS[assets.findIndex(x => x.id === a.id) % COLORS.length];
  const accent = `rgb(${c[0]},${c[1]},${c[2]})`;
  let g = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#F5F2EC"/>` +
    `<rect width="${W}" height="${H * 0.045}" fill="${accent}" opacity="0.85"/>` +
    `<rect x="${W * 0.06}" y="${H * 0.07}" width="${W * 0.34}" height="${H * 0.02}" rx="6" fill="#3B3630" opacity="0.75"/>` +
    `<rect x="${W * 0.06}" y="${H * 0.11}" width="${W * 0.22}" height="${H * 0.012}" rx="4" fill="#8B8378" opacity="0.7"/>`;
  let y = H * 0.16;
  for (let k = 0; k < 7 && y < H * 0.86; k++) {
    const bh = H * (0.085 + (k % 2) * 0.02);
    g += `<rect x="${W * 0.06}" y="${y.toFixed(0)}" width="${W * 0.88}" height="${bh.toFixed(0)}" rx="16" fill="#FFFFFF"/>` +
      `<rect x="${W * 0.1}" y="${(y + bh * 0.28).toFixed(0)}" width="${W * 0.4}" height="${H * 0.013}" rx="5" fill="#4A443C" opacity="0.7"/>` +
      `<rect x="${W * 0.1}" y="${(y + bh * 0.55).toFixed(0)}" width="${W * 0.6}" height="${H * 0.009}" rx="4" fill="#A79E92" opacity="0.6"/>` +
      `<rect x="${W * 0.76}" y="${(y + bh * 0.3).toFixed(0)}" width="${W * 0.14}" height="${bh * 0.4}" rx="10" fill="${accent}" opacity="0.25"/>`;
    y += bh + H * 0.022;
  }
  g += `<rect x="${W * 0.03}" y="${H * 0.88}" width="${W * 0.94}" height="${H * 0.09}" rx="24" fill="#FFFFFF" opacity="0.95"/>`;
  for (let k = 0; k < 4; k++) g += `<circle cx="${W * (0.17 + k * 0.22)}" cy="${H * 0.925}" r="${W * 0.025}" fill="${k === 0 ? accent : '#B7AFA4'}" opacity="${k === 0 ? 0.9 : 0.55}"/>`;
  return g + '</svg>';
}

const browser = await chromium.launch({ headless: true, executablePath: '/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_FAILED|Failed to load resource/.test(t)) errors.push('CONSOLE ' + t); } });
await page.route('https://thumb.local/**', async route => {
  const u = new URL(route.request().url()); const m = u.pathname.match(/t\/(\d+)/); const id = m ? +m[1] : 101;
  const a = byId[id] || assets[0];
  const body = a.sc ? shotSvg(a) : sceneSvg(a);
  await route.fulfill({ status: 200, contentType: 'image/svg+xml', body });
});
await page.addInitScript(({ assets, deep, state }) => {
  try {
    localStorage.setItem('albumclean_state_v1', JSON.stringify(state));
    localStorage.setItem('albumclean.deepmeta.v1', JSON.stringify({ scanned: false, lastScan: Date.now() - 2 * 86400000, bytes: 0 }));
  } catch (e) {}
  window.bridge = {
    getState: () => JSON.stringify({ perm: 'full', sdk: 34 }), loadAssets: () => JSON.stringify(assets),
    hasLocationPermission: () => false, hasMediaLocationPermission: () => false, geoIndex: () => '[]',
    deepCache: () => JSON.stringify(deep), haptic: () => {}, setBackIntercept: () => {}, setSystemBars: () => {}, setKeepAwake: () => {},
    requestLocationPermission: () => {}, requestPermission: () => {}, openAppSettings: () => {},
    deepState: () => JSON.stringify({ status: 'idle' }), similarState: () => JSON.stringify({ status: 'idle' }),
    listSystemTrash: () => JSON.stringify([]), appVersion: () => '3.5', markPageSeen: () => {}, liveInfo: () => false
  };
}, { assets, deep, state });
const shots = [];
async function snap(name) {
  await page.waitForTimeout(420);
  const file = path.join(outDir, name + '.png');
  await page.screenshot({ path: file });
  shots.push({ name, bytes: fs.statSync(file).size });
}
const visible = sel => page.locator(sel + ':not(.hidden)').count().then(n => n > 0);

await page.goto(base, { waitUntil: 'load' });
await page.waitForSelector('.hero-card', { timeout: 15000 });
await page.waitForTimeout(500);
await snap('01-home');

// 卡片整理
await page.click('[data-home-start]');
await page.waitForSelector('#deckScreen:not(.hidden) .card-media', { timeout: 5000 });
await page.waitForTimeout(400);
await snap('02-deck');
await page.click('#deckBack');
await page.waitForSelector('#homeScreen:not(.hidden)', { timeout: 3000 });

// 深度清理
await page.click('[data-open-deep]');
await page.waitForSelector('#deepPage:not(.hidden) .deep-hero', { timeout: 5000 });
await page.waitForTimeout(900);
await snap('03-deep-clean');
await page.click('[data-deep-go="shot"]');
await page.waitForSelector('#deepPage:not(.hidden) .deep-list', { timeout: 5000 });
await snap('04-shot-clean');
for (let i = 0; i < 4 && !(await visible('#homeScreen')); i++) { await page.click('#deepBack'); await page.waitForTimeout(300); }
await page.waitForSelector('#homeScreen:not(.hidden)', { timeout: 3000 });

// 色彩墙 + 大图预览
await page.click('[data-open-color]');
await page.waitForSelector('#colorPage:not(.hidden) .color-tile', { timeout: 5000 });
await page.waitForTimeout(500);
await snap('05-color-wall');
const tile = page.locator('.color-tile[data-color-id="106"]');
if (await tile.count()) { await tile.first().click(); } else { await page.locator('.color-tile').first().click(); }
await page.waitForSelector('#preview:not(.hidden)', { timeout: 3000 });
await page.waitForFunction(() => { const im = document.querySelector('#pvImg'); return im && im.complete && im.naturalWidth > 0; }, { timeout: 5000 });
await page.waitForTimeout(400);
await snap('06-preview');
await page.click('#pvClose');
await page.waitForSelector('#preview.hidden', { state: 'attached', timeout: 3000 });
await page.click('#colorBack');
await page.waitForSelector('#homeScreen:not(.hidden)', { timeout: 3000 });

// 回忆盲盒
await page.click('[data-memory="random"]');
await page.waitForSelector('#memoryPage:not(.hidden) .mem-paper', { timeout: 5000 });
await page.waitForTimeout(500);
await snap('07-memory');
await page.click('#memoryBack');
await page.waitForSelector('#homeScreen:not(.hidden)', { timeout: 3000 });

// 相簿
await page.click('[data-tab="albums"]');
await page.waitForSelector('#albumsPage:not(.hidden) .card-list', { timeout: 5000 });
await page.waitForTimeout(300);
await snap('08-albums');
await page.click('[data-tab="home"]');
await page.waitForSelector('#homeScreen:not(.hidden)', { timeout: 3000 });

// 设置 + 深色首页
await page.click('#homeMore');
await page.waitForSelector('#settingsPage:not(.hidden) .set-card', { timeout: 5000 });
await page.waitForTimeout(300);
await snap('09-settings');
try {
  await page.click('[data-open-theme]');
  await page.waitForSelector('#themeSheet:not(.hidden)', { timeout: 3000 });
  await page.click('[data-theme-set="dark"]');
  await page.waitForTimeout(400);
  if (await visible('#themeSheet')) await page.click('#themeSheet .sheet-backdrop[data-close="theme"]');
  await page.click('#settingsBack');
  await page.waitForSelector('#homeScreen:not(.hidden)', { timeout: 3000 });
  await page.waitForTimeout(400);
  await snap('10-home-dark');
} catch (e) { errors.push('DARK ' + e.message); }
await browser.close(); server.close();
console.log(JSON.stringify({ shots, errors }, null, 2));
if (errors.length) process.exit(1);
