"""Vector TAB + numbered notation, standard tuning, constant 4/4."""
from collections import defaultdict
import pymupdf

def analyze_pdf(path, positions=None):
    bars, events, issues = [], [], []
    with pymupdf.open(path) as doc:
        for page in doc:
            drawings = page.get_drawings()
            rows = defaultdict(list)
            for item in drawings:
                r = item['rect']
                if item['type']=='f' and .5<r.width<1 and 31<r.height<33:
                    rows[round(r.y0,1)].append(r.x1)
            if not rows:
                raise ValueError('未识别到六线谱')
            spans = [((s['bbox'][0]+s['bbox'][2])/2,s['origin'][1],s['size'],s['text'].strip(),s['font'])
                     for b in page.get_text('dict')['blocks'] for l in b.get('lines',[]) for s in l['spans']]
            for y, edges in sorted(rows.items()):
                marks = [d['rect'] for d in drawings if y-30<d['rect'].y0<y-12]
                left = 28.35
                for right in sorted(edges):
                    if right-left<10:
                        continue
                    base = len(bars)*16
                    bars.append(dict(p=page.number,x=left*.808,y=y*.808,w=(right-left)*.808))
                    digits = [(r.x0,"-",4) for r in marks if left<r.x0<right and r.height<.1 and 6.9<r.width<7.3]
                    tab = []
                    for x,h,size,t,font in spans:
                        if not left<x<right: continue
                        if abs(h-y+23.5)<2 and 9<size<11 and t.isdigit():
                            lines=sum(r.x0<=x<=r.x1 and .5<r.height<.9 and r.width>4 and r.y0>h for r in marks)
                            dotted=any(3<r.x0-x<7 and abs(r.y0-h+4)<1 and 1.5<r.width<2 for r in marks)
                            digits.append((x,t,(6 if dotted else 4)>>lines))
                        if 'Arial' in font and -1<h-y<36 and t.strip('()').isdigit():
                            string=round((h-y-2.3)/6.378)
                            if 0<=string<=5:
                                tab.append((x,[64,59,55,50,45,40][string]+int(t.strip('()')),size<6,'(' in t,string+1,int(t.strip('()'))))
                    left=right
                    tab.sort()
                    # Some eighth-rest underlines start at the following grace note.
                    digits.sort()
                    if (sum(z for _,_,z in digits)==18 and len(digits)>1
                            and digits[-2][1:]==('0',4) and digits[-1][2]==2
                            and len(tab)>=2 and tab[-2][2]):
                        digits[-2]=(digits[-2][0],'0',2)
                    onset=0
                    local=[]
                    slide=None
                    for x,t,duration in sorted(digits):
                        if t=='0':
                            local.append([base+onset])
                        elif tab and tab[0][0]<x+3:
                            while tab and tab[0][2]:
                                grace=tab.pop(0)
                                slide=grace[1]
                            if tab and abs(tab[0][0]-x)<3:
                                _,key,_,tie,string,fret=tab.pop(0)
                                if not tie and positions is not None:
                                    positions.append((len(bars),string,fret,grace[4:] if slide else None))
                                if not tie: local.append([base+onset,key,slide])
                                slide=None
                        onset+=duration
                    if onset!=16 or tab or slide or not digits:
                        issues.append(len(bars))
                        local=[[base]]
                    events.extend(local)
    events.append([16*len(bars)])
    return bars,events,issues

import re
import subprocess
import numpy as np
from functools import lru_cache

def timing(audio, count, names):
    raw = subprocess.check_output(['ffmpeg','-v','error','-nostdin','-i',str(audio),
                                   '-t','1200','-ar','8000','-ac','1','-f','f32le','-'],timeout=45)
    samples = np.frombuffer(raw,dtype='<f4')
    seconds = len(samples)/8000
    if seconds<4 or seconds>=1200:
        raise ValueError('伴奏长度不适合自动分析')
    frames = np.lib.stride_tricks.sliding_window_view(samples,256)[::40]
    window = np.hanning(256)
    chunks=[]
    for i in range(0,len(frames),2048):
        spectrum=np.abs(np.fft.rfft(frames[i:i+2048]*window))
        chunks.append(np.maximum(0,np.diff(np.log1p(spectrum),axis=0,prepend=spectrum[:1])).sum(axis=1))
    flux=np.concatenate(chunks)
    indices=np.flatnonzero(flux>np.percentile(flux,92))
    if not len(indices):
        raise ValueError('未检测到节拍')
    times=indices/200+.016
    weights=flux[indices]
    nominal=count*240/seconds
    hints=re.findall(r'bpm[ _-]?(\d{2,3})',names,re.I)
    candidates=[n for n in range(35,241) if abs(n-nominal)<max(4,nominal*.09)]
    if not candidates:
        raise ValueError('伴奏与谱面长度不匹配')
    def strength(n):
        phase=np.exp(2j*np.pi*times*n/60)
        return (abs(weights@phase)+.55*abs(weights@(phase**2)))/weights.sum()
    scores={n:strength(n) for n in candidates}
    bpm=max(candidates,key=lambda n:scores[n]+(.08 if str(n) in hints else 0))
    period=60/bpm
    bins=round(period*200)
    histogram=np.bincount((times%period/period*bins).astype(int),weights=weights,minlength=bins)
    smooth=sum(np.roll(histogram,i) for i in range(-3,4))
    phase=smooth.argmax()*period/bins
    first=times[0]
    offset=phase+round((first-phase)/period)*period
    uncertain=scores[bpm]<.18 or abs(seconds-count*4*period)>period*5 or (hints and str(bpm) not in hints)
    return bpm,round(float(offset),3),bool(uncertain)

@lru_cache(maxsize=64)
def prepare(pdf,audio,names,signature):
    bars,notes,issues=analyze_pdf(pdf)
    bpm,offset,uncertain=timing(audio,len(bars),names)
    return dict(bars=bars,notes=notes,issues=issues,bpm=bpm,offset=offset,uncertain=uncertain)
