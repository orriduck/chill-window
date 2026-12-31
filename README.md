# Evidence for PR #891 (`saint-georges-qc-quebec-city`)

All images are clean, metadata-stripped JPGs rendered from plugin-free WebGPU builds (`866460f7` BEFORE vs `d76ecacc` AFTER, 202 served JS files SHA-256 verified against `dist/`, 0 console/page errors, `dpr=1`, `900x900`, `localSolarTime=13`, `weather=clear`, `snowCover=0`), paired with north-up Esri World Imagery satellite references (zoom 17–18).

## Fault comparison (`866460f7` -> `d76ecacc`)

| Level | At `866460f7` | Now | Added | Worsened | Gone |
| --- | ---: | ---: | ---: | ---: | ---: |
| P0 | 27 | 9 | 0 | 0 | 18 |
| P1 | 146 | 149 | 17 | 5 | 13 |
| P2 | 328 | 336 | 23 | 7 | 16 |
| Total | 501 | 494 | 40 | 12 | 47 |

## Matched visual evidence

### 1. Sainte-Foy corridor (`km 104.21`, bearing `64.3°`)
- Esri north-up satellite ref: `ref-104-2-north.jpg`
- North-up 1:1 BEFORE / AFTER: `before-sf104-north.jpg` / `after-sf104-north.jpg`
- Track-level window BEFORE / AFTER: `before-sf104-window.jpg` / `after-sf104-window.jpg`

### 2. A-440 interchange (`km 104.74`, bearing `65.5°`)
- Esri north-up satellite ref: `ref-104-7-north.jpg`
- North-up 1:1 BEFORE / AFTER: `before-a440-north.jpg` / `after-a440-north.jpg`
- Oblique BEFORE / AFTER: `before-a440-oblique.jpg` / `after-a440-oblique.jpg`

### 3. Rivière Chaudière `cls=2` bridge (`km 93.89`, bearing `335.3°`)
- Esri north-up satellite ref: `ref-93-9-north.jpg`
- Oblique BEFORE / AFTER: `before-chaud-oblique.jpg` / `after-chaud-oblique.jpg`

### 4. Blvd Champlain under Pont de Québec (`km 95.40`, bearing `335.3°`)
- Esri north-up satellite ref: `ref-95-4-north.jpg`
- Oblique BEFORE / AFTER: `before-blvd-oblique.jpg` / `after-blvd-oblique.jpg`

## Attribution
Satellite reference tiles: © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community.
