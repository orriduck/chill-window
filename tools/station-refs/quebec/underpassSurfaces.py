"""Apply retained exterior planes, preserving the existing common height datum.
Run under the bake lock after the primary road survey. Unknown covered spans
are explicit interpolation; rejected upper-deck returns are never controls.
"""
from pathlib import Path
import json,math,hashlib
root=Path(__file__).resolve().parents[3]
controls=root/'docs/landscape/stations/road-heights/quebec-city-underpass-controls.json'
data=json.loads(controls.read_text())
profile_path=root/'docs/landscape/stations/road-heights/quebec-city.json'
profile=json.loads(profile_path.read_text())
shape_path=root/'docs/landscape/stations/road-registration/quebec-city-road-shapes.json'
shapes=json.loads(shape_path.read_text())
b=math.radians(164.2);kx=6371008.8*math.pi/180*math.cos(math.radians(46.8187093));ky=6371008.8*math.pi/180
def local(p):
    e,n=(p[0]+71.2144405)*kx,(p[1]-46.8187093)*ky
    return [e*math.sin(b)+n*math.cos(b),-e*math.cos(b)+n*math.sin(b)]
for way in data['ways']:
    rows=sorted(way['observations'],key=lambda r:r['sourceSFromWayStartM'])
    valid=[r for r in rows if r['qualifiedExposedCandidate']]
    if len(valid)<2 or valid[0]['sourceSFromWayStartM']>25 or rows[-1]['sourceSFromWayStartM']-valid[-1]['sourceSFromWayStartM']>25:
        raise ValueError(f"Unqualified endpoint coverage: {way['osmId']}")
    for p,q in zip(valid,valid[1:]):
        if q['sourceSFromWayStartM']-p['sourceSFromWayStartM']>way['maximumInterpolatedGapM']:
            raise ValueError(f"Unobserved gap exceeds retained source constraint: {way['osmId']}")
    points=[];inferred=[]
    for row in rows:
        s=row['sourceSFromWayStartM']
        if row['qualifiedExposedCandidate']:y=row['DSMPlaneM_CGVD2013']
        else:
            if s<valid[0]['sourceSFromWayStartM']:p,q=valid[:2]
            elif s>valid[-1]['sourceSFromWayStartM']:p,q=valid[-2:]
            else:p,q=next((p,q) for p,q in zip(valid,valid[1:]) if p['sourceSFromWayStartM']<=s<=q['sourceSFromWayStartM'])
            slope=(q['DSMPlaneM_CGVD2013']-p['DSMPlaneM_CGVD2013'])/(q['sourceSFromWayStartM']-p['sourceSFromWayStartM'])
            if s<valid[0]['sourceSFromWayStartM'] or s>valid[-1]['sourceSFromWayStartM']:slope=max(-.08,min(.08,slope))
            y=p['DSMPlaneM_CGVD2013']+slope*(s-p['sourceSFromWayStartM'])
            method='interpolated exterior planes' if valid[0]['sourceSFromWayStartM']<s<valid[-1]['sourceSFromWayStartM'] else 'bounded exterior endpoint continuation'
            same=way.get('endpointSameNode')
            if same and ((same['atStart'] and row is rows[0]) or (not same['atStart'] and row is rows[-1])):
                other=next(w for w in profile['ways'] if w['osmId']==same['otherWay'])
                y=other['points'][-1 if same['otherEnd'] else 0][2];method=f"existing qualified road through same OSM node {same['node']}"
            inferred.append({'s':s,'heightM':y,'method':method})
        points.append([*local(row['lonLat']),y])
    profile['ways']=[r for r in profile['ways'] if r['osmId']!=way['osmId']]+[{'osmId':way['osmId'],'points':points,'exteriorPlaneControls':str(controls.relative_to(root)),'inferred':inferred}]
    shapes['ways']=[r for r in shapes['ways'] if r['osmId']!=way['osmId']]+[{'osmId':way['osmId'],'osmVersion':way['osmVersion'],'timestamp':way['timestamp'],'nodes':way['nodes'],'points':[local(p) for p in way['lonLat']],'tags':way['tags'],'sourceHeightBoundary':way['separateUnobservedContinuation']}]
profile['source']['underpassControls']={'path':str(controls.relative_to(root)),'sha256':hashlib.sha256(controls.read_bytes()).hexdigest()}
profile_path.write_text(json.dumps(profile,separators=(',',':'))+'\n');shape_path.write_text(json.dumps(shapes,indent=2)+'\n')
print(json.dumps({'addedSourceProfiles':[w['osmId'] for w in data['ways']],'totalProfiles':len(profile['ways'])}))
