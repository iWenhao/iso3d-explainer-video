'use strict';
/* ============================================================
 * 音轨合成：配乐（默认科技感电子；可按选题换编曲风格，混音/ducking 逻辑不变）+ 音效（whoosh / 冲击 / 提示音）
 * 纯 Node 合成，无外部素材；最后与配音混音。
 * 用法：node dump_shots.js && node audio.js
 *   - 章节卡（镜头里显式写 card: true）只铺底、不打鼓；严禁用 /^章/ 匹配镜头名（会误伤章1·xx 分段首镜）
 *   - 开篇段（第一章之前）鼓点减半
 *   - 转场音效按 shots.json 里的 trans 自动打
 *   - 提示音写在 audio/sfx.json，兼容两种格式（没有就不打）：
 *       旧格式 [[秒, MIDI音高], ...] → 轻提示音 blip；
 *       新格式 [{ "t": 秒, "type": "clack", "label": "说明" }, ...] → 低沉机械卡扣 mechClack（机械题材推荐，数量克制在 3 处左右）
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SR = 44100;
/* 时间轴：优先读 make_audio.js 写出的 audio/timeline.json；没有就退回 timeline_data.js */
function loadTL() {
  const f = path.join(__dirname, 'audio/timeline.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const src = fs.readFileSync(path.join(__dirname, 'timeline_data.js'), 'utf8');
  return new Function('window', src + '\n;return window.TL;')({});
}
const TL = loadTL();
const SH = JSON.parse(fs.readFileSync(path.join(__dirname, 'shots.json'), 'utf8'));
const TOTAL = TL.total;
const N = Math.ceil((TOTAL + 1.5) * SR);
const L = new Float32Array(N), R = new Float32Array(N);

/* ---------- 基础 ---------- */
const TAU = Math.PI * 2;
function add(buf, t0, dur, fn, pan = 0, gain = 1) {
  const i0 = Math.max(0, Math.floor(t0 * SR));
  const n = Math.min(N - i0, Math.floor(dur * SR));
  const gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n; i++) {
    const v = fn(i / SR, i);
    L[i0 + i] += v * gl; R[i0 + i] += v * gr;
  }
}
function addStereo(t0, dur, fnL, fnR, gain = 1) {
  const i0 = Math.max(0, Math.floor(t0 * SR));
  const n = Math.min(N - i0, Math.floor(dur * SR));
  for (let i = 0; i < n; i++) { L[i0 + i] += fnL(i / SR) * gain; R[i0 + i] += fnR(i / SR) * gain; }
}
/* 简易一阶低通，cutoff 可运行时调整 */
function mkLP(cutoff) {
  let a = 1 - Math.exp(-TAU * cutoff / SR), y = 0;
  const f = v => { y += a * (v - y); return y; };
  f.set = v => { a = 1 - Math.exp(-TAU * v / SR); };
  return f;
}
/* 白噪声（可复现） */
let seed = 12345;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; }
const noise = () => rnd();

const midi = n => 440 * Math.pow(2, (n - 69) / 12);
const env = (t, a, d, s, r, dur) => {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * (t - a) / d;
  if (t < dur - r) return s;
  return Math.max(0, s * (dur - t) / r);
};

/* ---------- 乐器 ---------- */
function kick(t, gain = 1) {
  add(L, t, 0.32, tt => {
    const f = 48 + 90 * Math.exp(-tt * 38);
    const e = Math.exp(-tt * 13);
    return Math.sin(TAU * f * tt) * e * 0.9 + (tt < 0.01 ? noise() * 0.25 : 0);
  }, 0, gain);
}
function hat(t, gain = 1, pan = 0.2) {
  let prev = 0;
  add(L, t, 0.07, tt => {
    const x = noise();
    const hp = x - prev; prev = x;
    return hp * Math.exp(-tt * 70) * 0.5;
  }, pan, gain);
}
function clap(t, gain = 1) {
  add(L, t, 0.16, tt => {
    const e = Math.exp(-tt * 30) + 0.6 * Math.exp(-Math.abs(tt - 0.012) * 200);
    return noise() * e * 0.35;
  }, -0.1, gain);
}
function bass(t, dur, note, gain = 1) {
  const f = midi(note);
  const filt = mkLP(320);
  add(L, t, dur, tt => {
    const x = Math.sin(TAU * f * tt) + 0.5 * Math.sin(TAU * 2 * f * tt) + 0.25 * Math.sin(TAU * 3 * f * tt);
    return filt(x) * env(tt, 0.008, 0.12, 0.7, 0.08, dur) * 0.55;
  }, 0, gain);
}
function pad(t, dur, notes, gain = 1) {
  notes.forEach((n, k) => {
    const f = midi(n);
    const filt = mkLP(1100);
    const det = 1 + (k % 2 === 0 ? 0.004 : -0.004);
    const pan = (k / (notes.length - 1 || 1)) * 1.2 - 0.6;
    add(L, t, dur, tt => {
      const x = Math.sin(TAU * f * det * tt) + 0.45 * Math.sin(TAU * 2 * f * det * tt) + 0.2 * Math.sin(TAU * 3 * f * tt);
      return filt(x) * env(tt, 0.5, 0.4, 0.85, 0.7, dur) * 0.16;
    }, pan, gain);
  });
}
function pluck(t, note, gain = 1, pan = 0) {
  const f = midi(note);
  add(L, t, 0.4, tt => {
    const e = Math.exp(-tt * 11);
    return (Math.sin(TAU * f * tt) + 0.35 * Math.sin(TAU * 2 * f * tt)) * e * 0.3;
  }, pan, gain);
  /* 延迟回声 */
  add(L, t + 0.3, 0.3, tt => (Math.sin(TAU * f * tt) * Math.exp(-tt * 14) * 0.12), -pan, gain);
  add(L, t + 0.6, 0.25, tt => (Math.sin(TAU * f * tt) * Math.exp(-tt * 16) * 0.06), pan, gain);
}

/* ---------- 音效 ---------- */
function whoosh(t, gain = 1, dur = 0.55, up = true) {
  const filt = mkLP(800);
  add(L, t - dur * 0.55, dur, tt => {
    const u = tt / dur;
    const e = Math.sin(Math.PI * u) ** 2;
    const sweep = up ? (u * u) : (1 - u) * (1 - u);
    const f = 300 + 5200 * sweep;
    filt.set(f);
    return noise() * e * 0.32 * (0.4 + sweep);
  }, up ? 0.35 : -0.35, gain);
}
function impact(t, gain = 1) {
  add(L, t, 1.2, tt => {
    const f = 34 + 60 * Math.exp(-tt * 16);
    return Math.sin(TAU * f * tt) * Math.exp(-tt * 3.2) * 0.9 + noise() * Math.exp(-tt * 26) * 0.25;
  }, 0, gain);
}
function riser(t, dur = 0.9, gain = 1) {
  const filt = mkLP(500);
  add(L, t - dur, dur, tt => {
    const u = tt / dur;
    filt.set(400 + 6500 * u * u);
    return noise() * u * u * 0.28;
  }, 0, gain);
}
function blip(t, note = 76, gain = 1, pan = 0) {
  const f = midi(note);
  add(L, t, 0.18, tt => Math.sin(TAU * f * tt) * Math.exp(-tt * 26) * 0.3, pan, gain);
}
/* 低沉机械卡扣闷响（锁框落锁 / 大数字落位 / 红章作废；替代清脆木槌高音提示音） */
function mechClack(t, gain = 1) {
  const lp = mkLP(950);
  add(L, t, 0.26, tt => {
    const body = (Math.sin(TAU * 72 * tt) * Math.exp(-tt * 22) + Math.sin(TAU * 95 * tt) * Math.exp(-tt * 28) * 0.6) * 0.55;
    const box = Math.sin(TAU * 265 * tt) * Math.exp(-tt * 45) * 0.18;
    const click = lp(noise()) * Math.exp(-tt * 120) * 0.9;
    const rebound = tt > 0.046 ? Math.sin(TAU * 130 * (tt - 0.046)) * Math.exp(-(tt - 0.046) * 40) * 0.16 : 0;
    return (body + box + click + rebound) * 0.85;
  }, 0, gain);
}

/* ============================================================
 * 编曲
 * ============================================================ */
const BPM = 100, BEAT = 60 / BPM, BAR = BEAT * 4;
const CHORDS = [
  { bass: 45, notes: [57, 60, 64, 67] },   // Am7
  { bass: 41, notes: [53, 57, 60, 64] },   // Fmaj7
  { bass: 48, notes: [55, 60, 64, 67] },   // C
  { bass: 43, notes: [55, 59, 62, 67] },   // G
];

/* 章节卡时间段（只铺底，不打鼓）：只看显式 card:true，绝不按 /^章/ 匹配 */
const isCard = s => s.card === true || s.card === 'true';
const CARDS = SH.shots.filter(isCard).map(s => [s.t0 - 0.3, s.t1]);
const inCard = t => CARDS.some(([a, b]) => t >= a && t <= b);
const firstCard = SH.shots.find(isCard);
const hookEnd = firstCard ? firstCard.t0 : 0;

const bars = Math.ceil(TOTAL / BAR);
for (let b = 0; b < bars; b++) {
  const t0 = b * BAR;
  if (t0 > TOTAL) break;
  const ch = CHORDS[Math.floor(b / 2) % 4];
  const hook = t0 < hookEnd;
  const card = inCard(t0 + BAR / 2);
  const outro = t0 > TOTAL - 9;

  /* 铺底和弦 */
  pad(t0, BAR + 0.5, ch.notes, card ? 1.15 : (hook ? 0.9 : 0.75));

  /* 贝斯 */
  if (!card && !hook) {
    for (let i = 0; i < 8; i++) {
      const tt = t0 + i * BEAT / 2;
      if (i % 2 === 0 || i === 3 || i === 7) bass(tt, BEAT / 2 * 0.9, ch.bass + (i === 7 ? 7 : 0), 0.9);
    }
  } else if (hook) {
    bass(t0, BAR * 0.9, ch.bass, 0.55);
  }

  /* 鼓 */
  if (!card && !outro) {
    const kg = hook ? 0.55 : 0.95;
    for (let i = 0; i < 4; i++) {
      const tt = t0 + i * BEAT;
      if (hook && i % 2 === 1) continue;
      kick(tt, kg);
      if (!hook) {
        hat(tt + BEAT / 2, 0.7, 0.25);
        hat(tt + BEAT / 4, 0.35, -0.25);
        hat(tt + BEAT * 0.75, 0.35, -0.25);
        if (i === 1 || i === 3) clap(tt, 0.8);
      }
    }
  }

  /* 琶音 */
  if (!card) {
    const seq = [0, 1, 2, 3, 2, 1, 3, 2];
    for (let i = 0; i < 8; i++) {
      const tt = t0 + i * BEAT / 2;
      const n = ch.notes[seq[i] % ch.notes.length] + 12;
      pluck(tt, n, hook ? 0.5 : (outro ? 0.45 : 0.7), (i % 2 === 0 ? -0.35 : 0.35));
    }
  }
}

/* ---------- 音效：按镜头转场 ---------- */
SH.shots.forEach((s, i) => {
  if (i === 0) return;
  if (isCard(s)) {
    riser(s.t0, 0.9, 0.9);
    impact(s.t0, 1.0);
  } else if (s.trans === 'flash') {
    whoosh(s.t0, 0.8, 0.5, true);
    impact(s.t0, 0.45);
  } else if (s.trans === 'zoom' || s.trans === 'blur') {
    whoosh(s.t0, 0.7, 0.45, i % 2 === 0);
  } else {
    whoosh(s.t0, 0.35, 0.28, i % 2 === 0);
  }
});
/* 大数字出现的提示音 */
const sfxFile = path.join(__dirname, 'audio/sfx.json');
const BLIPS = fs.existsSync(sfxFile) ? JSON.parse(fs.readFileSync(sfxFile, 'utf8')) : [];
BLIPS.forEach(item => {
  if (Array.isArray(item)) { blip(item[0], item[1], 0.8, 0.2); return; }
  if (!item || typeof item.t !== 'number') return;
  if (item.type === 'clack') mechClack(item.t, item.gain || 0.85);
  else blip(item.t, item.note || 76, item.gain || 0.8, 0);
});

/* ---------- 配音闪避（ducking） ---------- */
const duck = new Float32Array(N);
for (let i = 0; i < N; i++) duck[i] = 1;
TL.marks.forEach(m => {
  const a = Math.max(0, Math.floor((m.t0 - 0.25) * SR)), b = Math.min(N, Math.floor((m.t1 + 0.35) * SR));
  for (let i = a; i < b; i++) duck[i] = 0.42;
});
/* 平滑 */
{
  let y = 1;
  const a = 1 - Math.exp(-TAU * 4 / SR);
  for (let i = 0; i < N; i++) { y += a * (duck[i] - y); duck[i] = y; }
}
/* 整体淡入淡出 */
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let g = duck[i];
  if (t < 1.2) g *= t / 1.2;
  if (t > TOTAL - 3.5) g *= Math.max(0, (TOTAL - t) / 3.5);
  L[i] *= g; R[i] *= g;
}

/* ---------- 写 WAV ---------- */
function writeWav(file, l, r) {
  const n = l.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r[i] * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}
/* 限幅 */
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
/* 峰值先归一到 0.72（封顶放大 4 倍）：低通冷 pad 原始峰值常只有 0.2 左右，不归一会被 mix 音量与 ducking 压到听不见 */
const norm = peak > 0.001 ? Math.min(0.72 / peak, 4.0) : 1;
for (let i = 0; i < N; i++) { L[i] *= norm; R[i] *= norm; }
writeWav(path.join(__dirname, 'audio/bgm.wav'), L, R);
console.log('bgm.wav 峰值', peak.toFixed(3), '时长', (N / SR).toFixed(1) + 's');

/* ---------- 混音：配音 + 配乐 ---------- */
const out = path.join(__dirname, 'audio/mix.wav');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error',
  '-i', path.join(__dirname, 'audio/voice.mp3'),
  '-i', path.join(__dirname, 'audio/bgm.wav'),
  '-filter_complex',
  '[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=1.4[v];' +
  '[1:a]volume=0.38[b];' +
  '[v][b]amix=inputs=2:duration=first:dropout_transition=0,loudnorm=I=-16:TP=-1.5:LRA=11[o]',
  '-map', '[o]', '-ar', '44100', out], { stdio: 'inherit' });
console.log('混音完成', out);
