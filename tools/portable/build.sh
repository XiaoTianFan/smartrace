#!/bin/bash
# The website imports the prebuilt wasm. Only developers editing the
# rasterizer need Zig 0.14.1 (including its freestanding clang backend).
set -euo pipefail
cd "$(dirname "$0")/../.."
"${ZIG:-zig}" cc -std=c11 -target wasm32-freestanding -nostdlib -fno-builtin \
  -O3 -ffast-math -Wall -Wextra -Werror -Wl,--no-entry -Wl,--export-memory \
  -Wl,--strip-all -Wl,--max-memory=268435456 -Wl,-z,stack-size=65536 \
  -o src/three/portable.wasm tools/portable/draw.c
