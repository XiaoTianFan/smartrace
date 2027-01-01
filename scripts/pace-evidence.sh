#!/usr/bin/env bash
# Reproduce field and robustness checks from a clean checkout with the
# pinned Python environment active. No network unless PACE_FETCH=1.
set -euo pipefail
cd "$(dirname "$0")/.."
# The 17-layout evidence programs replace entire app tables. Mixing them
# with the newer calendar sources would drop data from the added venues.
if [[ -f src/data/tracks-season26.json ]]; then
  cat >&2 <<'USAGE'
For the current release, use npm run pace:calendar and docs/pace/season26/README.md.
To reproduce the original 17-layout study with its own tables, run
  git worktree add --detach ../smartrace-physics2 9bfcbd23f0546f6d5036b6e2219a2f0c0d91abac
  cd ../smartrace-physics2
and follow docs/pace/README.md there. This checkout has not been modified.
USAGE
  exit 2
fi
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export PYTHON="${PYTHON:-python}"
fetch=()
if [[ "${PACE_FETCH:-0}" == 1 ]]; then fetch=(--fetch); fi
mkdir -p qa/pace
pace_python() {
  local name="$1"
  shift
  echo "Running tools/pace/$name.py $*"
  "$PYTHON" "tools/pace/$name.py" "$@"
}
pace_node() {
  local name="$1"
  shift
  echo "Running scripts/pace-$name.ts $*"
  node --import tsx "scripts/pace-$name.ts" "$@"
}
pace_evidence() {
  case "$1" in
    inputs)
      # Maps and elevation must already be present. Re-extract after the
      # wing windows change so the optimizer sees the new deployment.
      pace_node input
      pace_python telemetry "${fetch[@]}"
      pace_python wing
      pace_node input
      pace_python timing_maps "${fetch[@]}"
      pace_python archive --guides "${fetch[@]}"
      pace_python sector_samples "${fetch[@]}"
      pace_python reference_stats "${fetch[@]}"
      pace_python gt_mass "${fetch[@]}"
      pace_python benchmarks
      pace_python gulf_archive "${fetch[@]}"
      pace_python film "${fetch[@]}"
      pace_python lanes
      pace_python envelopes
      pace_python stops
      pace_python steering --bins-only
      pace_python driver_charts
      pace_python driver_inputs
      pace_python power "${fetch[@]}"
      ;;
    laps)
      bash scripts/pace-prior.sh
      npm run check:optimized
      npm run summarize:optimized
      npm run bake:replays
      pace_node results qa/pace/laps --baked
      pace_node results qa/pace/fastest --fastest
      pace_node ablation
      ;;
    fields)
      pace_python compare --previous qa/pace/previous
      pace_python drivers
      pace_python film_score --previous qa/pace/previous
      pace_python cadence
      pace_python steering
      pace_python timing_points "${fetch[@]}"
      pace_python q3_gates "${fetch[@]}"
      pace_python brake_check "${fetch[@]}"
      pace_python wing_check
      pace_python seasons
      pace_python class_events "${fetch[@]}"
      pace_python sector_sensitivity "${fetch[@]}"
      pace_python guide_checks
      pace_python external_lines "${fetch[@]}"
      pace_python sepang_onboard
      ;;
    drivers)
      # Starts from the selected default each time. No missed attempts
      # carried over from an earlier fit or external target curve.
      for lap in yas23 yas24 cota24 rbr24 silver24 spa20 tr21 port20 hok19 yas20; do
        pace_node fit "$lap"
      done
      pace_node driver-report
      pace_node results qa/pace/fits --fits
      pace_python driver_transfer
      pace_python footprint
      pace_node straight
      pace_python straight_video --previous qa/pace/previous
      pace_python figures --previous qa/pace/previous
      ;;
    robustness)
      pace_node placement
      pace_node range
      bash scripts/pace-grid.sh
      pace_python corner_arc --reuse
      pace_node arcs --reuse
      pace_node arcs --report
      pace_node bodies
      pace_python footprint --arcs
      bash scripts/pace-arc-times.sh --reuse
      pace_node arc-report
      pace_node bodies --times
      pace_python footprint --times
      ;;
    transfer)
      pace_python venue_study
      pace_node venue-study
      pace_python venue_study --compare
      pace_python segment_check
      ;;
    vehicles)
      pace_node output
      pace_node sensitivity
      pace_node weather
      bash scripts/pace-gt-study.sh
      pace_python scenarios
      pace_python gt_field "${fetch[@]}"
      pace_python calibrate --prepare
      pace_node grid-cars
      pace_python calibrate
      pace_python formula_study --prepare
      pace_node formula-study
      pace_python formula_study
      ;;
    all)
      for phase in inputs laps fields drivers robustness transfer vehicles; do pace_evidence "$phase"; done
      ;;
    *)
      echo "Usage: [PACE_FETCH=1] bash scripts/pace-evidence.sh {inputs|laps|fields|drivers|robustness|transfer|vehicles|all} ..." >&2
      return 2
      ;;
  esac
}
if (( $# == 0 )); then pace_evidence help; fi
for step in "$@"; do pace_evidence "$step"; done
