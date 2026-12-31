#!/usr/bin/env node
// Drive the real index.html in headless Chromium and measure it.
//
//   PLAYWRIGHT_CORE=/path/to/playwright-core [CHROMIUM_PATH=/path/to/chrome] [LOCKET_ENGINE=webkit] node tools/check-page.mjs [OUT_DIR]
//
// Serves this folder on a free local port, then for each viewport records the
// visible assembly's bounding box and its offset from the viewport center,
// overflow, the caption's box, console errors, and every request (each must
// stay inside the folder). Screenshots go to OUT_DIR. Exits non-zero on a
// failed check.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

// Serve a site root with this folder at prototypes/illustrated/, the way the
// review Site holds it, so ../../assets/ (the private photograph and the
// optional private cover) resolves there. SITE_ROOT defaults to the
// repository, where neither private file exists.
const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = process.env.SITE_ROOT || join(here, '..', '..');
const PAGE = '/prototypes/illustrated/';
const PRIVATE = ['/assets/portrait.jpg', '/assets/cover-front.webp'];
const coverExpect = process.env.COVER_EXPECT || 'committed';   // committed or private
const out = process.argv[2] || join(process.env.HOME, '.local/state/the-locket/illustrated-review');
await mkdir(out, { recursive: true });
const pwPath = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const pw = await import(pwPath.startsWith('/') ? pathToFileURL(join(pwPath, 'index.mjs')).href : pwPath);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const served = [];
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  served.push(path);
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path || '.html')] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const engine = process.env.LOCKET_ENGINE || 'chromium';   // chromium or webkit
const browser = engine === 'chromium'
  ? await pw.chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  : await pw[engine].launch();
console.log(`engine ${engine} ${browser.version()}`);
const failures = [];
const coversSeen = new Set();
const report = [];
const log = (s) => { report.push(s); console.log(s); };
const fail = (s) => { failures.push(s); log(`FAIL ${s}`); };

async function open(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: !!opts.touch, isMobile: !!opts.touch, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  // Record which cover the first visible frame shows.
  await ctx.addInitScript(() => {
    window.__firstFrameCover = null;
    const loop = () => {
      const st = document.getElementById('stage'), fr = document.getElementById('front');
      if (st && fr && st.classList.contains('ready') && getComputedStyle(st).visibility === 'visible') window.__firstFrameCover = fr.currentSrc || fr.src;
      else requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    if (/404/.test(m.text()) && PRIVATE.some((u) => (m.location().url || '').endsWith(u))) return;   // the expected fallbacks
    errors.push(`${m.type()}: ${m.text()} ${m.location().url || ''}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(`${origin}${PAGE}index.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.getElementById('stage').classList.contains('ready'));
  await page.waitForFunction(() => window.__firstFrameCover !== null);
  const cov = await page.evaluate(() => ({ first: window.__firstFrameCover, now: document.getElementById('front').currentSrc }));
  const want = coverExpect === 'private' ? origin + '/assets/cover-front.webp' : origin + PAGE + 'assets/cover-front.webp';
  if (cov.first !== want || cov.now !== want) fail(`cover: first frame ${cov.first}, now ${cov.now}, want ${want}`);
  coversSeen.add(`${cov.first === want ? 'ok' : 'WRONG'} ${cov.first.replace(origin, '')}`);
  return { ctx, page, errors, requests };
}

// The visible assembly: right leaf plus the cover as projected on screen.
const probe = () => {
  const vis = (el) => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
  const none = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const lr = document.querySelector('#leafRight > img');
  const face = [...document.querySelectorAll('#cover img, #leafLeft img')].find(vis);
  const r1 = vis(lr) ? lr.getBoundingClientRect() : none;
  const r2 = face.getBoundingClientRect();
  const hingeX = document.getElementById('leafRight').getBoundingClientRect().left;
  const coverEl = document.getElementById('cover');
  const coverHinge = vis(coverEl) ? coverEl.getBoundingClientRect() : { left: hingeX, right: hingeX };
  const cap = document.getElementById('caption').getBoundingClientRect();
  const x0 = Math.min(r1.left, r2.left), x1 = Math.max(r1.right, r2.right);
  const y0 = Math.min(r1.top, r2.top), y1 = Math.max(r1.bottom, r2.bottom);
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const de = document.documentElement;
  return {
    box: [x0, y0, x1, y1].map((v) => +v.toFixed(1)),
    dx: +((x0 + x1) / 2 - vw / 2).toFixed(2), dy: +((y0 + y1) / 2 - vh / 2).toFixed(2),
    // The cover box's hinge edge must sit on the back leaf's hinge edge.
    hinge: vis(document.getElementById('leafRight')) ? +(hingeX - (coverHinge.left < hingeX - 0.5 ? coverHinge.right : coverHinge.left)).toFixed(2) : 0,
    hingeX: +hingeX.toFixed(2),
    face: [r2.left, r2.right].map((v) => +v.toFixed(1)),
    cap: [cap.left, cap.top, cap.right, cap.bottom].map((v) => +v.toFixed(1)),
    capOpacity: +getComputedStyle(document.getElementById('caption')).opacity,
    scroll: [de.scrollWidth - de.clientWidth, de.scrollHeight - de.clientHeight],
    moon: window.__locket.moon(),
    vw, vh, expanded: document.getElementById('locket').getAttribute('aria-expanded'),
  };
};

function checkFit(name, m, needCaption) {
  const [x0, y0, x1, y1] = m.box;
  if (x0 < 0 || y0 < 0 || x1 > m.vw || y1 > m.vh) fail(`${name}: locket outside viewport ${JSON.stringify(m.box)} in ${m.vw}x${m.vh}`);
  if (y0 < 27.5 || y1 > m.vh - 27.5) fail(`${name}: less than 28px free above or below (${y0}, ${m.vh - y1})`);
  if (m.moon && x1 > m.moon.left - 2 && y0 < m.moon.bottom) fail(`${name}: touches the crescent (${x1} vs ${m.moon.left.toFixed(1)}, ${y0} vs ${m.moon.bottom.toFixed(1)})`);
  if (Math.abs(m.dx) > 1 || Math.abs(m.dy) > 1) fail(`${name}: center offset ${m.dx},${m.dy}`);
  if (m.scroll[0] > 0 || m.scroll[1] > 0) fail(`${name}: scroll overflow ${m.scroll}`);
  if (needCaption) {
    const [c0, c1, c2, c3] = m.cap;
    if (c0 < 0 || c1 < 0 || c2 > m.vw || c3 > m.vh) fail(`${name}: caption outside viewport ${JSON.stringify(m.cap)}`);
    if (c1 < y1 - 0.5) fail(`${name}: caption overlaps locket (${c1} < ${y1})`);
    if (c1 - y1 < 13.5) fail(`${name}: caption gap only ${(c1 - y1).toFixed(1)}px`);
    if (m.vw === 390 && m.vh === 844 && (c1 - y1 < 20 || c1 - y1 > 24.5)) fail(`${name}: caption gap ${(c1 - y1).toFixed(1)}px, want 20-24`);
  }
}

const sizes = [
  ['390x844', { width: 390, height: 844 }, true],
  ['360x640', { width: 360, height: 640 }, true],
  ['844x390', { width: 844, height: 390 }, true],
  ['1280x800', { width: 1280, height: 800 }, false],
];

for (const [name, vp, touch] of sizes) {
  const { ctx, page, errors, requests } = await open(vp, { touch });
  const c = await page.evaluate(probe);
  checkFit(`${name} closed`, c, false);
  const namedClosed = await page.getByRole('img', { name: 'the wonderful cat', exact: true }).count();
  if (namedClosed !== 0) fail(`${name}: caption is announced while closed`);
  await page.screenshot({ path: join(out, `${name}-closed.png`) });
  if (touch) await page.tap('#locket'); else await page.click('#locket');
  await page.waitForFunction(() => document.getElementById('locket').getAttribute('aria-expanded') === 'true');
  const o = await page.evaluate(probe);
  checkFit(`${name} open`, o, true);
  // Open: the hinge (right leaf's left edge) is the center of the screen.
  const hingeX = await page.evaluate(() => document.getElementById('leafRight').getBoundingClientRect().left);
  log(`${name}: caption gap ${(o.cap[1] - o.box[3]).toFixed(1)}px`);
  log(`${name}: closed box ${JSON.stringify(c.box)} off ${c.dx},${c.dy} | open box ${JSON.stringify(o.box)} off ${o.dx},${o.dy} hingeX ${hingeX.toFixed(1)} (center ${vp.width / 2}) | caption ${JSON.stringify(o.cap)} opacity ${o.capOpacity}`);
  if (Math.abs(hingeX - vp.width / 2) > 2) fail(`${name}: hinge not on center (${hingeX})`);
  await page.screenshot({ path: join(out, `${name}-open.png`) });
  // The caption's accessible name is exactly the text, and only while open.
  const named = await page.getByRole('img', { name: 'the wonderful cat', exact: true }).count();
  log(`${name}: caption image named "the wonderful cat": ${named} open`);
  if (named !== 1) fail(`${name}: caption accessible name missing or wrong (${named})`);
  const capInSafe = await page.evaluate(() => {
    const r = document.getElementById('captionImg').getBoundingClientRect();
    return r.width > 50 && r.left >= 0 && r.right <= document.documentElement.clientWidth && r.bottom <= window.innerHeight;
  });
  if (!capInSafe) fail(`${name}: caption image outside the viewport or not drawn`);
  if (errors.length) fail(`${name}: console ${errors.join(' | ')}`);
  const outside = requests.filter((u) => !u.startsWith(origin + PAGE) && !PRIVATE.some((x) => u === origin + x));
  const portraitReqs = requests.filter((u) => u.endsWith('/assets/portrait.jpg'));
  log(`${name}: ${requests.length} requests, portrait.jpg tried ${portraitReqs.length}x`);
  if (outside.length) fail(`${name}: requests outside the folder ${outside.join(', ')}`);
  await ctx.close();
}

// Rest states: nothing hidden in the render tree, no 3D, sky at the hinge.
const audit = () => {
  const d = (id) => getComputedStyle(document.getElementById(id)).display;
  const threeD = [];
  for (const el of document.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.transform.includes('matrix3d') || cs.perspective !== 'none' || cs.transformStyle === 'preserve-3d' || /transform/.test(cs.willChange)) threeD.push(el.id || el.className || el.tagName);
  }
  const inner = document.getElementById('coverInner');
  const lr = document.getElementById('leafRight').getBoundingClientRect();
  const st = window.__locket.get();
  return { p: st.p, target: st.target, cover: d('cover'), coverInner: getComputedStyle(inner).display,
    front: getComputedStyle(document.getElementById('front')).display, leafLeft: d('leafLeft'), leafRight: d('leafRight'), threeD,
    hingeX: lr.left, top: lr.top, h: lr.height };
};
async function checkRest(page, label, want) {
  const a = await page.evaluate(audit);
  const ok = want === 'open'
    ? a.p === 1 && a.cover === 'none' && a.leafLeft === 'block' && a.leafRight === 'block'
    : a.p === 0 && a.cover === 'block' && a.coverInner === 'none' && a.leafLeft === 'none' && a.leafRight === 'none';
  let sky = '';
  if (want === 'open') {
    // Below the barrel the two hearts part: a column at the hinge there,
    // from 62% to 90% of the leaf height, must be sky, not a gold line.
    const file = join(out, `rest-${label}.png`);
    await page.screenshot({ path: file });
    const x = Math.round(a.hingeX * 2), y = Math.round((a.top + a.h * 0.62) * 2), hh = Math.round(a.h * 0.28 * 2);
    const [r, b] = execFileSync('magick', [file, '-crop', `2x${hh}+${x - 1}+${y}`, '+repage', '-format', '%[fx:maxima.r] %[fx:minima.b]', 'info:']).toString().trim().split(' ').map(Number);
    sky = ` | hinge column below the barrel: max r ${r.toFixed(2)}, min b ${b.toFixed(2)}`;
    if (!(b > r + 0.05)) fail(`${label}: gold at the hinge between the hearts at rest`);
    // And the whole hinge strip looks the same with every overlay forced off.
    const clip = { x: a.hingeX - 12, y: a.top, width: 24, height: a.h };
    const withAll = await page.screenshot({ clip });
    await page.addStyleTag({ content: '#cover { display: none !important; }', }).then((h) => h.evaluate((el) => { el.id = 'bare'; }));
    const bare = await page.screenshot({ clip });
    await page.evaluate(() => document.getElementById('bare').remove());
    const same = Buffer.compare(withAll, bare) === 0;
    sky += ` | hinge strip identical with overlays off: ${same}`;
    if (!same) fail(`${label}: something besides the two leaves is drawn at the hinge`);
  }
  log(`rest ${label}: ${JSON.stringify(a)}${sky}`);
  if (!ok) fail(`${label}: rest state not clean`);
  if (a.threeD.length) fail(`${label}: 3D at rest on ${a.threeD.join(', ')}`);
}
{
  const { ctx, page, errors } = await open({ width: 390, height: 844 }, { touch: true });
  const settled = (v) => page.waitForFunction((x) => { const s = window.__locket.get(); return s.p === x && s.target === x; }, v);
  await checkRest(page, 'load-closed', 'closed');
  await page.tap('#locket'); await settled(1); await page.waitForTimeout(50);
  await checkRest(page, 'after-open', 'open');
  await page.tap('#locket'); await settled(0); await page.waitForTimeout(50);
  await checkRest(page, 'after-close', 'closed');
  // Interrupted: open, tap again mid-turn, tap a third time; ends open.
  await page.tap('#locket'); await page.waitForTimeout(300); await page.tap('#locket'); await page.waitForTimeout(200); await page.tap('#locket');
  await settled(1); await page.waitForTimeout(50);
  await checkRest(page, 'after-interrupted', 'open');
  // Hidden mid-turn: the turn finishes at once, and stays clean when shown again.
  await page.tap('#locket'); await page.waitForTimeout(250);
  const hide = (v) => page.evaluate((state) => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    Object.defineProperty(document, 'hidden', { value: state === 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  await hide('hidden');
  await checkRest(page, 'while-hidden', 'closed');
  await hide('visible');
  await checkRest(page, 'after-show', 'closed');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await checkRest(page, 'after-pageshow', 'closed');
  await page.tap('#locket'); await settled(1); await page.waitForTimeout(50);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await checkRest(page, 'open-after-pageshow', 'open');
  if (errors.length) fail(`rest: console ${errors.join(' | ')}`);
  await ctx.close();
}

// Frames across the turn at 390x844, set directly, and the real animation sampled per frame.
{
  const { ctx, page, errors } = await open({ width: 390, height: 844 }, { touch: true });
  const frames = [];
  // Near edge-on, nothing stands at the hinge but the cover's own sliver:
  // the frame with the cover differs from the frame without it only inside
  // the cover's projected box, and at dead edge-on not at all.
  const bareStyle = async (on) => page.evaluate((v) => {
    let el = document.getElementById('bare');
    if (v && !el) { el = document.createElement('style'); el.id = 'bare'; el.textContent = '#cover { display: none !important; }'; document.head.append(el); }
    if (!v && el) el.remove();
  }, on);
  if (await page.locator('#edge').count()) fail('the edge-on lens still exists');
  for (const t of [0.46, 0.48, 0.5, 0.52, 0.54]) {
    await page.evaluate((v) => window.__locket.set(v), t);
    const m = await page.evaluate(probe);
    // The cover's own sliver: its visible face image, hinge knuckle included.
    const cr = await page.evaluate(() => { const im = [...document.querySelectorAll('#cover img')].find((e) => getComputedStyle(e).display !== 'none'); const r = im.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
    const tag = String(Math.round(t * 100)).padStart(3, '0');
    const a = join(out, `390x844-edge-${tag}.png`), b = join(out, `_bare-${tag}.png`);
    await page.screenshot({ path: a });
    await bareStyle(true); await page.screenshot({ path: b }); await bareStyle(false);
    // Bounding box of what differs by more than resampling noise, with
    // isolated specks of texture opened away; a drawn line survives. At 2x.
    let diff = '';
    try {
      diff = execFileSync('magick', [a, b, '-compose', 'difference', '-composite', '-colorspace', 'gray', '-threshold', '25%', '-morphology', 'Open', 'Square:1', '-format', '%@', 'info:'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch { diff = ''; }
    execFileSync('rm', ['-f', b]);
    const mm = /^(\d+)x(\d+)\+(\d+)\+(\d+)$/.exec(diff);
    const none = !mm || +mm[1] === 0 || +mm[2] === 0 || +mm[1] >= 780;
    let msg = 'no difference';
    if (!none) {
      const [w, h, x, y] = mm.slice(1).map((v) => +v / 2);
      msg = `differs in ${w}x${h} at ${x},${y} css px; cover face box ${cr.map((v) => v.toFixed(1)).join(',')}`;
      // Allow a device pixel of antialiasing around the cover's own box.
      if (x < cr[0] - 1 || x + w > cr[2] + 1 || y < cr[1] - 1 || y + h > cr[3] + 1) fail(`edge-on p=${t}: something besides the cover's sliver is drawn at the hinge`);
      if (t === 0.5 && w > 1.5) fail(`edge-on p=0.50: the cover shows ${w}px wide at dead edge-on`);
    }
    log(`edge-on p=${t}: face ${(m.face[1] - m.face[0]).toFixed(1)}px wide; ${msg}`);
  }
  for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7, 0.8, 0.9, 1]) {
    await page.evaluate((v) => window.__locket.set(v), t);
    const m = await page.evaluate(probe);
    frames.push({ t, ...m });
    checkFit(`frame p=${t}`, m, false);
    if (Math.abs(m.hinge) > 0.75) fail(`frame p=${t}: hinge gap ${m.hinge}px`);
    log(`frame p=${t.toFixed(2)} box ${JSON.stringify(m.box)} center offset ${m.dx},${m.dy} hinge gap ${m.hinge}`);
    if ([0, 0.2, 0.4, 0.5, 0.6, 0.8, 1].includes(t)) await page.screenshot({ path: join(out, `390x844-frame-${String(Math.round(t * 100)).padStart(3, '0')}.png`) });
  }
  await page.evaluate(() => window.__locket.set(0));
  // Real-time run: sample every animation frame through a full open.
  const live = await page.evaluate((probeSrc) => new Promise((resolve) => {
    const pr = eval(`(${probeSrc})`);
    const samples = [];
    const loop = () => {
      const m = pr();
      samples.push([m.dx, m.dy, m.hinge]);
      if (m.expanded === 'true' && samples.length > 5) resolve(samples); else requestAnimationFrame(loop);
    };
    document.getElementById('locket').click();
    requestAnimationFrame(loop);
  }), probe.toString());
  const maxOff = Math.max(...live.map(([x, y]) => Math.hypot(x, y)));
  const maxGap = Math.max(...live.map(([, , h]) => Math.abs(h)));
  log(`live open: ${live.length} frames, max center offset ${maxOff.toFixed(2)}px, max hinge gap ${maxGap.toFixed(2)}px`);
  if (maxOff > 1) fail(`live open center offset ${maxOff}`);
  // A tap mid-turn reverses smoothly: progress must change direction once, with no jump.
  const rev = await page.evaluate(() => new Promise((resolve) => {
    const ps = [];
    document.getElementById('locket').click();             // start closing
    const t0 = performance.now();
    let tapped = false;
    const loop = (now) => {
      ps.push(window.__locket.get().p);
      if (!tapped && now - t0 > 450) { tapped = true; document.getElementById('locket').click(); }
      if (tapped && window.__locket.get().p === window.__locket.get().target) resolve(ps); else requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }));
  let maxStep = 0, turns = 0;
  for (let i = 1; i < rev.length; i++) {
    maxStep = Math.max(maxStep, Math.abs(rev[i] - rev[i - 1]));
    if (i > 1 && Math.sign(rev[i] - rev[i - 1]) * Math.sign(rev[i - 1] - rev[i - 2]) < 0) turns++;
  }
  log(`tap mid-turn: ${rev.length} frames, direction changes ${turns}, largest per-frame step ${maxStep.toFixed(3)} (of 1), ends at p=${rev.at(-1)}`);
  if (turns > 1 || maxStep > 0.08) fail('mid-turn tap was not smooth');
  if (errors.length) fail(`frames: console ${errors.join(' | ')}`);
  await writeFile(join(out, 'frames.json'), JSON.stringify(frames, null, 1));
  await ctx.close();
}

// The caption alone at 3x, as the browser draws it.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  await page.goto(`${origin}${PAGE}index.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.__locket.set(1));
  await page.locator('#caption').screenshot({ path: join(out, 'caption-3x-browser.png') });
  await ctx.close();
}

// Keyboard: Tab to focus, Enter opens, Space closes, focus ring visible.
{
  const { ctx, page } = await open({ width: 390, height: 844 });
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement.id + ' ' + getComputedStyle(document.activeElement).outlineStyle);
  await page.screenshot({ path: join(out, 'keyboard-1-focus.png') });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('locket').getAttribute('aria-expanded') === 'true');
  const a = await page.evaluate(() => ({ label: document.getElementById('locket').getAttribute('aria-label'), status: document.getElementById('status').textContent, cat: document.getElementById('catImg').alt, hidden: document.getElementById('stage').getAttribute('aria-hidden') }));
  await page.screenshot({ path: join(out, 'keyboard-2-enter-open.png') });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.getElementById('locket').getAttribute('aria-expanded') === 'false');
  const b = await page.evaluate(() => ({ label: document.getElementById('locket').getAttribute('aria-label'), status: document.getElementById('status').textContent, cat: document.getElementById('catImg').alt, hidden: document.getElementById('stage').getAttribute('aria-hidden') }));
  await page.screenshot({ path: join(out, 'keyboard-3-space-closed.png') });
  log(`keyboard: focus "${focused}"; after Enter ${JSON.stringify(a)}; after Space ${JSON.stringify(b)}`);
  if (!focused.startsWith('locket ') || focused.endsWith('none')) fail('keyboard focus ring missing');
  if (a.hidden !== 'false' || !a.cat || b.hidden !== 'true' || b.cat) fail('assistive state wrong');
  await ctx.close();
}

// Reduced motion: no turn, a short cross-fade.
{
  const { ctx, page } = await open({ width: 390, height: 844 }, { reduced: true });
  await page.click('#locket');
  const mid = await page.evaluate(() => new Promise((r) => setTimeout(() => r(document.getElementById('cover').style.transform), 80)));
  await page.waitForFunction(() => document.getElementById('locket').getAttribute('aria-expanded') === 'true');
  const after = await page.evaluate(() => document.getElementById('cover').style.transform);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, 'reduced-motion-open.png') });
  log(`reduced motion: cover transform at 80 ms "${mid}", after "${after}"`);
  if (mid && mid !== 'none') fail('reduced motion still turns');
  await ctx.close();
}

await browser.close();
server.close();
const outsideServed = served.filter((p) => !p.startsWith(PAGE.slice(1)) && !PRIVATE.some((x) => p === x.slice(1)));
log(`cover expected: ${coverExpect}; first visible frame showed: ${[...coversSeen].join(' | ')}`);
log(`served ${new Set(served).size} distinct files: ${[...new Set(served)].sort().join(', ')}`);
if (outsideServed.length) fail('request outside folder');
await writeFile(join(out, 'report.txt'), report.join('\n') + '\n' + (failures.length ? `\n${failures.length} FAILURES\n` : '\nALL CHECKS PASSED\n'));
console.log(failures.length ? `\n${failures.length} FAILURES` : '\nALL CHECKS PASSED');
process.exit(failures.length ? 1 : 0);
