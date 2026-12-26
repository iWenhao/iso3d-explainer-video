# 引擎与镜头 API

## 文件职责

| 文件 | 职责 | 能改吗 |
|---|---|---|
| `engine.js` | 渲染引擎、2D 组件、字幕与进度条、对外接口 `__seek` / `__grab` | 不要改 |
| `rigs.js` | 3D 资产库 + 注册 rig | 可以加新资产 |
| `shotlib.js` | 每期都用的镜头级组件（章节卡、数据卡、贴地巨字…） | 可以加 |
| `shots.js` | **本片分镜** | 整份重写 |
| `script.js` | **本片口播稿**（`window.SCRIPT`） | 整份重写 |
| `timeline_data.js` | 时间轴（`window.TL`），由 `make_audio.js` 生成 | 不要手改 |
| `cover_h_shots.js` / `cover_v_shots.js` | 横版 4:3 / 竖版 3:4 封面镜头 | 重写文字与 rig |

## shot()

```js
shot({
  name: '章1·为什么是现在',   // '章N·标题' 会被进度条识别为章节
  line: 12,                   // 从第 12 句（0 起）开口那一刻开始
  to: 14,                     // 持续到第 14 句说完（+ tail 秒）
  lead: -0.3,                 // 提前/延后入场（秒）
  tail: 0.35,                 // to 的收尾余量（秒）
  // 也可以直接写 t0 / t1（秒）；不写 t1 就取下一镜头的 t0，引擎保证镜头不重叠
  rig: 'pt',                  // 用哪个 3D 资产（见 rigs.md）；bg:'floor' 表示只要浅色地面
  bg: 'floor',
  trans: 'flash',             // flash | zoom | blur | fade | cut
  update(rig, lt, dur, t) {}, // 每帧驱动模型动画（lt = 镜头内时间）
  cam(lt, dur, t) { return isoCam(...); },
  draw(g, lt, dur, t) {},     // 2D 叠加层
});
```

`t0` 与 `line` 至少要有一个，否则引擎报错。`lead` 是加在句子开口时刻上的偏移（负数 = 提前入场），不是镜头时长。`update` 与 `draw` 都是**时间 t 的纯函数**——不要用累加状态，任意时刻都要能直接定位（渲染器会分段并行跑）。

## 机位与投影

```js
isoCam(az, el, d, target, zoom = 1, pan = 0)
// az 方位角（度）、el 俯角（度）、d 距离、target 观察点 [x,y,z]
// zoom 越大主体越大（常用 2–4）；pan > 0 把内容整体右推（给左侧文字让位）

project(x, y, z)            // 世界坐标 → 屏幕像素 {x, y, ok}
projObj(obj, off)           // 某个 3D 对象（+偏移）→ 屏幕像素
```

`projObj` 是把 3D 物体和 2D 文字绑在一起的关键：柱子顶上的数字、指着电机的引线标签都靠它。

## 字体

`F` 是字体别名（`txt` / `measure` / `bignum` 的 `f` 参数）：

| 别名 | 字体 |
|---|---|
| `F.sans` | 微软雅黑 / Noto Sans SC（字幕、正文固定用它） |
| `F.num` | Noto Sans SC（数字） |
| `F.serif` | 思源宋体（章节卡标题默认） |
| `F.kai` | 霞鹜文楷 / 楷体（引言、出处） |
| `F.hei` | 阿里巴巴普惠体（标题黑体） |
| `F.brush` | 马善政毛笔楷书（字体包，仅限正片大字标题，禁用于封面） |
| `F.hand` | 龙藏体（字体包，副标题 / 标签，正片也可用） |

字体包在 `assets/template/fonts/`（OFL 开源，可商用），由 `engine.js` 的 `FONT_PACK` 在启动时用 FontFace 加载；缺文件自动回退系统字体。**全片 ≤3 种字体**；字体包两款只有一个字重，用 `txt()` / `measure()` 时字重自动按 400 走，不要直接写 `g.font = '900 … "IsoBrush"'`（会假粗）。加新字体见 `fonts/README.md`。

**封面主标题固定用 `F.serif`（思源宋体 / Noto Serif SC，`w: 900`）**，不用 `F.brush` 也不用 `F.sans`；`F.brush` / `F.hand` 两款展示字体用于正片：正片里的章节卡标题、引言、贴地巨字、结论大字（或按需口诀）、标题卡、徽章、胶囊标签都能用；字幕和正文永远固定 `F.sans`。能传字体的组件：`introCard({font})`、`chapterCard({font})`、`titleCard({f})`、`floorText({f})`、`tag({f})`、`badge({f})`、`bignum / stat / dataCard({f})`，以及 `txt` / `measure` 的 `f`。

## 2D 组件（engine.js）

| 函数 | 用途 |
|---|---|
| `txt(g, s, x, y, {fs, w, f, color, a, align, ls, shadow, stroke})` | 文字，`a` 是透明度 |
| `tag(g, x, y, s, {fs, bg, color, align, base, padX, h, ls, f, a})` | 胶囊标签（`base:'middle'` 时 y 为中心纵坐标；`f` 可换展示字体） |
| `panel(g, x, y, w, h, {a, accent, r, bg})` | 白色卡片（`accent` 画左侧强调条） |
| `leader(g, ax, ay, bx, by, {a, p, color, elbow})` | 引线：锚点圆点 + 折线 |
| `label3d(g, anchor, s, {a, lt, dx, dy, bg, sub, align})` | 引线标签：`anchor` 来自 `projObj` |
| `bignum(g, x, y, val, unit, {fs, color, a, ucolor, scale, f})` | 大数字 + 单位（`f` 默认 `F.num`，可换展示字体） |
| `countUp(lt, d, dur, from, to, dec)` | 数字滚动 |
| `measure(g, s, {fs, w, f})` | 量文字宽度（排版前先量） |

## 镜头级组件（shotlib.js）

| 函数 | 用途 |
|---|---|
| `introCard({quote, source, en, line, to, lead, tail, rig, update, cam, accent, chap, font, fs})` | **可选开场引言卡（仅按需使用时放第 1 镜）**：引言正文 + 出处（可带英文行）；默认 `trans: 'cut'`、负延迟入场，首帧就是亮的且在动；`chap` 是进度条第 1 段「开篇」的标签（默认就是 `'开篇'`，不要改成别的名字）；`font` 默认楷体 `F.kai` |
| `chapterCard({no, title, en, sub, line, to, lead, tail, accent, tagColor, subColor, font, name})` | 章节卡（默认青绿；固定带 `card: true` 供配乐识别留白；默认镜头名 `章节卡·标题` **不切进度条段**；只有显式传 `name:'章N·…'` 并配 `chap` 才作为段起点；`font` 默认衬线，可换 `F.brush` / `F.hand`） |
| `dataCard(g, x, y, w, h, {a, k, v, u, color, accent, fs, f})` | 数据卡片（`f` 传给大数字） |
| `floorText(g, s, x, y, {fs, a, c0, c1, glow, skew, sy, f})` | 贴地透视巨字（`f` 默认 `F.num`，可换 `F.brush` / `F.hand`） |
| `setBar(barObj, H)` | 把立体柱升到 H 高 |
| `ptSetup(rig, {eng, p1, p3, bat, clutch, t, roll, flow})` | 装配动力总成并开关能量流 |
| `kicker(g, s, {x, y, fs, color, a})` | 左上角小标：强调色竖条 + 一行字（这条讲什么） |
| `note(g, s, {y, fs, a})` | 右上角口径脚注：数字从哪来、按什么口径算 |
| `titleCard(g, lt, title, sub, {x, y, fs, d, out, accent, f})` | 标题卡：白底 + 强调条 + 标题 + 副标题，宽度按文字自适应（`f` 给标题换展示字体） |
| `stat(g, x, y, val, unit, {k, kfs, fs, color, ucolor, us, a, f})` | 大数字：上方小标题 + 大数字 + 单位（`f` 传给大数字） |
| `hbar(g, x, y, w, h, p, {color, track, a})` | 横向对比条：底槽 + 填充 |
| `ring(g, cx, cy, r, p, {color, track, lw, a})` | 环形进度 |
| `dotGrid(g, x, y, cols, rows, gap, r, fn)` | 点阵：`fn(i)` 返回颜色，`null` 不画 |
| `shield(g, cx, cy, s, {color, check, a})` | 盾牌（安全 / 防护） |
| `badge(g, x, y, s, {color, r, fs, a, f})` | 对勾徽章：圆 + 勾 + 文字（`f` 可换展示字体） |
| `camMove(a0, a1, el, tgt, z0, z1, pan)` | 常用机位函数：方位角缓动 + 推近，并把模型上移到字幕安全区中心 |
| `show(objs, v)` | 把一个或一组部件整体显示 / 隐藏（纯函数，每帧重设） |
| `arrow2d(g, x0, y0, x1, y1, o)` | **2D 平面直箭头（方向/受力/推拉统一用这个，禁用 3D 圆锥圆柱箭头）**：白衬底描边 + 彩线圆头 + 实心三角头；`o={col,lw,a,head,double,dash,label,labelPos:[x,y],bg,tc,fs}`，`double:true` 画双头、`dash:[8,6]` 画虚线 |
| `doubleArrow2d(g, x0, y0, x1, y1, o)` | `arrow2d` 的双头快捷调用（上下跳动、往复推拉） |
| `arcArrow2d(g, cx, cy, rx, ry, a0, a1, o)` | **2D 平面弯箭头**（转动自由度、横梁扭转）：屏幕椭圆弧 `a0→a1`（弧度，y 向下为正）+ 末端切向实心箭头；`o={col,lw,a,label,labelPos,labelR}` |
| `extendDraw(s, extraFn)` | 包装已有镜头 `s`：先执行原 `draw(g, lt, dur, t)`，再叠加 `extraFn(g, lt, dur, t)`，用来给复用旧镜头补 2D 箭头而不改原函数 |

2D 叠加层的版式约定：**左上 = `kicker`（这条讲什么），右上 = `note`（口径），左栏 = `titleCard` / `stat` / 卡片**，所有文字都落在白底上或画面留白处，不压模型。`camMove` 返回值直接赋给镜头的 `cam`。

**2D 平面箭头用法（替代一切 3D 指示箭头）**：
```js
// 在 draw(g, lt, dur, t) 中调用；坐标用 project(x,y,z) / projObj(obj) 从模型真实锚点投影
const p = projObj(ln.userData.body);
arrow2d(g, p.x - 180, p.y - 40, p.x - 30, p.y, { col: C.blue, label: '多出的第 4 根', labelPos: [p.x - 190, p.y - 80], a: P(lt, 0.2) });
doubleArrow2d(g, wp.x + 220, wp.y - 80, wp.x + 220, wp.y + 60, { col: C.teal, label: '只放行上下跳', labelPos: [wp.x + 320, wp.y - 10] });
arcArrow2d(g, 1310, 430, 90, 70, -0.4, Math.PI * 1.25, { col: C.red, label: '横梁自己扭转' });
```
注意：箭头线画在空白处指向模型，不横穿轮胎；标签若画在卡片附近，放在 `panel()` 之后画以免被白卡盖住；底部字幕胶囊顶边约 `y=830`，标签不要低于 `y≈800`。

## 缓动

```js
E = { lin, in, out, out5, io, back, expo }
P(lt, delay, dur = 0.55, ease = E.out)        // 入场进度 0→1
PIN(lt, delay, dur, out, hold)                // 入场后保持再退场
```

常用节奏：标签 `P(lt, 0.1, 0.4)`；标题 `P(lt, 0.28, 0.5, E.out5)`；柱子 `P(lt, 0.15, 0.7, E.back)`；大数字 `countUp(lt, 0.4, 1.0, 0, 66)`。同一镜头内的元素按 0.2–0.5 秒错开，不要同时出现。

## 章节进度条

由镜头名自动推导：名字匹配 `章\d+·标题` 的镜头各算一段，第 0 段是开头那一段。**不要手写章节时间表**（上一版手写导致标签整体错位一位）。

标签写的是**这一段具体讲的对象/类型名**（硬规则 17），第 1 段固定「开篇」：

1. 第 1 镜写 `chap: '开篇'`（第 1 段从 `t=0` 开始）。
2. 每个内容段的**第一镜**写 `name: '章1·麦弗逊', chap: '麦弗逊', line: 该段第一句索引, lead: 0`（数字 `1,2,3…` 递增）。这样段起点精确等于该段第一句的 `marks[line].t0`，进度条、口播、画面同步切到「麦弗逊」。
3. 非段起点镜头不要带 `章N·` 前缀；`chapterCard()` 默认镜头名是 `章节卡·标题`（不带数字前缀）且带 `card: true`，只当画面卡片、不切进度条，配乐也不会误判静音区间。
4. 标签控制 2–5 字、段像素宽 ≥ `字数*26+30`。没写 `chap` 时引擎会退回自动提炼首句，**正式片禁止依赖自动提炼**（容易又长又偏）。改完跑 `node dump_shots.js` 看实画标签与字号（有缩字/截断退出码 1）。

版式：底部 84px 白底、18px 粗圆头条、标签 26px（放不下先缩到 16 再截断）；当前段加粗并带白描边圆点。字幕胶囊固定在 `H-250`（底边 `H-132`，离进度条顶边留 48px）。

第 0 段的名字写在 `engine.js` 的 `deriveChapters()` 里。进度条烧在每一帧里，改这个名字要重做全部画面：整片重渲，或只重画底部进度条再重新编码。

## 对外接口

- `window.__ready` — Promise，页面就绪后返回 `{total, shots, lines, shotTimes}`
- `window.__seek(t)` — 定位到 t 秒并画一帧
- `window.__grab(t, q)` — 定位并返回 JPEG dataURL（渲染器用）

## 命令

```bash
node make_audio.js                 # 配音 + 时间轴（改了台词必跑）
node grab.js --t 3,12.5 --out _chk # 抓指定时刻的帧
node sheet.js --out _chk/shots     # 每个镜头抓一帧并拼联系表
node dump_shots.js                 # 导出 shots.json（音效用）
node audio.js                      # 配乐 + 音效 + 与配音混音 → audio/mix.wav
node render.js --gl 2 --out "成片.mp4"   # 全片渲染（后台跑；显卡模式默认 1 进程）
node render.js --seconds 10 --out "_chk/smoke.mp4"  # 只渲染前 10 秒验证管线
node cover.js --name "选题名" --gl 2   # 出两张封面：横版 4:3(1440×1080) + 竖版 3:4(1080×1440)
node cover.js --only h          # 只出横版（v 只出竖版）
```

`--gl 2` 让 3D 层按 2× 渲染再缩回 1080p（`grab.js` / `sheet.js` / `render.js` / `cover.js` 都认），边缘更干净，耗时约翻倍。正式渲染和封面都加上；抓帧看版式时可以不加。

WebGL 默认走显卡硬件加速：单进程约 70ms/帧（`--gl 2`），CPU 约三成。没有显卡时自动回退软件光栅（约 1.3s/帧，`render.js` 默认 4 进程）；`ISO3D_RENDER=sw node render.js ...` 可强制软件光栅。`render.js` 开头会打印实际用的渲染器。
