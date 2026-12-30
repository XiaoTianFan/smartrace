#!/usr/bin/env bash
# Run the unchanged replay benchmark in two separate trees on one CPU.
# Compares old and new implementations and also reports cold and warm data.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
version=e31305bc215ec1b27f048b38dba01d2d3b7a831c
export TRIALS="${TRIALS:-9}"
root="$PWD"
mkdir -p qa/pace/benchmark
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
git archive "$version" src public/drive/laps scripts/benchmark-replay.mjs package.json | tar -xf - -C "$tmp"
cmp scripts/benchmark-replay.mjs "$tmp/scripts/benchmark-replay.mjs"
ln -s "$root/node_modules" "$tmp/node_modules"
bench=()
if command -v taskset >/dev/null && [[ -e /proc/self/status ]]; then
  first="$(awk '/^Cpus_allowed_list/ {split($2,v,/[-,]/);print v[1]}' /proc/self/status)"
  bench=(taskset -c "${PACE_CPU:-$first}")
fi
for label in previous current; do
  echo "$label" >&2
  if [[ "$label" == previous ]]; then cd "$tmp"; else cd "$root"; fi
  "${bench[@]}" node scripts/benchmark-replay.mjs | tee "$root/qa/pace/benchmark/$label.log"
done
python3 - <<'PY'
import csv
import json
from pathlib import Path
from statistics import median

def read(label):
    with open(f'qa/pace/benchmark/{label}.log') as f:
        return [json.loads(line) for line in f if line.startswith('{')]

rows=[]
for a,b in zip(read('previous'),read('current'),strict=True):
    common={k:a[k] for k in ['id','car','direction','trials']}
    assert all(b[k]==v for k,v in common.items())
    row=dict(**common)
    for key in ['singleSolverMs','solverMs','localFileMs','localWithPlotMs','inMemoryMs']:
        row[key+'Old']=a[key]
        row[key+'Current']=b[key]
        row[key+'Ratio']=round(a[key]/b[key],3)
    rows.append(row)
assert len(rows)==4
for name in rows[0]:
    if name.endswith('Ratio'):
        print(name,round(median(row[name] for row in rows),3))
with Path('docs/pace/replay-benchmark.csv').open('w',newline='') as f:
    table=csv.DictWriter(f,fieldnames=rows[0].keys(),lineterminator='\n')
    table.writeheader()
    table.writerows(rows)
PY
