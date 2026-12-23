# Jiangnan pilot — reference index

Reference material for phase 1 of [`../../LANDSCAPE_PLAN.md`](../../LANDSCAPE_PLAN.md) (stations 61–66:
Wuhu, Hangzhou East, Shanghai Hongqiao, Suzhou North, Changzhou North, Nanjing South). The
verification plan is [`VERIFY.md`](VERIFY.md); the "must read as" points, shot list and before
baseline are in [`../jiangnan.md`](../jiangnan.md).

This folder holds links, licence notes and small derived data only. No photo is copied into the repo.
Photos used for study stay outside git. A photo may become part of a texture only within its licence
(attribution; share-alike for CC BY-SA) and only after it is listed in [`REFERENCES.md`](../../../REFERENCES.md).
Google Street View and Google Maps imagery is never copied ([terms](https://www.google.com/help/terms_maps/)).

| File | What it holds | Licence of the data |
| --- | --- | --- |
| [`photos.json`](photos.json) | 88 picked Wikimedia Commons photos: theme, page link, author, licence | Links only |
| [`palette.json`](palette.json) | 12 colour samples measured from the photos, and a suggested ground palette | Derived measurements |
| [`osm-skylines.json`](osm-skylines.json) | Tall buildings at 5 hubs: OSM id, name, height, simplified footprint (metres, local frame) | © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) |
| [`osm-lakes.json`](osm-lakes.json) | Simplified outlines of Taihu, Yangcheng, Dianshan, West Lake and Xuanwu Lake | © OpenStreetMap contributors, ODbL 1.0 |
| [`osm-corridor.json`](osm-corridor.json) | Waterway density and land use in 4 km² boxes along each Jiangnan leg | © OpenStreetMap contributors, ODbL 1.0 |

The OSM files are produced works under ODbL: credit "© OpenStreetMap contributors" wherever a shape
from them is used (README credits and `REFERENCES.md`). They were fetched through the
[Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) on 2026-12-15.

## What a rider must see (from the references)

1. **Water everywhere at low level.** Canals between houses, ponds, flooded paddy cells and big
   lakes. From an HSR train the lakes are wide, flat and pale, with crab-farm net lines running out
   across the water (Yangcheng Lake photos below).
2. **White walls, dark roofs.** Lime-plastered walls (measured `#ebe3dc`) under grey-black tile
   roofs (`#66605b`), stepped horse-head gables, houses built to the water's edge on stone banks.
3. **Arch bridges.** Single stone arches over canals; long multi-arch causeways over lakes.
4. **Flat paddy grid.** Rectangular cells split by straight earth bunds; young rice is a saturated
   yellow-green (`#4c5b1a`), ripe rice olive-gold (`#726e27`), bunds tan (`#907343`).
5. **HSR on long concrete viaducts.** Box girders on round or T piers, pale grey (`#c1c9d5`), across
   fields, villages and lakes; pylons and factory roofs in the haze.
6. **Haze.** The sky near the horizon is almost white (`#e5e5ea`); far water (`#909091`) and far
   towers (`#808084`) fade to grey. Near hubs, tower clusters stand on the horizon.
7. **Trees.** Weeping willows on banks, camphor rows, bamboo clumps, dawn-redwood lines; no spruce.

## OSM findings used by the art

| Subject | Finding | Use |
| --- | --- | --- |
| Lujiazui (Shanghai) | 73 buildings ≥ 60 m; top: Shanghai Tower 632 m, Shanghai World Financial Center 492 m, Oriental Pearl Tower 468 m (tower part), Jin Mao Tower 420.5 m | Real landmark silhouettes for the Hongqiao skyline card (decision 5); the rest of the card is generic towers |
| Hangzhou Qianjiang New City | 161 buildings ≥ 60 m, top 280 m; a flat band of 200–260 m towers | Generic Hangzhou card seen across water |
| Nanjing Xinjiekou / Zifeng | 208 buildings ≥ 60 m; Zifeng Tower 450.9 m (unnamed in the data), Deji Plaza 337.5 m | One landmark spike in the Nanjing card |
| Suzhou Jinji Lake | 22 buildings ≥ 60 m; Gate of the Orient 301.8 m (three parts) | Optional landmark near Suzhou North |
| Hongqiao hub | Only 2 tagged buildings ≥ 25 m in the box: heights are poorly mapped there | Hub flank uses the generic slab tower, not OSM shapes |
| Lakes | Taihu 2,452 km², Dianshan 62 km², West Lake 6.6 km², Xuanwu 4 km². Yangcheng is split into parts in OSM; the file holds the largest named part (7.8 km²) | Lake placement and shoreline shape near the legs |
| Waterways along the legs | Median 1.6 km of canal/river/ditch per km², up to 5.0 km/km² between Shanghai and Suzhou; near 0 in the hills west of Hangzhou and east of Nanjing | Canal spacing of about 300–600 m on the delta legs; few canals near the hilly ends |
| Rural buildings | Mostly not mapped; where levels exist the median is 2 | Village kit is 2–3 storeys |

Coverage note: rural land use (paddies) is largely unmapped in OSM here, so the field pattern follows
the photos, not OSM.

## Photos (Wikimedia Commons)

All entries are in [`photos.json`](photos.json). Licences are as stated on each file page on
2026-12-15; check the page again before any reuse.

### Canal lined with white walls and dark tile roofs

| Photo | Author | Licence |
| --- | --- | --- |
| [20090930 Tongli 5669.jpg](https://commons.wikimedia.org/wiki/File:20090930_Tongli_5669.jpg) | Jakub Hałun | CC BY-SA 4.0 |
| [Tongli teahouse.JPG](https://commons.wikimedia.org/wiki/File:Tongli_teahouse.JPG) | Gisling | CC BY-SA 3.0 |
| [Tongli - panoramio (2).jpg](https://commons.wikimedia.org/wiki/File:Tongli_-_panoramio_%282%29.jpg) | Raki_Man | CC BY 3.0 |
| [20090920 Tongli Town 1035 5711.jpg](https://commons.wikimedia.org/wiki/File:20090920_Tongli_Town_1035_5711.jpg) | Jakub Hałun | CC BY-SA 4.0 |
| [Tongli Back Street (38977412000).jpg](https://commons.wikimedia.org/wiki/File:Tongli_Back_Street_%2838977412000%29.jpg) | David Stanley from Nanaimo, Canada | CC BY 2.0 |
| [Tongli Town 1.jpg](https://commons.wikimedia.org/wiki/File:Tongli_Town_1.jpg) | EditQ | CC BY-SA 4.0 |
| [Canal (5695792070).jpg](https://commons.wikimedia.org/wiki/File:Canal_%285695792070%29.jpg) | kevinmcgill from Den Bosch, Netherlands | CC BY-SA 2.0 |
| [2002年周庄水道 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:2002%E5%B9%B4%E5%91%A8%E5%BA%84%E6%B0%B4%E9%81%93_-_panoramio.jpg) | wanghongliu | CC BY-SA 3.0 |
| [2002年周庄 双桥附近 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:2002%E5%B9%B4%E5%91%A8%E5%BA%84_%E5%8F%8C%E6%A1%A5%E9%99%84%E8%BF%91_-_panoramio.jpg) | wanghongliu | CC BY-SA 3.0 |
| [2002年周庄 - panoramio (2).jpg](https://commons.wikimedia.org/wiki/File:2002%E5%B9%B4%E5%91%A8%E5%BA%84_-_panoramio_%282%29.jpg) | wanghongliu | CC BY-SA 3.0 |
| [Luzhi Canal Town1.JPG](https://commons.wikimedia.org/wiki/File:Luzhi_Canal_Town1.JPG) | Chinatravelsavvy | CC BY-SA 3.0 |
| [20090913 Wuzhen 5129.jpg](https://commons.wikimedia.org/wiki/File:20090913_Wuzhen_5129.jpg) | Jakub Hałun | CC BY-SA 4.0 |
| [2016-05-24 094 Wuzhen village anagoria.JPG](https://commons.wikimedia.org/wiki/File:2016-05-24_094_Wuzhen_village_anagoria.JPG) | Anagoria | CC BY 3.0 |
| [1 xitang zhejiang 2023.jpg](https://commons.wikimedia.org/wiki/File:1_xitang_zhejiang_2023.jpg) | Chensiyuan | CC BY-SA 4.0 |

### Roof field and canal grid from above (what a viaduct rider sees at distance)

| Photo | Author | Licence |
| --- | --- | --- |
| [Aerial perspective of Xitang's Canals.jpg](https://commons.wikimedia.org/wiki/File:Aerial_perspective_of_Xitang%27s_Canals.jpg) | Wanderingchina | CC BY 4.0 |
| [One of the waterways in Wuzhen Ancient Town.jpg](https://commons.wikimedia.org/wiki/File:One_of_the_waterways_in_Wuzhen_Ancient_Town.jpg) | Wanderingchina | CC BY 4.0 |
| [1 wuzhen aerial 2023.jpg](https://commons.wikimedia.org/wiki/File:1_wuzhen_aerial_2023.jpg) | Chensiyuan | CC BY-SA 4.0 |
| [Aerial panorama of Zhouzhuang's canals from above. December 2023.jpg](https://commons.wikimedia.org/wiki/File:Aerial_panorama_of_Zhouzhuang%27s_canals_from_above._December_2023.jpg) | Wanderingchina | CC BY 4.0 |
| [Aerial panorama of Zhouzhuang in Suzhou on a foggy winter's day. December 2023.jpg](https://commons.wikimedia.org/wiki/File:Aerial_panorama_of_Zhouzhuang_in_Suzhou_on_a_foggy_winter%27s_day._December_2023.jpg) | Wanderingchina | CC BY 4.0 |

### Horse-head gable, lime plaster, tile eaves

| Photo | Author | Licence |
| --- | --- | --- |
| [Pool in Wuzhen.JPG](https://commons.wikimedia.org/wiki/File:Pool_in_Wuzhen.JPG) | 韩笃一 | Public domain |
| [A picture from China every day 064.jpg](https://commons.wikimedia.org/wiki/File:A_picture_from_China_every_day_064.jpg) | Carsten Ullrich from Shanghai, China | CC BY-SA 2.0 |
| [Tongli Town 1.jpg](https://commons.wikimedia.org/wiki/File:Tongli_Town_1.jpg) | EditQ | CC BY-SA 4.0 |

### Stone arch and multi-arch bridges over canals and lakes

| Photo | Author | Licence |
| --- | --- | --- |
| [Brücke in Wuzhen - panoramio (1).jpg](https://commons.wikimedia.org/wiki/File:Br%C3%BCcke_in_Wuzhen_-_panoramio_%281%29.jpg) | Immanuel Giel | CC BY 3.0 |
| [吴中区甪直镇和丰桥（白天）.jpg](https://commons.wikimedia.org/wiki/File:%E5%90%B4%E4%B8%AD%E5%8C%BA%E7%94%AA%E7%9B%B4%E9%95%87%E5%92%8C%E4%B8%B0%E6%A1%A5%EF%BC%88%E7%99%BD%E5%A4%A9%EF%BC%89.jpg) | 云在动 | CC BY-SA 4.0 |
| [Luzhi Canal Town 5.jpg](https://commons.wikimedia.org/wiki/File:Luzhi_Canal_Town_5.jpg) | Chinatravelsavvy | CC BY-SA 3.0 |
| [Jili Bridge (38967509850).jpg](https://commons.wikimedia.org/wiki/File:Jili_Bridge_%2838967509850%29.jpg) | David Stanley from Nanaimo, Canada | CC BY 2.0 |
| [Taihu (Lake Tai), Wuxi, China.jpg](https://commons.wikimedia.org/wiki/File:Taihu_%28Lake_Tai%29,_Wuxi,_China.jpg) | Adam C. Powell, Ph.D. | CC BY-SA 3.0 |
| [Massacres of Christians by heathen Chinese, and horrors of the Boxers; containing a complete history of the Boxers; the Tai-Ping insurrection and massacres of the foreign ministers; manners, customs (14776945795).jpg](https://commons.wikimedia.org/wiki/File:Massacres_of_Christians_by_heathen_Chinese,_and_horrors_of_the_Boxers;_containing_a_complete_history_of_the_Boxers;_the_Tai-Ping_insurrection_and_massacres_of_the_foreign_ministers;_manners,_customs_%2814776945795%29.jpg) | Cleveland, Harold Irwin | No restrictions |
| [Quanfu Bridge, Zhou Zhuang.JPG](https://commons.wikimedia.org/wiki/File:Quanfu_Bridge,_Zhou_Zhuang.JPG) | Paul Louis | CC BY-SA 3.0 |
| [Dianshan Lake Rainbow Bridge.jpg](https://commons.wikimedia.org/wiki/File:Dianshan_Lake_Rainbow_Bridge.jpg) | 钉钉 | CC BY-SA 4.0 |

### Lakes seen from an HSR train or viaduct (Yangcheng Lake on the Beijing-Shanghai line)

| Photo | Author | Licence |
| --- | --- | --- |
| [Yangcheng Lake 20140831 085624.jpg](https://commons.wikimedia.org/wiki/File:Yangcheng_Lake_20140831_085624.jpg) | Qa003qa003 | CC BY-SA 4.0 |
| [Beijing-Shanghai High-Speed Railway and Yangcheng Lake.JPG](https://commons.wikimedia.org/wiki/File:Beijing-Shanghai_High-Speed_Railway_and_Yangcheng_Lake.JPG) | MNXANL | CC BY-SA 4.0 |
| [Suzhou Kunshan IMG 8880 Yangcheng Lake - qianjin west road.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Kunshan_IMG_8880_Yangcheng_Lake_-_qianjin_west_road.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Suzhou Wuzhong IMG 8885 Yangcheng Lake - qianjin west road.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Wuzhong_IMG_8885_Yangcheng_Lake_-_qianjin_west_road.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Suzhou Wuzhong - middle yangcheng lake IMG 8930.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Wuzhong_-_middle_yangcheng_lake_IMG_8930.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Suzhou Wuzhong - west yangcheng lake IMG 8942.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Wuzhong_-_west_yangcheng_lake_IMG_8942.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Suzhou Wuzhong - west yangcheng lake IMG 8943.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Wuzhong_-_west_yangcheng_lake_IMG_8943.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [201801 CR400BF-5016 over Yangchenghu.jpg](https://commons.wikimedia.org/wiki/File:201801_CR400BF-5016_over_Yangchenghu.jpg) | MNXANL | CC BY-SA 4.0 |

### Far water and haze: Taihu, Dianshan, West Lake

| Photo | Author | Licence |
| --- | --- | --- |
| [Taihu.JPG](https://commons.wikimedia.org/wiki/File:Taihu.JPG) | see file page | Public domain |
| [Suzhou, China (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Suzhou,_China_%28Unsplash%29.jpg) | Loren Gu lorengu | CC0 |
| [Lake Tai Beauty.jpg](https://commons.wikimedia.org/wiki/File:Lake_Tai_Beauty.jpg) | Tyyyyyyyyy | CC BY-SA 4.0 |
| [2023-07-13 Lake Tai Qidu 太湖·七都.jpg](https://commons.wikimedia.org/wiki/File:2023-07-13_Lake_Tai_Qidu_%E5%A4%AA%E6%B9%96%C2%B7%E4%B8%83%E9%83%BD.jpg) | 源義信 | CC BY-SA 4.0 |
| [淀山湖彩虹桥.jpg](https://commons.wikimedia.org/wiki/File:%E6%B7%80%E5%B1%B1%E6%B9%96%E5%BD%A9%E8%99%B9%E6%A1%A5.jpg) | 钉钉 | CC BY-SA 4.0 |
| [2014.11.21.083756 View Xihu Hangzhou.jpg](https://commons.wikimedia.org/wiki/File:2014.11.21.083756_View_Xihu_Hangzhou.jpg) | Hermann Luyken | CC0 |
| [Hangzhou West Lake 杭州西湖边 (8638474278).jpg](https://commons.wikimedia.org/wiki/File:Hangzhou_West_Lake_%E6%9D%AD%E5%B7%9E%E8%A5%BF%E6%B9%96%E8%BE%B9_%288638474278%29.jpg) | Caitriana Nicholson from 北京 ~ Beijing, 中国 ~ China | CC BY-SA 2.0 |
| [Hangzhou by TheTokl - 52.jpg](https://commons.wikimedia.org/wiki/File:Hangzhou_by_TheTokl_-_52.jpg) | TheTokl | CC BY-SA 3.0 |

### Low sun and glitter on open water (material shot bridge-low-sun)

| Photo | Author | Licence |
| --- | --- | --- |
| [Taihu Lake Suzhou.jpg](https://commons.wikimedia.org/wiki/File:Taihu_Lake_Suzhou.jpg) | The original uploader was Dallashan at <a href="https://en.wikipedia.org/wiki/zh | CC BY-SA 3.0 |
| [Wuxi, 1987 (23827679062).jpg](https://commons.wikimedia.org/wiki/File:Wuxi,_1987_%2823827679062%29.jpg) | Nathan Hughes Hamilton from Sacramento, California, USA | CC BY 2.0 |
| [Dianshan Lake.jpg](https://commons.wikimedia.org/wiki/File:Dianshan_Lake.jpg) | Drew Bates | CC BY 2.0 |
| [20090524 Hangzhou West Lake 7539.jpg](https://commons.wikimedia.org/wiki/File:20090524_Hangzhou_West_Lake_7539.jpg) | Jakub Hałun | CC BY-SA 4.0 |

### Flat paddy grid with earth bunds; flooded, young and ripe

| Photo | Author | Licence |
| --- | --- | --- |
| [Zhejiang Jiaxing Nanhu - Yuxin - Xigubang IMG 8631.jpg](https://commons.wikimedia.org/wiki/File:Zhejiang_Jiaxing_Nanhu_-_Yuxin_-_Xigubang_IMG_8631.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Zhejiang Jiaxing Nanhu - Yuxin - Xigubang IMG 8635.jpg](https://commons.wikimedia.org/wiki/File:Zhejiang_Jiaxing_Nanhu_-_Yuxin_-_Xigubang_IMG_8635.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Zhejiang Jiaxing Nanhu - Yuxin - Xigubang IMG 8637.jpg](https://commons.wikimedia.org/wiki/File:Zhejiang_Jiaxing_Nanhu_-_Yuxin_-_Xigubang_IMG_8637.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Zhejiang Jiaxing Nanhu - Yuxin - Xigubang IMG 8638.jpg](https://commons.wikimedia.org/wiki/File:Zhejiang_Jiaxing_Nanhu_-_Yuxin_-_Xigubang_IMG_8638.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Zhejiang Jiaxing Xiuzhou - Wangdian - Kulouxia IMG 8653.jpg](https://commons.wikimedia.org/wiki/File:Zhejiang_Jiaxing_Xiuzhou_-_Wangdian_-_Kulouxia_IMG_8653.jpg) | Bjoertvedt | CC BY-SA 4.0 |
| [Ripe Paddy fields in Pinghu, Zhejiang, China 20201006.jpg](https://commons.wikimedia.org/wiki/File:Ripe_Paddy_fields_in_Pinghu,_Zhejiang,_China_20201006.jpg) | 4084470 0.smil | CC BY 4.0 |
| [CRH train running at 300 kmph on Jinghu HSR in Anhui 01.ogv](https://commons.wikimedia.org/wiki/File:CRH_train_running_at_300_kmph_on_Jinghu_HSR_in_Anhui_01.ogv) | Siyuwj | CC BY-SA 3.0 |

### Concrete box-girder HSR viaducts across the delta

| Photo | Author | Licence |
| --- | --- | --- |
| [Huhang High-speed railway in construction.jpg](https://commons.wikimedia.org/wiki/File:Huhang_High-speed_railway_in_construction.jpg) | Alancrh | CC BY-SA 3.0 |
| [High speed rail, hangzhou.jpg](https://commons.wikimedia.org/wiki/File:High_speed_rail,_hangzhou.jpg) | Lian Chang | CC BY 2.0 |
| [Viaduct of Shanghai-Hangzhou PDL on the east of Yuhang Railway Station.JPG](https://commons.wikimedia.org/wiki/File:Viaduct_of_Shanghai-Hangzhou_PDL_on_the_east_of_Yuhang_Railway_Station.JPG) | Siyuwj | CC BY-SA 4.0 |
| [20170129CRH1AA行驶在沪杭客运专线上.jpg](https://commons.wikimedia.org/wiki/File:20170129CRH1AA%E8%A1%8C%E9%A9%B6%E5%9C%A8%E6%B2%AA%E6%9D%AD%E5%AE%A2%E8%BF%90%E4%B8%93%E7%BA%BF%E4%B8%8A.jpg) | MasaneMiyaPA | CC BY-SA 4.0 |
| [CRH2B near Houshan,Wuxi.JPG](https://commons.wikimedia.org/wiki/File:CRH2B_near_Houshan,Wuxi.JPG) | MNXANL | CC BY-SA 4.0 |
| [CRH380BL near Houshan,Wuxi.JPG](https://commons.wikimedia.org/wiki/File:CRH380BL_near_Houshan,Wuxi.JPG) | MNXANL | CC BY-SA 4.0 |
| [Beijing-Shanghai High-Speed Railway and Yangcheng Lake.JPG](https://commons.wikimedia.org/wiki/File:Beijing-Shanghai_High-Speed_Railway_and_Yangcheng_Lake.JPG) | MNXANL | CC BY-SA 4.0 |
| [201606 Longhai-Xuzhoudong Connector.jpg](https://commons.wikimedia.org/wiki/File:201606_Longhai-Xuzhoudong_Connector.jpg) | MNXANL | CC BY-SA 4.0 |
| [201603 Danyang-Kunshan grand bridge (wuxi).JPG](https://commons.wikimedia.org/wiki/File:201603_Danyang-Kunshan_grand_bridge_%28wuxi%29.JPG) | MNXANL | CC BY-SA 4.0 |
| [201603 Danyang-Kunshan grand bridge (wuxi) (cropped).JPG](https://commons.wikimedia.org/wiki/File:201603_Danyang-Kunshan_grand_bridge_%28wuxi%29_%28cropped%29.JPG) | MNXANL | CC BY-SA 4.0 |

### Hub skylines: Lujiazui (Shanghai) and Hangzhou across water, in haze and clear air

| Photo | Author | Licence |
| --- | --- | --- |
| [2010 CHINE (4591113799).jpg](https://commons.wikimedia.org/wiki/File:2010_CHINE_%284591113799%29.jpg) | thierrytutin | CC BY 2.0 |
| [2010 CHINE (4591114833).jpg](https://commons.wikimedia.org/wiki/File:2010_CHINE_%284591114833%29.jpg) | thierrytutin | CC BY 2.0 |
| [20191112 Lujiazui skyline-1.jpg](https://commons.wikimedia.org/wiki/File:20191112_Lujiazui_skyline-1.jpg) | Balon Greyjoy | CC0 |
| [20191112 Lujiazui skyline-13.jpg](https://commons.wikimedia.org/wiki/File:20191112_Lujiazui_skyline-13.jpg) | Balon Greyjoy | CC0 |
| [20034-Shanghai.jpg](https://commons.wikimedia.org/wiki/File:20034-Shanghai.jpg) | xiquinhosilva | CC BY 2.0 |
| [20260424 West Lake and Hangzhou Skyline.jpg](https://commons.wikimedia.org/wiki/File:20260424_West_Lake_and_Hangzhou_Skyline.jpg) | Windmemories | CC BY-SA 4.0 |
| [Hangzhou Skyline against the West Lake.png](https://commons.wikimedia.org/wiki/File:Hangzhou_Skyline_against_the_West_Lake.png) | Y Chen | CC BY-SA 4.0 |
| [Hangzhou from across West Lake.jpg](https://commons.wikimedia.org/wiki/File:Hangzhou_from_across_West_Lake.jpg) | User:Nat Krause | Public domain |

### Shanghai Hongqiao station, yard and a wet platform canopy (material shot platform-wet)

| Photo | Author | Licence |
| --- | --- | --- |
| [Shanghai Hongqiao Railway Station west side.JPG](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_west_side.JPG) | bergmann | CC BY-SA 3.0 |
| [Shanghai Hongqiao Railway Station 20150512 125117.jpg](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_20150512_125117.jpg) | Qa003qa003 | CC BY-SA 4.0 |
| [201805 Shanghai Hongqiao West Bus Stop.jpg](https://commons.wikimedia.org/wiki/File:201805_Shanghai_Hongqiao_West_Bus_Stop.jpg) | MNXANL | CC BY-SA 4.0 |

### Trackside trees: weeping willow, camphor, moso bamboo, dawn redwood rows

| Photo | Author | Licence |
| --- | --- | --- |
| [Hangzhou by TheTokl - 52.jpg](https://commons.wikimedia.org/wiki/File:Hangzhou_by_TheTokl_-_52.jpg) | TheTokl | CC BY-SA 3.0 |
| [China Hangzhou Bamboo Lined Path at Yunqi.JPG](https://commons.wikimedia.org/wiki/File:China_Hangzhou_Bamboo_Lined_Path_at_Yunqi.JPG) | zh:User:Mywood | Public domain |
| [Camphor Grove Sha Tau Kok.jpg](https://commons.wikimedia.org/wiki/File:Camphor_Grove_Sha_Tau_Kok.jpg) | see file page | CC BY-SA 3.0 |
| [Changxing Island b 01-09-2018.jpg](https://commons.wikimedia.org/wiki/File:Changxing_Island_b_01-09-2018.jpg) | Milkomède | CC BY-SA 4.0 |
| [Phyllostachys edulis (Phyllostachys heterocycla) - Chengdu Botanical Garden - Chengdu, China - DSC03450.JPG](https://commons.wikimedia.org/wiki/File:Phyllostachys_edulis_%28Phyllostachys_heterocycla%29_-_Chengdu_Botanical_Garden_-_Chengdu,_China_-_DSC03450.JPG) | Daderot | CC0 |
| [Phyllostachys edulis - Hakusan-jinja - Chusonji, Hiraizumi, Iwate - DSC04949.jpg](https://commons.wikimedia.org/wiki/File:Phyllostachys_edulis_-_Hakusan-jinja_-_Chusonji,_Hiraizumi,_Iwate_-_DSC04949.jpg) | Daderot | CC0 |
| [Phyllostachys edulis 06.jpg](https://commons.wikimedia.org/wiki/File:Phyllostachys_edulis_06.jpg) | Σ64 | CC BY 4.0 |
| [Metasequoia glyptostroboides - Kunming Botanical Garden - DSC03287.JPG](https://commons.wikimedia.org/wiki/File:Metasequoia_glyptostroboides_-_Kunming_Botanical_Garden_-_DSC03287.JPG) | Daderot | Public domain |
| [某货列跟楼接近.jpg](https://commons.wikimedia.org/wiki/File:%E6%9F%90%E8%B4%A7%E5%88%97%E8%B7%9F%E6%A5%BC%E6%8E%A5%E8%BF%91.jpg) | DF7c5308 | CC BY-SA 4.0 |
| [上海郊野水杉林.jpg](https://commons.wikimedia.org/wiki/File:%E4%B8%8A%E6%B5%B7%E9%83%8A%E9%87%8E%E6%B0%B4%E6%9D%89%E6%9E%97.jpg) | 花哩 | CC BY-SA 4.0 |
