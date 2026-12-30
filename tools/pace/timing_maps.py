"""Register annotated timing markers from FIA maps to the existing track.

Pixels are measured from the top left of a page scaled to 1200 px tall.
Point order is control line, two intermediates, speed trap. The numbered
corner triples only initialise a 4-parameter similarity fit. No telemetry
or lap prediction enters the fit and there is no piecewise distortion.
"""
import argparse
import csv
import json
from pathlib import Path
import subprocess

import cv2
import numpy as np
from reference_stats import text_reader
from telemetry import save_csv

ROOT = Path(__file__).resolve().parents[2]
MAPS = json.loads(Path(__file__).with_name("timing-maps.json").read_bytes())
KEYS = ("finish","int1","int2","trap")


def registrations(report):
    """One published map per era and layout, keyed like qualifying-curves."""
    with (report / "timing-maps.csv").open() as f:
        return {row["layout"] + ("-2026" if "26Loops" in row["source"] else ""): row
                for row in csv.DictReader(f)}


def finish_offset(ch, speed):
    """Nearest rising finish-speed crossing within 3 s on a flying lap.
    A feed's first timestamp need not correspond to the control line.
    This test has no access to the simulator's speed or line.
    """
    t=ch["time"]
    v=ch["speed"]
    candidates=np.flatnonzero((v[:-1]<=speed)&(v[1:]>speed))
    crossing=np.array([np.interp(speed,v[i:i+2],t[i:i+2]) for i in candidates])
    dt=(crossing+t[-1]/2)%t[-1]-t[-1]/2
    if not len(dt) or min(abs(dt))>3:
        raise ValueError("No support for control line registration")
    return dt[np.argmin(abs(dt))]


def wrapped(s, length):
    return (s+length/2)%length-length/2


def historic_phase(ch, lap, gates, length):
    """2018–19 have no reliable broadcast maps. Use the timed control
    line and reject a registration if the unseen intermediate speeds or
    positions disagree. The uncorrected feed can be off by two seconds.
    """
    dt=finish_offset(ch, lap["speed_fl"])
    t=ch["time"]
    splits=np.cumsum([0,lap["s1_ns"]*1e-9,lap["s2_ns"]*1e-9])
    gate_times=(splits+dt)%t[-1]
    station=np.interp(gate_times,t,ch["station"])
    reference=np.array([int(gates[k]) for k in KEYS[:3]])
    phase=wrapped(station[0]-reference[0],length)
    speed_error=np.interp(gate_times[1:],t,ch["speed"])-[lap["speed_i1"],lap["speed_i2"]]
    if max(abs(wrapped(station-phase-reference,length)))>40 or max(abs(speed_error))>6:
        raise ValueError(("Check historical timing alignment",lap["name"],dt,station-phase-reference,speed_error))
    return phase


def render(store,key,page,*,tsl=False):
    filename = store/(key+f"-p{page}-2400.png")
    if not filename.is_file():
        subprocess.run(["pdftoppm","-f",str(page),"-l",str(page),"-singlefile",
                        *(["-scale-to-y","2400","-scale-to-x","-1"] if tsl else ["-scale-to","2400"]),
                        "-png",store/(key+".pdf"),filename.with_suffix("")],
                       check=True)
    rgb = cv2.imread(str(filename))
    assert rgb.shape[0] == 2400
    if tsl:
        # Landscape sheet. Erode the 62 px-wide black line symmetrically,
        # which also removes thin timing markers and almost all labels.
        d = cv2.distanceTransform((rgb.max(axis=2)<70).astype(np.uint8),cv2.DIST_L2,5)
        return (d>26).astype(np.float32)
    # Neutral ink includes the track and its margins. Ignore coloured labels
    # and use the stripe nearest the current path in each normal section.
    return ((rgb.min(axis=2)>48)&(rgb.max(axis=2)<246)&
            (np.ptp(rgb,axis=2)<23)).astype(np.float32)


def project(row, road, ink):
    points = np.asarray(row["points"]).reshape(-1,2)
    anchors = np.asarray(row["anchors"]).reshape(-1,3)
    corners = {int(c["id"][1:]):c["apexM"] for c in road["corners"]}
    path = np.asarray(road["road"])
    xy = path[:,1] + 1j*path[:,2]
    mean = np.mean(xy)
    # North is up in local physical space. Screen y increases downwards.
    xy = (xy - mean).conjugate()
    world = np.interp([corners[i] for i in anchors[:,0]],path[:,0],xy)
    clicks = anchors[:,1]+1j*anchors[:,2]
    a,b = np.linalg.lstsq(np.column_stack([world,np.ones(len(world))]),clicks,rcond=None)[0]
    err = abs(a*world+b-clicks)/abs(a)
    if np.median(err)>60:
        raise ValueError((row["layout"],np.round(err)))
    z=xy[::4]
    dz=np.roll(z,-1)-np.roll(z,1)
    dz/=np.abs(dz)
    for radius in [28,18,13,10]:
        w=max(6,radius*abs(a))
        scan=np.arange(-round(2*w)*2,round(2*w)*2+1)*.5
        for _ in range(6):
            y=a*z+b
            normal=1j*dz*a/abs(a)
            p=y[:,None]+normal[:,None]*scan[None,:]
            mask=cv2.remap(ink,(p.real*2-.5).astype('f'),(p.imag*2-.5).astype('f'),cv2.INTER_LINEAR)
            weights=mask*np.exp(-.5*(scan/w)**2)
            total=weights.sum(axis=1)
            dx=(weights*scan).sum(axis=1)/np.maximum(1e-6,total)
            good=(total>1.5)&(total<26)
            # IRLS on normal displacement. The road has two degrees of
            # freedom in a and two in b. Longitudinal motion is unconstrained.
            gain=np.minimum(1,3/np.maximum(.01,abs(dx)))
            jac=np.column_stack([z,1j*z,np.ones_like(z),1j*np.ones_like(z)])
            jac=(jac*normal[:,None].conjugate()).real
            da,di,db,dj=np.linalg.lstsq((jac*gain[:,None])[good],(dx*gain)[good],rcond=None)[0]
            a+=da+1j*di
            b+=db+1j*dj
    projection=a*xy+b
    stations=[]
    offsets=[]
    for u,v in points:
        d=np.abs((u+1j*v)-projection)
        i=np.argmin(d)
        stations.append(round(path[i,0])%road["length"])
        offsets.append(d[i]/abs(a))
    length=road["length"]
    fl,i1,i2,trap=stations
    return dict(layout=row["layout"],mPerPixel=1/abs(a),fraction=good.mean(),
                medianNormalM=np.median(abs(dx[good]))/abs(a),
                p90NormalM=np.quantile(abs(dx[good]),.9)/abs(a),
                **dict(zip(KEYS,stations)),s1=(i1-fl)%length,s2=(i2-i1)%length,s3=(fl-i2)%length,
                **{k+"ResidualM":x for k,x in zip(KEYS,offsets)})


def sepang(work, report, sheets, read):
    source = "sepBook25"
    read(source)
    road = json.loads((work/"roads/sepang-gp-forward-road.json").read_bytes())
    ref = dict(layout="sepang-gp",points=[[895,621],[1282,586],[469,849],[595,621]],
               anchors=[[1,355,592],[2,446,548],[3,410,430],[4,848,198],[5,947,483],
                        [6,1114,420],[7,1333,663],[8,1278,746],[9,890,775],[10,955,843],
                        [11,884,1004],[12,676,827],[13,550,861],[14,430,772],[15,1197,647]])
    result = project(ref,road,render(sheets,source,2,tsl=True))
    assert result["fraction"]>.9 and result["p90NormalM"]<7 and result["finishResidualM"]<7
    # The same printed distances are in all three event books. The
    # drawing of I2 differs by ~107 m. Do not shift to fit lap times.
    measured = dict(finish=0,int1=2465,int2=4020,trap=363)
    length = road["length"]
    stations = {k:(result["finish"]+d)%length for k,d in measured.items()}
    output = dict(source=source,page=2,fromDiagram=result,printedDistancesM=measured,
                  stations=stations,disagreementM={k:result[k]-s for k,s in stations.items()})
    (report/"sepang-gates.json").write_text(json.dumps(output,indent=2)+"\n")


def run(work,report,sheets,fetch):
    read=text_reader(report,sheets,fetch)
    rows=[]
    for key,ref in MAPS.items():
        read(key)
        road=json.loads((work/"roads"/(ref["layout"]+"-forward-road.json")).read_bytes())
        result=project(ref,road,render(sheets,key,ref["page"]))
        assert result["fraction"] > .90 and result["p90NormalM"]<7, key
        assert max(result[k+"ResidualM"] for k in KEYS)<7, key
        rows.append(dict(source=key,page=ref["page"],**result))
        print(key,*(round(float(v),2) for v in list(result.values())[1:]),flush=True)
    save_csv(report/"timing-maps.csv",rows)
    sepang(work,report,sheets,read)


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=ROOT/"docs/pace")
    ap.add_argument("--sheets",type=Path)
    ap.add_argument("--fetch",action="store_true")
    args=ap.parse_args()
    run(args.workspace,args.report,args.sheets or args.workspace/"research",args.fetch)
