'use strict';
/* 2D 遮挡 3D 模型像素级机检（防字幕、白底卡片 panel()、标签 tag() 盖住 3D 主体模型）：
 * 用法：node "<skill>/scripts/check_occlusion.js" [projectDir] [--fracs 0.12,0.45,0.78] [--warn-only] [--json <path>]
 * 原理（不改 engine.js，运行时注入页面计算）：
 *   1. __seek(t) 后从 glCanvas 读纯 3D 像素；临时隐藏全部 RIGS 在同机位渲染地面参考图，差值 >42 的像素即 3D 模型实体像素（排除地面、网格与浅接触影）。
 *   2. 在离屏 2D 画布上只画 s.draw + s.fx + drawSubtitle + drawProgress（临时替换全局 g2 防止直接引用 g2 的镜头漏画），取 alpha >= 200 的不透明 2D 像素。
 *   3. 统计：模型总遮挡率 occRatio、字幕带（y 868–956）遮挡像素 subOccPx、最大连片遮挡格数 maxClusterCells（格 48×48px，每格内模型 >=50% 被盖才算）、模型质心 80×80 窗口遮挡比 centerOcc。
 * 豁免：章节卡 s.card === true、无 3D rig 的纯 2D 镜头 s.rig 为空、显式设 s.allowOverlayOnModel = true 的特殊镜头。
 * 退出码：0 无遮挡超限（或 --warn-only）；1 有镜头触发遮挡红线；2 运行失败。 */
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
function argVal(flag, def) {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
}
const projArg = argv.find(a => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--fracs' && argv[argv.indexOf(a) - 1] !== '--json');
const PROJ = path.resolve(projArg || process.cwd());
const fracs = String(argVal('--fracs', '0.12,0.45,0.78')).split(',').map(Number);
const warnOnly = argv.includes('--warn-only');
const jsonOut = path.resolve(argVal('--json', path.join(PROJ, '_chk', 'occlusion_report.json')));

const TH = {
  subOccMinPx: 500,        // 字幕带内模型被不透明 2D 盖住的面积阈值（px²）
  centerClMin: 10,         // 质心窗口遮挡触发所需的最小连片格数
  centerOccMin: 0.5,       // 质心 80×80 窗口内模型被盖比例阈值
  clusterCellsMin: 16,     // 连片遮挡格数红线（16×48×48 ≈ 3.69 万 px²，约 192×192 方块）
  softClusterMin: 7,       // 局部压模型连片格数下限
  softOccRatio: 0.07,      // 局部压模型总遮挡率下限（两条件同时满足才报）
};

const SCAN_FN = `
window.__occlusionScan = async function(times) {
  const W = 1920, H = 1080, step = 2, sw = W / step;
  const cPure = document.createElement('canvas'); cPure.width = W; cPure.height = H;
  const xPure = cPure.getContext('2d', { willReadFrequently: true });
  const cBg = document.createElement('canvas'); cBg.width = W; cBg.height = H;
  const xBg = cBg.getContext('2d', { willReadFrequently: true });
  const cOv = document.createElement('canvas'); cOv.width = W; cOv.height = H;
  const xOv = cOv.getContext('2d', { willReadFrequently: true });
  const rigs = Object.values(RIGS);
  const CS = 48, cols = Math.ceil(W / CS), rows = Math.ceil(H / CS);
  const cellM = new Int32Array(cols * rows), cellO = new Int32Array(cols * rows);
  const flags = new Uint8Array(cols * rows), seen = new Int32Array(cols * rows);
  const out = [];
  for (const t of times) {
    await window.__seek(t);
    const i = shotIndexAt(t), s = SHOTS[i];
    const lt = Math.max(0, t - s.t0), dur = s.t1 - s.t0;
    xPure.drawImage(glCanvas, 0, 0, W, H);
    const savedVis = rigs.map(r => r.visible);
    rigs.forEach(r => r.visible = false);
    renderer.render(scene, camera);
    xBg.drawImage(glCanvas, 0, 0, W, H);
    rigs.forEach((r, k) => r.visible = savedVis[k]);

    xOv.setTransform(1, 0, 0, 1, 0, 0);
    xOv.globalAlpha = 1; xOv.filter = 'none';
    xOv.clearRect(0, 0, W, H);
    const savedG2 = g2;
    try {
      g2 = xOv;
      if (s.draw) s.draw(xOv, lt, dur, t);
      if (s.fx) s.fx(xOv, lt, dur, t);
      drawSubtitle(xOv, t);
      drawProgress(xOv, t);
    } finally { g2 = savedG2; }

    const P = xPure.getImageData(0, 0, W, H).data;
    const B = xBg.getImageData(0, 0, W, H).data;
    const O = xOv.getImageData(0, 0, W, H).data;

    cellM.fill(0); cellO.fill(0);
    let modelPx = 0, occPx = 0, subOcc = 0, sumX = 0, sumY = 0;
    for (let y = 0; y < H; y += step) {
      const cellRow = Math.floor(y / CS) * cols;
      for (let x = 0; x < W; x += step) {
        const p4 = (y * W + x) * 4;
        const diff = Math.max(Math.abs(P[p4] - B[p4]), Math.abs(P[p4 + 1] - B[p4 + 1]), Math.abs(P[p4 + 2] - B[p4 + 2]));
        if (diff <= 42) continue;
        modelPx++; sumX += x; sumY += y;
        const ci = cellRow + Math.floor(x / CS);
        cellM[ci]++;
        if (O[p4 + 3] >= 200) {
          occPx++; cellO[ci]++;
          if (y >= 868 && y <= 956) subOcc++;
        }
      }
    }
    for (let k = 0; k < cols * rows; k++) flags[k] = (cellM[k] >= 18 && cellO[k] * 2 >= cellM[k]) ? 1 : 0;
    let maxCluster = 0;
    seen.fill(0);
    for (let k = 0; k < cols * rows; k++) {
      if (!flags[k] || seen[k]) continue;
      const q = [k]; let head = 0, cnt = 0; seen[k] = 1;
      while (head < q.length) {
        const cur = q[head++]; cnt++;
        const cx = cur % cols, cy = (cur - cx) / cols;
        const nb = [];
        if (cx > 0) nb.push(cur - 1);
        if (cx < cols - 1) nb.push(cur + 1);
        if (cy > 0) nb.push(cur - cols);
        if (cy < rows - 1) nb.push(cur + cols);
        for (const n of nb) if (flags[n] && !seen[n]) { seen[n] = 1; q.push(n); }
      }
      if (cnt > maxCluster) maxCluster = cnt;
    }
    const cx0 = modelPx ? sumX / modelPx : W / 2, cy0 = modelPx ? sumY / modelPx : H / 2;
    let cwM = 0, cwO = 0;
    for (let y = Math.max(0, Math.floor(cy0 - 40)); y < Math.min(H, cy0 + 40); y += step) {
      for (let x = Math.max(0, Math.floor(cx0 - 40)); x < Math.min(W, cx0 + 40); x += step) {
        const p4 = (y * W + x) * 4;
        const diff = Math.max(Math.abs(P[p4] - B[p4]), Math.abs(P[p4 + 1] - B[p4 + 1]), Math.abs(P[p4 + 2] - B[p4 + 2]));
        if (diff <= 42) continue;
        cwM++;
        if (O[p4 + 3] >= 200) cwO++;
      }
    }
    out.push({
      t: +t.toFixed(3), shotIdx: i, name: s.name,
      modelPx: modelPx * step * step,
      occRatio: modelPx ? +(occPx / modelPx).toFixed(3) : 0,
      subOccPx: subOcc * step * step,
      maxClusterCells: maxCluster,
      clusterAreaPx: maxCluster * CS * CS,
      centerOcc: cwM ? +(cwO / cwM).toFixed(3) : 0,
      center: [Math.round(cx0), Math.round(cy0)],
    });
  }
  return out;
};
`;

function evalReasons(samples) {
  const reasons = new Set();
  let maxSub = 0, maxCl = 0, maxOcc = 0, worstCenter = null;
  for (const r of samples) {
    maxSub = Math.max(maxSub, r.subOccPx);
    maxCl = Math.max(maxCl, r.maxClusterCells);
    maxOcc = Math.max(maxOcc, r.occRatio);
    if (r.centerOcc >= TH.centerOccMin && r.maxClusterCells >= TH.centerClMin) worstCenter = r;
  }
  const worstCl = samples.reduce((a, b) => (b.maxClusterCells > a.maxClusterCells ? b : a), samples[0]);
  const worstSub = samples.reduce((a, b) => (b.subOccPx > a.subOccPx ? b : a), samples[0]);
  if (maxSub >= TH.subOccMinPx) reasons.add(`字幕/底部2D压模型(subOcc=${maxSub}px² @t=${worstSub.t})`);
  if (worstCenter) reasons.add(`模型中心被白卡压(centerOcc=${Math.round(worstCenter.centerOcc * 100)}%,cl=${worstCenter.maxClusterCells} @t=${worstCenter.t})`);
  if (maxCl >= TH.clusterCellsMin) reasons.add(`连片大块遮挡(cl=${worstCl.maxClusterCells}格≈${Math.round(Math.sqrt(worstCl.clusterAreaPx))}px见方 @t=${worstCl.t})`);
  if (samples.some(r => r.maxClusterCells >= TH.softClusterMin && r.occRatio >= TH.softOccRatio)) {
    reasons.add(`局部卡片压模型(峰值occ=${Math.round(maxOcc * 100)}% @t=${samples.reduce((a, b) => (b.occRatio > a.occRatio ? b : a), samples[0]).t})`);
  }
  return { reasons: [...reasons], maxSub, maxCl, maxOcc };
}

(async () => {
  const cdpPath = path.join(PROJ, 'cdp3.js');
  const htmlPath = path.join(PROJ, 'index.html');
  if (!fs.existsSync(cdpPath) || !fs.existsSync(htmlPath)) {
    console.error('找不到工程文件：' + PROJ + '（需含 index.html 与 cdp3.js）');
    process.exit(2);
  }
  const { openPage } = require(cdpPath);
  const p = await openPage(htmlPath + '?gl=2', { width: 1920, height: 1080, gl: 2, wait: 1500 });
  try {
    await p.evalJS(SCAN_FN, true);
    const shots = await p.evalJS('SHOTS.map((s, i) => ({ i, name: s.name, t0: s.t0, t1: s.t1, rig: s.rig || null, card: !!s.card, waive: !!s.allowOverlayOnModel }))', true);
    const targets = shots.filter(s => s.rig && !s.card && !s.waive);
    const times = [];
    for (const s of targets) {
      const dur = s.t1 - s.t0;
      for (const f of fracs) times.push(s.t0 + dur * f);
    }
    const results = [];
    for (let i = 0; i < times.length; i += 60) {
      const r = await p.evalJS(`window.__occlusionScan(${JSON.stringify(times.slice(i, i + 60))})`, true);
      results.push(...r);
    }
    const byShot = new Map();
    for (const r of results) {
      if (!byShot.has(r.shotIdx)) byShot.set(r.shotIdx, []);
      byShot.get(r.shotIdx).push(r);
    }
    const flagged = [];
    for (const s of targets) {
      const samples = byShot.get(s.i) || [];
      if (!samples.length) continue;
      const { reasons, maxSub, maxCl, maxOcc } = evalReasons(samples);
      if (reasons.length) {
        const worst = samples.reduce((a, b) => (b.maxClusterCells > a.maxClusterCells || (b.maxClusterCells === a.maxClusterCells && b.occRatio > a.occRatio) ? b : a), samples[0]);
        flagged.push({ shot: s.i + 1, name: s.name, rig: s.rig, worstT: worst.t, maxSubOccPx: maxSub, maxClusterCells: maxCl, maxOccRatio: maxOcc, reasons });
      }
    }
    flagged.sort((a, b) => b.maxClusterCells - a.maxClusterCells || b.maxOccRatio - a.maxOccRatio);
    fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
    fs.writeFileSync(jsonOut, JSON.stringify({
      project: PROJ, scannedShots: targets.length, exemptShots: shots.length - targets.length,
      thresholds: TH, flaggedCount: flagged.length, flagged,
    }, null, 1));

    console.log(`遮挡机检：共 ${shots.length} 镜，扫描非章节卡 3D 镜头 ${targets.length} 个（豁免 ${shots.length - targets.length} 个：章节卡/纯2D/显式豁免），每镜 ${fracs.length} 个时间点。`);
    if (flagged.length) {
      console.log(`命中 2D 遮挡 3D 模型红线的镜头：${flagged.length} 个（请用 grab.js --t <worstT> 抓帧看图，移开白卡/pan 推开模型/整屏2D卡时关掉 rig）：`);
      for (const f of flagged) {
        console.log(`  #${String(f.shot).padStart(3)} [${f.rig}] ${f.name} | worstT=${f.worstT}s | ${f.reasons.join('；')}`);
      }
      console.log('详细报告：' + jsonOut);
      process.exit(warnOnly ? 0 : 1);
    }
    console.log('全部通过：未发现字幕/卡片/标签遮挡 3D 模型超限。');
    process.exit(0);
  } finally {
    await p.close();
  }
})().catch(e => { console.error('check_occlusion 运行失败：', e && e.stack || e); process.exit(2); });
