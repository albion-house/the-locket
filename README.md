# The Locket

Faunicorn’s illustrated keepsake, an Albion House project. Two independent animation studies are developed side by side before a final design is selected.

The phone-first experience is a centered golden heart locket with an engraved winged horse, a still ultramarine night sky, and a touch-to-open/close animation. The interior shows a small illustrated cat and a photograph supplied privately for the final presentation. The portrait and reference images remain outside this public source repository. No personal names or private context in source, history, test fixtures, or issues.

Development: `mise run check` checks static sources. Prototypes live under `prototypes/geometry` and `prototypes/illustrated` and are integrated into one review site.

## Review site

With Node.js and ImageMagick 7 (`magick`) installed, run `mise run build` to create `dist/`, then `mise run serve` to preview it locally. The small gear opens the prototype chooser; `?prototype=illustrated` and `?prototype=geometry` open a particular available study. If only one study exists, that one opens. A missing study is labeled **Not ready yet**.

The public source deliberately has no portrait. For an authorized local preview or publication, provide an already metadata-stripped JPEG and optional selected-cat PNG using an explicit build:

```sh
LOCKET_PORTRAIT=/path/to/portrait.jpg LOCKET_ICON=/path/to/cat-512.png mise run build
```

The build stages those files into ignored `dist/assets/portrait.jpg` and `dist/assets/icon.png`; never commit them to public source or use the actual portrait in screenshots/fixtures. Until the selected artwork is provided, the icon uses a simple original cat drawing. The same selected artwork generates opaque PNG touch icons at 180, 167, 152 and 120 pixels, manifest icons at 192 and 512 pixels, and a 32-pixel favicon. The conventional root `apple-touch-icon.png` exists, and the declared image/manifest URLs receive a content-dependent cache key. No photo is included by default.

After choosing a study, `LOCKET_FINAL=illustrated mise run build` (or `geometry`) hides the review chooser and locks the site to the selected prototype, without changing its files. Combine this with the authorized portrait and icon options when building the final keepsake.

On iPhone, open the published link in Safari, tap Share, then **Add to Home Screen**. On an installed web app the manifest identifies the title and icon; the actual device's home-screen result should be checked before delivery.

Tests: `mise run check` covers source and build variants. For an optional browser smoke test against synthetic study pages, set `LOCKET_CHROME` to an installed Chrome or Chromium executable and run `mise run check-browser`.

The icon setup follows [Apple's Safari Web Content Guide](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html), which describes the root PNG and sized touch-icon links, and [WebKit's Home Screen web-app guidance](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), which explains precedence over manifest icons. A signed-in Site's icon requests may still require authentication; local build and HTTP tests establish the asset contract, not an actual iOS Home Screen installation.
