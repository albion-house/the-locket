# Prototype B: the illustrated locket

A static, phone-first page. Open `index.html` from any static server. It has no build step, no framework and no external requests, and it uses only relative paths, so the whole folder can be copied into the review Site.

A tap, a click, Enter or Space opens the locket, and the same closes it. The cover is one flat image hinged at its left edge. It turns left under gentle perspective, and its image swaps from the closed face to the left inner leaf when it is edge-on. 3D exists only while the cover turns: at rest, open shows a plain left leaf and closed shows the flat cover, and anything not shown is `display:none`, so no hidden layer is left for a browser to composite. Every frame, the whole assembly is scaled and moved so the middle of what is visible stays on the middle of the screen. With `prefers-reduced-motion: reduce`, the locket cross-fades between its states without turning.

## The caption

`the wonderful cat` is hand-lettered pencil, drawn as SVG strokes by `tools/draw-caption.mjs` into `assets/caption.svg`. It loads as an image whose alt text is exactly `the wonderful cat`, so assistive tech reads the words; it is hidden from assistive tech while the locket is closed. To use a raster caption instead, change the `src` of `#captionImg` in `index.html` to `assets/caption.webp`. The image is drawn 1.7rem tall, so any aspect ratio fits.

## The photograph

The right leaf's window shows `../../assets/portrait.jpg`, a path relative to this folder that resolves to `assets/portrait.jpg` at the Site root. Root stages the private photograph there, and it is never committed; both `.gitignore` files exclude it. When that file is missing, the page keeps showing `assets/portrait-placeholder.svg`. The browser logs the one 404 for the missing file and nothing else.

Supply the photograph as a JPEG cropped to a square (1:1), at least 1000x1000 px, with the subject centered and a little room on every side. The window is a heart about as wide as it is tall (aspect 1.03), and the image fills it with `object-fit: cover`. The page clips it to the window's own outline, which is traced from the art, and shows it unfiltered and unrecolored. The top corners and the bottom point of the square fall outside the heart.

## A private cover

The page can show a different front cover without a change to the repository. Before the locket first appears, it tries `../../assets/cover-front.webp`, which resolves to `assets/cover-front.webp` at the Site root. If that file loads within 600 ms, the cover uses it; otherwise the page keeps the committed `assets/cover-front.webp` in this folder. The choice is made before the locket is revealed, so there is no flash and no layout shift, and a missing file costs one 404. The root `.gitignore` excludes that path, so a staged cover is never committed.

A private cover must fit the committed canvas: 775x720 px, the heart the same height, and its hinge axis at x=25. The layout in `assets/layout.js` is measured from the committed cover and is not recomputed. Make the file with `tools/prepare-assets.sh --cover-only SOURCE.png OUT.webp`. It normalizes the new closed-locket image, places it on the committed canvas with the hinge axes aligned, prints both hearts' boxes and axes, and refuses to write when an edge differs by more than 2 px.

## Art and the asset pipeline

- `assets/source/` holds the three generated originals, untouched, exactly as delivered. `PROVENANCE.md` says where each came from.

- `tools/prepare-assets.sh [SOURCE_DIR] [OUT_DIR]` makes every web asset from those three files; give OUT_DIR to try new art without touching `assets/`. It needs only ImageMagick 7. It cuts a hard silhouette (it keys flat magenta when there is no alpha, and drops a soft glow or a colored fringe), and it erases a stray hinge on the left leaf's outer edge. It slices the open locket at the central hinge, and it normalizes all three hearts to one height. It also finds the right window's outline (flood-filling the window's backing color, and rejecting a fill whose area shows it leaked into the rim) and the crescent in the sky, crops the cat's face for the app icons, and writes `assets/layout.js`. When new art arrives, the whole swap is to replace the three files in `assets/source/`, run the script, and reload.

- `tools/draw-standins.mjs` draws hand-authored colored-pencil stand-ins with the same names and sizes, for use if the generated art ever has to be set aside.

- `tools/check-webkit.mjs` runs the rest-state checks in WebKit (the engine of iPhone Safari) through the system's WebKitGTK WebDriver; its header says how to run it inside a headless compositor.

- `tools/check-page.mjs` drives the real page in headless Chromium at 390x844, 360x640, 844x390 and 1280x800. It measures the centering on every frame, overflow, the 28 px vertical margins, clearance from the crescent, the hinge, keyboard use, reduced motion, console errors and every request, and it writes screenshots and `report.txt`. To run it:

  ```sh
  PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core \
  CHROMIUM_PATH=/path/to/chrome-headless-shell \
  node tools/check-page.mjs /path/outside/the/repo
  ```
