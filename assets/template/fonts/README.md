# 展示字体包（随模板分发）

两款开源中文字体，SIL Open Font License 1.1，可商用、可随工程分发。许可全文见同目录 `OFL-*.txt`。

| 字体 | 文件 | 用途 | 引擎里的名字 |
|---|---|---|---|
| 马善政毛笔楷书 | `MaShanZheng-Regular.ttf` | **仅限正片**大字标题（章节卡、引言、贴地巨字、按需口诀）；**不要用于封面大标题** | `F.brush` |
| 龙藏体 | `LongCang-Regular.ttf` | 副标题、胶囊标签；正片里的小标题、标注 | `F.hand` |

来源：Google Fonts 仓库（`github.com/google/fonts`，`ofl/mashanzheng`、`ofl/longcang`）。都是 SIL OFL 1.1。

> 选型备注：龙藏体 `F.hand` 主要用于正片手写感副标题 / 标签。**封面大标题固定使用系统粗宋体 `F.serif`（`"Noto Serif SC","SimSun",serif`，`w: 900`）**，不使用本目录的毛笔或手写字体（用户 2026-12-24 明确指定，连续 8 期封面均为 `F.serif`）。
>
> 字体包只留**实际用到的**两款：钟齐志莽行书（`F.xing`）没有任何模板默认使用，已删除；需要行书时按下面「加新字体」重新加回来。

## 怎么用

```js
txt(g, '封面主标题', 78, 344, { fs: 160, w: 900, f: F.serif, color: C.ink }); // 封面固定：粗宋体 900
// 正片内大字标题才用毛笔：txt(g, '正片标题', 78, 344, { fs: 150, f: F.brush, color: C.ink });
txt(g, '副标题', 78, 420, { fs: 64,  f: F.hand,  color: C.tealD }); // 钢笔手写
chapterCard({ no: '01', title: '先讲结论', font: F.brush });        // 正片里也能用
floorText(g, '三招', 960, 760, { fs: 300, f: F.brush });            // 贴地巨字也能用
```

- **不限于封面**：正片里的章节卡标题（`chapterCard({font})`）、引言（`introCard({font})`）、贴地巨字（`floorText({f})`）、标题卡（`titleCard({f})`）、徽章 / 胶囊标签 / 大数字（`badge` / `tag` / `bignum` / `stat` / `dataCard` 的 `f`）都能用；字幕和正文永远固定 `F.sans`。
- 字体包里两款**只有一个字重**：用 `txt()` / `measure()` 时字重自动按 400 走。
- 直接写 `g.font = '900 120px "IsoBrush"'` 会触发浏览器假粗，不要这么写。
- 全片字体 ≤3 种：字幕、正文固定 `F.sans`，标题类再挑 1–2 款展示字体。
- 缺字体文件时引擎会 `console.warn` 并回退到系统字体（楷体 / 微软雅黑），不会报错、不会黑屏。

## 加新字体

1. 把 `.ttf` / `.otf` 放进本目录（注意许可：商用前确认可商用）。
2. 在 `engine.js` 的 `FONT_PACK` 里加一行 `{ family: 'IsoXxx', file: 'fonts/你的字体.ttf' }`。
3. 在 `F` 里加一个别名，例如 `xxx: '"IsoXxx","Microsoft YaHei",sans-serif'`，并把家族名加进 `PACK_FAMILIES`（否则会被当成系统字体、字重不按 400 走）。
4. 抓一帧确认字真的换了（`node grab.js --t 0.9 --out _chk`）。
