'use strict';
/* ============================================================
 * 每个镜头抓一帧，并拼成联系表（必须真的把图打开看）
 * 用法：node sheet.js [--frac 0.62] [--out _chk/shots] [--cols 4] [--rows 4]
 *   frac：抓镜头时长的哪个位置（0.62 避开入场与收尾）
 * 产物：_chk/shots/00.jpg … 与 _chk/shots/sheet_1.jpg …
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { openPage, parseArgs } = require('./cdp3');

const a = parseArgs(process.argv.slice(2));
const frac = +(a.frac || 0.62), outDir = a.out || '_chk/shots';
const cols = +(a.cols || 4), rows = +(a.rows || 4);
/* --gl 2：3D 层 2× 超采样（与 render.js --gl 2 保持一致） */
const PAGE = path.resolve('index.html') + (a.gl ? '?gl=' + a.gl : '');

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const p = await openPage(PAGE);
  const st = p.info.shotTimes;
  console.log('镜头数', st.length, '总时长', p.info.total.toFixed(2));
  for (let i = 0; i < st.length; i++) {
    const s = st[i];
    const t = s.t0 + (s.t1 - s.t0) * frac;
    const d = await p.evalJS('window.__grab(' + t.toFixed(3) + ',0.85)', true);
    fs.writeFileSync(path.join(outDir, String(i).padStart(2, '0') + '.jpg'),
      Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'));
  }
  await p.close();

  /* 拼联系表：文件名必须连续编号，ffmpeg 的 image2 才认 */
  for (const f of fs.readdirSync(outDir)) if (/^sheet_.*\.jpg$/.test(f)) fs.unlinkSync(path.join(outDir, f));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1',
    '-i', path.join(outDir, '%02d.jpg'),
    '-vf', `scale=480:270,tile=${cols}x${rows}`, '-q:v', '3',
    path.join(outDir, 'sheet_%d.jpg')], { stdio: 'inherit' });
  console.log('已抓', st.length, '帧 →', outDir, '（联系表 sheet_*.jpg）');
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
