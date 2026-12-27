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
 *
 * 切分原则（2026-12-27 用户拍板）：按本期真实大内容板块切——段数不固定、单段秒数不设区间（不限制 15–35s 也不劝并长段），
 * 第 1 章固定从句 1 起、标题「开篇」（钩子与铺垫概念都归在开篇），中间按并列对象/阶段切（如 FSD、CDC、MRC），
 * 结尾有独立横向总结/选型才单列「总结」。商标、英文全称、具体车型年款等子话题属于大章内部细节，严禁单独拆成章。
 * 未提供 douyin_chapters.json 时默认按 timeline marks.scene 一级板块变化分组（标题取完整 scene 名，禁止截首句前 8 字）。
 *
 * 输出：抖音章节.md（后台对照表 + 纯文本复制块）与 抖音章节.txt（纯文本）。缺项/乱序退出码 1。
 */
const fs = require('fs');
const path = require('path');

/* 输出文件名前缀（跨期防重名，硬规则 30）：优先取命令行 --prefix "<前缀>"，其次读工程根 deliver_prefix.txt（一行前缀文本，如「第2期_减振软硬篇_」）。
 * 设置后输出 <前缀>抖音章节.md / .txt；未设置时保持默认 抖音章节.md / .txt。 */
const cliArgs = process.argv.slice(2);
const pIdx = cliArgs.indexOf('--prefix');
const rootArg = pIdx >= 0 ? cliArgs[pIdx - 1] : cliArgs.find(a => !a.startsWith('--'));
const root = path.resolve(rootArg || process.cwd());
const prefixFile = path.join(root, 'deliver_prefix.txt');
let prefix = '';
if (pIdx >= 0 && cliArgs[pIdx + 1] != null) prefix = cliArgs[pIdx + 1].trim();
else if (fs.existsSync(prefixFile)) prefix = fs.readFileSync(prefixFile, 'utf8').replace(/\r?\n.*$/s, '').trim();
const outBase = prefix ? (prefix.endsWith('_') || prefix.endsWith('-') ? prefix + '抖音章节' : prefix + '_抖音章节') : '抖音章节';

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
  if (/^(章)?\d+$/.test(it.title)) { console.error('第 ' + (i + 1) + ' 章标题不能是纯数字/编号：' + it.title); bad++; }
  if (!it.desc) { console.warn('WARN 第 ' + (i + 1) + ' 章「' + it.title + '」简介为空（建议补 40–80 字一句话总结）'); }
  if (i === 0 && it.idx !== 0) { console.error('第 1 章必须从第 1 句（开篇，line=1）开始，当前 line=' + (it.idx + 1)); bad++; }
  if (i > 0 && it.t0 <= items[i - 1].t0) { console.error('章节切点非递增：' + it.title + ' @ ' + it.t0); bad++; }
  // 只按「是否落在真实一级板块 scene 边界上」做提示，绝不按章节时长长短劝拆或劝并
  if (i > 0 && M[it.idx] && M[it.idx - 1] && (M[it.idx].scene || '') === (M[it.idx - 1].scene || '')) {
    console.warn('WARN 第 ' + (i + 1) + ' 章「' + it.title + '」切点落在一级板块 scene「' + (M[it.idx].scene || '') + '」内部（句 ' + (it.idx + 1) + '）。请确认这里是用户明确要求的独立大话题，而不是商标/车型/参数等子话题误拆成章；正常大板块切分应让 script.js 的 scene 与该章同步。');
  }
});
if (bad) process.exit(1);

const mmss = sec => {
  const s = Math.max(0, Math.floor(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

let md = '# 抖音智能章节对照表（与成片时间轴精确对齐）\n\n';
md += '- 总时长 ' + total.toFixed(2) + 's，共 ' + items.length + ' 个章节。章节按本期真实内容板块切分（段数与单段时长均按内容实际决定，不设固定段数或秒数区间），与画面进度条大分段一一对应。\n';
md += '- 时间戳由配音实测 `t0` 向下取整生成，不随重配漂移（改句后重跑 `export_douyin_chapters.js` 即可）。\n';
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

fs.writeFileSync(path.join(root, outBase + '.md'), md, 'utf8');
fs.writeFileSync(path.join(root, outBase + '.txt'), txt, 'utf8');
console.log('OK 已生成 ' + outBase + '.md 与 ' + outBase + '.txt（' + items.length + ' 章）');
items.forEach((it, i) => console.log(String(i + 1).padStart(2) + '. ' + mmss(it.t0) + ' (' + it.t0.toFixed(2) + 's)  ' + it.title));
