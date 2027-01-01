"""Fetch public qualifying evidence and cache the raw input outside the repository.

Each channel request covers one representative flying lap and 2s on either side.
Select by officially classified Q3 time, exclude known intermediate and wet tyres.
No constructor data, exact racing lines or pedal pressures are available here.
"""
from __future__ import annotations
import argparse, datetime as dt, json, time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data-sources/season26'
INDEX = json.loads((DATA/'calendar.json').read_text())['layouts']
BY_KEY = {v['circuit']: k for k, v in INDEX.items()}
BY_KEY[12] = 'sepang-gp'
YEAR_ORDER = (2025, 2024, 2026, 2023)


def sessions(path):
    for year in YEAR_ORDER:
        for event in json.loads((path/f'sessions-{year}.json').read_bytes()):
            circuit = BY_KEY.get(event['circuit_key'])
            if not circuit or event.get('is_cancelled'):
                continue
            if circuit == 'sepang-gp' and year != 2026:
                continue
            yield circuit, year, event['session_key']


def parse_stamp(x):
    return dt.datetime.fromisoformat(x).replace(tzinfo=None)


def samples(raw, key, *, segment=3):
    assert segment in (2,3)
    def get(channel):
        return json.loads((raw/f'{channel}-{key}.json').read_bytes())

    times = get('laps')
    results = get('session_result')
    drivers = {r['driver_number']: r['name_acronym'] for r in get('drivers')}
    stints = get('stints')
    weather = get('weather')
    seen = set()
    # Unclassified positions can be a status string (e.g. Singapore
    # 2026's retirement). Only a numerical classification is eligible.
    classified=(r for r in results if isinstance(r['position'],int) and r['position']>0)
    for r in sorted(classified, key=lambda a:a['position']):
        duration = r['duration']
        if not isinstance(duration, list) or len(duration)<segment or not duration[segment-1] or r.get('dsq'):
            continue
        num = r['driver_number']
        matches = [row for row in times if row['driver_number']==num and row['date_start']
                   and row['lap_duration'] and abs(row['lap_duration']-duration[segment-1])<.0011
                   and not row['is_pit_out_lap']]
        if not matches or num in seen or (segment==2 and len(matches)!=1):
            continue
        lap = matches[-1]
        seen.add(num)
        stint = next((s for s in stints if s['driver_number']==num and
                      s['lap_start']<=lap['lap_number']<=(s['lap_end'] or 1000)),{})
        tyre = stint.get('compound')
        stamp = parse_stamp(lap['date_start'])
        wet = any(w['rainfall'] and -150 <= (parse_stamp(w['date'])-stamp).total_seconds()
                  <= lap['lap_duration'] for w in weather)
        dry = tyre in {'SOFT','MEDIUM','HARD'} and not wet
        yield dict(**lap, name=drivers.get(num,str(num)), rank=r['position'], tyre=tyre,
                   rain=wet, dry=dry)


class Access:
    def __init__(self, raw):
        self.raw = raw
        self.last = 0
        self.client = requests.Session()

    def read(self,file,channel,**params):
        path = self.raw/file
        if path.is_file():
            return
        for attempt in range(5):
            time.sleep(max(0, self.last+2.15-time.monotonic()))
            self.last = time.monotonic()
            try:
                response = self.client.get('https://api.openf1.org/v1/'+channel,params=params,timeout=60)
                if response.status_code==404:
                    raise FileNotFoundError(file)
                response.raise_for_status()
                data = response.json()
                if not isinstance(data,list):
                    raise ValueError(file)
                path.write_bytes(response.content)
                return
            except (ValueError, requests.RequestException) as err:
                print('Retry', file, err, flush=True)
                if attempt==4:
                    raise
                time.sleep(6*(attempt+1))

    def header(self, key):
        for channel in ('session_result','drivers','laps','stints','weather'):
            self.read(f'{channel}-{key}.json',channel,session_key=key)

    def lap(self, lap, channels=('car_data','location')):
        stamp = parse_stamp(lap['date_start'])
        key = lap['session_key']
        number = lap['driver_number']
        interval = {'date>':(stamp-dt.timedelta(seconds=2)).isoformat(),
                    'date<':(stamp+dt.timedelta(seconds=lap['lap_duration']+2)).isoformat()}
        for channel in channels:
            self.read(f'{channel}-{key}-{number}.json',channel,
                      session_key=key,driver_number=number,**interval)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('--years',nargs='+',type=int,default=YEAR_ORDER)
    parser.add_argument('--layouts',nargs='+')
    parser.add_argument('--count',type=int)
    parser.add_argument('--seed',action='store_true',help='Fetch a single trace per venue first')
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True,parents=True)
    api = Access(args.cache)
    for year in YEAR_ORDER:
        api.read(f'sessions-{year}.json','sessions',year=year,session_name='Qualifying')
    errors=[]
    todo = list(sessions(args.cache))
    if args.seed:
        todo = sorted(todo,key=lambda a:(a[0] not in ['madrid-gp','suzuka-gp','monaco-gp','las-vegas-gp'],YEAR_ORDER.index(a[1])))
    used=set()
    for circuit,year,key in todo:
        if (args.layouts and circuit not in args.layouts) or year not in args.years or circuit in used:
            continue
        try:
            api.header(key)
            ordered = list(samples(args.cache,key))
            dry = [lap for lap in ordered if lap['dry']]
            count = args.count or (6 if year in (2025,2024) or circuit in ('madrid-gp','sepang-gp') else 4)
            laps = (dry or ordered)[:(1 if args.seed else count)]
            print(circuit,year,key,len(ordered),'Q3',len(dry),'dry',[(l['name'],l['lap_duration'],l['tyre']) for l in laps],flush=True)
            for lap in laps:
                api.lap(lap)
            if args.seed and dry:
                used.add(circuit)
        except FileNotFoundError as err:
            print('No public channel',circuit,year,err,flush=True)
        except (ValueError,KeyError,TypeError,requests.RequestException) as err:
            print('Failed',circuit,year,err,flush=True)
            errors.append(key)
    if errors:
        raise RuntimeError(errors)


if __name__=='__main__':
    main()
