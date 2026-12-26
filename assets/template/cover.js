'use strict';
/* 出封面：默认出抖音横版 4:3 + 竖版 3:4（纯中文）。
 *   node cover.js                                 # → 封面_横版4x3.jpg + 封面_竖版3x4.jpg（抖音默认）
 *   node cover.js --name 油混为什么火              # → 油混为什么火_封面_横版4x3.jpg + ..._竖版3x4.jpg
 *   node cover.js --only b --gl 2                  # → 封面_B站16x9.jpg（哔哩哔哩 16:9 纯中文）
 *   node cover.js --only w --gl 2                  # → 封面_YouTube16x9.jpg（YouTube 16:9 中英双语）
 *   node cover.js --only b,w --gl 2                # 多张同出（--only 支持逗号分隔）
 * 页面较重（要编译材质和阴影），所以多等几秒并轮询 __grab 是否就绪。
 * 出完必须打开看：标题不折行/不裁字、英文大小合适、模型四边不被裁、模型不压字。 */
const fs = require('fs');
const path = require('path');
const { openPage, parseArgs } = require('./cdp3');

const a = parseArgs(process.argv.slice(2));
const name = a.name ? String(a.name) + '_' : '';
const only = a.only ? String(a.only).split(',').map(s => s.trim()).filter(Boolean) : [];
/* --gl 2：封面同样走 3D 层 2× 超采样 */
const GLQ = a.gl ? '?gl=' + a.gl : '';

const JOBS = [
  { key: 'h', page: 'cover_h.html', w: 1440, h: 1080, out: `${name}封面_横版4x3.jpg` },
  { key: 'v', page: 'cover_v.html', w: 1080, h: 1440, out: `${name}封面_竖版3x4.jpg` },
  { key: 'b', page: 'cover_b.html', w: 1920, h: 1080, out: `${name}封面_B站16x9.jpg` },
  { key: 'w', page: 'cover_w.html', w: 1920, h: 1080, out: `${name}封面_YouTube16x9.jpg` },
].filter(j => only.length ? only.includes(j.key) : (j.key === 'h' || j.key === 'v'));

(async () => {
  for (const j of JOBS) {
    const p = await openPage(path.resolve(j.page) + GLQ, { width: j.w, height: j.h, wait: 6000 });
    try {
      for (let i = 0; i < 40; i++) {
        if (await p.evalJS('typeof window.__grab') === 'function') break;
        await new Promise(r => setTimeout(r, 500));
      }
      const d = await p.evalJS('window.__grab(-60,0.95)', true);
      fs.writeFileSync(path.resolve(j.out), Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'));
      console.log('ok', j.out, `${j.w}x${j.h}`);
    } finally {
      await p.close();
    }
  }
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
