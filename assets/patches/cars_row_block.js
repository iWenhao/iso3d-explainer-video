/* ---------- 5. 抬身露悬白模车队（车壳支持 carType 动态切换：l9 / suv / pana；车轮独立贴地） ---------- */
function makeCarSuspItem() {
  const g = new THREE.Group();
  const bodyShell = new THREE.Group(); g.add(bodyShell);
  const bodies = {
    suv: makeCarBody(K.white, { type: 'suv' }),
    l9: makeCarBody(K.white, { type: 'l9' }),
    pana: makeCarBody(K.white, { type: 'pana' }),
  };
  Object.keys(bodies).forEach(k => {
    const b = bodies[k];
    b.userData.wheels.forEach(w => b.remove(w));
    b.visible = k === 'suv';
    bodyShell.add(b);
  });
  /* 共享四轮留在地面 y=0（r=0.37 21 寸比例），随 carType 微调保证胎底精确 y=0、胎侧齐平轮眉 */
  const wheels = [];
  [[-1.42, -0.785], [1.42, -0.785], [-1.42, 0.785], [1.42, 0.785]].forEach(([x, z]) => {
    const w = makeWheel(0.37, 0.31, K.teal); w.position.set(x, 0.37, z); g.add(w); wheels.push(w);
  });
  /* 四角减振支柱：下座在 y=0.44（控制臂高度），上座随车身底板顶起，z=±0.55 适度外移便于看清 */
  const struts = [];
  const coords = [[-1.42, 0.55], [1.46, 0.55], [-1.42, -0.55], [1.46, -0.55]];
  coords.forEach(([x, z]) => {
    const st = new THREE.Group(); st.position.set(x, 0, z); g.add(st);
    const lower = box(0.42, 0.065, 0.16, K.steel, { r: 0.02, edge: false }); lower.position.set(0, 0.40, 0); st.add(lower);
    const damperCyl = cyl(0.085, 1.0, K.dgray, { mat: mMetal(0x6f7c8b).clone() }); damperCyl.position.set(0, 0.85, 0); st.add(damperCyl);
    const bag = sBellowsShell(mSatin(0x303b46).clone(), 0, 0, 0.25, 0.18, 3); bag.scale.y = 0.4; bag.position.y = 0.44; st.add(bag);
    const subA = cyl(0.085, 0.36, K.dgray, { mat: mSatin(0x3a4754).clone() }); subA.position.set(0.25, 0.72, 0.05); st.add(subA);
    const subB = cyl(0.08, 0.34, K.dgray, { mat: mSatin(0x3a4754).clone() }); subB.position.set(-0.25, 0.72, -0.05); st.add(subB);
    const fsdPipe = cyl(0.032, 0.52, K.yellow, { mat: mSatin(K.yellow) }); fsdPipe.position.set(0.14, 0.75, 0.06); st.add(fsdPipe);
    const cdcCoil = mk(new THREE.TorusGeometry(0.115, 0.026, 8, 20), mMetal(K.copper)); cdcCoil.rotation.x = Math.PI / 2; cdcCoil.position.set(0, 0.85, 0); st.add(cdcCoil);
    const cdcCoil2 = mk(new THREE.TorusGeometry(0.105, 0.024, 8, 20), mMetal(K.copper)); cdcCoil2.rotation.x = Math.PI / 2; cdcCoil2.position.set(0.15, 0.75, 0.08); st.add(cdcCoil2);
    const mrcRing = mk(new THREE.TorusGeometry(0.135, 0.028, 8, 24), new THREE.MeshLambertMaterial({ color: K.teal, emissive: K.teal, emissiveIntensity: 0.5 }));
    mrcRing.rotation.x = Math.PI / 2; mrcRing.position.set(0, 0.78, 0); st.add(mrcRing);
    struts.push({ st, bag, subA, subB, fsdPipe, cdcCoil, cdcCoil2, mrcRing, damperCyl });
  });
  const cradle = new THREE.Group(); g.add(cradle);
  const fr1 = box(3.1, 0.08, 0.11, K.mgray, { r: 0.03, edge: false }); fr1.position.set(0, 0.44, 0.55); cradle.add(fr1);
  const fr2 = fr1.clone(); fr2.position.z = -0.55; cradle.add(fr2);
  const cr1 = box(0.11, 0.08, 1.16, K.mgray, { r: 0.03, edge: false }); cr1.position.set(1.42, 0.44, 0); cradle.add(cr1);
  const cr2 = cr1.clone(); cr2.position.x = -1.42; cradle.add(cr2);
  [[-1.42, 0.78], [1.46, 0.78], [-1.42, -0.78], [1.46, -0.78]].forEach(([x, z]) => addLocalShadow(g, x, z, 0.34, 0.32, 0.2));

  return { g, bodyShell, bodies, wheels, struts, cradle };
}
function makeCarsRowRig() {
  const g = new THREE.Group();
  const items = [makeCarSuspItem(), makeCarSuspItem(), makeCarSuspItem(), makeCarSuspItem()];
  items.forEach(it => g.add(it.g));
  g.userData = {
    items,
    set(o = {}) {
      const t = o.t || 0, cfgs = o.cars || [];
      for (let i = 0; i < 4; i++) {
        const it = items[i], c = cfgs[i] || { visible: false };
        it.g.visible = !!c.visible;
        if (!it.g.visible) continue;
        it.g.position.set(c.x || 0, c.y || 0, c.z || 0);
        it.g.rotation.y = c.rotY || 0;
        it.g.scale.setScalar(c.scale === undefined ? 1 : c.scale);
        const ct = c.carType || 'suv';
        Object.keys(it.bodies).forEach(k => { it.bodies[k].visible = (k === ct); });
        const wspec = (it.bodies[ct] || it.bodies.suv).userData.wheelSpec;
        const wR = wspec.r, ws = wR / 0.37;
        it.wheels.forEach((w, wi) => {
          w.scale.setScalar(ws);
          w.position.set((wi % 2 === 0) ? wspec.rx : wspec.fx, wR, (wi < 2) ? -wspec.z : wspec.z);
        });
        const stX = [wspec.rx, wspec.fx, wspec.rx, wspec.fx];
        it.struts.forEach((s, si) => { s.st.position.x = stX[si]; s.st.position.z = (si < 2 ? -1 : 1) * (wspec.z - 0.235); });
        it.cradle.children.forEach((ch, ci) => {
          if (ci < 2) { ch.position.z = (ci === 0 ? -1 : 1) * (wspec.z - 0.235); ch.scale.x = (wspec.fx - wspec.rx + 0.3) / 3.1; }
          else { ch.position.x = (ci === 2) ? wspec.fx : wspec.rx; ch.scale.z = (2 * (wspec.z - 0.235) + 0.12) / 1.16; }
        });

        const lift = c.lift === undefined ? 0.55 : c.lift;
        const bounce = (c.bounce || 0) * Math.sin(t * (c.freq || 5) + i * 0.9);
        const cl = c.cornerLift || null;
        const d0 = cl ? (cl[0] || 0) : 0, d1 = cl ? (cl[1] || 0) : 0, d2 = cl ? (cl[2] || 0) : 0, d3 = cl ? (cl[3] || 0) : 0;
        const avgD = (d0 + d1 + d2 + d3) / 4;
        const dzPlus = (d0 + d1) / 2, dxPlus = (d1 + d3) / 2;
        const rxExtra = (avgD - dzPlus) / 0.55, rzExtra = (dxPlus - avgD) / 1.46;
        it.bodyShell.position.y = lift + bounce + avgD; it.bodyShell.scale.y = c.bodyStretch || 1;
        it.cradle.position.y = avgD;
        it.cradle.rotation.z = (c.tilt || 0) + rzExtra;
        it.cradle.rotation.x = (c.roll || 0) + rxExtra;
        it.bodyShell.rotation.z = (c.tilt || 0) + rzExtra;
        it.bodyShell.rotation.x = (c.roll || 0) + rxExtra;
        it.wheels.forEach(w => w.userData.spin(t * (c.spin || 0)));
        const airMode = c.airMode || 'single';
        const dMode = c.damperMode || 'plain';
        const hl = clamp(c.hl || 0), active = c.active === undefined ? 1 : c.active;
        const SCZ = [-1, -1, 1, 1].map(z => z * (wspec.z - 0.235)), SCX = stX, bagBot = 0.44;
        it.struts.forEach((s, si) => {
          const lSi = lift + bounce + avgD - SCZ[si] * rxExtra + SCX[si] * rzExtra;
          const bh = Math.max(0.16, (0.32 + lSi) - bagBot);
          const midY = bagBot + bh * 0.5;
          s.bag.visible = airMode !== 'none';
          s.bag.position.y = bagBot; s.bag.scale.set(1.08, bh, 1.08);
          s.subA.visible = airMode === 'dual' || airMode === 'triple'; s.subA.scale.y = Math.max(0.6, bh * 1.1); s.subA.position.y = midY;
          s.subB.visible = airMode === 'triple'; s.subB.scale.y = Math.max(0.6, bh * 1.05); s.subB.position.y = midY;
          s.damperCyl.scale.y = Math.max(0.3, bh * 1.25); s.damperCyl.position.y = midY;
          s.fsdPipe.visible = dMode === 'fsd'; s.fsdPipe.position.y = midY;
          s.cdcCoil.visible = dMode === 'cdc' || dMode === 'cdc2' || dMode === 'pasm'; s.cdcCoil.position.y = bagBot + bh * 0.72;
          s.cdcCoil2.visible = dMode === 'cdc2' || dMode === 'pasm'; s.cdcCoil2.position.y = bagBot + bh * 0.45;
          s.mrcRing.visible = dMode === 'mrc'; s.mrcRing.position.y = midY;
          s.mrcRing.material.emissiveIntensity = active > 0.5 ? (0.3 + 0.7 * Math.abs(Math.sin(t * 6 + si * 0.5))) * (0.4 + 0.6 * hl) : 0.02;
          const baseCol = active > 0.5 ? 0x303b46 : 0x8d99a6;
          s.bag.material.color.setHex(baseCol).lerp(new THREE.Color(hl > 0 ? 0x00998a : 0x9aa7b5), hl * 0.45 + (1 - active) * 0.5);
          const damperCol = dMode === 'mrc' ? S_ELEC : (dMode === 'fsd' ? K.yellow : (dMode === 'cdc' || dMode === 'cdc2' || dMode === 'pasm' ? 0x00a896 : 0x6f7c8b));
          s.damperCyl.material.color.setHex(damperCol);
          if (active <= 0.5) s.damperCyl.material.color.lerp(new THREE.Color(0xa5b0bc), 0.6);
        });
      }
    },
  };
  return g;
}
