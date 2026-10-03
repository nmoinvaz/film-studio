#!/bin/bash
# frames.sh film.mp4 out.png t1 t2 ...: pull the frames at those times (seconds, in order) out of a rendered video
# and tile them, to check a finished draft itself, such as the join between reused chunks or the last frames before
# a fade, without rendering anything. CROP=w:h:x:y picks a region of each frame (default the whole frame), WIDTH
# sets each tile's width (default 640) and COLS how many across (default 3).
#
#   CROP=760:560:560:520 frames.sh film/dist/film-v3.mp4 /tmp/v3.png 5.27 5.4 29.97 30
set -e
film=$1; out=$2; shift 2
fps=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$film")
sel=""; n=0
for t in "$@"; do sel="$sel+eq(n\,$(node -e "console.log(Math.round($t * ($fps)))"))"; n=$((n + 1)); done
cols=${COLS:-3}; [ "$n" -lt "$cols" ] && cols=$n
ffmpeg -y -loglevel error -i "$film" -vf "select='${sel:1}',${CROP:+crop=$CROP,}scale=${WIDTH:-640}:-2,tile=${cols}x$(( (n + cols - 1) / cols ))" -frames:v 1 -fps_mode passthrough "$out"
echo "$out: $n frames"
