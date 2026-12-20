"""Compile a reviewed phrase plan against the actual PDF and player events."""
import json
import hashlib
import sys
from pathlib import Path
from pipeline import analyze_pdf

OPEN = [64,59,55,50,45,40]
SCALE = [0,2,4,5,7,9,11]
KEYS = 'C C♯ D E♭ E F F♯ G A♭ A B♭ B'.split()

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def build(plan):
    pdf = Path('Resource') / plan['pdf']
    positions = []
    bars, events, issues = analyze_pdf(pdf,positions)
    require(not issues, f'需先校对小节 {issues}')
    if plan.get('timing'):
        events = json.loads(Path(plan['timing']).read_text())
    changes = [((n-1)*16+t,r) for n,t,r in plan['changes']]
    require(changes[0][0]==0 and all(a[0]<b[0] for a,b in zip(changes,changes[1:])), '换把顺序错误')
    require(all(1<=n<=len(bars) and 0<=t<16 and r in plan['regions'] for n,t,r in plan['changes']), '换把超出范围')
    used = {r:set() for r in plan['regions']}
    timeline = []
    require(sum(len(e)>1 for e in events)==len(positions), '音符数量不匹配')
    it = iter(positions)
    for e in events:
        tick=e[0]
        if len(e)==1:
            timeline.append([tick])
            continue
        n,string,fret,grace = next(it)
        require(tick//16+1==n,f'第 {n} 小节对位错误')
        region=next(r for start,r in reversed(changes) if start<=tick)
        require(bool(grace)==(e[2] is not None),f'第 {n} 小节装饰音不匹配')
        for (s,f),pitch in [((string,fret),e[1])] + ([(grace,e[2])] if grace else []):
            require(0<=f<=22 and OPEN[s-1]+f==pitch,f'第 {n} 小节弦品与音高不匹配')
            used[region].add((s,f))
        timeline.append([tick,string,fret,grace])
    maps={}
    for region,(key,root,lo,hi,tip) in plan['regions'].items():
        require(KEYS[root%12]==key and 0<=lo<=hi<=22, f'{region} 调性或范围错误')
        actual=used[region]
        def midi(pos):
            return OPEN[pos[0]-1]+pos[1]
        low=(min(map(midi,actual))-root)//12
        high=(max(map(midi,actual))-root+11)//12
        high=max(high,low+1)
        points=set(actual)
        # Fill only missing pitches, one location per pitch.
        for k in range(low*12,high*12+1):
            if k%12 not in SCALE or root+k in map(midi,points):
                continue
            candidates=[(s,root+k-base) for s,base in enumerate(OPEN,1) if 0<=root+k-base<=22]
            require(candidates,f'{region} 超出 22 品音域')
            points.add(min(candidates,key=lambda a:(max(0,lo-a[1],a[1]-hi),abs(a[1]-(lo+hi)/2))))
        markers=[]
        for s,f in sorted(points):
            octave,degree=divmod(midi((s,f))-root,12)
            label=(str(SCALE.index(degree)+1) if degree in SCALE else
                   plan.get('spellings',{}).get(region,{}).get(str(degree)))
            require(label, f'{region} 请核对变化音，距 Do {degree} 个半音')
            markers.append([s,f,label,octave,(s,f) in actual])
        maps[region]=dict(key=key,lo=lo,hi=hi,tip=tip,markers=markers)
        print(region, key, len(actual),'used,',len(markers)-len(actual),'added',
              'outside:',sorted((s,f) for s,f in actual if not lo<=f<=hi))
    return dict(digest=hashlib.sha256(pdf.read_bytes()).hexdigest(),pdf=plan['pdf'],changes=changes,maps=maps,timeline=timeline,events=events)

if __name__=='__main__':
    data=build(json.loads(Path(sys.argv[1]).read_text()))
    out=Path('Resource')/data['pdf']
    dest=out.parent/'.fretflow'/'fretboard.json'
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
    print(dest)
