'use strict';
/* 导出 YouTube 多语言外挂字幕 SRT（不重配 TTS，直接读 audio/timeline.json 的 lines 与 marks）。
 * 用法（在工程目录下跑）：
 *   node "<skill>/scripts/export_srt.js"              → 生成 字幕_zh-CN.srt 与 字幕_en.srt（有 en 时）
 *   node "<skill>/scripts/export_srt.js" --only zh    → 只导出中文字幕
 * 上传到 YouTube Studio → 内容 → 点选视频 → 字幕 → 添加语言 → 上传文件（选「包含时间」的 SRT）。
 */
const fs = require('fs');
const path = require('path');
const root = process.cwd();
const tlPath = path.join(root, 'audio', 'timeline.json');
if (!fs.existsSync(tlPath)) { console.error('找不到 ' + tlPath + '（请先跑 make_audio.js）'); process.exit(1); }
const tl = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
function stamp(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  const r = String(ms % 1000).padStart(3, '0');
  return h + ':' + m + ':' + s + ',' + r;
}
function build(lang) {
  const cues = [];
  let n = 0;
  for (let i = 0; i < tl.marks.length; i++) {
    const m = tl.marks[i], L = tl.lines[i] || {};
    const text = (lang === 'zh' ? L.zh : L.en) || '';
    if (!text.trim()) continue;
    const t0 = m.t0;
    const nextT0 = i + 1 < tl.marks.length ? tl.marks[i + 1].t0 : (tl.total || (m.t1 + 1));
    const t1 = Math.max(t0 + 0.4, Math.min(nextT0 - 0.04, m.t1 + 0.28));
    n++;
    cues.push(n + '\n' + stamp(t0) + ' --> ' + stamp(t1) + '\n' + text.replace(/\r?\n/g, ' ').trim() + '\n');
  }
  const name = lang === 'zh' ? '字幕_zh-CN.srt' : '字幕_en.srt';
  fs.writeFileSync(path.join(root, name), cues.join('\n'), 'utf8');
  console.log('已生成 ' + name + '（' + n + ' 条字幕，YouTube 上传时语言选 ' + (lang === 'zh' ? '中文（简体）Chinese (Simplified)' : '英语 English') + '）');
}
if (!only || only === 'zh') build('zh');
if (!only || only === 'en') build('en');
