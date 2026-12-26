'use strict';
/* 全稿声学级 TTS 体检（lint_tts.js 的兜底，抓静态正则抓不到的吞字/误并词/异常停顿）：
 * 做法：对 say 逐句合成 Edge TTS 并开启 WordBoundary 元数据，ffmpeg 解码 PCM，
 *   ① 把每个词边界精确对齐回 say 字位，检查「相邻两词之间没有标点却有 >0.12s 静音缝隙」→ 词内被硬切；
 *   ② 检查「实词单字 20ms 窗口峰值能量 < 邻字均值 28%」→ 疑似吞字（自动排除 不/了/的/个/也/去/住/比 等正常轻声助词）。
 * 注意：词边界的 Duration 只含发音时长、不含标点停顿，所以必须先看两字之间有没有标点再判停顿！
 * 用法：node <skill>/scripts/audit_tts.js <工程目录>
 * 退出码：0 无高风险项（报告同时写入 _chk/tts_precise_audit.json）；1 发现疑似吞字/词内硬切；2 环境错误。
 * Windows 路径注意：调用 node 时必须传 D:/... 或绝对路径，不能传 Git Bash 的 /d/...（会被解析成 d:\d\... 启动即 ENOENT）。 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DIR = path.resolve(process.argv[2] || process.cwd());
function reqLocal(name) {
  try { return require(path.join(DIR, 'node_modules', name)); }
  catch (e) { return require(name); }
}
const { MsEdgeTTS, OUTPUT_FORMAT } = reqLocal('msedge-tts');
const VOICE = process.env.TTS_VOICE || 'zh-CN-YunyangNeural';
const RATE = process.env.TTS_RATE || '+4%';

eval(fs.readFileSync(path.join(DIR, 'script.js'), 'utf8').replace('window.SCRIPT', 'globalThis.SCRIPT'));

function pcmFromWav(buf) {
  let off = 12;
  while (off < buf.length - 8) {
    const id = buf.toString('ascii', off, off + 4), sz = buf.readUInt32LE(off + 4);
    if (id === 'data') { const d = buf.subarray(off + 8, off + 8 + sz); return new Int16Array(d.buffer, d.byteOffset, Math.floor(d.byteLength / 2)); }
    off += 8 + sz + (sz % 2);
  }
  throw new Error('WAV 无 data 块');
}

async function synth(text, attempt = 1) {
  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
    const { audioStream, metadataStream } = await tts.toStream(text, { rate: RATE });
    const chunks = [], metas = [];
    await new Promise((res, rej) => {
      const timer = setTimeout(res, 30000);
      audioStream.on('data', c => chunks.push(c));
      audioStream.on('end', () => { clearTimeout(timer); res(); });
      audioStream.on('error', e => { clearTimeout(timer); rej(e); });
      if (metadataStream) metadataStream.on('data', m => { try { metas.push(JSON.parse(m.toString())); } catch (e) {} });
    });
    const chkDir = path.join(DIR, '_chk');
    fs.mkdirSync(chkDir, { recursive: true });
    const tag = process.pid + '_' + Math.floor(Math.random() * 1e8);
    const mp3 = path.join(chkDir, '_audit_' + tag + '.mp3'), wav = mp3.replace('.mp3', '.wav');
    fs.writeFileSync(mp3, Buffer.concat(chunks));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp3, '-ar', '24000', '-ac', '1', '-f', 'wav', wav]);
    const pcm = pcmFromWav(fs.readFileSync(wav));
    try { fs.unlinkSync(mp3); fs.unlinkSync(wav); } catch (e) {}
    const bounds = [];
    for (const m of metas) for (const x of (m.Metadata || [])) if (x.Type === 'WordBoundary') {
      bounds.push({ text: x.Data.text.Text, len: x.Data.text.Length, t0: x.Data.Offset / 1e7, dur: x.Data.Duration / 1e7 });
    }
    return { pcm, bounds };
  } catch (e) {
    console.error('synth retry', attempt, e.message);
    if (attempt < 4) return synth(text, attempt + 1);
    throw e;
  }
}

const NEUTRAL_OK = new Set(['不', '了', '的', '个', '也', '去', '住', '比', '吗', '呢', '吧', '着', '地', '得']);
function analyze(s, i, say, r) {
  const flags = [];
  let cur = 0;
  const rows = r.bounds.map(b => {
    let pos = say.indexOf(b.text, cur);
    if (pos < 0) pos = cur;
    const charEnd = pos + (b.len || b.text.length);
    cur = charEnd;
    const s0 = Math.max(0, Math.floor(b.t0 * 24000)), e0 = Math.min(r.pcm.length, Math.floor((b.t0 + b.dur) * 24000));
    let sum = 0; for (let k = s0; k < e0; k++) { const v = r.pcm[k] / 32768; sum += v * v; }
    const rms = e0 > s0 ? Math.sqrt(sum / (e0 - s0)) : 0;
    let pk = 0; const win = 480;
    for (let k = s0; k + win <= e0; k += 120) {
      let ss = 0; for (let j = 0; j < win; j++) { const v = r.pcm[k + j] / 32768; ss += v * v; }
      pk = Math.max(pk, Math.sqrt(ss / win));
    }
    return { ...b, pos, charEnd, rms, pk };
  });
  for (let k = 1; k < rows.length; k++) {
    const a = rows[k - 1], b = rows[k];
    const between = say.slice(a.charEnd, b.pos);
    const gap = b.t0 - (a.t0 + a.dur);
    // 词内硬切标准：无标点且缝隙 >0.12s（0.07~0.10s 是 TTS 常见词间微停顿，不要误报）
    if (between.trim() === '' && gap > 0.12) {
      flags.push(`无标点异常缝隙 gap=${gap.toFixed(3)}s: 「${a.text} | ${b.text}」`);
    }
  }
  for (let k = 0; k < rows.length; k++) {
    const b = rows[k];
    if (!/^[\u4e00-\u9fa5]$/.test(b.text) || NEUTRAL_OK.has(b.text)) continue;
    const nb = [];
    if (rows[k - 1]) nb.push(rows[k - 1].pk);
    if (rows[k + 1]) nb.push(rows[k + 1].pk);
    const navg = nb.reduce((s, x) => s + x, 0) / (nb.length || 1);
    if (navg > 0.05 && b.pk < navg * 0.28) {
      flags.push(`疑似吞字 pk=${b.pk.toFixed(3)} vs 邻字均pk=${navg.toFixed(3)} dur=${b.dur.toFixed(2)}s: 「${rows[k - 1] ? rows[k - 1].text : ''}[${b.text}]${rows[k + 1] ? rows[k + 1].text : ''}」`);
    }
  }
  return { idx: i + 1, zh: s.zh, say, flags };
}

(async () => {
  const out = new Array(SCRIPT.length);
  let next = 0, done = 0;
  async function worker() {
    while (next < SCRIPT.length) {
      const i = next++;
      out[i] = analyze(SCRIPT[i], i, SCRIPT[i].say || SCRIPT[i].zh, await synth(SCRIPT[i].say || SCRIPT[i].zh));
      done++;
      if (done % 10 === 0) console.log(`进度 ${done}/${SCRIPT.length}`);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  fs.mkdirSync(path.join(DIR, '_chk'), { recursive: true });
  fs.writeFileSync(path.join(DIR, '_chk', 'tts_precise_audit.json'), JSON.stringify(out, null, 2));
  const bad = out.filter(o => o.flags.length);
  bad.forEach(o => console.log(`#${o.idx} ${o.zh}\n  - ${o.flags.join('\n  - ')}`));
  console.log(`声学体检完成：${bad.length}/${SCRIPT.length} 句有疑似风险，明细见 _chk/tts_precise_audit.json`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
