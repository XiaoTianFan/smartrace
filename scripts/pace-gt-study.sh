#!/usr/bin/env bash
# Isolated GT3 sensitivity experiment. The temporary tree makes the
# 190–200 km/h restriction ramp explicit without changing the app model.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root="$PWD"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
cp -R src package.json "$tmp/"
mkdir -p "$tmp/scripts" "$tmp/docs/pace"
ln -s "$root/node_modules" "$tmp/node_modules"
cp scripts/pace-output.ts "$tmp/scripts/"
cd "$tmp"
patch -p1 <"$root/tools/pace/gt-restriction.patch"
node --import tsx scripts/pace-output.ts
cp docs/pace/bop-test.csv "$root/docs/pace/"
