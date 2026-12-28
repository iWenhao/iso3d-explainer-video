# `assets/cars/` —— 精修分件车模正本库（Skill 硬规则 33）

本目录存放**经用户三联样张验收通过**的纯代码 PBR 分件车模模块。`scripts/new_project.js` 会自动检测本目录下的所有 `.js` 文件，在新起工程时**自动拷入工程根目录**并在所有 HTML 的 `three.min.js` 之后、`engine.js`/`rigs.js` 之前幂等插入 `<script>` 引用（因此本目录只放可独立被 `three.min.js` 加载的浏览器端 JS，不要放需要构建的 ESM 模块，README.md 不会被拷入）。

## 规划文件与统一接口
- `car_parts.js`：钣金分件基础构造器（独立机盖/翼子板/车顶溜背曲面、独立弧面玻璃+密封黑胶条、内凹盾形/梯形格栅腔、立体大灯壳与 LED 灯带、凹进式轮拱内衬、精车多辐轮毂齐轮眉、外后视镜、门把手、门缝暗线、PBR 清漆材质与局部 PMREM 环境绑定）。统一挂到 `window.PrecisionCarParts`。
- `car_models.js`：各车型独立精修总成构造函数与型号注册表。统一挂到 `window.PrecisionCars`：
  - `PrecisionCars.build(modelKey, opts)` → `THREE.Group`，其中 `modelKey` 如 `'han_ev' | 'l9' | 'panamera' | 'deepal_l06' | 'ct5' | ...`（同库型号逐步扩充）；
  - 返回组必须兼容 `carStrut` 调用约定：
    - `userData.bodyGroup`（车身可独立上下颠簸/俯仰的子组）；
    - `userData.spin(angle)`（四轮滚动接口，轮胎贴地 `y=0`）；
    - `userData.wheelSpec`（`{fx, rx, z, r, tireW}`，供机位包围盒与摆位参考）；
    - 材质环境只挂车模自身 PBR 材质（`bindEnv`），**不改 `scene.environment`、不叠额外灯、保持浅色背景地面统一、不套 `platform()` 拆散总成**。

## 入库纪律（硬规则 33）
1. **严禁**把「单截面连续放样整张皮 + 表面贴玻璃/灯补丁」的旧函数放进本目录。
2. 新型号必须先用 `image_search` 查实车参考图并定比例锚点表，按钣金分件构造器造出独立车壳（不同车型不得共用同一轿车壳只改色）。
3. 先渲染 **前 3/4、正侧、后 3/4 三张 1920×1080 独立样张**与实车对比图，**先派统一的「3D 模型独立审查 Agent」**（见 `references/qa-gates.md` §5A，车模/零件/其他建模都由它审）对照实车审到 P0=0、P1=0，再交用户终验；**用户点头后**才能把代码合并进 `car_models.js` 并同步到 4 个外部 Skill 副本、commit 并推 GitHub。
4. 已在库型号后续各期一律直接调用 `PrecisionCars.build`，禁止在单期工程里重写同名车壳。
