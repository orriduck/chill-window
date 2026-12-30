# Locomotive bell, electric traction, auxiliaries and train signals

Checked 2026-12-29. Audio references informed the synthesis only. The train graph uses native Web Audio throughout. No recordings ship with these effects.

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

These are frequency readings against **clip time**. None supplied a synchronized speed trace with an identifiable inverter line. Pass-by recordings combine rolling sound, auxiliaries, propulsion, reflections and Doppler. They cover the earlier readings. The recordings behind the current model are in the next section.

| Stock and audio source | Window starts in seconds and measured peaks in Hz | Interpretation |
|---|---|---|
| [Giruno in Romanshorn](https://commons.wikimedia.org/wiki/File:Giruno_auf_Testfahrt_in_Romanshorn.webm) | 15/19/21 s → 1094/1013/990 | Pass-by, suggests a second band near 1 kHz. 434–440 also present away from the train. |
| [Acela 2159](https://archive.org/details/youtube-Mw_gwUt97jo) | 69.95/71.30/72/73.40 s → 317/303/293/276 and 628/598/591/549 | Descending pair around 300/600, no unique motor order. |
| [Avelia Liberty 2169](https://archive.org/details/2025.11.12-amtrak-nextgen-acela-train-2169-boston-south-station-new-york-city) | 278 and 286 s → 1562, 1744–45, 2872–78 at Boston. On board 24:00–24:04 → 1828–1840, 26:20/25/30 → 418/418/416 | Bell family in concourse, train off camera. No carrier assignment. |
| [Lyria at the Saône](https://commons.wikimedia.org/wiki/File:TDV_Lyria_franchissant_la_Saône.ogv) | 0/0.5/1/1.5/2 s → 638/633/626/620/608 and 1001/995/988/975/994 | Short pass, generation unknown. |
| [TGV M 1021 in Nancy](https://commons.wikimedia.org/wiki/File:2026-10-05_passage_de_la_rame_TGV-M_1021_acheminée_à_la_gare_de_Nancy.webm) | 2/5/8/11 s → 253/257/252/244 | Delivery movement, own traction unconfirmed. |
| [CR200J Beijing departure](https://archive.org/download/BiliBili-BV154411q7ET_p1-TE8VB/BV154411q7ET_p1.ia.mp4) | 1/5/9 s → 718/701/721, 9/13/16 → 1768/1744/1705, 62/66 → 689/682 and 1393/1370 | Proxy for game CR220J. Use the 700 Hz region. Possible auxiliaries. |
| [JR West VVVF catalogue (285 series WPC9)](https://vvvfdb.stars.ne.jp/vvvf_data/jrw.html) | Hitachi/Toshiba 2-level IGBT WPC9, 96:17 narrow-gauge gear ratio on 860 mm wheels | Asynchronous ~330 Hz launch sweeping toward ~920 Hz before synchronous pulse steps. |
| [E2-1000 / CRH2 3-level IGBT family](https://www.toyodenki.co.jp/product/railway/gear.html) | 85:28 (3.036) high-speed gear ratio on 860 mm wheels, 4-pole induction drive | 400 Hz launch sweeping across ~400–780 Hz before 9/5/3/1 synchronous pulses. |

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

## How each effect is layered

Each effect is a set of layers or a short sequence, never one tone. The recordings were read offline (spectrum and envelope), and each layer has its own synthesis.

| Effect | Layers |
|---|---|
| Traction | Up to 8 inverter lines that sound together, motor core hum, gear mesh. The band changes give the jumps. Wheel noise is the separate track bed |
| Air conditioning | Duct air, diffuser air, fan tones that glide with the fan speed, compressor hum, contactor clicks |
| Bell | Clapper noise, 14 modes that ring |
| Horn | For each pipe: body, reed, second partial. The pipes sound together (chord) or in sequence |
| Chime | For each note: the note and a short, higher strike partial |

## Traction lines

The stator frequency is `fs = km/h x electrical slope`, +1% on power and -1% on braking. A line is `hz + order x fs`. A fixed `hz` with side lines is the asynchronous mode. `hz = 0` is the synchronous mode. A negative `hz` with a high order is a carrier that slides with speed. The [drive table](../src/audio/railAcoustics.ts) holds the lines, their levels and the speed of each band. All bands of a train have the same total power, so a band change moves the pitch and not the level.

Speeds in the recordings come from the lines themselves (the slope of the synchronous lines), not from a speed trace. Band speeds on braking are estimates, about 10% lower than on power. Bands of the 285 above 44 km/h and of the TGV M above 60 km/h take their speeds from the family.

| Train | Power layout | 10 km/h | 30 | 60 | 100 | 160 | Mesh Hz per km/h | Electrical Hz per km/h |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Giruno | Distributed EMU | 1000/1000 | 1000/1000 | 1000/1000 | 409/401 | 655/642 | 7.600 | 0.8101 |
| Liberty | Power-concentrated | 995/995 | 984/984 | 1433/1432 | 1031/1011 | 1476/426 | 6.179 | 0.5373 |
| Acela 2000 | Power-concentrated | 1205/1205 | 1216/1216 | 524/350 | 643/629 | 462/452 | 6.179 | 0.5373 |
| TGV M | Power-concentrated | 1343/88 | 269/264 | 323/317 | 539/528 | 670/657 | 6.400 | 0.5927 |
| Lyria | Power-concentrated | 1012/1012 | 269/264 | 323/317 | 539/528 | 479/469 | 7.400 | 0.5927 |
| CR220J | Power-concentrated | 1398/1397 | 1410/1410 | 1429/1428 | 1455/1453 | 1493/1491 | 8.748 | 0.6267 |
| CRH2E | Distributed EMU | 1006/1006 | 1019/1019 | 607/577 | 1126/1124 | 1110/1088 | 8.739 | 0.6242 |
| JR 285 Sunrise | Distributed EMU | 1463/1446 | 950/931 | 598/586 | 997/977 | 1595/1563 | 9.870 | 1.1612 |

Each pair is the loudest pull/regen line in Hz before smoothing.

Distributed EMUs (`Giruno`, `CRH2E`, `JR 285`) carry inverters and gearboxes under the coaches, so they are clearer in the cabin. Power-concentrated trains are calm inside, and their lines and cooling blowers are clear outside.

## Air conditioning and the loss of line power

Duct, diffuser and tone values are fitted to a cabin recording of each train or of its family. The start and stop times are estimates: no cabin recording of these trains holds a full start and stop.

At a neutral section the train opens its breaker, rolls without power, and closes the breaker after it:

1. The traction lines stop in 0.08 s. The fans run down and their tones fall. The roof units stop.
2. Only rolling sound is left.
3. The breaker closes. After 0.55 s a contactor clicks and the fans run up. At 3.6 s a second contactor clicks. At 8 s the compressor starts.
4. Traction returns when the driver takes power.

The 0.55 s is from a [neutral zone on the MTR East Rail line](https://www.youtube.com/watch?v=mkWzuIE7OiA). The 3.6 s is from an [E233 cabin that lost and regained its power](https://www.youtube.com/watch?v=gcwVc0Z-hEQ). There the compressor waited 107 s. The game waits 8 s, so that a rider hears it. No recording had a clear release of air, so the game has none.

| Place | Line | Location | Dead length |
|---|---|---|---|
| Gate | New York - New Haven | Real | Real: poles C-66 to C-70, about 320 m |
| Mill River, Branford, Westbrook, New London, Richmond, Warwick | New Haven - Providence | Real | Estimated: 320 m |
| Norton, Sharon | Providence - Boston | Real | Estimated: 320 m |
| Buchs border | Sargans - Innsbruck | Estimated | Estimated: 240 m |

The Northeast Corridor places are from the [60 Hz](https://en.wikipedia.org/wiki/Amtrak%27s_60_Hz_traction_power_system) and [25 Hz](https://en.wikipedia.org/wiki/Amtrak%27s_25_Hz_traction_power_system) system pages and OpenStreetMap, projected on the mapped track ([`phaseBreaks.ts`](../src/world/phaseBreaks.ts)). The breaks on Metro-North track are left out: no source gives their places. Denver - New York via Albany and Boston - Quebec have no AC wire, so nothing loses power there, also not at the border. The Swiss and Austrian 16.7 Hz network normally has no phase breaks.

At 190 km/h the rolling sound covers most of the change: the cabin level falls by 0.2 to 0.6 dB. At a stand it falls by about 3 dB.

## Horns, chimes and door warnings

| Train | Horn (Hz) | Chime (Hz) |
|---|---|---|
| Giruno | 756, 756, second partial loudest | 554, 659, 831 (kept) |
| Liberty | 460, 620, 460, joined | 247, 311, 370, 494 |
| Acela 2000 | [K5LA](https://www.vibrationdata.com/Newsletters/June2003_NL.pdf#page=7) chord 311, 370, 415, 494, 622 | 343, 513.5 |
| TGV M | 388, 679 | 392, 523, 587, 784, **original melody** |
| Lyria | 726, 411, 726 | 587, 740, 880 (own melody, kept) |
| CR220J | 401 + 503.5 | 452, 565, 677, 905 |
| CRH2E | 440 + 554, **estimated** | 377, 458, 534 |
| JR 285 | Music horn 264, 334, 396, 534 | 440, 587, 659, 880 (own melody, kept) |

The SNCF jingle is a protected work. The TGV M and Lyria chimes do not use it. The 285 also has an air whistle (343 and 547 Hz); the game has no event for it, so it is not built. The auxiliary hum stays at 50 Hz (SNCF, CR), 60 Hz (Amtrak, JR West) and 66.8 Hz (Giruno, [Hardy et al., ICSV14](https://www.acoustics.asn.au/conference_proceedings/ICSV14/papers/p421.pdf)). The bell rings only on Amtrak stock in the USA and Canada.

### Evidence behind the estimates

- [Boucher & Stegemann, DAGA, figs. 1 and 3](https://pub.dega-akustik.de/DAGA_1999-2008/data/articles/003063.pdf) separate speed-related lines from switching bands in railway noise. [Electromagnetic force spectrum, fig. 5](https://patents.google.com/patent/WO2026018373A1/en) gives fc ± 3fs. [Synchronous modulation study](https://trid.trb.org/View/2659210) discusses 21/15/9 and 9/7/5 pulse families.
- [Induction drive experiment, fig. 21b](https://www.mdpi.com/1996-1073/13/3/700) uses 850 Hz below 0.12 per unit and 1000 Hz to 0.94 before selective harmonic elimination. [390 kW bench, table 2 and figs. 12–14](https://www.mdpi.com/1996-1073/19/4/900) gives a 600 Hz asynchronous example with traction and regeneration. [SiC trial, fig. 12](https://ietresearch.onlinelibrary.wiley.com/doi/full/10.1049/els2.12004) compares 1 and 6 kHz on a Stockholm C20. No fleet-specific SiC assignment follows from that trial.
- [Giruno motor](https://tsa.at/tsa-referenzen/stadler-rail-e250-giruno-for-sbb/) at 95 Hz and 2830 rpm implies two pole pairs. Pairing its 6076 rpm limit with [250 km/h](https://www.stadlerrail.com/api/docs/x/a56791c29b/smile_sbb_en.pdf) is an approximation. Mesh slope is estimated.
- [Acela](https://www.trainweb.us/tgvpages/acela.html) has 40-inch powered wheels. The [reported ratio](https://craigtouchton.com/trains/amtrak/amtrak-trainsets-metroliner-turboliner-talgo-acela.html) is 71:23. Assume two pole pairs and reuse these dimensions as a proxy for [Liberty](https://www.alstom.com/solutions/rolling-stock/avelia-liberty-combining-the-best-high-speed).
- [2N2 technical manual, §4.3.3](https://www.gdl.de/fileadmin/user_upload/www_gdl_de/pdf/service/technikbroschueren/rgv_doppelstock.pdf) describes six-pole induction motors at 3793 rpm at 320 km/h with IGBT control. [TGV M, §7](https://comptes-rendus.academie-sciences.fr/mecanique/item/10.5802/crmeca.256.pdf) changes motor mounting. Use 2N2 speed as a proxy for M and estimate both mesh slopes.
- [CR200J1-J](https://www.china-emu.cn/Trains/Model/CR200J1-J/) supplies a 4.43 ratio, 1.25 m wheel and 62.55 Hz at 1863 rpm. [Locomotive gear study, table 1](https://www.mdpi.com/2076-3417/15/19/10597) gives 174.97 Hz at 20 km/h on another locomotive.
- [CRH2E / E2-1000 drivetrain](https://www.toyodenki.co.jp/product/railway/gear.html) uses an 85:28 (3.036) gear ratio on nominal 860 mm wheels with 4-pole induction motors and 3-level IGBT control.
- [JR 285 Sunrise Express](https://vvvfdb.stars.ne.jp/vvvf_data/jrw.html) uses JR West's 96:17 (5.647) narrow-gauge gear ratio on 860 mm wheels with 4-pole WMT102 motors and WPC9 2-level IGBT converters.
