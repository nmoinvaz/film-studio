#!/bin/bash
# crops.sh film.json out.png t1 t2 ...: render the film at each time and tile the frames three across, to check
# poses, props and transitions before a full render. CROP=w:h:x:y picks a region of the rendered frame (default
# the whole frame), and WIDTH sets each tile's width (default 600).
#
#   CROP=900:560:510:300 crops.sh film.json /tmp/poses.png 3 11.3 19.5 24.3
set -e
film=$1; out=$2; shift 2
pix="$(cd "$(dirname "$0")/../../.." && pwd)/js/pix.js"
tmp=$(mktemp -d); ins=""; i=0
for t in "$@"; do
  node "$pix" frames "$film" --from "$t" --to "$(node -e "console.log($t + 0.034)")" --fps 30 --out "$tmp/$i" >/dev/null
  ffmpeg -y -loglevel error -i "$tmp/$i/frame_00000.png" -vf "${CROP:+crop=$CROP,}scale=${WIDTH:-600}:-2" "$tmp/c$i.png"
  ins="$ins -i $tmp/c$i.png"; i=$((i + 1))
done
h=$(ffprobe -v error -show_entries stream=height -of csv=p=0 "$tmp/c0.png")
layout=""; for ((k = 0; k < i; k++)); do layout="$layout|$(( (k % 3) * ${WIDTH:-600} ))_$(( (k / 3) * h ))"; done
if [ "$i" -eq 1 ]; then cp "$tmp/c0.png" "$out"; else ffmpeg -y -loglevel error $ins -filter_complex "xstack=inputs=$i:layout=${layout:1}:fill=black" "$out"; fi
rm -rf "$tmp"
echo "$out: $i frames"
