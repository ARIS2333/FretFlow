from pathlib import Path
import json
from pipeline import analyze_pdf, timing
folder = Path('Resource/422-星降る海')
bars, events, issues = analyze_pdf(folder/'星降る海.pdf')
reference = json.loads(Path('melody.json').read_text())
assert len(bars)==106 and not issues
assert [e[1:] for e in events if len(e)>1]==[e[1:] for e in reference if len(e)>1]
assert len([e for e in events if len(e)>1])==490
assert all(a[0]<b[0] for a,b in zip(events,events[1:]))
bpm,offset,uncertain=timing(folder/'星降る海-伴奏.mp3',len(bars),'')
assert bpm==101 and abs(offset-.38)<.05 and not uncertain
print(len(bars), bpm, offset, 'OK')
