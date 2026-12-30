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
const assets=[]; const deep={};
for(let i=0;i<6;i++){
  const id=301+i, size=1000000+i*1000, d=Date.parse('2025-0'+(i+1)+'-10T10:00:00');
  assets.push({id:id,t:'i',n:'img'+id+'.jpg',w:4000,h:3000,s:size,d:d,du:0,b:'Camera',bid:1,p:'/sdcard/DCIM/Camera/img'+id+'.jpg',m:'image/jpeg',sc:false,fav:false});
  deep[id+'|'+size+'|'+d]=[id,'h'+id,150,100,80,0,0,'',0.5,0.2,0.3,0.8];
}
const browser=await chromium.launch({headless:true,executablePath:'/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome',args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const page=await ctx.newPage();
const errors=[];
page.on('pageerror',e=>errors.push('PAGEERROR '+e.message));
page.on('console',m=>{ if(m.type()==='error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('CONSOLE '+m.text()); });
await page.route('https://thumb.local/**', async route=>{
  const u=new URL(route.request().url()); const m=u.pathname.match(/t\/(\d+)/); const id=m?+m[1]:301;
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="rgb(120,150,90)"/><text x="10" y="70" font-size="28" fill="#fff">'+id+'</text></svg>';
  await route.fulfill({status:200,contentType:'image/svg+xml',body:svg});
});
await page.addInitScript(({assets,deep})=>{
  window.bridge={
    getState:()=>JSON.stringify({perm:'full',sdk:34}),loadAssets:()=>JSON.stringify(assets),
    hasLocationPermission:()=>false,hasMediaLocationPermission:()=>false,geoIndex:()=>'[]',
    deepCache:()=>JSON.stringify(deep),haptic:()=>{},setBackIntercept:()=>{},setSystemBars:()=>{},setKeepAwake:()=>{},
    requestLocationPermission:()=>{},requestPermission:()=>{},openAppSettings:()=>{},
    deepState:()=>JSON.stringify({status:'idle'}),similarState:()=>JSON.stringify({status:'idle'}),
    listSystemTrash:()=>JSON.stringify([]),appVersion:()=>'3.3',markPageSeen:()=>{},liveInfo:()=>false
  };
},{assets,deep});
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('[data-open-color]',{timeout:15000});
await page.waitForFunction(()=>document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'),{timeout:10000});
await page.click('[data-home-start]');
await page.waitForSelector('#card0',{timeout:5000});
const out={}; const log=(k,v)=>{out[k]=v;};
const thumbId=u=>{const m=String(u||'').match(/t\/(\d+)/);return m?m[1]:'';};
log('start_card',thumbId(await page.evaluate(()=>document.querySelector('#card0 .card-img')?.getAttribute('src')||'')));
await page.locator('#card0').tap();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
const cdp=await ctx.newCDPSession(page);
async function swipeLeft(){
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:330,y:420,id:1}]});
  for(let k=1;k<=6;k++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:330-260*k/6,y:420,id:1}]}); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(300);
}
for(let i=0;i<4;i++) await swipeLeft();
log('switched_count',await page.locator('#pvCount').innerText());
log('preview_id_before_close',await page.evaluate(()=>document.querySelector('#pvImg').getAttribute('src')),await page.locator('#pvCount').innerText());
const idMid=thumbId(await page.locator('#pvImg').getAttribute('src'));
log('preview_id',idMid);
await page.click('#pvClose');
await page.waitForFunction(()=>document.querySelector('#preview').classList.contains('hidden'),{timeout:3000});
await page.waitForTimeout(200);
log('after_close_card',thumbId(await page.evaluate(()=>document.querySelector('#card0 .card-img')?.getAttribute('src')||'')));
log('after_close_img',await page.evaluate(()=>document.querySelector('#card0 .card-img')?.getAttribute('src')||''));
log('match1',thumbId(await page.evaluate(()=>document.querySelector('#card0 .card-img')?.getAttribute('src')||''))===idMid);
// 再次打开，左滑两张后点待删，预览继续，再退出：卡牌应对应预览当前项
await page.locator('#card0').tap();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
await swipeLeft();
log('second_count_before',await page.locator('#pvCount').innerText(),thumbId(await page.locator('#pvImg').getAttribute('src')));
await page.click('[data-pv="trash"]');
await page.waitForTimeout(300);
log('second_count_after',await page.locator('#pvCount').innerText(),await page.locator('#preview:not(.hidden)').count());
log('after_trash_preview_src',await page.locator('#pvImg').getAttribute('src'));
const stT=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')||'{}'));
log('after_trash_state',{trash:Object.keys(stT.trash||{}),keep:Object.keys(stT.keep||{})});
log('pv_name',await page.locator('#pvName').innerText());
const id2=thumbId(await page.locator('#pvImg').getAttribute('src'));
log('after_trash_preview_id',id2);
await page.click('#pvClose');
await page.waitForFunction(()=>document.querySelector('#preview').classList.contains('hidden'),{timeout:3000});
await page.waitForTimeout(200);
const card2=thumbId(await page.evaluate(()=>document.querySelector('#card0 .card-img')?.getAttribute('src')||''));
log('after_trash_close_card',card2);
log('match2',card2===id2);
await page.screenshot({path:'/root/workspace/album-cleaner/deck-sync.png'});
log('errors',errors);
await browser.close();
console.log(JSON.stringify(out,null,2));
} finally { server.close(); }