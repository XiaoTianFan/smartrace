#!/usr/bin/env bash
# Blender exports and optional multi-angle proofs never run on the web server.
set -euo pipefail
cd "$(dirname "$0")"/../..
if [[ -z "${DRAFT:-}" ]];then tools/blender/bake.sh;fi
export OPENBLAS_NUM_THREADS=1
mkdir -p models qa/render public/drive/models
if [ "$#" -eq 0 ];then set -- aeroFormula touringRWD momentumFWD;fi
for model in "$@";do
    blender -t 3 -b --python-exit-code 2 -P tools/blender/cars.py -- "$model" > "qa/$model.log" 2>&1 || { tail -25 "qa/$model.log";exit 2; }
    node tools/blender/depth.mjs "$model"
    node tools/blender/pack.mjs "$model"
    node tools/blender/sidewall.mjs "$model"
    if [[ -z "${DRAFT:-}" ]];then
        blender -t 3 -b "models/$model.blend" --python-exit-code 2 -P tools/blender/contact.py >"qa/$model.contact" 2>&1 || { tail -20 "qa/$model.contact";exit 2; }
        node tools/blender/contact.mjs "$model"
    fi
    if [[ "${PROOF:-}" = 1 ]];then
        blender -t 3 -b "models/$model.blend" --python-exit-code 2 -P tools/blender/review.py >"qa/$model.review" 2>&1 || { tail -20 "qa/$model.review";exit 2; }
    fi
    blender -t 2 -b "models/$model.blend" --python-exit-code 2 -P tools/blender/studio.py >"qa/$model.studio" 2>&1 || { tail -20 "qa/$model.studio";exit 2; }
    if [[ "$model" != aeroFormula && -z "${DRAFT:-}" ]];then
        blender -t 3 -b "models/$model.blend" --python-exit-code 2 -P tools/blender/laminate.py >"qa/$model.reflection" 2>&1 || { tail -20 "qa/$model.reflection";exit 2; }
    fi
done
