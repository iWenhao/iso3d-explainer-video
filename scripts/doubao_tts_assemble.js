'use strict';
/**
 * doubao_tts_assemble.js — 用豆包原生语音单句缓存拼正式整轨并生成与 make_audio.js 完全兼容的时间轴。
 *
 * 正式模式（默认）：
 *   node doubao_tts_assemble.js <工程目录> [--tag fast] [--gap 0.12] [--pad 0.40] [--cache-dir audio/doubao_tts_lines]
 * 生成：audio/voice.wav、audio/voice.mp3(160k)、audio/timeline.json、工程根目录 timeline_data.js (window.TL)，
 *       并自动运行 lint_script.js 与 lint_tts.js（任一失败退出码 1）。
 *
 * 试听模式（不改正式 voice/timeline 文件）：
 *   node doubao_tts_assemble.js <工程目录> --tag fast --preview 1 10 "试听.mp3"
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SKILL_ROOT = path.resolve(__dirname, '..');
const profile = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, 'assets/voice/doubao_c_voice_profile.json'), 'utf8'));

function parseArgs(argv) {
  const pos = [];
  const opt = {
    tag: profile.default_tag || 'fast',
    gap: profile.default_gap ?? 0.12,
    pad: profile.default_pad ?? 0.40,
    cacheDir: null, preview: null, skipLint: false
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tag') opt.tag = argv[++i];
    else if (a === '--gap') opt.gap = Number(argv[++i]);
    else if (a === '--pad') opt.pad = Number(argv[++i]);
    else if (a === '--cache-dir') opt.cacheDir = argv[++i];
    else if (a === '--skip-lint') opt.skipLint = true;
    else if (a === '--preview') {
      opt.preview = { start: parseInt(argv[++i], 10), end: parseInt(argv[++i], 10), out: path.resolve(argv[++i]) };
    } else if (a === '--help' || a === '-h') {
      console.log('Usage: node doubao_tts_assemble.js <工程目录> [--tag fast] [--gap 0.12] [--pad 0.40] [--preview 1 10 out.mp3]');
      process.exit(0);
    } else if (!a.startsWith('--')) pos.push(a);
    else { console.error('未知参数: ' + a); process.exit(2); }
  }
  return { pos, opt };
}

const { pos, opt } = parseArgs(process.argv);
if (!pos.length) { console.error('缺少 <工程目录> 参数'); process.exit(2); }
const root = path.resolve(pos[0]);
const GAP = opt.gap, PAD = opt.pad, SR = 24000;

const SCRIPT = new Function('window', fs.readFileSync(path.join(root, 'script.js'), 'utf8') + '\n;return window.SCRIPT;')({});
const cacheDir = opt.cacheDir
  ? (path.isAbsolute(opt.cacheDir) ? opt.cacheDir : path.resolve(root, opt.cacheDir))
  : path.resolve(root, profile.default_cache_dir || 'audio/doubao_tts_lines');
const cacheFile = path.join(cacheDir, 'cache.json');
if (!fs.existsSync(cacheFile)) { console.error('找不到缓存库 ' + cacheFile); process.exit(2); }
const cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));

// 按 index 建该 tag 的映射；同一 tag+index 只取 say 与 script.js 当前 say 完全一致的最新缓存记录
const byIndex = new Map();
Object.values(cache).forEach(c => {
  const t = c.tag || 'normal';
  if (t !== opt.tag) return;
  const prev = byIndex.get(c.index);
  if (!prev || prev.say !== (SCRIPT[c.index - 1].say || SCRIPT[c.index - 1].zh)) {
    if (c.say === (SCRIPT[c.index - 1].say || SCRIPT[c.index - 1].zh)) byIndex.set(c.index, c);
  }
});

const missing = [];
for (let i = 1; i <= SCRIPT.length; i++) {
  const c = byIndex.get(i);
  if (!c) { missing.push(i); continue; }
  if (!fs.existsSync(c.wav)) missing.push(i + '(wav丢失)');
  else if (c.say !== (SCRIPT[i - 1].say || SCRIPT[i - 1].zh)) missing.push(i + '(say已改需重配)');
}
if (missing.length) {
  console.error(`缺少可匹配的 [${opt.tag}] 句缓存：${missing.join(', ')}\n请先用 doubao_tts_ingest.js 补齐这些句再拼装。`);
  process.exit(2);
}

function readWavPcm(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF') throw new Error('不是 WAV: ' + file);
  let off = 12;
  while (off < b.length - 8) {
    const id = b.toString('ascii', off, off + 4);
    const sz = b.readUInt32LE(off + 4);
    if (id === 'data') return b.subarray(off + 8, Math.min(b.length, off + 8 + sz));
    off += 8 + sz + (sz % 2);
  }
  throw new Error('WAV 无 data 块: ' + file);
}

function writeWavAndMp3(pcmBuf, wavPath, mp3Path) {
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcmBuf.length, 4); hdr.write('WAVE', 8);
  hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36); hdr.writeUInt32LE(pcmBuf.length, 40);
  fs.mkdirSync(path.dirname(wavPath), { recursive: true });
  fs.writeFileSync(wavPath, Buffer.concat([hdr, pcmBuf]));
  if (mp3Path) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wavPath, '-c:a', 'libmp3lame', '-b:a', '160k', mp3Path]);
}

// 试听模式
if (opt.preview) {
  const { start, end, out } = opt.preview;
  const lines = SCRIPT.slice(start - 1, end);
  let t = 0;
  const marks = [];
  lines.forEach((l, k) => {
    const c = byIndex.get(start + k);
    const pcm = readWavPcm(c.wav);
    const dur = pcm.length / 2 / SR;
    marks.push({ t0: t, t1: +(t + dur).toFixed(3), dur, pcm });
    t += dur + GAP;
    if (k === lines.length - 1 || lines[k + 1].scene !== l.scene) t += PAD;
  });
  const total = +t.toFixed(3);
  const buf = Buffer.alloc(Math.ceil(total * SR) * 2);
  marks.forEach(m => m.pcm.copy(buf, Math.round(m.t0 * SR) * 2));
  writeWavAndMp3(buf, out.replace(/\.mp3$/i, '') + '.tmp.wav', out);
  fs.unlinkSync(out.replace(/\.mp3$/i, '') + '.tmp.wav');
  console.log(`试听已生成：${out}（句 ${start}–${end}，总长 ${total}s）`);
  process.exit(0);
}

// 正式模式
const lines = SCRIPT.map(s => ({ scene: s.scene || '', zh: s.zh, en: s.en || '', say: s.say || s.zh }));
const results = lines.map((l, i) => {
  const pcm = readWavPcm(byIndex.get(i + 1).wav);
  return { pcm, dur: pcm.length / 2 / SR };
});

let t = 0;
const marks = [];
results.forEach((r, i) => {
  const last = i === lines.length - 1 || lines[i + 1].scene !== lines[i].scene;
  marks.push({ t0: +t.toFixed(3), t1: +(t + r.dur).toFixed(3), scene: lines[i].scene });
  t += r.dur + GAP;
  if (last) t += PAD;
});
const TOTAL = +t.toFixed(3);

const buf = Buffer.alloc(Math.ceil(TOTAL * SR) * 2);
results.forEach((r, i) => {
  const off = Math.round(marks[i].t0 * SR) * 2;
  r.pcm.copy(buf, off, 0, Math.min(r.pcm.length, buf.length - off));
});

fs.mkdirSync(path.join(root, 'audio'), { recursive: true });
writeWavAndMp3(buf, path.join(root, 'audio/voice.wav'), path.join(root, 'audio/voice.mp3'));

const tlObj = {
  voice: 'doubao-native-C-fast',
  rate: 'prompt-fast15pct-anchor',
  gap: GAP,
  pad: PAD,
  total: TOTAL,
  lines: lines.map(l => ({ zh: l.zh, en: l.en })),
  marks
};
fs.writeFileSync(path.join(root, 'audio/timeline.json'), JSON.stringify(tlObj, null, 1), 'utf8');
fs.writeFileSync(path.join(root, 'timeline_data.js'), 'window.TL = ' + JSON.stringify({ total: TOTAL, lines: tlObj.lines, marks }) + ';\n', 'utf8');

const mp3Dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(root, 'audio/voice.mp3')], { encoding: 'utf8' }).trim();
console.log(`已写出 voice.wav / voice.mp3 / timeline.json / timeline_data.js`);
console.log(`时间轴 TOTAL = ${TOTAL}s，MP3 实测 = ${mp3Dur.toFixed(3)}s（差 ${Math.abs(mp3Dur - TOTAL).toFixed(3)}s）`);
const in12 = marks.filter(m => m.t0 < 12).map((m, i) => `句${marks.indexOf(m) + 1}@${m.t0.toFixed(2)}s(${(m.t1 - m.t0).toFixed(2)}s)`);
console.log(`前 12 秒开口句：${in12.join('，')}`);

// 时长异常与英文全称尾段发声检查（替代 Edge 专用 audit_tts.js 的轻量兜底）
const badDur = [];
marks.forEach((m, i) => { const d = m.t1 - m.t0; if (d < 1.2 || d > 5.5) badDur.push(`#${i + 1}(${d.toFixed(2)}s)`); });
console.log(`时长异常(<1.2s 或 >5.5s)句数: ${badDur.length} ${badDur.join(',')}`);

lines.forEach((l, i) => {
  if (/\b[A-Za-z]{3,}\s+[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(l.say)) {
    const r = results[i];
    const n = r.pcm.length / 2;
    let sum = 0, cnt = 0;
    for (let k = Math.floor(n * 0.6); k < n; k++) { const v = r.pcm.readInt16LE(k * 2) / 32768; sum += v * v; cnt++; }
    const rms = cnt ? Math.sqrt(sum / cnt) : 0;
    console.log(`英文词组句 #${i + 1} (t0=${marks[i].t0.toFixed(2)}s): 净长 ${r.dur.toFixed(2)}s，最后40% RMS=${rms.toFixed(4)}${rms < 0.02 ? '  [警告：尾段能量偏低，疑似英文尾词被吞，务必人工抽听]' : '（尾词有发声能量，仍需人工试听确认读对）'}`);
  }
});

if (!opt.skipLint) {
  const runLint = (name) => {
    try {
      execFileSync('node', [path.join(SKILL_ROOT, 'scripts', name), path.join(root, 'script.js')], { stdio: 'inherit' });
      return 0;
    } catch (e) { return e.status || 1; }
  };
  const c1 = runLint('lint_script.js');
  const c2 = runLint('lint_tts.js');
  console.log(`机检结果：lint_script exit=${c1}，lint_tts exit=${c2}`);
  console.log('提示：豆包原生配音不要跑 scripts/audit_tts.js（它内部合成 Edge TTS 词边界，与豆包音轨无关）。');
  console.log('下一步（硬规则 32 配音音轨专检，定音后才排分镜表）：node ' + path.join(SKILL_ROOT, 'scripts', 'audit_doubao_voice.js') + ' ' + root);
  console.log('跑完机检后派独立「配音独立审查 Agent」（不得复用配音执行 Agent）审 ASR 差异与停顿并复审至 P0/P1=0，再排分镜表。');
  if (c1 !== 0 || c2 !== 0) process.exit(1);
}
