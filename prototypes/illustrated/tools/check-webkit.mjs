#!/usr/bin/env node
// Drive the page in WebKit (the engine of iPhone Safari) through the
// system's WebKitGTK WebDriver and MiniBrowser, and check the rest states:
// after a turn, an interrupted turn and a hide/show, nothing meant to be
// invisible is in the render tree, nothing carries a 3D transform, and the
// hinge column below the barrel is sky, not a gold line.
//
//   node tools/check-webkit.mjs [OUT_DIR]
//
// Needs WebKitWebDriver, a WebKitGTK MiniBrowser (MINIBROWSER overrides its
// path) and ImageMagick. MiniBrowser has no headless mode, so run it inside
// a headless compositor and point WAYLAND_DISPLAY at that, for example:
//   WLR_BACKENDS=headless WLR_RENDERER=pixman sway -c portrait.conf &
//   WAYLAND_DISPLAY=wayland-2 GDK_BACKEND=wayland node tools/check-webkit.mjs
// where portrait.conf sets `output * mode --custom 390x900`.
// Exits non-zero on a failed check.
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

// Same site layout as check-page.mjs: SITE_ROOT holds prototypes/illustrated/.
const root = process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PAGE = '/prototypes/illustrated/';
const coverExpect = process.env.COVER_EXPECT || 'committed';
const out = process.argv[2] || join(process.env.HOME, '.local/state/the-locket/illustrated-review/webkit');
await mkdir(out, { recursive: true });
const MINI = process.env.MINIBROWSER || '/usr/lib/webkitgtk-6.0/MiniBrowser';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  try { const body = await readFile(join(root, path)); res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const port = 4400 + Math.floor(Math.random() * 500);
const driver = spawn('WebKitWebDriver', [`--port=${port}`], { stdio: 'ignore' });
const wd = async (method, path, body) => {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (j.value && j.value.error) throw new Error(`${path}: ${j.value.error} ${j.value.message}`);
  return j.value;
};
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/status`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

const failures = [], report = [];
const log = (s) => { report.push(s); console.log(s); };
const fail = (s) => { failures.push(s); log(`FAIL ${s}`); };

let sid;
try {
  const sess = await wd('POST', '/session', { capabilities: { alwaysMatch: {
    'webkitgtk:browserOptions': { binary: MINI, args: ['--automation'] } } } });
  sid = sess.sessionId;
  log(`engine WebKitGTK ${sess.capabilities.browserVersion}`);
  const run = (script, args = []) => wd('POST', `/session/${sid}/execute/sync`, { script, args });
  const runAsync = (script, args = []) => wd('POST', `/session/${sid}/execute/async`, { script, args });
  await wd('POST', `/session/${sid}/window/rect`, { width: 390, height: 844 }).catch(() => {});
  await wd('POST', `/session/${sid}/url`, { url: `${origin}${PAGE}index.html` });
  await runAsync(`const done = arguments[0]; (function w() { document.getElementById('stage').classList.contains('ready') ? done() : setTimeout(w, 50); })();`);
  const shown = await run(`return document.getElementById('front').currentSrc`);
  const want = coverExpect === 'private' ? `${origin}/assets/cover-front.webp` : `${origin}${PAGE}assets/cover-front.webp`;
  log(`cover expected ${coverExpect}: shows ${shown.replace(origin, '')}`);
  if (shown !== want) fail(`webkit: wrong cover ${shown}`);
  const size = await run('return [innerWidth, innerHeight, devicePixelRatio]');
  log(`viewport ${size.join(' x ')}`);

  const audit = `
    const d = (id) => getComputedStyle(document.getElementById(id)).display;
    const threeD = [];
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.transform.includes('matrix3d') || cs.perspective !== 'none' || cs.transformStyle === 'preserve-3d' || /transform/.test(cs.willChange)) threeD.push(el.id || el.className || el.tagName);
    }
    const lr = document.getElementById('leafRight').getBoundingClientRect();
    const st = window.__locket.get();
    return { p: st.p, target: st.target, cover: d('cover'), coverInner: getComputedStyle(document.getElementById('coverInner')).display,
      leafLeft: d('leafLeft'), leafRight: d('leafRight'), threeD, hingeX: lr.left, top: lr.top, h: lr.height };`;
  const tap = () => run(`document.getElementById('locket').click()`);
  const settle = (v) => runAsync(`const done = arguments[1]; const v = arguments[0];
    (function w() { const s = window.__locket.get(); (s.p === v && s.target === v) ? setTimeout(done, 80) : setTimeout(w, 30); })();`, [v]);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function checkRest(label, want) {
    const a = await run(audit);
    const ok = want === 'open'
      ? a.p === 1 && a.cover === 'none' && a.leafLeft === 'block' && a.leafRight === 'block'
      : a.p === 0 && a.cover === 'block' && a.coverInner === 'none' && a.leafLeft === 'none' && a.leafRight === 'none';
    let extra = '';
    const png = Buffer.from(await wd('GET', `/session/${sid}/screenshot`), 'base64');
    const file = join(out, `webkit-rest-${label}.png`);
    await writeFile(file, png);
    if (want === 'open') {
      const s = size[2];
      const x = Math.round(a.hingeX * s), y = Math.round((a.top + a.h * 0.62) * s), hh = Math.round(a.h * 0.28 * s);
      const [r, b] = execFileSync('magick', [file, '-crop', `${Math.max(2, Math.round(2 * s))}x${hh}+${x - Math.round(s)}+${y}`, '+repage',
        '-format', '%[fx:maxima.r] %[fx:minima.b]', 'info:']).toString().trim().split(' ').map(Number);
      extra = ` | hinge column below the barrel: max r ${r.toFixed(2)}, min b ${b.toFixed(2)}`;
      if (!(b > r + 0.05)) fail(`webkit ${label}: gold at the hinge between the hearts at rest`);
    }
    log(`webkit rest ${label}: ${JSON.stringify(a)}${extra}`);
    if (!ok) fail(`webkit ${label}: rest state not clean`);
    if (a.threeD.length) fail(`webkit ${label}: 3D at rest on ${a.threeD.join(', ')}`);
  }

  await checkRest('load-closed', 'closed');
  await tap(); await settle(1); await checkRest('after-open', 'open');
  await tap(); await settle(0); await checkRest('after-close', 'closed');
  await tap(); await wait(300); await tap(); await wait(200); await tap(); await settle(1);
  await checkRest('after-interrupted', 'open');
  await tap(); await wait(250);
  const vis = (state) => run(`Object.defineProperty(document, 'visibilityState', { value: arguments[0], configurable: true });
    Object.defineProperty(document, 'hidden', { value: arguments[0] === 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));`, [state]);
  await vis('hidden'); await checkRest('while-hidden', 'closed');
  await vis('visible'); await checkRest('after-show', 'closed');
  await tap(); await settle(1);
  await run(`window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
  await checkRest('open-after-pageshow', 'open');
  // Mid-turn frames exist and use 3D only while turning.
  await tap(); await wait(450);
  const mid = await run(audit);
  log(`webkit mid-turn: p=${mid.p.toFixed(2)} 3D on ${mid.threeD.join(', ') || 'nothing'}`);
  if (!mid.threeD.length) fail('webkit: no 3D during the turn, so the turn is not running');
  await settle(0); await checkRest('after-final-close', 'closed');
} catch (e) {
  fail(`webkit could not run: ${e.message}`);
} finally {
  if (sid) await wd('DELETE', `/session/${sid}`).catch(() => {});
  driver.kill(); server.close();
}
await writeFile(join(out, 'webkit-report.txt'), report.join('\n') + (failures.length ? `\n${failures.length} FAILURES\n` : '\nALL WEBKIT CHECKS PASSED\n'));
console.log(failures.length ? `\n${failures.length} FAILURES` : '\nALL WEBKIT CHECKS PASSED');
process.exit(failures.length ? 1 : 0);
