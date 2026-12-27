/* 精修机械零件库（纯代码、零位图，PBR + 摄影棚环境反射）
 * 供第 2 期样张及后续正式 shots.js / rigs.js 复用。兼容工程内 Three.js r150 构建。 */
(function (global) {
  const T = global.THREE;
  const P = (global.PrecisionParts = {});

  P.COL = {
    shellWhite: 0xf8fbfe, innerWall: 0xbfcedd, cutFace: 0x8a9bad,
    chrome: 0xf2f7fc, alum: 0xdce5ee, darkSteel: 0x566675,
    sealRed: 0xd65044, rubber: 0x2a323d,
    oil: 0xf28a1c, springYellow: 0xecb012, elecTeal: 0x11b5a2, copper: 0xc46c32,
    floor: 0xf1f5fa
  };

  P.makeMats = function () {
    const mShell = new T.MeshPhysicalMaterial({ color: P.COL.shellWhite, roughness: 0.28, metalness: 0.06, clearcoat: 0.4, clearcoatRoughness: 0.22, envMapIntensity: 0.85 });
    const mInner = new T.MeshStandardMaterial({ color: P.COL.innerWall, roughness: 0.4, metalness: 0.32, envMapIntensity: 0.85, side: T.DoubleSide });
    const mCut = new T.MeshStandardMaterial({ color: P.COL.cutFace, roughness: 0.28, metalness: 0.78, envMapIntensity: 1.05 });
    const mChrome = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0.98, envMapIntensity: 1.5 });
    const mAlum = new T.MeshStandardMaterial({ color: 0xe7eff7, roughness: 0.22, metalness: 0.76, envMapIntensity: 1.15 });
    const mDarkSteel = new T.MeshStandardMaterial({ color: P.COL.darkSteel, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.05 });
    const mShim = new T.MeshStandardMaterial({ color: 0x708292, roughness: 0.22, metalness: 0.9, envMapIntensity: 1.15 });
    const mSealRed = new T.MeshStandardMaterial({ color: P.COL.sealRed, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.6 });
    const mRubber = new T.MeshStandardMaterial({ color: P.COL.rubber, roughness: 0.78, metalness: 0.02, envMapIntensity: 0.45 });
    const mSpring = new T.MeshPhysicalMaterial({ color: P.COL.springYellow, roughness: 0.3, metalness: 0.18, clearcoat: 0.55, clearcoatRoughness: 0.2, envMapIntensity: 1.0 });
    const mOil = new T.MeshPhysicalMaterial({ color: P.COL.oil, roughness: 0.12, metalness: 0.0, transparent: true, opacity: 0.36, depthWrite: false, envMapIntensity: 0.8 });
    const mOilTop = new T.MeshStandardMaterial({ color: 0xf79a2b, roughness: 0.16, metalness: 0.05, transparent: true, opacity: 0.72, depthWrite: false });
    const mGas = new T.MeshStandardMaterial({ color: 0xbfe3ee, roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0.32, depthWrite: false });
    const mTeal = new T.MeshPhysicalMaterial({ color: P.COL.elecTeal, roughness: 0.28, metalness: 0.25, clearcoat: 0.4, envMapIntensity: 1.0 });
    const mTealGlow = new T.MeshBasicMaterial({ color: 0x22d3c0 });
    const mCopper = new T.MeshStandardMaterial({ color: P.COL.copper, roughness: 0.26, metalness: 0.86, envMapIntensity: 1.05 });
    const mGroove = new T.MeshStandardMaterial({ color: 0x8b9aa9, roughness: 0.45, metalness: 0.6 });
    return { mShell, mInner, mCut, mChrome, mAlum, mDarkSteel, mShim, mSealRed, mRubber, mSpring, mOil, mOilTop, mGas, mTeal, mTealGlow, mCopper, mGroove };
  };

  /* 摄影棚环境反射：纯几何灯箱 + PMREM，无任何外部位图 */
  P.makeStudioEnv = function (renderer) {
    const sc = new T.Scene();
    sc.background = new T.Color(0x6b7886);
    const room = new T.Mesh(new T.SphereGeometry(40, 32, 24), new T.MeshBasicMaterial({ color: 0x6b7886, side: T.BackSide }));
    sc.add(room);
    // 深色反射带（镀铬与金属件拍出锐利暗条靠它）
    const band = new T.Mesh(new T.CylinderGeometry(32, 32, 5, 32, 1, true), new T.MeshBasicMaterial({ color: 0x25303c, side: T.BackSide }));
    band.position.y = -15; sc.add(band);
    const floor = new T.Mesh(new T.CircleGeometry(30, 32), new T.MeshBasicMaterial({ color: 0x5a6673, side: T.DoubleSide }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -8; sc.add(floor);
    const panel = (w, h, pos, look, rgb) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(rgb[0], rgb[1], rgb[2]), side: T.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); m.lookAt(look[0], look[1], look[2]); sc.add(m);
    };
    panel(14, 9, [-12, 20, 10], [0, 0, 0], [3.6, 3.7, 3.85]);   // 主柔光箱（左上）
    panel(9, 15, [20, 10, 8], [0, 0, 0], [2.4, 2.5, 2.65]);     // 右侧补光
    panel(18, 4, [2, 12, -20], [0, 0, 0], [4.2, 4.1, 3.9]);     // 背侧轮廓高光条
    panel(3.5, 16, [-18, 5, -6], [0, 0, 0], [3.2, 3.3, 3.4]);   // 左侧竖条金属高光带
    panel(3, 16, [14, 4, -15], [0, 0, 0], [2.8, 2.9, 3.0]);     // 右侧窄高光带（铬杆两侧白线）
    const pmrem = new T.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(sc, 0.03);
    return rt.texture;
  };

  /* ---------- 基础几何工具 ---------- */
  // 构建双组扇形环筒：mat 0 = 内外圆柱面（皮肤），mat 1 = 剖切平面 + 上下端环面（实心切面）
  // 角度约定：x = r*cos(a), z = r*sin(a)；a0..a0+span 为保留的实体扇区
  P.sectorGeo = function (rOut, rIn, h, a0, span, segs) {
    segs = segs || 96;
    const groupsData = [[], [], []]; // 0=外圆面, 1=内圆面, 2=切面与上下端面
    const pushTri = (arr, p1, p2, p3, n1, n2, n3, targetN) => {
      const ux = p2[0] - p1[0], uy = p2[1] - p1[1], uz = p2[2] - p1[2];
      const vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * targetN[0] + cy * targetN[1] + cz * targetN[2] < 0) {
        const tp = p2, tn = n2; p2 = p3; p3 = tp; n2 = n3; n3 = tn;
      }
      for (const [p, n] of [[p1, n1], [p2, n2], [p3, n3]]) arr.push(p[0], p[1], p[2], n[0], n[1], n[2]);
    };
    const pushQuad = (arr, p1, p2, p3, p4, n1, n2, n3, n4, targetN) => {
      pushTri(arr, p1, p2, p3, n1, n2, n3, targetN);
      pushTri(arr, p1, p3, p4, n1, n3, n4, targetN);
    };
    const y0 = -h / 2, y1 = h / 2;
    const sk = groupsData[0], inSk = groupsData[1], ct = groupsData[2];
    for (let i = 0; i < segs; i++) {
      const a1 = a0 + span * i / segs, a2 = a0 + span * (i + 1) / segs;
      const am = (a1 + a2) / 2;
      const c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
      const cm = Math.cos(am), sm = Math.sin(am);
      // 外圆柱面（法线朝外）
      pushQuad(sk,
        [rOut * c1, y0, rOut * s1], [rOut * c2, y0, rOut * s2], [rOut * c2, y1, rOut * s2], [rOut * c1, y1, rOut * s1],
        [c1, 0, s1], [c2, 0, s2], [c2, 0, s2], [c1, 0, s1], [cm, 0, sm]);
      // 内圆柱面（法线朝内）
      if (rIn > 0.0005) {
        pushQuad(inSk,
          [rIn * c1, y0, rIn * s1], [rIn * c2, y0, rIn * s2], [rIn * c2, y1, rIn * s2], [rIn * c1, y1, rIn * s1],
          [-c1, 0, -s1], [-c2, 0, -s2], [-c2, 0, -s2], [-c1, 0, -s1], [-cm, 0, -sm]);
      }
      // 上端环面（法线 +Y）与下端环面（-Y）
      const nr = rIn > 0.0005 ? rIn : 0.0005;
      pushQuad(ct, [nr * c1, y1, nr * s1], [nr * c2, y1, nr * s2], [rOut * c2, y1, rOut * s2], [rOut * c1, y1, rOut * s1], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]);
      pushQuad(ct, [nr * c1, y0, nr * s1], [nr * c2, y0, nr * s2], [rOut * c2, y0, rOut * s2], [rOut * c1, y0, rOut * s1], [0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]);
    }
    // 两个径向剖切平面（a=a0 和 a=a0+span）
    for (const [a, sign] of [[a0, -1], [a0 + span, 1]]) {
      const c = Math.cos(a), s = Math.sin(a);
      const n = [-Math.sin(a) * sign, 0, Math.cos(a) * sign];
      const rA = Math.max(rIn, 0.0005);
      pushQuad(ct, [rA * c, y0, rA * s], [rOut * c, y0, rOut * s], [rOut * c, y1, rOut * s], [rA * c, y1, rA * s], n, n, n, n, n);
    }
    // 组装非索引 BufferGeometry，按材质分组
    const pos = [], norm = [], sizes = [];
    for (let g = 0; g < 3; g++) {
      sizes.push(groupsData[g].length / 6);
      for (let i = 0; i < groupsData[g].length; i += 6) {
        pos.push(groupsData[g][i], groupsData[g][i + 1], groupsData[g][i + 2]);
        norm.push(groupsData[g][i + 3], groupsData[g][i + 4], groupsData[g][i + 5]);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
    geo.addGroup(0, sizes[0], 0);
    geo.addGroup(sizes[0], sizes[1], 1);
    geo.addGroup(sizes[0] + sizes[1], sizes[2], 2);
    return geo;
  };

  // 真壁厚半剖圆筒：开口朝本地 +X 方向（openDeg 为开口总角度），材质 [外壳料, 剖面料, 内壁料(可选)]
  P.sectorTube = function (rOut, rIn, h, yCenter, mats, openDeg) {
    const open = (openDeg || 116) * Math.PI / 180;
    const a0 = open / 2, span = Math.PI * 2 - open;
    const geo = P.sectorGeo(rOut, rIn, h, a0, span, 112);
    const m = new T.Mesh(geo, [mats[0], mats[2] || mats[0], mats[1]]);
    m.position.y = yCenter;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  // 实心扇形圆饼（用于剖开后的油液液面或垫片）：开口同方向
  P.sectorDisc = function (r, h, yCenter, mat, openDeg) {
    const open = (openDeg || 116) * Math.PI / 180;
    const geo = P.sectorGeo(r, 0.0004, h, open / 2, Math.PI * 2 - open, 96);
    const m = new T.Mesh(geo, [mat, mat, mat]);
    m.position.y = yCenter;
    return m;
  };

  P.lathe = function (pts, mat, segs) {
    const geo = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), segs || 72);
    const m = new T.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  P.cyl = function (r, h, mat, y, seg) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, h, seg || 64), mat);
    m.position.y = y || 0; m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  P.torus = function (R, r, mat, y, radialSeg) {
    const m = new T.Mesh(new T.TorusGeometry(R, r, radialSeg || 24, 72), mat);
    m.rotation.x = Math.PI / 2; m.position.y = y || 0; m.castShadow = true;
    return m;
  };

  // 真打通孔的活塞圆盘（ExtrudeGeometry holes，不用黑圆柱冒充）
  P.holedPiston = function (R, h, nHoles, holeOrbit, holeR, mats) {
    const s = new T.Shape();
    s.absarc(0, 0, R, 0, Math.PI * 2, false);
    const centerHole = new T.Path();
    centerHole.absarc(0, 0, R * 0.19, 0, Math.PI * 2, true);
    s.holes.push(centerHole);
    for (let i = 0; i < nHoles; i++) {
      const a = (i + 0.5) * Math.PI * 2 / nHoles;
      const hp = new T.Path();
      hp.absarc(holeOrbit * Math.cos(a), holeOrbit * Math.sin(a), holeR, 0, Math.PI * 2, true);
      s.holes.push(hp);
    }
    const geo = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 48 });
    geo.translate(0, 0, -h / 2);
    geo.rotateX(-Math.PI / 2);
    const mTop = new T.MeshStandardMaterial({ color: 0xedf3fa, roughness: 0.25, metalness: 0.62, envMapIntensity: 1.05 });
    const m = new T.Mesh(geo, [mTop, mats.mDarkSteel]);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  // 叠片阀组（shim stack）：一串薄钢片圆盘，从下到上半径渐变，每片间留微小真实缝隙
  P.shimStack = function (radii, yStart, discT, gap, mat) {
    const g = new T.Group();
    let y = yStart;
    radii.forEach(r => {
      const d = P.cyl(r, discT, mat, y + discT / 2, 64);
      g.add(d);
      y += discT + gap;
    });
    g.userData.topY = y - gap;
    return g;
  };

  P.hexNut = function (rFlat, h, mat, y) {
    const m = new T.Mesh(new T.CylinderGeometry(rFlat, rFlat, h, 6), mat);
    m.position.y = y; m.castShadow = true;
    return m;
  };

  // 带橡胶衬套与金属内套的吊环（绕 Z 轴立起，像减振器上下吊耳）
  P.eyelet = function (R, tubeR, mats, y, rotY) {
    const g = new T.Group();
    const outer = new T.Mesh(new T.TorusGeometry(R, tubeR, 24, 64), mats.mAlum);
    const rubber = new T.Mesh(new T.TorusGeometry(R * 0.62, tubeR * 0.46, 20, 48), mats.mRubber);
    const sleeve = new T.Mesh(new T.CylinderGeometry(R * 0.36, R * 0.36, tubeR * 2.15, 36), mats.mCut);
    sleeve.rotation.x = Math.PI / 2;
    g.add(outer, rubber, sleeve);
    g.position.y = y; if (rotY) g.rotation.y = rotY;
    outer.castShadow = true;
    return g;
  };

  // 变螺距弹簧：两端各 0.8 圈压平（端圈贴弹簧座），中段均匀螺距，圆截面钢丝精车高光
  P.coilSpring = function (R, wireR, yBottom, height, turns, mat) {
    const closed = 0.85;
    const N = 520;
    const pts = [];
    const pitchIntegral = (u) => {
      // 平滑积分：两端压平段螺距系数小，中段系数 1
      const steps = 300;
      const val = [];
      let acc = 0;
      for (let i = 0; i <= steps; i++) {
        const t = u * i / steps;
        const f = x => {
          const d1 = x, d2 = turns - x;
          const edge = Math.min(d1, d2);
          if (edge >= closed) return 1;
          const k = edge / closed; // 0..1
          const s = k * k * (3 - 2 * k); // smoothstep
          return 0.28 + 0.72 * s;
        };
        acc += f(t);
        val.push(acc);
      }
      return { f: u * turns / (u * turns || 1), u, frac: val[steps] };
    };
    // 数值积分累积高度
    const sub = 2048;
    const cum = [0];
    let sum = 0;
    const pf = (x) => {
      const edge = Math.min(x, turns - x);
      if (edge >= closed) return 1;
      const k = Math.max(0, edge / closed);
      const s = k * k * (3 - 2 * k);
      return 0.28 + 0.72 * s;
    };
    for (let i = 1; i <= sub; i++) {
      sum += pf(turns * (i - 0.5) / sub);
      cum.push(sum);
    }
    for (let i = 0; i <= N; i++) {
      const u = turns * i / N;
      const idx = Math.min(sub, Math.round(u / turns * sub));
      const y = yBottom + height * (cum[idx] / sum);
      const th = u * Math.PI * 2;
      pts.push(new T.Vector3(R * Math.cos(th), y, R * Math.sin(th)));
    }
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal');
    const geo = new T.TubeGeometry(curve, 640, wireR, 28, false);
    const m = new T.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    // 两端钢丝截面封口圆盖
    const capGeo = new T.SphereGeometry(wireR, 24, 16);
    const c1 = new T.Mesh(capGeo, mat), c2 = new T.Mesh(capGeo, mat);
    c1.position.copy(pts[0]); c2.position.copy(pts[pts.length - 1]);
    const g = new T.Group(); g.add(m, c1, c2);
    g.userData.curve = curve;
    return g;
  };

  // 车削弹簧座（带外翻挡边唇口）+ 下座预载阶梯调节环
  P.springPerch = function (rInner, rOuter, flip, mats, y) {
    const g = new T.Group();
    const dir = flip ? -1 : 1;
    const prof = [
      [rInner, -0.07 * dir], [rOuter - 0.04, -0.07 * dir], [rOuter, -0.03 * dir],
      [rOuter, 0.1 * dir], [rOuter - 0.06, 0.1 * dir], [rOuter - 0.06, 0.04 * dir], [rInner, 0.04 * dir], [rInner, -0.07 * dir]
    ];
    const p = P.lathe(prof, mats.mAlum, 80); g.add(p);
    const accent = P.torus(rOuter - 0.03, 0.016, mats.mDarkSteel, 0.06 * dir);
    g.add(accent);
    g.position.y = y;
    return g;
  };

  // 橡胶衬套座与油封导向组件（多级台阶 + 红色聚氨酯密封唇 + O 型圈 + 卡簧）
  P.glandPack = function (rInner, y, mats) {
    const g = new T.Group();
    g.add(P.lathe([[rInner, -0.16], [rInner + 0.06, -0.16], [rInner + 0.06, -0.1], [rInner + 0.1, -0.1], [rInner + 0.1, 0.1], [rInner + 0.06, 0.1], [rInner + 0.06, 0.14], [rInner, 0.14]], mats.mAlum, 72));
    g.add(P.torus(rInner + 0.015, 0.028, mats.mSealRed, -0.11));   // 主油封唇
    g.add(P.torus(rInner + 0.01, 0.022, mats.mRubber, 0.07));      // O 型圈
    g.add(P.torus(rInner + 0.04, 0.012, mats.mCut, 0.13));         // 钢丝挡圈
    g.position.y = y;
    return g;
  };

  // 程序化柔和接触阴影（径向渐变贴图，由代码 canvas 生成，符合模板 addLocalShadow 规范）
  let _shadowTex = null;
  P.contactShadow = function (radiusX, radiusZ, opacity, x, z, y) {
    if (!_shadowTex) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const ctx = c.getContext('2d');
      const gr = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
      gr.addColorStop(0, 'rgba(30,45,65,0.85)');
      gr.addColorStop(0.35, 'rgba(40,55,75,0.42)');
      gr.addColorStop(0.7, 'rgba(50,65,85,0.12)');
      gr.addColorStop(1, 'rgba(50,65,85,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 256);
      _shadowTex = new T.CanvasTexture(c);
    }
    const m = new T.Mesh(new T.PlaneGeometry(radiusX * 2, radiusZ * 2), new T.MeshBasicMaterial({ map: _shadowTex, transparent: true, opacity: opacity || 0.5, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x || 0, y || 0.008, z || 0);
    return m;
  };

  P.setupRenderer = function (canvas, w, h, supersample) {
    const r = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
    r.setPixelRatio(supersample || 2);
    r.setSize(w, h, false);
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.98;
    if (T.ColorManagement) T.ColorManagement.legacyMode = false;
    if ('outputColorSpace' in r && T.SRGBColorSpace) r.outputColorSpace = T.SRGBColorSpace;
    else if ('outputEncoding' in r) r.outputEncoding = T.sRGBEncoding;
    return r;
  };

  P.setupScene = function (envTex) {
    const sc = new T.Scene();
    sc.background = new T.Color(P.COL.floor);
    sc.environment = envTex;
    sc.fog = new T.Fog(P.COL.floor, 26, 62);
    sc.add(new T.HemisphereLight(0xffffff, 0xbcc9d8, 0.34));
    const key = new T.DirectionalLight(0xffffff, 1.3);
    key.position.set(-6, 12, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -8; key.shadow.camera.right = 8;
    key.shadow.camera.top = 9; key.shadow.camera.bottom = -6;
    key.shadow.camera.near = 1; key.shadow.camera.far = 40;
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
    sc.add(key);
    const fill = new T.DirectionalLight(0xe4efff, 0.32);
    fill.position.set(9, 6, -5); sc.add(fill);
    const floor = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshStandardMaterial({ color: P.COL.floor, roughness: 0.96, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0; floor.receiveShadow = false;
    sc.add(floor);
    // 极淡地面参考线（白模风格网格感）
    const gp = [];
    for (let i = -14; i <= 14; i++) {
      gp.push(-14, 0.004, i * 1.2, 14, 0.004, i * 1.2);
      gp.push(i * 1.2, 0.004, -14, i * 1.2, 0.004, 14);
    }
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
    const lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xd9e3ee, transparent: true, opacity: 0.45 }));
    sc.add(lines);
    return sc;
  };
})(window);
