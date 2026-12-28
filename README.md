# iso3d-explainer-video

把一个知识 / 科普选题做成**明亮等距 3D 风格**横屏讲解视频的 Agent Skill。设计为**跨 Agent 宿主兼容**（豆包、WorkBuddy、Trae CN、千问办公 QwenWorkCN、Qoder、Claude Code 等支持 `SKILL.md` 的 Agent 环境；也可按本文命令在终端手动跑流水线）。

画面全部由 **three.js 代码实时绘制**——不用任何位图素材、不用 AI 生视频：**浅色地面与背景统一 + 白卡信息版式 + 主角机械 PBR 精修与分件车模（陪衬可用干净白模）** + 软阴影与语义强调色，每个数字都配动作。成片为 **1920×1080 / 30fps MP4**，配纯中文单行字幕（胶囊 `y=876–950`，`en` 底稿保留供按需 YouTube 字幕）、底部章节进度条、豆包客户端内置原生语音配音（默认 C 人设快版+锚点，非豆包宿主自动兜底 Edge TTS）和代码合成的赛博低音 Phonk 配乐，并附带抖音横版 4:3 与竖版 3:4 两张封面。

---

## 核心特性

- **纯代码 3D 动画**：three.js 模型 + 2D Canvas 叠加卡片 / 曲线 / 2D 平面箭头 / 思维导图，逐帧可控、可复用、可机检。
- **按真实配音排时间轴**：默认用豆包客户端内置原生语音（`audio_to_audio_plus` + C 小样锚点、语速比参考快约 15%）逐句生成并拼正式音轨（非豆包宿主兜底 `make_audio.js` Edge TTS），先过配音音轨专检定音，再按实测句长 `timeline.json` 排分镜，镜头按句序号 `line` + 句内偏移 `lead` 动态绑定。
- **ELI5 科普方法论 + 三阶段用户确认门 + 独立审查矩阵（硬规则 32/33）**：
  - **三阶段用户确认门不跳步**：① 阶段一（文案审查 Agent 过审后）首交**纯文本口播稿 `.txt`**（只含标题/分段/编号句，不带 `say`/`en`）+ 3 条标题备选 → ② 阶段二正式配音 + **配音音轨专检** → 排分镜表与抖音章节 → 分镜审查 2A 过审后交用户确认分镜 → ③ 阶段三模型专检、写 `shots.js` 并过 2B 代码复核与机检 → 渲染 + 出封面 → **成片画面审查 Agent 把全镜 MP4 抽帧与全部封面一起看图审到清零** → 交付。
  - **统一审查矩阵（三道主审查 + 两道前置资产专检）**：主审查为文案 / 分镜（2A+2B）/ 成片画面；前置资产专检为**配音审查 Agent**（查读错字、吞字多字、异常停顿）与**「3D 模型独立审查 Agent」**（统一审查车模、机械零件与总成、其他各类建模，不再另设平行「车模审查」岗位）。
  - **跨宿主派独立 Agent**：不绑死豆包工具，按宿主能力四档降级适配（宿主原生子代理工具 → 独立 LLM CLI 子进程 → 新开独立会话 → 显式声明的同上下文对抗降级）；配音 ASR 机检支持 `mediakit-cli`、`--asr-json`（自带转写工具结果）、`--asr-cmd`（Whisper/FunASR 等）与纯 PCM 降级。
- **防未知新故障四机制 + 硬规则编号封顶 33**：不靠无限新增「不要 XX」硬规则，而用**普适不变量**（凡物必有来由、光影随物理位置走、连接与流路不断不穿、主次数量尺度诚实）+ **先盲述后对照**差集看图 + **组合装配态样张审查与基准回归** + **故障图鉴（`references/visual-failure-atlas.md`）承接新病例**。硬规则 1–33 编号固定（17 与 28 已合并、28 留指引），不再新增 34+ 编号。
- **防同质化结构库**：骨架、叙事母题、视觉构图母题逐期轮换（三者都与上期不同；片尾按核心结论/总结图自然收束）；第 1 镜默认 2–3 秒强动作英雄镜头直接开场，引言卡与口诀按需、默认不设。
- **多层机检闭环**：口播稿去 AI 味与禁用句式（`lint_script.js`）；TTS `say` 多音字锁音（`lint_tts.js`）；配音音轨全局对齐+声学扫描（`audit_doubao_voice.js`；Edge 专用 `audit_tts.js` 仅限 Edge 配音）；字幕超宽 / 进度条截断（`dump_shots.js`）；像素级 2D 遮挡 3D 机检（`check_occlusion.js`）。
- **PBR 精修机械库 + 钣金分件车模规范（硬规则 29 / 33）**：机械总成复用 `assets/parts/`（真壁厚三材质半剖、真通孔活塞+叠片阀、变螺距弹簧）；点名主角车按**钣金分件法**建模（独立机盖/翼子板/车顶曲面、独立弧面玻璃+胶条、内凹格栅立体灯腔、齐轮眉轮毂与外后视镜、按动力类型挂牌），严禁旧「整张放样皮+贴片玻璃灯」粗壳（`makeCarBody` 仅限极远景白模兼容，旧 `patch_susp_v2.js` 与粗壳补丁已移入 `legacy/` 禁用）。车模正本统一入库 `assets/cars/` 根目录（当前已建目录与 `README.md` 规范，**根目录暂无不免检车型正本**：第 2 期 6 款车虽过 3D 审查 P0/P1=0，但用户判定「仍粗糙不过关」仅过渡放行本期，已归档于 `assets/cars/ep2_transitional_unverified/` 不作免检复用；后续点名整车须提升曲面/车壳像真度并重新过用户实车对比终验后才入根目录）。
- **默认 BGM 固定赛博低音 Phonk（硬规则 31）**：BPM 100 D 小调 808 滑音低音 + 牛铃 + trap 鼓组，人声 ducking 避让；换曲风先出「同一段人声 × 候选曲风」小样试听。

---

## 环境要求

| 依赖 | 要求 | 说明 |
|---|---|---|
| Node.js | **≥ 22** | 运行全部流水线与机检脚本 |
| Chrome 或 Edge | 桌面版即可 | 无头浏览器走 CDP 渲染；非默认安装路径设环境变量 `CHROME` 指定 exe 路径 |
| ffmpeg + ffprobe | 已加入 `PATH` | 视频编码拼接、音频解码与混音 |
| 网络 / 豆包会话 | 合成配音时可用 | 默认在豆包会话内用内置原生语音 `audio_to_audio_plus` 生成；**非豆包环境**自动用微软 Edge TTS（`msedge-tts`）兜底 |
| ASR 转写（可选） | 配音错字核验用 | 豆包环境有 `mediakit-cli` 时 `audit_doubao_voice.js` 自动调用；其他宿主可用 `--asr-json` 传自家转写结果或 `--asr-cmd` 接本地识别命令；都没有则降级纯 PCM 停顿扫描（报告会如实标注未做文字级听写核验） |
| GPU | 可选 | 默认使用显卡硬件 WebGL；无显卡自动回退软件光栅（`ISO3D_RENDER=sw` 可强制软件） |

模板工程唯一 npm 依赖 `msedge-tts` 仅供兜底 Edge 路径使用（默认豆包原生配音脚本零 npm 依赖，只需本机 ffmpeg/ffprobe）。**字体只用操作系统字体，Skill 不捆绑任何第三方 TTF 字体包**（封面固定系统粗宋体 `F.serif`，正片字幕正文固定 `F.sans`）。

---

## 安装为 Agent Skill

把整个仓库目录放到对应 Agent 的用户级 skills 目录下：

- **通用个人技能目录（Qoder 等会读取）**：`C:\Users\<你>\.agents\skills\iso3d-explainer-video\`
- **WorkBuddy**：`C:\Users\<你>\.workbuddy\skills\iso3d-explainer-video\`
- **Trae CN**：`C:\Users\<你>\.trae-cn\skills\iso3d-explainer-video\`
- **千问办公（QwenWorkCN）**：新版身份隔离个人目录 `C:\Users\<你>\.qwenworkcn\v2\1\identities\<身份ID>\skills\iso3d-explainer-video\`（顶层 `.qwenworkcn\skills` 只被当设备内置技能目录扫，个人技能放那里加载不出来）
- **豆包 / Claude Code / 其他**：豆包读取其技能扫描目录或通用目录（同步前先核实目标机实际加载目录，不要往未加载的路径乱建）；Claude Code 为 `~/.claude/skills/iso3d-explainer-video/`。

跨工具同步时**拷完整目录（含 `SKILL.md`、`README.md`、`references/`、`scripts/`、`assets/`）并核对文件哈希一致**，不要只拷 `SKILL.md`；移到 `legacy/` 的旧文件在同步副本的旧位置也要同步删除。修改硬规则/流程/默认资产时必须同步核对 `README.md`。

---

## 快速开始（工程流水线）

```bash
# 0. 从模板建新工程（不会覆盖目标目录已有文件；--ep/--topic 写入 deliver_prefix.txt）
node "<skill>/scripts/new_project.js" --dir "D:/knowledge_video/我的选题_v1" --title "我的选题" --ep 2 --topic "系列短名"
cd "D:/knowledge_video/我的选题_v1"
npm install
```

随后按阶段推进（每道交给用户看的产物前先过对应独立审查 Agent）：

1. **阶段一：写内部口播草稿 `script.js` 过双机检 → 派「文案审查 Agent」审通顺/突兀句/联网核数据/片尾并改到 P0/P1 清零 → 首交一份纯文本口播稿 `.txt` + 标题备选**，**停下来等用户确认**：
   ```bash
   node "<skill>/scripts/lint_script.js" script.js
   node "<skill>/scripts/lint_tts.js" script.js
   node "<skill>/scripts/export_plain_script.js" script.js "D:/knowledge_video/审阅目录/第X期_纯文本口播稿.txt" --title "本期标题"
   ```
   `.txt` 只含标题、【】分段名（不口播）和编号纯口播句（只取 `zh`）；3 条标题备选、口诀/母题/引言决策、结构指纹和 `en`/`say`/机检/来源表放对话正文或另存的配套技术审阅 md。用户改 txt 句号后同步草稿、重跑双机检再导出新 txt。用户确认前不建正式工程、不正式配音。
2. **阶段二：用户确认口播稿后正式配音 → 配音音轨专检定音 → 按实测 `marks` 出分镜表（含进度条分段表+抖音章节表同一批切点）→ 派「分镜审查 Agent」2A 审表过审**，**等用户确认分镜后才进入阶段三写代码**：

   默认豆包原生语音（豆包会话内先按 `SKILL.md` §4A 调 `audio_to_audio_plus` 生成并把 URL 存成 map JSON，然后入库拼装）：

   ```bash
   node "<skill>/scripts/doubao_tts_ingest.js" . map_11_20.json --tag fast   # 分批下载缓存（键按 say 哈希）
   node "<skill>/scripts/doubao_tts_assemble.js" . --tag fast --gap 0.12 --pad 0.40  # 拼整轨+写时间轴+自动双机检
   node "<skill>/scripts/audit_doubao_voice.js" .   # 音轨专检机检：ASR 全局对齐+PCM 停顿/语速扫描+导出嫌疑句 MP3
   # 非豆包宿主可加 --asr-json <转写.json> 或 --asr-cmd "命令 {input} {output}"；随后派「配音审查 Agent」审报告与嫌疑片段
   ```

   非豆包宿主或内置语音不可用时用 Edge TTS 兜底：

   ```bash
   node make_audio.js --rate +16% --gap 0.14      # 或显式沿用上次参数；未传参时默认沿用上次 timeline 参数
   node "<skill>/scripts/audit_tts.js" .           # Edge 专用声学体检（豆包原生配音禁跑此项）
   node "<skill>/scripts/audit_doubao_voice.js" .  # Edge 配音同样建议过 PCM 停顿扫描+配音独立审查
   ```

   配音专检有 P0/P1 问题时单句重配（`doubao_tts_ingest.js --force`）→ 重跑 `doubao_tts_assemble.js` → 重跑 `audit_doubao_voice.js` 复审至清零定音。**定音后**排分镜表，写 `douyin_chapters.json`（首条固定 `{"line":1,"title":"开篇","desc":"…"}`）并导出抖音章节：

   ```bash
   node "<skill>/scripts/export_douyin_chapters.js" .   # → <前缀>抖音章节.md/.txt（有 deliver_prefix.txt 自动加前缀）
   ```

3. **阶段三：用户确认分镜后 → 新建/大改模型（含新拼组合 rig）出纯模型/组合态样张过「3D 模型独立审查 Agent」（全新整车与全新核心主总成加用户样张终验，通过后入库 `assets/cars/` 或 `assets/parts/`，硬规则 33）→ 写 `shots.js`（`lead` 与 `cam` 按实测与新模型包围盒定）→ 机检/遮挡机检 → 2B 代码落盘复核 → 混音 → 试渲与全片渲染 → 抓帧自检 → 渲染并生成封面 JPG → 派「成片画面审查 Agent」同时审全镜 MP4 抽帧与全部封面、打回改到清零 → 交付用户（后续单独改封面也须复审封面）**：
   ```bash
   node "<skill>/scripts/lint_tts.js" script.js
   node dump_shots.js                                   # 导出 shots.json + 字幕宽度/进度条排版机检（须 exit 0）
   node sheet.js --frac 0.62                            # 每镜抓一帧拼联系表到 _chk/shots/（必须打开看）
   # node grab.js --t 0.05,0.6,12.5 --out _chk          # 首帧对比与指定秒数高清帧
   node "<skill>/scripts/check_occlusion.js" .          # 全片像素级遮挡机检（exit 0 才算过）
   node audio.js                                        # 默认赛博低音 Phonk 生成 bgm.wav 并混出 audio/mix.wav
   # node audio.js --preview 67.2 20 prev.mp3           # 换配乐只出带人声小样，不动正片 mix.wav
   node render.js --seconds 3 --out _chk/test.mp4       # 先试渲验证 WebGL 管线
   node render.js --gl 2 --workers 2 --out 成片.mp4     # 正式全片渲染（--gl 2 开 2× 超采样；后台跑）
   node cover.js --name 我的选题 --gl 2                 # 抖音封面_横版4x3.jpg 与 封面_竖版3x4.jpg
   node cover.js --name 我的选题 --only b --gl 2        # 哔哩哔哩封面：16:9 纯中文（封面_B站16x9.jpg）
   node cover.js --name 我的选题 --only w --gl 2        # YouTube 封面：16:9 中英双语同屏（封面_YouTube16x9.jpg）
   ```
   注意：封面要在派关卡 ③ 画面审查 Agent **之前**生成好，与全片抽帧一起送独立审查 Agent 按 `references/qa-gates.md` 清单 F-Cover 审（主模型精修辨识度、平台尺寸、粗宋 ≤8 字、与首句不复读等）；不要先审完正片再补封面由主 Agent 自己看一眼交差。

   换配乐不重渲画面：重跑 `audio.js` 后执行 `ffmpeg -i 成片.mp4 -i audio/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest 成片_换BGM.mp4`。

   YouTube 字幕（**默认不导出任何 SRT**）：画面只烧纯中文。仅当用户明确要求「YouTube 字幕 / 多语言字幕 / 要传 YouTube 需要字幕」时，先写 `_chk/youtube_subs.json`（固定 `zh-TW/en/fr/de/ja/ko/es/ru/ar` 9 语种逐句译文），再跑 `node "<skill>/scripts/export_youtube_subs.js" .` 生成 `多语言字幕/字幕_<code>.srt` × 9 与上传说明（`export_srt.js` 仅用户单独点名要中/英 SRT 文件时才跑）。

---

## 机检与补丁脚本一览

| 脚本 | 作用 | 退出码 |
|---|---|---|
| `scripts/lint_script.js [script.js]` | 拦截 AI 味套话、装嫩腔、稻草人狠话、「看到最后/别划走」留人预告；问句第 2 句未短答、有 timeline 时准话超 4.2s（`S[0].hookWaive` 可显式豁免） | 0 过 / 1 违规 / 2 文件错 |
| `scripts/lint_tts.js [script.js]` | 多音字 `say` 同音锁字、禁阿拉伯数字与连写大写缩写（英文全称与 `Pro` 等含小写单词保留整词不拆字母）；年份后空格防「二→两」、`say` 问号数不减防吞尾字、`拆，减振` 防误并词 | 0 / 1 / 2 |
| `scripts/export_plain_script.js <script.js> <out.txt> [--title 标题]` | 导出阶段一纯文本口播稿（UTF-8 无 BOM，只取 `zh` 编号与【】分段名，排除 `say`/`en`/备注） | 0 / 非 0 |
| `scripts/audit_doubao_voice.js <工程目录>` | **配音音轨专检机检**：全片 ASR 字幕序列与原稿全局 LCS 对齐按原稿归句（防跨句错位），查错字/吞字/多字差异；PCM 扫描非标点停顿 ≥380ms、标点停顿 ≥650ms、语速离群与并发尾音衰减；导出嫌疑句独立 MP3 与 `_chk/voice_audit/` 报告。**豆包原生配音与 Edge 配音都能用**；多后端 ASR（`auto`/`--asr-json`/`--asr-cmd`/`--no-asr`）。P0/P1 由配音审查 Agent 判 | 0（P0/P1 判级由审查 Agent 做）/ 2 参数或句数错 |
| `scripts/audit_tts.js <工程目录>` | **仅限 Edge TTS 配音**：WordBoundary + 20ms 滑窗 RMS 声学吞字/词内缝隙体检（豆包原生配音禁跑，改用 `audit_doubao_voice.js`） | 0 / 1 / 2 |
| `scripts/check_occlusion.js [dir]` | 差分法取 3D 模型像素掩码 × 离屏 2D 不透明像素，统计总遮挡率、字幕带遮挡（y 868–956）、连片遮挡格与质心窗口遮挡；`card:true`、无 rig 或显式 `allowOverlayOnModel:true` 豁免 | 0 / 1 / 2 |
| `scripts/new_project.js --dir <dir> [--ep N --topic 短名]` | 幂等复制模板并改写标题；自动把 `assets/parts/` 与 `assets/cars/` 下全部 `.js` 按依赖优先级排序拷入并预接到所有 HTML 的 `engine.js` 之前（跳过 `.bak`，不碰 `legacy/`）；`--ep/--topic` 写 `deliver_prefix.txt` | 0 / 1 |
| `scripts/export_douyin_chapters.js <工程目录> [--prefix ...]` | 导出抖音智能章节对照表 `.md/.txt`；只查 line=1 起、标题合法、切点递增（同 `scene` 内切点给提示；**无 dur>55s 时长报警**） | 0 / 1 |
| `scripts/export_youtube_subs.js <工程目录>` | 固定 9 语种 SRT 生成与机检（仅用户明确要求 YouTube 字幕时） | 0 / 1 |
| `scripts/patch_air_unit.js <工程目录或rigs.js>` | 旧悬架白模 `rigs.js` 升级：圆润轮胎、`showPump` 气泵显隐控制、`bare` 纯零件模式（末尾自动调 `patch_pump_clean`） | 幂等 |
| `scripts/patch_pump_clean.js <工程目录或rigs.js>` | 气泵四禁修复：不落地、不垫底板托板、不打支架门架、不摆车轮旁——固定气囊右前侧自带橡胶脚垫短管连下活塞 | 幂等 |
| ~~`scripts/patch_susp_v2.js`~~ | **已废止并移入 `legacy/patch_susp_v2.js`**（旧粗车壳 `car_body_block.js` / `cars_row_block.js` 同步移入 `legacy/patches/`）；新项目**禁止执行或注入**，仅留历史追溯 | 禁用 |

模板工程内常用脚本（`assets/template/`）：`make_audio.js`（Edge 兜底配音与 timeline）、`dump_shots.js`（导出分镜时间+排版机检）、`sheet.js`（全镜联系表）、`grab.js`（定点抓帧）、`audio.js`（默认 Phonk 配乐与混音）、`render.js`（多进程逐帧渲染）、`cover.js`（`--only h/v/b/w`）、`cover_*_shots.js`、`rigs.js`、`shotlib.js`。

---

## 目录结构

```text
iso3d-explainer-video/
├── SKILL.md                       # Skill 主入口（硬规则 1–33 原编号固定、三阶段确认+独立审查矩阵唯一时序）
├── README.md                      # 本说明文档（修改硬规则/流程/资产时同步核对更新）
├── references/                    # 深入参考文档（写稿/建模/审查前按需阅读）
│   ├── qa-gates.md                # 独立审查矩阵唯一执行正本：三道主审查+两道前置资产专检（配音/3D 模型）、跨宿主派单、防未知四机制、模型冻结边界
│   ├── visual-failure-atlas.md    # 故障图鉴（光影/结构/车模/2D 版式/文案/配音六类病例）：新发病例追加到这里，不加硬规则号
│   ├── hook-and-retention.md      # 留存逻辑、开篇钩子、ELI5 六条正本、口诀按需与句数时长参考
│   ├── structure-variety.md       # 骨架 / 片尾自然收束 / 叙事母题与视觉构图母题区分、跨期去重
│   ├── style.md                   # 视觉风格（浅色底+白卡+主角 PBR 精修+陪衬白模）、配色、字幕 y=876–950 与版式
│   ├── api.md                     # three.js / Canvas 辅助函数与 rig 接口参考
│   ├── rigs.md                    # 资产优先级（正本库优先）与内置 3D 模型库说明
│   ├── youtube-export.md          # B站/YouTube 封面与 9 语种外挂字幕规范
│   └── pitfalls.md                # 踩坑与纪律（旧车壳放样等已废止内容已标历史存档，气泵四禁唯一正本在规则 4）
├── legacy/                        # 已废止脚本与粗壳补丁归档（patch_susp_v2.js、patches/car_body_block.js、patches/cars_row_block.js）——禁用
├── scripts/                       # 建工程、静态机检、配音音轨专检、遮挡机检、章节与字幕导出、气泵补丁
└── assets/
    ├── template/                  # 新工程模板（engine.js、shots.js、rigs.js、默认 Phonk audio.js 等，无外部字体包）
    ├── parts/                     # PBR 精修机械零件库与已验收总成（摩托后减、CDC 半剖），含 README 与已验收样张 HTML
    ├── cars/                      # 精修分件车模正本库目录（含 README 入库规范；当前首批 5 款正本待审入库，脚本自动检测其中 .js）
    ├── voice/                     # 默认豆包原生配音 C 小样音色锚点 doubao_C_anchor.wav 与配置 JSON
    └── patches/                   # 仅保留 analogy_icons_2d.js（2D 实物类比图标规范片段）
```

---

## 精修与质检五条硬规则速查（硬规则 29–33，跨期长期生效）

1. **硬规则 29 · 机械 PBR 精修**：减振器/弹簧/活塞/电磁阀按 `assets/parts/` 已验收样张标准做；真壁厚三材质半剖、真孔活塞叠片阀、油面低于阀组、镀铬不黑、外簧通透；不套 `platform()`（防 `settleOnFloor` 给每个一级子件叠接触影）、不叠灯、浅色底统一。
2. **硬规则 30 · 交付文件带前缀**：审阅稿/样张/抖音章节等通用名文件统一加「第N期_短名_」前缀（构建脚本读取的 `script.js`/`shots.js`/`timeline.json` 固定名不动，`deliver_prefix.txt` 保证抖音章节重跑也带前缀）。
3. **硬规则 31 · 默认配乐赛博低音 Phonk**：模板 `audio.js` 已内置编曲与口播避让；`sfx.json=[]`；换曲风必须先出「同一段人声 × 候选曲风」小样试听选定。
4. **硬规则 32 · 独立审查矩阵与防未知四机制**：三道主审查（文案 / 分镜 2A+2B / 成片全镜抽帧画面）+ 两道前置资产专检（配音音轨审查、3D 模型独立审查）都由**独立上下文审查 Agent** 做（跨宿主四档派单），只写报告不改工程；P0/P1 打回修改后带修改回执找原审查 Agent 复审，P0=0 且 P1=0 才交用户（每关 ≤3 轮，未决争议报用户拍板）。防未知新毛病靠 4 条普适不变量 + 先盲述后对照 + 组合态样张与基准回归 + 故障图鉴承接，**硬规则编号封顶 33 不加 34**。
5. **硬规则 33 · 全品类 3D 精修建模 + 统一「3D 模型独立审查 Agent」**：车模按钣金分件法（禁整张放样贴片粗壳、CT5 等燃油车禁绿牌），机械对标硬规则 29，其他建模保证结构比例与辨识度。凡新建或大改模型（以及新拼组合 rig）在铺正片前统一由**「3D 模型独立审查 Agent」**审「像不像、够不够精、物理连接与运动绑定对不对」（库内未改代码正本免重复单件审）；全新整车与全新核心主总成加用户样张终验后入库。通过后**冻结外观造型**（后续不重审审美），**但不冻结物理 bug 修复**（穿模/悬空/来源不明黑影/液位穿帮任何阶段都必须修并复审）。

---

## 常见坑（务必先看）

1. **`make_audio.js` / `doubao_tts_assemble.js` 只出人声和时间轴，不直接出 `mix.wav`**：改完配音或镜头后按流程跑 `node dump_shots.js` → `node audio.js`（默认 Phonk，`sfx.json` 保持 `[]`），否则渲染器读到的 `audio/mix.wav` 还是旧混音。
2. **不要随便改语速参数裸跑 Edge `make_audio.js`**：未传 `--rate/--gap` 时默认沿用 `audio/timeline.json` 上次参数，防止误用 `+4%` 把 `+16%` 整片慢速重配。豆包原生重配某句用 `doubao_tts_ingest.js --force` 后重跑 `doubao_tts_assemble.js`，缓存按 `say` 哈希匹配，别按旧句序 index 套缓存。
3. **Windows 下 Node 脚本路径写盘符形式**：传给 `node` 写 `D:/...`，不要写 Git Bash 风格的 `/d/...`（会被 Windows Node 解析成 `d:\d\...` 报 ENOENT）。另外 PowerShell 内联 `node -e` 嵌套双引号极易整段解析失败，复杂脚本用 `.js` 文件执行。
4. **改 `shots.js` 引用旧块注意形参透传**：`draw(g, lt, dur)` 签名必须声明 `dur`；`extendDraw` 包装或自定义 `put` 要原样传参并透传 `allowOverlayOnModel`。仅《什么是空悬？》第 1 期那几处特定旧硬切相机常量（`camInflateCut`、`MAG_*` 等）只对该旧工程有效，新工程按自己模型实测投影计算机位。
5. **抓帧和机检都必须真看**：`lint`、`check_occlusion`、`audit_doubao_voice` 只能兜机械红线；模型像不像、光影干不干净（如多层接触影叠出的死黑饼）、标签压没压字，必须打开联系表/高清帧/MP4 抽帧亲眼确认，并过对应独立审查 Agent。
6. **气泵四禁与禁垫板连板**：气泵不落地、底下不垫任何板、周围不打架子、不放在车轮旁；车轮下不垫黄垫块，两个独立零件之间不用白板横跨硬连。旧白模气泵代码统一用 `scripts/patch_air_unit.js`（内部含 `patch_pump_clean`）或单独 `patch_pump_clean.js` 修复；**不要用已归档 `legacy/` 的 `patch_susp_v2.js`**。
7. **豆包原生配音禁跑 `audit_tts.js`**：它内部比对 Edge 语音词边界，与豆包音轨不匹配；豆包配音一律用 `lint_tts.js` + `audit_doubao_voice.js` + 配音审查 Agent。配音质检也**禁止调用 `analyze_audio`**（会误建妙记并通知用户）。

---

## 许可说明

- 本仓库只包含代码与文档，**不分发任何第三方字体文件**；渲染使用操作系统自带字体（微软雅黑、宋体、楷体，或 Linux 下 Noto Sans/Serif CJK 回退字体）。
- 配音默认使用豆包客户端内置原生语音（C 人设抖音科普男 + 固定音色锚点），微软 Edge 在线语音（`msedge-tts`）仅作非豆包环境兜底；公开发布成片时请按平台规则完成 AI 合成内容标识。
