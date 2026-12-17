'use strict';
/* ============================================================
 * 镜头级通用组件（shotlib）
 * 放这里的东西都是「每期都会用到」的：章节卡、数据卡、贴地巨字、柱状图与动力总成的装配、2D 叠加层组件。
 * 本片专属的排版写在 shots.js 里，不要往这里堆。
 * ============================================================ */

/* 立体柱：把柱子升到 H 高（配合 E.back / E.out 做生长动画） */
function setBar(b, H) {
  const m = b.userData.bar;
  m.scale.y = Math.max(0.001, H);
  m.position.y = H / 2;
  b.userData.h = H;
}

/* 动力总成装配：决定哪些部件可见、哪几条能量流在跑。
 * o = { eng, p1, p3, bat:'small'|'big', clutch, t, roll, flow:{eng,bat,whl,gen,engP1,direct,regen} } */
function ptSetup(rig, o = {}) {
  const u = rig.userData;
  u.pEng.visible = o.eng !== false;
  u.pP1.visible = !!o.p1;
  u.pP3.visible = !!o.p3;
  u.pBat.visible = o.bat === 'small';
  u.pBatBig.visible = o.bat === 'big';
  u.clutch.visible = !!o.clutch;
  const f = o.flow || {};
  const upd = (name, t, on, sp) => u[name].userData.update(t, on ? 1 : 0, sp || 0.4);
  upd('fEng', o.t || 0, f.eng);
  upd('fBat', o.t || 0, f.bat);
  upd('fWhl', o.t || 0, f.whl);
  upd('fGen', o.t || 0, f.gen);
  upd('fEngP1', o.t || 0, f.engP1);
  upd('fDirect', o.t || 0, f.direct);
  upd('fRegen', o.t || 0, f.regen);
  u.ch.userData.spin(o.t || 0, o.roll === false ? 0 : 1.6);
}

/* 贴地透视巨字（样片标志性元素）：带 skew 的压扁大字，用来做「一个数字砸下来」
 * o.f 可换字体：默认 F.num（黑体数字），想用毛笔 / 手写就传 F.brush / F.hand（字重自动按 400） */
function floorText(g, s, x, y, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  g.save();
  g.globalAlpha *= a;
  const fs = o.fs || 300;
  g.translate(x, y);
  g.transform(1, 0, o.skew === undefined ? -0.42 : o.skew, o.sy === undefined ? 0.5 : o.sy, 0, 0);
  g.scale(o.scale || 1, o.scale || 1);
  g.font = font({ fs, w: 900, f: o.f || F.num });
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const grd = g.createLinearGradient(0, -fs / 2, 0, fs / 2);
  grd.addColorStop(0, o.c0 || '#ffffff'); grd.addColorStop(1, o.c1 || 'rgba(255,255,255,.3)');
  g.fillStyle = grd;
  if (o.glow !== null) { g.shadowColor = o.glow || 'rgba(0,200,180,.65)'; g.shadowBlur = 46; }
  g.fillText(s, 0, 0);
  g.restore();
}

/* 引言卡：全片第 1 镜。一句引言（引用 / 背景判断）+ 出处，浅色地面，首帧就在动。
 * o = { quote, source, en, line, to, lead, tail, rig, update, cam, accent, chap, fs }
 *   quote  引言正文（凝练版，≤24 字；口播这一句要转述，不要和字幕同一句）
 *   source 出处，例：'—— 中国汽车流通协会，2024'（可省）
 *   rig / update / cam  想让模型在引言里动起来时传；不传就只画浅色地面
 *   chap   进度条第 0 段的标签，默认「引言」
 *   font   引言正文字体，默认楷体 F.kai；想更醒目可传 F.brush（毛笔）或 F.hand（手写）
 *   默认 trans: 'cut'——第 1 镜不能用 fade，淡入会让首帧发暗；首帧在动靠的是负延迟入场 */
function introCard(o) {
  const acc = o.accent || C.teal;
  const qf = o.font || F.kai;
  const x = 200, maxW = W - 2 * x - 30;
  shot({
    name: o.name || '引言',
    chap: o.chap || '引言',
    line: o.line, to: o.to, lead: o.lead === undefined ? 0 : o.lead,
    tail: o.tail, t0: o.t0, t1: o.t1,
    rig: o.rig, bg: o.rig ? undefined : 'floor', trans: o.trans || 'cut',
    update: o.update,
    cam: o.cam || ((lt, dur) => { const u = lt / dur; return isoCam(lerp(34, 42, E.io(u)), 26, 40, [0, 0, 0], 1.5); }),
    draw(g, lt) {
      /* 正文最多两行：先按 96px 排，放不下就缩字号 */
      let fs = o.fs || 96, ls = [];
      for (;;) {
        ls = []; let cur = '';
        for (const ch of String(o.quote || '')) {
          const t = cur + ch;
          if (cur && measure(g, t, { fs, w: 900, f: qf }) > maxW) { ls.push(cur); cur = ch; } else cur = t;
        }
        if (cur) ls.push(cur);
        if (ls.length <= 2 || fs <= 60) break;
        fs -= 6;
      }
      const y0 = ls.length > 1 ? 400 : 460;
      /* 负延迟：第 0 帧引言已经在入场，不是空画面 */
      const a = P(lt, -0.12, 0.5, E.out5);
      g.save(); g.globalAlpha = P(lt, -0.16, 0.4);
      g.font = font({ fs: 280, f: qf }); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillStyle = acc; g.fillText('“', x - 46, y0 + 40);
      g.restore();
      ls.forEach((s, i) => txt(g, s, x + (1 - a) * 50, y0 + i * fs * 1.34, { fs, w: 900, f: qf, color: C.ink, a }));
      const ry = y0 + (ls.length - 1) * fs * 1.34 + fs * 0.72;
      g.save(); g.globalAlpha = P(lt, 0.1, 0.5);
      g.fillStyle = acc; g.fillRect(x, ry, 560 * P(lt, 0.1, 0.7, E.io), 4);
      g.restore();
      if (o.source) txt(g, o.source, x, ry + 66, { fs: 34, w: 600, color: C.dim, a: P(lt, 0.3, 0.4) });
      if (o.en) txt(g, o.en, x, ry + (o.source ? 112 : 66), { fs: 27, w: 600, color: C.faint, a: P(lt, 0.42, 0.4), ls: 1 });
    },
  });
}

/* 章节卡：浅色地面 + 描边章节号 + 衬线大标题。
 * 镜头名必须是 '章N·标题'，进度条靠它自动分段。
 * o = { no:'01', title, en, sub, line, to, lead, tail, accent, tagColor, subColor, chap, font }
 *   chap = 进度条上这一段的标签（这一章讲了什么，≤8 字）；不写就由引擎从本章第一句口播里自动提炼
 *   font = 标题字体，默认衬线 F.serif；相邻两张章节卡要换版式时也可以换字体（F.brush / F.hand）
 *   accent / tagColor / subColor 可选，默认青绿（C.teal / '#04231f' / C.tealD） */
function chapterCard(o) {
  const no = o.no, title = o.title;
  const acc = o.accent || C.teal, accD = o.subColor || C.tealD;
  const tf = o.font || F.serif;
  shot({
    name: o.name || ('章' + no + '·' + title),
    chap: o.chap,
    line: o.line, to: o.to, lead: o.lead === undefined ? -0.3 : o.lead,
    tail: o.tail, t0: o.t0, t1: o.t1,
    bg: 'floor', trans: 'flash',
    cam(lt, dur) { const u = lt / dur; return isoCam(lerp(34, 42, E.io(u)), 26, 40, [0, 0, 0], 1.5); },
    draw(g, lt) {
      const a = P(lt, 0.05, 0.35);
      g.save(); g.globalAlpha = a;
      g.font = `900 300px ${F.num}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.lineWidth = 4; g.strokeStyle = acc; g.strokeText(no, 130, 620);
      g.restore();
      const b = P(lt, 0.18, 0.45);
      tag(g, 520, 330, 'CHAPTER ' + no, { a: b, fs: 28, bg: acc, color: o.tagColor || '#04231f', ls: 3 });
      const c = P(lt, 0.28, 0.5, E.out5);
      txt(g, title, 520 + (1 - c) * 60, 540, { fs: 150, w: 900, f: tf, color: C.ink, a: c });
      const d = P(lt, 0.5, 0.4);
      txt(g, o.en || '', 524, 610, { fs: 34, w: 600, color: C.dim, a: d, ls: 4 });
      if (o.sub) txt(g, o.sub, 524, 670, { fs: 32, w: 600, color: accD, a: P(lt, 0.65, 0.4) });
      g.save(); g.globalAlpha = a;
      g.fillStyle = acc; g.fillRect(130, 720, 760 * P(lt, 0.2, 0.7, E.io), 4);
      g.restore();
    },
  });
}

/* 数据卡片：白底 + 左侧强调条 + 小标题 + 大数字 */
function dataCard(g, x, y, w, h, o = {}) {
  panel(g, x, y, w, h, { a: o.a, accent: o.accent || C.teal });
  if (o.a <= 0.003) return;
  txt(g, o.k, x + 34, y + 54, { fs: 28, w: 700, color: C.dim, a: o.a });
  if (o.v !== undefined) bignum(g, x + 34, y + h - 42, o.v, o.u || '', { fs: o.fs || 96, f: o.f, color: o.color || C.ink, a: o.a, ucolor: C.dim, shadow: null });
}

/* ============================================================
 * 2D 叠加层：全片统一的版式组件
 *   左上 = kicker（这条讲什么），右上 = note（口径），左栏 = titleCard / stat / 卡片
 *   所有文字都落在白底上或画面留白处，不压模型
 * ============================================================ */

/* 左上角小标：一根强调色竖条 + 一行字 */
function kicker(g, s, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  const x = o.x === undefined ? 96 : o.x, y = o.y === undefined ? 84 : o.y;
  g.save(); g.globalAlpha *= a;
  g.fillStyle = o.color || C.teal; rr(g, x, y, 7, 38, 3.5); g.fill();
  txt(g, s, x + 24, y + 31, { fs: o.fs || 30, w: 800, color: C.ink, ls: 2 });
  g.restore();
}
/* 右上角口径脚注：数字从哪来、按什么口径算 */
function note(g, s, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  const y = o.y === undefined ? 112 : o.y;
  g.save(); g.globalAlpha *= a;
  g.fillStyle = C.faint; g.beginPath(); g.arc(W - 96 - measure(g, s, { fs: o.fs || 24, w: 600 }) - 22, y - 8, 5, 0, Math.PI * 2); g.fill();
  txt(g, s, W - 96, y, { fs: o.fs || 24, w: 600, color: C.faint, align: 'right' });
  g.restore();
}
/* 标题卡：白底 + 强调条 + 标题 + 副标题，宽度按文字自适应；o.f 可给标题换展示字体（F.brush / F.hand） */
function titleCard(g, lt, title, sub, o = {}) {
  const d = o.d === undefined ? 0.15 : o.d;
  const out = o.out === undefined ? 1 : 1 - P(lt, o.out, 0.2);
  const a = P(lt, d, 0.45) * out;
  if (a <= 0.003) return;
  const x = o.x === undefined ? 96 : o.x, y = o.y === undefined ? 150 : o.y, fs = o.fs || 60;
  const tw = measure(g, title, { fs, w: 900, f: o.f });
  const sw = sub ? measure(g, sub, { fs: 30, w: 600 }) : 0;
  const w = Math.max(tw, sw) + 86, h = sub ? 186 : 128;
  const sl = (1 - P(lt, d, 0.5, E.out5)) * -40;
  g.save(); g.translate(sl, 0);
  panel(g, x, y, w, h, { a, accent: o.accent || C.teal });
  txt(g, title, x + 36, y + (sub ? 80 : 86), { fs, w: 900, f: o.f, color: C.ink, a });
  if (sub) txt(g, sub, x + 38, y + 140, { fs: 30, w: 600, color: C.dim, a: P(lt, d + 0.22, 0.4) * out });
  g.restore();
}
/* 大数字：上方小标题 + 大数字 + 单位 */
function stat(g, x, y, val, unit, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  const fs = o.fs || 150;
  if (o.k) txt(g, o.k, x, y - fs * 0.86, { fs: o.kfs || 30, w: 700, color: C.dim, a });
  bignum(g, x, y, val, unit, { fs, f: o.f, color: o.color || C.ink, a, ucolor: o.ucolor || C.dim, shadow: null, us: o.us });
}
/* 横向对比条：底槽 + 填充 */
function hbar(g, x, y, w, h, p, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  g.save(); g.globalAlpha *= a;
  rr(g, x, y, w, h, h / 2); g.fillStyle = o.track || 'rgba(15,24,32,.09)'; g.fill();
  if (p > 0.003) { rr(g, x, y, Math.max(h, w * clamp(p)), h, h / 2); g.fillStyle = o.color || C.teal; g.fill(); }
  g.restore();
}
/* 环形进度 */
function ring(g, cx, cy, r, p, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  g.save(); g.globalAlpha *= a;
  g.lineCap = 'round'; g.lineWidth = o.lw || r * 0.2;
  g.strokeStyle = o.track || 'rgba(15,24,32,.09)';
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  if (p > 0.003) {
    g.strokeStyle = o.color || C.teal;
    g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p)); g.stroke();
  }
  g.restore();
}
/* 点阵：cols×rows 个圆点，fn(i) 返回颜色（null = 不画） */
function dotGrid(g, x, y, cols, rows, gap, r, fn) {
  for (let i = 0; i < cols * rows; i++) {
    const k = fn(i);
    if (k === null) continue;
    g.fillStyle = k;
    g.beginPath(); g.arc(x + (i % cols) * gap, y + Math.floor(i / cols) * gap, r, 0, Math.PI * 2); g.fill();
  }
}
/* 盾牌（安全 / 防护） */
function shield(g, cx, cy, s, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  g.save(); g.globalAlpha *= a; g.translate(cx, cy); g.scale(s, s);
  g.beginPath();
  g.moveTo(0, -1); g.lineTo(0.82, -0.7); g.lineTo(0.82, 0.05);
  g.quadraticCurveTo(0.8, 0.72, 0, 1.05);
  g.quadraticCurveTo(-0.8, 0.72, -0.82, 0.05);
  g.lineTo(-0.82, -0.7); g.closePath();
  g.fillStyle = o.color || C.teal; g.fill();
  if (o.check !== false) {
    g.strokeStyle = '#fff'; g.lineWidth = 0.16; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-0.38, 0.02); g.lineTo(-0.1, 0.32); g.lineTo(0.42, -0.26); g.stroke();
  }
  g.restore();
}
/* 对勾徽章：圆 + 勾 + 文字 */
function badge(g, x, y, s, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  const col = o.color || C.teal, r = o.r || 34;
  g.save(); g.globalAlpha *= a;
  g.fillStyle = col; g.beginPath(); g.arc(x + r, y + r, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = r * 0.2; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x + r * 0.5, y + r * 1.02); g.lineTo(x + r * 0.88, y + r * 1.4); g.lineTo(x + r * 1.52, y + r * 0.66); g.stroke();
  txt(g, s, x + r * 2 + 18, y + r + 16, { fs: o.fs || 44, w: 900, f: o.f, color: C.ink });
  g.restore();
}
/* 常用机位：方位角缓动 + 推近；pan > 0 把模型整体右推 */
function camMove(a0, a1, el, tgt, z0, z1, pan = 0) {
  return (lt, dur) => {
    const u = E.io(clamp(lt / dur)), z = lerp(z0, z1, u);
    /* 画面下方有字幕和进度条：把模型整体上移到安全区中心 */
    return isoCam(lerp(a0, a1, u), el, 40, [tgt[0], tgt[1] - 110 / (54 * z), tgt[2]], z, pan);
  };
}

/* 把一个 rig 的某些部件整体显示 / 隐藏（纯函数：每帧重设） */
function show(objs, v) { (Array.isArray(objs) ? objs : [objs]).forEach(o => { if (o) o.visible = v; }); }
