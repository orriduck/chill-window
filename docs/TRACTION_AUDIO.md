# Locomotive bell and electric traction

Checked 2026-12-27. Audio references informed the synthesis only. The train graph uses native Web Audio throughout. No recordings ship with these effects.

## How the bell was tuned

[Graham-White](https://www.grahamwhite.com/products/e-bell-whistles/373-series-e-bell) describes the 373 as reproducing a pneumatic bell. I analysed the [373 demonstration](https://www.trainhornsnederland.nl/en/product/graham-white-e-bell-373-serie/) from its [MP4](https://trainhornsnederland.nl/wp-content/uploads/2019/07/Mijn-film.mp4) with ffmpeg and NumPy at 24 kHz mono. The first eight onsets cross −6 dBFS on 1 ms RMS windows at 0.662, 1.351, 2.039, 2.726, 3.415, 4.103, 4.792 and 5.482 s. Mean period 688.57 ms (1.452 Hz). RMS rises about 14 dB in 1 ms at the second hit. The mic clips, so absolute levels and the balance of the modes are unreliable.

A 200 ms Hann FFT per onset gives 5 Hz resolution, padded to 1 Hz bins. The table gives median local peaks. I estimated the time for a 20 dB fall from the slope of median peak dB within ±14 Hz in 80 ms Hann windows at 40 ms intervals from 80 to 520 ms, dropping values more than 25 dB below the first frame. The fitted falls include the room, beating and overlap. Long falls extrapolate beyond the clip between strikes.

| Measured Hz | Ratio to 778 | Fitted 20 dB fall (s) | Synth Hz | Synth 20 dB fall (s) |
|---:|---:|---:|---:|---:|
| — | — | — | 389 hum | 0.68 |
| 778 | 1.000 | 6.75 (near-flat, unreliable) | 778 prime | 0.62 |
| — | — | — | 920 tierce | 0.29 |
| — | — | — | 1171 quint | 0.19 |
| 1273.5 | 1.637 | 0.29 | 1274 | 0.14 |
| 1387.5 | 1.783 | 0.27 | 1388 | 0.13 |
| 1547 | 1.988 | 1.13 | 1547 nominal | 0.51 |
| 1727 | 2.220 | 1.01 | 1727 | 0.46 |
| 2390.5 | 3.073 | 0.38 | 2391 | 0.16 |
| 2802 | 3.602 | 0.48 | 2802 | 0.21 |
| 2844 | 3.656 | 0.62 | 2844 | 0.28 |
| 4050 | 5.206 | 0.31 | 4050 | 0.12 |
| 4117.5 | 5.292 | 0.45 | 4118 | 0.18 |
| 5484.5 | 7.049 | 0.58 | 5485 | 0.08 |

The mode names describe synthesis roles. The three quiet additions use the proportions of [Hibbert's measured Taylor bell](https://www.hibberts.co.uk/basic-principles-of-bell-tuning/) (293, 586, 693, 882, 1171.5 Hz), scaled to the 778 Hz prime. The high modes fade quickly to keep the next strike clear. A 16 ms filtered noise burst centred at 3.6 kHz supplies the clapper. The period is 689 ms, pan varies within ±0.06 and tuning within ±1.8 cents.

Cross-check with [Acela 2159 at BWI](https://archive.org/details/youtube-Mw_gwUt97jo), excluding the first train. The 1740–1810 Hz envelope peaks every 660 ms on average from 66.00 to 72.60 s. Paired peaks move from 1802/2970 Hz at 65.45 s to 1797/2962 at 67.30 and 1774/2953 at 69.95. That upward shift from the bench sample and shorter interval are consistent with approach Doppler. Whole-mix 400 ms RMS was −39.3 dBFS at 59 s (background), −13.5 at 61 (horn) and −27.6 at 69 (approach). The narrow bell band alone reached −29.1 at 69.30 s. Distance, bandwidth and gain differ. The game uses a separate distant mix. No specific bell installation on either power car was established.

### MBTA arrival cross-check and balance

[North Leominster outbound arrival](https://commons.wikimedia.org/wiki/File:Outbound_train_arriving_at_North_Leominster_station.webm), [240p source](https://upload.wikimedia.org/wikipedia/commons/transcoded/4/46/Outbound_train_arriving_at_North_Leominster_station.webm/Outbound_train_arriving_at_North_Leominster_station.webm.240p.vp9.webm), decoded at 24 kHz mono. The 4.14–4.40 kHz band (third-order Butterworth applied forward and backward) shows eleven regular strikes before the train passes. Comparing 12 ms on either side of an onset gives a median rise of 14.8 dB. At 43.285 s the filtered 1 ms RMS rises from −57.1 to −40.1 dBFS in 5 ms. Filtering and microphone distance blur the mechanical contact.

Onsets in seconds were 42.625, 43.285, 43.944, 44.600, 45.271, 45.920, 46.580, 47.241, 47.905, 48.569 and 49.233. Mean spacing 660.8 ms. Multiplying each interval by the observed strong-mode frequency over 1727 gives a mean **689.15 ms** after approximate Doppler correction. A 200 ms Hann FFT at each onset (1 Hz bins, 5 Hz resolution) gives these four peaks. The normalized column scales each set to its second peak at 1727 Hz. Relative levels are the median within-strike differences. Decay uses median peak levels in ±32 Hz bands with 80 ms Hann windows and 40 ms hops. Reflections and train noise make the later high-frequency readings uneven.

| At 42.625 s | At 49.233 s | Normalized median Hz | Relative dB | Fall over 400 ms (dB) |
|---:|---:|---:|---:|---:|
| 1620 | 1598 | 1546.5 | −7.15 | 6.3 |
| 1810 | 1785 | 1727.0 | 0 | 15.1 |
| 2979 | 2939 | 2843.6 | −8.22 | 16.8 |
| 4315 | 4255 | 4116.5 | −14.80 | 11.5 |

The normalized frequencies agree with the bench modes. The game matches the early exterior balance to this approach and keeps shorter tails on the upper modes. [Lawrence](https://commons.wikimedia.org/wiki/File:Inbound_train_arriving_at_Lawrence_station.webm) at 52.81/53.50/54.18/54.87 s has a descending 1723/1716/1708/1690 Hz line. [Malden Center](https://commons.wikimedia.org/wiki/File:Outbound_train_arriving_at_Malden_Center_station_(1).webm) has a different pattern near 3140 Hz around 21–30 s. The chosen example does not establish identical equipment across MBTA.

## What the train recordings establish

These are frequency readings against **clip time**. None supplied a synchronized speed trace with an identifiable inverter line. Pass-by recordings combine rolling sound, auxiliaries, propulsion, reflections and Doppler. The Hz versus km/h table below describes the **model**, with estimated changeovers for every train. No OEM switching map or reliably isolated onboard PA intervals were found. PA cues remain unchanged.

| Stock and audio source | Window starts in seconds and measured peaks in Hz | Interpretation |
|---|---|---|
| [Giruno in Romanshorn](https://commons.wikimedia.org/wiki/File:Giruno_auf_Testfahrt_in_Romanshorn.webm) | 15/19/21 s → 1094/1013/990 | Pass-by, suggests a second band near 1 kHz. 434–440 also present away from the train. |
| [Acela 2159](https://archive.org/details/youtube-Mw_gwUt97jo) | 69.95/71.30/72/73.40 s → 317/303/293/276 and 628/598/591/549 | Descending pair around 300/600, no unique motor order. |
| [Avelia Liberty 2169](https://archive.org/details/2025.11.12-amtrak-nextgen-acela-train-2169-boston-south-station-new-york-city) | 278 and 286 s → 1562, 1744–45, 2872–78 at Boston. On board 24:00–24:04 → 1828–1840, 26:20/25/30 → 418/418/416 | Bell family in concourse, train off camera. No carrier assignment. |
| [Lyria at the Saône](https://commons.wikimedia.org/wiki/File:TDV_Lyria_franchissant_la_Saône.ogv) | 0/0.5/1/1.5/2 s → 638/633/626/620/608 and 1001/995/988/975/994 | Short pass, generation unknown. |
| [TGV M 1021 in Nancy](https://commons.wikimedia.org/wiki/File:2026-10-05_passage_de_la_rame_TGV-M_1021_acheminée_à_la_gare_de_Nancy.webm) | 2/5/8/11 s → 253/257/252/244 | Delivery movement, own traction unconfirmed. |
| [CR200J Beijing departure](https://archive.org/download/BiliBili-BV154411q7ET_p1-TE8VB/BV154411q7ET_p1.ia.mp4) | 1/5/9 s → 718/701/721, 9/13/16 → 1768/1744/1705, 62/66 → 689/682 and 1393/1370 | Proxy for game CR220J. Use the 700 Hz region. Possible auxiliaries. |
| [CR400BF pass](https://commons.wikimedia.org/wiki/File:CR400BF_on_Beijing-Zhangjiakou_Intercity_Railway.webm) | 1/1.5/2.5 s → 211/214/213 and 269/269/276 | 3.3 s sample, no start. |
| [E5/E6 pass](https://commons.wikimedia.org/wiki/File:Shinkansen_E2,_E3,_E4,_E5,_E6_and_H5.webm) | 217/217.5/218 s → 476/489/473 and 826/825/919 | Saturated. [Kato model sample](https://katomodels.net/product/sound/22_242_4.mp3) at 28–32 s gives 101/146/184/219/254 Hz, with a diffuse band around 1 kHz. Model reference only. |

### Acela approach speed cross-check

At BWI, 200 ms Hann windows beginning 40 ms before the envelope peaks yield the following. Assuming the demo frequencies and 343 m/s sound speed, each peak gives a **radial speed estimate** of 3.6 × 343 × (1 − reference Hz / observed Hz) in km/h. This measures approach along the microphone sightline only. A 1% mismatch between bells alone would bias it by about 12 km/h. Several later strikes show enough spread to rule out fitting precise switching speeds.

| Time (s) | Observed peaks for 1547, 1727, 2844, 4118 Hz | Radial speed range (km/h) | Concurrent peaks in 270–330 and 545–670 Hz |
|---:|---|---:|---|
| 65.35 | 1617, 1804, 2972, 4301 | 53–53 | 318, 569 |
| 66.00 | 1617, 1802, 2969, 4298 | 51–53 | 329, 587 |
| 67.30 | 1608, 1798, 2958, 4287 | 47–49 | 304, 549 |
| 69.30 | 1608, 1789, 2945, 4262 | 42–47 | 323, 654 |
| 69.95 | 1595, 1773, 2953, 4276 | 32–46 | 314, 628 |
| 71.30 | 1591, 1790, 2947, 4236 | 34–43 | 301, 598 |
| 72.00 | 1585, 1786, 2932, 4202 | 25–41 | 293, 590 |
| 72.60 | 1595, 1757, 2928, 4248 | 21–38 | 284, 570 |

The last two columns pair time windows only. Horn, rolling and other sources overlap these bands. No isolated traction line was identified.

## How the pitch changes

Multiply speed by the electrical slope and apply an estimated ±1% induction slip for the stator frequency fs. In asynchronous operation a fixed or swept carrier fc produces fc ± 3fs lines. Liberty leads with the lower line. Giruno and CR220J reinforce 2fc. Synchronous operation locks fc to a pulse count times fs. Single pulse uses 6fs and 12fs. Gear mesh always rises with axle speed. Each transition has a pull and a regeneration speed in the [drive table](../src/audio/railAcoustics.ts).

| Train | 10 km/h | 30 | 60 | 100 | 160 | Mesh Hz per km/h | Electrical Hz per km/h |
|---|---:|---:|---:|---:|---:|---:|---:|
| Giruno | 535/534 | 584/582 | 589/577 | 655/642 | 786/770 | 7.600 | 0.8101 |
| Liberty | 834/834 | 951/952 | 902/904 | 837/840 | 1042/1021 | 6.179 | 0.5373 |
| Acela 2000 | 316/316 | 293/287 | 391/383 | 434/426 | 521/511 | 6.179 | 0.5373 |
| TGV M | 649/649 | 748/747 | 895/893 | 1077/1056 | 1149/1127 | 6.400 | 0.5927 |
| Lyria | 518/518 | 554/553 | 646/634 | 718/704 | 766/751 | 7.400 | 0.5927 |
| CR220J | 369/369 | 407/406 | 456/447 | 506/372 | 608/596 | 8.748 | 0.6267 |
| CR400BF | 181/196 | 348/347 | 572/374 | 636/415 | 678/665 | 9.180 | 0.5246 |
| E5 | 616/616 | 849/848 | 1099/1097 | 1165/1162 | 1582/1034 | 8.431 | 0.5439 |

Each pair is the main pull/regen target in Hz before smoothing. For example, Acela's 300 Hz carrier changes to 15/9/7/5/1 pulses at 28/43/70/92/128 km/h on power and crosses the same boundaries at 23/38/62/81/115 on braking. The gear tone continues through each jump.

### Evidence behind the estimates

- [Boucher & Stegemann, DAGA, figs. 1 and 3](https://pub.dega-akustik.de/DAGA_1999-2008/data/articles/003063.pdf) separate speed-related lines from switching bands in railway noise. [Electromagnetic force spectrum, fig. 5](https://patents.google.com/patent/WO2026018373A1/en) gives fc ± 3fs. [Synchronous modulation study](https://trid.trb.org/View/2659210) discusses 21/15/9 and 9/7/5 pulse families.
- [Induction drive experiment, fig. 21b](https://www.mdpi.com/1996-1073/13/3/700) uses 850 Hz below 0.12 per unit and 1000 Hz to 0.94 before selective harmonic elimination. Liberty borrows the two frequencies. [390 kW bench, table 2 and figs. 12–14](https://www.mdpi.com/1996-1073/19/4/900) gives a 600 Hz asynchronous example with traction and regeneration. [SiC trial, fig. 12](https://ietresearch.onlinelibrary.wiley.com/doi/full/10.1049/els2.12004) compares 1 and 6 kHz on a Stockholm C20. No fleet-specific SiC assignment follows from that trial.
- [Giruno motor](https://tsa.at/tsa-referenzen/stadler-rail-e250-giruno-for-sbb/) at 95 Hz and 2830 rpm implies two pole pairs. Pairing its 6076 rpm limit with [250 km/h](https://www.stadlerrail.com/api/docs/x/a56791c29b/smile_sbb_en.pdf) is an approximation. Mesh slope is estimated.
- [Acela](https://www.trainweb.us/tgvpages/acela.html) has 40-inch powered wheels. The [reported ratio](https://craigtouchton.com/trains/amtrak/amtrak-trainsets-metroliner-turboliner-talgo-acela.html) is 71:23. Assume two pole pairs and reuse these dimensions as a proxy for [Liberty](https://www.alstom.com/solutions/rolling-stock/avelia-liberty-combining-the-best-high-speed).
- [2N2 technical manual, §4.3.3](https://www.gdl.de/fileadmin/user_upload/www_gdl_de/pdf/service/technikbroschueren/rgv_doppelstock.pdf) describes six-pole induction motors at 3793 rpm at 320 km/h with IGBT control. [TGV M, §7](https://comptes-rendus.academie-sciences.fr/mecanique/item/10.5802/crmeca.256.pdf) changes motor mounting. Use 2N2 speed as a proxy for M and estimate both mesh slopes.
- [CR200J1-J](https://www.china-emu.cn/Trains/Model/CR200J1-J/) supplies a 4.43 ratio, 1.25 m wheel and 62.55 Hz at 1863 rpm. [Locomotive gear study, table 1](https://www.mdpi.com/2076-3417/15/19/10597) gives 174.97 Hz at 20 km/h on another locomotive.
- [CR400BF procurement listing](https://www.qianlima.com/bid-635058868.html) gives four poles and 5508 rpm at 350 km/h on worn wheels. Use a [35-tooth HSR proxy](https://www.mdpi.com/2076-0825/12/3/103). [Secondary launch description](https://zh.wikipedia.org/wiki/复兴号CR400BF型电力动车组) distinguishes 150 Hz from the Z variant's 220 Hz.
- [E5 ratio](https://train.mi-ktt.ne.jp/jre/e5/) is 82:31. Use a [nominal 860 mm high-speed wheel](https://www.toyodenki.co.jp/product/railway/gear.html) and assume two pole pairs. The [500–1000 Hz description](https://www.youtube.com/watch?v=jDkTO_8RQ8k) is an uploader's account. The media request returned HTTP 403, so those endpoints remain provisional.
