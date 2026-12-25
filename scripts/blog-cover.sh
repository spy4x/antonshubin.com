#!/usr/bin/env bash
# Makes a blog post's cover (docs/publishing.md step 7): a meme template with
# captions, or any picture, drawn by scripts/blog-meme.sh as cover-full.webp
# (the post page, at most 720px wide) and, when that is wider than 480px,
# cover-full-480.webp, and as cover-zoom.webp (the lightbox, at blog-meme.sh's
# own size, at most 1000px), then centred on a 1000x420 canvas over a blurred
# copy of itself as cover.png (Dev.to), cover-mail.jpg (the newsletter),
# cover.webp, cover-720.webp and cover-480.webp (the /blog list), all in
# static/img/blog/<slug>/. A 1000x420 picture with no captions is kept as
# cover.png itself, so a rerun adds no loss. The post's own cover.png as
# <image> is never written: with a cover-full.webp beside it nothing changes,
# without one only the others are made. Prints the post's coverSize line.
# Arguments and captions as in blog-meme.sh:
#
#   scripts/blog-cover.sh <slug> <image> ["x y w h CAPTION [dark]"]...
set -euo pipefail

slug=$1
src=$2
shift
dir="static/img/blog/$slug"
# Redrawing from the banner would shrink the whole picture to 1000x420.
if [ "$src" -ef "$dir/cover.png" ] && [ -f "$dir/cover-full.webp" ]; then
  echo "$src is the post's own cover, nothing changed: pass the original picture to redraw."
  exit 0
fi
"$(dirname "$0")/blog-meme.sh" "$slug" cover-full "$@" >/dev/null
full="$dir/cover-full.webp"

size=$(magick identify -format '%wx%h' "$src[0]")
if [ "$src" -ef "$dir/cover.png" ]; then
  : # a ready cover without its siblings yet: keep it as it is
elif [ $# -eq 1 ] && [ "$size" = 1000x420 ]; then
  magick "$src[0]" -strip "$dir/cover.png"
else
  magick \( "$full" -resize 1000x420^ -gravity center -extent 1000x420 \
    -blur 0x18 -fill black -colorize 45% \) \
    \( "$full" -resize 1000x420 \) -gravity center -compose over \
    -composite -strip "$dir/cover.png"
fi
magick "$dir/cover.png" -strip -interlace Plane -sampling-factor 4:2:0 -quality 75 "$dir/cover-mail.jpg"
magick "$dir/cover.png" -quality 80 -strip "$dir/cover.webp"
magick "$dir/cover.png" -resize 720x -quality 80 -strip "$dir/cover-720.webp"
magick "$dir/cover.png" -resize 480x -quality 80 -strip "$dir/cover-480.webp"
# The full cover is the post page's largest paint: at most 720px wide and
# quality 60 keep a landscape cover near 30 KB, inside the Lighthouse budget
# (#662). The banners above are drawn from the uncapped picture, so they stay
# sharp.
cp "$full" "$dir/cover-zoom.webp"
magick "$full" -resize "720x>" -quality 60 -strip "$full"
files="cover.png, cover-mail.jpg, cover.webp, cover-720.webp, cover-480.webp"
files="$files, cover-full.webp, cover-zoom.webp"
# A full cover 480px wide or less is its own small copy (lib/blog-posts.ts).
if [ "$(magick identify -format '%w' "$full")" -gt 480 ]; then
  magick "$full" -resize 480x -quality 80 -strip "$dir/cover-full-480.webp"
  files="$files, cover-full-480.webp"
else
  find "$dir" -maxdepth 1 -name cover-full-480.webp -delete
fi
echo "$dir: $files"
magick identify -format 'coverSize: "%wx%h"\n' "$full"
