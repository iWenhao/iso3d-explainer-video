'use strict';
/* ============================================================
 * 3D 资产库 v3.1（明亮等距白模 · 细节加强版）
 * 圆角几何 + 软阴影 + 少量强调色；小部件用贴图/低面数保持软件渲染可承受
 * ============================================================ */

const K = {
  white: 0xffffff, lgray: 0xe9eef3, mgray: 0xc5d0da, dgray: 0x39424d, ink: 0x1a222b,
  teal: 0x00c8b4, tealD: 0x00998a, orange: 0xff8a3d, yellow: 0xffb800, red: 0xf0483e,
  blue: 0x2f6bff, green: 0x1fbf6b, copper: 0xd98a4a, steel: 0x8d99a6,
  cool: 0x5aa9ff, sea: 0xd3e9f6, sand: 0xeaf1e6, road: 0x515c68, gold: 0xe2b23a, air: 0x9fd4ff,
};
/* 语义色（全片统一）：青绿 = 电，橙 = 油 / 发动机，黄 = 机械连接，蓝 = AI / 数据，红 = 故障，浅蓝 = 水路 */
const SEM = { elec: K.teal, fuel: K.orange, mech: K.yellow, ai: K.blue, fault: K.red, cool: K.cool, exh: K.steel };

/* ---------- 材质 ---------- */
function mWhite(o = {}) { return new THREE.MeshLambertMaterial(Object.assign({ color: 0xfbfcfd }, o)); }
function mCol(c, o = {}) { return new THREE.MeshLambertMaterial(Object.assign({ color: c }, o)); }
function mDark(o = {}) { return new THREE.MeshLambertMaterial(Object.assign({ color: K.dgray }, o)); }
function mMetal(c = 0xd3dbe3, o = {}) { return new THREE.MeshPhongMaterial(Object.assign({ color: c, specular: 0xa8b6c4, shininess: 55 }, o)); }
/* 缎面：带一点柔和高光的喷涂件（电芯、壳体、车身），比 Lambert 多一层质感 */
function mSatin(c, o = {}) { return new THREE.MeshPhongMaterial(Object.assign({ color: c, specular: 0x6f7d8c, shininess: 18 }, o)); }
function mGlow(c, ei = 0.5, o = {}) { return new THREE.MeshLambertMaterial(Object.assign({ color: c, emissive: c, emissiveIntensity: ei }, o)); }
function mGlass(c = 0x2b3744) { return new THREE.MeshPhongMaterial({ color: c, specular: 0xffffff, shininess: 110 }); }

/* ---------- 几何 ---------- */
function rrectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/* 圆角盒：w(x) h(y) d(z) */
function rbox(w, h, d, r = 0.08, bevel = 0.035) {
  bevel = Math.min(bevel, d / 2 - 0.001, w / 2 - 0.001, h / 2 - 0.001);
  const g = new THREE.ExtrudeGeometry(rrectShape(w, h, r), {
    depth: d - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8,
  });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return g;
}
function mk(geo, mat, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
  return m;
}
/* 小零件：不投影，节省阴影通道 */
function sm(geo, mat) { return mk(geo, mat, { cast: false, receive: false }); }
/* 轮廓线：白模不融进浅色背景的关键。默认线色偏深：开 2× 超采样后线条会变细，这里留出余量 */
function edges(mesh, color = 0x8a9bab, op = 0.7) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: op }));
  mesh.add(e);
  return e;
}
function box(w, h, d, color = K.white, o = {}) {
  const m = mk(rbox(w, h, d, o.r === undefined ? 0.08 : o.r, o.b === undefined ? 0.035 : o.b), o.mat || mCol(color, o.mo), o);
  if (o.edge !== false) edges(m, o.ec || 0x8a9bab, o.eo === undefined ? 0.68 : o.eo);
  return m;
}
function cyl(r, h, color = K.white, o = {}) {
  const m = mk(new THREE.CylinderGeometry(r, o.r2 === undefined ? r : o.r2, h, o.seg || 40), o.mat || mCol(color, o.mo), o);
  if (o.edge) edges(m, o.ec || 0x9fb0c0, o.eo === undefined ? 0.5 : o.eo);
  return m;
}
/* 接触阴影：一张模糊圆角矩形的透明贴片，垫在物体正下方。
 * 主光只给投影，贴地处没有暗部，白模会「飘」；这张贴片就是它的落地感。 */
function contactShadow(w, d, o = {}) {
  const grow = o.grow === undefined ? 0.5 : o.grow;          // 阴影向外扩散的余量（世界单位）
  const op = o.op === undefined ? 0.24 : o.op;
  const pw = w + grow * 2, pd = d + grow * 2;
  const cw = 256, ch = Math.max(64, Math.round(cw * pd / pw));
  const pad = Math.max(4, Math.round(cw * grow / pw));
  const tex = canvasTex(cw, ch, (c) => {
    c.clearRect(0, 0, cw, ch);
    c.shadowColor = `rgba(15,24,32,${op})`;
    c.shadowBlur = pad * 1.15;
    c.shadowOffsetX = cw * 2;                                 // 形状画在画布外，只让阴影落进来
    c.fillStyle = '#0f1820';
    c.fillRect(-cw * 2 + pad, pad, cw - pad * 2, ch - pad * 2);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = o.y === undefined ? 0.02 : o.y;
  m.renderOrder = 2;
  return m;
}
/* 台子已取消（v3.2）：platform() 不再生成白板 + 灰垫，只留一个占位组。
 * 资产原本按「台面 y = 0.3」摆放，reg() 时由 settleOnFloor() 统一落到地面，
 * 并按内容实际占地垫一张贴地接触阴影（白模不飘）。
 * SHOW_PLATFORM = true 可恢复旧展台（内容自动抬回台面）；新写的 rig 不要再依赖台面高度。 */
const PLAT_H = 0.3;
const SHOW_PLATFORM = false;
function platform(w, d, o = {}) {
  const g = new THREE.Group();
  g.userData.isPlat = true;
  if (!SHOW_PLATFORM) return g;
  const h = o.h || PLAT_H;
  if (o.shadow !== false) g.add(contactShadow(w, d, { y: 0.02, op: o.so === undefined ? 0.26 : o.so, grow: 0.55 }));
  const m = box(w, h, d, K.white, { r: 0.4, b: 0.06, eo: 0.42 });
  m.position.y = h / 2; g.add(m);
  const mat = box(w - 0.5, 0.02, d - 0.5, 0xdfe6ee, { r: 0.3, b: 0.008, ec: 0xb3c2d0, eo: 0.5 });
  mat.position.y = h + 0.008; g.add(mat);
  return g;
}
/* 落到地面：内容整体下移一个旧台面高度，再给每个部件垫一张贴地接触阴影（白模不飘）。
 * 只算会投影的实体（管路 / 粒子 / 贴图不算），贴着地面的部件阴影实，悬空件阴影淡。
 * 没带 platform() 的 rig（如 pt 底盘）保持原样，不动。 */
function castBox(root) {
  let found = false;
  const bb = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    bb.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    found = true;
  });
  return found ? bb : null;
}
function settleOnFloor(grp) {
  const isPlat = (c) => !!(c.userData && c.userData.isPlat);
  if (!grp.children.some(isPlat)) return;
  grp.children.forEach((c) => { if (!isPlat(c)) c.position.y -= PLAT_H; });
  grp.updateMatrixWorld(true);
  grp.children.forEach((c) => {
    if (isPlat(c)) return;
    if (c.userData.ground) {                            // 显式要求贴地：最低点压到地面
      c.updateMatrixWorld(true);
      const b0 = castBox(c);
      if (b0) { c.position.y -= b0.min.y; c.updateMatrixWorld(true); }
    }
    const b = castBox(c);
    if (!b) return;
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z;
    if (!(w > 0.05 && d > 0.05)) return;
    const floating = b.min.y > 0.3;                       // 悬空件：淡一点的落地影
    const s = contactShadow(w, d, { y: 0.02, op: floating ? 0.2 : 0.3, grow: floating ? 0.3 : 0.32 });
    s.position.x = (b.max.x + b.min.x) / 2;
    s.position.z = (b.max.z + b.min.z) / 2;
    grp.add(s);
  });
}

/* 画布贴图（屏幕、车牌） */
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function texPlane(w, h, tex) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
}

/* 染色：把一个部件整体往某个颜色推（k=0 还原）。每帧按 k 重算，是 t 的纯函数 */
const _tc = new THREE.Color();
function tint(obj, color, k) {
  if (!obj) return;
  obj.traverse(m => {
    if (!m.isMesh || !m.material || !m.material.color) return;
    if (m.userData._c === undefined) m.userData._c = m.material.color.getHex();
    m.material.color.setHex(m.userData._c).lerp(_tc.setHex(color), clamp(k));
  });
}
/* 铭牌 / 立牌：板 + 画布文字贴图。白模里需要「真实文字」的地方都走这里。
 * lines: 字符串或 [{ s, fs, color, w }]，fs 是相对字号（1 = 标准行高） */
function makeSign(w, h, lines, o = {}) {
  const g = new THREE.Group();
  const postH = o.post === false ? 0 : (o.postH === undefined ? 0.5 : o.postH);
  const bg = o.bg === undefined ? K.white : o.bg;
  const board = box(w, h, 0.07, bg, { r: 0.05, b: 0.015, mat: mCol(bg, {}) });
  board.position.y = postH + h / 2; g.add(board);
  if (postH > 0) { const post = box(0.07, postH, 0.07, K.mgray, { r: 0.02, b: 0.01, edge: false }); post.position.y = postH / 2; g.add(post); }
  const arr = Array.isArray(lines) ? lines : [{ s: lines }];
  const tex = canvasTex(512, Math.max(64, Math.round(512 * h / w)), (c, cw, ch) => {
    c.clearRect(0, 0, cw, ch);
    if (o.bgTex) { c.fillStyle = o.bgTex; c.fillRect(0, 0, cw, ch); }
    if (o.border) { c.strokeStyle = o.border; c.lineWidth = Math.max(4, Math.round(cw * 0.028)); c.strokeRect(cw * 0.045, cw * 0.045, cw - cw * 0.09, ch - cw * 0.09); }
    const lh = ch / (arr.length + 0.5);
    arr.forEach((l, i) => {
      let fs = Math.round(lh * 0.78 * (l.fs || 1));
      c.font = `${l.w || 900} ${fs}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
      const tw = c.measureText(l.s).width;
      if (tw > cw - cw * 0.16) { fs = Math.floor(fs * (cw - cw * 0.16) / tw); c.font = `${l.w || 900} ${fs}px "Microsoft YaHei","Noto Sans SC",sans-serif`; }
      c.fillStyle = l.color || (o.fg || '#0f1820');
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(l.s, cw / 2, lh * (i + 0.75));
    });
  });
  const tp = texPlane(w - 0.08, h - 0.08, tex); tp.position.set(0, postH + h / 2, 0.04); g.add(tp);
  g.userData.board = board; g.userData.face = tp;
  return g;
}
/* 离合器：两片带凸爪的盘。set(open, ang) —— open=1 两片分开（断开），ang 驱动输入端转动 */
function makeClutch() {
  const g = new THREE.Group();
  const disc = (col) => {
    const d = cyl(0.3, 0.08, col, { seg: 36, edge: true, ec: 0xb98200, eo: 0.5 });
    d.rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const lug = sm(new THREE.BoxGeometry(0.07, 0.12, 0.06), mCol(K.dgray));
      lug.position.set(Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19); d.add(lug);
    }
    return d;
  };
  const a = disc(K.yellow), b = disc(K.yellow);
  const hub = sm(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 20), mMetal(K.steel)); hub.rotation.z = Math.PI / 2; g.add(hub);
  g.add(a, b);
  g.userData.a = a; g.userData.b = b;
  g.userData.set = function (open, ang) {
    a.position.x = -0.07 - 0.13 * open; b.position.x = 0.07 + 0.13 * open;
    a.rotation.x = ang; b.rotation.x = ang * (1 - open);
  };
  g.userData.set(0, 0);
  return g;
}

/* ---------- 齿轮 ---------- */
function gearShape(N, m, bore) {
  const rp = m * N / 2, ra = rp + m * 0.9, rf = rp - m * 1.1;
  const step = Math.PI * 2 / N;
  const shape = new THREE.Shape();
  for (let i = 0; i < N; i++) {
    const c = i * step;
    const pts = [[rf, c - 0.35 * step], [rp, c - 0.24 * step], [ra, c - 0.12 * step], [ra, c + 0.12 * step], [rp, c + 0.24 * step], [rf, c + 0.35 * step]];
    pts.forEach(([r, a], k) => {
      const x = r * Math.cos(a), y = r * Math.sin(a);
      if (i === 0 && k === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  if (bore) { const h = new THREE.Path(); h.absarc(0, 0, bore, 0, Math.PI * 2, true); shape.holes.push(h); }
  return shape;
}
function ringShape(N, m, Ro) {
  const rr = m * N / 2, ra = rr - m * 0.9, rf = rr + m * 1.1;
  const step = Math.PI * 2 / N;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, Ro, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  for (let i = 0; i < N; i++) {
    const c = i * step;
    const pts = [[rf, c - 0.35 * step], [rr, c - 0.24 * step], [ra, c - 0.12 * step], [ra, c + 0.12 * step], [rr, c + 0.24 * step], [rf, c + 0.35 * step]];
    pts.forEach(([r, a], k) => {
      const x = r * Math.cos(a), y = r * Math.sin(a);
      if (i === 0 && k === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
    });
  }
  hole.closePath();
  shape.holes.push(hole);
  return shape;
}
function extrude(shape, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20,
  });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}

/* 行星轮系（平放，轴向朝上）
 * Ns·ws + Nr·wr = (Ns+Nr)·wc，齿圈固定
 */
function buildPlanetary(o = {}) {
  const Ns = 30, Np = 24, Nr = 78, n = 4, m = o.m || 0.055;
  const rs = m * Ns / 2, rp = m * Np / 2, rr = m * Nr / 2;
  const thick = o.thick || 0.42, bev = m * 0.14;
  const grp = new THREE.Group();     // 局部 XY 平面内，Z 为轴
  const sun = mk(extrude(gearShape(Ns, m, rs * 0.3), thick, bev), mCol(K.teal));
  const ring = mk(extrude(ringShape(Nr, m, rr + m * 4.5), thick, bev), mCol(K.yellow));
  const planets = [];
  for (let k = 0; k < n; k++) planets.push(mk(extrude(gearShape(Np, m, rp * 0.28), thick, bev), mCol(K.white)));
  grp.add(sun, ring, ...planets);
  edges(sun, 0x00776c, 0.5); edges(ring, 0xb98200, 0.5);
  planets.forEach(p => edges(p, 0x9fb0c0, 0.6));

  /* 太阳轮轴 + 轮毂（随太阳轮转） */
  const shaft = sm(new THREE.CylinderGeometry(rs * 0.3, rs * 0.3, thick + 0.95, 20), mMetal(K.steel));
  shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.3; sun.add(shaft);
  const hub = sm(new THREE.CylinderGeometry(rs * 0.62, rs * 0.62, 0.1, 28), mCol(K.dgray));
  hub.rotation.x = Math.PI / 2; hub.position.z = thick / 2 + 0.07; sun.add(hub);

  /* 行星架：橙色环 + 销轴 + 辐板 */
  const carrier = new THREE.Group();
  const ringC = mk(new THREE.TorusGeometry(rs + rp, 0.075, 12, 64), mCol(K.orange));
  ringC.position.z = thick / 2 + 0.16; carrier.add(ringC);
  for (let k = 0; k < n; k++) {
    const a = k * Math.PI * 2 / n;
    const pin = mk(new THREE.CylinderGeometry(0.075, 0.075, thick + 0.36, 16), mCol(K.orange));
    pin.rotation.x = Math.PI / 2; pin.position.set(Math.cos(a) * (rs + rp), Math.sin(a) * (rs + rp), 0.1);
    carrier.add(pin);
    const arm = mk(new THREE.BoxGeometry(rs + rp, 0.11, 0.07), mCol(K.orange));
    arm.position.set(Math.cos(a) * (rs + rp) / 2, Math.sin(a) * (rs + rp) / 2, thick / 2 + 0.16);
    arm.rotation.z = a; carrier.add(arm);
    const capP = sm(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), mCol(K.dgray));
    capP.rotation.x = Math.PI / 2; capP.position.set(Math.cos(a) * (rs + rp), Math.sin(a) * (rs + rp), thick / 2 + 0.31);
    carrier.add(capP);
  }
  grp.add(carrier);

  const ps = 2 * Math.PI / Ns, pp = 2 * Math.PI / Np, pr = 2 * Math.PI / Nr;
  const planetPhase = [];
  for (let k = 0; k < n; k++) {
    const th = k * Math.PI * 2 / n;
    const fs = frac(th / ps), target = frac(-fs - 0.5), phi = th + Math.PI;
    planetPhase.push(frac(phi / pp - target) * pp);
  }
  const targetR = frac(frac((0 - planetPhase[0]) / pp) + 0.5);
  ring.rotation.z = frac(0 / pr - targetR) * pr;

  grp.userData = { Ns, Np, Nr, rs, rp, rr, parts: { sun, ring, planets, carrier } };
  grp.userData.setCarrier = function (wc) {
    const ws = (Ns + Nr) / Ns * wc;
    sun.rotation.z = ws; carrier.rotation.z = wc;
    for (let k = 0; k < n; k++) {
      const th = wc + k * Math.PI * 2 / n;
      const wp = wc * (1 + Ns / Np) - ws * Ns / Np;
      planets[k].position.set(Math.cos(th) * (rs + rp), Math.sin(th) * (rs + rp), 0);
      planets[k].rotation.z = wp + planetPhase[k];
    }
  };
  grp.userData.setCarrier(0);

  /* 平放：局部 Z 轴 → 世界 Y 轴 */
  const holder = new THREE.Group();
  grp.rotation.x = -Math.PI / 2;
  holder.add(grp);
  /* 底座：托住齿圈壳体 */
  if (o.pedestal !== false) {
    const cup = cyl(rr + m * 4.5 + 0.16, 0.3, K.lgray, { seg: 56, edge: true, eo: 0.35 });
    cup.position.y = -thick / 2 - 0.17; holder.add(cup);
    const foot = cyl(rr + m * 4.5 + 0.34, 0.1, K.mgray, { seg: 56 });
    foot.position.y = -thick / 2 - 0.36; holder.add(foot);
  }
  holder.userData = grp.userData;
  return holder;
}

/* ---------- 能量流：管路 + 流动粒子 ---------- */
function makeFlow(points, color, o = {}) {
  const grp = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points.map(p => V3(p[0], p[1], p[2])), false, 'catmullrom', 0.12);
  const tubSeg = o.seg || 80, radSeg = 8;
  const tubeGeo = new THREE.TubeGeometry(curve, tubSeg, o.r || 0.06, radSeg, false);
  const tubeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o.o || 0.5 });
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  grp.add(tube);
  const total = tubSeg * radSeg * 6;
  const n = o.n || 8;
  const dots = [];
  const dotMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
  const dotGeo = new THREE.SphereGeometry(o.size || 0.1, 14, 10);
  for (let i = 0; i < n; i++) { const d = new THREE.Mesh(dotGeo, dotMat); grp.add(d); dots.push(d); }
  grp.userData.curve = curve;
  grp.userData.update = function (t, alpha = 1, speed = 0.32, reveal = 1) {
    const a = clamp(alpha);
    tubeMat.opacity = (o.o || 0.5) * a;
    tubeGeo.setDrawRange(0, Math.floor(total * clamp(reveal)));
    tube.visible = a > 0.02 && reveal > 0.01;
    dotMat.opacity = a;
    for (let i = 0; i < n; i++) {
      const u = frac(t * speed + i / n);
      curve.getPointAt(u, dots[i].position);
      dots[i].visible = a > 0.02 && u <= clamp(reveal);
      dots[i].scale.setScalar(0.75 + 0.45 * Math.sin(u * Math.PI));
    }
  };
  grp.userData.update(0, 0, 0.3, 1);
  return grp;
}

/* ---------- 部件 ---------- */
function makeEngine(accent = K.orange) {
  const g = new THREE.Group();
  const block = box(1.0, 0.46, 0.68, K.white, { r: 0.08, mat: mSatin(0xfbfcfd) }); block.position.y = -0.02; g.add(block);
  const pan = box(0.9, 0.14, 0.58, K.mgray, { r: 0.06, b: 0.02, edge: false }); pan.position.y = -0.3; g.add(pan);
  const head = box(0.96, 0.2, 0.64, accent, { r: 0.06 }); head.position.y = 0.31; g.add(head);
  const cover = box(0.86, 0.1, 0.46, K.dgray, { r: 0.05, b: 0.02, edge: false }); cover.position.y = 0.46; g.add(cover);
  for (let i = 0; i < 4; i++) {
    const x = -0.3 + i * 0.2;
    const coil = cyl(0.075, 0.14, K.white, { seg: 16, edge: false }); coil.position.set(x, 0.56, 0); g.add(coil);
    const inj = sm(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10), mCol(K.dgray));
    inj.rotation.x = Math.PI / 2; inj.position.set(x, 0.33, 0.36); g.add(inj);
    const exh = sm(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10), mCol(K.copper));
    exh.rotation.x = Math.PI / 2; exh.position.set(x, 0.26, -0.38); g.add(exh);
  }
  const intake = box(0.84, 0.14, 0.14, K.lgray, { r: 0.05, b: 0.02, edge: false }); intake.position.set(0, 0.33, 0.42); g.add(intake);
  const exhMan = box(0.84, 0.1, 0.1, K.copper, { r: 0.04, b: 0.02, edge: false }); exhMan.position.set(0, 0.2, -0.44); g.add(exhMan);
  /* 前端：正时罩 + 皮带轮组 */
  const timing = box(0.06, 0.4, 0.5, K.lgray, { r: 0.04, b: 0.02, edge: false }); timing.position.set(0.52, 0.05, 0); g.add(timing);
  const crank = mk(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 24), mDark());
  crank.rotation.z = Math.PI / 2; crank.position.set(0.58, -0.1, 0); g.add(crank);
  const p2 = sm(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 20), mDark());
  p2.rotation.z = Math.PI / 2; p2.position.set(0.58, 0.22, 0.14); g.add(p2);
  const p3 = p2.clone(); p3.position.z = -0.14; g.add(p3);
  /* 飞轮壳 */
  const fly = mk(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 28), mMetal(0xc9d2db));
  fly.rotation.z = Math.PI / 2; fly.position.set(-0.54, -0.05, 0); g.add(fly);
  g.userData.pulley = crank; g.userData.anchor = V3(0, 0.62, 0);
  return g;
}
function makeMotor(accent = K.teal, r = 0.36) {
  const g = new THREE.Group();
  const L = 0.6;
  const shell = cyl(r, L, K.white, { seg: 40, mat: mSatin(0xfbfcfd) }); shell.rotation.z = Math.PI / 2; g.add(shell);
  [-1, 1].forEach(sg => {
    const bell = cyl(r * 1.05, 0.07, K.lgray, { seg: 40, edge: false });
    bell.rotation.z = Math.PI / 2; bell.position.x = sg * (L / 2 + 0.01); g.add(bell);
  });
  const band = cyl(r * 1.03, 0.14, accent, { seg: 40, edge: false }); band.rotation.z = Math.PI / 2; g.add(band);
  [-0.2, 0.2].forEach(x => {
    const fin = sm(new THREE.TorusGeometry(r * 0.99, 0.028, 8, 36), mCol(K.mgray));
    fin.rotation.y = Math.PI / 2; fin.position.x = x; g.add(fin);
  });
  const rotor = new THREE.Group();
  const shaft = mk(new THREE.CylinderGeometry(r * 0.26, r * 0.26, L + 0.42, 20), mMetal(K.steel));
  shaft.rotation.z = Math.PI / 2; rotor.add(shaft);
  const key = box(L + 0.3, r * 0.12, r * 0.12, K.dgray, { edge: false, r: 0.01, b: 0.005 });
  key.position.y = r * 0.26; rotor.add(key);
  g.add(rotor); g.userData.rotor = rotor;
  const tbox = box(0.26, 0.12, 0.2, K.dgray, { r: 0.03, b: 0.015, edge: false });
  tbox.position.y = r + 0.04; g.add(tbox);
  for (let i = 0; i < 3; i++) {
    const tm = sm(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10), mCol([K.yellow, K.green, K.red][i]));
    tm.position.set(-0.07 + i * 0.07, r + 0.13, 0); g.add(tm);
  }
  const foot = box(0.34, 0.06, r * 1.5, K.mgray, { r: 0.02, b: 0.01, edge: false });
  foot.position.y = -r - 0.01; g.add(foot);
  g.userData.anchor = V3(0, r, 0);
  return g;
}
function makeBattery(o = {}) {
  const cols = o.cols || 8, rows = o.rows || 3;
  const cw = 0.22, cd = 0.36, ch = o.cellH || 0.13, gx = 0.035, gz = 0.045;
  const w = cols * (cw + gx) + 0.14, d = rows * (cd + gz) + 0.14;
  const g = new THREE.Group();
  const color = o.color || K.teal;
  const cool = box(w + 0.06, 0.04, d + 0.06, K.mgray, { r: 0.05, b: 0.01, edge: false }); cool.position.y = 0.02; g.add(cool);
  const tray = box(w, 0.1, d, K.white, { r: 0.06, b: 0.02 }); tray.position.y = 0.09; g.add(tray);
  const cells = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const c = box(cw, ch, cd, color, { r: 0.03, b: 0.012, edge: false, mat: mSatin(color, {}) });
    c.position.set(-w / 2 + 0.14 + i * (cw + gx), 0.14 + ch / 2, -d / 2 + 0.2 + j * (cd + gz));
    g.add(c); cells.push(c);
  }
  /* 汇流排 */
  for (let j = 0; j < rows; j++) {
    const bar = box(w - 0.34, 0.022, 0.05, K.copper, { r: 0.01, b: 0.005, edge: false });
    bar.position.set(-0.04, 0.14 + ch + 0.012, -d / 2 + 0.2 + j * (cd + gz) + (j % 2 ? 0.09 : -0.09));
    g.add(bar);
  }
  /* BMS + 指示灯 */
  const bms = box(0.11, ch * 0.9, d - 0.3, K.dgray, { r: 0.02, b: 0.01, edge: false });
  bms.position.set(w / 2 - 0.085, 0.14 + ch * 0.45, 0); g.add(bms);
  const led = box(0.02, 0.03, d - 0.5, color, { r: 0.005, b: 0.004, edge: false, mat: mGlow(color, 0.7) });
  led.position.set(w / 2 - 0.025, 0.14 + ch * 0.82, 0); g.add(led);
  /* 极柱 */
  [-1, 1].forEach((sg, i) => {
    const tm = sm(new THREE.CylinderGeometry(0.035, 0.035, 0.09, 12), mCol(i ? K.dgray : K.red));
    tm.position.set(-w / 2 + 0.08, 0.14 + ch + 0.03, sg * (d / 2 - 0.22)); g.add(tm);
  });
  g.userData.cells = cells; g.userData.w = w; g.userData.d = d; g.userData.anchor = V3(0, 0.14 + ch, 0);
  return g;
}
/* 车轮：车削轮胎 + 胎侧细环 + 环形轮唇 + 五辐轮毂 + 辐后制动盘 + 卡钳 */
function tireGeo(r, w) {
  const ri = r * 0.62, hw = w / 2, c = Math.min(r * 0.16, hw * 0.55);
  return new THREE.LatheGeometry([
    new THREE.Vector2(ri, -hw), new THREE.Vector2(r - c, -hw), new THREE.Vector2(r, -hw + c),
    new THREE.Vector2(r, hw - c), new THREE.Vector2(r - c, hw), new THREE.Vector2(ri, hw),
  ], 36);
}
function makeWheel(r = 0.42, w = 0.28, capColor = K.teal) {
  const g = new THREE.Group();
  const rot = new THREE.Group(); rot.rotation.x = Math.PI / 2; g.add(rot);
  rot.add(mk(tireGeo(r, w), mDark({ color: 0x222930 })));
  /* 胎侧细环：让轮胎在转动时也看得出层次 */
  [-1, 1].forEach(sg => {
    const sw = sm(new THREE.TorusGeometry(r * 0.84, 0.012, 6, 40), mCol(0x3b4652));
    sw.rotation.x = Math.PI / 2; sw.position.y = sg * (w / 2 - 0.004); rot.add(sw);
    const sw2 = sm(new THREE.TorusGeometry(r * 0.965, 0.013, 6, 40), mCol(0x2c343e));
    sw2.rotation.x = Math.PI / 2; sw2.position.y = sg * (w / 2 - 0.022); rot.add(sw2);
  });
  /* 轮辋：环形轮唇 + 内凹制动盘 + 深色底板，辐条之间能看到层次 */
  const lip = mk(extrude(annulusShape(r * 0.66, r * 0.52), w * 0.74, 0.02), mMetal(0xd2dbe4));
  lip.rotation.x = Math.PI / 2; rot.add(lip);
  const disc = sm(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 0.1, 26), mMetal(0x8a97a5));
  disc.position.y = -w * 0.12; rot.add(disc);
  const back = sm(new THREE.CylinderGeometry(r * 0.52, r * 0.52, w * 0.06, 24), mCol(0x3d4855));
  back.position.y = -w * 0.26; rot.add(back);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const sp = sm(new THREE.BoxGeometry(r * 0.54, w * 0.86, r * 0.15), mMetal(0xf4f7fa));
    sp.position.set(Math.cos(a) * r * 0.31, 0, Math.sin(a) * r * 0.31);
    sp.rotation.y = -a; rot.add(sp);
  }
  rot.add(sm(new THREE.CylinderGeometry(r * 0.19, r * 0.19, w * 0.94, 20), mCol(capColor)));
  rot.add(sm(new THREE.CylinderGeometry(r * 0.08, r * 0.08, w * 0.98, 16), mCol(K.dgray)));
  /* 卡钳：不随轮转，藏在辐条后面 */
  const cal = sm(new THREE.BoxGeometry(r * 0.24, r * 0.36, w * 0.24), mCol(capColor));
  cal.position.set(-r * 0.28, r * 0.06, 0); g.add(cal);
  /* 轮轴沿 z，绕本地 y 转；正角度 = 朝 +x（车头方向）滚 */
  g.userData.spin = function (t) { rot.rotation.y = -t; };
  return g;
}
/* 轮廓挤出（居中于 z） */
function extrudeProf(prof, depth, bevel) {
  const shape = new THREE.Shape();
  prof.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 12 });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}
/* 整车轮廓：轴距内收、轮拱半径 0.55（配 0.44 轮径）
 * o.suv：加高腰线与座舱、后段更方，用来区分轿车 / SUV */
function carBodyShape(suv) {
  const s = new THREE.Shape();
  const wy = 0.44, ar = 0.55, fx = 1.46, rx = -1.42;
  const top = suv ? 1.14 : 1.02, nose = suv ? 0.86 : 0.79, tail = suv ? 0.98 : 0.80, deck = suv ? 1.12 : 0.97;
  s.moveTo(2.36, 0.34);
  s.lineTo(fx + ar, 0.34); s.absarc(fx, wy, ar, 0, Math.PI, false); s.lineTo(fx - ar, 0.34);
  s.lineTo(rx + ar, 0.34); s.absarc(rx, wy, ar, 0, Math.PI, false); s.lineTo(rx - ar, 0.34);
  s.lineTo(-2.30, 0.34); s.lineTo(-2.38, 0.50); s.lineTo(-2.38, tail); s.lineTo(-2.22, deck);
  s.lineTo(-1.55, top); s.lineTo(1.02, top); s.lineTo(1.78, suv ? 1.06 : 0.93); s.lineTo(2.30, nose);
  s.lineTo(2.40, 0.60);
  s.closePath();
  return s;
}
/* 四边形向重心收缩 k，留出窗框 */
function insetQuad(pts, k) {
  const cx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4;
  const cy = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
  return pts.map(([x, y]) => [x + (cx - x) * k, y + (cy - y) * k]);
}
/* 在 a→b 这条斜边上贴一块面板（挡风玻璃 / 后窗）。轮廓顺时针走，外法线取 (-uy, ux) */
function slopePanel(a, b, w, mat, off) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const m = mk(new THREE.BoxGeometry(len * 0.86, 0.02, w), mat);
  m.rotation.z = Math.atan2(uy, ux);
  m.position.set((a[0] + b[0]) / 2 - uy * off, (a[1] + b[1]) / 2 + ux * off, 0);
  return m;
}
function makeCarBody(color = K.white, o = {}) {
  const g = new THREE.Group();
  const W = 1.74, suv = !!o.suv, H2 = W / 2;
  const paint = mSatin(color, {});
  const DARK = 0x46515d, BLACK = 0x232b34;      // 下包围 / 窗框胶条的深色
  const body = mk(extrude(carBodyShape(suv), W, 0.07), paint); g.add(body);
  edges(body, 0x8a9bab, 0.45);

  /* 底盘暗带：车底深色护板，视觉上把车「压」到地面 */
  const under = sm(new THREE.BoxGeometry(4.0, 0.06, W - 0.34), mCol(BLACK));
  under.position.set(0.02, 0.3, 0); g.add(under);

  /* 座舱：白色壳体 + 黑色窗框 + 深色玻璃 + 全景天幕 + 鲨鱼鳍 */
  const cabW = W - 0.1;
  const cab = suv
    ? [[-2.10, 1.12], [-1.75, 1.62], [0.30, 1.64], [1.02, 1.12]]
    : [[-1.48, 0.97], [-0.98, 1.43], [0.36, 1.45], [1.06, 0.97]];
  const cabin = mk(extrudeProf(cab, cabW, 0.05), paint); g.add(cabin);
  edges(cabin, 0x8a9bab, 0.4);
  const glass = mGlass(), trimMat = mCol(BLACK);
  /* 前后挡风：黑色边框 + 玻璃 */
  g.add(slopePanel(cab[2], cab[3], cabW - 0.14, trimMat, 0.05));
  g.add(slopePanel(cab[2], cab[3], cabW - 0.3, glass, 0.064));
  g.add(slopePanel(cab[0], cab[1], cabW - 0.14, trimMat, 0.05));
  g.add(slopePanel(cab[0], cab[1], cabW - 0.3, glass, 0.064));
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const bot = (t) => lerp2(cab[0], cab[3], t), top = (t) => lerp2(cab[1], cab[2], t);
  const wins = suv
    ? [[0.06, 0.44, 0.08, 0.46], [0.47, 0.94, 0.47, 0.88]]
    : [[0.07, 0.45, 0.10, 0.46], [0.49, 0.94, 0.49, 0.90]];
  wins.forEach(([b0, b1, t0, t1]) => {
    const quad = [bot(b0), bot(b1), top(t1), top(t0)];
    [-1, 1].forEach(sg => {
      const fr = mk(extrudeProf(insetQuad(quad, 0.045), 0.018, 0.004), trimMat);
      fr.position.z = sg * (cabW / 2 + 0.002); g.add(fr);
      const wn = mk(extrudeProf(insetQuad(quad, 0.085), 0.022, 0.004), glass);
      wn.position.z = sg * (cabW / 2 + 0.01); g.add(wn);
    });
  });
  const roof = box(cab[2][0] - cab[1][0] + 0.06, 0.07, cabW - 0.08, color, { r: 0.05, b: 0.02, edge: false });
  roof.position.set((cab[1][0] + cab[2][0]) / 2, (cab[1][1] + cab[2][1]) / 2 + 0.045, 0); g.add(roof);
  /* 全景天幕：车顶一块深色玻璃，四周留一圈白边 */
  const roofY = (cab[1][1] + cab[2][1]) / 2 + 0.118;
  const roofLen = cab[2][0] - cab[1][0];
  const glassRoof = sm(extrude(rrectShape(roofLen * 0.64, cabW - 0.46, 0.14), 0.03, 0.01), glass);
  glassRoof.rotation.x = -Math.PI / 2;
  glassRoof.position.set((cab[1][0] + cab[2][0]) / 2 + roofLen * 0.05, roofY, 0);
  edges(glassRoof, 0x8a9bab, 0.45); g.add(glassRoof);
  const fin = box(0.1, 0.075, 0.036, BLACK, { r: 0.015, b: 0.01, edge: false });
  fin.position.set(cab[1][0] + 0.14, roofY + 0.03, 0); fin.rotation.z = -0.32; g.add(fin);

  /* 机盖 / 后备箱分缝 */
  const seamY = (suv ? 1.14 : 1.02) + 0.07;
  [1.10, -1.62].forEach(x => {
    const s2 = box(0.016, 0.02, W - 0.34, K.mgray, { r: 0.005, b: 0.004, edge: false });
    s2.position.set(x, seamY, 0); g.add(s2);
  });
  /* 机盖两条特征线：贴合挤出倒角后的机盖斜面（surface = 轮廓法向 +0.07） */
  const hp0 = [1.02, suv ? 1.14 : 1.02], hp1 = [1.78, suv ? 1.06 : 0.93];
  const hdx = hp1[0] - hp0[0], hdy = hp1[1] - hp0[1], hLen = Math.hypot(hdx, hdy);
  const hox = -hdy / hLen * 0.07, hoy = hdx / hLen * 0.07;
  [-0.42, 0.42].forEach(z => {
    const hl = sm(new THREE.BoxGeometry(hLen * 0.8, 0.014, 0.024), mCol(0xc2ceda));
    hl.position.set((hp0[0] + hp1[0]) / 2 + hox, (hp0[1] + hp1[1]) / 2 + hoy + 0.006, z);
    hl.rotation.z = Math.atan2(hdy, hdx); g.add(hl);
  });

  /* 轮拱：深色轮舱内衬 + 加厚轮眉包边 */
  [[-1.42, 1], [1.46, 1], [-1.42, -1], [1.46, -1]].forEach(([x, sg]) => {
    const liner = sm(new THREE.CylinderGeometry(0.53, 0.53, 0.22, 24, 1, true, Math.PI / 2, Math.PI),
      mDark({ color: 0x2a323b, side: THREE.DoubleSide }));
    liner.rotation.x = Math.PI / 2; liner.position.set(x, 0.44, sg * 0.75); g.add(liner);
    const arcT = mk(new THREE.TorusGeometry(0.565, 0.03, 8, 30, Math.PI), mCol(DARK));
    arcT.position.set(x, 0.44, sg * (H2 + 0.008)); g.add(arcT);
  });

  /* 侧面：肩线饰条 + 门板折线 + 门缝 + 隐藏式门把手 + 后视镜 + 侧裙 */
  [-1, 1].forEach(sg => {
    const z = sg * (H2 + 0.012);
    const belt = sm(new THREE.BoxGeometry(2.56, 0.028, 0.026), mMetal(0xe4eaf0));
    belt.position.set(-0.22, suv ? 1.1 : 0.99, sg * (H2 + 0.006)); g.add(belt);
    const crease = sm(new THREE.BoxGeometry(1.86, 0.016, 0.018), mCol(0xb9c6d3));
    crease.position.set(0.02, 0.68, z); g.add(crease);
    [-0.3, 0.62].forEach(x => {
      const seam = box(0.016, suv ? 0.6 : 0.5, 0.02, K.mgray, { r: 0.005, b: 0.004, edge: false });
      seam.position.set(x, suv ? 0.82 : 0.78, z); g.add(seam);
    });
    [0.12, -0.62].forEach(x => {
      const rec = sm(new THREE.BoxGeometry(0.21, 0.05, 0.018), mCol(0x55606c));
      rec.position.set(x, suv ? 1.0 : 0.885, z); g.add(rec);
      const hd = sm(new THREE.BoxGeometry(0.17, 0.03, 0.026), mMetal(0xdde5ec));
      hd.position.set(x, suv ? 1.0 : 0.885, z + sg * 0.008); g.add(hd);
    });
    const mir = box(0.13, 0.1, 0.2, color, { r: 0.04, b: 0.015, edge: false });
    mir.position.set(0.96, suv ? 1.24 : 1.1, sg * (H2 + 0.16)); g.add(mir);
    const mirLamp = sm(new THREE.BoxGeometry(0.02, 0.055, 0.15), mCol(0x2b3744));
    mirLamp.position.set(0.966, suv ? 1.24 : 1.1, sg * (H2 + 0.16)); g.add(mirLamp);
    const mirArm = box(0.06, 0.05, 0.1, K.dgray, { r: 0.01, b: 0.005, edge: false });
    mirArm.position.set(0.96, suv ? 1.21 : 1.07, sg * (H2 + 0.05)); g.add(mirArm);
    const skirt = box(1.74, 0.1, 0.055, DARK, { r: 0.025, b: 0.012, edge: false });
    skirt.position.set(0.02, 0.375, z + sg * 0.006); g.add(skirt);
  });
  /* 充电口盖（前翼子板，+z 侧） */
  const flap = box(0.2, 0.15, 0.02, color, { r: 0.045, b: 0.008, edge: true, ec: 0x8a9bab, eo: 0.5 });
  flap.position.set(0.94, 0.915, H2 + 0.008); g.add(flap);

  /* 前脸：贯穿式灯带（深色灯腔 + 暖白灯条，贴合鼻部斜面）+ 封闭格栅 + 绿牌 + 前唇 */
  const face = new THREE.Group();
  if (suv) { face.position.set(2.415, 0.755, 0); face.rotation.z = Math.atan2(-0.26, 0.1); }
  else { face.position.set(2.412, 0.728, 0); face.rotation.z = Math.atan2(-0.19, 0.1); }
  const lightBox = box(0.085, 0.055, 1.64, BLACK, { r: 0.03, b: 0.012, edge: false });
  lightBox.position.set(0, 0.004, 0); face.add(lightBox);
  const drl = box(0.036, 0.042, 1.56, 0xffe9a6, { r: 0.015, b: 0.008, edge: false, mat: mGlow(0xffe9a6, 1.0) });
  drl.position.set(0, 0.034, 0); face.add(drl);
  g.add(face);
  const yGr = suv ? 0.6 : 0.575;
  const grille = box(0.05, 0.11, 0.92, 0x2e3944, { r: 0.025, b: 0.01, edge: false });
  grille.position.set(2.455, yGr, 0); g.add(grille);
  [-0.036, 0, 0.036].forEach(dy => {
    const slat = sm(new THREE.BoxGeometry(0.02, 0.012, 0.84), mCol(0x8a98a7));
    slat.position.set(2.483, yGr + dy, 0); g.add(slat);
  });
  const fp = box(0.03, 0.11, 0.42, K.green, { r: 0.022, b: 0.008, edge: false });
  fp.position.set(2.458, yGr - 0.135, 0); g.add(fp);
  const splitter = box(0.09, 0.05, 1.5, DARK, { r: 0.02, b: 0.01, edge: false });
  splitter.position.set(2.4, 0.315, 0); g.add(splitter);

  /* 尾部：贯穿式尾灯 + 后饰板 + 绿牌 + 扩散器 + 小鸭尾 */
  const yTl = suv ? 0.9 : 0.76;
  const tlTrim = box(0.045, 0.13, 1.62, BLACK, { r: 0.03, b: 0.01, edge: false });
  tlTrim.position.set(-2.447, yTl, 0); g.add(tlTrim);
  const tlBar = box(0.05, 0.05, 1.56, K.red, { r: 0.02, b: 0.008, edge: false, mat: mGlow(K.red, 0.55) });
  tlBar.position.set(-2.462, yTl, 0); g.add(tlBar);
  const rp = box(0.03, 0.11, 0.42, K.green, { r: 0.022, b: 0.008, edge: false });
  rp.position.set(-2.462, yTl - 0.24, 0); g.add(rp);
  const diff = box(0.07, 0.1, 1.32, DARK, { r: 0.025, b: 0.01, edge: false });
  diff.position.set(-2.425, 0.42, 0); g.add(diff);
  const spoiler = box(0.13, 0.03, W - 0.3, color, { r: 0.02, b: 0.01, edge: false });
  spoiler.position.set(-2.24, suv ? 1.19 : 1.055, 0); g.add(spoiler);

  /* 车轮：0.44 半径，轮心与轮拱同心 */
  const wheels = [];
  [[-1.42, 0.85], [1.46, 0.85], [-1.42, -0.85], [1.46, -0.85]].forEach(([x, z]) => {
    const w = makeWheel(0.44, 0.3); w.position.set(x, 0.44, z); g.add(w); wheels.push(w);
  });
  g.userData.wheels = wheels; g.userData.body = body; g.userData.glass = cabin;
  g.userData.spin = function (t, v = 1) { wheels.forEach(w => w.userData.spin(t * v)); };
  return g;
}
/* 底盘 + 四轮（承载部件的底板）：地板 + 纵梁 + 横梁 + 车轴 + 悬架 */
function makeChassis(o = {}) {
  const g = new THREE.Group();
  const L = o.len || 5.2, Wd = o.wid || 1.9;
  const plate = box(L, 0.08, Wd, K.white, { r: 0.3, b: 0.03, eo: 0.4 }); plate.position.y = 0.38; g.add(plate);
  [-1, 1].forEach(sg => {
    const rail = box(L - 0.6, 0.14, 0.12, K.mgray, { r: 0.04, b: 0.02, edge: false });
    rail.position.set(0, 0.45, sg * (Wd / 2 - 0.3)); g.add(rail);
  });
  [-L / 2 + 0.55, 0, L / 2 - 0.55].forEach(x => {
    const cr = box(0.12, 0.1, Wd - 0.5, K.mgray, { r: 0.04, b: 0.02, edge: false });
    cr.position.set(x, 0.44, 0); g.add(cr);
  });
  const wheels = [];
  [[-L / 2 + 0.95, Wd / 2 - 0.1], [L / 2 - 0.95, Wd / 2 - 0.1], [-L / 2 + 0.95, -Wd / 2 + 0.1], [L / 2 - 0.95, -Wd / 2 + 0.1]].forEach(([x, z]) => {
    const w = makeWheel(0.42); w.position.set(x, 0.42, z); g.add(w); wheels.push(w);
    const st = sm(new THREE.CylinderGeometry(0.045, 0.07, 0.46, 14), mMetal(K.steel));
    st.position.set(x, 0.6, Math.sign(z) * (Wd / 2 - 0.24)); st.rotation.z = 0.22; g.add(st);
  });
  [-L / 2 + 0.95, L / 2 - 0.95].forEach(x => {
    const axle = sm(new THREE.CylinderGeometry(0.06, 0.06, Wd - 0.16, 16), mMetal(K.steel));
    axle.rotation.x = Math.PI / 2; axle.position.set(x, 0.42, 0); g.add(axle);
  });
  g.userData.wheels = wheels; g.userData.plate = plate; g.userData.L = L; g.userData.W = Wd;
  g.userData.spin = function (t, v = 1) { wheels.forEach(w => w.userData.spin(t * v)); };
  return g;
}
/* 车牌（带文字贴图） */
function makePlate(color = K.blue, w = 1.5, h = 0.62, text = '') {
  const g = new THREE.Group();
  const p = box(w, h, 0.08, color, { r: 0.08, b: 0.02, mat: mCol(color, {}) }); g.add(p);
  const inner = box(w - 0.14, h - 0.14, 0.02, K.white, { r: 0.05, b: 0.005, edge: false }); inner.position.z = 0.045; g.add(inner);
  g.userData.inner = inner;
  if (text) {
    const green = color === K.green;
    const tex = canvasTex(512, 200, (c, cw, ch) => {
      c.clearRect(0, 0, cw, ch);
      if (green) {
        const gr = c.createLinearGradient(0, 0, 0, ch);
        gr.addColorStop(0, '#f4fbf6'); gr.addColorStop(1, '#c6efd6');
        c.fillStyle = gr; c.fillRect(0, 0, cw, ch);
      } else {
        c.fillStyle = '#2f6bff'; c.fillRect(0, 0, cw, ch);
        c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(10, 10, cw - 20, ch - 20);
      }
      c.fillStyle = green ? '#0f1820' : '#ffffff';
      let fs = 108;
      c.font = `900 ${fs}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
      const tw = c.measureText(text).width;
      if (tw > cw - 70) fs = Math.floor(fs * (cw - 70) / tw);
      c.font = `900 ${fs}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(text, cw / 2, ch / 2 + 6);
    });
    const tp = texPlane(w - 0.16, h - 0.16, tex); tp.position.z = 0.058; g.add(tp);
  }
  return g;
}
/* 充电桩（带屏幕贴图）；o.bare = true 时不带默认枪线，由调用方按车的充电口位置自己接 */
function makeCharger(o = {}) {
  const g = new THREE.Group();
  const body = box(0.7, 1.6, 0.4, K.white, { r: 0.12 }); body.position.y = 0.8; g.add(body);
  const scr = box(0.46, 0.34, 0.04, K.ink, { r: 0.05, b: 0.01, edge: false }); scr.position.set(0, 1.2, 0.21); g.add(scr);
  const tex = canvasTex(320, 240, (c, cw, ch) => {
    c.fillStyle = '#0f1820'; c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#00c8b4'; c.font = '900 78px "Microsoft YaHei",sans-serif'; c.textAlign = 'center';
    c.fillText('7.0', cw / 2 - 20, 110);
    c.font = '700 34px "Microsoft YaHei",sans-serif'; c.fillStyle = '#9fb0c0'; c.fillText('kW', cw / 2 + 82, 108);
    c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(40, 150, cw - 80, 16);
    c.fillStyle = '#00c8b4'; c.fillRect(40, 150, (cw - 80) * 0.62, 16);
    c.fillStyle = '#ffffff'; c.font = '700 32px "Microsoft YaHei",sans-serif'; c.fillText('充电中', cw / 2, 212);
  });
  const sp = texPlane(0.4, 0.3, tex); sp.position.set(0, 1.2, 0.235); g.add(sp);
  const led = box(0.4, 0.04, 0.02, K.teal, { r: 0.01, b: 0.004, edge: false, mat: mGlow(K.teal, 0.7) });
  led.position.set(0, 1.46, 0.205); g.add(led);
  const holster = box(0.14, 0.3, 0.12, K.dgray, { r: 0.03, b: 0.01, edge: false }); holster.position.set(0.38, 0.95, 0); g.add(holster);
  const base = box(0.9, 0.12, 0.6, K.mgray, { r: 0.08 }); base.position.y = 0.06; g.add(base);
  if (o.bare) return g;
  const cable = makeFlow([[0.36, 1.0, 0], [0.75, 0.55, 0.1], [1.05, 0.2, 0.3], [1.3, 0.5, 0.55]], K.teal, { n: 5, size: 0.07, r: 0.045, o: 0.75 });
  g.add(cable); g.userData.cable = cable;
  const gun = box(0.18, 0.14, 0.1, K.dgray, { r: 0.03, b: 0.01, edge: false }); gun.position.set(1.34, 0.56, 0.56); g.add(gun);
  return g;
}
/* 加油机（带屏幕贴图） */
function makePump() {
  const g = new THREE.Group();
  const body = box(0.9, 1.7, 0.5, K.white, { r: 0.12 }); body.position.y = 0.85; g.add(body);
  const top = box(1.0, 0.22, 0.6, K.orange, { r: 0.08 }); top.position.y = 1.8; g.add(top);
  const scr = box(0.56, 0.38, 0.04, K.ink, { r: 0.05, b: 0.01, edge: false }); scr.position.set(0, 1.3, 0.26); g.add(scr);
  const tex = canvasTex(360, 240, (c, cw, ch) => {
    c.fillStyle = '#0f1820'; c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#ffb800'; c.font = '900 56px "Microsoft YaHei",sans-serif'; c.textAlign = 'left';
    c.fillText('92#', 26, 76);
    c.fillStyle = '#ffffff'; c.font = '900 84px "Microsoft YaHei",sans-serif'; c.fillText('7.68', 26, 172);
    c.fillStyle = '#9fb0c0'; c.font = '700 30px "Microsoft YaHei",sans-serif'; c.fillText('元/升', 240, 170);
  });
  const sp = texPlane(0.5, 0.33, tex); sp.position.set(0, 1.3, 0.285); g.add(sp);
  const panel = box(0.5, 0.5, 0.03, K.lgray, { r: 0.05, b: 0.01, edge: false }); panel.position.set(0, 0.62, 0.26); g.add(panel);
  const nozzle = box(0.14, 0.4, 0.14, K.dgray, { r: 0.04 }); nozzle.position.set(0.55, 0.9, 0.1); g.add(nozzle);
  const hose = makeFlow([[0.5, 1.5, 0.1], [0.72, 1.25, 0.1], [0.66, 0.95, 0.1]], K.dgray, { n: 0, size: 0.02, r: 0.035, o: 0.9 });
  g.add(hose);
  const base = box(1.1, 0.1, 0.7, K.mgray, { r: 0.08 }); base.position.y = 0.05; g.add(base);
  return g;
}
/* 立体柱（图表）：底座 + 柱体 + 顶部高光 */
function makeBar(h, color, w = 0.9) {
  const g = new THREE.Group();
  const base = box(w + 0.24, 0.05, w + 0.24, K.mgray, { r: 0.08, b: 0.015, edge: false }); base.position.y = 0.025; g.add(base);
  const m = new THREE.Group();
  const b = box(w, 1, w, color, { r: 0.1, b: 0.03, mat: mCol(color, {}) }); m.add(b);
  const cap = box(w - 0.18, 0.02, w - 0.18, K.white, { r: 0.05, b: 0.005, edge: false, mat: mCol(0xffffff, { transparent: true, opacity: 0.3 }) });
  cap.position.y = 0.5; m.add(cap);
  g.add(m);
  g.userData.bar = m; g.userData.h = h;
  return g;
}
/* 产业链节点：小厂房 */
function makeNode(i, accent, h) {
  const g = new THREE.Group();
  const b = box(1.7, h, 1.7, i < 3 ? K.lgray : K.white, { r: 0.16 }); b.position.y = h / 2; g.add(b);
  const cap = box(1.7, 0.14, 1.7, accent, { r: 0.12, b: 0.02, edge: false }); cap.position.y = h + 0.07; g.add(cap);
  const win = box(1.15, 0.13, 0.02, K.dgray, { r: 0.03, b: 0.005, edge: false }); win.position.set(0, h * 0.62, 0.86); g.add(win);
  const win2 = win.clone(); win2.rotation.y = Math.PI / 2; win2.position.set(0.86, h * 0.62, 0); g.add(win2);
  const door = box(0.3, h * 0.42, 0.02, K.mgray, { r: 0.02, b: 0.005, edge: false }); door.position.set(-0.45, h * 0.21, 0.86); g.add(door);
  const st = cyl(0.14, 0.5, K.white, { seg: 20, edge: false }); st.position.set(-0.45, h + 0.32, -0.45); g.add(st);
  const stc = cyl(0.155, 0.07, accent, { seg: 20, edge: false }); stc.position.set(-0.45, h + 0.6, -0.45); g.add(stc);
  return g;
}

/* ============================================================
 * 通用构件（未注册成 rig）：在 buildRigs() 里装配即可用
 * ============================================================

/* 圆环截面（带孔的圆） */
function annulusShape(Ro, Ri) {
  const s = new THREE.Shape(); s.absarc(0, 0, Ro, 0, Math.PI * 2, false);
  const h = new THREE.Path(); h.absarc(0, 0, Ri, 0, Math.PI * 2, true); s.holes.push(h);
  return s;
}
/* 轴类零件：圆柱沿 X 轴放 */
function cylX(r, h, color, o = {}) {
  const m = cyl(r, h, color, o); m.rotation.z = Math.PI / 2; return m;
}
function cylZ(r, h, color, o = {}) {
  const m = cyl(r, h, color, o); m.rotation.x = Math.PI / 2; return m;
}

/* 剖面发动机：沿气缸中心线切开（前一半拿掉），活塞 / 连杆 / 曲轴保持完整。
 * 缸径 0.52、行程 0.72；setCycle(lt, T) 驱动四冲程，T = 一个冲程的秒数 */
function makeEngineCut() {
  const g = new THREE.Group();
  const yc = 0.75, rc = 0.36, L = 1.25, bore = 0.52, roof = 2.68;
  const cut = (w, h, d, x, y, z, col, o = {}) => {
    const b = box(w, h, d, col, Object.assign({ r: 0.06, b: 0.025 }, o));
    b.position.set(x, y, z); g.add(b); return b;
  };
  const satin = { mat: mSatin(0xfbfcfd) };
  /* 缸体（只留后半；剖切面在 z=0） */
  cut(2.7, 2.6, 0.34, 0, 1.7, -0.75, K.white, satin);
  cut(0.36, 2.6, 0.92, -1.17, 1.7, -0.46, K.white, satin);
  cut(0.36, 2.6, 0.92, 1.17, 1.7, -0.46, K.white, satin);
  cut(2.7, 0.26, 1.2, 0, 0.3, -0.38, K.mgray);
  /* 剖切面：统一涂成中灰，读成「被切开的面」 */
  const sec = (w, h, x, y) => { const p = box(w, h, 0.02, 0xb4c2d0, { r: 0.004, b: 0.004, edge: false }); p.position.set(x, y, 0.012); g.add(p); };
  sec(0.36, 2.6, -1.17, 1.7); sec(0.36, 2.6, 1.17, 1.7); sec(2.7, 0.5, 0, 2.93);
  /* 缸套（半管） */
  const liner = sm(new THREE.CylinderGeometry(bore + 0.02, bore + 0.02, 1.3, 40, 1, true, Math.PI / 2, Math.PI),
    mCol(0xd3dde7, { side: THREE.DoubleSide }));
  liner.position.set(0, 2.03, 0); g.add(liner);
  /* 缸盖（后半）+ 橙色罩盖 */
  cut(2.7, 0.5, 0.92, 0, 2.93, -0.46, K.lgray);
  cut(2.3, 0.1, 0.8, 0, 3.23, -0.5, K.orange, { edge: false });

  /* 进气道：鸭嘴型（外宽内窄、上下宽左右扁），外端略上扬 */
  const inPort = sm(new THREE.CylinderGeometry(0.36, 0.15, 1.5, 28, 1, false), mCol(K.air, { side: THREE.DoubleSide }));
  inPort.rotation.z = Math.PI / 2 - 0.25; inPort.scale.z = 0.55; inPort.position.set(-1.05, 3.02, 0); g.add(inPort);
  const inElbow = sm(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 20), mCol(K.air)); inElbow.position.set(-0.27, 2.83, 0); g.add(inElbow);
  /* 排气道 */
  const exPort = sm(new THREE.CylinderGeometry(0.3, 0.14, 1.5, 28, 1, false), mCol(K.copper, { side: THREE.DoubleSide }));
  exPort.rotation.z = -(Math.PI / 2 - 0.25); exPort.scale.z = 0.55; exPort.position.set(1.05, 3.02, 0); g.add(exPort);
  const exElbow = sm(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 20), mCol(K.copper)); exElbow.position.set(0.27, 2.83, 0); g.add(exElbow);
  /* 气门 */
  const valve = (x, col) => {
    const v = new THREE.Group(); v.position.set(x, 0, 0);
    const stem = sm(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 12), mMetal(K.steel)); stem.position.y = 3.04; v.add(stem);
    const head = sm(new THREE.CylinderGeometry(0.06, 0.17, 0.08, 20), mCol(col)); head.position.y = 2.7; v.add(head);
    const cap = sm(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 14), mCol(K.dgray)); cap.position.y = 3.42; v.add(cap);
    g.add(v); return v;
  };
  const vIn = valve(-0.27, K.air), vEx = valve(0.27, K.copper);
  /* 喷油嘴（500 bar）：斜插进燃烧室 */
  const inj = new THREE.Group(); inj.position.set(-0.72, 2.76, 0.22); inj.rotation.z = 0.877;
  const injBody = cyl(0.065, 0.5, SEM.fuel, { seg: 18, edge: false }); inj.add(injBody);
  const injHead = sm(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14), mCol(K.dgray)); injHead.position.y = 0.26; inj.add(injHead);
  const injTip = sm(new THREE.CylinderGeometry(0.03, 0.05, 0.12, 12), mMetal(K.steel)); injTip.position.y = -0.3; inj.add(injTip);
  g.add(inj);
  const spray = makeFlow([[-0.5, 2.62, 0.22], [-0.2, 2.5, 0.16], [0.12, 2.42, 0.1]], SEM.fuel, { n: 5, size: 0.05, r: 0.012, o: 0.5 });
  g.add(spray);
  /* 火花塞（150 mJ） */
  const plug = cyl(0.07, 0.5, K.white, { seg: 16, edge: false }); plug.position.set(0, 2.98, 0.24); g.add(plug);
  const nut = cyl(0.105, 0.1, K.dgray, { seg: 6, edge: false }); nut.position.set(0, 3.06, 0.24); g.add(nut);
  const tip = sm(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 10), mMetal(K.steel)); tip.position.set(0, 2.68, 0.24); g.add(tip);
  const spark = sm(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3b0, toneMapped: false }));
  spark.position.set(0, 2.61, 0.24); g.add(spark);
  /* 火焰：外焰 + 焰心 */
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const flame = sm(new THREE.SphereGeometry(0.34, 24, 18), flameMat); g.add(flame);
  const core = sm(new THREE.SphereGeometry(0.2, 20, 14), coreMat); g.add(core);
  /* 火龙卷：螺旋流道 */
  const hp = [];
  for (let i = 0; i <= 60; i++) {
    const u = i / 60, a = u * Math.PI * 2 * 2.6, r = lerp(0.34, 0.13, u);
    hp.push([Math.cos(a) * r, -u * 0.5, Math.sin(a) * r]);
  }
  const tornado = makeFlow(hp, SEM.fuel, { n: 7, size: 0.065, r: 0.03, o: 0.85, seg: 140 });
  g.add(tornado);
  /* 活塞（镜面） */
  const piston = new THREE.Group();
  piston.add(mk(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 40), mMetal(0xf4f7fa, { specular: 0xffffff, shininess: 120 })));
  [0.11, 0.07, 0.03].forEach(y => { const r = sm(new THREE.CylinderGeometry(0.512, 0.512, 0.02, 40), mCol(K.dgray)); r.position.y = y; piston.add(r); });
  piston.add(cylZ(0.07, 1.0, K.steel, { seg: 16, edge: false, mat: mMetal(K.steel) }));
  g.add(piston);
  /* 连杆 */
  const rod = new THREE.Group();
  const rodBar = box(0.13, L, 0.09, K.mgray, { r: 0.03, b: 0.01, edge: false }); rod.add(rodBar);
  const big = cylZ(0.18, 0.14, K.mgray, { seg: 24, edge: false }); big.position.y = -L / 2; rod.add(big);
  const small = cylZ(0.11, 0.14, K.mgray, { seg: 20, edge: false }); small.position.y = L / 2; rod.add(small);
  g.add(rod);
  /* 曲轴 */
  const crank = new THREE.Group(); crank.position.set(0, yc, 0);
  const main = cylZ(0.13, 1.0, K.steel, { seg: 20, edge: false, mat: mMetal(K.steel) }); main.position.z = -0.1; crank.add(main);
  [-0.26, 0.14].forEach(z => { const w = cylZ(0.3, 0.07, K.dgray, { seg: 28, edge: false }); w.position.z = z; crank.add(w); });
  const pin = cylZ(0.1, 0.34, K.steel, { seg: 18, edge: false, mat: mMetal(K.steel) }); pin.position.set(0, rc, -0.06); crank.add(pin);
  const cw = box(0.58, 0.34, 0.22, K.dgray, { r: 0.08, b: 0.02, edge: false }); cw.position.set(0, -0.24, -0.06); crank.add(cw);
  const pulley = cylZ(0.27, 0.08, K.dgray, { seg: 28, edge: false }); pulley.position.z = 0.42; crank.add(pulley);
  const mark = box(0.1, 0.2, 0.05, K.mgray, { r: 0.02, b: 0.01, edge: false }); mark.position.set(0, 0.17, 0.47); crank.add(mark);
  const fly = cylZ(0.4, 0.1, K.steel, { seg: 32, edge: true, eo: 0.4, mat: mMetal(0xc9d2db) }); fly.position.z = -0.56; crank.add(fly);
  g.add(crank);
  /* 底脚 */
  [-0.95, 0.95].forEach(x => { const f = box(0.5, 0.16, 1.1, K.mgray, { r: 0.04, b: 0.02, edge: false }); f.position.set(x, 0.08, -0.1); g.add(f); });

  g.userData.setCycle = function (lt, T = 1.5) {
    const ph = lt / T, s = Math.floor(ph) % 4, u = ph - Math.floor(ph);
    const phi = (s + u) * Math.PI * 2;
    crank.rotation.z = -phi;
    const px = rc * Math.sin(phi), py = yc + rc * Math.cos(phi);
    const pinY = py + Math.sqrt(L * L - px * px);
    piston.position.y = pinY;
    rod.position.set(px / 2, (py + pinY) / 2, 0); rod.rotation.z = Math.atan2(px, pinY - py);
    const topY = pinY + 0.17, midY = (topY + roof) / 2;
    vIn.position.y = s === 0 ? -0.14 * Math.sin(Math.PI * u) : 0;
    vEx.position.y = s === 3 ? -0.14 * Math.sin(Math.PI * u) : 0;
    const sparkK = s === 2 ? Math.exp(-u * 16) : (s === 1 && u > 0.9 ? (u - 0.9) / 0.1 : 0);
    spark.visible = sparkK > 0.02; spark.scale.setScalar(0.7 + 2.2 * sparkK);
    const fl = s === 2 ? Math.sin(Math.PI * Math.min(1, u * 1.12)) : 0;
    flame.visible = core.visible = fl > 0.02;
    const hgt = Math.max(0.12, roof - topY);
    flame.position.set(0, midY, 0); flame.scale.set(0.55 + 0.5 * fl, hgt / 0.68 * (0.5 + 0.5 * fl), 0.55 + 0.5 * fl);
    core.position.set(0, midY, 0.06); core.scale.setScalar(0.5 + 0.6 * fl);
    flameMat.opacity = 0.82 * fl; coreMat.opacity = 0.9 * fl;
    tornado.position.set(0, roof - 0.04, 0); tornado.scale.set(1, hgt / 0.5, 1); tornado.rotation.y = lt * 16;
    tornado.userData.update(lt, s === 2 ? 1 : (s === 1 ? 0.4 * u : 0), 1.6);
    spray.userData.update(lt, (s === 1 && u > 0.55) || (s === 2 && u < 0.22) ? 1 : 0, 2.4);
  };
  g.userData.setCycle(0, 1.5);
  return g;
}

/* 60C 液冷电池包：托盘 + 液冷板（蛇形流道）+ 电芯（呼吸发光）+ 汇流排。
 * setLevel(lv, t)：电量 0..1；setLift(k)：电芯层抬起，露出液冷板 */
function makeCellPack() {
  const g = new THREE.Group();
  const cols = 8, rows = 3, cw = 0.4, ch = 0.36, cd = 0.66, gx = 0.05, gz = 0.06;
  const w = cols * (cw + gx) + 0.5, d = rows * (cd + gz) + 0.16;
  const tray = box(w + 0.22, 0.14, d + 0.22, K.white, { r: 0.1, b: 0.03, mat: mSatin(0xfbfcfd) }); tray.position.y = 0.07; g.add(tray);
  const plate = box(w, 0.07, d, 0xd9e8f6, { r: 0.06, b: 0.015, ec: 0x8fb6d6, eo: 0.6 }); plate.position.y = 0.185; g.add(plate);
  /* 蛇形流道 */
  const pts = [], n = 6, z0 = -d / 2 + 0.22, dz = (d - 0.44) / (n - 1), xa = -w / 2 + 0.26, xb = w / 2 - 0.56;
  for (let i = 0; i < n; i++) {
    const z = z0 + i * dz, dir = i % 2 === 0 ? 1 : -1;
    pts.push([dir > 0 ? xa : xb, 0.235, z], [dir > 0 ? xb : xa, 0.235, z]);
  }
  const cool = makeFlow(pts, SEM.cool, { n: 12, size: 0.075, r: 0.045, o: 0.8, seg: 170 });
  g.add(cool);
  /* 电芯层 */
  const top = new THREE.Group(); g.add(top);
  const cells = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const mat = mSatin(K.teal, { emissive: K.teal, emissiveIntensity: 0.3 });
    const c = box(cw, ch, cd, K.teal, { r: 0.035, b: 0.012, edge: false, mat });
    c.position.set(-w / 2 + 0.08 + cw / 2 + i * (cw + gx), 0.29 + ch / 2, -d / 2 + 0.08 + cd / 2 + j * (cd + gz));
    top.add(c); cells.push(c);
    [-1, 1].forEach(sg => {
      const tm = sm(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12), mCol(K.dgray));
      tm.position.set(c.position.x, 0.29 + ch + 0.02, c.position.z + sg * 0.2); top.add(tm);
    });
  }
  /* 汇流排 */
  for (let j = 0; j < rows; j++) {
    const bar = box(w - 0.75, 0.024, 0.06, K.copper, { r: 0.01, b: 0.005, edge: false });
    bar.position.set(-0.12, 0.29 + ch + 0.03, -d / 2 + 0.08 + cd / 2 + j * (cd + gz) + (j % 2 ? 0.2 : -0.2));
    top.add(bar);
  }
  /* BMS + 指示灯 */
  const bms = box(0.26, 0.3, d - 0.3, K.dgray, { r: 0.03, b: 0.012, edge: false }); bms.position.set(w / 2 - 0.2, 0.29 + 0.15, 0); top.add(bms);
  const led = box(0.02, 0.04, d - 0.6, K.teal, { r: 0.005, b: 0.004, edge: false, mat: mGlow(K.teal, 0.8) }); led.position.set(w / 2 - 0.065, 0.29 + 0.22, 0); top.add(led);

  g.userData = {
    cells, top, cool, tray, plate, w, d,
    setLift(k) { top.position.y = 1.05 * k; },
    setLevel(lv, t) {
      cells.forEach((c, i) => {
        const br = 0.74 + 0.26 * Math.sin(t * 5 + (i % cols) * 0.7 + Math.floor(i / cols) * 0.5);
        c.material.color.setHex(K.teal).lerp(_tc.setHex(0xb6c3cf), 1 - lv);
        c.material.emissiveIntensity = 0.45 * lv * br;
      });
    },
  };
  g.userData.setLevel(1, 0);
  return g;
}

/* 11 合 1 混动电驱：11 个模块沿轴向排开，setExplode(k) 做爆炸视图 */
function makeEDrive() {
  const g = new THREE.Group();
  const ay = 1.32;
  const mods = [];
  const mod = (name, obj, a, b) => { obj.position.set(a[0], a[1], a[2]); g.add(obj); mods.push({ name, obj, a, b }); return obj; };
  const X = (x, y = ay, z = 0) => [x, y, z];

  /* 1 壳体 */
  const shell = new THREE.Group();
  const base = box(3.6, 0.42, 2.0, K.white, { r: 0.22, b: 0.05, mat: mSatin(0xfbfcfd) }); base.position.y = 0.21; shell.add(base);
  const lip = box(3.36, 0.1, 1.76, K.lgray, { r: 0.2, b: 0.02, edge: false }); lip.position.y = 0.46; shell.add(lip);
  mod('壳体', shell, [0, 0, 0], [0, 0, 0]);
  /* 2 左端盖 */
  mod('左端盖', cylX(0.68, 0.14, K.lgray, { seg: 48, edge: true, eo: 0.4 }), X(-1.54), X(-4.75));
  /* 3 定子：青绿环 + 铜绕组 */
  const stator = new THREE.Group();
  const ringS = mk(extrude(annulusShape(0.64, 0.45), 0.74, 0.02), mSatin(K.teal)); ringS.rotation.y = Math.PI / 2; stator.add(ringS);
  edges(ringS, 0x00776c, 0.45);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const cu = sm(new THREE.BoxGeometry(0.82, 0.09, 0.1), mCol(K.copper));
    cu.position.set(0, Math.cos(a) * 0.43, Math.sin(a) * 0.43); cu.rotation.x = a; stator.add(cu);
  }
  mod('电机定子', stator, X(-0.95), X(-3.55));
  /* 4 转子：深灰 + 磁钢条 + 轴 */
  const rotor = new THREE.Group();
  const rc = cylX(0.36, 0.7, K.dgray, { seg: 36, edge: false }); rotor.add(rc);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const mg = sm(new THREE.BoxGeometry(0.66, 0.04, 0.09), mCol(K.mgray));
    mg.position.set(0, Math.cos(a) * 0.36, Math.sin(a) * 0.36); mg.rotation.x = a; rotor.add(mg);
  }
  const shaft = cylX(0.09, 2.7, K.steel, { seg: 18, edge: false, mat: mMetal(K.steel) }); shaft.position.x = 0.55; rotor.add(shaft);
  mod('电机转子', rotor, X(-0.95), X(-2.15));
  /* 5 输入齿轮 */
  const g1 = mk(extrude(gearShape(12, 0.035, 0.09), 0.16, 0.006), mCol(SEM.mech)); g1.rotation.y = Math.PI / 2; edges(g1, 0xb98200, 0.5);
  mod('输入齿轮', g1, X(0.0), X(-0.75));
  /* 6 中间齿轮 */
  const g2g = new THREE.Group();
  const g2 = mk(extrude(gearShape(20, 0.035, 0.08), 0.16, 0.006), mCol(K.white)); g2.rotation.y = Math.PI / 2; edges(g2, 0x9fb0c0, 0.6); g2g.add(g2);
  const s2 = cylX(0.07, 0.5, K.steel, { seg: 16, edge: false, mat: mMetal(K.steel) }); g2g.add(s2);
  mod('中间齿轮', g2g, X(0.0, ay, 0.56), X(0.55, ay, 0.56));
  /* 7 差速器 */
  const dg = new THREE.Group();
  const d1 = mk(extrude(gearShape(28, 0.035, 0.14), 0.16, 0.006), mCol(SEM.fuel)); d1.rotation.y = Math.PI / 2; edges(d1, 0xc4601f, 0.5); dg.add(d1);
  const d2 = cylX(0.2, 0.34, K.lgray, { seg: 24, edge: true, eo: 0.4 }); dg.add(d2);
  mod('差速器', dg, X(0.0, ay, -0.28), X(1.9, ay, -0.28));
  /* 8 逆变器 */
  const inv = new THREE.Group();
  const invB = box(0.95, 0.26, 1.2, K.dgray, { r: 0.05, b: 0.02, edge: false }); inv.add(invB);
  for (let i = 0; i < 6; i++) { const f = sm(new THREE.BoxGeometry(0.05, 0.05, 1.0), mCol(K.mgray)); f.position.set(-0.36 + i * 0.14, 0.15, 0); inv.add(f); }
  const invLed = box(0.7, 0.03, 0.03, K.teal, { r: 0.01, b: 0.004, edge: false, mat: mGlow(K.teal, 0.8) }); invLed.position.set(0, 0.02, 0.61); inv.add(invLed);
  mod('逆变器', inv, X(-0.78, 2.12), X(-3.1, 2.95));
  /* 9 电机控制器 */
  const mcu = new THREE.Group();
  const mcuB = box(0.85, 0.24, 1.1, K.white, { r: 0.05, b: 0.02, mat: mSatin(0xfbfcfd) }); mcu.add(mcuB);
  const mcuA = box(0.5, 0.03, 0.7, SEM.ai, { r: 0.02, b: 0.005, edge: false, mat: mGlow(SEM.ai, 0.35) }); mcuA.position.y = 0.13; mcu.add(mcuA);
  mod('电机控制器', mcu, X(0.2, 2.12), X(-1.0, 2.95));
  /* 10 BMS */
  const bms = new THREE.Group();
  const bmsB = box(0.5, 0.22, 0.95, K.lgray, { r: 0.05, b: 0.02 }); bms.add(bmsB);
  const bmsL = box(0.3, 0.03, 0.03, K.teal, { r: 0.01, b: 0.004, edge: false, mat: mGlow(K.teal, 0.8) }); bmsL.position.set(0, 0.02, 0.485); bms.add(bmsL);
  mod('BMS', bms, X(0.98, 2.1), X(1.1, 2.95));
  /* 11 DC/DC */
  const dcdc = new THREE.Group();
  const dcB = box(0.5, 0.22, 0.95, K.lgray, { r: 0.05, b: 0.02 }); dcdc.add(dcB);
  const coil = cyl(0.09, 0.2, K.copper, { seg: 18, edge: false }); coil.position.set(0.08, 0.16, 0.2); dcdc.add(coil);
  const coil2 = coil.clone(); coil2.position.z = -0.2; dcdc.add(coil2);
  mod('DC/DC', dcdc, X(1.52, 2.1), X(2.75, 2.95));
  /* 右端盖（不计入 11） */
  mod('右端盖', cylX(0.68, 0.14, K.lgray, { seg: 48, edge: true, eo: 0.4 }), X(1.54), X(3.5));

  g.userData = {
    mods, shell,
    setExplode(k) { mods.forEach(m => { m.obj.position.set(lerp(m.a[0], m.b[0], k), lerp(m.a[1], m.b[1], k), lerp(m.a[2], m.b[2], k)); }); },
    spin(ang) {
      rotor.rotation.x = ang; g1.rotation.x = ang;
      g2g.rotation.x = -ang * 12 / 20; dg.rotation.x = ang * 12 / 28;
    },
  };
  g.userData.setExplode(0);
  return g;
}

/* 精细驱动电机：定子叠片 + 18 槽扁铜线绕组 + 槽绝缘纸 + 转子磁钢 + 半壳（环向筋 / 端盖螺栓圈 / 接线盒橙色高压接插件 / 油冷进出口，可拆到左边）+ 油冷喷淋 */
function makeMotorDetail() {
  const g = new THREE.Group();
  const AX = 1.6, R_OUT = 1.12, R_IN = 0.84, LEN = 1.66, RW = 0.745, R_COV = 1.27, L_COV = 2.18;

  /* 底板和四个侧座都已取消（v3.2）：电机整体悬浮在地面上方（壳体最低点约 y = 0.33），
   * 落地感靠 settleOnFloor() 按壳体占地生成的淡接触阴影。
   * base 保留成空组，旧镜头里对 userData.base 的缩放 / 显隐不会报错。 */
  const base = new THREE.Group(); g.add(base);

  const core = new THREE.Group(); core.position.set(0, AX, 0); g.add(core);

  /* 定子：硅钢叠片铁芯 */
  const stator = new THREE.Group(); core.add(stator);
  const lam = mk(extrude(annulusShape(R_OUT, R_IN), LEN, 0.02), mSatin(0xdfe6ee));
  lam.rotation.y = Math.PI / 2; edges(lam, 0x8a9bab, 0.55); stator.add(lam);
  [-0.56, -0.19, 0.19, 0.56].forEach(x => {
    const ring = sm(new THREE.TorusGeometry(R_OUT + 0.01, 0.014, 6, 52), mCol(0x9fb0c0));
    ring.rotation.y = Math.PI / 2; ring.position.x = x; stator.add(ring);
  });
  /* 扁铜线绕组 + 发卡端头 + 端部铜环 + 槽绝缘纸 */
  const windings = new THREE.Group(); stator.add(windings);
  const NS = 18;
  for (let i = 0; i < NS; i++) {
    const a = i * Math.PI * 2 / NS;
    const bar = mk(new THREE.BoxGeometry(LEN - 0.02, 0.12, 0.17), mCol(K.copper));
    bar.position.set(0, Math.cos(a) * RW, Math.sin(a) * RW); bar.rotation.x = a; windings.add(bar);
    [-1, 1].forEach(sg => {
      const tip = sm(new THREE.BoxGeometry(0.22, 0.055, 0.11), mCol(0xc97a3d));
      tip.position.set(sg * (LEN / 2 + 0.13), Math.cos(a) * RW, Math.sin(a) * RW); tip.rotation.x = a; windings.add(tip);
    });
    const a2 = a + Math.PI / NS;
    const liner = sm(new THREE.BoxGeometry(LEN - 0.08, 0.085, 0.05), mCol(0xf0e9da));
    liner.position.set(0, Math.cos(a2) * RW, Math.sin(a2) * RW); liner.rotation.x = a2; windings.add(liner);
  }
  [-1, 1].forEach(sg => {
    const tor = mk(new THREE.TorusGeometry(RW, 0.085, 12, 48), mCol(K.copper));
    tor.rotation.y = Math.PI / 2; tor.position.x = sg * (LEN / 2 + 0.04); windings.add(tor);
  });

  /* 转子：轴（中心孔 + 轴肩环）+ 铁芯 + 8 条磁钢 + 端板螺栓（可旋转） */
  const rotor = new THREE.Group(); core.add(rotor);
  const shaft = mk(new THREE.CylinderGeometry(0.155, 0.155, 3.9, 24), mMetal(K.steel));
  shaft.rotation.z = Math.PI / 2; rotor.add(shaft);
  const rcore = mk(new THREE.CylinderGeometry(0.56, 0.56, LEN - 0.1, 40), mSatin(0x4d5966));
  rcore.rotation.z = Math.PI / 2; rotor.add(rcore);
  const magnets = new THREE.Group(); rotor.add(magnets);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const mg = mk(new THREE.BoxGeometry(LEN - 0.22, 0.075, 0.25), mCol(K.teal));
    mg.position.set(0, Math.cos(a) * 0.565, Math.sin(a) * 0.565); mg.rotation.x = a; magnets.add(mg);
  }
  [-1, 1].forEach(sg => {
    const ep = sm(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 32), mCol(K.mgray));
    ep.rotation.z = Math.PI / 2; ep.position.x = sg * (LEN / 2 - 0.02); rotor.add(ep);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + 0.3;
      const rb = sm(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 8), mCol(K.dgray));
      rb.rotation.z = Math.PI / 2; rb.position.set(sg * (LEN / 2 + 0.018), Math.cos(a) * 0.34, Math.sin(a) * 0.34); rotor.add(rb);
    }
    const sbore = sm(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), mCol(K.dgray));
    sbore.rotation.z = Math.PI / 2; sbore.position.set(sg * 1.955, 0, 0); rotor.add(sbore);
    const collar = sm(new THREE.TorusGeometry(0.155, 0.017, 6, 24), mMetal(0x9aa8b6));
    collar.rotation.y = Math.PI / 2; collar.position.set(sg * 1.82, 0, 0); rotor.add(collar);
  });
  [-1, 1].forEach(sg => {
    const race = mk(new THREE.TorusGeometry(0.305, 0.036, 8, 30), mMetal(0xb9c6d2));
    race.rotation.y = Math.PI / 2; race.position.set(sg * 1.5, 0, 0); core.add(race);
    const br = mk(new THREE.TorusGeometry(0.24, 0.075, 10, 28), mCol(K.dgray));
    br.rotation.y = Math.PI / 2; br.position.set(sg * 1.52, 0, 0); core.add(br);
  });

  /* 上半壳体：半圆筒 + 环向加强筋 + 纵向散热筋 + 端盖法兰(螺栓圈 / 密封垫 / 轴承座) + 接线盒(橙色高压接插件) + 油冷进出口 */
  const cover = new THREE.Group();
  const half = mk(new THREE.CylinderGeometry(R_COV, R_COV, L_COV, 44, 1, true, 0, Math.PI), mSatin(0xfbfcfd, { side: THREE.DoubleSide }));
  half.rotation.z = Math.PI / 2; edges(half, 0x8a9bab, 0.55); cover.add(half);
  /* 环向加强筋（与纵向筋交叉成铸造壳体网格） */
  [-0.95, 0.1, 0.62].forEach(x => {
    const rib = mk(new THREE.TorusGeometry(R_COV + 0.025, 0.05, 8, 40, Math.PI), mCol(0xd6dee7));
    rib.rotation.y = Math.PI / 2; rib.position.x = x; cover.add(rib);
  });
  for (let k = -3; k <= 3; k++) {
    const t = k * Math.PI / 8;
    const fin = box(L_COV - 0.3, 0.1, 0.13, K.lgray, { r: 0.03, b: 0.015, edge: false });
    fin.position.set(0, Math.cos(t) * (R_COV + 0.045), Math.sin(t) * (R_COV + 0.045));
    fin.rotation.x = t; cover.add(fin);
  }
  /* 端盖法兰：半环端板 + 密封垫圈 + 5 颗六角螺栓 + 轴伸端轴承座 */
  const halfRingShape = (Ro, Ri) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, Ro, 0, Math.PI, false);
    s.lineTo(-Ri, 0);
    s.absarc(0, 0, Ri, Math.PI, 0, true);
    s.closePath();
    return s;
  };
  const gasketMat = mCol(0x5a6673), boltMat = mMetal(0x71808f), plateMat = mMetal(0xdde5ee), bossMat = mSatin(0xdce4ec, { side: THREE.DoubleSide });
  [-1, 1].forEach(sg => {
    const x0 = sg * L_COV / 2;
    const gk = mk(new THREE.TorusGeometry(R_COV + 0.012, 0.034, 8, 40, Math.PI), gasketMat);
    gk.rotation.y = Math.PI / 2; gk.position.x = x0 - sg * 0.03; cover.add(gk);
    const ep = mk(extrude(halfRingShape(1.37, 0.95), 0.1, 0.025), plateMat);
    ep.rotation.y = Math.PI / 2; ep.position.x = x0 + sg * 0.055;
    edges(ep, 0x8a9bab, 0.5); cover.add(ep);
    [26, 58, 90, 122, 154].forEach(deg => {
      const a = deg * Math.PI / 180;
      const bl = sm(new THREE.CylinderGeometry(0.056, 0.056, 0.07, 6), boltMat);
      bl.rotation.z = Math.PI / 2;
      bl.position.set(x0 + sg * 0.12, Math.sin(a) * 1.17, -Math.cos(a) * 1.17);
      cover.add(bl);
    });
    const boss = mk(new THREE.CylinderGeometry(0.4, 0.4, 0.36, 28, 1, true, 0, Math.PI), bossMat);
    boss.rotation.z = Math.PI / 2; boss.position.x = x0 + sg * 0.24; edges(boss, 0x8a9bab, 0.4); cover.add(boss);
    const seal = mk(new THREE.TorusGeometry(0.4, 0.032, 8, 28, Math.PI), mCol(0x6a7785));
    seal.rotation.y = Math.PI / 2; seal.position.x = x0 + sg * 0.42; cover.add(seal);
  });
  /* 接线盒：深灰盒体 + 盒盖 + 橙色三相高压接插件 + 低压信号插头 */
  const tbox = box(0.72, 0.24, 0.58, K.dgray, { r: 0.06, b: 0.02, edge: false });
  tbox.position.set(-0.42, R_COV - 0.02, 0); cover.add(tbox);
  const tLid = box(0.76, 0.03, 0.62, 0x4a5562, { r: 0.04, b: 0.01, edge: false });
  tLid.position.set(-0.42, R_COV + 0.115, 0); cover.add(tLid);
  const hvBase = box(0.54, 0.06, 0.3, K.orange, { r: 0.025, b: 0.012, edge: false });
  hvBase.position.set(-0.42, R_COV + 0.16, 0); cover.add(hvBase);
  [-0.6, -0.42, -0.24].forEach(x => {
    const plug = mk(new THREE.CylinderGeometry(0.062, 0.062, 0.09, 18), mCol(K.orange));
    plug.position.set(x, R_COV + 0.235, 0); cover.add(plug);
    const tip = sm(new THREE.CylinderGeometry(0.038, 0.038, 0.024, 12), mCol(0x3a4550));
    tip.position.set(x, R_COV + 0.29, 0); cover.add(tip);
  });
  const lv = box(0.16, 0.08, 0.07, 0x222a33, { r: 0.02, b: 0.008, edge: false });
  lv.position.set(-0.68, R_COV - 0.02, 0.315); cover.add(lv);
  /* 油冷进出口（朝向镜头一侧）：六角接头 + 金属颈 + 浅蓝油环 + 管口 */
  const oilPort = (x, deg) => {
    const pg = new THREE.Group(); pg.position.set(x, 0, 0); pg.rotation.x = deg * Math.PI / 180;
    const nut = sm(new THREE.CylinderGeometry(0.092, 0.092, 0.07, 6), mMetal(0x6f7c8a)); nut.position.y = R_COV + 0.02; pg.add(nut);
    const neck = mk(new THREE.CylinderGeometry(0.062, 0.072, 0.16, 16), mMetal(0xbcc8d4)); neck.position.y = R_COV + 0.125; pg.add(neck);
    const collar = mk(new THREE.TorusGeometry(0.066, 0.028, 8, 20), mCol(SEM.cool)); collar.rotation.x = Math.PI / 2; collar.position.y = R_COV + 0.205; pg.add(collar);
    const bore = sm(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 12), mCol(0x3a4550)); bore.position.y = R_COV + 0.21; pg.add(bore);
    cover.add(pg);
  };
  oilPort(0.36, 57); oilPort(-0.36, 79);
  g.add(cover);

  /* 油冷喷淋管路（core 坐标）：从上方绕到右端绕组，再喷下 */
  const oilPts = (sz) => [
    [-1.52, 1.6, sz * 0.7], [-0.95, 1.36, sz * 0.5], [-0.2, 1.28, sz * 0.22], [0.5, 1.3, sz * 0.05],
    [0.92, 1.06, -sz * 0.3], [0.92, 0.52, -sz * 0.6], [0.86, -0.05, -sz * 0.72],
  ];
  const oilA = makeFlow(oilPts(1), SEM.cool, { n: 9, size: 0.085, r: 0.048, o: 0.85, seg: 110 });
  const oilB = makeFlow(oilPts(-1), SEM.cool, { n: 9, size: 0.085, r: 0.048, o: 0.85, seg: 110 });
  core.add(oilA, oilB);
  oilA.userData.update(0, 0, 0.7, 0); oilB.userData.update(0, 0, 0.7, 0);

  const A = V3(0, AX, 0), M = V3(-2.75, AX + 1.5, 0), B = V3(-4.4, 0.02, 0.05);
  cover.position.copy(A);
  /* 拆下来的半壳自带一块落地影，跟着它走；装壳时淡出，避免和整机阴影叠两层。
   * 尺寸按半壳实际包围盒算（端盖法兰比 R_COV 大一圈，按名义尺寸会被壳体整个盖住看不见） */
  g.updateMatrixWorld(true);
  const cb = castBox(cover);
  const cw = cb ? cb.max.x - cb.min.x : L_COV + 0.3, cd = cb ? cb.max.z - cb.min.z : R_COV * 2 + 0.1;
  const csx = cb ? (cb.max.x + cb.min.x) / 2 - A.x : 0, csz = cb ? (cb.max.z + cb.min.z) / 2 - A.z : 0;
  const coverShadow = contactShadow(cw, cd, { y: 0.02, op: 0.34, grow: 0.95 });
  coverShadow.visible = false; g.add(coverShadow);
  function setExplode(k) {
    k = clamp(k);
    if (k < 0.45) cover.position.lerpVectors(A, M, E.io(k / 0.45));
    else cover.position.lerpVectors(M, B, E.io((k - 0.45) / 0.55));
    coverShadow.position.x = cover.position.x + csx;
    coverShadow.position.z = cover.position.z + csz;
    coverShadow.material.opacity = clamp((k - 0.45) / 0.3);
    coverShadow.visible = k > 0.45;
  }
  g.userData = {
    core, stator, windings, rotor, magnets, cover, base, oilA, oilB, AX,
    spin(ang) { rotor.rotation.x = ang; },
    setExplode,
    setHeat(k) { tint(windings, K.orange, k); },
    setOil(a, t, rev) { oilA.userData.update(t, a, 0.7, rev === undefined ? a : rev); oilB.userData.update(t, a, 0.7, rev === undefined ? a : rev); },
  };
  return g;
}

/* ============================================================
 * 注册全部 rig
 * ============================================================ */
function buildRigs() {
  const reg = (name, grp) => {
    if (!SHOW_PLATFORM) settleOnFloor(grp);        // 去掉台子：内容落地 + 贴地接触阴影
    RIGS[name] = grp; scene.add(grp); grp.visible = false; return grp;
  };

  /* --- 整车外观（直接落地，无台子） --- */
  const car = new THREE.Group();
  const carPlat = platform(7.2, 4.4); car.add(carPlat);
  const carBody = makeCarBody(); carBody.position.y = 0.3; car.add(carBody);
  car.userData = { spin: carBody.userData.spin, body: carBody, plat: carPlat };
  reg('car', car);

  /* --- 丰田：行星齿轮（平放） --- */
  const gear = new THREE.Group();
  const plat = platform(11.5, 7.2); plat.position.y = 0; gear.add(plat);
  const pl = buildPlanetary(); pl.position.set(-0.6, 0.95, 0); gear.add(pl);
  const eng = makeEngine(K.orange); eng.position.set(-4.2, 0.75, 0); eng.scale.setScalar(0.95); gear.add(eng);
  const mg1 = makeMotor(K.teal, 0.38); mg1.position.set(-0.6, 0.95, -2.6); gear.add(mg1);
  const mg2 = makeMotor(K.teal, 0.46); mg2.position.set(2.9, 0.95, 0); gear.add(mg2);
  const whl = makeWheel(0.75, 0.36); whl.position.set(4.6, 0.95, 0); gear.add(whl);
  const f1 = makeFlow([[-3.6, 0.8, 0], [-2.6, 0.85, 0.4], [-1.6, 0.9, 0.4]], K.orange, { n: 5, size: 0.11, r: 0.07 });
  const f2 = makeFlow([[-0.6, 0.9, -2.1], [-0.6, 0.95, -0.9]], K.teal, { n: 4, size: 0.1, r: 0.06 });
  const f3 = makeFlow([[1.2, 0.9, 0], [2.3, 0.95, 0]], K.yellow, { n: 4, size: 0.1, r: 0.06 });
  const f4 = makeFlow([[3.5, 0.95, 0], [4.2, 0.95, 0]], K.yellow, { n: 3, size: 0.1, r: 0.06 });
  gear.add(f1, f2, f3, f4);
  gear.userData = { pl, eng, mg1, mg2, whl, f1, f2, f3, f4, plat };
  reg('gear', gear);

  /* --- 通用动力总成底盘（本田 / 吉利 / 奇瑞 复用） --- */
  const pt = new THREE.Group();
  const ch = makeChassis({ len: 6.4, wid: 2.3 }); pt.add(ch);
  const pEng = makeEngine(K.orange); pEng.position.set(2.1, 0.9, 0); pEng.scale.setScalar(0.85); pt.add(pEng);
  const pP1 = makeMotor(K.teal, 0.3); pP1.position.set(1.0, 0.85, -0.55); pt.add(pP1);
  const pP3 = makeMotor(K.teal, 0.42); pP3.position.set(0.35, 0.95, 0.45); pt.add(pP3);
  const pBat = makeBattery({ cols: 7, rows: 2, cellH: 0.14 }); pBat.position.set(-1.5, 0.42, 0); pt.add(pBat);
  const pBatBig = makeBattery({ cols: 10, rows: 4, cellH: 0.2 }); pBatBig.position.set(-1.5, 0.42, 0); pt.add(pBatBig);
  const clutch = box(0.5, 0.3, 0.3, K.yellow, { r: 0.08 }); clutch.position.set(1.45, 0.8, 0.45); pt.add(clutch);
  const fEng = makeFlow([[2.1, 0.95, 0.5], [1.45, 0.85, 0.5], [0.9, 0.9, 0.5]], K.orange, { n: 5, size: 0.1, r: 0.06 });
  const fBat = makeFlow([[-0.8, 0.6, 0.2], [-0.2, 0.7, 0.45], [0.3, 0.9, 0.45]], K.teal, { n: 5, size: 0.1, r: 0.06 });
  const fWhl = makeFlow([[0.8, 0.95, 0.45], [1.8, 0.9, 0.9], [2.5, 0.6, 1.0]], K.yellow, { n: 5, size: 0.1, r: 0.06 });
  const fGen = makeFlow([[1.0, 0.85, -0.3], [0.2, 0.7, -0.4], [-0.9, 0.6, -0.2]], K.teal, { n: 5, size: 0.09, r: 0.05 });
  const fEngP1 = makeFlow([[2.1, 0.95, -0.2], [1.6, 0.9, -0.5], [1.0, 0.85, -0.55]], K.orange, { n: 4, size: 0.09, r: 0.05 });
  const fDirect = makeFlow([[2.1, 0.95, 0.5], [1.45, 0.85, 0.5], [1.9, 0.85, 0.9], [2.5, 0.6, 1.0]], K.orange, { n: 5, size: 0.1, r: 0.06 });
  const fRegen = makeFlow([[2.5, 0.6, 1.0], [1.6, 0.7, 0.9], [0.4, 0.75, 0.6], [-0.8, 0.6, 0.2]], K.teal, { n: 5, size: 0.09, r: 0.05 });
  pt.add(fEng, fBat, fWhl, fGen, fEngP1, fDirect, fRegen);
  pt.userData = { ch, pEng, pP1, pP3, pBat, pBatBig, clutch, fEng, fBat, fWhl, fGen, fEngP1, fDirect, fRegen };
  reg('pt', pt);

  /* --- 电池对比 --- */
  const bat = new THREE.Group();
  const bp = platform(15.5, 6.6); bat.add(bp);
  const b1 = makeBattery({ cols: 4, rows: 2, cellH: 0.12 }); b1.position.set(-5.4, 0.3, 0); b1.scale.setScalar(1.5); bat.add(b1);
  const b2 = makeBattery({ cols: 7, rows: 3, cellH: 0.14 }); b2.position.set(-1.7, 0.3, 0); b2.scale.setScalar(1.5); bat.add(b2);
  const b3 = makeBattery({ cols: 12, rows: 4, cellH: 0.22 }); b3.position.set(3.6, 0.3, 0); b3.scale.setScalar(1.5); bat.add(b3);
  bat.userData = { b1, b2, b3, plat: bp };
  reg('bat', bat);

  /* --- 车牌对比 --- */
  const plate = new THREE.Group();
  const pp = platform(8.5, 4.4); plate.add(pp);
  const pl1 = makePlate(K.green, 2.0, 0.84, '沪AD·12345'); pl1.position.set(-2.3, 1.3, 0); pl1.rotation.x = -0.25; plate.add(pl1);
  const pl2 = makePlate(K.blue, 2.0, 0.84, '沪A·12345'); pl2.position.set(2.3, 1.3, 0); pl2.rotation.x = -0.25; plate.add(pl2);
  plate.userData = { pl1, pl2, plat: pp };
  reg('plate', plate);

  /* --- 充电 / 加油 --- */
  const chg = new THREE.Group();
  const cp = platform(9, 5); chg.add(cp);
  const charger = makeCharger({ bare: true }); charger.position.set(-2.2, 0.3, 0); chg.add(charger);
  const ccar = makeCarBody(); ccar.position.set(1.5, 0.3, 0); ccar.scale.setScalar(0.8); chg.add(ccar);
  /* 枪线：桩侧枪座 → 垂地 → 沿车身 +z 侧地面 → 接入前翼子板充电口
   * 车体局部充电口盖 (0.94, 0.915, 0.878) × 0.8 + (1.5, 0.3, 0) = (2.252, 1.032, 0.702) */
  const PORT = [2.252, 1.032, 0.702];
  const cable = makeFlow([
    [-1.82, 1.14, 0.05], [-1.79, 0.80, 0.32], [-1.56, 0.46, 0.74],
    [-0.95, 0.40, 1.04], [0.2, 0.40, 1.13], [1.35, 0.40, 1.14],
    [2.0, 0.46, 1.12], [2.32, 0.60, 1.07], [2.252, 0.72, 1.01],
  ], K.teal, { n: 9, size: 0.072, r: 0.055, o: 0.8 });
  chg.add(cable); charger.userData.cable = cable;
  /* 充电枪：深色枪口贴在盖板上，青绿发光缝，枪头插进充电口，握把斜向外下方 */
  const socket = box(0.22, 0.17, 0.05, 0x46515d, { r: 0.04, b: 0.012, edge: false });
  socket.position.set(PORT[0], PORT[1], PORT[2] + 0.02); chg.add(socket);
  const seam = box(0.2, 0.165, 0.03, K.teal, { r: 0.045, b: 0.01, edge: false, mat: mGlow(K.teal, 0.85) });
  seam.position.set(PORT[0], PORT[1], PORT[2] + 0.055); chg.add(seam);
  const head = box(0.17, 0.14, 0.13, K.dgray, { r: 0.04, b: 0.025, edge: false });
  head.position.set(PORT[0], PORT[1], PORT[2] + 0.115); chg.add(head);
  const cap = box(0.175, 0.06, 0.135, K.white, { r: 0.03, b: 0.018, edge: false });
  cap.position.set(PORT[0], PORT[1] + 0.05, PORT[2] + 0.13); chg.add(cap);
  const grip = box(0.11, 0.3, 0.1, K.dgray, { r: 0.035, b: 0.02, edge: false });
  grip.position.set(PORT[0], PORT[1] - 0.173, PORT[2] + 0.216); grip.rotation.x = -0.55; chg.add(grip);
  const boot = cyl(0.05, 0.09, K.dgray, { r2: 0.06, seg: 20 });
  boot.position.set(PORT[0], PORT[1] - 0.309, PORT[2] + 0.300); boot.rotation.x = -0.55; chg.add(boot);
  chg.userData = { charger, ccar, plat: cp, cable };
  reg('chg', chg);

  const gas = new THREE.Group();
  const gp = platform(9, 5); gas.add(gp);
  const pump = makePump(); pump.position.set(-2.4, 0.3, 0); gas.add(pump);
  const gcar = makeCarBody(); gcar.position.set(1.5, 0.3, 0); gcar.scale.setScalar(0.8); gas.add(gcar);
  gas.userData = { pump, gcar, plat: gp };
  reg('gas', gas);

  /* --- 柱状图（开篇 / 政策 / 数据） --- */
  const chart = new THREE.Group();
  const chp = platform(11, 5.4); chart.add(chp);
  const bars = [];
  const defs = [[-3.4, K.red], [-1.1, K.orange], [1.2, K.teal], [3.5, K.teal]];
  defs.forEach(([x, col]) => { const b = makeBar(1, col, 1.0); b.position.set(x, 0.3, 0); chart.add(b); bars.push(b); });
  chart.userData = { bars, plat: chp };
  reg('chart', chart);

  /* --- 四路线并排 --- */
  const four = new THREE.Group();
  const fp = platform(13.4, 5.2); four.add(fp);
  const items = [];
  const fdefs = [[-4.5, K.orange], [-1.5, K.teal], [1.5, K.teal], [4.5, K.yellow]];
  fdefs.forEach(([x, col], i) => {
    /* 台子已取消：每套总成直接落地（userData.ground 让 settleOnFloor 把最低点压到地面） */
    const g = new THREE.Group(); g.position.set(x, 0.3, 0); g.userData.ground = true;
    if (i === 0) { const p = buildPlanetary({ m: 0.032 }); p.position.y = 0.5; p.scale.setScalar(1.15); g.add(p); g.userData.kind = 'gear'; }
    else {
      const e = makeEngine(K.orange); e.position.set(-0.7, 0.55, 0.2); e.scale.setScalar(0.72); g.add(e);
      const m = makeMotor(K.teal, 0.3); m.position.set(0.6, 0.5, 0.35); m.scale.setScalar(0.95); g.add(m);
      const b = makeBattery({ cols: i === 3 ? 6 : 4, rows: i === 3 ? 3 : 2, cellH: i === 3 ? 0.2 : 0.12 }); b.position.set(0.1, 0.16, -0.7); b.scale.setScalar(0.95); g.add(b);
    }
    four.add(g); items.push(g);
  });
  four.userData = { items, plat: fp };
  reg('four', four);

  /* --- 产业链（根源） --- */
  const chain = new THREE.Group();
  const cpl = platform(14, 6.5); chain.add(cpl);
  const nodes = [];
  for (let i = 0; i < 6; i++) {
    const h = 0.6 + (i % 3) * 0.3;
    const g = makeNode(i, i < 3 ? K.orange : K.teal, h);
    g.position.set(-5.5 + i * 2.2, 0.3, (i % 2 === 0 ? -1.0 : 1.0));
    chain.add(g); nodes.push(g);
  }
  const links = [];
  for (let i = 0; i < 5; i++) {
    const a = nodes[i].position, b = nodes[i + 1].position;
    const f = makeFlow([[a.x + 0.9, 1.0, a.z], [b.x - 0.9, 1.0, b.z]], i < 2 ? K.orange : K.teal, { n: 4, size: 0.1, r: 0.055 });
    chain.add(f); links.push(f);
  }
  chain.userData = { nodes, links, plat: cpl };
  reg('chain', chain);

  /* --- 精细驱动电机：可拆半壳 / 绕组可热 / 油冷可喷（端盖螺栓圈 + 橙色高压接插件 + 油冷进出口） --- */
  const motorRig = new THREE.Group();
  const mrPlat = platform(12.6, 5.7); motorRig.add(mrPlat);
  const md = makeMotorDetail(); md.position.set(0.35, 0.3, 0); motorRig.add(md);
  motorRig.userData = { md, plat: mrPlat };
  reg('motor', motorRig);
}
