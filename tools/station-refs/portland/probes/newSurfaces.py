# newSurfaces.py leg km a0 a1 l0 l1 y0 y1 OLD NEW: surfaces that only NEW has in a box, by mesh
import json,gzip,sys
from collections import defaultdict
leg,km=sys.argv[1],float(sys.argv[2]);a0,a1,l0,l1,y0,y1=map(float,sys.argv[3:9])
def load(d):
    j=json.loads(gzip.open(f'{d}/{leg}/layers-{km:.3f}-surfaces.json.gz').read());n=j['side'];g=defaultdict(list)
    for k in range(0,len(j['hits']),3):
        i=j['hits'][k];a=n*.75-(i//n+.5)*1.5;l=n*.75-(i%n+.5)*1.5;y=j['hits'][k+1]/100-j['railY']
        if a0<=a<=a1 and l0<=l<=l1 and y0<=y<=y1:
            s=j['surfaces'][j['hits'][k+2]];g[(s['mesh'][-45:],s['surf'],s['rgb'])].append((a,l,y))
    return g
o,n=load(sys.argv[9]),load(sys.argv[10])
for k in sorted(set(o)|set(n)):
    p=n.get(k,[]);f=lambda p:' '.join(f'{min(q[i] for q in p):.1f}..{max(q[i] for q in p):.1f}' for i in range(3)) if p else '-'
    print(k,len(o.get(k,[])),len(p),f(o.get(k,[])),'|',f(p))
