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
const colors=[[220,40,40],[40,200,60],[40,70,220],[230,210,50],[130,50,200]];
for(let i=0;i<5;i++){
  const id=201+i; const size=1000000+i*1000; const d=Date.parse('2025-0'+(i+1)+'-10T10:00:00');
  assets.push({id:id,t:'i',n:'img'+id+'.jpg',w:4000,h:3000,s:size,d:d,du:0,b:'Camera',bid:1,p:'/sdcard/DCIM/Camera/img'+id+'.jpg',m:'image/jpeg',sc:false,fav:false});
  const c=colors[i]; deep[id+'|'+size+'|'+d]=[id,'h'+id,c[0],c[1],c[2],0,0,'',0.5,0.2,0.3,0.8];
}
const browser=await chromium.launch({headless:true,executablePath:'/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome',args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const page=await ctx.newPage();
const errors=[];
page.on('pageerror',e=>errors.push('PAGEERROR '+e.message));
page.on('console',m=>{ if(m.type()==='error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('CONSOLE '+m.text()); });
await page.route('https://thumb.local/**', async route=>{
  const u=new URL(route.request().url()); const m=u.pathname.match(/t\/(\d+)/); const id=m?+m[1]:201;
  const c=colors[(id-201)%5]||[150,150,150];
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="rgb('+c[0]+','+c[1]+','+c[2]+')"/><text x="8" y="70" font-size="28" fill="#fff">'+id+'</text></svg>';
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
const out={}; const log=(k,v)=>{out[k]=v;};
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('[data-open-color]',{timeout:15000});
await page.waitForFunction(()=>document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'),{timeout:10000});
await page.click('[data-open-color]');
await page.waitForSelector('#colorPage:not(.hidden)',{timeout:3000});
await page.waitForSelector('.color-tile',{timeout:5000});
const order=await page.locator('.color-tile').evaluateAll(els=>els.map(e=>e.getAttribute('data-color-id')));
log('order',order);
await page.locator('.color-tile[data-color-id="'+order[0]+'"]').click();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
log('tip',''+(await page.locator('#pvTip').innerText()));
log('start_count',await page.locator('#pvCount').innerText());
log('start_src',await page.locator('#pvImg').getAttribute('src'));
await page.screenshot({path:'/root/workspace/album-cleaner/preview-triage.png'});
await page.click('[data-pv="trash"]');
await page.waitForTimeout(150);
log('after_btn_trash_open',await page.locator('#preview:not(.hidden)').count());
log('underlying_color_open',await page.locator('#colorPage:not(.hidden)').count());
log('after_btn_trash_count',await page.locator('#pvCount').innerText());
log('after_btn_trash_src',await page.locator('#pvImg').getAttribute('src'));
const st1=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')));
log('state_after_btn', {trash:Object.keys(st1.trash||{}), keep:Object.keys(st1.keep||{})});
const cdp=await ctx.newCDPSession(page);
async function swipe(y0,y1){
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:y0,id:1}]});
  for(let k=1;k<=6;k++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195,y:y0+(y1-y0)*k/6,id:1}]}); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(350);
}
// 预览页上下滑不再做决定：状态与预览都不变
await swipe(460,220);
log('after_swipe_up_open',await page.locator('#preview:not(.hidden)').count());
log('after_swipe_up_count',await page.locator('#pvCount').innerText());
log('after_swipe_up_src',await page.locator('#pvImg').getAttribute('src'));
const st2=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')));
log('state_after_up', {trash:Object.keys(st2.trash||{}), keep:Object.keys(st2.keep||{})});
await swipe(260,520);
log('after_swipe_down_open',await page.locator('#preview:not(.hidden)').count());
log('after_swipe_down_count',await page.locator('#pvCount').innerText());
log('after_swipe_down_src',await page.locator('#pvImg').getAttribute('src'));
const st3=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')));
log('state_after_down', {trash:Object.keys(st3.trash||{}), keep:Object.keys(st3.keep||{})});
// 左右滑仍可切换
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:320,y:420,id:2}]});
for(let k=1;k<=6;k++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:320-240*k/6,y:420,id:2}]}); await page.waitForTimeout(16); }
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await page.waitForTimeout(400);
log('after_swipe_left_count',await page.locator('#pvCount').innerText());
log('after_swipe_left_src',await page.locator('#pvImg').getAttribute('src'));
const st4=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')));
log('state_after_left', {trash:Object.keys(st4.trash||{}), keep:Object.keys(st4.keep||{})});
await page.click('#pvClose');
await page.waitForFunction(()=>document.querySelector('#preview').classList.contains('hidden'),{timeout:3000});
await page.locator('.color-tile[data-color-id="'+order[0]+'"]').click();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
log('reopen_first_buttons',await page.locator('#pvActions').innerText());
await page.click('#pvClose');
await page.waitForFunction(()=>document.querySelector('#preview').classList.contains('hidden'),{timeout:3000});
// 整理卡牌页点图打开预览，也支持上下滑
await page.click('#colorBack');
await page.waitForSelector('#homeScreen:not(.hidden)',{timeout:5000});
await page.click('[data-home-start]');
await page.waitForSelector('#deckScreen:not(.hidden)',{timeout:5000});
await page.waitForSelector('#card0',{timeout:5000});
await page.waitForTimeout(300);
const deckImgSrcBefore=await page.evaluate(()=>document.querySelector('#card0')?.getAttribute('data-id')||'');
await page.locator('#card0').tap();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
log('deck_preview_tip',await page.locator('#pvTip').innerText());
log('deck_preview_count',await page.locator('#pvCount').innerText());
const deckSrc=await page.locator('#pvImg').getAttribute('src');
const deckId=(deckSrc.match(/t\/(\d+)/)||[])[1]||'';
await swipe(500,250);
log('deck_preview_after_up_open',await page.locator('#preview:not(.hidden)').count());
const stD=await page.evaluate(()=>JSON.parse(localStorage.getItem('albumclean_state_v1')));
log('deck_swiped_id',deckId);
log('deck_swiped_in_trash',!!(deckId&&stD.trash[deckId]));
log('deck_after_up_count',await page.locator('#pvCount').innerText());
log('errors',errors);
await browser.close();
console.log(JSON.stringify(out,null,2));
} finally { server.close(); }
