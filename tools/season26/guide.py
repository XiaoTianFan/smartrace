"""Build the downloadable circuit guide from the same laps shown in the app.

Run after the results and gallery steps. Only SmartRace renders are embedded.
References to official lap photography, videos and reports open the originals.
"""
from __future__ import annotations
import argparse
from pathlib import Path
import csv
from statistics import mean
from tempfile import TemporaryDirectory
from fontTools.ttLib import TTFont as FontSource
import numpy as np
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from scorecard import ROOT, APP, REPORT, read, duration, link, table, finish_link, strip_turn, brake_timing

W,H=640,896
M=36
SITE='https://smartrace.xiaotianfanx.com/'
SOURCE='https://github.com/XiaoTianFan/smartrace/blob/master/'
METHOD=SOURCE+'docs/pace/season26/'
NAVY='#101e26'
DEEP='#162c38'
MUTED='#495f6b'
FOG='#bacbd2'
LIME='#d7f451'
PALE='#f0f5f6'
PAPER='#ffffff'
RULE='#d6e2e6'
BLUE='#006197'
COPPER='#af450d'
SAND='#fee2cb'
FONT='Note'
BOLD='Bold'
DISPLAY='Barlow'
HEADING='Track'
DIGIT='Plex'
LABEL='PlexBold'
MARKS=['T9','T14','T9','T10','T13','T14','T11','T6','T10','T10',
       'T4','T8','T4','T12','T8','T13','T13','T1','T14','T13']


def fonts(work,system):
    for family,weight,name in [
        ('barlow-condensed',700,DISPLAY),('barlow-condensed',600,HEADING),
        ('ibm-plex-mono',400,DIGIT),('ibm-plex-mono',600,LABEL)
    ]:
        path=ROOT/'node_modules/@fontsource'/family/'files'/f'{family}-latin-{weight}-normal.woff'
        with FontSource(path,recalcTimestamp=False) as face:
            face.flavor=None
            face.save(work/(name+'.ttf'))
        pdfmetrics.registerFont(TTFont(name,str(work/(name+'.ttf'))))
    for name,weight in [(FONT,'Regular'),(BOLD,'Bold')]:
        pdfmetrics.registerFont(TTFont(name,str(system/f'NotoSans-{weight}.ttf')))


def norm(s):
    return str(s).replace('–','-').replace('‑','-').replace('’',"'").replace('−','-')


def size(s,f,z):
    return pdfmetrics.stringWidth(norm(s),f,z)


class Page:
    def __init__(self,c):
        self.c=c

    def box(self,x,y,w,h,color):
        self.c.setFillColor(HexColor(color))
        self.c.rect(x,H-y-h,w,h,fill=1,stroke=0)

    def dot(self,x,y,r,color):
        self.c.setFillColor(HexColor(color))
        self.c.circle(x,H-y,r,fill=1,stroke=0)

    def rule(self,x1,y1,x2,y2,color=RULE,lw=.7):
        self.c.setLineWidth(lw)
        self.c.setStrokeColor(HexColor(color))
        self.c.line(x1,H-y1,x2,H-y2)

    def path(self,x,y,color,width=1,fill=False):
        p=self.c.beginPath()
        for i,(u,v) in enumerate(zip(x,y)):
            if i==0:p.moveTo(u,H-v)
            else:p.lineTo(u,H-v)
        if fill:
            p.close()
            self.c.setFillColor(HexColor(color))
        self.c.setStrokeColor(HexColor(color))
        self.c.setLineWidth(width)
        self.c.setLineJoin(1)
        self.c.setLineCap(1)
        self.c.drawPath(p,fill=int(fill),stroke=int(not fill))

    def target(self,url,x,y,w,h):
        rect=(x,H-y-h,x+w,H-y)
        if url.startswith('#'):
            self.c.linkAbsolute('',url[1:],rect,thickness=0)
        else:
            assert url.startswith('https://'),url
            self.c.linkURL(url,rect,relative=0,thickness=0)

    def text(self,x,y,s,f=FONT,z=10,ink=NAVY,align='left',maxw=None,url=None):
        s=norm(s)
        width=size(s,f,z)
        if maxw and width>maxw:
            z*=maxw/width
            width=maxw
        if align=='right':x-=width
        if align=='center':x-=width/2
        assert x>=0 and x+width<W+1 and y<H and y-z>=0,(s,x,y,z)
        self.c.setFont(f,z)
        self.c.setFillColor(HexColor(ink))
        self.c.drawString(x,H-y,s)
        if url:self.target(url,x,y-z-2,width,z+6)

    def para(self,x,y,s,w,z=10,lead=14,ink=MUTED,f=FONT,lines=4):
        buf=''
        out=[]
        for token in norm(s).split():
            proposed=(buf+' '+token).strip()
            if size(proposed,f,z)>w:
                out.append(buf)
                buf=token
            else:buf=proposed
        out.append(buf)
        assert len(out)<=lines,(s,len(out))
        for i,row in enumerate(out):self.text(x,y+i*lead,row,f,z,ink)
        return y+(len(out)-1)*lead

    def chapter(self,key,title,section):
        c=self.c
        c.bookmarkPage(key)
        c.addOutlineEntry(norm(title),key)
        c.setLineCap(0)
        self.box(0,0,W,6,LIME)
        self.text(M,31,'SMARTRACE',DISPLAY,17,NAVY,url=SITE)
        self.text(M+88,30,section,LABEL,9,MUTED)
        self.text(W-M,30,'CIRCUIT INDEX  /  02',LABEL,9,BLUE,'right',url='#index')
        self.rule(M,H-41,W-M,H-41)
        self.text(M,H-21,'REPLAYS  /  SMARTRACE.XIAOTIANFANX.COM',LABEL,8.6,BLUE,url=SITE)
        self.text(W/2+45,H-21,'METHOD & SOURCES',LABEL,8.6,BLUE,url='#notes')
        self.text(W-M,H-21,'%02d   /   28'%c.getPageNumber(),DIGIT,9,MUTED,'right')

    def picture(self,file,x,y,w,h,url):
        self.c.drawImage(str(file),x,H-y-h,width=w,height=h)
        self.target(url,x,y,w,h)


def route(p,t,turn,x,y,w,h):
    # Preserve north, relative length and aspect. Locate the highlighted
    # section by a physical station along the centre, including wraparound.
    samples=t['centerline']
    u,X,Y=np.array([(q['u'],q['x'],q['y']) for q in samples]).T
    ratio=min((w-38)/np.ptp(X),(h-38)/np.ptp(Y))
    vx=x+.5*w+(X-(np.min(X)+.5*np.ptp(X)))*ratio
    vy=y+.5*h-(Y-(np.min(Y)+.5*np.ptp(Y)))*ratio
    p.box(x,y,w,h,NAVY)
    p.path(np.r_[vx,vx[0]],np.r_[vy,vy[0]],PAPER,2.65)
    c=next(q for q in t['corners'] if q['id']==turn)
    at=c['apexU']
    ix=np.argmin(abs(u-at))
    near=np.flatnonzero(abs((u-at+.5)%1-.5)*t['lengthM']<85)
    if len(near)>1:
        ids=near[np.argsort((u[near]-at+.5)%1)]
        p.path(vx[ids],vy[ids],LIME,4.2)
    p.dot(vx[0],vy[0],5.3,NAVY)
    p.dot(vx[0],vy[0],3.35,'#64caff')
    p.dot(vx[ix],vy[ix],5.1,NAVY)
    p.dot(vx[ix],vy[ix],3.6,LIME)
    p.dot(x+12,y+h-11,2.8,'#64caff')
    p.text(x+20,y+h-8,'TIMING LINE',LABEL,8,FOG)
    p.dot(x+w-49,y+h-11,2.8,LIME)
    p.text(x+w-41,y+h-8,turn,LABEL,8.6,LIME)
    return c

def charts(p,track,corner,lap,band,clips):
    n=track['lengthM']
    m=len(band['speed'][1])
    station=(np.arange(m)[:,None]+(np.arange(20)-9.5)/20)*n/m
    average=lambda v:np.interp(station,lap[:,0],v,period=n).mean(axis=1)
    left=M+68
    w=W-M-left
    for at,ink,name in [(M,BLUE,'Replay'),(M+85,COPPER,'Q3 median'),(M+188,SAND,'Middle 50%')]:
        if ink==SAND:p.box(at,395,15,8,SAND)
        else:p.rule(at,399,at+15,399,ink,1.7)
        p.text(at+21,402,name,BOLD,9,MUTED)
    p.text(W-M,402,'LAP DISTANCE  /  KM',LABEL,8.7,MUTED,'right')
    ticks=np.arange(0,n-180,1000)
    axis=left+w*ticks/n
    sx=left+w*np.arange(m+1)/m
    marker=left+w*corner['apexU']
    for title,unit,field,sim,top,height,cap in [
        ('Speed','km/h','speed',average(lap[:,7]),419,93,360),
        ('Throttle','0 - 100%','throttle',average(lap[:,8]),525,38,100),
        ('Brake','0 - 100%','braking',average(100.*(lap[:,9]>1)),576,38,100)
    ]:
        y=lambda a:top+height*(1-np.r_[a,a[0]]/cap)
        q1,med,q3=band[field]
        p.box(left,top,w,height,PALE)
        p.text(M,top+11,title,BOLD,10.1)
        p.text(M,top+24,unit,DIGIT,8.4,MUTED)
        for xi in axis[1:]:p.rule(xi,top,xi,top+height)
        if field=='speed':
            for v in (100,200,300):
                ytick=top+height*(1-v/cap)
                p.rule(left,ytick,left+w,ytick,'#cedee4')
                p.text(left-4,ytick+3,v,DIGIT,8,MUTED,'right')
        p.path(np.r_[sx,sx[::-1]],np.r_[y(q1),y(q3)[::-1]],SAND,fill=True)
        p.path(sx,y(med),COPPER,1.33 if field=='speed' else .96)
        p.path(sx,y(sim),BLUE,1.24 if field=='speed' else .94)
        p.rule(marker,top-2,marker,top+height+1,NAVY,.62)
    p.text(marker,416,corner['id'],LABEL,8.3,NAVY,'center')
    for xi,tick in zip(axis,ticks):
        if xi>left+w-37:continue
        p.text(xi,628,tick//1000,DIGIT,8.6,MUTED,'center')
    p.text(left+w,628,'%.3f'%(n/1000),DIGIT,8.6,MUTED,'right')
    p.text(M,648,'Brake shows the share of each distance bin spent braking. The thin marker locates the highlighted turn.',FONT,9.2,MUTED)
    p.rule(M,659,W-M,659)
    turn=corner['id']
    cname=corner['label']
    hand=corner['handedness'].upper()
    label=turn if turn==cname else turn+'   '+cname
    p.text(M,684,label,HEADING,20,NAVY,maxw=240)
    p.text(M+256,683,'%s   /   %s M'%(hand,round(corner['apexU']*n)),LABEL,9.2,MUTED)
    p.text(W-M,683,'LINE AT THE CORNER',LABEL,9.2,MUTED,'right')
    apex=corner['apexU']*n
    start=max(0,min(n-440,apex-220))
    end=start+440
    lw=311
    x0=M+38
    x=lambda at:x0+lw*(at-start)/(end-start)
    y=lambda pct:727-26*pct
    p.box(x0,y(1),lw,52,PALE)
    p.rule(x0,727,x0+lw,727,'#b2c9d1')
    p.rule(x(apex),699,x(apex),755,NAVY,.7)
    p.text(M,708,'LEFT',LABEL,8.6,MUTED)
    p.text(M,753,'RIGHT',LABEL,8.6,MUTED)
    depth=lap[:,4]/(np.where(lap[:,4]>=0,lap[:,16],lap[:,17])-.5*lap[:,18])
    at=np.linspace(start,end,240)
    p.path(x(at),y(np.interp(at,lap[:,0],depth,period=n)),BLUE,1.35)
    film=next((v for v in clips if v['role']=='check'),clips[0])
    for s,side,_ in film['points']:
        if start<=s<=end:
            p.dot(x(s),y(.43*side),3.3,PAPER)
            p.dot(x(s),y(.43*side),2.5,COPPER)
    for xx,d in [(x0,start),(x0+lw,end)]:
        p.text(xx,766,f'{round(d)} m',DIGIT,8,MUTED,'center')
    tag='Check' if film['role']=='check' else 'Guide'
    tx=M+372
    p.text(tx,707,'Orange dots',BOLD,9.7,COPPER)
    p.text(tx+69,707,'%s  /  %s %s'%(tag,film['driver'],film['year']),LABEL,9,BLUE,url=film['url'])
    p.para(tx,721,"Each dot shows a lane band seen on film. Blue shows the model's use of the available width.",190,9.1,12,lines=3)
    p.text(tx,765,'OPEN GUIDE  /  %s %s'%(clips[0]['driver'],clips[0]['year']),LABEL,8.8,BLUE,url=clips[0]['url'])
    p.rule(M,779,W-M,779)


def class_times(p,key,records):
    p.text(M,803,'Watch a lap',HEADING,18)
    p.text(M,822,'Select a time',FONT,9.5,MUTED)
    p.text(M+114,818,'FORWARD',LABEL,8.7,MUTED)
    p.text(M+114,838,'REVERSE',LABEL,8.7,MUTED)
    for i,(car,title) in enumerate([('aeroFormula','Formula'),('touringRWD','GT3'),('momentumFWD','Cup')]):
        x=M+244+118*i
        p.text(x,799,title,BOLD,10,NAVY,'center')
        for j,d in enumerate(['forward','reverse']):
            rec=records.get(key+'/'+car+'/'+d)
            if rec:
                p.text(x,818+j*20,duration(rec['optimizedTimeS']),LABEL,11.1,BLUE,'center',
                       url=link(key,car,'driver',dir=d))


def page_track(doc,i,t,turn):
    p=Page(doc.c)
    key=t['id']
    country=t['country']
    name=t['shortName']
    ref=doc.field[key+'/aeroFormula']
    info=doc.summaries[key]
    gallery=doc.gallery[key]
    view=gallery.get('cover','driver')
    at=gallery['chase' if view=='chase' else 'driver']
    clips=doc.clips[key]
    n=t['lengthM']
    q=key+('-2026' if ref.get('newGeneration') else '')
    band=doc.bands[q]
    lap=np.array(read(doc.laps/(key+'-forward-aeroFormula.json'))['data'])
    p.chapter(key,name,'TRACK   %02d    /    %s'%(i,country.upper()))
    p.text(M,77,name.upper(),DISPLAY,44,maxw=360)
    p.text(W-M,58,'%.3f KM    /    %02d TURNS'%(n/1000,doc.index[key]['turns']),LABEL,10.2,MUTED,'right')
    p.text(W-M,76,'DRY Q3   /   %s    /    %s LAPS'%(ref['year'],ref['n']),LABEL,9.6,MUTED,'right')
    p.picture(doc.image(key),M,93,304,171,link(key,view=view,at=at))
    corner=route(p,t,turn,M+314,93,254,171)
    p.target(link(key,view='map',at=round(corner['apexU']*n)),M+314,93,254,171)
    p.text(M,281,gallery['title'],BOLD,10.3)
    p.para(M+127,281,gallery['caption'],441,9.7,13.2,MUTED,lines=2)
    p.rule(M,306,W-M,306)
    vals=[
        ('FORMULA',duration(info['lapS']),BLUE),
        ('FIELD MEDIAN',duration(info['fieldS']),COPPER),
        ('GAP TO MEDIAN','%+.3f s'%float(info['deltaMedianS']),BLUE),
        ('PEAKS IN KM/H','%.0f / %.0f'%(float(info['peakKph']),float(info['fieldPeakKph'])),NAVY)]
    for j,(lbl,s,c) in enumerate(vals):
        x=M+144*j
        p.text(x,325,lbl,LABEL,9.1,MUTED)
        p.text(x,351,s,DISPLAY,26.5,c)
        if j in (0,2):
            p.target(finish_link(t) if j==2 else link(key,view='driver'),x,311,133,46)
    if ref.get('newGeneration'):
        hint='The 2026 field ran under different rules. This replay uses the earlier Formula car.'
    else:
        hint='Mean absolute speed gap   %.1f km/h       Throttle gap   %.1f points       Brake gap   %.1f points'%(
            float(info['speedMAEkph']),float(info['throttleMAEpoints']),float(info['brakeDisagreePct']))
    p.text(M,371,hint,FONT,10.1,MUTED,maxw=565)
    p.rule(M,383,W-M,383)
    charts(p,t,corner,lap,band,clips)
    class_times(p,key,doc.records)
    doc.c.showPage()

def cover(doc):
    p=Page(doc.c)
    c=doc.c
    c.bookmarkPage('cover')
    c.addOutlineEntry('Grand Prix circuits','cover')
    p.box(0,0,W,H,NAVY)
    p.box(0,0,W,7,LIME)
    p.text(M,52,'SMARTRACE',DISPLAY,30,PAPER,url=SITE)
    p.text(W-M,48,'CIRCUIT GUIDE    /    2025 + 2026',LABEL,11,LIME,'right')
    p.rule(M,71,W-M,71,'#49636d')
    p.text(M-2,155,'GRAND PRIX CIRCUITS',DISPLAY,78,PAPER,maxw=W-2*M)
    p.text(M,196,'How closely does the simulator follow a qualifying lap?',HEADING,27,LIME,maxw=560)
    shot='shanghai-gp'
    p.picture(doc.image(shot),0,232,W,360,link(shot,view='chase',at=doc.gallery[shot]['chase']))
    p.text(M,618,'SHANGHAI   /   BACK STRAIGHT',LABEL,10,FOG)
    p.text(W-M,618,'WATCH THE REPLAY  >',LABEL,10,LIME,'right',url=link(shot,view='chase',at=doc.gallery[shot]['chase']))
    p.para(M,668,'Explore the 20 additions to SmartRace. Follow the racing line through each circuit, then compare speed, braking and throttle with qualifying data at the same point on the road.',555,14.7,21,PAPER,lines=4)
    p.rule(M,747,W-M,747,'#49636d')
    for j,(n,name) in enumerate([('101.808','KM OF ROAD'),('39','ONBOARD LAPS'),('120','SIMULATED LINES')]):
        at=M+j*198
        p.text(at,798,n,DISPLAY,42,PAPER)
        p.text(at,819,name,LABEL,10.5,FOG)
    p.text(M,865,'OPEN CIRCUIT INDEX  >',LABEL,11.5,LIME,url='#index')
    p.text(W-M,865,'METHOD & SOURCES  >',LABEL,11.5,LIME,'right',url='#notes')
    c.showPage()


def directory(doc):
    p=Page(doc.c)
    p.chapter('index','Circuit index','REPLAYS   /   QUALIFYING')
    p.text(M,83,'CIRCUIT INDEX',DISPLAY,46)
    p.para(M,110,'Select a circuit for its telemetry, a model time for the replay or a gap for the time chart. Each gap is the simulated lap minus the dry qualifying median for the years shown.',557,11.1,16)
    p.box(M,151,568,27,NAVY)
    for x,txt in [(45,'PAGE'),(80,'CIRCUIT'),(305,'SEASONS'),(345,'LAPS'),(429,'MODEL'),(513,'MEDIAN'),(594,'GAP (S)')]:
        p.text(x,169,txt,LABEL,8.9,PAPER,'left' if x<=80 else 'right')
    for i,t in enumerate(doc.tracks):
        key=t['id']
        r=doc.summaries[key]
        y=178+i*29
        if i%2==0:p.box(M,y,568,29,PALE)
        p.text(45,y+19,'%02d'%(i+3),DIGIT,10,MUTED)
        p.text(80,y+19,t['shortName'],BOLD,11.1,BLUE,maxw=149)
        p.target('#'+key,40,y,197,29)
        p.text(305,y+19,r['sample']+('*' if key=='madrid-gp' else ''),DIGIT,10,MUTED,'right')
        p.text(345,y+19,r['n'],DIGIT,10,MUTED,'right')
        p.text(429,y+19,duration(r['lapS']),LABEL,10.5,BLUE,'right',url=link(key,view='driver'))
        p.text(513,y+19,duration(r['fieldS']),DIGIT,10.5,NAVY,'right')
        p.text(594,y+19,'%+.3f'%float(r['deltaMedianS']),LABEL,10.5,BLUE,'right')
        p.target(finish_link(t),519,y,83,29)
    p.rule(M,759,W-M,759)
    p.para(M,780,'* Madrid hosted its first event in 2026. Different car regulations make its lap a separate comparison. The other rows use available 2024 and 2025 dry Q3 laps.',558,10.2,14.5)
    for x,s,target in [(M,'23  /  RESULTS','results'),(139,'24  /  Q2 CHECK','consistency'),
                        (254,'25  /  BRAKING','chicane'),(372,'26  /  GT3 & CUP','gt'),
                        (507,'27  /  BANKING','banking')]:
        p.text(x,834,s,LABEL,10,BLUE,url='#'+target)
    doc.c.showPage()


def evidence(doc):
    p=Page(doc.c)
    p.chapter('results','Results and limitations','VALIDATION')
    p.text(M,81,'WHERE THE LAPS DIFFER',DISPLAY,43)
    p.para(M,111,'A close lap time can hide a missed braking point or a corner taken in a different gear. Three checks separate the effects of car setup, line choice and local speed.',551,11.5,17)
    rows=[r for r in doc.summaries.values() if r['track']!='madrid-gp']
    number=lambda col:mean(abs(float(r[col])) for r in rows)
    p.box(M,151,568,78,NAVY)
    for i,(value,label) in enumerate([('%.2f s'%number('deltaMedianS'),'LAP TIME'),('%.1f km/h'%number('speedMAEkph'),'SPEED ALONG THE LAP'),('%.1f km/h'%mean(abs(float(r['peakKph'])-float(r['fieldPeakKph'])) for r in rows),'PEAK SPEED')]):
        p.text(51+182*i,193,value,DISPLAY,30,PAPER)
        p.text(51+182*i,214,label,LABEL,9.5,LIME)
    p.text(M,249,'Mean absolute gaps to the dry Q3 medians, with one vote per comparable circuit.',FONT,10.3,MUTED)
    sessions=[s for s in table('annual-checks') if s['role']=='comparison']
    p.text(M,290,'01    How well does the setup travel across seasons?',HEADING,21)
    def comparison(year):
        rows=[r for r in sessions if r['year']==year]
        before,after=[mean(abs(float(r[k])) for r in rows) for k in ('initialDeltaS','selectedDeltaS')]
        return f'{before:.2f} to {after:.2f} s in {len(rows)} meetings from {year}'
    q2=next(row for row in table('q2-paired') if row['unit']=='s')
    p.para(M,313,f"Mean lap error changed from {comparison('2023')} and from {comparison('2025')}. "
        "We used 2023 speeds to compare weighting methods. "
        f"In {q2['events']} Q2 sessions excluded from the search, mean error changed from "
        f"{float(q2['initial']):.2f} to {float(q2['final']):.2f} s. Q2 and Q3 share weekends and timing corrections.",556,10.8,15.5)
    p.text(M,398,'02    Do the cars use the same part of the road?',HEADING,21)
    examples=table('line-observations')
    for j,(model,descr) in enumerate([('time','Time search'),('strong-guidance','With lane guidance'),('selected','Published replay')]):
        matched=[row for row in examples if row['role']=='check' and row['scenario']==model]
        frac=sum(int(r['matches']) for r in matched)/sum(int(r['labels']) for r in matched)
        y=421+j*27
        p.text(M,y+11,descr,BOLD,10.4)
        p.box(175,y,360,13,PALE)
        p.box(175,y,360*frac,13,[MUTED,BLUE,NAVY][j])
        p.text(W-M,y+11,'%.1f%%'%(100*frac),LABEL,10.6,NAVY,'right')
    p.para(M,517,'The second film at each of 19 circuits checks broad lane choices. The time and guidance runs share smoothing settings. The final replay also goes through line refinement and clearance checks. Consecutive camera observations are correlated.',556,10.8,15.5)
    p.text(M,596,'03    Which corners deserve a closer look?',HEADING,21)
    turns=sorted(doc.corners,key=lambda q:-float(q['speedMAEkph']))
    seen=set()
    for r in turns:
        key=r['track']
        if key in seen or key=='madrid-gp':continue
        y=617+len(seen)*25
        seen.add(key)
        t=next(t for t in doc.tracks if t['id']==key)
        p.rule(M,y,W-M,y)
        p.text(M,y+17,t['shortName']+'   /   '+r['turn'],BOLD,10.5,BLUE,url=link(key,view='map',at=round(float(r['apexM'])),panel='pace',turn=r['turn'],channel='speed'))
        p.text(345,y+17,'%.0f m'%float(r['apexM']),DIGIT,10,MUTED,'right')
        p.text(W-M,y+17,'%.1f km/h mean absolute gap'%float(r['speedMAEkph']),DIGIT,10,NAVY,'right')
        if len(seen)==4:break
    p.para(M,742,'Each row is the highest speed error in the marked turn window for one of the four most affected venues. The comparison samples both laps at fixed distances. Small timing or map offsets have the largest effect under heavy braking.',553,10.8,15.5)
    p.text(M,828,'DOWNLOAD ALL CORNERS   /   CSV',LABEL,10.6,BLUE,url=SITE+'optimization/Grand-Prix-corners.csv')
    p.text(W-M,828,'SEE ALL CHECKS   /   GITHUB',LABEL,10.6,BLUE,'right',url=METHOD+'results.md')
    doc.c.showPage()

def pace_checks(doc):
    p=Page(doc.c)
    p.chapter('consistency','Pace and accuracy','VALIDATION')
    p.text(M,81,'PACE AND ACCURACY',DISPLAY,43)
    runs=[r for r in table('q2-stages') if r['era']=='reference']
    tests=[('standard','Standard car on the pilot line'),('weather','Local air density'),
        ('pooled','Local air and common grip and aero'),('venue','Local air and circuit setup'),
        ('resolved','Circuit setup and re-optimized line')]
    sample={name:[r for r in runs if r['method']==name] for name,_ in tests}
    meetings=len(sample['resolved'])
    p.para(M,111,f"Each of the {meetings} qualifying weekends from 2023–25 has one vote. These Q2 laps stayed out of the search. Some drivers also appear in Q3, and the two sessions share a clock correction.",551,11.5,17)
    p.text(M,176,'01    Which changes brought the car closer to Q2?',HEADING,21)
    p.box(M,194,W-2*M,25,NAVY)
    cols=[(385,'LAP  /  S'),(493,'SPEED  /  KM/H'),(W-M-9,'PEAK  /  KM/H')]
    p.text(M+9,210,'MEAN ABSOLUTE ERROR',LABEL,9.2,LIME)
    for x,col in cols:p.text(x,210,col,LABEL,9.2,PAPER,'right')
    for j,(name,label) in enumerate(tests):
        y=219+25*j
        if j==4:p.box(M,y,W-2*M,25,PALE)
        p.text(M+9,y+16,label,BOLD if j==4 else FONT,10.6,NAVY,maxw=264)
        for (x,_),k in zip(cols,('deltaS','speedMAE','peakDeltaKph')):
            error=mean(abs(float(r[k])) for r in sample[name])
            p.text(x,y+16,f"{error:.3f}" if k=='deltaS' else f"{error:.2f}",LABEL if j==4 else DIGIT,10.3,NAVY,'right')
        p.rule(M,y+25,W-M,y+25)
    frozen={r['session']:r for r in sample['venue']}
    savings={}
    closer=0
    for r in sample['resolved']:
        prior=frozen[r['session']]
        savings[r['layout']]=float(prior['simS'])-float(r['simS'])
        closer+=abs(float(r['deltaS']))<abs(float(prior['deltaS']))
    p.para(M,369,f"The first four rows use the same pilot line with camera guidance and wing zones. "
        f"Solving the line again changed the mean lap time by {-mean(savings.values()):+.3f} s per circuit. "
        f"It put the car closer to the Q2 median at {closer} of {meetings} meetings. "
        "The aim is a quick, feasible lap, so the car can move ahead of the field.",556,10.8,15.5)
    p.text(M,456,'02    What if the camera is ten metres out of step?',HEADING,21)
    labels=table('lane-sensitivity')
    def score(stage,offset,k='matches'):
        rows=[r for r in labels if r['stage']==stage and int(r['shiftM'])==offset]
        assert len(rows)==19
        return 100*sum(int(r[k]) for r in rows)/sum(int(r['labels']) for r in rows)
    p.text(M,483,'WITHIN LANE TOLERANCE',LABEL,9.5,MUTED)
    series=[('time',COPPER,323,'Time search'),('strong-guidance',BLUE,451,'Strong lane guidance')]
    for _,color,x,title in series:
        p.rule(x,479,x+18,479,color,2)
        p.dot(x+9,479,2.5,color)
        p.text(x+24,483,title,BOLD,10,color)
    xs=[-30,-10,0,10,30]
    x=lambda u:85+(u+30)*8.27
    y=lambda v:657-(v-40)*3.35
    for v in range(40,91,10):
        p.rule(82,y(v),586,y(v),RULE,.5)
        p.text(73,y(v)+3,f'{v}%',DIGIT,9,MUTED,'right')
    for u in xs:
        p.text(x(u),677,f'{u:+d} m' if u else '0 m',LABEL,9.5,MUTED,'center')
    for name,color,_,_ in series:
        values=[score(name,u) for u in xs]
        assert min(values)>40 and max(values)<90
        p.path([x(u) for u in xs],[y(v) for v in values],color,2)
        for u,v in zip(xs,values):p.dot(x(u),y(v),3.25,color)
    p.para(M,709,"We moved every check frame by the same distance along the lap and kept the lines fixed. The two searches use the same smoothing. One starts from the other. The lane tolerances overlap because a cockpit view can leave the exact lateral position unclear.",552,10.8,15.5)
    p.para(M,766,f"The final replay passes the broad tolerance on {score('selected',0):.1f}% of check frames. With five separate bands and boundaries at 30% and 60% of the usable half-width, it lands in the same band on {score('selected',0,'bins'):.1f}%.",552,10.8,15.5)
    p.text(M,830,'Q2 CHECKS   /   CSV',LABEL,10.6,BLUE,url=SITE+'optimization/Grand-Prix-Q2.csv')
    p.text(255,830,'LANE TEST   /   DATA',LABEL,10.6,BLUE,url=METHOD+'lane-sensitivity.csv')
    p.text(W-M,830,'FULL RESULTS   /   GITHUB',LABEL,10.6,BLUE,'right',url=METHOD+'results.md')
    doc.c.showPage()


def chicane(doc):
    p=Page(doc.c)
    p.chapter('chicane','A stop across two turns','LAS VEGAS    /    T14 - T15')
    p.text(M,81,'A STOP ACROSS TWO TURNS',DISPLAY,43)
    root=ROOT/'qa/pace'
    reference=read(root/'drivers/las-vegas-2024.json')
    packet='las-vegas-gp-forward-aeroFormula.json'
    base=read(doc.preview/'final7'/packet if doc.preview else doc.laps/packet)
    fit=read(doc.preview/'vegas-fit12.json' if doc.preview else root/'fits/2024-RUS'/packet)
    assert reference['driver']=='RUS' and reference['year']==2024
    turn=strip_turn(reference['stops'])
    rec=reference['stops'][turn]
    key='las-vegas-gp'
    track=next(t for t in doc.tracks if t['id']==key)
    apices={c['id']:c['apexU']*track['lengthM'] for c in track['corners']}
    check=next(r for r in read(APP/'onboard-sections.json')[key] if r['role']=='check')
    assert check['driver']=='LEC' and check['year']==2023
    other=strip_turn(check['stops'])
    p.para(M,111,"George Russell’s 2024 pole lap reaches a left-right chicane at the end of the Strip. "
        "Compare his qualifying data with the default line and a second simulation using turn settings fitted to his lap.",
        W-2*M,11.8,16,lines=3)
    colors=[NAVY,BLUE,COPPER]
    titles=['Russell 2024','Default line','Russell fit']
    ref=np.asarray(reference['trace'])
    raw=[np.asarray(d['data']) for d in (base,fit)]
    profiles=[(5*np.arange(len(ref)),ref[:,0],ref[:,2]>.5)]+[(v[:,0],v[:,7],v[:,9]>1) for v in raw]
    lo,hi=5000,5400
    x=lambda metres:120+(metres-lo)/(hi-lo)*461
    y=lambda kmh:368-(kmh-50)*.55
    for h,title,color in zip((135,300,462),titles,colors):
        p.rule(h,169,h+22,169,color,2.5)
        p.text(h+29,173,title,BOLD,11,color)
    p.text(M,194,'KM/H',LABEL,10,MUTED)
    for v in [50,100,150,200,250,300,350]:
        p.rule(x(lo),y(v),x(hi),y(v))
        p.text(106,y(v)+3,v,DIGIT,10,MUTED,'right')
    for label in ('T14','T15','T16'):
        n=apices[label]
        p.rule(x(n),y(350),x(n),y(50),FOG,.65)
        p.text(x(n),y(350)-9,label,LABEL,9,MUTED,'center')
    for s in range(lo,hi+1,100):
        p.text(x(s),389,f'{s:,} m',DIGIT,10,MUTED,'center')
    p.text(M,416,'BRAKE ACTIVE',LABEL,10,MUTED)
    rows=[]
    for j,((stations,speed,signal),title,color) in enumerate(zip(profiles,titles,colors)):
        keep=(stations>=lo)&(stations<=hi)
        p.path(x(stations[keep]),y(speed[keep]),color,2.1 if j==0 else 1.8)
        v=436+17*j
        p.text(M,v,title,BOLD,10.1,color)
        p.box(x(lo),v-7,x(hi)-x(lo),7,PALE)
        on=keep&signal
        edges=np.diff(np.r_[0,on.astype(int),0])
        for a,b in zip(np.flatnonzero(edges==1),np.flatnonzero(edges==-1)):
            p.box(x(stations[a]),v-7,x(min(hi,stations[b]))-x(stations[a]),7,color)
        seconds=[reference['time'],base['time'],fit['time']][j]
        rows.append((title,seconds,rec['onset'] if j==0 else stations[on].min(),
                     rec['minKph'] if j==0 else speed[keep].min()))
    if not doc.preview:
        saved={r['scenario']:r for r in table('stop-matches')
               if r['track']==key and r['driver']=='RUS' and r['year']=='2024' and r['reference']==turn}
        assert set(saved)=={'default','fit'} and all(r['turn'] in ('T14','T15') for r in saved.values())
        for (_,sec,point,v),scenario in zip(rows[1:],('default','fit')):
            r=saved[scenario]
            assert max(abs(sec-float(r['replayLapS'])),abs(point-float(r['onsetM'])),abs(v-float(r['minKph'])))<.001
    p.para(M,495,'Bars mark brake use. The broadcast signal records only on or off. A model bar starts above 1% braking. '
        'The trace uses registered road distance. Errors in that registration can shift the entire approach.',W-2*M,10.7,14,lines=3)
    p.box(M,536,W-2*M,24,NAVY)
    for pos,word in [(M+9,'LAP'),(292,'LAP TIME'),(430,'BRAKE POINT'),(W-M-9,'MINIMUM SPEED')]:
        p.text(pos,552,word,LABEL,9.6,PAPER,'left' if pos==M+9 else 'right')
    for j,(title,sec,start,speed) in enumerate(rows):
        v=577+24*j
        p.text(M+9,v,title,BOLD,10.6,colors[j])
        p.text(292,v,duration(sec),DIGIT,10.6,NAVY,'right')
        p.text(430,v,f'{start:,.0f} m',DIGIT,10.6,NAVY,'right')
        p.text(W-M-9,v,f'{speed:.1f} km/h',DIGIT,10.6,NAVY,'right')
        p.rule(M,v+7,W-M,v+7)
    p.text(M,667,'Why the fit still feels different',HEADING,22)
    residual=rows[2][3]-rows[0][3]
    p.para(M,693,f"The full laps are {abs(fit['time']-reference['time']):.3f} s apart. "
        f"The fitted line begins braking {brake_timing(rows[2][2]-rows[0][2])} Russell’s recorded switch. "
        f"At minimum speed the gap is {residual:+.1f} km/h (fit minus driver). "
        "The stop shapes the line through both turns. Compare the approach and the acceleration out of the chicane.",
        W-2*M,11.3,15.5,lines=4)
    p.para(M,767,f"Open {turn} to try the fit. Select Charles Leclerc’s 2023 lap to check the edits against a different driver. "
        "Russell’s lap supplied the target for these edits.",W-2*M,11.3,15.5,lines=3)
    for pos,word,yr,focus in [(M,'RUSSELL   /   2024',2024,turn),(233,'LECLERC   /   2023',2023,other)]:
        p.text(pos,830,word,LABEL,10.6,BLUE,url=link(key,panel='pace',year=yr,turn=focus,channel='speed'))
    p.text(W-M,830,'ALL STOPS   /   CSV',LABEL,10.6,BLUE,'right',url=METHOD+'stop-matches.csv')
    doc.c.showPage()

def class_checks(doc):
    p=Page(doc.c)
    p.chapter('gt','GT3 and Cup timing','VALIDATION')
    p.text(M,81,'GT3 AND CUP TIMING',DISPLAY,43)
    records=table('class-splits')
    rows=[r for r in records if r['finishM']]
    count=sum(int(r['entries']) for r in records)
    paired=sum(int(r['entries']) for r in rows)
    p.para(M,110,f'The timing sheets match {count} classified laps to their own sector times and speed readings. '
        f'For {paired} laps the timing points could also be located on the circuit. '
        'Select a circuit to compare the same points on your lap.',560,11.5,17)
    p.text(M,182,'01    Simulation minus the field median',HEADING,21)
    p.box(M,199,W-2*M,25,NAVY)
    columns=[(45,'CIRCUIT / CLASS'),(214,'LAPS'),(289,'S1 (S)'),(359,'S2 (S)'),(429,'S3 (S)'),(504,'TRAP (M)'),(594,'GAP (KM/H)')]
    for x,s in columns:p.text(x,215,s,LABEL,8.8,PAPER,'left' if x==45 else 'right')
    labels={t['id']:t['shortName'] for t in doc.tracks}
    assert len(rows)==6
    for j,r in enumerate(sorted(rows,key=lambda r:r['vehicle'],reverse=True)):
        y=224+32*j
        if j%2==0:p.box(M,y,W-2*M,32,PALE)
        k=r['layout']
        url=link(k,r['vehicle'],panel='pace',year=r['year'],timing=1)
        kind='Cup' if r['vehicle']=='momentumFWD' else 'LMGT3' if 'LMGT' in r['session'] else 'GT3'
        p.text(45,y+20,labels[k]+' / '+kind,BOLD,10.3,BLUE,maxw=137)
        p.target(url,41,y,145,32)
        vals=[r['entries']]+['%+.2f'%float(r[f's{i}DeltaS']) for i in (1,2,3)]+[
            ('* ' if r['speedBasis']=='diagram' else '')+format(int(r['trapM']),','),
            '%+.1f'%float(r['speedDeltaKph'])]
        for col,(x,s) in enumerate(columns[1:]):
            p.text(x,y+20,vals[col],DIGIT,10,NAVY,'right')
        p.rule(M,y+32,W-M,y+32)
    p.para(M,438,'Negative sector gaps mean a quicker simulation. Each sector has its own median. '
        '* The speed trap was estimated from the event diagram. In the replay, the speed range covers 40 m on either side.',560,10.5,15)
    row=next(r for r in rows if r['layout']=='shanghai-gp' and r['vehicle']=='touringRWD')
    p.text(M,509,'02    Shanghai at the end of the back straight',HEADING,21)
    p.para(M,535,f"The GT3 reaches {float(row['speedModelKph']):.1f} km/h at the trap. The field median is "
        f"{float(row['speedMedianKph']):.1f} km/h. The last sector gap is {float(row['s3DeltaS']):+.2f} s. "
        "The trap measures just one point. The sector also includes heavy braking and the last three corners.",555,11,16)
    for i in range(1,4):
        x=M+(i-1)*194
        left=x+14
        p.box(x,600,180,97,DEEP)
        p.text(left,621,'SECTOR '+str(i),LABEL,9.5,LIME)
        p.target(link('shanghai-gp','touringRWD','driver',at=row['s'+str(i)+'StartM']),x,600,180,97)
        for j,(title,key) in enumerate([('Model','ModelS'),('Median','MedianS')]):
            y=646+33*j
            t=float(row['s'+str(i)+key])
            ink=PAPER if j==0 else FOG
            p.text(left,y,title,FONT,9.6,ink)
            p.text(x+166,y,'%.3f s'%t,DIGIT,10.2,ink,'right')
            p.box(left,y+5,t*3.25,3,LIME if j==0 else FOG)
    p.text(M,732,'03    Why some times stand alone',HEADING,21)
    p.para(M,757,'Imola’s endurance timing diagram places the finish about 200 m from the Formula line. '
        'Hungary and Monza lack confirmed timing distances. The replay shows their published splits separately. '
        'These events supplied no targets to the vehicle or racing-line solver.',558,10.7,15)
    for x,s,target in [(M,'TIMING MAPS',METHOD+'series-timing.md'),(189,'FULL RESULTS (CSV)',SITE+'optimization/Grand-Prix-class-splits.csv'),
          (412,'SHANGHAI T14 REPLAY  >',link('shanghai-gp','touringRWD','driver',at=4460))]:
        p.text(x,832,s,LABEL,10,BLUE,url=target)
    doc.c.showPage()


def slope_page(doc):
    """Same signed crossfall as the simulator and section tool, at full scale."""
    p=Page(doc.c)
    p.chapter('banking','Road cross-sections','TRACK GEOMETRY')
    p.text(M,81,'HOW THE ROAD TILTS',DISPLAY,43)
    p.para(M,110,'The bank at Zandvoort depends on the line. At Turn 3 the road is almost level at the inside edge. Across the same corner the outside is pitched like a steep ramp.',555,11,16)
    roads={t['id']:t for t in doc.tracks}
    def section(key,station):
        t=roads[key]
        points=t['centerline']
        u=np.array([p['u'] for p in points])
        def value(prop):
            return np.interp(station/t['lengthM'],u,[p.get(prop,0) for p in points],period=1)
        return value('widthLeftM'),value('widthRightM'),np.tan(np.radians(value('bankDeg'))),value('crossfallRate1pm')
    key='zandvoort-gp'
    station=850
    left,right,slope,rate=section(key,station)
    across=lambda u:np.degrees(np.arctan(slope-rate*u))
    h=lambda u:-u*slope+.5*rate*u*u
    row=read(doc.laps/(key+'-forward-aeroFormula.json'))['data'][station]
    line=row[4]
    assert abs(row[0]-station)<.001
    if not doc.preview:
        assert -right+1-1e-3<=line<=left-1+1e-3
    width=left+right
    x=lambda u:M+32+(left-u)*504/width
    y=lambda u:352-(h(u)-h(left))*504/width
    p.box(M,149,568,253,NAVY)
    p.text(M+17,174,'HUGENHOLTZ    /    T3    /    850 M',LABEL,10.5,LIME)
    p.text(W-M-17,174,'OPEN SECTION  >',LABEL,10,LIME,'right')
    p.target(link(key,at=station,panel='surface'),M,149,568,253)
    p.text(M+17,195,'Looking ahead with the driver',FONT,10,FOG)
    p.text(W-M-17,195,'Equal horizontal and vertical scales',FONT,10,FOG,'right')
    p.rule(x(left),352,x(-right),352,'#668697',.75)
    us=np.linspace(left,-right,81)
    p.path(np.r_[x(us),x(-right),x(left)],np.r_[y(us),367,367],'#284754',fill=True)
    p.path(x(us),y(us),PAPER,1.7)
    for u,tag,align in [(left,'INSIDE','left'),(0,'CENTRE','center'),(-right,'OUTSIDE','right')]:
        p.dot(x(u),y(u),3,PAPER)
        p.text(x(u),y(u)-16,tag+'   %.1f°'%across(u),LABEL,10,PAPER,align)
    # Along the lower edge, mark the position of this exact solved lap.
    p.dot(x(line),y(line),4.2,LIME)
    p.rule(x(line),y(line)+7,x(line),366,LIME,1.3)
    p.text(M+17,387,'WIDTH   %.2f m'%width,DIGIT,10.2,FOG)
    p.text(W-M-17,387,'FORMULA LINE    %.1f°    /    %.0f km/h'%(across(line),row[7]),LABEL,10.5,LIME,'right')
    p.text(M,436,'Visit a section',HEADING,25)
    p.para(M,458,'Select a row to see the bank under your car, then move along the lap or open the 3D replay. The final column shows which edge is higher and by how much.',556,10.8,15.5)
    p.box(M,494,568,24,PALE)
    for xx,tag,where in [(45,'CIRCUIT','left'),(194,'REFERENCE','left'),(386,'DISTANCE','right'),(475,'WIDTH','right'),(594,'HIGH EDGE','right')]:
        p.text(xx,510,tag,LABEL,9,MUTED,where)
    checks=[
        ('barcelona','Barcelona','First chicane',845),
        ('imola','Imola','Piratella',2554),
        ('monaco','Monaco','Casino',920),
        ('zandvoort','Zandvoort','Final bend',3800),
        ('miami','Miami','Turn 17',4920),
        ('montreal','Montréal','Hairpin',2704),
        ('interlagos','Interlagos','Turn 14',3698)]
    for index,(id,label,place,at) in enumerate(checks):
        key=id+'-gp'
        a,b,k,g=section(key,at)
        diff=(a+b)*k+.5*g*(b*b-a*a)
        y0=518+index*30
        p.rule(M,y0+30,W-M,y0+30)
        p.text(45,y0+20,label,BOLD,10.8,BLUE)
        p.text(194,y0+20,place,FONT,10.6)
        p.text(386,y0+20,f'{at:,} m',DIGIT,10.4,NAVY,'right')
        p.text(475,y0+20,f'{a+b:.2f} m',DIGIT,10.4,NAVY,'right')
        p.text(594,y0+20,('R' if diff>0 else 'L')+f'  {abs(diff):.2f} m',LABEL,10.4,BLUE,'right')
        p.target(link(key,at=at,panel='surface'),M,y0,568,30)
    p.para(M,756,'The surface estimates combine airborne terrain measurements with the mapped route and visible road markings. Survey years vary. Interlagos was resurfaced after the 2017 flight. In Monaco the tunnel hides the road, so the model uses the recorded lap height there.',560,10.6,15.5,lines=4)
    p.text(M,831,'SURVEY NOTES  >',LABEL,10,BLUE,url=SOURCE+'docs/reference/surfaces.md')
    p.text(W-M,831,'ALL APEX READINGS  >',LABEL,10,BLUE,'right',url=METHOD+'cross-sections.csv')
    doc.c.showPage()


def methods(doc):
    p=Page(doc.c)
    p.chapter('notes','Method and sources','RESEARCH')
    p.text(M,81,'READING A REPLAY',DISPLAY,43)
    entries=[
        ('Road and camera',
        'The maps follow georeferenced traces checked against event drawings. Heights follow registered qualifying positions or local terrain surveys. Width, banking, sightlines and objects are estimates. Select a scene to open the camera at that point or a map to inspect its marked corner.',
        [('Geometry and source notes',SOURCE+'data-sources/season26/README.md'),('Section drawings',SOURCE+'docs/circuit-index.md')]),
        ('What the times represent',
        'All six times per venue are simulated dry flying laps. The Formula car represents the 2023-25 generation. GT3 and Cup use separate cars. Only the forward direction has qualifying references. Reverse direction lines rely on estimated lane preferences.',
        [('Car model',SOURCE+'docs/pace/README.md'),('120 setups and margins',METHOD+'calendar-setups.csv')]),
        ('Qualifying traces',
        'OpenF1 data supply the recorded speeds, throttle, gears and brake flags. Each eligible driver contributes one dry Q3 lap per event. Timing gates register distance. Session offsets come from speed readings. Sparse samples and station error limit point-by-point accuracy.',
        [('OpenF1 data', 'https://openf1.org/'),('Lap selection',METHOD+'laps.csv'),('Clock checks',METHOD+'clock-sensors.csv')]),
        ('Pedals and steering',
        'The orange line is the median at each distance, so it need not follow one driver. The band spans the 25th to 75th percentile. Brake occupancy measures how often the brake is on. The website also shows visible wheel rotation when the camera allows a reading.',
        [('Onboard references',METHOD+'clock-checks.csv'),('Wheel readings',METHOD+'wheel-checks.csv')]),
        ('Line choice',
        'The solver compares minimum curvature with time searches that balance grip, acceleration, braking and changes of steering. The guide film supplies a soft preference for road position. A second year checks the selected line where footage exists. The search can find a local optimum.',
        [('Search stages',METHOD+'line-stages.csv'),('Lane checks',METHOD+'lane-checks.csv'),('Reproduction guide',METHOD+'README.md')])]
    for j,(name,txt,urls) in enumerate(entries):
        y=115+j*134
        p.rule(M,y,W-M,y)
        p.text(M,y+28,'0'+str(j+1),LABEL,11,BLUE)
        p.text(M+37,y+28,name,HEADING,22)
        p.para(M+37,y+52,txt,527,10.6,15,lines=4)
        x=M+37
        for label,url in urls:
            p.text(x,y+115,label,BOLD,9.4,BLUE,url=url)
            x+=size(label,BOLD,9.4)+21
    p.box(M,793,W-2*M,44,NAVY)
    p.text(M+13,820,'SMARTRACE',DISPLAY,16,PAPER)
    p.text(W-M-12,819,'OPEN THE LIVE SIMULATOR  >',LABEL,10,LIME,'right',url=SITE)
    doc.c.showPage()


class Book:
    def __init__(self,args):
        self.preview=args.preview
        self.laps=args.preview/'final' if self.preview else ROOT/'qa/pace/laps'
        self.field=read(APP/'qualifying.json')
        self.clips=read(APP/'visual-laps.json')
        self.tracks=read(APP/'tracks-season26.json')
        self.gallery=read(ROOT/'tools/season26/gallery.json')
        self.index=read(ROOT/'data-sources/season26/calendar.json')['layouts']
        self.bands=read(APP/'qualifying-curves.json')
        catalog=args.preview/'db/formula.json' if self.preview else APP/'optimized-setups.json'
        self.records={r['id']:r for r in read(catalog)['records']}
        path=args.preview/'benchmark' if self.preview else REPORT
        with open(path/'comparisons.csv') as f:
            self.summaries={r['track']:r for r in csv.DictReader(f) if self.field[r['track']+'/aeroFormula']['year']==r['sample']}
        with open(path/'corner-speeds.csv') as f:
            self.corners=list(csv.DictReader(f))
        assert len(self.tracks)==len(MARKS)==len(self.summaries)==20
        assert list(self.index)==[t['id'] for t in self.tracks]
        assert sum(t['lengthM'] for t in self.tracks)==101808
        if not args.preview:
            assert sum(1 for r in self.records.values() if r['trackId'] in self.index)==120
        args.output.parent.mkdir(exist_ok=True,parents=True)
        self.c=Canvas(str(args.output),pagesize=(W,H),pageCompression=1,invariant=1)
        self.c.setTitle('SmartRace | Grand Prix circuits and qualifying laps')
        self.c.setAuthor('SmartRace')
        self.c.setSubject('Circuit guide, Q3 speed and pedal data, corner analysis and racing lines')

    def image(self,key):
        if self.preview:
            g=self.gallery[key]
            view=g.get('cover','driver')
            s=g['chase' if view=='chase' else 'driver']
            name=str(s)+('' if view=='driver' else '_'+view)
            path=self.preview/'root'/f'prod-{key}-aeroFormula-{name}.jpg'
            if not path.exists():path=self.preview/'root/prod-shanghai-gp-aeroFormula-4427_chase.jpg'
            return path
        return ROOT/'docs/screenshots/guide'/(key+'.jpg')

    def render(self):
        cover(self)
        directory(self)
        for i,(t,turn) in enumerate(zip(self.tracks,MARKS),1):page_track(self,i,t,turn)
        evidence(self)
        pace_checks(self)
        chicane(self)
        class_checks(self)
        slope_page(self)
        methods(self)
        assert self.c.getPageNumber()==29
        self.c.save()


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--noto',type=Path,default=Path('/usr/share/fonts/truetype/noto'))
    ap.add_argument('--output',type=Path,default=ROOT/'public/optimization/SmartRace-Grand-Prix.pdf')
    ap.add_argument('--preview',type=Path,help='Temporary research directory for internal layout proofs')
    args=ap.parse_args()
    if args.preview and ROOT/'public' in args.output.resolve().parents:ap.error('Do not publish a proof')
    with TemporaryDirectory(prefix='smartrace-guide-') as tmp:
        fonts(Path(tmp),args.noto)
        Book(args).render()
        print('Grand Prix guide',args.output,args.output.stat().st_size,'bytes')
