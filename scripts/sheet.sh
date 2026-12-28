#!/bin/sh
# Join screenshots into one sheet for a quick look: scripts/sheet.sh out.jpg a.jpg b.jpg ...
out=$1; shift
n=$#; in=""; for f in "$@"; do in="$in -i $f"; done
rows=$(( (n + 1) / 2 ))
ffmpeg -v error -y $in -filter_complex "concat=n=$n:v=1:a=0,tile=2x$rows" -frames:v 1 "$out"
