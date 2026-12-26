'use strict';
/* 导出抖音「智能章节」后台填写表（不是字幕 SRT，不导出任何字幕文件）。
 * 用法（在工程根目录下跑）：
 *   node "<skill>/scripts/export_douyin_chapters.js" [工程目录]
 * 数据源：audio/timeline.json（marks.t0 精确到毫秒）+ douyin_chapters.json（可选但强烈建议提供）。
 *
 * douyin_chapters.json 格式（数组，按先后顺序）：
 *   [
 *     { "line": 1,  "title": "引言", "desc": "本章一句话简介……" },
 *     { "line": 5,  "title": "空气弹簧的结构与原理", "desc": "……" }
 *   ]
 *   - line：1 起句序号（对应 script.js / timeline.json 第几句），章节起点精确取该句 TTS 实测 t0，
 *           重配或改句长后重新运行本脚本即可自动重排时间，不会错位。
 *   - 若不写 line 而写 scene，则取第一个 scene 等于该值的句子的 t0。
 * 未提供 douyin_chapters.json 时回退按 timeline marks.scene 分组，标题取完整 scene 名（禁止截首句前 8 字）。
 *
 * 输出：抖音章节.md（后台对照表 + 纯文本复制块）与 抖音章节.txt（纯文本）。缺项/乱序退出码 1。
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || process.cwd());
const tlPath = path.join(root, 'audio', 'timeline.json');
if (!fs.existsSync(tlPath)) { console.error('找不到 ' + tlPath + '（请先跑 make_audio.js）'); process.exit(1); }
const tl = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
const M = tl.marks || [], L = tl.lines || [], total = tl.total || (M.length ? M[M.length - 1].t1 : 0);

const specPath = path.join(root, 'douyin_chapters.json');
let spec = null;
if (fs.existsSync(specPath)) spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));

let items = [];
if (Array.isArray(spec) && spec.length) {
  items = spec.map((c, k) => {
    let idx = -1;
    if (c.line != null) idx = Number(c.line) - 1;
    else if (c.scene) idx = M.findIndex(m => m.scene === c.scene);
    if (idx < 0 || idx >= M.length) { console.error('第 ' + (k + 1) + ' 章 line/scene 无法定位: ' + JSON.stringify(c)); process.exit(1); }
    return { idx, title: String(c.title || '').trim(), desc: String(c.desc || '').trim(), t0: M[idx].t0 };
  });
} else {
  let last = null;
  M.forEach((m, i) => {
    const sc = m.scene || '未命名';
    if (sc !== last) { items.push({ idx: i, title: sc, desc: (L[i] && L[i].zh) || '', t0: m.t0 }); last = sc; }
  });
}

let bad = 0;
items.forEach((it, i) => {
  const t1 = i + 1 < items.length ? items[i + 1].t0 : total;
  it.t1 = t1; it.dur = t1 - it.t0;
  if (!it.title) { console.error('第 ' + (i + 1) + ' 章缺标题'); bad++; }
  if (!it.desc) { console.warn('WARN 第 ' + (i + 1) + ' 章「' + it.title + '」简介为空（建议补 40–80 字一句话总结）'); }
  if (i > 0 && it.t0 <= items[i - 1].t0) { console.error('章节切点非递增：' + it.title + ' @ ' + it.t0); bad++; }
  if (it.dur > 55) console.warn('WARN 章节「' + it.title + '」长达 ' + it.dur.toFixed(1) + 's，确认是否包含多个独立话题未拆开');
});
if (bad) process.exit(1);

const mmss = sec => {
  const s = Math.max(0, Math.floor(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

let md = '# 抖音智能章节对照表（与成片时间轴精确对齐）\n\n';
md += '- 总时长 ' + total.toFixed(2) + 's，共 ' + items.length + ' 个章节。时间戳由配音实测 `t0` 向下取整生成，不随重配漂移（改句后重跑 `export_douyin_chapters.js` 即可）。\n';
md += '- 用法：抖音后台「智能章节」若自动结果有同音错别字（如「腔→枪」「开式→开臂式」）或切点偏移，逐条点编辑按下面标题与简介覆盖；或直接按下面顺序填写。\n\n';
md += '| # | 时间 | 章节标题 | 章节简介 |\n|---|---|---|---|\n';
items.forEach((it, i) => { md += '| ' + (i + 1) + ' | ' + mmss(it.t0) + ' | ' + it.title + ' | ' + it.desc + ' |\n'; });

md += '\n## 纯文本复制版\n\n```text\n';
const txt = items.map(it => {
  const block = mmss(it.t0) + '  ' + it.title + '\n' + it.desc;
  md += block + '\n';
  return block;
}).join('\n\n') + '\n';
md += '```\n';

fs.writeFileSync(path.join(root, '抖音章节.md'), md, 'utf8');
fs.writeFileSync(path.join(root, '抖音章节.txt'), txt, 'utf8');
console.log('OK 已生成 抖音章节.md 与 抖音章节.txt（' + items.length + ' 章）');
items.forEach((it, i) => console.log(String(i + 1).padStart(2) + '. ' + mmss(it.t0) + ' (' + it.t0.toFixed(2) + 's)  ' + it.title));
