# The Locket

Faunicorn’s illustrated keepsake, an Albion House project. Two independent animation studies are developed side by side before a final design is selected.

The phone-first experience is a centered golden heart locket with an engraved winged horse, a still ultramarine night sky, and a touch-to-open/close animation. The interior shows a small illustrated cat and a photograph supplied privately for the final presentation. The portrait and reference images remain outside this public source repository. No personal names or private context in source, history, test fixtures, or issues.

Development: `mise run check` checks static sources. Prototypes live under `prototypes/geometry` and `prototypes/illustrated` and are integrated into one review site.

## Review site

Run `mise run build` to create `dist/`, then `mise run serve` to preview it locally. The small gear opens the prototype chooser; `?prototype=illustrated` and `?prototype=geometry` open a particular available study. If only one study exists, that one opens. A missing study is labeled **Not ready yet**.

The public source deliberately has no portrait. For an authorized local preview or publication, provide an already metadata-stripped JPEG and optional selected-cat PNG using an explicit build:

```sh
LOCKET_PORTRAIT=/path/to/portrait.jpg LOCKET_ICON=/path/to/cat-512.png mise run build
```

The build stages those files into ignored `dist/assets/portrait.jpg` and `dist/assets/icon.png`; never commit them to public source or use the actual portrait in screenshots/fixtures. Until the selected artwork is provided, the icon uses a simple original cat drawing. No photo is included by default.

After choosing a study, `LOCKET_FINAL=illustrated mise run build` (or `geometry`) hides the review chooser and locks the site to the selected prototype, without changing its files. Combine this with the authorized portrait and icon options when building the final keepsake.

On iPhone, open the published link in Safari, tap Share, then **Add to Home Screen**. On an installed web app the manifest identifies the title and icon; the actual device's home-screen result should be checked before delivery.

Tests: `mise run check` covers source and build variants. For an optional browser smoke test against synthetic study pages, set `LOCKET_CHROME` to an installed Chrome or Chromium executable and run `mise run check-browser`.
