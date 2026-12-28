/* v2_car_models_v7 */
/* 参数化曲面放样整车 v7（圆润家用大 SUV / 快背轿跑，告别 2D 挤出方盒与大 G 硬派盒）：
 * 1) 横截面用「左右镜像闭环 Catmull-Rom」采样，对称面处切线严格水平，引擎盖与车顶无中脊折线。
 * 2) 车身 + 前后圆角端盖连续放样（记录全部真实生成环，samplePt 直接插值真实网格环，端盖上也能精确取点）。
 * 3) 车窗 patch 支持 j0/j1 随 x 比例变化的函数 → 后窗水滴形收角、窗角圆润内缩；全部贴在舱体曲面上。
 * 4) 前脸/尾部灯、牌照、进气口与翼子板大灯用 Raycaster 射线投射到车皮真实表面并对齐法线，不浮空不埋没。
 * 5) 金属清漆（MeshPhysicalMaterial clearcoat）+ 独立 PMREM 软箱环境贴图（只赋给车身材质，不影响全局场景）。
 * carType: 'l9' 理想 L 系（星环灯、瞭望塔激光雷达、三块侧窗、圆润同色轮眉、无行李架、绿牌）
 *          'suv' 通用现代圆润 SUV（细贯穿灯、低伏行李架、绿/蓝牌）
 *          'pana' 帕拉梅拉（快背溜背、翼子板隆起高于机盖、水滴四点圆球大灯、细贯穿尾灯、成对四出排气、蓝牌）
 */
function carBodyShape(type) { return null; }

function carLoftInterp(ctrl, x) {
  const n = ctrl.length;
  if (x <= ctrl[0].x) return Object.assign({}, ctrl[0]);
  if (x >= ctrl[n - 1].x) return Object.assign({}, ctrl[n - 1]);
  let i = 0;
  while (i < n - 2 && x > ctrl[i + 1].x) i++;
  const x0 = ctrl[i].x, x1 = ctrl[i + 1].x, h = x1 - x0, u = (x - x0) / h;
  const h00 = 2 * u * u * u - 3 * u * u + 1, h10 = u * u * u - 2 * u * u + u;
  const h01 = -2 * u * u * u + 3 * u * u, h11 = u * u * u - u * u;
  const slopeAt = (k, j) => {
    const a = ctrl[Math.max(0, j - 1)], b = ctrl[Math.min(n - 1, j + 1)];
    return (b[k] - a[k]) / (b.x - a.x || 1);
  };
  const out = { x };
  for (const k of Object.keys(ctrl[i])) {
    if (k === 'x') continue;
    out[k] = h00 * ctrl[i][k] + h10 * h * slopeAt(k, i) + h01 * ctrl[i + 1][k] + h11 * h * slopeAt(k, i + 1);
  }
  return out;
}

/* 右半控制点 [z,y]（首点 z=0 底心，末点 z=0 顶心）→ 镜像合成 2m 控制点闭环曲线，均匀按控制段取点 */
function carLoftRing(ctrlPtZY, sps) {
  const m = ctrlPtZY.length - 1, full = [];
  for (let i = 0; i <= m; i++) full.push(new THREE.Vector3(ctrlPtZY[i][0], ctrlPtZY[i][1], 0));
  for (let i = m - 1; i >= 1; i--) full.push(new THREE.Vector3(-ctrlPtZY[i][0], ctrlPtZY[i][1], 0));
  const curve = new THREE.CatmullRomCurve3(full, true, 'catmullrom', 0.5);
  const N = 2 * m * sps, ring = new Array(N);
  for (let j = 0; j < N; j++) {
    const p = curve.getPoint(j / N);
    ring[j] = [p.x, p.y];
  }
  return ring;
}

function carSmoothMax(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

/* 放样成网格；两端加半球圆角封口环（scale=sin(phi), axial=cos(phi)，圆边圆鼻而非方切菜刀面） */
function carLoftBuild(xs, paramFn, ringFn, opt = {}) {
  const capF = opt.capF === undefined ? 0.07 : opt.capF, capR = opt.capR === undefined ? 0.07 : opt.capR;
  const capSteps = 6, cols = ringFn(paramFn(xs[0])).length;
  const ringMeanY = (ring) => { let s = 0; for (const p of ring) s += p[1]; return s / ring.length; };
  const scaleRing = (ring, s, cy) => ring.map(p => [p[0] * s, cy + (p[1] - cy) * s]);
  const rows = [];
  const r0 = xs[0], r1 = xs[xs.length - 1];
  const ringFirst = ringFn(paramFn(r0)), ringLast = ringFn(paramFn(r1));
  const cyFirst = ringMeanY(ringFirst), cyLast = ringMeanY(ringLast);
  for (let k = 0; k <= capSteps - 1; k++) {
    const phi = (k / capSteps) * Math.PI * 0.5;
    if (k === 0) rows.push({ x: r0 - capR, center: [0, cyFirst] });
    else rows.push({ x: r0 - capR * Math.cos(phi), ring: scaleRing(ringFirst, Math.sin(phi), cyFirst) });
  }
  for (const x of xs) rows.push({ x, ring: ringFn(paramFn(x)) });
  for (let k = capSteps - 1; k >= 0; k--) {
    const phi = (k / capSteps) * Math.PI * 0.5;
    if (k === 0) rows.push({ x: r1 + capF, center: [0, cyLast] });
    else rows.push({ x: r1 + capF * Math.cos(phi), ring: scaleRing(ringLast, Math.sin(phi), cyLast) });
  }

  const pos = [], idx = [], rowStart = [], rowIsCenter = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    rowStart.push(pos.length / 3);
    rowIsCenter.push(!!row.center);
    if (row.center) pos.push(row.x, row.center[1], row.center[0]);
    else for (let c = 0; c < cols; c++) pos.push(row.x, row.ring[c][1], row.ring[c][0]);
  }
  for (let r = 0; r < rows.length - 1; r++) {
    const aS = rowStart[r], bS = rowStart[r + 1], aIsC = rowIsCenter[r], bIsC = rowIsCenter[r + 1];
    if (!aIsC && !bIsC) {
      for (let c = 0; c < cols; c++) {
        const c1 = (c + 1) % cols, a = aS + c, b = aS + c1, d = bS + c, e = bS + c1;
        idx.push(a, d, b, b, d, e);
      }
    } else if (aIsC) {
      for (let c = 0; c < cols; c++) idx.push(aS, bS + (c + 1) % cols, bS + c);
    } else {
      for (let c = 0; c < cols; c++) idx.push(bS, aS + c, aS + (c + 1) % cols);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  // 法线朝外自动校验
  let midR = Math.floor(rows.length / 2);
  while (rowIsCenter[midR] && midR < rows.length - 1) midR++;
  const nA = geo.attributes.normal; let dot = 0;
  if (!rowIsCenter[midR]) {
    for (let c = 0; c < cols; c += 4) {
      const vi = rowStart[midR] + c;
      dot += nA.getY(vi) * (pos[vi * 3 + 1] - cyFirst) + nA.getZ(vi) * pos[vi * 3 + 2];
    }
  }
  if (dot < 0) {
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.setIndex(idx); geo.computeVertexNormals();
  }

  const solidRows = rows.filter(r => r.ring).map(r => ({ x: r.x, ring: r.ring }));
  let lastLo = 0;
  const samplePt = (x, j) => {
    const nRows = solidRows.length;
    if (x <= solidRows[0].x) { /* clamp below */ }
    else if (x >= solidRows[nRows - 1].x) { /* clamp above */ }
    let lo = lastLo;
    if (lo < 0 || lo >= nRows - 1 || solidRows[lo].x > x || (lo + 1 < nRows && solidRows[lo + 1].x < x)) {
      if (x <= solidRows[0].x) lo = 0;
      else if (x >= solidRows[nRows - 1].x) lo = nRows - 2;
      else {
        lo = 0; let hi = nRows - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (solidRows[m].x <= x) lo = m; else hi = m; }
      }
      lastLo = lo;
    }
    const a = solidRows[lo], b = solidRows[Math.min(nRows - 1, lo + 1)];
    const f = Math.max(0, Math.min(1, (x - a.x) / ((b.x - a.x) || 1)));
    const N = a.ring.length;
    const jj = ((j % N) + N) % N, j0 = Math.floor(jj) % N, j1 = (j0 + 1) % N, fj = jj - Math.floor(jj);
    const p00 = a.ring[j0], p01 = a.ring[j1], p10 = b.ring[j0], p11 = b.ring[j1];
    const zA = p00[0] + (p01[0] - p00[0]) * fj, yA = p00[1] + (p01[1] - p00[1]) * fj;
    const zB = p10[0] + (p11[0] - p10[0]) * fj, yB = p10[1] + (p11[1] - p10[1]) * fj;
    return [zA + (zB - zA) * f, yA + (yB - yA) * f];
  };
  return { geo, samplePt, cols };
}

/* 曲面贴皮 patch：j0, j1 可为数值或 (u)->j 函数；沿精确三维法向外推 offset */
function carLoftPatch(sampler, x0, x1, j0, j1, nx, nj, offset, mat, N, wrapJ) {
  const f0 = typeof j0 === 'function' ? j0 : () => j0, f1 = typeof j1 === 'function' ? j1 : () => j1;
  const pos = [], idx = [], rowW = nj + 1;
  const eps = 0.35;
  for (let ix = 0; ix <= nx; ix++) {
    const u = ix / nx, x = lerp(x0, x1, u), ja = f0(u), jb = f1(u);
    for (let ij = 0; ij <= nj; ij++) {
      const v = ij / nj;
      let j = lerp(ja, jb, v);
      const jw = ((j % N) + N) % N;
      const [z, y] = sampler(x, jw);
      const jIn = lerp(ja, jb, v);
      const [zN, yN] = sampler(x, jIn + eps), [zP, yP] = sampler(x, jIn - eps);
      const [zA, yA] = sampler(x - 0.01, jw), [zB, yB] = sampler(x + 0.01, jw);
      // 曲面偏导叉乘求三维外法线：Tx=(0.02, dy_dx, dz_dx), Tj=(0, dy_dj, dz_dj)
      const dydx = (yB - yA) / 0.02, dzdx = (zB - zA) / 0.02, dydj = (yN - yP), dzdj = (zN - zP);
      let nxv = dydx * dzdj - dzdx * dydj, nyv = -0.02 * dzdj, nzv = 0.02 * dydj;
      const nl = Math.hypot(nxv, nyv, nzv) || 1; nxv /= nl; nyv /= nl; nzv /= nl;
      pos.push(x + nxv * offset, y + nyv * offset, z + nzv * offset);
    }
  }
  for (let ix = 0; ix < nx; ix++) {
    for (let ij = 0; ij < nj; ij++) {
      const a = ix * rowW + ij, b = a + 1, c = a + rowW, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false; m.receiveShadow = false;
  return m;
}

/* 车身表面专用局部环境贴图（只挂车身材质 envMap，不改 scene.environment） */
function carEnvMap() {
  if (window.__carEnvMapTex) return window.__carEnvMapTex;
  try {
    const s = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ color: 0xd5dee8, side: THREE.BackSide }));
    s.add(dome);
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(55, 32), new THREE.MeshBasicMaterial({ color: 0x707d8c, side: THREE.DoubleSide }));
    gnd.rotation.x = -Math.PI / 2; gnd.position.y = -6; s.add(gnd);
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    [[0, 38, 0, 50, 50], [0, 18, -32, 54, 10], [0, 18, 32, 54, 10], [-32, 14, 0, 12, 26], [32, 14, 0, 12, 26]].forEach(([x, y, z, w, h]) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), white);
      p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p);
    });
    let r = null;
    try { if (typeof renderer !== 'undefined' && renderer && renderer.isWebGLRenderer) r = renderer; } catch (e) {}
    if (!r && window.__carPreviewRenderer) r = window.__carPreviewRenderer;
    if (!r) { window.__carOwnRenderer = window.__carOwnRenderer || new THREE.WebGLRenderer(); r = window.__carOwnRenderer; }
    const pm = new THREE.PMREMGenerator(r);
    const rt = pm.fromScene(s, 0.03);
    pm.dispose();
    window.__carEnvMapTex = rt.texture;
    return rt.texture;
  } catch (e) { return null; }
}

/* 射线贴面：把 group 放到车皮表面，local +z = 表面外法线，local +y 尽量朝世界上方（用于前脸/车尾竖直面零件） */
function rayPlaceFascia(targetMesh, fromPos, dir, group, push) {
  targetMesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(fromPos.clone(), dir.clone().normalize());
  const hits = rc.intersectObject(targetMesh, false);
  if (!hits.length) return false;
  const h = hits[0], n = h.face.normal.clone().transformDirection(targetMesh.matrixWorld).normalize();
  if (n.dot(dir) > 0) n.negate();
  const up = new THREE.Vector3(0, 1, 0);
  let xA = new THREE.Vector3().crossVectors(up, n);
  if (xA.lengthSq() < 1e-6) xA.set(1, 0, 0); else xA.normalize();
  const yA = new THREE.Vector3().crossVectors(n, xA).normalize();
  const m4 = new THREE.Matrix4().makeBasis(xA, yA, n);
  group.quaternion.setFromRotationMatrix(m4);
  group.position.copy(h.point).addScaledVector(n, push === undefined ? 0.008 : push);
  return true;
}

/* 水平/机盖面贴面：local +y = 表面外法线，local +x 沿车身前向（用于帕拉梅拉翼子板大灯、激光雷达等） */
function rayPlaceTop(targetMesh, fromPos, group, push) {
  targetMesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(fromPos.clone(), new THREE.Vector3(0, -1, 0));
  const hits = rc.intersectObject(targetMesh, false);
  if (!hits.length) return false;
  const h = hits[0], n = h.face.normal.clone().transformDirection(targetMesh.matrixWorld).normalize();
  if (n.y < 0) n.negate();
  const xf = new THREE.Vector3(1, 0, 0);
  const xA = xf.clone().addScaledVector(n, -xf.dot(n)).normalize();
  const zA = new THREE.Vector3().crossVectors(xA, n).normalize();
  const m4 = new THREE.Matrix4().makeBasis(xA, n, zA);
  group.quaternion.setFromRotationMatrix(m4);
  group.position.copy(h.point).addScaledVector(n, push === undefined ? 0.006 : push);
  return true;
}

function makeCarBody(color = K.white, o = {}) {
  const type = o.type || (o.suv ? 'suv' : 'suv');
  const pana = type === 'pana', l9 = type === 'l9';
  const bodyColor = (color === K.white || color === undefined) ? (pana ? 0xaeb9c6 : (l9 ? 0xb3c0ce : 0xc0cbd6)) : color;
  window.__carProtoCache = window.__carProtoCache || {};
  const key = type + '_' + bodyColor;
  let proto = window.__carProtoCache[key];
  if (!proto) { proto = buildCarBodyFresh(bodyColor, type); window.__carProtoCache[key] = proto; }
  const g = proto.clone();
  g.userData = Object.assign({}, proto.userData);
  const wheels = [];
  g.traverse(m => { if (m.userData && m.userData.isCarWheel) wheels.push(m); });
  wheels.sort((a, b) => (a.position.x - b.position.x) || (a.position.z - b.position.z));
  g.userData.wheels = wheels;
  g.userData.spin = function (t, v = 1) { wheels.forEach(w => w.userData.spin(t * v)); };
  return g;
}

function buildCarBodyFresh(bodyColor, type) {
  const g = new THREE.Group();
  const pana = type === 'pana', l9 = type === 'l9';
  const env = carEnvMap();
  const paintParams = { color: bodyColor, metalness: 0.38, roughness: 0.32, clearcoat: 0.85, clearcoatRoughness: 0.12 };
  const paint = THREE.MeshPhysicalMaterial ? new THREE.MeshPhysicalMaterial(Object.assign({ side: THREE.DoubleSide }, paintParams)) : mSatin(bodyColor, { shininess: 60 });
  if (env && paint.isMeshPhysicalMaterial) { paint.envMap = env; paint.envMapIntensity = 0.65; }
  const glassParams = { color: 0x1d2733, metalness: 0.18, roughness: 0.10, clearcoat: 1.0, clearcoatRoughness: 0.05, side: THREE.DoubleSide };
  const glass = THREE.MeshPhysicalMaterial ? new THREE.MeshPhysicalMaterial(glassParams) : mGlass(0x222d39);
  if (env && glass.isMeshPhysicalMaterial) { glass.envMap = env; glass.envMapIntensity = 0.9; }
  const trimMat = mCol(0x222a33), metalTrim = mMetal(0xdde5ee, { shininess: 85 });
  const DARK = 0x313b46, BLACK = 0x1f2730;

  const wheelR = pana ? 0.355 : 0.37, wheelW = 0.31, wheelZ = pana ? 0.775 : 0.785;
  const fx = pana ? 1.40 : 1.42, rx = pana ? -1.39 : -1.42;
  const yb = pana ? 0.21 : 0.26, archR = pana ? 0.405 : 0.435;

  /* 轮拱切口：圆心 (xc, wheelR) 半径 archR，smoothMax 平滑衔接车身底沿，避免折角台阶 */
  const archLift = (x) => {
    let lift = 0;
    for (const xc of [rx, fx]) {
      const dx = x - xc;
      if (Math.abs(dx) < archR) lift = Math.max(lift, (wheelR + Math.sqrt(archR * archR - dx * dx)) - yb);
    }
    return lift;
  };

  /* ---------- 1. 车身主体放样 ---------- */
  // 参数说明：wB 底宽, wM 侧最大半宽, wS 肩线半宽, yS 肩线高度, wF 翼子板脊/机盖边半宽, yF 翼子板脊高, yC 机盖中心高
  const bStations = pana ? [
    { x: -2.36, wB: 0.70, wM: 0.80, wS: 0.79, yS: 0.84, wF: 0.64, yF: 0.87, yC: 0.87 },
    { x: -2.20, wB: 0.77, wM: 0.88, wS: 0.86, yS: 0.89, wF: 0.70, yF: 0.93, yC: 0.90 },
    { x: -1.85, wB: 0.81, wM: 0.935, wS: 0.89, yS: 0.91, wF: 0.73, yF: 0.95, yC: 0.90 },
    { x: -1.39, wB: 0.83, wM: 0.955, wS: 0.89, yS: 0.90, wF: 0.73, yF: 0.94, yC: 0.89 },
    { x: -0.80, wB: 0.83, wM: 0.93, wS: 0.86, yS: 0.86, wF: 0.71, yF: 0.90, yC: 0.87 },
    { x: 0.00, wB: 0.83, wM: 0.92, wS: 0.85, yS: 0.85, wF: 0.70, yF: 0.89, yC: 0.86 },
    { x: 0.85, wB: 0.83, wM: 0.93, wS: 0.86, yS: 0.86, wF: 0.71, yF: 0.90, yC: 0.85 },
    { x: 1.40, wB: 0.82, wM: 0.955, wS: 0.89, yS: 0.89, wF: 0.69, yF: 0.945, yC: 0.845 },
    { x: 1.88, wB: 0.80, wM: 0.925, wS: 0.86, yS: 0.85, wF: 0.66, yF: 0.895, yC: 0.80 },
    { x: 2.20, wB: 0.76, wM: 0.85, wS: 0.79, yS: 0.75, wF: 0.59, yF: 0.76, yC: 0.71 },
    { x: 2.33, wB: 0.70, wM: 0.77, wS: 0.72, yS: 0.65, wF: 0.53, yF: 0.66, yC: 0.65 },
  ] : (l9 ? [
    { x: -2.34, wB: 0.75, wM: 0.84, wS: 0.84, yS: 1.03, wF: 0.76, yF: 1.05, yC: 1.06 },
    { x: -2.20, wB: 0.81, wM: 0.90, wS: 0.89, yS: 1.05, wF: 0.81, yF: 1.07, yC: 1.08 },
    { x: -1.85, wB: 0.84, wM: 0.94, wS: 0.89, yS: 1.055, wF: 0.81, yF: 1.075, yC: 1.085 },
    { x: -1.42, wB: 0.85, wM: 0.955, wS: 0.90, yS: 1.05, wF: 0.81, yF: 1.07, yC: 1.08 },
    { x: -0.80, wB: 0.85, wM: 0.94, wS: 0.89, yS: 1.04, wF: 0.81, yF: 1.06, yC: 1.07 },
    { x: 0.00, wB: 0.85, wM: 0.94, wS: 0.89, yS: 1.035, wF: 0.81, yF: 1.055, yC: 1.065 },
    { x: 0.80, wB: 0.85, wM: 0.94, wS: 0.89, yS: 1.035, wF: 0.80, yF: 1.05, yC: 1.058 },
    { x: 1.58, wB: 0.85, wM: 0.94, wS: 0.89, yS: 1.03, wF: 0.80, yF: 1.028, yC: 1.042 },
    { x: 1.95, wB: 0.84, wM: 0.935, wS: 0.885, yS: 1.005, wF: 0.79, yF: 0.998, yC: 1.006 },
    { x: 2.22, wB: 0.81, wM: 0.89, wS: 0.84, yS: 0.955, wF: 0.74, yF: 0.945, yC: 0.955 },
    { x: 2.33, wB: 0.75, wM: 0.82, wS: 0.77, yS: 0.875, wF: 0.66, yF: 0.862, yC: 0.87 },
  ] : [
    { x: -2.30, wB: 0.75, wM: 0.84, wS: 0.84, yS: 1.02, wF: 0.76, yF: 1.04, yC: 1.05 },
    { x: -2.14, wB: 0.81, wM: 0.90, wS: 0.88, yS: 1.04, wF: 0.80, yF: 1.06, yC: 1.07 },
    { x: -1.80, wB: 0.84, wM: 0.94, wS: 0.88, yS: 1.045, wF: 0.80, yF: 1.06, yC: 1.07 },
    { x: -1.42, wB: 0.85, wM: 0.95, wS: 0.89, yS: 1.04, wF: 0.80, yF: 1.06, yC: 1.07 },
    { x: -0.40, wB: 0.85, wM: 0.94, wS: 0.88, yS: 1.03, wF: 0.80, yF: 1.05, yC: 1.06 },
    { x: 0.80, wB: 0.85, wM: 0.94, wS: 0.88, yS: 1.025, wF: 0.79, yF: 1.04, yC: 1.045 },
    { x: 1.25, wB: 0.85, wM: 0.94, wS: 0.88, yS: 1.015, wF: 0.79, yF: 1.01, yC: 0.98 },
    { x: 1.75, wB: 0.84, wM: 0.93, wS: 0.87, yS: 0.99, wF: 0.77, yF: 0.975, yC: 0.945 },
    { x: 2.12, wB: 0.80, wM: 0.87, wS: 0.82, yS: 0.92, wF: 0.71, yF: 0.90, yC: 0.88 },
    { x: 2.30, wB: 0.73, wM: 0.78, wS: 0.72, yS: 0.79, wF: 0.62, yF: 0.785, yC: 0.785 },
  ]);
  const xMin = bStations[0].x, xMax = bStations[bStations.length - 1].x;
  const bodyRing = (p) => {
    const lift = archLift(p.x), af = Math.min(1, lift / 0.35);
    const yB = p.yB + lift;
    return carLoftRing([
      [0, yB],
      [p.wB * 0.80 * (1 - 0.16 * af), yB + 0.005],
      [p.wB * (1 - 0.05 * af), yB + 0.045],
      [p.wM * (1 - 0.035 * af), lerp(yB + 0.045, p.yS, 0.42)],
      [p.wM * (1 - 0.02 * af), lerp(yB + 0.045, p.yS, 0.76)],
      [p.wS, p.yS],
      [p.wF, p.yF],
      [p.wF * 0.52, lerp(p.yF, p.yC, 0.52)],
      [0, p.yC],
    ], 8);
  };
  const bodyParam = (x) => {
    const p = carLoftInterp(bStations, x);
    p.yB = yb; p.x = x;
    return p;
  };
  const bxs = []; for (let i = 0; i <= 160; i++) bxs.push(lerp(xMin, xMax, i / 160));
  const bodyLoft = carLoftBuild(bxs, bodyParam, bodyRing, { capF: pana ? 0.06 : 0.08, capR: 0.07 });
  const bodyMesh = mk(bodyLoft.geo, paint); g.add(bodyMesh);
  const N_BODY = 128; // 9 个右半控制点 → m=8, sps=8 → N=128；肩线 C5 = index 40

  // 同色轮眉细圆唇（沿轮拱切口曲线走，替代越野黑色大轮眉圈，家用 SUV 气质关键）
  [-1, 1].forEach(sg => {
    for (const xc of [rx, fx]) {
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const ang = Math.PI * (i / 28), x = xc - Math.cos(ang) * (archR - 0.008);
        const y = wheelR + Math.sin(ang) * (archR - 0.008);
        const p = bodyParam(x), ring = bodyRing(p);
        // 在侧底沿附近采样外表面 z，使轮眉条贴住轮拱切口边沿
        let zSide = ring[20][0];
        pts.push(V3(x, y - 0.005, sg * (zSide - 0.004)));
      }
      const lip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.018, 8, false), paint);
      g.add(lip);
    }
  });

  // 车窗下沿镀铬饰条（沿车身肩线 C5=index 40 略下方拉连续细亮条）
  [-1, 1].forEach(sg => {
    const pts = [];
    const xa = pana ? -2.08 : -2.16, xb = pana ? 0.98 : 1.00;
    for (let i = 0; i <= 44; i++) {
      const x = lerp(xa, xb, i / 44), [z, y] = bodyLoft.samplePt(x, sg > 0 ? 39.2 : N_BODY - 39.2);
      pts.push(V3(x, y + 0.004, z + sg * 0.008));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.011, 6, false), metalTrim));
  });

  /* ---------- 2. 玻璃座舱放样 ---------- */
  // 7 个右半控制点（m=6, sps=10 → N=120，顶心 index 60）：G0=0 G1=10 G2(窗下沿)=20 G3=30 G4=40 G5(窗上沿/车顶侧)=50 G6(顶心)=60
  const N_CAB = 120;
  const cCtrl = pana ? [
    { x: -2.20, wBelt: 0.79, yBelt: 0.88, wR: 0.69, yRe: 0.91, yT: 0.92 },
    { x: -2.02, wBelt: 0.80, yBelt: 0.89, wR: 0.67, yRe: 1.00, yT: 1.02 },
    { x: -1.68, wBelt: 0.82, yBelt: 0.91, wR: 0.65, yRe: 1.13, yT: 1.16 },
    { x: -1.22, wBelt: 0.82, yBelt: 0.91, wR: 0.64, yRe: 1.23, yT: 1.27 },
    { x: -0.65, wBelt: 0.82, yBelt: 0.89, wR: 0.64, yRe: 1.30, yT: 1.34 },
    { x: -0.25, wBelt: 0.81, yBelt: 0.87, wR: 0.64, yRe: 1.31, yT: 1.35 },
    { x: 0.15, wBelt: 0.80, yBelt: 0.86, wR: 0.65, yRe: 1.26, yT: 1.30 },
    { x: 0.58, wBelt: 0.80, yBelt: 0.86, wR: 0.68, yRe: 1.11, yT: 1.14 },
    { x: 1.02, wBelt: 0.80, yBelt: 0.855, wR: 0.75, yRe: 0.875, yT: 0.88 },
    { x: 1.10, wBelt: 0.80, yBelt: 0.855, wR: 0.76, yRe: 0.85, yT: 0.85 },
  ] : (l9 ? [
    { x: -2.24, wBelt: 0.82, yBelt: 1.05, wR: 0.78, yRe: 1.085, yT: 1.10 },
    { x: -2.08, wBelt: 0.855, yBelt: 1.055, wR: 0.76, yRe: 1.32, yT: 1.36 },
    { x: -1.92, wBelt: 0.865, yBelt: 1.055, wR: 0.755, yRe: 1.585, yT: 1.635 },
    { x: -1.10, wBelt: 0.865, yBelt: 1.045, wR: 0.75, yRe: 1.60, yT: 1.65 },
    { x: -0.20, wBelt: 0.865, yBelt: 1.04, wR: 0.75, yRe: 1.60, yT: 1.65 },
    { x: 0.58, wBelt: 0.86, yBelt: 1.035, wR: 0.75, yRe: 1.59, yT: 1.645 },
    { x: 1.02, wBelt: 0.855, yBelt: 1.035, wR: 0.76, yRe: 1.46, yT: 1.495 },
    { x: 1.50, wBelt: 0.85, yBelt: 1.03, wR: 0.80, yRe: 1.065, yT: 1.08 },
    { x: 1.58, wBelt: 0.85, yBelt: 1.03, wR: 0.81, yRe: 1.04, yT: 1.048 },
  ] : [
    { x: -2.12, wBelt: 0.81, yBelt: 1.03, wR: 0.77, yRe: 1.06, yT: 1.075 },
    { x: -1.94, wBelt: 0.86, yBelt: 1.04, wR: 0.76, yRe: 1.25, yT: 1.28 },
    { x: -1.70, wBelt: 0.865, yBelt: 1.04, wR: 0.75, yRe: 1.51, yT: 1.56 },
    { x: -1.05, wBelt: 0.865, yBelt: 1.035, wR: 0.74, yRe: 1.545, yT: 1.595 },
    { x: -0.25, wBelt: 0.865, yBelt: 1.03, wR: 0.74, yRe: 1.545, yT: 1.595 },
    { x: 0.20, wBelt: 0.86, yBelt: 1.025, wR: 0.745, yRe: 1.535, yT: 1.585 },
    { x: 0.60, wBelt: 0.86, yBelt: 1.025, wR: 0.755, yRe: 1.35, yT: 1.39 },
    { x: 1.02, wBelt: 0.82, yBelt: 1.02, wR: 0.80, yRe: 1.055, yT: 1.065 },
    { x: 1.10, wBelt: 0.82, yBelt: 1.02, wR: 0.81, yRe: 1.03, yT: 1.04 },
  ]);
  // 7 个控制点（m=6, sps=10 → N=120）：G0=0 底心 G2=20 窗下沿 G5=50 车顶侧沿 G6=60 顶心（闭环 Catmull 自然成弧顶）
  const cabRing = (p) => carLoftRing([
    [0, p.yBelt - 0.05], [p.wBelt * 0.85, p.yBelt - 0.05], [p.wBelt, p.yBelt],
    [lerp(p.wBelt, p.wR, 0.28), lerp(p.yBelt, p.yRe, 0.30)],
    [lerp(p.wBelt, p.wR, 0.64), lerp(p.yBelt, p.yRe, 0.67)],
    [p.wR, p.yRe],
    [0, p.yT],
  ], 10);
  const cxs = []; for (let i = 0; i <= 120; i++) cxs.push(lerp(cCtrl[0].x, cCtrl[cCtrl.length - 1].x, i / 120));
  const cabLoft = carLoftBuild(cxs, x => carLoftInterp(cCtrl, x), cabRing, { capF: 0.015, capR: 0.015 });
  const cabMesh = mk(cabLoft.geo, paint); g.add(cabMesh);
  const cs = cabLoft.samplePt;

  /* 车窗：圆角内缩（u 两端区间把窗上下沿往中间收）+ 后窗后尖收水滴形 */
  const addSideWindow = (xa, xb, jLo, jHi, opt = {}) => {
    const ra = opt.ra === undefined ? 0.08 : opt.ra, rb = opt.rb === undefined ? 0.08 : opt.rb;
    const jLoF = u => {
      const sA = Math.pow(Math.max(0, 1 - Math.min(u / ra, 1)), 2), sB = Math.pow(Math.max(0, 1 - Math.min((1 - u) / rb, 1)), 2);
      return jLo + (jHi - jLo) * (0.14 * sA + 0.12 * sB);
    };
    const jHiF = u => {
      const sA = Math.pow(Math.max(0, 1 - Math.min(u / ra, 1)), 2), sB = Math.pow(Math.max(0, 1 - Math.min((1 - u) / rb, 1)), 2);
      let extra = 0;
      if (opt.rearTaper) extra = opt.rearTaper * Math.pow(Math.max(0, 1 - u / 0.35), 2);
      return jHi - (jHi - jLo) * (0.14 * sA + 0.13 * sB) - extra;
    };
    [-1, 1].forEach(sg => {
      const mapJ = fn => (u) => { const j = fn(u); return sg > 0 ? j : N_CAB - j; };
      // 注意左半镜像时 j 减小对应物理位置，要确保 jA < jB（数值上从小到大）
      const jAF = sg > 0 ? mapJ(jLoF) : mapJ(jHiF), jBF = sg > 0 ? mapJ(jHiF) : mapJ(jLoF);
      const fr = carLoftPatch(cs, xa - 0.016, xb + 0.016, jAF, jBF, 16, 8, 0.006, trimMat, N_CAB, true);
      const wn = carLoftPatch(cs, xa, xb, u => jAF(u) + 0.7, u => jBF(u) - 0.7, 16, 8, 0.012, glass, N_CAB, true);
      g.add(fr, wn);
    });
  };
  const addGlassSpan = (x0, x1, jA, jB) => {
    g.add(carLoftPatch(cs, x0 - 0.012, x1 + 0.012, jA - 0.6, jB + 0.6, 14, 12, 0.008, trimMat, N_CAB, true));
    g.add(carLoftPatch(cs, x0, x1, jA, jB, 14, 12, 0.014, glass, N_CAB, true));
  };

  if (pana) {
    addSideWindow(-1.80, -0.50, 22.2, 48.0, { ra: 0.13, rb: 0.08, rearTaper: 1.5 }); // 后窗后尖水滴收束
    addSideWindow(-0.40, 0.80, 22.2, 48.0, { ra: 0.08, rb: 0.12 });
    addGlassSpan(0.30, 1.01, 46.5, 73.5);   // 前挡风
    addGlassSpan(-2.15, -1.36, 47.5, 72.5); // 快背后风挡（居中偏上，留出银色 C 柱不吞侧窗）
  } else {
    const wins = l9 ? [[-2.00, -1.38, 0.14], [-1.28, -0.16, 0], [-0.04, 1.30, 0]] : [[-1.94, -1.20, 0.12], [-1.10, -0.13, 0], [-0.02, 0.98, 0]];
    wins.forEach(([a, b, taper]) => addSideWindow(a, b, 21.8, 48.2, { ra: taper ? 0.14 : 0.07, rb: 0.07, rearTaper: taper }));
    addGlassSpan(1.00, 1.53, 47.0, 73.0);   // 前挡风（随 A 柱从车顶前檐铺到前轴稍前的风挡根）
    addGlassSpan(-2.19, -1.97, 49.0, 71.0); // 后风挡（收窄，露出理想标志性的宽银色 D 柱）
    addGlassSpan(-1.55, 0.42, 53.0, 67.0);  // 全景天幕玻璃
  }
  // B 柱黑色高光饰板
  const bpX = pana ? -0.45 : (l9 ? -0.10 : -0.11);
  addGlassSpan(bpX - 0.035, bpX + 0.035, 23.0, 47.0);

  /* ---------- 3. 后视镜 / 隐藏把手 / 门缝细线 / 侧裙 ---------- */
  const bs = bodyLoft.samplePt;
  [-1, 1].forEach(sg => {
    const sSide = (x, j) => { const [z, y] = bs(x, sg > 0 ? j : N_BODY - j); return V3(x, y, z); };
    const mirBase = sSide(pana ? 0.84 : 1.36, 40.2);
    const mirG = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), paint);
    shell.scale.set(1.25, 0.78, 1.65); mirG.add(shell);
    const face = sm(new THREE.CircleGeometry(0.085, 20), mCol(0x25303b)); face.position.x = -0.095; face.rotation.y = -Math.PI / 2; face.scale.set(1.5, 0.72, 1); mirG.add(face);
    const mz = Math.abs(mirBase.z);
    mirG.position.set(mirBase.x + 0.03, mirBase.y + 0.045, sg * (mz + 0.12)); g.add(mirG);
    const arm = box(0.05, 0.028, 0.13, DARK, { r: 0.01, b: 0.006, edge: false });
    arm.position.set(mirBase.x, mirBase.y + 0.015, sg * (mz + 0.05)); g.add(arm);

    const hXs = pana ? [-0.72, -0.02] : (l9 ? [-1.16, 0.12] : [-1.04, -0.04]);
    hXs.forEach(x => {
      const [z, y] = bs(x, sg > 0 ? 37.5 : N_BODY - 37.5);
      const hd = box(0.15, 0.022, 0.016, 0xffffff, { r: 0.007, b: 0.004, edge: false, mat: metalTrim });
      hd.position.set(x, y + 0.004, z + sg * 0.006); g.add(hd);
    });
    // 细门缝线（沿车身环向 j=14→39 采样）
    const seamXs = pana ? [-0.45, 0.88] : (l9 ? [-1.33, -0.10, 1.38] : [-1.15, -0.07, 1.05]);
    seamXs.forEach(x => {
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const j = lerp(14.5, 39.5, k / 10), [z, y] = bs(x, sg > 0 ? j : N_BODY - j);
        pts.push(V3(x, y, z + sg * 0.0025));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x6c7a89, transparent: true, opacity: 0.55 })));
    });
    // 侧裙防擦细条（只在两轮拱之间，不跨轮拱）
    const skirt = box(Math.abs(fx - rx) - 2 * (archR + 0.06), 0.045, 0.035, DARK, { r: 0.016, b: 0.008, edge: false });
    skirt.position.set((fx + rx) * 0.5, yb + 0.04, sg * 0.86); g.add(skirt);
  });

  /* ---------- 4. 车顶附件与扰流板 ---------- */
  const roofSideY = x => carLoftInterp(cCtrl, x).yT;
  if (!pana) {
    if (l9) {
      // 理想「瞭望塔」激光雷达：嵌在车顶前檐曲面上
      const lidG = new THREE.Group();
      const lidar = box(0.20, 0.062, 0.28, bodyColor, { r: 0.028, b: 0.018, edge: false, mat: paint }); lidar.position.y = 0.018; lidG.add(lidar);
      const lidarGlass = box(0.18, 0.036, 0.018, 0x1e2731, { r: 0.008, b: 0.004, edge: false }); lidarGlass.position.set(0, 0.020, 0.098); lidG.add(lidarGlass);
      rayPlaceTop(cabMesh, V3(0.42, 5, 0), lidG, 0.002); g.add(lidG);
      // 车顶尾缘小扰流唇（射线贴顶，薄薄一片不悬空）
      const spG = new THREE.Group();
      spG.add(box(0.19, 0.022, 1.20, bodyColor, { r: 0.01, b: 0.006, edge: false, mat: paint }));
      // 只取射线命中点高度，保持近水平（斜坡法线会把扰流板后沿翘上天）
      cabMesh.updateMatrixWorld(true);
      const hs = new THREE.Raycaster(V3(-1.88, 5, 0), V3(0, -1, 0)).intersectObject(cabMesh, false)[0];
      spG.position.set(-1.88, (hs ? hs.point.y : 1.62) - 0.002, 0); spG.rotation.z = 0.04; g.add(spG);
    } else {
      const lx = -0.75, ly = roofSideY(lx);
      [-1, 1].forEach(sg => {
        const rail = box(1.55, 0.022, 0.026, 0xffffff, { r: 0.01, b: 0.006, edge: false, mat: metalTrim });
        rail.position.set(lx, ly + 0.018, sg * 0.52); g.add(rail);
      });
      const spG = new THREE.Group();
      spG.add(box(0.19, 0.024, 1.22, bodyColor, { r: 0.01, b: 0.008, edge: false, mat: paint }));
      rayPlaceTop(cabMesh, V3(-1.80, 5, 0), spG, 0.008); g.add(spG);
    }
    const finG = new THREE.Group();
    finG.add(box(0.08, 0.028, 0.022, BLACK, { r: 0.008, b: 0.005, edge: false }));
    rayPlaceTop(cabMesh, V3(-1.42, 5, 0), finG, 0.002); g.add(finG);
  } else {
    // 帕拉梅拉尾部主动升降尾翼（与溜背融为一体的薄翼唇）
    const sp = box(0.20, 0.026, 1.30, bodyColor, { r: 0.012, b: 0.008, edge: false, mat: paint });
    sp.position.set(-2.26, 0.905, 0); sp.rotation.z = 0.16; g.add(sp);
  }

  /* ---------- 5. 前后灯组 / 牌照 / 保险杠细节（全部射线贴面） ---------- */
  if (pana) {
    [-1, 1].forEach(sg => {
      // 水滴/椭圆大灯壳：放在前翼子板隆起前段，法线贴面，自然朝前上方
      const hlG = new THREE.Group();
      const ovalGeo = new THREE.SphereGeometry(0.145, 32, 20); ovalGeo.scale(1.12, 0.24, 0.92);
      const housing = sm(ovalGeo, mCol(0x232c36)); housing.position.y = 0.004; hlG.add(housing);
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.008, 8, 36), metalTrim);
      bezel.rotation.x = Math.PI / 2; bezel.scale.set(1.12, 1, 0.92); bezel.position.y = 0.022; hlG.add(bezel);
      [[-0.058, -0.048], [-0.058, 0.048], [0.058, -0.048], [0.058, 0.048]].forEach(([dx, dz]) => {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.027, 16, 12), mGlow(0xfff5dc, 1.25));
        ball.scale.set(1, 0.55, 1); ball.position.set(dx, 0.030, dz); hlG.add(ball);
      });
      rayPlaceTop(bodyMesh, V3(1.96, 3, sg * 0.68), hlG, 0.012);
      g.add(hlG);
    });
    // 保时捷三段式下格栅：中央宽口 + 两侧独立外口，中间留出车身同色竖隔柱，底部贯穿细前唇（不做一整条大嘴）
    const mkIntake = (w, h, y, z) => {
      const ig = new THREE.Group();
      ig.add(box(w, h, 0.022, 0x1d252e, { r: Math.min(0.05, h * 0.42), b: 0.008, edge: false }));
      const bar = box(w * 0.92, 0.016, 0.010, 0x4d5966, { r: 0.006, b: 0.004, edge: false });
      bar.position.set(0, h * 0.12, 0.014); ig.add(bar);
      rayPlaceFascia(bodyMesh, V3(8, y, z), V3(-1, 0, 0), ig, 0.007); g.add(ig);
    };
    mkIntake(0.66, 0.155, 0.305, 0);          // 中央下进气口
    [-1, 1].forEach(sg => {
      mkIntake(0.33, 0.165, 0.315, sg * 0.555); // 两侧独立进气口（与中央口之间露出银灰同色保险杠隔柱）
      // 侧口上方细白 LED 日行灯条（帕拉梅拉细长日行灯眉）
      const drl = new THREE.Group();
      drl.add(box(0.25, 0.016, 0.012, 0xffffff, { r: 0.007, b: 0.004, edge: false, mat: mGlow(0xf2f7ff, 1.3) }));
      rayPlaceFascia(bodyMesh, V3(8, 0.445, sg * 0.56), V3(-1, 0, 0), drl, 0.009); g.add(drl);
    });
    // 底部贯穿细前铲唇
    const chin = new THREE.Group();
    chin.add(box(1.42, 0.034, 0.028, 0x2a333d, { r: 0.015, b: 0.008, edge: false }));
    rayPlaceFascia(bodyMesh, V3(8, 0.205, 0), V3(-1, 0, 0), chin, 0.010); g.add(chin);
    const fp = new THREE.Group();
    fp.add(box(0.42, 0.108, 0.018, 0x27313c, { r: 0.02, b: 0.006, edge: false }));
    const fpB = box(0.385, 0.086, 0.014, 0x2470e0, { r: 0.014, b: 0.004, edge: false }); fpB.position.z = 0.011; fp.add(fpB);
    const fpBar = box(0.27, 0.015, 0.008, 0xffffff, { r: 0.003, b: 0.001, edge: false }); fpBar.position.set(0, 0.01, 0.019); fp.add(fpBar);
    rayPlaceFascia(bodyMesh, V3(8, 0.505, 0), V3(-1, 0, 0), fp, 0.010); g.add(fp);

    // 尾部：细贯穿尾灯带（沿车尾环面按高度 y 求 z/x 位置，保证严丝合缝贴在尾门弧面上）
    const tailPtsRed = [], tailPtsDark = [];
    for (let i = 0; i <= 36; i++) {
      const z = lerp(-0.80, 0.80, i / 36), yy = 0.795 + 0.015 * Math.cos((z / 0.8) * Math.PI);
      // 从车尾往后往前射线求该 (y,z) 处车皮 x
      const rc = new THREE.Raycaster(V3(-8, yy, z), V3(1, 0, 0)), hit = rc.intersectObject(bodyMesh, true)[0];
      const bx = hit ? hit.point.x : -2.36;
      tailPtsDark.push(V3(bx + 0.004, yy, z));
      tailPtsRed.push(V3(bx - 0.016, yy, z));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPtsDark), 48, 0.026, 10, false), trimMat));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPtsRed), 48, 0.014, 10, false), mGlow(K.red, 1.5)));
    const rp = new THREE.Group();
    rp.add(box(0.38, 0.085, 0.022, 0x2470e0, { r: 0.014, b: 0.006, edge: false }));
    const rpBar = box(0.28, 0.016, 0.008, 0xffffff, { r: 0.003, b: 0.001, edge: false }); rpBar.position.set(0, 0.012, 0.014); rp.add(rpBar);
    rayPlaceFascia(bodyMesh, V3(-8, 0.58, 0), V3(1, 0, 0), rp, 0.008); g.add(rp);
    const diffG = new THREE.Group();
    diffG.add(box(1.12, 0.085, 0.04, DARK, { r: 0.03, b: 0.01, edge: false }));
    rayPlaceFascia(bodyMesh, V3(-8, 0.30, 0), V3(1, 0, 0), diffG, 0.008); g.add(diffG);
    [-0.66, -0.52, 0.52, 0.66].forEach(z => {
      const exG = new THREE.Group();
      const ex = cyl(0.036, 0.09, 0xffffff, { mat: mMetal(0xe2e9f2), seg: 20, edge: false }); ex.rotation.x = Math.PI / 2; exG.add(ex);
      const inn = cyl(0.024, 0.096, 0x1b232c, { seg: 16, edge: false }); inn.rotation.x = Math.PI / 2; inn.position.z = 0.003; exG.add(inn);
      rayPlaceFascia(bodyMesh, V3(-8, 0.25, z), V3(1, 0, 0), exG, 0.018); g.add(exG);
    });
  } else {
    // 理想家族前脸（L9 神韵四件套）：
    // A. 鼻顶圆唇下沿一条极亮冷白星环（深烟熏灯槽底 + 高亮冷白灯芯，横向贯通近全宽、两端圆润包角）
    // B. 星环下方大面积光滑封闭留白，绿牌居中偏下
    // C. 保险杠最外两侧深色竖向灯腔/导流区（内嵌主大灯细条），绝不在前脸中部乱放方块
    // D. 最底部一条细窄横向进气口 + 细银下唇
    const ringY = l9 ? 0.822 : 0.790;
    const ptsHousing = [], ptsLed = [];
    for (let i = 0; i <= 60; i++) {
      const u = i / 60, z = lerp(-0.80, 0.80, u);
      const yy = ringY + 0.012 * Math.pow(z / 0.80, 4);
      const rc = new THREE.Raycaster(V3(8, yy, z), V3(-1, 0, 0));
      const hit = rc.intersectObject(bodyMesh, false)[0];
      const x = hit ? hit.point.x : 2.38;
      ptsHousing.push(V3(x + 0.004, yy, z));  // 灯槽半径 0.042 → 前端面在 x+0.046，后半埋进车漆
      ptsLed.push(V3(x + 0.040, yy, z));      // LED 半径 0.018 → 前端面在 x+0.058，凸出灯槽 12mm
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsHousing), 72, 0.042, 12, false), mCol(0x1b232c)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsLed), 72, 0.021, 12, false), mGlow(0xf4f9ff, 2.8)));

    // 外角竖向深色灯腔（主大灯藏在里面）+ 腔内横向 LED 透镜细条
    [-1, 1].forEach(sg => {
      const pod = new THREE.Group();
      pod.add(box(0.135, 0.21, 0.022, 0x1f2832, { r: 0.045, b: 0.008, edge: false }));
      const lampBar = box(0.12, 0.036, 0.012, 0x394654, { r: 0.012, b: 0.004, edge: false }); lampBar.position.set(0, 0.045, 0.016); pod.add(lampBar);
      const lens1 = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), mGlow(0xeef6ff, 1.1)); lens1.scale.z = 0.45; lens1.position.set(-0.028, 0.045, 0.021); pod.add(lens1);
      const lens2 = lens1.clone(); lens2.position.x = 0.028; pod.add(lens2);
      rayPlaceFascia(bodyMesh, V3(8, l9 ? 0.53 : 0.52, sg * (l9 ? 0.73 : 0.70)), V3(-1, 0, 0), pod, 0.006); g.add(pod);
    });

    // 底部窄横进气口（低置 y≈0.34）+ 下唇细银条
    const intake = new THREE.Group();
    intake.add(box(l9 ? 1.12 : 1.04, 0.072, 0.024, 0x232c36, { r: 0.032, b: 0.01, edge: false }));
    const inBar = box(l9 ? 1.02 : 0.94, 0.014, 0.010, 0xb8c4d0, { r: 0.005, b: 0.004, edge: false, mat: metalTrim });
    inBar.position.set(0, -0.036, 0.012); intake.add(inBar);
    rayPlaceFascia(bodyMesh, V3(8, l9 ? 0.345 : 0.34, 0), V3(-1, 0, 0), intake, 0.008); g.add(intake);

    // 绿牌（深色细边框 + 鲜绿牌面 + 白字示意条），居中置于星环与进气口之间的干净留白面
    const plateCol = l9 ? 0x1bc96b : 0x2470e0;
    const fp = new THREE.Group();
    fp.add(box(0.435, 0.122, 0.018, 0x27313c, { r: 0.022, b: 0.006, edge: false }));
    const fpInner = box(0.405, 0.098, 0.014, plateCol, { r: 0.016, b: 0.005, edge: false }); fpInner.position.set(0, 0, 0.012); fp.add(fpInner);
    const fpBar = box(0.29, 0.017, 0.008, 0xffffff, { r: 0.004, b: 0.002, edge: false }); fpBar.position.set(0, 0.008, 0.020); fp.add(fpBar);
    rayPlaceFascia(bodyMesh, V3(8, l9 ? 0.585 : 0.545, 0), V3(-1, 0, 0), fp, 0.012); g.add(fp);

    // 尾部贯穿红光灯带 + 尾牌 + 底部深色饰条
    const tY = l9 ? 0.945 : 0.94, trD = [], trR = [];
    for (let i = 0; i <= 36; i++) {
      const z = lerp(-0.76, 0.76, i / 36), rc = new THREE.Raycaster(V3(-8, tY, z), V3(1, 0, 0));
      const hit = rc.intersectObject(bodyMesh, false)[0], x = hit ? hit.point.x : -2.36;
      trD.push(V3(x + 0.004, tY, z)); trR.push(V3(x - 0.026, tY, z));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trD), 44, 0.030, 10, false), mCol(0x232c36)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trR), 44, 0.020, 10, false), mGlow(0xff352c, 1.65)));
    const rp = new THREE.Group();
    rp.add(box(0.435, 0.122, 0.018, 0x27313c, { r: 0.022, b: 0.006, edge: false }));
    const rpIn = box(0.405, 0.098, 0.014, plateCol, { r: 0.016, b: 0.005, edge: false }); rpIn.position.z = 0.012; rp.add(rpIn);
    const rpBar = box(0.30, 0.018, 0.008, 0xffffff, { r: 0.004, b: 0.002, edge: false }); rpBar.position.set(0, 0.012, 0.014); rp.add(rpBar);
    rayPlaceFascia(bodyMesh, V3(-8, l9 ? 0.71 : 0.70, 0), V3(1, 0, 0), rp, 0.01); g.add(rp);
    const rLow = new THREE.Group();
    rLow.add(box(1.24, 0.05, 0.024, DARK, { r: 0.02, b: 0.008, edge: false }));
    rayPlaceFascia(bodyMesh, V3(-8, 0.36, 0), V3(1, 0, 0), rLow, 0.008); g.add(rLow);
  }

  /* 车轮：外沿精确齐平轮眉 */
  const wheels = [];
  [[rx, wheelZ], [fx, wheelZ], [rx, -wheelZ], [fx, -wheelZ]].forEach(([x, z]) => {
    const w = makeWheel(wheelR, wheelW, pana ? 0xc83a32 : K.teal); w.userData.isCarWheel = true; w.position.set(x, wheelR, z); g.add(w); wheels.push(w);
  });
  g.userData.wheels = wheels; g.userData.body = bodyMesh; g.userData.glass = cabMesh; g.userData.carType = type;
  g.userData.wheelSpec = { fx, rx, r: wheelR, w: wheelW, z: wheelZ };
  g.userData.spin = function (t, v = 1) { wheels.forEach(w => w.userData.spin(t * v)); };
  return g;
}
