'use strict';
/* ============================================================
 * 默认音轨合成：赛博低音 Phonk（Cyber Phonk）+ 转场音效 + 人声避让混音
 * 【用户 2026-12-28 拍板硬规则】：「以后做视频的默认背景音乐都是这个」
 * —— 源自《减振软硬篇》第 2 期四风格盲听选定的「选项 2 赛博低音 Phonk」，已验收其带人声 20s 试听。
 * 风格特征：BPM 100 直拍（无 swing），D 小调 Dm→Bb→Gm→A 循环，
 *   808 滑音重低音（带八度泛音保证手机外放可闻）+ 柔化去毛刺牛铃短句 + trap 切分鼓组（非四踩）+ 薄暗 Pad。
 *   禁用回退：严禁擅自换回「马林巴木琴 + Rhodes 电钢琴 + 爵士 swing」暖调 Vlog 风（第 2 期已被用户否掉「不搭」）。
 *
 * 用法（在工程根目录执行）：
 *   node dump_shots.js && node audio.js
 *     → 生成 audio/bgm.wav（已含 ducking 的配乐）与 audio/mix.wav（与配音混音、响度归一后的成片音轨）
 *   node audio.js --preview <startSec> <durSec> <out.mp3>
 *     → 只导出指定时间段「带真实人声 + 本配乐」的混音试听 MP3，不改 audio/bgm.wav 与 audio/mix.wav（换配乐试听用）
 * 注意：
 *   - 章节卡留白只认镜头显式 card === true；严禁用 /^章/ 匹配镜头名（会误伤「章1·FSD」分段首镜）。
 *   - 提示音默认纯 BGM 最稳（audio/sfx.json 写 [] 或不存在即不打）；确需提示音先跟配乐一起出小样给用户试听。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SR = 44100, TAU = Math.PI * 2;
function loadTL() {
  const f = path.join(__dirname, 'audio/timeline.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const src = fs.readFileSync(path.join(__dirname, 'timeline_data.js'), 'utf8');
  return new Function('window', src + '\n;return window.TL;')({});
}
const TL = loadTL();
const SH = JSON.parse(fs.readFileSync(path.join(__dirname, 'shots.json'), 'utf8'));
const TOTAL = TL.total;

const args = process.argv.slice(2);
const pvIdx = args.indexOf('--preview');
const PREVIEW = pvIdx >= 0 ? { start: parseFloat(args[pvIdx + 1] || '0'), dur: parseFloat(args[pvIdx + 2] || '20'), out: args[pvIdx + 3] || path.join(__dirname, 'bgm_preview.mp3') } : null;

const N = Math.ceil((TOTAL + 1.5) * SR);
const L = new Float32Array(N), R = new Float32Array(N);

function add(t0, dur, fn, pan = 0, gain = 1) {
  const i0 = Math.max(0, Math.floor(t0 * SR)); if (i0 >= N) return;
  const n = Math.min(N - i0, Math.floor(dur * SR));
  const gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n; i++) { const v = fn(i / SR, i); L[i0 + i] += v * gl; R[i0 + i] += v * gr; }
}
function mkLP(cutoff) { let a = 1 - Math.exp(-TAU * cutoff / SR), y = 0; const f = v => { y += a * (v - y); return y; }; f.set = v => { a = 1 - Math.exp(-TAU * v / SR); }; return f; }
function mkHP(cutoff) { let a = Math.exp(-TAU * cutoff / SR), y = 0, prevX = 0; return v => { y = a * (y + v - prevX); prevX = v; return y; }; }
let seed = 20261228;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; }
const noise = () => rnd();
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

/* ---------------- 乐器（与验收的 20s 试听参数完全一致） ---------------- */
// 808 滑音重低音：正弦软饱和 + 八度谐波 + 起音音高微下坠
function bass808(t, dur, note, gain) {
  const f0 = midi(note), w = TAU / SR; let ph = 0;
  add(t, dur, tt => {
    const f = f0 * (1 + 0.22 * Math.exp(-tt * 32));
    ph += w * f;
    const s = Math.sin(ph) * 0.9 + Math.sin(ph * 2) * 0.22;
    const env = (tt < 0.012 ? tt / 0.012 : 1) * (tt > dur - 0.06 ? Math.max(0, (dur - tt) / 0.06) : 1) * (0.55 + 0.45 * Math.exp(-tt * 2.5));
    return Math.tanh(s * 1.5) * env * 0.42;
  }, 0, gain);
}
// 柔化去毛刺牛铃（短促金属感但不高亢刺耳）
function cowbell(t, note, gain) {
  const w1 = TAU * midi(note) / SR, w2 = w1 * 1.48; let p1 = 0, p2 = 0; const lp = mkLP(1350);
  add(t, 0.24, tt => {
    p1 += w1; p2 += w2;
    const raw = Math.tanh((Math.sin(p1) + 0.65 * Math.sin(p2)) * 1.5);
    return lp(raw) * (tt < 0.003 ? tt / 0.003 : 1) * Math.exp(-tt * 16) * 0.22;
  }, -0.1, gain);
}
function kick(t, gain = 0.95) {
  let ph = 0;
  add(t, 0.3, tt => { ph += TAU * (48 + 115 * Math.exp(-tt * 48)) / SR; return Math.tanh(Math.sin(ph) * 1.35) * Math.exp(-tt * 13) * 0.55; }, 0, gain);
}
function clap(t, gain) {
  const hp = mkHP(900), lp = mkLP(2900);
  add(t, 0.16, tt => (lp(hp(noise())) * 0.65 + Math.sin(TAU * 195 * tt) * 0.25) * Math.exp(-tt * 30) * 0.42, 0.05, gain);
  add(t + 0.024, 0.14, tt => lp(hp(noise())) * Math.exp(-tt * 26) * 0.18, -0.05, gain);
}
function hat(t, g, pan = 0.22) {
  const hp = mkHP(7000);
  add(t, 0.04, tt => hp(noise()) * Math.exp(-tt * 110) * 0.14, pan, g);
}
function darkPadBar(t0, dur, notes, gain = 1) {
  notes.forEach((n, k) => {
    const w = TAU * midi(n) / SR; let p = 0; const lp = mkLP(340);
    add(t0, dur, tt => {
      p += w; const ph = (p / TAU) % 1;
      return lp(2 * ph - 1) * (tt < 0.6 ? tt / 0.6 : 1) * (tt > dur - 0.5 ? Math.max(0, (dur - tt) / 0.5) : 1) * 0.05;
    }, (k - 1.5) * 0.2, gain);
  });
}
function softImpact(t, gain = 1) {
  let phase = 0; const lp = mkLP(420);
  add(t, 0.85, tt => { const f = 38 + 44 * Math.exp(-tt * 24); phase += TAU * f / SR; return (Math.sin(phase) * Math.exp(-tt * 4.6) * 0.6 + lp(noise()) * Math.exp(-tt * 11) * 0.2) * 0.7; }, 0, gain);
}
function lightWhoosh(t, gain = 1, dur = 0.32) {
  const filt = mkLP(900);
  add(t - dur * 0.5, dur, tt => { const u = tt / dur, e = Math.sin(Math.PI * u) ** 2; filt.set(300 + 2400 * u); return noise() * e * 0.18; }, 0.25, gain);
}

/* ---------------- 编曲：BPM 100，4/4 直拍（无 swing），每 2 小节换一个和弦 ---------------- */
const BPM = 100, BEAT = 60 / BPM, BAR = BEAT * 4, S16 = BEAT / 4;
const CHORDS = [
  { bass: 26, notes: [38, 45, 50, 53], bells: [62, 65, 69, 67, 62] }, // Dm
  { bass: 34, notes: [46, 53, 58, 62], bells: [65, 69, 72, 70, 65] }, // Bb
  { bass: 31, notes: [43, 50, 55, 58], bells: [67, 70, 74, 72, 67] }, // Gm
  { bass: 33, notes: [45, 52, 57, 61], bells: [69, 73, 76, 74, 69] }, // A
];

// 按真实章节块（chap 变化）提取段起点，严禁 /^章/ 猜镜头名
const SECTION_STARTS = (() => {
  const out = []; let prev = null;
  for (const s of (SH.shots || [])) {
    const c = s.chap || s.scene || '';
    if (c !== prev) { if (s.t0 > 0.2 && c !== '开篇') out.push(s.t0); prev = c; }
  }
  return out;
})();
const FIRST_SEC = SECTION_STARTS.length ? SECTION_STARTS[0] : Infinity;

// 显式 card===true 章节卡留白区间（轻收敛，不抽成死寂）
const CARD_SPANS = [];
for (const s of (SH.shots || [])) {
  if (s.card === true) {
    const nxt = (SH.shots || []).find(x => x.t0 > s.t0 + 0.05);
    CARD_SPANS.push([s.t0, nxt ? nxt.t0 : Math.min(TOTAL, s.t0 + 4)]);
  }
}
const inCard = t => CARD_SPANS.some(([a, b]) => t >= a && t < b);

const bars = Math.ceil(TOTAL / BAR) + 1;
for (let b = 0; b < bars; b++) {
  const t0 = b * BAR;
  if (t0 >= TOTAL) break;
  const ch = CHORDS[Math.floor(b / 2) % 4];
  const hookSoft = t0 < 6.0; // 前 6 秒鼓减半蓄力（不按章节位置乱猜）
  const card = inCard(t0 + BAR * 0.5);
  const outro = t0 > TOTAL - 6.0;

  darkPadBar(t0, BAR + 0.2, ch.notes, card ? 1.25 : 1);

  if (card) {
    // 显式章节卡：只留底 Pad + 长 808 低音，不打鼓
    bass808(t0, BAR * 0.85, ch.bass + 12, 0.62);
    continue;
  }

  // 808 bass（hook 段 6 秒后正常律动）
  if (hookSoft) {
    bass808(t0, BAR * 0.85, ch.bass + 12, 0.7);
  } else {
    bass808(t0, BEAT * 1.45, ch.bass + 12, 0.95);
    bass808(t0 + BEAT * 1.75, BEAT * 0.75, ch.bass + 12, 0.8);
    bass808(t0 + BEAT * 2.5, BEAT * 1.3, ch.bass + 12, 0.92);
  }

  // 鼓组：trap 切分 kick（非四踩），clap 在 2、4 拍，轻 hat
  if (hookSoft) {
    kick(t0, 0.6);
  } else if (!outro) {
    kick(t0); kick(t0 + BEAT * 1.75); kick(t0 + BEAT * 2.5);
  } else {
    kick(t0, 0.75);
  }
  if (!hookSoft && !outro) { clap(t0 + BEAT, 0.85); clap(t0 + BEAT * 3, 0.85); }
  if (!hookSoft) {
    for (let e = 0; e < 8; e++) hat(t0 + e * (BEAT / 2), e % 2 ? 0.34 : 0.22, 0.22);
    if (b % 2 === 1 && !outro) for (let r = 0; r < 6; r++) hat(t0 + BEAT * 3 + r * (BEAT / 6), 0.22 + r * 0.02, -0.15);
  }

  // 牛铃乐句（hook 前 6 秒留白让钩子人声先立住；收尾最后 6 秒牛铃渐稀）
  if (!hookSoft && !outro) {
    const pat = [0, 3, 6, 10, 12, 14], steps = [0, 2, 3, 5, 6, 7];
    pat.forEach((st, idx) => cowbell(t0 + st * S16, ch.bells[steps[idx] % ch.bells.length], b % 2 === 0 ? 0.52 : 0.42));
  }
}

// 轻空间回声 + 章节起点同族过门（低频冲击 + 重 kick + 牛铃首音，无木琴风铃）
{
  const d = Math.round(0.23 * SR);
  for (let i = d; i < N; i++) { L[i] += L[i - d] * 0.18 * 0.7; R[i] += R[i - d] * 0.18 * 0.7; }
}
SECTION_STARTS.forEach((t, i) => {
  const ch = CHORDS[Math.floor((t / BAR) / 2) % 4];
  softImpact(t, 0.5);
  kick(t, 0.9);
  cowbell(t + 0.01, ch.bells[0], 0.62);
});

// 切镜音效：仅 flash / zoom / blur 打轻 whoosh，普通 cut 保持 BGM 干净律动
(SH.shots || []).forEach((s, i) => {
  if (i === 0 || s.card === true) return;
  if (SECTION_STARTS.some(t => Math.abs(t - s.t0) < 0.05)) return;
  if (s.trans === 'flash') lightWhoosh(s.t0, 0.5, 0.34);
  else if (s.trans === 'zoom' || s.trans === 'blur') lightWhoosh(s.t0, 0.35, 0.28);
});

// 提示音（audio/sfx.json 默认 [] 为空即完全不打；不支持旧版高音木槌密集提示）
const sfxFile = path.join(__dirname, 'audio/sfx.json');
const BLIPS = fs.existsSync(sfxFile) ? JSON.parse(fs.readFileSync(sfxFile, 'utf8')) : [];
if (Array.isArray(BLIPS) && BLIPS.length) {
  BLIPS.forEach(item => {
    const t = Array.isArray(item) ? item[0] : (item && item.t);
    if (typeof t !== 'number') return;
    cowbell(t, 57, 0.4); // 仅用户明确要求提示音时给低音量柔化音，非木槌脆响
  });
}

/* ---------------- 峰值归一（先归一到 0.85 再乘 ducking，与试听口径一致） ---------------- */
let pk = 0;
for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
const norm = pk > 0 ? 0.85 / pk : 1;
for (let i = 0; i < N; i++) { L[i] *= norm; R[i] *= norm; }

/* ---------------- 人声闪避 ducking：口播期 0.34、句间 0.56，平滑后叠首尾淡入淡出 ---------------- */
{
  const duck = new Float32Array(N);
  for (let i = 0; i < N; i++) duck[i] = 0.56;
  (TL.marks || []).forEach(m => {
    const a = Math.max(0, Math.floor((m.t0 - 0.18) * SR)), b = Math.min(N, Math.floor((m.t1 + 0.24) * SR));
    for (let i = a; i < b; i++) duck[i] = 0.34;
  });
  let y = 0.56; const a = 1 - Math.exp(-TAU * 4.5 / SR);
  for (let i = 0; i < N; i++) { y += a * (duck[i] - y); duck[i] = y; }
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    let f = 1;
    if (t < 0.3) f = t / 0.3;
    if (t > TOTAL - 1.8) f *= Math.max(0, (TOTAL - t) / 1.8);
    L[i] *= duck[i] * f; R[i] *= duck[i] * f;
  }
}

/* ---------------- 标准 PCM 16bit WAV 写入（44 字节头） ---------------- */
function writeWav(file, l, r, startIdx = 0, count) {
  const n = count === undefined ? (l.length - startIdx) : count;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l[startIdx + i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r[startIdx + i] * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

const BGM_MIX_CHAIN = 'highpass=f=45,equalizer=f=1800:t=q:w=1.2:g=-6,lowpass=f=8000,volume=0.42';

if (PREVIEW) {
  const s0 = Math.max(0, Math.floor(PREVIEW.start * SR)), n = Math.min(N - s0, Math.floor(PREVIEW.dur * SR));
  const pw = path.join(__dirname, 'audio/_preview_bgm_tmp.wav');
  writeWav(pw, L, R, s0, n);
  execFileSync('ffmpeg', ['-y', '-v', 'error',
    '-ss', String(PREVIEW.start), '-t', String(n / SR), '-i', path.join(__dirname, 'audio/voice.mp3'),
    '-i', pw,
    '-filter_complex',
    `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=1.35[v];[1:a]${BGM_MIX_CHAIN}[b];[v][b]amix=inputs=2:duration=first:dropout_transition=0,loudnorm=I=-16:TP=-1.5:LRA=11[o]`,
    '-map', '[o]', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '192k', PREVIEW.out], { stdio: 'inherit' });
  fs.unlinkSync(pw);
  console.log('BGM 试听小样已生成（未改动正片 mix.wav）:', PREVIEW.out, `时长 ${(n / SR).toFixed(2)}s`);
} else {
  const bgmOut = path.join(__dirname, 'audio/bgm.wav'), mixOut = path.join(__dirname, 'audio/mix.wav');
  writeWav(bgmOut, L, R);
  console.log('bgm.wav 已生成（赛博低音 Phonk，已含 ducking），时长', (N / SR).toFixed(1) + 's');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error',
    '-i', path.join(__dirname, 'audio/voice.mp3'),
    '-i', bgmOut,
    '-filter_complex',
    `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=1.35[v];[1:a]${BGM_MIX_CHAIN}[b];[v][b]amix=inputs=2:duration=first:dropout_transition=0,loudnorm=I=-16:TP=-1.5:LRA=11[o]`,
    '-map', '[o]', '-ar', '44100', mixOut], { stdio: 'inherit' });
  console.log('混音完成（赛博低音 Phonk 默认 BGM）:', mixOut);
}
