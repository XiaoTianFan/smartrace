"""Draw Yas comparisons from solved frames, public timing and onboard labels."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.lines import Line2D
from matplotlib.ticker import FuncFormatter

from compare import load_lap, records, reference, turning
from steering import observations
from telemetry import YAS

BG="#0C1219"
LINE="#263541"
INK="#EDF4F4"
MUTED="#B0BFC9"
LIVE="#D1F66D"
OLD="#FF9775"
FIELD="#64C5FF"
GRID="#293640"

plt.rcParams.update({
    "font.family":"DejaVu Sans","figure.facecolor":BG,"axes.facecolor":BG,
    "text.color":INK,"axes.labelcolor":MUTED,"xtick.color":MUTED,"ytick.color":MUTED,
    "axes.spines.top":False,"axes.spines.right":False,"axes.spines.left":False,
    "axes.spines.bottom":False,"axes.axisbelow":True,"font.size":11,
    "xtick.major.size":0,"ytick.major.size":0,"ytick.major.pad":10,
})


def stage(title,subtitle):
    fig=plt.figure(figsize=(14,9.8))
    def note(x,y,txt,**kwargs):
        fig.text(x,y,txt,va="top",**kwargs)
    note(.067,.957,"SMARTRACE     /     FORMULA",weight="bold",color=LIVE,size=12)
    note(.948,.957,"YAS MARINA     /     5.281 KM",ha="right",color=MUTED,size=11)
    note(.065,.904,title,weight="bold",size=26)
    note(.067,.851,subtitle,color=MUTED,size=12.5)
    return fig,note


def axis(fig,x,y,w,h,ylimits,ticks,unit,bounds=(0,5281),spacing=500,labels=False):
    ax=fig.add_axes((x,y,w,h))
    ax.set_ylim(*ylimits)
    ax.set_yticks(ticks)
    ax.set_xlim(*bounds)
    xt=np.arange(np.ceil(bounds[0]/spacing)*spacing,bounds[1]+.1,spacing)
    ax.set_xticks(xt)
    ax.grid(color=GRID,linewidth=.85,alpha=.9)
    ax.tick_params(labelbottom=labels,labelsize=10)
    if labels:
        ax.xaxis.set_major_formatter(FuncFormatter(lambda v,_:f"{v:,.0f}"))
    ax.text(0,1.04,unit,color=INK,size=11,va="bottom",weight="bold",transform=ax.transAxes)
    return ax


def key(fig,previous=True,y=.82):
    lines=[Line2D([0],[0],color=LIVE,lw=2.5,label="New default"),
           Line2D([0],[0],color=FIELD,lw=2.5,label="Q3 median"),
           Line2D([0],[0],color=FIELD,lw=9,alpha=.35,label="Q3 middle 50%")]
    if previous:lines.append(Line2D([0],[0],color=OLD,lw=1.8,ls="--",label="Previous release"))
    fig.legend(handles=lines,ncol=len(lines),loc="upper left",bbox_to_anchor=(.067,y),
               handlelength=2.4,columnspacing=2.6,fontsize=11,frameon=False,borderaxespad=0)


def band(ax,s,rows):
    lower,mid,upper=np.quantile(rows,[.25,.5,.75],axis=0)
    ax.fill_between(s,lower,upper,color=FIELD,alpha=.29,lw=0)
    ax.plot(s,mid,color=FIELD,lw=2.6)


def road_labels(ax,report,x,left,right,limits):
    """Show individual broad bands. Frame times are not precise GPS fixes."""
    for row in records(report/"onboards.csv"):
        d=float(row["stationM"])
        if row["clip"]!="yas25" or not limits[0]<=d<=limits[1]:
            continue
        l=np.interp(d,x,left)-1
        r=np.interp(d,x,right)-1
        label=row["lane"]
        lo,hi={"L":(.60*l,l),"l":(.18*l,l),"c":(-.45*r,.45*l),
               "r":(-r,-.18*r),"R":(-r,-.60*r)}[label]
        ax.vlines(d,lo,hi,colors=FIELD,lw=4.7,alpha=.86)


def save_chart(fig, report: Path, name: str, pdf_dir: Path | None):
    """Render either a compact web figure or a vector plate for the brief."""
    if pdf_dir is None:
        fig.savefig(report / (name + ".png"), dpi=145)
        return
    for label in fig.findobj(matplotlib.text.Text):
        label.set_text(label.get_text().replace("–", "-"))
    with matplotlib.rc_context({"pdf.fonttype": 42}):
        fig.savefig(pdf_dir / (name + ".pdf"))


def straight_plot(report,old,prior,pdf_dir):
    title="Where did the car run between T5 and T6?"
    fig,note=stage(title,
        "Signed position as a percentage of road half-width. Zero is the centre, negative is to the driver’s right.")
    samples=records(report/"sightlines.csv")
    points=records(report/"straight-plan.csv")
    alt="#D4A4FF"
    lines=[Line2D([],[],color=LIVE,lw=2.6,label="New default"),
           Line2D([],[],color=alt,lw=2.5,label="T5 bias at −20%"),
           Line2D([],[],color=OLD,lw=1.9,ls="--",label="Previous release"),
           Line2D([],[],color=FIELD,lw=0,marker="o",mfc=BG,mew=1.7,label="Onboard estimate")]
    fig.legend(handles=lines,ncol=len(lines),loc="upper left",bbox_to_anchor=(.067,.81),
               handlelength=2.4,columnspacing=2.5,fontsize=11,frameon=False,borderaxespad=0)
    r=np.asarray(prior["road"],float)
    left,right=(np.interp(old["s"],r[:,0],r[:,k]) for k in (4,5))
    before=100*(2*old["offset"]+right-left)/(left+right)
    for i,(key,lab) in enumerate([("yas23","Verstappen   /   2023"),("yas24","Norris   /   2024"),("yas25","Verstappen   /   2025")]):
        ax=axis(fig,.087,.59-i*.222,.851,.167,(-90,35),[25,0,-25,-50,-75],lab,
                bounds=(1500,2110),spacing=50,labels=i==2)
        ax.axhline(0,lw=.9,c=MUTED,alpha=.6,zorder=0)
        ax.plot(old["s"],before,c=OLD,lw=1.65,ls="--")
        for column,color in [("default",LIVE),("adjusted",alt)]:
            ax.plot([int(x["stationM"]) for x in points],[100*float(x[column]) for x in points],c=color,lw=2.25)
        group=[q for q in samples if q["clip"]==key and int(q["use"])]
        ax.errorbar([float(q["stationM"]) for q in group],[100*float(q["cameraFraction"]) for q in group],
                    xerr=20,yerr=[100*float(q["rollSensitivity"]) for q in group],
                    color=FIELD,marker="o",ms=5,mew=1.45,mfc=BG,ls="none",capsize=2,lw=1.1)
    note(.935,.097,"Study distance   /   m",color=INK,size=11,ha="right")
    note(.067,.095,"Whiskers show ±20 m of alignment and sensitivity to ±0.75° of camera roll.",color=MUTED,size=10.5)
    note(.067,.061,"The two track-edge stripes estimate the camera’s position. Mount offset, yaw and lens distortion add uncertainty.",color=MUTED,size=10.5)
    save_chart(fig, report, "yas-straight", pdf_dir)
    plt.close(fig)


def wheel_plot(report,stock,car,pdf_dir):
    fig,note=stage("How much steering did the corner take?",
        "Rotation in the camera image compared with the simulated steering wheel. Left turns are positive.")
    lines=[Line2D([],[],color=LIVE,lw=2.5,label="New default"),
           Line2D([],[],color=FIELD,lw=2.5,label="Norris   /   2024"),
           Line2D([],[],color="#DCADFE",lw=2.2,label="Verstappen   /   2025"),
           Line2D([],[],color=MUTED,lw=1.8,ls="--",label="Geometry alone")]
    fig.legend(handles=lines,ncol=len(lines),loc="upper left",bbox_to_anchor=(.067,.809),
               handlelength=2.4,columnspacing=2.6,fontsize=11,frameon=False,borderaxespad=0)
    data=observations(report)
    s=stock["s"]
    base=car["steeringRatio"]*np.degrees(np.arctan(stock["k"]*car["wheelbaseM"]))
    for i,(start,stop,label) in enumerate([
        (100,450,"T1    /    Opening left"),(1160,1510,"T5    /    Hairpin"),
        (2380,2730,"T6–7    /    Chicane"),(3430,3780,"T9    /    Banked left")]):
        x=.083+.46*(i%2)
        y=.519-.315*(i//2)
        ax=axis(fig,x,y,.395,.177,(-92,172),[-80,-40,0,40,80,120,160],label,(start,stop),50,True)
        ax.axhline(0,color=MUTED,lw=.85,alpha=.42)
        for p,tone in zip(("yas24","yas25"),(FIELD,"#DCADFE")):
            _,station,angle=data[p]
            mask=(station>=start)&(station<=stop)
            ax.plot(station[mask],angle[mask],color=tone,lw=1.5,alpha=.96)
        ax.plot(s,base,color=MUTED,lw=1.25,ls="--")
        ax.plot(s,stock["steer"],color=LIVE,lw=1.95)
    note(.067,.142,"Wheel rotation (°) by study distance (m)",color=INK,size=11,weight="bold")
    note(.067,.096,"Gaps mark obscured or ambiguous wheel features. A shared station can be off by tens of metres relative to a camera frame.",color=MUTED,size=10.5)
    note(.067,.065,"The two model curves use the same path and a 12:1 ratio. The default adds 0.2° per g of lateral acceleration at the road wheels.",color=MUTED,size=10.5)
    save_chart(fig, report, "yas-steering", pdf_dir)
    plt.close(fig)


def plan_plot(report,stock,old,road,pdf_dir):
    fig,note=stage("Where the extra width goes",
        "Plan views of four combinations. Each map keeps the road and the lines at the same scale within that panel.")
    lines=[Line2D([],[],color=LIVE,lw=2.5,label="New line"),
           Line2D([],[],color=OLD,lw=1.8,ls="--",label="Previous line"),
           Line2D([],[],color=MUTED,lw=1,label="Modelled asphalt edge"),
           Line2D([],[],color=LIVE,lw=0,marker=">",ms=8,label="Travel direction")]
    fig.legend(handles=lines,ncol=len(lines),loc="upper left",bbox_to_anchor=(.067,.817),
               handlelength=2.4,columnspacing=2.6,fontsize=11,frameon=False,borderaxespad=0)
    r=np.asarray(road["road"])
    for i,(start,stop,name,angle) in enumerate([
        (570,820,"T3    /    Fast right",-123),(2460,2650,"T6–7    /    Chicane",55),
        (3505,3710,"T9    /    Banked left",-95),(4140,4315,"T12    /    Right turn",-43)]):
        span=(r[:,0]>=start)&(r[:,0]<=stop)
        x=.067+.461*(i%2)
        y=.460-.327*(i//2)
        note(x,y+.267,name,color=INK,weight="bold",size=12)
        ax=fig.add_axes((x,y,.415,.226))
        ax.set_aspect("equal")
        ax.set_axis_off()
        a=r[span]
        rot=np.exp(1j*np.radians(angle))
        center=(a[:,1]+1j*a[:,2])*rot
        normal=(a[:,7]+1j*a[:,8])*rot
        left=center+a[:,4]*normal
        right=center-a[:,5]*normal
        area=np.r_[left,right[::-1]]
        ax.fill(area.real,area.imag,color="#25333E")
        for q in [left,right]:
            ax.plot(q.real,q.imag,color=MUTED,lw=1)
        for lap,tone,dash in [(old,OLD,"--"),(stock,LIVE,"-")]:
            p=(lap["x"][span]+1j*lap["y"][span])*rot
            assert np.max(abs(p-center-lap["offset"][span]*normal))<1e-6
            ax.plot(p.real,p.imag,lw=1.65,color=tone,linestyle=dash)
        for j in (12,len(p)-14):
            v=np.degrees(np.angle(p[j+2]-p[j-2]))
            ax.plot(p[j].real,p[j].imag,marker=(3,0,v-90),ms=11,c=LIVE)
        x0=area.real.min()
        y0=area.imag.min()-8
        ax.plot([x0,x0+20],[y0,y0],color=MUTED,lw=1,marker="|",ms=6)
        ax.text(x0+24,y0,"20 m",size=9,va="center",color=MUTED)
        ax.margins(x=.05,y=.035)
    note(.067,.082,"The two lines trace the centre of each car. Line thickness is illustrative. The edge follows the revised width model.",color=MUTED,size=10.5)
    note(.067,.054,"The previous and new centreline coordinates agree at all plotted stations. Neither curve is a recording of a real car.",color=MUTED,size=10.5)
    save_chart(fig, report, "yas-lines", pdf_dir)
    plt.close(fig)


def report(work,signals,report,previous,pdf_dir=None):
    path=f"{YAS}-forward-aeroFormula.json"
    stock=load_lap(work/"laps"/path)
    old=load_lap(previous/path)
    road=json.loads((work/"roads"/f"{YAS}-forward-road.json").read_bytes())
    car=json.loads((work/"vehicles.json").read_bytes())["aeroFormula"]
    prior=json.loads((previous/f"{YAS}-forward-road.json").read_bytes())
    straight_plot(report,old,prior,pdf_dir)
    wheel_plot(report,stock,car,pdf_dir)
    plan_plot(report,stock,old,road,pdf_dir)
    length=road["length"]
    laps=[reference(signals,report,YAS,y)[1] for y in (2023,2024,2025)]
    r={k:np.vstack([a[k] for a in laps]) for k in laps[0]}
    s=r["s"][0]
    assert r["speed"].shape==r["proxy"].shape and len(r["speed"])==18
    fig,note=stage("A complete lap against 18 qualifying runs",
                  "Six leading Q3 laps per year, 2023–25. The same distance scale applies to all four panels.")
    key(fig)
    ax=axis(fig,.088,.535,.855,.188,(10,365),[50,150,250,350],"Speed   /   km/h")
    for j in [1,5,6,9,12,16]:
        c=next(c for c in road["corners"] if c["id"]==f"T{j}")
        x=c["apexM"]
        ax.axvline(x,ymin=0,ymax=.94,color=MUTED,alpha=.32,ls=":",lw=1)
        ax.text(x,340,f"T{j}",ha="center",va="bottom",size=10,color=MUTED)
    ax.plot(old["s"],old["v"],color=OLD,ls="--",lw=1.6)
    band(ax,s,r["speed"])
    ax.plot(stock["s"],stock["v"],color=LIVE,lw=1.65)
    ax=axis(fig,.088,.375,.855,.103,(-8,8),[-6,0,6],"Geometric turn estimate   /   degrees, left positive")
    value=turning(stock,s,length)
    lo=min(value.min(),np.quantile(r["proxy"],.25,axis=0).min())
    hi=max(value.max(),np.quantile(r["proxy"],.75,axis=0).max())
    ax.set_ylim(min(-8,lo-.4),max(8,hi+.4))
    band(ax,s,r["proxy"])
    ax.plot(s,value,color=LIVE,lw=1.5)
    ax=axis(fig,.088,.234,.855,.086,(-8,108),[0,50,100],"Throttle   /   %")
    band(ax,s,r["throttle"])
    ax.plot(stock["s"],stock["th"],color=LIVE,lw=1.45)
    ax=axis(fig,.088,.126,.855,.053,(-.23,1.2),[0,1],"Brake switch",labels=True)
    ax.set_yticklabels(["Off","On"])
    band(ax,s,(r["brake"]>.5)*1.)
    ax.step(stock["s"],1.*(stock["br"]>1),where="post",color=LIVE,lw=1.3)
    note(.944,.086,"Study distance (m)",ha="right",color=MUTED,size=10)
    note(.067,.070,"Both turn estimates use a 3.6 m wheelbase and 15 m smoothing. OpenF1 supplies map positions and an on/off brake switch.",color=MUTED,size=10.5)
    note(.067,.045,"Source   /   OpenF1 qualifying sessions 9193, 9658 and 9835. SmartRace 2.0 physics and the previous published replay.",color=MUTED,size=10.5)
    save_chart(fig, report, "yas-lap", pdf_dir)
    plt.close(fig)

    fig,note=stage("The long straight into Turns 6 and 7",
                  "The simulated car reaches full speed, brakes into the chicane and changes sides on the exit.")
    key(fig)
    limits=(2220,2820)
    ax=axis(fig,.088,.504,.855,.218,(10,390),[50,150,250,350],"Speed   /   km/h",limits,50)
    ax.plot(old["s"],old["v"],color=OLD,ls="--",lw=1.65)
    band(ax,s,r["speed"])
    ax.plot(stock["s"],stock["v"],color=LIVE,lw=2.1)
    for q in (6,7):
        x=next(c for c in road["corners"] if c["id"]==f"T{q}")["apexM"]
        ax.axvline(x,color=MUTED,alpha=.4,ls="--",lw=1.1)
        ax.text(x,325,f"T{q}",ha="center",color=MUTED,backgroundcolor=BG)
    peak=stock["v"].argmax()
    assert limits[0]<stock["s"][peak]<limits[1]
    ax.scatter(stock["s"][peak],stock["v"][peak],s=35,color=LIVE,zorder=9)
    ax.annotate(f'{stock["v"][peak]:.1f} km/h',(stock["s"][peak],stock["v"][peak]),xytext=(-4,9),
                textcoords="offset points",weight="bold",color=LIVE,va="bottom",ha="right")
    ax=axis(fig,.088,.335,.855,.102,(-8,108),[0,50,100],"Throttle   /   %",limits,50)
    band(ax,s,r["throttle"])
    ax.plot(stock["s"],stock["th"],color=LIVE,lw=1.85)
    ax=axis(fig,.088,.14,.855,.125,(-7.2,7.2),[-6,0,6],"Position across the road   /   m from centre, left positive",limits,50,True)
    x=stock["s"]
    ax.fill_between(x,-stock["right"],stock["left"],color="#232C35",alpha=.68)
    ax.plot(x,stock["left"],color=MUTED,lw=1.1)
    ax.plot(x,-stock["right"],color=MUTED,lw=1.1)
    road_labels(ax,report,x,stock["left"],stock["right"],limits)
    ax.axhline(0,lw=.8,ls="--",color=MUTED,alpha=.5)
    ax.plot(old["s"],old["offset"],color=OLD,lw=1.55,ls="--")
    ax.fill_between(x,stock["offset"]-1,stock["offset"]+1,color=LIVE,alpha=.28,lw=0)
    ax.plot(x,stock["offset"],color=LIVE,lw=1.85)
    note(.944,.099,"Study distance (m)",ha="right",color=MUTED,size=10)
    note(.067,.073,"Blue ticks show broad lane bands read from Verstappen’s 2025 pole onboard. The green band spans the simulated car’s 2 m width.",color=MUTED,size=10.5)
    note(.067,.047,"The video cannot establish exact clearance. Speed and throttle bands include the same 18 leading Q3 laps from 2023–25.",color=MUTED,size=10.5)
    save_chart(fig, report, "yas-chicane", pdf_dir)
    plt.close(fig)


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=Path("docs/pace"))
    ap.add_argument("--previous",type=Path)
    ap.add_argument("--signals",type=Path)
    args=ap.parse_args()
    report(args.workspace,args.signals or args.workspace,args.report,args.previous or args.workspace/"previous")
