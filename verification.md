# Baie-Comeau verification

Build dccf29ebb78e9873759d5eccaf3ab1982a99a7d7 on 5fcf5e4c. This evidence branch has no parents. The screenshots of the running application use WebGPU on an Apple M1 Max. The daylight and late-afternoon views use 13:00 and 17:48. Game-only guides include green-space boundaries and tree ranges. The loading artwork is an adaptation of [ChristianT’s photograph](https://commons.wikimedia.org/wiki/File:Quai_principal_du_port_de_Baie-Comeau.JPG) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Results

- Typecheck, production build, docs check, budgets, release check and Wrangler dry run passed separately. The initial JS uses 534.6 KB gzip. The leg uses 1.32 MB. Baie-Comeau pack bafbf40d46e6 uses 405,346 B raw and 188,710 B gzip. The bake was scoped to Baie-Comeau.
- Final core plus Baie-Comeau and endpoint tests 177 passed (177) including four seamless rides, four about-page cases, five port cases and all three realTrack cases with the station list locally restricted to these two endpoints. The test file in the repository is unchanged.
- On 301eee92 the broader 18-file run had 188 passing tests and one aggregate realTrack failure. Denver Union, Fort Morgan, Hastings NE, Jackman ME, Lincoln NE, McCook and Waterville ME miss the station trace tolerance. Neither endpoint of this leg was flagged.
- The full release command stops in the height test because Osceola to Galesburg, Waterville to Jackman and Jackman to Saint-Georges have outdated ground samples. On the new leg all 93 locations match the stored coordinates. Median and maximum absolute differences between rail and DEM are 3.3 m and 145.0 m. This comparison includes elevated spans.
- The all-area run during refinement included core, train, track, roads, land, stations, ui and tools. 19 failed | 1121 passed (1140). Every Vitest run used a single worker. The signage test requires a photograph at every open station. Both Tadoussac and Baie-Comeau are proposed passenger stops and their signage remains explicitly estimated.

Failed suites in the area run

- src/__tests__/land/grassPopInContinuity.test.ts
- src/__tests__/land/horizonBands.test.ts
- src/__tests__/land/midrouteP0Fixes.test.ts
- src/__tests__/stations/bosRound10DeadEndsFeet.test.ts
- src/__tests__/stations/bosRound12GradesSlits.test.ts
- src/__tests__/stations/bosSouthBayCambridge.test.ts
- src/__tests__/stations/bosStraddlePiers.test.ts
- src/__tests__/stations/bosVergeParapets.test.ts
- src/__tests__/stations/stationSignage.test.ts
- src/__tests__/stations/usAssetsBatch2.test.ts
- src/__tests__/track/allstonVegDeterminism.test.ts
- src/__tests__/track/cityCutting.test.ts
- src/__tests__/track/legHeights.test.ts
- src/__tests__/track/measuredLines.test.ts
- src/__tests__/track/providenceBoston.test.ts
- src/__tests__/track/realTrack.test.ts

## Moving samples

Scene toolkit, 1440 × 900, DPR 1.5, 16 seconds each.

~~~json
[
  {
    "view": "seat",
    "km": "64.92-65.77",
    "fps": 44.91,
    "worst second": 44.27,
    "p95 ms": 33.4,
    "p99 ms": 33.4,
    "max ms": 33.5,
    "hitches": 0,
    "draws": 259,
    "M triangles": 2.2
  },
  {
    "view": "chase",
    "km": "64.92-65.77",
    "fps": 45,
    "worst second": 44.52,
    "p95 ms": 33.4,
    "p99 ms": 33.4,
    "max ms": 33.4,
    "hitches": 0,
    "draws": 153,
    "M triangles": 1.8
  }
]
~~~

## Limits

The current 34 P1s and worsened rows block strict acceptance. The new leg passed the separate line checks with warnings that include 48 terrain jumps over 120 m. The previous leg retained all spatial rows and four independent P0 diagnostics from main. Two tunnel urban cover guards are missing, 603 DEM cells are flagged and the peak grade is 71.3‰ against 45‰.

## Visual inspection and station score

The independent visual review failed. The 99% confidence concerns the appearance of computer graphics. The reviewer found consistent train details across the three views. Flat trees, weak light falloff beneath the canopy, pier waterlines and white station glazing were the four leading cues.

The comparison at km 37.760 and km 65.000 shows the former grass ridge cleared from the deck. The crossing now connects the brick pavilion apron to the street side. In the platform and tidal-span series I did not see a vehicle beyond a road, a branch clipping the train or obvious ballast flicker. The stills do not certify every movement. The coast near km 144.6 has conspicuously angular cuts. Sharp distant peaks and a sparse industrial yard remain noticeable from the platform. Seventeen of 34 P1 rows on this leg need review. These measurements do not certify the absence of defects outside the views shown.

The station score ran with layout, near and roads on 301eee92. **Not accepted.** Fidelity 3, material 2, roads 0, completeness 2, stability 2 and performance 2. Detail and richness were unscored. The horizon sweep, stability suite and full route timing were omitted from this scoped score. The moving FPS samples above are separate.

| Zone | Road IoU | Recall | Precision | Median / p90 centreline error | Junctions matched | Gaps |
|---|---|---|---|---|---|---|
| 500 m | 0.29 | 0.75 | 0.32 | 0.36 / 4.74 m | 8 / 12 | 2 |
| 2,000 m | 0.16 | 0.97 | 0.16 | 1.21 / 1.62 m | 131 / 159 | 4 |

The layout check passed. Eight of ten inner buildings were drawn, with median intersection over union 1.00 on the matches. The second ring drew 302 of 306, with 0.51 m p90 centre error. The line sample drew 86 of 86. The proposed station pavilion has no measured reference building.

The guide tool reported only 13% alignment across 35 streets at km 183.250. Do not use that overlay to measure street positions. At km 65 it reported 100% over 13 streets in the wider search and at km 177.600 it reported 85% over 34. All guides enabled both green boundaries and woodland ranges. The port and SOPOR guide windows include one woodland polygon each and 115 and 299 game trees respectively. No green-space polygon was returned in those windows. The mid-channel view contained no trees. Only the in-game diagnostic overlays are published.

The endpoint at 183.295 km in the fitted game route corresponds to 183.252 km on the survey. The station series at 183.250 is 45 m short of the stop. The junction appears in station-1300-link.jpg. The raw survey anchors remain 48.142757, −69.711420 at 23.1 m and 100° and 49.2249801, −68.1492016 at 21.4 m and 88.7°.

For 301eee92 [GitHub Actions 53176826581](https://github.com/orriduck/chill-window/actions/runs/53176826581) passed the build, test and release guard jobs. Deployment was skipped.

## Tadoussac departure and other spot checks

At km 4.980 the port mask cut a hole into the Route 138 hillside. See check-4.980-chase.jpg and check-4.980-link.jpg from 301eee92. Rail elevation was 116.5 m in the local frame. Mesh samples from −300 to +300 m across the line gave 111–121 m, with the sea plane at 7.0 m. The terrain was present before masking.

The new build limits the village kit east of Tadoussac to a 1.2 km loading radius and 1.5 km release radius, where the measured corridor takes over. The western approach retains its original range. The ground and pier footings are visible again in km4.980-1300-chase.jpg. Both windows, overhead, chase and a wider overhead view at km 1.100, 1.650, 3.520, 4.980, 5.420 and 7.800 show continuous ground at both times. The hillside near km 1.650 looks bare. These are fixed positions, so the scenery transition still merits a moving check.

A street also appears to end on the bank at km 35.980. In check-39.218-chase.jpg the fixed camera intersects nearby trees, while the overhead image shows trees beside the track. A road may fail to connect even when the vertical check clears. The 93.136 and 126.850 views are included for comparison.

At the Route 138 overpass, the final guide had the green-space and woodland overlays enabled. There was one woodland polygon, no green-space polygons and 461 game trees.

## Served files

Fetched HTML, entry JavaScript, pack index and each file belonging to both endpoint packs matched the local production files byte for byte before and after capture. SHA-256 digests follow.

Rebased draft for before-*
~~~
stations/tadoussac/d2389cdba058/
stations/baie-comeau/39475b17d213/
fff5b54ca0d21bb5c96fb1608a368a91d42ae4bea5193ea60f04176d1ba9616f  index.html
e33731b9899e8d5e44395a1c5aa4428a595f18a2bed1306b007174030a713700  assets/index-BEIFpWcw.js
3aa299786f8afce539c3e137084336d7c7effe5f700ae77abe10021f2018bddb  packs/index.json
~~~

301eee92 for check-*, blind-*, the three original guides at the port, SOPOR and km 65, and station link, boarding, walk, crossing and quay views. The blind review and landscape score cover that revision. The follow-up changed only the eastern scenery range of the Tadoussac kit and one test.
~~~
stations/tadoussac/d2389cdba058/
stations/baie-comeau/bafbf40d46e6/
c216060d8a56fef4f941e057285d645eb608e290e2ac18900c7de74ed2eaee12  index.html
77f03a80e83ee1cf2fff7ce2b4c5bcb3a07d8355472e951e021a930b26e0ad47  assets/index-B8322bwW.js
c99c0898c1bb82fafd735fc9ff41dc7b4e02422b48aa9b517465cf22f564dfb6  packs/index.json
~~~

Final build for the loading cover, all main series, km 4.980 guide and all six hillside positions
~~~
stations/tadoussac/d2389cdba058/
stations/baie-comeau/bafbf40d46e6/
f92190ad9b77c41144b21d7d47ba2e4fa3451caf1971d56e2e1647fe617b1661  index.html
ff8d6a4e30959ead23c813d2eb472fa46972023eeb710f63567bcbed1cb09d4f  assets/index-Cyhi2utN.js
c99c0898c1bb82fafd735fc9ff41dc7b4e02422b48aa9b517465cf22f564dfb6  packs/index.json
~~~

## Image SHA-256

~~~
833f41ed60823f3c10c95ea0c03445198984c5ebd1ae04b08939388e86baec88  before-177.600-above.jpg
c4add61c09b3c0e507e8686380109f9e0d470d70ae059b9639ee39ef0487f0d9  before-177.600-chase.jpg
101f84e1524bdef418af4b656c979f42ac70fb01f6d21df9e2ef4f47b7640c3c  before-183.250-above.jpg
c915655f429761455caf5f751403a0e28ed0e67a3abf95c4a50205aa4c628dac  before-183.250-chase.jpg
aa44b20eaf155e611144876a4248da6db3e53e29ec1c23450e77e905e08cc159  before-37.760-above.jpg
65fa86690eccccda2a877664b025dc725027bee553e29731ab55fe12b32ff40b  before-37.760-chase.jpg
44c56791e2b97f05476fa69871146dd4a43930b58113565f2533c8956a082ba2  before-65.000-above.jpg
21a19fdce31f92784cceb7235d9ff686e6c72e67a2dfe387442269310c9b7011  before-65.000-chase.jpg
48cac1a13dbb283e879421df68f43578478f008cbd38fa4237c0ce136839ba9f  blind-177.600-1300-chase.jpg
f43b1b312e672027940ff49c178d79be0fa823e3a4ddf2de10fa232732b783bd  blind-183.250-1300-crossing.jpg
9622c978bc35732941313fe29b39fdc0737af89494cb964a1c370fc944586b2a  blind-65.000-1748-chase.jpg
1b952b99494ec180681fbebdba17738ef8ba82526d2bd0d8014e3ce02c1d3eea  check-126.850-chase.jpg
47fc5bd40c2609475e51d3cdb4a02aa828834983757763ff86014a8f08cf8d33  check-126.850-link.jpg
5334aa9891fd18460f2a9df01fbb8f8afa45444a419367e95c94c80fa106096c  check-35.980-chase.jpg
b5b3a40ac18e71e5905ec8cc417826319b1175e72b0443c6b9264c354fe7ff60  check-35.980-link.jpg
8c4779ce2ca8938c741f8c0c809d1152e4fba22197c638a621f9b95fdc8b086f  check-39.218-chase.jpg
180ee6a77601888c02c61a9aa384cb201eca52033f932569bc22c0263aadd397  check-39.218-link.jpg
3b374fa6d6526047a60b94bda32e02ee28856ae6a9d15acd8ca45ac5c4335bb4  check-4.980-chase.jpg
a7b4a886039441f864c98479678ace1c148b8509625f761efa37e66e0bdbc9b6  check-4.980-link.jpg
6665dff94ccb727513875d94c0bf9463636ae83af7c848e5998751a6c10dc7dd  check-93.136-chase.jpg
ee74b7df8bf5819098f87eb92acbf053c2a5ea34b57dc386914710035815dd7b  check-93.136-link.jpg
bd2860a3408e88e73e8afd600609a637677090648697b84ee678dbf256124d48  guide.jpg
8c864f0a6d691fd79d0594faea4d43e9833d7044031b6bfb3ffe9228761f4e30  km1.100-1300-above.jpg
110073f1ba129b5c604dccfb44acaef864cbfa7e6acac7c838ad5080512b2beb  km1.100-1300-chase.jpg
87238434d9611931700340ed609d7b9f785fdc6d511fe098b9b6466cd99a4d40  km1.100-1300-link.jpg
7cb3a541ad03b926cc432211184b6a6cd744668ce01c731b167c978105a7a00c  km1.100-1300-seat0.jpg
646c8840bed115c63ecc01a4d17124edddc9a1cb0120dd03833aa2c1b287d870  km1.100-1300-seat1.jpg
c4329a25c16da82b3b817199df57600b5ccff71fe6a5ec4c0b6b589efe46369a  km1.100-1748-above.jpg
10751df1c7f87f1cf8cc1fd9fda6fd5a6f26ef738ef766e5a0b8672478fbbfed  km1.100-1748-chase.jpg
2ea5321d80b20ae0142b7fd5440e43921f25d9c5385737e9c85ef7229fa112c5  km1.100-1748-link.jpg
d3c37ee4e3f0acfdb52a31e59453bd80313a6d1de502deda3bc9c0b4ea0ef9c8  km1.100-1748-seat0.jpg
0def043d33131288ea113c16dee6fbc14f090b8bafd41dbb6745ad60ac30aba8  km1.100-1748-seat1.jpg
97ffbf9e97dc86a66935427c3c8d08b1fddbe811678f3f484478690db0b9df6d  km1.650-1300-above.jpg
a9a02cdbb16fc24c168c3ed259a86be1804c344e4968db17a0fdf8e998943c15  km1.650-1300-chase.jpg
ca4d82f7d59a0cff6181a1ae80742c46494be76618a918feafb666952c9b8496  km1.650-1300-link.jpg
82920a21264492fd91e522541d578bdc22c829e28c7e65493e4fef8fc44ebbff  km1.650-1300-seat0.jpg
6b017743af697c64ec8baeef6773f7cafa6ccab51e80aa0aa4d158b362959c84  km1.650-1300-seat1.jpg
d85d2af1389b5ad19036f536094ff56f2f18c691712f0c756c5459c7c000cc72  km1.650-1748-above.jpg
b053b2d6073bef18f91ad131ab6399a7cbfc44984cffb0a89bfeba695ffa5243  km1.650-1748-chase.jpg
5f924853c0d623fbf2492fcdcb97e916276888840690615819df23e1390d3977  km1.650-1748-link.jpg
15dd5457d500f0fee127ab15d489b360308258ae1650430aa50a7e9dae3c513e  km1.650-1748-seat0.jpg
8429d87d3f113f4bf69345e821c177cdfb3d9e81e3d1d39707ec31b713980a3e  km1.650-1748-seat1.jpg
ffa83c4f42153937e69934c155489aa3fb384ae50180455015c8a4a398b5de06  km144.600-1300-above.jpg
e650f5410572ddc810c36d010578dc64b088760ca9d04b72032ca43e868cf34a  km144.600-1300-chase.jpg
7664f9d0718b8274e231e47c80d3aee0b5cac0b59a6c26affe102c0f6bba9ff1  km144.600-1300-seat0.jpg
78237a55bccc681ee6bb1aa64c65435cc40fca88dbd3205129fd58a0f7fe2aa4  km144.600-1300-seat1.jpg
f87a411a33d4c587e8c7210bca3c2abde68d73ac594b0b05cee18fa28dba19b7  km144.600-1748-above.jpg
1cd13c69f010a217e37efb1ed3caaf1ca911a1bad8864765bb1300ccce334aab  km144.600-1748-chase.jpg
a0883a4c9824c34235e9e138c281365d6a634204ae10f85c5c439c5aec2b2efc  km144.600-1748-seat0.jpg
12957662085cf378a5dc454096fa331d2c85b822f827a7bb43e91a0a8add1b85  km144.600-1748-seat1.jpg
fd01ce7a7c6d755f67ed1b94b4d80c43676af0db020b85943c8aef29a81e0500  km177.6-guide.jpg
171f85e00bd9db3d70ccd752c445fb69296000a68f2d1c759702222fa5ef4695  km177.600-1300-above.jpg
6f41c52053c2435b45a3094f20793b40a83fc729b58020c686639d1ee3dd653c  km177.600-1300-chase.jpg
5240e910bf32482736f4fb6bafd8aa3f7aa000ee702d4fe8f981090948e40242  km177.600-1300-seat0.jpg
893edc5d72c68cd2262cf655f0c2359d5d1a65bc9e35e934616454eff814375f  km177.600-1300-seat1.jpg
b7a74de7eb94007559ab4dd9f602f6ad24393a742a59124fa13caf19ea327ba0  km177.600-1748-above.jpg
df847c4c04d4db38e58f3f0501f6e7f3f5da007acc3aef221b02b7b9d72b6d9f  km177.600-1748-chase.jpg
72f38eb89b8fed5628686687872b34bc54d831fd58959c0e8eb0e62d89a16475  km177.600-1748-seat0.jpg
db0ebedf8d34e6e1ea69ff9e39a407d2ae9fc19e487e596de67f5b1ae1c580ed  km177.600-1748-seat1.jpg
1892e7fff92447a038ccec4060aaac6fbc9def22caab190ca0bb564978b30204  km181.500-1300-above.jpg
052ac1e9752329fc3cfa791b051c813e8927b3b5454f492d156b658a72daceb4  km181.500-1300-chase.jpg
f6ae87ab910e9a8eb44f903a14454a0e196acc5f73c4d69a17ba91497306f23f  km181.500-1300-seat0.jpg
126d4299317b40125b29075654cbdf3e5bfe59400022e923b03b988d1410c5be  km181.500-1300-seat1.jpg
e05f71ac8596279c7e25970229eff2e3a2993f697c6de05edb4d43e00e3e9a49  km181.500-1748-above.jpg
82c34ee0397325ae4303ee0f1939830dfea785db6366f4b6a953b6d17a34566c  km181.500-1748-chase.jpg
18db17569f121ec53e4d84bc5800b73abc7784b97c2111a8ab040d4ea1a07f37  km181.500-1748-seat0.jpg
a6d67f17d8d37f2e1be6e06a01b583e0b18e4b85b6268ba5fbd0a6cbd59ed85a  km181.500-1748-seat1.jpg
bd2860a3408e88e73e8afd600609a637677090648697b84ee678dbf256124d48  km183.25-guide.jpg
f1dd522aa127e33a2ac737552c61b0eef5fef00e93d205c0fc7a8464e8bbde1a  km3.520-1300-above.jpg
e967701085c0b889c00ed2d88075936a725e53b122dbf47007ba05b676896ae6  km3.520-1300-chase.jpg
e72bd8f5c5ffadefb2c77d0aea6217c137534767ec18b04512ce6b60a6ee9c40  km3.520-1300-link.jpg
d71d55d5f4d5af3d6c7a755fa3e6dc147a1818b267d2e09b533b2bb42339afff  km3.520-1300-seat0.jpg
16bb8c7e9f923407ced504cdbbd5f505bf214a0fd4bd5710a71bf619b9a2ec5b  km3.520-1300-seat1.jpg
87e191f5936b13694c109ae72f0e42e709cee0034262e132983dfa6ddb5be8b7  km3.520-1748-above.jpg
dedd40c11aac6cdfd8b91e37adfd32eb67fd96c140848f44562ca725d130803a  km3.520-1748-chase.jpg
cbf06b59c12baa05273d6edbbd981a68971ad5b353badd18e252e1fa9ce14bba  km3.520-1748-link.jpg
f16283a430c2aa0db3ac53f5011fbe90d4ed471970a9d0f83e66757b49296836  km3.520-1748-seat0.jpg
02d8880254a9780a2269064a5827bfddd2ce1fb9c4c07d0c1ef0bb31da71ab13  km3.520-1748-seat1.jpg
c1d9d1c05b958bd79cc940f0e7a29bf13544223f17e4acd3b982e0a92767194f  km37.760-1300-above.jpg
fcfe174dc3564346aac8a3f19530e283596fd652516c7bf14365f7e49a8ceafa  km37.760-1300-chase.jpg
fccb08378f33d23fdc72cfd0b55aa07006192fdfe636417acc82c915c71c8cbe  km37.760-1300-seat0.jpg
148ca1e77eb44f8592e742c98abbbd97b4391f6ab41059c5612a9ae01d9baf2b  km37.760-1300-seat1.jpg
c0e402b027b45de6d374e51d4307c7b6875aaaf7fd6b29c834c4f00cb9d2af13  km37.760-1748-above.jpg
39df7d95baa4a24a643439eb4e899b16f512382ccd9e6aee5d1db0fa340a7c74  km37.760-1748-chase.jpg
bf3af163be430a725314a99f12616cb789151c5c77eb187b22b898188626e041  km37.760-1748-seat0.jpg
e8446e10e9416bcfb5e790097e3c344e8899e733a6a3a30df2b79938231c5cd9  km37.760-1748-seat1.jpg
9c1cbc7eb976e9a2267f40d959b7857888d026b0db71e40b6b74eac0136b1d06  km4.980-1300-above.jpg
a5f19076ea317704a527f9f96819a83e930bb6c01e10df6b21dea8a6f2f00172  km4.980-1300-chase.jpg
6f12695979ecef853f6b4aeba3f616b9ee3e12559fb473f4f78fd31372dc8994  km4.980-1300-link.jpg
dd4af2e4f00908ee0c50e928eecda0bf6e797c1bb613cc944f68525b4afc0e65  km4.980-1300-seat0.jpg
7c87acca0cd1ec91fb3c6a664fa2ad7851277c8eacfb8d44089c07fafb62c1e5  km4.980-1300-seat1.jpg
9b9e578567f9c7816ec7f893f6c2619dd4d7ea91e8ee1022df3ccdc7b298ec23  km4.980-1748-above.jpg
f14a487ea0e1d834170918188757d1abf96f348be3254d003479ec02dcea192a  km4.980-1748-chase.jpg
fee31059b4eed79a41cdb5450e818fb00ed2e5a9b703c88ba337507aab31976f  km4.980-1748-link.jpg
0dc62ea40de3bfe5f52d58abe49e259ff2e80eedae29ff1409751c6c7bca8843  km4.980-1748-seat0.jpg
f5d592d46f4cbfd02ec48504f50b0cc6695bdfe00f1d1371e33240560a889008  km4.980-1748-seat1.jpg
a30e06db590e40cd4d5a74d25fece059b4cd9c0551495c56c9a3889f66af44f3  km4.980-guide.jpg
959557b49485610c73f728187a7f291460050be3c3d7927355fe7394ca15a4a3  km5.420-1300-above.jpg
66611ccf2611cc90d949b3ef3ed25b5c668acbe4d807c9848a48e3e08f56d465  km5.420-1300-chase.jpg
f0e2fc812df66723f6d78cc7080660d0bae693895fa0bb2458e0c469c5213af1  km5.420-1300-link.jpg
e4f823d1c54d5686ede1029a8a3abda51de05086f4dbb1e7a58ffde1ca657307  km5.420-1300-seat0.jpg
27e36970e07d5fe70dda71ae2fc597a691e5c78b26150a3d00c6d4d79d029f38  km5.420-1300-seat1.jpg
51f7008d9e11f0cb3ebcb87de841cde187f94e9874e8fa4d639d4c17a0472fb3  km5.420-1748-above.jpg
37dff6d2ab67bda11d1d446794afbb1cb954cb827ec132efb62221b35ca5083a  km5.420-1748-chase.jpg
4b7bb228fec6e512a25eb25dd948867a7251a46a027fa6b38e3a710e8b48420d  km5.420-1748-link.jpg
87acf4a943a57993ed0e8917abb4a0ab3bc33106ae4d75cfceca2edcf00a7b2d  km5.420-1748-seat0.jpg
cfc1bccbef7bb7a00473abf784ee0f350cea2b0bab8d01592e5f4a14f264b7f8  km5.420-1748-seat1.jpg
6af0a55cd124370ca27bb93918016862a1fc3868e3036618c8f43d2fc6a572bf  km65-guide.jpg
c58068c82efc6f6667ecf8a69c9548042a6935af15f6c2afec66882c4b1a2d2f  km65.000-1300-above.jpg
0a703fd99f18f7160adb63d145962d4c56ecafca0ec72041ca14b815c1a30324  km65.000-1300-chase.jpg
4fe635d69051122213aa28aabe8bcf566991188a6e79ad7c84ed1cb8391f67b4  km65.000-1300-seat0.jpg
2f5517865a33b02695e6f4ed12f6cf9a405f80adfe1105d8af4fe58750e7da11  km65.000-1300-seat1.jpg
3fe4d69b209a054b5c9cd5c2430d7cfdf34748d25e1d2f0fd007f531c75f4b45  km65.000-1748-above.jpg
22ca3ab10e32eb0156d518f865a96e36a6826b3cfd28c9395dda068239cf89ef  km65.000-1748-chase.jpg
2d8981343e45d955791f5acfd994bba2a1dd867683a59aaf55388ad7d34cbc13  km65.000-1748-seat0.jpg
267bfcb2410932eb9ae7539e5641890fa92cfd0278aa246e3aa12b13f734aeaa  km65.000-1748-seat1.jpg
f08ccac2e0ccc1cc375c89ce5c4f53f507c7edd260401dbb9a842ab7a17aed45  km7.800-1300-above.jpg
e4124b533d1d27ade369cadb8b1448993f84437faa0a4801a6bd528f38b2a7a9  km7.800-1300-chase.jpg
a6ca4d1e9dbc5cf635bf705d2a788f6a111cd6cf20242fac7c1253f5ab5d5244  km7.800-1300-link.jpg
367e81a80b9b7fa781e75cd2b5f42916c23f2dcb5b92ec69a8627cf04a5b6e43  km7.800-1300-seat0.jpg
17b38af639c5c419737eaafe05b3a332c58b70d4bdf01f574506b2c655898610  km7.800-1300-seat1.jpg
905f39eae3276a82d4893b3721a41d94c860cafb992b8fbe53d84bf94a43f69e  km7.800-1748-above.jpg
28cc880e3fdd384a8520deac9c71ca54c112b3ab48c78a24721548fb3e013802  km7.800-1748-chase.jpg
3826fb1c8e0b20b9be042ac997278d68956e7c17f9ba92c9d1437e881407a525  km7.800-1748-link.jpg
dbcb4683f407aa7f51cd567785f31a19706a336d937092e60cf37cbf3d700ad3  km7.800-1748-seat0.jpg
9e3629665f46b9922c93a7f108a50d733c0f158182f012db816561c3be8eb005  km7.800-1748-seat1.jpg
bb797d84aa61cfb5a5d01e843419c8b979d1c1385cb4e60c8d1457b093a2dfab  loading-1300.jpg
27abca9f048b49b097a96dce605cfb4787c808059c6b1ac8e1bda99ed611ce4e  station-1300-above.jpg
32792d5cad0d1a47738641726e31bbb7cd017f68e5991973f57230eabd86402b  station-1300-boarding.jpg
ade269e39ca5ab9183fc75b53210f2b2e3e79bcb252863eb6599a36212153c56  station-1300-chase.jpg
f43b1b312e672027940ff49c178d79be0fa823e3a4ddf2de10fa232732b783bd  station-1300-crossing.jpg
664e36db529a715caef2c6e715a4ddd7040ff54d4a9b183b2f79743d2b801984  station-1300-link.jpg
5d35c250c4759e3be19340de791c0ae26f975b5f70460dcb91b5253ad657164c  station-1300-quay.jpg
804d2335a6e8d0df8dcf507e180d8a07dcab67012f7fe1eda681732c1b57b2d3  station-1300-seat0.jpg
d3354367d29222c80b21b82b2d9e9313f3e8f21e0d57a8a7c554bb3a80fb2ce1  station-1300-seat1.jpg
e73204a2b12097798e2bc49f825f0656df2e07898357d1c62d84aafc8c41be12  station-1300-walk.jpg
6275c96e83dab0c4496cf1baddfe135c406a9d6a38372979819df0ae2461bfb3  station-1748-above.jpg
efd497ff93dd3c4832954ca5d87b57b7d7c9d6147d191834f4eef1af93e4d25d  station-1748-boarding.jpg
76494c374d5861c5525bdc9b6d5e12a9d23339e130c95597d0c66d76930c939e  station-1748-chase.jpg
8a62d3eabf668b9f181c9e5aa78f51a9fb2bf3391eee6a43cb676401acde79b5  station-1748-crossing.jpg
8d14660f39e359ac75e361e792e378505d79f0acb8163d0b02c63b5d93b9e4cf  station-1748-link.jpg
75d5e6c3bcc6aeced277bf3a42afa698c52da70f6fdba96f4aa2a5988f959527  station-1748-quay.jpg
30e05bd1040a1010218b68a3a2752ff6c7f8415cef2f0eb2d3ba0fccff395d14  station-1748-seat0.jpg
d39195c4d5cdb3fb6fc55b2e4c71605ae23a7319e9d58c94d6040c7322b0962f  station-1748-seat1.jpg
37e56d9bc35e8ecfe201712a0eb4d08b624b2da52170519637378bf90e311cc4  station-1748-walk.jpg
~~~
