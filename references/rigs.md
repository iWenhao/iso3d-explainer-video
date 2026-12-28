# 3D 资产库（rigs.js）

## 资产优先级（先读这一段）

1. **点名车型车模**：优先调 `assets/cars/` 正本库（`PrecisionCars.build` 等，车模分件与精修规范见硬规则 33）；库里没有的按硬规则 33 独立钣金分件法新建并过「3D 模型独立审查 Agent」+ 用户终验后入库。**严禁用下方 `makeCarBody` / `makeCleanCar` / `carsRow` 换色粗壳顶替主角点名车或近景车。**
2. **机械零件与核心机构（减振器、弹簧、气囊、电磁阀、活塞阀组等）**：优先调 `assets/parts/` 精修 PBR 正本库（`PrecisionParts` / `PrecisionAssemblies`，硬规则 29），入库未改动正本免重复单件审查；新拼组合 rig 在铺镜头前出纯模型组合样张过组合态审查（防多层假阴影叠加、穿插）。
3. **下方老白模 rig 资产**：仅用于非核心陪衬结构、背景示意或纯白模章节，不得降配顶替上述主角资产。`new_project.js` 已自动把 `assets/parts/` 与 `assets/cars/` 下 `.js` 按依赖顺序注入所有 HTML（在 `engine.js` 之前）。

## 材质

| 函数 | 用途 |
|---|---|
| `mWhite()` / `mCol(c)` / `mDark()` | Lambert 白模 / 任意色 / 深灰 |
| `mMetal(c)` | Phong 金属（轴、轮毂、飞轮壳） |
| `mSatin(c)` | 缎面喷涂件（电芯、壳体、车身）：Phong 低高光，比 Lambert 多一层质感 |
| `mGlow(c, ei)` | 自发光（灯组、指示灯） |
| `mGlass(c)` | 深色玻璃（车窗、屏幕底） |

**材质分层原则（2026-12-27 更新，硬规则 29）**：背景陪衬白模件与大面积车身/壳体用 Lambert、Phong 和 `mSatin`（省面省算力、风格干净统一）；**主角机械总成（减振器、弹簧、活塞阀组、电磁阀、油液回路等）默认改用 `assets/parts/` 的 PBR 精修零件（`MeshPhysicalMaterial`/`MeshStandardMaterial` + `bindEnv` 局部摄影棚 envMap）**。正式渲染走硬件加速 `node render.js --gl 2 --workers 2`（已验证 `--use-angle=d3d11` 用 Intel Iris Xe 正常出帧），严禁用软件渲染跑全片 PBR。精修零件库和已验收总成用法见 `assets/parts/README.md`；`new_project.js` 起的新工程已自动拷入并预接 `precision_parts.js` / `precision_assemblies.js`。

## 配色

`K` 是 3D 调色板：白模灰阶（`white / lgray / mgray / dgray / ink`）、强调色（`teal / tealD / orange / yellow / red / blue / green`）、材质色（`copper / steel`）、场景色（`cool / sea / sand / road / gold / air`）。

`SEM` 是**语义色**，一期片子里同一个含义只用同一个颜色：

| 语义 | 颜色 | `SEM` 键 |
|---|---|---|
| 电 | 青绿 | `elec` |
| 油 / 发动机 | 橙 | `fuel` |
| 机械连接 | 黄 | `mech` |
| AI / 数据 | 蓝 | `ai` |
| 故障 | 红 | `fault` |
| 水路 | 浅蓝 | `cool` |
| 废气 | 钢灰 | `exh` |

能量流、发光件、强调件都从 `SEM` 取色，不要随手写 `K.xxx`，否则同一期里「电」会出现两种颜色。2D 侧的对应颜色在 `engine.js` 的 `C` 里，**新增颜色两边都要补**。

## 几何

| 函数 | 说明 |
|---|---|
| `rbox(w, h, d, r, bevel)` | 圆角盒（带倒角），白模的基本单元 |
| `box(w, h, d, color, {r, b, edge, mat, eo})` | 圆角盒 + 轮廓线 |
| `cyl(r, h, color, {r2, seg, edge})` | 圆柱 / 圆台 |
| `cylX(r, h, color, o)` / `cylZ(r, h, color, o)` | 圆柱沿 X / Z 轴放（轴类零件） |
| `platform(w, d, {h, shadow, so})` | **已废弃（v3.2 起不出台子）**：只返回一个空占位组（`userData.isPlat = true`），`reg()` 靠它识别「这个 rig 原本按台面高度摆放」并调用 `settleOnFloor()`。新写 rig 不用它 |
| `settleOnFloor(grp)` | `reg()` 自动调用：内容整体下移 0.3（旧台面高度）落到地面，再按每个部件的投影包围盒生成贴地 `contactShadow`；部件组带 `userData.ground = true` 时先把最低点压到地面 |
| `contactShadow(w, d, {grow, op, y})` | 接触阴影贴片：垫在物体正下方，白模的落地感（地面不接收主光投影，落地感全靠它） |
| `extrude(shape, depth, bevel)` / `extrudeProf(points, depth, bevel)` | 轮廓挤出（车身、齿轮） |
| `gearShape(N, m, bore)` / `ringShape(N, m, Ro)` / `annulusShape(Ro, Ri)` | 齿轮 / 内齿圈 / 带孔的圆 |
| `canvasTex(w, h, draw)` + `texPlane(w, h, tex)` | 画布贴图（屏幕、车牌、铭牌），`toneMapped:false` |
| `mk(geo, mat, {cast, receive})` / `sm(geo, mat)` | 建网格；`sm` 不投影（小零件用它省阴影通道） |
| `edges(mesh, color, opacity)` | 加轮廓线，白模不融进背景的关键（默认 `0x8a9bab` / 0.7） |

## 部件

| 函数 | 返回 | userData |
|---|---|---|
| `buildPlanetary({m, thick, pedestal})` | 行星齿轮组（平放） | `setCarrier(wc)` 按运动学驱动；`parts` |
| `makeFlow(points, color, {n, size, r, o})` | 管路 + 流动粒子 | `update(t, alpha, speed, reveal)` |
| `makeEngine(accent)` | 发动机 | `pulley`（皮带轮，可转）、`anchor` |
| `makeMotor(accent, r)` | 电机 | `rotor`（轴 + 键，转子组，可转）、`anchor` |
| `makeBattery({cols, rows, cellH, color})` | 电池包 | `cells`、`w`、`d`、`anchor` |
| `makeWheel(r, w, capColor)` | 车轮：圆润橡胶胎体（Catmull-Rom 闭合样条 88 点截面 + 80 段 Lathe，圆肩鼓侧壁、两道浅排水细纹、`mRubber` 柔光橡胶材质，外径 `r` 胎宽 `w` 精确、胎底贴 `y=0`；无胎外假装饰细环）+ 精车金属轮唇与亮圈 + 内凹制动盘 + 五辐轮毂/螺母 + 彩色中心盖 + 卡钳（不随轮转） | `spin(t)`，正角度朝 +x（车头）滚 |
| `makeCarBody(color, {suv})`（⚠️ **禁用主角点名车/近景车**，硬规则 33 粗壳废止；仅作极远景白模占位兼容） | 白模示意整车：挤出白车身 + 机盖特征线 + 黑框分块车窗 + 全景天幕 + 贯穿灯带（深色灯腔 + 暖白灯条）+ 封闭格栅 + 绿牌 + 轮眉包边 / 侧裙 + 0.44 大轮（制动盘 / 卡钳）；`suv:true` 加高腰线与座舱 | `wheels`、`body`、`glass`（座舱壳体）、`spin(t, v)` |
| `makeMotorDetail()` | 精细驱动电机：定子叠片 + 18 槽扁铜线绕组 + 槽绝缘纸 + 转子磁钢 / 端板螺栓 / 轴肩环 + 可拆半壳（环向筋、端盖法兰 + 螺栓圈、轴承座、橙色高压接插件、浅蓝油环油口） | `setExplode(k)`（0 装壳 / 1 拆到左侧）、`spin(ang)`、`setHeat(k)`、`setOil(a,t,rev)`、`cover`、`windings`、`magnets`、`AX` |
| `makeChassis({len, wid})` | 底盘 + 四轮 | `wheels`、`plate`、`spin(t, v)` |
| `makePlate(color, w, h, text)` | 车牌（文字贴图） | `inner` |
| `makeSign(w, h, lines, {post, postH, bg, bgTex, fg, border})` | 铭牌 / 立牌（画布文字贴图）；`lines` 是字符串或 `[{s, fs, color, w}]` | `board`、`face` |
| `makeClutch()` | 离合器：两片带凸爪的盘 | `set(open, ang)`（`open=1` 分开） |
| `makeCharger({bare})` / `makePump()` | 充电桩 / 加油机（屏幕贴图）；默认自带一截悬空枪线，`bare: true` 时不带（`chg` rig 用它按车身充电口自接枪线） | `cable` |
| `makeBar(h, color, w)` | 立体柱 | `bar`（缩放它来升降）、`h` |
| `makeNode(i, accent, h)` | 产业链小厂房 | — |
| `makeEngineCut()` | 剖面发动机：沿气缸中心线切开，活塞 / 连杆 / 曲轴完整 | `setCycle(lt, T)`，`T` 是一个冲程的秒数 |
| `makeCellPack()` | 液冷电池包：托盘 + 蛇形流道 + 呼吸电芯 + 汇流排 | `setLevel(lv, t)`、`setLift(k)`、`cells`、`top`、`cool` |
| `makeEDrive()` | 混动电驱：11 个模块沿轴向排开，可做爆炸视图 | `setExplode(k)`、`spin(ang)`、`mods` |

行星齿轮的运动学已经写好：`userData.setCarrier(wc)` 会按 `Ns·ws + Nr·wr = (Ns+Nr)·wc`（齿圈固定）驱动太阳轮、行星轮、行星架，啮合相位由数值推导，直接调用即可。

## 通用助手

- `tint(obj, color, k)`：把一个部件整体往某个颜色推（`k=0` 还原）。每帧按 `k` 重算，是 t 的纯函数，用来做「故障变红」「不参与时变灰」。它直接改材质颜色，被染色的部件要各自持有材质，不要和别的部件共用同一个材质实例。
- `makeSign` / `makeClutch` / `makeEngineCut` / `makeCellPack` / `makeEDrive` 是**未注册的构件**（模板的 `buildRigs()` 里没有装配它们）。要用就在 `buildRigs()` 里按下面的写法装一个 rig 出来。

## 已注册的 rig

| rig | 内容 | userData | 建议 zoom |
|---|---|---|---|
| `car` | 整车（直接落地） | `spin`、`body`、`plat`（空组） | 3.0–3.4 |
| `gear` | 行星齿轮 + 发动机 + 双电机 + 车轮 + 4 条能量流 | `pl, eng, mg1, mg2, whl, f1–f4` | 2.6–3.0 |
| `pt` | 底盘 + 发动机 + P1/P3 电机 + 小/大电池 + 离合器 + 7 条能量流 | `ch, pEng, pP1, pP3, pBat, pBatBig, clutch, fEng, fBat, fWhl, fGen, fEngP1, fDirect, fRegen` | 3.0–3.6 |
| `bat` | 三个不同大小的电池包 | `b1, b2, b3` | 2.6–2.9 |
| `plate` | 绿牌 / 蓝牌 | `pl1, pl2` | 3.5–3.8 |
| `chg` | 充电桩 + 车：枪线从桩侧枪座垂地、沿车身 +z 侧绕到前翼子板，充电枪插在充电口上 | `charger, ccar, plat, cable`（流动：`charger.userData.cable.userData.update(lt, 1, speed)`） | 2.3–2.6 |
| `gas` | 加油机 + 车 | `pump, gcar` | 2.3–2.6 |
| `chart` | 四根立体柱 | `bars`（用 `setBar` 升降） | 2.0–2.3 |
| `four` | 四套动力总成并排 | `items` | 2.4–2.7 |
| `chain` | 六个产业链节点 + 连线 | `nodes, links` | 2.2–2.6 |
| `motor` | 精细驱动电机（整体悬浮，半壳可拆、绕组可热、油冷可喷） | `md`（`md.userData`：`setExplode(k)`、`spin(ang)`、`setHeat(k)`、`setOil(a,t,rev)`、`base` 空组）、`plat`（空组） | 2.3–2.6（pan 2.0–2.5 给左侧面板让位） |

能量流的开关：`flow.userData.update(t, alpha, speed, reveal)`，`alpha=0` 隐藏，`reveal` 控制管路画出的进度。

## 新增一个 rig

在 `buildRigs()` 里加：

```js
const myRig = new THREE.Group();
const a = makeEngine(K.orange); a.position.set(-2, 0.37, 0); myRig.add(a);   // 部件最低点直接做到 y = 0
const b = makeMotor(K.teal, 0.36); b.position.set(2, 0.39, 0); b.userData.ground = true; myRig.add(b);
myRig.userData = { a, b };                 // 镜头里通过 rig.userData.x 访问
reg('myRig', myRig);                       // reg 会 settleOnFloor → scene.add → 默认隐藏
```

要点：

- **不要台子**：部件直接落地，最低点做到 `y = 0`；拿不准就给它 `userData.ground = true`，`reg()` 会把最低点压到地面。
- 落地阴影由 `reg()` → `settleOnFloor()` 自动按部件占地生成，**不要自己再垫 `contactShadow`**（会叠出两层暗部）；也不要把整组部件塞进一个带台板的子组。
- 部件之间留 0.2–0.4 的间隙，避免重叠穿模。
- 主体加 `edges()`；小零件用 `sm()`。
- 新增后先 `node grab.js --t <该镜头时刻>` 看一眼比例、遮挡和落地影，再继续。

## 尺度

正交相机半高 10 个世界单位（`FR = 10`），`zoom = 1` 时画面高 20 单位。整车长约 4.8、没有台子占位，所以整车镜头 zoom 取 3 左右就够大。**主体太小是最常见的初版问题**——先抓帧看，不够就把 zoom 调大。

## 台子为什么没了（v3.2）

模板原本给每个 rig 烤了一块 `platform()` 白板 + 灰垫，资产按「台面 y = 0.3」摆放，所以每期模型都站在台子上。现在：

- `platform()` 只返回空占位组；`reg()` 检测到它就调 `settleOnFloor()`，把内容整体下移 0.3 落到地面，并按部件占地生成贴地接触阴影。
- `engine.js` 里地面改成**不接收主光投影**：台子撤掉后地面直接暴露，半壳 / 齿圈这类空心件会在地上投出「亮洞 + 黑框」的破图。
- `makeMotorDetail()` 去掉了白色底板和四个侧座，**电机整体悬浮**（壳体最低点约 y = 0.33，淡落地影）；`setExplode(k)` 拆下来的半壳自带一块跟随的落地影（按半壳实际包围盒算，外扩 0.95 才不会被壳体挡住）。`four` rig 去掉了每套总成脚下的方垫。
- 想恢复旧展台：把 `rigs.js` 顶部的 `SHOW_PLATFORM` 改成 `true`（内容自动抬回台面，地面也会重新接收投影——记得把 `engine.js` 的 `floor.receiveShadow` 一起改回 `true`）。

## 悬架 / 连杆类总成的落地与去柱规范（2026-12-24 v2 复盘新增）

- **坚决不支落地柱/门架**：用户看到「悬架在地上支个柱子」会直接要求拆掉。台架只留低位副车架矩形横梁框（局部 y≈0.38），车身侧只留悬在高处的塔顶开孔板/弹簧上座（用 `props.add(bodyTop)` 直接进 `props`、局部 y=0），以及文字立牌；**不要**画从地面连到塔顶的立柱、横梁门架、副车架支腿与脚垫。
- **拆柱后防悬空的三个落点**：
  1. 车轮：轮心局部高 `W0.y` = 轮胎半径，`travel` 上下跳动时胎底贴地或落在减速带顶面；减速带本体底面贴 y=0。
  2. 连杆内端：多根连杆内端交汇在同一低位区域时，在副车架内放一块低位中央承载板（如 `box(1.16, 0.07, 0.56)` 放在 y=0.38），内端衬套 boss 从承载板顶面延伸到连杆内铰点高度，**底面贴板、不插地、不悬空**。
  3. 弹簧顶端：加弹簧上座圆盘（`seatDisc` / `topMount`）承托弹簧顶端，拆掉的减振器外筒或旧上座别留半截悬空件。
- **检查子组局部 y 偏移**：老模型可能给功能组写了 `position.y = 0.3`（台子时代遗留）。台子撤掉后这些组若不在被 `settleOnFloor` 统一压地的 `props` 里，就会整体悬空 0.3m——把功能组归零并放进 `props`。
- **后悬独立三连杆（家用轿车「筷子悬架」）口径**：3 根连杆（如 1 根下主托臂 + 1 根上横连杆 + 1 根前束拉杆）+ 螺旋弹簧 + 独立减振器 + 低位副车架托盘，是**乘用车后悬三连杆独立悬架**，别和越野车的「三连杆整体桥非独立悬架」混为一谈；画面上最好明示「家用轿车后悬三连杆（非整体桥）」，讲缺点时用「杆数少 → 外倾/前束随行程变化大、衬套受力集中 → 外号筷子悬架」把梗落回几何事实。


## 悬架气囊单元接口补充（2026-12-26 升级，需先跑 `scripts/patch_air_unit.js`）

从旧悬架工程继承的 `rigs.js` 在含 `makeAirStrutUnit` 时，跑 `node "<skill>/scripts/patch_air_unit.js" <工程目录>` 后即支持以下参数（`set(o)` 每帧传入）：

- **`showPump`（布尔，默认 `false`）**：是否显示落地供气装置（气泵电机 + 泵头 + 白色干燥罐 + 底座）。显示时配常显半透明蓝弯管 `hoseBody`（`TubeGeometry` 实体管）与两端金属卡箍，气管**不因 `pumpOn=0` 而隐藏**；`pumpOn` 只控制气流粒子与泵体微振。
  - 用法：只有真正讲「打气升高 / 载重补气」的镜头传 `showPump: true`（本镜固定值），普通结构讲解镜头保持默认 `false`（地面干净）。
  - 硬切同框对：两侧 `showPump` 取值必须一致，防止切镜时气泵突然出现/消失。
- **`bare`（布尔，默认 `false`）**：纯「空气弹簧零件」模式。开启后隐藏 `wheel`、`suspGroup`（转向节+叉臂）、`bodySlab`（车身承载板）、`vent` 和气泵，只保留气囊本体与上下活塞座（`partGroup` 自动 `y = -1.01`，底座最低点精确落在 `y=0` 地面）。
- **`airPair`**：`left: { bare: true }` 传给左侧即可做「左纯气囊零件 vs 右完整空气悬架」的真实差异对比，左侧车轮接触阴影会自动同步隐藏（`shLW`）。
- **`leakCut`**：气泵过热答疑模型内部已强制 `showPump: true`，脚本打过补丁后自动带干燥罐与常显气管，气泵位置仍对齐原 `heatRings` 与 `camPumpHot` 机位。
