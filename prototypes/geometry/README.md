# The Locket: engraved study

A phone-portrait, touch-to-toggle keepsake. The two-dimensional pencil artwork is attached to the faces of a small geometric model: a fixed back and a rotating 5.2-unit-thick cover. Each frame projects the two cover faces and the side wall of its curved silhouette orthographically. The projection avoids perspective stretch, cracks and back-to-front lettering. The leaves reach a flat 180° and the bounds of both halves are centered throughout. Reversing the animation never restarts it at an endpoint. A reduced-motion preference makes the toggle instantaneous.

The same blue-eyed kitten artwork is used for the left interior and the standalone icon. All visible motion belongs to the locket or its inscription; the pencil sky never twinkles. The two raster textures were generated specifically for the project. The winged horse is an original equine engraving, not a traced mark.

## Photo handling

The app reads a same-origin image at the site-root path `assets/portrait.jpg` when served in `prototypes/geometry/`. Its natural appearance is unfiltered. The open right heart provides a warm fabric mount when no image is present. Supply the authorized photograph in the isolated deployment output; do not commit it or any reference/transcript/identifying metadata to the public repository. Offline use requires the initial page and assets to have loaded; Home Screen installation is not a promise of offline caching.

## Try it

Serve the repository as a static site and open `prototypes/geometry/`. Tap the pendant or focus it and press Space/Enter to toggle. The portrait stage remains centered in landscape. A single shared reviewer setting may select this study or its sibling from the host page; this prototype does not deploy independently.

## Visual and motion proof

[Closed and flat-open phone study](qa/phone-study.webp) (390 × 844 each). The right heart in the public study is a synthetic test fixture. The actual reviewed photo is only in the separately prepared Site.

`qa/smoke.cjs` starts a loopback-only static server and runs the portrait, small-phone and landscape cases against the real entry point. It checks the complete open/close cycle, spatial bounds, centering through the full motion, fast reversal, native button/keyboard operation, reduced motion and the inscription's visibility. It requires Node and an existing Playwright installation. If it is not on your project's Node search path, set `PLAYWRIGHT_MODULE` to its installed module directory; optionally set `CHROMIUM_EXECUTABLE` to the already-installed browser binary. Run `node prototypes/geometry/qa/smoke.cjs` from the worktree. QA output is local and ignored. No npm or network install is required to view the prototype.

The original generated assets are an engraving study and an independent pencil cat miniature, guided by the artist's brief. The engraving is a warm gold-on-gold, winged equine in flight, with short incised strokes and faint marginal floral scrolls. The kitten is a warm orange tabby with blue eyes drawn with saturated colored-pencil grain, not a rendering or recoloring of a photograph. The moon, stars, facets, bezels and motion are derived in code.
