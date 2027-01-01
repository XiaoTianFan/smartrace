#!/usr/bin/env bash
# Offline authoring only. See docs/pace/season26/README.md for the order
# and the parts that require licensed public timing/photography sources.
set -euo pipefail
cd "$(dirname "$0")/.."
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
export PYTHON="${PYTHON:-python}"
base="${CALENDAR_CACHE:-qa/calendar}"
batch="${PACE_JOBS:-3}"
mkdir -p "$base"/{source,raw,db} qa/pace
calendar_python(){
  local file="$1"
  shift
  "$PYTHON" "tools/season26/$file.py" "$@"
}
calendar_node(){
  local file="$1"
  shift
  node --import tsx "scripts/$file.ts" "$@"
}
mapfile -t circuits < <("$PYTHON" -c 'import json; print(*json.load(open("data-sources/season26/calendar.json"))["layouts"],sep="\n")')
[[ "${#circuits[@]}" == 20 ]]
for stage in "$@"; do
  case "$stage" in
    fetch)
      # The two fetch stages need network access. Other stages run offline
      # given the cache and the included registration and camera readings.
      calendar_python pull "$base/raw" --count 6
      calendar_python plans "$base/source" --fetch
      calendar_python activations "$base/source" --fetch
      calendar_node pace-input
      calendar_python sepang "$base/source"
      calendar_python gates "$base/raw" --fetch
      ;;
    second-fetch)
      # The set of meetings is known once inputs has classified the Q3 laps.
      calendar_python second "$base/raw" --fetch
      ;;
    measure)
      calendar_python plans "$base/source"
      calendar_python roads "$base" --measure
      ;;
    inputs)
      calendar_python roads "$base"
      calendar_node pace-input
      calendar_python gate_vectors "$base/source" --controls
      calendar_python gate_check "$base/source"
      calendar_python gates "$base/raw"
      calendar_python disputed_gates "$base/raw"
      calendar_python clocks "$base/raw"
      calendar_python alignment "$base/raw"
      calendar_python fields "$base/raw"
      calendar_python traps "$base/raw"
      calendar_python weather "$base/raw"
      calendar_python video "$base/raw" --validate
      calendar_python drivers "$base/raw"
      calendar_python wheels "$base/raw" --bins-only
      calendar_python classes
      calendar_python texts
      "$PYTHON" tools/pace/wing.py
      calendar_python activations "$base/source"
      calendar_node pace-input
      "$PYTHON" tools/pace/lanes.py --reuse
      "$PYTHON" scripts/circuit_downloads.py
      ;;
    earlier-clocks)
      # Requires the original field and film caches as described in docs/pace.
      calendar_python earlier_clocks "$base/raw"
      ;;
    pilots)
      calendar_python pilots --jobs "$batch"
      ;;
    grid)
      # Each run uses the same committed set of unconditioned pilots.
      calendar_node season-sweep qa/pace/conditions
      calendar_python fit
      calendar_python roads "$base"
      calendar_node pace-input
      "$PYTHON" scripts/circuit_downloads.py
      ;;
    verify-grid)
      calendar_node season-sweep qa/pace/conditions --verify
      ;;
    solve)
      npm run optimize:tracks -- --jobs "$batch"
      npm run check:optimized
      npm run summarize:optimized
      npm run bake:replays
      ;;
    compare)
      calendar_node pace-results qa/pace/laps --baked
      calendar_node pace-results qa/pace/fastest --fastest
      calendar_python benchmark
      calendar_node season-gaps
      calendar_python surfaces
      calendar_python second "$base/raw"
      calendar_python classifications "$base/raw"
      calendar_python wheels "$base/raw"
      calendar_python classes --compare
      "$PYTHON" tools/pace/footprint.py
      ;;
    effects)
      # Recreate missing intermediate proposals even when the production
      # catalog in this checkout was already complete.
      for id in "${circuits[@]}"; do
        "$PYTHON" tools/pace/solve.py "$id" forward aeroFormula --reuse
      done
      calendar_node season-candidates
      calendar_python effects
      ;;
    results)
      calendar_python scorecard
      ;;
    fits)
      mapfile -t clips < <(node --import tsx --input-type=module -e "import {calendarClips} from './scripts/driver-sources.ts';console.log(calendarClips.join('\\n'))")
      [[ "${#clips[@]}" == 19 ]]
      for key in "${clips[@]}"; do
        calendar_node pace-fit "$key" --reuse
      done
      calendar_node season-braking --reuse
      calendar_python brakes
      calendar_node pace-driver-report --with-braking --calendar
      calendar_node pace-results qa/pace/fits --fits
      calendar_node season-stops
      "$PYTHON" tools/pace/footprint.py
      ;;
    arcs)
      "$PYTHON" tools/pace/corner_arc.py --reuse
      calendar_node pace-arcs --reuse
      calendar_node pace-arcs --report
      calendar_node pace-bodies
      "$PYTHON" tools/pace/footprint.py --arcs
      bash scripts/pace-arc-times.sh --reuse
      calendar_node pace-arc-report
      calendar_node season-edges
      calendar_node pace-bodies --times
      "$PYTHON" tools/pace/footprint.py --times
      ;;
    scenes)
      # Sepang also has a transition from crowned to flat pavement.
      # Rebuild it with the same shared-edge mesh as Zandvoort.
      local_scenes=("${circuits[@]}" sepang-gp)
      SAVE_BLEND=1 bash tools/circuits/build.sh "${local_scenes[@]}"
      for pass in sun probes acoustics; do
        blender -t 2 -b --python-exit-code 2 -P "tools/circuits/$pass.py" -- "${local_scenes[@]}"
      done
      blender -t 1 -b --python-exit-code 2 -P tools/circuits/sections.py
      node --import tsx tools/circuits/boards.ts --write
      "$PYTHON" tools/circuits/check_lights.py > docs/reference/floodlights.csv
      npm run audit:assets
      npm run audit:clearance -- --chase
      cp qa/clearance-report.json docs/reference/clearance.json
      cp qa/chase-report.json docs/reference/chase.json
      ;;
    gallery)
      node scripts/review/calendar.mjs --render
      node scripts/review/calendar.mjs --publish
      ;;
    guide)
      calendar_python guide --output public/optimization/SmartRace-Grand-Prix.pdf
      ;;
    *)
      echo "Unknown calendar stage $stage" >&2
      exit 2
      ;;
  esac
done
if (( $# == 0 )); then
  echo "Choose one or more stages from fetch measure inputs earlier-clocks second-fetch pilots grid verify-grid solve compare effects fits results arcs scenes gallery guide."
fi
