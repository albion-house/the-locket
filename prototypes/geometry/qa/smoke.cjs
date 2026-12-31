'use strict';
/*
 * Run from this worktree. Playwright is an optional development dependency,
 * not a runtime dependency. All fixtures are synthetic. The optional private
 * crop check keeps its outputs in git-ignored .private/ only.
 */
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),base='/prototypes/geometry/';
const blank=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140"><rect width="100" height="140" fill="#2e3a56"/><path d="M50 51l2.5 6.5L59 60l-6.5 2.5L50 69l-2.5-6.5L41 60l6.5-2.5Z" fill="#e4c98a"/></svg>');
const types={'.html':'text/html','.webp':'image/webp','.png':'image/png','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json'};
const privatePhoto=process.env.CROP_CHECK_PHOTO,dir=path.join(root,'.private','geometry-qa');fs.mkdirSync(dir,{recursive:true});
const srv=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/assets/portrait.jpg'){res.setHeader('Content-Type',privatePhoto?'image/jpeg':'image/svg+xml');if(privatePhoto)fs.createReadStream(privatePhoto).pipe(res);else res.end(blank);return}
 if(!u.pathname.startsWith(base)){res.writeHead(404).end();return}
 let rel=u.pathname.slice(base.length)||'index.html';
 if(!/^(?:[a-z0-9_.-]+\/)*[a-z0-9_.-]+$/.test(rel)||rel.includes('..')){res.writeHead(404).end();return}
 const f=path.join(root,base.slice(1),rel);if(!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return}
 res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)
});
(async()=>{
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+srv.address().port+base;
 const launch={headless:true};if(process.env.CHROMIUM_EXECUTABLE)launch.executablePath=process.env.CHROMIUM_EXECUTABLE;
 const browser=await chromium.launch(launch);try{
 for(const [name,viewport,reduce] of [['phone',{width:390,height:844},false],['small',{width:320,height:568},true],['sideways',{width:844,height:390},true]]){
  const page=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:reduce?'reduce':'no-preference',hasTouch:true});
  const errors=[],bad=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push(r.url())});
  await page.goto(url,{waitUntil:'networkidle'});const press=page.getByRole('button',{name:'Open the golden locket'});await press.waitFor();assert.equal(await press.getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#photo').getAttribute('visibility'),'visible');if(name==='phone')await page.screenshot({path:path.join(dir,'closed.png')});
  await press.focus();await page.keyboard.press('Space');
  await page.waitForFunction(()=>document.querySelector('#pendant').dataset.phase==='1.000');assert.equal(await page.locator('#inscription').getAttribute('aria-hidden'),'false');
  const [L,R,docw,win]=await page.evaluate(()=>[...['leftinside','backleaf'].map(id=>{const e=document.getElementById(id).getBoundingClientRect();return [e.left,e.right,e.top,e.bottom]}),document.documentElement.scrollWidth,window.innerWidth]);
  assert(L[0]>=-1&&R[1]<=viewport.width+1);assert(Math.abs((L[0]+R[1])/2-viewport.width/2)<4);assert(L[1]-L[0]>50&&R[1]-R[0]>50&&docw===win);
  await page.locator('#pendant').evaluate(el=>el.blur());if(name==='phone')await page.screenshot({path:path.join(dir,privatePhoto?'open-crop-check-private.png':'open-synthetic.png')});
  await page.getByRole('button',{name:'Close the golden locket'}).tap();await page.waitForFunction(()=>document.querySelector('#pendant').dataset.phase==='0.000');
  assert.equal(await page.locator('#inscription').getAttribute('aria-hidden'),'true');assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  if(name==='phone'){
   const stats=await page.evaluate(async()=>{
    const b=document.querySelector('#pendant');b.click();let drift=0,ticks=0,worstWidth=0;
    return new Promise(resolve=>{function tick(){const boxes=['backleaf','frontleaf','leftinside','leafEdge'].map(id=>document.getElementById(id)).filter(el=>el.getAttribute('visibility')!=='hidden').map(el=>el.getBoundingClientRect());
     const lo=Math.min(...boxes.map(e=>e.left)),hi=Math.max(...boxes.map(e=>e.right));drift=Math.max(drift,Math.abs((lo+hi)/2-innerWidth/2));worstWidth=Math.max(worstWidth,hi-lo);ticks++;
     if(Number(b.dataset.phase)<1){requestAnimationFrame(tick)}else{resolve({drift,worstWidth,ticks})}}requestAnimationFrame(tick)});
   });assert(stats.drift<4&&stats.worstWidth<=viewport.width);console.log('max horizontal drift: '+stats.drift.toFixed(2)+' CSS px over '+stats.ticks+' frames; max width '+stats.worstWidth.toFixed(1));
   // Reverse a moving cover without snapping it to an endpoint.
   await page.locator('#pendant').click();await page.waitForFunction(()=>Number(document.querySelector('#pendant').dataset.phase)<.85);
   const before=await page.locator('#pendant').getAttribute('data-phase');await page.locator('#pendant').click();const after=await page.locator('#pendant').getAttribute('data-phase');
   assert(Number(before)>0&&Number(after)>0&&Number(after)<1);await page.waitForFunction(()=>document.querySelector('#pendant').dataset.phase==='1.000');
  }
  console.log(name+': touch/keyboard, open/close, bounds, centering and caption pass');await page.close();
 }
 }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);srv.close();process.exitCode=1});
