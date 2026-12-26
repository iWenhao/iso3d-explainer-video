'use strict';
/* ============================================================
 * 等距 3D 讲解视频 —— 引擎（模板）
 * 架构：WebGL(three.js 正交等距) → Canvas2D 合成 + 叠加层 → toDataURL 出帧
 * 画面风格：浅色地面 + 白色圆角白模 + 少量强调色 + 软阴影
 * 所有画面都是时间 t 的纯函数，逐帧可定位（__seek / __grab）。
 * 改内容只改 shots.js / rigs.js / script.js，不要改本文件。
 * ============================================================ */

/* 画幅：默认 1920×1080；封面等其它画幅由页面在加载 engine.js 之前设置 window.CW / window.CH */
const W = +(window.CW || 1920), H = +(window.CH || 1080);

/* 渲染质量开关：?gl=1&aa=1 可覆盖（默认 1.0 + 开抗锯齿） */
const QS = new URLSearchParams(location.search);
const GL_SCALE = +(QS.get('gl') || 1.0);
const GL_AA = QS.get('aa') !== '0';

/* ---------- 缓动 ---------- */
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const E = {
  lin: x => x,
  in: x => x * x * x,
  out: x => 1 - Math.pow(1 - x, 3),
  out5: x => 1 - Math.pow(1 - x, 5),
  io: x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  expo: x => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
};
const P = (lt, d, dur = 0.55, e = E.out) => e(clamp((lt - d) / dur));
const PIN = (lt, d, dur = 0.5, out = 0.4, hold = 1e9) => P(lt, d, dur) * (1 - P(lt, d + dur + hold, out));
const frac = x => x - Math.floor(x);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- 配色（明亮等距） ---------- */
const C = {
  teal: '#00c8b4', tealD: '#00998a', ink: '#0f1820', yellow: '#ffb800',
  red: '#f0483e', orange: '#ff8a3d', white: '#ffffff', dim: 'rgba(15,24,32,.62)',
  faint: 'rgba(15,24,32,.34)', panel: 'rgba(255,255,255,.94)', line: 'rgba(15,24,32,.14)',
  blue: '#2f6bff', green: '#1fbf6b', amber: '#c98a00',
};
/* ---------- 字体 ---------- */
/* 展示字体包：模板 fonts/ 目录里的开源字体（OFL 许可，随模板分发）。
 * 缺文件时自动回退到系统字体、不报错；加新字体 = 把 ttf/otf 丢进 fonts/，在 FONT_PACK 加一行。 */
const FONT_PACK = [
  { family: 'IsoBrush', file: 'fonts/MaShanZheng-Regular.ttf' },   // 马善政毛笔楷书：封面 / 大标题
  { family: 'IsoHand', file: 'fonts/LongCang-Regular.ttf' },       // 龙藏体：副标题 / 标签
];
async function loadFontPack() {
  if (!window.FontFace || !document.fonts) return;
  await Promise.all(FONT_PACK.map(async (f) => {
    try { const ff = new FontFace(f.family, `url(${f.file})`); await ff.load(); document.fonts.add(ff); }
    catch (e) { console.warn('[fonts] 缺 ' + f.file + '，回退到系统字体'); }
  }));
}
/* 字体搭配：全片 ≤3 种。字幕 / 正文固定 sans；标题、封面、引言、口诀、贴地巨字都可以用展示字体（不限于封面）。
 * 字体包里两款只有一个字重，用它们时字重自动按 400 走（写 900 会被浏览器假粗）。 */
const F = {
  sans: '"Microsoft YaHei","Noto Sans SC",sans-serif',
  serif: '"Noto Serif SC","SimSun",serif',
  num: '"Noto Sans SC","Microsoft YaHei",sans-serif',
  kai: '"LXGW WenKai","KaiTi","Noto Serif SC",serif',              // 楷体：引言、出处、注释
  hei: '"Alibaba PuHuiTi","Microsoft YaHei","Noto Sans SC",sans-serif', // 标题黑体
  brush: '"IsoBrush","LXGW WenKai","KaiTi",serif',                 // 毛笔楷书：封面 / 大标题
  hand: '"IsoHand","Microsoft YaHei",sans-serif',                  // 钢笔手写：副标题 / 标签
};
const PACK_FAMILIES = /Iso(Brush|Hand)/;

/* ============================================================
 * 3D 层（正交等距）
 * ============================================================ */
let renderer, scene, camera, glCanvas, fxCanvas, g2;
const RIGS = {};
let activeRig = null;
const FR = 10;            // 正交相机半高（世界单位）
const ASPECT = W / H;

function makeBackdrop() {
  const bw = 1024, bh = Math.max(256, Math.round(1024 * H / W));
  const cv = document.createElement('canvas'); cv.width = bw; cv.height = bh;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, bh);
  g.addColorStop(0, '#eef2f6'); g.addColorStop(0.55, '#e6ecf2'); g.addColorStop(1, '#d9e2ea');
  c.fillStyle = g; c.fillRect(0, 0, bw, bh);
  const r0 = Math.max(bw, bh) * 0.6;
  const r = c.createRadialGradient(bw / 2, bh * 0.43, 0, bw / 2, bh * 0.43, r0);
  r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = r; c.fillRect(0, 0, bw, bh);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function initEngine() {
  glCanvas = document.getElementById('gl');
  fxCanvas = document.getElementById('fx');
  renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: GL_AA, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(Math.round(W * GL_SCALE), Math.round(H * GL_SCALE), false);
  renderer.outputColorSpace = THREE.sRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  scene = new THREE.Scene();
  scene.background = makeBackdrop();

  camera = new THREE.OrthographicCamera(-FR * ASPECT, FR * ASPECT, FR, -FR, -200, 400);

  /* 明亮柔和的光：半球光 + 带阴影的主光 + 补光 */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c6d4, 0.72));
  const key = new THREE.DirectionalLight(0xffffff, 1.55);
  key.position.set(14, 26, 12);
  key.castShadow = true;
  key.shadow.mapSize.width = 2048; key.shadow.mapSize.height = 2048;
  key.shadow.camera.near = 1; key.shadow.camera.far = 90;
  const sc = 22;
  key.shadow.camera.left = -sc; key.shadow.camera.right = sc; key.shadow.camera.top = sc; key.shadow.camera.bottom = -sc;
  key.shadow.bias = -0.0006; key.shadow.radius = 6;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfeaff, 0.45);
  fill.position.set(-12, 10, -8); scene.add(fill);

  /* 地面：浅色 + 细网格 */
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshLambertMaterial({ color: 0xe3eaf1 })
  );
  /* 地面不接收主光投影：去掉台子后地面直接暴露，空心件（半壳 / 齿圈）会在地上投出「亮洞 + 黑框」的破图。
   * 落地感统一交给 rigs.js 里按部件生成的 contactShadow 贴片；模型自身的明暗与自阴影不受影响。 */
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = false; scene.add(floor);
  const grid = new THREE.GridHelper(200, 100, 0xb9c7d4, 0xcfd9e3);
  grid.position.y = 0.01; grid.material.transparent = true; grid.material.opacity = 0.9;
  scene.add(grid);

  fxCanvas.width = W; fxCanvas.height = H;
  fxCanvas.style.width = W + 'px'; fxCanvas.style.height = H + 'px';
  glCanvas.style.width = W + 'px'; glCanvas.style.height = H + 'px';
  g2 = fxCanvas.getContext('2d', { willReadFrequently: true });
}

/* 等距机位：方位角 az（度）、俯角 el（度）、距离 d、观察点 */
function isoCam(az, el, d, target, zoom = 1, pan = 0) {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  const t = target ? target.slice() : [0, 0, 0];
  /* pan > 0：把画面内容整体往右推（给左侧文字让位） */
  if (pan) { t[0] -= pan * Math.cos(a); t[2] += pan * Math.sin(a); }
  return {
    p: [t[0] + Math.sin(a) * Math.cos(e) * d, t[1] + Math.sin(e) * d, t[2] + Math.cos(a) * Math.cos(e) * d],
    l: t, zoom,
  };
}

/* 3D → 屏幕坐标 */
const _pv = new THREE.Vector3();
function project(x, y, z) {
  _pv.set(x, y, z).project(camera);
  return { x: (_pv.x * 0.5 + 0.5) * W, y: (-_pv.y * 0.5 + 0.5) * H, ok: _pv.z < 1 && _pv.z > -1 };
}
function projObj(obj, off) {
  const v = new THREE.Vector3();
  obj.getWorldPosition(v);
  if (off) v.add(off);
  return project(v.x, v.y, v.z);
}

/* ============================================================
 * 2D 绘制工具
 * ============================================================ */
function font(o) {
  /* 字体包里的展示字体只有一个字重：强制 400，避免浏览器假粗 */
  const w = (o.f && PACK_FAMILIES.test(o.f)) ? 400 : (o.w || 700);
  return `${w} ${o.fs || 40}px ${o.f || F.sans}`;
}

function txt(g, s, x, y, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return 0;
  g.save();
  g.globalAlpha *= a;
  g.font = font(o);
  g.textAlign = o.align || 'left';
  g.textBaseline = o.base || 'alphabetic';
  if (o.ls) g.letterSpacing = o.ls + 'px';
  if (o.shadow) { g.shadowColor = o.shadow; g.shadowBlur = o.blur || 18; g.shadowOffsetY = o.sy || 0; }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.sw || 8; g.strokeStyle = o.stroke; g.strokeText(s, x, y); }
  g.fillStyle = o.color || C.ink;
  g.fillText(s, x, y);
  const w = g.measureText(s).width;
  g.restore();
  return w;
}
function measure(g, s, o = {}) {
  g.save(); g.font = font(o); if (o.ls) g.letterSpacing = o.ls + 'px';
  const w = g.measureText(s).width; g.restore(); return w;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
  g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r); g.closePath();
}

/* 青绿胶囊标签（风格标志性组件）；o.f 可换字体（默认黑体，传 F.hand / F.brush 用展示字体） */
function tag(g, x, y, s, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return { w: 0, h: 0, x: 0, y: 0 };
  const fs = o.fs || 30, padX = o.padX || 22, h = o.h || fs + 24;
  g.save(); g.globalAlpha *= a;
  g.font = font({ fs, w: o.w || 800, f: o.f });
  if (o.ls) g.letterSpacing = o.ls + 'px';
  const w = g.measureText(s).width + padX * 2;
  const x0 = o.align === 'center' ? x - w / 2 : (o.align === 'right' ? x - w : x);
  const y0 = o.base === 'middle' ? y - h / 2 : y;
  if (o.shadow !== false) { g.shadowColor = 'rgba(15,24,32,.22)'; g.shadowBlur = 18; g.shadowOffsetY = 6; }
  rr(g, x0, y0, w, h, o.r === undefined ? h / 2 : o.r);
  g.fillStyle = o.bg || C.teal; g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = o.color || '#ffffff';
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(s, x0 + padX, y0 + h / 2 + 1);
  g.restore();
  return { w, h, x: x0, y: y0 };
}

/* 白色卡片 */
function panel(g, x, y, w, h, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  g.save(); g.globalAlpha *= a;
  if (o.shadow !== false) { g.shadowColor = 'rgba(15,24,32,.18)'; g.shadowBlur = 34; g.shadowOffsetY = 12; }
  rr(g, x, y, w, h, o.r === undefined ? 18 : o.r);
  g.fillStyle = o.bg || C.panel; g.fill();
  g.shadowColor = 'transparent';
  if (o.border !== null) { g.lineWidth = o.lw || 1.5; g.strokeStyle = o.border || C.line; g.stroke(); }
  if (o.accent) { g.fillStyle = o.accent; rr(g, x, y + 20, 6, h - 40, 3); g.fill(); }
  g.restore();
}

/* 引线：锚点圆点 + 折线 */
function leader(g, ax, ay, bx, by, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return;
  g.save(); g.globalAlpha *= a;
  const p = o.p === undefined ? 1 : o.p;
  const col = o.color || C.teal;
  g.strokeStyle = col; g.lineWidth = o.lw || 3;
  g.beginPath(); g.arc(ax, ay, o.r || 7, 0, Math.PI * 2); g.fillStyle = col; g.fill();
  g.beginPath(); g.arc(ax, ay, (o.r || 7) + 8, 0, Math.PI * 2); g.globalAlpha *= 0.35; g.stroke(); g.globalAlpha /= 0.35;
  if (p > 0.01) {
    const ex = lerp(ax, bx, p), ey = lerp(ay, by, p);
    g.beginPath();
    if (o.elbow) { g.moveTo(ax, ay); g.lineTo(ax, ey); g.lineTo(ex, ey); }
    else { g.moveTo(ax, ay); g.lineTo(ex, ey); }
    g.stroke();
  }
  g.restore();
}

/* 引线标签：锚点 → 标签 */
function label3d(g, anchor, s, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003 || !anchor || !anchor.ok) return;
  const dx = o.dx === undefined ? -220 : o.dx, dy = o.dy === undefined ? -160 : o.dy;
  const bx = anchor.x + dx, by = anchor.y + dy;
  const p = P(o.lt || 0, o.d || 0, 0.45);
  leader(g, anchor.x, anchor.y, bx, by, { a, p, color: o.color, elbow: o.elbow });
  const t = tag(g, o.align === 'right' ? bx : bx, by - (o.up === false ? -26 : 26), s, {
    a: a * p, fs: o.fs || 30, bg: o.bg || C.teal, color: o.tc || '#fff', align: o.align || (dx < 0 ? 'right' : 'left'),
  });
  if (o.sub) txt(g, o.sub, t.x + (dx < 0 ? t.w : 0), t.y + t.h + 30, { fs: 24, w: 600, color: C.dim, align: dx < 0 ? 'right' : 'left', a: a * p });
  return t;
}

/* 大数字；o.f 可换字体（默认 F.num 数字黑体） */
function bignum(g, x, y, val, unit, o = {}) {
  const a = o.a === undefined ? 1 : o.a;
  if (a <= 0.003) return 0;
  const fs = o.fs || 180, us = o.us || Math.round(fs * 0.34);
  g.save(); g.globalAlpha *= a;
  if (o.scale !== undefined) { const s = o.scale; g.translate(x, y); g.scale(s, s); g.translate(-x, -y); }
  g.font = font({ fs, w: 900, f: o.f || F.num });
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  if (o.shadow) { g.shadowColor = o.shadow; g.shadowBlur = 30; }
  g.fillStyle = o.color || C.ink;
  g.fillText(val, x, y);
  const w = g.measureText(val).width;
  g.shadowBlur = 0; g.shadowColor = 'transparent';
  if (unit) {
    g.font = font({ fs: us, w: 800 });
    g.fillStyle = o.ucolor || C.dim;
    g.fillText(unit, x + w + 12, y);
  }
  g.restore();
  return w;
}

function countUp(lt, d, dur, from, to, dec = 0) {
  const p = P(lt, d, dur, E.out);
  const v = lerp(from, to, p);
  return dec > 0 ? v.toFixed(dec) : String(Math.round(v));
}

/* ============================================================
 * 镜头表
 * ============================================================ */
const SHOTS = [];
function shot(o) { SHOTS.push(o); return o; }
/* 镜头时间：默认按口播稿的句子对齐，避免手抄时间轴。
 *   line: 12        → 从第 12 句（0 起）开口那一刻开始
 *   to:   14        → 一直持续到第 14 句说完（+ tail 秒）
 *   lead: -0.3      → 提前/延后入场（秒）
 * 也可以直接写 t0 / t1（秒）。t1 不写时自动取下一个镜头的 t0。 */
function resolveShotTimes() {
  const M = TL.marks;
  for (const s of SHOTS) {
    if (s.t0 === undefined && s.line !== undefined) {
      if (!M[s.line]) throw new Error('镜头 ' + s.name + ' 的 line=' + s.line + ' 超出句子数 ' + M.length);
      s.t0 = Math.max(0, M[s.line].t0 + (s.lead || 0));
    }
    if (s.t1 === undefined && s.to !== undefined) {
      if (!M[s.to]) throw new Error('镜头 ' + s.name + ' 的 to=' + s.to + ' 超出句子数 ' + M.length);
      s.t1 = M[s.to].t1 + (s.tail === undefined ? 0.35 : s.tail);
    }
    if (s.t0 === undefined) throw new Error('镜头缺少 t0 或 line：' + (s.name || '(未命名)'));
  }
}

function shotIndexAt(t) {
  for (let i = SHOTS.length - 1; i >= 0; i--) if (t >= SHOTS[i].t0) return i;
  return 0;
}
function setRig(name) {
  if (activeRig === name) return;
  if (activeRig && RIGS[activeRig]) RIGS[activeRig].visible = false;
  activeRig = name;
  if (name && RIGS[name]) RIGS[name].visible = true;
}

/* 本流程不使用任何位图素材：全片统一浅色，靠 3D 资产 + 2D 图形表达。
 * （深色 AI 静图会让画面「一会黑一会白」，是上一版被否掉的根因。） */

/* ============================================================
 * 画面外框：字幕 + 章节进度条
 * ============================================================ */
/* 章节进度条：由名字以「章」开头的镜头自动推导，不要手写时间表。
 * 命名约定：'章N·标题'（例：'章1·为什么是现在'），第 0 段是开头那一段。
 * 标签写的是「这一章讲了什么」的内容总结（≤8 字），不是章节名：
 *   1) 章节卡镜头上写 chap: '油耗砍一半'（推荐，分镜阶段就定好）；
 *   2) 没写 chap 时，自动从这一章的第一句口播里提炼一个短句。 */
let CHAPTERS = [];
function summarizeChapter(t0, t1) {
  const L = TL.lines || [], M = TL.marks || [];
  let zh = '';
  for (let i = 0; i < L.length; i++) {
    const m = M[i];
    if (m && m.t0 >= t0 - 0.05 && m.t0 < t1) { zh = L[i].zh || ''; break; }
  }
  zh = zh.replace(/[“”"《》「」]/g, '').replace(/[，。？！、；：,.?!;:]/g, ' ').trim();
  if (!zh) return '';
  const first = zh.split(/\s+/)[0] || '';
  const pick = first.length >= 4 ? first : zh.replace(/\s+/g, '');
  return pick.length > 9 ? pick.slice(0, 8) + '…' : pick;
}
function deriveChapters() {
  const cards = SHOTS.filter(s => /^章\d+·/.test(s.name || ''));
  /* 第 1 段 = 开篇段（第 1 镜 hero 或按需引言卡 introCard 均默认 chap「开篇」）；标签优先取第 1 镜 chap */
  const heads = [{ name: '开篇', t0: 0, shot: SHOTS[0] || null }].concat(
    cards.map(s => ({ name: s.name.split('·').slice(1).join('·'), t0: s.t0, shot: s })));
  for (let i = 0; i < heads.length; i++) {
    const a = heads[i].t0, b = i + 1 < heads.length ? heads[i + 1].t0 : TL.total;
    heads[i].t1 = b;
    heads[i].label = (heads[i].shot && heads[i].shot.chap) || summarizeChapter(a, b) || heads[i].name;
  }
  CHAPTERS = heads;
}

function drawSubtitle(g, t) {
  /* 2026-12-26 用户定：默认画面只烧纯中文单行字幕，英文字幕不烧进画面；
     script.js 的 en 字段仍保留，供 scripts/export_srt.js 导出 YouTube 多语言外挂字幕轨（SRT）。
     如需旧版中英双语画面字幕，在 index.html 或页面全局设 window.BILINGUAL_SUB = true。 */
  const bi = typeof window !== 'undefined' && window.BILINGUAL_SUB === true;
  const L = TL.lines;
  let cur = null;
  for (let i = 0; i < L.length; i++) {
    const m = TL.marks[i];
    if (!m) continue;
    if (t >= m.t0 - 0.06 && t <= m.t1 + 0.22) {
      cur = { zh: L[i].zh, en: L[i].en || '', a: Math.min(P(t, m.t0 - 0.06, 0.12), 1 - P(t, m.t1 + 0.08, 0.14)) };
      break;
    }
  }
  if (!cur || cur.a <= 0.01) return;
  g.save();
  const maxZw = W - 300, maxEw = W - 316, maxBw = W - 200;
  let fs = bi ? 48 : 50;
  const mw = measure(g, cur.zh, { fs, w: 800 });
  if (mw > maxZw) fs = Math.max(32, Math.floor(fs * maxZw / mw));
  const zw = measure(g, cur.zh, { fs, w: 800 });
  let bw, bh, bx, by;
  if (bi) {
    let efs = 25;
    const me = measure(g, cur.en, { fs: efs, w: 600 });
    if (me > maxEw) efs = Math.max(22, Math.floor(efs * maxEw / me));
    const ew = measure(g, cur.en, { fs: efs, w: 600 });
    bw = Math.min(maxBw, Math.max(zw, ew) + 76); bh = 118; bx = (W - bw) / 2; by = H - 250;
    g.globalAlpha = cur.a;
    g.shadowColor = 'rgba(15,24,32,.20)'; g.shadowBlur = 30; g.shadowOffsetY = 10;
    rr(g, bx, by, bw, bh, 20); g.fillStyle = 'rgba(255,255,255,.96)'; g.fill();
    g.shadowColor = 'transparent';
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(15,24,32,.10)'; g.stroke();
    txt(g, cur.zh, W / 2, by + 54, { fs, w: 800, align: 'center', color: C.ink });
    txt(g, cur.en, W / 2, by + 94, { fs: efs, w: 600, align: 'center', color: C.dim });
  } else {
    bw = Math.min(maxBw, zw + 84); bh = 74; bx = (W - bw) / 2; by = H - 204;
    g.globalAlpha = cur.a;
    g.shadowColor = 'rgba(15,24,32,.20)'; g.shadowBlur = 28; g.shadowOffsetY = 8;
    rr(g, bx, by, bw, bh, 20); g.fillStyle = 'rgba(255,255,255,.96)'; g.fill();
    g.shadowColor = 'transparent';
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(15,24,32,.10)'; g.stroke();
    txt(g, cur.zh, W / 2, by + 54, { fs, w: 800, align: 'center', color: C.ink });
  }
  g.restore();
}

function drawProgress(g, t) {
  /* 底部 84px 白底；进度条本身 18px 粗、圆头；标签 26px，是这一章的内容总结 */
  const total = TL.total, barH = 84, y0 = H - barH;
  g.save();
  g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(0, y0, W, barH);
  g.fillStyle = 'rgba(15,24,32,.10)'; g.fillRect(0, y0, W, 1.5);
  const x0 = 60, x1 = W - 60, hh = 18, y = y0 + 46;
  let ci = 0;
  for (let i = 0; i < CHAPTERS.length; i++) if (t >= CHAPTERS[i].t0) ci = i;
  for (let i = 0; i < CHAPTERS.length; i++) {
    const c = CHAPTERS[i], a = c.t0, b = c.t1;
    const sx = lerp(x0, x1, a / total), ex = lerp(x0, x1, b / total);
    const bx = sx + 4, w = Math.max(hh + 6, ex - sx - 8);
    g.fillStyle = 'rgba(15,24,32,.12)';
    rr(g, bx, y, w, hh, hh / 2); g.fill();
    const p = t >= b ? 1 : (t > a ? (t - a) / (b - a) : 0);
    if (p > 0) {
      g.fillStyle = C.teal;
      rr(g, bx, y, Math.max(hh, w * p), hh, hh / 2); g.fill();
    }
    /* 标签：本段放不下时先缩字号，再截断 */
    const on = i === ci, maxW = w - 6;
    let label = c.label, fs = 26;
    let mw = measure(g, label, { fs, w: on ? 800 : 600 });
    if (mw > maxW) { fs = Math.max(16, Math.floor(fs * maxW / mw)); mw = measure(g, label, { fs, w: on ? 800 : 600 }); }
    while (mw > maxW && label.length > 2) { label = label.slice(0, -2) + '…'; mw = measure(g, label, { fs, w: on ? 800 : 600 }); }
    txt(g, label, bx + 2, y - 14, { fs, w: on ? 800 : 600, color: on ? C.ink : 'rgba(15,24,32,.45)' });
    if (on && p > 0 && p < 1) {
      const hx = bx + Math.max(hh / 2, w * p);
      g.beginPath(); g.arc(hx, y + hh / 2, 13, 0, Math.PI * 2);
      g.fillStyle = C.tealD; g.fill();
      g.lineWidth = 3.5; g.strokeStyle = '#fff'; g.stroke();
    }
  }
  g.restore();
}

/* ============================================================
 * 转场
 * ============================================================ */
function transState(t, i) {
  const s = SHOTS[i], lt = t - s.t0, dur = s.t1 - s.t0;
  const next = SHOTS[i + 1];
  let flash = 0, blur = 0, zoom = 0, fade = 1;
  if (s.trans === 'flash') flash = Math.max(flash, 1 - P(lt, 0, 0.26, E.out));
  if (s.trans === 'blur') blur = Math.max(blur, 24 * (1 - P(lt, 0, 0.32, E.out)));
  if (s.trans === 'zoom') { zoom = Math.max(zoom, 0.06 * (1 - P(lt, 0, 0.4, E.out5))); fade = Math.min(fade, P(lt, 0, 0.2)); }
  if (s.trans === 'fade') fade = Math.min(fade, P(lt, 0, 0.28));
  if (next) {
    const left = dur - lt;
    if (next.trans === 'flash') flash = Math.max(flash, P(dur - left, dur - 0.16, 0.16, E.in));
    if (next.trans === 'blur') blur = Math.max(blur, 24 * P(dur - left, dur - 0.2, 0.2, E.in));
    if (next.trans === 'zoom') { zoom = Math.max(zoom, 0.06 * P(dur - left, dur - 0.2, 0.2, E.in)); fade = Math.min(fade, 1 - P(dur - left, dur - 0.18, 0.18)); }
    if (next.trans === 'fade') fade = Math.min(fade, 1 - P(dur - left, dur - 0.22, 0.22));
  }
  return { flash, blur, zoom, fade };
}

/* ============================================================
 * 帧
 * ============================================================ */
async function frame(t) {
  const i = shotIndexAt(t);
  const s = SHOTS[i];
  const lt = Math.max(0, t - s.t0), dur = s.t1 - s.t0;
  const tr = transState(t, i);

  g2.setTransform(1, 0, 0, 1, 0, 0);
  g2.globalAlpha = 1;
  g2.filter = 'none';

  /* 3D 层：有 rig 就渲染 rig；bg==='floor' 时只渲染浅色地面（与 3D 镜头同一套背景） */
  const has3d = !!s.rig || s.bg === 'floor';
  if (has3d) {
    setRig(s.rig || null);
    const rig = s.rig ? RIGS[s.rig] : null;
    if (rig && s.update) s.update(rig, lt, dur, t);
    const c = s.cam ? s.cam(lt, dur, t) : isoCam(lerp(36, 44, E.io(lt / dur)), 26, 40, [0, 0, 0], 1.5);
    camera.position.set(c.p[0], c.p[1], c.p[2]);
    camera.lookAt(c.l[0], c.l[1], c.l[2]);
    const z = c.zoom || 1;
    camera.left = -FR * ASPECT / z; camera.right = FR * ASPECT / z;
    camera.top = FR / z; camera.bottom = -FR / z;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
    g2.save();
    if (tr.blur > 0.4) g2.filter = `blur(${tr.blur.toFixed(1)}px)`;
    if (tr.zoom > 0.0005) { const zz = 1 + tr.zoom; g2.translate(W / 2, H / 2); g2.scale(zz, zz); g2.translate(-W / 2, -H / 2); }
    g2.globalAlpha = tr.fade;
    g2.drawImage(glCanvas, 0, 0, W, H);
    g2.restore();
  }

  if (s.draw) s.draw(g2, lt, dur, t);
  if (s.fx) s.fx(g2, lt, dur, t);

  drawSubtitle(g2, t);
  drawProgress(g2, t);

  if (tr.flash > 0.004) {
    g2.save(); g2.globalAlpha = tr.flash; g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, W, H); g2.restore();
  }
}

/* ============================================================
 * 对外接口
 * ============================================================ */
window.__seek = async function (t) { await frame(t); return true; };
window.__grab = async function (t, q) { await frame(t); return fxCanvas.toDataURL('image/jpeg', q || 0.92); };
window.__ready = (async () => {
  initEngine();
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  await loadFontPack();
  buildRigs();
  resolveShotTimes();
  SHOTS.sort((a, b) => a.t0 - b.t0);
  deriveChapters();
  /* 镜头不许重叠：没写 t1 的取下一镜头的 t0；写了的也不能越过下一镜头 */
  for (let i = 0; i < SHOTS.length; i++) {
    const nx = SHOTS[i + 1];
    if (!nx) { if (SHOTS[i].t1 === undefined) SHOTS[i].t1 = TL.total; }
    else if (SHOTS[i].t1 === undefined || SHOTS[i].t1 > nx.t0) SHOTS[i].t1 = nx.t0;
  }
  await frame(0);
  return {
    total: TL.total, shots: SHOTS.length, lines: TL.lines.length,
    shotTimes: SHOTS.map(s => ({ name: s.name || '', t0: s.t0, t1: s.t1, rig: s.rig || '', bg: s.bg || '', trans: s.trans || 'cut' })),
  };
})();
