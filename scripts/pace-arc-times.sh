#!/usr/bin/env bash
# Match the grid experiment. Do not ship an authoring-only 0.25 m sampling
# option to phones or let cached results cross a change of computation.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root="$PWD"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
cp -R src package.json "$tmp/"
mkdir -p "$tmp/scripts"
ln -s "$root/node_modules" "$tmp/node_modules"
cp scripts/pace-arc-times.ts "$tmp/scripts/"
export PACE_TIME_DIR="$root/qa/pace/arc-times"
cd "$tmp"
sed -i 's/DEFAULT_TRAJECTORY_SPACING_M, \.5, 12/DEFAULT_TRAJECTORY_SPACING_M, .25, 12/' src/model/engine.ts
node --import tsx scripts/pace-arc-times.ts "$@"
