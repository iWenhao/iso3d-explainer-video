'use strict';
/* ============================================================
 * 16:9（1920×1080）封面共用分镜：由页面 window.COVER_BILINGUAL 决定版式。
 *   cover_b.html（window.COVER_BILINGUAL = false）→ 哔哩哔哩：16:9 纯中文
 *   cover_w.html（window.COVER_BILINGUAL = true） → YouTube：16:9 中英双语
 * 【正式出封面前必改】
 *   1. 把 rig 换成本期主模型（可多台对照，禁止与首句无差别空摆），并调 cam() 的 target/zoom；
 *   2. 改下面的 COVER_ZH_TITLE / COVER_EN_TITLE / COVER_BAR_KEYWORD；
 *   3. 英文必须放大到与中文同量级（默认同字号 fs），单词间距按词断行，绝不把 Air Suspension 这类词组拆行；
 *   4. 出图后必须打开 JPG 看：文字四边不出画、中文英文互不压、英文与模型留足空隙、模型四边不裁。
 * ============================================================ */
const COVER_ZH_TITLE = '主标题写这里';
const COVER_EN_TITLE = 'Write English Title Here'; // 仅中英版使用：封面英文对照，须与中文同义
/* 推荐显式指定英文两行断点（按语义断、固定词组不拆开），例如：
 *   'What Is Air Suspension?' → COVER_EN_LINES = ['What Is', 'Air Suspension?']
 * 设为 null 时才走自动按词断行。 */
const COVER_EN_LINES = null;
const COVER_BAR_KEYWORD = ''; // 可选：青色装饰短横线压在该词下方（如 '空悬'）；留空则居中短横

drawProgress = function () {};
drawSubtitle = function () {};

function coverFitFont(g, text, f, w, startFs, maxW) {
  let fs = startFs;
  g.save();
  while (fs > 60) {
    g.font = font({ fs, w, f });
    if (g.measureText(text).width <= maxW) break;
    fs -= 4;
  }
  g.restore();
  return fs;
}

/* 英文按空格词边界排 1–2 行，字号尽量与中文相同，两行最宽行超 maxW 才整体缩字 */
function coverFitEn(g, text, startFs, maxW, fixedLines) {
  if (Array.isArray(fixedLines) && fixedLines.length >= 1 && fixedLines.length <= 2) {
    const lines = fixedLines.map(s => String(s).trim()).filter(Boolean);
    let fs = startFs;
    g.save();
    while (fs > 72) {
      g.font = font({ fs, w: 800, f: F.sans });
      if (Math.max.apply(null, lines.map(l => g.measureText(l).width)) <= maxW) break;
      fs -= 4;
    }
    g.restore();
    return { lines, fs };
  }
  const words = text.trim().split(/\s+/).filter(Boolean);
  function layout(fs) {
    g.save();
    g.font = font({ fs, w: 800, f: F.sans });
    const one = g.measureText(words.join(' ')).width;
    if (one <= maxW || words.length < 2) { g.restore(); return { lines: [words.join(' ')], widest: one }; }
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const wa = g.measureText(a).width, wb = g.measureText(b).width;
      const mx = Math.max(wa, wb), diff = Math.abs(wa - wb);
      if (!best || mx < best.mx || (mx === best.mx && diff < best.diff)) best = { lines: [a, b], widest: mx, mx, diff };
    }
    g.restore();
    return { lines: best.lines, widest: best.widest };
  }
  let fs = startFs, out = layout(fs);
  if (out.widest > maxW) {
    fs = Math.max(72, Math.floor(startFs * maxW / out.widest));
    out = layout(fs);
  }
  return { lines: out.lines, fs };
}

/* 画中文标题 + 「关键词下青色装饰短横线」（非整句下划线），返回标题墨迹宽 */
function drawCoverZh(g, title, y, startFs, barY, barH) {
  const fs = coverFitFont(g, title, F.serif, 900, startFs, 1640);
  txt(g, title, W / 2, y, { fs, w: 900, f: F.serif, color: C.ink, align: 'center' });
  g.save();
  g.font = font({ fs, w: 900, f: F.serif });
  const totalAdv = g.measureText(title).width;
  const xOrigin = W / 2 - totalAdv / 2;
  let inkL, inkR;
  const ki = COVER_BAR_KEYWORD ? title.indexOf(COVER_BAR_KEYWORD) : -1;
  if (ki >= 0) {
    const preAdv = g.measureText(title.slice(0, ki)).width;
    const lBear = g.measureText(COVER_BAR_KEYWORD[0]).actualBoundingBoxLeft;
    const rInk = g.measureText(title.slice(0, ki + COVER_BAR_KEYWORD.length)).actualBoundingBoxRight;
    inkL = xOrigin + preAdv - lBear; inkR = xOrigin + rInk;
  } else {
    const fullInk = g.measureText(title).actualBoundingBoxRight;
    const lB = g.measureText(title[0]).actualBoundingBoxLeft;
    inkL = xOrigin - lB; inkR = xOrigin + fullInk;
    const mid = (inkL + inkR) / 2, half = Math.min(200, (inkR - inkL) * 0.22);
    inkL = mid - half; inkR = mid + half;
  }
  g.restore();
  const wBar = inkR - inkL + 8, midX = (inkL + inkR) / 2;
  g.fillStyle = C.teal; g.fillRect(midX - wBar / 2, barY, wBar, barH);
  return fs;
}

shot({
  name: '封面·16x9', t0: -100, t1: -50, rig: 'car', trans: 'cut',
  update(rig, lt) { if (rig.userData && rig.userData.spin) rig.userData.spin(lt, 2); },
  cam() {
    if (window.COVER_BILINGUAL === false) {
      /* 纯中文：标题在上方 y≈130–330，模型居中偏下放大（换 rig 后按模型高度微调 target.y / zoom） */
      return isoCam(32, 20, 40, [0, 2.05, 0], 3.1, 0.1);
    }
    /* 中英双语：标题+英文占上方 y≈20–480，模型整体下移让位（换 rig 后按模型高度微调 target.y / zoom） */
    return isoCam(32, 20, 40, [0, 2.45, 0], 2.65, 0.15);
  },
  draw(g) {
    if (window.COVER_BILINGUAL === false) {
      drawCoverZh(g, COVER_ZH_TITLE, 286, 176, 320, 10);
      return;
    }
    const zhFs = drawCoverZh(g, COVER_ZH_TITLE, 156, 140, 176, 8);
    const en = coverFitEn(g, COVER_EN_TITLE, zhFs, 1560, COVER_EN_LINES);
    const lh = Math.round(en.fs * 1.06);
    if (en.lines.length === 2) {
      txt(g, en.lines[0], W / 2, 304, { fs: en.fs, w: 800, f: F.sans, color: C.ink, align: 'center' });
      txt(g, en.lines[1], W / 2, 304 + lh, { fs: en.fs, w: 800, f: F.sans, color: C.ink, align: 'center' });
    } else {
      txt(g, en.lines[0], W / 2, 334, { fs: en.fs, w: 800, f: F.sans, color: C.ink, align: 'center' });
    }
  },
});
