#!/usr/bin/env node
/**
 * 气泵干净化补丁（幂等）：去掉落地底板/托板/安装架，气泵紧挨空气弹簧本体、带自带橡胶支脚悬空。
 * 用法：node "<skill>/scripts/patch_pump_clean.js" <工程目录或 rigs.js 路径>
 * 用户红线（2026-12-26《什么是空悬？》连续三次纠正）：
 *   1) 气泵不能放在地上（真实车气泵挂在底盘/车身侧，且本模型示意中不允许踩地底板）；
 *   2) 气泵底下不能有任何板子（禁 pBase 大地板 / pTray 托板 / pumpPlate / skid 托盘）；
 *   3) 不能在空气悬架周围打安装架子/门架（禁立柱+顶梁框架）；
 *   4) 气泵不能摆在车轮旁边（(-1.55, *, 1.35) 与车轮 x=-1.55 对齐会像挂在轮胎旁），
 *      必须紧挨空气弹簧本体侧下方：position (1.35, 1.12, 1.05)，短气管直连气囊下活塞。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const PUMP_BLOCK = `  /* pump_clean_v2 供气装置：气泵本体 + 自带 4 个橡胶减振支脚（无任何托板/底板/支架/架子），
     紧挨空气弹簧本体右前侧（泵底与气囊下座同高 y=1.12，远离车轮），经短气管连到气囊下活塞；showPump 默认 false，硬切两侧一致 */
  const PUMP_Y = 1.12;
  const pump = new THREE.Group(); pump.position.set(1.35, PUMP_Y, 1.05); g.add(pump);
  const pMotor = cyl(0.23, 0.54, K.dgray, { mat: mMetal(0x556270) }); pMotor.rotation.z = Math.PI / 2; pMotor.position.set(-0.24, 0.28, -0.12); pump.add(pMotor);
  const pHead = box(0.26, 0.4, 0.32, K.steel, { r: 0.05 }); pHead.position.set(0.14, 0.29, -0.12); pump.add(pHead);
  const dryer = cyl(0.14, 0.52, K.white, { mat: mSatin(0xf4f7fa), edge: true }); dryer.position.set(0.32, 0.34, 0.24); pump.add(dryer);
  const dryerCap = sm(new THREE.SphereGeometry(0.14, 20, 12), mSatin(0xf4f7fa)); dryerCap.position.set(0.32, 0.6, 0.24); pump.add(dryerCap);
  const pumpLed = box(0.12, 0.06, 0.06, K.teal, { r: 0.02, mat: mGlow(K.teal, 0.9), edge: false }); pumpLed.position.set(0.14, 0.52, -0.06); pump.add(pumpLed);
  /* 泵体自带的 4 个橡胶减振脚垫（紧贴电机/泵头/干燥罐底部，不是板子） */
  [[-0.36, -0.12, 0.06], [-0.12, -0.12, 0.06], [0.14, -0.12, 0.09], [0.32, 0.24, 0.08]].forEach(([fx, fz, fh]) => {
    const foot = cyl(0.052, fh, K.dgray, { seg: 16, mat: mSatin(0x2d3742, { shininess: 18 }) });
    foot.position.set(fx, fh / 2, fz); pump.add(foot);
    const stud = cyl(0.018, 0.03, K.steel, { seg: 10, mat: mMetal(0xc3ceda) }); stud.position.set(fx, -0.012, fz); pump.add(stud);
  });
  const hosePts = [[1.42, 1.58, 0.9], [1.12, 1.62, 0.72], [0.75, 1.52, 0.5], [0.42, 1.34, 0.3]];
  const hose = makeFlow(hosePts, S_AIR, { n: 8, size: 0.055, r: 0.022, o: 0.5 });
  g.add(hose);
  /* 常显半透明蓝气管体 TubeGeometry + 两端金属卡箍接头 */
  const hoseCurve = hose.userData.curve;
  const hoseBody = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 64, 0.044, 14, false),
    new THREE.MeshPhongMaterial({ color: 0x5fb4ff, specular: 0xbfe2ff, shininess: 55, transparent: true, opacity: 0.46, depthWrite: false }));
  hoseBody.castShadow = false; g.add(hoseBody);
  const upY = V3(0, 1, 0);
  const fitA = cyl(0.068, 0.11, K.steel, { mat: mMetal(0xaab6c3) }); fitA.position.copy(hoseCurve.getPoint(0)); fitA.quaternion.setFromUnitVectors(upY, hoseCurve.getTangent(0).normalize()); g.add(fitA);
  const fitB = cyl(0.068, 0.11, K.steel, { mat: mMetal(0xaab6c3) }); fitB.position.copy(hoseCurve.getPoint(1)); fitB.quaternion.setFromUnitVectors(upY, hoseCurve.getTangent(1).normalize()); g.add(fitB);
  const hoseFittings = [fitA, fitB];
  pump.visible = false; hose.visible = false; hoseBody.visible = false; fitA.visible = false; fitB.visible = false;
`;

const SUPPLY_SET = `  function supplySet(side) {
    const sg = new THREE.Group();
    /* 气囊本体 + 下活塞座（纯零件示意，不打架子、不配托板） */
    const bag = sBellowsShell(mSatin(0x33404d).clone(), 1.0, 0.66, 0.62, 0.46, 2);
    bag.scale.set(1, 1.5, 1); bag.position.set(0.85, 1.05, -0.2); sg.add(bag);
    const base = cyl(0.56, 0.1, K.white, { mat: mMetal(0xcbd5e0) }); base.position.set(0.85, 1.05, -0.2); sg.add(base);
    const piston = cyl(0.4, 0.16, K.dgray, { mat: mMetal(0x9aa7b5) }); piston.position.set(0.85, 0.94, -0.2); sg.add(piston);
    const cap = cyl(0.56, 0.1, K.white, { mat: mMetal(0xcbd5e0) }); cap.position.set(0.85, 2.55, -0.2); sg.add(cap);
    /* 气泵 + 干燥罐（气泵自带橡胶减振支脚，悬在零件图示高度，无托板无架子） */
    const motor = cyl(0.3, 0.75, K.dgray, { mat: mMetal(0x556270) }); motor.rotation.z = Math.PI / 2; motor.position.set(-0.85, 0.78, 0.25); sg.add(motor);
    const head = box(0.34, 0.5, 0.42, K.steel, { r: 0.05 }); head.position.set(-0.35, 0.78, 0.25); sg.add(head);
    const dryer = cyl(0.2, 0.78, K.white, { mat: mSatin(0xf4f7fa), edge: true }); dryer.position.set(0.0, 0.8, 0.35); sg.add(dryer);
    [[-1.05, 0.25], [-0.65, 0.25]].forEach(([px, pz]) => {
      const foot = cyl(0.065, 0.09, K.dgray, { seg: 16, mat: mSatin(0x2d3742, { shininess: 18 }) }); foot.position.set(px, 0.435, pz); sg.add(foot);
    });
    const dryerFoot = cyl(0.08, 0.06, K.dgray, { seg: 16, mat: mSatin(0x2d3742, { shininess: 18 }) }); dryerFoot.position.set(0.0, 0.38, 0.35); sg.add(dryerFoot);
    const pipeMat = mMetal(0xbcc8d4);
    /* 气泵到气囊管路（从泵头后上方绕行避开干燥罐） */
    sPipe(sg, [-0.18, 0.92, 0.08], [0.24, 1.06, 0.0], 0.055, pipeMat);
    sPipe(sg, [0.24, 1.06, 0.0], [0.6, 1.18, -0.1], 0.055, pipeMat);
    const pumpFlow = makeFlow([[-1.1, 0.78, 0.25], [-0.18, 0.92, 0.08], [0.24, 1.06, 0.0], [0.85, 1.28, -0.12]], S_AIR, { n: 8, size: 0.07, r: 0.04, o: 0.3 });
    sg.add(pumpFlow);
    let tank = null, loopFlow = null, ventFlow = null, intakeFlow = null, ventPipe = null;
    if (side === 'open') {
      intakeFlow = makeFlow([[-2.3, 1.38, 0.4], [-1.75, 0.98, 0.32], [-1.23, 0.78, 0.25]], S_AIR, { n: 7, size: 0.075, r: 0.04, o: 0.3 });
      ventPipe = cyl(0.09, 0.9, K.steel, { mat: mMetal(0x9aa7b5) }); ventPipe.position.set(0.55, 1.65, 0.45); sg.add(ventPipe);
      ventFlow = makeFlow([[0.55, 2.05, 0.45], [0.65, 2.7, 0.65], [0.95, 3.3, 0.9]], S_AIR, { n: 9, size: 0.085, r: 0.05, o: 0.32 });
      sg.add(intakeFlow, ventFlow);
    } else {
      /* 闭式：独立储气罐（悬空纯零件，无支脚板无梁） + 内循环回路 */
      tank = new THREE.Group(); tank.position.set(-0.95, 0.42, -0.85); sg.add(tank);
      const tb = cyl(0.36, 1.65, K.white, { mat: mSatin(0xf4f7fa), edge: true }); tb.rotation.z = Math.PI / 2; tb.position.set(0, 0.52, 0); tank.add(tb);
      [-0.62, 0.62].forEach(x => { const capT = sm(new THREE.SphereGeometry(0.36, 20, 14), mSatin(0xf4f7fa)); capT.position.set(x, 0.52, 0); tank.add(capT); });
      sPipe(sg, [-0.42, 0.88, -0.68], [-0.6, 0.78, -0.02], 0.05, pipeMat);
      loopFlow = makeFlow([[-0.95, 1.25, -0.5], [-0.45, 1.18, 0.05], [-0.02, 1.25, 0.02], [0.85, 1.32, -0.1], [0.55, 0.95, -0.85], [-0.95, 1.25, -0.5]], S_AIR, { n: 14, size: 0.075, r: 0.045, o: 0.32 });
      sg.add(loopFlow);
    }
    return { sg, bag, pumpFlow, tank, loopFlow, ventFlow, intakeFlow };
  }
`;

function cutBlock(src, startMarks, endMark, repl, label) {
  let i = -1;
  for (const m of startMarks) {
    const k = src.indexOf(m);
    if (k >= 0 && (i < 0 || k < i)) i = k;
  }
  if (i < 0) throw new Error('找不到气泵代码块起点（' + label + '）');
  const j = src.indexOf(endMark, i);
  if (j < 0 || j <= i) throw new Error('找不到气泵代码块终点（' + label + '）');
  return src.slice(0, i) + repl + src.slice(j);
}

function patchPumpClean(src) {
  if (!src.includes('function makeAirStrutUnit()')) return { src, changed: false };
  let s = src;
  // 1. makeAirStrutUnit 气泵块整体替换为干净版
  s = cutBlock(s, [
    '  /* 落地气泵（底座贴 y=0） */',
    '  /* 供气装置（默认隐藏 showPump:false',
    '  /* pump_mount_v1 供气装置',
    '  /* pump_clean_v1 供气装置',
    '  /* pump_clean_v2 供气装置',
  ], '  const vent = makeFlow(', PUMP_BLOCK, 'airStrut pump');

  // 2. set() 内 showPump 与位置行规范化（清理 pumpMount 引用，统一固定底盘高度）
  if (!s.includes('const bare = !!o.bare, showPump = !bare && !!o.showPump;')) {
    // 兼容未跑过 patch_air_unit 的旧 rigs.js：先补 showPump 开关行
    s = s.replace('      wheel.visible = !bare; suspGroup.visible = !bare; bodySlab.visible = !bare; vent.visible = !bare;',
      '      wheel.visible = !bare; suspGroup.visible = !bare; bodySlab.visible = !bare; vent.visible = !bare;\n      pump.visible = showPump; hose.visible = showPump; hoseBody.visible = showPump;\n      hoseFittings.forEach(f => { f.visible = showPump; });');
  }
  s = s.replace(/      pumpMount\.visible = showPump; pumpMount\.position\.copy\(bodySlab\.position\);\n/g, '');
  s = s.replace(/      pump\.position\.y = PUMP_LY[^\n]*\n      syncHose\([^\n]*\n/g, '');
  s = s.replace('      pump.visible = showPump;', '      pump.visible = showPump;');
  // 替换气泵振动行（多种历史写法统一）
  s = s.replace(/      pump\.position\.y = [^\n]*Math\.sin\(t \* 38\)[^\n]*\n/g,
    '      pump.position.y = PUMP_Y + ((showPump && o.pumpOn) ? Math.sin(t * 38) * 0.006 : 0);\n');
  if (!s.includes('pump, pumpLed, hose, hoseBody, hoseFittings')) {
    s = s.replace('pump, pumpLed, hose, vent,', 'pump, pumpLed, hose, hoseBody, hoseFittings, vent,');
  }
  // 确保 leakCut 默认显示气泵（历史版本已有则跳过）
  if (s.includes('function makeLeakCutRig()') && s.includes('u.userData.set(o);')) {
    s = s.replace('      u.userData.set(o);\n      const t = o.t || 0, age =', '      u.userData.set(Object.assign({ showPump: true }, o));\n      const t = o.t || 0, age =');
  }
  // 过热红环跟随新泵位（静态位置，可见性随 pump.visible）
  if (s.includes('function makeLeakCutRig()')) {
    s = s.replace(/r\.rotation\.x = Math\.PI \/ 2; r\.position\.set\(-1\.55, [^\n]*\);/g, 'r.rotation.x = Math.PI / 2; r.position.set(1.38, 1.4 + k * 0.1, 1.08);');
    s = s.replace(/      heatRings\.forEach\(\(r, k\) => \{[^\n]*\n/g,
      '      heatRings.forEach((r, k) => { const sc = 1 + 0.18 * Math.sin(t * 9 + k * 1.7); r.scale.set(sc, sc, 1); r.visible = heat > 0.02 && u.userData.pump.visible; });\n');
  }
  // airPair 孤儿影隐藏字段兼容（若 airPair 带 shLW 依赖 partGroup 则由原逻辑处理）
  // 3. airSupply 去掉地板托盘/安装架，改纯零件组合
  if (s.includes('function makeAirSupplyRig()')) {
    const a0 = s.indexOf('function makeAirSupplyRig()');
    const a1 = s.indexOf('/* ---------- 5.', a0);
    if (a0 >= 0 && a1 > a0) {
      let sub = s.slice(a0, a1);
      if (sub.includes('  function supplySet(side) {')) {
        sub = cutBlock(sub, ['  function supplySet(side) {'], "  const openS = supplySet('open');", SUPPLY_SET, 'airSupply supplySet');
        sub = sub.replace(/      openS\.bag\.position\.y = [0-9.]+;/g, '      openS.bag.position.y = 1.05;');
        s = s.slice(0, a0) + sub + s.slice(a1);
      }
    }
  }
  new Function(s); // 语法预检
  return { src: s, changed: s !== src };
}

function run(targetArg) {
  const arg = targetArg || '.';
  let file = path.resolve(arg);
  if (fs.statSync(file).isDirectory()) file = path.join(file, 'rigs.js');
  const orig = fs.readFileSync(file, 'utf8');
  const { src, changed } = patchPumpClean(orig);
  if (!changed) { console.log('patch_pump_clean 无需修改（已是干净气泵）：' + file); return false; }
  const bak = file + '.bak_before_pump_clean';
  if (!fs.existsSync(bak)) fs.writeFileSync(bak, orig);
  fs.writeFileSync(file, src);
  console.log('patch_pump_clean 已写入：' + file);
  return true;
}

if (require.main === module) run(process.argv[2]);
module.exports = { patchPumpClean };
