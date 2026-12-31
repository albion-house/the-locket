#!/usr/bin/env bash
# Turn the three source images into the web assets the page uses.
#
#   tools/prepare-assets.sh [SOURCE_DIR] [OUT_DIR]
#   tools/prepare-assets.sh --cover-only SRC.png OUT.webp
#
# --cover-only makes a drop-in replacement for assets/cover-front.webp from
# another closed-locket image: same silhouette cut, same height, and placed on
# the committed cover's canvas with its hinge axis on the committed axis, so
# layout.js holds for it unchanged. It prints both images' trimmed box and
# hinge axis and fails if the outlines differ by more than COVER_TOLERANCE px.
#
# OUT_DIR defaults to assets/; give another folder to try new art without
# touching the committed assets.
# SOURCE_DIR defaults to assets/source and must hold sky.png (portrait),
# locket-closed.png (square) and locket-open.png (landscape, both leaves, the
# central hinge at the exact horizontal center). The lockets may have alpha or
# a flat magenta (#FF00FF) background. Needs only ImageMagick 7 (`magick`).
# Writes into assets/:
#   sky.webp            still background
#   cover-front.webp    closed face, trimmed, normalized to the leaf height
#   leaf-left.webp      left inner leaf (the cat), same height
#   leaf-right.webp     right inner leaf (the photograph window), same height
#   window-mask.png     the right window's own outline, alpha = visible
#   layout.js           widths, hinge axis and window box in units of the leaf
#                       height; the crescent's box as fractions of the sky
#   icon-512.png, icon-192.png, apple-touch-icon.png   the cat's face, square
# The sources are never modified. Re-running is safe.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cover_only=""
if [[ "${1:-}" == "--cover-only" ]]; then
  [[ $# -ge 3 ]] || { echo "usage: $0 --cover-only SRC.png OUT.webp" >&2; exit 2; }
  cover_only=1; cover_src="$2"; cover_out="$3"
  set -- "$here/assets/source" "$here/assets"
fi
src="${1:-$here/assets/source}"
out="${2:-$here/assets}"
mkdir -p "$out"
work="$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/locket-prepare.XXXXXX")"
trap 'rm -rf "$work"' EXIT

ICON_SIDE=80        # icon square, % of the window's smaller side
ICON_CX=50          # icon center from the window's outer edge, % of its width
ICON_CY=41          # icon center from the window's top, % of its height
H=720               # leaf height in pixels: about 2x the largest leaf on screen
KEY_FUZZ=14%        # magenta key tolerance
WIN_FUZZS="16 12 9 6 20 26"   # flood tolerances to try for the window, in order
COVER_TOLERANCE=${COVER_TOLERANCE:-2}   # px a drop-in cover's box may differ from the committed one; set it in the environment to override

dims() { magick identify -format '%w %h\n' "$1"; }
# The closed cover's hinge axis: the first column where the heart body (not
# the thin hinge knuckle in front of it) is at least 30% of the height.
hinge_axis() { # image
  local w; read -r w _ < <(dims "$1")
  magick "$1" -alpha extract -scale "${w}x1!" -depth 8 txt:- |
    awk -F'[,: ()]+' '!f && NR > 1 && $3 / 255 > 0.3 { print $1; f = 1 }'
}
webp() { magick "$1" -strip -quality 86 -define webp:alpha-quality=100 -define webp:method=6 "$2"; }

# 1. A hard, clean silhouette: key magenta if there is no alpha, cut any
#    semi-transparent glow at 50%, then pull the edge in by ERODE px to drop
#    fringe speckles, and soften it by under a pixel.
silhouette() { # in out erode
  local opaque
  opaque="$(magick "$1" -format '%[opaque]' info:)"
  if [[ "${opaque,,}" == "true" ]]; then
    echo "  $(basename "$1"): no alpha, keying magenta" >&2
    magick "$1" -alpha set -fuzz "$KEY_FUZZ" -transparent '#FF00FF' "$work/k.png"
  else
    magick "$1" "$work/k.png"
  fi
  magick "$work/k.png" -alpha extract -threshold 50% \
    -morphology Erode "Disk:$3" -blur 0x0.6 "$work/a.png"
  magick "$work/k.png" "$work/a.png" -alpha off -compose CopyOpacity -composite "$2"
}
if [[ -n "$cover_only" ]]; then
  ref="$here/assets/cover-front.webp"
  silhouette "$cover_src" "$work/c.png" 2
  magick "$work/c.png" -trim +repage -filter Lanczos -resize "x$H" "$work/c-n.png"
  read -r rw rh < <(dims "$ref"); read -r nw nh < <(dims "$work/c-n.png")
  rbox="$(magick "$ref" -alpha extract -threshold 50% -format '%@' info:)"
  ra="$(hinge_axis "$ref")"; na="$(hinge_axis "$work/c-n.png")"
  echo "  committed cover: canvas ${rw}x${rh}, heart box $rbox, hinge axis x=$ra" >&2
  # Put the new heart on the committed canvas with its axis on the committed axis.
  dx=$((ra - na))
  magick -size "${rw}x${rh}" xc:none "$work/c-n.png" -geometry "+${dx}+0" -compose Over -composite "$work/c-d.png"
  nbox="$(magick "$work/c-d.png" -alpha extract -threshold 50% -format '%@' info:)"
  echo "  new cover:       height-normalized ${nw}x${nh}, placed at dx=$dx, heart box $nbox, hinge axis x=$(hinge_axis "$work/c-d.png")" >&2
  read -r a b c d < <(echo "$rbox" | tr 'x+' '  '); read -r e f g h < <(echo "$nbox" | tr 'x+' '  ')
  worst=$(awk -v a="$a" -v b="$b" -v c="$c" -v d="$d" -v e="$e" -v f="$f" -v g="$g" -v h="$h" 'function abs(v) { return v < 0 ? -v : v }
    BEGIN { m = abs(c - g); m = abs(d - h) > m ? abs(d - h) : m; m = abs(c + a - g - e) > m ? abs(c + a - g - e) : m; m = abs(d + b - h - f) > m ? abs(d + b - h - f) : m; print m }')
  echo "  largest edge difference: $worst px (tolerance $COVER_TOLERANCE)" >&2
  if (( worst > COVER_TOLERANCE )); then echo "the new cover's outline does not match the committed one; not written" >&2; exit 1; fi
  mkdir -p "$(dirname "$cover_out")"
  webp "$work/c-d.png" "$cover_out"
  echo "  wrote $cover_out" >&2
  exit 0
fi

for f in sky.png locket-closed.png locket-open.png; do
  [[ -f "$src/$f" ]] || { echo "missing $src/$f" >&2; exit 1; }
done
silhouette "$src/locket-closed.png" "$work/closed.png" 2
silhouette "$src/locket-open.png" "$work/open.png" 1

# 2. Slice the open locket at the central hinge. Each slice keeps its half of
#    the barrel, so open they meet with no gap and no doubled hinge, and the
#    cover turns about the barrel's center.
read -r ow oh < <(dims "$work/open.png")
half=$((ow / 2))
magick "$work/open.png" -crop "${half}x${oh}+0+0" +repage "$work/left0.png"
magick "$work/open.png" -crop "$((ow - half))x${oh}+${half}+0" +repage "$work/right.png"

# The left leaf's outer edge may carry a stray hinge. Find it as the run of
# rows whose leftmost opaque pixel sits at the band's extreme, fit the
# heart's own edge (a parabola, x = a + b*y + c*y^2) to the rows just above
# and below, and erase everything left of that curve in those rows.
band=$((ow * 8 / 100))
magick "$work/left0.png" -alpha extract "$work/la.png"
poly="$(magick "$work/la.png" -crop "${band}x${oh}+0+0" +repage -depth 8 txt:- | awk -F'[,: ()]+' '
  NR > 1 && $3 > 128 { if (!($2 in L) || $1 < L[$2]) L[$2] = $1 }
  END {
    min = 1e9; for (y in L) if (L[y] < min) min = L[y]
    y0 = 1e9; y1 = -1
    for (y in L) if (L[y] <= min + 3) { if (y + 0 < y0) y0 = y + 0; if (y + 0 > y1) y1 = y + 0 }
    if (y1 < 0 || y1 - y0 > 400) exit
    # The knuckle has rounded ends; widen until the edge is smooth again.
    m = int((y1 - y0) * 0.25) + 8; y0 -= m; y1 += m
    yc = (y0 + y1) / 2
    for (y = y0 - 70; y <= y1 + 70; y++) {
      if ((y >= y0 && y <= y1) || !(y in L)) continue
      t = y - yc; x = L[y]; n++
      s1 += t; s2 += t*t; s3 += t*t*t; s4 += t*t*t*t; sx += x; stx += t*x; st2x += t*t*x
    }
    if (n < 20) exit
    # Normal equations for [a b c], solved by Cramer.
    d  = n*(s2*s4 - s3*s3) - s1*(s1*s4 - s3*s2) + s2*(s1*s3 - s2*s2)
    da = sx*(s2*s4 - s3*s3) - s1*(stx*s4 - s3*st2x) + s2*(stx*s3 - s2*st2x)
    db = n*(stx*s4 - st2x*s3) - sx*(s1*s4 - s3*s2) + s2*(s1*st2x - stx*s2)
    dc = n*(s2*st2x - s3*stx) - s1*(s1*st2x - stx*s2) + sx*(s1*s3 - s2*s2)
    a = da / d; b = db / d; c = dc / d
    # Erase only when the run sticks out past the fitted edge: a heart with
    # no stray hinge has nothing outside its own curve.
    for (y = y0; y <= y1; y++) if (y in L) { t = y - yc; o = (a + b*t + c*t*t) - L[y]; if (o > dev) dev = o }
    if (dev < 4) { print "  left leaf: no stray hinge (largest bump " sprintf("%.1f", dev) " px)" > "/dev/stderr"; exit }
    printf "0,%d", y0
    for (y = y0; y <= y1; y += 4) { t = y - yc; printf " %.1f,%d", a + b*t + c*t*t - 0.5, y }
    printf " %.1f,%d 0,%d\n", a + b*(y1-yc) + c*(y1-yc)^2 - 0.5, y1, y1
  }')"
if [[ -n "$poly" ]]; then
  echo "  left leaf: erased a stray hinge" >&2
  magick "$work/la.png" -fill black -stroke none -draw "polygon $poly" "$work/la2.png"
else
  cp "$work/la.png" "$work/la2.png"
fi
magick "$work/left0.png" "$work/la2.png" -alpha off -compose CopyOpacity -composite "$work/left.png"

# 3. Trim and normalize all three to the same height (at the edge-on swap
#    only the height is visible), keeping each one's own width.
for n in left right closed; do
  magick "$work/$n.png" -trim +repage -filter Lanczos -resize "x$H" "$work/$n-n.png"
done
read -r wl _ < <(dims "$work/left-n.png")
read -r wr _ < <(dims "$work/right-n.png")
# Give both leaves one width, padding transparent on the outer side, so that
# open, the hinge is the middle of the pair.
wm=$(( wl > wr ? wl : wr ))
magick "$work/left-n.png" -background none -gravity East -extent "${wm}x$H" +repage "$work/left-n.png"
magick "$work/right-n.png" -background none -gravity West -extent "${wm}x$H" +repage "$work/right-n.png"
echo "  leaves padded to ${wm} (left was $wl, right $wr)" >&2
wl=$wm; wr=$wm
read -r wc _ < <(dims "$work/closed-n.png")
echo "  height $H: left $wl, right $wr, closed $wc" >&2

axis="$(hinge_axis "$work/closed-n.png")"
echo "  closed hinge axis at x=$axis" >&2

webp "$work/closed-n.png" "$out/cover-front.webp"
webp "$work/left-n.png" "$out/leaf-left.webp"
webp "$work/right-n.png" "$out/leaf-right.webp"
magick "$src/sky.png" -strip -resize '1024x1536>' -quality 82 "$out/sky.webp"

# 4. The right window: flood-fill the window's own backing color (cream
#    paper, saturated yellow, any fairly flat color) from just left of the
#    leaf's middle (the clasp makes the box wider on the right), close the
#    pencil speckles, and keep that one region and its own outline, grown a
#    pixel so it meets the rim's dark inner line with no backing showing. A
#    fill that leaks into the rim reaches the leaf's outer edge, and one
#    that stops at texture is tiny; either is rejected and a tighter or
#    looser tolerance is tried.
sx=$((wr * 47 / 100)); sy=$((H * 50 / 100))
found=""
for fz in $WIN_FUZZS; do
  magick "$work/right-n.png" -background black -alpha remove -alpha off \
    -fuzz "$fz%" -fill '#FF0000' -draw "color $sx,$sy floodfill" \
    -fill black +opaque '#FF0000' -fill white -opaque '#FF0000' \
    -colorspace gray -morphology Close Disk:4 -blur 0x4 -threshold 55% -morphology Dilate Disk:1 "$work/win.png"
  frac="$(magick "$work/win.png" -format '%[fx:mean]' info:)"
  read -r bw bh bx by < <(magick "$work/win.png" -format '%@\n' info: | tr 'x+' '  ')
  ok="$(awk -v f="$frac" -v W="$wr" -v H="$H" -v w="$bw" -v h="$bh" -v x="$bx" -v y="$by" 'BEGIN {
    m = 0.004 * H
    print (f > 0.15 && x > m && y > m && W - x - w > m && H - y - h > m) ? 1 : 0 }')"
  echo "  window trace at fuzz $fz%: area $(printf '%.3f' "$frac"), box ${bw}x${bh}+${bx}+${by}$([[ $ok == 1 ]] && echo ', kept')" >&2
  if [[ "$ok" == 1 ]]; then found=1; break; fi
done
[[ -n "$found" ]] || { echo "could not trace the right window: no tolerance gave a plausible area" >&2; exit 1; }
read -r ww wh wx wy < <(magick "$work/win.png" -format '%@\n' info: | tr 'x+' '  ')
echo "  window ${ww}x${wh} at ${wx},${wy}" >&2
magick "$work/win.png" -crop "${ww}x${wh}+${wx}+${wy}" +repage -blur 0x0.6 \
  -background white -alpha shape -strip "$out/window-mask.png"

# The crescent: the largest warm-yellow region in the sky's upper third, so
# the page can keep the locket clear of it at any aspect ratio.
read -r sw sh < <(dims "$src/sky.png")
read -r mw mh mx my < <(magick "$src/sky.png" -crop "${sw}x$((sh / 3))+0+0" +repage \
  -fx 'r>0.7&&g>0.45&&b<0.45' -morphology Close Disk:3 \
  -define connected-components:verbose=true -define connected-components:area-threshold=50 \
  -connected-components 8 null: | awk '/\(255,255,255\)|gray\(255\)/ && $4 > best { best = $4; box = $2 }
  END { gsub(/[x+]/, " ", box); print box }')
echo "  moon ${mw}x${mh} at ${mx},${my} in ${sw}x${sh}" >&2

awk -v H="$H" -v wl="$wl" -v wr="$wr" -v wc="$wc" -v ax="$axis" \
    -v x="$wx" -v y="$wy" -v w="$ww" -v h="$wh" \
    -v sw="$sw" -v sh="$sh" -v mx="$mx" -v my="$my" -v mw="$mw" -v mh="$mh" 'BEGIN {
  printf "// Written by tools/prepare-assets.sh. Lengths are in units of the leaf height.\n"
  printf "window.LOCKET_LAYOUT = {\n"
  printf "  left: { w: %.5f },\n", wl / H
  printf "  right: { w: %.5f },\n", wr / H
  printf "  front: { w: %.5f, axis: %.5f },\n", wc / H, ax / H
  printf "  window: { x: %.5f, y: %.5f, w: %.5f, h: %.5f },\n", x / H, y / H, w / H, h / H
  printf "  sky: { aspect: %.5f, moon: { x: %.5f, y: %.5f, w: %.5f, h: %.5f } }\n", sw / sh, mx / sw, my / sh, mw / sw, mh / sh
  printf "};\n"
}' > "$out/layout.js"

# 5. App icon: the cat's face on its own backing, square. The left window
#    mirrors the right one about the hinge, so its outline is the right
#    window's mask flopped. Everything outside that outline (the rim) is
#    replaced by the backing color, sampled inside the window's hinge-side
#    lobe, so a crop wide enough for both ears and the whiskers stays clean.
magick "$work/win.png" -flop -morphology Erode Disk:9 "$work/winL.png"
bx=$((wl - wx - ww * 18 / 100)); by=$((wy + wh * 14 / 100))
backing="$(magick "$work/left-n.png" -crop "12x12+$((bx - 6))+$((by - 6))" +repage -background white -alpha remove \
  -scale 1x1! -format '#%[hex:p{0,0}]' info:)"
echo "  icon backing $backing" >&2
side=$(( (ww < wh ? ww : wh) * ICON_SIDE / 100 ))
cx=$((wl - wx - ww * ICON_CX / 100)); cy=$((wy + wh * ICON_CY / 100))
magick -size "${wl}x${H}" "xc:$backing" \( "$work/left-n.png" "$work/winL.png" -alpha off -compose CopyOpacity -composite \) \
  -compose Over -composite -crop "${side}x${side}+$((cx - side / 2))+$((cy - side / 2))" +repage \
  -background "$backing" -extent "${side}x${side}" "$work/icon.png"
for s in 512 192; do
  magick "$work/icon.png" -filter Lanczos -resize "${s}x${s}" -strip "$out/icon-$s.png"
done
magick "$work/icon.png" -filter Lanczos -resize 180x180 -strip "$out/apple-touch-icon.png"
cat "$out/layout.js" >&2
