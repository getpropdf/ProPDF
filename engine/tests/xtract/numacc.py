import json,sys,re
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from score import score_doc, norm
res=json.load(open(sys.argv[1]))
isnum=re.compile(r'^[\d,.\-()%]+$')
for f,r in sorted(res.items()):
    if not r.get('ocrPages'): continue
    gt=json.load(open(f+'.json')); s=score_doc(gt,r['sheets'][0]['rows'])
    # recount over all aligned pairs using a looser pass: compare every want/got pair the scorer reported + exact rows
    import difflib
    rows=r['sheets'][0]['rows']
    out=[{j:norm(c['v']) for j,c in enumerate(row) if c and norm(c['v'])} for row in rows]
    allvals=[v for c in out for v in c.values()]
    exp=[norm(v) for x in gt['rows'] if x['t']=='row' for v in x['cells'] if norm(v)]
    nums=[v for v in exp if isnum.match(v)]; txt=[v for v in exp if not isnum.match(v)]
    from collections import Counter
    have=Counter(allvals)
    def hit(vs):
        c=Counter(vs); return sum(min(n,have[v]) for v,n in c.items())
    wrongnums=[v for v in set(nums) if have[v]<Counter(nums)[v]]
    print('%-22s numbers %d/%d  text %d/%d   missing numbers: %s'%(f.split('/')[-1],hit(nums),len(nums),hit(txt),len(txt),wrongnums[:8]))
