# Zürich HB outdoor palette by class (rank 2 cause, v2.4.61)

The scorer now records `renderByClass` in each matched-viewpoint row of `scorecard.json`: an object-ID render
(`captureClassMaskForTest`) at the photo's camera gives the share and mean sRGB of each class in the render.
Run: `npm run score:landscape -- --station zurich-hb --parts refs`.

## Measured (real WebGPU renders, v2.4.61, 14:30 clear)

Mean colour distance to the 5 usable Panoramax photos: **0.469** (pass ≤ 0.30).

| Viewpoint | Distance | roads (share, rgb) | buildings (share, rgb) | sky (share, rgb) |
| --- | --- | --- | --- | --- |
| panoramax-58269fe2 | 0.587 | 52 %, 135 134 129 | 27 %, 113 125 133 | 18 %, 139 156 177 |
| panoramax-3183f856 | 0.384 | 50 %, 141 141 132 | 12 %, 137 145 150 | 37 %, 142 160 179 |
| panoramax-5fb8c308 | 0.502 | 50 %, 125 126 124 | 25 %, 121 132 141 | 23 %, 135 153 174 |
| panoramax-e19d1eaf | 0.423 | 48 %, 120 124 124 | 17 %, 136 143 146 | 33 %, 139 158 178 |
| panoramax-bacac31f | 0.450 | 48 %, 124 127 126 | 22 %, 121 134 144 | 27 %, 138 156 177 |

Photo side (no class mask; same crop, mean sRGB): ground (lower 38 % of the frame) render vs photo, and the middle
band (35–55 % of the height, mostly buildings):

| Viewpoint | Ground render | Ground photo | Middle render | Middle photo |
| --- | --- | --- | --- | --- |
| panoramax-3183f856 | 140 138 127 | 149 135 130 | 142 151 155 | 116 114 112 |
| panoramax-58269fe2 | 140 137 131 | 69 70 68 | 95 106 111 | 75 74 69 |
| panoramax-5fb8c308 | 123 125 122 | 98 94 92 | 109 119 125 | 76 75 71 |
| panoramax-bacac31f | 121 123 123 | 113 110 107 | 115 126 133 | 71 74 67 |
| panoramax-e19d1eaf | 116 119 120 | 86 83 77 | 137 143 143 | 73 73 70 |

## What this says

- Buildings in the render are blue (B − R = 8 to 20); in the photos they are neutral or warm (R ≥ B). Sunlit
  facades read warm cream in the render; the shaded ones turn blue-grey, so the blue comes from the shade light.
- The ground is 20 to 70 levels brighter than the photos in 4 of 5 views. Half of every frame is the `roads` class
  (station kit road mesh: asphalt, paving and the water sheets), so this class weighs most in the distance.
- Some views put a pale cyan water sheet (the kit's OSM water, near mirror roughness) where the photo shows a street
  or hall: a pose or water-footprint question, not a palette one.

## Tried, no measured change (reverted)

| Change | Mean distance |
| --- | --- |
| Hemisphere fill ground colour `#2b3642` → warm `#4a443b` | 0.469 → 0.469 |
| Station kit paving 15 % darker (`PAVING`) | (same run as above) |
| Day valley fog colour `#5a8cba` → `#8296a8` | 0.469 → 0.469 |
| Noon IBL ground bounce `#5d6b6e` → warm `#857a6c` | 0.469 → 0.467; buildings B − R falls by about 4; palette ratio of panoramax-3183f856 falls 0.82 → 0.73 (richness risk) |

The IBL ground bounce is the only lever that moved the building hue, and it moved it little. The tone and level of
the whole frame (ground 20 to 70 levels too bright, cool shade) point at the exposure and the sky light balance
(`recommendedExposure`, `envIntensity`, the noon zenith `#1e58a4`), which touch every region: run them through
`npm run bench:lighting` and a judged pass on more than one region, not as a Zurich-only change.
