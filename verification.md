# Round two on dedbeb0fa25903a9d15032597dfe10142c455b7f

Base 14b35330d72e17bc772d8108af5d0c7d69dec580. Version 2.4.35.72. No merge or production deployment. The package lock differs from the preceding PR head only at the two root versions.

## Ride and survey

The continuous ride test checks carriage transforms across arrival, dwell and departure. Its four cases passed, including both approaches to Gare du Palais. The earlier 207.35 m jump is gone. The fix reflects the occupied car slot at the fold, including a train that began tail first. Test runs used the normal station order. Only the local debug camera set up the screenshots.

Distance to the traced OSM line was sampled on the game spline every 50 m from 1 km through 9.6 km, using the packed track and actual Québec fold 34 m past the stop.

| Station | Side | p90 m | Max m |
|---|---|---:|---:|
| Québec City | Inbound | 0.72 | 6.11 |
| Québec City | Outbound | 0.17 | 7.80 |
| La Malbaie | Inbound | 0.53 | 1.93 |
| La Malbaie | Outbound | 0.40 | 1.05 |

The maximum curvature change at Québec was 0.00007742 per square metre against the 0.00008 bound. The first kilometre remains constrained by the stub and turnout. The full outbound settling diagnostic still reports a 29.6 m peak. The raw pursuit statistics in the source trace precede settling. The inbound table, crossover samples and OSM polylines are unchanged.

## Checks

Typecheck, deterministic About and documentation checks, production build, asset budgets, release checks and Wrangler dry-run passed individually. La Malbaie weighs 641,692 bytes, 285 KB gzip. Its Meshopt hero is 167.9 KB, 15,606 triangles, 11 draw calls. Initial JS is 533.6 KB gzip across three chunks.

One Vitest worker ran 57 targeted tests. 56 passed. The one failed full-network OSM distance test has 18 assertions at seven other stations. Both Québec stations, curvature and crossover checks passed. The focused groups included seamless ride, About, boarding, direction and saves, station loading, shuttle, downloads, fold and yard, road retention, coastline and track registration.

- denver-union outbound max: expected 526.2542777389588 to be less than 12
- fort-morgan inbound p90: expected 675.0495324441495 to be less than 5
- fort-morgan inbound max: expected 1525.0495322953718 to be less than 12
- fort-morgan outbound max: expected 625.0290008962 to be less than 12
- hastings-ne inbound max: expected 125.27412755686764 to be less than 12
- hastings-ne outbound max: expected 375.38504150271274 to be less than 12
- jackman-me inbound p90: expected 3025.225670065644 to be less than 5
- jackman-me inbound max: expected 3875.225669694653 to be less than 12
- jackman-me outbound max: expected 801.6591076500207 to be less than 12
- lincoln-ne inbound p90: expected 425.69968858093813 to be less than 5
- lincoln-ne inbound max: expected 1275.6069870723677 to be less than 12
- mccook inbound p90: expected 525.2920006507605 to be less than 5
- mccook inbound max: expected 1375.2917527966354 to be less than 12
- mccook outbound p90: expected 525.2389809344784 to be less than 5
- mccook outbound max: expected 1375.2324221102526 to be less than 12
- waterville-me inbound p90: expected 6044.783452721589 to be less than 5
- waterville-me inbound max: expected 6890.208411980286 to be less than 12
- waterville-me outbound max: expected 779.9070214755042 to be less than 12

The release suite stopped at the elevation fixtures for Osceola–Galesburg, Waterville–Jackman and Jackman–Saint-Georges. The remaining checks ran separately. The area run covered core, train, track, roads, land, stations, UI and tools in an isolated copy with matching release assets. Other failures include Jackman skyline coverage, a Jackman–Saint-Georges registration mismatch, New Haven and Boston structures, landscape guards and Northeast Corridor landmarks. All Vitest runs used one worker.

Tests  14 failed | 1107 passed (1121)

Failing area test files include  `horizonBands.test.ts`,  `midrouteP0Fixes.test.ts`,  `mappedDecks.test.ts`,  `bosRound10DeadEndsFeet.test.ts`,  `bosSouthBayCambridge.test.ts`,  `bosVergeParapets.test.ts`,  `usAssetsBatch2.test.ts`,  `allstonVegDeterminism.test.ts`,  `legHeights.test.ts`,  `measuredLines.test.ts`,  `providenceBoston.test.ts`,  `realTrack.test.ts`.

## Strict inspection and visual limits

[Every strict row](inspection.md) and [the new leg against the previous submission](changes.md) are included. The old leg matched main at every severity. We compared with a locked full-leg main scan, then rescanned the final sources in an isolated cache after a 600 s shared lock timeout. The strict comparator found zero additions, removals or increases against that matching result. Both legs remain below the repository acceptance bar. The new leg has 28 suspended-street P1 rows, down from 48, and no P0.

The view along the depot shows an approach, end doors and glazed bays. The overhead view shows the road continuing south past the platform. The camera at the same departure chainage now follows the corrected track beneath the overpass. The separate service-yard view revisits the old tower and its approach. Both parking aprons are inferred from the service drives and building footprints. Some peripheral service ends remain abrupt. The yard rails now extend around the curve, but their highlights still break into points and some sleepers resolve as a flat band. The station views are approximately framed against round one. A secondary coast angle intersected the hillside. Both published coast hours use the same open river-facing camera. The [blind review](review.md) failed all three views with 99% confidence. The shadows and glazing also need work.

The game-only guide frames include both enabled green-space and tree layers. La Malbaie shows 60 game trees, one mapped wood and no separate green polygon. The junction includes 165 mapped point trees and one green area. The scene tool reports only 43% street alignment near the station and 19% at the junction. The junction overlay warns of poor registration. Do not use that projection alone to assess the roads. The map scores measure street overlap separately from the spline fit.

The landscape run covered layout, near views and roads. The scorecard caps stability, performance and completeness because this run omits the separate stability tests, full-route measurement and horizon sweep.

[score] la-malbaie: fidelity 3, detail –, richness 2, material 2, roads 0, completeness 2, stability 2, performance 2; NOT ACCEPTED; merge blocked by completeness, stability, performance

## Moving WebGPU sample

Apple M1 Max, 1440 × 900 CSS pixels, DPR 1.5, 16 s per view after warm-up. The requested band is 35–45 FPS. The full route stability gate was not run.

| View | Route km | FPS | Worst second | p95 ms | Max ms | Hitches | Draws |
|---|---|---:|---:|---:|---:|---:|---:|
| seat | 115.27-116.08 | 43.3 | 40 | 33.4 | 33.4 | 0 | 276 |
| chase | 115.26-116.08 | 44.44 | 41.62 | 33.4 | 49.9 | 0 | 174 |

## Served bytes

HTML, entry JS, pack index and both complete station folders matched the served bytes before and after capture. The release build matched those hashes.

```
stations/quebec-city/92e82ae5585e/
stations/la-malbaie/aa4c837b1bf4/
b543d3ed4ebfe668260c5d6ec01cf8260f2c41ad780f992087fcdcdd0127267c  index.html
cb49d46d98677452f9c99d4efc1133820292899fcba3ca83cb0bf21e6648dac2  assets/index-KLN2hT1b.js
3f81a4565131ebec3b38bfd43122b03c3c31828b4cb03fa5ebf8146f1bc61fb4  packs/index.json
```

## WebGPU pictures

- [coast-1300-seat0](coast-1300-seat0.jpg)
- [coast-1300-seat1](coast-1300-seat1.jpg)
- [coast-1300](coast-1300.jpg)
- [coast-1748-seat0](coast-1748-seat0.jpg)
- [coast-1748-seat1](coast-1748-seat1.jpg)
- [coast-1748](coast-1748.jpg)
- [connections](connections.jpg)
- [crossing](crossing.jpg)
- [guide](guide.jpg)
- [junction-1300-seat0](junction-1300-seat0.jpg)
- [junction-1300-seat1](junction-1300-seat1.jpg)
- [junction-1300](junction-1300.jpg)
- [junction-1748-seat0](junction-1748-seat0.jpg)
- [junction-1748-seat1](junction-1748-seat1.jpg)
- [junction-1748](junction-1748.jpg)
- [junction-guide](junction-guide.jpg)
- [junction-overhead](junction-overhead.jpg)
- [junction-track](junction-track.jpg)
- [loading-1300](loading-1300.jpg)
- [loading-1748](loading-1748.jpg)
- [overhead](overhead.jpg)
- [porch](porch.jpg)
- [service-yard](service-yard.jpg)
- [station-1300-seat0](station-1300-seat0.jpg)
- [station-1300-seat1](station-1300-seat1.jpg)
- [station-1300](station-1300.jpg)
- [station-1748-seat0](station-1748-seat0.jpg)
- [station-1748-seat1](station-1748-seat1.jpg)
- [station-1748](station-1748.jpg)
- [station-end-1748](station-end-1748.jpg)
- [walk](walk.jpg)
