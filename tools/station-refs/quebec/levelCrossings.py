"""Retain true service-road crossings and their common source rail nodes.
Run under the bake lock, before fitSourceYard.mjs and registerScenery.mjs.
The source extract is OSM data, not a road or rail height observation.
"""
from pathlib import Path
import xml.etree.ElementTree as ET
import json, math, hashlib
root=Path(__file__).resolve().parents[3]
source=root/'docs/landscape/stations/road-registration/quebec-city-level-crossings.osm'
tree=ET.parse(source).getroot()
nodes={int(n.attrib['id']):n for n in tree.findall('node')}
ways={int(w.attrib['id']):w for w in tree.findall('way')}
def tags(e):return {t.attrib['k']:t.attrib['v'] for t in e.findall('tag')}
def local(n):
    e=(float(n.attrib['lon'])+71.2144405)*6371008.8*math.pi/180*math.cos(math.radians(46.8187093))
    north=(float(n.attrib['lat'])-46.8187093)*6371008.8*math.pi/180
    b=math.radians(164.2)
    return [e*math.sin(b)+north*math.cos(b),-e*math.cos(b)+north*math.sin(b)]
def ids(w):return [int(n.attrib['ref']) for n in w.findall('nd')]
road_ids=[i for i,w in ways.items() if tags(w).get('highway')]
rail_ids=[i for i,w in ways.items() if tags(w).get('railway')=='rail']
path=root/'docs/landscape/stations/road-registration/quebec-city-road-shapes.json'
shape=json.loads(path.read_text())
shape['ways']=[w for w in shape['ways'] if w['osmId'] not in road_ids]
for i in road_ids:
    w=ways[i];ns=ids(w)
    shape['ways'].append({'osmId':i,'osmVersion':int(w.attrib['version']),'timestamp':w.attrib['timestamp'],'nodes':ns,'points':[local(nodes[n]) for n in ns],'tags':tags(w),'preserveAccess':True})
network_path=root/'docs/landscape/stations/rail-network/quebec-city.json'
network=json.loads(network_path.read_text())
crossings=[]
for rail in rail_ids:
    row=next(i for i,r in enumerate(network['rails']) if r['id']==f'way/{rail}')
    ns=ids(ways[rail]);network['rails'][row].update(local=[local(nodes[n]) for n in ns],nodes=ns)
    crossings.extend({'node':n,'point':local(nodes[n]),'railRow':row,'railWay':rail,'roadWays':[i for i in road_ids if n in ids(ways[i])]} for n in ns if tags(nodes[n]).get('railway')=='level_crossing' and any(n in ids(ways[i]) for i in road_ids))
network['sourceInputs']=[r for r in network['sourceInputs'] if r['filename']!=source.name]+[{'filename':source.name,'sha256':hashlib.sha256(source.read_bytes()).hexdigest()}]
shape['levelCrossings']=crossings
path.write_text(json.dumps(shape,indent=2)+'\n');network_path.write_text(json.dumps(network,separators=(',',':'),ensure_ascii=False)+'\n')
print(json.dumps({'rails':rail_ids,'roads':road_ids,'crossings':shape['levelCrossings']}))
