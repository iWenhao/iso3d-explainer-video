'use strict';
/* 导出 shots.json（含 shots[].chap 与 chapters 分段表），并在页面里用真实 measure() 机检进度条排版与中文字幕宽度。
 * 默认纯中文单行字幕（en 不烧进画面，仅用于 export_srt.js 导出 YouTube 外挂字幕）；设 window.BILINGUAL_SUB=true 才启用旧双行字幕机检。
 * 退出码：0 = 正常；1 = 页面错误或有进度条标签/字幕被缩字过小、截断（须修改后重跑）。 */
const fs = require('fs'), path = require('path');
const { openPage } = require('./cdp3');
(async () => {
  const p = await openPage(path.resolve('index.html'));
  const pg = await p.evalJS(`(() => {
    const bi = typeof window !== 'undefined' && window.BILINGUAL_SUB === true;
    const total = TL.total, barW = W - 120;
    const g = document.createElement('canvas').getContext('2d');
    const chapters = CHAPTERS.map(c => {
      const segW = (c.t1 - c.t0) / total * barW;
      const w = Math.max(18 + 6, segW - 8), maxW = w - 6;
      let label = c.label, fs = 26;
      let mw = measure(g, label, { fs, w: 800 });
      if (mw > maxW) { fs = Math.max(16, Math.floor(fs * maxW / mw)); mw = measure(g, label, { fs, w: 800 }); }
      while (mw > maxW && label.length > 2) { label = label.slice(0, -2) + '…'; mw = measure(g, label, { fs, w: 800 }); }
      return { label: c.label, shown: label, fs, t0: +c.t0.toFixed(3), t1: +c.t1.toFixed(3), segW: +segW.toFixed(1) };
    });
    const shots = SHOTS.map(s => ({ name: s.name || '', chap: s.chap || '', card: s.card === true, t0: s.t0, t1: s.t1, rig: s.rig || '', bg: s.bg || '', trans: s.trans || 'cut' }));
    const maxZw = W - 300, maxEw = W - 316, maxBw = W - 200;
    const subs = TL.lines.map((L, i) => {
      let fs = bi ? 48 : 50, zf = fs;
      const mw = measure(g, L.zh, { fs, w: 800 });
      if (mw > maxZw) zf = Math.max(32, Math.floor(fs * maxZw / mw));
      const zw = measure(g, L.zh, { fs: zf, w: 800 });
      let efs = 25, ew = 0;
      if (bi) {
        const me = measure(g, L.en || '', { fs: efs, w: 600 });
        if (me > maxEw) efs = Math.max(22, Math.floor(efs * maxEw / me));
        ew = measure(g, L.en || '', { fs: efs, w: 600 });
      }
      const bw = Math.min(maxBw, (bi ? Math.max(zw, ew) : zw) + (bi ? 76 : 84));
      const bad = bi ? (bw > maxBw + 0.5 || efs < 24 || zf < 32) : (bw > maxBw + 0.5 || zf < 32);
      return { i: i + 1, zf, efs, zw: Math.round(zw), ew: Math.round(ew), bw: Math.round(bw), bad };
    });
    return { bi, chapters, shots, subs };
  })()`);
  fs.writeFileSync('shots.json', JSON.stringify({ total: p.info.total, chapters: pg.chapters, shots: pg.shots }, null, 1));
  console.log('镜头', pg.shots.length, '| 进度条分段', pg.chapters.length);
  pg.chapters.forEach((c, i) => {
    console.log(`  段${i + 1} [${c.t0.toFixed(2)}–${c.t1.toFixed(2)}s] 宽${c.segW.toFixed(0)}px 标签「${c.label}」→ 实画「${c.shown}」@${c.fs}px`);
  });
  const bad = pg.chapters.filter(c => c.shown !== c.label || c.fs < 26);
  if (pg.chapters.length && pg.chapters[0].label !== '开篇') {
    console.log('警告：第 1 段进度条标签不是「开篇」，而是「' + pg.chapters[0].label + '」');
  }
  if (bad.length) {
    console.log('错误：有 ' + bad.length + ' 段标签被缩字或截成「…」，请缩短标签或调整分段');
  }
  const GENERIC_LAST_LABELS = ['怎么选', '如何挑选', '总结', '结尾'];
  if (pg.chapters.length > 1 && GENERIC_LAST_LABELS.includes(pg.chapters[pg.chapters.length - 1].label)) {
    console.log('警告：末段进度条标签「' + pg.chapters[pg.chapters.length - 1].label + '」过于通用敷衍，请改成「对象+判断问题」（如 空悬值不值 / 减振选哪款）或核心结论');
  }
  if (pg.chapters.some(c => c.t1 - c.t0 > 60)) {
    console.log('提示：存在超过 60s 的超长进度条段，若段内混讲了多个对象/类型，请在类型切换处加段起点镜头');
  }
  const badSubs = pg.subs.filter(s => s.bad);
  const shrunkSubs = pg.bi ? pg.subs.filter(s => s.efs < 25) : [];
  console.log('字幕机检（' + (pg.bi ? '中英双语烧录模式' : '默认纯中文单行模式，英文 en 仅存稿供外挂字幕') + '）：共 ' + pg.subs.length + ' 句；超限 ' + badSubs.length + ' 句；最大字幕框宽 ' + Math.max(...pg.subs.map(s => s.bw)) + 'px（上限 ' + (p.info.w ? p.info.w - 200 : 1720) + 'px）' + (pg.bi ? '；英文缩字 <25px 句数 ' + shrunkSubs.length : ''));
  shrunkSubs.forEach(s => console.log('  提示：第 ' + s.i + ' 句英文缩至 ' + s.efs + 'px'));
  badSubs.forEach(s => console.log('  错误：第 ' + s.i + ' 句中文字幕排版超限（字号 ' + s.zf + 'px / 框宽 ' + s.bw + 'px）'));
  await p.close();
  process.exit((bad.length || badSubs.length) ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
