# PR #899 Evidence — poughkeepsie-penn P0 Fixes

Branch: `fix/poughkeepsie-penn-p0s` (`8ed06b12`, rebased on `origin/main` `988ed82a`)
Aerial source: USGS / NAIP ImageryOnly (US Public Domain) + OpenStreetMap (ODbL 1.0)

## `runLeg.mjs poughkeepsie-penn --jobs 1 --base eed28b65`

| Level | At eed28b65 | Now | Added | Worsened | Gone |
| --- | ---: | ---: | ---: | ---: | ---: |
| P0 | 13 | 0 | 0 | 0 | 8 |
| P1 | 225 | 224 | 0 | 2 | 6 |
| P2 | 414 | 414 | 3 | 0 | 3 |

(Remaining 5 original P0s downgraded to P1; 2 minor P1 size nudges: `71.01, 12 m right` `1.296 -> 1.320`, `104.00, 13 m left` `7.475 -> 7.756`; 3 added P2 rows: `106.055`, `51.062`, `46.319`.)

## Side-by-Side Before (`d0c392eb`) vs After
- `pair_46k_bearmtn.jpg` — Bear Mountain Bridge Rd (`46.444, 84 m left`, was `15.01 m` P0 street-in-air)
- `pair_30k_breakneck.jpg` — Breakneck Ridge Route 9D (`30.861, 64 m left`, was `12.41 m` P0 street-in-air)
- `pair_51k_peekskill.jpg` — Peekskill Old Pemart Ave (`51.020, 11 m left`, was `4.81 m` P0 street-in-air)
- `pair_70k_scarborough.jpg` — Scarborough Sunset Place (`70.955, 14 m right`, was `97%` P0 street-too-steep)
- `pair_106k_w153rd.jpg` — W 153rd St `cls=6` stub (`106.058, 24 m left`, was `107%` P0 street-too-steep)
- `pair_107k_riverside.jpg` — Riverside Dr viaduct (`107.517, 52 m left`, was `78%` / `10.04 m` P0 street-too-steep)

## `npm run scene` 6-Panel Guides (USGS/NAIP ImageryOnly + Game + Overlay + Plan)
- `guide_46k_bearmtn.jpg` (99% fit, 0.3 m median)
- `guide_30k_breakneck.jpg` (100% fit, 0.1 m median)
- `guide_51k_peekskill.jpg` (93% fit, 0.3 m median)
- `guide_70k_scarborough.jpg` (100% fit, 0.2 m median)
- `guide_106k_w153rd.jpg` (99% fit, 0.2 m median)
- `guide_107k_riverside.jpg` (99% fit, 0.3 m median)

## Dual-Light `scene` Scans (13:00 and 17:48)
- `scan_46k_bearmtn.jpg`
- `scan_70k_scarborough.jpg`
- `scan_107k_riverside.jpg`
