#!/usr/bin/env bash
# Extract the earlier replays with their *own* decoder and dimensions.
# Never check out files over the active source tree.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
version=e31305bc215ec1b27f048b38dba01d2d3b7a831c
dest="$PWD/qa/pace/previous"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
git archive "$version" src public/drive/laps package.json | tar -xf - -C "$tmp"
ln -s "$PWD/node_modules" "$tmp/node_modules"
mkdir -p "$tmp/scripts" "$dest"
cp scripts/pace-input.ts scripts/pace-results.ts "$tmp/scripts/"
(
  cd "$tmp"
  node --import tsx scripts/pace-input.ts "$dest"
  cp "$dest"/roads/*-road.json "$dest/"
  node --import tsx scripts/pace-results.ts "$dest" --baked
)
