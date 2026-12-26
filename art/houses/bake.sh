#!/bin/bash
# bash art/houses/bake.sh <raw folder> script:sheet ... ; every sheet is its own Blender run, all at once through the queue
cd "$(dirname "$0")/../.."
raw=$1; shift
for j in "$@"; do pwsh -NoProfile -File tools/blender.ps1 -Do " -b --factory-startup -P art/houses/${j%%:*}.py -- $raw ${j##*:}" -Log "$raw/${j##*:}.log" -Seconds 280 > /dev/null & done
wait
for j in "$@"; do n=${j##*:}; grep -h "^SHEET" "$raw/$n.log" || { echo "FAILED $n"; tail -4 "$raw/$n.log.err"; }; done
python art/houses/pack.py "$raw" "$raw/look.jpg" "${@##*:}"
