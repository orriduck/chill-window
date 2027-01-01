# Verification

The scene tool used WebGPU. Each capture batch checked the served HTML, entry module, pack manifest and every file of both station packs against disk. The lists below give pack paths followed by SHA-256 digests.

## Original proposal on 66bb9da9 (722b40ef)

~~~
stations/baie-comeau/bafbf40d46e6/
stations/port-cartier/fa07f43ecd02/
c2c3bc54a2ce063f5ef459e8fc779bb95655082f414a5d302b33352bae1d9b95  index.html
42944a7466da39223cfed6e25aac6eb3af5aa16de65876fad2296933a59d6515  assets/index-R7EHnTly.js
475405bda4ffad112580490ae2aad73fdef48e0c2d52a973c5cf058aa30ac4d4  packs/index.json
~~~

## Revised on 3b7f373d (408d50a5)

~~~
stations/baie-comeau/bafbf40d46e6/
stations/port-cartier/31e5acd5c7a4/
d2d88b0f131de721a1b778f15e7dece121b1c60babff56c1daa4e448f5d903b5  index.html
f9a98d7133ca2b330dae681c74ec8394be46f37e6055d42f675d7cc568ea11d8  assets/index-BN7I9Rq8.js
ea89961d25ee2bd8beeb8904f2e839f5523be03ae679a30e63eed9f18751af19  packs/index.json
~~~

## Moving ride

Apple M1 Max, 1440 × 900, device pixel ratio 1.5. Two 16-second moving samples starting at km 142.2.

~~~json
[
  {
    "view": "seat",
    "km": "142.29-142.57",
    "fps": 44.63,
    "worst second": 42.59,
    "p95 ms": 33.4,
    "p99 ms": 33.4,
    "max ms": 50,
    "hitches": 0,
    "draws": 269,
    "M triangles": 2.7
  },
  {
    "view": "chase",
    "km": "142.29-142.57",
    "fps": 44.3,
    "worst second": 41.31,
    "p95 ms": 33.4,
    "p99 ms": 49.9,
    "max ms": 50.1,
    "hitches": 3,
    "draws": 206,
    "M triangles": 2.6
  }
]
~~~

## Geometry and diagnostics

The revised game stops are 145,867 m apart. The source survey measures 145,903 m. The maximum rise per kilometre is 18 m. Both existing anchor proposals are maintained at their exact agreed coordinates and bearings.

| Survey fit | Inbound p90 / max m | Outbound p90 / max m |
|---|---:|---:|
| Baie-Comeau | 0.85 / 6.68 | 0.18 / 4.22 |
| Port-Cartier | 0.31 / 1.81 | 0.07 / 1.15 |

At the exact Port-Cartier stop the guide now uses the local survey frame. Fit is 86% on seven matches with a 0.3 m median and heading 118°. The stop is the playable limit. The outbound spline follows the first 100 samples of the ore spur and extrapolates the tangent beyond those points. A future through route must replace this estimate and continue the estuary.

The relief check sampled 31 open places. Median deviation is 4.6 m and maximum 57.8 m at the bay viaduct, down from 110.13 m. The strict whole-line checks passed with two warnings. The track at Port-Cartier lies within 6.4° of perpendicular to the route chord, and 24 terrain changes exceed 120 m with a 216.5 m maximum.

The proposed crossing now leaves the Baie-Comeau street grid. The unfiltered extract and the road cache each contain 80 candidate public ways in a conservative buffer around the open line, including crossings and unpaved stretches. Public roads in the baked street layer comprise 40 runs over 20.61 km. The route-specific test checks both count and length. The shared clearance assertions still apply. Crossings are tested separately.

## Test scope

The versioned build used only the Port-Cartier pack bake. Typecheck, docs check, build, budget check, release check and Wrangler dry run passed. The latest targeted runs passed 21 station, ride and release-page tests, three realTrack checks restricted to the two endpoint IDs, and four street and crossing checks for the two legs. The full 91-test lineRoads run passed immediately before the west-end terrain fix. The road coverage update after the build touches tests only.

The preceding revision passed 211 core and targeted tests. The full release command stopped at legHeights on Osceola–Galesburg, Waterville–Jackman and Jackman–Saint-Georges. The unfiltered realTrack suite also reported out-of-scope station fits. The broad area run exposed the road-count issue above and separately reported failures including existing routes and general terrain tests. These broader runs are not green.

The maximum open-line error occurs at km 3.996 on the viaduct, where the rail is at 68.4 m and the ground input is at 2.0 m. The height test removes the common vertical offset of 8.56 m before comparing relief.

Unfiltered realTrack flagged Denver Union, Fort Morgan, Hastings, Jackman, Lincoln, McCook and Waterville. The station signage test stops at Tadoussac because it requires a verified sign photo at every stop. Port-Cartier also uses estimated signs for the proposed passenger platform. Its credited industrial portrait is not a source for the lettering.

## Landscape score

**Not accepted.** The layout, near and roads run returned fidelity 3, material 2, roads 0, completeness 2, stability 2 and performance 2. Detail and richness are unscored. This partial score lacks a matching photo viewpoint, a horizon sweep, the scoring harness stability tests and a full route performance sample. The separate build budget and short moving ride do not replace them. The layout run matched 2/2 buildings in ring A and 122/122 in ring B. There were zero console or page errors in this score run.

| Zone | IoU | Recall | Precision | Centreline p90 | Junctions | Detected gaps |
|---|---:|---:|---:|---:|---:|---:|
| 500 m | 0.90 | 1.00 | 0.90 | 0.71 m | 2 / 2 | 0 |
| 2 km | 0.05 | 0.99 | 0.05 | 1.62 m | 37 / 51 | 0 |

The two inner junctions have through markings and one has a notched corner. The outer mask has very low precision, and the outer median width error is 51.81%. The near material audit points to uniform facade sheen. These issues remain open.

The wider area run during refinement covered core, train, track, roads, land, stations, UI and tools. It recorded 1,152 passing and 18 failing tests across 270 suites. The new line's street-count failure subsequently passed on the full 91-test lineRoads run. The other failures were in grassPopInContinuity, horizonBands, midrouteP0Fixes, jackmanSaintGeorgesRoads, bosRound10DeadEndsFeet, bosSouthBayCambridge, bosVergeParapets, stationSignage, usAssetsBatch2, allstonVegDeterminism, legHeights, providenceBoston, realTrack and yardThroat. No aggregate rerun is claimed.

The first CI build caught 20 freight-siding faults at Baie-Comeau. The direct track diagnostic reproduced 20 at 850 m and zero at 1,800 m with the same tracks and thresholds. Only the new line's terrain transition changed. The local captures use the original merged Baie-Comeau pack and the rebuilt Port-Cartier pack. The partial score predates this west-end adjustment, approximately 144 km from the scoring site.


## JPEG SHA-256

~~~
5bfebafc78d65095a55e053674dff636bbaafb680f4a91de6983f9019bec6cc6  bay-1300-above-before.jpg
cf6ec832cfa9c955a728703a8db173073e5c6ef5b9090a32298357c80996078d  bay-1300-above.jpg
21a99006efb24b244909b90e1ea6a71d2cd7bf42643a9e80eb8c203755e03d50  bay-1300-chase-before.jpg
8f0e542f239016905ebd7959bb5e81299bceab3ce22b9f9556cfacd138ffab0f  bay-1300-chase.jpg
ddfc1d307bf48698dd47b50154780ef2ddc9e2bd824d01bbd2bafe8a5b34c45d  bay-1300-seat0-before.jpg
4ff498314a041a2f1934090de90677d52da35fc6b1f19aebdffb4830f518af34  bay-1300-seat0.jpg
9b2349befe9a6c9224389406526a8da6f5feae0ee8d1f7e84c3c800cea29692f  bay-1300-seat1-before.jpg
62c0f30e999fac0976461d3f249f80304dc486cff4af74d6367227fbf7a33908  bay-1300-seat1.jpg
1fb76ee325a3589040584f1c2f1978998892bac33e1e06f3eba4dace8991e12c  bay-1748-above-before.jpg
3e7f9a3873d67f50c924b8077189856f5e8ef7ca9e01e6b46631f1a62296727d  bay-1748-above.jpg
828035a4a33210f48716037b85cff9fe9c59812a4c39b4135b20d22adb1c9861  bay-1748-chase-before.jpg
2d27bc788ffb8bf6e18dc600b0f167e996b2b2a2660db677db089943240c725f  bay-1748-chase.jpg
0f107bfde7cffe5369432ae3f6d7e2a351e7fe5906623af2bae6f5d19c3b1c3d  bay-1748-seat0-before.jpg
6d3040c7f5f38fcea2d9bbdd01c168622bab65d0cc54755a778a51ee3e67b5a0  bay-1748-seat0.jpg
66ed6079d5cd94a79917ed99f9909fd375200319766de3993cf0a78c66fcc390  bay-1748-seat1-before.jpg
b37fb062b467000eb8136b93f741dcca5451976a4923271b2cf3f2ca8a71a156  bay-1748-seat1.jpg
22d46b69ba3d2b116f9aef967d6acf3c6be300727ccff6b1990aab8a8d26b4d8  bluff-1300-above-before.jpg
d06ff02b0406674aedbd514c659e3eb554d33f956217a97bc9427c4fea5edaa9  bluff-1300-above.jpg
64f01b38586ae4d0c6cda00301c4f61d344c40d57e761a2f6fba6c47d95c0e43  bluff-1300-chase-before.jpg
6c4b54943219be7b826fbbc2abfe1f9bd02e14f0212e11cd6abe5147209b547e  bluff-1300-chase.jpg
474b58ed30720b83f496fd290a6883f53cd646abf522337b83c798f52f1d1e64  bluff-1300-seat0-before.jpg
7bdf8c51df7322aa01164677ce4d746abd7493d2a1b4d1e056e2fe0984abaa8f  bluff-1300-seat0.jpg
bd5618297f30b55976c5e9a743da5dac2a87bbd54a013cc085ee22bedc51c25f  bluff-1300-seat1-before.jpg
c59c1fb8d8aa00ea605cceb4b95615322b5b0702cbfff92897873bee8c14270d  bluff-1300-seat1.jpg
00184ef5016350bf1bc2107309a55ba2dcfbd99649ccc4ae20b17e37981ad541  bluff-1748-above-before.jpg
1ec583fc76391806ead25f0dd2d76508094dee0fbac8fcfa89ae782ab7e92c10  bluff-1748-above.jpg
e5d07cf56fe342f958ef80d89c0e22626a2d6a6ccc1593e77f754d6f135d098c  bluff-1748-chase-before.jpg
2d9162330a11716cc80033c678d928a8fd3023cc28250627cbb8301976a43384  bluff-1748-chase.jpg
4b6c2c34a9c6ef8e859f4458f3cc8798aabac23678a216ba016ea8ad24c13449  bluff-1748-seat0-before.jpg
cb2381029c29ee129c038d36a9fe2a4dbaa14c09efc7df85252421451a2098f9  bluff-1748-seat0.jpg
753449c2bf6360f1168f91b46900a37798270d9378427991ecc9038e964affac  bluff-1748-seat1-before.jpg
e9b0cb4df58c9f5d3369389283dc58b43b0bcbca3647b97157469488f80d187d  bluff-1748-seat1.jpg
8c15f71bb5e439aab10ee48131295ba9cf20834638c76840cbfc0cb54d2339c4  departure-1300-above-before.jpg
6fb6c013190f2f60a884599154bad772158b63f046944a550d4f5f4b99dedb12  departure-1300-above.jpg
1a0b8d86e2f26ec87238acb7a42deed63d0a6ab96e06faf835671cd2270667a1  departure-1300-chase-before.jpg
313643510618b3dcfcbeec2f0c6f6dc08927deae4e25f105d6fbe3129dc1b98c  departure-1300-chase.jpg
c6eea2a69558296a0b8578ad074b9d6430433a33f31954494a40f7379bb507c9  departure-1300-seat0-before.jpg
cc54c3a539f34fe1b2a5933f44fb2ed7c69e7c4fba12052c96c0e15c7b73b2bb  departure-1300-seat0.jpg
6f18866a38e726051e285f77c1da2be2cda07bfd004dfeb5e7f4a3fbef1f56dd  departure-1300-seat1-before.jpg
c6a1935c0b078ef119954c2b59df89db4cc5c4d1a851c6f8e4862bcb73cd55ab  departure-1300-seat1.jpg
71afb5068f7dc5a7ba183a0bd83fce678e6be5309a9a3a8d579cb4362f470b76  departure-1748-above-before.jpg
17c06341f3b743c06a6398d2e8b1bc6e700a87c8c7d07f73e5a890c4ade2fe31  departure-1748-above.jpg
a579e3f212d7b9f7af4f0361729a625f11119b042ec8c21167c24290264136e5  departure-1748-chase-before.jpg
3718c673510c99f803a03a4b29f82a995614da5cde5d33139da22846a1339bbd  departure-1748-chase.jpg
a0cac44720d6d703f49e6c4621285284ec5d3b02e9fe3e6221775d8a4543ecbc  departure-1748-seat0-before.jpg
1ec4d08262141dc2136ca257771052e72283005a1a0eb120254664a37853573c  departure-1748-seat0.jpg
d5374e8a823261ff038505f4b4c2550d8649af5abbff6ce47de939c5bcf601c5  departure-1748-seat1-before.jpg
71b677af7f9e8e2ec3152897d952552fd774074be37a4987d04a58cff65f2d5d  departure-1748-seat1.jpg
3a146bf06e5b8c006e02e2682b41448cfe0dde86b055c479ec535c7220fbba79  dominique-1300-above-before.jpg
9ffcfc59581cb5cbbad55f273f2d34f9b9d91bcfe20285beb955b6612053f026  dominique-1300-above.jpg
9155ad0e356648cf44bb35f158640ab070e581887a5d3d70d0fd9a0cd8c31bba  dominique-1300-chase-before.jpg
6aeeceb4c87bca906771a57240f6f7b9e4081699c740cf28abd52c7f2d2aa2de  dominique-1300-chase.jpg
701e4850d0f18f89ca1e227637e86e7c71a8f4282240c9514b149e0c83e4e43a  dominique-1300-seat0-before.jpg
c55d8b4582217f3859f6cf724e4a426f2b1b1a471016e9eff7db725d7e58207a  dominique-1300-seat0.jpg
8131271de3c721c316ac2deef2e923fae16da9e3b2630c8c2a9fdf290f6a230e  dominique-1300-seat1-before.jpg
edf7a9853388cf7381cb8d6015bd9823554941888d32ee399dd0146f3939725c  dominique-1300-seat1.jpg
2e05984249013acb2c50f05f0d31770b97eda4e2021d10e5152217aaef39b429  dominique-1748-above-before.jpg
307a9a60a4b5cd6a41643058b1e7affb04f34348101dc6e1c3725cdc0bd31907  dominique-1748-above.jpg
ff3984b51561f7ddaf70fe7c77f549b0b1efb38c02509763c92c599362e36ff5  dominique-1748-chase-before.jpg
266678340140a6623769bccd6c8283078b2a13d1b3404cdf5d527525b4b4f6b1  dominique-1748-chase.jpg
e34e319477936b9b2eadc03c1325efbaf6b9c066ac047befc480b8ef60718f9e  dominique-1748-seat0-before.jpg
a3adce021e74997139ad1f61e96aeaa2fe6d16b11edec34ace221846dca42bf1  dominique-1748-seat0.jpg
93bbf16c57356e966590d9cdcc207482a152360cfba0aacba5a52cbd83dd3551  dominique-1748-seat1-before.jpg
e9634a4b94db5b39ae6541dfb55c78742f71087c2aafa5fe774636bfb3b8ac03  dominique-1748-seat1.jpg
9fff961d9e240a1a011d000939dbb8e82a2b733606e8fbbb6cde33ed7e999fd1  guide-before.jpg
839197a7324e67db456ade480ced580a578517d147b77bea906c90aecf96507e  guide.jpg
27e58c46734c41c0d4dde5279c0f6d9942367acf1d1a9d39b89d22f000301484  loading.jpg
ce9a12b9f0d8d5a7589ade8042309213c8a6b643e3fe0f00ea3fb21104014cb7  ore-1300-above-before.jpg
d2837bdd131f49b1c2a9b1c6f39b37436eeaa8169b8e5aabc0b9c0aedc134cb5  ore-1300-above.jpg
2b447d2b472dee02b97bf9e0c1624874b0a6c6c3ed2d578f200b4b5822725a3a  ore-1300-chase-before.jpg
b079df83000931a80a32da88d89731df6b6cfe631b2ac3a2abacfef56e9bf87b  ore-1300-chase.jpg
f5fd56c8aa567ff2be4d01ac0c5a18c911407a4c977cd3d9c87268c36496ca29  ore-1300-seat0-before.jpg
68af3574267cd27f7a2769875fc5b9d28ea9908898c00f906e60f2107374040e  ore-1300-seat0.jpg
5cabe0000365f3f823adc0aec3bc81b918b95db6961116ba5ac5047c51b99093  ore-1300-seat1-before.jpg
744608b7ff26bce42a41a498689e62bce1fe33f3b8443122ccb7add59ba4dc11  ore-1300-seat1.jpg
5aa1d899f924deba5990f01532158e65077c55753a6687657ce55b17af4fcc69  ore-1748-above-before.jpg
ee9fccd8c9158fe059876d17c9b047da993b550a2777eff3f6a93066b61b79de  ore-1748-above.jpg
3535f45a1089d96d10229515959055957f3fcf5cc406cbace742e0f80ab6abc8  ore-1748-chase-before.jpg
f59708d13cd16ef0de280b5568ed49f9ba6fd0796d1171a20458aee56f3f0547  ore-1748-chase.jpg
7b04d9cf52742f15fb650946a123a7e1ab9b8d237dce949d24b4651d6c1529d5  ore-1748-seat0-before.jpg
50168c2dee55c30ef17585e151b1f740b2de42196adef1cc96b676b4b5d8b2df  ore-1748-seat0.jpg
4c4686554be1fab6761862284d6826d25716502c70f90973bb8384b50ee16e45  ore-1748-seat1-before.jpg
0b28bb8158493fdaccd70d1a4af807649209cd0dc7c812c0025a0c6840c3dd03  ore-1748-seat1.jpg
10ec4d74696bd76da4e0723de656570ca033df801bd001398e2ad816ba766a6f  pentecote-1300-above-before.jpg
cb9be3484279217b632708003e2b3df8dafec98e2cab1de1fc16a09b47fcc65e  pentecote-1300-above.jpg
bcbf6079b99fd06efceb115627ffa901e1d3f8505fb40bec5d56a9d9d6069b23  pentecote-1300-chase-before.jpg
c4a9e33afb90a67e8d40eda41c7cee1e270acde7a101dec0c9bc3ea7ee708ef9  pentecote-1300-chase.jpg
f4eccda10be6e4862393a25eb35707248687a156596bc39d5e27d93e9cce38fc  pentecote-1300-seat0-before.jpg
94b3dfecb6aba21e74560244986bfa560efcda0fa528416bc881511538a180ee  pentecote-1300-seat0.jpg
4c217beb861e09b60e860dd48260cce1a0b8d15535180b44a58730f1c4614962  pentecote-1300-seat1-before.jpg
51c87188a69a5bded3124ab65898209c4692cf654256646c2c0e3baa92f15236  pentecote-1300-seat1.jpg
65511029d8140c55c652b1c5ab7a965385637b5aca9fa1ad49cc0f41fcde245a  pentecote-1748-above-before.jpg
a0321d07163d7bb66e1422c718643ca462049404ced29a93b6b5d5d5eccbb736  pentecote-1748-above.jpg
92911b862c2d7be9bfb1dea1e680ac8ffda6e2f3502e60bb97f3b8bac546b508  pentecote-1748-chase-before.jpg
8d461a0c8a0305a183dd0159c324a3e2e15af589d1a3aa510ed28353ebe4fad0  pentecote-1748-chase.jpg
8dff97fd5021fe04eb3f463d7748f0a988ccf1b7f5dfeb33ad19a4a6e2f480a3  pentecote-1748-seat0-before.jpg
930167a4a95b9943e06ff26878297a55649c492e521494f39420bada4b09f84d  pentecote-1748-seat0.jpg
2cf45a03563538c788c607928dc319d1c93d3b7e8cf87dc04047f71847f0e770  pentecote-1748-seat1-before.jpg
30d293f3ae1bb8b02f4f2d49fe8767bc1ddbb44d4986ba4c1e4013300f6045e5  pentecote-1748-seat1.jpg
61ab8b59b87e5ee9841c857a7f3349011231e91d49909d6de3db2cd65b21ec33  riverin-1300-above-before.jpg
fead023ac28efd2d4582b48646c951c9beab80c0c86fb1bbe64c024eec3e2db9  riverin-1300-above.jpg
31fca0a66eb4e0c9679ae6c8914c27f2c5d542313022b5740bcc5b2e379a4382  riverin-1300-chase-before.jpg
a5b7c384fa386f61bcab8b40993a4b3437e67abd3d28c1063621d0a5ca339f74  riverin-1300-chase.jpg
7ed5cb2b0918f9fb241efd1a6de3b538da6731d7dd594fcc899b09e9356e2908  riverin-1300-seat0-before.jpg
6122a4cebb36ee70f41fc4d5b5accd97e22efd80060c3d422e74f5a1b610bb7c  riverin-1300-seat0.jpg
210374bf05807fa04e49097ce4126284280de8f94bd140e83d0a98214c1eb1df  riverin-1300-seat1-before.jpg
988ed8302bf74f194c081ec0c35ec83207c1f5586d61b9e762be9c624d30758d  riverin-1300-seat1.jpg
9daa940e2b58aac8e3c6c206e3c869a44489c3b1f3a095d4032edc495ceee74a  riverin-1748-above-before.jpg
a70590f83deb2756636a2398ff6500291ce970d1e6e28a7bd18a7c9f4b5141c7  riverin-1748-above.jpg
be2d4b31a3ed5d57dc87a1349550c63efc186e8d26ad038972bcc47dd5ec493b  riverin-1748-chase-before.jpg
872d7d1a2731705dd27da2896978d497c3cccc1c8af761bbcc918284b7bc4d0b  riverin-1748-chase.jpg
d5ca7cf1e02354145058e9cf741bd426ea3ca35990180d3f181e98977a3d9679  riverin-1748-seat0-before.jpg
baa1251222fd510f8667a0b4402d6637a673a3000cc184ec0ad63f1c16cc0c19  riverin-1748-seat0.jpg
0de1d2ba32ed7e428a00959e3724d3542028ed7a09a7493e5a11e8bd2d14b60c  riverin-1748-seat1-before.jpg
756131d4a7817532b1e9721ff0c82634a7a38d4e5ca31663d0f11b445479c5ab  riverin-1748-seat1.jpg
a7d8137f7cb8a015b731e510bcbd876253cec4a5176d3653ded1a56e4db5755a  rocher-1300-above.jpg
6e314a3d7f2a16aaa7e46bb49e5dca055027ffde81c8b13adc8abe2ce3d7e053  rocher-1300-chase.jpg
6d5865469c6671abd5fcc3c18d959c9de2e7e2e9dac0e422b366b7f2c6d445e4  rocher-1300-seat0.jpg
9f394731c0d0a61bc6a0d7dedbebe0b7ae9805b274635fc596bce5597d58970f  rocher-1300-seat1.jpg
d2e55c29b6f2832d2302251f7fa310bce0cba19be35eb800013cec925140a259  rocher-1748-above.jpg
e8839dd16611a3b60ed51a620cacb61b117f13eb07b1b4f189ac9b506cf2fb30  rocher-1748-chase.jpg
3f367f36dc97a27161a877e1215508a4281086ee2e1d68636909485802cc6418  rocher-1748-seat0.jpg
e8343f0a6c7ea6d430567addcf606eb54278fe7a9f5be29d023c9165d6f88309  rocher-1748-seat1.jpg
db4cd564f5b5ca01c6122084b2199884089e6995880dd25f07e8cc72aa4cc156  station-1300-above-before.jpg
278c3e491a3104d8d6bb09627e02ffaf8b879aca52199d1508313e09dd7303a6  station-1300-above.jpg
8e7173c3c54248dd0546881c41bcbced55faa106aab38001a16746cece4bdd3f  station-1300-chase-before.jpg
9088d3b0c78bee059d9834eff771b406273f66410616f894a7970af21a0c5ae1  station-1300-chase.jpg
fde73a8bd066c59589d651b92b24972015267040cd1e3d41101adf784257e5e7  station-1300-seat0-before.jpg
9fe00e66f68b196fefc7eaebae1837742c825d1362b880cc55febfa614f77871  station-1300-seat0.jpg
4a9ba7dc4a998d55cadde0006f89c847d36b5a4da465fd69ac0793fc9e201471  station-1300-seat1-before.jpg
970ef721a59d7222edcdc59d8b58172416de4d901511e217849f65842886bc71  station-1300-seat1.jpg
6bf4388afc2d202c1904500ec59d4eeeb07ecd20f16f7c15d3f97637607df700  station-1748-above-before.jpg
53b2e01066fa7ca989013313600c0c4fc520c82639503b04e9630a565086f55f  station-1748-above.jpg
5e6f80cca25845431c2dc48b8347dff2d53803fc6d6ffc0cbc8a75c0f2910cc5  station-1748-chase-before.jpg
34d5e9e6a6a0820bc43fcad0e5a74afab842b9eda405f13aacdf2670184c1746  station-1748-chase.jpg
9117fc5ad9e5d41c02e34254bfab2f65cb301e97fd2ed8a2f61868b554be79d3  station-1748-seat0-before.jpg
82a6dbbe245c94cf8882252a9df6b751f07b2e7439c1bc4238b420f7d73deff4  station-1748-seat0.jpg
e343d2fe9180cbfd9744aaf43b3f6da78dae14cfd0b751929252cf023aed3a04  station-1748-seat1-before.jpg
0b17889e8c122d7fe11413c1415cb29797a92c9f44106f2770e28720def90320  station-1748-seat1.jpg
4c1fc282e6b850ddd54715394e50448b46deaf506ca8e08894620f8d22b48577  trinite-1300-above-before.jpg
9b382cacdaa1cfafced1b7a15fa6b2e7f66c0b27a590b383fc9693687ae4e4ee  trinite-1300-above.jpg
7da19809d90b2a1fc786457327ee502637ae7f7f548c29a95d52494076a93b8e  trinite-1300-chase-before.jpg
d349e3f07672eb9db2f124f78e58cd93404e5872630995471004846423cd707a  trinite-1300-chase.jpg
887416371245793da2e4e0d77069d2682c73695e5daa29488d22cf5ac043d3f0  trinite-1300-seat0-before.jpg
64bd65ef21e097e84b488f59691205e917508fd207a8b8082786e011e149eabe  trinite-1300-seat0.jpg
2a17121f8685218fe8be8541ed30fc9a0c187f2ddde84514f9d16d461ee5c0ed  trinite-1300-seat1-before.jpg
bc2726d3ed2872bc054d0ed5e9809f5708ac0e127ec046dd879a785c0a2b0474  trinite-1300-seat1.jpg
6a41eea1c1a2f843f61997cdf38eb44a64a0ea2c9211afcc9331e682b5206831  trinite-1748-above-before.jpg
9793c2d3cb4317cb6593361fb3d48d06462e110188fb0545a4d7999d8c3f09d7  trinite-1748-above.jpg
2e413ee1cb276cb091c8cf209d0ada0809d0b23bb0d967a367fa4c1a7730b2c0  trinite-1748-chase-before.jpg
4963ffb20eb81c1025a9616b0ea14b95111775a400462abd45bffb2a8617c18a  trinite-1748-chase.jpg
f4b7339cf8d1ab0e12f36628d4775b53b4c5338244dc601d6c9183e3e958796c  trinite-1748-seat0-before.jpg
94192299aa2edbd5bf68c1bcd6042de72bafe44b4e878cfb84b98f337c310a4e  trinite-1748-seat0.jpg
40ed56dd7f122dcf4e9d354ad7b74e6bfcd255728aaf7a3713ff486ae3b33896  trinite-1748-seat1-before.jpg
414a2e8df8f8759bbc191e8b2c5c1686ea22d79c6f6b597889ce6ad3c6723610  trinite-1748-seat1.jpg
~~~
