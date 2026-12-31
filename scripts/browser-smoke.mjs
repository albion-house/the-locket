// Optional local browser check using Chrome/Chromium's own DevTools endpoint.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './build.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const chrome = process.env.LOCKET_CHROME;
if (!chrome) throw new Error('Set LOCKET_CHROME to an installed Chrome or Chromium executable.');
mkdirSync(join(root, '.private'), { recursive: true });
const work = mkdtempSync(join(root, '.private', 'browser-'));
let browser, server, ws;
let profile = join(work, 'profile');

const delay = ms => new Promise(r => setTimeout(r, ms));
function addStudy(key) {
  const dir = join(work, 'prototypes', key);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'),
    '<!doctype html><title>Synthetic '+key+'</title><p>Synthetic fixture, no portrait.</p>');
}
try {
  for (const file of ['index.html', 'review.css', 'review.js', 'manifest.webmanifest'])
    cpSync(join(root, file), join(work, file));
  mkdirSync(join(work, 'assets'));
  cpSync(join(root, 'assets', 'icon.png'), join(work, 'assets', 'icon.png'));
  addStudy('geometry');
  buildSite({ sourceRoot: work });

  const dist = join(work, 'dist');
  server = createServer((req, res) => {
    const path = resolve(dist, '.' + new URL(req.url, 'http://localhost').pathname);
    const file = path === dist ? join(path, 'index.html') : path;
    if (!file.startsWith(dist + sep) || !existsSync(file)) { res.writeHead(404).end(); return; }
    const types = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png'};
    try { res.writeHead(200, {'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control':'no-store'}).end(readFileSync(file)); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  browser = spawn(chrome, ['--headless', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'], env: {...process.env, HOME: work, XDG_CACHE_HOME: join(work,'cache'), XDG_CONFIG_HOME: join(work,'config'), XDG_DATA_HOME: join(work,'data')} });
  const devtools = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Chromium did not start')), 10000);
    browser.stderr.on('data', data => {
      const match = data.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    });
    browser.once('exit', code => { clearTimeout(timeout); reject(new Error('Chromium exited: '+code)); });
  });
  const endpoint = new URL(devtools);
  const list = await (await fetch('http://' + endpoint.host + '/json/list')).json();
  const page = list.find(p => p.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, {once:true}); ws.addEventListener('error', reject, {once:true}); });
  let serial = 0;
  const pending = new Map();
  ws.addEventListener('message', event => {
    const response = JSON.parse(event.data);
    const handler = pending.get(response.id);
    if (handler) {
      pending.delete(response.id);
      response.error ? handler.reject(new Error(JSON.stringify(response.error))) : handler.resolve(response.result);
    }
  });
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++serial; pending.set(id, {resolve,reject}); ws.send(JSON.stringify({id,method,params}));
    });
  }
  async function evaluate(expression) {
    const value = await cdp('Runtime.evaluate', {expression, returnByValue: true, awaitPromise:true});
    if (value.exceptionDetails) throw new Error(JSON.stringify(value.exceptionDetails));
    return value.result.value;
  }
  async function until(expression) {
    for (let i=0; i<100; i++) {
      if (await evaluate(expression)) return;
      await delay(50);
    }
    throw new Error('Timed out: ' + expression);
  }
  async function viewport(width,height) {
    await cdp('Emulation.setDeviceMetricsOverride', {width,height,deviceScaleFactor:1,mobile:true});
  }
  async function navigate(query = '') {
    await cdp('Page.navigate', {url:url+query});
    await until("document.readyState === 'complete' && !document.querySelector('#study')?.hidden");
  }
  async function press(selector) {
    const rect = await evaluate(`JSON.stringify(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`);
    const {x,y,width,height} = JSON.parse(rect);
    await cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:x+width/2,y:y+height/2});
    await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:x+width/2,y:y+height/2});
  }
  await viewport(390,844);
  await navigate('?prototype=illustrated');
  assert.equal(await evaluate("document.querySelector('#study').getAttribute('src')"), './prototypes/geometry/index.html');
  assert.equal(await evaluate("document.querySelector('[data-study=illustrated]').disabled"), true);
  assert.equal(await evaluate("document.querySelector('[data-study=illustrated] small').textContent"), 'Not ready yet');
  assert.equal(await evaluate("document.querySelector('#settings').getBoundingClientRect().width"), 44);
  const icon = await evaluate(`(async () => {
    const link = document.querySelector('link[rel="apple-touch-icon"][sizes="180x180"]');
    const response = await fetch(link.href);
    const image = new Image();
    await new Promise((resolve, reject) => {image.onload = resolve; image.onerror = reject; image.src = link.href;});
    const root = await fetch('./apple-touch-icon.png');
    const manifestResponse = await fetch(document.querySelector('link[rel="manifest"]').href);
    const manifest = await manifestResponse.json();
    return {path:new URL(link.href).pathname, ok:response.ok, type:response.headers.get('content-type'),
      root:root.ok && root.headers.get('content-type') === 'image/png',
      size:[image.naturalWidth,image.naturalHeight],
      version:new URL(link.href).searchParams.get('v'),
      manifestType:manifestResponse.headers.get('content-type'),
      icons:manifest.icons.map(icon=>icon.sizes)}
    })()`);
  assert.equal(icon.path, '/apple-touch-icon.png');
  assert.equal(icon.ok, true);
  assert.equal(icon.type, 'image/png');
  assert.equal(icon.root, true);
  assert.deepEqual(icon.size, [180, 180]);
  assert.match(icon.version, /^[a-f0-9]{12}$/);
  assert.equal(icon.manifestType, 'application/manifest+json');
  assert.deepEqual(icon.icons, ['192x192','512x512']);
  await press('#settings');
  assert.equal(await evaluate("document.querySelector('#study-menu').hidden"),false);
  assert.equal(await evaluate("document.activeElement.dataset.study"),'geometry');
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  assert.equal(await evaluate("document.querySelector('#study-menu').hidden"),true);
  assert.equal(await evaluate("document.activeElement.id"),'settings');

  addStudy('illustrated');
  buildSite({sourceRoot:work});
  await navigate();
  assert.equal(await evaluate("document.querySelector('#study').getAttribute('src')"), './prototypes/illustrated/index.html');
  await press('#settings'); await press('[data-study=geometry]');
  assert.equal(await evaluate("document.querySelector('#study').getAttribute('src')"), './prototypes/geometry/index.html');
  assert.equal(await evaluate("new URL(location.href).searchParams.get('prototype')"), 'geometry');
  await navigate();
  assert.equal(await evaluate("document.querySelector('#study').getAttribute('src')"), './prototypes/geometry/index.html');
  await viewport(844,390);
  assert.ok(await evaluate("document.querySelector('.stage').getBoundingClientRect().width < 390"));
  assert.equal(await evaluate("document.documentElement.scrollWidth"), 844);

  buildSite({sourceRoot:work,finalMode:'illustrated'});
  await navigate('?prototype=geometry');
  assert.equal(await evaluate("document.querySelector('#study').getAttribute('src')"), './prototypes/illustrated/index.html');
  assert.equal(await evaluate("document.querySelector('#review-controls').hidden"), true);
  console.log('Browser smoke passed: 390×844, landscape, missing study, gear, keyboard, persistence, final mode, Home Screen PNG/manifest routes.');
} finally {
  ws?.close();
  if (browser && browser.exitCode === null) {
    browser.kill();
    await Promise.race([new Promise(resolve => browser.once('exit',resolve)), delay(1000)]);
  }
  server?.close();
  rmSync(work, {recursive:true,force:true});
}
