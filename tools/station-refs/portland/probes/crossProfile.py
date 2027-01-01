import json,gzip,sys
# crossProfile.py DIR leg km a l0 l1 : surfaces across at a
def load(d,leg,km):
    j=json.loads(gzip.open(f'{d}/{leg}/layers-{km:.3f}-surfaces.json.gz').read());n=j['side'];c={}
    for k in range(0,len(j['hits']),3): c.setdefault(j['hits'][k],[]).append((j['hits'][k+1]/100-j['railY'],j['surfaces'][j['hits'][k+2]]))
    return n,c
leg,km=sys.argv[1],float(sys.argv[2]);A=[float(x) for x in sys.argv[3].split(',')];l0,l1=map(float,sys.argv[4:6])
D=[load(d,leg,km) for d in sys.argv[6:]]
for a in A:
    print('a',a);l=l0
    while l<=l1:
        o=[]
        for n,c in D:
            i=int((n*.75-a)//1.5)*n+int((n*.75-l)//1.5);t=[y for y,s in c.get(i,[]) if 'Terrain' in s['mesh']];r=[(y,s['surf']) for y,s in c.get(i,[]) if 'Roads' in s['mesh']];w=[y for y,s in c.get(i,[]) if 'water' in s['mesh']]
            o.append(f"land {max(t) if t else 99:6.2f} road {' '.join(f'{y:.2f}/{u}' for y,u in r):18s} {'W%.1f'%w[0] if w else '':6s}")
        print(f'{l:6.1f}',' | '.join(o));l+=1.5
