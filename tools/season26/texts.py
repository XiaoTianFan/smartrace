"""Compile the venue translations, including sources and corner names.
Run after roads.py. Labels are display-only. Corner IDs are stable in
saved lines, calibration evidence, speed gates, sign posts and replays.
"""
from pathlib import Path
import json
import re
from pull import DATA, ROOT, INDEX


def read(path):
    return json.loads(path.read_bytes())


REGIONS=('americas','asia','europe')
PLACES={k:v for r in REGIONS for k,v in read(DATA/f'places-{r}.json').items()}


def name(key,number,lang,fallback):
    return PLACES.get(key,{}).get(str(number),{}).get(lang,fallback)


def compile_text():
    words={}
    for region in REGIONS:
        source=read(DATA/f'sources-{region}.zh.json')
        for k,v in source.items():
            words.setdefault(k,v)
    words.update({
        'Timing gates registered to the modeled forward lap. See circuit sources for the reference edition.':
            '计时点已对齐到正向赛道，参考年份见赛道资料来源。',
        'Corner intervals, surface widths, camber and relative heights are reconstructed estimates. Reverse laps are hypothetical.':
            '弯道区间、路面宽度、横向倾角和相对高程为重建估计值。反向圈为假想跑法。',
        'Timing line at 0 m':'计时线处为零米',
        'Position registered along this exact configuration with a timing prior and local branch search. Heights are smoothed.':
            '按本布局的计时数据和邻近路段匹配定位，高程经过平滑处理。',
        'MIT. Projected, registered, smoothed and scaled to the published lap length.':
            'MIT 许可。平面投影和对齐后进行平滑处理，并按公布的单圈长度缩放。',
    })
    plan='Local shape checks, handedness and timing stations. Diagram strokes are symbolic.'
    for track in read(ROOT/'src/data/tracks-season26.json'):
        key=track['id']
        spec=read(DATA/f'{key}.json')
        zh=spec['zh']
        for k in ['name','shortName','description']:words[track[k]]=zh[k]
        for turn in track['corners']:
            number=turn['id'][1:]
            label=turn['label']
            if not number.isdigit() or re.fullmatch('T[0-9]+',label):continue
            translated=name(key,number,'zh',zh['corners'][int(number)-1])
            if not re.search(r'[一-龥]',translated):
                translated+=' 弯'
            words.setdefault(label,translated)
        for note in track['modelNotes']:
            m=re.search(r'Geographic trace ([\d.]+) m\..*scale of ([\d.]+) register',note)
            if m:
                words[note]=f'地理轨迹长 {m[1]} 米。局部修正后乘以统一比例 {m[2]}，与公布的赛道长度对齐。'
            assert note in words,(key,note)
        for ref in track['sources']:
            title=ref['title']
            note=ref['notes']
            if ref['id']==key+'-trace':
                words[title]='Tomislav Bacinger · F1 赛道地理轨迹 · '+INDEX[key]['map']
            elif ref['id']==key+'-plan':
                words[title]='国际汽联 · '+zh['shortName']+'赛道图'
                extra=note.removeprefix(plan).strip()
                words[note]='用于核对局部形状、弯向及计时点。示意图中的线宽不表示实际赛道宽度。'+(words[extra] if extra else '')
            elif ref['id']==key+'-height':
                words[title]=title.replace(' qualifying',' 年排位赛')
                num=note.split()[1].rstrip('.')
                words[note]=f'第 {num} 圈。沿赛道对齐后平滑处理的相对高程，定位数据的分辨率有限。'
            assert title in words and note in words,(key,title,note)
    out=ROOT/'src/i18n/season26.zh.json'
    out.write_text(json.dumps(words,ensure_ascii=False,indent=2)+'\n')
    print('Localized',len(words),'display strings')


if __name__=='__main__':
    compile_text()
