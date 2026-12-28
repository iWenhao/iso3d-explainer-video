# 精修 3D 零件与总成资产包（Precision Parts & Assemblies）

用户 2026-12-27 验收了《减振软硬篇》两张精修样张（① 摩托后减「外圈明黄簧 + 内半剖减振器」、② CDC 真壁厚双筒半剖 + 侧置电磁阀铜线圈 + 针阀放大镜圆框），并拍板：**以后模型都按这个精度做，禁止退回早期「方块+粗圆柱」粗糙建模**。本目录就是那批已验收模型剥离出来的可复用纯代码资产，零外部位图、零 npm 依赖。

## 文件清单

| 文件 | 作用 |
|---|---|
| `precision_parts.js` | 精修零件库 `window.PrecisionParts`：PBR 材质组（缎面白壳 `MeshPhysicalMaterial`、金属切面、镀铬、亮黄弹簧、半透明油液、铜线圈、青绿发光环等）、纯几何灯箱 PMREM 摄影棚环境（`makeStudioEnv`，深色反射环带放在 `y=-15` 下方让镀铬杆拍出锐利高光边）、真壁厚三材质组扇形剖筒 `sectorTube` / `sectorGeo` / `sectorDisc`、`holedPiston` 真打通孔活塞、`shimStack` 叠片阀组、变螺距弹簧 `coilSpring`（两端压平段，含 `userData.curve`）、弹簧座 `springPerch`、导向油封 `glandPack`、衬套吊环 `eyelet`、程序柔和接触影 `contactShadow`，以及独立测试用的 `setupRenderer`/`setupScene` |
| `precision_assemblies.js` | 已验收整套精修总成构造函数 `window.PrecisionAssemblies`：`buildMotoRear(opts)`（样张 1 完整总成）、`buildCdc(opts)`（样张 2 完整总成）、`studioEnv(renderer)`（缓存一次的 PMREM 环境贴图）、`bindEnv(root, envTex)`（**只给本总成内的 Standard/Physical 材质挂 `envMap`，不改 `scene.environment`、不干扰同屏其他白模**）、`orientAssembliesToCamera(root, camera)`（兼容 engine.js 正交相机的半剖朝向+电磁阀联动定位）、`faceCutToCamera(cutWrap, host, camera)` |
| `reference_samples_moto_and_cdc.html` | 两张验收样张的原始可运行 HTML 参考（含引线避障算法、放大镜圆框 `drawValveLoupe`、卡片排版与机位参数）。放到任一工程的 `_samples/` 子目录下（上级有 `three.min.js`、同目录放 `precision_parts.js`）即可用 `grab_samples.js` 思路抓图复现 |

## 接入正式工程步骤（不修改 `engine.js`）

1. **复制文件**：把 `precision_parts.js` 和 `precision_assemblies.js` 复制到工程根目录（与 `rigs.js` 同级）。
2. **所有会渲染 `rigs.js` 的 HTML 都要加引用**：打开工程 `index.html` 以及 `cover_h.html` / `cover_v.html` / `cover_b.html` / `cover_w.html`，在 `<script src="three.min.js"></script>` 后面、`engine.js`/`rigs.js` 前面插入：
   ```html
   <script src="precision_parts.js"></script>
   <script src="precision_assemblies.js"></script>
   ```
   （漏掉封面 HTML 的引用会在出封面时报 `PrecisionParts is not defined`。）
3. **在 `rigs.js` 的 `buildRigs()` 里接入（只给本总成材质挂环境，不动全局场景灯和 `scene.environment`）**：
   `engine.js` 本身已开启 `ACESFilmicToneMapping`（exposure 1.0）与 sRGB 输出，灯光是半球光 0.72 + 主光 1.55 + 补光 0.45，和本资产包已在无头 Chrome 里实测兼容（色彩饱和度与验收样张一致），**不要调 `P.setupScene()` 或额外叠灯**（会过曝把明黄弹簧洗成浅粉黄）。
   ```js
   const studioEnv = PrecisionAssemblies.studioEnv(renderer); // 全局只生成一次并缓存
   const sharedMats = PrecisionParts.makeMats();              // 材质也全局只建一套复用
   const moto = PrecisionAssemblies.buildMotoRear({ mats: sharedMats, env: studioEnv });
   reg('motoRearP', moto);   // 直接 reg 根 Group 即可；本库内部不自带阴影贴片，别重复加
   ```
   - **严禁给精修总成套 `platform()` 后直接 `reg` 整个父组**：模板 `settleOnFloor()` 会对 `grp.children` 里每个一级子节点各减一次 `PLAT_H(0.3)` 并各生成一张接触影——会把活塞、弹簧、壳体拆散下沉并叠出一堆阴影。需要垫高时在外层包一个干净的 `Group` 当 `reg` 根，子件整体放进同一个容器内；或保持 `moto` 这种独立根组直接 `reg`，再手动放一张 `PrecisionParts.contactShadow(2.6, 1.9, 0.58, x, z, 0.01)`（加到外层容器上，不要加到 `moto` 里以免跟着 `update` 位移）。

   **如果想让 `buildCdc` 自带一套自定义新机械模型**：按同样规则调用 `PrecisionParts` 的零件函数拼装（材质从共享 `mats` 里取或少量自建 PBR 材质），最后调 `PrecisionAssemblies.bindEnv(yourGroup, studioEnv)`。
   - `buildMotoRear()` 的 `userData`：`cutWrap`（半剖壳体）、`springPivot`（底部不动，`scale.y` 压 0.78–1.0 演示弹簧压缩）、`spring`（含 `userData.curve`）、`pistonGroup`（活塞+上下阀片+铬杆，`position.y` 偏移演示行程）、`openDeg`。
   - `buildCdc()` 的 `userData`：`cutWrap`、`pistonGroup`、`solHolder`、`sol`、`solCut`、`coil`（12 匝铜环+通电光环）、`pinGroup`（阀针，`position.y` 下调约 0.12 演示「针进变窄」、回调演示「针退变宽」）、`openDeg`。
   - 镜头朝向：在 `update(rig, lt)` 或机位更新后调 `PrecisionAssemblies.orientAssembliesToCamera(rig, camera)`，保证正交相机怎么转、半剖开口和侧电磁阀都正对观众且不互相遮挡（`camera` 用 `engine.js` 的全局相机变量，勿另建替换引擎相机）。

## 精修建模硬标准（踩坑血泪总结，务必遵守）

1. **剖面必须像切开真实金属件**：筒壁用 `sectorTube(rOut, rIn, ...)` 做出 **真壁厚（壁厚约为外径 1/7–1/8）** 并传三材质 `[m.mShell, m.mCut, m.mInner]`（按「外皮、切面、内壁」的顺序传，函数内部已把切面映射到 group 2、内壁映射到 group 1）；禁用「薄纸片剖开」或完整圆筒贴图假装切开。
2. **活塞孔必须真打通**：用 `holedPiston`（`ExtrudeGeometry` 带 `holes` + 小倒角）打孔，**严禁用黑圆片贴在活塞表面冒充孔**。复原/压缩阀片用 `shimStack` 分层排列并留细缝。
3. **油液不能埋住活塞阀片**：油面扇形块顶面必须低于主活塞下表面（摩托样张油面 2.2 < 活塞 2.56；CDC 样张内腔油面顶 2.37 < 活塞底约 2.86），这样观众才能看清叠片阀组工作。
4. **镀铬活塞杆不要发黑**：环境反射必须有上方柔光箱+背侧轮廓高光条+下方 `y=-15` 处的深色反射地平线环带（`makeStudioEnv` 已内置）。镀铬杆用 `mChrome`（`roughness 0.06 / metalness 0.98`），在画面里呈现亮银白+两侧白高光条，绝不能变成一根黑铁棍。
5. **明黄弹簧要通透、不挡内减**：用 `coilSpring`（圆截面精车钢丝、两端压平、圆头封口），外层套簧圈数控制在 **5–6 圈左右**让筒身内减从圈间清楚露出来；颜色用 `mSpring`（亮黄 `0xecb012` 带 clearcoat 清漆层），不用发灰的土黄。
6. **严禁对弹簧网格跑海量 Raycaster**：`coilSpring` 是 640×28 段高面数 Tube 网格，对它跑几千次 `Raycaster` 求交会直接把页面卡死、触发 Chrome WebGL 软件渲染回退。**引线锚点避障一律用二维数学投影**：预先把 `spring.userData.curve.getPoint(i/600)` 投影成屏幕点数组，候选点遍历只算像素距离（要求离簧丝投影中心 ≥32px），耗时不到 1ms。
7. **剖切朝向与引线排版**：正交相机下用 `orientAssembliesToCamera` 对准半剖开口；2D 引线画「白描边粗衬线 + 彩色细芯线 + 端点双圆靶标」，走直角折线绕开模型轮廓互不交叉；白卡底边 y ≤ 850（字幕胶囊顶边约 y876、进度条 y996 以上不能压）。精修零件主体在画面里要够大（长轴占画面高度 65–80%），不要缩成角落里的小细棍。

---

## 新增或修改零件入库审查（硬规则 33）

本库新增或修改几何/材质/绑定的机械零件与总成，在铺进正片前须先按 `references/qa-gates.md` §5A 渲染独立验证样张（整体 + 半剖/关键局部或极限运动帧，附真实结构参考图对比），交统一的**「3D 模型独立审查 Agent」**审至 P0=0、P1=0（全新核心主总成还需用户样张终验），再合入本库并同步各副本与 GitHub。`scripts/new_project.js` 会自动拷入本目录全部 `.js`（按依赖顺序：`precision_parts.js` 在前，`precision_assemblies.js` 在后）并预接全部 HTML；已入库未改模型直接调用免重复送审。
