#!/usr/bin/env bash
# Third-grid convergence experiment. This temporary tree lowers just the
# minimum sampling interval. No change to the web app's memory limits.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root="$PWD"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
cp -R src package.json "$tmp/"
mkdir -p "$tmp/scripts"
ln -s "$root/node_modules" "$tmp/node_modules"
cp scripts/pace-grid.ts "$tmp/scripts/"
export PACE_CATALOG="${PACE_CATALOG:-$root/src/data/optimized-setups.json}"
export PACE_REPORT="${PACE_REPORT:-$root/docs/pace/refinement.csv}"
cd "$tmp"
sed -i 's/DEFAULT_TRAJECTORY_SPACING_M, \.5, 12/DEFAULT_TRAJECTORY_SPACING_M, .25, 12/' src/model/engine.ts
node --import tsx scripts/pace-grid.ts "$@"
