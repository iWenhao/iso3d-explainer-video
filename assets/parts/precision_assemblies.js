/* 精修机械总成库（纯 3D THREE.Group，零 DOM、零位图）—— 用户 2026-12-27 验收的标准样张剥离版
 * 依赖：先加载 three.min.js，再加载 precision_parts.js（window.PrecisionParts），最后加载本文件。
 * 导出：window.PrecisionAssemblies = { buildGuideSeal, buildMotoRear, buildCdc }
 *
 * 集成纪律（重要）：
 * 1. 本库返回的根 Group 内部【不自动挂 contactShadow 贴片】——在工程 buildRigs() 里用 reg(name, grp) 注册，
 *    由模板 settleOnFloor() 自动生成贴地接触影并把最低点压到 y=0，避免叠两层阴影或站回台子。
 * 2. 若 rig 另含不随落地的子件（如气泵等），或重设位置导致 0.3m 偏移，按 Skill 硬规则 22 核对 userData.props 与 bbox。
 * 3. 在 shots.js 的 update(rig, lt) 里只改 userData 暴露的节点位置/缩放/材质参数，切勿每帧 new Material/Geometry。
 */
(function (global) {
  const T = global.THREE;
  const P = global.PrecisionParts;
  if (!P) throw new Error('PrecisionAssemblies 需要先在前面加载 precision_parts.js');
  const A = (global.PrecisionAssemblies = {});

  /* 带多级台阶 + 红色聚氨酯密封唇 + O 型圈 + 钢丝挡圈的导向密封座 */
  A.buildGuideSeal = function (rOut, rBore, y, m) {
    const g = new T.Group();
    const h = 0.22, r1 = rBore + (rOut - rBore) * 0.72;
    g.add(P.lathe([
      [rBore, -h / 2], [r1, -h / 2], [r1, -h / 2 + 0.03], [rOut, -h / 2 + 0.03],
      [rOut, h / 2 - 0.03], [r1, h / 2 - 0.03], [r1, h / 2], [rBore, h / 2], [rBore, -h / 2]
    ], m.mAlum, 80));
    g.add(P.torus(rBore + 0.02, 0.024, m.mSealRed, -0.04));
    g.add(P.torus(rBore + 0.016, 0.02, m.mRubber, 0.045));
    g.add(P.torus(r1 + 0.014, 0.012, m.mCut, h / 2 - 0.008));
    g.position.y = y;
    return g;
  };

  /* 验收样张 1：摩托后减「外圈明黄弹簧 + 内白灰半剖减振器」斜置总成（倾角约 12.6°）
   * 返回根 Group；userData：
   *   cutWrap（半剖壳体与油液父组，按机位旋转它让开口朝向镜头）
   *   openDeg（半剖开口角，样张 142°）
   *   springPivot（以弹簧底端为原点的弹簧组，scale.y 压到 0.78~1.0 演示压缩且底部不滑移）
   *   pistonGroup（真孔活塞 + 上下阀片叠组 + 活塞螺母 + 镀铬活塞杆，position.y 偏移演示往复行程）
   *   spring（精修变螺距弹簧 Group，含 userData.curve 供 2D 投影避障采样）
   * 全高约 5.8 本地单位，可直接 scale 适配场景；上/下吊环带橡胶衬套与金属内套。 */
  A.buildMotoRear = function (opts) {
    opts = opts || {};
    const m = opts.mats || P.makeMats();
    const openDeg = opts.openDeg || 142;

    const shock = new T.Group();
    shock.rotation.z = -0.22;

    shock.add(P.eyelet(0.27, 0.088, m, 0.34, 0.78));
    shock.add(P.cyl(0.18, 0.52, m.mAlum, 0.68));
    shock.add(P.cyl(0.68, 0.14, m.mAlum, 0.92));
    shock.add(P.torus(0.66, 0.026, m.mCut, 0.99));

    const cutWrap = new T.Group();
    shock.add(cutWrap);
    cutWrap.add(P.sectorTube(0.66, 0.55, 2.74, 2.37, [m.mShell, m.mCut, m.mInner], openDeg));

    // 底部氮气室（冰蓝）+ 浮动活塞 + 减振油腔（液面 2.2，低于活塞 2.56，绝不埋活塞）
    const gasMat = new T.MeshStandardMaterial({ color: 0xaed9e8, roughness: 0.32, metalness: 0.08, envMapIntensity: 0.8 });
    cutWrap.add(P.sectorDisc(0.548, 0.36, 1.16, gasMat, openDeg));
    cutWrap.add(P.cyl(0.546, 0.06, m.mAlum, 1.37));

    const openRad = openDeg * Math.PI / 180;
    const a0 = openRad / 2, span = Math.PI * 2 - openRad;
    const oilCut = new T.MeshStandardMaterial({ color: 0xf48c1d, roughness: 0.2, metalness: 0.06 });
    const oilSkin = new T.MeshStandardMaterial({ color: 0xd97712, roughness: 0.26, metalness: 0.08 });
    const oilTopMat = new T.MeshStandardMaterial({ color: 0xffb345, roughness: 0.18, metalness: 0.12 });
    const oilMesh = new T.Mesh(P.sectorGeo(0.548, 0.0005, 0.8, a0, span, 96), [oilSkin, oilSkin, oilCut]);
    oilMesh.position.y = 1.8; cutWrap.add(oilMesh);
    const oilSurf = new T.Mesh(P.sectorGeo(0.55, 0.0005, 0.022, a0, span, 96), [oilTopMat, oilTopMat, oilTopMat]);
    oilSurf.position.y = 2.2; cutWrap.add(oilSurf);

    // 运动子总成：主活塞（真 8 孔打通）+ 复原/压缩阀片叠片 + 螺母 + 镀铬亮杆
    const pistonGroup = new T.Group();
    const pistonY = 2.56;
    pistonGroup.add(P.holedPiston(0.54, 0.14, 8, 0.35, 0.074, m).translateY(pistonY));
    const compShim = P.shimStack([0.24, 0.29, 0.34, 0.40, 0.45], pistonY - 0.166, 0.019, 0.006, m.mShim);
    const rebShim = P.shimStack([0.44, 0.38, 0.32, 0.26], pistonY + 0.084, 0.019, 0.006, m.mShim);
    pistonGroup.add(compShim, rebShim);
    pistonGroup.add(P.hexNut(0.11, 0.1, m.mDarkSteel, rebShim.userData.topY + 0.05));
    pistonGroup.add(P.cyl(0.1, 2.86, m.mChrome, (2.55 + 5.41) / 2, 72));
    shock.add(pistonGroup);

    shock.add(A.buildGuideSeal(0.55, 0.1, 3.72, m));

    const bumpStop = new T.Group();
    bumpStop.add(P.cyl(0.21, 0.34, m.mRubber, 0));
    for (let i = 0; i < 4; i++) bumpStop.add(P.torus(0.21, 0.024, m.mRubber, -0.12 + i * 0.08));
    bumpStop.position.y = 4.2; shock.add(bumpStop);

    // 预载阶梯调节环（18 个扳手齿槽）
    const preload = new T.Group();
    preload.add(P.cyl(0.8, 0.1, m.mAlum, 0));
    preload.add(P.cyl(0.76, 0.08, m.mCut, 0.09));
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI * 2 / 18;
      const tooth = new T.Mesh(new T.BoxGeometry(0.06, 0.08, 0.09), m.mDarkSteel);
      tooth.position.set(0.8 * Math.cos(a), 0, 0.8 * Math.sin(a)); tooth.rotation.y = -a;
      preload.add(tooth);
    }
    preload.position.y = 1.26; shock.add(preload);

    shock.add(P.springPerch(0.68, 1.46, false, m, 1.44));
    shock.add(P.springPerch(0.24, 1.46, true, m, 4.64));
    shock.add(P.cyl(0.28, 0.18, m.mDarkSteel, 4.76));

    const springBottomY = 1.62;
    const springPivot = new T.Group();
    springPivot.position.y = springBottomY;
    const spring = P.coilSpring(1.2, 0.118, 0, 2.88, 5.4, m.mSpring);
    springPivot.add(spring);
    shock.add(springPivot);

    shock.add(P.cyl(0.34, 0.12, m.mAlum, 5.24));
    shock.add(P.hexNut(0.12, 0.12, m.mDarkSteel, 5.34));
    shock.add(P.eyelet(0.25, 0.082, m, 5.62, 0.78));

    shock.userData = { cutWrap, openDeg, springPivot, springBottomY, spring, pistonGroup, mats: m };
    if (opts.env) A.bindEnv(shock, opts.env);
    return shock;
  };

  /* 验收样张 2：CDC 真壁厚双筒半剖 + 侧置电磁阀铜线圈 + 可动阀针总成
   * 返回根 Group；userData：
   *   cutWrap（双筒壳体与油液半剖父组，openDeg 默认 136°）
   *   sol（侧置电磁阀总成：铸造连接桥 + 148° 半剖壳 + 12 匝立体铜线圈 + 防水插头）
   *   solCut（电磁阀半剖外壳组，同样可旋转对准镜头）
   *   coil（铜线圈组，通电时可用 m.mTealGlow 光环配合缩放/闪烁）
   *   pinGroup（动铁针阀组：金属针杆 + 锥形针尖，position.y 在 -0.12~0 间下移=针进孔窄硬、上移=针退孔宽软）
   *   pistonGroup（主活塞与上下阀片叠片组）
   */
  A.buildCdc = function (opts) {
    opts = opts || {};
    const m = opts.mats || P.makeMats();
    const openDeg = opts.openDeg || 136;

    const unit = new T.Group();
    unit.add(P.eyelet(0.27, 0.085, m, 0.34, 0.85));
    unit.add(P.cyl(0.22, 0.46, m.mAlum, 0.68));
    unit.add(P.cyl(0.87, 0.13, m.mAlum, 0.88));

    const cutWrap = new T.Group();
    unit.add(cutWrap);
    cutWrap.add(P.sectorTube(0.86, 0.75, 3.26, 2.51, [m.mShell, m.mCut, m.mInner], openDeg));
    cutWrap.add(P.sectorTube(0.58, 0.52, 3.0, 2.52, [m.mShell, m.mCut, m.mInner], openDeg));

    const oilCut = new T.MeshStandardMaterial({ color: 0xf48c1d, roughness: 0.2, metalness: 0.06 });
    const oilSkin = new T.MeshStandardMaterial({ color: 0xd97712, roughness: 0.26, metalness: 0.08 });
    const openRad = openDeg * Math.PI / 180;
    const a0 = openRad / 2, span = Math.PI * 2 - openRad;
    const outerOil = new T.Mesh(P.sectorGeo(0.748, 0.582, 1.16, a0, span, 96), [oilSkin, oilSkin, oilCut]);
    outerOil.position.y = 1.53; cutWrap.add(outerOil);
    const innerOil = new T.Mesh(P.sectorGeo(0.518, 0.105, 1.32, a0, span, 96), [oilSkin, oilSkin, oilCut]);
    innerOil.position.y = 1.71; cutWrap.add(innerOil);

    cutWrap.add(P.holedPiston(0.515, 0.12, 6, 0.32, 0.07, m).translateY(1.12));
    unit.add(P.shimStack([0.22, 0.27, 0.32, 0.37], 0.98, 0.017, 0.006, m.mShim));

    const pistonGroup = new T.Group();
    const py = 2.94;
    pistonGroup.add(P.holedPiston(0.515, 0.15, 8, 0.33, 0.07, m).translateY(py));
    pistonGroup.add(P.shimStack([0.22, 0.27, 0.32, 0.37, 0.42], py - 0.168, 0.019, 0.006, m.mShim));
    pistonGroup.add(P.shimStack([0.41, 0.355, 0.30, 0.245], py + 0.088, 0.019, 0.006, m.mShim));
    pistonGroup.add(P.cyl(0.105, 2.95, m.mChrome, (2.88 + 5.83) / 2, 72));
    unit.add(pistonGroup);
    unit.add(P.hexNut(0.11, 0.1, m.mDarkSteel, py + 0.2));

    unit.add(A.buildGuideSeal(0.52, 0.105, 4.02, m));
    unit.add(P.torus(0.75, 0.026, m.mCut, 4.14));
    unit.add(P.cyl(0.32, 0.12, m.mAlum, 5.32));
    unit.add(P.hexNut(0.12, 0.11, m.mDarkSteel, 5.42));
    unit.add(P.eyelet(0.25, 0.08, m, 5.7, 0.85));

    // 侧置电磁阀：默认放在剖面开口左侧约 87° 方向（本组旋转 cutWrap 朝向镜头后，同步旋转 sol 保持侧旁位置）
    const solHolder = new T.Group();
    unit.add(solHolder);
    const aSolOffset = 1.52;
    const aSol = aSolOffset; // 相对 cutWrap 局部坐标角度（默认 cutWrap.rotation.y=0 时开口朝本地 +X）
    const sol = new T.Group();
    sol.position.set(Math.cos(aSol) * 1.32, 0, Math.sin(aSol) * 1.32);
    sol.rotation.y = -aSol;
    solHolder.add(sol);

    const bridge = new T.Mesh(new T.BoxGeometry(0.52, 0.62, 0.5), m.mAlum);
    bridge.position.set(-0.24, 2.42, 0); bridge.castShadow = true; bridge.receiveShadow = true; sol.add(bridge);
    sol.add(P.torus(0.28, 0.022, m.mCut, 1.87));

    const solCut = new T.Group();
    sol.add(solCut);
    solCut.add(P.sectorTube(0.36, 0.31, 1.26, 2.52, [m.mShell, m.mCut, m.mInner], 148));
    sol.add(P.cyl(0.36, 0.11, m.mAlum, 1.85));

    const coil = new T.Group();
    coil.add(P.cyl(0.15, 1.04, m.mTeal, 0));
    for (let i = 0; i < 12; i++) coil.add(P.torus(0.22, 0.03, m.mCopper, -0.46 + i * 0.084));
    coil.add(P.torus(0.31, 0.015, m.mTealGlow, -0.53));
    coil.add(P.torus(0.31, 0.015, m.mTealGlow, 0.53));
    coil.position.y = 2.54; sol.add(coil);

    const pinGroup = new T.Group();
    const pinRod = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.66, 40), m.mChrome);
    pinRod.position.y = 2.38; pinRod.castShadow = true;
    const pinTip = new T.Mesh(new T.CylinderGeometry(0.06, 0.022, 0.28, 32), m.mChrome);
    pinTip.position.y = 1.94; pinTip.castShadow = true;
    pinGroup.add(pinRod, pinTip);
    sol.add(pinGroup);

    const pbody = new T.Mesh(new T.BoxGeometry(0.42, 0.34, 0.38), m.mRubber);
    pbody.position.y = 3.34; pbody.castShadow = true; sol.add(pbody);
    sol.add(P.torus(0.18, 0.02, m.mTeal, 3.18));
    sol.add(P.cyl(0.026, 0.22, m.mAlum, 3.48, 16).translateX(0.08));
    sol.add(P.cyl(0.026, 0.22, m.mAlum, 3.48, 16).translateX(-0.08));

    unit.userData = { cutWrap, openDeg, solHolder, sol, solCut, coil, pinGroup, pistonGroup, aSolOffset, mats: m };
    if (opts.env) A.bindEnv(unit, opts.env);
    return unit;
  };

  /* 只给本总成里的 PBR 材质绑定摄影棚 envMap（不设置 scene.environment，完全不干扰同场景 Lambert 白模）。
   * 环境贴图全局只生成一次（缓存于 window.__precisionStudioEnvTex）。用法：
   *   const env = PrecisionAssemblies.studioEnv(renderer); // buildRigs() 里建一次
   *   const unit = PrecisionAssemblies.buildCdc({ mats, env });
   * 或在 buildRigs 后统一调 PrecisionAssemblies.bindEnv(unit, env)。 */
  A.studioEnv = function (renderer) {
    if (!global.__precisionStudioEnvTex) global.__precisionStudioEnvTex = P.makeStudioEnv(renderer);
    return global.__precisionStudioEnvTex;
  };

  A.bindEnv = function (root, envTex) {
    if (!root || !envTex) return;
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if ((m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && m.envMap !== envTex) {
          m.envMap = envTex; m.needsUpdate = true;
        }
      }
    });
  };

  /* 正交相机（engine.js 默认 isoCam 为 OrthographicCamera）半剖开口对准观众的辅助：
   * 把剖面组 cutWrap 的本地开口方向（+X）旋到相机视线水平反向方位。
   * 用法：在 shots.js 的 update 或 cam 生效后调用 PrecisionAssemblies.faceCutToCamera(cutWrap, hostGroup, camera)。 */
  A.faceCutToCamera = function (cutWrap, hostGroup, camera) {
    hostGroup.updateMatrixWorld(true);
    const viewDir = new T.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new T.Quaternion())).negate();
    const localDir = viewDir.applyQuaternion(hostGroup.getWorldQuaternion(new T.Quaternion()).invert());
    cutWrap.rotation.y = -Math.atan2(localDir.z, localDir.x);
  };

  /* 整总成对准相机（兼容 engine.js 的正交 isoCam）：主筒半剖开口、侧置电磁阀相对位置、电磁阀壳半剖开口一次性对准，
   * 让电磁阀固定在剖窗左侧约 87° 且不挡正前剖窗（与验收样张 2 的摆位一致）。每次机位切换或 update 后调用一次。 */
  A.orientAssembliesToCamera = function (rootGroup, camera) {
    rootGroup.updateMatrixWorld(true);
    const ud = rootGroup.userData || {};
    if (ud.cutWrap) A.faceCutToCamera(ud.cutWrap, rootGroup, camera);
    rootGroup.updateMatrixWorld(true);
    if (ud.solHolder && ud.cutWrap) {
      ud.solHolder.rotation.y = ud.cutWrap.rotation.y; // aSol = aOpen + 1.52，随剖窗角度同步联动
      rootGroup.updateMatrixWorld(true);
      if (ud.solCut && ud.sol) A.faceCutToCamera(ud.solCut, ud.sol, camera);
    }
  };
})(window);
