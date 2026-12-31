#!/usr/bin/env node
// Draws the hand-authored stand-in art as SVG, in the colored-pencil style the
// asset contract asks for, at the contract's pixel sizes and alignment:
//   sky.svg            1024x1536, opaque
//   locket-closed.svg  1024x1024, transparent
//   locket-open.svg    1536x1024, transparent, hinge at x = 768
// Render each to PNG with rsvg-convert into assets/source/standin/, then run
// tools/prepare-assets.sh assets/source/standin to use them instead of the art.
// Every stroke is generated here from a fixed seed, so the output is stable.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'assets', 'source', 'standin', 'standin-svg');
mkdirSync(outDir, { recursive: true });

// ---------- helpers ----------
let seed = 1;
function rng() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (a, b) => a + (b - a) * rng();
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const f = (n) => n.toFixed(1);

let uid = 0;
const id = (p) => `${p}${++uid}`;

// Classic symmetric heart in a unit box: as wide as tall, widest at v = 0.3.
function heartPath(x0, y0, s) {
  const P = (u, v) => `${f(x0 + u * s)} ${f(y0 + v * s)}`;
  return `M ${P(.5, .25)} C ${P(.5, .11)} ${P(.39, .02)} ${P(.25, .02)} ` +
    `C ${P(.1, .02)} ${P(0, .14)} ${P(0, .3)} C ${P(0, .54)} ${P(.29, .71)} ${P(.5, .98)} ` +
    `C ${P(.71, .71)} ${P(1, .54)} ${P(1, .3)} C ${P(1, .14)} ${P(.9, .02)} ${P(.75, .02)} ` +
    `C ${P(.61, .02)} ${P(.5, .11)} ${P(.5, .25)} Z`;
}
// A concentric inset of the heart, nudged down so the rim reads even.
function insetHeart(x0, y0, s, i) {
  return heartPath(x0 + i * s, y0 + i * s + 0.12 * i * s, s * (1 - 2 * i));
}

// Pencil hatching: short, slightly bowed strokes laid in parallel rows.
function hatch({ x, y, w, h, angle, gap, len = [30, 90], width = [1.2, 2.4],
  colors, opacity = [0.25, 0.6], density = 1, weight = () => 1, bow = 1.6 }) {
  const cx = x + w / 2, cy = y + h / 2, D = Math.hypot(w, h) / 2 + 10;
  const a = angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const toXY = (s, t) => [cx + s * ca - t * sa, cy + s * sa + t * ca];
  let out = '';
  for (let t = -D; t < D; t += gap * rr(0.7, 1.3)) {
    let s = -D + rr(0, 20);
    while (s < D) {
      const L = rr(len[0], len[1]);
      const tt = t + rr(-gap * 0.3, gap * 0.3);
      const [x1, y1] = toXY(s, tt);
      const [x2, y2] = toXY(s + L, tt + rr(-1.5, 1.5));
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      if (mx > x - 20 && mx < x + w + 20 && my > y - 20 && my < y + h + 20 &&
        rng() < density * weight(mx, my)) {
        const b = rr(-bow, bow);
        out += `<path d="M${f(x1)} ${f(y1)}Q${f(mx - b * sa)} ${f(my + b * ca)} ${f(x2)} ${f(y2)}" ` +
          `stroke="${pick(colors)}" stroke-width="${f(rr(width[0], width[1]))}" opacity="${rr(opacity[0], opacity[1]).toFixed(2)}"/>`;
      }
      s += L + rr(2, 14);
    }
  }
  return `<g fill="none" stroke-linecap="round">${out}</g>`;
}

// Shared filters: waxy broken pencil strokes and paper tooth.
function defs(extra = '') {
  return `<defs>
  <filter id="pencil" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.2 1.75" result="grain"/>
    <feComposite in="SourceGraphic" in2="grain" operator="in" result="g"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="3" result="w"/>
    <feDisplacementMap in="g" in2="w" scale="2.5" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="paper" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="3" seed="11"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.35 0 0 0 0 0.25 0 0 0 0 0.12 0 0 0 -0.9 0.62"/>
  </filter>
  ${extra}
</defs>`;
}

// ---------- gold heart ----------
const GOLD_MID = ['#f2b52a', '#e8a21c', '#f7c843', '#eaa827', '#d99316'];
const GOLD_DARK = ['#b8641a', '#a34a14', '#c2541d', '#8f3a18', '#b0402a'];
const GOLD_LIGHT = ['#fff3b0', '#ffe98a', '#fff8d6', '#ffe170'];

function goldHeart(x0, y0, s, { face }) {
  const clip = id('h'), clipIn = id('hi');
  const outer = heartPath(x0, y0, s), inner = insetHeart(x0, y0, s, 0.075);
  const grad = id('g');
  const dark = (mx, my) => Math.min(1, Math.max(0, ((mx - x0) / s + (my - y0) / s) / 2));
  let g = `<defs>
    <clipPath id="${clip}"><path d="${outer}"/></clipPath>
    <clipPath id="${clipIn}"><path d="${inner}"/></clipPath>
    <linearGradient id="${grad}" x1="0.1" y1="0.05" x2="0.9" y2="0.95">
      <stop offset="0" stop-color="#ffe680"/><stop offset="0.45" stop-color="#f5bd36"/>
      <stop offset="1" stop-color="#c47a19"/></linearGradient></defs>`;
  g += `<path d="${outer}" fill="url(#${grad})"/>`;
  // Rim: two layers of hatching that follow the light, then highlights.
  g += `<g clip-path="url(#${clip})" filter="url(#pencil)">`;
  g += hatch({ x: x0, y: y0, w: s, h: s, angle: 38, gap: 5, colors: GOLD_MID, opacity: [0.3, 0.7], len: [25, 70] });
  g += hatch({ x: x0, y: y0, w: s, h: s, angle: -48, gap: 6, colors: GOLD_DARK, opacity: [0.25, 0.65], len: [20, 60], weight: (mx, my) => Math.pow(dark(mx, my), 1.6) * 1.5 });
  g += hatch({ x: x0, y: y0, w: s, h: s, angle: 30, gap: 7, colors: GOLD_LIGHT, opacity: [0.35, 0.85], len: [20, 55], width: [1.4, 3], weight: (mx, my) => Math.pow(1 - dark(mx, my), 2.4) * 1.6 });
  g += `</g>`;
  // Rim highlight band near the upper-left edge.
  g += `<path d="${insetHeart(x0, y0, s, 0.022)}" fill="none" stroke="#fffbe0" stroke-width="${f(s * 0.018)}" opacity="0.55" filter="url(#pencil)" stroke-dasharray="${f(s * 1.05)} ${f(s * 2)}" stroke-dashoffset="${f(s * 0.55)}" stroke-linecap="round"/>`;
  // Face, a step below the rim.
  g += `<g clip-path="url(#${clipIn})">`;
  g += `<path d="${inner}" fill="#eaa628" opacity="0.55"/>`;
  g += `<g filter="url(#pencil)">`;
  g += hatch({ x: x0, y: y0, w: s, h: s, angle: 22, gap: 4.5, colors: GOLD_MID, opacity: [0.3, 0.7], len: [30, 90] });
  g += hatch({ x: x0, y: y0, w: s, h: s, angle: -60, gap: 6, colors: GOLD_DARK, opacity: [0.2, 0.55], len: [25, 70], weight: (mx, my) => Math.pow(dark(mx, my), 1.8) * 1.4 });
  g += hatch({ x: x0, y: y0, w: s, h: s, angle: 18, gap: 8, colors: GOLD_LIGHT, opacity: [0.3, 0.8], len: [25, 70], width: [1.5, 3.2], weight: (mx, my) => Math.pow(1 - dark(mx, my), 2.6) * 1.5 });
  g += `</g>`;
  // The rim casts a soft shadow onto the face on its upper-left inside.
  g += `<path d="${inner}" fill="none" stroke="#9a5a14" stroke-width="${f(s * 0.03)}" opacity="0.35" transform="translate(${f(s * 0.008)} ${f(s * 0.01)})" filter="url(#pencil)"/>`;
  g += face || '';
  g += `</g>`;
  // Step edges: a bright lower-right lip and a dark pencil line.
  g += `<path d="${inner}" fill="none" stroke="#fff4c2" stroke-width="${f(s * 0.007)}" opacity="0.8" transform="translate(${f(s * 0.004)} ${f(s * 0.004)})"/>`;
  g += `<path d="${inner}" fill="none" stroke="#8c4f10" stroke-width="${f(s * 0.0045)}" opacity="0.85" filter="url(#pencil)"/>`;
  // Paper tooth over the whole metal.
  g += `<rect x="${x0}" y="${y0}" width="${s}" height="${s}" filter="url(#paper)" clip-path="url(#${clip})" opacity="0.5"/>`;
  // Outer contour, drawn twice like a pencil line.
  g += `<path d="${outer}" fill="none" stroke="#5c2a3c" stroke-width="${f(s * 0.006)}" opacity="0.9" filter="url(#pencil)"/>`;
  g += `<path d="${outer}" fill="none" stroke="#6a3044" stroke-width="${f(s * 0.0035)}" opacity="0.6" transform="translate(0.8 -0.6)"/>`;
  return g;
}

// ---------- engraved winged horse (original design, unit box 100) ----------
const HORSE_BODY = `M31 53 C28 47 26 42 24 39 C21 38 17 38 13.5 37.5 C10.5 37 9.5 34.5 11 32 C13 28.5 16 25 19.5 22 L22.5 15.5 L25.5 20.5 C29 21 33 24 36.5 29 C39.5 33.5 42 37 46 39 C53 41.5 61 41 68 40.5 C72 40.2 75 41.5 76.5 44 C82 40 89 38.5 96 41 C91 42 86 44.5 83 48.5 C81 51 79.5 53 79 56 C80.5 59.5 84 62.5 89 64.5 C92 65.6 95 66.5 98 68.5 L96.5 71.5 C91 70.5 85.5 69.5 80.5 67.5 C76 65.5 73 62.5 70 59.5 C66 61.5 60 62.5 53.5 62 C50 62 47 61.5 44.5 61 C44 64.5 42.5 67.5 39.5 69.5 C36 71.5 31.5 71.8 27.5 70.5 L28 67.5 C31 67.8 34 67 36 65 C37.2 63.8 37.4 61.8 36.8 60 C34 59 32 56.5 31 53 Z`;
const HORSE_FORELEG2 = `M41 60 C39 63 35.5 64.5 31 64 C28.5 63.6 26.5 62.5 25 61 L26.8 58.8 C29 60 32 60.6 35 59.8 C37 59.2 38.6 58 39.8 56.5 Z`;
const HORSE_WING = `M45 40 C42 30 44 19 52 11 C60 4 72 1.5 86 2 C82 4.5 79 6.5 77 9 C82 9 85.5 10 88 11.5 C83 12.5 79.5 14 77 16.5 C80.5 17.5 83 19 84.5 21 C79.5 21.2 75.5 22.2 72.5 24.5 C75 26.5 76.2 28.5 76.5 31 C71.5 30 67 30.5 63 33 C60 35.5 58 38 57 41 C53 41.5 48.5 41.2 45 40 Z`;
const HORSE_LINES = [
  // feather divisions
  'M50 36 C55 24 64 14 82 6', 'M53 38 C58 28 67 20 84 15', 'M56 40 C61 32 68 27 80 25.5',
  'M48 32 C49 22 55 13 66 7',
  // mane and eye
  'M25.5 21 C27 25 28.5 28 31 31', 'M28 22.5 C30 26 32 29 34.5 32',
  // tail strands
  'M79 50 C83 46 88 43.5 93 42.5', 'M80.5 53 C84 49.5 88 47 91 46',
  // shoulder and haunch
  'M38 47 C41 51 41 56 38.5 59.5', 'M68 45 C72 48 73.5 53 71.5 58',
];

function engraving(cx, cy, size) {
  const k = size / 100;
  const tr = `translate(${f(cx - 50 * k)} ${f(cy - 38 * k)}) scale(${k.toFixed(4)})`;
  const clip = id('e');
  const shapes = [HORSE_BODY, HORSE_FORELEG2, HORSE_WING];
  let g = `<defs><clipPath id="${clip}">${shapes.map((d) => `<path d="${d}"/>`).join('')}</clipPath></defs>`;
  g += `<g transform="${tr}">`;
  // Recess: darker gold, hatched, lit on its lower-right wall.
  g += `<g clip-path="url(#${clip})">`;
  g += `<rect x="0" y="0" width="100" height="80" fill="#b06e16" opacity="0.55"/>`;
  g += `<g filter="url(#pencil)">${hatch({ x: 0, y: 0, w: 100, h: 80, angle: -40, gap: 0.9, len: [3, 9], width: [0.25, 0.45], colors: ['#8a4c10', '#9e5a14', '#7a400c'], opacity: [0.3, 0.7], bow: 0.3 })}</g>`;
  g += `</g>`;
  for (const d of shapes) {
    g += `<path d="${d}" fill="none" stroke="#fff0b0" stroke-width="0.75" opacity="0.85" transform="translate(0.45 0.5)" stroke-linejoin="round"/>`;
    g += `<path d="${d}" fill="none" stroke="#5a2638" stroke-width="0.7" opacity="0.95" stroke-linejoin="round"/>`;
  }
  for (const d of HORSE_LINES) {
    g += `<path d="${d}" fill="none" stroke="#ffe9a0" stroke-width="0.45" opacity="0.7" transform="translate(0.35 0.4)" stroke-linecap="round"/>`;
    g += `<path d="${d}" fill="none" stroke="#5a2638" stroke-width="0.55" opacity="0.9" stroke-linecap="round"/>`;
  }
  g += `<circle cx="18.2" cy="27.5" r="0.9" fill="#5a2638"/>`;
  g += `</g>`;
  return g;
}

// ---------- the cat (original design, unit box 100) ----------
function cat() {
  const C = { fur: ['#f4a64a', '#ee9536', '#f7b860', '#e8872c'], furDark: ['#cf6a1f', '#c25e18', '#b9551a'], cream: ['#fff3df', '#fde6c4', '#fbe1bb'] };
  const head = 'M50 26 C64 26 73 32 74.5 42 C76 52 69 60.5 50 60.5 C31 60.5 24 52 25.5 42 C27 32 36 26 50 26 Z';
  const earL = 'M29.5 35 L30 17.5 C31 16 32.5 16 34 17 L44 27.5 Z';
  const earR = 'M70.5 35 L70 17.5 C69 16 67.5 16 66 17 L56 27.5 Z';
  const body = 'M36 56 C31 63 30 72 33 79 C35.5 84 42 86 50 86 C58 86 64.5 84 67 79 C70 72 69 63 64 56 Z';
  const tail = 'M65 80 C73 81 79 77 80 71 C80.7 67 79 63.5 76.5 62 C75.5 64 76.5 66.5 76.5 69 C76.5 73.5 72.5 76.5 66 76.5 Z';
  const muzzle = 'M50 45 C56 45 60.5 48 60.5 52 C60.5 56.5 56 58.5 50 58.5 C44 58.5 39.5 56.5 39.5 52 C39.5 48 44 45 50 45 Z';
  const chest = 'M43 62 C45 66 48 68 50 68 C52 68 55 66 57 62 C58 69 56 76 50 78 C44 76 42 69 43 62 Z';
  const shapes = { head, earL, earR, body, tail };
  let g = '';
  const clips = {};
  for (const [k, d] of Object.entries({ ...shapes, muzzle, chest })) {
    clips[k] = id('c' + k);
    g += `<defs><clipPath id="${clips[k]}"><path d="${d}"/></clipPath></defs>`;
  }
  const furFill = (k, angle) => {
    let s = `<path d="${shapes[k]}" fill="#f6ad55"/>`;
    s += `<g clip-path="url(#${clips[k]})" filter="url(#pencil)">`;
    s += hatch({ x: 0, y: 0, w: 100, h: 100, angle, gap: 0.8, len: [2, 6], width: [0.25, 0.5], colors: C.fur, opacity: [0.45, 0.9], bow: 0.4 });
    s += hatch({ x: 0, y: 0, w: 100, h: 100, angle: angle + 70, gap: 1.2, len: [2, 5], width: [0.25, 0.45], colors: C.furDark, opacity: [0.25, 0.6], bow: 0.3, weight: (mx, my) => Math.min(1, Math.max(0, (mx + my - 85) / 70)) });
    s += hatch({ x: 0, y: 0, w: 100, h: 100, angle: angle - 10, gap: 1.6, len: [2, 5], width: [0.3, 0.6], colors: ['#ffe2b0', '#fff0d0'], opacity: [0.3, 0.75], bow: 0.3, weight: (mx, my) => Math.min(1, Math.max(0, (110 - mx - my) / 60)) });
    s += `</g>`;
    return s;
  };
  g += furFill('tail', 60);
  g += furFill('body', 80);
  // Body stripes.
  g += `<g fill="none" stroke="#c45d17" stroke-linecap="round" filter="url(#pencil)" opacity="0.8">
    <path d="M35 66 C37 67 38.5 68 39.5 70" stroke-width="1.4"/><path d="M33.5 72 C35.5 72.8 37 74 38 75.5" stroke-width="1.3"/>
    <path d="M65 66 C63 67 61.5 68 60.5 70" stroke-width="1.4"/><path d="M66.5 72 C64.5 72.8 63 74 62 75.5" stroke-width="1.3"/>
    <path d="M76.5 65 C78 66 78.8 67 79 68.5" stroke-width="1.2"/></g>`;
  // Cream chest and paws.
  g += `<g clip-path="url(#${clips.chest})"><path d="${chest}" fill="#fff1dc"/><g filter="url(#pencil)">${hatch({ x: 0, y: 0, w: 100, h: 100, angle: 85, gap: 0.9, len: [2, 5], width: [0.25, 0.45], colors: C.cream, opacity: [0.5, 0.9], bow: 0.3 })}</g></g>`;
  for (const px of [43.5, 56.5]) {
    g += `<ellipse cx="${px}" cy="83.5" rx="5" ry="3.4" fill="#fff4e4" stroke="#b9551a" stroke-width="0.6"/>`;
    g += `<path d="M${px - 1.3} 82.2 L${px - 1.3} 84.6 M${px + 1.3} 82.2 L${px + 1.3} 84.6" stroke="#d49a6a" stroke-width="0.45" stroke-linecap="round"/>`;
  }
  // Ears with pink insides.
  for (const k of ['earL', 'earR']) {
    g += furFill(k, k === 'earL' ? 70 : 110);
  }
  g += `<path d="M32.5 31.5 L33 21.5 L40.5 28.5 Z" fill="#ffb3b8" opacity="0.9" filter="url(#pencil)"/>`;
  g += `<path d="M67.5 31.5 L67 21.5 L59.5 28.5 Z" fill="#ffb3b8" opacity="0.9" filter="url(#pencil)"/>`;
  g += furFill('head', 15);
  // Forehead stripes.
  g += `<g fill="none" stroke="#c45d17" stroke-linecap="round" filter="url(#pencil)" opacity="0.85">
    <path d="M50 28 L50 34.5" stroke-width="1.6"/><path d="M45.5 28.6 C46 31 46.5 32.5 47 33.5" stroke-width="1.3"/>
    <path d="M54.5 28.6 C54 31 53.5 32.5 53 33.5" stroke-width="1.3"/>
    <path d="M26.5 44 C28.5 44.5 30 45.2 31.5 46.5" stroke-width="1.2"/><path d="M73.5 44 C71.5 44.5 70 45.2 68.5 46.5" stroke-width="1.2"/></g>`;
  // Muzzle.
  g += `<g clip-path="url(#${clips.muzzle})"><path d="${muzzle}" fill="#fff3e2"/><g filter="url(#pencil)">${hatch({ x: 0, y: 0, w: 100, h: 100, angle: 10, gap: 0.8, len: [2, 4], width: [0.2, 0.4], colors: C.cream, opacity: [0.5, 0.9], bow: 0.2 })}</g></g>`;
  // Blush.
  g += `<ellipse cx="34" cy="51" rx="4.6" ry="2.6" fill="#ff8f9a" opacity="0.5" filter="url(#pencil)"/>`;
  g += `<ellipse cx="66" cy="51" rx="4.6" ry="2.6" fill="#ff8f9a" opacity="0.5" filter="url(#pencil)"/>`;
  // Eyes: big, glossy, anime-cute.
  for (const ex of [39.5, 60.5]) {
    g += `<ellipse cx="${ex}" cy="43.5" rx="5" ry="5.9" fill="#3a2414"/>`;
    g += `<ellipse cx="${ex}" cy="45.2" rx="3.9" ry="3.4" fill="#6a8f2a" opacity="0.85"/>`;
    g += `<ellipse cx="${ex}" cy="44" rx="2.3" ry="3.4" fill="#1d120a"/>`;
    g += `<circle cx="${ex - 1.8}" cy="41.2" r="1.9" fill="#ffffff"/>`;
    g += `<circle cx="${ex + 1.9}" cy="46.6" r="0.9" fill="#ffffff" opacity="0.9"/>`;
    g += `<ellipse cx="${ex}" cy="43.5" rx="5" ry="5.9" fill="none" stroke="#3a1a28" stroke-width="0.6"/>`;
  }
  // Nose and mouth.
  g += `<path d="M48.2 49.3 L51.8 49.3 L50 51.3 Z" fill="#f07c8a" stroke="#b44a55" stroke-width="0.35" stroke-linejoin="round"/>`;
  g += `<path d="M50 51.3 L50 52.6 M50 52.6 C49 54 47.4 54 46.6 53 M50 52.6 C51 54 52.6 54 53.4 53" fill="none" stroke="#5e2a3a" stroke-width="0.55" stroke-linecap="round"/>`;
  // Whiskers.
  g += `<g stroke="#8a5a3a" stroke-width="0.35" stroke-linecap="round" opacity="0.75" fill="none">
    <path d="M38 51.5 C33 50.5 29 50.6 24.5 51.5"/><path d="M38 53.3 C33.5 53.4 29.5 54.3 25.5 56"/>
    <path d="M62 51.5 C67 50.5 71 50.6 75.5 51.5"/><path d="M62 53.3 C66.5 53.4 70.5 54.3 74.5 56"/></g>`;
  // Pencil outlines of the silhouette.
  for (const d of Object.values(shapes)) {
    g += `<path d="${d}" fill="none" stroke="#6e2f40" stroke-width="0.7" stroke-linejoin="round" opacity="0.9" filter="url(#pencil)"/>`;
  }
  return g;
}

// ---------- the three files ----------
function svg(w, h, body, extraDefs = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs(extraDefs)}${body}</svg>\n`;
}

function sky() {
  seed = 101;
  const W = 1024, H = 1536;
  let b = `<defs><radialGradient id="sk" cx="0.45" cy="0.52" r="0.75">
    <stop offset="0" stop-color="#2a3db0"/><stop offset="0.55" stop-color="#1c2b8c"/><stop offset="1" stop-color="#0c1352"/></radialGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffe066" stop-opacity="0.35"/><stop offset="1" stop-color="#ffe066" stop-opacity="0"/></radialGradient>
    <mask id="moonmask"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="828" cy="236" r="84" fill="#000"/></mask></defs>`;
  b += `<rect width="${W}" height="${H}" fill="url(#sk)"/>`;
  const edge = (mx, my) => Math.min(1, Math.hypot((mx - W * 0.45) / W, (my - H * 0.52) / H) * 1.7);
  b += `<g filter="url(#pencil)">`;
  b += hatch({ x: 0, y: 0, w: W, h: H, angle: -32, gap: 4.5, len: [40, 120], width: [1.6, 3.2], colors: ['#2437a8', '#1d2d93', '#2f43b8', '#1a2783', '#3448c2'], opacity: [0.35, 0.75] });
  b += hatch({ x: 0, y: 0, w: W, h: H, angle: 58, gap: 6, len: [40, 110], width: [1.6, 3], colors: ['#111a66', '#0d1458', '#16207a', '#1b1d6e'], opacity: [0.3, 0.7], weight: (mx, my) => Math.pow(edge(mx, my), 1.4) * 1.3 });
  b += hatch({ x: 0, y: 0, w: W, h: H, angle: -20, gap: 9, len: [30, 80], width: [1.2, 2.2], colors: ['#4a5fd6', '#3d55cf', '#5a6be0'], opacity: [0.15, 0.4], weight: (mx, my) => Math.pow(1 - edge(mx, my), 2) });
  b += `</g>`;
  b += `<rect width="${W}" height="${H}" filter="url(#paper)" opacity="0.35"/>`;
  // Moon: glow, crescent, hatching.
  b += `<circle cx="790" cy="262" r="220" fill="url(#glow)"/>`;
  b += `<defs><clipPath id="moonclip"><circle cx="790" cy="262" r="92" mask="url(#moonmask)"/></clipPath></defs>`;
  b += `<g mask="url(#moonmask)"><circle cx="790" cy="262" r="92" fill="#ffd84a"/>`;
  b += `<g filter="url(#pencil)" clip-path="url(#moonclip)">`;
  b += hatch({ x: 690, y: 160, w: 200, h: 200, angle: 40, gap: 3.5, len: [14, 40], width: [1.4, 2.6], colors: ['#ffc928', '#ffdf5e', '#f5b81a', '#ffe98a'], opacity: [0.5, 0.95] });
  b += hatch({ x: 690, y: 160, w: 200, h: 200, angle: -45, gap: 6, len: [10, 30], width: [1.2, 2.2], colors: ['#e89f12', '#f0a81c'], opacity: [0.3, 0.6], weight: (mx, my) => Math.max(0, (my - 230) / 120) });
  b += `</g><circle cx="790" cy="262" r="92" fill="none" stroke="#d9940e" stroke-width="3" opacity="0.8" filter="url(#pencil)"/></g>`;
  // Stars: dots and a few four-point sparkles, away from the middle and lower third.
  seed = 202;
  const stars = [];
  let tries = 0;
  while (stars.length < 32 && tries++ < 4000) {
    const x = rr(30, W - 30), y = rr(30, H - 30);
    const inMiddle = x > 170 && x < 854 && y > 420 && y < 1200;
    const lower = y > H * 0.67 && x > 120 && x < 904;
    const nearMoon = Math.hypot(x - 790, y - 262) < 150;
    if (inMiddle || lower || nearMoon) continue;
    if (stars.some((s) => Math.hypot(s.x - x, s.y - y) < 85)) continue;
    stars.push({ x, y });
  }
  let st = '';
  stars.forEach((p, i) => {
    const col = pick(['#ffe27a', '#fff3c4', '#ffd75e', '#fff8dc']);
    if (i % 5 === 0) {
      const r = rr(13, 20), q = r * 0.22;
      st += `<path d="M${f(p.x)} ${f(p.y - r)} Q${f(p.x + q)} ${f(p.y - q)} ${f(p.x + r)} ${f(p.y)} Q${f(p.x + q)} ${f(p.y + q)} ${f(p.x)} ${f(p.y + r)} Q${f(p.x - q)} ${f(p.y + q)} ${f(p.x - r)} ${f(p.y)} Q${f(p.x - q)} ${f(p.y - q)} ${f(p.x)} ${f(p.y - r)} Z" fill="${col}" stroke="#e0a91c" stroke-width="1.2"/>`;
    } else {
      const r = rr(3, 7.5);
      st += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(r * 2.6)}" fill="${col}" opacity="0.12"/><circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(r)}" fill="${col}"/>`;
    }
  });
  b += `<g filter="url(#pencil)">${st}</g>`;
  return svg(W, H, b);
}

function closed() {
  seed = 303;
  const s = 820, x0 = 102, y0 = 108;
  const face = engraving(x0 + s * 0.5, y0 + s * 0.47, s * 0.56);
  let b = goldHeart(x0, y0, s, { face });
  b += hinge(x0 - 6, y0 + 0.3 * s, s, 'left');
  b += hinge(x0 + s + 6, y0 + 0.3 * s, s, 'clasp');
  return svg(1024, 1024, b);
}

function hinge(x, y, s, kind) {
  const w = s * (kind === 'clasp' ? 0.022 : 0.032), h = s * (kind === 'clasp' ? 0.05 : 0.1);
  const gid = id('hg');
  return `<defs><linearGradient id="${gid}" x1="0" x2="1"><stop offset="0" stop-color="#ffe68a"/><stop offset="0.5" stop-color="#e8a522"/><stop offset="1" stop-color="#a8631a"/></linearGradient></defs>
  <rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="${f(w / 2)}" fill="url(#${gid})" stroke="#5c2a3c" stroke-width="${f(s * 0.004)}" filter="url(#pencil)"/>
  ${kind === 'clasp' ? '' : `<path d="M${f(x - w / 2)} ${f(y - h / 6)} H${f(x + w / 2)} M${f(x - w / 2)} ${f(y + h / 6)} H${f(x + w / 2)}" stroke="#6a3044" stroke-width="${f(s * 0.003)}" opacity="0.8"/>`}`;
}

function windowPlate(x0, y0, s, contents) {
  // A recessed heart window inside the leaf's face.
  const i = 0.165;
  const wx = x0 + i * s, wy = y0 + i * s + 0.12 * i * s, ws = s * (1 - 2 * i);
  const wd = heartPath(wx, wy, ws), clip = id('w');
  let g = `<defs><clipPath id="${clip}"><path d="${wd}"/></clipPath></defs>`;
  g += `<g clip-path="url(#${clip})">${contents(wx, wy, ws)}`;
  g += `<path d="${wd}" fill="none" stroke="#7a4a1a" stroke-width="${f(s * 0.03)}" opacity="0.28" transform="translate(${f(s * 0.007)} ${f(s * 0.009)})"/>`;
  g += `</g>`;
  g += `<path d="${wd}" fill="none" stroke="#fff3c0" stroke-width="${f(s * 0.008)}" opacity="0.85" transform="translate(${f(s * 0.004)} ${f(s * 0.004)})"/>`;
  g += `<path d="${wd}" fill="none" stroke="#6a3044" stroke-width="${f(s * 0.005)}" filter="url(#pencil)"/>`;
  return g;
}

function open() {
  seed = 404;
  const s = 660, y0 = 182, xl = 108, xr = 768;
  const cream = (wx, wy, ws) => {
    let c = `<rect x="${f(wx)}" y="${f(wy)}" width="${f(ws)}" height="${f(ws)}" fill="#f8efdc"/>`;
    c += `<g filter="url(#pencil)">${hatch({ x: wx, y: wy, w: ws, h: ws, angle: 30, gap: 7, len: [20, 50], width: [1, 1.8], colors: ['#efe2c6', '#f3e8d2', '#eadcbc'], opacity: [0.3, 0.6] })}</g>`;
    return c;
  };
  const catWin = (wx, wy, ws) => {
    let c = `<rect x="${f(wx)}" y="${f(wy)}" width="${f(ws)}" height="${f(ws)}" fill="#fbeedd"/>`;
    c += `<g filter="url(#pencil)">${hatch({ x: wx, y: wy, w: ws, h: ws, angle: 35, gap: 5, len: [15, 45], width: [1, 2], colors: ['#f7dfc0', '#fde9cf', '#f5d6b5', '#ffe7d6'], opacity: [0.4, 0.8] })}</g>`;
    const k = ws / 100;
    c += `<g transform="translate(${f(wx)} ${f(wy + 2 * k)}) scale(${k.toFixed(4)})">${cat()}</g>`;
    return c;
  };
  let b = goldHeart(xl, y0, s, { face: windowPlate(xl, y0, s, catWin) });
  b += goldHeart(xr, y0, s, { face: windowPlate(xr, y0, s, cream) });
  b += hinge(768, y0 + 0.3 * s, s * 1.1, 'left');
  return svg(1536, 1024, b);
}

writeFileSync(join(outDir, 'sky.svg'), sky());
writeFileSync(join(outDir, 'locket-closed.svg'), closed());
writeFileSync(join(outDir, 'locket-open.svg'), open());
console.log('wrote', outDir);
