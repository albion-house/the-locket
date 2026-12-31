// The illustrated locket: one flat cover turns left on a hinge at its left
// edge, like a book cover. The front image shows until the cover is edge-on,
// then the left inner leaf shows. Every frame the whole assembly is scaled and
// moved so the center of what is visible sits on the center of the screen.
(() => {
  'use strict';
  const L = window.LOCKET_LAYOUT || { left: { w: 0.92 }, right: { w: 0.93 }, front: { w: 1.07, axis: 0.04 }, window: { x: 0.08, y: 0.18, w: 0.69, h: 0.67 } };
  const DURATION = 1100;          // ms for a full turn
  const PERSPECTIVE = 6;          // camera distance, in leaf heights
  const CLOSED_GROWTH = 1.3;      // closed heart may be this much taller than one open leaf
  const MAX_LEAF_H = 380;         // css px, so a desktop window stays calm
  const MARGIN = 14;              // css px at the sides
  const GAP_SHARE = 0.055, GAP_MIN = 14, GAP_MAX = 24;   // caption gap: share of the shorter side, in css px
  const MARGIN_V = 28;            // css px kept free above and below
  const MOON_CLEAR = 24;          // css px kept between the locket and the crescent
  const EDGE_TUCK = 6;            // css px: the edge sits this far into the back leaf, over its hinge
  const EDGE_PX = 5;              // css px: widest point of the cover's gold edge while edge-on
  const SHADE = { front: 0.22, inner: 0.16 };   // most darkening on each face
  const PORTRAIT = '../../assets/portrait.jpg';   // staged privately by the review Site

  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), cover = $('cover'), leafLeft = $('leafLeft'), leafRight = $('leafRight'), photo = $('photo');
  const coverInner = $('coverInner');
  const front = $('front'), button = $('locket'), caption = $('caption'), status = $('status');
  const edgeEl = $('edge'), catImg = $('catImg'), photoImg = $('photoImg'), insets = $('insets');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let geo = null;      // layout for the current viewport
  let p = 0;           // turn progress, 0 closed .. 1 open
  let target = 0;
  let raf = 0, last = 0;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);   // soft in, soft out

  // Where a point at local x on the turning cover lands, and how much taller
  // it looks, for a cover of height 1 at angle th under the camera distance.
  function project(x, th) {
    const f = PERSPECTIVE / (PERSPECTIVE - x * Math.sin(th));
    return { x: x * Math.cos(th) * f, grow: f };
  }
  // Extent of what is visible, in units of the leaf height, hinge at x = 0.
  function extent(th) {
    const turned = th > Math.PI / 2;
    const a = turned ? 0 : -L.front.axis, b = turned ? L.left.w : L.front.w - L.front.axis;
    const pa = project(a, th), pb = project(b, th);
    let x0 = Math.min(pa.x, pb.x), x1 = Math.max(pa.x, pb.x);
    if (th > 1e-4) { x0 = Math.min(x0, 0); x1 = Math.max(x1, L.right.w); }   // the back leaf shows
    return { x0, x1, grow: Math.max(1, pa.grow, pb.grow) };
  }

  function measure() {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const cs = getComputedStyle(insets);
    const it = parseFloat(cs.paddingTop) || 0, ir = parseFloat(cs.paddingRight) || 0;
    const ib = parseFloat(cs.paddingBottom) || 0, il = parseFloat(cs.paddingLeft) || 0;
    const left = il + MARGIN, right = vw - ir - MARGIN, top = it + MARGIN_V, bottom = vh - ib - MARGIN_V;
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const capH = caption.getBoundingClientRect().height || 30;
    const roomW = right - left, roomH = bottom - top;
    // Open: both leaves side by side, centered, the caption below them.
    const gap = clamp(Math.min(vw, vh) * GAP_SHARE, GAP_MIN, GAP_MAX);
    let ho = Math.min(roomW / (L.left.w + L.right.w), 2 * (bottom - cy - gap - capH), MAX_LEAF_H);
    // Closed: one heart, somewhat larger, never wider or taller than the room.
    let hc = Math.min(ho * CLOSED_GROWTH, roomW / L.front.w, roomH);
    // Check every frame of the turn: width, and the perspective's extra height.
    let worst = 0;
    for (let i = 0; i <= 90; i++) {
      const e = i / 90, h = hc + (ho - hc) * e, x = extent(Math.PI * e);
      worst = Math.max(worst, (h * x.grow) / roomH, (h * (x.x1 - x.x0)) / roomW);
    }
    if (worst > 1) { ho /= worst; hc /= worst; }
    // Keep every frame clear of the crescent, wherever cover/right-top puts it.
    const moon = moonBox(vw, vh);
    if (moon) {
      for (let pass = 0; pass < 20; pass++) {
        let hit = false;
        for (let i = 0; i <= 30 && !hit; i++) {
          const e = i / 30, h = hc + (ho - hc) * e, x = extent(Math.PI * e);
          const half = (h * (x.x1 - x.x0)) / 2, vhalf = (h * x.grow) / 2;
          hit = cx + half > moon.left - MOON_CLEAR && cy - vhalf < moon.bottom + MOON_CLEAR;
        }
        if (!hit) break;
        ho *= 0.96; hc *= 0.96;
      }
    }
    return { cx, cy, ho, hc, gap };
  }

  // The crescent's box on screen, for a sky drawn with cover, anchored right top.
  function moonBox(vw, vh) {
    const S = L.sky;
    if (!S || !S.moon) return null;
    const scale = Math.max(vw / S.aspect, vh);          // rendered sky height
    const w = scale * S.aspect, ox = vw - w;
    return { left: ox + S.moon.x * w, bottom: (S.moon.y + S.moon.h) * scale };
  }

  function sizeStage() {
    const { ho } = geo;
    Object.assign(leafLeft.style, { left: `${-L.left.w * ho}px`, width: `${L.left.w * ho}px`, height: `${ho}px` });
    Object.assign(leafRight.style, { left: '0px', width: `${L.right.w * ho}px`, height: `${ho}px` });
    Object.assign(cover.style, { left: '0px', width: `${L.left.w * ho}px`, height: `${ho}px` });
    Object.assign(front.style, { left: `${-L.front.axis * ho}px`, width: `${L.front.w * ho}px` });
    const W = L.window;
    Object.assign(photo.style, { left: `${W.x * ho}px`, top: `${W.y * ho}px`, width: `${W.w * ho}px`, height: `${W.h * ho}px` });
    caption.style.left = `${geo.cx}px`;
    caption.style.top = `${geo.cy + ho / 2 + geo.gap}px`;
  }

  function render() {
    const { cx, cy, ho, hc } = geo;
    const e = ease(p);
    const th = Math.PI * e;
    const k = (hc + (ho - hc) * e) / ho;          // scale of the whole assembly
    const x = extent(th);
    // Put the middle of what is visible on the middle of the screen.
    const tx = cx - k * ho * (x.x0 + x.x1) / 2, ty = cy - (k * ho) / 2;
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
    const deg = (th * 180) / Math.PI;
    const show = (el, on) => { el.style.display = on ? 'block' : 'none'; };
    if (p <= 0 || p >= 1) {
      // At rest there is no 3D at all, and nothing hidden is left in the
      // render tree. Closed: the cover lies flat. Open: a plain left leaf
      // stands where the turned cover would be, pixel for pixel.
      const open = p >= 1;
      stage.classList.remove('turning');
      cover.style.transform = 'none';
      cover.classList.remove('turned');
      front.style.filter = ''; coverInner.style.filter = '';
      show(cover, !open); show(leafLeft, open); show(leafRight, open); show(edgeEl, false);
    } else {
      stage.classList.add('turning');
      show(cover, true); show(leafLeft, false); show(leafRight, true);
      cover.style.transform = `perspective(${PERSPECTIVE * ho}px) rotateY(${-deg}deg)`;
      const turned = deg > 90;
      cover.classList.toggle('turned', turned);
      // Light from the upper left: the face takes a little warm shade as it
      // turns away from it, and stays the same gold drawing.
      const sh = Math.sin(th) * (turned ? SHADE.inner : SHADE.front);
      (turned ? front : coverInner).style.filter = '';
      (turned ? coverInner : front).style.filter = sh < 0.002 ? '' :
        `sepia(${(sh * 1.4).toFixed(3)}) saturate(${(1 + sh).toFixed(3)}) brightness(${(1 - sh).toFixed(3)})`;
      // While the face is thinner than a few pixels, a gold edge stands at
      // the hinge, so the cover never vanishes. Outside that window it is
      // not in the render tree at all.
      const faceW = Math.abs(project(turned ? L.left.w : L.front.w - L.front.axis, th).x) * ho * k;
      const ew = EDGE_PX;
      const edgeOpacity = clamp(1 - (faceW - ew) / (2.5 * ew), 0, 1);
      show(edgeEl, edgeOpacity > 0.01);
      // A slim lens, its right side against the back leaf's hinge.
      Object.assign(edgeEl.style, {
        opacity: edgeOpacity.toFixed(3),
        width: `${ew / k}px`, left: `${(EDGE_TUCK - ew / 2) / k}px`,
        height: `${ho * 0.94}px`, top: `${ho * 0.03}px`,
      });
    }
    caption.style.opacity = clamp((e - 0.55) / 0.45, 0, 1).toFixed(3);
    // The button covers what is visible, for the pointer and the focus ring.
    Object.assign(button.style, {
      left: `${tx + k * ho * x.x0}px`, top: `${ty}px`,
      width: `${k * ho * (x.x1 - x.x0)}px`, height: `${k * ho}px`,
    });
  }

  function settle() {
    const open = p >= 1;
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close the locket' : 'Open the locket');
    stage.setAttribute('aria-hidden', String(!open));
    caption.setAttribute('aria-hidden', String(!open));
    catImg.alt = open ? 'A colored-pencil drawing of a smiling tabby cat with big blue eyes' : '';
    photoImg.alt = open ? 'The photograph in the locket' : '';
    status.textContent = open
      ? 'The locket is open. The wonderful cat is on the left and a photograph on the right.'
      : 'The locket is closed.';
  }

  function tick(now) {
    const dt = Math.min(64, now - last); last = now;
    const dir = target > p ? 1 : -1;
    p = clamp(p + (dir * dt) / DURATION, 0, 1);
    if ((dir > 0 && p >= target) || (dir < 0 && p <= target)) p = target;
    render();
    if (p !== target) raf = requestAnimationFrame(tick);
    else { raf = 0; clearTimeout(guard); guard = 0; settle(); }
  }

  // Finish a turn now: from the rAF clock's end, a fallback timer, or when the
  // page is hidden or shown again, so the rest state never depends on one event.
  let guard = 0;
  function finish() {
    clearTimeout(guard); guard = 0;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    p = target; render(); settle();
  }

  function toggle() {
    target = target ? 0 : 1;            // a tap mid-turn reverses from where it is
    clearTimeout(guard);
    if (!reduced.matches) guard = setTimeout(() => { if (p !== target) finish(); }, DURATION + 400);
    if (reduced.matches) {
      cancelAnimationFrame(raf); raf = 0;
      stage.classList.add('fade');
      caption.style.transition = 'opacity 160ms ease';
      caption.style.opacity = '0';
      setTimeout(() => {
        p = target; render(); settle();
        stage.classList.remove('fade');
        setTimeout(() => { caption.style.transition = ''; }, 200);
      }, 170);
      return;
    }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  function relayout() {
    geo = measure();
    sizeStage();
    render();
  }

  button.addEventListener('click', toggle);
  document.addEventListener('visibilitychange', () => { if (p !== target || raf) finish(); else render(); });
  window.addEventListener('pageshow', () => { if (geo) { if (p !== target || raf) finish(); relayout(); } });
  window.addEventListener('resize', relayout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);

  const imgs = [...stage.querySelectorAll('img')];
  Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()))).then(() => {
    relayout();
    settle();
    stage.classList.add('ready');
  });
  relayout();

  // The private photograph is staged next to the review Site; without it the
  // neutral placeholder stays.
  const portrait = new Image();
  portrait.onload = () => { photoImg.src = PORTRAIT; };
  portrait.src = PORTRAIT;

  // A hook for the test harness: set the turn progress directly.
  window.__locket = { set(v) { p = clamp(v, 0, 1); render(); }, get: () => ({ p, target, geo, layout: L }), moon: () => moonBox(document.documentElement.clientWidth, window.innerHeight) };
})();
