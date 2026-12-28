# iso3d-explainer-video

把一个知识 / 科普选题做成**明亮等距 3D 白模风格**横屏讲解视频的 Agent Skill（兼容 WorkBuddy、Claude Code 等支持 `SKILL.md` 的 Agent 环境，也可按本文命令在终端手动跑流水线）。

画面全部由 **three.js 代码实时绘制**——不用任何位图素材、不用 AI 生视频，白色圆角模型 + 浅色地面 + 软阴影 + 少量强调色，每个数字都配动作。成片为 **1920×1080 / 30fps MP4**，配纯中文单行字幕、底部章节进度条、豆包客户端内置原生语音配音（默认 C 人设快版+锚点，非豆包环境兜底 Edge TTS）和代码合成的配乐音效，并附带抖音横版 4:3 与竖版 3:4 两张封面。

---

## 核心特性

- **纯代码 3D 动画**：three.js 模型 + 2D Canvas 叠加卡片 / 曲线 / 箭头 / 思维导图，逐帧可控、可复用、可机检。
- **按真实配音排时间轴**：默认用豆包客户端内置原生语音（`audio_to_audio_plus` + C 小样锚点、语速比参考快约 15%）逐句生成并拼正式音轨（非豆包环境兜底 `make_audio.js` Edge TTS），按实测句长排时间轴，镜头按句序号 `line` + 句内偏移 `lead` 动态绑定，插句或改稿重配后全片镜头自动对时不错位。
- **ELI5 科普方法论**：先现象 / 生活类比再报术语、禁循环定义、因果链不跳步、不哄小孩腔；三阶段确认门（口播稿+标题 → 分镜表 → 做视频）防止一口气跑偏。
- **防同质化结构库**：骨架、开篇三拍、视觉母题逐期轮换（片尾按核心结论/总结图自然收束）；第 1 镜默认 2–3 秒强动作英雄镜头直接开场。
- **多层机检闭环**：
  - 口播稿去 AI 味与禁用句式检查（含严禁「看到最后 / 别划走」式留人预告）；
  - TTS 多音字锁音与读音机检 + **全稿声学级体检**（WordBoundary + PCM 能量抓吞字和词内硬切停顿）；
  - 字幕超宽 / 进度条截断机检；
  - **像素级 2D 遮挡 3D 模型机检**；
  - 抓帧联系表与正片实帧人工复核、成片抽帧核验。
- **内置资产补丁与车模库**：参数化曲面放样车模（理想 L9 家用大 SUV、帕拉梅拉快背轿车、通用 SUV）、悬架模型升级补丁与幂等修复脚本。

---

## 环境要求

| 依赖 | 要求 | 说明 |
|---|---|---|
| Node.js | **≥ 22** | 运行全部流水线与机检脚本 |
| Chrome 或 Edge | 桌面版即可 | 无头浏览器走 CDP 渲染；非默认安装路径设环境变量 `CHROME` 指定 exe 路径 |
| ffmpeg + ffprobe | 已加入 `PATH` | 视频编码拼接、音频解码与混音 |
| 网络 / 豆包会话 | 合成配音时可用 | 默认在豆包会话内用内置原生语音 `audio_to_audio_plus` 生成，下载返回的短链音频；非豆包环境才联网调用微软 Edge TTS（`msedge-tts`） |
| GPU | 可选 | 默认使用显卡硬件 WebGL（Intel 核显即可）；无显卡自动回退软件光栅（`ISO3D_RENDER=sw` 可强制软件） |

模板工程唯一 npm 依赖 `msedge-tts` 仅供兜底 Edge 路径使用（默认豆包原生配音脚本零 npm 依赖，只需本机 ffmpeg/ffprobe 与 curl）。首次起新工程后在工程目录执行 `npm install`（或由 Agent 自动安装）。**字体只用操作系统字体，Skill 不捆绑任何第三方 TTF 字体包**（封面固定系统粗宋体 `F.serif`，正片字幕正文固定 `F.sans`）。

---

## 安装为 Agent Skill

把整个仓库目录放到对应 Agent 的用户级 skills 目录下：

- **WorkBuddy**：`C:\Users\<你>\.workbuddy\skills\iso3d-explainer-video\`
- **Claude Code / 其他**：对应 skills 目录（如 `~/.claude/skills/iso3d-explainer-video/`）

确保 `SKILL.md` 位于该目录根部。之后在对话里直接说「按等距 3D 白模风格做一期 XX 科普视频」即可触发；Agent 会先加载 `SKILL.md` 并按其中的三阶段确认门推进。

---

## 快速开始（工程流水线）

```bash
# 0. 从模板建新工程（不会覆盖目标目录已有文件）
node "<skill>/scripts/new_project.js" --dir "D:/knowledge_video/我的选题_v1" --title "我的选题"

cd "D:/knowledge_video/我的选题_v1"
npm install
```

随后按阶段推进（括号内为该步主要产物）：

1. **阶段一：写内部口播草稿 `script.js` 过双机检 → 首交一份纯文本口播稿 `.txt` + 标题备选**，**停下来等用户确认**：
   ```bash
   node "<skill>/scripts/lint_script.js" script.js
   node "<skill>/scripts/lint_tts.js" script.js
   node "<skill>/scripts/export_plain_script.js" script.js "D:/knowledge_video/审阅目录/第X期_纯文本口播稿.txt" --title "本期标题"
   ```
   交给用户的 `.txt` 只含标题、【】分段名（不口播）和编号纯口播句（只取 `zh`），**不带 `say` 锁音字、英文 `en`、参数表或来源表**；3 条标题备选、口诀/母题/引言卡决策、结构指纹和 `en`/`say`/机检/来源等技术信息放对话正文或另存的配套审阅 md。用户改 txt 句号后同步草稿、重跑双机检再导出新 txt。
2. **阶段二：跑配音实测句长，出分镜脚本（分镜表 + 进度条分段表）**，**等用户确认后才写 `shots.js` 代码**：

   默认豆包原生语音（豆包会话内先按 `SKILL.md` §4A 调 `audio_to_audio_plus` 生成并把 URL 存成 map JSON，然后入库拼装）：

   ```bash
   node "<skill>/scripts/doubao_tts_ingest.js" . map_11_20.json --tag fast   # 分批下载缓存
   node "<skill>/scripts/doubao_tts_assemble.js" . --tag fast --gap 0.12 --pad 0.40  # 拼整轨+写时间轴+自动双机检
   ```

   非豆包环境或内置语音不可用时用 Edge TTS 兜底：

   ```bash
   node make_audio.js                 # 首次或改稿后合成；未传参时自动沿用上次 timeline.json 的语速等参数
   # 如需显式指定本片语速与句间停顿：
   # node make_audio.js --rate "+16%" --gap 0.14
   ```
3. **阶段三：写 `shots.js` → 机检 → 抓帧看图 → 混音 → 试渲 → 全片渲染 → 封面**：
   ```bash
   node "<skill>/scripts/lint_tts.js" script.js
   node dump_shots.js                                   # 导出 shots.json + 字幕宽度/进度条排版机检
   node sheet.js --frac 0.62                            # 每镜抓一帧拼联系表到 _chk/shots/（必须打开看）
   # node grab.js --t 12.5,48 --out _chk                 # 抓指定秒数的高清单帧排查细节
   node "<skill>/scripts/check_occlusion.js" .          # 全片像素级遮挡机检（exit 0 才算过）
   node audio.js                                        # 默认赛博低音 Phonk（硬规则31）生成 bgm.wav 并混出 audio/mix.wav
   # node audio.js --preview 67.2 20 prev.mp3           # 换配乐时只出指定秒数带人声试听 MP3，不动正片 mix.wav
   node render.js --seconds 3 --out _chk/test.mp4       # 先试渲 3 秒验证 WebGL 管线
   node render.js --workers 4 --out 成片.mp4            # 正式全片渲染（多进程分段 + 拼接 + 混入 mix.wav）
   node cover.js --name 我的选题                        # 出抖音封面_横版4x3.jpg 与 封面_竖版3x4.jpg
   node cover.js --name 我的选题 --only b --gl 2         # 哔哩哔哩封面：16:9 纯中文（封面_B站16x9.jpg）
   node cover.js --name 我的选题 --only w --gl 2         # YouTube 封面：16:9 中英双语同屏（封面_YouTube16x9.jpg）
   # 用户要 YouTube 字幕时：先写 _chk/youtube_subs.json（固定 zh-TW/en/fr/de/ja/ko/es/ru/ar 9 语种逐句译文），再在工程根目录：
   node "$S/scripts/export_youtube_subs.js" .           # 生成 多语言字幕/字幕_<code>.srt × 9 + YouTube上传说明.md（机检到 exit 0）
   ```

如需全稿声学级 TTS 体检（**仅 Edge TTS 配音适用**；豆包原生配音不要跑此项，由 `doubao_tts_assemble.js` 检查与人工抽听替代）：

```bash
node "<skill>/scripts/audit_tts.js" .
```

导出抖音「智能章节」后台对照表（时间点 + 语义标题 + 简介；在工程根目录写 `douyin_chapters.json`：`[{"line":1,"title":"引言","desc":"…"}]`，`line` 绑定句序号自动取实测 `t0`，重配后重跑即刷新时间）：

```bash
node "<skill>/scripts/export_douyin_chapters.js" .   # → 抖音章节.md + 抖音章节.txt（不是字幕 SRT）；工程根有 deliver_prefix.txt（如「第2期_减振软硬篇_」）时输出带前缀的 <前缀>抖音章节.md/.txt（硬规则 30）
```

如需 YouTube 中英外挂字幕（默认画面只烧纯中文单行字幕，**不自动生成 SRT 交付件**，按需手动导出）：

```bash
node "<skill>/scripts/export_srt.js"            # 生成 字幕_zh-CN.srt 与 字幕_en.srt
node "<skill>/scripts/export_srt.js" --only zh  # 只导出中文字幕
```

---

## 机检与补丁脚本一览

| 脚本 | 作用 | 退出码 |
|---|---|---|
| `scripts/lint_script.js [script.js]` | 拦截 AI 味套话、装嫩腔、「看到最后/别划走」式留人预告、机械排比；提示循环定义/术语扎堆 | 0 过 / 1 违规 / 2 文件错 |
| `scripts/lint_tts.js [script.js]` | 多音字 `say` 同音锁字、禁阿拉伯数字与连写英文大写缩写（含小写的自然英文单词允许按词读，不拆字母）；年份后空格防「二→两」变调、问号不许改逗号防吞尾字、`拆，减振` 防误并词 | 0 / 1 / 2 |
| `scripts/audit_tts.js <工程目录>` | 声学级全稿体检：开启 TTS WordBoundary + 20ms 滑窗 RMS，抓「无标点词内缝隙 >0.12s」和「实词能量低于邻字 28% 疑似吞字」（自动排除轻声助词），报告写 `_chk/tts_precise_audit.json` | 0 / 1 / 2 |
| `scripts/check_occlusion.js [dir]` | 差分法取 3D 模型像素掩码 × 离屏 2D 不透明像素，统计总遮挡率、字幕带遮挡、连片遮挡格与质心窗口遮挡；`card:true`、无 rig 或显式 `allowOverlayOnModel:true` 豁免 | 0 / 1 / 2 |
| `scripts/new_project.js --dir <dir>` | 从 `assets/template` 幂等复制新工程并改写页面标题，自动拷入 `assets/parts/` 精修模块并预接各 HTML `<script>` | 0 / 1 |
| `scripts/patch_susp_v2.js <工程目录或rigs.js>` | 悬架与车型模型 v2 补丁：注入曲面放样车模与 `carsRow` 多车组件、去轮下黄垫块、去气囊顶部大平板与跨件连板（末尾自动调用 `patch_pump_clean`） | 幂等 |
| `scripts/patch_air_unit.js <工程目录或rigs.js>` | 轮胎升级圆润样条胎体 + `showPump` 气泵显隐控制 + `bare` 纯零件模式（末尾自动调用 `patch_pump_clean`） | 幂等 |
| `scripts/patch_pump_clean.js <工程目录或rigs.js>` | **气泵四禁**：不落地、下面无任何托板/底板、周围无任何支架/门架、不摆在车轮旁——固定在气囊右前侧带自带橡胶减振脚垫，短管连下活塞 | 幂等 |

模板工程内常用脚本（`assets/template/` 根目录）：`make_audio.js`（TTS 与时间轴）、`dump_shots.js`（导出分镜时间+排版机检）、`sheet.js`（全镜联系表）、`grab.js`（定点抓帧）、`audio.js`（配乐与混音）、`render.js`（多进程逐帧渲染）、`cover.js`（封面任务 `--only h/v/b/w`：默认 h+v 抖音，b=B站 16:9 纯中文、w=YouTube 16:9 中英）、`cover_h_shots.js` / `cover_v_shots.js` / `cover_w_shots.js`（封面分镜配置）、`rigs.js`（3D 资产库）、`shotlib.js`（2D 绘图组件库）。

---

## 目录结构

```text
iso3d-explainer-video/
├── SKILL.md                       # Skill 主入口（硬规则 27 条、三阶段流程、命令速查）
├── README.md                      # 本说明文档
├── references/                    # 深入参考文档（写稿/搭镜头前按需阅读）
│   ├── hook-and-retention.md      # 留存逻辑、开篇钩子、ELI5 讲法、口诀决策
│   ├── structure-variety.md       # 骨架 / 开篇 / 结尾 / 母题轮换库，防期期套同一模具
│   ├── style.md                   # 视觉风格、配色、材质、版式规范
│   ├── api.md                     # three.js / Canvas 辅助函数与 rig 接口参考
│   ├── rigs.md                    # 内置 3D 模型库说明
│   └── pitfalls.md                # 历次返修踩坑复盘（车模放样、TTS、硬切、气泵四禁等）
├── scripts/                       # 建工程、静态机检、声学体检、遮挡机检、字幕导出、模型补丁
└── assets/
    ├── template/                  # 新工程模板（含 engine.js、shots.js、rigs.js 等，无外部字体包）
    ├── parts/                     # PBR 精修零件库与已验收机械总成包（摩托后减/CDC 半剖，硬规则 29 默认精修标准）
    ├── voice/                     # 默认豆包原生配音 C 小样音色锚点与配置
    └── patches/                   # 幂等补丁用的模型代码块（车模、多车队列、2D 类比图标等）
```

---

## 常见坑（务必先看）

1. **`make_audio.js` 只出人声和 `timeline`，不出混音**：改完配音或镜头后必须接着跑 `node dump_shots.js` → 更新 `audio/sfx.json` 硬切音效时间点 → `node audio.js`，否则渲染器读到的 `audio/mix.wav` 还是旧混音。
2. **不要随便改语速参数裸跑**：工程与模板 `make_audio.js` 已改为未传 `--rate/--gap` 时默认沿用 `audio/timeline.json` 中的上次参数，防止默认 `+4%` 把原本 `+16%` 的整片配音全部慢速重配。重配后留意「新合成 N，命中缓存 M」是否符合预期。
3. **Windows 下 Node 脚本路径写盘符形式**：调用 `node` 时传 `D:/...` 绝对路径，不要传 Git Bash 风格的 `/d/...`（会被 Windows Node 解析成 `d:\d\...` 直接报 ENOENT）。
4. **形状对位硬切的相机与锚点是锁死的**：例如打气升高↔放气降低、阀开↔阀关、气囊切腔阀↔减振器阻尼阀三处硬切，修改镜头机位或模型位置前先确认不碰锁定常量与 `MAG_*` 圆框参数。
5. **抓帧和机检都必须真看**：`lint`、`check_occlusion` 只能兜住机械红线，画面美不美、像不像目标车型、标签压没压字，必须打开 `sheet.js` 联系表和 `grab.js` 实帧图片亲眼确认。
6. **气泵与展示件四禁**：不落地、底下不垫任何板、周围不打任何架子、不放在车轮旁边；车轮下严禁垫黄色垫块，两个独立零件之间严禁用白板横跨硬连。统一用 `scripts/patch_pump_clean.js` 与 `patch_susp_v2.js` 保证。

---

## 许可说明

- 本仓库只包含代码与文档，**不分发任何第三方字体文件**；渲染使用操作系统自带字体（微软雅黑、宋体、楷体，或 Linux 下 Noto Sans/Serif CJK 回退字体）。
- 配音使用微软 Edge 在线语音服务（`zh-CN-YunyangNeural` 等），公开发布成片时请自行确认平台对合成语音的标识要求。
