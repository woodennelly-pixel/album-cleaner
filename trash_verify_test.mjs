import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import pwmod from '/root/workspace/inkmas/node_modules/playwright/index.js';
const chromium = pwmod.chromium || (pwmod.default && pwmod.default.chromium);
const www='/root/workspace/album-cleaner/android/app/src/main/assets/www';
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=http.createServer((req,res)=>{
  let p=decodeURIComponent((req.url||'/').split('?')[0]); if(p==='/') p='/index.html';
  const f=path.join(www,p);
  if(!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){res.writeHead(404);res.end('nf');return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/index.html';
try {
const assets=[{id:301,t:'i',n:'img301.jpg',w:4000,h:3000,s:226000,d:Date.parse('2025-05-10T10:00:00'),du:0,b:'Camera',bid:1,p:'/sdcard/DCIM/Camera/img301.jpg',m:'image/jpeg',sc:false,fav:false}];
const deep={};
const browser=await chromium.launch({headless:true,executablePath:'/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome',args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const page=await ctx.newPage();
const errors=[];
page.on('pageerror',e=>errors.push('PAGEERROR '+e.message));
await page.route('https://thumb.local/**', async route=>{
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="rgb(200,120,60)"/></svg>';
  await route.fulfill({status:200,contentType:'image/svg+xml',body:svg});
});
await page.addInitScript(({assets,deep})=>{
  window.bridge={
    getState:()=>JSON.stringify({perm:'full',sdk:34}),loadAssets:()=>JSON.stringify(assets),
    hasLocationPermission:()=>false,hasMediaLocationPermission:()=>false,geoIndex:()=>'[]',
    deepCache:()=>JSON.stringify(deep),haptic:()=>{},setBackIntercept:()=>{},setSystemBars:()=>{},setKeepAwake:()=>{},
    requestLocationPermission:()=>{},requestPermission:()=>{},openAppSettings:()=>{},
    deepState:()=>JSON.stringify({status:'idle'}),similarState:()=>JSON.stringify({status:'idle'}),
    listSystemTrash:()=>JSON.stringify([]),appVersion:()=>'2.6',markPageSeen:()=>{},liveInfo:()=>false
  };
},{assets,deep});
await page.goto(base,{waitUntil:'load'});
await page.waitForFunction(()=>document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'),{timeout:10000});
await page.evaluate(()=>{
  localStorage.setItem('albumclean_state_v1', JSON.stringify({trash:{'301':Date.now()}, lastTrash:{t:Date.now()-3600000, counts:{groupsTrashed:1}, sizes:{trashed:226000,trashedStillOccupies:226000}, freeDelta:-368640, freeBefore:63000000000, freeAfter:62999600000, groups:[{id:'301',state:'trashed',size:226000}]}}));
});
await page.reload({waitUntil:'load'});
await page.waitForFunction(()=>document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'),{timeout:10000});
await page.click('[data-tab="trash"]');
await page.waitForSelector('#trashPage:not(.hidden)',{timeout:3000});
const out={};
out.collapsed_text = await page.locator('#trashVerify').innerText();
out.collapsed_has_body = await page.locator('#trashVerify .tv-body').count();
out.collapsed_height = await page.locator('#trashVerify').evaluate(e=>e.getBoundingClientRect().height);
await page.click('#trashVerify [data-tv-toggle]');
await page.waitForTimeout(150);
out.expanded_has_body = await page.locator('#trashVerify .tv-body').count();
out.expanded_text = await page.locator('#trashVerify').innerText();
out.expanded_height = await page.locator('#trashVerify').evaluate(e=>e.getBoundingClientRect().height);
await page.screenshot({path:'/root/workspace/album-cleaner/trash-verify-open.png'});
await page.click('#trashVerify [data-tv-toggle]');
await page.waitForTimeout(150);
out.recollapsed_has_body = await page.locator('#trashVerify .tv-body').count();
out.errors=errors;
await browser.close();
console.log(JSON.stringify(out,null,2));
} finally { server.close(); }