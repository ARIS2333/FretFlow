"""Practice suggestions for the reviewed 422 layout. No PDF edits."""
from functools import lru_cache
from pathlib import Path
import json
from transcribe import extract

# One-based printed positions (including grace notes and tied continuations).
# These are additional unpicked destinations beyond grace slides and ties.
legato = {}
for bars,indices in [
    ([1], [4]), ([4,6,44,46,90,92],[-3,-1]), ([5,43,89],[-2]),
    ([9],[1]), ([11],[4,5]), ([17,21,55,59],[2]),
    ([18,19,22,23,56,57,60,61],[4]), ([25,63],[2]), ([26],[3]),
    ([27],[8]), ([28],[4]), ([33,71],[5]), ([50],[3]), ([66],[3]),
    ([75],[7]), ([79],[3])
]:
    for bar in bars:
        legato[bar]=indices

# Finger sequences in printed order. A dash holds the previous note.
patterns = {
    1:'11334',2:'-441333',3:'-13111',4:'2211333333',5:'-3333',
    6:'211333333',7:'111113',8:'3333',9:'3',10:'33',11:'32111',12:'-',
    17:'11142',18:'-1313331',19:'213133331',20:'11333311',22:'21313331',
    25:'2121',26:'1332221',27:'131222333',28:'13333131',29:'111113',
    30:'444312',31:'3333411',32:'1113',33:'22222211',34:'1',
    35:'1113122',36:'-13444',37:'-43111',38:'21133331',43:'13333',
    44:'213133333',45:'1311',47:'13134',48:'4431131',49:'111131',
    50:'3-33',51:'-',57:'2131111',58:'11311',62:'1133311',
    64:'1312221',65:'131222111',66:'1111131',72:'144333',
    73:'11441',74:'1231122',75:'212333313',76:'143313',77:'1111243',
    78:'1111241',79:'4212',80:'-3',96:'31',97:'14',98:'33',
    100:'1133',101:'321',102:'-331',103:'31433',104:'3311'
}
for source, repeats in {
    17:[21,55,59],18:[60],19:[23],20:[24],22:[56,61],25:[63],
    29:[67],30:[68],31:[69],32:[70],33:[71],35:[39,81,85],
    36:[40,82,86],37:[41,83,87],38:[42,84,88],43:[89],
    44:[46,90,92],45:[91],47:[93],48:[94],49:[95]
}.items():
    for n in repeats:
        patterns[n]=patterns[source]

@lru_cache(maxsize=2)
def suggestions(digest):
    track=json.loads(Path('melody.json').read_text())
    events=iter(e for e in track if len(e)>1)
    output=[]
    for n,notes in enumerate(extract(),1):
        row=[]
        fingers=patterns.get(n,"")
        assert len(notes)==len(fingers),n
        skip={i-1 if i>0 else len(notes)+i for i in legato.get(n,[])}
        j=0
        while j<len(notes):
            x,pitch,grace,tie=notes[j]
            if tie:
                row.append([x,None,'—'])
                j+=1
                continue
            tick,key,slide=next(events)
            assert tick//16+1==n and key==notes[j+int(grace)][1]
            assert slide==(pitch if grace else None)
            digit=int(fingers[j])
            # Eighth-note alternate picking, sixteenth grid in faster figures.
            down=tick%4==0
            if n in (29,30,67,68) or tick%2:
                down=tick%2==0
            if n==5 and grace:
                down=True
            row.append([x,digit,'—' if j in skip else ('↓' if down else '↑')])
            if grace:
                j+=1
                row.append([notes[j][0],int(fingers[j]),'—'])
            j+=1
        output.append(row)
    assert next(events,None) is None
    return output
