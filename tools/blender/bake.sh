#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/../..
mkdir -p qa
if [[ ! -x qa/view-bake || tools/blender/visibility.cpp -nt qa/view-bake || tools/blender/rays.hpp -nt qa/view-bake ]]; then
  "${CXX:-c++}" -std=c++17 -O3 -fopenmp -Iqa/embree/usr/include tools/blender/visibility.cpp -l:libembree4.so.4 -o qa/view-bake
fi
if [[ ! -f qa/light.so || tools/blender/bake.cpp -nt qa/light.so ]]; then
  "${CXX:-c++}" -std=c++17 -O3 -fPIC -shared -fopenmp -Iqa/embree/usr/include tools/blender/bake.cpp -l:libembree4.so.4 -o qa/light.so
fi
if [[ ! -f qa/sun.so || tools/blender/sun.cpp -nt qa/sun.so || tools/blender/rays.hpp -nt qa/sun.so ]]; then
  "${CXX:-c++}" -std=c++17 -O3 -fPIC -shared -fopenmp -Iqa/embree/usr/include tools/blender/sun.cpp -l:libembree4.so.4 -o qa/sun.so
fi
if [[ ! -f qa/probes.so || tools/blender/probes.cpp -nt qa/probes.so || tools/blender/rays.hpp -nt qa/probes.so ]]; then
  "${CXX:-c++}" -std=c++17 -O3 -fPIC -shared -fopenmp -Iqa/embree/usr/include tools/blender/probes.cpp -l:libembree4.so.4 -o qa/probes.so
fi
