#!/bin/bash
# Build once with Zig 0.14.1. No compiler or DSP library is needed in production.
set -euo pipefail
cd "$(dirname "$0")/../.."
"${ZIG:-zig}" cc -std=c11 -target wasm32-freestanding -nostdlib -fno-builtin \
  -O3 -Wall -Wextra -Werror -Wl,--no-entry -Wl,--export-memory \
  -Wl,--strip-all -Wl,-z,stack-size=32768 -o src/audio/engine.wasm tools/audio/engine.c
chmod 644 src/audio/engine.wasm
