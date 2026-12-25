# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0","numpy==2.5.5"]
# ///
"""Survey crossings and water near the Downeaster. Run after ground.py coast."""
from collections import defaultdict
import json
import math
from pathlib import Path
import subprocess

import numpy as np
from shapely.geometry import LineString, shape
from shapely.affinity import affine_transform
from shapely.ops import nearest_points

from downeaster import OUT, PBF, distance, read

rail = json.loads((OUT/'coast.json').read_text())
grid = json.loads((OUT/'coastGround.json').read_text())
nodes = {i:(lat, lon) for i,lat,lon in rail['points']}
rows = list(nodes.values())
chain = np.cumsum([0] + [distance(a,b) for a,b in zip(rows, rows[1:])])
cache = Path('.cache/coast-3dep')
local, water = cache/'region.pbf', cache/'water.osm.pbf'
y,x = zip(*rows)
bounds = [min(x)-.008,min(y)-.006,max(x)+.008,max(y)+.006]
subprocess.run(['osmium','extract','-O','-s','smart','-b',','.join(map(str,bounds)),'-o',local,PBF],check=True)
p,n,w = read('tags-filter', local, 'w/highway')
widths = dict(trunk=13, primary=11, secondary=9.5, tertiary=8, unclassified=6.5, residential=6, service=4)
roads = defaultdict(list)
for way,(t,ids) in w.items():
    for j,i in enumerate(ids):
        if i in nodes:
            for k in [j-1,j+1]:
                if 0 <= k < len(ids):
                    roads[i].append((p[ids[k]],t['highway']))
features = []
# Union Street's east sidewalk shares a node with the rail but lacks
# railway=crossing. Include the footway in the same clearance survey.
walk = 13064520343
assert walk in w[1421647268][1]
for i,s in [*rail['crossings'], (walk,round(float(chain[list(nodes).index(walk)]),2))]:
    legs = roads[i]
    if not legs:
        print('No adjoining road:',i)
        continue
    (lat,lon),kind = legs[0]
    (a,b) = legs[1][0] if len(legs)>1 else p[i]
    angle = math.atan2(lat-a,(b-lon)*math.cos(math.radians(lat)))
    features.append(dict(at=s, node=i, angle=round(angle,5), width=widths.get(kind,2)))
for k,(way,s,_,bridge) in enumerate(rail['spans']):
    if bridge:
        end = rail['spans'][k+1][1]
        features.append(dict(at=round((s+end)/2,2), way=way, span=round(end-s,2)))

# Clip only mapped water polygons. Estimate their surface from the local
# DEM, never use an assumed river width or flood the centre of an embankment.
subprocess.run(['osmium','tags-filter','-O','-o',water,local,'wr/natural=water','wr/waterway=riverbank'],check=True)
geo = subprocess.check_output(['osmium','export','-f','geojsonseq',water],text=True)
kx,ky=111195*math.cos(math.radians(y[0])),111195
axis=LineString([((a-x[0])*kx,(b-y[0])*ky) for a,b in zip(x,y)])
dist=np.cumsum([0]+[math.dist(a,b) for a,b in zip(axis.coords,list(axis.coords)[1:])])
zone=axis.buffer(180)
def polygons(g):
    if g.geom_type=='Polygon':
        if not g.is_empty and not g.interiors and g.area>250: yield g
    elif hasattr(g,'geoms'):
        for sub in g.geoms: yield from polygons(sub)
for record in geo.splitlines():
    if not record: continue
    f=json.loads(record)
    if f['geometry']['type'] not in ('Polygon','MultiPolygon'): continue
    g=affine_transform(shape(f['geometry']),[kx,0,0,ky,-x[0]*kx,-y[0]*ky])
    if not g.intersects(zone): continue
    for poly in polygons(g.buffer(0).intersection(zone).simplify(1)):
        a,b=nearest_points(axis,poly)
        along=axis.project(a)
        s=float(np.interp(along,dist,chain))
        # Reject an unresolvable bank, including water below a road in the DEM.
        samples=[]
        for j in range(max(0,int(s/25)-12),min(len(grid['ground']),int(s/25)+13)):
            d=np.interp(j*25,chain,dist)
            base=axis.interpolate(d)
            before,after=axis.interpolate(max(0,d-1)),axis.interpolate(d+1)
            theta=math.atan2(after.y-before.y,after.x-before.x)
            for off,z in zip(grid['offsets'],grid['ground'][j]):
                if poly.contains(type(base)(base.x-off*math.sin(theta),base.y+off*math.cos(theta))):
                    samples.append(z)
        if not samples: continue
        height=float(np.median(samples))/10+.04
        ring=[[round(a.x-u,1),round(v-a.y,1)] for u,v in list(poly.exterior.coords)[:-1]]
        features.append(dict(at=round(s,2),water=ring,level=round(height,2)))
(OUT/'coastFeatures.json').write_text(json.dumps(features,separators=(',',':'))+'\n')
print(len(features), 'features,', sum('water' in f for f in features),'ponds and river sections')
