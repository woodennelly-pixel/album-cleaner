import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import pwmod from '/root/workspace/inkmas/node_modules/playwright/index.js';
const chromium = pwmod.chromium || (pwmod.default && pwmod.default.chromium);
const www='/root/workspace/album-cleaner/android/app/src/main/assets/www';
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const server=http.createServer((req,res)=>{
  let p=decodeURIComponent((req.url||'/').split('?')[0]); if(p==='/') p='/index.html';
  const f=path.join(www,p);
  if(!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){res.writeHead(404);res.end('nf');return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
const base='http://127.0.0.1:'+port+'/index.html';
try {
const assets=[]; const deep={};
const colors={101:[220,40,40],102:[40,200,60],103:[40,70,220],104:[230,210,50],105:[130,50,200],106:[40,200,220],108:[240,120,180],109:[140,90,40],110:[128,128,128],111:[250,250,250],112:[10,10,10]};
const dateOf={101:'2024-06-15T10:00:00',102:'2025-03-08T09:00:00',103:'2025-05-20T12:00:00',104:'2025-02-11T08:00:00',105:'2025-04-02T18:00:00',106:'2024-07-10T11:00:00',107:'2025-01-05T13:00:00',108:'2024-08-01T07:00:00',109:'2025-06-01T07:00:00',110:'2023-09-09T09:00:00',111:'2023-10-10T10:00:00',112:'2023-11-11T11:00:00',113:'2025-07-07T07:00:00'};
for(let id=101; id<=112; id++){
  const size=1000000+id*1000; const d=Date.parse(dateOf[id]);
  assets.push({id:id,t:'i',n:'img'+id+'.jpg',w:4000,h:3000,s:size,d:d,du:0,b:'Camera',bid:1,p:'/sdcard/DCIM/Camera/img'+id+'.jpg',m:'image/jpeg',sc:false,fav:false});
  if(id!==107){const c=colors[id]||[128,128,128];deep[id+'|'+size+'|'+d]=[id,'h'+id,c[0],c[1],c[2],0,0,'',0.5,0.2,0.3,0.8];}
}
{ const id=113,size=2000000,d=Date.parse(dateOf[113]);
  assets.push({id:113,t:'v',n:'vid113.mp4',w:1920,h:1080,s:size,d:d,du:21000,b:'Camera',bid:1,p:'/sdcard/DCIM/Camera/vid113.mp4',m:'video/mp4',sc:false,fav:false});
  const c=[10,10,10]; deep[id+'|'+size+'|'+d]=[id,'h113',c[0],c[1],c[2],0,0,'',0.5,0.2,0.3,0.8];
}
const browser=await chromium.launch({headless:true,executablePath:'/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome',args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const page=await ctx.newPage();
const errors=[];
page.on('pageerror',e=>errors.push('PAGEERROR '+e.message));
page.on('console',m=>{ if(m.type()==='error'){ const t=m.text(); if(!/ERR_FAILED|Failed to load resource/.test(t)) errors.push('CONSOLE '+t);} });
await page.route('https://thumb.local/**', async route=>{
  const u=new URL(route.request().url());
  const m=u.pathname.match(/t\/(\d+)/);
  const id=m?+m[1]:101;
  const c=colors[id]||[150,150,150];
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
    listSystemTrash:()=>JSON.stringify([]),appVersion:()=>'2.5',markPageSeen:()=>{},liveInfo:()=>false
  };
},{assets,deep});
const out={}; const log=(k,v)=>{out[k]=v;};
await page.goto(base,{waitUntil:'load'});
await page.waitForSelector('[data-open-color]',{timeout:15000});
await page.waitForFunction(()=>document.querySelector('#loading') && document.querySelector('#loading').classList.contains('hidden'),{timeout:10000});
await page.waitForTimeout(200);
log('home_memory_cards',await page.locator('#homeScreen .memory-grid .memory-card').count());
log('home_color_link',await page.locator('#homeScreen .color-link').count());
log('home_color_link_text',await page.locator('#homeScreen .color-link').innerText());
log('home_gone_hint',await page.locator('.hero-history').count());
await page.screenshot({path:'/root/workspace/album-cleaner/home-v3.png'});
log('footprint_entries_home',await page.locator('[data-open-place]').count());
log('place_page_exists',await page.locator('#placePage').count());
log('map_scripts_loaded',await page.evaluate(()=>typeof window.CITY_LIST+'/'+typeof window.LAND_POLYS));
await page.click('[data-open-color]');
await page.waitForSelector('#colorPage:not(.hidden)',{timeout:3000});
await page.waitForSelector('.color-tile',{timeout:3000});
log('color_info_all',await page.locator('.color-info').innerText());
log('color_tiles_all',await page.locator('.color-tile').count());
log('color_first_id',await page.locator('.color-tile').first().getAttribute('data-color-id'));
log('color_hint',await page.locator('.color-hint').count()?await page.locator('.color-hint').innerText():'');
log('color_cats',await page.locator('.color-cat').allInnerTexts());
log('color_cat_on',await page.locator('.color-cat.on').innerText());
await page.screenshot({path:'/root/workspace/album-cleaner/stage4-color.png'});
const catIds=['all','red','yellow','green','cyan','blue','purple','pink','brown','white','gray','black','other'];
const catCounts={};
for(const cid of catIds){
  await page.click('.color-cat[data-color-cat="'+cid+'"]');
  await page.waitForTimeout(80);
  const tiles=await page.locator('.color-tile').evaluateAll(els=>els.map(e=>e.getAttribute('data-color-id')));
  catCounts[cid]={info:(await page.locator('.color-info').innerText()).replace(/\n/g,' | '),tiles:tiles.join(',')};
}
log('cat_counts',catCounts);
await page.click('.color-cat[data-color-cat="red"]');
await page.waitForTimeout(80);
await page.locator('.color-tile').first().click();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
log('preview_red_count',await page.locator('#pvCount').innerText());
log('preview_red_src',await page.locator('#pvImg').getAttribute('src'));
await page.click('#pvClose');
await page.click('.color-cat[data-color-cat="blue"]');
await page.waitForTimeout(80);
await page.locator('.color-tile[data-color-id="103"]').click();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
log('preview_blue_name',await page.locator('#pvName').innerText());
log('preview_blue_count',await page.locator('#pvCount').innerText());
log('preview_blue_src',await page.locator('#pvImg').getAttribute('src'));
await page.click('#pvClose');
await page.click('.color-cat[data-color-cat="all"]');
await page.waitForTimeout(80);
log('color_zoom_label0',await page.locator('#colorZoomLabel').innerText());
await page.locator('.color-tile[data-color-id="103"]').click();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
log('preview_color_count',await page.locator('#pvCount').innerText());
await page.click('#pvClose');
await page.click('[data-color-zoom="1"]');
log('color_zoom_label1',await page.locator('#colorZoomLabel').innerText());
log('color_cols1',await page.locator('#colorGrid').evaluate(el=>el.style.getPropertyValue('--cols')));
await page.locator('.color-tile[data-color-id="104"]').click();
await page.waitForSelector('#preview:not(.hidden)',{timeout:3000});
log('preview_after_zoom_name',await page.locator('#pvName').innerText());
log('preview_after_zoom_src',await page.locator('#pvImg').getAttribute('src'));
await page.click('#pvClose');
let pinchResult='no';
try{
  pinchResult=await page.evaluate(()=>{
    const body=document.getElementById('colorBody');
    const mk=(id,x,y)=>new Touch({identifier:id,target:body,clientX:x,clientY:y});
    const t1=mk(1,100,300),t2=mk(2,200,300);
    body.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[t1,t2],targetTouches:[t1,t2],changedTouches:[t1,t2]}));
    const t1b=mk(1,100,300),t2b=mk(2,300,300);
    body.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,cancelable:true,touches:[t1b,t2b],targetTouches:[t1b,t2b],changedTouches:[t1b,t2b]}));
    body.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[t1b,t2b]}));
    return document.getElementById('colorZoomLabel').textContent;
  });
}catch(e){ pinchResult='ERR '+e.message; }
log('color_zoom_label_after_pinch',pinchResult);
await page.click('.color-cat[data-color-cat="green"]');
await page.waitForTimeout(80);
await page.click('#colorBack');
await page.waitForSelector('#homeScreen:not(.hidden)',{timeout:3000});
await page.click('[data-tab="albums"]');
await page.waitForSelector('#albumsPage:not(.hidden)',{timeout:3000});
log('albums_footprint_entries',await page.locator('#albumsPage [data-open-place]').count());
log('albums_color_entries',await page.locator('#albumsPage [data-open-color]').count());
await page.click('#albumsPage [data-open-color]');
await page.waitForSelector('#colorPage:not(.hidden)',{timeout:3000});
log('color_cat_persisted',await page.locator('.color-cat.on').innerText());
log('color_tiles_persisted',await page.locator('.color-tile').count());
log('errors',errors);
await browser.close();
console.log(JSON.stringify(out,null,2));
} finally { server.close(); }
