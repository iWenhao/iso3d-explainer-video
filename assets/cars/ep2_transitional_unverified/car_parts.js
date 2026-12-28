/* car_parts.js — 汽车钣金分件精修基础库（纯代码 PBR，无位图贴图、无扫掠整皮车壳）
 * 局部坐标约定：+X 为车头方向，+Y 向上，+Z 为车身左侧（镜像生成右侧），地面为 y=0。
 * 核心方法：
 *  - surfPatch：参数域四边形覆盖件曲面（独立机盖/车顶/翼子板/侧围段），有限差分平滑法线；
 *    相邻独立覆盖件共享边界但不共享法线 => 边界处自然形成真实冲压腰肩硬棱与板件分缝。
 *  - 轮拱在侧围下边界沿正圆弧收边 + 独立黑色轮拱内衬筒 + 立体轮眉包边环，轮子外侧与轮眉齐平。
 */
(function (global) {
  const T = global.THREE;
  const P = global.PrecisionParts;
  const CP = (global.PrecisionCarParts = {});

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  CP.lerp = lerp; CP.clamp = clamp;

  // 单调三次 Hermite 插值（Fritsch-Carlson 防过冲），用于轮廓标高/半宽曲线
  CP.spline = function (pts, x) {
    if (x <= pts[0][0]) return pts[0][1];
    const last = pts[pts.length - 1];
    if (x >= last[0]) return last[1];
    const n = pts.length;
    let i = 0;
    while (i < n - 2 && x > pts[i + 1][0]) i++;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const d = [], m = [];
    for (let k = 0; k < n - 1; k++) d.push((ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]));
    m.push(d[0]);
    for (let k = 1; k < n - 1; k++) m.push(d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2);
    m.push(d[n - 2]);
    for (let k = 0; k < n - 1; k++) {
      if (Math.abs(d[k]) < 1e-9) { m[k] = 0; m[k + 1] = 0; continue; }
      const a = m[k] / d[k], b = m[k + 1] / d[k], s = a * a + b * b;
      if (s > 9) { const t = 3 / Math.sqrt(s); m[k] = t * a * d[k]; m[k + 1] = t * b * d[k]; }
    }
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };

  // 生成参数化曲面网格：fn(u, v) 返回 [x, y, z]（u∈[0,1] 沿 X，v∈[0,1] 沿 Z/高度），segU, segV
  // smoothNormals=false 或分段独立调用时可保持锐棱；forceDir 传 [nx,ny,nz] 可统一法线朝向
  CP.surfPatch = function (fn, segU, segV, mat, opts) {
    opts = opts || {};
    segU = segU || 40; segV = segV || 20;
    const pos = [], idx = [], uv = [];
    const eps = 1e-3;
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const p = fn(u, v);
        pos.push(p[0], p[1], p[2]); uv.push(u, v);
      }
    }
    for (let i = 0; i < segU; i++) for (let j = 0; j < segV; j++) {
      const a = i * (segV + 1) + j, b = a + segV + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    // 有限差分法线并显式定向（避免 indices 绕序随 v 反向时法线翻内）
    const nrm = new Float32Array(pos.length);
    const du = new T.Vector3(), dv = new T.Vector3(), n = new T.Vector3(), p0 = new T.Vector3(), pa = new T.Vector3(), pb = new T.Vector3();
    for (let i = 0; i <= segU; i++) for (let j = 0; j <= segV; j++) {
      const k = (i * (segV + 1) + j) * 3;
      p0.set(pos[k], pos[k + 1], pos[k + 2]);
      const u = i / segU, v = j / segV;
      const uA = Math.max(0, u - eps), uB = Math.min(1, u + eps), vA = Math.max(0, v - eps), vB = Math.min(1, v + eps);
      const qA = fn(uA, v), qB = fn(uB, v), qC = fn(u, vA), qD = fn(u, vB);
      du.set(qB[0] - qA[0], qB[1] - qA[1], qB[2] - qA[2]);
      dv.set(qD[0] - qC[0], qD[1] - qC[1], qD[2] - qC[2]);
      n.crossVectors(du, dv);
      if (n.lengthSq() < 1e-10) {
        // 退化边界行（如三角形面片顶点）：向内部微偏移采样避免零法线发黑
        const uu = clamp(u, 0.06, 0.94), vv = clamp(v, 0.06, 0.94);
        const a1 = fn(Math.max(0, uu - 0.04), vv), a2 = fn(Math.min(1, uu + 0.04), vv);
        const b1 = fn(uu, Math.max(0, vv - 0.04)), b2 = fn(uu, Math.min(1, vv + 0.04));
        du.set(a2[0] - a1[0], a2[1] - a1[1], a2[2] - a1[2]);
        dv.set(b2[0] - b1[0], b2[1] - b1[1], b2[2] - b1[2]);
        n.crossVectors(du, dv);
      }
      n.normalize();
      nrm[k] = n.x; nrm[k + 1] = n.y; nrm[k + 2] = n.z;
    }
    geo.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    if (opts.outDir) {
      const ox = opts.outDir[0], oy = opts.outDir[1], oz = opts.outDir[2];
      let dotSum = 0;
      for (let k = 0; k < nrm.length; k += 3) dotSum += nrm[k] * ox + nrm[k + 1] * oy + nrm[k + 2] * oz;
      if (dotSum < 0) {
        for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
        geo.setIndex(idx);
        for (let k = 0; k < nrm.length; k++) nrm[k] = -nrm[k];
        geo.attributes.normal.needsUpdate = true;
      }
    } else if (opts.forceOutDir) {
      const c = opts.center || new T.Vector3(0, 0, 0);
      let dotSum = 0;
      for (let k = 0; k < pos.length; k += 3) dotSum += nrm[k] * (pos[k] - c.x) + nrm[k + 1] * (pos[k + 1] - c.y) + nrm[k + 2] * (pos[k + 2] - c.z);
      if (dotSum < 0) {
        for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
        geo.setIndex(idx);
        for (let k = 0; k < nrm.length; k++) nrm[k] = -nrm[k];
        geo.attributes.normal.needsUpdate = true;
      }
    }
    const m = new T.Mesh(geo, mat);
    m.castShadow = opts.cast !== false; m.receiveShadow = true;
    return m;
  };

  // 左右镜像（含索引绕序翻转，法线重新计算并保持几何一致）
  CP.mirrorZ = function (obj) {
    const c = obj.clone(true);
    c.traverse(o => {
      if (!o.isMesh) return;
      o.geometry = o.geometry.clone();
      const pa = o.geometry.attributes.position, na = o.geometry.attributes.normal;
      for (let i = 0; i < pa.count; i++) {
        pa.setZ(i, -pa.getZ(i));
        if (na) na.setZ(i, -na.getZ(i));
      }
      pa.needsUpdate = true; if (na) na.needsUpdate = true;
      if (o.geometry.index) {
        const ix = o.geometry.index.array;
        for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
        o.geometry.index.needsUpdate = true;
      } else {
        // 非索引几何交换顶点 1/2
        for (const key of Object.keys(o.geometry.attributes)) {
          const at = o.geometry.attributes[key];
          for (let i = 0; i < at.count; i += 3) for (let d = 0; d < at.itemSize; d++) {
            const a = i * at.itemSize + d, b = (i + 1) * at.itemSize + d;
            const tmp = at.array[a]; at.array[a] = at.array[b]; at.array[b] = tmp;
          }
          at.needsUpdate = true;
        }
      }
      o.castShadow = true; o.receiveShadow = true;
    });
    return c;
  };

  // 两点或多点折线/样条圆管（镀铬饰条、窗框亮条、LED 发光灯带、密封胶条、门缝暗线）
  CP.tube = function (pts, r, mat, opts) {
    opts = opts || {};
    const vecs = pts.map(p => Array.isArray(p) ? new T.Vector3(p[0], p[1], p[2]) : p.clone());
    const curve = new T.CatmullRomCurve3(vecs, !!opts.closed, opts.curveType || 'centripetal');
    const geo = new T.TubeGeometry(curve, opts.seg || Math.max(24, vecs.length * 12), r, opts.radialSeg || 12, !!opts.closed);
    if (opts.flatScale) geo.scale(1, 1, 1); // 保留圆截面为主；扁带用 ribbon
    const m = new T.Mesh(geo, mat);
    m.castShadow = opts.cast !== false; m.receiveShadow = true;
    return m;
  };

  // 扁平发光/镀铬灯带（沿路径向 given normal 方向拓宽为扁带，用于 LED 灯眉与贯穿灯带）
  CP.ribbon = function (pts, width, normalHint, mat, opts) {
    opts = opts || {};
    const vecs = pts.map(p => new T.Vector3(p[0], p[1], p[2]));
    const curve = new T.CatmullRomCurve3(vecs, false, 'centripetal');
    const N = opts.seg || 64;
    const fn = (u, v) => {
      const p = curve.getPoint(u), tg = curve.getTangent(u).normalize();
      const nh = Array.isArray(normalHint) ? new T.Vector3(normalHint[0], normalHint[1], normalHint[2]) : normalHint;
      const side = new T.Vector3().crossVectors(tg, nh).normalize();
      const off = (v - 0.5) * width;
      return [p.x + side.x * off, p.y + side.y * off, p.z + side.z * off];
    };
    const m = CP.surfPatch(fn, N, 2, mat, { forceOutDir: true, center: curve.getPoint(0.5) });
    m.material.side = T.DoubleSide;
    return m;
  };

  // 圆角矩形 2D Shape（支持倒角矩形、梯形、椭圆参数化）
  CP.roundRectShape = function (w, h, r, taperX) {
    const s = new T.Shape();
    const hw = w / 2, hh = h / 2, tr = taperX || 0;
    // 顶部宽 w-2*taperX，底部宽 w（taperX>0 为上窄下宽梯形，如盾形/梯形格栅）
    const x0 = -hw, x1 = hw, xt0 = -hw + tr, xt1 = hw - tr;
    s.moveTo(x0 + r, -hh);
    s.lineTo(x1 - r, -hh); s.quadraticCurveTo(x1, -hh, x1 - r * 0.3, -hh + r);
    s.lineTo(xt1, hh - r); s.quadraticCurveTo(xt1, hh, xt1 - r, hh);
    s.lineTo(xt0 + r, hh); s.quadraticCurveTo(xt0, hh, xt0, hh - r);
    s.lineTo(x0 + r * 0.3, -hh + r); s.quadraticCurveTo(x0, -hh, x0 + r, -hh);
    return s;
  };

  // 挤出带厚度 3D 件（放在 XY 平面，沿 Z 拉伸；可旋转摆到任意朝向）
  CP.extrude = function (shape, depth, mat, bevel) {
    const b = bevel === undefined ? 0.012 : bevel;
    const geo = new T.ExtrudeGeometry(shape, { depth: Math.max(0.002, depth - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 32 });
    geo.translate(0, 0, -(depth - 2 * b) / 2);
    const m = new T.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  // 圆弧轮眉包边环（贴在侧围外表面，覆盖 wheelCenter 上方圆弧）
  CP.archLip = function (cx, cy, r, zPos, tubeR, mat, spanRad, startAngle) {
    const pts = [];
    const a0 = startAngle !== undefined ? startAngle : -0.16 * Math.PI; // 从略低于水平线下一点起
    const a1 = startAngle !== undefined ? startAngle + spanRad : Math.PI * 1.16;
    const N = 48;
    for (let i = 0; i <= N; i++) {
      const a = lerp(a0, a1, i / N);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, zPos]);
    }
    return CP.tube(pts, tubeR, mat, { seg: 72 });
  };

  // 轮拱内衬黑腔半筒（半剖沿 +Z 外侧开口，挡泥板内衬）
  CP.archLiner = function (cx, cy, r, zInner, width, mat) {
    // 沿 Y 轴旋转的半圆筒：角度覆盖上半部（+Z 为车外侧）
    const geo = new T.CylinderGeometry(r, r, width, 40, 1, true, Math.PI * 0.5 - Math.PI * 0.58, Math.PI * 1.16);
    // CylinderGeometry theta: x = r*sin(theta), z = r*cos(theta)。theta=0 对应 +Z。
    const g2 = new T.CylinderGeometry(r, r, width, 40, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
    // 旋转使其轴向沿 Z
    g2.rotateX(Math.PI / 2);
    const m = new T.Mesh(g2, mat);
    m.position.set(cx, cy, zInner);
    m.material.side = T.DoubleSide;
    m.receiveShadow = true;
    return m;
  };

  // 精车多辐轮毂（低扁平比弧形胎肩轮胎 + 双色轮毂 + 镂空辐条间隙 + 制动盘 + 卡钳）
  // 局部：轮轴沿 Z 轴，轮心在原点，外侧朝 +Z（右轮镜像生成）
  CP.buildWheel = function (opts, mats) {
    const R = opts.r || 0.38, W = opts.w || 0.30, rimR = R * (opts.rimRatio || 0.68);
    const style = opts.style || 'multi'; // multi / blade / sport / suv
    const g = new T.Group();

    // 轮胎：LatheGeometry 车削真实圆肩截面（横截面绕 Y 轴旋转，再 rotateX 让轴对齐 Z）
    const prof = [
      [rimR * 0.98, -W / 2], [rimR + (R - rimR) * 0.32, -W / 2 - 0.004],
      [R * 0.94, -W / 2 + 0.012], [R * 0.985, -W / 2 + 0.038], [R, -W * 0.24],
      [R, W * 0.24], [R * 0.985, W / 2 - 0.038], [R * 0.94, W / 2 - 0.012],
      [rimR + (R - rimR) * 0.32, W / 2 + 0.004], [rimR * 0.98, W / 2],
      [rimR * 0.96, 0], [rimR * 0.98, -W / 2]
    ];
    const tireGeo = new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), 72);
    tireGeo.rotateX(Math.PI / 2);
    const tire = new T.Mesh(tireGeo, mats.tire);
    tire.castShadow = true; tire.receiveShadow = true; g.add(tire);

    // 深色轮毂内桶（在辐条缝隙中透出深腔，不能是实心银盘）
    const barrelGeo = new T.CylinderGeometry(rimR * 0.97, rimR * 0.97, W * 0.86, 56, 1, true);
    barrelGeo.rotateX(Math.PI / 2);
    g.add(new T.Mesh(barrelGeo, mats.darkMetal));
    // 内底深色盘
    const backGeo = new T.CircleGeometry(rimR * 0.96, 48); backGeo.translate(0, 0, W * 0.16);
    g.add(new T.Mesh(backGeo, mats.darkMetal));

    // 刹车盘 + 打孔制动盘圈 + 卡钳（固定不随轮自转可单独加，这里做在轮内视觉足够）
    const discGeo = new T.CylinderGeometry(rimR * 0.74, rimR * 0.74, 0.026, 48);
    discGeo.rotateX(Math.PI / 2); discGeo.translate(0, 0, W * 0.2);
    g.add(new T.Mesh(discGeo, mats.brakeDisc));
    const caliper = new T.Mesh(new T.BoxGeometry(rimR * 0.36, rimR * 0.56, 0.07), opts.caliperMat || mats.darkMetal);
    caliper.position.set(-rimR * 0.52, rimR * 0.12, W * 0.24);
    caliper.rotation.z = 0.35;
    g.add(caliper);

    // 轮毂外圈机加工亮唇
    const lip = new T.Mesh(new T.TorusGeometry(rimR * 0.97, 0.014, 12, 64), mats.rimFace);
    lip.position.z = W / 2 - 0.012; g.add(lip);

    // 辐条（ExtrudeGeometry 楔形辐条，带倒角，辐条间留真镂空）
    const spokes = style === 'blade' ? 5 : (style === 'sport' ? 5 : (style === 'suv' ? 7 : 6));
    const faceZ = W / 2 - 0.028;
    const makeSpoke = (angle, offsetAngle) => {
      const r0 = rimR * 0.20, r1 = rimR * 0.95;
      const w0 = rimR * (style === 'blade' ? 0.16 : 0.075), w1 = rimR * (style === 'blade' ? 0.24 : 0.095);
      const sh = new T.Shape();
      sh.moveTo(-w0, r0); sh.lineTo(w0, r0); sh.lineTo(w1, r1); sh.lineTo(-w1, r1); sh.closePath();
      const geo = new T.ExtrudeGeometry(sh, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 });
      geo.translate(0, 0, faceZ - 0.016);
      if (style === 'blade') { // 刀锋扭转辐条
        geo.rotateZ(0.22);
      }
      const m = new T.Mesh(geo, mats.rimFace);
      m.rotation.z = angle; m.castShadow = true;
      g.add(m);
      if (style === 'multi' || style === 'sport') {
        // 双五辐/多辐：再平行补一根细辐形成双辐
        const sh2 = sh.clone();
        const geo2 = new T.ExtrudeGeometry(sh2, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 });
        geo2.translate(0, 0, faceZ - 0.016);
        const m2 = new T.Mesh(geo2, mats.rimFace);
        m2.rotation.z = angle + (style === 'sport' ? 0.16 : 0.22);
        m2.position.z = -0.004;
        g.add(m2);
      }
    };
    for (let i = 0; i < spokes; i++) makeSpoke(i * Math.PI * 2 / spokes, 0);

    // 中心毂盖 + 徽标圈 + 5 颗螺母
    const hub = new T.Mesh(new T.CylinderGeometry(rimR * 0.24, rimR * 0.25, 0.05, 36), mats.rimFace);
    hub.rotation.x = Math.PI / 2; hub.position.z = faceZ + 0.01; g.add(hub);
    const cap = new T.Mesh(new T.CylinderGeometry(rimR * 0.13, rimR * 0.13, 0.012, 32), mats.emblem);
    cap.rotation.x = Math.PI / 2; cap.position.z = faceZ + 0.036; g.add(cap);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const nut = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.018, 8), mats.darkMetal);
      nut.rotation.x = Math.PI / 2;
      nut.position.set(Math.cos(a) * rimR * 0.19, Math.sin(a) * rimR * 0.19, faceZ + 0.032);
      g.add(nut);
    }
    return g;
  };

  // 材质库：PBR 金属清漆 + 玻璃 + 橡胶 + 镀铬 + 哑光塑料 + 发光 LED
  CP.makeCarMats = function (paintHex, envTex, opts) {
    opts = opts || {};
    const env = envTex || null;
    const paint = new T.MeshPhysicalMaterial({
      color: paintHex, metalness: opts.metalness !== undefined ? opts.metalness : 0.55,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.26,
      clearcoat: 1.0, clearcoatRoughness: 0.07, envMap: env, envMapIntensity: 1.25,
      side: T.DoubleSide
    });
    return {
      paint,
      glass: new T.MeshPhysicalMaterial({ color: 0x141e2a, metalness: 0.12, roughness: 0.09, clearcoat: 0.55, clearcoatRoughness: 0.10, envMap: env, envMapIntensity: 0.55, side: T.DoubleSide }),
      lampGlass: new T.MeshPhysicalMaterial({ color: 0xcfe8ff, metalness: 0.05, roughness: 0.06, transparent: true, opacity: 0.22, clearcoat: 1, envMap: env, depthWrite: false, side: T.DoubleSide }),
      trimBlack: new T.MeshStandardMaterial({ color: 0x161b22, roughness: 0.34, metalness: 0.45, envMap: env, envMapIntensity: 0.9, side: T.DoubleSide }),
      glossBlack: new T.MeshPhysicalMaterial({ color: 0x0e1319, roughness: 0.18, metalness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.1, envMap: env, side: T.DoubleSide }),
      mattePlastic: new T.MeshStandardMaterial({ color: 0x232a33, roughness: 0.78, metalness: 0.06, envMap: env, envMapIntensity: 0.5, side: T.DoubleSide }),
      tire: new T.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.86, metalness: 0.02, envMap: env, envMapIntensity: 0.3 }),
      chrome: new T.MeshStandardMaterial({ color: 0xf5f8fc, roughness: 0.12, metalness: 0.96, envMap: env, envMapIntensity: 1.4 }),
      satinChrome: new T.MeshStandardMaterial({ color: 0xd5dde6, roughness: 0.28, metalness: 0.85, envMap: env, envMapIntensity: 1.1 }),
      rimFace: new T.MeshStandardMaterial({ color: 0xa8b2be, roughness: 0.22, metalness: 0.85, envMap: env, envMapIntensity: 1.2 }),
      darkMetal: new T.MeshStandardMaterial({ color: 0x3a424d, roughness: 0.36, metalness: 0.8, envMap: env, envMapIntensity: 1.0 }),
      brakeDisc: new T.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.38, metalness: 0.88, envMap: env }),
      emblem: new T.MeshStandardMaterial({ color: 0x111820, roughness: 0.2, metalness: 0.7, envMap: env }),
      lampBlack: new T.MeshPhysicalMaterial({ color: 0x10151d, roughness: 0.25, metalness: 0.25, clearcoat: 0.8, envMap: env, envMapIntensity: 0.5, side: T.DoubleSide }),
      ledWhite: new T.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0xe6f6ff, emissiveIntensity: 1.35, roughness: 0.2 }),
      ledAmber: new T.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9d1c, emissiveIntensity: 0.7, roughness: 0.2 }),
      tailRed: new T.MeshStandardMaterial({ color: 0xc91f1c, emissive: 0xd92420, emissiveIntensity: 0.65, roughness: 0.22, metalness: 0.2 }),
      tailDark: new T.MeshPhysicalMaterial({ color: 0x3a0c0e, roughness: 0.2, metalness: 0.3, clearcoat: 1, envMap: env }),
      interiorDark: new T.MeshStandardMaterial({ color: 0x121820, roughness: 0.9, metalness: 0.05 })
    };
  };

  // 车牌：内凹黑框 + 绿牌/蓝牌渐变面 + 精确文字纹理（程序化 canvas，非外部位图）
  CP.makePlate = function (text, kind, mats) {
    const group = new T.Group();
    // 牌照框
    const frame = CP.extrude(CP.roundRectShape(0.56, 0.185, 0.018), 0.024, mats.trimBlack, 0.004);
    group.add(frame);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 168;
    const ctx = cv.getContext('2d');
    const grd = ctx.createLinearGradient(0, 0, 0, 168);
    if (kind === 'green') { grd.addColorStop(0, '#eefaf3'); grd.addColorStop(0.42, '#d6f3e4'); grd.addColorStop(0.43, '#8be0b5'); grd.addColorStop(1, '#5fd39b'); }
    else if (kind === 'blue') { grd.addColorStop(0, '#1e5bc6'); grd.addColorStop(1, '#16469c'); }
    else { grd.addColorStop(0, '#f4f6f8'); grd.addColorStop(1, '#dfe5eb'); }
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 512, 168);
    ctx.strokeStyle = kind === 'blue' ? 'rgba(255,255,255,.7)' : 'rgba(20,80,60,.35)'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, 496, 152);
    ctx.fillStyle = kind === 'blue' || kind === 'dark' ? '#ffffff' : '#0c3b2c';
    const fs = text.length >= 4 ? 84 : 96;
    ctx.font = `700 ${fs}px "Microsoft YaHei",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 88);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const faceMat = new T.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.05 });
    const face = new T.Mesh(new T.PlaneGeometry(0.525, 0.168), faceMat);
    face.position.z = 0.014; group.add(face);
    group.userData.setText = (t) => {
      const k = kind === 'blue' ? 'blue' : (kind === 'dark' ? 'dark' : 'green');
      ctx.fillStyle = k === 'green' ? '#0c3b2c' : '#ffffff';
      ctx.font = `700 ${t.length >= 4 ? 84 : 96}px "Microsoft YaHei",sans-serif`;
      ctx.clearRect(0, 0, 512, 168);
      ctx.fillStyle = grd; ctx.fillRect(0, 0, 512, 168);
      ctx.strokeStyle = k === 'blue' ? 'rgba(255,255,255,.7)' : 'rgba(20,80,60,.35)'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, 496, 152);
      ctx.fillStyle = k === 'blue' ? '#ffffff' : '#0c3b2c';
      ctx.font = `700 ${t.length >= 4 ? 84 : 96}px "Microsoft YaHei",sans-serif`;
      ctx.fillText(t, 256, 88);
      tex.needsUpdate = true;
    };
    return group;
  };
})(window);
