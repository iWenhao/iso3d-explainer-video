'use strict';
/* ============================================================
 * 本片分镜（示例）
 * 每个镜头 = 一段 3D 机位 + 一层 2D 叠加图形。
 * 写法约定：
 *   - 时间不要手抄：写 line（从第几句开口）或 to（持续到第几句说完）
 *   - 进度条切段：第 1 镜 chap:'开篇'；每个内容段第一镜写 name:'章N·对象名' + chap:'对象名' + line:该段首句 + lead:0
 *   - 章节卡（chapterCard）默认只是画面卡片、不切进度条段；卡上写 card:true 供配乐留白识别
 *   - 文字压在模型上时，用 panel() 垫白底，或用 cam 的 pan 把模型推到另一侧
 * 【正式开工前整段替换本文件】
 * ============================================================ */

/* ---------- 引言卡（可选、默认不用）：只有引言够强够贴题、能当钩子时，才取消下面注释并放第 1 镜 ----------
 * 注意：若启用引言卡挂 line 0，下面第一镜需相应改为 line: 1 起（或调整 lead 避开重叠）。
introCard({
  quote: '引言原文（按需才用，不超过二十四字）',
  source: '—— 引言出处',
  en: 'OPTIONAL INTRO QUOTE',
  line: 0, to: 0,
});
---------------------------------------------------------------------------------------------------------------- */

/* ---------- 第 1 镜默认：直接进开篇英雄镜头，一个数字砸下来（首帧在动、cut 无淡入） ---------- */
shot({
  name: '开篇·一个数字', chap: '开篇', line: 0, to: 0, lead: -0.08, trans: 'cut',
  rig: 'chart',
  update(rig, lt) {
    const hs = [lerp(0, 2.7, P(lt, -0.14, 0.7, E.back)), lerp(0, 0.45, P(lt, -0.06, 0.65, E.back)), lerp(0, 2.0, P(lt, -0.1, 0.7, E.back))];
    rig.userData.bars.forEach((b, i) => { if (i < 3) setBar(b, hs[i]); });
    rig.userData.bars[3].visible = false;
  },
  /* pan > 0：把模型整体推到右边，给左侧文字让位 */
  cam(lt, dur) { const u = lt / dur; return isoCam(lerp(34, 46, E.io(u)), 26, 40, [0, 1.7, 0], lerp(2.0, 2.3, E.io(u)), 2.2); },
  draw(g, lt) {
    const names = ['A', 'B', 'C'], vals = ['-48%', '-5.8%', '+36%'], cols = [C.red, C.orange, C.teal];
    RIGS.chart.userData.bars.forEach((b, i) => {
      if (i > 2) return;
      const a = P(lt, 0.3 + i * 0.28, 0.4);
      const p = projObj(b, V3(0, b.userData.h + 0.25, 0));
      txt(g, vals[i], p.x, p.y - 8, { fs: 62, w: 900, f: F.num, align: 'center', color: cols[i], a });
      const q = projObj(b, V3(0, 0, 0.75));
      txt(g, names[i], q.x, q.y + 44, { fs: 34, w: 700, align: 'center', color: C.ink, a });
    });
    tag(g, 150, 150, '示例数据 · 三个柱子', { a: P(lt, 1.5, 0.45), fs: 34, bg: C.ink, color: '#fff' });
  },
});

/* ---------- 引线标签：指着模型上的某个部件说话 ---------- */
shot({
  name: '开篇·整车', line: 1, trans: 'zoom',
  rig: 'car',
  update(rig, lt) { rig.userData.spin(lt, 2.2); },
  cam(lt, dur) { const u = lt / dur; return isoCam(lerp(30, 42, E.io(u)), 22, 40, [0, 1.0, 0], lerp(3.0, 3.3, E.io(u)), -3.0); },
  draw(g, lt) {
    tag(g, 150, 150, '白模整车', { a: P(lt, 0.1, 0.3), fs: 32, bg: C.teal, color: '#04231f' });
    /* projObj(对象, 偏移) 把 3D 坐标投到屏幕，再交给 label3d 画引线 */
    label3d(g, projObj(RIGS.car.userData.body, V3(0, 1.0, 0)), '车身', { a: P(lt, 0.5, 0.4), lt, dx: 150, dy: -150 });
    label3d(g, projObj(RIGS.car.userData.body, V3(1.46, 0.42, 0.86)), '车轮', { a: P(lt, 1.1, 0.4), lt, dx: 140, dy: 120, bg: C.ink });
  },
});

/* ---------- 章节卡 ---------- */
chapterCard({ no: '01', title: '三个镜头', en: 'THREE SHOTS', sub: '时间挂在句子上', line: 2, to: 2 });

/* ---------- 会动的机械结构：行星齿轮按运动学啮合 ---------- */
shot({
  name: '章1·行星齿轮', chap: '行星齿轮', line: 3, lead: 0, trans: 'flash',   // 段起点示例：切出「行星齿轮」段
  rig: 'gear',
  update(rig, lt) {
    const u = rig.userData;
    u.pl.userData.setCarrier(lt * 0.5);
    u.eng.userData.pulley.rotation.x = lt * 6;
    u.f1.userData.update(lt, 1, 0.45);
    u.f3.userData.update(lt, 1, 0.45);
    u.whl.userData.spin(lt * 2);
  },
  cam(lt, dur) { const u = lt / dur; return isoCam(lerp(34, 44, E.io(u)), 30, 40, [0, 0.9, 0], lerp(2.6, 3.0, E.io(u))); },
  draw(g, lt) {
    const u = RIGS.gear.userData;
    tag(g, 150, 150, '功率分流', { a: P(lt, 0.1, 0.4), fs: 32, bg: C.teal, color: '#04231f' });
    label3d(g, projObj(u.pl, V3(0, 0.3, 0)), '太阳轮 · 发电机', { a: P(lt, 0.5, 0.4), lt, dx: -160, dy: -170 });
    label3d(g, projObj(u.mg2, V3(0, 0.4, 0)), '驱动电机', { a: P(lt, 1.2, 0.4), lt, dx: 170, dy: -120, bg: C.ink });
  },
});

/* ---------- 能量流：管路里跑粒子，说明谁给谁供电 ---------- */
shot({
  name: '动力总成', line: 4, trans: 'zoom',
  rig: 'pt',
  update(rig, lt) {
    ptSetup(rig, { eng: true, p1: true, p3: true, bat: 'small', clutch: true, t: lt, flow: { eng: true, bat: true, whl: true } });
  },
  cam(lt, dur) { const u = lt / dur; return isoCam(lerp(34, 42, E.io(u)), 28, 40, [0.8, 0.9, 0], lerp(3.0, 3.4, E.io(u))); },
  draw(g, lt) {
    /* 大字压模型时用 panel 垫底 */
    panel(g, 110, 120, 520, 250, { a: P(lt, 0.2, 0.5), accent: C.teal });
    txt(g, '串并联', 150, 210, { fs: 64, w: 900, color: C.ink, a: P(lt, 0.3, 0.5) });
    txt(g, '一个离合器切换三种模式', 152, 270, { fs: 30, w: 700, color: C.dim, a: P(lt, 0.8, 0.5) });
  },
});

/* ---------- 章节卡 ---------- */
chapterCard({ no: '02', title: '检查', en: 'VERIFY', sub: '先看图，再渲染', line: 5, to: 5 });

/* ---------- 三个东西并排比大小 ---------- */
shot({
  name: '电池对比', line: 6, trans: 'flash',
  rig: 'bat',
  update() {},
  cam(lt, dur) { const u = lt / dur; return isoCam(lerp(30, 40, E.io(u)), 28, 40, [0, 0.8, 0], lerp(2.6, 2.9, E.io(u))); },
  draw(g, lt) {
    const u = RIGS.bat.userData;
    const items = [[u.b1, '1–2 度', '传统油混', C.teal, 0], [u.b2, '5.1 度', '中电池', C.teal, 10], [u.b3, '10 度以上', '插混', C.blue, 70]];
    items.forEach(([b, v, k, col, ex], i) => {
      const a = P(lt, 0.3 + i * 0.5, 0.4);
      const p = projObj(b, V3(0, 0.55, 0));
      txt(g, v, p.x, p.y - 108 - ex, { fs: 58, w: 900, f: F.num, align: 'center', color: col, a });
      txt(g, k, p.x, p.y - 66 - ex, { fs: 28, w: 700, align: 'center', color: C.dim, a });
    });
  },
});

/* ---------- 结尾：一句能带走的话 ---------- */
shot({
  name: '章2·总结', chap: '总结', line: 7, lead: 0, trans: 'zoom',   // 末段独立总结段起点（用 章N· 前缀切出「总结」段）
  rig: 'four',
  update(rig, lt) { rig.userData.items.forEach((it, i) => { it.position.y = 0.16 + 0.14 * Math.sin(lt * 2 + i); }); },
  cam(lt, dur) { const u = lt / dur; return isoCam(lerp(32, 40, E.io(u)), 26, 40, [0, 0.8, 0], lerp(2.4, 2.7, E.io(u))); },
  draw(g, lt) {
    txt(g, '交付前再确认一遍', W / 2, 250, { fs: 96, w: 900, f: F.serif, align: 'center', color: C.ink, a: P(lt, 0.2, 0.5) });
    txt(g, '成片 · 封面 · 两条待确认项', W / 2, 330, { fs: 40, w: 700, align: 'center', color: C.tealD, a: P(lt, 1.0, 0.5) });
  },
});
