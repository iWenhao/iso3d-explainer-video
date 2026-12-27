'use strict';
/**
 * doubao_tts_ingest.js — 把豆包客户端内置语音工具（audio_to_audio_plus / text_to_audio_plus）返回的单句短链 URL
 * 下载、去首尾静音、统一响度并写入工程配音缓存库（供 doubao_tts_assemble.js 拼整轨）。
 *
 * 用法：
 *   node doubao_tts_ingest.js <工程目录> <records.json> [--tag fast] [--ref <锚点URL>] [--cache-dir audio/doubao_tts_lines] [--force]
 *
 * records.json 支持两种写法：
 *   1) 推荐精简映射（自动从工程 script.js 读取对应句的 say/zh/scene，避免手抄锁音字出错）：
 *      { "1": "https://aka.doubaocdn.com/s/xxx", "2": "https://aka.doubaocdn.com/s/yyy" }
 *      （key 为 1 起句序号，即 script.js 数组下标 + 1）
 *   2) 完整数组：[{ "index": 1, "url": "...", "say": "可选，缺省从 script.js 取", "zh": "可选", "scene": "可选" }]
 *
 * 幂等与重配规则：
 *   - 缓存键 = md5('doubao_native_c|' + tag + '|' + say) 前 12 位；同一锚点 WAV 重传换 URL 不影响缓存命中。
 *   - 默认已存在对应 say+tag 且本地 wav 还在就直接复用；重配某一句想换新 URL 音频时加 --force 覆盖对应缓存。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const SKILL_ROOT = path.resolve(__dirname, '..');
const profile = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, 'assets/voice/doubao_c_voice_profile.json'), 'utf8'));

function parseArgs(argv) {
  const pos = [];
  const opt = { tag: profile.default_tag || 'fast', ref: profile.reference_url, force: false, cacheDir: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tag') opt.tag = argv[++i];
    else if (a === '--ref') opt.ref = argv[++i];
    else if (a === '--cache-dir') opt.cacheDir = argv[++i];
    else if (a === '--force') opt.force = true;
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node doubao_tts_ingest.js <工程目录> <records.json> [--tag fast] [--ref URL] [--cache-dir DIR] [--force]');
      process.exit(0);
    } else if (!a.startsWith('--')) pos.push(a);
    else { console.error('未知参数: ' + a); process.exit(2); }
  }
  return { pos, opt };
}

const { pos, opt } = parseArgs(process.argv);
if (pos.length < 2) {
  console.error('参数不足：需要 <工程目录> 和 <records.json>。加 --help 查看用法。');
  process.exit(2);
}

const root = path.resolve(pos[0]);
const scriptFile = path.join(root, 'script.js');
let SCRIPT = null;
if (fs.existsSync(scriptFile)) {
  SCRIPT = new Function('window', fs.readFileSync(scriptFile, 'utf8') + '\n;return window.SCRIPT;')({});
}
if (!SCRIPT) {
  console.error('未找到或未解析出 ' + scriptFile + ' 的 window.SCRIPT');
  process.exit(2);
}

const rawInput = JSON.parse(fs.readFileSync(path.resolve(pos[1]), 'utf8'));
let records;
if (Array.isArray(rawInput)) {
  records = rawInput.map(r => {
    const s = SCRIPT[r.index - 1] || {};
    const say = r.say !== undefined ? r.say : (s.say || s.zh);
    const zh = r.zh !== undefined ? r.zh : s.zh;
    return { index: r.index, url: r.url, say, zh, scene: r.scene !== undefined ? r.scene : (s.scene || '') };
  });
} else {
  records = Object.keys(rawInput).map(k => {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 1 || idx > SCRIPT.length) throw new Error('非法句序号: ' + k);
    const s = SCRIPT[idx - 1];
    return { index: idx, url: rawInput[k], say: s.say || s.zh, zh: s.zh, scene: s.scene || '' };
  }).sort((a, b) => a.index - b.index);
}

for (const r of records) {
  if (!Number.isInteger(r.index) || r.index < 1 || r.index > SCRIPT.length) { console.error('句序号超出范围: ' + r.index); process.exit(2); }
  if (!r.url || !/^https?:\/\//.test(r.url)) { console.error(`第${r.index}句 url 非法: ${r.url}`); process.exit(2); }
}

const cacheDir = opt.cacheDir
  ? (path.isAbsolute(opt.cacheDir) ? opt.cacheDir : path.resolve(root, opt.cacheDir))
  : path.resolve(root, profile.default_cache_dir || 'audio/doubao_tts_lines');
fs.mkdirSync(path.join(cacheDir, 'raw'), { recursive: true });
fs.mkdirSync(path.join(cacheDir, 'wav'), { recursive: true });
const cacheFile = path.join(cacheDir, 'cache.json');
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};

function readWavData(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF') throw new Error('不是有效 WAV: ' + file);
  let off = 12;
  while (off < b.length - 8) {
    const id = b.toString('ascii', off, off + 4);
    const sz = b.readUInt32LE(off + 4);
    if (id === 'data') {
      const n = Math.min(sz, b.length - (off + 8));
      return b.subarray(off + 8, off + 8 + n);
    }
    off += 8 + sz + (sz % 2);
  }
  throw new Error('WAV 找不到 data 块: ' + file);
}

let downloaded = 0, reused = 0;
for (const r of records) {
  const key = crypto.createHash('md5').update(`doubao_native_c|${opt.tag}|${r.say}`).digest('hex').slice(0, 12);
  const wav = path.join(cacheDir, 'wav', `${String(r.index).padStart(3, '0')}_${opt.tag}_${key}.wav`);
  const mustProcess = opt.force || !fs.existsSync(wav);
  if (mustProcess) {
    const raw = path.join(cacheDir, 'raw', `${String(r.index).padStart(3, '0')}_${Date.now()}_${key}.bin`);
    execFileSync('curl.exe', ['-L', '-sS', '--fail', '--retry', '3', '-o', raw, r.url], { stdio: 'inherit' });
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', raw, '-af',
      'silenceremove=start_periods=1:start_silence=0.02:start_threshold=-48dB,areverse,' +
      'silenceremove=start_periods=1:start_silence=0.02:start_threshold=-48dB,areverse,' +
      'loudnorm=I=-20:TP=-2:LRA=11',
      '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', wav
    ]);
    downloaded++;
  } else {
    reused++;
  }
  const dur = readWavData(wav).length / 2 / 24000;
  cache[key] = { tag: opt.tag, index: r.index, say: r.say, zh: r.zh, scene: r.scene, url: r.url, wav, dur };
  fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2), 'utf8');
  console.log(`#${String(r.index).padStart(2)} ${mustProcess ? '入库' : '复用'} dur=${dur.toFixed(3)}s  ${r.zh}${r.say !== r.zh ? '  (say锁音)' : ''}`);
}
console.log(`缓存库 ${cacheFile}：本次新下载/重配 ${downloaded} 句，复用 ${reused} 句，总记录 ${Object.keys(cache).length} 条`);
