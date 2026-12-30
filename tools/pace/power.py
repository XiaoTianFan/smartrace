"""Sensitivity of the effective Formula power / resistance fit.

Rows from one qualifying lap are strongly correlated. Resample complete
laps within sessions. An independent 2025 group and a second extraction
including negative acceleration test how stable the estimates really are.
This file does not select a setup or provide any targets to the optimizer.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares

from telemetry import GROUPS, G, Feed, lap_channels, power_points, save_csv

MASS = 805
ROLLING = .014
K = .5 * 1.225


def uncensored(ch):
    """Sample full throttle on an open straight without filtering on dv/dt."""
    t=ch["time"]
    h=.32
    u=np.arange(h,t[-1]-h,.24)
    def at(tag, d=0):
        return np.interp(u+d,t,ch[tag])
    v=at("speed")/3.6
    a=(at("speed",h)-at("speed",-h))/(7.2*h)
    on=np.logical_and.reduce([(at("open",d)>.95)&(at("throttle",d)>=98) for d in (-h,0,h)])
    j=np.searchsorted(t,u)
    use=on & (v>200/3.6) & (t[j]-t[j-1]<.55)
    return np.c_[v[use],a[use]]


def residual(data,kw,area):
    v,a=data.T
    return (kw*1000/v-K*area*v*v)/MASS-ROLLING*G-a


def optimize(data):
    def fun(p):
        return residual(data,*p)
    return least_squares(fun,[620,1.28],loss="soft_l1",f_scale=.35).x


def bootstrap(groups,rng):
    # Repeated-measures spread conditional on these weekends, circuit mix,
    # assumed mass, open wing, soft-L1 loss and the broadcast sample rate.
    # No claims about unobserved weather, deployment or team-specific power.
    out=[]
    for _ in range(400):
        sample=[g[i] for g in groups for i in rng.integers(0,len(g),len(g))]
        out.append(optimize(np.vstack(sample)))
    return np.quantile(out,[.1,.9],axis=0)


def study(work,report,fetch):
    feed=Feed(work/"raw",fetch)
    rng=np.random.default_rng(9181)
    stock=json.loads((work/"vehicles.json").read_bytes())["aeroFormula"]
    # The fit measures net quadratic losses including downforce-dependent
    # rolling drag. Convert the simulator's CdA and ClA to the same units.
    kw=stock["wheelPowerKw"]
    area=stock["dragCoefficientAreaM2"]*(1-stock["straightDragReduction"])
    area+=stock["rollingResistanceCoefficient"]*stock["downforceCoefficientAreaM2"]*(1-stock["straightDownforceReduction"])
    datasets={}
    for key,(layout,year) in GROUPS.items():
        if year>=2026:
            continue
        length=json.loads((work/"roads"/f"{layout}-forward-road.json").read_bytes())["length"]
        group=[lap_channels(feed,lap,length) for lap in feed.selected(key)]
        datasets[(layout,year)] = {
            "positive":[power_points(lap)[0] for lap in group],
            "all":[uncensored(lap) for lap in group]
        }
    table=[]
    for extraction in ("positive","all"):
        series={key:d[extraction] for key,d in datasets.items()}
        train=[g for (layout,year),g in series.items() if year<2025]
        validation=[g for (layout,year),g in series.items() if year==2025]
        before=optimize(np.vstack([a for g in train for a in g]))
        def evaluate(layout,years,groups,interval=False):
            laps=[a for g in groups for a in g]
            data=np.vstack(laps)
            fitted=optimize(data)
            def mae(pair):
                return np.mean([np.mean(abs(residual(x,*pair))) for x in laps])
            spread=bootstrap(groups,rng) if interval else np.full((2,2),np.nan)
            table.append(dict(track=layout,years=years,filter=extraction,laps=len(laps),points=len(data),
                estimateKW=fitted[0],areaM2=fitted[1],
                p10KW=spread[0,0],p90KW=spread[1,0],p10Area=spread[0,1],p90Area=spread[1,1],
                stockKW=kw,stockAreaM2=area,stockMAE=mae((kw,area)),earlyFitMAE=mae(before),
                localFitMAE=mae(fitted)))
        evaluate("pooled","2023-24",train,True)
        evaluate("pooled","2025",validation,True)
        for (layout,year),events in series.items():
            evaluate(layout,year,[events])
    save_csv(report/"power.csv",table)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    parser.add_argument("--report",type=Path,default=Path("docs/pace"))
    parser.add_argument("--fetch",action="store_true")
    args=parser.parse_args()
    study(args.workspace,args.report,args.fetch)
