"""Generate the calendar results page from checked-in observations and the
same setups used by the replay viewer. Run after compare and effects."""
from __future__ import annotations
import csv
import json
from statistics import mean, median
from urllib.parse import urlencode

from pull import DATA, INDEX, ROOT

REPORT=ROOT/'docs/pace/season26'
APP=ROOT/'src/data'


def read(file):return json.loads(file.read_bytes())


def table(name):
    with (REPORT/(name+'.csv')).open() as f:return list(csv.DictReader(f))


def duration(val):
    ms=int(float(val)*1000+.5)
    return f'{ms//60000}:{(ms//1000)%60:02d}.{ms%1000:03d}'


def mean_error(rows,key):
    return mean(abs(float(r[key])) for r in rows)


def ratio(rows,num,den):
    hits=sum(int(r[num]) for r in rows)
    size=sum(int(r[den]) for r in rows)
    return f'{hits:,}/{size:,} ({100*hits/size:.1f}%)'


def link(track,car='aeroFormula',view='map',**args):
    return 'https://smartrace.xiaotianfanx.com/?'+urlencode(dict(view=view,track=track,car=car,**args))


def finish_link(track):
    # The same distance bin represents two different instants at the line.
    # Start in the final metre so the chart selects the finish, not the start.
    return link(track['id'],panel='pace',channel='delta',at=track['lengthM']-1)


def strip_turn(stops):
    """The long braking zone at the end of the Las Vegas Strip.

    Label assignment uses the midpoint between release and minimum speed.
    A small change in registration can put it on either side of T14/T15.
    Require a single recorded approach before the first apex.
    """
    turn, = [name for name, row in stops.items()
             if name in ('T14', 'T15') and 5000 <= float(row['onset']) < 5200]
    return turn


def brake_timing(gap):
    metres = round(float(gap))
    if metres == 0:
        return 'within a metre of'
    return f"{abs(metres)} m {'earlier' if metres < 0 else 'later'} than"


def compare_lines(stages,observed):
    """Pair proposals on the same check film and resample circuits as units."""
    import numpy as np
    counts={}
    laps={}
    for r in observed:
        if r['role']=='check':
            counts[r['track'],r['scenario']]=r
    for r in stages:
        laps[r['track'],r['stage']]=r
    keys=sorted({k for k,p in counts if p=='time'})
    assert len(keys)==19 and 'madrid-gp' not in keys
    samples=np.random.default_rng(763489).integers(len(keys),size=(10000,len(keys)))
    rows=[]
    for stage in ('light-guidance','strong-guidance','selected'):
        for metric in ('matchPct','sameSidePct','edgePct','lapS','speedMAE','throttleMAE','brakeDisagreePct','distanceOuterPct'):
            data=counts if metric in ('matchPct','sameSidePct','edgePct') else laps
            for k in keys:
                for label in ('driver','year','labels','sides','edgeCount'):
                    assert counts[k,stage][label]==counts[k,'time'][label]
            pairs=np.array([[float(data[k,p][metric]) for p in ('time',stage)] for k in keys])
            assert np.isfinite(pairs).all()
            diff=pairs[:,1]-pairs[:,0]
            lo,hi=np.percentile(diff[samples].mean(1),(2.5,97.5))
            rows.append(dict(stage=stage,metric=metric,circuits=len(diff),
                 baseline=pairs[:,0].mean(),result=pairs[:,1].mean(),change=diff.mean(),
                 p025=lo,p975=hi,increased=sum(diff>0),unchanged=sum(diff==0),decreased=sum(diff<0)))
    with (REPORT/'paired-circuits.csv').open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        for r in rows:writer.writerow({k:(v if isinstance(v,str) else round(v,5)) for k,v in r.items()})
    def view(what):
        return next(r for r in rows if r['stage']=='strong-guidance' and r['metric']==what)
    lane=view('matchPct')
    lap=view('lapS')
    return [
        '### What is the lap cost of the lane preference?','',
        f"With the same smoothing penalty, strong guidance increased the lane match rate on {lane['increased']} of "
        f"{lane['circuits']} check films. Weighting each circuit equally, the mean went from {lane['baseline']:.1f}% "
        f"to {lane['result']:.1f}% ({lane['change']:+.1f} percentage points). The mean change in lap time was "
        f"{lap['change']:+.3f} s. In 10,000 paired resamples of the 19 circuits, the middle 95% of differences "
        f"ran from {lane['p025']:+.1f} to {lane['p975']:+.1f} points and {lap['p025']:+.3f} to {lap['p975']:+.3f} s. "
        'These [resamples](paired-circuits.csv) describe how the result varies with the mix of circuits. '
        'The unit is a complete circuit, so adjacent frames stay together. The intermediate proposals are evaluated '
        'before the full clearance checks. Only the approved selection and its verified alternatives are playable.','']


def alignment_report():
    results=table('lane-sensitivity')
    out=['### How much does the video alignment matter?','',
        'We kept the lines fixed and sampled them before and after each film observation. '
        'The shifts approximate the typical and 90th-percentile errors when registering landmarks. '
        'All five shifts are [reported](lane-sensitivity.csv). The comparison uses the recorded stations. '
        'The percentages give every labelled frame one vote.','',
        '| Station shift | Time search | Strong guidance | Selected replay | Selected replay, five separate bands |',
        '| ---: | ---: | ---: | ---: | ---: |']
    selected=[]
    for shift in [-30,-10,0,10,30]:
        row=[f'{shift:+d} m' if shift else 'Recorded']
        for stage in ('time','strong-guidance','selected'):
            sample=[r for r in results if int(r['shiftM'])==shift and r['stage']==stage]
            assert len(sample)==19
            row.append(ratio(sample,'matches','labels'))
        row.append(ratio(sample,'bins','labels'))
        out.append('| '+' | '.join(row)+' |')
        if shift==0:selected=sample
    different=[r for r in selected if int(r['sameDriver'])==0]
    out.extend(['',
        'The first three scores allow neighbouring bands to overlap. For the last score each frame has just one predicted band. '
        'Centre is below 30% of the usable half-width, side is 30% to under 60%, and edge begins at 60%. '
        f"Keeping only the {len(different)} checks where the guide and comparison drivers also differ, the selected line "
        f"is within tolerance on {ratio(different,'matches','labels')} observations at their recorded stations.",''])
    return out


def earlier_films(observations):
    """Stricter check removing years used to select the grip and aero range."""
    def select(stage):
        return [r for r in observations if r['scenario']==stage and r['role']=='check' and int(r['year'])==2023]
    before,chosen=select('time'),select('selected')
    assert {(r['track'],r['labels']) for r in before}=={(r['track'],r['labels']) for r in chosen}
    assert len(chosen)==5
    return ['### Check seasons outside each circuit’s setup fit','',
        'Fourteen comparison films come from 2024 or 2025. '
        'The five 2023 films predate every per-circuit setup fit. We did use 2023 speeds to compare weighting methods. '
        'At Sakhir, Jeddah, Baku, Interlagos and Las Vegas, the time-only search matches '
        f"{ratio(before,'matches','labels')} of the 2023 lane observations. The selected lines match "
        f"{ratio(chosen,'matches','labels')}. The corresponding edge matches are "
        f"{ratio(before,'edgeMatches','edgeCount')} and {ratio(chosen,'edgeMatches','edgeCount')}. "
        'These roads still use the same map registrations and the later guide films.','']


def camera_consistency():
    """Check inter-season agreement before comparing either film to a model."""
    from collections import defaultdict
    cameras=defaultdict(list)
    for r in table('onboards'):
        cameras[r['layout'],r['role']].append((float(r['stationM']),r['lane']))
    pairs=[]
    for key in INDEX:
        guide=cameras[key,'guide']
        assert guide
        check=cameras[key,'check']
        if not check:continue
        close=[]
        length=INDEX[key]['length']
        for station,label in check:
            def separation(value):
                gap=abs(value-station)
                return min(gap,length-gap)
            value,other=min(guide,key=lambda g:separation(g[0]))
            close.append((separation(value),label,other))
        for limit in (5,10,20):
            windows=[(a,b) for d,a,b in close if d<=limit]
            sides=[(a.lower(),b.lower()) for a,b in windows if 'c' not in (a,b)]
            pairs.append(dict(layout=key,limitM=limit,frames=len(check),pairs=len(windows),
               sameBand=sum(a==b for a,b in windows),sameThird=sum(a.lower()==b.lower() for a,b in windows),
               bothOnSide=len(sides),sameSide=sum(a==b for a,b in sides)))
    assert len(pairs)==19*3
    with (REPORT/'film-agreement.csv').open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=pairs[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(pairs)
    ten=[r for r in pairs if r['limitM']==10]
    return ['### How consistent are the two onboard laps?','',
        'For every half-second observation on the check lap, take the nearest usable observation on the guide lap '
        'within 10 m along the closed lap, including across the finish. The same observation may be used more than once. The two laps agree '
        f"on the exact one of five bands for {ratio(ten,'sameBand','pairs')} samples, and on left, right or centre for "
        f"{ratio(ten,'sameThird','pairs')}. Where both labels were off centre, they point to the same side for "
        f"{ratio(ten,'sameSide','bothOnSide')}. The simulator uses overlapping acceptance bands, so these rates "
        'measure a different quantity from the table above. See the [5, 10 and 20 m checks](film-agreement.csv).','']


def unseen_circuits():
    rows=table('line-transfer')
    out=['### Can the geometry model predict an unseen circuit?','',
        'This test omits the entire destination circuit. The first model uses the original guide circuits, '
        'and the second also learns from the other new circuits. Neither sees a qualifying lap of the destination. '
        'Both predict the side of the road from curvature and a geometric path. Coverage is the share of the '
        'non-central observations for which the model gives a confident direction. A narrow choice of high-confidence '
        'predictions can raise accuracy and reduce coverage. This tests the forward predictor. It cannot establish '
        'how a driver would use the road in reverse. [All withheld circuits and margins](line-transfer.csv).','',
        '| Training venues | Films | All side labels, correct sign | Confident coverage | Confident predictions, correct sign |',
        '| ---: | :--- | ---: | ---: | ---: |']
    for n in sorted({int(r['trainingVenues']) for r in rows}):
        for role in ('guide','check'):
            group=[r for r in rows if int(r['trainingVenues'])==n and r['role']==role]
            all_sides=[r for r in group if float(r['margin'])==0]
            chosen=[r for r in group if float(r['margin'])>0]
            assert len(chosen)==len(all_sides)==(20 if role=='guide' else 19)
            out.append(f"| {n} | {len(chosen)} {role} | {ratio(all_sides,'matched','eligible')} | "
                 f"{ratio(chosen,'eligible','labelledSides')} | {ratio(chosen,'matched','eligible')} |")
    return out+['']


def second_segment():
    selected=table('q2-laps')
    trials=table('q2-check')
    effects=table('q2-paired')
    sweeps=table('speed-weights')
    roles=[('reference','2023–25'),('new-rules','2026 · different rules')]
    accepted=sum(r['status']=='accepted' for r in selected)
    total=sum(int(r['n']) for r in trials)
    out=['### Does the result carry over to Q2?','',
         f"The search did not use Q2. We required slick tyres and no reported rain in the lap window. Of {len(selected)} [candidate laps](q2-laps.csv), {accepted} passed the channel checks. "
         f"Requiring four accepted laps per meeting left {total} laps in {len(trials)} [comparisons](q2-check.csv). "
         "Each row below gives every meeting the same weight. The drivers, circuits and clock calibration overlap with Q3. "
         "This tests new laps at familiar circuits.",'',
         '| Qualifying period | Meetings | Laps | Initial lap MAE | Final lap MAE | Speed MAE | Peak MAE | Throttle MAE | Brake occupancy gap |',
         '| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |']
    for role,label in roles:
        rows=[r for r in trials if r['era']==role]
        out.append(f"| {label} | {len(rows)} | {sum(int(r['n']) for r in rows)} | "
                   f"{mean_error(rows,'neutralDeltaS'):.2f} s | {mean_error(rows,'deltaS'):.2f} s | "
                   f"{mean_error(rows,'speedMAE'):.1f} km/h | {mean_error(rows,'peakDeltaKph'):.1f} km/h | "
                   f"{mean_error(rows,'throttleMAE'):.1f} points | {mean_error(rows,'brakeGapPP'):.1f} points |")
    out.extend(['','The following changes include setup selection and a fresh line search. We resampled whole circuits '
        '10,000 times with all their 2023–25 meetings together. The [95% intervals](q2-paired.csv) describe variation among '
        'these circuits. They exclude other uncertainties such as the width estimates and the car model.',''])
    for r,title in zip(effects,['Lap time','Speed along the lap']):
        out.append(f"* {title} error changed from {float(r['initial']):.2f} to {float(r['final']):.2f} {r['unit']} "
                   f"(reduction {float(r['reduction']):+.2f}, interval {float(r['low']):+.2f} to {float(r['high']):+.2f}). It improved at "
                   f"{r['improvedVenues']} of {r['venues']} venues and in {r['improvedEvents']} of {r['events']} meetings.")
    aligned=[r for r in table('q2-stages') if r['era']=='reference']
    standard=[r for r in aligned if r['method']=='standard']
    previous=[r for r in aligned if r['method']=='venue']
    final=[r for r in aligned if r['method']=='resolved']
    assert [r['session'] for r in previous]==[r['session'] for r in final]
    closer=sum(abs(float(b['deltaS']))<abs(float(a['deltaS'])) for a,b in zip(previous,final))
    by_place={a['layout']:float(a['simS'])-float(b['simS']) for a,b in zip(previous,final)}
    repeat=sum(r['status']=='accepted' and int(r['alsoQ3']) for r in selected)
    out.extend(['','### Did the car or the line change the result?','',
        f"Among the {accepted} accepted laps, {repeat} came from drivers also in our Q3 sample that weekend. "
        f"The [breakdown](q2-stages.csv) below uses the same {len(standard)} meetings from 2023–25. "
        'The standard car already follows an optimized pilot line with camera guidance and wing zones. '
        'The next three runs change the physical setup while keeping this path fixed. The final run optimizes the line again.','',
        '| Run | Lap MAE | Speed MAE | Peak MAE |',
        '| :--- | ---: | ---: | ---: |'])
    for method,label in [('standard','Standard car'),('weather','Local air density'),
                         ('pooled','Local air and common grip and aero'),('venue','Local air and circuit setup'),
                         ('resolved','Circuit setup and new line')]:
        group=[r for r in aligned if r['method']==method]
        out.append(f"| {label} | {mean_error(group,'deltaS'):.3f} s | {mean_error(group,'speedMAE'):.2f} km/h | "
                   f"{mean_error(group,'peakDeltaKph'):.2f} km/h |")
    out.extend(['',f"Solving the line again changed the mean lap time by {-mean(by_place.values()):+.3f} s per circuit. "
        f"It was faster at {sum(s>0 for s in by_place.values())} of {len(by_place)} circuits and closer to the Q2 median "
        f"in {closer} of {len(final)} meetings. A quicker lap can increase the distance from a field median. "
        'The optimizer rewards a quick, feasible lap and a plausible trajectory. It has no Q2 target.',''])
    unweighted,chosen=[next(r for r in sweeps if float(r['power'])==p and r['role']=='comparison') for p in [0,1.5]]
    out.extend(['','### Why give slow corners more weight?','',
        'The same speed error costs more time in a hairpin than on a straight. On the frozen pilot paths, '
        f"the [weighting sweep](speed-weights.csv) changed lap error across {chosen['meetings']} comparison meetings "
        f"from {float(unweighted['absTimeS']):.2f} to {float(chosen['absTimeS']):.2f} s. "
        f"Speed error moved from {float(unweighted['speedMAE']):.2f} to {float(chosen['speedMAE']):.2f} km/h. "
        'We used an exponent of 1.5 after reviewing this group, so its error includes that choice. '
        'The full sweep includes the trade-offs with the slowest and fastest readings.',''])
    return out


def clocks_report(layouts):
    data=table('trap-checks')
    totals,=[r for r in data if r['layout']=='ALL']
    venues=[r for r in data if r['layout'] in layouts]
    assert len(venues)==len(layouts)
    wins=sum(float(r['alignedMAE'])<float(r['rawMAE']) for r in venues)
    worst=max(venues,key=lambda r:float(r['alignedMAE']))
    return ['### How reliable is the telemetry clock?','',
        'The clock fit for each meeting excluded the speed trap. Comparing the corrected trace with a separate '
        f"trap reading on each of {totals['laps']} laps reduced mean absolute error from {float(totals['rawMAE']):.2f} "
        f"to {float(totals['alignedMAE']):.2f} km/h, with improvements at {wins} of {len(venues)} venues. "
        f"The largest remaining difference was at {layouts[worst['layout']]['shortName']} "
        f"({float(worst['alignedMAE']):.2f} km/h). The [sensor audit](trap-checks.csv) also moves the trap ±20 m "
        f"and checks a version that uses no intermediate gates ({float(totals['lapOnlyAlignedMAE']):.2f} km/h). "
        'The readings test same-lap timing. Nearby sensors on a straight can give almost identical speeds. '
        'A small error here says little about the shape of the driving line.','']


def time_gap_report(layouts,laps,fields):
    """From the same per-lap differences and bin endpoints as Time gap."""
    import numpy as np
    intervals=table('time-gaps')
    assert set(r['track'] for r in intervals)==set(layouts)
    output=['### Where does the lap gain or lose time?','',
        'Each link selects the end of the highlighted stretch in **Time gap**. '
        'The plot shows the cumulative difference. The highlighted button gives the difference over those ten bins alone. '
        'For each recorded lap we subtract the two crossing times, then take the median of those durations. '
        'A negative difference means the model was faster. The intervals overlap and cannot be added.','',
        '| Circuit | Typical absolute gap | 95th percentile | Biggest gain | Biggest loss |',
        '| :--- | ---: | ---: | :--- | :--- |']
    def marker(label):
        hits=[r for r in series if r['marker']==label]
        if not hits:return '—'
        row,=hits
        a,b=[round(float(row[k])) for k in ('fromM','toM')]
        target=link(track,panel='pace',channel='delta',at=min(b,t['lengthM']-1))
        return f"[{a:,}–{b:,} m · {float(row['gapS']):+.3f} s]({target})"
    marked=[]
    for track,t in layouts.items():
        series=[r for r in intervals if r['track']==track]
        field=fields[track+'/aeroFormula']
        main,=[r for r in laps if r['track']==track and r['sample']==field['year']]
        assert abs(float(main['deltaMedianS'])-float(series[-1]['elapsedGapS']))<.000502
        assert all(r['laps']==main['n'] and 194<float(r['toM'])-float(r['fromM'])<206 for r in series)
        assert float(series[-1]['toM'])==t['lengthM']
        median,high=np.percentile([abs(float(r['gapS'])) for r in series],[50,95])
        output.append(f"| {t['shortName']} | {median:.3f} s | {high:.3f} s | {marker('gain')} | {marker('loss')} |")
        if not field.get('newGeneration'):marked.extend(r for r in series if r['marker'])
    paired=[r for r in marked if '+' in r['years']]
    shifted=[r for r in marked if r['fieldEarlierGapS'] and r['fieldLaterGapS']]
    agree=lambda row,a,b:float(row[a])*float(row['gapS'])>0 and float(row[b])*float(row['gapS'])>0
    stable=sum(agree(r,'minYearGapS','maxYearGapS') for r in paired)
    sensitive=sum(not agree(r,'fieldEarlierGapS','fieldLaterGapS') for r in shifted)
    return output+['',
        'Typical is the median across all stretches on a circuit. The comparison uses the same Q3 sample as the finish gap. '
        'Madrid is shown for context and excluded from the following checks. '
        f"At {stable} of the {len(paired)} highlighted stretches with two reference years, the difference has the same sign in both years. "
        f"At {sensitive} of {len(shifted)} highlights with room to shift the observations, the sign changes or reaches zero "
        'when we move the reference by one bin (about 20 m) in either direction. '
        'This is a sensitivity check. Consecutive gains and losses can reflect differences in alignment or braking point. '
        'The largest discrepancy is not necessarily the most promising setup change. '
        '[All paired intervals and sensitivity checks](time-gaps.csv).','']


def stop_report():
    rows=table('stop-matches')
    raw=[r for r in rows if r['scenario']=='default']
    same=sum(r['pair']=='exact' for r in raw)
    near=sum(r['pair']=='adjacent' for r in raw)
    unpaired=sum(r['pair']=='none' for r in raw)
    def key(r):return r['track'],r['year'],r['driver'],r['reference']
    fits={key(r):r for r in rows if r['scenario']=='fit'}
    out=['### When a chicane has two labels','',
        f"Of {len(raw)} recorded stops, {same} have the same turn label in the default replay. "
        f"Another {near} match an adjacent turn and {unpaired} have no match. The label comes from the position "
        "halfway between brake release and minimum speed. The same slowdown can fall on opposite sides of a turn boundary. "
        "For display, require overlapping approaches with starts within 70 m and the shorter distance to minimum "
        "at least half the longer one. This avoids comparing a late tap with the main stop. Adjacent labels also require "
        "a unique, unclaimed match, minima within 50 m and an overlap of at least half the shorter distance. "
        "These tolerances are comparison settings. They do not change the optimization or the labels used to fit a driver. "
        "[All events, including omissions](stop-matches.csv).",'',
        'For each pair of films, the optional setup uses only the guide lap. The other film tests how well those edits transfer '
        'to another session. Each default and fit pair uses the same stops, weighted once per recorded stop, '
        'where the default and the edit both have matches. Madrid has one new-rules film and no driver fit. '
        'The first three metrics are mean absolute differences. The last column is the median signed distance '
        'from the observed brake switch to the simulated start of braking, with negative values indicating an earlier start.','',
        '| Film | Stops compared | Setup | Brake point | Minimum speed | Time on brakes | Brake point bias |',
        '| :--- | ---: | :--- | ---: | ---: | ---: | ---: |']
    for role,label in [('guide','Guide'),('check','Other session')]:
        eligible=[r for r in raw if r['role']==role and key(r) in fits]
        assert len({r['track'] for r in eligible})==19
        both=[r for r in eligible if r['pair']!='none' and fits[key(r)]['pair']!='none']
        for variant,data in [('Default',both),('Driver fit',[fits[key(r)] for r in both])]:
            out.append(f"| {label} | {len(data)} / {len(eligible)} | {variant} | {mean_error(data,'onsetGapM'):.1f} m | "
                       f"{mean_error(data,'minGapKph'):.1f} km/h | {mean_error(data,'brakeGapS'):.2f} s | "
                       f"{median(float(r['onsetGapM']) for r in data):+.1f} m |")
    check=[r for r in raw if r['role']=='check' and r['pair']!='none']
    earlier=sum(float(r['onsetGapM'])<0 for r in check)
    recovery=[float(r['recoveryGapS']) for r in check if r['recoveryGapS']]
    out.extend(['',f"Across all {len(check)} matched stops on the separate films, the default lap starts braking earlier "
        f"than the driver at {earlier} stops. The simulation counts brake effort above 1%. The feed records an on/off switch. "
        f"At {len(recovery)} stops both laps reached 98% throttle within four seconds of their minimum speed. "
        f"The median difference in that recovery time was {median(recovery):+.2f} s (model minus driver). "
        "Sampling and distance registration affect both comparisons."])
    def strip(role):
        stops={r['reference']:r for r in raw if r['track']=='las-vegas-gp' and r['role']==role}
        return stops[strip_turn({turn:{'onset':r['refOnsetM']} for turn,r in stops.items()})]
    vegas,other=strip('guide'),strip('check')
    edit=fits[key(vegas)]
    assert all(r['turn'] in ('T14','T15') for r in (vegas,edit))
    assert (vegas['driver'],vegas['year'],other['driver'],other['year'])==('RUS','2024','LEC','2023')
    url=link('las-vegas-gp',panel='pace',channel='speed',year=vegas['year'],turn=vegas['reference'])
    return out+['',f"[Las Vegas, T14–T15]({url}) illustrates why the whole lap is insufficient. "
        f"Russell reached {vegas['refMinKph']} km/h in 2024 and Leclerc reached {other['refMinKph']} km/h in 2023. "
        f"The default carries {float(vegas['minKph']):.1f} km/h. The Russell fit reaches {float(edit['minKph']):.1f} km/h, "
        f"with a lap of {duration(edit['replayLapS'])} against {duration(vegas['referenceLapS'])}. "
        f"The edited line begins braking {brake_timing(edit['onsetGapM'])} the registered 2024 point. "
        "The two films also differ in registration. A shift in brake point can reflect clock alignment as well as driving.",'']

def braking_report(layouts,ref):
    rows=table('braking-trials')
    good=[r for r in rows if r['retained']=='1']
    out=['### Try a different braking zone','',
        f"The optional local search retained {len(good)} of {len(rows)} braking zones where the simulation "
        'stayed at least 15 km/h faster than the onboard minimum. The speed, throttle and braking checks use '
        'the named guide lap. All these trials use the same car, with one turn edited. Select a turn below, '
        'then try the braking zone in the pace panel. The original setup remains available. '
        'These figures describe the local window around the guide minimum. They can differ from the field minima above. '
        'See the [complete search](braking-trials.csv) and [body clearance checks](braking-bodies.csv).','',
        '| Circuit | Driver | Turn | Reference km/h | Default km/h | Trial km/h | Lap change |',
        '| :--- | :--- | :--- | ---: | ---: | ---: | ---: |']
    for r in good:
        key=r['layout']
        guide=ref[key]
        url=link(key,panel='pace',channel='speed',year=guide['year'],turn=r['turn'])
        out.append(f"| {layouts[key]['shortName']} | {guide['driver']} {guide['year']} | [{r['turn']}]({url}) | "
           f"{float(r['guideMinKph']):.1f} | {float(r['priorMinKph']):.1f} | {float(r['minKph']):.1f} | "
           f"{float(r['deltaS']):+.3f} s |")
    return out+['']


def line_choices(stages,observations,films,path):
    """Pair both published presets with the same comparison film, never
    selecting a film on the basis of which line scored better."""
    cards={}
    for key in INDEX:
        role='guide' if key=='madrid-gp' else 'check'
        film,=[f for f in films[key] if f['role']==role]
        def score(stage):
            row,=[v for v in observations if v['track']==key and v['scenario']==stage and v['role']==role]
            lap,=[v for v in stages if v['track']==key and v['stage']==stage]
            assert (film['driver'],film['year'],len(film['points']))==(row['driver'],int(row['year']),int(row['labels']))
            return dict(time=float(lap['lapS']),matches=int(row['matches']),side=int(row['sameSide']),
                        sideCount=int(row['sides']),edge=round(float(row['distanceNearEdgePct']),1))
        a=score('selected')
        b=score('fastest')
        assert a['sideCount']==b['sideCount'] and b['time']<=a['time']
        cards[key]=dict(driver=film['driver'],year=film['year'],role=role,url=film['url'],
                        samples=len(film['points']),stock=a,fast=b)
    path.write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(v,separators=(',',':'))
                                   for k,v in sorted(cards.items()))+'\n}\n')

def q2_cards(rows,path):
    # Only observed lap and peak medians go to the viewer. Its delta must
    # follow the active setup even after the user changes the car or line.
    circuits={}
    for row in rows:
        circuits.setdefault(row['layout'],[]).append(dict(year=int(row['year']),n=int(row['n']),
            time=float(row['medianS']),peak=float(row['medianPeakKph'])))
    for events in circuits.values():events.sort(key=lambda e:-e['year'])
    assert set(circuits)==set(INDEX)
    path.write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(events,separators=(',',':'))
                                   for k,events in sorted(circuits.items()))+'\n}\n')


def sector_report(layouts,fields):
    rows=table('class-splits')
    matched=[r for r in rows if r['finishM']]
    count=sum(int(r['entries']) for r in rows)
    aligned=sum(int(r['entries']) for r in matched)
    text=['### Where does the class gap come from?', '',
        f'We matched the three sectors and a speed reading to **{count} individual laps** across '
        f'{len(rows)} sessions, including an additional Imola WEC meeting. Only {len(matched)} sessions '
        f'({aligned} laps) have enough evidence to compare locations. The model uses the timing points '
        'for each event. Negative sector differences indicate a quicker simulation. The median of each '
        'sector can come from a different car, so the three differences need not sum to the lap difference.', '',
        '| Event | Sample | S1 gap | S2 gap | S3 gap | Speed trap | Speed gap |',
        '| :--- | :--- | ---: | ---: | ---: | ---: | ---: |']
    for r in matched:
        k=r['layout']
        car=r['vehicle']
        source=fields[k+'/'+car]
        entry=source.get('other') if r['field']=='additional' else source
        event='Cup' if car=='momentumFWD' else 'WEC' if entry['group'].startswith('LMGT') else 'GT3'
        url=link(k,car,panel='pace',year=r['year'],timing=1)
        caption=f"{layouts[k]['shortName']} · {event} {r['year']}"
        segments=' | '.join(f"{float(r['s'+str(i)+'DeltaS']):+.2f} s" for i in (1,2,3))
        trap=('≈ ' if r['speedBasis']=='diagram' else '')+r['trapM']+' m'
        text.append(f"| [{caption}]({url}) | [{r['entries']} laps]({entry['analysis']}) | {segments} | "
                    f"[{trap}]({entry['plan']}) | {float(r['speedDeltaKph']):+.1f} km/h |")
    return [*text,'','≈ indicates a distance estimated from the event drawing. '
        'The [full table](class-splits.csv) includes the simulation over 40 m either side of each trap, '
        'the speed on the fastest classified lap and its actual sectors. '
        'Imola uses a different timing origin in the endurance diagram. Monza and Hungary lack confirmed sensor distances. '
        'Their observed splits remain available without a simulated delta. '
        '[Marker measurements and registration checks](series-timing.md).','']


def run():
    ref=read(DATA/'reference.json')
    fields=read(APP/'qualifying.json')
    classes=read(APP/'class-reference.json')
    layouts={t['id']:t for t in read(APP/'tracks-season26.json')}
    assert set(layouts)==set(INDEX)==set(ref)
    catalogue={r['id']:r for r in read(APP/'optimized-setups.json')['records'] if r['trackId'] in layouts}
    assert len(catalogue)==6*len(layouts)
    bands=table('lane-checks')
    laps=table('comparisons')
    yearly=table('annual-checks')
    stages=table('line-stages')
    observed=table('line-observations')
    line_choices(stages,observed,read(APP/'visual-laps.json'),APP/'line-checks.json')
    op=table('class-comparisons')
    data=[]
    out=['# SmartRace calendar results','',
         'These are simulated flying laps with the default car in the forward direction. '
         'All times use the one-metre playback grid. The half-metre check is recorded separately. '
         'Select a circuit for the speed chart. Select a signed difference for the time gap over the lap. Each driver link opens the reference onboard.','',
         '## Formula qualifying','',
         'The main benchmark uses dry 2024 and 2025 Q3 laps where available. '
         'Madrid has only a 2026 field and uses an earlier-generation Formula model. '
         'Each speed pair is the simulated peak and the median of the observed peaks in km/h. '
         'The signed time difference is the simulated time minus the median.','',
         '| Circuit | Q3 sample | Model | Median | Difference | Peaks | Speed MAE | Guide lap | Separate film, within lane tolerance |',
         '| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- | ---: |']
    for id,t in layouts.items():
        name=t['shortName']
        guide=ref[id]
        field=fields[id+'/aeroFormula']
        r,=[s for s in laps if s['track']==id and s['sample']==field['year']]
        assert abs(catalogue[id+'/aeroFormula/forward']['optimizedTimeS']-float(r['lapS']))<.00051
        check=[s for s in bands if s['track']==id and s['role']=='check']
        if not field.get('newGeneration'):data.append(r)
        bands_hit=ratio(check,'matches','labels') if check else '—'
        url=link(id,panel='pace',channel='speed')
        out.append(f"| [{name}]({url}) | {r['sample']} · {r['n']} | {duration(r['lapS'])} | {duration(r['fieldS'])} | "
             f"[{float(r['deltaMedianS']):+.3f} s]({finish_link(t)}) | {float(r['peakKph']):.0f} / {float(r['fieldPeakKph']):.0f} | "
             f"{float(r['speedMAEkph']):.1f} | [{guide['driver']} {guide['year']}]({guide['onboard']}) | {bands_hit} |")
    assert len(data)==19
    out.extend(['',f"Across the {len(data)} comparable circuits, the mean absolute gap to the Q3 median is "
        f"**{mean_error(data,'deltaMedianS'):.2f} s** ({mean_error(data,'deltaMedianPct'):.2f}%). "
        f"At fixed stations, mean absolute speed error is {mean_error(data,'speedMAEkph'):.1f} km/h, "
        f"throttle error is {mean_error(data,'throttleMAEpoints'):.1f} percentage points and "
        f"braking occupancy differs by {mean_error(data,'brakeDisagreePct'):.1f} points. "
        'A small error over the whole lap can hide larger errors in individual corners. '
        'See the [turn-by-turn minima](corner-speeds.csv) and [sector and speed-trap differences](comparisons.csv).','',
        *time_gap_report(layouts,laps,fields),
        '### Results by season','',
        'Each meeting has one vote. The initial column uses the frozen unconditioned pilot and the final column uses the '
        'selected racing line with density and circuit trim applied. Only the calibration group supplied speed distributions '
        'to the setup search. The 2025 comparison sessions contributed lane, elevation, weather or wing data. '
        'The 2023 profiles also contributed to the comparison of speed-weighting methods.','',
        '| Group | Meetings | Laps | Initial lap MAE | Final lap MAE | Initial speed MAE | Final speed MAE |',
        '| :--- | ---: | ---: | ---: | ---: | ---: | ---: |'])
    for role,year,label in [('training',None,'Calibration'),('comparison','2023','2023 · earlier season'),
        ('comparison','2025','2025 · shared observations'),('new-rules',None,'2026 · different rules')]:
        subset=[r for r in yearly if r['role']==role and (not year or r['year']==year)]
        counts=sum(int(r['n']) for r in subset)
        out.append(f"| {label} | {len(subset)} | {counts} | {mean_error(subset,'initialDeltaS'):.2f} s | "
                   f"{mean_error(subset,'selectedDeltaS'):.2f} s | {mean_error(subset,'initialProfileMAE'):.1f} km/h | "
                   f"{mean_error(subset,'profileMAE'):.1f} km/h |")
    out.extend(['',*second_segment(),'## How much does camera guidance change the line?','',
        'These comparisons use only the separate video on each of 19 courses. The second films were excluded from the lane search. '
        'Half-second observations pass if the replay lies within the recorded lane tolerance. The outer band starts at 60% of the usable half-width. '
        'The time, light and strong proposals use the same regularization. Each initializes the next search, so their starting paths differ. '
        'The last two rows include additional refinements and the two-resolution audit.','',
        '| Stage | Mean lap time | Distance in outer bands¹ | Within lane tolerance | Correct side | Outer band matches |',
        '| :--- | ---: | ---: | ---: | ---: | ---: |'])
    for key,caption in [('reference','Initial sliders'),('minimum-curvature','Minimum curvature'),
        ('time','Time search, no lane preference'),('light-guidance','Light lane preference'),
        ('strong-guidance','Strong lane preference'),('fastest','Verified pace alternative or selected line'),('selected','Selected replay')]:
        rows=[r for r in observed if r['role']=='check' and r['scenario']==key]
        ids={r['track'] for r in rows}
        st=[r for r in stages if r['stage']==key and r['track'] in ids]
        if len(st)!=19:caption+=f' ({len(st)} circuits)'
        lap=mean(float(r['lapS']) for r in st)
        outer=mean(float(r['distanceOuterPct']) for r in st)
        out.append(f"| {caption} | {lap:.3f} s | {outer:.1f}% | {ratio(rows,'matches','labels')} | "
                   f"{ratio(rows,'sameSide','sides')} | {ratio(rows,'edgeMatches','edgeCount')} |")
    out.extend(['','¹ Share of distance in the outer bands, averaged equally over circuits. '
           'The pace alternative uses the same line as **Try fastest line**, including any additional radius change verified at 0.25 m. It must improve by at least 5 ms at both primary resolutions. Consecutive observations are correlated. Camera labels indicate a broad lane. '
           'The [stage results](line-stages.csv) also include different smoothing weights, shifts from the unguided line, '
           'throttle and brake residuals and the share of the lap within a metre of the modelled edge.','',
           *compare_lines(stages,observed),*alignment_report(),*earlier_films(observed),*camera_consistency(),*unseen_circuits(),
           *clocks_report(layouts),*stop_report(),*braking_report(layouts,ref),
           '## Class timing checks','',
           'Select a model time to inspect its replay. The linked sheets report individual classified best laps. '
           'These events did not set the vehicle or optimization parameters. Balance of performance, tyres, driver and weather can differ.','',
           '| Venue | Class | Reference | Entries | Model | Field median | Difference |',
           '| :--- | :--- | :--- | ---: | ---: | ---: | ---: |'])
    for r in op:
        name=r['layout']
        car=r['vehicle']
        entry=classes[name+'/'+car]
        url=link(name,car,panel='pace',year=r['year'])
        category='GT3' if car=='touringRWD' else 'Clio Cup'
        out.append(f"| {layouts[name]['shortName']} | {category} | [{entry['event']}]({entry['url']}) | {r['entries']} | "
               f"[{duration(r['defaultS'])}]({url}) | {duration(r['medianS'])} | {float(r['deltaPct']):+.2f}% |")
    out.extend(['',*sector_report(layouts,classes),'## All three classes and both directions','',
           'All 120 new lines are verified using the same simulator as playback. The reverse direction uses inferred '
           'lane preferences and has no recorded qualifying field. [Full setup and clearance results](calendar-setups.csv).','',
           '| Circuit | Formula | GT3 | Cup | Formula reverse | GT3 reverse | Cup reverse |',
           '| :--- | ---: | ---: | ---: | ---: | ---: | ---: |'])
    setups=[]
    for id,t in layouts.items():
        row=[t['shortName']]
        for direction in ('forward','reverse'):
            for car in ('aeroFormula','touringRWD','momentumFWD'):
                r=catalogue['/'.join((id,car,direction))]
                m=r['search']['spatial']
                proof=r['validation']
                row.append('['+duration(r['optimizedTimeS'])+']('+link(id,car,'driver',dir=direction)+')')
                setups.append(dict(layout=id,car=car,direction=direction,preference=m['guidance']['kind'],
                    referenceS=r['referenceTimeS'],globalS=r['globalTimeS'],selectedS=r['optimizedTimeS'],
                    fastestS=m.get('fastest',{}).get('lapTimeS',r['optimizedTimeS']),
                    denseS=proof['optimizedTimeS'],minimumClearanceM=proof['continuous']['minimumClearanceM'],
                    selectedSource=m['source'],controls=m['knots'],stations=m['collocation']))
        out.append('| '+' | '.join(row)+' |')
    with (REPORT/'calendar-setups.csv').open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=setups[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(setups)
    out.extend(['','[Methods, assumptions and replication](README.md) · [Cockpit gallery](../../circuit-index.md)',''])
    (REPORT/'results.md').write_text('\n'.join(out))
    q2_cards(table('q2-check'),APP/'q2-checks.json')
    export=ROOT/'public'/'optimization'
    export.mkdir(exist_ok=True,parents=True)
    for name,key in [('qualifying','comparisons'),('corners','corner-speeds'),('gaps','time-gaps'),('Q2','q2-check'),('class-splits','class-splits')]:
        (export/('Grand-Prix-'+name+'.csv')).write_bytes((REPORT/(key+'.csv')).read_bytes())
    print('Results',len(layouts),'circuits',len(setups),'approved setups',len(op),'class sessions')


if __name__=='__main__':run()
