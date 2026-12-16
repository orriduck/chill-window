# Snow from real elevation and the season (v2.4.30): evidence

Each image shows v2.4.27 (main `c11a5a3`) on the left and v2.4.30 on the right. Both builds ran in headless Chrome with WebGPU on an Apple GPU, seed 20261213, on 21 June, under clear weather.

| Image | What changed |
|---|---|
| `zurich-horizon-90.webp`, `zurich-horizon-270.webp` | In v2.4.27 the hills around Zurich (about 450–700 m real elevation) had snow in June. The June snow line here is about 3,400 m, so v2.4.30 shows no snow on them. |
| `manchuria-exterior-bridge.webp` | In v2.4.27 the hills were white in June. In v2.4.30 they are green and brown. Mean pixel diff is 6.5. |
| `russian-far-east-exterior-bridge.webp` | This shows the same change as the Manchuria shot. |

## Region baselines (`verify:regions`, jiangnan, the only region with baselines)

All 12 baselines stay within tolerance. No baseline moved.

| Shot | diff |
|---|---|
| window-left / right / dusk | 1.25 / 0.43 / 0.38 |
| exterior-bridge / bridge-low-sun | 1.10 / 0.98 |
| hub-approach / hub-platform / platform-wet | 3.60 / 0.92 / 1.47 |
| border-in / border-out | 0.43 / 0.52 |
| window-glass / cabin-night | 0 / 0.26 |

The only failures are the triangle budgets on the exterior and platform shots (1.68–1.81 M). They come from the v2.4.27 train LOD change and also fail on main.

## Zurich HB shot pack (45 fps cap)

Every shot has the same draw count and frame time before and after. Triangle counts differ by under 0.1 %, for example platform 1,953,508 → 1,953,508 and arrive 723,355 → 723,293. The overage against the 850 k / 1.1 M limits also exists on main.

## Scorecard (`npm run score:landscape -- --runs 3 --approach`, 3 blind judges on each pack)

| Dimension | v2.4.27 score (judge median) | v2.4.30 score (judge median) |
|---|---|---|
| fidelity | 1 (1.33) | 1 (1.42) |
| detail | 1 (1.25) | 1 (1.33) |
| richness | 1 (1.08) | 1 (1.08) |
| material | 1 (1.25) | 1 (1.33) |
| completeness | 2 (measured 4, judged 2.00) | 2 (measured 4, judged 2.08) |
| stability | 3 | 3 |
| performance | 0 (triangles 2.39× limit) | 0 (same) |

No dimension drops. Main's scorecard was made in a worktree of `c11a5a3` with the same command and the same three judges.

The measured horizon "holes" share is noisy near its 3/255 threshold. One v2.4.30 sweep read 2.78 %, and a rerun read 0.556 %, the same as main.

The captures were made as v2.4.28 on top of `c11a5a3`. The branch was then rebased onto main v2.4.29, which only adds the train scorer profile, and renumbered v2.4.30. The scorecard header still reads v2.4.28.
