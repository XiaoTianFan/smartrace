"""Build the independent GT3 and Clio Cup V reference distributions.
No class times enter the search, vehicle definitions or Formula setup grid.
"""
import argparse
import csv
import json
from class_timing import attach

import numpy as np
from pull import ROOT, DATA, INDEX

PUBLIC=ROOT/'src/data'
REPORT=ROOT/'docs/pace/season26'


def run(compare=False,partial=False):
    records={}
    fields={}
    results=[]
    stats={}
    if compare:
        catalog=json.loads((PUBLIC/'optimized-setups.json').read_bytes())
        stats={r['id']:r for r in catalog['records']}
    for region in ('americas','asia','europe'):
        file=DATA/('class-'+region+'.json')
        if partial and not file.exists():continue
        for session in json.loads(file.read_bytes()):
            layout,kind=session['layout'],session['vehicle']
            assert kind in ('touringRWD','momentumFWD')
            key=layout+'/'+kind
            assert key not in records
            delta=session['lengthM']-INDEX[layout]['length']
            # The 19-turn Singapore route was published at 4,940 m in
            # 2023. The current FIA plan lists 4,927 m with the same turns.
            former=(key=='singapore-gp/touringRWD' and session['year']==2023 and delta==13)
            assert abs(delta)<=10 or former,(key,delta)
            fields[key]=session
            assert session['url'].startswith('https://') and session['page'] and session['note']
            cars,seconds=zip(*session['laps'])
            assert len(cars)==len(set(cars))>=3
            assert 68<min(seconds)<=max(seconds)<305
            q=np.percentile(seconds,[0,25,50,75,100])
            records[key]=dict(year=str(session['year']),group=session['group'],n=len(cars),
                lapS=q.round(3).tolist(),event=session['event'],url=session['url'])
            summary=dict(layout=layout,vehicle=kind,year=session['year'],session=session['group'],
               entries=len(cars),sheetLengthM=session['lengthM'],lengthDifferenceM=delta,
               bestS=q[0],q25S=q[1],medianS=q[2],q75S=q[3],lastS=q[4])
            if compare:
                record=stats[key+'/forward']
                # Report the same time as the stock replay. The independent
                # half-metre run is a resolution check, not the session clock.
                measured=record['optimizedTimeS']
                summary.update(defaultS=measured,denseS=record['validation']['optimizedTimeS'],
                    deltaS=measured-q[2],deltaPct=100*(measured/q[2]-1))
            results.append(summary)
    if not partial:
        attach(records,fields,ROOT/'qa/pace/laps' if compare else None,REPORT if compare else None)
    print('Class fields',len(records),'classified laps',sum(r['n'] for r in records.values()))
    (PUBLIC/'class-reference.json').write_text(json.dumps(records,indent=2,sort_keys=True,ensure_ascii=False)+'\n')
    if not compare:return
    with open(REPORT/'class-comparisons.csv','w',newline='') as f:
        out=csv.DictWriter(f,results[0],lineterminator='\n')
        out.writeheader()
        for r in sorted(results,key=lambda r:(r['vehicle'],r['layout'])):
            out.writerow({k:round(v,4) if isinstance(v,(float,np.floating)) else v for k,v in r.items()})
    for kind in ('touringRWD','momentumFWD'):
        part=[r for r in results if r['vehicle']==kind]
        print(kind,len(part),sum(r['entries'] for r in part),
            'mean absolute relative error',round(np.mean([abs(r['deltaPct']) for r in part]),3))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare',action='store_true')
    parser.add_argument('--partial',action='store_true',help=argparse.SUPPRESS)
    args=parser.parse_args()
    run(args.compare,args.partial)
