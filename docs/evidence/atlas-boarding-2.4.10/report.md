# Atlas click-to-board evidence (v2.4.10)

Run: `npm run build && node scripts/verify-atlas-boarding.mjs` (headless Chrome, WebGPU, 1280x800). Each step opens the atlas, clicks the station, waits for region assets, then samples 135 frames.

| Click | Station | HUD title | Region | Assets ready | FPS | p95 ms | Max draw calls | Audio |
|---|---|---|---|---|---|---|---|---|
| map dot | Wien Hauptbahnhof | Wien Hauptbahnhof | danube | 26 ms | 45.22 | 33.4 | 197 | muted |
| map dot | Suzhou North | Suzhou North | jiangnan | 404 ms | 44.8 | 33.4 | 196 | muted |
| map dot | New York Moynihan / Penn | New York Moynihan / Penn | us-northeast | 28 ms | 45.23 | 33.4 | 193 | muted |
| timetable row | Nanjing South | Nanjing South | jiangnan | 206 ms | 45.24 | 33.4 | 212 | muted |

Console and page errors: 0. Phase after every click: dwelling. Loading screen: never shown.

Platform views: [Wien](wien-hbf-platform.webp) · [Suzhou North](suzhou-north-platform.webp) · [New York](new-york-penn-platform.webp) · [Nanjing South](row-nanjing-south-platform.webp). Cabin view with the boarding toast: [Wien](wien-hbf-window.webp).
