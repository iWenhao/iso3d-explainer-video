/* 2D 类比实物图标 v2（放 shots.js 顶部工具函数区）：画旋钮/开关必须画实物结构特征，禁止灰球+针、纯色胶囊糊弄 */
function drawSwitch2d(g, cx, cy, onHard, a = 1) {
  if (a <= 0.01) return;
  g.save(); g.globalAlpha = a;
  /* 86 型墙开关/车控模式翘板开关：外框面板 + 内衬 + 螺丝 + 深色凹槽 + 带倾角光影的跷板键帽 */
  g.fillStyle = 'rgba(15,24,32,.10)'; rr(g, cx - 80, cy - 96, 160, 204, 22); g.fill();
  g.fillStyle = '#edf1f5'; rr(g, cx - 80, cy - 102, 160, 204, 22); g.fill();
  g.lineWidth = 2.5; g.strokeStyle = '#bcc8d4'; g.stroke();
  g.fillStyle = '#f9fbfd'; rr(g, cx - 66, cy - 88, 132, 176, 16); g.fill();
  [[-76], [76]].forEach(([dy]) => {
    g.fillStyle = '#9aa7b5'; g.beginPath(); g.arc(cx, cy + dy, 4.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#596673'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx - 2.8, cy + dy); g.lineTo(cx + 2.8, cy + dy); g.stroke();
  });
  /* 凹槽 */
  g.fillStyle = '#2b343e'; rr(g, cx - 49, cy - 59, 98, 118, 12); g.fill();
  /* 跷板键帽：被按下的一端在凹槽里更暗，另一端翘起更亮 */
  const grd = g.createLinearGradient(0, cy - 54, 0, cy + 54);
  if (onHard) { grd.addColorStop(0, '#b7c3cf'); grd.addColorStop(1, '#f7fafc'); }
  else { grd.addColorStop(0, '#f7fafc'); grd.addColorStop(1, '#b7c3cf'); }
  g.fillStyle = grd; rr(g, cx - 43, cy - 53, 86, 106, 9); g.fill();
  g.lineWidth = 2; g.strokeStyle = onHard ? 'rgba(255,255,255,.8)' : 'rgba(90,105,120,.35)'; g.stroke();
  /* 档位指示小灯点 + 当前档位字 */
  g.fillStyle = onHard ? C.orange : C.blue; g.beginPath(); g.arc(cx, cy - 28, 5.5, 0, Math.PI * 2); g.fill();
  tx(g, onHard ? '硬' : '软', cx, cy + 22, { fs: 36, w: 900, align: 'center', color: onHard ? C.orange : C.blue, a: 1 });
  g.restore();
  tg(g, cx - 112, cy, '软', { align: 'center', base: 'middle', bg: onHard ? '#9aa6b2' : C.blue, fs: 25, h: 44, a });
  tg(g, cx + 112, cy, '硬', { align: 'center', base: 'middle', bg: onHard ? C.orange : '#9aa6b2', fs: 25, h: 44, a });
}

function drawKnob2d(g, cx, cy, r, ang, a = 1, crossed = false) {
  if (a <= 0.01) return;
  g.save(); g.globalAlpha = a;
  /* 外圈刻度盘底座 */
  g.fillStyle = '#f6f8fb'; g.beginPath(); g.arc(cx, cy, r + 32, 0, Math.PI * 2); g.fill();
  g.lineWidth = 3; g.strokeStyle = '#bcc8d4'; g.stroke();
  /* 270° 无级连续刻度（密刻度线，无刻度间断） */
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, th = a0 + (a1 - a0) * u, major = i % 6 === 0;
    g.strokeStyle = major ? '#38434f' : '#7c8a99'; g.lineWidth = major ? 4 : 2.5;
    const rIn = r + (major ? 12 : 17), rOut = r + 28;
    g.beginPath(); g.moveTo(cx + Math.cos(th) * rIn, cy + Math.sin(th) * rIn); g.lineTo(cx + Math.cos(th) * rOut, cy + Math.sin(th) * rOut); g.stroke();
  }
  /* 旋钮外圈：深色金属滚花防滑齿圈（36 根细密滚花） */
  g.fillStyle = '#2d3641'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = 3; g.strokeStyle = '#647280';
  for (let i = 0; i < 36; i++) {
    const th = i * Math.PI * 2 / 36;
    g.beginPath(); g.moveTo(cx + Math.cos(th) * r * 0.91, cy + Math.sin(th) * r * 0.91); g.lineTo(cx + Math.cos(th) * r * 0.985, cy + Math.sin(th) * r * 0.985); g.stroke();
  }
  /* 顶部铝拉丝旋钮面 */
  const grd = g.createRadialGradient(cx - r * 0.3, cy - r * 0.32, r * 0.08, cx, cy, r * 0.85);
  grd.addColorStop(0, '#f8fafc'); grd.addColorStop(0.7, '#dbe2ea'); grd.addColorStop(1, '#aab6c3');
  g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, r * 0.85, 0, Math.PI * 2); g.fill();
  g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.stroke();
  /* 旋钮顶部白色/深色高对比指示刻线 + 指示头 */
  g.strokeStyle = '#1e2730'; g.lineWidth = 9; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx + Math.cos(ang) * r * 0.24, cy + Math.sin(ang) * r * 0.24); g.lineTo(cx + Math.cos(ang) * r * 0.76, cy + Math.sin(ang) * r * 0.76); g.stroke();
  g.fillStyle = C.tealD; g.beginPath(); g.arc(cx + Math.cos(ang) * r * 0.74, cy + Math.sin(ang) * r * 0.74, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d5dde6'; g.beginPath(); g.arc(cx, cy, r * 0.11, 0, Math.PI * 2); g.fill();
  if (crossed) {
    /* 标准禁止符号：红色外圈 + 45° 斜杠 */
    g.strokeStyle = C.red; g.lineWidth = 14;
    g.beginPath(); g.arc(cx, cy, r + 20, 0, Math.PI * 2); g.stroke();
    const d = (r + 20) * 0.7071;
    g.beginPath(); g.moveTo(cx - d, cy - d); g.lineTo(cx + d, cy + d); g.stroke();
  }
  g.restore();
}
