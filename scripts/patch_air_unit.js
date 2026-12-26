#!/usr/bin/env node
/**
 * 空气悬架模型补丁（幂等）：把继承自旧工程 rigs.js 的「落地孤立气泵 / 八边形旧轮胎 / 假零件对比」一次性修好。
 * 用法：node "<skill>/scripts/patch_air_unit.js" <工程目录或 rigs.js 路径>
 * 内容：
 *  1. 轮胎升级：圆润 Catmull-Rom 闭合样条胎体 + 柔光橡胶 mRubber + 金属轮唇螺母（如未升级）。
 *  2. 落地气泵默认隐藏：makeAirStrutUnit.set 新增 showPump（默认 false）——只在明确讲打气的镜头显式传 showPump:true；
 *     showPump 为本镜常量、不随 pumpOn 0/1 跳变而闪隐闪显；硬切同框两侧保持同样 showPump。
 *  3. 气泵外观升级：电机+泵头+白色干燥罐底座，配「常显半透明蓝气管体 TubeGeometry + 金属卡箍接头 + 气流粒子」，pumpOn=0 时管子也看得清。
 *  4. bare 纯零件模式：makeAirStrutUnit.set({ bare:true }) 只留气囊本体+上下座（partGroup 下沉 1.01m 精确落地 y=0），
 *     隐藏车轮/叉臂/车身承载板/气泵；airPair 左传 { bare:true } 时同步隐藏左轮接触阴影（无孤儿影）。
 *  5. leakCut 强制 showPump:true（气泵过热剧情本就要泵），无需改 shots.js。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const TIRE_BLOCK = "/* 车轮：圆润闭合样条胎体（r 精确外径、w 精确胎宽）+ 柔光橡胶材质 + 精车金属轮唇 + 五辐轮毂/螺母 + 制动盘 + 卡钳（禁浮在胎外的假细环） */\nfunction mRubber(o = {}) { return new THREE.MeshPhongMaterial(Object.assign({ color: 0x242a32, specular: 0x414c59, shininess: 16 }, o)); }\nfunction tireGeo(r, w) {\n  const ri = r * 0.62, hw = w / 2, d = r - ri;\n  const ctrl = [\n    [ri, -hw * 0.78],\n    [ri + d * 0.14, -hw * 0.97],\n    [ri + d * 0.42, -hw * 1.02],\n    [r - d * 0.30, -hw * 0.97],\n    [r - d * 0.09, -hw * 0.84],\n    [r, -hw * 0.56],\n    [r, -hw * 0.24],\n    [r, 0],\n    [r, hw * 0.24],\n    [r, hw * 0.56],\n    [r - d * 0.09, hw * 0.84],\n    [r - d * 0.30, hw * 0.97],\n    [ri + d * 0.42, hw * 1.02],\n    [ri + d * 0.14, hw * 0.97],\n    [ri, hw * 0.78],\n  ];\n  const curve = new THREE.CatmullRomCurve3(ctrl.map(p => new THREE.Vector3(p[0], p[1], 0)), true, 'centripetal');\n  const N = 88;\n  const pts = [];\n  let maxX = 0, maxY = 0;\n  for (let i = 0; i < N; i++) {\n    const p = curve.getPoint(i / N);\n    pts.push(new THREE.Vector2(p.x, p.y));\n    if (p.x > maxX) maxX = p.x;\n    if (Math.abs(p.y) > maxY) maxY = Math.abs(p.y);\n  }\n  for (const p of pts) {\n    p.x *= r / maxX;\n    p.y *= (w / 2) / maxY;\n    if (p.x > r * 0.994) {\n      const g1 = Math.exp(-Math.pow((p.y - hw * 0.30) / (w * 0.022), 2));\n      const g2 = Math.exp(-Math.pow((p.y + hw * 0.30) / (w * 0.022), 2));\n      p.x -= r * 0.011 * Math.max(g1, g2);\n    }\n  }\n  const geo = new THREE.LatheGeometry(pts, 80);\n  geo.computeVertexNormals();\n  return geo;\n}\nfunction makeWheel(r = 0.42, w = 0.28, capColor = K.teal) {\n  const g = new THREE.Group();\n  const rot = new THREE.Group(); rot.rotation.x = Math.PI / 2; g.add(rot);\n  rot.add(mk(tireGeo(r, w), mRubber()));\n  const lip = mk(extrude(annulusShape(r * 0.665, r * 0.52), w * 0.76, 0.024), mMetal(0xdce5ef, { specular: 0xffffff, shininess: 75 }));\n  lip.rotation.x = Math.PI / 2; rot.add(lip);\n  const trim = sm(new THREE.TorusGeometry(r * 0.635, r * 0.018, 14, 80), mMetal(0xf2f6fa, { specular: 0xffffff, shininess: 85 }));\n  trim.rotation.x = Math.PI / 2; trim.position.y = w * 0.36; rot.add(trim);\n  const trimB = trim.clone(); trimB.position.y = -w * 0.36; rot.add(trimB);\n  const disc = sm(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 0.1, 40), mMetal(0x94a2b2));\n  disc.position.y = -w * 0.1; rot.add(disc);\n  const back = sm(new THREE.CylinderGeometry(r * 0.53, r * 0.53, w * 0.06, 36), mCol(0x3d4855));\n  back.position.y = -w * 0.24; rot.add(back);\n  for (let i = 0; i < 5; i++) {\n    const a = i * Math.PI * 2 / 5;\n    const sp = sm(new THREE.BoxGeometry(r * 0.52, w * 0.86, r * 0.14), mMetal(0xf3f7fb, { specular: 0xffffff, shininess: 60 }));\n    sp.position.set(Math.cos(a) * r * 0.32, 0, Math.sin(a) * r * 0.32);\n    sp.rotation.y = -a; rot.add(sp);\n  }\n  rot.add(sm(new THREE.CylinderGeometry(r * 0.19, r * 0.19, w * 0.94, 28), mCol(capColor)));\n  rot.add(sm(new THREE.CylinderGeometry(r * 0.085, r * 0.085, w * 1.0, 20), mCol(K.dgray)));\n  for (let i = 0; i < 5; i++) {\n    const a = i * Math.PI * 2 / 5 + 0.3;\n    const nut = sm(new THREE.CylinderGeometry(r * 0.026, r * 0.026, w * 0.08, 10), mMetal(0xc3ceda));\n    nut.position.set(Math.cos(a) * r * 0.13, w * 0.48, Math.sin(a) * r * 0.13);\n    rot.add(nut);\n  }\n  const cal = sm(new THREE.BoxGeometry(r * 0.24, r * 0.36, w * 0.24), mCol(capColor));\n  cal.position.set(-r * 0.28, r * 0.06, 0); g.add(cal);\n  g.userData.spin = function (t) { rot.rotation.y = -t; };\n  return g;\n}";

function patchTire(src) {
  if (src.includes('function mRubber(')) return { src, changed: false };
  const i1 = src.indexOf('function tireGeo(r, w) {');
  const i2 = src.indexOf('/* 轮廓挤出（居中于 z） */');
  if (i1 < 0 || i2 < 0 || i2 <= i1) throw new Error('找不到 tireGeo 替换边界');
  return { src: src.slice(0, i1) + TIRE_BLOCK + '\n' + src.slice(i2), changed: true };
}

function patchAirUnit(src) {
  if (src.includes('hoseBody') && src.includes('partGroup')) return { src, changed: false };
  const start = src.indexOf('function makeAirStrutUnit() {');
  const end = src.indexOf('/* ---------- 2. 半剖减振器', start);
  if (start < 0 || end < 0) throw new Error('找不到 makeAirStrutUnit，本脚本仅用于含该模型的悬架工程 rigs.js');
  let s = src.slice(start, end);
  const rep = (oldStr, newStr, label) => {
    if (!s.includes(oldStr)) throw new Error('锚点未命中（makeAirStrutUnit）：' + label);
    s = s.split(oldStr).join(newStr);
  };

  rep(`  const knuckle = box(0.22, 0.58, 0.26, K.steel, { r: 0.05, mat: mMetal(0xaab6c3) });
  knuckle.position.set(-1.2, 0.72, -0.25); g.add(knuckle);
  sPipe(g, [-1.2, 0.66, -0.25], [-0.32, 1.02, -0.36], 0.065, mMetal(0xb8c3cf));
  sPipe(g, [-1.2, 0.66, -0.25], [-0.32, 1.02, 0.36], 0.065, mMetal(0xb8c3cf));
  sPipe(g, [-1.5, 0.66, -0.25], [0.55, 0.98, -0.32], 0.05, mMetal(0xb8c3cf));`,
`  const suspGroup = new THREE.Group(); g.add(suspGroup);
  const knuckle = box(0.22, 0.58, 0.26, K.steel, { r: 0.05, mat: mMetal(0xaab6c3) });
  knuckle.position.set(-1.2, 0.72, -0.25); suspGroup.add(knuckle);
  sPipe(suspGroup, [-1.2, 0.66, -0.25], [-0.32, 1.02, -0.36], 0.065, mMetal(0xb8c3cf));
  sPipe(suspGroup, [-1.2, 0.66, -0.25], [-0.32, 1.02, 0.36], 0.065, mMetal(0xb8c3cf));
  sPipe(suspGroup, [-1.5, 0.66, -0.25], [0.55, 0.98, -0.32], 0.05, mMetal(0xb8c3cf));`, 'suspGroup');

  s = s.replace('  /* 下托盘（气囊底座圆盘） */', '  /* 下托盘（气囊底座圆盘）：气囊本体统一挂 partGroup，bare 纯零件模式整体下沉贴地 */\n  const partGroup = new THREE.Group(); g.add(partGroup);');
  rep('g.add(baseDisc);', 'partGroup.add(baseDisc);', 'baseDisc');
  rep('g.add(basePiston);', 'partGroup.add(basePiston);', 'basePiston');
  rep('g.add(bellowsPivot);', 'partGroup.add(bellowsPivot);', 'bellowsPivot');
  rep('g.add(topSeat);', 'partGroup.add(topSeat);', 'topSeat');
  rep('  const sub1 = makeSub(1); sub1.sg.position.set(1.65, 1.18, -0.15); g.add(sub1.sg);\n  const sub2 = makeSub(2); sub2.sg.position.set(0.45, 1.18, -1.72); g.add(sub2.sg);',
      '  const sub1 = makeSub(1); sub1.sg.position.set(1.65, 1.18, -0.15); partGroup.add(sub1.sg);\n  const sub2 = makeSub(2); sub2.sg.position.set(0.45, 1.18, -1.72); partGroup.add(sub2.sg);', 'subs');
  rep('    g.add(grp);\n    return { grp, body, coil, spool, spoolBaseY: spool.position.y, flow };',
      '    partGroup.add(grp);\n    return { grp, body, coil, spool, spoolBaseY: spool.position.y, flow };', 'valveGrp');

  const p0 = s.indexOf('  /* 落地气泵（底座贴 y=0） */');
  const p1 = s.indexOf('  const vent = makeFlow(', p0);
  if (p0 < 0 || p1 < 0) throw new Error('找不到气泵代码块');
  s = s.slice(0, p0) + `  /* 供气装置（默认隐藏 showPump:false，只在明确讲打气的镜头开启；showPump 为本镜常量不随 lt 变） */
  const pump = new THREE.Group(); pump.position.set(-1.55, 0, 1.35); g.add(pump);
  const pBase = box(1.14, 0.08, 0.86, K.mgray, { r: 0.04 }); pBase.position.y = 0.04; pump.add(pBase);
  const pMotor = cyl(0.23, 0.54, K.dgray, { mat: mMetal(0x556270) }); pMotor.rotation.z = Math.PI / 2; pMotor.position.set(-0.24, 0.28, -0.12); pump.add(pMotor);
  const pHead = box(0.26, 0.4, 0.32, K.steel, { r: 0.05 }); pHead.position.set(0.14, 0.29, -0.12); pump.add(pHead);
  const dryer = cyl(0.14, 0.52, K.white, { mat: mSatin(0xf4f7fa), edge: true }); dryer.position.set(0.32, 0.34, 0.24); pump.add(dryer);
  const dryerCap = sm(new THREE.SphereGeometry(0.14, 20, 12), mSatin(0xf4f7fa)); dryerCap.position.set(0.32, 0.6, 0.24); pump.add(dryerCap);
  const pumpLed = box(0.12, 0.06, 0.06, K.teal, { r: 0.02, mat: mGlow(K.teal, 0.9), edge: false }); pumpLed.position.set(0.14, 0.52, -0.06); pump.add(pumpLed);
  const hosePts = [[-1.18, 0.42, 1.22], [-0.88, 0.72, 1.12], [-0.52, 1.08, 0.85], [-0.24, 1.32, 0.42]];
  const hose = makeFlow(hosePts, S_AIR, { n: 8, size: 0.055, r: 0.022, o: 0.5 });
  g.add(hose);
  /* 常显气管体 TubeGeometry（不随 pumpOn 消失）+ 两端金属卡箍接头：pumpOn=0 时也看得见管子连着哪 */
  const hoseCurve = new THREE.CatmullRomCurve3(hosePts.map(p => V3(p[0], p[1], p[2])), false, 'catmullrom', 0.12);
  const hoseBody = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 64, 0.044, 14, false),
    new THREE.MeshPhongMaterial({ color: 0x5fb4ff, specular: 0xbfe2ff, shininess: 55, transparent: true, opacity: 0.46, depthWrite: false }));
  hoseBody.castShadow = false; g.add(hoseBody);
  const fitA = cyl(0.068, 0.11, K.steel, { mat: mMetal(0xaab6c3) }); fitA.position.copy(hoseCurve.getPoint(0)); fitA.rotation.z = 0.9; g.add(fitA);
  const fitB = cyl(0.068, 0.11, K.steel, { mat: mMetal(0xaab6c3) }); fitB.position.copy(hoseCurve.getPoint(1)); fitB.rotation.z = -0.7; g.add(fitB);
  const hoseFittings = [fitA, fitB];
  pump.visible = false; hose.visible = false; hoseBody.visible = false; fitA.visible = false; fitB.visible = false;
` + s.slice(p1);

  rep('    wheel, shell, gas1, bellowsPivot, clampTop, bodySlab, topSeat, cargo, sub1, sub2, v1, v2, pump, pumpLed, hose, vent, moteMeshes, gasMat,',
      '    wheel, suspGroup, partGroup, shell, gas1, bellowsPivot, clampTop, bodySlab, topSeat, cargo, sub1, sub2, v1, v2, pump, pumpLed, hose, hoseBody, hoseFittings, vent, moteMeshes, gasMat,', 'userData keys');
  rep('      bodySlab.position.set(o.slabX === undefined ? 0.12 : o.slabX, topY + 0.14 + (o.bodyExtraY || 0), 0);',
      `      bodySlab.position.set(o.slabX === undefined ? 0.12 : o.slabX, topY + 0.14 + (o.bodyExtraY || 0), 0);
      /* bare=纯空气弹簧零件模式：去车轮/叉臂/车身板/气泵，气囊组件整体下沉 1.01m 使底座精确落地 y=0 */
      const bare = !!o.bare, showPump = !bare && !!o.showPump;
      partGroup.position.y = bare ? -1.01 : 0;
      wheel.visible = !bare; suspGroup.visible = !bare; bodySlab.visible = !bare; vent.visible = !bare;
      pump.visible = showPump; hose.visible = showPump; hoseBody.visible = showPump;
      hoseFittings.forEach(f => { f.visible = showPump; });`, 'bodySlab pos');
  rep('      hose.userData.update(t, o.pumpOn || 0, 1.1, 1);', '      hose.userData.update(t, showPump ? (o.pumpOn || 0) : 0, 1.1, 1);', 'hose update');
  rep('      pump.position.y = o.pumpOn ? Math.sin(t * 38) * 0.008 : 0;', '      pump.position.y = (showPump && o.pumpOn) ? Math.sin(t * 38) * 0.008 : 0;', 'pump bob');
  src = src.slice(0, start) + s + src.slice(end);

  const oldLk = '      u.userData.set(o);\n      const t = o.t || 0, age =';
  if (!src.includes(oldLk)) throw new Error('锚点未命中（leakCut set）');
  src = src.replace(oldLk, '      u.userData.set(Object.assign({ showPump: true }, o));\n      const t = o.t || 0, age =');

  const oldAp = `  reg('airPair', (() => {
    const g = new THREE.Group(); const a = makeAirStrutUnit(), b = makeAirStrutUnit();
    a.position.set(-2.55, 0, 0); b.position.set(2.55, 0, 0); g.add(a, b);
    g.userData = { a, b, set(o = {}) { a.userData.set(Object.assign({ t: o.t || 0 }, o.left || {})); b.userData.set(Object.assign({ t: o.t || 0 }, o.right || {})); } };
    addLocalShadow(g, -4.1, -0.25, 0.5, 1.2, 0.26); addLocalShadow(g, 1.0, -0.25, 0.5, 1.2, 0.26); addLocalShadow(g, -2.55, 0, 1.2, 1.2, 0.12); addLocalShadow(g, 2.55, 0, 1.2, 1.2, 0.12); return g;
  })());`;
  const newAp = `  reg('airPair', (() => {
    const g = new THREE.Group(); const a = makeAirStrutUnit(), b = makeAirStrutUnit();
    a.position.set(-2.55, 0, 0); b.position.set(2.55, 0, 0); g.add(a, b);
    const shLW = addLocalShadow(g, -4.1, -0.25, 0.5, 1.2, 0.26);
    addLocalShadow(g, 1.0, -0.25, 0.5, 1.2, 0.26); addLocalShadow(g, -2.55, 0, 1.2, 1.2, 0.12); addLocalShadow(g, 2.55, 0, 1.2, 1.2, 0.12);
    g.userData = { a, b, shLW, set(o = {}) {
      a.userData.set(Object.assign({ t: o.t || 0 }, o.left || {}));
      b.userData.set(Object.assign({ t: o.t || 0 }, o.right || {}));
      shLW.visible = !(o.left && o.left.bare);
    } };
    return g;
  })());`;
  if (!src.includes(oldAp)) throw new Error('锚点未命中（airPair）');
  src = src.replace(oldAp, newAp);
  return { src, changed: true };
}

function main() {
  const arg = process.argv[2] || '.';
  let file = path.resolve(arg);
  if (fs.statSync(file).isDirectory()) file = path.join(file, 'rigs.js');
  const orig = fs.readFileSync(file, 'utf8');
  const bak = file + '.bak_before_air_patch';
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, orig);
  const t1 = patchTire(orig);
  const t2 = patchAirUnit(t1.src);
  const t3 = require('./patch_pump_clean').patchPumpClean(t2.src); // 覆盖旧落地底板气泵为气囊旁橡胶脚干净版
  if (!t1.changed && !t2.changed && !t3.changed) {
    console.log('已是新版（轮胎+干净气泵补丁均已存在），跳过：' + file);
    return;
  }
  new Function(t3.src); // 语法预检，不执行
  fs.writeFileSync(file, t3.src);
  console.log(`补丁已写入 ${file}（轮胎升级=${t1.changed}，气泵/纯零件升级=${t2.changed}；原文件备份于 ${path.basename(bak)}）`);
}

module.exports = { patchTire, patchAirUnit };
if (require.main === module) main();
