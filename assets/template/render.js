'use strict';
/* ============================================================
 * 逐帧渲染：多进程分段 → ffmpeg 编码 → 拼接 + 混音
 * 用法：node render.js [--workers N] [--from 0] [--seconds 10] [--out 成片.mp4] [--crf 18] [--gl 2]
 *   --seconds 只渲染前 N 秒，用来验证管线；正式渲染放后台跑。
 *   默认用显卡（硬件 WebGL）：单进程约 70ms/帧（--gl 2），CPU 占用约三成；
 *   没有显卡时自动回退软件光栅，此时默认 4 进程、约 1.3s/帧。ISO3D_RENDER=sw 可强制软件光栅。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFileSync } = require('child_process');
const { openPage, parseArgs } = require('./cdp3');

const a = parseArgs(process.argv.slice(2));
const FPS = +(a.fps || 30);
const OUT = path.resolve(a.out || '成片.mp4');
const AUDIO = path.resolve(a.audio || 'audio/mix.wav');
const TMP = path.resolve('_seg');
const CRF = String(a.crf || 18);
/* 3D 层超采样：--gl 2 时 WebGL 画布按 2× 渲染再缩回 1080p（边缘更干净，耗时约翻倍） */
const PAGE = path.resolve('index.html') + (a.gl ? '?gl=' + a.gl : '');

(async () => {
  fs.mkdirSync(TMP, { recursive: true });
  /* 先取总时长，顺便确认用的是显卡还是软件光栅 */
  const probe = await openPage(PAGE);
  const from = +(a.from || 0);
  const total = a.seconds ? Math.min(from + +a.seconds, probe.info.total) : probe.info.total;
  const renderer = probe.renderer, software = probe.software;
  await probe.close();
  const WORKERS = +(a.workers || (software ? 4 : 1));
  const frames = Math.round(total * FPS) - Math.round(from * FPS);
  console.log(`WebGL：${renderer}`);
  console.log(`时长 ${total.toFixed(2)}s，${frames} 帧 @${FPS}fps，${WORKERS} 进程`);

  const per = Math.ceil(frames / WORKERS);
  const t0 = Date.now();
  let done = 0;

  const jobs = [];
  for (let w = 0; w < WORKERS; w++) {
    const f0 = w * per, f1 = Math.min(frames, f0 + per);
    if (f0 >= f1) break;
    const seg = path.join(TMP, `seg_${String(w).padStart(2, '0')}.mp4`);
    jobs.push((async () => {
      const p = await openPage(PAGE);
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error',
        '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', CRF, '-pix_fmt', 'yuv420p',
        '-r', String(FPS), seg], { stdio: ['pipe', 'inherit', 'inherit'] });
      try { os.setPriority(ff.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* 已退出或无权限，保持默认 */ }
      const ffDone = new Promise(r => ff.on('close', r));
      for (let f = f0; f < f1; f++) {
        const d = await p.evalJS(`window.__grab(${((f + Math.round(from * FPS)) / FPS).toFixed(5)},0.93)`, true);
        const buf = Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');
        if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
        done++;
        if (done % 300 === 0) {
          const el = (Date.now() - t0) / 1000;
          console.log(`帧 ${done}/${frames}，已用 ${el.toFixed(0)}s，预计剩余 ${(el / done * (frames - done)).toFixed(0)}s`);
        }
      }
      ff.stdin.end();
      await ffDone;
      await p.close();
      return seg;
    })());
  }

  const segs = await Promise.all(jobs);
  const list = path.join(TMP, 'list.txt');
  fs.writeFileSync(list, segs.map(s => `file '${s.replace(/\\/g, '/')}'`).join('\n'));
  const args = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list];
  if (fs.existsSync(AUDIO)) args.push('-i', AUDIO, '-c:a', 'aac', '-b:a', '192k', '-shortest');
  args.push('-c:v', 'copy', '-movflags', '+faststart', OUT);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
  console.log(`完成 ${OUT}  ${(fs.statSync(OUT).size / 1024 / 1024).toFixed(1)}MB  用时 ${((Date.now() - t0) / 1000 / 60).toFixed(1)} 分钟`);
  process.exit(0);
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
