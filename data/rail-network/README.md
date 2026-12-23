# 全球铁路与站场数据 · v0.1

数据基线为 Chill Window `785177db29f53a527cdb56bbd71e6de5878e7a68`。主线站序、停车里程和现有站区坐标保持原样。数据单独发布，一份站区记录同时供线路和站场工作读取。具体覆盖数、来源时间和文件校验见 [manifest.json](manifest.json)。沿途预览站另列，避免混入 190 站和全局存档编号。

## 取数据

```sh
GIT_LFS_SKIP_SMUDGE=1 git clone --single-branch -b data/global-rail-network https://github.com/orriduck/chill-window.git
cd chill-window
git lfs pull --include='data/rail-network/**'
python3 tools/rail-network/check.py
```

| 文件 | 可以用来做什么 |
| --- | --- |
| `map.geojson.gz` | 190 处地图点、站序、游戏锚点和站区数据入口。使用 WGS84 `[经度, 纬度]`。 |
| `routes.geojson.gz` | 全部区间的地图线或显式换乘。按 `kind` 着色，跨日期线的线已拆开。 |
| `route-graph.json.gz` | 有向 OSM way 片段，精确节点 ID、原始坐标与标签，站内过轨或换端提示。负 way ID 表示逆向。 |
| `stations/<id>.json.gz` | 站场与周边地图，含站台、站房、道路、水面和绿地。可用时附 10.5 km 检索范围的原始铁路节点、接点和结构标签。 |
| `aerial/station-count-audit.json.gz` | 航片补核。逐站列可见站台、贴台股道、局部横断面和影像日期。 |
| `boston-portland.json.gz` | 波士顿南站 4 道、Worcester 停稳换端、PTC 实站的已复用原型。包含支线连接点、方向、原线路输入和限制。 |
| `boston-portland-stations.json.gz` | 原型沿途站区与铁路位置索引，区分贴台、旁经和终点。 |
| `narn/north-america.geojson.gz`、`narn/arcs.json.gz` | 美国交通部独立的北美铁路走廊图层及有向 FRA arc 原始几何。接点偏差单列。 |
| `swiss/zurich-wiedikon-sargans-profile.json.gz` | 苏黎世 9 道止挡经 Wiedikon 2 道到 Sargans 的线路候选与官方轴配准。首 3 km 每 2 m，其后每 25 m。逐点有高程基准、偏差、匹配状态及 OSM way。 |
| `swiss/zurich-hb-axis.json.gz` | 独立的瑞士官方三维轨轴。水平 LV95（EPSG:2056），垂直 LN02（EPSG:5728）。 |

## 读线路

- `mapped-rail-candidate` 为地图轨道候选。每一段都能按原始 way 和 OSM 节点复核，进出区间用同一站接点。检索会排除瞬移、仅坐标交叉、明显折回、已标轨距冲突和部分不相容方向。站台是否可停靠、道岔是否联锁允许、车钩和纵断仍需单独核对。部分接点选在距站区原点 400 m 内的可连通节点，偏差写在 `stationInterface`。用其画地图时保留 `gameAnchor` 和原站房坐标。
- `prototype-mixed` 为 Boston → Portland。本地引擎拟合段从 4 道停点到 2933594208，之后使用已核的有向实轨候选。Worcester CP45 西侧换端，沿共轨回到 1014142285 后北上。到 PTC 2702922008 停车。最初的游戏控制断面独立保留。
- `fictional-game-link` 为游戏设定的虚构跨海或荒野连接；地图形状是走廊草案。真实英法海底隧道若缺完整轨线，归入待核，不归入虚构。
- `unverified-design-link` 为待核区间。连线只让地图显示计划站序。部分北美区间另有 `officialCorridorPath`，可以先用官方轴查路网走向。独立层的 FRA 接点、到站偏差和片段间细小缝隙都保留，尚待与逐股 OSM 和站台配接。
- `explicit-transfer` 为 Providence 停车后另选 Boston South。保留唯一尽头出站。地图不画已退役的穿站直通线。

## 读站场

站场原始几何使用 [#492](https://github.com/orriduck/chill-window/issues/492) 的 `[along, left]` 米制坐标。原点 `frame.origin` 按 `[纬度, 经度]` 存储，`travelBearingDeg` 为从真北顺时针的方向。双层数据的坐标架分别放在 `station.stationFrame` 和 `mapFrame`。以纬度原点的等距投影求局部东、北米数，再投影到运行方向和乘客左侧。准确的变换见 [osm.py](../../tools/rail-network/osm.py)。站房模型的停车点和全球里程字段独立存储。

- `osmWays` 保留带版本的 way、端点、原始节点坐标、用法、轨距、电化、限速及结构标签。范围筛选以至少一个原始节点落入为准，保留所选 way 的完整几何。标签缺失记 `null` 或空字典。保留隧道和高架，标签空缺时不自动认定为地面。
- `junctions` 包含分支候选、标签节点和止挡。每个 arm 为 `[way ID, 邻接 node ID]`。几何走法为 `[来 way, 来 node, 去 way, 去 node, 转角（度）]`，只表示连通形状。主走线、岔型和许可分别保留，缺证留空。线路严格通过共享节点连接。
- `counts.platforms` 是实物站台，`tracks` 是轨道，`faces` 是可服务站台面。三项需独立核对。来源为项目站卡、历史官方资料或空值。周边 OSM 要素数只代表地图收录量。站芯模板供渲染参考。苏黎世站卡的 8 台 16 线只覆盖地面大厅。
- 苏黎世和虹桥保存站芯附近候选运行线的 2 m 水平重采样，原始 OSM 折线未再简化。限值只是取样间距。缺少实测轨顶、坡度和横坡时保留空值。瑞士官方三维轴先独立存档，轨轴高度与逐股钢轨顶高须核对应关系后再赋值。道路高度、地表模型和城市建筑高度各自有用途。

### 航片补核

`manifest.json` 中的 `aerialCounts` 带到逐站复核记录。以车站建筑、步道和站台边缘定位客运区，再在无遮挡的一段数钢轨中心线。把实体站台、紧贴上客边的轨道、横断面内可见的其他轨道各自记录。横断面位置用现有的 `along` 米数，左右范围另列。原站场总线数继续用 `counts.tracks`，满场细节需要完整可见范围或站场图。树影、列车和顶棚挡住的观测记录为 `unresolved`。

影像来自 [Esri World Imagery](https://www.arcgis.com/home/item.html?id=2a060171c43e44888911e0d89145fd0c)。逐站记录影像服务的来源、参考点日期、分辨率、照片覆盖和可复查请求。轨道已配准时附 OSM ID。Rochester 和 Albany-Rensselaer 另附运营方或州交通厅的轨道说明。交付物为计数、文字与来源记录。

## 来源与复跑

地图与 OSM 铁路数据为 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。现有站区快照来自该基线的 `docs/landscape/stations/osm`。跨区轨网来自 [Geofabrik](https://download.geofabrik.de/) PBF，逐区域快照时间和过滤结果 SHA-256 在清单。Boston → Portland 有向快照沿用原型的 OSM 数据和固定输入摘要；沿途 32 站结合 2026-12-22 MBTA GTFS 与 OSM Downeaster 4743492 v87，保留来源代码和范围。官方瑞士轴为 © [swisstopo](https://www.swisstopo.admin.ch/en/landscape-model-swisstlm3d)，遵循其[开放地理数据使用条款](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices)，以独立数据层交付。北美走廊层使用 [US DOT FRA/BTS NARN](https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_North_American_Rail_Network_Lines/FeatureServer/0) 2026-10-19 数据；分开的 arc 记录保留来源字段和开放使用条款。

对已下载的区域快照，通过 `osmium tags-filter` 保留 `w/railway=rail,narrow_gauge,platform`、`n/railway=station,halt,switch,buffer_stop,railway_crossing` 和 `n/public_transport=stop_position`，保留引用节点。使用 `osmium cat -f opl` 与 `gzip -n` 生成 `<region>.opl.gz`，从源 PBF 头读取同名 `.timestamp`。用项目依赖执行 `node_modules/.bin/vite-node tools/rail-network/catalog.ts`，输出到同目录 `catalog.json`。瑞士层可用 `uv run --no-project --with pyshp==3.0.3 --with pyproj==3.7.2 tools/rail-network/swiss.py <cache>` 重提取。用 `python3 tools/rail-network/build.py --help` 查看冻结输入路径。完成线路数据后，以同一 `uv run` 环境运行 `tools/rail-network/zurich_profile.py <cache>/swissTLM3D_TLM_EISENBAHN.shp`，加入配准结果及摘要。波士顿 LFS 包包含原路段和沿线站表，可独立解码复验。快照更新后应重验车站接口及每个接缝。

复核顺序从 Boston 原型提炼。先锁定真实站点、车窗里程和有向节点链。接着核换端空间、轨道分层、车体净空和存档。最后用同座位实拍和同天气游戏短窗核遮挡、高差及帧时。平面地图、行为、画面与性能各自有证据门槛。
