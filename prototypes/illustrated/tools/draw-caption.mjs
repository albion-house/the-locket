#!/usr/bin/env node
// Writes assets/caption.svg: "the wonderful cat" hand-lettered as pencil
// strokes. Each glyph is a hand-authored single-line path in a friendly
// rounded lowercase hand. A fixed seed sets each letter on a slightly uneven
// baseline, tilt and spacing, so the line reads as handwriting, not type.
// The strokes are drawn in three passes (a plum-brown understroke, a warm
// cream-yellow body, a pale highlight), each through a waxy grain filter.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'caption.svg');

// Glyphs: origin at the left of the baseline, y up is negative.
// x-height 26, ascender 44. w = advance width.
const BOWL = 'M19 -20 C16 -26 8 -27 4 -21 C0 -15 1 -5 6 -1 C11 2 17 -2 19 -8';
const G = {
  t: { w: 17, d: ['M6 -39 C6 -26 5 -12 6 -4 C7 1 12 1 16 -2', 'M0 -25 C5 -26.5 10 -26.5 15 -25.5'] },
  h: { w: 22, d: ['M3 -44 C3 -30 3 -14 3 0', 'M3 -14 C5 -23 10 -27 14.5 -25.5 C18.5 -24 19 -18 19 -10 C19 -5 19 -2 19 0'] },
  e: { w: 21, d: ['M2 -12 C8 -11.5 15 -13 17.5 -17 C19 -22.5 14.5 -27 9 -26 C3 -25 0 -18 1 -11 C2 -3 8 1 13 0 C16 -0.5 18 -2 20 -4'] },
  w: { w: 29, d: ['M1 -25 C2 -16 4 -6 7 0 C9 -7 11 -14 13.5 -19 C15.5 -13 17.5 -6 20 0 C23 -8 25 -17 27 -26'] },
  o: { w: 23, d: ['M11.5 -26 C5 -26 1 -19.5 1 -12.5 C1 -4.5 6 0.5 11.5 0 C17.5 -0.5 21.5 -6 21.5 -13 C21.5 -20 17.5 -26 11 -26.3'] },
  n: { w: 22, d: ['M3 -25 C3 -16 3 -8 3 0', 'M3 -15 C5 -23 10 -27 14.5 -25.5 C18.5 -24 19 -17 19 -10 C19 -5 19 -2 19 0'] },
  d: { w: 23, d: [BOWL, 'M19.5 -44 C19.5 -30 19 -13 20 0'] },
  r: { w: 16, d: ['M3 -25 C3 -16 3 -8 3 0', 'M3 -14 C5 -22 9 -26 15 -25'] },
  f: { w: 15, d: ['M15 -40 C12 -45 6 -44.5 6 -36 C6 -24 6 -11 6 0', 'M0 -25 C5 -26 10 -26 14 -25'] },
  u: { w: 22, d: ['M2.5 -25 C2.5 -17 2.5 -9 4 -4.5 C7 2 15 1 18.5 -6', 'M18.5 -25.5 C18.5 -16 18.5 -7 19.5 0'] },
  l: { w: 13, d: ['M5 -44 C5 -30 4 -13 5.5 -4 C6.5 1 10 1 12 -1'] },
  c: { w: 20, d: ['M19 -20.5 C16 -26 8 -27 4 -21 C0 -15 1 -5 6 -1 C10 2 16 0 19 -4'] },
  a: { w: 23, d: [BOWL, 'M19.5 -25.5 C19.5 -16 19 -8 20.5 0'] },
};

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const jit = (a) => (rnd() * 2 - 1) * a;

const TEXT = 'the wonderful cat';
const GAP = 3.2, SPACE = 13;
let x = 8;
const glyphs = [];
for (const ch of TEXT) {
  if (ch === ' ') { x += SPACE + jit(1.5); continue; }
  const g = G[ch];
  const dy = jit(1.6), rot = jit(2.2), sx = 1 + jit(0.05);
  glyphs.push(`<g transform="translate(${x.toFixed(1)} ${(52 + dy).toFixed(1)}) rotate(${rot.toFixed(1)} ${(g.w / 2).toFixed(1)} -12) scale(${sx.toFixed(3)} 1)">` +
    g.d.map((d) => `<path d="${d}"/>`).join('') + '</g>');
  x += g.w * sx + GAP + jit(1);
}
const W = Math.ceil(x + 6), H = 62;
const letters = glyphs.join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="the wonderful cat">
<title>the wonderful cat</title>
<!-- Written by tools/draw-caption.mjs: hand-authored pencil lettering. -->
<defs>
  <filter id="wax" x="-10%" y="-20%" width="120%" height="140%">
    <feTurbulence type="fractalNoise" baseFrequency="1.9" numOctaves="2" seed="4" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.3 1.3" result="tooth"/>
    <feComposite in="SourceGraphic" in2="tooth" operator="in" result="g"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="9" result="w"/>
    <feDisplacementMap in="g" in2="w" scale="1.6" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="wax2" x="-10%" y="-20%" width="120%" height="140%">
    <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="13" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.1 1.2" result="tooth"/>
    <feComposite in="SourceGraphic" in2="tooth" operator="in" result="g"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="21" result="w"/>
    <feDisplacementMap in="g" in2="w" scale="2" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <g id="letters">${letters}</g>
</defs>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
  <use href="#letters" stroke="#5c2a3c" stroke-width="6.2" opacity="0.85" transform="translate(0.7 0.9)" filter="url(#wax2)"/>
  <use href="#letters" stroke="#b9671c" stroke-width="4.6" opacity="0.9" filter="url(#wax)"/>
  <use href="#letters" stroke="#ffde78" stroke-width="3.6" filter="url(#wax2)"/>
  <use href="#letters" stroke="#fff4c8" stroke-width="1.4" opacity="0.8" transform="translate(-0.4 -0.5)" filter="url(#wax)"/>
</g>
</svg>
`;
writeFileSync(out, svg);
console.log(`wrote ${out} (${W}x${H})`);
