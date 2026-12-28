/* car_models.js — 6 款分件精修车模正本（纯代码 PBR，硬规则 33 标准）
 * 核心几何原则（共享边界 Coons/参数域分片，非扫掠整皮、非浮贴方块）：
 *  1) 前保、机盖、左右前翼子板顶盖、侧围前翼子板段共享精确边界点集 => 机器精度闭合无缝；
 *  2) 后保、后备箱盖、后翼子板侧围段同理共享边界；
 *  3) A/B/C/D 柱直接取相邻车窗玻璃边界曲线插值生成 => 柱与玻璃 100% 严丝合缝，零圆管拼接；
 *  4) 前脸格栅/大灯/尾灯均用贴合外表面母函数的曲面片+圆管灯带 => 不埋漆面、不凸翘方块、不遮牌照；
 *  5) 轮胎外侧与轮眉齐平，胎底精确 y=0；轮拱内衬只在轮胎内侧深部，不穿出翼子板；
 *  6) 全车仅外层 1 张柔和淡接触影，PMREM 摄影棚环境逐材质局部挂载。
 * 坐标：+X 车头，+Y 上，+Z 车身左侧，地面 y=0。
 */
(function (global) {
  const T = global.THREE;
  const P = global.PrecisionParts;
  const CP = global.PrecisionCarParts;
  const lerp = CP.lerp, clamp = CP.clamp;

  const PROFILES = {
    han_ev: {
      W: 0.94, wheelR: 0.365, tireW: 0.285, archR: 0.418, ySill: 0.225, fx: 1.50, rx: -1.46,
      yBelt: [[-2.4, 0.85], [-1.95, 0.93], [-1.46, 0.97], [-0.45, 0.93], [0.6, 0.87], [1.5, 0.84], [2.15, 0.80], [2.4, 0.76]],
      ySillCurve: [[-2.4, 0.255], [-1.8, 0.23], [0, 0.225], [1.8, 0.23], [2.4, 0.255]],
      cowlX: 0.94, roofFrontX: 0.34, roofRearX: -1.02, tailBottomX: -1.76,
      yRoofSide: 1.355, yRoofCrown: 1.395, roofHalfW: 0.75,
      wheelStyle: 'sport', caliper: 0x2f6bff, paint: 0x5d92b8, plateText: '汉EV', plateKind: 'green',
      handle: 'flush', chromeWindow: true, noseFrontX: 2.24, hoodRatio: 0.74, fenderLift: 0.010
    },
    l9: {
      W: 1.00, wheelR: 0.425, tireW: 0.325, archR: 0.485, ySill: 0.34, fx: 1.48, rx: -1.50,
      yBelt: [[-2.4, 1.14], [-1.8, 1.15], [-1.5, 1.155], [-0.4, 1.14], [0.6, 1.11], [1.5, 1.08], [2.2, 1.04], [2.4, 1.00]],
      ySillCurve: [[-2.4, 0.37], [-1.8, 0.345], [0, 0.34], [1.8, 0.345], [2.4, 0.37]],
      cowlX: 0.88, roofFrontX: 0.34, roofRearX: -1.84, tailBottomX: -2.04,
      yRoofSide: 1.66, yRoofCrown: 1.70, roofHalfW: 0.82,
      wheelStyle: 'suv', caliper: 0x2b333d, paint: 0xb6bec8, plateText: '理想L9', plateKind: 'green',
      handle: 'flush', chromeWindow: true, suv: true, blackArch: true, noseFrontX: 2.24, hoodRatio: 0.80, fenderLift: 0.006
    },
    panamera: {
      W: 1.02, wheelR: 0.37, tireW: 0.29, archR: 0.418, ySill: 0.185, fx: 1.44, rx: -1.40,
      yBelt: [[-2.4, 0.84], [-1.9, 0.89], [-1.4, 0.91], [-0.4, 0.86], [0.5, 0.81], [1.44, 0.80], [2.1, 0.76], [2.4, 0.72]],
      ySillCurve: [[-2.4, 0.22], [-1.8, 0.19], [0, 0.185], [1.8, 0.19], [2.4, 0.22]],
      cowlX: 0.80, roofFrontX: 0.24, roofRearX: -0.74, tailBottomX: -1.84,
      yRoofSide: 1.245, yRoofCrown: 1.285, roofHalfW: 0.77,
      wheelStyle: 'sport', caliper: 0xd4a017, paint: 0xc6ccd4, plateText: '帕拉梅拉', plateKind: 'blue',
      handle: 'flush', chromeWindow: true, noseFrontX: 2.22, hoodRatio: 0.64, fenderLift: 0.058
    },
    deepal_l06: {
      W: 0.95, wheelR: 0.375, tireW: 0.285, archR: 0.426, ySill: 0.215, fx: 1.52, rx: -1.44,
      yBelt: [[-2.4, 0.88], [-1.85, 0.94], [-1.44, 0.97], [-0.4, 0.92], [0.6, 0.86], [1.52, 0.81], [2.15, 0.77], [2.4, 0.73]],
      ySillCurve: [[-2.4, 0.245], [-1.8, 0.215], [0, 0.215], [1.8, 0.215], [2.4, 0.245]],
      cowlX: 0.90, roofFrontX: 0.30, roofRearX: -0.86, tailBottomX: -1.76,
      yRoofSide: 1.335, yRoofCrown: 1.375, roofHalfW: 0.75,
      wheelStyle: 'blade', caliper: 0x19c39a, paint: 0x2f6bb0, plateText: '深蓝L06', plateKind: 'green',
      handle: 'semi', chromeWindow: false, lidar: true, noseFrontX: 2.22, hoodRatio: 0.74, fenderLift: 0.012
    },
    ct5: {
      W: 0.95, wheelR: 0.38, tireW: 0.285, archR: 0.43, ySill: 0.225, fx: 1.30, rx: -1.54,
      yBelt: [[-2.4, 0.90], [-1.9, 0.96], [-1.54, 0.985], [-0.4, 0.95], [0.6, 0.91], [1.3, 0.88], [2.05, 0.84], [2.4, 0.80]],
      ySillCurve: [[-2.4, 0.25], [-1.8, 0.225], [0, 0.225], [1.8, 0.225], [2.4, 0.25]],
      cowlX: 0.78, roofFrontX: 0.20, roofRearX: -1.04, tailBottomX: -1.84,
      yRoofSide: 1.355, yRoofCrown: 1.40, roofHalfW: 0.75,
      wheelStyle: 'multi', caliper: 0xc92a2a, paint: 0x27507e, plateText: 'CT5', plateKind: 'blue',
      handle: 'protrude', chromeWindow: true, noseFrontX: 2.24, hoodRatio: 0.75, fenderLift: 0.026
    },
    commute: {
      W: 0.93, wheelR: 0.37, tireW: 0.28, archR: 0.42, ySill: 0.24, fx: 1.46, rx: -1.44,
      yBelt: [[-2.4, 0.87], [-1.9, 0.92], [-1.44, 0.95], [-0.4, 0.91], [0.6, 0.86], [1.46, 0.83], [2.1, 0.79], [2.4, 0.75]],
      ySillCurve: [[-2.4, 0.265], [-1.8, 0.24], [0, 0.24], [1.8, 0.24], [2.4, 0.265]],
      cowlX: 0.92, roofFrontX: 0.34, roofRearX: -0.98, tailBottomX: -1.74,
      yRoofSide: 1.34, yRoofCrown: 1.385, roofHalfW: 0.74,
      wheelStyle: 'multi', caliper: 0x4a535e, paint: 0xa9b8c8, plateText: '通勤示意', plateKind: 'blue',
      handle: 'protrude', chromeWindow: true, noseFrontX: 2.23, hoodRatio: 0.75, fenderLift: 0.018
    }
  };

  function makeHalfW(cfg) {
    return (x) => {
      let w = cfg.W;
      if (x > 1.7) { const t = clamp((x - 1.7) / 0.7, 0, 1.4); w -= 0.07 * t * t; }
      if (x < -1.75) { const t = clamp((-1.75 - x) / 0.65, 0, 1.4); w -= 0.07 * t * t; }
      const f = Math.exp(-Math.pow((x - cfg.fx) / 0.42, 2)), r = Math.exp(-Math.pow((x - cfg.rx) / 0.45, 2));
      w += (cfg.suv ? 0.02 : 0.016) * f + 0.016 * r;
      return w;
    };
  }

  function makeSurfaces(cfg) {
    const halfW = makeHalfW(cfg);
    const belt = x => CP.spline(cfg.yBelt, clamp(x, -2.4, 2.4));
    const sill = x => CP.spline(cfg.ySillCurve, clamp(x, -2.4, 2.4));
    const archR = cfg.archR, yc = cfg.wheelR;
    const yLow = (x) => {
      const sy = sill(x);
      let y = sy;
      for (const cx of [cfg.fx, cfg.rx]) {
        const dx = Math.abs(x - cx);
        if (dx < archR) {
          const ya = yc + Math.sqrt(Math.max(0, archR * archR - dx * dx));
          // 平滑 max（k=0.028 软过渡，消除轮拱端部与侧裙之间的硬尖角裂缝）
          const k = 0.012, d = ya - sy;
          y = Math.max(y, (d >= 0 ? ya + k * Math.log(1 + Math.exp(-d / k)) : sy + k * Math.log(1 + Math.exp(d / k))));
        }
      }
      return y;
    };
    const sideZ = (x, s) => {
      const t = clamp(s, 0, 1);
      // 三段平滑：底 0.935 -> 中下部饱满 1.0 (s≈0.74) -> 肩棱微收 0.988 (s=1)
      const curve = t < 0.74 ? lerp(0.935, 1.0, Math.sin(t / 0.74 * Math.PI * 0.5)) : lerp(1.0, 0.988, Math.pow((t - 0.74) / 0.26, 1.3));
      return halfW(x) * curve;
    };
    const sideFrontEdgeX = (v) => lerp(2.15, cfg.noseFrontX, Math.pow(v, 0.55)) + 0.055 * Math.sin(v * Math.PI);
    const sideRearEdgeX = (v) => lerp(-2.15, -2.28, Math.pow(v, 0.6)) - 0.05 * Math.sin(v * Math.PI);
    const sidePt = (x, v, side) => [x, lerp(yLow(x), belt(x), v), side * sideZ(x, v)];

    // ---- 前部共享边界：前保/机盖/翼子板顶共同端点 ----
    const FPL = sidePt(sideFrontEdgeX(1), 1, -1); // 右前上角点
    const FPR = sidePt(sideFrontEdgeX(1), 1, 1);  // 左前上角点
    const edgePt = (zn) => {
      const s = (zn + 1) / 2, k = 1 - zn * zn;
      return [lerp(FPL[0], FPR[0], s) + k * 0.015, lerp(FPL[1], FPR[1], s) + k * 0.016, lerp(FPL[2], FPR[2], s)];
    };
    const hoodRatio = cfg.hoodRatio || 0.74;
    // frontTopParam(u=zn∈[-1,1], t∈[0,1] 从风挡下沿到前缘)：外缘精确走侧围腰线，闭合无黑缝
    const cowlEdgeL = sidePt(cfg.cowlX, 1, -1), cowlEdgeR = sidePt(cfg.cowlX, 1, 1);
    const xEFront = sideFrontEdgeX(1);
    const frontTopParam = (zn, t) => {
      // Coons 四边：L(t)=侧围右腰线 cowl→车头，R(t)=侧围左腰线，B(u)=后沿 cowl 线，T(u)=前缘 edgePt
      const l = sidePt(lerp(cfg.cowlX, xEFront, t), 1, -1);
      const r = sidePt(lerp(cfg.cowlX, xEFront, t), 1, 1);
      const rearU = (zn + 1) / 2;
      // B(zn) 后沿：两端精确为 cowlEdgeL/R
      const bz = zn * Math.abs(cowlEdgeR[2]);
      const b = [cfg.cowlX, lerp(cowlEdgeL[1], cowlEdgeR[1], rearU) + (1 - zn * zn) * 0.022, bz];
      const tp = edgePt(zn);
      const c00 = l[1] * 0 + cowlEdgeL[0], c10 = cowlEdgeR[0], c01 = l, c11 = r; void c00; void c10; void c01; void c11;
      const L0 = sidePt(cfg.cowlX, 1, -1), L1 = sidePt(cfg.cowlX, 1, -1); void L1;
      const P00 = [cfg.cowlX, cowlEdgeL[1], cowlEdgeL[2]], P10 = [cfg.cowlX, cowlEdgeR[1], cowlEdgeR[2]], P01 = edgePt(-1), P11 = edgePt(1);
      void c00;
      const u = rearU, v = t;
      const out = [0, 1, 2].map(k => (1 - u) * l[k] + u * r[k] + (1 - v) * b[k] + v * tp[k]
        - ((1 - u) * (1 - v) * P00[k] + u * (1 - v) * P10[k] + (1 - u) * v * P01[k] + u * v * P11[k]));
      // 机盖筋线纯内部鼓包（u=0,1 与 v=0,1 均为 0）
      const az = Math.abs(zn);
      const bell = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      out[1] += bell * 0.008;
      const fl = cfg.fenderLift || 0;
      if (fl > 0.003 && az > hoodRatio) {
        const fu = (az - hoodRatio) / (1 - hoodRatio);
        out[1] += fl * Math.pow(Math.sin(fu * Math.PI), 2) * Math.pow(Math.sin(Math.pow(clamp(t * 1.08, 0, 1), 0.8) * Math.PI), 2);
      }
      if (az < hoodRatio) {
        out[1] += bell * Math.exp(-Math.pow((az / hoodRatio - 0.72) / 0.09, 2)) * 0.007;
      }
      return out;
    };
    // Coons patch 工具：严格四边界 L(v) (u=0), R(v) (u=1), B(u) (v=0), T(u) (v=1)
    function coons(L, R, B, Tp, bulgeX) {
      const c00 = L(0), c10 = R(0), c01 = L(1), c11 = R(1);
      return (u, v) => {
        const l = L(v), r = R(v), b = B(u), t = Tp(u);
        const out = [0, 1, 2].map(k => (1 - u) * l[k] + u * r[k] + (1 - v) * b[k] + v * t[k]
          - ((1 - u) * (1 - v) * c00[k] + u * (1 - v) * c10[k] + (1 - u) * v * c01[k] + u * v * c11[k]));
        const bl = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
        out[0] += (bulgeX || 0) * bl;
        out[1] += (bulgeX || 0) * 0.15 * bl;
        return out;
      };
    }
    const yLipF = cfg.suv ? 0.30 : (cfg.wheelR < 0.372 ? 0.145 : 0.18);
    const frontBumperFn = coons(
      v => sidePt(sideFrontEdgeX(v), v, -1),
      v => sidePt(sideFrontEdgeX(v), v, 1),
      u => [lerp(sideFrontEdgeX(0), sideFrontEdgeX(0), u) + Math.sin(u * Math.PI) * 0.055, yLipF, lerp(FPL[2], FPR[2], u)],
      u => edgePt(u * 2 - 1),
      0.045
    );
    // 修正下唇 B(0)/B(1) 与 L(0)/R(0) 的 y 差：令 L/R 在 v→0 时平顺接近下唇高度（前翼子板最前下角随前唇略上收已含于 yLow）
    // 但 coons 在 u=0 严格等于 L(v)，为保下唇角点也精确，将 L/R 下段做非常微的收敛插值不必要——c00 取 L(0) 即可，B(0) 必须等于 L(0)！
    // 故 B(u) 端点直接取 L(0), R(0)，只对内部点做下唇弧：
    const frontBumperExact = (u, v) => {
      const L = sidePt(sideFrontEdgeX(v), v, -1), R = sidePt(sideFrontEdgeX(v), v, 1), Tp = edgePt(u * 2 - 1);
      const B = [lerp(L[0] /* 当前 v? 不行，必须用 v=0 端点 */ , 0, 0) || 0, 0, 0];
      void B; void u; void v;
      return Tp;
    };
    void frontBumperExact; void frontBumperFn;

    function makeExactCoons(getL, getR, getT, bottomDropY, bulgeX) {
      const l0 = getL(0), r0 = getR(0), l1 = getL(1), r1 = getR(1);
      const bPt = (u) => {
        const s = Math.sin(u * Math.PI);
        return [lerp(l0[0], r0[0], u) + (bulgeX >= 0 ? s * 0.05 : -s * 0.045), lerp(l0[1], r0[1], u) - bottomDropY * s, lerp(l0[2], r0[2], u)];
      };
      return (zn, v) => {
        const u = (zn + 1) / 2, l = getL(v), r = getR(v), b = bPt(u), t = getT(u);
        const out = [0, 1, 2].map(k => (1 - u) * l[k] + u * r[k] + (1 - v) * b[k] + v * t[k]
          - ((1 - u) * (1 - v) * l0[k] + u * (1 - v) * r0[k] + (1 - u) * v * l1[k] + u * v * r1[k]));
        const bl = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
        out[0] += bulgeX * bl;
        return out;
      };
    }
    const frontSurf = makeExactCoons(
      v => sidePt(sideFrontEdgeX(v), v, -1),
      v => sidePt(sideFrontEdgeX(v), v, 1),
      u => edgePt(u * 2 - 1),
      cfg.suv ? 0.0 : 0.055, // 下唇中部向下微弧量（轿车底唇更低，SUV 高底盘不下沉）
      0.04
    );

    // ---- 车尾共享边界 ----
    const RPL = sidePt(sideRearEdgeX(1), 1, -1), RPR = sidePt(sideRearEdgeX(1), 1, 1);
    const rEdgePt = (zn) => {
      const s = (zn + 1) / 2, k = 1 - zn * zn;
      return [lerp(RPL[0], RPR[0], s) - k * 0.015, lerp(RPL[1], RPR[1], s) + k * 0.014, lerp(RPL[2], RPR[2], s)];
    };
    const cSideBotX = cfg.roofRearX - (cfg.suv ? 0.23 : (cfg.roofRearX < -0.8 ? 0.30 : 0.34));
    const rwMidBotX = cSideBotX - (cfg.suv ? 0.16 : 0.28);
    const rearGlassBase = (zn) => {
      // zn∈[-1,1]：两端精确落在侧围腰线外棱 sidePt(cSideBotX,1,±1)，中点向后圆弧外凸
      const endP = sidePt(cSideBotX, 1, zn < 0 ? -1 : 1);
      const s = (zn + 1) / 2, bell = Math.sin(s * Math.PI);
      const midX = lerp(endP[0], rwMidBotX, bell);
      const midY = lerp(endP[1], S_beltMid(rwMidBotX), bell);
      const zEnd = sideZ(cSideBotX, 1);
      return [midX, midY, lerp(endP[2], zn * zEnd, 1)];
    };
    function S_beltMid(x) { return belt(x) + 0.020; }
    const rearGlassFrontX = rwMidBotX;
    const xRearSideTop = sideRearEdgeX(1);
    const rearTopParam = (zn, t) => {
      // 严格 Coons：L(t)=右后腰线，R(t)=左后腰线，B(u)=后风挡下沿圆弧，T(u)=后保上沿 rEdgePt
      const u = (zn + 1) / 2;
      const l = sidePt(lerp(cSideBotX, xRearSideTop, t), 1, -1);
      const r = sidePt(lerp(cSideBotX, xRearSideTop, t), 1, 1);
      const b = rearGlassBase(zn), tp = rEdgePt(zn);
      const c00 = l && sidePt(cSideBotX, 1, -1), c10 = sidePt(cSideBotX, 1, 1), c01 = sidePt(xRearSideTop, 1, -1), c11 = sidePt(xRearSideTop, 1, 1);
      const out = [0, 1, 2].map(k => (1 - u) * l[k] + u * r[k] + (1 - t) * b[k] + t * tp[k]
        - ((1 - u) * (1 - t) * c00[k] + u * (1 - t) * c10[k] + (1 - u) * t * c01[k] + u * t * c11[k]));
      out[1] += Math.sin(u * Math.PI) * Math.sin(t * Math.PI) * 0.010;
      return out;
    };
    const rearSurf = makeExactCoons(
      v => sidePt(sideRearEdgeX(v), v, -1),
      v => sidePt(sideRearEdgeX(v), v, 1),
      u => rEdgePt(u * 2 - 1),
      cfg.suv ? 0.02 : 0.05,
      -0.035
    );

    const roofYAt = (x, zNorm) => {
      const t = clamp((x - cfg.roofRearX) / (cfg.roofFrontX - cfg.roofRearX), 0, 1);
      return lerp(cfg.yRoofSide - 0.025, cfg.yRoofSide, t) + (cfg.yRoofCrown - cfg.yRoofSide) * (1 - zNorm * zNorm) + 0.028 * (1 - zNorm * zNorm);
    };
    const roofPt = (x, zNorm) => [x, roofYAt(x, zNorm), zNorm * cfg.roofHalfW];

    return { halfW, belt, sill, yLow, sideZ, sidePt, sideFrontEdgeX, sideRearEdgeX, hoodRatio, frontTopParam, frontSurf, rearTopParam, rearSurf, roofYAt, roofPt, rearGlassFrontX, cSideBotX, rwMidBotX };
  }

  function tube(pts, r, mat, seg) { return CP.tube(pts, r, mat, { seg: seg || Math.max(16, pts.length * 8) }); }

  function addGlassWithSeal(fn, segU, segV, m, parent, sealR, outDir) {
    const glass = CP.surfPatch(fn, segU, segV, m.glass, { outDir: outDir || [0, 0.2, 1] });
    parent.add(glass);
    if (sealR && sealR > 0) {
      const edges = outDir && Math.abs(outDir[2]) > 0.5 ? [t => fn(t, 0), t => fn(0, t), t => fn(1, t)] : [t => fn(0, t), t => fn(1, t)];
      edges.forEach(e => {
        const pts = [];
        for (let i = 0; i <= 24; i++) {
          const p = e(i / 24);
          pts.push([p[0], p[1] - (outDir && Math.abs(outDir[2]) < 0.5 ? 0.004 : 0), p[2] * 0.998]);
        }
        parent.add(tube(pts, sealR, m.glossBlack, 24));
      });
    }
    return glass;
  }

  function buildDoorHandle(cfg, halfW, side, x, m, bg) {
    const y = CP.spline(cfg.yBelt, x) - 0.15, W = halfW(x) * 0.994;
    const g = new T.Group();
    if (cfg.handle === 'flush') {
      const slot = CP.extrude(CP.roundRectShape(0.172, 0.030, 0.011), 0.012, m.glossBlack, 0.002);
      slot.position.set(x, y, side * (W - 0.002)); g.add(slot);
      const cap = CP.extrude(CP.roundRectShape(0.156, 0.021, 0.007), 0.014, m.paint, 0.002);
      cap.position.set(x, y, side * (W + 0.0025)); g.add(cap);
    } else if (cfg.handle === 'semi') {
      const recess = CP.extrude(CP.roundRectShape(0.185, 0.044, 0.016), 0.014, m.mattePlastic, 0.002);
      recess.position.set(x, y, side * (W - 0.001)); g.add(recess);
      const bar = new T.Mesh(new T.BoxGeometry(0.14, 0.016, 0.022), m.paint);
      bar.position.set(x, y + 0.011, side * (W + 0.009)); g.add(bar);
    } else {
      const recess = CP.extrude(CP.roundRectShape(0.19, 0.042, 0.018), 0.012, m.mattePlastic, 0.002);
      recess.position.set(x, y, side * (W - 0.001)); g.add(recess);
      const bar = CP.extrude(CP.roundRectShape(0.155, 0.022, 0.01), 0.026, cfg.chromeWindow ? m.chrome : m.paint, 0.004);
      bar.position.set(x, y + 0.004, side * (W + 0.02)); g.add(bar);
    }
    bg.add(g);
  }

  function buildMirror(x, y, z, side, m, bg) {
    const g = new T.Group();
    const stem = new T.Mesh(new T.BoxGeometry(0.06, 0.03, 0.10), m.glossBlack);
    stem.position.set(0, 0, side * 0.03); g.add(stem);
    const sg = new T.SphereGeometry(0.105, 32, 20); sg.scale(1.38, 0.74, 1.52);
    const shell = new T.Mesh(sg, m.paint); shell.castShadow = true; shell.position.set(0, 0.035, side * 0.11); g.add(shell);
    const mg = new T.CircleGeometry(0.082, 28); mg.scale(1.1, 0.62, 1);
    const mir = new T.Mesh(mg, m.chrome);
    mir.position.set(-0.105, 0.036, side * 0.11); mir.rotation.set(0, -Math.PI / 2, 0); g.add(mir);
    const led = [[0.03, 0.05, side * 0.22], [0.08, 0.055, side * 0.19], [0.115, 0.055, side * 0.13]];
    g.add(tube(led, 0.005, m.ledWhite, 12));
    g.position.set(x, y, z); bg.add(g);
  }

  /* ========================================================================
   * 前脸造型：全部基于 frontSurf(zn, v) 外表面曲面片 + 圆管灯带，不凸翘不埋漆
   * ======================================================================== */
  function buildFrontFascia(key, cfg, S, m, bg) {
    const surfNormalPt = (fn, zn, v, dOut, axisSign) => {
      const e = 0.004, c = fn(zn, v), pu = fn(zn + e, v), pv = fn(zn, Math.min(1, v + e));
      const du = new T.Vector3(pu[0] - c[0], pu[1] - c[1], pu[2] - c[2]);
      const dv = new T.Vector3(pv[0] - c[0], pv[1] - c[1], pv[2] - c[2]);
      const n = new T.Vector3().crossVectors(du, dv);
      if (n.lengthSq() < 1e-12) n.set(axisSign, 0, 0); else n.normalize();
      if (n.x * axisSign < 0) n.negate();
      return [c[0] + n.x * dOut, c[1] + n.y * dOut, c[2] + n.z * dOut];
    };
    const bp = (zn, v, dOut) => surfNormalPt(S.frontSurf, zn, v, dOut === undefined ? 0.012 : dOut, 1);
    // 贴合前保曲面的四边曲面片（zn0,zn1,v0,v1 可为固定值或 v/u 的函数，实现梯形/斜四边形灯腔）
    const fPatch = (znL, znR, vB, vT, dOut, mat) => CP.surfPatch((u, v) => {
      const zn = lerp(typeof znL === 'function' ? znL(v) : znL, typeof znR === 'function' ? znR(v) : znR, u);
      const vv = lerp(typeof vB === 'function' ? vB(zn) : vB, typeof vT === 'function' ? vT(zn) : vT, v);
      return bp(zn, vv, dOut);
    }, 56, 36, mat, { outDir: [1, 0.12, 0] });
    // 贴合前保曲面的三角形黑腔：三顶点 (zn,v)
    const fTri = (A, B, C, dOut, mat) => CP.surfPatch((u, v) => {
      // u∈[0,1] 在 BC 边插值权重，v∈[0,1] 从顶点 A 到 BC 边（避开 v=0 完全退化：最小 v=0.002）
      const t = u, q = v * 0.998 + 0.002;
      const bz = lerp(B[0], C[0], t), bv = lerp(B[1], C[1], t);
      return bp(lerp(A[0], bz, q), lerp(A[1], bv, q), dOut);
    }, 22, 18, mat, { outDir: [1, 0.12, 0] });
    const lineOnF = (ptsUV, dOut, r, mat) => {
      // UV 平面先密插值成密集控制点，再逐点投影到外表面法向 dOut，杜绝跨越鼓包时拉直弦切进曲面
      const src = ptsUV.map(p => new T.Vector3(p[0], p[1], 0));
      let uvs;
      if (src.length <= 3) {
        const n = 48; uvs = [];
        for (let i = 0; i <= n; i++) uvs.push(src[0].clone().lerp(src[src.length - 1], i / n));
      } else {
        const cur = new T.CatmullRomCurve3(src, false, 'centripetal');
        uvs = cur.getPoints(Math.max(64, ptsUV.length * 4));
      }
      const effD = Math.max(dOut, 0.012);
      const pts = uvs.map(v3 => bp(v3.x, clamp(v3.y, 0.01, 0.99), effD));
      return CP.tube(pts, r, mat, { seg: Math.min(180, Math.max(48, pts.length * 2)), curveType: 'centripetal' });
    };
    const curveUV = (fn, n) => Array.from({ length: (n || 24) + 1 }, (_, i) => fn(i / (n || 24)));
    const roundedClosedUV = (pts, rFrac) => {
      // 对多边形顶点做圆角二次曲线采样，返回闭合 UV 点列
      const out = [], n = pts.length, rf = rFrac || 0.18;
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
        const a = [lerp(p1[0], p0[0], rf), lerp(p1[1], p0[1], rf)];
        const b = [lerp(p1[0], p2[0], rf), lerp(p1[1], p2[1], rf)];
        for (let k = 0; k <= 6; k++) { const t = k / 6, mt = 1 - t; out.push([mt*mt*a[0] + 2*mt*t*p1[0] + t*t*b[0], mt*mt*a[1] + 2*mt*t*p1[1] + t*t*b[1]]); }
      }
      out.push(out[0].slice()); return out;
    };
    const fShapeUV = (uvPts, dOut, mat) => {
      const sh = new T.Shape(uvPts.map(q => new T.Vector2(q[0], q[1])));
      const ge = new T.ShapeGeometry(sh, 8);
      const pos = ge.attributes.position, targetN = bp(0.5, 0.55, 1).map((v, i) => v - bp(0.5, 0.55, 0)[i]);
      const lenT = Math.hypot(targetN[0], targetN[1], targetN[2]) || 1; targetN.forEach((v, i) => targetN[i] = v / lenT);
      for (let i = 0; i < pos.count; i++) { const q = bp(pos.getX(i), pos.getY(i), dOut); pos.setXYZ(i, q[0], q[1], q[2]); }
      const idx = ge.index ? Array.from(ge.index.array) : Array.from({ length: pos.count }, (_, i) => i);
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
        const e1 = [pos.array[b] - pos.array[a], pos.array[b + 1] - pos.array[a + 1], pos.array[b + 2] - pos.array[a + 2]];
        const e2 = [pos.array[c] - pos.array[a], pos.array[c + 1] - pos.array[a + 1], pos.array[c + 2] - pos.array[a + 2]];
        const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
        if (nx * targetN[0] + ny * targetN[1] + nz * targetN[2] < 0) { const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp; }
      }
      ge.setIndex(idx); ge.computeVertexNormals();
      const mesh = new T.Mesh(ge, mat); mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
    };
    const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c; } return c; };

    if (key === 'han_ev') {
      // 下部宽展梯形黑格栅（居中对称）+ 细横栅条
      bg.add(fPatch(v => lerp(-0.50, -0.62, v), v => lerp(0.50, 0.62, v), 0.14, 0.32, 0.009, m.glossBlack));
      for (let i = 0; i < 4; i++) {
        const vv = 0.175 + i * 0.036;
        bg.add(lineOnF(curveUV(t => [lerp(-0.46, 0.46, t), vv], 8), 0.019, 0.0042, m.darkMetal));
      }
      // 两侧 C 形导流槽
      for (const s of [1, -1]) {
        bg.add(fPatch(s * 0.83, s * 0.94, 0.20, 0.44, 0.009, m.glossBlack));
        bg.add(lineOnF([[s * 0.845, 0.42], [s * 0.875, 0.30], [s * 0.92, 0.23]], 0.024, 0.0075, m.satinChrome));
        // 刀锋前大灯黑腔（左/右严格镜像，s*zn 传入）
        bg.add(fPatch(s * 0.24, s * 0.90,
          zn => lerp(0.81, 0.77, (Math.abs(zn) - 0.24) / 0.66),
          zn => lerp(0.965, 0.978, (Math.abs(zn) - 0.24) / 0.66),
          0.009, m.lampBlack));
        // 灯腔镀铬内框（紧贴黑腔边缘）
        const framePts = [
          ...curveUV(t => [s * lerp(0.24, 0.90, t), lerp(0.81, 0.77, t)], 16),
          ...curveUV(t => [s * 0.90, lerp(0.77, 0.978, t)], 8),
          ...curveUV(t => [s * lerp(0.90, 0.24, t), lerp(0.978, 0.965, t)], 16),
          ...curveUV(t => [s * 0.24, lerp(0.965, 0.81, t)], 8)
        ];
        bg.add(lineOnF(framePts, 0.016, 0.005, m.chrome));
        // 刀锋 LED 灯眉（连贯整根白亮发光管，在黑腔上沿内侧）
        bg.add(lineOnF(curveUV(t => { const az = lerp(0.28, 0.87, t); return [s * az, lerp(0.942, 0.958, t)]; }, 20), 0.027, 0.0105, m.ledWhite));
        // 三颗矩阵式 LED 透镜（深色底座 + 亮白珠，黑腔内部下排）
        for (let k = 0; k < 3; k++) {
          const zn = s * (0.40 + k * 0.15), vv = 0.855 - k * 0.008;
          const p = bp(zn, vv, 0.020);
          const bezel = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.012, 24), m.darkMetal);
          bezel.rotation.z = Math.PI / 2; bezel.position.set(p[0], p[1], p[2]); bg.add(bezel);
          const lens = new T.Mesh(new T.SphereGeometry(0.0165, 18, 14), m.ledWhite);
          lens.position.set(p[0] + 0.009, p[1], p[2]); bg.add(lens);
        }
      }
      // 贯穿镀铬龙须（宽扁曲面镀铬饰板横贯机盖下沿并接入左右大灯上框，正前与 3/4 视角均清晰高亮）
      bg.add(fPatch(-0.97, 0.97, zn => 0.946 - Math.pow(Math.abs(zn / 0.97), 4) * 0.012, zn => 0.972 - Math.pow(Math.abs(zn / 0.97), 4) * 0.004, 0.018, m.chrome));
      for (const s of [1, -1]) {
        bg.add(lineOnF(curveUV(t => [s * lerp(0.26, 0.87, t), lerp(0.945, 0.950, t)], 24), 0.022, 0.0048, m.ledWhite));
      }

    } else if (key === 'deepal_l06') {
      // 窄下格栅 + 封闭光滑前脸 + 倒三角标 + 上沿斜挑日行灯眉 + 两侧斜三角花瓣大灯
      bg.add(fPatch(-0.42, 0.42, 0.16, 0.27, 0.009, m.glossBlack));
      for (let i = 0; i < 3; i++) bg.add(lineOnF(curveUV(t => [lerp(-0.36, 0.36, t), 0.19 + i * 0.03], 8), 0.010, 0.0045, m.darkMetal));
      // 倒三角车标曲面小三角
      bg.add(fTri([0, 0.78], [-0.04, 0.81], [0.04, 0.81], 0.01, m.satinChrome));
      for (const s of [1, -1]) {
        // 上沿斜挑日行灯眉（内低外高斜挑）
        const drlUV = curveUV(t => [s * lerp(0.20, 0.91, t), lerp(0.875, 0.985, t)], 28);
        bg.add(lineOnF(drlUV, 0.018, 0.011, m.glossBlack));
        bg.add(lineOnF(drlUV, 0.033, 0.008, m.ledWhite));
        // 大灯斜长三角花瓣黑腔：顶点 A 内上(0.52,0.86)、B 外上(0.92,0.78)、C 内下(0.60,0.50)
        const A = [s * 0.50, 0.80], B = [s * 0.92, 0.75], C = [s * 0.60, 0.46];
        bg.add(fTri(A, B, C, 0.006, m.lampBlack));
        // 外框细镀铬描边
        bg.add(lineOnF([A, [lerp(A[0], B[0], 0.5), lerp(A[1], B[1], 0.5)], B, [lerp(B[0], C[0], 0.5), lerp(B[1], C[1], 0.5)], C, [lerp(C[0], A[0], 0.5), lerp(C[1], A[1], 0.5)], A], 0.010, 0.0045, m.darkMetal));
        // 腔内 3 条平行斜向 LED 花瓣灯带（端点用重心坐标精确落在三角形内部）
        const bary = (wA, wB, wC) => [wA * A[0] + wB * B[0] + wC * C[0], wA * A[1] + wB * B[1] + wC * C[1]];
        for (let k = 0; k < 3; k++) {
          const s = 0.36 + k * 0.21; // 从顶点 A 沿 AB/AC 边各走 s（权重自然归一）
          const pAB = [lerp(A[0], B[0], s), lerp(A[1], B[1], s)];
          const pAC = [lerp(A[0], C[0], s), lerp(A[1], C[1], s)];
          const q1 = [lerp(pAB[0], pAC[0], 0.20), lerp(pAB[1], pAC[1], 0.20)];
          const q2 = [lerp(pAB[0], pAC[0], 0.80), lerp(pAB[1], pAC[1], 0.80)];
          bg.add(lineOnF([q1, q2], 0.026, 0.0072, m.ledWhite));
        }
      }

    } else if (key === 'ct5') {
      // 大盾形熏黑格栅（贴合曲面）+ 镀铬外框环 + V 点阵 + 盾徽 + 回旋镖灯 + 竖直 LED 泪滴灯带
      const shieldCtrl = [[0, 0.85], [0.40, 0.85], [0.57, 0.82], [0.64, 0.74], [0.60, 0.52], [0.45, 0.33], [0, 0.29], [-0.45, 0.33], [-0.60, 0.52], [-0.64, 0.74], [-0.57, 0.82], [-0.40, 0.85]];
      const shieldUV = roundedClosedUV(shieldCtrl, 0.16);
      bg.add(fShapeUV(shieldUV, 0.008, m.glossBlack));
      bg.add(lineOnF(shieldUV, 0.016, 0.0105, m.chrome));
      // 盾徽：银色盾框 + 深底 + 金/红/蓝/深红四色块（凯迪拉克标志性分色）
      const crestOuter = roundedClosedUV([[0, 0.832], [0.095, 0.832], [0.106, 0.800], [0.070, 0.736], [0, 0.720], [-0.070, 0.736], [-0.106, 0.800], [-0.095, 0.832]], 0.14);
      bg.add(fShapeUV(crestOuter, 0.022, m.chrome));
      const crestIn = roundedClosedUV([[0, 0.822], [0.082, 0.822], [0.090, 0.798], [0.060, 0.746], [0, 0.732], [-0.060, 0.746], [-0.090, 0.798], [-0.082, 0.822]], 0.12);
      bg.add(fShapeUV(crestIn, 0.030, m.lampBlack));
      const goldMat = new T.MeshStandardMaterial({ color: 0xd8a62a, roughness: 0.35, metalness: 0.3 });
      const blueMat = new T.MeshStandardMaterial({ color: 0x2058b8, roughness: 0.35, metalness: 0.3 });
      bg.add(fShapeUV([[0.005, 0.814], [0.072, 0.814], [0.072, 0.784], [0.005, 0.784]], 0.038, goldMat));
      bg.add(fShapeUV([[-0.072, 0.814], [-0.005, 0.814], [-0.005, 0.784], [-0.072, 0.784]], 0.038, m.tailRed));
      bg.add(fShapeUV([[0.005, 0.778], [0.062, 0.778], [0.048, 0.746], [0.005, 0.740]], 0.038, blueMat));
      bg.add(fShapeUV([[-0.005, 0.778], [-0.062, 0.778], [-0.048, 0.746], [-0.005, 0.740]], 0.038, m.tailRed));
      // V 点阵短栅格（射线法严格限制在盾形边界内，避开牌照框与盾徽）
      for (let r = 0; r < 6; r++) for (let c = -7; c <= 7; c++) {
        const zn = c * 0.078 + (r % 2 ? 0.039 : 0), vv = 0.35 + r * 0.084;
        if (!inPoly(zn, vv, shieldUV)) continue;
        if (!inPoly(zn - 0.018, vv, shieldUV) || !inPoly(zn + 0.018, vv, shieldUV)) continue;
        if (Math.abs(zn) < 0.215 && vv < 0.585) continue;
        if (Math.abs(zn) < 0.09 && vv > 0.72) continue;
        bg.add(lineOnF([[zn - 0.018, vv - 0.008], [zn + 0.018, vv + 0.008]], 0.013, 0.0045, m.satinChrome));
      }
      for (const s of [1, -1]) {
        bg.add(fPatch(s * 0.67, s * 0.95, zn => lerp(0.84, 0.86, Math.abs(zn)), zn => lerp(0.92, 0.97, Math.abs(zn)), 0.009, m.lampBlack));
        bg.add(lineOnF(curveUV(t => [s * lerp(0.68, 0.93, t), lerp(0.90, 0.945, t)], 12), 0.027, 0.008, m.ledWhite));
        bg.add(lineOnF(curveUV(t => [s * lerp(0.935, 0.895, t), lerp(0.86, 0.13, t)], 20), 0.017, 0.014, m.glossBlack));
        bg.add(lineOnF(curveUV(t => [s * lerp(0.935, 0.895, t), lerp(0.86, 0.13, t)], 20), 0.034, 0.0095, m.ledWhite));
      }

    } else if (key === 'l9') {
      // 星环贯穿灯环 + 分体大灯 + 下方主动格栅（牌照居中）
      bg.add(fPatch(-0.84, 0.84, zn => 0.790 - Math.pow(Math.abs(zn / 0.84), 12) * 0.012, zn => 0.890 - Math.pow(Math.abs(zn / 0.84), 12) * 0.012, 0.024, m.lampBlack));
      bg.add(lineOnF(curveUV(t => { const zn = lerp(-0.82, 0.82, t); return [zn, 0.840 - Math.pow(Math.abs(zn / 0.84), 12) * 0.012]; }, 48), 0.041, 0.013, new T.MeshBasicMaterial({ color: 0xffffff })));
      for (const s of [1, -1]) {
        // 竖向窄高灯腔（zn 0.76..0.90 窄，v 0.42..0.85 高，比例竖立），上下三层结构
        bg.add(fPatch(s * 0.755, s * 0.905, 0.42, 0.802, 0.009, m.lampBlack));
        bg.add(lineOnF([[s*0.755,0.43],[s*0.755,0.798],[s*0.905,0.798],[s*0.905,0.43],[s*0.755,0.43]], 0.013, 0.0045, m.darkMetal));
        // 顶部横向日行/转向灯眉
        bg.add(lineOnF(curveUV(t => [s * lerp(0.772, 0.888, t), lerp(0.772, 0.775, t)], 10), 0.024, 0.007, m.ledWhite));
        // 中部/下部两组上下排列主透镜（带金属反光碗底座，竖向分布）
        for (const vv of [0.685, 0.535]) {
          const p = bp(s * 0.83, vv, 0.018);
          const bowl = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 0.012, 28), m.satinChrome);
          bowl.rotation.z = Math.PI / 2; bowl.position.set(p[0], p[1], p[2]); bg.add(bowl);
          const lens = new T.Mesh(new T.SphereGeometry(0.024, 20, 16), m.ledWhite);
          lens.position.set(p[0] + 0.009, p[1], p[2]); bg.add(lens);
        }
      }
      bg.add(fPatch(-0.86, 0.86, 0.14, 0.29, 0.009, m.glossBlack));
      for (let i = 0; i < 3; i++) bg.add(lineOnF(curveUV(t => [lerp(-0.78, 0.78, t), 0.195 + i * 0.032], 16), 0.010, 0.004, m.darkMetal));

    } else if (key === 'panamera') {
      // 第三代帕拉梅拉：翼子板前端坡面横向圆角灯腔 + 田字四点 LED 矩阵 + 三段式宽下格栅
      const lensGlassMat = new T.MeshPhysicalMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.17, roughness: 0.06, metalness: 0.0, clearcoat: 1.0, depthWrite: false });
      const topBP = (zn, tv, d) => { const p = S.frontTopParam(zn, tv), pu = S.frontTopParam(zn + 0.004, tv), pv = S.frontTopParam(zn, tv + 0.004); const e1 = new T.Vector3(pu[0]-p[0], pu[1]-p[1], pu[2]-p[2]), e2 = new T.Vector3(pv[0]-p[0], pv[1]-p[1], pv[2]-p[2]); const n = new T.Vector3().crossVectors(e2, e1).normalize(); if (n.y < 0) n.negate(); return { p: new T.Vector3(p[0] + n.x * d, p[1] + n.y * d, p[2] + n.z * d), n }; };
      for (const s of [1, -1]) {
        const pzn = s * 0.76, tC = 0.79, dzn = 0.108, dtt = 0.115;
        const ePatch = (fx, fy, dOut, mat) => CP.surfPatch((u, v) => { const a = u * Math.PI * 2, r = v; const zn = pzn + Math.cos(a) * dzn * fx * r, tv = tC + Math.sin(a) * dtt * fy * r; return topBP(zn, tv, dOut).p.toArray(); }, 40, 10, mat, { forceOutDir: true });
        // 深金属嵌槽底座 -> 黑色椭圆灯腔 -> 细铬椭圆圈
        bg.add(ePatch(1.06, 1.06, 0.005, m.darkMetal));
        bg.add(ePatch(1.0, 1.0, 0.011, m.lampBlack));
        const rimPts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; rimPts.push(topBP(pzn + Math.cos(a) * dzn * 0.985, tC + Math.sin(a) * dtt * 0.985, 0.016).p); }
        bg.add(CP.tube(rimPts, 0.0042, m.chrome, { closed: true, curveType: 'centripetal', seg: 96 }));
        // 四点 LED（各点按曲面位置与法线放置，保证全落在黑灯腔内）
        for (const ozn of [-0.042, 0.042]) for (const ott of [-0.046, 0.046]) {
          const q = topBP(pzn + ozn, tC + ott, 0.017), qn = q.n;
          const grp = new T.Group();
          const bowl = new T.Mesh(new T.CylinderGeometry(0.024, 0.017, 0.008, 24), m.satinChrome); bowl.position.y = 0.002; grp.add(bowl);
          const halo = new T.Mesh(new T.TorusGeometry(0.019, 0.0048, 12, 28), m.ledWhite); halo.rotation.x = Math.PI / 2; halo.position.y = 0.007; grp.add(halo);
          const dot = new T.Mesh(new T.CylinderGeometry(0.0095, 0.0095, 0.010, 20), m.darkMetal); dot.position.y = 0.007; grp.add(dot);
          const core = new T.Mesh(new T.SphereGeometry(0.006, 14, 10), m.ledWhite); core.position.y = 0.012; grp.add(core);
          grp.position.copy(q.p); grp.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), qn); bg.add(grp);
        }
        // 微抬透明椭圆灯罩（贴合曲面弧度高 0.036）
        bg.add(ePatch(0.98, 0.98, 0.038, lensGlassMat));
      }
      // 三段式下格栅（牌照上方细格栅槽 + 下方三大进气口）
      bg.add(fPatch(-0.78, 0.78, 0.35, 0.39, 0.010, m.glossBlack));
      bg.add(fPatch(-0.22, 0.22, 0.14, 0.29, 0.010, m.glossBlack));
      for (const s of [1, -1]) bg.add(fPatch(s * 0.40, s * 0.82, 0.14, 0.31, 0.010, m.glossBlack));
      bg.add(fPatch(-0.18, 0.18, 0.14, 0.16, 0.012, m.darkMetal));
      for (const s of [1, -1]) {
        bg.add(lineOnF(curveUV(t => [s * lerp(0.41, 0.80, t), 0.19], 8), 0.020, 0.004, m.darkMetal));
        bg.add(lineOnF(curveUV(t => [s * lerp(0.41, 0.80, t), 0.245], 8), 0.020, 0.004, m.darkMetal));
      }

    } else {
      // commute 家用轿车
      bg.add(fPatch(-0.48, 0.48, 0.56, 0.72, 0.005, m.chrome));
      bg.add(fPatch(-0.44, 0.44, 0.58, 0.70, 0.008, m.glossBlack));
      for (let i = 0; i < 3; i++) bg.add(lineOnF(curveUV(t => [lerp(-0.40, 0.40, t), 0.61 + i * 0.03], 8), 0.012, 0.0045, m.satinChrome));
      for (const s of [1, -1]) {
        bg.add(fPatch(s * 0.56, s * 0.90, zn => lerp(0.78, 0.80, Math.abs(zn)), zn => lerp(0.92, 0.94, Math.abs(zn)), 0.009, m.lampBlack));
        bg.add(lineOnF(curveUV(t => [s * lerp(0.58, 0.88, t), lerp(0.89, 0.92, t)], 10), 0.026, 0.0075, m.ledWhite));
      }
      bg.add(fPatch(-0.55, 0.55, 0.17, 0.29, 0.009, m.glossBlack));
    }
  }

  function buildRearFascia(key, cfg, S, m, bg) {
    const rp = (zn, v, dOut) => { const p = S.rearSurf(zn, v); return [p[0] - (dOut === undefined ? 0.012 : dOut), p[1], p[2]]; };
    const rPatch = (zn0, zn1, v0, v1, dOut, mat) => {
      const mesh = CP.surfPatch((u, v) => rp(lerp(zn0, zn1, u), lerp(v0, v1, v), dOut), 36, 8, mat, { outDir: [-1, 0.12, 0] });
      bg.add(mesh);
      return mesh;
    };
    if (key === 'ct5') {
      for (const s of [1, -1]) {
        rPatch(s * 0.66, s * 0.86, 0.74, 0.94, 0.007, m.tailDark);
        rPatch(s * 0.71, s * 0.80, 0.76, 0.93, 0.012, m.tailRed);
        rPatch(s * 0.66, s * 0.86, 0.74, 0.765, 0.012, m.tailRed);
        rPatch(s * 0.715, s * 0.795, 0.835, 0.855, 0.015, m.tailDark);
        rPatch(s * 0.825, s * 0.85, 0.79, 0.91, 0.014, m.chrome);
      }
      for (const s of [1, -1]) {
        const p = rp(s * 0.56, 0.15, 0.015);
        const box = new T.Mesh(new T.BoxGeometry(0.05, 0.065, 0.16), m.chrome); box.position.set(p[0] - 0.005, p[1], p[2]); bg.add(box);
        const inn = new T.Mesh(new T.PlaneGeometry(0.125, 0.042), m.lampBlack); inn.rotation.y = -Math.PI / 2; inn.position.set(p[0] - 0.032, p[1], p[2]); bg.add(inn);
      }
      return;
    }
    if (key !== 'commute') {
      rPatch(-0.92, 0.92, 0.885, 0.935, 0.006, m.tailDark);
      rPatch(-0.90, 0.90, 0.902, 0.922, 0.012, m.tailRed);
      if (key === 'han_ev') for (const s of [1, -1]) {
        for (let k = 0; k < 6; k++) rPatch(s * (0.58 + k * 0.048), s * (0.595 + k * 0.048), 0.852, 0.874, 0.010, m.tailRed);
      }
    } else {
      for (const s of [1, -1]) {
        rPatch(s * 0.60, s * 0.88, 0.825, 0.945, 0.007, m.tailDark);
        rPatch(s * 0.625, s * 0.855, 0.878, 0.928, 0.013, m.tailRed);
        rPatch(s * 0.625, s * 0.855, 0.842, 0.862, 0.013, m.tailRed);
        rPatch(s * 0.64, s * 0.84, 0.864, 0.875, 0.014, m.chrome);
      }
    }
    if (key === 'panamera' || key === 'deepal_l06') {
      const isL06 = key === 'deepal_l06';
      const wing = CP.surfPatch((u, v) => {
        const zn = lerp(-0.74, 0.74, u);
        const p = S.rearTopParam(zn, lerp(isL06 ? 0.84 : 0.86, 0.99, v));
        return [p[0], p[1] + (isL06 ? 0.020 + v * 0.036 : 0.014 + v * 0.008), p[2]];
      }, 24, 6, m.paint, { forceOutDir: true, center: new T.Vector3(-1.4, -1.0, 0) });
      bg.add(wing);
      if (isL06) {
        const lip = []; for (let i = 0; i <= 32; i++) { const zn = lerp(-0.74, 0.74, i / 32), p = S.rearTopParam(zn, 0.99); lip.push(new T.Vector3(p[0] - 0.006, p[1] + 0.040, p[2])); }
        bg.add(tube(lip, 0.006, m.mattePlastic, 6));
      }
    }
    if (key === 'deepal_l06') {
      rPatch(-0.62, 0.62, 0.08, 0.22, 0.005, m.glossBlack);
      for (let i = -4; i <= 4; i++) bg.add(tube([rp(i * 0.13, 0.09, 0.011), rp(i * 0.13, 0.20, 0.011)], 0.005, m.darkMetal, 4));
    }
    if (key === 'panamera') {
      for (const s of [1, -1]) for (let k = 0; k < 2; k++) {
        const p = rp(s * (0.50 + k * 0.085), 0.11, 0.016);
        const pipe = new T.Mesh(new T.CylinderGeometry(0.033, 0.033, 0.05, 28, 1, true), m.chrome);
        pipe.rotation.z = Math.PI / 2; pipe.position.set(p[0], p[1], p[2]); bg.add(pipe);
        const ring = new T.Mesh(new T.RingGeometry(0.027, 0.034, 24), m.chrome);
        ring.rotation.y = -Math.PI / 2; ring.position.set(p[0] - 0.026, p[1], p[2]); bg.add(ring);
        const dark = new T.Mesh(new T.CircleGeometry(0.027, 24), m.lampBlack);
        dark.rotation.y = -Math.PI / 2; dark.position.set(p[0] - 0.027, p[1], p[2]); bg.add(dark);
      }
    }
  }

  /* ========================================================================
   * 主装配
   * ======================================================================== */
  function buildCarModel(modelKey, opts) {
    opts = opts || {};
    const key = PROFILES[modelKey] ? modelKey : 'commute';
    const cfg = Object.assign({}, PROFILES[key]);
    if (opts.color !== undefined) cfg.paint = opts.color;
    const m = CP.makeCarMats(cfg.paint, opts.env || null, { metalness: key === 'l9' ? 0.48 : 0.62, roughness: 0.25 });
    const caliperMat = new T.MeshStandardMaterial({ color: cfg.caliper, roughness: 0.32, metalness: 0.35 });
    const S = makeSurfaces(cfg);

    const g = new T.Group(), bodyGroup = new T.Group();
    g.add(bodyGroup);


    /* 0. 底盘防透空底板（严格低于底裙，绝不穿出车身） */
    const underBody = new T.Mesh(new T.BoxGeometry(Math.abs(cfg.fx - cfg.rx) - 0.35, 0.03, cfg.W * 1.12), m.interiorDark);
    underBody.position.set((cfg.fx + cfg.rx) / 2, cfg.ySill - 0.035, 0); bodyGroup.add(underBody);
    const bayGuard = new T.Mesh(new T.BoxGeometry(1.25, 0.03, cfg.W * 1.38), m.interiorDark);
    bayGuard.position.set(cfg.fx + 0.05, cfg.suv ? 0.33 : 0.28, 0); bodyGroup.add(bayGuard);

    /* 1. 一体无缝侧围曲面（零开缝，轮拱下沿平滑收口）+ 表面激光门缝线 */
    const xB = -0.06;
    const xDoorFront = cfg.cowlX - 0.07;
    const rearWinBotRearX = S.cSideBotX + (cfg.suv ? 0.27 : 0.20);
    const xDoorRear = rearWinBotRearX - 0.04;

    for (const side of [1, -1]) {
      bodyGroup.add(CP.surfPatch((u, v) => {
        const xl = lerp(S.sideRearEdgeX(v), S.sideFrontEdgeX(v), u);
        return S.sidePt(xl, v, side);
      }, 220, 26, m.paint, { outDir: [0, 0, side] }));

      // 激光门缝线（细圆管贴侧围外表面 3.5mm，门底沿 yLow 走线不穿轮拱）
      const drawSeam = (xFn) => {
        const pts = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24, x = xFn(t), y = lerp(S.yLow(x) + 0.008, S.belt(x) - 0.004, t);
          pts.push([x, y, side * (S.sideZ(x, (y - S.yLow(x)) / (S.belt(x) - S.yLow(x))) + 0.0038)]);
        }
        bodyGroup.add(tube(pts, 0.0028, m.glossBlack, 28));
      };
      drawSeam(() => xDoorFront);
      drawSeam(() => xB);
      drawSeam(() => xDoorRear);
      // 门底横缝
      for (const [a, b] of [[xDoorFront, xB], [xB, xDoorRear]]) {
        const pts = [];
        for (let i = 0; i <= 16; i++) {
          const x = lerp(a, b, i / 16), y = S.yLow(x) + 0.010;
          pts.push([x, y, side * (S.sideZ(x, 0) + 0.0035)]);
        }
        bodyGroup.add(tube(pts, 0.0025, m.glossBlack, 20));
      }

      // 轮眉包边与轮拱内衬（内衬严格退到轮胎内壁内侧，正侧绝不外露）
      for (const cx of [cfg.fx, cfg.rx]) {
        const r = cfg.archR + 0.010, pts = [];
        for (let i = 0; i <= 64; i++) {
          const a = lerp(0.10 * Math.PI, 0.90 * Math.PI, i / 64);
          const x = cx + Math.cos(a) * r, y = cfg.wheelR + Math.sin(a) * r;
          const vv = clamp((y - S.yLow(x)) / (S.belt(x) - S.yLow(x)), 0, 1);
          pts.push([x, y, side * (S.sideZ(x, vv) + (cfg.blackArch ? 0.008 : 0.002))]);
        }
        bodyGroup.add(tube(pts, cfg.blackArch ? 0.020 : 0.010, cfg.blackArch ? m.mattePlastic : m.paint, 64));
        // 轮拱切口 x 边界：yArch 与侧裙 yLow/sill 相交处以内（精确不越界）
        const dxCut = Math.sqrt(Math.max(0.01, cfg.archR * cfg.archR - Math.pow(S.sill(cx) - cfg.wheelR, 2))) - 0.006;
        const xL = cx - dxCut, xR = cx + dxCut;
        const zIn = S.halfW(cx) - cfg.tireW - 0.035; // 轮胎内壁再往内 35mm 的深处封闭面
        // 内兜斜面：从切口外沿 (x, yLow) 连到深处封闭面顶 (x, yTopInner)，全部在切口包络内
        const linerMesh = CP.surfPatch((u, v) => {
          const x = lerp(xL, xR, u), yCut = S.yLow(x);
          const yArchTop = cfg.wheelR + Math.sqrt(Math.max(0, cfg.archR * cfg.archR - Math.pow(x - cx, 2)));
          return [x, lerp(yCut, Math.max(yCut, yArchTop), v), side * lerp(S.sideZ(x, 0) - 0.004, zIn, v)];
        }, 40, 8, m.mattePlastic, { outDir: [0, -1, 0] });
        linerMesh.material.side = T.DoubleSide;
        bodyGroup.add(linerMesh);
        // 深处垂直扇形封板（严格从 yCut 到轮拱圆弧顶，视线穿过轮拱缝只看到深灰内衬而非透空地面）
        const backWall = CP.surfPatch((u, v) => {
          const x = lerp(xL, xR, u), yCut = S.yLow(x);
          const yArchTop = cfg.wheelR + Math.sqrt(Math.max(0, cfg.archR * cfg.archR - Math.pow(x - cx, 2)));
          return [x, lerp(yCut, yArchTop, v), side * zIn];
        }, 40, 8, m.interiorDark, { outDir: [0, 0, side] });
        bodyGroup.add(backWall);
      }
      buildDoorHandle(cfg, S.halfW, side, xB + 0.15, m, bodyGroup);
      buildDoorHandle(cfg, S.halfW, side, xDoorRear + 0.15, m, bodyGroup);
      buildMirror(cfg.cowlX - 0.07, S.belt(cfg.cowlX) + 0.05, side * (S.sideZ(cfg.cowlX, 1) + 0.012), side, m, bodyGroup);
    }

    /* 2. 机盖 + 左右前翼子板顶盖 + 前保 */
    const hr = S.hoodRatio, znPad = 0.0025;
    bodyGroup.add(CP.surfPatch((u, v) => S.frontTopParam(lerp(-hr + znPad, hr - znPad, u), v), 32, 48, m.paint, { outDir: [0.18, 1, 0] }));
    for (const side of [1, -1]) {
      bodyGroup.add(CP.surfPatch((u, v) => S.frontTopParam(side * lerp(hr + 0.0008, 1.0, u), v), 14, 48, m.paint, { outDir: [0.18, 1, 0] }));
    }
    bodyGroup.add(CP.surfPatch((u, v) => S.frontSurf(lerp(-1, 1, u), v), 64, 28, m.paint, { outDir: [1, 0.12, 0] }));

    /* 3. 车顶 + 天窗 + 前风挡 + 后备箱盖 + 后风挡 + 后保 */
    bodyGroup.add(CP.surfPatch((u, v) => S.roofPt(lerp(cfg.roofRearX, cfg.roofFrontX, u), v * 2 - 1), 44, 28, m.paint, { outDir: [0, 1, 0] }));
    const sxA = lerp(cfg.roofRearX, cfg.roofFrontX, 0.15), sxB = lerp(cfg.roofRearX, cfg.roofFrontX, 0.85);
    bodyGroup.add(CP.surfPatch((u, v) => { const p = S.roofPt(lerp(sxA, sxB, u), (v * 2 - 1) * 0.70); return [p[0], p[1] + 0.004, p[2]]; }, 20, 14, m.glossBlack, { outDir: [0, 1, 0] }));
    bodyGroup.add(CP.surfPatch((u, v) => { const p = S.roofPt(lerp(sxA + 0.016, sxB - 0.016, u), (v * 2 - 1) * 0.66); return [p[0], p[1] + 0.007, p[2]]; }, 20, 14, m.glass, { outDir: [0, 1, 0] }));

    // 前风挡：下沿精确共机盖后沿、上沿精确共车顶前沿
    const wsFn = (u, v) => {
      const zn = u * 2 - 1;
      const b = S.frontTopParam(zn, 0), t = S.roofPt(cfg.roofFrontX, zn);
      const x = lerp(b[0], t[0], v) + Math.sin(v * Math.PI) * 0.018;
      const y = lerp(b[1], t[1], v) + 0.0035;
      return [x, y, lerp(b[2], t[2], v)];
    };
    addGlassWithSeal(wsFn, 32, 28, m, bodyGroup, 0.007, [0.62, 0.78, 0]);
    for (const s of [-1, 1]) {
      const a = wsFn(s < 0 ? 0.2 : 0.56, 0.08), b = wsFn(s < 0 ? 0.62 : 0.88, 0.13);
      bodyGroup.add(tube([[a[0] + 0.008, a[1] + 0.008, a[2]], [b[0] + 0.008, b[1] + 0.008, b[2]]], 0.006, m.mattePlastic, 10));
    }

    bodyGroup.add(CP.surfPatch((u, v) => S.rearTopParam(lerp(-1, 1, u), v), 48, 28, m.paint, { outDir: [-0.22, 1, 0] }));
    // 后风挡：下沿精确共后备箱盖前沿圆弧、上沿精确共车顶后沿
    const rwFn = (u, v) => {
      const zn = u * 2 - 1;
      const b = S.rearTopParam(zn, 0), t = S.roofPt(cfg.roofRearX, zn);
      const x = lerp(b[0], t[0], v) - Math.sin(v * Math.PI) * 0.022;
      const y = lerp(b[1], t[1], v) + 0.0035 + Math.sin(v * Math.PI) * 0.012;
      return [x, y, lerp(b[2], t[2], v)];
    };
    addGlassWithSeal(rwFn, 32, 28, m, bodyGroup, 0.007, [-0.56, 0.82, 0]);

    bodyGroup.add(CP.surfPatch((u, v) => S.rearSurf(lerp(-1, 1, u), v), 56, 24, m.paint, { outDir: [-1, 0.12, 0] }));

    /* 4. 侧窗与柱板件（底沿精确共侧围腰线外棱、顶沿精确共车顶侧棱，柱件外法线纯朝侧外） */
    const pillarSurf = (fnL, fnR, mat, bulgeZ, side, segU) => CP.surfPatch((u, v) => {
      const pl = fnL(v), pr = fnR(v);
      return [lerp(pl[0], pr[0], u), lerp(pl[1], pr[1], u), lerp(pl[2], pr[2], u) + side * Math.sin(u * Math.PI) * (bulgeZ || 0.002)];
    }, segU || 8, 20, mat, { outDir: [0, 0.06, side] });

    const chromeRailPtsBySide = {};
    for (const side of [1, -1]) {
      // 侧窗边界构造器：底 x [xaBot,xbBot]（后→前）、顶 x [xaTop,xbTop]
      function sideWindow(xaBot, xbBot, xaTop, xbTop, optsW) {
        optsW = optsW || {};
        const fn = (u, v) => {
          const xb = lerp(xaBot, xbBot, u), xt = lerp(xaTop, xbTop, u);
          const x = lerp(xb, xt, v), y = lerp(S.belt(xb) + 0.010, S.roofYAt(xt, 1) + 0.004, v);
          const zBot = S.sideZ(xb, 1) + 0.0015, zTop = cfg.roofHalfW - 0.001;
          const z = lerp(zBot, zTop, v) + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.004;
          return [x, y, side * z];
        };
        addGlassWithSeal(fn, 20, 14, m, bodyGroup, 0.006, [0, 0.08, side]);
        return fn;
      }

      const rearWinTopRearX = cfg.roofRearX + (cfg.suv ? 0.28 : 0.20);
      let wFront, wRear;
      if (cfg.suv) {
        wFront = sideWindow(xB + 0.04, cfg.cowlX - 0.07, xB + 0.07, cfg.roofFrontX - 0.02);
        const wMid = sideWindow(-1.06, xB - 0.04, -1.02, xB);
        const wR = sideWindow(-1.64, -1.14, -1.60, -1.10);
        bodyGroup.add(pillarSurf(v => wsFn(side < 0 ? 0 : 1, v), v => wFront(1, v), m.paint, 0.002, side));
        bodyGroup.add(pillarSurf(v => wMid(1, v), v => wFront(0, v), m.glossBlack, 0.002, side));
        bodyGroup.add(pillarSurf(v => wR(1, v), v => wMid(0, v), m.paint, 0.002, side));
        bodyGroup.add(pillarSurf(v => rwFn(side < 0 ? 0 : 1, v), v => wR(0, v), m.paint, 0.003, side, 12));
        wRear = wR;
      } else {
        wRear = sideWindow(rearWinBotRearX, xB - 0.03, rearWinTopRearX, xB - 0.01);
        wFront = sideWindow(xB + 0.03, cfg.cowlX - 0.07, xB + 0.06, cfg.roofFrontX - 0.02);
        bodyGroup.add(pillarSurf(v => wsFn(side < 0 ? 0 : 1, v), v => wFront(1, v), m.paint, 0.002, side));
        bodyGroup.add(pillarSurf(v => wFront(0, v), v => wRear(1, v), m.glossBlack, 0.002, side));
        bodyGroup.add(pillarSurf(v => rwFn(side < 0 ? 0 : 1, v), v => wRear(0, v), m.paint, 0.003, side, 12));
      }

      // 车窗下沿细镀铬窗线（贴腰线外棱一根连续细条，上沿仅细黑胶条）
      if (cfg.chromeWindow) {
        const rail = [];
        const xStartRail = wRear(0, 0)[0] - 0.02, xEndRail = wFront(1, 0)[0] + 0.04;
        for (let i = 0; i <= 40; i++) {
          const x = lerp(xStartRail, xEndRail, i / 40);
          rail.push([x, S.belt(x) + 0.008, side * (S.sideZ(x, 1) + 0.005)]);
        }
        bodyGroup.add(tube(rail, 0.0065, m.chrome, 48));
      }
      void chromeRailPtsBySide;
    }

    /* 6. 前脸与车尾细节 */
    buildFrontFascia(key, cfg, S, m, bodyGroup);
    buildRearFascia(key, cfg, S, m, bodyGroup);

    if (key === 'l9' || key === 'deepal_l06') {
      const lidar = new T.Group();
      const lidarSh = new T.Shape(); lidarSh.moveTo(-0.062, -0.115); lidarSh.lineTo(-0.062, 0.115); lidarSh.quadraticCurveTo(-0.062, 0.122, -0.052, 0.122); lidarSh.lineTo(0.052, 0.122); lidarSh.quadraticCurveTo(0.062, 0.122, 0.062, 0.115); lidarSh.lineTo(0.062, -0.115); lidarSh.quadraticCurveTo(0.062, -0.122, 0.052, -0.122); lidarSh.lineTo(-0.052, -0.122); lidarSh.quadraticCurveTo(-0.062, -0.122, -0.062, -0.115);
      const lg = new T.ExtrudeGeometry(lidarSh, { depth: 0.13, bevelEnabled: false }); lg.rotateY(Math.PI / 2); lg.translate(-0.065, 0, 0);
      // 简化：直接用干净圆角盒（Z 宽 0.22，Y 高 0.05，X 厚 0.13）
      const boxG = new T.BoxGeometry(0.13, 0.048, 0.22);
      const body = new T.Mesh(boxG, m.mattePlastic); body.position.set(0, 0.026, 0); lidar.add(body);
      const gl = new T.Mesh(new T.BoxGeometry(0.012, 0.030, 0.19), m.glass); gl.position.set(0.066, 0.026, 0); lidar.add(gl);
      const xL = cfg.roofFrontX - 0.05;
      lidar.position.set(xL, S.roofYAt(xL, 0) - 0.002, 0); bodyGroup.add(lidar);
    }

    /* 7. 车牌（前牌 v=0.50 独立净空，不压格栅与灯） */
    const vPlateF = key === 'l9' ? 0.46 : key === 'panamera' ? 0.53 : 0.50;
    const plateFront = CP.makePlate(cfg.plateText, cfg.plateKind, m);
    plateFront.rotation.y = Math.PI / 2;
    const pf = S.frontSurf(0, vPlateF);
    plateFront.position.set(pf[0] + 0.012, pf[1], 0); bodyGroup.add(plateFront);

    const plateRear = CP.makePlate(cfg.plateText, cfg.plateKind, m);
    plateRear.rotation.y = -Math.PI / 2;
    const pr = S.rearSurf(0, 0.62);
    plateRear.position.set(pr[0] - 0.012, pr[1], 0); bodyGroup.add(plateRear);

    /* 8. 精车轮毂 */
    const wheels = [];
    for (const side of [1, -1]) {
      for (const cx of [cfg.rx, cfg.fx]) {
        const wz = S.halfW(cx) - cfg.tireW / 2 - 0.002;
        const wg = CP.buildWheel({ r: cfg.wheelR, w: cfg.tireW, style: cfg.wheelStyle, caliperMat }, m);
        wg.position.set(cx, cfg.wheelR, side * wz);
        if (side < 0) wg.rotation.y = Math.PI;
        g.add(wg); wheels.push(wg);
      }
    }
    g.add(P.contactShadow(2.3, cfg.W * 1.05, 0.22, 0, 0, 0.012));

    g.userData = {
      bodyGroup, wheels, key,
      wheelSpec: { fx: cfg.fx, rx: cfg.rx, r: cfg.wheelR, w: cfg.tireW, z: S.halfW(cfg.fx) - cfg.tireW / 2 - 0.002 },
      spin(a) { wheels.forEach(w => { w.rotation.z = a; }); },
      setPlate(t) { plateFront.userData.setText(t); plateRear.userData.setText(t); }
    };
    return g;
  }

  global.PrecisionCars = {
    PROFILES,
    keys: ['han_ev', 'l9', 'panamera', 'deepal_l06', 'ct5', 'commute'],
    build(modelKey, opts) { return buildCarModel(modelKey, opts); }
  };
})(window);
