#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/../..
if [[ -z "${DRAFT:-}" ]];then tools/blender/bake.sh;fi
mkdir -p qa/guides public/drive/circuits models/circuits
if [[ "${GUIDES:-}" != "keep" ]];then node --import tsx tools/circuits/guides.ts "$@";fi
if [ "$#" -eq 0 ];then
  set -- $(find qa/guides -name '*.json' -printf '%f\n' |sed 's/\.json$//'|sort)
fi
export OPENBLAS_NUM_THREADS=1
for layout in "$@";do
    blender -t 2 -b --python-exit-code 2 -P tools/circuits/build.py -- "$layout" > "qa/$layout.log" 2>&1 || { tail -25 "qa/$layout.log";exit 2; }
    node tools/circuits/pack.mjs "$layout"
    if [[ "${SAVE_BLEND:-}" = 1 ]];then
        blender -t 2 -b "qa/$layout.blend" --python-exit-code 2 -P tools/circuits/studio.py > "qa/$layout.studio" 2>&1 || { tail -25 "qa/$layout.studio";exit 2; }
    fi
done
