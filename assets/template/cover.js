'use strict';
/* 出封面：成片核验通过后一次出两张——抖音横版 4:3 与竖版 3:4。
 *   node cover.js                       # → 封面_横版4x3.jpg + 封面_竖版3x4.jpg
 *   node cover.js --name 油混为什么火     # → 油混为什么火_封面_横版4x3.jpg + ..._竖版3x4.jpg
 *   node cover.js --only h              # 只出横版（v 只出竖版）
 * 页面较重（要编译材质和阴影），所以多等几秒并轮询 __grab 是否就绪。
 * 出完必须打开看：标题不折行、模型四边不被裁、模型不压标题。 */
const fs = require('fs');
const path = require('path');
const { openPage, parseArgs } = require('./cdp3');

const a = parseArgs(process.argv.slice(2));
const name = a.name ? String(a.name) + '_' : '';
const only = a.only ? String(a.only) : '';
/* --gl 2：封面同样走 3D 层 2× 超采样 */
const GLQ = a.gl ? '?gl=' + a.gl : '';

const JOBS = [
  { key: 'h', page: 'cover_h.html', w: 1440, h: 1080, out: `${name}封面_横版4x3.jpg` },
  { key: 'v', page: 'cover_v.html', w: 1080, h: 1440, out: `${name}封面_竖版3x4.jpg` },
].filter(j => !only || only === j.key);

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
