#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/../..
mkdir -p qa
if [[ ! -f qa/light.so || tools/blender/bake.cpp -nt qa/light.so ]]; then
  "${CXX:-c++}" -std=c++17 -O3 -fPIC -shared -fopenmp -Iqa/embree/usr/include tools/blender/bake.cpp -l:libembree4.so.4 -o qa/light.so
fi
