# Provenance

All art here is generated or hand-authored for this project. None of it was downloaded. No private image went into any prompt.

| Asset | Made by | Tool |
|---|---|---|
| `assets/source/sky.png` | Prompt 1 below | ChatGPT image generation, run by the project owner |
| `assets/source/locket-closed.png` | Prompt 2 below | ChatGPT image generation, same conversation |
| `assets/source/locket-open.png` | Prompt 3 below | ChatGPT image generation, same conversation |
| `assets/*.webp`, `assets/window-mask.png`, `assets/icon-*.png`, `assets/apple-touch-icon.png`, `assets/layout.js` | derived from the three sources | `tools/prepare-assets.sh` (ImageMagick 7) |
| `assets/caption.svg` | hand-authored lettering, each glyph a hand-written stroke path | `tools/draw-caption.mjs` (Node, writes SVG) |
| `assets/portrait-placeholder.svg` | hand-authored stand-in, a neutral cream card with a faint pencil heart | written by hand |
| stand-ins drawn by `tools/draw-standins.mjs` (not committed, regenerated on demand) | hand-authored stand-in | Node script writing SVG, rendered with `rsvg-convert` |

The prompts were also asked for this style: dense fine colored pencil on visible paper grain; warm gold layered from ochre, orange and a touch of red; deep cobalt and ultramarine blues; plum-brown hand-drawn contour lines instead of black; saturated, whimsical, expressive anime proportions; not watercolor, not vector-flat, not glossy 3D.

## Prompt 1: `sky.png` (1024x1536, portrait)

> A full-bleed colored pencil drawing of a calm night sky, portrait orientation, 1024x1536. Deep dark ultramarine blue covering the whole page edge to edge, built from dense layered directional pencil hatching with visible waxy pigment and fine paper tooth, slightly lighter ultramarine toward the middle and darker indigo at the corners. A small warm yellow crescent moon in the upper right, drawn with crisp cute anime-style simplicity and a faint soft yellow pencil glow. About thirty small yellow and pale cream stars of varied sizes, a few as tiny four-point sparkles and most as dots, scattered mainly around the upper third and the edges. Keep the central area and the lower third nearly empty of stars, because another drawing and a line of text will sit there. No clouds, no landscape, no horizon, no characters, no text, no border, no signature. Vivid, detailed, hand-drawn, entirely colored pencil.

## Prompt 2: `locket-closed.png` (delivered at 1254x1254)

> A single closed golden heart-shaped locket, seen perfectly front-on and flat, centered, filling about 80 percent of a square 1024x1024 image, on a fully transparent background. Hand-drawn in vivid detailed colored pencil with a cute anime-inspired feel: rich warm yellow gold built from layered ochre, amber, lemon and a little burnt sienna, visible waxy pigment and directional hatching strokes that curve with the metal, bright cream highlights at the upper left and soft deeper amber hatching at the lower right. The heart is a classic symmetric shape, as wide as it is tall, with a smooth rounded raised rim. In the center of the face, an original winged horse is engraved into the gold as a recessed intaglio: a leaping horse in clean side profile facing left, one large feathered wing swept up and back, simple bold streamlined shapes in the spirit of a midcentury emblem, shown only as engraved lines and shallow recessed shading in darker gold, not a separate color, not a logo, no surrounding circle or shield. A tiny hinge barrel is just visible at the middle of the left edge and a tiny clasp nub at the middle of the right edge. No chain, no bail ring, no gemstones, no text, no cast shadow, no background objects. Clean crisp outer edge.

## Prompt 3: `locket-open.png` (1536x1024, landscape)

> The same golden heart locket from the previous image, now fully open and lying completely flat, seen perfectly front-on, in a landscape 1536x1024 image on a fully transparent background. Same colored pencil style, same gold colors, same upper-left light, same rim thickness. Two identical heart-shaped leaves sit side by side at the same height and the same size, both upright with their points down, touching only at a small hinge barrel at the exact horizontal center of the image. Each heart is about 660 pixels wide and the pair is centered with even margins. Each leaf has a raised gold rim and, inside it, a recessed heart-shaped picture window. The left window holds a colored pencil portrait of an adorable small cat, cute anime-inspired, sitting and facing the viewer with large bright eyes, a small pink nose, soft fur drawn with fine directional pencil strokes, on a soft pale warm background; the whole cat, including both ears, fits inside the window with a little room around it. The right window is empty: a plain flat pale cream paper surface with only the faintest pencil tooth, no picture, no person, no silhouette, no text, evenly lit, because a photograph will be placed there later. No chain, no bail ring, no gemstones, no text anywhere, no cast shadow, no background objects. Clean crisp outer edges.
