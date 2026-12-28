#!/usr/bin/env node
// 【已废弃归档 · 严禁用于新项目】2026-12-28 硬规则 33 已废止本脚本注入的单截面放样贴片车壳。
// 本文件仅作历史代码留档于 legacy/，禁止在新工程中执行。
/**
 * 悬架与车型模型 v2 补丁（幂等）：
 *  1. 车型车模升级（通用模板 rigs.js 与悬架工程 rigs.js 都生效）：
 *     carType='l9'（理想 L7/L8/L9 大六座 SUV：3 块侧窗、长平顶、行李架、星环灯、封闭前脸、绿牌）
 *     carType='pana'（帕拉梅拉：连续快背溜背、四点式 LED 大灯、细贯穿尾灯、四出排气、蓝牌）
 *     carType='suv'（通用现代 SUV），车轮横向内收齐平轮眉不外凸。
 *     悬架工程 carsRow 支持逐车传 carType（内部 bodies 映射动态切换）。
 *  2. 去掉车轮下黄色垫块 bump（bumpShow 不再显示任何垫板）；轮下加支臂归组 suspGroup。
 *  3. 去掉 makeAirStrutUnit / makeDamperUnit 顶部的 2.9×1.85 / 2.35×1.75 白色大平板（切菜板），
 *     改为紧凑金属塔顶加强板 + 横梁段 + 周圈螺栓；cargo 负重块仍保留在板上。
 *  4. 去掉 comboUnit 横跨气囊与减振器的 4.5m 白色连板 topBridge，两件各自带塔顶座独立并排摆放。
 *
 * 用法：node patch_susp_v2.js <工程目录或 rigs.js 路径>   （可直接传模板 rigs.js，非悬架部分自动跳过）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SKILL_DIR = path.resolve(__dirname, '..');
const PATCH_DIR = path.join(SKILL_DIR, 'legacy', 'patches');
const CAR_BODY = fs.readFileSync(path.join(PATCH_DIR, 'car_body_block.js'), 'utf8').trim();
const CARS_ROW = fs.readFileSync(path.join(PATCH_DIR, 'cars_row_block.js'), 'utf8').trim();

function cutBetween(s, startMarker, endMarker, replacement, label, fromIdx = 0) {
  const i1 = s.indexOf(startMarker, fromIdx);
  if (i1 < 0) throw new Error('找不到起点（' + label + '）：' + startMarker.slice(0, 50));
  const i2 = s.indexOf(endMarker, i1);
  if (i2 < 0 || i2 <= i1) throw new Error('找不到终点（' + label + '）：' + endMarker.slice(0, 50));
  return s.slice(0, i1) + replacement + s.slice(i2);
}

function patchCarBody(src) {
  const starts = ['/* 整车轮廓', '/* v2_car_models', 'function carBodyShape(', 'function makeCarBody(']
    .map(m => src.indexOf(m)).filter(i => i >= 0);
  if (!starts.length) throw new Error('找不到 carBody 起点');
  const i1 = Math.min.apply(null, starts);
  const ends = ['/* 底盘 + 四轮', '/* 车牌（带文字贴图）', 'function makePlate(', 'function makeChassis(']
    .map(m => src.indexOf(m, i1 + 10)).filter(i => i > i1);
  if (!ends.length) throw new Error('找不到 carBody 终点');
  const i2 = Math.min.apply(null, ends);
  // 若区间内包含多个标记函数（如 makeCarBody 在 carBodyShape 之后），确保一次切干净到终点
  return { src: src.slice(0, i1) + CAR_BODY + '\n' + src.slice(i2), changed: true };
}

function patchSuspSpecific(target, src) {
  if (!src.includes('function makeAirStrutUnit()')) return { src, changed: false };
  if (src.includes('patch_susp_v2 applied')) return { src, changed: false };

  // 2) makeAirStrutUnit 顶部白大板 → 紧凑金属塔顶座
  const airStart = src.indexOf('function makeAirStrutUnit() {');
  const airPlateOld = `  /* 车身高度承载板（由气囊托住，不落地）+ 塔顶弹簧上座 */
  const topSeat = cyl(0.74, 0.08, K.white, { mat: mMetal(0xcbd5e0), edge: true });
  partGroup.add(topSeat);
  const bodySlab = new THREE.Group(); g.add(bodySlab);
  const slab = box(2.9, 0.16, 1.85, K.white, { r: 0.08, mat: mSatin(0xfbfcfd) }); bodySlab.add(slab);
  const topMountRub = cyl(0.46, 0.1, K.dgray, { seg: 28 }); topMountRub.position.y = -0.11; bodySlab.add(topMountRub);
  sBoltRing(bodySlab, 0.32, -0.13, 3, 0.032);
  const chassisRail = box(2.5, 0.1, 0.16, K.mgray, { edge: false }); chassisRail.position.set(0, -0.12, 0.65); bodySlab.add(chassisRail);
  /* 行李负重块（满载演示时显示） */
  const cargo = new THREE.Group(); bodySlab.add(cargo);
  [[-0.65, 0.24, -0.3, K.mgray], [0.25, 0.28, -0.28, K.yellow], [-0.2, 0.2, 0.38, K.steel]].forEach(([x, h, z, col]) => {
    const b = box(0.72, h + 0.16, 0.56, col, { r: 0.05, mat: mSatin(col) });
    b.position.set(x, h / 2 + 0.08, z); cargo.add(b);
  });
  cargo.visible = false;`;
  const airPlateNew = `  /* 塔顶金属横梁座 v2_noboard：去掉 2.9×1.85 白色大平板，改紧凑金属塔顶加强板 + 横梁段 + 周圈螺栓 */
  const topSeat = cyl(0.74, 0.08, K.white, { mat: mMetal(0xcbd5e0), edge: true });
  partGroup.add(topSeat);
  const bodySlab = new THREE.Group(); g.add(bodySlab);
  const slab = box(1.56, 0.11, 1.46, 0x8f9aa8, { r: 0.06, mat: mMetal(0x9aa6b4), edge: true, ec: 0x6c7886, eo: 0.55 }); bodySlab.add(slab);
  const crossBar = box(0.46, 0.12, 2.05, K.steel, { r: 0.04, mat: mMetal(0x8794a3) }); crossBar.position.set(0, -0.09, 0); bodySlab.add(crossBar);
  const topMountRub = cyl(0.46, 0.1, K.dgray, { seg: 28 }); topMountRub.position.y = -0.13; bodySlab.add(topMountRub);
  sBoltRing(bodySlab, 0.62, 0.065, 6, 0.032);
  /* 行李负重块（满载演示时显示，落在金属塔顶座内） */
  const cargo = new THREE.Group(); bodySlab.add(cargo);
  [[-0.38, 0.24, -0.24, K.mgray], [0.36, 0.28, -0.2, K.yellow], [-0.02, 0.22, 0.32, K.steel]].forEach(([x, h, z, col]) => {
    const b = box(0.58, h + 0.14, 0.46, col, { r: 0.05, mat: mSatin(col) });
    b.position.set(x, h / 2 + 0.055, z); cargo.add(b);
  });
  cargo.visible = false;`;
  if (!src.slice(airStart).includes(airPlateOld)) throw new Error('air bodySlab 锚点未命中');
  src = src.slice(0, airStart) + src.slice(airStart).replace(airPlateOld, airPlateNew);

  // 3) makeDamperUnit：支臂归组 suspGroup、删黄垫块、白大板改金属塔顶座
  const damStart = src.indexOf('function makeDamperUnit() {');
  if (damStart < 0) throw new Error('找不到 makeDamperUnit');
  let d = src.slice(damStart);
  const repD = (o, n, tag) => { if (!d.includes(o)) throw new Error('damper 锚点未命中：' + tag); d = d.split(o).join(n); };
  repD(`  /* 车轮（胎底 y=0）+ 转向节 + 下叉臂 */
  const wheel = makeWheel(0.62, 0.36, K.blue);
  wheel.position.set(-1.55, 0.62, -0.25); wheel.rotation.y = Math.PI / 2; g.add(wheel);
  const knuckle = box(0.22, 0.58, 0.26, K.steel, { r: 0.05, mat: mMetal(0xaab6c3) });
  knuckle.position.set(-1.2, 0.72, -0.25); g.add(knuckle);
  sPipe(g, [-1.2, 0.66, -0.25], [-0.3, 1.0, -0.34], 0.06, mMetal(0xb8c3cf));
  sPipe(g, [-1.2, 0.66, -0.25], [-0.3, 1.0, 0.34], 0.06, mMetal(0xb8c3cf));
  /* 路面小坑块（压坑演示时显示，顶面 y=0.12 贴地） */
  const bump = box(0.62, 0.12, 1.3, K.yellow, { r: 0.05, mat: mSatin(K.yellow) });
  bump.position.set(-1.55, 0.06, -0.25); bump.visible = false; g.add(bump);`,
  `  /* 车轮（胎底 y=0）+ 转向节 + 下叉臂（v2_noboard：删掉轮下黄色垫板，入坑只画轮子抬升+阴影，不垫板子） */
  const wheel = makeWheel(0.62, 0.36, K.blue);
  wheel.position.set(-1.55, 0.62, -0.25); wheel.rotation.y = Math.PI / 2; g.add(wheel);
  const suspGroup = new THREE.Group(); g.add(suspGroup);
  const knuckle = box(0.22, 0.58, 0.26, K.steel, { r: 0.05, mat: mMetal(0xaab6c3) });
  knuckle.position.set(-1.2, 0.72, -0.25); suspGroup.add(knuckle);
  sPipe(suspGroup, [-1.2, 0.66, -0.25], [-0.3, 1.0, -0.34], 0.06, mMetal(0xb8c3cf));
  sPipe(suspGroup, [-1.2, 0.66, -0.25], [-0.3, 1.0, 0.34], 0.06, mMetal(0xb8c3cf));
  const bump = new THREE.Group(); g.add(bump); /* 兼容旧引用空占位：永不显示任何垫板 */`);

  repD(`  /* 车身承载板（随悬架跳动/压缩上下移动） */
  const bodySlab = new THREE.Group(); g.add(bodySlab);
  const slab = box(2.35, 0.16, 1.75, K.white, { r: 0.08, mat: mSatin(0xfbfcfd) }); bodySlab.add(slab);
  const topMount = cyl(0.44, 0.14, K.dgray, { seg: 28 }); topMount.position.y = -0.13; bodySlab.add(topMount);
  /* 电控 ECU（挂在车身承载板下沿，不落地）+ 线束 */
  const ecu = new THREE.Group(); ecu.position.set(-0.78, -0.22, 0.25); bodySlab.add(ecu);`,
  `  /* 塔顶金属横梁座 v2_noboard（随悬架跳动/压缩上下移动，去白大板） */
  const bodySlab = new THREE.Group(); g.add(bodySlab);
  const slab = box(1.45, 0.10, 1.35, 0x8f9aa8, { r: 0.06, mat: mMetal(0x9aa6b4), edge: true, ec: 0x6c7886, eo: 0.55 }); bodySlab.add(slab);
  const crossBarD = box(1.72, 0.08, 0.14, K.steel, { r: 0.03, mat: mMetal(0x8794a3), edge: false }); crossBarD.position.set(0, 0.08, -0.48); bodySlab.add(crossBarD);
  const topMount = cyl(0.38, 0.14, K.dgray, { seg: 28 }); topMount.position.y = -0.10; bodySlab.add(topMount);
  sBoltRing(bodySlab, 0.56, 0.06, 6, 0.03);
  /* 电控 ECU（挂在塔顶座下沿，不落地）+ 线束 */
  const ecu = new THREE.Group(); ecu.position.set(-0.46, -0.20, 0.22); bodySlab.add(ecu);`);
  repD(`const ecuWire = makeFlow([[-0.78, -0.2, 0.25], [-0.6, -0.7, 0.35], [-0.2, -1.4, 0.25], [0, -1.9, 0.12]]`,
       `const ecuWire = makeFlow([[-0.46, -0.18, 0.22], [-0.4, -0.7, 0.35], [-0.2, -1.4, 0.25], [0, -1.9, 0.12]]`, 'ecuWire');
  repD(`    wheel, bump, housing, oil, heatRing, rod, bodySlab, ecu, ecuWire, modeGroups,`,
       `    wheel, bump, suspGroup, housing, oil, heatRing, rod, bodySlab, ecu, ecuWire, modeGroups,`, 'userData keys');
  repD(`      bump.visible = !!o.bumpShow;
      const wLift = o.wheelLift || 0;`,
       `      bump.visible = false;
      wheel.visible = !o.hideWheel; suspGroup.visible = !o.hideWheel;
      const wLift = o.wheelLift || 0;`, 'bumpShow');
  src = src.slice(0, damStart) + d;

  // 4) comboUnit 去 topBridge 白板连板，两件各自独立带塔顶座
  src = cutBetween(src, "  reg('comboUnit', (() => {", "  reg('valveClose',", `  reg('comboUnit', (() => {
    /* v2_noboard：彻底去掉横跨气囊与减振器的 topBridge 白板。两件独立部件各自带塔顶金属座并排展示，不再用板硬连 */
    const g = new THREE.Group();
    const air = makeAirStrutUnit(); air.position.set(-2.2, 0, -0.2); air.scale.setScalar(0.88); g.add(air);
    const dam = makeDamperUnit(); dam.position.set(2.2, 0, -0.2); dam.scale.setScalar(0.88); g.add(dam);
    const topBridge = new THREE.Group(); g.add(topBridge); /* 兼容旧引用的空占位（无几何、不可见） */
    g.userData = {
      air, dam, topBridge,
      set(o = {}) {
        const t = o.t || 0;
        const chambers = o.chambers === undefined ? 2 : o.chambers;
        const bh = o.h === undefined ? 1.95 : o.h;
        air.userData.set({ t, chambers, h: bh, valve1: o.valve1 === undefined ? 0.6 : o.valve1, pumpOn: o.pumpOn || 0, showPump: !!o.showPump, pressure: o.pressure === undefined ? 0.65 : o.pressure });
        dam.userData.set({ t, mode: o.damMode || 'cdc1', pistonOff: o.pistonOff || 0, bodyY: o.damBodyY === undefined ? 3.18 : o.damBodyY, current: o.current === undefined ? 0.7 : o.current, showEc: false });
      },
    };
    addLocalShadow(g, -2.2, -0.2, 2.3, 1.7, 0.15); addLocalShadow(g, 2.2, -0.2, 1.8, 1.5, 0.15); return g;
  })());
`, 'comboUnit');

  return { src, changed: true };
}

function run(targetArg) {
  const arg = targetArg || '.';
  let file = arg;
  if (fs.statSync(arg).isDirectory()) file = path.join(arg, 'rigs.js');
  let src = fs.readFileSync(file, 'utf8');
  const isSusp = src.includes('function makeAirStrutUnit()') && src.includes('function makeCarsRowRig(');
  if (isSusp && !src.includes('patch_susp_v2 applied')) {
    // 先确保轮胎与气泵补丁已落盘（bare/partGroup/showPump 接口依赖它），之后纯内存补丁
    execFileSync(process.execPath, [path.join(SKILL_DIR, 'scripts', 'patch_air_unit.js'), file], { stdio: 'pipe' });
    src = fs.readFileSync(file, 'utf8');
  }
  const before = src;
  src = patchCarBody(src).src;
  // carsRow 块始终幂等刷新（区间替换自带版本无关性，避免旧标记挡住新块）
  if (src.includes('/* ---------- 5. 抬身露悬白模车队') && src.includes('/* ---------- 6.')) {
    src = cutBetween(src, '/* ---------- 5. 抬身露悬白模车队', '/* ---------- 6.', CARS_ROW + '\n\n', 'carsRow');
  }
  if (isSusp && !src.includes('patch_susp_v2 applied')) {
    src = '/* === patch_susp_v2 applied === */\n' + patchSuspSpecific(file, src).src;
  }
  if (src.includes('function makeAirStrutUnit()')) {
    src = require(path.join(SKILL_DIR, 'scripts', 'patch_pump_clean.js')).patchPumpClean(src).src; // 气泵永不落地/无托板/无架子/在气囊旁
  }
  if (src !== before) {
    new Function(src); // 语法预检通过后再落盘
    const bak = file + '.bak_before_susp_v2';
    if (!fs.existsSync(bak)) fs.writeFileSync(bak, before);
    fs.writeFileSync(file, src);
    console.log('patch_susp_v2 已写入：' + file + '（备份 ' + path.basename(bak) + '）');
  } else {
    new Function(src);
    console.log('patch_susp_v2 无需修改（已是最新）：' + file);
  }
}

if (require.main === module) run(process.argv[2]);
module.exports = { patchCarBody, patchSuspSpecific };
