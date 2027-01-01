"""Representative atmospheric density from nearby Q3 weather observations.
Use session medians independently of car lap times. Do not mix 2026 with
earlier qualifying where earlier meetings exist.
"""
import argparse
from collections import defaultdict
from pathlib import Path
import csv
import json
import math
import statistics as stats

from pull import DATA, INDEX, parse_stamp, samples

ROOT=Path(__file__).resolve().parents[2]
REPORT=ROOT/'docs'/'pace'/'season26'


def density(p,t,rh):
    """Ideal mixture of dry air and water vapour. Buck (1981, rev. 1996).
    Atmospheric pressure in hPa, temperature in Celsius and humidity in %.
    """
    saturation=6.1121*math.exp((18.678-t/234.5)*(t/(257.14+t)))
    pv=saturation*rh*.01
    assert 730<p<1050 and 0<=rh<=100 and 5<t<50,(p,t,rh)
    return ((p-pv)/287.05+pv/461.5)*100/(t+273.15)


def atmosphere(raw):
    tables=defaultdict(list)
    cohort=json.loads((DATA/'cohorts.json').read_bytes())
    with open(REPORT/'laps.csv') as f:
        for obs in csv.DictReader(f):
            if obs['role'] in ('reference','new-venue'):
                tables[obs['layout'],obs['year'],obs['session']].append(obs)
    records=[]
    for (track,year,key),entries in sorted(tables.items()):
        station=json.loads((raw/f'weather-{key}.json').read_bytes())
        windows=[(parse_stamp(lap['date_start']),lap['lap_duration']) for lap in samples(raw,key)
                 if lap['driver_number'] in cohort[key]]
        assert len(windows)==len(entries)
        near=[w for w in station if any(-60<=(parse_stamp(w['date'])-t).total_seconds()<=length+60 for t,length in windows)]
        median=lambda k:stats.median([w[k] for w in near])
        p=median('pressure')
        t=median('air_temperature')
        rh=median('humidity')
        rho=density(p,t,rh)
        records.append(dict(layout=track,year=year,session=key,samples=len(near),pressureHpa=p,
          airC=round(t,2),humidityRH=round(rh,2),asphaltC=round(median('track_temperature'),2),
          windMps=round(median('wind_speed'),2),densityKgM3=round(rho,5)))
    with open(REPORT/'weather.csv','w',newline='') as f:
        out=csv.DictWriter(f,records[0],lineterminator='\n')
        out.writeheader()
        out.writerows(records)
    atmosphere={}
    for track in INDEX:
        subset=[r for r in records if r['layout']==track]
        rho=round(stats.median(r['densityKgM3'] for r in subset),4)
        atmosphere[track]=rho
        print(track,rho,round(100*(rho/1.225-1),1))
    (REPORT/'air.json').write_text(json.dumps(atmosphere,indent=2)+'\n')


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('raw',type=Path)
    atmosphere(ap.parse_args().raw)
