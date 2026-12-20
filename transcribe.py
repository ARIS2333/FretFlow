"""Extract string, fret, grace and tie data from the six pages of 星降る海."""
import json
from pathlib import Path
import pymupdf

# Manually read rhythmic onsets from the beams, rests and dots.
# Hex digits count sixteenths within a 4/4 bar. '-' ends a sounding note.
rhythm = {}
def group(numbers, pattern):
    for n in numbers:
        rhythm[n] = pattern

group([1], '68ace')
group([2], '0-68ace')
group([3,37,41,83,87], '0246-e')
group([4,6,27,44,65,75,90,92], '02468ace')
group([5,43,45,89,91], '0-68-e')
group([7,35,39,49,81,85,95], '0-68ace')
group([8], '0e')
group([9], '0')
group([10], 'e')
group([11], '046a')
group([12], '0-')
group([17,21,55,59], '468ce')
group([18,22,56,60], '02468-ef')
group([19,23,61], '02468-ce')
group([20,24,62], '0248ac')
group([25,63], '468e')
group([26,64], '02468e')
group([28], '0468cde')
group([29,67], '024-abc')
group([30,68], '024-ace')
group([31,69], '02368c')
group([32,70], '0-ace')
group([33,71], '0468ac')
group([34], 'c')
group([36,40,82,86], '0-6ace')
group([38,42,84,88], '02468ce')
group([46], '02468ace')
group([47], '0-68ce')
group([48,94], '0468ce')
group([50], '08ce')
group([51], '0-')
group([57], '0246-ace')
group([58], '048ac')
group([66], '0468cde')
group([72], '468ce')
group([73], '0-8ace')
group([74], '0468c')
group([76], '0468ce')
group([77,78], '0468ace')
group([79], '0ace')
group([80], '0-c')
group([93], '0-68ce')
group([96], '0e')
group([97], '0-e')
group([98], '0-')
group([100], 'ace')
group([101], '046')
group([102], '0-ace')
group([103], '048ce')
group([104], '0ce')

# Rest onset within each measure.
rests = {2:4,3:12,5:4,7:4,12:8,18:12,19:10,22:12,23:10,29:6,30:6,32:8,
         35:4,36:4,37:12,39:4,40:4,41:12,43:4,45:4,47:4,49:4,51:12,
         56:12,57:8,60:12,61:10,67:6,68:6,70:8,73:4,80:4,81:4,82:4,
         83:12,85:4,86:4,87:12,89:4,91:4,93:4,95:4,97:12,98:8,102:4}

def extract():
    pages = json.loads(Path('bars.js').read_text().split('pages=')[1].split('export')[0])
    with pymupdf.open('Resource/422-星降る海/星降る海.pdf') as doc:
        for page, rows in zip(doc, pages, strict=True):
            spans = [s for b in page.get_text('dict')['blocks'] for line in b.get('lines', [])
                     for s in line['spans'] if 'Arial' in s['font']]
            for y, *edges in rows:
                for left, right in zip([23]+edges, edges+[457]):
                    notes = []
                    for s in spans:
                        x = sum(s['bbox'][::2]) * 0.404
                        h = s['origin'][1] * 0.808 - y
                        if left < x < right and -1 < h < 30:
                            string = round((h-2)/5.15)
                            fret = int(s['text'].strip('()'))
                            pitch = [64,59,55,50,45,40][string] + fret
                            notes.append((x,pitch,s['size'] < 6,'(' in s['text']))
                    yield sorted(notes)

def transcribe():
    events = []
    for n, notes in enumerate(extract(), 1):
        pattern = rhythm.get(n,'')
        base = (n-1)*16
        if not notes or pattern[:1] not in ('0',''):
            events.append([base])
        positions = []
        for char in pattern:
            if char == '-':
                positions.append(rests[n] if '-' not in pattern[:len(positions)] else 12)
            else:
                positions.append(int(char,16))
        assert positions == sorted(set(positions)), (n,positions)
        it = iter(notes)
        for char, pos in zip(pattern, positions):
            if char == '-':
                events.append([base+pos])
                continue
            x,key,grace,tie = next(it)
            slide = None
            if grace:
                slide = key
                x,key,_,tie = next(it)
            if not tie:
                events.append([base+pos,key,slide])
        assert not list(it), n
    return events

if __name__ == '__main__':
    events = transcribe()
    Path('melody.json').write_text(json.dumps(events))
    print(sum(len(e)>1 for e in events),'notes')
