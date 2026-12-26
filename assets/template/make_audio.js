'use strict';
/* ============================================================
 * 配音 + 时间轴
 * 读 script.js（window.SCRIPT），逐句用 Edge 在线 TTS 合成，去首尾静音，
 * 按实测时长排时间轴，写出 audio/voice.mp3、audio/timeline.json、timeline_data.js。
 *
 * 用法：node make_audio.js [--voice zh-CN-YunyangNeural] [--rate +4%] [--gap 0.16] [--pad 0.45]
 * 改了台词 / 音色 / 语速后必须重跑。缓存按「音色|语速|台词」哈希，只有改过的句子会重新合成。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const prevTL = (() => { try { return JSON.parse(fs.readFileSync(path.resolve('audio/timeline.json'), 'utf8')); } catch (e) { return {}; } })();
const VOICE = arg('voice', prevTL.voice || 'zh-CN-YunyangNeural');
const RATE = arg('rate', prevTL.rate || '+4%');
const GAP = +arg('gap', prevTL.gap !== undefined ? prevTL.gap : '0.16');   // 句间停顿（秒）
const PAD = +arg('pad', prevTL.pad !== undefined ? prevTL.pad : '0.45');   // 段落尾部留白（秒）
const SR = 24000;

let MsEdgeTTS, OUTPUT_FORMAT;
try { ({ MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts')); }
catch (e) {
  console.error('缺少依赖 msedge-tts：先在工程目录执行 npm install');
  process.exit(1);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const outDir = path.resolve('audio');
const linesDir = path.join(outDir, 'lines');

function readWavData(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF') throw new Error('不是 WAV：' + file);
  let off = 12;
  while (off < b.length - 8) {
    const id = b.toString('ascii', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    if (id === 'data') return b.subarray(off + 8, Math.min(b.length, off + 8 + size));
    off += 8 + size + (size % 2);
  }
  throw new Error('WAV 里没有 data 块：' + file);
}

async function synth(text, key, label) {
  const raw = path.join(linesDir, key + '.mp3');
  const wav = path.join(linesDir, key + '.wav');
  if (fs.existsSync(wav)) return { wav, cached: true };
  for (let attempt = 1; ; attempt++) {
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      // 语速必须传给 toStream；传给 setMetadata 会被静默忽略
      const { audioStream } = tts.toStream(text, { rate: RATE });
      const chunks = [];
      await new Promise((res, rej) => {
        audioStream.on('data', c => chunks.push(c));
        audioStream.on('end', res);
        audioStream.on('error', rej);
      });
      fs.writeFileSync(raw, Buffer.concat(chunks));
      try { tts.close(); } catch (e) { /* 已关 */ }
      break;
    } catch (e) {
      try { tts.close(); } catch (err) { /* 已关 */ }
      if (attempt >= 6) throw new Error(`${label} 合成失败：${e.message}`);
      console.log(`重试 ${attempt}：${e.message}`);
      await sleep(1500 * attempt);
    }
  }
  // 去掉首尾静音，避免句间拖沓
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af',
    'silenceremove=start_periods=1:start_silence=0.02:start_threshold=-48dB,areverse,' +
    'silenceremove=start_periods=1:start_silence=0.02:start_threshold=-48dB,areverse',
    '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', wav]);
  await sleep(250);
  return { wav, cached: false };
}

(async () => {
  fs.mkdirSync(linesDir, { recursive: true });

  const src = fs.readFileSync(path.resolve('script.js'), 'utf8');
  const SCRIPT = new Function('window', src + '\n;return window.SCRIPT;')({});
  if (!Array.isArray(SCRIPT) || !SCRIPT.length) throw new Error('script.js 里没有读到 window.SCRIPT');
  const lines = SCRIPT.map(s => ({ scene: s.scene || '', zh: s.zh, en: s.en || '', say: s.say || s.zh }));   // say 只喂 TTS，zh 上字幕

  const results = [];
  let cached = 0;
  for (let i = 0; i < lines.length; i++) {
    const key = crypto.createHash('md5').update([VOICE, RATE, lines[i].say].join('|')).digest('hex').slice(0, 12);
    const r = await synth(lines[i].say, key, `第 ${i + 1} 条`);
    if (r.cached) cached++;
    const pcm = readWavData(r.wav);
    results.push({ dur: pcm.length / 2 / SR, pcm });
    if (i % 10 === 9) console.log(`已处理 ${i + 1}/${lines.length}`);
  }

  /* 时间轴：句间 GAP，段落尾部 PAD */
  let t = 0;
  const marks = [];
  results.forEach((r, i) => {
    const last = i === lines.length - 1 || lines[i + 1].scene !== lines[i].scene;
    marks.push({ t0: +t.toFixed(3), t1: +(t + r.dur).toFixed(3), scene: lines[i].scene });
    t += r.dur + GAP;
    if (last) t += PAD;
  });
  const TOTAL = +t.toFixed(3);

  /* 混成一条音轨 */
  const buf = Buffer.alloc(Math.ceil(TOTAL * SR) * 2);
  results.forEach((r, i) => {
    const off = Math.round(marks[i].t0 * SR) * 2;
    r.pcm.copy(buf, off, 0, Math.min(r.pcm.length, buf.length - off));
  });
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + buf.length, 4); hdr.write('WAVE', 8);
  hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36); hdr.writeUInt32LE(buf.length, 40);
  const wavFile = path.join(outDir, 'voice.wav');
  const mp3File = path.join(outDir, 'voice.mp3');
  fs.writeFileSync(wavFile, Buffer.concat([hdr, buf]));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wavFile, '-c:a', 'libmp3lame', '-b:a', '160k', mp3File]);

  const TL = { total: TOTAL, lines: lines.map(l => ({ zh: l.zh, en: l.en })), marks };
  fs.writeFileSync(path.join(outDir, 'timeline.json'), JSON.stringify(
    Object.assign({ voice: VOICE, rate: RATE, gap: GAP, pad: PAD }, TL), null, 1));
  fs.writeFileSync('timeline_data.js', '/* 由 make_audio.js 生成，不要手改 */\nwindow.TL = ' + JSON.stringify(TL) + ';\n');

  const real = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'csv=p=0', mp3File], { encoding: 'utf8' }).trim();
  console.log(`台词 ${lines.length} 条（新合成 ${lines.length - cached}，命中缓存 ${cached}）`);
  console.log(`时间轴 ${TOTAL.toFixed(2)}s，音轨 ${real.toFixed(2)}s → ${mp3File}`);
  if (Math.abs(real - TOTAL) > 0.2) console.log('警告：音轨与时间轴长度差超过 0.2s，检查 ffmpeg 是否正常');
  console.log('已写 timeline_data.js —— 现在去 shots.js 里按句子挂镜头');
  process.exit(0);
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
