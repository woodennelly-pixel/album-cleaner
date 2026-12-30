import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import pwmod from '/root/workspace/inkmas/node_modules/playwright/index.js';
const chromium = pwmod.chromium || (pwmod.default && pwmod.default.chromium);
const www='/root/workspace/album-cleaner/android/app/src/main/assets/www';
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=http.createServer((req,res)=>{ let p=decodeURIComponent((req.url||'/').split('?')[0]); if(p==='/') p='/index.html'; const f=path.join(www,p); if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end('nf');return;} res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/index.html';
try {
const assets=[]; const deep={};
const colors=[[220,40,40],[40,200,60],[40,70,220],[230,210,50],[130,50,200]];
for(let i=0;i<5;i++){ const id=201+i; const size=1000000+i*1000; const d=Date.parse('2025-0'+(i+1)+'-10T10:00:00'); assets.push({id:id,t:'i',n:'img'+id+'.jpg',w:4000,h:3000,s:size,d:d,du:0,b:'Camera',bid:1,p:'/sdcard/DCIM/Camera/img'+id+'.jpg',m:'image/jpeg',sc:false,fav:false}); const c=colors[i]; deep[id+'|'+size+'|'+d]=[id,'h'+id,c[0],c[1],c[2],0,0,'',0.5,0.2,0.3,0.8]; }
const browser=await chromium.launch({headless:true,executablePath:'/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome',args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const page=await ctx.newPage();
const logs=[]; page.on('pageerror',e=>logs.push('PAGEERROR '+e.message));
await page.route('https://thumb.local/**', async route=>{ const u=new URL(route.request().url()); const m=u.pathname.match(/t\/(\d+)/); const id=m?+m[1]:201; await route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="rgb(200,80,80)"/></svg>'}); });
await page.addInitScript(({assets,deep})=>{ window.bridge={ getState:()=>JSON.stringify({perm:'full',sdk:34}),loadAssets:()=>JSON.stringify(assets), hasLocationPermission:()=>false,hasMediaLocationPermission:()=>false,geoIndex:()=>'[]', deepCache:()=>JSON.stringify(deep),haptic:()=>{},setBackIntercept:()=>{},setSystemBars:()=>{},setKeepAwake:()=>{}, requestLocationPermission:()=>{},requestPermission:()=>{},openAppSettings:()=>{}, deepState:()=>JSON.stringify({status:'idle'}),similarState:()=>JSON.stringify({status:'idle'}), listSystemTrash:()=>JSON.stringify([]),appVersion:()=>'3.0',markPageSeen:()=>{},liveInfo:()=>false }; },{assets,deep});
await page.goto(base,{waitUntil:'load'});
await page.waitForFunction(()=>document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'),{timeout:10000});
await page.click('[data-open-color]');
await page.waitForSelector('#colorPage:not(.hidden)',{timeout:3000});
await page.waitForSelector('.color-tile',{timeout:5000});
await page.locator('.color-tile').first().tap();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
const out={}; out.tip=await page.locator('#pvTip').innerText(); out.before=await page.locator('#pvCount').innerText();
const client=await ctx.newCDPSession(page);
async function swipe(y0,y1){ await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:y0,id:1}]}); for(let k=1;k<=6;k++){ await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195,y:y0+(y1-y0)*k/6,id:1}]}); await page.waitForTimeout(16);} await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await page.waitForTimeout(350); }
await swipe(500,250);
out.afterUpCount=await page.locator('#pvCount').innerText();
out.afterUpOpen=await page.locator('#preview:not(.hidden)').count();
out.state1=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')));
await swipe(300,550);
out.afterDownCount=await page.locator('#pvCount').innerText();
out.state2=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')));
out.logs=logs;
console.log(JSON.stringify(out,null,2));
await browser.close();
} finally { server.close(); }