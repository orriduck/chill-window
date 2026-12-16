# Terminus stop at Zurich HB (v2.4.31): evidence

All captures come from headless Chrome with WebGPU on an Apple GPU, seed 20261213, 45 fps cap. The train is docked at Zurich HB on lap 1 unless the table says otherwise.

| Image | What it shows |
|---|---|
| `top-stub-800.webp` | Top-down view, 900 m up, over the stub and the hall. There is one corridor of terrain, trees and props. Nothing is doubled. |
| `top-return-800.webp` | The same view just after the reversal, with the train leaving on the return range. It is the same corridor, and nothing appears twice. |
| `top-junction-3km.webp` | A 3.6 km top-down view of the kit city. One rail corridor leaves the hall. |
| `aerial-crossover.webp` | The train 400 m past the fold, crossing over to the other main track. |
| `close-buffers.webp` | Buffer stops at every track end. The lead car stops short of them, and the platforms end at the buffers. |
| `buffers-before-after-fix.webp` | Left: the first build. Platforms reached 30 m past the buffers, over the river. Right: the platforms end at the buffers and the nose stops before them. |

## Perf (Zurich shot pack and approach run)

| | v2.4.30 | v2.4.31 |
|---|---|---|
| platform shot tris / draws | 1,953,508 / 166 | 1,937,589 / 169 |
| aerial shot tris / draws | 2,029,368 / 151 | 2,003,813 / 150 |
| approach worst120 tris | 1,101,957 | 1,099,222 |
| dwell worst120 tris | 717,190 | 701,032 |
| depart worst120 tris | 1,280,839 | 1,002,994 |
| fps / p95 | 45 / 33.4 ms | 45 / 33.4 ms |

The departure now runs back through the yard, not through the old town east of the station. That is why the depart worst120 drops by 22 %. The buffer stops add 3 draws.

## Region baselines

`verify:regions` jiangnan: all 12 shots are within tolerance (diff 0–3.6). Capture scripts call `setConsistForwardForTest(true)`, so car 1 leads in every capture and the baselines compare places, not the consist orientation. Without the hook, every jiangnan shot differs by 14–36. The cause is that the reversed train puts the window seat on the other side of the track.
