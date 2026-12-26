'use strict';
/* ============================================================
 * YouTube 多语言外挂字幕导出（固定 9 语种，带时间码 SRT，UTF-8 无 BOM）
 * 触发场景：用户明确要求「YouTube 字幕 / YouTube 多语言字幕 / 上传 YouTube 字幕」。
 * 默认 9 语种：zh-TW、en、fr、de、ja、ko、es、ru、ar
 * （波斯语 fa / 土耳其语 tr / 希伯来语 he 不默认出，用户点名再加，见 --with）。
 *
 * 用法（在视频工程根目录下执行）：
 *   1. 先按口播逐句写好 9 语种译稿 JSON：_chk/youtube_subs.json
 *      格式：{ "zh-TW": ["第1句繁体…", …], "en": ["Line 1…", …], "fr": [...], "de": [...],
 *              "ja": [...], "ko": [...], "es": [...], "ru": [...], "ar": [...] }
 *      - 值可以是长度为句数的数组（下标 0 = 第 1 句），也可以是 { "1": "…", "2": "…" }。
 *      - zh-TW 必须直接写繁体中文（脚本会扫简体残留），不要靠简繁转换丢给机器碰运气。
 *      - en 若省略则回落用 audio/timeline.json 的 lines[i].en（建议仍人工核对精简）。
 *   2. node "<skill>/scripts/export_youtube_subs.js" <工程目录> [--map _chk/youtube_subs.json] [--with fa,tr,he]
 *
 * 产物（<工程>/多语言字幕/，只放交付文件）：
 *   字幕_zh-TW.srt、字幕_en.srt、字幕_fr.srt、字幕_de.srt、字幕_ja.srt、
 *   字幕_ko.srt、字幕_es.srt、字幕_ru.srt、字幕_ar.srt、YouTube上传说明.md
 * 机检：句数完整、每条 ≤2 行、单行宽度不超标、CPS 不超标、时间码递增无重叠、
 *       UTF-8 无 BOM、zh-TW 简体残留扫描。任一不过退出码 1，改译稿到 exit 0 再交付。
 * ============================================================ */
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
function argVal(flag, def) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
}
const root = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : process.cwd());
const mapPath = path.resolve(root, argVal('--map', path.join('_chk', 'youtube_subs.json')));
const withExtra = argVal('--with', '').split(',').map(s => s.trim()).filter(Boolean);

const tlPath = path.join(root, 'audio', 'timeline.json');
if (!fs.existsSync(tlPath)) { console.error('找不到 ' + tlPath + '（请先跑 make_audio.js 生成配音时间轴）'); process.exit(1); }
const tl = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
const N = tl.marks.length;
if (!fs.existsSync(mapPath)) {
  console.error(`找不到译稿底稿 ${mapPath}\n请先写该 JSON：9 个键 zh-TW/en/fr/de/ja/ko/es/ru/ar，每个键是 ${N} 句译文（繁体中文必须直接写繁体）。`);
  process.exit(1);
}
const MAP = JSON.parse(fs.readFileSync(mapPath, 'utf8'));

const LANGS = [
  { code: 'zh-TW', maxW: 38, hardW: 46, cjk: true, cpsLim: 20, yt: 'Chinese (Traditional) 或 Chinese (Traditional, Taiwan)（繁体中文）' },
  { code: 'en', maxW: 86, hardW: 100, cjk: false, cpsLim: 28, yt: 'English（英语，选通用项）' },
  { code: 'fr', maxW: 86, hardW: 100, cjk: false, cpsLim: 28, yt: 'French（法语，选通用项）' },
  { code: 'de', maxW: 84, hardW: 100, cjk: false, cpsLim: 28, yt: 'German（德语）' },
  { code: 'ja', maxW: 46, hardW: 54, cjk: true, cpsLim: 20, yt: 'Japanese（日语）' },
  { code: 'ko', maxW: 46, hardW: 54, cjk: false, cpsLim: 22, yt: 'Korean（韩语）' },
  { code: 'es', maxW: 86, hardW: 100, cjk: false, cpsLim: 28, yt: 'Spanish（西班牙语，选通用项、勿只选拉美）' },
  { code: 'ru', maxW: 86, hardW: 100, cjk: false, cpsLim: 28, yt: 'Russian（俄语）' },
  { code: 'ar', maxW: 88, hardW: 104, cjk: false, cpsLim: 28, yt: 'Arabic（阿拉伯语，标准阿语）' },
];
const OPTIONAL = {
  'zh-CN': { code: 'zh-CN', maxW: 38, hardW: 46, cjk: true, cpsLim: 20, yt: 'Chinese (Simplified)（简体中文，仅用户点名时加，画面已烧简体硬字幕）' },
  fa: { code: 'fa', maxW: 86, hardW: 100, cjk: false, cpsLim: 28, yt: 'Persian (Farsi)（波斯语，伊朗）' },
  tr: { code: 'tr', maxW: 86, hardW: 100, cjk: false, cpsLim: 28, yt: 'Turkish（土耳其语）' },
  he: { code: 'he', maxW: 86, hardW: 100, cjk: false, cpsLim: 28, yt: 'Hebrew（希伯来语，以色列）' },
};
for (const c of withExtra) {
  if (!OPTIONAL[c]) { console.error(`未知扩展语言代码：${c}（支持 ${Object.keys(OPTIONAL).join('/')}）`); process.exit(1); }
  LANGS.push(OPTIONAL[c]);
}

/* 高置信「简体专属字」（在标准繁体中不因词义不同而保留的字；故意不含 里/后/松/卷/准/系/余/着/表/面/制/干 等简繁同形或多义字，避免误报） */
const SIMP_ONLY = new Set(Array.from(
  '两为么买乱亏从会传储冻减凑几刚劲单压双变吗图坏垫处够头实宽对带广开弯弹当总悬挡挤换数无时晒条来标树样档气没满灯点烂烧热焕牺环电画盘码种稳类紧级组细终结绕给缝缩脑补装见观视订让记讲设词话说谁调货质贵车转轮软轴轻载边过这进连迟适选针钢钮铁销门闭问间闸阀随预频颠齐关辆读写听声壮灵难盐厂认识该径围称离线场扬阵键顺胶撑顶挂内发经历长众们爱张响诉态毕'
));

function wUnits(s) {
  let w = 0;
  for (const ch of s) w += ch.codePointAt(0) > 0x2e80 ? 2 : 1;
  return w;
}
const NO_START = '、。，！？：；）」』】%';
function wrapTwo(text, maxW, hardW, isCJK) {
  const t = text.trim();
  const tw = wUnits(t);
  if (tw <= maxW) return { text: t, maxLineW: tw, lines: 1 };
  const cands = [];
  if (isCJK) {
    for (let i = 1; i < t.length; i++) {
      const left = t.slice(0, i), right = t.slice(i);
      if (NO_START.includes(right[0])) continue;
      const bonus = /[。！？，、：；]/.test(left[left.length - 1]) ? 0.8 : 1;
      cands.push({ a: left, b: right, score: Math.max(wUnits(left), wUnits(right)) * bonus });
    }
  } else {
    for (let i = 0; i < t.length; i++) {
      if (t[i] !== ' ') continue;
      const left = t.slice(0, i).trim(), right = t.slice(i + 1).trim();
      if (!left || !right) continue;
      const punctBonus = /[:,;—–\-]/.test(left[left.length - 1]) ? 0.86 : 1;
      cands.push({ a: left, b: right, score: Math.max(wUnits(left), wUnits(right)) * punctBonus });
    }
  }
  if (!cands.length) return { text: t, maxLineW: tw, lines: 1, tooLong: true };
  cands.sort((x, y) => x.score - y.score);
  const best = cands[0];
  const mlw = Math.max(wUnits(best.a), wUnits(best.b));
  return { text: best.a + '\n' + best.b, maxLineW: mlw, lines: 2, tooLong: mlw > hardW };
}

function stamp(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  const r = String(ms % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${r}`;
}

function toLineArray(raw, code) {
  if (Array.isArray(raw)) {
    if (raw.length !== N) throw new Error(`${code} 译文字数=${raw.length}，应为 ${N} 句`);
    return raw;
  }
  if (raw && typeof raw === 'object') {
    const arr = [];
    for (let i = 1; i <= N; i++) arr.push(raw[String(i)]);
    const extra = Object.keys(raw).filter(k => Number(k) < 1 || Number(k) > N);
    if (extra.length) throw new Error(`${code} 存在超出句数的键：${extra.join(',')}`);
    return arr;
  }
  throw new Error(`${code} 译文格式错误（应为数组或 { "1": "…" } 对象）`);
}

const outDir = path.join(root, '多语言字幕');
const chkDir = path.join(root, '_chk');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(chkDir, { recursive: true });

const issues = [];
const summary = {};
const exported = [];

for (const L of LANGS) {
  let src = MAP[L.code];
  if ((src === undefined || src === null) && L.code === 'en') {
    src = tl.lines.map(l => l.en || '');
    console.log('提示：map 未提供 en，已回落使用 timeline.json 的 lines[i].en（请确认英文已按短句精简）。');
  }
  if (!src) { issues.push(`[MISSING] 缺少 ${L.code} 译文（zh-TW 请直接写繁体中文）`); continue; }
  const lines = toLineArray(src, L.code);
  const cues = [];
  const cpsList = [];
  const zhSimpHits = [];
  for (let i = 0; i < N; i++) {
    const m = tl.marks[i];
    const nextT0 = i + 1 < tl.marks.length ? tl.marks[i + 1].t0 : (tl.total || m.t1 + 1);
    const t0 = m.t0;
    const t1 = Math.max(t0 + 0.4, Math.min(nextT0 - 0.04, m.t1 + 0.28));
    const raw = lines[i];
    if (typeof raw !== 'string' || !raw.trim()) { issues.push(`[EMPTY] ${L.code} #${i + 1} 为空`); continue; }
    const clean = raw.replace(/\s*\n\s*/g, ' ').trim();
    const wrapped = wrapTwo(clean, L.maxW, L.hardW, L.cjk);
    if (wrapped.tooLong) issues.push(`[TOO_LONG] ${L.code} #${i + 1} maxLineW=${wrapped.maxLineW}>${L.hardW}: ${clean}`);
    if (L.code === 'zh-TW' || L.code === 'zh-CN') {
      if (L.code === 'zh-TW') {
        for (const ch of clean) if (SIMP_ONLY.has(ch)) zhSimpHits.push(`#${i + 1}「${ch}」: ${clean}`);
      }
    }
    const dur = t1 - t0;
    const nonSpace = clean.replace(/\s/g, '');
    const lenMetric = L.cjk ? Array.from(nonSpace).length : nonSpace.length;
    const cps = lenMetric / dur;
    cpsList.push({ idx: i + 1, cps, dur, len: lenMetric });
    cues.push(`${i + 1}\n${stamp(t0)} --> ${stamp(t1)}\n${wrapped.text}\n`);
  }
  if (zhSimpHits.length) issues.push(`[ZH_TW_SIMP] zh-TW 疑似简体残留 ${zhSimpHits.length} 处（请确认是否简繁同形，非则改繁）：` + zhSimpHits.slice(0, 15).join(' | '));

  const fname = `字幕_${L.code}.srt`;
  const fpath = path.join(outDir, fname);
  fs.writeFileSync(fpath, cues.join('\n'), { encoding: 'utf8' });
  const buf = fs.readFileSync(fpath);
  if (buf[0] === 0xEF && buf[1] === 0xBB) issues.push(`[BOM] ${fname} 带 BOM`);
  const content = buf.toString('utf8');
  const blocks = content.trim().split(/\n\n/);
  let prevEnd = -1, maxLines = 0, badStamp = 0;
  for (const b of blocks) {
    const ls = b.split('\n');
    maxLines = Math.max(maxLines, ls.length - 2);
    const mm = (ls[1] || '').match(/^(\d+):(\d{2}):(\d{2}),(\d{3}) --> (\d+):(\d{2}):(\d{2}),(\d{3})$/);
    if (!mm) { badStamp++; continue; }
    const st = (+mm[1]) * 3600 + (+mm[2]) * 60 + (+mm[3]) + (+mm[4]) / 1000;
    const en = (+mm[5]) * 3600 + (+mm[6]) * 60 + (+mm[7]) + (+mm[8]) / 1000;
    if (en <= st || st < prevEnd - 1e-6) issues.push(`[OVERLAP] ${fname}: ${ls[1]}`);
    prevEnd = en;
  }
  if (blocks.length !== N || maxLines > 2 || badStamp) issues.push(`[STRUCT] ${fname} count=${blocks.length}/${N} maxLines=${maxLines} badStamp=${badStamp}`);
  cpsList.sort((a, b) => b.cps - a.cps);
  for (const x of cpsList) {
    if (x.cps > L.cpsLim) issues.push(`[HIGH_CPS] ${L.code} #${x.idx} ${x.cps.toFixed(1)}/s > ${L.cpsLim}/s（${x.dur.toFixed(2)}s 内 ${x.len} 字，请精简译文）: ${lines[x.idx - 1]}`);
  }
  summary[L.code] = {
    file: fname, count: blocks.length, maxLinesPerCue: maxLines, badStamp, lastEnd: +prevEnd.toFixed(3),
    maxCPS: +(cpsList[0] ? cpsList[0].cps : 0).toFixed(1), cpsLim: L.cpsLim,
    topCPS: cpsList.slice(0, 3).map(x => `${x.cps.toFixed(1)}(#${x.idx},${x.dur.toFixed(2)}s,${x.len}字)`),
  };
  exported.push(L);
}

/* 写 YouTube 上传说明（只含本次实际导出的语种） */
if (exported.length) {
  const totalDur = (tl.total || tl.marks[tl.marks.length - 1].t1).toFixed(3);
  const lastStamp = stamp(Math.max.apply(null, exported.map(L => summary[L.code] ? summary[L.code].lastEnd : 0)));
  const md = [
    `# 多语言 YouTube 字幕上传说明（共 ${exported.length} 条）`,
    '',
    `- 对应时间轴：\`audio/timeline.json\`（${N} 句，成片总时长约 ${totalDur}s）。`,
    `- 全部为 **UTF-8 无 BOM、带时间码的 .srt**，末条结束于 \`${lastStamp}\`。`,
    '- 全部挂在**同一条视频**的多条字幕轨下，一种语言一个文件，不要合并。',
    '',
    '## 一、文件与语言下拉框对照',
    '',
    '| 文件 | YouTube Studio 语言下拉框选择 |',
    '|---|---|',
    ...exported.map(L => `| \`字幕_${L.code}.srt\` | ${L.yt} |`),
    '',
    '## 二、上传步骤（每种语言重复一次）',
    '',
    '1. YouTube Studio → **内容** → 点进视频 → 左侧 **字幕** → **添加语言**。',
    '2. 在该语言行的「字幕」列点 **添加 / 上传文件**。',
    '3. 选 **包含时间码的文件**（不要选「不含时间码」，也不要点「自动同步」）。',
    '4. 选中对应 `.srt`，预览确认首条从 `00:00:00,000` 开始、无重叠后点 **发布**。',
    '',
    '## 三、注意事项',
    '',
    '- **不要额外传简体中文 CC**（除非观众明确要求）：画面底部已烧录简体中文硬字幕，底部 CC 会叠盖硬字幕。海外观众在播放器 CC 菜单手动切语言。',
    '- 阿拉伯语等从右往左语言，YouTube 会自动按 RTL 渲染，不需要手动加方向控制符。',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'YouTube上传说明.md'), md, 'utf8');
}

fs.writeFileSync(path.join(chkDir, 'youtube_subs_report.json'), JSON.stringify({ mapPath, outDir, summary, issues }, null, 2), 'utf8');
console.log(JSON.stringify(summary, null, 2));
console.log(`ISSUES (${issues.length}):`);
issues.forEach(s => console.log('  ' + s));
process.exit(issues.length ? 1 : 0);
