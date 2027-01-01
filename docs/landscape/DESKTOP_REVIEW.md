# 共用照片的桌面车窗审图

这是 `area-design` 第 4–5 轮的离线台账，不另起验收体系。先大站，再所有开放站、20×5 km 区间和特殊线路。
采图者只采一次，Finder、Ref、Verifier 分批读同一套原图。全程不改游戏、资产或菜单，不启动 worker、定时任务或 GPU。
静态审图完成不等于站点验收通过；保留 [CHECKS](areas/CHECKS.md#before-you-trust-a-picture)、[VERIFY](stations/VERIFY.md) 和 [landscape-acceptance](../../.agents/skills/landscape-acceptance/SKILL.md) 的原有门槛。

## 文件与状态

工具：`node tools/art-audit/cli.mjs --help`。只用 Node 26 内置模块；离线导入、分派、编辑 JSON 标注和汇总不需要 `npm ci`、浏览器或网络。
代码与测试分别在 `tools/art-audit/`、`src/__tests__/tools/artAudit.test.ts`。

| 文件 | 含义 / 写入者 |
| --- | --- |
| `inventory.json`、`sample-plan.json` | 采图计划。全长 Git SHA、开放站、邻接线、窗口、支线、站锚和路径里程；采图者提供，只读 |
| `records.jsonl`、原图 | 真实提交帧、资源状态、HUD、相机、图片 SHA256；采图者提供，只读 |
| `plan.json` | 所有计划点的稳定身份、别名及大站/站点/区间/特殊线路包；协调者生成一次 |
| `captures.json` | 可用图片、拒收原因、异常、原记录、失效清单；与 `plan.json` 的内容哈希绑定 |
| `tasks/<人>-<包>-<角色>.json` | 分派说明；协调者分配；不启动进程或发消息 |
| `reviews/<人>-<包>-<角色>.json` | 每人独占一个文件，按原图哈希记录目检和发现；各人编辑自己的文件 |
| `corrections.json` | 独立补正说明，保留记录值、图中读值与证据哈希；不改原图/原记录 |
| `report.md`、`report.json` | 覆盖、定位、异常、同因发现及缺口；本地生成，不提交 |

“采到”必须过版本/资源/帧/图片校验；“已审”还须 `visuallyInspected: true`、日期、摘要；“待复核”包括未齐角色、疑似问题和补拍；“已判定”须三个不同人的 Finder、Ref、Verifier，且 Verifier 写 `decided`。
这些是覆盖状态，不是 `PASS`。P0/P1 不能因已判定而消失。JSON 是审阅者的具名声明；工具不能证明人真的看了图。

## 复用与分派

以下 `INPUT` 和 `WORK` 是使用者选择的目录，不把本机路径写进仓库。原图和记录可直接放在一份只读共享目录，各人只交回自己的 review JSON。

```sh
# 复用已有采图计划（优先；--priority-plan 可选，兼容带 priorityStation 的样本数组）
node tools/art-audit/cli.mjs plan --inventory "$INPUT/inventory.json" --samples "$INPUT/sample-plan.json" --priority-plan "$INPUT/priority-large-stations.json" --out "$WORK/plan.json"
# 同一冻结版本可重复 --records 合并多个采集批次，图片根目录相同
node tools/art-audit/cli.mjs import --plan "$WORK/plan.json" --records "$INPUT/network/records.jsonl" --images "$INPUT/network" --out "$WORK/captures.json"
# 看 plan.json 的 packages，先 priority 0；不需要所有人重新采图
node tools/art-audit/cli.mjs assign --plan "$WORK/plan.json" --package station:zurich-hb --role finder --reviewer alice --out "$WORK/tasks/alice-zurich-finder.json"
node tools/art-audit/cli.mjs template --plan "$WORK/plan.json" --captures "$WORK/captures.json" --task "$WORK/tasks/alice-zurich-finder.json" --out "$WORK/reviews/alice-zurich-finder.json"
# 在本地编辑器填写自己的 review，打开 entries[].file 指向的原图；同理分给 bob/ref 和 carol/verifier
node tools/art-audit/cli.mjs report --plan "$WORK/plan.json" --captures "$WORK/captures.json" --images "$INPUT/network" --reviews "$WORK/reviews" --out "$WORK/report.md" --json "$WORK/report.json" --check
```

所有 CLI 输出都以独占新建方式写入，存在就失败；重跑换新输出名。`reviews/` 只放 review JSON，勿放 task、plan 或 report。
`report` 返回 0 表示成功生成；加 `--check` 后，缺口/未判定返回 2，错误输入返回 1。报告很长时查 JSON 的 `packages` / `gaps`；不能把“生成成功”解释为“覆盖完整”。

没有历史计划时，可执行 `node tools/art-audit/cli.mjs plan --out "$WORK/plan.json"`。
它直接复用 [planSegments.mjs](../../tools/station-refs/planSegments.mjs) 的开放线、20 km、±2.5 km、邻区重叠和尾段规则，生成每 5 km、端点及站前后密集点的双向采样草案。
草案明确报告缺失测量线与支线，不声称覆盖 Boston/Portland 折返。补齐结构物、地标、转向节点与特殊线路的真实 inventory/sample-plan 后再冻结计划。
默认优先枢纽表为 Penn、Chicago、Boston、Zürich、Denver、Innsbruck、Salzburg；inventory 的 `tier: hub` 和 `priorityStation` 可扩充，优先级是排班选择，不是客流统计。
支线按 `inventory.sections` 的显式行车站序连接命名端点，不读取地理数组下标或 branch.next；同 anchor 子段的 Σ(maxD−minD) 包含换端里程。用 anchorDistanceM 和总长减锚距取两端 5 km（边界舍入六位小数），绝不把 branch.d 或全局 s 当站距。支线原窗口的 branch.d 转为 maxD−d 的 pathOffsetM，保留原界限；新输入可声明 coordinate: pathOffsetM。断开的站序报告端点缺口，换端节点留在专项区间，不混进站点半径。

闭站不创建站点包。每个开放站有包，即使没有照片也显示缺口；所有输入窗口/支线也有包。区间用 `segment:<window id>`，特殊线用 `special:<branch id>`（若已有特殊窗口则沿用 `segment:<window id>`）。

## 导入已有独立审阅

已有 `reviewed.csv` + `findings.jsonl` 不必重填或重新采图：

```sh
node tools/art-audit/cli.mjs adopt --plan "$WORK/plan.json" --captures "$WORK/captures.json" --reviewed "$REVIEW/reviewed.csv" --findings "$REVIEW/findings.jsonl" --role finder --reviewer tour-west --out "$WORK/reviews/tour-west.json"
# 第二组传 --role ref --reviewer structure-east，输出不同文件；角色由协调者明确指定，不凭“独立”二字升格成 Verifier
node tools/art-audit/cli.mjs adopt-corrections --captures "$WORK/captures.json" --input "$INPUT/hud-corrections/corrections.json" --checked-at ISO_DATE --reviewer hud-rereader --out "$WORK/corrections.json"
```

CSV 支持引号、逗号和多行。`sha256/imageSha256`、`method/inspection`、`photoHUD/actualHud`、归一化框对象 `{x,y,w,h}` 与数组都能映射。
外来类别/数值置信度、角色、原发现 ID 和目检层次保留在 `external`；未知类别保守映射 `other`，数值置信度保留原值并标低置信度；外来 P3 映射到本仓库最低 P2，原级别保留在 external.severity；不臆造同因关系。
外来发现一律待复核；缩图目检记为已看声明，不当成全尺寸细节/HUD验收。CSV 缺日期时使用同批 finding 的 reviewedAt，并记录日期来源。
报告单列已看侧 ID 的并集与跨人重叠数，和有效证据/已判定分开。交叉框的类别、严重度或结论不一致会单列冲突，不选有利结论。
旧 HUD 补正适配保留来源摘要：记录旧但原图正确可补正，原图本身旧保留 `hud-pixels-stale`。任何 OCR 输出在没有来源的实际目检声明时不能算核实。

## 采图合同：桌面真实 WINDOW

已有资料优先。此工具只导入和验证，不采图；缺图交回原采图者，不在审阅过程中争用 GPU。
若另获授权补拍，按 [DEBUG](../DEBUG.md#passenger-inspection-debug1-or-shiftaltd) 的现有入口操作：

1. 冻结构建 SHA、源码树、工作区差异哈希、pack index 哈希、日期/天气/灯光、桌面 viewport/DPR。切版本、重烘焙或换资源后开新批次。sourceState 只比较 revision/tree/workingDiffSha256/packIndexSha256 四个内容字段；captureRunId 作为帧序号的命名空间和溯源保留，不算内容变化。不得在正在采集的工作树里切分支/烘焙。
2. 选择真实 `WINDOW` 座位，记录车厢/座号/眼位/眼高/FOV。用现有 **Hide cabin** 仅隐藏内景，保留 HUD、站锚、地景、灯光、阴影、LOD 和后处理；不切高空/自由相机，不用隐藏 `train` 场景组代替。
3. 同机位拍左右两侧，以真实行进方向定义侧别。存计划 heading 和实际 heading、局部轨道切线、相机方向、相机的 railS；站锚/路径里程与 HUD 的 To/At 是不同坐标。折返须保存分支 ID、stage、d、back，不能用主环 s 替代。
4. 等候 `legReady`、无加载 chunk、所有相关 kit `ready` 且 `reveal >= .99`、towns 无 pending/jobs/revealing、frame kit 无 pending。后续失败必须记为缺口，不能拿简模/空白作通过证据。首次到站或大跳距后，应在同眼位短停复看，确认目标近景水体和植被已稳定；采图者在 Salzburg 站前约1 km 曾观察到相隔0.748秒的两组图由平草地变为河流与树，而 ready/reveal/towns/worldCameraRefreshed 均合格，因此这些标志单独不足。
5. 侧转后确认**真正提交给渲染器**的相机 frame/serial 比定位、资源就绪及上一侧更新；提交方向与目标水平夹角吻合，左右侧与实际轨道切线/heading 相符。rAF 次数、设置 yaw 成功、延时结束都不是提交帧证明。截图帧不得早于提交帧。**转向后还须在同一乘客眼位让原生 RenderFoundation/WorldStreamer/BladeGrass 等依赖视线的系统正常更新，再跨 RAF 提交并截图**；只调用 renderer.render 会留下上一侧的地被，提交相机方向正确也不能证明地被已更新。Allston 的四对相机更新对照曾暴露此取证负例，不能把它直接判成游戏地被缺失。此要求不新增 GPU 任务或生产逻辑；旧资料未说明更新顺序时保留该取证限制。
6. 原图不裁剪，不抹 HUD。读图复核 HUD 与记录；双侧同机位读数不一致先标取证异常。每张图存相对路径、完整 SHA256、原始 bytes、提交帧、座位与可见 HUD。采集器提供本工具导入的 JSONL 记录形状（下面字段表）。
7. 去掉旧输出干扰；同 SHA 若对应不同实际眼位/方向则拒收；同停靠姿态跨相邻行程共享原图则保留两个计划 ID，只计一份独立画面。同一实际眼位/方向的重复站姿单列；停靠归一方向可以使 out/return 两个计划落到同一画面，绝不声称因此有两种实际方向。

站点包沿用既有 dep/arr 2-min 检查范围，并纳入两侧 5 km 静态上下文；这些静态照片**不能证明连续两分钟**、资源渐显、FPS 或移动无闪现。
移动 `INTERIOR`/`WINDOW`、鸟瞰/道路近景、三种光线、地标 ±1 km、Finder full-leg strict 继续按 [CHECKS](areas/CHECKS.md#before-you-trust-a-picture) 执行。

导入的采集记录沿用已有 `records.jsonl`，每行一个 sample 和它的 frames：

| 位置 | 必需字段 |
| --- | --- |
| 记录 | `revision`（40 位 SHA）、`sourceState`（revision/tree/workingDiffSha256/packIndexSha256）、`qualified: true`、`errors: []`、`sample`、`located.frame` |
| `sample` | `id/kind/leg/to/metres/heading`；可有 `pathOffsetM/anchorStation/anchorDistanceM/windowIds`；支线可用 `back` 标记沿程任务和 inventory 的 anchor/sections；局部 branch.direction 不能冒充主环 heading，缺少显式计划 heading 时保留 null，实际 heading 仍须记录 |
| `settled` | `frame/backend: WebGPU/legReady/chunksLoading/kits/towns`，状态须满足上面的资源条件 |
| `frames[]` | `file/sha256/side/frame/submitted`（frame/serial/camera/direction）、`wanted/tangent`、`profile`（cameraMode/fadeActive）、`visual.cameraMode`、`cabinOff`、`kitState`、`seatLabel/eyeAboveRail/fov/carRailS/heading/readout`；原生眼位证明字段见下文 |

眼高按实际车厢验证。完整原始证明须保留 `pose`（车厢局部位置+四元数）、`eyeWorld`、`carRailWorldPos`、`originOffset`、`tangent`、`carriage/seatIndex` 和 `submitted.matrixWorld/direction`。工具验证刚性相机矩阵、单位局部四元数，按“提交矩阵旋转 × 局部四元数逆”反解车厢姿态及原点，并交叉核对轨点；局部眼高和 `eyeWorld.y - carRailWorldPos.y` 均须严格 `0 < h < 4 m`。明确提供 `eyeAboveCarRail` 时，必须为有限数值且与实测差小于 `1e-5 m`，缺失时不补写。提交矩阵平移加 `originOffset` 必须与世界眼位在 `1e-5 m` 内一致；不能漏加浮动原点。

车厢原点是前后转向架中点，轨点是中心链位的样条采样，两者不要求完全重合。核对采用空间差 `<0.2 m`、竖差 `<0.05 m`，并检查车厢向上、前轴与轨道切线一致（允许同轨反向）；冻结3468行小样中最大实测空间差0.129515 m、竖差0.011728 m。此容差用于弯轨弦中点和悬挂差异，不放宽眼高上限。座位标签/索引和活动车厢有显式矛盾也拒收。

历史 `eyeAboveRail` 是相机眼位减**列车参考链位**轨高，坡道上不能冒充实际车厢眼高。完整原生证明可独立证明实际眼高时，保留该历史值但不据它误判；只剩旧证明时仍执行原先座位/FOV及有限 `0 < eyeAboveRail < 4 m` 规则。部分原生字段、单独一个 `eyeAboveCarRail`、非数值或相互矛盾不能退回旧规则兜底。`report` 重新核验保存的 `eyeProof`，不信任旧的空 issues；旧台账若因参考眼高被拒且未保存原生证明，会注明 `eye-proof-reimport-required`，须用原始 JSONL 重新 `import`，不能改旧 issues 或凭说明升格。SHA、原始记录摘要及计划方向归一缺口照旧保留。

这些交叉核验只能发现记录内部不一致，不能独立认证一组协调伪造的元数据，也不替代真实目检。

`plan.json` 用内容哈希绑定 task 和 captures，修订计划后旧 review 不再适用。图片路径必须在指定根目录内，含逃逸 symlink 的路径拒收。
哈希可证明原图未变，不能证明采集器声明属实；只有 JSON 和没有原图不算可用证据。

## 换包后只复用确有证据未受影响的图

默认混用不同 pack index 会拒收，不能改原记录来绕过。若同一 revision/tree/workingDiff 下有**完整逐文件字节核验**，可先按指纹分别导入，再显式汇总：

```sh
AUDIT_OLD_SHA=$(node -e 'console.log(JSON.parse(require("node:fs").readFileSync(process.argv[1])).oldIndexSHA256)' "$INPUT/cache/comparison-frozen.json")
AUDIT_NEW_SHA=$(node -e 'console.log(JSON.parse(require("node:fs").readFileSync(process.argv[1])).newIndexSHA256)' "$INPUT/cache/comparison-frozen.json")
node tools/art-audit/cli.mjs import --plan "$WORK/plan.json" --records "$INPUT/network/records.jsonl" --images "$INPUT/network" --pack-index "$AUDIT_OLD_SHA" --out "$WORK/old-captures.json"
node tools/art-audit/cli.mjs import --plan "$WORK/plan.json" --records "$INPUT/network/records.jsonl" --images "$INPUT/network" --pack-index "$AUDIT_NEW_SHA" --out "$WORK/new-captures.json"
node tools/art-audit/cli.mjs merge --plan "$WORK/plan.json" --captures "$WORK/old-captures.json" --captures "$WORK/new-captures.json" --index-proof "$INPUT/cache/comparison-frozen.json" --byte-proof "$INPUT/cache/comparison-frozen-bytes.json" --out "$WORK/combined.json"
# report 的 --captures 换为 combined.json；task/原图哈希不变的 review 可以沿用
```

这条简易桥接只接受两个明确 index、相同代码内容指纹、完整文件数/有效索引、两份一致且无重复的差异表，目前只处理 scene 文件变化。
index-proof 记录 revision、oldIndexSHA256/newIndexSHA256、filesCompared、changed（id/kind/old/new 哈希前缀）；byte-proof 记录同 revision、filesPerVersion、totalBytesRead、invalidIndexEntries、actualDifferences（id/k/完整 oldSHA256/newSHA256）。
证明文件是测量者的可追溯声明；本工具校验其一致性并保存完整证明及内容哈希，不冒充重新测量了所有资源。证明不足、代码变了、其他资源类型改变或第三种来源，必须分别报告，不能桥接。
旧图只有明确记录了 `settled.kits` 的活动 scene 使用集合，且集合不含变化的站点时才可复用；空集合代表当时无活动站点 kit，不是“未知”。集合缺失/无效、使用受影响 scene 的旧图仍列缺口。新图如覆盖受影响旧图，须按新原图哈希重新目检；其他图不要求重拍或重审。

真实小样的逐字节证据比较 359 个文件，仅 New Haven、Providence 两个 scene 有变化；旧批次的活动 kits 为 Zürich、New York、Boston、Chicago 或空，因此这批旧图可以在该证据范围内复用。原来不同 captureRunId 的帧仍留各自命名空间。汇总不解除旧 HUD、方向待核和未目检缺口，也不把静态审图升格为全线验收。

## 严格的逐侧提交证明

`import` 默认要求每张图有 `submitted.worldReadyProof` 和 `hudAfterScreenshot`，`report` 会重新验证保存的证明；旧台账没有这些字段也不能靠旧的空 issues 升格。缺集合的旧图保留原图哈希/来源，但记 `world-proof-missing`；显式未就绪或内部矛盾分别列为缺口，不须人工逐项 invalidate。
证明须给出当前 referenceS/chunkLengthM/centerChunk、windowHeading/motionHeading、expectedChunkKeys/actualChunkKeys，目标键被实际集合完整覆盖，missing/unmounted/pending 集合明确为空。集合规模由当时目标决定，不硬编码49。forestTargetKeys/forestCenter、trackWantedKeys、原生队列、repack、编译和 station settled、terrain/forestBuiltUp/forestHouses/nearTrack 版本均须一致。
`forestStale` 非零时，须提供 `forestStaleMountedKeys` 与 `forestStaleUnloadedKeys`（以及新版 `forestFreshRebuiltTaggedKeys`）进行完整计数解释；目标外旧缓存可保留，任何 stale 键落进当前 forestTargetKeys 都阻塞。fresh 列表仅表示采集者在同一缓存对象经原生 storeSlice 重建、builtUp/houses 版本均为当前版本后观察到的遗留标签，不能与真正 stale mounted/unloaded 重叠；版本不符仍拒收。没有按键范围的旧非零计数不能冒充已卸载缓存。`ready: true` 从不覆盖这些矛盾，也不覆盖原记录 settled/定位帧的失败。
整组还须 `settled.scene.ready: true`；只有逐侧证明的控制图不算主机位。新版 realTrackVersion/registeredRealTrackVersion 必须完整且相等，存在时取代旧 nearTrack 布尔标志（历史 appliedNearRealTracksKey 与移动后的 nearKey 不同不代表过期）；无原生计数的旧证明只按其当时 nearTrack 标志核验，不反推存在新版版本计数。
截图后 HUD 的 text/station/distanceM 必须完整，text 与保存的 readout 一致；缺失或矛盾不能通过文字补正清除严格问题。证明只确定采图前提，仍需实际目检和原有景观门槛。

复用正式批：把 `--records` 指到采图者的 camera-settled/records.jsonl，把 `--images` 指到其原图目录，继续使用同一 plan、adopt 和 report 命令。不同 source 指纹仍须隔离。
补充诊断样本不属于原3199点时，导入结果 `rejected` 会以 `scope: supplemental-not-in-plan` 单列它的 ID、侧、原图哈希与就绪问题，不增加 planned/captured、不补掉计划漏项。需审阅补充样本时，用其原 sample 数组另建一个诊断 plan，独立报告，不能改名塞进正式点。相同计划点的重拍被选中时，旧项的 recordDigest/图片哈希/问题保留在 superseded-capture 历史中；新 SHA 不继承旧 review。

### 城镇证明：整组与左右逐侧都核验

`settled.scene.townStates` 与左右 `submitted.worldReadyProof.townStates` 各须包含两个原生槽，缺失、仅 ready=true 或旧 towns 的 line/houses=null 均不能兜底。导入保留整组及逐侧原始证明；报告重新校验，旧 issues 为空也不能跳过。老台账未保存整组证明时须从原 JSONL 重导入，不把另一侧的证明补给它，原图/SHA/旧审阅记录仍保留。
每槽必须显式 active 布尔与 ready=true。active=false 时 line=null，wanted/actual/missing/pending/tiles 全空允许，包括 Zürich 0米两槽都空。活动槽用采集者原生 placeAt 的 line/past，不能从全局 s 或地理邻站推算支线路线；line 必须明确，tileM=3000/showM=5000，用原生块间距离 `max(0,k*tileM-past,past-(k+1)*tileM)` 复核 wantedKeys。
wanted 非空且全在 actual 中；actual 可多出有效缓存，绝不要求两者相等。所有已缓存 tiles 与 actual 一一对应，且必须 mounted=true、job=false、reveal>=0.999；0.999875 是合格值。missing/pending 非空、少目标、多虚列缓存、未挂载或半成品均拒收，不能用 ready 标志掩盖。

升级清单只用于核对新增门槛影响，不作为 importer 黑名单或硬编码 ID。用完整行结束处冻结外部 JSONL 的有界副本，在独占 WORK 用原 plan 重导入并 report，即可保留 recordDigest/原图哈希并追踪精确需升级的侧。历史失败/控制与多条重拍不能按行累加：比对同一 sampleId/side 下原来合格而现在因 town 新失效的集合；正式判定另受方向、目检等既有门槛约束。已有 v4 完整证明无需因此重拍。

### v5 匿名支线 TownLine：不是 null 通行证

Portland 原生 west/north/coast 的 TownLine.id 可为空。活动匿名槽仅在完整 v5 来源指纹（含 toolSHA256、selectedPlanSHA256、readinessContract）、每次实际 `identityProof` 均完整时接受：槽0/line对应ownLeg west，槽1/fork对应ownLeg north；identified 与 linePointerMatchesExpected 为 true，actual/expected 的原生对象描述（id/from/knownNativeLine/source）一致且来自冻结 Portland towns 模块，ownLeg.place(s) 的指针与 past 均匹配。
按原生 portlandLeg 规则，nearFork 可以同时启用 west/north；atPortlandFork 时 west provider 可投影 coast TownLine。不能要求 knownNativeLine、ownLeg.leg 和 route.leg 相等，也不能只改一个 identified 标志。使用真实 referenceS、route.distance、原生 SOUTH_S=35692130/LEAD_M=8000 复验 past 及每个 tile.midS，保留各自角色和原始字段；这里是冻结实现的投影契约，不是移动场景或按计划朝向猜运行方向。禁用空槽仍按显式 inactive 规则，缺身份证明的旧匿名槽保持缺口；旧命名槽继续按已有门槛检查。
修复前已误拒的标准化台账须由原 JSONL 重导入以更新校验结果，不清空旧拒收项或重拍；原图 SHA 未变的审阅记录可沿用。整组与左右逐侧均独立校验，报告也重验保存的 provenance/context；原始 SHA 与记录摘要不变。目录请求 s 与实际 motion.s 不同时单列 planned-position-normalized，连同 planned-direction-normalized 保留为缺证，不把普通运行时换端/支线接续误报为同目录位置的独立返向证据。资源/城镇就绪不解除这些定位与朝向缺口。

## 目检、标注与判据

每张图看四象限和边缘。entry 保留模板的 sampleId/side/file/imageSha256，填写 `visuallyInspected`、ISO `checkedAt`、`summary`，以及 `status: reviewed | needs-recheck | decided`。没有发现也须写摘要，不能留空模板算完成。
每个发现放在 `findings`：

```json
{
  "id": "bridge-edge-1", "category": "physical-conflict", "severity": "P1", "confidence": "medium",
  "causeKey": "bridge-wall-level", "object": "mapped-object-or-local-landmark-id",
  "box": [0.12, 0.35, 0.24, 0.18],
  "impact": "车窗下方疑似桥墙挡路", "recommendation": "查邻帧与独立高程来源后再改",
  "evidence": "原图左下的墙脚遮住路面；目前只能证明投影重叠",
  "verdict": "needs-recheck", "crossChecks": []
}
```

框是原图归一化 `[x,y,width,height]`，左上原点，各值 0–1，宽高为正且不能超图。报告自动带回站锚/里程、HUD、实际方向、角色、原图、哈希、框、影响和建议。
独立审阅者已有平面输出时，把 sampleId/side/原图哈希对应到模板 entry，其角色放在 task，其类别/框等放在 findings；禁止重新编号后丢掉原始 sampleId。

| 类别 | 何时能写；何时只能待复核 |
| --- | --- |
| `physical-conflict` | 轨/车/路/水/结构实际相交、悬空或断开。单图二维重叠只能疑似；须邻帧/另一侧及独立地图/高程/实拍核验，不能仅凭投影确定物理碰撞 |
| `projection-illusion` | 视线/曲线/高差导致的假重叠。与物理冲突分开记录，侧图或邻帧解除遮挡后才可排除 |
| `tourist-richness` | 有真实参照支持的城市/旅游视野缺少层次、可读公共空间或活动线索；列出缺少的真实对象、近中远层次及骑乘可见范围。自然空地/荒野不能因为空而扣分，也不能凭空加摆设 |
| `landmark-recognition` | 有定位和侧别支持的地标缺失/比例或轮廓不可辨。列参照对象、应该出现的区域与遮挡；站牌/地标本来不可见或资料不足时保留缺口，不作缺失判决 |
| `detail` | 近 150 m 可见的立面/平台/边缘缺细节、重复塑料感、材质拉伸或尺度错误；框出可见面积与重复类型。远景不按近景标准扣分 |
| `resource` / `other` | 资源缺失、取证异常或未归类问题；注明影响，不能静默豁免 |

严重度沿用 [faults.mjs](../../tools/station-refs/lib/faults.mjs)：P0 挡车/轨道等关键冲突；P1 乘客不费力就看见的错；P2 局部细节。主观丰富度通常先 P2，不能把“喜欢/不喜欢”写成 P0。
置信度 high=多视角与独立来源一致；medium=图中明显但原因或参照不齐；low=遮挡、旧帧、侧别/资源不确定。置信度不降低严重度。

同因去重前，Ref 至少看 ±1 km 近邻或同点另一侧，用 `crossChecks` 记录 `{sampleId, side, imageSha256, note}`。
工具只对同线/同种路线、不同原图、有效证据、±1 km 的 cross-check 生效；匹配 `category/object/causeKey` 才合并，未经核验的猜测各自保留。
跨 20 km 窗口边界的相同对象仍可合并；绝不仅凭“同类”合并整条线。相反结论必须先消歧，不能挑一份有利结果。
Verifier 最后写 `confirmed` 或 `dismissed`，引用交叉图与第二来源，独立角色没齐或没有 cross-check 时报告仍是待复核。已确认的故障交回原 Finder→Ref→Fixer→Verifier 流程，不能由本台账宣布已修。

## 异常补正与失效重拍

同点左右 HUD 不一致（包括文字读数滞后一帧）不能擅改原图、丢一侧或拿另一侧代替。
补正者实际看原图后，可提供以下数组并在 `report` 加 `--corrections "$WORK/corrections.json"`：

```json
[{
  "sampleId": "original-sample-id", "side": "left", "imageSha256": "full-original-image-sha256",
  "anomaly": "hud-disagreement", "recorded": "To Boston · 2.969 km", "observed": "To Boston · 2.919 km",
  "expected": "To Boston · 2.919 km", "pixelStatus": "correct",
  "visuallyVerified": true, "reviewer": "alice", "checkedAt": "2026-12-28T18:00:00Z",
  "note": "原图 HUD 逐字复读；motion.s 一致，记录 readout 落后一帧；保留原记录供复查"
}]
```

每张受影响图分别说明；原记录仍在报告里。`pixelStatus: correct` 且 observed 与 expected 一致才能补正记录；`pixelStatus: stale` 表示照片 HUD 本身旧，必须补拍，不接受文字解释替代。`planned-direction-normalized` 用 `recorded` 填计划方向的字符串、`observed` 写实际方向和停靠归一说明。它解释取证口径，不把真实 -1 改成计划 +1。
主线归一停靠的方向缺口单列；支线 back/stage 与主环 ±1 分开，不虚构转向。报告分别给出计划 ID 侧数、去掉窗口别名后的点侧数、独立图片数、独立眼位方向数，以及重复站姿；包之间重叠不能相加。

版本/源码/pack 不符、缺单侧、旧提交帧、方向未提交、图片重复或哈希变化、资源未就绪必须补拍。
手工失效：`node tools/art-audit/cli.mjs invalidate --captures "$WORK/captures.json" --sample ID --side left --reason pack-rebuilt --out "$WORK/retake.json"`。
把 retake.json 交给 report 时会列为缺口。新图重导入新 captures，再对新哈希目检；旧 review 不继承。
修正计划开新 plan，修正图片/资源开新 captures；重导入加 `--previous "$WORK/retake.json"` 继承失效标记；相同旧图仍阻塞，新哈希才解除该图的重拍要求。协调者必须带上未解决的清单，不能借开新账洗掉问题。

### 主采图质量清单与同 ID 补图

如果采图者发布 `primary-captures.json`、`replacements.jsonl`、`status.json`，以其中 sampleId/side/SHA 和 quality 为准，不能因 raw qualified 或已目检就算最终可判定。
一次实测清单有 356 个计划点、177 个相机质量合格点、179 个待替换点；这不是最终覆盖验收。前述 657 个 frame/resource 合格侧也是清单发布前的快照，必须再施加主采图质量门槛。
在独占 WORK 对派生 captures 加精确的哈希失效标记即可，不改任何原记录：

```sh
node --input-type=module - "$WORK/combined.json" "$INPUT/primary-captures.json" "$WORK/quality-gated.json" <<'JS'
import fs from 'node:fs'
const [captureFile, primaryFile, output] = process.argv.slice(2)
const captures = JSON.parse(fs.readFileSync(captureFile))
const primary = new Map(JSON.parse(fs.readFileSync(primaryFile)).map(p => [`${p.sampleId}/${p.side}`, p]))
for (const c of captures.captures) {
  const p = primary.get(`${c.sampleId}/${c.side}`)
  if (!p || p.quality?.accepted !== true || p.sha256 !== c.imageSha256)
    captures.invalidations.push({ sampleId: c.sampleId, side: c.side, imageSha256: c.imageSha256,
      reason: !p ? 'primary-source-unknown' : p.sha256 !== c.imageSha256 ? 'primary-image-replaced' : p.quality.reason })
}
fs.writeFileSync(output, JSON.stringify(captures, null, 2), { flag: 'wx' })
JS
# report 使用 --captures "$WORK/quality-gated.json"；旧图的发现仍可作为结构线索，不能作为已决证据
```

采用补图时按 replacements 中的 originalSHA256 → replacementSHA256 精确替换所选侧的证据指针，或先用 `invalidate` 标原 SHA。
从对应 sourceDir 的原 JSONL 导入新图；各目录同名文件可能不同，须按 primary 清单在独占目录复制**未改字节的所选原图**形成可移交镜像，保留原 JSONL，并注明派生清单的来源行。不得用会逃出 images 根目录的 symlink，不覆盖旧采集目录。
默认跨内容指纹仍分批；需要汇总时使用上面的完整字节证明。旧 review 的 SHA 不匹配新图会被拒收，新模板必须重新目检；原 SHA 未变的另一侧保留自己的记录，不随左侧替换自动清空。其自身若也不满足 primary 质量，则独立保持缺口。
Allston 同 ID 左图的真实补图验证已确认旧标记不能转给新 SHA；未改的右侧没有因左侧替换新增失效。身份继承测试不代表该右侧已通过主采图质量检查，也不等待全网补拍完成。

## 小样验证与边界

```sh
npm ci
npx vitest run src/__tests__/tools/artAudit.test.ts
# 无历史输入的干净环境规划；不启动 GPU
node tools/art-audit/cli.mjs plan --out /tmp/cw-desktop-plan.json
```

测试使用明确的合成文件验证账本，不把测试字节叫成真实照片。覆盖端点舍入、跨窗口别名、缺单侧、旧帧/转侧、资源、重复/改图、版本、独立角色、未目检、框和 CLI 的反例。
真实图演示在工作目录生成 task→template→人工原图目检→finding→report；原图、标注及报告不入库，结果与未完成范围在 PR/聊天报告。
本工具不提供自动视觉判断、无引用的美术评分、连续视频/FPS/LoAF 证明、云端多人锁或网络分派；这些不由静态图片台账推断。
