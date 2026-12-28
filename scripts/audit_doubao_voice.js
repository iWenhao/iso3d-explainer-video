#!/usr/bin/env node
/**
 * audit_doubao_voice.js — 配音「音轨专检」机检与证据提取器（配音独立审查 Agent 的客观传感器）。
 *
 * 通吃豆包原生配音与 Edge 兜底配音（只依赖工程 audio/voice.wav + audio/timeline.json + script.js，与 TTS 引擎无关）。
 * 本脚本只产客观证据，不替代独立审查 Agent 下 P0/P1 结论：
 *   1) ASR 回译：全片 ASR 字序列与原稿全文字序列做「全局 LCS 序列对齐」决定每个 ASR 字归属哪一句
 *      （彻底免疫 ASR 字幕片时间戳后移、跨句合并片、句间均摊误差导致的假多字/假漏字）。
 *      比对对象是原稿 zh（不是锁音稿 say）：内置极少数零歧义同音组（如「振/震」）免打扰；其余一切差异交审查 Agent 判。
 *   2) 逐句 PCM 声学扫描（20ms 帧自适应 RMS）+ 对齐字位置感知停顿判定：
 *      非标点字间停 ≥380ms 或标点处停 ≥650ms 才触发停顿嫌疑；尾音能量比、字均语速比供参考。
 *   3) 全部嫌疑句用 ffmpeg 直接从 voice.wav 切片导出独立 mp3（<out>/suspect_lines/句NNN.mp3），供一键抽听终审。
 *
 * 跨宿主 ASR 后端（用户可能换 WorkBuddy / Trae / 千问 / Qoder 等，不绑死豆包）：
 *   - 宿主自行转写后直传（最通用，非豆包宿主首选）：宿主 Agent 用自己的语音转写工具转写 voice.wav，存成 JSON
 *       { "subtitles": [ { "start_time": 0.2, "end_time": 2.5, "subtitle_text": "..." } ] }
 *     （兼容 start/end/text、startTime/endTime/text 与 segments 数组），再跑：
 *       node audit_doubao_voice.js <工程> --asr-json asr_result.json
 *   - 命令模板：--asr-cmd "your_asr_cli --in {input} --out {output}"（或环境变量 ISO3D_ASR_CMD），
 *     {input} 为 voice.wav 绝对路径，{output} 为期望写出的 JSON 路径。
 *   - mediakit（默认 auto 探测）：本机有 mediakit-cli（豆包客户端自带）时自动调用 asr-subtitles + query-task。
 *   - 全不可用：自动降级纯 PCM 声学扫描并在报告明示「未做文字级听写核验」，绝不谎称听过内容。
 *
 * 用法：
 *   node audit_doubao_voice.js <工程目录> [--out DIR] [--no-asr] [--asr-backend auto|mediakit|cmd|none]
 *                             [--asr-json FILE] [--asr-cmd "CMD_TEMPLATE"]
 *
 * 禁令：豆包原生配音禁跑 Edge 专用的 scripts/audit_tts.js；任何环境禁用 analyze_audio 工具做配音质检（会创建妙记并通知用户）。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

function parseArgs(argv) {
  const pos = [];
  const opt = { out: null, noAsr: false, asrJson: null, asrCmd: null, asrBackend: 'auto' };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') opt.out = argv[++i];
    else if (a === '--no-asr') { opt.noAsr = true; opt.asrBackend = 'none'; }
    else if (a === '--asr-json') opt.asrJson = argv[++i];
    else if (a === '--asr-cmd') { opt.asrCmd = argv[++i]; if (opt.asrBackend === 'auto') opt.asrBackend = 'cmd'; }
    else if (a === '--asr-backend') opt.asrBackend = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node audit_doubao_voice.js <工程目录> [--out DIR] [--no-asr] [--asr-backend MODE] [--asr-json FILE] [--asr-cmd CMD]');
      process.exit(0);
    } else if (!a.startsWith('--')) pos.push(a);
    else { console.error('未知参数: ' + a); process.exit(2); }
  }
  return { pos, opt };
}

const { pos, opt } = parseArgs(process.argv);
if (!pos.length) { console.error('缺少 <工程目录>'); process.exit(2); }
const root = path.resolve(pos[0]);
const outDir = opt.out ? path.resolve(opt.out) : path.join(root, '_chk', 'voice_audit');
const linesDir = path.join(outDir, 'suspect_lines');
fs.mkdirSync(linesDir, { recursive: true });

const scriptPath = path.join(root, 'script.js');
const tlPath = path.join(root, 'audio', 'timeline.json');
const voicePath = path.join(root, 'audio', 'voice.wav');
for (const p of [scriptPath, tlPath, voicePath]) {
  if (!fs.existsSync(p)) { console.error('缺少必需文件: ' + p); process.exit(2); }
}
const SCRIPT = new Function('window', fs.readFileSync(scriptPath, 'utf8') + '\n;return window.SCRIPT;')({});
const tl = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
const marks = tl.marks || [];
if (!Array.isArray(SCRIPT) || marks.length !== SCRIPT.length) {
  console.error(`句数不匹配：script.js 共 ${SCRIPT.length} 句，timeline.json marks 共 ${marks.length} 个。请先重拼配音。`);
  process.exit(2);
}

// ---------- 读取 voice.wav PCM ----------
function readWavPcm(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF') throw new Error('不是 RIFF WAV: ' + file);
  let off = 12, fmtTag = 1, ch = 1, sr = 24000, bits = 16, pcm = null;
  while (off < b.length - 8) {
    const id = b.toString('ascii', off, off + 4);
    const sz = b.readUInt32LE(off + 4);
    const body = b.subarray(off + 8, Math.min(b.length, off + 8 + sz));
    if (id === 'fmt ') { fmtTag = body.readUInt16LE(0); ch = body.readUInt16LE(2); sr = body.readUInt32LE(4); bits = body.readUInt16LE(14); }
    else if (id === 'data') { pcm = body; break; }
    off += 8 + sz + (sz % 2);
  }
  if (!pcm || fmtTag !== 1 || bits !== 16) throw new Error('仅支持 16-bit PCM WAV');
  return { pcm, ch, sr };
}
const wav = readWavPcm(voicePath);
const { sr, ch } = wav;
const samples = new Int16Array(wav.pcm.buffer, wav.pcm.byteOffset, wav.pcm.length >> 1);

function getRangePcm(t0, t1) {
  const s0 = Math.max(0, Math.round(t0 * sr));
  const s1 = Math.min(Math.floor(samples.length / ch), Math.round(t1 * sr));
  const out = new Int16Array(Math.max(0, s1 - s0));
  for (let i = 0; i < out.length; i++) out[i] = samples[(s0 + i) * ch];
  return out;
}

const DIGITS = { '0': '零', '1': '一', '2': '二', '3': '三', '4': '四', '5': '五', '6': '六', '7': '七', '8': '八', '9': '九' };
function normText(s) {
  return String(s || '').replace(/[0-9]/g, d => DIGITS[d] || d).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
}
function countChars(s) { return normText(s).length; }

// 零多音歧义同音组（宁精勿滥；不在表内的一律交审查 Agent 判）
const HOMOPHONE_GROUPS = [
  '振震', '漂飘', '它他她', '专砖', '簧黄', '筒桶', '尼泥', '气汽', '像向', '细系', '度渡', '阻组'
];
const HOMO_MAP = new Map();
for (const g of HOMOPHONE_GROUPS) for (const c of g) HOMO_MAP.set(c, g);
function sameSound(a, b) { return a === b || (HOMO_MAP.get(a) || '').includes(b); }

// ---------- 1. 逐句 PCM 声学扫描 ----------
const FRAME = Math.round(sr * 0.02);
function rmsOf(arr, a, b) {
  let s = 0;
  for (let i = a; i < b; i++) { const v = arr[i] / 32768; s += v * v; }
  return b > a ? Math.sqrt(s / (b - a)) : 0;
}
const lineStats = SCRIPT.map((l, i) => {
  const m = marks[i];
  const pcm = getRangePcm(m.t0, m.t1);
  const n = pcm.length, nFrames = Math.floor(n / FRAME);
  const fRms = [];
  for (let f = 0; f < nFrames; f++) fRms.push(rmsOf(pcm, f * FRAME, (f + 1) * FRAME));
  const sorted = fRms.slice().sort((a, b) => a - b);
  const rmsMed = sorted.length ? sorted[Math.floor(sorted.length * 0.65)] : 0;
  const thr = Math.max(0.006, rmsMed * 0.15);
  const pauses = [];
  let runStart = -1;
  for (let f = 0; f <= nFrames; f++) {
    const silent = f < nFrames ? fRms[f] < thr : true;
    if (silent && runStart < 0) runStart = f;
    if (!silent && runStart >= 0) {
      const durMs = Math.round((f - runStart) * 20);
      if (durMs >= 120) {
        const s0 = m.t0 + runStart * 0.02, s1 = s0 + durMs / 1000;
        pauses.push({ atMs: Math.round(runStart * 20), durMs, absStart: s0, absEnd: s1 });
      }
      runStart = -1;
    }
  }
  const tailSamples = Math.min(n, Math.round(sr * 0.06));
  const headRatio = rmsMed > 0 ? +(rmsOf(pcm, 0, Math.min(n, Math.round(sr * 0.06))) / rmsMed).toFixed(2) : 0;
  const tailRatio = rmsMed > 0 ? +(rmsOf(pcm, n - tailSamples, n) / rmsMed).toFixed(2) : 0;
  const dur = +(m.t1 - m.t0).toFixed(3), nChar = countChars(l.zh || l.say || '');
  return { dur, nChar, rmsMed: +rmsMed.toFixed(4), pauses, headRatio, tailRatio };
});
const rates = lineStats.map(s => (s.nChar > 0 ? s.dur / s.nChar : 0)).filter(x => x > 0).sort((a, b) => a - b);
const rateMed = rates.length ? rates[Math.floor(rates.length / 2)] : 0.25;

// ---------- 2. ASR 多后端获取 ----------
function runMediakit(args, timeoutMs) {
  let lastErr = null;
  for (const bin of ['mediakit-cli.exe', 'mediakit-cli']) {
    try {
      return execFileSync(bin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs || 180000, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { lastErr = e; if (e.code !== 'ENOENT') break; }
  }
  throw lastErr || new Error('mediakit-cli 不可用');
}
function extractJson(str) {
  try { return JSON.parse(str); } catch (_) {}
  const m = str.match(/\{[\s\S]*\}/);
  if (m) return JSON.parse(m[0]);
  throw new Error('输出非 JSON: ' + str.slice(0, 200));
}
function normalizeSubtitles(j) {
  const arr = Array.isArray(j) ? j : (j.subtitles || j.segments || (j.data && (j.data.subtitles || j.data.segments)) || []);
  if (!Array.isArray(arr)) return [];
  return arr.map(x => ({
    start_time: Number(x.start_time ?? x.start ?? x.startTime ?? 0),
    end_time: Number(x.end_time ?? x.end ?? x.endTime ?? x.start_time ?? x.start ?? 0),
    subtitle_text: String(x.subtitle_text ?? x.text ?? x.word ?? '')
  })).filter(x => x.subtitle_text && Number.isFinite(x.start_time));
}

let asrStatus = 'disabled';
let subtitles = [];
const voiceSt = fs.statSync(voicePath);
const headBuf = Buffer.alloc(65536);
const fd = fs.openSync(voicePath, 'r'); fs.readSync(fd, headBuf, 0, 65536, 0); fs.closeSync(fd);
const baseKey = crypto.createHash('sha1').update(Buffer.concat([headBuf, Buffer.from(String(voiceSt.size) + ':' + Math.round(voiceSt.mtimeMs))])).digest('hex');
const cachePath = path.join(outDir, 'asr_cache.json');

if (opt.asrJson) {
  try {
    subtitles = normalizeSubtitles(JSON.parse(fs.readFileSync(path.resolve(opt.asrJson), 'utf8')));
    asrStatus = 'ok_external_json (' + subtitles.length + ' 条字幕片段)';
  } catch (e) { asrStatus = 'unavailable: --asr-json 读取失败 ' + e.message; }
} else if (opt.asrBackend !== 'none') {
  const cmdTemplate = opt.asrCmd || process.env.ISO3D_ASR_CMD || '';
  const useMode = opt.asrBackend === 'cmd' ? 'cmd' : opt.asrBackend;
  const wantMediakit = (useMode === 'auto' || useMode === 'mediakit') && !cmdTemplate;
  const cacheTag = wantMediakit ? 'mediakit-v1' : ('cmd-v1:' + cmdTemplate);
  const fullKey = crypto.createHash('sha1').update(baseKey + '|' + cacheTag).digest('hex');
  let hit = null;
  if (fs.existsSync(cachePath)) {
    try { const c = JSON.parse(fs.readFileSync(cachePath, 'utf8')); if (c.key === fullKey && Array.isArray(c.subtitles)) hit = c; } catch (_) {}
  }
  if (hit) {
    subtitles = normalizeSubtitles(hit.subtitles);
    asrStatus = 'cache_hit (' + subtitles.length + ' 条字幕片段)';
  } else if (cmdTemplate && (useMode === 'cmd' || useMode === 'auto')) {
    try {
      const outJsonPath = path.join(outDir, 'asr_cmd_output.json');
      if (fs.existsSync(outJsonPath)) fs.unlinkSync(outJsonPath);
      const shellCmd = cmdTemplate.replace(/\{input\}/g, '"' + voicePath + '"').replace(/\{output\}/g, '"' + outJsonPath + '"');
      execFileSync(shellCmd, { shell: true, encoding: 'utf8', timeout: 300000, stdio: ['ignore', 'pipe', 'pipe'] });
      if (!fs.existsSync(outJsonPath)) throw new Error('命令执行后未生成 {output} 文件: ' + outJsonPath);
      subtitles = normalizeSubtitles(JSON.parse(fs.readFileSync(outJsonPath, 'utf8')));
      fs.writeFileSync(cachePath, JSON.stringify({ key: fullKey, subtitles }, null, 2), 'utf8');
      asrStatus = 'ok_custom_cmd (' + subtitles.length + ' 条字幕片段)';
    } catch (e) { asrStatus = 'unavailable: 自定义 --asr-cmd 执行失败 ' + String(e.message || e).slice(0, 200); }
  } else if (wantMediakit) {
    try {
      const submitOut = extractJson(runMediakit(['video', 'asr-subtitles', '--audio-url', voicePath], 120000));
      const taskId = submitOut.task_id || (submitOut.data && submitOut.data.task_id);
      if (!taskId) throw new Error('提交未返回 task_id');
      const finalRes = extractJson(runMediakit(['shared', 'query-task', '--task-id', taskId, '--poll-complete'], 300000));
      subtitles = normalizeSubtitles(finalRes);
      if (!subtitles.length && finalRes.status !== 'completed') throw new Error('ASR 任务未完成');
      fs.writeFileSync(cachePath, JSON.stringify({ key: fullKey, subtitles }, null, 2), 'utf8');
      asrStatus = 'ok_mediakit (' + subtitles.length + ' 条字幕片段)';
    } catch (e) {
      asrStatus = 'unavailable: 本机 mediakit ASR 不可用（非豆包宿主无此工具/鉴权属正常）→ ' + String(e.message || e).slice(0, 160);
    }
  }
}
const asrOk = asrStatus.startsWith('ok') || asrStatus.startsWith('cache_hit');

// ---------- 3. 全片序列对齐归句（B 序列 = 原稿全文拼接字序列） ----------
// B 中每个元素记录 {ch, line, idxInLine(去标点原稿字下标), origIdx(含标点原文字下标)}
const B = [];
const lineOrigToNorm = []; // 每句原文字下标 -> 归一化字下标映射（标点不占位）
const lineOrigChars = [];  // 每句原始字符数组（含标点）
for (let i = 0; i < SCRIPT.length; i++) {
  const rawArr = Array.from(l_zh(SCRIPT[i]));
  lineOrigChars.push(rawArr);
  const map = new Array(rawArr.length).fill(-1);
  let normIdx = 0;
  rawArr.forEach((c, oi) => {
    const nc = normText(c);
    if (nc.length) {
      map[oi] = normIdx;
      B.push({ ch: nc, line: i, idxInLine: normIdx, origIdx: oi });
      normIdx++;
    }
  });
  lineOrigToNorm.push(map);
}
function l_zh(l) { return l.zh || l.say || ''; }

// A 序列 = ASR 识别出的所有有效字符按时间顺序排列（每字附估算时间戳用于停顿位置映射）
const A = [];
const VALID_CH = /[a-z0-9\u4e00-\u9fa5]/i;
for (const sub of subtitles) {
  const rawChars = Array.from(String(sub.subtitle_text || ''));
  // 先把数字替换为中文读法并展开
  const expChars = [];
  for (const c of rawChars) {
    if (DIGITS[c]) expChars.push(DIGITS[c]); else expChars.push(c.toLowerCase());
  }
  const valid = expChars.filter(c => VALID_CH.test(c));
  if (!valid.length) continue;
  const st = sub.start_time, en = Math.max(st + 0.05, sub.end_time);
  valid.forEach((chC, k) => { A.push({ ch: chC, t: st + (en - st) * (k + 0.5) / valid.length }); });
}

// 全局 LCS（对齐 A 和 B；同音组视作匹配，防同音字拉低序列位置精度）
const N = A.length, M = B.length;
let globalMatches = []; // [ [aIdx, bIdx], ... ] 按顺序排列的匹配对
if (asrOk && N > 0 && M > 0) {
  const dp = new Uint32Array((N + 1) * (M + 1));
  const W = M + 1;
  for (let i = N - 1; i >= 0; i--) {
    const ai = A[i].ch, row = i * W, nrow = (i + 1) * W;
    for (let j = M - 1; j >= 0; j--) {
      dp[row + j] = sameSound(ai, B[j].ch) ? dp[nrow + j + 1] + 1 : Math.max(dp[nrow + j], dp[row + j + 1]);
    }
  }
  let i = 0, j = 0;
  while (i < N && j < M) {
    if (sameSound(A[i].ch, B[j].ch)) { globalMatches.push([i, j]); i++; j++; }
    else if (dp[(i + 1) * W + j] >= dp[i * W + (j + 1)]) i++;
    else j++;
  }
}

// 归句：A 中每个字找全局匹配到的 B.line；未匹配上的字（ASR 多出的字）跟随上一个匹配字的所属句（若开头则取下句）
const AOwner = new Int32Array(N).fill(-1);
const AMatchedBIdx = new Int32Array(N).fill(-1);
for (const [ai, bi] of globalMatches) { AOwner[ai] = B[bi].line; AMatchedBIdx[ai] = bi; }
// 按未匹配字所处的「原稿缺口 B[bPrev+1 .. bNext-1]」归属：若缺口全属某一句 Q，则这段未匹配 ASR 字正是 Q 的替换误读，归 Q
for (let aStart = 0; aStart < N;) {
  if (AOwner[aStart] >= 0) { aStart++; continue; }
  let aEnd = aStart;
  while (aEnd < N && AOwner[aEnd] < 0) aEnd++;
  // 找前后最近的已匹配 B 下标
  let bPrev = -1, bNext = M;
  for (let q = aStart - 1; q >= 0; q--) if (AMatchedBIdx[q] >= 0) { bPrev = AMatchedBIdx[q]; break; }
  for (let q = aEnd; q < N; q++) if (AMatchedBIdx[q] >= 0) { bNext = AMatchedBIdx[q]; break; }
  // 原稿缺口区间（含 bPrev 之后到 bNext 之前的所有 B 字）
  let linesInGap = new Set();
  for (let bi = bPrev + 1; bi < bNext; bi++) linesInGap.add(B[bi].line);
  let targetLine = -1;
  if (linesInGap.size === 1) {
    targetLine = Array.from(linesInGap)[0];
  } else if (linesInGap.size > 1) {
    // 缺口跨句：按未匹配段时间戳与两句净区间 [t0,t1] 的距离分摊（逐字判）
    for (let k = aStart; k < aEnd; k++) {
      let bestI = -1, bestD = Infinity;
      for (const cand of linesInGap) {
        const c = Math.max(marks[cand].t0, Math.min(marks[cand].t1, A[k].t));
        const d = Math.abs(A[k].t - c);
        if (d < bestD) { bestD = d; bestI = cand; }
      }
      AOwner[k] = bestI >= 0 ? bestI : 0;
    }
    aStart = aEnd;
    continue;
  } else {
    // 缺口为空（纯插入多念的字）：找最近句界，用时间归属
    const nearLine = bPrev >= 0 ? B[bPrev].line : (bNext < M ? B[bNext].line : 0);
    for (let k = aStart; k < aEnd; k++) {
      if (bPrev >= 0 && bNext < M) {
        const midGapT = (marks[B[bPrev].line].t1 + marks[B[bNext].line].t0) / 2;
        AOwner[k] = A[k].t < midGapT ? B[bPrev].line : B[bNext].line;
      } else AOwner[k] = nearLine;
    }
    aStart = aEnd;
    continue;
  }
  for (let k = aStart; k < aEnd; k++) AOwner[k] = targetLine;
  aStart = aEnd;
}

const lineAsrChars = marks.map(() => []); // {ch, t, matched}
for (let k = 0; k < N; k++) lineAsrChars[AOwner[k]].push({ ch: A[k].ch, t: A[k].t, matched: AMatchedBIdx[k] >= 0 });

// ---------- 4. 逐句差异与停顿分析 ----------
const linesReport = [];
for (let i = 0; i < SCRIPT.length; i++) {
  const l = SCRIPT[i], m = marks[i], st = lineStats[i];
  const items = lineAsrChars[i];
  const asrTextFull = items.map(x => x.ch).join('');
  // 从全局对齐中取出落在本句 B 范围内的差异（diffs 用 LCS 全文字比对限定在本句原稿与归句后 ASR 上精确重算）
  const zhNorm = normText(l_zh(l)), asrNorm = items.map(x => x.ch).join('');
  const ops = asrOk ? localDiff(zhNorm, asrNorm) : [];
  const hasDiff = ops.length > 0;

  // 停顿位置判定：看句内每个对齐字的时间戳，找停顿区间两侧最近的对齐原稿字下标，夹逼的原稿子串里是否有标点
  const bItemsForLine = B.filter(b => b.line === i); // 本句 B 元素
  // 建该句内 原稿normIdx -> 时间戳 的对齐映射（从 globalMatches 查）
  const normIdxToTime = new Map();
  for (const [ai, bi] of globalMatches) {
    if (B[bi].line === i) normIdxToTime.set(B[bi].idxInLine, A[ai].t);
  }
  const sortedPairedTimes = Array.from(normIdxToTime.entries()).sort((x, y) => x[0] - y[0]);
  const rawArr = lineOrigChars[i];
  const pauseFlags = [];
  for (const p of st.pauses) {
    if (p.durMs < 180) continue;
    // 找停顿起点之前最后一个对齐字、终点之后第一个对齐字
    let beforeNorm = -1, afterNorm = 99999;
    for (const [ni, t] of sortedPairedTimes) {
      if (t <= p.absStart + 0.03) beforeNorm = ni;
      if (t >= p.absEnd - 0.03 && afterNorm === 99999) afterNorm = ni;
    }
    // 找 beforeNorm / afterNorm 对应的原始含标点下标区间，检查区间里有没有标点
    const o1 = beforeNorm >= 0 ? (lineOrigToNorm[i].indexOf(beforeNorm)) : 0;
    const o2 = afterNorm !== 99999 ? (lineOrigToNorm[i].indexOf(afterNorm)) : rawArr.length - 1;
    let hasPunct = false;
    for (let k = Math.max(0, o1); k <= Math.min(rawArr.length - 1, o2); k++) {
      if (/[，。：、？；,.?!:;]/.test(rawArr[k])) { hasPunct = true; break; }
    }
    if (!hasPunct && p.durMs >= 380) pauseFlags.push(`非标点字间停${p.durMs}ms(句内${(p.atMs / 1000).toFixed(2)}s)`);
    else if (hasPunct && p.durMs >= 650) pauseFlags.push(`标点处停顿${p.durMs}ms偏长`);
  }

  const rateRatio = rateMed && st.nChar ? (st.dur / st.nChar) / rateMed : 1;
  const flags = [];
  if (hasDiff) flags.push('ASR文本差异');
  if (asrOk && asrNorm.length === 0) flags.push('ASR未识别到本句文字');
  if (pauseFlags.length) flags.push('疑似停顿问题:' + pauseFlags.join(','));
  if (st.tailRatio >= 0.58 && hasDiff) flags.push('尾音偏高且伴随文本差异(复核末字)');
  if (st.rmsMed < 0.008) flags.push('全句能量极低');
  if (rateRatio < 0.70 || rateRatio > 1.40) flags.push('字均语速离群');

  linesReport.push({
    line: i + 1, scene: l.scene || '', t0: m.t0, dur: st.dur,
    zh: l_zh(l), say: l.say || l.zh, asrText: asrTextFull || '（无）',
    diffs: ops.map(o => o.op === 'sub' ? `原稿「${o.zh}」→ASR「${o.asr}」` : o.op === 'del' ? `原稿有而ASR未听出「${o.zh}」` : `ASR多出「${o.asr}」`),
    hasDiff, pausesMs: st.pauses.filter(p => p.durMs >= 160).map(p => `${(p.atMs / 1000).toFixed(2)}s处停${p.durMs}ms`),
    tailRatio: st.tailRatio, rateRatio: +rateRatio.toFixed(2), flags
  });
}

function localDiff(aStr, bStr) {
  const a = Array.from(aStr), b = Array.from(bStr);
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Int16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = sameSound(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0, j = 0, cur = null;
  const push = (op, chA, chB) => {
    if (cur && cur.op === op) { cur.zh += chA; cur.asr += chB; }
    else { if (cur) ops.push(cur); cur = { op, zh: chA, asr: chB }; }
  };
  while (i < n || j < m) {
    if (i < n && j < m && sameSound(a[i], b[j])) { if (cur) { ops.push(cur); cur = null; } i++; j++; continue; }
    if (i < n && j < m && dp[i + 1][j + 1] >= dp[i + 1][j] && dp[i + 1][j + 1] >= dp[i][j + 1]) { push('sub', a[i], b[j]); i++; j++; }
    else if (i < n && (j >= m || dp[i + 1][j] >= dp[i][j + 1])) { push('del', a[i], ''); i++; }
    else { push('ins', '', b[j]); j++; }
  }
  if (cur) ops.push(cur);
  return ops.filter(o => o.zh || o.asr);
}

const suspects = linesReport.filter(r => r.flags.length > 0);
const clean = linesReport.filter(r => !r.flags.length);

// 清理旧 mp3 并用 ffmpeg 从原 voice.wav 切嫌疑句（不手写 wav 头，避免 ffmpeg 新版 layout 报错）
try {
  for (const f of fs.readdirSync(linesDir)) if (f.endsWith('.mp3')) fs.unlinkSync(path.join(linesDir, f));
} catch (_) {}
for (const r of suspects) {
  const m = marks[r.line - 1];
  const t0 = Math.max(0, m.t0 - 0.08).toFixed(3), t1 = Math.min(tl.total || m.t1 + 0.5, m.t1 + 0.12).toFixed(3);
  const outMp3 = path.join(linesDir, `句${String(r.line).padStart(3, '0')}.mp3`);
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', voicePath, '-ss', t0, '-to', t1, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '128k', outMp3]);
  } catch (_) {}
}

const summary = {
  total: linesReport.length, asrStatus,
  noFlagCount: clean.length, suspectCount: suspects.length,
  asrDiffCount: linesReport.filter(r => r.hasDiff).length,
  pauseFlagCount: linesReport.filter(r => r.flags.some(f => f.includes('停顿'))).length,
  totalVoiceDuration: tl.total
};
fs.writeFileSync(path.join(outDir, 'voice_audit_report.json'), JSON.stringify({ summary, asrStatus, lines: linesReport }, null, 2), 'utf8');

const md = [];
md.push('# 配音独立审查 · 机检证据报告');
md.push('');
md.push(`- 工程：\`${root}\``);
md.push(`- 总句数：**${summary.total}** ｜ 整轨时长：**${summary.totalVoiceDuration}s**`);
md.push(`- ASR 回译状态：**${asrStatus}**`);
md.push(`- 机检无嫌疑句：**${summary.noFlagCount}** 句 ｜ 需审查 Agent 判定的嫌疑句：**${summary.suspectCount}** 句`);
md.push(`  - 其中：ASR 文本差异 ${summary.asrDiffCount} 句、停顿嫌疑 ${summary.pauseFlagCount} 句`);
md.push('');
md.push('> 判定口径（由独立配音审查 Agent 裁决，机检不自行判 P0/P1）：');
md.push('> 1. 归句方式：全片 ASR 字序列与原稿全文做全局序列对齐后按原稿句归属，免疫 ASR 字幕片尾时间后移/跨句合并；每句差异为该句原稿与归句 ASR 的二次精确对齐。');
md.push('> 2. **同音异字豁免**：读音相同只是选字不同（如「减振→减震」机检已豁免、「阻尼→阻泥」「的/得」同读 de、「专管→砖管」）一律放行；');
md.push('> 3. **异音差异 / 吞字漏字 / 多字 = 真错误（P1）**：如「油挤→有几」、原稿整词漏读或 AI 擅自加字换词；多字差异若紧跟下句原稿首字也可能只是 ASR 切字串音，可听嫌疑 mp3 或对照相邻句差异判断；');
md.push('> 4. **英文词组/缩写**：核对英文全称单词是否念错/漏念（连续字母连写、大小写差异已归一化不算差异）；ASR 把英文缩写听成谐音字时结合上下文判读音；');
md.push('> 5. **停顿**：已用对齐字位置判断停顿两侧原稿子串是否有标点（非标点字间 ≥380ms、标点处 ≥650ms 才列嫌疑），其余短停顿仅作参考；');
md.push('> 6. 拿不准的句子播放 `' + linesDir + '/句NNN.mp3`（或交用户复核该句 mp3），审查结论写入审查报告并给出每句「放行 / 重配(附修改后的 say 或文案建议)」。');
if (!asrOk) {
  md.push('');
  md.push('> ⚠️ **本次未执行 ASR 文字听写**：当前环境无可用 ASR 后端，报告只含 PCM 声学扫描。非豆包宿主推荐：宿主 Agent 用自己的转写工具转写 `audio/voice.wav` 存为带 `start_time/end_time/subtitle_text` 的 JSON 后，重跑 `node audit_doubao_voice.js <工程> --asr-json <JSON路径>`；若无任何 ASR 工具，所有句子的错字核验须靠宿主音频理解抽听或用户抽听，严禁声称已做文字级听写核验。');
}
md.push('');
md.push('## 一、机检无嫌疑句清单（抽检参考）');
md.push(clean.map(r => `#${r.line}`).join('、') || '无');
md.push('');
md.push('## 二、需审查 Agent 逐句裁决的嫌疑句（共 ' + suspects.length + ' 句）');
md.push('');
for (const r of suspects) {
  md.push(`### 句 ${r.line}（t=${r.t0.toFixed(2)}s，净长 ${r.dur}s）｜标记：${r.flags.join('、')}`);
  md.push(`- 场景：${r.scene}`);
  md.push(`- 原稿 zh：${r.zh}`);
  md.push(`- 喂给 TTS 的 say：${r.say}`);
  md.push(`- ASR 听写（全局序列对齐归句）：${r.asrText}`);
  if (r.diffs.length) md.push(`- 字符差异点：${r.diffs.join('；')}`);
  md.push(`- 声学数据：句内≥160ms停顿 [${r.pausesMs.join('、') || '无'}]；尾音能量比 ${r.tailRatio}；字均语速比(全片中位=1) ${r.rateRatio}`);
  md.push('');
}
fs.writeFileSync(path.join(outDir, 'voice_audit_summary.md'), md.join('\n'), 'utf8');

console.log(JSON.stringify(summary, null, 2));
console.log('机检报告：' + path.join(outDir, 'voice_audit_summary.md'));
console.log('嫌疑句独立试听 mp3 目录：' + linesDir);
process.exit(0);
