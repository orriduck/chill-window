# Tadoussac verification

Hold for review. The inspection lists and the separate whole-leg checks below are both part of strict Pass 1.

## Geometry

The proposed alignment is 73,481 m on the survey and 73,445 m in the ride after distance fitting. Departure remains at 47.6245188, −70.1414497, 7.3 m, 14.1°, left. Arrival remains at 48.142757, −69.711420, 23.1 m, 100°, right. The next segment must replace the temporary straight outgoing tangent with the actual Baie-Comeau approach. The sign is an estimate. The image depicts the real chapel and hotel, with credit to Nowisaod under CC BY-SA 3.0 in the illustration catalogue.

| Station | Inbound p90 / max m | Outbound p90 / max m |
|---|---:|---:|
| La Malbaie | 0.53 / 1.93 | 0.40 / 1.05 |
| Tadoussac | 0.23 / 0.40 | 0.00 / 0.00 |

Survey km 63.117 to 63.317 leaves 200 m of daylight before the 10,000 m bore. The exit precedes the stop by 164 m, leaving 24 m to the platform. Over the island approach the lining and portal widen with track spacing to 8.76 m. A mesh ray check samples both carriage envelopes, and the moving train tests cover both directions. The fitted profile minimum is −269.57 m against the assumed −240 m trench. This fictional alignment has no verified bathymetry.

## Strict scans

| Corridor | Reference P0 / P1 / P2 | Final P0 / P1 / P2 | Added | Worsened | Gone | Fresh |
|---|---|---|---|---|---|---|
| La Malbaie to Tadoussac | 65 / 82 / 151 | 0 / 23 / 162 | 0 / 6 / 81 | 0 / 6 / 46 | 62 / 62 / 76 | 0 / 12 / 127 |
| Québec City to La Malbaie | 0 / 136 / 303 | 0 / 136 / 303 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |

The first row compares the initial proposal rebased onto 5cd2ef63 with this revision. The new leg has no open baseline on main. The second uses the full strict comparison with 7c4fcca4. Fault matching can pair different levels. See inspection.md for all current rows and changes.md for each changed observation. The remaining street clearance, missing connections, grades, shore building and terrain step prevent a clean scenery verdict. All 51 remaining suspended-street rows measure P2.

Four additional whole-leg P0 diagnostics remain open on the new leg. The urban-cover rule flags the forest tunnel at survey km 4.280–7.100 and the fjord bore at 63.317–73.317. The stop terrace carries its own rock cap, and the forest tunnel uses mountain lining. The two terrain messages flag 603 encoded cells below −150 m and the 71.3‰ peak grade. Those cells encode height relative to rail. Adding back each corresponding rail sample yields elevations from −4.25 to +97.28 m. The grade genuinely exceeds the 45‰ screen. A 10 km crossing limited to 45‰ could descend only about 225 m and return to the same height. No checks or thresholds in Pass 1 were changed.

## Checks

TypeScript, build, docs, asset budgets, release checks and Wrangler dry run passed. Initial JS totals 534.3 KB gzip. The station pack occupies 422,556 B raw and 202,164 B gzip. The hero uses 12 draws and 8,658 triangles. Only Tadoussac was baked. The CI-mode release run skipped global prebuild and stopped at three stale ground fixtures for Osceola–Galesburg, Waterville–Jackman and Jackman–Saint-Georges. Remaining checks ran separately. Ten open-air samples here give median terrain error 6.3 m and worst 35.3 m.

Focused Vitest passed 89 of 90 tests, including seamlessRide 4/4, aboutPage 4/4 and the two local station fits. The network-wide realTrack assertion remains red at Denver, Fort Morgan, Hastings, Jackman, Lincoln, McCook and Waterville. The scoped crossing, road and Tadoussac rerun passed 7/7. The road inventory checks now use the 221 public roads and 26 crossings of this specific sparse extract. Every clearance assertion still runs. All Vitest runs used one worker.

The intermediate test:areas run covered core, train, track, roads, land, stations, ui and tools. It recorded 1,107 passes and 22 failures in 264 files before the last fixes and main update. Follow-up runs passed 109/109 across the affected global segment, road, deck, region and city-cutting suites. The estimated station sign still fails the photo-only assertion. No photo can verify signage on an unbuilt station. Network, scenery and fixture failures outside this corridor remain in the broad run.

## Visual record

All game views are from WebGPU. The two windows use the lounge seats on opposite sides. The after frames use identical served HTML, entry script and station pack bytes across the day and evening series. The scene tool used temporary debug poses and a saved ride. The station face has three glazed end windows and horizontal siding, with a stair bridge to the island. Both estuary decks have water below them. The previous stepped strip lights now follow the climb. No coach tree intrusion, floating truck or broken running rail was apparent in these selected views. The station slope still has clipped road edges and an angular shoreline. This is a sample of the ride, with unresolved inspection rows elsewhere.

Frames labelled chase and above at km 68.600 and 71.600 are diagnostic exterior views. These free cameras lie outside the bore below the terrain and reveal the outer shell and empty space. The corresponding seat, lining and rise views show the rendered interior. The station and corridor guides have the tree and green-space layers enabled. Only the game overlays are included here. Map fits were 81% at km 73.44 and 91% at 34.4. The km 3.1 fit was 28%, unreliable for street registration on that span.

An independent reviewer with empty history judged three anonymous frames. A is station-1300-chase.jpg, B is km3.100-chase.jpg, C is km71.600-lining.jpg. The result is artificial CGI with 99% confidence, consistent continuity and a failed realism check. See review.md for the unedited response.

## Byte checks

Each served file below was compared with local output. Each pack file at the recorded pair of paths was checked as well.

~~~
stations/la-malbaie/aa4c837b1bf4/
stations/tadoussac/d2389cdba058/
ce6e57e55cc9397a812ac321672dbf4a265109f6b1d7701671ee13935c3dbfcc  index.html
509c34132676f349dd84eb64872d845c34220c3f2d4d86bf82f2790b5f3a455a  assets/index-v_ca8e2D.js
6edf1cd5cab48193bbfa4c694c90ecc02dc11e375c74ba6740b02fc6750263c6  packs/index.json

Before the fixes
stations/la-malbaie/aa4c837b1bf4/
stations/tadoussac/f30a289e2e51/
d24da8ee0e8d6ff77d6a289453ffd394b7fb70ff37256b764f8c00474228baaf  index.html
38ecdbbf34d20c2e687189d64e415e6c5fb217d6b4aed51166d65e63b0a76524  assets/index-BhnA2z0c.js
ce1d1770d955429e140cdea7fbe26d6b2bdf3bde00cfb0a2ec2e34f69d283f29  packs/index.json
~~~

## Performance

Apple M1 Max, WebGPU, one moving ride at a time on the second estuary deck, each measured over 16 seconds between km 2.78 and 3.05. The player cap was unchanged. Both runs cleared 35 FPS. Seat draw calls exceeded the 220 guide, with the shoreline and train in view.

| View | FPS | Worst second | p95 ms | p99 ms | Max ms | Hitches | Peak calls | Peak triangles M |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Window | 44.85 | 44.00 | 33.4 | 33.4 | 33.4 | 0 | 268 | 2.6 |
| Chase | 44.92 | 43.55 | 33.4 | 33.4 | 33.5 | 0 | 196 | 2.4 |

Game branch head a29bdc7cad25e5a510c4a3278aa10ada367acef8 on 7c4fcca44234b8848a5044c8ab0f4f33e65964ec.
